import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hunt, seedRandom } from './src/sim.js'
import { items, outfit, shop, wallet } from './src/trade.js'

function arena() {
  const g = new Hunt([], seedRandom(18))
  g.actors.length = 0
  return g
}
function step(g, frames, buttons = {}) {
  for (let i = 0; i < frames; i++) g.tick(1 / 60, { x: 0, z: 0, ...buttons })
}
test('each nearby fallen hunter yields exactly one bone, independent of marking and whiskey', () => {
  const g = arena()
  const h = g.spawn('Hunter', 0, -1.6, 0)
  h.flask = true
  g.connect(h)
  step(g, 4)
  assert.equal(g.account.bones, 0)
  g.connect(h)
  step(g, 65)
  assert.ok(g.fury && h.looted && g.account.bones === 1)
  step(g, 90)
  assert.equal(g.account.bones, 1)
  assert.equal(g.bottles.length, 0)
  step(g, 1)
  assert.ok(g.fury && h.looted)
  step(g, 120, { mark: true })
  assert.ok(h.marked)
  step(g, 1)
  assert.equal(g.account.bones, 1)
})
test('pack kills can be looted, but only within reach and unobstructed', () => {
  const g = arena()
  Object.assign(g.wolves[0], { member: true, slot: 0, x: 0, z: -3, joined: 0 })
  g.packCount = 1
  const h = g.spawn('Hunter', 0, -7, Math.PI)
  step(g, 215)
  assert.ok(h.dead)
  step(g, 1)
  assert.equal(g.account.bones, 0)
  g.wolf.z = h.z + 2
  g.objects.push({ x: 0, z: h.z + 1, r: 0.3, h: 5 })
  step(g, 2)
  assert.equal(g.account.bones, 0)
  g.objects.length = 0
  step(g, 2)
  assert.equal(g.account.bones, 1)
})
test('the shop requires an interaction and pauses the hunt until the player returns', () => {
  const g = arena()
  Object.assign(g.wolf, shop)
  step(g, 15)
  assert.ok(!g.shopping && g.atShop)
  step(g, 1, { shop: true })
  assert.ok(g.shopping)
  const when = g.survived
  step(g, 120, { z: 1 })
  assert.equal(g.survived, when)
  g.shopping = false
  step(g, 1)
  assert.ok(g.survived > when)
})
test('owned gear can be mixed, removed and restored across hunts with no repeat charges', () => {
  const a = wallet({ bones: 3 })
  assert.ok(!outfit(a, 'crown') && !outfit(a, 'unknown'))
  assert.ok(outfit(a, 'plaid') && outfit(a, 'beanie'))
  assert.equal(a.bones, 0)
  const saved = wallet(JSON.parse(JSON.stringify(a)))
  assert.deepEqual(saved, {
    bones: 0,
    owned: ['beanie', 'plaid'],
    hat: 'beanie',
    coat: 'plaid',
  })
  assert.ok(outfit(saved, 'plaid'))
  assert.deepEqual([saved.hat, saved.coat], ['beanie', null])
  assert.ok(outfit(saved, 'plaid'))
  assert.equal(saved.bones, 0)
  assert.equal(wallet({ hat: 'crown', bones: -1 }).hat, null)
  assert.equal(items.length, 6)
})

test('all six cosmetics follow the wolf skeleton and can be hidden without duplicating meshes', async () => {
  const { createWolf } = await import('./src/wolf.js')
  const { dress } = await import('./src/gear.js')
  const root = createWolf({ ground: () => 0 })
  try {
    const hats = items.filter((i) => i.slot === 'hat')
    const coats = items.filter((i) => i.slot === 'coat')
    for (const hat of hats)
      for (const coat of coats) {
        dress(root, { hat: hat.id, coat: coat.id })
        root.animate({ time: 1, speed: 8, bite: 0.4 }, 1 / 60)
        root.updateMatrixWorld(true)
        const clothes = root.userData.wardrobe
        assert.equal([...clothes.values()].filter((o) => o.visible).length, 2)
        assert.equal(clothes.get(hat.id).parent, root.bones.head)
        const jacket = clothes.get(coat.id)
        assert.ok(jacket.skeleton.bones.includes(root.bones.chest))
        const attr = jacket.geometry.attributes
        assert.ok(attr.position.array.every(Number.isFinite))
        for (let i = 0; i < attr.skinIndex.count; i++) {
          assert.ok(
            Math.abs(attr.skinWeight.getX(i) + attr.skinWeight.getY(i) - 1) <
              0.00001,
          )
          assert.ok(attr.skinIndex.getX(i) < jacket.skeleton.bones.length)
        }
      }
    dress(root, {})
    assert.equal(root.userData.wardrobe.size, 6)
    assert.ok([...root.userData.wardrobe.values()].every((o) => !o.visible))
  } finally {
    root.dispose()
  }
})

test('sprinting through two fresh drops collects both even before the tokens settle', () => {
  const g = arena()
  for (const x of [-0.35, 0.35]) {
    const h = g.spawn('Hunter', x, -2.5, 0)
    Object.assign(h, { dead: true, downAt: g.time, fall: 0 })
  }
  step(g, 32, { run: true, z: 1 })
  assert.equal(g.account.bones, 2)
  assert.ok(g.wolf.z < -3)
  step(g, 120)
  assert.equal(g.account.bones, 2)
})
