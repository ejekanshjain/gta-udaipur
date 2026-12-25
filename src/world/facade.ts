/** Builds the street fronts and roofs that were written down from street photos. fronts.ts holds the notation. */
import type { Point } from './data'
import { at3, type BuildContext, type Front, lerp, on, overhang, type Shape, spotOn } from './front'
import type { Bay, Part, Row } from './fronts'
import { byLake } from './lakeside'
import { L } from './layers'
import { hex, type MeshBuilder, type Rgb, shade } from './mesh'
import { chhajja, corbel, railing, tinShade } from './oldcity'
import {
  bills,
  CLOTH,
  cellUv,
  glow,
  hangings,
  hoarding,
  meters,
  newBoard,
  panel,
  pennon,
  planter,
  SIGN_LAYERS,
  signUv,
  wares,
  wire
} from './props'
import { hash, pick } from './rand'

const BACKING: Rgb = [70, 66, 60]
const CABLE: Rgb = [30, 30, 32]
const PIPES = ['#8d8a84', '#3a3a3c', '#9a5a3e', '#d8d4c8'].map(hex)
const TARP = ['#2f6fb4', '#3a7fc4', '#d8862a', '#2f8a5a'].map(hex)
const SAFFRON: Rgb = [232, 134, 42]

/** Shopfront layers by what the shop sells. */
const STOCK: Record<string, readonly number[]> = {
  cloth: [L.SH_CLOTH, L.SH_PATCH],
  craft: [L.SH_CRAFT, L.SH_CURIO],
  art: [L.SH_PUPPETS, L.SH_CURIO, L.SH_CRAFT],
  bags: [L.SH_BAGS],
  shoes: [L.SH_SHOES],
  bangles: [L.SH_BANGLES],
  spice: [L.SH_SPICE],
  kirana: [L.SH_KIRANA],
  sweets: [L.SH_KIRANA, L.SH_SPICE],
  food: [L.SH_KIRANA, L.SH_SPICE],
  jewel: [L.SH_SHOWROOM, L.SH_BANGLES],
  goods: [L.SH_KIRANA, L.SH_BANGLES, L.SH_BAGS]
}

/** Painted boards by trade, as numbers into the sign layers. hotel is for the floors above. */
const BOARDS: Record<string, readonly number[]> = {
  cloth: [4, 14, 120, 24, 58, 122, 65, 71, 126],
  craft: [1, 6, 22, 56, 64, 63],
  art: [6, 56, 21, 1, 64],
  bags: [12, 60, 123],
  shoes: [29, 124, 12],
  bangles: [28, 39, 42],
  spice: [66, 3, 45, 18, 70, 61],
  kirana: [3, 96, 5, 99, 36, 103, 45, 102],
  sweets: [0, 8, 45, 44, 61, 31],
  food: [2, 19, 97, 30, 40, 101, 61, 8, 18, 69],
  jewel: [7, 38, 67],
  goods: [39, 43, 15, 95, 13, 33, 117, 9, 27, 123, 46, 68, 109, 20, 59, 125, 26, 25, 127, 89],
  hotel: [32, 51, 55, 57, 69, 62, 2]
}

/** Shopfronts that show cloth, which also hangs from a rail outside. */
const DRAPED = new Set<number>([L.SH_CLOTH, L.SH_PATCH, L.SH_CRAFT, L.SH_CURIO, L.SH_PUPPETS])

/** Walls whose texture also comes newly painted and long neglected. */
const FRESH: Record<number, number> = {
  [L.HV_BLANK]: L.HV_BLANK_N,
  [L.HV_WIN]: L.HV_WIN_N,
  [L.HV_WIN_SHUT]: L.HV_WIN_SHUT_N,
  [L.HV_SHUT_TEAL]: L.HV_SHUT_TEAL_N
}
const NEGLECTED: Record<number, number> = {
  [L.HV_BLANK]: L.HV_BLANK_X,
  [L.HV_WIN]: L.HV_WIN_X,
  [L.HV_WIN_SHUT]: L.HV_WIN_SHUT_X,
  [L.HV_SHUT_TEAL]: L.HV_SHUT_TEAL_X,
  [L.HV_SHUT_BROWN]: L.HV_SHUT_BROWN_X,
  [L.HV_ARCADE]: L.HV_ARCADE_X,
  [L.MD_WIN]: L.MD_WIN_X,
  [L.MD_BLANK]: L.MD_BLANK_X
}

/** The texture of a wall at the age of its house. The house number decides: a fifth are newly painted, and a third neglected. */
export function worn(layer: number, house: number) {
  const r = hash(house, 83)
  return (r < 0.2 ? FRESH[layer] : r > 0.67 ? NEGLECTED[layer] : undefined) ?? layer
}

/**
 * A wall of n tiles by one floor whose shade varies along it: streaked dark under the ledge above
 * and dusty at the foot, as rain and traffic leave a lime wall. alt draws every second tile.
 */
export function agedWall(
  m: MeshBuilder,
  a: Point,
  d: Point,
  y0: number,
  y1: number,
  n: number,
  layer: number,
  c: Rgb,
  seed: number,
  floor = 0,
  foot = 214,
  alt = layer
) {
  const ao = (j: number, k: number) => {
    const r = hash(seed + j * 7, 80 + k, floor)
    return k === 0 ? foot - r * 50 : k === 1 ? 240 - r * 30 : 196 - r * 116
  }
  const ym = y0 + (y1 - y0) * 0.68
  for (let j = 0; j < n; j++) {
    const p = lerp(a, d, j / n)
    const q = lerp(a, d, (j + 1) / n)
    // Each stretch of wall was last painted in a different year.
    const tone = shade(c, 0.8 + hash(seed + j * 3, 41, floor) * 0.2)
    for (let k = 0; k < 2; k++) {
      const [lo, hi] = k ? [ym, y1] : [y0, ym]
      const [v0, v1] = k ? [floor + 0.68, floor + 1] : [floor, floor + 0.68]
      m.quad(
        [
          [q[0], lo, q[1]],
          [p[0], lo, p[1]],
          [p[0], hi, p[1]],
          [q[0], hi, q[1]]
        ],
        [
          [j, v0],
          [j + 1, v0],
          [j + 1, v1],
          [j, v1]
        ],
        j % 2 ? alt : layer,
        tone,
        [ao(j + 1, k), ao(j, k), ao(j, k + 1), ao(j + 1, k + 1)]
      )
    }
  }
}

/** True when a point lies inside an outline. */
function inside(p: readonly Point[], x: number, z: number) {
  let hit = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > z !== p[j][1] > z &&
      x < p[i][0] + ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1])
    )
      hit = !hit
  return hit
}

/** A sloping cloth shade with a hanging edge. */
function awning(
  m: MeshBuilder,
  f: Front,
  mid: number,
  half: number,
  y: number,
  out: number,
  c: Rgb,
  layer: number
) {
  const a = at3(on(f, mid - half, 0.12), y)
  const b = at3(on(f, mid + half, 0.12), y)
  const d = at3(on(f, mid + half, out), y - 0.46)
  const e = at3(on(f, mid - half, out), y - 0.46)
  const u = half * 0.55
  const uv = [
    [0, 0],
    [u, 0],
    [u, 0.5],
    [0, 0.5]
  ] as const
  m.quad([d, e, a, b], uv, layer, c)
  m.quad([e, d, b, a], uv, layer, shade(c, 0.6))
  m.wall(e[0], e[2], d[0], d[2], y - 0.66, y - 0.46, 0, u, 0, 0.2, layer, c)
}

/** A tarpaulin tied to nails above a shop and to two poles in front. It sags between the ropes and hangs unevenly at the lip. */
function tarpaulin(
  m: MeshBuilder,
  f: Front,
  mid: number,
  half: number,
  y: number,
  out: number,
  c: Rgb,
  r: () => number
) {
  const seg = Math.max(2, Math.min(5, Math.round(half * 1.3)))
  const line = Array.from({ length: seg + 1 }, (_, i) => {
    const t = i / seg
    const sag = Math.sin(t * Math.PI) * 0.16 + r() * 0.1
    const e = mid + half * (1 - 2 * t)
    return {
      up: at3(on(f, e, 0.1), y - r() * 0.05),
      lip: at3(on(f, e, out - r() * 0.12), y - 0.36 - sag),
      hem: 0.08 + r() * 0.26,
      u: t * half
    }
  })
  for (let i = 0; i < seg; i++) {
    const [a, b] = [line[i], line[i + 1]]
    const uv = [
      [a.u, 0],
      [b.u, 0],
      [b.u, 0.8],
      [a.u, 0.8]
    ] as const
    m.quad([a.lip, b.lip, b.up, a.up], uv, L.TARP, c)
    m.quad([b.lip, a.lip, a.up, b.up], [uv[1], uv[0], uv[3], uv[2]], L.TARP, shade(c, 0.55))
    m.quad(
      [
        [a.lip[0], a.lip[1] - a.hem, a.lip[2]],
        [b.lip[0], b.lip[1] - b.hem, b.lip[2]],
        b.lip,
        a.lip
      ],
      [
        [a.u, 0],
        [b.u, 0],
        [b.u, 0.12],
        [a.u, 0.12]
      ],
      L.TARP,
      shade(c, 0.9)
    )
  }
  for (const p of [line[0], line[seg]]) m.bar(p.up, p.lip, 0.012, CABLE)
}

/** The stone ledge that shops stand on, with a step where it rises clear of the lane. */
function ledge(c: BuildContext, s: Shape, f: Front, room: number) {
  const deep = Math.max(0.24, Math.min(0.64, room + 0.1))
  const [x, z] = on(f, f.len / 2, deep / 2)
  const g = c.ground(...on(f, f.len / 2, 0.5))
  c.m.box(x, s.y - 0.9, z, f.len / 2, 0.92, deep / 2, f.dx, f.dz, L.PAVER, [176, 168, 154], 1 / 2)
  if (s.y - g > 0.25 && room > 0)
    c.solid.box(x, g - 0.2, z, f.len / 2, s.y - g + 0.2, deep / 2, f.dx, f.dz)
  return deep
}

/** One opening of the street floor, with its board, shade, and goods. t is where it starts along the wall. */
function groundBay(
  c: BuildContext,
  s: Shape,
  f: Front,
  b: Bay,
  t: number,
  w: number,
  wall: Rgb,
  room: number,
  deep: number,
  house: number
) {
  const { m } = c
  const { y, fh, r } = s
  const shop = b.kind === 's' || b.kind === 'o' || b.kind === 'g'
  let layer: number = L.HV_BLANK
  let tint = b.c ?? wall
  if (b.kind === 's') layer = r() < 0.5 ? L.SH_SHUT_A : L.SH_SHUT_B
  else if (b.kind === 'o') layer = pick(STOCK[b.goods] ?? STOCK.goods, r())
  else if (b.kind === 'g') layer = b.goods === 'jewel' ? L.SH_SHOWROOM : L.SH_GLASS
  else if (b.kind === 'd') {
    layer = L.HV_DOOR
    tint = b.c ?? s.low
  } else if (b.kind === 'm') layer = L.MD_DOOR
  else if (b.kind === 'a') layer = byLake(s.b) ? L.LK_ARCADE : L.HV_ARCADE
  else if (b.kind === 'n') layer = L.HV_WIN_SHUT
  else if (b.kind === 'e') layer = L.HV_ELEPHANT
  else if (b.kind === 'h') layer = L.HV_HORSE
  layer = worn(layer, house)
  const u = on(f, t, 0)
  const v = on(f, t + w, 0)
  const flip = DRAPED.has(layer) && r() < 0.5
  m.wall(u[0], u[1], v[0], v[1], y, y + fh, flip ? 1 : 0, flip ? 0 : 1, 0, 1, layer, tint, 150)
  const mid = t + w / 2
  const half = w / 2 - 0.1
  if (b.kind === 'd' && room > 0.4) {
    const [x, z] = on(f, mid, 0.22)
    m.box(x, y - 0.6, z, Math.min(0.8, half), 0.6, 0.22, f.dx, f.dz, L.PAVER, [190, 182, 168], 1)
  }
  if (!shop) return
  if (b.board) {
    // Boards differ in height and hang a little out of line, as each shopkeeper ordered his own.
    const h = Math.min(0.9, Math.max(0.4, half * 0.34)) * (0.75 + r() * 0.4)
    const by = y + 2.62 + r() * 0.22
    const n = newBoard(m, BOARDS[b.goods] ?? BOARDS.goods, ...on(f, mid, 0), r())
    m.box(
      ...at3(on(f, mid, 0.08), by - 0.02),
      half + 0.02,
      h + 0.04,
      0.07,
      f.dx,
      f.dz,
      L.PAINT,
      BACKING,
      1
    )
    panel(
      m,
      on(f, mid - half, 0.16),
      on(f, mid + half, 0.16),
      by,
      by + h,
      signUv(n),
      SIGN_LAYERS[n >> 3]
    )
  }
  // A shade stops near the edge of the road, so it never hangs in a driver's view.
  const reach = Math.max(0.4, room + 0.35)
  if (b.shade) {
    const o = Math.min(1.4, reach)
    c.solid.shade(
      at3(on(f, mid - half, 0.1), y + 2.65),
      at3(on(f, mid + half, 0.1), y + 2.65),
      at3(on(f, mid + half, o), y + 2.1),
      at3(on(f, mid - half, o), y + 2.1)
    )
  }
  if (b.shade === 't')
    tinShade(m, f, mid, half + 0.08, y + 2.55 + r() * 0.3, Math.min(0.9 + r() * 0.8, reach), r)
  else if (b.shade === 'c')
    awning(m, f, mid, half, y + 2.62, Math.min(1.2 + r() * 0.6, reach), pick(CLOTH, r()), L.STRIPE)
  else if (b.shade === 'p')
    tarpaulin(m, f, mid, half, y + 2.72, Math.min(1.5 + r() * 0.6, reach), pick(TARP, r()), r)
  if (r() < 0.22) {
    // A printed blade sign sticks out over the lane.
    const p = on(f, mid + half * 0.8, 0.18)
    const q = on(f, mid + half * 0.8, Math.min(1.1, reach + 0.1))
    const uv = cellUv(Math.floor(r() * 4), 2, 2)
    const h = y + 3.1 + r() * 1.4
    panel(m, p, q, h, h + 0.8, uv, L.HOARD)
    panel(m, q, p, h, h + 0.8, uv, L.HOARD)
  }
  if (b.kind === 's') {
    if (r() < 0.4) bills(m, on(f, mid - half, 0), on(f, mid + half, 0), y + 0.8, r, 4)
    return
  }
  if (b.kind === 'g') return
  const cloth = DRAPED.has(layer)
  if (room > 0.15 && r() < 0.75) {
    const side = r() < 0.5 ? -1 : 1
    const at = mid + side * half * 0.48
    const kind = cloth
      ? 2
      : layer === L.SH_SPICE
        ? 1
        : layer === L.SH_KIRANA
          ? r() < 0.5
            ? 0
            : 4
          : 3
    wares(m, spotOn(f, at, y), half * 0.5, deep, kind, r)
    const [x, z] = on(f, at, deep / 2)
    c.solid.box(x, y, z, half * 0.5, 0.7, deep / 2, f.dx, f.dz)
  }
  if (r() < (cloth ? 0.85 : 0.45))
    hangings(m, spotOn(f, mid, y), half * 0.92, y + 2.56, 0.2 + r() * 0.25, cloth ? 0 : 1, r)
}

/** One upper floor: its windows, the ledge or balcony at its foot, and what hangs on it. */
function upperRow(
  c: BuildContext,
  s: Shape,
  f: Front,
  row: Row,
  k: number,
  wall: Rgb,
  trim: Rgb,
  room: number,
  seed: number,
  house: number
) {
  const { m } = c
  const { r } = s
  const y0 = s.y + k * s.fh
  const y1 = y0 + s.fh
  const n = row.n || Math.max(1, Math.round(f.len / 2.9))
  agedWall(m, f.a, f.d, y0, y1, n, worn(row.layer, house), row.c ?? wall, seed, k)
  const mid = f.len / 2
  const out = row.balcony ? Math.min(0.95, Math.max(0.5, room + 0.45)) : 0.1
  if (row.balcony) {
    const kind = row.balcony === 'rail' ? 0 : row.balcony === 'jali' ? 1 : 2
    const half = mid - 0.06
    const [x, z] = on(f, mid, out / 2)
    m.box(x, y0 - 0.12, z, half, 0.12, out / 2, f.dx, f.dz, L.WHITE, trim, 1 / 3, true, true)
    if (k < 3) overhang(c.solid, f, mid, half, y0 - 0.12, 1.05, out)
    const posts = Math.max(2, Math.round(f.len / 1.8))
    for (let i = 0; i < posts; i++)
      corbel(m, f, 0.25 + ((f.len - 0.5) * i) / (posts - 1), y0 - 0.12, out, 0.5, 0.07, trim)
    railing(m, f, mid, half - 0.03, y0, out - 0.03, kind, row.bc ?? (kind ? trim : CABLE))
  } else {
    const [x, z] = on(f, mid, 0.05)
    m.box(x, y0 - 0.1, z, mid, 0.13, 0.05, f.dx, f.dz, L.WHITE, trim, 1 / 3, true, true)
  }
  if (row.eave)
    chhajja(
      m,
      f,
      mid,
      mid - 0.04,
      y1 - 0.18,
      out + 0.45,
      r() < 0.5 ? [150, 156, 158] : trim,
      0,
      r() < 0.5 ? pick([L.TIN, L.TIN_RUST], r()) : L.WHITE
    )
  if (row.board) {
    const half = Math.min(mid - 0.3, 1.5 + r() * 1.2)
    const h = half * 0.3
    const at = half + 0.2 + r() * (f.len - half * 2 - 0.4)
    const by = y0 + (row.balcony ? 0.1 : 0.06)
    const n = newBoard(m, BOARDS.hotel, ...on(f, at, 0), r())
    m.box(
      ...at3(on(f, at, out - 0.02), by - 0.02),
      half + 0.03,
      h + 0.04,
      0.04,
      f.dx,
      f.dz,
      L.PAINT,
      BACKING,
      1
    )
    panel(
      m,
      on(f, at - half, out + 0.03),
      on(f, at + half, out + 0.03),
      by,
      by + h,
      signUv(n),
      SIGN_LAYERS[n >> 3]
    )
  }
  // An air conditioner hangs under some windows, with its pipe down the wall.
  if (!row.balcony && r() < 0.22) {
    const at = ((Math.floor(r() * n) + 0.82) * f.len) / n
    const [x, z] = on(f, Math.min(f.len - 0.4, at), 0.2)
    m.box(x, y0 + 0.5, z, 0.36, 0.5, 0.16, f.dx, f.dz, L.PAINT, [206, 206, 200], 1, true, true)
    m.bar([x, y0 + 0.5, z], [x, y0 - 1.6 - r(), z], 0.02, pick(PIPES, r()))
  }
}

/** One house of a front: street floor, upper floors, and the pipes, meters, and cables fixed to it. */
function housePart(c: BuildContext, s: Shape, f: Front, p: Part, room: number, seed: number) {
  const { m } = c
  const { y, fh, r } = s
  const wall = p.paint ?? s.wall
  const trim = s.b.look?.trim ?? shade(wall, 0.94)
  const span = p.bays.reduce((t, b) => t + b.w, 0)
  const shops = p.bays.some(b => b.kind === 's' || b.kind === 'o' || b.kind === 'g')
  const deep = shops ? ledge(c, s, f, room) : 0
  let t = 0
  for (const b of p.bays) {
    const w = (f.len * b.w) / span
    groundBay(c, s, f, b, t, w, wall, room, deep, seed)
    t += w
  }
  if (shops && r() < 0.7) glow(c.lamps, ...at3(on(f, f.len / 2, 1.4), y + 2.6))
  const top = p.rows.length ? Math.max(s.floors, p.rows.length + 1) : s.floors
  for (let k = 1; k < top; k++) {
    const row = p.rows[Math.min(k - 1, p.rows.length - 1)] ?? BLANK
    let g = f
    if (k >= s.floors) {
      // A house taller than its neighbours on the same plot stands up through the shared roof.
      let depth = 1
      while (depth < 7 && inside(s.b.pts, ...on(f, f.len / 2, -depth - 0.6))) depth += 0.5
      const [x, z] = on(f, f.len / 2, -depth / 2)
      m.box(x, y + k * fh, z, f.len / 2 - 0.02, fh, depth / 2, f.dx, f.dz, L.OLD_SIDE, wall, 1 / 3)
      g = { ...f, a: on(f, 0, 0.015), d: on(f, f.len, 0.015) }
    }
    upperRow(c, s, g, row, k, wall, trim, room, seed + k * 13, seed)
  }
  if (top > s.floors) {
    const [x, z] = on(f, f.len / 2, 0.04)
    m.box(x, y + top * fh, z, f.len / 2, 0.5, 0.06, f.dx, f.dz, L.PLASTER, wall, 1 / 3)
  }
  if (top < 2) return
  // Cables run along the front under the first ledge, never quite parallel.
  const h = y + fh - 0.32
  for (let i = 0; i < 3; i++)
    wire(
      m,
      at3(on(f, 0, 0.07), h - i * 0.07),
      at3(on(f, f.len, 0.07), h - r() * 0.2),
      0.04 + r() * 0.14,
      CABLE,
      0.012,
      2
    )
  if (r() < 0.5) meters(m, spotOn(f, 0.15, y), y + fh + 0.6, r)
  // A drainpipe comes down where this house ends.
  const [x, z] = on(f, f.len - 0.12, 0.07)
  m.bar([x, y + 0.2, z], [x, y + top * fh, z], 0.045, pick(PIPES, r()))
}

const BLANK: Row = { layer: L.HV_BLANK, n: 0, balcony: '', board: false, eave: false }

/** Builds one copied street front from its parts, which share the wall by their widths. */
export function copiedFront(
  c: BuildContext,
  s: Shape,
  f: Front,
  parts: readonly Part[],
  room: number
) {
  const total = parts.reduce((t, p) => t + p.w, 0)
  let t = 0
  parts.forEach((p, i) => {
    const len = (f.len * p.w) / total
    const g: Front = { ...f, a: on(f, t, 0), d: on(f, t + len, 0), len, bays: p.bays.length }
    housePart(c, s, g, p, room, s.b.seed + i * 97 + Math.round(f.a[0] * 3))
    t += len
  })
}

/** A plastic water tank on a brick stand. */
function tankOn(m: MeshBuilder, x: number, y: number, z: number, black: boolean) {
  m.box(x, y, z, 0.6, 0.7, 0.6, 1, 0, L.BRICK, [200, 190, 180], 1 / 2)
  m.lathe(
    x,
    y + 0.7,
    z,
    [
      [0.62, 0],
      [0.62, 1],
      [0.24, 1.34],
      [0.001, 1.36]
    ],
    6,
    L.PAINT,
    black ? [38, 40, 44] : [226, 226, 222]
  )
}

/**
 * Puts on a roof what its photo shows. Words: tank, tanks, shed, dome, kiosk, mast, plants, tarp, flags, hoard, stair, rail.
 * dx, dz run along the main front, and mid is the middle of the roof.
 */
export function roofThings(c: BuildContext, s: Shape, mid: Point, dx: number, dz: number) {
  const { m } = c
  const { top, r, b } = s
  const size = Math.sqrt(
    Math.abs(
      b.pts.reduce((t, p, i) => {
        const q = b.pts[(i + 1) % b.pts.length]
        return t + p[0] * q[1] - q[0] * p[1]
      }, 0) / 2
    )
  )
  // A spot u metres along the front and v metres back from the middle, pulled in until it is on the roof.
  const spot = (u: number, v: number): Point => {
    for (let k = 1; k > 0.1; k -= 0.2) {
      const x = mid[0] + (dx * u - dz * v) * k
      const z = mid[1] + (dz * u + dx * v) * k
      if (inside(b.pts, x, z)) return [x, z]
    }
    return mid
  }
  const w = size * 0.3
  const trim = b.look?.trim ?? s.wall
  for (const word of b.look?.roof?.split(' ') ?? []) {
    if (word === 'tank' || word === 'tanks') {
      const n = word === 'tanks' ? 3 : 1
      for (let i = 0; i < n; i++) {
        const [x, z] = spot(w * (0.9 - i * 0.5), w * 0.8)
        tankOn(m, x, top, z, r() < 0.7)
      }
    } else if (word === 'shed') {
      // A tin sheet on four posts shades half of the terrace.
      const [x, z] = spot(-w * 0.5, w * 0.3)
      const half = Math.min(2.6, w * 0.8)
      const q = (u: number, v: number, h: number): [number, number, number] => [
        x + dx * u - dz * v,
        top + h,
        z + dz * u + dx * v
      ]
      const corners = [
        q(-half, -half * 0.7, 2.5),
        q(half, -half * 0.7, 2.5),
        q(half, half * 0.7, 2.1),
        q(-half, half * 0.7, 2.1)
      ]
      for (const p of corners) m.bar([p[0], top, p[2]], p, 0.03, [96, 98, 100])
      const uv = [
        [0, 0],
        [half, 0],
        [half, 0.7],
        [0, 0.7]
      ] as const
      // Half of the tin sheets have rusted brown.
      const layer = r() < 0.5 ? L.TIN : L.TIN_RUST
      const tin: Rgb = layer === L.TIN ? [150, 156, 158] : [226, 220, 214]
      m.quad(corners, uv, layer, tin)
      m.quad([corners[1], corners[0], corners[3], corners[2]], uv, layer, shade(tin, 0.72))
    } else if (word === 'dome') {
      const [x, z] = spot(0, -w * 0.9)
      const rad = Math.min(2.2, w * 0.7)
      m.lathe(
        x,
        top,
        z,
        [
          [rad, 0],
          [rad, 1.7],
          [rad * 1.12, 1.76],
          [rad * 1.12, 1.9]
        ],
        8,
        L.PLASTER,
        trim
      )
      m.dome(x, top + 1.9, z, rad, trim, 12)
    } else if (word === 'kiosk') {
      for (const u of [-1, 1]) {
        const [x, z] = spot(u * w * 1.1, -w * 0.9)
        m.chhatri(x, top + 0.4, z, 0.75, 1.9, dx, dz, trim, 4, 8)
      }
    } else if (word === 'mast') {
      const [x, z] = spot(w * 0.6, w * 0.2)
      m.bar([x, top, z], [x, top + 7, z], 0.035, [140, 142, 146])
      for (const h of [4.6, 5.6, 6.6])
        m.bar(
          [x - dx * 0.5, top + h, z - dz * 0.5],
          [x + dx * 0.5, top + h, z + dz * 0.5],
          0.02,
          [140, 142, 146]
        )
    } else if (word === 'plants') {
      for (let i = -2; i <= 2; i++) {
        const [x, z] = spot(i * w * 0.45, -w * 1.05)
        planter(m, x, top + 0.05, z, r)
      }
    } else if (word === 'tarp') {
      const [x, z] = spot(w * 0.3, 0)
      const half = Math.min(2, w * 0.7)
      const q = (u: number, v: number, h: number): [number, number, number] => [
        x + dx * u - dz * v,
        top + h,
        z + dz * u + dx * v
      ]
      const corners = [
        q(-half, -half, 2.2),
        q(half, -half, 1.9),
        q(half, half, 2.3),
        q(-half, half, 1.8)
      ]
      for (const p of corners) m.bar([p[0], top, p[2]], p, 0.025, [150, 126, 90], L.WOOD)
      const col = pick(TARP, r())
      const uv = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1]
      ] as const
      m.quad(corners, uv, L.PAINT, col)
      m.quad([corners[1], corners[0], corners[3], corners[2]], uv, L.PAINT, shade(col, 0.7))
    } else if (word === 'flags') {
      for (let i = -1; i <= 1; i++) {
        const [x, z] = spot(i * w * 0.9, -w * 1.1)
        m.bar([x, top, z], [x, top + 2.6, z], 0.02, [150, 126, 90], L.WOOD)
        pennon(m, x, top + 2, z, 0.8, 0.55, SAFFRON)
      }
    } else if (word === 'hoard') {
      // A printed hoarding stands on the roof and faces the street.
      const half = Math.min(3.2, w * 1.3)
      const [x, z] = spot(0, -w * 1.2)
      hoarding(
        m,
        [x + dx * half, z + dz * half],
        [x - dx * half, z - dz * half],
        top,
        0.7,
        half * 0.9,
        Math.floor(r() * 4)
      )
    } else if (word === 'stair') {
      const [x, z] = spot(-w * 0.8, w * 0.9)
      m.box(x, top, z, 1.2, 2.3, 1.4, dx, dz, L.OLD_SIDE, s.wall, 1 / 3)
    } else if (word === 'rail') {
      for (let i = 0; i < b.pts.length; i++) {
        const a = b.pts[i]
        const d = b.pts[(i + 1) % b.pts.length]
        for (const h of [1.25, 1.55])
          m.bar(at3(a, top + h), at3(d, top + h), 0.018, [150, 152, 156])
      }
    }
  }
}
