import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, direction, height, seedRandom } from './src/sim.js'
import { encountersTick, stranger, throwRock } from './src/encounter-ai.js'

function arena(...strangers) {
  const g = new Hunt([], seedRandom(151))
  g.strangers = strangers
  g.actors = []
  g.wolves = []
  g.projectiles = []
  g.throwTime = g.curse = g.jumpHeight = 0
  g.woundWolf = (wolf, seconds) => {
    wolf.wound = seconds
  }
  return g
}

function advance(g, seconds) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.time += 1 / 60
    encountersTick(g, 1 / 60)
  }
}

test('a hound follows the wolf, alerts only nearby living hunters and spaces out bites', () => {
  const dog = stranger('Hound', 0, -9)
  const g = arena(dog)
  const scout = g.spawn('Hunter', 20, -8, 0)
  const far = g.spawn('Hunter', 100, -8, 0)
  const dead = g.spawn('Hunter', 0, -6, 0)
  dead.dead = true
  advance(g, 0.5)
  assert.ok(dog.z > -9 && dog.speed > 0 && dog.walk > 0)
  assert.deepEqual(scout.last, { x: 0, z: 0 })
  assert.ok(scout.search > 0 && !far.search && !dead.search)
  advance(g, 1)
  assert.equal(g.events.filter((e) => e === 'bark').length, 1)
  assert.ok(g.wolf.hp < 100)
  const hp = g.wolf.hp
  advance(g, 0.3)
  assert.equal(g.wolf.hp, hp)
})

test('a nearby packmate can be pinned for three seconds, but hidden and human players do not draw hounds', () => {
  const dog = stranger('Hound', 0, -6)
  const g = arena(dog)
  const wolf = { member: true, x: 0, z: -5 }
  g.wolves.push(wolf)
  advance(g, 1 / 60)
  assert.equal(wolf.pin, 3)
  assert.ok(wolf.wound > 0)
  assert.equal(g.wolf.hp, 100)
  for (const state of ['hidden', 'human']) {
    const game = arena(stranger('Hound', 0, -1))
    game[state] = true
    advance(game, 3)
    assert.equal(game.wolf.hp, 100)
    assert.ok(!game.events.includes('bark'))
  }
})

test('the caveman defends the entrance, respects cover and jumps, then returns to the cave', () => {
  const guard = stranger('Caveman', 0, -6)
  const g = arena(guard)
  advance(g, 2)
  assert.ok(g.wolf.hp < 100 && guard.z > -6)
  const hp = g.wolf.hp
  g.jumpHeight = 2
  advance(g, 2)
  g.jumpHeight = 0
  g.clear = () => false
  advance(g, 2)
  assert.equal(g.wolf.hp, hp)
  g.clear = () => true
  g.wolf.z = 35
  advance(g, 4)
  assert.ok(Math.hypot(guard.x, guard.z + 6) < 1)
})

test('a rabid bite starts one curse and the attacker runs away, even after its cooldown', () => {
  const rabid = stranger('Rabid human', 0, -1)
  const g = arena(rabid)
  advance(g, 1 / 60)
  assert.equal(g.curse, 45)
  assert.ok(g.wolf.hp < 100)
  advance(g, 3)
  assert.equal(g.events.filter((e) => e === 'biteCurse').length, 1)
  assert.ok(rabid.z < -8)
})

test('friendly dealers watch from their posts and never attack', () => {
  for (const kind of ['Bigfoot', 'Yeti']) {
    const a = stranger(kind, 1, 0)
    const g = arena(a)
    advance(g, 4)
    assert.ok(a.stranger && a.dealer && a.hp > 0 && !a.dead)
    assert.deepEqual([a.x, a.z, a.speed, a.attack, a.fall], [1, 0, 0, 0, 0])
    assert.equal(a.yaw, direction(a, g.wolf))
    assert.equal(g.wolf.hp, 100)
  }
})

test('a kangaroo bounds into range and its boomerang comes back after a single hit', () => {
  const roo = stranger('Kangaroo', 0, -26)
  const g = arena(roo)
  advance(g, 0.5)
  assert.ok(roo.walk > 0 && roo.z > -26)
  for (let i = 0; i < 240 && !g.projectiles.length; i++) advance(g, 1 / 60)
  const shot = g.projectiles[0]
  assert.equal(shot.kind, 'Boomerang')
  assert.ok(Number.isFinite(shot.y) && g.events.includes('boomerang'))
  let returned = false
  for (let i = 0; i < 180 && g.projectiles.includes(shot); i++) {
    const z = shot.z
    advance(g, 1 / 60)
    if (shot.z < z) returned = true
  }
  assert.ok(returned && !g.projectiles.includes(shot))
  assert.equal(g.events.filter((e) => e === 'impact').length, 1)
  assert.ok(g.wolf.hp < 100)
})

test('jumping clears both passes of a boomerang and a dead attacker cannot throw again', () => {
  const roo = stranger('Kangaroo', 0, -9)
  const g = arena(roo)
  g.jumpHeight = 2
  advance(g, 2)
  assert.ok(g.events.includes('boomerang'))
  roo.dead = true
  advance(g, 4)
  assert.equal(g.wolf.hp, 100)
  assert.equal(roo.fall, 1)
  assert.equal(roo.speed, 0)
  assert.equal(g.projectiles.length, 0)
})

function pond() {
  return stranger('Alligator', 0, -1, { x: 0, z: -6, radius: 6 })
}

test('a pond ambush gives warning, checks the shoreline again and can be evaded', () => {
  const gator = pond()
  const g = arena(gator)
  advance(g, 0.1)
  assert.ok(gator.attack > 0 && gator.attack <= 1)
  assert.equal(g.wolf.hp, 100)
  g.wolf.z = 8
  advance(g, 4)
  assert.equal(g.wolf.hp, 100)
  assert.ok(gator.z <= 1)
  g.wolf.z = 0
  advance(g, 3)
  assert.ok(g.wolf.hp < 100 && g.events.includes('snap'))
})

test('alligators wound wolves and take wildlife or hunters without awarding a player kill', () => {
  for (const kind of ['Hare', 'Hunter', 'Wolf']) {
    const g = arena(pond())
    g.wolf.z = 20
    if (kind === 'Wolf') g.wolves.push({ x: 0, z: 0, member: true })
    else g.spawn(kind, 0, 0, 0)
    g.connect = () => assert.fail('environmental attack credited to player')
    advance(g, 1.5)
    if (kind === 'Wolf') assert.ok(g.wolves[0].wound > 0)
    else assert.ok(g.actors[0].dead && Number.isFinite(g.actors[0].downAt))
    assert.equal(g.count + g.takedowns + g.stars, 0)
  }
})

test('human throws lock onto a visible hare in front, travel over terrain and resolve a single ranged hit', () => {
  const g = arena(stranger('Yeti', 0, -4))
  const hare = g.spawn('Hare', 1.4, -10, 0)
  g.spawn('Doe', 0, 3, 0)
  g.spawn('Doe', 0, -2, 0).dead = true
  const hits = []
  g.connect = (...args) => hits.push(args)
  g.human = true
  throwRock(g)
  throwRock(g)
  assert.equal(g.throwTime, 0.45)
  assert.ok(g.cooldown > 0 && g.events.includes('throw'))
  assert.equal(g.projectiles.length, 1)
  const rock = g.projectiles[0]
  assert.equal(rock.kind, 'Rock')
  assert.ok(rock.y > height(rock.x, rock.z))
  assert.equal(hits.length, 0)
  advance(g, 1)
  assert.deepEqual(hits, [[hare, true]])
  assert.equal(g.projectiles.length, 0)
})

test('rocks cannot travel through a tree, and throws are disabled in wolf form or in hiding', () => {
  const g = arena()
  g.objects.push({ x: 0, z: -4, h: 10, r: 0.55 })
  g.spawn('Hare', 0, -8, 0)
  throwRock(g)
  g.human = g.hidden = true
  throwRock(g)
  assert.equal(g.projectiles.length, 0)
  g.hidden = false
  g.connect = () => assert.fail('shot passed through a tree')
  throwRock(g)
  assert.equal(g.projectiles.length, 1)
  advance(g, 2)
  assert.equal(g.projectiles.length, 0)
})

test('a rock leads a diagonally approaching hare without homing after release', () => {
  const g = arena()
  g.human = true
  const hare = g.spawn('Hare', 0, -16, (3 * Math.PI) / 4)
  hare.speed = 7.4
  let hit
  g.connect = (target) => {
    hit = target
  }
  throwRock(g)
  const rock = g.projectiles[0]
  const yaw = rock.yaw
  for (let i = 0; i < 60; i++) {
    g.move(
      hare,
      (Math.sin(hare.yaw) * hare.speed) / 60,
      (-Math.cos(hare.yaw) * hare.speed) / 60,
    )
    advance(g, 1 / 60)
    assert.equal(rock.yaw, yaw)
  }
  assert.equal(hit, hare)
})

test('even a trunk centered exactly between rock steps stops the projectile', () => {
  const g = arena()
  g.human = true
  g.objects.push({ x: 0, z: -13 / 15, h: 10, r: 0.2 })
  throwRock(g)
  advance(g, 0.1)
  assert.equal(g.projectiles.length, 0)
})

test('a hound follows a scent from the outer edge of a backup wave', () => {
  const dog = stranger('Hound', 0, -44)
  const g = arena(dog)
  advance(g, 1)
  assert.ok(dog.z > -40)
})

test('jumping at the first warning clears the snap before landing', () => {
  const g = arena(pond())
  advance(g, 1 / 60)
  assert.ok(g.strangers[0].attack)
  for (let i = 1; i <= 60; i++) {
    const t = i / 60
    g.jumpHeight = Math.max(0, 7.8 * t - 11 * t * t)
    advance(g, 1 / 60)
  }
  assert.ok(g.events.includes('snap'))
  assert.equal(g.wolf.hp, 100)
})

test('a pinned packmate gets a chance to escape the hound after release', () => {
  const g = arena(stranger('Hound', 0, -6))
  const wolf = { member: true, x: 0, z: -5 }
  g.wolf.z = 60
  g.wolves.push(wolf)
  advance(g, 3)
  wolf.pin = wolf.wound = 0
  advance(g, 0.5)
  assert.equal(wolf.pin, 0)
})

test('a kangaroo telegraphs the throw and can be interrupted before release', () => {
  for (const interrupt of [true, false]) {
    const roo = stranger('Kangaroo', 0, -9)
    const g = arena(roo)
    advance(g, 0.1)
    assert.ok(roo.attack > 0.55)
    assert.equal(g.projectiles.length, 0)
    if (interrupt) roo.stun = 0.3
    advance(g, 0.15)
    assert.equal(g.projectiles.length, interrupt ? 0 : 1)
  }
})
