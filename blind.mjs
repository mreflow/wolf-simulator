// Plays blind mode in a muted browser. Speech is captured, never spoken.
import { disablePointerLock } from './headless.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
})
try {
  const p = await browser.newPage({ viewport: { width: 900, height: 600 } })
  await disablePointerLock(p)
  await p.routeWebSocket('**/*', () => {})
  const errors = []
  p.on('pageerror', (e) => (errors.push(e), console.log(e.stack)))
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && !/GL|GPU/.test(m.text()))
      (errors.push(m.text()), console.log(m.text()))
  })
  await p.addInitScript(() => {
    window.heard = []
    window.played = []
    const synth = {
      speaking: false,
      cancel() {
        clearTimeout(this.timer)
        this.speaking = false
      },
      speak(u) {
        heard.push(u.text)
        this.speaking = true
        this.timer = setTimeout(() => {
          this.speaking = false
          u.onend?.()
        }, 40)
      },
    }
    Object.defineProperty(window, 'speechSynthesis', { value: synth })
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...a) {
      played.push([+this.buffer.duration.toFixed(1), this.loop, a.length])
      return start.apply(this, a)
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
    const tick = Hunt.prototype.tick
    Hunt.prototype.tick = function (...a) {
      window.sim = this
      if (!window.freeze) tick.apply(this, a)
    }
  })
  const heard = (re) =>
    p
      .waitForFunction(
        ([s, f]) => heard.some((t) => new RegExp(s, f).test(t)),
        [re.source, re.flags],
        { timeout: 15000 },
      )
      .catch(async () => {
        throw new Error(
          re +
            ' not heard in ' +
            (await p.evaluate(() => heard.slice(-12).join('\n'))),
        )
      })
  const forget = () => p.evaluate(() => void (heard.length = 0))
  const press = async (key, re) => {
    await forget()
    await p.keyboard.press(key)
    await heard(re)
  }
  // The title must look the same before and after the switch.
  await p.addStyleTag({
    content: '#snow{visibility:hidden}*{transition:none!important}',
  })
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(300)
  const shot = async () => {
    await p.evaluate(() => document.activeElement.blur())
    return p.screenshot()
  }
  const before = await shot()
  await p.keyboard.press('i')
  assert.deepEqual(await p.evaluate(() => heard), [], 'silent until enabled')
  await press('b', /Blind mode on/)
  assert.ok(before.equals(await shot()), 'title screen changed')
  await press('ArrowDown', /./)
  await press('ArrowDown', /His Story|Start Hunt/)
  await press('F4', /Tracking ping/)
  await press('ArrowDown', /In reach/)
  await p.keyboard.press('Enter')
  await press('Escape', /Main menu/)
  await p.locator('#settings').focus()
  await press('Enter', /Settings/)
  await press('ArrowDown', /Graphics.*High/)
  await press('ArrowLeft', /Graphics.*Medium/)
  await press('ArrowRight', /Graphics.*High/)
  await press('ArrowDown', /slider/)
  await press('Escape', /Main menu/)
  console.log('menus speak')

  await p.locator('#start').focus()
  await p.keyboard.press('Enter')
  // Narration: a decoded take of the first line, 3 seconds long.
  await p.waitForFunction(
    () => played.some(([d, l]) => !l && d >= 2.9 && d <= 3.1),
    null,
    { timeout: 30000 },
  )
  // Advertise a harmless stub so even an attempted lock fails the test.
  await p.evaluate(() => {
    window.lockRequests = 0
    Object.defineProperty(
      document.querySelector('#forest canvas'),
      'requestPointerLock',
      {
        configurable: true,
        value: () => {
          window.lockRequests++
        },
      },
    )
  })
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => window.sim?.time > 0.1)
  assert.equal(
    await p.evaluate(() => {
      const start = sim.wolf.yaw
      const event = (type, x) =>
        new PointerEvent(type, {
          pointerType: 'mouse',
          pointerId: 9,
          bubbles: true,
          button: 2,
          clientX: x,
          clientY: 110,
        })
      document.querySelector('#forest').dispatchEvent(event('pointerdown', 100))
      window.dispatchEvent(event('pointermove', 210))
      window.dispatchEvent(event('pointerup', 210))
      return sim.wolf.yaw - start
    }),
    0,
  )
  await heard(/stag stands straight ahead/i)
  await press('n', /^Stag, \d+ meters/)
  await press('k', /^Health/)
  await press('l', /^Facing .*Frostpine Ridge/)
  await press('o', /^Survived .*hectares of territory/)
  await press('j', /No pack yet/)
  await press('i', /meters/)
  await press('9', /Yeti, .*defense dealer/)
  await press('4', /Barbecue, 20 meters/)
  await p.keyboard.press('x')
  await p.waitForFunction(() => {
    const w = sim.wolf
    const to = Math.atan2(-12 - w.x, w.z + 16)
    return (
      Math.abs(Math.atan2(Math.sin(to - w.yaw), Math.cos(to - w.yaw))) < 0.06
    )
  })
  console.log('status, tracking and turning work')

  // Play the opening by ear: track prey, stay on it, sprint and bite, then eat.
  await p.evaluate(() => {
    for (const a of sim.actors) if (a.hunter || a.bear) a.eaten = true
    sim.strangers = []
  })
  await press('2', /No threats in range/)
  await press('n', /Nothing tracked/)
  await p.keyboard.press('1')
  for (const k of ['x', 'w', 'Shift', 'z']) await p.keyboard.down(k)
  await p.waitForFunction(
    () => sim.actors.some((a) => a.dead && !a.hunter),
    null,
    { timeout: 60000 },
  )
  for (const k of ['w', 'Shift', 'x']) await p.keyboard.up(k)
  await p.waitForFunction(() => sim.count === 1 || !sim.feed, null, {
    timeout: 30000,
  })
  // The lunge can stop just out of reach: turn to the carcass and step up.
  if (!(await p.evaluate(() => sim.count))) {
    await p.keyboard.press('6')
    await p.keyboard.press('x')
    await p.waitForTimeout(700)
    for (
      let i = 0;
      i < 20 && !(await p.evaluate(() => sim.feed || sim.count));
      i++
    ) {
      await p.keyboard.press('w', { delay: 100 })
      await p.waitForTimeout(150)
    }
  }
  await p.waitForFunction(() => sim.count === 1, null, { timeout: 30000 })
  await p.keyboard.up('z')
  await heard(/Fed on/)
  console.log('hunted and ate with keys and sound only')

  await forget()
  await p.evaluate(() => {
    const w = sim.wolf
    Object.assign(sim.actors[3], {
      eaten: false,
      dead: false,
      hp: 2,
      x: w.x,
      z: w.z - 9,
      yaw: Math.PI,
      alert: 0.3,
      reload: 0,
    })
    sim.objects.length = 0
    sim.random = () => 0.01
  })
  await heard(/Hunter aiming/)
  await p.waitForFunction(() => sim.actors[3].reload > 0)
  await heard(/^Hit.*Find cover/)
  await press('2', /^Hunter, .*(reloading|aiming)/)
  await press('F1', /W A S D moves/)
  assert.ok(await p.locator('#panel').isVisible())
  await press('Escape', /Resumed/)
  await p.evaluate(() => {
    for (const a of sim.actors) a.eaten = true
    Object.assign(sim.wolf, { x: 12, z: -11, hp: 100 })
  })
  await heard(/Press R: Enter wolf shop/)
  await press('r', /Wolf shop\. \d+ bone/)
  await press('ArrowDown', /Outfits/)
  await press('ArrowDown', /Ember beanie.*35% less cold buildup/i)
  await press('Enter', /35% less cold buildup.*Short by/)
  await press('Escape', /Resumed/)
  assert.equal(await p.evaluate(() => window.lockRequests), 0)
  await p.evaluate(() => {
    delete document.querySelector('#forest canvas').requestPointerLock
  })
  console.log('danger, help and shop speak')

  // One frozen moment has to draw the same HUD with the mode on and off.
  await p.evaluate(() => (window.freeze = true))
  await p.waitForTimeout(200)
  await p.evaluate(() => {
    const mate = sim.wolves[0]
    Object.assign(mate, { member: true, food: 18 })
    sim.packCount = 1
  })
  await heard(/Pack needs food.*Aspen food 18 percent/)
  await press('j', /Aspen food 18 percent/)
  await press('p', /Paused/)
  await press('j', /Aspen food 18 percent/)
  await press('Escape', /Resumed/)
  await p.evaluate(() => {
    sim.wolves[0].food = 0
  })
  await heard(/Aspen is starving/)
  await press('k', /Lowest pack food.*Aspen is starving/)
  console.log('pack roster and hunger warnings work')
  const view = () =>
    p.evaluate(() => {
      const visible = [...document.querySelectorAll('main *')]
        .filter((e) => e.getClientRects().length && !e.closest('.unseen'))
        .map((e) => {
          const r = e.getBoundingClientRect()
          return [
            e.id,
            e.childElementCount ? '' : e.textContent,
            r.x | 0,
            r.y | 0,
            r.width | 0,
            r.height | 0,
          ]
        })
      return JSON.stringify([
        visible,
        document.getElementById('map').toDataURL(),
      ])
    })
  const blindView = await view()
  await press('F2', /Blind mode off/)
  assert.equal(await view(), blindView)
  await forget()
  await p.keyboard.press('k')
  await p.waitForTimeout(150)
  assert.deepEqual(await p.evaluate(() => heard), [])
  console.log('same picture with the mode on and off')

  // Screen reader output: live regions only, nothing from the browser voice.
  await p.keyboard.press('F2')
  await p.keyboard.press('F3')
  await forget()
  await p.keyboard.press('k')
  await p.waitForFunction(() =>
    [...document.querySelectorAll('[aria-live=assertive]')].some((e) =>
      /^Health/.test(e.textContent),
    ),
  )
  assert.deepEqual(await p.evaluate(() => heard), [])
  console.log('screen reader output OK')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
