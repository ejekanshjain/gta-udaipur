/**
 * Builds public/animals/animals.bin from the models in assets-src/animals.
 *
 * Every animal goes through the same steps: turn it to face +z in metres, cut away its stand, thin it out, bind it to the
 * shared skeleton in src/animals/rig.ts, move it from the artist's pose to a straight standing pose, add horns, tails,
 * cloth, and tack, then measure ambient occlusion and pack three levels of detail.
 *
 * Usage: bun tools/bake_animals.ts, then python3 tools/bake_animals_textures.py
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptSimplifier } from 'meshoptimizer'
import * as THREE from 'three'
import { type Baked, BONES, HEAD, JAW, LEG, NECK, TAIL, TRUNK } from '../src/animals/rig'
import {
  Bvh,
  bounds,
  type Chart,
  empty,
  keep,
  pack,
  readGlb,
  type Soup,
  smooth,
  subdivide,
  transform,
  weld
} from './bake_animals_lib'
import { SPECS, type Spec, setThinner } from './bake_animals_specs'

const root = `${import.meta.dir}/..`
const out = `${root}/public/animals`
const scratch = `${root}/claude-scratchpad/animals`
mkdirSync(out, { recursive: true })
mkdirSync(`${scratch}/baked`, { recursive: true })
await MeshoptSimplifier.ready

/** Works out smooth normals again after a mesh has been bent. */
function relight(s: Soup) {
  const { id, count } = weld(s, 1e-5)
  const sum = new Float64Array(count * 3)
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let t = 0; t < s.index.length; t += 3) {
    a.fromArray(s.pos, s.index[t] * 3)
    b.fromArray(s.pos, s.index[t + 1] * 3).sub(a)
    c.fromArray(s.pos, s.index[t + 2] * 3).sub(a)
    b.cross(c)
    for (let k = 0; k < 3; k++)
      for (let d = 0; d < 3; d++) sum[id[s.index[t + k]] * 3 + d] += b.getComponent(d)
  }
  id.forEach((w, i) => {
    a.fromArray(sum, w * 3)
      .normalize()
      .toArray(s.nor, i * 3)
  })
}

/** A mesh with bone weights and paint, ready to pack. */
export interface Skinned extends Soup {
  bone: number[]
  weight: number[]
  /** Red, green, blue, and gloss, 0 to 1. */
  color: number[]
  /** Openness to the sky, how much coat colour applies, how leg-like the fur runs, and the accessory number. */
  paint: number[]
}

/** Turns a source model to face +z with its feet at y = 0. */
export function orient(spec: Spec, s: Soup) {
  const u = new THREE.Vector3(...spec.up).normalize()
  const x = u
    .clone()
    .cross(new THREE.Vector3(...spec.forward))
    .normalize()
  const m = new THREE.Matrix4().makeBasis(x, u, x.clone().cross(u)).transpose()
  if (spec.pitch) m.premultiply(new THREE.Matrix4().makeRotationX((spec.pitch * Math.PI) / 180))
  transform(s, m)
  const b = bounds(s)
  const c = b.getCenter(new THREE.Vector3())
  const q = spec.height / (b.max.y - b.min.y)
  const [dx, dy, dz] = spec.shift ?? [0, 0, 0]
  transform(
    s,
    new THREE.Matrix4()
      .makeTranslation(dx, dy, dz)
      .multiply(new THREE.Matrix4().makeScale(q, q, q))
      .multiply(new THREE.Matrix4().makeTranslation(-c.x, -b.min.y, -c.z))
  )
}

/** Thins a mesh to a number of triangles while keeping its outline, normals, and texture seams. */
function thin(s: Soup, triangles: number): Soup {
  if (s.index.length / 3 <= triangles) return s
  const n = s.mat.length
  const attr = new Float32Array(n * 5)
  for (let i = 0; i < n; i++) {
    attr.set(s.nor.slice(i * 3, i * 3 + 3), i * 5)
    attr.set(s.uv.slice(i * 2, i * 2 + 2), i * 5 + 3)
  }
  const [index] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(s.index),
    Float32Array.from(s.pos),
    3,
    attr,
    5,
    [0.35, 0.35, 0.35, 0.4, 0.4],
    null,
    triangles * 3,
    0.2,
    []
  )
  return keep({ ...s, index: Array.from(index) }, () => true)
}

setThinner(thin)

const v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2])

/** Distance from a point to a bone. */
function reach(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a)
  const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(d) / Math.max(d.lengthSq(), 1e-9), 0, 1)
  return p.distanceTo(a.clone().addScaledVector(d, t))
}

type Points = Record<string, THREE.Vector3>

/** Works out how strongly each bone pulls each vertex, strongest four first. */
function bind(s: Soup, spec: Spec, at: Points) {
  const n = s.mat.length
  const all = BONES.map(() => new Float64Array(n))
  const p = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    p.fromArray(s.pos, i * 3)
    const own = spec.own?.(p.x, p.y, p.z, s.mat[i])
    if (own !== undefined) {
      all[own][i] = 1
      continue
    }
    let sum = 0
    BONES.forEach(([a, b], k) => {
      if (!at[a] || !at[b]) return
      const r = spec.radius(k)
      let w = (reach(p, at[a], at[b]) / r + 0.02) ** -6
      const leg = LEG.findIndex(l => k >= l && k < l + 4)
      if (leg >= 0) {
        // A leg never pulls the skin of the other side.
        const side = leg % 2 ? -1 : 1
        const mid =
          (at[a].x + (at[`${a.slice(0, 1)}${leg % 2 ? 'l' : 'r'}${a.slice(2)}`]?.x ?? 0)) / 2
        w *= THREE.MathUtils.smoothstep((p.x - mid) * side, -0.02 * r, 0.45 * r)
      }
      all[k][i] = w
      sum += w
    })
    for (const w of all) w[i] /= sum
  }
  smooth(s, all, spec.soft ?? 6, 0.5, 1e-5)
  const bone: number[] = []
  const weight: number[] = []
  for (let i = 0; i < n; i++) {
    const top = all
      .map((w, k) => [w[i], k])
      .sort((a, b) => b[0] - a[0])
      .slice(0, 4)
    const sum = top.reduce((t, a) => t + a[0], 0)
    for (const [w, k] of top) {
      bone.push(w > 0.004 * sum ? k : 0)
      weight.push(w > 0.004 * sum ? w / sum : 0)
    }
  }
  return { bone, weight }
}

/** Matrices that carry each bone from the artist's pose to the standing pose, plus the joints that result. */
function repose(spec: Spec) {
  const from: Points = {}
  for (const [k, p] of Object.entries(spec.joints)) from[k] = v(p)
  const to: Points = {}
  for (const [k, p] of Object.entries(spec.stand)) to[k] = v(p)
  const mats: THREE.Matrix4[] = []
  const carry = (joint: string, m: THREE.Matrix4) => {
    if (from[joint]) to[joint] ??= from[joint].clone().applyMatrix4(m)
  }
  for (const j of ['pelvis', 'spine', 'chest', 'neck', 'neck2', 'head', 'nose'])
    if (from[j]) to[j] ??= from[j].clone()
  BONES.forEach(([a, b], k) => {
    if (!from[a] || !from[b]) {
      mats.push(new THREE.Matrix4())
      return
    }
    if (k === JAW || k === JAW + 1 || k === JAW + 2 || k === TRUNK) carry(a, mats[HEAD])
    if (k === TAIL) carry(a, mats[0])
    to[a] ??= from[a].clone()
    if (!to[b]) {
      if (k === JAW || k === JAW + 1 || k === JAW + 2 || k === TRUNK) carry(b, mats[HEAD])
      else to[b] = from[b].clone()
    }
    const d0 = from[b].clone().sub(from[a])
    const d1 = to[b].clone().sub(to[a])
    const dir = d0.clone().normalize()
    const along = d1.length() / d0.length()
    const fat = spec.fat?.(k) ?? 1
    // Stretch along the bone, fatten across it, then turn it.
    const s = new THREE.Matrix4().identity()
    const e = s.elements
    const axis = [dir.x, dir.y, dir.z]
    for (let c = 0; c < 3; c++)
      for (let r = 0; r < 3; r++)
        e[c * 4 + r] = (r === c ? fat : 0) + (along - fat) * axis[c] * axis[r]
    const turn = new THREE.Quaternion().setFromUnitVectors(dir, d1.normalize())
    const left = spec.left?.[k]
    if (left) {
      // A turned head also rolls, so line up its left side as well as its length.
      const frame = (f: THREE.Vector3, l: THREE.Vector3) => {
        const x = l.clone().addScaledVector(f, -l.dot(f)).normalize()
        return new THREE.Matrix4().makeBasis(x, f.clone().cross(x), f)
      }
      turn.setFromRotationMatrix(
        frame(d1, new THREE.Vector3(1, 0, 0)).multiply(frame(dir, v(left)).transpose())
      )
    }
    mats.push(
      new THREE.Matrix4()
        .makeTranslation(to[a])
        .multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn))
        .multiply(s)
        .multiply(new THREE.Matrix4().makeTranslation(from[a].clone().negate()))
    )
  })
  return { from, to, mats }
}

/** Moves a bound mesh by its bone matrices. */
function skin(s: Skinned, mats: THREE.Matrix4[]) {
  const p = new THREE.Vector3()
  const q = new THREE.Vector3()
  const sum = new THREE.Matrix4()
  const nm = new THREE.Matrix3()
  for (let i = 0; i < s.mat.length; i++) {
    sum.elements.fill(0)
    for (let k = 0; k < 4; k++) {
      const m = mats[s.bone[i * 4 + k]].elements
      for (let e = 0; e < 16; e++) sum.elements[e] += m[e] * s.weight[i * 4 + k]
    }
    p.fromArray(s.pos, i * 3)
      .applyMatrix4(sum)
      .toArray(s.pos, i * 3)
    q.fromArray(s.nor, i * 3)
      .applyMatrix3(nm.getNormalMatrix(sum))
      .normalize()
      .toArray(s.nor, i * 3)
  }
}

/** Fraction of the sky each vertex sees. */
function occlusion(s: Skinned, height: number) {
  const solid = new Bvh(s, t => s.paint[s.index[t * 3] * 4 + 3] < 0.5)
  const dirs: THREE.Vector3[] = []
  for (let i = 0; i < 40; i++) {
    const y = 1 - (2 * i + 1) / 40
    const a = i * 2.399963
    dirs.push(
      new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y))
    )
  }
  const n = new THREE.Vector3()
  const p = new THREE.Vector3()
  const ao = new Float64Array(s.mat.length)
  for (let i = 0; i < ao.length; i++) {
    n.fromArray(s.nor, i * 3)
    p.fromArray(s.pos, i * 3).addScaledVector(n, height * 0.006)
    let open = 0
    let total = 0
    for (const d of dirs) {
      const c = d.dot(n)
      if (c < 0.08) continue
      total += c
      const hit = solid.cast(p, d, height * 0.45)
      open += hit < 0 ? c : c * Math.min(1, (hit / (height * 0.45)) ** 0.8)
    }
    ao[i] = total ? open / total : 1
  }
  smooth(s, [ao], 2, 0.5, 1e-5)
  for (let i = 0; i < ao.length; i++) s.paint[i * 4] = Math.min(1, ao[i])
}

export interface Extra extends Soup {
  color: number[]
  /** Fixed bone weights, or nothing to follow the nearest skin. */
  bones?: [number, number][][]
  accessory?: number
  /** Coat colour strength, 0 for painted things. */
  coat?: number
}

/** Adds a built or borrowed part to an animal. */
function join(s: Skinned, e: Extra, skinCount: number) {
  const base = s.mat.length
  const p = new THREE.Vector3()
  for (let i = 0; i < e.mat.length; i++) {
    s.pos.push(...e.pos.slice(i * 3, i * 3 + 3))
    s.nor.push(...e.nor.slice(i * 3, i * 3 + 3))
    s.uv.push(...e.uv.slice(i * 2, i * 2 + 2))
    s.mat.push(e.mat[i])
    s.color.push(...e.color.slice(i * 4, i * 4 + 4))
    s.paint.push(1, e.coat ?? 0, 0, e.accessory ?? 0)
    if (e.bones) {
      const b = e.bones[i]
      for (let k = 0; k < 4; k++) {
        s.bone.push(b[k]?.[0] ?? 0)
        s.weight.push(b[k]?.[1] ?? 0)
      }
      continue
    }
    p.fromArray(e.pos, i * 3)
    let best = 1e9
    let at = 0
    for (let k = 0; k < skinCount; k++) {
      const d =
        (s.pos[k * 3] - p.x) ** 2 + (s.pos[k * 3 + 1] - p.y) ** 2 + (s.pos[k * 3 + 2] - p.z) ** 2
      if (d < best) {
        best = d
        at = k
      }
    }
    for (let k = 0; k < 4; k++) {
      s.bone.push(s.bone[at * 4 + k])
      s.weight.push(s.weight[at * 4 + k])
    }
  }
  for (const i of e.index) s.index.push(i + base)
}

interface Sheet {
  size: number
  charts: Chart[]
  sources: (string | null)[]
}

/** Bakes one animal to its own file, so that all of them can run at once. */
function bake(spec: Spec) {
  const files: Buffer[] = []
  let at = 0
  const write = (b: ArrayBufferView) => {
    const buf = Buffer.from(b.buffer, b.byteOffset, b.byteLength)
    const pad = (4 - (buf.length % 4)) % 4
    files.push(buf, Buffer.alloc(pad))
    at += buf.length + pad
  }
  const { soup, textures } = readGlb(`${root}/assets-src/animals/${spec.file}.glb`)
  textures.forEach((t, i) => {
    if (t) writeFileSync(`${scratch}/baked/${spec.file}_${i}.img`, t)
  })
  orient(spec, soup)
  let s = soup
  if (spec.keep) {
    const test = spec.keep
    s = keep(s, (a, b, c) =>
      [a, b, c].every(i => test(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2], s.mat[i]))
    )
  }
  if (spec.round) s = subdivide(s)
  if (spec.shape || spec.round) {
    const p = new THREE.Vector3()
    for (let i = 0; i < s.mat.length; i++) {
      p.fromArray(s.pos, i * 3)
      spec.shape?.(p)
      p.toArray(s.pos, i * 3)
    }
    relight(s)
  }
  if (spec.blur) {
    const axes = [0, 1, 2].map(d =>
      Float64Array.from({ length: s.mat.length }, (_, i) => s.pos[i * 3 + d])
    )
    smooth(s, axes, spec.blur, 0.5, 1e-6)
    for (let i = 0; i < s.mat.length; i++) for (let d = 0; d < 3; d++) s.pos[i * 3 + d] = axes[d][i]
  }
  if (spec.split) {
    // Feather cards and bodies thin out at different rates.
    const card = spec.split.test
    const a = thin(
      keep(s, i => !card(s.mat[i])),
      spec.triangles
    )
    const b = thin(
      keep(s, i => card(s.mat[i])),
      spec.split.triangles
    )
    s = empty()
    for (const m of [a, b]) {
      const base = s.mat.length
      for (const k of ['pos', 'nor', 'uv', 'mat'] as const) for (const x of m[k]) s[k].push(x)
      for (const i of m.index) s.index.push(i + base)
    }
  } else s = thin(s, spec.triangles)

  const { from, to, mats } = repose(spec)
  const body: Skinned = { ...s, ...bind(s, spec, from), color: [], paint: [] }
  const src = body.pos.slice()
  skin(body, mats)
  for (let i = 0; i < body.mat.length; i++) {
    const a = src.slice(i * 3, i * 3 + 3)
    const b = body.pos.slice(i * 3, i * 3 + 3)
    const c = spec.paint(a, b, body.mat[i])
    body.color.push(...c.rgb, c.gloss ?? 0)
    let leg = 0
    for (let k = 0; k < 4; k++) {
      const x = body.bone[i * 4 + k]
      if (x >= LEG[0] && x < TRUNK) leg += body.weight[i * 4 + k]
      else if (x >= NECK && x < HEAD) leg += body.weight[i * 4 + k] * 0.3
    }
    body.paint.push(1, c.coat ?? 1, leg, 0)
  }
  const size = spec.atlas ?? 1024
  const sources: (string | null)[] = textures.map((t, i) => (t ? `${spec.file}_${i}.img` : null))
  const reserve: [number, number] = spec.reserve ?? [24, 24]
  const skinCount = body.mat.length
  const extras =
    spec.extras?.({
      body,
      joints: to,
      onHead: q => v(q).applyMatrix4(mats[HEAD]),
      size,
      solid: new Bvh(body),
      sources,
      scratch
    }) ?? []
  // Parts with a texture of their own share the atlas. Built parts already point into the reserved corner.
  for (const e of extras) join(body, e, skinCount)
  const textured: Soup = {
    ...body,
    index: body.index.filter((_, i) => body.mat[body.index[i - (i % 3)]] >= 0)
  }
  const { charts, scale } = spec.flat
    ? { charts: [] as Chart[], scale: 0 }
    : pack(textured, size, spec.sizes ?? sources.map(() => [1024, 1024]), reserve, spec.joinUv)
  writeFileSync(
    `${scratch}/baked/${spec.kind}.sheet.json`,
    JSON.stringify({ size, charts, sources } satisfies Sheet)
  )

  // Move to real size, with the feet at the origin of the pelvis and chest line.
  const g = spec.scale
  for (let i = 0; i < body.pos.length; i++) body.pos[i] *= g
  for (const p of Object.values(to)) p.multiplyScalar(g)
  occlusion(body, spec.height * g)

  const n = body.mat.length
  const lods: number[][] = [body.index]
  for (const share of spec.lods ?? [0.3, 0.1]) {
    const [index] = MeshoptSimplifier.simplifyWithAttributes(
      Uint32Array.from(body.index),
      Float32Array.from(body.pos),
      3,
      Float32Array.from(body.uv),
      2,
      [0.3, 0.3],
      null,
      Math.floor((body.index.length / 3) * share) * 3,
      1,
      []
    )
    lods.push(Array.from(index))
  }
  // Order vertices by first use so the coarse levels stay near the front of the buffer.
  const order = new Int32Array(n).fill(-1)
  let next = 0
  for (const l of [...lods].reverse()) for (const i of l) if (order[i] < 0) order[i] = next++
  const pos = new Uint16Array(next * 4)
  const nor = new Int8Array(next * 4)
  const uv = new Uint16Array(next * 2)
  const bone = new Uint8Array(next * 4)
  const weight = new Uint8Array(next * 4)
  const color = new Uint8Array(next * 4)
  const paint = new Uint8Array(next * 4)
  const b = new THREE.Box3()
  for (let i = 0; i < n; i++)
    if (order[i] >= 0) b.expandByPoint(v(body.pos.slice(i * 3, i * 3 + 3)))
  const span = b.getSize(new THREE.Vector3())
  for (let i = 0; i < n; i++) {
    const o = order[i]
    if (o < 0) continue
    for (let d = 0; d < 3; d++) {
      const [low, size] = [b.min.getComponent(d), span.getComponent(d)]
      pos[o * 4 + d] = Math.round(((body.pos[i * 3 + d] - low) / size) * 65535)
      nor[o * 4 + d] = Math.round(body.nor[i * 3 + d] * 127)
    }
    for (let d = 0; d < 2; d++)
      uv[o * 2 + d] = Math.round(THREE.MathUtils.clamp(body.uv[i * 2 + d], 0, 1) * 65535)
    let left = 255
    for (let d = 3; d >= 0; d--) {
      bone[o * 4 + d] = body.bone[i * 4 + d]
      weight[o * 4 + d] = d ? Math.round(body.weight[i * 4 + d] * 255) : left
      left -= weight[o * 4 + d]
      color[o * 4 + d] = Math.round(THREE.MathUtils.clamp(body.color[i * 4 + d], 0, 1) * 255)
      paint[o * 4 + d] =
        d === 3
          ? body.paint[i * 4 + 3]
          : Math.round(THREE.MathUtils.clamp(body.paint[i * 4 + d], 0, 1) * 255)
    }
  }
  const offset = at
  for (const a of [pos, nor, uv, bone, weight, color, paint]) write(a)
  const indexOffset = at
  const ranges: [number, number][] = []
  const index: number[] = []
  for (const l of lods) {
    ranges.push([index.length, l.length])
    for (const i of l) index.push(order[i])
  }
  write(Uint16Array.from(index))
  const joints: Baked['joints'] = {}
  for (const [k, p] of Object.entries(to))
    joints[k] = p.toArray().map(x => +x.toFixed(4)) as [number, number, number]
  const entry: Baked = {
    kind: spec.kind,
    joints,
    vertices: next,
    offset,
    lods: ranges,
    indexOffset,
    indexCount: index.length,
    low: b.min.toArray() as [number, number, number],
    size: span.toArray() as [number, number, number],
    texture: `${spec.kind}.webp`
  }
  writeFileSync(`${scratch}/baked/${spec.kind}.json`, JSON.stringify(entry))
  writeFileSync(`${scratch}/baked/${spec.kind}.part`, Buffer.concat(files))
  writeFileSync(
    `${scratch}/b_${spec.kind}.json`,
    JSON.stringify({
      pos: body.pos.map(x => +x.toFixed(5)),
      nor: body.nor.map(x => +x.toFixed(3)),
      index: body.index,
      joints
    })
  )
  console.log(
    spec.kind,
    `${next} vertices, triangles ${lods.map(l => l.length / 3).join(' / ')}, texture scale ${scale.toFixed(2)}, ${charts.length} charts, box ${b.min.toArray().map(x => x.toFixed(2))} to ${b.max.toArray().map(x => x.toFixed(2))}`
  )
}

const [first, kind] = process.argv.slice(2)
if (first === '--one') {
  const spec = SPECS.find(s => s.kind === kind)
  if (spec) bake(spec)
} else {
  const todo = first ? process.argv.slice(2) : SPECS.map(s => s.kind)
  const jobs = todo.map(
    k =>
      Bun.spawn(['bun', import.meta.path, '--one', k], { stdout: 'inherit', stderr: 'inherit' })
        .exited
  )
  if ((await Promise.all(jobs)).some(c => c !== 0))
    throw new Error('An animal did not bake, so animals.bin stays as it was.')
  const list: Baked[] = []
  const parts: Buffer[] = []
  let at = 0
  for (const s of SPECS) {
    const b = JSON.parse(readFileSync(`${scratch}/baked/${s.kind}.json`, 'utf8')) as Baked
    const part = readFileSync(`${scratch}/baked/${s.kind}.part`)
    list.push({ ...b, offset: b.offset + at, indexOffset: b.indexOffset + at })
    parts.push(part)
    at += part.length
  }
  const head = Buffer.from(JSON.stringify(list))
  const pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32)
  const length = Buffer.alloc(4)
  length.writeUInt32LE(head.length + pad.length)
  const all = gzipSync(Buffer.concat([length, head, pad, ...parts]), { level: 9 })
  writeFileSync(`${out}/animals.bin`, all)
  console.log(
    `animals.bin is ${(all.length / 1024).toFixed(0)} KB, ${(at / 1024).toFixed(0)} KB unpacked`
  )
}
