/** Vehicles and fittings that no free model covers well, built from code. */
import { add, type Build, curve, LOOK, type Look, tinted, type V3 } from './bake_vehicles_parts'

const TAU = Math.PI * 2

/** Flashing red and blue bar, with a speaker in the middle. */
export function lightBar(b: Build, x: number, y: number, z: number, w: number) {
  const h = w / 2
  b.box(x - h, y, z - 0.14, x + h, y + 0.035, z + 0.14, LOOK.dark, 0.012)
  b.box(
    x + 0.13,
    y + 0.03,
    z - 0.13,
    x + h - 0.01,
    y + 0.15,
    z + 0.13,
    { ...LOOK.tail, color: [0.45, 0.01, 0.01], code: 'red' },
    0.045
  )
  b.box(
    x - h + 0.01,
    y + 0.03,
    z - 0.13,
    x - 0.13,
    y + 0.15,
    z + 0.13,
    { ...LOOK.tail, color: [0.01, 0.04, 0.5], code: 'blue' },
    0.045
  )
  b.box(x - 0.125, y + 0.03, z - 0.11, x + 0.125, y + 0.13, z + 0.11, LOOK.steel, 0.02)
  for (const s of [1, -1])
    b.box(
      x + s * (h - 0.16) - 0.02,
      y - 0.06,
      z - 0.02,
      x + s * (h - 0.16) + 0.02,
      y + 0.01,
      z + 0.02,
      LOOK.dark
    )
}

/** Luggage rail on a bus roof, a ladder up the back, and a few tied bundles. */
/** A steel luggage rack. Buses carry bundles on theirs, and a car's is a part of its own that only some cars wear. */
export function roofRack(b: Build, w: number, y: number, z0: number, z1: number, load = true) {
  const s = tinted(LOOK.steel, '#8f9295', load ? {} : { part: 'rack' })
  const top = y + (load ? 0.24 : 0.15)
  for (const x of [-w, w]) {
    b.tube(
      [
        [x, top, z0],
        [x, top, z1]
      ],
      0.016,
      s,
      6
    )
    b.tube(
      [
        [x, y + (load ? 0.12 : 0.08), z0],
        [x, y + (load ? 0.12 : 0.08), z1]
      ],
      0.011,
      s,
      6
    )
  }
  for (const z of [z0, z1])
    b.tube(
      [
        [-w, top, z],
        [w, top, z]
      ],
      0.016,
      s,
      6
    )
  const n = Math.round((z1 - z0) / 0.75)
  for (let i = 0; i <= n; i++) {
    const z = z0 + ((z1 - z0) * i) / n
    for (const x of [-w, w])
      b.tube(
        [
          [x, y - 0.06, z],
          [x, top, z]
        ],
        0.012,
        s,
        6
      )
    b.tube(
      [
        [-w, y + 0.04, z],
        [w, y + 0.04, z]
      ],
      0.012,
      s,
      6
    )
  }
  if (!load) return
  const cloth = ['#7c4a2a', '#3f5a34', '#8b6a3c', '#4a5568']
  for (let i = 0; i < 4; i++) {
    const z = z0 + 0.7 + i * 0.95
    const x = (i % 2 ? -0.32 : 0.28) * w
    b.box(
      x - 0.38,
      y + 0.05,
      z - 0.34,
      x + 0.38,
      y + 0.36 + (i % 3) * 0.05,
      z + 0.34,
      tinted(LOOK.canvas, cloth[i]),
      0.13
    )
  }
}

/** Jute sacks stacked in a load bed. */
export function buildSacks(b: Build, w: number, y: number, z0: number, z1: number) {
  const jute = ['#a08556', '#93794b', '#ab9162']
  let i = 0
  for (let k = 0; k < 2; k++)
    for (let z = z0 + 0.3 + k * 0.25; z < z1 - 0.2 - k * 0.3; z += 0.52)
      for (const x of [-w / 2, w / 2]) {
        const t = ((i * 37) % 11) / 11 - 0.5
        b.box(
          x - w * 0.46 + t * 0.05,
          y + k * 0.2,
          z - 0.25,
          x + w * 0.46 + t * 0.05,
          y + 0.23 + k * 0.2 + t * 0.03,
          z + 0.25,
          tinted(LOOK.canvas, jute[i++ % 3], { rough: 0.92 }),
          0.1
        )
      }
}

/** Farm trolley with painted sides, on its own pair of wheels. */
export function buildTrolley(b: Build) {
  const T = { part: 'trolley' }
  const red = tinted(LOOK.white, '#a5281b', { ...T, rough: 0.5 })
  const blue = tinted(LOOK.white, '#1d4f86', { ...T, rough: 0.5 })
  const yellow = tinted(LOOK.white, '#dcae32', { ...T, rough: 0.5 })
  const steel = tinted(LOOK.steel, '#4b4a48', { ...T, metal: 0.4, rough: 0.6 })
  const [x, y0, y1, zf, zb] = [0.96, 0.86, 1.46, -2.45, -5.55]
  b.box(-x, y0 - 0.05, zb, x, y0, zf, steel)
  for (const s of [1, -1]) {
    b.box(s > 0 ? x - 0.04 : -x, y0, zb, s > 0 ? x : -x + 0.04, y1, zf, red)
    b.box(
      s * (x + 0.02) - 0.022,
      y1 - 0.05,
      zb,
      s * (x + 0.02) + 0.022,
      y1 + 0.01,
      zf,
      yellow,
      0.01
    )
    b.box(
      s * (x + 0.02) - 0.022,
      y0 + 0.02,
      zb,
      s * (x + 0.02) + 0.022,
      y0 + 0.08,
      zf,
      yellow,
      0.01
    )
    for (let i = 0; i <= 5; i++) {
      const z = zb + 0.04 + ((zf - zb - 0.08) * i) / 5
      b.box(s * (x + 0.025) - 0.02, y0, z - 0.03, s * (x + 0.025) + 0.02, y1, z + 0.03, blue, 0.008)
    }
    // Painted diamonds between the ribs.
    for (let i = 0; i < 5; i++) {
      const z = zb + 0.04 + ((zf - zb - 0.08) * (i + 0.5)) / 5
      const px = s * (x + 0.004)
      const q: V3[] = [
        [px, y0 + 0.14, z],
        [px, (y0 + y1) / 2, z + 0.2 * s * -1],
        [px, y1 - 0.12, z],
        [px, (y0 + y1) / 2, z + 0.2 * s]
      ]
      b.quad(
        q[0],
        q[1],
        q[2],
        q[3],
        i % 2 ? yellow : tinted(LOOK.white, '#2f7a4c', { ...T, rough: 0.5 })
      )
    }
    b.box(s * 0.42 - 0.05, y0 - 0.2, zb + 0.1, s * 0.42 + 0.05, y0 - 0.05, zf, steel)
    b.box(s * 0.72 - 0.05, 0.93, zb - 0.03, s * 0.72 + 0.05, 1.03, zb, { ...LOOK.tail, ...T }, 0.01)
    const part = s > 0 ? 'wheelTL' : 'wheelTR'
    const rubber: Look = { ...LOOK.rubber, part }
    const rim: Look = tinted(LOOK.steel, '#b98a2c', { part, metal: 0.2, rough: 0.55 })
    const r = 0.44
    b.lathe(
      s * 0.8,
      r,
      -4.35,
      [
        [-0.1, 0.24],
        [-0.105, 0.38],
        [-0.08, 0.425],
        [-0.04, r],
        [0.04, r],
        [0.08, 0.425],
        [0.105, 0.38],
        [0.1, 0.24]
      ],
      rubber,
      26
    )
    b.lathe(
      s * 0.8,
      r,
      -4.35,
      [
        [0.09 * s, 0.25],
        [0.06 * s, 0.22],
        [0.02 * s, 0.17],
        [0.05 * s, 0.08],
        [0.1 * s, 0.05],
        [0.1 * s, 0.001]
      ],
      rim,
      20
    )
    b.lathe(
      s * 0.8,
      r,
      -4.35,
      [
        [-0.09 * s, 0.25],
        [-0.05 * s, 0.2],
        [-0.05 * s, 0.001]
      ],
      rim,
      16
    )
    b.box(s * 0.8 - 0.14, 0.9 - 0.06, -4.9, s * 0.8 + 0.14, 0.9 - 0.04, -3.8, steel)
  }
  b.box(-x, y0, zf - 0.04, x, y1 + 0.12, zf, blue)
  b.box(-x, y0, zb, x, y1, zb + 0.04, blue)
  b.decal(
    'd:tailboard',
    [x - 0.04, y0 + 0.02, zb - 0.004],
    [-x + 0.04, y0 + 0.02, zb - 0.004],
    [-x + 0.04, y1 - 0.02, zb - 0.004],
    [x - 0.04, y1 - 0.02, zb - 0.004],
    T
  )
  b.tube(
    [
      [-0.8, 0.44, -4.35],
      [0.8, 0.44, -4.35]
    ],
    0.045,
    steel,
    8
  )
  for (const s of [1, -1]) b.box(s * 0.42 - 0.04, 0.42, -4.42, s * 0.42 + 0.04, 0.72, -4.28, steel)
  for (const s of [1, -1])
    b.tube(
      [
        [s * 0.42, y0 - 0.14, zf + 0.02],
        [0, 0.55, -1.78]
      ],
      0.035,
      steel,
      8,
      true
    )
  // Fodder heaped in the back.
  const [n, m] = [18, 12]
  const heap = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j): V3 => {
      const [u, v] = [i / n, j / m]
      const lump = 0.05 * Math.sin(i * 1.9 + j * 1.3) + 0.035 * Math.sin(i * 3.7 - j * 2.9)
      const h = Math.sin(u * Math.PI) ** 0.45 * Math.sin(v * Math.PI) ** 0.55 * (0.46 + lump * 1.6)
      return [-x + 0.04 + v * (x * 2 - 0.08), y0 + 0.22 + h, zb + 0.05 + u * (zf - zb - 0.1)]
    })
  )
  b.sheet(heap, (i, j) =>
    tinted(LOOK.canvas, ['#7d7f3a', '#868442', '#74783a'][(i * 7 + j * 3) % 3], {
      ...T,
      rough: 0.95
    })
  )
}

/** The covered wooden launch that carries visitors around Lake Pichola. */
export function buildTourBoat(b: Build) {
  const L = 4.5
  const wood: Look = { ...LOOK.wood, color: [1, 1, 1], tex: 'd:wood', rough: 0.78 }
  const white = tinted(LOOK.white, '#e8e4d8', { rough: 0.38 })
  const blue = tinted(LOOK.white, '#1b6d8c', { rough: 0.38 })
  const red = tinted(LOOK.white, '#8d2a1f', { rough: 0.5 })
  // Hull stations from stern to bow: position, half width at the rail, and keel height.
  const at = (u: number) => {
    const bow = Math.max(0, (u - 0.62) / 0.38)
    const w = 1.12 * Math.sqrt(Math.max(0, 1 - bow ** 2.3)) * (0.86 + 0.14 * Math.min(1, u / 0.3))
    return {
      z: -L + u * L * 2,
      w: Math.max(w, 0.015),
      keel: -0.42 + bow ** 3 * 0.72,
      rail: 0.5 + bow ** 2 * 0.34 + (1 - u) ** 3 * 0.06
    }
  }
  const N = 26
  const shape: [number, number][] = [
    [0, 0],
    [0.42, 0.06],
    [0.74, 0.2],
    [0.9, 0.46],
    [0.965, 0.7],
    [1, 1]
  ]
  const ring = (u: number, inner = 0): V3[] => {
    const s = at(u)
    const half = shape.map(
      ([x, y]) =>
        [
          Math.max(0, x * s.w - inner),
          s.keel + inner * 0.8 + y * (s.rail - s.keel - inner * 0.8),
          s.z
        ] as V3
    )
    return [
      ...half
        .slice(1)
        .reverse()
        .map(p => [-p[0], p[1], p[2]] as V3),
      ...half
    ]
  }
  const outer = Array.from({ length: N + 1 }, (_, i) => ring(i / N))
  const m = outer[0].length - 1
  b.sheet(
    outer.map(r => [...r].reverse()),
    (_, j) => {
      const k = Math.min(j, m - 1 - j)
      return k === 0 ? blue : k === 1 ? white : k === 2 ? white : red
    }
  )
  b.sheet(
    Array.from({ length: N }, (_, i) => ring(i / N, 0.05)),
    wood
  )
  // Transom.
  const t = ring(0)
  for (let i = 1; i + 1 < t.length; i++) b.tri(t[0], t[i + 1], t[i], white)
  // Rubbing rail and rope.
  for (const s of [1, -1]) {
    b.tube(
      Array.from(
        { length: N + 1 },
        (_, i) => [at(i / N).w * s, at(i / N).rail + 0.01, at(i / N).z] as V3
      ),
      0.035,
      tinted(LOOK.wood, '#5a3118'),
      8
    )
    b.tube(
      Array.from(
        { length: N - 3 },
        (_, i) => [(at(i / N).w * 0.985 + 0.02) * s, at(i / N).rail - 0.16, at(i / N).z] as V3
      ),
      0.018,
      tinted(LOOK.canvas, '#c9b27c'),
      6
    )
  }
  // Floor, foredeck, and benches.
  for (let i = 1; i < 18; i++) {
    const [p, q] = [at(i / N), at((i + 1) / N)]
    b.quad(
      [-q.w * 0.84, -0.12, q.z],
      [-p.w * 0.84, -0.12, p.z],
      [p.w * 0.84, -0.12, p.z],
      [q.w * 0.84, -0.12, q.z],
      wood
    )
  }
  const deck = Array.from({ length: 8 }, (_, i) => at((19 + i) / N))
  b.sheet(
    deck.map(p =>
      [-1, -0.5, 0, 0.5, 1].map(
        x => [x * p.w * 0.97, p.rail - 0.02 + (1 - x * x) * 0.07, p.z] as V3
      )
    ),
    wood
  )
  const cushion = tinted(LOOK.vinyl, '#23527a', { rough: 0.6 })
  for (let i = 0; i < 6; i++) {
    const z = -2.75 + i * 0.86
    const w = at((z + L) / (2 * L)).w - 0.14
    b.box(-w, 0.18, z - 0.17, w, 0.22, z + 0.17, wood)
    b.box(-w, 0.22, z - 0.16, w, 0.28, z + 0.16, cushion, 0.025)
    b.box(-w, 0.38, z - 0.22, w, 0.68, z - 0.185, wood)
    for (const x of [-w * 0.8, 0, w * 0.8])
      b.box(x - 0.025, -0.12, z - 0.21, x + 0.025, 0.6, z - 0.17, wood)
    // Life jackets hang over the backrests.
    for (const x of [-w * 0.55, w * 0.2, w * 0.62]) {
      b.box(
        x - 0.15,
        0.34,
        z - 0.27,
        x + 0.15,
        0.72,
        z - 0.2,
        tinted(LOOK.canvas, '#e2601a', { rough: 0.7 }),
        0.03
      )
      b.box(x - 0.152, 0.5, z - 0.274, x + 0.152, 0.535, z - 0.196, tinted(LOOK.canvas, '#d9dcd8'))
    }
  }
  // Canopy on steel posts with a scalloped edge.
  const [z0, z1] = [-3.55, 2.35]
  const roof = (x: number) => 2.12 + 0.17 * (1 - (x / 1.2) ** 2)
  const cols = [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2]
  const lines = Array.from({ length: 13 }, (_, i) => z0 + ((z1 - z0) * i) / 12)
  const stripe = [
    tinted(LOOK.canvas, '#dcd6c4', { rough: 0.75 }),
    tinted(LOOK.canvas, '#1b6d8c', { rough: 0.75 })
  ]
  b.sheet(
    lines.map(z => cols.map(x => [x, roof(x), z] as V3)),
    i => stripe[i % 2]
  )
  b.sheet(
    lines.map(z => [...cols].reverse().map(x => [x, roof(x) - 0.02, z] as V3)),
    tinted(LOOK.canvas, '#b8b19c')
  )
  const frill = (a: V3, c: V3, n: number) => {
    for (let i = 0; i < n; i++) {
      const p = (k: number): V3 => [
        a[0] + (c[0] - a[0]) * k,
        a[1] + (c[1] - a[1]) * k,
        a[2] + (c[2] - a[2]) * k
      ]
      const [u, v, w] = [p(i / n), p((i + 0.5) / n), p((i + 1) / n)]
      const down = (q: V3, d: number): V3 => [q[0], q[1] - d, q[2]]
      b.quad(down(u, 0.13), down(w, 0.13), w, u, stripe[i % 2])
      b.tri(down(u, 0.13), down(v, 0.2), down(w, 0.13), stripe[i % 2])
    }
  }
  frill([1.2, roof(1.2), z1], [1.2, roof(1.2), z0], 24)
  frill([-1.2, roof(1.2), z0], [-1.2, roof(1.2), z1], 24)
  frill([-1.2, roof(1.2), z1], [1.2, roof(1.2), z1], 10)
  frill([1.2, roof(1.2), z0], [-1.2, roof(1.2), z0], 10)
  for (const s of [1, -1]) {
    for (let i = 0; i < 6; i++) {
      const z = z0 + 0.15 + (i * (z1 - z0 - 0.3)) / 5
      const p = at((z + L) / (2 * L))
      b.tube(
        [
          [p.w * 0.97 * s, p.rail, z],
          [1.12 * s, 1.4, z],
          [1.15 * s, roof(1.15) - 0.01, z]
        ],
        0.019,
        LOOK.steel,
        8
      )
    }
    b.tube(
      [
        [1.15 * s, roof(1.15) - 0.02, z0],
        [1.15 * s, roof(1.15) - 0.02, z1]
      ],
      0.017,
      LOOK.steel,
      6
    )
    b.tube(
      [
        [1.09 * s, 0.86, z0 + 0.15],
        [1.11 * s, 0.86, z1 - 0.15]
      ],
      0.014,
      LOOK.steel,
      6
    )
    // Tyres slung over the side as fenders.
    for (const z of [-2.6, -0.4, 1.6]) {
      const p = at((z + L) / (2 * L))
      b.tube(
        Array.from(
          { length: 15 },
          (_, i) =>
            [
              (p.w + 0.075) * s,
              0.2 + Math.sin((i / 14) * TAU) * 0.2,
              z + Math.cos((i / 14) * TAU) * 0.2
            ] as V3
        ),
        0.055,
        LOOK.rubber,
        8
      )
      b.tube(
        [
          [(p.w + 0.06) * s, 0.4, z],
          [p.w * s, p.rail + 0.02, z]
        ],
        0.01,
        tinted(LOOK.canvas, '#c9b27c'),
        5
      )
    }
    const c = at(0.72)
    const d = at(0.8)
    const y = 0.33
    const lift = 0.012 * s
    s > 0
      ? b.decal(
          'd:boat',
          [d.w * 0.985 + lift, y, d.z],
          [c.w * 0.985 + lift, y, c.z],
          [c.w + lift, y + 0.19, c.z],
          [d.w + lift, y + 0.19, d.z]
        )
      : b.decal(
          'd:boat',
          [-c.w * 0.985 + lift, y, c.z],
          [-d.w * 0.985 + lift, y, d.z],
          [-d.w + lift, y + 0.19, d.z],
          [-c.w + lift, y + 0.19, c.z]
        )
  }
  // Helm at the front right, and the outboard engine.
  b.box(-0.82, -0.1, 2.35, -0.3, 0.74, 2.6, wood, 0.02)
  const wheel: Look = { ...LOOK.plastic, part: 'steer' }
  const c: V3 = [-0.56, 0.82, 2.26]
  b.tube(
    Array.from(
      { length: 21 },
      (_, i) =>
        [
          c[0] + Math.cos((i / 20) * TAU) * 0.17,
          c[1] + Math.sin((i / 20) * TAU) * 0.14,
          c[2] - Math.sin((i / 20) * TAU) * 0.09
        ] as V3
    ),
    0.015,
    wheel,
    6
  )
  for (const a of [0.5, 2.6, 4.7])
    b.tube(
      [c, [c[0] + Math.cos(a) * 0.17, c[1] + Math.sin(a) * 0.14, c[2] - Math.sin(a) * 0.09]],
      0.011,
      wheel,
      5
    )
  b.box(-0.8, 0.2, 1.62, -0.3, 0.28, 1.98, cushion, 0.03)
  b.box(-0.78, -0.1, 1.66, -0.32, 0.2, 1.94, wood)
  const motor: Look = { ...LOOK.plastic, part: 'motor' }
  b.box(
    -0.17,
    0.52,
    -4.98,
    0.17,
    0.98,
    -4.52,
    tinted(LOOK.white, '#22282c', { part: 'motor', rough: 0.3 }),
    0.09
  )
  b.box(
    -0.172,
    0.7,
    -4.97,
    0.172,
    0.73,
    -4.53,
    tinted(LOOK.white, '#b8392c', { part: 'motor' }),
    0.02
  )
  b.box(-0.07, -0.55, -4.84, 0.07, 0.55, -4.66, motor, 0.04)
  b.box(-0.04, -0.72, -4.9, 0.04, -0.46, -4.6, motor, 0.03)
  b.tube(
    [
      [0, 0.62, -4.5],
      [0, 0.72, -4.1]
    ],
    0.02,
    motor,
    6
  )
}

/** One sleeper coach in the old blue livery. */
export function buildCoach(b: Build) {
  const H = 10.65
  const W = 1.62
  const deep = tinted(LOOK.white, '#1c4f86', { rough: 0.42 })
  const pale = tinted(LOOK.white, '#6fa5cb', { rough: 0.42 })
  const roof = tinted(LOOK.white, '#8d8f8e', { rough: 0.7 })
  const under = tinted(LOOK.dark, '#2a2724', { rough: 0.85 })
  const steel = tinted(LOOK.steel, '#5a5653', { rough: 0.6, metal: 0.5 })
  const pane = tinted(LOOK.glass, '#0c1113', { glass: false, rough: 0.12 })
  // Body side as [height, x] points: a tucked skirt, a flat side, and a curved cant rail.
  const side: [number, number][] = [
    [1.05, W - 0.05],
    [1.35, W],
    [1.98, W],
    [2.86, W],
    [3.28, W - 0.02],
    [3.5, W - 0.12]
  ]
  const bays = 20
  const step = (H * 2) / bays
  for (const s of [1, -1])
    for (let i = 0; i < bays; i++) {
      const z = -H + i * step
      const door = i === 1 || i === bays - 2
      for (let j = 0; j + 1 < side.length; j++) {
        const [ya, xa] = side[j]
        const [yb, xb] = side[j + 1]
        const l = j === 2 ? pale : deep
        const q = (y: number, x: number, k: number): V3 => [x * s, y, k]
        const face = (
          y0: number,
          x0: number,
          y1: number,
          x1: number,
          k0: number,
          k1: number,
          look: Look,
          inset = 0
        ) => {
          const [a, c] = s > 0 ? [k1, k0] : [k0, k1]
          b.quad(
            q(y0, x0 - inset, a),
            q(y0, x0 - inset, c),
            q(y1, x1 - inset, c),
            q(y1, x1 - inset, a),
            look
          )
        }
        const gap = door ? 0.12 : 0.2
        if (j === 2) {
          const [k0, k1] = [z + gap, z + step - gap]
          face(ya, xa, yb, xb, z, k0, l)
          face(ya, xa, yb, xb, k1, z + step, l)
          face(ya, xa, ya + 0.06, xa, k0, k1, l)
          face(yb - 0.1, xb, yb, xb, k0, k1, l)
          face(ya + 0.06, xa, yb - 0.1, xb, k0, k1, pane, 0.06)
          // Window bars, the mark of an Indian sleeper.
          if (!door)
            for (let r = 1; r < 6; r++)
              b.box(
                s * (W - 0.022) - 0.008,
                ya + 0.02 + r * 0.128,
                k0,
                s * (W - 0.022) + 0.008,
                ya + 0.036 + r * 0.128,
                k1,
                steel
              )
          b.box(
            s * (W + 0.004) - 0.012,
            ya + 0.04,
            k0 - 0.02,
            s * (W + 0.004) + 0.012,
            ya + 0.07,
            k1 + 0.02,
            steel
          )
        } else face(ya, xa, yb, xb, z, z + step, l)
      }
      if (door) {
        for (const k of [z + 0.1, z + step - 0.1])
          b.tube(
            [
              [s * (W + 0.05), 1.3, k],
              [s * (W + 0.05), 2.5, k]
            ],
            0.016,
            LOOK.steel,
            6
          )
        b.box(
          s * (W - 0.06) - 0.12,
          0.62,
          z + 0.15,
          s * (W - 0.06) + 0.12,
          0.66,
          z + step - 0.15,
          steel
        )
        b.box(
          s * (W - 0.03) - 0.12,
          0.86,
          z + 0.15,
          s * (W - 0.03) + 0.12,
          0.9,
          z + step - 0.15,
          steel
        )
      }
    }
  const arch: V3[][] = [-H, 0, H].map(z =>
    Array.from({ length: 13 }, (_, i) => {
      const a = Math.PI - (i / 12) * Math.PI
      return [Math.cos(a) * (W - 0.12), 3.5 + Math.sin(a) ** 0.8 * 0.5, z] as V3
    })
  )
  b.sheet(arch, roof)
  for (let i = 0; i < 14; i++)
    for (const x of [-0.55, 0.55])
      b.lathe(
        x,
        3.98,
        -9.6 + i * 1.48,
        [
          [-0.1, 0.01],
          [-0.1, 0.11],
          [0.1, 0.11],
          [0.1, 0.01]
        ],
        roof,
        10
      )
  for (const s of [1, -1]) {
    // Ends with a gangway.
    const z = H * s
    const e = side.map(([y, x]) => [x, y, z] as V3)
    const f = side.map(([y, x]) => [-x, y, z] as V3)
    for (let j = 0; j + 1 < side.length; j++) b.quad(f[j], e[j], e[j + 1], f[j + 1], deep)
    for (let i = 0; i < 12; i++)
      b.tri(
        [0, 3.5, z],
        arch[0][i].map((v, k) => (k === 2 ? z : v)) as V3,
        arch[0][i + 1].map((v, k) => (k === 2 ? z : v)) as V3,
        deep
      )
    b.box(
      -0.62,
      1.15,
      s > 0 ? z : z - 0.34,
      0.62,
      3.2,
      s > 0 ? z + 0.34 : z,
      tinted(LOOK.canvas, '#22211f'),
      0.05
    )
    for (const x of [-0.95, 0.95])
      b.lathe(
        x,
        1.02,
        z + s * 0.3,
        [
          [-0.01, 0.01],
          [-0.01, 0.2],
          [0.01, 0.2],
          [0.01, 0.01]
        ],
        steel,
        12
      )
    b.box(-0.08, 0.85, s > 0 ? z : z - 0.55, 0.08, 1.05, s > 0 ? z + 0.55 : z, steel, 0.03)
    // Bogie.
    const c = 7.45 * s
    for (const x of [-0.98, 0.98]) {
      b.box(x - 0.07, 0.5, c - 1.75, x + 0.07, 0.72, c + 1.75, under, 0.04)
      for (const k of [-1.45, 1.45]) {
        b.box(x - 0.13, 0.33, c + k - 0.2, x + 0.13, 0.62, c + k + 0.2, under, 0.05)
        b.tube(
          [
            [x, 0.62, c + k - 0.28],
            [x, 0.98, c + k - 0.28]
          ],
          0.075,
          steel,
          8
        )
        b.tube(
          [
            [x, 0.62, c + k + 0.28],
            [x, 0.98, c + k + 0.28]
          ],
          0.075,
          steel,
          8
        )
      }
    }
    b.box(-0.95, 0.55, c - 0.35, 0.95, 0.9, c + 0.35, under, 0.05)
    for (const k of [-1.45, 1.45]) {
      b.tube(
        [
          [-0.9, 0.457, c + k],
          [0.9, 0.457, c + k]
        ],
        0.08,
        steel,
        10
      )
      for (const x of [-0.84, 0.84]) {
        const o = Math.sign(x)
        b.lathe(
          x,
          0.457,
          c + k,
          [
            [-0.07 * o, 0.485],
            [-0.04 * o, 0.485],
            [-0.04 * o, 0.457],
            [0.07 * o, 0.45],
            [0.07 * o, 0.36],
            [0.02 * o, 0.33],
            [0.04 * o, 0.1],
            [0.07 * o, 0.001]
          ],
          steel,
          24
        )
      }
    }
  }
  b.box(-W + 0.1, 0.95, -H + 0.2, W - 0.1, 1.1, H - 0.2, under)
  for (const [x, z, w, d] of [
    [-0.9, -2.6, 0.45, 1.3],
    [0.9, -1.2, 0.45, 1.0],
    [-0.9, 1.6, 0.4, 1.5],
    [0.9, 2.5, 0.42, 1.2],
    [0, 0, 0.35, 2.2]
  ])
    b.box(x - w, 0.45, z - d, x + w, 0.98, z + d, under, 0.05)
  for (const s of [1, -1]) {
    const x = s * (W + 0.012)
    s > 0
      ? b.decal('d:rail', [x, 3.0, 1.9], [x, 3.0, -1.9], [x, 3.24, -1.9], [x, 3.24, 1.9])
      : b.decal('d:rail', [x, 3.0, -1.9], [x, 3.0, 1.9], [x, 3.24, 1.9], [x, 3.24, -1.9])
  }
}

/** Seven chillies and a lemon on a thread, hung on the bumper against the evil eye. Only some vehicles wear one. */
export function nimbuMirchi(b: Build, x: number, y: number, z: number) {
  const part = 'charm'
  b.tube(
    [
      [x, y + 0.1, z],
      [x, y - 0.1, z]
    ],
    0.003,
    { ...LOOK.dark, part },
    3
  )
  const green = tinted(LOOK.white, '#3f7d22', { part, rough: 0.35 })
  for (let i = 0; i < 6; i++) {
    const a = i * 2.1
    const top = y + 0.055 - i * 0.012
    b.tube(
      [
        [x, top, z],
        [x + Math.cos(a) * 0.022, top - 0.02, z + Math.sin(a) * 0.022],
        [x + Math.cos(a) * 0.03, top - 0.065, z + Math.sin(a) * 0.03]
      ],
      0.006,
      green,
      4
    )
  }
  b.box(
    x - 0.021,
    y - 0.105,
    z - 0.021,
    x + 0.021,
    y - 0.055,
    z + 0.021,
    tinted(LOOK.white, '#e0c21e', { part, rough: 0.4 }),
    0.021
  )
}

/** A marigold string that sags between two points. It shares a part with the lemon and chillies. */
export function garland(b: Build, from: V3, to: V3, sag: number) {
  const n = 22
  const tones = ['#e8860f', '#f2b01c', '#d9660c']
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const [x, y, z] = [0, 1, 2].map(a => from[a] + (to[a] - from[a]) * t)
    const r = 0.017 + (i % 3) * 0.002
    const drop = sag * 4 * t * (1 - t)
    b.lathe(
      x,
      y - drop,
      z,
      [
        [-r, 0.002],
        [0, r],
        [r, 0.002]
      ],
      tinted(LOOK.canvas, tones[i % 3], { part: 'charm', rough: 0.9 }),
      5
    )
  }
}

/** Seats, dash, floor, and steering wheel for models whose windows were modelled as solid black panes. */
export function cabin(
  b: Build,
  o: {
    /** Half the inner width, and the heights of the floor and the seat cushion. */
    half: number
    floor: number
    seat: number
    /** Middle of the front seats, of the rear bench, and the front edge of the dash. */
    front: number
    rear: number
    dash: number
    dashTop: number
    cloth?: string
  }
) {
  const cloth = tinted(LOOK.canvas, o.cloth ?? '#4a4642')
  const { half, floor, seat, front, rear, dash, dashTop } = o
  b.box(-half, floor - 0.03, rear - 0.6, half, floor, dash + 0.3, LOOK.dark)
  b.box(-half, dashTop - 0.24, dash, half, dashTop, dash + 0.42, LOOK.plastic, 0.05)
  // A bench or a chair: cushion, back, and headrest.
  const place = (x: number, w: number, z: number) => {
    b.box(x - w, floor + 0.06, z - 0.24, x + w, seat, z + 0.26, cloth, 0.05)
    b.tube(
      [
        [x, seat - 0.04, z - 0.24],
        [x, seat + 0.24, z - 0.29],
        [x, seat + 0.5, z - 0.36]
      ],
      0.05,
      cloth,
      6
    )
    const back = (y0: number, y1: number, q: number, dz: number) =>
      b.box(x - q, y0, z - 0.31 - dz, x + q, y1, z - 0.2 - dz, cloth, 0.05)
    back(seat - 0.02, seat + 0.3, w, 0)
    back(seat + 0.24, seat + 0.54, w * 0.94, 0.05)
    if (w < 0.4) back(seat + 0.56, seat + 0.72, w * 0.55, 0.08)
  }
  place(half * 0.5, half * 0.4, front)
  place(-half * 0.5, half * 0.4, front)
  place(0, half * 0.94, rear)
}

/** The electric rickshaw that carries most of the short hops around the bazaars: tube frame, flat roof, and facing benches. */
export function buildErickshaw(b: Build) {
  const paint: Look = { ...LOOK.paint }
  const steel = tinted(LOOK.steel, '#b9bcbf')
  const seat = tinted(LOOK.vinyl, '#6d1f24')
  const dark = LOOK.dark
  // Chassis, floor, and side skirts.
  b.box(-0.47, 0.3, -1.28, 0.47, 0.36, 0.62, dark)
  b.box(-0.5, 0.36, -1.3, 0.5, 0.39, 0.62, tinted(LOOK.plastic, '#3a3d40'))
  for (const s of [1, -1]) {
    b.box(s * 0.47, 0.3, -1.3, s * 0.52, 0.56, -0.62, paint, 0.012)
    b.box(s * 0.47, 0.3, -0.62, s * 0.51, 0.42, 0.3, paint, 0.012)
    b.box(s * 0.47, 0.3, 0.3, s * 0.51, 0.56, 0.62, paint, 0.012)
  }
  // Rear wall with its lamps.
  b.box(-0.52, 0.3, -1.33, 0.52, 0.98, -1.29, paint, 0.015)
  for (const s of [1, -1]) {
    b.box(s * 0.36, 0.62, -1.36, s * 0.48, 0.74, -1.325, LOOK.tail, 0.012)
    b.box(
      s * 0.36,
      0.76,
      -1.36,
      s * 0.48,
      0.83,
      -1.325,
      {
        ...LOOK.lens,
        color: [0.75, 0.2, 0.01],
        code: s > 0 ? 'left' : 'right'
      },
      0.012
    )
  }
  b.box(-0.5, 0.24, -1.4, 0.5, 0.31, -1.34, steel, 0.02)
  // Two benches that face each other, with a battery box below each.
  for (const [z, w] of [
    [-1.02, 1],
    [-0.16, -1]
  ] as const) {
    b.box(-0.46, 0.39, z - 0.2, 0.46, 0.62, z + 0.2, tinted(LOOK.plastic, '#54585c'), 0.02)
    b.box(-0.48, 0.62, z - 0.23, 0.48, 0.71, z + 0.23, seat, 0.04)
    b.box(-0.48, 0.74, z - w * 0.26 - 0.04, 0.48, 1.12, z - w * 0.26 + 0.04, seat, 0.035)
  }
  // The driver's seat shares its back with the bench behind.
  b.box(-0.3, 0.39, 0.16, 0.3, 0.62, 0.5, tinted(LOOK.plastic, '#54585c'), 0.02)
  b.box(-0.32, 0.62, 0.14, 0.32, 0.7, 0.54, seat, 0.04)
  // Posts and roof.
  for (const s of [1, -1]) {
    for (const [z, top] of [
      [-1.27, 1.72],
      [-0.6, 1.73],
      [0.28, 1.73]
    ])
      b.tube(
        [
          [s * 0.49, 0.38, z],
          [s * 0.49, top, z]
        ],
        0.016,
        steel,
        6
      )
    b.tube(
      [
        [s * 0.47, 0.5, 1.02],
        [s * 0.48, 1.0, 0.98],
        [s * 0.49, 1.72, 0.74]
      ],
      0.018,
      paint,
      6
    )
    for (const y of [0.86, 1.02])
      b.tube(
        [
          [s * 0.49, y, -1.27],
          [s * 0.49, y, -0.6]
        ],
        0.012,
        steel,
        6
      )
    b.tube(
      [
        [s * 0.49, 1.6, -1.27],
        [s * 0.49, 1.6, 0.28]
      ],
      0.012,
      steel,
      6
    )
  }
  const roof: V3[][] = []
  for (let i = 0; i <= 10; i++) {
    const z = -1.42 + (i / 10) * 2.36
    const end = Math.max(0, Math.abs(i / 5 - 1) - 0.8) * 0.18
    roof.push(
      [-0.58, -0.54, -0.35, 0, 0.35, 0.54, 0.58].map(
        (x, j) => [x, 1.73 + [0, 0.05, 0.085, 0.1, 0.085, 0.05, 0][j] - end, z] as V3
      )
    )
  }
  b.sheet(roof, paint)
  b.sheet(
    roof.map(r => [...r].reverse().map(p => [p[0], p[1] - 0.02, p[2]] as V3)),
    tinted(LOOK.canvas, '#cfc9bb')
  )
  // A tasselled fringe under the roof edge.
  const tones = ['#c2185b', '#e8a013', '#1f7a4d']
  for (const s of [1, -1])
    for (let i = 0; i < 22; i++) {
      const z = -1.38 + i * 0.105
      b.box(
        s * 0.575 - 0.004,
        1.645,
        z,
        s * 0.575 + 0.004,
        1.735,
        z + 0.07,
        tinted(LOOK.canvas, tones[i % 3])
      )
    }
  // Front cowl, windscreen, and lamps.
  const cowl: V3[][] = [
    [0.4, 1.0, 0.36],
    [0.62, 1.09, 0.44],
    [0.85, 1.07, 0.48],
    [1.0, 1.0, 0.48]
  ].map(([y, z, w]) =>
    [-1, -0.6, 0, 0.6, 1].map((x, i) => [x * w, y, z + [-0.12, 0, 0.05, 0, -0.12][i]] as V3)
  )
  b.sheet(cowl.reverse(), paint)
  b.quad([-0.46, 1.0, 0.98], [0.46, 1.0, 0.98], [0.47, 1.7, 0.75], [-0.47, 1.7, 0.75], LOOK.glass)
  b.tube(
    [
      [-0.47, 1.0, 0.98],
      [0.47, 1.0, 0.98]
    ],
    0.014,
    paint,
    6
  )
  b.disc(0, 0.86, 1.115, 0.085, 1, LOOK.chrome, 0.012)
  b.disc(0, 0.86, 1.125, 0.07, 1, LOOK.lens, 0.018)
  for (const s of [1, -1])
    b.disc(s * 0.3, 0.8, 1.075, 0.035, 1, {
      ...LOOK.lens,
      color: [0.75, 0.2, 0.01],
      code: s > 0 ? 'left' : 'right'
    })
  // Handlebar and front fork turn together.
  const fork: Look = { ...steel, part: 'fork' }
  b.tube(
    [
      [-0.3, 1.02, 0.66],
      [-0.12, 1.06, 0.76],
      [0.12, 1.06, 0.76],
      [0.3, 1.02, 0.66]
    ],
    0.013,
    fork,
    6
  )
  for (const s of [1, -1]) {
    b.tube(
      [
        [s * 0.2, 1.045, 0.72],
        [s * 0.32, 1.015, 0.65]
      ],
      0.019,
      { ...LOOK.rubber, part: 'fork' },
      6
    )
    b.tube(
      [
        [s * 0.07, 0.26, 1.05],
        [s * 0.07, 0.62, 0.92],
        [s * 0.04, 1.05, 0.76]
      ],
      0.017,
      fork,
      6
    )
  }
  const guard: V3[][] = []
  for (let i = 0; i <= 10; i++) {
    const a = -0.35 + (i / 10) * 2.7
    guard.push(
      [-0.075, -0.05, 0.05, 0.075].map(
        (x, j) =>
          [
            x,
            0.26 + Math.sin(a) * (j % 3 ? 0.3 : 0.27),
            1.05 - Math.cos(a) * -(j % 3 ? 0.3 : 0.27)
          ] as V3
      )
    )
  }
  b.sheet(guard, { ...paint, part: 'fork' })
  const rim = tinted(LOOK.white, '#b4b8bb', { rough: 0.4 })
  const wheel = (x: number, z: number, part: string) => {
    b.lathe(
      x,
      0.26,
      z,
      [
        [-0.045, 0.17],
        [-0.052, 0.21],
        [-0.035, 0.25],
        [0, 0.26],
        [0.035, 0.25],
        [0.052, 0.21],
        [0.045, 0.17]
      ],
      { ...LOOK.rubber, part },
      22
    )
    b.lathe(
      x,
      0.26,
      z,
      [
        [-0.045, 0.17],
        [-0.03, 0.15],
        [-0.02, 0.05],
        [-0.06, 0.03],
        [-0.06, 0.001]
      ],
      { ...rim, part },
      16
    )
    b.lathe(
      x,
      0.26,
      z,
      [
        [0.06, 0.001],
        [0.06, 0.03],
        [0.02, 0.05],
        [0.03, 0.15],
        [0.045, 0.17]
      ],
      { ...rim, part },
      16
    )
  }
  wheel(0, 1.05, 'wheelF')
  wheel(0.44, -0.86, 'wheelRL')
  wheel(-0.44, -0.86, 'wheelRR')
  b.tube(
    [
      [-0.42, 0.26, -0.86],
      [0.42, 0.26, -0.86]
    ],
    0.03,
    dark,
    6
  )
  for (const s of [1, -1])
    b.tube(
      [
        [s * 0.5, 1.1, 0.95],
        [s * 0.6, 1.16, 0.98]
      ],
      0.008,
      steel,
      5
    )
  for (const s of [1, -1]) b.box(s * 0.58, 1.08, 0.965, s * 0.67, 1.24, 0.985, LOOK.dark, 0.012)
  b.plate(0, 0.46, -1.345, 0.34, 0.2, -1, 'yellowPlate2')
  b.plate(0, 0.56, 1.135, 0.3, 0.08, 1, 'yellowPlate')
}

/** A water carrier's tank and ladder on a lorry chassis, with the painted tailboard below. */
export function buildTank(b: Build) {
  const paint: Look = { ...LOOK.paint }
  const [y, r, z0, z1] = [1.93, 0.92, -4.0, 1.95]
  const ring = (z: number, k: number, sides = 30): V3[] =>
    Array.from({ length: sides + 1 }, (_, i) => {
      const a = (i / sides) * Math.PI * 2
      return [Math.sin(a) * r * 1.18 * k, y + Math.cos(a) * r * k, z]
    })
  const skin: V3[][] = [
    ring(z0 - 0.17, 0.02),
    ring(z0 - 0.16, 0.45),
    ring(z0 - 0.1, 0.82),
    ring(z0, 1)
  ]
  for (let i = 1; i < 6; i++) skin.push(ring(z0 + ((z1 - z0) * i) / 6, 1))
  skin.push(ring(z1, 1), ring(z1 + 0.1, 0.82), ring(z1 + 0.16, 0.45), ring(z1 + 0.17, 0.02))
  b.sheet(skin, paint)
  const steel = tinted(LOOK.steel, '#8f9295')
  for (const z of [z0 + 0.05, -2.1, 0, z1 - 0.05]) {
    b.tube(ring(z, 1.012, 24), 0.022, tinted(LOOK.steel, '#5a5d60'), 5)
    b.box(-0.95, 0.98, z - 0.07, 0.95, 1.35, z + 0.07, LOOK.dark)
  }
  // Filling hatch, walkway, and ladder.
  b.box(-0.24, y + r - 0.03, -1.2, 0.24, y + r + 0.14, -0.75, steel, 0.04)
  b.box(-0.22, y + r, -3.6, 0.22, y + r + 0.025, 1.5, tinted(LOOK.steel, '#6b6e70'))
  for (const x of [0.28, 0.62]) {
    b.tube(
      [
        [x, 0.8, z0 - 0.24],
        [x, y + r * 0.7, z0 - 0.24],
        [x, y + r + 0.12, z0 + 0.12]
      ],
      0.018,
      steel,
      6
    )
  }
  for (let i = 0; i < 7; i++)
    b.tube(
      [
        [0.28, 0.95 + i * 0.27, z0 - 0.24],
        [0.62, 0.95 + i * 0.27, z0 - 0.24]
      ],
      0.013,
      steel,
      5
    )
  // Outlet pipe and valve.
  b.tube(
    [
      [-0.35, 1.1, z0 - 0.05],
      [-0.35, 0.95, z0 - 0.3],
      [-0.35, 0.7, z0 - 0.38]
    ],
    0.05,
    steel,
    8
  )
}

/** Side panel around a wheel: a flat sheet between z0 and z1 with a round opening, for bodies whose arches were cut away. */
export function wheelArch(
  b: Build,
  /** Distance from the middle at z0 and at z1. Negative on the right. */
  [xa, xb]: [number, number],
  z: number,
  y: number,
  r: number,
  [z0, z1]: [number, number],
  top: number,
  bottom: number
) {
  const n = 20
  const side = Math.sign(xa)
  const out = (y1: number, zz: number): V3 => [xa + ((xb - xa) * (zz - z0)) / (z1 - z0), y1, zz]
  const face = (p: V3, q: V3, u: V3, v: V3) =>
    side > 0
      ? b.quad(p, q, u, v, LOOK.paint, [
          [1, 0, 0],
          [1, 0, 0],
          [1, 0, 0],
          [1, 0, 0]
        ])
      : b.quad(v, u, q, p, LOOK.paint, [
          [-1, 0, 0],
          [-1, 0, 0],
          [-1, 0, 0],
          [-1, 0, 0]
        ])
  const at = (i: number): [V3, V3] => {
    const a = (i / n) * Math.PI
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const reach = Math.min(
      c > 1e-6 ? (z1 - z) / c : c < -1e-6 ? (z0 - z) / c : 99,
      s > 1e-6 ? (top - y) / s : 99
    )
    return [out(y + s * r, z + c * r), out(y + s * Math.max(r, reach), z + c * Math.max(r, reach))]
  }
  for (let i = 0; i < n; i++) {
    const [[a, d], [e, f]] = [at(i), at(i + 1)]
    face(a, e, f, d)
    // A lip turns inwards, so the opening has depth.
    const inner = (p: V3): V3 => [p[0] - side * 0.09, p[1], p[2]]
    b.quad(a, e, inner(e), inner(a), LOOK.dark)
  }
  for (const [from, to] of [
    [z + r, z1],
    [z0, z - r]
  ])
    if (to - from > 0.01) face(out(bottom, to), out(bottom, from), out(y, from), out(y, to))
}
