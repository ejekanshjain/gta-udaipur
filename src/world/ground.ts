import { COVER, PONDS, type Point, ROAD, type World } from './data'
import { inside } from './occupancy'

/** Spacing of the detailed ground mesh, in metres. */
export const STEP = 8
/** Samples along one side of a tile. */
export const SIDE = 256 / STEP + 1

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const AT = { x: 0, z: 0, dx: 0, dz: 0 }
const NONE: readonly number[] = []

/** Low lakeside platforms: their outline and how far the paving stands above the water. */
const QUAYS: readonly { pts: readonly Point[]; up: number }[] = [
  // Gangaur Ghat with its gate and passage.
  {
    pts: [
      [-120, -424],
      [-129, -352],
      [-143, -352],
      [-170, -432],
      [-150, -440]
    ],
    up: 1.2
  },
  // Lal Ghat.
  {
    pts: [
      [-120, -280],
      [-120, -255],
      [-134, -255],
      [-134, -280]
    ],
    up: 1.1
  },
  // Hanuman Ghat.
  {
    pts: [
      [-318, -508],
      [-318, -477],
      [-333, -477],
      [-333, -508]
    ],
    up: 1.1
  },
  // Ambrai Ghat.
  {
    pts: [
      [-364, -193],
      [-364, -143],
      [-413, -143],
      [-413, -193]
    ],
    up: 1.4
  }
]

/** The lake in front of Gangaur Ghat, dredged so that no mud shows above its steps. */
const DREDGED: readonly Point[] = [
  [-151, -352],
  [-153, -366],
  [-163, -398],
  [-173, -434],
  [-196, -446],
  [-196, -350]
]

/** How deep a stream lies below its banks, in metres. */
const STREAM = 2.6

/** Metres from a point to an outline, 0 inside it. */
function away(x: number, z: number, p: readonly Point[]) {
  if (inside(x, z, p)) return 0
  let best = 1e9
  for (let i = 0; i < p.length; i++) {
    const [ax, az] = p[i]
    const [bx, bz] = p[(i + 1) % p.length]
    const [dx, dz] = [bx - ax, bz - az]
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z))
  }
  return best
}

/**
 * The walkable ground. Meshes, physics, traffic, and people all read heights from here, so they always agree.
 * It cuts lake beds, banks, and flat road shelves into the raw elevation.
 */
export class Ground {
  private readonly cache = new Map<number, Float32Array>()
  private readonly profiles = new Map<number, Float32Array>()
  /** Nodes where a road runs onto a bridge, by 64 m cell. */
  private readonly bridgeheads = new Map<number, number[]>()

  constructor(private readonly w: World) {
    for (let n = 0; n < w.nodeCount; n++) {
      const near = w.edgesAt(n)
      if (!near.some(e => w.deck[e] && w.edgeClass[e] !== ROAD.foot)) continue
      if (!near.some(e => !w.deck[e] && w.edgeClass[e] < ROAD.foot)) continue
      const key = Math.floor(w.nodes[n * 2] / 64) * 4096 + Math.floor(w.nodes[n * 2 + 1] / 64)
      const cell = this.bridgeheads.get(key)
      if (cell) cell.push(n)
      else this.bridgeheads.set(key, [n])
    }
  }

  /** Land height with shores applied, but before roads are levelled. */
  base(x: number, z: number) {
    const { w } = this
    let h = w.rawHeight(x, z)
    const d = w.shoreAt(x, z)
    if (d < 70) {
      const l = w.waterLevel(x, z)
      if (l > -1e6) {
        if (d < 0) return l - Math.min(5, 0.5 - d * 0.22)
        const bank = l + (d < 4 ? -0.5 + (d / 4) * 1.7 : 1.2 + (d - 4) * 0.02)
        h = bank + (Math.max(h, l + 1) - bank) * smooth(4, 70, d)
      }
    }
    if (w.coverAt(x, z) === COVER.river) h -= STREAM
    return h
  }

  /** The same as base, with streams filled up to their banks. Roads and bridges start from here. */
  private bank(x: number, z: number) {
    return this.base(x, z) + (this.w.coverAt(x, z) === COVER.river ? STREAM : 0)
  }

  /** Height of the paving where a point lies on a ghat, or null elsewhere. */
  quay(x: number, z: number) {
    for (const { pts, up } of QUAYS) if (inside(x, z, pts)) return this.w.waterLevel(x, z) + up
    return null
  }

  /** Whether a ghat already paves a footpath from end to end, so that no bridge carries it. */
  paves(e: number) {
    const { nodes, edgeA, edgeB } = this.w
    const on = (n: number) => this.quay(nodes[n * 2], nodes[n * 2 + 1]) !== null
    return on(edgeA[e]) && on(edgeB[e])
  }

  /** Height of the road surface at a point on an edge. Bridges run straight between their ends. */
  roadY(edge: number, x: number, z: number, s: number) {
    const { w } = this
    if (!w.deck[edge]) return this.at(x, z)
    const paved = this.quay(x, z)
    if (paved !== null) return paved
    const a = w.edgeA[edge]
    const b = w.edgeB[edge]
    const ya = this.nodeY(a)
    const yb = this.nodeY(b)
    const t = s / Math.max(1, w.edgeLen[edge])
    if (w.deck[edge] === 2) return ya + (yb - ya) * t + this.rise(edge, s)
    return (
      ya +
      (yb - ya) * t +
      Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) * Math.min(2.4, w.edgeLen[edge] * 0.03)
    )
  }

  /** How far a flyover stands above the line between its ends: a ramp of at most 7 in 100, then a level span. */
  rise(edge: number, s: number) {
    const len = this.w.edgeLen[edge]
    const ramp = Math.min(len * 0.4, 105)
    const top = Math.min(6.4, ramp * 0.06)
    return top * smooth(0, ramp, s) * smooth(0, ramp, len - s)
  }

  /** Bridge ends sit as high above a lake as the embankment that meets them, so no step or grass shows at the joint. */
  nodeY(n: number) {
    const x = this.w.nodes[n * 2]
    const z = this.w.nodes[n * 2 + 1]
    const d = this.w.shoreAt(x, z)
    let y = this.w.rawHeight(x, z)
    const l = this.w.waterLevel(x, z)
    if (d < 70 && l > -1e6) y = Math.max(this.bank(x, z), l + (d < 20 ? 1.9 : 1.2))
    return y
  }

  /** How much approach roads rise or fall near a bridge so that they meet its deck. */
  private lift(x: number, z: number) {
    let sum = 0
    let wt = 0
    let most = 0
    const cx = Math.floor(x / 64)
    const cz = Math.floor(z / 64)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const n of this.bridgeheads.get((cx + i) * 4096 + cz + j) ?? NONE) {
          const nx = this.w.nodes[n * 2]
          const nz = this.w.nodes[n * 2 + 1]
          const d = Math.hypot(x - nx, z - nz)
          const k = 1 - smooth(9, 42, d)
          if (k <= 0) continue
          const g = k / (d * d + 0.01)
          sum += (this.nodeY(n) - this.bank(nx, nz)) * g
          wt += g
          most = Math.max(most, k)
        }
    return wt ? (sum / wt) * most : 0
  }

  /**
   * Heights along a road every few metres: the land under it, evened out so that wheels don't feel each bump.
   * Its ends stay on the shared junction height.
   */
  private profile(e: number) {
    let h = this.profiles.get(e)
    if (h) return h
    const { w } = this
    const len = w.edgeLen[e]
    const n = Math.max(1, Math.round(len / 5))
    h = new Float32Array(n + 1)
    for (let i = 0; i <= n; i++) {
      w.along(e, (len * i) / n, AT)
      // Where there is no bridge, a stream runs through a pipe under the road.
      h[i] = this.bank(AT.x, AT.z) + this.lift(AT.x, AT.z)
      // Lakeside roads run on an embankment well clear of the water.
      const l = w.shoreAt(AT.x, AT.z) < 20 ? w.waterLevel(AT.x, AT.z) : -1e9
      if (l > -1e6 && w.edgeClass[e] < ROAD.foot && this.quay(AT.x, AT.z) === null)
        h[i] = Math.max(h[i], l + 1.9)
    }
    for (let pass = 0; pass < 10; pass++)
      for (let i = 1; i < n; i++) h[i] = (h[i - 1] + h[i] * 2 + h[i + 1]) / 4
    this.profiles.set(e, h)
    return h
  }

  /** Final height at one grid vertex, with nearby roads levelled across their width. */
  private vertex(x: number, z: number) {
    const { w } = this
    const h = this.base(x, z)
    const segs = w.segmentsNear(x, z)
    // Hillsides need a wider bench, or the slope shows through between grid points.
    const grade =
      Math.hypot(
        w.rawHeight(x + 8, z) - w.rawHeight(x - 8, z),
        w.rawHeight(x, z + 8) - w.rawHeight(x, z - 8)
      ) / 16
    const steep = smooth(0.1, 0.28, grade)
    let sum = 0
    let wt = 0
    let most = 0
    let cap = Number.POSITIVE_INFINITY
    let span = Number.POSITIVE_INFINITY
    let deckD = 1e9
    let deckY = 0
    let roadD = 1e9
    for (let i = 0; i < segs.length; i += 2) {
      const e = segs[i]
      if (w.edgeClass[e] === ROAD.foot) continue
      const p = segs[i + 1] * 2
      const ax = w.pts[p]
      const az = w.pts[p + 1]
      const dx = w.pts[p + 2] - ax
      const dz = w.pts[p + 3] - az
      const t = Math.max(
        0,
        Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))
      )
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t)
      const hw = w.edgeWidth[e] / 2
      const inner = hw + 1.5 + steep * 5
      const k = 1 - smooth(inner, inner + 6.5 + steep * 3, d)
      if (k <= 0) continue
      const s = w.lengthTo(e, segs[i + 1]) + t * Math.hypot(dx, dz)
      if (w.deck[e] === 2 && this.rise(e, s) > 0.9) {
        // Land keeps clear of the underside of a raised span.
        if (d < hw + 5) span = Math.min(span, this.roadY(e, x, z, s) - 1.4)
        continue
      }
      if (w.deck[e]) {
        if (d < hw + 6) {
          cap = Math.min(cap, Math.max(this.nodeY(w.edgeA[e]), this.nodeY(w.edgeB[e])) - 0.5)
          if (d < deckD) {
            deckD = d
            deckY = this.roadY(e, x, z, s)
          }
        }
        continue
      }
      roadD = Math.min(roadD, d)
      const q = this.profile(e)
      const f = (s / Math.max(0.01, w.edgeLen[e])) * (q.length - 1)
      const j = Math.max(0, Math.min(q.length - 2, Math.floor(f)))
      const y = q[j] + (q[j + 1] - q[j]) * Math.max(0, Math.min(1, f - j))
      const g = (k * k) / (d + 0.7) ** 2.5
      sum += y * g
      wt += g
      if (k > most) most = k
    }
    let out = wt > 0 ? h + (sum / wt - h) * most : h
    out = Math.min(out, span)
    // Ghats are cut into the bank: their paving lies just above the lake and the land climbs away behind.
    for (const { pts, up } of QUAYS) {
      if (Math.abs(x - pts[0][0]) > 140 || Math.abs(z - pts[0][1]) > 140) continue
      const l = w.waterLevel(x, z)
      if (l > -1e6) out = Math.min(out, l + up - 0.2 + away(x, z, pts) * 0.17)
    }
    if (x < -150 && x > -197 && inside(x, z, DREDGED)) out = Math.min(out, w.waterLevel(x, z) - 1.4)
    for (const [px, pz, r] of PONDS)
      if (Math.hypot(x - px, z - pz) < r + 4) out = Math.min(out, w.waterLevel(px, pz) - 1.3)
    // The first grid points under a deck form its abutment, level with the road that arrives there.
    if (deckD < 1e9 && roadD < 11) return deckD <= roadD ? deckY - 0.06 : out
    return cap < out && w.shoreAt(x, z) < 6 ? cap : out
  }

  /** The 33 x 33 height grid of a tile, cached. */
  tile(tx: number, tz: number) {
    const key = tz * 4096 + tx
    let g = this.cache.get(key)
    if (g) return g
    g = new Float32Array(SIDE * SIDE)
    const ox = this.w.h.x0 + tx * 256
    const oz = this.w.h.z0 + tz * 256
    for (let j = 0; j < SIDE; j++)
      for (let i = 0; i < SIDE; i++) g[j * SIDE + i] = this.vertex(ox + i * STEP, oz + j * STEP)
    if (this.cache.size > 260) {
      const first = this.cache.keys().next().value
      if (first !== undefined) this.cache.delete(first)
    }
    this.cache.set(key, g)
    return g
  }

  /** Ground height, matching the triangles of the detailed mesh exactly. */
  at(x: number, z: number) {
    const fx = (x - this.w.h.x0) / 256
    const fz = (z - this.w.h.z0) / 256
    const tx = Math.max(0, Math.min(this.w.h.nx - 1, Math.floor(fx)))
    const tz = Math.max(0, Math.min(this.w.h.nz - 1, Math.floor(fz)))
    return sample(this.tile(tx, tz), SIDE, (fx - tx) * (SIDE - 1), (fz - tz) * (SIDE - 1))
  }
}

/** Reads a square height grid at fractional cell coordinates, split along each cell's (0,0)-(1,1) diagonal. */
export function sample(g: Float32Array, side: number, fx: number, fz: number) {
  const ix = Math.max(0, Math.min(side - 2, Math.floor(fx)))
  const iz = Math.max(0, Math.min(side - 2, Math.floor(fz)))
  const u = fx - ix
  const v = fz - iz
  const i = iz * side + ix
  const a = g[i]
  const d = g[i + side + 1]
  if (u > v) {
    const b = g[i + 1]
    return a + (b - a) * u + (d - b) * v
  }
  const c = g[i + side]
  return a + (d - c) * u + (c - a) * v
}
