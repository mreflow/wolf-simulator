import { finishShip } from './ship-replay.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, seedRandom } from './src/sim.js'
import { board } from './src/frontier.js'
import { stranger } from './src/encounter-ai.js'
import { find, name } from './src/senses.js'
const make = () => {
  const g = new Hunt([], seedRandom(55))
  g.actors = []
  return g
}
function step(g, n = 1, keys = {}) {
  for (let i = 0; i < n; i++) g.tick(1 / 60, { x: 0, z: 0, ...keys })
}
test('alien parents have visibly identified hybrid pups with inherited powers even after recovery', () => {
  const g = make()
  g.hybrid = 1
  Object.assign(g.wolves[0], { x: 0, z: -2 })
  step(g, 1, { bond: true })
  step(g, 585)
  const pups = g.wolves.filter((a) => a.pup)
  assert.equal(pups.length, 2)
  assert.ok(pups.every((a) => a.alien && a.name.includes('Alien')))
  step(g, 65)
  assert.equal(g.hybrid, 0)
  g.woundWolf(pups[0], 10)
  assert.ok(pups[0].wound < 10)
})
test('an abducted human keeps their form and protection after the last alien falls', () => {
  const g = make()
  g.human = true
  g.shift = 1
  board(g)
  step(g, 1, { skip: true })
  assert.equal(g.aboard.phase, 'fight')
  finishShip(g)
  assert.ok(g.human && g.humanHybrid && g.hybrid)
  const h = g.spawn('Hunter', 0, -6, Math.PI)
  step(g, 180)
  assert.ok(g.human && !h.alert && g.wolf.hp === 100)
  g.hybrid = 0.1
  step(g, 100)
  assert.ok(!g.human && !g.humanHybrid)
})
test('pickup, shoot, use last round, revert to stones, and never duplicate ammo', () => {
  const g = make()
  Object.assign(g, { curse: 40, human: true, shift: 1 })
  const h = g.spawn('Hunter', 1, 0, 0)
  Object.assign(h, { dead: true, looted: true, downAt: 0, fall: 1 })
  assert.ok(find(g, 6).includes(h) && name(g, h).includes('Rifle'))
  step(g)
  assert.equal(g.ammo, 5)
  const prey = g.spawn('Stag', 0, -10, 0)
  g.attack()
  assert.ok(prey.dead && g.ammo === 4)
  g.ammo = 1
  step(g, 36)
  g.attack()
  step(g, 36)
  g.attack()
  assert.ok(g.projectiles.some((a) => a.kind === 'Rock') && g.ammo === 0)
})
test('eating a mushroom boosts attacks and movement until it expires', () => {
  const g = make()
  g.mushrooms = [{ x: 0, z: 1 }]
  step(g, 1, { use: true, z: 1 })
  assert.ok(g.trip && g.speed > 6 && g.attackPower === 2)
  g.trip = 0.001
  step(g, 1, { z: 1 })
  assert.ok(!g.trip && g.speed < 5 && g.attackPower === 1)
})
test('five-star Outback kangaroo draws patrols without inflating wolf stars', () => {
  const g = make()
  const roo = stranger('Kangaroo', -12, -15)
  Object.assign(roo, { stars: 5, heat: 25 })
  g.strangers.push(roo)
  const h = g.spawn('Hunter', 0, -10, Math.PI)
  step(g, 2)
  assert.equal(h.pursuit, roo)
  assert.equal(g.stars, 0)
})
