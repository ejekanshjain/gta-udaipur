import {
  addBuilding,
  baseColor,
  baseHeight,
  buildingHeight,
  cenotaph,
  facadeLayer,
  hasHoarding,
  hasMast,
  longest,
  roughSide,
  wallColor
} from './buildings'
import { BUILDING, type Building, COVER, inOldCity, type Point, ROAD, type World } from './data'
import { halfBuilt } from './frame'
import { type Front, on } from './front'
import { type Part, parseSide } from './fronts'
import { Ground, SIDE, STEP, sample } from './ground'
import { byLake, facesLake, lakeFront, lakeRoof, towardsLake } from './lakeside'
import { CIRCLES, onLandmark, underAwning } from './landmarks/clear'
import { L } from './layers'
import { LIGHTS } from './lights'
import {
  hex,
  intoPatches,
  MeshBuilder,
  type MeshData,
  type Rgb,
  shade,
  triangulate,
  WHITE
} from './mesh'
import { Occupancy } from './occupancy'
import { doorPicture } from './paintings'
import { BAND, bandV, bulb, cart, cellUv, lampPole, mast, panel } from './props'
import { hash, noise, pick, random } from './rand'
import { atSquare, PLAZAS, SQUARES } from './squares'
import { Street, utilities } from './street'

export const TREE = {
  neem: 0,
  acacia: 1,
  palm: 2,
  ashoka: 3,
  banyan: 4,
  bush: 5,
  flower: 6,
  dry: 7,
  fig: 8
} as const
/** Values per tree in TileData.trees: kind, x, y, z, scale, turn. */
export const TREE_STRIDE = 6
/** Texture corners for plain slabs. */
const CAP: [number, number][] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1]
]

/** Outline of a round glass lantern. */
const LANTERN = [
  [0.08, 0],
  [0.17, 0.2],
  [0.13, 0.38],
  [0.001, 0.46]
] as const

/** Values per kerbside space in TileData.parking: x, y, z, heading, size (0 two-wheeler, 1 car, 2 auto). Sizes 3 and 4
 * are a two-wheeler and an auto at a square, which fill first. */
export const PARK_STRIDE = 5

export interface Collision {
  pos: Float32Array
  index: Uint32Array
  /** Where the small shapes begin in index: posts, goods, and trunks, which stop bodies but never the camera. */
  smalls?: number
  /** Where the shapes begin that stop nobody: awnings and balconies, which only a rider up on an animal steers clear of. */
  shades?: number
}

export interface TileData {
  tx: number
  tz: number
  city: MeshData
  terrain: MeshData
  /** River surface quads, or null on dry tiles. */
  river: Float32Array | null
  trees: Float32Array
  /** x, y, z of each street lamp head. */
  lamps: Float32Array
  parking: Float32Array
  /** x, y, z, heading of market stalls that need a vendor. */
  stalls: Float32Array
  solid: Collision | null
}

/** Collects simplified shapes for physics. */
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
  [0, 0]
]

/** A copied front from across the lake: every floor keeps its own windows, as one quad a floor. */
function farCopy(
  m: MeshBuilder,
  f: Front,
  parts: readonly Part[],
  y: number,
  fh: number,
  floors: number,
  wall: Rgb,
  rail: number
) {
  const total = parts.reduce((t, p) => t + p.w, 0)
  let t = 0
  for (const p of parts) {
    const len = (f.len * p.w) / total
    const [a, d] = [on(f, t, 0), on(f, t + len, 0)]
    const c = p.paint ?? wall
    const open = p.bays.some(b => b.kind === 'a')
    m.wall(...a, ...d, y, y + fh, 0, p.bays.length, 0, 1, open ? L.LK_ARCADE : L.HV_BLANK_N, c)
    for (let k = 1; k < floors; k++) {
      const row = p.rows[Math.min(k - 1, p.rows.length - 1)]
      const n = row?.n || Math.max(1, Math.round(len / 2.9))
      m.wall(
        ...a,
        ...d,
        y + k * fh,
        y + (k + 1) * fh,
        0,
        n,
        0,
        1,
        row?.layer ?? L.LK_WIN,
        row?.c ?? c
      )
    }
    const top = y + floors * fh
    m.wall(...a, ...d, top, top + rail, 0, len / 3, 0.02, 0.26, L.LK_ARCADE, c)
    t += len
  }
}

/** How much of a house corner the solid leaves out, along each wall. */
const EASE = 0.2

/**
 * An outline whose free corners are cut off a little, so whoever runs into the edge of a corner slips past it instead of
 * running on the spot. taken tells where the house next door stands, because two walls in a row share no corner.
 */
export function eased(p: readonly Point[], taken: (x: number, z: number) => boolean): Point[] {
  const out: Point[] = []
  const area = p.reduce((t, a, i) => {
    const b = p[(i + 1) % p.length]
    return t + a[0] * b[1] - b[0] * a[1]
  }, 0)
  p.forEach((b, i) => {
    const a = p[(i + p.length - 1) % p.length]
    const c = p[(i + 1) % p.length]
    const [ax, az] = [b[0] - a[0], b[1] - a[1]]
    const [cx, cz] = [c[0] - b[0], c[1] - b[1]]
    const [la, lc] = [Math.hypot(ax, az), Math.hypot(cx, cz)]
    const turn = ((ax * cz - az * cx) / (la * lc)) * Math.sign(area)
    const [ux, uz, vx, vz] = [ax / la, az / la, cx / lc, cz / lc]
    if (
      la < 1 ||
      lc < 1 ||
      turn < 0.6 ||
      taken(b[0] + ux * 0.3 + vx * 0.3, b[1] + uz * 0.3 + vz * 0.3) ||
      taken(b[0] - vx * 0.3 - ux * 0.3, b[1] - vz * 0.3 - uz * 0.3)
    )
      out.push(b)
    else out.push([b[0] - ux * EASE, b[1] - uz * EASE], [b[0] + vx * EASE, b[1] + vz * EASE])
  })
  return out
}

/**
 * Whether a shape of this size stops the camera as a house does: a kiosk or a pier, a wall or a fence, a plinth or a
 * flight of steps. Anything smaller stops bodies only, and the picture opens it up in front of the lens.
 */
const stops = (hx: number, h: number, hz: number) => {
  const least = Math.min(hx, hz)
  const most = Math.max(hx, hz)
  return (
    (h >= 2.2 && least >= 0.45) ||
    (h >= 1.5 && most >= 1.5) ||
    (h < 1.5 && most >= 1.2 && least >= 0.3)
  )
}

/** Metres around a large shape that still count as part of it. The camera keeps this far from walls. */
const SKIN = 0.3
const CELL = 16

/** Squared distance from a point to a triangle, each as x, y, z. */
function toTriangle(p: readonly number[], a: number[], b: number[], c: number[]) {
  const sub = (u: readonly number[], v: readonly number[]) => [
    u[0] - v[0],
    u[1] - v[1],
    u[2] - v[2]
  ]
  const dot = (u: number[], v: number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]
  const ab = sub(b, a)
  const ac = sub(c, a)
  const ap = sub(p, a)
  const d1 = dot(ab, ap)
  const d2 = dot(ac, ap)
  let v = 0
  let w = 0
  if (d1 <= 0 && d2 <= 0) v = w = 0
  else {
    const bp = sub(p, b)
    const d3 = dot(ab, bp)
    const d4 = dot(ac, bp)
    const cp = sub(p, c)
    const d5 = dot(ab, cp)
    const d6 = dot(ac, cp)
    const vc = d1 * d4 - d3 * d2
    const vb = d5 * d2 - d1 * d6
    const va = d3 * d6 - d5 * d4
    if (d3 >= 0 && d4 <= d3) [v, w] = [1, 0]
    else if (d6 >= 0 && d5 <= d6) [v, w] = [0, 1]
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) [v, w] = [d1 / (d1 - d3), 0]
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) [v, w] = [0, d2 / (d2 - d6)]
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      w = (d4 - d3) / (d4 - d3 + (d5 - d6))
      v = 1 - w
    } else {
      const k = 1 / (va + vb + vc)
      v = vb * k
      w = vc * k
    }
  }
  const q = [
    ap[0] - ab[0] * v - ac[0] * w,
    ap[1] - ab[1] * v - ac[1] * w,
    ap[2] - ab[2] * v - ac[2] * w
  ]
  return dot(q, q)
}

/** Collects simplified shapes for physics, and knows which of them are large enough to stop the camera. */
export class Solid {
  readonly pos: number[] = []
  readonly index: number[] = []
  private readonly small: number[] = []
  private readonly shades: (readonly number[])[] = []
  /** Large upright shapes: outline, height range, and bounds in x and z. */
  private readonly blocks: { p: readonly Point[]; y0: number; y1: number; b: number[] }[] = []
  /** Large flat shapes, as four corners each. */
  private readonly slabs: number[][][] = []
  private cells: Map<number, { blocks: number[]; slabs: number[] }> | null = null

  /** gap gives the metres from a point to the edge of the nearest road, below 0 on it. */
  constructor(private readonly gap?: (x: number, z: number) => number) {}

  /** Whether a prop of this size stands partly on a road. */
  private onRoad(x: number, z: number, hx: number, hz: number, dx: number, dz: number) {
    if (!this.gap || Math.max(hx, hz) > 2.2) return false
    for (const [a, b] of CORNERS)
      if (this.gap(x + dx * hx * a - dz * hz * b, z + dz * hx * a + dx * hz * b) < -0.04)
        return true
    return false
  }

  private face(to: number[], a: number[], b: number[], c: number[], d: number[]) {
    const i = this.pos.length / 3
    this.pos.push(...a, ...b, ...c, ...d)
    to.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  /** A deck, a ramp, or a parapet. */
  quad(a: number[], b: number[], c: number[], d: number[]) {
    this.face(this.index, a, b, c, d)
    this.slabs.push([a, b, c, d])
    this.cells = null
  }

  /** A cloth or tin roof over the pavement, or a balcony. You walk under it, and the picture opens it up for the camera. */
  shade(...corners: (readonly number[])[]) {
    this.shades.push(...corners)
  }

  /** An upright shape on an outline. small leaves the camera free to pass, whatever its size. */
  prism(p: readonly Point[], y0: number, y1: number, small = false) {
    const b = [1e9, 1e9, -1e9, -1e9]
    for (const [x, z] of p) {
      b[0] = Math.min(b[0], x)
      b[1] = Math.min(b[1], z)
      b[2] = Math.max(b[2], x)
      b[3] = Math.max(b[3], z)
    }
    const to =
      small || !stops((b[2] - b[0]) / 2, y1 - y0, (b[3] - b[1]) / 2) ? this.small : this.index
    for (let i = 0; i < p.length; i++) {
      const a = p[i]
      const c = p[(i + 1) % p.length]
      this.face(to, [c[0], y0, c[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [c[0], y1, c[1]])
    }
    const s = this.pos.length / 3
    for (const [x, z] of p) this.pos.push(x, y1, z)
    for (const [i, j, k] of triangulate(p)) to.push(s + i, s + k, s + j)
    if (to === this.small) return
    this.blocks.push({ p, y0, y1, b })
    this.cells = null
  }

  /** A box. Steps, piles of goods, chairs, and posts that reach into a road stay passable, so nothing there stops a vehicle. */
  box(
    x: number,
    y: number,
    z: number,
    hx: number,
    h: number,
    hz: number,
    dx: number,
    dz: number,
    small = false
  ) {
    if (this.onRoad(x, z, hx, hz, dx, dz)) return
    const at = (u: number, v: number): Point => [x + dx * u + dz * v, z + dz * u - dx * v]
    const thin = Math.min(hx, hz)
    // Whatever stands along a house front ends in a point, so someone who runs into its end slides past.
    // Square things and posts lose their corners for the same reason.
    // The outline of a turned box has wider bounds than the box itself, so its own size decides.
    const lets = small || !stops(hx, h, hz)
    if (thin > 1.2) this.prism([at(-hx, hz), at(hx, hz), at(hx, -hz), at(-hx, -hz)], y, y + h, lets)
    else {
      const cut = thin * 0.6
      const nose = Math.min(thin, 0.5)
      const long = Math.max(hx, hz) > thin * 1.5
      this.prism(
        !long
          ? [
              at(-hx + cut, hz),
              at(hx - cut, hz),
              at(hx, hz - cut),
              at(hx, -hz + cut),
              at(hx - cut, -hz),
              at(-hx + cut, -hz),
              at(-hx, -hz + cut),
              at(-hx, hz - cut)
            ]
          : hx > hz
            ? [
                at(-hx + nose, hz),
                at(hx - nose, hz),
                at(hx, 0),
                at(hx - nose, -hz),
                at(-hx + nose, -hz),
                at(-hx, 0)
              ]
            : [
                at(0, hz),
                at(hx, hz - nose),
                at(hx, -hz + nose),
                at(0, -hz),
                at(-hx, -hz + nose),
                at(-hx, hz - nose)
              ],
        y,
        y + h,
        lets
      )
    }
  }

  private sort() {
    const cells = new Map<number, { blocks: number[]; slabs: number[] }>()
    const put = (kind: 'blocks' | 'slabs', i: number, b: number[]) => {
      for (let cx = Math.floor((b[0] - SKIN) / CELL); cx <= Math.floor((b[2] + SKIN) / CELL); cx++)
        for (
          let cz = Math.floor((b[1] - SKIN) / CELL);
          cz <= Math.floor((b[3] + SKIN) / CELL);
          cz++
        ) {
          const k = cx * 65536 + cz
          let c = cells.get(k)
          if (!c) {
            c = { blocks: [], slabs: [] }
            cells.set(k, c)
          }
          c[kind].push(i)
        }
    }
    for (const [i, s] of this.blocks.entries()) put('blocks', i, s.b)
    for (const [i, q] of this.slabs.entries())
      put('slabs', i, [
        Math.min(...q.map(c => c[0])),
        Math.min(...q.map(c => c[2])),
        Math.max(...q.map(c => c[0])),
        Math.max(...q.map(c => c[2]))
      ])
    return cells
  }

  /** Marks what a mesh draws clear of the ground and of every large shape, so the picture can open it up in front of the lens. */
  soften(m: MeshBuilder, ground: (x: number, z: number) => number) {
    m.soften((x, y, z) => y < ground(x, z) + SKIN || this.holds(x, y, z))
  }

  /** Whether a point lies in or right on a shape that stops the camera. */
  private holds(x: number, y: number, z: number) {
    this.cells ??= this.sort()
    const c = this.cells.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL))
    if (!c) return false
    for (const i of c.blocks) {
      const { p, y0, y1, b } = this.blocks[i]
      if (y > y1 + SKIN || y < y0 - SKIN) continue
      if (x < b[0] - SKIN || z < b[1] - SKIN || x > b[2] + SKIN || z > b[3] + SKIN) continue
      let inside = false
      for (let j = 0, k = p.length - 1; j < p.length; k = j++) {
        const [ax, az] = p[j]
        const [bx, bz] = p[k]
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
        const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2))
        if ((x - ax - (bx - ax) * t) ** 2 + (z - az - (bz - az) * t) ** 2 < SKIN * SKIN) return true
      }
      if (inside) return true
    }
    const at = [x, y, z]
    for (const i of c.slabs) {
      const [q0, q1, q2, q3] = this.slabs[i]
      if (toTriangle(at, q0, q1, q2) < SKIN * SKIN || toTriangle(at, q0, q2, q3) < SKIN * SKIN)
        return true
    }
    return false
  }

  build(): Collision {
    const pos = [...this.pos]
    const index = [...this.index, ...this.small]
    const shades = index.length
    for (let i = 0; i < this.shades.length; i += 4) {
      const s = pos.length / 3
      for (const p of this.shades.slice(i, i + 4)) pos.push(...p)
      index.push(s, s + 1, s + 2, s, s + 2, s + 3)
    }
    return {
      pos: new Float32Array(pos),
      index: new Uint32Array(index),
      smalls: this.index.length,
      shades
    }
  }
}

/** Ground look per land cover: weights for dirt, green, rock, paving, and a tint. */
const LOOK: Record<number, { w: [number, number, number, number]; c: Rgb }> = {
  [COVER.earth]: { w: [165, 90, 0, 0], c: hex('#e6e0c4') },
  [COVER.urban]: { w: [45, 0, 0, 210], c: hex('#ddd6c8') },
  [COVER.park]: { w: [20, 235, 0, 0], c: hex('#dbe6b4') },
  [COVER.farm]: { w: [150, 105, 0, 0], c: hex('#e2dcb0') },
  [COVER.forest]: { w: [110, 120, 25, 0], c: hex('#b9bd86') },
  [COVER.scrub]: { w: [130, 110, 15, 0], c: hex('#d5d2a4') },
  [COVER.rock]: { w: [90, 95, 70, 0], c: hex('#d6d0ae') },
  [COVER.water]: { w: [220, 0, 35, 0], c: hex('#8f8a70') },
  [COVER.sand]: { w: [200, 0, 55, 0], c: hex('#f1e2bd') },
  [COVER.airfield]: { w: [110, 145, 0, 0], c: hex('#dfdca6') },
  [COVER.suburb]: { w: [185, 40, 0, 30], c: hex('#e4dac0') },
  [COVER.paved]: { w: [30, 0, 0, 225], c: hex('#cfcabf') },
  [COVER.river]: { w: [140, 40, 75, 0], c: hex('#a59c7d') }
}

const FIELD = [
  hex('#c9d38a'),
  hex('#e6d79a'),
  hex('#b8c878'),
  hex('#d9c08c'),
  hex('#a9bd72'),
  hex('#e0cfa4')
]

/** How far the satellite overrules the mapped cover, for covers that are open ground. */
const WILD: Record<number, number> = {
  [COVER.earth]: 1,
  [COVER.farm]: 0.8,
  [COVER.forest]: 0.7,
  [COVER.scrub]: 1,
  [COVER.rock]: 1,
  [COVER.suburb]: 0.75,
  [COVER.sand]: 0.6
}
/** Typical satellite colours of bare soil and of trees, which stand for the untinted ground textures. */
const BARE = [128, 106, 84]
const LEAFY = [64, 80, 62]
const SOIL: [number, number, number] = [0, 0, 0]

/** Turns map data into render and physics geometry. Lives in the mesh worker. */
export class Tiler {
  readonly ground: Ground
  readonly built: Occupancy
  private readonly street: Street

  constructor(readonly w: World) {
    this.ground = new Ground(w)
    this.built = new Occupancy(w)
    this.street = new Street(w, this.ground, this.built, (x, z) => this.roadGap(x, z))
  }

  private roadGap(x: number, z: number) {
    const s = this.w.segmentsNear(x, z)
    let best = 1e9
    let e = -1
    let hw = 0
    for (let i = 0; i < s.length; i += 2) {
      if (s[i] !== e) {
        e = s[i]
        hw = this.w.edgeWidth[e] / 2
      }
      const p = s[i + 1] * 2
      const ax = this.w.pts[p]
      const az = this.w.pts[p + 1]
      const dx = this.w.pts[p + 2] - ax
      const dz = this.w.pts[p + 3] - az
      const t = Math.max(
        0,
        Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))
      )
      const qx = x - ax - dx * t
      const qz = z - az - dz * t
      best = Math.min(best, Math.sqrt(qx * qx + qz * qz) - hw)
    }
    return best
  }

  /** Full detail for tiles near the player. */
  near(tx: number, tz: number): TileData {
    this.built.warm(tx, tz)
    const ox = this.w.h.x0 + tx * 256
    const oz = this.w.h.z0 + tz * 256
    const m = new MeshBuilder(ox, oz)
    const solid = new Solid((x, z) => this.roadGap(x, z))
    const grid = this.ground.tile(tx, tz)
    const g = (x: number, z: number) => this.ground.at(x, z)
    const lamps: number[] = []
    const site = {
      m,
      ground: g,
      covered: (x: number, z: number, s: Building) => this.built.at(x, z, s),
      gap: (x: number, z: number) => this.roadGap(x, z),
      picture: (b: Building) => doorPicture(this.w, b),
      shore: (x: number, z: number) => this.w.shoreAt(x, z),
      solid,
      lamps
    }
    for (const b of this.built.list(tx, tz)) {
      addBuilding(site, b)
      let low = 1e9
      for (const [x, z] of b.pts) low = Math.min(low, g(x, z))
      solid.prism(
        eased(b.pts, (x, z) => this.built.blocked(x, z)),
        low - 1,
        baseHeight(b, g) + buildingHeight(b)
      )
    }
    const within = (x: number, z: number) => x >= ox && x < ox + 256 && z >= oz && z < oz + 256
    this.street.dress({ m, solid, lamps, within }, ox, oz)
    const parking: number[] = []
    const stalls: number[] = []
    this.furniture(m, solid, ox, oz, lamps, parking, stalls)
    for (const [x, z, a] of LIGHTS)
      if (within(x, z))
        lampPole(m, { x, y: g(x, z), z, dx: -Math.cos(a), dz: Math.sin(a) }, lamps, solid)
    const trees = this.trees(tx, tz)
    for (let i = 0; i < trees.length; i += TREE_STRIDE) {
      const k = trees[i]
      if (k === TREE.bush || k === TREE.flower || k === TREE.dry) continue
      const s = trees[i + 4]
      solid.box(trees[i + 1], trees[i + 2] - 0.5, trees[i + 3], 0.22 * s, 4, 0.22 * s, 1, 0, true)
    }
    // Whatever stands free of the houses and off the ground opens up in front of the lens.
    solid.soften(m, (x, z) => sample(grid, SIDE, (x - ox) / STEP, (z - oz) / STEP))
    // The ground comes after the houses that hide it.
    m.seed = 0
    this.roads(m, ox, oz, 256, grid, SIDE, 1, solid)
    const s = solid.pos.length / 3
    for (let j = 0; j < SIDE; j++)
      for (let i = 0; i < SIDE; i++)
        solid.pos.push(ox + i * STEP, grid[j * SIDE + i], oz + j * STEP)
    for (let j = 0; j < SIDE - 1; j++)
      for (let i = 0; i < SIDE - 1; i++) {
        const a = s + j * SIDE + i
        solid.index.push(a, a + SIDE + 1, a + 1, a, a + SIDE, a + SIDE + 1)
      }
    return {
      tx,
      tz,
      city: intoPatches(m.build(), 256, 4),
      terrain: this.terrain(ox, oz, 256, STEP, (x, z) => this.ground.at(x, z)).build(),
      river: this.river(ox, oz, 256),
      trees,
      lamps: new Float32Array(lamps),
      parking: new Float32Array(parking),
      stalls: new Float32Array(stalls),
      solid: solid.build()
    }
  }

  /** Boxes with painted facades, for tiles a few hundred metres away. */
  mid(tx: number, tz: number): TileData {
    const ox = this.w.h.x0 + tx * 256
    const oz = this.w.h.z0 + tz * 256
    const m = new MeshBuilder(ox, oz)
    const step = 32
    const side = 256 / step + 1
    const grid = new Float32Array(side * side)
    for (let j = 0; j < side; j++)
      for (let i = 0; i < side; i++)
        grid[j * side + i] = this.ground.at(ox + i * step, oz + j * step)
    this.roads(m, ox, oz, 256, grid, side, 0, null)
    const g = (x: number, z: number) => sample(grid, side, (x - ox) / step, (z - oz) / step)
    for (const b of this.built.list(tx, tz)) this.simple(m, b, g, true)
    this.street.shore({ m, within: () => true }, ox, oz)
    this.street.plotsFrom(m, ox, oz)
    utilities(this.w, m, g, (x, z) => x >= ox && x < ox + 256 && z >= oz && z < oz + 256, 0)
    return {
      tx,
      tz,
      city: m.build(),
      terrain: this.terrain(ox, oz, 256, step, (x, z) => this.ground.at(x, z)).build(),
      river: this.river(ox, oz, 256),
      trees: this.trees(tx, tz),
      lamps: NONE,
      parking: NONE,
      stalls: NONE,
      solid: null
    }
  }

  /** One 1024 m block of distant land with only its larger buildings. horizon keeps just main roads and landmarks-sized buildings, for blocks kilometres away. */
  far(bx: number, bz: number, horizon = false): TileData {
    const ox = this.w.h.x0 + bx * 1024
    const oz = this.w.h.z0 + bz * 1024
    const m = new MeshBuilder(ox, oz)
    const step = 64
    const side = 1024 / step + 1
    const grid = new Float32Array(side * side)
    let low = 1e9
    let high = -1e9
    for (let j = 0; j < side; j++)
      for (let i = 0; i < side; i++) {
        const y = this.ground.base(ox + i * step, oz + j * step)
        grid[j * side + i] = y
        low = Math.min(low, y)
        high = Math.max(high, y)
      }
    this.roads(m, ox, oz, 1024, grid, side, horizon ? -2 : -1, null)
    const g = (x: number, z: number) => sample(grid, side, (x - ox) / step, (z - oz) / step)
    const picks: { b: Building; area: number }[] = []
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        for (const b of this.w.buildings(bx * 4 + i, bz * 4 + j)) {
          let a = 0
          for (let k = 0; k < b.pts.length; k++) {
            const p = b.pts[k]
            const q = b.pts[(k + 1) % b.pts.length]
            a += p[0] * q[1] - q[0] * p[1]
          }
          if (a / 2 > (horizon ? 600 : 130) || hash(b.seed, k0) < (horizon ? 0.05 : 0.3))
            picks.push({ b, area: a / 2 })
        }
    // Roads come first and always draw. Buildings follow from the largest footprint down, so a far view can stop early.
    picks.sort((p, q) => q.area - p.area)
    const sizes = new Float32Array(picks.length + 1)
    const ends = new Uint32Array(picks.length + 1)
    sizes[0] = Infinity
    ends[0] = m.filled
    for (let i = 0; i < picks.length; i++) {
      this.simple(m, picks[i].b, g, false)
      sizes[i + 1] = picks[i].area
      ends[i + 1] = m.filled
    }
    return {
      tx: bx,
      tz: bz,
      city: { ...m.build(), sizes, ends },
      // Hills need a finer mesh, or their gullies and ridges flatten out.
      terrain: this.terrain(ox, oz, 1024, high - low > 70 ? 32 : step, (x, z) =>
        this.ground.base(x, z)
      ).build(),
      river: null,
      trees: NONE,
      lamps: NONE,
      parking: NONE,
      stalls: NONE,
      solid: null
    }
  }

  /** A building as painted walls. clutter adds what breaks up its roofline and tells the storeys apart. */
  private simple(
    m: MeshBuilder,
    b: Building,
    g: (x: number, z: number) => number,
    clutter: boolean
  ) {
    m.seed = b.seed & 255
    if (b.type === BUILDING.cenotaph) {
      cenotaph(m, b, g, 6)
      return
    }
    if (b.type === BUILDING.frame) {
      halfBuilt(m, b, baseHeight(b, g), 0)
      return
    }
    const p = b.pts
    let low = 1e9
    let cx = 0
    let cz = 0
    let area = 0
    for (let i = 0; i < p.length; i++) {
      const [x, z] = p[i]
      const [u, v] = p[(i + 1) % p.length]
      low = Math.min(low, g(x, z))
      cx += x / p.length
      cz += z / p.length
      area += (x * v - u * z) / 2
    }
    const y = low + 0.1
    const h = buildingHeight(b)
    const c = wallColor(b)
    const base = baseColor(b)
    const layer = facadeLayer(b)
    const floors = Math.max(1, Math.round(h / 3.15))
    const fh = h / floors
    const home = b.type <= BUILDING.apartment
    const old = b.type <= BUILDING.haveli
    const rail = 0.4 + hash(b.seed, 43) * 0.6
    const shop = b.type === BUILDING.oldShop || b.type === BUILDING.shop
    for (let i = 0; i < p.length; i++) {
      const a = p[i]
      const d = p[(i + 1) % p.length]
      const l = Math.hypot(d[0] - a[0], d[1] - a[1])
      if (l < 0.6) continue
      const n = Math.max(1, Math.round(l / 3))
      const [nx, nz] = [(d[1] - a[1]) / l, -(d[0] - a[0]) / l]
      const [mx, mz] = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2]
      // Walls over the lake keep the bays and windows of the close-up house.
      if (clutter && l > 3.2 && byLake(b) && !this.built.at(mx + nx * 1.2, mz + nz * 1.2, b)) {
        const shore = (x: number, z: number) => this.w.shoreAt(x, z)
        const over = facesLake(shore, (x, z) => this.built.at(x, z, b), b, mx, mz, nx, nz)
        const copy = b.look?.sides?.[i]
        if (
          (over && !(copy && i === b.front)) ||
          (!copy && i !== b.front && towardsLake(shore, mx, mz, nx, nz))
        ) {
          const f = { a, d, len: l, nx, nz, dx: -nz, dz: nx, bays: n }
          m.wall(
            a[0],
            a[1],
            d[0],
            d[1],
            y - 1.5,
            y,
            0,
            n,
            -0.45,
            0,
            copy ? layer : L.HV_BLANK_N,
            base
          )
          if (copy) farCopy(m, f, parseSide(copy), y, h / b.floors, b.floors, c, rail)
          const seed = b.seed + (copy ? i : Math.round(a[0]))
          lakeFront(m, f, y, h / b.floors, b.floors, c, base, seed, false, {
            bays: over,
            cells: !copy,
            rail: copy ? 0 : rail,
            door: i === b.front,
            quay: over && shore(mx, mz) < 7
          })
          continue
        }
      }
      const rough = home && i !== b.front && (i + b.seed) % 3 === 0
      if (rough) {
        const side = roughSide(b)
        const tone: Rgb =
          side === L.OLD_SIDE ? c : [(c[0] + 255) / 2, (c[1] + 255) / 2, (c[2] + 255) / 2]
        m.wall(
          a[0],
          a[1],
          d[0],
          d[1],
          y - 1.5,
          y + h + rail,
          0,
          l / 6,
          -0.24,
          (h + rail) / fh / 2,
          side,
          tone
        )
        continue
      }
      // The street floor of shops and repainted houses differs from the storeys above.
      const split = clutter && home && i === b.front && (shop || base !== c)
      if (split)
        m.wall(
          a[0],
          a[1],
          d[0],
          d[1],
          y - 1.5,
          y + fh,
          0,
          n,
          -0.45,
          1,
          shop ? pick(MID_SHOPS, hash(b.seed, 44)) : old ? L.HV_DOOR : L.MD_DOOR,
          shop ? c : base
        )
      m.wall(
        a[0],
        a[1],
        d[0],
        d[1],
        split ? y + fh : y - 1.5,
        y + h + rail,
        0,
        n,
        split ? 1 : -0.45,
        floors + rail / fh,
        layer,
        c
      )
    }
    const shed = b.type === BUILDING.industrial
    m.cap(
      p,
      y + h + 0.05,
      shed ? L.TIN : L.CONCRETE,
      shed ? c : old ? [206, 192, 168] : [200, 194, 184]
    )
    if (!clutter || area < 60 || shed || b.type > BUILDING.village) return
    const top = y + h
    const k = Math.floor(hash(b.seed, 45) * p.length)
    const at = (i: number, t: number): Point => [
      cx + (p[i % p.length][0] - cx) * t,
      cz + (p[i % p.length][1] - cz) * t
    ]
    const e = p[(k + 1) % p.length]
    const l = Math.hypot(e[0] - p[k][0], e[1] - p[k][1]) || 1
    const dx = (e[0] - p[k][0]) / l
    const dz = (e[1] - p[k][1]) / l
    if (byLake(b)) {
      const f = b.front < p.length ? b.front : longest(p)
      const [a, d] = [p[f], p[(f + 1) % p.length]]
      const w = Math.hypot(d[0] - a[0], d[1] - a[1]) || 1
      if (lakeRoof(m, b, top, c, fh, (d[0] - a[0]) / w, (d[1] - a[1]) / w, false)) return
    }
    if (hasMast(b)) mast(m, cx, top, cz, 9 + b.floors, 0)
    else if (b.floors > 1 && hash(b.seed, 46) < 0.45) {
      const [x, z] = at(k, 0.36)
      const big = area > 75 ? 1.9 : 1.3
      m.box(
        x,
        top,
        z,
        big,
        2.6,
        1.4,
        dx,
        dz,
        old ? L.MD_WIN_B : L.PLASTER_WORN,
        hash(b.seed, 47) < 0.4 ? base : shade(c, 0.94)
      )
    }
    if (hash(b.seed, 48) < 0.3) {
      const [x, z] = at(k + 1, 0.5)
      m.box(
        x,
        top,
        z,
        0.6,
        1.9,
        0.6,
        dx,
        dz,
        L.PAINT,
        hash(b.seed, 49) < 0.7 ? [40, 42, 46] : [70, 112, 164]
      )
    }
    if (hasHoarding(b)) {
      const a = p[b.front]
      const d = p[(b.front + 1) % p.length]
      const w = Math.hypot(d[0] - a[0], d[1] - a[1])
      const f = (t: number): Point => [a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t]
      if (w > 6.5) {
        const q = Math.min(7, w - 1) / 2
        const uv = cellUv(Math.floor(hash(b.seed, 42) * 4), 2, 2)
        panel(
          m,
          f(0.5 - q / w),
          f(0.5 + q / w),
          top + rail + 0.4,
          top + rail + 0.4 + q * 1.4,
          uv,
          L.HOARD
        )
        panel(
          m,
          f(0.5 + q / w),
          f(0.5 - q / w),
          top + rail + 0.4,
          top + rail + 0.4 + q * 1.4,
          [0, 0, 1, 1],
          L.TIN,
          [120, 118, 112]
        )
      }
    }
  }

  private terrain(
    ox: number,
    oz: number,
    size: number,
    step: number,
    at: (x: number, z: number) => number
  ) {
    const m = new MeshBuilder(ox, oz)
    const n = size / step
    const look = [0, 0, 0, 0]
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const x = ox + i * step
        const z = oz + j * step
        const y = at(x, z)
        const e = Math.max(step, 8)
        const nx = at(x - e, z) - at(x + e, z)
        const nz = at(x, z - e) - at(x, z + e)
        const l = Math.hypot(nx, 2 * e, nz)
        let r = 0
        let gr = 0
        let b = 0
        look.fill(0)
        for (let k = 0; k < 4; k++) {
          const jx = x + (k & 1 ? 5 : -5) + (hash(i, j, k) - 0.5) * 8
          const jz = z + (k & 2 ? 5 : -5) + (hash(j, i, k) - 0.5) * 8
          const cv = this.w.coverAt(jx, jz)
          const s = LOOK[cv] ?? LOOK[0]
          let c = s.c
          if (cv === COVER.farm)
            c = pick(
              FIELD,
              hash(Math.floor((jx + jz * 0.3) / 58), Math.floor((jz - jx * 0.3) / 44))
            )
          for (let q = 0; q < 4; q++) look[q] += s.w[q] / 4
          r += c[0] / 4
          gr += c[1] / 4
          b += c[2] / 4
        }
        // Old-city lanes are worn grey stone and cement, not the pale paving of newer streets.
        if (look[3] > 120 && inOldCity(x, z)) {
          r *= 0.66
          gr *= 0.66
          b *= 0.68
        } else if (look[3] > 60) {
          // Newer streets are cement near the houses and trodden dust between them.
          const dust = Math.min(0.92, 0.4 + noise(x / 13, z / 13, 9) * 0.75)
          look[0] += look[3] * dust
          look[3] *= 1 - dust
        }
        const v = 0.86 + noise(x / 37, z / 37, 5) * 0.16 + noise(x / 9, z / 9, 6) * 0.08
        // Outside parks and paving, the satellite decides how green the ground is and what colour the soil takes.
        const mid = this.w.coverAt(x, z)
        if (WILD[mid]) {
          const veg = this.w.greenAt(x, z)
          const soil = this.w.soilAt(x, z, SOIL)
          const open = look[0] + look[1]
          const green = open * (0.08 + veg * 0.84)
          look[1] += (green - look[1]) * WILD[mid]
          look[0] = open - look[1]
          const ref = (k: number) => BARE[k] + (LEAFY[k] - BARE[k]) * veg
          const t = (k: number) =>
            1 + (Math.max(0.72, Math.min(1.45, soil[k] / ref(k))) - 1) * 0.85 * WILD[mid]
          r *= t(0)
          gr *= t(1)
          b *= t(2)
        }
        // Steep ground sheds soil and shows rock.
        const steep = Math.max(0, Math.min(1, (1 - (2 * e) / l) * 7 - 0.35))
        const rock = steep * (255 - look[2]) * 0.75
        look[2] += rock
        look[0] *= 1 - steep * 0.75
        look[1] *= 1 - steep * 0.75
        m.ground(
          x,
          y,
          z,
          nx / l,
          (2 * e) / l,
          nz / l,
          [Math.min(255, r * v), Math.min(255, gr * v), Math.min(255, b * v)],
          look
        )
      }
    const row = n + 1
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const a = j * row + i
        m.tri(a, a + row + 1, a + 1)
        m.tri(a, a + row, a + row + 1)
      }
    // Skirts hide cracks where detail levels meet.
    const drop = step * 0.6 + 1
    const ring: number[] = []
    for (let i = 0; i < n; i++) ring.push(i)
    for (let j = 0; j < n; j++) ring.push(j * row + n)
    for (let i = n; i > 0; i--) ring.push(n * row + i)
    for (let j = n; j > 0; j--) ring.push(j * row)
    const s = m.n
    for (const v of ring) {
      const i = v % row
      const j = (v - i) / row
      m.ground(
        ox + i * step,
        at(ox + i * step, oz + j * step) - drop,
        oz + j * step,
        0,
        1,
        0,
        [170, 155, 125],
        [255, 0, 0, 0]
      )
    }
    for (let k = 0; k < ring.length; k++) {
      const q = (k + 1) % ring.length
      m.tri(ring[k], ring[q], s + k)
      m.tri(ring[q], s + q, s + k)
    }
    return m
  }

  private river(ox: number, oz: number, size: number) {
    const out: number[] = []
    const s = 16
    for (let x = ox; x < ox + size; x += s)
      for (let z = oz; z < oz + size; z += s) {
        const hit = [0, s].some(i => [0, s].some(j => this.w.coverAt(x + i, z + j) === COVER.river))
        if (!hit || this.w.shoreAt(x, z) < 0) continue
        const y = (i: number, j: number) => this.w.rawHeight(x + i, z + j) - 1.5
        const a = [x, y(0, 0), z]
        const b = [x + s, y(s, 0), z]
        const c = [x + s, y(s, s), z + s]
        const d = [x, y(0, s), z + s]
        out.push(...a, ...c, ...b, ...a, ...d, ...c)
      }
    return out.length ? new Float32Array(out) : null
  }

  /** Lays a convex polygon of [x, z, u, v] points onto a height grid, cut along its triangles so it never clips. */
  private drape(
    m: MeshBuilder,
    poly: readonly number[][],
    ox: number,
    oz: number,
    size: number,
    grid: Float32Array,
    side: number,
    lift: number,
    layer: number,
    c: Rgb
  ) {
    const step = size / (side - 1)
    let x0 = 1e9
    let x1 = -1e9
    let z0 = 1e9
    let z1 = -1e9
    for (const p of poly) {
      x0 = Math.min(x0, p[0])
      x1 = Math.max(x1, p[0])
      z0 = Math.min(z0, p[1])
      z1 = Math.max(z1, p[1])
    }
    const i0 = Math.max(0, Math.floor((x0 - ox) / step))
    const i1 = Math.min(side - 2, Math.floor((x1 - ox) / step))
    const j0 = Math.max(0, Math.floor((z0 - oz) / step))
    const j1 = Math.min(side - 2, Math.floor((z1 - oz) / step))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const cx = ox + i * step
        const cz = oz + j * step
        let q = clip(poly, 1, 0, cx)
        if (q.length) q = clip(q, -1, 0, -cx - step)
        if (q.length) q = clip(q, 0, 1, cz)
        if (q.length) q = clip(q, 0, -1, -cz - step)
        if (q.length < 3) continue
        const k = j * side + i
        const h00 = grid[k]
        const h10 = grid[k + 1]
        const h01 = grid[k + side]
        const h11 = grid[k + side + 1]
        const mottled = layer >= L.ROAD_OLD_B || layer === L.ROAD_OLD
        for (let half = 0; half < 2; half++) {
          const r = half ? clip(q, -1, 1, cz - cx) : clip(q, 1, -1, cx - cz)
          if (r.length < 3) continue
          const gx = (half ? h11 - h01 : h10 - h00) / step
          const gz = (half ? h01 - h00 : h11 - h10) / step
          const l = Math.hypot(gx, 1, gz)
          const s = m.n
          for (const p of r)
            m.vert(
              p[0],
              h00 + (p[0] - cx) * gx + (p[1] - cz) * gz + lift,
              p[1],
              -gx / l,
              1 / l,
              -gz / l,
              p[2],
              p[3],
              layer,
              mottled ? shade(c, 0.8 + noise(p[0] / 13, p[1] / 13, 8) * 0.32) : c
            )
          let area = 0
          for (let t = 0; t < r.length; t++) {
            const a = r[t]
            const b = r[(t + 1) % r.length]
            area += a[0] * b[1] - b[0] * a[1]
          }
          for (let t = 1; t < r.length - 1; t++) {
            if (area > 0) m.tri(s, s + t + 1, s + t)
            else m.tri(s, s + t, s + t + 1)
          }
        }
      }
  }

  /** detail: 1 near, 0 middle distance, -1 far. */
  private roads(
    m: MeshBuilder,
    ox: number,
    oz: number,
    size: number,
    grid: Float32Array,
    side: number,
    detail: number,
    solid: Solid | null
  ) {
    const { w } = this
    const lift = detail > 0 ? 0.01 : detail === 0 ? 0.35 : 2.2
    // The ground is a stack of thin layers. The top ones come first, so the graphics card skips what they hide.
    if (detail > 0) this.square(m, ox, oz, grid)
    if (detail >= 0) this.junctions(m, ox, oz, size, grid, side, detail, lift)
    const under: (() => void)[] = []
    const edges = [...w.edgesIn(ox, oz, ox + size - 1, oz + size - 1)]
    edges.sort((a, b) => w.edgeClass[a] - w.edgeClass[b])
    for (const e of edges) {
      const cls = w.edgeClass[e]
      if (w.deck[e] && this.ground.paves(e)) continue
      if (detail === 0 && (cls === ROAD.foot || cls === ROAD.service)) continue
      if (detail < 0 && cls > (detail < -1 ? ROAD.primary : ROAD.tertiary)) continue
      const hw = w.edgeWidth[e] / 2 + (detail < 0 ? 1 : 0)
      const one = !!(w.edgeFlags[e] & 1)
      const old = cls >= ROAD.street
      const walled = inOldCity(w.nodes[w.edgeA[e] * 2], w.nodes[w.edgeA[e] * 2 + 1])
      const layer =
        cls === ROAD.track
          ? L.DIRT
          : cls === ROAD.rail
            ? L.GRAVEL
            : cls === ROAD.foot && !walled
              ? L.PAVER
              : old || walled
                ? L.ROAD_OLD
                : one
                  ? L.ROAD_ONE
                  : L.ROAD_TWO
      const col: Rgb =
        cls === ROAD.foot
          ? walled
            ? OLD_TARMAC
            : [225, 214, 194]
          : cls === ROAD.track
            ? [235, 225, 205]
            : cls === ROAD.rail
              ? [190, 180, 170]
              : layer === L.ROAD_OLD
                ? OLD_TARMAC
                : WHITE
      const vlen = layer === L.ROAD_OLD ? w.edgeWidth[e] : 9
      const p0 = w.edgeStart[e]
      const p1 = w.edgeStart[e + 1] - 1
      let s = 0
      const urban = detail > 0 && cls <= ROAD.tertiary
      for (let p = p0; p < p1; p++) {
        const ax = w.pts[p * 2]
        const az = w.pts[p * 2 + 1]
        const bx = w.pts[p * 2 + 2]
        const bz = w.pts[p * 2 + 3]
        const l = Math.hypot(bx - ax, bz - az)
        if (l < 0.05) continue
        const reach = hw + 3
        if (
          Math.max(ax, bx) + reach < ox ||
          Math.min(ax, bx) - reach > ox + size ||
          Math.max(az, bz) + reach < oz ||
          Math.min(az, bz) - reach > oz + size
        ) {
          s += l
          continue
        }
        const A = this.miter(p, p0, p1)
        const B = this.miter(p + 1, p0, p1)
        if (w.deck[e]) {
          const mx = (ax + bx) / 2
          const mz = (az + bz) / 2
          if (mx >= ox && mx < ox + size && mz >= oz && mz < oz + size)
            this.deck(m, solid, e, s, l, ax, az, bx, bz, A, B, hw, layer, col, vlen, detail)
        } else {
          const s0 = s
          const strip = (
            from: number,
            to: number,
            y: number,
            lay: number,
            c: Rgb,
            u0: number,
            u1: number,
            vl: number
          ) =>
            this.drape(
              m,
              [
                [ax + A[0] * from, az + A[1] * from, u0, s0 / vl],
                [bx + B[0] * from, bz + B[1] * from, u0, (s0 + l) / vl],
                [bx + B[0] * to, bz + B[1] * to, u1, (s0 + l) / vl],
                [ax + A[0] * to, az + A[1] * to, u1, s0 / vl]
              ],
              ox,
              oz,
              size,
              grid,
              side,
              y,
              lay,
              c
            )
          // Offsets run from the left kerb to the right, facing node B.
          const top = lift + (detail > 0 ? (8 - cls) * 0.0012 : (8 - cls) * 0.02)
          if (layer === L.ROAD_OLD && detail > 0)
            // Each stretch as long as the lane is wide takes one of four kinds of worn tarmac, some of them turned round.
            for (let k = Math.floor(s / vlen); k * vlen < s + l; k++) {
              const r = hash(e, k, 17)
              const from = Math.max(0, (k * vlen - s) / l)
              const to = Math.min(1, ((k + 1) * vlen - s) / l)
              if (to - from < 1e-4) continue
              const at = (t: number, side: number, u: number) => {
                const v = (s + t * l) / vlen - k
                return [
                  ax + (bx - ax) * t + (A[0] + (B[0] - A[0]) * t) * hw * side,
                  az + (bz - az) * t + (A[1] + (B[1] - A[1]) * t) * hw * side,
                  u,
                  r < 0.5 ? v : 1 - v
                ]
              }
              const poly = [at(from, -1, 0), at(to, -1, 0), at(to, 1, 1), at(from, 1, 1)]
              this.drape(m, poly, ox, oz, size, grid, side, top, LANES[Math.floor(r * 8) % 4], col)
            }
          else strip(-hw, hw, top, layer, col, 0, 1, vlen)
          const walled = detail > 0 && layer === L.ROAD_OLD && inOldCity(ax, az)
          if (walled) {
            // An open drain, a broken kerb, and stained cement run along both walls.
            const y = 0.004 + (e % 5) * 0.001
            under.push(() => {
              strip(hw - 0.12, hw + 1.58, y, L.GUTTER, OLD_TARMAC, 0, 1, 3.4)
              strip(-hw - 1.58, -hw + 0.12, y, L.GUTTER, OLD_TARMAC, 1, 0, 3.4)
            })
          } else if (urban && l > 1.5) {
            const cv = w.coverAt((ax + bx) / 2, (az + bz) / 2)
            if (cv === COVER.urban || cv === COVER.suburb || cv === COVER.paved) {
              under.push(() => {
                if (!one) strip(hw, hw + 1.7, 0.006, L.PAVER, [214, 200, 178], 0, 1, 1.7)
                strip(-hw - 1.7, -hw, 0.006, L.PAVER, [214, 200, 178], 0, 1, 1.7)
                // Slabs are missing every few steps, and dust fills the holes.
                for (let q = 3; q < l - 3; q += 7) {
                  const k = hash(e, Math.round(s0 + q), 37)
                  if (k > 0.55) continue
                  const near = hw + 0.35 + k
                  const far = near + 0.35 + ((k * 13) % 1) * 0.6
                  for (const side of one ? [-1] : [-1, 1]) {
                    const p = (u: number, d: number) => {
                      const t = (q + u * (0.5 + k * 2)) / l
                      const x = ax + (bx - ax) * t + (A[0] + (B[0] - A[0]) * t) * d * side
                      const z = az + (bz - az) * t + (A[1] + (B[1] - A[1]) * t) * d * side
                      return [x, z, x / 2.3, z / 2.3]
                    }
                    const hole = [p(-1, near), p(1, near + 0.1), p(0.8, far), p(-0.7, far)]
                    const c: Rgb = [206, 190, 164]
                    this.drape(m, hole, ox, oz, size, grid, SIDE, 0.0095, L.DIRT, c)
                  }
                }
                // An open drain and stained cement run on to the shops and walls.
                if (!one) {
                  strip(hw + 1.7, hw + 2.25, 0.004, L.GUTTER, WHITE, 0.16, 0.44, 3.4)
                  strip(hw + 2.25, hw + 3.95, 0.004, L.CONCRETE, VERGE, 0, 0.7, 2.4)
                }
                strip(-hw - 2.25, -hw - 1.7, 0.004, L.GUTTER, WHITE, 0.44, 0.16, 3.4)
                strip(-hw - 3.95, -hw - 2.25, 0.004, L.CONCRETE, VERGE, 0, 0.7, 2.4)
              })
            } else {
              under.push(() => {
                strip(hw, hw + 1.6, 0.005, L.DIRT, [225, 212, 190], 0, 0.6, 3)
                strip(-hw - 1.6, -hw, 0.005, L.DIRT, [225, 212, 190], 0, 0.6, 3)
              })
            }
          }
          if (detail > 0 && !walled && (cls === ROAD.street || cls === ROAD.service) && l > 3)
            this.fray(m, ax, az, bx, bz, l, hw, ox, oz, grid)
          if (cls === ROAD.rail && detail > 0) this.rails(m, ax, az, bx, bz, l)
        }
        s += l
      }
    }
    for (const lay of under) lay()
  }

  /** Plain discs that cover the overlap where roads meet. */
  private junctions(
    m: MeshBuilder,
    ox: number,
    oz: number,
    size: number,
    grid: Float32Array,
    side: number,
    detail: number,
    lift: number
  ) {
    const { w } = this
    const seen = new Set<number>()
    for (const e of w.edgesIn(ox, oz, ox + size - 1, oz + size - 1))
      for (const n of [w.edgeA[e], w.edgeB[e]]) {
        if (seen.has(n)) continue
        seen.add(n)
        const x = w.nodes[n * 2]
        const z = w.nodes[n * 2 + 1]
        let r = 0
        let best = 9
        let k = 0
        for (const q of w.edgesAt(n)) {
          const c = w.edgeClass[q]
          if (c > ROAD.service || w.deck[q]) continue
          k++
          r = Math.max(r, w.edgeWidth[q] / 2)
          best = Math.min(best, c)
        }
        if (
          k === 0 ||
          (k === 2 && best >= ROAD.street) ||
          x < ox - r ||
          x > ox + size + r ||
          z < oz - r ||
          z > oz + size + r
        )
          continue
        const old = best >= ROAD.street || inOldCity(x, z)
        const disc: number[][] = []
        for (let i = 0; i < 10; i++) {
          const a = (-i / 10) * Math.PI * 2
          const [px, pz] = [x + Math.cos(a) * r * 1.04, z + Math.sin(a) * r * 1.04]
          disc.push([px, pz, old ? px / 9 : (px - x) / 5, old ? pz / 9 : (pz - z) / 5])
        }
        this.drape(
          m,
          disc,
          ox,
          oz,
          size,
          grid,
          side,
          lift + (detail > 0 ? 0.013 : 0.2),
          old ? L.SQUARE : L.ASPHALT,
          old ? OLD_TARMAC : WHITE
        )
      }
  }

  /** Lays the tarmac of an open square over the lanes that meet in it, then the repairs and iron covers in the road. */
  private square(m: MeshBuilder, ox: number, oz: number, grid: Float32Array) {
    const { w } = this
    const o = { x: 0, z: 0, dx: 0, dz: 0 }
    for (const e of w.edgesIn(ox, oz, ox + 255, oz + 255)) {
      const cls = w.edgeClass[e]
      if (cls > ROAD.service || w.deck[e]) continue
      const hw = w.edgeWidth[e] / 2
      const len = w.edgeLen[e]
      for (let s = 3 + hash(e, 1, 23) * 8; s < len - 2; s += 7 + hash(e, s | 0, 24) * 11) {
        w.along(e, s, o)
        if (o.x < ox || o.x >= ox + 256 || o.z < oz || o.z >= oz + 256) continue
        const cover = w.coverAt(o.x, o.z)
        if (cover !== COVER.urban && cover !== COVER.suburb && cover !== COVER.paved) continue
        // Newer streets are repaired less.
        if (!inOldCity(o.x, o.z) && hash(e, s | 0, 22) < 0.55) continue
        const r = hash(e, s | 0, 25)
        const d = (hash(e, s | 0, 26) - 0.5) * 2 * (hw - 0.7)
        const at = (a: number, c: number, u: number, v: number) => [
          o.x + o.dx * a - o.dz * (c + d),
          o.z + o.dz * a + o.dx * (c + d),
          u,
          v
        ]
        if (r < 0.55) {
          // One of the four pictures in COVERS.
          const k = Math.floor((r / 0.55) * 4)
          const h = k === 1 ? 0.3 : 0.42
          const [u, v] = [(k % 2) * 0.5 + 0.02, k < 2 ? 0.52 : 0.02]
          const poly = [
            at(-h, -h, u, v),
            at(h, -h, u, v + 0.46),
            at(h, h, u + 0.46, v + 0.46),
            at(-h, h, u + 0.46, v)
          ]
          this.drape(m, poly, ox, oz, 256, grid, SIDE, 0.032, L.COVERS, OLD_TARMAC)
        } else {
          const [a, b] = r < 0.7 ? [0.35, Math.min(hw * 0.9, 2.2)] : [0.2 + r, 0.1 + r * 0.7]
          const j = (n: number) => 0.8 + hash(e, s | 0, 30 + n) * 0.4
          const p = (x: number, c: number) => at(x, c, x / 3, c / 3)
          const poly = [
            p(-a * j(0), -b * j(1)),
            p(a * 0.2, -b * j(2)),
            p(a * j(3), -b * j(4)),
            p(a * j(5), b * j(6)),
            p(-a * j(7), b * j(8))
          ]
          const fresh = hash(e, s | 0, 27) < 0.6
          this.drape(
            m,
            poly,
            ox,
            oz,
            256,
            grid,
            SIDE,
            0.029,
            fresh ? L.ASPHALT : L.CONCRETE,
            fresh ? [214, 212, 210] : [140, 136, 129]
          )
        }
      }
    }
    for (const q of PLAZAS) {
      if (q.every(p => p[0] < ox) || q.every(p => p[0] > ox + 256)) continue
      if (q.every(p => p[1] < oz) || q.every(p => p[1] > oz + 256)) continue
      const poly = q.map(p => [p[0], p[1], p[0] / 9, p[1] / 9])
      this.drape(m, poly, ox, oz, 256, grid, SIDE, 0.026, L.SQUARE, OLD_TARMAC)
    }
  }

  /** Tongues of grit that break the straight edge of the tarmac. */
  private fray(
    m: MeshBuilder,
    ax: number,
    az: number,
    bx: number,
    bz: number,
    l: number,
    hw: number,
    ox: number,
    oz: number,
    grid: Float32Array
  ) {
    const dx = (bx - ax) / l
    const dz = (bz - az) / l
    for (let s = 1.5; s < l - 1.5; s += 5.5)
      for (const side of [-1, 1]) {
        const k = hash(Math.round((ax + dx * s) * 10), Math.round((az + dz * s) * 10), side + 2)
        const x = ax + dx * s
        const z = az + dz * s
        if (k > 0.5 || x < ox || x >= ox + 256 || z < oz || z >= oz + 256) continue
        const half = 1.6 + k * 5
        const cover = this.w.coverAt(x, z)
        const c: Rgb =
          cover === COVER.urban || cover === COVER.paved ? [150, 148, 152] : [226, 216, 200]
        const p = (u: number, d: number) => {
          const qx = x + dx * u - dz * (hw - d) * side
          const qz = z + dz * u + dx * (hw - d) * side
          return [qx, qz, qx / 3.1, qz / 3.1]
        }
        const poly = [
          p(-half, -0.3),
          p(-half * 0.7, 0.06 + k * 0.2),
          p(-half * 0.25, 0.14 + k * 0.7),
          p(half * 0.15, 0.18 + k * 0.6),
          p(half * 0.65, 0.05 + k * 0.4),
          p(half, -0.3)
        ]
        this.drape(m, side > 0 ? poly : poly.reverse(), ox, oz, 256, grid, SIDE, 0.019, L.SAND, c)
      }
  }

  /** Unit offset to the right of travel at a polyline point, stretched so strips keep their width on bends. */
  private miter(p: number, p0: number, p1: number): Point {
    const { pts } = this.w
    const dir = (q: number): Point => {
      const dx = pts[q * 2 + 2] - pts[q * 2]
      const dz = pts[q * 2 + 3] - pts[q * 2 + 1]
      const l = Math.hypot(dx, dz) || 1
      return [dx / l, dz / l]
    }
    const a = dir(Math.max(p0, p - 1))
    const b = dir(Math.min(p1 - 1, p))
    const n: Point = [-(a[1] + b[1]), a[0] + b[0]]
    const l = Math.hypot(n[0], n[1]) || 1
    n[0] /= l
    n[1] /= l
    const k = Math.max(0.5, n[0] * -b[1] + n[1] * b[0])
    return [n[0] / k, n[1] / k]
  }

  private rails(m: MeshBuilder, ax: number, az: number, bx: number, bz: number, l: number) {
    const dx = (bx - ax) / l
    const dz = (bz - az) / l
    const n = Math.ceil(l / 8)
    if (ax < m.ox || ax >= m.ox + 256 || az < m.oz || az >= m.oz + 256) return
    for (let i = 0; i < n; i++) {
      const p = (i / n) * l
      const q = ((i + 1) / n) * l
      for (const o of [-0.84, 0.84]) {
        const x0 = ax + dx * p - dz * o
        const z0 = az + dz * p + dx * o
        const x1 = ax + dx * q - dz * o
        const z1 = az + dz * q + dx * o
        m.bar(
          [x0, this.ground.at(x0, z0) + 0.22, z0],
          [x1, this.ground.at(x1, z1) + 0.22, z1],
          0.06,
          [150, 128, 108]
        )
      }
    }
    for (let s = 0.4; s < l; s += 1.3) {
      const x = ax + dx * s
      const z = az + dz * s
      m.box(
        x,
        this.ground.at(x, z) + 0.02,
        z,
        1.3,
        0.12,
        0.13,
        -dz,
        dx,
        L.CONCRETE,
        [176, 170, 160]
      )
    }
  }

  /** Whether a point lies on the deck of another flyover. */
  private besideSpan(e: number, x: number, z: number) {
    const { w } = this
    const r = w.nearestRoad(x, z, 14, q => q !== e && w.deck[q] === 2)
    return !!r && r.d < w.edgeWidth[r.edge] / 2 + 0.3
  }

  /** Whether a point beside an edge lies on another road. */
  private meets(e: number, [x, , z]: [number, number, number]) {
    const { w } = this
    const r = w.nearestRoad(x, z, 14, q => q !== e && w.edgeClass[q] <= ROAD.foot)
    return !!r && r.d < w.edgeWidth[r.edge] / 2 + 0.2
  }

  private deck(
    m: MeshBuilder,
    solid: Solid | null,
    e: number,
    s: number,
    l: number,
    ax: number,
    az: number,
    bx: number,
    bz: number,
    A: Point,
    B: Point,
    hw: number,
    layer: number,
    col: Rgb,
    vlen: number,
    detail: number
  ) {
    const n = detail > 0 ? Math.max(1, Math.ceil(l / 6)) : Math.max(1, Math.ceil(l / 30))
    const stone: Rgb = [214, 203, 180]
    const dx = (bx - ax) / l
    const dz = (bz - az) / l
    for (let i = 0; i < n; i++) {
      const t0 = i / n
      const t1 = (i + 1) / n
      const at = (t: number, o: number, y: number): [number, number, number] => [
        ax + (bx - ax) * t + (A[0] + (B[0] - A[0]) * t) * o,
        y,
        az + (bz - az) * t + (A[1] + (B[1] - A[1]) * t) * o
      ]
      const flat = (t: number, o: number): Point => {
        const q = at(t, o, 0)
        return [q[0], q[2]]
      }
      const y0 = this.ground.roadY(e, 0, 0, s + l * t0)
      const y1 = this.ground.roadY(e, 0, 0, s + l * t1)
      const v0 = (s + l * t0) / vlen
      const v1 = (s + l * t1) / vlen
      const w = hw + (detail < 0 ? 0 : 0.35)
      m.quad(
        [
          at(t0, -hw, y0 + 0.012),
          at(t0, hw, y0 + 0.012),
          at(t1, hw, y1 + 0.012),
          at(t1, -hw, y1 + 0.012)
        ],
        [
          [0, v0],
          [1, v0],
          [1, v1],
          [0, v1]
        ],
        layer,
        col
      )
      if (detail < 0) continue
      if (this.w.deck[e] === 2) {
        this.span(m, solid, e, s + l * t0, at, t0, t1, hw, y0, y1, dx, dz, (t1 - t0) * l)
        continue
      }
      for (const o of [-1, 1]) {
        // Parapet and arched stone side of the causeway.
        const a = at(t0, o * w, y0 - 3)
        const b = at(t1, o * w, y1 - 3)
        // Leave the wall out where another road joins or runs alongside.
        if (this.meets(e, a) || this.meets(e, b) || this.meets(e, at((t0 + t1) / 2, o * w, 0)))
          continue
        const wet = this.w.waterLevel(...flat((t0 + t1) / 2, 0))
        if (detail > 0 && wet > -1e6 && this.w.shoreAt(...flat((t0 + t1) / 2, 0)) < 0) {
          this.arches(m, flat, t0, t1, o, w, y0, y1, wet, this.w.edgeClass[e] === ROAD.foot)
          const c = at(t0, o * hw, y0)
          const d = at(t1, o * hw, y1)
          solid?.quad(c, d, [d[0], y1 + 1, d[2]], [c[0], y0 + 1, c[2]])
          continue
        }
        const q: [number, number, number][] =
          o > 0
            ? [b, a, [a[0], y0 + 0.9, a[2]], [b[0], y1 + 0.9, b[2]]]
            : [a, b, [b[0], y1 + 0.9, b[2]], [a[0], y0 + 0.9, a[2]]]
        const u = ((t1 - t0) * l) / 3
        m.quad(
          q,
          [
            [0, 0],
            [u, 0],
            [u, 1.3],
            [0, 1.3]
          ],
          L.ASHLAR,
          stone
        )
        const c = at(t0, o * hw, y0)
        const d = at(t1, o * hw, y1)
        const r: [number, number, number][] =
          o > 0
            ? [c, d, [d[0], y1 + 0.9, d[2]], [c[0], y0 + 0.9, c[2]]]
            : [d, c, [c[0], y0 + 0.9, c[2]], [d[0], y1 + 0.9, d[2]]]
        m.quad(
          r,
          [
            [0, 0],
            [u, 0],
            [u, 0.3],
            [0, 0.3]
          ],
          L.ASHLAR,
          stone
        )
        const top: [number, number, number][] = [
          [c[0], y0 + 0.9, c[2]],
          [d[0], y1 + 0.9, d[2]],
          [b[0], y1 + 0.9, b[2]],
          [a[0], y0 + 0.9, a[2]]
        ]
        m.quad(
          o > 0 ? top : [top[1], top[0], top[3], top[2]],
          [
            [0, 0],
            [u, 0],
            [u, 0.1],
            [0, 0.1]
          ],
          L.WHITE,
          stone
        )
        if (solid) solid.quad(c, d, [d[0], y1 + 0.95, d[2]], [c[0], y0 + 0.95, c[2]])
      }
      if (solid) {
        solid.quad(at(t0, -hw, y0), at(t0, hw, y0), at(t1, hw, y1), at(t1, -hw, y1))
        const [x, , z] = at((t0 + t1) / 2, 0, 0)
        const wl = this.w.waterLevel(x, z)
        if (wl > -1e6 && this.w.shoreAt(x, z) < 0) {
          // A stone pier under each joint, with a cutwater that breaks the current.
          const [px, , pz] = at(t0, 0, 0)
          m.box(px, wl - 6, pz, hw + 0.5, y0 - 0.4 - wl + 6, 0.55, -dz, dx, L.ASHLAR, stone)
          m.box(px, wl - 6, pz, hw + 0.8, 6.5, 0.7, -dz, dx, L.ASHLAR, [178, 168, 148])
        }
      }
    }
  }

  /** One length of a flyover: girders, crash barriers with painted stripes, earth-filled ramps, and round piers. */
  private span(
    m: MeshBuilder,
    solid: Solid | null,
    e: number,
    s: number,
    at: (t: number, o: number, y: number) => [number, number, number],
    t0: number,
    t1: number,
    hw: number,
    y0: number,
    y1: number,
    dx: number,
    dz: number,
    len: number
  ) {
    const grey: Rgb = [206, 202, 194]
    const w = hw + 0.35
    const [cx, , cz] = at((t0 + t1) / 2, 0, 0)
    const land = this.ground.at(cx, cz)
    // Below this height the ramp is solid ground between two retaining walls.
    const ramp = (y0 + y1) / 2 - land < 3
    const u = len / 3
    const [v0, v1] = bandV(BAND.kerb)
    const side = (
      o: number,
      d: number,
      low: [number, number],
      high: [number, number],
      layer: number,
      c: Rgb,
      v: [number, number]
    ) => {
      const [a, b] = [at(t0, o * d, low[0]), at(t1, o * d, low[1])]
      const [p, q] = [at(t0, o * d, high[0]), at(t1, o * d, high[1])]
      const quad = o > 0 ? [b, a, p, q] : [a, b, q, p]
      m.quad(
        quad,
        [
          [0, v[0]],
          [u, v[0]],
          [u, v[1]],
          [0, v[1]]
        ],
        layer,
        c
      )
    }
    // Barriers open at street level where another road joins.
    const open = (y0 + y1) / 2 - land < 1.6
    for (const o of [-1, 1]) {
      const ends = [t0, (t0 + t1) / 2, t1].map(t => at(t, o * w, 0))
      if (open && ends.some(p => this.meets(e, p))) continue
      // Twin carriageways that overlap share one surface without a barrier between them.
      if (ends.some(([x, , z]) => this.besideSpan(e, x, z))) continue
      const foot: [number, number] = ramp ? [land - 1.5, land - 1.5] : [y0 - 1.1, y1 - 1.1]
      side(o, w, foot, [y0, y1], L.CONCRETE, grey, [0, ramp ? 1 : 0.35])
      side(o, w, [y0, y1], [y0 + 0.9, y1 + 0.9], L.BANDS, WHITE, [v0, v1])
      side(-o, -hw, [y0, y1], [y0 + 0.9, y1 + 0.9], L.CONCRETE, grey, [0, 0.3])
      const [a, b, c, d] = [
        at(t0, o * hw, y0 + 0.9),
        at(t1, o * hw, y1 + 0.9),
        at(t1, o * w, y1 + 0.9),
        at(t0, o * w, y0 + 0.9)
      ]
      m.quad(o > 0 ? [a, b, c, d].reverse() : [a, b, c, d], CAP, L.WHITE, grey)
      if (!solid) continue
      solid.quad(at(t0, o * hw, y0), at(t1, o * hw, y1), b, a)
      if (ramp) solid.quad(at(t0, o * w, land - 1), at(t1, o * w, land - 1), c, d)
    }
    if (!ramp)
      m.quad(
        [at(t0, w, y0 - 1.1), at(t0, -w, y0 - 1.1), at(t1, -w, y1 - 1.1), at(t1, w, y1 - 1.1)],
        CAP,
        L.CONCRETE,
        [150, 148, 144]
      )
    if (!solid) return
    solid.quad(at(t0, -hw, y0), at(t0, hw, y0), at(t1, hw, y1), at(t1, -hw, y1))
    // A round pier with a hammerhead every 24 m, left out where it would stand in a road.
    if (ramp || Math.floor(s / 24) === Math.floor((s + len) / 24)) return
    const [px, , pz] = at(t0, 0, 0)
    const road = this.w.nearestRoad(
      px,
      pz,
      20,
      q => !this.w.deck[q] && this.w.edgeClass[q] <= ROAD.foot
    )
    if (road && road.d < this.w.edgeWidth[road.edge] / 2 + 1.3) return
    const g = this.ground.at(px, pz)
    m.tube(px, g - 0.5, pz, 0.85, 0.85, y0 - 2 - g + 0.5, 10, L.CONCRETE, grey)
    m.box(px, y0 - 2, pz, w * 0.8, 0.95, 0.8, -dz, dx, L.CONCRETE, grey, 1 / 3, false, true)
    solid.box(px, g - 0.5, pz, 0.75, y0 - g - 0.6, 0.75, dx, dz)
  }

  /** One bay of a lake bridge on one side: a brick arch between stone piers, with a parapet or an iron railing. */
  private arches(
    m: MeshBuilder,
    flat: (t: number, o: number) => Point,
    t0: number,
    t1: number,
    o: number,
    w: number,
    y0: number,
    y1: number,
    water: number,
    foot: boolean
  ) {
    const brick: Rgb = [214, 142, 112]
    const stone: Rgb = [222, 208, 182]
    const n = 8
    const spring = water + 0.25
    const crown = Math.min(y0, y1) - 0.45
    const edge = 0.1
    const at = (t: number, y: number, out: number): [number, number, number] => {
      const [x, z] = flat(t, o * (w + out))
      return [x, y, z]
    }
    const arc = (k: number) => {
      const u = k / n
      const a = Math.PI * (1 - u)
      return {
        t: t0 + (t1 - t0) * (0.5 + (Math.cos(a) * (1 - edge * 2)) / 2),
        y: spring + (crown - spring) * Math.sin(a)
      }
    }
    const face = (p: [number, number, number][], uv: [number, number][], layer: number, c: Rgb) =>
      m.quad(
        o > 0 ? [p[1], p[0], p[3], p[2]] : p,
        o > 0 ? [uv[1], uv[0], uv[3], uv[2]] : uv,
        layer,
        c
      )
    const span = Math.hypot(at(t1, 0, 0)[0] - at(t0, 0, 0)[0], at(t1, 0, 0)[2] - at(t0, 0, 0)[2])
    const deck = (t: number) => y0 + ((y1 - y0) * (t - t0)) / (t1 - t0) - 0.05
    const strip = (a: { t: number; y: number }, b: { t: number; y: number }) => {
      const u = [((a.t - t0) / (t1 - t0)) * span, ((b.t - t0) / (t1 - t0)) * span]
      face(
        [at(a.t, a.y, 0), at(b.t, b.y, 0), at(b.t, deck(b.t), 0), at(a.t, deck(a.t), 0)],
        [
          [u[0] / 3, a.y / 3],
          [u[1] / 3, b.y / 3],
          [u[1] / 3, deck(b.t) / 3],
          [u[0] / 3, deck(a.t) / 3]
        ],
        L.ASHLAR,
        stone
      )
    }
    strip({ t: t0, y: water - 2 }, { t: arc(0).t, y: water - 2 })
    strip({ t: arc(n).t, y: water - 2 }, { t: t1, y: water - 2 })
    for (let k = 0; k < n; k++) {
      const a = arc(k)
      const b = arc(k + 1)
      strip(a, b)
      // The brick ring stands a little proud of the stone, and the vault runs half way under the deck.
      const lift = (q: { t: number; y: number }) => ({
        t: t0 + (t1 - t0) * 0.5 + (q.t - (t0 + t1) / 2) * 1.09,
        y: q.y + 0.34 * ((q.y - spring) / (crown - spring) + 0.25)
      })
      const c = lift(b)
      const d = lift(a)
      face(
        [at(a.t, a.y, 0.05), at(b.t, b.y, 0.05), at(c.t, c.y, 0.05), at(d.t, d.y, 0.05)],
        [
          [0, 0],
          [0.3, 0],
          [0.3, 0.15],
          [0, 0.15]
        ],
        L.BRICK,
        brick
      )
      face(
        [at(b.t, b.y, 0.05), at(a.t, a.y, 0.05), at(a.t, a.y, -w), at(b.t, b.y, -w)],
        [
          [0, 0],
          [0.3, 0],
          [0.3, w / 3],
          [0, w / 3]
        ],
        L.BRICK,
        [150, 100, 80]
      )
    }
    if (foot) {
      const iron: Rgb = [38, 40, 44]
      // A lamp post stands over each pier on one side.
      if (o > 0) {
        const [x, y, z] = at(t0, y0, -0.1)
        m.tube(x, y, z, 0.05, 0.035, 3.1, 5, L.PAINT, iron)
        m.lathe(x, y + 3.05, z, LANTERN, 6, L.PAINT, [250, 240, 206])
      }
      for (const h of [0.12, 0.55, 1])
        m.bar(at(t0, y0 + h, -0.1), at(t1, y1 + h, -0.1), 0.025, iron)
      for (let k = 0; k <= 8; k++) {
        const t = t0 + ((t1 - t0) * k) / 8
        const y = deck(t) + 0.05
        m.bar(at(t, y, -0.1), at(t, y + (k % 4 ? 1 : 1.15), -0.1), k % 4 ? 0.014 : 0.035, iron)
      }
      return
    }
    const [a, b] = [at(t0, 0, -0.17), at(t1, 0, -0.17)]
    const l = Math.hypot(b[0] - a[0], b[2] - a[2])
    m.box(
      (a[0] + b[0]) / 2,
      Math.min(y0, y1) - 0.1,
      (a[2] + b[2]) / 2,
      l / 2,
      1.05 + Math.abs(y1 - y0),
      0.17,
      (b[0] - a[0]) / l,
      (b[2] - a[2]) / l,
      L.ASHLAR,
      stone
    )
  }

  /** Lamps, wires, stalls, benches, and parked-vehicle spaces along the streets of a tile. */
  private furniture(
    m: MeshBuilder,
    solid: Solid,
    ox: number,
    oz: number,
    lamps: number[],
    parking: number[],
    stalls: number[]
  ) {
    const { w, ground } = this
    const within = (x: number, z: number) => x >= ox && x < ox + 256 && z >= oz && z < oz + 256
    for (const q of SQUARES) {
      for (const [list, size] of [
        [q.autos, 4],
        [q.bikes, 3]
      ] as const)
        for (const [x, z, h] of list) if (within(x, z)) parking.push(x, ground.at(x, z), z, h, size)
      for (const [x, z, away] of q.carts) {
        if (!within(x, z)) continue
        const [s, c] = [Math.sin(away), Math.cos(away)]
        const y = ground.at(x, z)
        cart(m, { x, y, z, dx: -c, dz: s }, random(Math.round(x * 7 + z)))
        solid.box(x, y, z, 0.95, 1, 0.55, c, -s)
        const [vx, vz] = [x + s * 1.05, z + c * 1.05]
        stalls.push(vx, ground.at(vx, vz), vz, away + Math.PI)
      }
    }
    const o = { x: 0, z: 0, dx: 0, dz: 0 }
    const steel: Rgb = [128, 132, 136]
    for (const [x, z, h, size] of STANDS)
      if (within(x, z)) parking.push(x, ground.at(x, z), z, h, size)
    for (const e of w.edgesIn(ox, oz, ox + 255, oz + 255)) {
      const cls = w.edgeClass[e]
      if (cls > ROAD.service || w.deck[e]) continue
      const len = w.edgeLen[e]
      const hw = w.edgeWidth[e] / 2
      w.along(e, len / 2, o)
      const main = cls <= ROAD.tertiary && !inOldCity(o.x, o.z)
      const gap = main ? 28 : 34
      const side = hash(e, 1) < 0.5 || w.edgeFlags[e] & 1 ? -1 : 1
      const out = hw + (main ? 1.35 : 0.35)
      let prev: [number, number, number] | null = null
      const count = Math.floor(len / gap)
      for (let k = 0; k <= count; k++) {
        const s = gap * (k + 0.5)
        if (s > len - 3) break
        w.along(e, s, o)
        // Off the main roads a pole stands against the first wall, or well clear of anything that drives the lane.
        let d = main ? out : hw + 1.3
        let hug = main
        for (let q = out; !main && q < hw + 3.6; q += 0.25)
          if (this.built.at(o.x - o.dz * q * side, o.z + o.dx * q * side)) {
            d = q - 0.3
            hug = true
            break
          }
        const x = o.x - o.dz * d * side
        const z = o.z + o.dx * d * side
        if (
          this.built.at(x, z) ||
          this.roadGap(x, z) < (main ? 0.05 : hug ? 0.3 : 1) ||
          onLandmark(x, z)
        ) {
          prev = null
          continue
        }
        const y = ground.at(x, z)
        const top: [number, number, number] = [x, y + (main ? 7.6 : 6.8), z]
        if (within(x, z)) {
          m.tube(
            x,
            y - 0.3,
            z,
            main ? 0.1 : 0.09,
            0.065,
            main ? 8 : 7.2,
            6,
            main ? L.PAINT : L.CONCRETE,
            main ? steel : [178, 172, 162]
          )
          solid.box(x, y - 0.3, z, 0.12, 5, 0.12, 1, 0)
          const arm = main ? 1.9 : 1
          const hx = x + o.dz * side * arm
          const hz = z - o.dx * side * arm
          const hy = y + (main ? 7.9 : 5.8)
          if (main || k % 2 === 0) {
            m.bar([x, hy - 0.4, z], [hx, hy, hz], 0.035, steel)
            m.box(
              hx,
              hy - 0.08,
              hz,
              0.34,
              0.1,
              0.13,
              o.dz * side,
              -o.dx * side,
              L.PAINT,
              [225, 225, 215],
              1,
              true,
              true
            )
            bulb(m, hx, hy - 0.12, hz, 0.1, 0.5, 0.44)
            lamps.push(hx, hy - 0.1, hz)
          }
          if (!main)
            m.box(
              x,
              y + 6.6,
              z,
              0.65,
              0.08,
              0.05,
              -o.dz,
              o.dx,
              L.WOOD,
              [150, 130, 110],
              1,
              true,
              true
            )
        }
        if (prev && !main && within(x, z)) {
          // Sagging power lines between poles.
          for (let c = -1; c <= 1; c++) {
            let a: [number, number, number] | null = null
            for (let q = 0; q <= 4; q++) {
              const t = q / 4
              const p: [number, number, number] = [
                prev[0] + (x - prev[0]) * t - o.dz * c * 0.55,
                prev[1] + (top[1] - prev[1]) * t - Math.sin(t * Math.PI) * 0.7,
                prev[2] + (z - prev[2]) * t + o.dx * c * 0.55
              ]
              if (a) m.bar(a, p, 0.016, [34, 34, 36])
              a = p
            }
          }
        }
        prev = top
      }
      this.kerb(m, solid, e, cls, len, hw, within, parking, stalls)
    }
    for (const [x, z] of w.h.signals) if (within(x, z)) this.signal(m, x, z)
  }

  /** Bapu Bazaar parks its two-wheelers in a marked strip down the middle of the road, clear of both lanes. */
  private centreParking(
    m: MeshBuilder,
    e: number,
    len: number,
    within: (x: number, z: number) => boolean,
    parking: number[]
  ) {
    const { w, ground } = this
    const o = { x: 0, z: 0, dx: 0, dz: 0 }
    // Two painted lines mark the strip. Rows of six leave gaps to cross through, and the junctions stay clear.
    for (let s = 12; s < len - 12; s += 11) {
      w.along(e, s, o)
      if (!within(o.x, o.z) || o.z > -366 || o.z < -600) continue
      const y = ground.at(o.x, o.z)
      for (const side of [-1.1, 1.1])
        m.box(
          o.x - o.dz * side,
          y,
          o.z + o.dx * side,
          5.5,
          0.03,
          0.06,
          o.dx,
          o.dz,
          L.PAINT,
          [232, 228, 214],
          1
        )
      for (let k = 0; k < 6; k++) {
        const [x, z] = [o.x + o.dx * (k - 2.5) * 0.8, o.z + o.dz * (k - 2.5) * 0.8]
        parking.push(x, ground.at(x, z), z, Math.atan2(o.dx, o.dz) + 1.2, 0)
      }
    }
  }

  private kerb(
    m: MeshBuilder,
    solid: Solid,
    e: number,
    cls: number,
    len: number,
    hw: number,
    within: (x: number, z: number) => boolean,
    parking: number[],
    stalls: number[]
  ) {
    const { w, ground } = this
    const o = { x: 0, z: 0, dx: 0, dz: 0 }
    const r = random(e * 31 + 7)
    const main = cls <= ROAD.tertiary
    if (w.h.names[w.edgeName[e]] === 'Bapu Bazar') this.centreParking(m, e, len, within, parking)
    for (let s = 5 + r() * 6; s < len - 5; s += main ? 7 : 9) {
      const roll = r()
      const side = r() < 0.5 || w.edgeFlags[e] & 1 ? -1 : 1
      const spin = r()
      w.along(e, s, o)
      const cover = w.coverAt(o.x, o.z)
      const busy = cover === COVER.urban || cover === COVER.suburb
      if (!busy || onLandmark(o.x, o.z) || this.street.taken(o.x, o.z)) continue
      const px = (d: number): Point => [o.x - o.dz * d * side, o.z + o.dx * d * side]
      if (roll < 0.34) {
        const small = roll < 0.22
        const d = small ? hw + (main ? 0.5 : -0.35) : hw + (main ? 0.4 : -0.6)
        if (!small && !main && w.edgeWidth[e] < 5) continue
        const [x, z] = px(d)
        if (!within(x, z) || atSquare(x, z)) continue
        const [qx, qz] = px(d + 0.8)
        if (this.built.at(x, z) || (!small && this.built.at(qx, qz))) continue
        const heading = Math.atan2(o.dx * -side, o.dz * -side)
        // Two-wheelers stand in rows of up to four outside shops.
        const [sx, sz] = px(hw + 4.6)
        const shop = main && this.built.at(sx, sz)?.type === BUILDING.shop
        const row = small && (shop || inOldCity(x, z)) ? 1 + Math.floor(spin * 4) : 1
        for (let k = 0; k < row; k++) {
          const [bx, bz] = [x + o.dx * k * 0.85, z + o.dz * k * 0.85]
          if (
            k &&
            (this.built.at(bx, bz) || !within(bx, bz) || onLandmark(bx, bz) || atSquare(bx, bz))
          )
            break
          parking.push(
            bx,
            ground.at(bx, bz),
            bz,
            small ? heading + (row > 1 ? 0.5 : 1.2) : heading,
            small ? 0 : spin < 0.3 ? 2 : 1
          )
        }
      } else if (roll < 0.42 && cls <= ROAD.street) {
        const [x, z] = px(hw + (main ? 0.7 : -0.1))
        if (!within(x, z) || this.built.at(x, z)) continue
        const y = ground.at(x, z)
        // The cart's outward side faces the road.
        cart(m, { x, y, z, dx: -o.dx * side, dz: -o.dz * side }, r)
        solid.box(x, y, z, 0.95, 1, 0.55, o.dx, o.dz)
        const [vx, vz] = px(hw + (main ? 1.75 : 0.75))
        if (!this.built.at(vx, vz))
          stalls.push(vx, ground.at(vx, vz), vz, Math.atan2(o.dz * side, -o.dx * side))
      } else if (roll < 0.47 && main) {
        const [x, z] = px(hw + 1.3)
        if (!within(x, z) || this.built.at(x, z)) continue
        const y = ground.at(x, z)
        if (spin < 0.5) {
          m.box(
            x,
            y + 0.38,
            z,
            0.8,
            0.07,
            0.22,
            o.dx,
            o.dz,
            L.MARBLE,
            [226, 218, 200],
            1,
            true,
            true
          )
          for (const q of [-0.6, 0.6])
            m.box(
              x + o.dx * q,
              y,
              z + o.dz * q,
              0.08,
              0.4,
              0.2,
              o.dx,
              o.dz,
              L.MARBLE,
              [200, 190, 174],
              1,
              false
            )
        } else {
          m.tube(x, y, z, 0.26, 0.3, 0.75, 8, L.PAINT, spin < 0.75 ? [48, 122, 72] : [52, 96, 158])
        }
      } else if (roll < 0.5) {
        // A litter heap, a common sight at street corners.
        const [x, z] = px(hw + 0.2)
        if (!within(x, z) || this.built.at(x, z)) continue
        const y = ground.at(x, z)
        for (let i = 0; i < 4; i++)
          m.box(
            x + (r() - 0.5) * 0.9,
            y - 0.05,
            z + (r() - 0.5) * 0.9,
            0.14 + r() * 0.12,
            0.12 + r() * 0.2,
            0.12,
            r(),
            r(),
            L.PAINT,
            pick([hex('#d8d4c8'), hex('#5c7fa8'), hex('#a8783f'), hex('#3c3a38')], r()),
            1
          )
      }
    }
  }

  private signal(m: MeshBuilder, x: number, z: number) {
    const hit = this.w.nearestRoad(x, z, 25, e => this.w.edgeClass[e] <= ROAD.tertiary)
    if (!hit) return
    const hw = this.w.edgeWidth[hit.edge] / 2
    const px = hit.x + hit.dz * (hw + 0.8)
    const pz = hit.z - hit.dx * (hw + 0.8)
    const y = this.ground.at(px, pz)
    m.tube(px, y - 0.2, pz, 0.09, 0.07, 4.4, 6, L.STRIPE, [240, 220, 90])
    for (const d of [1, -1]) {
      m.box(
        px,
        y + 3.2,
        pz,
        0.17,
        1,
        0.14,
        hit.dz * d,
        -hit.dx * d,
        L.PAINT,
        [32, 34, 36],
        1,
        true,
        true
      )
      for (let i = 0; i < 3; i++)
        m.box(
          px + hit.dx * 0.15 * d,
          y + 3.3 + i * 0.3,
          pz + hit.dz * 0.15 * d,
          0.09,
          0.18,
          0.03,
          -hit.dz,
          hit.dx,
          L.PAINT,
          i === 0 ? [40, 190, 90] : i === 1 ? [240, 180, 40] : [220, 50, 40],
          1
        )
    }
  }

  /** Scatters trees by land cover, keeping them off roads, water, and roofs. */
  private trees(tx: number, tz: number) {
    this.built.list(tx, tz)
    const { w, ground } = this
    const ox = w.h.x0 + tx * 256
    const oz = w.h.z0 + tz * 256
    const r = random(tx * 7349 + tz * 91193)
    const out: number[] = []
    const put = (k: number, x: number, z: number, s: number) => {
      if (
        onLandmark(x, z) ||
        underAwning(x, z) ||
        // Nothing hides the centre of a circle.
        CENTRES.some(([cx, cz, r]) => (x - cx) ** 2 + (z - cz) ** 2 < (r + 9) ** 2) ||
        this.street.taken(x, z) ||
        w.shoreAt(x, z) < 2.5 ||
        this.roadGap(x, z) < (k === TREE.bush || k === TREE.dry ? 0.8 : 1.5)
      )
        return
      if (this.built.at(x, z) || this.built.at(x + 1.5, z) || this.built.at(x, z + 1.5)) return
      out.push(k, x, ground.at(x, z) - 0.15, z, s, r() * Math.PI * 2)
    }
    const cells = 13
    const size = 256 / cells
    for (let i = 0; i < cells; i++)
      for (let j = 0; j < cells; j++) {
        const x = ox + (i + r()) * size
        const z = oz + (j + r()) * size
        const cv = w.coverAt(x, z)
        const veg = w.greenAt(x, z)
        // Bare ground skips most of its trees, and ground that looks green from space gets more.
        const a = r() / (0.35 + veg * 1.5)
        const s = 0.75 + r() * 0.6
        const clump = noise(x / 70, z / 70, 9)
        switch (cv) {
          case COVER.forest:
            if (a < 0.4) put(TREE.acacia, x, z, s * 1.05)
            else if (a < 0.72) put(TREE.neem, x, z, s * 0.85)
            else if (a < 1.3) put(a < 0.86 ? TREE.bush : TREE.dry, x, z, s * 1.3)
            if (clump > 0.45) put(TREE.acacia, x + 7, z + 5, s)
            break
          case COVER.scrub:
          case COVER.rock:
            if (a < 0.4 + clump * 0.3) put(TREE.acacia, x, z, s * 0.75)
            else if (a < 0.9) put(a < 0.78 ? TREE.dry : TREE.bush, x, z, s)
            if (clump > 0.5) put(TREE.acacia, x + 8, z - 6, s * 0.7)
            break
          case COVER.park:
            if (a < 0.34) put(TREE.neem, x, z, s * 1.1)
            else if (a < 0.48) put(TREE.palm, x, z, s)
            else if (a < 0.6) put(TREE.ashoka, x, z, s)
            else if (a < 0.66) put(TREE.banyan, x, z, s)
            else if (a < 0.8) put(TREE.flower, x, z, s)
            break
          case COVER.farm:
          case COVER.earth:
            if (a < 0.1 + clump * 0.1) put(a < 0.06 ? TREE.neem : TREE.acacia, x, z, s)
            else if (a < 0.24) put(TREE.bush, x, z, s * 0.8)
            break
          case COVER.suburb:
            if (a < 0.13) put(TREE.neem, x, z, s * 0.85)
            else if (a < 0.17) put(TREE.ashoka, x, z, s * 0.9)
            else if (a < 0.2) put(TREE.palm, x, z, s * 0.8)
            else if (a < 0.25) put(TREE.flower, x, z, s)
            break
          case COVER.urban:
            if (a < 0.07) put(a < 0.04 ? TREE.neem : TREE.fig, x, z, s * 0.8)
            break
          case COVER.airfield:
            if (a < 0.05) put(TREE.dry, x, z, s)
            break
        }
        // Lakeside promenades are lined with palms and neem.
        const d = w.shoreAt(x, z)
        if (d > -8 && d < 28 && inOldCity(x, z)) {
          // Old trees shade the ghats between the houses. A few tries find the gaps.
          const had = out.length
          for (let k = 0; k < 5 && out.length === had; k++) {
            const [u, v] = [x + (r() - 0.5) * 24, z + (r() - 0.5) * 24]
            const e = w.shoreAt(u, v)
            const open = ![4, -4].some(q => this.built.at(u + q, v) || this.built.at(u, v + q))
            if (e > 4 && e < 18 && open && r() < 0.7)
              put(r() < 0.4 ? TREE.neem : r() < 0.7 ? TREE.fig : TREE.banyan, u, v, s * 1.1)
          }
        } else if (d > 3 && d < 14 && r() > 0.72) put(r() > 0.5 ? TREE.palm : TREE.neem, x, z, s)
      }
    const o = { x: 0, z: 0, dx: 0, dz: 0 }
    for (const e of w.edgesIn(ox, oz, ox + 255, oz + 255)) {
      const cls = w.edgeClass[e]
      if (cls > ROAD.street || w.deck[e]) continue
      const q = random(e * 17 + 3)
      // One kind leads on each road, and every third tree is another, as people plant their own.
      const pick = () => {
        const k = q()
        return k < 0.5 ? TREE.neem : k < 0.72 ? TREE.fig : k < 0.88 ? TREE.banyan : TREE.ashoka
      }
      const kind = pick()
      // The drive round Fateh Sagar runs under old shade trees, all on the side away from the water.
      w.along(e, w.edgeLen[e] / 2, o)
      const drive =
        o.x > -1500 && o.x < 200 && o.z > -4200 && o.z < -1850 && w.shoreAt(o.x, o.z) < 22
      const step = drive ? 11 : cls <= ROAD.tertiary ? 13 : 26
      for (let s = 8 + q() * 9; s < w.edgeLen[e] - 6; s += step) {
        const roll = q()
        const coin = q() < 0.5 ? 1 : -1
        w.along(e, s, o)
        const inland =
          w.shoreAt(o.x - o.dz * 9, o.z + o.dx * 9) > w.shoreAt(o.x + o.dz * 9, o.z - o.dx * 9)
        const side = drive ? (inland ? 1 : -1) : coin
        const d = w.edgeWidth[e] / 2 + (drive ? 3.4 : cls <= ROAD.tertiary ? 2.6 : 1.7)
        const x = o.x - o.dz * d * side
        const z = o.z + o.dx * d * side
        // Where a shop stands right behind, only a young tree fits between it and the road.
        const tight =
          cls <= ROAD.tertiary &&
          !drive &&
          !!this.built.at(o.x - o.dz * (d + 2.6) * side, o.z + o.dx * (d + 2.6) * side)
        if (
          roll < (drive ? 0.8 : tight ? 0.34 : cls <= ROAD.tertiary ? 0.65 : 0.55) &&
          x >= ox &&
          x < ox + 256 &&
          z >= oz &&
          z < oz + 256
        )
          if (tight) put(q() < 0.7 ? TREE.neem : TREE.ashoka, x, z, 0.42 + roll * 0.5)
          else put(q() < 0.67 ? kind : pick(), x, z, 0.7 + roll * 0.7)
      }
    }
    return new Float32Array(out)
  }
}

const NONE = new Float32Array(0)
const CENTRES = Object.values(CIRCLES)
/** Tint of lanes and old streets: grey, worn tarmac under a film of dust. */
const OLD_TARMAC: Rgb = [198, 194, 188]
/** Tint of the cement and dust between a footpath and the shops of a newer road. */
const VERGE: Rgb = [214, 198, 168]
/** Kinds of worn tarmac that follow each other along an old lane. */
const LANES = [L.ROAD_OLD, L.ROAD_OLD_B, L.ROAD_OLD_C, L.ROAD_OLD_D] as const
const k0 = 41
/**
 * Parking spots that street photos show, as x, z, heading, and size: 0 two-wheeler, 1 car, 2 auto.
 * Autos wait by the fence at Jagdish Chowk, and motorbikes line the hotel wall across the square.
 */
const STANDS: readonly (readonly [number, number, number, number])[] = [
  [49, -373.1, 0, 2],
  [51.7, -373.1, 0, 2],
  [54.4, -373.1, 0, 2],
  [57.1, -373.1, 0, 2],
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => [72.4, -364.2 - i * 0.9, -Math.PI / 2, 0] as const),
  // Scooters crowd the foot of the temple wall and the low shops across the square.
  ...[0, 1, 2, 3].map(i => [52.6 + i * 0.9, -369.4, 0, 0] as const),
  ...[0, 1, 2].map(i => [46.4 + i * 0.9, -352.6, Math.PI, 0] as const),
  ...[0, 1, 2, 3].map(i => [65.9, -352.4 + i * 0.9, -Math.PI / 2, 0] as const)
]

const MID_SHOPS = [L.SH_KIRANA, L.SH_SHUT_A, L.SH_SHOWROOM, L.SH_CLOTH, L.SH_SHUT_B, L.SH_BAGS]

/** Keeps the part of a [x, z, u, v] polygon where nx*x + nz*z >= d. */
function clip(p: readonly number[][], nx: number, nz: number, d: number) {
  const out: number[][] = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i]
    const b = p[(i + 1) % p.length]
    const da = nx * a[0] + nz * a[1] - d
    const db = nx * b[0] + nz * b[1] - d
    if (da >= 0) out.push(a)
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db)
      out.push([
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
        a[3] + (b[3] - a[3]) * t
      ])
    }
  }
  return out
}
