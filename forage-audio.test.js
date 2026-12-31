import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { audio, pulse, quiet, sound, volume } from './src/sound.js'

// Use an audio clock independent of game time to exercise pause and thermal.
const notes = [],
  noises = []
function param(value = 1) {
  return {
    value,
    setValueAtTime(v) {
      this.initial = v
    },
    setTargetAtTime(v) {
      this.target = v
    },
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  }
}
function node(props) {
  return {
    ...props,
    connect(next) {
      this.output = next
      return next
    },
  }
}
function source(list) {
  return node({
    frequency: param(),
    playbackRate: param(),
    start(at) {
      this.at = at
      list.push(this)
    },
    stop(at) {
      this.until = at
    },
  })
}
globalThis.AudioContext = class {
  currentTime = 0
  sampleRate = 24000
  destination = node()
  resume() {}
  createBuffer(_, size, rate) {
    return {
      duration: size / rate,
      getChannelData: () => new Float32Array(size),
    }
  }
  createBufferSource = () => source(noises)
  createOscillator = () => source(notes)
  createGain = () => node({ gain: param() })
  createStereoPanner = () => node({ pan: param(0) })
  createBiquadFilter = () => node({ frequency: param(), Q: param() })
}
after(() => {
  delete globalThis.AudioContext
})
const ac = audio()
const game = { wolf: { hp: 100, energy: 100 }, trip: 24 }
const play = () => pulse(game, 1 / 60)

test('rifle has a sharp attack, low report, distant reflection and a separate pickup click', () => {
  volume(1)
  sound('rifle')
  assert.ok(noises.length >= 3)
  assert.ok(noises.some((s) => s.at === 0))
  assert.ok(noises.some((s) => s.at > 0.1))
  const count = noises.length
  sound('reload')
  assert.ok(noises.length > count)
})

test('trip music follows simulation time and stops on mute, pause, death and expiry', () => {
  volume(1)
  play()
  assert.ok(notes.length >= 2)
  const first = notes.length
  play()
  assert.equal(notes.length, first)
  const end = () =>
    assert.ok(notes.every((n) => n.until <= ac.currentTime + 0.06))
  quiet()
  end()
  ac.currentTime = 42
  volume(1)
  game.trip = 14
  play()
  assert.ok(notes.length > first)
  assert.ok(notes.slice(first).every((n) => n.at >= 42 && n.at < 42.25))
  volume(0)
  end()
  const muted = notes.length
  game.trip = 10
  play()
  assert.equal(notes.length, muted)
  volume(1)
  play()
  assert.ok(notes.length > muted)
  game.end = 'Taken down'
  play()
  end()
  game.end = null
  game.trip = 2
  play()
  game.trip = 0
  play()
  end()
})

test('a full trip evolves in stereo with bounded scheduling, including thermal vision', () => {
  const section = (vision) => {
    const g = { ...game, trip: 24, vision }
    const first = notes.length
    const dt = vision ? 0.35 / 60 : 1 / 60
    for (let tick = 0; tick * dt < 24; tick++) {
      ac.currentTime += 1 / 60
      g.trip = 24 - tick * dt
      pulse(g, dt)
    }
    const score = notes.slice(first)
    assert.ok(score.length > 150 && score.length < 350)
    assert.ok(score.some((n) => n.output.output.pan.value > 0.55))
    assert.ok(score.some((n) => n.output.output.pan.value < -0.55))
    assert.ok(new Set(score.map((n) => n.frequency.initial)).size > 25)
    assert.ok(score.every((n) => n.until - n.at > 0 && n.until - n.at < 1.5))
    return score.map((n) => n.frequency.initial)
  }
  volume(1)
  assert.deepEqual(section(false), section(true))
  quiet()
})
