import Foundation

// Chrome can deliver partial messages or multiple frames in a single read.
struct Command: Decodable {
  let op: String
  let value: Double?
  let token: String?

  private enum Field: String, CodingKey { case op, value, token }

  init(from decoder: Decoder) throws {
    let fields = try decoder.container(keyedBy: Field.self)
    op = try fields.decode(String.self, forKey: .op)
    // A missing or malformed selection token is rejected without interrupting the ride.
    token = try? fields.decode(String.self, forKey: .token)
    value = try fields.decodeIfPresent(Double.self, forKey: .value)
  }

  init(op: String, value: Double? = nil, token: String? = nil) {
    self.op = op
    self.value = value
    self.token = token
  }
}
struct CommandStream {
  private var bytes = Data()
  enum Invalid: Error { case size }
  mutating func receive(_ chunk: Data, handle: (Command) -> Void) throws {
    bytes.append(chunk)
    while bytes.count >= 4 {
      let count = Int(bytes.withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) })
      guard (1...512).contains(count) else { throw Invalid.size }
      guard bytes.count >= count + 4 else { return }
      let message = try JSONDecoder().decode(Command.self, from: bytes.dropFirst(4).prefix(count))
      bytes.removeFirst(4 + count)
      handle(message)
    }
  }
}

// Run on the main queue. Tests inject a monotonic clock and a simulated radio.
final class Simulation {
  var publish: (String, [UInt8]) -> Void = { _, _ in }
  var write: ([UInt8]) -> Void = { _ in }
  var clock: () -> Double = { ProcessInfo.processInfo.systemUptime }
  var cutConnection: () -> Void = {}
  private(set) var blocked = false
  private var pedalling = false
  private var ready = false
  private var receivedPower = -Double.infinity
  private var heartbeat = -Double.infinity
  private var controlled = false
  private var stopping = false
  private var fault = false
  private var pending: UInt8?
  private var sentAt = 0.0
  private var sentGrade = 0
  private var confirmed: Int?
  private var target = 0
  private var flatten = false
  private var updated = 0.0
  var busy: Bool { controlled || pending != nil }
  func machineStatus(_ code: UInt8) {
    guard busy else { return }
    // The requested Reset status can arrive before its 2AD9 indication.
    if code == 0x01 && pending == 0x01 { return }
    if [0x01, 0x02, 0x03, 0xff].contains(code) { lost() }
  }
  private let freshness = 2.2
  private let timeout = 1.4

  static func supported(_ bytes: [UInt8]) -> Bool {
    // 2ACC, second little-endian uint32 field, bit 13.
    bytes.count >= 8 && (bytes[5] & 0x20) != 0
  }
  static func watts(_ bytes: Data) -> Int16? {
    guard bytes.count >= 4 else { return nil }
    return bytes.withUnsafeBytes {
      Int16(littleEndian: $0.loadUnaligned(fromByteOffset: 2, as: Int16.self))
    }
  }
  func power(_ watts: Int16) {
    guard !blocked else { return }
    pedalling = watts >= 10
    if !pedalling {
      // Discard the old target before pedalling resumes.
      target = 0
      flatten = busy
    }
    tick()
    receivedPower = clock()
  }
  func available() {
    if !ready && !blocked {
      ready = true
      publish("ftmsReady", [])
    }
  }
  func lost(trainer: Bool = false) {
    if blocked { return }
    if trainer {
      receivedPower = -.infinity
      pedalling = false
    }
    ready = false
    if busy {
      // An incomplete procedure can leave the trainer at its last setting.
      // Warn the user before disconnecting and locking this session.
      blocked = true
      finish(error: true)
      cutConnection()
    }
    publish("ftmsMissing", [])
  }
  func command(_ c: Command) {
    guard !blocked else { return }
    let now = clock()
    // Never let a stop request trigger a queued increase.
    if busy && (now - heartbeat >= freshness || now - receivedPower >= freshness) {
      stop(error: true)
      return
    }
    switch c.op {
    case "enable":
      if busy { return }
      guard ready, now - receivedPower < freshness else {
        publish("ftmsError", [0])
        return
      }
      heartbeat = now
      pending = 0x00
      sentAt = now
      write([0x00])
    case "grade", "flat":
      guard busy, !stopping else { return }
      heartbeat = now
      if c.op == "flat" || !pedalling {
        flatten = true
        target = 0
      } else {
        guard let value = c.value, value.isFinite else { return stop(error: true) }
        target = Int((min(3, max(-2, value)) * 100).rounded())
      }
      tick()
    case "stop":
      if busy { stop() }
    default:
      if busy { stop(error: true) }
    }
  }
  func stop(error: Bool = false) {
    guard busy else { return }
    stopping = true
    fault = fault || error
    target = 0
    flatten = true
    tick()
  }
  func tick() {
    guard busy else { return }
    let now = clock()
    if !stopping && (now - heartbeat >= freshness || now - receivedPower >= freshness) {
      stopping = true
      fault = true
      flatten = true
      target = 0
    }
    // Allow one procedure at a time. After a timeout, a late reply would be
    // ambiguous, so block further control until a new session starts.
    if pending != nil {
      if now - sentAt >= timeout { lost() }
      return
    }
    guard controlled else { return }
    if flatten || confirmed == nil || stopping {
      if confirmed != 0 { return sendGrade(0) }
      flatten = false
      if stopping {
        // Reset returns control to the trainer and clears simulation settings.
        pending = 0x01
        sentAt = now
        write([0x01])
        return
      }
    }
    guard let current = confirmed, target != current else { return }
    let elapsed = now - updated
    guard elapsed >= 0.5 else { return }
    // Limit increases even after prolonged steady power or system sleep.
    let rise = Int(min(elapsed, 0.5) * 50)
    sendGrade(min(target, current + rise))
  }
  private func sendGrade(_ value: Int) {
    sentGrade = value
    sentAt = clock()
    pending = 0x11
    // Zero wind, signed hundredths of a percent, Crr 0.004, Cw 0.51 kg/m.
    write([
      0x11, 0, 0, UInt8(truncatingIfNeeded: value),
      UInt8(truncatingIfNeeded: value >> 8), 40, 51,
    ])
  }
  // An ATT write acknowledgement alone is insufficient. Wait for 2AD9.
  func indication(_ data: [UInt8]) {
    guard let op = pending else { return }
    guard data.count >= 3, data[0] == 0x80, data[1] == op else { return lost() }
    if op == 0x01 {
      if data[2] != 1 { return lost() }
      pending = nil
      return finish(error: fault)
    }
    pending = nil
    guard data[2] == 1 else {
      if op == 0x11 && sentGrade != 0 && data[2] != 5 {
        // The trainer rejected the grade. Request flat if we still have control.
        return stop(error: true)
      }
      if op == 0x11 { return lost() }
      finish(error: true)
      return
    }
    if op == 0x00 {
      controlled = true
      if !stopping { publish("ftmsActive", []) }
    } else {
      confirmed = sentGrade
      updated = clock()
      publish(
        "ftmsGrade",
        [
          UInt8(truncatingIfNeeded: sentGrade),
          UInt8(truncatingIfNeeded: sentGrade >> 8),
        ])
    }
    tick()
  }
  private func finish(error: Bool) {
    let uncertain = controlled && (confirmed != 0 || pending == 0x11)
    let resetUnconfirmed = pending == 0x01
    pending = nil
    controlled = false
    stopping = false
    fault = false
    confirmed = nil
    flatten = false
    target = 0
    if error {
      publish("ftmsError", [uncertain ? 1 : (resetUnconfirmed ? 2 : 0)])
    } else {
      publish("ftmsIdle", [])
    }
  }
}
