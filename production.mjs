import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { disablePointerLock } from './headless.mjs'
// Serve the compiled files from an intercepted origin, even without Vite.
// The second pass corrupts just the hare archive to exercise the backup path.
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  for (const fallback of [false, true]) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    await disablePointerLock(p)
    const errors = [],
      workers = [],
      assets = new Set()
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
      if (m.type() === 'warning') console.log(m.text().slice(0, 150))
    })
    p.on('worker', (w) => workers.push(w.url().split('/').pop()))
    await p.addInitScript(() => localStorage.setItem('frostpine.intro', 'seen'))
    await p.context().route('http://127.0.0.1:5187/**', (r) => {
      const file =
        decodeURIComponent(new URL(r.request().url()).pathname.slice(1)) ||
        'index.html'
      if (!resolve('dist', file).startsWith(resolve('dist') + '/'))
        return r.abort()
      if (file.endsWith('.bin')) assets.add(file)
      if (fallback && file.startsWith('rigs/Hare-'))
        return r.fulfill({
          body: 'unreadable asset',
          contentType: 'application/octet-stream',
        })
      return r.fulfill({ path: resolve('dist', file) })
    })
    await p.goto('http://127.0.0.1:5187/')
    await p.click('#start')
    await p.waitForSelector('#hud:not([hidden])')
    await p.keyboard.down('w')
    await p.waitForFunction(() =>
      document.querySelector('#score').textContent.includes('00:01'),
    )
    await p.keyboard.up('w')
    const info = await p.evaluate(() => ({
      score: document.querySelector('#score').textContent,
      canvas: document.querySelector('#forest canvas').width,
    }))
    console.log({ fallback, workers, models: assets.size, errors, ...info })
    assert.ok(workers.some((w) => w.startsWith('contours.worker')))
    assert.equal(
      workers.some((w) => w.startsWith('sculpt.worker')),
      fallback,
    )
    assert.ok(info.canvas > 500 && assets.size >= 17)
    assert.deepEqual(errors, [])
    await p.close()
  }
} finally {
  await browser.close()
}
