import { BUILDING, type Building, type Point } from './data'
import { L } from './layers'
import { hex, type MeshBuilder, type Rgb, shade, WHITE } from './mesh'
import { hash, pick, random } from './rand'

export const FLOOR = 3.15

/** Old-city walls: limewash whites and creams, with the odd pastel. */
const OLD = [
  '#ffffff',
  '#fbf8f0',
  '#fdfcf8',
  '#f6f1e4',
  '#f8f5ee',
  '#ffffff',
  '#f1e7d3',
  '#eadfc8',
  '#f9f6ef',
  '#e4eaec',
  '#f0e2d4',
  '#fcfaf4',
  '#e9dcc0',
  '#f7f3ea',
  '#ffffff'
].map(hex)
/** Newer suburbs: bright distemper colours. */
const NEW = [
  '#f7f4ec',
  '#f2e8d5',
  '#eedfc9',
  '#e2cfb4',
  '#dfe9dc',
  '#d5e4ea',
  '#f0cfc0',
  '#e9e2f0',
  '#efe5bf',
  '#eceae4',
  '#dcc2ae',
  '#cfdcc6',
  '#ffffff',
  '#e7d7c4',
  '#c9d6df'
].map(hex)
const VILLAGE = ['#efe6d2', '#d8c19a', '#cfe0e6', '#e6d3b0', '#bfa27a', '#f3efe4', '#c8d8c0'].map(
  hex
)
const TRIM = ['#8c3b2c', '#5a6f7c', '#b98a3e', '#7a4f3a', '#3f6e63', '#9a5a6a', '#c26a3a'].map(hex)
const CLOTH = [
  '#d9482b',
  '#e8a02c',
  '#2f7fb0',
  '#3b8f57',
  '#c23b6b',
  '#f1ead8',
  '#7c4aa0',
  '#1c8f8a'
].map(hex)
const STONE = hex('#e9d9b4')
const SHOPS = [
  L.SH_SPICE,
  L.SH_KIRANA,
  L.SH_CRAFT,
  L.SH_SHUT_A,
  L.SH_BANGLES,
  L.SH_SHOWROOM,
  L.SH_KIRANA,
  L.SH_SHUT_B,
  L.SH_SHOES,
  L.SH_BAGS,
  L.SH_CLOTH,
  L.SH_PUPPETS
]
const MURALS = [L.HV_MURAL, L.HV_MURAL_B, L.HV_MURAL_C]
const SIGN_LAYERS = [L.SIGN_0, L.SIGN_1, L.SIGN_2, L.SIGN_3, L.SIGN_4, L.SIGN_5]

export interface BuildContext {
  m: MeshBuilder
  /** Ground height at a point. */
  ground: (x: number, z: number) => number
  /** True when a point lies inside some building. */
  covered: (x: number, z: number, self: Building) => boolean
}

interface Shape {
  b: Building
  y: number
  top: number
  floors: number
  wall: Rgb
  r: () => number
}

const lerp = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t
]

/** Total height above the front step, shared with collision and distant versions. */
export function buildingHeight(b: Building) {
  if (b.type === BUILDING.industrial) return 5.5 + b.floors * 1.6 + hash(b.seed) * 2
  if (b.type === BUILDING.village) return 2.9 * b.floors
  if (b.type === BUILDING.temple) return 4
  if (b.type === BUILDING.mosque) return 6
  return b.floors * FLOOR
}

/** Colour of the walls, shared by near and distant versions. */
export function wallColor(b: Building): Rgb {
  const r = hash(b.seed, 3)
  if (b.type <= BUILDING.haveli) return pick(OLD, r)
  if (b.type === BUILDING.village) return pick(VILLAGE, r)
  if (b.type === BUILDING.institution)
    return pick([hex('#f0e3c6'), hex('#e6c9a0'), hex('#f5f1e6'), hex('#e0b694')], r)
  if (b.type === BUILDING.industrial)
    return pick([hex('#c9d2d6'), hex('#b8c7cf'), hex('#d8d2c2'), hex('#9fb3bd')], r)
  if (b.type >= BUILDING.temple) return WHITE
  return pick(NEW, r)
}

/** The street-facing base height: the lowest corner of the front wall. */
export function baseHeight(b: Building, ground: (x: number, z: number) => number) {
  const p = b.pts
  if (b.front < p.length) {
    const a = p[b.front]
    const c = p[(b.front + 1) % p.length]
    return (
      Math.min(
        ground(a[0], a[1]),
        ground(c[0], c[1]),
        ground((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
      ) + 0.12
    )
  }
  let y = Number.POSITIVE_INFINITY
  for (const [x, z] of p) y = Math.min(y, ground(x, z))
  return y + 0.1
}

/** The upper-storey texture layer used across a whole building when it is far away. */
export function facadeLayer(b: Building) {
  const r = hash(b.seed, 5)
  switch (b.type) {
    case BUILDING.oldHouse:
    case BUILDING.oldShop:
      return r < 0.3
        ? L.HV_WIN
        : r < 0.5
          ? L.HV_WIN_SHUT
          : r < 0.62
            ? L.HV_PAIR
            : r < 0.82
              ? L.MD_WIN
              : L.MD_WIN_B
    case BUILDING.haveli:
      return r < 0.35 ? L.HV_WIN : r < 0.6 ? L.HV_PAIR : r < 0.8 ? L.HV_WIN_SHUT : L.HV_ARCADE
    case BUILDING.house:
      return r < 0.35 ? L.MD_WIN : r < 0.6 ? L.MD_WIN_B : r < 0.85 ? L.MD_SLIDE : L.MD_BALC
    case BUILDING.shop:
      return r < 0.4 ? L.MD_SLIDE : r < 0.7 ? L.OF_STRIP : L.MD_WIN
    case BUILDING.apartment:
      return r < 0.7 ? L.AP_WIN : L.MD_SLIDE
    case BUILDING.office:
      return r < 0.6 ? L.OF_GLASS : L.OF_STRIP
    case BUILDING.industrial:
      return r < 0.6 ? L.TIN : L.IND_WIN
    case BUILDING.institution:
      return r < 0.5 ? L.MD_SLIDE : L.MD_WIN
    default:
      return L.MD_WIN
  }
}

/** Builds one detailed building. */
export function addBuilding(c: BuildContext, b: Building) {
  c.m.seed = b.seed & 255
  const y = baseHeight(b, c.ground)
  const s: Shape = {
    b,
    y,
    top: y + buildingHeight(b),
    floors: b.floors,
    wall: wallColor(b),
    r: random(b.seed * 7919 + 13)
  }
  if (b.type === BUILDING.temple) return temple(c, s)
  if (b.type === BUILDING.mosque) return mosque(c, s)
  if (b.type === BUILDING.industrial) return shed(c, s)
  if (b.type === BUILDING.village) return hut(c, s)
  walls(c, s)
  roof(c, s)
}

function longest(p: readonly Point[]) {
  let best = 0
  let at = 0
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length]
    const l = Math.hypot(q[0] - p[i][0], q[1] - p[i][1])
    if (l > best) {
      best = l
      at = i
    }
  }
  return at
}

function walls(c: BuildContext, s: Shape) {
  const { m } = c
  const { b, y, top, floors, wall } = s
  const p = b.pts
  const front = b.front < p.length ? b.front : longest(p)
  const main = facadeLayer(b)
  const old = b.type <= BUILDING.haveli
  const shop = b.type === BUILDING.oldShop || b.type === BUILDING.shop || b.type === BUILDING.office
  const trim = pick(TRIM, s.r())
  const second = s.r() < 0.4 ? main : facadeLayer({ ...b, seed: b.seed + 17 })
  for (let i = 0; i < p.length; i++) {
    const a = p[i]
    const d = p[(i + 1) % p.length]
    const len = Math.hypot(d[0] - a[0], d[1] - a[1])
    if (len < 0.2) continue
    const nx = (d[1] - a[1]) / len
    const nz = -(d[0] - a[0]) / len
    const mx = (a[0] + d[0]) / 2
    const mz = (a[1] + d[1]) / 2
    const low = Math.min(c.ground(a[0], a[1]), c.ground(d[0], d[1])) - 0.8
    const isFront = i === front
    if (low < y)
      m.wall(
        a[0],
        a[1],
        d[0],
        d[1],
        low,
        y,
        0,
        len / 3,
        0,
        (y - low) / 3,
        old ? L.RUBBLE : L.CONCRETE,
        old ? STONE : [205, 200, 190],
        150
      )
    const hidden = !isFront && c.covered(mx + nx * 1.2, mz + nz * 1.2, b)
    const bays = Math.max(1, Math.round(len / (b.type === BUILDING.office ? 3.4 : 2.9)))
    if (
      !hidden &&
      !isFront &&
      len > 5.5 &&
      floors > 1 &&
      b.type <= BUILDING.apartment &&
      s.r() < 0.4
    ) {
      // A blank side wall with a painted advert.
      m.wall(a[0], a[1], d[0], d[1], y, top, 0, len / 3, 0, floors, L.PLASTER, wall, 180)
      advert(m, a, d, len, nx, nz, y, s.r)
      continue
    }
    if (hidden || (!isFront && len < 2.2)) {
      m.wall(
        a[0],
        a[1],
        d[0],
        d[1],
        y,
        top,
        0,
        len / 3,
        0,
        floors,
        old ? L.PLASTER_WORN : L.PLASTER,
        wall,
        190
      )
      continue
    }
    if (!isFront) {
      // Side walls: plain bays with some windows.
      const plain = s.r() < 0.72 ? L.PLASTER : old ? L.HV_BLANK : L.MD_BLANK
      const layer = b.type >= BUILDING.apartment || s.r() < 0.78 ? main : plain
      m.wall(
        a[0],
        a[1],
        d[0],
        d[1],
        y,
        y + FLOOR,
        0,
        bays,
        0,
        1,
        b.type >= BUILDING.apartment ? main : plain,
        wall,
        170
      )
      if (floors > 1)
        m.wall(a[0], a[1], d[0], d[1], y + FLOOR, top, 0, bays, 0, floors - 1, layer, wall)
      continue
    }
    // Ground floor, one quad per bay.
    const doorBay = Math.floor(s.r() * bays)
    for (let k = 0; k < bays; k++) {
      const u = lerp(a, d, k / bays)
      const w = lerp(a, d, (k + 1) / bays)
      let layer: number
      if (shop)
        layer =
          s.r() < 0.06
            ? L.MD_DOOR
            : b.type === BUILDING.office && s.r() < 0.6
              ? L.SH_SHOWROOM
              : pick(SHOPS, s.r())
      else if (old)
        layer =
          k === doorBay
            ? L.HV_DOOR
            : s.r() < 0.12
              ? pick(MURALS, s.r())
              : s.r() < 0.5
                ? L.HV_WIN_SHUT
                : L.HV_BLANK
      else if (b.type === BUILDING.institution) layer = k === doorBay ? L.MD_DOOR : main
      else
        layer =
          k === doorBay
            ? L.MD_DOOR
            : s.r() < 0.55
              ? L.MD_WIN
              : s.r() < 0.4
                ? L.SH_SHUT_A
                : L.MD_BLANK
      m.wall(u[0], u[1], w[0], w[1], y, y + FLOOR, 0, 1, 0, 1, layer, wall, 175)
    }
    if (floors > 1) {
      const arcadeTop = b.type === BUILDING.haveli || (old && s.r() < 0.16)
      const upTo = floors - (arcadeTop && floors > 2 ? 1 : 0)
      if (s.r() < 0.5 && bays > 1) {
        for (let k = 0; k < bays; k++) {
          const u = lerp(a, d, k / bays)
          const w = lerp(a, d, (k + 1) / bays)
          m.wall(
            u[0],
            u[1],
            w[0],
            w[1],
            y + FLOOR,
            y + upTo * FLOOR,
            0,
            1,
            0,
            upTo - 1,
            k % 2 ? second : main,
            wall
          )
        }
      } else
        m.wall(
          a[0],
          a[1],
          d[0],
          d[1],
          y + FLOOR,
          y + upTo * FLOOR,
          0,
          bays,
          0,
          upTo - 1,
          main,
          wall
        )
      if (upTo < floors)
        m.wall(a[0], a[1], d[0], d[1], y + upTo * FLOOR, top, 0, bays, 0, 1, L.HV_ARCADE, wall)
    }
    const f: Front = { a, d, len, nx, nz, dx: (d[0] - a[0]) / len, dz: (d[1] - a[1]) / len, bays }
    if (shop) shopFront(c, s, f)
    ledges(c, s, f, old ? wall : s.r() < 0.5 ? trim : shade(wall, 0.92))
    if (old) jharokhas(c, s, f)
    else if (b.type === BUILDING.house || b.type === BUILDING.apartment) balconies(c, s, f, trim)
    if (b.type === BUILDING.house && b.setback > 2.2 && b.setback < 9) compound(c, s, f)
  }
}

/** Paints one of the wall adverts onto a blank wall. */
function advert(
  m: MeshBuilder,
  a: Point,
  d: Point,
  len: number,
  nx: number,
  nz: number,
  y: number,
  r: () => number
) {
  const w = Math.min(4.6, len - 1) / 2
  const mid = 0.5 + (r() - 0.5) * (1 - (w * 2 + 0.6) / len)
  const at = (t: number): Point => [
    a[0] + (d[0] - a[0]) * t + nx * 0.02,
    a[1] + (d[1] - a[1]) * t + nz * 0.02
  ]
  const p = at(mid - w / len)
  const q = at(mid + w / len)
  const slot = Math.floor(r() * 4)
  const u = (slot % 2) / 2
  const v = slot < 2 ? 0.5 : 0
  const low = y + 1.1 + r() * 1.4
  m.wall(
    p[0],
    p[1],
    q[0],
    q[1],
    low,
    low + w * 1.7,
    u + 0.004,
    u + 0.496,
    v + 0.004,
    v + 0.496,
    r() < 0.5 ? L.AD_A : L.AD_B,
    WHITE
  )
}

interface Front {
  a: Point
  d: Point
  len: number
  nx: number
  nz: number
  /** Direction along the wall from a to d. */
  dx: number
  dz: number
  bays: number
}

/** A point on the front wall: t metres from corner a, out metres in front. */
const on = (f: Front, t: number, out: number): Point => [
  f.a[0] + f.dx * t + f.nx * out,
  f.a[1] + f.dz * t + f.nz * out
]

/** Projecting sunshades at each floor line. */
function ledges(c: BuildContext, s: Shape, f: Front, col: Rgb) {
  const depth = s.b.type <= BUILDING.haveli ? 0.38 : 0.55
  for (let k = 1; k <= s.floors; k++) {
    if (k < s.floors && s.r() < 0.3) continue
    const y = s.y + k * FLOOR - 0.06
    const [x, z] = on(f, f.len / 2, depth / 2)
    c.m.box(x, y, z, f.len / 2, 0.1, depth / 2, f.dx, f.dz, L.WHITE, col, 1 / 3, true, true)
  }
}

/** Overhanging carved balcony windows on brackets, some with a small dome. */
function jharokhas(c: BuildContext, s: Shape, f: Front) {
  const { m } = c
  const haveli = s.b.type === BUILDING.haveli
  if (s.floors < 2 || f.len < 3 || (!haveli && s.r() > 0.42)) return
  const n = haveli ? Math.min(3, Math.max(1, Math.floor(f.len / 5))) : 1
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * f.len
    const w = Math.min(f.len / n - 0.5, haveli ? 2.6 : 2.0) / 2
    if (w < 0.5) continue
    const k = 1 + Math.floor(s.r() * (s.floors - 1))
    const y = s.y + k * FLOOR + 0.1
    const deep = 0.42
    const col = shade(s.wall, 1.02)
    const [x, z] = on(f, t, deep)
    m.box(x, y, z, w, 2.55, deep, f.dx, f.dz, L.HV_ARCADE, col, 1, true, true)
    // The box above gets the arcade on every face; brackets carry it.
    for (const q of [-0.8, 0, 0.8]) {
      const [bx, bz] = on(f, t + q * w, deep * 0.7)
      m.box(bx, y - 0.55, bz, 0.09, 0.55, deep * 0.7, f.dx, f.dz, L.WHITE, col, 1, false, true)
    }
    const [ex, ez] = on(f, t, deep + 0.05)
    m.box(ex, y + 2.55, ez, w + 0.28, 0.1, deep + 0.33, f.dx, f.dz, L.WHITE, col, 1, true, true)
    if (haveli || s.r() < 0.4) m.dome(ex, y + 2.64, ez, Math.min(w * 0.82, deep + 0.15), col, 12)
  }
}

/** Projecting slabs with solid or railed parapets. */
function balconies(c: BuildContext, s: Shape, f: Front, trim: Rgb) {
  const { m } = c
  const flat = s.b.type === BUILDING.apartment
  if (!flat && s.r() > 0.68) return
  const out = 1.15
  const solid = s.r() < 0.55
  const spans: [number, number][] =
    flat && f.bays > 3
      ? [
          [0.08, 0.34],
          [0.66, 0.92]
        ]
      : [[0.05, s.r() < 0.5 ? 0.95 : 0.6]]
  for (let k = 1; k < s.floors; k++)
    for (const [u, v] of spans) {
      const w = ((v - u) * f.len) / 2
      if (w < 0.7) continue
      const t = ((u + v) / 2) * f.len
      const y = s.y + k * FLOOR
      const [x, z] = on(f, t, out / 2)
      m.box(
        x,
        y - 0.12,
        z,
        w,
        0.14,
        out / 2,
        f.dx,
        f.dz,
        L.CONCRETE,
        [228, 224, 214],
        1 / 3,
        true,
        true
      )
      const [rx, rz] = on(f, t, out - 0.05)
      if (solid) {
        m.box(rx, y, rz, w, 0.92, 0.05, f.dx, f.dz, L.PLASTER, k % 2 ? trim : s.wall, 1 / 3)
        for (const e of [-1, 1]) {
          const [sx, sz] = on(f, t + e * (w - 0.05), out / 2)
          m.box(sx, y, sz, 0.05, 0.92, out / 2, f.dx, f.dz, L.PLASTER, s.wall, 1 / 3)
        }
      } else {
        const steel: Rgb = [196, 200, 202]
        const [p0, p1] = [on(f, t - w, out - 0.05), on(f, t + w, out - 0.05)]
        for (const h of [0.3, 0.62, 0.95])
          m.bar([p0[0], y + h, p0[1]], [p1[0], y + h, p1[1]], 0.02, steel)
        for (let q = 0; q <= 4; q++) {
          const r = lerp(p0, p1, q / 4)
          m.bar([r[0], y, r[1]], [r[0], y + 0.95, r[1]], 0.025, steel)
        }
      }
      if (s.r() < 0.25)
        laundry(m, on(f, t - w * 0.8, out - 0.15), on(f, t + w * 0.8, out - 0.15), y + 1.75, s.r)
    }
}

/** Clothes drying on a line. */
function laundry(m: MeshBuilder, a: Point, b: Point, y: number, r: () => number) {
  m.bar([a[0], y, a[1]], [b[0], y, b[1]], 0.012, [70, 70, 70])
  const n = 3 + Math.floor(r() * 3)
  for (let i = 0; i < n; i++) {
    const p = lerp(a, b, (i + 0.2) / n)
    const q = lerp(a, b, (i + 0.75) / n)
    const h = 0.5 + r() * 0.6
    const c = pick(CLOTH, r())
    const uv: [number, number][] = [
      [0, 0],
      [0.5, 0],
      [0.5, 0.5],
      [0, 0.5]
    ]
    m.quad(
      [
        [p[0], y - h, p[1]],
        [q[0], y - h, q[1]],
        [q[0], y, q[1]],
        [p[0], y, p[1]]
      ],
      uv,
      L.BANDHANI,
      c
    )
    m.quad(
      [
        [q[0], y - h, q[1]],
        [p[0], y - h, p[1]],
        [p[0], y, p[1]],
        [q[0], y, q[1]]
      ],
      uv,
      L.BANDHANI,
      c
    )
  }
}

/** Signboards, awnings, and a raised step along a row of shops. */
function shopFront(c: BuildContext, s: Shape, f: Front) {
  const { m } = c
  const w = f.len / f.bays
  const [sx, sz] = on(f, f.len / 2, 0.3)
  m.box(sx, s.y - 0.5, sz, f.len / 2, 0.52, 0.3, f.dx, f.dz, L.PAVER, [205, 196, 180], 1 / 2)
  let k = 0
  while (k < f.bays) {
    const span = Math.min(f.bays - k, s.r() < 0.35 ? 2 : 1)
    const mid = (k + span / 2) * w
    const half = (span * w) / 2 - 0.12
    const slot = Math.floor(s.r() * 8)
    const layer = pick(SIGN_LAYERS, s.r())
    const h = Math.min(0.95, half * 0.32)
    const y = s.y + 2.72
    const l = on(f, mid - half, 0.16)
    const r = on(f, mid + half, 0.16)
    m.box(
      ...at3(on(f, mid, 0.08), y - 0.02),
      half + 0.02,
      h + 0.04,
      0.07,
      f.dx,
      f.dz,
      L.PAINT,
      [70, 66, 60],
      1
    )
    m.wall(
      l[0],
      l[1],
      r[0],
      r[1],
      y,
      y + h,
      0,
      1,
      (7 - slot) / 8 + 0.004,
      (8 - slot) / 8 - 0.004,
      layer,
      WHITE
    )
    if (s.r() < 0.5) {
      const col = pick(CLOTH, s.r())
      const o = 1.25 + s.r() * 0.5
      const a = on(f, mid - half, 0.12)
      const b = on(f, mid + half, 0.12)
      const d = on(f, mid + half, o)
      const e = on(f, mid - half, o)
      const top = s.y + 2.66
      const bot = s.y + 2.2
      const uv: [number, number][] = [
        [0, 0],
        [span * 0.8, 0],
        [span * 0.8, 0.5],
        [0, 0.5]
      ]
      const lay = s.r() < 0.6 ? L.STRIPE : L.PAINT
      m.quad(
        [
          [d[0], bot, d[1]],
          [e[0], bot, e[1]],
          [a[0], top, a[1]],
          [b[0], top, b[1]]
        ],
        uv,
        lay,
        col
      )
      m.quad(
        [
          [e[0], bot, e[1]],
          [d[0], bot, d[1]],
          [b[0], top, b[1]],
          [a[0], top, a[1]]
        ],
        uv,
        lay,
        shade(col, 0.6)
      )
      m.wall(e[0], e[1], d[0], d[1], bot - 0.2, bot, 0, span * 0.8, 0, 0.2, lay, col)
    } else if (s.r() < 0.3) {
      // A blade sign that sticks out over the lane.
      const [bx, bz] = on(f, mid + half * 0.8, 0.75)
      m.box(
        bx,
        y + 0.5,
        bz,
        0.05,
        0.75,
        0.6,
        f.dx,
        f.dz,
        L.PAINT,
        pick(CLOTH, s.r()),
        1,
        true,
        true
      )
    }
    // Goods set out on the step.
    if (s.r() < 0.45) {
      for (let q = 0; q < 3; q++) {
        const [gx, gz] = on(f, mid + (q - 1) * half * 0.5, 0.42)
        const g = 0.16 + s.r() * 0.12
        m.box(
          gx,
          s.y,
          gz,
          g,
          0.25 + s.r() * 0.45,
          0.16,
          f.dx,
          f.dz,
          s.r() < 0.5 ? L.WOOD : L.BANDHANI,
          s.r() < 0.5 ? [190, 150, 105] : pick(CLOTH, s.r()),
          1
        )
      }
    }
    k += span
  }
  if (s.b.type === BUILDING.office && s.floors > 2) {
    const h = 1.1
    const half = Math.min(4.4, f.len / 2 - 0.4)
    const l = on(f, f.len / 2 - half, 0.3)
    const r = on(f, f.len / 2 + half, 0.3)
    const slot = Math.floor(s.r() * 8)
    m.wall(
      l[0],
      l[1],
      r[0],
      r[1],
      s.top + 0.1,
      s.top + 0.1 + h,
      0,
      1,
      (7 - slot) / 8 + 0.004,
      (8 - slot) / 8 - 0.004,
      pick(SIGN_LAYERS, s.r()),
      WHITE
    )
  }
}

const at3 = (p: Point, y: number): [number, number, number] => [p[0], y, p[1]]

/** A boundary wall with a steel gate in front of a house. */
function compound(c: BuildContext, s: Shape, f: Front) {
  const { m, ground } = c
  const out = s.b.setback - 0.5
  const gate = 0.25 + s.r() * 0.5
  const h = 1.35
  const col = s.r() < 0.5 ? s.wall : shade(s.wall, 0.9)
  const seg = (u: number, v: number) => {
    if ((v - u) * f.len < 0.4) return
    const a = on(f, u * f.len, out)
    const b = on(f, v * f.len, out)
    if (c.covered((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, s.b)) return
    const g = Math.min(ground(a[0], a[1]), ground(b[0], b[1]))
    m.box(
      (a[0] + b[0]) / 2,
      g - 0.3,
      (a[1] + b[1]) / 2,
      ((v - u) * f.len) / 2,
      h + 0.3,
      0.1,
      f.dx,
      f.dz,
      L.PLASTER_WORN,
      col
    )
  }
  const gw = Math.min(0.45, 3 / f.len) / 2
  seg(0, gate - gw)
  seg(gate + gw, 1)
  for (const e of [gate - gw, gate + gw]) {
    const [x, z] = on(f, e * f.len, out)
    m.box(x, ground(x, z) - 0.2, z, 0.2, h + 0.55, 0.2, f.dx, f.dz, L.MARBLE, [235, 228, 214])
  }
  const [gx, gz] = on(f, gate * f.len, out)
  const y = ground(gx, gz) + 0.1
  for (let i = 0; i <= 6; i++) {
    const [x, z] = on(f, (gate - gw + (2 * gw * i) / 6) * f.len, out)
    m.bar([x, y, z], [x, y + 1.35, z], 0.025, [60, 64, 70])
  }
  const l = on(f, (gate - gw) * f.len, out)
  const r = on(f, (gate + gw) * f.len, out)
  for (const q of [0.15, 0.75, 1.3])
    m.bar([l[0], y + q, l[1]], [r[0], y + q, r[1]], 0.03, [60, 64, 70])
}

function centroid(p: readonly Point[]): Point {
  let x = 0
  let z = 0
  for (const q of p) {
    x += q[0]
    z += q[1]
  }
  return [x / p.length, z / p.length]
}

const areaOf = (p: readonly Point[]) =>
  p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0) /
  2

/** Flat roof with a parapet, plus the tanks, stair heads, and canopies that fill Udaipur's skyline. */
function roof(c: BuildContext, s: Shape) {
  const { m } = c
  const { b, top, r } = s
  const p = b.pts
  const old = b.type <= BUILDING.haveli
  m.cap(p, top, old ? L.PAVER : L.CONCRETE, old ? [214, 204, 186] : [206, 202, 194], 1 / 3)
  const h = 0.55 + r() * 0.5
  for (let i = 0; i < p.length; i++) {
    const a = p[i]
    const d = p[(i + 1) % p.length]
    const l = Math.hypot(d[0] - a[0], d[1] - a[1])
    if (l < 0.3) continue
    m.wall(a[0], a[1], d[0], d[1], top, top + h, 0, l / 3, 0, h / 3, L.PLASTER, s.wall)
    m.wall(
      d[0],
      d[1],
      a[0],
      a[1],
      top,
      top + h,
      0,
      l / 3,
      0,
      h / 3,
      L.PLASTER_WORN,
      shade(s.wall, 0.9),
      190
    )
  }
  const area = areaOf(p)
  if (area < 24) return
  const [cx, cz] = centroid(p)
  const i = b.front < p.length ? b.front : longest(p)
  const a = p[i]
  const d = p[(i + 1) % p.length]
  const l = Math.hypot(d[0] - a[0], d[1] - a[1])
  const dx = (d[0] - a[0]) / l
  const dz = (d[1] - a[1]) / l
  // Spots stay between the middle of the roof and its corners, which keeps them inside convex outlines.
  const spot = (k: number, t: number) => lerp([cx, cz], p[k % p.length], t)
  const k0 = Math.floor(r() * p.length)
  if (area > 45 && r() < 0.75) {
    const [x, z] = spot(k0, 0.38)
    m.box(x, top, z, 1.35, 2.3, 1.2, dx, dz, L.PLASTER_WORN, shade(s.wall, 0.96))
    m.box(x, top + 2.3, z, 1.55, 0.12, 1.4, dx, dz, L.CONCRETE, [215, 210, 200], 1 / 3, true, true)
  }
  if (r() < 0.8) {
    const [x, z] = spot(k0 + 1, 0.5)
    const raised = r() < 0.5 ? 1 : 0.15
    m.box(x, top, z, 0.62, raised, 0.62, dx, dz, L.BRICK, [225, 205, 190])
    const col: Rgb = r() < 0.75 ? [38, 40, 44] : r() < 0.5 ? [226, 226, 222] : [58, 96, 150]
    m.lathe(
      x,
      top + raised,
      z,
      [
        [0.6, 0],
        [0.63, 0.15],
        [0.6, 0.35],
        [0.63, 0.55],
        [0.6, 0.75],
        [0.63, 0.95],
        [0.5, 1.2],
        [0.2, 1.3],
        [0.2, 1.4],
        [0.001, 1.4]
      ],
      10,
      L.PAINT,
      col
    )
  }
  const style = r()
  if (b.type === BUILDING.haveli && area > 60) {
    for (let q = 0; q < Math.min(4, p.length); q++) {
      if (q && r() < 0.45) continue
      const [x, z] = spot(q, 0.78)
      m.chhatri(x, top + h * 0.6, z, 0.85, 1.7, dx, dz, s.wall, r() < 0.7 ? 4 : 8, 12)
    }
  } else if (old && style < 0.2 && area > 50) {
    // Rooftop restaurant: posts, a tin or cloth canopy, and tables.
    const [x, z] = spot(k0 + 2, 0.3)
    const w = 1.9 + r()
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ])
      m.bar(
        [x + dx * w * u - dz * 1.5 * v, top, z + dz * w * u + dx * 1.5 * v],
        [x + dx * w * u - dz * 1.5 * v, top + 2.4, z + dz * w * u + dx * 1.5 * v],
        0.04,
        [80, 74, 66]
      )
    m.box(
      x,
      top + 2.4,
      z,
      w + 0.2,
      0.08,
      1.75,
      dx,
      dz,
      r() < 0.5 ? L.STRIPE : L.TIN,
      pick(CLOTH, r()),
      1 / 2,
      true,
      true
    )
    m.box(x, top, z, 0.4, 0.75, 0.4, dx, dz, L.WOOD, [200, 160, 120], 1)
  } else if (style < 0.42) {
    const u = spot(k0 + 2, 0.7)
    const v = spot(k0 + 3, 0.7)
    for (const q of [u, v]) m.bar([q[0], top, q[1]], [q[0], top + 1.9, q[1]], 0.03, [120, 110, 100])
    laundry(m, u, v, top + 1.85, r)
  } else if (style < 0.58) {
    // Bare rebar columns, left for the next floor.
    for (let q = 0; q < Math.min(p.length, 4); q++) {
      const [x, z] = spot(q, 0.86)
      m.box(x, top, z, 0.15, 0.9, 0.15, dx, dz, L.CONCRETE, [190, 186, 178])
      m.bar([x, top + 0.9, z], [x, top + 1.7, z], 0.02, [120, 70, 48])
    }
  }
  if (r() < 0.35) {
    // Dish antenna.
    const [x, z] = spot(k0 + 3, 0.6)
    m.bar([x, top, z], [x, top + 0.9, z], 0.03, [150, 150, 150])
    m.lathe(
      x,
      top + 0.8,
      z,
      [
        [0.05, 0],
        [0.32, 0.12],
        [0.42, 0.26]
      ],
      10,
      L.PAINT,
      [214, 216, 218]
    )
  }
}

function shed(c: BuildContext, s: Shape) {
  const { m, ground } = c
  const { b, y, top, wall } = s
  const p = b.pts
  let low = y
  for (const [x, z] of p) low = Math.min(low, ground(x, z))
  m.prism(p, low - 0.6, y + 1.2, L.BRICK, [220, 205, 190], 1 / 3, 170)
  const i = longest(p)
  for (let k = 0; k < p.length; k++) {
    const a = p[k]
    const d = p[(k + 1) % p.length]
    const l = Math.hypot(d[0] - a[0], d[1] - a[1])
    if (l < 0.3) continue
    const win = facadeLayer(b) === L.IND_WIN
    const n = Math.max(1, Math.round(l / 3.4))
    m.wall(
      a[0],
      a[1],
      d[0],
      d[1],
      y + 1.2,
      top,
      0,
      win ? n : l / 2.5,
      0,
      win ? Math.max(1, Math.round((top - y) / 3.4)) : (top - y) / 3,
      win ? L.IND_WIN : L.TIN,
      wall
    )
    if (k === b.front || (b.front > 200 && k === i)) {
      const t = lerp(a, d, 0.5)
      const w = Math.min(2.6, l / 2 - 0.4)
      if (w > 0.8) {
        const dx = (d[0] - a[0]) / l
        const dz = (d[1] - a[1]) / l
        const g: Point = [t[0] + dz * 0.06, t[1] - dx * 0.06]
        m.wall(
          g[0] - dx * w,
          g[1] - dz * w,
          g[0] + dx * w,
          g[1] + dz * w,
          y - 0.1,
          y + 4,
          0,
          2,
          0.02,
          0.84,
          L.SH_SHUT_A,
          [220, 225, 230]
        )
        const slot = b.seed % 8
        m.wall(
          g[0] - dx * w,
          g[1] - dz * w,
          g[0] + dx * w,
          g[1] + dz * w,
          y + 4.15,
          y + 4.15 + w * 0.26,
          0,
          1,
          (7 - slot) / 8 + 0.004,
          (8 - slot) / 8 - 0.004,
          pick(SIGN_LAYERS, s.r()),
          WHITE
        )
      }
    }
  }
  if (p.length !== 4) {
    m.cap(p, top, L.TIN, shade(wall, 0.95), 1 / 3)
    return
  }
  gable(
    m,
    p,
    i,
    top,
    Math.min(
      3,
      Math.hypot(p[(i + 2) % 4][0] - p[(i + 1) % 4][0], p[(i + 2) % 4][1] - p[(i + 1) % 4][1]) *
        0.18
    ),
    L.TIN,
    shade(wall, 1.04),
    wall,
    L.TIN
  )
}

/** A pitched roof over a four-sided outline, with its ridge along edge i. */
function gable(
  m: MeshBuilder,
  p: readonly Point[],
  i: number,
  y: number,
  rise: number,
  layer: number,
  c: Rgb,
  end: Rgb,
  endLayer: number
) {
  const [a, b, d, e] = [0, 1, 2, 3].map(k => p[(i + k) % 4])
  const r0 = lerp(e, a, 0.5)
  const r1 = lerp(b, d, 0.5)
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5
  const slope = Math.hypot(rise, Math.hypot(d[0] - b[0], d[1] - b[1]) / 2) / 2.5
  const uv: [number, number][] = [
    [0, 0],
    [l, 0],
    [l, slope],
    [0, slope]
  ]
  m.quad(
    [
      [b[0], y, b[1]],
      [a[0], y, a[1]],
      [r0[0], y + rise, r0[1]],
      [r1[0], y + rise, r1[1]]
    ],
    uv,
    layer,
    c
  )
  m.quad(
    [
      [e[0], y, e[1]],
      [d[0], y, d[1]],
      [r1[0], y + rise, r1[1]],
      [r0[0], y + rise, r0[1]]
    ],
    uv,
    layer,
    c
  )
  m.quad(
    [
      [d[0], y, d[1]],
      [b[0], y, b[1]],
      [r1[0], y + rise, r1[1]],
      [r1[0], y + rise, r1[1]]
    ],
    uv,
    endLayer,
    end
  )
  m.quad(
    [
      [a[0], y, a[1]],
      [e[0], y, e[1]],
      [r0[0], y + rise, r0[1]],
      [r0[0], y + rise, r0[1]]
    ],
    uv,
    endLayer,
    end
  )
}

function hut(c: BuildContext, s: Shape) {
  const { m, ground } = c
  const { b, y, top, wall } = s
  const p = b.pts
  const front = b.front < p.length ? b.front : longest(p)
  let low = y
  for (const [x, z] of p) low = Math.min(low, ground(x, z))
  for (let k = 0; k < p.length; k++) {
    const a = p[k]
    const d = p[(k + 1) % p.length]
    const l = Math.hypot(d[0] - a[0], d[1] - a[1])
    if (l < 0.3) continue
    m.wall(
      a[0],
      a[1],
      d[0],
      d[1],
      low - 0.6,
      y,
      0,
      l / 3,
      0,
      (y - low) / 3 + 0.2,
      L.RUBBLE,
      STONE,
      150
    )
    const n = Math.max(1, Math.round(l / 3))
    if (k === front) {
      const door = Math.floor(s.r() * n)
      for (let q = 0; q < n; q++) {
        const u = lerp(a, d, q / n)
        const w = lerp(a, d, (q + 1) / n)
        m.wall(
          u[0],
          u[1],
          w[0],
          w[1],
          y,
          top,
          0,
          1,
          0,
          b.floors,
          q === door ? L.MD_DOOR : s.r() < 0.5 ? L.MD_WIN_B : L.PLASTER_WORN,
          wall,
          175
        )
      }
      // A verandah roof on posts.
      if (l > 4 && s.r() < 0.6) {
        const f: Front = {
          a,
          d,
          len: l,
          nx: (d[1] - a[1]) / l,
          nz: -(d[0] - a[0]) / l,
          dx: (d[0] - a[0]) / l,
          dz: (d[1] - a[1]) / l,
          bays: n
        }
        const [x, z] = on(f, l / 2, 1)
        m.box(
          x,
          y + 2.35,
          z,
          l / 2,
          0.08,
          1.05,
          f.dx,
          f.dz,
          L.TIN,
          [200, 190, 180],
          1 / 3,
          true,
          true
        )
        for (let q = 0; q <= n; q++) {
          const [px, pz] = on(f, 0.1 + ((l - 0.2) * q) / n, 1.95)
          m.box(
            px,
            ground(px, pz) - 0.2,
            pz,
            0.07,
            y + 2.6 - ground(px, pz),
            0.07,
            f.dx,
            f.dz,
            L.WOOD,
            [170, 140, 110],
            1,
            false
          )
        }
      }
    } else
      m.wall(
        a[0],
        a[1],
        d[0],
        d[1],
        y,
        top,
        0,
        n,
        0,
        b.floors,
        s.r() < 0.35 ? L.MD_WIN_B : L.PLASTER_WORN,
        wall,
        175
      )
  }
  if (p.length === 4 && s.r() < 0.45)
    gable(m, p, longest(p), top, 1.3, L.ROOF_TILE, WHITE, wall, L.PLASTER_WORN)
  else {
    m.cap(p, top, L.CONCRETE, [208, 200, 186])
    m.prism(p, top, top + 0.35, L.PLASTER, wall)
    if (s.r() < 0.4) {
      const [x, z] = centroid(p)
      m.lathe(
        x,
        top,
        z,
        [
          [0.5, 0],
          [0.55, 0.9],
          [0.2, 1.1],
          [0.001, 1.15]
        ],
        8,
        L.PAINT,
        [40, 42, 46]
      )
    }
  }
}

/** The curved spire of a north Indian temple. */
export function shikhara(
  m: MeshBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  dx: number,
  dz: number,
  c: Rgb,
  layer: number = L.ASHLAR
) {
  const turn = Math.atan2(dz, dx) + Math.PI / 4
  const profile: [number, number][] = []
  for (let i = 0; i <= 9; i++) {
    const t = i / 9
    profile.push([r * (1 - t ** 1.7 * 0.78), t * h])
  }
  m.lathe(x, y, z, profile, 4, layer, c, 0, turn)
  m.lathe(
    x,
    y,
    z,
    profile.map(([q, k]) => [q * 0.86, k * 1.0] as const),
    8,
    layer,
    shade(c, 0.94),
    0,
    turn + Math.PI / 8
  )
  for (let i = 0; i < 4; i++) {
    const a = turn + Math.PI / 4 + (i * Math.PI) / 2
    m.lathe(
      x + Math.cos(a) * r * 0.72,
      y,
      z + Math.sin(a) * r * 0.72,
      profile.map(([q, k]) => [q * 0.36, k * 0.52] as const),
      4,
      layer,
      c,
      0,
      turn
    )
  }
  m.lathe(
    x,
    y + h,
    z,
    [
      [r * 0.2, 0],
      [r * 0.36, r * 0.06],
      [r * 0.36, r * 0.16],
      [r * 0.16, r * 0.24],
      [r * 0.18, r * 0.36],
      [r * 0.05, r * 0.5],
      [0.001, r * 0.62]
    ],
    10,
    L.PAINT,
    [226, 176, 74]
  )
  const fy = y + h + r * 0.55
  m.bar([x, fy, z], [x, fy + r * 1.1, z], 0.035, [200, 170, 90])
  flag(m, x, fy + r * 0.62, z, r * 0.75, r * 0.45, [238, 112, 32])
}

/** A pennant that ripples in the wind. */
export function flag(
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
    m.vert(x, y, z, 0, 0, side, 0, 0, L.PAINT, c, 255, 0)
    m.vert(x, y + h, z, 0, 0, side, 0, 1, L.PAINT, c, 255, 0)
    m.vert(x + w, y + h * 0.5, z + 0.05, 0, 0, side, 1, 0.5, L.PAINT, c, 255, 255)
    if (side > 0) m.tri(i, i + 2, i + 1)
    else m.tri(i, i + 1, i + 2)
  }
}

function temple(c: BuildContext, s: Shape) {
  const { m, ground } = c
  const p = s.b.pts
  const [x, z] = centroid(p)
  const i = longest(p)
  const d = p[(i + 1) % p.length]
  const l = Math.hypot(d[0] - p[i][0], d[1] - p[i][1])
  const dx = (d[0] - p[i][0]) / l
  const dz = (d[1] - p[i][1]) / l
  const w = Math.max(2.4, Math.min(l / 2, 7))
  const v = Math.max(2, Math.min(areaOf(p) / l / 2, 5))
  const g = ground(x, z)
  const col = pick([hex('#fbf7ee'), hex('#f3dcb0'), hex('#f6c9a4'), hex('#efe6d2')], s.r())
  m.box(x, g - 1, z, w + 0.8, 1.7, v + 0.8, dx, dz, L.MARBLE, [240, 236, 226])
  for (let q = 0; q < 3; q++)
    m.box(
      x + dx * (w + 1 + q * 0.35),
      g - 0.6,
      z + dz * (w + 1 + q * 0.35),
      0.18,
      1.1 - q * 0.25,
      1.2,
      dx,
      dz,
      L.MARBLE,
      [230, 226, 216]
    )
  const y = g + 0.7
  const sx = x - dx * w * 0.45
  const sz = z - dz * w * 0.45
  const r = Math.min(v * 0.9, w * 0.5)
  m.box(sx, y, sz, r, 2.6, r, dx, dz, L.HV_BLANK, col, 1 / 3)
  shikhara(m, sx, y + 2.6, sz, r * 1.38, r * 2.9, dx, dz, col, L.WHITE)
  // Pillared hall in front of the shrine.
  const hx = x + dx * w * 0.45
  const hz = z + dz * w * 0.45
  const hw = w * 0.5
  for (const u of [-0.9, 0, 0.9])
    for (const k of [-0.9, 0.9])
      m.box(
        hx + dx * hw * u - dz * v * k,
        y,
        hz + dz * hw * u + dx * v * k,
        0.16,
        2.6,
        0.16,
        dx,
        dz,
        L.WHITE,
        col,
        1,
        false
      )
  m.box(hx, y + 2.6, hz, hw + 0.4, 0.25, v + 0.4, dx, dz, L.WHITE, col, 1 / 3, true, true)
  m.dome(hx, y + 2.85, hz, Math.min(hw, v) * 0.8, col, 12)
}

function mosque(c: BuildContext, s: Shape) {
  const { m, ground } = c
  const p = s.b.pts
  const [x, z] = centroid(p)
  const i = longest(p)
  const d = p[(i + 1) % p.length]
  const l = Math.hypot(d[0] - p[i][0], d[1] - p[i][1])
  const dx = (d[0] - p[i][0]) / l
  const dz = (d[1] - p[i][1]) / l
  const w = Math.max(4, Math.min(l / 2, 11))
  const v = Math.max(3, Math.min(areaOf(p) / l / 2, 8))
  const g = ground(x, z)
  const white: Rgb = [248, 248, 242]
  const green: Rgb = [70, 142, 92]
  m.box(x, g - 1, z, w, 1.4, v, dx, dz, L.MARBLE, white)
  const y = g + 0.4
  const pts: Point[] = [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1]
  ].map(([u, k]) => [x + dx * w * u - dz * v * 0.9 * -k, z + dz * w * u + dx * v * 0.9 * -k])
  const n = Math.max(3, Math.round(w / 1.6))
  for (let k = 0; k < 4; k++) {
    const a = pts[k]
    const b = pts[(k + 1) % 4]
    m.wall(
      a[0],
      a[1],
      b[0],
      b[1],
      y,
      y + 4.6,
      0,
      k % 2 ? 3 : n,
      0,
      1,
      k % 2 ? L.HV_BLANK : L.HV_ARCADE,
      white
    )
  }
  m.box(x, y + 4.6, z, w + 0.3, 0.5, v * 0.9 + 0.3, dx, dz, L.WHITE, green, 1 / 3, true, true)
  m.dome(x, y + 5, z, Math.min(w, v) * 0.55, [96, 168, 118], 16)
  for (const u of [-1, 1]) {
    const mx = x + dx * w * 0.95 * u
    const mz = z + dz * w * 0.95 * u
    m.tube(mx, g, mz, 0.75, 0.55, 11, 8, L.WHITE, white)
    m.lathe(
      mx,
      g + 11,
      mz,
      [
        [0.95, 0],
        [0.95, 0.15],
        [0.55, 0.2],
        [0.5, 1.9],
        [0.9, 2],
        [0.5, 2.2]
      ],
      8,
      L.WHITE,
      green
    )
    m.dome(mx, g + 13.1, mz, 0.55, green, 8)
  }
}
