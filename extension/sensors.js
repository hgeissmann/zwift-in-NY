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
// The Ride can send one or both analog channels in a report. A missing
// channel is not the same as an explicit zero for that paddle.
function report(v) {
  if (!v || v.byteLength < 3 || v.byteLength > 128 || ![0x07, 0x23].includes(v.getUint8(0)))
    return null
  const data = new Uint8Array(v.buffer, v.byteOffset + 1, v.byteLength - 1)
  try {
    let mask = null
    const travel = [null, null]
    const entries = fields(data)
    for (const [id, val] of entries.slice()) {
      if (id === 2 && val instanceof Uint8Array) {
        for (const [child, bytes] of fields(val)) {
          if (child === 1 && bytes instanceof Uint8Array) entries.push([3, bytes])
        }
      }
    }
    for (const [id, val] of entries) {
      if (id === 1 && Number.isInteger(val) && val > 1) mask = val
      if (id !== 3 || !(val instanceof Uint8Array)) continue
      const { 1: side = 0, 2: raw = 0 } = Object.fromEntries(fields(val))
      if (![0, 1].includes(side) || !Number.isInteger(raw)) continue
      const tilt = (raw >>> 1) ^ -(raw & 1)
      if (Math.abs(tilt) <= 100) travel[side] = tilt
    }
    if (mask === null && travel.every((n) => n === null)) return null
    return { travel, mask, ride: v.getUint8(0) === 0x23 }
  } catch {
    return null
  }
}

function steering(travel, mask, threshold) {
  const [l, r] = travel
  const left = l <= -threshold ? Math.max(0.2, -l / 100) : 0
  const right = r >= threshold ? Math.max(0.2, r / 100) : 0
  const brake = Math.max(l >= 20 ? l / 100 : 0, r <= -20 ? -r / 100 : 0)
  return {
    left: mask !== null && !(mask & 1) ? 1 : left,
    right: mask !== null && !(mask & 4) ? 1 : right,
    brake: mask !== null && !(mask & 8) ? 1 : brake,
  }
}

export function controls(v) {
  const frame = report(v)
  return frame ? steering(frame.travel, frame.mask, 20) : null
}

// One instance per device. Keep split analog samples together for a short
// window. A center or brake report for the same side always takes effect now.
export class RideInput {
  raw = [null, null]
  at = [-Infinity, -Infinity]
  held = false

  read(v, now = performance.now(), threshold = 20) {
    const frame = report(v)
    if (!frame) return null
    const { mask, travel, ride } = frame
    let keepMs = Infinity
    for (const i of [0, 1]) {
      if (travel[i] !== null) {
        this.raw[i] = travel[i]
        this.at[i] = now
      } else {
        const remaining = this.at[i] + 150 - now
        if (remaining <= 0) this.raw[i] = null
        else if (this.raw[i]) keepMs = Math.min(keepMs, remaining)
      }
    }
    // The Ride clears bits 8/9 for the left shifters and 12/13 for the right.
    // Count one shift per press. Opposing hands cancel until both release.
    let shift = 0,
      pressed = 0
    if (ride && mask !== null && mask >= 0x8000) {
      const left = (~mask & 0x0300) !== 0,
        right = (~mask & 0x3000) !== 0
      if (left !== right) pressed = left ? -1 : 1
      if (!this.held) shift = pressed
      this.held = left || right
    }
    const limit = [5, 10, 20].includes(threshold) ? threshold : 20
    const value = steering(this.raw, mask, limit)
    // An isolated HUD timer also expires borrowed samples when the controller goes quiet.
    const split = Number.isFinite(keepMs) ? { keepMs, fresh: steering(travel, mask, limit) } : null
    return { value, shift, pressed, travel: [...this.raw], split }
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

export async function watchRide(server, report, threshold = () => 20) {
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
  const input = new RideInput()
  reports.addEventListener('characteristicvaluechanged', (e) => {
    const state = input.read(e.target.value, performance.now(), threshold())
    if (state) report(state.value, state)
  })
  await reports.startNotifications()
  await replies.startNotifications()
  // Enable handlebar notifications only.
  const hello = new TextEncoder().encode('RideOn')
  if (send.properties.writeWithoutResponse) await send.writeValueWithoutResponse(hello)
  else await send.writeValueWithResponse(hello)
}
