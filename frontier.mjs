import { disablePointerLock } from './headless.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('/tmp/frost-wild', { recursive: true })
const browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1120, height: 700 } })
  await disablePointerLock(p)
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e)
    console.log(e.message.slice(0, 520))
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.log(m.text().slice(0, 600))
    }
  })
  await p.routeWebSocket('**/*', () => {})
  await p.addInitScript(() => localStorage.setItem('frostpine.intro', 'seen'))
  await p.goto('http://127.0.0.1:5187/')
  await p.waitForSelector('#start svg')
  await p.evaluate(async () => {
    const { Hunt } = await import(
      performance
        .getEntriesByType('resource')
        .find((e) => e.name.includes('/src/sim.js')).name
    )
    const orig = Hunt.prototype.tick
    Hunt.prototype.tick = function (...args) {
      window.sim = this
      if (!window.freeze) orig.apply(this, args)
    }
    window.step = (dt, input = {}) =>
      orig.call(sim, dt, { x: 0, z: 0, ...input })
  })
  await p.click('#start')
  await p.waitForFunction(() => window.sim?.time > 0.3)
  const photo = async (name) => {
    await p.waitForTimeout(1100)
    await p.screenshot({
      path: '/tmp/frost-wild/' + name + '.jpg',
      quality: 90,
    })
    console.log(name)
  }
  await p.evaluate(() => {
    window.freeze = true
    for (const a of sim.actors) a.eaten = true
    sim.time = 11
    window.warp = (x, z, pitch = -0.1) => {
      Object.assign(sim.wolf, { x, z, pitch, yaw: 0 })
      step(1 / 60)
      sim.feedback = 0
    }
    warp(-38, -29)
  })
  await photo('cave')
  await p.evaluate(() => {
    warp(-38, -41)
    if (!sim.robot || !sim.inCave || !sim.cover) throw new Error('cave core')
  })
  await p.waitForFunction(
    () => document.querySelector('#attack').textContent === '3',
  )
  await photo('core')
  await p.evaluate(() => {
    sim.robot = 0
    const dealer = sim.strangers.find((a) => a.kind === 'Yeti')
    sim.account.bones = 2
    warp(dealer.x, dealer.z + 2.5)
    window.freeze = false
  })
  await p.waitForFunction(() => sim.dealer?.kind === 'Yeti')
  await photo('dealer')
  await p.keyboard.press('e')
  await p.waitForFunction(() => sim.wrap && sim.account.bones === 0)
  await p.evaluate(() => {
    window.freeze = true
    warp(38, -4, -0.24)
    const a = sim.strangers.find(
      (a) => a.kind === 'Alligator' && a.home.x === 38,
    )
    Object.assign(a, { attack: 0.75, yaw: Math.PI })
  })
  await photo('ambush')
  await p.evaluate(() => {
    warp(0, 0)
    sim.time = 100
    for (let i = 0; i < 130; i++) step(1 / 60)
    if (!sim.ufo?.firstNight) throw Error('Missing first-night ship')
  })
  await p.waitForFunction(() =>
    document.querySelector('#event').textContent.includes('UFO locked on'),
  )
  await p.evaluate(() => {
    for (let i = 0; i < 600 && !sim.aboard; i++) step(1 / 60)
    if (!sim.aboard?.human) throw new Error('First-night abduction')
    sim.aboard.time = 4.3
  })
  await p.waitForSelector('#cinema')
  await photo('examination')
  await p.evaluate(() => {
    window.freeze = false
  })
  await p.keyboard.press('Enter')
  await p.waitForFunction(() => sim.aboard?.phase === 'fight')
  await photo('crew')
  await p.keyboard.down('ArrowRight')
  await p.waitForFunction(() => sim.wolf.yaw > 0.1)
  await p.keyboard.up('ArrowRight')
  await p.keyboard.down('z')
  await p.waitForFunction(() => sim.aboard.swing > 0)
  await p.keyboard.up('z')
  await p.evaluate(() => {
    window.freeze = true
    for (let i = 0; i < 3000 && sim.aboard?.phase === 'fight'; i++) {
      const s = sim.aboard
      const d = (a) => Math.hypot(s.x - a.x, s.z - a.z)
      const a = s.aliens.filter((a) => !a.dead).sort((a, b) => d(a) - d(b))[0]
      sim.wolf.yaw = Math.atan2(a.x - s.x, s.z - a.z)
      step(1 / 60, { z: d(a) > 1.1 ? 1 : 0, run: true, feed: true })
    }
    if (sim.aboard?.phase !== 'return' || sim.aboard.remaining)
      throw Error('crew still alive')
    window.freeze = false
  })
  await p.waitForFunction(() => sim.hybrid > 0 && !sim.aboard)
  await p.keyboard.press('v')
  await p.waitForFunction(() => sim.hybrid < 74)
  await photo('hybrid')
  await p.keyboard.press('p')
  await p.locator('#milestones summary').click()
  assert.match(await p.locator('#milestones').innerText(), /Return from orbit/)
  assert.deepEqual(
    await p.evaluate(() =>
      JSON.parse(localStorage.getItem('frostpine.honors')).filter((id) =>
        ['cave', 'orbit'].includes(id),
      ),
    ),
    ['cave', 'orbit'],
  )
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
