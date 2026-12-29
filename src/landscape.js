import * as T from 'three'
import { height, seedRandom } from './sim.js'
import { cell, cellKey, climateAt, span, tileSeed } from './land.js'
import { winterLight } from './atmosphere.js'
const { sin, cos, PI } = Math
const palette = [0xffffff, 0x86a253, 0xdfad59, 0xe49364].map(
  (c) => new T.Color(c),
)
function floorMesh(tile, material, nearby) {
  const { i, j, seed } = tile
  const ground = new T.PlaneGeometry(span, span, span, span).rotateX(-PI / 2)
  const { position: p, normal, uv } = ground.attributes
  const colors = new Float32Array(p.count * 3),
    c = new T.Color(),
    n = new T.Vector3()
  for (let k = 0; k < p.count; k++) {
    const x = i * span + p.getX(k),
      z = j * span + p.getZ(k)
    p.setXYZ(k, x, height(x, z), z)
    n.set(
      height(x - 0.5, z) - height(x + 0.5, z),
      1,
      height(x, z - 0.5) - height(x, z + 0.5),
    ).normalize()
    normal.setXYZ(k, n.x, n.y, n.z)
    uv.setXY(k, x / 320 + 0.5, 0.5 - z / 320)
    const b = climateAt(seed, x, z),
      zone = Math.floor(b) % 4
    const f = T.MathUtils.smoothstep(b % 1, 0.27, 0.73)
    c.copy(palette[zone]).lerp(palette[(zone + 1) % 4], f)
    if (b > 0.27) {
      const noise =
        sin(x * 0.72 + sin(z * 0.25)) * cos(z * 0.39) +
        0.52 * sin(x * 2.3 + z * 1.32)
      const strength = zone === 0 ? f : zone === 3 ? 1 - f : 1
      c.multiplyScalar(
        1 + strength * (0.22 * noise + 0.21 * sin(x * 0.19 + z * 0.22)),
      )
    }
    c.toArray(colors, k * 3)
  }
  // Include obstacles on both sides of seams for continuous root shadows.
  for (const o of nearby) {
    const u = o.x - (i - 0.5) * span,
      v = o.z - (j - 0.5) * span
    if (u < -4 || u > span + 4 || v < -4 || v > span + 4) continue
    for (
      let x = Math.max(0, Math.floor(u - 3));
      x <= Math.min(span, u + 4);
      x++
    )
      for (
        let z = Math.max(0, Math.floor(v - 3));
        z <= Math.min(span, v + 4);
        z++
      ) {
        const shade =
          1 -
          0.72 *
            Math.exp(-((x - u) ** 2 + (z - v) ** 2) / (1.12 + o.r * o.r * 2))
        const k = (x + z * (span + 1)) * 3
        for (let ch = 0; ch < 3; ch++) colors[k + ch] *= shade
      }
  }
  ground.setAttribute('color', new T.BufferAttribute(colors, 3))
  const mesh = new T.Mesh(ground, material)
  mesh.receiveShadow = true
  return mesh
}

// A separate fixed ridge preserves the authored camera paths of the film.
export function filmTiles(objects) {
  const tiles = new Map()
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++)
      tiles.set(cellKey(i, j), { i, j, id: tileSeed(310, i, j), objects: [] })
  for (const o of objects)
    tiles.get(cellKey(cell(o.x), cell(o.z)))?.objects.push(o)
  return tiles
}
export function landscape(scene, objects, ground, trees, brush) {
  const fixed = filmTiles(objects),
    loaded = new Map()
  let previous
  return (g, camera) => {
    const tiles = g.tiles || fixed
    if (tiles !== previous) {
      for (const [tile, { floor, chunks }] of loaded)
        if (tiles.get(cellKey(tile.i, tile.j)) !== tile) {
          scene.remove(floor)
          floor.geometry.dispose()
          for (const m of chunks) {
            scene.remove(m)
            m.dispose()
          }
          loaded.delete(tile)
        }
      for (const tile of tiles.values())
        if (!loaded.has(tile)) {
          const floor = floorMesh(tile, ground, g.objects)
          scene.add(floor)
          const chunks = trees(tile)
          brush(tile, chunks)
          loaded.set(tile, { floor, chunks })
        }
      previous = tiles
    }
    for (const { chunks } of loaded.values())
      for (const mesh of chunks)
        mesh.visible =
          mesh.boundingSphere.center.distanceTo(camera.position) <
          mesh.userData.range
  }
}

// Paint branches and clusters of leaves once, then cross the transparent
// crowns around solid trunks. Sunlit tips contrast with the deep interior.
export function canopy() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 768
  const ctx = canvas.getContext('2d'),
    rand = seedRandom(92)
  ctx.translate(384, 710)
  ctx.scale(0.59, 0.86)
  ctx.translate(-384, -710)
  function branch(x, y, a, len, level) {
    const u = x + Math.sin(a) * len,
      v = y - Math.cos(Math.max(-1.37, Math.min(1.37, a))) * len
    ctx.strokeStyle = '#453328'
    ctx.lineWidth = 0.8 + level ** 2 * 0.49
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(u, v)
    ctx.stroke()
    if (level > 0) {
      for (let k = -1; k <= 1; k++)
        branch(
          u,
          v,
          a * 0.68 + k * (0.55 + rand() * 0.66),
          len * (0.52 + rand() * 0.28),
          level - 1,
        )
    } else {
      const shade = 36 + rand() * 32 - (13 * v) / 768
      for (let k = 0; k < 100; k++) {
        const r = rand() ** 0.64 * 49,
          t = rand() * 2 * PI
        const light = shade - 13 * sin(t) + rand() * 14
        ctx.fillStyle = 'hsl(55 24% ' + light + '%)'
        ctx.beginPath()
        ctx.ellipse(
          u + cos(t) * r,
          v + sin(t) * r * 0.69,
          3 + rand() * 6,
          2 + rand() * 4,
          t,
          0,
          PI * 2,
        )
        ctx.fill()
      }
    }
  }
  for (let i = -2; i <= 2; i++)
    branch(384, 710 - 44 * (2 - Math.abs(i)), i * 0.44, 174, 4)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return winterLight(
    new T.MeshLambertMaterial({
      map: tex,
      side: T.DoubleSide,
      alphaTest: 0.41,
      alphaToCoverage: true,
    }),
    true,
  )
}
