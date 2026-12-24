import type { Point, World } from '../data'
import { L } from '../layers'
import { hex, type Rgb, shade } from '../mesh'
import { TREE } from '../tile'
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

/** The lake side: the garden palace on its cliff, the queens' palace, and the hotel range at the water. */
export function lakeSide(k: Kit, w: World) {
  badiMahal(k)
  boatHouses(k)
  northWing(k)
  zenana(k)
  lakeRange(k)
  slope(k, w)
  for (const f of [
    new Line(-89, -34, -89, -104),
    new Line(-33, 92, -33, 8),
    new Line(-82, 64, -82, 20)
  ])
    k.flood(f)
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
  wall(rect(-30, -128, 14, -98), 11, mixed, [2])
  wall(rect(-30, -98, 14, -52), 12.5, [mixed[0], ...mixed], [0, 2])
  // Mor Chowk stands open in the middle of the third block.
  wall(rect(-30, -52, 14, -46), 11, mixed, [0])
  wall(rect(-30, -28, 14, -22), 11, mixed)
  wall(rect(-30, -46, -18, -28), 11, mixed, [0, 2])
  wall(rect(4, -46, 14, -40.2), 11, mixed, [0, 2])
  wall(rect(4, -33.8, 14, -28), 11, mixed, [0, 2])
  k.mass(rect(4, -40.2, 14, -33.8), deck + 6.4, [{ h: 2.4, layer: lime }, ...mixed], {
    crown: 'rail',
    tone,
    blank: [0, 2]
  })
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
    [-28, 0, 3.2, 2]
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
    [-24, -37, 22.4],
    [-9, -11, 14.8]
  ])
    k.chhatri(x, court + y, z, 3.4, 2.9, cream, { roof: 'bangla', hz: 2.2, dome: pale, tip: gold })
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

/**
 * Badi Mahal, the garden palace on top of the rock: a sheer wall of old plaster nearly 40 m above the lake,
 * with ledges, bare masonry near its foot, two rows of balconies, and a tree-filled court behind it.
 */
function badiMahal(k: Kit) {
  const top = 630.5
  const tone = hex('#f2e4c4')
  const ledges = [624.7, 619, 613.2, 607.4, 600.6]
  const slit: Win = {
    w: 0.75,
    h: 1.25,
    sill: 1.9,
    gap: 3.2,
    kind: 'rect',
    fill: 'shutter',
    depth: 0.35
  }
  const sheer = (p: Point[], y1: number, blank: number[]) => {
    const y0 = k.low(grow(p, 1)) - 1
    const steps = [y0, ...ledges.filter(y => y < y1 - 3).reverse(), y1]
    const rows = steps.slice(1).map(
      (y, i): Storey => ({
        h: y - steps[i],
        layer: L.STAINED,
        band: i < steps.length - 2,
        win: i === steps.length - 2 ? slit : undefined
      })
    )
    k.mass(p, y0, rows, { crown: 'plain', tone, trim: hex('#e6d9ba'), blank })
  }
  sheer(rect(-88, -104, -74, -34), top, [1])
  sheer(rect(-74, -104, -46, -96), top - 2, [1, 3])
  sheer(rect(-74, -46, -46, -34), top - 7, [3])
  sheer(rect(-56, -96, -46, -46), top - 10, [0, 2])
  const west = new Line(-88, -34, -88, -104)
  // A row of small domed balconies runs along the northern half. Plain arched windows fill the rest.
  for (const s of [57.6, 54.3, 48.7, 40.8, 36, 32.6])
    k.jharokha(west, s, 620.7, 1.5, 1.9, 0.9, cream, { bays: 1, roof: 'dome' })
  k.jharokha(west, 44.8, 620.5, 3.2, 2.1, 1.1, cream)
  for (const [s, w] of [
    [55.9, 3.4],
    [48.7, 1.6],
    [44.7, 4.4],
    [40.4, 1.6]
  ])
    k.jharokha(west, s, 626.1, w, 2.3, 0.8, cream, { bays: Math.ceil(w / 1.6), roof: 'flat' })
  for (let s = 5; s < 31; s += 3.1) {
    const [a, b] = [s - 0.45, s + 0.45]
    k.pane(west, a, b, 620.9, 622.3, 0.03, 'dark')
    k.bar(west, a - 0.18, b + 0.18, 622.3, 622.5, 0, 0.16, L.WHITE, cream)
    k.bar(west, a - 0.18, b + 0.18, 620.7, 620.9, 0, 0.16, L.WHITE, cream)
  }
  const north = new Line(-88, -104, -46, -104)
  for (const s of [6, 20, 34]) k.jharokha(north, s, 620.6, 2.4, 2.2, 1.1, cream)
  // Plaster has fallen most from the southern half and along the foot.
  for (const [s, y, w, h] of [
    [17.7, 616.2, 5, 5],
    [7.7, 615.2, 5.6, 3.6],
    [14.6, 610.3, 28, 5.2],
    [64, 605.6, 8.5, 3.2],
    [23.5, 604, 46, 6],
    [34, 599.2, 67, 2.6],
    [64.5, 622.6, 7, 2.6],
    [68.4, 616.4, 2.6, 3.4],
    [37, 609.4, 9, 2.4]
  ])
    k.scar(west, s, y, w, h, s | 0)
  for (const [s, y, w, h] of [
    [5, 604, 8, 5],
    [30, 612, 9, 4],
    [18, 621, 5, 2.6]
  ])
    k.scar(north, s, y, w, h, s | 0)
  // The hanging garden: earth fills the court almost to the roof, and big trees show from the lake.
  const garden = rect(-74, -96, -56, -46)
  k.slab(garden, 600, top - 5.5, L.LUSH, hex('#cfe0a0'), L.WHITE)
  for (const [kind, x, z, g] of [
    [TREE.neem, -68, -88, 1.3],
    [TREE.banyan, -63, -76, 1.1],
    [TREE.neem, -69, -64, 1.35],
    [TREE.neem, -62, -53, 1.2]
  ])
    k.tree(kind, x, z, g, top - 5.5)
  k.chhatri(-48, top - 1.4, -100, 1.8, 2.5, cream, { dome: pale, tip: gold })
}

/** The old boat houses that line the water below Badi Mahal: worn arcades of one and two floors. */
function boatHouses(k: Kit) {
  const y = 593.1
  const tone = hex('#e8d4a8')
  const arches = (w: number, h: number, gap: number): Win => ({
    w,
    h,
    sill: 0.05,
    gap,
    kind: 'cusp',
    fill: 'dark',
    depth: 1.1
  })
  /** One house between two points along the wall, measured from its south end. */
  const house = (s0: number, s1: number, storeys: Storey[], crown: 'rail' | 'plain') => {
    const p = rect(-106, -34 - s1, -87.8, -34 - s0)
    k.mass(p, y - 4, [{ h: 4, layer: L.STAINED }, ...storeys], {
      crown,
      tone,
      trim: cream,
      blank: [0, 1, 2]
    })
  }
  const plain = L.STAINED
  house(0, 10, [{ h: 4, layer: plain, band: true }], 'plain')
  house(10, 22.6, [{ h: 3.8, win: arches(1.45, 2.7, 2), layer: plain, eave: 0.6 }], 'plain')
  house(
    22.6,
    42,
    [
      { h: 4.8, win: arches(1.8, 3.6, 2.35), layer: plain, eave: 0.8 },
      { h: 3.6, win: arches(1.2, 2.5, 1.7), layer: plain, eave: 0.7 }
    ],
    'plain'
  )
  house(
    42,
    56.7,
    [
      { h: 3.8, win: arches(1.2, 2.4, 2.3), layer: plain, band: true },
      { h: 3.2, win: { ...bare, w: 0.9, h: 1.5, gap: 3.4 }, layer: plain, band: true }
    ],
    'rail'
  )
  house(56.7, 70, [{ h: 4.2, win: arches(1.8, 3, 2.6), layer: plain, eave: 0.7 }], 'rail')
  // A green tin shade on posts covers the northern roof.
  const f = new Line(-105, -92, -105, -103.6)
  const roof = y + 4.2
  for (const o of [0, -9])
    for (const s of [0.3, 4, 7.8, 11.3])
      k.bar(f, s - 0.06, s + 0.06, roof, roof + 2.7, o - 0.06, o + 0.06, L.PAINT, TONE.iron)
  k.bar(f, -0.4, f.len + 0.4, roof + 2.7, roof + 2.8, -9.5, 0.6, L.TIN, hex('#5f8f78'))
}

/** The ranges north of Badi Mahal: a cream service wing on the slope and the white palace above it. */
function northWing(k: Kit) {
  const tone = hex('#ead8b0')
  const win: Win = {
    w: 0.95,
    h: 1.5,
    sill: 1.3,
    gap: 4.2,
    kind: 'rect',
    fill: 'shutter',
    depth: 0.3
  }
  const body = (p: Point[], tops: number[], blank: number[], crown: 'rail' | 'plain', t = tone) => {
    const y0 = k.low(p) - 1
    const rows = tops.map(
      (y, i): Storey => ({
        h: y - (i ? tops[i - 1] : y0),
        win,
        band: true,
        layer: L.STAINED,
        eave: i === tops.length - 1 ? 0.6 : undefined
      })
    )
    k.mass(p, y0, rows, { crown, tone: t, trim: cream, blank })
  }
  body(
    [
      [-67, -146.5],
      [-58.5, -147],
      [-55, -104],
      [-65, -104]
    ],
    [607, 611, 615, 619.4],
    [2],
    'plain'
  )
  body(rect(-76, -124, -64, -104), [599.5, 603.6, 608], [1, 2], 'rail')
  const high = rect(-50, -134, -38, -104)
  body(high, [613, 617.4, 621.6, 625.8], [2], 'rail', hex('#f6ecd4'))
  for (const [x, z] of [
    [-49, -133],
    [-49, -120],
    [-39, -133]
  ])
    k.chhatri(x, 625.8, z, 1.8, 2.6, cream, { dome: pale, sides: 8 })
}

/** The queens' palace: a tall lake range with ribbed towers, and an arcaded court players can enter. */
function zenana(k: Kit) {
  const y0 = 595
  const lake = rect(-32, 8, -18, 92)
  const low = k.low(grow(lake, 1)) - 1
  const wall = hex('#dcc6a2')
  const lace = hex('#cfb791')
  const lone: Win = { w: 1, h: 1.7, sill: 1.6, gap: 8.4, kind: 'round', fill: 'green' }
  const rich: Win = { w: 0.95, h: 1.9, sill: 0.9, gap: 1.75, fill: 'dark', depth: 0.3 }
  const court = 606.9
  // A sheer foot, one lonely row of windows, then three crowded floors of balconies on brackets.
  const lofty: Storey[] = [
    { h: 613 - low, layer: L.STAINED, band: true },
    { h: 5, win: lone, layer: L.STAINED, eave: 0.7 },
    { h: 4.6, win: rich, band: true, tone: lace },
    { h: 4.6, win: { ...rich, h: 2.2 }, eave: 0.8, tone: lace },
    { h: 4.4, win: { ...rich, gap: 2.4 }, band: true, tone: lace }
  ]
  const high = 631.6
  k.mass(lake, low, lofty, { crown: 'plain', tone: wall, trim: hex('#d8c5a3') })
  // Buttress towers divide the front from the rock to the roof. The widest rises above it.
  const face = new Line(-32, 92, -32, 8)
  for (const [t, w, up] of [
    [2, 3.6, 0],
    [13.7, 3, 0],
    [25.5, 3.4, 0],
    [37.8, 3.4, 0],
    [51.4, 3, 0],
    [64, 7.6, 1],
    [82, 3.8, 0]
  ]) {
    const [i, o] = [w * 0.27, 2.1]
    const p: Point[] = [
      face.flat(t - w / 2, -0.5),
      face.flat(t - w / 2, 0.9),
      face.flat(t - w / 2 + i, o),
      face.flat(t + w / 2 - i, o),
      face.flat(t + w / 2, 0.9),
      face.flat(t + w / 2, -0.5)
    ]
    const y = k.low(grow(p, 0.6)) - 1
    const slim: Win = { ...rich, gap: 1.4, w: 0.75 }
    k.mass(
      p,
      y,
      [
        { ...lofty[0], h: 613 - y },
        { ...lofty[1], win: undefined },
        { ...lofty[2], win: slim },
        { ...lofty[3], win: slim },
        { ...lofty[4], win: slim },
        ...(up ? [{ h: 4, win: slim, tone: lace, eave: 0.8 }] : [])
      ],
      { crown: up ? 'rail' : 'plain', tone: wall, trim: hex('#d8c5a3'), blank: [5] }
    )
    if (up) {
      const [x, z] = face.flat(t, 0.2)
      k.chhatri(x, high + 4, z, 2.7, 2.6, lace, { sides: 8, dome: cream, tip: gold })
    }
  }
  // The service block that joins the queens' palace to the garden palace.
  const plainWin: Win = {
    w: 1.05,
    h: 1.7,
    sill: 1.2,
    gap: 3.4,
    kind: 'rect',
    fill: 'shutter',
    depth: 0.3
  }
  const block = rect(-50, -33, -34, 7)
  const foot = k.low(block) - 1
  k.mass(
    block,
    foot,
    [608.4, 612.6, 616.8, 621, 625].map((h, i, all) => ({
      h: h - (i ? all[i - 1] : foot),
      win: plainWin,
      layer: L.STAINED,
      eave: 0.6
    })),
    { crown: 'plain', tone: hex('#dfc8a0'), trim: hex('#d8c5a3'), blank: [1] }
  )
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

/** The lake-facing hotel wing with five arcaded floors between domed octagonal towers. */
function fatehPrakash(k: Kit) {
  const lv = 599.4
  const hall = rect(-20, 134, 6, 182)
  const y0 = k.low(grow(hall, 1)) - 1.2
  const arcaded: Storey[] = Array.from({ length: 5 }, (_, i) => ({
    h: 3.7,
    win: close,
    band: true,
    eave: i === 4 ? 0.8 : undefined
  }))
  const tone = hex('#f3e2bc')
  k.mass(hall, y0, [base(y0, lv), ...arcaded], { crown: 'rail', tone })
  const tall: Storey[] = [
    ...Array.from(
      { length: 5 },
      (): Storey => ({ h: 3.7, win: { ...pane, hood: false, w: 1.2 }, band: true, tone })
    ),
    { h: 3.9, win: { ...close, w: 1.25, h: 2.4 }, band: true, eave: 0.8, tone }
  ]
  for (const [x, z] of [
    [-20, 134],
    [-20, 182],
    [6, 134],
    [6, 182]
  ]) {
    const b = k.g(x, z) - 1.5
    k.tower(x, z, 3.5, b, [base(b, lv), ...tall], { dome: pale, tone })
  }
  const west = new Line(-20, 182, -20, 134)
  stack(k, west, 24, lv + 3.7, 5, 4.4, cream)
  k.chhatri(-18.6, lv + 18.5, 158, 2, 2.6, cream, { dome: pale, hz: 2.4 })
  // The lower range runs on to the round tower.
  const range = rect(-15, 186, 4, 208)
  const r0 = k.low(grow(range, 1)) - 1.2
  k.mass(
    range,
    r0,
    [
      base(r0, lv - 2.4),
      { h: 3.8, win: { ...pane, gap: 3.4, kind: 'rect' }, tone },
      { h: 3.8, win: { ...pane, gap: 2.6 }, band: true, tone },
      { h: 3.4, win: { ...lattice, gap: 3.2 }, band: true, eave: 0.7, tone }
    ],
    { crown: 'rail', batter: 0.7, tone }
  )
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
  for (const z of [190, 196, 202]) parasol(k, -9, 608.2, z)
  const b = k.g(-13, 212) - 1.5
  k.tower(
    -13,
    212,
    5.6,
    b,
    [
      base(b, 598),
      { h: 4, win: pane, tone },
      { h: 4, win: pane, band: true, tone },
      { h: 4, win: { ...pane, hood: false }, band: true, eave: 0.8, tone }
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
  const tone = hex('#f3e4c2')
  const n = 20
  const arc = (r: number, i: number): Point => {
    const a = (i / n) * Math.PI
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]
  }
  const lv = 601.6
  const R = 42
  const r = 30
  const y0 = 591
  const floors: Storey[] = [
    base(y0, lv - 4, small),
    { h: 4, win: { ...pane, gap: 3.4 }, band: true },
    { h: 4, win: pane, band: true },
    { h: 3.8, win: { ...close, fill: 'shutter' }, band: true, eave: 0.8 }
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
    if (i % 4 === 1) stack(k, out, out.len / 2, lv + 0.1, 2, 3, cream)
    k.facade(
      inn,
      yard - 1,
      [
        { h: 1.2 },
        { h: 3.9, win: { ...pane, fill: 'glass', gap: 2.7 }, band: true },
        { h: 3.7, win: { ...pane, fill: 'glass', gap: 2.7 }, band: true, eave: 0.6 }
      ],
      o
    )
    k.panel(inn, 0, inn.len, yard + 7.8, top, 0, L.WHITE, tone)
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
function lakeWall(k: Kit, f: Line, level: number, top: number) {
  k.bar(f, 0, f.len, level - 5, top, -0.8, 0, L.WHITE, hex('#d8c8a4'), false, 1 / 4)
  k.bar(f, 0, f.len, level - 5, level + 0.35, 0, 0.16, L.RUBBLE, hex('#8f8a72'), false)
  k.block(f, 0, f.len, level - 5, top, -0.8, 0)
}

/** The wooded slope between the old palace and the lake: garden walls, annexes, and kiosks in the water. */
function slope(k: Kit, w: World) {
  const level = w.waterLevel(-100, 0)
  const shore: Point[] = [
    [-57, 97],
    [-59.6, 84.5],
    [-60.3, 65.7],
    [-77.5, 66.5],
    [-78.1, 54.2],
    [-90.3, 54.8],
    [-91.9, 20.9],
    [-100.4, 21.3],
    [-102.7, 3],
    [-106.9, 3.2],
    [-108.8, -42.7],
    [-113.8, -75],
    [-109.2, -96.1]
  ]
  for (let i = 0; i < shore.length - 1; i++) {
    const f = new Line(...shore[i], ...shore[i + 1])
    lakeWall(k, f, level, level + 2)
    k.crown(f, 0, f.len, level + 2, 'rail', cream)
  }
  for (const [x, z] of [
    [-112, 12],
    [-113, -121],
    [-112, -136]
  ]) {
    k.slab(ring(x, z, 2.5, 8), level - 5, level + 1, L.MARBLE, cream, L.WHITE)
    k.chhatri(x, level + 1, z, 1.6, 2.4, hex('#cdbf9f'), { sides: 6, dome: hex('#b9ad93') })
  }
  for (const [kind, x, z, g] of [
    [TREE.banyan, -98, -112, 1.5],
    [TREE.neem, -92, -122, 1.5],
    [TREE.banyan, -99, -132, 1.7],
    [TREE.neem, -84, -130, 1.4],
    [TREE.neem, -78, -112, 1.2],
    [TREE.banyan, -96, -14, 1.5],
    [TREE.neem, -92, 10, 1],
    [TREE.palm, -95, 17, 1.1],
    [TREE.palm, -94, 23, 1],
    [TREE.neem, -38, 70, 1.4],
    [TREE.neem, -39, 24, 1],
    [TREE.palm, -84, 63, 1]
  ])
    k.tree(kind, x, z, g)
  // Trees of the roof garden and the forecourt.
  for (const [x, z, y] of [
    [-24, -58, 634.8],
    [6, -58, 634.8],
    [-24, -90, 634.8]
  ])
    k.tree(TREE.neem, x, z, 1, y)
  for (const z of [-102, -69, -36]) k.tree(TREE.ashoka, 34, z + 8, 0.9)
  k.tree(TREE.neem, 53, -41, 1.1)
}

/** The cream hotel range at the water: three floors of arched windows over a white arcaded terrace. */
function lakeRange(k: Kit) {
  const tone = hex('#f2dfa6')
  const arched: Win = {
    w: 1,
    h: 1.8,
    sill: 0.9,
    gap: 3.4,
    kind: 'round',
    fill: 'shutter',
    depth: 0.3
  }
  const body = (p: Point[], level: number, n: number, blank: number[] = []) => {
    const y0 = k.low(grow(p, 1)) - 1
    k.mass(
      p,
      y0,
      [
        base(y0, level),
        ...Array.from(
          { length: n },
          (_, i): Storey => ({ h: 3.6, win: arched, band: true, eave: i === n - 1 ? 0.7 : 0.45 })
        )
      ],
      { crown: 'rail', tone, trim: TONE.white, blank }
    )
    return level + n * 3.6
  }
  // It steps forward and up from the old wall towards Bansi Ghat.
  const steps: [Point[], number, number, number[]][] = [
    [rect(-78, -32, -52, 16), 598.4, 2, [2]],
    [rect(-80, 16, -44, 40), 598.4, 3, [0, 2]],
    [rect(-82, 40, -44, 60), 598.4, 4, [0]],
    [rect(-66, 60, -48, 78), 598.4, 4, [0]]
  ]
  for (const [p, level, n, blank] of steps) {
    const top = body(p, level, n, blank)
    const front = new Line(...p[3], ...p[0])
    // Round-shouldered bays with three close windows on every floor, each under its own small roof.
    const bays = Math.max(1, Math.round(front.len / 10))
    for (let i = 0; i <= bays; i++) {
      const t = 2.2 + ((front.len - 4.4) * i) / bays
      const q: Point[] = [
        front.flat(t - 2.2, -0.4),
        front.flat(t - 2.2, 0.5),
        front.flat(t - 1.3, 1.5),
        front.flat(t + 1.3, 1.5),
        front.flat(t + 2.2, 0.5),
        front.flat(t + 2.2, -0.4)
      ]
      const y0 = k.low(q) - 1
      const three: Win = { ...arched, w: 0.72, gap: 0.95 }
      k.mass(
        q,
        y0,
        [
          base(y0, level),
          ...Array.from({ length: n }, (): Storey => ({ h: 3.6, win: three, eave: 0.45 }))
        ],
        { crown: 'none', tone, trim: TONE.white, blank: [5] }
      )
      const [x, z] = front.flat(t, 0.2)
      if (i === 0 || i === bays) k.dome(x, top, z, 1.9, TONE.white)
      else
        k.bangla(x, top, z, 2.2, 1.4, 1.2, Math.atan2(front.dz, front.dx), TONE.white, TONE.white)
    }
  }
  // The white terrace arcade that stands on the lake wall.
  const deck = 595.6
  const f = new Line(-88.5, 53, -88.5, 22)
  k.slab(rect(-89, 21.5, -80, 53.5), 588, deck, L.MARBLE, TONE.white, L.WHITE, tone)
  k.arcade(f, 0.4, f.len - 0.4, deck, deck + 3.4, 10, 0, 0.35, TONE.white, { r: 0.13, rail: 0.8 })
  k.bar(f, 0, f.len, deck + 3.4, deck + 3.65, -8, 0.05, L.WHITE, TONE.white)
  k.block(f, 0, f.len, deck + 3.4, deck + 3.65, -8, 0.05)
  k.eave(f, 0, f.len, deck + 3.6, 0.8, TONE.white, 1)
  k.crown(f, 0, f.len, deck + 3.65, 'rail', TONE.white)
  for (const t of [6, 12.5, 15.5, 18.5, 25])
    k.pane(f, t - 0.6, t + 0.6, deck, deck + 2.3, -7.9, 'door')
}
