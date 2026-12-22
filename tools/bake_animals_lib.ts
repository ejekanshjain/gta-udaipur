/** Mesh helpers for tools/bake_animals.ts: a GLB reader, welding, decimation, ambient occlusion, and small vector maths. */
import { readFileSync } from 'node:fs'
import * as THREE from 'three'

export interface Soup {
  /** Three numbers per vertex. */
  pos: number[]
  nor: number[]
  uv: number[]
  /** Source material index per vertex. */
  mat: number[]
  index: number[]
}

export const empty = (): Soup => ({ pos: [], nor: [], uv: [], mat: [], index: [] })

interface Gltf {
  scenes: { nodes: number[] }[]
  scene?: number
  nodes: {
    mesh?: number
    skin?: number
    children?: number[]
    matrix?: number[]
    translation?: number[]
    rotation?: number[]
    scale?: number[]
  }[]
  meshes: {
    primitives: { attributes: Record<string, number>; indices?: number; material?: number }[]
  }[]
  accessors: {
    bufferView: number
    byteOffset?: number
    componentType: number
    count: number
    type: string
    normalized?: boolean
  }[]
  bufferViews: {
    byteOffset?: number
    byteLength: number
    byteStride?: number
    buffer: number
  }[]
  materials?: {
    name?: string
    pbrMetallicRoughness?: { baseColorTexture?: { index: number } }
    extensions?: Record<string, { diffuseTexture?: { index: number } }>
  }[]
  textures?: { source: number }[]
  images?: { bufferView: number; mimeType: string }[]
}

const SIZES: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }

/** Reads every triangle of a GLB in scene space. Skinned meshes come out in their bind pose. */
export function readGlb(file: string) {
  const buf = readFileSync(file)
  const jsonLength = buf.readUInt32LE(12)
  const g = JSON.parse(buf.toString('utf8', 20, 20 + jsonLength)) as Gltf
  const bin = buf.subarray(28 + jsonLength)
  const read = (i: number): Float64Array => {
    const a = g.accessors[i]
    const v = g.bufferViews[a.bufferView]
    const n = SIZES[a.type]
    const dv = new DataView(bin.buffer, bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0))
    const bytes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType] ?? 4
    const stride = v.byteStride ?? n * bytes
    const out = new Float64Array(a.count * n)
    for (let k = 0; k < a.count; k++)
      for (let c = 0; c < n; c++) {
        const o = k * stride + c * bytes
        out[k * n + c] =
          a.componentType === 5126
            ? dv.getFloat32(o, true)
            : a.componentType === 5125
              ? dv.getUint32(o, true)
              : a.componentType === 5123
                ? dv.getUint16(o, true)
                : dv.getUint8(o)
      }
    return out
  }
  const s = empty()
  const names: string[] = []
  const visit = (i: number, parent: THREE.Matrix4) => {
    const n = g.nodes[i]
    const m = new THREE.Matrix4()
    if (n.matrix) m.fromArray(n.matrix)
    else
      m.compose(
        new THREE.Vector3(...(n.translation ?? [0, 0, 0])),
        new THREE.Quaternion(...(n.rotation ?? [0, 0, 0, 1])),
        new THREE.Vector3(...(n.scale ?? [1, 1, 1]))
      )
    m.premultiply(parent)
    if (n.mesh !== undefined) {
      const world = n.skin === undefined ? m : new THREE.Matrix4()
      const nm = new THREE.Matrix3().getNormalMatrix(world)
      const p = new THREE.Vector3()
      for (const prim of g.meshes[n.mesh].primitives) {
        const pos = read(prim.attributes.POSITION)
        const nor = read(prim.attributes.NORMAL)
        const uv =
          prim.attributes.TEXCOORD_0 === undefined ? null : read(prim.attributes.TEXCOORD_0)
        const base = s.pos.length / 3
        for (let k = 0; k < pos.length; k += 3) {
          p.set(pos[k], pos[k + 1], pos[k + 2]).applyMatrix4(world)
          s.pos.push(p.x, p.y, p.z)
          p.set(nor[k], nor[k + 1], nor[k + 2])
            .applyMatrix3(nm)
            .normalize()
          s.nor.push(p.x, p.y, p.z)
          s.uv.push(uv?.[(k / 3) * 2] ?? 0, uv?.[(k / 3) * 2 + 1] ?? 0)
          s.mat.push(prim.material ?? 0)
          names.push('')
        }
        const idx = prim.indices === undefined ? null : read(prim.indices)
        const count = idx?.length ?? pos.length / 3
        for (let k = 0; k < count; k++) s.index.push(base + (idx ? idx[k] : k))
      }
    }
    for (const c of n.children ?? []) visit(c, m)
  }
  for (const r of g.scenes[g.scene ?? 0].nodes) visit(r, new THREE.Matrix4())
  const textures = (g.materials ?? []).map(m => {
    const t =
      m.pbrMetallicRoughness?.baseColorTexture ??
      m.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseTexture
    if (!t || !g.textures || !g.images) return null
    const im = g.images[g.textures[t.index].source]
    const v = g.bufferViews[im.bufferView]
    return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)
  })
  return { soup: s, textures, materials: (g.materials ?? []).map(m => m.name ?? '') }
}

/** Moves every vertex and turns every normal by a matrix. */
export function transform(s: Soup, m: THREE.Matrix4) {
  const nm = new THREE.Matrix3().getNormalMatrix(m)
  const v = new THREE.Vector3()
  for (let i = 0; i < s.pos.length; i += 3) {
    v.fromArray(s.pos, i).applyMatrix4(m).toArray(s.pos, i)
    v.fromArray(s.nor, i).applyMatrix3(nm).normalize().toArray(s.nor, i)
  }
}

/** Keeps the triangles that pass a test and drops unused vertices. */
export function keep(s: Soup, test: (a: number, b: number, c: number) => boolean): Soup {
  const out = empty()
  const map = new Map<number, number>()
  const use = (i: number) => {
    let k = map.get(i)
    if (k === undefined) {
      k = out.pos.length / 3
      map.set(i, k)
      out.pos.push(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2])
      out.nor.push(s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2])
      out.uv.push(s.uv[i * 2], s.uv[i * 2 + 1])
      out.mat.push(s.mat[i])
    }
    return k
  }
  for (let t = 0; t < s.index.length; t += 3) {
    const [a, b, c] = [s.index[t], s.index[t + 1], s.index[t + 2]]
    if (test(a, b, c)) out.index.push(use(a), use(b), use(c))
  }
  return out
}

export function bounds(s: Soup) {
  const box = new THREE.Box3()
  const v = new THREE.Vector3()
  for (const i of s.index) box.expandByPoint(v.fromArray(s.pos, i * 3))
  return box
}

/** Welds vertices by position and returns one id per vertex. */
export function weld(s: Soup, step: number) {
  const seen = new Map<string, number>()
  const id = new Int32Array(s.pos.length / 3)
  for (let i = 0; i < id.length; i++) {
    const k = `${Math.round(s.pos[i * 3] / step)},${Math.round(s.pos[i * 3 + 1] / step)},${Math.round(s.pos[i * 3 + 2] / step)}`
    let w = seen.get(k)
    if (w === undefined) {
      w = seen.size
      seen.set(k, w)
    }
    id[i] = w
  }
  return { id, count: seen.size }
}

/** Labels connected parts. Returns one part number per vertex. */
export function parts(s: Soup, step: number) {
  const { id, count } = weld(s, step)
  const root = Int32Array.from({ length: count }, (_, i) => i)
  const find = (i: number): number => {
    let r = i
    while (root[r] !== r) r = root[r]
    while (root[i] !== r) [root[i], i] = [r, root[i]]
    return r
  }
  for (let t = 0; t < s.index.length; t += 3) {
    const a = find(id[s.index[t]])
    root[find(id[s.index[t + 1]])] = a
    root[find(id[s.index[t + 2]])] = a
  }
  return Array.from(id, i => find(i))
}

/** Ray casts against a triangle mesh through a bounding volume hierarchy. */
export class Bvh {
  private readonly tri: Float64Array
  private readonly order: Int32Array
  private readonly nodes: { box: Float64Array; from: number; to: number; a: number; b: number }[] =
    []

  constructor(s: Soup, test: (t: number) => boolean = () => true) {
    const list: number[] = []
    for (let t = 0; t < s.index.length / 3; t++) if (test(t)) list.push(t)
    this.tri = new Float64Array(list.length * 9)
    list.forEach((t, k) => {
      for (let c = 0; c < 3; c++)
        for (let d = 0; d < 3; d++) this.tri[k * 9 + c * 3 + d] = s.pos[s.index[t * 3 + c] * 3 + d]
    })
    this.order = Int32Array.from(list, (_, i) => i)
    this.build(0, list.length)
  }

  private build(from: number, to: number): number {
    const box = new Float64Array([1e9, 1e9, 1e9, -1e9, -1e9, -1e9])
    for (let i = from; i < to; i++)
      for (let c = 0; c < 9; c++) {
        const v = this.tri[this.order[i] * 9 + c]
        box[c % 3] = Math.min(box[c % 3], v)
        box[3 + (c % 3)] = Math.max(box[3 + (c % 3)], v)
      }
    const me = this.nodes.push({ box, from, to, a: -1, b: -1 }) - 1
    if (to - from > 4) {
      const size = [0, 1, 2].map(d => box[d + 3] - box[d])
      const d = size.indexOf(Math.max(...size))
      const key = (i: number) =>
        this.tri[i * 9 + d] + this.tri[i * 9 + 3 + d] + this.tri[i * 9 + 6 + d]
      this.order.subarray(from, to).sort((p, q) => key(p) - key(q))
      const mid = (from + to) >> 1
      this.nodes[me].a = this.build(from, mid)
      this.nodes[me].b = this.build(mid, to)
    }
    return me
  }

  /** Distance to the first hit, or the last hit when far is true. Returns -1 for a miss. */
  cast(o: THREE.Vector3, d: THREE.Vector3, max: number, far = false) {
    let best = far ? -1 : max
    let hit = false
    const stack = [0]
    const T = this.tri
    const inv = [1 / d.x, 1 / d.y, 1 / d.z]
    const org = [o.x, o.y, o.z]
    while (stack.length) {
      const n = this.nodes[stack.pop() as number]
      let lo = 0
      let hi = far ? max : best
      for (let k = 0; k < 3; k++) {
        const a = (n.box[k] - org[k]) * inv[k]
        const b = (n.box[k + 3] - org[k]) * inv[k]
        lo = Math.max(lo, Math.min(a, b))
        hi = Math.min(hi, Math.max(a, b))
      }
      if (!(lo <= hi)) continue
      if (n.a >= 0) {
        stack.push(n.a, n.b)
        continue
      }
      for (let i = n.from; i < n.to; i++) {
        const p = this.order[i] * 9
        const [ax, ay, az] = [T[p], T[p + 1], T[p + 2]]
        const [e1x, e1y, e1z] = [T[p + 3] - ax, T[p + 4] - ay, T[p + 5] - az]
        const [e2x, e2y, e2z] = [T[p + 6] - ax, T[p + 7] - ay, T[p + 8] - az]
        const px = d.y * e2z - d.z * e2y
        const py = d.z * e2x - d.x * e2z
        const pz = d.x * e2y - d.y * e2x
        const det = e1x * px + e1y * py + e1z * pz
        if (Math.abs(det) < 1e-14) continue
        const [tx, ty, tz] = [o.x - ax, o.y - ay, o.z - az]
        const u = (tx * px + ty * py + tz * pz) / det
        if (u < 0 || u > 1) continue
        const qx = ty * e1z - tz * e1y
        const qy = tz * e1x - tx * e1z
        const qz = tx * e1y - ty * e1x
        const v = (d.x * qx + d.y * qy + d.z * qz) / det
        if (v < 0 || u + v > 1) continue
        const t = (e2x * qx + e2y * qy + e2z * qz) / det
        if (t > 1e-6 && t < max && (far ? t > best : t < best)) {
          best = t
          hit = true
        }
      }
    }
    return hit ? best : -1
  }
}

/** Averages vertex values with their mesh neighbours. Works on welded vertices, so seams stay closed. */
export function smooth(
  s: Soup,
  values: Float64Array[],
  rounds: number,
  amount: number,
  step: number
) {
  const { id, count } = weld(s, step)
  const links: Set<number>[] = Array.from({ length: count }, () => new Set())
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      links[id[s.index[t + k]]].add(id[s.index[t + ((k + 1) % 3)]])
      links[id[s.index[t + ((k + 1) % 3)]]].add(id[s.index[t + k]])
    }
  const near = links.map(l => Int32Array.from(l))
  for (const v of values) {
    let a = new Float64Array(count)
    let b = new Float64Array(count)
    id.forEach((w, i) => {
      a[w] = v[i]
    })
    for (let r = 0; r < rounds; r++) {
      for (let w = 0; w < count; w++) {
        const l = near[w]
        let sum = 0
        for (const n of l) sum += a[n]
        b[w] = l.length ? a[w] + (sum / l.length - a[w]) * amount : a[w]
      }
      ;[a, b] = [b, a]
    }
    id.forEach((w, i) => {
      v[i] = a[w]
    })
  }
}

export interface Chart {
  material: number
  /** Source rectangle in 0 to 1 texture space, then the target rectangle in pixels. */
  src: [number, number, number, number]
  dst: [number, number, number, number]
  /** Triangles in source texture space, used to mask out unused pixels. */
  tris: number[]
}

/** Packs the parts of the source textures that a mesh uses into one square atlas, and rewrites its UVs. */
export function pack(
  s: Soup,
  size: number,
  sizes: number[][],
  reserve: [number, number],
  join = 0.004
) {
  const n = s.mat.length
  const root = Int32Array.from({ length: n }, (_, i) => i)
  const find = (i: number): number => {
    let r = i
    while (root[r] !== r) r = root[r]
    while (root[i] !== r) [root[i], i] = [r, root[i]]
    return r
  }
  const seen = new Map<string, number>()
  for (let i = 0; i < n; i++) {
    const k = `${s.mat[i]},${Math.round(s.uv[i * 2] / join)},${Math.round(s.uv[i * 2 + 1] / join)}`
    const o = seen.get(k)
    if (o === undefined) seen.set(k, i)
    else root[find(i)] = find(o)
  }
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 1; k < 3; k++) root[find(s.index[t + k])] = find(s.index[t])
  const charts = new Map<number, Chart>()
  for (let t = 0; t < s.index.length; t += 3) {
    const r = find(s.index[t])
    let c = charts.get(r)
    if (!c) {
      c = { material: s.mat[s.index[t]], src: [9, 9, -9, -9], dst: [0, 0, 0, 0], tris: [] }
      charts.set(r, c)
    }
    for (let k = 0; k < 3; k++) {
      const i = s.index[t + k]
      const [u, v] = [s.uv[i * 2], s.uv[i * 2 + 1]]
      c.tris.push(+u.toFixed(5), +v.toFixed(5))
      c.src = [
        Math.min(c.src[0], u),
        Math.min(c.src[1], v),
        Math.max(c.src[2], u),
        Math.max(c.src[3], v)
      ]
    }
  }
  const list = [...charts.values()]
  const pad = 4
  for (let scale = 1.5; ; scale *= 0.97) {
    const boxes = list.map(c => {
      const [w, h] = sizes[c.material]
      return {
        c,
        w: Math.ceil((c.src[2] - c.src[0]) * w * scale) + pad * 2,
        h: Math.ceil((c.src[3] - c.src[1]) * h * scale) + pad * 2
      }
    })
    boxes.sort((a, b) => b.h - a.h)
    // A skyline packer. The reserved corner at the lower right stays free for added cloth.
    const sky = new Int32Array(size)
    let fits = true
    for (const b of boxes) {
      let best = 1e9
      let at = -1
      for (let x = 0; x + b.w <= size; x += 2) {
        let y = 0
        for (let k = x; k < x + b.w; k += 2) y = Math.max(y, sky[k])
        const limit = x + b.w > size - reserve[0] ? size - reserve[1] : size
        if (y + b.h <= limit && y < best) {
          best = y
          at = x
        }
      }
      if (at < 0) {
        fits = false
        break
      }
      for (let k = at; k < at + b.w; k++) sky[k] = best + b.h
      b.c.dst = [at + pad, best + pad, at + b.w - pad, best + b.h - pad]
    }
    if (!fits) continue
    const done = new Uint8Array(n)
    for (const i of s.index) {
      if (done[i]) continue
      done[i] = 1
      const c = charts.get(find(i)) as Chart
      const [w, h] = sizes[c.material]
      s.uv[i * 2] = (c.dst[0] + (s.uv[i * 2] - c.src[0]) * w * scale) / size
      s.uv[i * 2 + 1] = (c.dst[1] + (s.uv[i * 2 + 1] - c.src[1]) * h * scale) / size
    }
    return { charts: list, scale }
  }
}

/** Splits every triangle in four and rounds the result with Loop's rules. Texture seams stay sharp. */
export function subdivide(s: Soup): Soup {
  const { id, count } = weld(s, 1e-5)
  const at = new Float64Array(count * 3)
  id.forEach((w, i) => {
    for (let d = 0; d < 3; d++) at[w * 3 + d] = s.pos[i * 3 + d]
  })
  const key = (a: number, b: number) => (a < b ? a * count + b : b * count + a)
  const across = new Map<number, number[]>()
  const links: Set<number>[] = Array.from({ length: count }, () => new Set())
  for (let t = 0; t < s.index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const [a, b, c] = [0, 1, 2].map(q => id[s.index[t + ((k + q) % 3)]])
      const e = across.get(key(a, b)) ?? []
      e.push(c)
      across.set(key(a, b), e)
      links[a].add(b)
      links[b].add(a)
    }
  const old = at.slice()
  links.forEach((l, w) => {
    const n = l.size
    const k = n === 3 ? 3 / 16 : 3 / (8 * n)
    for (let d = 0; d < 3; d++) {
      let sum = 0
      for (const o of l) sum += old[o * 3 + d]
      at[w * 3 + d] = old[w * 3 + d] * (1 - n * k) + sum * k
    }
  })
  const out: Soup = { pos: [], nor: s.nor.slice(), uv: s.uv.slice(), mat: s.mat.slice(), index: [] }
  id.forEach(w => {
    out.pos.push(at[w * 3], at[w * 3 + 1], at[w * 3 + 2])
  })
  const made = new Map<number, number>()
  const middle = (a: number, b: number) => {
    const n = s.mat.length
    const k = a < b ? a * n + b : b * n + a
    let v = made.get(k)
    if (v !== undefined) return v
    v = out.mat.length
    made.set(k, v)
    const [p, q] = [id[a], id[b]]
    const far = across.get(key(p, q)) ?? []
    for (let d = 0; d < 3; d++) {
      const mid = old[p * 3 + d] + old[q * 3 + d]
      out.pos.push(
        far.length === 2
          ? mid * 0.375 + (old[far[0] * 3 + d] + old[far[1] * 3 + d]) * 0.125
          : mid / 2
      )
      out.nor.push(s.nor[a * 3 + d] + s.nor[b * 3 + d])
    }
    for (let d = 0; d < 2; d++) out.uv.push((s.uv[a * 2 + d] + s.uv[b * 2 + d]) / 2)
    out.mat.push(s.mat[a])
    return v
  }
  for (let t = 0; t < s.index.length; t += 3) {
    const [a, b, c] = s.index.slice(t, t + 3)
    const [x, y, z] = [middle(a, b), middle(b, c), middle(c, a)]
    out.index.push(a, x, z, x, b, y, z, y, c, x, y, z)
  }
  return out
}
