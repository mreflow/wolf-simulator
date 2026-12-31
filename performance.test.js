import test from 'node:test'
import assert from 'node:assert/strict'
import { packBody, unpackBody } from './src/rig-file.js'
import { hare } from './src/wildlife/hare.js'
test('baked model renders exactly the original attributes, skinning, fur and indices', () => {
  const b = hare(false)
  const file = packBody(b),
    copy = unpackBody(file)
  const a = b.geometry(),
    c = copy.geometry()
  for (const [name, attr] of Object.entries(a.attributes))
    assert.deepEqual(c.attributes[name].array, attr.array)
  assert.deepEqual(c.index.array, a.index.array)
  assert.deepEqual(copy.geometry(c).index.array, b.geometry(a).index.array)
  assert.throws(() => unpackBody(file.slice(0, -4)))
})
import { unpackPair } from './src/rig-file.js'
test('the two detail levels are independently addressable from one download', () => {
  const a = packBody(hare(false)),
    b = packBody(hare(true))
  const file = new Uint8Array(a.byteLength + b.byteLength)
  file.set(new Uint8Array(a))
  file.set(new Uint8Array(b), a.byteLength)
  const [far, near] = unpackPair(file.buffer)
  assert.ok(far.p.length < near.p.length)
})
import { qualityFor, thinkStep, sceneryQueue } from './src/performance.js'
import { Hunt, seedRandom } from './src/sim.js'
test('presets keep a full quality ceiling and scale down high under load', () => {
  const levels = ['low', 'medium', 'high', 'ultra'].map((q) => qualityFor(q, 0))
  assert.deepEqual(
    levels.map((q) => q.shadows),
    [768, 1024, 2048, 2048],
  )
  assert.ok(qualityFor('high', 24).fur < levels[2].fur)
  assert.equal(qualityFor('ultra', 30), levels[3])
  assert.equal(qualityFor('bogus', 0), levels[2])
})
test('distant idle wildlife thinks less often without losing time or delaying danger', () => {
  const a = {},
    dt = 1 / 60
  let time = 0,
    runs = 0
  for (let i = 0; i < 60; i++) {
    const step = thinkStep(a, 98, dt, 0)
    time += step
    if (step) runs++
  }
  assert.ok(runs <= 12 && Math.abs(1 - time) < dt)
  assert.equal(thinkStep(a, 98, dt, 0), 0)
  a.alert = 1
  assert.equal(thinkStep(a, 98, dt, 0), 2 * dt)
  a.alert = 0
  assert.equal(thinkStep(a, 20, dt, 0), dt)
})
test('scenery builds nearby and forward cells first, reuses existing cells', () => {
  const g = new Hunt(null, seedRandom(3))
  g.vx = 10
  const loaded = new Map([[g.tiles.get('0:0'), true]])
  const queue = sceneryQueue(g.tiles, loaded, g)
  assert.equal(queue.length, 48)
  assert.ok(
    queue.indexOf(g.tiles.get('2:0')) < queue.indexOf(g.tiles.get('-2:0')),
  )
  assert.ok(
    queue.indexOf(g.tiles.get('0:1')) < queue.indexOf(g.tiles.get('3:3')),
  )
})
import { packGeometry, readGeometry } from './src/geometry-file.js'
import { gatorGeometry } from './src/alligator.js'
test('baked scene parts retain geometry, skinning and custom shader attributes', () => {
  const geo = gatorGeometry()
  const parts = readGeometry(packGeometry({ alligator: geo }))
  for (const [key, a] of Object.entries(geo.attributes))
    assert.deepEqual(parts.alligator.attributes[key].array, a.array)
  assert.deepEqual(parts.alligator.index.array, geo.index.array)
})
import { terrainPixels } from './src/contours.js'
test('atlas tiles agree exactly on overlapping world coordinates', () => {
  const a = terrainPixels({ seed: 100, x: 0, z: 0, size: 128 }, 64)
  const b = terrainPixels({ seed: 100, x: 32, z: 0, size: 128 }, 64)
  assert.equal(a.length, 64 * 64 * 4)
  assert.equal(a[3], 255)
  for (let j = 0; j < 64; j++)
    assert.deepEqual(
      a.slice((64 * j + 8) * 4, (64 * j + 64) * 4),
      b.slice(64 * j * 4, (64 * j + 56) * 4),
    )
})
test('adaptive high reacts to sustained slow frames, recovers gradually and respects manual presets', async () => {
  const { frameBudget } = await import('./src/performance.js')
  const next = frameBudget(),
    steady = qualityFor('high', 0)
  assert.equal(next('high', 0, 0.08), steady)
  for (let i = 0; i < 100; i++) next('high', 0, 1 / 35)
  const reduced = next('high', 0, 1 / 35)
  assert.ok(reduced.pixels < steady.pixels && reduced.fur < steady.fur)
  for (let i = 0; i < 100; i++) assert.equal(next('high', 0, 1 / 60), reduced)
  for (let i = 0; i < 360; i++) next('high', 0, 1 / 60)
  assert.equal(next('high', 0, 1 / 60), steady)
  for (let i = 0; i < 200; i++)
    assert.equal(next('ultra', 30, 1 / 20), qualityFor('ultra', 0))
  assert.equal(next('high', 0, 1 / 60), steady)
})

test('storm visibility cuts only distant scenery, leaving nearby cover at full detail', async () => {
  const { sceneryLimit } = await import('./src/performance.js')
  assert.equal(sceneryLimit(0), 100)
  assert.equal(sceneryLimit(undefined), 100)
  assert.ok(sceneryLimit(0.8) > sceneryLimit(1))
  assert.ok(sceneryLimit(1) >= 70 && sceneryLimit(1) < 80)
})
