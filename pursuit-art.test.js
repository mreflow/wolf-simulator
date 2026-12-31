import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { height } from './src/sim.js'
import { pursuitArt } from './src/pursuit-art.js'
import { hound, houndBones } from './src/wildlife/hound.js'
import { kangaroo, kangarooBones } from './src/wildlife/kangaroo.js'

const beast = (kind, more) => ({
  kind,
  x: 3,
  z: -4,
  yaw: 0,
  walk: 0,
  speed: 0,
  attack: 0,
  dead: false,
  fall: 0,
  ...more,
})
const world = (more) => ({
  wolf: { x: 0, z: 0 },
  strangers: [],
  traps: [],
  projectiles: [],
  ...more,
})
const shown = (scene, name) => {
  const list = []
  scene.traverseVisible((o) => o.name === name && list.push(o))
  return list
}
const bone = (root, name) => root.getObjectByName(name)
const at = (o) => o.getWorldPosition(new T.Vector3())
// The lowest rendered skin vertex relative to the terrain directly beneath it.
function clearance(root) {
  root.updateMatrixWorld(true)
  let skin
  root.traverse((o) => {
    if (o.isSkinnedMesh && o.userData.distant) skin = o
  })
  const v = new T.Vector3()
  let low = Infinity
  for (let i = 0; i < skin.geometry.attributes.position.count; i++) {
    skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld)
    low = Math.min(low, v.y - height(v.x, v.z))
  }
  return low
}

for (const [kind, make, bones] of [
  ['Hound', hound, houndBones],
  ['Kangaroo', kangaroo, kangarooBones],
])
  test(kind + ' sculpt is finite, grounded and fully skinned', () => {
    for (const detail of [false, true]) {
      const g = make(detail).geometry()
      const { position, skinIndex, skinWeight } = g.attributes
      for (const a of Object.values(g.attributes))
        assert.ok(a.count === position.count && a.array.every(Number.isFinite))
      assert.ok(skinIndex.array.every((i) => i < bones.length))
      for (let i = 0; i < position.count; i++) {
        const w = [0, 1, 2, 3].reduce(
          (s, j) => s + skinWeight.array[i * 4 + j],
          0,
        )
        assert.ok(Math.abs(w - 1) < 1e-4)
      }
      g.computeBoundingBox()
      assert.ok(Math.abs(g.boundingBox.min.y) < 0.03)
    }
  })

test('strangers follow the sim heading and other kinds are ignored', () => {
  const scene = new T.Scene(),
    draw = pursuitArt(scene)
  for (const kind of ['Hound', 'Kangaroo'])
    for (const yaw of [0, 1.2, -2.5]) {
      const g = world({ strangers: [beast(kind, { yaw }), beast('Yeti')] })
      draw(g, 0.016)
      const roots = [...shown(scene, 'Hound'), ...shown(scene, 'Kangaroo')]
      assert.equal(roots.length, 1)
      const [root] = roots
      root.updateMatrixWorld(true)
      const face = at(bone(root, 'head')).sub(at(bone(root, 'pelvis')))
      face.y = 0
      face.normalize()
      assert.ok(face.x * Math.sin(yaw) - face.z * Math.cos(yaw) > 0.97)
      assert.equal(root.position.y, height(3, -4))
    }
})

test('models are pooled, hidden when unused and safe with missing lists', () => {
  const scene = new T.Scene(),
    draw = pursuitArt(scene)
  draw({}, 0.016)
  const a = beast('Hound')
  draw(world({ strangers: [a] }), 0.016)
  let count = 0
  scene.traverse(() => count++)
  draw(world(), 0.016)
  assert.equal(shown(scene, 'Hound').length, 0)
  draw(world({ strangers: [beast('Hound')] }), 0.016)
  let again = 0
  scene.traverse(() => again++)
  assert.equal(again, count)
})

test('running feet plant without sinking or sliding', () => {
  for (const [kind, foot, speed] of [
    ['Hound', 'footL', 8],
    ['Hound', 'toeR', 2],
    ['Kangaroo', 'toeL', 7],
    ['Kangaroo', 'toeL', 2],
  ]) {
    const scene = new T.Scene(),
      draw = pursuitArt(scene),
      a = beast(kind, { speed })
    let last,
      planted = 0,
      slide = 0,
      lifted = 0
    for (let i = 0; i < 240; i++) {
      a.z -= speed / 120
      a.walk += (speed / 120) * 1.65
      draw(world({ wolf: a, strangers: [a] }), 1 / 120)
      const root = shown(scene, kind)[0]
      if (i % 12 === 0) assert.ok(clearance(root) > -0.16, kind + ' sinks')
      root.updateMatrixWorld(true)
      const p = root.worldToLocal(at(bone(root, foot)))
      lifted = Math.max(lifted, p.y)
      if (last && i > 100 && p.y < 0.066 && last.y < 0.066) {
        planted++
        slide += Math.abs(p.z - last.z - speed / 120)
      }
      last = p
    }
    assert.ok(lifted > 0.09, kind + foot + ' lifts')
    assert.ok(planted > 8, kind + foot + ' plants')
    assert.ok(slide / planted < (speed / 120) * 0.35, kind + foot + ' slides')
  }
})

test('attacks animate: hounds open their jaws, kangaroos throw overhead', () => {
  const scene = new T.Scene(),
    draw = pursuitArt(scene)
  const dog = beast('Hound'),
    roo = beast('Kangaroo', { x: 6 })
  let jaw = 0,
    hand = -9
  for (let i = 0; i <= 40; i++) {
    dog.attack = roo.attack = 1 - i / 40
    draw(world({ strangers: [dog, roo] }), 0.016)
    const d = shown(scene, 'Hound')[0],
      k = shown(scene, 'Kangaroo')[0]
    k.updateMatrixWorld(true)
    jaw = Math.min(jaw, bone(d, 'jaw').rotation.x)
    hand = Math.max(hand, at(bone(k, 'handR')).y - at(bone(k, 'head')).y)
  }
  assert.ok(jaw < -0.4)
  assert.ok(hand > 0)
})

test('the held boomerang leaves the hand while its projectile is flying', () => {
  const scene = new T.Scene(),
    draw = pursuitArt(scene)
  const roo = beast('Kangaroo', { attack: 0.5 }),
    shot = { kind: 'Boomerang', x: 3, z: -5, y: 2, yaw: 0, age: 0 }
  const held = () => shown(scene, 'held-boomerang').length
  draw(world({ strangers: [roo] }), 0.016)
  assert.equal(held(), 1)
  draw(world({ strangers: [roo], projectiles: [shot] }), 0.016)
  assert.equal(held(), 0)
  shot.x = 30
  draw(world({ strangers: [roo], projectiles: [shot] }), 0.016)
  assert.equal(held(), 0)
  draw(world({ strangers: [roo] }), 0.016)
  assert.equal(held(), 1)
})

test('fallen strangers come to rest on the snow', () => {
  for (const kind of ['Hound', 'Kangaroo']) {
    const scene = new T.Scene(),
      draw = pursuitArt(scene),
      a = beast(kind, { speed: 5, walk: 2 })
    draw(world({ strangers: [a] }), 0.016)
    Object.assign(a, { dead: true, speed: 0 })
    for (let i = 0; i <= 60; i++) {
      a.fall = Math.min(1, i / 40)
      draw(world({ strangers: [a] }), 0.016)
    }
    const root = shown(scene, kind)[0]
    const low = clearance(root)
    assert.ok(low > -0.13 && low < 0.06, kind + ' rests at ' + low)
    const head = at(bone(root, 'head'))
    assert.ok(head.y - height(head.x, head.z) < 0.42)
  }
})

test('traps lie open, snap shut and glow only through scent', () => {
  const scene = new T.Scene(),
    draw = pursuitArt(scene),
    trap = { x: 2, z: 2, armed: true, triggered: false },
    g = world({ traps: [trap] })
  draw(g, 0.016)
  const [root] = shown(scene, 'trap'),
    jaw = bone(root, 'jawA')
  assert.ok(Math.abs(jaw.rotation.x) > 1.2)
  assert.equal(shown(scene, 'trap-scent').length, 0)
  g.scent = true
  draw(g, 0.016)
  assert.equal(shown(scene, 'trap-scent').length, 1)
  Object.assign(trap, { armed: false, triggered: true })
  for (let i = 0; i < 60; i++) draw(g, 0.016)
  assert.ok(Math.abs(jaw.rotation.x) < 0.2)
})

test('projectiles use absolute height, spin with age and disappear', () => {
  const scene = new T.Scene(),
    draw = pursuitArt(scene)
  const g = world({
    projectiles: [
      { kind: 'Boomerang', x: 1, z: 2, y: 7, yaw: 0.4, age: 0.1 },
      { kind: 'Rock', x: -1, z: 3, y: 5, yaw: 0, age: 0.1 },
    ],
  })
  draw(g, 0.016)
  for (const [name, i] of [
    ['Boomerang', 0],
    ['Rock', 1],
  ]) {
    const [o] = shown(scene, name),
      p = g.projectiles[i]
    assert.deepEqual(o.position.toArray(), [p.x, p.y, p.z])
    const turn = o.getObjectByName('spin').quaternion.clone()
    p.age += 0.05
    draw(g, 0.016)
    assert.ok(turn.angleTo(o.getObjectByName('spin').quaternion) > 0.1)
  }
  g.projectiles = []
  draw(g, 0.016)
  assert.equal(
    shown(scene, 'Rock').length + shown(scene, 'Boomerang').length,
    0,
  )
})

test('thermal vision lights living strangers and restores their coats', () => {
  const scene = new T.Scene(),
    draw = pursuitArt(scene),
    a = beast('Hound'),
    g = world({ strangers: [a], vision: true })
  const hot = () => {
    let n = 0
    scene.traverse((o) => (n += o.material?.isMeshNormalMaterial ? 1 : 0))
    return n
  }
  draw(g, 0.016)
  assert.ok(hot() > 0)
  a.dead = true
  draw(g, 0.016)
  assert.equal(hot(), 0)
})
