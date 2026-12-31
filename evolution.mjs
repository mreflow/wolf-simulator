import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { disablePointerLock } from './headless.mjs'
import { mkdir } from 'node:fs/promises'
await mkdir('/tmp/frost-wild', { recursive: true })
const b = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1.5,
  })
  await disablePointerLock(p)
  const errors = [],
    workers = [],
    assets = []
  p.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  p.on('worker', (w) => workers.push(w.url()))
  p.on('response', (r) => {
    if (r.url().endsWith('.bin')) assets.push(r.url())
    if (r.status() >= 400) errors.push(r.url())
  })
  p.on('console', (m) => {
    if (m.type() === 'warning') console.warn(m.text().slice(0, 190))
    if (m.type() === 'error') {
      errors.push(m.text())
      console.error(m.text().slice(0, 400))
    }
  })
  await p.routeWebSocket('**/*', () => {})
  await p.addInitScript(() => localStorage.setItem('frostpine.intro', 'seen'))
  await p.goto('http://127.0.0.1:5187/')
  await p.waitForSelector('#start svg')
  await p.evaluate(async () => {
    const mod = (name) =>
      import(
        performance
          .getEntriesByType('resource')
          .find((e) => e.name.includes('/src/' + name + '.js')).name
      )
    const { Hunt } = await mod('sim')
    window.critter = (await mod('critters')).critter
    window.board = (await mod('boarding')).board
    const tick = Hunt.prototype.tick
    Hunt.prototype.tick = function (...args) {
      window.sim = this
      if (!window.freeze) tick.apply(this, args)
    }
    window.step = (input = {}) =>
      tick.call(sim, 1 / 60, { x: 0, z: 0, ...input })
  })
  await p.click('#settings')
  const select = p.locator('#quality')
  assert.equal(await select.inputValue(), 'high')
  await select.selectOption('low')
  await p.getByText('Done', { exact: true }).click()
  await p.click('#start')
  await p.waitForFunction(() => window.sim?.time > 0.35)
  const width = () => p.locator('#forest canvas').evaluate((el) => el.width)
  const low = await width()
  for (const mode of ['medium', 'ultra', 'high']) {
    await p.keyboard.press('p')
    await p.locator('#panel').getByText('Settings', { exact: true }).click()
    await select.selectOption(mode)
    await p.getByText('Done', { exact: true }).click()
    await p.getByText('Resume', { exact: true }).click()
    await p.waitForTimeout(250)
    assert.ok((await width()) > low)
  }
  assert.equal(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem('frostpine')).quality,
    ),
    'high',
  )
  console.log('Four graphics presets, live resize and persistence')
  const shot = async (name) => {
    await p.waitForTimeout(450)
    await p.screenshot({
      path: '/tmp/frost-wild/' + name + '.jpg',
      quality: 85,
      scale: 'css',
    })
    console.log(name)
  }
  await p.evaluate(() => {
    const m = sim.mushrooms.find((m) => Math.hypot(m.x, m.z) < 12)
    Object.assign(sim.wolf, { x: m.x, z: m.z + 2, pitch: -0.3 })
    sim.actors.forEach((a) => (a.eaten = true))
    window.stag = sim.spawn('Stag', -2.4, -13, 1)
    stag.stun = 20
    sim.spawn('Hunter', 0.4, -14, 3).stun = 20
  })
  await p.waitForFunction(() => sim.nearMushroom)
  await shot('caps')
  await p.keyboard.press('e')
  await p.waitForFunction(() => sim.trip > 0 && sim.attackPower === 2)
  await p.evaluate(() => {
    sim.wolf.pitch = 0
  })
  await p.waitForFunction(() => sim.trip < 22.6)
  await shot('dream')
  await p.evaluate(() => {
    sim.trip = 0.001
    sim.shift = 1
    sim.curse = 45
    sim.human = true
    const a = sim.spawn('Hunter', sim.wolf.x - 0.5, sim.wolf.z - 0.25, 0)
    Object.assign(a, { dead: true, fall: 1, downAt: 0 })
  })
  await p.waitForFunction(
    () =>
      sim.ammo === 5 && !document.querySelector('#forest canvas').style.filter,
  )
  await shot('armed')
  await p.keyboard.press('z')
  await p.waitForFunction(() => sim.ammo === 4 && stag.dead)
  await p.evaluate(() => {
    window.freeze = true
    board(sim)
    step({ skip: true })
    for (let i = 0; i < 3500 && sim.aboard; i++) {
      const s = sim.aboard
      const d = (a) => Math.hypot(s.x - a.x, s.z - a.z)
      const a = s.aliens.filter((a) => !a.dead).sort((a, b) => d(a) - d(b))[0]
      if (a) sim.wolf.yaw = Math.atan2(a.x - s.x, s.z - a.z)
      step({ z: a && d(a) > 1.1 ? 1 : 0, feed: true, run: true })
    }
    if (!sim.human || !sim.humanHybrid || !sim.hybrid)
      throw Error('lost alien human')
    window.freeze = false
  })
  await p.keyboard.press('v')
  await p.evaluate(() => {
    sim.wolf.yaw = Math.PI - 0.3
  })
  await shot('hybrid-human')
  await p.evaluate(() => {
    Object.assign(sim, {
      human: false,
      shift: 0,
      humanHybrid: false,
      hybrid: 0,
    })
    Object.assign(sim.wolf, { x: 0, z: 0, yaw: 0 })
    for (const a of sim.actors) a.eaten = true
    for (const [i, kind] of [
      'Honey badger',
      'Crow',
      'Squirrel',
      'Bees',
      'Monkey',
      'Eagle',
    ].entries()) {
      const a = critter(
        kind,
        ((i % 3) - 1) * 1.75,
        -3.7 - Math.floor(i / 3) * 2.2,
      )
      a.lift = i % 3 === 1 ? 1.7 : 0
      a.yaw = Math.PI
      sim.strangers.push(a)
    }
    window.freeze = true
  })
  await shot('wildlife')
  await p.evaluate(() => {
    sim.hybrid = 75
    Object.assign(sim.wolves[0], { x: 0, z: -2 })
    step({ bond: true })
    for (let i = 0; i < 570; i++) step()
    if (sim.wolves.filter((w) => w.alien).length !== 2) throw Error('pups')
  })
  await shot('alien-family')
  // Travel through streaming boundaries and back to the glade while drawing
  // the terrain and contour map, beyond the authored opening encounters.
  const zones = await p.evaluate(async () => {
    const visited = new Set([sim.zone])
    for (const x of [30, 80, 150, 210, 275, 340, 410, 480, 540, 0]) {
      Object.assign(sim.wolf, { x, z: 0 })
      step()
      if (sim.tiles.size !== 49) throw Error('World tile count changed')
      visited.add(sim.zone)
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
    }
    return [...visited]
  })
  assert.ok(zones.length > 1)
  console.log('Streamed biomes and returned to the glade', zones)
  assert.ok(assets.length >= 17, 'Missing model downloads: ' + assets.length)
  assert.ok(workers.some((w) => w.includes('contours.worker')))
  assert.ok(
    !workers.some((w) => w.match(/(sculpt|figures|pursuit)\.worker/)),
    'Unexpected model fallback: ' + workers,
  )
  assert.deepEqual(errors, [])
  console.log('Baked assets, map worker, no WebGL errors')
} finally {
  await b.close()
}
