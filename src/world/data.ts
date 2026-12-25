/** Loads and indexes the packed world map built by tools/build_map.py. Runs on the main thread and in the mesh worker. */
import type { Look } from './fronts'
import { LOOKS } from './houses'
import { INFILL } from './infill'
import { LAKE_ROW } from './lakerow'
import { plotCorners, unpackPlots } from './plot'
import { PLOTS } from './plots'
import { hash } from './rand'

/** Road classes, widest first. Traffic uses 0 to 5. */
export const ROAD = {
  trunk: 0,
  primary: 1,
  secondary: 2,
  tertiary: 3,
  street: 4,
  service: 5,
  foot: 6,
  track: 7,
  rail: 8
} as const

export const BUILDING = {
  oldHouse: 0,
  oldShop: 1,
  haveli: 2,
  house: 3,
  shop: 4,
  apartment: 5,
  office: 6,
  industrial: 7,
  village: 8,
  institution: 9,
  temple: 10,
  mosque: 11,
  cenotaph: 12,
  /** A half-built house: columns, slabs, and bamboo props. */
  frame: 13
} as const

/** What a building is used for, as mapped. */
export const USE = {
  none: 0,
  hotel: 1,
  school: 2,
  hospital: 3,
  bank: 4,
  food: 5,
  chemist: 6,
  mall: 7,
  office: 8,
  hall: 9
} as const

/** Neighbourhoods that build in their own way. */
export const ZONE = {
  city: 0,
  old: 1,
  lakefront: 2,
  sector: 3,
  villas: 4,
  industry: 5,
  village: 6
} as const

export const COVER = {
  earth: 0,
  urban: 1,
  park: 2,
  farm: 3,
  forest: 4,
  scrub: 5,
  rock: 6,
  water: 7,
  sand: 8,
  airfield: 9,
  suburb: 10,
  paved: 11,
  river: 12
} as const

export type Point = [number, number]

export interface Lake {
  id: number
  name: string
  level: number
  area: number
  rings: Point[][]
  holes: Point[][]
}

export interface Place {
  x: number
  z: number
  name: string
  kind: string
}

interface Header {
  x0: number
  z0: number
  nx: number
  nz: number
  tile: number
  hstep: number
  fstep: number
  hmin: number
  hscale: number
  edges: number
  names: string[]
  places: [number, number, string, string][]
  signals: Point[]
  lakes: Lake[]
  airport: {
    runway: Point[]
    level: number
    aprons: Point[][]
    taxiways: Point[][]
    stands: Point[][]
    pad: Point[]
    buildings: Point[][]
    hangars: Point[][]
    helipads: Point[][]
  }
  landmarks: Record<string, Point[]> & { station: Point[][] }
  /** High-voltage lines, with a pylon at every point. */
  lines: Point[][]
  /** Overhead water tanks. */
  tanks: Point[]
  walls: Point[][]
  piers: Point[][]
  sections: Record<string, [number, number]>
}

export interface Building {
  type: number
  /** Metres from the front step to the roof, measured from space. */
  height: number
  floors: number
  /** A value of USE. */
  use: number
  /** A value of ZONE. */
  zone: number
  /** Index of the wall that faces the road, or 255 when no road is near. */
  front: number
  /** Metres from the front wall to the road edge. */
  setback: number
  seed: number
  /** World-space corners, wound so that outward normals are (dz, -dx). */
  pts: Point[]
  /** The real front of this house, when a street photo was copied. */
  look?: Look
}

const SEG_CELL = 64
/** How far outside a cell its list of segments reaches, in metres. */
const SEG_PAD = 17

/** The whole map: elevation, water, land cover, road graph, and building outlines. */
export class World {
  readonly h: Header
  readonly height: Uint16Array
  /** Satellite ground colour in sRGB, three bytes a sample on the height grid. */
  readonly soil: Uint8Array
  readonly shore: Int8Array
  readonly lakeId: Uint8Array
  readonly cover: Uint8Array
  readonly nodes: Float32Array
  readonly nodeCount: number
  readonly edgeA: Uint32Array
  readonly edgeB: Uint32Array
  readonly edgeClass: Uint8Array
  readonly edgeFlags: Uint8Array
  readonly edgeName: Uint16Array
  readonly edgeWidth: Float32Array
  readonly edgeStart: Uint32Array
  readonly edgeLen: Float32Array
  readonly pts: Float32Array
  /** 1 when the edge crosses water and needs a bridge deck, 2 when it is a flyover above other roads. */
  readonly deck: Uint8Array
  readonly places: Place[]
  readonly hw: number
  readonly hh: number
  readonly fw: number
  readonly fh: number
  private readonly bindex: Uint32Array
  private readonly bview: DataView
  private readonly segHead: Map<number, number[]> = new Map()
  private readonly nodeEdges: number[][]
  private row?: Map<number, Building[]>
  readonly levels: number[]
  /** Set by tools/fill_plots.ts to see the map without the plots that it fills. */
  bare = false

  constructor(buf: ArrayBuffer) {
    const n = new DataView(buf).getUint32(0, true)
    const h: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))
    this.h = h
    const at = (k: string) => 4 + n + h.sections[k][0]
    const len = (k: string) => h.sections[k][1]
    this.height = new Uint16Array(buf, at('height'), len('height') / 2)
    this.soil = new Uint8Array(buf, at('soil'), len('soil'))
    // Copies, because embank() changes them. Every worker reads the same file, and must find it as it was.
    this.shore = new Int8Array(buf, at('shore'), len('shore')).slice()
    this.lakeId = new Uint8Array(buf, at('lake'), len('lake')).slice()
    this.cover = new Uint8Array(buf, at('cover'), len('cover'))
    this.nodes = new Float32Array(buf, at('nodes'), len('nodes') / 4)
    this.nodeCount = this.nodes.length / 2
    this.bindex = new Uint32Array(buf, at('bindex'), len('bindex') / 4)
    this.bview = new DataView(buf, at('buildings'), len('buildings'))
    this.hw = (h.nx * h.tile) / h.hstep + 1
    this.hh = (h.nz * h.tile) / h.hstep + 1
    this.fw = (h.nx * h.tile) / h.fstep + 1
    this.fh = (h.nz * h.tile) / h.fstep + 1
    this.places = h.places.map(([x, z, name, kind]) => ({ x, z, name, kind }))
    this.levels = []
    // The map measures joined lakes one by one. Each here takes the level of the lake it flows into under a road.
    const lake = (x: number, z: number) => h.lakes.find(l => l.id === this.lakeId[this.cell(x, z)])
    const [sagar, pichola] = [lake(-1500, -2300), lake(-500, 400)]
    for (const [arm, main] of [
      [lake(-1980, -2040), sagar],
      [lake(-1800, -1650), sagar],
      [lake(-560, -3632), sagar],
      [lake(-400, -880), pichola]
    ])
      if (arm && main) arm.level = main.level
    for (const l of h.lakes) this.levels[l.id] = l.level

    const m = h.edges
    this.edgeA = new Uint32Array(m)
    this.edgeB = new Uint32Array(m)
    this.edgeClass = new Uint8Array(m)
    this.edgeFlags = new Uint8Array(m)
    this.edgeName = new Uint16Array(m)
    this.edgeWidth = new Float32Array(m)
    this.edgeStart = new Uint32Array(m + 1)
    this.edgeLen = new Float32Array(m)
    this.deck = new Uint8Array(m)
    const v = new DataView(buf, at('edges'), len('edges'))
    const pts: number[] = []
    let o = 0
    for (let i = 0; i < m; i++) {
      this.edgeA[i] = v.getUint32(o, true)
      this.edgeB[i] = v.getUint32(o + 4, true)
      this.edgeClass[i] = v.getUint8(o + 8)
      this.edgeFlags[i] = v.getUint8(o + 9)
      this.edgeName[i] = v.getUint16(o + 10, true)
      this.edgeWidth[i] = v.getUint8(o + 12) / 10
      const k = v.getUint8(o + 13)
      o += 14
      this.edgeStart[i] = pts.length / 2
      for (let j = 0; j < k; j++, o += 8) pts.push(v.getFloat32(o, true), v.getFloat32(o + 4, true))
    }
    this.edgeStart[m] = pts.length / 2
    this.pts = new Float32Array(pts)
    this.stamps = new Uint32Array(pts.length / 2)
    this.nodeEdges = Array.from({ length: this.nodeCount }, () => [])
    for (let i = 0; i < m; i++) {
      this.nodeEdges[this.edgeA[i]].push(i)
      if (this.edgeB[i] !== this.edgeA[i]) this.nodeEdges[this.edgeB[i]].push(i)
      this.indexEdge(i)
    }
    this.embank()
    for (let e = 0; e < m; e++)
      if (!this.deck[e] && this.edgeFlags[e] & 2 && this.edgeClass[e] <= ROAD.secondary)
        if (this.edgeLen[e] > 160 && this.hump(e) < 5) this.deck[e] = 2
  }

  /** How far the land rises above, or falls below, a straight line between the ends of a road, away from water. */
  private hump(e: number) {
    const o = { x: 0, z: 0, dx: 0, dz: 0 }
    const [a, b] = [this.edgeA[e] * 2, this.edgeB[e] * 2]
    const from = this.rawHeight(this.nodes[a], this.nodes[a + 1])
    const rise = this.rawHeight(this.nodes[b], this.nodes[b + 1]) - from
    let most = 0
    for (let s = 0; s <= this.edgeLen[e]; s += 5) {
      this.along(e, s, o)
      if (this.shoreAt(o.x, o.z) < 0.5) continue
      const line = from + (rise * s) / this.edgeLen[e]
      most = Math.max(most, Math.abs(this.rawHeight(o.x, o.z) - line))
    }
    return most
  }

  /**
   * Roads mapped a few metres out in a lake run along its shore, on an embankment, not on a bridge.
   * Their strip becomes land. Roads that cross from one shore to another keep their decks.
   * A long road that meets water for a few metres follows the land instead. A straight deck would run through the hills.
   */
  private embank() {
    const o = { x: 0, z: 0, dx: 0, dz: 0 }
    const strips: number[] = []
    for (let e = 0; e < this.edgeClass.length; e++) {
      if (!this.deck[e] || this.edgeClass[e] > ROAD.foot) continue
      let wet = 0
      let hugs = 0
      let river = false
      let touch = 0
      const mine: number[] = []
      const ford: number[] = []
      for (let s = 0; s <= this.edgeLen[e]; s += 5) {
        this.along(e, s, o)
        const stream = this.coverAt(o.x, o.z) === COVER.river
        if (stream) river = true
        const d = this.shoreAt(o.x, o.z)
        mine.push(o.x, o.z)
        if (stream || d < 0.5) touch += 5
        if (d < 8) ford.push(o.x, o.z)
        if (d >= 0.5) continue
        wet++
        const side = (k: number) => this.shoreAt(o.x - o.dz * k, o.z + o.dx * k)
        if (d > -15 && Math.max(side(20), side(-20), side(10), side(-10)) > 3) hugs++
      }
      if (this.edgeLen[e] > 90 && touch < this.edgeLen[e] * 0.35 && this.hump(e) > 1.5) {
        this.deck[e] = 0
        strips.push(...ford)
        continue
      }
      if (river || hugs < wet * 0.8) continue
      this.deck[e] = 0
      strips.push(...mine)
    }
    const step = this.h.fstep
    for (const [x, z, r] of PONDS) {
      const cx = Math.round((x - this.h.x0) / step)
      const cz = Math.round((z - this.h.z0) / step)
      const lake = this.lakeId[cz * this.fw + cx]
      for (let j = cz - 4; j <= cz + 4; j++)
        for (let q = cx - 4; q <= cx + 4; q++) {
          const d = Math.hypot(this.h.x0 + q * step - x, this.h.z0 + j * step - z)
          if (d >= r + 22) continue
          this.shore[j * this.fw + q] = d - r
          this.lakeId[j * this.fw + q] = lake
        }
    }
    for (let i = 0; i < strips.length; i += 2) {
      const cx = Math.round((strips[i] - this.h.x0) / step)
      const cz = Math.round((strips[i + 1] - this.h.z0) / step)
      const r = Math.ceil(14 / step)
      for (let j = Math.max(0, cz - r); j <= Math.min(this.fh - 1, cz + r); j++)
        for (let q = Math.max(0, cx - r); q <= Math.min(this.fw - 1, cx + r); q++) {
          const d = Math.hypot(
            this.h.x0 + q * step - strips[i],
            this.h.z0 + j * step - strips[i + 1]
          )
          const k = j * this.fw + q
          if (13 - d > this.shore[k]) this.shore[k] = 13 - d
        }
    }
  }

  /** Measures an edge, flags water crossings, and adds its segments to the spatial hash. */
  private indexEdge(i: number) {
    const { pts } = this
    let total = 0
    for (let p = this.edgeStart[i]; p < this.edgeStart[i + 1] - 1; p++) {
      const ax = pts[p * 2]
      const az = pts[p * 2 + 1]
      const bx = pts[p * 2 + 2]
      const bz = pts[p * 2 + 3]
      const l = Math.hypot(bx - ax, bz - az)
      total += l
      if (this.edgeClass[i] <= ROAD.rail) {
        const n = Math.max(1, Math.ceil(l / 8))
        for (let s = 0; s <= n; s++) {
          const x = ax + ((bx - ax) * s) / n
          const z = az + ((bz - az) * s) / n
          if (this.shoreAt(x, z) < 0.5 || this.coverAt(x, z) === COVER.river) this.deck[i] = 1
        }
      }
      const pad = this.edgeWidth[i] / 2 + SEG_PAD
      const x1 = Math.floor((Math.max(ax, bx) + pad) / SEG_CELL)
      const z1 = Math.floor((Math.max(az, bz) + pad) / SEG_CELL)
      for (let cx = Math.floor((Math.min(ax, bx) - pad) / SEG_CELL); cx <= x1; cx++)
        for (let cz = Math.floor((Math.min(az, bz) - pad) / SEG_CELL); cz <= z1; cz++) {
          const key = cx * 4096 + cz
          const a = this.segHead.get(key)
          if (a) a.push(i, p)
          else this.segHead.set(key, [i, p])
        }
    }
    this.edgeLen[i] = total
  }

  edgesAt(node: number) {
    return this.nodeEdges[node]
  }

  /** Flat list of [edge, point index] pairs for segments near a position. */
  segmentsNear(x: number, z: number): readonly number[] {
    return this.segHead.get(Math.floor(x / SEG_CELL) * 4096 + Math.floor(z / SEG_CELL)) ?? EMPTY
  }

  /** Edges with at least one segment near a rectangle. */
  edgesIn(x0: number, z0: number, x1: number, z1: number) {
    const out = new Set<number>()
    for (let cx = Math.floor(x0 / SEG_CELL); cx <= Math.floor(x1 / SEG_CELL); cx++)
      for (let cz = Math.floor(z0 / SEG_CELL); cz <= Math.floor(z1 / SEG_CELL); cz++) {
        const a = this.segHead.get(cx * 4096 + cz)
        if (a) for (let i = 0; i < a.length; i += 2) out.add(a[i])
      }
    return out
  }

  /** Closest point on the road network, or null when nothing is within range. */
  nearestRoad(x: number, z: number, range: number, accept: (edge: number) => boolean) {
    let best = range * range
    let edge = -1
    let point = 0
    let along = 0
    // Many systems ask this every frame, so it creates nothing but the answer. A stamp marks segments already seen.
    const stamp = ++this.asked
    // Every cell also lists the segments up to SEG_PAD metres outside it, so a short search needs only its own cell.
    const r = Math.max(0, Math.ceil((range - SEG_PAD) / SEG_CELL))
    const cx0 = Math.floor(x / SEG_CELL)
    const cz0 = Math.floor(z / SEG_CELL)
    for (let cx = cx0 - r; cx <= cx0 + r; cx++)
      for (let cz = cz0 - r; cz <= cz0 + r; cz++) {
        const a = this.segHead.get(cx * 4096 + cz)
        if (!a) continue
        for (let i = 0; i < a.length; i += 2) {
          if (this.stamps[a[i + 1]] === stamp || !accept(a[i])) continue
          this.stamps[a[i + 1]] = stamp
          const p = a[i + 1] * 2
          const ax = this.pts[p]
          const az = this.pts[p + 1]
          const dx = this.pts[p + 2] - ax
          const dz = this.pts[p + 3] - az
          const l2 = dx * dx + dz * dz || 1e-9
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2))
          const d2 = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2
          if (d2 >= best) continue
          best = d2
          edge = a[i]
          point = a[i + 1]
          along = t
        }
      }
    if (edge < 0) return null
    const ax = this.pts[point * 2]
    const az = this.pts[point * 2 + 1]
    const dx = this.pts[point * 2 + 2] - ax
    const dz = this.pts[point * 2 + 3] - az
    const l = Math.hypot(dx, dz) || 1e-5
    return {
      edge,
      x: ax + dx * along,
      z: az + dz * along,
      s: this.lengthTo(edge, point) + along * l,
      dx: dx / l,
      dz: dz / l,
      d: Math.sqrt(best)
    }
  }
  private asked = 0
  private readonly stamps: Uint32Array

  /** Metres from node A to one of an edge's points. */
  lengthTo(edge: number, point: number) {
    let s = 0
    for (let p = this.edgeStart[edge]; p < point; p++)
      s += Math.hypot(
        this.pts[p * 2 + 2] - this.pts[p * 2],
        this.pts[p * 2 + 3] - this.pts[p * 2 + 1]
      )
    return s
  }

  /** Position and direction at a distance along an edge, measured from node A. */
  along(edge: number, s: number, out: { x: number; z: number; dx: number; dz: number }) {
    const { pts } = this
    const end = this.edgeStart[edge + 1] - 1
    let p = this.edgeStart[edge]
    for (; p < end; p++) {
      const ax = pts[p * 2]
      const az = pts[p * 2 + 1]
      const dx = pts[p * 2 + 2] - ax
      const dz = pts[p * 2 + 3] - az
      const l = Math.hypot(dx, dz)
      if (s <= l || p === end - 1) {
        const t = l > 1e-6 ? s / l : 0
        out.x = ax + dx * t
        out.z = az + dz * t
        out.dx = l > 1e-6 ? dx / l : 1
        out.dz = l > 1e-6 ? dz / l : 0
        return out
      }
      s -= l
    }
    return out
  }

  /** Metres to the nearest lake shore: positive on land, negative on water. */
  shoreAt(x: number, z: number) {
    const fx = (x - this.h.x0) / this.h.fstep
    const fz = (z - this.h.z0) / this.h.fstep
    const ix = Math.max(0, Math.min(this.fw - 2, Math.floor(fx)))
    const iz = Math.max(0, Math.min(this.fh - 2, Math.floor(fz)))
    const tx = Math.max(0, Math.min(1, fx - ix))
    const tz = Math.max(0, Math.min(1, fz - iz))
    const i = iz * this.fw + ix
    const s = this.shore
    return (
      (s[i] * (1 - tx) + s[i + 1] * tx) * (1 - tz) +
      (s[i + this.fw] * (1 - tx) + s[i + this.fw + 1] * tx) * tz
    )
  }

  private cell(x: number, z: number) {
    const ix = Math.max(0, Math.min(this.fw - 1, Math.round((x - this.h.x0) / this.h.fstep)))
    const iz = Math.max(0, Math.min(this.fh - 1, Math.round((z - this.h.z0) / this.h.fstep)))
    return iz * this.fw + ix
  }

  coverAt(x: number, z: number) {
    return this.cover[this.cell(x, z)]
  }

  /** Surface level of the nearest lake within about 150 m, or -Infinity. */
  waterLevel(x: number, z: number) {
    const id = this.lakeId[this.cell(x, z)]
    return id ? (this.levels[id] ?? Number.NEGATIVE_INFINITY) : Number.NEGATIVE_INFINITY
  }

  /** Smoothed elevation from the coarse grid, before shores and roads are cut in. */
  rawHeight(x: number, z: number) {
    const fx = (x - this.h.x0) / this.h.hstep
    const fz = (z - this.h.z0) / this.h.hstep
    const ix = Math.max(1, Math.min(this.hw - 3, Math.floor(fx)))
    const iz = Math.max(1, Math.min(this.hh - 3, Math.floor(fz)))
    const tx = Math.max(0, Math.min(1, fx - ix))
    const tz = Math.max(0, Math.min(1, fz - iz))
    // Uniform cubic B-spline: hills stay smooth between 32 m samples.
    const wx = spline(tx, SX)
    const wz = spline(tz, SZ)
    let sum = 0
    for (let j = 0; j < 4; j++) {
      const row = (iz + j - 1) * this.hw + ix - 1
      const g = this.height
      sum += wz[j] * (wx[0] * g[row] + wx[1] * g[row + 1] + wx[2] * g[row + 2] + wx[3] * g[row + 3])
    }
    return this.h.hmin + sum * this.h.hscale
  }

  /** Satellite ground colour at a point, blended between samples, as sRGB 0 to 255. */
  soilAt(x: number, z: number, out: [number, number, number]) {
    const fx = Math.max(0, Math.min(this.hw - 1.001, (x - this.h.x0) / this.h.hstep))
    const fz = Math.max(0, Math.min(this.hh - 1.001, (z - this.h.z0) / this.h.hstep))
    const ix = Math.floor(fx)
    const iz = Math.floor(fz)
    const tx = fx - ix
    const tz = fz - iz
    const o = (iz * this.hw + ix) * 3
    const row = this.hw * 3
    const s = this.soil
    for (let k = 0; k < 3; k++)
      out[k] =
        (s[o + k] * (1 - tx) + s[o + 3 + k] * tx) * (1 - tz) +
        (s[o + row + k] * (1 - tx) + s[o + row + 3 + k] * tx) * tz
    return out
  }

  /** How green the satellite sees a point: 0 for bare earth or roofs, 1 for full tree cover. */
  greenAt(x: number, z: number) {
    const [r, g] = this.soilAt(x, z, SOIL)
    return Math.max(0, Math.min(1, ((g - r) / (g + r) + 0.07) / 0.17))
  }

  tileOf(x: number, z: number): [number, number] {
    return [Math.floor((x - this.h.x0) / this.h.tile), Math.floor((z - this.h.z0) / this.h.tile)]
  }

  buildingCount(tx: number, tz: number) {
    if (tx < 0 || tz < 0 || tx >= this.h.nx || tz >= this.h.nz) return 0
    return this.bindex[(tz * this.h.nx + tx) * 2 + 1]
  }

  /** The houses of LAKE_ROW, INFILL, and PLOTS, listed under the tile that holds their first corner. */
  private added() {
    const by = new Map<number, Building[]>()
    const file = (b: Building) => {
      const [tx, tz] = this.tileOf(...b.pts[0])
      const key = tz * this.h.nx + tx
      const list = by.get(key)
      if (list) list.push(b)
      else by.set(key, [b])
    }
    const add = (b: Omit<Building, 'pts' | 'setback'>, c: readonly number[]) => {
      const pts: Point[] = []
      for (let i = 0; i < c.length; i += 2) pts.push([c[i], c[i + 1]])
      file({ ...b, setback: 0, pts })
    }
    for (const [type, floors, seed, ...c] of LAKE_ROW)
      add(
        {
          type,
          height: floors * 3.3,
          floors,
          use: USE.none,
          zone: ZONE.lakefront,
          front: 255,
          seed
        },
        c
      )
    for (const [type, floors, seed, front, ...c] of INFILL)
      add({ type, height: floors * 3.3, floors, use: USE.none, zone: ZONE.old, front, seed }, c)
    if (!this.bare)
      for (const p of unpackPlots(PLOTS, this))
        file({
          type: p.type,
          height: p.floors * 3.3,
          floors: p.floors,
          use: p.use,
          zone: p.zone,
          front: 0,
          setback: p.setback,
          seed: Math.floor(hash(p.seed, Math.round(p.x), Math.round(p.z)) * 65536),
          pts: plotCorners(p)
        })
    return by
  }

  /**
   * True when an outline stands within a train's width of a railway line,
   * or when a road or footpath runs in one side of a house and out of another.
   */
  private blocksWay(p: readonly Point[]) {
    const near = this.segmentsNear(...p[0])
    const { pts } = this
    let [x0, z0, x1, z1] = [1e9, 1e9, -1e9, -1e9]
    for (const [x, z] of p) {
      x0 = Math.min(x0, x)
      z0 = Math.min(z0, z)
      x1 = Math.max(x1, x)
      z1 = Math.max(z1, z)
    }
    const small = Math.max(x1 - x0, z1 - z0) < HOUSE
    let edge = -1
    let cuts = 0
    for (let i = 0; i < near.length; i += 2) {
      const rail = this.edgeClass[near[i]] === ROAD.rail
      if (!rail && !small) continue
      const q = near[i + 1] * 2
      const [ax, az, bx, bz] = [pts[q], pts[q + 1], pts[q + 2], pts[q + 3]]
      // Most segments pass well clear of the outline's box.
      if (
        Math.max(ax, bx) < x0 - TRAIN ||
        Math.min(ax, bx) > x1 + TRAIN ||
        Math.max(az, bz) < z0 - TRAIN ||
        Math.min(az, bz) > z1 + TRAIN
      )
        continue
      if (near[i] !== edge) cuts = 0
      edge = near[i]
      for (let j = 0; j < p.length; j++) {
        const a = p[j]
        const b = p[(j + 1) % p.length]
        const d = apart(a[0], a[1], b[0], b[1], ax, az, bx, bz)
        if (rail ? d < TRAIN : d === 0 && ++cuts > 1) return true
      }
    }
    return false
  }

  buildings(tx: number, tz: number): Building[] {
    const n = this.buildingCount(tx, tz)
    this.row ??= this.added()
    const out: Building[] = [...(this.row.get(tz * this.h.nx + tx) ?? [])]
    if (!n) return out
    const v = this.bview
    let o = this.bindex[(tz * this.h.nx + tx) * 2]
    const ox = this.h.x0 + tx * this.h.tile
    const oz = this.h.z0 + tz * this.h.tile
    for (let i = 0; i < n; i++) {
      const k = v.getUint8(o + 6)
      const b: Building = {
        type: v.getUint8(o),
        height: v.getUint8(o + 1) * 0.3,
        floors: 0,
        use: v.getUint8(o + 7) & 15,
        zone: v.getUint8(o + 7) >> 4,
        front: v.getUint8(o + 2),
        setback: v.getUint8(o + 3) / 4,
        seed: v.getUint16(o + 4, true),
        pts: []
      }
      b.floors = Math.max(1, Math.round(b.height / 3.25))
      o += 8
      for (let j = 0; j < k; j++, o += 4)
        b.pts.push([ox + v.getInt16(o, true) / 10, oz + v.getInt16(o + 2, true) / 10])
      if (CLEARED.some(([cx, cz, r]) => (b.pts[0][0] - cx) ** 2 + (b.pts[0][1] - cz) ** 2 < r * r))
        continue
      if (this.blocksWay(b.pts)) continue
      const look = LOOKS[`${Math.round(b.pts[0][0])},${Math.round(b.pts[0][1])}`]
      if (look) {
        b.look = look
        b.floors = look.floors ?? b.floors
      }
      if (b.type === BUILDING.oldHouse && b.setback < 7 && inBazaar(...b.pts[0]))
        b.type = BUILDING.oldShop
      // The city has long since grown over the villages inside this box.
      const [x, z] = b.pts[0]
      if (b.type === BUILDING.village && x > -700 && x < 4000 && z > -4500 && z < 2600) {
        b.type = BUILDING.house
        b.zone = ZONE.sector
      }
      out.push(b)
    }
    return out
  }
}

/** Half the width of a train plus a hand's clearance, in metres. */
const TRAIN = 2.4

/** The widest a house can be, in metres. A larger hall keeps the passage that the map draws through it. */
const HOUSE = 28

/** Distance from point p to segment a-b. */
function reach(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const [dx, dz] = [bx - ax, bz - az]
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(px - ax - dx * t, pz - az - dz * t)
}

/** Distance between segments a-b and c-d, or 0 when they cross. */
function apart(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number
) {
  const side = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) =>
    (qx - px) * (rz - pz) - (qz - pz) * (rx - px)
  if (
    side(ax, az, bx, bz, cx, cz) * side(ax, az, bx, bz, dx, dz) < 0 &&
    side(cx, cz, dx, dz, ax, az) * side(cx, cz, dx, dz, bx, bz) < 0
  )
    return 0
  return Math.min(
    reach(ax, az, cx, cz, dx, dz),
    reach(bx, bz, cx, cz, dx, dz),
    reach(cx, cz, ax, az, bx, bz),
    reach(dx, dz, ax, az, bx, bz)
  )
}

/** Circles as [x, z, radius] where mapped buildings make way for a hand-built place. */
const CLEARED: readonly (readonly [number, number, number])[] = [
  // The plaza on Moti Magri and the hilltop of Karni Mata.
  [-268, -2638, 24],
  [576, 1200, 42],
  // The pool and lawn of Udaivilas, where the map put a hut at the water's edge.
  [-1037, 36, 9],
  [-1087, 33, 6],
  // The mapped block of the Mahakaleshwar temple.
  [-880, -1561, 27]
]

/** Round ponds with built walls as x, z, and radius. The survey grid is too coarse for their edge. */
export const PONDS: readonly (readonly [number, number, number])[] = [[811, -2737.6, 30]]

/** The walled city, from the lake to its eastern gates. */
const WALLS: readonly Point[] = [
  [-420, -760],
  [200, -1215],
  [452, -1165],
  [1140, -985],
  [1235, -350],
  [1010, 300],
  [800, 970],
  [200, 900],
  [-120, 300],
  [-420, -120]
]

/** True inside the walled city, where lanes have no kerbs, lines, or steel lamp posts. */
export function inOldCity(x: number, z: number) {
  let c = false
  for (let i = 0, j = WALLS.length - 1; i < WALLS.length; j = i++) {
    const [ax, az] = WALLS[i]
    const [bx, bz] = WALLS[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c
  }
  return c
}

/** True outside the city, where a lane has a lamp here and there and most shops shut at dusk. */
export const inCountry = (x: number, z: number) => x < -1500 || x > 5200 || z < -4600 || z > 2700

/** Lanes of the old city where nearly every ground floor is a shop: x, z of both ends and half the width. */
const BAZAARS: readonly (readonly [number, number, number, number, number])[] = [
  [62, -365, 62, -365, 62],
  [62, -365, 205, -600, 24],
  [62, -365, -75, -415, 20],
  [62, -365, 28, -234, 22],
  [205, -600, 448, -1171, 24]
]

export function inBazaar(x: number, z: number) {
  for (const [ax, az, bx, bz, r] of BAZAARS) {
    const [dx, dz] = [bx - ax, bz - az]
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < r * r) return true
  }
  return false
}

const SOIL: [number, number, number] = [0, 0, 0]
const EMPTY: readonly number[] = []
const SX = new Float64Array(4)
const SZ = new Float64Array(4)

function spline(t: number, o: Float64Array) {
  const t2 = t * t
  const t3 = t2 * t
  o[0] = (1 - 3 * t + 3 * t2 - t3) / 6
  o[1] = (4 - 6 * t2 + 3 * t3) / 6
  o[2] = (1 + 3 * t + 3 * t2 - 3 * t3) / 6
  o[3] = t3 / 6
  return o
}

/** Downloads and unpacks the gzip map file. */
export async function fetchWorld(url: string) {
  const r = await fetch(url)
  if (!r.ok || !r.body)
    throw new Error(`World map failed to load: ${r.status}. The game can't start.`)
  const head = r.headers.get('content-encoding')
  // Some hosts already unpack .bin.gz responses, so only unpack when the bytes are still compressed.
  const raw = await r.arrayBuffer()
  const packed = new Uint8Array(raw, 0, 2)
  if (packed[0] !== 0x1f || packed[1] !== 0x8b || head === 'never') return raw
  return new Response(
    new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
  ).arrayBuffer()
}
