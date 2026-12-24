import { BUILDING, type Building, type Point, ZONE } from './data'
import { type Front, on } from './front'
import { L } from './layers'
import { type MeshBuilder, type Rgb, shade, WHITE } from './mesh'
import { inside } from './occupancy'
import { BAND, bandV, lights, sheet } from './props'
import { hash } from './rand'

/** The old houses and hotels that stand round Lake Pichola. */
export const byLake = (b: Building) => b.zone === ZONE.lakefront && b.type <= BUILDING.haveli

const BAY_WINDOWS = [L.HV_TRIPLE, L.HV_PAIR, L.HV_ARCH3, L.HV_TRIPLE]
const LEAF: readonly Rgb[] = [
  [74, 104, 48],
  [96, 122, 58],
  [198, 64, 118]
]

/** A domed kiosk. From across the lake four arched walls and a cone stand in for its posts and ribs. */
function kiosk(
  m: MeshBuilder,
  x: number,
  y: number,
  z: number,
  half: number,
  dx: number,
  dz: number,
  c: Rgb,
  fine: boolean
) {
  if (fine) {
    m.chhatri(x, y, z, half, 1.75, dx, dz, c, 4, 8)
    return
  }
  m.box(x, y, z, half, 1.75, half, dx, dz, L.HV_ARCADE, c, 1 / (half * 2), false)
  m.lathe(
    x,
    y + 1.75,
    z,
    [
      [half * 1.5, 0],
      [half * 0.95, half * 0.7],
      [0.02, half * 1.5]
    ],
    5,
    L.WHITE,
    c
  )
}

/**
 * Bays that stand out from a wall over the lake, each with its own height and some with a dome.
 * They break up a long front and its roofline. out is how far they reach.
 */
export function lakeBays(
  m: MeshBuilder,
  f: Front,
  y: number,
  fh: number,
  floors: number,
  wall: Rgb,
  seed: number,
  out: number,
  fine: boolean
) {
  if (f.len < 5.5 || floors < 2) return
  const n = Math.max(1, Math.floor(f.len / 5.4))
  const half = Math.min(1.25, (f.len / n) * 0.27)
  for (let i = 0; i < n; i++) {
    const q = hash(seed, 80 + i)
    if (n > 2 && q < 0.22) continue
    const t = ((i + 0.5) / n) * f.len
    const from = q < 0.7 ? 1 : 0
    const to = floors - (floors > 2 && hash(seed, 90 + i) < 0.35 ? 1 : 0)
    if (to <= from) continue
    const c = shade(wall, 1.02)
    const [a, b, a0, b0] = [
      on(f, t - half, out),
      on(f, t + half, out),
      on(f, t - half, 0),
      on(f, t + half, 0)
    ]
    const [y0, y1] = [y + from * fh, y + to * fh]
    const layer = BAY_WINDOWS[Math.floor(hash(seed, 100) * 4)]
    m.wall(...a, ...b, y0, y1, 0, 1, 0, to - from, layer, c)
    m.wall(...b, ...b0, y0, y1, 0, 0.3, 0, to - from, L.HV_BLANK, c)
    m.wall(...a0, ...a, y0, y1, 0, 0.3, 0, to - from, L.HV_BLANK, c)
    const [x, z] = on(f, t, out / 2)
    // A pot-bellied foot, a ledge at each floor, and a cornice.
    if (from && fine)
      m.box(
        x,
        y0 - 0.3,
        z,
        half * 0.8,
        0.3,
        out * 0.42,
        f.dx,
        f.dz,
        L.WHITE,
        shade(c, 0.9),
        1,
        false,
        true
      )
    for (let k = fine ? from : to; k <= to; k++)
      m.box(
        x,
        y + k * fh - 0.07,
        z,
        half + 0.1,
        0.14,
        out / 2 + 0.1,
        f.dx,
        f.dz,
        L.WHITE,
        c,
        1,
        k === to,
        true
      )
    if (to === floors && hash(seed, 110 + i) < 0.55) {
      const r = Math.min(half, 1.1)
      const [u, v] = on(f, t, out - r * 0.72)
      kiosk(m, u, y1 + 0.07, v, r * 0.78, f.dx, f.dz, c, fine)
    }
  }
}

/** A smaller storey set back on the roof, with pots, a kiosk, or a dome. Returns false when the roof is too small. */
export function lakeRoof(
  m: MeshBuilder,
  b: Building,
  top: number,
  wall: Rgb,
  fh: number,
  dx: number,
  dz: number,
  fine: boolean
) {
  const p = b.pts
  let area = 0
  let cx = 0
  let cz = 0
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length]
    area += (p[i][0] * q[1] - q[0] * p[i][1]) / 2
    cx += p[i][0] / p.length
    cz += p[i][1] / p.length
  }
  area = Math.abs(area)
  const roll = hash(b.seed, 120)
  if (area < 70 || roll < 0.3 || !inside(cx, cz, p)) return false
  const size = Math.sqrt(area)
  let k = 0.3 + hash(b.seed, 121) * 0.12
  const corners = (hx: number, hz: number): Point[] =>
    [
      [-hx, -hz],
      [hx, -hz],
      [hx, hz],
      [-hx, hz]
    ].map(([u, v]): Point => [cx + dx * u - dz * v, cz + dz * u + dx * v])
  while (k > 0.12 && corners(size * k, size * k * 0.7).some(q => !inside(q[0], q[1], p))) k -= 0.04
  if (k <= 0.12) return false
  const c = roll < 0.75 ? shade(wall, 1.03) : shade(wall, 0.94)
  const [hx, hz] = [size * k, size * k * 0.7]
  const ring = corners(hx, hz)
  const n = Math.max(1, Math.round((hx * 2) / 2.9))
  const layer = hash(b.seed, 122) < 0.5 ? L.HV_ARCADE : L.HV_TRIPLE
  ring.forEach((a, i) => {
    const d = ring[(i + 1) % 4]
    const bays = i % 2 ? Math.max(1, Math.round((hz * 2) / 2.9)) : n
    m.wall(...a, ...d, top, top + fh, 0, bays, 0, 1, layer, c)
    m.wall(...a, ...d, top + fh, top + fh + 0.6, 0, bays, 0.02, 0.2, L.HV_ARCADE, c)
  })
  m.box(cx, top + fh - 0.05, cz, hx + 0.18, 0.12, hz + 0.18, dx, dz, L.WHITE, c, 1, true, true)
  const crown = top + fh + 0.07
  const at = (u: number, v: number): Point => [cx + dx * u - dz * v, cz + dz * u + dx * v]
  if (roll < 0.55) {
    const [x, z] = at(hash(b.seed, 123) < 0.5 ? hx * 0.6 : -hx * 0.6, -hz * 0.3)
    kiosk(m, x, crown, z, Math.min(1.1, hz * 0.6), dx, dz, c, fine)
  } else if (roll < 0.72) {
    const r = Math.min(hz * 0.75, 1.9)
    m.lathe(
      cx,
      crown,
      cz,
      [
        [r, 0],
        [r, 0.9],
        [r * 1.1, 0.96],
        [r * 1.1, 1.05]
      ],
      8,
      L.PLASTER,
      c
    )
    m.dome(cx, crown + 1.05, cz, r, c, 10)
  }
  // Bulbs hang from the upper room to the corners of the terrace.
  if (hash(b.seed, 124) < 0.65)
    for (const [i, q] of ring.entries()) {
      let far = p[0]
      for (const e of p)
        if (Math.hypot(e[0] - q[0], e[1] - q[1]) < Math.hypot(far[0] - q[0], far[1] - q[1])) far = e
      const l = Math.hypot(far[0] - q[0], far[1] - q[1])
      if (l < 1.5) continue
      if (fine) {
        lights(m, [q[0], top + fh, q[1]], [far[0], top + 1.5, far[1]], 0.25, i === 3, 0.7)
        continue
      }
      // A glowing ribbon stands in for the bulbs, which are too small to draw across the lake.
      const [v0, v1] = bandV(BAND.bulb)
      const v = (v0 + v1) / 2
      sheet(
        m,
        [
          [far[0], top + 1.38, far[1]],
          [q[0], top + fh - 0.12, q[1]],
          [q[0], top + fh + 0.08, q[1]],
          [far[0], top + 1.58, far[1]]
        ],
        [0.06, v, 0.065, v],
        L.BANDS,
        WHITE,
        WHITE
      )
    }
  // Pots and creepers along the open edge of the terrace.
  for (let i = 0; fine && i < 4; i++) {
    const [x, z] = at((i / 3 - 0.5) * 2 * hx, -hz - Math.min(1.3, size * 0.12))
    if (!inside(x, z, p)) continue
    const s = 0.35 + hash(b.seed, 130 + i) * 0.4
    m.lathe(
      x,
      top,
      z,
      [
        [0.2, 0],
        [0.24, 0.35],
        [s, 0.6],
        [s * 0.8, 1.1],
        [0.05, 1.45]
      ],
      5,
      L.PAINT,
      LEAF[Math.floor(hash(b.seed, 140 + i) * 2.4)]
    )
  }
  return true
}
