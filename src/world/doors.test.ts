import { expect, test } from 'bun:test'
import { ATMS, BUSINESSES, HOMES, SHOPS } from '../game/economy/places'
import { World } from './data'
import { Tiler } from './tile'

test('no wall, stall, or house stands in front of a counter, door, or cash machine', async () => {
  const raw = Bun.gunzipSync(await Bun.file('public/world/udaipur.bin').bytes())
  const w = new World(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
  )
  const tiler = new Tiler(w)
  const shut: string[] = []
  for (const s of [...SHOPS, ...HOMES, ...BUSINESSES, ...ATMS]) {
    const solid = tiler.near(...w.tileOf(s.x, s.z)).solid
    if (!solid) throw new Error('A near tile has no collision, so nothing was tested.')
    const { pos: p, index: q } = solid
    const y = tiler.ground.at(s.x + s.dz * 1.5, s.z - s.dx * 1.5) + 0.6
    // Three lines run from the counter to 3.2 m in front of it. No wall may cross one.
    const [dx, dz] = [s.dz * 2.9, -s.dx * 2.9]
    const crossed = [-1, 0, 1].filter(u => {
      const [ax, az] = [s.x + s.dx * u + s.dz * 0.3, s.z + s.dz * u - s.dx * 0.3]
      for (let k = 0; k < q.length; k += 3) {
        const v = [q[k] * 3, q[k + 1] * 3, q[k + 2] * 3]
        if (v.every(i => Math.hypot(p[i] - s.x, p[i + 2] - s.z) > 40)) continue
        const cut: [number, number][] = []
        for (const [a, b] of [
          [v[0], v[1]],
          [v[1], v[2]],
          [v[2], v[0]]
        ]) {
          const [h0, h1] = [p[a + 1] - y, p[b + 1] - y]
          if (h0 > 0 === h1 > 0) continue
          const f = h0 / (h0 - h1)
          cut.push([p[a] + (p[b] - p[a]) * f - ax, p[a + 2] + (p[b + 2] - p[a + 2]) * f - az])
        }
        if (cut.length < 2) continue
        const [ex, ez] = [cut[1][0] - cut[0][0], cut[1][1] - cut[0][1]]
        const det = dx * ez - dz * ex
        if (Math.abs(det) < 1e-9) continue
        const along = (cut[0][0] * ez - cut[0][1] * ex) / det
        const over = (cut[0][0] * dz - cut[0][1] * dx) / det
        if (along >= 0 && along <= 1 && over >= 0 && over <= 1) return true
      }
      return false
    })
    if (crossed.length) shut.push(`${s.id} at ${s.x}, ${s.z}`)
  }
  expect(shut).toEqual([])
}, 60000)
