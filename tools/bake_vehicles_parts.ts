/** Code-built geometry for tools/bake_vehicles.ts. */
import { CODE, type Code } from './bake_vehicles_lib'

export type V3 = [number, number, number]

/** How a surface looks. Colours are linear 0 to 1. */
export interface Look {
  color: V3
  rough: number
  metal: number
  code: Code
  part: string
  glass: boolean
  /** A decal cell from tools/bake_vehicles_atlas.py, or an image key. Empty for plain colour. */
  tex: string
}

const hex = (h: string): V3 => {
  const n = Number.parseInt(h.slice(1), 16)
  const f = (v: number) => (v / 255) ** 2.2
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)]
}

const look = (color: string, rough: number, metal = 0, more: Partial<Look> = {}): Look => ({
  color: hex(color),
  rough,
  metal,
  code: 'none',
  part: 'body',
  glass: false,
  tex: '',
  ...more
})

export const LOOK = {
  paint: look('#ffffff', 0.32, 0, { code: 'paint' }),
  chrome: look('#d9dbdc', 0.14, 1),
  steel: look('#a5a8aa', 0.38, 1),
  dark: look('#17181a', 0.62),
  plastic: look('#1d1e20', 0.5),
  rubber: look('#151515', 0.88),
  canvas: look('#1a1b1d', 0.82),
  vinyl: look('#2a2320', 0.55),
  glass: look('#20282a', 0.05, 0, { glass: true }),
  wood: look('#6d4326', 0.55),
  lens: look('#f4f6f8', 0.12, 0, { code: 'head' }),
  /** Clear lamp cover. */
  cover: look('#8d979c', 0.08, 0, { code: 'head', glass: true }),
  tail: look('#8f0c08', 0.2, 0, { code: 'tail' }),
  white: look('#e9e7e0', 0.4),
  yellow: look('#e0a11a', 0.42)
}
export const tinted = (l: Look, color: string, more: Partial<Look> = {}): Look => ({
  ...l,
  color: hex(color),
  ...more
})

/** Collects triangles with a look each. */
export class Build {
  readonly corner: number[] = []
  readonly looks: Look[] = []

  tri(a: V3, b: V3, c: V3, l: Look, n?: [V3, V3, V3], uv: number[] = [0, 0, 0, 0, 0, 0]) {
    const u = sub(b, a)
    const v = sub(c, a)
    const f = norm(cross(u, v))
    ;[a, b, c].forEach((p, i) => {
      const m = n ? n[i] : f
      this.corner.push(p[0], p[1], p[2], m[0], m[1], m[2], uv[i * 2], uv[i * 2 + 1])
    })
    this.looks.push(l)
  }

  /** Corners run counter-clockwise from the bottom left, seen from outside. */
  quad(a: V3, b: V3, c: V3, d: V3, l: Look, n?: [V3, V3, V3, V3], uv = [0, 1, 1, 1, 1, 0, 0, 0]) {
    this.tri(a, b, c, l, n && [n[0], n[1], n[2]], [uv[0], uv[1], uv[2], uv[3], uv[4], uv[5]])
    this.tri(a, c, d, l, n && [n[0], n[2], n[3]], [uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]])
  }

  /** A box with rounded edges when r is above 0. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, l: Look, r = 0) {
    // Mirrored calls give the corners the other way round, which would turn the box inside out.
    if (x0 > x1) [x0, x1] = [x1, x0]
    if (!r) {
      const p = (i: number, j: number, k: number): V3 => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0]
      this.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), l)
      this.quad(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), l)
      this.quad(p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), l)
      this.quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), l)
      this.quad(p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0), l)
      this.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), l)
      return
    }
    // A rounded box is a cube sphere whose corners are pushed out to the box.
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]
    const h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2]
    const q = Math.min(r, h[0], h[1], h[2])
    const t = [-1, -0.42, 0, 0, 0.42, 1]
    const s = [-1, -1, -1, 1, 1, 1]
    for (let a = 0; a < 3; a++)
      for (const side of [-1, 1]) {
        const u = (a + 1) % 3
        const w = (a + 2) % 3
        const at = (i: number, j: number) => {
          const d: V3 = [0, 0, 0]
          d[a] = side
          d[u] = t[i]
          d[w] = t[j]
          const n = norm(d)
          const p: V3 = [0, 0, 0]
          p[a] = c[a] + side * (h[a] - q) + n[a] * q
          p[u] = c[u] + s[i] * (h[u] - q) + n[u] * q
          p[w] = c[w] + s[j] * (h[w] - q) + n[w] * q
          return { p, n }
        }
        for (let i = 0; i < 5; i++)
          for (let j = 0; j < 5; j++) {
            const [A, B, C, D] =
              side > 0
                ? [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
                : [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]
            this.quad(A.p, B.p, C.p, D.p, l, [A.n, B.n, C.n, D.n])
          }
      }
  }

  /** A tube through points. */
  tube(path: V3[], r: number, l: Look, sides = 8, caps = false) {
    const rings = path.map((p, i) => {
      const d = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]))
      const a = norm(cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d))
      const b = cross(d, a)
      return Array.from({ length: sides }, (_, k) => {
        const t = (k / sides) * Math.PI * 2
        const n = add(mul(a, Math.cos(t)), mul(b, Math.sin(t)))
        return { p: add(p, mul(n, r)), n, d }
      })
    })
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const m = (k + 1) % sides
        const [A, B, C, D] = [rings[i][k], rings[i][m], rings[i + 1][m], rings[i + 1][k]]
        this.quad(A.p, B.p, C.p, D.p, l, [A.n, B.n, C.n, D.n])
      }
    if (caps)
      for (const [i, s] of [
        [0, -1],
        [rings.length - 1, 1]
      ] as const)
        for (let k = 1; k + 1 < sides; k++) {
          const [a, b, c] = [rings[i][0].p, rings[i][k].p, rings[i][k + 1].p]
          s > 0 ? this.tri(a, b, c, l) : this.tri(a, c, b, l)
        }
  }

  /** A surface through rows of points, smooth unless flat. Rows run along +z order with x rising for an upward face. */
  sheet(rows: V3[][], l: Look | ((i: number, j: number) => Look), flat = false) {
    const m = rows.length
    const n = rows[0].length
    const nrm = rows.map((row, i) =>
      row.map((_, j) =>
        norm(
          cross(
            sub(rows[Math.min(i + 1, m - 1)][j], rows[Math.max(i - 1, 0)][j]),
            sub(rows[i][Math.min(j + 1, n - 1)], rows[i][Math.max(j - 1, 0)])
          )
        )
      )
    )
    for (let i = 0; i + 1 < m; i++)
      for (let j = 0; j + 1 < n; j++) {
        const k = typeof l === 'function' ? l(i, j) : l
        const uv = [j / (n - 1), i / (m - 1), (j + 1) / (n - 1), (i + 1) / (m - 1)]
        this.quad(
          rows[i][j],
          rows[i + 1][j],
          rows[i + 1][j + 1],
          rows[i][j + 1],
          k,
          flat ? undefined : [nrm[i][j], nrm[i + 1][j], nrm[i + 1][j + 1], nrm[i][j + 1]],
          [uv[0], uv[1], uv[0], uv[3], uv[2], uv[3], uv[2], uv[1]]
        )
      }
  }

  /** A solid of revolution about the x axis. profile holds [x, radius] pairs. */
  lathe(
    cx: number,
    cy: number,
    cz: number,
    profile: [number, number][],
    l: Look | ((i: number) => Look),
    sides = 28
  ) {
    for (let i = 0; i + 1 < profile.length; i++) {
      const [xa, ra] = profile[i]
      const [xb, rb] = profile[i + 1]
      const nl = Math.hypot(xb - xa, rb - ra) || 1
      const nx = -(rb - ra) / nl
      const nr = (xb - xa) / nl
      for (let k = 0; k < sides; k++) {
        const at = (x: number, r: number, q: number): V3 => [
          cx + x,
          cy + r * Math.sin(q),
          cz + r * Math.cos(q)
        ]
        const nn = (q: number): V3 => [nx, nr * Math.sin(q), nr * Math.cos(q)]
        const a = (k / sides) * Math.PI * 2
        const b = ((k + 1) / sides) * Math.PI * 2
        const lk = typeof l === 'function' ? l(i) : l
        this.quad(at(xa, ra, a), at(xb, rb, a), at(xb, rb, b), at(xa, ra, b), lk, [
          nn(a),
          nn(a),
          nn(b),
          nn(b)
        ])
      }
    }
  }

  /** A registration plate facing +z or -z, tipped back by lean radians. */
  plate(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    face: 1 | -1,
    code: Code,
    part = 'body',
    lean = 0
  ) {
    const l: Look = { ...LOOK.white, code, part, rough: 0.35 }
    const c = Math.cos(lean) * h * 0.5
    const s = Math.sin(lean) * h * 0.5
    const o = face * 0.004
    const p = (i: number, j: number): V3 => [
      x + i * w * 0.5 * face,
      y + j * c,
      z + o - j * s * face
    ]
    this.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), l)
    const back: Look = { ...LOOK.dark, part }
    const q = (i: number, j: number): V3 => [
      x + i * (w * 0.5 + 0.008) * face,
      y + j * (c + 0.008),
      z - j * s * face
    ]
    this.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), back)
    this.quad(q(1, -1), q(-1, -1), q(-1, 1), q(1, 1), back)
  }

  /** A round lens or cap facing forwards (1) or backwards (-1), domed by bulge metres. */
  disc(
    x: number,
    y: number,
    z: number,
    r: number,
    face: 1 | -1,
    l: Look,
    bulge = 0.01,
    sides = 18
  ) {
    const rings = [1, 0.8, 0.45]
    const at = (k: number, i: number): { p: V3; n: V3 } => {
      const a = (i / sides) * Math.PI * 2
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const lean = Math.min(0.8, (bulge / r) * 2) * k
      return {
        p: [x + c * r * k, y + s * r * k, z + face * bulge * (1 - k * k)],
        n: norm([c * lean, s * lean, face])
      }
    }
    for (let i = 0; i < sides; i++) {
      for (let k = 0; k + 1 < rings.length; k++) {
        const [a, b, c, d] = [
          at(rings[k], i),
          at(rings[k], i + 1),
          at(rings[k + 1], i + 1),
          at(rings[k + 1], i)
        ]
        this.quad(a.p, b.p, c.p, d.p, l, [a.n, b.n, c.n, d.n])
      }
      const [a, b] = [at(rings[2], i), at(rings[2], i + 1)]
      this.tri(a.p, b.p, [x, y, z + face * bulge], l, [a.n, b.n, [0, 0, face]])
    }
  }

  /** The fleet's made-up maker's mark: a ring with a sun inside. */
  badge(x: number, y: number, z: number, r: number, face: 1 | -1) {
    this.disc(x, y, z, r, face, LOOK.chrome, 0.006)
    this.disc(
      x,
      y,
      z + face * 0.004,
      r * 0.78,
      face,
      tinted(LOOK.white, '#7d1b2b', { rough: 0.3 }),
      0.004
    )
    this.disc(x, y, z + face * 0.008, r * 0.4, face, LOOK.chrome, 0.004)
  }

  /** A flat picture. Corners run counter-clockwise from the bottom left. */
  decal(tex: string, a: V3, b: V3, c: V3, d: V3, more: Partial<Look> = {}) {
    this.quad(a, b, c, d, { ...LOOK.white, color: [1, 1, 1], tex, ...more })
  }
}

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]
export const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
/** A smooth curve through points. */
export function curve(p: V3[], steps: number): V3[] {
  const out: V3[] = []
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]]
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      out.push(
        [0, 1, 2].map(
          k =>
            0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
              (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)
        ) as V3
      )
    }
  }
  out.push(p[p.length - 1])
  return out
}
export { CODE }
