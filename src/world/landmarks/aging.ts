/** Weathering shared by the old palaces: stained plaster, painted shadows for the far models, and bare masonry. */
import { L } from '../layers'
import { hex, type Rgb, shade } from '../mesh'
import { noise } from '../rand'
import type { Kit, Line } from './kit'

const SOOT = hex('#4c463e')
const LIME = hex('#ece5d2')
const RUST = hex('#b18f70')
const STONE = hex('#8a7e6e')

const mix = (a: Rgb, b: Rgb, k: number): Rgb => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k
]

/**
 * Weathering for one range of the palace. Rain runs fall from every ledge, damp darkens the foot, paler squares
 * show where plaster was repaired, and rust blooms where iron has bled. Set it as Kit.age while the range is built.
 */
export function weather(
  ledges: readonly number[],
  foot: number,
  wear = 1,
  rust = 0
): NonNullable<Kit['age']> {
  return (x, y, z, tone) => {
    const u = x * 0.93 + z * 1.07
    let d = 30
    for (const l of ledges) {
      const e = l - y
      if (e > -0.05 && e < d) d = e
    }
    const column = Math.min(
      1,
      Math.max(0, noise(u * 1.3, 1.5, 21) * 0.6 + noise(u * 3.1, 4.5, 22) * 0.6 - 0.5) * 3.4
    )
    // Some stretches of wall stay almost clean.
    const much = 0.25 + 0.75 * Math.min(1, Math.max(0, noise(u * 0.07, 3.3, 28) * 2.4 - 0.6))
    const run = column * much * Math.exp(-d / (1.5 + 8 * noise(u * 0.4, 7.5, 23)))
    const damp = Math.max(0, 1 - (y - foot) / 4)
    const repair = noise(Math.floor(u / 5.5) * 3.1, Math.floor(y / 3.7) * 2.3, 25) > 0.7 ? 0.6 : 0
    // Broad grey blooms where the lime has weathered, on top of the runs.
    const bloom = Math.max(0, noise(u * 0.09, y * 0.13, 27) - 0.5) * 1.1
    let c = shade(mix(tone, LIME, repair), 0.82 + 0.26 * noise(u * 0.05, y * 0.08, 24))
    if (rust) c = mix(c, RUST, rust * Math.max(0, noise(u * 0.12, y * 0.07, 26) - 0.4) * 1.5)
    return mix(c, SOOT, Math.min(0.85, wear * (run * 0.9 + damp * 0.45 + bloom * 0.35)))
  }
}

/** Dark lines under ledges and eaves. The far model has no mouldings, so their shadows are painted on. */
export function shadows(
  k: Kit,
  f: Line,
  s0: number,
  s1: number,
  ys: readonly number[],
  tone: Rgb,
  o = 0.05
) {
  if (k.fine) return
  for (const y of ys) k.panel(f, s0, s1, y - 0.55, y, o, L.WHITE, shade(tone, 0.5))
}

/** Lays bare rubble over a wall wherever mask is above zero. The plaster edge is cut ragged inside each cell. */
export function bare(
  k: Kit,
  f: Line,
  s0: number,
  s1: number,
  y0: number,
  y1: number,
  mask: (s: number, y: number) => number,
  tone = STONE,
  o = 0.06
) {
  const cell = k.fine ? 1 : 1.7
  const nx = Math.ceil((s1 - s0) / cell)
  const ny = Math.ceil((y1 - y0) / cell)
  const at = (i: number, j: number): [number, number] => [
    s0 + ((s1 - s0) * i) / nx,
    y0 + ((y1 - y0) * j) / ny
  ]
  const value: number[] = []
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) value.push(mask(...at(i, j)))
  const put = (s: number, y: number) => {
    const [x, z] = f.flat(s, o)
    const c = shade(
      tone,
      0.6 + 0.45 * noise(s * 0.9, y * 1.1, 31) + 0.35 * noise(s * 0.2, y * 0.3, 32)
    )
    return k.m.vert(x, y, z, f.dz, 0, -f.dx, -s / 3, y / 3, L.RUBBLE, c)
  }
  const corner = [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0]
  ]
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const ids: number[] = []
      for (let q = 0; q < 4; q++) {
        const [ai, aj] = [i + corner[q][0], j + corner[q][1]]
        const [bi, bj] = [i + corner[(q + 1) % 4][0], j + corner[(q + 1) % 4][1]]
        const va = value[aj * (nx + 1) + ai]
        const vb = value[bj * (nx + 1) + bi]
        const [as, ay] = at(ai, aj)
        if (va > 0) ids.push(put(as, ay))
        if (va > 0 !== vb > 0) {
          const t = va / (va - vb)
          const [bs, by] = at(bi, bj)
          ids.push(put(as + (bs - as) * t, ay + (by - ay) * t))
        }
      }
      for (let t = 1; t < ids.length - 1; t++) k.m.tri(ids[0], ids[t], ids[t + 1])
    }
}

/** A mask for bare(): boxes of [centre s, centre y, half width, half height] with edges that wander by a metre. */
export const patches =
  (boxes: readonly (readonly number[])[], seed: number) => (s: number, y: number) => {
    let d = -9
    for (const [cs, cy, hw, hh] of boxes)
      d = Math.max(d, Math.min(hw - Math.abs(s - cs), hh - Math.abs(y - cy)))
    return (
      Math.min(d, 2) / 2 +
      (noise(s * 0.16, y * 0.6, seed) - 0.5) * 0.9 +
      (noise(s * 1.1, y * 1.4, seed + 1) - 0.5) * 0.4 -
      // Islands of plaster still hold inside the largest patches.
      Math.max(0, noise(s * 0.14, y * 0.5, seed + 2) - 0.6) * 4
    )
  }
