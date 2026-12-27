import assert from 'node:assert/strict'
import '../extension/navigation.js'

const point = (x, z, y = 0) => ({ x, z, y })
const east = Math.PI / 2
const rider = (x, z, yaw = east, y = 0) => ({ ...point(x, z, y), yaw, speed: 5 })
const nodes = [
  point(0, 0),
  point(100, 0),
  point(100, 100),
  point(0, 100),
  point(100, -100),
  point(200, 0),
]
const roads =
  (nodes) =>
  (from, to, name, extra = {}) => ({
    from,
    to,
    name,
    points: [nodes[from], nodes[to]],
    forward: true,
    backward: true,
    bike: false,
    cls: 3,
    ...extra,
  })
const street = roads(nodes)
const edges = [
  street(0, 1, 'Main'),
  street(1, 2, 'South'),
  street(2, 3, 'Bottom'),
  street(3, 0, 'West'),
  street(1, 4, 'North'),
  street(1, 5, 'Broad'),
  street(4, 5, 'No bikes', { forward: false, backward: false }),
]
const nav = new NycNavigator(nodes, edges)
assert.equal(nav.guide(rider(20, 0), null).street, 'Main')
assert.equal(nav.nearby(0, 0, 5000).length, edges.length)
assert.deepEqual(nav.nearby(0, 0, Infinity), [])
assert.equal(nav.guide(null, nodes[1]).turn, null)
assert.equal(nav.guide(rider(0, 0), point(NaN, 0)).turn, null)
assert.deepEqual(
  nav
    .nearby(0, 0, 20)
    .map((e) => e.name)
    .sort(),
  ['Main', 'West'],
)
assert(nav.nearby(150, -50, 20).includes(edges[6]))
assert.equal(nav.closest(point(150, -50), 20), null)
assert.deepEqual(nav.closest(point(30, -3)), point(30, 0))
assert.equal(nav.closest(point(-8000, -8000)), null)

// Both ends project onto the middle of a street. Leave the last few meters to the station.
const target = point(106, 80)
let g = nav.guide(rider(10, -6), target)
assert.equal(g.turn, 'right')
assert.equal(g.distance, 90)
assert.equal(g.nextStreet, 'South')
assert.equal(g.remaining, 176)
assert.deepEqual(g.path, [point(10, 0), nodes[1], point(100, 80)])
g = nav.guide(rider(50, -6), { ...target })
assert.equal(g.distance, 50)
assert.equal(g.remaining, 136)
assert.equal(nav.guide(rider(99, 0), target).turn, 'right')
const junction = nav.guide(rider(100, 0), target)
assert.equal(junction.turn, 'right')
assert.equal(junction.distance, 0)
assert.equal(junction.nextStreet, 'South')
assert.equal(nav.guide(rider(100, 2, Math.PI), target).turn, 'straight')
assert.equal(nav.guide(rider(100, 55, Math.PI), point(100, 80)).arrived, false)
assert.equal(nav.guide(rider(100, 56, Math.PI), point(100, 80)).arrived, true)
assert.equal(nav.guide(rider(10, 0), point(100, -80)).turn, 'left')
assert.equal(nav.guide(rider(10, 0), point(190, 0)).turn, 'straight')
assert.equal(nav.guide(rider(10, 0), point(90, 0)).remaining, 80)
assert.equal(nav.guide(rider(90, 0), point(10, 0)).turn, 'uturn')
assert.equal(nav.guide(rider(90, 0), point(10, 0)).remaining, 80)

// A missed turn changes the approach. Only nearby connected roads can be suggested.
g = nav.guide(rider(155, 0), target)
assert.equal(g.turn, 'uturn')
assert.deepEqual(g.path, [point(155, 0), nodes[1], point(100, 80)])
g = nav.guide(rider(155, 0, -east), target)
assert.equal(g.turn, 'left')
assert.equal(g.distance, 55)
assert.equal(nav.guide(rider(155, 0, -east), point(2000, 0)).turn, 'direct')
assert.equal(nav.guide(rider(2000, 0), point(50, 0)).turn, 'direct')

// Do not cut across a one-way street, even if the destination sits on that street.
const oneWay = new NycNavigator(nodes, [
  street(0, 1, 'One way', { backward: false }),
  ...edges.slice(1),
])
g = oneWay.guide(rider(90, 0), point(10, 0))
assert.equal(g.remaining, 320)
assert.deepEqual(g.path, [point(90, 0), nodes[1], nodes[2], nodes[3], nodes[0], point(10, 0)])
const reverse = new NycNavigator(nodes, [street(0, 1, 'Reverse', { forward: false })])
assert.equal(reverse.guide(rider(90, 0, -east), point(10, 0)).remaining, 80)
assert.equal(reverse.guide(rider(10, 0), point(90, 0)).turn, 'direct')

// Follow the shape of the road instead of cutting across the inside of a bend.
const bend = new NycNavigator(nodes, [
  street(0, 2, 'Curve', { points: [nodes[0], point(70, 0), nodes[1], nodes[2]] }),
])
g = bend.guide(rider(100, 90, 0), point(40, 0))
assert.equal(g.remaining, 150)
assert.deepEqual(g.path, [point(100, 90), nodes[1], point(70, 0), point(40, 0)])

// Prefer a comparable bike route without discounting the displayed distance.
const lanes = [point(0, 0), point(100, 0), point(50, 10)]
const lane = roads(lanes)
const choice = new NycNavigator(lanes, [
  lane(0, 1, 'Main'),
  lane(0, 2, 'Bike path', { bike: true }),
  lane(2, 1, 'Bike path', { bike: true }),
])
g = choice.guide(lanes[0], lanes[1])
assert.deepEqual(g.path, [lanes[0], lanes[2], lanes[1]])
assert.equal(g.turn, 'straight')
assert.equal(g.remaining, 2 * Math.hypot(50, 10))
assert.equal(choice.guide(lanes[0], null).turn, null)

// Two roads cross at different heights. There is no connecting intersection.
const layers = [...nodes, point(40, -100, 10), point(40, 100, 10)]
const bridge = new NycNavigator(layers, [street(0, 1, 'Ground'), roads(layers)(6, 7, 'Bridge')])
assert.equal(bridge.guide(rider(40, 0, Math.PI, 10), null).street, 'Bridge')
assert.equal(bridge.guide(rider(40, 0, east), null).street, 'Ground')
assert.equal(bridge.guide(rider(40, 0, east), layers[7]).turn, 'direct')
assert.equal(new NycNavigator([], []).guide(rider(0, 0), target).turn, 'direct')
console.log('OK · GPS projection, direction, one-way streets, turns, rerouting and bridge levels')

// The road can end before a marker. Keep the actual destination for the last meters.
const main = new NycNavigator(nodes, [street(0, 1, 'Main')])
const dock = point(80, 40)
assert.equal(main.guide(rider(10, 0), dock).turn, 'straight')
assert.equal(main.guide(rider(83, 0), dock).turn, 'direct')
assert.equal(main.guide(rider(83, 0), dock).arrived, false)
assert.equal(main.guide(rider(80, 20), dock).arrived, true)
assert.equal(bridge.guide(rider(40, 0, east), point(40, 0, 10)).arrived, false)
const landmark = { ...point(100, 160), area: true }
assert.equal(main.guide(rider(0, 0), landmark).remaining, 260)
assert.equal(main.guide(rider(100, 0), landmark).turn, 'direct')
assert.equal(main.guide(rider(0, 0), { ...landmark, area: false }).turn, 'direct')
console.log('OK · GPS final approach, landmarks away from roads and overpasses')
