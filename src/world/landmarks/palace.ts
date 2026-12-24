import type { Point, World } from '../data'
import { L } from '../layers'
import { hex, type Rgb, shade } from '../mesh'
import { TREE } from '../tile'
import { shadows, weather } from './aging'
import { grow, type Kit, Line, rect, ring, type Storey, TONE, type Win } from './kit'

const { buff, cream, pale, ochre } = TONE
const gold = hex('#e9b84e')

const small: Win = { w: 0.7, h: 1.1, sill: 1.5, gap: 8, kind: 'rect', fill: 'dark', depth: 0.35 }
const pane: Win = { w: 1.15, h: 2, sill: 0.8, gap: 3.8, fill: 'shutter', hood: true }
const bare: Win = { ...pane, hood: false }
const close: Win = {
  w: 1.45,
  h: 2.15,
  sill: 0.75,
  gap: 2.7,
  kind: 'round',
  fill: 'dark',
  depth: 0.5
}
const lattice: Win = { w: 1.2, h: 1.8, sill: 0.8, gap: 3.6, fill: 'jali', depth: 0.2 }

/** Plain masonry from under the ground up to a level, so every storey above lines up on sloping land. */
const base = (y0: number, level: number, win?: Win): Storey => ({
  h: level - y0,
  win: win && { ...win, sill: level - y0 - win.h - 1 },
  band: true,
  layer: L.WHITE,
  tone: shade(buff, 0.96)
})

/** A tall window bay that projects from a facade: stacked balconies under one curved roof. */
function stack(
  k: Kit,
  f: Line,
  s: number,
  y: number,
  floors: number,
  w: number,
  tone: Rgb,
  tip?: Rgb
) {
  for (let i = 0; i < floors; i++)
    k.jharokha(f, s, y + i * 3.8 + 0.1, w, 2.5, 1.35, tone, {
      bays: Math.max(1, Math.round(w / 1.4)),
      roof: i === floors - 1 ? undefined : 'flat',
      tip
    })
}

/** The ridge-top complex: old palace, zenana, hotels, gates, forecourts, and the lake bastion. */
export function cityPalace(k: Kit) {
  mardana(k, 607.6)
  forecourt(k)
  gates(k)
  for (const f of [new Line(14, -128, 14, 0), new Line(44, -158, -6, -158).flip()]) k.flood(f)
}

/** The two palace hotels above the lake road, with the battlemented lake wall and Bansi Ghat. */
export function palaceHotels(k: Kit, w: World) {
  fatehPrakash(k)
  shivNiwas(k)
  bastion(k, w)
  k.flood(new Line(-20, 210, -20, 138))
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI
    const [x, z] = [41 + Math.cos(a) * 45, 236 + Math.sin(a) * 45]
    k.lamps.push(x, k.g(x, z) + 0.4, z)
  }
}

/** A box of windows that hangs from a wall on carved brackets. */
function oriel(
  k: Kit,
  f: Line,
  s: number,
  w: number,
  deep: number,
  y: number,
  storeys: Storey[],
  tone: Rgb
) {
  const p = [
    f.flat(s - w / 2, -0.3),
    f.flat(s - w / 2, deep),
    f.flat(s + w / 2, deep),
    f.flat(s + w / 2, -0.3)
  ]
  k.mass(p as Point[], y, storeys, { crown: 'none', tone, trim: cream, blank: [3] })
  if (k.fine)
    for (let i = 0; i <= Math.round(w / 0.9); i++)
      k.bracket(
        f,
        s - w / 2 + 0.15 + ((w - 0.3) * i) / Math.round(w / 0.9),
        y,
        deep,
        1.7,
        0.16,
        cream
      )
}

/** The oldest part: a sheer white wall on Manek Chowk with an entrance tower, hanging bays, and Mor Chowk inside. */
function mardana(k: Kit, court: number) {
  const tone = hex('#f3e9d6')
  const lime = L.STAINED
  /** Raised terrace along the foot of the wall. The palace door and Mor Chowk are level with it. */
  const deck = court + 2.2
  const lone: Win = { w: 0.95, h: 1.7, sill: 1.1, gap: 6.2, kind: 'cusp', fill: 'shutter' }
  const screen: Win = { w: 1.3, h: 1.6, sill: 1, gap: 4.4, kind: 'rect', fill: 'jali', depth: 0.15 }
  const loggia: Win = { w: 2, h: 2.9, sill: 0.5, gap: 2.6, fill: 'dark', depth: 1 }
  const mixed: Storey[] = [
    { h: 3.8, win: lone, layer: lime, band: true },
    { h: 3.8, win: screen, layer: lime, band: true },
    { h: 3.8, win: { ...lone, gap: 4.4 }, layer: lime, band: true, eave: 0.9 }
  ]
  const wall = (p: Point[], rise: number, floors: Storey[], blank: number[] = []) => {
    const y0 = k.low(grow(p, 1)) - 1
    const half = (court + rise - y0) / 2
    k.mass(
      p,
      y0,
      [{ h: half, layer: lime, band: true }, { h: half, layer: lime, band: true }, ...floors],
      {
        crown: 'rail',
        tone,
        trim: cream,
        blank
      }
    )
  }
  // Rain has run down from every moulding of the old front.
  k.age = weather(
    [court + 11, court + 12.5, court + 16.3, court + 20.1, court + 23.9, court + 27.7],
    court,
    0.55
  )
  wall(rect(-30, -128, 14, -98), 11, mixed, [2])
  wall(rect(-30, -98, 14, -52), 12.5, [mixed[0], ...mixed], [0, 2])
  // Mor Chowk stands open in the middle of the third block.
  wall(rect(-30, -52, 14, -46), 11, mixed, [0])
  wall(rect(-30, -28, 14, -22), 11, mixed)
  wall(rect(-30, -46, -18, -28), 11, mixed, [0, 2])
  wall(rect(4, -46, 14, -40.2), 11, mixed, [0, 2])
  wall(rect(4, -33.8, 14, -28), 11, mixed, [0, 2])
  // The doorway's floor carries the terrace through the wall into Mor Chowk.
  k.slab(rect(4, -40.2, 14, -33.8), court - 2, deck, L.MARBLE, hex('#f2ece0'), L.WHITE)
  k.mass(rect(4, -40.2, 14, -33.8), deck + 6.4, [{ h: 2.4, layer: lime }, ...mixed], {
    crown: 'rail',
    tone,
    blank: [0, 2]
  })
  k.age = null
  morChowk(k, deck)
  // The southern range is all open arcades.
  const south = rect(-28, -22, 14, 0)
  const s0 = k.low(south) - 1
  k.mass(
    south,
    s0,
    [
      { h: deck - s0, layer: lime, band: true },
      { h: 4.6, win: loggia, band: true, eave: 0.8 },
      { h: 4.2, win: { ...loggia, h: 2.6 }, band: true, eave: 0.8 },
      { h: 3.8, win: { ...loggia, w: 1.2, h: 2.1, gap: 1.75 }, band: true, eave: 1 }
    ],
    { crown: 'merlon', tone, trim: cream, blank: [0] }
  )
  const front = new Line(14, -128, 14, 0)
  // The entrance tower: a dark marble door under a golden sun, then latticed floors and an open pavilion.
  const door = front.part(87.8, 94.2, 1.9)
  arch(k, door, deck, 11.9, [[3.2, 2.6, 4]], 6.4, tone, false)
  const grey = hex('#8b8e8a')
  for (const [a, b] of [
    [0.7, 1.9],
    [4.5, 5.7]
  ])
    k.picture(door, a, b, deck, deck + 4.6, 0.05, L.CARVED, grey)
  k.panel(door, 0.7, 5.7, deck + 4.55, deck + 6.1, 0.27, L.MARBLE, grey)
  const [sx, sz] = door.flat(3.2, 0.3)
  k.m.lathe(
    sx,
    deck + 4.7,
    sz,
    [
      [0.1, 0],
      [0.5, 0.12],
      [0.62, 0.6],
      [0.5, 1.08],
      [0.1, 1.2]
    ],
    14,
    L.PAINT,
    gold
  )
  const lattices: Win = {
    w: 1.05,
    h: 1.9,
    sill: 0.8,
    gap: 1.6,
    kind: 'rect',
    fill: 'jali',
    depth: 0.12
  }
  const airy: Win = { w: 1.35, h: 2.4, sill: 0.8, gap: 1.75, fill: 'dark', depth: 0.7 }
  const tower = (s: number, w: number, deep: number, y: number, floors: Storey[], top: number) => {
    const q = [
      front.flat(s - w / 2, -0.3),
      front.flat(s - w / 2, deep),
      front.flat(s + w / 2, deep),
      front.flat(s + w / 2, -0.3)
    ]
    k.mass(
      q as Point[],
      y,
      [{ h: top - y - floors.reduce((t, x) => t + x.h, 0), layer: lime, band: true }, ...floors],
      {
        crown: 'rail',
        tone,
        trim: cream,
        blank: [3]
      }
    )
    const [x, z] = front.flat(s, deep / 2 - 1.4)
    k.chhatri(x, top, z, w / 2 - 0.5, 3, cream, { roof: 'bangla', hz: 2, dome: pale, tip: gold })
    for (const e of [-1, 1]) {
      const [cx, cz] = front.flat(s + e * (w / 2 + 2.4), -1.6)
      k.chhatri(cx, top - 1.6, cz, 1.2, 2.2, cream, { dome: pale, tip: gold })
    }
  }
  const crowded: Storey[] = [
    { h: 3.8, win: lattices, layer: lime, band: true },
    { h: 3.8, win: { ...lone, gap: 2.8 }, layer: lime, band: true, eave: 0.7 },
    { h: 3.8, win: airy, band: true, eave: 0.9 }
  ]
  tower(91, 6.4, 1.9, deck + 6.4, crowded, court + 24.5)
  tower(19, 7, 2.2, court - 2, crowded, court + 26)
  // A great hanging bay with a lattice floor below an open gallery.
  const bay: Storey[] = [
    { h: 3.4, win: { ...lone, gap: 2.8 }, layer: lime, eave: 0.8 },
    { h: 3.2, win: { ...lattices, w: 2.1, gap: 2.4 }, layer: lime, band: true },
    { h: 3.2, win: airy, band: true, eave: 1 }
  ]
  oriel(k, front, 62, 8.4, 1.8, court + 11, bay, tone)
  for (const e of [-2.8, 0, 2.8]) {
    const [x, z] = front.flat(62 + e, 0.7)
    k.bangla(x, court + 20.8, z, 1.4, 1.2, e ? 1.2 : 1.7, Math.PI / 2, pale, gold)
  }
  for (const [s, y] of [
    [50, 16.5],
    [75, 16.5],
    [81.5, 12.8],
    [30, 15]
  ] as const)
    k.jharokha(front, s, court + y, 2, 2.3, 1, cream, { bays: 2, tip: gold })
  // Terrace along the foot of the wall, with broad steps to the door.
  k.slab(rect(14, -108, 17.8, -22), court - 2, deck, L.PAVER, hex('#fff0da'), L.WHITE, tone)
  const edge = front.part(20, 106, 3.8)
  for (const [a, b] of [
    [0, 68],
    [74, 86]
  ])
    k.crown(edge, a, b, deck, 'plain', cream)
  k.stairs(front, 88, 94, 7, court - 0.05, 3.8, deck, TONE.marble)
  // Balconies on the hidden west side.
  const west = new Line(-30, 0, -30, -128)
  for (const [s, y, n, o] of [
    [38, 11, 3, 0],
    [76, 12.5, 4, 0]
  ] as const)
    stack(k, west.part(0, 128, o), s, court + y, n, 3.2, cream)
  // Corner towers rise a storey above the roofs.
  const lantern: Storey[] = [
    { h: 3.8, win: { ...lone, gap: 3 }, layer: lime, band: true },
    { h: 3.8, win: screen, layer: lime, band: true, eave: 0.7 },
    { h: 3.8, win: lattice, band: true, eave: 0.7 },
    { h: 3.4, win: { ...close, w: 1.3, h: 2.3 }, band: true, eave: 1 }
  ]
  for (const [x, z, r, n] of [
    [13, -127, 3.6, 4],
    [-29, -127, 3.4, 4],
    [14, -88, 2.8, 4],
    [-29, -52, 3.6, 4],
    [-28, 0, 3.2, 4]
  ] as const) {
    const y0 = k.g(x, z) - 1.5
    k.tower(
      x,
      z,
      r,
      y0,
      [{ h: court + 11 - y0, layer: lime, band: true }, ...lantern.slice(4 - n)],
      {
        tone,
        dome: pale
      }
    )
  }
  // Rooftop pavilions around the garden court on top of the hill.
  const roof = court + 12.5 + 15.2
  k.mass(rect(-20, -84, 2, -66), roof - 0.5, [{ h: 4.6, win: close, band: true, eave: 1 }], {
    crown: 'rail',
    tone
  })
  k.chhatri(-9, roof + 4.1, -75, 4.6, 3.4, cream, { sides: 8, dome: pale, tip: gold })
  for (const [x, z] of [
    [-19, -83],
    [1, -83],
    [-19, -67],
    [1, -67]
  ])
    k.chhatri(x, roof + 4.1, z, 1.3, 2, cream, { dome: pale, tip: gold })
  for (const [x, z, y] of [
    [-10, -113, 22.4],
    [-9, -11, 14.8]
  ])
    k.chhatri(x, court + y, z, 3.4, 2.9, cream, { roof: 'bangla', hz: 2.2, dome: pale, tip: gold })
  // The skyline from the lake: the garden palace's long gallery with four domed kiosks, and two more
  // clusters of pavilions south of it. All stand on the roofs along the lake edge.
  const sky = hex('#dfcfa9')
  const high = (p: Point[], y0: number, rise: number, kiosks: [number, number, number][]) => {
    const top = k.mass(
      p,
      y0,
      [
        { h: rise, layer: lime, band: true },
        { h: 5.2, win: close, layer: lime, band: true, eave: 1 }
      ],
      { crown: 'rail', tone: sky, trim: cream }
    )
    for (const [x, z, r] of kiosks)
      k.chhatri(x, top, z, r, r * 1.35, sky, { sides: 8, dome: sky, tip: gold })
    return top
  }
  high(rect(-30, -128, -21, -80), court + 22.4, 8.6, [
    [-26, -125.5, 2.3],
    [-26, -111, 2.3],
    [-26, -96.5, 2.3],
    [-26, -82.5, 2.3]
  ])
  const mid = high(rect(-30, -58, -21, -40), court + 22.4, 6, [
    [-27.5, -55.5, 1.5],
    [-27.5, -42.5, 1.5],
    [-23.5, -55.5, 1.2]
  ])
  k.chhatri(-25.5, mid, -49, 2.6, 2.6, sky, { roof: 'bangla', hz: 1.9, dome: sky, tip: gold })
  const end = high(rect(-30, -27, -18, -9), court + 14.6, 8.6, [
    [-27.5, -24.5, 1.5],
    [-27.5, -11.5, 1.5],
    [-20.5, -24.5, 1.2]
  ])
  k.chhatri(-24, end, -18, 2.6, 2.6, sky, { roof: 'bangla', hz: 1.9, dome: sky, tip: gold })
  k.mass(rect(-28, -9, -17, -1), court + 14.6, [{ h: 11.6, win: lone, layer: lime, eave: 0.8 }], {
    crown: 'plain',
    tone: sky,
    trim: cream
  })
}

/** The peacock court: three mosaic peacocks on the east wall, bright balconies, and a marble floor. */
function morChowk(k: Kit, y: number) {
  const inner = rect(-18, -46, 4, -28)
  k.slab(inner, y - 3, y, L.MARBLE, hex('#f2ece0'), L.WHITE)
  const east = new Line(4, -46, 4, -28).flip()
  const frame = hex('#2d5c93')
  for (const [s, b] of [
    [3.2, 0.9],
    [14.8, 0.9],
    [9, 7]
  ]) {
    k.picture(east, s - 1.5, s + 1.5, y + b, y + b + 3, 0.06, L.PEACOCK)
    for (const [a, c, d, e] of [
      [-1.8, -1.5, b, b + 3],
      [1.5, 1.8, b, b + 3],
      [-1.8, 1.8, b + 3, b + 3.3],
      [-1.8, 1.8, b - 0.3, b]
    ])
      k.bar(east, s + a, s + c, y + d, y + e, 0, 0.2, L.PAINT, frame)
    k.eave(east, s - 2.1, s + 2.1, y + b + 3.8, 0.8, cream, 1.4)
  }
  // Green and blue glass covers the two facing balconies.
  const north = new Line(4, -46, -18, -46)
  const south = new Line(-18, -28, 4, -28)
  for (const f of [north, south])
    k.jharokha(f, 11, y + 5.4, 5, 2.6, 1.4, hex('#5f9c8a'), {
      bays: 3,
      roofTone: hex('#4d7fae'),
      tip: gold,
      back: 'green'
    })
  for (const [x, z] of [
    [-16, -44.5],
    [2.6, -44.5],
    [-16, -29.5],
    [2.6, -29.5]
  ])
    k.lamp(x, z, 3, y)
}

/** Laxmi Chowk behind the queens' palace: arcaded wings around a court players can enter, and the residence south of it. */
export function laxmiChowk(k: Kit) {
  const y0 = 595
  const court = 606.9
  // Wings around Laxmi Chowk. The east wing has a gateway to the forecourt side.
  const y = 603
  const wings: Storey[] = [
    base(y, court + 0.2),
    { h: 4.2, win: pane, band: true },
    { h: 3.8, win: close, band: true },
    { h: 3.6, win: pane, band: true, eave: 0.8 }
  ]
  k.mass(rect(-18, 2, 22, 13), y, wings, { crown: 'rail', blank: [0, 3] })
  k.mass(rect(-18, 82, 22, 92), y0 + 5, [base(y0 + 5, court + 0.2), ...wings.slice(1)], {
    crown: 'rail',
    blank: [3]
  })
  k.mass(rect(12, 13, 22, 34), y, wings.slice(0, 3), { crown: 'rail', blank: [0, 2] })
  k.mass(rect(12, 41, 22, 82), y, wings.slice(0, 3), { crown: 'rail', blank: [0, 2] })
  const inner = rect(-18, 13, 12, 82)
  k.slab(inner, 602, court + 0.2, L.PAVER, hex('#fff3dc'), L.PAVER)
  passage(k, 12, 34, 22, 41, court + 0.2, 5, 8.2)
  // A colonnade lines the court on three sides.
  const cy = court + 0.2
  for (const [f, n] of [
    [new Line(12, 15.6, -18, 15.6), 9],
    [new Line(-18, 79.4, 12, 79.4), 9],
    [new Line(-15.4, 15.6, -15.4, 79.4).flip(), 18]
  ] as const) {
    const q = f.flip()
    k.arcade(q, 0, q.len, cy, cy + 3.7, n, 0, 0.4, cream, { r: 0.17 })
    k.bar(q, 0, q.len, cy + 3.7, cy + 3.95, -2.7, 0.05, L.WHITE, cream)
    k.block(q, 0, q.len, cy + 3.7, cy + 3.95, -2.7, 0.05)
    k.eave(q, 0, q.len, cy + 3.95, 0.8, cream, 3)
    k.crown(q, 0, q.len, cy + 3.95, 'rail', pale)
  }
  // The painted pavilion and the shade trees in the middle of Laxmi Chowk.
  k.slab(ring(-3, 47, 4.2, 8, Math.PI / 8), cy - 0.2, cy + 0.45, L.MARBLE, TONE.marble)
  k.chhatri(-3, cy + 0.45, 47, 1.9, 2.7, pale, { sides: 8 })
  k.tree(TREE.neem, 6, 26, 1, cy)
  k.tree(TREE.neem, 5, 68, 1.1, cy)
  for (const [x, z] of [
    [21, 3],
    [21, 91]
  ]) {
    const b = k.g(x, z) - 1.5
    k.tower(
      x,
      z,
      3,
      b,
      [
        base(b, court + 4.4),
        { h: 3.8, win: pane, band: true },
        { h: 3.6, win: pane, band: true, eave: 0.7 },
        { h: 3.2, win: close, band: true, eave: 0.9 }
      ],
      { dome: pale }
    )
  }
  // The private residence south of the zenana, in a plainer European style.
  const res = rect(-16, 95, 24, 108)
  const r0 = k.low(res) - 1
  const eu: Win = { w: 1.2, h: 2.2, sill: 0.8, gap: 3, kind: 'round', fill: 'green' }
  k.mass(res, r0, [base(r0, 603.6), { h: 4.4, win: eu, band: true, eave: 0.8 }], {
    crown: 'rail',
    tone: cream,
    batter: 0.4
  })
}

/** A roofed gateway through a wing that runs along x. Its floor is level at y and its opening is clear. */
function passage(
  k: Kit,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  h: number,
  total: number,
  tone = buff
) {
  const e = new Line(x1, z0, x1, z1)
  const w = new Line(x0, z1, x0, z0)
  const wide = z1 - z0
  for (const f of [e, w]) {
    k.wall(
      f,
      0,
      wide,
      y,
      y + total,
      [{ s: wide / 2, w: wide - 2, y, top: y + h, kind: 'cusp', fill: 'open', depth: 1 }],
      L.WHITE,
      tone,
      cream
    )
    k.bar(f, 0, wide, y + h + 0.6, y + h + 0.85, 0, 0.16, L.WHITE, cream)
    k.wall(
      f,
      0.6,
      wide - 0.6,
      y + h + 1.2,
      y + h + 4,
      k.row(0.6, wide - 0.6, y + h + 1.2, { ...pane, gap: 2 }),
      L.WHITE,
      tone,
      cream,
      0.05
    )
    k.crown(f, 0, wide, y + total, 'rail', cream)
  }
  const n = new Line(x0, z0 + 1, x1, z0 + 1).flip()
  const s = new Line(x0, z1 - 1, x1, z1 - 1)
  for (const f of [n, s]) k.panel(f, 0, f.len, y, y + h, 0, L.WHITE, cream)
  k.ceiling(rect(x0, z0, x1, z1), y + h - 0.4, cream)
  k.m.cap(rect(x0, z0, x1, z1), y + total, L.CONCRETE, TONE.grey)
  k.slab(rect(x0, z0, x1, z1), y - 3, y, L.PAVER, hex('#fff3dc'))
  k.s.prism(rect(x0, z0, x1, z0 + 1), y, y + total)
  k.s.prism(rect(x0, z1 - 1, x1, z1), y, y + total)
  k.s.prism(rect(x0, z0, x1, z1), y + h, y + total)
}

/** The lake-facing hotel wing: five arcaded floors on a tall plinth, between domed octagonal towers. */
function fatehPrakash(k: Kit) {
  const [lv, step] = [605.2, 4.9]
  const roof = lv + step * 5
  const hall = rect(-20, 134, 6, 182)
  const y0 = k.low(grow(hall, 1)) - 1.2
  const tone = hex('#dbc4a0')
  const trim = hex('#e4d5b8')
  const small: Win = { w: 1, h: 1.9, sill: 1.2, gap: 6.5, kind: 'round', fill: 'shutter' }
  const floors = (win: Win): Storey[] =>
    Array.from({ length: 5 }, (_, i) => ({
      h: step,
      win,
      band: true,
      eave: i === 4 ? 1.1 : 0.85,
      layer: L.STAINED
    }))
  const lines = Array.from({ length: 6 }, (_, i) => lv + i * step)
  k.age = weather(lines, y0 + 2, 0.6, 0.5)
  const foot = (y: number): Storey => ({
    ...base(y, lv, { ...small, h: 1.3, kind: 'rect', fill: 'dark', depth: 0.3 }),
    layer: L.STAINED,
    tone
  })
  // The lake front below stands 0.7 m before this body, so its deep arches have room.
  const body = rect(-19.3, 134, 6, 182)
  k.mass(body, y0, [foot(y0), ...floors(small)], { crown: 'rail', tone, trim, blank: [3] })
  // The lake front: plain ends with one small window, and two runs of seven close arches beside the middle tower.
  const west = new Line(-20, 182, -20, 134)
  const arches: Win = { w: 1.35, h: 2.7, sill: 0.9, gap: 1.95, kind: 'round', fill: 'shutter' }
  const plain = { tone, trim, layer: L.STAINED }
  k.facade(west, y0, [foot(y0)], plain)
  const cuts: [number, number, Win][] = [
    [0, 6.6, { ...small, gap: 5 }],
    [6.6, 20.6, { ...arches, depth: 0.55 }],
    [20.6, 27.4, { ...small, gap: 9 }],
    [27.4, 41.4, { ...arches, depth: 0.55 }],
    [41.4, 48, { ...small, gap: 5 }]
  ]
  for (const [s0, s1, win] of cuts) k.facade(west, lv, floors(win), plain, s0, s1)
  k.block(west, 0, 48, y0, roof, -0.8, 0)
  k.bar(west, 0, 48, roof - 0.3, roof + 0.03, -0.8, 0, L.WHITE, trim)
  shadows(k, west, 0, 48, lines.slice(1), tone)
  // Domed towers at the corners stand one open floor above the roof.
  const tall = (r: number): Storey[] => [
    ...floors({ ...small, h: 2.2 }),
    {
      h: 4.6,
      win: { ...arches, w: r * 0.5, h: 2.9, fill: 'dark' },
      band: true,
      eave: 1.1,
      tone
    }
  ]
  for (const [x, z, r] of [
    [-20, 134, 4.2],
    [-20, 182, 3.6],
    [6, 134, 4],
    [6, 182, 3.6]
  ]) {
    const b = k.g(x, z) - 1.5
    k.tower(x, z, r, b, [foot(b), ...tall(r)], { dome: pale, tone, trim })
  }
  // The middle tower steps out of the front and carries a room under a curved roof.
  const bay: Point[] = [
    west.flat(20.8, -0.5),
    west.flat(20.8, 1),
    west.flat(22.2, 2.6),
    west.flat(25.8, 2.6),
    west.flat(27.2, 1),
    west.flat(27.2, -0.5)
  ]
  const b0 = k.low(grow(bay, 1)) - 1
  const close: Win = { ...arches, gap: 1.75, w: 1.2 }
  k.mass(
    bay,
    b0,
    [foot(b0), ...floors(close), { h: 4.6, win: close, band: true, eave: 1, layer: L.STAINED }],
    { crown: 'none', tone, trim, blank: [5] }
  )
  k.age = null
  const [mx, mz] = west.flat(24, 1)
  k.dome(mx, roof + 4.6, mz, 2.9, pale)
  // A plainer block stands back on the roof, as every photo from the lake shows.
  k.mass(rect(-8, 142, 4, 174), roof, [{ h: 3.4, win: { ...small, gap: 4 }, eave: 0.7 }], {
    crown: 'plain',
    tone,
    trim
  })
  // The lower range runs on to the round tower.
  const range = rect(-15, 186, 4, 208)
  const r0 = k.low(grow(range, 1)) - 1.2
  k.age = weather([609.4, 613.6, 617.4], r0 + 1, 0.6, 0.4)
  k.mass(
    range,
    r0,
    [
      { ...base(r0, 605.2, small), layer: L.STAINED, tone },
      { h: 4.2, win: { ...small, pair: 1.7, gap: 5 }, band: true, layer: L.STAINED },
      { h: 4.2, win: { ...lattice, gap: 3.2 }, band: true, eave: 0.5, layer: L.STAINED },
      { h: 3.8, win: { ...small, gap: 3.4 }, band: true, eave: 0.9, layer: L.STAINED }
    ],
    { crown: 'rail', batter: 0.7, tone, trim }
  )
  k.age = null
  // An entrance with a pediment, as seen from the lake road.
  const f = new Line(-15, 208, -15, 186)
  k.wall(
    f.part(7, 15, 1.6),
    0,
    8,
    r0,
    597.4,
    [{ s: 4, w: 2.2, y: k.g(-17, 197), top: 596.6, kind: 'round', fill: 'door', depth: 0.8 }],
    L.WHITE,
    pale
  )
  k.block(f, 7, 15, r0, 597.4, 0, 1.6)
  k.bar(f, 6.8, 15.2, 597.2, 597.5, 0, 1.8, L.WHITE, pale)
  for (const s of [7, 15]) k.bar(f, s - 0.02, s + 0.02, r0, 597.3, 0, 1.6, L.WHITE, pale, false)
  // Terrace restaurant on the roof.
  for (const z of [190, 196, 202]) parasol(k, -9, 617.4, z)
  const b = k.g(-13, 212) - 1.5
  k.tower(
    -13,
    212,
    5.6,
    b,
    [
      base(b, 605.2, small),
      { h: 4.2, win: { ...small, h: 1.9, w: 1 }, band: true, tone },
      { h: 4.2, win: { ...small, h: 1.9, w: 1 }, band: true, tone },
      { h: 5, win: { ...pane, hood: false }, band: true, eave: 1, tone }
    ],
    { sides: 16, dome: pale, domeScale: 0.98, tone }
  )
}

/** A cafe umbrella over a round table. */
export function parasol(
  k: Kit,
  x: number,
  y: number,
  z: number,
  top: Rgb = hex('#c9463a'),
  under: Rgb = hex('#8f3229')
) {
  k.m.tube(x, y, z, 0.04, 0.04, 2.4, 5, L.PAINT, TONE.grey)
  k.m.lathe(
    x,
    y + 2.2,
    z,
    [
      [1.7, 0],
      [0.05, 0.6]
    ],
    8,
    L.WHITE,
    top
  )
  k.m.lathe(
    x,
    y + 2.19,
    z,
    [
      [0.05, 0.6],
      [1.7, 0]
    ],
    8,
    L.WHITE,
    under
  )
  k.m.lathe(
    x,
    y,
    z,
    [
      [0.55, 0.7],
      [0.55, 0.75],
      [0.001, 0.76]
    ],
    8,
    L.WHITE,
    pale
  )
}

/** The crescent guest palace around a pool court, open to the north. */
function shivNiwas(k: Kit) {
  const cx = 41
  const cz = 236
  const tone = hex('#e0caa0')
  const n = 20
  const arc = (r: number, i: number): Point => {
    const a = (i / n) * Math.PI
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]
  }
  const lv = 604.8
  const R = 42
  const r = 30
  const y0 = 591
  const floors: Storey[] = [
    base(y0, lv - 4, small),
    { h: 4.4, win: { ...pane, gap: 3.4 }, band: true },
    { h: 4.4, win: pane, band: true, eave: 0.5 },
    { h: 4.2, win: { ...pane, gap: 3.4 }, band: true },
    { h: 4, win: { ...close, fill: 'shutter' }, band: true, eave: 0.9 }
  ]
  const top = y0 + floors.reduce((h, f) => h + f.h, 0)
  const yard = lv - 1.2
  const o = { tone, trim: cream }
  for (let i = 0; i < n; i++) {
    const a = arc(R, i)
    const b = arc(R, i + 1)
    const c = arc(r, i + 1)
    const d = arc(r, i)
    const out = new Line(...a, ...b)
    const inn = new Line(...c, ...d)
    k.facade(out, y0, floors, o)
    k.crown(out, 0, out.len, top, 'rail', cream)
    if (i % 4 === 1) stack(k, out, out.len / 2, lv + 4.6, 2, 3, cream)
    k.facade(
      inn,
      yard - 1,
      [
        { h: 1.2 },
        { h: 3.9, win: { ...pane, fill: 'glass', gap: 2.7 }, band: true },
        { h: 3.7, win: { ...pane, fill: 'glass', gap: 2.7 }, band: true, eave: 0.6 },
        { h: 3.7, win: { ...pane, gap: 2.7 }, band: true, eave: 0.6 }
      ],
      o
    )
    k.panel(inn, 0, inn.len, yard + 11.5, top, 0, L.WHITE, tone)
    k.crown(inn, 0, inn.len, top, 'rail', cream)
    k.m.cap([a, b, c, d], top + 0.02, L.CONCRETE, TONE.grey)
    k.s.prism([a, b, c, d], y0, top)
    // Verandah in front of the court rooms.
    const v = new Line(...arc(r - 2.6, i + 1), ...arc(r - 2.6, i))
    k.arcade(v, 0, v.len, yard, yard + 3.7, 2, 0, 0.35, pale, { r: 0.15 })
    k.m.cap([d, c, arc(r - 2.8, i + 1), arc(r - 2.8, i)], yard + 3.72, L.CONCRETE, TONE.grey)
    k.ceiling([d, c, arc(r - 2.6, i + 1), arc(r - 2.6, i)], yard + 3.69, pale)
    k.eave(v, 0, v.len, yard + 3.8, 0.7, pale)
    k.s.prism([d, c, arc(r - 2.8, i + 1), arc(r - 2.8, i)], yard + 3.5, yard + 3.75)
  }
  // Court floor, pool, and the two arms that run north to the gate.
  const fan = Array.from({ length: n + 1 }, (_, i) => arc(r, i))
  const floor: Point[] = [...fan, [cx - r, 212], [cx + r, 212]]
  k.slab(floor, y0, yard, L.PAVER, hex('#fff2dc'), L.WHITE, tone)
  k.m.prism(ring(cx, cz + 2, 8.6, 20), yard, yard + 0.35, L.MARBLE, TONE.marble)
  k.m.lathe(
    cx,
    yard,
    cz + 2,
    [
      [8.6, 0.35],
      [8, 0.35],
      [8, 0.18]
    ],
    20,
    L.MARBLE,
    TONE.marble
  )
  k.m.cap(ring(cx, cz + 2, 8, 20), yard + 0.2, L.POOL, hex('#3f9fb0'))
  k.s.prism(ring(cx, cz + 2, 8.6, 20), yard, yard + 0.3)
  for (const x of [cx - r - 12, cx + r]) {
    const p = rect(x, 208, x + 12, cz)
    const b = k.low(p) - 1
    k.mass(p, b, [base(b, lv - 4, small), ...floors.slice(1)], { crown: 'rail', tone, blank: [2] })
  }
  const gate = new Line(cx - r, 212, cx + r, 212)
  k.wall(
    gate,
    0,
    r * 2,
    y0 + 3,
    yard + 5,
    [{ s: r, w: 6, y: yard, top: yard + 4.4, kind: 'cusp', fill: 'open', depth: 0.6 }],
    L.WHITE,
    tone,
    cream
  )
  k.wall(
    gate.flip(),
    0,
    r * 2,
    y0 + 3,
    yard + 5,
    [{ s: r, w: 6, y: yard, top: yard + 4.4, kind: 'cusp', fill: 'open', depth: 0.01 }],
    L.WHITE,
    tone,
    cream,
    0.6
  )
  k.m.cap(rect(cx - r, 211.4, cx + r, 212.6), yard + 5, L.WHITE, cream)
  k.crown(gate, 0, r * 2, yard + 5, 'merlon', cream)
  k.block(gate, 0, r - 3, y0 + 3, yard + 5, -0.6, 0)
  k.block(gate, r + 3, r * 2, y0 + 3, yard + 5, -0.6, 0)
  k.block(gate, r - 3, r + 3, yard + 4.4, yard + 5, -0.6, 0)
  const gy = k.g(cx, 203)
  k.stairs(gate, r - 3.4, r + 3.4, Math.max(3, Math.abs(gy - yard) * 2.4), gy, 0, yard, TONE.marble)
  // Domed towers that rise over the crescent.
  const cap: Storey[] = [
    { h: 3.9, win: pane, band: true, eave: 0.6 },
    { h: 3.6, win: { ...close, w: 1.3 }, band: true, eave: 1 }
  ]
  for (const [a, q, s] of [
    [0.02, 3.4, 1],
    [0.5, 4.2, 2],
    [0.98, 3.4, 1],
    [0.27, 2.8, 1],
    [0.73, 2.8, 1]
  ]) {
    const t = a * Math.PI
    const x = cx + Math.cos(t) * (R - 2.4)
    const z = cz + Math.sin(t) * (R - 2.4)
    k.tower(x, z, q, top - 0.5, s === 2 ? cap : cap.slice(1), { dome: pale, tone })
  }
  for (const x of [cx - r - 6, cx + r + 6])
    k.tower(x, 211, 3.4, top - 0.5, cap, { dome: pale, tone })
}

/** Manek Chowk: paving, lawns, hedges, fountains, and the shops along its east side. */
function forecourt(k: Kit) {
  const paving = hex('#fff0da')
  k.drape(rect(14, -128, 61, -4), L.PAVER, paving, 0.03, 1 / 4)
  k.drape(rect(-40, -150, 61, -128), L.PAVER, paving, 0.03, 1 / 4)
  k.drape(rect(22, -4, 61, 112), L.PAVER, paving, 0.03, 1 / 4)
  k.drape(rect(-48, -190, 84, -158), L.PAVER, paving, 0.03, 1 / 4)
  // Lawns sit between the forecourt drive and the east walk.
  for (const [z0, z1] of [
    [-116, -88],
    [-82, -56],
    [-50, -22]
  ]) {
    const x0 = 29
    const x1 = z0 < -100 ? 39.5 : z0 < -60 ? 42 : 46
    k.drape(rect(x0, z0, x1, z1), L.LUSH, hex('#cfe0a0'), 0.07, 1 / 3)
    for (const [x, z, a, b] of [
      [(x0 + x1) / 2, z0, (x1 - x0) / 2, 0.35],
      [(x0 + x1) / 2, z1, (x1 - x0) / 2, 0.35]
    ])
      k.hedge(x, z, a, b, 0.7)
    for (const x of [x0 + 0.6, x1 - 0.6]) for (const z of [z0 + 5, z1 - 5]) k.lamp(x, z)
    const cx = (x0 + x1) / 2
    const cz = (z0 + z1) / 2
    fountain(k, cx, cz, 3)
  }
  // East range: arcaded shops below, offices above.
  const y = k.g(66, -70) - 1.5
  const floor = 607.4
  const shop: Storey[] = [
    base(y, floor),
    {
      h: 4.4,
      win: { w: 2.4, h: 3.2, sill: 0.05, gap: 3.6, fill: 'dark', depth: 0.9 },
      band: true,
      eave: 1.2
    },
    { h: 3.8, win: { ...bare, gap: 3.2 }, band: true }
  ]
  k.mass(rect(62, -146, 80, -84), y, shop, { tone: ochre, blank: [1] })
  k.mass(rect(62, -72, 80, -8), y, shop, { tone: ochre, blank: [1] })
  // The shrine-like white crest above the cafe.
  for (const [z, s] of [
    [-44, 0.8],
    [-40, 1.25],
    [-36, 0.8]
  ]) {
    k.m.box(63.4, floor + 8.2, z, 1.2 * s, 3.4 * s, 1.5 * s, 1, 0, L.WHITE, TONE.white)
    k.s.box(63.4, floor + 8.2, z, 1.2 * s, 3.4 * s, 1.5 * s, 1, 0)
    k.bangla(63.4, floor + 8.2 + 3.4 * s, z, 1.3 * s, 1.6 * s, 1.1 * s, 0, TONE.white, gold)
    k.wall(
      new Line(62.2 - (s - 1), z + 1.4 * s, 62.2 - (s - 1), z - 1.4 * s),
      0,
      2.8 * s,
      floor + 8.6,
      floor + 8.2 + 3.2 * s,
      [
        {
          s: 1.4 * s,
          w: 1.3 * s,
          y: floor + 9,
          top: floor + 8.2 + 2.8 * s,
          kind: 'cusp',
          fill: 'shutter',
          depth: 0.2
        }
      ],
      L.WHITE,
      TONE.white,
      TONE.white,
      0.05
    )
  }
  // Cafe terrace with parasols.
  k.drape(rect(50, -58, 61, -24), L.MARBLE, hex('#e7dcc8'), 0.06)
  for (const z of [-54, -47, -40, -33, -27]) parasol(k, 57.5, k.g(57.5, z), z)
  // Quiet storehouses south of the forecourt.
  const s0 = k.low(rect(62, 4, 98, 100)) - 1
  k.mass(
    rect(64, 6, 78, 50),
    s0,
    [base(s0, 607), { h: 4, win: bare, band: true }, { h: 3.6, win: bare, band: true, eave: 0.7 }],
    { tone: ochre, crown: 'plain', blank: [0, 1] }
  )
  k.mass(rect(80, 20, 98, 60), s0, [base(s0, 606), { h: 4, win: bare, band: true, eave: 0.7 }], {
    tone: ochre
  })
  k.mass(
    rect(64, 58, 78, 98),
    s0,
    [base(s0, 606), { h: 4, win: bare, band: true }, { h: 3.6, win: close, band: true, eave: 0.7 }],
    { tone: ochre, crown: 'plain', blank: [0, 1] }
  )
}

/** A round marble basin with one tier. */
export function fountain(k: Kit, x: number, z: number, r: number, tone: Rgb = TONE.marble) {
  const y = k.g(x, z)
  k.m.lathe(
    x,
    y - 0.2,
    z,
    [
      [r + 0.15, 0],
      [r + 0.15, 0.7],
      [r - 0.2, 0.7],
      [r - 0.2, 0.4]
    ],
    20,
    L.MARBLE,
    tone
  )
  k.m.cap(ring(x, z, r - 0.2, 20), y + 0.32, L.POOL, hex('#5aa3a6'))
  k.m.lathe(
    x,
    y,
    z,
    [
      [0.5, 0],
      [0.22, 0.4],
      [0.2, 1],
      [r * 0.4, 1.35],
      [r * 0.4, 1.42],
      [0.15, 1.36],
      [0.12, 1.9],
      [0.22, 2.1],
      [0.01, 2.3]
    ],
    14,
    L.MARBLE,
    tone
  )
  k.s.prism(ring(x, z, r + 0.15, 12), y - 0.2, y + 0.5)
}

/** Badi Pol, the triple-arched Tripolia, the south gate, and the outer wall. */
function gates(k: Kit) {
  // Badi Pol on the street side. The palace drive runs through it.
  arch(k, new Line(11, -199, 35, -199), 606.6, 7, [[12.6, 6.4, 7]], 11.5, buff, true)
  tripolia(k)
  // Wings on both sides close the outer court.
  const wing: Storey[] = [
    { h: 2 },
    {
      h: 4.4,
      win: { w: 2.2, h: 3.1, sill: 0.05, gap: 3.5, fill: 'dark', depth: 0.7 },
      band: true,
      eave: 0.9
    },
    { h: 3.8, win: bare, band: true }
  ]
  k.mass(rect(44, -157, 84, -149), 605.6, wing, { blank: [1, 3] })
  k.mass(rect(-46, -157, -6, -149), 605.6, wing, { blank: [1, 3] })
  k.mass(rect(-46, -149, -38, -128), 605.6, wing, { blank: [0, 3] })
  // The gate that ends the forecourt.
  arch(k, new Line(14, -3, 62, -3), 607, 5, [[13.7, 5.6, 6]], 9, buff, false)
  // Outer walls.
  const wall: Point[] = [
    [35, -198],
    [85, -200],
    [92.5, -92],
    [100.6, 0.5],
    [107.7, 0],
    [109, 17],
    [103.2, 19],
    [110.4, 111],
    [112.6, 176]
  ]
  rampart(k, wall, 5.4)
  rampart(
    k,
    [
      [-37, -126],
      [-44.6, -126],
      [-46, -166],
      [-50, -166],
      [-50.8, -191],
      [11, -196]
    ],
    5.4
  )
}

/**
 * Tripolia: three tall cusped arches under one deep flat eave, a pierced parapet with a central pavilion,
 * and an eight-sided tower with a dome at each end. A paved drive with lantern posts leads to it.
 */
function tripolia(k: Kit) {
  const y = 607.8
  const tone = hex('#efe4c8')
  const f = new Line(3, -158, 35, -158)
  arch(
    k,
    f,
    y,
    9,
    [
      [6.8, 5, 6.5],
      [15.8, 6, 7],
      [24.8, 5, 6.5]
    ],
    9.4,
    tone,
    false
  )
  const top = y + 9.4
  for (const q of [f, f.part(0, 32, -9).flip()]) {
    // Carved pilasters stand between the arches, and a carved frieze runs over the eave.
    for (const s of [2.9, 11.3, 20.3, 28.9]) {
      k.bar(q, s - 0.75, s + 0.75, y - 1, y + 7.7, 0, 0.55, L.WHITE, tone, false)
      k.picture(q, s - 0.6, s + 0.6, y + 0.6, y + 3.9, 0.58, L.CARVED, hex('#fff6e0'))
      k.picture(q, s - 0.6, s + 0.6, y + 4.1, y + 7.4, 0.58, L.CARVED, hex('#fff6e0'))
    }
    k.eave(q, 0, 32, y + 8.1, 2.2, hex('#cfc8b8'), 3, 0, [1.4, 1.4])
    k.picture(q, 0, 16, y + 8.3, y + 9.4, 0.12, L.CARVED, hex('#fff2d6'))
    k.picture(q, 16, 32, y + 8.3, y + 9.4, 0.12, L.CARVED, hex('#fff2d6'))
    for (let s = 3; s < 28.9; s += 1.4) {
      const e = s + 1.4
      if (s > 11.7 && s < 19) continue
      k.panel(q, s, e, top, top + 1.5, 0, L.LATTICE, tone, 1 / 2.6)
    }
    k.bar(q, 0, 32, top + 1.5, top + 1.75, -0.3, 0.08, L.WHITE, tone)
    k.bar(q, 0, 32, top, top + 1.5, -0.3, -0.04, L.WHITE, tone, false)
    k.block(q, 0, 32, top, top + 1.75, -0.3, 0)
    k.jharokha(q, 15.8, top + 0.35, 2.4, 2.6, 1, tone, { bays: 1, tip: gold })
    for (const s of [7.6, 24.2]) {
      const [x, z] = q.flat(s, -0.5)
      k.chhatri(x, top + 1.5, z, 0.75, 1.5, tone, { tip: gold })
    }
  }
  k.chhatri(18.8, top, -153.5, 3.3, 3.4, tone, {
    roof: 'bangla',
    hz: 2.6,
    dome: hex('#f0dfae'),
    tip: gold
  })
  const niche: Win = { w: 1.05, h: 2.2, sill: 0.7, gap: 2, fill: 'dark', depth: 0.4 }
  for (const [x, z] of [
    [2.6, -157.4],
    [35.4, -157.4],
    [2.6, -149.6],
    [35.4, -149.6]
  ]) {
    k.tower(
      x,
      z,
      2.5,
      y - 2.5,
      [
        { h: 7, band: true },
        { h: 3.4, win: niche, band: true, eave: 1 },
        { h: 1.5, band: true }
      ],
      { tone, dome: null }
    )
    k.chhatri(x, y + 9.4, z, 2, 2.5, tone, { sides: 8, dome: hex('#f0dfae'), tip: gold })
  }
  for (const [x0, x1] of [
    [-6, 3],
    [35, 44]
  ])
    k.mass(rect(x0, -157, x1, -150), y - 2.2, [{ h: 8.6, layer: L.STAINED, band: true }], {
      crown: 'plain',
      tone
    })
  // The drive is laid in dark and pale strips between rows of chained lantern posts.
  for (let i = 0; i < 9; i++)
    k.drape(
      rect(12.8 + i * 1.2, -176, 14 + i * 1.2, -158.2),
      L.COBBLE,
      hex(i % 2 ? '#f1ece0' : '#a9a69e'),
      0.05,
      1 / 2
    )
  for (const x of [12.4, 24])
    for (let i = 0; i < 6; i++) {
      const z = -174.5 + i * 2.6
      const g = k.g(x, z)
      k.m.lathe(
        x,
        g,
        z,
        [
          [0.3, 0],
          [0.3, 0.14],
          [0.1, 0.2],
          [0.07, 0.8],
          [0.16, 0.86],
          [0.19, 1.2],
          [0.02, 1.4]
        ],
        8,
        L.PAINT,
        TONE.black
      )
      k.m.lathe(
        x,
        g + 0.88,
        z,
        [
          [0.17, 0],
          [0.2, 0.28]
        ],
        8,
        L.PAINT,
        TONE.white
      )
      k.s.box(x, g, z, 0.18, 1.2, 0.18, 1, 0)
      if (i < 5)
        k.bar(
          new Line(x, z, x, z + 2.6),
          0.1,
          2.5,
          g + 0.55,
          g + 0.59,
          -0.02,
          0.02,
          L.PAINT,
          TONE.black
        )
    }
  for (const x of [11.4, 25]) {
    const g = k.g(x, -176)
    k.m.box(x, g + 0.5, -176, 0.55, 0.85, 0.04, 1, 0, L.PAINT, hex('#a3231f'), 1, true, true)
    for (const e of [-0.4, 0.4]) k.m.box(x + e, g, -176, 0.03, 0.5, 0.03, 1, 0, L.PAINT, TONE.black)
  }
  k.tree(TREE.neem, 4, -165, 1.1)
  k.tree(TREE.neem, 34, -165, 1.2)
}

/** A thick gate block with clear arched passages. passages lists [centre, width, height]. Players and cars pass freely. */
export function arch(
  k: Kit,
  f: Line,
  y: number,
  deep: number,
  passages: readonly (readonly [number, number, number])[],
  h: number,
  tone: Rgb,
  storey: boolean,
  layer: number = L.WHITE
) {
  const back = f.part(0, f.len, -deep).flip()
  const y0 = y - 2.5
  for (const [q, flip] of [
    [f, false],
    [back, true]
  ] as const) {
    const open = passages.map(([s, w, t]) => ({
      s: flip ? f.len - s : s,
      w,
      y: y0,
      top: y + t,
      kind: 'cusp' as const,
      fill: 'open' as const,
      depth: 1.1
    }))
    open.sort((a, b) => a.s - b.s)
    k.wall(q, 0, f.len, y0, y + h, open, layer, tone, TONE.cream)
    for (const o of open) {
      // Raised frame around each arch.
      for (const e of [-1, 1])
        k.bar(
          q,
          o.s + e * (o.w / 2 + 0.3) - 0.22,
          o.s + e * (o.w / 2 + 0.3) + 0.22,
          y0,
          o.top + 0.5,
          0,
          0.18,
          L.WHITE,
          TONE.cream,
          false
        )
      k.bar(
        q,
        o.s - o.w / 2 - 0.52,
        o.s + o.w / 2 + 0.52,
        o.top + 0.5,
        o.top + 0.8,
        0,
        0.24,
        L.WHITE,
        TONE.cream
      )
    }
    k.bar(q, 0, f.len, y + h - 0.3, y + h, 0, 0.16, L.WHITE, TONE.cream)
    k.crown(q, 0, f.len, y + h, storey ? 'merlon' : 'none', TONE.cream)
    if (storey) {
      const c = passages[0][0]
      k.jharokha(q, flip ? f.len - c : c, y + passages[0][2] + 1.6, 3.4, 2.1, 1, TONE.cream, {
        roof: 'bangla'
      })
    }
  }
  const deck: Point[] = [f.flat(0), f.flat(f.len), f.flat(f.len, -deep), f.flat(0, -deep)]
  k.m.cap(deck, y + h, L.CONCRETE, TONE.grey)
  for (const s of [0, f.len]) {
    const q = s
      ? new Line(...f.flat(s), ...f.flat(s, -deep))
      : new Line(...f.flat(0, -deep), ...f.flat(0))
    k.panel(q, 0, deep, y0, y + h, 0, layer, tone)
  }
  let s = 0
  const sorted = [...passages].sort((a, b) => a[0] - b[0])
  for (const [c, w, t] of sorted) {
    k.block(f, s, c - w / 2, y0, y + h, -deep, 0)
    k.block(f, c - w / 2, c + w / 2, y + t, y + h, -deep, 0)
    // Passage walls and vault.
    const l = new Line(...f.flat(c - w / 2, -deep), ...f.flat(c - w / 2))
    const r = new Line(...f.flat(c + w / 2), ...f.flat(c + w / 2, -deep))
    k.panel(l.flip(), 1, deep - 1, y0, y + t, 0, layer, TONE.cream)
    k.panel(r.flip(), 1, deep - 1, y0, y + t, 0, layer, TONE.cream)
    k.ceiling(
      [f.flat(c - w / 2), f.flat(c + w / 2), f.flat(c + w / 2, -deep), f.flat(c - w / 2, -deep)],
      y + t,
      TONE.cream
    )
    s = c + w / 2
  }
  k.block(f, s, f.len, y0, y + h, -deep, 0)
}

/** A free-standing battlemented wall that steps with the ground. Its outline runs with the outside on the outer side. */
export function rampart(
  k: Kit,
  p: readonly Point[],
  h: number,
  tone: Rgb = buff,
  thick = 1,
  layer: number = L.WHITE
) {
  for (let i = 0; i < p.length - 1; i++) {
    const f = new Line(...p[i], ...p[i + 1])
    const n = Math.max(1, Math.round(f.len / 14))
    for (let j = 0; j < n; j++) {
      const a = (f.len * j) / n
      const b = (f.len * (j + 1)) / n
      const ya = k.g(...f.flat(a))
      const yb = k.g(...f.flat(b))
      const y0 = Math.min(ya, yb) - 1.2
      const y1 = Math.max(ya, yb) + h
      k.bar(f, a, b, y0, y1, -thick, 0, layer, tone, false, 1 / 4)
      k.bar(f, a, b, y1 - 0.5, y1 - 0.3, -thick - 0.1, 0.1, L.WHITE, TONE.cream)
      k.crown(f, a, b, y1, 'merlon', TONE.cream, L.WHITE, 0, false)
      k.block(f, a, b, y0, y1 + 1, -thick, 0)
    }
  }
}

/** The battlemented lake wall below the hotels and the steps at Bansi Ghat. */
function bastion(k: Kit, w: World) {
  const level = w.waterLevel(-62, 110)
  const top = level + 2.6
  const line: Point[] = [
    [-24.4, 219],
    [-28.6, 193.1],
    [-38, 194],
    [-40.7, 152.4],
    [-51.2, 126.8]
  ]
  for (let i = 0; i < line.length - 1; i++) {
    const f = new Line(...line[i], ...line[i + 1])
    lakeWall(k, f, level, top)
    k.band(f, 0, f.len, top - 0.3, top, 0.14, cream)
    k.crown(f, 0, f.len, top, 'merlon', hex('#e2d3b0'))
  }
  // Old banyans and mangoes shade the lake road all the way to the round palace.
  for (const [kind, x, z, s] of [
    [TREE.banyan, -45, 136, 1.2],
    [TREE.neem, -41.5, 146, 1.35],
    [TREE.banyan, -37.5, 158, 1.2],
    [TREE.neem, -37, 170, 1.4],
    [TREE.banyan, -36, 182, 1.2],
    [TREE.neem, -12, 226, 1.4],
    [TREE.banyan, -10, 242, 1.5],
    [TREE.neem, -6, 258, 1.4],
    [TREE.banyan, 4, 272, 1.5],
    [TREE.neem, 16, 283, 1.4],
    [TREE.banyan, 32, 290, 1.5],
    [TREE.neem, 50, 291, 1.4],
    [TREE.banyan, 68, 286, 1.4]
  ])
    if (w.shoreAt(x, z) > 0.5) k.tree(kind, x, z, s)
  // Bansi Ghat: broad steps from the lake road down to the boats.
  const g = new Line(-51.2, 126.8, -57, 97)
  const road = k.g(-50, 112) + 0.05
  k.stairs(
    g,
    0,
    g.len,
    7,
    level - 1.4,
    -1.5,
    Math.max(road, level + 1.2),
    hex('#d8c8aa'),
    L.PAVER,
    3
  )
  for (const s of [0.6, g.len - 0.6]) {
    const [x, z] = g.flat(s, 0.4)
    k.slab(ring(x, z, 1.9, 8), level - 4, level + 2.2, L.MARBLE, cream, L.WHITE)
    k.chhatri(x, level + 2.2, z, 1.25, 2.2, cream, { dome: pale })
  }
  const jetty = [g.flat(11, 6), g.flat(18, 6), g.flat(18, 17), g.flat(11, 17)].reverse()
  k.slab(jetty, level - 3, level + 0.55, L.PAVER, hex('#efe3cb'), L.RUBBLE)
}

/** Masonry that rises straight out of the lake, dark where the water has stained it. */
export function lakeWall(k: Kit, f: Line, level: number, top: number) {
  k.bar(f, 0, f.len, level - 5, top, -0.8, 0, L.WHITE, hex('#d8c8a4'), false, 1 / 4)
  k.bar(f, 0, f.len, level - 5, level + 0.35, 0, 0.16, L.RUBBLE, hex('#8f8a72'), false)
  k.block(f, 0, f.len, level - 5, top, -0.8, 0)
}
