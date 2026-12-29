import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, seedRandom } from './src/sim.js'
import { stream, regionAt } from './src/land.js'
import { mapRange } from './src/radar.js'
import { wallet } from './src/trade.js'
function arena() {
  const g = new Hunt([], seedRandom(15))
  g.actors = []
  g.wolves = []
  return g
}
function play(g, sec, input = {}) {
  for (let i = 0; i < Math.round(sec * 60); i++)
    g.tick(1 / 60, { x: 0, z: 0, ...input })
}
function member(g, food, pup = false) {
  const a = {
    name: 'Test',
    member: true,
    food,
    pup,
    slot: g.packCount++,
    joined: -10,
    born: 0,
    x: 0,
    z: 1,
    yaw: 0,
    wait: 0,
    speed: 0,
    cool: 0,
    bite: 0,
    steps: 0,
    mark: 0,
    patrol: 60,
  }
  g.wolves.push(a)
  return a
}
test('fresh worlds differ and old tiles regenerate with the same colliders and biomes', () => {
  const g = new Hunt(null, seedRandom(55)),
    other = new Hunt(null, seedRandom(66))
  const start = g.tiles.get('0:0')
  assert.notDeepEqual(start, other.tiles.get('0:0'))
  const zones = new Set()
  for (let i = 0; i < 24; i++) {
    g.wolf.x = 200 * i
    g.wolf.z = -100 * i
    stream(g)
    assert.equal(g.tiles.size, 49)
    zones.add(g.zone)
    assert.equal(g.zone, regionAt(g.seed, g.wolf.x, g.wolf.z))
  }
  assert.equal(zones.size, 4)
  assert.ok(!g.tiles.has('0:0'))
  Object.assign(g.wolf, { x: 0, z: 0 })
  stream(g)
  assert.deepEqual(g.tiles.get('0:0'), start)
})
test('travel, mark, and keep local wildlife and map coverage well beyond the old boundary', () => {
  const g = new Hunt(null, seedRandom(88))
  g.wolf.x = 1550
  play(g, 0.1)
  g.move(g.wolf, 1, 0)
  assert.ok(g.wolf.x > 1548)
  assert.ok(
    g.actors.filter((a) => Math.hypot(a.x - g.wolf.x, a.z - g.wolf.z) < 125)
      .length > 25,
  )
  const initial = g.territory
  play(g, 2, { mark: true })
  assert.ok(g.inside && g.territory > initial)
  play(g, 0.1, { scent: true })
  assert.ok(mapRange(g) > 1550)
  const range = mapRange(g)
  g.wolf.x = 0
  play(g, 0.1, { scent: true })
  assert.equal(mapRange(g), range)
})
test('a pup and mate approach the kill and eat, leaving a player portion', () => {
  const g = arena()
  const pup = member(g, 30, true),
    mate = member(g, 36)
  const deer = g.spawn('Doe', 0, -4, 0)
  g.connect(deer)
  play(g, 3.3)
  assert.ok(pup.food > 50 && mate.food > 70)
  assert.equal(g.packMeals, 2)
  assert.ok(!deer.eaten)
  g.feedOn(deer, 3)
  assert.ok(deer.playerFed)
  assert.equal(g.count, 1)
  play(g, 0.1)
  assert.ok(deer.eaten)
})
test('a small kill cannot feed a large pack or be eaten twice by the player', () => {
  const g = arena()
  for (let i = 0; i < 7; i++) member(g, 31, !!i)
  const rabbit = g.spawn('Hare', 0, -1, 0)
  g.connect(rabbit)
  play(g, 4)
  assert.equal(g.packMeals, 1)
  assert.equal(rabbit.meat, 40)
  g.feedOn(rabbit, 3)
  g.feedOn(rabbit, 3)
  assert.equal(g.count, 1)
  assert.ok(rabbit.eaten)
})
test('pups hunt without the player, and starving wolves can die individually', () => {
  const g = arena()
  const pup = member(g, 15, true)
  const hare = g.spawn('Hare', 0, -6, 0)
  play(g, 9)
  assert.ok(hare.dead)
  assert.ok(pup.food > 20)
  g.actors = []
  const starving = member(g, 0)
  const lone = member(g, 0)
  lone.member = false
  g.packCount--
  lone.home = { x: 0, z: 1 }
  play(g, 21)
  assert.ok(!g.wolves.includes(starving) && !g.wolves.includes(lone))
  assert.equal(g.packCount, 1)
  assert.equal(g.lost, 1)
})
test('whiskey is automatic on contact at a sprint and blocked by cover', () => {
  const g = arena()
  g.bottles.push({ x: 0, z: -1.6, time: -1 })
  g.objects.push({ x: 0, z: -0.8, r: 0.3, h: 8 })
  play(g, 0.1)
  assert.equal(g.fury, 0)
  g.objects = []
  play(g, 0.1)
  assert.ok(g.fury > 14)
  g.bottles.push({ x: 0, z: -3, time: g.time })
  play(g, 0.5, { z: 1, run: true })
  assert.ok(g.goggles > 17 && !g.bottles.length)
})
function firing(stars) {
  const g = arena()
  Object.assign(g, { stars, heat: 55, backup: 50, random: () => 0 })
  const h = g.spawn('Hunter', 0, -7, Math.PI)
  h.alert = 0.999
  play(g, 1 / 60)
  return { g, h }
}
test('three stars switch to timed bursts, then a reload', () => {
  const low = firing(2),
    high = firing(3)
  for (const { g } of [low, high]) play(g, 0.8)
  assert.equal(low.g.wolf.hp, 66)
  assert.equal(high.g.wolf.hp, 49)
  assert.equal(high.g.events.filter((e) => e.burst).length, 3)
  assert.ok(high.h.reload > 2)
})
test('cover, bite and moon transformation interrupt an automatic burst', () => {
  for (const kind of ['cover', 'bite', 'moon']) {
    const { g, h } = firing(3)
    if (kind === 'cover') g.objects.push({ x: 0, z: -3, h: 10, r: 0.4 })
    if (kind === 'bite') g.connect(h)
    if (kind === 'moon') {
      g.time = 96
      g.shift = 1
    }
    play(g, 1)
    assert.equal(g.wolf.hp, 83, kind)
    assert.ok(!h.rounds, kind)
  }
})
test('all six equipment effects apply in game and disappear when removed', () => {
  const g = arena()
  const a = (g.account = wallet({
    owned: ['crown', 'ranger', 'beanie', 'rescue', 'night', 'plaid'],
    hat: 'beanie',
    coat: 'plaid',
  }))
  g.time = 65
  play(g, 1)
  assert.ok(g.cold > 1.9 && g.cold < 2.2)
  a.hat = 'crown'
  a.coat = 'night'
  g.wolf.energy = 0
  const start = g.wolf.food
  play(g, 1)
  assert.ok(g.wolf.energy > 20 && start - g.wolf.food < 0.21)
  a.coat = 'rescue'
  g.gunshot(34)
  assert.ok(g.wolf.hp > 76)
  a.coat = null
  g.gunshot(34)
  assert.ok(g.wolf.hp < 43)
  g.time = 12
  a.hat = 'ranger'
  const h = g.spawn('Hunter', 0, -21, Math.PI)
  play(g, 0.15)
  assert.equal(h.alert, 0)
  a.hat = null
  play(g, 0.15)
  assert.ok(h.alert > 0)
})

test('opening chase stays clear of trees and early rifle fire on varied maps', () => {
  for (const i of [5, 6, 24, 32, 38]) {
    const g = new Hunt(null, seedRandom(3231 + i * 333333))
    for (let n = 0; n < 8 * 40 && !g.count; n++)
      g.tick(1 / 40, { x: 0, z: 1, feed: true, run: true })
    assert.equal(g.count, 1, 'world seed ' + g.seed)
    assert.ok(g.actors[0].playerFed)
  }
})
test('a reserved portion expires for hungry wolves unless the player is feeding', () => {
  for (const feeding of [false, true]) {
    const g = arena()
    const prey = g.spawn('Doe', 0, -1.5, 0)
    g.connect(prey)
    prey.meat = 40
    g.time = 19.8
    const pup = member(g, 20, true)
    play(g, 2.9, { feed: feeding })
    if (feeding) {
      assert.ok(g.feed > 2 && !prey.eaten)
      play(g, 0.3, { feed: true })
      assert.equal(g.count, 1)
      assert.equal(g.packMeals, 0)
    } else {
      assert.equal(g.packMeals, 1)
      assert.ok(pup.food > 40)
    }
  }
})
