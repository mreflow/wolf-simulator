import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { Hunt, seedRandom } from './src/sim.js'
import { shots } from './src/intro-scenes.js'
import { placed } from './src/ears.js'
import {
  bearing,
  find,
  position,
  progress,
  packReport,
  report,
  side,
  spoken,
  surroundings,
  vitals,
} from './src/senses.js'

function hunt() {
  const g = new Hunt([], seedRandom(5))
  g.actors = []
  g.wolves = []
  return g
}
test('directions follow the way the wolf faces', () => {
  const g = hunt()
  const stag = g.spawn('Stag', 10, 0, 0)
  assert.equal(side(bearing(g.wolf, stag)), 'right')
  assert.ok(placed(bearing(g.wolf, stag), 10).pan > 0.9)
  g.wolf.yaw = Math.PI / 2
  assert.equal(side(bearing(g.wolf, stag)), 'ahead')
  assert.ok(Math.abs(placed(bearing(g.wolf, stag), 10).pan) < 0.01)
  g.wolf.yaw = Math.PI
  assert.equal(side(bearing(g.wolf, stag)), 'left')
  assert.match(report(g, stag), /^Stag, 10 meters left, calm/)
  assert.match(position(g), /^Facing south/)
})
test('distance and facing change what you hear', () => {
  assert.ok(placed(0, 5).gain > placed(0, 30).gain)
  // Still audible at the edge of earshot.
  assert.ok(20 * Math.log10(placed(0, 48).gain) > -30)
  assert.ok(placed(Math.PI, 5).cutoff < placed(0, 5).cutoff)
})
test('tracking sorts by distance and drops what is gone', () => {
  const g = hunt()
  const far = g.spawn('Doe', 0, -20, 0),
    near = g.spawn('Hare', 0, -8, 0),
    hunter = g.spawn('Hunter', 5, -9, 0)
  assert.deepEqual(find(g, 1), [near, far])
  assert.deepEqual(find(g, 2), [hunter])
  near.dead = true
  assert.deepEqual(find(g, 1), [far])
  assert.deepEqual(find(g, 6), [near])
  near.eaten = true
  assert.deepEqual(find(g, 6), [])
  hunter.alert = 0.5
  hunter.aimAt = g.wolf
  assert.match(surroundings(g), /^Hunter, 10 meters ahead right, aiming at you/)
  assert.match(vitals(g), /Health 100, stamina 100, food 76/)
})
test('screen text becomes speakable', () => {
  assert.equal(spoken('E  ·  Eat at barbecue'), 'Press E: Eat at barbecue')
  assert.equal(spoken('Feeding  ·  33%'), 'Feeding')
  assert.equal(spoken('Hit  ·  Find cover'), 'Hit. Find cover')
})
test('every game message reaches the queue once', () => {
  const g = hunt()
  g.say('one')
  g.say('two')
  assert.deepEqual(g.messages, ['one', 'two'])
})
test('every recording the code names is on disk', () => {
  const code = readFileSync('src/ears.js', 'utf8')
  const names = code
    .slice(
      code.indexOf('const files = ['),
      code.indexOf(']', code.indexOf('const files = [')),
    )
    .match(/'[^']+'/g)
    .map((s) => s.slice(1, -1))
  assert.equal(names.length, 32)
  for (const n of names) assert.ok(existsSync(`public/audio/sfx/${n}.mp3`), n)
  for (const file of ['ears', 'blind'])
    for (const [, n] of readFileSync(`src/${file}.js`, 'utf8').matchAll(
      /\bhit\('([^']+)'/g,
    ))
      assert.ok(names.includes(n), n)
  const lines = shots.flatMap((s) => s.lines)
  lines.forEach((_, i) =>
    assert.ok(existsSync(`public/audio/story/${i + 1}.mp3`)),
  )
})

test('spoken updates use the current biome, area and individual pack hunger', () => {
  const g = hunt()
  g.zone = 2
  g.territory = 1.37
  g.packCount = 2
  g.wolves = [
    { member: true, name: 'Aspen', food: 52, feeding: true },
    { member: true, name: 'Pup', food: 0 },
    { member: false, name: 'Luna', food: 2 },
  ]
  assert.match(position(g), /Amber Highlands/)
  assert.match(
    progress(g, String, 'Day 1', 100),
    /best 100.*1.37 hectares of territory.*pack of 3/,
  )
  assert.match(vitals(g), /Lowest pack food. Pup is starving/)
  assert.equal(packReport(g), 'Aspen food 52 percent, eating. Pup is starving')
})
test('spoken scent warning uses the same distance and cover as prey detection', () => {
  const g = hunt()
  g.wind = 0
  const deer = g.spawn('Doe', 0, -20, 0)
  assert.doesNotMatch(report(g, deer), /smell/)
  deer.z = -15
  assert.match(report(g, deer), /smell/)
  g.hidden = true
  assert.doesNotMatch(report(g, deer), /smell/)
})
test('tracking skips pack leftovers and distinguishes a burst from a reload', () => {
  const g = hunt()
  const deer = g.spawn('Doe', 0, -2, 0)
  deer.dead = true
  deer.playerFed = true
  assert.deepEqual(find(g, 6), [])
  const hunter = g.spawn('Hunter', 0, -8, 0)
  hunter.rounds = 2
  hunter.reload = 0.135
  assert.match(report(g, hunter), /firing a burst/)
  hunter.rounds = 0
  hunter.reload = 3
  assert.match(report(g, hunter), /reloading/)
})

test('landmarks include cave cover and dealers while traps are threats', () => {
  const g = hunt()
  const dealer = { x: 4, z: 0, kind: 'Yeti', dealer: true, stranger: true }
  const trap = { x: 1, z: 1, armed: true, label: 'Hunter trap' }
  g.strangers = [dealer]
  g.caves = [{ x: 0, z: 0 }]
  g.traps = [trap]
  g.cover = g.inCave = true
  assert.deepEqual(find(g, 9), [g.caves[0], dealer])
  assert.deepEqual(find(g, 2), [trap])
  assert.match(position(g), /cave shelter/i)
  assert.match(surroundings(g), /cave shelter/i)
  g.robot = 15
  assert.match(vitals(g), /robot.*15 seconds/i)
})
