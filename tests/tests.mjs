import { strict as assert } from 'node:assert'
import { watts, controls, choose } from '../extension/sensors.js'
const view = (data) => new DataView(Uint8Array.from(data).buffer)

// Inspect the chooser options with a stub. This test never scans for hardware.
const chooser = { requestDevice: (options) => options }
const trainer = choose(true, chooser)
assert.equal(trainer.acceptAllDevices, undefined)
assert.deepEqual(trainer.filters, [{ namePrefix: 'KICKR CORE' }])
assert.deepEqual(trainer.optionalServices, [0x1818, 0x1826])
const ride = choose(false, chooser)
assert.equal(ride.acceptAllDevices, undefined)
assert.deepEqual(ride.filters, [
  { namePrefix: 'Zwift Ride' },
  { namePrefix: 'Zwift SF2' },
  ...[7, 8].map((id) => ({
    manufacturerData: [{ companyIdentifier: 2378, dataPrefix: Uint8Array.of(id) }],
  })),
])

// Synthetic Cycling Power and FTMS notifications with optional and missing fields.
assert.equal(watts(view([0, 0, 44, 1])), 300)
assert.equal(watts(view([0, 0, 255, 255])), 0)
assert.equal(watts(view([0, 0, 1])), null)
assert.equal(watts(view([68, 0, 33, 12, 175, 0, 125, 0]), true), 125)
assert.equal(watts(view([127, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 129, 0]), true), 129)
assert.equal(watts(view([4, 0, 0, 0, 0, 0]), true), null)
assert.equal(watts(view([64, 0, 0, 0]), true), null)
// Build synthetic reports from button flags and signed paddle travel.
const idle = { left: 0, right: 0, brake: 0 }
const buttons = (pressed) => {
  let bits = ~pressed >>> 0
  const report = [0x23, 0x08]
  while (bits >= 128) {
    report.push(0x80 | (bits & 0x7f))
    bits >>>= 7
  }
  return view([...report, bits])
}
const paddle = (side, percent, grouped = false, report = 0x23) => {
  const zigzag = percent < 0 ? -2 * percent - 1 : 2 * percent
  const value = zigzag < 128 ? [zigzag] : [0x80 | (zigzag & 0x7f), zigzag >>> 7]
  const data = [0x08, side, 0x10, ...value]
  return grouped
    ? view([report, 0x12, data.length + 2, 0x0a, data.length, ...data])
    : view([report, 0x1a, data.length, ...data])
}
const combined = view([
  ...new Uint8Array(buttons(0).buffer),
  ...new Uint8Array(paddle(0, -50).buffer, 1),
  ...new Uint8Array(paddle(1, -25).buffer, 1),
])
assert.deepEqual(controls(combined), { left: 0.5, right: 0, brake: 0.25 })
assert.deepEqual(controls(buttons(0)), idle)
assert.deepEqual(controls(buttons(1)), { ...idle, left: 1 })
assert.deepEqual(controls(buttons(4)), { ...idle, right: 1 })
assert.deepEqual(controls(buttons(8)), { ...idle, brake: 1 })
assert.deepEqual(controls(paddle(0, -50, true)), { ...idle, left: 0.5 })
assert.deepEqual(controls(paddle(1, 50, true)), { ...idle, right: 0.5 })
assert.deepEqual(controls(paddle(1, -50)), { ...idle, brake: 0.5 })
assert.deepEqual(controls(paddle(0, -60, false, 0x07)), { ...idle, left: 0.6 })
assert.deepEqual(controls(paddle(0, -100)), { ...idle, left: 1 })
assert.deepEqual(controls(paddle(1, 100)), { ...idle, right: 1 })
assert.deepEqual(controls(paddle(0, 0)), idle)
assert.deepEqual(controls(paddle(1, 19)), idle)
assert.equal(controls(paddle(1, 101)), null)
assert.equal(controls(view([0x23, 0x1a, 5, 8, 0, 16])), null)
assert.equal(controls(view([0x19, 8, 0xff])), null)
console.log('OK · chooser filters, watts, FTMS, buttons, paddles, braking and incomplete reports')

await import('../extension/ride.js')
const { speedReading, Road, PowerWindow, acceleration } = globalThis.NycRide
const speedKmh = (text, unit) => speedReading(text, unit)?.kmh ?? null
assert.equal(Math.round(speedKmh('13', 'mph')), 21)
assert.equal(speedReading('13.4', 'MPH').mph, 13.4)
assert.deepEqual(speedReading('24', 'km/h'), { kmh: 24, mph: 15 })
for (let mph = 0; mph < 65; mph++) {
  const reading = speedReading(String(mph), 'mph')
  assert.equal(reading.mph, mph)
  assert.equal(reading.kmh, mph * 1.609344)
}
assert.equal(speedKmh('26.5', 'km/h'), 26.5)
// Accept decimal commas in localized game output as well.
assert.equal(speedKmh('26,5', 'km/h'), 26.5)
assert.equal(speedKmh('0', 'MPH'), 0)
for (const x of ['', 'invalid', '-1', '1 km/h', undefined]) assert.equal(speedKmh(x, 'mph'), null)
assert.equal(speedKmh(12, '?'), null)

const avg = new PowerWindow()
assert.equal(avg.read(0), null)
avg.add(0, 75)
assert.equal(avg.read(0), 75)
avg.add(1000, 150)
avg.add(1500, 250)
assert.equal(avg.read(3000), 175)
assert.equal(avg.read(4000), 233)
assert.equal(avg.read(4500), null)
avg.add(5000, 0)
assert.equal(avg.read(5000), 0)
avg.clear()
assert.equal(avg.read(5100), null)

const road = new Road()
const direct = { mode: 'direct', max: 250 }
assert.equal(road.drive(0, 125, 18, direct), 0.5)
assert.equal(road.drive(50, 125, null), 0.5)
assert.equal(road.drive(100, 300, 18, direct), 1)
assert.equal(road.drive(150, 0, 20), 0)
assert.equal(road.drive(200, null, 20), 0)
assert.equal(road.drive(250, 220, 18, {}, true), 0)
assert.equal(road.drive(300, 220, 18, direct, true), 0)
assert(road.drive(400, 200, 0) > new Road().drive(400, 75, 0))
assert(new Road().drive(0, 125, 0, { mass: 60 }) > new Road().drive(0, 125, 0, { mass: 100 }))
assert(acceleration(150, 5, 75) > acceleration(150, 8, 75))

function flatRoad(power, mass, dt) {
  const sim = new Road()
  let measured = 0
  for (let t = 0; t <= 150000; t += dt) {
    const gas = sim.drive(t, power, measured, { mass })
    assert(gas >= 0 && gas <= 1)
    measured = sim.speed * 3.6
  }
  return measured
}
const targets = [75, 150, 250, 450].map((p) => flatRoad(p, 75, 100))
assert.deepEqual(targets.map(Math.round), [22, 29, 36, 40])
assert(flatRoad(150, 100, 100) < targets[1])
assert(Math.abs(flatRoad(150, 75, 50) - targets[1]) < 0.01)
console.log(
  'Flat road, 75 kg, speeds in km/h',
  targets.map((x) => x.toFixed(2)),
)
const collision = new Road()
collision.drive(0, 220, 30)
collision.drive(100, 220, 3)
assert(collision.speed * 3.6 < 7)
assert.equal(collision.drive(150, 215, 35, {}, true), 0)
assert.equal(collision.speed, null)
for (let t = 0; t < 5000; t += 100) collision.drive(t, 400, 0)
assert(collision.speed < 1.1)
console.log(
  'OK · launch, weight, speed cap, braking, inertia, obstacles, units, smoothing and direct mode',
)
