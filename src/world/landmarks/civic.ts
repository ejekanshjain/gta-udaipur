import type { Point } from '../data'
import { L } from '../layers'
import { hex, type Rgb } from '../mesh'
import { TREE } from '../tile'
import { type Kit, Line, rect, ring, type Storey, TONE, type Win } from './kit'
import { cloister, Plan } from './lake'
import { fountain, parasol } from './palace'

const { cream, pale, white, marble } = TONE

/** A flower cut from plaster, as it dots the walls of the folk museum. */
function rosette(k: Kit, f: Line, s: number, y: number, r: number, tone: Rgb, o = 0.06) {
  const n = 8
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const c = s + Math.cos(a) * r * 0.62
    const h = y + Math.sin(a) * r * 0.62
    k.bar(f, c - r * 0.26, c + r * 0.26, h - r * 0.26, h + r * 0.26, 0, o, L.WHITE, tone)
  }
  k.bar(f, s - r * 0.24, s + r * 0.24, y - r * 0.24, y + r * 0.24, 0, o * 1.6, L.WHITE, tone)
}

/**
 * Bharatiya Lok Kala Mandal, the folk museum: a green cone of stacked galleries between tall ribs,
 * under a white dome, with two pink wings that open like a book.
 */
export function lokKala(k: Kit) {
  const p = new Plan(846, -1984, 0.33)
  const y = Math.max(k.high(p.rect(-22, -20, 20, 20)), k.g(846, -1984)) + 0.15
  const green = hex('#b9cba4')
  const pink = hex('#eed5d2')
  const maroon = hex('#8c2f35')
  const yard: Win = { w: 1.4, h: 1.7, sill: 1, gap: 3.4, kind: 'rect', fill: 'glass' }
  const hall: Storey[] = [
    { h: 4.6, win: yard, band: true },
    { h: 3.4, win: yard, band: true, eave: 0.6 }
  ]
  // Ranges around the open-air theatre.
  for (const q of [p.rect(-14, -22, 20, -13), p.rect(-14, 13, 20, 22), p.rect(12, -13, 20, 13)])
    k.mass(q, y - 1.5, [{ h: 1.5 }, ...hall], { crown: 'plain', tone: hex('#f4efe2') })
  k.slab(p.rect(-12, -13, 12, 13), y - 1, y + 0.05, L.PAVER, hex('#e2d8c4'))
  k.slab(p.rect(6, -8, 12, 8), y - 1, y + 1.1, L.WHITE, marble)
  // The tower faces the road to the west.
  const cx = -17
  const rings: [number, number, number][] = [
    [7.4, 5.8, 4.6],
    [5.7, 4.7, 3.7],
    [4.6, 3.9, 3.2],
    [3.8, 3.3, 2.8]
  ]
  const [tx, tz] = p.at(cx, 0)
  let base = y + 3.4
  const seg = k.fine ? 28 : 14
  // Entrance hall below the first band.
  k.slab(ring(tx, tz, 7.2, seg), y - 1.5, y + 0.3, L.MARBLE, pale)
  k.m.lathe(
    tx,
    y,
    tz,
    [
      [4.6, 0],
      [4.6, 3.6]
    ],
    seg,
    L.WHITE,
    hex('#3c2f2c')
  )
  for (const [r0, r1, h] of rings) {
    k.m.lathe(
      tx,
      base,
      tz,
      [
        [r0, 0],
        [r1, h * 0.72],
        [r1 - 0.7, h * 0.72]
      ],
      seg,
      L.WHITE,
      green
    )
    k.m.lathe(
      tx,
      base + h * 0.72,
      tz,
      [
        [r1 - 0.7, 0],
        [r1 - 0.75, h * 0.28]
      ],
      seg,
      L.WHITE,
      maroon
    )
    k.m.lathe(
      tx,
      base + h * 0.66,
      tz,
      [
        [r1 + 0.02, 0],
        [r1 + 0.2, 0.08],
        [r1 + 0.02, 0.24]
      ],
      seg,
      L.WHITE,
      white
    )
    // Plaster flowers on each band.
    if (k.fine)
      for (let i = 0; i < 9; i++) {
        const a = p.a + Math.PI + ((i - 4) / 9) * Math.PI
        const r = (r0 + r1) / 2 + 0.03
        const [dx, dz] = [Math.cos(a), Math.sin(a)]
        const f = new Line(
          tx + dx * r + dz,
          tz + dz * r - dx,
          tx + dx * r - dz,
          tz + dz * r + dx
        ).flip()
        rosette(k, f, 1, base + h * 0.36, 0.46, white, 0.12)
      }
    base += h
  }
  // Tapering ribs run from the ground to the balcony.
  for (let i = 0; i < 8; i++) {
    const a = p.a + ((i + 0.5) / 8) * Math.PI * 2
    const at = (r: number, h: number): [number, number, number] => [
      tx + Math.cos(a) * r,
      h,
      tz + Math.sin(a) * r
    ]
    k.m.bar(at(8.6, y - 0.5), at(3.5, base + 0.2), 0.34, hex('#f7efdc'), L.WHITE)
  }
  k.m.lathe(
    tx,
    base,
    tz,
    [
      [3, 0],
      [3.7, 0.2],
      [3.7, 0.4],
      [2.6, 0.4]
    ],
    seg,
    L.WHITE,
    white
  )
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    k.pillar(tx + Math.cos(a) * 3.5, base + 0.4, tz + Math.sin(a) * 3.5, 0.09, 0.8, white, false)
  }
  k.m.lathe(
    tx,
    base + 1.2,
    tz,
    [
      [3.6, 0],
      [3.6, 0.14],
      [3.3, 0.14]
    ],
    seg,
    L.WHITE,
    white
  )
  k.m.lathe(
    tx,
    base + 0.4,
    tz,
    [
      [2.5, 0],
      [2.5, 2.3]
    ],
    seg,
    L.HV_ARCADE,
    hex('#f2d9a2')
  )
  k.m.lathe(
    tx,
    base + 2.6,
    tz,
    [
      [2.5, 0],
      [3.5, 0.05],
      [3.4, 0.45],
      [2.9, 0.5]
    ],
    seg,
    L.WHITE,
    maroon
  )
  k.m.lathe(
    tx,
    base + 3.1,
    tz,
    [
      [3.2, 0],
      [2.9, 0.9],
      [2.1, 1.7],
      [0.9, 2.2],
      [0.3, 2.35],
      [0.3, 2.8],
      [0.01, 3]
    ],
    seg,
    L.WHITE,
    white
  )
  k.s.prism(ring(tx, tz, 5.4, 12), y - 1, base)
  // The splayed wings, their tops higher at the outer edge.
  for (const e of [-1, 1]) {
    const inner = p.at(cx + 1, e * 5)
    const outer = p.at(cx - 4.5, e * 15)
    const f = e > 0 ? new Line(...outer, ...inner) : new Line(...inner, ...outer)
    const top = (s: number) => y + 12.4 + 2.6 * (e > 0 ? 1 - s / f.len : s / f.len)
    for (const [o, side] of [
      [0, 1],
      [-0.6, -1]
    ])
      k.face(
        f.at(0, y - 1, o),
        f.at(f.len, y - 1, o),
        f.at(f.len, top(f.len), o),
        f.at(0, top(0), o),
        [f.dz * side, 0, -f.dx * side],
        L.WHITE,
        pink
      )
    k.face(
      f.at(0, top(0), 0),
      f.at(f.len, top(f.len), 0),
      f.at(f.len, top(f.len), -0.6),
      f.at(0, top(0), -0.6),
      [0, 1, 0],
      L.WHITE,
      white
    )
    for (const s of [0, f.len])
      k.face(
        f.at(s, y - 1, 0),
        f.at(s, y - 1, -0.6),
        f.at(s, top(s), -0.6),
        f.at(s, top(s), 0),
        [f.dx * (s ? 1 : -1), 0, f.dz * (s ? 1 : -1)],
        L.WHITE,
        white
      )
    rosette(k, f, f.len * 0.42, y + 11, 0.7, hex('#f4efc8'), 0.12)
    rosette(k, f, f.len * 0.62, y + 6.5, 0.7, hex('#f4efc8'), 0.12)
    k.block(f, 0, f.len, y - 1, y + 12, -0.6, 0)
  }
  for (const [u, v, s] of [
    [-30, -14, 1],
    [-31, 13, 1.1],
    [-26, -22, 0.9]
  ])
    k.tree(TREE.ashoka, ...p.at(u, v), s)
}

/** Saraswati Bhawan in Gulab Bagh: the old Victoria Hall, a cream library with arcades, corner kiosks, and a central dome. */
export function saraswati(k: Kit) {
  const p = new Plan(1027, 599, 0.17)
  const tone = hex('#efe0c0')
  const red = hex('#b4604a')
  const y = Math.max(k.high(p.rect(-14, -22, 14, 22)), k.g(1027, 599)) + 0.9
  const arched: Win = {
    w: 1.3,
    h: 2.6,
    sill: 0.8,
    gap: 3.4,
    kind: 'cusp',
    fill: 'shutter',
    depth: 0.4
  }
  const body = (q: Point[], n: number) =>
    k.mass(
      q,
      y - 2.4,
      [
        { h: 2.4, layer: L.ASHLAR, tone: hex('#cdb994') },
        ...Array.from(
          { length: n },
          (_, i): Storey => ({ h: 4.7, win: arched, band: true, eave: i === n - 1 ? 1 : 0.6 })
        )
      ],
      { crown: 'rail', tone, trim: red }
    )
  body(p.rect(-14, -22, 13, -9), 2)
  body(p.rect(-12, 10, 10, 22), 2)
  body(p.rect(-9, -9, 9, 10), 2)
  // Arcaded verandahs on both long sides.
  for (const f of [p.line(-9, 10, -9, -9), p.line(9, -9, 9, 10)]) {
    cloister(k, f, y, 4, 3, 7, cream)
    k.slab(
      [f.flat(0), f.flat(f.len), f.flat(f.len, 3.6), f.flat(0, 3.6)].reverse() as Point[],
      y - 2.4,
      y,
      L.MARBLE,
      pale,
      L.ASHLAR
    )
  }
  const roof = y + 9.4
  for (const [u, v] of [
    [-12.4, -20.4],
    [11.4, -20.4],
    [-12.4, -10.6],
    [11.4, -10.6],
    [-10.4, 20.4],
    [8.4, 20.4]
  ]) {
    const [x, z] = p.at(u, v)
    k.chhatri(x, roof, z, 1.5, 2.4, cream, { sides: 8, dome: pale })
  }
  const [cx, cz] = p.at(0, 0.5)
  k.tower(
    cx,
    cz,
    4.4,
    roof - 0.3,
    [
      {
        h: 3.4,
        win: { ...arched, h: 2, sill: 0.6, gap: 2.4, fill: 'glass' },
        band: true,
        eave: 0.9
      }
    ],
    { sides: 12, tone, trim: red, dome: pale }
  )
  // Porch and steps on the garden side.
  const f = p.line(-12, 4, -12, -3)
  k.stairs(f, 0.6, f.len - 0.6, 3.4, k.g(...f.flat(3.5, 3.4)), 0, y, marble)
  for (const [u, v, s] of [
    [-26, -16, 1.3],
    [-24, 14, 1.4],
    [22, -14, 1.3],
    [24, 12, 1.2]
  ])
    k.tree(TREE.neem, ...p.at(u, v), s)
  fountain(k, ...p.at(-24, 0), 3)
}

/** The domed heart of the lakeside resort: a cluster of ribbed domes over the lobby, courts, and a long pool. */
export function udaivilas(k: Kit) {
  const x = -1099
  const z = -91
  const tone = hex('#edcf96')
  const y = Math.max(k.g(x, z), k.high(rect(x - 18, z - 18, x + 18, z + 18))) + 0.3
  const lobby: Win = { w: 1.8, h: 3, sill: 0.1, gap: 3, kind: 'cusp', fill: 'dark', depth: 0.7 }
  const wall: Storey[] = [{ h: 2 }, { h: 4.6, win: lobby, band: true, eave: 1.1 }]
  k.mass(ring(x, z, 14, 12, 0.13), y - 2, wall, { crown: 'rail', tone })
  const drum: Storey[] = [
    {
      h: 2.6,
      win: { ...lobby, w: 0.9, h: 1.5, sill: 0.5, gap: 1.9, fill: 'jali' },
      band: true,
      eave: 0.7
    }
  ]
  k.tower(x, z, 6.6, y + 4.6, drum, { sides: 16, tone, dome: cream })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    const r = i % 2 ? 15.5 : 13
    const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r]
    const q = i % 2 ? 4.6 : 3.4
    k.tower(
      px,
      pz,
      q,
      y - 2,
      [
        { h: 2 },
        { h: i % 2 ? 5.4 : 4.4, win: { ...lobby, w: 1.1, h: 2.4, gap: 2.4 }, band: true, eave: 0.8 }
      ],
      { sides: 12, tone, dome: cream }
    )
  }
  // Cloister to the entrance court, and a reflecting pool with a pavilion.
  const f = new Line(x - 8, z + 26, x + 14, z + 32)
  cloister(k, f.flip(), y, 3.8, 3, 7, cream)
  const pool = [f.flat(1, -5), f.flat(21, -5), f.flat(21, -11), f.flat(1, -11)]
  k.slab(pool, y - 1, y + 0.3, L.MARBLE, marble)
  k.m.cap(
    [f.flat(1.6, -5.6), f.flat(20.4, -5.6), f.flat(20.4, -10.4), f.flat(1.6, -10.4)],
    y + 0.34,
    L.POOL,
    hex('#1f6f86')
  )
  const [cx, cz] = f.flat(11, -8)
  k.chhatri(cx, y + 0.3, cz, 1.6, 2.6, cream, { dome: cream })
  for (const [dx, dz, s] of [
    [-24, 10, 1.2],
    [22, 16, 1.3],
    [-20, -22, 1.2]
  ])
    k.tree(TREE.neem, x + dx, z + dz, s)
  for (const [dx, dz] of [
    [-22, 0],
    [18, 24],
    [24, 4]
  ])
    k.tree(TREE.ashoka, x + dx, z + dz, 0.9)
  udaiCascade(k)
  udaiPool(k)
}

const SAND = hex('#ecd9ad')
const LAWN = hex('#cfe0a0')

/** A marble column that carries a lotus bowl. */
function bowlColumn(k: Kit, x: number, y: number, z: number) {
  k.m.lathe(
    x,
    y,
    z,
    [
      [0.5, 0],
      [0.5, 0.3],
      [0.3, 0.42],
      [0.26, 2.7],
      [0.44, 2.9],
      [0.2, 3.02],
      [0.62, 3.3],
      [0.66, 3.42],
      [0.01, 3.44]
    ],
    10,
    L.MARBLE,
    marble
  )
  k.s.box(x, y, z, 0.4, 3.3, 0.4, 1, 0)
}

/** The garden that steps down from the lobby to the lake, with a tiled water channel down its middle. */
function udaiCascade(k: Kit) {
  const [z0, z1, zc] = [-116, -84, -100]
  const xs = [-1078, -1060, -1040, -1020, -1003]
  const lake = 591.2
  const tops = xs.slice(0, -1).map((x, i) => k.high(rect(x, z0, xs[i + 1], z1)) + 0.2)
  for (let i = 1; i < tops.length; i++) tops[i] = Math.min(tops[i], tops[i - 1] - 1.3)
  for (let i = 0; i < 4; i++) {
    const [x0, x1, y] = [xs[i], xs[i + 1], tops[i]]
    const next = i < 3 ? tops[i + 1] : lake
    const p = rect(x0, z0, x1, z1)
    k.slab(p, Math.min(k.low(p), lake) - 2, y, L.LUSH, LAWN, L.ASHLAR, SAND)
    // Paved walks beside the channel, then the channel and its kerbs.
    for (const e of [-1, 1])
      k.m.cap(
        rect(x0, zc + e * 2.6 - 1.2, x1, zc + e * 2.6 + 1.2),
        y + 0.02,
        L.PAVER,
        hex('#e6d6b6')
      )
    k.m.cap(rect(x0 + 0.6, zc - 1.1, x1, zc + 1.1), y + 0.05, L.POOL, hex('#2f7fb0'))
    for (const e of [-1, 1])
      k.m.box((x0 + x1) / 2, y, zc + e * 1.25, (x1 - x0) / 2, 0.16, 0.15, 1, 0, L.MARBLE, marble)
    const east = new Line(x1, z0, x1, z1)
    k.band(east, 0, east.len, y - 0.3, y, 0.1, marble)
    // Water slides down the wall to the next level.
    k.panel(
      east,
      zc - 1.1 - z0,
      zc + 1.1 - z0,
      Math.max(next, lake - 0.2),
      y + 0.05,
      0.05,
      L.POOL,
      hex('#5fa6cf')
    )
    k.crown(east, 0, zc - 3.8 - z0, y, 'rail', SAND)
    k.crown(east, zc + 3.8 - z0, east.len, y, 'rail', SAND)
    if (i < 3)
      for (const e of [-1, 1]) {
        const c = zc + e * 2.6 - z0
        k.stairs(east, c - 1.2, c + 1.2, (y - next) * 1.7, next, 0, y, hex('#e6d6b6'), L.PAVER)
      }
    else
      for (const e of [-1, 1]) {
        const c = zc + e * 2.6 - z0
        k.crown(east, c - 1.2, c + 1.2, y, 'rail', SAND)
      }
    k.crown(new Line(x0, z0, x1, z0), 0, x1 - x0, y, 'rail', SAND)
    k.crown(new Line(x1, z1, x0, z1), 0, x1 - x0, y, 'rail', SAND)
    for (const e of [-1, 1]) {
      k.tree(TREE.ashoka, (x0 + x1) / 2, zc + e * 5.2, 0.75, y)
      bowlColumn(k, x1 - 1.3, y, zc + e * 5)
      k.tree(TREE.flower, x0 + 3, zc + e * 12.5, 0.8, y)
    }
  }
  // Steps from the lobby lawn onto the first level.
  const west = new Line(xs[0], z1, xs[0], z0)
  const drop = tops[0] - k.g(xs[0] - 3, zc)
  if (drop > 0.3)
    k.stairs(west, 12, 20, drop * 1.7, tops[0] - drop, 0, tops[0], hex('#e6d6b6'), L.PAVER)
  for (const z of [z0 + 1.6, z1 - 1.6])
    k.chhatri(xs[4] - 1.6, tops[3], z, 1.3, 2.4, SAND, { dome: cream, tip: TONE.brass })
}

/** The long dark pool with a pavilion standing in it, and the lawn below it at the lake. */
function udaiPool(k: Kit) {
  const lake = 591.2
  const deck = rect(-1092, -5, -1062, 62)
  const y = k.high(deck) + 0.2
  k.slab(deck, k.low(deck) - 2, y, L.PAVER, hex('#e8dcc2'), L.ASHLAR, SAND)
  const pool = rect(-1084, 2, -1072, 56)
  k.m.cap(pool, y + 0.05, L.POOL, hex('#1d4f80'))
  for (let i = 0; i < 4; i++) {
    const f = new Line(...pool[i], ...pool[(i + 1) % 4])
    k.bar(f, -0.3, f.len + 0.3, y, y + 0.14, 0, 0.3, L.MARBLE, marble)
  }
  k.chhatri(-1078, y + 0.05, 20, 2.1, 3.1, SAND, { dome: cream, tip: TONE.brass, plinth: 0.45 })
  // Loungers under white umbrellas along the lake side of the pool.
  for (let z = 6; z <= 54; z += 6) {
    for (const e of [-0.9, 0.9]) {
      k.m.box(-1067.5, y + 0.22, z + e, 0.95, 0.1, 0.33, 1, 0, L.WHITE, white, 1, true, true)
      k.m.box(-1068.2, y + 0.3, z + e, 0.28, 0.32, 0.33, 0.9, 0, L.WHITE, white, 1)
    }
    k.s.box(-1067.5, y, z, 1, 0.4, 1.3, 1, 0)
    if (z % 12 === 6) parasol(k, -1066, y, z, hex('#f4f1e8'), hex('#cfcabb'))
  }
  const east = new Line(-1062, -5, -1062, 62)
  const lawn = rect(-1062, -5, -1043, 62)
  const ly = k.high(lawn) + 0.2
  k.slab(lawn, lake - 3, ly, L.LUSH, LAWN, L.ASHLAR, SAND)
  k.crown(east, 0, 30.5, y, 'rail', SAND)
  k.crown(east, 36.5, east.len, y, 'rail', SAND)
  k.stairs(east, 30.5, 36.5, (y - ly) * 1.7, ly, 0, y, hex('#e6d6b6'), L.PAVER)
  // Steps up from the hotel side.
  const west = new Line(-1092, 62, -1092, -5)
  const gy = k.g(-1096, 28)
  k.stairs(west, 30, 38, (y - gy) * 1.7, gy, 0, y, hex('#e6d6b6'), L.PAVER)
  k.crown(new Line(-1062, 62, -1092, 62), 0, 30, y, 'rail', SAND)
  k.crown(new Line(-1092, -5, -1062, -5), 0, 30, y, 'rail', SAND)
  const shore = new Line(-1043, -5, -1043, 62)
  k.crown(shore, 0, shore.len, ly, 'rail', SAND)
  k.crown(new Line(-1043, 62, -1062, 62), 0, 19, ly, 'rail', SAND)
  k.crown(new Line(-1062, -5, -1043, -5), 0, 19, ly, 'rail', SAND)
  for (const z of [-3.2, 28.5, 60.2])
    k.chhatri(-1044.8, ly, z, 1.3, 2.4, SAND, { dome: cream, tip: TONE.brass })
  for (const z of [8, 49]) k.tree(TREE.neem, -1053, z, 1, ly)
  for (const z of [0, 20, 40, 60]) k.tree(TREE.flower, -1094.5, z, 0.9)
  for (const z of [14, 43]) {
    k.tree(TREE.palm, -1048, z, 1, ly)
    k.lamp(-1058, z, 3.4, ly)
  }
}
