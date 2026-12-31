import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, seedRandom } from './src/sim.js'
import { aboardTick, board, boardingHint, crew } from './src/boarding.js'

const dt = 1 / 60
function abducted(set = {}) {
  const g = new Hunt([], seedRandom(8))
  g.actors = []
  g.wolves = []
  Object.assign(g, set)
  Object.assign(g.wolf, { x: 12, z: -7, yaw: 1.1, pitch: 0.2 })
  board(g)
  return g
}
const step = (g, n = 1, input = {}) => {
  for (let i = 0; i < n && g.aboard; i++)
    aboardTick(g, dt, { x: 0, z: 0, ...input })
}
const fight = (set) => {
  const g = abducted(set)
  step(g, 1, { skip: true })
  return g
}
const bearing = (a, b) => Math.atan2(b.x - a.x, -(b.z - a.z))
const nearest = (s) =>
  s.aliens
    .filter((a) => !a.dead)
    .sort(
      (a, b) =>
        Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z),
    )[0]
/** Hunts the crew the way a player would, turning toward the nearest. */
function clear(g, limit = 60 * 90) {
  let n = 0
  while (g.aboard?.phase === 'fight' && n++ < limit) {
    g.wolf.yaw = bearing(g.aboard, nearest(g.aboard))
    step(g, 1, { z: 1, run: true, feed: true })
  }
  return n * dt
}

test('the scan plays, then skipping or waiting only leads to the fight', () => {
  const g = abducted()
  assert.equal(g.aboard.phase, 'scan')
  assert.equal(g.aboard.remaining, crew.length)
  step(g, 60, { z: 1, feed: true })
  assert.equal(g.aboard.phase, 'scan')
  step(g, 1, { skip: true })
  assert.equal(g.aboard.phase, 'fight')
  step(g, 120, { skip: true })
  assert.equal(g.aboard.phase, 'fight')
  assert.equal(g.aboard.remaining, crew.length)
  const patient = abducted()
  step(patient, 60 * 8 + 2)
  assert.equal(patient.aboard.phase, 'fight')
})
test('movement follows the heading, frame rate aside, and leaves the ridge alone', () => {
  const g = fight()
  g.wolf.yaw = Math.PI / 2
  step(g, 30, { z: 1 })
  assert.ok(g.aboard.x > 0.8 && Math.abs(g.aboard.z) < 0.3)
  assert.deepEqual([g.wolf.x, g.wolf.z], [12, -7])
  const walked = g.aboard.x,
    h = fight()
  h.wolf.yaw = Math.PI / 2
  step(h, 30, { z: 1, run: true })
  assert.ok(h.aboard.x > walked * 1.2)
})
test('nobody leaves the hull or stands inside a console', () => {
  for (const yaw of [0, 0.3, 1, 2, 3, 4, 5, 5.9]) {
    const g = fight()
    g.wolf.yaw = yaw
    for (let i = 0; i < 400; i++) {
      step(g, 1, { z: 1, x: Math.sin(i / 20), run: true })
      for (const a of [g.aboard, ...g.aboard.aliens])
        assert.ok(Math.hypot(a.x, a.z) < 6.15 && Number.isFinite(a.x))
    }
  }
})
test('a held attack repeats, a brief tap lands, and misses hurt nobody', () => {
  const g = fight(),
    s = g.aboard,
    hp = () => s.aliens.reduce((n, a) => n + a.hp, 0),
    full = hp()
  g.wolf.yaw = Math.PI
  Object.assign(s, { x: 0, z: 4 })
  step(g, 30, { feed: true })
  assert.equal(hp(), full)
  step(g, 60)
  const a = s.aliens[0]
  Object.assign(s, { x: a.x, z: a.z + 1.4 })
  g.wolf.yaw = 0
  step(g, 1, { feed: true })
  assert.ok(s.swing > 0)
  step(g, 25)
  assert.ok(a.hp < a.max && a.hurt > 0)
  assert.ok(g.events.includes('impact'))
})
test('the crew telegraphs its shots, sidestepping works, and a hit only staggers', () => {
  const run = (dodge) => {
    const g = fight()
    g.aboard.z = 2.5
    let warned = 0
    for (let i = 0; i < 60 * 12; i++) {
      const charging = g.aboard.aliens.filter((a) => a.charge > 0)
      assert.ok(charging.length <= 1)
      warned += charging.length ? dt : 0
      step(g, 1, dodge && charging.length ? { x: 1, run: true } : {})
    }
    assert.ok(warned > 0.6)
    assert.ok(!g.end && g.aboard)
    return g
  }
  const hp = abducted().wolf.hp
  const still = run(false)
  assert.ok(still.aboard.shocks > 0)
  assert.equal(still.wolf.hp, hp)
  assert.ok(run(true).aboard.shocks < still.aboard.shocks)
})
test('striking a charging alien interrupts the shot', () => {
  const g = fight(),
    a = g.aboard.aliens[0]
  Object.assign(g.aboard, { x: a.x, z: a.z + 1.3 })
  Object.assign(a, { charge: 0.7 })
  step(g, 14, { feed: true })
  assert.equal(a.charge, 0)
})
for (const human of [false, true])
  test(`clearing the ship returns a ${human ? 'human' : 'wolf'} hybrid`, () => {
    const g = fight({ human, shift: human ? 1 : 0, curse: human ? 30 : 0 })
    const seconds = clear(g)
    assert.ok(seconds > 4 && seconds < 60, seconds + ' s')
    assert.equal(g.aboard.phase, 'return')
    assert.equal(g.aboard.remaining, 0)
    g.events.length = 0
    step(g, 10, { skip: true })
    assert.ok(g.aboard, 'the return is not skipped')
    step(g, 60 * 5)
    assert.equal(g.aboard, null)
    assert.equal(g.hybrid, 75)
    assert.equal(g.humanHybrid, human)
    assert.equal(g.human, human)
    assert.equal(g.curse, 0)
    assert.equal(g.wolf.energy, 100)
    assert.deepEqual(
      [g.wolf.x, g.wolf.z, g.wolf.yaw, g.wolf.pitch],
      [12, -7, 1.1, 0.2],
    )
    assert.ok(g.events.includes('release'))
  })
test('stronger forms clear the ship in fewer blows', () => {
  const blows = (set) => {
    const g = fight(set)
    clear(g)
    return g.aboard.blows
  }
  assert.ok(blows({ robot: 20 }) < blows({}))
})
test('hints name the right control and the crew left', () => {
  const g = abducted()
  assert.match(boardingHint(g, false), /Enter/)
  assert.match(boardingHint(g, true), /Tap/)
  step(g, 1, { skip: true })
  assert.match(boardingHint(g, false), /Z/)
  assert.match(boardingHint(g, true), /Bite/)
  assert.match(boardingHint(g, false), /4/)
  g.aboard = null
  assert.equal(boardingHint(g, false), '')
})
