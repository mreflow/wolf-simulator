import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { beasts, dreamArt, dreamGeometry } from './src/dream-art.js'
import { height } from './src/sim.js'

const kinds = Object.keys(beasts)
function stage(extra) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(),
    canvas = { style: { filter: 'none' } }
  const draw = dreamArt(scene, camera, { domElement: canvas })
  const game = {
    wolf: { x: 0, z: 0 },
    time: 5,
    trip: 0,
    mushrooms: [],
    actors: kinds.map((kind, i) => ({
      kind,
      x: i * 3,
      z: -8,
      yaw: 0,
      walk: 0,
      speed: 1,
    })),
    ...extra,
  }
  const actors = game.actors.map((actor) => {
    const o = new T.Group()
    o.actor = actor
    o.position.set(actor.x, height(actor.x, actor.z), actor.z)
    return o
  })
  const run = (n, settings) => {
    for (let i = 0; i < n; i++) draw(game, 1 / 60, actors, settings)
  }
  const shown = () => {
    const out = {}
    scene.traverseVisible((o) => {
      if (o.isInstancedMesh) out[o.name] = o.count
      else if (o.isMesh) out[o.name] = 1
    })
    return out
  }
  return { scene, canvas, draw, game, actors, run, shown }
}

test('dream sculptures are finite, cheap and stand on the ground', () => {
  for (const kind of ['mushrooms', ...kinds]) {
    const g = dreamGeometry(kind),
      n = g.attributes.position.count
    assert.ok(n / 3 < 16000, kind + ' has ' + n / 3 + ' triangles')
    for (const a of Object.values(g.attributes))
      assert.ok(a.count === n && a.array.every(Number.isFinite), kind)
    g.computeBoundingBox()
    assert.ok(g.boundingBox.min.y > -0.2 && g.boundingBox.min.y < 0.4, kind)
  }
  assert.equal(new Set(kinds.map((k) => beasts[k].name)).size, kinds.length)
})

test('mushrooms are pooled, planted on the terrain and removed when eaten', () => {
  const { scene, game, run, shown } = stage()
  run(1)
  assert.deepEqual(shown(), {})
  for (let i = 0; i < 40; i++) game.mushrooms.push({ x: i, z: -i })
  game.mushrooms.push({ x: 900, z: 0 })
  run(1)
  assert.deepEqual(shown(), { 'mushroom-caps': 40, 'mushroom-glow': 40 })
  const caps = scene.getObjectByName('mushroom-caps'),
    m = new T.Matrix4()
  caps.getMatrixAt(7, m)
  const p = new T.Vector3().setFromMatrixPosition(m)
  assert.ok(Math.abs(p.y - height(7, -7)) < 1e-4)
  const version = caps.instanceMatrix.version
  run(5)
  assert.equal(caps.instanceMatrix.version, version, 'idle beds upload nothing')
  game.mushrooms.length = 0
  run(1)
  assert.deepEqual(shown(), {})
})

test('a trip swaps every body for its own beast and leaves nothing behind', () => {
  const { canvas, game, actors, run, shown } = stage()
  run(1)
  assert.equal(canvas.style.filter, 'none')
  game.trip = 20
  run(120)
  for (const kind of kinds) assert.equal(shown()[beasts[kind].name], 1)
  assert.ok(actors.every((o) => !o.visible))
  assert.match(canvas.style.filter, /saturate\(1\.85\)/)
  assert.ok(shown()['dream-aurora'] && shown()['dream-motes'])
  game.actors[0].eaten = true
  run(1)
  assert.ok(!shown()[beasts[kinds[0]].name])
  game.trip = 0
  run(1)
  assert.deepEqual(shown(), {})
  assert.equal(canvas.style.filter, 'none')
  assert.deepEqual(
    actors.map((o) => o.visible),
    [false, true, true, true, true],
  )
})

test('a new hunt or an explicit clear ends the dream immediately', () => {
  const { canvas, draw, game, actors, run, shown } = stage({ trip: 9 })
  run(30)
  draw.clear(actors)
  assert.deepEqual(shown(), {})
  assert.equal(canvas.style.filter, 'none')
  assert.ok(actors.every((o) => o.visible))
  run(30)
  draw({ wolf: { x: 0, z: 0 }, actors: [] }, 1 / 60, [], {})
  assert.deepEqual(shown(), {})
  assert.equal(canvas.style.filter, 'none')
  assert.ok(game.trip)
})

test('colour drifts slowly, and holds still for reduced motion', () => {
  const hue = (c) => +c.style.filter.match(/hue-rotate\((-?\d+)deg/)[1]
  for (const settings of [{}, { reducedMotion: true }]) {
    const { canvas, run } = stage({ trip: 100 })
    run(100, settings)
    const seen = new Set()
    let old = hue(canvas)
    for (let i = 0; i < 900; i++) {
      run(1, settings)
      assert.ok(Math.abs(hue(canvas) - old) <= 1)
      seen.add((old = hue(canvas)))
    }
    assert.equal(seen.size > 1, !settings.reducedMotion)
  }
})

test('dream shader hooks match the renderer source', () => {
  const { scene, run } = stage({ mushrooms: [{ x: 1, z: 1 }] })
  run(1)
  const { material } = scene.getObjectByName('mushroom-caps')
  const { vertexShader, fragmentShader } = T.ShaderLib.standard
  const s = { uniforms: {}, vertexShader, fragmentShader }
  material.onBeforeCompile(s)
  assert.ok(s.vertexShader.includes('vDream=vec3('))
  assert.ok(s.fragmentShader.includes('film*rim'))
})
