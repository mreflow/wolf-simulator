import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { aboard } from './src/aboard.js'
import { Hunt, seedRandom } from './src/sim.js'
import { aboardTick, board } from './src/boarding.js'
const rig = (w = 1600, h = 900) => {
  const frames = []
  const r = new Proxy(
    {
      frames,
      getDrawingBufferSize: (v) => v.set(w, h),
      render: (s, c) => frames.push([s, c]),
    },
    {
      get(o, k) {
        if (!(k in o)) throw new Error('touched renderer.' + String(k))
        return o[k]
      },
      set(_, k) {
        throw new Error('mutated renderer.' + String(k))
      },
    },
  )
  return r
}
const finite = (scene) =>
  scene.traverse((o) => {
    o.updateMatrixWorld()
    assert.ok(o.matrixWorld.elements.every(Number.isFinite), o.name || o.type)
  })
test('is lazy and only ever asks the renderer to draw', () => {
  const r = rig()
  const draw = aboard(r)
  assert.equal(r.frames.length, 0)
  draw({ aboard: { time: 0, duration: 8 } }, 0.016)

  draw({ aboard: { time: 1, duration: 8 } }, 0.016)
  assert.equal(r.frames[0][0], r.frames[1][0])
})
for (const [w, h] of [
  [1600, 900],
  [390, 844],
  [2560, 1080],
])
  test('plays through cleanly at ' + w + 'x' + h, () => {
    const r = rig(w, h),
      draw = aboard(r),
      game = { aboard: { time: 0, duration: 8 } }
    const snap = JSON.stringify(game)

    for (let i = 0; i <= 480; i++) {
      game.aboard.time = i / 60
      draw(game, 1 / 60)
      const [scene, cam] = r.frames.at(-1)
      assert.ok(
        Math.hypot(cam.position.x, cam.position.z) < 6 &&
          cam.position.y > 0.2 &&
          cam.position.y < 4,
      )
      assert.ok(cam.fov > 20 && cam.fov < 100)
      if (i % 20 === 0) {
        finite(scene)
        // The wolf stays in the picture whenever it is the subject.
        const t = i / 60
        if ((t > 1.2 && t < 2) || (t > 3.5 && t < 7)) {
          const v = scene
            .getObjectByName('wolf')
            .bones.head.getWorldPosition(new T.Vector3())
            .project(cam)
          assert.ok(
            Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 && v.z < 1,
            t + ' ' + v.toArray(),
          )
        }
      }
    }
    game.aboard.time = 0
    assert.equal(JSON.stringify(game), snap)
  })
test('scales to duration, clamps, and replays', () => {
  const r = rig(),
    draw = aboard(r)
  const cam = (time, duration) => {
    draw({ aboard: { time, duration } }, 0)
    return r.frames.at(-1)[1].position.toArray()
  }
  const a = cam(2, 4),
    b = cam(4, 8)
  assert.deepEqual(a, b)
  assert.deepEqual(cam(99, 8), cam(8, 8))
  assert.deepEqual(cam(-1, 8), cam(0, 8))
  draw({}, 0.016)
  const f = () =>
    r.frames.at(-1)[0].getObjectByName('lens').material.uniforms.flash.value
  cam(0, 8)
  assert.ok(f() >= 1)
  cam(8, 8)
  assert.ok(f() >= 1)
  cam(4, 8)
  assert.ok(f() < 0.05)
})

for (const human of [false, true])
  for (const [w, h] of [
    [1600, 900],
    [390, 844],
  ])
    test(`draws the whole ${human ? 'human' : 'wolf'} fight at ${w}x${h}`, () => {
      const r = rig(w, h),
        draw = aboard(r),
        g = new Hunt([], seedRandom(8))
      g.human = human
      g.actors = []
      board(g)
      draw(g, 1 / 60)
      const [scene] = r.frames[0],
        objects = []
      let shown = 0,
        frames = 0,
        i = 0
      aboardTick(g, 1 / 60, { x: 0, z: 0, skip: true })
      while (g.aboard && i++ < 60 * 90) {
        const s = g.aboard,
          prey = s.aliens
            .filter((a) => !a.dead)
            .sort(
              (a, b) =>
                Math.hypot(a.x - s.x, a.z - s.z) -
                Math.hypot(b.x - s.x, b.z - s.z),
            )[0]
        if (prey) g.wolf.yaw = Math.atan2(prey.x - s.x, s.z - prey.z)
        draw(g, 1 / 60)
        const cam = r.frames.at(-1)[1]
        assert.ok(Math.hypot(cam.position.x, cam.position.z) < 6.2)
        assert.ok(cam.position.y > 0.9 && cam.position.y < 3.6)
        if (s.phase === 'fight') {
          frames++
          const v = new T.Vector3(s.x, 0.9, s.z).project(cam)
          if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1) shown++
        }
        if (i % 40 === 0) {
          finite(scene)
          let n = 0
          scene.traverse(() => n++)
          objects.push(n)
        }
        aboardTick(g, 1 / 60, { x: 0, z: 1, run: true, feed: true })
      }
      assert.equal(g.aboard, null)
      assert.ok(shown / frames > 0.97, shown + ' of ' + frames)
      assert.equal(!!scene.getObjectByName('human'), human)
      assert.equal(scene.getObjectByName('wolf').visible, !human)
      assert.equal(new Set(objects).size, 1, 'nothing is built mid-fight')
    })
test('a second abduction starts with the whole crew standing', () => {
  const r = rig(),
    draw = aboard(r),
    g = new Hunt([], seedRandom(8))
  g.actors = []
  board(g)
  aboardTick(g, 0.016, { x: 0, z: 0, skip: true })
  for (const a of g.aboard.aliens) Object.assign(a, { dead: true, fall: 1 })
  draw(g, 0.016)
  const crew = r.frames[0][0].children.filter((o) => o.name === 'observer')
  assert.ok(crew.every((o) => !o.visible))
  board(g)
  draw(g, 0.016)
  assert.ok(crew.every((o) => o.visible))
})
