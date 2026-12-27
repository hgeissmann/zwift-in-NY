import assert from 'node:assert/strict'
import '../extension/places.js'

const { index, search, center, contains } = globalThis.NycPlaces
const point = (x, z) => ({ x, z })
const square = [point(0, 0), point(10, 0), point(10, 9), point(10, 10), point(0, 10)]
const near = point(490, 4)
assert.deepEqual(center(square), point(5, 5))
assert.deepEqual(center(square.toReversed()), point(5, 5))
assert(contains(square, point(5, 4)))
assert(!contains(square, near))
const map = {
  places: [{ name: 'Central Park', x: 20, z: 50 }],
  districts: [
    { name: 'South End', points: square },
    { name: 'Central Park', points: square },
  ],
  edges: [
    { name: 'West 24th Street', forward: true, points: [point(0, 0), point(500, 0)] },
    { name: 'West 24th Street', backward: true, points: [point(100, 50), point(110, 50)] },
    { name: 'Closed', forward: false, backward: false, points: square },
  ],
}
const stations = [
  { name: 'Long Ave & W 24 St', x: 20, z: 0 },
  { name: 'Main St', x: 489, z: 0 },
]
const entries = index(map, stations)
const results = (query) => search(entries, query, near)
assert.deepEqual(
  results('').map((s) => s.name),
  ['Central Park', 'Main St', 'Long Ave & W 24 St'],
)
assert.equal(results(' CENTRAL   park ').length, 1)
assert.equal(results('south end')[0].x, 5)
assert.equal(results('24th WEST')[0].name, 'West 24th Street')
assert.equal(results('w 24 st')[0].x, 490)
assert.equal(results('West 24th Street')[0].z, 0)
assert.equal(results('Long Avenue & W 24 St')[0].name, stations[0].name)
assert.equal(results('closed').length, 0)
assert.equal(results('unlisted').length, 0)
assert.deepEqual(index({ places: [], districts: [], edges: [] }, []), [])
console.log('OK · GPS destinations, neighborhood outlines, nearest block and street aliases')
