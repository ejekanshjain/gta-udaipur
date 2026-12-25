import type { Point, World } from '../data'
import { L } from '../layers'
import { hex, type Rgb, shade } from '../mesh'
import { at, panel, SIGN_LAYERS, type Spot, sheet, signUv } from '../props'
import { random } from '../rand'
import { type Tiler, TREE } from '../tile'
import { grow, type Kit, Line, rect, ring, type Storey, TONE, turned, type Win } from './kit'
import { outward, Plan, pavilion, quay } from './lake'
import { figure } from './town'

const { white, cream, pale, marble, bronze } = TONE
const lawn = hex('#cfe0a0')
const water = hex('#4f9297')
const paving = hex('#e9dfcc')

/** Boards that suit a snack stall: sweets, tea, juice, kachori, ice cream, lassi, and coffee. */
const SNACKS = [0, 5, 8, 18, 30, 44, 61, 69] as const
const CABIN = ['#c8402f', '#2f7f9a', '#e0a02a', '#3f8f5a', '#d8642a', '#7a4a9a'].map(hex)

/** A snack cabin: tin walls, a lit counter full of packets, a striped shade, a board, and plastic stools. */
function stall(k: Kit, s: Spot, n: number) {
  const { m } = k
  const tone = CABIN[n % CABIN.length]
  const [w, d, h] = [1.35, 0.85, 2.35]
  const put = (u: number, v: number, y: number): [number, number, number] => {
    const [x, z] = at(s, u, v)
    return [x, s.y + y, z]
  }
  m.box(s.x, s.y - 0.4, s.z, w, h + 0.4, d, s.dx, s.dz, L.TIN, tone, 1 / 2)
  k.s.box(s.x, s.y - 0.4, s.z, w, h + 0.4, d, s.dx, s.dz)
  const face = (
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    v: number
  ): [Point, Point, number, number] => [at(s, u0, d + v), at(s, u1, d + v), s.y + y0, s.y + y1]
  panel(
    m,
    ...face(-w + 0.12, w - 0.12, 0.95, 2, 0.02),
    [0.06, 0.15, 0.94, 0.72],
    n % 2 ? L.SH_KIRANA : L.SH_SPICE
  )
  const [cx, cz] = at(s, 0, d + 0.2)
  m.box(cx, s.y - 0.3, cz, w, 1.22, 0.2, s.dx, s.dz, L.PAINT, shade(tone, 1.25))
  const board = SNACKS[n % SNACKS.length]
  panel(
    m,
    ...face(-w, w, h - 0.05, h + 0.6, 0.06),
    signUv(board),
    SIGN_LAYERS[Math.floor(board / 8)]
  )
  const lip = [
    put(-w - 0.1, d + 1.3, 1.95),
    put(w + 0.1, d + 1.3, 1.95),
    put(w + 0.1, d, 2.3),
    put(-w - 0.1, d, 2.3)
  ] as const
  sheet(m, lip, [0, 0, 1.4, 0.7], L.STRIPE, tone)
  k.lamps.push(...put(0, d + 0.5, 1.9))
  if (!k.fine) return
  for (const u of [-w, w])
    m.bar(put(u, d + 1.25, -0.2), put(u, d + 1.25, 1.97), 0.025, [120, 122, 124])
  for (const [u, v] of [
    [-1, 2.4],
    [-0.2, 2.9],
    [0.8, 2.5]
  ]) {
    const [x, , z] = put(u, v, 0)
    m.tube(
      x,
      k.g(x, z),
      z,
      0.19,
      0.15,
      0.44,
      6,
      L.PAINT,
      CABIN[(n + Math.round(v * 10)) % CABIN.length]
    )
  }
}

/** A swan pedal boat with a canopy, or a plain one in bright plastic. */
function pedalo(k: Kit, x: number, y: number, z: number, h: number, n: number) {
  const [fx, fz] = [Math.sin(h), Math.cos(h)]
  const swan = n % 3 === 0
  const tone = swan ? white : CABIN[n % CABIN.length]
  const spot = (a: number, b: number, c: number): [number, number, number] => [
    x + fx * a + fz * b,
    y + c,
    z + fz * a - fx * b
  ]
  for (const e of [-0.55, 0.55])
    k.limb(
      [
        [...spot(-1.2, e, 0.1), 0.05],
        [...spot(-0.9, e, 0.12), 0.26],
        [...spot(0.8, e, 0.12), 0.26],
        [...spot(1.3, e, 0.2), 0.05]
      ],
      tone,
      6
    )
  k.m.box(x, y + 0.2, z, 0.75, 0.12, 1, fz, -fx, L.PAINT, tone)
  const [bx, , bz] = spot(-0.35, 0, 0)
  k.m.box(bx, y + 0.3, bz, 0.7, 0.55, 0.12, fz, -fx, L.PAINT, shade(tone, 0.8))
  if (swan)
    k.limb(
      [
        [...spot(1, 0, 0.2), 0.2],
        [...spot(1.35, 0, 0.8), 0.12],
        [...spot(1.2, 0, 1.35), 0.1],
        [...spot(1.4, 0, 1.62), 0.13],
        [...spot(1.75, 0, 1.5), 0.03]
      ],
      white,
      6
    )
  for (const a of [-0.8, 0.7])
    for (const e of [-0.65, 0.65]) k.m.bar(spot(a, e, 0.3), spot(a, e, 1.65), 0.02, [210, 212, 214])
  k.m.box(
    x,
    y + 1.65,
    z,
    0.8,
    0.06,
    1.05,
    fz,
    -fx,
    L.PAINT,
    swan ? hex('#d8404f') : hex('#f2f0e8'),
    1,
    true,
    true
  )
}

/** A flat ring of stone between two radii, with walls on both sides. */
function collar(
  k: Kit,
  x: number,
  z: number,
  r0: number,
  r1: number,
  y0: number,
  y1: number,
  n: number,
  layer: number,
  tone: Rgb
) {
  const a = ring(x, z, r0, n)
  const b = ring(x, z, r1, n)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const up = (p: Point, y: number): [number, number, number] => [p[0], y, p[1]]
    const o: [number, number, number] = [b[i][0] + b[j][0] - 2 * x, 0, b[i][1] + b[j][1] - 2 * z]
    k.face(up(a[i], y1), up(a[j], y1), up(b[j], y1), up(b[i], y1), [0, 1, 0], layer, tone)
    k.face(up(b[i], y0), up(b[j], y0), up(b[j], y1), up(b[i], y1), o, layer, tone)
    k.face(up(a[i], y0), up(a[j], y0), up(a[j], y1), up(a[i], y1), [-o[0], 0, -o[2]], layer, tone)
    k.s.prism([a[i], b[i], b[j], a[j]], y0, y1)
  }
}

/** A fountain made of stacked shallow bowls on a turned stem. tiers lists [height, radius] pairs. */
function bowls(
  k: Kit,
  x: number,
  z: number,
  y: number,
  tiers: readonly (readonly [number, number])[],
  tone: Rgb
) {
  let last = 0
  for (const [h, r] of tiers) {
    const s = r * 0.2
    k.m.lathe(
      x,
      y + last,
      z,
      [
        [s * 1.7, 0],
        [s, (h - last) * 0.3],
        [s * 0.8, (h - last) * 0.7],
        [s * 1.4, h - last - r * 0.12]
      ],
      12,
      L.MARBLE,
      tone
    )
    k.m.lathe(
      x,
      y + h,
      z,
      [
        [s * 1.4, -r * 0.14],
        [r * 0.7, -r * 0.1],
        [r, r * 0.06],
        [r * 1.03, r * 0.12],
        [r * 0.94, r * 0.12],
        [r * 0.6, 0]
      ],
      k.fine ? 24 : 10,
      L.MARBLE,
      tone,
      k.fine ? 0.04 : 0
    )
    k.m.cap(ring(x, z, r * 0.92, 20), y + h + r * 0.09, L.POOL, water)
    last = h
  }
}

/** Sukhadia Circle: a round pond with a 9 m marble fountain topped by an ear of wheat. */
export function sukhadia(k: Kit, w: World) {
  const x = 811
  const z = -2737.6
  const level = w.waterLevel(x, z)
  const walk = level + 2.75
  const n = k.fine ? 48 : 20
  collar(k, x, z, 29.2, 36.6, level - 5, walk, n, L.PAVER, paving)
  const rim = ring(x, z, 36.6, n)
  k.ghat(rim, walk - 0.01, Math.min(walk - 0.6, k.low(rim)), L.PAVER, paving, 0.4, true)
  // The pond wall and the railing around it.
  const inner = ring(x, z, 29.6, n)
  for (let i = 0; i < n; i++)
    k.crown(
      new Line(...inner[i], ...inner[(i + 1) % n]),
      0,
      Math.hypot(inner[1][0] - inner[0][0], inner[1][1] - inner[0][1]),
      walk,
      'rail',
      white,
      L.WHITE,
      0.3
    )
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2
    k.lamp(x + Math.cos(a) * 35.4, z + Math.sin(a) * 35.4, 4, walk)
  }
  // Lawns between the paths.
  for (let q = 0; q < 4; q++)
    for (let i = 0; i < 3; i++) {
      const a0 = q * (Math.PI / 2) + 0.12 + i * 0.443
      const a1 = a0 + 0.443
      const p = (a: number, r: number): Point => [x + Math.cos(a) * r, z + Math.sin(a) * r]
      k.drape([p(a0, 41), p(a0, 53), p(a1, 53), p(a1, 41)], L.LUSH, lawn, 0.05)
      const [tx, tz] = p((a0 + a1) / 2, 50)
      k.tree(i === 1 ? TREE.palm : TREE.ashoka, tx, tz, 1)
      const [fx, fz] = p(a0 + 0.1, 45)
      k.tree(TREE.flower, fx, fz, 1)
    }
  // Fountain: a stepped base in the water, three great bowls, and the wheat ear.
  const y = walk - 0.6
  k.m.lathe(
    x,
    y - 4,
    z,
    [
      [9, 0],
      [9, 5.4],
      [8.2, 5.4],
      [8.2, 6.4],
      [7.4, 6.4],
      [7.4, 7.6],
      [6.8, 7.6],
      [6.8, 8.4],
      [0.01, 8.4]
    ],
    k.fine ? 28 : 12,
    L.MARBLE,
    marble
  )
  k.s.prism(ring(x, z, 7.4, 12), y - 7, y + 1.3)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    k.pillar(x + Math.cos(a) * 3.3, y + 1.4, z + Math.sin(a) * 3.3, 0.26, 2.9, marble, false)
  }
  bowls(
    k,
    x,
    z,
    y + 1.4,
    [
      [3.4, 6.2],
      [6.6, 4],
      [9, 2.4]
    ],
    marble
  )
  k.m.lathe(
    x,
    y + 8.9,
    z,
    [
      [0.4, 0],
      [0.18, 0.5],
      [0.16, 0.9]
    ],
    8,
    L.MARBLE,
    marble
  )
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    k.jet(x + Math.cos(a) * 11.5, y - 0.9, z + Math.sin(a) * 11.5, 3.6, 0.9, 5)
  }
  for (const [h, r] of [
    [4.4, 6],
    [7.4, 4],
    [9.7, 2.6]
  ])
    k.jet(x, y + h, z, 1.1, r, k.fine ? 16 : 8)
  // Pedal boats drift round the fountain, and snack stalls line the lawns.
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + (i % 3) * 0.13
    const r = 17 + ((i * 37) % 9)
    pedalo(k, x + Math.cos(a) * r, level + 0.05, z + Math.sin(a) * r, a + 1.4 + (i % 2), i)
  }
  for (let i = 0; i < 8; i++) {
    const a = (Math.floor(i / 2) * Math.PI) / 2 + (i % 2 ? 0.34 : -0.34)
    const [sx, sz] = [x + Math.cos(a) * 45.5, z + Math.sin(a) * 45.5]
    stall(k, { x: sx, y: k.g(sx, sz), z: sz, dx: Math.sin(a), dz: -Math.cos(a) }, i * 7 + 3)
  }
  const grain = hex('#e4d7ae')
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + (j % 2) * 0.52
      const r = 0.46 - j * 0.045
      const gy = y + 11.3 + j * 0.3
      k.limb(
        [
          [x + Math.cos(a) * r * 0.5, gy, z + Math.sin(a) * r * 0.5, 0.05],
          [x + Math.cos(a) * r, gy + 0.18, z + Math.sin(a) * r, 0.12],
          [x + Math.cos(a) * r * 1.25, gy + 0.46, z + Math.sin(a) * r * 1.25, 0.02]
        ],
        grain,
        4
      )
    }
}

/** Saheliyon ki Bari: the walled pool court with its canopy, the lotus pool with elephants, and garden walls. */
export function saheliyon(k: Kit) {
  const y = k.high(rect(156, -2964, 187, -2932)) + 0.12
  const court = rect(152, -2968, 191, -2927)
  k.slab(court, y - 2.5, y, L.PAVER, paving, L.WHITE, white)
  // The main pool sits inside a raised marble rim.
  const pool = rect(161, -2959, 182, -2937)
  const rim = grow(pool, 1.1)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    k.m.prism([rim[i], rim[j], pool[j], pool[i]], y, y + 0.55, L.MARBLE, marble)
    k.m.cap([rim[i], rim[j], pool[j], pool[i]], y + 0.55, L.MARBLE, marble)
    k.s.prism([rim[i], rim[j], pool[j], pool[i]], y, y + 0.55)
  }
  k.m.cap(pool, y + 0.3, L.POOL, hex('#3a9ea4'))
  k.m.lathe(
    171.5,
    y,
    -2948,
    [
      [4, 0],
      [4, 0.8],
      [4.2, 0.9],
      [4.2, 1.05],
      [0.01, 1.05]
    ],
    24,
    L.MARBLE,
    marble
  )
  k.s.prism(ring(171.5, -2948, 4, 12), y, y + 1.05)
  k.chhatri(171.5, y + 1.05, -2948, 2, 3, hex('#ddd3bf'), {
    sides: 8,
    dome: hex('#d6cdba'),
    plinth: 0.2
  })
  figure(k, 171.5, y + 1.25, -2948, 1.6, hex('#4d4a46'))
  for (const [x, z] of [
    [163, -2957],
    [180, -2957],
    [180, -2939],
    [163, -2939]
  ]) {
    k.slab(ring(x, z, 1.5, 8), y, y + 0.7, L.MARBLE, marble)
    k.chhatri(x, y + 0.7, z, 1, 2.1, TONE.black, { sides: 4, dome: hex('#4a4643'), plinth: 0.15 })
  }
  // Court walls with rows of painted arches, and a low museum range on the west side.
  const arches: Win = {
    w: 1.5,
    h: 2.5,
    sill: 0.3,
    gap: 2.6,
    kind: 'round',
    fill: 'green',
    depth: 0.25
  }
  const range: Storey[] = [
    { h: 0.6, band: true },
    { h: 4, win: arches, band: true, eave: 0.6 }
  ]
  const o = { tone: white, trim: hex('#f1e9da'), crown: 'merlon' as const }
  k.mass(rect(138, -2968, 152, -2927), y - 0.1, range, o)
  k.mass(rect(152, -2972, 191, -2968), y - 0.1, range, { ...o, blank: [3] })
  k.mass(rect(152, -2927, 191, -2923), y - 0.1, range, { ...o, blank: [3] })
  for (const [a, b] of [
    [-2968, -2951],
    [-2945, -2927]
  ])
    k.mass(rect(188.5, a, 191, b), y - 0.1, [{ h: 4.6, band: true }], o)
  k.m.box(145, y + 5.4, -2947.5, 2, 1.6, 2, 1, 0, L.WHITE, white)
  k.chhatri(145, y + 7, -2947.5, 1.5, 1.8, hex('#d6695a'), { solid: false })
  const drop = Math.max(0.2, y - k.g(194, -2948))
  // Jets rise all round the canopy and along the rim, and bougainvillea spills over the court walls.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    k.jet(171.5 + Math.cos(a) * 5.2, y + 0.3, -2948 + Math.sin(a) * 5.2, 1.5, 0.5, 3)
  }
  for (let i = 0; i < 6; i++)
    for (const [jx, jz] of [
      [162.2 + i * 3.7, -2958],
      [162.2 + i * 3.7, -2938],
      [162, -2957 + i * 3.6],
      [181, -2957 + i * 3.6]
    ])
      k.jet(jx, y + 0.3, jz, 1.1, 0, 0)
  for (let i = 0; i < 9; i++) {
    k.tree(TREE.flower, 154 + i * 4.3, -2965.6, 1.1 + (i % 3) * 0.12, y + 0.4)
    k.tree(TREE.flower, 154 + i * 4.3, -2929.2, 1.1 + ((i + 1) % 3) * 0.12, y + 0.4)
  }
  k.stairs(new Line(191, -2951, 191, -2945), 0.4, 5.6, drop * 2, y - drop, 0, y, marble)
  for (const z of [-2950.6, -2945.4]) k.chhatri(189.7, y + 4.5, z, 1, 1.7, white, { solid: false })
  // Lotus pool: four marble elephants spout water toward the tiered fountain.
  const lx = 155.7
  const lz = -3008
  const ly = k.g(lx, lz)
  collar(k, lx, lz, 10, 11.4, ly - 1.5, ly + 0.55, k.fine ? 32 : 14, L.MARBLE, marble)
  k.m.cap(ring(lx, lz, 10.1, 28), ly + 0.32, L.POOL, hex('#4c7a58'))
  k.m.lathe(
    lx,
    ly,
    lz,
    [
      [2.4, 0],
      [2.4, 0.75],
      [2.1, 0.8],
      [0.01, 0.8]
    ],
    18,
    L.MARBLE,
    marble
  )
  bowls(
    k,
    lx,
    lz,
    ly + 0.8,
    [
      [2.3, 1.9],
      [3.7, 1.15],
      [4.7, 0.65]
    ],
    hex('#c7bda9')
  )
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    const ex = lx + Math.cos(a) * 8.4
    const ez = lz + Math.sin(a) * 8.4
    k.m.lathe(
      ex,
      ly,
      ez,
      [
        [1.5, 0],
        [1.5, 0.6],
        [0.01, 0.62]
      ],
      10,
      L.MARBLE,
      marble
    )
    k.elephant(ex, ly + 0.6, ez, Math.atan2(lx - ex, lz - ez), 1.7, marble, { trunkUp: true })
  }
  if (k.fine)
    for (let i = 0; i < 46; i++) {
      // Lotus pads, with a flower on every fifth.
      const a = i * 2.4
      const r = 3 + ((i * 7) % 13) * 0.5
      const px = lx + Math.cos(a) * r
      const pz = lz + Math.sin(a) * r
      k.m.cap(
        ring(px, pz, 0.36 + (i % 3) * 0.12, 6, a),
        ly + 0.36 + (i % 4) * 0.01,
        L.LUSH,
        hex('#9cc07a')
      )
      if (i % 5 === 0)
        k.m.lathe(
          px,
          ly + 0.36,
          pz,
          [
            [0.05, 0],
            [0.2, 0.12],
            [0.24, 0.3],
            [0.12, 0.24]
          ],
          6,
          L.PAINT,
          hex('#e891b0')
        )
    }
  k.jet(lx, ly + 4.2, lz, 1.2, 2.2, 12)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    k.jet(lx + Math.cos(a) * 9.2, ly + 0.35, lz + Math.sin(a) * 9.2, 1.4, 0.4, 3)
  }
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    k.jet(
      149.2 + Math.cos(a) * 7.4,
      k.g(149.2, -2892.5) + 0.3,
      -2892.5 + Math.sin(a) * 7.4,
      2.2,
      0,
      0
    )
  }
  // The round pool on the south side, ringed by jets.
  const sx = 149.2
  const sz = -2892.5
  const sy = k.g(sx, sz)
  collar(k, sx, sz, 8.4, 9.6, sy - 1.5, sy + 0.5, k.fine ? 28 : 12, L.MARBLE, marble)
  k.m.cap(ring(sx, sz, 8.5, 24), sy + 0.3, L.POOL, hex('#4c9c96'))
  bowls(
    k,
    sx,
    sz,
    sy + 0.1,
    [
      [1.7, 1.5],
      [2.8, 0.8]
    ],
    hex('#5f8fa0')
  )
  // Garden wall and its street gate.
  const wall: Point[] = [
    [70, -3045],
    [322, -3043.5],
    [329, -2864],
    [70, -2868]
  ]
  for (let i = 0; i < 4; i++) {
    const f = new Line(...wall[i], ...wall[(i + 1) % 4])
    const n = Math.round(f.len / 18)
    for (let j = 0; j < n; j++) {
      const a = (f.len * j) / n
      const b = (f.len * (j + 1)) / n
      const mz = f.flat((a + b) / 2)[1]
      if (i === 1 && Math.abs(mz + 2942) < 9.5) continue
      const g = Math.min(k.g(...f.flat(a)), k.g(...f.flat(b)))
      k.bar(f, a, b, g - 1, g + 2.7, -0.35, 0, L.WHITE, white, false)
      k.bar(f, a, b, g + 2.7, g + 2.85, -0.45, 0.1, L.WHITE, hex('#c9584a'), false)
      k.block(f, a, b, g - 1, g + 2.8, -0.35, 0)
    }
  }
  const gx = 325.4
  const gy = k.g(gx, -2942)
  for (const e of [-1, 1]) {
    k.mass(
      rect(gx - 2.5, -2942 + (e > 0 ? 3.4 : -9.5), gx + 0.3, -2942 + (e > 0 ? 9.5 : -3.4)),
      gy - 1,
      [{ h: 5.2, win: { ...arches, sill: 1.3 }, band: true, eave: 0.6 }],
      o
    )
    k.chhatri(gx - 1.1, gy + 4.2, -2942 + e * 6.4, 1.2, 2, white, { solid: false })
  }
  for (const [x, z, kind, s] of [
    [100, -3020, TREE.neem, 1.3],
    [120, -2990, TREE.palm, 1.4],
    [90, -2960, TREE.banyan, 1.3],
    [100, -2900, TREE.neem, 1.3],
    [124, -2880, TREE.palm, 1.3],
    [132, -3030, TREE.palm, 1.4],
    [180, -3030, TREE.palm, 1.4],
    [186, -2990, TREE.ashoka, 1.1],
    [176, -2980, TREE.flower, 1.3],
    [136, -2984, TREE.flower, 1.3],
    [172, -2906, TREE.flower, 1.3],
    [180, -2880, TREE.palm, 1.4],
    [206, -2900, TREE.neem, 1.3],
    [210, -3010, TREE.neem, 1.3],
    [214, -2956, TREE.ashoka, 1.1],
    [214, -2930, TREE.ashoka, 1.1],
    [250, -2958, TREE.palm, 1.3],
    [250, -2926, TREE.palm, 1.3],
    [286, -2958, TREE.palm, 1.3],
    [286, -2926, TREE.palm, 1.3],
    [270, -3000, TREE.neem, 1.4],
    [270, -2890, TREE.banyan, 1.2]
  ])
    k.tree(kind, x, z, s)
  for (let i = 0; i < 6; i++)
    for (const e of [-1, 1]) k.hedge(214 + i * 18, -2942 + e * 4, 6.5, 0.5, 0.8)
}

/** Maharana Pratap on Chetak in bronze, on a stone pedestal in a round terrace above Fateh Sagar. */
export function motiMagri(k: Kit, w: World) {
  const x = -302
  const z = -2638
  const plan = ring(x, z, 15, 20)
  // The statue's platform and the plaza beside it share one level.
  const y = Math.max(k.high(plan), k.high(PLAZA)) + 0.15
  k.ghat(plan, y, k.low(grow(plan, 3)) - 0.2, L.PAVER, paving)
  for (let i = 0; i < 20; i++) {
    const f = new Line(...plan[i], ...plan[(i + 1) % 20])
    // The path from the car park arrives on the east side.
    if (i % 20 === 0 || i === 19) continue
    k.crown(f, 0, f.len, y, 'rail', hex('#e3d3b1'))
  }
  collar(k, x, z, 8.6, 9.4, y, y + 0.45, 28, L.MARBLE, marble)
  k.m.cap(ring(x, z, 8.6, 28), y + 0.3, L.POOL, water)
  const base = (h: number, d: number) => turned(x, z, h, d, 0)
  k.loft(
    base(4.6, 3),
    x,
    z,
    y,
    [
      [1.12, 0],
      [1.12, 0.6],
      [1, 0.8],
      [1, 1.2]
    ],
    L.MARBLE,
    hex('#e9e4d8')
  )
  k.loft(
    base(3.2, 1.8),
    x,
    z,
    y + 1.2,
    [
      [1.12, 0],
      [1.05, 0.3],
      [0.96, 0.5],
      [0.92, 3],
      [1.04, 3.3],
      [1.04, 3.6]
    ],
    L.WHITE,
    hex('#f7f4ec')
  )
  // The golden sun of Mewar on the end that faces the visitor.
  for (const e of [-1, 1]) {
    const f =
      e > 0
        ? new Line(x + 2.98, z - 1.2, x + 2.98, z + 1.2)
        : new Line(x - 2.98, z + 1.2, x - 2.98, z - 1.2)
    k.bar(f, 0.35, 2.05, y + 1.9, y + 4.1, 0, 0.07, L.PAINT, hex('#22201e'))
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      k.m.bar(
        f.at(1.2 + Math.cos(a) * 0.3, y + 3 + Math.sin(a) * 0.3, 0.12),
        f.at(1.2 + Math.cos(a) * 0.58, y + 3 + Math.sin(a) * 0.58, 0.1),
        0.05,
        TONE.brass
      )
    }
    k.bar(f, 0.88, 1.52, y + 2.68, y + 3.32, 0, 0.14, L.PAINT, TONE.brass)
  }
  k.s.prism(base(4.6, 3), y, y + 1.2)
  k.s.prism(base(3.2, 1.8), y + 1.2, y + 8)
  for (const f of [
    new Line(x - 3, z - 1.68, x + 3, z - 1.68),
    new Line(x + 3, z + 1.68, x - 3, z + 1.68)
  ]) {
    k.bar(f, 1.2, 4.8, y + 2.1, y + 4, 0, 0.08, L.PAINT, bronze)
    if (k.fine)
      for (let i = 0; i < 6; i++)
        figure(k, ...pt(f, 1.6 + i * 0.56, 0.14, y + 2.2), 1.5, shade(bronze, 1.2))
  }
  rider(k, x, y + 4.8, z, Math.PI / 2, 1.75)
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2
    k.lamp(x + Math.cos(a) * 13.4, z + Math.sin(a) * 13.4, 3.4, y)
  }
  // Trees stay off the plaza, the path to the ruins, and the view from the approach.
  for (const i of [1, 2, 3, 4, 6, 7, 8]) {
    const a = ((i + 1) / 11) * Math.PI * 2
    k.tree(
      i % 3 === 0 ? TREE.neem : i % 3 === 1 ? TREE.flower : TREE.ashoka,
      x + Math.cos(a) * 22,
      z + Math.sin(a) * 22,
      1.1
    )
  }
  motiPlaza(k, y)
  motiMahal(k)
  // The slope above the lake road is a wooded park. The paths and the ruin stay open.
  const r = random(5021)
  for (let i = 0; i < 46; i++) {
    const [tx, tz] = [-462 + r() * 84, -2745 + r() * 190]
    const kind = [TREE.neem, TREE.acacia, TREE.fig, TREE.bush][Math.floor(r() * 4)]
    if (w.shoreAt(tx, tz) > 24 && !w.nearestRoad(tx, tz, 6, () => true))
      k.tree(kind, tx, tz, 0.8 + r() * 0.5)
  }
}

const PLAZA = rect(-287.5, -2650, -253, -2630)

/** The chequered marble plaza east of the statue, with a white pavilion at its far end. */
function motiPlaza(k: Kit, y: number) {
  const [x0, z0, x1, z1] = [PLAZA[0][0], PLAZA[0][1], PLAZA[2][0], PLAZA[2][1]]
  k.ghat(PLAZA, y, k.low(grow(PLAZA, 2)) - 0.2, L.MARBLE, hex('#f1efea'))
  k.m.cap(rect(x0 + 1.2, z0 + 1.2, x1 - 1.2, z1 - 1.2), y + 0.012, L.MARBLE, hex('#6f7480'))
  k.m.cap(rect(x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5), y + 0.02, L.MARBLE, hex('#f6f5f1'))
  if (k.fine)
    for (let cx = x0 + 2.5; cx <= x1 - 2.4; cx += 2)
      for (let cz = z0 + 2.5; cz <= z1 - 2.4; cz += 2)
        k.m.cap(
          [
            [cx - 1, cz],
            [cx, cz - 1],
            [cx + 1, cz],
            [cx, cz + 1]
          ],
          y + 0.03,
          L.MARBLE,
          hex('#737a88')
        )
  // The pavilion: slim posts under a two-tier roof.
  const [px, pz] = [x1 - 5.5, (z0 + z1) / 2]
  k.m.prism(ring(px, pz, 4.3, 8, Math.PI / 8), y, y + 0.3, L.MARBLE, white)
  k.m.cap(ring(px, pz, 4.3, 8, Math.PI / 8), y + 0.3, L.MARBLE, white)
  k.s.prism(ring(px, pz, 4.3, 8, Math.PI / 8), y - 0.2, y + 0.3)
  for (const [qx, qz] of ring(px, pz, 3.7, 8, Math.PI / 8)) {
    k.m.tube(qx, y + 0.3, qz, 0.11, 0.11, 3.1, 6, L.PAINT, white)
    k.s.box(qx, y + 0.3, qz, 0.12, 3.1, 0.12, 1, 0)
  }
  k.m.lathe(
    px,
    y + 3.4,
    pz,
    [
      [0.01, -0.02],
      [5.1, 0],
      [5.1, 0.16],
      [2.5, 0.95],
      [2.5, 1.2],
      [2.9, 1.24],
      [2.9, 1.36],
      [0.2, 1.95],
      [0.01, 2.2]
    ],
    8,
    L.WHITE,
    hex('#f7f5ee'),
    0,
    Math.PI / 8
  )
  for (let x = x0 + 4; x < x1 - 9; x += 8)
    for (const z of [z0 + 0.7, z1 - 0.7]) k.lamp(x, z, 3.8, y)
  for (const [x, z] of [
    [x0 + 6, z0 - 3],
    [x0 + 18, z0 - 3],
    [x0 + 6, z1 + 3],
    [x0 + 18, z1 + 3],
    [x1 + 3, z0 + 3],
    [x1 + 3, z1 - 3]
  ])
    k.tree(TREE.flower, x, z, 0.9)
}

/** The ruin of Moti Mahal west of the statue, with the lawn and chairs of the evening show. */
function motiMahal(k: Kit) {
  const stone = hex('#b0a590')
  const lichen = hex('#8f8878')
  // Broken walls as [x0, z0, x1, z1, height]. The tallest stand at the back.
  const walls: [number, number, number, number, number][] = [
    [-360, -2651, -359, -2643, 7.6],
    [-360, -2643, -359, -2636, 5],
    [-361, -2637, -357, -2630, 9],
    [-360, -2630, -359, -2625, 4.2],
    [-359, -2651, -351, -2650, 5.4],
    [-351, -2651, -345, -2650, 3],
    [-359, -2626, -350, -2625, 4],
    [-346, -2650, -345, -2646, 6.2],
    [-346, -2644.4, -345, -2642.6, 3.6],
    [-346, -2639.4, -345, -2637, 3.9],
    [-346, -2635, -345, -2627, 6.6],
    [-359, -2638.5, -351, -2637.5, 5.8]
  ]
  for (const [i, [x0, z0, x1, z1, h]] of walls.entries()) {
    const g = k.low(rect(x0, z0, x1, z1)) - 0.6
    const top = k.g((x0 + x1) / 2, (z0 + z1) / 2) + h
    k.slab(rect(x0, z0, x1, z1), g, top, L.RUBBLE, i % 2 ? stone : lichen, L.RUBBLE)
    // A ragged crest where the upper courses have fallen.
    const along = x1 - x0 > z1 - z0
    const len = along ? x1 - x0 : z1 - z0
    for (const [k0, k1, up] of [
      [0.05 + (i % 3) * 0.08, 0.7 + (i % 2) * 0.2, 0.5],
      [0.12 + (i % 3) * 0.1, 0.58 + (i % 2) * 0.2, 1],
      [0.2 + (i % 4) * 0.1, 0.45 + (i % 3) * 0.1, 1.6],
      [0.26 + (i % 4) * 0.1, 0.36 + (i % 3) * 0.1, 2.3]
    ]) {
      const [a, b] = [k0 * len, k1 * len]
      const q = along ? rect(x0 + a, z0, x0 + b, z1) : rect(x0, z0 + a, x1, z0 + b)
      k.m.prism(q, top, top + up, L.RUBBLE, i % 2 ? lichen : stone)
      k.m.cap(q, top + up, L.RUBBLE, stone)
    }
  }
  // The red stone path from the statue, between clipped hedges, and the lawn of the show.
  const red = hex('#c98672')
  k.drape(rect(-340, -2652, -318, -2625), L.LUSH, lawn, 0.04)
  k.drape(rect(-345, -2642.4, -316, -2639.6), L.PAVER, red, 0.07)
  k.drape(rect(-345, -2646, -341, -2636), L.PAVER, red, 0.07)
  for (const z of [-2643.2, -2638.8])
    for (let x = -338; x < -318; x += 6.5) k.hedge(x, z, 2.6, 0.35, 0.7)
  if (k.fine)
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 11; c++) {
        const [x, z] = [-336.5 + r * 1.3, -2636.2 + c * 0.75]
        const y = k.g(x, z)
        k.m.box(x, y + 0.42, z, 0.24, 0.05, 0.26, 1, 0, L.PAINT, hex('#2d2d30'), 1, true, true)
        k.m.box(x + 0.22, y + 0.47, z, 0.03, 0.5, 0.26, 1, 0, L.PAINT, hex('#2d2d30'), 1)
        k.m.box(x - 0.18, y, z, 0.02, 0.42, 0.24, 1, 0, L.PAINT, TONE.iron, 1, false)
      }
  k.s.box(-334.5, k.g(-334.5, -2632.5) - 0.2, -2632.5, 2.5, 0.75, 4.3, 1, 0)
  k.tree(TREE.neem, -363, -2646, 1.2)
  k.tree(TREE.neem, -352, -2621, 1.1)
  k.tree(TREE.fig, -349, -2655, 1)
  k.tree(TREE.bush, -353, -2644, 0.9)
  k.tree(TREE.flower, -343, -2648.5, 0.8)
  k.tree(TREE.flower, -343, -2633, 0.8)
}

const pt = (f: Line, s: number, o: number, y: number): [number, number, number] => {
  const [x, z] = f.flat(s, o)
  return [x, y, z]
}

/** A bronze warrior with a lance on a striding horse, facing heading h. k1 is the scale over life size. */
function rider(k: Kit, x: number, y: number, z: number, h: number, s: number, manned = true) {
  const fx = Math.sin(h)
  const fz = Math.cos(h)
  const at = (a: number, b: number, c: number, r: number): [number, number, number, number] => [
    x + (fx * a + fz * b) * s,
    y + c * s,
    z + (fz * a - fx * b) * s,
    r * s
  ]
  const tone = hex('#4a443a')
  const dark = hex('#37322b')
  const limb = (p: [number, number, number, number][], seg = 8, c = tone, sq = 1) =>
    k.limb(p, c, seg, L.PAINT, sq)
  // Barrel, chest, and rump.
  limb(
    [
      at(-0.92, 0, 1.3, 0.05),
      at(-0.8, 0, 1.32, 0.3),
      at(-0.5, 0, 1.33, 0.36),
      at(0, 0, 1.27, 0.34),
      at(0.45, 0, 1.3, 0.36),
      at(0.72, 0, 1.36, 0.28),
      at(0.82, 0, 1.4, 0.1)
    ],
    12,
    tone,
    0.85
  )
  // Neck, head, and muzzle.
  limb(
    [
      at(0.5, 0, 1.35, 0.3),
      at(0.75, 0, 1.65, 0.23),
      at(0.95, 0, 1.95, 0.17),
      at(1.02, 0, 2.15, 0.14)
    ],
    9,
    tone,
    0.7
  )
  limb(
    [
      at(0.9, 0, 2.2, 0.06),
      at(1.02, 0, 2.18, 0.15),
      at(1.2, 0, 2.02, 0.12),
      at(1.38, 0, 1.82, 0.08),
      at(1.44, 0, 1.75, 0.05)
    ],
    8,
    tone,
    0.8
  )
  // The cloth trunk Chetak wore in battle, to look like a small elephant.
  limb(
    [
      at(1.36, 0, 1.86, 0.07),
      at(1.5, 0, 1.66, 0.06),
      at(1.52, 0, 1.42, 0.05),
      at(1.6, 0, 1.3, 0.03)
    ],
    6
  )
  for (const b of [-1, 1]) limb([at(0.95, b * 0.07, 2.26, 0.04), at(0.97, b * 0.1, 2.42, 0.01)], 4)
  limb([at(0.55, 0, 1.75, 0.03), at(0.75, 0, 2.0, 0.08), at(0.92, 0, 2.25, 0.05)], 5, dark, 0.5)
  // Legs: the near fore is raised in mid-stride.
  const leg = (a: number, b: number, knee: [number, number], foot: [number, number], r = 0.15) =>
    limb(
      [
        at(a, b, 1.2, r * 1.25),
        at(knee[0], b, knee[1], r * 0.62),
        at(foot[0], b, foot[1] + 0.12, r * 0.42),
        at(foot[0] + 0.05, b, foot[1], r * 0.6)
      ],
      7
    )
  leg(0.58, 0.17, [0.95, 0.95], [0.82, 0.5])
  leg(0.52, -0.17, [0.5, 0.6], [0.46, 0])
  leg(-0.68, 0.18, [-0.85, 0.62], [-0.72, 0], 0.18)
  leg(-0.62, -0.18, [-0.6, 0.62], [-0.92, 0], 0.18)
  limb(
    [
      at(-0.88, 0, 1.5, 0.05),
      at(-1.08, 0, 1.3, 0.09),
      at(-1.12, 0, 0.9, 0.1),
      at(-1.05, 0, 0.5, 0.03)
    ],
    6,
    dark
  )
  // Saddle cloth.
  limb(
    [
      at(-0.45, 0, 1.33, 0.3),
      at(-0.4, 0, 1.34, 0.39),
      at(0.3, 0, 1.32, 0.38),
      at(0.36, 0, 1.32, 0.3)
    ],
    12,
    dark,
    0.86
  )
  if (!manned) return
  // Rider: coat, chest, head, helmet, and moustached profile.
  limb(
    [
      at(-0.06, 0, 1.55, 0.2),
      at(-0.05, 0, 1.75, 0.23),
      at(-0.03, 0, 2.05, 0.24),
      at(-0.01, 0, 2.3, 0.23),
      at(0, 0, 2.42, 0.1),
      at(0.01, 0, 2.48, 0.08)
    ],
    10,
    tone,
    1.1
  )
  limb(
    [
      at(0.02, 0, 2.46, 0.04),
      at(0.03, 0, 2.55, 0.11),
      at(0.02, 0, 2.66, 0.13),
      at(0.01, 0, 2.76, 0.12),
      at(0, 0, 2.86, 0.06),
      at(0, 0, 3.02, 0.01)
    ],
    8,
    dark
  )
  limb([at(-0.06, 0, 2.62, 0.13), at(-0.16, 0, 2.45, 0.12), at(-0.18, 0, 2.3, 0.05)], 6, dark)
  for (const b of [-1, 1])
    limb(
      [
        at(0, b * 0.2, 1.52, 0.14),
        at(0.28, b * 0.4, 1.3, 0.11),
        at(0.22, b * 0.42, 0.95, 0.08),
        at(0.34, b * 0.42, 0.86, 0.05)
      ],
      7
    )
  limb(
    [
      at(0, -0.24, 2.3, 0.1),
      at(0.05, -0.42, 2.05, 0.08),
      at(0.32, -0.4, 1.92, 0.06),
      at(0.4, -0.38, 1.94, 0.05)
    ],
    6
  )
  limb([at(0, 0.24, 2.3, 0.1), at(0, 0.38, 2.02, 0.08), at(0.34, 0.2, 1.8, 0.06)], 6)
  // Lance and shield.
  limb(
    [
      at(-1.15, -0.42, 1.2, 0.02),
      at(0.4, -0.4, 1.96, 0.024),
      at(1.75, -0.38, 2.62, 0.02),
      at(1.8, -0.38, 2.64, 0.05),
      at(2.1, -0.38, 2.79, 0.005)
    ],
    5,
    dark
  )
  const [sx, sy, sz] = at(-0.16, 0.36, 2.1, 0)
  k.limb(
    [
      [sx, sy, sz, 0.02],
      [sx + fz * 0.05 * s, sy, sz - fx * 0.05 * s, 0.3 * s],
      [sx + fz * 0.14 * s, sy, sz - fx * 0.14 * s, 0.02]
    ],
    dark,
    10,
    L.PAINT
  )
}

/** Shilpgram: round mud huts with painted walls and cone roofs, a tiered open theatre, and craft stalls. */
export function shilpgram(k: Kit) {
  const mud = ['#b5703f', '#c98a52', '#a86238', '#d8b183'].map(hex)
  const lime = hex('#f3ead8')
  const hutAt = (x: number, z: number, r: number, i: number, door: number) => {
    const y = k.g(x, z)
    const n = k.fine ? 18 : 9
    k.slab(ring(x, z, r + 0.7, n), y - 1, y + 0.3, L.PLASTER_WORN, mud[3])
    k.m.lathe(
      x,
      y + 0.3,
      z,
      [
        [r, 0],
        [r, 2.3]
      ],
      n,
      L.PLASTER_WORN,
      mud[i % 3]
    )
    k.s.prism(ring(x, z, r, 10), y, y + 2.8)
    // White painted bands and lozenges run round the wall.
    for (const [h, t] of [
      [0.42, 0.1],
      [1.95, 0.08],
      [2.25, 0.12]
    ])
      k.m.lathe(
        x,
        y + h,
        z,
        [
          [r + 0.02, 0],
          [r + 0.02, t]
        ],
        n,
        L.PLASTER,
        lime
      )
    if (k.fine)
      for (let q = 0; q < 14; q++) {
        const a = (q / 14) * Math.PI * 2
        const f = new Line(
          x + Math.cos(a + 0.11) * r,
          z + Math.sin(a + 0.11) * r,
          x + Math.cos(a - 0.11) * r,
          z + Math.sin(a - 0.11) * r
        )
        k.panel(
          f,
          f.len * 0.2,
          f.len * 0.8,
          y + 0.8,
          y + 1.7,
          0.06,
          q % 2 ? L.CLOTHS : L.LATTICE,
          lime
        )
      }
    const [dx, dz] = [Math.cos(door), Math.sin(door)]
    k.m.box(x + dx * r, y + 0.3, z + dz * r, 0.62, 1.85, 0.12, -dz, dx, L.WOOD, hex('#6b4326'))
    k.m.lathe(
      x,
      y + 2.35,
      z,
      [
        [r + 0.75, 0],
        [r * 0.55, r * 0.62],
        [0.05, r * 1.15]
      ],
      n,
      L.DIRT,
      hex('#d9bd7c'),
      0.05
    )
    k.m.tube(x, y + 2.3 + r * 1.12, z, 0.16, 0.05, 0.5, 6, L.PAINT, lime)
  }
  const [cx, cz] = [-2034, -4064]
  const spots: [number, number, number][] = [
    [-26, -14, 3.2],
    [-17, -22, 2.7],
    [-34, -4, 2.8],
    [-24, 4, 3.4],
    [22, -20, 3],
    [31, -11, 3.4],
    [28, 3, 2.8],
    [16, -29, 2.6]
  ]
  spots.forEach(([u, v, r], i) => {
    hutAt(cx + u, cz + v, r, i, Math.atan2(-v, -u))
  })
  // The theatre: a round mud stage inside three rings of steps.
  const y = k.g(cx, cz) + 0.02
  k.slab(ring(cx, cz, 5.5, 20), y - 1.5, y + 0.36, L.PLASTER_WORN, mud[1])
  k.m.cap(ring(cx, cz, 3.4, 20), y + 0.38, L.PLASTER, lime)
  k.m.cap(ring(cx, cz, 3.1, 20), y + 0.4, L.PLASTER_WORN, mud[0])
  const n = k.fine ? 22 : 10
  for (let t = 0; t < 3; t++) {
    const [r0, r1] = [10 + t * 1.3, 11.3 + t * 1.3]
    // The seats leave the side of the entrance open.
    for (let i = 0; i < n; i++) {
      const [a, b] = [
        0.75 + ((i / n) * (Math.PI * 2 - 2.4) + Math.PI / 2),
        0.75 + (((i + 1) / n) * (Math.PI * 2 - 2.4) + Math.PI / 2)
      ]
      const p = (g: number, r: number): Point => [cx + Math.cos(g) * r, cz + Math.sin(g) * r]
      k.slab(
        [p(a, r0), p(a, r1), p(b, r1), p(b, r0)],
        y - 1.5,
        y + 0.36 + t * 0.36,
        L.PLASTER_WORN,
        mud[(t + 1) % 3]
      )
    }
  }
  // The gate stands on two mud piers with a painted lintel.
  const f = new Line(cx + 4.5, cz + 30, cx - 4.5, cz + 30)
  const gy = k.g(cx, cz + 30)
  for (const s of [0, 8]) {
    k.bar(f, s, s + 1, gy - 0.5, gy + 4.2, -0.8, 0.2, L.PLASTER_WORN, mud[0])
    k.block(f, s, s + 1, gy, gy + 4.2, -0.8, 0.2)
  }
  k.bar(f, -0.6, 9.6, gy + 4.2, gy + 5.2, -0.9, 0.3, L.PLASTER_WORN, mud[2])
  k.bar(f, -0.4, 9.4, gy + 4.55, gy + 4.85, 0.3, 0.33, L.LATTICE, lime)
  for (let i = 0; i < 6; i++) {
    const [x, z] = [cx + (i % 2 ? 7.5 : -7.5), cz + 14 + Math.floor(i / 2) * 5]
    stall(k, { x, y: k.g(x, z), z, dx: 0, dz: i % 2 ? -1 : 1 }, i)
  }
  for (const [u, v, s] of [
    [-38, -20, 1.2],
    [38, -24, 1.3],
    [0, -34, 1.3],
    [-40, 14, 1.1],
    [40, 16, 1.1]
  ])
    k.tree(TREE.neem, cx + u, cz + v, s)
}

/** Nehru Park: a palm garden in Fateh Sagar with white domed kiosks at the water's edge. */
export function nehruPark(k: Kit, w: World) {
  const level = w.waterLevel(-900, -2200)
  const base = quay(w, w.h.landmarks['Nerhu Island Park'], -1026, -2197, 60, 24)
  const y = Math.max(k.high(base), level + 2.65) + 0.1
  const wall = hex('#e6dfce')
  k.m.prism(base, level - 5, y, L.WHITE, wall, 1 / 4)
  k.m.cap(base, y, L.PAVER, paving, 1 / 4)
  k.s.prism(base, level - 5, y)
  const pier: Point = [-958, -2221]
  for (let i = 0; i < base.length; i++) {
    const f = new Line(...base[i], ...base[(i + 1) % base.length])
    const [mx, mz] = f.flat(f.len / 2)
    if (Math.hypot(mx - pier[0], mz - pier[1]) < 9) continue
    k.crown(f, 0, f.len, y, 'rail', white)
  }
  const p = new Plan(-1026, -2197, -0.3)
  // Grass covers the island inside a paved walk.
  const green = base.map(([x, z]): Point => {
    const d = Math.hypot(x + 1026, z + 2197)
    return [x - ((x + 1026) / d) * 4.5, z - ((z + 2197) / d) * 4.5]
  })
  k.m.cap(green, y + 0.03, L.LUSH, hex('#c6d79a'))
  for (let i = 0; i < green.length; i += 2) {
    const [gx, gz] = green[i]
    k.tree(i % 3 ? TREE.palm : TREE.neem, gx + (gx > -1026 ? -2 : 2), gz, 1.2, y)
  }
  // Four lawns around the lily pool.
  for (const [u0, v0, u1, v1] of [
    [-34, -80, -3, -24],
    [3, -80, 34, -24],
    [-34, 24, -3, 80],
    [3, 24, 34, 80],
    [-38, -18, -20, 18],
    [20, -18, 38, 18]
  ]) {
    const q = p.rect(u0, v0, u1, v1)
    k.m.prism(q, y, y + 0.14, L.MARBLE, marble)
    k.m.cap(q, y + 0.14, L.LUSH, lawn)
    k.s.prism(q, y, y + 0.14)
    for (let i = 0; i < 6; i++) {
      const [tx, tz] = p.at(u0 + (i % 2 ? 0.2 : 0.8) * (u1 - u0), v0 + ((i + 0.5) / 6) * (v1 - v0))
      k.tree(i % 3 === 2 ? TREE.flower : TREE.palm, tx, tz, i % 3 === 2 ? 1.2 : 1.35, y + 0.1)
    }
  }
  collar(k, -1026, -2197, 12, 13, y, y + 0.5, k.fine ? 32 : 14, L.MARBLE, marble)
  k.m.cap(ring(-1026, -2197, 12, 28), y + 0.3, L.POOL, water)
  bowls(
    k,
    -1026,
    -2197,
    y + 0.2,
    [
      [1.8, 2.4],
      [3.2, 1.3],
      [4.2, 0.7]
    ],
    marble
  )
  // Kiosks where the outline has its bays.
  const seen: Point[] = []
  for (const [x, z] of [
    [-1006, -2090],
    [-1100, -2119],
    [-1084, -2183],
    [-1061, -2250],
    [-1040, -2310],
    [-985, -2317],
    [-946, -2280],
    [-958, -2250],
    [-988, -2155],
    [-1046, -2084]
  ]) {
    const q = base.reduce((a, b) =>
      Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a
    )
    if (seen.some(s => Math.hypot(s[0] - q[0], s[1] - q[1]) < 8)) continue
    seen.push(q)
    const d = Math.hypot(q[0] + 1026, q[1] + 2197)
    const ox = q[0] + ((q[0] + 1026) / d) * 0.6
    const oz = q[1] + ((q[1] + 2197) / d) * 0.6
    k.slab(ring(ox, oz, 3.1, 8, Math.PI / 8), level - 5, y + 0.3, L.MARBLE, marble, L.WHITE, wall)
    k.chhatri(ox, y + 0.3, oz, 2.3, 3, white, { sides: 8, dome: white, plinth: 0.2 })
  }
  // The restaurant hall in the south half and landing steps on the east side.
  const hall = p.at(0, 52)
  pavilion(k, hall[0], hall[1], 2.6, 14, -0.3, y, white)
  const e = base.reduce((a, b) =>
    Math.hypot(b[0] - pier[0], b[1] - pier[1]) < Math.hypot(a[0] - pier[0], a[1] - pier[1]) ? b : a
  )
  const f = new Line(e[0] - 1.2, e[1] - 5, e[0] + 1.2, e[1] + 4)
  const out = f.dz > 0 ? f : f.flip()
  k.stairs(out, 0, out.len, (y - level) * 1.9 + 1, level - 0.5, -0.5, y, marble, L.MARBLE, 3)
}

/** The lake observatory: a white three-storey drum under a ribbed silver dome, with a smaller dome beside it. */
export function solarObservatory(k: Kit, w: World) {
  const level = w.waterLevel(-900, -3105)
  const cx = -955
  const cz = -3106
  const base = quay(w, w.h.landmarks['Solar Observatory'], cx, cz, 32, 18)
  const y = Math.max(k.high(base), level + 2) + 0.1
  const wall = hex('#d9dde0')
  k.ghat(base, y, level - 1.4, L.RUBBLE, hex('#b9ac94'), 0.3)
  k.m.cap(base, y + 0.01, L.PAVER, paving, 1 / 4)
  const steel = hex('#b9c2c8')
  const block = turned(cx, cz, 13, 8, 0.78)
  const y1 = k.mass(block, y - 0.1, [{ h: 1.6, band: true }], {
    tone: wall,
    crown: 'rail',
    trim: white
  })
  k.stairs(new Line(...block[1], ...block[2]), 5.6, 9.6, 3, y, 0, y1, marble)
  const win: Win = { w: 1.2, h: 2, sill: 0.8, gap: 3, kind: 'cusp', fill: 'glass' }
  const t = k.tower(
    cx + 1,
    cz + 1,
    5.4,
    y1 - 0.1,
    [
      { h: 3.8, win, band: true },
      { h: 3.8, win, band: true },
      { h: 3.8, win, band: true }
    ],
    { sides: 12, dome: null, tone: wall, trim: white }
  )
  silver(k, cx + 1, t, cz + 1, 5.2, steel)
  const p = new Plan(cx, cz, 0.78)
  const [sx, sz] = p.at(-9.4, 0)
  k.m.lathe(
    sx,
    y1,
    sz,
    [
      [2.6, 0],
      [2.6, 1.6]
    ],
    14,
    L.WHITE,
    wall
  )
  k.s.prism(ring(sx, sz, 2.6, 8), y1, y1 + 3)
  silver(k, sx, y1 + 1.6, sz, 2.6, steel)
  k.mass(
    p.rect(6.6, -5, 12, 5),
    y1 - 0.05,
    [
      { h: 3.6, win: { ...win, kind: 'rect' }, band: true },
      { h: 2.6, win: { ...win, h: 1.2, kind: 'rect' }, band: true }
    ],
    { tone: wall, crown: 'rail', trim: white }
  )
  for (const [u, v] of [
    [-3, 10.5],
    [4, -10.5],
    [9, 10],
    [-12, -8]
  ]) {
    const [x, z] = p.at(u, v)
    if (w.shoreAt(x, z) > -6) k.tree(TREE.palm, x, z, 1.3, y)
  }
}

function silver(k: Kit, x: number, y: number, z: number, r: number, tone: Rgb) {
  k.m.lathe(
    x,
    y,
    z,
    [
      [r * 1.02, 0],
      [r * 1.02, r * 0.18],
      [r * 0.99, r * 0.42],
      [r * 0.86, r * 0.7],
      [r * 0.6, r * 0.96],
      [r * 0.3, r * 1.12],
      [0.001, r * 1.17]
    ],
    k.fine ? 24 : 12,
    L.TIN,
    tone
  )
  // The slit that opens for the telescope.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 1.5 + 0.12
    const b = ((i + 1) / 6) * 1.5 + 0.12
    const q = (t: number, e: number): [number, number, number] => [
      x + Math.cos(t) * r * 1.05,
      y + r * 0.18 + Math.sin(t) * r * 1.02,
      z + e * r * 0.16
    ]
    k.face(q(a, -1), q(a, 1), q(b, 1), q(b, -1), [1, 1, 0], L.PAINT, hex('#6d757a'))
  }
}

/** Chetak Circle: the horse of Haldighati in dark bronze on a tall plinth, in a ring of lawn and jets. */
export function chetakCircle(k: Kit) {
  const [x, z] = [676, -1617]
  const r = 12.4
  const y = k.g(x, z) + 0.05
  const kerb = ring(x, z, r, k.fine ? 32 : 16)
  k.slab(kerb, y - 1, y + 0.35, L.LUSH, lawn, L.MARBLE, white)
  for (let i = 0; i < kerb.length; i++) {
    const f = new Line(...kerb[(i + 1) % kerb.length], ...kerb[i]).flip()
    k.bar(f, 0, f.len, y + 0.3, y + 0.5, -0.35, 0, L.MARBLE, marble)
  }
  k.slab(ring(x, z, 6, 16), y, y + 0.75, L.POOL, hex('#4c9c96'), L.MARBLE, marble)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    k.jet(x + Math.cos(a) * 5, y + 0.75, z + Math.sin(a) * 5, 1.7, 0.7, 4)
  }
  const h = 1.1
  const block = (hx: number, hz: number) => turned(x, z, hz, hx, Math.PI / 2 - h)
  k.slab(block(2.3, 1.5), y, y + 1.5, L.MARBLE, marble)
  k.slab(block(1.9, 1.15), y, y + 4.2, L.MARBLE, white)
  k.slab(block(2.1, 1.35), y + 4, y + 4.4, L.MARBLE, marble)
  rider(k, x, y + 4.4, z, h, 1.7, false)
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2
    k.tree(TREE.flower, x + Math.cos(a) * 9.6, z + Math.sin(a) * 9.6, 0.7, y + 0.3)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2
    k.lamp(x + Math.cos(a) * 11, z + Math.sin(a) * 11, 4, y + 0.3)
  }
}

/** The dam promenade of Fateh Sagar: paving, a teal railing over the lake, blue sluice gates with a stepped spillway, and snack stalls. */
function pal(k: Kit, w: World) {
  const f = new Line(-546, -3408, -408.3, -2893)
  const level = w.waterLevel(-560, -3200)
  const y = level + 1.5
  const teal = hex('#2f7f86')
  const stone = hex('#ddd0b3')
  const mid = 262
  k.drape(
    [f.flat(2, -4.6), f.flat(f.len - 2, -4.6), f.flat(f.len - 2, 7), f.flat(2, 7)],
    L.PAVER,
    paving,
    0.05,
    1 / 4
  )
  // The lake lies at negative offsets.
  const lake = -5
  k.bar(f, 0, f.len, level - 4, y + 0.3, lake - 0.5, lake + 0.3, L.ASHLAR, stone)
  k.block(f, 0, f.len, level - 4, y + 1.2, lake - 0.35, lake + 0.05)
  const step = k.fine ? 3 : 12
  for (let s = 0; s + step <= f.len; s += step) {
    if (s > mid - 10 && s < mid + 8) continue
    k.bar(f, s - 0.16, s + 0.16, y + 0.3, y + 1.35, lake - 0.3, lake, L.WHITE, white)
    if (k.fine) {
      for (const h of [0.5, 1.2])
        k.m.bar(f.at(s, y + h, lake - 0.15), f.at(s + step, y + h, lake - 0.15), 0.035, teal)
      // Crossed bars with a ring where they meet.
      k.m.bar(f.at(s, y + 0.5, lake - 0.15), f.at(s + step, y + 1.2, lake - 0.15), 0.022, teal)
      k.m.bar(f.at(s, y + 1.2, lake - 0.15), f.at(s + step, y + 0.5, lake - 0.15), 0.022, teal)
    } else k.bar(f, s, s + step, y + 1.1, y + 1.2, lake - 0.2, lake - 0.1, L.PAINT, teal)
  }
  for (let s = 14; s < f.len; s += 24) {
    const [x, , z] = f.at(s, 0, -4)
    ornate(k, x, y - 0.1, z, f.dx, f.dz, teal)
  }
  for (const s of [60, 150, 370, 460]) {
    const [px, pz] = f.flat(s, lake - 2.6)
    k.slab(ring(px, pz, 2.9, 8), level - 5, y + 0.3, L.PAVER, paving, L.ASHLAR, stone)
    k.chhatri(px, y + 0.3, pz, 1.9, 2.8, white, { sides: 8, dome: white })
  }
  // Sluice: five blue gates between piers, their winding gear on a gantry above.
  const blue = hex('#2f6fae')
  const [a, b] = [mid - 9, mid + 7]
  k.bar(f, a, b, level - 5, y + 0.5, lake - 4, lake, L.ASHLAR, stone)
  k.block(f, a, b, level - 5, y + 0.5, lake - 4, lake)
  for (let i = 0; i <= 5; i++) {
    const s = a + 0.4 + ((b - a - 0.8) * i) / 5
    k.bar(f, s - 0.35, s + 0.35, level - 5, y + 3.6, lake - 5, lake - 3.6, L.ASHLAR, stone)
    if (i === 5) break
    const e = s + (b - a - 0.8) / 5
    k.bar(f, s + 0.35, e - 0.35, level - 1.5, y + 1.6, lake - 4.6, lake - 4.4, L.TIN, blue)
    k.m.bar(
      f.at((s + e) / 2 - 0.5, y + 1.6, lake - 4.5),
      f.at((s + e) / 2 - 0.5, y + 4.4, lake - 4.5),
      0.05,
      blue
    )
    k.m.bar(
      f.at((s + e) / 2 + 0.5, y + 1.6, lake - 4.5),
      f.at((s + e) / 2 + 0.5, y + 4.4, lake - 4.5),
      0.05,
      blue
    )
    k.bar(
      f,
      (s + e) / 2 - 0.45,
      (s + e) / 2 + 0.45,
      y + 3.9,
      y + 4.7,
      lake - 4.8,
      lake - 4,
      L.PAINT,
      blue
    )
  }
  k.bar(f, a, b, y + 3.6, y + 3.9, lake - 5, lake - 3.6, L.CONCRETE, hex('#d8d2c4'))
  // The spillway falls away from the lake in broad white steps with water over them.
  for (let i = 0; i < 5; i++) {
    const o = 8 + i * 1.6
    const h = y - 0.1 + 1.5 - i * 0.32
    k.bar(f, a + 1, b - 1, y - 2, h, o, o + 1.6, L.PLASTER_WORN, white)
    k.bar(f, a + 2, b - 2, y - 2, h + 0.03, o + 0.04, o + 1.66, L.POOL, hex('#cfe6ea'))
  }
  k.block(f, a + 1, b - 1, y - 2, y + 1.2, 8, 15)
  for (const s of [a + 0.6, b - 0.6])
    k.bar(f, s - 0.4, s + 0.4, y - 2, y + 2, 7.6, 16.5, L.ASHLAR, stone)
  for (let i = 0; i < 14; i++) {
    const s = i < 9 ? 14 + i * 5.2 : 330 + (i - 9) * 5.4
    const [x, z] = f.flat(s, 9.4)
    // Stalls turn their counters to the promenade and the water.
    stall(k, { x, y: k.g(x, z), z, dx: -f.dx, dz: -f.dz }, i)
  }
  for (let s = 26; s < f.len; s += 38)
    if (Math.abs(s - mid) > 24) k.tree(TREE.neem, ...f.flat(s, 14), 1.1)
}

/** Ornate lamps, viewing platforms, and domed kiosks along the Fateh Sagar embankment. */
export function bund(k: Kit, t: Tiler) {
  const { w, ground } = t
  const o = { x: 0, z: 0, dx: 0, dz: 0 }
  const teal = hex('#2f6f73')
  pal(k, w)
  let n = 0
  for (const e of w.edgesIn(-660, -3420, -220, -1900)) {
    const name = w.h.names[w.edgeName[e]]
    if (name !== 'Fateh Sagar Road' || w.edgeLen[e] < 60) continue
    for (let s = 12; s < w.edgeLen[e] - 6; s += 22) {
      w.along(e, s, o)
      const side =
        w.shoreAt(o.x - o.dz * 9, o.z + o.dx * 9) < w.shoreAt(o.x + o.dz * 9, o.z - o.dx * 9)
          ? 1
          : -1
      const d = w.edgeWidth[e] / 2 + 0.75
      const x = o.x - o.dz * d * side
      const z = o.z + o.dx * d * side
      const y = ground.roadY(e, o.x, o.z, s)
      const level = w.waterLevel(x, z)
      const over = w.shoreAt(x, z) < 6 && level > -1e6
      n++
      if (n % 7 === 3 && over) {
        const px = x - o.dz * 2.4 * side
        const pz = z + o.dx * 2.4 * side
        k.slab(ring(px, pz, 2.9, 8), level - 5, y + 0.15, L.PAVER, paving, L.ASHLAR, hex('#ddd0b3'))
        k.chhatri(px, y + 0.15, pz, 1.9, 2.8, white, { sides: 8, dome: white })
        continue
      }
      k.m.box(x, y - 1.4, z, 0.3, 2.4, 0.3, o.dx, o.dz, L.ASHLAR, hex('#ddd0b3'))
      // A low stone parapet with a teal rail runs between the lamps.
      if (w.shoreAt(x, z) < 22)
        for (let q = 0; q < 22; q += 5.5) {
          w.along(e, Math.min(w.edgeLen[e] - 1, s + q), o)
          const a: Point = [o.x - o.dz * d * side, o.z + o.dx * d * side]
          w.along(e, Math.min(w.edgeLen[e] - 1, s + q + 5.3), o)
          const b: Point = [o.x - o.dz * d * side, o.z + o.dx * d * side]
          const l = Math.hypot(b[0] - a[0], b[1] - a[1])
          if (l < 2) continue
          const g = Math.min(k.g(...a), k.g(...b))
          const [cx, cz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
          const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
          k.m.box(cx, g - 0.5, cz, l / 2, 1, 0.2, ux, uz, L.ASHLAR, hex('#ddd0b3'))
          // Solid up to the top rail. The round belly of a horse slides over the edge of a lower wall.
          k.s.box(cx, g - 0.5, cz, l / 2, 1.6, 0.2, ux, uz)
          for (const h of [0.75, 1]) k.m.bar([a[0], g + h, a[1]], [b[0], g + h, b[1]], 0.03, teal)
          for (const p of [a, b]) k.m.bar([p[0], g + 0.4, p[1]], [p[0], g + 1.02, p[1]], 0.03, teal)
        }
      w.along(e, s, o)
      ornate(k, x, y + 1, z, o.dx, o.dz, teal)
    }
  }
}

/** A two-armed cast-iron street lamp. */
function ornate(k: Kit, x: number, y: number, z: number, dx: number, dz: number, tone: Rgb) {
  k.lamps.push(x, y + 3, z)
  k.m.lathe(
    x,
    y,
    z,
    [
      [0.2, 0],
      [0.16, 0.5],
      [0.08, 0.8],
      [0.06, 3.4],
      [0.1, 3.5],
      [0.001, 4]
    ],
    6,
    L.PAINT,
    tone
  )
  for (const e of [-1, 1]) {
    k.m.bar([x, y + 2.7, z], [x + dx * 0.5 * e, y + 3.2, z + dz * 0.5 * e], 0.03, tone)
    k.m.bar(
      [x + dx * 0.5 * e, y + 3.2, z + dz * 0.5 * e],
      [x + dx * 0.85 * e, y + 3.1, z + dz * 0.85 * e],
      0.03,
      tone
    )
    k.m.lathe(
      x + dx * 0.85 * e,
      y + 2.5,
      z + dz * 0.85 * e,
      [
        [0.1, 0],
        [0.2, 0.36],
        [0.23, 0.42],
        [0.001, 0.62]
      ],
      6,
      L.PAINT,
      hex('#f6ecca')
    )
  }
}

/** A glass-fronted shopping mall with a curved corner entrance. */
export function mall(k: Kit, w: World) {
  const p = outward(w.h.landmarks['Celebration Mall'])
  const y = k.low(p) - 0.6
  const sand = hex('#dcc6a0')
  const top = k.mass(
    p,
    y,
    [
      { h: 1.2, tone: hex('#8c7f70') },
      {
        h: 5,
        win: { w: 4.2, h: 3.9, sill: 0.1, gap: 5.6, kind: 'rect', fill: 'glass', depth: 0.6 },
        band: true
      },
      {
        h: 4.6,
        win: { w: 3.6, h: 1.9, sill: 1.6, gap: 8, kind: 'rect', fill: 'glass' },
        band: true
      },
      { h: 4.6, band: true },
      {
        h: 4.2,
        win: { w: 3.6, h: 1.7, sill: 1.4, gap: 8, kind: 'rect', fill: 'glass' },
        band: true
      }
    ],
    { tone: sand, trim: pale, crown: 'plain' }
  )
  // Glass drum over the west entrance.
  const [x, z] = [1857, -4010]
  k.m.lathe(
    x,
    y,
    z,
    [
      [13, 0],
      [13, 22]
    ],
    k.fine ? 28 : 12,
    L.OF_GLASS,
    hex('#c4dbe2')
  )
  k.m.lathe(
    x,
    y + 22,
    z,
    [
      [13.6, 0],
      [13.6, 1],
      [0.01, 1.4]
    ],
    k.fine ? 28 : 12,
    L.WHITE,
    pale
  )
  k.s.prism(ring(x, z, 13, 14), y, y + 23)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    k.m.box(
      x + Math.cos(a) * 13.1,
      y,
      z + Math.sin(a) * 13.1,
      0.16,
      22,
      0.16,
      1,
      0,
      L.PAINT,
      pale,
      1,
      false
    )
  }
  const f = p.map((q, i) => new Line(...q, ...p[(i + 1) % p.length]))
  for (const e of f)
    if (e.len > 70)
      for (let i = 0; i < 4; i++)
        k.bar(
          e,
          8 + i * 17,
          20 + i * 17,
          y + 11.4,
          y + 15.2,
          0,
          0.3,
          L.PAINT,
          [hex('#c2333c'), hex('#e0a92e'), hex('#2f7fa8'), hex('#5b8a3c')][i]
        )
  for (const [u, v, h] of [
    [1910, -4010, 3],
    [1960, -4000, 3],
    [1930, -3980, 2.4]
  ])
    k.mass(rect(u, v, u + 14, v + 9), top, [{ h, band: true }], { tone: pale, crown: 'none' })
}

/** Bhupal Stadium: running track, field, floodlights, and the covered west stand. */
export function stadium(k: Kit) {
  const [cx, cz] = [587, -1801]
  const oval = (r: number, l: number) =>
    Array.from({ length: 28 }, (_, i): Point => {
      const a = (i / 28) * Math.PI * 2
      const s = Math.sin(a)
      return [cx + Math.cos(a) * r, cz + s * r + Math.sign(s) * l]
    })
  k.drape(oval(50, 42), L.DIRT, hex('#d98a66'), 0.05)
  k.drape(oval(40, 42), L.LUSH, lawn, 0.08)
  for (const r of [42, 44, 46, 48]) {
    const q = oval(r, 42)
    if (k.fine)
      for (let i = 0; i < q.length; i++) {
        const a = q[i]
        const b = q[(i + 1) % q.length]
        k.drape(
          [
            [a[0], a[1]],
            [b[0], b[1]],
            [cx + ((b[0] - cx) * (r - 0.12)) / r, b[1]],
            [cx + ((a[0] - cx) * (r - 0.12)) / r, a[1]]
          ],
          L.PAINT,
          white,
          0.085
        )
      }
  }
  k.drape(turned(cx, cz, 1.6, 11, 0), L.DIRT, hex('#e6cfa4'), 0.1)
  // The west stand faces east.
  const f = new Line(524, -1861, 524, -1753)
  const y = k.g(526, -1808)
  const rows = k.fine ? 11 : 4
  for (let i = 0; i < rows; i++) {
    const d = 13 / rows
    const h = 6.6 / rows
    k.panel(
      f,
      0,
      f.len,
      i ? y + 1 + h * i : y - 1,
      y + 1 + h * (i + 1),
      -d * i,
      L.CONCRETE,
      i % 2 ? hex('#dcd6c8') : hex('#c9a27a')
    )
    k.face(
      f.at(0, y + 1 + h * (i + 1), -d * i),
      f.at(f.len, y + 1 + h * (i + 1), -d * i),
      f.at(f.len, y + 1 + h * (i + 1), -d * (i + 1)),
      f.at(0, y + 1 + h * (i + 1), -d * (i + 1)),
      [0, 1, 0],
      L.CONCRETE,
      hex('#d9d3c6')
    )
  }
  k.s.quad(
    f.at(0, y + 1, 0),
    f.at(f.len, y + 1, 0),
    f.at(f.len, y + 7.6, -13),
    f.at(0, y + 7.6, -13)
  )
  k.block(f, 0, f.len, y - 1, y + 1, -0.5, 0)
  k.wall(
    f.part(0, f.len, -13).flip(),
    0,
    f.len,
    y - 1,
    y + 13.5,
    k.row(0, f.len, y + 0.5, {
      w: 3,
      h: 4.6,
      sill: 0.4,
      gap: 6,
      kind: 'round',
      fill: 'dark',
      depth: 0.8
    }),
    L.WHITE,
    hex('#ead9b6'),
    cream
  )
  k.panel(f, 0, f.len, y + 7.4, y + 13.5, -13, L.WHITE, hex('#ead9b6'))
  k.block(f, 0, f.len, y - 1, y + 13.5, -13.3, -13)
  for (const s of [0, f.len])
    k.face(
      f.at(s, y - 1, 0),
      f.at(s, y - 1, -13),
      f.at(s, y + 7.6, -13),
      f.at(s, y + 1, 0),
      [0, 0, s ? 1 : -1],
      L.WHITE,
      hex('#ead9b6')
    )
  for (let s = 24; s <= 84; s += 7.5)
    k.m.bar(f.at(s, y + 7.4, -12.6), f.at(s, y + 13.4, -12.6), 0.16, white)
  k.face(
    f.at(20, y + 12.6, 1),
    f.at(88, y + 12.6, 1),
    f.at(88, y + 13.6, -14),
    f.at(20, y + 13.6, -14),
    [0, 1, 0],
    L.TIN,
    hex('#8fb6c4')
  )
  k.face(
    f.at(20, y + 12.35, 1),
    f.at(88, y + 12.35, 1),
    f.at(88, y + 13.35, -14),
    f.at(20, y + 13.35, -14),
    [0, -1, 0],
    L.TIN,
    hex('#a9b6ba')
  )
  k.panel(f, 20, 88, y + 12.35, y + 12.6, 1, L.PAINT, hex('#c2453a'))
  for (let s = 24; s <= 84; s += 15)
    k.m.bar(f.at(s, y + 7.4, -12.6), f.at(s, y + 12.6, -1), 0.1, white)
  // Steps up to the seats at both ends of the stand.
  for (const s of [2, f.len - 5]) k.stairs(f, s, s + 3, 3, y, 0, y + 1, TONE.grey, L.CONCRETE)
  for (const [x, z] of [
    [530, -1893],
    [530, -1712],
    [645, -1890],
    [646, -1716]
  ]) {
    const g = k.g(x, z)
    k.m.tube(x, g - 1, z, 0.5, 0.25, 27, 8, L.PAINT, hex('#b9bec1'))
    k.s.box(x, g - 1, z, 0.5, 12, 0.5, 1, 0)
    const a = Math.atan2(cz - z, cx - x)
    for (let r = 0; r < 3; r++)
      k.m.box(
        x + Math.cos(a) * 0.4,
        g + 23.4 + r * 1.1,
        z + Math.sin(a) * 0.4,
        0.25,
        0.9,
        2.6,
        Math.cos(a),
        Math.sin(a),
        L.PAINT,
        hex('#e6ebee'),
        1,
        true,
        true
      )
  }
}
