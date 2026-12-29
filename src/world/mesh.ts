import type { Point } from './data'
import { L } from './layers'

/** Raw buffers for one draw call. Positions are relative to the mesh origin. */
export interface MeshData {
  pos: Float32Array
  nrm: Int8Array
  uv: Float32Array
  /** sRGB tint in rgb, ambient shade in a. */
  tint: Uint8Array
  /**
   * Texture layer, glow seed, wind sway, and half the thickness of a wire or thin bar in mm, plus SOFT for what may
   * open up in front of the lens. Terrain stores four material weights here instead.
   */
  meta: Uint8Array
  index: Uint32Array
  /** The same index in 16 bits, when a worker has packed a small mesh. */
  short?: Uint16Array
  /** Centre x, y, z and radius, when a worker has already measured them. */
  sphere?: [number, number, number, number]
  /** Lowest corner, then highest corner, measured with the sphere. */
  box?: [number, number, number, number, number, number]
  /** What each step of the index adds, largest first, in square metres: a triangle size or a footprint. */
  sizes?: Float32Array
  /** How much of the index draws every step down to the one at the same place in sizes. */
  ends?: Uint32Array
  /** Blocks of the index that draw one patch each, as start, count, centre x, y, z, and radius. Lets the renderer skip what is out of view. */
  patches?: Float32Array
  /** Indices of each patch that hold its large triangles. The rest are details too small to see from afar. */
  core?: Uint32Array
}

/** Added to the last value of meta for a vertex that stands free of the ground and of every house. */
export const SOFT = 128

export type Rgb = readonly [number, number, number]

/** Parses #rrggbb into 0-255 channels. */
export const hex = (c: string): Rgb => [
  Number.parseInt(c.slice(1, 3), 16),
  Number.parseInt(c.slice(3, 5), 16),
  Number.parseInt(c.slice(5, 7), 16)
]

export const WHITE: Rgb = [255, 255, 255]
export const shade = (c: Rgb, k: number): Rgb => [
  Math.min(255, c[0] * k),
  Math.min(255, c[1] * k),
  Math.min(255, c[2] * k)
]

/** Appends textured shapes into growable buffers. All builder methods take world coordinates. */
export class MeshBuilder {
  private pos = new Float32Array(3 * 4096)
  private nrm = new Int8Array(4 * 4096)
  private uvs = new Float32Array(2 * 4096)
  private tint = new Uint8Array(4 * 4096)
  private meta = new Uint8Array(4 * 4096)
  private index = new Uint32Array(3 * 8192)
  n = 0
  private ni = 0
  /** How many index entries the mesh holds so far. */
  get filled() {
    return this.ni
  }
  /** Glow seed written to new vertices, so each building lights different windows. */
  seed = 0
  /** Half the thickness in mm of the wire or bar being built, or 0 for anything solid. */
  thin = 0

  constructor(
    readonly ox: number,
    readonly oz: number
  ) {}

  private grow() {
    const f = <T extends Float32Array | Int8Array | Uint8Array>(a: T) => {
      const b = new (a.constructor as new (n: number) => T)(a.length * 2)
      b.set(a as never)
      return b
    }
    this.pos = f(this.pos)
    this.nrm = f(this.nrm)
    this.uvs = f(this.uvs)
    this.tint = f(this.tint)
    this.meta = f(this.meta)
  }

  vert(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    layer: number,
    c: Rgb,
    ao = 255,
    sway = 0
  ) {
    if ((this.n + 1) * 3 > this.pos.length) this.grow()
    const i = this.n++
    this.pos[i * 3] = x - this.ox
    this.pos[i * 3 + 1] = y
    this.pos[i * 3 + 2] = z - this.oz
    this.nrm[i * 4] = nx * 127
    this.nrm[i * 4 + 1] = ny * 127
    this.nrm[i * 4 + 2] = nz * 127
    this.uvs[i * 2] = u
    this.uvs[i * 2 + 1] = v
    this.tint[i * 4] = c[0]
    this.tint[i * 4 + 1] = c[1]
    this.tint[i * 4 + 2] = c[2]
    this.tint[i * 4 + 3] = ao
    this.meta[i * 4] = layer
    this.meta[i * 4 + 1] = this.seed
    this.meta[i * 4 + 2] = sway
    this.meta[i * 4 + 3] = this.thin
    return i
  }

  /** Writes a terrain vertex, whose meta holds blend weights for dirt, green, rock, and paving. */
  ground(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    c: Rgb,
    w: readonly number[]
  ) {
    const i = this.vert(x, y, z, nx, ny, nz, x, z, 0, c)
    for (let k = 0; k < 4; k++) this.meta[i * 4 + k] = w[k]
    return i
  }

  tri(a: number, b: number, c: number) {
    if (this.ni + 3 > this.index.length) {
      const g = new Uint32Array(this.index.length * 2)
      g.set(this.index)
      this.index = g
    }
    this.index[this.ni++] = a
    this.index[this.ni++] = b
    this.index[this.ni++] = c
  }

  /** A flat quad given counter-clockwise corners seen from its front. */
  quad(
    p: readonly (readonly [number, number, number])[],
    uv: readonly (readonly [number, number])[],
    layer: number,
    c: Rgb,
    ao: readonly number[] = FULL
  ) {
    const [a, b, , d] = p
    const ux = b[0] - a[0]
    const uy = b[1] - a[1]
    const uz = b[2] - a[2]
    const vx = d[0] - a[0]
    const vy = d[1] - a[1]
    const vz = d[2] - a[2]
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l
    ny /= l
    nz /= l
    const i = this.n
    for (let k = 0; k < 4; k++)
      this.vert(p[k][0], p[k][1], p[k][2], nx, ny, nz, uv[k][0], uv[k][1], layer, c, ao[k])
    this.tri(i, i + 1, i + 2)
    this.tri(i, i + 2, i + 3)
  }

  /**
   * A vertical wall from corner A to corner B of an outline wound like Building.pts.
   * u runs left to right as seen from outside, so signs and doors read correctly.
   */
  wall(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    y0: number,
    y1: number,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    layer: number,
    c: Rgb,
    aoLow = 255
  ) {
    this.quad(
      [
        [bx, y0, bz],
        [ax, y0, az],
        [ax, y1, az],
        [bx, y1, bz]
      ],
      [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1]
      ],
      layer,
      c,
      aoLow === 255 ? FULL : [aoLow, aoLow, 255, 255]
    )
  }

  /** An upright box turned by a direction vector (dx, dz) that points along its x half-size. */
  box(
    cx: number,
    y0: number,
    cz: number,
    hx: number,
    h: number,
    hz: number,
    dx: number,
    dz: number,
    layer: number,
    c: Rgb,
    uv = 1 / 3,
    top = true,
    bottom = false
  ) {
    const p: Point[] = [
      [cx - dx * hx + dz * hz, cz - dz * hx - dx * hz],
      [cx + dx * hx + dz * hz, cz + dz * hx - dx * hz],
      [cx + dx * hx - dz * hz, cz + dz * hx + dx * hz],
      [cx - dx * hx - dz * hz, cz - dz * hx + dx * hz]
    ]
    for (let i = 0; i < 4; i++) {
      const a = p[i]
      const b = p[(i + 1) % 4]
      const l = (i % 2 ? hz : hx) * 2
      this.wall(a[0], a[1], b[0], b[1], y0, y0 + h, 0, l * uv, 0, h * uv, layer, c)
    }
    if (top)
      this.quad(
        [
          [p[3][0], y0 + h, p[3][1]],
          [p[2][0], y0 + h, p[2][1]],
          [p[1][0], y0 + h, p[1][1]],
          [p[0][0], y0 + h, p[0][1]]
        ],
        [
          [0, 0],
          [hx * 2 * uv, 0],
          [hx * 2 * uv, hz * 2 * uv],
          [0, hz * 2 * uv]
        ],
        layer,
        c
      )
    if (bottom)
      this.quad(
        [
          [p[0][0], y0, p[0][1]],
          [p[1][0], y0, p[1][1]],
          [p[2][0], y0, p[2][1]],
          [p[3][0], y0, p[3][1]]
        ],
        [
          [0, 0],
          [hx * 2 * uv, 0],
          [hx * 2 * uv, hz * 2 * uv],
          [0, hz * 2 * uv]
        ],
        layer,
        c,
        [150, 150, 150, 150]
      )
  }

  /** A flat horizontal polygon. */
  cap(pts: readonly Point[], y: number, layer: number, c: Rgb, uv = 1 / 3, ao = 255) {
    const i = this.n
    for (const [x, z] of pts) this.vert(x, y, z, 0, 1, 0, x * uv, -z * uv, layer, c, ao)
    for (const [a, b, d] of triangulate(pts)) this.tri(i + a, i + d, i + b)
  }

  /** Straight walls around an outline. */
  prism(
    pts: readonly Point[],
    y0: number,
    y1: number,
    layer: number,
    c: Rgb,
    uv = 1 / 3,
    aoLow = 255
  ) {
    let u = 0
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      this.wall(a[0], a[1], b[0], b[1], y0, y1, u, u + l * uv, 0, (y1 - y0) * uv, layer, c, aoLow)
      u += l * uv
    }
  }

  /**
   * A surface of revolution from [radius, height] pairs listed bottom to top.
   * ribs pinches every second meridian, for the fluted domes of Mewar.
   */
  lathe(
    cx: number,
    y: number,
    cz: number,
    profile: readonly (readonly [number, number])[],
    seg: number,
    layer: number,
    c: Rgb,
    ribs = 0,
    turn = 0
  ) {
    const start = this.n
    for (let j = 0; j < profile.length; j++) {
      const [r, h] = profile[j]
      const p = profile[Math.max(0, j - 1)]
      const q = profile[Math.min(profile.length - 1, j + 1)]
      const tr = q[0] - p[0]
      const th = q[1] - p[1]
      const tl = Math.hypot(tr, th) || 1
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2 + turn
        const k = ribs && i % 2 ? 1 - ribs : 1
        const x = Math.cos(a)
        const z = Math.sin(a)
        this.vert(
          cx + x * r * k,
          y + h,
          cz + z * r * k,
          (x * th) / tl,
          -tr / tl,
          (z * th) / tl,
          (i / seg) * 4,
          h / 3,
          layer,
          ribs && i % 2 ? shade(c, 0.78) : c
        )
      }
    }
    for (let j = 0; j < profile.length - 1; j++)
      for (let i = 0; i < seg; i++) {
        const a = start + j * (seg + 1) + i
        const b = a + seg + 1
        // Rings that close to a point need one triangle per side, not two.
        if (profile[j][0] > 0.01) this.tri(a, b, a + 1)
        if (profile[j + 1][0] > 0.01) this.tri(a + 1, b, b + 1)
      }
  }

  /** The fluted onion dome with a gilded finial that tops Udaipur's palaces and chhatris. */
  dome(
    cx: number,
    y: number,
    cz: number,
    r: number,
    c: Rgb,
    seg = 16,
    finial = true,
    layer: number = L.WHITE
  ) {
    this.lathe(
      cx,
      y,
      cz,
      [
        [r * 1.02, 0],
        [r * 1.05, r * 0.22],
        [r * 0.98, r * 0.5],
        [r * 0.78, r * 0.78],
        [r * 0.46, r * 0.99],
        [r * 0.16, r * 1.1],
        [0.001, r * 1.13]
      ],
      seg,
      layer,
      c,
      seg >= 12 ? 0.09 : 0
    )
    if (finial && r < 1.2)
      this.lathe(
        cx,
        y + r * 1.08,
        cz,
        [
          [r * 0.17, 0],
          [r * 0.08, r * 0.22],
          [0.001, r * 0.55]
        ],
        4,
        L.PAINT,
        GOLD
      )
    else if (finial)
      this.lathe(
        cx,
        y + r * 1.08,
        cz,
        [
          [r * 0.16, 0],
          [r * 0.2, r * 0.06],
          [r * 0.05, r * 0.14],
          [r * 0.11, r * 0.24],
          [r * 0.03, r * 0.34],
          [0.001, r * 0.55]
        ],
        6,
        L.PAINT,
        GOLD
      )
  }

  /** An open pavilion: posts, a sloping eave, and a dome. */
  chhatri(
    cx: number,
    y: number,
    cz: number,
    half: number,
    h: number,
    dx: number,
    dz: number,
    c: Rgb,
    sides: 4 | 8 = 4,
    seg = 16
  ) {
    const n = sides
    const r = sides === 4 ? half * Math.SQRT2 : half * 1.08
    const base = Math.atan2(dz, dx) + Math.PI / n
    const pw = Math.max(0.09, half * 0.1)
    this.lathe(
      cx,
      y,
      cz,
      [
        [r * 1.12, 0],
        [r * 1.12, 0.18],
        [0.001, 0.18]
      ],
      n,
      L.ASHLAR,
      c,
      0,
      base
    )
    for (let i = 0; i < n; i++) {
      const a = base + (i / n) * Math.PI * 2
      this.box(
        cx + Math.cos(a) * r * 0.92,
        y + 0.18,
        cz + Math.sin(a) * r * 0.92,
        pw,
        h - 0.18,
        pw,
        Math.cos(a),
        Math.sin(a),
        L.WHITE,
        c,
        1,
        false
      )
    }
    this.lathe(
      cx,
      y + h,
      cz,
      [
        [r * 0.9, -0.22],
        [r * 1.0, 0],
        [r * 1.42, -0.12],
        [r * 1.42, -0.05],
        [r * 0.95, 0.2],
        [r * 0.9, 0.36],
        [0.001, 0.36]
      ],
      n,
      L.WHITE,
      c,
      0,
      base
    )
    this.dome(cx, y + h + 0.3, cz, half * 0.92, c, seg)
  }

  /** A cylinder without end caps, for poles, tanks, and trunks. */
  tube(
    cx: number,
    y0: number,
    cz: number,
    r0: number,
    r1: number,
    h: number,
    seg: number,
    layer: number,
    c: Rgb
  ) {
    this.lathe(
      cx,
      y0,
      cz,
      [
        [r0, 0],
        [r1, h]
      ],
      seg,
      layer,
      c
    )
  }

  /** A thin square bar between two points, for wires, rails, and arms. */
  bar(
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    r: number,
    c: Rgb,
    layer: number = L.PAINT
  ) {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const dz = b[2] - a[2]
    const l = Math.hypot(dx, dy, dz) || 1
    let sx = -dz
    let sz = dx
    const sl = Math.hypot(sx, sz)
    if (sl < 1e-4) {
      sx = 1
      sz = 0
    } else {
      sx /= sl
      sz /= sl
    }
    const tx = (dy * sz) / l
    const ty = (dz * sx - dx * sz) / l
    const tz = (-dy * sx) / l
    const c4 = [
      [sx + tx, ty, sz + tz],
      [-sx + tx, ty, -sz + tz],
      [-sx - tx, -ty, -sz - tz],
      [sx - tx, -ty, sz - tz]
    ]
    const s = this.n
    this.thin = r < 0.06 ? r * 1000 : 0
    for (const e of [a, b])
      for (const k of c4)
        this.vert(
          e[0] + k[0] * r,
          e[1] + k[1] * r,
          e[2] + k[2] * r,
          k[0] * 0.7,
          k[1] * 0.7,
          k[2] * 0.7,
          0,
          0,
          layer,
          c
        )
    this.thin = 0
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.tri(s + i, s + j, s + 4 + i)
      this.tri(s + j, s + 4 + j, s + 4 + i)
    }
  }

  /** Marks every vertex so far that hard does not claim, by its place in the world. */
  soften(hard: (x: number, y: number, z: number) => boolean) {
    const { pos, meta } = this
    for (let i = 0; i < this.n; i++)
      if (!hard(pos[i * 3] + this.ox, pos[i * 3 + 1], pos[i * 3 + 2] + this.oz))
        meta[i * 4 + 3] |= SOFT
  }

  build(): MeshData {
    return {
      pos: this.pos.slice(0, this.n * 3),
      nrm: this.nrm.slice(0, this.n * 4),
      uv: this.uvs.slice(0, this.n * 2),
      tint: this.tint.slice(0, this.n * 4),
      meta: this.meta.slice(0, this.n * 4),
      index: this.index.slice(0, this.ni)
    }
  }
}

const FULL = [255, 255, 255, 255]
export const GOLD: Rgb = [226, 176, 74]

/** Ear clipping for small simple outlines with positive area. */
export function triangulate(p: readonly Point[]): [number, number, number][] {
  const n = p.length
  if (n === 3) return [[0, 1, 2]]
  const idx = Array.from({ length: n }, (_, i) => i)
  const out: [number, number, number][] = []
  const cross = (a: Point, b: Point, c: Point) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  let guard = 0
  while (idx.length > 3 && guard++ < 400) {
    let cut = false
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length]
      const b = idx[i]
      const c = idx[(i + 1) % idx.length]
      if (cross(p[a], p[b], p[c]) <= 1e-6) continue
      let ok = true
      for (const q of idx) {
        if (q === a || q === b || q === c) continue
        if (
          cross(p[a], p[b], p[q]) >= 0 &&
          cross(p[b], p[c], p[q]) >= 0 &&
          cross(p[c], p[a], p[q]) >= 0
        ) {
          ok = false
          break
        }
      }
      if (!ok) continue
      out.push([a, b, c])
      idx.splice(i, 1)
      cut = true
      break
    }
    if (!cut) idx.splice(0, 1)
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]])
  return out
}

const tris = (index: Uint32Array) => index.length / 3

/** Triangles below this many square metres are specks from across a square. */
const SPECK = 0.06

/**
 * Sorts a mesh's triangles into an n by n grid of patches over a tile.
 * Inside a patch large triangles come first, so distant patches can stop drawing after d.core indices.
 */
export function intoPatches(d: MeshData, size: number, n: number): MeshData {
  const { pos, index } = d
  const cells = n * n
  const count = new Uint32Array(cells)
  const big = new Uint32Array(cells)
  const fine = new Uint8Array(tris(index))
  const box = new Float32Array(cells * 6)
  for (let i = 0; i < cells; i++) box.set([1e9, 1e9, 1e9, -1e9, -1e9, -1e9], i * 6)
  const total = tris(index)
  const cell = new Uint8Array(total)
  for (let t = 0; t < total; t++) {
    const a = index[t * 3] * 3
    const b = index[t * 3 + 1] * 3
    const c = index[t * 3 + 2] * 3
    const i = Math.max(0, Math.min(n - 1, Math.floor(((pos[a] + pos[b] + pos[c]) / 3 / size) * n)))
    const j = Math.max(
      0,
      Math.min(n - 1, Math.floor(((pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3 / size) * n))
    )
    const k = j * n + i
    cell[t] = k
    count[k] += 3
    const [ux, uy, uz] = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]]
    const [vx, vy, vz] = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]]
    const twice = (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2
    if (twice < 4 * SPECK * SPECK) fine[t] = 1
    else big[k] += 3
    for (const v of [a, b, c])
      for (let q = 0; q < 3; q++) {
        if (pos[v + q] < box[k * 6 + q]) box[k * 6 + q] = pos[v + q]
        if (pos[v + q] > box[k * 6 + 3 + q]) box[k * 6 + 3 + q] = pos[v + q]
      }
  }
  const start = new Uint32Array(cells)
  for (let k = 1; k < cells; k++) start[k] = start[k - 1] + count[k - 1]
  const patches: number[] = []
  const core: number[] = []
  for (let k = 0; k < cells; k++) {
    if (!count[k]) continue
    const o = k * 6
    core.push(big[k])
    patches.push(
      start[k],
      count[k],
      (box[o] + box[o + 3]) / 2,
      (box[o + 1] + box[o + 4]) / 2,
      (box[o + 2] + box[o + 5]) / 2,
      Math.hypot(box[o + 3] - box[o], box[o + 4] - box[o + 1], box[o + 5] - box[o + 2]) / 2
    )
  }
  const out = new Uint32Array(index.length)
  const at = [start.slice(), start.map((v, k) => v + big[k])]
  for (let t = 0; t < total; t++) {
    const to = at[fine[t]]
    const k = cell[t]
    out[to[k]++] = index[t * 3]
    out[to[k]++] = index[t * 3 + 1]
    out[to[k]++] = index[t * 3 + 2]
  }
  return { ...d, index: out, patches: new Float32Array(patches), core: new Uint32Array(core) }
}

/** Measures a mesh and shrinks its index in the worker, so the main thread only has to hand it to the graphics card. */
/** Triangle sizes at which a distant mesh may stop drawing, from 512 square metres down by a third each step. */
const LIMITS = Float32Array.from({ length: 36 }, (_, i) => 512 * 0.68 ** i)

/** Puts the largest triangles first, so a distant view draws only the start of the index. Call it before packMesh. */
export function bySize(m: MeshData) {
  const { pos, index } = m
  const n = index.length / 3
  const area = new Float32Array(n)
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [index[t * 3] * 3, index[t * 3 + 1] * 3, index[t * 3 + 2] * 3]
    const [ux, uy, uz] = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]]
    const [vx, vy, vz] = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]]
    area[t] = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
  }
  const order = new Uint32Array(n).map((_, t) => t).sort((p, q) => area[q] - area[p])
  const sorted = new Uint32Array(index.length)
  const ends = new Uint32Array(LIMITS.length + 1)
  let step = 0
  for (let k = 0; k < n; k++) {
    const t = order[k]
    while (step < LIMITS.length && area[t] < LIMITS[step]) ends[step++] = k * 3
    sorted.set(index.subarray(t * 3, t * 3 + 3), k * 3)
  }
  ends.fill(index.length, step)
  m.index = sorted
  // Each step holds triangles down to its own limit, so it must draw until the view passes the limit before it.
  m.sizes = new Float32Array([Infinity, ...LIMITS])
  m.ends = ends
}

/** How much of the index draws every step of at least this size. */
export function upTo(sizes: Float32Array, ends: Uint32Array, size: number) {
  let low = 0
  let high = sizes.length
  while (low < high) {
    const mid = (low + high) >> 1
    if (sizes[mid] >= size) low = mid + 1
    else high = mid
  }
  return low ? ends[low - 1] : 0
}

export function packMesh(m: MeshData) {
  const { pos } = m
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < pos.length; i++) {
    const k = i % 3
    if (pos[i] < low[k]) low[k] = pos[i]
    if (pos[i] > high[k]) high[k] = pos[i]
  }
  const [x, y, z] = low.map((v, k) => (pos.length ? (v + high[k]) / 2 : 0))
  let r = 0
  for (let i = 0; i < pos.length; i += 3)
    r = Math.max(r, (pos[i] - x) ** 2 + (pos[i + 1] - y) ** 2 + (pos[i + 2] - z) ** 2)
  m.sphere = [x, y, z, Math.sqrt(r)]
  if (pos.length) m.box = [...low, ...high] as MeshData['box']
  if (pos.length / 3 < 65536) m.short = new Uint16Array(m.index)
  return m
}
