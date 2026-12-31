import { test } from 'node:test'
import assert from 'node:assert/strict'
import { huntOutlaw, outlawTick } from './src/outlaw.js'
import { Hunt, seedRandom } from './src/sim.js'
import { encountersTick, stranger } from './src/encounter-ai.js'

function arena() {
  const g = new Hunt([], seedRandom(45))
  g.zone = 3
  g.wolf.z = 70
  g.actors = []
  g.wolves = []
  const roo = stranger('Kangaroo', 0, 0)
  g.strangers = [roo]
  return { g, roo }
}
function advance(g, seconds) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    g.time += 1 / 60
    encountersTick(g, 1 / 60)
  }
}

test('a kangaroo can down a hunter without giving the player a kill, loot or stars', () => {
  const { g, roo } = arena()
  const hunter = g.spawn('Hunter', 0, -7, 0)
  g.danger = hunter
  g.hidden = true
  advance(g, 1.5)
  assert.ok(hunter.dead && hunter.looted && !g.danger)
  assert.ok(roo.stars > 0 && roo.heat > 0)
  assert.equal(g.stars + g.wantedPoints + g.count + g.takedowns, 0)
  assert.equal(g.wolf.hp, 100)
})

test('a single boomerang leaves one edible carcass with a full feeding window', () => {
  const { g, roo } = arena()
  const prey = g.spawn('Stag', 0, -7, 0)
  const other = g.spawn('Hare', 0, -8, 0)
  advance(g, 2)
  assert.ok(prey.dead && !prey.eaten && !other.dead)
  assert.ok(prey.downAt > 0 && prey.downAt < g.time)
  assert.equal(roo.stars, 1)
  assert.equal(g.count, 0)
  g.wolf.z = -5
  g.wolf.food = 20
  assert.equal(g.target(), prey)
  g.feedOn(g.target(), 3)
  assert.ok(prey.playerFed && g.wolf.food > 20)
  assert.equal(g.count, 1)
})

test('a roo targets wild wolves, packmates, hostiles and critters while sparing dealers', () => {
  for (const kind of ['Wolf', 'Pack', 'Hound', 'Squirrel', 'Kangaroo']) {
    const { g, roo } = arena()
    const dealer = stranger('Yeti', 0, -2)
    const t = stranger(kind, 0, -6)
    g.strangers.push(dealer)
    if (kind === 'Wolf' || kind === 'Pack') {
      t.member = kind === 'Pack'
      g.wolves.push(t)
    } else {
      t.critter = kind === 'Squirrel'
      t.stun = 2
      g.strangers.push(t)
    }
    advance(g, 1)
    assert.ok(t.dead || t.wound > 0, kind)
    assert.ok(!dealer.dead && !roo.dead && roo.stars === 1)
    if (t.critter) assert.equal(t.stun, 2)
  }
})

test('committed throws can be dodged or intercepted and cover blocks them', () => {
  for (const cover of [true, false]) {
    const { g, roo } = arena()
    const prey = g.spawn('Hare', 0, -10, 0)
    advance(g, 0.3)
    assert.ok(g.projectiles.length)
    prey.x = 5
    const blocker = g.spawn('Doe', 0, -7, 0)
    if (cover) g.objects.push({ x: 0, z: -5, h: 10, r: 0.5 })
    advance(g, 1.5)
    assert.ok(!prey.dead)
    assert.equal(!!blocker.dead, !cover)
    assert.equal(roo.stars, cover ? 0 : 1)
  }
})

test('a manhunt grows from local to map-wide, directs backup to the roo and releases hunters', () => {
  const { g, roo } = arena()
  const distant = g.spawn('Hunter', 300, 0, 0)
  const rival = stranger('Kangaroo', 90, 0)
  g.strangers.push(rival)
  g.stars = 2
  g.heat = 19
  for (let i = 1; i <= 6; i++) {
    g.spawn('Hare', 0, -6, 0)
    advance(g, 3.5)
    outlawTick(g, 0.1)
    assert.equal(roo.stars, Math.min(i, 5))
    assert.equal(g.outlaw, roo)
    assert.equal(rival.stars, 0)
    const move = huntOutlaw(g, distant, 0.1)
    if (i < 5) assert.equal(move, null)
    else assert.ok(move[1] > 0 && move[0] === -Math.PI / 2)
  }
  outlawTick(g, 6)
  const backup = g.actors.filter((a) => a.hunter && a !== distant)
  assert.ok(backup.length >= 2)
  assert.ok(backup.every((a) => a.pursuit === roo && Math.hypot(a.x, a.z) < 45))
  assert.deepEqual([g.stars, g.heat, g.backup, g.heli], [2, 19, 0, null])
  g.strangers = []
  outlawTick(g, 0.1)
  assert.equal(g.outlaw, null)
  assert.equal(huntOutlaw(g, distant, 0.1), null)
  assert.ok(!distant.pursuit && !distant.alert && !distant.aimAt)
})

test('hunter fire respects cover and human bystanders, kills the outlaw and never hits the player', () => {
  const { g, roo } = arena()
  const danger = g.danger
  const h = g.spawn('Hunter', 0, -10, Math.PI)
  roo.stars = 4
  roo.heat = 40
  outlawTick(g, 0.01)
  g.clear = () => false
  assert.ok(huntOutlaw(g, h, 3)[1] > 0)
  g.clear = () => true
  g.human = true
  g.wolf.z = -3
  huntOutlaw(g, h, 3)
  assert.equal(g.shots.length, 0)
  g.wolf.x = 6
  for (let i = 0; i < 600 && !roo.dead; i++) huntOutlaw(g, h, 1 / 60)
  assert.ok(roo.dead && g.shots.length >= 2)
  assert.equal(g.wolf.hp, 100)
  assert.equal(g.danger, danger)
  assert.equal(g.stars, 0)
  outlawTick(g, 0.1)
  assert.equal(g.outlaw, null)
})

test('stars decay, competing outlaws stay independent and waves are bounded', () => {
  const { g, roo } = arena()
  const second = stranger('Kangaroo', 65, 0)
  g.strangers.push(second)
  Object.assign(roo, { stars: 5, heat: 0.2 })
  Object.assign(second, { stars: 4, heat: 30 })
  outlawTick(g, 0.1)
  assert.equal(g.outlaw, roo)
  outlawTick(g, 1)
  assert.equal(roo.stars, 4)
  roo.dead = true
  for (let i = 0; i < 300; i++) {
    second.heat = 30
    outlawTick(g, 1)
  }
  assert.equal(g.outlaw, second)
  assert.ok(g.actors.length > 0 && g.actors.length <= 18)
  for (let i = 0; i < 180; i++) outlawTick(g, 1)
  assert.equal(second.stars, 0)
  assert.equal(g.outlaw, null)
})

test('streamed Outback residents do not start hunts or consume random draws outside the biome', () => {
  const { g, roo } = arena()
  g.zone = 0
  const h = g.spawn('Hunter', 0, -6, 0)
  g.random = () => assert.fail('affected world RNG')
  advance(g, 4)
  outlawTick(g, 8)
  assert.equal(huntOutlaw(g, h, 0.1), null)
  assert.ok(!h.dead && !roo.stars)
})

test('a real wave closes on the thrower while the player stays hidden, and stops firing on death', () => {
  const { g, roo } = arena()
  g.hidden = true
  g.spawn('Hare', 0, -6, 0)
  const dt = 1 / 30
  let peak = 0
  for (let frame = 0; frame < 900 && !roo.dead; frame++) {
    g.time += dt
    outlawTick(g, dt)
    for (const h of g.actors) {
      if (!h.hunter || h.dead) continue
      const movement = huntOutlaw(g, h, dt)
      if (!movement) continue
      const [yaw, speed] = movement
      g.move(h, Math.sin(yaw) * speed * dt, -Math.cos(yaw) * speed * dt)
    }
    encountersTick(g, dt)
    peak = Math.max(peak, roo.stars)
  }
  assert.ok(peak >= 2 && g.shots.length > 0)
  assert.ok(g.actors.some((h) => h.hunter && h.dead))
  assert.ok(roo.dead)
  assert.equal(g.stars + g.takedowns, 0)
  assert.equal(g.wolf.hp, 100)
  outlawTick(g, dt)
  for (const h of g.actors) {
    if (!h.hunter || h.dead) continue
    assert.equal(huntOutlaw(g, h, dt), null)
    assert.ok(!h.rounds && !h.alert && !h.aimAt)
  }
})

test('a nearby kangaroo can hit a hunter across a biome boundary', () => {
  const { g, roo } = arena()
  g.zone = 0
  g.wolf.z = 26
  const h = g.spawn('Hunter', 0, -6, 0)
  advance(g, 1.5)
  outlawTick(g, 0.1)
  assert.ok(h.dead && roo.stars === 1 && g.outlaw === roo)
})
