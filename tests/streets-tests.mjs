import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import '../extension/streets.js'
import '../extension/terrain.js'

const { parse } = globalThis.NycStreets
const adapter = readFileSync(new URL('../extension/world.js', import.meta.url), 'utf8')
function harness() {
  const window = new EventTarget()
  const pending = []
  const rider = { at: { x: 0, y: 1, z: 0 }, state: 'above', speed: 0, yaw: 0 }
  const clock = { now: 0, rate: 1, paused: false }
  const world = { stations: [{ x: 15, z: 25, name: 'South' }] }
  window.__fw = { ctx: { rider, clock, world } }
  const events = { map: [], state: [], stops: [] }
  for (const [type, list] of Object.entries(events))
    window.addEventListener('ziny-' + type, (e) => list.push(e.detail))
  const request = (type, detail) =>
    window.dispatchEvent(new CustomEvent('ziny-' + type, { detail }))
  let timer
  runInNewContext(adapter, {
    window,
    CustomEvent,
    setInterval: (fn) => {
      timer = fn
    },
    setTimeout: (fn) => pending.push(fn),
  })
  return {
    rider,
    world,
    events,
    request,
    tick() {
      clock.now += 0.125
      timer()
    },
    flush() {
      while (pending.length) pending.shift()()
    },
  }
}

const nodes = [
  { x: 0, y: 1, z: 0 },
  { x: -12.56, y: 3, z: 24 },
]
const street = {
  from: 0,
  to: 1,
  name: 'Main',
  cls: 2,
  points: Float32Array.of(0, 1, 0, -6.5, 2, 12, -12.56, 3, 24),
  bikes: true,
  lanesForward: 2,
  lanesBack: 0,
  bike: 'protected',
}
const graph = {
  nodes,
  edges: [
    street,
    { ...street, lanesForward: 0, lanesBack: 1, bike: 'none' },
    { ...street, lanesForward: 0 },
    { ...street, bikes: false, bike: 'none' },
  ],
}
const h = harness()
h.tick()
assert.equal(h.events.state.length, 0)
h.request('gps', true)
h.tick()
assert.equal(globalThis.NycTerrain.extract(h.events.state[0]).riding, false)
assert.deepEqual(globalThis.NycTerrain.stations(h.events.stops[0]), h.world.stations)
h.rider.state = 'riding'
h.tick()
h.flush()
assert.equal(h.events.map.length, 0)
assert.equal(h.events.state.length, 2)

h.world.graph = graph
const ring = Int32Array.of(0, 0, -2500, 1000, 800, -500)
h.world.data = {
  city: {
    strings: ['', 'Garden', 'Quarter'],
    t: {
      coast: { point: Uint32Array.of(0, 3) },
      coastPoints: { xz: ring },
      hoods: { name: Uint16Array.of(2), ring: Uint32Array.of(0, 1) },
      hoodRings: { point: Uint32Array.of(0, 3) },
      hoodPoints: { xz: ring },
      places: { name: Uint16Array.of(0, 1), xz: Int32Array.of(0, 0, 50, -900) },
    },
  },
}
h.tick()
assert.equal(h.events.map.length, 0, 'graph work runs separately from ride telemetry')
h.flush()
assert.equal(h.events.map.length, 1)
const map = parse(h.events.map[0])
assert.deepEqual(map.nodes, nodes)
assert.deepEqual(map.edges[0].points, [nodes[0], { x: -6.5, y: 2, z: 12 }, nodes[1]])
assert.deepEqual(
  map.edges.map((e) => [e.forward, e.backward, e.bike]),
  [
    [true, false, true],
    [false, true, false],
    [true, true, true],
    [false, false, false],
  ],
)
assert.deepEqual(map.land, [
  [
    { x: 0, z: 0 },
    { x: -25, z: 10 },
    { x: 8, z: -5 },
  ],
])
assert.deepEqual(map.districts, [{ name: 'Quarter', points: map.land[0] }])
assert.deepEqual(map.places, [{ name: 'Garden', x: 0.5, z: -9 }])

h.request('trip', true)
h.tick()
assert.equal(h.events.stops.length, 2)
h.request('gps', false)
h.tick()
assert.equal(h.events.state.length, 5)
h.request('gps', true)
h.request('trip', false)
h.tick()
h.flush()
assert.equal(h.events.state.length, 6)
assert.equal(h.events.stops.length, 3)
assert.equal(h.events.map.length, 1)
h.request('gps', false)
h.tick()
assert.equal(h.events.state.length, 6)

const other = harness()
other.rider.state = 'riding'
other.world.graph = graph
other.request('trip', true)
other.tick()
other.flush()
assert.equal(other.events.map.length, 0)
other.request('gps', true)
other.tick()
other.request('gps', false)
other.flush()
assert.equal(other.events.map.length, 0)
other.request('gps', true)
other.tick()
other.flush()
assert.deepEqual(parse(other.events.map[0]), { ...map, land: [], districts: [], places: [] })

const packed = JSON.parse(h.events.map[0])
const malformedScenery = {
  ...packed,
  land: [[0, 0, 1, 1, 1, null]],
  places: [[{}, 1, 2]],
  districts: [['Test', [0, 1, 2]]],
}
assert.deepEqual(parse(JSON.stringify(malformedScenery)), {
  ...map,
  land: [],
  districts: [],
  places: [],
})
for (const bad of [
  null,
  '{}',
  'null',
  '[',
  ' '.repeat(4500001),
  h.events.state[0],
  JSON.stringify({ ...packed, nodes: [[0, 0, null]] }),
  JSON.stringify({ ...packed, nodes: [[0, 0, 1e9]] }),
])
  assert.equal(parse(bad), null)
for (const [i, value] of [
  [0, -1],
  [1, 99],
  [2, {}],
  [3, null],
  [4, 8],
  [5, []],
  [5, [0, 0, 0, 0, 0, 0, 1]],
  [5, [0, 0, 0, 0, false, 1]],
]) {
  const edge = packed.edges[0].with(i, value)
  assert.equal(parse(JSON.stringify({ ...packed, edges: [edge] })), null)
}
console.log(
  'OK · GPS map transfer, street directions, landmarks, invalid data and independent sessions',
)
