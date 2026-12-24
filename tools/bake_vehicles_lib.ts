/** Geometry helpers for tools/bake_vehicles.ts: GLB reading, a triangle soup with tags, and a ray tree. */

// biome-ignore lint/suspicious/noExplicitAny: glTF files are loosely shaped, and the checksum pins what we read.
type Json = any

export interface Material {
  name: string
  color: [number, number, number, number]
  rough: number
  metal: number
  image: number
  normal: number
  /** Metal and roughness map, or a specular and gloss map when gloss is true. */
  surface: number
  gloss: boolean
  blend: boolean
}

export interface Image {
  bytes: Uint8Array
  mime: string
}

/** What a surface does beyond plain shading. Stored in each vertex and read by src/vehicles/material.ts. */
export const CODE = {
  none: 0,
  paint: 1,
  head: 2,
  tail: 3,
  left: 4,
  right: 5,
  reverse: 6,
  red: 7,
  blue: 8,
  plate: 9,
  plate2: 10,
  yellowPlate: 11,
  yellowPlate2: 12,
  dash: 13,
  trim: 14
} as const
export type Code = keyof typeof CODE

/** One corner is 8 floats: position, normal, uv. Triangles carry the rest. */
export interface Soup {
  corner: Float32Array
  mat: Int32Array
  node: Int32Array
  nodes: string[]
  materials: Material[]
  images: Image[]
}

/** A list of numbers that grows without boxing them, because some models hold millions of triangles. */
class Grow<T extends Float32Array | Int32Array> {
  length = 0
  constructor(private data: T) {}
  push(...v: number[]) {
    if (this.length + v.length > this.data.length) {
      const Kind = this.data.constructor as new (n: number) => T
      const next = new Kind(this.data.length * 2)
      next.set(this.data)
      this.data = next
    }
    for (const x of v) this.data[this.length++] = x
  }
  get list() {
    return this.data.slice(0, this.length) as T
  }
}

export function readGlb(bytes: Uint8Array): Soup {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const jl = dv.getUint32(12, true)
  const j = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl)))
  const bin = bytes.subarray(28 + jl)
  const view = (i: number) => {
    const v = j.bufferViews[i]
    return { at: v.byteOffset ?? 0, len: v.byteLength, stride: v.byteStride }
  }
  const read = (i: number) => {
    const a = j.accessors[i]
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type as string] ?? 1
    const v = view(a.bufferView)
    const size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[
      a.componentType as number
    ]!
    const stride = v.stride ?? size * n
    const out = new Float64Array(a.count * n)
    const d = new DataView(bin.buffer, bin.byteOffset + v.at + (a.byteOffset ?? 0))
    for (let k = 0; k < a.count; k++)
      for (let c = 0; c < n; c++) {
        const o = k * stride + c * size
        const t = a.componentType
        let x =
          t === 5126
            ? d.getFloat32(o, true)
            : t === 5125
              ? d.getUint32(o, true)
              : t === 5123
                ? d.getUint16(o, true)
                : t === 5122
                  ? d.getInt16(o, true)
                  : t === 5121
                    ? d.getUint8(o)
                    : d.getInt8(o)
        if (a.normalized) x /= { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[t as number] ?? 1
        out[k * n + c] = x
      }
    return out
  }
  const image = (t?: { index: number }) => (t ? (j.textures[t.index].source ?? -1) : -1)
  const materials: Material[] = (j.materials ?? []).map((m: Json) => {
    const p = m.pbrMetallicRoughness ?? {}
    const s = m.extensions?.KHR_materials_pbrSpecularGlossiness
    return {
      name: m.name ?? '',
      color: (s ? s.diffuseFactor : p.baseColorFactor) ?? [1, 1, 1, 1],
      rough: s
        ? s.specularGlossinessTexture
          ? 1
          : 1 - (s.glossinessFactor ?? 1)
        : (p.roughnessFactor ?? 1),
      metal: s ? 0 : (p.metallicFactor ?? 1),
      image: image(s ? s.diffuseTexture : p.baseColorTexture),
      normal: image(m.normalTexture),
      surface: image(s ? s.specularGlossinessTexture : p.metallicRoughnessTexture),
      gloss: !!s,
      blend: m.alphaMode === 'BLEND'
    }
  })
  if (!materials.length)
    materials.push({
      name: '',
      color: [0.8, 0.8, 0.8, 1],
      rough: 0.6,
      metal: 0,
      image: -1,
      normal: -1,
      surface: -1,
      gloss: false,
      blend: false
    })
  const images: Image[] = (j.images ?? []).map((im: Json) => {
    const v = view(im.bufferView)
    return { bytes: bin.subarray(v.at, v.at + v.len), mime: im.mimeType }
  })
  const corner = new Grow(new Float32Array(1 << 20))
  const mat = new Grow(new Int32Array(1 << 16))
  const node = new Grow(new Int32Array(1 << 16))
  const nodes: string[] = []
  const mul = (a: number[], b: number[]) => {
    const o = new Array(16).fill(0)
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
    return o
  }
  const local = (n: Json) => {
    if (n.matrix) return n.matrix
    const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1]
    const [sx, sy, sz] = n.scale ?? [1, 1, 1]
    const [tx, ty, tz] = n.translation ?? [0, 0, 0]
    return [
      (1 - 2 * (y * y + z * z)) * sx,
      2 * (x * y + z * w) * sx,
      2 * (x * z - y * w) * sx,
      0,
      2 * (x * y - z * w) * sy,
      (1 - 2 * (x * x + z * z)) * sy,
      2 * (y * z + x * w) * sy,
      0,
      2 * (x * z + y * w) * sz,
      2 * (y * z - x * w) * sz,
      (1 - 2 * (x * x + y * y)) * sz,
      0,
      tx,
      ty,
      tz,
      1
    ]
  }
  const walk = (i: number, m: number[], path: string) => {
    const n = j.nodes[i]
    const w = mul(m, local(n))
    const name = `${path}/${n.name ?? i}`
    if (n.mesh !== undefined)
      for (const p of j.meshes[n.mesh].primitives) {
        if ((p.mode ?? 4) !== 4) continue
        const pos = read(p.attributes.POSITION)
        const nrm = p.attributes.NORMAL !== undefined ? read(p.attributes.NORMAL) : null
        const uv = p.attributes.TEXCOORD_0 !== undefined ? read(p.attributes.TEXCOORD_0) : null
        const idx =
          p.indices !== undefined
            ? read(p.indices)
            : Float64Array.from({ length: pos.length / 3 }, (_, k) => k)
        const det =
          w[0] * (w[5] * w[10] - w[6] * w[9]) -
          w[4] * (w[1] * w[10] - w[2] * w[9]) +
          w[8] * (w[1] * w[6] - w[2] * w[5])
        // Normals transform by the cofactor matrix, which also handles mirrored parts.
        const cof = [
          w[5] * w[10] - w[6] * w[9],
          w[6] * w[8] - w[4] * w[10],
          w[4] * w[9] - w[5] * w[8],
          w[2] * w[9] - w[1] * w[10],
          w[0] * w[10] - w[2] * w[8],
          w[1] * w[8] - w[0] * w[9],
          w[1] * w[6] - w[2] * w[5],
          w[2] * w[4] - w[0] * w[6],
          w[0] * w[5] - w[1] * w[4]
        ].map(v => v * Math.sign(det || 1))
        const id = nodes.push(`${name}#${nodes.length}`) - 1
        for (let t = 0; t < idx.length; t += 3) {
          for (const k of det < 0 ? [0, 2, 1] : [0, 1, 2]) {
            const v = idx[t + k]
            const [x, y, z] = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]]
            corner.push(
              w[0] * x + w[4] * y + w[8] * z + w[12],
              w[1] * x + w[5] * y + w[9] * z + w[13],
              w[2] * x + w[6] * y + w[10] * z + w[14]
            )
            if (nrm) {
              const [a, b, c] = [nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]]
              const nx = cof[0] * a + cof[3] * b + cof[6] * c
              const ny = cof[1] * a + cof[4] * b + cof[7] * c
              const nz = cof[2] * a + cof[5] * b + cof[8] * c
              const l = Math.hypot(nx, ny, nz) || 1
              corner.push(nx / l, ny / l, nz / l)
            } else corner.push(0, 0, 0)
            corner.push(uv ? uv[v * 2] : 0, uv ? uv[v * 2 + 1] : 0)
          }
          mat.push(p.material ?? 0)
          node.push(id)
        }
      }
    for (const c of n.children ?? []) walk(c, w, name)
  }
  for (const r of j.scenes[j.scene ?? 0].nodes)
    walk(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], '')
  return {
    corner: corner.list,
    mat: mat.list,
    node: node.list,
    nodes,
    materials,
    images
  }
}

export type Box = [number, number, number, number, number, number]
export const emptyBox = (): Box => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]
export function grow(b: Box, x: number, y: number, z: number) {
  if (x < b[0]) b[0] = x
  if (y < b[1]) b[1] = y
  if (z < b[2]) b[2] = z
  if (x > b[3]) b[3] = x
  if (y > b[4]) b[4] = y
  if (z > b[5]) b[5] = z
}

/** Labels each triangle with its connected piece. Corners at the same place count as joined within one node. */
export function pieces(corner: Float32Array, node: Int32Array, tol = 1e-4) {
  const n = node.length
  const parent = new Int32Array(n)
  for (let i = 0; i < n; i++) parent[i] = i
  const find = (i: number) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const seen = new Map<string, number>()
  for (let t = 0; t < n; t++)
    for (let k = 0; k < 3; k++) {
      const o = (t * 3 + k) * 8
      const key = `${Math.round(corner[o] / tol)},${Math.round(corner[o + 1] / tol)},${Math.round(corner[o + 2] / tol)},${node[t]}`
      const s = seen.get(key)
      if (s === undefined) seen.set(key, t)
      else parent[find(t)] = find(s)
    }
  const out = new Int32Array(n)
  const ids = new Map<number, number>()
  const boxes: Box[] = []
  const count: number[] = []
  for (let t = 0; t < n; t++) {
    const r = find(t)
    let id = ids.get(r)
    if (id === undefined) {
      id = ids.size
      ids.set(r, id)
      boxes.push(emptyBox())
      count.push(0)
    }
    out[t] = id
    count[id]++
    for (let k = 0; k < 3; k++) {
      const o = (t * 3 + k) * 8
      grow(boxes[id], corner[o], corner[o + 1], corner[o + 2])
    }
  }
  return { id: out, boxes, count }
}

/** A bounding-box tree over triangles, for occlusion rays. */
export class RayTree {
  private readonly tri: Float32Array
  private readonly box: Float32Array
  /** Leaf: start and -count. Branch: right child and 0. */
  private readonly link: Int32Array
  private readonly order: Uint32Array
  private readonly stack = new Int32Array(64)

  /** pos holds 9 floats a triangle. */
  constructor(pos: Float32Array) {
    const n = pos.length / 9
    this.order = new Uint32Array(n)
    const mid = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      this.order[i] = i
      for (let a = 0; a < 3; a++)
        mid[i * 3 + a] = (pos[i * 9 + a] + pos[i * 9 + 3 + a] + pos[i * 9 + 6 + a]) / 3
    }
    const size = Math.max(1, n * 2)
    this.box = new Float32Array(size * 6)
    this.link = new Int32Array(size * 2)
    let used = 0
    const build = (from: number, to: number): number => {
      const me = used++
      const b = emptyBox()
      const c = emptyBox()
      for (let i = from; i < to; i++) {
        const t = this.order[i]
        for (let k = 0; k < 3; k++)
          grow(b, pos[t * 9 + k * 3], pos[t * 9 + k * 3 + 1], pos[t * 9 + k * 3 + 2])
        grow(c, mid[t * 3], mid[t * 3 + 1], mid[t * 3 + 2])
      }
      this.box.set(b, me * 6)
      if (to - from <= 4) {
        this.link[me * 2] = from
        this.link[me * 2 + 1] = -(to - from)
        return me
      }
      const ext = [c[3] - c[0], c[4] - c[1], c[5] - c[2]]
      const a = ext[0] > ext[1] && ext[0] > ext[2] ? 0 : ext[1] > ext[2] ? 1 : 2
      const cut = (c[a] + c[a + 3]) / 2
      let m = from
      for (let i = from; i < to; i++)
        if (mid[this.order[i] * 3 + a] < cut) {
          const s = this.order[i]
          this.order[i] = this.order[m]
          this.order[m++] = s
        }
      if (m === from || m === to) m = (from + to) >> 1
      build(from, m)
      this.link[me * 2] = build(m, to)
      return me
    }
    if (n) build(0, n)
    this.tri = new Float32Array(n * 9)
    for (let i = 0; i < n; i++)
      this.tri.set(pos.subarray(this.order[i] * 9, this.order[i] * 9 + 9), i * 9)
  }

  /** True when something lies along the ray closer than far. Both sides of a triangle block. */
  blocked(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number) {
    const { box, link, tri, stack } = this
    if (!tri.length) return false
    const ix = 1 / dx
    const iy = 1 / dy
    const iz = 1 / dz
    let sp = 0
    stack[sp++] = 0
    while (sp) {
      const me = stack[--sp]
      const o = me * 6
      const x0 = (box[o] - ox) * ix
      const x1 = (box[o + 3] - ox) * ix
      const y0 = (box[o + 1] - oy) * iy
      const y1 = (box[o + 4] - oy) * iy
      const z0 = (box[o + 2] - oz) * iz
      const z1 = (box[o + 5] - oz) * iz
      const near = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0)
      const end = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), far)
      if (near > end) continue
      const c = link[me * 2 + 1]
      if (c === 0) {
        stack[sp++] = link[me * 2]
        stack[sp++] = me + 1
        continue
      }
      for (let i = link[me * 2], e = i - c; i < e; i++) {
        const p = i * 9
        const e1x = tri[p + 3] - tri[p]
        const e1y = tri[p + 4] - tri[p + 1]
        const e1z = tri[p + 5] - tri[p + 2]
        const e2x = tri[p + 6] - tri[p]
        const e2y = tri[p + 7] - tri[p + 1]
        const e2z = tri[p + 8] - tri[p + 2]
        const px = dy * e2z - dz * e2y
        const py = dz * e2x - dx * e2z
        const pz = dx * e2y - dy * e2x
        const det = e1x * px + e1y * py + e1z * pz
        if (Math.abs(det) < 1e-14) continue
        const inv = 1 / det
        const tx = ox - tri[p]
        const ty = oy - tri[p + 1]
        const tz = oz - tri[p + 2]
        const u = (tx * px + ty * py + tz * pz) * inv
        if (u < 0 || u > 1) continue
        const qx = ty * e1z - tz * e1y
        const qy = tz * e1x - tx * e1z
        const qz = tx * e1y - ty * e1x
        const v = (dx * qx + dy * qy + dz * qz) * inv
        if (v < 0 || u + v > 1) continue
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv
        if (t > 1e-5 && t < far) return true
      }
    }
    return false
  }
}

/** What the surface numbers in a packed model mean. */
const SURFACES = ['plain', 'paint', 'second', 'dark', 'metal', 'head', 'tail', 'beacon', 'signal']
const JOINTS = ['body', 'steer', 'wheel2', 'wheel3', 'wheel4', 'wheel5']

/**
 * Reads a packed model: a JSON header, then meshopt vertices and indices. The makers' originals need a login to download,
 * so these reduced copies stand in for them. Each triangle has a plain colour, and materials are named after the surface.
 * Call it once MeshoptDecoder is ready.
 */
export function readPacked(
  bytes: Uint8Array,
  picture: Uint8Array,
  decoder: {
    decodeVertexBuffer: (t: Uint8Array, n: number, size: number, s: Uint8Array) => void
    decodeIndexBuffer: (t: Uint8Array, n: number, size: number, s: Uint8Array) => void
  }
): Soup {
  const base = 4 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true)
  const h = JSON.parse(new TextDecoder().decode(bytes.subarray(4, base)))
  const part = ([at, size]: number[]) => bytes.subarray(base + at, base + at + size)
  const raw = new Uint8Array(h.n * 20)
  decoder.decodeVertexBuffer(raw, h.n, 20, part(h.vb))
  const v = new DataView(raw.buffer)
  const corner: number[] = []
  const mat: number[] = []
  const node: number[] = []
  const nodes: string[] = []
  const materials: Material[] = []
  const known = new Map<string, number>()
  const known2 = new Map<string, number>()
  for (const [glass, list] of [
    [false, h.lods[0]],
    [true, h.glass[0]]
  ] as const) {
    const index = new Uint32Array(list[2])
    if (!index.length) continue
    decoder.decodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4, part(list))
    for (let t = 0; t < index.length; t += 3) {
      const o = index[t] * 20
      const kind = raw[o + 6] & 15
      // Number plates come from code.
      if (kind === 9) continue
      const extra = raw[o + 6] >> 4
      // A picture is in use wherever the corners sit on different spots of it.
      const flat = [1, 2].every(k => v.getUint32(o + 12) === v.getUint32(index[t + k] * 20 + 12))
      const rgb = [0, 1, 2].map(a => (raw[o + 16 + a] / 255) ** 2.2)
      const name = `${glass ? 'glass' : SURFACES[kind]}${flat ? '' : ' picture'} rgb${[0, 1, 2].map(a => raw[o + 16 + a])}`
      const key = `${name} ${raw[o + 7]}`
      let m = known.get(key)
      if (m === undefined) {
        m = materials.length
        known.set(key, m)
        materials.push({
          name,
          color: [rgb[0], rgb[1], rgb[2], glass ? 0.4 : 1],
          rough: kind === 4 ? 0.4 - (raw[o + 7] / 255) * 0.26 : 0.9 - (raw[o + 7] / 255) * 0.62,
          metal: kind === 4 ? 1 : 0,
          image: flat ? -1 : 0,
          normal: -1,
          surface: -1,
          gloss: false,
          blend: glass
        })
      }
      const where = `${JOINTS[raw[o + 11]] ?? 'body'}${extra ? ` extra${extra}` : ''}`
      let d = known2.get(where)
      if (d === undefined) {
        d = nodes.push(where) - 1
        known2.set(where, d)
      }
      for (let k = 0; k < 3; k++) {
        const c = index[t + k] * 20
        for (let a = 0; a < 3; a++) corner.push(v.getInt16(c + a * 2, true) / 2500)
        const n = [0, 1, 2].map(a => v.getInt8(c + 8 + a))
        const l = Math.hypot(...n) || 1
        corner.push(n[0] / l, n[1] / l, n[2] / l)
        corner.push(v.getUint16(c + 12, true) / 65535, v.getUint16(c + 14, true) / 65535)
      }
      mat.push(m)
      node.push(d)
    }
  }
  return {
    corner: Float32Array.from(corner),
    mat: Int32Array.from(mat),
    node: Int32Array.from(node),
    nodes,
    materials,
    images: [{ bytes: picture, mime: 'image/webp' }]
  }
}

/** Cuts a model with millions of triangles down to about the given number, one material of one node at a time. Call it once the simplifier is ready. */
export function thin(
  s: Soup,
  target: number,
  simplify: (
    index: Uint32Array,
    pos: Float32Array,
    stride: number,
    attributes: Float32Array,
    size: number,
    weights: number[],
    lock: null,
    count: number,
    error: number
  ) => [Uint32Array, number]
): Soup {
  if (s.mat.length <= target) return s
  const groups = new Map<string, number[]>()
  for (let t = 0; t < s.mat.length; t++) {
    const k = `${s.node[t]}|${s.mat[t]}`
    const g = groups.get(k)
    if (g) g.push(t)
    else groups.set(k, [t])
  }
  const corner = new Grow(new Float32Array(1 << 20))
  const mat: number[] = []
  const node: number[] = []
  const box = emptyBox()
  for (let i = 0; i < s.corner.length; i += 8)
    grow(box, s.corner[i], s.corner[i + 1], s.corner[i + 2])
  const unit = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2])
  const keep = target / s.mat.length
  for (const list of groups.values()) {
    const ids = new Map<string, number>()
    const from: number[] = []
    const index = new Uint32Array(list.length * 3)
    list.forEach((t, i) => {
      for (let k = 0; k < 3; k++) {
        const o = t * 24 + k * 8
        const c = s.corner
        const key = `${Math.round((c[o] / unit) * 2e5)},${Math.round((c[o + 1] / unit) * 2e5)},${Math.round((c[o + 2] / unit) * 2e5)},${Math.round(c[o + 3] * 6)},${Math.round(c[o + 4] * 6)},${Math.round(c[o + 5] * 6)}`
        let id = ids.get(key)
        if (id === undefined) {
          id = from.length
          ids.set(key, id)
          from.push(o)
        }
        index[i * 3 + k] = id
      }
    })
    const pos = new Float32Array(from.length * 3)
    const att = new Float32Array(from.length * 5)
    from.forEach((o, i) => {
      pos.set(s.corner.subarray(o, o + 3), i * 3)
      att.set(s.corner.subarray(o + 3, o + 8), i * 5)
    })
    const goal = Math.max(Math.min(list.length, 150), Math.floor(list.length * keep))
    const [out] =
      list.length > goal
        ? simplify(index, pos, 3, att, 5, [0.3, 0.3, 0.3, 0.1, 0.1], null, goal * 3, 1)
        : [index]
    for (const i of out) corner.push(...s.corner.subarray(from[i], from[i] + 8))
    for (let i = 0; i < out.length; i += 3) {
      mat.push(s.mat[list[0]])
      node.push(s.node[list[0]])
    }
  }
  return { ...s, corner: corner.list, mat: Int32Array.from(mat), node: Int32Array.from(node) }
}
