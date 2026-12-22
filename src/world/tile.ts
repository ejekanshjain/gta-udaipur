import { addBuilding, baseHeight, buildingHeight, facadeLayer, flag, wallColor } from './buildings'
import { BUILDING, type Building, COVER, type Point, ROAD, type World } from './data'
import { Ground, SIDE, STEP, sample } from './ground'
import { L } from './layers'
import { hex, MeshBuilder, type MeshData, type Rgb, shade, triangulate, WHITE } from './mesh'
import { hash, noise, pick, random } from './rand'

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
/** Values per kerbside space in TileData.parking: x, y, z, heading, size (0 two-wheeler, 1 car, 2 auto). */
export const PARK_STRIDE = 5

export interface Collision {
  pos: Float32Array
  index: Uint32Array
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
export class Solid {
  readonly pos: number[] = []
  readonly index: number[] = []

  quad(a: number[], b: number[], c: number[], d: number[]) {
    const i = this.pos.length / 3
    this.pos.push(...a, ...b, ...c, ...d)
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  prism(p: readonly Point[], y0: number, y1: number) {
    for (let i = 0; i < p.length; i++) {
      const a = p[i]
      const b = p[(i + 1) % p.length]
      this.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]])
    }
    const s = this.pos.length / 3
    for (const [x, z] of p) this.pos.push(x, y1, z)
    for (const [a, b, c] of triangulate(p)) this.index.push(s + a, s + c, s + b)
  }

  box(x: number, y: number, z: number, hx: number, h: number, hz: number, dx: number, dz: number) {
    this.prism(
      [
        [x - dx * hx + dz * hz, z - dz * hx - dx * hz],
        [x + dx * hx + dz * hz, z + dz * hx - dx * hz],
        [x + dx * hx - dz * hz, z + dz * hx + dx * hz],
        [x - dx * hx - dz * hz, z - dz * hx + dx * hz]
      ],
      y,
      y + h
    )
  }

  build(): Collision {
    return { pos: new Float32Array(this.pos), index: new Uint32Array(this.index) }
  }
}

const inside = (x: number, z: number, p: readonly Point[]) => {
  let c = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[i]
    const [bx, bz] = p[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c
  }
  return c
}

const BCELL = 16

/** Ground look per land cover: weights for dirt, green, rock, paving, and a tint. */
const LOOK: Record<number, { w: [number, number, number, number]; c: Rgb }> = {
  [COVER.earth]: { w: [165, 90, 0, 0], c: hex('#e6e0c4') },
  [COVER.urban]: { w: [150, 0, 0, 105], c: hex('#d9cfbb') },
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

/** Turns map data into render and physics geometry. Lives in the mesh worker. */
export class Tiler {
  readonly ground: Ground
  private readonly lists = new Map<number, Building[]>()
  private readonly grid = new Map<number, Building[]>()

  constructor(readonly w: World) {
    this.ground = new Ground(w)
  }

  private list(tx: number, tz: number) {
    const key = tz * 4096 + tx
    let l = this.lists.get(key)
    if (l) return l
    l = this.w.buildings(tx, tz)
    this.lists.set(key, l)
    for (const b of l) {
      let x0 = 1e9
      let x1 = -1e9
      let z0 = 1e9
      let z1 = -1e9
      for (const [x, z] of b.pts) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        z0 = Math.min(z0, z)
        z1 = Math.max(z1, z)
      }
      for (let cx = Math.floor(x0 / BCELL); cx <= Math.floor(x1 / BCELL); cx++)
        for (let cz = Math.floor(z0 / BCELL); cz <= Math.floor(z1 / BCELL); cz++) {
          const k = (cx + 4096) * 16384 + cz + 4096
          const a = this.grid.get(k)
          if (a) a.push(b)
          else this.grid.set(k, [b])
        }
    }
    return l
  }

  /** Loads a tile and its neighbours so edge lookups see every building. */
  private warm(tx: number, tz: number) {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) this.list(tx + i, tz + j)
  }

  private buildingAt(x: number, z: number, skip?: Building) {
    const a = this.grid.get((Math.floor(x / BCELL) + 4096) * 16384 + Math.floor(z / BCELL) + 4096)
    if (a) for (const b of a) if (b !== skip && inside(x, z, b.pts)) return b
    return null
  }

  private roadGap(x: number, z: number) {
    const s = this.w.segmentsNear(x, z)
    let best = 1e9
    for (let i = 0; i < s.length; i += 2) {
      const p = s[i + 1] * 2
      const ax = this.w.pts[p]
      const az = this.w.pts[p + 1]
      const dx = this.w.pts[p + 2] - ax
      const dz = this.w.pts[p + 3] - az
      const t = Math.max(
        0,
        Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))
      )
      best = Math.min(
        best,
        Math.hypot(x - ax - dx * t, z - az - dz * t) - this.w.edgeWidth[s[i]] / 2
      )
    }
    return best
  }

  /** Full detail for tiles near the player. */
  near(tx: number, tz: number): TileData {
    this.warm(tx, tz)
    const ox = this.w.h.x0 + tx * 256
    const oz = this.w.h.z0 + tz * 256
    const m = new MeshBuilder(ox, oz)
    const solid = new Solid()
    const grid = this.ground.tile(tx, tz)
    const g = (x: number, z: number) => this.ground.at(x, z)
    this.roads(m, ox, oz, 256, grid, SIDE, 1, solid)
    for (const b of this.list(tx, tz)) {
      addBuilding({ m, ground: g, covered: (x, z, s) => !!this.buildingAt(x, z, s) }, b)
      let low = 1e9
      for (const [x, z] of b.pts) low = Math.min(low, g(x, z))
      solid.prism(b.pts, low - 1, baseHeight(b, g) + buildingHeight(b))
    }
    const lamps: number[] = []
    const parking: number[] = []
    const stalls: number[] = []
    this.furniture(m, solid, ox, oz, lamps, parking, stalls)
    const trees = this.trees(tx, tz)
    for (let i = 0; i < trees.length; i += TREE_STRIDE) {
      const k = trees[i]
      if (k === TREE.bush || k === TREE.flower || k === TREE.dry) continue
      const s = trees[i + 4]
      solid.box(trees[i + 1], trees[i + 2] - 0.5, trees[i + 3], 0.22 * s, 4, 0.22 * s, 1, 0)
    }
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
      city: m.build(),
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
    for (const b of this.list(tx, tz)) this.simple(m, b, g)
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

  /** One 1024 m block of distant land with only its larger buildings. */
  far(bx: number, bz: number): TileData {
    const ox = this.w.h.x0 + bx * 1024
    const oz = this.w.h.z0 + bz * 1024
    const m = new MeshBuilder(ox, oz)
    const step = 64
    const side = 1024 / step + 1
    const grid = new Float32Array(side * side)
    for (let j = 0; j < side; j++)
      for (let i = 0; i < side; i++)
        grid[j * side + i] = this.ground.base(ox + i * step, oz + j * step)
    this.roads(m, ox, oz, 1024, grid, side, -1, null)
    const g = (x: number, z: number) => sample(grid, side, (x - ox) / step, (z - oz) / step)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++)
        for (const b of this.w.buildings(bx * 4 + i, bz * 4 + j)) {
          let a = 0
          for (let k = 0; k < b.pts.length; k++) {
            const p = b.pts[k]
            const q = b.pts[(k + 1) % b.pts.length]
            a += p[0] * q[1] - q[0] * p[1]
          }
          if (a / 2 > 130 || hash(b.seed, k0) < 0.3) this.simple(m, b, g)
        }
    return {
      tx: bx,
      tz: bz,
      city: m.build(),
      terrain: this.terrain(ox, oz, 1024, step, (x, z) => this.ground.base(x, z)).build(),
      river: null,
      trees: NONE,
      lamps: NONE,
      parking: NONE,
      stalls: NONE,
      solid: null
    }
  }

  private simple(m: MeshBuilder, b: Building, g: (x: number, z: number) => number) {
    m.seed = b.seed & 255
    const p = b.pts
    let low = 1e9
    for (const [x, z] of p) low = Math.min(low, g(x, z))
    const y = low + 0.1
    const h = buildingHeight(b)
    const c = wallColor(b)
    const layer = facadeLayer(b)
    const floors = Math.max(1, Math.round(h / 3.15))
    for (let i = 0; i < p.length; i++) {
      const a = p[i]
      const d = p[(i + 1) % p.length]
      const l = Math.hypot(d[0] - a[0], d[1] - a[1])
      if (l < 0.6) continue
      const plain = i !== b.front && b.type < BUILDING.apartment && (i + b.seed) % 3 === 0
      m.wall(
        a[0],
        a[1],
        d[0],
        d[1],
        y - 1.5,
        y + h + 0.6,
        0,
        Math.max(1, Math.round(l / 3)),
        -0.45,
        floors + 0.18,
        plain ? L.PLASTER : layer,
        c
      )
    }
    m.cap(
      p,
      y + h + 0.05,
      b.type === BUILDING.industrial ? L.TIN : L.CONCRETE,
      b.type === BUILDING.industrial ? c : [214, 208, 197]
    )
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
        const v = 0.86 + noise(x / 37, z / 37, 5) * 0.16 + noise(x / 9, z / 9, 6) * 0.08
        // Steep ground sheds soil and shows rock.
        const steep = Math.max(0, Math.min(1, (1 - (2 * e) / l) * 7 - 0.35))
        const rock = steep * (255 - look[2]) * 0.75
        look[2] += rock
        look[0] *= 1 - steep * 0.75
        look[1] *= 1 - steep * 0.75
        m.ground(x, y, z, nx / l, (2 * e) / l, nz / l, [r * v, gr * v, b * v], look)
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
              c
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
    const lift = detail > 0 ? 0.045 : detail === 0 ? 0.35 : 2.2
    for (const e of w.edgesIn(ox, oz, ox + size - 1, oz + size - 1)) {
      const cls = w.edgeClass[e]
      if (detail === 0 && (cls === ROAD.foot || cls === ROAD.service)) continue
      if (detail < 0 && cls > ROAD.tertiary) continue
      const hw = w.edgeWidth[e] / 2 + (detail < 0 ? 1 : 0)
      const one = !!(w.edgeFlags[e] & 1)
      const old = cls >= ROAD.street
      const layer =
        cls === ROAD.track
          ? L.DIRT
          : cls === ROAD.rail
            ? L.GRAVEL
            : cls === ROAD.foot
              ? L.PAVER
              : old
                ? L.ROAD_OLD
                : one
                  ? L.ROAD_ONE
                  : L.ROAD_TWO
      const col: Rgb =
        cls === ROAD.foot
          ? [225, 214, 194]
          : cls === ROAD.track
            ? [235, 225, 205]
            : cls === ROAD.rail
              ? [190, 180, 170]
              : WHITE
      const vlen = old ? w.edgeWidth[e] : 9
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
                [ax + A[0] * from, az + A[1] * from, u0, s / vl],
                [bx + B[0] * from, bz + B[1] * from, u0, (s + l) / vl],
                [bx + B[0] * to, bz + B[1] * to, u1, (s + l) / vl],
                [ax + A[0] * to, az + A[1] * to, u1, s / vl]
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
          strip(
            -hw,
            hw,
            lift + (detail > 0 ? (8 - cls) * 0.003 : (8 - cls) * 0.02),
            layer,
            col,
            0,
            1,
            vlen
          )
          if (urban && l > 1.5) {
            const cv = w.coverAt((ax + bx) / 2, (az + bz) / 2)
            if (cv === COVER.urban || cv === COVER.suburb || cv === COVER.paved) {
              if (!one) strip(hw, hw + 1.7, 0.03, L.PAVER, [214, 200, 178], 0, 1, 1.7)
              strip(-hw - 1.7, -hw, 0.03, L.PAVER, [214, 200, 178], 0, 1, 1.7)
            } else {
              strip(hw, hw + 1.6, 0.025, L.DIRT, [225, 212, 190], 0, 0.6, 3)
              strip(-hw - 1.6, -hw, 0.025, L.DIRT, [225, 212, 190], 0, 0.6, 3)
            }
          }
          if (cls === ROAD.rail && detail > 0) this.rails(m, ax, az, bx, bz, l)
        }
        s += l
      }
    }
    if (detail < 0) return
    // Plain discs cover the overlap where roads meet.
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
        const disc: number[][] = []
        for (let i = 0; i < 10; i++) {
          const a = (-i / 10) * Math.PI * 2
          disc.push([
            x + Math.cos(a) * r * 1.04,
            z + Math.sin(a) * r * 1.04,
            (Math.cos(a) * r) / 5,
            (Math.sin(a) * r) / 5
          ])
        }
        this.drape(
          m,
          disc,
          ox,
          oz,
          size,
          grid,
          side,
          lift + (detail > 0 ? 0.03 : 0.2),
          best >= ROAD.street ? L.ROAD_OLD : L.ASPHALT,
          WHITE
        )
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
      const y0 = this.ground.roadY(e, 0, 0, s + l * t0)
      const y1 = this.ground.roadY(e, 0, 0, s + l * t1)
      const v0 = (s + l * t0) / vlen
      const v1 = (s + l * t1) / vlen
      const w = hw + (detail < 0 ? 0 : 0.35)
      m.quad(
        [
          at(t0, -hw, y0 + 0.05),
          at(t0, hw, y0 + 0.05),
          at(t1, hw, y1 + 0.05),
          at(t1, -hw, y1 + 0.05)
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
      for (const o of [-1, 1]) {
        // Parapet and arched stone side of the causeway.
        const a = at(t0, o * w, y0 - 3)
        const b = at(t1, o * w, y1 - 3)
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
        if (wl > -1e6 && this.w.shoreAt(x, z) < 0 && i % 2 === 0)
          m.box(
            x,
            wl - 6,
            z,
            hw * 0.9,
            Math.min(y0, y1) - 0.3 - wl + 6,
            0.7,
            -dz,
            dx,
            L.ASHLAR,
            stone
          )
      }
    }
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
    const o = { x: 0, z: 0, dx: 0, dz: 0 }
    const steel: Rgb = [128, 132, 136]
    for (const e of w.edgesIn(ox, oz, ox + 255, oz + 255)) {
      const cls = w.edgeClass[e]
      if (cls > ROAD.service || w.deck[e]) continue
      const len = w.edgeLen[e]
      const hw = w.edgeWidth[e] / 2
      const main = cls <= ROAD.tertiary
      const gap = main ? 28 : 34
      const side = hash(e, 1) < 0.5 || w.edgeFlags[e] & 1 ? -1 : 1
      const out = hw + (main ? 1.35 : 0.35)
      let prev: [number, number, number] | null = null
      const count = Math.floor(len / gap)
      for (let k = 0; k <= count; k++) {
        const s = gap * (k + 0.5)
        if (s > len - 3) break
        w.along(e, s, o)
        const x = o.x - o.dz * out * side
        const z = o.z + o.dx * out * side
        if (this.buildingAt(x, z) || this.roadGap(x, z) < 0.05) {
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
    for (let s = 5 + r() * 6; s < len - 5; s += main ? 7 : 9) {
      const roll = r()
      const side = r() < 0.5 || w.edgeFlags[e] & 1 ? -1 : 1
      const spin = r()
      w.along(e, s, o)
      const cover = w.coverAt(o.x, o.z)
      const busy = cover === COVER.urban || cover === COVER.suburb
      if (!busy) continue
      const px = (d: number): Point => [o.x - o.dz * d * side, o.z + o.dx * d * side]
      if (roll < 0.34) {
        const small = roll < 0.22
        const d = small ? hw + (main ? 0.5 : -0.35) : hw + (main ? 0.4 : -0.6)
        if (!small && !main && w.edgeWidth[e] < 5) continue
        const [x, z] = px(d)
        if (!within(x, z)) continue
        const [qx, qz] = px(d + 0.8)
        if (this.buildingAt(x, z) || (!small && this.buildingAt(qx, qz))) continue
        const heading = Math.atan2(o.dx * -side, o.dz * -side)
        parking.push(
          x,
          ground.at(x, z),
          z,
          small ? heading + 1.2 : heading,
          small ? 0 : spin < 0.3 ? 2 : 1
        )
      } else if (roll < 0.42 && cls <= ROAD.street) {
        const [x, z] = px(hw + (main ? 0.7 : -0.1))
        if (!within(x, z) || this.buildingAt(x, z)) continue
        const y = ground.at(x, z)
        cart(m, x, y, z, o.dx, o.dz, side, r)
        solid.box(x, y, z, 0.95, 1, 0.55, o.dx, o.dz)
        const [vx, vz] = px(hw + (main ? 1.75 : 0.75))
        if (!this.buildingAt(vx, vz))
          stalls.push(vx, ground.at(vx, vz), vz, Math.atan2(o.dz * side, -o.dx * side))
      } else if (roll < 0.47 && main) {
        const [x, z] = px(hw + 1.3)
        if (!within(x, z) || this.buildingAt(x, z)) continue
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
        if (!within(x, z) || this.buildingAt(x, z)) continue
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
    this.list(tx, tz)
    const { w, ground } = this
    const ox = w.h.x0 + tx * 256
    const oz = w.h.z0 + tz * 256
    const r = random(tx * 7349 + tz * 91193)
    const out: number[] = []
    const put = (k: number, x: number, z: number, s: number) => {
      if (
        w.shoreAt(x, z) < 2.5 ||
        this.roadGap(x, z) < (k === TREE.bush || k === TREE.dry ? 0.8 : 1.5)
      )
        return
      if (this.buildingAt(x, z) || this.buildingAt(x + 1.5, z) || this.buildingAt(x, z + 1.5))
        return
      out.push(k, x, ground.at(x, z) - 0.15, z, s, r() * Math.PI * 2)
    }
    const cells = 13
    const size = 256 / cells
    for (let i = 0; i < cells; i++)
      for (let j = 0; j < cells; j++) {
        const x = ox + (i + r()) * size
        const z = oz + (j + r()) * size
        const cv = w.coverAt(x, z)
        const a = r()
        const s = 0.75 + r() * 0.6
        const clump = noise(x / 70, z / 70, 9)
        switch (cv) {
          case COVER.forest:
            if (a < 0.4) put(TREE.acacia, x, z, s * 1.05)
            else if (a < 0.72) put(TREE.neem, x, z, s * 0.85)
            else put(a < 0.86 ? TREE.bush : TREE.dry, x, z, s * 1.3)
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
        if (d > 3 && d < 14 && a > 0.72) put(a > 0.86 ? TREE.palm : TREE.neem, x, z, s)
      }
    const o = { x: 0, z: 0, dx: 0, dz: 0 }
    for (const e of w.edgesIn(ox, oz, ox + 255, oz + 255)) {
      const cls = w.edgeClass[e]
      if (cls > ROAD.street || w.deck[e]) continue
      const q = random(e * 17 + 3)
      const kind =
        q() < 0.5 ? TREE.neem : q() < 0.4 ? TREE.ashoka : q() < 0.7 ? TREE.fig : TREE.banyan
      const step = cls <= ROAD.tertiary ? 17 : 26
      for (let s = 8 + q() * 9; s < w.edgeLen[e] - 6; s += step) {
        const roll = q()
        const side = q() < 0.5 ? 1 : -1
        w.along(e, s, o)
        const d = w.edgeWidth[e] / 2 + (cls <= ROAD.tertiary ? 2.6 : 1.7)
        const x = o.x - o.dz * d * side
        const z = o.z + o.dx * d * side
        if (roll < 0.55 && x >= ox && x < ox + 256 && z >= oz && z < oz + 256)
          put(kind, x, z, 0.7 + roll * 0.7)
      }
    }
    return new Float32Array(out)
  }
}

const NONE = new Float32Array(0)
const k0 = 41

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

const PRODUCE = ['#d8432f', '#e9a22b', '#6f9a3a', '#f0d24a', '#8a4f9e', '#c96a2e', '#efe3c8'].map(
  hex
)

/** A four-wheeled vendor's cart with produce and a patched umbrella. */
function cart(
  m: MeshBuilder,
  x: number,
  y: number,
  z: number,
  dx: number,
  dz: number,
  side: number,
  r: () => number
) {
  m.box(x, y + 0.78, z, 0.95, 0.07, 0.52, dx, dz, L.WOOD, [205, 160, 110], 1, true, true)
  for (const u of [-0.7, 0.7])
    for (const v of [-0.46, 0.46]) {
      const wx = x + dx * u - dz * v
      const wz = z + dz * u + dx * v
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI
        const c = Math.cos(a) * 0.32
        const s = Math.sin(a) * 0.32
        m.bar(
          [wx - dx * c, y + 0.33 - s, wz - dz * c],
          [wx + dx * c, y + 0.33 + s, wz + dz * c],
          0.013,
          [70, 60, 52]
        )
      }
      m.bar([wx, y + 0.4, wz], [wx, y + 0.78, wz], 0.03, [120, 90, 62])
    }
  const kind = r()
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 2; j++) {
      const u = -0.74 + i * 0.37
      const v = -0.24 + j * 0.48
      const c = kind < 0.6 ? pick(PRODUCE, r()) : shade(pick(PRODUCE, r()), 0.8)
      m.lathe(
        x + dx * u - dz * v,
        y + 0.85,
        z + dz * u + dx * v,
        [
          [0.17, 0],
          [0.13, 0.09],
          [0.001, 0.16]
        ],
        6,
        L.GRAVEL,
        c
      )
    }
  if (r() < 0.75) {
    const c = pick(PRODUCE, r())
    m.bar([x, y + 0.8, z], [x, y + 2.3, z], 0.022, [130, 130, 130])
    m.lathe(
      x - dz * 0.1 * side,
      y + 2.05,
      z + dx * 0.1 * side,
      [
        [1.25, 0],
        [0.75, 0.24],
        [0.001, 0.38]
      ],
      8,
      L.STRIPE,
      c
    )
    m.lathe(
      x - dz * 0.1 * side,
      y + 2.04,
      z + dx * 0.1 * side,
      [
        [0.001, 0.37],
        [0.75, 0.23],
        [1.25, 0]
      ],
      8,
      L.STRIPE,
      shade(c, 0.55)
    )
  } else flag(m, x, y + 1.5, z, 0.3, 0.2, c0)
}

const c0: Rgb = [240, 120, 40]
