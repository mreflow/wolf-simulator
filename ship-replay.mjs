import assert from 'node:assert/strict'
export function finishShip(g) {
  for (let i = 0; i < 3600 && g.aboard; i++) {
    const s = g.aboard
    const d = (a) => Math.hypot(s.x - a.x, s.z - a.z)
    const a = s.aliens.filter((a) => !a.dead).sort((a, b) => d(a) - d(b))[0]
    if (a) g.wolf.yaw = Math.atan2(a.x - s.x, s.z - a.z)
    g.tick(1 / 60, { x: 0, z: a && d(a) > 1.1 ? 1 : 0, feed: true, run: true })
  }
  assert.equal(g.aboard, null)
}
