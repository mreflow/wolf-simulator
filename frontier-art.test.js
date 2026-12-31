import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { frontierArt } from './src/frontier-art.js'
import { height } from './src/sim.js'
import { figure, figures } from './src/frontier/figures.js'
import { caveTemplate } from './src/frontier/cave.js'

const kinds = ['Caveman', 'Bigfoot', 'Yeti', 'Rabid human']
const world = (more = {}) => ({
  time: 1,
  wolf: { x: 0, z: 0, yaw: 0 },
  caves: [],
  strangers: [],
  cores: [],
  ...more,
})
const stranger = (kind, more = {}) => ({
  kind,
  x: 3,
  z: -7,
  yaw: 0.7,
  walk: 0,
  speed: 0,
  attack: 0,
  dead: false,
  fall: 0,
  ...more,
})
const drawn = (scene, name) => {
  const list = []
  scene.traverseVisible((o) => o.name === name && list.push(o))
  return list
}
// Lowest skinned vertex relative to the terrain directly below it.
function clearance(root) {
  root.updateMatrixWorld(true)
  let mesh
  root.traverse((o) => {
    if (o.isSkinnedMesh && o.name === 'far') mesh = o
  })
  mesh.skeleton.update()
  const v = new T.Vector3()
  const out = { low: 9, high: -9 }
  for (let i = 0; i < mesh.geometry.attributes.position.count; i += 3) {
    mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld)
    assert.ok(Number.isFinite(v.x + v.y + v.z))
    const y = v.y - height(v.x, v.z)
    out.low = Math.min(out.low, y)
    out.high = Math.max(out.high, y)
  }
  return out
}

for (const kind of kinds)
  test(`${kind} has valid skinned geometry at both detail levels`, () => {
    for (const detail of [false, true]) {
      const body = figure(kind, detail)
      const g = body.geometry()
      const n = g.attributes.position.count
      for (const a of Object.values(g.attributes)) {
        assert.equal(a.count, n)
        assert.ok(a.array.every(Number.isFinite))
      }
      assert.ok(g.index.array.every((i) => i < n))
      assert.ok(
        g.attributes.skinIndex.array.every(
          (i) => i < figures[kind].bones.length,
        ),
      )
      const w = g.attributes.skinWeight.array
      for (let i = 0; i < w.length; i += 4)
        assert.ok(Math.abs(w[i] + w[i + 1] + w[i + 2] + w[i + 3] - 1) < 1e-4)
      assert.ok(n < (detail ? 90000 : 24000), `${kind} ${n} vertices`)
      g.computeBoundingBox()
      assert.ok(Math.abs(g.boundingBox.min.y) < 0.08)
    }
  })

test('empty, missing and unrelated entries draw nothing', () => {
  const scene = new T.Scene()
  const draw = frontierArt(scene)
  draw({ time: 0, wolf: { x: 0, z: 0 } }, 0.016)
  draw(world({ strangers: [stranger('Trader'), stranger('constructor')] }), 0)
  assert.equal(drawn(scene, 'stranger').length, 0)
  assert.equal(drawn(scene, 'cave').length, 0)
})

test('strangers face yaw and are pooled when they leave', () => {
  const scene = new T.Scene()
  const draw = frontierArt(scene)
  const a = stranger('Caveman')
  draw(world({ strangers: [a] }), 0.016)
  const [root] = drawn(scene, 'stranger')
  assert.equal(root.position.x, 3)
  assert.equal(root.position.y, height(3, -7))
  const f = new T.Vector3(0, 0, -1).applyQuaternion(root.quaternion)
  assert.ok(Math.abs(f.x - Math.sin(0.7)) < 1e-6)
  assert.ok(Math.abs(f.z + Math.cos(0.7)) < 1e-6)
  draw(world(), 0.016)
  assert.equal(drawn(scene, 'stranger').length, 0)
  draw(world({ strangers: [stranger('Caveman', { x: 9 })] }), 0.016)
  assert.equal(drawn(scene, 'stranger')[0], root)
})

for (const kind of kinds) {
  test(`${kind} walks and attacks with its feet on uneven ground`, () => {
    const scene = new T.Scene()
    const draw = frontierArt(scene)
    const a = stranger(kind, { speed: 1.5 })
    const g = world({ strangers: [a] })
    for (let i = 0; i < 90; i++) {
      a.walk += 0.09
      a.x += Math.sin(a.yaw) * 0.025
      a.z -= Math.cos(a.yaw) * 0.025
      a.attack = i > 60 ? 1 - (i - 60) / 30 : 0
      g.time += 1 / 60
      draw(g, 1 / 60)
      if (i % 9) continue
      const c = clearance(drawn(scene, 'stranger')[0])
      assert.ok(c.low > -0.13 && c.low < 0.13, `frame ${i}: ${c.low}`)
    }
  })
  test(`${kind} attack moves the arms and returns to rest`, () => {
    const scene = new T.Scene()
    const draw = frontierArt(scene)
    const a = stranger(kind)
    const g = world({ strangers: [a] })
    const hand = () => {
      draw(g, 0)
      const root = drawn(scene, 'stranger')[0]
      root.updateMatrixWorld(true)
      return root.bones.handR.getWorldPosition(new T.Vector3())
    }
    const rest = hand()
    // Peak of the wind-up, then the end of the recovery.
    a.attack = 0.7
    assert.ok(hand().distanceTo(rest) > 0.25)
    a.attack = 0.0001
    assert.ok(hand().distanceTo(rest) < 0.02)
  })
  test(`${kind} falls onto the terrain`, () => {
    const scene = new T.Scene()
    const draw = frontierArt(scene)
    const a = stranger(kind, { dead: true })
    const g = world({ strangers: [a] })
    for (const fall of [0, 0.25, 0.5, 0.75, 1]) {
      a.fall = fall
      draw(g, 1 / 60)
      const c = clearance(drawn(scene, 'stranger')[0])
      assert.ok(c.low > -0.3 && c.low < 0.3, `fall ${fall}: ${c.low}`)
      if (fall === 1) assert.ok(c.high < 1.35, `lying: ${c.high}`)
    }
  })
}

test('the cave leaves its walkable interior and doorway open', () => {
  const { shell, floor } = caveTemplate()
  // Triangle sampling catches surfaces that cross the space between vertices.
  const p = shell.attributes.position
  const index =
    shell.index?.array ?? Array.from({ length: p.count }, (_, i) => i)
  const [a, b, c] = [0, 1, 2].map(() => new T.Vector3())
  const v = new T.Vector3()
  for (let i = 0; i < index.length; i += 3) {
    a.fromBufferAttribute(p, index[i])
    b.fromBufferAttribute(p, index[i + 1])
    c.fromBufferAttribute(p, index[i + 2])
    for (let j = 0; j <= 4; j++)
      for (let k = 0; k <= 4 - j; k++) {
        v.set(0, 0, 0)
          .addScaledVector(a, j / 4)
          .addScaledVector(b, k / 4)
          .addScaledVector(c, 1 - (j + k) / 4)
        const inside =
          Math.abs(v.x) < 3 && v.z > -6 && v.z < 3 && v.y > 0.02 && v.y < 3
        assert.ok(!inside, `blocked at ${v.toArray()}`)
      }
  }
  const f = floor.attributes.position
  for (let i = 0; i < f.count; i++) assert.ok(f.getY(i) < 0.1)
})

test('cave surfaces face the player inside and out', () => {
  const scene = new T.Scene()
  const draw = frontierArt(scene)
  draw(world({ caves: [{ x: 20, z: -20 }] }), 0.016)
  scene.updateMatrixWorld(true)
  const cave = drawn(scene, 'cave')[0]
  const y = height(20, -23) + 1.6
  const hit = (dx, dy, dz) =>
    new T.Raycaster(
      new T.Vector3(20, y, -23),
      new T.Vector3(dx, dy, dz).normalize(),
    ).intersectObject(cave, false)
  assert.ok(hit(1, 0, 0)[0].distance > 3)
  assert.ok(hit(-1, 0, 0)[0].distance > 3)
  assert.ok(hit(0, 1, 0)[0].distance > 1.4)
  assert.ok(hit(0, 0, -1)[0].distance > 3)
  assert.ok(hit(0, -1, 0)[0].distance < 1.7)
  assert.equal(hit(0, 0, 1).length, 0)
  const above = new T.Raycaster(
    new T.Vector3(20, y + 9, -23),
    new T.Vector3(0, -1, 0),
  ).intersectObject(cave, false)
  assert.ok(above.length)
})

test('caves and cores are stable across frames and removed with the state', () => {
  const scene = new T.Scene()
  const draw = frontierArt(scene)
  draw(world({ caves: [{ x: 8, z: 8 }], cores: [{ x: 1, z: 2 }] }), 0.016)
  const lights = []
  scene.traverse((o) => o.isLight && lights.push(o))
  assert.ok(lights.length <= 1)
  const cave = drawn(scene, 'cave')[0]
  const core = drawn(scene, 'cores')[0]
  assert.equal(core.count, 1)
  const m = new T.Matrix4()
  core.getMatrixAt(0, m)
  assert.ok(m.elements[13] > height(1, 2) + 0.5)
  // The simulation may rebuild plain records each frame.
  draw(world({ caves: [{ x: 8, z: 8 }], cores: [{ x: 1, z: 2 }] }), 0.016)
  assert.equal(drawn(scene, 'cave')[0], cave)
  draw(world(), 0.016)
  assert.equal(drawn(scene, 'cave').length, 0)
  assert.equal(core.count, 0)
  // A stable light count avoids recompiling every shader during play.
  const after = []
  scene.traverseVisible((o) => o.isLight && after.push(o))
  assert.equal(after.length, lights.length)
})

test('cavemen and dealers enter thermal vision and regain their own materials afterwards', () => {
  const scene = new T.Scene()
  const draw = frontierArt(scene)
  const g = world({ strangers: [stranger('Caveman'), stranger('Bigfoot')] })
  draw(g, 1 / 60)
  const models = drawn(scene, 'stranger')
  const skins = models.map((o) => o.getObjectByName('near').material)
  g.vision = true
  draw(g, 1 / 60)
  for (const o of models)
    assert.ok(o.getObjectByName('near').material.isMeshNormalMaterial)
  g.vision = false
  draw(g, 1 / 60)
  models.forEach((o, i) =>
    assert.equal(o.getObjectByName('near').material, skins[i]),
  )
})
