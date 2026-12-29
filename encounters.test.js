import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, seedRandom, terrain } from './src/sim.js'
import { sightingTick } from './src/sighting.js'
import { snowStep, pawRate, pawStep } from './src/paws.js'
import { renderRomance } from './src/romance.js'

test('a sighting requires a rare roll and a viable line between trees, then leaves the hunt unchanged', () => {
  const g = new Hunt(terrain(), seedRandom(451))
  const count = g.actors.length
  g.random = () => 0.02
  g.time = 45
  sightingTick(g, 0.016)
  assert.equal(g.bigfoot, null)
  g.random = () => 0
  sightingTick(g, 0.016)
  assert.equal(g.bigfoot, null)
  g.time = 90
  g.hidden = true
  sightingTick(g, 0.016)
  assert.equal(g.bigfoot, null)
  g.hidden = false
  sightingTick(g, 0.016)
  const s = g.bigfoot
  assert.ok(s && s.length >= 12)
  let crossed = false
  for (let i = 0; i < 720 && g.bigfoot; i++) {
    sightingTick(g, 1 / 60)
    if (s.walk > s.length * 0.5) crossed = true
    assert.ok(
      g.nearby(s).every((o) => Math.hypot(s.x - o.x, s.z - o.z) > o.r + 0.3),
    )
  }
  assert.ok(crossed && !g.bigfoot)
  assert.equal(g.actors.length, count)
  g.time = 135
  g.objects.length = 0
  sightingTick(g, 0.016)
  assert.equal(g.bigfoot, null)
})
test('the distant figure disappears when pursued', () => {
  const g = new Hunt(terrain(), seedRandom(23))
  g.time = 45
  g.random = () => 0
  sightingTick(g, 0.01)
  sightingTick(g, 2)
  const { x, z } = g.bigfoot
  Object.assign(g.wolf, { x, z })
  sightingTick(g, 0.2)
  assert.ok(g.bigfoot.fade > 0 && g.bigfoot.fade < 1)
  sightingTick(g, 0.4)
  assert.equal(g.bigfoot, null)
})
test('snow impacts are varied and both sound buffers have smooth ends and headroom', () => {
  const random = seedRandom(344)
  const steps = Array.from({ length: 8 }, () => snowStep(random))
  assert.notDeepEqual(steps[0], steps[1])
  const cue = renderRomance(pawRate)
  assert.equal(cue.length, 4.8 * pawRate)
  for (const take of [...steps, cue]) {
    assert.ok(take.every((v) => Math.abs(v) < 1))
    assert.ok(take.some((v) => Math.abs(v) > 0.1))
    assert.ok(Math.abs(take[0]) < 0.001 && Math.abs(take.at(-1)) < 0.001)
  }
})

test('each surface has distinct paw sounds from the same pressure and noise samples', () => {
  const takes = [0, 1, 2, 3].map((zone) => pawStep(zone, seedRandom(453)))
  for (const [i, take] of takes.entries()) {
    assert.ok(take.every((v) => Math.abs(v) < 1))
    assert.ok(take.some((v) => Math.abs(v) > 0.1))
    assert.ok(Math.abs(take[0]) < 0.001 && Math.abs(take.at(-1)) < 0.001)
    for (const prior of takes.slice(0, i)) assert.notDeepEqual(take, prior)
  }
})
