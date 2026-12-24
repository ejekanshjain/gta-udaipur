import { baseHeight, buildingHeight } from '../buildings'
import { L } from '../layers'
import { hex, type Rgb, shade } from '../mesh'
import { inside } from '../occupancy'
import { at, cart, type Spot, sheet } from '../props'
import { random } from '../rand'
import { type Tiler, TREE } from '../tile'
import { type Kit, Line, rect, ring, TONE, turned } from './kit'
import { sign } from './transport'

const pink = hex('#d9a284')
const lawn = hex('#a9c46a')
const paving = hex('#dccfb4')

/** An entrance: two square towers, a lintel that carries the name, and small domes. f runs across the way in, reader outside. */
function gateway(k: Kit, f: Line, name: string, tone: Rgb, letter = 0.7, h = 4.4) {
  const y = Math.max(k.g(...f.flat(0)), k.g(...f.flat(f.len))) + 0.05
  for (const [a, b] of [
    [0, 1.3],
    [f.len - 1.3, f.len]
  ]) {
    k.bar(f, a, b, y - 1.2, y + h, -1.3, 0, L.ASHLAR, tone)
    k.block(f, a, b, y - 1.2, y + h, -1.3, 0)
    k.bar(f, a - 0.12, b + 0.12, y + h, y + h + 0.2, -1.42, 0.12, L.WHITE, shade(tone, 1.1))
    const [x, z] = f.flat((a + b) / 2, -0.65)
    k.chhatri(x, y + h + 0.2, z, 0.55, 1.3, TONE.pale, { sides: 4 })
  }
  k.bar(f, 1.3, f.len - 1.3, y + h - 1.35, y + h - 0.1, -1.1, -0.2, L.WHITE, shade(tone, 1.14))
  sign(k, f, f.len / 2, y + h - 1.08, letter, -0.17, name, hex('#7a2318'))
}

const bench = (k: Kit, x: number, z: number, a: number, y = k.g(x, z)) => {
  const [c, s] = [Math.cos(a), Math.sin(a)]
  k.m.box(x, y + 0.4, z, 0.85, 0.08, 0.24, c, s, L.MARBLE, TONE.marble, 1, true, true)
  for (const u of [-0.6, 0.6])
    k.m.box(x + c * u, y, z + s * u, 0.08, 0.4, 0.2, c, s, L.MARBLE, TONE.grey, 1)
  k.s.box(x, y, z, 0.85, 0.48, 0.24, c, s)
}

/** Rajiv Gandhi Garden: the hillside park over Fateh Sagar, with a gate, lawns, flower rings, and slides. */
export function rajivGandhiGarden(k: Kit) {
  gateway(k, new Line(-2254, -2357, -2264, -2357).flip(), 'RAJIV GANDHI', pink, 0.55)
  k.drape(rect(-2262, -2357, -2256, -2322), L.PAVER, paving, 0.06)
  k.drape(rect(-2306, -2352, -2264, -2326), L.LUSH, lawn, 0.05)
  const [x, z] = [-2284, -2339]
  const y = Math.max(...ring(x, z, 4, 6).map(p => k.g(...p))) + 0.05
  k.slab(ring(x, z, 4, 16), y - 1.5, y + 0.5, L.POOL, hex('#4c9c96'), L.MARBLE, TONE.marble)
  for (let i = 0; i < 6; i++)
    k.jet(x + Math.cos(i) * 2.4, y + 0.5, z + Math.sin(i) * 2.4, 1.8, 0.6, 4)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    k.tree(TREE.flower, x + Math.cos(a) * 7.5, z + Math.sin(a) * 7.5, 0.55)
  }
  for (const [px, pz, a] of [
    [-2296, -2332, 0],
    [-2272, -2332, 0],
    [-2296, -2347, 0]
  ])
    bench(k, px, pz, a)
  // Two slides and a swing frame in bright paint.
  for (const [i, sx] of [-2302, -2298].entries()) {
    const g = k.g(sx, -2343)
    const c = [hex('#d8402e'), hex('#2f7fc0')][i]
    k.m.bar([sx, g, -2346], [sx, g + 2, -2345.4], 0.05, TONE.iron)
    sheet(
      k.m,
      [
        [sx + 0.3, g + 0.15, -2341.6],
        [sx - 0.3, g + 0.15, -2341.6],
        [sx - 0.3, g + 2, -2345.2],
        [sx + 0.3, g + 2, -2345.2]
      ],
      [0, 0, 1, 1],
      L.PAINT,
      c
    )
    k.s.box(sx, g, -2344.6, 0.3, 1.2, 0.8, 1, 0)
  }
  for (const [px, pz] of [
    [-2266, -2350],
    [-2266, -2328],
    [-2304, -2328]
  ])
    k.lamp(px, pz)
  k.tree(TREE.palm, -2270, -2349, 1)
  k.tree(TREE.palm, -2301, -2335, 1.1)
  k.tree(TREE.neem, -2276, -2328, 1)
}

/** Pratap Gaurav Kendra: the seated Maharana Pratap in bronze, 17 m tall, on a stepped stone base. */
export function gauravKendra(k: Kit) {
  const [x, z] = [-1180, -5482]
  const y = Math.max(...ring(x, z, 8, 8).map(p => k.g(...p)))
  const base = (r: number) => turned(x, z, r, r, 0)
  k.slab(base(7.5), y - 3, y + 1, L.ASHLAR, pink)
  k.slab(base(5.8), y, y + 4.5, L.ASHLAR, hex('#c98d70'))
  k.slab(base(6.1), y + 4.3, y + 4.8, L.MARBLE, TONE.marble)
  const f = new Line(x + 5.8, z + 5.8, x - 5.8, z + 5.8)
  sign(k, f, f.len / 2, y + 2.4, 1.1, 0.06, 'PRATAP', TONE.brass)
  const { m } = k
  const c = hex('#8a6a44')
  const b = y + 4.8
  const seg = k.fine ? 14 : 7
  const lathe = (px: number, h: number, pz: number, p: [number, number][], tone = c) =>
    m.lathe(px, b + h, pz, p, seg, L.PAINT, tone)
  // Throne, folded skirt over the knees, legs, and the body in its armour. He faces the city, to the south.
  m.box(x, b, z - 0.7, 2.7, 4, 2.2, 1, 0, L.PAINT, shade(c, 0.75), 1 / 3)
  m.box(x, b + 3.6, z - 2.7, 3, 6.4, 0.4, 1, 0, L.PAINT, shade(c, 0.7), 1 / 3)
  m.box(x, b + 3.6, z + 1, 2.3, 1.7, 2.2, 1, 0, L.PAINT, c, 1 / 3)
  for (const u of [-1.35, 1.35]) {
    lathe(x + u, 0, z + 2.6, [
      [0.95, 0],
      [0.7, 0.7],
      [0.85, 2.6],
      [1.05, 4],
      [0.8, 5]
    ])
    m.box(x + u, b, z + 3.5, 0.6, 0.6, 1.1, 1, 0, L.PAINT, shade(c, 0.8), 1)
  }
  lathe(x, 4.8, z - 0.5, [
    [1.9, 0],
    [1.6, 1.2],
    [2.1, 3.2],
    [2.2, 4.4],
    [0.9, 5.1],
    [0.7, 5.6]
  ])
  // Head, moustache, turban with its plume.
  lathe(x, 10.1, z - 0.3, [
    [0.6, 0],
    [1.02, 0.6],
    [1.02, 1.3],
    [0.8, 1.9]
  ])
  m.box(x, b + 10.7, z + 0.72, 0.8, 0.22, 0.16, 1, 0, L.PAINT, shade(c, 0.55), 1)
  lathe(
    x,
    11.7,
    z - 0.3,
    [
      [1.15, 0],
      [1.4, 0.4],
      [1.2, 0.95],
      [0.7, 1.4],
      [0.05, 2.2]
    ],
    shade(c, 1.18)
  )
  // The left arm rests on a round shield. The right one holds a spear.
  for (const u of [-1, 1]) {
    m.bar([x + u * 2, b + 9, z - 0.4], [x + u * 2.9, b + 6.8, z + 0.6], 0.55, c)
    m.bar([x + u * 2.9, b + 6.8, z + 0.6], [x + u * 2.3, b + 5.9, z + 2.6], 0.42, c)
  }
  m.bar([x + 2.6, b, z + 2.9], [x + 2.6, b + 14.2, z + 2.6], 0.12, shade(c, 0.7))
  lathe(x + 2.6, 14, z + 2.6, [
    [0.3, 0],
    [0.02, 1.5]
  ])
  lathe(x - 2.6, 5.4, z + 2.9, [
    [0.1, 0],
    [1.15, 0.15],
    [0.9, 0.5],
    [0.1, 0.7]
  ])
  k.s.box(x, b, z, 3, 13, 3, 1, 0)
  for (const [px, pz] of [
    [-6.5, 6.5],
    [6.5, 6.5]
  ]) {
    k.lamps.push(x + px, y + 1.6, z + pz)
    k.flag(x + px, y + 1, z + pz, 7, hex('#f08a24'))
  }
}

/** The Tibetan market: two winter rows of cloth-roofed stalls hung with sweaters and shawls. */
export function tibetanMarket(k: Kit) {
  const r = random(351)
  const tones = ['#c8342c', '#2f62a8', '#e0a52a', '#3f8a55', '#8a3f86'].map(hex)
  const rows: [Line, number][] = [
    [new Line(338, 330, 306, 330), 7],
    [new Line(309, 341.5, 341, 341.5), 7]
  ]
  k.drape(rect(303, 328, 341, 344), L.DIRT, hex('#d8c8a8'), 0.05)
  for (const [f, n] of rows)
    for (let i = 0; i < n; i++) {
      const [x, z] = f.flat((i + 0.5) * (f.len / n), 0)
      if (Math.abs(x - 298) < 9 && z > 333) continue
      const s: Spot = { x, y: k.g(x, z), z, dx: f.dx, dz: f.dz }
      const c = tones[Math.floor(r() * 5)]
      const p = (u: number, v: number, h: number): [number, number, number] => {
        const q = at(s, u, v)
        return [q[0], s.y + h, q[1]]
      }
      const w = f.len / n / 2 - 0.12
      sheet(
        k.m,
        [p(w, 1.1, 2.15), p(-w, 1.1, 2.15), p(-w, -1.7, 2.75), p(w, -1.7, 2.75)],
        [0, 0, 2, 1],
        L.STRIPE,
        c
      )
      sheet(
        k.m,
        [p(w, -1.7, 0), p(-w, -1.7, 0), p(-w, -1.7, 2.7), p(w, -1.7, 2.7)],
        [0, 0, 1, 1],
        L.CLOTHS,
        [236, 226, 214]
      )
      k.m.box(...p(0, 0.3, 0), w - 0.1, 0.8, 0.5, s.dx, s.dz, L.GOODS, [255, 236, 220], 1 / 4)
      k.s.box(...p(0, -0.4, 0), w, 1, 1.2, s.dx, s.dz)
      if (!k.fine) continue
      for (const u of [-w, w]) k.m.bar(p(u, 1.05, 0), p(u, 1.05, 2.2), 0.03, [150, 120, 84], L.WOOD)
      // Sweaters on a line under the front edge.
      for (let q = 0; q < 6; q++) {
        const u = -w + 0.25 + q * ((w * 2 - 0.5) / 5)
        const t = tones[Math.floor(r() * 5)]
        sheet(
          k.m,
          [p(u + 0.17, 1, 1.35), p(u - 0.17, 1, 1.35), p(u - 0.2, 1, 2.05), p(u + 0.2, 1, 2.05)],
          [0, 0, 0.3, 0.3],
          L.BANDHANI,
          shade(t, 1.25)
        )
      }
      if (i % 3 === 1) k.lamps.push(...p(0, 0.8, 2.1))
    }
  // Strings of prayer flags cross the row.
  if (k.fine)
    for (const u of [311, 322, 333]) {
      const y = k.g(u, 336)
      for (let i = 0; i < 14; i++) {
        const z = 330.5 + i * 0.75
        const h = y + 3.4 - Math.sin((i / 13) * Math.PI) * 0.6
        const c = [hex('#2f6fc0'), hex('#f2f0ea'), hex('#d0342c'), hex('#3a9a55'), hex('#f0c030')][
          i % 5
        ]
        sheet(
          k.m,
          [
            [u, h - 0.4, z + 0.5],
            [u, h - 0.4, z],
            [u, h, z],
            [u, h, z + 0.5]
          ],
          [0, 0, 1, 1],
          L.PAINT,
          c
        )
      }
    }
}

/** The gate of Sajjangarh Biological Park: rough boulders, a ticket window, and a leopard over the way in. */
export function zooGate(k: Kit) {
  gateway(k, new Line(-3677, -2063, -3690, -2063), 'SAJJANGARH', hex('#a9906a'), 0.7, 5)
  const booth = rect(-3673, -2066, -3669, -2062)
  const y = k.high(booth)
  k.slab(booth, y - 1, y + 2.9, L.PLASTER, hex('#6f8a55'))
  k.slab(rect(-3673.5, -2066.5, -3668.5, -2061.5), y + 2.8, y + 3.05, L.ROOF_TILE, hex('#c8795a'))
  k.m.wall(
    -3672.4,
    -2061.94,
    -3669.6,
    -2061.94,
    y + 0.9,
    y + 2.1,
    0,
    1,
    0.2,
    0.8,
    L.MD_WIN,
    [255, 255, 255]
  )
  const rock = (x: number, z: number, r: number) => {
    k.m.lathe(
      x,
      k.g(x, z) - 0.4,
      z,
      [
        [r, 0],
        [r * 1.05, r * 0.6],
        [r * 0.7, r * 1.1],
        [0.05, r * 1.3]
      ],
      7,
      L.ROCK,
      hex('#c2b394'),
      0,
      x
    )
    k.s.box(x, k.g(x, z), z, r * 0.7, r * 0.9, r * 0.7, 1, 0)
  }
  for (const [x, z, r] of [
    [-3693, -2061, 1.5],
    [-3695.5, -2062.5, 1.1],
    [-3674.8, -2059.6, 0.8],
    [-3694, -2058.8, 0.7]
  ])
    rock(x, z, r)
  // A leopard walks along the lintel.
  const top = Math.max(k.g(-3677, -2063), k.g(-3690, -2063)) + 4.95
  const coat = hex('#d99a3e')
  const [x, z] = [-3683.5, -2063.65]
  k.m.box(x, top + 0.55, z, 0.75, 0.45, 0.2, 1, 0, L.PAINT, coat, 1, true, true)
  k.m.box(x + 0.95, top + 0.8, z, 0.24, 0.36, 0.17, 1, 0, L.PAINT, coat, 1, true, true)
  for (const u of [-0.62, -0.42, 0.45, 0.65])
    k.m.bar([x + u, top - 0.05, z], [x + u * 0.95, top + 0.7, z], 0.07, coat)
  k.m.bar([x - 0.75, top + 0.9, z], [x - 1.4, top + 1.35, z], 0.045, coat)
  for (const [px, pz] of [
    [-3697, -2056],
    [-3672, -2056]
  ])
    k.tree(TREE.neem, px, pz, 1.1)
}

/** The rose garden of Gulab Bagh: ringed beds of roses round an iron pergola. */
export function roseGarden(k: Kit) {
  const [x, z] = [955, 480]
  k.drape(ring(x, z, 21, 18), L.LUSH, lawn, 0.04)
  for (const a of [0, Math.PI / 2])
    k.drape(turned(x, z, 21, 1.1, a), L.GRAVEL, hex('#d8a88c'), 0.08)
  k.drape(ring(x, z, 5, 12), L.PAVER, paving, 0.1)
  const roses = ['#d6303e', '#f0a0b8', '#f4efe2', '#f0b83a', '#c43a72'].map(hex)
  for (const [n, r] of [9, 13, 17].entries())
    for (let i = 0; i < (k.fine ? 24 : 12); i++) {
      const count = k.fine ? 24 : 12
      const a = ((i + 0.5) / count) * Math.PI * 2
      if (Math.min(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))) * r < 1.9) continue
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r]
      const y = k.g(px, pz)
      const w = ((Math.PI * r) / count) * 0.8
      k.m.box(
        px,
        y - 0.1,
        pz,
        0.55,
        0.62,
        w,
        Math.cos(a),
        Math.sin(a),
        L.LUSH,
        hex('#86a854'),
        1 / 1.4
      )
      for (let q = 0; q < (k.fine ? 9 : 1); q++) {
        const t = k.fine ? (q - 4) * w * 0.23 : 0
        const e = k.fine ? 0.07 + ((q * 7 + i) % 4) * 0.02 : 0.45
        k.m.box(
          px - Math.sin(a) * t + (k.fine ? Math.cos(a) * (((q * 5 + i) % 7) - 3) * 0.13 : 0),
          y + 0.5,
          pz + Math.cos(a) * t,
          e,
          0.17,
          e,
          Math.cos(a + q),
          Math.sin(a + q),
          L.PAINT,
          roses[(n * 2 + i) % 5],
          1
        )
      }
    }
  const y = Math.max(...ring(x, z, 4, 8).map(p => k.g(...p))) + 0.05
  k.chhatri(x, y, z, 2.1, 3, TONE.white, { sides: 8 })
  for (const a of [0.8, 2.36, 3.93, 5.5]) {
    bench(k, x + Math.cos(a) * 6.6, z + Math.sin(a) * 6.6, a + Math.PI / 2)
    k.lamp(x + Math.cos(a) * 20, z + Math.sin(a) * 20)
  }
}

/** Ambrai ghat: benches, pots, and strings of bulbs on the paving opposite the palace. */
export function ambraiPark(k: Kit) {
  for (const z of [-186, -172, -158]) {
    bench(k, -402, z, Math.PI / 2)
    k.tree(TREE.flower, -404.5, z + 3.5, 0.5)
  }
  const poles: [number, number][] = [
    [-404, -189],
    [-392, -178],
    [-404, -166],
    [-392, -154]
  ]
  let last: [number, number, number] | null = null
  for (const [x, z] of poles) {
    const y = k.g(x, z)
    k.m.tube(x, y, z, 0.05, 0.04, 3.6, 6, L.PAINT, TONE.iron)
    k.s.box(x, y, z, 0.08, 3, 0.08, 1, 0)
    const tip: [number, number, number] = [x, y + 3.55, z]
    if (last)
      for (let i = 0; i < 12; i++) {
        const t = (i + 0.5) / 12
        const h = last[1] + (tip[1] - last[1]) * t - Math.sin(t * Math.PI) * 0.8
        k.m.box(
          last[0] + (x - last[0]) * t,
          h,
          last[2] + (z - last[2]) * t,
          0.05,
          0.1,
          0.05,
          1,
          0,
          L.WHITE,
          [255, 214, 130],
          1
        )
        if (i === 5) k.lamps.push(last[0] + (x - last[0]) * t, h, last[2] + (z - last[2]) * t)
      }
    last = tip
  }
}

/** An old saloon with a long bonnet, separate wings, and round lamps. a is its heading. */
function classic(k: Kit, x: number, z: number, a: number, c: Rgb) {
  const y = k.g(x, z) + 0.06
  const [s, q] = [Math.sin(a), Math.cos(a)]
  const chrome: Rgb = [214, 218, 222]
  /** A rounded part through [across, height, along, radius] points. Zero radii close its ends. */
  const part = (
    p: readonly (readonly [number, number, number, number])[],
    tone: Rgb,
    wide = 1,
    seg = 10
  ) =>
    k.limb(
      p.map(([u, h, v, r]) => [x + s * v + q * u, y + h, z + q * v - s * u, r] as const),
      tone,
      seg,
      L.PAINT,
      wide
    )
  const box = (u: number, v: number, h: number, hx: number, hh: number, hz: number, tone: Rgb) =>
    k.m.box(
      x + s * v + q * u,
      y + h,
      z + q * v - s * u,
      hx,
      hh,
      hz,
      q,
      -s,
      L.PAINT,
      tone,
      1,
      true,
      true
    )
  part(
    [
      [0, 0.58, -2.15, 0],
      [0, 0.58, -2.05, 0.2],
      [0, 0.6, -1, 0.3],
      [0, 0.6, 1.2, 0.28],
      [0, 0.58, 2, 0.16],
      [0, 0.58, 2.05, 0]
    ],
    shade(c, 0.9),
    2.1
  )
  part(
    [
      [0, 0.9, 0.2, 0.42],
      [0, 0.9, 1.2, 0.38],
      [0, 0.88, 2, 0.32],
      [0, 0.88, 2.06, 0]
    ],
    c,
    1
  )
  part(
    [
      [0, 0.86, -2.1, 0],
      [0, 0.92, -1.9, 0.32],
      [0, 1.08, -1.4, 0.58],
      [0, 1.1, -0.4, 0.6],
      [0, 1.02, 0.25, 0.46],
      [0, 0.95, 0.4, 0.3]
    ],
    c,
    1.1
  )
  // Window bands on both sides and the split windscreen.
  box(0, -0.75, 1.18, 0.665, 0.28, 0.72, [34, 40, 46])
  for (const v of [-1.5, -0.76, -0.02]) box(0, v, 1.14, 0.675, 0.36, 0.035, c)
  box(0, 2.05, 0.56, 0.27, 0.62, 0.05, chrome)
  box(0, 2.24, 0.4, 0.8, 0.1, 0.05, chrome)
  box(0, -2.24, 0.4, 0.8, 0.1, 0.05, chrome)
  for (const u of [-0.76, 0.76]) {
    for (const v of [1.35, -1.35]) {
      const d = v > 0 ? 1 : -1
      part(
        [
          [u, 0.34, v + d * 0.62, 0.05],
          [u, 0.62, v + d * 0.44, 0.15],
          [u, 0.8, v, 0.18],
          [u, 0.62, v - d * 0.46, 0.15],
          [u, 0.34, v - d * 0.75, 0.05]
        ],
        shade(c, 0.86),
        1.1,
        8
      )
      const e = Math.sign(u)
      part(
        [
          [u - e * 0.1, 0.33, v, 0],
          [u - e * 0.1, 0.33, v, 0.33],
          [u + e * 0.08, 0.33, v, 0.33],
          [u + e * 0.1, 0.33, v, 0]
        ],
        [26, 26, 28],
        1,
        14
      )
      part(
        [
          [u + e * 0.1, 0.33, v, 0.17],
          [u + e * 0.13, 0.33, v, 0]
        ],
        chrome,
        1,
        10
      )
    }
    box(u, 0, 0.3, 0.13, 0.05, 0.62, [40, 40, 42])
    part(
      [
        [u * 0.72, 0.98, 1.72, 0],
        [u * 0.72, 0.98, 1.8, 0.13],
        [u * 0.72, 0.98, 2, 0.14],
        [u * 0.72, 0.98, 2.03, 0]
      ],
      chrome,
      1,
      9
    )
  }
  k.s.box(x, y, z, 0.85, 1.4, 2.2, q, -s)
}

/** The vintage car museum: a yard of arched garages with the palace's old saloons parked in front. */
export function vintageCars(k: Kit) {
  const y = Math.max(k.g(1060, 88), k.g(1088, 88), k.g(1074, 92)) + 0.1
  k.drape(rect(1058, 66, 1090, 88), L.PAVER, paving, 0.06)
  k.slab(rect(1060, 88, 1088, 94), y - 1.5, y + 4.4, L.PLASTER, TONE.cream)
  const out = new Line(1060, 88, 1088, 88)
  k.arcade(out, 0, out.len, y, y + 4, 7, 1.6, 0.35, TONE.white, { r: 0.2 })
  k.slab(rect(1059.6, 86, 1088.4, 94.3), y + 4, y + 4.4, L.WHITE, TONE.pale)
  sign(k, out, out.len / 2, y + 4.5, 0.8, 1.62, 'VINTAGE CARS', hex('#7a2318'))
  const paint = ['#7a1620', '#1d3a5c', '#e8e0c8', '#25442f', '#202024'].map(hex)
  for (const [i, c] of paint.entries())
    classic(k, 1064 + i * 5, 79 + (i % 2) * 1.2, Math.PI + 0.25, c)
  for (const x of [1061, 1087]) k.lamp(x, 70)
}

/** A white gurdwara: a ribbed dome with four kiosks over the mapped hall, and the tall saffron Nishan Sahib. */
export function gurudwara(k: Kit, t: Tiler) {
  const [x, z] = [2535, -309]
  const [tx, tz] = t.w.tileOf(x, z)
  const hall = t.w.buildings(tx, tz).find(b => inside(x, z, b.pts))
  const top = hall ? baseHeight(hall, k.g) + buildingHeight(hall) : k.g(x, z) + 7
  const gold = TONE.brass
  k.slab(ring(x, z, 5, 8), top - 0.2, top + 2.2, L.MARBLE, TONE.white)
  k.dome(x, top + 2.2, z, 4.3, TONE.white, 24, gold)
  for (const [u, v] of [
    [-9.5, -12],
    [9.5, -12],
    [-9.5, 11],
    [9.5, 11]
  ])
    k.chhatri(x + u, top + 0.6, z + v, 1.2, 2, TONE.white, { sides: 8, tip: gold })
  const [px, pz] = [2525, -319.5]
  const y = top
  k.slab(ring(px, pz, 0.9, 8), y - 1, y + 0.7, L.MARBLE, TONE.marble)
  k.m.tube(px, y + 0.7, pz, 0.16, 0.09, 15, 8, L.PAINT, hex('#f08a24'))
  k.flag(px, y + 8, pz, 8.4, hex('#f08a24'))
}

/** RK Circle: a lawn with a stepped fountain between sandstone pillars. */
export function rkCircle(k: Kit) {
  const [x, z] = [1645, -3398]
  const r = 10.8
  const kerb = ring(x, z, r, k.fine ? 28 : 14)
  const y = Math.max(...kerb.map(p => k.g(...p))) + 0.05
  k.slab(kerb, y - 1.2, y + 0.35, L.LUSH, lawn, L.STRIPE, hex('#e8c23a'))
  k.slab(ring(x, z, 4.4, 16), y, y + 0.8, L.POOL, hex('#4c9c96'), L.MARBLE, TONE.marble)
  k.slab(ring(x, z, 1.7, 8), y, y + 2.2, L.MARBLE, TONE.white)
  k.m.lathe(
    x,
    y + 2.2,
    z,
    [
      [0.4, 0],
      [0.3, 0.8],
      [1.5, 1.3],
      [1.5, 1.42],
      [0.3, 1.3],
      [0.22, 2.2],
      [0.8, 2.6],
      [0.8, 2.7],
      [0.05, 3.4]
    ],
    k.fine ? 14 : 7,
    L.MARBLE,
    TONE.white
  )
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    k.jet(x + Math.cos(a) * 3.4, y + 0.8, z + Math.sin(a) * 3.4, 1.6, 0.7, 4)
    k.tree(TREE.flower, x + Math.cos(a + 0.4) * 8.2, z + Math.sin(a + 0.4) * 8.2, 0.55, y + 0.3)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4 + 0.125) * Math.PI * 2
    const [px, pz] = [x + Math.cos(a) * 6.3, z + Math.sin(a) * 6.3]
    k.slab(turned(px, pz, 0.35, 0.35, a), y, y + 3.6, L.ASHLAR, pink)
    k.m.dome(px, y + 3.6, pz, 0.42, TONE.pale, 8)
    k.lamps.push(px, y + 3, pz)
  }
}

/** Fatehpura vegetable market: carts and tarpaulin stalls along the wedge between two roads. */
export function fatehpuraMarket(k: Kit) {
  const r = random(504)
  const tarps = [
    [58, 122, 196],
    [216, 134, 42],
    [64, 140, 96],
    [222, 214, 196]
  ] as const
  for (let i = 0; i < 9; i++) {
    const x = 491 + i * 6
    const z = -3665.6 - i * 0.25
    const s: Spot = { x, y: k.g(x, z), z, dx: 1, dz: 0 }
    const p = (u: number, v: number, h: number): [number, number, number] => {
      const q = at(s, u, v)
      return [q[0], s.y + h, q[1]]
    }
    sheet(
      k.m,
      [p(1.9, 1, 2.1), p(-1.9, 1, 2.2), p(-1.9, -1.5, 2.6), p(1.9, -1.5, 2.5)],
      [0, 0, 1, 1],
      L.TARP,
      [...tarps[i % 4]]
    )
    if (k.fine) {
      for (const u of [-1.85, 1.85])
        for (const v of [0.95, -1.45])
          k.m.bar(p(u, v, 0), p(u, v, 2.3), 0.03, [150, 120, 84], L.WOOD)
      cart(k.m, { ...s, x: x - 0.8 }, r)
      k.m.box(...p(1.1, 0.1, 0), 0.5, 0.35, 0.6, 1, 0, L.GOODS, [255, 255, 255], 1 / 4)
    }
    k.s.box(x, s.y, z, 1.7, 1, 0.6, 1, 0)
    if (i % 3 === 0) k.lamps.push(...p(0, 0.5, 2.1))
  }
}
