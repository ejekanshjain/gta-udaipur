/**
 * Hair for the people bake: moustaches, beards, brows, lashes, and scalp hair, grown as cards from the skin.
 *
 * Each card is a short path of points with a width. src/people/strands.ts turns the paths into ribbons when a look
 * loads, which keeps the download small. The clumps they show come from tools/bake_people_strands.py.
 */
import { BONE, FACE, FACE_AT } from './bake_people_lib.mjs'

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const lerp = (a, b, t) => a + (b - a) * t
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]
const unit = a => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
/** Removes the part of a direction that points out of the skin. */
const along = (d, n) => unit(add(d, n, -dot(d, n)))
const MM = 0.001

/** Cells of the strand sheet: rows of eight, tapered locks first. */
const LOCK = [0, 1, 2, 3]
const THIN = [4, 5]
const WISP = [6, 7]
const SHEET = [8, 9]
const LOOSE = [10, 11]
const LASH = [12]
const BROW = [13]

/** Smooth curve through points at t from 0 to 1. */
function curve(pts, t) {
  const f = Math.min(pts.length - 1.0001, Math.max(0, t) * (pts.length - 1))
  const k = Math.floor(f)
  const u = f - k
  const [a, b, c, d] = [-1, 0, 1, 2].map(o => pts[Math.min(pts.length - 1, Math.max(0, k + o))])
  return b.map(
    (_, m) =>
      0.5 *
      (2 * b[m] +
        (c[m] - a[m]) * u +
        (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * u * u +
        (3 * b[m] - a[m] - 3 * c[m] + d[m]) * u ** 3)
  )
}

/**
 * Moustache shapes in millimetres. path runs from under the nose to the tip on one side, relative to the middle of
 * the upper lip. high is the half height along it, and thick is how far it stands off the skin.
 */
const TASH = {
  // Broad Rajput moustache with tips that curl up and inwards.
  rajput: {
    path: [
      [1, 3],
      [9, 2.5],
      [18, -1],
      [27, -4],
      [36, -2.5],
      [44, 4],
      [48.5, 13],
      [47, 21],
      [42, 23.5]
    ],
    high: [4.2, 6.2, 6.6, 6, 4.8, 3.6, 2.4, 1.3, 0.5],
    thick: [3.5, 6.5, 7, 6.5, 5.5, 4.2, 3, 1.8, 0.8]
  },
  // Waxed handlebar with small raised tips.
  handlebar: {
    path: [
      [1, 2.5],
      [9, 1.5],
      [18, -2],
      [26, -4],
      [33, -2],
      [38.5, 4],
      [40, 10]
    ],
    high: [3.4, 5, 5.2, 4.2, 2.8, 1.6, 0.5],
    thick: [2.6, 4.6, 5, 4.2, 3, 1.9, 0.8]
  },
  // Thick everyday moustache that ends at the corners of the mouth.
  chevron: {
    path: [
      [0.8, 2.5],
      [8, 1.5],
      [16, -1],
      [23, -4.5],
      [28, -8]
    ],
    high: [4, 5.4, 5.2, 4, 1.4],
    thick: [2.4, 3.8, 3.8, 2.8, 1]
  },
  // Thin and exact, a line above the lip.
  pencil: {
    path: [
      [2.2, 0.5],
      [9, 0],
      [17, -2],
      [24, -4.5],
      [30, -5.5]
    ],
    high: [1.7, 2.3, 2.2, 1.7, 0.5],
    thick: [1.2, 1.7, 1.7, 1.4, 0.6]
  },
  // Runs down past the mouth to the jaw.
  horseshoe: {
    path: [
      [1, 2.5],
      [10, 1],
      [19, -2.5],
      [27, -8],
      [30.5, -17],
      [30.5, -27],
      [28.5, -37]
    ],
    high: [4.2, 5.4, 5.4, 5, 4.4, 4, 2.4],
    thick: [2.8, 4.4, 4.8, 4.4, 3.6, 3, 1.4]
  },
  // Long and soft, falling into a beard.
  droop: {
    path: [
      [1, 3],
      [9, 2],
      [18, -2.5],
      [26, -9],
      [31, -19],
      [33, -31],
      [33, -43]
    ],
    high: [3.8, 5.6, 6, 5.6, 4.8, 3.8, 1.6],
    thick: [3, 5, 6, 6.5, 6.5, 6, 4]
  }
}

/**
 * Dark colour, pale colour, and share of pale hairs for the scalp, the beard, and the brows. A look with
 * moustacheGrey adds a fourth set, because a moustache often whitens before the beard under it.
 */
export const tones = look => {
  const hair = { dark: look.hair ?? '#3a2618', pale: '#d8d3ca', share: 0, ...look.greying }
  const beard = { ...hair, dark: look.beard ?? hair.dark, ...look.beardGrey }
  return [
    hair,
    beard,
    { ...hair, dark: look.browColor ?? '#120d0a', share: hair.share * 0.35, ...look.browGrey },
    ...(look.moustacheGrey ? [{ ...beard, ...look.moustacheGrey }] : [])
  ]
}

const SKIN = /Head|Jaw|Neck/
/** Bones above the mouth. A moustache must not follow the jaw. */
const UPPER = /Head(?!.*LowerLip)/

/** Grows hair on one finished character. Everything is measured in the bind pose. */
export class Hair {
  cards = []
  /** Which of the look's hair colours new cards take: 0 for the scalp, 1 for the beard, 2 for brows and lashes. */
  tone = 0

  constructor(w, look, mask) {
    this.tones = tones(look)
    this.w = w
    this.look = look
    this.mask = mask
    const { pos, tri } = w.b
    const [hx, hy, hz] = w.joint('Head', false)
    this.head = [hx, hy, hz]
    this.tris = []
    for (let t = 0; t < tri.length; t += 3) {
      const v = [tri[t], tri[t + 1], tri[t + 2]]
      const q = v.map(i => w.headUv(i))
      // Skin only: the mouth, eyes, and loose pieces sit lower in the source layout.
      if (q.some(p => !p || p[1] > 0.6)) continue
      if (v.some(i => pos[i * 3 + 1] < hy - 0.09)) continue
      const p = v.map(i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]])
      const n = cross(sub(p[1], p[0]), sub(p[2], p[0]))
      this.tris.push({ v, p, uv: q, n: unit(n), area: Math.hypot(...n) / 2 })
    }
    this.seed = 7
    this.c = [0, hy + 0.065, hz + 0.012]
    this.sphere()
    this.front()
    this.measure()
  }

  random() {
    this.seed = (this.seed * 16807) % 2147483647
    return this.seed / 2147483647
  }

  /** Random number around 0, mostly within one spread. */
  jitter(s = 1) {
    return (this.random() + this.random() + this.random() - 1.5) * 1.2 * s
  }

  pick(list) {
    return list[Math.floor(this.random() * list.length)]
  }

  /** Distance from the middle of the head to the skin in every direction. */
  sphere() {
    const nu = 96
    const nv = 64
    let r = new Float32Array(nu * nv)
    for (const { p } of this.tris) {
      // Splat points of each triangle. The gaps fill in below.
      const n = 7
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n - i; j++) {
          const q = sub(add(add(p[0], sub(p[1], p[0]), i / n), sub(p[2], p[0]), j / n), this.c)
          const l = Math.hypot(...q)
          const [u, v] = this.angles(q, l, nu, nv)
          const k = Math.round(v) * nu + (Math.round(u) % nu)
          if (l > r[k]) r[k] = l
        }
    }
    for (let pass = 0; pass < 40; pass++) {
      const o = r.slice()
      for (let v = 0; v < nv; v++)
        for (let u = 0; u < nu; u++) {
          const k = v * nu + u
          if (pass > 2 && r[k]) continue
          let s = r[k] ? r[k] * 2 : 0
          let m = r[k] ? 2 : 0
          for (const [a, b] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
          ]) {
            const y = v + b
            if (y < 0 || y >= nv) continue
            const z = r[y * nu + ((u + a + nu) % nu)]
            if (z) {
              s += z
              m++
            }
          }
          if (m) o[k] = s / m
        }
      r = o
    }
    this.ball = { r, nu, nv }
  }

  angles(q, l, nu, nv) {
    return [
      ((Math.atan2(q[0], q[2]) / (Math.PI * 2) + 1) % 1) * nu,
      (Math.acos(Math.min(1, Math.max(-1, q[1] / l))) / Math.PI) * (nv - 1)
    ]
  }

  /** Skin distance along the direction of a point. */
  radius(p) {
    const { r, nu, nv } = this.ball
    const q = sub(p, this.c)
    const [u, v] = this.angles(q, Math.hypot(...q) || 1, nu, nv)
    const i = Math.floor(u)
    const j = Math.min(nv - 2, Math.floor(v))
    const at = (a, b) => r[b * nu + (a % nu)]
    return lerp(
      lerp(at(i, j), at(i + 1, j), u - i),
      lerp(at(i, j + 1), at(i + 1, j + 1), u - i),
      v - j
    )
  }

  /** How far a point stands off the skin. */
  height(p) {
    return Math.hypot(...sub(p, this.c)) - this.radius(p)
  }

  /** Smooth outward direction of the skin near a point. */
  normal(p) {
    const e = 0.006
    const g = [0, 1, 2].map(k => {
      const a = [...p]
      const b = [...p]
      a[k] += e
      b[k] -= e
      return this.height(a) - this.height(b)
    })
    return unit(g)
  }

  /** Moves a point to a height above the skin. */
  settle(p, h) {
    const d = unit(sub(p, this.c))
    return add(this.c, d, this.radius(p) + h)
  }

  /** Depth of the face seen from the front, in one millimetre cells. */
  front() {
    const nx = 161
    const ny = 241
    const z = new Float32Array(nx * ny).fill(-1)
    const o = [-0.08, this.head[1] - 0.08]
    for (const { p, n } of this.tris) {
      if (n[2] < 0.02) continue
      const [a, b, c] = p.map(q => [(q[0] - o[0]) / MM, (q[1] - o[1]) / MM, q[2]])
      const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
      if (Math.abs(d) < 1e-6) continue
      for (
        let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
        y <= Math.min(ny - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
        y++
      )
        for (
          let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
          x <= Math.min(nx - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
          x++
        ) {
          const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d
          const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
          if (u < -0.02 || v < -0.02 || u + v > 1.02) continue
          const k = y * nx + x
          z[k] = Math.max(z[k], a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]))
        }
    }
    this.flat = { z, nx, ny, o }
  }

  /** Front of the face at x and y, averaged over a few millimetres. */
  z(x, y, r = 1) {
    const { z, nx, ny, o } = this.flat
    let s = 0
    let m = 0
    const cx = Math.round((x - o[0]) / MM)
    const cy = Math.round((y - o[1]) / MM)
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        const [a, b] = [cx + i, cy + j]
        if (a < 0 || b < 0 || a >= nx || b >= ny || z[b * nx + a] < 0) continue
        s += z[b * nx + a]
        m++
      }
    return m ? s / m : this.head[2] + 0.03
  }

  slope(x, y) {
    const e = 0.005
    return unit([
      (this.z(x - e, y, 2) - this.z(x + e, y, 2)) / (2 * e),
      (this.z(x, y - e, 2) - this.z(x, y + e, 2)) / (2 * e),
      1
    ])
  }

  /** Finds the nose, lips, and chin on the middle line of the face. */
  measure() {
    const [, hy] = this.head
    const scan = (from, to, best) => {
      let k = from
      for (let y = from; y <= to; y += 0.0005) if (best(this.z(0, y, 1), this.z(0, k, 1))) k = y
      return k
    }
    const high = (a, b) => a > b
    const low = (a, b) => a < b
    const nose = scan(hy + 0.04, hy + 0.1, high)
    const bone = n => {
      const s = [0, 0, 0, 0]
      const { pos, si, sw } = this.w.b
      for (let v = 0; v < this.w.base; v++)
        for (let k = 0; k < 4; k++)
          if (si[v * 4 + k] === FACE_AT + FACE.indexOf(n)) {
            const q = sw[v * 4 + k]
            for (let i = 0; i < 3; i++) s[i] += pos[v * 3 + i] * q
            s[3] += q
          }
      return s.slice(0, 3).map(v => v / (s[3] || 1))
    }
    const corner = bone('L_Corner')
    // The upper lip swells out just above the mouth, and the skin dips under the nose.
    const lip = scan(corner[1], nose - 0.012, high)
    const base = scan(lip, nose - 0.004, low)
    this.at = {
      nose,
      lip,
      base,
      corner,
      brow: bone('L_BrowIn'),
      chin: scan(hy - 0.03, corner[1] - 0.012, high)
    }
  }

  /** Hair cover of the source texture at a head coordinate, from 0 to 1. */
  cover([u, v]) {
    const n = 512
    const x = Math.min(n - 1, Math.max(0, Math.floor(u * n)))
    const y = Math.min(n - 1, Math.max(0, Math.floor(v * n)))
    return this.mask[y * n + x] / 255
  }

  /** Random points on the head. per is the count per square centimetre where density returns 1. */
  roots(per, density) {
    const out = []
    for (const t of this.tris) {
      let n = t.area * 1e4 * per
      n = Math.floor(n) + (this.random() < n % 1 ? 1 : 0)
      for (let i = 0; i < n; i++) {
        let a = this.random()
        let b = this.random()
        if (a + b > 1) [a, b] = [1 - a, 1 - b]
        const mix = q => q[0].map((v, k) => v + (q[1][k] - v) * a + (q[2][k] - v) * b)
        const uv = mix(t.uv)
        const p = mix(t.p)
        const d = density(uv, p, t.n)
        if (this.random() < d) out.push({ p, n: t.n, uv, d, tri: t, a, b })
      }
    }
    return out
  }

  /** The two strongest bones of the skin at a point of the head. */
  bones(p, only = SKIN) {
    // Look through the head's own points once per region, because every card asks.
    const { si, sw } = this.w.b
    this.near ??= new Map()
    if (!this.near.has(only)) {
      const s = this.w.bindSkin
      const list = []
      for (let v = 0; v < this.w.base; v++)
        if (s[v * 3 + 1] > this.head[1] - 0.12 && only.test(this.w.names[v]))
          list.push(s[v * 3], s[v * 3 + 1], s[v * 3 + 2], v)
      this.near.set(only, Float32Array.from(list))
    }
    const list = this.near.get(only)
    const best = [
      [9, 0],
      [9, 0],
      [9, 0],
      [9, 0]
    ]
    for (let i = 0; i < list.length; i += 4) {
      const d = (list[i] - p[0]) ** 2 + (list[i + 1] - p[1]) ** 2 + (list[i + 2] - p[2]) ** 2
      if (d >= best[3][0]) continue
      best[3] = [d, list[i + 3]]
      best.sort((a, b) => a[0] - b[0])
    }
    const w = new Map()
    for (const [d, v] of best)
      for (let k = 0; k < 4; k++) {
        const s = sw[v * 4 + k] / (d + 0.00002)
        if (s) w.set(si[v * 4 + k], (w.get(si[v * 4 + k]) ?? 0) + s)
      }
    return [...w].sort((a, b) => b[1] - a[1]).slice(0, 2)
  }

  /**
   * Adds one card. path holds points, wide the root and tip width in metres, and light the brightness.
   * order sorts cards from the skin outwards.
   */
  card(path, { cell, wide, light = 1, grey = this.random(), order = 0, bones, normals }) {
    const { share = 0 } = this.tones[this.tone]
    // Single pale hairs among dark ones come in thin locks.
    if (grey < share && share < 0.75) wide = wide.map(v => v * 0.5)
    this.cards.push({
      path,
      cell,
      wide,
      light,
      grey: grey < share ? 1 - this.random() * 0.5 : this.random() * 0.15,
      tone: this.tone,
      order,
      bones: bones ?? path.map(p => this.bones(p)),
      normals: normals ?? path.map(p => this.normal(p))
    })
  }

  /** Grows a hair over the skin. turn gives its direction at each step and lift its height above the skin. */
  grow(root, { length, steps = 3, turn, lift, free = false }) {
    let p = root.p
    const path = [this.settle(p, 0.0002)]
    for (let i = 1; i <= steps; i++) {
      const u = i / steps
      p = add(p, turn(p, u, root), length / steps)
      const h = lift(u)
      const now = this.height(p)
      if (!free || now < h) p = this.settle(p, h)
      path.push(p)
    }
    return path
  }

  /** Grows everything a look asks for. */
  all({ scalp, brows = {}, lashes = {}, beard, moustache }) {
    if (scalp) this.scalp(scalp)
    this.tone = 2
    if (brows) this.brows(brows)
    if (lashes) this.lashes(lashes)
    this.tone = 1
    for (const b of [beard].flat()) if (b) this.beard(b)
    if (this.tones.length > 3) this.tone = 3
    if (moustache) this.moustache(moustache)
  }

  moustache({ style = 'chevron', size = 1, dense = 1, core = true, lift = 0 }) {
    const { path, high, thick } = TASH[style]
    const { lip, base, corner } = this.at
    const y0 = lerp(lip, base, 0.5) + lift * MM
    // Fit the shape to this mouth: its corners sit 28 mm out on the drawings.
    const fit = Math.max(0.85, Math.min(1.15, corner[0] / 0.0265))
    const skin = 0.036
    for (const s of [-1, 1]) {
      const spot = t => {
        const [x, y] = curve(path, t)
        const px = x * MM * fit * (0.6 + 0.4 * size)
        const py = y0 + y * MM * (0.5 + 0.5 * size)
        const q = Math.min(px, skin)
        // Past the cheek the tip leaves the face and follows its last slope.
        const z = Math.max(
          this.z(s * px, py, 2),
          this.z(s * q, Math.min(py, y0 + 0.006), 3) - (px - q) * 0.55
        )
        const n = this.slope(s * q, Math.min(py, y0 + 0.004))
        return { p: [s * px, py, z], n: unit([n[0], n[1] * 0.4, n[2]]) }
      }
      const frame = t => {
        const a = spot(t)
        const d = unit(sub(spot(Math.min(1, t + 0.03)).p, spot(Math.max(0, t - 0.03)).p))
        return {
          ...a,
          up: unit(cross(a.n, d)).map(v => v * s),
          h:
            curve(
              high.map(v => [v]),
              t
            )[0] *
            MM *
            size,
          k:
            curve(
              thick.map(v => [v]),
              t
            )[0] *
            MM *
            size
        }
      }
      const at = (t, b, h) => {
        const f = frame(Math.min(1, t))
        return add(
          add(f.p, f.up, b * f.h),
          f.n,
          0.0004 + f.k * h * Math.sqrt(Math.max(0, 1 - b * b * 0.85))
        )
      }
      const n = Math.round(120 * dense * (0.5 + 0.5 * size))
      const free = path.findIndex(q => q[0] * fit > 33)
      const last = free < 0 ? 1 : (free - 0.5) / (path.length - 1)
      for (let i = 0; i < n; i++) {
        const layer = i / n
        const from = this.random() ** 1.15 * 0.78 - 0.02
        const to = Math.min(1, from + lerp(0.24, 0.44, this.random()))
        const b = this.random() * 2 - 1
        const steps = 4
        const pts = []
        const bones = []
        const normals = []
        for (let k = 0; k <= steps; k++) {
          const u = k / steps
          const t = lerp(Math.max(0, from), to, u)
          const drop = (1 - smooth(0, 0.3, t)) * 0.4 * (u - 0.3)
          const c = b * (1 - 0.35 * u) - drop + 0.08 * Math.sin(u * 3 + i)
          pts.push(at(t, Math.max(-1, Math.min(1, c)), layer * Math.min(1, u * 3 + 0.05)))
          bones.push(this.bones(spot(Math.min(t, last)).p, UPPER))
          const f = frame(t)
          normals.push(unit(add(f.n, f.up, c * 0.9)))
        }
        const tip =
          curve(
            high.map(v => [v]),
            to
          )[0] *
          MM *
          size
        this.card(pts, {
          cell: this.pick(layer > 0.9 ? THIN : LOCK),
          wide: [0.0042 * (0.7 + 0.3 * size), Math.min(0.004, tip * 1.8 + 0.0004)],
          light: lerp(0.62, 1.05, layer) + this.jitter(0.1),
          order: layer,
          bones,
          normals
        })
      }
      if (!core) continue
      // A soft body under the hairs, which also stands in for them from a distance.
      const nu = 15
      const nv = 7
      const x = []
      for (let j = 0; j < nv; j++)
        for (let i = 0; i < nu; i++) {
          const a = (j / (nv - 1)) * Math.PI
          const f = frame((i / (nu - 1)) * 0.97)
          x.push(
            ...add(
              add(f.p, f.up, -Math.cos(a) * f.h * 0.82),
              f.n,
              Math.sin(a) * f.k * 0.72 - 0.0006
            )
          )
        }
      this.w.gridBind(x, nu, nv, {
        tile: 'hair',
        uv: (u, v) => [0.1 + v * 0.8, 0.02 + u * 0.44],
        weight: (_, u) => new Map(this.bones(spot(Math.min(u * 0.97, last)).p, UPPER)),
        core: 'column'
      })
    }
  }

  /** Where a beard grows, in head texture coordinates. full adds the cheeks and throat. */
  jaw([u, v], full = 1) {
    const a = Math.abs(u - 0.5)
    const top = curve(
      [[0.414], [0.425], [0.415], [0.387], [0.378], [0.368], [0.352], [0.325], [0.29]],
      a / 0.176
    )[0]
    const low = lerp(0.505, 0.44, smooth(0.05, 0.18, a)) + 0.02 * full
    const lip = smooth(1, 1.25, Math.hypot((u - 0.5) / 0.047, (v - 0.394) / 0.02))
    return (
      smooth(top - 0.01, top + 0.014 / full, v) *
      smooth(low, low - 0.03, v) *
      smooth(0.19, 0.165, a) *
      lip
    )
  }

  /**
   * Full beard. long is the length at the chin, side at the cheeks, both in metres.
   * part splits it at the chin in the Rajput way and sweeps both halves up and back.
   */
  beard({ long = 0.03, side = 0.012, per = 5, part = 0, wide = 0.006, puff = 0.004, from = 0 }) {
    const { corner } = this.at
    const roots = this.roots(per, uv => this.jaw(uv) * (Math.abs(uv[0] - 0.5) >= from ? 1 : 0))
    for (const r of roots) {
      const layer = this.random()
      const x = Math.abs(r.p[0])
      const chin =
        Math.exp(-((x / 0.034) ** 2)) * smooth(corner[1] + 0.006, corner[1] - 0.02, r.p[1])
      const length = lerp(side, long, chin) * lerp(0.65, 1.12, this.random())
      const s = Math.sign(r.p[0]) || 1
      const hang = length > 0.035
      const steps = hang ? 5 : 3
      const path = this.grow(r, {
        length,
        steps,
        free: hang,
        turn: (p, u) => {
          const n = this.normal(p)
          if (part) {
            // The comb lays the hair along the jaw towards the ear, so it may lift a little but not stand out from the cheek.
            const sweep = [s * part * 1.1, -0.55 + u * 0.7 * part, -0.5 * part]
            const out = sweep[0] * n[0] + sweep[1] * n[1] + sweep[2] * n[2]
            return unit(add(add(sweep, n, 0.1 - Math.max(0, out) * 0.9), [this.jitter(0.1), 0, 0]))
          }
          // Down the jaw, drawing together under the chin as it gets longer.
          const pull = hang ? -p[0] * 6 * u : 0
          return unit(
            add(
              [pull + this.jitter(0.12), -1, 0.12 * chin],
              n,
              lerp(0.55, 0.05, u) * (hang ? 1 : 0.8)
            )
          )
        },
        lift: u =>
          (0.001 + puff * (0.35 + 0.65 * layer)) * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.62)
      })
      this.card(path, {
        cell: this.pick(layer > 0.86 ? THIN : LOCK),
        wide: [wide * lerp(0.8, 1.2, this.random()), wide * (hang ? 0.7 : 0.45)],
        light: lerp(0.66, 1.06, layer) + this.jitter(0.1),
        order: layer * 0.9,
        // Long hair swings with the jaw and rests on the chest.
        bones: hang ? path.map((p, i) => (i ? this.fall(p, r) : this.bones(p))) : undefined
      })
    }
  }

  /** Weights of beard hair below the chin. */
  fall(p, root) {
    const t = smooth(this.head[1] - 0.05, this.head[1] - 0.18, p[1])
    if (t > 0)
      return [
        [BONE.MJaw, 1 - t * 0.75],
        [BONE.Spine2, t * 0.75]
      ]
    return this.bones(root.p)
  }

  /** Eyebrow hairs over the painted brows. */
  brows({ per = 26, long = 0.0085, wide = 0.0032 } = {}) {
    const roots = this.roots(per, uv => {
      const a = Math.abs(uv[0] - 0.5)
      if (a < 0.012 || a > 0.115 || uv[1] < 0.225 || uv[1] > 0.268) return 0
      return this.look.elder
        ? smooth(0.05, 0.3, this.cover(uv)) * 0.7
        : smooth(0.45, 0.9, this.cover(uv))
    })
    for (const r of roots) {
      const s = Math.sign(r.p[0])
      const inner = smooth(0.03, 0.012, Math.abs(r.p[0]))
      const path = this.grow(r, {
        length: long * lerp(0.7, 1.1, this.random()) * (1 - 0.35 * inner),
        steps: 2,
        turn: p =>
          along(
            [
              s,
              0.12 + inner * 0.2 - smooth(0.035, 0.05, Math.abs(r.p[0])) * 0.4 + this.jitter(0.2),
              -0.2
            ],
            this.normal(p)
          ),
        lift: u => 0.0004 + 0.0011 * Math.sin(u * 2.2)
      })
      this.card(path, {
        cell: this.pick(BROW),
        wide: [wide, wide * 0.6],
        light: 0.95 + this.jitter(0.15),
        order: 0.2
      })
    }
  }

  /** Lashes along the edge of each lid. */
  lashes({ long = 0.0075, low = 0.0035 } = {}) {
    const { z, nx, o } = this.flat
    for (const s of [-1, 1]) {
      const [cx, cy, cz, r] = this.eye(s)
      // The lid starts where skin first covers the eyeball, going up or down from its middle.
      const rim = dir => {
        const pts = []
        for (let x = -0.016; x <= 0.016; x += MM) {
          const i = Math.round((cx + x - o[0]) / MM)
          for (let y = 0; y < 0.012; y += MM / 4) {
            const j = Math.round((cy + dir * y - o[1]) / MM)
            const ball = cz + Math.sqrt(Math.max(0, r * r - x * x - y * y))
            if (z[j * nx + i] > ball - 0.0008) {
              if (y > 0.001) pts.push([cx + x, cy + dir * y, z[j * nx + i]])
              break
            }
          }
        }
        // The cells are coarse, so even the line out.
        return pts.map((_, i) =>
          [0, 1, 2].map(k => {
            const near = [-2, -1, 0, 1, 2].map(
              d => pts[Math.min(pts.length - 1, Math.max(0, i + d))][k]
            )
            return near.reduce((a, v) => a + v, 0) / 5
          })
        )
      }
      for (const up of [true, false]) {
        const line = rim(up ? 1 : -1)
        if (line.length < 6) continue
        const n = up ? 24 : 12
        const lid = up
          ? BONE[s > 0 ? 'LEyeBlinkTop' : 'REyeBlinkTop']
          : FACE_AT + FACE.indexOf(s > 0 ? 'L_LidLow' : 'R_LidLow')
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n
          const q = t * 2 - 1
          // Longest at the outer third, and short at the very corners.
          const size = (1 - Math.abs(q) ** 3 * 0.8) * (0.85 + 0.3 * q * s) * (up ? long : low)
          const p = curve(line, t)
          const out = unit([q * 0.7 + this.jitter(0.1), up ? 0.1 : -0.6, 1])
          const path = [0, 0.5, 1].map(u =>
            add(add(p, out, size * u), [0, up ? 1 : -0.2, 0], size * 0.6 * u * u)
          )
          this.card(path, {
            cell: LASH[0],
            wide: [0.0022, 0.0026],
            light: 0.2,
            grey: 1,
            order: 0.95,
            bones: path.map(() => [[lid, 1]]),
            normals: path.map(() => [0, 0.3, 0.95])
          })
        }
      }
    }
  }

  /** Middle of an eyeball. */
  eye(s) {
    const b = BONE[s > 0 ? 'LEye' : 'REye']
    const { pos, si, sw } = this.w.b
    const lo = [9, 9, 9]
    const hi = [-9, -9, -9]
    for (let v = 0; v < this.w.base; v++)
      if (si[v * 4] === b && sw[v * 4] > 200)
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], pos[v * 3 + k])
          hi[k] = Math.max(hi[k], pos[v * 3 + k])
        }
    const r = (hi[0] - lo[0]) / 2
    return [(hi[0] + lo[0]) / 2, (hi[1] + lo[1]) / 2, hi[2] - r, r]
  }

  /**
   * Scalp hair over the painted hair. comb is back, side, crop, or part.
   * part draws hair from a centre line to a knot at the back, as for plaits and buns.
   */
  scalp({
    comb = 'crop',
    per = 1.5,
    long = 0.03,
    wide = 0.011,
    puff = 0.004,
    knot,
    sweep = 1,
    messy = 0.25,
    temples = 0
  }) {
    const [, hy, hz] = this.head
    const top = [0, hy + 0.2, hz - 0.02]
    const lid = this.w.lid
    const edge = uv => {
      // Falls from 1 inside the hair to 0 at the hairline.
      let s = 0
      for (const [a, b] of [
        [0.018, 0],
        [-0.018, 0],
        [0, 0.018],
        [0, -0.018]
      ])
        s += this.cover([uv[0] + a, uv[1] + b])
      return s / 4
    }
    const roots = this.roots(per * 1.8, (uv, p) => {
      const a = Math.abs(uv[0] - 0.5)
      // Brows, stubble, nostrils, and ears are dark too, but no scalp.
      if (a < 0.13 && uv[1] > 0.2) return 0
      if (uv[1] > 0.43 || (a < 0.19 && uv[1] > 0.345) || p[1] < hy - 0.035) return 0
      if (a > 0.21 && a < 0.33 && uv[1] > 0.29 && this.ear(p)) return 0
      if (lid?.(p)) return 0
      const k = this.cover(uv)
      // Stray hairs that cross the parting look like cuts on the forehead.
      if (comb === 'part' && Math.abs(p[0]) < 0.028 && edge(uv) < 0.8) return 0
      return k < 0.3 ? 0 : smooth(0.25, 0.7, k) * (0.6 + 0.4 * (1 - edge(uv)))
    })
    const nape = knot ?? [0, hy + 0.07, hz - 0.1]
    if (comb === 'part') messy *= 0.35
    for (const r of roots) {
      const layer = this.random()
      const e = edge(r.uv)
      const rim = smooth(0.95, 0.55, e)
      const side = smooth(0.03, 0.065, Math.abs(r.p[0]))
      const high = smooth(hy + 0.08, hy + 0.17, r.p[1])
      const s = Math.sign(r.p[0]) || 1
      const turn = p => {
        const n = this.normal(p)
        let d
        if (comb === 'back') d = [s * 0.1, -0.35 * side, -1]
        else if (comb === 'side')
          d =
            high > 0.3
              ? [-sweep, 0.1, lerp(-0.15, 0.5, smooth(0.0, 0.09, p[2] - hz))]
              : [0, -1, -0.45]
        else if (comb === 'part') {
          const to = unit(sub(nape, p))
          const near = smooth(0.03, 0.004, Math.abs(p[0])) * smooth(hy + 0.1, hy + 0.15, p[1])
          d = add(to, [s * 1.4, -0.1, 0.1], near)
        } else {
          // Away from the crown in a whorl.
          const o = sub(p, add(top, [0, 0, -0.035]))
          d = add(unit(o), [o[2] * 5, 0, -o[0] * 5], 0.6)
          if (p[1] < hy + 0.12) d = [0, -1, -0.35]
        }
        return along(add(d, [this.jitter(messy), this.jitter(messy), this.jitter(messy)]), n)
      }
      const l =
        long *
        lerp(0.6, 1.15, this.random()) *
        lerp(1, 0.55, rim) *
        (comb === 'part' ? 1 : lerp(0.55, 1, high))
      const path = this.grow(r, {
        length: l,
        steps: 3,
        turn,
        lift: u =>
          (0.0008 + puff * layer * lerp(1, 0.35, rim) * lerp(0.35, 1, high)) *
          Math.sin(Math.min(1, u * 1.5) * Math.PI * 0.6)
      })
      this.card(path, {
        cell: this.pick(rim > 0.6 ? [...LOOSE, ...WISP] : layer > 0.8 ? LOOSE : SHEET),
        wide: [wide * lerp(1, 0.6, rim), wide * lerp(0.85, 0.4, rim)],
        light: lerp(0.72, 1.12, layer) + this.jitter(0.08),
        // Grey starts at the temples.
        grey:
          this.random() +
          temples *
            (1 -
              side *
                (1 - smooth(0.4, 1, high)) *
                smooth(hz - 0.03, hz, r.p[2]) *
                smooth(hy + 0.05, hy + 0.07, r.p[1])),
        order: layer * 0.8,
        bones: path.map(() => [[BONE.Head, 1]])
      })
    }
  }

  /** Whether a point lies on an ear, which stands out from the skull. */
  ear(p) {
    return Math.abs(p[0]) > 0.071 && p[2] < this.head[2] + 0.04 && p[1] < this.head[1] + 0.1
  }

  /** Packed arrays for the model file, or nothing for a look without cards. */
  pack() {
    if (!this.cards.length) return null
    const cards = this.cards.sort((a, b) => a.order - b.order)
    const points = cards.reduce((n, c) => n + c.path.length, 0)
    const card = new Uint8Array(cards.length * 8)
    const at = new Int16Array(points * 3)
    const dir = new Int8Array(points * 3)
    const bone = new Uint8Array(points * 3)
    const byte = v => Math.min(255, Math.max(0, Math.round(v)))
    let n = 0
    cards.forEach((c, i) => {
      card.set(
        [
          c.path.length,
          c.cell | (c.tone << 4),
          byte(c.wide[0] * 20000),
          byte(c.wide[1] * 20000),
          byte(c.light * 160),
          byte(c.grey * 255)
        ],
        i * 8
      )
      c.path.forEach((p, k) => {
        at.set(
          p.map(v => Math.round(v * 14000)),
          n * 3
        )
        dir.set(
          c.normals[k].map(v => Math.round(v * 127)),
          n * 3
        )
        const [[a, x], [b, y] = [a, 0]] = c.bones[k]
        bone.set([a, b, byte((x / (x + y)) * 255)], n * 3)
        n++
      })
    })
    return { hair_card: card, hair_at: at, hair_dir: dir, hair_bone: bone }
  }
}
