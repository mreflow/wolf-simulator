import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { formClock, formKit, formOf, forms } from './src/forms.js'
import { leapShape, throwShape, throwing } from './src/moves.js'
import { eyeRise, framing, player, playerSize } from './src/player.js'
import { companions } from './src/wolf.js'
import { wolfBones } from './src/wildlife/wolf.js'
import { height } from './src/sim.js'

const play = (extra) => ({
  wolf: { x: 4, z: -3, yaw: 0, pitch: 0 },
  account: {},
  wolves: [],
  nearby: () => [],
  time: 1,
  steps: 0,
  speed: 0,
  vx: 0,
  vz: 0,
  lift: 0,
  shift: 0,
  bite: 0,
  howl: 0,
  dig: 0,
  markProgress: 0,
  jumpHeight: 0,
  jumpVelocity: 0,
  throwTime: 0,
  robot: 0,
  hybrid: 0,
  rage: 0,
  ...extra,
})
function stage() {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(72, 1.6, 0.045, 280)
  const draw = player(scene, camera)
  const [man, anchor] = scene.children
  const wolf = anchor.children[0]
  const run = (game, frames, third = true) => {
    for (let i = 0; i < frames; i++) {
      const w = game.wolf
      game.time += 1 / 60
      w.z -= game.speed / 60
      game.vz = game.speed
      game.steps += (game.speed * 1.36) / 60
      camera.position.set(w.x, height(w.x, w.z) + 0.88, w.z)
      draw(game, 1 / 60, third, 1)
      scene.updateMatrixWorld(true)
      for (const b of Object.values(wolf.bones))
        assert.ok(b.matrixWorld.elements.every(Number.isFinite))
      assert.ok(camera.matrixWorldInverse.elements.every(Number.isFinite))
    }
  }
  return { scene, camera, man, anchor, wolf, run }
}

test('robot outranks hybrid, which outranks rage, and each form fades out after its timer', () => {
  assert.equal(formOf({ robot: 1, hybrid: 9, rage: 9 }), 'robot')
  assert.equal(formOf({ robot: 0, hybrid: 9, rage: 9 }), 'hybrid')
  assert.equal(formOf({ rage: 1 }), 'rage')
  assert.equal(formOf({}), null)
  const clock = formClock(),
    g = { robot: 20 }
  const steps = (n) => {
    for (let i = 0; i < n; i++) clock.step(g, 1 / 60)
  }
  steps(1)
  assert.ok(clock.burst > 0.9 && clock.power < 0.1)
  steps(80)
  assert.equal(clock.power, 1)
  assert.ok(!clock.warning && Math.abs(clock.size - forms.robot.size) < 1e-6)
  g.robot = 2
  steps(1)
  assert.ok(clock.warning)
  g.robot = 0
  steps(10)
  assert.equal(clock.kind, 'robot')
  steps(40)
  assert.equal(clock.kind, null)
  assert.equal(clock.size, 1)
  g.rage = 5
  steps(60)
  clock.step({}, 1 / 60)
  assert.equal(clock.kind, null, 'a new hunt starts in plain fur')
})

test('form kits are finite, bound to real bones and cheap to draw', () => {
  for (const kind of [...Object.keys(forms), 'guardian']) {
    const { solid, energy } = formKit(kind)
    for (const g of [solid, energy].filter(Boolean)) {
      const n = g.attributes.position.count
      assert.ok(n / 3 < 16000, kind + ' has ' + n / 3 + ' triangles')
      for (const a of Object.values(g.attributes)) {
        assert.equal(a.count, n)
        assert.ok(a.array.every(Number.isFinite))
      }
      assert.ok(g.attributes.skinIndex.array.every((i) => i < wolfBones.length))
      g.computeBoundingBox()
      assert.ok(g.boundingBox.min.y > -0.02, kind + ' reaches under the snow')
      assert.ok(g.boundingBox.max.length() < 2)
    }
  }
})

test('the player wolf is half as large again and still stands on the snow', () => {
  assert.ok(playerSize >= 1.5 && playerSize <= 1.56)
  const { anchor, wolf, run } = stage()
  const game = play()
  run(game, 60)
  assert.ok(Math.abs(anchor.scale.y - playerSize) < 1e-6)
  const { x, z } = game.wolf
  for (const n of ['toeL', 'toeR', 'footL', 'footR']) {
    const p = wolf.bones[n].getWorldPosition(new T.Vector3())
    const gap = p.y - height(p.x, p.z)
    assert.ok(gap > 0.02 && gap < 0.13, n + ' ' + gap)
  }
  assert.ok(Math.hypot(anchor.position.x - x, anchor.position.z - z) < 1e-6)
})

test('first- and third-person cameras rise with size, form and jumps', () => {
  assert.ok(Math.abs(eyeRise(play()) - 0.88 * 0.53) < 1e-9)
  // Story scenes film as a human that never shifted: no offset at all.
  assert.equal(eyeRise(play({ human: true })), 0)
  assert.ok(Math.abs(eyeRise(play({ human: true, shift: 1 })) - 0.73) < 1e-9)
  assert.ok(
    framing(play({ jumpHeight: 1 })).focus > framing(play()).focus + 0.5,
  )
  const { camera, run } = stage()
  const game = play()
  const eye = (third) => {
    run(game, 50, third)
    return camera.position.y - height(game.wolf.x, game.wolf.z)
  }
  const low = eye(false)
  assert.ok(Math.abs(low - 1.3464) < 0.001)
  game.jumpHeight = 1.1
  assert.ok(Math.abs(eye(false) - low - 1.1) < 0.001)
})

test('a leap stretches, tucks, reaches and then settles', () => {
  assert.equal(leapShape(0, 5).air, 0)
  assert.ok(leapShape(0.5, 4).up > 0.9)
  assert.ok(leapShape(1.2, 0).tuck > 0.9)
  assert.ok(leapShape(0.5, -4).down > 0.9)
  const { anchor, wolf, run } = stage()
  const game = play({ speed: 6 })
  run(game, 40)
  const nose = () =>
    wolf.bones.head.getWorldPosition(new T.Vector3()).y -
    wolf.bones.pelvis.getWorldPosition(new T.Vector3()).y
  Object.assign(game, { jumpHeight: 0.6, jumpVelocity: 4 })
  run(game, 12)
  const rising = nose()
  assert.ok(anchor.position.y > height(game.wolf.x, game.wolf.z) + 0.55)
  game.jumpVelocity = -4
  run(game, 12)
  assert.ok(rising > nose() + 0.1)
  Object.assign(game, { jumpHeight: 0, jumpVelocity: 0 })
  run(game, 1)
  assert.ok(anchor.scale.y < playerSize * 0.97)
  run(game, 40)
  assert.ok(Math.abs(anchor.scale.y - playerSize) < 1e-6)
})

test('the were-human whips a rock overhand and lowers the arm again', () => {
  assert.equal(throwing(0), null)
  assert.ok(Math.abs(throwing(0.45)) < 1e-9)
  assert.ok(throwShape(0.12).arm > 3 && throwShape(0.4).arm < 1)
  assert.ok(throwShape(0.05).stone && !throwShape(0.4).stone)
  const { man, camera, run } = stage()
  const game = play({ human: true, shift: 1 })
  run(game, 20)
  const stone = []
  man.traverse(
    (o) => o.geometry?.type === 'IcosahedronGeometry' && stone.push(o),
  )
  assert.equal(stone.length, 1)
  const hand = () => stone[0].getWorldPosition(new T.Vector3()).y
  const rest = hand()
  let top = 0
  for (let time = 0.45; time > 0; time -= 1 / 60) {
    game.throwTime = time
    run(game, 1)
    top = Math.max(top, hand())
  }
  assert.ok(top > rest + 0.5, 'raised ' + (top - rest))
  game.throwTime = 0
  run(game, 1)
  assert.ok(Math.abs(hand() - rest) < 0.05 && !stone[0].visible)
  const arm = camera.children.at(-1)
  assert.ok(!arm.visible)
  game.throwTime = 0.4
  run(game, 1, false)
  assert.ok(arm.visible)
})

test('each form swaps bodies, sheds bulky clothes and gives them back', () => {
  const { anchor, wolf, run } = stage()
  const fur = wolf.children.filter((o) => o.isSkinnedMesh)
  assert.equal(fur.length, 3)
  const game = play({ account: {} })
  run(game, 5)
  assert.ok(!wolf.forms.group.visible && fur.every((o) => o.visible))
  for (const kind of ['robot', 'hybrid', 'rage']) {
    Object.assign(game, { robot: 0, hybrid: 0, rage: 0, [kind]: 10, speed: 7 })
    run(game, 60)
    assert.ok(wolf.forms.group.visible)
    for (const k of Object.keys(forms))
      assert.equal(wolf.forms.kits[k].visible, k === kind)
    assert.equal(fur[0].visible, kind === 'rage')
    assert.equal(wolf.forms.shell.visible, kind !== 'rage')
    assert.ok(anchor.scale.y > playerSize * 1.04)
  }
  Object.assign(game, { rage: 0, speed: 0 })
  run(game, 60)
  assert.ok(!wolf.forms.group.visible && fur.every((o) => o.visible))
  assert.ok(Math.abs(anchor.scale.y - playerSize) < 1e-6)
  // Ember tint must not leak into the hide shared with the fitting room.
  game.rage = 5
  run(game, 60)
  const { material } = fur[0]
  fur[0].onBeforeRender(null, null, null, null, material)
  assert.ok(material.color.g < 0.8 && material.emissive.r > 0)
  fur[0].onAfterRender(null, null, null, null, material)
  assert.equal(material.color.g, 1)
  assert.equal(material.emissive.r, 0)
})

test('a guardian stands over its packmates in regalia, and the rig can be reused', () => {
  const scene = new T.Scene()
  const draw = companions(scene, (m) => m)
  const mate = (x, guardian) => ({
    x,
    z: -3,
    yaw: 0,
    steps: 0,
    speed: 0,
    turn: 0,
    guardian,
  })
  const game = play({ wolves: [mate(3, true), mate(5)] })
  draw(game, 1 / 60)
  const [a, b] = scene.children
  assert.ok(a.scale.x > b.scale.x * 1.15 && a.scale.y > b.scale.y * 1.1)
  assert.ok(a.regalia.visible && !b.regalia)
  game.wolves.shift()
  draw(game, 1 / 60)
  assert.ok(!a.regalia.visible)
  assert.equal(a.scale.x, a.scale.y)
})

test('every shader hook still matches the renderer source it patches', () => {
  const { wolf } = stage()
  const { solid, energy } = {
    solid: wolf.forms.kits.robot.children[0].material,
    energy: wolf.forms.kits.robot.children[1].material,
  }
  for (const [material, lib, marks] of [
    [
      solid,
      'standard',
      ['vPart=part;', 'roughnessFactor=vPart.z', 'vPart.x*formPulse'],
    ],
    [
      wolf.forms.shell.material,
      'standard',
      ['vRest=position;', 'formHash(vec2 p)', 'light*sweep'],
    ],
    [energy, 'basic', ['vPart=part;', 'diffuseColor.a*=body']],
  ]) {
    const { vertexShader, fragmentShader } = T.ShaderLib[lib]
    const s = { uniforms: {}, vertexShader, fragmentShader }
    material.onBeforeCompile(s, null)
    const all = s.vertexShader + s.fragmentShader
    for (const mark of marks) assert.ok(all.includes(mark), mark)
    for (const [open, close] of ['()', '{}'])
      assert.equal(all.split(open).length, all.split(close).length)
    assert.ok(s.uniforms.formTime)
  }
})

test('an upright hybrid looks alien from both cameras and changes back', () => {
  const kit = formKit('alien').solid
  for (const a of Object.values(kit.attributes))
    assert.ok(a.array.every(Number.isFinite))
  assert.ok(kit.attributes.position.count / 3 < 16000)
  const { man, camera, run } = stage()
  const suit = man.getObjectByName('alien-human'),
    view = camera.getObjectByName('alien-view'),
    skin = camera.getObjectByName('view-rifle').children[1].material
  const plain = skin.color.getHex()
  const game = play({ human: true, shift: 1 })
  run(game, 5)
  assert.ok(!suit.visible && !view.visible)
  game.hybrid = 30
  run(game, 60)
  assert.ok(man.visible && suit.visible && !view.visible)
  // The shared hide is tinted only while it is being drawn.
  let hide
  man.traverse((o) => {
    if (o.isSkinnedMesh && o.parent !== suit) hide ||= o
  })
  const eye = [null, null, camera, null, hide.material, null]
  hide.onBeforeRender(...eye)
  assert.ok(hide.material.color.r < 0.6)
  hide.onAfterRender(...eye)
  assert.equal(hide.material.color.getHex(), 0xffffff)
  run(game, 1, false)
  assert.ok(view.visible && skin.color.getHex() !== plain)
  game.hybrid = 0
  run(game, 60, false)
  assert.ok(!view.visible && skin.color.getHex() === plain)
  run(game, 1)
  assert.ok(!suit.visible)
})

test('the rifle appears only for an armed human, is gripped and recoils', () => {
  const { man, camera, run } = stage()
  const gun = man.getObjectByName('player-rifle'),
    view = camera.getObjectByName('view-rifle')
  const game = play({ human: true, shift: 1, ammo: 0 })
  run(game, 3)
  assert.ok(!gun.visible)
  game.ammo = 5
  run(game, 30)
  assert.ok(gun.visible && !view.visible)
  const point = (x, y, z) => gun.localToWorld(new T.Vector3(x, y, z))
  let skeleton
  man.traverse((o) => (skeleton ||= o.skeleton))
  const wrist = (n) => {
    const i = { L: 4, R: 9 }[n] + 1,
      s = n === 'L' ? -1 : 1
    return skeleton.bones[i].localToWorld(
      new T.Vector3(s * 0.072, -0.23, -0.04),
    )
  }
  for (const recoil of [0, 0.18]) {
    game.recoil = recoil
    run(game, 1)
    assert.ok(wrist('R').distanceTo(point(0.03, -0.075, 0.075)) < 0.03)
    assert.ok(wrist('L').distanceTo(point(-0.03, -0.06, -0.2)) < 0.05)
  }
  game.recoil = 0
  run(game, 20)
  const ahead = point(0, 0, -1).sub(point(0, 0, 0))
  assert.ok(ahead.z < -0.97, 'aims where the player looks')
  run(game, 1, false)
  assert.ok(view.visible)
  const rest = view.position.z
  game.recoil = 0.18
  run(game, 1, false)
  assert.ok(view.position.z > rest + 0.05 && view.rotation.x > 0.1)
  game.human = false
  run(game, 1, false)
  assert.ok(!view.visible)
})
