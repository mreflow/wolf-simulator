import { regionAt, span } from './land.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { seedRandom, height } from './sim.js'
import { winterLight } from './atmosphere.js'

const { sin, cos, PI } = Math
// A dry-grass tuft including fine stems and seed heads. Shared by all patches.
function tussock(rand) {
  const pts = [],
    rgb = []
  const bases = [0x654c35, 0x93724b, 0x73512f],
    tips = [0xc1a06a, 0xffd799, 0xe0bf88]
  for (let i = 0; i < 52; i++) {
    const a = i * 2.4,
      w = 0.004 + rand() * 0.009,
      h = 0.21 + rand() ** 2 * 0.73
    const x = 0.25 * (rand() - 0.5),
      z = 0.25 * (rand() - 0.5),
      dx = cos(a) * h * 0.54,
      dz = sin(a) * h * 0.54
    const q = x + dx * 0.34,
      b = z + dz * 0.34
    pts.push(
      x - w,
      0,
      z + w,
      x + w,
      0,
      z - w,
      q,
      h * 0.63,
      b,
      q,
      h * 0.63,
      b,
      q + w * 1.4,
      h * 0.63,
      b - w,
      x + dx,
      h,
      z + dz,
    )
    const base = new T.Color(bases[i % 3]),
      tip = new T.Color(tips[i % 3])
    for (const c of [base, base, tip, tip, base, tip]) rgb.push(...c.toArray())
    if (i % 5 === 0) {
      pts.push(
        x + dx - w * 2,
        h * 0.96,
        z + dz,
        x + dx + w * 2,
        h,
        z + dz,
        x + dx * 1.1,
        h + 0.06,
        z + dz * 1.1,
      )
      for (let j = 0; j < 3; j++) rgb.push(...tip.toArray())
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.computeVertexNormals()
  return g
}
function fir(rand) {
  const layers = []
  for (let i = 0; i < 30; i++) {
    const g = new T.PlaneGeometry(1, 1, 3, 2),
      uv = g.attributes.uv,
      p = g.attributes.position
    const h = i / 30,
      w = 0.39 * (1 - h) + 0.112
    for (let j = 0; j < p.count; j++) {
      const u = uv.getX(j),
        v = uv.getY(j)
      p.setXYZ(
        j,
        w * u,
        h * 0.9 + 0.15 + (0.7 - v) * w * -0.65 + u * u * w * (0.75 * h - 0.32),
        (0.5 - v) * u * w * 0.62,
      )
      uv.setXY(j, (550 + 696 * u) / 1254, 1 - (182 + (1 - v) * 356) / 1254)
    }
    g.rotateY(i * 2.4 + 0.25 * sin(i * 7.3))
    layers.push(g)
  }
  return mergeGeometries(layers)
}
export function undergrowth(scene, maps, atlas) {
  const rand = seedRandom(402)
  const seedling = winterLight(
    new T.MeshLambertMaterial({
      map: atlas,
      side: T.DoubleSide,
      alphaTest: 0.37,
      alphaToCoverage: true,
    }),
    true,
  )
  const tuft = winterLight(
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    true,
  )
  const bed = winterLight(
    new T.MeshLambertMaterial({ map: maps.snow, color: 0xdce3ea }),
  )
  const saplingBark = winterLight(
    new T.MeshLambertMaterial({ color: 0x5e4a32 }),
  )
  const types = [
    [tussock(rand), tuft, 22],
    [fir(rand), seedling, 46],
    [new T.IcosahedronGeometry(1, 1), bed, 42],
    [
      new T.CylinderGeometry(0.005, 0.029, 1, 6).translate(0, 0.5, 0),
      saplingBark,
      46,
    ],
  ]
  return (tile, chunks) => {
    const rand = seedRandom(tile.id ^ 402),
      objects = tile.objects
    const batches = new Map(),
      obj = new T.Object3D()
    function add(type, x, z, w, h, d, sink, tint) {
      const key = type
      if (!batches.has(key)) batches.set(key, { type, items: [] })
      const zone = regionAt(tile.seed, x, z)
      if (zone && type === 2) return
      if (zone >= 2 && type !== 0) return
      if (zone === 1)
        tint = new T.Color(type === 0 ? 0x77ca48 : 0x7db765).multiplyScalar(
          tint * 1.5,
        )
      obj.position.set(x, height(x, z) - sink, z)
      obj.rotation.set(0, rand() * PI * 2, 0)
      obj.scale.set(w, h, d)
      obj.updateMatrix()
      batches.get(key).items.push([obj.matrix.clone(), tint])
    }
    function clump(x, z, size) {
      const wide = size * (0.82 + rand() * 0.36)
      add(1, x, z, wide, size, wide, 0.08, 0.62 + rand() * 0.47)
      add(3, x, z, wide * 0.68, size * 0.96, wide * 0.68, 0.08, 0.78)
      add(2, x, z, size * 0.4, size * 0.1, size * 0.41, 0.035, 0.63)
    }
    function dry(x, z, w) {
      add(0, x, z, w, w, w, 0.045, 0.7 + rand() * 0.54)
    }
    for (const o of objects) {
      const { x, z, r } = o
      if (!o.rock) {
        add(
          2,
          x,
          z,
          r * 2.3,
          0.17 + r * 0.5,
          r * 2.52,
          0.13,
          0.72 + rand() * 0.17,
        )
        if (rand() < 0.37)
          clump(x + 1.65 * cos(x), z + 1.65 * sin(x), 0.58 + rand() ** 2 * 2.14)
      }
      for (let i = 0; i < 6; i++) {
        const dir = rand() * PI * 2,
          offset = r + 0.36 + rand() * 2.4
        const sx = x + offset * cos(dir),
          sz = z + offset * sin(dir)
        if (i < 3) dry(sx, sz, 0.13 + rand() ** 2 * 0.65)
        if (i === 4) add(2, sx, sz, 0.36, 0.12, 0.26, 0.063, 0.92)
      }
    }
    for (let i = 0; i < 56; i++) {
      const x = (tile.i + rand() - 0.5) * span,
        z = (tile.j + rand() - 0.5) * span
      if (Math.abs(x) < 2 && z < 5 && z > -16) continue
      for (let j = 0; j < 3; j++)
        dry(x + rand() - 0.5, z + rand() - 0.5, 0.2 + rand() * 0.55)
    }
    if (!tile.i && !tile.j) {
      // Frame the first clearing, keeping an open line of sight to the stag.
      for (const args of [
        [5.8, -6.24, 2.48],
        [4.4, -6.2, 1.3],
        [6.4, -5.4, 1.68],
        [-5.7, -8.3, 1.8],
        [-3.81, -6, 0.92],
        [-4.2, -6.4, 1.55],
      ])
        clump(...args)
      for (const sign of [-1, 1])
        for (let i = 0; i < 24; i++) {
          const x = sign * (1.3 + rand() * 4.4)
          dry(x, -Math.abs(x) * (0.8 + rand() * 1.48), 0.13 + rand() * 0.54)
        }
    }
    for (const { type, items } of batches.values()) {
      const [geo, mat, range] = types[type]
      const mesh = new T.InstancedMesh(geo, mat, items.length)
      items.forEach(([m, t], i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, t.isColor ? t : new T.Color(t, t, t))
      })
      mesh.receiveShadow = true
      mesh.castShadow = type === 1
      mesh.computeBoundingSphere()
      mesh.userData.range = range + mesh.boundingSphere.radius
      scene.add(mesh)
      chunks.push(mesh)
    }
  }
}
