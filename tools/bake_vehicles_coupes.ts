/** Two-door cars drawn from a few curves: the Sirohi V8 and the Baaz Turbo. Both are our own designs. */
import { cabin } from './bake_vehicles_code'
import {
  type Build,
  cross,
  LOOK,
  type Look,
  norm,
  sub,
  tinted,
  type V3
} from './bake_vehicles_parts'

/** Corners of a curve as [z, value], from the tail to the nose. */
type Knots = [number, number][]

/** A curve through knots that never overshoots them. */
function through(k: Knots) {
  const n = k.length
  const d = k.slice(1).map((q, i) => (q[1] - k[i][1]) / (q[0] - k[i][0]))
  const m = k.map((_, i) => {
    const [a, b] = [d[Math.max(0, i - 1)], d[Math.min(n - 2, i)]]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  return (z: number) => {
    if (z <= k[0][0]) return k[0][1]
    if (z >= k[n - 1][0]) return k[n - 1][1]
    let i = 0
    while (z > k[i + 1][0]) i++
    const h = k[i + 1][0] - k[i][0]
    const t = (z - k[i][0]) / h
    const u = 1 - t
    return (
      u * u * (1 + 2 * t) * k[i][1] +
      t * u * u * h * m[i] +
      t * t * (3 - 2 * t) * k[i + 1][1] -
      t * t * u * h * m[i + 1]
    )
  }
}
const steps = (a: number, b: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

interface Shape {
  tail: number
  nose: number
  /** Half width, lower edge, and shoulder height along the car. */
  plan: Knots
  sill: Knots
  belt: Knots
  /** Half width by height, from the lower edge at 0 to the shoulder at 1. */
  flank: Knots
  /** How far the arches bulge, and how round the ends are seen from above. */
  flare: number
  round: number
  /** Height of the bonnet's middle above its edges, and a raised centre with its half width. */
  crown: number
  ridge: [height: number, half: number]
  /** Height of the roof line from the end of the rear glass to the foot of the windscreen. */
  roof: Knots
  roofHalf: number
  /** Where the rear glass, the rear side window, the door, and the windscreen begin and end. */
  glassTo: number
  window: number
  door: [number, number]
  screen: number
  /** Bonnet: rear edge, front edge, and half width, as in src/vehicles/bonnet.ts. */
  lid: [number, number, number]
  wheels: { front: number; rear: number; r: number; arch: number; track: number; wide: number }
  seat: number
  cloth: string
}

const DARK = tinted(LOOK.dark, '#0c0c0d', { rough: 0.8 })
/** Shut lines take the colour of the paint, so a thin one fades from afar instead of breaking into dots. */
const GAP: Look = { ...LOOK.paint, color: [0.2, 0.2, 0.2], rough: 0.7 }

/** Lays a smooth surface over a grid of two parameters, and leaves out cells without a look. */
function skin(
  b: Build,
  at: (u: number, v: number) => V3,
  us: number[],
  vs: number[],
  look: (u: number, v: number) => Look | null,
  /** A direction the surface roughly faces. */
  out: V3
) {
  const e = 0.002
  const normal = (u: number, v: number): V3 => {
    const n = norm(cross(sub(at(u + e, v), at(u - e, v)), sub(at(u, v + e), at(u, v - e))))
    const s = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? -1 : 1
    return [n[0] * s, n[1] * s, n[2] * s]
  }
  const grid = us.map(u => vs.map(v => ({ p: at(u, v), n: normal(u, v) })))
  for (let i = 0; i + 1 < us.length; i++)
    for (let j = 0; j + 1 < vs.length; j++) {
      const l = look((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2)
      if (!l) continue
      const [A, B, C, D] = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]
      b.quad(A.p, B.p, C.p, D.p, l, [A.n, B.n, C.n, D.n])
    }
}

/** Builds the shell, cabin, and wheel wells. Returns the end faces, so lamps and grilles can sit on them. */
function shell(b: Build, s: Shape) {
  const [plan, sill, belt, flank, roof] = [s.plan, s.sill, s.belt, s.flank, s.roof].map(through)
  const w = s.wheels
  const wide = (z: number, y: number) => {
    const t = Math.min(1, Math.max(0, (y - sill(z)) / (belt(z) - sill(z))))
    const near = Math.min(Math.abs(z - w.front), Math.abs(z - w.rear)) / (w.arch * 1.35)
    const high = (y - w.r - w.arch * 0.75) / 0.3
    return plan(z) * flank(t) + s.flare * Math.exp(-(near ** 4) - high * high)
  }
  const edge = (z: number) => wide(z, belt(z))
  // The ends curve outwards in the middle.
  const bulge = (z: number) =>
    s.round * (ease((z - s.nose + 0.7) / 0.7) - ease((s.tail + 0.7 - z) / 0.7))
  const lift = (x: number) => s.ridge[0] * (1 - ease((Math.abs(x) - s.ridge[1]) / 0.07))
  const top = (z: number, u: number): V3 => {
    const x = u * edge(z)
    const ridge = z > 0 ? lift(x) * ease((s.nose - 0.12 - z) / 0.5) : 0
    return [x, belt(z) + s.crown * (1 - u * u) + ridge, z + bulge(z) * (1 - u * u)]
  }

  const paint = LOOK.paint
  const seam = 0.007
  const [d0, d1] = s.door
  for (const side of [1, -1]) {
    const door = { part: side > 0 ? 'doorFL' : 'doorFR' }
    const face = (z: number, y: number): V3 => [side * wide(z, y), y, z]
    const lower = (z: number) => {
      const a = Math.min(Math.abs(z - w.front), Math.abs(z - w.rear))
      return a < w.arch - 1e-6 ? w.r + Math.sqrt(w.arch ** 2 - a ** 2) : sill(z)
    }
    const arch = (z: number) => steps(0, Math.PI, 20).map(a => z - Math.cos(a) * w.arch)
    const runs: [number[], boolean][] = [
      [steps(s.tail, w.rear - w.arch, 9), false],
      [arch(w.rear), true],
      [
        [
          ...steps(w.rear + w.arch, d0 - seam, 3),
          ...steps(d0 + seam, d1 - seam, 14),
          ...steps(d1 + seam, w.front - w.arch, 3)
        ],
        false
      ],
      [arch(w.front), true],
      [steps(w.front + w.arch, s.nose, 9), false]
    ]
    for (const [zs, round] of runs) {
      const low = (z: number) => (round ? Math.max(w.r, lower(z)) : sill(z))
      const y = (z: number, t: number) => (t < 0 ? low(z) : mix(low(z), belt(z), t))
      skin(
        b,
        (z, t) => face(z, y(z, t)),
        zs,
        [0, 0.09, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.9, 1],
        (z, t) => {
          if (Math.abs(z - d0) < seam || Math.abs(z - d1) < seam) return t > 0.09 ? GAP : paint
          if (t < 0.09 && !round && z > w.rear && z < w.front) return LOOK.plastic
          return z > d0 && z < d1 && t > 0.09 ? { ...paint, ...door } : paint
        },
        [side, 0.1, 0]
      )
    }
    // The inner side of the door, seen when it stands open.
    skin(
      b,
      (z, t) => {
        const q = mix(sill(z) + 0.09, belt(z), t)
        return [side * (wide(z, q) - 0.06), q, z]
      },
      steps(d0 + 0.03, d1 - 0.03, 5),
      [0, 0.5, 1],
      () => ({ ...LOOK.vinyl, ...door }),
      [-side, 0, 0]
    )
    b.box(
      side * (edge((d0 + d1) / 2) - 0.02),
      belt(d0) - 0.13,
      d0 + 0.08,
      side * (wide(d0 + 0.1, belt(d0) - 0.12) + 0.018),
      belt(d0) - 0.105,
      d0 + 0.24,
      { ...LOOK.chrome, ...door },
      0.01
    )
    // Wheel wells and the rolled lip of each arch.
    for (const z of [w.front, w.rear]) {
      const inner = w.track - w.wide * 0.75
      const rim = (a: number) => wide(z - Math.cos(a) * w.arch, w.r + Math.sin(a) * w.arch)
      const well = (a: number, k: number): V3 => [
        side * mix(rim(a), inner, k),
        w.r + Math.sin(a) * w.arch,
        z - Math.cos(a) * w.arch
      ]
      skin(b, well, steps(0, Math.PI, 16), [0, 0.06], () => paint, [0, -1, 0])
      skin(b, well, steps(0, Math.PI, 16), [0.06, 1], () => DARK, [0, -1, 0])
      for (let i = 0; i < 12; i++) {
        const [p, q] = [well((i / 12) * Math.PI, 1), well(((i + 1) / 12) * Math.PI, 1)]
        const n: V3 = [side, 0, 0]
        b.tri(p, q, [side * inner, w.r, z], DARK, [n, n, n])
      }
      b.box(side * inner, sill(z), z - w.arch, side * (inner - 0.03), w.r, z + w.arch, DARK)
    }
  }

  // Bonnet and boot, with dark shut lines round the bonnet.
  const us = [-1, -0.94, -0.85, -0.74, -0.6, -0.48, -0.4, -0.32, -0.24, -0.16, -0.08, 0]
  const across = [
    ...us,
    ...us
      .slice(0, -1)
      .reverse()
      .map(u => -u)
  ]
  const [l0, l1, lh] = s.lid
  skin(
    b,
    top,
    [...steps(s.screen, l1, 12), l1 + 0.011, ...steps(l1 + 0.02, s.nose, 9)],
    across,
    (z, u) => (z > l1 && z < l1 + 0.011 && Math.abs(u) * edge(z) < lh ? GAP : paint),
    [0, 1, 0]
  )
  for (const q of [1, -1])
    skin(
      b,
      (z, x) => {
        const p = top(z, (q * x) / edge(z))
        return [p[0], p[1] + 0.004, p[2]]
      },
      steps(l0, l1, 12),
      [lh, lh + 0.011],
      () => GAP,
      [0, 1, 0]
    )
  skin(b, top, steps(s.tail, s.glassTo, 12), across, () => paint, [0, 1, 0])

  // Roof, screens, and side windows in one piece, so nothing can gape.
  const foot = (z: number) => edge(z) * 0.93
  const high = Math.max(...s.roof.map(k => k[1]))
  const rail = (z: number) =>
    mix(foot(z), s.roofHalf, Math.max(0, (roof(z) - belt(z)) / (high - belt(z))) ** 0.9)
  const screenTop = s.roof[s.roof.length - 2][0]
  const glassTop = s.roof[1][0]
  skin(
    b,
    (z, u) => [u * rail(z), roof(z) + 0.035 * (1 - u * u), z + bulgeOf(z, s) * (1 - u * u)],
    [
      ...steps(s.glassTo, glassTop, 8),
      ...steps(glassTop, screenTop, 8).slice(1),
      ...steps(screenTop, s.screen, 8).slice(1)
    ],
    [-1, -0.93, -0.8, -0.6, -0.3, 0, 0.3, 0.6, 0.8, 0.93, 1],
    (z, u) =>
      (z > screenTop + 0.02 || z < glassTop - 0.02) && Math.abs(u) < 0.93 ? LOOK.glass : paint,
    [0, 1, 0]
  )
  for (const side of [1, -1]) {
    const part = side > 0 ? 'doorFL' : 'doorFR'
    const zs = [
      ...steps(s.glassTo, s.window, 6),
      ...steps(s.window, d0 - 0.03, 4).slice(1),
      d0 + 0.03,
      ...steps(d0 + 0.03, d1, 10).slice(1),
      ...steps(d1, s.screen, 3).slice(1)
    ]
    skin(
      b,
      (z, t) => [side * mix(foot(z), rail(z), t), mix(belt(z) - 0.004, roof(z), t), z],
      zs,
      [0, 0.07, 0.3, 0.6, 0.88, 1],
      (z, t) => {
        if (t > 0.88 || z < s.window) return paint
        if (Math.abs(z - d0) < 0.03) return LOOK.plastic
        const more = z > d0 && z < d1 ? { part } : {}
        return t < 0.07 ? { ...LOOK.plastic, ...more } : { ...LOOK.glass, ...more }
      },
      [side, 0.2, 0]
    )
    // The ledge between the windows and the shoulder.
    skin(
      b,
      (z, k) => [side * mix(foot(z) - 0.01, edge(z), k), belt(z) + 0.025 * (1 - k), z],
      steps(s.glassTo, s.screen, 12),
      [0, 1],
      z => (z > d0 && z < d1 ? { ...paint, part } : paint),
      [0, 1, 0]
    )
    // A strip behind the shoulder line, so its two sides can never show a crack.
    skin(
      b,
      (z, k) => [side * (edge(z) - 0.002 - k * 0.01), belt(z) - 0.001 - k * 0.03, z],
      steps(s.tail + 0.01, s.nose - 0.01, 70),
      [0, 1],
      z => (z > d0 - 0.02 && z < d1 + 0.02 ? null : paint),
      [side, 0.3, 0]
    )
    skin(
      b,
      (z, k) => [side * (edge(z) - 0.002 - k * 0.01), belt(z) - 0.001 - k * 0.03, z],
      steps(d0 + seam, d1 - seam, 24),
      [0, 1],
      () => ({ ...paint, part }),
      [side, 0.3, 0]
    )
    // Door mirror.
    const [mz, my] = [d1 - 0.16, belt(d1 - 0.16) + 0.1]
    const mx = side * (edge(mz) + 0.1)
    b.box(
      mx - 0.1,
      my - 0.055,
      mz - 0.05,
      mx + 0.1,
      my + 0.055,
      mz + 0.05,
      { ...paint, part },
      0.04
    )
    b.box(
      mx - 0.082,
      my - 0.04,
      mz - 0.056,
      mx + 0.082,
      my + 0.04,
      mz - 0.049,
      { ...LOOK.chrome, part },
      0.004
    )
    b.box(
      side * (foot(mz) - 0.02),
      my - 0.075,
      mz - 0.02,
      mx,
      my - 0.045,
      mz + 0.02,
      { ...LOOK.plastic, part },
      0.01
    )
  }

  /** A point on the front (1) or back (-1) face, off metres in front of it. */
  const end = (dir: 1 | -1, x: number, y: number, off = 0): V3 => {
    const z = dir > 0 ? s.nose : s.tail
    const u = x / wide(z, y)
    const t = (y - sill(z)) / (belt(z) - sill(z))
    const push = 0.05 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * (1 - u ** 4)
    return [x, y, z + dir * (s.round * (1 - u * u) + push + off)]
  }
  for (const dir of [1, -1] as const) {
    const z = dir > 0 ? s.nose : s.tail
    skin(
      b,
      (u, t) => {
        const y = mix(sill(z), belt(z), t)
        const p = end(dir, u * wide(z, y), y)
        p[1] += s.crown * (1 - u * u) * t
        return p
      },
      steps(-1, 1, 24),
      steps(0, 1, 10),
      (_, t) => (t < 0.12 ? LOOK.plastic : paint),
      [0, 0, dir]
    )
  }

  // Floor and running gear.
  const half = w.track - w.wide * 0.78
  b.box(-half, sill(0) - 0.01, s.tail + 0.12, half, sill(0) + 0.07, s.nose - 0.12, DARK, 0.02)
  b.box(
    -edge(0) + 0.1,
    sill(0) - 0.005,
    w.rear + w.arch,
    edge(0) - 0.1,
    sill(0) + 0.05,
    w.front - w.arch,
    DARK
  )
  cabin(b, {
    half: foot(0) - 0.1,
    floor: sill(0) + 0.08,
    seat: s.seat,
    front: (d0 + d1) / 2 - 0.22,
    rear: d0 - 0.36,
    dash: s.screen - 0.42,
    dashTop: belt(s.screen) - 0.02,
    cloth: s.cloth
  })
  return { end, top, edge, belt }
}

const bulgeOf = (z: number, s: Shape) =>
  0.1 * ease((z - s.screen + 0.9) / 0.9) - 0.06 * ease((s.glassTo + 0.9 - z) / 0.9)

/** A dark, bright, or lit panel that follows an end face. Corners run from bottom left to top right. */
function panel(
  b: Build,
  at: ReturnType<typeof shell>['end'],
  dir: 1 | -1,
  [x0, y0, x1, y1]: [number, number, number, number],
  l: Look,
  off = 0.006
) {
  const [lo, hi] = [Math.min(x0, x1), Math.max(x0, x1)]
  const us = steps(lo, hi, Math.max(2, Math.round((hi - lo) / 0.08)))
  skin(
    b,
    (x, y) => at(dir, x, y, off),
    us,
    steps(y0, y1, 2),
    () => l,
    [0, 0, dir]
  )
  // The rim closes the gap behind it.
  const ring: V3[] = [
    ...us.map(x => at(dir, x, y0, off)),
    ...us.map(x => at(dir, x, y1, off)).reverse()
  ]
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]
    const back = (v: V3): V3 => [v[0], v[1], v[2] - dir * (off + 0.02)]
    b.quad(p, q, back(q), back(p), l)
  })
}

interface Rim {
  spokes: number
  /** Half the angle a spoke covers at the hub and at the rim, in radians. */
  hub: number
  tip: number
  tyre: number
  color: string
  lip: string
}

/** Four wheels with real spokes over a brake disc. */
function wheels(b: Build, { wheels: w }: Shape, o: Rim) {
  for (const [end, z] of [
    ['F', w.front],
    ['R', w.rear]
  ] as const)
    for (const s of [1, -1]) {
      const part = `wheel${end}${s > 0 ? 'L' : 'R'}`
      const h = w.wide / 2
      const at = s * w.track
      const metal = tinted(LOOK.steel, o.color, { part, metal: 0.75, rough: 0.32 })
      const lip = tinted(LOOK.chrome, o.lip, { part, rough: 0.2 })
      const dark = { ...DARK, part }
      const inner = w.r - o.tyre
      // A mirrored profile runs backwards, which would turn its surface inside out.
      const turn = (p: [number, number][], l: Look, sides: number) =>
        b.lathe(at, w.r, z, s > 0 ? p : p.reverse(), l, sides)
      b.lathe(
        at,
        w.r,
        z,
        [
          [-h * 0.86, inner],
          [-h, inner + o.tyre * 0.45],
          [-h * 0.9, w.r - 0.018],
          [-h * 0.72, w.r],
          [h * 0.72, w.r],
          [h * 0.9, w.r - 0.018],
          [h, inner + o.tyre * 0.45],
          [h * 0.86, inner]
        ],
        { ...LOOK.rubber, part },
        32
      )
      turn(
        [
          [s * h * 0.86, inner + 0.004],
          [s * h * 0.92, inner - 0.008],
          [s * h * 0.8, inner - 0.024],
          [s * -h * 0.1, inner - 0.04]
        ],
        lip,
        32
      )
      turn(
        [
          [s * -h * 0.1, inner - 0.04],
          [s * -h * 0.14, 0.001]
        ],
        dark,
        24
      )
      turn(
        [
          [s * -h * 0.02, inner * 0.72],
          [s * 0, inner * 0.7],
          [s * 0, inner * 0.3]
        ],
        tinted(LOOK.steel, '#77797b', { part }),
        24
      )
      turn(
        [
          [s * h * 0.4, inner * 0.24],
          [s * h * 0.72, inner * 0.2],
          [s * h * 0.76, 0.001]
        ],
        metal,
        16
      )
      for (let i = 0; i < o.spokes; i++) {
        const a = (i / o.spokes) * Math.PI * 2
        const p = (r: number, q: number, x: number): V3 => [
          at + s * x,
          w.r + Math.sin(a + q) * r,
          z + Math.cos(a + q) * r
        ]
        const [r0, r1, x0, x1] = [inner * 0.17, inner - 0.022, h * 0.68, h * 0.74]
        const [A, B, C, D] = [
          p(r0, -o.hub, x0),
          p(r1, -o.tip, x1),
          p(r1, o.tip, x1),
          p(r0, o.hub, x0)
        ]
        const deep = (v: V3): V3 => [v[0] - s * 0.035, v[1], v[2]]
        const n: V3 = [s, 0, 0]
        b.quad(A, B, C, D, metal, [n, n, n, n])
        b.quad(A, B, deep(B), deep(A), metal)
        b.quad(D, C, deep(C), deep(D), metal)
      }
    }
}

const MUSCLE: Shape = {
  tail: -2.42,
  nose: 2.3,
  plan: [
    [-2.42, 0.8],
    [-2.3, 0.88],
    [-1.9, 0.945],
    [-1.3, 0.965],
    [-0.4, 0.925],
    [0.6, 0.92],
    [1.4, 0.945],
    [1.95, 0.92],
    [2.2, 0.86],
    [2.3, 0.79]
  ],
  sill: [
    [-2.42, 0.36],
    [-1.8, 0.25],
    [1.7, 0.22],
    [2.3, 0.26]
  ],
  belt: [
    [-2.42, 0.93],
    [-2.3, 0.955],
    [-1.35, 0.95],
    [-0.5, 0.9],
    [0.8, 0.9],
    [1.9, 0.86],
    [2.2, 0.82],
    [2.3, 0.77]
  ],
  flank: [
    [0, 0.93],
    [0.3, 0.97],
    [0.62, 1],
    [0.85, 0.985],
    [1, 0.93]
  ],
  flare: 0.03,
  round: 0.09,
  crown: 0.035,
  ridge: [0.045, 0.3],
  roof: [
    [-2.05, 0.96],
    [-1.05, 1.27],
    [-0.55, 1.33],
    [0.02, 1.32],
    [0.3, 1.25],
    [0.86, 0.915]
  ],
  roofHalf: 0.6,
  glassTo: -2.05,
  window: -0.95,
  door: [-0.62, 0.7],
  screen: 0.86,
  lid: [0.98, 1.98, 0.66],
  wheels: { front: 1.45, rear: -1.38, r: 0.345, arch: 0.405, track: 0.79, wide: 0.26 },
  seat: 0.44,
  cloth: '#3b2219'
}

/** A big two-door with a long bonnet, a sloping back, twin nostrils, and four round lamps. */
export function buildMuscle(b: Build) {
  const { end, top } = shell(b, MUSCLE)
  wheels(b, MUSCLE, {
    spokes: 5,
    hub: 0.62,
    tip: 0.2,
    tyre: 0.13,
    color: '#8b8d90',
    lip: '#e4e6e7'
  })
  const steel = LOOK.chrome
  // Twin nostrils, each with two lamps, and a painted beak between them.
  for (const s of [1, -1]) {
    panel(b, end, 1, [s * 0.1, 0.52, s * 0.72, 0.72], DARK)
    panel(b, end, 1, [s * 0.1, 0.505, s * 0.72, 0.522], steel, 0.016)
    panel(b, end, 1, [s * 0.1, 0.718, s * 0.72, 0.733], steel, 0.016)
    for (let i = 0; i < 4; i++) {
      const y = 0.55 + i * 0.045
      panel(b, end, 1, [s * 0.11, y, s * 0.36, y + 0.008], tinted(LOOK.steel, '#5c5e60'), 0.012)
    }
    for (const x of [0.45, 0.62]) {
      const p = end(1, s * x, 0.62, 0.016)
      b.disc(p[0], p[1], p[2] - 0.004, 0.082, 1, steel, 0.004)
      b.disc(p[0], p[1], p[2] + 0.002, 0.07, 1, LOOK.lens, 0.022)
    }
    panel(b, end, 1, [s * 0.5, 0.43, s * 0.66, 0.465], {
      ...LOOK.lens,
      color: [0.75, 0.25, 0.02],
      code: s > 0 ? 'left' : 'right'
    })
    // Three upright bars at each side of the tail.
    for (let i = 0; i < 3; i++) {
      const x = 0.4 + i * 0.13
      panel(b, end, -1, [s * x, 0.68, s * (x + 0.1), 0.86], steel, 0.008)
      panel(b, end, -1, [s * (x + 0.012), 0.692, s * (x + 0.088), 0.848], LOOK.tail, 0.02)
    }
    const pipe = end(-1, s * 0.52, 0.4)
    for (const x of [0, 0.09])
      b.tube(
        [
          [pipe[0] + s * x, 0.3, pipe[2] + 0.3],
          [pipe[0] + s * x, 0.3, pipe[2] - 0.05]
        ],
        0.036,
        steel,
        12,
        true
      )
    // Two long intakes on the raised part of the bonnet.
    const [z0, z1] = [1.12, 1.62]
    const y = Math.max(top(z0, 0.2)[1], top(z1, 0.2)[1])
    b.box(s * 0.1, y - 0.05, z0, s * 0.24, y + 0.028, z1, LOOK.paint, 0.02)
    b.box(s * 0.115, y - 0.02, z1 - 0.01, s * 0.225, y + 0.018, z1 + 0.004, DARK)
  }
  // Bumper blades and a short lip along the tail.
  panel(b, end, 1, [-0.76, 0.375, 0.76, 0.43], steel, 0.045)
  panel(b, end, -1, [-0.76, 0.5, 0.76, 0.565], steel, 0.045)
  panel(b, end, -1, [-0.36, 0.7, 0.36, 0.84], DARK, 0.006)
  const lip = steps(-0.9, 0.9, 14).map(u => {
    const p = top(MUSCLE.tail + 0.07, u)
    return [p[0], p[1] + 0.025, p[2]] as V3
  })
  b.tube(lip, 0.032, LOOK.paint, 8, true)
  const badge = end(1, 0, 0.62, 0.012)
  b.badge(badge[0], badge[1], badge[2], 0.045, 1)
  const front = end(1, 0, 0.33, 0.03)
  b.plate(0, 0.32, front[2], 0.5, 0.11, 1, 'plate')
  const back = end(-1, 0, 0.77, 0.012)
  b.plate(0, 0.77, back[2], 0.5, 0.11, -1, 'plate')
}

const TUNER: Shape = {
  tail: -2.0,
  nose: 2.12,
  plan: [
    [-2, 0.79],
    [-1.88, 0.87],
    [-1.35, 0.915],
    [-0.5, 0.875],
    [0.5, 0.87],
    [1.3, 0.9],
    [1.75, 0.87],
    [2, 0.78],
    [2.12, 0.66]
  ],
  sill: [
    [-2, 0.3],
    [-1.6, 0.19],
    [1.6, 0.16],
    [2.12, 0.17]
  ],
  belt: [
    [-2, 0.96],
    [-1.85, 0.99],
    [-1.3, 0.97],
    [-0.4, 0.89],
    [0.8, 0.83],
    [1.6, 0.72],
    [2.02, 0.62],
    [2.12, 0.57]
  ],
  flank: [
    [0, 0.95],
    [0.22, 0.965],
    [0.5, 0.96],
    [0.72, 1],
    [1, 0.92]
  ],
  flare: 0.055,
  round: 0.16,
  crown: 0.05,
  ridge: [0, 0.3],
  roof: [
    [-1.8, 1.0],
    [-0.85, 1.25],
    [-0.45, 1.29],
    [0.0, 1.275],
    [0.24, 1.21],
    [0.98, 0.845]
  ],
  roofHalf: 0.56,
  glassTo: -1.8,
  window: -0.98,
  door: [-0.55, 0.72],
  screen: 0.98,
  lid: [1.08, 1.84, 0.6],
  wheels: { front: 1.3, rear: -1.26, r: 0.325, arch: 0.37, track: 0.785, wide: 0.25 },
  seat: 0.36,
  cloth: '#22262b'
}

/** A short, wide street racer with a wedge nose, slit lamps, one light across the tail, and a split wing. */
export function buildTuner(b: Build) {
  const { end, top, edge, belt } = shell(b, TUNER)
  wheels(b, TUNER, {
    spokes: 9,
    hub: 0.2,
    tip: 0.075,
    tyre: 0.085,
    color: '#d8b25a',
    lip: '#c9a24c'
  })
  const carbon = tinted(LOOK.plastic, '#121315', { rough: 0.35 })
  // A wide mouth with the intercooler behind it, and slit lamps above.
  panel(b, end, 1, [-0.42, 0.22, 0.42, 0.38], DARK)
  for (let i = 0; i < 5; i++)
    panel(
      b,
      end,
      1,
      [-0.36, 0.236 + i * 0.027, 0.36, 0.247 + i * 0.027],
      tinted(LOOK.steel, '#8d9194'),
      0.01
    )
  for (const s of [1, -1]) {
    panel(b, end, 1, [s * 0.24, 0.445, s * 0.62, 0.53], DARK)
    panel(b, end, 1, [s * 0.27, 0.492, s * 0.61, 0.512], LOOK.lens, 0.014)
    panel(b, end, 1, [s * 0.44, 0.456, s * 0.6, 0.48], LOOK.lens, 0.012)
    panel(b, end, 1, [s * 0.47, 0.24, s * 0.6, 0.4], DARK)
    panel(
      b,
      end,
      1,
      [s * 0.49, 0.37, s * 0.585, 0.388],
      { ...LOOK.lens, color: [0.75, 0.25, 0.02], code: s > 0 ? 'left' : 'right' },
      0.012
    )
    // Skirts, bonnet vents, and a blade on each rear haunch.
    b.box(s * 0.78, 0.12, -0.84, s * 0.9, 0.175, 0.88, carbon, 0.015)
    for (let i = 0; i < 3; i++) {
      const p = top(1.3 + i * 0.09, (s * 0.3) / edge(1.3))
      b.box(
        s * 0.22,
        p[1] - 0.01,
        p[2] - 0.028,
        s * 0.42,
        p[1] + 0.012,
        p[2] + 0.018,
        carbon,
        0.006
      )
    }
    const z = -1.82
    const y = belt(z)
    b.box(s * 0.6, y - 0.02, z - 0.05, s * 0.625, y + 0.17, z + 0.12, carbon, 0.008)
    b.box(s * 0.16, y + 0.15, z - 0.12, s * 0.84, y + 0.18, z + 0.13, LOOK.paint, 0.014)
    b.box(s * 0.83, y + 0.08, z - 0.13, s * 0.85, y + 0.22, z + 0.14, carbon, 0.008)
  }
  panel(b, end, 1, [-0.6, 0.165, 0.6, 0.195], carbon, 0.06)
  // One light across the whole tail.
  panel(b, end, -1, [-0.72, 0.74, 0.72, 0.87], DARK)
  panel(b, end, -1, [-0.7, 0.8, 0.7, 0.835], LOOK.tail, 0.016)
  // Diffuser with a single wide pipe.
  panel(b, end, -1, [-0.62, 0.3, 0.62, 0.45], carbon)
  for (const x of [-0.45, -0.22, 0.02, 0.24])
    b.box(x - 0.008, 0.2, TUNER.tail - 0.2, x + 0.008, 0.38, TUNER.tail + 0.2, carbon)
  const pipe = end(-1, -0.34, 0.36)
  b.tube(
    [
      [-0.34, 0.33, pipe[2] + 0.3],
      [-0.34, 0.34, pipe[2] - 0.07]
    ],
    0.062,
    LOOK.steel,
    16
  )
  b.disc(-0.34, 0.34, pipe[2] - 0.03, 0.056, -1, DARK, 0.002)
  const badge = end(1, 0, 0.47, 0.01)
  b.badge(badge[0], badge[1], badge[2], 0.035, 1)
  const front = end(1, 0, 0.42, 0.012)
  b.plate(0, 0.41, front[2] + 0.004, 0.44, 0.09, 1, 'plate')
  const back = end(-1, 0, 0.6, 0.012)
  b.plate(0, 0.62, back[2], 0.5, 0.11, -1, 'plate')
}
