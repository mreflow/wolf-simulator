import { regionAt } from './land.js'
import { shop } from './trade.js'
import { camp } from './survival.js'
import { height } from './sim.js'
const { PI, sin, cos, hypot } = Math
export const mapRange = (g) =>
  g.scent ? g.extent || 145 : 36 + Math.sqrt(g.territory) * 18
const colors = [
  ['#24383d', '#43555c'],
  ['#234231', '#42654b'],
  ['#594327', '#7f6035'],
  ['#613426', '#8f5743'],
]
const maps = new Map()
function atlas(g, base, r) {
  const cache = maps.get(!!g.scent)
  const size = g.scent ? r : Math.max(96, Math.ceil((r + 36) / 32) * 32)
  const x = Math.round(base.x / 32) * 32,
    z = Math.round(base.z / 32) * 32
  if (
    cache &&
    cache.seed === g.seed &&
    cache.x === x &&
    cache.z === z &&
    cache.size === size
  )
    return cache
  const image = document.createElement('canvas')
  const n = (image.width = image.height = 320)
  const c = image.getContext('2d')
  const pixels = c.createImageData(n, n)
  const shades = colors.map((row) => row.map((s) => parseInt(s.slice(1), 16)))
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const u = x + size * ((2 * i) / n - 1),
        v = z + size * ((2 * j) / n - 1)
      const h = height(u, v),
        zone = regionAt(g.seed, u, v)
      const contour = Math.abs(h * 2 - Math.round(h * 2)) < 0.065
      const color = shades[zone][+contour],
        k = (j * n + i) * 4
      pixels.data[k] = color >> 16
      pixels.data[k + 1] = (color >> 8) & 255
      pixels.data[k + 2] = color & 255
      pixels.data[k + 3] = 255
    }
  c.putImageData(pixels, 0, 0)
  const result = { image, x, z, size, seed: g.seed }
  maps.set(!!g.scent, result)
  return result
}
export function radar(canvas, g) {
  const ctx = canvas.getContext('2d'),
    w = g.wolf,
    wide = g.scent,
    base = wide ? { x: 0, z: 0 } : w
  const yaw = wide ? 0 : w.yaw,
    r = mapRange(g),
    scale = 170 / r
  ctx.resetTransform()
  ctx.clearRect(0, 0, 360, 360)
  ctx.save()
  ctx.translate(180, 180)
  function circle(x, y, size) {
    ctx.moveTo(x + size, y)
    ctx.arc(x, y, size, 0, 2 * PI)
  }
  ctx.beginPath()
  circle(0, 0, 172)
  ctx.fillStyle = '#07161cef'
  ctx.fill()
  ctx.strokeStyle = '#041419'
  ctx.lineWidth = 10
  ctx.stroke()
  ctx.clip()
  ctx.save()
  ctx.rotate(-yaw)
  ctx.scale(scale, scale)
  ctx.translate(-base.x, -base.z)
  const a = atlas(g, base, r)
  ctx.drawImage(a.image, a.x - a.size, a.z - a.size, 2 * a.size, 2 * a.size)
  if (!wide) {
    ctx.fillStyle = '#07192196'
    ctx.beginPath()
    for (const o of g.objects)
      if (Math.abs(o.x - w.x) < r && Math.abs(o.z - w.z) < r)
        circle(o.x, o.z, o.rock ? o.r : 1.1)
    ctx.fill()
  }
  ctx.beginPath()
  for (const a of g.claims) circle(a.x, a.z, a.r)
  ctx.strokeStyle = '#7fe4ffcc'
  ctx.lineWidth = 2.7 / scale
  ctx.stroke()
  ctx.fillStyle = '#319cec6b'
  ctx.fill()
  ctx.restore()
  function blip(p, color, size = 6, shape = 'dot', outline = '#071218') {
    const x = (p.x - base.x) * scale,
      z = (p.z - base.z) * scale
    if (hypot(x, z) > 169) return
    // Keep distant actors legible without hiding the player's heading.
    if (wide && (shape === 'dot' || shape === 'diamond'))
      size *= Math.max(0.48, Math.min(1, 200 / r))
    ctx.save()
    ctx.translate(x * cos(yaw) + z * sin(yaw), z * cos(yaw) - x * sin(yaw))
    ctx.fillStyle = color
    ctx.strokeStyle = outline
    ctx.lineWidth = 2.4
    ctx.beginPath()
    if (shape === 'dot') circle(0, 0, size)
    else if (shape === 'player') {
      ctx.rotate(w.yaw - yaw)
      ctx.moveTo(0, -17)
      ctx.lineTo(-12, 12)
      ctx.lineTo(0, 7)
      ctx.lineTo(12, 12)
      ctx.closePath()
    } else if (shape === 'diamond') {
      ctx.rotate(0.785)
      ctx.rect(-size, -size, size * 2, size * 2)
    } else {
      circle(0, 0, size)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = outline
      ctx.font = 'bold ' + Math.round(size * 1.35) + 'px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(shape, 0, 1)
      ctx.restore()
      return
    }
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
  for (const a of g.actors) {
    if (a.hunter && a.dead && !a.looted && !a.eaten)
      blip(a, '#fff4cf', 6, 'diamond')
    if (a.dead && !a.hunter && !a.eaten && !a.playerFed)
      blip(a, '#ffcd7a', 9, 'F')
    if (a.eaten || a.dead) continue
    if (a.hunter || a.bear) blip(a, '#ff755c', wide ? 5 : 7, 'diamond')
    else if (wide || g.vision) blip(a, '#ffcf8d', 4)
  }
  for (const a of g.wolves)
    blip(
      a,
      a.member ? '#70ffc0' : '#e0c3ff',
      a.member ? 5 : 7,
      a.member ? 'dot' : 'diamond',
    )
  for (const a of g.bottles) blip(a, '#ef9b41', 10, 'W')
  for (const s of g.sharks)
    blip(s, g.bait ? '#89c8ed' : '#fc5142', 11, g.bait ? '≈' : '!')
  if (g.heli) blip(g.heli, '#ff755c', 13, 'H')
  if (g.ufo) blip(g.ufo, '#80f7ff', 11, 'U')
  if (g.hole) blip(g.hole, '#071820', 6, 'dot', '#fff')
  if (wide && r > 145) {
    // Keep the glade labels side by side as their coordinates converge.
    const gap = 17 / scale
    blip({ x: -gap, z: -gap }, '#ffcf86', 13, 'G')
    blip({ x: gap, z: -gap }, '#9df8ff', 13, 'S')
  } else {
    blip(camp, '#ffcf86', 14, 'G')
    blip(shop, '#9df8ff', 14, 'S')
  }
  ctx.restore()
  ctx.beginPath()
  circle(180, 180, 171)
  ctx.strokeStyle = '#dfecdda8'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.font = 'bold 22px sans-serif'
  ctx.textAlign = 'center'
  const x = 180 - 154 * sin(yaw),
    y = 187 - 154 * cos(yaw)
  ctx.strokeStyle = '#0d1c25'
  ctx.lineWidth = 6
  ctx.strokeText('N', x, y)
  ctx.fillStyle = '#fff'
  ctx.fillText('N', x, y)
  ctx.save()
  ctx.translate(180, 180)
  blip(w, '#ffffff', 11, 'player')
  ctx.restore()
}
