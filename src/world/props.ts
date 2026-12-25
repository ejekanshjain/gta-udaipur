import type { Point } from './data'
import { L } from './layers'
import { hex, type MeshBuilder, type Rgb, shade, WHITE } from './mesh'
import { hash, pick } from './rand'
import type { Solid } from './tile'

/** Where a prop stands: its middle at ground level and the unit direction along the wall or road behind it. */
export interface Spot {
  x: number
  y: number
  z: number
  dx: number
  dz: number
}

type V3 = readonly [number, number, number]
export type Uv = readonly [number, number, number, number]

export const CLOTH = [
  '#d9482b',
  '#e8a02c',
  '#2f7fb0',
  '#3b8f57',
  '#c23b6b',
  '#f1ead8',
  '#7c4aa0',
  '#1c8f8a'
].map(hex)
const PLASTIC = ['#a83a30', '#3a6a9c', '#e4e2da', '#3f7f5c', '#e4e2da'].map(hex)
const PENNANT = ['#ee7a1c', '#f2b52a', '#d8342a', '#2f9a58', '#2f7fc0', '#e0559a', '#f4f0e4'].map(
  hex
)
const SAFFRON: Rgb = [240, 118, 34]
const STEEL: Rgb = [150, 154, 158]
const DARK: Rgb = [44, 44, 46]
const TIMBER: Rgb = [178, 138, 98]

/** Cells of the GOODS sheet. */
export const GOODS = {
  tomato: 0,
  orange: 1,
  greens: 2,
  marigold: 3,
  folded: 4,
  packets: 5,
  cartons: 6,
  brass: 7,
  bandhani: 8,
  lahariya: 9,
  quilt: 10,
  jute: 11,
  books: 12,
  clay: 13,
  rope: 14,
  spice: 15
} as const

/** Strips of the BANDS sheet. */
export const BAND = {
  kerb: 0,
  zebra: 1,
  red: 2,
  garland: 3,
  bulb: 4,
  lights: 5,
  lahariya: 6,
  zari: 7
} as const

/** The uv rectangle of one cell in a sheet of cols by rows, counted from the top left. */
export const cellUv = (i: number, cols: number, rows: number): Uv => {
  const u = (i % cols) / cols
  const v = 1 - (Math.floor(i / cols) + 1) / rows
  return [u + 0.006, v + 0.006, u + 1 / cols - 0.006, v + 1 / rows - 0.006]
}
const goods = Array.from({ length: 16 }, (_, i) => cellUv(i, 4, 4))
export const bandV = (k: number): [number, number] => [(7 - k) / 8 + 0.014, (8 - k) / 8 - 0.014]

/** A point u metres along the spot's direction and v metres out from the wall. */
export const at = (s: Spot, u: number, v: number): Point => [
  s.x + s.dx * u + s.dz * v,
  s.z + s.dz * u - s.dx * v
]
const up = (p: Point, y: number): V3 => [p[0], y, p[1]]
const corners = (t: Uv): [number, number][] => [
  [t[0], t[1]],
  [t[2], t[1]],
  [t[2], t[3]],
  [t[0], t[3]]
]

/** A sheet of cloth or board that shows on both sides. Corners run counter-clockwise from the lower left. */
export function sheet(
  m: MeshBuilder,
  p: readonly [V3, V3, V3, V3],
  t: Uv,
  layer: number,
  c: Rgb,
  back: Rgb = shade(c, 0.72)
) {
  const uv = corners(t)
  m.quad(p, uv, layer, c)
  m.quad([p[1], p[0], p[3], p[2]], [uv[1], uv[0], uv[3], uv[2]], layer, back)
}

/** A wall quad on a building outline, set out from it by a few centimetres. Corner a is on the right seen from outside. */
export function panel(
  m: MeshBuilder,
  a: Point,
  b: Point,
  y0: number,
  y1: number,
  t: Uv,
  layer: number,
  c: Rgb = WHITE
) {
  m.wall(a[0], a[1], b[0], b[1], y0, y1, t[0], t[2], t[1], t[3], layer, c)
}

/** A box whose top and sides show different cells of the goods sheet. */
function crate(
  m: MeshBuilder,
  s: Spot,
  u: number,
  v: number,
  y: number,
  hx: number,
  h: number,
  hz: number,
  side: number,
  top: number,
  c: Rgb = WHITE
) {
  const p = [
    at(s, u - hx, v + hz),
    at(s, u + hx, v + hz),
    at(s, u + hx, v - hz),
    at(s, u - hx, v - hz)
  ]
  // The back stands against a wall, so it is left out.
  for (const i of [0, 1, 3]) {
    const a = p[i]
    const b = p[(i + 1) % 4]
    if (side < 0) m.wall(a[0], a[1], b[0], b[1], y, y + h, 0, hx, 0, h, L.WOOD, c)
    else panel(m, a, b, y, y + h, goods[side], L.GOODS, c)
  }
  m.quad(
    [up(p[3], y + h), up(p[2], y + h), up(p[1], y + h), up(p[0], y + h)],
    corners(goods[top]),
    L.GOODS,
    WHITE
  )
}

/** An open-topped round container with something in it. Covers sacks, baskets, tins, tubs, and flowerpots. */
function tub(
  m: MeshBuilder,
  x: number,
  y: number,
  z: number,
  r0: number,
  r1: number,
  h: number,
  layer: number,
  c: Rgb,
  fill = -1,
  seg = 7
) {
  m.tube(x, y, z, r0, r1, h, seg, layer, c)
  const t = fill < 0 ? null : goods[fill]
  const i = m.n
  const mu = t ? (t[0] + t[2]) / 2 : 0.5
  const mv = t ? (t[1] + t[3]) / 2 : 0.5
  const k = t ? (t[2] - t[0]) / 2 : 0.4
  const lay = t ? L.GOODS : layer
  const tone = t ? WHITE : shade(c, 0.45)
  m.vert(x, y + h + (t ? r1 * 0.3 : -0.02), z, 0, 1, 0, mu, mv, lay, tone)
  for (let q = 0; q <= seg; q++) {
    const a = (q / seg) * Math.PI * 2
    const cs = Math.cos(a)
    const sn = Math.sin(a)
    m.vert(
      x + cs * r1,
      y + h,
      z + sn * r1,
      cs * 0.4,
      0.9,
      sn * 0.4,
      mu + cs * k,
      mv + sn * k,
      lay,
      tone
    )
  }
  for (let q = 1; q <= seg; q++) m.tri(i, i + q + 1, i + q)
}

/** A narrow-necked water pot in clay or brass. */
function pot(m: MeshBuilder, x: number, y: number, z: number, r: number, c: Rgb) {
  m.lathe(
    x,
    y,
    z,
    [
      [r * 0.5, 0],
      [r, r * 0.7],
      [r * 0.55, r * 1.5]
    ],
    5,
    L.PAINT,
    c
  )
}

/** Leaves for a planter: blades that arch out from the middle. */
function shrub(m: MeshBuilder, x: number, y: number, z: number, r: number, c: Rgb, turn: number) {
  const n = 4
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2
    const long = r * (1.1 + ((i * 37) % 5) * 0.12)
    const lift = r * (1 + ((i * 53) % 7) * 0.16)
    const [cs, sn] = [Math.cos(a), Math.sin(a)]
    const w = r * 0.24
    const k = m.n
    const tone = shade(c, 0.75 + ((i * 29) % 6) * 0.08)
    m.vert(x, y, z, cs * 0.3, 0.9, sn * 0.3, 0.1, 0, L.LUSH, shade(tone, 0.6))
    m.vert(
      x + cs * long * 0.5 - sn * w,
      y + lift,
      z + sn * long * 0.5 + cs * w,
      cs * 0.4,
      0.9,
      sn * 0.4,
      0,
      0.2,
      L.LUSH,
      tone
    )
    m.vert(
      x + cs * long * 0.5 + sn * w,
      y + lift,
      z + sn * long * 0.5 - cs * w,
      cs * 0.4,
      0.9,
      sn * 0.4,
      0.2,
      0.2,
      L.LUSH,
      tone
    )
    m.vert(
      x + cs * long,
      y + lift * 0.85,
      z + sn * long,
      cs * 0.6,
      0.8,
      sn * 0.6,
      0.1,
      0.4,
      L.LUSH,
      tone
    )
    for (const [p, q, t] of [
      [0, 1, 2],
      [1, 3, 2]
    ]) {
      m.tri(k + p, k + q, k + t)
      m.tri(k + p, k + t, k + q)
    }
  }
}

const LEAF: Rgb[] = [
  [225, 240, 170],
  [190, 220, 150],
  [205, 225, 150]
]

export function planter(m: MeshBuilder, x: number, y: number, z: number, r: () => number) {
  const s = 0.15 + r() * 0.08
  tub(m, x, y, z, s * 0.75, s, s * 1.7, L.PAINT, r() < 0.7 ? [176, 92, 58] : [236, 232, 222], -1, 5)
  shrub(m, x, y + s * 1.5, z, s * (1.5 + r() * 0.9), pick(LEAF, r()), r() * 6)
}

/** A moulded plastic chair facing out from the wall. */
function chair(m: MeshBuilder, s: Spot, u: number, v: number, c: Rgb) {
  const w = 0.21
  const [x, z] = at(s, u, v)
  m.box(x, s.y + 0.4, z, w, 0.04, w, s.dx, s.dz, L.PAINT, c, 1, true, true)
  const b0 = at(s, u - w, v - w)
  const b1 = at(s, u + w, v - w)
  const t0 = at(s, u - w, v - w - 0.08)
  const t1 = at(s, u + w, v - w - 0.08)
  const y = s.y + 0.44
  sheet(m, [up(b1, y), up(b0, y), up(t0, y + 0.42), up(t1, y + 0.42)], [0, 0, 0.3, 0.3], L.PAINT, c)
  for (const q of [-1, 1])
    for (const k of [-1, 1]) {
      const [lx, lz] = at(s, u + q * w * 0.9, v + k * w * 0.9)
      m.box(lx, s.y, lz, 0.018, 0.4, 0.018, s.dx, s.dz, L.PAINT, c, 1, false)
    }
}

/** A plank on four legs, for benches, counters, and tables. */
function table(
  m: MeshBuilder,
  s: Spot,
  u: number,
  v: number,
  hx: number,
  h: number,
  hz: number,
  c: Rgb = TIMBER,
  layer: number = L.WOOD
) {
  const [x, z] = at(s, u, v)
  m.box(x, s.y + h - 0.05, z, hx, 0.05, hz, s.dx, s.dz, layer, c, 1, true, true)
  for (const q of [-1, 1])
    for (const k of [-1, 1]) {
      const [lx, lz] = at(s, u + q * (hx - 0.05), v + k * (hz - 0.04))
      m.box(lx, s.y - 0.1, lz, 0.025, h + 0.05, 0.025, s.dx, s.dz, L.WOOD, shade(c, 0.8), 1, false)
    }
}

/** A string cot, the bench and bed of every lane and village. */
export function charpai(m: MeshBuilder, s: Spot, r: () => number, solid?: Solid) {
  const [hx, hz, y] = [0.92, 0.45, s.y + 0.44]
  const p = [at(s, -hx, hz), at(s, hx, hz), at(s, hx, -hz), at(s, -hx, -hz)]
  const top = [up(p[3], y), up(p[2], y), up(p[1], y), up(p[0], y)] as const
  m.quad(top, corners(goods[GOODS.rope]), L.GOODS, WHITE)
  const c = pick([hex('#7a4a2c'), hex('#2f6d7a'), hex('#8c3b2c')], r())
  for (let i = 0; i < 4; i++) {
    const a = p[i]
    const b = p[(i + 1) % 4]
    m.bar(up(a, y), up(b, y), 0.03, c, L.WOOD)
    m.box(a[0], s.y - 0.05, a[1], 0.035, 0.58, 0.035, s.dx, s.dz, L.WOOD, c, 1)
  }
  if (r() < 0.6) {
    const q = [
      at(s, -hx * 0.9, hz + 0.02),
      at(s, -0.1, hz + 0.02),
      at(s, -0.1, -hz),
      at(s, -hx * 0.9, -hz)
    ]
    m.quad(
      [up(q[3], y + 0.05), up(q[2], y + 0.05), up(q[1], y + 0.05), up(q[0], y + 0.05)],
      corners(goods[GOODS.quilt]),
      L.GOODS,
      WHITE
    )
    panel(m, q[0], q[1], y - 0.22, y + 0.05, goods[GOODS.quilt], L.GOODS)
  }
  solid?.box(s.x, s.y, s.z, hx, 0.5, hz, s.dx, s.dz)
}

/** Produce, cloth, tins, or pots in front of a shop. depth is the room between the wall and the road. */
export function wares(
  m: MeshBuilder,
  s: Spot,
  half: number,
  depth: number,
  kind: number,
  r: () => number
) {
  const d = Math.min(0.32, depth / 2)
  if (kind === 0) {
    // Crates of vegetables, raised at the back.
    const n = Math.max(2, Math.floor((half * 2) / 0.62))
    const w = half / n
    const list = [
      GOODS.tomato,
      GOODS.orange,
      GOODS.greens,
      GOODS.spice,
      GOODS.greens,
      GOODS.marigold
    ]
    for (let i = 0; i < n; i++) {
      const u = -half + (i * 2 + 1) * w
      crate(m, s, u, d, s.y, w * 0.94, 0.34 + r() * 0.12, d, -1, pick(list, r()), TIMBER)
    }
  } else if (kind === 1) {
    // Open sacks of grain and spice.
    const n = Math.max(2, Math.floor((half * 2) / 0.55))
    for (let i = 0; i < n; i++) {
      const [x, z] = at(s, -half + ((i + 0.5) / n) * half * 2, d)
      const k = Math.min(0.24, d)
      const fill = pick([GOODS.spice, GOODS.jute, GOODS.greens, GOODS.spice], r())
      tub(m, x, s.y, z, k, k * 1.05, 0.5 + r() * 0.1, L.SAND, [205, 178, 130], fill)
    }
  } else if (kind === 2) {
    // Bolts of cloth and folded quilts.
    for (let u = -half + 0.32; u < half - 0.2; u += 0.68)
      crate(
        m,
        s,
        u,
        d,
        s.y,
        0.3,
        0.25 + r() * 0.35,
        d * 0.9,
        GOODS.folded,
        r() < 0.5 ? GOODS.quilt : GOODS.folded
      )
  } else if (kind === 3) {
    // Water pots and brassware.
    const clay = r() < 0.6
    for (let u = -half + 0.24; u < half - 0.1; u += 0.6) {
      const [x, z] = at(s, u, d)
      const k = Math.min(0.2, d) * (0.75 + r() * 0.35)
      const c: Rgb = clay ? [178, 88, 52] : [206, 158, 66]
      pot(m, x, s.y, z, k, c)
      if (r() < 0.35) pot(m, x, s.y + k * 1.5, z, k * 0.75, shade(c, 1.1))
    }
  } else {
    // Cartons, oil tins, and a drum.
    for (let u = -half + 0.3; u < half - 0.2; u += 0.62) {
      if (r() < 0.3) {
        const [x, z] = at(s, u, d)
        tub(m, x, s.y, z, Math.min(0.25, d), Math.min(0.25, d), 0.8, L.PAINT, pick(PLASTIC, r()))
      } else crate(m, s, u, d, s.y, 0.27, 0.35 + r() * 0.65, d * 0.95, GOODS.cartons, GOODS.cartons)
    }
  }
}

/** Sarees, bags, or packets that hang from a rail under the sign. */
export function hangings(
  m: MeshBuilder,
  s: Spot,
  half: number,
  y: number,
  out: number,
  kind: number,
  r: () => number
) {
  const cloth = kind === 0
  const step = cloth ? 0.62 : 0.3
  m.bar(up(at(s, -half, out), y), up(at(s, half, out), y), 0.014, STEEL)
  for (let u = -half + 0.05; u + step * 0.8 < half; u += step) {
    if (r() < 0.25) continue
    const w = cloth ? 0.42 + r() * 0.14 : 0.16
    const h = cloth ? 0.9 + r() * 0.65 : 0.55 + r() * 0.35
    const t = cloth
      ? pick([GOODS.bandhani, GOODS.lahariya, GOODS.quilt, GOODS.bandhani], r())
      : GOODS.packets
    const g = goods[t]
    const uv: Uv = cloth ? g : [g[0], g[1], g[0] + 0.078, g[3]]
    const a = at(s, u, out)
    const b = at(s, u + w, out + (r() - 0.5) * 0.12)
    const c = cloth && t === GOODS.bandhani && r() < 0.6 ? pick(BANDHANI, r()) : WHITE
    sheet(m, [up(b, y - h), up(a, y - h), up(a, y), up(b, y)], uv, L.GOODS, c)
  }
}
const BANDHANI: Rgb[] = [
  [255, 255, 255],
  [255, 190, 120],
  [190, 160, 255],
  [255, 225, 170]
]

/** Paper bills pasted in a loose row at eye level. */
export function bills(m: MeshBuilder, a: Point, b: Point, y: number, r: () => number, max = 6) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const nx = (b[1] - a[1]) / len
  const nz = -(b[0] - a[0]) / len
  const n = Math.min(max, Math.floor((len - 0.4) / 0.66))
  let t = 0.2 + r() * Math.max(0, len - 0.4 - n * 0.66)
  const first = Math.floor(r() * 8)
  for (let i = 0; i < n; i++, t += 0.64) {
    // A run of the same bill, then a different one, the way pasters work.
    const uv = cellUv((first + Math.floor(i / 3)) % 8, 4, 2)
    const o = 0.022 + (i % 2) * 0.004
    const p = (k: number): Point => [
      a[0] + ((b[0] - a[0]) * k) / len + nx * o,
      a[1] + ((b[1] - a[1]) * k) / len + nz * o
    ]
    const y0 = y + (r() - 0.5) * 0.14
    const torn = r()
    if (torn < 0.55) {
      panel(m, p(t), p(t + 0.6), y0, y0 + 0.84, uv, L.POSTER)
      continue
    }
    // Rain and passing hands tear bills from a corner or halfway down.
    const [u0, v0, u1, v1] = uv
    const cut = (k: number) => (hash(i, first, k) < 0.5 ? 0.12 + r() * 0.3 : r() * 0.85)
    const corner = (s: number, h: number): readonly [V3, readonly [number, number]] => {
      const [x, z] = p(t + 0.6 * s)
      return [
        [x, y0 + 0.84 * h, z],
        [u1 + (u0 - u1) * s, v0 + (v1 - v0) * h]
      ]
    }
    const q = [corner(1, cut(1)), corner(0, cut(2)), corner(r() * 0.3, 1), corner(1 - r() * 0.3, 1)]
    m.quad(
      [q[0][0], q[1][0], q[2][0], q[3][0]],
      [q[0][1], q[1][1], q[2][1], q[3][1]],
      L.POSTER,
      [232, 222, 200]
    )
  }
}

/** A thin sagging line between two points. */
export function wire(m: MeshBuilder, a: V3, b: V3, sag: number, c: Rgb = DARK, r = 0.014, seg = 4) {
  let dx = b[2] - a[2]
  let dz = a[0] - b[0]
  const l = Math.hypot(dx, dz) || 1
  dx = (dx / l) * r
  dz = (dz / l) * r
  let i = m.n
  // The normals point away from the middle line, and the texture position marks a ribbon and its slope, so the shader can turn it to face you and keep it a pixel wide.
  const [nx, ny, nz] = [(dx / r) * 0.7, 0.7, (dz / r) * 0.7]
  const climb = (b[1] - a[1]) / l
  m.thin = r * 1000
  for (let k = 0; k <= seg; k++) {
    const t = k / seg
    const x = a[0] + (b[0] - a[0]) * t
    const y = a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * sag
    const z = a[2] + (b[2] - a[2]) * t
    // A flat ribbon at 45 degrees catches the eye from the street and from windows.
    m.vert(x + dx, y + r, z + dz, nx, ny, nz, climb, 1, L.PAINT, c)
    m.vert(x - dx, y - r, z - dz, -nx, -ny, -nz, climb, 1, L.PAINT, c)
  }
  m.thin = 0
  for (let k = 0; k < seg; k++, i += 2) {
    m.tri(i, i + 1, i + 2)
    m.tri(i + 1, i + 3, i + 2)
    m.tri(i, i + 2, i + 1)
    m.tri(i + 1, i + 2, i + 3)
  }
}

/** Layers that hold the painted shop boards, eight to a layer. */
export const SIGN_LAYERS = [
  L.SIGN_0,
  L.SIGN_1,
  L.SIGN_2,
  L.SIGN_3,
  L.SIGN_4,
  L.SIGN_5,
  L.SIGN_6,
  L.SIGN_7,
  L.SIGN_8,
  L.SIGN_9,
  L.SIGN_10,
  L.SIGN_11,
  L.SIGN_12,
  L.SIGN_13,
  L.SIGN_14,
  L.SIGN_15
]

/** The part of its layer that shows board n. */
export const signUv = (n: number): Uv => [
  0,
  (7 - (n % 8)) / 8 + 0.004,
  1,
  (8 - (n % 8)) / 8 - 0.004
]

/** Boards that already hang in each mesh, as number, x, and z of every one. */
const HUNG = new WeakMap<MeshBuilder, number[]>()
/** Two boards this close with one name look like a mistake. */
const APART = 90 ** 2

/** Picks a board that hangs nowhere near x, z yet, or the one whose twin is farthest. r is 0 to 1 and sets which is asked first. */
export function newBoard(m: MeshBuilder, list: readonly number[], x: number, z: number, r: number) {
  const hung = HUNG.get(m) ?? []
  HUNG.set(m, hung)
  const from = Math.floor(r * list.length)
  let best = list[0]
  let far = -1
  for (let i = 0; i < list.length && far < APART; i++) {
    const n = list[(from + i) % list.length]
    let d = 1e9
    for (let k = 0; k < hung.length; k += 3)
      if (hung[k] === n) d = Math.min(d, (hung[k + 1] - x) ** 2 + (hung[k + 2] - z) ** 2)
    if (d <= far) continue
    far = d
    best = n
  }
  hung.push(best, x, z)
  return best
}

/** A cloth banner on a rope from a to b. It reads from both sides. */
export function banner(m: MeshBuilder, a: Point, b: Point, y: number, n: number) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  const half = Math.min(2.9, l / 2 - 0.5)
  const on = (t: number): Point => [a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l]
  const [p, q] = [on(l / 2 - half), on(l / 2 + half)]
  const h = half * 0.26
  for (const k of [0, h]) {
    wire(m, up(a, y + k), up(p, y + k), 0.04, DARK, 0.01, 2)
    wire(m, up(q, y + k), up(b, y + k), 0.04, DARK, 0.01, 2)
  }
  const layer = SIGN_LAYERS[Math.floor(n / 8) % SIGN_LAYERS.length]
  panel(m, p, q, y, y + h, signUv(n), layer)
  panel(m, q, p, y, y + h, signUv(n), layer)
}

/** A street transformer: two steel poles, cross arms with insulators, a finned tank, and a fuse box. */
export function transformer(m: MeshBuilder, s: Spot, solid: Solid) {
  const rust: Rgb = [112, 104, 98]
  const p = (u: number, v: number, y: number): V3 => up(at(s, u, v), s.y + y)
  for (const u of [-0.95, 0.95]) {
    const [x, z] = at(s, u, 0)
    m.box(x, s.y - 0.3, z, 0.07, 8.3, 0.06, s.dx, s.dz, L.PAINT, rust, 1, true)
    solid.box(x, s.y, z, 0.12, 4, 0.12, s.dx, s.dz)
    m.bar(p(u, 0, 5.2), p(u * 0.2, 0, 6.6), 0.03, rust)
  }
  for (const y of [3.5, 6.6, 7.4]) m.bar(p(-1.35, 0.06, y), p(1.35, 0.06, y), 0.045, rust)
  for (const u of [-1.2, 0, 1.2]) {
    const [x, z] = at(s, u, 0.06)
    m.tube(x, s.y + 7.44, z, 0.06, 0.03, 0.24, 5, L.PAINT, [120, 66, 48])
    wire(m, p(u, 0.06, 7.65), p(u * 0.35, 0, 4.9), 0.1, DARK, 0.012, 2)
  }
  const [x, z] = at(s, 0, 0)
  m.box(x, s.y + 3.58, z, 0.52, 1.1, 0.3, s.dx, s.dz, L.PAINT, [142, 148, 146], 1, true, true)
  for (let i = -2; i <= 2; i++) {
    const [u, v] = at(s, i * 0.2, 0)
    m.box(u, s.y + 3.7, v, 0.03, 0.8, 0.46, s.dx, s.dz, L.PAINT, [124, 130, 128], 1)
  }
  for (const i of [-0.25, 0, 0.25]) {
    const [u, v] = at(s, i, 0)
    m.tube(u, s.y + 4.68, v, 0.05, 0.035, 0.26, 5, L.PAINT, [126, 70, 52])
  }
  const [u, v] = at(s, 0.95, 0.16)
  m.box(u, s.y + 1.2, v, 0.26, 0.8, 0.14, s.dx, s.dz, L.PAINT, [152, 158, 156], 1, true, true)
}

/** Points along a hanging line, with a callback for whatever hangs there. */
function along(
  a: V3,
  b: V3,
  sag: number,
  n: number,
  f: (x: number, y: number, z: number, i: number) => void
) {
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    f(
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - 4 * t * (1 - t) * sag,
      a[2] + (b[2] - a[2]) * t,
      i
    )
  }
}

/** Paper pennants on a string across a lane. */
export function pennants(m: MeshBuilder, a: V3, b: V3, r: () => number) {
  const len = Math.hypot(b[0] - a[0], b[2] - a[2])
  const sag = len * 0.06
  const dx = ((b[0] - a[0]) / len) * 0.15
  const dz = ((b[2] - a[2]) / len) * 0.15
  const saffron = r() < 0.35
  const shift = Math.floor(r() * 7)
  wire(m, a, b, sag, [90, 80, 70], 0.01)
  along(a, b, sag, Math.floor(len / 0.42), (x, y, z, i) => {
    const c = saffron ? SAFFRON : PENNANT[(i + shift) % 7]
    for (const side of [1, -1]) {
      const k = m.n
      m.vert(x - dx, y, z - dz, -dz * side * 6, 0, dx * side * 6, 0, 0, L.PAINT, c)
      m.vert(x + dx, y, z + dz, -dz * side * 6, 0, dx * side * 6, 1, 0, L.PAINT, c)
      m.vert(x, y - 0.36, z, -dz * side * 6, 0, dx * side * 6, 0.5, 1, L.PAINT, c, 255, 90)
      if (side > 0) m.tri(k, k + 2, k + 1)
      else m.tri(k, k + 1, k + 2)
    }
  })
}

/** A four-sided bulb that glows after dark. */
/** A cane umbrella on a pole, as priests and barbers use on the ghats. */
export function parasol(m: MeshBuilder, x: number, y: number, z: number, r: number, c: Rgb) {
  m.bar([x, y, z], [x, y + 2.3, z], 0.028, TIMBER, L.WOOD)
  const p: [number, number][] = [
    [r, 0],
    [r * 0.62, 0.3],
    [0.001, 0.52]
  ]
  m.lathe(x, y + 1.95, z, p, 9, L.STRIPE, c)
  m.lathe(x, y + 1.95, z, [...p].reverse(), 9, L.STRIPE, shade(c, 0.6))
}

/** A clay lamp with a lit wick. */
export function diya(m: MeshBuilder, x: number, y: number, z: number) {
  m.box(x, y, z, 0.075, 0.045, 0.075, 1, 0, L.PAINT, [168, 84, 50], 1)
  bulb(m, x, y + 0.11, z, 0.065, 0.5, 0.44)
}

export function bulb(
  m: MeshBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  u: number,
  v: number
) {
  const i = m.n
  m.vert(x, y + r, z, 0, 1, 0, u, v, L.BANDS, WHITE)
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2
    m.vert(
      x + Math.cos(a) * r,
      y - r * 0.6,
      z + Math.sin(a) * r,
      Math.cos(a),
      -0.3,
      Math.sin(a),
      u,
      v,
      L.BANDS,
      WHITE
    )
  }
  for (let k = 0; k < 3; k++) m.tri(i, i + 1 + ((k + 1) % 3), i + 1 + k)
  m.tri(i + 1, i + 2, i + 3)
}

/**
 * Adds a warm pool of light, unless another lamp already lights the spot. Pools add up, so crowding them burns out the street.
 * The night map draws lamps cool where the whole part of x divides by four.
 */
export function glow(lamps: number[], x: number, y: number, z: number) {
  for (let i = 0; i < lamps.length; i += 3)
    if ((lamps[i] - x) ** 2 + (lamps[i + 2] - z) ** 2 < 130) return
  lamps.push(warm(x), y, z)
}

/** A bare bulb under a tin shade on a wall bracket. The spot's y is the height of the bracket. */
export function wallLamp(m: MeshBuilder, s: Spot, lamps: number[]) {
  const a = up(at(s, 0, 0), s.y)
  const [x, z] = at(s, 0, 0.7)
  m.bar(a, [x, s.y + 0.12, z], 0.018, DARK)
  m.lathe(
    x,
    s.y - 0.06,
    z,
    [
      [0.2, 0],
      [0.05, 0.14],
      [0.001, 0.15]
    ],
    6,
    L.PAINT,
    [70, 110, 96]
  )
  bulb(m, x, s.y - 0.1, z, 0.085, 0.5, 0.44)
  glow(lamps, x, s.y - 0.1, z)
}

/** A street lamp on a tapered concrete pole. It leans over the ground its spot faces. */
export function lampPole(m: MeshBuilder, s: Spot, lamps: number[], solid: Solid) {
  m.tube(s.x, s.y - 0.3, s.z, 0.1, 0.06, 6, 6, L.CONCRETE, [178, 172, 162])
  solid.box(s.x, s.y - 0.3, s.z, 0.12, 5, 0.12, 1, 0)
  const [x, z] = at(s, 0, 1.3)
  const y = s.y + 5.8
  m.bar([s.x, s.y + 5.3, s.z], [x, y, z], 0.03, DARK)
  m.box(x, y - 0.06, z, 0.13, 0.1, 0.32, s.dx, s.dz, L.PAINT, STEEL, 1, true, true)
  bulb(m, x, y - 0.1, z, 0.11, 0.5, 0.44)
  lamps.push(warm(x), y - 0.1, z)
}

/** A steel mast with six floodlights, as stands in the middle of squares and sports grounds. It lights 20 m in front of it. */
export function highMast(m: MeshBuilder, s: Spot, lamps: number[], solid: Solid) {
  const top = s.y + 13
  m.box(s.x, s.y - 0.4, s.z, 0.45, 0.75, 0.45, s.dx, s.dz, L.CONCRETE, [186, 180, 170], 1 / 2)
  solid.box(s.x, s.y - 0.4, s.z, 0.45, 6, 0.45, s.dx, s.dz)
  m.tube(s.x, s.y + 0.3, s.z, 0.17, 0.08, 12.9, 8, L.PAINT, STEEL)
  for (let k = 0; k < 6; k++) {
    const [c, n] = [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)]
    const [x, z] = [s.x + c * 0.85, s.z + n * 0.85]
    m.bar([s.x, top, s.z], [x, top, z], 0.03, STEEL)
    m.box(x, top - 0.22, z, 0.2, 0.2, 0.1, -n, c, L.PAINT, DARK, 1, true, true)
    bulb(m, x + c * 0.08, top - 0.26, z + n * 0.08, 0.17, 0.5, 0.44)
  }
  // Pools lie where the beams fall. Their height is lower than the mast, so roofs round the square stay dark.
  for (const [u, v] of [
    [0, 4],
    [-8, 12],
    [8, 12]
  ]) {
    const [x, z] = at(s, u, v)
    lamps.push(warm(x), s.y + 7, z)
  }
}

/** Moves a lamp off the parts of x that the night map draws cool. */
const warm = (x: number) => ((Math.floor(x) & 3) === 0 ? x + 1 : x)

/** Festival lights: warm bulbs, or coloured ones. */
export function lights(m: MeshBuilder, a: V3, b: V3, sag: number, coloured: boolean, gap = 1) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  wire(m, a, b, sag, [40, 44, 40], 0.008, 3)
  const [v0, v1] = bandV(coloured ? BAND.lights : BAND.bulb)
  along(a, b, sag, Math.max(2, Math.floor(len / gap)), (x, y, z, i) =>
    bulb(m, x, y - 0.06, z, 0.055, ((i % 8) + 0.5) / 8, (v0 + v1) / 2)
  )
}

/** A rope of marigolds hung in swags. */
export function toran(m: MeshBuilder, a: V3, b: V3, swags: number, thick = 0.1) {
  const [v0, v1] = bandV(BAND.garland)
  const p = (t: number): V3 => {
    const k = (t * swags) % 1
    const s = t >= 1 ? 0 : 4 * k * (1 - k)
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - s * thick * 3.2,
      a[2] + (b[2] - a[2]) * t
    ]
  }
  const n = swags * 3
  const len = Math.hypot(b[0] - a[0], b[2] - a[2])
  for (let i = 0; i < n; i++) {
    const q = p(i / n)
    const w = p((i + 1) / n)
    sheet(
      m,
      [[q[0], q[1] - thick, q[2]], [w[0], w[1] - thick, w[2]], w, q],
      [(i / n) * len, v0, ((i + 1) / n) * len, v1],
      L.BANDS,
      WHITE,
      [225, 225, 225]
    )
  }
  for (let i = 0; i <= swags; i++) {
    const t = i / swags
    const x = a[0] + (b[0] - a[0]) * t
    const y = a[1] + (b[1] - a[1]) * t
    const z = a[2] + (b[2] - a[2]) * t
    const ux = ((b[0] - a[0]) / len) * thick * 0.5
    const uz = ((b[2] - a[2]) / len) * thick * 0.5
    sheet(
      m,
      [
        [x - ux, y - thick * 4.5, z - uz],
        [x + ux, y - thick * 4.5, z + uz],
        [x + ux, y, z + uz],
        [x - ux, y, z - uz]
      ],
      [0, v0, 0.1, v1],
      L.BANDS,
      WHITE,
      [225, 225, 225]
    )
  }
}

/** Shade cloth slung between two walls. Corners a and b are on one side, c and d opposite. */
export function awningCloth(m: MeshBuilder, a: V3, b: V3, c: V3, d: V3, r: () => number) {
  const tone = r() < 0.35 ? hex('#3f8f5e') : pick(CLOTH, r())
  const layer = r() < 0.4 ? L.STRIPE : L.WHITE
  const mid = (p: V3, q: V3): V3 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.45, (p[2] + q[2]) / 2]
  const e = mid(a, d)
  const f = mid(b, c)
  // The underside glows as sun comes through the weave.
  const under = shade(tone, 0.85)
  sheet(m, [b, a, e, f], [0, 0, 1.6, 1], layer, tone, under)
  sheet(m, [f, e, d, c], [0, 1, 1.6, 2], layer, tone, under)
}

/** A spoked cart wheel standing in the plane of the spot's direction. */
function wheel(m: MeshBuilder, s: Spot, u: number, v: number, r: number) {
  const y = s.y + r
  const seg = 20
  const rim: Rgb = [52, 46, 42]
  const ring = (k: number, q: number): V3 => {
    const a = (k / seg) * Math.PI * 2
    return up(at(s, u + Math.cos(a) * q, v), y + Math.sin(a) * q)
  }
  for (let k = 0; k < seg; k++)
    sheet(
      m,
      [ring(k, r), ring(k + 1, r), ring(k + 1, r * 0.86), ring(k, r * 0.86)],
      [0, 0, 0.1, 0.1],
      L.PAINT,
      rim,
      rim
    )
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI
    const c = Math.cos(a) * r * 0.9
    const h = Math.sin(a) * r * 0.9
    const o = 0.016
    sheet(
      m,
      [
        up(at(s, u - c + h * o * 3, v), y - h - o),
        up(at(s, u + c + h * o * 3, v), y + h - o),
        up(at(s, u + c, v), y + h + o),
        up(at(s, u - c, v), y - h + o)
      ],
      [0, 0, 0.1, 0.1],
      L.PAINT,
      [120, 104, 86],
      [120, 104, 86]
    )
  }
}

/** A vendor's four-wheeled cart: fruit, vegetables, snacks, or cloth under an umbrella. side is the way the vendor stands. */
export function cart(m: MeshBuilder, s: Spot, r: () => number) {
  const deck = s.y + 0.8
  const paint = pick([hex('#c9a26c'), hex('#4f9a8f'), hex('#d8b34a'), hex('#b9563c')], r())
  m.box(s.x, deck - 0.09, s.z, 0.98, 0.09, 0.54, s.dx, s.dz, L.WOOD, paint, 1, true, true)
  for (const u of [-0.68, 0.68]) for (const v of [-0.47, 0.47]) wheel(m, s, u, v, 0.36)
  for (const v of [-0.47, 0.47]) {
    const a = at(s, -0.72, v)
    const b = at(s, 0.72, v)
    m.bar(up(a, s.y + 0.36), up(b, s.y + 0.36), 0.025, shade(paint, 0.6), L.WOOD)
  }
  const kind = r()
  const list =
    kind < 0.55
      ? [GOODS.tomato, GOODS.orange, GOODS.greens, GOODS.greens, GOODS.orange]
      : kind < 0.75
        ? [GOODS.packets, GOODS.cartons, GOODS.spice]
        : kind < 0.88
          ? [GOODS.marigold]
          : [GOODS.folded, GOODS.quilt]
  for (let i = 0; i < 4; i++)
    for (const v of [-0.24, 0.24]) {
      const [x, z] = at(s, -0.7 + i * 0.47, v)
      const g = pick(list, r())
      if (kind < 0.55 || (kind >= 0.75 && kind < 0.88))
        tub(m, x, deck, z, 0.2, 0.22, 0.05 + r() * 0.06, L.WOOD, TIMBER, g, 7)
      else crate(m, s, -0.7 + i * 0.47, v, deck, 0.21, 0.12 + r() * 0.2, 0.2, g, g)
    }
  if (r() < 0.75) {
    const c = pick(CLOTH, r())
    const [x, z] = at(s, 0, -0.1)
    m.bar([x, deck, z], [x, s.y + 2.35, z], 0.02, STEEL)
    for (const under of [false, true]) {
      const p: [number, number][] = [
        [1.25, 0],
        [0.75, 0.24],
        [0.001, 0.38]
      ]
      m.lathe(x, s.y + 2.05, z, under ? p.reverse() : p, 8, L.STRIPE, under ? shade(c, 0.6) : c)
    }
  } else toran(m, up(at(s, -0.98, 0.56), deck), up(at(s, 0.98, 0.56), deck), 4, 0.06)
}

/** A roadside tea stall: counter, stove, kettle, glasses, bench, and a tin roof. */
export function teaStall(m: MeshBuilder, s: Spot, r: () => number, solid?: Solid) {
  const c = pick([hex('#3f8f9a'), hex('#c8552e'), hex('#4f8f4c')], r())
  const [x, z] = at(s, 0, 0)
  m.box(x, s.y, z, 1.05, 0.86, 0.36, s.dx, s.dz, L.TIN, c, 1 / 2)
  const y = s.y + 0.86
  // Stove, kettle, and a pan of milk.
  const k = at(s, -0.62, 0.02)
  m.box(k[0], y, k[1], 0.2, 0.16, 0.2, s.dx, s.dz, L.PAINT, [60, 58, 56], 1)
  m.lathe(
    k[0],
    y + 0.16,
    k[1],
    [
      [0.15, 0],
      [0.16, 0.1],
      [0.07, 0.2],
      [0.03, 0.26]
    ],
    7,
    L.PAINT,
    [196, 198, 200]
  )
  m.bar(up(at(s, -0.5, 0.02), y + 0.24), up(at(s, -0.38, 0.02), y + 0.36), 0.018, [190, 192, 194])
  const p = at(s, -0.18, 0)
  tub(m, p[0], y, p[1], 0.14, 0.18, 0.12, L.PAINT, [170, 172, 174])
  for (let i = 0; i < 6; i++) {
    const g = at(s, 0.14 + (i % 3) * 0.1, -0.05 + Math.floor(i / 3) * 0.12)
    m.box(g[0], y, g[1], 0.028, 0.09, 0.028, s.dx, s.dz, L.PAINT, [186, 120, 66], 1)
  }
  crate(m, s, 0.74, 0, y, 0.24, 0.42, 0.18, GOODS.packets, GOODS.packets)
  for (const u of [-1.05, 1.05])
    for (const v of [-0.7, 0.75]) {
      const q = at(s, u, v)
      m.bar(up(q, s.y - 0.1), up(q, s.y + 2.25 + (v < 0 ? 0.3 : 0)), 0.03, TIMBER, L.WOOD)
    }
  const roof = (v: number, u: number, h: number) => up(at(s, u, v), s.y + h)
  sheet(
    m,
    [
      roof(0.95, 1.25, 2.2),
      roof(0.95, -1.25, 2.2),
      roof(-0.85, -1.25, 2.58),
      roof(-0.85, 1.25, 2.58)
    ],
    [0, 0, 1, 0.8],
    L.TIN,
    r() < 0.5 ? c : [190, 186, 178]
  )
  solid?.shade(
    roof(0.95, 1.25, 2.15),
    roof(0.95, -1.25, 2.15),
    roof(-0.85, -1.25, 2.55),
    roof(-0.85, 1.25, 2.55)
  )
  // "Chai Tapri" sits in slot 6 of the fourth sign sheet.
  const b0 = at(s, -0.95, 0.97)
  const b1 = at(s, 0.95, 0.97)
  panel(m, b0, b1, s.y + 1.88, s.y + 2.22, [0, 1 / 8 + 0.004, 1, 2 / 8 - 0.004], L.SIGN_3)
  bulb(m, ...up(at(s, 0.1, 0.4), s.y + 2.05), 0.07, 0.5, 0.44)
  table(m, s, 0, 1.25, 0.85, 0.42, 0.15)
  solid?.box(x, s.y, z, 1.05, 1.1, 0.4, s.dx, s.dz)
  const e = at(s, 0, 1.25)
  solid?.box(e[0], s.y, e[1], 0.85, 0.42, 0.15, s.dx, s.dz)
}

/** A small wayside shrine, painted saffron, with a flag, a garland, and a lamp. */
export function shrine(m: MeshBuilder, s: Spot, solid?: Solid) {
  const { x, y, z, dx, dz } = s
  m.box(x, y - 0.3, z, 0.62, 0.75, 0.5, dx, dz, L.MARBLE, [238, 230, 214], 1 / 2)
  const b = y + 0.45
  for (const u of [-0.4, 0.4]) {
    const p = at(s, u, 0)
    m.box(p[0], b, p[1], 0.08, 0.95, 0.34, dx, dz, L.WHITE, [246, 146, 60], 1)
  }
  const back = at(s, 0, -0.28)
  m.box(back[0], b, back[1], 0.4, 0.95, 0.05, dx, dz, L.WHITE, [240, 120, 44], 1)
  m.box(x, b + 0.95, z, 0.56, 0.1, 0.42, dx, dz, L.WHITE, [250, 236, 206], 1, true, true)
  // The stone inside stays plain: a vermilion boulder, as at any roadside shrine.
  m.lathe(
    x,
    b,
    z,
    [
      [0.17, 0],
      [0.18, 0.2],
      [0.001, 0.42]
    ],
    7,
    L.PAINT,
    [214, 74, 34]
  )
  m.lathe(
    x,
    b + 1.05,
    z,
    [
      [0.42, 0],
      [0.38, 0.35],
      [0.24, 0.7],
      [0.08, 0.92],
      [0.001, 1.02]
    ],
    4,
    L.WHITE,
    [250, 224, 176],
    0,
    Math.atan2(dz, dx) + Math.PI / 4
  )
  toran(m, up(at(s, -0.5, 0.44), b + 0.98), up(at(s, 0.5, 0.44), b + 0.98), 3, 0.07)
  bulb(m, ...up(at(s, 0, 0.3), b + 0.1), 0.06, 0.5, 0.44)
  const f = at(s, 0.5, -0.3)
  m.bar(up(f, b), up(f, b + 2.9), 0.02, TIMBER)
  pennon(m, f[0], b + 2.2, f[1], 0.75, 0.6, SAFFRON)
  solid?.box(x, y - 0.3, z, 0.62, 1.8, 0.5, dx, dz)
}

/** A triangular temple flag that ripples in the wind. */
export function pennon(
  m: MeshBuilder,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  c: Rgb
) {
  for (const side of [1, -1]) {
    const i = m.n
    m.vert(x, y, z, 0, 0, side, 0, 0, L.PAINT, c)
    m.vert(x, y + h, z, 0, 0, side, 0, 1, L.PAINT, c)
    m.vert(x + w, y + h * 0.5, z + 0.05, 0, 0, side, 1, 0.5, L.PAINT, c, 255, 255)
    if (side > 0) m.tri(i, i + 2, i + 1)
    else m.tri(i, i + 1, i + 2)
  }
}

/** Seats outside a shop or on a step: plastic chairs with a stool, or a plank bench. */
export function seats(m: MeshBuilder, s: Spot, half: number, r: () => number, solid?: Solid) {
  const c = pick(PLASTIC, r())
  if (r() < 0.55) {
    const n = Math.min(2, Math.floor(half / 0.3))
    for (let i = 0; i < n; i++) chair(m, s, (i - (n - 1) / 2) * 0.62, 0.36, c)
    const [x, z] = at(s, 0, 0.36)
    solid?.box(x, s.y, z, n * 0.3, 0.5, 0.22, s.dx, s.dz)
  } else {
    const w = Math.min(half, 0.9)
    table(m, s, 0, 0.22, w, 0.44, 0.17)
    const [x, z] = at(s, 0, 0.22)
    solid?.box(x, s.y, z, w, 0.44, 0.17, s.dx, s.dz)
  }
}

/** Electricity meters, a fuse box, and the loose cables that feed them. */
export function meters(m: MeshBuilder, s: Spot, top: number, r: () => number) {
  const n = 1 + Math.floor(r() * 3)
  for (let i = 0; i < n; i++) {
    const [x, z] = at(s, i * 0.26, 0.07)
    m.box(
      x,
      s.y + 1.45 + r() * 0.1,
      z,
      0.1,
      0.3,
      0.07,
      s.dx,
      s.dz,
      L.PAINT,
      i ? [158, 154, 144] : [92, 98, 104],
      1
    )
  }
  for (let i = 0; i <= n; i++) {
    const a = up(at(s, i * 0.22 - 0.1, 0.03), s.y + 1.7)
    const b = up(at(s, i * 0.22 - 0.1 + (r() - 0.5) * 0.5, 0.03), top)
    wire(m, a, b, 0, [38, 38, 40], 0.012, 1)
  }
}

/** A printed advert on a steel frame. a and b are its feet, and the picture faces outward from the line a to b. */
export function hoarding(
  m: MeshBuilder,
  a: Point,
  b: Point,
  y: number,
  legs: number,
  h: number,
  slot: number
) {
  const lean = 0.12
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const nx = ((b[1] - a[1]) / len) * lean
  const nz = (-(b[0] - a[0]) / len) * lean
  const y0 = y + legs
  const p: [V3, V3, V3, V3] = [
    [b[0], y0, b[1]],
    [a[0], y0, a[1]],
    [a[0] + nx, y0 + h, a[1] + nz],
    [b[0] + nx, y0 + h, b[1] + nz]
  ]
  const uv = corners(cellUv(slot, 2, 2))
  m.quad(p, uv, L.HOARD, WHITE)
  m.quad([p[1], p[0], p[3], p[2]], uv, L.TIN, [120, 118, 112])
  const n = Math.max(1, Math.round(len / 2.4))
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const x = a[0] + (b[0] - a[0]) * t - nx
    const z = a[1] + (b[1] - a[1]) * t - nz
    m.bar([x, y, z], [x + nx, y0 + h, z + nz], 0.045, [110, 96, 84])
    m.bar([x - nx * 9, y, z - nz * 9], [x, y0 + h * 0.55, z], 0.035, [110, 96, 84])
  }
}

/** A lattice mast with panel antennas, or a bare steel pylon. detail 0 keeps its outline for the middle distance. */
export function mast(
  m: MeshBuilder,
  x: number,
  y: number,
  z: number,
  h: number,
  detail: number,
  power = false
) {
  const w0 = h * 0.055 + 0.3
  const at4 = (i: number, t: number): V3 => {
    const w = w0 * (1 - t * 0.72)
    return [x + (i === 0 || i === 3 ? -w : w), y + h * t, z + (i < 2 ? -w : w)]
  }
  const n = detail ? Math.round(h / 2.6) : 3
  for (let i = 0; i < 4; i++) {
    m.bar(at4(i, 0), at4(i, 1), 0.06, power ? STEEL : [196, 70, 52])
    for (let k = 0; k < n; k++) {
      const t0 = k / n
      const t1 = (k + 1) / n
      const c: Rgb = power ? STEEL : k % 2 ? [222, 220, 214] : [196, 70, 52]
      const j = (i + 1) % 4
      wire(m, k % 2 ? at4(i, t0) : at4(j, t0), k % 2 ? at4(j, t1) : at4(i, t1), 0, c, 0.035, 1)
      if (detail) wire(m, at4(i, t1), at4(j, t1), 0, c, 0.035, 1)
    }
  }
  if (power) return
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const q = w0 * 0.3 + 0.35
    m.box(
      x + Math.cos(a) * q,
      y + h * (i % 2 ? 0.9 : 0.78),
      z + Math.sin(a) * q,
      0.08,
      1.7,
      0.16,
      Math.cos(a),
      Math.sin(a),
      L.PAINT,
      [232, 232, 228],
      1
    )
  }
}

/** A city bus stop with a bench, a lit name board, and an advert on its end wall. */
export function shelter(m: MeshBuilder, s: Spot, r: () => number, solid?: Solid) {
  const w = 2.1
  for (const u of [-w, 0, w])
    for (const v of [-0.55, 0.55]) {
      if (v > 0 && u === 0) continue
      const q = at(s, u, v)
      m.box(q[0], s.y - 0.2, q[1], 0.05, 2.7, 0.05, s.dx, s.dz, L.PAINT, STEEL, 1, false)
      solid?.box(q[0], s.y, q[1], 0.08, 2.4, 0.08, s.dx, s.dz)
    }
  m.box(
    s.x,
    s.y + 2.5,
    s.z,
    w + 0.25,
    0.12,
    0.95,
    s.dx,
    s.dz,
    L.PAINT,
    [38, 84, 148],
    1 / 3,
    true,
    true
  )
  const b0 = at(s, -w * 0.62, 0.97)
  const b1 = at(s, w * 0.62, 0.97)
  panel(m, b0, b1, s.y + 2.42, s.y + 3.06, cellUv(13, 2, 8), L.BOARD)
  panel(m, b1, b0, s.y + 2.42, s.y + 3.06, [0, 0, 1, 0.3], L.PAINT, [38, 84, 148])
  sheet(
    m,
    [
      up(at(s, w - 0.1, -0.52), s.y + 0.5),
      up(at(s, -w + 0.1, -0.52), s.y + 0.5),
      up(at(s, -w + 0.1, -0.52), s.y + 2.1),
      up(at(s, w - 0.1, -0.52), s.y + 2.1)
    ],
    [0, 0, 1, 0.6],
    L.PAINT,
    [168, 192, 196]
  )
  const slot = Math.floor(r() * 4)
  sheet(
    m,
    [
      up(at(s, w, 0.55), s.y + 0.4),
      up(at(s, w, -0.55), s.y + 0.4),
      up(at(s, w, -0.55), s.y + 2.2),
      up(at(s, w, 0.55), s.y + 2.2)
    ],
    cellUv(slot, 2, 2),
    L.HOARD,
    WHITE,
    WHITE
  )
  table(m, s, -0.2, -0.22, 1.5, 0.45, 0.17, [190, 194, 196], L.PAINT)
  const e = at(s, 0, -0.35)
  solid?.box(e[0], s.y, e[1], w, 0.5, 0.25, s.dx, s.dz)
}

/** A filling station: canopy on columns, pumps, a price board, and an office. The spot faces the road. */
export function pumps(m: MeshBuilder, s: Spot, lamps: number[], solid: Solid) {
  const { y, dx, dz } = s
  const [w, d] = [7.5, 4.6]
  m.box(s.x, y - 0.5, s.z, w + 2.5, 0.53, d + 2, dx, dz, L.CONCRETE, [212, 208, 200], 1 / 3)
  const top = y + 5
  m.box(s.x, top, s.z, w, 0.12, d, dx, dz, L.WHITE, [212, 212, 206], 1 / 3, true, true)
  const c = [at(s, -w, d), at(s, w, d), at(s, w, -d), at(s, -w, -d)]
  for (let i = 0; i < 4; i++) {
    const a = c[i]
    const b = c[(i + 1) % 4]
    const n = i % 2 ? 2 : 3
    for (let k = 0; k < n; k++) {
      const p = (t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      panel(m, p(k / n), p((k + 1) / n), top - 0.1, top + 0.95, cellUv(14, 2, 8), L.BOARD)
    }
  }
  m.box(s.x, top + 0.8, s.z, w - 0.05, 0.12, d - 0.05, dx, dz, L.TIN, [200, 200, 196], 1 / 3)
  for (const u of [-4.2, 4.2]) {
    const [x, z] = at(s, u, 0)
    m.box(x, y, z, 0.28, 5, 0.28, dx, dz, L.WHITE, [232, 232, 228], 1 / 3, false)
    solid.box(x, y, z, 0.3, 5, 0.3, dx, dz)
  }
  for (const u of [-2.2, 2.2]) {
    const [x, z] = at(s, u, 0)
    m.box(x, y, z, 1.4, 0.18, 0.55, dx, dz, L.PAINT, [232, 184, 40], 1)
    m.box(x, y + 0.18, z, 0.5, 1.5, 0.3, dx, dz, L.PAINT, [226, 226, 222], 1)
    m.box(x, y + 1.4, z, 0.52, 0.34, 0.32, dx, dz, L.PAINT, [204, 48, 34], 1)
    for (const v of [0.31, -0.31]) {
      const p = at(s, u - 0.32, v)
      const q = at(s, u + 0.32, v)
      const t: Uv = [0.02, 0.9, 0.12, 0.98]
      if (v > 0) panel(m, p, q, y + 1, y + 1.34, t, L.PAINT, [34, 44, 40])
      else panel(m, q, p, y + 1, y + 1.34, t, L.PAINT, [34, 44, 40])
    }
    wire(
      m,
      up(at(s, u + 0.52, 0.1), y + 1.3),
      up(at(s, u + 0.62, 0.3), y + 1.1),
      0.5,
      [26, 26, 26],
      0.025,
      5
    )
    solid.box(x, y, z, 1.3, 1.6, 0.5, dx, dz)
    const [lx, lz] = at(s, u, 1.6)
    glow(lamps, lx, top - 0.1, lz)
    const h = at(s, u, 0)
    m.box(h[0], top - 0.06, h[1], 1.1, 0.05, 0.4, dx, dz, L.OF_GLASS, WHITE, 1, false, true)
  }
  const o = at(s, 0, -d - 0.4)
  m.box(o[0], y, o[1], 3.4, 3.2, 1.6, dx, dz, L.SH_GLASS, WHITE, 1 / 3.2)
  solid.box(o[0], y, o[1], 3.4, 3.2, 1.6, dx, dz)
  const t = at(s, w + 1.6, d + 0.8)
  m.box(t[0], y, t[1], 0.75, 4.4, 0.14, dx, dz, L.PAINT, [204, 48, 34], 1)
  const [a, b] = [at(s, w + 0.85, d + 0.95), at(s, w + 2.35, d + 0.95)]
  panel(m, a, b, y + 3.5, y + 4.1, cellUv(14, 2, 8), L.BOARD)
  solid.box(t[0], y, t[1], 0.75, 4, 0.2, dx, dz)
}

/** A clinker-built rowing boat, or a covered tourist boat when long. y is the water level. */
export function boat(m: MeshBuilder, s: Spot, long: boolean, r: () => number, solid?: Solid) {
  const [hl, hw, h] = long ? [3.6, 1.05, 0.75] : [2.1, 0.62, 0.5]
  const c = pick(
    [hex('#d8dfe0'), hex('#c8452e'), hex('#2f7f9a'), hex('#e0b23a'), hex('#4f8a5a')],
    r()
  )
  const n = 6
  const y = s.y
  const ring = (i: number) => {
    const t = (i / n) * 2 - 1
    const w = hw * Math.sqrt(Math.max(0.02, 1 - Math.abs(t) ** 2.6))
    const rise = Math.abs(t) ** 3 * 0.28
    return {
      l: up(at(s, t * hl, w), y + h * 0.62 + rise),
      r: up(at(s, t * hl, -w), y + h * 0.62 + rise),
      lb: up(at(s, t * hl * 0.9, w * 0.62), y - h * 0.38),
      rb: up(at(s, t * hl * 0.9, -w * 0.62), y - h * 0.38),
      u: i / 2
    }
  }
  const inner = shade(TIMBER, 0.85)
  for (let i = 0; i < n; i++) {
    const a = ring(i)
    const b = ring(i + 1)
    const uv: Uv = [a.u, 0, b.u, 0.35]
    sheet(m, [b.lb, a.lb, a.l, b.l], uv, L.WOOD, c, inner)
    sheet(m, [a.rb, b.rb, b.r, a.r], uv, L.WOOD, c, inner)
    // Floorboards above the waterline hide the lake inside.
    const f = (p: V3): V3 => [p[0], y + 0.08, p[2]]
    m.quad([f(a.rb), f(b.rb), f(b.lb), f(a.lb)], corners(uv), L.WOOD, inner)
  }
  for (const u of long ? [-2, -1, 0, 1, 2] : [-0.8, 0.6]) {
    const [x, z] = at(s, u, 0)
    m.box(x, y + h * 0.4, z, 0.13, 0.05, hw * 0.85, s.dx, s.dz, L.WOOD, TIMBER, 1, true, true)
  }
  if (long) {
    const roof = y + 2.3
    for (const u of [-2.4, 0, 2.4])
      for (const v of [-hw * 0.8, hw * 0.8]) {
        const p = at(s, u, v)
        m.bar(up(p, y + 0.4), up(p, roof), 0.025, [230, 230, 226])
      }
    const t = pick(CLOTH, r())
    m.box(s.x, roof, s.z, 2.75, 0.07, hw * 0.98, s.dx, s.dz, L.STRIPE, t, 1 / 2, true, true)
    for (const v of [1, -1]) {
      const a = at(s, -2.75 * v, hw * v)
      const b = at(s, 2.75 * v, hw * v)
      panel(
        m,
        a,
        b,
        roof - 0.22,
        roof + 0.02,
        [0, bandV(BAND.zari)[0], 3, bandV(BAND.zari)[1]],
        L.BANDS
      )
    }
  } else {
    const a = at(s, -0.9, 0.2)
    const b = at(s, 1.3, -0.3)
    m.bar(up(a, y + h * 0.5), up(b, y + h * 0.62), 0.022, TIMBER, L.WOOD)
  }
  solid?.box(s.x, y - 0.5, s.z, hl * 0.86, h + 0.35, hw * 0.8, s.dx, s.dz)
}

/** A weathered boulder. */
export function boulder(
  m: MeshBuilder,
  x: number,
  y: number,
  z: number,
  s: number,
  r: () => number
) {
  const c: Rgb = [178 + r() * 40, 168 + r() * 34, 150 + r() * 28]
  m.lathe(
    x,
    y - s * 0.35,
    z,
    [
      [s * (0.8 + r() * 0.3), 0],
      [s * (0.75 + r() * 0.35), s * (0.35 + r() * 0.2)],
      [s * (0.35 + r() * 0.3), s * (0.75 + r() * 0.3)],
      [0.001, s * (0.95 + r() * 0.35)]
    ],
    6,
    L.ROCK,
    c,
    r() * 0.35,
    r() * 6
  )
}

/** A stack of fodder, thatched to a point and roped. */
export function haystack(
  m: MeshBuilder,
  x: number,
  y: number,
  z: number,
  s: number,
  solid?: Solid
) {
  m.lathe(
    x,
    y - 0.2,
    z,
    [
      [s * 0.85, 0],
      [s, s * 0.8],
      [s * 0.82, s * 1.25],
      [s * 0.3, s * 1.9],
      [0.001, s * 2.15]
    ],
    9,
    L.GRASS,
    [255, 226, 160]
  )
  solid?.box(x, y, z, s * 0.75, s * 1.6, s * 0.75, 1, 0)
}

/** An open farm well with a parapet, a pulley frame, and a trough. */
export function well(m: MeshBuilder, x: number, y: number, z: number, solid: Solid) {
  const stone: Rgb = [214, 200, 174]
  m.lathe(
    x,
    y - 0.6,
    z,
    [
      [1.7, 0],
      [1.7, 1.4],
      [1.35, 1.4],
      [1.35, 0.5]
    ],
    12,
    L.RUBBLE,
    stone
  )
  m.lathe(
    x,
    y - 0.05,
    z,
    [
      [1.36, 0],
      [0.001, 0]
    ],
    12,
    L.PAINT,
    [26, 34, 32]
  )
  for (const u of [-1.5, 1.5]) m.box(x + u, y, z, 0.12, 2.5, 0.12, 1, 0, L.WOOD, TIMBER, 1)
  m.bar([x - 1.6, y + 2.4, z], [x + 1.6, y + 2.4, z], 0.07, TIMBER, L.WOOD)
  m.tube(x, y + 2.28, z, 0.15, 0.15, 0.24, 8, L.PAINT, DARK)
  m.bar([x, y + 2.3, z], [x, y + 0.2, z], 0.015, [200, 184, 140])
  solid.box(x, y, z, 1.6, 0.8, 1.6, 1, 0)
  m.box(x + 3, y - 0.2, z, 1.1, 0.65, 0.4, 1, 0, L.CONCRETE, stone, 1 / 2)
  solid.box(x + 3, y, z, 1.1, 0.5, 0.4, 1, 0)
}

/** Lily pads and pink lotus flowers that float at height y. */
export function lotus(
  m: MeshBuilder,
  x: number,
  y: number,
  z: number,
  spread: number,
  n: number,
  r: () => number
) {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * spread
    const px = x + Math.cos(a) * d
    const pz = z + Math.sin(a) * d
    const s = 0.22 + r() * 0.34
    const c: Rgb = [78 + r() * 40, 122 + r() * 36, 58 + r() * 24]
    const k = m.n
    m.vert(px, y, pz, 0, 1, 0, 0.5, 0.5, L.PAINT, shade(c, 0.8))
    for (let q = 0; q < 7; q++) {
      const t = (q / 6.4) * Math.PI * 2 + a
      m.vert(
        px + Math.cos(t) * s,
        y + 0.015,
        pz + Math.sin(t) * s,
        0,
        1,
        0,
        0.5 + Math.cos(t) * 0.2,
        0.5 + Math.sin(t) * 0.2,
        L.PAINT,
        c
      )
    }
    for (let q = 1; q < 7; q++) m.tri(k, k + q + 1, k + q)
    if (r() < 0.12)
      m.lathe(
        px,
        y + 0.05,
        pz,
        [
          [0.05, 0],
          [0.16, 0.14],
          [0.02, 0.2]
        ],
        6,
        L.PAINT,
        [240, 130, 175],
        0.35
      )
  }
}
