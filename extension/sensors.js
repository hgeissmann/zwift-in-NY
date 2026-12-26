// Skip optional FTMS Indoor Bike Data fields before Instantaneous Power.
export function watts(v, ftms = false) {
  if (!v || v.byteLength < 4) return null
  let offset = 2
  if (ftms) {
    const flags = v.getUint16(0, true)
    if (!(flags & 64)) return null
    if (!(flags & 1)) offset += 2
    for (const [bit, n] of [
      [2, 2],
      [4, 2],
      [8, 2],
      [16, 3],
      [32, 2],
    ]) {
      if (flags & bit) offset += n
    }
  }
  return offset + 2 <= v.byteLength ? Math.max(0, v.getInt16(offset, true)) : null
}

// Decode the subset of protobuf fields used by Ride controller reports.
function fields(bytes) {
  let pos = 0
  function uint() {
    let n = 0
    for (let k = 0; k <= 28 && pos < bytes.length; k += 7) {
      const b = bytes[pos++]
      if (k === 28 && b > 15) break
      n += (b & 127) * 2 ** k
      if (b < 128) return n
    }
    throw Error('Invalid integer')
  }
  const result = []
  while (pos < bytes.length) {
    const tag = uint(),
      id = tag >>> 3,
      wire = tag & 7
    if (!id) throw Error('Unknown field')
    if (wire === 0) result.push([id, uint()])
    else if (wire === 2) {
      const len = uint()
      if (len > bytes.length - pos) throw Error('Incomplete message')
      result.push([id, bytes.subarray(pos, pos + len)])
      pos += len
    } else throw Error('Unknown field type')
  }
  return result
}
export function controls(v) {
  if (!v || v.byteLength < 3 || ![0x07, 0x23].includes(v.getUint8(0))) return null
  const data = new Uint8Array(v.buffer, v.byteOffset + 1, v.byteLength - 1)
  try {
    let left = 0,
      right = 0,
      brake = 0,
      known = false
    const entries = fields(data)
    // Ride controllers either group paddles in field 2 or repeat field 3.
    for (const [id, val] of entries.slice()) {
      if (id === 2 && val instanceof Uint8Array) {
        for (const [child, bytes] of fields(val)) {
          if (child === 1 && bytes instanceof Uint8Array) entries.push([3, bytes])
        }
      }
    }
    for (const [id, val] of entries) {
      if (id === 1 && Number.isInteger(val) && val > 1) {
        known = true
        if (!(val & 1)) left = 1
        if (!(val & 4)) right = 1
        if (!(val & 8)) brake = 1
      }
      if (id !== 3 || !(val instanceof Uint8Array)) continue
      const { 1: side = 0, 2: raw = 0 } = Object.fromEntries(fields(val))
      if (![0, 1].includes(side) || !Number.isInteger(raw)) continue
      const tilt = (raw >>> 1) ^ -(raw & 1)
      if (Math.abs(tilt) > 100) continue
      known = true
      if (Math.abs(tilt) < 20) continue
      const force = Math.abs(tilt) / 100
      if (side === 0 && tilt < 0) left = Math.max(left, force)
      else if (side === 1 && tilt > 0) right = Math.max(right, force)
      else brake = Math.max(brake, force)
    }
    return known ? { left, right, brake } : null
  } catch {
    return null
  }
}

const uuid = (n) => '0000000' + n + '-19ca-4651-86e5-fa29dcdd09d1'
const rideServices = [0xfc82, uuid(1)]
export function choose(isTrainer, bluetooth = navigator.bluetooth) {
  // Some trainers omit power services from their advertisements.
  // Limit discovery by name, then verify the service in watchPower().
  if (isTrainer) {
    return bluetooth.requestDevice({
      filters: [{ namePrefix: 'KICKR CORE' }],
      optionalServices: [0x1818, 0x1826],
    })
  }
  // Zwift's service UUIDs are shared by other devices. Use Ride-specific
  // names and manufacturer data for discovery, then request the services.
  const filters = [{ namePrefix: 'Zwift Ride' }, { namePrefix: 'Zwift SF2' }]
  for (const id of [7, 8]) {
    filters.push({
      manufacturerData: [{ companyIdentifier: 2378, dataPrefix: Uint8Array.of(id) }],
    })
  }
  return bluetooth.requestDevice({ filters, optionalServices: rideServices })
}

export async function watchPower(server, report) {
  for (const [service, id] of [
    [0x1818, 0x2a63],
    [0x1826, 0x2ad2],
  ]) {
    try {
      const s = await server.getPrimaryService(service)
      const sensor = await s.getCharacteristic(id)
      sensor.addEventListener('characteristicvaluechanged', (e) => {
        const w = watts(e.target.value, service === 0x1826)
        if (w !== null) report(w)
      })
      await sensor.startNotifications()
      return
    } catch (e) {
      if (!server.connected) throw e
    }
  }
  throw Error('Power data unavailable. Select your KICKR CORE.')
}

export async function watchRide(server, report) {
  let s
  for (const id of rideServices) {
    try {
      const candidate = await server.getPrimaryService(id)
      await candidate.getCharacteristic(uuid(2))
      s = candidate
      break
    } catch (e) {
      if (!server.connected) throw e
    }
  }
  if (!s) throw Error('Ride service unavailable. Try the arrow keys or BikeControl.')
  const reports = await s.getCharacteristic(uuid(2))
  const send = await s.getCharacteristic(uuid(3))
  const replies = await s.getCharacteristic(uuid(4))
  reports.addEventListener('characteristicvaluechanged', (e) => {
    const state = controls(e.target.value)
    if (state) report(state)
  })
  await reports.startNotifications()
  await replies.startNotifications()
  // Enable handlebar notifications only.
  const hello = new TextEncoder().encode('RideOn')
  if (send.properties.writeWithoutResponse) await send.writeValueWithoutResponse(hello)
  else await send.writeValueWithResponse(hello)
}
