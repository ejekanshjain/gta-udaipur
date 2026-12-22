import { COVER, ROAD, type World } from './data'

/** Spacing of the detailed ground mesh, in metres. */
export const STEP = 8
/** Samples along one side of a tile. */
export const SIDE = 256 / STEP + 1

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * The walkable ground. Meshes, physics, traffic, and people all read heights from here, so they always agree.
 * It cuts lake beds, banks, and flat road shelves into the raw elevation.
 */
export class Ground {
  private readonly cache = new Map<number, Float32Array>()

  constructor(private readonly w: World) {}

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
    if (w.coverAt(x, z) === COVER.river) h -= 2.6
    return h
  }

  /** Height of the road surface at a point on an edge. Bridges run straight between their ends. */
  roadY(edge: number, x: number, z: number, s: number) {
    const { w } = this
    if (!w.deck[edge]) return this.at(x, z)
    const a = w.edgeA[edge]
    const b = w.edgeB[edge]
    const ya = this.nodeY(a)
    const yb = this.nodeY(b)
    const t = s / Math.max(1, w.edgeLen[edge])
    return (
      ya +
      (yb - ya) * t +
      Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) * Math.min(1.2, w.edgeLen[edge] * 0.008)
    )
  }

  /** Bridge abutments and junction decks sit at least 1.6 m above a lake. */
  nodeY(n: number) {
    const x = this.w.nodes[n * 2]
    const z = this.w.nodes[n * 2 + 1]
    const d = this.w.shoreAt(x, z)
    let y = this.w.rawHeight(x, z)
    const l = this.w.waterLevel(x, z)
    if (d < 70 && l > -1e6) y = Math.max(d < 6 ? l + 1.6 : this.base(x, z), l + 1.2)
    return y
  }

  /** Final height at one grid vertex, with nearby roads levelled across their width. */
  private vertex(x: number, z: number) {
    const { w } = this
    const h = this.base(x, z)
    const segs = w.segmentsNear(x, z)
    const inland = w.shoreAt(x, z) > 40
    let sum = 0
    let wt = 0
    let most = 0
    let cap = Number.POSITIVE_INFINITY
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
      const qx = ax + dx * t
      const qz = az + dz * t
      const d = Math.hypot(x - qx, z - qz)
      const hw = w.edgeWidth[e] / 2
      if (d > hw + 10) continue
      const road = this.base(qx, qz)
      // On steep hillsides the shelf reaches a whole grid cell further, or the slope would poke through the road.
      const steep = inland ? smooth(0.1, 0.3, Math.abs(h - road) / Math.max(1, d)) * 7 : 0
      const k = 1 - smooth(hw + 1.5 + steep, hw + 8 + steep * 0.3, d)
      if (k <= 0) continue
      if (w.deck[e]) {
        if (d < hw + 6)
          cap = Math.min(cap, Math.max(this.nodeY(w.edgeA[e]), this.nodeY(w.edgeB[e])) - 0.5)
        continue
      }
      const g = (k * k) / (d + 1)
      sum += road * g
      wt += g
      if (k > most) most = k
    }
    const out = wt > 0 ? h + (sum / wt - h) * most : h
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
