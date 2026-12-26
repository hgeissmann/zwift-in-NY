import Foundation

enum DeviceKind: String {
  case trainer, ride

  // Keep only recognizable model names and short identifying suffixes in the local picker.
  // Never forward the full advertisement, a custom name or a Core Bluetooth identifier.
  static func match(_ name: String) -> (kind: DeviceKind, label: String)? {
    let normalized = name.uppercased().split { $0.isWhitespace || $0 == "-" || $0 == "_" }
      .joined(separator: " ")
    for (prefix, model, kind) in [
      ("KICKR CORE 2", "KICKR CORE 2", DeviceKind.trainer),
      ("KICKR CORE2", "KICKR CORE 2", .trainer),
      ("KICKR CORE", "KICKR CORE", .trainer),
      ("ZWIFT RIDE", "Zwift Ride", .ride),
    ] {
      let text =
        kind == .trainer && normalized.hasPrefix("WAHOO ")
        ? String(normalized.dropFirst(6)) : normalized
      if text == prefix { return (kind, model) }
      guard text.hasPrefix(prefix + " ") else { continue }
      let suffix = text.dropFirst(prefix.count + 1)
      guard (1...4).contains(suffix.count),
        suffix.utf8.allSatisfy({ (48...57).contains($0) || (65...90).contains($0) })
      else { continue }
      return (kind, model + " " + suffix)
    }
    return nil
  }
}

// A peripheral is retained only for the lifetime of the scan session. Discovery never connects.
struct DevicePicker<Peripheral: AnyObject> {
  struct Choice {
    let kind: DeviceKind
    let peripheral: Peripheral
  }
  private var choices: [String: Choice] = [:]
  private var labels: [String: Int] = [:]

  mutating func discover(_ peripheral: Peripheral, name: String, rssi: Int? = nil) -> [String:
    String]?
  {
    guard let match = DeviceKind.match(name),
      !choices.values.contains(where: { $0.peripheral === peripheral }),
      choices.count < 64
    else { return nil }
    labels[match.label, default: 0] += 1
    let count = labels[match.label] ?? 1
    var label = count == 1 ? match.label : "\(match.label) (\(count))"
    // Signal strength is a hint at discovery time. It does not uniquely identify a device.
    if let rssi, (-127 ... -1).contains(rssi) { label += " · \(rssi) dBm" }
    let token = UUID().uuidString
    choices[token] = Choice(kind: match.kind, peripheral: peripheral)
    return ["type": "candidate", "kind": match.kind.rawValue, "token": token, "label": label]
  }

  func select(_ token: String?, trainerFree: Bool, rideFree: Bool) -> Choice? {
    guard let token, let choice = choices[token] else { return nil }
    switch choice.kind {
    case .trainer: return trainerFree ? choice : nil
    case .ride: return rideFree ? choice : nil
    }
  }
}
