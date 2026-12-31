import { finishShip } from './ship-replay.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, seedRandom, height } from './src/sim.js'
import { stream, regionAt } from './src/land.js'
import { wounded } from './src/survival.js'
function arena() {
  const g = new Hunt([], seedRandom(8))
  g.actors = []
  g.wolves = []
  return g
}
function step(g, n = 1, input = {}) {
  for (let i = 0; i < n; i++) g.tick(1 / 60, { x: 0, z: 0, ...input })
}
function member(g, pup = false) {
  const w = {
    x: 0,
    z: 0,
    yaw: 0,
    name: 'Scout',
    joined: -10,
    born: 0,
    member: true,
    pup,
    patrol: 99,
    speed: 0,
    steps: 0,
    cool: 0,
    bite: 0,
    food: 90,
    slot: g.packCount++,
  }
  g.wolves.push(w)
  return w
}
test('jump uses stamina, lands once and requires releasing the key', () => {
  const g = arena()
  step(g, 15, { jump: true })
  assert.ok(g.jumpHeight > 0.8 && g.wolf.energy < 100 && !g.bite)
  step(g, 80, { jump: true })
  assert.equal(g.jumpHeight, 0)
  assert.deepEqual(
    g.events.filter((e) => ['jump', 'land'].includes(e)),
    ['jump', 'land'],
  )
  step(g)
  step(g, 1, { jump: true })
  assert.ok(g.jumpVelocity > 0)
})
test('the first night always takes the player, even sprinting, covered or in a den', () => {
  for (const mode of ['sprint', 'tree', 'cave', 'den']) {
    const g = arena()
    g.time = 99
    g.random = () => 0.99
    if (mode === 'tree') g.objects.push({ x: 2, z: 0, r: 0.3, h: 10 })
    if (mode === 'cave') g.caves.push({ x: 0, z: 2 })
    const input =
      mode === 'sprint' ? { run: true, z: -1 } : { dig: mode === 'den' }
    step(g, 170, input)
    assert.ok(!g.ufo)
    if (mode === 'den') assert.ok(g.hidden)
    if (mode === 'tree' || mode === 'cave') assert.ok(g.cover)
    step(g, 25, input)
    assert.ok(g.ufo, mode)
    step(g, 540, input)
    assert.ok(g.aboard?.human && !g.hidden && !g.ufo, mode)
    assert.equal(g.events.filter((e) => e === 'ufo').length, 1)
    finishShip(g)
    step(g, 120)
    assert.ok(g.humanHybrid && !g.ufo && !g.aboard)
  }
})
test('later visits roll once at 12 percent and can release a wolf hybrid', () => {
  const g = arena()
  g.time = 4 * 180 + 102
  g.random = () => 0.12
  step(g)
  g.random = () => 0
  step(g, 60)
  assert.ok(!g.ufo)
  g.time = 5 * 180 + 102
  g.random = () => 0.119
  step(g)
  assert.ok(g.ufo)
  g.ufo = { x: 0, z: 0, age: 9 }
  step(g, 265)
  assert.ok(g.aboard && !g.end)
  const before = g.survived
  step(g, 180, { z: 1, feed: true })
  assert.equal(g.survived, before)
  assert.equal(g.wolf.z, 0)
  step(g, 1, { skip: true })
  assert.equal(g.aboard.phase, 'fight')
  finishShip(g)
  assert.ok(!g.aboard && g.hybrid && !g.human && !g.lift && !g.wolf.pull)
  step(g)
  assert.ok(g.attackPower >= 2 && g.defense > 0)
})
test('robot core overrides the human curse temporarily and expires', () => {
  const g = arena()
  g.curse = 45
  step(g, 65)
  assert.ok(g.human)
  g.cores = [{ x: 0, z: 0 }]
  step(g, 2)
  assert.ok(!g.human && g.robot && !g.cores.length && g.defense >= 40)
  wounded(g, 20, 'test')
  assert.ok(g.wolf.hp >= 88)
  g.robot = 0.01
  step(g, 60)
  assert.ok(!g.robot && g.human)
})
test('veterans survive a pack rush, limit attackers and resist repeated interruption', () => {
  const g = arena()
  g.time = 720
  g.stars = 5
  g.heat = 40
  g.backup = 20
  for (let i = 0; i < 6; i++) member(g)
  step(g)
  assert.equal(g.pressure, 10)
  const h = g.spawn('Hunter', 0, -1, Math.PI)
  h.alert = 0.8
  step(g)
  assert.equal(h.hp, 2)
  assert.equal(g.wolves.filter((w) => w.intercept === h).length, 2)
  assert.ok(h.alert > 0 && h.stun < 0.3)
  g.connect(h)
  assert.equal(h.alert, 0)
})
test('hounds escort backup hunters and their trapline can wound both generations', () => {
  const g = arena()
  g.stars = 3
  g.heat = 40
  step(g, 2)
  assert.ok(g.strangers.some((a) => a.kind === 'Hound'))
  assert.ok(g.traps.some((t) => t.armed && Math.hypot(t.x, t.z) > 8))
  const t = g.traps[0]
  Object.assign(g.wolf, { x: t.x, z: t.z })
  step(g)
  assert.ok(g.pinned && g.wolf.hp < 100 && t.triggered)
  const pup = member(g, true)
  g.traps.push({ x: 0, z: 0, armed: true })
  step(g)
  assert.ok(pup.wound && pup.pin && g.rage && g.attackPower >= 2)
})
test('jump clears a trap and a separate trap can be disarmed at reach', () => {
  const g = arena()
  step(g, 16, { jump: true })
  const t = { x: 0, z: 0, armed: true }
  g.traps.push(t)
  step(g)
  assert.ok(t.armed && !g.pinned)
  g.wolf.z = 1.9
  step(g, 60)
  step(g, 75, { use: true })
  assert.ok(!t.armed && !t.triggered && g.wolf.hp === 100)
})
test('pond banks and cave interiors stay clear, spawn guards and stream in bounded numbers', () => {
  const g = new Hunt(null, seedRandom(244))
  step(g)
  const p = g.ponds[0],
    c = g.caves[0]
  assert.ok(p && c)
  assert.equal(height(p.x, p.z), height(p.x + p.radius - 1, p.z))
  assert.ok(
    !g.objects.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < p.radius + o.r),
  )
  assert.ok(
    g.strangers.some((a) => a.kind === 'Alligator') &&
      g.strangers.some((a) => a.kind === 'Caveman'),
  )
  assert.ok(
    g.clear(c, { x: c.x, z: c.z - 5 }) && !g.clear(c, { x: c.x, z: c.z - 10 }),
  )
  let roo = false
  for (let i = 0; i < 50; i++) {
    g.wolf.x = 100 * i
    stream(g)
    step(g)
    assert.ok(g.strangers.length < 90)
    if (g.zone === 3)
      roo ||= g.strangers.some(
        (a) => a.kind === 'Kangaroo' && regionAt(g.seed, a.x, a.z) === 3,
      )
  }
  assert.ok(roo)
})
test('defensive trades require bones and cannot be bought twice', () => {
  const g = arena()
  g.strangers = [
    {
      x: 0,
      z: -2,
      kind: 'Bigfoot',
      dealer: true,
      walk: 0,
      yaw: 0,
      speed: 0,
      attack: 0,
      home: { x: 0, z: -2 },
    },
  ]
  step(g, 1, { use: true })
  assert.equal(g.defense, 0)
  g.account.bones = 10
  step(g)
  step(g, 2, { use: true })
  const after = g.account.bones
  assert.ok(after < 10 && g.defense > 0)
  step(g)
  step(g, 1, { use: true })
  assert.equal(g.account.bones, after)
})
test('goals award once per run and never end the hunt', () => {
  const g = arena()
  step(g)
  assert.ok(g.goal)
  g.count = 3
  step(g, 30)
  assert.ok(g.completed.includes('meal') && !g.end)
  assert.equal(g.events.filter((e) => e === 'achievement').length, 1)
})
test('standing still behind ten defenders becomes progressively riskier against the same three hunters', () => {
  function fight(stars, days) {
    let loss = 0
    for (let i = 0; i < 16; i++) {
      const g = arena()
      g.random = seedRandom(i * 529)
      g.stars = stars
      g.time = days * 180
      g.heat = 50
      g.backup = 10
      for (let j = 0; j < 10; j++)
        Object.assign(member(g), { x: j % 2 ? 1 : -1, z: 2 + j * 0.4 })
      step(g)
      for (const x of [-7, 0, 7]) g.spawn('Hunter', x, -15, Math.PI)
      step(g, 480)
      loss += 100 - g.wolf.hp
    }
    return loss / 16
  }
  const early = fight(1, 0),
    mid = fight(3, 1),
    late = fight(5, 4)
  assert.ok(early < mid && mid < late, JSON.stringify({ early, mid, late }))
})
test('low rocks can be jumped but the same jump never crosses a tree', () => {
  const cross = (rock) => {
    const g = arena()
    g.objects = [{ x: 0, z: -2.3, h: 0.6, r: 0.45, rock }]
    step(g, 42, { jump: true, z: 1, run: true })
    return g.wolf.z
  }
  assert.ok(cross(true) < -5)
  assert.ok(cross(false) > -2)
})
test('a hound cannot instantly pin a guardian coming out of a trap', () => {
  const g = arena()
  const a = member(g)
  a.guardian = true
  g.wolf.z = 6
  g.traps = [{ x: 0, z: 0, armed: true }]
  step(g, 211)
  assert.ok(!a.pin && a.wound < 0.55)
  g.strangers.push({
    kind: 'Hound',
    stranger: true,
    x: a.x,
    z: a.z,
    walk: 0,
    attack: 0,
    cooldown: 0,
    home: { x: 0, z: 0 },
  })
  step(g, 36)
  assert.ok(!a.pin)
})
test('the scan ends automatically, clearing the ship releases the wolf, and the following two nights are quiet', () => {
  const g = arena()
  g.random = () => 0
  g.time = 102
  step(g)
  Object.assign(g.ufo, { age: 9, x: 0, z: 0 })
  step(g, 750)
  assert.equal(g.aboard.phase, 'fight')
  finishShip(g)
  assert.ok(!g.aboard && g.hybrid > 74)
  for (const night of [2, 3, 4]) {
    g.time = (night - 1) * 180 + 102
    step(g)
    assert.equal(!!g.ufo, night === 4)
  }
})
test('real player attack throws a projectile, hits a hare and never lunges toward it', () => {
  const g = arena()
  g.curse = 40
  step(g, 60)
  const rabbit = g.spawn('Hare', 0, -7, Math.PI)
  rabbit.stun = 2
  g.attack()
  assert.equal(g.projectiles[0].kind, 'Rock')
  step(g, 22)
  assert.ok(rabbit.dead && g.wolf.z === 0 && !g.bite)
})
test('caves protect from snow, and the glacier wrap halves cold buildup in the open', () => {
  const g = arena()
  g.caves = [{ x: 0, z: 1 }]
  g.time = 62
  step(g, 60)
  assert.ok(!g.cold && g.cover && g.completed.includes('cave'))
  g.wolf.z = 8
  g.wrap = true
  step(g, 60)
  assert.ok(Math.abs(g.cold - 3.5) < 0.01)
})
test('disarm range alone does not make nearby pups immune to traps', () => {
  const g = arena()
  const pup = member(g, true)
  g.wolf.z = 2
  g.traps.push({ x: 0, z: 0, armed: true })
  step(g)
  assert.ok(pup.pin > 0 && g.rage && !g.pinned)
})
test('old hounds leave the simulation and trap-layers wait until close to the pack', () => {
  const g = arena()
  g.stars = 4
  g.heat = 40
  step(g)
  assert.ok(g.traps.length && g.traps.length < g.actors.length)
  const h = g.actors.find((a) => a.trapReady)
  Object.assign(h, { x: 18, z: 0 })
  step(g)
  assert.ok(g.traps.some((a) => a.x === 18))
  const dog = g.strangers.find((a) => a.kind === 'Hound')
  Object.assign(dog, { dead: true, downAt: -32 })
  step(g)
  assert.ok(!g.strangers.includes(dog))
})
