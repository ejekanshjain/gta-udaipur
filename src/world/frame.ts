import type { Building, Point } from './data'
import { L } from './layers'
import type { MeshBuilder, Rgb } from './mesh'
import { hash } from './rand'

const RAW: Rgb = [196, 192, 184]
const BRICKS: Rgb = [226, 192, 172]
const BAMBOO: Rgb = [176, 146, 92]
const RUST: Rgb = [124, 74, 50]

/** Height of one storey of bare frame. */
const STOREY = 3.2

/**
 * A house that is still going up, as beside every Indian main road: a concrete frame, brick walls that stop
 * half way, bamboo props under the newest slab, and rods waiting for the next floor.
 * detail 0 is for the middle distance: slabs, corner columns, and walls.
 */
export function halfBuilt(m: MeshBuilder, b: Building, y: number, detail: number) {
  const p = b.pts
  const [cx, cz] = [(p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2]
  const width = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1])
  const depth = Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1])
  const [dx, dz] = [(p[1][0] - p[0][0]) / width, (p[1][1] - p[0][1]) / width]
  /** u runs along the front, v towards the road. */
  const at = (u: number, v: number): Point => [cx + dx * u + dz * v, cz + dz * u - dx * v]
  const box = (
    u: number,
    v: number,
    lo: number,
    hx: number,
    h: number,
    hz: number,
    layer: number,
    c: Rgb
  ) => {
    const [x, z] = at(u, v)
    m.box(x, y + lo, z, hx, h, hz, dx, dz, layer, c, 1 / 3)
  }
  const [w, d] = [width / 2 - 0.2, depth / 2 - 0.2]
  const nu = detail ? Math.max(1, Math.round(width / 4)) : 1
  const nv = detail ? Math.max(1, Math.round(depth / 4.5)) : 1
  const top = b.floors * STOREY
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const [u, v] = [-w + (2 * w * i) / nu, -d + (2 * d * j) / nv]
      box(u, v, -1, 0.17, top + 1, 0.17, L.CONCRETE, RAW)
      if (!detail) continue
      const [x, z] = at(u, v)
      for (const k of [-0.1, 0.1])
        m.bar([x + k, y + top, z + k], [x + k * 1.6, y + top + 1.1, z - k], 0.018, RUST)
    }
  for (let k = 1; k <= b.floors; k++)
    box(0, 0, k * STOREY - 0.16, w + 0.45, 0.18, d + 0.45, L.CONCRETE, RAW)
  box(0, 0, -0.9, w + 0.1, 1, d + 0.1, L.BRICK, BRICKS)
  // Masons work from the bottom up, so the walls of each floor are further along than those above it.
  for (let k = 0; k < b.floors - 1; k++) {
    const ends = [
      [0, -d, w, 0.11],
      [-w, 0, 0.11, d],
      [w, 0, 0.11, d]
    ]
    ends.forEach(([u, v, hx, hz], i) => {
      const part = hash(b.seed, k * 5 + i, 7)
      if (part < 0.18 + k * 0.2) return
      const h = part > 0.55 ? STOREY - 0.2 : 0.9 + part * 1.8
      box(u, v, k * STOREY + 0.02, hx, h, hz, L.BRICK, BRICKS)
    })
  }
  if (!detail) return
  const lo = (b.floors - 1) * STOREY
  for (let u = -w + 0.7; u < w; u += 1.15)
    for (const v of [d - 0.5, 0.2]) {
      const a = at(u, v)
      const q = at(u + 0.1, v)
      m.bar([a[0], y + lo, a[1]], [q[0], y + lo + STOREY - 0.16, q[1]], 0.035, BAMBOO, L.WOOD)
    }
  // Bamboo scaffolding stands across the front.
  const n = Math.max(2, Math.round(width / 2.2))
  for (let i = 0; i <= n; i++) {
    const [x, z] = at(-w + (2 * w * i) / n, d + 0.95)
    m.bar([x, y - 0.3, z], [x, y + lo + 1.4, z], 0.04, BAMBOO, L.WOOD)
  }
  for (let h = 1.9; h < lo + 1.2; h += 1.9) {
    const [a, q] = [at(-w - 0.3, d + 0.95), at(w + 0.3, d + 0.95)]
    m.bar([a[0], y + h, a[1]], [q[0], y + h + 0.08, q[1]], 0.035, BAMBOO, L.WOOD)
  }
}
