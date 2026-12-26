import Foundation

// swiftc Devices.swift FTMS.swift Tests.swift -o test-ftms && ./test-ftms
// No Core Bluetooth or hardware required.
@main struct Tests {
  static func main() throws {
    assert(DeviceKind.match("KICKR CORE")?.kind == .trainer)
    assert(DeviceKind.match("kickr core 2")?.label == "KICKR CORE 2")
    assert(DeviceKind.match("WAHOO KICKR CORE2 A123")?.label == "KICKR CORE 2 A123")
    assert(DeviceKind.match("KICKR CORE-AB12")?.kind == .trainer)
    assert(DeviceKind.match("  Zwift Ride ")?.kind == .ride)
    assert(DeviceKind.match("Zwift Ride L")?.kind == .ride)
    for unsupported in [
      "", "KICKR BIKE", "My KICKR CORE", "KICKR CORES", "Zwift Click",
      "Zwift Rider", "Zwift Ride <x>", "KICKR CORE ABCDEFGH",
    ] {
      assert(DeviceKind.match(unsupported) == nil)
    }
    let first = NSObject()
    let second = NSObject()
    let bar = NSObject()
    var picker = DevicePicker<NSObject>()
    let one = picker.discover(first, name: "KICKR CORE")!
    let two = picker.discover(second, name: "KICKR CORE")!
    let ride = picker.discover(bar, name: "Zwift Ride", rssi: -55)!
    let otherRide = picker.discover(NSObject(), name: "Zwift Ride", rssi: 127)!
    assert(ride["label"] == "Zwift Ride · -55 dBm")
    assert(otherRide["label"] == "Zwift Ride (2)")
    assert(Set(one.keys) == Set(["type", "kind", "token", "label"]))
    assert(one["type"] == "candidate" && one["kind"] == "trainer" && ride["kind"] == "ride")
    assert(one["label"] != two["label"] && one["token"] != two["token"])
    assert(picker.discover(first, name: "KICKR CORE") == nil)
    assert(picker.discover(NSObject(), name: "unrelated") == nil)
    assert(picker.select(nil, trainerFree: true, rideFree: true) == nil)
    assert(picker.select("bad", trainerFree: true, rideFree: true) == nil)
    assert(picker.select(two["token"], trainerFree: true, rideFree: false)?.peripheral === second)
    assert(picker.select(one["token"], trainerFree: false, rideFree: true) == nil)
    assert(picker.select(ride["token"], trainerFree: false, rideFree: true)?.peripheral === bar)
    assert(picker.select(ride["token"], trainerFree: true, rideFree: false) == nil)
    assert(picker.select(one["token"], trainerFree: true, rideFree: true)?.peripheral === first)
    picker = DevicePicker()
    assert(picker.select(one["token"], trainerFree: true, rideFree: true) == nil)
    assert(picker.discover(first, name: "KICKR CORE")?["token"] != one["token"])
    assert(Simulation.supported([0, 0, 0, 0, 0, 0x20, 0, 0]))
    assert(!Simulation.supported([0, 0x20, 0, 0, 0, 0, 0, 0]))
    assert(!Simulation.supported([]))
    var stream = CommandStream()
    var received = [Command]()
    func frame(_ message: String) -> Data {
      var n = UInt32(message.utf8.count)
      return withUnsafeBytes(of: &n) { Data($0) } + Data(message.utf8)
    }
    let bytes = frame(#"{"op":"enable"}"#) + frame(#"{"op":"grade","value":-1.25}"#)
    try stream.receive(bytes.prefix(3)) { received.append($0) }
    assert(received.isEmpty)
    try stream.receive(bytes.dropFirst(3)) { received.append($0) }
    assert(received.count == 2 && received.last?.value == -1.25)
    try stream.receive(frame(#"{"op":"select","token":"session-token"}"#)) { received.append($0) }
    assert(received.last?.token == "session-token")
    try stream.receive(frame(#"{"op":"select","token":42}"#)) { received.append($0) }
    assert(received.last?.token == nil)
    do {
      try stream.receive(Data([255, 255, 255, 255])) { _ in fatalError() }
      fatalError()
    } catch CommandStream.Invalid.size {}
    assert(Simulation.watts(Data([0, 0, 255, 255])) == -1)
    assert(Simulation.watts(Data([0, 0, 44, 1])) == 300)
    assert(Simulation.watts(Data([0, 0, 1])) == nil)
    var sim = Simulation()
    var now = 0.0
    var packets = [[UInt8]]()
    var events = [(String, [UInt8])]()
    var cuts = 0
    func newProcess() {
      sim = Simulation()
      sim.clock = { now }
      sim.write = { packets.append($0) }
      sim.publish = { events.append(($0, $1)) }
      sim.cutConnection = {
        assert(events.last?.0 == "ftmsError")
        cuts += 1
      }
    }
    newProcess()
    func verifyLock(_ code: UInt8) {
      assert(!sim.busy && sim.blocked && cuts == 1)
      assert(events.suffix(2).first?.1 == [code])
      let total = packets.count
      sim.lost(trainer: true)
      sim.available()
      sim.power(100)
      sim.command(Command(op: "enable", value: nil))
      sim.command(Command(op: "grade", value: 2))
      assert(cuts == 1 && packets.count == total && !sim.busy)
      cuts = 0
      newProcess()
    }
    func send(_ op: String, _ value: Double? = nil) {
      sim.command(Command(op: op, value: value))
    }
    func expect(_ event: String, _ bytes: [UInt8] = []) {
      assert(
        events.last!.0 == event && events.last!.1 == bytes,
        "Expected \(event) \(bytes), received \(events.last!)")
    }
    func ack(_ op: UInt8 = 0x11, _ code: UInt8 = 1) {
      sim.indication([0x80, op, code])
    }
    func start() {
      sim.available()
      sim.power(120)
      send("enable")
      assert(packets.last == [0])
      ack(0)
      expect("ftmsActive")
      assert(packets.last == [0x11, 0, 0, 0, 0, 40, 51])
      ack()
      expect("ftmsGrade", [0, 0])
    }
    send("grade", 2)
    send("enable")
    expect("ftmsError", [0])
    sim.available()
    send("enable")
    expect("ftmsError", [0])
    assert(packets.isEmpty)
    start()
    for i in 1...12 {
      now += 0.5
      sim.power(120)
      send("grade", 300)
      ack()
      expect("ftmsGrade", [UInt8(truncatingIfNeeded: i * 25), UInt8((i * 25) >> 8)])
    }
    now += 0.51
    send("grade", -80)
    ack()
    expect("ftmsGrade", [56, 255])
    send("flat")
    ack()
    expect("ftmsGrade", [0, 0])
    now += 0.6
    send("grade", 1)
    let count = packets.count
    send("stop")
    send("grade", 3)
    assert(packets.count == count)
    ack()
    assert(packets.last == [0x11, 0, 0, 0, 0, 40, 51])
    ack()
    assert(packets.last == [1])
    sim.machineStatus(1)
    assert(sim.busy)
    ack(1)
    expect("ftmsIdle")
    send("grade", 1)
    assert(!sim.busy && packets.count == count + 2)
    start()
    now += 0.6
    send("grade", 1)
    ack()
    now += 2.3
    sim.tick()
    assert(packets.last == [0x11, 0, 0, 0, 0, 40, 51])
    ack()
    assert(packets.last == [1])
    ack(1)
    expect("ftmsError", [0])
    start()
    for _ in 0..<7 {
      now += 0.35
      send("flat")
    }
    assert(packets.last == [1])
    ack(1)
    expect("ftmsError", [0])
    start()
    now += 0.6
    send("grade", 1)
    ack()
    send("stop")
    ack(0x11, 5)
    expect("ftmsMissing")
    verifyLock(1)
    start()
    now += 0.6
    send("grade", 2)
    now += 1.5
    sim.tick()
    assert(!sim.busy && events.suffix(2).first?.1 == [1])
    expect("ftmsMissing")
    let total = packets.count
    ack()
    send("enable")
    assert(packets.count == total)
    verifyLock(1)
    sim.available()
    sim.power(120)
    send("enable")
    ack(0, 5)
    expect("ftmsError", [0])
    assert(!sim.busy)
    start()
    now += 0.6
    send("grade", 2)
    ack()
    sim.lost(trainer: true)
    assert(events.suffix(2).first?.1 == [1] && !sim.busy)
    verifyLock(1)
    start()
    send("stop")
    assert(packets.last == [1])
    ack(1, 2)
    assert(!sim.busy && events.suffix(2).first?.1 == [2])
    expect("ftmsMissing")
    verifyLock(2)
    start()
    let before = packets.count
    sim.machineStatus(0xff)
    send("grade", 3)
    assert(!sim.busy && packets.count == before)
    expect("ftmsMissing")
    verifyLock(0)
    start()
    now += 0.6
    send("grade", 2)
    ack()
    sim.power(9)
    assert(packets.last == [0x11, 0, 0, 0, 0, 40, 51])
    ack()
    let flatCount = packets.count
    now += 0.6
    sim.power(-1)
    send("grade", 3)
    now += 0.6
    sim.power(10)
    sim.tick()
    assert(packets.count == flatCount)
    send("grade", 2)
    assert(packets.count == flatCount + 1)
    sim.power(0)
    ack()
    assert(packets.last == [0x11, 0, 0, 0, 0, 40, 51])
    ack(0x11, 2)
    verifyLock(1)
    start()
    now += 0.6
    send("grade", 2)
    sim.lost()
    verifyLock(1)
    print(
      "Passed device selection, framing, FTMS control, grade limits, ramp, stop, timeout and disconnect tests"
    )
  }
}
