import assert from 'node:assert/strict'
import { VirtualGears } from '../extension/gears.js'
import { setupTrip } from '../extension/trip.js'

const gears = new VirtualGears()
assert.equal(gears.value, null)
assert.equal(gears.shift(1, 0), false)
assert.equal(gears.grade(6, 0.25), 1.5)
assert.equal(gears.grade(6, 0), null)
gears.reset(true)
assert.equal(gears.value, 12)
assert.equal(gears.grade(1.5, 0.5), 0.75)
for (const delta of [0, 100, -2, 0.5, true, '1', null, NaN]) assert(!gears.shift(delta, 0))
assert(!gears.shift(1, Infinity))
assert(gears.shift(1, 0))
assert(!gears.shift(1, 179))
assert.equal(gears.grade(0, 1), 0.13)
assert(gears.shift(1, 180))
assert.equal(gears.grade(2, 0.25), 0.75)
assert.equal(gears.grade(-2, 0), 0.25)
for (const invalid of [-19, 20, Infinity, NaN, null, '', true]) {
  assert.equal(gears.grade(invalid, 0.5), null)
  assert.equal(gears.grade(invalid, 0), null)
}
assert.equal(gears.grade(1, 0.75), null)
for (let i = 1; i <= 25; i++) gears.shift(1, i * 200 + 180)
assert.equal(gears.value, 24)
assert.equal(gears.grade(0, 1), 1.5)
assert.equal(gears.grade(6, 1), 3)
for (let i = 1; i <= 25; i++) gears.shift(-1, 6000 + i * 200)
assert.equal(gears.value, 1)
assert.equal(gears.grade(0, 1), -1.38)
assert.equal(gears.grade(-6, 1), -2)
gears.reset()
assert.equal(gears.grade(0, 1), 0)

// Exercise the setup page with a fake port and no Bluetooth connection.
const ui = {}
let now = 0,
  focused = false,
  receive
const sent = [],
  hud = []
globalThis.performance = { now: () => now }
globalThis.window = new EventTarget()
globalThis.document = {
  hasFocus: () => focused,
  getElementById: (id) => (ui[id] ??= { dataset: {}, value: '' }),
}
const port = {
  onMessage: {
    addListener: (fn) => {
      receive = fn
    },
  },
  postMessage: (message) => hud.push(message),
}
const trip = setupTrip(port, (m) => sent.push(m))
const current = () => hud.findLast((m) => m.kind === 'gear')?.value
const click = (id, isTrusted = true) => ui[id].onclick({ isTrusted })
const slope = (value, at = Date.now()) => {
  receive({ kind: 'slope', value, at })
  return sent.at(-1)
}
const flat = { op: 'flat' }
try {
  assert(ui.gearDown.disabled && ui.gearUp.disabled && !ui.virtualGears.checked)
  ui.strength.value = '0.5'
  trip.event('ftmsReady')
  click('gradeToggle')
  trip.power(180)
  click('gradeToggle', false)
  trip.shift(1)
  receive({ kind: 'shift', delta: 1 })
  assert.deepEqual(sent, [])
  click('gradeToggle')
  assert.deepEqual(sent.pop(), { op: 'enable' })
  assert(ui.virtualGears.disabled)
  assert.deepEqual(slope(4), flat)
  trip.event('ftmsActive')
  trip.shift(1)
  assert.equal(current(), null)
  assert.deepEqual(slope(4), { op: 'grade', value: 2 })
  assert.equal(ui.gradeToggle.hidden, true)
  click('stopGrade')
  assert.deepEqual(sent.at(-1), { op: 'stop' })
  trip.event('ftmsIdle')
  ui.strength.value = '0'
  ui.strength.onchange()
  assert(ui.gradeToggle.disabled)
  click('gradeToggle')
  assert.deepEqual(sent.at(-1), { op: 'stop' })
  ui.virtualGears.checked = true
  ui.virtualGears.onchange()
  click('gradeToggle')
  trip.shift(1)
  assert.deepEqual(sent.at(-1), { op: 'enable' })
  trip.event('ftmsActive')
  assert.equal(current(), 12)
  assert.equal(ui.activeGrade.hidden, false)
  assert.equal(ui.stopGrade.disabled, false)
  assert.equal(ui.shiftControls.hidden, false)
  click('stopGrade', false)
  assert.equal(current(), 12)
  click('gearUp', false)
  assert.equal(current(), 12)
  click('gearUp')
  assert.equal(current(), 13)
  receive({ kind: 'shift', delta: 1 })
  assert.equal(current(), 13)
  now += 200
  receive({ kind: 'shift', delta: 1 })
  assert.equal(current(), 14)
  assert.deepEqual(slope(8), { op: 'grade', value: 0.25 })
  now += 200
  trip.shift(-1)
  assert.equal(current(), 13)
  assert.deepEqual(slope(null), flat)
  assert.deepEqual(slope(20), flat)
  assert.deepEqual(slope(0, Date.now() - 850), flat)
  assert.deepEqual(slope(0, Date.now() + 10000), flat)
  assert.deepEqual(slope(0, '0'), flat)
  focused = true
  assert.deepEqual(slope(1), flat)
  focused = false
  trip.power(NaN)
  assert.deepEqual(sent.at(-1), flat)
  assert.deepEqual(slope(1), flat)
  trip.power(9)
  assert.deepEqual(slope(1), flat)
  trip.power(10)
  assert.deepEqual(slope(1), { op: 'grade', value: 0.13 })
  now += 2100
  assert.deepEqual(slope(1), flat)
  trip.shift(1)
  assert.equal(current(), 13)
  click('stopGrade')
  assert.equal(ui.stopGrade.disabled, true)
  assert.equal(ui.gradeOff.hidden, true)
  assert.equal(ui.shiftControls.hidden, true)
  assert.equal(current(), null)
  assert(!ui.virtualGears.checked)
  assert.deepEqual(sent.at(-1), { op: 'stop' })
  trip.event('ftmsIdle')
  assert.equal(ui.activeGrade.hidden, true)
  assert.equal(ui.gradeToggle.hidden, false)
  assert.equal(ui.gradeOff.hidden, false)
  const count = sent.length
  click('stopGrade')
  assert.equal(sent.length, count)
  trip.power(150)
  click('gradeToggle')
  assert.equal(ui.gradeOff.hidden, true)
  receive({ kind: 'stopSlope' })
  assert.deepEqual(sent.at(-1), { op: 'stop' })
  trip.event('ftmsIdle')
  for (const reason of ['ftmsError', 'ftmsMissing', 'lost']) {
    trip.power(150)
    trip.event('ftmsReady')
    ui.virtualGears.checked = true
    click('gradeToggle')
    trip.event('ftmsActive')
    assert.equal(current(), 12)
    trip.shift(1)
    assert.equal(current(), 13)
    assert.deepEqual(slope(2), { op: 'grade', value: 1.13 })
    if (reason === 'lost') trip.lost()
    else trip.event(reason, [1])
    assert.equal(current(), null)
    assert(ui.gearUp.disabled && ui.gearDown.disabled && !ui.virtualGears.checked)
    assert.equal(ui.activeGrade.hidden, true)
    assert.equal(ui.gradeOff.hidden, true)
    assert.equal(ui.safetyNotice.hidden, false)
    assert.match(ui.safetyNotice.textContent, /Flat grade not confirmed/)
  }
} finally {
  trip.close(() => {})
}
console.log(
  'OK · virtual gears, trusted opt-in, debouncing, stale inputs, trainer limits and reset',
)
