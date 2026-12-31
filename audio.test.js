import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { audio, sound, pulse, footfall } from './src/sound.js'
import { createEars } from './src/ears.js'

// Capture scheduled sources, including the actual PCM and stereo routing,
// without a sound card or the optional library of recorded animal calls.
const starts = []
function param(value = 1) {
  return {
    value,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
  }
}
function node(props) {
  return {
    ...props,
    connect(next) {
      this.next = next
      return next
    },
  }
}
function source() {
  return node({
    playbackRate: param(),
    frequency: param(),
    start() {
      starts.push(this)
    },
    stop() {},
  })
}
const originalFetch = globalThis.fetch
globalThis.fetch = async () => ({ ok: true, arrayBuffer: () => null })
globalThis.AudioContext = class {
  currentTime = 0
  sampleRate = 24000
  destination = node()
  decodeAudioData() {
    return null
  }
  createBuffer(_, size, rate) {
    const samples = new Float32Array(size)
    return {
      duration: size / rate,
      getChannelData: () => samples,
      copyToChannel: (data) => samples.set(data),
    }
  }
  createBufferSource = source
  createOscillator = source
  createBiquadFilter = () => node({ frequency: param(), Q: param() })
  createStereoPanner = () => node({ pan: param(0) })
  createGain = () => node({ gain: param() })
  createDynamicsCompressor = () => node({ threshold: param(), ratio: param() })
}
after(() => {
  globalThis.fetch = originalFetch
  delete globalThis.AudioContext
})
const ac = audio()
function capture(fn) {
  starts.length = 0
  fn()
  return starts.slice()
}
function pan(src) {
  while (src && !src.pan) src = src.next
  return src?.pan.value
}
function game() {
  return {
    wolf: { x: 100, z: 100, yaw: 0, hp: 100, energy: 100 },
    actors: [],
    wolves: [],
    sharks: [],
    bottles: [],
    target: () => null,
    vx: 0,
    vz: 0,
  }
}
function listen(g) {
  const ears = createEars()
  ears.start()
  return (dt = 1 / 60) => capture(() => ears.world(g, dt))
}
const events = [
  'jump',
  'land',
  'trap',
  'bark',
  'boomerang',
  'throw',
  'robot',
  'rage',
  'abduct',
  'release',
  'biteCurse',
  'achievement',
  'trade',
  'guardian',
  'splash',
  'snap',
  'disarm',
]
const kinds = [
  'Caveman',
  'Rabid human',
  'Bigfoot',
  'Yeti',
  'Hound',
  'Kangaroo',
  'Alligator',
]

test('each action plays a bounded, varied one-shot with a clean attack and release', () => {
  for (const event of events) {
    const [first, second] = capture(() => {
      sound(event)
      ac.currentTime += 2
      sound(event)
    })
    assert.ok(first?.buffer && second?.buffer, event)
    const data = first.buffer.getChannelData(0)
    let peak = 0
    for (const x of data) peak = Math.max(peak, Math.abs(x))
    assert.ok(peak > 0.08 && peak < 1, event)
    assert.ok(Math.abs(data[0]) < 0.001 && Math.abs(data.at(-1)) < 0.001, event)
    assert.notDeepEqual(data, second.buffer.getChannelData(0), event)
  }
})

test('no footsteps during a jump or abduction, no surface ambience aboard', () => {
  const g = game()
  g.speed = 8
  footfall(g)
  for (const state of [
    { jumpHeight: 0.5 },
    { jumpHeight: 0, aboard: { time: 2 } },
  ]) {
    Object.assign(g, state)
    assert.equal(
      capture(() => {
        for (let i = 0; i < 12; i++) {
          g.wolf.x += 0.5
          footfall(g)
        }
      }).length,
      0,
    )
  }
  g.storm = 1
  g.heli = {}
  const play = () => capture(() => pulse(g, 1 / 60))
  assert.ok(play().length)
  assert.equal(play().length, 0)
  g.aboard.time = 5
  ac.currentTime += 3
  assert.ok(play().length)
  g.aboard = null
  assert.ok(play().length >= 2)
})

test('armed trap double tick follows the listener and quickens near the jaws', () => {
  const g = game()
  const trap = { x: 110, z: 100, armed: true }
  g.traps = [trap]
  const frame = listen(g)
  assert.ok(pan(frame()[0]) > 0.9)
  assert.equal(frame(0.35).length, 0)
  trap.x = 98
  assert.ok(pan(frame(0.45)[0]) < -0.9)
  trap.armed = false
  assert.equal(frame(3).length, 0)
})

test('nearby caves and pond shores are audible, distant landmarks and the ground aboard are silent', () => {
  const g = game()
  g.caves = [{ x: 93, z: 100 }]
  g.ponds = [{ x: 130, z: 100, radius: 26 }]
  const frame = listen(g)
  const sources = frame()
  assert.ok(sources.some((s) => pan(s) < -0.9))
  assert.ok(sources.some((s) => pan(s) > 0.9))
  assert.equal(frame(0.25).length, 0)
  g.aboard = { time: 1 }
  assert.equal(frame(6).length, 0)
  g.aboard = null
  g.wolf.z = 300
  assert.equal(frame(6).length, 0)
})

test('each living stranger has a positioned call and a single warning per attack', () => {
  for (const kind of kinds) {
    const g = game()
    const a = { kind, x: 108, z: 100, attack: 0 }
    g.strangers = [a]
    const frame = listen(g)
    assert.ok(pan(frame()[0]) > 0.9, kind)
    assert.equal(frame().length, 0)
    a.x = 92
    a.attack = 0.5
    assert.ok(pan(frame()[0]) < -0.9, kind)
    a.attack = 0.9
    assert.equal(frame().length, 0)
    a.dead = true
    assert.equal(frame(7).length, 0)
  }
})

test('warn before a running hound reaches bite range and only once through the attack', () => {
  const g = game()
  const a = {
    kind: 'Hound',
    x: 105,
    z: 100,
    speed: 8.5,
    yaw: -Math.PI / 2,
    attack: 0,
    cooldown: 0,
  }
  g.strangers = [a]
  const frame = listen(g)
  assert.equal(frame().filter((s) => s.type === 'square').length, 3)
  a.attack = 1
  a.x = 101
  assert.equal(frame().length, 0)
})

test('a gator snapping at wildlife does not ask the player to dodge', () => {
  const g = game()
  g.strangers = [
    { kind: 'Alligator', x: 107, z: 100, attack: 1, victim: { kind: 'Hare' } },
  ]
  const frame = listen(g)
  assert.equal(frame().filter((s) => s.type === 'square').length, 0)
})

test('a group bark or simultaneous awards cannot stack the same one-shot', () => {
  for (const name of ['bark', 'achievement']) {
    ac.currentTime += 1
    const group = capture(() => {
      sound(name)
      sound(name)
      sound(name)
    })
    assert.equal(group.length, 1)
  }
})
