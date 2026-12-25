import type { Point, World } from '../data'
import { L } from '../layers'
import { hex, type Rgb, shade } from '../mesh'
import { TREE } from '../tile'
import { shadows, weather } from './aging'
import { grow, type Kit, Line, rect, ring, type Storey, TONE, type Win } from './kit'
import { lakeWall } from './palace'

const { cream } = TONE

/** Soot and rain have turned every ledge of the old palace grey. */
const ledge = hex('#a3978a')

/** Where one photo of a palace front hangs on its wall: s and y of its edges, and the part of the sheet it uses. */
interface Sheet {
  layer: number
  s0: number
  s1: number
  y0: number
  y1: number
  v0?: number
  v1?: number
}

/** Paints a strip of wall with what a photo shows there, as if projected from the lake. The strip may stand out or slant. */
function skin(
  k: Kit,
  f: Line,
  sheets: readonly Sheet[],
  [sa, oa]: readonly [number, number],
  [sb, ob]: readonly [number, number],
  y0: number,
  y1: number,
  tone: Rgb,
  lift = 0
) {
  for (const h of sheets) {
    const [a, b] = [Math.max(sa, h.s0), Math.min(sb, h.s1)]
    if (b - a < 0.05) continue
    const o = (s: number) => oa + ((ob - oa) * (s - sa)) / (sb - sa)
    const u = (s: number) => 0.002 + (0.996 * (h.s1 - s)) / (h.s1 - h.s0)
    const { v0 = 0.002, v1 = 0.998 } = h
    const v = (y: number) => v0 + ((v1 - v0) * (y - lift - h.y0)) / (h.y1 - h.y0)
    k.m.quad(
      [f.at(b, y0, o(b)), f.at(a, y0, o(a)), f.at(a, y1, o(a)), f.at(b, y1, o(b))],
      [
        [u(b), v(y0)],
        [u(a), v(y0)],
        [u(a), v(y1)],
        [u(b), v(y1)]
      ],
      h.layer,
      tone
    )
  }
}

/** A bay that stands out from a photographed wall and wears its own part of the photo. */
function bay(
  k: Kit,
  f: Line,
  sheets: readonly Sheet[],
  s0: number,
  s1: number,
  y0: number,
  y1: number,
  depth: number,
  tone: Rgb
) {
  k.bar(f, s0, s1, y0, y1, 0, depth, L.WHITE, shade(ledge, 1.25))
  skin(k, f, sheets, [s0, depth + 0.03], [s1, depth + 0.03], y0, y1, tone)
}

const gold = hex('#e9b84e')
/** The northern lake side: the garden palace on its cliff, the boat houses, and the ranges beside it. */
export function lakeSide(k: Kit, w: World) {
  terrace(k)
  boatHouses(k)
  northWing(k)
  middle(k)
  slope(k, w)
  k.flood(new Line(-89, -34, -89, -104))
}

/** The southern lake side: the queens' palace above the pale hotel range at the water. */
export function queensSide(k: Kit) {
  queens(k)
  lakeRange(k)
  marqueeHouse(k, 83, 103, 605.6, [
    [82.6, 89, 1.5],
    [97, 103.4, 1.5],
    [88.4, 97.6, 2.3]
  ])
  // Its smaller neighbour to the south, with a lower roof.
  marqueeHouse(k, 104.6, 118, 603.2, [
    [104.2, 109.2, 1.1],
    [113.4, 118.4, 1.1],
    [108.6, 114, 1.6]
  ])
  for (const f of [new Line(-33, 92, -33, 8), new Line(-82, 64, -82, 20)]) k.flood(f)
}

/**
 * The wall under Badi Mahal, the garden palace on top of the rock: old plaster nearly 40 m above the lake,
 * with ledges, rain runs, bare masonry near its foot, two rows of balconies, and a tree-filled court behind it.
 */
function terrace(k: Kit) {
  const top = 628
  const tone = hex('#e8d5bd')
  const trim = ledge
  const stone = hex('#b9ad98')
  const lime = hex('#d9cab4')
  const ledges = [623.2, 617.9, 613.2, 607.4, 601.8]
  const slit: Win = {
    w: 0.8,
    h: 1.1,
    sill: 1.5,
    gap: 2.85,
    kind: 'rect',
    fill: 'dark',
    depth: 0.35
  }
  k.age = weather([top, ...ledges], 599, 0.95)
  /** covered is the height up to which the photo hides the wall, so it needs no painted grid there. */
  const sheer = (p: Point[], y1: number, blank: number[], covered = 0) => {
    const y0 = k.low(grow(p, 1)) - 1
    const steps = [y0, ...ledges.filter(y => y < y1 - 3).reverse(), y1]
    const last = steps.length - 2
    const rows = steps.slice(1).map(
      (y, i): Storey => ({
        h: y - steps[i],
        layer: y <= covered ? L.WHITE : L.STAINED,
        band: i < last,
        win: i === last ? slit : undefined,
        eave: i === last ? 0.7 : undefined
      })
    )
    k.mass(p, y0, rows, { crown: 'plain', tone, trim, blank })
  }
  sheer(rect(-88, -104, -74, -34), top, [1, 3], 613.2)
  sheer(rect(-74, -104, -46, -96), top - 2, [1, 3])
  sheer(rect(-74, -46, -46, -34), top - 7, [3])
  sheer(rect(-56, -96, -46, -46), top - 10, [0, 2])
  k.age = null
  const west = new Line(-88, -34, -88, -104)
  const north = new Line(-88, -104, -46, -104)
  shadows(k, north, 0, 42, [top - 2, ...ledges], tone)
  // Two rows of balconies and small windows crown the wall, as in the photo it wears.
  const high = hex('#dfd2bd')
  const crown: Sheet[] = [
    { layer: L.WALL_TOP_A, s0: 35, s1: 70, y0: 617.9, y1: top + 1 },
    { layer: L.WALL_TOP_B, s0: 0, s1: 35, y0: 617.9, y1: top + 1 }
  ]
  skin(k, west, crown, [0, 0.08], [70, 0.08], 617.9, top + 0.95, high)
  if (k.fine) {
    for (const [a, b] of [
      [55.3, 57.8],
      [48.4, 50.4],
      [42.7, 47.5],
      [40, 41.8]
    ])
      bay(k, west, crown, a, b, 623.7, 626.9, 0.75, high)
    for (const [a, b] of [
      [57.4, 59],
      [54.2, 56],
      [48.4, 50.2],
      [43.7, 46.6],
      [40.5, 42],
      [35.6, 37.4],
      [32.4, 34.2]
    ]) {
      bay(k, west, crown, a, b, 618.2, 621.2, 0.8, high)
      k.eave(west, a - 0.2, b + 0.2, 621.3, 0.45, trim, 0, 0.8)
      const [x, z] = west.flat((a + b) / 2, 0.45)
      if (b - a > 2) k.bangla(x, 621.2, z, 1.4, 0.45, 0.9, Math.PI / 2, stone, stone)
      else k.dome(x, 621.2, z, 0.62, stone)
    }
  }
  for (const s of [6, 20, 34]) k.jharokha(north, s, 618.6, 2.4, 2.2, 1.1, stone)
  // Below the balconies the wall wears a photo of the real one: fallen plaster, bare stone, and rain runs.
  for (const [i, sheet] of [L.WALL_A, L.WALL_B, L.WALL_C].entries()) {
    const s1 = 70 - (70 / 3) * i
    k.picture(west, s1 - 70 / 3, s1, 599, 617.9, 0.05, sheet, lime, [0, 0, 1, 0.945])
    // The rough plinth behind the boat houses.
    k.picture(west, s1 - 70 / 3, s1, 596, 599, 0.05, L.WALL_C, lime, [0, 0.1, 1, 0.25])
  }
  k.picture(north, 0, 23, 599, 617.9, 0.05, L.WALL_B, lime, [0, 0, 1, 0.945])
  k.picture(north, 23, 42, 599, 617.9, 0.05, L.WALL_A, lime, [0, 0, 0.8, 0.945])
  // The hanging garden: earth fills the court almost to the roof, and big trees show from the lake.
  const garden = rect(-74, -96, -56, -46)
  k.slab(garden, 600, top - 5.5, L.LUSH, hex('#cfe0a0'), L.WHITE)
  for (const [kind, x, z, g] of [
    [TREE.neem, -68, -90, 1.35],
    [TREE.banyan, -64, -80, 1.25],
    [TREE.neem, -70, -72, 1.2],
    [TREE.banyan, -65, -63, 1.35],
    [TREE.neem, -69, -55, 1.45],
    [TREE.neem, -61, -50, 1.25]
  ])
    k.tree(kind, x, z, g, top - 5.5)
  // Shrubs have taken root in the cracks.
  for (const [s, y, g] of [
    [8, 616.4, 0.9],
    [51.5, 601.9, 1.2],
    [26, 606.9, 0.7]
  ]) {
    const [x, z] = west.flat(s, 0.5)
    k.tree(TREE.bush, x, z, g, y)
  }
  k.chhatri(-48, top - 1.4, -100, 1.8, 2.5, stone, { dome: stone, tip: gold })
}

/** The old boat houses that line the water below the wall: worn arcades of one and two floors. */
function boatHouses(k: Kit) {
  const y = 593.1
  const tone = hex('#cbbda4')
  const trim = hex('#b3a793')
  const arches = (w: number, h: number, gap: number): Win => ({
    w,
    h,
    sill: 0.05,
    gap,
    kind: 'cusp',
    fill: 'dark',
    depth: 1.1
  })
  k.age = weather([y + 8.4, y + 4.4], y - 1, 1.2)
  /** One house between two points along the wall, measured from its south end. */
  const house = (s0: number, s1: number, storeys: Storey[], crown: 'rail' | 'plain') => {
    const p = rect(-106, -34 - s1, -87.8, -34 - s0)
    k.mass(p, y - 4, [{ h: 4, layer: L.STAINED }, ...storeys], {
      crown,
      tone,
      trim,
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
      {
        h: 3.2,
        win: { w: 0.9, h: 1.5, sill: 0.8, gap: 3.4, fill: 'shutter' },
        layer: plain,
        band: true
      }
    ],
    'rail'
  )
  house(56.7, 70, [{ h: 4.2, win: arches(1.8, 3, 2.6), layer: plain, eave: 0.7 }], 'rail')
  k.age = null
  // A green tin shade on posts covers the northern roof.
  const f = new Line(-105, -92, -105, -103.6)
  const roof = y + 4.2
  for (const o of [0, -9])
    for (const s of [0.3, 4, 7.8, 11.3])
      k.bar(f, s - 0.06, s + 0.06, roof, roof + 2.7, o - 0.06, o + 0.06, L.PAINT, TONE.iron)
  k.bar(f, -0.4, f.len + 0.4, roof + 2.7, roof + 2.8, -9.5, 0.6, L.TIN, hex('#5f8f78'))
}

/** The ranges north of the wall: a cream service wing on the slope and the white palace with domed towers above it. */
function northWing(k: Kit) {
  const tone = hex('#d9cba9')
  const trim = ledge
  const win: Win = {
    w: 0.95,
    h: 1.4,
    sill: 1.3,
    gap: 4.2,
    kind: 'rect',
    fill: 'dark',
    depth: 0.3
  }
  const body = (p: Point[], tops: number[], blank: number[], crown: 'rail' | 'plain', t = tone) => {
    const y0 = k.low(p) - 1
    k.age = weather(tops, y0 + 1, 0.8)
    const rows = tops.map(
      (y, i): Storey => ({
        h: y - (i ? tops[i - 1] : y0),
        win: i ? win : undefined,
        layer: L.STAINED,
        eave: 0.75
      })
    )
    k.mass(p, y0, rows, { crown, tone: t, trim, blank })
    k.age = null
    const west = new Line(...p[3], ...p[0])
    shadows(k, west, 0, west.len, tops, t)
  }
  const long: Point[] = [
    [-67, -146.5],
    [-58.5, -147],
    [-55, -104],
    [-65, -104]
  ]
  body(long, [606.6, 612, 617.4, 622.4], [2, 3], 'plain')
  // Its upper floors wear a photo of the real wing. The bay in it steps out of the front.
  const front = new Line(...long[3], ...long[0])
  const wing: Sheet[] = [
    { layer: L.RANGES, s0: 0, s1: front.len, y0: 612, y1: 623.4, v0: 0.004, v1: 0.494 }
  ]
  skin(k, front, wing, [0, 0.08], [front.len, 0.08], 612, 623.35, hex('#d9ccba'))
  if (k.fine) bay(k, front, wing, 24, 29.2, 612, 623.3, 0.8, hex('#d9ccba'))
  body(rect(-76, -124, -64, -104), [599.5, 603, 606.5, 610], [1, 2], 'rail')
  const white = hex('#e0d6c3')
  body(rect(-50, -134, -38, -104), [613, 617.4, 621.6, 625.8, 630, 634.2], [2], 'rail', white)
  const floors: Storey[] = [3.8, 3.8, 3.6].map(h => ({
    h,
    win: { ...win, w: 0.8, gap: 2 },
    layer: L.STAINED,
    eave: 0.6
  }))
  for (const z of [-133, -118]) {
    const y0 = k.g(-50, z) - 1.5
    k.tower(-50, z, 2.7, y0, [{ h: 626.6 - y0, layer: L.STAINED }, ...floors], {
      tone: white,
      trim,
      dome: hex('#e2d6b8')
    })
  }
  for (const [x, z] of [
    [-39, -133],
    [-39, -106]
  ])
    k.chhatri(x, 634.2, z, 1.6, 2.4, cream, { dome: hex('#e2d6b8'), sides: 8 })
}

/** The ranges between the wall and the queens' palace: a glazed gallery and a tall block of small square windows. */
function middle(k: Kit) {
  const tone = hex('#dfcfa8')
  const trim = ledge
  const square: Win = {
    w: 0.9,
    h: 1.25,
    sill: 1.3,
    gap: 3.1,
    kind: 'rect',
    fill: 'shutter',
    depth: 0.3
  }
  const glazed: Win = { w: 1.7, h: 2.3, sill: 0.7, gap: 2.15, kind: 'rect', fill: 'glass' }
  const tall = rect(-50, -23, -34, 8)
  const y0 = k.low(tall) - 1
  const tops = [613.3, 617.8, 622.2, 627, 630]
  k.age = weather(tops, y0 + 1, 0.8)
  k.mass(
    tall,
    y0,
    tops.map((y, i) => ({
      h: y - (i ? tops[i - 1] : y0),
      win: i ? square : undefined,
      layer: L.STAINED,
      eave: i === 4 ? 0.8 : 0.5
    })),
    { crown: 'plain', tone, trim, blank: [1, 3] }
  )
  const low = rect(-56, -34, -40, -23)
  const g0 = k.low(low) - 1
  k.mass(
    low,
    g0,
    [
      { h: 618.6 - g0, layer: L.STAINED, band: true },
      { h: 4.2, win: glazed, layer: L.STAINED, eave: 0.9 },
      { h: 4.2, win: glazed, layer: L.STAINED, eave: 1 }
    ],
    { crown: 'rail', tone, trim, blank: [1] }
  )
  k.age = null
  const face = new Line(-50, 8, -50, -23)
  const sheet: Sheet[] = [
    { layer: L.RANGES, s0: 0, s1: 31, y0: 613.3, y1: 631, v0: 0.506, v1: 0.996 }
  ]
  const lime = hex('#d6cbbb')
  skin(k, face, sheet, [0, 0.08], [31, 0.08], 613.3, 630.95, lime)
  if (k.fine)
    for (const [a, b] of [
      [0, 5.4],
      [10, 12.4],
      [27.2, 29.8]
    ])
      bay(k, face, sheet, a, b, 613.3, 630.9, 0.6, lime)
  shadows(k, new Line(-56, -23, -56, -34), 0, 11, [622.8, 627], tone)
}

/**
 * The queens' palace from the lake: a sheer stained wall with one row of arched windows, two tall floors of
 * lattice that hang out on brackets, and ribbed towers from the rock to the roof. Every part wears its own strip of a photo.
 */
function queens(k: Kit) {
  const body = rect(-32, 8, -18, 92)
  const low = k.low(grow(body, 1)) - 1
  const wall = hex('#d6c3b0')
  const lace = hex('#a89a8b')
  const lime = hex('#d6cdbf')
  const [foot, sill, mid, top] = [612, 627.1, 631, 638]
  const shut: Win = {
    w: 1.3,
    h: 2.2,
    sill: 2.4,
    gap: 10.6,
    kind: 'round',
    fill: 'green',
    depth: 0.4
  }
  const rich: Win = { w: 0.8, h: 1.75, sill: 0.75, gap: 1.3, fill: 'dark', depth: 0.3 }
  const face = new Line(-32, 92, -32, 8)
  const sheets: Sheet[] = [
    { layer: L.QUEENS_A, s0: 42, s1: 84, y0: foot, y1: top + 0.8 },
    { layer: L.QUEENS_B, s0: 0, s1: 42, y0: foot, y1: top + 0.8 }
  ]
  k.age = weather([top, mid, sill, foot + 1], low + 2, 0.5, 1)
  k.mass(
    body,
    low,
    [
      { h: foot + 1 - low, layer: L.STAINED, band: true },
      { h: sill - foot - 1, layer: L.STAINED },
      { h: mid - sill, win: rich, eave: 0.7, tone: lace, layer: L.STAINED },
      { h: 5.4, win: rich, eave: 0.7, tone: lace, layer: L.STAINED },
      { h: 1.6, tone: lace, layer: L.STAINED }
    ],
    { crown: 'plain', tone: wall, trim: lace, blank: [3] }
  )
  // Middle, width, and whether a pavilion stands on top, south to north.
  const ribs: [number, number, boolean][] = [
    [1.5, 3, false],
    [13.2, 3.2, false],
    [25.3, 3.7, false],
    [37.8, 3.4, false],
    [51.4, 3.2, false],
    [64.55, 9.5, true]
  ]
  for (const [t, w, tall] of ribs) {
    const [i, o] = [w * 0.24, tall ? 2.6 : 2]
    const [a, b] = [t - w / 2, t + w / 2]
    const p: Point[] = [
      face.flat(a, -0.5),
      face.flat(a, 0.9),
      face.flat(a + i, o),
      face.flat(b - i, o),
      face.flat(b, 0.9),
      face.flat(b, -0.5)
    ]
    const y = k.low(grow(p, 0.6)) - 1
    const roof = tall ? top + 5.2 : top
    k.mass(
      p,
      y,
      [
        { h: foot - y, layer: L.STAINED },
        { h: roof - foot, tone: shade(wall, 0.8) }
      ],
      { crown: 'plain', tone: wall, trim: lace, blank: [0, 1, 2, 3, 4, 5] }
    )
    const e = 0.05
    const strip = (y0: number, y1: number, lift = 0) => {
      skin(k, face, sheets, [a, 0.9 + e], [a + i, o + e], y0, y1, lime, lift)
      skin(k, face, sheets, [a + i, o + e], [b - i, o + e], y0, y1, lime, lift)
      skin(k, face, sheets, [b - i, o + e], [b, 0.9 + e], y0, y1, lime, lift)
    }
    strip(foot, tall ? 636.3 : top + 0.75)
    // The tower repeats its lattice floor above the roof line.
    if (tall) strip(636.3, roof, roof - 636.3)
    for (const h of tall ? [sill, mid, 636.4, roof] : [mid, 636.4])
      k.eave(face, a + i, b - i, h + 0.1, 0.5, lace, 0, o, [i * 0.8, i * 0.8])
    if (!tall) continue
    const [x, z] = face.flat(t - 1.2, 0.3)
    k.chhatri(x, roof + 0.3, z, 2.7, 1.9, lace, { roof: 'bangla', hz: 1.9, dome: lace, tip: gold })
    const [sx, sz] = face.flat(b - 1.4, 0.5)
    k.chhatri(sx, roof + 0.3, sz, 1.1, 1.2, lace, { roof: 'bangla', dome: lace, tip: gold })
  }
  k.age = null
  // Between the towers the sheer wall stands back, and the lattice floors hang out over it on brackets.
  for (let i = 0; i < ribs.length; i++) {
    const a = ribs[i][0] + ribs[i][1] / 2
    const b = i + 1 < ribs.length ? ribs[i + 1][0] - ribs[i + 1][1] / 2 : 84
    skin(k, face, sheets, [a, 0.06], [b, 0.06], foot, sill, lime)
    bay(k, face, sheets, a, b, sill, top + 0.75, 0.95, lime)
    for (const h of [mid, 636.4]) k.eave(face, a, b, h + 0.1, 0.5, lace, 0, 0.95)
    k.bar(face, a, b, sill - 0.2, sill + 0.05, 0, 1.15, L.WHITE, lace)
    if (k.fine)
      for (let s = a + 0.5; s < b; s += 1.5) k.bracket(face, s, sill - 0.2, 0.85, 1.1, 0.13, lace)
    else k.panel(face, a, b, sill - 0.75, sill - 0.2, 0.1, L.WHITE, shade(wall, 0.5))
  }
  // Store rooms and a low pavilion break the roof line.
  for (const [s, w, h] of [
    [21.8, 9.4, 1.9],
    [11, 8, 1.5],
    [74, 8.6, 2]
  ]) {
    const f = face.part(s - w / 2, s + w / 2, -2.2)
    k.bar(f, 0, w, top, top + h, -4, 0, L.WHITE, shade(lace, 0.92))
    k.bar(f, -0.3, w + 0.3, top + h, top + h + 0.16, -4.3, 0.35, L.WHITE, shade(lace, 0.8))
  }
  // The white block that ends the palace towards the hotels, under three domes.
  const white = hex('#ebe5d6')
  const end = rect(-33, 92, -18, 107)
  const e0 = k.low(grow(end, 1)) - 1
  k.age = weather([631.4, 622], e0 + 3, 0.7, 1)
  k.mass(
    end,
    e0,
    [
      { h: 613 - e0, layer: L.STAINED, band: true },
      { h: 9, layer: L.STAINED, win: { ...shut, gap: 5.2, sill: 5.6 }, band: true },
      { h: 5, layer: L.STAINED, win: { ...shut, w: 1, h: 1.6, sill: 1.6, gap: 4.6 }, eave: 0.8 },
      { h: 4.4, layer: L.STAINED, win: { ...rich, gap: 2.6 }, eave: 0.9 }
    ],
    { crown: 'rail', tone: white, trim: white, blank: [0, 1] }
  )
  k.age = null
  for (const z of [95.5, 99.5, 103.5]) k.dome(-29.5, 631.4, z, z === 99.5 ? 2.3 : 1.7, white)
  // The service stair tower on the roof, and a few trees that grow up there.
  k.tree(TREE.neem, -24, 50, 0.7, top)
  k.tree(TREE.neem, -23, 76, 0.6, top)
}

/** The pale yellow hotel range at the water: arched windows in pairs, domed bays, and a white terrace. */
function lakeRange(k: Kit) {
  const tone = hex('#d2bf98')
  const white = hex('#ddd0b4')
  const arched: Win = {
    w: 1.15,
    h: 2,
    sill: 0.8,
    gap: 5.6,
    pair: 1.75,
    kind: 'round',
    fill: 'shutter',
    depth: 0.3
  }
  const level = 598.4
  const body = (p: Point[], n: number, blank: number[] = []) => {
    const y0 = k.low(grow(p, 1)) - 1
    k.mass(
      p,
      y0,
      [
        { h: level - y0, band: true, layer: L.WHITE, tone: shade(tone, 0.94) },
        ...Array.from(
          { length: n },
          (_, i): Storey => ({ h: 3.6, win: arched, band: true, eave: i === n - 1 ? 0.95 : 0.6 })
        )
      ],
      { crown: 'rail', tone, trim: white, blank }
    )
    return level + n * 3.6
  }
  // One roof line runs from the old wall to the restaurant. The southern half stands forward.
  const steps: [Point[], number, number[]][] = [
    [rect(-78, -32, -52, 16), 4, [2]],
    [rect(-80, 16, -44, 40), 4, [0, 2]],
    [rect(-82, 40, -44, 60), 4, [0]],
    [rect(-66, 60, -48, 78), 3, [0]]
  ]
  for (const [p, n, blank] of steps) {
    const top = body(p, n, blank)
    const front = new Line(...p[3], ...p[0])
    shadows(
      k,
      front,
      0,
      front.len,
      Array.from({ length: n }, (_, i) => level + (i + 1) * 3.6),
      tone
    )
    // Round-shouldered bays with three close windows on every floor, each under its own small roof.
    const bays = Math.max(1, Math.round(front.len / 12))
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
      const three: Win = { ...arched, w: 0.78, gap: 1, pair: undefined }
      const ends = i === 0 || i === bays
      const floors = ends ? n : n - 1
      k.mass(
        q,
        y0,
        [
          { h: level - y0, layer: L.WHITE, tone: shade(tone, 0.94) },
          ...Array.from({ length: floors }, (): Storey => ({ h: 3.6, win: three, eave: 0.45 }))
        ],
        { crown: 'none', tone, trim: white, blank: [5] }
      )
      const [x, z] = front.flat(t, 0.2)
      if (ends) k.dome(x, top, z, 1.9, white)
      else k.bangla(x, top - 3.6, z, 2.2, 1.4, 1.2, Math.atan2(front.dz, front.dx), white, white)
    }
  }
  // A long white shed shades the roof terrace of the northern half.
  const shed = new Line(-76, 12, -76, -28)
  const roof = level + 4 * 3.6
  for (let s = 0; s <= 40; s += 5)
    k.bar(shed, s - 0.07, s + 0.07, roof, roof + 2.6, -0.07, 0.07, L.PAINT, white)
  k.bar(shed, -0.5, 40.5, roof + 2.6, roof + 2.75, -9, 0.6, L.WHITE, white)
  k.face(
    shed.at(-0.5, roof + 2, 1.5),
    shed.at(40.5, roof + 2, 1.5),
    shed.at(40.5, roof + 2.7, 0.6),
    shed.at(-0.5, roof + 2.7, 0.6),
    [shed.dz, 0.5, -shed.dx],
    L.STRIPE,
    hex('#e9e6dc'),
    1 / 2
  )
  // The white terrace arcade that stands on the lake wall.
  const deck = 595.6
  const f = new Line(-88.5, 53, -88.5, 22)
  k.slab(rect(-89, 21.5, -80, 53.5), 588, deck, L.MARBLE, white, L.WHITE, tone)
  k.arcade(f, 0.4, f.len - 0.4, deck, deck + 3.4, 10, 0, 0.35, white, { r: 0.13, rail: 0.8 })
  k.bar(f, 0, f.len, deck + 3.4, deck + 3.65, -8, 0.05, L.WHITE, white)
  k.block(f, 0, f.len, deck + 3.4, deck + 3.65, -8, 0.05)
  k.eave(f, 0, f.len, deck + 3.6, 0.8, white, 1)
  k.crown(f, 0, f.len, deck + 3.65, 'rail', white)
  for (const t of [6, 12.5, 15.5, 18.5, 25])
    k.pane(f, t - 0.6, t + 0.6, deck, deck + 2.3, -7.9, 'door')
  // The restaurant at the south end sits under a white pitched canopy on posts.
  const top = level + 3 * 3.6
  const canopy = new Line(-66.4, 78, -66.4, 60)
  for (let s = 0.5; s <= 17.5; s += 3.4)
    k.bar(canopy, s - 0.08, s + 0.08, top, top + 2.5, -0.5, -0.34, L.PAINT, white)
  k.m.prism(
    [
      [-67.4, 59.4],
      [-47.4, 59.4],
      [-47.4, 78.6],
      [-67.4, 78.6]
    ],
    top + 2.5,
    top + 2.7,
    L.WHITE,
    white
  )
  k.m.cap(
    [
      [-67.4, 59.4],
      [-67.4, 78.6],
      [-47.4, 78.6],
      [-47.4, 59.4]
    ],
    top + 2.7,
    L.WHITE,
    white
  )
}

/**
 * A lake restaurant above Bansi Ghat: a pale base with hanging windows, a brown timber hall, and white tent roofs.
 * floor is the height of its dining room, and tents lists the two ends and the rise of each roof.
 */
function marqueeHouse(
  k: Kit,
  from: number,
  to: number,
  floor: number,
  tents: readonly (readonly [number, number, number])[]
) {
  const plan = rect(-53, from, -42.5, to)
  const tone = hex('#decb9f')
  const white = hex('#e9e4d6')
  const timber = hex('#5a3626')
  const y0 = k.low(grow(plan, 1)) - 1
  const level = floor - 5.4
  const arched: Win = { w: 1, h: 1.9, sill: 1.6, gap: 6, pair: 1.5, kind: 'round', fill: 'shutter' }
  k.age = weather([level, floor], y0 + 1, 0.5)
  k.mass(
    plan,
    y0,
    [
      { h: level - y0, layer: L.STAINED, band: true },
      { h: floor - level, layer: L.STAINED, win: arched, band: true, eave: 0.6 }
    ],
    { crown: 'none', tone, trim: hex('#eadfc2') }
  )
  k.age = null
  const top = floor + 3.3
  const n = plan.length
  for (let i = 0; i < n; i++) {
    const f = new Line(...plan[i], ...plan[(i + 1) % n])
    const bays = Math.round(f.len / 2.4)
    // Glass stands a little behind the posts, between a rail and a carved lintel.
    k.panel(f, 0, f.len, floor, top, -0.2, L.OF_GLASS, hex('#b9b6a8'))
    k.bar(f, 0, f.len, floor, floor + 0.9, -0.2, -0.04, L.WOOD, timber)
    k.bar(f, 0, f.len, top - 0.55, top, -0.25, 0.02, L.WOOD, timber)
    for (let j = 0; j <= bays; j++) {
      const s = (f.len * j) / bays
      k.bar(f, s - 0.11, s + 0.11, floor, top, -0.24, 0.02, L.WOOD, timber)
    }
    k.eave(f, -0.2, f.len + 0.2, top + 0.1, 1.1, white, 0)
    k.block(f, 0, f.len, floor, top, -0.25, 0)
  }
  // Three tents side by side: a tall one in the middle, each with a flat crown.
  for (const [z0, z1, h] of tents) {
    const [x0, x1] = [-53.4, -42.1]
    const low = rect(x0, z0, x1, z1)
    const mid = rect(x0 + 0.9, z0 + 0.8, x1 - 0.9, z1 - 0.8)
    const high = rect(x0 + 2.4, z0 + 2.2, x1 - 2.4, z1 - 2.2)
    for (const [a, b, ya, yb] of [
      [low, mid, 0, h * 0.62],
      [mid, high, h * 0.62, h]
    ] as const)
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4
        const d = new Line(...a[i], ...a[j])
        k.face(
          [a[j][0], top + ya, a[j][1]],
          [a[i][0], top + ya, a[i][1]],
          [b[i][0], top + yb, b[i][1]],
          [b[j][0], top + yb, b[j][1]],
          [d.dz, 1, -d.dx],
          L.WHITE,
          shade(white, i % 2 ? 0.93 : 1)
        )
      }
    k.m.cap(high, top + h, L.WHITE, white)
  }
  k.s.prism(plan, top, top + 0.6)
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
    // The railing below the old boat houses is as grey as they are.
    k.crown(f, 0, f.len, level + 2, 'rail', i > 7 ? hex('#a89c88') : hex('#e0d6bf'))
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
    [TREE.banyan, -100, -113, 1.05],
    [TREE.neem, -96, -124, 1],
    [TREE.banyan, -101, -135, 1.2],
    [TREE.neem, -88, -143, 1.1],
    [TREE.neem, -84, -116, 0.8],
    [TREE.neem, -52, -152, 2],
    [TREE.banyan, -72, -150, 1.4],
    [TREE.banyan, -97, -12, 1.2],
    [TREE.neem, -95, -27, 0.9],
    [TREE.neem, -92, 10, 1],
    [TREE.palm, -95, 17, 1.1],
    [TREE.palm, -94, 23, 1],
    [TREE.banyan, -72, 82, 1.3],
    [TREE.neem, -38, 70, 1.4],
    [TREE.neem, -39, 24, 1],
    [TREE.palm, -84, 63, 1]
  ])
    k.tree(kind, x, z, g)
  // Trees of the roof garden and the forecourt.
  for (const [x, z, y] of [
    [-16, -58, 634.8],
    [6, -58, 634.8],
    [-12, -92, 634.8]
  ])
    k.tree(TREE.neem, x, z, 1, y)
  for (const z of [-102, -69, -36]) k.tree(TREE.ashoka, 34, z + 8, 0.9)
  k.tree(TREE.neem, 53, -41, 1.1)
}
