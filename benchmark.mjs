// Fixed-step stress replay. Use the local Vite URL, without touching the live tab.
import { chromium } from 'playwright'
import { disablePointerLock } from './headless.mjs'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 3840, height: 2160 },
  })
  await disablePointerLock(page)
  await page.routeWebSocket('**/*', () => {})
  await page.route('**/benchmark', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<body style="margin:0"></body>',
    }),
  )
  page.on('pageerror', (err) => console.error(err))
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.goto('http://127.0.0.1:5187/benchmark')
  console.log(
    await page.evaluate(async (quality) => {
      const [{ createWorld }, { Hunt, seedRandom }, { modelsReady }] =
        await Promise.all([
          import('/src/world.js'),
          import('/src/sim.js'),
          import('/src/prep.js'),
        ])
      const start = performance.now()
      const world = createWorld(document.body)
      await Promise.all([world.ready, modelsReady])
      const ready = performance.now() - start
      const g = new Hunt(null, seedRandom(54))
      const settings = { bob: true, third: true, zoom: 1, quality }
      Object.assign(g, {
        time: 63,
        stars: 5,
        heat: 45,
        backup: 0,
        heli: { x: 0, z: -20, aim: 0, reload: 1 },
        pressure: 10,
      })
      for (let i = 0; i < 9; i++)
        g.spawn('Hunter', (i % 3) * 4 - 4, -6 - 3 * Math.floor(i / 3), Math.PI)
      for (let i = 0; i < 12; i++) {
        const a = {
          ...g.wolves[i % 8],
          member: true,
          joined: 0,
          slot: i,
          x: (i % 4) * 2 - 3,
          z: -2 - 2 * Math.floor(i / 4),
        }
        g.wolves.push(a)
        g.packCount++
      }
      const frame = () => new Promise(requestAnimationFrame)
      const times = [],
        calls = [],
        tris = [],
        cpu = [],
        sync = [],
        pixel = new Uint8Array(4)
      const gl = world.canvas.getContext('webgl2'),
        ext = gl.getExtension('WEBGL_debug_renderer_info')
      let prev
      for (let i = 0; i < 215; i++) {
        const now = await frame()
        const t = performance.now()
        g.wolf.yaw = Math.sin(i * 0.057) * 1.22
        g.tick(1 / 60, { x: 0, z: 0 })
        g.events.length = 0
        world.render(g, 1 / 60, settings)
        if (i >= 35) {
          times.push(now - prev)
          cpu.push(performance.now() - t)
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
          sync.push(performance.now() - t)
          calls.push(world.info.render.calls)
          tris.push(world.info.render.triangles)
        }
        prev = now
      }
      const median = (a, k = 0.5) =>
        a.sort((x, y) => x - y)[Math.floor(a.length * k)]
      return {
        gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        quality,
        readyMs: Math.round(ready),
        fps: Math.round(180000 / times.reduce((s, t) => s + t, 0)),
        medianMs: median(times),
        p95Ms: median(times, 0.95),
        cpuMs: median(cpu),
        syncMs: median(sync),
        p95Sync: median(sync, 0.95),
        calls: median(calls),
        triangles: median(tris),
        stars: g.stars,
        pack: g.packCount,
        weather: g.weather,
        end: g.end,
      }
    }, process.argv[2] || 'high'),
  )
} finally {
  await browser.close()
}
