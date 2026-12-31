import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { height } from './src/sim.js'
import { critter, critterKinds } from './src/critters.js'
import { critterArt } from './src/critter-art.js'

function setup(...list) {
  const scene = new T.Scene(),
    draw = critterArt(scene)
  const g = { time: 1, wolf: { x: 0, z: 0 }, strangers: list }
  const herd = scene.getObjectByName('critters'),
    marks = scene.getObjectByName('critter-warnings')
  const slots = () => {
    const out = []
    for (let i = 0; i < herd.maxInstanceCount; i++)
      if (herd.getVisibleAt(i)) {
        const m = new T.Matrix4()
        herd.getMatrixAt(i, m)
        out.push({ m, id: herd.getGeometryIdAt(i) })
      }
    return out
  }
  return { scene, draw, g, herd, marks, slots }
}

test('all critters share one batch and one warning mesh', () => {
  const list = critterKinds.map((k, i) => critter(k, i * 3, -6)),
    { scene, draw, g, herd, slots } = setup(...list)
  const objects = scene.children.length
  draw(g, 1 / 60)
  assert.equal(objects, 2)
  assert.ok(slots().length > list.length)
  for (const { m } of slots()) assert.ok(m.elements.every(Number.isFinite))
  for (const a of Object.values(herd.geometry.attributes))
    assert.ok(a.array.every(Number.isFinite))
  for (let i = 0; i < 200; i++) draw(g, 1 / 60)
  assert.equal(scene.children.length, objects)
})

test('each kind draws near its simulated position, at its altitude', () => {
  for (const kind of critterKinds) {
    const a = critter(kind, 5, -9),
      { draw, g, slots } = setup(a)
    draw(g, 1 / 60)
    const p = new T.Vector3()
    for (const { m } of slots()) {
      p.setFromMatrixPosition(m)
      assert.ok(Math.hypot(p.x - 5, p.z + 9) < 1.8, kind)
      const y = p.y - height(5, -9) - a.lift
      assert.ok(y > -0.7 && y < 2.4, kind + ' ' + y)
    }
  }
})

test('distant, removed and foreign strangers are culled, and crowds stay capped', () => {
  const a = critter('Crow', 0, -200),
    { draw, g, herd, slots } = setup(a, { kind: 'Hound', x: 1, z: 1 })
  draw(g, 1 / 60)
  assert.equal(slots().length, 0)
  assert.equal(herd.visible, false)
  g.strangers = Array.from({ length: 80 }, () => critter('Bees', 2, 2))
  draw(g, 1 / 60)
  assert.ok(slots().length <= herd.maxInstanceCount)
  g.strangers = undefined
  draw(g, 1 / 60)
  assert.equal(slots().length, 0)
})

test('warnings are marked on the ground until the strike ends', () => {
  const a = critter('Eagle', 0, -12),
    { draw, g, marks } = setup(a)
  draw(g, 1 / 60)
  assert.equal(marks.count, 0)
  Object.assign(a, { state: 'warn', aim: { x: 3, z: 1 }, attack: 1 })
  draw(g, 1 / 60)
  assert.equal(marks.count, 1)
  const m = new T.Matrix4()
  marks.getMatrixAt(0, m)
  assert.ok(
    Math.abs(m.elements[12] - 3) < 1e-5 && Math.abs(m.elements[14] - 1) < 1e-5,
  )
  a.dead = true
  draw(g, 1 / 60)
  assert.equal(marks.count, 0)
})

test('poses follow simulation time, so a paused game holds still', () => {
  for (const kind of critterKinds) {
    const a = critter(kind, 2, -5),
      { draw, g, slots } = setup(a)
    draw(g, 1 / 60)
    const before = JSON.stringify(slots())
    draw(g, 1 / 60)
    assert.equal(JSON.stringify(slots()), before)
    a.walk += 0.7
    g.time += 0.21
    draw(g, 1 / 60)
    assert.notEqual(JSON.stringify(slots()), before, kind)
  }
})

test('every part is solid and faces outward', () => {
  const { herd } = setup()
  const { position } = herd.geometry.attributes,
    index = herd.geometry.index,
    v = [0, 1, 2].map(() => new T.Vector3())
  for (let id = 0; id < herd.instanceCount; id++) {
    let range
    try {
      range = herd.getGeometryRangeAt(id)
    } catch {
      break
    }
    // Weld shared positions, then every edge must be matched in reverse.
    const edges = new Map()
    const key = (p) =>
      p
        .toArray()
        .map((n) => Math.round(n * 1e5) + 0)
        .join()
    let volume = 0
    for (let i = range.start; i < range.start + range.count; i += 3) {
      v.forEach((p, k) => p.fromBufferAttribute(position, index.getX(i + k)))
      volume += v[0].dot(v[1].clone().cross(v[2])) / 6
      const names = v.map(key)
      for (let k = 0; k < 3; k++) {
        const [a, b] = [names[k], names[(k + 1) % 3]]
        if (a === b) continue
        edges.set(a + '>' + b, (edges.get(a + '>' + b) || 0) + 1)
        edges.set(b + '>' + a, (edges.get(b + '>' + a) || 0) - 1)
      }
    }
    assert.ok(volume > 0, 'part ' + id + ' is inside out')
    assert.ok(
      [...edges.values()].every((n) => n === 0),
      'part ' + id + ' is open',
    )
  }
})
