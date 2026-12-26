import assert from 'node:assert/strict'
import '../extension/terrain.js'
const { Slope, trainerGrade, extract, stations } = globalThis.NycTerrain
const sample = (i, g = 6, dx = 1, dz = 0) => ({
  x: i * dx,
  y: (i * g) / 100,
  z: i * dz,
  yaw: 0,
  speed: 8,
  time: 0.125 * i,
  riding: true,
  paused: false,
  airborne: false,
  braking: 0,
  nx: (-dx * g) / 100,
  ny: 1,
  nz: (-dz * g) / 100 || 0,
  ground: (i * g) / 100,
})
const point = sample(0)
assert.deepEqual(extract(JSON.stringify(point)), point)
for (const raw of [
  null,
  'null',
  '{',
  '{"x":0}',
  ' '.repeat(901),
  JSON.stringify({ ...point, speed: 45 }),
  JSON.stringify({ ...point, x: 1e6 }),
  JSON.stringify({ ...point, paused: 0 }),
])
  assert.equal(extract(raw), null)
for (const [g, x, z] of [
  [6, 1, 0],
  [-8, -1, 0],
  [4, 0, 1],
  [0.65, 0.6, 0.8],
  [0, 0, -1],
  [0.12, 1, 0],
]) {
  const slope = new Slope()
  for (let i = 0; i < 60; i++) {
    const result = slope.update(sample(i, g, x, z), 125 * i)
    if (i < 2) assert.equal(result, null)
    else assert(Math.abs(result - (Math.abs(g) < 0.18 ? 0 : g)) < 1e-6)
  }
}
for (const invalid of [
  { riding: false },
  { paused: true },
  { airborne: true },
  { speed: 0 },
  { braking: 0.6 },
  { x: 48 },
  { ground: 12 },
  { ny: 0.01 },
  { time: 5 },
  { time: 0.125 },
  { nx: 1 },
  { ny: undefined },
]) {
  const slope = new Slope()
  for (let i = 0; i < 3; i++) slope.update(sample(i), 125 * i)
  assert.equal(slope.grade, 6)
  assert.equal(slope.update({ ...sample(3), ...invalid }, 375), null)
  assert.equal(slope.update(sample(4), 500), null)
}
const slope = new Slope()
slope.update(sample(0), 0)
slope.update(sample(1), 125)
assert.equal(slope.update(sample(2), 1200), null)
assert.equal(slope.update(null, 1300), null)
for (const [g, f, expected] of [
  [1, 0.25, 0.25],
  [0.7, 0.5, 0.35],
  [-2, 0.5, -1],
  [-4, 1, -2],
  [18, 1, 3],
  [20, 1, null],
  [3, 2, null],
  [null, 0.5, null],
  [NaN, 0.5, null],
  [Infinity, 1, null],
])
  assert.equal(trainerGrade(g, f), expected)
const station = { name: 'Test Station', x: 10, z: -550 }
assert.deepEqual(
  stations(
    JSON.stringify([
      { ...station, other: 7 },
      { ...station, x: null },
      { ...station, z: 1e7 },
      null,
    ]),
  ),
  [station],
)
assert.deepEqual(stations('invalid'), [])
console.log(
  'OK · uphill and downhill grades, pauses, braking, jumps, stale data, limits and stations',
)
