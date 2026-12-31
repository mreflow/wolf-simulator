import { milestones } from './expedition.js'
import { wallet, walletKey } from './trade.js'
import { openStore, display } from './store.js'
import './style.css'
import { modelsReady } from './prep.js'
import { createIntro, introSeen, skips } from './intro.js'
import { $, icon, hud, flurry, timer } from './interface.js'
import { Hunt, clamp } from './sim.js'
import { createWorld } from './world.js'
import { footfall, sound, volume, quiet, pulse } from './sound.js'
import { createBlind } from './blind.js'

const honors = new Set()
const journalKey = 'frostpine.honors'
try {
  for (const id of JSON.parse(localStorage.getItem(journalKey)) ?? [])
    honors.add(id)
} catch {}
function updateHonors(game) {
  for (const id of game.completed) honors.add(id)
  try {
    localStorage.setItem(journalKey, JSON.stringify([...honors]))
  } catch {}
}
function journal() {
  const entries = milestones.map(([id, title, target, score]) => {
    const status = game.completed.includes(id)
      ? 'Earned'
      : Math.min(score(game), target) + ' / ' + target
    return (
      '<div class="row"><span>' +
      (honors.has(id) ? '★ ' : '') +
      title +
      '</span><kbd>' +
      status +
      '</kbd></div>'
    )
  })
  return (
    '<details id="milestones"><summary>Achievements · ' +
    game.completed.length +
    ' / ' +
    milestones.length +
    '</summary><p>Progress resets each hunt. Stars mark all-time achievements.</p>' +
    entries.join('') +
    '</details>'
  )
}

let account = wallet()
try {
  account = wallet(JSON.parse(localStorage.getItem(walletKey)))
} catch {}
function saveGear() {
  try {
    localStorage.setItem(walletKey, JSON.stringify(account))
  } catch {}
}
function leaveShop() {
  game.shopping = false
  play(false)
}
const settings = {
  quality: 'high',
  volume: 60,
  sensitivity: 50,
  bob: true,
  assist: true,
  muted: false,
  third: false,
  zoom: 1,
}
try {
  Object.assign(settings, JSON.parse(localStorage.getItem('frostpine')))
} catch {}
let previousBest = 0,
  best = 0
try {
  best = Number(localStorage.getItem('frostpine.survival')) || 0
} catch {}
function remember() {
  if (!game || game.survived <= best) return
  best = game.survived
  try {
    localStorage.setItem('frostpine.survival', String(best))
  } catch {}
}
function view() {
  settings.third = !settings.third
  game.say(
    settings.third ? 'Third person  ·  Stand still to orbit' : 'First person',
  )
  save()
}
window.addEventListener('pagehide', remember)
const coarse = matchMedia('(pointer:coarse)').matches
let world,
  game,
  intro,
  afterIntro,
  state = 'title',
  previous = performance.now(),
  drag,
  stickX = 0,
  stickZ = 0
let keys = new Set()
const taps = new Set()
function save() {
  try {
    localStorage.setItem('frostpine', JSON.stringify(settings))
  } catch {}
  $('audio').innerHTML = icon(
    settings.muted || !settings.volume ? 'mute' : 'sound',
  )
  const level = settings.muted ? 0 : settings.volume / 100
  volume(
    state !== 'play' && state !== 'intro'
      ? 0
      : // Leave headroom for the positional sounds.
        level * (blind.on && state === 'play' ? 0.6 : 1),
  )
  blind.level(level)
}
const blind = createBlind({
  settings,
  state: () => state,
  game: () => game,
  best: () => previousBest,
  pause,
  changed() {
    if (blind.on) {
      drag = null
      keys.delete('Mouse')
      if (document.pointerLockElement) document.exitPointerLock()
    }
    save()
  },
})
$('audio').innerHTML = icon(
  settings.muted || !settings.volume ? 'mute' : 'sound',
)
$('audio').onclick = () => {
  settings.muted = !settings.muted
  save()
}
$('full').onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
}
$('full').hidden = !document.fullscreenEnabled
function screen(next, fresh) {
  state = next
  if (next !== 'play') quiet()
  const home = next === 'title',
    play = next === 'play'
  taps.clear()
  keys.clear()
  stickX = stickZ = 0
  drag = null
  document
    .querySelectorAll('#touch button')
    .forEach((b) => b.classList.remove('active'))
  $('stick').firstElementChild.style.transform = ''
  $('hud').hidden = !play
  $('backdrop').hidden = !!game || next === 'intro'
  $('intro').hidden = next !== 'intro'
  $('title').hidden = !home
  document.querySelector('footer').hidden = !home
  $('shop').hidden = next !== 'shop'
  $('overlay').hidden = home || play || next === 'shop' || next === 'intro'
  if (!play && document.pointerLockElement) document.exitPointerLock()
  blind.screen(next, fresh)
}
function lock() {
  if (
    !coarse &&
    !blind.on &&
    !document.pointerLockElement &&
    world.canvas.requestPointerLock
  ) {
    world.canvas.requestPointerLock()?.catch(() => {})
  }
}
// Build the ridge once, behind the title. Resolves false if it cannot be drawn.
async function load(button) {
  if (world) return true
  const label = button.innerHTML
  try {
    // Keep the title visible until textures, models and the first frame are ready.
    state = 'entering'
    blind.loading(!introSeen() || button === $('story'))
    button.classList.add('entering')
    button.innerHTML = icon('paw') + 'Entering forest'
    $('title').inert = true
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    )
    const ridge = createWorld($('forest'))
    await Promise.all([ridge.ready, modelsReady])
    world = ridge
    return true
  } catch (e) {
    unavailable(e)
    return false
  } finally {
    $('title').inert = false
    button.innerHTML = label
    button.classList.remove('entering')
  }
}
function unavailable(e) {
  console.error(e)
  game = null
  dialog(
    'error',
    'Forest unavailable',
    '<p>Check that graphics acceleration is enabled and all local assets are available.</p>',
    [['Reload', () => location.reload()]],
  )
}
// The story runs on its own stage. No hunt exists until it ends or is skipped.
async function tell(next, button) {
  if (state !== 'title' || !(await load(button))) return
  try {
    intro ||= createIntro(world, blind.caption, settings)
    afterIntro = next
    game = null
    screen('intro')
    save()
    intro.start()
    previous = performance.now()
  } catch (e) {
    unavailable(e)
  }
}
function endIntro() {
  if (state !== 'intro') return
  intro.stop()
  afterIntro()
}
async function play(fresh) {
  if (state === 'entering' || !(await load($('start')))) return
  try {
    if (fresh) {
      account.bones = 0
      saveGear()
      game = new Hunt(null, Math.random, account)
      world.render(game, 0, settings)
    }
  } catch (e) {
    unavailable(e)
    return
  }
  if (fresh) previousBest = best
  screen('play', fresh)
  save()
  lock()
  previous = performance.now()
}
function home() {
  remember()
  game = null
  screen('title')
}
function dialog(mode, title, body, buttons) {
  screen(mode)
  $('panel').innerHTML =
    '<small>Frostpine Ridge</small><h2 id="headline">' + title + '</h2>' + body
  buttons.forEach(([label, fn], i) => {
    const b = document.createElement('button')
    b.textContent = label
    b.onclick = fn
    if (!i) b.className = 'primary'
    $('panel').append(b)
  })
  $('panel').querySelector('button').focus({ preventScroll: true })
  $('panel').scrollTop = 0
}
const back = () => (game ? pause() : home())
function guide() {
  const controls = coarse
    ? [
        ['Move / look', 'Stick / drag'],
        ['Sprint / stalk', 'Bolt / eye'],
        ['Scent / bite or throw', 'Wind / paw'],
        ['Jump / trade or disarm', 'Jump / Use'],
        ['Mark anywhere', 'Hold drop'],
        ['Wolf vision / camera', 'Heat / View'],
        ['Dig / howl', 'Hold Dig / Howl'],
        ['Eat at camp', 'Grill'],
        ['Grow pack', 'Mate'],
        ['Enter wolf shop', 'Shop'],
      ]
    : [
        ['Move / look', 'W A S D / Mouse'],
        ['Sprint / stalk', 'Shift / C'],
        ['Scent vision', 'Hold Q'],
        ['Attack / feed / shoot', 'Click or Z'],
        ['Jump', 'Space'],
        ['Trade / disarm', 'E / Hold E'],
        ['Mark anywhere', 'Hold M'],
        ['Switch view / orbit', 'V / look while still'],
        ['Zoom in third person', 'Scroll'],
        ['Wolf vision', 'Hold F'],
        ['Howl / dig', 'H / hold B'],
        ['Eat at camp', 'E'],
        ['Mate / enter shop', 'G / R'],
        ['Look without mouse', 'Arrows'],
        ['Pause', 'Esc or P'],
      ]
  dialog(
    'guide',
    'How to play',
    '<p>Beat your survival time. Stalk into the wind, then sprint and hold bite. Keep holding for three seconds to feed and heal. Ambush a bear from behind while stalking or face its claws.</p><p>The minimap grows with your territory. Hold scent vision for a map that grows as you explore. Each hunt generates a new wilderness beyond the glade. Purple diamonds mark lone wolves. Approach in wolf form and mate to start a family. Pups mark territory. The whole pack hunts, defends you and shares kills. Large packs need more prey. Pause to check each wolf’s food before anyone starves. Gold leads to prey, red warns of danger and blue shows your territory. Mark ground or a fallen hunter to expand it. Your land slows hunger and restores stamina faster. Howl for 14 seconds of faster running. Thermal vision slows time.</p><p>Walk over a fallen hunter to collect a bone, including on pack kills. Find the wolf shop northeast of the clearing (S on your map) to try on and buy hats and outfits. Each item grants a bonus in wolf form. Keep your gear between hunts and spend your bones before the round ends. Eat at the grill northwest of the clearing. Bleeding draws snow sharks. A fresh hunter takedown distracts them for 12 seconds. Eat to heal before they return. One in four hunters carries whiskey. Walk over a bottle for 15 seconds of invincibility and double damage. A second bottle within 45 seconds doubles your vision around hunters’ legs. Stars rise at 1, 4, 8, 14 and 21 points. After the first star, pack kills count half. Hide to lower your pursuit level. Three stars bring automatic rifles. Five bring helicopters and snowmobiles.</p><p>Dig while still to hide and warm up. Move to emerge. The first night’s UFO always takes you aboard, even under cover. Trees block later UFOs and helicopters. A full moon turns you human until dawn. Hunters leave you alone in human form but can still target the pack. A rabid bite changes you for 45 seconds. As a human, walk over a fallen hunter for five rifle rounds. Attack to shoot, then throw stones when empty. Eat a glowing mushroom with Use for 24 seconds of double damage, full stamina and faster movement.</p><p>Abducted? Break loose, dodge the red beams and attack all four aliens to teleport home. You return as a hybrid of your current form for 75 seconds. Mate as an alien wolf to raise hybrid pups.</p><p>Dodge dives and swarms when a warning ring forms. Keep pups close to fend off honey badgers before they steal a meal or kill a cub. In the Outback, a kangaroo can draw hunters away from you with its own wanted stars.</p><p>Watch the blue ponds. Alligators strike after a short warning. Jump to avoid jaws, traps and returning boomerangs. Pink triangles mark hostile creatures. Enter a cave (C) past its guard to collect a green robot core (R). The Yeti and Bigfoot ($) sell defenses for one hunt.</p><p>Every six pups become one guardian with a double bite and a defense bonus. Protecting threatened pups triggers a burst of strength. Longer hunts and stronger families raise pressure. Veteran hunters resist repeated pack bites. Two stars bring dogs, three bring traps. Scent reveals traps as crosses. Hold use for a second to disarm one from a safe distance.</p>' +
      controls
        .map(([a, b]) => '<div class="row">' + a + '<kbd>' + b + '</kbd></div>')
        .join(''),
    [['Back', back]],
  )
}
function options() {
  dialog(
    'settings',
    'Settings',
    '<label>Graphics<select id="quality"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High · Adaptive</option><option value="ultra">Ultra</option></select></label>' +
      '<label>Sound volume<input id="volume" type="range" value="' +
      settings.volume +
      '"></label><label>Look sensitivity<input type="range" min="5" id="sensitivity" value="' +
      settings.sensitivity +
      '"></label><label>Head movement<input id="bob" type="checkbox" ' +
      (settings.bob ? 'checked' : '') +
      '></label><label>Chase assist<input id="assist" type="checkbox" ' +
      (settings.assist ? 'checked' : '') +
      '></label><label>Third person<input id="third" type="checkbox" ' +
      (settings.third ? 'checked' : '') +
      '></label>',
    [['Done', back]],
  )
  $('quality').value = settings.quality
  $('quality').onchange = () => {
    settings.quality = $('quality').value
    save()
  }
  for (const k of ['volume', 'sensitivity', 'bob', 'assist', 'third'])
    $(k).oninput = (e) => {
      settings[k] =
        e.target.type === 'checkbox' ? e.target.checked : +e.target.value
      if (k === 'volume') settings.muted = false
      save()
    }
}
function results() {
  return (
    '<p>' +
    (previousBest && Math.floor(game.survived) > Math.floor(previousBest)
      ? 'New personal best<br>'
      : '') +
    'Survived ' +
    timer(game.survived) +
    ' · Best ' +
    timer(Math.max(best, game.survived)) +
    '<br>Meals ' +
    game.count +
    ' · Hunters down ' +
    game.takedowns +
    ' · Marked ' +
    game.marks +
    '<br>Territory ' +
    game.territory.toFixed(2) +
    ' ha · Pack meals ' +
    game.packMeals +
    ' · Lost ' +
    game.lost +
    '</p>'
  )
}
function pause() {
  remember()
  const family = game.wolves.filter((a) => a.member)
  const roster = family.length
    ? '<div id="roster"><small>Pack food</small>' +
      family
        .map(
          (a) =>
            '<div><span>' +
            a.name +
            '</span><meter min="0" max="100" low="25" high="60" optimum="100" value="' +
            a.food +
            '"></meter><span>' +
            (a.food <= 0 ? 'Starving' : Math.ceil(a.food) + '%') +
            '</span></div>',
        )
        .join('') +
      '</div>'
    : ''
  dialog('pause', 'Paused', results() + journal() + roster, [
    ['Resume', () => play(false)],
    ['How to play', guide],
    ['Settings', options],
    ['Main menu', home],
  ])
}
function end() {
  remember()
  dialog('end', game.end, results() + journal(), [
    ['Hunt again', () => play(true)],
    ['Main menu', home],
  ])
}
$('guide').onclick = guide
$('settings').onclick = options
$('start').onclick = () =>
  introSeen() ? play(true) : tell(() => play(true), $('start'))
$('story').onclick = () => tell(home, $('story'))
$('intro-skip').onclick = endIntro
$('pause').onclick = pause
document.addEventListener('pointerlockchange', () => {
  if (blind.on) {
    if (document.pointerLockElement) document.exitPointerLock()
    return
  }
  if (!document.pointerLockElement && state === 'play') pause()
})
window.addEventListener('blur', () => {
  if (state === 'play') pause()
})
window.addEventListener('keydown', (e) => {
  if (!e.metaKey && blind.key(e)) return e.preventDefault()
  if (e.metaKey || e.key === 'Meta') {
    taps.clear()
    keys.clear()
    return
  }
  if (state === 'intro') {
    // Swallow held keys too, so the press that opened the story cannot skip it.
    if (e.ctrlKey || !skips(e.code)) return
    e.preventDefault()
    if (!e.repeat) endIntro()
    return
  }
  if (e.repeat || e.ctrlKey) return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state === 'play') pause()
    else if (state === 'pause') play(false)
    else if (state === 'shop') leaveShop()
    else if (state === 'settings' || state === 'guide') back()
    return
  }
  if (
    state !== 'play' ||
    ![
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyW',
      'KeyC',
      'KeyQ',
      'KeyM',
      'KeyF',
      'KeyV',
      'KeyB',
      'KeyH',
      'KeyE',
      'KeyG',
      'KeyR',
      'ArrowLeft',
      'ArrowRight',
      'ArrowDown',
      'ArrowUp',
      'Space',
      'KeyZ',
      'Enter',
      'ShiftLeft',
      'ShiftRight',
    ].includes(e.code)
  )
    return
  e.preventDefault()
  keys.add(e.code)
  taps.add(e.code)
  if (e.code === 'KeyV') view()
  if (e.code === 'KeyZ') game.attack()
  if (e.code === 'KeyQ') sound('scent')
})
window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
  blind.release(e)
})
function look(dx, dy) {
  if (game.courtship || (game.aboard && game.aboard.phase !== 'fight')) return
  const f = settings.sensitivity * 0.000042
  game.wolf.yaw += dx * f
  game.wolf.pitch = clamp(game.wolf.pitch - dy * f, -1.23, 1.28)
}
$('forest').addEventListener(
  'wheel',
  (e) => {
    if (state !== 'play' || !settings.third || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    settings.zoom = clamp(
      settings.zoom + e.deltaY * (e.deltaMode ? 0.038 : 0.001),
      0.64,
      1.55,
    )
  },
  { passive: false },
)
window.addEventListener(
  'pointerdown',
  (e) => {
    if (state === 'play' && game.aboard?.phase === 'scan') {
      e.stopPropagation()
      taps.add('Enter')
    }
  },
  true,
)
$('forest').onpointerdown = (e) => {
  if (state !== 'play' || blind.on) return
  if (e.pointerType === 'mouse') {
    if (!document.pointerLockElement && world.canvas.requestPointerLock) lock()
    else if (e.button === 0) {
      keys.add('Mouse')
      if (game.aboard) taps.add('Mouse')
      game.attack()
    }
  }
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
}
window.addEventListener('mousemove', (e) => {
  // A brushed trackpad must not turn a player who steers by ear.
  if (state === 'play' && document.pointerLockElement && !blind.on)
    look(e.movementX, e.movementY)
})
window.addEventListener('pointermove', (e) => {
  if (
    !blind.on &&
    drag?.id === e.pointerId &&
    state === 'play' &&
    !document.pointerLockElement
  ) {
    look((e.clientX - drag.x) * 2, (e.clientY - drag.y) * 2)
    drag.x = e.clientX
    drag.y = e.clientY
  }
})
window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse') keys.delete('Mouse')
  if (drag?.id === e.pointerId) drag = null
})
const stick = $('stick')
stick.onpointerdown = (e) => {
  stick.setPointerCapture(e.pointerId)
  stick.onpointermove(e)
}
stick.onpointermove = (e) => {
  if (!stick.hasPointerCapture(e.pointerId)) return
  const b = stick.getBoundingClientRect(),
    x = e.clientX - b.x - 54,
    y = e.clientY - b.y - 54,
    r = Math.max(36, Math.hypot(x, y))
  stickX = x / r
  stickZ = -y / r
  stick.firstElementChild.style.transform =
    'translate(' + 36 * stickX + 'px,' + -36 * stickZ + 'px)'
}
stick.onlostpointercapture = () => {
  stickX = stickZ = 0
  stick.firstElementChild.style.transform = ''
}
document.querySelectorAll('#touch button').forEach(
  (b) =>
    (b.onpointerdown = (e) => {
      const code = b.dataset.code
      if (code === 'KeyV') return view()
      if (
        [
          'Space',
          'KeyZ',
          'KeyM',
          'KeyB',
          'KeyH',
          'KeyE',
          'KeyG',
          'KeyR',
        ].includes(code)
      ) {
        b.setPointerCapture(e.pointerId)
        keys.add(code)
        taps.add(code)
        b.onlostpointercapture = () => keys.delete(code)
        if (code === 'KeyZ') game.attack()
        return
      }
      if (keys.has(code)) keys.delete(code)
      else keys.add(code)
      b.classList.toggle('active', keys.has(code))
      if (code === 'KeyQ') sound('scent')
    }),
)
const key = (k) => +(keys.has(k) || taps.has(k))
function frame(now) {
  const dt = clamp((now - previous) / 1000, 0, 0.08)
  previous = now
  flurry(dt, state === 'play' || state === 'intro')
  // Never start the hunt in a window the player has clicked away from.
  if (
    state === 'intro' &&
    intro.tick(dt, afterIntro !== home && !document.hasFocus())
  )
    endIntro()
  if (state === 'shop') world.fitting(display, dt)
  if (state === 'play') {
    $('unlock').hidden =
      coarse ||
      blind.on ||
      !!document.pointerLockElement ||
      !world.canvas.requestPointerLock
    const input = {
      assist: settings.assist,
      mark: key('KeyM'),
      dig: key('KeyB'),
      howl: key('KeyH'),
      vision: key('KeyF'),
      use: key('KeyE'),
      bond: key('KeyG'),
      shop: key('KeyR'),
      jump: key('Space'),
      skip: taps.has('Enter'),
      feed: key('KeyZ') || key('Mouse'),
      x: stickX + key('KeyD') - key('KeyA'),
      z: stickZ + key('KeyW') - key('KeyS'),
      run: key('ShiftLeft') || key('ShiftRight'),
      stalk: key('KeyC'),
      scent: key('KeyQ'),
    }
    look(
      (key('ArrowRight') - key('ArrowLeft')) * dt * 980,
      (key('ArrowDown') - key('ArrowUp')) * dt * 620,
    )
    blind.steer(dt, key('ArrowRight') || key('ArrowLeft'))
    for (let elapsed = 0; elapsed < dt; elapsed += 1 / 60)
      game.tick(Math.min(1 / 60, dt - elapsed), input)
    if (dt > 0) taps.clear()
    footfall(game)
    pulse(game, dt * (game.vision ? 0.35 : 1))
    if (game.events.includes('bone') || game.events.includes('trade'))
      saveGear()
    if (game.events.includes('achievement')) updateHonors(game)
    $('interact').hidden = !(game.dealer || game.nearTrap || game.nearMushroom)
    game.events.splice(0).forEach(sound)
    world.render(game, dt, settings)
    hud(game, world, coarse, previousBest)
    blind.frame(dt, game.messages.splice(0))
    if (game.end) end()
    else if (game.shopping) {
      screen('shop')
      openStore(account, saveGear, leaveShop)
    }
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
