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
  // Keep Vite hot reload from replacing a staged encounter mid-test.
  await p.routeWebSocket('**/*', () => {})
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
  await p.goto('http://127.0.0.1:5187/')
  await p.waitForSelector('#start svg')
  await p.evaluate(async () => {
    const { Hunt } = await import(
      performance
        .getEntriesByType('resource')
        .find((e) => e.name.includes('/src/sim.js')).name
    )
    // Observe Web Audio in the test page, without touching system volume.
    window.foley = { paws: 0, cues: [] }
    const startAudio = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.sampleRate === 24000) {
        if (this.buffer.duration === 0.32) foley.paws++
        if (this.buffer.duration === 4.8) foley.cues.push(args[1])
      }
      return startAudio.apply(this, args)
    }
    const orig = Hunt.prototype.tick
    Hunt.prototype.tick = function (...args) {
      window.sim = this
      if (!window.freeze) orig.apply(this, args)
    }
    window.step = (dt, input = {}) =>
      orig.call(sim, dt, { x: 0, z: 0, ...input })
  })
  await p.click('#story')
  await p.waitForSelector('#intro-skip')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#title')
  assert.equal(
    await p.evaluate(() => localStorage.getItem('frostpine.intro')),
    'seen',
  )
  await p.click('#start')
  await p.waitForFunction(() => window.sim?.time > 0.3)
  const photo = async (name) => {
    await p.waitForTimeout(360)
    await p.screenshot({
      path: '/tmp/frost-wild/' + name + '.jpg',
      quality: 91,
    })
    console.log(name)
  }
  await p.keyboard.press('p')
  const frozenTime = await p.evaluate(() => sim.survived)
  await p.waitForTimeout(240)
  assert.equal(await p.evaluate(() => sim.survived), frozenTime)
  await p.keyboard.press('p')
  await p.waitForFunction(() => sim.survived > 1)
  await p.keyboard.down('f')
  await p.waitForFunction(() => sim.vision)
  await photo('thermal')
  await p.keyboard.up('f')
  await p.keyboard.press('h')
  await p.waitForFunction(() => sim.boost > 0)
  await p.keyboard.down('m')
  await p.waitForFunction(() => sim.markProgress > 0.45)
  await photo('mark')
  await p.waitForFunction(() => sim.markLatch)
  await p.keyboard.up('m')
  await p.keyboard.down('q')
  await photo('map')
  await p.keyboard.up('q')
  await p.keyboard.down('b')
  await p.waitForFunction(() => sim.hidden)
  await p.keyboard.up('b')
  await photo('hide')
  await p.keyboard.press('w', { delay: 80 })
  await p.waitForFunction(() => !sim.hidden)
  await p.evaluate(() => {
    window.freeze = true
    sim.hole = null
    for (const a of sim.actors) a.eaten = true
    window.place = (x, z, time, yaw = 0, pitch = -0.05) => {
      Object.assign(sim.wolf, { x, z, yaw, pitch })
      Object.assign(sim, {
        vx: 0,
        vz: 0,
        time,
        boost: 0,
        howl: 0,
        howlWait: 0,
        feedback: 0,
      })
      step(0.01)
    }
    place(-12, -12, 35)
  })
  await photo('grill')
  await p.evaluate(() => {
    place(12, -9, 12)
  })
  await photo('stall')
  await p.evaluate(async () => {
    place(0, 0, 12, 0, 0)
    const { sightingTick } = await import('/src/sighting.js')
    const rand = sim.random
    sim.random = () => 0
    for (let i = 0; i < 48 && !sim.bigfoot; i++) {
      sim.wolf.yaw = (i * Math.PI) / 24
      sim.nextSighting = 0
      sightingTick(sim, 0.016)
    }
    sim.random = rand
    sightingTick(sim, (sim.bigfoot.length * 0.55) / 1.94)
  })
  await photo('sighting')
  await p.evaluate(() => {
    sim.bigfoot = null
  })
  await p.evaluate(() => {
    for (const a of sim.actors) a.eaten = true
    place(0, 0, 20)
    sim.spawn('Bear', 0, -4, -2.15)
  })
  await photo('bear')
  await p.evaluate(() => {
    place(0, 0, 68)
  })
  await photo('blizzard')
  await p.evaluate(() => {
    place(0, 0, 99)
    sim.shift = 1
    step(0.01)
  })
  await p.keyboard.press('v')
  await photo('human')
  await p.evaluate(() => {
    place(0, 0, 111, 0, 0.45)
    Object.assign(sim.ufo, { x: 0, z: -16, age: 6, y: 13 })
  })
  await photo('ufo')
  await p.evaluate(() => {
    sim.ufo = null
    sim.shift = 0
    place(0, 0, 28, 0, 0.43)
    sim.stars = 5
    sim.heat = 55
    sim.heli = { x: 0, y: 13, z: -18, yaw: Math.PI }
    sim.spawn('Hunter', 2, -7, Math.PI).sled = true
  })
  await photo('patrol')
  await p.evaluate(() => {
    sim.heli = null
    sim.stars = 0
    for (const a of sim.actors) a.eaten = true
    sim.claims = []
    place(0, 0, 12, 0, 0)
  })
  await photo('wolf')
  await p.evaluate(() => {
    sim.wolf.yaw = 2.57
    sim.wolf.pitch = -0.14
  })
  await p.locator('#forest').dispatchEvent('wheel', { deltaY: -350 })
  await photo('portrait')
  await p.evaluate(() => {
    sim.wolf.yaw = 1.51
  })
  await photo('side')
  await p.locator('#forest').dispatchEvent('wheel', { deltaY: 350 })
  await p.evaluate(() => {
    sim.wolf.yaw = 0
    sim.wolf.pitch = -0.24
    sim.feedback = 0
    for (const a of sim.actors) a.eaten = true
    window.freeze = false
  })
  await p.keyboard.down('w')
  await p.keyboard.down('Shift')
  await p.waitForFunction(() => sim.speed > 10)
  await p.waitForFunction(() => foley.paws >= 4)
  await photo('gallop')
  await p.evaluate(() => sim.gunshot(34))
  await p.waitForFunction(() => sim.blood.length >= 3)
  await photo('injury')
  await p.keyboard.up('Shift')
  await p.keyboard.up('w')
  await p.waitForFunction(() => !sim.hurt)
  await p.evaluate(() => {
    sim.wolf.yaw = 2.55
    sim.wolf.pitch = -0.48
  })
  await photo('blood')
  // Check rendered transforms, not just the trail that AI can follow.
  assert.ok(
    await p.evaluate(async () => {
      const { footprints } = await import('/src/tracks.js')
      const sets = []
      footprints({ add: (m) => sets.push(m) })(sim)
      const blood = sets.at(-1)
      return (
        blood.count === sim.blood.length &&
        blood.instanceMatrix.array.every(Number.isFinite)
      )
    }),
  )
  await p.evaluate(() => {
    sim.wolf.yaw = 0
  })
  await p.keyboard.down('m')
  await p.waitForFunction(() => sim.markProgress > 0.36)
  await photo('flank')
  await p.keyboard.up('m')
  await p.keyboard.press('v')
  await p.waitForFunction(
    () => !JSON.parse(localStorage.getItem('frostpine')).third,
  )

  await p.evaluate(() => {
    window.freeze = false
    sim.gunshot(34)
    sim.gunshot(34)
  })
  await p.waitForSelector('#headline')
  assert.equal(
    await p
      .locator('#headline')
      .innerText()
      .then((s) => s.toLowerCase()),
    'taken down',
  )
  assert.ok(
    await p.evaluate(() => +localStorage.getItem('frostpine.survival') > 2),
  )
  const record = await p.evaluate(
    () => +localStorage.getItem('frostpine.survival'),
  )
  await p.getByText('Hunt again', { exact: true }).click()
  await p.waitForFunction(() => !sim.end && sim.survived < 1)
  assert.equal(await p.evaluate(() => sim.wolf.hp), 100)
  assert.ok((await p.locator('#record').textContent()).startsWith('Best '))
  assert.equal(
    await p.evaluate(() => +localStorage.getItem('frostpine.survival')),
    record,
  )
  // Stage a clear approach, then use the actual action keys.
  await p.evaluate(() => {
    Object.assign(sim.wolves[0], { x: 0, z: -2.8 })
    sim.wolf.pitch = -0.28
  })
  await p.waitForFunction(() => !!sim.mate)
  await p.keyboard.press('g')
  await p.waitForFunction(() => sim.courtship?.time > 1.3)
  assert.equal(await p.evaluate(() => sim.packCount), 0)
  await photo('courtship')
  await p.waitForFunction(() => sim.courtship?.rise > 0.9)
  assert.equal(await p.evaluate(() => sim.packCount), 0)
  assert.ok(await p.locator('#privacy').isVisible())
  await photo('censored')
  assert.equal(await p.evaluate(() => foley.cues.length), 1)
  await p.keyboard.press('p')
  await p.waitForSelector('#panel')
  const pausedScene = await p.evaluate(() => sim.courtship.time)
  await p.keyboard.press('p')
  await p.waitForFunction(() => foley.cues.length === 2)
  assert.ok(
    Math.abs((await p.evaluate(() => foley.cues[1])) - (pausedScene - 1.8)) <
      0.25,
  )
  await p.waitForFunction(() => sim.courtship?.pups && sim.courtship.fade === 0)
  assert.ok(await p.locator('#privacy').isHidden())
  assert.equal(
    await p.evaluate(() => sim.wolves.filter((a) => a.pup).length),
    2,
  )
  await photo('family')
  await p.waitForFunction(() => !sim.courtship)
  for (let i = 0; i < 2; i++) {
    await p.evaluate(async () => {
      const { dropBottle } = await import('/src/deep.js')
      dropBottle(sim, { x: 0, z: -1.5 })
    })
    await p.waitForFunction(() => sim.fury > 13 && !sim.bottles.length)
  }
  await p.waitForFunction(() => sim.goggles > 0)
  await p.evaluate(() => {
    for (const a of sim.actors) a.eaten = true
    const h = sim.spawn('Hunter', 0, -1.6, Math.PI)
    sim.connect(h)
  })
  await p.waitForFunction(() => sim.account.bones === 1)
  await p.evaluate(() => place(12, -11, 22))
  await p.waitForFunction(() => sim.atShop)
  await p.keyboard.press('r')
  await p.waitForSelector('#shop')
  await p.click('[data-id=crown]')
  assert.ok(await p.locator('#buy').isDisabled())
  await p.click('[data-id=beanie]')
  await p.click('#buy')
  await photo('shop')
  await p.click('#leave')
  await p.waitForFunction(() => !sim.shopping)
  assert.equal(await p.evaluate(() => sim.account.hat), 'beanie')
  await p.reload()
  await p.waitForSelector('#start svg')
  const saved = await p.evaluate(() =>
    JSON.parse(localStorage.getItem('frostpine.wardrobe')),
  )
  assert.equal(saved.bones, 0)
  assert.equal(saved.hat, 'beanie')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
