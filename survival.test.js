import { finishShip } from './ship-replay.mjs'
import { courtshipLength, familyAt } from './src/pack.js'
import { mapRange } from './src/radar.js'
import { wounded, wanted } from './src/survival.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, seedRandom } from './src/sim.js'
import { camp } from './src/survival.js'

function arena(time = 0) {
  const g = new Hunt([], seedRandom(992))
  g.actors = []
  g.time = time
  return g
}
function advance(g, sec, input = {}) {
  for (let i = 0; i < Math.round(60 * sec); i++)
    g.tick(1 / 60, { x: 0, z: 0, ...input })
}
const tree = { x: 2, z: 0, h: 10, r: 0.3 }
test('thermal slows world time and survival counts active seconds', () => {
  const g = arena()
  advance(g, 4, { vision: true })
  assert.ok(Math.abs(g.survived - 4) < 0.001 && Math.abs(g.time - 1.4) < 0.001)
  g.end = 'Starved'
  advance(g, 5)
  assert.ok(g.survived < 4.01)
})
test('a ground mark claims land once per hold, then shrinks and expires', () => {
  const g = arena(180)
  g.wolf.x = 75
  advance(g, 0.1)
  assert.ok(!g.inside)
  const initial = g.territory
  advance(g, 5, { mark: true })
  assert.ok(g.inside && g.territory > initial)
  assert.equal(g.claims.length, 2)
  assert.ok(g.claims[1].r < 29)
  const expanded = g.territory
  advance(g, 18)
  assert.ok(g.territory < expanded)
  advance(g, 165, { dig: true })
  assert.equal(g.claims.length, 0)
  assert.equal(g.territory, 0)
})
test('howl restores stamina with a finite buff and cooldown', () => {
  const g = arena()
  g.wolf.energy = 1
  advance(g, 0.1, { howl: true })
  assert.ok(g.boost > 13 && g.howlWait > 35 && g.wolf.energy === 100)
  advance(g, 15)
  advance(g, 0.1, { howl: true })
  assert.equal(g.boost, 0)
  advance(g, 22)
  advance(g, 0.1, { howl: true })
  assert.ok(g.boost > 13)
})
test('blizzard hurts in the open, digging protects from cold and gunfire, holding exit does not retrigger it', () => {
  const g = arena(59)
  advance(g, 17)
  assert.ok(g.cold === 100 && g.wolf.hp < 100)
  g.time = 60
  g.spawn('Hunter', 0, -8, Math.PI)
  advance(g, 1.6, { dig: true })
  assert.ok(g.hidden)
  const hp = g.wolf.hp
  advance(g, 8)
  assert.equal(g.wolf.hp, hp)
  assert.equal(g.cold, 0)
  assert.ok(!g.danger)
  advance(g, 1, { dig: true })
  assert.ok(!g.hidden)
  advance(g, 0.1)
  advance(g, 0.1, { dig: true })
  assert.ok(g.hidden)
  advance(g, 0.1, { z: 1 })
  assert.ok(!g.hidden)
})
test('the first full moon changes the player until dawn, the next moon does not', () => {
  const g = arena(84)
  advance(g, 3)
  assert.ok(g.night > 0 && g.human)
  g.time = 174
  advance(g, 3)
  assert.ok(!g.human)
  g.time = 268
  advance(g, 4)
  assert.equal(g.day, 2)
  assert.ok(g.night > 0.5 && !g.full && !g.human)
})
test('UFO lifts prey, hunters and player in the open while tree canopy is safe', () => {
  for (const protectedByTree of [false, true]) {
    const g = arena(3 * 180 + 103)
    if (protectedByTree) g.objects.push(tree)
    g.flightDay = 4
    g.ufo = { x: 0, z: 0, age: 9 }
    const hunter = g.spawn('Hunter', -2, -1, 0)
    const prey = g.spawn('Doe', -3, 1, 0)
    advance(g, 3)
    assert.ok(hunter.abducted && prey.abducted)
    assert.equal(g.lift > 0, !protectedByTree)
    advance(g, 2)
    assert.equal(!!g.aboard, !protectedByTree)
    assert.ok(!g.end)
  }
})
test('a wolf can escape the beam before being taken', () => {
  const g = arena(3 * 180 + 103)
  g.flightDay = 4
  g.ufo = { x: 0, z: 0, age: 9 }
  advance(g, 2.2)
  assert.ok(g.lift > 0)
  g.objects.push(tree)
  advance(g, 3)
  assert.equal(g.lift, 0)
  assert.equal(g.wolf.pull, 0)
})
test('bear ambush is edible, a spotted wolf gets clawed', () => {
  const g = arena()
  const bear = g.spawn('Bear', 0, -1.8, 0)
  advance(g, 3.5, { stalk: true, feed: true })
  assert.ok(bear.dead && bear.eaten && g.count === 1)
  assert.equal(g.wolf.hp, 100)
  const other = g.spawn('Bear', 0, -2, Math.PI)
  advance(g, 0.1)
  assert.ok(other.angry && g.wolf.hp === 73)
  advance(g, 0.1, { feed: true, stalk: true })
  assert.equal(other.hp, 3)
})
test('repeated hunter hits cause limp, blood and death, tracking works without sight', () => {
  const g = arena()
  g.random = () => 0
  const a = g.spawn('Hunter', 0, -10, 0)
  g.fire(a, 10)
  assert.equal(g.wolf.hp, 66)
  advance(g, 0.4, { z: -1, stalk: true })
  assert.ok(g.limp > 21 && g.blood.length && a.search > 0 && a.readTrack > 0)
  assert.ok(g.speed < 2.1)
  g.fire(a, 10)
  assert.ok(g.limp > 31 && g.wolf.hp === 32)
  g.fire(a, 10)
  assert.equal(g.wolf.hp, 0)
  assert.equal(g.end, 'Taken down')
})
test('barbecue restores health, warmth, hunger and gait, then needs time to recharge', () => {
  const g = arena(33)
  Object.assign(g.wolf, camp, { food: 6 })
  g.cold = 92
  g.gunshot(34)
  advance(g, 0.1, { use: true })
  assert.ok(g.wolf.food > 99 && g.wolf.hp === 100 && !g.limp && !g.cold)
  advance(g, 0.1)
  g.gunshot(34)
  advance(g, 0.1, { use: true })
  assert.equal(g.wolf.hp, 66)
})
test('only sustained takedowns bring helicopters and sleds, trees block aerial fire', () => {
  for (const cover of [true, false]) {
    const g = arena()
    if (cover) g.objects.push(tree)
    g.random = () => 0
    for (let i = 1; i <= 21; i++) {
      const a = g.spawn('Hunter', 0, -1, 0)
      a.flask = false // Isolate aerial damage from automatic invulnerability.
      g.connect(a)
      g.connect(a)
      assert.equal(g.stars, [1, 4, 8, 14, 21].filter((n) => i >= n).length)
      assert.equal(!!g.heli, i === 21)
    }
    advance(g, 4.2)
    assert.ok(g.actors.filter((a) => a.sled).length >= 2)
    assert.equal(g.wolf.hp, cover ? 100 : 81)
    g.heat = 0.1
    advance(g, 0.3)
    assert.ok(g.stars === 4 && !g.heli)
    wanted(g)
    assert.equal(g.stars, 4)
  }
})
test('blood draws fins and a damaging breach, eating ends pursuit', () => {
  const g = arena()
  g.gunshot(34)
  advance(g, 12)
  assert.equal(g.sharks.length, 0)
  advance(g, 3)
  assert.equal(g.sharks.length, 1)
  advance(g, 3.2)
  assert.equal(g.wolf.hp, 42)
  const doe = g.spawn('Doe', 0, -1, 0)
  doe.dead = true
  g.hurt = 0
  g.feedOn(doe, 3)
  assert.ok(!g.limp && !g.bleed && !g.sharks.length)
})
test('a quick heal prevents sharks while a den breaks pursuit', () => {
  const g = arena()
  g.gunshot(34)
  advance(g, 4)
  Object.assign(g.wolf, camp)
  advance(g, 0.1, { use: true })
  advance(g, 18)
  assert.ok(!g.sharks.length && !g.bleed)
  g.gunshot(34)
  advance(g, 14.6)
  assert.ok(g.sharks.length)
  advance(g, 1.6, { dig: true })
  assert.ok(g.hidden && !g.sharks.length)
})
test('a dropped bottle protects against damage and doubles bite strength, two bottles give temporary goggles', () => {
  const g = arena()
  const a = g.spawn('Hunter', 0, -1, 0)
  a.flask = true
  g.connect(a)
  g.connect(a)
  assert.equal(g.bottles.length, 1)
  advance(g, 0.75)
  assert.ok(!g.bottles.length && g.fury > 14 && !g.goggles)
  g.gunshot(34)
  wounded(g, 27, 'Mauled by a bear')
  assert.ok(!g.limp && g.wolf.hp === 100)
  const stag = g.spawn('Stag', 0, -1, 0)
  g.connect(stag)
  assert.ok(stag.dead)
  const b = g.spawn('Hunter', 0, -1, 0)
  b.flask = true
  g.connect(b)
  assert.ok(b.dead)
  advance(g, 0.8)
  assert.ok(g.goggles > 17)
  g.stars = 0
  advance(g, 19)
  assert.ok(!g.fury && !g.goggles)
  g.gunshot(34)
  assert.equal(g.wolf.hp, 66)
})
test('eight unique adult wolves can each start a family, offspring cannot be partners', () => {
  const g = arena()
  const adults = g.wolves.slice()
  for (const adult of adults) {
    Object.assign(adult, { x: 0, z: -1 })
    advance(g, courtshipLength + 0.15, { bond: true })
    advance(g, 0.1)
  }
  assert.equal(g.packCount, 14)
  assert.equal(g.wolves.filter((a) => a.pup).length, 4)
  assert.equal(g.wolves.filter((a) => a.guardian).length, 2)
  advance(g, 1, { bond: true })
  assert.equal(g.packCount, 14)
  assert.equal(g.mate, null)
})
test('family follows the player, pups patrol and grow the minimap before returning', () => {
  const g = arena()
  const a = g.wolves[0]
  Object.assign(a, { x: 0, z: -2 })
  advance(g, courtshipLength + 0.15, { bond: true })
  const start = mapRange(g)
  advance(g, 4, { z: 1 })
  advance(g, 19)
  assert.ok(Math.hypot(a.x - g.wolf.x, a.z - g.wolf.z) < 6)
  assert.ok(g.pupMarks >= 1)
  assert.ok(mapRange(g) > start)
  assert.ok(
    g.wolves
      .filter((a) => a.pup)
      .every((a) => Math.hypot(a.x - g.wolf.x, a.z - g.wolf.z) < 9),
  )
})
test('adult companions intercept an aiming hunter and earn a wanted star', () => {
  const g = arena()
  Object.assign(g.wolves[0], { x: 0, z: -2 })
  advance(g, courtshipLength + 0.15, { bond: true })
  const hunter = g.spawn('Hunter', 0, -4, Math.PI)
  advance(g, 3.5)
  assert.ok(hunter.dead && g.takedowns === 1 && g.stars === 1)
  assert.equal(g.wolf.hp, 100)
})
test('consumed animals replenish at a distance during long runs', () => {
  const g = arena(54)
  const doe = g.spawn('Doe', 0, -2, 0)
  doe.dead = doe.eaten = true
  advance(g, 1.1)
  const fresh = g.actors[0]
  assert.ok(!fresh.dead && !fresh.eaten && Math.hypot(fresh.x, fresh.z) > 35)
  assert.equal(g.actors.length, 1)
})
test('a long hunt reuses old distant hunter slots and keeps fresh bodies markable', () => {
  const g = arena()
  const fallen = g.spawn('Hunter', 0, -41, 0)
  g.connect(fallen)
  g.connect(fallen)
  const other = g.spawn('Hunter', 0, -8, 0)
  assert.equal(g.actors.length, 2)
  g.time += 85
  const replacement = g.spawn('Hunter', 0, -40, 0)
  assert.deepEqual(g.actors, [replacement, other])
})
test('an uninterrupted multi-day run has repeating full moons, weather, and visits', () => {
  const g = arena()
  const fullMoons = new Set(),
    visits = new Set(),
    weather = new Set()
  for (let i = 0; i < 680; i++) {
    advance(g, 1, { dig: true })
    if (g.aboard) finishShip(g)
    if (g.full) fullMoons.add(g.day)
    if (g.ufo) visits.add(g.day)
    weather.add(g.weather)
  }
  assert.deepEqual([...fullMoons], [1, 4])
  assert.ok(visits.has(1) && visits.size <= 2)
  assert.deepEqual([...weather], ['Clear', 'Rain', 'Blizzard'])
  assert.ok(!g.end && g.survived > 679)
})

test('a new family appears only after courtship, without advancing survival or repeating on hold', () => {
  const g = arena()
  Object.assign(g.wolves[0], { x: 0, z: -3 })
  advance(g, 0.1, { bond: true })
  const elapsed = g.survived
  assert.ok(g.courtship && !g.packCount)
  advance(g, 1.7, { bond: true })
  assert.ok(g.courtship.nuzzle > 0 && g.wolves[0].z > -2)
  advance(g, 1.2, { bond: true })
  assert.equal(g.courtship.privacy, 1)
  advance(g, 1.3, { bond: true })
  assert.ok(g.courtship.rise > 0 && !g.packCount)
  assert.ok(g.courtship.caption.includes('Mating'))
  advance(g, familyAt - 4.8, { bond: true })
  assert.ok(!g.packCount)
  assert.equal(g.survived, elapsed)
  advance(g, 1, { bond: true })
  assert.equal(g.packCount, 3)
  assert.equal(g.courtship.privacy, 0)
  const z = g.wolves.at(-1).z
  advance(g, 1.7, { bond: true })
  assert.ok(g.wolves.at(-1).z < z - 1)
  Object.assign(g.wolves[1], { x: 0, z: -2 })
  advance(g, 1, { bond: true })
  assert.equal(g.courtship, null)
  assert.equal(g.packCount, 3)
})
test('one carrier per four spawns including backup, with no consecutive carriers', () => {
  const g = new Hunt([], seedRandom(443))
  const hunters = g.actors.filter((a) => a.hunter)
  while (hunters.length < 100) hunters.push(g.spawn('Hunter', 0, -1, 0))
  for (let i = 0; i < 100; i += 4) {
    assert.equal(hunters.slice(i, i + 4).filter((h) => h.flask).length, 1)
  }
  assert.ok(!hunters.some((a, i) => a.flask && hunters[i + 1]?.flask))
  for (const a of hunters) {
    g.connect(a)
    g.connect(a)
  }
  assert.equal(g.bottles.length, 25)
})
test('pack kills add half credit after the first star and do not queue extra waves', () => {
  const g = arena()
  wanted(g)
  advance(g, 4.1)
  assert.equal(g.actors.length, 1)
  for (let i = 0; i < 5; i++) wanted(g, true)
  assert.equal(g.stars, 1)
  assert.equal(g.wantedPoints, 3.5)
  assert.ok(g.backup > 20)
  wanted(g, true)
  assert.equal(g.stars, 2)
  for (let i = 0; i < 33; i++) wanted(g, true)
  assert.equal(g.stars, 4)
  wanted(g, true)
  assert.equal(g.stars, 5)
})
function withFamily() {
  const g = arena()
  Object.assign(g.wolves[0], { x: 0, z: -2 })
  advance(g, courtshipLength + 0.15, { bond: true })
  return g
}
test('young pups defend a wounded parent through the rifle reload', () => {
  const g = withFamily()
  const parent = g.wolves[0]
  Object.assign(parent, { x: 0, z: -5 })
  const hunter = g.spawn('Hunter', 0, -13, Math.PI)
  g.random = () => 0
  hunter.alert = 0.998
  advance(g, 1 / 60)
  assert.equal(hunter.aimAt, parent)
  assert.ok(parent.wound && hunter.reload > 4)
  assert.equal(g.wolf.hp, 100)
  assert.equal(g.shots.at(-1).tz, -5)
  advance(g, 3.6)
  assert.ok(hunter.dead && parent.wound > 0 && !parent.bite)
  assert.ok(g.wolves.filter((a) => a.pup).every((a) => a.cool || a.steps > 10))
  advance(g, 1.5)
  assert.equal(parent.wound, 0)
})
test('pack splits up to intercept two shooters, even when both miss', () => {
  const g = withFamily()
  const left = g.spawn('Hunter', -10, -6, Math.PI)
  const right = g.spawn('Hunter', 10, -6, Math.PI)
  g.random = () => 0.999
  g.fire(left, 12)
  g.fire(right, 12)
  advance(g, 0.3)
  for (const h of [left, right])
    assert.ok(g.wolves.some((a) => a.intercept === h))
  assert.equal(g.wolf.hp, 100)
  advance(g, 4)
  assert.ok(left.dead && right.dead)
  assert.equal(g.stars, 1)
  assert.equal(g.wantedPoints, 1.5)
})

test('transformation cancels ground and helicopter aim until dawn', () => {
  const g = arena(96)
  const h = g.spawn('Hunter', 0, -5, Math.PI)
  Object.assign(h, { aimAt: g.wolf, alert: 0.999 })
  Object.assign(g, {
    shift: 0.499,
    stars: 5,
    heat: 55,
    backup: 50,
    heli: { x: 0, z: -4, aim: 0.999, reload: 0 },
    random: () => 0,
  })
  advance(g, 4)
  assert.ok(g.human && !h.aimAt && !h.alert && !g.heli.aim)
  assert.equal(g.events.filter((e) => e.type === 'shot').length, 0)
  assert.equal(g.wolf.hp, 100)
  g.time = 178
  advance(g, 4)
  assert.ok(!g.human && g.wolf.hp < 100 && g.heli.reload > 0)
})
test('hunters can shoot a pack wolf during the full moon, but hold fire across a human', () => {
  const g = withFamily()
  g.time = 96
  g.shift = 1
  g.random = () => 0
  const wolf = g.wolves[0]
  Object.assign(wolf, { x: 0, z: -5 })
  const h = g.spawn('Hunter', 0, -10, Math.PI)
  Object.assign(h, { aimAt: wolf, alert: 0.999 })
  advance(g, 1 / 60)
  assert.ok(g.human && wolf.wound && h.reload > 4)
  assert.equal(g.wolf.hp, 100)
  const other = g.spawn('Hunter', 0, 6, 0)
  g.fire(other, 11, wolf)
  assert.equal(g.shots.length, 1)
  assert.equal(other.reload, 0)
})
test('a fresh takedown diverts a lunging shark, keeps the bone and gives time to heal', () => {
  const g = arena()
  g.gunshot(34)
  g.bleed = 90
  advance(g, 0.1)
  const fin = g.sharks[0]
  Object.assign(fin, { phase: 'breach', x: 0, z: 1, age: 0.3 })
  const h = g.spawn('Hunter', 0, -1, 0)
  h.flask = false // The shark should be able to bite after the distraction.
  g.connect(h)
  g.connect(h)
  g.backup = 35
  advance(g, 0.1)
  assert.equal(fin.bait, g.bait)
  assert.ok(fin.z < 1 && fin.phase !== 'breach')
  assert.equal(g.account.bones, 1)
  advance(g, 3)
  assert.ok(g.sharks.every((s) => Math.hypot(s.x - h.x, s.z - h.z) < 6))
  advance(g, 7)
  assert.equal(g.wolf.hp, 66)
  assert.ok(g.sharks.every((s) => s.bait === g.bait))
  advance(g, 2)
  assert.ok(!g.bait && g.sharks.every((s) => !s.bait))
  advance(g, 4)
  assert.ok(g.wolf.hp < 66)
})
test('a pack kill draws sharks to the hunter and eating still clears pursuit', () => {
  const g = withFamily()
  g.gunshot(34)
  g.bleed = 89
  const h = g.spawn('Hunter', 1, -6, Math.PI)
  h.hp = 1
  h.alert = 0.7
  advance(g, 2)
  assert.ok(h.dead && g.bait && g.sharks[0].bait)
  assert.equal(g.bait.x, h.x)
  const doe = g.spawn('Doe', 0, -1, 0)
  doe.dead = true
  g.hurt = 0
  g.feedOn(doe, 3)
  advance(g, 0.2)
  assert.ok(!g.bleed && !g.sharks.length)
})
