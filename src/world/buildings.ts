import { BUILDING, type Building, inCountry, type Point, USE, ZONE } from './data'
import { agedWall, copiedFront, roofThings, worn } from './facade'
import { halfBuilt } from './frame'
import { at3, type BuildContext, type Front, lerp, on, overhang, type Shape, spotOn } from './front'
import { parseSide } from './fronts'
import { byLake, lakeFront, lakeRoof, facesLake as overLake, towardsLake } from './lakeside'
import { atDoor } from './landmarks/clear'
import { L } from './layers'
import { hex, type MeshBuilder, type Rgb, shade, WHITE } from './mesh'
import {
  corbel,
  galleries,
  hoods,
  jetty,
  OLD_STYLE,
  oldStyle,
  tapestries,
  tinShade
} from './oldcity'
import {
  bills,
  CLOTH,
  cellUv,
  charpai,
  glow,
  hangings,
  haystack,
  hoarding,
  lights,
  mast,
  meters,
  newBoard,
  panel,
  pennon,
  planter,
  SIGN_LAYERS,
  seats,
  sheet,
  signUv,
  toran,
  wares
} from './props'
import { hash, pick, random } from './rand'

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
  '#ffffff',
  '#f3dcae',
  '#f0c9a8',
  '#c9dce6',
  '#f2d3cc',
  '#d9e4cc',
  '#b9d5e6',
  '#a6cbdd',
  '#f7e6b8'
].map(hex)
/** Ground-floor and base colours. Owners repaint what they can reach from the street. */
const BASE = [
  '#e7b98a',
  '#a9c6d6',
  '#e8c56e',
  '#d99a86',
  '#b9cfa6',
  '#c9b5d6',
  '#d8cdb8',
  '#8fb3b0',
  '#c87f62'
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
  '#c9d6df',
  '#f3b98a',
  '#a9d3c9',
  '#f2d06b',
  '#e79c94',
  '#b7c8ec'
].map(hex)
/** The lakefront: old limewash and palace cream, almost nothing else. */
const LAKE = [
  '#ffffff',
  '#fbf8ef',
  '#fdfbf4',
  '#f6ecd2',
  '#f3e2bd',
  '#fffdf6',
  '#efe0c0',
  '#f8f3e6'
].map(hex)
/** Villas around Fatehpura and Saheli Marg. */
const VILLA = ['#ffffff', '#f6f1e6', '#eee4d2', '#f3e9d8', '#e4d8c6', '#f8f6f0', '#dfe3e2'].map(hex)
const VILLAGE = ['#efe6d2', '#d8c19a', '#cfe0e6', '#e6d3b0', '#bfa27a', '#f3efe4', '#c8d8c0'].map(
  hex
)
const TRIM = ['#8c3b2c', '#5a6f7c', '#b98a3e', '#7a4f3a', '#3f6e63', '#9a5a6a', '#c26a3a'].map(hex)
/** Ground floors of schools, hospitals, and offices. */
const CIVIC = ['#c98a6a', '#d8b36a', '#8fb0a4', '#c9c2b2'].map(hex)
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
  L.SH_PUPPETS,
  L.SH_CURIO,
  L.SH_PATCH,
  L.SH_CURIO,
  L.SH_PATCH
]
/** Shops along the newer roads: glass showrooms between shutters and general stores. */
const NEW_SHOPS = [
  L.SH_GLASS,
  L.SH_KIRANA,
  L.SH_GLASS,
  L.SH_SHUT_A,
  L.SH_SHOWROOM,
  L.SH_GLASS_B,
  L.SH_SHUT_B,
  L.SH_GARAGE,
  L.SH_SHOES,
  L.SH_GLASS_B,
  L.SH_SHUT_A,
  L.SH_BAGS
]
/** Shopfronts without lettering, which can be turned round for variety. */
const MIRROR = new Set<number>([
  L.SH_SPICE,
  L.SH_CRAFT,
  L.SH_BAGS,
  L.SH_SHOES,
  L.SH_BANGLES,
  L.SH_CLOTH,
  L.SH_PUPPETS,
  L.SH_CURIO,
  L.SH_PATCH
])
const MURALS = [L.HV_MURAL, L.HV_MURAL_B, L.HV_MURAL_C]
/** Boards by number, eight to a layer, that suit what each shopfront shows. */
const TRADE: Record<number, readonly number[]> = {
  [L.SH_SPICE]: [3, 45, 18, 5, 66, 70, 61],
  [L.SH_KIRANA]: [3, 96, 0, 5, 99, 36, 103, 45, 102, 18],
  [L.SH_CRAFT]: [1, 6, 21, 22, 43, 56, 60, 67],
  [L.SH_CURIO]: [64, 63, 21, 6, 56, 1],
  [L.SH_PATCH]: [71, 1, 4, 65, 58],
  [L.SH_BANGLES]: [28, 39, 42],
  [L.SH_SHOWROOM]: [4, 120, 14, 122, 24, 1, 126],
  [L.SH_SHOES]: [29, 124, 12],
  [L.SH_BAGS]: [12, 123, 29, 60],
  [L.SH_CLOTH]: [4, 120, 14, 1, 126, 24, 58, 122, 65, 71],
  [L.SH_PUPPETS]: [21, 1],
  [L.SH_GLASS]: [13, 100, 35, 7, 114, 38, 15, 92, 31, 107, 20, 123, 33, 94, 27, 117, 9, 108, 121],
  [L.SH_GLASS_B]: [73, 88, 74, 98, 76, 90, 77, 91, 80, 93, 82, 116, 84, 92, 85, 94, 87],
  [L.SH_GARAGE]: [83, 112, 77, 113, 41, 118, 11, 115, 119, 10],
  [L.MD_DOOR]: [47, 104, 34, 105, 26, 37, 106, 72, 110, 75, 78, 109, 80]
}
const ANY = [
  2, 89, 8, 95, 111, 125, 127, 97, 10, 11, 13, 15, 16, 19, 23, 25, 26, 30, 33, 37, 40, 41, 43, 44,
  46, 59, 68
]
/** Boards of the newer city, where classes, clinics, and dealers rent the upper floors. */
const MODERN = [
  72, 104, 73, 90, 74, 105, 75, 92, 76, 106, 77, 98, 78, 107, 79, 110, 80, 111, 81, 100, 82, 108,
  84, 114, 85, 116, 86, 120, 87, 121, 34, 47, 125, 13, 15, 33, 109
]
/** Boards that guesthouses and cafes of the old city hang on their upper floors. */
const UPSTAIRS = [57, 69, 62, 59, 56, 32, 51, 55, 2, 25]
const BY_USE: Record<number, readonly number[]> = {
  [USE.hotel]: [32, 51, 55],
  [USE.school]: [48],
  [USE.hospital]: [49, 53],
  [USE.bank]: [17],
  [USE.food]: [2, 98, 19, 40, 101, 8, 0, 97, 30],
  [USE.chemist]: [9],
  [USE.mall]: [52],
  [USE.office]: [50, 54],
  [USE.hall]: [52]
}

/** Fixes a board to a wall. a is the right end seen from the street. */
function board(m: MeshBuilder, a: Point, b: Point, y: number, h: number, n: number) {
  panel(m, a, b, y, y + h, signUv(n), SIGN_LAYERS[Math.floor(n / 8)])
}

/** Height of one storey: the measured height shared between the floors. */
const floorHeight = (b: Building) => Math.max(2.7, Math.min(3.9, b.height / b.floors))

/** How far the ground floor stands above the street. Old houses and shops sit on plinths. */
const plinth = (b: Building) =>
  b.type <= BUILDING.shop && b.setback > 0.4
    ? 0.12 + Math.max(0, hash(b.seed, 9) - 0.35) * 0.62
    : 0.12

/** Total height above the front step, shared with collision and distant versions. */
export function buildingHeight(b: Building) {
  if (b.type === BUILDING.industrial) return Math.max(4.6, b.height)
  if (b.type === BUILDING.village) return 2.9 * b.floors
  if (b.type === BUILDING.temple) return 4
  if (b.type === BUILDING.mosque) return 6
  if (b.type === BUILDING.cenotaph) return 1.4
  if (b.type === BUILDING.frame) return 3.2 * b.floors
  return b.floors * floorHeight(b)
}

/** Colour of the walls, shared by near and distant versions. */
export function wallColor(b: Building): Rgb {
  const paint = b.look?.wall
  // Limewash by the lake is never far from white, so strong colours fade there.
  if (paint && byLake(b)) {
    const k = Math.max(0, Math.min(0.6, (Math.max(...paint) - Math.min(...paint) - 24) / 70))
    return [
      paint[0] + (246 - paint[0]) * k,
      paint[1] + (240 - paint[1]) * k,
      paint[2] + (226 - paint[2]) * k
    ]
  }
  if (paint) return paint
  const r = hash(b.seed, 3)
  if (b.zone === ZONE.lakefront) return pick(LAKE, r)
  if (b.type <= BUILDING.haveli) return pick(OLD, r)
  if (b.type === BUILDING.village) return pick(VILLAGE, r)
  if (b.use === USE.hospital) return pick([WHITE, hex('#f2f6f4'), hex('#f4efe2')], r)
  if (b.type === BUILDING.institution)
    return pick([hex('#f0dcae'), hex('#e9bfa0'), hex('#f5f1e6'), hex('#efcf9a')], r)
  if (b.type === BUILDING.industrial)
    return pick([hex('#c9d2d6'), hex('#b8c7cf'), hex('#d8d2c2'), hex('#9fb3bd')], r)
  if (b.type >= BUILDING.temple) return WHITE
  return pick(b.zone === ZONE.villas ? VILLA : NEW, r)
}

/** Paint of the ground floor: usually the wall colour, sometimes a stronger one. */
export function baseColor(b: Building): Rgb {
  if (b.look?.wall) return b.look.base ?? b.look.wall
  const r = hash(b.seed, 21)
  if (b.type === BUILDING.institution) return shade(pick(CIVIC, r), 1.1)
  const often = b.zone === ZONE.lakefront ? 0.1 : b.zone === ZONE.villas ? 0.12 : 0.34
  return b.type <= BUILDING.apartment && r < often
    ? shade(pick(BASE, r / often), 1.12)
    : wallColor(b)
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
      ) + plinth(b)
    )
  }
  let y = Number.POSITIVE_INFINITY
  for (const [x, z] of p) y = Math.min(y, ground(x, z))
  return y + 0.1
}

const OLD_WINDOWS = [
  L.HV_SHUT_TEAL,
  L.HV_WIN,
  L.HV_SHUT_BLUE,
  L.HV_TRIPLE,
  L.HV_SHUT_TEAL,
  L.HV_PAIR,
  L.HV_TRIPLE,
  L.MD_WIN,
  L.HV_WIN_SHUT,
  L.MD_WIN_B
]

const LAKE_WINDOWS = [
  L.LK_WIN,
  L.LK_WIN,
  L.HV_WIN_N,
  L.HV_SHUT_TEAL_N,
  L.HV_SHUT_BLUE,
  L.HV_WIN,
  L.HV_WIN_SHUT_N,
  L.HV_SHUT_BROWN,
  L.HV_PAIR
]

/** True when a wall looks onto a lane, a square, or a yard with room to walk. */
function facesOut(c: BuildContext, b: Building, x: number, z: number, nx: number, nz: number) {
  const road = c.gap(x, z)
  if (b.type > BUILDING.haveli) return road < 3.2
  if (road > 14) return false
  for (const d of [2.2, 3.4]) if (c.covered(x + nx * d, z + nz * d, b)) return false
  return true
}

const facesLake = (c: BuildContext, b: Building, x: number, z: number, nx: number, nz: number) =>
  overLake(c.shore, c.covered, b, x, z, nx, nz)

/** The upper-storey texture layer used across a whole building when it is far away. */
export function facadeLayer(b: Building) {
  if (b.look?.windows !== undefined) return b.look.windows
  const r = hash(b.seed, 5)
  // Lake houses keep to shuttered windows. Rows of dark arches belong to the palaces.
  if (byLake(b)) return pick(LAKE_WINDOWS, r)
  switch (b.type) {
    case BUILDING.oldHouse:
    case BUILDING.oldShop:
      return oldStyle(b) === OLD_STYLE.arcade ? L.HV_ARCADE : pick(OLD_WINDOWS, r)
    case BUILDING.haveli:
      return r < 0.35 ? L.HV_WIN : r < 0.6 ? L.HV_PAIR : r < 0.8 ? L.HV_WIN_SHUT : L.HV_ARCADE
    case BUILDING.house:
      return r < 0.35
        ? L.MD_WIN
        : r < 0.6
          ? L.MD_WIN_B
          : r < 0.8
            ? L.MD_SLIDE
            : r < 0.92
              ? L.MD_STONE
              : L.MD_BALC
    case BUILDING.shop:
      return r < 0.2 ? L.MD_STONE : r < 0.4 ? L.MD_SLIDE : r < 0.7 ? L.OF_STRIP : L.MD_WIN
    case BUILDING.apartment:
      return b.use === USE.hotel ? L.MD_BALC : r < 0.7 ? L.AP_WIN : L.MD_SLIDE
    case BUILDING.office:
      return r < 0.6 ? L.OF_GLASS : L.OF_STRIP
    case BUILDING.industrial:
      return r < 0.6 ? L.TIN : L.IND_WIN
    case BUILDING.institution:
      return b.use === USE.hospital && r < 0.5 ? L.OF_STRIP : r < 0.6 ? L.MD_SLIDE : L.MD_WIN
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
    fh: floorHeight(b),
    wall: wallColor(b),
    low: baseColor(b),
    r: random(b.seed * 7919 + 13)
  }
  if (b.type === BUILDING.temple) return temple(c, s)
  if (b.type === BUILDING.mosque) return mosque(c, s)
  if (b.type === BUILDING.cenotaph) return cenotaph(c.m, b, c.ground, 12)
  if (b.type === BUILDING.industrial) return shed(c, s)
  if (b.type === BUILDING.village) return hut(c, s)
  if (b.type === BUILDING.frame) return halfBuilt(c.m, b, y, 1)
  walls(c, s)
  roof(c, s)
}

export function longest(p: readonly Point[]) {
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
  const { b, y } = s
  const p = b.pts
  const front = b.front < p.length ? b.front : longest(p)
  const main = facadeLayer(b)
  const old = b.type <= BUILDING.haveli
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
        old ? L.RUBBLE : y - low > 2 ? L.ASHLAR : L.CONCRETE,
        old ? STONE : [205, 200, 190],
        150
      )
    const bays = Math.max(1, Math.round(len / (b.type === BUILDING.office ? 3.4 : 2.9)))
    const copy = b.look?.sides?.[i]
    if (copy) {
      const f: Front = { a, d, len, nx, nz, dx: (d[0] - a[0]) / len, dz: (d[1] - a[1]) / len, bays }
      copiedFront(c, s, f, parseSide(copy), roomFor(c, f))
      if (byLake(b) && facesLake(c, b, mx, mz, nx, nz))
        lakeFront(m, f, y, s.fh, s.floors, s.wall, s.low, b.seed + i, true, { cells: false })
      continue
    }
    if (!isFront) {
      const next = c.covered(mx + nx * 1.2, mz + nz * 1.2, b)
      // The side of a corner house faces a street too.
      if (
        !next &&
        len > 3.2 &&
        b.type <= BUILDING.office &&
        b.front < 200 &&
        facesOut(c, b, mx, mz, nx, nz)
      )
        frontage(c, s, a, d, len, nx, nz, bays, main, second, trim, false)
      else if (!next && len > 3.2 && byLake(b)) {
        const over = facesLake(c, b, mx, mz, nx, nz)
        if (!over && !towardsLake(c.shore, mx, mz, nx, nz))
          flank(c, s, a, d, len, nx, nz, bays, main, next)
        else {
          const f: Front = { a, d, len, nx, nz, dx: -nz, dz: nx, bays }
          lakeFront(m, f, y, s.fh, s.floors, s.wall, s.low, b.seed + Math.round(a[0]), true, {
            bays: over,
            quay: over && c.shore(mx, mz) < 7
          })
        }
      } else flank(c, s, a, d, len, nx, nz, bays, main, next)
      continue
    }
    // A house whose door opens on the ghat shows the lake its bays too.
    if (byLake(b) && len > 3.2 && facesLake(c, b, mx, mz, nx, nz)) {
      const f: Front = { a, d, len, nx, nz, dx: -nz, dz: nx, bays }
      lakeFront(m, f, y, s.fh, s.floors, s.wall, s.low, b.seed + Math.round(a[0]), true, {
        door: true
      })
    } else frontage(c, s, a, d, len, nx, nz, bays, main, second, trim, true)
  }
}

/** A wall that faces a street: doors or shops below, windows above, and everything fixed to it. */
function frontage(
  c: BuildContext,
  s: Shape,
  a: Point,
  d: Point,
  len: number,
  nx: number,
  nz: number,
  bays: number,
  main: number,
  second: number,
  trim: Rgb,
  first: boolean
) {
  const { m } = c
  const { b, y, top, floors, wall, fh } = s
  const old = b.type <= BUILDING.haveli
  const shop = b.type === BUILDING.oldShop || b.type === BUILDING.shop || b.type === BUILDING.office
  const style = old ? oldStyle(b) : -1
  const deep = style === OLD_STYLE.gallery || style === OLD_STYLE.jetty
  // Ground floor, one quad per bay.
  const doorBay = Math.floor(s.r() * bays)
  const bay: number[] = []
  const picture = shop ? 0 : (c.picture?.(b) ?? 0)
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
            : pick(b.type === BUILDING.oldShop ? SHOPS : NEW_SHOPS, s.r())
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
        k === doorBay ? L.MD_DOOR : s.r() < 0.55 ? L.MD_WIN : s.r() < 0.4 ? L.SH_SHUT_A : L.MD_BLANK
    // Painted animals and court scenes face the door from both sides.
    const figure = picture > 0 && Math.abs(k - doorBay) === 1
    if (figure) layer = picture
    const flip = figure ? k > doorBay : MIRROR.has(layer) && s.r() < 0.5
    const [u0, u1] = flip ? [1, 0] : [0, 1]
    m.wall(
      u[0],
      u[1],
      w[0],
      w[1],
      y,
      y + fh,
      u0,
      u1,
      0,
      1,
      worn(layer, b.seed),
      shop ? wall : figure ? s.wall : s.low,
      175
    )
    bay.push(layer)
  }
  if (floors > 1 && style !== OLD_STYLE.jetty) {
    const arcadeTop = b.type === BUILDING.haveli || (old && s.r() < 0.16)
    const upTo = floors - (arcadeTop && floors > 2 ? 1 : 0)
    if (old) {
      const alt = s.r() < 0.5 && bays > 1 && !deep ? second : main
      for (let k = 1; k < upTo; k++)
        agedWall(
          m,
          a,
          d,
          y + k * fh,
          y + (k + 1) * fh,
          bays,
          worn(main, b.seed),
          wall,
          b.seed + len,
          k,
          236,
          worn(alt, b.seed)
        )
    } else if (s.r() < 0.5 && bays > 1 && !deep) {
      for (let k = 0; k < bays; k++) {
        const u = lerp(a, d, k / bays)
        const w = lerp(a, d, (k + 1) / bays)
        m.wall(
          u[0],
          u[1],
          w[0],
          w[1],
          y + fh,
          y + upTo * fh,
          0,
          1,
          0,
          upTo - 1,
          k % 2 ? second : main,
          wall
        )
      }
    } else m.wall(a[0], a[1], d[0], d[1], y + fh, y + upTo * fh, 0, bays, 0, upTo - 1, main, wall)
    if (upTo < floors)
      m.wall(a[0], a[1], d[0], d[1], y + upTo * fh, top, 0, bays, 0, 1, L.HV_ARCADE, wall)
  }
  const f: Front = { a, d, len, nx, nz, dx: (d[0] - a[0]) / len, dz: (d[1] - a[1]) / len, bays }
  if (shop) shopFront(c, s, f, bay)
  else if (b.type === BUILDING.institution)
    civic(c, s, f, Math.floor(((bay.indexOf(L.MD_DOOR) + 0.5) / bays) * 1e3) / 1e3)
  else doorstep(c, s, f, bay, old)
  if (first && b.use && !shop && b.type !== BUILDING.institution) {
    const h = Math.min(0.9, len * 0.1)
    const w = Math.min(len * 0.4, h * 3.6)
    board(
      m,
      on(f, len / 2 - w, 0.1),
      on(f, len / 2 + w, 0.1),
      y + fh - 0.25,
      h,
      pick(BY_USE[b.use], s.r())
    )
  }
  if (old && floors > 1) upstairs(c, s, f, style, main, first)
  if (!deep) ledges(c, s, f, old ? wall : s.r() < 0.5 ? trim : shade(wall, 0.92))
  if (old && !deep) jharokhas(c, s, f)
  else if (b.type === BUILDING.house || b.type === BUILDING.apartment) {
    balconies(c, s, f, trim)
    if (first && b.type === BUILDING.house && floors > 1 && len > 4.5) frame(c, s, f)
  }
  if (first && b.type === BUILDING.house && b.setback > 2.2 && b.setback < 9) compound(c, s, f)
}

/** Balconies, overhangs, hoods, and boards over the street floor of an old house. */
function upstairs(
  c: BuildContext,
  s: Shape,
  f: Front,
  style: number,
  main: number,
  first: boolean
) {
  const { m } = c
  const { b, r } = s
  const room = roomFor(c, f)
  if (style === OLD_STYLE.gallery) galleries(c, s, f, room)
  else if (style === OLD_STYLE.jetty) jetty(c, s, f, main, room)
  else if (style === OLD_STYLE.windows && r() < 0.6) hoods(c, s, f)
  // Guesthouses and cafes hang a board on an upper floor.
  if (!first || f.len < 4 || r() > (b.use ? 0.7 : b.type === BUILDING.oldShop ? 0.3 : 0.08)) return
  const half = Math.min(f.len / 2 - 0.4, 1.4 + r() * 1.2)
  const out =
    style === OLD_STYLE.gallery || style === OLD_STYLE.jetty
      ? Math.min(0.95, Math.max(0.5, room + 0.45)) + 0.06
      : 0.14
  const t = half + 0.2 + r() * (f.len - half * 2 - 0.4)
  const y = s.y + s.fh * Math.min(s.floors - 1, 1 + Math.floor(r() * (s.floors - 1))) + 0.05
  const [x, z] = on(f, t, out - 0.05)
  const h = half * 0.34
  m.box(x, y, z, half + 0.03, h + 0.04, 0.04, f.dx, f.dz, L.PAINT, [70, 66, 60], 1)
  board(
    m,
    on(f, t - half, out),
    on(f, t + half, out),
    y + 0.02,
    h,
    newBoard(m, (b.use && BY_USE[b.use]) || UPSTAIRS, x, z, r())
  )
}

/** Texture of an uncared-for side: worn plaster, or bare brick on a third of the newer buildings. */
export const roughSide = (b: Building) =>
  b.type > BUILDING.haveli && hash(b.seed, 51) < 0.36 ? L.MD_SIDE : L.OLD_SIDE

/** A wall that does not face the street: party walls, weathered flanks, adverts, and windows. */
function flank(
  c: BuildContext,
  s: Shape,
  a: Point,
  d: Point,
  len: number,
  nx: number,
  nz: number,
  bays: number,
  main: number,
  next: Building | null
) {
  const { m } = c
  const { b, y, top, floors, wall, fh, r } = s
  const old = b.type <= BUILDING.haveli
  const rough = roughSide(b)
  const plain = old ? L.PLASTER_WORN : L.PLASTER
  const quad = (
    y0: number,
    y1: number,
    u: number,
    v0: number,
    v1: number,
    lay: number,
    k: Rgb,
    ao: number
  ) =>
    m.wall(
      a[0],
      a[1],
      d[0],
      d[1],
      y0,
      y1,
      u,
      u +
        (lay === main || lay === L.MD_BLANK || lay === L.HV_BLANK
          ? bays
          : len / (lay === rough ? 6 : 3)),
      v0,
      v1,
      lay,
      k,
      ao
    )
  // One tile of the rough sides covers two floors. Bare brick keeps its own colour.
  const rub = (y0: number, y1: number) => {
    const v = Math.floor(r() * 2) / 2
    quad(
      y0,
      y1,
      Math.floor(r() * 8) / 8,
      v,
      v + (y1 - y0) / fh / 2,
      rough,
      rough === L.MD_SIDE ? mix(wall, WHITE, 0.6) : wall,
      200
    )
  }
  if (next) {
    // Only what rises above the neighbour can be seen.
    const roof = Math.min(top, baseHeight(next, c.ground) + buildingHeight(next) - 0.4)
    if (roof > y) quad(y, roof, 0, 0, (roof - y) / fh, plain, wall, 190)
    if (top - Math.max(y, roof) > 0.3) rub(Math.max(y, roof), top)
    return
  }
  if (len < 2.2) {
    quad(y, top, 0, 0, floors, plain, s.wall, 190)
    return
  }
  const road = c.gap((a[0] + d[0]) / 2 + nx, (a[1] + d[1]) / 2 + nz)
  const roll = b.type <= BUILDING.apartment ? r() : 1
  if (roll < 0.42 && len > 3.4) {
    rub(y, top)
    if (old && len > 7.4 && floors > 1 && road < 30 && r() < 0.3) mural(m, a, d, len, nx, nz, y)
    else if (len > 5 && floors > 1 && road < 60 && r() < 0.6)
      advert(m, a, d, len, nx, nz, y, top, r)
  } else {
    const low =
      b.type >= BUILDING.apartment || (road < 16 && r() < 0.7)
        ? main
        : r() < 0.5
          ? old
            ? L.HV_BLANK
            : L.MD_BLANK
          : plain
    quad(y, y + fh, 0, 0, 1, low, s.low, 170)
    if (floors > 1) {
      const windows = b.type >= BUILDING.apartment || r() < 0.8
      if (windows) quad(y + fh, top, 0, 0, floors - 1, main, wall, 255)
      else rub(y + fh, top)
    }
    if (b.type === BUILDING.apartment || b.type === BUILDING.office) {
      // Painted bands at the floor lines keep tall flanks from looking blank.
      const tone = pick(BASE, hash(b.seed, 53))
      const o = 0.02
      for (let k = 1; k <= floors; k++)
        m.wall(
          a[0] + nx * o,
          a[1] + nz * o,
          d[0] + nx * o,
          d[1] + nz * o,
          y + k * fh - 0.26,
          y + k * fh + 0.1,
          0,
          len / 3,
          0,
          0.12,
          L.PLASTER,
          tone
        )
    }
    if (r() < 0.55) skirting(m, a, d, nx, nz, y, 0.5 + r() * 0.3, s)
  }
  if (road < 7 && len > 2.6 && r() < 0.5)
    bills(m, a, d, y + 0.95 + r() * 0.3, r, 3 + Math.floor(r() * 5))
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t
]

/** The painted band along the foot of a wall that hides splashes. */
function skirting(
  m: MeshBuilder,
  a: Point,
  d: Point,
  nx: number,
  nz: number,
  y: number,
  h: number,
  s: Shape
) {
  const o = 0.018
  const l = Math.hypot(d[0] - a[0], d[1] - a[1]) / 3
  m.wall(
    a[0] + nx * o,
    a[1] + nz * o,
    d[0] + nx * o,
    d[1] + nz * o,
    y - 0.02,
    y + h,
    0,
    l,
    0,
    h / 3,
    L.PLASTER_WORN,
    pick(BASE, hash(s.b.seed, 23)),
    150
  )
}

/** Paints the long royal procession along a blank wall. */
function mural(m: MeshBuilder, a: Point, d: Point, len: number, nx: number, nz: number, y: number) {
  const w = 3.45
  const at = (t: number): Point => [
    a[0] + ((d[0] - a[0]) * t) / len + nx * 0.02,
    a[1] + ((d[1] - a[1]) * t) / len + nz * 0.02
  ]
  for (const k of [0, 1])
    panel(
      m,
      at(len / 2 - w + k * w),
      at(len / 2 + k * w),
      y + 0.75,
      y + 2.75,
      [0.002, k ? 0.502 : 0.002, 0.998, k ? 0.998 : 0.498],
      L.PROCESSION
    )
}

/** Paints one of the wall adverts onto a blank wall, as wide as the wall allows. */
function advert(
  m: MeshBuilder,
  a: Point,
  d: Point,
  len: number,
  nx: number,
  nz: number,
  y: number,
  top: number,
  r: () => number
) {
  const w = Math.min(7, len - 0.8) / 2
  const h = Math.min(w * 1.5, top - y - 1.6)
  const at = 0.5 + (r() - 0.5) * (1 - (w * 2 + 0.6) / len)
  const on = (t: number): Point => [
    a[0] + (d[0] - a[0]) * t + nx * 0.02,
    a[1] + (d[1] - a[1]) * t + nz * 0.02
  ]
  const low = y + 1.1 + r() * Math.max(0, top - y - h - 1.6)
  panel(
    m,
    on(at - w / len),
    on(at + w / len),
    low,
    low + h,
    cellUv(Math.floor(r() * 4), 2, 2),
    r() < 0.5 ? L.AD_A : L.AD_B
  )
}

/** Metres of free ground between a front wall and the nearest road, at its tightest point. */
function roomFor(c: BuildContext, f: Front) {
  let room = 9
  const n = Math.max(2, Math.ceil(f.len / 2.5))
  for (let i = 0; i <= n; i++) room = Math.min(room, c.gap(...on(f, (f.len * i) / n, 0)))
  return room
}

/** Street level of a house: steps, a painted band, a garland, pots, seats, meters, and paper bills. */
function doorstep(c: BuildContext, s: Shape, f: Front, bay: number[], old: boolean) {
  const { m, ground, solid } = c
  const { r } = s
  const w = f.len / f.bays
  const room = roomFor(c, f)
  const depth = Math.min(1.1, room)
  const band = r() < 0.55
  for (let k = 0; k < f.bays; k++) {
    const mid = (k + 0.5) * w
    const door = bay[k] === L.HV_DOOR || bay[k] === L.MD_DOOR
    if (door) {
      const [gx, gz] = on(f, mid, 0.5)
      const g = ground(gx, gz)
      const n = Math.min(3, Math.floor((s.y - g) / 0.17), Math.floor((room + 0.15) / 0.3))
      for (let q = 0; q < n; q++) {
        // Each step reaches further out and sits lower.
        const out = 0.3 * (q + 1)
        const [x, z] = on(f, mid, out / 2)
        const h = (s.y - g) * (1 - q / n)
        m.box(
          x,
          g - 0.2,
          z,
          w * 0.36,
          h + 0.2,
          out / 2,
          f.dx,
          f.dz,
          old ? L.ASHLAR : L.CONCRETE,
          [222, 212, 192],
          1 / 2
        )
        if (h > 0.25) solid.box(x, g - 0.2, z, w * 0.36, h + 0.2, out / 2, f.dx, f.dz)
      }
      if (r() < (old ? 0.3 : 0.15))
        toran(
          m,
          at3(on(f, mid - w * 0.27, 0.1), s.y + 2.55),
          at3(on(f, mid + w * 0.27, 0.1), s.y + 2.55),
          3,
          0.07
        )
      continue
    }
    if (band && bay[k] !== L.SH_SHUT_A) {
      const e = on(f, k * w, 0)
      const g = on(f, (k + 1) * w, 0)
      skirting(m, e, g, f.nx, f.nz, s.y, 0.56, s)
    }
    const blank = bay[k] === L.HV_BLANK || bay[k] === L.MD_BLANK || bay[k] === L.SH_SHUT_A
    if (depth < 0.4) {
      if (blank && r() < 0.35) bills(m, on(f, k * w, 0), on(f, (k + 1) * w, 0), s.y + 0.9, r, 3)
      continue
    }
    const [gx, gz] = on(f, mid, 0.3)
    const y = ground(gx, gz)
    const roll = r()
    if (roll < 0.15)
      for (let q = 0; q < 2; q++) {
        const [x, z] = on(f, mid + (q - 0.5) * 0.6, 0.24)
        planter(m, x, y, z, r)
      }
    else if (roll < 0.23) seats(m, spotOn(f, mid, y), w * 0.4, r, solid)
    else if (roll < 0.38) {
      wares(m, spotOn(f, mid, y), w * 0.25, depth, 3, r)
      const [bx, bz] = on(f, mid, depth / 2)
      solid.box(bx, y, bz, w * 0.25, 0.6, depth / 2, f.dx, f.dz)
    } else if (roll < 0.45 && depth > 1) charpai(m, spotOn(f, mid, y, 0.55), r, solid)
    else if (roll < 0.65 && blank) bills(m, on(f, k * w, 0), on(f, (k + 1) * w, 0), s.y + 0.9, r, 4)
  }
  if (r() < 0.45) meters(m, spotOn(f, 0.3 + r() * 0.3, s.y), s.y + s.fh + 0.4, r)
}

/** A marble dealer's yard: polished slabs leaning on frames, rough blocks, and a blue gantry crane over them. */
function marbleYard(c: BuildContext, s: Shape, f: Front) {
  const { m, solid, ground } = c
  if (s.b.setback < 11 || f.len < 9) return
  const deep = Math.min(s.b.setback - 3, 14)
  const mid = f.len / 2
  const clear = (t: number, o: number) => {
    const [x, z] = on(f, t, o)
    return !c.covered(x, z, s.b) && c.gap(x, z) > 1.6
  }
  const half = Math.min(6, f.len / 2 - 1)
  for (const t of [mid - half, mid, mid + half])
    for (const o of [3, deep / 2 + 1, deep]) if (!clear(t, o)) return
  const tones: Rgb[] = [
    [240, 238, 232],
    [214, 226, 214],
    [232, 214, 200],
    [198, 202, 204]
  ]
  for (let i = 0; i < 5; i++) {
    const t = mid - half + 0.6 + ((half * 2 - 1.2) * i) / 4
    const [x, z] = on(f, t, 3.4)
    const g = ground(x, z)
    const tone = pick(tones, s.r())
    // Slabs stand on edge, a hand's width apart, in a steel frame.
    for (let k = 0; k < 4; k++) {
      const [u, v] = on(f, t + (k - 1.5) * 0.26, 3.4)
      m.box(u, g + 0.15, v, 0.03, 1.7 + s.r() * 0.3, 1.25, f.dx, f.dz, L.MARBLE, tone, 1 / 2)
    }
    m.box(x, g, z, 0.7, 0.15, 1.35, f.dx, f.dz, L.PAINT, [92, 74, 58])
    solid.box(x, g, z, 0.7, 1.9, 1.35, f.dx, f.dz)
  }
  for (let i = 0; i < 4; i++) {
    const [x, z] = on(f, mid - half + 1.4 + s.r() * (half * 2 - 2.8), deep - 1.2 - s.r() * 2)
    const g = ground(x, z)
    const h = 0.8 + s.r() * 0.7
    m.box(x, g - 0.1, z, 1.1, h, 0.7, f.dx, f.dz, L.MARBLE, pick(tones, s.r()), 1 / 2)
    solid.box(x, g - 0.1, z, 1.1, h, 0.7, f.dx, f.dz)
  }
  const blue: Rgb = [48, 96, 158]
  const o = deep / 2 + 1.4
  const h = 5.6
  const base = ground(...on(f, mid, o))
  for (const e of [-1, 1])
    for (const q of [-1.1, 1.1]) {
      const foot = on(f, mid + e * half, o + q)
      m.bar(
        at3(foot, ground(...foot)),
        at3(on(f, mid + e * half, o + q * 0.2), base + h),
        0.09,
        blue
      )
      solid.box(foot[0], base, foot[1], 0.15, 3, 0.15, 1, 0)
    }
  const [bx, bz] = on(f, mid, o)
  m.box(bx, base + h, bz, half + 0.8, 0.5, 0.14, f.dx, f.dz, L.PAINT, [226, 178, 40], 1, true, true)
  const at = mid + (s.r() - 0.5) * half
  const [hx, hz] = on(f, at, o)
  m.box(hx, base + h - 0.45, hz, 0.4, 0.45, 0.3, f.dx, f.dz, L.PAINT, blue, 1, true, true)
  m.bar([hx, base + h - 0.4, hz], [hx, base + 2.6, hz], 0.025, [50, 50, 52])
}

/** The front of a school, hospital, or office: a porch, a name board, a flag, and a wall along the road. */
function civic(c: BuildContext, s: Shape, f: Front, door: number) {
  const { m, ground, solid } = c
  const { b, y, fh } = s
  const t = f.len * door
  const w = Math.min(2.4, f.len * 0.2)
  if (b.setback > 2.6) {
    const [x, z] = on(f, t, 1.1)
    m.box(x, y + fh - 0.3, z, w, 0.22, 1.1, f.dx, f.dz, L.WHITE, s.low, 1 / 3, true, true)
    for (const e of [-w + 0.2, w - 0.2]) {
      const [px, pz] = on(f, t + e, 2)
      const g = ground(px, pz) - 0.2
      m.box(px, g, pz, 0.16, y + fh - 0.3 - g, 0.16, f.dx, f.dz, L.WHITE, WHITE, 1, false)
      solid.box(px, g, pz, 0.16, 2.6, 0.16, f.dx, f.dz)
    }
  }
  if (b.use) {
    const h = Math.min(1.1, f.len * 0.09)
    const half = Math.min(f.len * 0.42, h * 3.8)
    const mid = Math.max(half + 0.1, Math.min(f.len - half - 0.1, t))
    board(
      m,
      on(f, mid - half, 0.08),
      on(f, mid + half, 0.08),
      y + fh + 0.02,
      h,
      pick(BY_USE[b.use], s.r())
    )
  }
  if (b.use === USE.school && b.setback > 3) {
    const [x, z] = on(f, Math.min(f.len - 0.5, t + 4), 2.6)
    const g = ground(x, z)
    m.bar([x, g, z], [x, g + 7, z], 0.035, [226, 226, 222])
  }
  if (b.setback > 3 && b.setback < 24) compound(c, s, f)
}

/** Projecting sunshades at each floor line. */
function ledges(c: BuildContext, s: Shape, f: Front, col: Rgb) {
  const depth = s.b.type <= BUILDING.haveli ? 0.38 : 0.55
  const shop =
    s.b.type === BUILDING.oldShop || s.b.type === BUILDING.shop || s.b.type === BUILDING.office
  for (let k = 1; k <= s.floors; k++) {
    // Shop signs fill the first floor line.
    if ((k === 1 && shop) || (k < s.floors && s.r() < 0.3)) continue
    const y = s.y + k * s.fh - 0.06
    const [x, z] = on(f, f.len / 2, depth / 2)
    c.m.box(x, y, z, f.len / 2, 0.1, depth / 2, f.dx, f.dz, L.WHITE, col, 1 / 3, true, true)
  }
}

/** Outline of the small dome over a balcony, spike included. */
const CUPOLA = [
  [1.03, 0],
  [0.98, 0.5],
  [0.5, 0.98],
  [0.09, 1.12],
  [0.001, 1.6]
] as const

/** Overhanging carved balcony windows on brackets, some with a small dome. */
function jharokhas(c: BuildContext, s: Shape, f: Front) {
  const { m } = c
  const haveli = s.b.type === BUILDING.haveli
  if (s.floors < 2 || f.len < 3 || (!haveli && oldStyle(s.b) !== OLD_STYLE.jharokha)) return
  const n = haveli || f.len > 7 ? Math.min(3, Math.max(1, Math.floor(f.len / 5))) : 1
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * f.len
    const w = Math.min(f.len / n - 0.5, haveli ? 2.6 : 2.0) / 2
    if (w < 0.5) continue
    const k = 1 + Math.floor(s.r() * (s.floors - 1))
    const y = s.y + k * s.fh + 0.1
    const deep = 0.42
    const col = shade(s.wall, 1.02)
    if (k < 3) overhang(c.solid, f, t, w, y, 2.6, deep * 2)
    const [x, z] = on(f, t, deep)
    m.box(x, y, z, w, 0.06, deep, f.dx, f.dz, L.WHITE, col, 1, false, true)
    // One arcade across the front and a single arch on each side.
    const [l, q] = [on(f, t + w, deep * 2), on(f, t - w, deep * 2)]
    m.wall(...q, ...l, y, y + 2.55, 0, w > 0.8 ? 1 : 2 / 3, 0, 1, L.HV_ARCADE, col)
    m.wall(...l, ...on(f, t + w, 0), y, y + 2.55, 0, 1 / 3, 0, 1, L.HV_ARCADE, col)
    m.wall(...on(f, t - w, 0), ...q, y, y + 2.55, 0, 1 / 3, 0, 1, L.HV_ARCADE, col)
    // The box above gets the arcade on every face; brackets carry it.
    for (const q of [-0.8, 0.8]) corbel(m, f, t + q * w, y, deep * 2, 0.6, 0.09, col)
    const [ex, ez] = on(f, t, deep + 0.05)
    m.box(ex, y + 2.55, ez, w + 0.28, 0.1, deep + 0.33, f.dx, f.dz, L.WHITE, col, 1, true, true)
    if (haveli || s.r() < 0.4)
      m.lathe(
        ex,
        y + 2.64,
        ez,
        CUPOLA.map(([q, h]) => [q * Math.min(w * 0.82, deep + 0.15), h * 0.6] as const),
        6,
        L.WHITE,
        col
      )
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
      const y = s.y + k * s.fh
      if (k < 3) overhang(c.solid, f, t, w, y - 0.12, 1.05, out)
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
      if (s.r() < 0.3)
        for (let q = 0; q < 3; q++) {
          const [px, pz] = on(f, t + (q - 1) * w * 0.55, out - 0.25)
          planter(m, px, y + (solid ? 0.35 : 0.02), pz, s.r)
        }
      if (s.r() < 0.4)
        laundry(m, on(f, t - w * 0.8, out - 0.15), on(f, t + w * 0.8, out - 0.15), y + 1.75, s.r)
    }
}

/** Bold paints of the concrete frames on newer houses. */
const FRAME = [
  '#b23a2a',
  '#d9772b',
  '#5d2f3a',
  '#2f6a8c',
  '#3f7f57',
  '#e0b23a',
  '#4a4d52',
  '#8a4f9c'
].map(hex)

/** The painted concrete frame, grooved tower, or tiled band that Udaipur's newer houses wear on the street side. */
function frame(c: BuildContext, s: Shape, f: Front) {
  const { m } = c
  const kind = hash(s.b.seed, 71)
  if (kind > 0.72) return
  const col = pick(FRAME, hash(s.b.seed, 72))
  const slab = (
    t: number,
    half: number,
    y0: number,
    y1: number,
    out: number,
    k: Rgb,
    layer: number = L.PLASTER
  ) => {
    const [x, z] = on(f, t, out / 2)
    m.box(x, y0, z, half, y1 - y0, out / 2, f.dx, f.dz, layer, k, 1 / 3, true, true)
  }
  const y = s.y + s.fh
  if (kind < 0.34) {
    // A deep frame round the upper floors.
    const [a, b] = [f.len * 0.52, f.len * 0.97]
    for (const t of [a, b]) slab(t, 0.12, y - 0.1, s.top + 0.35, 0.62, col)
    slab((a + b) / 2, (b - a) / 2 + 0.12, s.top + 0.1, s.top + 0.35, 0.62, col)
    slab((a + b) / 2, (b - a) / 2, y - 0.14, y + 0.02, 0.6, shade(col, 0.8))
  } else if (kind < 0.55) {
    // A stair tower with raised grooves that climbs past the roof.
    const t = f.len * 0.12
    slab(t, 0.75, s.y, s.top + 1.5, 0.3, shade(s.wall, 1.04))
    for (const q of [-0.45, 0, 0.45]) slab(t + q, 0.07, s.y + 2.6, s.top + 1.6, 0.36, col)
  } else {
    // Stone tiles round the ground floor and a coloured band at each floor line.
    slab(f.len / 2, f.len / 2, s.y, s.y + 0.95, 0.04, [214, 186, 160], L.ASHLAR)
    for (let k = 1; k <= s.floors; k++)
      slab(f.len / 2, f.len / 2 + 0.04, s.y + k * s.fh - 0.3, s.y + k * s.fh - 0.06, 0.09, col)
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
function shopFront(c: BuildContext, s: Shape, f: Front, bay: number[]) {
  const { m, ground, solid } = c
  const w = f.len / f.bays
  // The ledge stays off the road where the lane is tight.
  const room = roomFor(c, f)
  const deep = Math.max(0.24, Math.min(0.64, room + 0.1))
  const [sx, sz] = on(f, f.len / 2, deep / 2)
  const g = ground(...on(f, f.len / 2, 0.5))
  m.box(sx, s.y - 0.9, sz, f.len / 2, 0.92, deep / 2, f.dx, f.dz, L.PAVER, [205, 196, 180], 1 / 2)
  if (s.y - g > 0.25 && room > 0) {
    solid.box(sx, g - 0.2, sz, f.len / 2, s.y - g + 0.2, deep / 2, f.dx, f.dz)
    if (room > 0.9) {
      const [x, z] = on(f, f.len / 2, deep + 0.14)
      m.box(
        x,
        g - 0.3,
        z,
        f.len * 0.42,
        0.3 + (s.y - g) / 2,
        0.15,
        f.dx,
        f.dz,
        L.PAVER,
        [176, 167, 152],
        1 / 2
      )
    }
  }
  if (hash(s.b.seed, 33) < (inCountry(sx, sz) ? 0.2 : 0.7))
    glow(c.lamps, ...at3(on(f, f.len / 2, 1.4), s.y + 2.6))
  if (s.b.type >= BUILDING.shop && s.floors > 1)
    // Classes, clinics, and dealers upstairs hang their boards between the windows.
    for (let i = 0; i < Math.min(3, s.floors - 1); i++) {
      if (hash(s.b.seed, 150 + i) > 0.6) continue
      const half = Math.min(f.len * 0.42, 2.1 + hash(s.b.seed, 154 + i) * 1.4)
      const t = half + 0.15 + hash(s.b.seed, 158 + i) * (f.len - half * 2 - 0.3)
      const y = s.y + (i + 1) * s.fh - 0.22
      const [x, z] = on(f, t, 0.1)
      const n = newBoard(m, MODERN, x, z, hash(s.b.seed, 162 + i))
      m.box(x, y, z, half, half * 0.26, 0.08, f.dx, f.dz, L.PAINT, [66, 66, 70], 1, true, true)
      board(m, on(f, t - half, 0.2), on(f, t + half, 0.2), y + 0.02, half * 0.25, n)
    }
  let k = 0
  while (k < f.bays) {
    const span = Math.min(f.bays - k, s.r() < 0.35 ? 2 : 1)
    const mid = (k + span / 2) * w
    const half = (span * w) / 2 - 0.12
    const sign = newBoard(
      m,
      (k === 0 && BY_USE[s.b.use]) || TRADE[bay[k]] || (s.b.type > BUILDING.haveli ? MODERN : ANY),
      ...on(f, mid, 0),
      s.r()
    )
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
    board(m, l, r, y, h, sign)
    const old = s.b.type === BUILDING.oldShop
    // A shade stops near the edge of the road, so it never hangs in a driver's view.
    const reach = Math.max(0.4, room + 0.35)
    const cover = (o: number) =>
      solid.shade(
        at3(on(f, mid - half, 0.1), s.y + 2.66),
        at3(on(f, mid + half, 0.1), s.y + 2.66),
        at3(on(f, mid + half, o), s.y + 2.1),
        at3(on(f, mid - half, o), s.y + 2.1)
      )
    if (old && s.r() < 0.34) {
      const o = Math.min(0.9 + s.r() * 0.7, reach)
      tinShade(m, f, mid, half + 0.08, s.y + 2.7, o, s.r)
      cover(o)
    } else if (s.r() < 0.5) {
      const col = pick(CLOTH, s.r())
      const o = Math.min(1.25 + s.r() * 0.5, reach)
      cover(o)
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
      // A lit blade sign that sticks out over the lane.
      const p = on(f, mid + half * 0.8, 0.18)
      const q = on(f, mid + half * 0.8, 1.18)
      const uv = cellUv(Math.floor(s.r() * 4), 2, 2)
      panel(m, p, q, y + 0.75, y + 1.5, uv, L.HOARD)
      panel(m, q, p, y + 0.75, y + 1.5, uv, L.HOARD)
    }
    const front = bay[k]
    const shut = front === L.SH_SHUT_A || front === L.SH_SHUT_B || front === L.MD_DOOR
    const cloth =
      front === L.SH_CLOTH ||
      front === L.SH_CRAFT ||
      front === L.SH_SHOWROOM ||
      front === L.SH_PUPPETS ||
      front === L.SH_PATCH ||
      front === L.SH_CURIO
    if (old && s.floors > 1 && s.r() < (cloth ? 0.5 : 0.08))
      tapestries(
        m,
        f,
        mid - half,
        mid + half,
        s.y + s.fh + 1.5 + s.r() * 0.7,
        (oldStyle(s.b) === OLD_STYLE.gallery
          ? Math.min(0.95, Math.max(0.5, room + 0.45))
          : oldStyle(s.b) === OLD_STYLE.jetty
            ? Math.min(0.7, Math.max(0.35, room + 0.3))
            : 0.04) + 0.08,
        s.r
      )
    if (shut) {
      if (room > 0.35 && s.r() < 0.35) seats(m, spotOn(f, mid, s.y), Math.min(0.9, half), s.r)
      else if (s.r() < 0.4) bills(m, on(f, mid - half, 0), on(f, mid + half, 0), s.y + 0.8, s.r, 4)
    } else if (front === L.SH_GLASS) {
      if (s.r() < 0.5)
        for (const e of [-0.9, 0.05]) {
          const [x, z] = on(f, mid + half * e, 0.25)
          planter(m, x, s.y, z, s.r)
        }
    } else {
      const roll = s.r()
      const kind = cloth
        ? 2
        : front === L.SH_SPICE
          ? 1
          : front === L.SH_KIRANA
            ? roll < 0.4
              ? 0
              : roll < 0.7
                ? 1
                : 4
            : roll < 0.4
              ? 4
              : 3
      // Stock covers half of the ledge and leaves a way in.
      if (room > 0.15 && s.r() < 0.72) {
        const side = s.r() < 0.5 ? -1 : 1
        const t = mid + side * half * 0.48
        wares(m, spotOn(f, t, s.y), half * 0.5, deep, kind, s.r)
        const [x, z] = on(f, t, deep / 2)
        solid.box(x, s.y, z, half * 0.5, 0.7, deep / 2, f.dx, f.dz)
      }
      if (s.r() < (cloth ? 0.85 : 0.4))
        hangings(
          m,
          spotOn(f, mid, s.y),
          half * 0.92,
          s.y + 2.62,
          0.2 + s.r() * 0.25,
          cloth ? 0 : 1,
          s.r
        )
    }
    if (s.r() < 0.26)
      lights(
        m,
        at3(on(f, mid - half, 0.3), y - 0.02),
        at3(on(f, mid + half, 0.3), y - 0.02),
        0.12,
        s.r() < 0.5,
        0.4
      )
    else if (s.r() < 0.14)
      toran(
        m,
        at3(on(f, mid - half, 0.22), y - 0.04),
        at3(on(f, mid + half, 0.22), y - 0.04),
        4,
        0.08
      )
    k += span
  }
  if (s.r() < 0.4) meters(m, spotOn(f, 0.15, s.y), s.y + s.fh + 0.6, s.r)
  if (s.b.type === BUILDING.office && s.floors > 2) {
    const h = 1.1
    const half = Math.min(4.4, f.len / 2 - 0.4)
    const l = on(f, f.len / 2 - half, 0.3)
    const r = on(f, f.len / 2 + half, 0.3)
    board(m, l, r, s.top + 0.1, h, pick(BY_USE[s.b.use] || ANY, s.r()))
  }
}

/** A boundary wall with a steel gate in front of a house. */
function compound(c: BuildContext, s: Shape, f: Front) {
  const { m, ground } = c
  const out = s.b.setback - 0.5
  const gate = 0.25 + s.r() * 0.5
  const h = 1.35
  const col = s.r() < 0.5 ? s.wall : shade(s.wall, 0.9)
  // A stall on the street side of this yard keeps its counter clear.
  for (let t = 0; t <= f.len; t += 1.5) if (atDoor(...on(f, t, out))) return
  const seg = (u: number, v: number) => {
    if ((v - u) * f.len < 0.4) return
    const a = on(f, u * f.len, out)
    const b = on(f, v * f.len, out)
    if (c.covered((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, s.b)) return
    // No yard reaches into a road that bends or joins in front of the house.
    if ([0, 0.25, 0.5, 0.75, 1].some(k => c.gap(...lerp(a, b, k)) < 0.15)) return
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
    c.solid.box(
      (a[0] + b[0]) / 2,
      g - 0.3,
      (a[1] + b[1]) / 2,
      ((v - u) * f.len) / 2,
      h + 0.3,
      0.12,
      f.dx,
      f.dz
    )
  }
  const gw = Math.min(0.45, 3 / f.len) / 2
  seg(0, gate - gw)
  seg(gate + gw, 1)
  if ([gate - gw, gate + gw].some(e => c.gap(...on(f, e * f.len, out)) < 0.25)) return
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

/** True for the few tall buildings that carry a phone mast. Shared with the distant version. */
export const hasMast = (b: Building) =>
  b.type >= BUILDING.shop && b.type <= BUILDING.office && b.floors > 2 && hash(b.seed, 31) < 0.05

/** True for roofs over busy roads that carry a printed hoarding. Shared with the distant version. */
export const hasHoarding = (b: Building) =>
  b.type >= BUILDING.shop &&
  b.type <= BUILDING.office &&
  b.front < b.pts.length &&
  b.setback < 14 &&
  hash(b.seed, 41) < 0.3

/** Flat roof with a parapet, plus the tanks, stair heads, rooms, cafes, and canopies that fill Udaipur's skyline. */
function roof(c: BuildContext, s: Shape) {
  const { m } = c
  const { b, top, r } = s
  const p = b.pts
  const old = b.type <= BUILDING.haveli
  m.cap(p, top, old ? L.PAVER : L.CONCRETE, old ? [214, 204, 186] : [206, 202, 194], 1 / 3)
  const area = areaOf(p)
  const cafe =
    old &&
    area > 50 &&
    b.floors > 1 &&
    (byLake(b) ? hash(b.seed, 120) < 0.3 : r() < (b.type === BUILDING.haveli ? 0.5 : 0.2))
  // Pierced stone rails crown the better houses. The strip comes from the arcade's balustrade.
  const jali = old && r() < 0.42
  const h = jali ? 0.85 : 0.5 + r() * 0.65
  const cap = r() < 0.5 ? s.low : shade(s.wall, 0.86)
  for (let i = 0; i < p.length; i++) {
    const a = p[i]
    const d = p[(i + 1) % p.length]
    const l = Math.hypot(d[0] - a[0], d[1] - a[1])
    if (l < 0.3) continue
    if (jali) {
      m.wall(a[0], a[1], d[0], d[1], top, top + h, 0, l / 3, 0.02, 0.264, L.HV_ARCADE, s.wall)
      m.wall(
        d[0],
        d[1],
        a[0],
        a[1],
        top,
        top + h,
        0,
        l / 3,
        0.02,
        0.264,
        L.HV_ARCADE,
        shade(s.wall, 0.9)
      )
      continue
    }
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
    if (i === b.front) {
      const dx = (d[0] - a[0]) / l
      const dz = (d[1] - a[1]) / l
      m.box(
        (a[0] + d[0]) / 2,
        top + h - 0.02,
        (a[1] + d[1]) / 2,
        l / 2 + 0.06,
        0.09,
        0.14,
        dx,
        dz,
        L.WHITE,
        cap,
        1 / 3,
        true,
        true
      )
    }
  }
  if (area < 24) return
  const [cx, cz] = centroid(p)
  const i = b.front < p.length ? b.front : longest(p)
  const a = p[i]
  const d = p[(i + 1) % p.length]
  const l = Math.hypot(d[0] - a[0], d[1] - a[1])
  const dx = (d[0] - a[0]) / l
  const dz = (d[1] - a[1]) / l
  const raised = byLake(b) && !cafe && lakeRoof(m, b, top, s.wall, s.fh, dx, dz, true)
  if (b.look?.roof !== undefined) return roofThings(c, s, [cx, cz], dx, dz)
  if (raised) return
  // Spots stay between the middle of the roof and its corners, which keeps them inside convex outlines.
  const spot = (k: number, t: number) => lerp([cx, cz], p[k % p.length], t)
  const k0 = Math.floor(r() * p.length)
  if (hasMast(b)) mast(m, cx, top, cz, 9 + b.floors, 1)
  else if (area > 40 && r() < 0.8) {
    // A stair head, or on larger roofs a whole room with its own window and door.
    const room = area > 75 && r() < 0.6
    const [x, z] = spot(k0, room ? 0.3 : 0.38)
    const hx = room ? 1.6 + r() * Math.min(2, area / 90) : 1.3
    const hz = room ? 1.5 + r() * 0.7 : 1.15
    const tall = room ? 2.7 : 2.3
    m.box(
      x,
      top,
      z,
      hx,
      tall,
      hz,
      dx,
      dz,
      room ? (old ? L.MD_WIN_B : L.MD_WIN) : L.PLASTER_WORN,
      room && r() < 0.5 ? s.low : shade(s.wall, 0.96),
      1 / 3,
      false
    )
    const tin = r() < 0.3
    m.box(
      x,
      top + tall,
      z,
      hx + 0.25,
      0.12,
      hz + 0.25,
      dx,
      dz,
      tin ? L.TIN : L.CONCRETE,
      tin ? [170, 190, 200] : [215, 210, 200],
      1 / 3,
      true,
      true
    )
    if (room && r() < 0.6) tank(m, x + dx * hx * 0.4, top + tall + 0.12, z + dz * hx * 0.4, r)
  }
  if (r() < 0.75) {
    const [x, z] = spot(k0 + 1, 0.5)
    const raised = r() < 0.5 ? 1 : 0.15
    m.box(x, top, z, 0.62, raised, 0.62, dx, dz, L.BRICK, [225, 205, 190])
    tank(m, x, top + raised, z, r)
    if (area > 110) {
      const [u, v] = spot(k0 + 1, 0.72)
      tank(m, u, top, v, r)
    }
  }
  const style = r()
  if (cafe) return rooftopCafe(c, s, [cx, cz], h, dx, dz)
  if (b.type === BUILDING.haveli && area > 60) {
    for (let q = 0; q < Math.min(4, p.length); q++) {
      if (q && r() < 0.45) continue
      const [x, z] = spot(q, 0.78)
      m.chhatri(x, top + h * 0.6, z, 0.85, 1.7, dx, dz, s.wall, r() < 0.7 ? 4 : 8, 8)
    }
  } else if (style < 0.36) {
    const u = spot(k0 + 2, 0.7)
    const v = spot(k0 + 3, 0.7)
    for (const q of [u, v]) m.bar([q[0], top, q[1]], [q[0], top + 1.9, q[1]], 0.03, [120, 110, 100])
    laundry(m, u, v, top + 1.85, r)
  } else if (style < 0.5) {
    // Bare columns with rebar, left for the next floor.
    for (let q = 0; q < Math.min(p.length, 4); q++) {
      const [x, z] = spot(q, 0.86)
      m.box(x, top, z, 0.15, 0.9, 0.15, dx, dz, L.CONCRETE, [190, 186, 178])
      m.bar([x, top + 0.9, z], [x, top + 1.7, z], 0.02, [120, 70, 48])
    }
  } else if (style < 0.62) {
    // Green net or tin over a corner of the terrace.
    const u = spot(k0 + 2, 0.75)
    const v = spot(k0 + 3, 0.75)
    const w = lerp([cx, cz], v, 0.15)
    const x = lerp([cx, cz], u, 0.15)
    const y = top + 2.3
    for (const q of [u, v, w, x]) m.bar([q[0], top, q[1]], [q[0], y, q[1]], 0.03, [130, 126, 120])
    sheet(
      m,
      [at3(u, y), at3(v, y), at3(w, y + 0.3), at3(x, y + 0.3)],
      [0, 0, 1.4, 1],
      r() < 0.5 ? L.TIN : L.WHITE,
      r() < 0.6 ? [84, 142, 98] : [120, 160, 190]
    )
  } else if (style < 0.72)
    for (let q = 0; q < 4; q++) {
      const [x, z] = lerp(lerp([cx, cz], a, 0.86), lerp([cx, cz], d, 0.86), (q + 0.5) / 4)
      planter(m, x, top, z, r)
    }
  if (hasHoarding(b) && l > 6.5) {
    const w = Math.min(7, l - 1) / 2
    const at = (t: number): Point => [a[0] + dx * t - dz * 0.5, a[1] + dz * t + dx * 0.5]
    hoarding(
      m,
      at(l / 2 - w),
      at(l / 2 + w),
      top,
      h + 0.4,
      w * 1.4,
      Math.floor(hash(b.seed, 42) * 4)
    )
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
      7,
      L.PAINT,
      [214, 216, 218]
    )
  }
}

/** A plastic water tank. */
function tank(m: MeshBuilder, x: number, y: number, z: number, r: () => number) {
  const k = r()
  m.lathe(
    x,
    y,
    z,
    [
      [0.62, 0],
      [0.62, 1],
      [0.24, 1.34],
      [0.001, 1.36]
    ],
    6,
    L.PAINT,
    k < 0.6 ? [38, 40, 44] : k < 0.8 ? [226, 226, 222] : k < 0.92 ? [58, 104, 160] : [196, 160, 60]
  )
}

/** A rooftop restaurant: canopy, tables, plants, strings of bulbs, and a sign over the street. */
function rooftopCafe(c: BuildContext, s: Shape, mid: Point, h: number, dx: number, dz: number) {
  const { m } = c
  const { top, r } = s
  const p = s.b.pts
  const at = (u: number, v: number, y: number): [number, number, number] => [
    mid[0] + dx * u - dz * v,
    top + y,
    mid[1] + dz * u + dx * v
  ]
  const w = Math.min(3.2, Math.sqrt(areaOf(p)) * 0.3)
  const posts = [
    at(-w, -w * 0.7, 0),
    at(w, -w * 0.7, 0),
    at(w, w * 0.7, 0),
    at(-w, w * 0.7, 0)
  ] as const
  for (const q of posts) m.bar(q, [q[0], top + 2.5, q[2]], 0.04, [96, 78, 62])
  const [e, f, g, k] = posts.map(q => [q[0], top + 2.5, q[2]] as const)
  const tone = pick(CLOTH, r())
  const ridge0 = at(-w, 0, 3.05)
  const ridge1 = at(w, 0, 3.05)
  const lay = r() < 0.5 ? L.STRIPE : L.WHITE
  sheet(m, [k, g, ridge1, ridge0], [0, 0, 2, 0.8], lay, tone)
  sheet(m, [f, e, ridge0, ridge1], [0, 0, 2, 0.8], lay, tone)
  for (const u of [-0.55, 0.55]) {
    const q = at(w * u, 0, 0)
    m.box(q[0], top, q[2], 0.42, 0.74, 0.42, dx, dz, L.BANDHANI, pick(CLOTH, r()), 1)
    for (const v of [-0.75, 0.75]) {
      const t = at(w * u, v, 0)
      m.box(t[0], top, t[2], 0.2, 0.46, 0.2, dx, dz, L.WOOD, [176, 128, 88], 1)
    }
  }
  for (let i = 0; i < p.length; i++) {
    const a = lerp(mid, p[i], 0.97)
    const d = lerp(mid, p[(i + 1) % p.length], 0.97)
    if (Math.hypot(d[0] - a[0], d[1] - a[1]) < 1.5) continue
    // Bulbs on short poles around the edge, lit after sunset.
    m.bar(at3(a, top), at3(a, top + h + 1.3), 0.025, [90, 84, 78])
    lights(m, at3(a, top + h + 1.3), at3(d, top + h + 1.3), 0.25, false, 1.4)
    if (i === s.b.front)
      for (let q = 0; q < 4; q++) {
        const [x, z] = lerp(a, d, (q + 0.5) / 4)
        planter(m, x, top + 0.1, z, r)
      }
  }
  if (s.b.front < p.length) {
    const a = p[s.b.front]
    const d = p[(s.b.front + 1) % p.length]
    const l = Math.hypot(d[0] - a[0], d[1] - a[1])
    const half = Math.min(2.4, l / 2 - 0.2)
    const o = (t: number): Point => [a[0] + dx * t + dz * 0.12, a[1] + dz * t - dx * 0.12]
    // Lake View Rooftop and Hotel Mahal Darshan are the two sign slots that suit a terrace.
    const [slot, layer] = r() < 0.5 ? [2, L.SIGN_0] : [0, L.SIGN_4]
    panel(
      m,
      o(l / 2 - half),
      o(l / 2 + half),
      top + 0.1,
      top + 0.1 + half * 0.3,
      [0, (7 - slot) / 8 + 0.004, 1, (8 - slot) / 8 - 0.004],
      layer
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
  if (hash(s.b.seed, 73) < 0.4 && i < p.length) {
    const [a, d] = [p[i], p[(i + 1) % p.length]]
    const len = Math.hypot(d[0] - a[0], d[1] - a[1])
    const [dx, dz] = [(d[0] - a[0]) / len, (d[1] - a[1]) / len]
    marbleYard(c, s, { a, d, len, nx: dz, nz: -dx, dx, dz, bays: 1 })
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
  yard(c, s, front)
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

/** What stands around a village house: a cot, water pots, fodder, dung cakes, and firewood. */
function yard(c: BuildContext, s: Shape, front: number) {
  const { m, ground, solid } = c
  const { r } = s
  const p = s.b.pts
  const a = p[front]
  const d = p[(front + 1) % p.length]
  const len = Math.hypot(d[0] - a[0], d[1] - a[1])
  if (len < 2.5) return
  const f: Front = {
    a,
    d,
    len,
    nx: (d[1] - a[1]) / len,
    nz: -(d[0] - a[0]) / len,
    dx: (d[0] - a[0]) / len,
    dz: (d[1] - a[1]) / len,
    bays: 1
  }
  const free = (t: number, out: number) => {
    const [x, z] = on(f, t, out)
    return !c.covered(x, z, s.b) && c.gap(x, z) > 1.2 ? spotOn(f, t, ground(x, z), out) : null
  }
  const cot = r() < 0.4 ? free(len * 0.3, 3) : null
  if (cot) charpai(m, cot, r, solid)
  if (r() < 0.45) {
    const q = free(len * 0.85, 0.05)
    if (q) wares(m, q, 0.7, 0.6, 3, r)
  }
  const hay = r() < 0.28 ? free(-3.5, 2) : null
  if (hay) haystack(m, hay.x, hay.y, hay.z, 1.3 + r() * 0.7, solid)
  const dung = r() < 0.22 ? free(len + 2.2, 1) : null
  if (dung) {
    // Dried dung cakes stacked in a plastered cone, the fuel of every village kitchen.
    m.lathe(
      dung.x,
      dung.y - 0.1,
      dung.z,
      [
        [0.9, 0],
        [0.85, 0.7],
        [0.4, 1.3],
        [0.001, 1.6]
      ],
      8,
      L.FARM,
      [214, 190, 160],
      0.08
    )
    solid.box(dung.x, dung.y, dung.z, 0.7, 1.4, 0.7, 1, 0)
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
  pennon(m, x, fy + r * 0.62, z, r * 0.75, r * 0.45, [238, 112, 32])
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
  // Strings of bulbs run from the spire to the hall, and garlands frame the entrance.
  const tip: [number, number, number] = [sx, y + 2.6 + r * 2.7, sz]
  for (const u of [-1, 1])
    for (const k of [-1, 1])
      lights(
        m,
        tip,
        [x + dx * w * u - dz * v * k, y + 2.7, z + dz * w * u + dx * v * k],
        0.5,
        false,
        0.7
      )
  const e = (k: number): [number, number, number] => [
    hx + dx * (hw + 0.1) - dz * v * 0.9 * k,
    y + 2.55,
    hz + dz * (hw + 0.1) + dx * v * 0.9 * k
  ]
  toran(m, e(1), e(-1), 5, 0.1)
  glow(c.lamps, hx, y + 2.4, hz)
}

/** One of the royal cenotaphs at Ahar: a carved plinth, open pillars, and a ribbed dome dark with age. */
export function cenotaph(
  m: MeshBuilder,
  b: Building,
  ground: (x: number, z: number) => number,
  seg: number
) {
  const p = b.pts
  const [x, z] = centroid(p)
  const i = longest(p)
  const d = p[(i + 1) % p.length]
  const l = Math.hypot(d[0] - p[i][0], d[1] - p[i][1])
  const dx = (d[0] - p[i][0]) / l
  const dz = (d[1] - p[i][1]) / l
  const half = Math.min(7.5, Math.max(1.1, Math.sqrt(areaOf(p)) / 2 - 0.3))
  const y = ground(x, z)
  const tone = pick(
    [hex('#d8d0be'), hex('#c4bba8'), hex('#e6dfcf'), hex('#b3aa98')],
    hash(b.seed, 2)
  )
  const rise = Math.min(3.2, 0.7 + half * 0.35)
  m.box(x, y - 0.6, z, half + 0.45, 0.6 + rise * 0.45, half + 0.45, dx, dz, L.ASHLAR, tone, 1 / 3)
  m.box(
    x,
    y - 0.6,
    z,
    half + 0.1,
    0.6 + rise,
    half + 0.1,
    dx,
    dz,
    L.ASHLAR,
    shade(tone, 1.05),
    1 / 3
  )
  const at = (u: number, v: number): Point => [x + dx * u - dz * v, z + dz * u + dx * v]
  if (half < 3.4) {
    m.chhatri(
      x,
      y + rise,
      z,
      half * 0.72,
      1.7 + half * 0.5,
      dx,
      dz,
      tone,
      hash(b.seed, 4) < 0.45 ? 8 : 4,
      seg
    )
    return
  }
  // The great ones carry a tall dome on a pillared hall, with a small pavilion on each corner.
  const h = 3.4
  const n = 4
  for (let q = 0; q < n * 4; q++) {
    const t = ((q % n) / n) * 2 - 1
    const s = Math.floor(q / n)
    const [u, v] = [
      [t, -1],
      [1, t],
      [-t, 1],
      [-1, -t]
    ][s]
    const [px, pz] = at(u * half * 0.88, v * half * 0.88)
    m.box(px, y + rise, pz, 0.2, h, 0.2, dx, dz, L.ASHLAR, tone, 1, false)
  }
  const top = y + rise + h
  m.box(x, top, z, half + 0.7, 0.28, half + 0.7, dx, dz, L.ASHLAR, tone, 1 / 3, true, true)
  m.box(x, top + 0.28, z, half * 0.62, 1.5, half * 0.62, dx, dz, L.ASHLAR, tone, 1 / 3)
  m.dome(x, top + 1.7, z, half * 0.6, tone, seg)
  for (const [u, v] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1]
  ]) {
    const [px, pz] = at(u * half * 0.76, v * half * 0.76)
    m.chhatri(px, top + 0.28, pz, half * 0.17, 1.3, dx, dz, tone, 4, seg)
  }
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
  // A white dome on a drum with a green rim, as most mosques here have.
  const q = Math.min(w, v) * 0.52
  m.tube(x, y + 5, z, q * 1.04, q * 1.04, 1.1, 16, L.WHITE, white)
  m.tube(x, y + 6, z, q * 1.12, q * 1.06, 0.3, 16, L.WHITE, green)
  m.dome(x, y + 6.2, z, q, [244, 246, 240], 16)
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
