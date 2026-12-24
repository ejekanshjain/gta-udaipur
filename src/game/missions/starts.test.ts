import { expect, test } from 'bun:test'
import { World } from '../../world/data'
import { buildLandmarks } from '../../world/landmarks'
import { Tiler } from '../../world/tile'
import { LIST } from '../activities/list'
import { STRANGERS } from '../activities/tales'
import { STORY } from './story'

/** Whether walls in a landmark's collision mesh cross a level line from x, z in one direction, within 11 m. */
function wall(
  pos: ArrayLike<number>,
  tri: ArrayLike<number>,
  x: number,
  y: number,
  z: number,
  a: number
) {
  const [dx, dz] = [Math.sin(a), Math.cos(a)]
  for (let i = 0; i < tri.length; i += 3) {
    // Where the triangle cuts the level plane at y, it leaves a segment on the ground.
    const cut: [number, number][] = []
    for (const [p, q] of [
      [0, 1],
      [1, 2],
      [2, 0]
    ]) {
      const [u, v] = [tri[i + p] * 3, tri[i + q] * 3]
      const [h0, h1] = [pos[u + 1] - y, pos[v + 1] - y]
      if (h0 > 0 === h1 > 0) continue
      const t = h0 / (h0 - h1)
      cut.push([pos[u] + (pos[v] - pos[u]) * t - x, pos[u + 2] + (pos[v + 2] - pos[u + 2]) * t - z])
    }
    if (cut.length < 2) continue
    const [[ax, az], [bx, bz]] = cut
    const [ex, ez] = [bx - ax, bz - az]
    const det = dx * ez - dz * ex
    if (Math.abs(det) < 1e-9) continue
    const s = (ax * ez - az * ex) / det
    const w = (ax * dz - az * dx) / det
    if (s > 0 && s < 11 && w >= 0 && w <= 1) return true
  }
  return false
}

/** Whether anything in a landmark's collision mesh covers a point from above. */
function roof(pos: ArrayLike<number>, tri: ArrayLike<number>, x: number, y: number, z: number) {
  for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [tri[i] * 3, tri[i + 1] * 3, tri[i + 2] * 3]
    const [bx, bz] = [pos[b] - pos[a], pos[b + 2] - pos[a + 2]]
    const [cx, cz] = [pos[c] - pos[a], pos[c + 2] - pos[a + 2]]
    const [px, pz] = [x - pos[a], z - pos[a + 2]]
    const det = bx * cz - bz * cx
    if (Math.abs(det) < 1e-9) continue
    const u = (px * cz - pz * cx) / det
    const v = (bx * pz - bz * px) / det
    if (u < 0 || v < 0 || u + v > 1) continue
    if (pos[a + 1] + (pos[b + 1] - pos[a + 1]) * u + (pos[c + 1] - pos[a + 1]) * v > y) return true
  }
  return false
}

/** These stand under the open arches of a gate, and you can walk out. */
const GATES = new Set(['job-tour'])

test('no landmark was built on top of a mission, an activity, or a stranger', async () => {
  const raw = Bun.gunzipSync(await Bun.file('public/world/udaipur.bin').bytes())
  const w = new World(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
  )
  const tiler = new Tiler(w)
  const all = buildLandmarks(tiler)
  const inside: string[] = []
  // Only the triangles close to a place matter, and there are half a million of them.
  const near = (x: number, z: number) =>
    all.flatMap(({ solid: { pos, index } }) => {
      const tri: number[] = []
      for (let i = 0; i < index.length; i += 3)
        if (Math.abs(pos[index[i] * 3] - x) < 40 && Math.abs(pos[index[i] * 3 + 2] - z) < 40)
          tri.push(index[i], index[i + 1], index[i + 2])
      return tri.length ? [{ pos, tri }] : []
    })
  const places = [...STORY, ...LIST.filter(a => !a.auto && a.y === undefined), ...STRANGERS]
  for (const { id, x, z } of places) {
    const y = tiler.ground.at(x, z) + 1.4
    const solids = near(x, z)
    // A courtyard has walls all round as well, but no roof.
    if (!solids.some(d => roof(d.pos, d.tri, x, y, z))) continue
    let shut = 0
    for (let k = 0; k < 24; k++)
      if (solids.some(d => wall(d.pos, d.tri, x, y, z, (k * Math.PI) / 12))) shut++
    if (shut === 24 && !GATES.has(id)) inside.push(id)
  }
  expect(inside).toEqual([])
}, 60000)
