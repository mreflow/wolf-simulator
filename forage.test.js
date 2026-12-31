import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, seedRandom } from './src/sim.js'
import { cell, stream } from './src/land.js'
import { forage, forageHint, shoot } from './src/forage.js'
import { stranger } from './src/encounter-ai.js'

function hunt(objects = []) {
  const g = new Hunt(objects, seedRandom(73))
  g.actors = []
  g.strangers = []
  return g
}

test('sparse mushrooms stream deterministically, and eaten caps stay gone on return', () => {
  const g = hunt(null),
    twin = hunt(null)
  const visit = (x, z) => {
    Object.assign(g.wolf, { x, z })
    stream(g)
    forage(g, 0, {})
  }
  visit(0, 0)
  const rngCheck = twin.random()
  forage(twin, 0, {})
  assert.deepEqual(g.mushrooms, twin.mushrooms)
  assert.equal(g.random(), rngCheck)
  const original = g.mushrooms.slice()
  assert.ok(original.length > 3 && original.length < 35)
  for (const m of original)
    assert.ok(
      g.objects.every((o) => Math.hypot(o.x - m.x, o.z - m.z) > o.r + 0.5),
    )
  const first = original.find((m) => Math.hypot(m.x, m.z) < 15)
  visit(first.x, first.z)
  assert.match(forageHint(g, false), /E.*mushroom/i)
  assert.match(forageHint(g, true), /Use.*mushroom/i)
  g.wolf.energy = 10
  forage(g, 0.1, { use: true })
  assert.equal(g.trip, 24)
  assert.equal(g.wolf.energy, 100)
  assert.equal(g.nearMushroom, null)
  visit(800, -400)
  assert.ok(
    g.mushrooms.length > 0 &&
      g.mushrooms.every((m) => g.tiles.has(cell(m.x) + ':' + cell(m.z))),
  )
  visit(0, 0)
  assert.deepEqual(
    g.mushrooms,
    original.filter((m) => m !== first),
  )
  forage(g, 25, {})
  assert.equal(g.trip, 0)
})

test('use requires a fresh press, free hands and a reachable mushroom', () => {
  const g = hunt()
  g.mushrooms = [
    { x: 1, z: 0 },
    { x: 2, z: 0 },
  ]
  g.nearTrap = {}
  forage(g, 0, { use: true })
  g.nearTrap = null
  forage(g, 0, { use: true })
  assert.equal(g.trip, 0)
  forage(g, 0, {})
  forage(g, 0, { use: true })
  forage(g, 1, { use: true })
  assert.equal(g.trip, 23)
  assert.deepEqual(g.mushrooms, [{ x: 2, z: 0 }])
  g.objects.push({ x: 1, z: 0, r: 0.4, h: 5 })
  forage(g, 0, {})
  forage(g, 0, { use: true })
  assert.equal(g.mushrooms.length, 1)
})

test('only humans collect a rifle, once per hunter and independent of bones', () => {
  const g = hunt()
  const a = g.spawn('Hunter', 0, -2.6, 0)
  Object.assign(a, { dead: true, looted: true })
  forage(g, 0, {})
  assert.equal(g.ammo, 0)
  g.human = true
  forage(g, 0, {})
  assert.match(forageHint(g, false), /rifle/i)
  assert.equal(g.ammo, 0)
  g.wolf.z = -0.2
  forage(g, 0, {})
  forage(g, 0, {})
  assert.equal(g.ammo, 5)
  assert.equal(a.rifleTaken, true)
  assert.deepEqual(g.events, ['reload'])
  assert.equal(forageHint(g, false), '')
})

test('closest aligned hit spends one round, triggers standard hunter credit, recoil and cooldown', () => {
  const g = hunt()
  g.human = true
  g.ammo = 2
  const far = g.spawn('Stag', 0, -36, 0)
  const near = g.spawn('Hunter', 0, -18, 0)
  shoot(g)
  shoot(g)
  assert.equal(g.ammo, 1)
  assert.equal(g.shots.length, 1)
  assert.equal(g.shots[0].hit, true)
  assert.equal(g.shots[0].tz, near.z)
  assert.ok(near.dead && !far.dead)
  assert.equal(g.takedowns, 1)
  assert.equal(g.recoil, 0.18)
  assert.ok(g.events.includes('rifle'))
  forage(g, 0.2, {})
  assert.equal(g.recoil, 0)
  g.cooldown = 0
  shoot(g)
  assert.ok(far.dead)
  g.cooldown = 0
  shoot(g)
  assert.equal(g.ammo, 0)
  assert.equal(g.shots.length, 2)
})

test('cover, friendly dealers and poor aim prevent damage, misses still spend ammo', () => {
  const g = hunt([{ x: 0, z: -9, r: 1, h: 6 }])
  g.human = true
  g.ammo = 3
  const a = g.spawn('Stag', 0, -20, 0)
  const dealer = stranger('Yeti', 0, -6)
  g.strangers.push(dealer)
  shoot(g)
  assert.equal(g.shots[0].hit, false)
  g.objects = []
  g.cooldown = 0
  g.wolf.pitch = 1.2
  shoot(g)
  assert.equal(g.shots[1].hit, false)
  assert.ok(!dealer.dead && !a.dead)
  assert.equal(g.ammo, 1)
  g.cooldown = 0
  g.human = false
  shoot(g)
  assert.equal(g.ammo, 1)
})

test('a blocked tracer ends at cover and downward misses land close', () => {
  const g = hunt([{ x: 0, z: -9, r: 1, h: 6 }])
  g.human = true
  g.ammo = 2
  shoot(g)
  assert.ok(Math.abs(g.shots[0].tz + 9) < 1)
  g.cooldown = 0
  g.wolf.pitch = -0.8
  shoot(g)
  assert.ok(g.shots[1].tz > -3 && g.shots[1].tz < 0)
})

test('two standard rounds fell a bear and living strangers can be hit', () => {
  const g = hunt()
  g.human = true
  g.ammo = 3
  const bear = g.spawn('Bear', 0, -12, 0)
  const hound = stranger('Hound', 0, -22)
  g.strangers.push(hound)
  shoot(g)
  assert.equal(bear.hp, 2)
  assert.ok(bear.angry)
  g.cooldown = 0
  shoot(g)
  assert.ok(bear.dead)
  g.cooldown = 0
  shoot(g)
  assert.ok(hound.dead)
})

test('rifle pickups respect cover, human form, airborne movement and hidden state', () => {
  const g = hunt([{ x: 0, z: -1, r: 0.35, h: 4 }])
  g.human = true
  const a = g.spawn('Hunter', 0, -2, 0)
  a.dead = true
  forage(g, 0, {})
  assert.equal(g.ammo, 0)
  g.objects = []
  for (const key of ['hidden', 'jumpHeight', 'lift', 'dig']) {
    g[key] = 1
    forage(g, 0, {})
    assert.equal(g.ammo, 0)
    g[key] = 0
  }
  forage(g, 0, {})
  assert.equal(g.ammo, 5)
  g.human = false
  forage(g, 0, {})
  shoot(g)
  assert.equal(g.ammo, 5)
})

test('a nearby trap or trader takes priority on the very first use frame', () => {
  for (const type of ['trap', 'trader']) {
    const g = hunt()
    g.mushrooms = [{ x: 1, z: 0 }]
    if (type === 'trap') g.traps.push({ x: 0, z: 2, armed: true, until: 100 })
    else g.strangers.push(stranger('Yeti', 0, 2))
    forage(g, 0, { use: true })
    assert.equal(g.trip, 0)
    assert.equal(g.nearMushroom, null)
  }
})
