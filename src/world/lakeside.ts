import { BUILDING, type Building, type Point, ZONE } from './data'
import { at3, type Front, on } from './front'
import { L } from './layers'
import { type MeshBuilder, type Rgb, shade, WHITE } from './mesh'
import { inside } from './occupancy'
import { chhajja, corbel } from './oldcity'
import { BAND, bandV, lights, sheet } from './props'
import { hash } from './rand'

/** The old houses and hotels that stand round Lake Pichola. */
export const byLake = (b: Building) => b.zone === ZONE.lakefront && b.type <= BUILDING.haveli

const BAY_WINDOWS = [L.LK_BAY, L.LK_BAY_B, L.LK_BAY, L.HV_ARCH3, L.LK_BAY_B, L.HV_TRIPLE]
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

/** Cusped windows with painted frames, as the plain stretches of a lake wall carry them. */
const WINDOWS = [
  L.LK_WIN,
  L.LK_WIN,
  L.HV_WIN_N,
  L.HV_SHUT_TEAL_N,
  L.HV_SHUT_BLUE,
  L.HV_WIN_SHUT_N,
  L.HV_WIN,
  L.HV_SHUT_TEAL,
  L.HV_SHUT_BROWN,
  L.HV_WIN_N
]
const AC: Rgb = [214, 214, 208]
const PIPE: Rgb = [126, 118, 108]

/** True when a wall of a lakeside house looks over the water with nothing in between. */
export function facesLake(
  shore: (x: number, z: number) => number,
  covered: (x: number, z: number, self: Building) => unknown,
  b: Building,
  x: number,
  z: number,
  nx: number,
  nz: number
) {
  if (b.zone !== ZONE.lakefront || shore(x, z) > 30) return false
  let wet = false
  for (const d of [3, 8, 14, 22]) {
    if (covered(x + nx * d, z + nz * d, b)) return false
    if (shore(x + nx * d, z + nz * d) < 0) wet = true
  }
  return wet
}

/** True when a wall looks down the slope to the lake over the roofs in front of it. */
export const towardsLake = (
  shore: (x: number, z: number) => number,
  x: number,
  z: number,
  nx: number,
  nz: number
) => shore(x, z) < 90 && shore(x + nx * 12, z + nz * 12) < shore(x, z) - 7

/** Which columns of a lake wall stand out as bay towers. No two houses share a rhythm. */
function towers(n: number, len: number, floors: number, seed: number): boolean[] {
  const q = hash(seed, 80)
  const mid = (n - 1) / 2
  return Array.from({ length: n }, (_, i) => {
    if (floors < 2 || len < 3.4) return false
    if (n === 1) return q < 0.8
    if (n === 2) return q < 0.45 ? i === 0 : q < 0.8 ? i === 1 : q < 0.92
    if (q < 0.36) return i % 2 === 0 || i === n - 1
    if (q < 0.66) return i === 0 || i === n - 1
    if (q < 0.86) return Math.abs(i - mid) < 0.6
    return i % 2 === 1
  })
}

/** How a lake wall is built. */
export interface LakeWall {
  /** False for walls further up the slope, which keep their windows and lose the towers. */
  bays?: boolean
  /** False for a front copied from a photo, which gains only the towers. */
  cells?: boolean
  /** Height of parapet to add above the roof, for distant houses that have no roof detail. */
  rail?: number
  /** True when the house door opens on this side. */
  door?: boolean
  /** True when the wall stands at the water, so its lowest storey is the stone embankment. */
  quay?: boolean
}

const CREAM: Rgb = [243, 228, 196]
const QUAY: Rgb = [214, 204, 180]
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t
]
/** How far an added top storey reaches back from the lake wall, in metres. */
const ATTIC = 3.2

/**
 * One wall over the lake. A long wall becomes a row of narrow houses, each with its own limewash,
 * windows, and bay towers, and some a storey taller than the rest.
 */
export function lakeFront(
  m: MeshBuilder,
  f: Front,
  y: number,
  fh: number,
  floors: number,
  wall: Rgb,
  low: Rgb,
  seed: number,
  fine: boolean,
  o: LakeWall = {}
) {
  const row = o.bays !== false && o.cells !== false
  const count = row && f.len > 12 ? Math.max(2, Math.round(f.len / (7 + hash(seed, 70) * 3.5))) : 1
  // Widths differ by up to a third.
  const share = Array.from({ length: count }, (_, j) => 0.8 + hash(seed, 71 + j) * 0.45)
  const sum = share.reduce((a, b) => a + b, 0)
  let t = 0
  for (let j = 0; j < count; j++) {
    const w = (f.len * share[j]) / sum
    const part: Front = { ...f, a: on(f, t, 0), d: on(f, t + w, 0), len: w }
    const own = seed + j * 977
    const q = hash(own, 72)
    const paint =
      count === 1 || q < 0.3
        ? wall
        : q < 0.55
          ? mix(wall, WHITE, 0.6)
          : q < 0.8
            ? mix(wall, CREAM, 0.55)
            : shade(wall, 0.95)
    const up = row && floors < 5 && hash(own, 73) < (count > 1 ? 0.42 : 0.16) ? 1 : 0
    house(m, part, y, fh, floors + up, paint, count === 1 ? low : paint, own, fine, {
      ...o,
      rail: up ? 0.8 : o.rail,
      door: o.door && j === count >> 1
    })
    if (up) {
      const top = y + floors * fh
      const [a, d, a1, d1] = [
        on(part, 0, 0.06),
        on(part, w, 0.06),
        on(part, 0, -ATTIC),
        on(part, w, -ATTIC)
      ]
      m.wall(...a1, ...a, top, top + fh, 0, 1, 0, 1, L.HV_BLANK_N, paint)
      m.wall(...d, ...d1, top, top + fh, 0, 1, 0, 1, L.HV_BLANK_N, paint)
      m.wall(...d1, ...a1, top, top + fh, 0, w / 3, 0, 1, L.HV_WIN_N, paint)
      m.cap([a, d, d1, a1], top + fh, L.PAVER, [214, 204, 186])
    }
    // A stone quoin marks the party wall.
    if (fine && j) {
      const [x, z] = on(f, t, 0.05)
      m.box(
        x,
        y,
        z,
        0.16,
        floors * fh,
        0.07,
        f.dx,
        f.dz,
        L.HV_BLANK_N,
        shade(paint, 0.9),
        0.3,
        false
      )
    }
    t += w
  }
}

/** One house of a lake wall: a window to each room, bay towers on brackets, and a dome or kiosk on some. */
function house(
  m: MeshBuilder,
  f: Front,
  y: number,
  fh: number,
  floors: number,
  wall: Rgb,
  low: Rgb,
  seed: number,
  fine: boolean,
  { bays = true, cells = true, rail = 0, door = false, quay = false }: LakeWall
) {
  const n = Math.max(1, Math.round(f.len / 3.1))
  const cw = f.len / n
  const tower = bays ? towers(n, f.len, floors, seed) : []
  const win = WINDOWS[Math.floor(hash(seed, 81) * WINDOWS.length)]
  const other = hash(seed, 82) < 0.35 ? WINDOWS[Math.floor(hash(seed, 83) * WINDOWS.length)] : win
  const loggia = floors > 2 && hash(seed, 84) < 0.2
  const bayWin = BAY_WINDOWS[Math.floor(hash(seed, 100) * BAY_WINDOWS.length)]
  const top = y + floors * fh
  const stone = quay && !door && floors > 2
  // An added top storey stands a hand proud of the parapet below it.
  const proud = (k: number) => (k >= floors - 1 && rail === 0.8 ? 0.06 : 0)
  for (let i = 0; i < n; i++) {
    for (let k = 0; cells && k < floors; k++) {
      const [a, d] = [on(f, i * cw, proud(k)), on(f, (i + 1) * cw, proud(k))]
      const q = hash(seed, 200 + i * 9 + k)
      if (k === 0 && stone) {
        // Dressed blocks, green where the lake reaches them, and a pier at every party wall.
        m.wall(...a, ...d, y - 1.6, y + fh, 0, cw / 2.4, 0, (fh + 1.6) / 2.4, L.ASHLAR, QUAY, 120)
        const [x, z] = on(f, i * cw, 0.12)
        if (fine)
          m.box(
            x,
            y - 1.6,
            z,
            0.3,
            fh + 1.6,
            0.14,
            f.dx,
            f.dz,
            L.ASHLAR,
            shade(QUAY, 0.92),
            0.4,
            false
          )
        continue
      }
      let layer: number
      if (k === 0)
        layer =
          door && i === n >> 1
            ? L.HV_DOOR
            : q < 0.55
              ? L.HV_BLANK_N
              : q < 0.85
                ? L.HV_BLANK
                : L.HV_WIN_SHUT_N
      else if (tower[i]) layer = L.HV_BLANK_N
      else if (loggia && k === floors - 1) layer = L.LK_ARCADE
      else if (cw < 2.1 || q < 0.14) layer = L.HV_BLANK_N
      else layer = k % 2 ? win : other
      // Rain greys each storey a little differently.
      const c = shade(k ? wall : low, 0.965 + hash(seed, 300 + k * 5 + i) * 0.05)
      m.wall(...a, ...d, y + k * fh, y + (k + 1) * fh, 0, 1, 0, 1, layer, c, k ? 255 : 190)
      // An air conditioner under the window, and its drain down the wall.
      if (fine && k && !tower[i] && layer !== L.HV_BLANK_N && hash(seed, 400 + i * 9 + k) < 0.3) {
        const [x, z] = on(f, (i + 0.8) * cw, 0.2)
        const at = y + k * fh + 0.28
        m.box(x, at, z, 0.36, 0.5, 0.17, f.dx, f.dz, L.PAINT, AC, 1, true, true)
        m.bar([x, at, z], [x, at - 1.2 - q * 2, z], 0.02, PIPE)
      }
    }
    if (rail) {
      const [a, d] = [on(f, i * cw, proud(floors)), on(f, (i + 1) * cw, proud(floors))]
      m.wall(...a, ...d, top, top + rail, 0, 1, 0.02, 0.26, L.LK_ARCADE, wall)
    }
    if (tower[i])
      bay(
        m,
        f,
        (i + 0.5) * cw,
        Math.min(1.3, cw * 0.4),
        y,
        fh,
        floors,
        wall,
        seed + i * 31,
        bayWin,
        fine
      )
    // A rainwater pipe from the roof at some party walls, with the streak it leaves.
    if (fine && cells && i && hash(seed, 500 + i) < 0.3) {
      const [x, z] = on(f, i * cw, 0.07)
      m.bar([x, top, z], [x, y + 0.4, z], 0.045, PIPE)
      const [p, q] = [on(f, i * cw - 0.3, 0.03), on(f, i * cw + 0.3, 0.03)]
      m.quad(
        [at3(q, y), at3(p, y), at3(p, y + fh * 1.4), at3(q, y + fh * 1.4)],
        STREAK,
        L.HV_BLANK_X,
        shade(wall, 0.8),
        [255, 255, 150, 150]
      )
    }
  }
  // A moulded band marks every floor.
  for (let k = 1; fine && cells && k <= floors; k++) {
    const [x, z] = on(f, f.len / 2, 0.05 + proud(k))
    m.box(x, y + k * fh - 0.08, z, f.len / 2, 0.13, 0.07, f.dx, f.dz, L.WHITE, wall, 1, true, true)
  }
}

const STREAK = [
  [0.45, 0],
  [0.55, 0],
  [0.55, 0.6],
  [0.45, 0.6]
] as const

/** A bay tower on a lake wall, t metres along it: the oriel that every postcard of the lake shows. */
function bay(
  m: MeshBuilder,
  f: Front,
  t: number,
  half: number,
  y: number,
  fh: number,
  floors: number,
  wall: Rgb,
  seed: number,
  layer: number,
  fine: boolean
) {
  const out = 0.95
  const from = hash(seed, 90) < 0.86 ? 1 : 0
  const to = floors - (floors > 2 && hash(seed, 91) < 0.3 ? 1 : 0)
  if (to <= from) return
  const c = shade(wall, 1.03)
  const [a, b, a0, b0] = [
    on(f, t - half, out),
    on(f, t + half, out),
    on(f, t - half, 0),
    on(f, t + half, 0)
  ]
  const [y0, y1] = [y + from * fh, y + to * fh]
  m.wall(...a, ...b, y0, y1, 0, 1, 0, to - from, layer, c)
  m.wall(...b, ...b0, y0, y1, 0.36, 0.64, 0, to - from, fine ? L.HV_WIN_N : L.HV_BLANK_N, c)
  m.wall(...a0, ...a, y0, y1, 0.36, 0.64, 0, to - from, fine ? L.HV_WIN_N : L.HV_BLANK_N, c)
  if (from) {
    // The underside shows from a boat, and carved brackets carry it.
    m.quad([at3(a0, y0), at3(b0, y0), at3(b, y0), at3(a, y0)], STREAK, L.WHITE, shade(c, 0.74))
    if (fine) for (const e of [-0.72, 0, 0.72]) corbel(m, f, t + e * half, y0, out, 0.7, 0.09, c)
  }
  const [x, z] = on(f, t, out / 2)
  for (let k = from + 1; k <= to; k++) {
    if (fine || k === to)
      chhajja(m, f, t, half + 0.3, y + k * fh + (k === to ? 0.1 : 0), out + 0.42, c, 0)
    else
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
        false,
        true
      )
  }
  const crown = hash(seed, 110)
  if (to < floors || crown < 0.3) return
  const r = Math.min(half, 1.1)
  const [u, v] = on(f, t, out - r * 0.72)
  if (crown < 0.72) kiosk(m, u, y1 + 0.1, v, r * 0.78, f.dx, f.dz, c, fine)
  else {
    // A low drum and a ribbed dome close the tower.
    m.box(u, y1 + 0.1, v, r * 0.9, 0.55, r * 0.72, f.dx, f.dz, L.HV_BLANK_N, c, 0.3, false)
    m.dome(u, y1 + 0.65, v, r * 0.82, c, fine ? 10 : 6)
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
