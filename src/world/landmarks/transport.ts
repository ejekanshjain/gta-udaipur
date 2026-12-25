import type { Point } from '../data'
import { L } from '../layers'
import { hex, type Rgb } from '../mesh'
import { bulb } from '../props'
import { type Tiler, TREE } from '../tile'
import { type Kit, Line, ring, type Storey, TONE, turned, type V3, type Win } from './kit'
import { outward, Plan } from './lake'

const { white, cream, pale } = TONE

/** 5 x 7 letter shapes. Each number is one row, with the leftmost dot in bit 4. */
const FONT: Record<string, readonly number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  Y: [17, 17, 10, 4, 4, 4, 4],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 6, 8, 16, 31],
  '6': [14, 16, 16, 30, 17, 17, 14],
  '8': [14, 17, 17, 14, 17, 17, 14]
}

/** Calls put for each horizontal run of dots, in letter units: x from the text's centre, y up from its base. */
export function letters(
  text: string,
  put: (x0: number, x1: number, y0: number, y1: number) => void
) {
  const wide = text.length * 6 - 1
  for (let i = 0; i < text.length; i++) {
    const rows = FONT[text[i]]
    if (!rows) continue
    for (let r = 0; r < 7; r++)
      for (let c = 0; c < 5; c++) {
        if (!(rows[r] & (16 >> c))) continue
        let e = c
        while (e < 4 && rows[r] & (16 >> (e + 1))) e++
        const x = i * 6 - wide / 2
        put(x + c, x + e + 1, 6 - r, 7 - r)
        c = e
      }
  }
}

/** Raised lettering on a wall, readable from outside. h is the letter height. */
export function sign(
  k: Kit,
  f: Line,
  s: number,
  y: number,
  h: number,
  o: number,
  text: string,
  tone: Rgb
) {
  if (!k.fine) return
  const u = h / 7
  // s runs right to left for a reader outside, so x is flipped.
  letters(text, (x0, x1, y0, y1) =>
    k.panel(f, s - x1 * u, s - x0 * u, y + y0 * u, y + y1 * u + 0.004, o, L.PAINT, tone)
  )
}

/** Maharana Pratap Airport: runway, taxiways, aprons, terminal, tower, hangars, car park, and fence. */
export function airport(k: Kit, t: Tiler) {
  const { airport: a } = t.w.h
  const y = t.ground.at(20940, -4818)
  runway(k, a.runway[0], a.runway[a.runway.length - 1], y)
  const slab = (p: readonly Point[], lift: number, layer: number, tone: Rgb) =>
    k.m.cap(outward(p), y + lift, layer, tone, 1 / 6)
  // The two busy aprons and the small stands by the hangars.
  for (const i of [3, 7, 8, 9])
    if (a.aprons[i]) slab(a.aprons[i], 0.045, L.CONCRETE, hex('#c9c8c0'))
  for (const w of a.taxiways) {
    strip(k, w, 18, y + 0.055, L.ASPHALT, hex('#cfcfcb'))
    strip(k, w, 0.35, y + 0.085, L.PAINT, hex('#e8bf2c'))
  }
  for (const w of a.stands) strip(k, w, 0.3, y + 0.09, L.PAINT, hex('#e8bf2c'))
  terminal(k, y)
  // Lights under the canopy, where cars set travellers down.
  for (let i = 0; i < 6; i++) {
    const [x, z] = [20916 + i * 14, -4847.5 - i * 1.6]
    bulb(k.m, x, k.g(x, z) + 4.7, z, 0.2, 0.5, 0.44)
    k.lamps.push(x, k.g(x, z) + 4.5, z)
  }
  hangars(k, a.buildings, y)
  tower(k, 21288.5, -4941, y)
  carPark(k, y)
  fence(k, t, a.pad)
}

/** A flat ribbon along a polyline. */
function strip(k: Kit, p: readonly Point[], w: number, y: number, layer: number, tone: Rgb) {
  for (let i = 0; i < p.length - 1; i++) {
    const f = new Line(...p[i], ...p[i + 1])
    // Overlap each joint a little so bends have no gaps.
    const e = Math.min(w * 0.25, 3)
    k.face(
      f.at(-e, y, w / 2),
      f.at(f.len + e, y, w / 2),
      f.at(f.len + e, y, -w / 2),
      f.at(-e, y, -w / 2),
      [0, 1, 0],
      layer,
      tone,
      1 / 6
    )
  }
}

/** The 2,277 m runway. Its collision is one flat sheet with bevelled edges, so wheels never catch. */
function runway(k: Kit, a: Point, b: Point, y: number) {
  const f = new Line(...a, ...b)
  const half = 22.5
  const top = y + 0.12
  const s0 = -45
  const s1 = f.len + 45
  const n = Math.round((s1 - s0) / 60)
  const lay = (
    p: number,
    q: number,
    l: number,
    r: number,
    h: number,
    layer: number,
    tone: Rgb,
    uv = 1 / 8
  ) =>
    k.face(f.at(p, h, r), f.at(q, h, r), f.at(q, h, l), f.at(p, h, l), [0, 1, 0], layer, tone, uv)
  for (let i = 0; i < n; i++) {
    const p = s0 + ((s1 - s0) * i) / n
    const q = s0 + ((s1 - s0) * (i + 1)) / n
    lay(p, q, -half, half, top, L.ASPHALT, i % 2 ? hex('#d6d6d4') : hex('#cfcfcd'))
    for (const e of [-1, 1])
      k.face(
        f.at(p, top, e * half),
        f.at(q, top, e * half),
        f.at(q, y, e * (half + 7)),
        f.at(p, y, e * (half + 7)),
        [0, 1, 0],
        L.ASPHALT,
        hex('#a9a69c'),
        1 / 8
      )
  }
  for (const [s, d] of [
    [s0, -1],
    [s1, 1]
  ])
    k.face(
      f.at(s, top, half),
      f.at(s, top, -half),
      f.at(s + d * 8, y, -half),
      f.at(s + d * 8, y, half),
      [0, 1, 0],
      L.ASPHALT,
      hex('#a9a69c'),
      1 / 8
    )
  k.s.quad(f.at(s0, top, half), f.at(s1, top, half), f.at(s1, top, -half), f.at(s0, top, -half))
  for (const e of [-1, 1])
    k.s.quad(
      f.at(s0, top, e * half),
      f.at(s1, top, e * half),
      f.at(s1, y - 0.1, e * (half + 7)),
      f.at(s0, y - 0.1, e * (half + 7))
    )
  for (const [s, d] of [
    [s0, -1],
    [s1, 1]
  ])
    k.s.quad(
      f.at(s, top, half),
      f.at(s, top, -half),
      f.at(s + d * 8, y - 0.1, -half),
      f.at(s + d * 8, y - 0.1, half)
    )
  const m = top + 0.02
  const paint = hex('#f2f1ea')
  for (let s = 90; s < f.len - 90; s += 50) lay(s, s + 30, -0.45, 0.45, m, L.PAINT, paint)
  for (const e of [-1, 1])
    for (let i = 0; i < n; i++)
      lay(
        (f.len * i) / n,
        (f.len * (i + 1)) / n,
        e * (half - 1.6) - 0.45,
        e * (half - 1.6) + 0.45,
        m,
        L.PAINT,
        paint
      )
  for (const [text, end] of [
    ['08', 0],
    ['26', 1]
  ] as const) {
    // d points down the runway, away from the threshold.
    const at = (d: number, r: number): V3 => (end ? f.at(f.len - d, m, r) : f.at(d, m, -r))
    const box = (d0: number, d1: number, r0: number, r1: number, tone = paint, up = 0) => {
      const q = [at(d0, r0), at(d1, r0), at(d1, r1), at(d0, r1)]
      for (const v of q) v[1] += up
      k.face(q[0], q[1], q[2], q[3], [0, 1, 0], L.PAINT, tone)
    }
    for (let i = 0; i < 6; i++)
      for (const e of [-1, 1]) box(6, 36, e * (3 + i * 3) - 0.9, e * (3 + i * 3) + 0.9)
    letters(text, (x0, x1, y0, y1) => box(46 + y0 * 3, 46 + y1 * 3, x0 * 1.1, x1 * 1.1))
    for (const e of [-1, 1]) {
      box(300, 345, e * 9 - 3, e * 9 + 3)
      for (const [d, c] of [
        [150, 3],
        [450, 2],
        [600, 1]
      ])
        for (let i = 0; i < c; i++) box(d, d + 22.5, e * (8 + i * 3) - 0.9, e * (8 + i * 3) + 0.9)
    }
    // Rubber left by landings, and arrows on the blast pad.
    for (const [r, w] of [
      [-3.6, 1.6],
      [3.4, 1.8],
      [-5.4, 0.8],
      [5.6, 0.7]
    ])
      box(180, 520, r - w / 2, r + w / 2, hex('#4b4a49'), -0.008)
    for (let i = 0; i < 8; i++) {
      const [x, , z] = at(-2, (i - 3.5) * 5.5)
      k.m.box(
        x,
        top,
        z,
        0.18,
        0.28,
        0.18,
        f.dx,
        f.dz,
        L.PAINT,
        i % 2 ? hex('#4be07a') : hex('#e5483c'),
        1
      )
    }
    // Approach lights on frangible poles.
    for (let d = 1; d <= 6; d++)
      for (const r of [-2, 0, 2]) {
        const [x, , z] = at(-60 - d * 30, r)
        k.m.box(x, k.g(x, z), z, 0.05, 1.2, 0.05, 1, 0, L.PAINT, hex('#e08a2c'), 1, false)
        k.m.box(x, k.g(x, z) + 1.2, z, 0.16, 0.16, 0.16, 1, 0, L.PAINT, white, 1)
        k.lamps.push(x, k.g(x, z) + 1.3, z)
      }
  }
  for (let s = 0; s <= f.len; s += 60)
    for (const e of [-1, 1]) {
      const [x, z] = f.flat(s, e * (half + 1.5))
      k.m.box(x, y, z, 0.14, 0.42, 0.14, 1, 0, L.PAINT, hex('#ffe9a8'), 1)
      k.lamps.push(x, y + 0.5, z)
    }
  // Windsock.
  const [wx, wz] = f.flat(420, 62)
  k.m.tube(wx, y - 0.5, wz, 0.09, 0.06, 6.5, 6, L.STRIPE, hex('#f0f0ee'))
  k.limb(
    [
      [wx, y + 5.8, wz, 0.42],
      [wx + 1.2, y + 5.6, wz + 0.5, 0.34],
      [wx + 2.8, y + 5.1, wz + 1.1, 0.2]
    ],
    hex('#ef6a2a'),
    8,
    L.PAINT
  )
}

/** The terminal: a glass hall under a folded roof, sandstone porches with chhatris, and two jet bridges. */
function terminal(k: Kit, y: number) {
  const p = new Plan(20941, -4818, -0.129)
  const land = hex('#dfc08e')
  const glass: Win = {
    w: 3.4,
    h: 3.4,
    sill: 0.4,
    gap: 4.4,
    kind: 'rect',
    fill: 'glass',
    depth: 0.35
  }
  const podium: Storey[] = [{ h: 0.6 }, { h: 4.6, win: glass, band: true }]
  k.mass(p.rect(-53, -33, 53, 40), y - 0.3, podium, {
    tone: hex('#e9e7df'),
    trim: white,
    crown: 'plain'
  })
  const deck = y + 4.9
  k.mass(
    p.rect(-48, -29, 48, 24),
    deck,
    [{ h: 0.8 }, { h: 8, win: { ...glass, w: 5.4, h: 7, gap: 6, depth: 0.25 } }, { h: 0.6 }],
    { tone: hex('#e4e2da'), trim: white, crown: 'none' }
  )
  for (const s of [-1, 1])
    k.mass(
      p.rect(s > 0 ? 48 : -53, -33, s > 0 ? 53 : -48, 26),
      deck,
      [{ h: 7.4, win: { ...glass, w: 1.4, gap: 3 }, band: true }],
      { tone: hex('#e9e7df'), trim: white, crown: 'plain' }
    )
  // Diamond glazing bars on the street front.
  const front = p.line(-48, -29, 48, -29)
  const y0 = deck + 0.9
  const y1 = deck + 8.8
  if (k.fine)
    for (let i = 0; i < 12; i++) {
      const a = i * 8
      const m = (y0 + y1) / 2
      for (const [s, u, e, v] of [
        [a, m, a + 4, y1],
        [a + 4, y1, a + 8, m],
        [a, m, a + 4, y0],
        [a + 4, y0, a + 8, m]
      ])
        k.m.bar(front.at(s, u, 0.18), front.at(e, v, 0.18), 0.09, white)
    }
  // Folded roof plates that jut out over both fronts.
  const folds = 14
  const base = y + 14.6
  const fold = (i: number) => base + (i % 2 ? 2.7 : 0)
  for (let i = 0; i < folds; i++) {
    const u0 = -56 + (112 * i) / folds
    const u1 = -56 + (112 * (i + 1)) / folds
    const n = (u: number, v: number, h: number): V3 => {
      const [x, z] = p.at(u, v)
      return [x, h, z]
    }
    const tip = (j: number) => (j % 2 ? 4.5 : 0)
    const a = n(u0, -38 - tip(i), fold(i))
    const b = n(u1, -38 - tip(i + 1), fold(i + 1))
    const c = n(u1, 31, fold(i + 1))
    const d = n(u0, 31, fold(i))
    k.face(a, b, c, d, [0, 1, 0], L.TIN, hex('#dfe3e3'), 1 / 2)
    const drop = (q: V3): V3 => [q[0], q[1] - 0.45, q[2]]
    k.face(drop(a), drop(b), drop(c), drop(d), [0, -1, 0], L.PAINT, hex('#d6d5cd'))
    const [ox, oz] = p.at(0, 1)
    k.face(a, b, drop(b), drop(a), [p.x - ox, 0, p.z - oz], L.PAINT, white)
    k.face(c, d, drop(d), drop(c), [ox - p.x, 0, oz - p.z], L.PAINT, white)
  }
  k.s.prism(p.rect(-56, -38, 56, 31), base - 0.4, base + 1)
  for (let i = 0; i <= 7; i++) {
    const [x, z] = p.at(-49 + i * 14, -36.4)
    k.pillar(x, y, z, 0.42, 14.4, white)
  }
  // Two sandstone porches give the glass hall its Mewari accent.
  for (const u of [-24, 24]) {
    const f = p.line(u - 8, -33, u + 8, -33)
    k.arcade(f, 0, 16, y, y + 6.2, 3, 5.4, 0.7, land, { r: 0.42, layer: L.ASHLAR })
    const e = 5.4
    k.bar(f, 0, 16, y + 6.2, y + 6.7, 0, e, L.ASHLAR, land)
    k.block(f, 0, 16, y + 6.2, y + 6.7, 0, e)
    k.eave(f, 0, 16, y + 6.7, 1.3, cream, 1.6, e)
    k.crown(f, 0, 16, y + 6.7, 'rail', cream, L.WHITE, e)
    for (const s of [2, 14])
      k.chhatri(...at(f, s, 3.4, y + 6.7), 1.3, 2.2, land, {
        dome: cream,
        tip: TONE.brass,
        solid: false
      })
    k.chhatri(...at(f, 8, 3.2, y + 6.7), 1.9, 2.6, land, {
      dome: cream,
      tip: TONE.brass,
      solid: false
    })
  }
  // Blue name board, and the same name on the air side.
  for (const [f, s, o] of [
    [front, 48, 0.5],
    [p.line(48, 24, -48, 24), 48, 0.5]
  ] as const) {
    k.bar(f, s - 21, s + 21, deck + 6, deck + 8.4, 0.2, o, L.PAINT, hex('#1f4f9c'))
    sign(k, f, s, deck + 6.5, 1.4, o + 0.03, 'MAHARANA PRATAP AIRPORT', white)
  }
  // Drop-off canopy over the kerb lane.
  for (let i = 0; i < 9; i++) {
    const u = -44 + i * 11
    const [x, z] = p.at(u, -42.6)
    k.pillar(x, y, z, 0.28, 5.3, white)
    const f = p.line(u - 5.5, -43, u + 5.5, -43)
    k.face(
      f.at(0, y + 5.9, -4),
      f.at(11, y + 5.9, -4),
      f.at(11, y + 5.3, 1),
      f.at(0, y + 5.3, 1),
      [0, 1, 0],
      L.TIN,
      hex('#cfd8d8')
    )
    k.face(
      f.at(0, y + 5.3, 1),
      f.at(11, y + 5.3, 1),
      f.at(11, y + 6.4, 10.4),
      f.at(0, y + 6.4, 10.4),
      [0, 1, 0],
      L.TIN,
      hex('#cfd8d8')
    )
    k.face(
      f.at(0, y + 5.7, -4),
      f.at(11, y + 5.7, -4),
      f.at(11, y + 5.1, 1),
      f.at(0, y + 5.1, 1),
      [0, -1, 0],
      L.PAINT,
      white
    )
    k.face(
      f.at(0, y + 5.1, 1),
      f.at(11, y + 5.1, 1),
      f.at(11, y + 6.2, 10.4),
      f.at(0, y + 6.2, 10.4),
      [0, -1, 0],
      L.PAINT,
      white
    )
    k.panel(f, 0, 11, y + 6.2, y + 6.4, 10.4, L.PAINT, white)
  }
  // Rotundas and jet bridges on the apron side.
  for (const u of [-23, 23]) {
    const [x, z] = p.at(u, 45)
    k.m.lathe(
      x,
      y,
      z,
      [
        [4.4, 0],
        [4.4, 3.2],
        [4.7, 3.3],
        [4.7, 4],
        [4.4, 4.1],
        [4.4, 8.6],
        [4.8, 8.7],
        [4.8, 9.2],
        [0.01, 9.7]
      ],
      k.fine ? 24 : 10,
      L.WHITE,
      hex('#eceae2')
    )
    k.m.lathe(
      x,
      y,
      z,
      [
        [4.46, 5.2],
        [4.46, 7.6]
      ],
      24,
      L.PAINT,
      hex('#3c4a52')
    )
    k.s.prism(ring(x, z, 4.5, 12), y, y + 9.4)
    const e = Math.sign(u)
    const tip: Point = [u + e * 9, 64]
    const f = p.line(u + e * 2, 48.4, ...tip)
    k.bar(f, 0, f.len, y + 4.3, y + 7.2, -1.7, 1.7, L.TIN, hex('#dfe4e4'))
    for (const o of [1.72, -1.72]) {
      const q = o > 0 ? f : f.flip()
      if (k.fine)
        // Green glass between the white braces of the bridge's truss.
        for (let s = 1; s < f.len - 2; s += 2.4) {
          k.panel(q, s, s + 2.1, y + 4.9, y + 6.8, 1.72, L.PAINT, hex('#4f7468'))
          k.m.bar(q.at(s, y + 4.9, 1.76), q.at(s + 2.1, y + 6.8, 1.76), 0.05, white)
          k.m.bar(q.at(s, y + 6.8, 1.76), q.at(s + 2.1, y + 4.9, 1.76), 0.05, white)
        }
    }
    k.block(f, 0, f.len, y + 4.3, y + 7.2, -1.7, 1.7)
    const cab = f.part(f.len - 0.5, f.len + 3.2)
    k.bar(cab, 0, 3.7, y + 4.1, y + 7.5, -2.3, 2.3, L.PAINT, hex('#c9d0d2'))
    k.block(cab, 0, 3.7, y + 4.1, y + 7.5, -2.3, 2.3)
    for (const o of [-1.5, 1.5])
      k.m.bar(f.at(f.len - 4, y + 0.6, o), f.at(f.len - 4, y + 4.4, o), 0.16, hex('#e0b53a'))
    for (const o of [-1.5, 1.5]) {
      const [wx, wz] = f.flat(f.len - 4, o)
      k.m.box(wx, y, wz, 0.55, 1.1, 0.25, f.dx, f.dz, L.PAINT, TONE.black, 1)
    }
    k.block(f, f.len - 4.6, f.len - 3.4, y, y + 4.4, -1.8, 1.8)
  }
}

const at = (f: Line, s: number, o: number, y: number): [number, number, number] => {
  const [x, z] = f.flat(s, o)
  return [x, y, z]
}

/** Vaulted hangars and plain service blocks on their surveyed outlines. */
function hangars(k: Kit, list: readonly Point[][], y: number) {
  for (let i = 1; i < list.length; i++) {
    const p = outward(list[i])
    if (p.length !== 4 && i !== 5) {
      k.mass(
        p,
        y - 0.4,
        [
          { h: 0.8 },
          {
            h: 3.8,
            win: { w: 1.5, h: 1.6, sill: 1, gap: 3.6, kind: 'rect', fill: 'glass' },
            band: true
          }
        ],
        { tone: hex('#e8d9b8'), crown: 'plain' }
      )
      continue
    }
    const sides = p.map((q, j) => new Line(...q, ...p[(j + 1) % p.length]))
    const big = sides.length === 4 && Math.min(sides[0].len, sides[1].len) > 17
    if (!big) {
      k.mass(
        p,
        y - 0.4,
        [
          { h: 0.8 },
          {
            h: 3.6,
            win: { w: 1.4, h: 1.6, sill: 1, gap: 3.4, kind: 'rect', fill: 'glass' },
            band: true
          },
          {
            h: 3.4,
            win: { w: 1.4, h: 1.6, sill: 0.8, gap: 3.4, kind: 'rect', fill: 'glass' },
            band: true
          }
        ],
        { tone: hex('#e6d2a9'), crown: 'plain' }
      )
      continue
    }
    const j = sides[0].len > sides[1].len ? 0 : 1
    const f = sides[j]
    const w = sides[(j + 1) % 4].len
    const h = 9
    const rise = 3.6
    k.s.prism(p, y - 0.4, y + h + 1.4)
    const arcs = k.fine ? 12 : 5
    const pt = (a: number): [number, number] => [
      -w / 2 + Math.cos(Math.PI - a) * (w / 2) * 1.02,
      y + h + Math.sin(a) * rise
    ]
    k.panel(f, 0, f.len, y - 0.4, y + h, 0, L.TIN, hex('#c9d2d4'), 1 / 2)
    k.panel(sides[(j + 2) % 4], 0, f.len, y - 0.4, y + h, 0, L.TIN, hex('#c9d2d4'), 1 / 2)
    for (let q = 0; q < arcs; q++) {
      const [o0, h0] = pt((Math.PI * q) / arcs)
      const [o1, h1] = pt((Math.PI * (q + 1)) / arcs)
      k.face(
        f.at(-0.5, h0, o0),
        f.at(f.len + 0.5, h0, o0),
        f.at(f.len + 0.5, h1, o1),
        f.at(-0.5, h1, o1),
        [0, 1, 0],
        L.TIN,
        hex('#a9bcc2'),
        1 / 2
      )
      for (const [s, d] of [
        [0, -1],
        [f.len, 1]
      ])
        k.face(
          f.at(s, y + h, o0),
          f.at(s, y + h, o1),
          f.at(s, h1, o1),
          f.at(s, h0, o0),
          [f.dx * d, 0, f.dz * d],
          L.TIN,
          hex('#b9c5c8'),
          1 / 2
        )
    }
    for (const q of [1, 3]) {
      // Sliding doors in alternating panels fill both gable ends.
      const e = sides[(j + q) % 4]
      const n = Math.max(3, Math.round(e.len / 5))
      k.panel(e, 0, e.len, y - 0.4, y + h, 0, L.TIN, hex('#b9c5c8'), 1 / 2)
      for (let c = 0; c < n; c++)
        k.bar(
          e,
          0.8 + ((e.len - 1.6) * c) / n,
          0.7 + ((e.len - 1.6) * (c + 1)) / n,
          y,
          y + h - 1.4,
          0,
          c % 2 ? 0.16 : 0.3,
          L.TIN,
          c % 2 ? hex('#7f9aa6') : hex('#8ba7b3'),
          false,
          1 / 2
        )
    }
  }
}

/** The control tower: a tapering shaft, a glazed cab that leans outward, and a radio mast. */
function tower(k: Kit, x: number, z: number, y: number) {
  k.mass(
    turned(x, z, 7, 9, -0.13),
    y - 0.4,
    [
      {
        h: 4.6,
        win: { w: 1.4, h: 1.7, sill: 1.6, gap: 3.4, kind: 'rect', fill: 'glass' },
        band: true
      }
    ],
    { tone: hex('#e6d2a9'), crown: 'plain' }
  )
  k.m.lathe(
    x,
    y,
    z,
    [
      [3, 0],
      [2.5, 20],
      [4.4, 22],
      [4.4, 23]
    ],
    8,
    L.WHITE,
    hex('#eee7d6'),
    0,
    Math.PI / 8
  )
  for (const h of [8, 12, 16])
    k.m.lathe(
      x,
      y + h,
      z,
      [
        [2.85, 0],
        [3, 0.1],
        [3, 0.4],
        [2.75, 0.5]
      ],
      8,
      L.WHITE,
      hex('#c2703f'),
      0,
      Math.PI / 8
    )
  k.m.lathe(
    x,
    y + 23,
    z,
    [
      [4.3, 0],
      [4.9, 3.2]
    ],
    8,
    L.OF_GLASS,
    hex('#b8d8dc'),
    0,
    Math.PI / 8
  )
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8
    k.m.bar(
      [x + Math.cos(a) * 4.35, y + 23, z + Math.sin(a) * 4.35],
      [x + Math.cos(a) * 4.95, y + 26.2, z + Math.sin(a) * 4.95],
      0.09,
      white
    )
  }
  k.m.lathe(
    x,
    y + 26.2,
    z,
    [
      [4.9, 0],
      [5.5, 0.1],
      [5.5, 0.6],
      [2, 1.3],
      [0.01, 1.4]
    ],
    8,
    L.WHITE,
    white,
    0,
    Math.PI / 8
  )
  k.m.lathe(
    x,
    y + 23,
    z,
    [
      [4.4, 0],
      [5.6, 0.02],
      [5.6, 0.16],
      [4.4, 0.18]
    ],
    8,
    L.CONCRETE,
    TONE.grey,
    0,
    Math.PI / 8
  )
  k.m.tube(x, y + 27.5, z, 0.12, 0.04, 7, 5, L.PAINT, hex('#d8432f'))
  k.s.prism(ring(x, z, 3, 8), y, y + 22)
  k.s.prism(ring(x, z, 5, 8), y + 22, y + 27)
}

/** Marked bays, shade trees, and lamps between the car park lanes. */
function carPark(k: Kit, y: number) {
  const p = new Plan(21037, -4992, -0.129)
  const park = p.rect(-46, -44, 46, 42)
  k.drape(park, L.ASPHALT, hex('#c9c7c1'), 0.03, 1 / 6)
  if (k.fine)
    for (let r = 0; r < 6; r++)
      for (let i = 0; i <= 26; i++) {
        const v = -39 + i * 2.7
        const u = -38 + r * 14.4
        const f = p.line(u, v, u + 5, v)
        k.face(
          f.at(0, y + 0.06, 0.06),
          f.at(5, y + 0.06, 0.06),
          f.at(5, y + 0.06, -0.06),
          f.at(0, y + 0.06, -0.06),
          [0, 1, 0],
          L.PAINT,
          white
        )
      }
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 6; i++) {
      const [x, z] = p.at(-28 + r * 28, -40 + i * 15)
      k.tree(i % 2 ? TREE.palm : TREE.ashoka, x, z, 1)
      if (i % 2) k.lamp(...p.at(-14 + r * 28, -40 + i * 15), 6)
    }
}

/** Security wall round the airfield, left open where a mapped road crosses it. */
function fence(k: Kit, t: Tiler, pad: readonly Point[]) {
  const [a, b, c, d] = pad
  const u = new Line(...a, ...b)
  // The land side bends inward so the terminal and car park stay outside.
  const line: Point[] = [a, u.flat(560, 0), u.flat(640, -92), u.flat(690, -96)]
  const rest: Point[] = [u.flat(832, -96), u.flat(1190, -96), u.flat(1240, 0), b, c, d, a]
  const tone = hex('#ddd6c4')
  for (const run of [line, rest])
    for (let i = 0; i < run.length - 1; i++) {
      const f = new Line(...run[i], ...run[i + 1])
      const n = Math.max(1, Math.round(f.len / 24))
      for (let j = 0; j < n; j++) {
        const s0 = (f.len * j) / n
        const s1 = (f.len * (j + 1)) / n
        if (
          [0.1, 0.35, 0.65, 0.9].some(q =>
            t.w.nearestRoad(...f.flat(s0 + (s1 - s0) * q), 9, e => t.w.edgeClass[e] <= 5)
          )
        )
          continue
        const g0 = k.g(...f.flat(s0))
        const g1 = k.g(...f.flat(s1))
        const lo = Math.min(g0, g1) - 1
        const hi = Math.max(g0, g1) + 2.3
        k.bar(f, s0, s1, lo, hi, -0.12, 0.12, L.WHITE, tone, false, 1 / 4)
        k.block(f, s0, s1, lo, hi, -0.15, 0.15)
        k.bar(
          f,
          s0 - 0.2,
          s0 + 0.2,
          lo,
          hi + 0.25,
          -0.2,
          0.2,
          L.CONCRETE,
          j % 2 ? hex('#3f3f3f') : white,
          false
        )
        if (k.fine)
          for (const h of [0.25, 0.5])
            k.m.bar(f.at(s0, hi + h, 0), f.at(s1, hi + h, 0), 0.02, TONE.iron)
      }
    }
}

/** Udaipur City station: pink frontage with domes, two covered platforms, and a footbridge. */
export function station(k: Kit) {
  const p = new Plan(1627.5, 948, 0.0605)
  const pink = hex('#e3a78c')
  const trim = hex('#f4e3c2')
  const floor = k.g(...p.at(0.5, 0)) + 0.95
  const win: Win = {
    w: 1.4,
    h: 2.3,
    sill: 0.8,
    gap: 3.4,
    kind: 'cusp',
    fill: 'dark',
    depth: 0.35,
    hood: true
  }
  const o = { tone: pink, trim, crown: 'merlon' as const }
  const two: Storey[] = [
    { h: 2.8, band: true },
    { h: 4.6, win, band: true, eave: 0.9 },
    { h: 4, win: { ...win, h: 1.8 }, band: true, eave: 0.8 }
  ]
  const one: Storey[] = [
    { h: 2.8, band: true },
    { h: 4.6, win, band: true, eave: 1 }
  ]
  k.mass(p.rect(-20, -48, -8.4, -12), floor - 2.8, two, { ...o, blank: [2] })
  k.mass(p.rect(-20, 12, -8.4, 48), floor - 2.8, two, { ...o, blank: [0] })
  k.mass(p.rect(-18, 48, -8.4, 88), floor - 2.8, one, { ...o, blank: [0] })
  k.mass(p.rect(-18, -84, -8.4, -48), floor - 2.8, one, { ...o, blank: [2] })
  // Central hall with a tall porch, open right through to platform 1.
  const hall: [number, number][] = [
    [-12, -4.2],
    [4.2, 12]
  ]
  for (const [a, b] of hall)
    k.mass(
      p.rect(-22, a, -8.4, b),
      floor - 2.8,
      [
        { h: 2.8 },
        { h: 9.6, win: { ...win, w: 2.2, h: 5.6, gap: 5, fill: 'glass' }, band: true, eave: 1 }
      ],
      { ...o, blank: a < 0 ? [2] : [0] }
    )
  const over = p.rect(-22, -4.2, -8.4, 4.2)
  k.mass(over, floor + 6.2, [{ h: 3.4, band: true }], { ...o, blank: [0, 2] })
  k.ceiling(over, floor + 6.2, trim)
  k.slab(p.rect(-22, -4.2, -8.4, 4.2), floor - 2.8, floor, L.MARBLE, pale)
  for (const v of [-4.2, 4.2]) {
    const f = v < 0 ? p.line(-22, v, -8.4, v).flip() : p.line(-22, v, -8.4, v)
    k.panel(f, 0, f.len, floor, floor + 6.2, 0.02, L.WHITE, trim)
  }
  const face = p.line(-22, 12, -22, -12)
  k.arcade(face, 3, 21, floor, floor + 6.4, 3, 4.4, 0.7, trim, { r: 0.45 })
  k.bar(face, 3, 21, floor + 6.4, floor + 7, 0, 4.4, L.WHITE, trim)
  k.block(face, 3, 21, floor + 6.4, floor + 7, 0, 4.4)
  k.slab(
    [face.flat(3, 0), face.flat(21, 0), face.flat(21, 4.6), face.flat(3, 4.6)].reverse(),
    floor - 2.5,
    floor,
    L.MARBLE,
    pale
  )
  k.crown(face, 3, 21, floor + 7, 'rail', trim, L.WHITE, 4.4)
  k.eave(face, 3, 21, floor + 7, 1.1, trim, 1.6, 4.4)
  const g = k.g(...face.flat(12, 7))
  k.stairs(face, 3, 21, 4.6 + (floor - g) * 2.4, g, 4.6, floor, TONE.grey, L.PAVER)
  k.bar(face, 4, 20, floor + 7.6, floor + 9.5, 0.1, 0.4, L.PAINT, hex('#f0c22e'))
  sign(k, face, 12, floor + 8, 1.15, 0.43, 'UDAIPUR CITY', TONE.black)
  const roof = floor + 9.6
  k.tower(
    ...p.at(-15, 0),
    4.6,
    roof,
    [{ h: 3.2, win: { ...win, hood: false }, band: true, eave: 1 }],
    { tone: pink, trim, dome: trim }
  )
  for (const v of [-10, 10]) k.chhatri(...at3(p, -20, v, roof), 1.6, 2.6, trim, { dome: pale })
  for (const v of [-46, 46])
    k.chhatri(...at3(p, -14, v, floor + 8.6), 2.2, 2.8, trim, { sides: 8, dome: pale })
  // A sandstone gateway with three kiosks opens the yard, as at the real station.
  const red = hex('#c98a63')
  const way = p.line(-46, 11, -46, -11)
  const yg = k.g(...p.at(-46, 0))
  for (const q of [0, 6.2, 14.8, 21]) {
    k.bar(way, q, q + 1.1, yg - 0.6, yg + 5.2, -1, 0.1, L.ASHLAR, red)
    k.block(way, q, q + 1.1, yg - 0.6, yg + 5.2, -1, 0.1)
    k.bar(way, q - 0.15, q + 1.25, yg + 4.6, yg + 5.2, -1.15, 0.25, L.ASHLAR, red)
  }
  k.bar(way, -0.6, 22.7, yg + 5.2, yg + 6.1, -1.2, 0.3, L.ASHLAR, red)
  k.block(way, -0.6, 22.7, yg + 5.2, yg + 6.1, -1.2, 0.3)
  k.crown(way, -0.6, 22.7, yg + 6.1, 'merlon', trim, L.WHITE, 0.2)
  for (const [q, half] of [
    [3.6, 0.95],
    [18.5, 0.95]
  ])
    k.chhatri(...way.at(q, yg + 6.1, -0.45), half, 1.9, trim, { dome: trim })
  k.chhatri(...way.at(11.05, yg + 6.1, -0.45), 1.7, 2.3, trim, {
    roof: 'bangla',
    hz: 0.9,
    turn: Math.atan2(way.dz, way.dx)
  })
  // Platforms follow the gentle fall of the track.
  platform(k, p, -8.4, 9.4, -128, 128, [-3.5, 5.5])
  platform(k, p, 18, 27, -110, 96, [22.5])
  footbridge(k, p, -62)
}

const at3 = (p: Plan, u: number, v: number, y: number): [number, number, number] => {
  const [x, z] = p.at(u, v)
  return [x, y, z]
}

/** A raised platform with a tactile edge, benches, and a shed roof on steel posts. */
function platform(
  k: Kit,
  p: Plan,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  posts: readonly number[]
) {
  const n = Math.round((v1 - v0) / 16)
  const h = (v: number) => k.g(...p.at((u0 + u1) / 2, v)) + 0.95
  const q = (u: number, v: number, y: number): V3 => {
    const [x, z] = p.at(u, v)
    return [x, y, z]
  }
  const side = p.at(1, 0)
  const ux = side[0] - p.x
  const uz = side[1] - p.z
  const blue = hex('#7fa6bd')
  for (let i = 0; i < n; i++) {
    const a = v0 + ((v1 - v0) * i) / n
    const b = v0 + ((v1 - v0) * (i + 1)) / n
    const ya = h(a)
    const yb = h(b)
    k.face(
      q(u0, a, ya),
      q(u1, a, ya),
      q(u1, b, yb),
      q(u0, b, yb),
      [0, 1, 0],
      L.PAVER,
      hex('#d9d4c8'),
      1 / 3
    )
    for (const [u, d] of [
      [u0, -1],
      [u1, 1]
    ]) {
      k.face(
        q(u, a, ya - 2),
        q(u, b, yb - 2),
        q(u, b, yb),
        q(u, a, ya),
        [ux * d, 0, uz * d],
        L.CONCRETE,
        hex('#cfc9ba')
      )
      k.s.quad(q(u, a, ya - 2), q(u, b, yb - 2), q(u, b, yb), q(u, a, ya))
      const e = u - d * 0.7
      if (d > 0 || posts.length === 1)
        k.face(
          q(e - 0.2, a, ya + 0.012),
          q(e + 0.2, a, ya + 0.012),
          q(e + 0.2, b, yb + 0.012),
          q(e - 0.2, b, yb + 0.012),
          [0, 1, 0],
          L.PAINT,
          hex('#e9c02f')
        )
    }
    k.s.quad(q(u0, a, ya), q(u1, a, ya), q(u1, b, yb), q(u0, b, yb))
    if (i === 0 || i === n - 1) continue
    // Shed roof: a shallow gable of blue sheeting with a truss at each bay.
    const mid = (u0 + u1) / 2
    for (const [e, d] of [
      [u0 + 0.4, -1],
      [u1 + 0.4, 1]
    ]) {
      k.face(
        q(mid, a, ya + 6),
        q(mid, b, yb + 6),
        q(e, b, yb + 4.9),
        q(e, a, ya + 4.9),
        [0, 1, 0],
        L.TIN,
        blue,
        1 / 2
      )
      k.face(
        q(mid, a, ya + 5.9),
        q(mid, b, yb + 5.9),
        q(e, b, yb + 4.8),
        q(e, a, ya + 4.8),
        [0, -1, 0],
        L.TIN,
        hex('#a9b5b8'),
        1 / 2
      )
      k.face(
        q(e, a, ya + 4.6),
        q(e, b, yb + 4.6),
        q(e, b, yb + 4.95),
        q(e, a, ya + 4.95),
        [ux * d, 0, uz * d],
        L.PAINT,
        hex('#4f7f9b')
      )
    }
    for (const u of posts) {
      const [x, z] = p.at(u, a)
      k.m.box(x, ya, z, 0.16, 5, 0.16, 1, 0, L.PAINT, hex('#c2743f'), 1, false)
      k.s.box(x, ya, z, 0.2, 5, 0.2, 1, 0)
      if (k.fine)
        for (const e of [-1, 1])
          k.m.bar(q(u, a, ya + 4), q(u + e * 1.5, a, ya + 5.1), 0.05, hex('#c2743f'))
    }
    k.m.bar(q(u0 + 0.6, a, ya + 4.95), q(u1 + 0.2, a, ya + 4.95), 0.07, TONE.iron)
    if (i % 2 && k.fine) {
      const [x, z] = p.at(posts[0] + 1.4, a + 3)
      const y = (ya + yb) / 2
      k.m.box(x, y + 0.4, z, 0.28, 0.08, 1.4, 1, 0, L.WOOD, hex('#c9824f'), 1, true, true)
      for (const e of [-1, 1])
        k.m.box(x, y - 0.1, z + e, 0.2, 0.5, 0.06, 1, 0, L.PAINT, TONE.iron, 1, false)
      k.s.box(x, y - 0.1, z, 0.28, 0.55, 1.4, 1, 0)
    }
  }
  // Slopes at both ends lead down to the track bed.
  for (const [v, d] of [
    [v0, -1],
    [v1, 1]
  ]) {
    const e = v + d * 7
    const lo = k.g(...p.at((u0 + u1) / 2, e))
    k.face(
      q(u0, v, h(v)),
      q(u1, v, h(v)),
      q(u1, e, lo),
      q(u0, e, lo),
      [0, 1, 0],
      L.PAVER,
      hex('#d2ccbf')
    )
    k.s.quad(q(u0, v, h(v)), q(u1, v, h(v)), q(u1, e, lo), q(u0, e, lo))
    for (const [u, w] of [
      [u0, -1],
      [u1, 1]
    ])
      k.face(
        q(u, v, h(v) - 1.4),
        q(u, e, lo - 1),
        q(u, e, lo),
        q(u, v, h(v)),
        [ux * w, 0, uz * w],
        L.CONCRETE,
        hex('#cfc9ba')
      )
  }
}

/** A steel footbridge over the tracks with a flight of steps on each platform. */
function footbridge(k: Kit, p: Plan, v: number) {
  const green = hex('#5d8f86')
  const y = k.g(...p.at(4, v)) + 0.95
  const top = y + 7.4
  const span = p.line(1.6, v - 1.6, 26.6, v - 1.6)
  k.bar(span, 0, span.len, top - 0.35, top, -3.2, 0, L.CONCRETE, hex('#cfc9ba'))
  k.block(span, 0, span.len, top - 0.35, top, -3.2, 0)
  const far = span.part(0, span.len, -3.2)
  for (const f of [span, far.flip()]) {
    for (let s = 0; s <= f.len + 0.01; s += f.len / 10) {
      k.m.bar(f.at(s, top, -0.05), f.at(s, top + 2.6, -0.05), 0.06, green)
      if (s < f.len - 1)
        k.m.bar(f.at(s, top, -0.05), f.at(s + f.len / 10, top + 1.2, -0.05), 0.035, green)
    }
    for (const h of [0.6, 1.2, 2.6])
      k.m.bar(f.at(0, top + h, -0.05), f.at(f.len, top + h, -0.05), 0.05, green)
  }
  // Rails stop where the stairs leave on the south side.
  k.block(span, 0, span.len, top, top + 1.2, -0.1, 0)
  k.block(far, 2.9, 17.3, top, top + 1.2, 0, 0.1)
  k.block(far, 20.2, span.len, top, top + 1.2, 0, 0.1)
  for (const s of [0, span.len]) k.block(span, s - 0.06, s + 0.06, top, top + 1.2, -3.2, 0)
  k.face(
    span.at(-0.5, top + 2.75, 0.6),
    span.at(span.len + 0.5, top + 2.75, 0.6),
    span.at(span.len + 0.5, top + 3.3, -1.6),
    span.at(-0.5, top + 3.3, -1.6),
    [0, 1, 0],
    L.TIN,
    hex('#8fb3c2'),
    1 / 2
  )
  k.face(
    span.at(-0.5, top + 2.75, -3.8),
    span.at(span.len + 0.5, top + 2.75, -3.8),
    span.at(span.len + 0.5, top + 3.3, -1.6),
    span.at(-0.5, top + 3.3, -1.6),
    [0, 1, 0],
    L.TIN,
    hex('#8fb3c2'),
    1 / 2
  )
  k.face(
    span.at(-0.5, top + 2.65, 0.6),
    span.at(span.len + 0.5, top + 2.65, 0.6),
    span.at(span.len + 0.5, top + 2.65, -3.8),
    span.at(-0.5, top + 2.65, -3.8),
    [0, -1, 0],
    L.TIN,
    hex('#a9b5b8'),
    1 / 2
  )
  for (const s of [0.1, 2.9 + 14.4]) {
    // Each flight runs south along its platform.
    const base = k.g(...p.at(1.6 + s + 1.4, v + 16)) + 0.95
    const f = far.part(s, s + 2.8)
    const run = -(top - base) * 1.75
    k.stairs(f, 0, 2.8, run, base, 0, top, hex('#c9c4b6'), L.CONCRETE, 0.4)
    for (const e of [0, 2.8]) {
      k.m.bar(f.at(e, base + 1, run), f.at(e, top + 1, 0), 0.045, green)
      for (let i = 0; i < 6; i++)
        k.m.bar(
          f.at(e, base + ((top - base) * i) / 6, (run * (6 - i)) / 6),
          f.at(e, base + 1 + ((top - base) * i) / 6, (run * (6 - i)) / 6),
          0.03,
          green
        )
    }
  }
  for (const u of [3, 9, 19, 26]) {
    const [x, z] = p.at(u, v - 1.4)
    const g = k.g(x, z)
    k.m.box(x, g, z, 0.22, top - g - 0.3, 0.22, 1, 0, L.PAINT, green, 1, false)
    k.s.box(x, g, z, 0.25, top - g - 0.3, 0.25, 1, 0)
  }
}
