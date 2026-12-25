import { L } from './layers'
import { hex, type MeshBuilder, type Rgb, shade, WHITE } from './mesh'
import {
  at,
  glow,
  lights,
  newBoard,
  panel,
  planter,
  SIGN_LAYERS,
  type Spot,
  sheet,
  signUv,
  teaStall,
  toran,
  type Uv
} from './props'
import { pick } from './rand'
import type { Solid } from './tile'

/** What stands on one stretch of an open plot. Without solid, only the shapes that read from far away are built. */
interface Site {
  m: MeshBuilder
  solid?: Solid
  lamps?: number[]
}

/** Each trade of a roadside row: its shopfront and the boards that suit it. */
const TRADES: readonly { front: number; boards: readonly number[] }[] = [
  { front: L.SH_GARAGE, boards: [10, 112, 11, 113, 41, 118, 77, 83] },
  { front: L.SH_GARAGE, boards: [83, 115, 11, 119, 41, 10] },
  { front: L.SH_GLASS_B, boards: [73, 88, 33, 90, 87, 91] },
  { front: L.SH_GLASS, boards: [84, 114, 13, 116, 77, 117, 76] },
  { front: L.SH_KIRANA, boards: [3, 96, 5, 99, 36, 103, 86] },
  { front: L.SH_SHUT_A, boards: [72, 104, 81, 109, 79, 15, 106, 80] },
  { front: L.SH_SHUT_B, boards: [79, 125, 81, 37, 111, 26] },
  { front: L.SH_GLASS_B, boards: [74, 105, 80, 107, 82, 85] },
  { front: L.SH_SHUT_A, boards: [33, 95, 87, 89, 76, 72] }
]
const PAINTS = ['#f0e4c4', '#e6e6e0', '#cfe0dc', '#f2d2b4', '#dfe3ee', '#f4ecd6', '#e3c9a0'].map(
  hex
)
const TIN: readonly Rgb[] = [
  [150, 172, 186],
  [120, 150, 132],
  [196, 200, 200],
  [178, 96, 74]
]
const GREEN: readonly Rgb[] = [
  [64, 104, 44],
  [92, 128, 52],
  [116, 140, 66],
  [204, 74, 120],
  [226, 170, 60]
]

/** A low concrete row of two shops: boards on a parapet, a tin shade, and stock set out in front. s is the middle of its front. */
export function shopRow(
  { m, solid, lamps }: Site,
  s: Spot,
  half: number,
  r: () => number,
  /** 0 to 1, the same for a whole row, so that its paint and storeys run on. */
  row: number
) {
  const { x, y, z, dx, dz } = s
  const deep = 2.6
  const h = 3.15
  const paint = pick(PAINTS, (row * 17) % 1)
  const floor = y + 0.18
  const [bx, bz] = at(s, 0, -deep)
  m.box(bx, y - 0.8, bz, half, h + 1.7, deep, dx, dz, L.MD_SIDE, paint, 1 / 3)
  const upper = (row * 29) % 1 < 0.35
  if (upper) {
    m.box(bx, y + h + 0.9, bz, half, 3, deep, dx, dz, L.MD_SIDE, paint, 1 / 3)
    panel(
      m,
      at(s, -half, 0.03),
      at(s, half, 0.03),
      y + h + 0.9,
      y + h + 3.9,
      [0, 0, 2, 1],
      L.MD_STONE
    )
  }
  const n = 2
  for (let i = 0; i < n; i++) {
    const t = pick(TRADES, r())
    const w = half / n
    const u = -half + (i * 2 + 1) * w
    const [a, b] = [at(s, u - w + 0.08, 0.02), at(s, u + w - 0.08, 0.02)]
    panel(m, a, b, floor, floor + 2.6, [0, 0, 1, 0.86], t.front)
    const board = newBoard(m, t.boards, ...a, r())
    panel(
      m,
      at(s, u - w + 0.12, 0.1),
      at(s, u + w - 0.12, 0.1),
      y + 2.86,
      y + 3.62,
      signUv(board),
      SIGN_LAYERS[board >> 3]
    )
    if (!solid) continue
    const stock = r()
    if (t.front === L.SH_GARAGE) {
      // Tyres on the ledge and a red gas bottle.
      for (let k = 0; k < 3; k++) {
        const q = at(s, u - w * 0.7 + k * 0.1, 0.55)
        tyre(m, q[0], y + 0.02 + k * 0.19, q[1])
      }
      const q = at(s, u + w * 0.7, 0.4)
      m.tube(q[0], y, q[1], 0.16, 0.16, 0.62, 8, L.PAINT, [190, 40, 34])
    } else if (stock < 0.4) {
      const q = at(s, u - w * 0.5, 0.45)
      m.box(q[0], y, q[1], 0.42, 0.95, 0.3, dx, dz, L.GOODS, WHITE, 1 / 4)
    } else if (stock < 0.7) {
      const q = at(s, u + w * 0.55, 0.45)
      planter(m, q[0], y, q[1], r)
    }
  }
  const [lx, lz] = at(s, 0, 0.35)
  m.box(lx, y - 0.4, lz, half, 0.58, 0.4, dx, dz, L.CONCRETE, [204, 198, 186], 1 / 3)
  const c = pick(TIN, r())
  const out = 1.5
  const roof = (u: number, v: number, k: number): readonly [number, number, number] => {
    const p = at(s, u, v)
    return [p[0], y + k, p[1]]
  }
  sheet(
    m,
    [
      roof(half, out, 2.42),
      roof(-half, out, 2.42),
      roof(-half, 0.05, 2.84),
      roof(half, 0.05, 2.84)
    ],
    [0, 0, half / 1.5, 0.5],
    r() < 0.5 ? L.TIN : L.TIN_RUST,
    c
  )
  if (!solid) return
  for (const u of [-half + 0.1, half - 0.1])
    m.bar(roof(u, out - 0.06, 0), roof(u, out - 0.06, 2.42), 0.03, [96, 98, 102])
  // A water tank and rusty rods wait for the next floor.
  const top = y + h + 0.9 + (upper ? 3 : 0)
  const [tx, tz] = at(s, half * 0.5, -deep * 1.2)
  m.tube(tx, top, tz, 0.55, 0.52, 1.2, 9, L.PAINT, [34, 36, 40])
  for (const u of [-half + 0.25, half - 0.25])
    m.bar(roof(u, -0.3, top - y), roof(u, -0.3, top - y + 0.9), 0.025, [124, 74, 50])
  if (lamps) glow(lamps, ...roof(0, 1.2, 2.5))
  solid.box(bx, y - 0.8, bz, half, h + 1.7, deep, dx, dz)
  solid.box(x, y - 0.4, z, half, 0.58, 0.72, dx, dz)
}

function tyre(m: MeshBuilder, x: number, y: number, z: number) {
  m.lathe(
    x,
    y,
    z,
    [
      [0.17, 0.02],
      [0.32, 0],
      [0.32, 0.18],
      [0.17, 0.17]
    ],
    9,
    L.PAINT,
    [30, 30, 32]
  )
}

/** A pot seller's yard: rows of saplings in black bags, flowers, and clay pots under green net. */
export function nursery({ m, solid }: Site, s: Spot, half: number, r: () => number) {
  for (let v = 0; v < 4; v++)
    for (let u = -half + 0.5; u < half - 0.3; u += 0.85) {
      if (r() < 0.14) continue
      const [x, z] = at(s, u + r() * 0.2, -0.4 - v * 1.15)
      const h = 0.5 + r() * (0.4 + v * 0.35)
      const w = 0.24 + r() * 0.16
      if (solid)
        m.box(
          x,
          s.y - 0.05,
          z,
          0.12,
          0.3,
          0.12,
          s.dx,
          s.dz,
          L.PAINT,
          r() < 0.4 ? [178, 88, 52] : [36, 36, 38],
          1
        )
      m.lathe(
        x,
        s.y + 0.22,
        z,
        [
          [0.05, 0],
          [w, h * 0.35],
          [w * 0.8, h * 0.75],
          [0.03, h]
        ],
        5,
        L.LUSH,
        pick(GREEN, r())
      )
    }
  const p = (u: number, v: number, h: number): readonly [number, number, number] => {
    const q = at(s, u, v)
    return [q[0], s.y + h, q[1]]
  }
  const e = half - 0.2
  sheet(
    m,
    [p(e, -2.6, 2.5), p(-e, -2.6, 2.4), p(-e, -5.2, 2.7), p(e, -5.2, 2.6)],
    [0, 0, 2, 1],
    L.TARP,
    [92, 148, 104]
  )
  if (!solid) return
  for (const u of [-e, e])
    for (const v of [-2.6, -5.2]) m.bar(p(u, v, 0), p(u, v, 2.5), 0.035, [150, 120, 84], L.WOOD)
  const q = at(s, 0, -5.5)
  m.box(q[0], s.y - 0.2, q[1], half, 1.3, 0.1, s.dx, s.dz, L.BRICK, [214, 190, 172])
}

/** A builders' yard: stacked bricks, a heap of sand, stone slabs on edge, and bundles of rods. */
export function yard({ m, solid }: Site, s: Spot, half: number, r: () => number) {
  const { y, dx, dz } = s
  const heap = (u: number, v: number, w: number, h: number, layer: number, c: Rgb) => {
    const [x, z] = at(s, u, v)
    m.lathe(
      x,
      y - 0.1,
      z,
      [
        [w, 0],
        [w * 0.62, h * 0.55],
        [w * 0.2, h * 0.94],
        [0.02, h]
      ],
      9,
      layer,
      c
    )
    solid?.box(x, y, z, w * 0.6, h * 0.6, w * 0.6, dx, dz)
  }
  const block = (
    u: number,
    v: number,
    hx: number,
    h: number,
    hz: number,
    layer: number,
    c: Rgb
  ) => {
    const [x, z] = at(s, u, v)
    m.box(x, y - 0.1, z, hx, h + 0.1, hz, dx, dz, layer, c, 1 / 2)
    solid?.box(x, y, z, hx, h, hz, dx, dz)
  }
  if (r() < 0.5) {
    block(-half + 1.2, -1.4, 0.95, 1.25, 0.6, L.BRICK, [226, 186, 164])
    block(-half + 1.1, -3, 0.9, 0.8, 0.6, L.BRICK, [214, 168, 146])
    heap(half - 1.9, -2.4, 1.7, 1.35, L.SAND, [226, 200, 158])
  } else {
    // Marble and kota slabs lean on steel frames.
    for (let k = 0; k < 3; k++) {
      const tone = pick(
        [
          [240, 236, 226],
          [176, 196, 180],
          [214, 178, 150],
          [110, 118, 112]
        ] as Rgb[],
        r()
      )
      for (let q = 0; q < 5; q++) {
        const [x, z] = at(s, -half + 0.6 + k * 1.5 + q * 0.17, -2.2 + r() * 0.14)
        m.box(x, y - 0.1, z, 0.03, 1.5 + r() * 0.35, 0.95, dx, dz, L.MARBLE, tone, 1 / 2)
      }
      const [x, z] = at(s, -half + 0.95 + k * 1.5, -2.2)
      solid?.box(x, y, z, 0.42, 1.6, 0.95, dx, dz)
    }
    heap(half - 0.9, -3.8, 1, 0.8, L.GRAVEL, [196, 192, 186])
  }
  block(0, -5, half * 0.8, 0.35, 0.4, L.TIN_RUST, [170, 120, 96])
}

/** A tea stall with a blue tarpaulin, plastic chairs, and a cold box. */
export function tapri({ m, solid, lamps }: Site, s: Spot, half: number, r: () => number) {
  const p = (u: number, v: number, h: number): readonly [number, number, number] => {
    const q = at(s, u, v)
    return [q[0], s.y + h, q[1]]
  }
  const uv: Uv = [0, 0, 1, 1]
  sheet(
    m,
    [p(half - 0.4, -0.6, 2.3), p(-0.6, -0.6, 2.4), p(-0.6, -3.6, 2.7), p(half - 0.4, -3.6, 2.6)],
    uv,
    L.TARP,
    pick(
      [
        [58, 122, 196],
        [216, 134, 42],
        [64, 140, 96]
      ] as Rgb[],
      r()
    )
  )
  if (!solid) return
  teaStall(m, { ...s, ...spot(s, -half * 0.45, -1.6) }, r, solid)
  for (const [u, v] of [
    [half - 0.4, -0.6],
    [-0.6, -0.6],
    [half - 0.4, -3.6]
  ] as const)
    m.bar(p(u, v, 0), p(u, v, 2.4), 0.03, [150, 120, 84], L.WOOD)
  const c = pick([hex('#b8342a'), hex('#2f5fa8'), hex('#e6e2d6')], r())
  for (let i = 0; i < 4; i++) {
    const q = at(s, 0.3 + (i % 2) * 1.1, -1.3 - Math.floor(i / 2) * 1.1)
    m.box(q[0], s.y, q[1], 0.2, 0.42, 0.2, s.dx, s.dz, L.PAINT, c, 1)
    const b = at(s, 0.3 + (i % 2) * 1.1, -1.5 - Math.floor(i / 2) * 1.1)
    m.box(b[0], s.y + 0.42, b[1], 0.2, 0.42, 0.03, s.dx, s.dz, L.PAINT, shade(c, 0.9), 1)
  }
  if (lamps) glow(lamps, ...p(0, -1, 2.3))
}

/** An opening in a plot's wall: two pillars and a pair of sheet steel leaves, one of them often ajar. */
export function gate(
  { m, solid }: Site,
  s: Spot,
  half: number,
  h: number,
  c: Rgb,
  /** 0 to 1, the same for a whole wall. */
  run: number
) {
  const w = 1.9
  const { y, dx, dz } = s
  for (const e of [-1, 1]) {
    const side = (half - w) / 2
    const q = at(s, e * (w + side), 0)
    m.box(q[0], y - 0.6, q[1], side, h + 0.6, 0.11, dx, dz, L.PLASTER_WORN, c, 1 / 3)
    const p = at(s, e * (w + 0.2), 0)
    m.box(p[0], y - 0.6, p[1], 0.24, h + 1.05, 0.24, dx, dz, L.PLASTER_WORN, shade(c, 0.86), 1 / 3)
    solid?.box(q[0], y - 0.6, q[1], side, h + 0.6, 0.14, dx, dz)
    solid?.box(p[0], y - 0.6, p[1], 0.24, h + 1, 0.24, dx, dz)
    // The open leaf swings into the plot.
    const open = e > 0 && run < 0.5 ? 1.1 : 0
    const [ca, sa] = [Math.cos(open), Math.sin(open)]
    const [lx, lz] = at(s, e * (w - (w / 2) * ca), (-w / 2) * sa)
    const [ux, uz] = [dx * ca + dz * sa * e, dz * ca - dx * sa * e]
    const steel = pick(LEAVES, (run * 31) % 1)
    m.box(lx, y + 0.08, lz, w / 2 - 0.04, h - 0.1, 0.03, ux, uz, L.TIN, steel, 1)
    solid?.box(lx, y, lz, w / 2, h, 0.06, ux, uz)
  }
}

/** The fence of a park or a campus: a low painted wall, square posts, and steel rails. s is one end of it. */
export function railing({ m, solid }: Site, s: Spot, l: number, open: boolean) {
  const { y, dx, dz } = s
  const [x, z] = at(s, l / 2, 0)
  const p = at(s, 0, 0)
  m.box(p[0], y - 0.5, p[1], 0.18, 2.25, 0.18, dx, dz, L.PLASTER_WORN, [238, 226, 200], 1 / 3)
  solid?.box(p[0], y - 0.5, p[1], 0.18, 2.2, 0.18, dx, dz)
  // People walk in through every sixth stretch.
  if (open) return
  m.box(x, y - 0.5, z, l / 2, 1.15, 0.12, dx, dz, L.PLASTER_WORN, [196, 96, 68], 1 / 3)
  solid?.box(x, y - 0.5, z, l / 2, 2, 0.14, dx, dz)
  if (!solid) return
  const e = at(s, l, 0)
  for (const h of [0.9, 1.2, 1.5])
    m.bar([p[0], y + h, p[1]], [e[0], y + h, e[1]], 0.022, [58, 74, 66])
}
const LEAVES: readonly Rgb[] = [
  [62, 92, 124],
  [128, 52, 44],
  [70, 104, 78],
  [92, 88, 84]
]

/** The gate of a wedding garden: two domed towers, a scalloped arch between them, marigolds, and strings of bulbs. */
export function gateway({ m, solid, lamps }: Site, s: Spot, half: number, r: () => number) {
  const { y, dx, dz } = s
  const paint = pick(PARTY, r())
  const gold: Rgb = [214, 168, 72]
  const w = half - 0.75
  const p = (u: number, v: number, h: number): readonly [number, number, number] => {
    const q = at(s, u, v)
    return [q[0], y + h, q[1]]
  }
  for (const e of [-1, 1]) {
    const [x, z] = at(s, e * w, -0.4)
    m.box(x, y - 0.6, z, 0.62, 4.9, 0.62, dx, dz, L.PLASTER, paint, 1 / 3)
    for (const h of [1.1, 3.9])
      m.box(x, y + h, z, 0.7, 0.14, 0.7, dx, dz, L.PAINT, gold, 1, true, true)
    m.lathe(
      x,
      y + 4.3,
      z,
      [
        [0.66, 0],
        [0.72, 0.3],
        [0.5, 0.75],
        [0.12, 1.05],
        [0.02, 1.5]
      ],
      10,
      L.PAINT,
      gold
    )
    solid?.box(x, y - 0.6, z, 0.62, 4.9, 0.62, dx, dz)
  }
  const [bx, bz] = at(s, 0, -0.4)
  m.box(bx, y + 3.5, bz, w - 0.6, 0.75, 0.3, dx, dz, L.PLASTER, paint, 1 / 3, true, true)
  // Steps in the beam read as the scallops of an arch.
  for (const e of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const [x, z] = at(s, e * (w - 0.8 - i * 0.42), -0.4)
      m.box(
        x,
        y + 2.75 + i * 0.27,
        z,
        0.22,
        0.8 - i * 0.27,
        0.28,
        dx,
        dz,
        L.PLASTER,
        paint,
        1,
        true,
        true
      )
    }
  if (!solid) return
  toran(m, p(-w + 0.6, 0.05, 3.5), p(w - 0.6, 0.05, 3.5), 5, 0.11)
  for (const e of [-1, 1]) lights(m, p(e * w, 0.25, 4.2), p(0, 0.05, 4.2), 0.35, r() < 0.5, 0.35)
  // A red runner leads in between two rows of potted plants.
  sheet(
    m,
    [p(1.1, 0.4, 0.05), p(-1.1, 0.4, 0.05), p(-1.1, -6, 0.05), p(1.1, -6, 0.05)],
    [0, 0, 1, 3],
    L.PAINT,
    [168, 34, 40]
  )
  for (let v = -1.4; v > -6; v -= 1.5)
    for (const u of [-1.6, 1.6]) {
      const q = at(s, u, v)
      planter(m, q[0], y, q[1], r)
    }
  if (lamps) for (const e of [-w, w]) glow(lamps, ...p(e, 0.6, 3.6))
}
const PARTY: readonly Rgb[] = [
  [246, 240, 226],
  [240, 208, 214],
  [246, 226, 178]
]

const spot = (s: Spot, u: number, v: number) => {
  const [x, z] = at(s, u, v)
  return { x, z }
}
