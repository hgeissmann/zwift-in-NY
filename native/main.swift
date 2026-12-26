import CoreBluetooth
import Darwin
import Foundation

// Native Messaging uses stdout exclusively. Keep measurements in memory.
var closing = false
func post(_ type: String, _ data: [UInt8] = []) {
  sendMessage(["type": type, "data": data])
}
func sendMessage(_ message: [String: Any]) {
  guard !closing, let json = try? JSONSerialization.data(withJSONObject: message) else { return }
  var size = UInt32(json.count)
  var packet = withUnsafeBytes(of: &size) { Data($0) }
  packet.append(json)
  do { try FileHandle.standardOutput.write(contentsOf: packet) } catch {
    DispatchQueue.main.async { shutdown() }
  }
}
let power = CBUUID(string: "1818")
let watts = CBUUID(string: "2A63")
let fitness = CBUUID(string: "1826")
let feature = CBUUID(string: "2ACC")
let control = CBUUID(string: "2AD9")
let status = CBUUID(string: "2ADA")
let ride = CBUUID(string: "FC82")
func zid(_ n: Int) -> CBUUID { CBUUID(string: "0000000\(n)-19ca-4651-86e5-fa29dcdd09d1") }
final class Ride: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
  var manager: CBCentralManager!
  private var picker = DevicePicker<CBPeripheral>()
  private var pendingConnections: [ObjectIdentifier: UUID] = [:]
  var trainer: CBPeripheral?
  var bar: CBPeripheral?
  var send: CBCharacteristic?
  var notified = Set<CBUUID>()

  var started = false
  let sim = Simulation()
  private var point: CBCharacteristic?
  private var state: CBCharacteristic?
  private var featureOK = false
  private var discoveryUntil = 0.0

  func tick() {
    if discoveryUntil > 0 && sim.clock() >= discoveryUntil { unavailable() }
    sim.tick()
  }
  func unavailable() {
    point = nil
    state = nil
    featureOK = false
    discoveryUntil = 0
    sim.lost()
  }
  private func readyIfSupported() {
    if featureOK && point?.isNotifying == true && state?.isNotifying == true {
      discoveryUntil = 0
      sim.available()
    }
  }

  func start() {
    sim.publish = post
    sim.cutConnection = { [weak self] in
      guard let self, let p = self.trainer else { return }
      self.point = nil
      self.state = nil
      self.featureOK = false
      self.discoveryUntil = 0
      if self.manager.state == .poweredOn && p.state != .disconnected {
        self.manager.cancelPeripheralConnection(p)
      }
    }
    sim.write = { [weak self] packet in
      guard let self, let p = self.trainer, p.state == .connected,
        let c = self.point, c.isNotifying
      else {
        self?.unavailable()
        return
      }
      p.writeValue(Data(packet), for: c, type: .withResponse)
    }
    manager = CBCentralManager(
      delegate: self, queue: nil, options: [CBCentralManagerOptionShowPowerAlertKey: false])
  }
  func stop() {
    manager.stopScan()
    for p in [trainer, bar].compactMap({ $0 }) { manager.cancelPeripheralConnection(p) }
  }
  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    if central.state != .poweredOn {
      picker = DevicePicker()
      if let p = trainer { disconnected(p) }
      if let p = bar { disconnected(p) }
    }
    if central.state == .unknown || central.state == .resetting { return }
    if central.state == .poweredOn {
      post("scanning")
      central.scanForPeripherals(withServices: [power, fitness, ride])
    } else {
      post("unavailable", [UInt8(central.state.rawValue)])
    }
  }
  func centralManager(
    _ central: CBCentralManager, didDiscover p: CBPeripheral, advertisementData data: [String: Any],
    rssi signalStrength: NSNumber
  ) {
    let name = data[CBAdvertisementDataLocalNameKey] as? String ?? p.name ?? ""
    guard !closing, central.state == .poweredOn,
      let candidate = picker.discover(p, name: name, rssi: signalStrength.intValue)
    else { return }
    sendMessage(candidate)
  }

  func handle(_ command: Command) {
    guard command.op == "select" else { return sim.command(command) }
    func rejectSelection() {
      var message: [String: Any] = ["type": "selectionError", "data": [UInt8]()]
      message["token"] = command.token
      sendMessage(message)
    }
    guard !closing, manager.state == .poweredOn,
      let choice = picker.select(
        command.token, trainerFree: trainer == nil && !sim.blocked, rideFree: bar == nil)
    else { return rejectSelection() }
    let p = choice.peripheral
    guard p.state == .disconnected else { return rejectSelection() }
    switch choice.kind {
    case .trainer: trainer = p
    case .ride: bar = p
    }
    p.delegate = self
    let attempt = UUID()
    pendingConnections[ObjectIdentifier(p)] = attempt
    manager.connect(p)
    // Core Bluetooth leaves pending connections open when a device goes out of range.
    DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self, weak p] in
      guard let self, let p, self.manager.state == .poweredOn, p.state == .connecting,
        self.pendingConnections[ObjectIdentifier(p)] == attempt
      else { return }
      self.manager.cancelPeripheralConnection(p)
    }
  }

  func centralManager(_ central: CBCentralManager, didConnect p: CBPeripheral) {
    guard !closing, p == trainer || p == bar else {
      central.cancelPeripheralConnection(p)
      return
    }
    pendingConnections.removeValue(forKey: ObjectIdentifier(p))
    post(p == bar ? "rideFound" : "powerFound")
    if p == trainer { discoveryUntil = sim.clock() + 10 }
    p.discoverServices(p == trainer ? [power, fitness] : [ride, zid(1)])
  }
  func centralManager(
    _ central: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?
  ) {
    disconnected(p)
  }
  private func disconnected(_ p: CBPeripheral) {
    pendingConnections.removeValue(forKey: ObjectIdentifier(p))
    p.delegate = nil
    if p == bar {
      bar = nil
      started = false
      send = nil
      notified.removeAll()
      post("rideLost")
    }
    if p == trainer {
      point = nil
      state = nil
      featureOK = false
      discoveryUntil = 0
      sim.lost(trainer: true)
      trainer = nil
      post("powerLost")
    }
  }
  func centralManager(_ central: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?)
  {
    self.centralManager(central, didDisconnectPeripheral: p, error: error)
  }
  func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
    guard p == trainer || p == bar else { return }
    guard error == nil, let services = p.services,
      p != trainer || services.contains(where: { $0.uuid == power }),
      p != bar || services.contains(where: { $0.uuid == zid(1) || $0.uuid == ride })
    else {
      post(p == bar ? "rideError" : "powerError")
      manager.cancelPeripheralConnection(p)
      return
    }
    if p == trainer && !services.contains(where: { $0.uuid == fitness }) {
      unavailable()
    }
    for s in services {
      if s.uuid == fitness && p == trainer {
        p.discoverCharacteristics([feature, control, status], for: s)
      } else {
        p.discoverCharacteristics(p == trainer ? [watts] : [zid(2), zid(3), zid(4)], for: s)
      }
    }
  }
  func peripheral(
    _ p: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?
  ) {
    if service.uuid == fitness {
      guard p == trainer, discoveryUntil > 0 else { return }
      let chars = service.characteristics ?? []
      guard error == nil,
        let f = chars.first(where: { $0.uuid == feature && $0.properties.contains(.read) }),
        let c = chars.first(where: {
          $0.uuid == control && $0.properties.contains([.write, .indicate])
        }),
        let s = chars.first(where: { $0.uuid == status && $0.properties.contains(.notify) })
      else { return unavailable() }
      point = c
      state = s
      p.readValue(for: f)
      return
    }
    guard p == trainer || p == bar else { return }
    let chars = service.characteristics ?? []
    if service.uuid == power && (error != nil || !chars.contains(where: { $0.uuid == watts })) {
      post("powerError")
      manager.cancelPeripheralConnection(p)
      return
    }
    for c in chars {
      if c.uuid == zid(3) {
        send = c
      } else if c.uuid == watts || c.uuid == zid(2) || c.uuid == zid(4) {
        p.setNotifyValue(true, for: c)
      }
    }
  }
  func peripheral(
    _ p: CBPeripheral, didUpdateNotificationStateFor c: CBCharacteristic, error: Error?
  ) {
    if p == trainer && (c.uuid == control || c.uuid == status) {
      guard c === point || c === state else { return }
      guard c.isNotifying && error == nil else { return unavailable() }
      return readyIfSupported()
    }
    if p == trainer && c.uuid == watts && (!c.isNotifying || error != nil) {
      if sim.busy { unavailable() }
      post("powerError")
      manager.cancelPeripheralConnection(p)
      return
    }
    if !c.isNotifying || error != nil {
      post(p == bar ? "rideError" : "powerError")
      manager.cancelPeripheralConnection(p)
      return
    }
    guard p == bar, c.isNotifying else { return }
    notified.insert(c.uuid)
    if let rx = send, notified.count == 2 && !started {
      started = true
      post("rideReady")
      p.writeValue(
        Data("RideOn".utf8), for: rx,
        type: rx.properties.contains(.writeWithoutResponse) ? .withoutResponse : .withResponse)
    }
  }
  func peripheral(_ p: CBPeripheral, didWriteValueFor c: CBCharacteristic, error: Error?) {
    if p == trainer && c === point && error != nil { unavailable() }
  }
  func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
    if p == trainer && c.uuid == feature {
      guard let point, let state, let data = c.value, error == nil,
        Simulation.supported(Array(data))
      else { return unavailable() }
      featureOK = true
      p.setNotifyValue(true, for: state)
      p.setNotifyValue(true, for: point)
      return
    }
    if p == trainer && (c === point || c === state) {
      guard let data = c.value, error == nil else { return unavailable() }
      if c === point {
        sim.indication(Array(data))
      } else if let code = data.first {
        sim.machineStatus(code)
      }
      return
    }
    if p == trainer && c.uuid == watts {
      guard !sim.blocked else { return }
      guard error == nil, let data = c.value, let value = Simulation.watts(data) else {
        if sim.busy { unavailable() }
        post("powerError")
        manager.cancelPeripheralConnection(p)
        return
      }
      sim.power(value)
      if !sim.blocked { post("power", Array(data.prefix(4))) }
      return
    }
    guard let data = c.value, error == nil else { return }
    if p == bar && c.uuid == zid(2) && [0x23, 0x07].contains(data.first ?? 0) && data.count <= 128 {
      post("ride", Array(data))
    }
  }
}

guard CommandLine.arguments.dropFirst().first == allowedOrigin else { exit(1) }
let bike = Ride()
var stream = CommandStream()
func shutdown() {
  guard !closing else { return }
  closing = true
  FileHandle.standardInput.readabilityHandler = nil
  bike.sim.stop()
  // Wait for the pending command, the zero-grade acknowledgement and Reset.
  DispatchQueue.main.asyncAfter(deadline: .now() + 4.8) {
    bike.stop()
    exit(0)
  }
}
signal(SIGPIPE, SIG_IGN)
let signals = [SIGTERM, SIGINT, SIGHUP].map { number in
  signal(number, SIG_IGN)
  let source = DispatchSource.makeSignalSource(signal: number, queue: .main)
  source.setEventHandler { shutdown() }
  source.resume()
  return source
}
FileHandle.standardInput.readabilityHandler = { file in
  let chunk = file.availableData
  DispatchQueue.main.async {
    guard !closing else { return }
    guard !chunk.isEmpty else { return shutdown() }
    do { try stream.receive(chunk, handle: bike.handle) } catch { shutdown() }
  }
}
let timer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { _ in
  bike.tick()
  if closing && !bike.sim.busy {
    bike.stop()
    exit(0)
  }
}
bike.start()
RunLoop.main.run()
