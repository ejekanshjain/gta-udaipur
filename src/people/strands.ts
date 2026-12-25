import { BONE, FACE_AT, PARENT } from './skeleton'

/** Vertex positions are 16-bit integers with this many steps per metre. */
export const STEPS = 14000

/** Hair cards as the bake stores them: one row per card, then points along each card. */
export interface StrandData {
  /** Point count, sheet cell and colour set, root width, tip width, brightness, and greyness. */
  card: Uint8Array
  at: Int16Array
  dir: Int8Array
  bone: Uint8Array
  /** Dark and pale colour of the scalp, the beard, and the brows. */
  tones: [string, string][]
}

/** Loose hair of the source model, drawn with the same soft edges. */
export interface SoftCards {
  index: Uint16Array
  pos: Int16Array
  nrm: Int8Array
  uv: Uint16Array
  si: Uint8Array
  sw: Uint8Array
}

const rgb = (c: string) => [1, 3, 5].map(i => Number.parseInt(c.slice(i, i + 2), 16))

/** Vertex arrays of loose hair. */
export interface Ribbons {
  pos: Int16Array
  nrm: Int8Array
  uv: Uint16Array
  tint: Uint8Array
  /** The colour of all the hair a strand grows among, which it takes when it is too thin to tell apart. */
  mass: Uint8Array
  si: Uint8Array
  sw: Uint8Array
  index: Uint16Array
}

/** Turns card paths into ribbons. The tint is a colour, plus 255 for strands or 0 for source cards. */
export function growStrands(s: StrandData | null, soft: SoftCards): Ribbons {
  const cards = s ? s.card.length / 8 : 0
  const points = s ? s.at.length / 3 : 0
  const loose = new Map<number, number>()
  for (const v of soft.index) if (!loose.has(v)) loose.set(v, loose.size)
  const n = loose.size + points * 2
  const pos = new Int16Array(n * 4)
  const nrm = new Int8Array(n * 4)
  const uv = new Uint16Array(n * 2)
  const tint = new Uint8Array(n * 4)
  const mass = new Uint8Array(n * 4)
  const si = new Uint8Array(n * 4)
  const sw = new Uint8Array(n * 4)
  const index = new Uint16Array(soft.index.length + (points - cards) * 6)
  let to = 0
  for (const v of soft.index) index[to++] = loose.get(v) ?? 0
  for (const [v, o] of loose) {
    for (let k = 0; k < 4; k++) {
      pos[o * 4 + k] = soft.pos[v * 4 + k]
      nrm[o * 4 + k] = soft.nrm[v * 4 + k]
      si[o * 4 + k] = soft.si[v * 4 + k]
      sw[o * 4 + k] = soft.sw[v * 4 + k]
      if (k < 3) tint[o * 4 + k] = 255
    }
    uv[o * 2] = soft.uv[v * 2]
    uv[o * 2 + 1] = soft.uv[v * 2 + 1]
  }
  if (s) {
    const tones = s.tones.map(t => t.map(rgb))
    // Scalp, beard, and brows each average their own strands.
    const sum = tones.map(() => [0, 0, 0, 0])
    const first = loose.size
    let p = 0
    let o = loose.size
    for (let c = 0; c < cards; c++) {
      const [count, cell, root, tip, light, grey] = s.card.subarray(c * 8, c * 8 + 6)
      const [dark, pale] = tones[cell >> 4]
      const u0 = (cell & 7) / 8
      const v0 = ((cell & 15) >> 3) / 2
      for (let i = 0; i < count; i++, p++) {
        const a = (i ? p - 1 : p) * 3
        const b = (i < count - 1 ? p + 1 : p) * 3
        const [tx, ty, tz] = [0, 1, 2].map(k => s.at[b + k] - s.at[a + k])
        const [nx, ny, nz] = [0, 1, 2].map(k => s.dir[p * 3 + k] / 127)
        let sx = ty * nz - tz * ny
        let sy = tz * nx - tx * nz
        let sz = tx * ny - ty * nx
        const l = Math.hypot(sx, sy, sz) || 1
        sx /= l
        sy /= l
        sz /= l
        const t = i / (count - 1)
        const w = ((root + (tip - root) * t) / 20000 / 2) * STEPS
        // Roots sit in the shade of the hair above them.
        const lit = (light / 160) * (0.7 + 0.3 * Math.min(1, t * 2.5))
        for (const e of [-1, 1]) {
          pos[o * 4] = s.at[p * 3] + sx * w * e
          pos[o * 4 + 1] = s.at[p * 3 + 1] + sy * w * e
          pos[o * 4 + 2] = s.at[p * 3 + 2] + sz * w * e
          const [qx, qy, qz] = [nx + sx * e * 0.45, ny + sy * e * 0.45, nz + sz * e * 0.45]
          const m = 127 / Math.hypot(qx, qy, qz)
          nrm[o * 4] = qx * m
          nrm[o * 4 + 1] = qy * m
          nrm[o * 4 + 2] = qz * m
          uv[o * 2] = (u0 + (e < 0 ? 0.004 : 0.121)) * 65535
          uv[o * 2 + 1] = (v0 + 0.004 + t * 0.492) * 65535
          for (let k = 0; k < 3; k++)
            tint[o * 4 + k] = Math.min(255, (dark[k] + ((pale[k] - dark[k]) * grey) / 255) * lit)
          tint[o * 4 + 3] = 255
          mass[o * 4 + 3] = cell >> 4
          // Light adds up, not paint: a few pale hairs lift a dark beard more than their share.
          for (let k = 0; k < 3; k++) sum[cell >> 4][k] += (tint[o * 4 + k] / 255) ** 2.2 * w
          sum[cell >> 4][3] += w
          si[o * 4] = s.bone[p * 3]
          si[o * 4 + 1] = s.bone[p * 3 + 1]
          sw[o * 4] = s.bone[p * 3 + 2]
          sw[o * 4 + 1] = 255 - s.bone[p * 3 + 2]
          o++
        }
        if (i) {
          const q = o - 4
          index.set([q, q + 1, q + 2, q + 2, q + 1, q + 3], to)
          to += 6
        }
      }
    }
    for (let v = first; v < n; v++) {
      const t = sum[mass[v * 4 + 3]]
      for (let k = 0; k < 3; k++) mass[v * 4 + k] = (t[k] / (t[3] || 1)) ** (1 / 2.2) * 255
    }
  }
  return { pos, nrm, uv, tint, mass, si, sw, index }
}

const HANDS = new Set([BONE.L_Hand, BONE.R_Hand])
const isHand = (b: number) => HANDS.has(b) || HANDS.has(PARENT[b]) || HANDS.has(PARENT[PARENT[b]])

export interface Arrays {
  pos: Int16Array
  nrm: Int8Array
  uv: Uint16Array
  si: Uint8Array
  sw: Uint8Array
}

/**
 * Splits long edges above a height and on the hands, and rounds the new points, so heads, turbans, and fingers lose
 * their corners in close-ups. Neighbours agree on every edge, so no cracks open.
 */
export function refine(a: Arrays, index: Uint16Array, above: number) {
  const n = a.pos.length / 4
  const low = above * STEPS
  const long = (0.008 * STEPS) ** 2
  // Lids and lips curve tightly, so they split down to shorter edges.
  const fine = (0.0035 * STEPS) ** 2
  const face = (v: number) =>
    a.si[v] >= FACE_AT || (a.si[v] >= BONE.LEye && a.si[v] <= BONE.REyeBlinkTop)
  const split = new Map<number, number>()
  const pos: number[] = []
  const nrm: number[] = []
  const uv: number[] = []
  const si: number[] = []
  const sw: number[] = []
  const out: number[] = []
  const w = new Map<number, number>()
  /** Index of the new point on an edge, or -1 to keep the edge whole. */
  const middle = (i: number, j: number) => {
    const key = i < j ? i * 65536 + j : j * 65536 + i
    const found = split.get(key)
    if (found !== undefined) return found
    const [p, q] = [i * 4, j * 4]
    const d = [0, 1, 2].map(k => a.pos[q + k] - a.pos[p + k])
    if (
      d[0] * d[0] + d[1] * d[1] + d[2] * d[2] < (face(p) && face(q) ? fine : long) ||
      !((a.pos[p + 1] > low && a.pos[q + 1] > low) || (isHand(a.si[p]) && isHand(a.si[q])))
    ) {
      split.set(key, -1)
      return -1
    }
    // Phong tessellation: lean the midpoint towards the plane at each end.
    const bend = (o: number) => {
      const x = a.nrm[o] / 127
      const y = a.nrm[o + 1] / 127
      const z = a.nrm[o + 2] / 127
      return [x, y, z, ((d[0] * x + d[1] * y + d[2] * z) / 2) * (o === p ? -1 : 1)]
    }
    const [e, f] = [bend(p), bend(q)]
    const soft = e[0] * f[0] + e[1] * f[1] + e[2] * f[2] > 0.35 ? 0.36 : 0
    const at = n + pos.length / 4
    for (let k = 0; k < 3; k++)
      pos.push((a.pos[p + k] + a.pos[q + k]) / 2 + (e[k] * e[3] + f[k] * f[3]) * soft)
    pos.push(0)
    const m = Math.hypot(e[0] + f[0], e[1] + f[1], e[2] + f[2]) || 1
    for (let k = 0; k < 3; k++) nrm.push(((e[k] + f[k]) / m) * 127)
    nrm.push((a.nrm[p + 3] + a.nrm[q + 3]) / 2)
    for (let k = 0; k < 2; k++) uv.push((a.uv[i * 2 + k] + a.uv[j * 2 + k]) / 2)
    w.clear()
    for (let k = 0; k < 4; k++) {
      w.set(a.si[p + k], (w.get(a.si[p + k]) ?? 0) + a.sw[p + k])
      w.set(a.si[q + k], (w.get(a.si[q + k]) ?? 0) + a.sw[q + k])
    }
    const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4)
    const sum = top.reduce((s, x) => s + x[1], 0)
    // Weights must add up to 255 exactly, or the point drifts off the surface.
    let left = 255
    for (let k = 1; k < 4; k++) left -= Math.round(((top[k]?.[1] ?? 0) / sum) * 255)
    for (let k = 0; k < 4; k++) {
      si.push(top[k]?.[0] ?? 0)
      sw.push(k ? Math.round(((top[k]?.[1] ?? 0) / sum) * 255) : left)
    }
    split.set(key, at)
    return at
  }
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]]
    const m = [middle(v[0], v[1]), middle(v[1], v[2]), middle(v[2], v[0])]
    const cut = m.filter(q => q >= 0).length
    if (cut === 0) out.push(...v)
    else if (cut === 3)
      out.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2])
    else {
      // Turn the triangle so its first edge is split and, with two splits, its last edge is whole.
      let r = 0
      while (m[r] < 0 || (cut === 2 && m[(r + 2) % 3] >= 0)) r++
      const [x, y, z] = [v[r], v[(r + 1) % 3], v[(r + 2) % 3]]
      const [e, f] = [m[r], m[(r + 1) % 3]]
      if (cut === 1) out.push(x, e, z, e, y, z)
      else out.push(e, y, f, x, e, f, x, f, z)
    }
  }
  const grow = <T extends Int16Array | Int8Array | Uint16Array | Uint8Array>(
    from: T,
    more: number[]
  ) => {
    const to = new (from.constructor as new (n: number) => T)(from.length + more.length)
    to.set(from)
    to.set(more, from.length)
    return to
  }
  return {
    pos: grow(a.pos, pos),
    nrm: grow(a.nrm, nrm),
    uv: grow(a.uv, uv),
    si: grow(a.si, si),
    sw: grow(a.sw, sw),
    index: Uint16Array.from(out)
  }
}
