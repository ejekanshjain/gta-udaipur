/**
 * Turns downloaded and code-built vehicles into public/vehicles/fleet.bin and two texture atlases.
 *
 * Usage: bun tools/bake_vehicles.ts            bake everything
 *        bun tools/bake_vehicles.ts sedan bus  rebake these and reuse the rest from the cache
 *        bun tools/bake_vehicles.ts --draft bus out.bin  save the sorted triangles before the slow steps, for a preview
 *        bun tools/bake_vehicles.ts --list bus  print the loose pieces of a model in vehicle space
 *
 * Source models download on first use from the links in assets-src/vehicles/models.json into
 * claude-scratchpad/vehicles/cache. Each vehicle is cleaned, tagged, given occlusion, and cut into three detail levels.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
import {
  type Box,
  CODE,
  type Code,
  emptyBox,
  grow,
  pieces,
  RayTree,
  readGlb,
  readPacked,
  type Soup,
  thin
} from './bake_vehicles_lib'
import { type Decal, MODELS, type Model, type Pick, type Repaint } from './bake_vehicles_models'
import { Build, LOOK, type Look } from './bake_vehicles_parts'

const root = path.resolve(import.meta.dirname, '..')
const cache = path.join(root, 'claude-scratchpad/vehicles/cache')
const SOURCES: Record<string, { path?: string; packed?: string; sha256?: string }> = await Bun.file(
  path.join(root, 'assets-src/vehicles/models.json')
).json()

/** A triangle's look, the source material it came from, and its connected piece. -1 means built in code. */
type Tagged = Look & { image: number; piece?: number }

interface Texture {
  key: string
  /** Files in the cache. Empty strings mean none. */
  color: string
  normal: string
  surface: string
  gloss: boolean
  size: number
  /** How many times the picture repeats across the mesh. */
  repeat: [number, number]
  /** The part of the picture to keep: left, top, right, bottom. */
  crop?: [number, number, number, number]
  ops: Repaint[]
}

interface Baked {
  name: string
  parts: { name: string; pivot: number[]; box: Box }[]
  box: Box
  lods: { vertex: Float32Array; index: Uint32Array; solid: number }[]
  textures: Texture[]
}

/** 18 floats a vertex: position, normal, uv, colour, occlusion, rough, metal, code, part, glass, texture. */
const W = 18

async function source(id: string, limit?: number) {
  const s = SOURCES[id]
  if (!s) throw new Error(`models.json has no entry for ${id}.`)
  if (s.packed) {
    const at = path.join(root, 'assets-src/vehicles/packed', s.packed)
    const [bin, picture] = await Promise.all([
      Bun.file(`${at}.bin`).bytes(),
      Bun.file(`${at}.webp`).bytes()
    ])
    return readPacked(bin, picture, MeshoptDecoder)
  }
  mkdirSync(cache, { recursive: true })
  const file = path.join(cache, `${id}.glb`)
  if (!existsSync(file)) {
    const r = await fetch(
      `https://huggingface.co/datasets/allenai/objaverse/resolve/main/${s.path}`
    )
    if (!r.ok) throw new Error(`Downloading model ${id} failed with status ${r.status}.`)
    await Bun.write(file, await r.arrayBuffer())
  }
  const bytes = new Uint8Array(await Bun.file(file).arrayBuffer())
  const sum = createHash('sha256').update(bytes).digest('hex')
  if (sum !== s.sha256)
    throw new Error(`Model ${id} does not match its checksum, so the bake stopped.`)
  const soup = readGlb(bytes)
  if (!limit) return soup
  return thin(soup, limit, (index, pos, stride, a, size, w, lock, count, error) =>
    MeshoptSimplifier.simplifyWithAttributes(index, pos, stride, a, size, w, lock, count, error, [
      'Permissive',
      'Prune'
    ])
  )
}

/** Moves the model so that +z is forward, y = 0 is the ground, and the length is right. */
function place(s: Soup, m: Model, keep: Uint8Array) {
  const c = s.corner
  const f = m.forward ?? [0, 0, 1]
  const up = m.up ?? [0, 1, 0]
  const x = [up[1] * f[2] - up[2] * f[1], up[2] * f[0] - up[0] * f[2], up[0] * f[1] - up[1] * f[0]]
  const xl = Math.hypot(...x)
  const X = x.map(v => v / xl)
  const ul = Math.hypot(...up)
  const Y = up.map(v => v / ul)
  const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]]
  const b = emptyBox()
  if (m.above) {
    const [nx, ny, nz, d] = m.above
    for (let t = 0; t < keep.length; t++)
      if (
        [0, 8, 16].some(
          k => c[t * 24 + k] * nx + c[t * 24 + k + 1] * ny + c[t * 24 + k + 2] * nz < d
        )
      )
        keep[t] = 0
  }
  for (let i = 0; i < c.length; i += 8) {
    for (const o of [i, i + 3]) {
      const [a, d, e] = [c[o], c[o + 1], c[o + 2]]
      c[o] = a * X[0] + d * X[1] + e * X[2]
      c[o + 1] = a * Y[0] + d * Y[1] + e * Y[2]
      c[o + 2] = a * Z[0] + d * Z[1] + e * Z[2]
    }
  }
  for (let i = 0; i < c.length; i += 8)
    if (keep[Math.floor(i / 24)]) grow(b, c[i], c[i + 1], c[i + 2])
  const k = m.length / (b[5] - b[2])
  const [sx, sy, sz] = m.shift ?? [0, 0, 0]
  const flip = m.mirror ? -1 : 1
  for (let i = 0; i < c.length; i += 8) {
    c[i] = ((c[i] - (b[0] + b[3]) / 2) * k + sx) * flip
    c[i + 1] = (c[i + 1] - b[1]) * k + sy
    c[i + 2] = (c[i + 2] - (b[2] + b[5]) / 2) * k + sz
    c[i + 3] *= flip
  }
}

/** A flat face of a panel: a direction and a distance. A point is inside where direction . point > distance. */
type Face = [x: number, y: number, z: number, d: number]

/** The faces that bound what a rule picks: the sides of its box, and the edges of its outline seen from the side. */
function planes(r: Pick) {
  const out: Face[] = []
  r.box?.forEach((v, i) => {
    if (v === undefined) return
    const f: Face = [0, 0, 0, i & 1 ? -v : v]
    f[i >> 1] = i & 1 ? -1 : 1
    out.push(f)
  })
  const o = r.outline
  if (!o) return out
  let area = 0
  o.forEach(([z, y], i) => {
    const [z2, y2] = o[(i + 1) % o.length]
    area += z * y2 - z2 * y
  })
  o.forEach(([z, y], i) => {
    const [z2, y2] = o[(i + 1) % o.length]
    // The inward side of an edge, whichever way round the corners are listed.
    const [nz, ny] = [-(y2 - y) * Math.sign(area), (z2 - z) * Math.sign(area)]
    const l = Math.hypot(nz, ny)
    out.push([0, ny / l, nz / l, (ny * y + nz * z) / l])
  })
  return out
}

const depth = (f: Face, p: ArrayLike<number>) => f[0] * p[0] + f[1] * p[1] + f[2] * p[2] - f[3]

/** Cuts every triangle along the faces of each panel, so that a rule can lift a clean door out of a fused body. */
function slice(s: Soup, panels: Face[][]) {
  type Poly = number[][]
  const corner: number[] = []
  const mat: number[] = []
  const node: number[] = []
  /** The parts of a polygon outside and inside a face. */
  const split = (p: Poly, f: Face): [Poly, Poly] => {
    const low: Poly = []
    const high: Poly = []
    for (let i = 0; i < p.length; i++) {
      const [q, r] = [p[i], p[(i + 1) % p.length]]
      const [dq, dr] = [depth(f, q), depth(f, r)]
      if (dq <= 0) low.push(q)
      if (dq >= 0) high.push(q)
      if (dq * dr < 0) {
        const k = dq / (dq - dr)
        const x = q.map((n, j) => n + (r[j] - n) * k)
        low.push(x)
        high.push(x)
      }
    }
    return [low, high]
  }
  const solid = (p: Poly) => {
    if (p.length < 3) return false
    let big = 0
    for (let i = 1; i + 1 < p.length; i++) {
      const [u, v] = [1, 2].map(k => [0, 1, 2].map(a => p[i + k - 1][a] - p[0][a]))
      big += Math.hypot(
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0]
      )
    }
    return big > 1e-9
  }
  for (let t = 0; t < s.mat.length; t++) {
    let list: Poly[] = [
      [0, 8, 16].map(k => Array.from(s.corner.subarray(t * 24 + k, t * 24 + k + 8)))
    ]
    for (const panel of panels) {
      const next: Poly[] = []
      for (const poly of list) {
        // Wholly outside one face: nothing to cut.
        const apart = panel.some(f => poly.every(q => depth(f, q) <= 1e-5))
        let inner = poly
        if (!apart)
          for (const f of panel) {
            if (!solid(inner)) break
            const [low, high] = split(inner, f)
            if (solid(low)) next.push(low)
            inner = high
          }
        if (solid(inner)) next.push(inner)
      }
      list = next
    }
    for (const poly of list)
      for (let i = 1; i + 1 < poly.length; i++) {
        corner.push(...poly[0], ...poly[i], ...poly[i + 1])
        mat.push(s.mat[t])
        node.push(s.node[t])
      }
  }
  s.corner = Float32Array.from(corner)
  s.mat = Int32Array.from(mat)
  s.node = Int32Array.from(node)
}

const inside = (b: Box, w: Pick['box']) =>
  !w ||
  ((w[0] ?? -99) <= b[0] &&
    (w[1] ?? 99) >= b[3] &&
    (w[2] ?? -99) <= b[1] &&
    (w[3] ?? 99) >= b[4] &&
    (w[4] ?? -99) <= b[2] &&
    (w[5] ?? 99) >= b[5])

/** Reads one palette colour per triangle, then forgets the texture. */
async function flatten(m: Model, s: Soup, corner: number[], looks: Tagged[]) {
  const im = s.images[s.materials.find(q => q.image >= 0)!.image]
  const file = path.join(cache, `${m.source}_palette`)
  await Bun.write(file, im.bytes)
  const code =
    "import sys;from PIL import Image;sys.stdout.buffer.write(Image.open(sys.argv[1]).convert('RGB').resize((256,256),0).tobytes())"
  const px = Bun.spawnSync(['python3', '-I', '-c', code, file]).stdout
  looks.forEach((l, t) => {
    if (l.image < 0 || s.materials[l.image].image < 0) return
    let u = 0
    let v = 0
    for (let k = 0; k < 3; k++) {
      u += corner[t * 24 + k * 8 + 6] / 3
      v += corner[t * 24 + k * 8 + 7] / 3
    }
    const at =
      (Math.min(255, Math.floor((v - Math.floor(v)) * 256)) * 256 +
        Math.min(255, Math.floor((u - Math.floor(u)) * 256))) *
      3
    const [r, g, b] = [px[at] / 255, px[at + 1] / 255, px[at + 2] / 255]
    const hi = Math.max(r, g, b)
    const c = hi - Math.min(r, g, b)
    const hue =
      c < 0.01
        ? 0
        : (hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4) / 6
    l.image = -1
    if (l.code === 'head' || l.glass) return
    const p = m.palette!
    if (c / hi > (p.sat ?? 0.3) && Math.abs(hue - p.paint[0]) < p.paint[1])
      Object.assign(l, { ...LOOK.paint, part: l.part })
    else {
      l.color = [r ** 2.2, g ** 2.2, b ** 2.2]
      l.rough = 0.55
      l.metal = 0
    }
  })
}

/** Cuts a rectangle out of the body's own surface and lifts it off a little, so a sign follows the curve. */
function project(d: Decal, corner: number[], looks: Tagged[]) {
  const [axis, sign, a] = {
    left: [0, 1, 2],
    right: [0, -1, 2],
    front: [2, 1, 0],
    back: [2, -1, 0],
    top: [1, 1, 0]
  }[d.from]
  const b = d.from === 'top' ? 2 : 1
  const [l, lo, r, hi] = d.rect
  const [near, far] = d.depth ?? (sign > 0 ? [0.1, 99] : [-99, -0.1])
  const n = looks.length
  const best: { p: number[][] }[] = []
  for (let t = 0; t < n; t++) {
    if (looks[t].glass || looks[t].tex || looks[t].part.startsWith('wheel')) continue
    let p = [0, 1, 2].map(k => corner.slice(t * 24 + k * 8, t * 24 + k * 8 + 6))
    const e = [0, 1, 2].map(i => p[1][i] - p[0][i])
    const f = [0, 1, 2].map(i => p[2][i] - p[0][i])
    const g = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    const facing = (p[0][3 + axis] + p[1][3 + axis] + p[2][3 + axis]) * sign
    if (Math.abs(g[axis]) < 0.35 * Math.hypot(...g) || facing < 0.6) continue
    if (p.some(q => q[axis] < near || q[axis] > far)) continue
    for (const [ax, lim, dir] of [
      [a, Math.min(l, r), 1],
      [a, Math.max(l, r), -1],
      [b, Math.min(lo, hi), 1],
      [b, Math.max(lo, hi), -1]
    ] as const) {
      const out: number[][] = []
      p.forEach((q, i) => {
        const w = p[(i + 1) % p.length]
        const dq = (q[ax] - lim) * dir
        const dw = (w[ax] - lim) * dir
        if (dq >= 0) out.push(q)
        if (dq * dw < 0) out.push(q.map((v, k) => v + ((w[k] - v) * dq) / (dq - dw)))
      })
      p = out
      if (p.length < 3) break
    }
    if (p.length >= 3) best.push({ p })
  }
  for (const { p } of best) {
    const v = p.map(q => [
      q[0] + q[3] * 0.006 + (axis === 0 ? sign * 0.002 : 0),
      q[1] + q[4] * 0.006,
      q[2] + q[5] * 0.006 + (axis === 2 ? sign * 0.002 : 0),
      q[3],
      q[4],
      q[5],
      (q[a] - l) / (r - l),
      1 - (q[b] - lo) / (hi - lo)
    ])
    for (let i = 1; i + 1 < v.length; i++) {
      corner.push(...v[0], ...v[i], ...v[i + 1])
      looks.push({ ...LOOK.white, color: [1, 1, 1], rough: 0.35, tex: d.tex, ...d.look, image: -1 })
    }
  }
}

async function bake(name: string, list = false, draft = ''): Promise<Baked> {
  const m = MODELS[name]
  const t0 = performance.now()
  // Triangles: corners (8 floats each) plus a look and a source picture.
  let corner: number[] = []
  const looks: Tagged[] = []
  let s: Soup | null = null
  if (m.source) {
    s = await source(m.source, m.thin)
    const src = s
    const names = () =>
      Array.from(src.mat, (i, t) => `${src.nodes[src.node[t]]}|${src.materials[i].name}|`)
    const kept = (label: string[]) => Uint8Array.from(label, l => (m.without?.test(l) ? 0 : 1))
    const solid = kept(names())
    place(s, m, solid)
    if (m.above) {
      // A scan leaves its ground behind, once the vehicle has been measured without it.
      const held = [...solid.keys()].filter(t => solid[t])
      const corner = new Float32Array(held.length * 24)
      held.forEach((t, i) => {
        corner.set(src.corner.subarray(t * 24, t * 24 + 24), i * 24)
      })
      src.corner = corner
      src.mat = Int32Array.from(held, t => src.mat[t])
      src.node = Int32Array.from(held, t => src.node[t])
    }
    const known = new Map<Pick, Face[]>()
    const bounds = (r: Pick) => known.get(r) ?? (known.set(r, planes(r)).get(r) as Face[])
    const panels = m.rules.filter(r => r.slice).map(bounds)
    if (panels.length) slice(s, panels)
    const n = s.mat.length
    const label = names()
    const keep = kept(label)
    const p = pieces(s.corner, s.node, 2e-4)
    if (list) {
      const first = new Map<number, number>()
      for (let t = 0; t < n; t++) if (keep[t] && !first.has(p.id[t])) first.set(p.id[t], t)
      const rows = [...first].sort((a, b) => p.count[b[0]] - p.count[a[0]])
      for (const [i, t] of rows) {
        const b = p.boxes[i].map(v => v.toFixed(2))
        console.log(
          String(p.count[i]).padStart(6),
          `x ${b[0]} ${b[3]}  y ${b[1]} ${b[4]}  z ${b[2]} ${b[5]}`,
          `| ${src.materials[src.mat[t]].name.slice(0, 18)} | ${src.nodes[src.node[t]].split('/').slice(-2).join('/').slice(-40)}`
        )
      }
      process.exit()
    }
    // Where each loose piece sits in its picture, for picking out stickers.
    const marks = new Map<number, number[]>()
    if (m.rules.some(r => r.uv))
      for (let t = 0; t < n; t++) {
        const w = marks.get(p.id[t]) ?? [9, 9, -9, -9]
        for (let k = t * 24; k < t * 24 + 24; k += 8) {
          const [u, v] = [s.corner[k + 6], s.corner[k + 7]]
          w[0] = Math.min(w[0], u)
          w[1] = Math.min(w[1], v)
          w[2] = Math.max(w[2], u)
          w[3] = Math.max(w[3], v)
        }
        marks.set(p.id[t], w)
      }
    const tb = emptyBox()
    for (let t = 0; t < n; t++) {
      if (!keep[t]) continue
      const sm = s.materials[s.mat[t]]
      const look: Tagged = {
        color: [sm.color[0], sm.color[1], sm.color[2]],
        rough: sm.rough,
        metal: sm.metal,
        code: 'none',
        part: 'body',
        glass: sm.blend && sm.color[3] < 0.95,
        tex: '',
        image: s.mat[t],
        piece: p.id[t]
      }
      const o = t * 24
      tb.splice(0, 6, ...emptyBox())
      for (let k = 0; k < 3; k++)
        grow(tb, s.corner[o + k * 8], s.corner[o + k * 8 + 1], s.corner[o + k * 8 + 2])
      const mid = (tb[0] + tb[3]) / 2
      let drop = false
      for (const r of m.rules) {
        const whole = p.boxes[p.id[t]]
        if (r.match && !r.match.test(label[t])) continue
        if (r.not?.test(label[t])) continue
        if (r.count && (p.count[p.id[t]] < r.count[0] || p.count[p.id[t]] > r.count[1])) continue
        if (
          r.size &&
          Math.max(whole[3] - whole[0], whole[4] - whole[1], whole[5] - whole[2]) > r.size
        )
          continue
        const at = [mid, (tb[1] + tb[4]) / 2, (tb[2] + tb[5]) / 2]
        if (r.cut || r.slice ? !bounds(r).every(f => depth(f, at) >= 0) : !inside(whole, r.box))
          continue
        if (r.uv) {
          const w = marks.get(p.id[t])
          if (!w || w[0] < r.uv[0] || w[1] < r.uv[1] || w[2] > r.uv[2] || w[3] > r.uv[3]) continue
        }
        if (r.drop !== undefined) drop = r.drop
        if (r.swing) {
          const { at, angle } = r.swing
          const [cs, sn] = [Math.cos(angle), Math.sin(angle)]
          for (let k = o; k < o + 24; k += 8)
            for (const [e, x0, z0] of [
              [k, at[0], at[1]],
              [k + 3, 0, 0]
            ]) {
              const [x, z] = [src.corner[e] - x0, src.corner[e + 2] - z0]
              src.corner[e] = x * cs + z * sn + x0
              src.corner[e + 2] = z * cs - x * sn + z0
            }
        }
        for (let k = o; k < o + 24; k += 8)
          for (let a = 0; a < 3; a++)
            src.corner[k + a] += (r.move?.[a] ?? 0) + src.corner[k + 3 + a] * (r.inflate ?? 0)
        if (r.look) {
          Object.assign(look, r.look)
          if (r.look.color) look.image = -1
        }
        if (r.part) look.part = r.part.replace('*', mid > 0 ? 'L' : 'R')
        if (r.code) look.code = r.code === 'signal' ? (mid > 0 ? 'left' : 'right') : r.code
        if (r.glass !== undefined) look.glass = r.glass
        if (r.plain) look.image = -1
        if (r.rough !== undefined) look.rough = r.rough
        if (r.metal !== undefined) look.metal = r.metal
        if (r.tint) look.color = r.tint
      }
      if (drop) continue
      for (let k = o; k < o + 24; k++) corner.push(s.corner[k])
      looks.push(look)
    }
  }
  if (m.palette && s) await flatten(m, s, corner, looks)
  if (m.build) {
    const b = new Build()
    m.build(b)
    for (const v of b.corner) corner.push(v)
    for (const l of b.looks) looks.push({ ...l, image: -1 })
  }
  if (m.fix) {
    const r = m.fix({ corner, looks })
    corner = r.corner
    looks.splice(0, looks.length, ...r.looks)
  }
  for (const d of m.decals ?? []) project(d, corner, looks)
  const n = looks.length
  if (!n) throw new Error(`${name} has no triangles.`)
  // Lines up each triangle's winding with its normals, and fills in missing normals.
  for (let t = 0; t < n; t++) {
    const o = t * 24
    const [ax, ay, az, bx, by, bz] = [
      corner[o + 8] - corner[o],
      corner[o + 9] - corner[o + 1],
      corner[o + 10] - corner[o + 2],
      corner[o + 16] - corner[o],
      corner[o + 17] - corner[o + 1],
      corner[o + 18] - corner[o + 2]
    ]
    const f = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]
    const l = Math.hypot(f[0], f[1], f[2]) || 1
    let d = 0
    for (let k = 0; k < 3; k++) {
      const q = o + k * 8 + 3
      const ln = Math.hypot(corner[q], corner[q + 1], corner[q + 2])
      if (ln < 0.5 || !Number.isFinite(ln)) for (let e = 0; e < 3; e++) corner[q + e] = f[e] / l
      else d += corner[q] * f[0] + corner[q + 1] * f[1] + corner[q + 2] * f[2]
    }
    if (d < 0)
      for (let e = 0; e < 8; e++) {
        const v = corner[o + 8 + e]
        corner[o + 8 + e] = corner[o + 16 + e]
        corner[o + 16 + e] = v
      }
  }
  // Wheels sit at the ground whatever pose the model was saved in.
  const parts = [...new Set(looks.map(l => l.part))].sort((a, b) =>
    a === 'body' ? -1 : b === 'body' ? 1 : a < b ? -1 : 1
  )
  const partBox = new Map(parts.map(p => [p, emptyBox()]))
  const measure = () => {
    for (const b of partBox.values()) b.splice(0, 6, ...emptyBox())
    for (let t = 0; t < n; t++)
      for (let k = 0; k < 3; k++) {
        const o = t * 24 + k * 8
        grow(partBox.get(looks[t].part)!, corner[o], corner[o + 1], corner[o + 2])
      }
  }
  measure()
  if (m.level)
    for (const p of parts) {
      if (!p.startsWith('wheel')) continue
      const b = partBox.get(p)!
      for (let t = 0; t < n; t++)
        if (looks[t].part === p) for (let k = 0; k < 3; k++) corner[t * 24 + k * 8 + 1] -= b[1]
    }
  measure()

  // Textures: works out how far each picture repeats, and moves uvs into the first tile.
  const textures: Texture[] = []
  const used = new Map<string, number>()
  const span = new Map<string, [number, number]>()
  /** Materials that show the same picture with the same edits share one copy, even across two vehicles of one source. */
  const editOf = (q: Soup['materials'][number]) =>
    m.images?.findIndex(e => e.match.test(q.name)) ?? -1
  const keyOf = (l: Tagged) => {
    if (l.tex) return l.tex
    if (l.image < 0 || !s) return ''
    const q = s.materials[l.image]
    return q.image < 0 && q.normal < 0 && q.surface < 0
      ? ''
      : `${m.source}:${q.image}:${q.normal}:${q.surface}:${editOf(q)}`
  }
  const keys = looks.map(keyOf)
  for (let t = 0; t < n; t++) {
    if (!keys[t] || looks[t].tex) continue
    const o = t * 24
    for (const a of [6, 7]) {
      const lo = Math.floor(Math.min(corner[o + a], corner[o + 8 + a], corner[o + 16 + a]) + 1e-4)
      let hi = 0
      for (let k = 0; k < 3; k++) {
        corner[o + k * 8 + a] -= lo
        hi = Math.max(hi, corner[o + k * 8 + a])
      }
      const w = span.get(keys[t]) ?? [1, 1]
      w[a - 6] = Math.max(w[a - 6], Math.ceil(hi - 0.02))
      span.set(keys[t], w)
    }
  }
  // Shared pictures hold much that a model never shows, so each use keeps only its own corner of them.
  const crops = new Map<string, [number, number, number, number]>()
  if (m.crop) {
    for (let t = 0; t < n; t++) {
      if (!keys[t] || looks[t].tex) continue
      const c = crops.get(keys[t]) ?? [1, 1, 0, 0]
      for (let k = 0; k < 3; k++) {
        const o = t * 24 + k * 8 + 6
        c[0] = Math.min(c[0], corner[o])
        c[1] = Math.min(c[1], corner[o + 1])
        c[2] = Math.max(c[2], corner[o])
        c[3] = Math.max(c[3], corner[o + 1])
      }
      crops.set(keys[t], c)
    }
    for (const c of crops.values())
      for (const a of [0, 1]) {
        c[a] = Math.max(0, c[a] - 0.002)
        c[a + 2] = Math.min(1, Math.max(c[a + 2], c[a]) + 0.002)
      }
    for (let t = 0; t < n; t++) {
      const c = looks[t].tex ? undefined : crops.get(keys[t])
      if (!c) continue
      for (let k = 0; k < 3; k++)
        for (const a of [0, 1]) {
          const o = t * 24 + k * 8 + 6 + a
          corner[o] = (corner[o] - c[a]) / (c[a + 2] - c[a])
        }
    }
  }
  mkdirSync(path.join(cache, 'img'), { recursive: true })
  const write = async (i: number) => {
    if (i < 0 || !s) return ''
    const im = s.images[i]
    const f = path.join(
      cache,
      'img',
      `${m.source}_${i}.${im.mime.includes('png') ? 'png' : im.mime.includes('webp') ? 'webp' : 'jpg'}`
    )
    if (!existsSync(f)) await Bun.write(f, im.bytes)
    return f
  }
  for (let t = 0; t < n; t++) {
    const k = keys[t]
    if (!k || used.has(k)) continue
    used.set(k, textures.length)
    if (looks[t].tex) {
      textures.push({
        key: k,
        color: '',
        normal: '',
        surface: '',
        gloss: false,
        size: 0,
        repeat: [1, 1],
        ops: []
      })
      continue
    }
    const q = s!.materials[looks[t].image]
    const over = m.images?.find(e => e.match.test(q.name))
    const rep = span.get(k) ?? [1, 1]
    // Long repeats would eat the atlas, so they are cut and wrapped here.
    const lim = over?.repeat ?? 2
    const size = over?.size ?? m.texture ?? 512
    const tile: [number, number] = [Math.min(rep[0], lim), Math.min(rep[1], lim)]
    textures.push({
      key: `${k}:${size}:${tile}:${(crops.get(k) ?? []).map(v => v.toFixed(3))}`,
      color: await write(q.image),
      normal: await write(q.normal),
      surface: await write(q.surface),
      gloss: q.gloss,
      size,
      crop: crops.get(k),
      repeat: tile,
      ops: over?.ops ?? []
    })
  }
  for (let t = 0; t < n; t++) {
    if (!keys[t] || looks[t].tex) continue
    const r = textures[used.get(keys[t])!].repeat
    for (let k = 0; k < 3; k++)
      for (const a of [0, 1]) {
        const o = t * 24 + k * 8 + 6 + a
        corner[o] = Math.min(1, Math.max(0, corner[o] / r[a]))
      }
  }

  // Drops triangles nobody can see, first through clear glass, then again for far levels with solid windows.
  // Snapping to a fine grid makes neighbours share exact edges, so simplifying can't open cracks between them.
  for (let i = 0; i < corner.length; i += 8)
    for (let a = 0; a < 3; a++) corner[i + a] = Math.round(corner[i + a] * 4000) / 4000
  const all = Float32Array.from(corner)
  if (draft) {
    const rows = parts.map(
      p =>
        `${p} ${partBox
          .get(p)
          ?.map(v => v.toFixed(2))
          .join(' ')}`
    )
    console.log(`${name}: ${n} triangles\n${rows.join('\n')}`)
    const { serialize } = await import('node:v8')
    await Bun.write(
      draft,
      serialize({ corner: all, looks, boxes: Object.fromEntries(partBox), keys, textures })
    )
    process.exit()
  }
  const tris = (pick: (t: number) => boolean) => {
    const out: number[] = []
    for (let t = 0; t < n; t++)
      if (pick(t))
        for (let k = 0; k < 3; k++)
          out.push(all[t * 24 + k * 8], all[t * 24 + k * 8 + 1], all[t * 24 + k * 8 + 2])
    return new RayTree(Float32Array.from(out))
  }
  const open = tris(t => !looks[t].glass)
  const shut = tris(() => true)
  const dirs: number[][] = []
  for (let i = 0; i < 64; i++) {
    const y = 1 - (2 * (i + 0.5)) / 64
    const r = Math.sqrt(1 - y * y)
    const a = i * 2.399963
    dirs.push([Math.cos(a) * r + 1e-7, y + 1e-7, Math.sin(a) * r + 1e-7])
  }
  // Some source panels face inwards. A piece whose back sees far more sky than its front gets turned over.
  const faces = new Map<number, number[]>()
  looks.forEach((l, t) => {
    if (l.piece === undefined || l.glass) return
    const list = faces.get(l.piece) ?? []
    list.push(t)
    faces.set(l.piece, list)
  })
  for (const list of faces.values()) {
    let [front, back] = [0, 0]
    const skip = Math.max(1, Math.floor(list.length / 30))
    for (let i = 0; i < list.length; i += skip) {
      const o = list[i] * 24
      const at = [0, 1, 2].map(a => (all[o + a] + all[o + 8 + a] + all[o + 16 + a]) / 3)
      const nn = [3, 4, 5].map(a => all[o + a] + all[o + 8 + a] + all[o + 16 + a])
      for (let r = i % 3; r < 64; r += 3) {
        const d = dirs[r]
        if (
          open.blocked(
            at[0] + d[0] * 0.003,
            at[1] + d[1] * 0.003,
            at[2] + d[2] * 0.003,
            d[0],
            d[1],
            d[2],
            60
          )
        )
          continue
        if (d[0] * nn[0] + d[1] * nn[1] + d[2] * nn[2] > 0) front++
        else back++
      }
    }
    if (back < 12 || back < front * 2) continue
    for (const t of list) {
      const o = t * 24
      for (let k = 0; k < 3; k++) for (let a = 3; a < 6; a++) all[o + k * 8 + a] *= -1
      for (let e = 0; e < 8; e++)
        [all[o + 8 + e], all[o + 16 + e]] = [all[o + 16 + e], all[o + 8 + e]]
    }
  }
  const seen = (tree: RayTree, t: number, rays: number) => {
    const o = t * 24
    for (let q = 0; q < 4; q++) {
      const w =
        q === 3 ? [0.334, 0.333, 0.333] : [0.08, 0.08, 0.08].map((v, i) => (i === q ? 0.84 : v))
      const at = [0, 1, 2].map(
        a => w[0] * all[o + a] + w[1] * all[o + 8 + a] + w[2] * all[o + 16 + a]
      )
      for (let i = q; i < rays; i++) {
        const d = dirs[(i * 7) % 64]
        if (
          !tree.blocked(
            at[0] + d[0] * 0.002,
            at[1] + d[1] * 0.002,
            at[2] + d[2] * 0.002,
            d[0],
            d[1],
            d[2],
            60
          )
        )
          return true
      }
    }
    return false
  }
  const lod0: number[] = []
  const lod1: number[] = []
  for (let t = 0; t < n; t++) {
    // Closed windows only hide more, so anything already hidden needs no second test.
    const plain = seen(open, t, 28)
    if (plain || m.keepInside?.test(looks[t].part)) lod0.push(t)
    if (plain && seen(shut, t, 20)) lod1.push(t)
  }

  /** Merges triangles into shared vertices. */
  const weld = (list: number[], far: boolean) => {
    const ids = new Map<string, number>()
    const v: number[] = []
    const index = new Uint32Array(list.length * 3)
    list.forEach((t, i) => {
      const l = looks[t]
      const dark = far && l.glass
      const c = dark ? [0.012, 0.016, 0.018] : l.color
      const tail = [
        c[0],
        c[1],
        c[2],
        1,
        dark ? 0.06 : l.rough,
        dark ? 0 : l.metal,
        CODE[l.code],
        parts.indexOf(l.part),
        l.glass && !far ? 1 : 0,
        keys[t] && !dark ? used.get(keys[t])! : -1
      ]
      for (let k = 0; k < 3; k++) {
        const o = t * 24 + k * 8
        const key = `${all
          .subarray(o, o + 3)
          .map(e => Math.round(e * 5e3))
          .join()},${all
          .subarray(o + 3, o + 6)
          .map(e => Math.round(e * 24))
          .join()},${
          tail[9] < 0 && !/plate|Plate/.test(l.code)
            ? ''
            : all
                .subarray(o + 6, o + 8)
                .map(e => Math.round(e * 2048))
                .join()
        },${tail.join()}`
        let id = ids.get(key)
        if (id === undefined) {
          id = v.length / W
          ids.set(key, id)
          for (let e = 0; e < 8; e++) v.push(all[o + e])
          v.push(...tail)
        }
        index[i * 3 + k] = id
      }
    })
    return { v: Float32Array.from(v), index }
  }

  const sliced = m.rules.some(r => r.slice)
  const cut = (g: { v: Float32Array; index: Uint32Array }, target: number, level: number) => {
    const count = g.v.length / W
    const pos = new Float32Array(count * 3)
    const att = new Float32Array(count * 5)
    for (let i = 0; i < count; i++) {
      for (let e = 0; e < 3; e++) pos[i * 3 + e] = g.v[i * W + e]
      for (let e = 0; e < 5; e++) att[i * 5 + e] = g.v[i * W + 3 + e]
    }
    // Wheels get their own budget, or a big body would starve them into polygons.
    const groups = new Map<number, number[]>()
    // A door sliced out of the body is cut down on its own, so no triangle ends up with corners on both.
    const DOOR = 1000
    // Small things that only some vehicles wear stay whole up close, and are gone from afar.
    const EXTRA = 2000
    const worn = (p: number) => /^(charm|rack)$/.test(parts[p])
    const loose = (p: number) => sliced && parts[p].startsWith('door')
    for (let i = 0; i < g.index.length; i += 3) {
      const p = g.v[g.index[i] * W + 15]
      const isWheel = parts[p].startsWith('wheel')
      const code = g.v[g.index[i] * W + 14]
      const skin = m.skin && (code === CODE.paint || g.v[g.index[i] * W + 16])
      const key = isWheel ? p : worn(p) ? EXTRA + p : loose(p) ? DOOR + p : skin ? -2 : -1
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(g.index[i], g.index[i + 1], g.index[i + 2])
    }
    // Corners on the seam between a sliced door and the body stay where they are, so the seam stays shut.
    let lock: Uint8Array | null = null
    // Only up close, where doors open. Further out a dense seam would leave nothing to cut away.
    if (sliced && level === 0) {
      const owner = new Map<string, number>()
      const seam = new Set<string>()
      const at = (i: number) =>
        `${Math.round(pos[i * 3] * 5e3)},${Math.round(pos[i * 3 + 1] * 5e3)},${Math.round(pos[i * 3 + 2] * 5e3)}`
      const side = (i: number) => (loose(g.v[i * W + 15]) ? g.v[i * W + 15] : -1)
      for (let i = 0; i < count; i++) {
        const k = at(i)
        const o = owner.get(k)
        if (o === undefined) owner.set(k, side(i))
        else if (o !== side(i)) seam.add(k)
      }
      lock = Uint8Array.from({ length: count }, (_, i) => (seam.has(at(i)) ? 1 : 0))
    }
    const wheel = m.wheelTris?.[level] ?? [1100, 170, 28][level]
    let rest = target
    let plain = 0
    for (const [k, l] of groups)
      if (k >= 0 && k < DOOR) rest -= Math.min(wheel, l.length / 3)
      else if (k < EXTRA) plain += l.length / 3
    // A door keeps enough triangles to hold its window frame, however dense the body is. The body pays for them.
    const door = (l: number[]) =>
      Math.min(l.length / 3, Math.max((rest * l.length) / 3 / plain, [700, 180, 28][level]))
    let doors = 0
    for (const [k, l] of groups) if (k >= DOOR && k < EXTRA) doors += door(l)
    const out: number[] = []
    for (const [k, l] of groups) {
      if (k >= EXTRA) {
        if (level < (parts[k - EXTRA] === 'rack' ? 2 : 1)) for (const i of l) out.push(i)
        continue
      }
      const share = m.skin ? (k === -2 ? m.skin : 1 - m.skin) : 1
      const goal = Math.max(
        8,
        Math.floor(k >= DOOR ? door(l) : k >= 0 ? wheel : (rest - doors) * share)
      )
      let idx: Uint32Array = Uint32Array.from(l)
      if (l.length / 3 > goal) {
        // Tries careful cuts first, and settles for the closest one that keeps the shape.
        const soft = [0.2, 0.2, 0.2, 0.05, 0.05]
        const cut = (from: Uint32Array, weights: number[], flags: ('Permissive' | 'Prune')[]) =>
          MeshoptSimplifier.simplifyWithAttributes(
            from,
            pos,
            3,
            att,
            5,
            weights,
            lock,
            goal * 3,
            1,
            flags
          )[0]
        const far = level === 2
        // Permissive cuts may cross texture seams. Without it, seams lock up and the free parts collapse instead.
        let best = cut(
          idx,
          far ? soft : [0.4, 0.4, 0.4, 0.1, 0.1],
          level ? ['Permissive', 'Prune'] : ['Permissive']
        )
        const miss = (r: Uint32Array) => Math.abs(Math.log(Math.max(1, r.length / 3) / goal))
        // Sloppy cutting tears holes, so only the farthest level may use it.
        if (far && best.length / 3 > goal * 1.35) {
          const next = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, goal * 3, 1)[0]
          if (next.length / 3 > goal * 0.25 && miss(next) < miss(best)) best = next
        }
        idx = best
      }
      for (const i of idx) out.push(i)
    }
    return Uint32Array.from(out)
  }

  const reach = m.reach ?? 1.4
  const shade = (v: ArrayLike<number>, o: number, tree: RayTree) => {
    const [nx, ny, nz] = [v[o + 3], v[o + 4], v[o + 5]]
    let hit = 0
    let sum = 0
    for (const d of dirs) {
      const c = d[0] * nx + d[1] * ny + d[2] * nz
      if (c <= 0.05) continue
      sum += c
      if (
        tree.blocked(
          v[o] + nx * 0.012,
          v[o + 1] + ny * 0.012,
          v[o + 2] + nz * 0.012,
          d[0],
          d[1],
          d[2],
          reach
        )
      )
        hit += c
    }
    return sum ? 1 - hit / sum : 1
  }

  /** Bakes occlusion, then splits long edges where it changes, so big panels don't smear shadow across themselves. */
  const finish = (
    source: Float32Array,
    index: Uint32Array,
    tree: RayTree,
    rounds: number,
    step = 0.14
  ) => {
    const v = Array.from(source)
    let idx = Array.from(index)
    const used = new Set(idx)
    for (const i of used) v[i * W + 11] = shade(v, i * W, tree)
    const where = (i: number) =>
      `${Math.round(v[i * W] * 4000)},${Math.round(v[i * W + 1] * 4000)},${Math.round(v[i * W + 2] * 4000)}`
    for (let round = 0; round < rounds; round++) {
      const place = new Map<number, string>()
      const spot = (i: number) => {
        let k = place.get(i)
        if (!k) {
          k = where(i)
          place.set(i, k)
        }
        return k
      }
      const key = (a: number, b: number) => {
        const [p, q] = [spot(a), spot(b)]
        return p < q ? `${p}|${q}` : `${q}|${p}`
      }
      // Both sides of an edge must agree, so the choice is made per place, not per triangle.
      const split = new Set<string>()
      for (let i = 0; i < idx.length; i += 3)
        for (let k = 0; k < 3; k++) {
          const [a, b] = [idx[i + k], idx[i + ((k + 1) % 3)]]
          const long = Math.hypot(
            v[a * W] - v[b * W],
            v[a * W + 1] - v[b * W + 1],
            v[a * W + 2] - v[b * W + 2]
          )
          if (
            (long > 0.3 * (m.reach ? 1.3 : 1) && Math.abs(v[a * W + 11] - v[b * W + 11]) > step) ||
            (rounds > 1 && m.facet && long > m.facet)
          )
            split.add(key(a, b))
        }
      if (!split.size) break
      const middle = new Map<string, number>()
      const half = (a: number, b: number) => {
        if (!split.has(key(a, b))) return -1
        const id = a < b ? `${a},${b}` : `${b},${a}`
        let at = middle.get(id)
        if (at === undefined) {
          at = v.length / W
          middle.set(id, at)
          for (let e = 0; e < W; e++)
            v.push(e < 8 ? (v[a * W + e] + v[b * W + e]) / 2 : v[a * W + e])
          const l = Math.hypot(v[at * W + 3], v[at * W + 4], v[at * W + 5]) || 1
          for (let e = 3; e < 6; e++) v[at * W + e] /= l
          v[at * W + 11] = shade(v, at * W, tree)
        }
        return at
      }
      const next: number[] = []
      for (let i = 0; i < idx.length; i += 3) {
        const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]]
        const [x, y, z] = [half(a, b), half(b, c), half(c, a)]
        if (x < 0 && y < 0 && z < 0) next.push(a, b, c)
        else if (x >= 0 && y >= 0 && z >= 0) next.push(a, x, z, x, b, y, z, y, c, x, y, z)
        else {
          // Fan out from a split corner so every new edge stays inside the triangle.
          const ring = [a, x, b, y, c, z].filter(q => q >= 0)
          const start = ring.findIndex(q => q === x || q === y || q === z)
          for (let k = 1; k + 1 < ring.length; k++)
            next.push(
              ring[start],
              ring[(start + k) % ring.length],
              ring[(start + k + 1) % ring.length]
            )
        }
      }
      idx = next
    }
    const solid: number[] = []
    const clear: number[] = []
    for (let i = 0; i < idx.length; i += 3)
      (v[idx[i] * W + 16] ? clear : solid).push(idx[i], idx[i + 1], idx[i + 2])
    const order = Uint32Array.from([...solid, ...clear])
    const [remap, unique] = MeshoptEncoder.reorderMesh(order, true, true)
    const out = new Float32Array(unique * W)
    for (let i = 0; i < remap.length; i++)
      if (remap[i] !== 0xffffffff) for (let e = 0; e < W; e++) out[remap[i] * W + e] = v[i * W + e]
    // reorderMesh sorts triangles for the cache, so glass has to be split out again.
    const first: number[] = []
    const last: number[] = []
    for (let i = 0; i < order.length; i += 3)
      (out[order[i] * W + 16] ? last : first).push(order[i], order[i + 1], order[i + 2])
    return { vertex: out, index: Uint32Array.from([...first, ...last]), solid: first.length }
  }

  const near = weld(lod0, false)
  const far = weld(lod1, true)
  const budget = m.tris
  const lods = [
    finish(near.v, cut(near, budget[0], 0), open, 3),
    finish(far.v, cut(far, budget[1], 1), shut, 1, 0.3),
    finish(far.v, cut(far, budget[2], 2), shut, 0)
  ]
  const box = emptyBox()
  for (const b of partBox.values()) {
    grow(box, b[0], b[1], b[2])
    grow(box, b[3], b[4], b[5])
  }
  console.log(
    `${name}: ${n} triangles in, ${lod0.length} seen, ${lods.map(l => l.index.length / 3).join(' / ')} out, ${parts.length} parts, ${((performance.now() - t0) / 1000).toFixed(1)}s`
  )
  return {
    name,
    parts: parts.map(p => {
      const b = partBox.get(p)!
      return { name: p, pivot: m.pivots?.[p] ?? [0, 1, 2].map(a => (b[a] + b[a + 3]) / 2), box: b }
    }),
    box,
    lods,
    textures
  }
}

if (!isMainThread) {
  await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready])
  parentPort!.postMessage(await bake(workerData.name))
} else {
  const args = process.argv.slice(2)
  if (args[0] === '--list') {
    await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready])
    await bake(args[1], true)
    process.exit()
  }
  if (args[0] === '--draft') {
    await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready])
    await bake(args[1], false, args[2])
  }
  await MeshoptEncoder.ready
  mkdirSync(cache, { recursive: true })
  const names = Object.keys(MODELS)
  const saved = (n: string) => path.join(cache, `${n}.baked`)
  const todo = names.filter(n => !args.length || args.includes(n) || !existsSync(saved(n)))
  const { deserialize, serialize } = await import('node:v8')
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(3, todo.length) }, async () => {
      while (next < todo.length) {
        const name = todo[next++]
        const r = await new Promise<Baked>((ok, bad) => {
          const w = new Worker(import.meta.path, { workerData: { name } })
          w.once('message', v => {
            ok(v)
            w.terminate()
          })
          w.once('error', (e: Error) => bad(new Error(`${name}: ${e.message}`)))
        })
        await Bun.write(saved(name), serialize(r))
      }
    })
  )
  const all: Baked[] = []
  for (const n of names) all.push(deserialize(Buffer.from(await Bun.file(saved(n)).arrayBuffer())))

  // Textures first, because vertices need to know where each picture landed.
  const list = new Map<string, Texture>()
  for (const b of all) for (const t of b.textures) list.set(t.key, t)
  await Bun.write(path.join(cache, 'atlas.json'), JSON.stringify([...list.values()]))
  const py = Bun.spawnSync(
    [
      'python3',
      path.join(import.meta.dirname, 'bake_vehicles_atlas.py'),
      path.join(cache, 'atlas.json')
    ],
    {
      stdout: 'pipe',
      stderr: 'inherit'
    }
  )
  if (py.exitCode) throw new Error('Packing the vehicle atlas failed.')
  /** key to [x, y, w, h] in 0 to 1. */
  const rects: Record<string, number[]> = JSON.parse(py.stdout.toString())

  const chunks: Uint8Array[] = []
  let at = 0
  const put = (b: Uint8Array) => {
    const o = at
    chunks.push(b)
    at += b.length
    const pad = (4 - (at % 4)) % 4
    if (pad) chunks.push(new Uint8Array(pad))
    at += pad
    return [o, b.length]
  }
  const head: Record<string, unknown> = {}
  for (const b of all) {
    const size = [b.box[3] - b.box[0], b.box[4] - b.box[1], b.box[5] - b.box[2]].map(v =>
      Math.max(v, 1e-3)
    )
    head[b.name] = {
      box: b.box,
      parts: b.parts,
      lods: b.lods.map(l => {
        const count = l.vertex.length / W
        const out = new Uint8Array(count * 24)
        const d = new DataView(out.buffer)
        const u8 = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255)
        for (let i = 0; i < count; i++) {
          const o = i * W
          const v = l.vertex
          const q = i * 24
          for (let a = 0; a < 3; a++)
            d.setUint16(
              q + a * 2,
              Math.round(Math.min(1, Math.max(0, (v[o + a] - b.box[a]) / size[a])) * 65535),
              true
            )
          for (let a = 0; a < 3; a++)
            d.setInt8(q + 8 + a, Math.round(Math.min(1, Math.max(-1, v[o + 3 + a])) * 127))
          const t = v[o + 17] >= 0 ? rects[b.textures[v[o + 17]].key] : null
          const plate = v[o + 14] >= CODE.plate && v[o + 14] <= CODE.yellowPlate2
          const r = plate ? [0, 0, 1, 1] : (t ?? [...rects.white.slice(0, 2), 0, 0])
          d.setUint16(q + 12, Math.round((r[0] + v[o + 6] * r[2]) * 65535), true)
          d.setUint16(q + 14, Math.round((r[1] + v[o + 7] * r[3]) * 65535), true)
          for (let a = 0; a < 3; a++) out[q + 16 + a] = u8(v[o + 8 + a] ** (1 / 2.2))
          out[q + 19] = u8(v[o + 11])
          out[q + 20] = u8(v[o + 12])
          out[q + 21] = u8(v[o + 13])
          out[q + 22] = v[o + 14]
          out[q + 23] = v[o + 15]
        }
        return {
          vertices: count,
          indices: l.index.length,
          solid: l.solid,
          v: put(MeshoptEncoder.encodeVertexBuffer(out, count, 24)),
          i: put(
            MeshoptEncoder.encodeIndexBuffer(new Uint8Array(l.index.buffer), l.index.length, 4)
          )
        }
      })
    }
  }
  const json = new TextEncoder().encode(JSON.stringify({ kinds: head, glyphs: rects.glyphs }))
  const lead = new Uint8Array(4 + json.length + ((4 - (json.length % 4)) % 4)).fill(32)
  new DataView(lead.buffer).setUint32(0, lead.length - 4, true)
  lead.set(json, 4)
  const out = path.join(root, 'public/vehicles')
  mkdirSync(out, { recursive: true })
  await Bun.write(path.join(out, 'fleet.bin'), Buffer.concat([lead, ...chunks]))
  console.log(
    `Wrote fleet.bin, ${((lead.length + at) / 1e6).toFixed(1)} MB, ${list.size} pictures.`
  )
}

export type { Code }
