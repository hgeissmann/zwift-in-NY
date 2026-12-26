import { strict as assert } from 'node:assert'
import '../extension/challenge.js'

const challenge = new globalThis.NycChallenge()
const from = { name: 'Test Start', x: 0, z: 0 }
const to = { name: 'Test Finish', x: 100, z: 0 }
const bike = (x, extra = {}) => ({
  x,
  y: 1,
  z: 0,
  yaw: 0,
  speed: 10,
  riding: true,
  paused: false,
  airborne: false,
  ...extra,
})
const tick = (point, ms) => challenge.update(point, ms)
assert.equal(tick(null, 0), null)
challenge.plan({ from, to })
assert.deepEqual(tick(bike(-1500), 0), {
  state: 'waiting',
  label: 'A · Test Start',
  distance: '1.5 km',
  timer: '20:00',
  angle: 90,
})
// A jump to A is allowed before starting. The rider must be moving.
for (const opts of [{ paused: true }, { airborne: true }, { riding: false }, { speed: 0 }])
  assert.equal(tick(bike(2, opts), 100).state, 'waiting')
assert.equal(tick(bike(25), 200).state, 'waiting')
assert.deepEqual(tick(bike(20, { yaw: Math.PI / 2 }), 300), {
  state: 'riding',
  label: 'B · Test Finish',
  distance: '80 m',
  timer: '20:00',
  angle: 0,
})
assert.equal(tick(bike(50), 3300).timer, '19:57')
assert.equal(tick(bike(75), 5800).state, 'riding')
for (const opts of [{ paused: true }, { airborne: true }, { riding: false }, { speed: 0 }])
  assert.equal(tick(bike(76, opts), 6000).state, 'riding')
assert.equal(tick(null, 10300).timer, '19:50')
const success = tick(bike(80), 11300)
assert.deepEqual(success, {
  state: 'won',
  label: 'Challenge complete',
  distance: '20 m',
  timer: '00:11',
  angle: null,
})
assert.deepEqual(tick(null, 2000000), success)
challenge.clear()
assert.equal(tick(null, 2000000), null)

// Start at the first valid position. The strict time limit includes pauses.
challenge.plan({ from: null, to, minutes: 1 })
assert.equal(tick(null, 0).state, 'waiting')
assert.equal(tick(bike(NaN), 4500).state, 'waiting')
assert.equal(tick(bike(0, { speed: 0 }), 5000).state, 'riding')
assert.equal(tick(bike(40), 9000).timer, '00:56')
assert.equal(tick(bike(75), 12500).state, 'riding')
assert.equal(tick(bike(75, { paused: true }), 64999).timer, '00:01')
assert.equal(tick(bike(76), 65000).state, 'lost')
challenge.plan({ to })
assert.equal(tick(bike(0), 0).state, 'riding')
assert.equal(tick(null, 1200000).state, 'lost')

// Track a long wheelie but only award the win after landing.
challenge.plan({ to })
tick(bike(0), 0)
for (let i = 1; i <= 8; i++)
  assert.equal(tick(bike(10 * i, { airborne: true }), 1000 * i).state, 'riding')
assert.equal(tick(bike(90), 9000).state, 'won')

// A jump cannot win a challenge, even after a break in telemetry.
for (const interruption of [null, bike(95, { paused: true }), bike(95, { riding: false })]) {
  challenge.plan({ to })
  tick(bike(0), 0)
  tick(interruption, 1000)
  assert.equal(tick(bike(95), 150000).state, 'invalid')
}
challenge.plan({ to })
tick(bike(0), 0)
assert.equal(tick(bike(95), 100).state, 'invalid')
challenge.plan({ from: { ...from, x: 21 }, to })
assert.equal(tick(null, 0).state, 'invalid')
challenge.plan({ to })
assert.equal(tick(bike(21), 0).state, 'invalid')
challenge.plan({ to })
assert.equal(tick(bike(20), 0).state, 'riding')
challenge.plan({ to, minutes: 0 })
assert.equal(tick(null, 0).state, 'invalid')
challenge.plan({ to: { ...to, z: NaN } })
assert.equal(tick(null, 0).state, 'invalid')

for (const [x, z, yaw, expected] of [
  [0, -100, 0, 0],
  [-100, 0, 0, -90],
  [0, -100, Math.PI / 2, -90],
  [100, 0, -Math.PI, -90],
]) {
  challenge.plan({ to: { ...to, x, z } })
  assert(Math.abs(tick(bike(0, { yaw }), 0).angle - expected) < 1e-8)
}
console.log('OK · start, heading, distance, timer, pauses, position jumps, validation and finish')
