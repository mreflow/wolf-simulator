import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, seedRandom } from './src/sim.js'
import { stream } from './src/land.js'
import { populate } from './src/frontier.js'
import {
  critter,
  critterKinds,
  critterCap,
  crittersTick,
} from './src/critters.js'

const step = 1 / 60
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
function arena(...list) {
  const g = new Hunt([], seedRandom(151))
  g.strangers = list
  g.actors = []
  g.wolves = []
  g.events = []
  return g
}
function advance(g, seconds, each) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.time += step
    g.rage = Math.max(0, g.rage - step)
    g.rageWait = Math.max(0, g.rageWait - step)
    crittersTick(g, step)
    each?.(g)
  }
}
function until(g, done, limit = 20) {
  for (let i = 0; i < limit * 60 && !done(); i++) advance(g, step)
  assert.ok(done(), 'condition reached within ' + limit + ' seconds')
}
const pup = (g, x, z) => {
  const a = {
    x,
    z,
    pup: true,
    member: true,
    name: 'Pup',
    slot: 0,
    born: 0,
    food: 80,
  }
  g.wolves.push(a)
  g.packCount++
  return a
}
const kill = (g, x, z) => {
  const a = g.spawn('Hare', x, z, 0)
  a.dead = true
  a.downAt = g.time
  return a
}
const near = {
  Squirrel: [0, -5],
  Monkey: [0, -7],
  Bees: [0, -5],
  Crow: [0, -10],
  Eagle: [0, -17],
  'Honey badger': [0, -5],
}

test('tiles spawn a sparse, bounded and repeatable population away from the start', () => {
  const seen = new Set()
  for (let seed = 1; seed < 40; seed++) {
    const make = () => {
      const g = new Hunt(null, seedRandom(seed))
      g.strangers = g.strangers.filter((a) => !a.critter)
      g.critterTiles = null
      const random = g.random
      g.random = () => assert.fail('spawning must not consume the game RNG')
      crittersTick(g, step)
      g.random = random
      return g
    }
    const g = make(),
      list = g.strangers.filter((a) => a.critter)
    assert.ok(list.length <= critterCap)
    for (const a of list) {
      seen.add(a.kind)
      assert.ok(a.stranger && a.tile && a.hp > 0 && gap(a, g.wolf) > 60)
    }
    assert.deepEqual(
      list.map((a) => [a.kind, a.home.x, a.home.z]),
      make()
        .strangers.filter((a) => a.critter)
        .map((a) => [a.kind, a.home.x, a.home.z]),
    )
  }
  assert.deepEqual([...seen].sort(), [...critterKinds].sort())
})

test('travel recycles residents with their tiles without duplicating them', () => {
  const g = new Hunt(null, seedRandom(8))
  for (let i = 0; i < 40; i++) {
    g.wolf.x += 24
    stream(g)
    populate(g)
    crittersTick(g, step)
    const list = g.strangers.filter((a) => a.critter),
      tiles = new Set(g.tiles.values())
    assert.ok(list.length <= critterCap)
    assert.equal(new Set(list.map((a) => a.tile)).size, list.length)
    assert.ok(list.every((a) => tiles.has(a.tile)))
  }
})

for (const kind of critterKinds) {
  const start = () => {
    const a = critter(kind, ...near[kind]),
      g = arena(a)
    return { a, g }
  }
  test(kind + ' warns before hurting a wolf that stays put', () => {
    const { a, g } = start()
    until(g, () => a.state === 'warn')
    const at = g.time
    assert.ok(a.attack > 0 && a.aim)
    until(g, () => g.wolf.hp < 100, 6)
    assert.ok(g.time - at >= 0.5, 'warning lasted ' + (g.time - at))
    assert.ok(g.wolf.hp > 75)
  })
  test(kind + ' misses a sidestep or a jump after committing', () => {
    for (const dodge of ['step', 'jump']) {
      const { a, g } = start()
      until(g, () => a.state === 'warn' && a.locked)
      let landed = false
      for (let i = 0; i < 240 && !landed; i++) {
        if (dodge === 'jump') g.jumpHeight = 1.2
        else if (g.wolf.x < 2.6) g.wolf.x += 4.9 * step
        advance(g, step)
        landed = a.state !== 'warn' && a.state !== 'strike'
      }
      assert.ok(landed)
      assert.equal(g.wolf.hp, 100, dodge)
    }
  })
  test(
    kind + ' leaves burrowed, ended and paused games alone and can be bitten',
    () => {
      for (const state of [
        { hidden: true },
        { end: 'x' },
        { shopping: true },
        { aboard: {} },
        { courtship: {} },
      ]) {
        const { g } = start()
        Object.assign(g, state)
        advance(g, 6)
        assert.equal(g.wolf.hp, 100)
      }
      const { a, g } = start()
      const before = JSON.stringify(a)
      crittersTick(g, 0)
      assert.equal(JSON.stringify(a), before)
      until(g, () => a.state === 'warn')
      while (!a.dead) g.connect(a)
      const hp = g.wolf.hp
      advance(g, 3)
      assert.equal(g.wolf.hp, hp)
      assert.equal(a.lift, 0)
      assert.equal(a.fall, 1)
      advance(g, 30)
      assert.ok(!g.strangers.includes(a))
    },
  )
}

test('monkeys and squirrels wait up a tree, leap down and climb back', () => {
  for (const kind of ['Monkey', 'Squirrel']) {
    const a = critter(kind, 0, -6),
      g = arena(a)
    assert.ok(a.lift > 1)
    until(g, () => a.state === 'recover')
    advance(g, 0.3)
    assert.equal(a.lift, 0)
    g.hidden = true
    until(g, () => a.state === 'idle' && a.lift > 2)
    assert.ok(gap(a, a.home) < 0.8)
  }
})

test('a stunned attacker drops its attack', () => {
  const a = critter('Honey badger', 0, -2.4),
    g = arena(a)
  until(g, () => a.state === 'warn')
  g.connect(a)
  assert.ok(a.stun > 0 && !a.dead)
  advance(g, 1)
  assert.equal(g.wolf.hp, 100)
  assert.notEqual(a.state, 'strike')
})

test('no more than two critters attack the wolf at once', () => {
  const g = arena(
    ...[-2, -1, 0, 1, 2].map((x) => critter('Squirrel', x * 2, -5)),
  )
  let most = 0
  advance(g, 8, () => {
    most = Math.max(
      most,
      g.strangers.filter((a) => a.state === 'warn' || a.state === 'strike')
        .length,
    )
  })
  assert.equal(most, 2)
})

test('a honey badger crosses the forest to steal and finish a kill', () => {
  const a = critter('Honey badger', 0, -60),
    g = arena(a)
  g.wolf.x = 40
  const prey = kill(g, 0, -20),
    hunter = g.spawn('Hunter', 0, -40, 0)
  hunter.dead = true
  until(g, () => prey.meat < 57)
  assert.ok(gap(a, prey) < 1.6)
  until(g, () => prey.eaten)
  assert.ok(!hunter.eaten)
  until(g, () => gap(a, a.home) < 1.5, 30)
})

test('an undefended cub is hurt first, then killed, and leaves the pack intact', () => {
  const a = critter('Honey badger', 0, -40),
    g = arena(a),
    cub = pup(g, 0, -34),
    adult = { x: 60, z: 0, member: true, slot: 1, name: 'Ash' }
  g.wolves.push(adult)
  g.packCount++
  g.wolf.z = 30
  until(g, () => cub.wound > 0)
  assert.ok(g.wolves.includes(cub))
  assert.ok(g.rage > 0, 'the bite triggers the protective rage')
  until(g, () => !g.wolves.includes(cub))
  assert.equal(g.packCount, 1)
  assert.equal(g.lost, 1)
  assert.equal(adult.slot, 0)
  assert.ok(cub.dead)
})

test('a raging mother or a guardian drives the badger off a cub', () => {
  for (const guard of ['mother', 'guardian']) {
    const a = critter('Honey badger', 0, -12),
      g = arena(a),
      cub = pup(g, 0, -4)
    if (guard === 'guardian') {
      g.wolf.z = 60
      g.wolves.push({ x: 1, z: -4, member: true, guardian: true, slot: 1 })
    }
    until(g, () => a.flee > 0)
    assert.ok(!cub.wound)
    if (guard === 'mother') assert.ok(g.rage > 0)
    const d = gap(a, cub)
    advance(g, 2)
    assert.ok(gap(a, cub) > d)
  }
})

test('burrowed cubs are safe, and bare fixtures do not throw', () => {
  const g = arena(critter('Honey badger', 0, -6))
  const cub = pup(g, 0, -3)
  g.hidden = true
  advance(g, 10)
  assert.ok(!cub.wound && g.wolves.includes(cub))
  crittersTick({}, step)
  const empty = arena()
  crittersTick(empty, step)
  assert.equal(empty.strangers.length, 0)
})
