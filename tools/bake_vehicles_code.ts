/** Vehicles and fittings that no free model covers well, built from code. */
import { add, type Build, curve, LOOK, type Look, tinted, type V3 } from './bake_vehicles_parts'

const TAU = Math.PI * 2

/** Canvas hood, frame, and fittings that turn the open rickshaw body into an Udaipur auto. */
export function buildAutoHood(b: Build) {
  const canvas = LOOK.canvas
  const trim = tinted(LOOK.canvas, '#d9a21b')
  // The roof arches across and sags a little between its ribs.
  const zs = [0.8, 0.66, 0.5, 0.3, 0.08, -0.14, -0.36, -0.58, -0.8, -0.98, -1.1, -1.18]
  const top = (z: number) => {
    const rib = Math.cos(((z - 0.72) / 0.44) * TAU) * 0.012
    const back = Math.max(0, -z - 0.86)
    const front = Math.max(0, z - 0.55)
    return 1.79 + rib - back * back * 2.4 - front * 0.22
  }
  const half = (z: number) => 0.62 - Math.max(0, z - 0.6) * 0.18
  const section = (z: number, drop: number): V3[] => {
    const t = top(z)
    const w = half(z)
    const pts: V3[] = [[w * 1.01, t - drop, z]]
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI
      const c = Math.cos(a)
      const s = Math.sin(a)
      pts.push([Math.sign(c) * Math.abs(c) ** 0.42 * w, t - 0.2 + s ** 0.55 * 0.2, z])
    }
    pts.push([-w * 1.01, t - drop, z])
    return pts.reverse()
  }
  const rows = [...zs].reverse().map(z => section(z, 0.27))
  b.sheet(rows, canvas)
  b.sheet(
    rows.map(r => r.map(p => [p[0] * 0.985, p[1] - 0.014, p[2]] as V3).reverse()),
    tinted(LOOK.canvas, '#3a3431')
  )
  // Yellow piping along the valance.
  for (const s of [1, -1]) {
    b.tube(
      zs.map(z => [half(z) * 1.012 * s, top(z) - 0.27, z] as V3),
      0.009,
      trim,
      6
    )
    // Rear quarter: canvas from the valance down to the body.
    const quarter = [-0.5, -0.7, -0.9, -1.08, -1.18].map(z => {
      const up = top(z) - 0.25
      const low = 0.79
      return [0, 0.25, 0.5, 0.75, 1].map(k => {
        const lean = Math.sin(k * Math.PI) * 0.012
        return [
          (half(z) + lean - (1 - k) * 0.035) * s,
          low + (up - low) * k,
          z - (z < -1.1 ? (1 - k) * 0.07 : 0)
        ] as V3
      })
    })
    b.sheet(s > 0 ? quarter : quarter.map(r => [...r].reverse()), canvas)
    b.tube(
      [
        [0.585 * s, 0.79, -0.5],
        [0.612 * s, 1.2, -0.5],
        [0.615 * s, 1.52, -0.5]
      ],
      0.011,
      trim,
      6
    )
    // Posts, grab rails, and the side guard.
    const post = tinted(LOOK.steel, '#2a2a2c', { metal: 0.3, rough: 0.45 })
    b.tube(
      [
        [0.565 * s, 0.5, -0.12],
        [0.59 * s, 1.0, -0.1],
        [0.6 * s, 1.62, -0.08]
      ],
      0.017,
      post,
      8
    )
    b.tube(
      [
        [0.56 * s, 0.9, 0.76],
        [0.575 * s, 1.3, 0.76],
        [0.57 * s, 1.66, 0.74]
      ],
      0.017,
      post,
      8
    )
    b.tube(
      [
        [0.59 * s, 1.52, 0.72],
        [0.605 * s, 1.55, 0.3],
        [0.605 * s, 1.55, -0.3],
        [0.61 * s, 1.52, -0.52]
      ],
      0.014,
      post,
      8
    )
    b.tube(
      [
        [0.53 * s, 0.79, -0.98],
        [0.54 * s, 1.02, -0.92],
        [0.55 * s, 1.03, -0.62],
        [0.56 * s, 0.8, -0.52]
      ],
      0.013,
      LOOK.steel,
      8
    )
  }
  // Back curtain with a clear plastic window, cut to the arch of the roof.
  const edge = section(-1.18, 0.27)
  const crown = (x: number) => {
    let y = edge[0][1]
    for (let i = 0; i + 1 < edge.length; i++) {
      const [p, q] = [edge[i], edge[i + 1]]
      if ((p[0] - x) * (q[0] - x) <= 0 && Math.abs(p[0] - q[0]) > 1e-6)
        y = Math.max(y, p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]))
    }
    return y
  }
  const at = (x: number, y: number): V3 => [x, y, -1.182 - 0.07 * (1 - (y - 0.75) / 0.8)]
  const xs = [-0.61, -0.5, -0.33, 0, 0.33, 0.5, 0.61]
  const ys = [0.75, 1.13, 1.36, 9]
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 3; j++) {
      const win = (i === 2 || i === 3) && j === 1
      const p = (k: number, m: number) => at(xs[k], Math.min(ys[m], crown(xs[k])))
      b.quad(
        p(i + 1, j),
        p(i, j),
        p(i, j + 1),
        p(i + 1, j + 1),
        win ? tinted(LOOK.glass, '#59605f', { rough: 0.25 }) : canvas
      )
    }
  b.tube(
    [at(-0.33, 1.13), at(0.33, 1.13), at(0.33, 1.36), at(-0.33, 1.36), at(-0.33, 1.13)],
    0.008,
    trim,
    5
  )
  const o: V3 = [0, 0, -0.012]
  b.decal(
    'd:autoBack',
    add(at(0.34, 0.87), o),
    add(at(-0.34, 0.87), o),
    add(at(-0.34, 1.04), o),
    add(at(0.34, 1.04), o)
  )
  // Partition behind the driver, fare meter, and mirrors.
  b.tube(
    [
      [-0.6, 1.02, -0.1],
      [0.6, 1.02, -0.1]
    ],
    0.014,
    LOOK.steel,
    8
  )
  b.tube(
    [
      [-0.6, 1.3, -0.09],
      [0.6, 1.3, -0.09]
    ],
    0.012,
    LOOK.steel,
    8
  )
  b.box(0.4, 1.02, 0.78, 0.54, 1.13, 0.86, tinted(LOOK.white, '#e2b32a'), 0.012)
  b.box(0.42, 1.045, 0.775, 0.52, 1.105, 0.781, { ...LOOK.dark, code: 'dash' })
  for (const s of [1, -1]) {
    b.tube(
      curve(
        [
          [0.59 * s, 1.2, 0.86],
          [0.7 * s, 1.24, 0.9],
          [0.74 * s, 1.33, 0.9]
        ],
        4
      ),
      0.007,
      LOOK.dark,
      6
    )
    b.box(0.74 * s - 0.05, 1.32, 0.885, 0.74 * s + 0.05, 1.48, 0.915, LOOK.dark, 0.012)
    b.quad(
      [0.74 * s + 0.042, 1.33, 0.883],
      [0.74 * s - 0.042, 1.33, 0.883],
      [0.74 * s - 0.042, 1.47, 0.883],
      [0.74 * s + 0.042, 1.47, 0.883],
      LOOK.chrome
    )
  }
}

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
export function roofRack(b: Build, w: number, y: number, z0: number, z1: number) {
  const s = tinted(LOOK.steel, '#8f9295')
  for (const x of [-w, w]) {
    b.tube(
      [
        [x, y + 0.24, z0],
        [x, y + 0.24, z1]
      ],
      0.016,
      s,
      6
    )
    b.tube(
      [
        [x, y + 0.12, z0],
        [x, y + 0.12, z1]
      ],
      0.011,
      s,
      6
    )
  }
  for (const z of [z0, z1])
    b.tube(
      [
        [-w, y + 0.24, z],
        [w, y + 0.24, z]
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
          [x, y + 0.24, z]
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
