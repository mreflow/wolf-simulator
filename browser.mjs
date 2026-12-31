import { disablePointerLock } from './headless.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
async function start(mobile = false) {
  const page = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1080, height: 680 },
    hasTouch: mobile,
    isMobile: mobile,
  })
  await disablePointerLock(page)
  // Keep Vite hot reload from replacing a staged encounter mid-test.
  await page.routeWebSocket('**/*', () => {})
  page.setDefaultTimeout(30000)
  page.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(res.url())
  })
  await page.goto('http://127.0.0.1:5187/')
  await page.waitForSelector('#start svg')
  // Capture the live simulation only in this test page, for reproducible encounters.
  await page.evaluate(async () => {
    const { Hunt } = await import(
      performance
        .getEntriesByType('resource')
        .find((e) => e.name.includes('/src/sim.js')).name
    )
    const tick = Hunt.prototype.tick
    Hunt.prototype.tick = function (...args) {
      window.sim = this
      return tick.apply(this, args)
    }
  })
  return page
}
try {
  const p = await start()
  await p.click('#guide')
  await p.getByText('Back', { exact: true }).click()
  await p.click('#settings')
  await p.locator('#bob').uncheck()
  assert.equal(await p.isChecked('#assist'), true)
  await p.getByText('Done').click()
  await p.click('#start')
  await p.waitForSelector('#intro-caption.shown')
  assert.equal(await p.evaluate(() => !!window.sim), false)
  await p.keyboard.press('Space')
  await p.waitForFunction(() => window.sim?.time > 0.1)
  assert.equal(
    await p.evaluate(
      () =>
        !!document.pointerLockElement || !!Element.prototype.requestPointerLock,
    ),
    false,
  )
  console.log('game started without pointer lock')
  await p.keyboard.down('Space')
  await p.waitForFunction(() => sim.jumpHeight > 0.6)
  assert.equal(await p.evaluate(() => sim.bite), 0)
  await p.keyboard.up('Space')
  await p.waitForFunction(() => sim.jumpHeight === 0)
  await p.keyboard.down('w')
  await p.waitForFunction(() => sim.wolf.z < -0.8)
  await p.keyboard.up('w')
  await p.keyboard.down('q')
  await p.waitForSelector('#hud.scent')
  await p.keyboard.up('q')
  await p.keyboard.press('p')
  await p.waitForSelector('#headline')
  await p.getByText('Resume').click()
  await p.waitForSelector('#hud:not([hidden])')
  console.log('resumed')
  await p.evaluate(() => {
    for (const a of sim.actors) a.eaten = true
    const doe = sim.actors[2]
    Object.assign(doe, {
      eaten: false,
      x: sim.wolf.x,
      z: sim.wolf.z - 1,
      stun: 10,
      panic: 10,
      yaw: 0,
    })
  })
  await p.locator('#forest canvas').dispatchEvent('pointerdown', {
    pointerType: 'mouse',
    button: 0,
    buttons: 1,
  })
  await p.waitForFunction(() => sim.feed > 0)
  console.log('bite landed')
  await p.waitForFunction(() => sim.count === 1)
  await p
    .locator('#forest canvas')
    .dispatchEvent('pointerup', { pointerType: 'mouse', button: 0, buttons: 0 })
  console.log('fed', await p.locator('#score').innerText())
  await p.evaluate(() => {
    const h = sim.actors[3]
    Object.assign(h, {
      eaten: false,
      x: sim.wolf.x,
      z: sim.wolf.z - 10,
      yaw: Math.PI,
      alert: 0.66,
    })
  })
  await p.waitForSelector('.aiming')
  await p.screenshot({ path: '/tmp/frost-hunter.jpg' })
  await p.waitForFunction(() => sim.actors[3].reload > 0)
  console.log('hunter shot')
  await p.keyboard.down('Shift')
  await p.keyboard.down('w')
  await p.locator('#forest canvas').dispatchEvent('pointerdown', {
    pointerType: 'mouse',
    button: 0,
    buttons: 1,
  })
  await p.waitForFunction(() => sim.takedowns === 1)
  await p.keyboard.up('w')
  await p.keyboard.up('Shift')
  await p
    .locator('#forest canvas')
    .dispatchEvent('pointerup', { pointerType: 'mouse', button: 0, buttons: 0 })
  await p.waitForFunction(() => sim.actors[3].fall === 1)
  await p.screenshot({ path: '/tmp/frost-hunter-down.jpg' })
  assert.deepEqual(
    await p.evaluate(() => [sim.actors[3].dead, sim.count, sim.danger]),
    [true, 1, null],
  )
  await p.waitForFunction(() => sim.account.bones === 1)
  assert.equal(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem('frostpine.wardrobe')).bones,
    ),
    1,
  )
  console.log('hunter down, bone saved automatically, prey count intact')
  await p.waitForFunction(() => sim.markSpot === sim.actors[3])
  assert.match(await p.locator('#message').textContent(), /Hold M/)
  await p.keyboard.down('m')
  await p.waitForFunction(() => sim.markProgress > 0.44)
  await p.screenshot({ path: '/tmp/frost-mark.jpg', quality: 96 })
  await p.waitForFunction(() => sim.marks === 1)
  await p.keyboard.up('m')
  await p.keyboard.down('q')
  await p.waitForSelector('.tag.territory')
  await p.screenshot({ path: '/tmp/frost-marked.jpg' })
  await p.keyboard.up('q')
  assert.deepEqual(
    await p.evaluate(() => [sim.count, sim.takedowns, sim.actors[3].marked]),
    [1, 1, true],
  )
  console.log('marked hunter and found the scent')
  await p.keyboard.press('p')
  await p.waitForSelector('#panel')
  assert.match(
    await p.locator('#panel').textContent(),
    /Hunters down 1 · Marked 1/,
  )
  const firstSeed = await p.evaluate(() => sim.seed)
  await p.getByText('Main menu').click()
  await p.click('#start')
  await p.waitForFunction(() => sim.count === 0)
  assert.equal(await p.evaluate(() => sim.marks), 0)
  assert.equal(await p.evaluate(() => sim.account.bones), 0)
  assert.notEqual(await p.evaluate(() => sim.seed), firstSeed)
  console.log('restart verified')
  await p.keyboard.down('Shift')
  await p.keyboard.down('w')
  await p.keyboard.down('z')
  await p.waitForFunction(() => sim.actors[0].dead || sim.time > 9)
  assert.ok(
    await p.evaluate(() => sim.actors[0].dead),
    'opening stag must be catchable',
  )
  console.log(
    'stag caught by holding sprint and bite',
    await p.evaluate(() => sim.time),
  )
  await p.keyboard.up('w')
  await p.keyboard.up('Shift')
  await p.keyboard.up('z')
  await p.screenshot({ path: '/tmp/frost-stag-down.jpg' })
  await p.close()
  const m = await start(true)
  await m.waitForTimeout(500)
  await m.screenshot({ path: '/tmp/frost-phone.jpg' })
  await m.tap('#start')
  await m.tap('#intro-skip')
  await m.waitForSelector('#stick')
  await m.tap('[data-code="KeyQ"]')
  await m.waitForSelector('#hud.scent')
  await m.tap('[data-code="KeyC"]')
  await m.waitForFunction(() => !!sim.stalk)
  await m.screenshot({ path: '/tmp/frost-touch.jpg' })
  // Keep a real touch pressed long enough for both bites, then release.
  await m.evaluate(() => {
    for (const a of sim.actors) a.eaten = !a.hunter
    Object.assign(sim.actors[3], { x: 0, z: -1.6, yaw: Math.PI, alert: 0.5 })
  })
  const paw = await m.locator('[data-code="KeyZ"]').boundingBox()
  const touch = await m.context().newCDPSession(m)
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: paw.x + paw.width / 2, y: paw.y + paw.height / 2 }],
  })
  await m.waitForFunction(() => sim.takedowns === 1)
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  assert.equal(await m.evaluate(() => sim.count), 0)
  console.log('held paw took down hunter')
  await m.waitForSelector('#mark')
  const drop = await m.locator('#mark').boundingBox()
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: drop.x + drop.width / 2, y: drop.y + drop.height / 2 }],
  })
  await m.waitForFunction(() => sim.markProgress > 0.45)
  await m.screenshot({ path: '/tmp/frost-touch-mark.jpg' })
  await m.waitForFunction(() => sim.marks === 1)
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  assert.ok(await m.isVisible('#mark'))
  console.log('touch mark complete')
  await m.waitForFunction(() => sim.account.bones === 1)
  await m.evaluate(() => Object.assign(sim.wolf, { x: 12, z: -11 }))
  await m.waitForFunction(() => sim.atShop)
  await m.tap('#enterShop')
  await m.waitForSelector('#shop')
  await m.tap('#buy')
  await m.waitForFunction(
    () => sim.account.hat === 'beanie' && !sim.account.bones,
  )
  await m.tap('#leave')
  await m.waitForFunction(() => !sim.shopping)
  console.log('touch bone pickup and hat purchase complete')
  await m.tap('#pause')
  await m.waitForSelector('#headline')
  console.log('mobile controls and pause OK')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
