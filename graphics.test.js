import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Hunt, seedRandom } from './src/sim.js'
import { cell, cellKey, regionAt, stream } from './src/land.js'
import { undergrowth } from './src/undergrowth.js'
import { landscape } from './src/landscape.js'
import { fern, mulga, saltbush, spinifex } from './src/flora.js'
import {
  daylight,
  outbackAt,
  sky,
  snowDetail,
  winterLight,
} from './src/atmosphere.js'

const seed = 4242
function findRegion(zone) {
  for (let r = 0; r < 1500; r += 24)
    for (let a = 0; a < 6.28; a += 0.2) {
      const i = cell(r * Math.cos(a)),
        j = cell(r * Math.sin(a))
      let same = true
      for (const u of [-0.5, 0, 0.5])
        for (const v of [-0.5, 0, 0.5])
          same &&= regionAt(seed, (i + u) * 48, (j + v) * 48) === zone
      if (same) return { i, j }
    }
  assert.fail('no tile in region ' + zone)
}
const tileIn = (zone, extra) => ({
  ...findRegion(zone),
  id: 99,
  seed,
  objects: [],
  ...extra,
})
const brush = undergrowth(new T.Scene(), { snow: null }, null)
function grow(tile) {
  const chunks = []
  brush(tile, chunks)
  return chunks
}
function positions(chunks) {
  const m = new T.Matrix4(),
    list = []
  for (const mesh of chunks)
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m)
      list.push({ x: m.elements[12], z: m.elements[14], kind: mesh.name })
    }
  return list
}
const triangles = (g) => (g.index || g.attributes.position).count / 3

test('flora stays rooted, unit sized, coloured and cheap', () => {
  for (const make of [spinifex, saltbush, mulga, fern]) {
    const g = make(seedRandom(4))
    g.computeBoundingBox()
    const { min, max } = g.boundingBox
    assert.ok(min.y >= -0.01 && max.y > 0.35 && max.y < 1.25, make.name)
    assert.ok(Math.max(-min.x, max.x, -min.z, max.z) < 1.1, make.name)
    assert.ok(triangles(g) <= 320, make.name)
    assert.equal(g.attributes.color.count, g.attributes.position.count)
    assert.ok([...g.attributes.position.array].every(Number.isFinite))
  }
})

test('the outback grows dense mixed scrub that no other region has', () => {
  const kinds = (zone) => {
    const count = {}
    for (const p of positions(grow(tileIn(zone))))
      count[p.kind] = (count[p.kind] || 0) + 1
    return count
  }
  const red = kinds(3)
  assert.ok(red.spinifex > 50)
  assert.ok(red.saltbush > 10)
  assert.ok(red.mulga > 5)
  assert.ok(red.gibber > 50)
  assert.ok(red.tussock > 50)
  for (const zone of [0, 1, 2]) {
    const k = kinds(zone)
    assert.ok(!k.spinifex && !k.mulga && !k.gibber)
  }
  assert.ok(kinds(1).fern > 20)
})

test('brush keeps out of ponds and caves, with reeds only on the bank', () => {
  for (const zone of [0, 1, 2, 3]) {
    const at = findRegion(zone),
      x = at.i * 48 + 4,
      z = at.j * 48 - 5
    const objects = [{ x: x + 9.5, z, r: 0.4, h: 1, rock: true, zone }]
    const wet = positions(
      grow(tileIn(zone, { objects, pond: { x, z, radius: 7 } })),
    )
    assert.ok(wet.every((p) => Math.hypot(p.x - x, p.z - z) > 7))
    assert.ok(wet.some((p) => Math.hypot(p.x - x, p.z - z) < 9.5))
    const dry = positions(
      grow(tileIn(zone, { objects, cave: { x, z: z + 3 } })),
    )
    assert.ok(dry.length > 50)
    assert.ok(dry.every((p) => Math.hypot(p.x - x, p.z - z) > 8))
  }
})

test('planting is deterministic, bounded and leaves collision data alone', () => {
  const tile = tileIn(3, { objects: [] }),
    before = JSON.stringify(tile)
  const chunks = grow(tile)
  assert.deepEqual(positions(chunks), positions(grow(tile)))
  assert.equal(JSON.stringify(tile), before)
  assert.ok(chunks.length <= 8)
  const total = chunks.reduce((n, m) => n + m.count * triangles(m.geometry), 0)
  assert.ok(total < 95000, String(total))
})

test('ground is saturated red in the outback, white at home and damp by ponds', () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const tiles = new Map()
  const add = (t) => tiles.set(cellKey(t.i, t.j), t)
  const red = tileIn(3),
    home = { i: 0, j: 0, id: 1, seed, objects: [] }
  add(red)
  add(home)
  const mean = (tile) => {
    const floor = scene.children.find(
      (m) =>
        m.geometry?.attributes.position.getX(0) === (tile.i - 0.5) * 48 &&
        m.geometry.attributes.position.getZ(0) === (tile.j - 0.5) * 48,
    )
    const c = floor.geometry.attributes.color,
      sum = [0, 0, 0]
    for (let i = 0; i < c.count; i++)
      for (let k = 0; k < 3; k++) sum[k] += c.array[i * 3 + k] / c.count
    return sum
  }
  const draw = landscape(
    scene,
    [],
    new T.MeshBasicMaterial(),
    () => [],
    () => {},
  )
  draw({ tiles, objects: [] }, camera)
  const dryRed = mean(red),
    white = mean(home)
  assert.ok(dryRed[0] > 4 * dryRed[1] && dryRed[1] > dryRed[2])
  assert.ok(white[2] > 0.9)
  const wet = new Map([
    [
      cellKey(red.i, red.j),
      { ...red, pond: { x: red.i * 48, z: red.j * 48, radius: 7 } },
    ],
  ])
  draw({ tiles: wet, objects: [] }, camera)
  assert.ok(mean(red)[0] < dryRed[0])
})

test('outback light blends in continuously and is off elsewhere', () => {
  assert.equal(outbackAt(null, 900, 900), 0)
  assert.equal(outbackAt(seed, 0, 0), 0)
  const { i, j } = findRegion(3)
  assert.ok(outbackAt(seed, i * 48, j * 48) > 0.3)
  let last = 0,
    peak = 0
  for (let x = 0; x < 1200; x += 0.5) {
    const v = outbackAt(seed, x, 40)
    assert.ok(v >= 0 && v <= 1 && Math.abs(v - last) < 0.06)
    last = v
    peak = Math.max(peak, v)
  }
  assert.ok(peak > 0.95)
  const g = new Hunt([], seedRandom(15))
  g.seed = seed
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0, 0)
  const sun = new T.DirectionalLight(),
    ambient = new T.HemisphereLight()
  const warmth = (x, z) => {
    g.wolf.x = x
    g.wolf.z = z
    stream(g)
    daylight(g, sun, ambient, scene)
    return scene.fog.color.r / scene.fog.color.b
  }
  assert.ok(warmth(i * 48, j * 48) > warmth(0, 0) * 1.3)
})

test('shader patches still find their anchors in this version of three', () => {
  globalThis.document ??= {
    createElementNS: () => ({
      addEventListener() {},
      removeEventListener() {},
    }),
  }
  const ground = winterLight(new T.MeshStandardMaterial({ vertexColors: true }))
  snowDetail(ground)
  const shader = {
    uniforms: {},
    vertexShader: T.ShaderLib.standard.vertexShader,
    fragmentShader: T.ShaderLib.standard.fragmentShader,
  }
  ground.onBeforeCompile(shader, null)
  const f = shader.fragmentShader
  for (const s of [
    'uniform float outback',
    'float ripple',
    'float snowy',
    'sparkle*snowy',
  ])
    assert.ok(f.includes(s), s)
  assert.ok(f.includes('vec2 weight=vec2(2.)-abs(offset)'))
  assert.ok(shader.uniforms.outback)
  const dome = sky(new T.LoadingManager())
  assert.equal(dome.material.uniforms.outback, shader.uniforms.outback)
  assert.ok(dome.material.fragmentShader.includes('uniform float outback'))
})
