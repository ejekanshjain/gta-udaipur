/**
 * Stage 3 of the people bake. Builds one skinned mesh per look: a body, a head, a face, and simulated or modelled clothes.
 * Writes public/people/<look>.bin and the layout that tools/bake_people_textures.py paints into.
 *
 * Usage: bun tools/bake_people_mesh.mjs [look ...]
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'
import { Rest, Rig } from '../src/people/rig.ts'
import { SLOTS } from '../src/people/skeleton.ts'
import { drape, Field, gridTris } from './bake_people_cloth.mjs'
import { Hair, tones } from './bake_people_hair.mjs'
import {
  BONE,
  BONES,
  FACE_AT,
  FACE as FACIAL,
  load,
  NB,
  OUT,
  PANELS,
  pack,
  ROOT,
  SRC,
  unpack
} from './bake_people_lib.mjs'
import { CUTS, LOOKS } from './bake_people_looks.mjs'

const CACHE = path.join(ROOT, 'node_modules/.cache/people')
mkdirSync(CACHE, { recursive: true })
await MeshoptSimplifier.ready

const bodies = new Map()
const avatar = n => {
  if (!bodies.has(n)) bodies.set(n, load(path.join(SRC, 'bodies', `${n}.bin.gz`)))
  return bodies.get(n)
}
const clips = unpack(gunzipSync(readFileSync(path.join(OUT, 'clips.bin'))))
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const lerp = (a, b, t) => a + (b - a) * t
const sum = (a, b, k = 1) => a.map((v, i) => v + b[i] * k)

/** Rectangles in 1/1024ths of the atlas. The face gets full source resolution and the rest of the head gets less. */
export function layout(look) {
  const r = {
    body: [0, 0, 624, 624],
    face: [624, 0, 400, 400],
    head: [624, 400, 400, 400],
    opacity: [800, 800, 224, 224],
    neck: [624, 800, 176, 100],
    hair: [624, 900, 88, 124],
    gear: [712, 900, 88, 124]
  }
  const tiles = Object.entries(look.tiles ?? {})
  const total = tiles.reduce((a, [, t]) => a + (t.size ?? 1), 0)
  let x = 0
  if (look.gear) {
    // No wearer is drawn, so the cloth gets nearly the whole sheet.
    for (const [i, k] of ['body', 'face', 'head', 'opacity', 'neck', 'hair'].entries())
      r[k] = [i * 32, 0, 32, 32]
    r.gear = [200, 0, 400, 32]
    for (const [i, [n]] of tiles.entries())
      r[n] = [(i * 1024) / tiles.length, 40, 1024 / tiles.length, 984]
    return r
  }
  for (const [n, t] of tiles) {
    const w = Math.round((624 * (t.size ?? 1)) / total)
    r[n] = [x, 624, w, 400]
    x += w
  }
  return r
}
const FACE = [0.3, 0.12, 0.4, 0.4]
/** Neck and chest skin that a body keeps when it borrows a head. */
const NECK = [0, 0.42, 1, 0.42]

class Builder {
  pos = []
  uv = []
  si = []
  sw = []
  tri = []
  /** Per triangle: the simplifier may drop these early. */
  small = []

  constructor(rects) {
    this.rects = rects
  }

  vertex(p, uv, rect, si, sw) {
    const [x, y, w, h] = this.rects[rect]
    const m = 1.5
    this.pos.push(...p)
    this.uv.push(
      (x + m + Math.min(1, Math.max(0, uv[0])) * (w - 2 * m)) / 1024,
      (y + m + Math.min(1, Math.max(0, uv[1])) * (h - 2 * m)) / 1024
    )
    this.si.push(...si)
    this.sw.push(...sw)
    return this.pos.length / 3 - 1
  }
}

/** Skinning matrices as quaternion and offset for one pose of a rig. */
function skinning(rig) {
  const { rest } = rig
  const m = []
  for (let b = 0; b < SLOTS; b++) {
    const s = b < NB ? b : b < FACE_AT ? 0 : BONE.Head
    const q = rig.rot.slice(s * 4, s * 4 + 4)
    const r = rest.rot.slice(s * 4, s * 4 + 4)
    const [ax, ay, az, aw] = q
    const [bx, by, bz, bw] = [-r[0], -r[1], -r[2], r[3]]
    const x = aw * bx + ax * bw + ay * bz - az * by
    const y = aw * by - ax * bz + ay * bw + az * bx
    const z = aw * bz + ax * by - ay * bx + az * bw
    const w = aw * bw - ax * bx - ay * by - az * bz
    const R = [
      1 - 2 * (y * y + z * z),
      2 * (x * y - w * z),
      2 * (x * z + w * y),
      2 * (x * y + w * z),
      1 - 2 * (x * x + z * z),
      2 * (y * z - w * x),
      2 * (x * z - w * y),
      2 * (y * z + w * x),
      1 - 2 * (x * x + y * y)
    ]
    const p = rest.pos.slice(s * 3, s * 3 + 3)
    const t = [0, 1, 2].map(
      k => rig.pos[s * 3 + k] - (R[k * 3] * p[0] + R[k * 3 + 1] * p[1] + R[k * 3 + 2] * p[2])
    )
    m.push([...R, ...t])
  }
  return m
}

const blend = (mats, si, sw) => {
  const m = new Array(12).fill(0)
  let s = 0
  for (let k = 0; k < 4; k++) s += sw[k]
  for (let k = 0; k < 4; k++)
    if (sw[k]) for (let i = 0; i < 12; i++) m[i] += (mats[si[k]][i] * sw[k]) / s
  return m
}
const apply = (m, p) =>
  [0, 1, 2].map(k => m[k * 3] * p[0] + m[k * 3 + 1] * p[1] + m[k * 3 + 2] * p[2] + m[9 + k])
function unapply(m, p) {
  const [a, b, c, d, e, f, g, h, i] = m
  const q = [p[0] - m[9], p[1] - m[10], p[2] - m[11]]
  const D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  return [
    ((e * i - f * h) * q[0] + (c * h - b * i) * q[1] + (b * f - c * e) * q[2]) / D,
    ((f * g - d * i) * q[0] + (a * i - c * g) * q[1] + (c * d - a * f) * q[2]) / D,
    ((d * h - e * g) * q[0] + (b * g - a * h) * q[1] + (a * e - b * d) * q[2]) / D
  ]
}

const top4 = w => {
  const t = [...w]
    .filter(e => e[1] > 0.01)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
  const s = t.reduce((a, b) => a + b[1], 0) || 1
  const si = [0, 0, 0, 0]
  const sw = [0, 0, 0, 0]
  t.forEach(([b, v], i) => {
    si[i] = b
    sw[i] = Math.round((v / s) * 255)
  })
  sw[0] += 255 - sw.reduce((a, b) => a + b, 0)
  return [si, sw]
}

/** Everything a garment needs to know about the person wearing it. */
class Wearer {
  constructor(look) {
    this.look = look
    const b = avatar(look.body)
    this.rest = new Rest(b.bind)
    this.b = new Builder(layout(look))
    // Clothes are simulated in a standing pose with the arms down, then moved back to the bind pose.
    this.rig = new Rig(this.rest)
    const c = clips.clips[look.sex === 'f' ? 'f_breathe' : 'm_breathe']
    for (let i = 0; i < NB * 4; i++) this.rig.local[i] = clips.rot[c.at * NB * 4 + i] / 32767
    this.rig.hips.set([0, this.rest.hipHeight - 0.004, 0])
    this.rig.fk()
    this.mats = skinning(this.rig)
    this.joint = (n, posed = true) => [
      ...(posed ? this.rig : this.rest).pos.slice(BONE[n] * 3, BONE[n] * 3 + 3)
    ]
  }

  /** Bind-pose vertices moved into the standing pose. */
  posed(from = 0) {
    const { pos, si, sw } = this.b
    const out = new Float32Array(pos.length)
    for (let v = from; v < pos.length / 3; v++)
      out.set(
        apply(
          blend(this.mats, si.slice(v * 4, v * 4 + 4), sw.slice(v * 4, v * 4 + 4)),
          pos.slice(v * 3, v * 3 + 3)
        ),
        v * 3
      )
    return out
  }

  /** Coordinate of a head vertex in the source head texture, or null for other parts. */
  headUv(v) {
    for (const r of ['face', 'head']) {
      const [x, y, w, h] = this.b.rects[r]
      const [s, t] = [this.b.uv[v * 2] * 1024 - x - 1.5, this.b.uv[v * 2 + 1] * 1024 - y - 1.5]
      if (s < -0.1 || t < -0.1 || s > w - 2.9 || t > h - 2.9) continue
      const q = [s / (w - 3), t / (h - 3)]
      return r === 'face' ? [FACE[0] + q[0] * FACE[2], FACE[1] + q[1] * FACE[3]] : q
    }
    return null
  }

  /** Freezes the current mesh as the surface that later clothes rest on. */
  snapshot() {
    const pos = this.posed()
    const { si, sw } = this.b
    const main = v => {
      let k = 0
      for (let i = 1; i < 4; i++) if (sw[v * 4 + i] > sw[v * 4 + k]) k = i
      const b = si[v * 4 + k]
      return b < NB ? BONES[b][0] : b < FACE_AT ? 'Panel' : `Head.${FACIAL[b - FACE_AT]}`
    }
    const names = Array.from({ length: pos.length / 3 }, (_, v) => main(v))
    const pick = re => {
      const t = []
      const { tri } = this.b
      for (let i = 0; i < tri.length; i += 3)
        if (!re.test(names[tri[i]]) && !re.test(names[tri[i + 1]]) && !re.test(names[tri[i + 2]]))
          t.push(tri[i], tri[i + 1], tri[i + 2])
      return t
    }
    this.skin = pos
    this.names = names
    this.base ??= names.length
    this.pick = pick
    this.count = names.length
    this.fields = {}
  }

  /** Collision surface of a part of the body. far reaches 13 cm instead of 4, to find the skin under cloth that starts off it. */
  field(kind, far = false) {
    this.fields[kind + far] ??= new Field(
      this.skin,
      this.pick(
        {
          torso: /Hand|Finger|Forearm|Calf|Foot|Toe/,
          all: /Hand|Finger/,
          legs: /Hand|Finger|Arm|Clav|Head|Neck|Eye|Jaw/
        }[kind]
      ),
      far ? { cell: 0.016, reach: 0.13 } : {}
    )
    return this.fields[kind + far]
  }

  /** First surface hit when looking from outside towards c along -d. Returns the distance from c. */
  reach(c, d, re = /Hand|Finger|Arm|Forearm/, limit = 9) {
    this.rays ??= new Map()
    if (!this.rays.has(re.source)) this.rays.set(re.source, this.pick(re))
    const t = this.rays.get(re.source)
    const p = this.skin
    let best = 0
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i] * 3
      const b = t[i + 1] * 3
      const e = t[i + 2] * 3
      const e1x = p[b] - p[a],
        e1y = p[b + 1] - p[a + 1],
        e1z = p[b + 2] - p[a + 2]
      const e2x = p[e] - p[a],
        e2y = p[e + 1] - p[a + 1],
        e2z = p[e + 2] - p[a + 2]
      const hx = d[1] * e2z - d[2] * e2y,
        hy = d[2] * e2x - d[0] * e2z,
        hz = d[0] * e2y - d[1] * e2x
      const det = e1x * hx + e1y * hy + e1z * hz
      if (Math.abs(det) < 1e-12) continue
      const sx = c[0] - p[a],
        sy = c[1] - p[a + 1],
        sz = c[2] - p[a + 2]
      const u = (sx * hx + sy * hy + sz * hz) / det
      if (u < 0 || u > 1) continue
      const qx = sy * e1z - sz * e1y,
        qy = sz * e1x - sx * e1z,
        qz = sx * e1y - sy * e1x
      const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det
      if (v < 0 || u + v > 1) continue
      const w = (e2x * qx + e2y * qy + e2z * qz) / det
      if (w > best && w < limit) best = w
    }
    return best
  }

  /** Blended weights of the closest skin vertices to a posed point. */
  weigh(p, only = /./) {
    const near = []
    let far = 1e9
    for (let v = 0; v < this.count; v++) {
      const d =
        (this.skin[v * 3] - p[0]) ** 2 +
        (this.skin[v * 3 + 1] - p[1]) ** 2 +
        (this.skin[v * 3 + 2] - p[2]) ** 2
      if (d > far || !only.test(this.names[v])) continue
      near.push([d, v])
      if (near.length > 24) {
        near.sort((a, b) => a[0] - b[0])
        near.length = 12
        far = near[11][0]
      }
    }
    near.sort((a, b) => a[0] - b[0])
    const w = new Map()
    for (const [d, v] of near.slice(0, 12)) {
      const k = 1 / (d + 0.0004)
      for (let i = 0; i < 4; i++) {
        const s = this.b.sw[v * 4 + i]
        if (s) w.set(this.b.si[v * 4 + i], (w.get(this.b.si[v * 4 + i]) ?? 0) + s * k)
      }
    }
    const t = [...w.values()].reduce((a, b) => a + b, 0)
    for (const [k, v] of w) w.set(k, v / t)
    return w
  }

  /**
   * Whether a grid's natural winding faces away from its core, so shadows and light treat it as an outer surface.
   * The core is the body's axis, or the middle of each row or column for tubes.
   */
  outward(x, nu, nv, closed, core) {
    const p = v => [x[v * 3], x[v * 3 + 1], x[v * 3 + 2]]
    const mean = ids => ids.reduce((a, v) => sum(a, p(v)), [0, 0, 0]).map(q => q / ids.length)
    const rows = Array.from({ length: nv }, (_, j) =>
      mean(Array.from({ length: nu }, (_, i) => j * nu + i))
    )
    const cols = Array.from({ length: nu }, (_, i) =>
      mean(Array.from({ length: nv }, (_, j) => j * nu + i))
    )
    let score = 0
    for (const [j, i] of Array.from({ length: (nv - 1) * nu }, (_, k) => [
      Math.floor(k / nu),
      k % nu
    ])) {
      if (!closed && i === nu - 1) continue
      const [a, b, c] = [p(j * nu + i), p(j * nu + ((i + 1) % nu)), p((j + 1) * nu + i)]
      const u = b.map((q, k) => q - a[k])
      const v = c.map((q, k) => q - a[k])
      const from = core === 'row' ? rows[j] : core === 'column' ? cols[i] : [0, a[1], 0]
      const d = a.map((q, k) => q - from[k])
      score +=
        (u[1] * v[2] - u[2] * v[1]) * d[0] +
        (u[2] * v[0] - u[0] * v[2]) * d[1] +
        (u[0] * v[1] - u[1] * v[0]) * d[2]
    }
    return score > 0
  }

  /**
   * Adds a grid of posed points as cloth. uv maps grid coordinates to the tile and weight gives bone weights.
   * repeat splits the grid so the tile runs around it several times.
   */
  grid(
    x,
    nu,
    nv,
    {
      closed = false,
      tile,
      uv,
      weight,
      repeat = 1,
      blur = 0,
      core = closed ? 'row' : 'axis',
      outline = false
    }
  ) {
    const flip = this.outward(x, nu, nv, closed, core)
    const cols = closed ? nu + 1 : nu
    let w = []
    for (let v = 0; v < nu * nv; v++)
      w.push(
        weight(
          [x[v * 3], x[v * 3 + 1], x[v * 3 + 2]],
          (v % nu) / (cols - 1),
          Math.floor(v / nu) / (nv - 1)
        )
      )
    for (let pass = 0; pass < blur; pass++)
      w = w.map((m, v) => {
        const i = v % nu
        const j = Math.floor(v / nu)
        const o = new Map([...m].map(([k, s]) => [k, s * 0.4]))
        const add = (a, b) => {
          a = closed ? (a + nu) % nu : Math.min(nu - 1, Math.max(0, a))
          b = Math.min(nv - 1, Math.max(0, b))
          for (const [k, s] of w[b * nu + a]) o.set(k, (o.get(k) ?? 0) + s * 0.15)
        }
        add(i - 1, j)
        add(i + 1, j)
        add(i, j - 1)
        add(i, j + 1)
        return o
      })
    const per = (cols - 1) / repeat
    for (let r = 0; r < repeat; r++) {
      const a = Math.round(r * per)
      const e = Math.round((r + 1) * per)
      const id = []
      for (let j = 0; j < nv; j++)
        for (let i = a; i <= e; i++) {
          const v = j * nu + (i % nu)
          const [si, sw] = top4(w[v])
          const p = unapply(blend(this.mats, si, sw), [x[v * 3], x[v * 3 + 1], x[v * 3 + 2]])
          const [s, t] = (uv ?? ((q, z) => [q, z]))((i - a) / (e - a), j / (nv - 1))
          id.push(this.b.vertex(p, [s, t], tile, si, sw))
        }
      const n = e - a + 1
      // The middle detail level keeps the corners and a few edge points, or a loose end shrinks to a spike.
      if (outline) {
        this.keep ??= new Set()
        for (let j = 0; j < nv; j += Math.max(1, Math.round(nv / 8)))
          this.keep.add(id[j * n]).add(id[j * n + n - 1])
        for (const j of [0, nv - 1])
          for (const i of [0, n >> 1, n - 1]) this.keep.add(id[j * n + i])
      }
      const t = gridTris(n, nv, false)
      for (let k = 0; k < t.length; k += 3)
        flip
          ? this.b.tri.push(id[t[k]], id[t[k + 1]], id[t[k + 2]])
          : this.b.tri.push(id[t[k]], id[t[k + 2]], id[t[k + 1]])
    }
  }

  /**
   * Sinks hair and scalp under headwear so nothing pokes through. test gets bind-pose points.
   * lid is a plane as { o, up, max }: nothing stays more than max above it.
   */
  sink(test, by = 0.014, lid) {
    const { pos, si } = this.b
    const c = [0, this.joint('Head', false)[1] + 0.1, this.joint('Head', false)[2] + 0.02]
    this.lid = test
    for (let v = 0; v < this.base; v++) {
      const p = pos.slice(v * 3, v * 3 + 3)
      if (si[v * 4] !== BONE.Head || !test(p)) continue
      const d = p.map((q, k) => q - c[k])
      const l = Math.hypot(...d)
      for (let k = 0; k < 3; k++) pos[v * 3 + k] = c[k] + (d[k] / l) * Math.max(0.03, l - by)
      if (!lid) continue
      const high =
        [0, 1, 2].reduce((a, k) => a + (pos[v * 3 + k] - lid.o[k]) * lid.up[k], 0) - lid.max
      if (high > 0) for (let k = 0; k < 3; k++) pos[v * 3 + k] -= lid.up[k] * high
    }
  }
}

const HEAD = new Map([[BONE.Head, 1]])

/** A small eight-sided bead. */
function bead(w, p, r, uv, weights) {
  const [si, sw] = top4(weights)
  const id = [
    [0, 1, 0],
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, 0, -1]
  ].map(d => w.b.vertex(sum(p, d, r), uv, 'gear', si, sw))
  for (const [q, a, b] of [
    [0, 3, 2],
    [0, 4, 3],
    [0, 5, 4],
    [0, 2, 5],
    [1, 2, 3],
    [1, 3, 4],
    [1, 4, 5],
    [1, 5, 2]
  ])
    w.b.tri.push(id[q], id[a], id[b])
}

/** A thin ring of radius r around c, in the plane of the directions e and f. */
function ring(w, c, r, thick, uv, weight, e = [1, 0, 0], f = [0, 0, 1]) {
  const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
  const x = []
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2
      const b = (j / 5) * Math.PI * 2
      const q = r + Math.cos(b) * thick
      x.push(...sum(sum(sum(c, e, Math.cos(a) * q), f, Math.sin(a) * q), n, Math.sin(b) * thick))
    }
  // Close the tube by repeating its first row.
  x.push(...x.slice(0, 54))
  w.gridBind(x, 18, 6, { closed: true, tile: 'gear', uv: () => uv, weight, core: 'row' })
}
/** Weights for a skirt point: the waist follows the hips and the rest follows the two nearest panels. */
const panels = (p, c, waist, knee) => {
  const a = Math.atan2(p[0] - c[0], p[2] - c[2])
  const f = ((((a / (Math.PI * 2)) * PANELS) % PANELS) + PANELS) % PANELS
  const i = Math.floor(f)
  const t = smooth(0, 1, f - i)
  const hip = 1 - smooth(waist - 0.02, waist - 0.16, p[1])
  const low = smooth(knee + 0.09, knee - 0.09, p[1])
  const w = new Map([[BONE.Pelvis, hip]])
  for (const [j, s] of [
    [i % PANELS, 1 - t],
    [(i + 1) % PANELS, t]
  ]) {
    w.set(NB + j, (w.get(NB + j) ?? 0) + s * (1 - hip) * (1 - low))
    w.set(NB + PANELS + j, (w.get(NB + PANELS + j) ?? 0) + s * (1 - hip) * low)
  }
  return w
}

const WEAR = {
  /** Skirts of every kind. flare is the hem length in metres and pleats adds a saree's front folds. */
  skirt(
    w,
    {
      tile = 'skirt',
      waist = 0.06,
      hem = 0.05,
      flare = 3,
      folds = 14,
      pleats = 0,
      nu = 84,
      nv = 18,
      gap = 0.007,
      repeat = 3,
      start = 0.006
    }
  ) {
    const hips = w.joint('Pelvis')
    const top = hips[1] + waist
    const c = [0, top, hips[2] - 0.01]
    const ring = Array.from({ length: nu }, (_, i) => {
      const a = (i / nu) * Math.PI * 2
      const d = [Math.sin(a), 0, Math.cos(a)]
      return Math.max(w.reach(c, d, /Hand|Finger|Arm|Forearm/), 0.07) + start
    })
    const smoothRing = ring.map(
      (_, i) => [-2, -1, 0, 1, 2].reduce((a, k) => a + ring[(i + k + nu) % nu], 0) / 5
    )
    const girth = smoothRing.reduce((a, r) => a + r, 0) * ((Math.PI * 2) / nu)
    const len = top - hem
    const around = j => lerp(girth, flare, (j / (nv - 1)) ** 0.8)
    const x = drape({
      nu,
      nv,
      closed: true,
      field: w.field('legs'),
      gap,
      frames: 170,
      bend: 0.4,
      at: (i, j) => {
        const a = (i / nu) * Math.PI * 2
        const v = j / (nv - 1)
        // A saree's front pleats: knife folds that start at the waist and fan out to the hem.
        const front = Math.exp(-((Math.min(i, nu - i) / nu / 0.055) ** 2))
        const r =
          smoothRing[i] +
          v * (0.16 + 0.05 * Math.sin(a * folds)) * Math.min(1, flare / 3) +
          pleats * front * (0.2 + 0.8 * v) * (0.022 + (i % 2 ? 0.016 : -0.016))
        return [c[0] + Math.sin(a) * r, top - len * v * 0.96, c[2] + Math.cos(a) * r]
      },
      rest: (i, j, di, dj) => {
        const front = pleats * Math.exp(-((Math.min(i, nu - i) / nu / 0.06) ** 2)) * 1.4
        // A thread two columns long keeps its plain length, so the extra cloth folds into pleats and does not balloon.
        const u = (around(j + dj / 2) / nu) * (Math.abs(di) === 2 ? 1 : 1 + front) * di
        return Math.hypot(u, (len / (nv - 1)) * dj)
      },
      pin: (_, j) => j === 0
    })
    const knee = w.joint('L_Calf')[1]
    w.grid(x, nu, nv, { closed: true, tile, repeat, weight: p => panels(p, c, top, knee) })
  },

  /**
   * A strip of cloth laid along points on the body, such as a pallu, dupatta, gamcha, or shawl.
   * It starts on the skin, falls under its own weight, and bunches wherever it lies narrower than its true width.
   * thick is the height of those gathered folds, and hem the length over which they open out flat at each end.
   * over lifts a stretch above the layer under it, as [from, to, metres] in shares of the length.
   * flat keeps the cloth at its full width, as an apron is. skirted lets the part below the hips swing clear of the legs.
   */
  sash(
    w,
    {
      tile,
      path: pts,
      nu = 14,
      nv = 44,
      pins = [],
      gap = 0.008,
      slack = 1,
      frames = 190,
      repeat = 1,
      on = 'torso',
      weights = /Spine|Neck|Clav|UpperArm|Pelvis/,
      inner = 0,
      release = 1,
      thick = 0.012,
      hem = 0.14,
      folds = 3,
      over = [],
      flat = false,
      skirted = false
    }
  ) {
    // Each path point is [x, y, z, half width, width direction x, y, z, true cloth width].
    const spine = i => {
      const f = Math.min(pts.length - 1.0001, (i / (nv - 1)) * (pts.length - 1))
      const k = Math.floor(f)
      const t = f - k
      const [a, b, c, d] = [-1, 0, 1, 2].map(o => pts[Math.min(pts.length - 1, Math.max(0, k + o))])
      return b.map(
        (_, m) =>
          0.5 *
          (2 * b[m] +
            (c[m] - a[m]) * t +
            (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t +
            (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3)
      )
    }
    const rows = Array.from({ length: nv }, (_, j) => spine(j))
    const f = w.field(on)
    const far = w.field(on, true)
    const hips = w.joint('Pelvis')
    const knee = w.joint('L_Calf')[1]
    const lift = j =>
      over.reduce((a, [from, to, by]) => {
        const t = j / (nv - 1)
        return Math.max(
          a,
          by * smooth(from - 0.04, from + 0.04, t) * smooth(to + 0.04, to - 0.04, t)
        )
      }, 0)
    // Lays each row on the skin under it, a gap away. A row moves along one direction, so its edge cannot jump to an arm.
    const down = rows.map(r => {
      const q = far.near(r[0], r[1], r[2])
      return q < 0 ? null : far.s.slice(q + 3, q + 6)
    })
    const lines = rows.map((r, j) => {
      const near = [-3, -2, -1, 0, 1, 2, 3].map(o => down[j + o]).filter(Boolean)
      const g = gap * 1.5 + lift(j)
      const line = Array.from({ length: nu }, (_, i) => {
        const s = (i / (nu - 1)) * 2 - 1
        return [0, 1, 2].map(k => r[k] + r[4 + k] * s * r[3])
      })
      if (!near.length) return { line, n: [0, 0, 0], reach: line.map(() => 0) }
      let n = near.reduce((a, b) => sum(a, b), [0, 0, 0])
      n = n.map(v => v / (Math.hypot(...n) || 1))
      // How far each point travels before it meets the skin.
      const reach = line.map(p => {
        for (let t = 0.08; t > -0.13; t -= 0.004)
          if (far.range(...sum(p, n, t)) < g + 0.003) {
            if (t > 0.078) return null
            // The fine surface takes it the last centimetre.
            for (let k = 0; k < 12 && f.dist(...sum(p, n, t)) > g; k++) t -= 0.002
            return t
          }
        return null
      })
      const c = reach[Math.floor(nu / 2)] ?? reach.find(t => t !== null) ?? 0
      return { line, n, reach: reach.map(t => Math.min(c + 0.03, Math.max(c - 0.07, t ?? c))) }
    })
    // Neighbouring rows share their travel, so one row that met an arm or a pocket leaves no kink.
    const start = lines.map(({ line, n }, j) =>
      line.map((p, i) => {
        const near = [-2, -1, 0, 1, 2].map(o => lines[j + o]?.reach[i]).filter(t => t !== undefined)
        near.sort((a, b) => a - b)
        return sum(p, n, near[Math.floor(near.length / 2)])
      })
    )
    const mid = j => {
      const a = start[j][Math.floor((nu - 1) / 2)]
      const b = start[j][Math.ceil((nu - 1) / 2)]
      return a.map((v, k) => (v + b[k]) / 2)
    }
    const step = j => {
      const a = mid(Math.max(0, j))
      const b = mid(Math.min(nv - 1, j + 1))
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * slack
    }
    const x = drape({
      nu,
      nv,
      field: f,
      gap,
      frames,
      friction: 0.85,
      stick: 1.5,
      bend: 0.15,
      limp: flat ? undefined : (_, j) => ((rows[j][3] * 2) / (nu - 1)) * 0.9,
      gapAt: over.length ? (_, j) => lift(j) : undefined,
      at: (i, j) => start[j][i],
      // Every thread along the strip keeps its laid length, so a turn round the neck does not pull the cloth into a rope.
      rest: (i, j, di, dj) => {
        if (!dj) return (rows[j][7] / (nu - 1)) * di
        const a = start[j][i]
        const b = start[j + dj][di ? i : i]
        const long = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * slack
        return di ? Math.hypot((rows[j][7] / (nu - 1)) * di, long) : long
      },
      release,
      pin: (i, j) =>
        pins.some(([a, b, m = 1]) => j >= a * (nv - 1) && j <= b * (nv - 1) && i % m === 0)
    })
    // Gathered cloth is thick in the middle and lies down at its edges, with lengthwise folds between them.
    const at = (i, j) => {
      const o = (Math.min(nv - 1, Math.max(0, j)) * nu + Math.min(nu - 1, Math.max(0, i))) * 3
      return [x[o], x[o + 1], x[o + 2]]
    }
    const along = [0]
    for (let j = 1; j < nv; j++) along.push(along[j - 1] + step(j - 1))
    const out = x.slice()
    let side = 0
    for (let j = 0; j < nv; j++) {
      const r = rows[j]
      const gather = Math.min(1, Math.max(0, (r[7] / (2 * r[3]) - 1) / 1.2))
      const open = smooth(0, hem, Math.min(along[j], along[nv - 1] - along[j]))
      for (let i = 0; i < nu; i++) {
        const p = at(i, j)
        const u = sum(at(i + 1, j), at(i - 1, j), -1)
        const v = sum(at(i, j + 1), at(i, j - 1), -1)
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        const l = Math.hypot(...n) || 1
        const q = far.near(...p)
        // The body says which side of the cloth is outside. Free ends keep the side of the row above.
        if (q >= 0)
          side = Math.sign(n[0] * far.s[q + 3] + n[1] * far.s[q + 4] + n[2] * far.s[q + 5])
        const s = (i / (nu - 1)) * 2 - 1
        const ridge = 0.5 + 0.5 * Math.cos(Math.PI * folds * s + 0.7 * Math.sin(j * 0.23 + nu))
        const h = thick * gather * (0.25 + 0.75 * open) * (1 - s ** 4) * (0.4 + 0.6 * ridge)
        for (let k = 0; k < 3; k++) out[(j * nu + i) * 3 + k] += (n[k] / l) * (side || 1) * h
      }
    }
    w.grid(out, nu, nv, {
      tile,
      repeat,
      blur: 3,
      outline: nu > 3,
      uv: (s, t) => [t, s * (1 - inner) + inner / 2],
      weight: p => {
        const m = w.weigh(p, weights)
        if (!skirted || p[1] > hips[1]) return m
        // Below the hips the cloth rides on the front skirt panel, which opens for a knee.
        const k = smooth(hips[1], hips[1] - 0.1, p[1]) * 0.75
        const o = new Map([...m].map(([b, v]) => [b, v * (1 - k)]))
        for (const [b, v] of panels([0, p[1], 1], [0, 0, 0], hips[1] + 0.02, knee))
          o.set(b, (o.get(b) ?? 0) + v * k)
        return o
      }
    })
  },

  /** A veil that falls from the crown over the back and shoulders and leaves the face open. */
  odhni(
    w,
    {
      tile = 'odhni',
      wide = 1.5,
      long = 1.1,
      nu = 46,
      nv = 34,
      start = 0.5,
      gap = 0.013,
      frames = 150
    }
  ) {
    const head = w.joint('Head')
    const c = [0, head[1] + 0.085, head[2] + 0.02]
    const step = long / (nv - 1)
    // The middle of the cloth lies along the crown, from the hairline to the back of the head.
    const spine = []
    let a = start
    for (let j = 0; j < nv; j++) {
      const d = [0, Math.cos(a), Math.sin(a)]
      const r = w.reach(c, d) + gap
      const q = [0, c[1] + d[1] * r, c[2] + d[2] * r]
      if (a < -1.9 && spine.length) spine.push([0, spine[j - 1][1] - step, spine[j - 1][2]])
      else spine.push(q)
      a -= step / Math.max(0.09, r)
    }
    const lead = spine[0][2]
    w.sink(q => q[1] > head[1] + 0.12 && q[2] < lead + 0.004, 0.008)
    const x = drape({
      nu,
      nv,
      field: w.field('torso'),
      gap,
      frames,
      friction: 0.9,
      bend: 0.12,
      at: (i, j) => {
        const s = ((i / (nu - 1)) * 2 - 1) * wide * 0.5
        const q = spine[j]
        return [s * 0.86, q[1] - Math.abs(s) * 0.42, q[2] - Math.abs(s) * 0.12 * (1 - j / nv)]
      },
      rest: (_, __, di, dj) => Math.hypot((wide / (nu - 1)) * di, step * dj),
      pin: (i, j) => Math.abs(i - (nu - 1) / 2) < 1.6 && j < 7,
      pull: (p, o) => {
        // Holds the side edges back so the cloth frames the face, as if tucked behind the ears.
        if (p[o + 1] > c[1] - 0.17 && p[o + 2] > lead - 0.025)
          p[o + 2] += (lead - 0.025 - p[o + 2]) * 0.25
      }
    })
    w.grid(x, nu, nv, {
      tile,
      blur: 3,
      weight: p => {
        const m = w.weigh(p, /Spine|Neck|Head|Clav|UpperArm/)
        // A raised arm lifts the cloth a third of the way and slides out from under it, so aiming does not spread a tent.
        for (const arm of [BONE.L_UpperArm, BONE.R_UpperArm]) {
          const v = m.get(arm)
          if (!v) continue
          m.set(arm, v * 0.3)
          m.set(BONE.Spine2, (m.get(BONE.Spine2) ?? 0) + v * 0.7)
        }
        const h = smooth(head[1] - 0.12, head[1] + 0.03, p[1])
        const o = new Map([...m].map(([k, v]) => [k, v * (1 - h)]))
        o.set(BONE.Head, (o.get(BONE.Head) ?? 0) + h)
        return o
      }
    })
  },

  /** Rajasthani turban: rolled wraps that cross at the front over a wrapped crown. */
  turban(
    w,
    {
      tile = 'turban',
      wraps = 8,
      bulk = 0.02,
      roll = 0.015,
      wide = 0.021,
      cross = 0.02,
      height = 0.1,
      tail = 0,
      twist = 1,
      lift = 0,
      fan = 0
    }
  ) {
    const head = w.joint('Head', false)
    const f = w.look.sex === 'f'
    const o = [0, head[1] + (f ? 0.142 : 0.148) + lift, head[2] + (f ? 0.03 : 0.006)]
    const tilt = 0.3
    const up = [0, Math.cos(tilt), -Math.sin(tilt)]
    const fwd = [0, Math.sin(tilt), Math.cos(tilt)]
    // The wearer's own skull shape under each wrap.
    const skull = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2
      const d = sum([Math.sin(a), 0, 0], fwd, Math.cos(a))
      return Math.max(0.07, w.reachBind(o, d))
    })
    const even = skull.map(
      (_, i) => [-2, -1, 0, 1, 2].reduce((a, k) => a + skull[(i + k + 24) % 24], 0) / 5
    )
    const base = a => {
      const q = ((a / (Math.PI * 2)) * 24 + 48) % 24
      const i = Math.floor(q)
      return lerp(even[i], even[(i + 1) % 24], q - i)
    }
    const R = (a, h) => {
      const t = Math.min(1, Math.max(0, h / height))
      const dome = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.45) / 0.62) ** 2))
      return (
        (base(a) + 0.004) * (0.35 + 0.65 * dome) +
        bulk * Math.sin(Math.min(1, t * 1.25 + 0.12) * Math.PI) ** 0.7
      )
    }
    const point = (a, h, r) =>
      sum(sum(sum(o, up, h), fwd, Math.cos(a) * r), [1, 0, 0], Math.sin(a) * r)
    const rows = 4
    const ring = 38
    const sec = 6
    for (let i = 0; i < wraps; i++) {
      const t = i / (wraps - 1)
      const s = i % 2 ? 1 : -1
      const x = []
      for (let j = 0; j < sec; j++)
        for (let k = 0; k < ring; k++) {
          const a = (k / ring) * Math.PI * 2
          const v = (j / (sec - 1)) * 2 - 1
          const wave = 0.0035 * Math.sin(a * 3 + i * 1.7) + 0.002 * Math.sin(a * 7 + i * 2.9)
          const h =
            0.004 +
            t * (height - 0.032) +
            s * cross * Math.cos(a - s * 0.9) * (1 - t * 0.55) +
            wave +
            v * wide * (1.1 - 0.2 * t)
          const crease = twist * 0.0014 * Math.sin(v * 5 + a * 4 + i)
          x.push(
            ...point(a, h, R(a, h) + roll * Math.sqrt(Math.max(0, 1 - v * v)) + crease - 0.004)
          )
        }
      w.gridBind(x, ring, sec, {
        closed: true,
        tile,
        repeat: 2,
        uv: (u, v) => [u, (Math.floor(i % rows) + 0.04 + v * 0.92) / (rows + 1)],
        weight: () => HEAD
      })
    }
    // Crown under the wraps.
    const cap = []
    for (let j = 0; j < 7; j++)
      for (let k = 0; k < 30; k++) {
        const a = (k / 30) * Math.PI * 2
        const q = (j / 6) * (Math.PI / 2)
        const h = -0.006 + Math.sin(q) * (height + 0.012)
        // Puffed out as far as the wraps, or dark gaps would open between them.
        const under = roll * 0.5 * Math.cos(q)
        cap.push(
          ...point(
            a,
            h,
            R(a, 0.03) * Math.cos(q) * 0.99 + under + 0.0025 * Math.sin(a * 9 + 1) * Math.sin(q * 2)
          )
        )
      }
    w.gridBind(cap, 30, 7, {
      closed: true,
      tile,
      repeat: 2,
      uv: (u, v) => [u, (rows + 0.04 + v * 0.92) / (rows + 1)],
      weight: () => HEAD
    })
    if (tail) {
      const x = []
      const n = 16
      for (let j = 0; j < n; j++)
        for (let k = 0; k < 9; k++) {
          const v = j / (n - 1)
          const s = (k / 8) * 2 - 1
          const y = o[1] - 0.015 - v * tail
          const back = Math.max(
            w.reachBind([0.03, y, -0.01], [0, 0, -1], /Hand|Finger|Arm|Forearm/),
            0.075 - v * 0.02
          )
          x.push(
            0.03 + s * (0.026 + v * 0.045),
            y,
            -0.01 - back - 0.014 - 0.01 * Math.cos(k * 2.4) * (0.4 + v)
          )
        }
      w.gridBind(x, 9, n, {
        tile,
        uv: (u, v) => [v, u / (rows + 1)],
        weight: p => {
          const h = smooth(head[1] - 0.1, head[1] + 0.02, p[1])
          return new Map([
            [BONE.Head, h],
            [BONE.Spine2, 1 - h]
          ])
        }
      })
    }
    if (fan) {
      const x = []
      for (let j = 0; j < 6; j++)
        for (let k = 0; k < 19; k++) {
          const a = ((k / 18) * 2 - 1) * 0.75
          const v = j / 5
          const r = 0.02 + v * fan
          x.push(
            ...sum(point(0.75, height * 0.75, 0.075), [
              Math.sin(a) * r * 0.9 + v * 0.02,
              Math.cos(a) * r,
              (k % 2 ? 0.007 : -0.007) * v - v * 0.015
            ])
          )
        }
      w.gridBind(x, 19, 6, { tile, uv: (u, v) => [u, (4 + v) / (rows + 1)], weight: () => HEAD })
    }
    w.sink(p => p[1] - o[1] + (p[2] - o[2]) * Math.tan(-tilt) > -0.004, 0.012, {
      o,
      up,
      max: height - 0.025
    })
  },

  /** Boat-shaped cotton cap, police beret, or helmet, by profile. */
  cap(w, { tile = 'cap', kind = 'topi' }) {
    const head = w.joint('Head', false)
    const o = [0, head[1] + (kind === 'helmet' ? 0.125 : 0.15), head[2] + 0.004]
    const tilt = kind === 'helmet' ? 0.12 : 0.24
    const up = [0, Math.cos(tilt), -Math.sin(tilt)]
    const fwd = [0, Math.sin(tilt), Math.cos(tilt)]
    const nu = 32
    const skull = Array.from({ length: nu }, (_, i) => {
      const a = (i / nu) * Math.PI * 2
      return Math.max(0.072, w.reachBind(o, sum([Math.sin(a), 0, 0], fwd, Math.cos(a))))
    })
    const even = skull.map(
      (_, i) => [-2, -1, 0, 1, 2].reduce((a, k) => a + skull[(i + k + nu) % nu], 0) / 5
    )
    // Rows of [height, scale across, scale along, sideways shift, extra radius].
    const rows = {
      topi: [
        [-0.004, 1, 1, 0, 0.004],
        [0.02, 1, 1.02, 0, 0.005],
        [0.045, 0.97, 1.03, 0, 0.005],
        [0.068, 0.86, 1.03, 0, 0.004],
        [0.082, 0.62, 1, 0, 0.002],
        [0.078, 0.34, 0.94, 0, 0],
        [0.07, 0.12, 0.86, 0, 0],
        [0.069, 0, 0.8, 0, 0]
      ],
      // A round skullcap with a flat top.
      taqiyah: [
        [-0.004, 1, 1, 0, 0.003],
        [0.02, 1, 1, 0, 0.004],
        [0.045, 0.98, 0.99, 0, 0.004],
        [0.062, 0.93, 0.95, 0, 0.003],
        [0.07, 0.8, 0.84, 0, 0.001],
        [0.073, 0.5, 0.54, 0, 0],
        [0.074, 0.2, 0.22, 0, 0],
        [0.074, 0, 0, 0, 0]
      ],
      sunhat: [
        [-0.012, 1.78, 1.62, 0, 0],
        [-0.002, 1.5, 1.4, 0, 0],
        [0.002, 1.22, 1.18, 0, 0],
        [0.006, 1.03, 1.03, 0, 0.004],
        [0.04, 1, 1, 0, 0.005],
        [0.075, 0.92, 0.95, 0, 0.003],
        [0.094, 0.72, 0.78, 0, 0],
        [0.09, 0.3, 0.4, 0, 0],
        [0.09, 0, 0, 0, 0]
      ],
      beret: [
        [-0.004, 1, 1, 0, 0.004],
        [0.018, 1, 1, 0, 0.006],
        [0.024, 1.12, 1.1, -0.006, 0.01],
        [0.038, 1.3, 1.2, -0.022, 0.01],
        [0.05, 1.24, 1.16, -0.03, 0.008],
        [0.06, 0.95, 0.95, -0.028, 0.004],
        [0.064, 0.5, 0.5, -0.02, 0],
        [0.066, 0, 0, -0.014, 0]
      ],
      helmet: [
        [-0.03, 1.12, 1.14, 0, 0.018],
        [-0.026, 1.1, 1.11, 0, 0.018],
        [0.005, 1.08, 1.06, 0, 0.018],
        [0.045, 1.02, 1.0, 0, 0.018],
        [0.08, 0.86, 0.86, 0, 0.016],
        [0.105, 0.6, 0.62, 0, 0.012],
        [0.12, 0.3, 0.3, 0, 0.006],
        [0.124, 0, 0, 0, 0]
      ]
    }[kind]
    const x = []
    for (const [h, sx, sz, shift, e] of rows)
      for (let k = 0; k < nu; k++) {
        const a = (k / nu) * Math.PI * 2
        const r = even[k] + e
        const side = Math.sin(a) * r * sx + shift
        const sag = kind === 'beret' ? Math.max(0, -Math.sin(a)) * 0.03 * smooth(0.02, 0.04, h) : 0
        x.push(...sum(sum(sum(o, up, h - sag), fwd, Math.cos(a) * r * sz), [1, 0, 0], side))
      }
    w.gridBind(x, nu, rows.length, {
      closed: true,
      tile,
      repeat: 1,
      weight: () => HEAD
    })
    w.sink(
      p => p[1] - o[1] + (p[2] - o[2]) * Math.tan(-tilt) > (kind === 'helmet' ? -0.03 : -0.002),
      0.014,
      kind === 'helmet' ? undefined : { o, up, max: kind === 'beret' ? 0.03 : 0.05 }
    )
  },

  /** A plait of three woven strands from the nape down the back, tied near the end. */
  braid(w, { long = 0.42, size = 1, tie = 0.9 }) {
    const head = w.joint('Head', false)
    const top = head[1] + 0.062
    const n = 78
    // The spine of the plait: down the skull and neck, then along the back.
    const spine = []
    for (let i = 0; i < n; i++) {
      const y = top - (i / (n - 1)) * long
      const back = w.reachBind([0, y, 0], [0, 0, -1], /Hand|Finger|Arm|Forearm/)
      spine.push(i ? Math.max(back, spine[i - 1] - 0.0022) : back - 0.012)
    }
    const spread = v => size * lerp(0.0108, 0.0068, v) * smooth(0, 0.04, v) * (v > tie ? 0.55 : 1)
    const weight = p => {
      const h = smooth(head[1] - 0.09, head[1] + 0.02, p[1])
      const l = smooth(w.joint('Spine2', false)[1] + 0.06, w.joint('Spine1', false)[1] - 0.04, p[1])
      return new Map([
        [BONE.Head, h],
        [BONE.Spine2, (1 - h) * (1 - l)],
        [BONE.Spine1, (1 - h) * l]
      ])
    }
    const sides = 6
    for (let k = 0; k < 3; k++) {
      const x = []
      for (let i = 0; i < n; i++) {
        const v = i / (n - 1)
        const t = v * long * 88 + (k * Math.PI * 2) / 3
        const s = spread(v)
        const r = size * lerp(0.0122, 0.0066, v) * (v > tie ? 1.25 - (v - tie) * 9 : 1)
        const c = [
          Math.sin(t) * s,
          top - v * long,
          -spine[i] - r * 0.9 - Math.sin(t * 2) * s * 0.42
        ]
        for (let j = 0; j < sides; j++) {
          const a = (j / sides) * Math.PI * 2
          // Each strand leans the way it runs, which gives the plait its herringbone.
          const lean = Math.cos(t) * s * 22
          x.push(
            c[0] + Math.sin(a) * r,
            c[1] - Math.sin(a) * r * lean * 0.8,
            c[2] + Math.cos(a) * r * 0.8
          )
        }
      }
      w.gridBind(x, sides, n, {
        closed: true,
        tile: 'hair',
        uv: (u, v) => [Math.abs(u * 2 - 1), ((v * 5) % 1) * 0.9],
        weight
      })
    }
    const y = top - tie * long
    ring(
      w,
      [0, y, -spine[Math.round(tie * (n - 1))] - 0.008],
      0.0105 * size,
      0.0032,
      [0.6, 0.1],
      weight
    )
  },

  /** Two rows of jasmine wound around the bun of the head model. */
  garland(w, { r = 0.047, n = 26 }) {
    const [, hy, hz] = w.joint('Head', false)
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < n; i++) {
        const a = ((i + row / 2) / n) * Math.PI * 2
        const p = [Math.cos(a) * r, hy + 0.12 + Math.sin(a) * r * 1.05, hz - 0.112 - row * 0.009]
        bead(w, p, 0.0062, [0.2, 0.75], HEAD)
      }
  },

  /** An edging sewn along the painted neckline, so the cloth ends in a clean raised rim. */
  trim(w, { wide = 0.0085, lift = 0.0028 }) {
    const n = w.look.neckline
    const nu = 72
    const rows = [
      [0.9, 0.0002],
      [0.45, lift],
      [-0.45, lift],
      [-0.9, 0.0002]
    ]
    const x = []
    for (const [across, up] of rows)
      for (let i = 0; i < nu; i++) {
        const a = (i / nu) * Math.PI * 2
        const s = Math.abs(Math.sin(a)) ** (n.square ?? 2.2)
        const pitch = (Math.cos(a) > 0 ? n.front : n.back) * (1 - s) + n.side * s
        const at = p => {
          const d = [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)]
          return [d, w.reachBind(n.at, d, /Hand|Finger|Forearm|Head|Jaw/, 0.3)]
        }
        const [, r] = at(pitch)
        const [d, q] = at(pitch + (across * wide) / Math.max(0.05, r) / 2)
        x.push(...sum(n.at, d, q + up))
      }
    w.gridBind(x, nu, rows.length, {
      closed: true,
      tile: 'gear',
      uv: () => [0.895, 0.3],
      weight: p => w.weighBind(p)
    })
  },

  /** Gold studs with a bell and a drop below. drop is the length under the lobe in metres. */
  earrings(w, { drop = 0.018 }) {
    const { pos, sw, si } = w.b
    const head = w.joint('Head', false)
    for (const s of [1, -1]) {
      // The lobe is the lowest point of whatever stands out furthest from the head at ear height.
      const ear = []
      for (let v = 0; v < w.base; v++) {
        const p = [pos[v * 3] * s, pos[v * 3 + 1], pos[v * 3 + 2]]
        if (
          w.headUv(v)?.[1] < 0.6 &&
          sw[v * 4] > 120 &&
          si[v * 4] === BONE.Head &&
          p[1] > head[1] &&
          p[1] < head[1] + 0.09
        )
          ear.push(p)
      }
      const wide = Math.max(...ear.map(p => p[0]))
      const lobe = ear.filter(p => p[0] > wide - 0.011).sort((a, b) => a[1] - b[1])[0]
      const c = [lobe[0] * s, lobe[1] + 0.004, lobe[2] + 0.004]
      bead(w, sum(c, [s, 0, 0.3], 0.002), 0.0032, [0.895, 0.2], HEAD)
      if (drop < 0.01) continue
      const x = []
      const profile = [
        [0.001, 0],
        [0.0012, 0.3],
        [0.0042, 0.42],
        [0.0068, 0.72],
        [0.0078, 0.86],
        [0.0062, 0.88],
        [0.0008, 0.84]
      ]
      for (const [r, t] of profile)
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2
          const k = Math.min(1.25, drop / 0.02)
          x.push(
            c[0] + s * 0.003 + Math.sin(a) * r * k,
            c[1] - 0.003 - t * drop,
            c[2] + Math.cos(a) * r * k
          )
        }
      w.gridBind(x, 10, profile.length, {
        closed: true,
        tile: 'gear',
        uv: () => [0.895, 0.3],
        weight: () => HEAD
      })
      bead(w, [c[0] + s * 0.003, c[1] - 0.003 - drop, c[2]], 0.0022, [0.6, 0.2], HEAD)
    }
  },

  /** The borla of Rajasthan: a round gold bead at the hairline on a chain along the parting. */
  tikka(w, { size = 0.0095 }) {
    const head = w.joint('Head', false)
    const c = [0, head[1] + 0.085, head[2] + 0.02]
    for (let i = 0; i < 26; i++) {
      const a = 0.78 + i * 0.034
      const d = [0, Math.sin(a), Math.cos(a)]
      bead(w, sum(c, d, w.reachBind(c, d) + 0.0018), 0.0019, [0.895, 0.2], HEAD)
    }
    const d = [0, Math.sin(0.7), Math.cos(0.7)]
    const at = sum(c, d, w.reachBind(c, d) + size * 0.6)
    bead(w, at, size, [0.895, 0.2], HEAD)
    for (let i = 0; i < 9; i++) {
      const b = (i / 9) * Math.PI * 2
      bead(
        w,
        sum(at, [Math.cos(b), Math.sin(b) * 0.7, 0.35], size),
        0.0022,
        i % 3 ? [0.2, 0.1] : [0.6, 0.2],
        HEAD
      )
    }
  },

  /** A stud, or the ring called a nath, in the left nostril. */
  nosepin(w, { ring: hoop = false }) {
    const face = new Hair(w, w.look, null)
    const { at } = face
    const y = at.nose - 0.0035
    // The nostril wing is where the nose turns to the cheek.
    let x = 0.011
    while (x < 0.02 && face.z(x, y, 0) > face.z(0, at.nose, 1) - 0.021) x += 0.0005
    const p = [x, y, face.z(x, y, 0) + 0.0008]
    if (!hoop) bead(w, p, 0.0017, [0.895, 0.2], HEAD)
    else
      ring(
        w,
        [p[0] + 0.002, p[1] - 0.0085, p[2] + 0.002],
        0.0088,
        0.0007,
        [0.895, 0.3],
        () => HEAD,
        [0, 1, 0],
        [0.75, 0, 0.66]
      )
  },

  /** Thin-rimmed spectacles that rest on the nose and the ears. */
  glasses(w, { wide = 0.0245, high = 0.0195, lens = false }) {
    const face = new Hair(w, w.look, null)
    const [ex, ey] = face.eye(1)
    const y = ey - 0.0015
    const z =
      Math.max(face.z(ex, y + 0.017, 2), face.z(ex - wide, y, 2), face.z(0, y + 0.004, 2) - 0.004) +
      0.006
    const uv = [0.97, 0.3]
    const tube = (pts, r) => {
      const x = []
      for (const q of pts)
        for (const [a, b] of [
          [r, 0],
          [0, r],
          [-r, 0],
          [0, -r]
        ])
          x.push(q[0] + a * (q[3] ?? 0), q[1] + b + a * (q[4] ?? 1), q[2] + a * (q[5] ?? 0))
      w.gridBind(x, 4, pts.length, { closed: true, tile: 'gear', uv: () => uv, weight: () => HEAD })
    }
    for (const s of [1, -1]) {
      const cx = s * Math.max(ex, wide + 0.0085)
      const x = []
      // Rims curve back a little at the outer side.
      for (const [r, d] of [
        [1, 0.0011],
        [1.05, 0],
        [1, -0.0011],
        [0.95, 0]
      ])
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2
          const px = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.8 * wide * r
          x.push(
            cx + px,
            y + Math.sin(a) * high * r - 0.001,
            z + d - (Math.max(0, px * s) / wide) ** 2 * 0.004
          )
        }
      w.gridBind(x, 26, 4, {
        closed: true,
        tile: 'gear',
        uv: () => uv,
        weight: () => HEAD,
        core: 'row'
      })
      if (lens) {
        const d = []
        for (const r of [0.97, 0.5, 0.02])
          for (let i = 0; i < 26; i++) {
            const a = (i / 26) * Math.PI * 2
            const px = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.8 * wide * r
            d.push(
              cx + px,
              y + Math.sin(a) * high * r - 0.001,
              z + 0.0012 * (1 - r) - (Math.max(0, px * s) / wide) ** 2 * 0.004
            )
          }
        w.gridBind(d, 26, 3, { closed: true, tile: 'gear', uv: () => uv, weight: () => HEAD })
      }
      const side = w.joint('Head', false)
      const ear = [s * 0.079, y + 0.004, side[2] + 0.004]
      tube(
        [
          [cx + s * wide, y + 0.004, z - 0.004, 1, 0, 0],
          [s * 0.074, y + 0.005, z - 0.03, 1, 0, 0],
          [...ear, 1, 0, 0]
        ],
        0.0011
      )
    }
    tube(
      [
        [-0.009, y + 0.004, z, 0, 0, 1],
        [0, y + 0.0065, z + 0.0015, 0, 0, 1],
        [0.009, y + 0.004, z, 0, 0, 1]
      ],
      0.0011
    )
  },

  /** Loose pleated cloth around each leg, tucked at the waist and gathered below the knee. */
  dhoti(w, { tile = 'dhoti', hem = 0.13, top = 0.72 }) {
    for (const s of ['L', 'R']) {
      const sx = s === 'L' ? 1 : -1
      const [a, k, f] = ['Thigh', 'Calf', 'Foot'].map(n => w.joint(`${s}_${n}`))
      const nu = 40
      const nv = 16
      const x = []
      for (let j = 0; j < nv; j++) {
        const v = j / (nv - 1)
        const y = lerp(top, hem, v)
        const c =
          y > k[1]
            ? a.map((q, i) => lerp(q, k[i], (a[1] - y) / (a[1] - k[1])))
            : k.map((q, i) => lerp(q, f[i], (k[1] - y) / (k[1] - f[1])))
        for (let i = 0; i < nu; i++) {
          const t = (i / nu) * Math.PI * 2
          // Full at the knee, then gathered towards the ankle, with cloth wound diagonally.
          const r = lerp(lerp(0.088, 0.098, smooth(0, 0.35, v)), 0.063, smooth(0.35, 1, v))
          const fold =
            0.0065 * Math.sin(t * 7 + v * 7 * sx) +
            0.0045 * Math.sin(t * 13 - v * 11) +
            0.004 * Math.sin(v * 26 + t * 2)
          const inside = Math.max(0, -sx * Math.sin(t))
          const q = r + fold * smooth(0, 0.15, v) - 0.016 * inside
          const drop = 0.022 * Math.sin(t * 2 + sx) * v
          x.push(c[0] + Math.sin(t) * q, y + drop, c[2] + Math.cos(t) * q * 1.12 - 0.008)
        }
      }
      w.grid(x, nu, nv, {
        closed: true,
        tile,
        weight: p => {
          const h = smooth(k[1] + 0.09, k[1] - 0.09, p[1])
          return new Map([
            [BONE[`${s}_Thigh`], 1 - h],
            [BONE[`${s}_Calf`], h]
          ])
        }
      })
    }
    // Front pleats that hang between the legs from under the shirt.
    const nu = 15
    const nv = 12
    const x = []
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const v = j / (nv - 1)
        const s = (i / (nu - 1)) * 2 - 1
        x.push(
          s * (0.05 + 0.035 * v),
          lerp(top - 0.01, hem + 0.07 + 0.05 * Math.abs(s), v),
          0.088 +
            0.01 * Math.sin(v * 2.4) -
            0.02 * s * s +
            (i % 2 ? 0.009 : -0.005) * (0.6 + v * 0.7)
        )
      }
    const knee = w.joint('L_Calf')[1]
    w.grid(x, nu, nv, {
      tile,
      blur: 1,
      weight: p => panels([p[0], p[1], p[2] + 0.2], [0, 0, 0], top + 0.3, knee)
    })
  },

  /** School bag or rucksack with straps. */
  bag(w, { tile = 'bag', size = 1 }) {
    const s2 = w.joint('Spine2', false)
    const c = [0, s2[1] - 0.05 * size, 0]
    c[2] = -w.reachBind(c, [0, 0, -1], /Hand|Finger|Arm|Forearm/) - 0.05 * size
    const chest = new Map([
      [BONE.Spine2, 0.6],
      [BONE.Spine1, 0.4]
    ])
    const x = []
    const nu = 20
    const nv = 11
    const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = (i / nu) * Math.PI * 2
        const b = (j / (nv - 1)) * Math.PI - Math.PI / 2
        x.push(
          c[0] + pow(Math.cos(b), 0.35) * pow(Math.sin(a), 0.5) * 0.135 * size,
          c[1] - pow(Math.sin(b), 0.55) * 0.18 * size,
          c[2] + pow(Math.cos(b), 0.35) * pow(Math.cos(a), 0.5) * 0.06 * size
        )
      }
    w.gridBind(x, nu, nv, {
      closed: true,
      tile,
      weight: () => chest,
      uv: (u, v) => [((u + 0.5) % 1) * 0.86, v]
    })
    for (const sx of [-1, 1]) {
      const p = []
      const n = 12
      for (let j = 0; j < n; j++)
        for (const e of [-1, 1]) {
          const t = (j / (n - 1)) * Math.PI
          const d = [sx * 0.25 + e * 0.001, Math.max(0, Math.cos(t)), Math.sin(t) - 0.25]
          const l = Math.hypot(...d)
          const o = [sx * 0.085 * size, c[1] - 0.02, -0.01]
          const r = w.reachBind(
            o,
            d.map(v => v / l),
            /Hand|Finger|Forearm/
          )
          p.push(...sum(sum(o, d, (r + 0.014) / l), [1, 0, 0], e * 0.016 * size))
        }
      w.gridBind(p, 2, n, { tile, uv: (u, v) => [0.88 + u * 0.12, v], weight: q => w.weighBind(q) })
    }
  },

  /** String of beads around the neck, or a necklace. */
  mala(w, { drop = 0.2, bead: r = 0.0065, n = 40, wide = 1, front = false, gold = false }) {
    const neck = w.joint('Neck', false)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      // Beads behind the neck hide under a shawl.
      if (front && Math.cos(a) > -0.1) continue
      const y = neck[1] + 0.0 - drop * (0.5 - 0.5 * Math.cos(a)) ** 1.1
      const back = Math.cos(a) > 0
      const px = Math.sin(a) * (back ? 0.07 : 0.085) * wide
      const z = back
        ? -w.reachBind([px, y, 0], [0, 0, -1], /Hand|Finger|Arm|Head/)
        : w.reachBind([px, y - 0.0, 0], [0, 0, 1], /Hand|Finger|Arm|Head|Jaw/)
      const p = [px, y, z + (back ? -r : r * 0.8)]
      bead(w, p, r, gold ? [0.895, 0.2] : [0.2, 0.1], w.weighBind(p))
    }
  },

  /** A cloth pouch that hangs at the left hip. Its strap is a sash over the right shoulder. */
  jhola(w, { tile = 'jhola', size = 1 }) {
    const hip = w.joint('Pelvis', false)
    // High enough that its base meets a seat cushion, which lies 10 cm under the hip joint.
    const c = [0, hip[1] + 0.03, -0.035]
    c[0] = w.reachBind(c, [1, 0, 0], /Hand|Finger|Arm|Forearm/) + 0.028 * size
    const weight = new Map([
      [BONE.Pelvis, 0.75],
      [BONE.Spine, 0.25]
    ])
    const x = []
    const nu = 16
    const nv = 9
    const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = (i / nu) * Math.PI * 2
        const b = (j / (nv - 1)) * Math.PI - Math.PI / 2
        // Fuller at the bottom, where the load sits.
        const full = 0.6 + 0.4 * (j / (nv - 1))
        x.push(
          c[0] + pow(Math.cos(b), 0.4) * pow(Math.cos(a), 0.6) * 0.036 * size * full,
          c[1] - pow(Math.sin(b), 0.4) * 0.13 * size,
          c[2] + pow(Math.cos(b), 0.22) * pow(Math.sin(a), 0.4) * 0.12 * size
        )
      }
    w.gridBind(x, nu, nv, { closed: true, tile, weight: () => weight, uv: (u, v) => [u * 0.5, v] })
  },

  /** Bangles, a kada, a watch strap, or a wrist thread on the forearm, or anklets above the feet. */
  bangles(w, { count = 3, tile = 'gear', at = 0.8, arms = ['L', 'R'], ankle = false }) {
    // Anklets are the same rings, low on the calf.
    const [limb, end, skip] = ankle
      ? ['Calf', 'Foot', /Spine|Pelvis|Arm|Hand|Finger|Toe/]
      : ['Forearm', 'Hand', /Spine|Pelvis|Thigh|Calf|Finger/]
    if (ankle) at = 0.9
    for (const s of arms) {
      const [e, h] = [w.joint(`${s}_${limb}`, false), w.joint(`${s}_${end}`, false)]
      const d = h.map((v, k) => v - e[k])
      const l = Math.hypot(...d)
      const n = d.map(v => v / l)
      const u = [n[1], -n[0], 0].map(v => v / Math.hypot(n[1], n[0]))
      const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]
      for (let i = 0; i < count; i++) {
        const c = sum(e, d, at + i * 0.045)
        const x = []
        for (let j = 0; j < 4; j++)
          for (let k = 0; k < 14; k++) {
            const a = (k / 14) * Math.PI * 2
            const q = sum(
              u.map(z => z * Math.cos(a)),
              v,
              Math.sin(a)
            )
            const r = Math.max(0.022, w.reachBind(c, q, skip, 0.06)) + 0.0035
            const b = (j / 3) * Math.PI * 2
            x.push(...sum(sum(c, q, r + Math.cos(b) * 0.0028), n, Math.sin(b) * 0.0042))
          }
        w.gridBind(x, 14, 4, {
          closed: true,
          tile,
          // Anklets are silver, which the pale strip of the jasmine stands in for.
          uv: (_, t) => (ankle ? [0.3, 0.72 + t * 0.05] : [0.6 + 0.1 * (i % 3), 0.02 + t * 0.05]),
          weight: () => new Map([[BONE[`${s}_${limb}`], 1]])
        })
      }
    }
  },

  /** Stiff load vest for armed police. */
  vest(w, { tile = 'vest' }) {
    const s2 = w.joint('Spine2', false)
    const nu = 40
    const nv = 10
    const x = []
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = (i / nu) * Math.PI * 2
        const v = j / (nv - 1)
        const side = Math.abs(Math.sin(a)) ** 3
        const y = lerp(s2[1] + 0.12 - 0.12 * side, s2[1] - 0.27, v)
        const c = [0, y, -0.01]
        const r = w.reachBind(
          c,
          [Math.sin(a), 0, Math.cos(a)],
          /Hand|Finger|Arm|Clav|Head|Neck/,
          0.23
        )
        const e = j === 0 || j === nv - 1 ? 0.004 : 0.024 - 0.01 * side
        x.push(Math.sin(a) * (r + e), y, -0.01 + Math.cos(a) * (r + e))
      }
    w.gridBind(x, nu, nv, {
      closed: true,
      tile,
      repeat: 1,
      blur: 2,
      weight: p => w.weighBind(p, /Spine/)
    })
    for (const sx of [-1, 1]) {
      const p = []
      for (let j = 0; j < 9; j++)
        for (const e of [-1, 1]) {
          const t = ((j / 8) * 2 - 1) * 1.15
          const o = [sx * 0.105 + e * 0.028, s2[1] + 0.03, -0.01]
          const d = [0, Math.cos(t), Math.sin(t)]
          p.push(...sum(o, d, w.reachBind(o, d, /Hand|Finger|Forearm|Head|Neck/) + 0.012))
        }
      w.gridBind(p, 2, 9, {
        tile,
        uv: (u, v) => [0.02 + u * 0.08, 0.02 + v * 0.1],
        weight: q => w.weighBind(q, /Spine|Clav/)
      })
    }
  }
}

// Bind-pose twins of the posed helpers, for things that stay rigid on one bone.
Wearer.prototype.reachBind = function (c, d, re = /Hand|Finger|Arm|Forearm/, limit = 9) {
  const keep = this.skin
  this.skin = this.bindSkin
  const r = this.reach(c, d, re, limit)
  this.skin = keep
  return r
}
Wearer.prototype.weighBind = function (p, re = /Spine|Neck|Clav|UpperArm|Pelvis/) {
  const keep = this.skin
  this.skin = this.bindSkin
  const r = this.weigh(p, re)
  this.skin = keep
  return r
}
Wearer.prototype.gridBind = function (x, nu, nv, o) {
  const keep = this.mats
  this.mats = IDENTITY
  this.grid(x, nu, nv, o)
  this.mats = keep
}
const IDENTITY = Array.from({ length: SLOTS }, () => [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])

const inside = (u, v, rects) => rects?.some(([a, b, c, d]) => u >= a && v >= b && u <= c && v <= d)

/** Copies the chosen avatar parts into the builder. */
function compose(w, look) {
  const body = avatar(look.body)
  const head = avatar(look.head ?? look.body)
  const face = look.face ? avatar(look.face) : null
  const headMat = a => a.mats.findIndex(m => m.includes('head'))
  // Face shapes share one texture layout, so points match by texture coordinate.
  // The change in shape is spread smoothly over the points that have no exact match.
  const moves = []
  if (face && head !== face) {
    const pts = a => {
      const seen = new Map()
      const m = headMat(a)
      a.mat.forEach((x, t) => {
        if (x !== m) return
        for (let k = 0; k < 3; k++) {
          const v = a.tri[t * 3 + k]
          const side = a.uv[v * 2 + 1] > 0.6 ? Math.sign(Math.round(a.pos[v * 3] * 2000)) : 0
          seen.set(`${a.uv[v * 2].toFixed(3)},${a.uv[v * 2 + 1].toFixed(3)},${side}`, v)
        }
      })
      return seen
    }
    const theirs = pts(face)
    for (const [k, v] of pts(head)) {
      const d = theirs.get(k)
      if (d === undefined) continue
      const move = [0, 1, 2].map(i => face.pos[d * 3 + i] - head.pos[v * 3 + i])
      if (Math.hypot(...move) < 0.03)
        moves.push([head.uv[v * 2], head.uv[v * 2 + 1], head.pos[v * 3], ...move])
    }
  }
  const reshape = (q, x) => {
    const deep = q[1] > 0.6
    const near = []
    for (const m of moves) {
      const d = (m[0] - q[0]) ** 2 + (m[1] - q[1]) ** 2
      if (d < 0.0012 && (!deep || m[2] * x >= 0)) near.push([d, m])
    }
    near.sort((a, b) => a[0] - b[0])
    const o = [0, 0, 0]
    let s = 0
    for (const [d, m] of near.slice(0, 5)) {
      const k = 1 / (d + 1e-7)
      s += k
      for (let i = 0; i < 3; i++) o[i] += m[3 + i] * k
    }
    return s ? o.map(v => v / s) : o
  }
  // Eyeballs and teeth use other layouts in some avatars, so they move as whole pieces with the lids and lips.
  const middle = (a, bones) => {
    const s = [0, 0, 0, 0]
    for (let v = 0; v < a.pos.length / 3; v++) {
      if (!bones.includes(a.si[v * 4]) || a.sw[v * 4] < 128) continue
      for (let k = 0; k < 3; k++) s[k] += a.pos[v * 3 + k]
      s[3]++
    }
    return s.slice(0, 3).map(v => v / s[3])
  }
  const follow = (names, a = head, b = face) => {
    const ids = names.map(n => BONE[n] ?? FACE_AT + FACIAL.indexOf(n))
    return moves.length ? sum(middle(b, ids), middle(a, ids), -1) : [0, 0, 0]
  }
  const inner = [
    [BONE.LEye, follow(['LEye'])],
    [BONE.REye, follow(['REye'])]
  ]
  const lips = follow(['UpperLip', 'LowerLip'])
  /** Whether a point belongs to the bun at the back of a woman's head model. */
  const knot = (a, v) =>
    a.uv[v * 2] > 0.12 &&
    a.uv[v * 2 + 1] > 0.62 &&
    a.pos[v * 3 + 2] < a.bind[BONE.Head * 7 + 2] - 0.06
  const shift = [0, 1, 2].map(k => w.rest.pos[BONE.Head * 3 + k] - head.bind[BONE.Head * 7 + k])
  const add = (a, test, isHead) => {
    const ids = new Map()
    a.mat.forEach((m, t) => {
      const vs = [0, 1, 2].map(k => a.tri[t * 3 + k])
      const kind = a.mats[m]
      if (!test(vs, kind)) return
      const uv = v => [a.uv[v * 2], a.uv[v * 2 + 1]]
      let rect = /opacity/.test(kind)
        ? 'opacity'
        : /head/.test(kind)
          ? 'head'
          : /equipment|pistol|keffiyeh/.test(kind)
            ? 'gear'
            : 'body'
      if (
        rect === 'head' &&
        vs.every(v => inside(...uv(v), [[FACE[0], FACE[1], FACE[0] + FACE[2], FACE[1] + FACE[3]]]))
      )
        rect = 'face'
      if (swap && !isHead && rect !== 'body' && rect !== 'gear') rect = 'neck'
      const out = vs.map(v => {
        const id = `${rect}${v}`
        if (!ids.has(id)) {
          let p = [0, 1, 2].map(k => a.pos[v * 3 + k] + (isHead ? shift[k] : 0))
          let q = uv(v)
          if (isHead && look.bun && knot(a, v)) {
            const c = [
              0,
              w.rest.pos[BONE.Head * 3 + 1] + 0.125,
              w.rest.pos[BONE.Head * 3 + 2] - 0.09
            ]
            p = c.map((n, k) => n + (p[k] - n) * look.bun)
          }
          if (isHead && moves.length && /head/.test(kind)) {
            const e = Math.hypot((q[0] - 0.5) / 0.2, (q[1] - 0.3) / 0.2)
            const f = (q[1] > 0.6 ? 1 : 1 - smooth(0.6, 1, e)) * (look.shape ?? 1)
            const eye = inner.find(([b]) => b === a.si[v * 4])
            if (q[1] > 0.6 && a.pos[v * 3 + 1] > a.bind[BONE.Head * 7 + 1] - 0.05 && q[0] < 0.4) {
              p = sum(p, eye ? eye[1] : lips, look.shape ?? 1)
              // A borrowed face can draw the corners of the mouth in further than the inside follows,
              // so the gums poke through the cheek. Keep the inside narrower and deeper there.
              if (!eye) {
                const corner = smooth(0.01, 0.022, Math.abs(p[0]))
                p[0] *= 1 - 0.2 * corner
                p[2] -= 0.004 * corner
              }
            } else if (f > 0) p = sum(p, reshape(q, p[0]), f)
          }
          if (rect === 'face' && look.smile !== 0) {
            // The source faces frown a little. Lift the corners of the mouth.
            const [cx, cy] = [
              0.026,
              w.rest.pos[BONE.Head * 3 + 1] + (look.sex === 'f' ? 0.03 : 0.025)
            ]
            const g = Math.exp(-(((Math.abs(p[0]) - cx) / 0.011) ** 2 + ((p[1] - cy) / 0.011) ** 2))
            p[1] += g * (look.smile ?? 0.0026)
            p[0] += Math.sign(p[0]) * g * 0.001
          }
          if (look.jaw && isHead) {
            const lo =
              smooth(w.rest.pos[BONE.Head * 3 + 1] + 0.07, w.rest.pos[BONE.Head * 3 + 1], p[1]) *
              smooth(
                w.rest.pos[BONE.Head * 3 + 1] - 0.08,
                w.rest.pos[BONE.Head * 3 + 1] - 0.02,
                p[1]
              )
            p[0] *= 1 + look.jaw * lo
          }
          if (joint && (rect === 'neck' || (isHead && rect !== 'opacity'))) {
            // The body's neck and the borrowed one overlap for 3 cm. Tuck the open rim of each inside the other,
            // or the rims poke through as a ragged line. Hair that hangs clear of the nape stays where it is.
            const axis = [0, 2].map(k => w.rest.pos[BONE.Neck * 3 + k])
            const hangs = isHead && q[1] >= 0.76 && p[2] <= -0.02
            const tuck =
              (rect === 'neck'
                ? smooth(joint + 0.025, joint + 0.045, p[1])
                : smooth(joint + 0.032, joint + 0.012, p[1])) *
              (hangs ? smooth(0.085, 0.065, Math.hypot(p[0] - axis[0], p[2] - axis[1])) : 1)
            p[0] += (axis[0] - p[0]) * 0.16 * tuck
            p[2] += (axis[1] - p[2]) * 0.16 * tuck
            // The borrowed rim dips lowest at the nape, below where the body's own neck skin starts.
            if (isHead && !hangs) p[1] = Math.max(p[1], joint + 0.01)
          }
          if (rect === 'neck') q = [(q[0] - NECK[0]) / NECK[2], (q[1] - NECK[1]) / NECK[3]]
          if (rect === 'face') q = [(q[0] - FACE[0]) / FACE[2], (q[1] - FACE[1]) / FACE[3]]
          ids.set(
            id,
            w.b.vertex(
              p,
              q,
              rect,
              [...a.si.slice(v * 4, v * 4 + 4)],
              [...a.sw.slice(v * 4, v * 4 + 4)]
            )
          )
        }
        return ids.get(id)
      })
      w.b.tri.push(...out)
    })
  }
  const swap = head !== body
  const p = (a, v) => a.pos.slice(v * 3, v * 3 + 3)
  // Women's necklines show the chest, so the body keeps its own skin up to this height.
  const joint = swap && look.sex === 'f' ? 1.462 : 0
  // Chest skin is everything below the neck that connects to the lowest point of the head mesh at the front.
  // Earrings and loose hair float free, so they stay out.
  const skin = new Set()
  if (joint) {
    const spot = v => [...p(body, v)].map(q => Math.round(q * 4000)).join()
    const near = new Map()
    let start = null
    body.mat.forEach((m, t) => {
      if (!/head/.test(body.mats[m])) return
      const vs = [0, 1, 2].map(k => body.tri[t * 3 + k])
      if (
        vs.some(
          v =>
            p(body, v)[1] > joint + 0.045 ||
            (p(body, v)[1] > joint + 0.02 && Math.abs(p(body, v)[0]) > 0.07)
        )
      )
        return
      for (const v of vs) {
        const s = spot(v)
        if (!near.has(s)) near.set(s, [])
        near.get(s).push(vs)
        const [x, y, z] = p(body, v)
        // Long hair can hang lower, but only at the back.
        if (Math.abs(x) < 0.03 && z > -0.02 && (start === null || y < p(body, start)[1])) start = v
      }
    })
    const todo = [spot(start)]
    for (let s = todo.pop(); s; s = todo.pop()) {
      if (skin.has(s)) continue
      skin.add(s)
      for (const vs of near.get(s) ?? []) todo.push(...vs.map(spot))
    }
    skin.spot = spot
  }
  const chest = vs => joint > 0 && vs.every(v => skin.has(skin.spot(v)))
  add(
    body,
    (vs, kind) => {
      if (look.drop?.some(d => kind.includes(d))) return false
      if (
        vs.every(v =>
          inside(
            body.uv[v * 2],
            body.uv[v * 2 + 1],
            /head|opacity/.test(kind) ? (swap ? [] : look.dropHead) : look.dropBody
          )
        )
      )
        return false
      if (look.hide && !/head|opacity/.test(kind) && vs.every(v => look.hide(...p(body, v))))
        return false
      if (/head|opacity/.test(kind)) return !swap || (/head/.test(kind) && chest(vs))
      return true
    },
    false
  )
  if (!swap) return
  add(
    head,
    (vs, kind) => {
      if (/body|equipment|pistol|keffiyeh/.test(kind)) return false
      if (
        joint &&
        /head/.test(kind) &&
        vs.every(
          v => p(head, v)[1] < joint + 0.012 && (head.uv[v * 2 + 1] < 0.76 || p(head, v)[2] > -0.02)
        )
      )
        return false
      if (look.cards === false && /opacity/.test(kind)) return false
      if (look.bun === 0 && vs.every(v => knot(head, v))) return false
      if (vs.every(v => inside(head.uv[v * 2], head.uv[v * 2 + 1], look.dropHead))) return false
      return !look.hideHead || !vs.every(v => look.hideHead(...p(head, v)))
    },
    true
  )
}

/** Smooth normals shared by vertices at the same point, so texture seams do not show. */
function normals(pos, tri) {
  const key = v =>
    `${Math.round(pos[v * 3] * 5000)},${Math.round(pos[v * 3 + 1] * 5000)},${Math.round(pos[v * 3 + 2] * 5000)}`
  const sumN = new Map()
  const face = []
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3]
    const u = [0, 1, 2].map(k => pos[b + k] - pos[a + k])
    const v = [0, 1, 2].map(k => pos[c + k] - pos[a + k])
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    face.push(n)
    for (let k = 0; k < 3; k++) {
      const q = key(tri[t + k])
      if (!sumN.has(q)) sumN.set(q, [])
      sumN.get(q).push(n)
    }
  }
  const out = new Float32Array(pos.length)
  const own = new Float32Array(pos.length)
  for (let t = 0; t < tri.length; t++)
    for (let k = 0; k < 3; k++) own[tri[t] * 3 + k] += face[Math.floor(t / 3)][k]
  for (let v = 0; v < pos.length / 3; v++) {
    const o = own.slice(v * 3, v * 3 + 3)
    const ol = Math.hypot(...o) || 1
    const n = [0, 0, 0]
    // Faces that point the other way belong to the back of a thin sheet.
    for (const f of sumN.get(key(v)) ?? []) {
      const l = Math.hypot(...f) || 1
      if ((f[0] * o[0] + f[1] * o[1] + f[2] * o[2]) / l / ol > 0.1)
        for (let k = 0; k < 3; k++) n[k] += f[k]
    }
    const l = Math.hypot(...n) || 1
    for (let k = 0; k < 3; k++) out[v * 3 + k] = n[k] / l
  }
  return out
}

/** How open the space above each vertex is, from 0 to 1, by sampling the filled volume around the body. */
function openness(pos, nrm, tri) {
  const f = new Field(pos, tri, { cell: 0.015, reach: 0.03 })
  const ao = new Float32Array(pos.length / 3)
  const dirs = [
    [0, 0, 0],
    [0.7, 0.2, 0],
    [-0.7, 0.2, 0],
    [0, 0.8, 0],
    [0, -0.5, 0],
    [0, 0.2, 0.7],
    [0, 0.2, -0.7]
  ]
  for (let v = 0; v < ao.length; v++) {
    const p = [...pos.slice(v * 3, v * 3 + 3)]
    const n = [...nrm.slice(v * 3, v * 3 + 3)]
    let s = 0
    for (const d of dirs) {
      const q = [n[0] + d[0], n[1] + d[1], n[2] + d[2]]
      const l = Math.hypot(...q)
      let open = 1
      for (const r of [0.025, 0.05, 0.085, 0.13]) {
        const k = f.dist(...p.map((x, i) => x + (q[i] / l) * r + n[i] * 0.004))
        if (k < 0.004) open = Math.min(open, 0.15 + r * 3)
        else if (k < r * 0.4) open = Math.min(open, 0.55 + r * 2)
      }
      s += open
    }
    ao[v] = s / dirs.length
  }
  return ao
}

/**
 * Reshapes a face around its own nose, eyes, and mouth. Sizes are millimetres, and wide, eyes, and nostrils are shares.
 * A story character gets a face that belongs to nobody else in the crowd.
 */
function sculpt(w, look) {
  const s = { ...look.sculpt }
  w.base = w.b.pos.length / 3
  const { at, head } = new Hair(w, look, null)
  const probe = new Hair(w, look, null)
  const eyes = [1, -1].map(q => probe.eye(q))
  const [, ey, ez] = eyes[0]
  const [, cy, cz] = at.corner
  const z = y => probe.z(0, y, 1)
  const mm = v => (v ?? 0) / 1000
  const { pos, si } = w.b
  // Each bump is a centre, a reach, and a push. Bumps off the middle line repeat on the other side.
  const bumps = [
    [
      [0, at.nose, z(at.nose)],
      [0.013, 0.015, 0.022],
      [0, -mm(s.noseLong) * 0.7, mm(s.noseLong)]
    ],
    [
      [0, at.nose, z(at.nose)],
      [0.012, 0.012, 0.02],
      [0, mm(s.noseTip), 0]
    ],
    [
      [0, at.nose + 0.019, z(at.nose + 0.019)],
      [0.009, 0.01, 0.018],
      [0, 0, mm(s.noseHook)]
    ],
    [
      [0, at.chin, z(at.chin)],
      [0.022, 0.018, 0.03],
      [0, -mm(s.chin), mm(s.chin) * 0.7]
    ],
    [
      [0.047, ey - 0.02, ez - 0.004],
      [0.018, 0.014, 0.026],
      [mm(s.cheekbone), mm(s.cheekbone) * 0.2, mm(s.cheekbone) * 0.5]
    ],
    [
      [0.043, cy + 0.008, cz - 0.02],
      [0.018, 0.018, 0.026],
      [-mm(s.hollow), 0, -mm(s.hollow) * 0.4]
    ],
    [
      [0.036, cy + 0.004, cz - 0.01],
      [0.022, 0.022, 0.03],
      [mm(s.full), -mm(s.full) * 0.25, mm(s.full) * 0.5]
    ],
    [
      [0.055, cy - 0.012, cz - 0.05],
      [0.026, 0.024, 0.04],
      [mm(s.jaw), 0, 0]
    ],
    [
      [0.02, ey + 0.019, ez + 0.012],
      [0.022, 0.009, 0.025],
      [0, -mm(s.brow) * 0.3, mm(s.brow)]
    ],
    [
      [0, at.lip, z(at.lip)],
      [0.022, 0.005, 0.016],
      [0, mm(s.lips) * 0.5, mm(s.lips)]
    ],
    [
      [0, cy - 0.006, z(cy - 0.006)],
      [0.02, 0.006, 0.016],
      [0, -mm(s.lips) * 0.6, mm(s.lips)]
    ],
    [
      [0.034, cy - 0.022, cz - 0.02],
      [0.022, 0.018, 0.034],
      [mm(s.jowl), -mm(s.jowl), 0]
    ]
  ].filter(b => b[2].some(Boolean))
  const bell = (p, c, r) =>
    Math.exp(
      -(((p[0] - c[0]) / r[0]) ** 2 + ((p[1] - c[1]) / r[1]) ** 2 + ((p[2] - c[2]) / r[2]) ** 2)
    )
  for (let v = 0; v < w.base; v++) {
    const b = si[v * 4]
    if (!(b >= BONE.Neck && b <= BONE.REyeBlinkTop) && b < FACE_AT) continue
    const ball = b === BONE.LEye || b === BONE.REye
    const p = pos.slice(v * 3, v * 3 + 3)
    const o = [...p]
    for (const [c, r, d] of ball ? [] : bumps)
      for (const q of c[0] ? [1, -1] : [1]) {
        const k = bell(p, [c[0] * q, c[1], c[2]], r)
        o[0] += d[0] * q * k
        o[1] += d[1] * k
        o[2] += d[2] * k
      }
    if (s.nostrils)
      o[0] +=
        p[0] * s.nostrils * bell(p, [0, at.nose - 0.005, z(at.nose) - 0.012], [0.022, 0.011, 0.02])
    if (s.mouth) o[0] += p[0] * s.mouth * bell(p, [0, cy, cz], [0.045, 0.014, 0.03])
    if (s.eyes && !ball)
      for (const e of eyes) {
        const k =
          s.eyes *
          Math.exp(-((Math.hypot(p[0] - e[0], (p[1] - e[1]) * 1.2) / 0.019) ** 4)) *
          smooth(ez, ez + 0.008, p[2])
        o[1] += (p[1] - e[1]) * k
        o[0] += (p[0] - e[0]) * k * 0.5
      }
    // The whole face gets longer or wider. Both changes fade out at the neck and the crown.
    const face = smooth(head[1] - 0.05, head[1] - 0.005, p[1])
    if (s.long) o[1] -= mm(s.long) * smooth(ey + 0.01, at.chin, p[1]) * face
    if (s.wide) o[0] += p[0] * s.wide * face * smooth(ey + 0.09, ey + 0.02, p[1])
    for (let k = 0; k < 3; k++) pos[v * 3 + k] = o[k]
  }
  w.base = undefined
}

/** Drops the inner copy of loose hair cards, which the source stores once for each side. */
function cards(w) {
  const { pos, tri } = w.b
  const [x, y, a, b] = w.b.rects.opacity
  const c = [0, w.joint('Head', false)[1] + 0.06, w.joint('Head', false)[2]]
  const seen = new Map()
  const out = []
  for (let t = 0; t < tri.length; t += 3) {
    const v = tri.slice(t, t + 3)
    const [s, q] = [w.b.uv[v[0] * 2] * 1024, w.b.uv[v[0] * 2 + 1] * 1024]
    if (s < x || q < y || s > x + a || q > y + b) {
      out.push(...v)
      continue
    }
    const p = v.map(i => pos.slice(i * 3, i * 3 + 3))
    const key = p
      .map(i => i.map(k => Math.round(k * 5000)).join())
      .sort()
      .join('|')
    const [e, f] = [1, 2].map(k => p[k].map((n, i) => n - p[0][i]))
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    const out2 = n[0] * (p[0][0] - c[0]) + n[1] * (p[0][1] - c[1]) + n[2] * (p[0][2] - c[2]) > 0
    if (!seen.has(key) || out2) seen.set(key, out2 ? v : [v[0], v[2], v[1]])
  }
  for (const v of seen.values()) out.push(...v)
  return out
}

/** Writes the barber's haircuts and beards for one hero, each as its own set of strands. */
function buildCuts(w, look) {
  const mask = new Uint8Array(readFileSync(path.join(CACHE, `${look.id}.hair.bin`)))
  const sets = {}
  const arrays = {}
  for (const [name, scalp] of Object.entries(CUTS.scalp)) sets[name] = { scalp }
  for (const [name, face] of Object.entries(CUTS.face)) sets[name] = { ...face, scalp: undefined }
  const names = {}
  for (const [name, set] of Object.entries(sets)) {
    // The strands go on a copy, so one beard does not grow on top of another.
    const kept = ['pos', 'uv', 'si', 'sw', 'tri'].map(k => [k, w.b[k].length])
    const hair = new Hair(w, look, mask)
    hair.all(set.scalp ? { ...set, brows: null, lashes: null } : set)
    for (const [k, v] of Object.entries(hair.pack())) arrays[`${name}_${k}`] = v
    names[name] = hair.cards.length
    for (const [k, n] of kept) w.b[k].length = n
  }
  const bin = pack({ id: look.id, tones: tones(look).map(t => [t.dark, t.pale]) }, arrays)
  writeFileSync(path.join(OUT, `${look.id}_cuts.bin`), gzipSync(bin, { level: 9 }))
  console.log(`${look.id} cuts ${JSON.stringify(names)} ${(bin.length / 1024).toFixed(0)} KB`)
}

/** Writes the pieces of a gear look without their wearer. Each piece is a range of the index. */
function buildGear(w, look) {
  w.rays = undefined
  w.snapshot()
  w.bindSkin = Float32Array.from(w.b.pos)
  const from = w.b.pos.length / 3
  const start = w.b.tri.length
  const pieces = {}
  for (const [kind, { as, solid: _, ...o }] of look.wear) {
    const at = w.b.tri.length
    WEAR[kind](w, o)
    pieces[as] = [at - start, w.b.tri.length - at]
  }
  const pos = w.b.pos.slice(from * 3)
  const tri = w.b.tri.slice(start).map(v => v - from)
  const n = pos.length / 3
  if (n > 65535) throw new Error(`${look.id} has too many vertices for 16-bit indices.`)
  const qp = new Int16Array(n * 4)
  const qn = new Int8Array(n * 4)
  for (const [at, count] of Object.values(pieces)) {
    // Pieces overlap each other, so each one is shaded by itself.
    const own = tri.slice(at, at + count)
    const nrm = normals(pos, own)
    const ao = openness(pos, nrm, own)
    for (const v of new Set(own)) {
      for (let k = 0; k < 3; k++) {
        qp[v * 4 + k] = Math.round(pos[v * 3 + k] * 14000)
        qn[v * 4 + k] = Math.round(nrm[v * 3 + k] * 127)
      }
      qn[v * 4 + 3] = Math.round(Math.max(0.62, ao[v]) * 127)
    }
  }
  const bin = pack(
    {
      id: look.id,
      pieces,
      // Hair above this plane hides while a turban is worn.
      lid: [0, Math.cos(0.3), -Math.sin(0.3)].concat(
        -(
          Math.cos(0.3) * (w.joint('Head', false)[1] + 0.15) -
          Math.sin(0.3) * (w.joint('Head', false)[2] + 0.006)
        )
      )
    },
    {
      pos: qp,
      nrm: qn,
      uv: Uint16Array.from(w.b.uv.slice(from * 2), v => Math.round(v * 65535)),
      si: Uint8Array.from(w.b.si.slice(from * 4)),
      sw: Uint8Array.from(w.b.sw.slice(from * 4)),
      index: Uint16Array.from(tri)
    }
  )
  writeFileSync(path.join(OUT, `${look.id}.bin`), gzipSync(bin, { level: 9 }))
  writeFileSync(
    path.join(CACHE, `${look.id}.mesh.bin`),
    pack(
      {},
      {
        pos: new Float32Array(3),
        uv: new Float32Array(2),
        tri: new Uint32Array(3),
        si: new Uint8Array(4),
        sw: new Uint8Array(4)
      }
    )
  )
  return `${look.id} pieces ${Object.keys(pieces).join(' ')} verts ${n} ${(bin.length / 1024).toFixed(0)} KB`
}

function build(look) {
  const w = new Wearer(look)
  compose(w, look)
  if (look.sculpt) sculpt(w, look)
  if (look.gear) return buildGear(w, look)
  if (look.bun !== undefined) {
    // Close the skull where the bun was, or where a smaller one no longer covers it. The patch borrows a dark spot of the head texture, so hair grows on it too.
    w.base = w.b.pos.length / 3
    const h = new Hair(w, look, null)
    const x = []
    for (let j = 0; j < 9; j++)
      for (let i = 0; i < 11; i++) {
        const a = Math.PI + (i / 10 - 0.5) * 1.5
        const e = lerp(1.15, -0.15, j / 8)
        const d = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]
        x.push(...h.settle(sum(h.c, d, 0.1), 0.0008))
      }
    const mats = w.mats
    w.mats = IDENTITY
    w.grid(x, 11, 9, {
      tile: 'head',
      uv: (u, v) => [0.09 + u * 0.05, 0.16 + v * 0.1],
      weight: () => HEAD
    })
    w.mats = mats
    w.base = undefined
  }
  const layers = look.wear ?? []
  const refresh = () => {
    w.rays = undefined
    w.snapshot()
    w.bindSkin = Float32Array.from(w.b.pos)
  }
  refresh()
  if (look.shapeBody) {
    // Pushes painted-on clothes such as waistcoats off the body so they have an edge.
    const n = normals(w.b.pos, w.b.tri)
    for (let v = 0; v < w.count; v++) {
      const p = w.b.pos.slice(v * 3, v * 3 + 3)
      const d = look.shapeBody(p, w.names[v], n.slice(v * 3, v * 3 + 3))
      for (let k = 0; k < 3; k++) w.b.pos[v * 3 + k] += Array.isArray(d) ? d[k] : n[v * 3 + k] * d
    }
    refresh()
  }
  for (const [kind, o = {}] of layers) {
    WEAR[kind](w, o)
    if (o.solid !== false) refresh()
  }
  const hair =
    look.strands &&
    new Hair(w, look, new Uint8Array(readFileSync(path.join(CACHE, `${look.id}.hair.bin`))))
  w.core = [w.b.pos.length / 3, 0]
  hair?.all(look.strands)
  w.core[1] = w.b.pos.length / 3
  const { pos, uv, si, sw } = w.b
  if (look.id === 'veer') buildCuts(w, look)
  const tri = cards(w)
  const where = (v, rect) => {
    const [x, y, w, h] = layout(look)[rect].map(q => q / 1024)
    return [(uv[v * 2] - x) / w, (uv[v * 2 + 1] - y) / h]
  }
  const posed = w.posed()
  const ao = openness(posed, normals(posed, tri), tri)
  if (process.env.PEOPLE_DUMP)
    writeFileSync(
      path.join(process.env.PEOPLE_DUMP, `${look.id}.dump.bin`),
      pack({}, { pos: posed, tri: Uint32Array.from(tri), uv: Float32Array.from(uv) })
    )
  const nrm = normals(pos, tri)
  // Loose hair takes the shape of the head, or each flat card would catch the light on its own.
  const loose = v => {
    const [s, t] = where(v, 'opacity')
    return s >= 0 && t >= 0 && s <= 1 && t <= 1
  }
  const skull = [0, w.rest.pos[BONE.Head * 3 + 1] + 0.06, w.rest.pos[BONE.Head * 3 + 2]]
  for (let v = 0; v < uv.length / 2; v++) {
    if (!loose(v)) continue
    const d = [0, 1, 2].map(k => pos[v * 3 + k] - skull[k])
    const l = Math.hypot(...d) || 1
    for (let k = 0; k < 3; k++) nrm[v * 3 + k] = d[k] / l
  }
  const joint = look.head && look.head !== look.body
  const skinJoin = v => {
    const drop = w.rest.pos[BONE.Head * 3 + 1] - pos[v * 3 + 1]
    if (!joint || drop < 0.03 || drop > 0.11) return false
    return ['neck', 'head'].some(r => where(v, r).every(q => q >= 0 && q <= 1))
  }
  // Moustaches and beards sit on the face, so the volume test calls them buried.
  const [hx, hy, hw, hh] = layout(look).hair.map(v => v / 1024)
  // Wraps shade each other in the folds, but never to black.
  const [tx, ty, tw, th] = (layout(look).turban ?? [2, 2, 0, 0]).map(v => v / 1024)
  for (let v = 0; v < ao.length; v++) {
    if (uv[v * 2] >= tx && uv[v * 2 + 1] >= ty && uv[v * 2] <= tx + tw && uv[v * 2 + 1] <= ty + th)
      ao[v] = Math.max(ao[v], 0.62)
    const [s, t] = [uv[v * 2], uv[v * 2 + 1]]
    // Two necks overlap where a head joins another body, and each would shade the other.
    if (skinJoin(v)) ao[v] = Math.max(ao[v], 0.92)
    if (s >= hx && s <= hx + hw && t >= hy && t <= hy + hh) ao[v] = Math.max(ao[v], 0.88)
  }
  const n = pos.length / 3
  const attrs = new Float32Array(n * 5)
  for (let v = 0; v < n; v++)
    attrs.set([nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2], uv[v * 2] * 4, uv[v * 2 + 1] * 4], v * 5)
  const idx = Uint32Array.from(tri)
  const P = Float32Array.from(pos)
  // From mid distance the inside of the mouth only shows through the lips as a smudge, so low detail leaves it out.
  // Eyes, nose, and lips keep every point at the middle level, because a face tells people apart.
  const mouth = v => {
    const [s, t] = where(v, 'head')
    return s >= 0 && s < 0.2 && t > 0.58 && t <= 1
  }
  const closed = Uint32Array.from(idx.filter((_, i) => !mouth(idx[i - (i % 3)])))
  const features = Uint8Array.from({ length: n }, (_, v) => {
    const [s, t] = where(v, 'face')
    return w.keep?.has(v) || (s > 0.2 && s < 0.8 && t > 0.28 && t < 0.8) ? 1 : 0
  })
  const cut = (from, count, err, lock = null) =>
    MeshoptSimplifier.simplifyWithAttributes(
      from,
      P,
      3,
      attrs,
      5,
      [0.25, 0.25, 0.25, 0.5, 0.5],
      lock,
      Math.floor(count) * 3,
      err,
      ['Prune']
    )[0]
  const budget = look.hero ? 15000 : 9500
  // Up close, soft-edged cards replace the hard-edged ones.
  const soft = Uint32Array.from(idx.filter((_, i) => loose(idx[i - (i % 3)])))
  const solid = v => v >= w.core[0] && v < w.core[1]
  const core = Uint32Array.from(idx.filter((_, i) => solid(idx[i - (i % 3)])))
  const hard = Uint32Array.from(
    idx.filter((_, i) => !loose(idx[i - (i % 3)]) && !solid(idx[i - (i % 3)]))
  )
  const l0 = hard.length / 3 > budget ? cut(hard, budget, 0.004) : hard
  // Past 11 m a person is under 150 pixels tall, and past 34 m under 50. Crowds are mostly these two, so they stay lean.
  const l1 = cut(closed, 2000, 0.04, features)
  let l2 = cut(closed, 650, 0.09)
  if (l2.length > 850 * 3)
    l2 = MeshoptSimplifier.simplifySloppy(closed, P, 3, null, 750 * 3, 0.25)[0]
  // Reorder so the vertices used by low detail come first, then drop unused ones.
  const order = new Int32Array(n).fill(-1)
  let used = 0
  const index = []
  for (const l of [l2, l1, l0, soft, core])
    for (const v of l) {
      if (order[v] < 0) order[v] = used++
      index.push(order[v])
    }
  const qp = new Int16Array(used * 4)
  const qn = new Int8Array(used * 4)
  const qu = new Uint16Array(used * 2)
  const qs = new Uint8Array(used * 4)
  const qw = new Uint8Array(used * 4)
  let high = 0
  for (let v = 0; v < n; v++) {
    const o = order[v]
    if (o < 0) continue
    high = Math.max(high, pos[v * 3 + 1])
    for (let k = 0; k < 3; k++) {
      qp[o * 4 + k] = Math.round(pos[v * 3 + k] * 14000)
      qn[o * 4 + k] = Math.round(nrm[v * 3 + k] * 127)
    }
    qn[o * 4 + 3] = Math.round(ao[v] * 127)
    for (let k = 0; k < 2; k++) qu[o * 2 + k] = Math.round(uv[v * 2 + k] * 65535)
    for (let k = 0; k < 4; k++) {
      qs[o * 4 + k] = si[v * 4 + k]
      qw[o * 4 + k] = sw[v * 4 + k]
    }
  }
  if (used > 65535) throw new Error(`${look.id} has too many vertices for 16-bit indices.`)
  const lods = [l2.length, l1.length, l0.length]
  const bin = pack(
    {
      id: look.id,
      lods,
      soft: soft.length,
      core: core.length,
      height: +high.toFixed(3),
      eyes: [1, -1].map(s => (hair ?? new Hair(w, look, null)).eye(s).map(v => +v.toFixed(4))),
      ...(hair && { tones: tones(look).map(t => [t.dark, t.pale]) })
    },
    { pos: qp, nrm: qn, uv: qu, si: qs, sw: qw, index: Uint16Array.from(index), ...hair?.pack() }
  )
  writeFileSync(path.join(OUT, `${look.id}.bin`), gzipSync(bin, { level: 9 }))
  // The texture painter needs positions per texel for the clothes it paints on skin.
  writeFileSync(
    path.join(CACHE, `${look.id}.mesh.bin`),
    pack(
      {},
      {
        pos: P,
        uv: Float32Array.from(uv),
        tri: idx,
        si: Uint8Array.from(si),
        sw: Uint8Array.from(sw)
      }
    )
  )
  return `${look.id} hair ${hair?.cards.length ?? 0} verts ${used} tris ${lods
    .map(l => l / 3)
    .reverse()
    .join('/')} ${(bin.length / 1024).toFixed(0)} KB`
}

const plain = LOOKS.map(({ hide, hideHead, shapeBody, wear, sculpt, ...l }) => ({
  ...l,
  rects: layout(l)
}))
if (!process.env.PEOPLE_CHILD)
  writeFileSync(
    path.join(CACHE, 'looks.json'),
    JSON.stringify({ face: FACE, neck: NECK, bones: BONES.map(b => b[0]), looks: plain })
  )

// --layout writes only the files the painter and the game read. It is enough after a change to colours, prints, or paint.
const layoutOnly = process.argv.includes('--layout')
const want = process.argv.slice(2).filter(a => a !== '--layout')
// Hair grows where the painted head shows it, so the painter goes first.
if (!process.env.PEOPLE_CHILD && !layoutOnly) {
  const p = Bun.spawnSync(
    ['python3', path.join(import.meta.dirname, 'bake_people_textures.py'), '--hair', ...want],
    {
      stdout: 'inherit',
      stderr: 'inherit'
    }
  )
  if (p.exitCode) process.exit(1)
}
const list = layoutOnly ? [] : LOOKS.filter(l => !want.length || want.includes(l.id))
if (list.length > 1) {
  // One process per look. Three at once fit in memory next to the game.
  const queue = [...list]
  const work = async () => {
    for (let l = queue.shift(); l; l = queue.shift()) {
      const p = Bun.spawn([process.execPath, import.meta.path, l.id], {
        stdout: 'inherit',
        stderr: 'inherit',
        env: { ...process.env, PEOPLE_CHILD: '1' }
      })
      if (await p.exited) process.exitCode = 1
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, navigator.hardwareConcurrency) }, work))
} else
  for (const look of list) {
    const t = performance.now()
    const line = build(look)
    console.log(line, `${((performance.now() - t) / 1000).toFixed(1)}s`)
  }
/** Painted colour of each recolourable slot, which the game needs to repaint it. */
const base = l => {
  const o = {}
  for (const q of [...(l.paint ?? []), ...(l.paintHead ?? []), ...Object.values(l.tiles ?? {})])
    if (q.slot) o[q.slot] ??= q.colors?.[0] ?? q.color
  return o
}
if (!process.env.PEOPLE_CHILD) {
  const index = {}
  for (const l of LOOKS)
    index[l.id] = {
      sex: l.sex,
      ...(l.gear && { gear: true }),
      areas: l.areas ?? [],
      ...(l.child && { child: true }),
      ...(l.wear?.some(([k, o]) => k === 'skirt' || k === 'dhoti' || o?.skirted) && {
        skirt: true
      }),
      ...(l.normal && { normal: true }),
      ...(l.variants && { variants: l.variants, base: base(l) }),
      ...(l.eyes && { eyes: l.eyes }),
      ...(l.hours && { hours: l.hours }),
      ...(l.when && { when: l.when }),
      ...(l.elder && { elder: true }),
      ...(l.gait && { gait: l.gait }),
      ...(l.idle && { idle: l.idle }),
      ...(l.size && { size: l.size })
    }
  writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index))
}
