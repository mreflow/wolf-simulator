import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { height } from './src/sim.js'
import { pondArt } from './src/pond-art.js'
import { gatorGeometry, gatorBones, strike } from './src/alligator.js'
import { waterMaterial } from './src/pond-water.js'

const setup = () => {
  const scene = new T.Scene(),
    draw = pondArt(scene),
    pond = { x: 20, z: -14, radius: 7 }
  const a = {
    kind: 'Alligator',
    x: 20,
    z: -14,
    yaw: 0.8,
    walk: 0,
    speed: 0,
    attack: 0,
    dead: false,
    fall: 0,
    home: pond,
  }
  const g = {
    wolf: { x: 0, z: 0 },
    ponds: [pond],
    strangers: [a, { kind: 'Moose', x: 1, z: 1 }],
  }
  const named = (n) => scene.children.filter((o) => o.name === n && o.visible)
  const at = (part) => {
    scene.updateMatrixWorld(true)
    return named('alligator')[0]
      .getObjectByName(part)
      .getWorldPosition(new T.Vector3())
  }
  return { scene, draw, g, a, pond, named, at }
}

test('alligator geometry is finite, indexed and fully skinned', () => {
  const geo = gatorGeometry(),
    { position, skinIndex, skinWeight } = geo.attributes
  for (const attr of Object.values(geo.attributes)) {
    assert.equal(attr.count, position.count)
    assert.ok(attr.array.every(Number.isFinite))
  }
  assert.ok(geo.index.array.every((i) => i < position.count))
  assert.ok(skinIndex.array.every((i) => i < gatorBones.length))
  for (let i = 0; i < skinWeight.count; i++) {
    const sum = [0, 1, 2, 3].reduce(
      (n, k) => n + skinWeight.getComponent(i, k),
      0,
    )
    assert.ok(Math.abs(sum - 1) < 1e-5)
  }
  geo.computeBoundingBox()
  const { min, max } = geo.boundingBox
  assert.ok(min.y > -0.03 && min.y < 0.06, 'feet at ' + min.y)
  assert.ok(max.z - min.z > 3.5 && max.z - min.z < 5)
  assert.ok(position.count < 9000)
  // Signed volume is positive only when the surfaces wind outward.
  const p = [0, 1, 2].map(() => new T.Vector3())
  let volume = 0
  for (let i = 0; i < geo.index.count; i += 3) {
    p.forEach((v, k) => v.fromBufferAttribute(position, geo.index.getX(i + k)))
    volume += p[0].dot(p[1].clone().cross(p[2])) / 6
  }
  assert.ok(volume > 0.2, 'volume ' + volume)
})

test('water follows the terrain seven centimetres up across the pond', () => {
  const { draw, g, pond, scene } = setup()
  draw(g, 0.016)
  scene.updateMatrixWorld(true)
  const water = scene.getObjectByName('water'),
    p = water.geometry.attributes.position,
    v = new T.Vector3()
  let inside = 0
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(water.matrixWorld)
    if (Math.hypot(v.x - pond.x, v.z - pond.z) > pond.radius) continue
    inside++
    assert.ok(Math.abs(v.y - height(v.x, v.z) - 0.07) < 1e-4)
  }
  assert.ok(inside > 200)
})

test('ponds and alligators appear once, move, and are released', () => {
  const { draw, g, a, named } = setup()
  for (let i = 0; i < 5; i++) draw(g, 0.016)
  assert.equal(named('pond').length, 1)
  assert.equal(named('alligator').length, 1)
  g.ponds = [{ ...g.ponds[0] }]
  const before = named('pond')[0]
  draw(g, 0.016)
  assert.equal(named('pond')[0], before, 'equal pond is not rebuilt')
  a.eaten = true
  draw(g, 0.016)
  assert.equal(named('alligator').length, 0)
  g.ponds = []
  g.strangers = []
  draw(g, 0.016)
  assert.equal(named('pond').length, 0)
  draw({ wolf: { x: 0, z: 0 } }, 0)
})

test('the head leads along +sin, -cos of yaw', () => {
  const { draw, g, a, at } = setup()
  for (const yaw of [0, 0.8, 2.5, -1.7]) {
    a.yaw = yaw
    draw(g, 0)
    const h = at('head')
    assert.ok((h.x - a.x) * Math.sin(yaw) - (h.z - a.z) * Math.cos(yaw) > 0.6)
  }
})

test('swimming alligators float low and walk higher on land', () => {
  const { draw, g, a, at } = setup()
  draw(g, 0)
  const wet = at('head').y - height(a.x, a.z)
  const land = setup()
  land.a.x += 12
  land.draw(land.g, 0)
  const dry = land.at('head').y - height(land.a.x, land.a.z)
  assert.ok(dry > wet + 0.08, `${dry} ${wet}`)
})

test('an attack opens the jaws then closes them as it counts down', () => {
  assert.equal(strike(0).gape, 0)
  assert.ok(strike(0.75).gape > 0.95)
  assert.ok(strike(0.4).gape < 0.05)
  assert.ok(Math.abs(strike(1).gape) < 1e-6 && Math.abs(strike(1).lunge) < 1e-6)
  assert.ok(Math.abs(strike(0.001).lunge) < 0.02)
  const { draw, g, a, named } = setup()
  draw(g, 0)
  const jaw = named('alligator')[0].getObjectByName('jaw'),
    rest = jaw.rotation.x
  a.attack = 0.75
  draw(g, 0.016)
  assert.ok(jaw.rotation.x < rest - 0.5)
})

test('jaws stay open through the warning and meet as the bite lands', () => {
  assert.ok(strike(0.6).gape > 0.95)
  assert.ok(strike(0.48).gape < 0.05 && strike(0.5).lunge > 0.95)
})

test('the snap throws water once, then it settles', () => {
  const { draw, g, a, scene } = setup()
  const drops = scene.getObjectByName('spray')
  a.attack = 1
  draw(g, 0.016)
  a.attack = 0.52
  draw(g, 0.016)
  assert.equal(drops.count, 0)
  a.attack = 0.49
  draw(g, 0.016)
  assert.ok(drops.count > 20)
  a.attack = 0
  for (let i = 0; i < 60; i++) draw(g, 0.033)
  assert.equal(drops.count, 0)
})

test('a dead alligator finishes belly up, above the ground', () => {
  const { draw, g, a, named, scene } = setup()
  a.x += 12
  draw(g, 0.016)
  a.dead = true
  a.fall = 1
  for (let i = 0; i < 60; i++) draw(g, 0.05)
  scene.updateMatrixWorld(true)
  const e = named('alligator')[0].getObjectByName('pelvis').matrixWorld.elements
  assert.ok(e[5] < -0.8)
  assert.ok(e[13] > height(a.x, a.z))
})

test('all bone transforms stay finite through every state', () => {
  const { draw, g, a, named, scene } = setup()
  g.wolf = { x: a.x, z: a.z }
  for (let i = 0; i < 300; i++) {
    a.walk += 0.1
    a.x += 0.05
    a.speed = i % 90 < 45 ? 2.4 : 0
    a.attack = Math.max(0, 1 - (i % 80) / 40)
    a.dead = i > 260
    a.fall = Math.max(0, (i - 260) / 40)
    draw(g, 0.016)
  }
  scene.updateMatrixWorld(true)
  named('alligator')[0].traverse((o) =>
    assert.ok(o.matrixWorld.elements.every(Number.isFinite), o.name),
  )
})

test('custom shading finds its hooks in this version of three', () => {
  for (const material of [waterMaterial(), ...artMaterials()]) {
    const shader = {
      uniforms: {},
      vertexShader: T.ShaderLib.standard.vertexShader,
      fragmentShader: T.ShaderLib.standard.fragmentShader,
    }
    const { vertexShader, fragmentShader } = shader
    material.onBeforeCompile(shader, null)
    assert.notEqual(shader.fragmentShader, fragmentShader)
    assert.notEqual(shader.vertexShader, vertexShader)
    assert.ok(shader.fragmentShader.includes('uniform vec4 climate'))
    if (material.name) {
      assert.match(shader.vertexShader, /varying vec3 v(Local|Rest)/)
      assert.match(shader.fragmentShader, /roughnessFactor=mix/)
    }
  }
})
function artMaterials() {
  const { draw, g, named } = setup()
  draw(g, 0)
  const found = []
  named('alligator')[0].traverse((o) => o.material && found.push(o.material))
  return found
}
