import type { Point } from '../data'
import { L } from '../layers'
import { GOLD, hex, MeshBuilder, type Rgb, shade } from '../mesh'
import { noise } from '../rand'
import { eased, Solid } from '../tile'

export type V3 = [number, number, number]
type Pair = readonly [number, number]

/** Landmarks stand alone, so every corner of theirs is a free one. */
const OPEN = () => false

/** Shared stone, plaster, and metal colours, sampled from daylight photos of the city. */
export const TONE = {
  buff: hex('#dcc69f'),
  cream: hex('#ebdcc0'),
  pale: hex('#f3ead6'),
  ochre: hex('#deb068'),
  white: hex('#fbfaf5'),
  marble: hex('#f4f1ea'),
  grey: hex('#cfc6b4'),
  stone: hex('#dccba6'),
  dark: hex('#8d8371'),
  black: hex('#2a2521'),
  maroon: hex('#8a3b2e'),
  green: hex('#4e7466'),
  brass: GOLD,
  iron: hex('#3b3d40'),
  leaf: hex('#5f8a3a'),
  bronze: hex('#5d4a33')
}

/** A straight wall line. s runs from A to B, o points outward, and outlines wind like Building.pts. */
export class Line {
  readonly len: number
  readonly dx: number
  readonly dz: number
  constructor(
    readonly ax: number,
    readonly az: number,
    readonly bx: number,
    readonly bz: number
  ) {
    this.len = Math.hypot(bx - ax, bz - az)
    this.dx = (bx - ax) / this.len
    this.dz = (bz - az) / this.len
  }
  at(s: number, y: number, o = 0): V3 {
    return [this.ax + this.dx * s + this.dz * o, y, this.az + this.dz * s - this.dx * o]
  }
  flat(s: number, o = 0): Point {
    return [this.ax + this.dx * s + this.dz * o, this.az + this.dz * s - this.dx * o]
  }
  /** The same line pushed outward by o and trimmed to s0..s1. */
  part(s0: number, s1: number, o = 0) {
    return new Line(...this.flat(s0, o), ...this.flat(s1, o))
  }
  flip() {
    return new Line(this.bx, this.bz, this.ax, this.az)
  }
}

export type ArchKind = 'cusp' | 'round' | 'rect'

/** What fills the back of a recessed opening. */
export type Fill = 'dark' | 'shutter' | 'green' | 'glass' | 'jali' | 'door' | 'open' | 'white'

export interface Opening {
  /** Centre along the wall. */
  s: number
  w: number
  /** Sill and crown heights. */
  y: number
  top: number
  kind: ArchKind
  fill: Fill
  depth: number
}

export interface Win {
  w: number
  h: number
  /** Sill above the storey floor. */
  sill: number
  /** Metres between window centres. */
  gap: number
  /** Sets two windows this far apart in every gap. */
  pair?: number
  kind?: ArchKind
  fill?: Fill
  depth?: number
  /** Small sloping stone hood above each opening. */
  hood?: boolean
}

export interface Storey {
  h: number
  win?: Win
  /** Moulding at the storey's top edge. */
  band?: boolean
  /** Depth of a continuous sloping eave at the top edge. */
  eave?: number
  layer?: number
  tone?: Rgb
}

export type Crown = 'merlon' | 'rail' | 'plain' | 'none'

export interface BlockOptions {
  tone?: Rgb
  trim?: Rgb
  layer?: number
  crown?: Crown
  /** How far the lowest storey leans out at its foot. */
  batter?: number
  /** Edge indexes left without windows, for party walls. */
  blank?: readonly number[]
  /** Openings cut through a given edge at ground level. */
  roof?: number
  roofTone?: Rgb
  /** Leaves out the collision prism when the caller adds its own. */
  ghost?: boolean
  solidTop?: boolean
}

export interface TowerOptions {
  sides?: number
  turn?: number
  tone?: Rgb
  trim?: Rgb
  dome?: Rgb | null
  layer?: number
  domeScale?: number
}

/** Texture repeats per metre. */
const grain = (layer: number) => (layer === L.STAINED ? 1 / 5 : 1 / 3)

/** Blends two colours. */
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k
]

const SOOT = hex('#77694f')
const BLUSH = hex('#dcb58c')

/** Colour of old plaster at a point: soft vertical rain runs over broad warm patches. It never repeats. */
function aged(x: number, y: number, z: number, tone: Rgb): Rgb {
  const u = x * 0.93 + z * 1.07
  const damp = noise(u * 0.045, y * 0.06, 5)
  const run =
    noise(u * 1.15, y * 0.045, 6) * 0.65 + noise(u * 0.36, y * 0.03, 7) * 0.35 - 0.62 + damp * 0.3
  const soot = Math.max(0, Math.min(0.42, run * 1.5))
  const warm = Math.max(0, noise(u * 0.07, y * 0.11, 8) - 0.35) * 0.55
  return mix(mix(tone, BLUSH, warm), SOOT, soot)
}

/** Counter-clockwise ring that matches the outline winding of Building.pts. */
export const ring = (x: number, z: number, r: number, n: number, turn = 0, squash = 1): Point[] =>
  Array.from({ length: n }, (_, i): Point => {
    const a = turn + (i / n) * Math.PI * 2
    return [x + Math.cos(a) * r, z + Math.sin(a) * r * squash]
  })

/** An axis-aligned rectangle with the same winding. */
export const rect = (x0: number, z0: number, x1: number, z1: number): Point[] => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1]
]

/** A rectangle turned so that its x axis follows angle a. */
export const turned = (x: number, z: number, hx: number, hz: number, a: number): Point[] => {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [
    [-hx, -hz],
    [hx, -hz],
    [hx, hz],
    [-hx, hz]
  ].map(([u, v]): Point => [x + u * c - v * s, z + u * s + v * c])
}

/** Moves every wall of an outline outward by d. */
export function grow(p: readonly Point[], d: number): Point[] {
  const n = p.length
  return p.map((q, i): Point => {
    const a = p[(i + n - 1) % n]
    const b = p[(i + 1) % n]
    const l0 = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1
    const l1 = Math.hypot(b[0] - q[0], b[1] - q[1]) || 1
    const n0 = [(q[1] - a[1]) / l0, -(q[0] - a[0]) / l0]
    const n1 = [(b[1] - q[1]) / l1, -(b[0] - q[0]) / l1]
    const k = d / Math.max(0.3, 1 + n0[0] * n1[0] + n0[1] * n1[1])
    return [q[0] + (n0[0] + n1[0]) * k, q[1] + (n0[1] + n1[1]) * k]
  })
}

/** Points of an arch from its left springing to its right, with x from -w/2 to w/2 and y above the springing. */
function archCurve(w: number, rise: number, kind: ArchKind, fine: boolean): Pair[] {
  const r = w / 2
  if (kind === 'rect')
    return [
      [-r, 0],
      [r, 0]
    ]
  const base = (t: number): Pair => {
    const a = Math.PI * (1 - t)
    const p = 1 - Math.abs(t * 2 - 1)
    return [Math.cos(a) * r, rise * (Math.sin(a) ** 0.86 * 0.9 + p ** 3 * 0.1)]
  }
  // Small windows read as a pointed arch with two facets a side.
  if (kind === 'cusp' && fine && w <= 1.25)
    return [
      [-r, 0],
      [-r * 0.74, rise * 0.6],
      [0, rise],
      [r * 0.74, rise * 0.6],
      [r, 0]
    ]
  if (kind === 'round' || !fine) {
    const n = fine ? (w > 1.6 ? 8 : 5) : 4
    return Array.from({ length: n + 1 }, (_, i) => base(i / n))
  }
  // Scallops: each foil bulges outward between two cusps that sit inside the base curve.
  const foils = w > 3 ? 9 : w > 1.9 ? 5 : 3
  const mid = w > 4 ? 3 : w > 2.4 ? 2 : 1
  const out: Pair[] = [[-r, 0]]
  let last = -r
  for (let i = 0; i < foils; i++) {
    for (let k = 1; k <= mid + 1; k++) {
      const cusp = k === mid + 1
      if (cusp && i === foils - 1) break
      const [x, y] = base((i + k / (mid + 1)) / foils)
      const f = cusp ? 0.91 : 1
      const px = Math.max(last + 0.004, Math.min(r - 0.004, x * f))
      out.push([px, Math.max(0.01, y * f)])
      last = px
    }
  }
  out.push([r, 0])
  return out
}

/** Builds palace architecture into one mesh and one collision shape. lod 1 keeps outlines and colours only. */
export class Kit {
  readonly m: MeshBuilder
  readonly s = new Solid()
  readonly fine: boolean
  /** Every solid block placed so far: outline, bounds, and height range. */
  readonly blocks: {
    p: readonly Point[]
    b: [number, number, number, number]
    y0: number
    y1: number
  }[] = []

  constructor(
    readonly x: number,
    readonly z: number,
    readonly g: (x: number, z: number) => number,
    readonly lod = 0,
    /** Blocks from the coarse pass, so windows buried inside a neighbour are left out. */
    private readonly known: Kit['blocks'] = []
  ) {
    this.m = new MeshBuilder(x, z)
    this.fine = lod === 0
  }

  /** Trees to plant here: kind, x, y, z, scale, turn, as in TileData.trees. */
  readonly trees: number[] = []

  /** Paints old plaster in place of the usual stains while set, so a site can weather its own walls. */
  age: ((x: number, y: number, z: number, tone: Rgb) => Rgb) | null = null

  /** Light heads at this site: x, y, z, as in TileData.lamps. */
  readonly lamps: number[] = []

  /** Floodlights on the ground in front of a facade, for the golden evening glow of the palaces. */
  flood(f: Line, gap = 11, o = 2.5) {
    const n = Math.max(1, Math.round(f.len / gap))
    for (let i = 0; i < n; i++) {
      const [x, z] = f.flat((f.len * (i + 0.5)) / n, o)
      this.lamps.push(x, this.g(x, z) + 0.4, z)
    }
  }

  /** Plants a tree from the shared tree set, on the ground unless y is given. */
  tree(kind: number, x: number, z: number, scale = 1, y = this.g(x, z)) {
    this.trees.push(kind, x, y - 0.15, z, scale, (x * 1.7 + z * 2.3) % 6.28)
  }

  private keep(p: readonly Point[], y0: number, y1: number, solid = true) {
    if (solid) this.s.prism(eased(p, OPEN), y0, y1)
    const xs = p.map(q => q[0])
    const zs = p.map(q => q[1])
    this.blocks.push({
      p,
      b: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)],
      y0,
      y1
    })
  }

  /** True when a point lies inside a block. */
  private buried(q: V3) {
    for (const { p, b, y0, y1 } of this.known) {
      const [x, y, z] = q
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3] || y < y0 || y > y1) continue
      let c = false
      for (let i = 0, j = p.length - 1; i < p.length; j = i++)
        if (
          p[i][1] > z !== p[j][1] > z &&
          x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
        )
          c = !c
      if (c) return true
    }
    return false
  }

  /** Lowest ground under an outline. */
  low(p: readonly Point[]) {
    let y = 1e9
    for (let i = 0; i < p.length; i++) {
      const a = p[i]
      const b = p[(i + 1) % p.length]
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8))
      for (let k = 0; k < n; k++)
        y = Math.min(y, this.g(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n))
    }
    return y
  }

  /** Highest ground under an outline, sampled on a 4 m grid. */
  high(p: readonly Point[]) {
    const xs = p.map(q => q[0])
    const zs = p.map(q => q[1])
    let y = -1e9
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 4)
      for (let z = Math.min(...zs); z <= Math.max(...zs); z += 4) y = Math.max(y, this.g(x, z))
    return y
  }

  /** A wall of old plaster, cut into a grid so that its corners can carry the stains. */
  private weathered(f: Line, s0: number, s1: number, y0: number, y1: number, o: number, tone: Rgb) {
    const age = this.age ?? aged
    // A site's own weathering draws narrow rain runs, so its cells are slim.
    const cell = this.fine ? 1 : 1.5
    const nx = Math.max(1, Math.round((s1 - s0) / (this.age ? cell * 0.7 : cell)))
    const ny = Math.max(1, Math.round((y1 - y0) / (cell * 2)))
    const uv = grain(L.STAINED)
    const first = this.m.n
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const s = s0 + ((s1 - s0) * i) / nx
        const y = y0 + ((y1 - y0) * j) / ny
        const [x, z] = f.flat(s, o)
        this.m.vert(x, y, z, f.dz, 0, -f.dx, -s * uv, y * uv, L.STAINED, age(x, y, z, tone))
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = first + j * (nx + 1) + i
        this.m.tri(a, a + nx + 1, a + 1)
        this.m.tri(a + 1, a + nx + 1, a + nx + 2)
      }
  }

  /** A ragged patch of bare masonry where the plaster has fallen off a wall. */
  scar(f: Line, s: number, y: number, w: number, h: number, seed: number, o = 0) {
    const n = this.fine ? 40 : 20
    const tone = hex('#c3ab8c')
    const point = (a: number, k: number) => {
      const c = Math.cos(a)
      const q = Math.sin(a)
      // Between an ellipse and a box, with a broken edge.
      const r = 0.92 / Math.max(Math.abs(c), Math.abs(q)) ** 0.72
      const edge = r * k * (0.62 + 0.55 * noise(c * 5 + 9, q * 5 + 9, seed))
      const ds = s + (c * edge * w) / 2
      const py = y + (q * edge * h) / 2
      const [x, z] = f.flat(ds, o + 0.07)
      const v = shade(aged(x * 1.7, py, z * 1.7, tone), 0.62 + 0.55 * noise(ds * 1.1, py * 1.3, 3))
      return this.m.vert(x, py, z, f.dz, 0, -f.dx, -ds / 3, py / 3, L.RUBBLE, v)
    }
    const mid = point(0, 0)
    const inner: number[] = []
    const outer: number[] = []
    for (let i = 0; i < n; i++) {
      inner.push(point((i / n) * Math.PI * 2, 0.55))
      outer.push(point((i / n) * Math.PI * 2, 1))
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      this.m.tri(mid, inner[j], inner[i])
      this.m.tri(inner[i], inner[j], outer[j])
      this.m.tri(inner[i], outer[j], outer[i])
    }
  }

  /** A four-cornered face whose texture is laid out in world space, turned to face the hint direction. */
  face(
    a: V3,
    b: V3,
    c: V3,
    d: V3,
    hint: readonly [number, number, number],
    layer: number,
    tone: Rgb,
    uv = grain(layer),
    ao: readonly number[] = FULL
  ) {
    const ux = c[0] - a[0]
    const uy = c[1] - a[1]
    const uz = c[2] - a[2]
    const vx = d[0] - b[0]
    const vy = d[1] - b[1]
    const vz = d[2] - b[2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz)
    if (l < 1e-7) return
    nx /= l
    ny /= l
    nz /= l
    const back = nx * hint[0] + ny * hint[1] + nz * hint[2] < 0
    if (back) {
      nx = -nx
      ny = -ny
      nz = -nz
    }
    const { m } = this
    const flat = Math.abs(ny) > 0.75
    const h = Math.hypot(nx, nz) || 1
    const tx = nz / h
    const tz = -nx / h
    const i = m.n
    const p = [a, b, c, d]
    for (let k = 0; k < 4; k++) {
      const q = p[k]
      const rx = q[0] - this.x
      const rz = q[2] - this.z
      m.vert(
        q[0],
        q[1],
        q[2],
        nx,
        ny,
        nz,
        (flat ? rx : rx * tx + rz * tz) * uv,
        (flat ? -rz : q[1] / Math.max(0.5, h)) * uv,
        layer,
        layer === L.STAINED ? (this.age ?? aged)(q[0], q[1], q[2], tone) : tone,
        ao[k]
      )
    }
    if (back) m.tri(i, i + 2, i + 1)
    else m.tri(i, i + 1, i + 2)
    if (c === d) return
    if (back) m.tri(i, i + 3, i + 2)
    else m.tri(i, i + 2, i + 3)
  }

  /** A rectangle on a wall line. */
  panel(
    f: Line,
    s0: number,
    s1: number,
    y0: number,
    y1: number,
    o: number,
    layer: number,
    tone: Rgb,
    uv = grain(layer),
    ao: readonly number[] = FULL
  ) {
    if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return
    if (layer === L.STAINED) {
      this.weathered(f, s0, s1, y0, y1, o, tone)
      return
    }
    this.face(
      f.at(s1, y0, o),
      f.at(s0, y0, o),
      f.at(s0, y1, o),
      f.at(s1, y1, o),
      [f.dz, 0, -f.dx],
      layer,
      tone,
      uv,
      ao
    )
  }

  /** The back of an opening. Whole-tile offsets give each window its own chance of being lit at night. */
  pane(f: Line, s0: number, s1: number, y0: number, y1: number, o: number, kind: Fill) {
    const [layer, tone, [u0, v0, u1, v1]] = FILLS[kind]
    const [x, z] = f.flat((s0 + s1) / 2)
    const i = Math.floor(Math.abs(x * 3.7 + z * 5.3)) % 31
    const j = Math.floor(y0 * 1.7) % 29
    this.m.quad(
      [f.at(s1, y0, o), f.at(s0, y0, o), f.at(s0, y1, o), f.at(s1, y1, o)],
      [
        [i + u0, j + v0],
        [i + u1, j + v0],
        [i + u1, j + v1],
        [i + u0, j + v1]
      ],
      layer,
      tone
    )
  }

  /** One texture sheet on a wall, such as a painted or carved panel. crop picks a part of it: u0, v0, u1, v1. */
  picture(
    f: Line,
    s0: number,
    s1: number,
    y0: number,
    y1: number,
    o: number,
    layer: number,
    tone: Rgb = TONE.white,
    [u0, v0, u1, v1]: readonly [number, number, number, number] = [0, 0, 1, 1]
  ) {
    this.m.quad(
      [f.at(s1, y0, o), f.at(s0, y0, o), f.at(s0, y1, o), f.at(s1, y1, o)],
      [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1]
      ],
      layer,
      tone
    )
  }

  /** A box on a wall line, from offset o0 out to o1. */
  bar(
    f: Line,
    s0: number,
    s1: number,
    y0: number,
    y1: number,
    o0: number,
    o1: number,
    layer: number,
    tone: Rgb,
    bottom = true,
    uv = grain(layer)
  ) {
    const [x, z] = f.flat((s0 + s1) / 2, (o0 + o1) / 2)
    this.m.box(
      x,
      y0,
      z,
      Math.abs(s1 - s0) / 2,
      y1 - y0,
      Math.abs(o1 - o0) / 2,
      f.dx,
      f.dz,
      layer,
      tone,
      uv,
      true,
      bottom
    )
  }

  /** A moulding that runs along a wall. It has no end faces, because walls meet it at corners. */
  band(f: Line, s0: number, s1: number, y0: number, y1: number, o: number, tone: Rgb) {
    const e0 = s0 - o
    const e1 = s1 + o
    this.panel(f, e0, e1, y0, y1, o, L.WHITE, tone)
    if (!this.fine) return
    for (const [y, k] of [
      [y1, 1],
      [y0, -1]
    ])
      this.face(
        f.at(s0, y),
        f.at(s1, y),
        f.at(e1, y, o),
        f.at(e0, y, o),
        [0, k, 0],
        L.WHITE,
        tone,
        1 / 3,
        k > 0 ? FULL : UNDER
      )
  }

  /** Collision box on a wall line. */
  block(f: Line, s0: number, s1: number, y0: number, y1: number, o0: number, o1: number) {
    const [x, z] = f.flat((s0 + s1) / 2, (o0 + o1) / 2)
    this.s.box(x, y0, z, Math.abs(s1 - s0) / 2, y1 - y0, Math.abs(o1 - o0) / 2, f.dx, f.dz)
  }

  /** One wall strip with arched recesses cut into it. Openings must not overlap. */
  wall(
    f: Line,
    s0: number,
    s1: number,
    y0: number,
    y1: number,
    openings: readonly Opening[],
    layer: number,
    tone: Rgb,
    trim: Rgb = tone,
    o = 0,
    uv = grain(layer)
  ) {
    let s = s0
    for (const w of openings) {
      if (w.fill !== 'open' && this.buried(f.at(w.s, w.top, o + 0.4))) continue
      const a = w.s - w.w / 2
      const b = w.s + w.w / 2
      if (!this.fine) {
        if (w.fill !== 'open') continue
      }
      this.panel(f, s, a, y0, y1, o, layer, tone, uv)
      this.panel(f, a, b, y0, w.y, o, layer, tone, uv)
      this.opening(f, w, y1, layer, tone, trim, o, uv)
      s = b
    }
    this.panel(f, s, s1, y0, y1, o, layer, tone, uv)
    if (!this.fine)
      for (const w of openings)
        if (w.fill !== 'open')
          this.pane(f, w.s - w.w / 2, w.s + w.w / 2, w.y, w.top - w.w * 0.16, o + 0.05, w.fill)
  }

  /** The arch, reveals, and back panel of one opening, plus the wall above it. */
  private opening(
    f: Line,
    w: Opening,
    y1: number,
    layer: number,
    tone: Rgb,
    trim: Rgb,
    o: number,
    uv: number
  ) {
    const rise =
      w.kind === 'rect' ? 0 : Math.min((w.top - w.y) * 0.62, w.w * (w.kind === 'cusp' ? 0.62 : 0.5))
    const spring = w.top - rise
    const c = archCurve(w.w, rise, w.kind, this.fine)
    const out: V3 = [f.dz, 0, -f.dx]
    const d = o - w.depth
    // Jambs and sill.
    this.face(
      f.at(w.s - w.w / 2, w.y, o),
      f.at(w.s - w.w / 2, w.y, d),
      f.at(w.s - w.w / 2, spring, d),
      f.at(w.s - w.w / 2, spring, o),
      [f.dx, 0, f.dz],
      layer,
      trim,
      uv,
      JAMB
    )
    this.face(
      f.at(w.s + w.w / 2, w.y, o),
      f.at(w.s + w.w / 2, w.y, d),
      f.at(w.s + w.w / 2, spring, d),
      f.at(w.s + w.w / 2, spring, o),
      [-f.dx, 0, -f.dz],
      layer,
      trim,
      uv,
      JAMB
    )
    this.face(
      f.at(w.s - w.w / 2, w.y, o),
      f.at(w.s + w.w / 2, w.y, o),
      f.at(w.s + w.w / 2, w.y, d),
      f.at(w.s - w.w / 2, w.y, d),
      [0, 1, 0],
      layer,
      trim,
      uv,
      SILL
    )
    for (let i = 0; i < c.length - 1; i++) {
      const [xa, ya] = c[i]
      const [xb, yb] = c[i + 1]
      const a = w.s + xa
      const b = w.s + xb
      const ha = spring + ya
      const hb = spring + yb
      if (y1 > w.top + 0.005 || w.kind !== 'rect')
        this.face(
          f.at(a, ha, o),
          f.at(b, hb, o),
          f.at(b, y1, o),
          f.at(a, y1, o),
          out,
          layer,
          tone,
          uv
        )
      this.face(
        f.at(a, ha, o),
        f.at(b, hb, o),
        f.at(b, hb, d),
        f.at(a, ha, d),
        [0, -1, 0],
        layer,
        trim,
        uv,
        SOFFIT
      )
    }
    if (w.fill === 'open') return
    this.pane(f, w.s - w.w / 2, w.s + w.w / 2, w.y, w.top, d, w.fill)
  }

  /** Evenly spaced openings along part of a wall. */
  row(s0: number, s1: number, y: number, w: Win): Opening[] {
    const n = Math.floor((s1 - s0 - w.w * 0.5) / w.gap)
    if (n < 1) return []
    const step = (s1 - s0) / n
    const p = w.pair
    return Array.from({ length: p ? n * 2 : n }, (_, i) => ({
      s: s0 + (p ? step * ((i >> 1) + 0.5) + (i % 2 ? p : -p) / 2 : step * (i + 0.5)),
      w: w.w,
      y: y + w.sill,
      top: y + w.sill + w.h,
      kind: w.kind ?? 'cusp',
      fill: w.fill ?? 'shutter',
      depth: w.depth ?? 0.28
    }))
  }

  /** The sloping stone eave that shades Mewari walls, with optional brackets below. */
  eave(
    f: Line,
    s0: number,
    s1: number,
    y: number,
    depth: number,
    tone: Rgb,
    brackets = 0,
    o = 0,
    ends: Pair = [0, 0]
  ) {
    const drop = depth * 0.42
    const t = 0.09
    const e0 = s0 - ends[0]
    const e1 = s1 + ends[1]
    const out: V3 = [f.dz, 0, -f.dx]
    this.face(
      f.at(s0, y, o),
      f.at(s1, y, o),
      f.at(e1, y - drop, o + depth),
      f.at(e0, y - drop, o + depth),
      [0, 1, 0],
      L.WHITE,
      tone
    )
    this.face(
      f.at(e0, y - drop, o + depth),
      f.at(e1, y - drop, o + depth),
      f.at(e1, y - drop - t, o + depth),
      f.at(e0, y - drop - t, o + depth),
      out,
      L.WHITE,
      tone
    )
    this.face(
      f.at(s0, y - t * 1.6, o),
      f.at(s1, y - t * 1.6, o),
      f.at(e1, y - drop - t, o + depth),
      f.at(e0, y - drop - t, o + depth),
      [0, -1, 0],
      L.WHITE,
      tone,
      1 / 3,
      UNDER
    )
    if (!ends[0])
      this.face(
        f.at(s0, y, o),
        f.at(s0, y - t * 1.6, o),
        f.at(s0, y - drop - t, o + depth),
        f.at(s0, y - drop, o + depth),
        [-f.dx, 0, -f.dz],
        L.WHITE,
        tone
      )
    if (!ends[1])
      this.face(
        f.at(s1, y, o),
        f.at(s1, y - t * 1.6, o),
        f.at(s1, y - drop - t, o + depth),
        f.at(s1, y - drop, o + depth),
        [f.dx, 0, f.dz],
        L.WHITE,
        tone
      )
    if (brackets && this.fine) {
      const n = Math.max(1, Math.round((s1 - s0) / brackets))
      for (let i = 0; i <= n; i++) {
        const s = s0 + 0.12 + ((s1 - s0 - 0.24) * i) / n
        this.bracket(f, s, y - 0.12, depth * 0.72, depth * 0.95, 0.07, tone, o)
      }
    }
  }

  /** A carved S-bracket, simplified to a curved wedge. */
  bracket(f: Line, s: number, y: number, reach: number, h: number, half: number, tone: Rgb, o = 0) {
    const p: Pair[] = [
      [0, 0],
      [reach, -h * 0.28],
      [reach, -h * 0.44],
      [reach * 0.45, -h * 0.6],
      [0, -h]
    ]
    for (const k of [-1, 1]) {
      const at = (i: number) => f.at(s + k * half, y + p[i][1], o + p[i][0])
      this.face(at(0), at(1), at(2), at(3), [f.dx * k, 0, f.dz * k], L.WHITE, tone)
      const e = at(4)
      this.face(at(0), at(3), e, e, [f.dx * k, 0, f.dz * k], L.WHITE, tone)
    }
    for (let i = 1; i < 4; i++)
      this.face(
        f.at(s - half, y + p[i][1], o + p[i][0]),
        f.at(s + half, y + p[i][1], o + p[i][0]),
        f.at(s + half, y + p[i + 1][1], o + p[i + 1][0]),
        f.at(s - half, y + p[i + 1][1], o + p[i + 1][0]),
        [f.dz, -0.4, -f.dx],
        L.WHITE,
        tone,
        1 / 3,
        SOFFIT
      )
  }

  /** Battlements, a stone railing, or a plain coping along a roof edge. Always solid enough to lean on. */
  crown(
    f: Line,
    s0: number,
    s1: number,
    y: number,
    kind: Crown,
    tone: Rgb,
    layer: number = L.WHITE,
    o = 0,
    solid = true
  ) {
    if (kind === 'none') return
    const t = 0.32
    const len = s1 - s0
    if (kind === 'rail') {
      this.bar(f, s0, s1, y, y + 0.16, o - t, o, L.WHITE, tone, false)
      this.bar(f, s0, s1, y + 0.82, y + 0.98, o - t, o, L.WHITE, tone)
      if (this.fine) {
        const n = Math.max(1, Math.round(len / 1.5))
        for (let i = 0; i < n; i++) {
          const s = s0 + ((i + 0.5) * len) / n
          const [x, z] = f.flat(s, o - t / 2)
          this.m.box(
            x,
            y + 0.16,
            z,
            i % 3 === 1 ? 0.2 : 0.1,
            0.66,
            0.075,
            f.dx,
            f.dz,
            L.WHITE,
            tone,
            1,
            false
          )
        }
      } else this.panel(f, s0, s1, y + 0.16, y + 0.82, o - 0.1, L.WHITE, shade(tone, 0.72))
    } else {
      const h = kind === 'merlon' ? 0.6 : 0.9
      this.bar(f, s0, s1, y, y + h, o - t, o, layer, tone, false)
      if (kind === 'merlon') {
        if (this.fine) {
          const n = Math.max(1, Math.round(len / 1.5))
          for (let i = 0; i < n; i++)
            if (!this.buried(f.at(s0 + ((i + 0.5) * len) / n, y + h * 0.5, o + 0.4)))
              this.merlon(f, s0 + ((i + 0.5) * len) / n, y + h, 0.42, 0.85, o, t, layer, tone)
        } else this.bar(f, s0, s1, y + h, y + h + 0.45, o - t, o, layer, tone, false)
      } else
        this.bar(f, s0 - 0.04, s1 + 0.04, y + h, y + h + 0.1, o - t - 0.06, o + 0.06, L.WHITE, tone)
    }
    if (solid) this.block(f, s0, s1, y, y + 1.05, o - t, o)
  }

  /** One leaf-shaped battlement. */
  merlon(
    f: Line,
    s: number,
    y: number,
    hw: number,
    h: number,
    o: number,
    t: number,
    layer: number,
    tone: Rgb
  ) {
    const p: Pair[] = [
      [-hw, 0],
      [-hw, h * 0.5],
      [0, h],
      [hw, h * 0.5],
      [hw, 0]
    ]
    const out: V3 = [f.dz, 0, -f.dx]
    const back: V3 = [-f.dz, 0, f.dx]
    for (const [d, n] of [
      [o, out],
      [o - t, back]
    ] as const) {
      const at = (i: number) => f.at(s + p[i][0], y + p[i][1], d)
      this.face(at(0), at(1), at(3), at(4), n, layer, tone)
      const e = at(3)
      this.face(at(1), at(2), e, e, n, layer, tone)
    }
    for (let i = 0; i < 4; i++)
      this.face(
        f.at(s + p[i][0], y + p[i][1], o),
        f.at(s + p[i + 1][0], y + p[i + 1][1], o),
        f.at(s + p[i + 1][0], y + p[i + 1][1], o - t),
        f.at(s + p[i][0], y + p[i][1], o - t),
        [f.dx * (i < 2 ? -1 : 1), i === 0 || i === 3 ? 0 : 1, f.dz * (i < 2 ? -1 : 1)],
        layer,
        tone
      )
  }

  /** One straight building face made of stacked storeys. Returns the height reached. */
  facade(
    f: Line,
    y: number,
    storeys: readonly Storey[],
    o: BlockOptions = {},
    from = 0,
    to = f.len,
    blank = false
  ) {
    const tone = o.tone ?? TONE.buff
    const trim = o.trim ?? TONE.cream
    for (const st of storeys) {
      const win = blank ? undefined : st.win
      const open = win ? this.row(from, to, y, win) : NO_OPENINGS
      const top = y + st.h
      this.wall(f, from, to, y, top, open, st.layer ?? o.layer ?? L.WHITE, st.tone ?? tone, trim)
      if (this.fine && win?.hood)
        for (const w of open)
          if (!this.buried(f.at(w.s, w.top, 0.4)))
            this.eave(f, w.s - w.w / 2 - 0.22, w.s + w.w / 2 + 0.22, w.top + 0.32, 0.42, trim)
      if (st.band) this.band(f, from, to, top - 0.24, top, 0.14, trim)
      if (st.eave)
        this.eave(f, from, to, top, st.eave, trim, top - this.g(f.ax, f.az) < 14 ? 4 : 0, 0, [
          st.eave * 0.9,
          st.eave * 0.9
        ])
      y = top
    }
    return y
  }

  /** A closed building: facades on every side, roof, battlements, and collision. Returns its roof height. */
  mass(p: readonly Point[], y0: number, storeys: readonly Storey[], o: BlockOptions = {}) {
    const top = y0 + storeys.reduce((h, s) => h + s.h, 0)
    const n = p.length
    let first = y0
    let list = storeys
    if (o.batter && storeys.length) {
      // The lowest storey leans outward, like the palace's fortress base.
      const foot = grow(p, o.batter)
      first = y0 + storeys[0].h
      list = storeys.slice(1)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const d = new Line(...p[i], ...p[j])
        this.face(
          [foot[j][0], y0, foot[j][1]],
          [foot[i][0], y0, foot[i][1]],
          [p[i][0], first, p[i][1]],
          [p[j][0], first, p[j][1]],
          [d.dz, 0, -d.dx],
          storeys[0].layer ?? o.layer ?? L.WHITE,
          storeys[0].tone ?? o.tone ?? TONE.buff,
          1 / 4,
          FOOT
        )
        if (storeys[0].band) this.band(d, 0, d.len, first - 0.24, first, 0.14, o.trim ?? TONE.cream)
      }
      if (!o.ghost) this.s.prism(foot, y0, y0 + 0.4)
    }
    for (let i = 0; i < n; i++) {
      const f = new Line(...p[i], ...p[(i + 1) % n])
      this.facade(f, first, list, o, 0, f.len, o.blank?.includes(i))
      this.crown(f, 0, f.len, top, o.crown ?? 'merlon', o.trim ?? TONE.cream, L.WHITE, 0, !o.ghost)
    }
    this.m.cap(p, top + 0.02, o.roof ?? L.CONCRETE, o.roofTone ?? TONE.grey, 1 / 4)
    if (!o.ghost) this.keep(p, y0, top)
    return top
  }

  /** A many-sided tower with a window on each face of each storey, eaves, and a fluted dome. */
  tower(
    x: number,
    z: number,
    r: number,
    y0: number,
    storeys: readonly Storey[],
    o: TowerOptions = {}
  ) {
    const n = o.sides ?? 8
    const p = ring(x, z, r, n, o.turn ?? Math.PI / n)
    const trim = o.trim ?? TONE.cream
    let y = y0
    for (const st of storeys) {
      for (let i = 0; i < n; i++) {
        const f = new Line(...p[i], ...p[(i + 1) % n])
        const w = st.win
        const open: Opening[] =
          w && (n <= 8 || i % 2 === 0)
            ? [
                {
                  s: f.len / 2,
                  w: Math.min(w.w, f.len * 0.66),
                  y: y + w.sill,
                  top: y + w.sill + w.h,
                  kind: w.kind ?? 'cusp',
                  fill: w.fill ?? 'shutter',
                  depth: w.depth ?? 0.22
                }
              ]
            : NO_OPENINGS
        this.wall(
          f,
          0,
          f.len,
          y,
          y + st.h,
          open,
          st.layer ?? o.layer ?? L.WHITE,
          st.tone ?? o.tone ?? TONE.buff,
          trim
        )
      }
      y += st.h
      const turn = o.turn ?? Math.PI / n
      if (st.band)
        this.m.lathe(
          x,
          y - 0.24,
          z,
          [
            [r, 0],
            [r * 1.0 + 0.16, 0.04],
            [r * 1.0 + 0.16, 0.22],
            [r, 0.24]
          ],
          n,
          L.WHITE,
          trim,
          0,
          turn
        )
      if (st.eave) this.skirt(x, y, z, r, st.eave, n, turn, trim)
    }
    this.keep(p, y0, y)
    this.m.cap(p, y + 0.01, L.WHITE, trim)
    if (o.dome !== null) this.dome(x, y, z, r * (o.domeScale ?? 0.96), o.dome ?? trim)
    return y
  }

  /** A sloping eave that runs all the way round a tower or pavilion. */
  skirt(
    x: number,
    y: number,
    z: number,
    r: number,
    depth: number,
    n: number,
    turn: number,
    tone: Rgb
  ) {
    this.m.lathe(
      x,
      y,
      z,
      [
        [r * 0.98, -0.3],
        [r + depth * 0.35, -0.24],
        [r + depth, -depth * 0.42 - 0.08],
        [r + depth, -depth * 0.42],
        [r * 0.98, 0.04]
      ],
      n,
      L.WHITE,
      tone,
      0,
      turn
    )
  }

  /** Drum, fluted dome, lotus cap, and finial. */
  dome(
    x: number,
    y: number,
    z: number,
    r: number,
    tone: Rgb,
    seg = r > 3 ? 24 : r > 1.6 ? 16 : 12,
    metal: Rgb = tone
  ) {
    const n = this.fine ? seg : 8
    this.m.lathe(
      x,
      y,
      z,
      [
        [r * 0.99, 0],
        [r * 0.99, r * 0.22],
        [r * 1.09, r * 0.27],
        [r * 0.96, r * 0.35]
      ],
      this.fine ? Math.min(12, n) : 8,
      L.WHITE,
      tone
    )
    const b = y + r * 0.34
    this.m.lathe(
      x,
      b,
      z,
      [
        [r * 0.96, 0],
        [r * 1.03, r * 0.28],
        [r * 0.95, r * 0.6],
        [r * 0.74, r * 0.87],
        [r * 0.44, r * 1.04],
        [r * 0.2, r * 1.12]
      ],
      n,
      L.WHITE,
      tone,
      this.fine ? 0.07 : 0
    )
    this.m.lathe(
      x,
      b + r * 1.08,
      z,
      [
        [r * 0.32, 0],
        [r * 0.07, r * 0.12],
        [r * 0.16, r * 0.24],
        [r * 0.05, r * 0.36],
        [r * 0.09, r * 0.44],
        [0.002, r * 0.66]
      ],
      this.fine ? 6 : 4,
      L.PAINT,
      metal
    )
  }

  /** The curved, ribbed roof on a rectangular plan, with a row of finials along its ridge. */
  bangla(
    x: number,
    y: number,
    z: number,
    hx: number,
    hz: number,
    h: number,
    a: number,
    tone: Rgb,
    metal: Rgb = tone
  ) {
    const c = Math.cos(a)
    const s = Math.sin(a)
    const per = this.fine ? 4 : 2
    const loop: Pair[] = []
    for (let e = 0; e < 4; e++)
      for (let i = 0; i < per; i++) {
        const t = (i / per) * 2 - 1
        const k = i % 2 ? 0.95 : 1
        loop.push(e === 0 ? [t, -k] : e === 1 ? [k, t] : e === 2 ? [-t, k] : [-k, -t])
      }
    const prof: Pair[] = [
      [1, 0],
      [1.03, 0.3],
      [0.88, 0.68],
      [0.5, 0.94],
      [0.12, 1]
    ]
    const { m } = this
    const n = loop.length
    const ridge = Math.max(0, hx - hz)
    const at = (j: number, i: number): V3 => {
      const [k, v] = prof[j]
      const [u, w] = loop[i % n]
      const px = u * (ridge + (hx - ridge) * k)
      const pz = w * hz * k
      return [x + px * c - pz * s, y + v * h, z + px * s + pz * c]
    }
    for (let j = 0; j < prof.length - 1; j++)
      for (let i = 0; i < n; i++) {
        const p = at(j, i)
        const q = at(j, i + 1)
        this.face(
          q,
          p,
          at(j + 1, i),
          at(j + 1, i + 1),
          [p[0] + q[0] - 2 * x, h, p[2] + q[2] - 2 * z],
          L.WHITE,
          i % 2 ? shade(tone, 0.9) : tone
        )
      }
    const top = prof.length - 1
    m.cap(
      Array.from({ length: n }, (_, i): Point => {
        const p = at(top, i)
        return [p[0], p[2]]
      }),
      y + h,
      L.WHITE,
      tone
    )
    const k = ridge > 0.5 ? 3 : 1
    for (let i = 0; i < k; i++) {
      const u = k === 1 ? 0 : (i - 1) * ridge
      this.finial(x + u * c, y + h, z + u * s, Math.min(0.42, hz * 0.22), metal)
    }
  }

  /** The kalash that tops a dome. */
  finial(x: number, y: number, z: number, r: number, tone: Rgb = TONE.brass) {
    this.m.lathe(
      x,
      y - r * 0.2,
      z,
      [
        [r * 0.9, 0],
        [r * 0.3, r * 0.4],
        [r * 0.6, r * 1.1],
        [r * 0.15, r * 1.7],
        [r * 0.32, r * 2.2],
        [0.002, r * 3.6]
      ],
      this.fine ? 5 : 3,
      L.PAINT,
      tone
    )
  }

  /** A round pillar with a base and capital. */
  pillar(
    x: number,
    y0: number,
    z: number,
    r: number,
    h: number,
    tone: Rgb,
    solid = true,
    layer: number = L.WHITE
  ) {
    if (this.fine && r < 0.16) {
      this.m.box(x, y0, z, r, h, r, 1, 0, layer, tone, 1, false)
      this.m.box(x, y0 + h - r * 3, z, r * 1.7, r * 3, r * 1.7, 1, 0, layer, tone, 1, false, true)
    } else if (this.fine)
      this.m.lathe(
        x,
        y0,
        z,
        [
          [r * 1.45, 0],
          [r * 1.45, r * 0.9],
          [r * 1.02, r * 1.3],
          [r * 0.86, h - r * 2.4],
          [r * 1.4, h - r * 0.9],
          [r * 1.4, h]
        ],
        6,
        layer,
        tone
      )
    else this.m.box(x, y0, z, r, h, r, 1, 0, layer, tone, 1, false)
    if (solid) this.s.box(x, y0, z, r * 1.2, h, r * 1.2, 1, 0)
  }

  /**
   * An open row of arches on pillars. The wall above the arches is solid stone of the given thickness.
   * o is the outer face. Players can walk between the pillars.
   */
  arcade(
    f: Line,
    s0: number,
    s1: number,
    y0: number,
    y1: number,
    n: number,
    o: number,
    thick: number,
    tone: Rgb,
    opt: {
      r?: number
      kind?: ArchKind
      layer?: number
      crown?: number
      rail?: number
      solid?: boolean
      /** Skips inner faces when a wall stands right behind. */
      single?: boolean
      /** Skips the last pillar when the next arcade starts on it. */
      loop?: boolean
    } = {}
  ) {
    const layer = opt.layer ?? L.WHITE
    const r = opt.r ?? Math.max(0.12, thick * 0.4)
    const step = (s1 - s0) / n
    const w = step - r * 1.6
    const top = y1 - (opt.crown ?? 0.35)
    const kind = opt.kind ?? 'cusp'
    const rise = Math.min(w * 0.55, (top - y0) * 0.38)
    const spring = top - rise
    const curve = archCurve(w, rise, kind, this.fine)
    const out: V3 = [f.dz, 0, -f.dx]
    const back: V3 = [-f.dz, 0, f.dx]
    for (let i = 0; i < (opt.loop ? n : n + 1); i++) {
      const [x, z] = f.flat(s0 + step * i, o - thick / 2)
      this.pillar(x, y0, z, r, spring - y0, tone, opt.solid !== false)
    }
    for (let i = 0; i < n; i++) {
      const c = s0 + step * (i + 0.5)
      const pts: Pair[] = [[-step / 2, 0], ...curve, [step / 2, 0]]
      for (let k = 0; k < pts.length - 1; k++) {
        const [xa, ya] = pts[k]
        const [xb, yb] = pts[k + 1]
        for (const [d, h] of opt.single
          ? [[o, out] as const]
          : ([
              [o, out],
              [o - thick, back]
            ] as const))
          this.face(
            f.at(c + xa, spring + ya, d),
            f.at(c + xb, spring + yb, d),
            f.at(c + xb, y1, d),
            f.at(c + xa, y1, d),
            h,
            layer,
            tone
          )
        this.face(
          f.at(c + xa, spring + ya, o),
          f.at(c + xb, spring + yb, o),
          f.at(c + xb, spring + yb, o - thick),
          f.at(c + xa, spring + ya, o - thick),
          [0, -1, 0],
          layer,
          tone,
          1 / 3,
          SOFFIT
        )
      }
      if (opt.rail) {
        this.bar(
          f,
          c - w / 2,
          c + w / 2,
          y0,
          y0 + opt.rail,
          o - thick / 2 - 0.07,
          o - thick / 2 + 0.07,
          L.WHITE,
          shade(tone, 0.94),
          false
        )
      }
    }
    for (const [s, d] of [
      [s0, -1],
      [s1, 1]
    ])
      this.face(
        f.at(s, spring, o),
        f.at(s, spring, o - thick),
        f.at(s, y1, o - thick),
        f.at(s, y1, o),
        [f.dx * d, 0, f.dz * d],
        layer,
        tone
      )
    if (opt.rail && opt.solid !== false)
      this.block(f, s0, s1, y0, y0 + opt.rail, o - thick / 2 - 0.1, o - thick / 2 + 0.1)
  }

  /**
   * A projecting balcony on stepped corbels: slab, railing, pillars, arches, eave, and a domed or curved roof.
   * y is its floor. bays is the number of arches across the front.
   */
  jharokha(
    f: Line,
    s: number,
    y: number,
    w: number,
    h: number,
    depth: number,
    tone: Rgb,
    opt: {
      bays?: number
      roof?: 'dome' | 'bangla' | 'flat'
      tip?: Rgb
      back?: Fill
      roofTone?: Rgb
    } = {}
  ) {
    const s0 = s - w / 2
    const s1 = s + w / 2
    const { fine } = this
    // Stepped corbel below the floor.
    const steps = fine ? 3 : 1
    for (let i = 0; i < steps; i++) {
      const k = (i + 1) / steps
      const e = (1 - k) * w * 0.28
      this.bar(
        f,
        s0 + e,
        s1 - e,
        y - 0.18 - (steps - i) * 0.32,
        y - 0.18 - (steps - i - 1) * 0.32,
        -0.05,
        depth * k * 0.92,
        L.WHITE,
        shade(tone, 0.94)
      )
    }
    this.bar(f, s0 - 0.08, s1 + 0.08, y - 0.18, y, -0.05, depth + 0.08, L.WHITE, tone)
    const bays = opt.bays ?? 3
    const left = new Line(...f.flat(s0, 0), ...f.flat(s0, depth))
    const right = new Line(...f.flat(s1, depth), ...f.flat(s1, 0))
    const front = f.part(s0, s1, depth)
    if (fine) {
      this.arcade(front, 0.1, w - 0.1, y, y + h, bays, 0, 0.16, tone, {
        r: 0.075,
        rail: 0.72,
        crown: 0.25,
        solid: false,
        single: true
      })
      const side = Math.max(1, Math.round(depth / 1.5))
      this.arcade(left, 0, depth - 0.1, y, y + h, side, 0, 0.14, tone, {
        r: 0.06,
        rail: 0.72,
        crown: 0.25,
        solid: false,
        single: true,
        loop: true
      })
      this.arcade(right, 0.1, depth, y, y + h, side, 0, 0.14, tone, {
        r: 0.06,
        rail: 0.72,
        crown: 0.25,
        solid: false,
        single: true,
        loop: true
      })
      this.pane(f, s0, s1, y, y + h, 0.03, opt.back ?? 'dark')
    } else {
      this.bar(f, s0, s1, y, y + 0.72, 0, depth, L.WHITE, tone)
      this.panel(f, s0, s1, y + 0.72, y + h - 0.6, depth * 0.5, L.PAINT, TONE.dark)
      this.bar(f, s0, s1, y + h - 0.6, y + h, 0, depth, L.WHITE, tone)
    }
    const top = y + h
    const e = 0.55
    this.eave(front, 0, w, top + 0.12, e, tone, 0, 0, [e, e])
    this.eave(left, 0, depth, top + 0.12, e, tone, 0, 0, [0, e])
    this.eave(right, 0, depth, top + 0.12, e, tone, 0, 0, [e, 0])
    this.bar(f, s0, s1, top, top + 0.22, -0.02, depth, L.WHITE, tone, false)
    const [cx, cz] = f.flat(s, depth / 2)
    const rt = opt.roofTone ?? tone
    if (opt.roof === 'bangla' || (opt.roof === undefined && w > depth * 1.7))
      this.bangla(
        cx,
        top + 0.22,
        cz,
        w / 2,
        depth / 2 + 0.05,
        Math.min(1.5, w * 0.34),
        Math.atan2(f.dz, f.dx),
        rt,
        opt.tip ?? tone
      )
    else if (opt.roof !== 'flat')
      this.dome(cx, top + 0.2, cz, Math.min(w, depth) * 0.46, rt, 12, opt.tip ?? tone)
    this.block(f, s0, s1, y - 0.3, y + 0.8, 0, depth)
    this.keep([f.flat(s0), f.flat(s1), f.flat(s1, depth), f.flat(s0, depth)], y - 0.5, top, false)
  }

  /** An open domed pavilion with arches between its pillars. y is the floor it stands on. */
  chhatri(
    x: number,
    y: number,
    z: number,
    half: number,
    h: number,
    tone: Rgb,
    opt: {
      sides?: 4 | 6 | 8
      turn?: number
      roof?: 'dome' | 'bangla'
      dome?: Rgb
      tip?: Rgb
      plinth?: number
      solid?: boolean
      hz?: number
    } = {}
  ) {
    const n = opt.sides ?? 4
    const a = opt.turn ?? 0
    const plinth = opt.plinth ?? 0.25
    const p =
      n === 4
        ? turned(x, z, half, opt.hz ?? half, a)
        : ring(x, z, half / Math.cos(Math.PI / n), n, a + Math.PI / n)
    const foot = grow(p, 0.22)
    this.m.prism(foot, y, y + plinth, L.WHITE, tone)
    this.m.cap(foot, y + plinth, L.MARBLE, tone)
    if (opt.solid !== false) this.s.prism(eased(foot, OPEN), y, y + plinth)
    const b = y + plinth
    const t = Math.max(0.12, half * 0.09)
    for (let i = 0; i < n; i++) {
      const f = new Line(...p[i], ...p[(i + 1) % n])
      const bays = f.len > 3.4 ? 3 : 1
      if (this.fine)
        this.arcade(f, t * 0.5, f.len - t * 0.5, b, b + h, bays, 0, t, tone, {
          r: t * 0.55,
          solid: opt.solid,
          crown: 0.2,
          loop: true,
          single: half < 1.6 && n === 8
        })
      else {
        const [px, pz] = p[i]
        this.m.box(px, b, pz, t, h, t, f.dx, f.dz, L.WHITE, tone, 1, false)
        this.bar(f, 0, f.len, b + h * 0.72, b + h, -t, 0, L.WHITE, tone)
      }
      const e = Math.max(0.35, half * 0.38)
      const join = n === 4 ? 1 : Math.tan(Math.PI / n)
      this.eave(f, 0, f.len, b + h + 0.08, e, tone, 0, 0, [e * join, e * join])
    }
    this.m.prism(p, b + h, b + h + 0.3, L.WHITE, tone)
    this.m.cap(p, b + h + 0.3, L.WHITE, tone)
    // The ceiling hides the hollow dome from below.
    this.ceiling(p, b + h, tone)
    if (opt.roof === 'bangla')
      this.bangla(
        x,
        b + h + 0.28,
        z,
        half,
        opt.hz ?? half,
        half * 0.8,
        a,
        opt.dome ?? tone,
        opt.tip ?? tone
      )
    else
      this.dome(
        x,
        b + h + 0.24,
        z,
        Math.min(half, opt.hz ?? half) * (n === 4 ? 0.88 : 0.95),
        opt.dome ?? tone,
        undefined,
        opt.tip ?? opt.dome ?? tone
      )
  }

  /** A downward-facing convex polygon. */
  ceiling(p: readonly Point[], y: number, tone: Rgb, layer: number = L.WHITE) {
    const i = this.m.n
    for (const [x, z] of p) this.m.vert(x, y, z, 0, -1, 0, x / 3, z / 3, layer, tone, 175)
    for (let k = 1; k < p.length - 1; k++) this.m.tri(i, i + k, i + k + 1)
  }

  /** A walkable floor slab with sides. */
  slab(
    p: readonly Point[],
    y0: number,
    y1: number,
    layer: number,
    tone: Rgb,
    side: number = layer,
    sideTone = tone,
    uv = 1 / 3
  ) {
    this.m.prism(p, y0, y1, side, sideTone, 1 / 3)
    this.m.cap(p, y1, layer, tone, uv)
    this.s.prism(eased(p, OPEN), y0, y1)
  }

  /** Steps that climb from offset o0 at y0 to offset o1 at y1. Collision is a smooth ramp. */
  stairs(
    f: Line,
    s0: number,
    s1: number,
    o0: number,
    y0: number,
    o1: number,
    y1: number,
    tone: Rgb,
    layer: number = L.MARBLE,
    drop = 1
  ) {
    const n = this.fine
      ? Math.max(1, Math.round((y1 - y0) / 0.19))
      : Math.max(1, Math.round((y1 - y0) / 0.8))
    const d = Math.sign(o0 - o1) || 1
    const out: V3 = [f.dz * d, 0, -f.dx * d]
    for (let i = 0; i < n; i++) {
      const a = o0 + ((o1 - o0) * i) / n
      const b = o0 + ((o1 - o0) * (i + 1)) / n
      const ya = y0 + ((y1 - y0) * i) / n
      const yb = y0 + ((y1 - y0) * (i + 1)) / n
      this.face(
        f.at(s1, i ? ya : ya - drop, a),
        f.at(s0, i ? ya : ya - drop, a),
        f.at(s0, yb, a),
        f.at(s1, yb, a),
        out,
        layer,
        tone,
        1 / 3,
        RISER
      )
      this.face(
        f.at(s1, yb, a),
        f.at(s0, yb, a),
        f.at(s0, yb, b),
        f.at(s1, yb, b),
        [0, 1, 0],
        layer,
        tone
      )
      for (const [s, k] of [
        [s0, -1],
        [s1, 1]
      ])
        this.face(
          f.at(s, y0 - drop, a),
          f.at(s, y0 - drop, b),
          f.at(s, yb, b),
          f.at(s, yb, a),
          [f.dx * k, 0, f.dz * k],
          layer,
          tone
        )
    }
    this.s.quad(f.at(s0, y0, o0), f.at(s1, y0, o0), f.at(s1, y1, o1), f.at(s0, y1, o1))
    for (const s of [s0, s1])
      this.s.quad(f.at(s, y0 - drop, o0), f.at(s, y0, o0), f.at(s, y1, o1), f.at(s, y0 - drop, o1))
  }

  /** Lays paving or lawn on the ground, following the terrain triangles exactly. p must be convex. */
  drape(p: readonly Point[], layer: number, tone: Rgb, lift = 0.03, uv = 1 / 3) {
    const xs = p.map(q => q[0])
    const zs = p.map(q => q[1])
    const cell = 8
    const at = (x: number, z: number) => this.g(x, z)
    for (let cx = Math.floor(Math.min(...xs) / cell) * cell; cx < Math.max(...xs); cx += cell)
      for (let cz = Math.floor(Math.min(...zs) / cell) * cell; cz < Math.max(...zs); cz += cell) {
        let q = cut(p, 1, 0, cx)
        q = cut(q, -1, 0, -cx - cell)
        q = cut(q, 0, 1, cz)
        q = cut(q, 0, -1, -cz - cell)
        if (q.length < 3) continue
        for (let half = 0; half < 2; half++) {
          const t = half ? cut(q, -1, 1, cz - cx) : cut(q, 1, -1, cx - cz)
          if (t.length < 3) continue
          let area = 0
          for (let i = 0; i < t.length; i++) {
            const a = t[i]
            const b = t[(i + 1) % t.length]
            area += a[0] * b[1] - b[0] * a[1]
          }
          if (Math.abs(area) < 0.02) continue
          const h0 = at(cx + 0.001, cz + 0.001)
          const h2 = at(cx + cell - 0.001, cz + cell - 0.001)
          const h1 = half ? at(cx + 0.001, cz + cell - 0.001) : at(cx + cell - 0.001, cz + 0.001)
          const gx = (half ? h2 - h1 : h1 - h0) / cell
          const gz = (half ? h1 - h0 : h2 - h1) / cell
          const l = Math.hypot(gx, 1, gz)
          const s = this.m.n
          for (const [x, z] of t)
            this.m.vert(
              x,
              h0 + (x - cx) * gx + (z - cz) * gz + lift,
              z,
              -gx / l,
              1 / l,
              -gz / l,
              (x - this.x) * uv,
              -(z - this.z) * uv,
              layer,
              tone
            )
          for (let i = 1; i < t.length - 1; i++)
            if (area > 0) this.m.tri(s, s + i + 1, s + i)
            else this.m.tri(s, s + i, s + i + 1)
        }
      }
  }

  /** A soft tube through points of [x, y, z, radius], for trunks, legs, and necks. squash flattens it sideways. */
  limb(
    p: readonly (readonly [number, number, number, number])[],
    tone: Rgb,
    seg = 8,
    layer: number = L.MARBLE,
    squash = 1
  ) {
    const { m } = this
    const n = this.fine ? seg : 5
    const start = m.n
    for (let j = 0; j < p.length; j++) {
      const a = p[Math.max(0, j - 1)]
      const b = p[Math.min(p.length - 1, j + 1)]
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const dz = b[2] - a[2]
      const l = Math.hypot(dx, dy, dz) || 1
      // Pick a side vector that stays steady along mostly vertical or mostly level limbs.
      let sx = -dz
      let sz = dx
      let sl = Math.hypot(sx, sz)
      if (sl < 0.15 * l) {
        const q = p[p.length - 1]
        sx = -(q[2] - p[0][2])
        sz = q[0] - p[0][0]
        sl = Math.hypot(sx, sz)
        if (sl < 1e-3) {
          sx = 1
          sz = 0
          sl = 1
        }
      }
      sx /= sl
      sz /= sl
      const ux = (dy * sz) / l
      const uy = (dz * sx - dx * sz) / l
      const uz = (-dy * sx) / l
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * Math.PI * 2
        const c = Math.cos(t) * squash
        const s = Math.sin(t)
        const nx = sx * c + ux * s
        const ny = uy * s
        const nz = sz * c + uz * s
        m.vert(
          p[j][0] + nx * p[j][3],
          p[j][1] + ny * p[j][3],
          p[j][2] + nz * p[j][3],
          nx,
          ny,
          nz,
          (i / n) * 2,
          j * 0.4,
          layer,
          tone
        )
      }
    }
    for (let j = 0; j < p.length - 1; j++)
      for (let i = 0; i < n; i++) {
        const a = start + j * (n + 1) + i
        const b = a + n + 1
        m.tri(a, a + 1, b)
        m.tri(a + 1, b + 1, b)
      }
  }

  /** A caparisoned stone elephant facing heading h, with its feet at y. size is its shoulder height. */
  elephant(
    x: number,
    y: number,
    z: number,
    h: number,
    size: number,
    tone: Rgb,
    opt: { trunkUp?: boolean; howdah?: Rgb | null; solid?: boolean; layer?: number } = {}
  ) {
    const k = size / 2.6
    const fx = Math.sin(h)
    const fz = Math.cos(h)
    const layer = opt.layer ?? L.MARBLE
    // Local axes: a forward, b to the elephant's left, c up.
    const at = (a: number, b: number, c: number, r: number): [number, number, number, number] => [
      x + (fx * a + fz * b) * k,
      y + c * k,
      z + (fz * a - fx * b) * k,
      r * k
    ]
    const limb = (p: [number, number, number, number][], seg = 8, squash = 1) =>
      this.limb(p, tone, seg, layer, squash)
    limb(
      [
        at(-1.75, 0, 1.55, 0.05),
        at(-1.6, 0, 1.62, 0.62),
        at(-1.1, 0, 1.72, 0.9),
        at(-0.3, 0, 1.75, 0.98),
        at(0.5, 0, 1.78, 0.9),
        at(1.05, 0, 1.9, 0.62),
        at(1.2, 0, 2.0, 0.4)
      ],
      10
    )
    limb(
      [
        at(0.85, 0, 2.25, 0.05),
        at(1.0, 0, 2.3, 0.52),
        at(1.4, 0, 2.38, 0.66),
        at(1.8, 0, 2.2, 0.48),
        at(2.0, 0, 2.0, 0.3)
      ],
      9
    )
    limb(
      opt.trunkUp
        ? [
            at(1.85, 0, 2.05, 0.3),
            at(2.3, 0, 1.75, 0.24),
            at(2.7, 0, 1.95, 0.18),
            at(2.85, 0, 2.5, 0.14),
            at(2.7, 0, 3.0, 0.11),
            at(2.45, 0, 3.15, 0.07)
          ]
        : [
            at(1.85, 0, 2.05, 0.3),
            at(2.15, 0, 1.6, 0.25),
            at(2.22, 0, 1.05, 0.19),
            at(2.2, 0, 0.55, 0.14),
            at(2.35, 0, 0.25, 0.1),
            at(2.55, 0, 0.3, 0.06)
          ],
      7
    )
    for (const b of [-1, 1]) {
      for (const a of [-1.25, 0.72])
        limb(
          [
            at(a, b * 0.48, 1.4, 0.42),
            at(a + 0.05, b * 0.5, 0.8, 0.31),
            at(a, b * 0.5, 0.25, 0.28),
            at(a, b * 0.5, 0, 0.33)
          ],
          7
        )
      limb(
        [
          at(1.9, b * 0.28, 1.85, 0.1),
          at(2.35, b * 0.36, 1.6, 0.08),
          at(2.75, b * 0.34, 1.75, 0.02)
        ],
        5
      )
      // Ears are thin fans behind the head.
      const e = [
        at(1.2, b * 0.6, 2.75, 0),
        at(0.75, b * 1.05, 2.6, 0),
        at(0.7, b * 1.1, 1.9, 0),
        at(1.15, b * 0.7, 1.55, 0)
      ].map(q => [q[0], q[1], q[2]] as V3)
      this.face(e[0], e[1], e[2], e[3], [fx, 0, fz], layer, tone)
      this.face(e[0], e[1], e[2], e[3], [-fx, 0, -fz], layer, tone)
    }
    if (opt.howdah !== null) {
      const c = opt.howdah ?? tone
      this.m.box(
        x - fx * 0.35 * k,
        y + 1.75 * k,
        z - fz * 0.35 * k,
        1.03 * k,
        0.86 * k,
        0.75 * k,
        fz,
        -fx,
        layer,
        shade(c, 0.93),
        1
      )
      this.m.box(
        x - fx * 0.35 * k,
        y + 2.6 * k,
        z - fz * 0.35 * k,
        0.5 * k,
        0.22 * k,
        0.5 * k,
        fz,
        -fx,
        layer,
        c,
        1
      )
    }
    if (opt.solid !== false)
      this.s.box(x + fx * 0.1 * k, y, z + fz * 0.1 * k, 0.8 * k, 2.7 * k, 1.8 * k, fz, -fx)
  }

  /** Stacks scaled copies of one convex or star-shaped outline. rings lists [scale, height] pairs, bottom to top. */
  loft(
    plan: readonly Point[],
    x: number,
    z: number,
    y: number,
    rings: readonly Pair[],
    layer: number,
    tone: Rgb,
    top = true,
    uv = 1 / 3
  ) {
    const n = plan.length
    const at = (i: number, j: number): V3 => {
      const [px, pz] = plan[i % n]
      const [k, h] = rings[j]
      return [x + (px - x) * k, y + h, z + (pz - z) * k]
    }
    for (let j = 0; j < rings.length - 1; j++)
      for (let i = 0; i < n; i++) {
        const a = plan[i]
        const b = plan[(i + 1) % n]
        const flat =
          rings[j + 1][1] - rings[j][1] < 0.001 ? (rings[j + 1][0] < rings[j][0] ? 1 : -1) * 1e3 : 0
        this.face(
          at(i + 1, j),
          at(i, j),
          at(i, j + 1),
          at(i + 1, j + 1),
          [b[1] - a[1], flat, a[0] - b[0]],
          layer,
          tone,
          uv
        )
      }
    if (top) {
      const last = rings[rings.length - 1]
      this.m.cap(
        plan.map(([px, pz]): Point => [x + (px - x) * last[0], z + (pz - z) * last[0]]),
        y + last[1],
        layer,
        tone
      )
    }
  }

  /** Broad steps that run all the way round a convex platform and down into the water or onto lower ground. */
  ghat(
    p: readonly Point[],
    y: number,
    foot: number,
    layer: number,
    tone: Rgb,
    tread = 0.4,
    /** Leaves the middle open, for steps round a pond. */
    open = false
  ) {
    const n = Math.max(1, Math.round((y - foot) / (this.fine ? 0.2 : 0.7)))
    const h = (y - foot) / n
    const run = (tread * (y - foot)) / 0.2 / n
    if (!open) this.m.cap(p, y, L.PAVER, tone, 1 / 4)
    let inner = [...p]
    for (let i = 0; i < n; i++) {
      const top = y - h * i
      const outer = grow(p, run * (i + 1))
      for (let e = 0; e < p.length; e++) {
        const q = (e + 1) % p.length
        const a = inner[e]
        const b = inner[q]
        const out: V3 = [b[1] - a[1], 0, a[0] - b[0]]
        this.face(
          [b[0], top - h, b[1]],
          [a[0], top - h, a[1]],
          [a[0], top, a[1]],
          [b[0], top, b[1]],
          out,
          layer,
          tone,
          1 / 3,
          RISER
        )
        this.face(
          [a[0], top - h, a[1]],
          [b[0], top - h, b[1]],
          [outer[q][0], top - h, outer[q][1]],
          [outer[e][0], top - h, outer[e][1]],
          [0, 1, 0],
          layer,
          tone
        )
      }
      inner = outer
    }
    this.m.prism(inner, foot - 3, foot, layer, tone)
    if (!open) this.s.prism(p, foot - 1, y)
    for (let e = 0; e < p.length; e++) {
      const q = (e + 1) % p.length
      this.s.quad(
        [p[e][0], y, p[e][1]],
        [p[q][0], y, p[q][1]],
        [inner[q][0], foot, inner[q][1]],
        [inner[e][0], foot, inner[e][1]]
      )
    }
  }

  /** A cast-iron garden lamp with a glass lantern. */
  lamp(x: number, z: number, h = 3.4, y = this.g(x, z)) {
    this.m.lathe(
      x,
      y,
      z,
      [
        [0.2, 0],
        [0.2, 0.25],
        [0.08, 0.5],
        [0.055, h * 0.55],
        [0.05, h],
        [0.14, h + 0.05]
      ],
      6,
      L.PAINT,
      TONE.iron
    )
    this.m.lathe(
      x,
      y + h,
      z,
      [
        [0.12, 0],
        [0.22, 0.38],
        [0.26, 0.42],
        [0.05, 0.62],
        [0.002, 0.74]
      ],
      6,
      L.PAINT,
      hex('#f4e6bf')
    )
    this.lamps.push(x, y + h + 0.4, z)
    this.s.box(x, y, z, 0.12, h, 0.12, 1, 0)
  }

  /** A clipped hedge or planter box. */
  hedge(x: number, z: number, hx: number, hz: number, h: number, a = 0, y = this.g(x, z)) {
    this.m.box(
      x,
      y - 0.1,
      z,
      hx,
      h + 0.1,
      hz,
      Math.cos(a),
      Math.sin(a),
      L.LUSH,
      hex('#8fb060'),
      1 / 1.5
    )
    this.s.box(x, y - 0.1, z, hx, h, hz, Math.cos(a), Math.sin(a))
  }

  /**
   * A running fountain: a plume of height h, and arcs streams that fall in a ring of radius r.
   * The tips move with the wind, so the water never stands still.
   */
  jet(x: number, y: number, z: number, h: number, r = 0, arcs = 0) {
    const { m } = this
    const spray: Rgb = [222, 236, 244]
    const ribbon = (p: V3[], w: number, dx: number, dz: number) => {
      for (const side of [1, -1]) {
        const i = m.n
        p.forEach(([a, b, c], k) => {
          const t = k / (p.length - 1)
          const half = w * (0.35 + Math.sin(t * Math.PI) * 0.65)
          for (const e of [-half, half])
            m.vert(
              a + dx * e,
              b,
              c + dz * e,
              -dz * side,
              0.4,
              dx * side,
              t,
              e,
              L.WHITE,
              spray,
              255,
              t * 120
            )
        })
        for (let k = 0; k + 1 < p.length; k++) {
          const [a, b, c, d] = [i + k * 2, i + k * 2 + 1, i + k * 2 + 2, i + k * 2 + 3]
          if (side > 0) {
            m.tri(a, b, c)
            m.tri(b, d, c)
          } else {
            m.tri(a, c, b)
            m.tri(b, c, d)
          }
        }
      }
    }
    // The plume is a sheaf of thin streams that part at the top and fall back beside it.
    const threads = this.fine ? 7 : 3
    for (let i = 0; i < threads; i++) {
      const a = i * 2.4
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const lean = h * (0.03 + (i % 3) * 0.025)
      const tall = h * (1 - (i % 4) * 0.09)
      const path = [0, 0.3, 0.62, 0.85, 1, 1.12, 1.3].map(
        (t): V3 => [x + c * lean * t, y + tall * t * (2 - t), z + s * lean * t]
      )
      ribbon(path, 0.012 + h * 0.005, -s, c)
    }
    const n = this.fine ? arcs : Math.ceil(arcs / 2)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const path = [0, 0.2, 0.45, 0.7, 0.88, 1].map(
        (t): V3 => [x + c * r * t, y + h * 0.8 * 4 * t * (1 - t), z + s * r * t]
      )
      ribbon(path, 0.035 + h * 0.008, -s, c)
    }
  }

  /** A pennant on a pole. */
  flag(x: number, y: number, z: number, h: number, tone: Rgb) {
    this.m.tube(x, y, z, 0.05, 0.03, h, 5, L.PAINT, TONE.pale)
    const { m } = this
    const i = m.n
    for (const [o, v, s] of [
      [0, 0, 0],
      [0, -0.8, 0],
      [1.5, -0.45, 255]
    ])
      for (const k of [1, -1]) m.vert(x + o, y + h + v, z, 0, 0, k, o, v, L.PAINT, tone, 255, s)
    m.tri(i, i + 4, i + 2)
    m.tri(i + 1, i + 3, i + 5)
  }
}

const FULL = [255, 255, 255, 255]
const JAMB = [235, 150, 150, 235]
const SILL = [255, 255, 170, 170]
const SOFFIT = [205, 205, 135, 135]
const UNDER = [130, 130, 185, 185]
const FOOT = [185, 185, 255, 255]
const RISER = [205, 205, 235, 235]
const NO_OPENINGS: Opening[] = []

/**
 * What stands at the back of each kind of opening: texture layer, tint, and the part of the texture to show.
 * The haveli and office layers carry a glow mask, so these openings light up at night.
 */
const FILLS: Record<Fill, readonly [number, Rgb, readonly [number, number, number, number]]> = {
  dark: [L.HV_ARCADE, hex('#ffffff'), [0.375, 0.28, 0.625, 0.8]],
  shutter: [L.HV_WIN, hex('#ffffff'), [0.33, 0.23, 0.67, 0.76]],
  green: [L.HV_WIN_SHUT, hex('#ffffff'), [0.33, 0.23, 0.67, 0.76]],
  glass: [L.OF_GLASS, hex('#e9f1f2'), [0, 0.17, 1, 1]],
  jali: [L.LATTICE, hex('#ffffff'), [0, 0, 0.6, 0.6]],
  door: [L.WOOD, hex('#c98d5c'), [0, 0, 1, 1]],
  white: [L.WHITE, TONE.pale, [0, 0, 1, 1]],
  open: [L.PAINT, hex('#3a312a'), [0, 0, 0.1, 0.1]]
}

/** Keeps the part of a polygon where nx*x + nz*z >= d. */
function cut(p: readonly Point[], nx: number, nz: number, d: number): Point[] {
  const out: Point[] = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i]
    const b = p[(i + 1) % p.length]
    const da = nx * a[0] + nz * a[1] - d
    const db = nx * b[0] + nz * b[1] - d
    if (da >= 0) out.push(a)
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db)
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}
