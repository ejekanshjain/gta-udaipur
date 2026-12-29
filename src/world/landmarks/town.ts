import { type Point, ROAD } from '../data'
import { L } from '../layers'
import { GOLD, hex, type Rgb, shade } from '../mesh'
import { Occupancy } from '../occupancy'
import {
  banner,
  cart,
  cellUv,
  highMast,
  lights,
  panel,
  pennants,
  SIGN_LAYERS,
  signUv,
  teaStall
} from '../props'
import { random } from '../rand'
import { type Tiler, TREE } from '../tile'
import { grow, type Kit, Line, rect, ring, type Storey, TONE, turned, type Win } from './kit'
import { cloister, outward, Plan } from './lake'
import { arch, fountain } from './palace'

const { buff, cream, pale, white } = TONE
const stone = hex('#d6d0c2')
const slate = hex('#bdb9b0')
const paving = hex('#e6d9c0')
/** Tint of the worn tarmac in front of the gates. */
const TARMAC = hex('#c6c2bc')
const maroon: Win = { w: 1.15, h: 1.9, sill: 0.8, gap: 3.3, fill: 'shutter', hood: true }

/** Gangaur Ghat and Bagore ki Haveli: the lakefront wall of gate, bastion, haveli, and turrets above stepped stone. */
export function gangaur(k: Kit, t: Tiler) {
  const f = new Line(-138, -335, -150, -428)
  const level = t.w.waterLevel(-160, -370)
  // The ghat narrows from a wide platform at the gate to a ledge by the southern haveli.
  const pave: Point[] = [
    f.flat(97, -7),
    f.flat(20, -1),
    f.flat(20, 4),
    f.flat(36, 9.4),
    f.flat(62, 15.6),
    f.flat(80, 18.6),
    f.flat(97, 19)
  ]
  const y =
    Math.max(
      k.high([f.flat(97, 0), f.flat(40, 0), f.flat(97, 16)].map((p): Point => p)),
      level + 1.1
    ) + 0.1
  k.ghat(outward(pave), y, level - 1.6, L.PAVER, paving)
  k.flood(f.part(2, 92), 11, 3)
  gate(k, f, y)
  bastion(k, f, y)
  bagore(k, f, y)
  // Grey turret with a ribbed dome.
  const grey = hex('#b9b3a4')
  const [tx, tz] = f.flat(21, 0.6)
  k.tower(
    tx,
    tz,
    3,
    level - 4,
    [
      { h: 6.6 + y - level - 1.5, layer: L.ASHLAR, tone: buff, band: true },
      { h: 3.8, win: { ...maroon, w: 0.7, h: 1, kind: 'rect' }, band: true, tone: grey, eave: 0.6 },
      { h: 4.2, win: { ...maroon, w: 0.9, fill: 'jali' }, band: true, tone: grey, eave: 0.9 }
    ],
    { dome: hex('#cdbf9b'), trim: grey }
  )
  // The southern haveli drops straight into the lake.
  const low: Storey[] = [
    { h: y + 1.2 - (level - 4), layer: L.WHITE, band: true },
    { h: 3.6, win: { ...maroon, gap: 3.6 }, band: true },
    { h: 3.6, win: { ...maroon, gap: 3.6 }, band: true, eave: 0.7 }
  ]
  const south: Point[] = [f.flat(0), f.flat(19), f.flat(19, -13), f.flat(0, -13)]
  k.mass(south, level - 4, low, { crown: 'rail', tone: hex('#e3c88f') })
  const top = y + 1.2 + 7.2
  k.jharokha(f, 9.5, y + 4.9, 4.2, 2.6, 1.7, cream, { bays: 3, roof: 'bangla' })
  k.chhatri(...at3(f, 9.5, -1.6, top), 2.3, 2.6, cream, {
    roof: 'bangla',
    hz: 1.5,
    turn: Math.atan2(f.dz, f.dx)
  })
  for (const s of [2.5, 16.5]) k.chhatri(...at3(f, s, -1.6, top), 1.3, 2.2, cream)
  // White kiosk standing in the water.
  const [wx, wz] = f.flat(1, 6)
  k.slab(ring(wx, wz, 1.5, 12), level - 5, level + 1.6, L.MARBLE, white, L.WHITE)
  k.chhatri(wx, level + 1.6, wz, 0.95, 2, white, { sides: 6, dome: white })
  // Shrines and the big trees north of the gate.
  const [sx, sz] = f.flat(94, 6)
  shrine(k, sx, sz, y, 1.7, 5.4, white, -Math.PI / 2)
  k.tree(TREE.banyan, ...f.flat(92, 12), 0.9, y)
}

const at3 = (f: Line, s: number, o: number, y: number): [number, number, number] => {
  const [x, z] = f.flat(s, o)
  return [x, y, z]
}

/** Tripolia of Gangaur Ghat: three tall cusped arches below two storeys of balconies. */
function gate(k: Kit, f: Line, y: number) {
  const g = f.part(67, 85)
  const h = 8.2
  arch(
    k,
    g,
    y,
    5,
    [
      [3.6, 3.9, 6.4],
      [9, 5, 6.8],
      [14.4, 3.9, 6.4]
    ],
    h,
    stone,
    false,
    L.ASHLAR
  )
  const up: Storey[] = [
    { h: 4.2, win: { ...maroon, w: 1, h: 2.1, sill: 0.95, gap: 2.1 }, band: true },
    { h: 3.4, win: { ...maroon, w: 0.8, h: 1.5, gap: 2.2, fill: 'jali' }, band: true, eave: 0.6 }
  ]
  const deck: Point[] = [g.flat(0), g.flat(18), g.flat(18, -5), g.flat(0, -5)]
  k.mass(deck, y + h - 0.02, up, { crown: 'merlon', tone: hex('#ece2cb') })
  k.eave(g, 0, 18, y + h + 0.3, 1.5, cream, 1.5, 0, [0.6, 0.6])
  // Blue and white tiles run under the windows, with a row of red lozenges below them.
  for (let s = 0.7; s < 17; s += 2.1) {
    k.bar(g, s, s + 1.5, y + h + 0.62, y + h + 0.92, 0, 0.03, L.LATTICE, hex('#9fb6cf'))
    k.bar(g, s, s + 1.5, y + h + 0.4, y + h + 0.58, 0, 0.03, L.BANDHANI, hex('#c58d78'))
  }
  // Small iron balconies, and above them open pavilions that rise past the parapet.
  for (const [s, w, bays] of [
    [9, 4.8, 3],
    [3.2, 1.9, 1],
    [14.8, 1.9, 1]
  ]) {
    k.bar(g, s - w / 2, s + w / 2, y + h + 0.95, y + h + 1.07, 0, 0.55, L.WHITE, cream)
    for (let q = -w / 2 + 0.2; q <= w / 2 - 0.1; q += w / 6)
      k.bracket(g, s + q, y + h + 0.95, 0.5, 0.4, 0.06, cream)
    k.arcade(
      g,
      s - w / 2,
      s + w / 2,
      y + h + 1.07,
      y + h + 1.75,
      bays * 4,
      0.52,
      0.05,
      hex('#4f5564'),
      {
        kind: 'rect',
        r: 0.03,
        solid: false,
        single: true
      }
    )
    k.jharokha(g, s, y + h + 4.6, w, bays > 1 ? 3 : 2.5, 1.15, cream, {
      bays,
      roof: 'bangla',
      back: 'dark'
    })
  }
  // Half bastion on the north side.
  const [x, z] = f.flat(88, 0.9)
  k.tower(
    x,
    z,
    3.8,
    y - 3,
    [
      { h: 11, layer: L.ASHLAR, tone: stone, band: true },
      { h: 4.6, win: { ...maroon, w: 1.3, h: 2.3, fill: 'glass' }, band: true, eave: 0.8 }
    ],
    { dome: null }
  )
  k.crown(new Line(x - 2.8, z - 2.8, x + 2.8, z - 2.8), 0, 5.6, y + 12.6, 'rail', cream)
}

/** The great octagonal bastion: grey ashlar below, plaster and tall windows above. */
function bastion(k: Kit, f: Line, y: number) {
  const [x, z] = f.flat(60.3, -2.2)
  const p = ring(x, z, 7.4, 8, Math.PI / 8 - 0.13)
  k.mass(
    p,
    y - 4,
    [
      { h: 12.4, layer: L.ASHLAR, tone: slate, band: true },
      { h: 5, win: { ...maroon, w: 1.3, h: 2.6, gap: 4, fill: 'glass' }, band: true, eave: 0.8 }
    ],
    { crown: 'plain', tone: hex('#e8d6ab') }
  )
}

/** The haveli around its court: a balconied lake front, an entrance passage, and arcades inside. */
function bagore(k: Kit, f: Line, y: number) {
  const tone = hex('#f0e2bf')
  const front = f.part(24.3, 53.5)
  const n = front.len
  const court =
    Math.max(
      k.high([front.flat(4, -6), front.flat(26, -6), front.flat(26, -15), front.flat(4, -15)]),
      y
    ) + 0.12
  const body: Storey[] = [
    { h: 5, layer: L.WHITE },
    {
      h: 4.4,
      win: { ...maroon, w: 1.7, h: 2.7, sill: 0.4, gap: 3, fill: 'dark', depth: 0.8 },
      band: true,
      eave: 0.9
    },
    {
      h: 4.2,
      win: { ...maroon, w: 1.15, h: 2.2, sill: 0.7, gap: 1.75, kind: 'rect' },
      band: true,
      eave: 0.9
    }
  ]
  const quad = (a: number, b: number, c: number, d: number): Point[] => [
    front.flat(a, b),
    front.flat(c, b),
    front.flat(c, d),
    front.flat(a, d)
  ]
  const o = { crown: 'rail' as const, tone }
  k.mass(quad(0, 0, n - 5, -5.5), y - 3, [{ ...body[0], h: 7.6 }, ...body.slice(1)], o)
  arch(k, front.part(n - 5, n), y, 5.5, [[2.5, 3, 3.6]], 4.7, tone, false)
  k.mass(quad(n - 5, 0, n, -5.5), y + 4.6, body.slice(1), o)
  // A painted procession runs along the foot of the wall, as on the real haveli.
  const paint = 4.1
  for (let i = 0; i < 5; i++) {
    const [a, b] = [front.flat(1.4 + i * paint, 0.02), front.flat(1.4 + (i + 1) * paint, 0.02)]
    const v = i % 2 ? 0.002 : 0.502
    k.m.wall(...a, ...b, y + 0.75, y + 3.15, 0, 1, v, v + 0.496, L.PROCESSION, white)
  }
  // Carved gallery along the first floor.
  const g = front.part(1, n - 5.6)
  k.bar(g, 0, g.len, y + 4.3, y + 4.6, 0, 1.4, L.WHITE, slate)
  for (let s = 0.4; s < g.len; s += 1.7) k.bracket(g, s, y + 4.3, 1.1, 1, 0.1, slate)
  k.arcade(g, 0.1, g.len - 0.1, y + 4.6, y + 7.6, 11, 1.4, 0.2, slate, {
    r: 0.09,
    rail: 0.95,
    solid: false
  })
  k.eave(g, 0, g.len, y + 8, 2, cream, 0, 0, [0.5, 0.5])
  k.block(g, 0, g.len, y + 4.3, y + 5.5, 0, 1.4)
  // Red signboard over the roof line.
  k.bar(front, 6.5, 13, y + 14.7, y + 15.75, -0.6, -0.4, L.PAINT, hex('#a8323a'))
  const [ba, bb] = [front.flat(6.6, -0.38), front.flat(12.9, -0.38)]
  k.m.wall(...ba, ...bb, y + 14.75, y + 15.7, 0, 1, 0.004, 0.121, L.SIGN_6, white)
  // Court and the ranges around it.
  k.slab(quad(n - 4.1, 1.2, n - 0.9, -5.5), y - 3, y + 0.01, L.PAVER, paving, L.RUBBLE)
  // Steps climb from the passage to the court, which sits on higher ground.
  const climb = 5.5 + Math.max(0.3, court - y) * 1.7
  k.slab(quad(0, -5.5, n - 5, -16), y - 2, court, L.PAVER, paving, L.RUBBLE)
  k.slab(quad(n - 5, -climb, n, -16), y - 2, court, L.PAVER, paving, L.RUBBLE)
  k.stairs(front.part(n - 5, n), 0, 5, -5.5, y, -climb, court, paving, L.PAVER, 0.5)
  const inn: Storey[] = [
    { h: court - y + 3 },
    { h: 3.9, win: { ...maroon, w: 1.5, h: 2.7, sill: 0.1, fill: 'dark' }, band: true },
    { h: 3.8, win: maroon, band: true, eave: 0.7 }
  ]
  k.mass(quad(0, -16, n, -20.5), y - 3, inn, o)
  k.mass(quad(0, -5.5, 4, -16), y - 3, inn, { ...o, blank: [0, 2] })
  k.mass(quad(n - 3, -climb - 2.4, n, -16), y - 3, inn, { ...o, blank: [0, 2] })
  const c0 = front.flat(4, -5.5)
  const c1 = front.flat(n - 5, -5.5)
  const c2 = front.flat(n - 3, -16)
  const c3 = front.flat(4, -16)
  cloister(k, new Line(...c3, ...c2), court, 3.3, 2, 7, cream)
  cloister(k, new Line(...c1, ...c0), court, 3.3, 1.8, 7, cream)
  k.tree(TREE.neem, ...front.flat(15, -10.7), 0.55, court)
}

/** Lal Ghat, Hanuman Ghat, Ambrai Ghat, and the smaller steps along the old lakefront. */
export function ghats(k: Kit, t: Tiler) {
  const { w } = t
  const step = (p: Point[], tone = paving) => {
    const level = w.waterLevel(...p[0])
    const y = Math.max(k.high(p), level + 1) + 0.08
    k.ghat(p, y, level - 1.6, L.PAVER, tone)
    return { y, level }
  }
  const lal = step(rect(-127.5, -278, -121.8, -257))
  for (const z of [-275, -266, -258]) {
    k.slab(ring(-131.4, z, 1.25, 12), lal.level - 4, lal.level + 1.7, L.MARBLE, white, L.WHITE)
    k.chhatri(-131.4, lal.level + 1.7, z, 0.85, 1.9, white, { sides: 6, dome: hex('#b9c6cc') })
  }
  k.tree(TREE.banyan, -124, -262, 0.8, lal.y)
  const han = step(rect(-331, -506, -321, -479))
  shrine(k, -326.5, -484, han.y, 2, 6.5, white, Math.PI / 2)
  k.chhatri(-322.5, han.y, -503, 1.3, 2.3, cream)
  k.tree(TREE.banyan, -327, -498, 1.1, han.y)
  const kes = step(rect(-177, -497, -171.6, -471))
  k.chhatri(-175.6, kes.y, -495, 1.2, 2.2, cream)
  k.chhatri(-175.6, kes.y, -473, 1.2, 2.2, cream)
  // Ambrai Ghat: a broad paved point that faces City Palace.
  const amb = rect(-411, -191, -366, -145)
  const level = w.waterLevel(-390, -130)
  const y = level + 1.4
  k.ghat(amb, y, level - 1.6, L.PAVER, paving, 0.36)
  for (const [x, z] of [
    [-408.5, -188],
    [-368.5, -188],
    [-368.5, -148],
    [-408.5, -148]
  ])
    k.chhatri(x, y, z, 1.7, 2.6, cream, { dome: pale })
  shrine(k, -384, -157, y, 2.6, 8.5, hex('#f2e6cc'), 0)
  for (const [x, z] of [
    [-378, -172],
    [-398, -170],
    [-396, -183]
  ]) {
    k.slab(ring(x, z, 2.2, 10), y, y + 0.6, L.MARBLE, pale)
    k.tree(TREE.banyan, x, z, 1.15, y + 0.5)
  }
  for (const [x, z] of [
    [-404, -176],
    [-404, -160],
    [-374, -180],
    [-374, -160],
    [-389, -148]
  ])
    k.lamp(x, z, 3.4, y)
}

/** A small stone shrine: cella, porch, and curved spire. heading points from its door outward. */
export function shrine(
  k: Kit,
  x: number,
  z: number,
  y: number,
  half: number,
  h: number,
  tone: Rgb,
  heading: number,
  flag = true
) {
  const a = -heading
  const p = turned(x, z, half, half, a)
  k.slab(grow(p, half * 0.45), y, y + 0.5, L.MARBLE, shade(tone, 0.95))
  k.loft(
    p,
    x,
    z,
    y + 0.5,
    [
      [1.12, 0],
      [1.12, 0.25],
      [1, 0.4],
      [1, half * 1.5],
      [1.14, half * 1.56],
      [1.14, half * 1.68],
      [1, half * 1.75]
    ],
    L.WHITE,
    tone
  )
  k.s.prism(p, y, y + h * 0.7)
  spire(k, x, z, y + 0.5 + half * 1.7, half * 0.96, h - half * 1.7, tone, a, 9, flag)
  // Doorway with a tiny porch.
  const dx = Math.sin(heading)
  const dz = Math.cos(heading)
  const f = new Line(
    x + dx * half + dz * half,
    z + dz * half - dx * half,
    x + dx * half - dz * half,
    z + dz * half + dx * half
  )
  k.wall(
    f,
    half * 0.35,
    half * 1.65,
    y + 0.5,
    y + 0.5 + half * 1.4,
    [
      {
        s: half,
        w: half * 0.72,
        y: y + 0.55,
        top: y + 0.4 + half * 1.25,
        kind: 'cusp',
        fill: 'dark',
        depth: half * 0.12
      }
    ],
    L.WHITE,
    tone,
    tone,
    half * 0.13
  )
  k.eave(f, half * 0.2, half * 1.8, y + 0.6 + half * 1.45, half * 0.5, tone, 0, half * 0.1)
}

/** Plan of a stepped, many-cornered shikhara with half-width r. */
function ratha(x: number, z: number, r: number, a: number, plain = false): Point[] {
  const q: Point[] = []
  const side: [number, number][] = plain
    ? [
        [-0.82, 0.82],
        [-0.4, 0.98],
        [0.4, 0.98]
      ]
    : [
        [-0.8, 0.8],
        [-0.56, 0.8],
        [-0.56, 0.9],
        [-0.28, 0.9],
        [-0.28, 1],
        [0.28, 1],
        [0.28, 0.9],
        [0.56, 0.9],
        [0.56, 0.8]
      ]
  const c = Math.cos(a)
  const s = Math.sin(a)
  // North side first, so the ring matches the winding of rect().
  for (let e = 0; e < 4; e++)
    for (const [u, v] of side) {
      const [px, pz] = e === 0 ? [u, -v] : e === 1 ? [v, u] : e === 2 ? [-u, v] : [-v, -u]
      q.push([x + (px * c - pz * s) * r, z + (px * s + pz * c) * r])
    }
  return q
}

/** The curved, banded tower of a Nagara temple with its ribbed disc, pot, and pennant. */
export function spire(
  k: Kit,
  x: number,
  z: number,
  y: number,
  r: number,
  h: number,
  tone: Rgb,
  a: number,
  courses: number,
  flag = false,
  crown = true
) {
  const body = h * (crown ? 0.8 : 0.9)
  const n = k.fine ? courses : Math.max(3, Math.round(courses / 4))
  const curve = (t: number) => 1 - 0.72 * t ** 1.55
  const rings: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const s = curve(i / n)
    rings.push([s, (body * i) / n], [curve((i + 0.72) / n) * 1.0, (body * (i + 0.72)) / n])
    if (k.fine) rings.push([curve((i + 0.72) / n) * 0.93, (body * (i + 0.8)) / n])
  }
  rings.push([curve(1), body])
  k.loft(ratha(x, z, r, a, r < 3), x, z, y, rings, L.WHITE, tone)
  const c = r * curve(1)
  k.m.lathe(
    x,
    y + body,
    z,
    [
      [c * 0.7, 0],
      [c * 0.7, c * 0.3],
      [c * 1.25, c * 0.5],
      [c * 1.25, c * 0.8],
      [c * 0.6, c * 1.05]
    ],
    k.fine ? 16 : 8,
    L.WHITE,
    tone,
    k.fine ? 0.12 : 0
  )
  k.finial(x, y + body + c * 1.05, z, c * 0.42, crown ? TONE.brass : tone)
  if (flag) k.flag(x + c * 0.4, y + body, z, h * 0.32, hex('#e0651f'))
}

/** Jagdish Temple on its high plinth: 32 steps guarded by elephants, a pillared hall, and a tall carved spire. */
/**
 * The square below the Jagdish temple steps: a terracotta fence where autos wait,
 * bunting and cloth banners overhead, and saffron flags on the long house to the north.
 */
export function jagdishChowk(k: Kit) {
  const terracotta = hex('#8f4a34')
  const r = random(20357)
  const f = new Line(57.5, -375.7, 47.5, -375.7)
  const y = k.g(52.5, -375.4)
  k.bar(f, 0, f.len, y - 0.3, y + 0.35, -0.25, 0, L.PLASTER, terracotta)
  k.crown(f, 0, f.len, y + 0.35, 'merlon', terracotta, L.PLASTER)
  k.block(f, 0, f.len, y - 0.3, y + 1.4, -0.25, 0)
  // Yellow police barricades stand in front of the grey power cabinets by the fence.
  for (const x of [59.6, 62]) {
    k.m.box(x, y + 0.35, -374.5, 1, 0.75, 0.04, 1, 0, L.PAINT, hex('#e8c22e'), 1, true, true)
    for (const e of [-0.85, 0.85])
      k.m.box(x + e, y - 0.1, -374.5, 0.04, 1.3, 0.3, 1, 0, L.PAINT, TONE.iron)
    k.s.box(x, y - 0.1, -374.5, 1, 1.2, 0.3, 1, 0)
  }
  for (const x of [59.2, 60.5, 62.4]) {
    k.m.box(x, y - 0.2, -375.75, 0.5, 1.75, 0.28, 1, 0, L.PAINT, hex('#8f9698'), 1, true)
    k.s.box(x, y - 0.2, -375.75, 0.5, 1.75, 0.28, 1, 0)
  }
  // Stone bollards keep cars off the foot of the temple steps.
  for (let i = -2; i <= 2; i++) {
    const [x, z] = [51.7, -359 + i * 1.5]
    const g = k.g(x, z)
    k.m.lathe(
      x,
      g - 0.2,
      z,
      [
        [0.17, 0],
        [0.17, 1],
        [0.2, 1.06],
        [0.12, 1.16],
        [0.02, 1.26]
      ],
      6,
      L.ASHLAR,
      hex('#b9b3a4')
    )
    k.s.box(x, g, z, 0.16, 1, 0.16, 1, 0)
  }
  // Handcarts and a tea stall wait at the edges of the square.
  const cartAt = (x: number, z: number, dx: number, dz: number) => {
    const g = k.g(x, z)
    cart(k.m, { x, y: g, z, dx, dz }, r)
    k.s.box(x, g, z, 1, 1, 0.55, dx, dz)
  }
  cartAt(53.4, -367.6, 1, 0)
  cartAt(64.6, -374.6, 1, 0)
  cartAt(49.6, -353.2, 0.94, 0.34)
  teaStall(k.m, { x: 45.4, y: k.g(45.4, -374.9), z: -374.9, dx: 1, dz: 0 }, r, k.s)
  highMast(k.m, { x: 56.5, y: k.g(56.5, -374.7), z: -374.7, dx: -1, dz: 0 }, k.lamps, k.s)
  if (!k.fine) return
  // Brass handrails climb the steps on ball-topped posts.
  const steps = new Line(41, -371, 41, -345.5)
  const rise = k.g(47, -359)
  for (const at of [9.5, 12, 14.5]) {
    const rail = (o: number, h: number) => steps.at(at, rise + ((9.6 - o) / 9.6) * 6.1 + h, o)
    for (const h of [0.55, 0.98]) k.m.bar(rail(9.5, h), rail(0.1, h), 0.035, GOLD)
    for (let o = 0.1; o < 9.6; o += 1.56) {
      k.m.bar(rail(o, -0.1), rail(o, 1.06), 0.04, GOLD)
      k.m.lathe(
        ...rail(o, 1.04),
        [
          [0.02, 0],
          [0.08, 0.05],
          [0.08, 0.11],
          [0.01, 0.16]
        ],
        6,
        L.PAINT,
        GOLD
      )
    }
  }
  // A yellow heritage board names the square, and wall adverts fade on the old plaster.
  k.m.bar([57.6, y - 0.3, -376], [57.6, y + 2.5, -376], 0.035, TONE.iron)
  k.m.box(57.6, y + 1.7, -376, 0.5, 0.75, 0.03, 1, 0, L.PAINT, hex('#e3b62c'), 1, true, true)
  panel(k.m, [50.6, -376.45], [47.4, -376.45], y + 0.5, y + 2.3, cellUv(2, 2, 2), L.AD_A)
  panel(k.m, [66.7, -352.2], [67.6, -349.4], y + 0.4, y + 2.1, cellUv(1, 2, 2), L.AD_B)
  const top = y + 6.7
  const saffron = hex('#e8862a')
  for (let x = 48; x <= 64; x += 4) k.flag(x, top, -377.2, 1.7, saffron)
  banner(k.m, [49, -376.2], [63.5, -376.2], top - 1.2, 50)
  banner(k.m, [53, -376.2], [62, -376.2], y + 3.5, 57)
  // Strings of pennants cross the square well above the traffic.
  const g = (x: number, z: number, h: number): [number, number, number] => [x, k.g(x, z) + h, z]
  pennants(k.m, g(56, -376.4, 6.2), g(73.4, -368, 7.4), r)
  pennants(k.m, g(64, -376.4, 6.4), g(60, -348.6, 7), r)
  // Bulbs hang over the tea stall and the fruit carts by the fence.
  lights(k.m, g(47.8, -376.3, 4.4), g(56.5, -374.7, 4.6), 0.5, false)
  lights(k.m, g(56.5, -374.7, 4.6), g(65.6, -376.3, 4.4), 0.5, false)
}

export function jagdish(k: Kit) {
  const tone = hex('#bcb7a9')
  const pale2 = hex('#cdc8bb')
  const wash = hex('#e4e0d6')
  const ground = k.g(47, -359)
  const y = ground + 6.1
  const cz = -357.5
  const yard = rect(0, -371, 41, -345.5)
  // Floodlights on the terrace wall wash the temple and its steps.
  for (const [x, z] of [
    [35, -369],
    [19, -347],
    [3, -369]
  ])
    k.lamps.push(x, y + 5, z)
  const foot = k.low(yard) - 1
  k.m.cap(yard, y, L.MARBLE, hex('#d9d2c4'), 1 / 3)
  k.s.prism(yard, foot, y)
  for (let i = 0; i < 4; i++) {
    const f = new Line(...yard[i], ...yard[(i + 1) % 4])
    // Old whitewash over marble, with a heavy moulding halfway and a panelled wall above it.
    // Blind arches line the long walls, where children sell water and dogs sleep.
    const niche: Win = {
      w: 1.5,
      h: 2.3,
      sill: 0,
      gap: 3.4,
      kind: 'cusp',
      fill: 'white',
      depth: 0.22
    }
    const row = i === 1 || !k.fine ? [] : k.row(0.6, f.len - 0.6, ground + 0.5, niche)
    k.wall(f, 0, f.len, foot, y - 2.9, row, L.STAINED, wash, pale2)
    k.panel(f, 0, f.len, y - 2.9, y, 0, L.STAINED, wash)
    for (const [h, t, o] of [
      [y - 0.3, 0.3, 0.22],
      [y - 2.75, 0.22, 0.4],
      [y - 3, 0.25, 0.22]
    ])
      k.bar(f, 0, f.len, h, h + t, 0, o, L.WHITE, wash)
    for (let s = 1.1; s < f.len - 0.6; s += 2.2)
      if (i !== 1 || Math.abs(s - 12) > 4.4)
        k.bar(f, s - 0.12, s + 0.12, y - 2.5, y - 0.3, 0, 0.12, L.WHITE, pale2, false)
    if (i === 1) {
      k.crown(f, 0, 9, y, 'plain', pale2)
      k.crown(f, 15, f.len, y, 'plain', pale2)
    } else k.crown(f, 0, f.len, y, 'plain', pale2)
  }
  // Steps up from the chowk.
  const east = new Line(41, -371, 41, -345.5)
  k.stairs(east, 9.2, 14.8, 9.6, ground, 0, y, tone, L.MARBLE)
  // Shops shelter under the terrace on both sides of the steps.
  const deep = 1.7
  for (const [s0, s1, goods] of [
    [0, 7.6, [L.SH_CLOTH, L.SH_CRAFT, L.SH_BAGS]],
    [16.4, 25.5, [L.SH_PUPPETS, L.SH_SHOES, L.SH_CLOTH]]
  ] as const) {
    const f = east.part(s0, s1, deep)
    const w = f.len / goods.length
    const top = y - 2.75
    for (const [i, layer] of goods.entries())
      k.picture(f, i * w, (i + 1) * w, ground, top - 0.5, -1.2, layer)
    k.arcade(f, 0, f.len, ground, top - 0.25, goods.length, 0, 0.4, wash, {
      r: 0.17,
      kind: 'round'
    })
    k.slab(
      [f.flat(0, 0.1), f.flat(f.len, 0.1), f.flat(f.len, -deep), f.flat(0, -deep)],
      top - 0.25,
      top,
      L.MARBLE,
      wash,
      L.WHITE
    )
    k.eave(f, 0, f.len, top - 0.2, 0.9, wash, 1.6, 0.1)
    k.crown(f, 0, f.len, top, 'plain', wash)
    // A wall closes the open end of the row, or you see the awnings edge on through it.
    const end = s0 ? f.len : 0
    k.bar(f, end - 0.12, end + 0.12, ground - 1, top, -deep, 0.05, L.STAINED, wash)
    k.block(f, end - 0.12, end + 0.12, ground - 1, top, -deep, 0.05)
    for (const [i, c] of ['#c8452f', '#2f7f86', '#d9a02c'].entries()) {
      const [a, b, h] = [i * w + 0.35, (i + 1) * w - 0.35, top - 0.95]
      k.face(
        f.at(a, h, 0.1),
        f.at(b, h, 0.1),
        f.at(b, h - 0.75, 1.7),
        f.at(a, h - 0.75, 1.7),
        [0, 1, 0],
        L.STRIPE,
        hex(c)
      )
      k.face(
        f.at(a, h - 0.02, 0.1),
        f.at(b, h - 0.02, 0.1),
        f.at(b, h - 0.77, 1.7),
        f.at(a, h - 0.77, 1.7),
        [0, -1, 0],
        L.STRIPE,
        shade(hex(c), 0.6)
      )
      // The cloth hangs down in front and at both sides, so it never shows as a bare edge.
      k.panel(f, a, b, h - 1.02, h - 0.75, 1.7, L.STRIPE, hex(c))
      for (const e of [a, b])
        k.face(
          f.at(e, h, 0.1),
          f.at(e, h - 0.3, 0.1),
          f.at(e, h - 1.02, 1.7),
          f.at(e, h - 0.75, 1.7),
          [e === a ? -f.dx : f.dx, 0, e === a ? -f.dz : f.dz],
          L.STRIPE,
          shade(hex(c), 0.85)
        )
    }
  }
  for (const s of [8.5, 15.5]) {
    k.bar(east, s - 0.7, s + 0.7, ground - 1, ground + 3, 0, 8, L.STAINED, wash, false)
    k.bar(east, s - 0.7, s + 0.7, ground + 3, y - 0.2, 0, 3.6, L.STAINED, wash, false)
    k.block(east, s - 0.7, s + 0.7, ground - 1, ground + 3, 0, 8)
    k.block(east, s - 0.7, s + 0.7, ground + 3, y - 0.2, 0, 3.6)
    const [ex, ez] = east.flat(s, 1.8)
    k.elephant(ex, y - 0.2, ez, Math.PI / 2, 1.7, hex('#a9a598'))
    const [bx, bz] = east.flat(s, 6)
    k.elephant(bx, ground + 3, bz, Math.PI / 2, 1.25, hex('#a9a598'))
  }
  // White painted entrance gate.
  const g = east.part(8.2, 15.8, -0.6)
  k.wall(
    g,
    0,
    7.6,
    y,
    y + 4.2,
    [{ s: 3.8, w: 2.6, y, top: y + 3.1, kind: 'cusp', fill: 'open', depth: 0.5 }],
    L.WHITE,
    white
  )
  k.wall(
    g.flip(),
    0,
    7.6,
    y,
    y + 4.2,
    [{ s: 3.8, w: 2.6, y, top: y + 3.1, kind: 'cusp', fill: 'open', depth: 0.5 }],
    L.WHITE,
    white,
    white,
    1
  )
  for (const s of [0, 7.6]) k.bar(g, s - 0.02, s + 0.02, y, y + 4.2, -1, 0, L.WHITE, white, false)
  k.bar(g, -0.2, 7.8, y + 4.2, y + 4.5, -1.2, 0.2, L.WHITE, hex('#b9433a'))
  k.bangla(...at3(g, 3.8, -0.5, y + 4.5), 1.7, 0.6, 1.3, Math.PI / 2, white)
  k.block(g, 0, 2.5, y, y + 4.2, -1, 0)
  k.block(g, 5.1, 7.6, y, y + 4.2, -1, 0)
  // The temple on its own moulded platform, with the spire at the west end.
  const deck: Point[] = [
    [5.5, -364.5],
    [33.5, -364.5],
    [33.5, -350.5],
    [5.5, -350.5]
  ]
  const mx = 19.5
  k.loft(
    deck,
    mx,
    cz,
    y,
    [
      [1.04, 0],
      [1.04, 0.35],
      [1, 0.5],
      [1, 0.95],
      [1.03, 1.05],
      [1.03, 1.3],
      [1, 1.4],
      [1, 1.8]
    ],
    L.WHITE,
    tone
  )
  k.s.prism(deck, y, y + 1.8)
  const b = y + 1.8
  frieze(k, deck, y + 0.12, y + 1.7, 0.28, pale2)
  k.stairs(new Line(33.5, -360, 33.5, -355), 0.6, 4.4, 3.2, y, 0, b, tone, L.MARBLE)
  // Sanctum walls carry bands of figures below the spire.
  const sx = 13
  const core = ratha(sx, cz, 6.4, 0)
  k.loft(
    core,
    sx,
    cz,
    b,
    [
      [1.08, 0],
      [1.08, 0.3],
      [1.02, 0.5],
      [1.06, 0.8],
      [1, 1],
      [1, 3],
      [1.05, 3.15],
      [1.05, 3.4],
      [1, 3.5],
      [1, 5.3],
      [1.1, 5.5],
      [1.1, 5.75],
      [1, 6]
    ],
    L.WHITE,
    tone
  )
  k.s.prism(core, b, b + 14)
  frieze(k, core, b + 1, b + 5.3, 0.1, pale2)
  const s0 = b + 6
  spire(k, sx, cz, s0, 6, 20, tone, 0, 26, true)
  // Half spires that cling to the main tower.
  for (let e = 0; e < 4; e++) {
    const a = (e * Math.PI) / 2
    for (const [d, r, h] of [
      [4.1, 2.6, 9.6],
      [5.3, 1.7, 5.4]
    ])
      spire(k, sx + Math.cos(a) * d, cz + Math.sin(a) * d, s0, r, h, pale2, 0, 11, false, false)
    for (const o of [-1, 1])
      spire(
        k,
        sx + Math.cos(a) * 4 - Math.sin(a) * 3.3 * o,
        cz + Math.sin(a) * 4 + Math.cos(a) * 3.3 * o,
        s0,
        1.2,
        3.8,
        pale2,
        0,
        7,
        false,
        false
      )
  }
  // Open pillared floors step back under a stepped, bell-studded roof, with a porch bay in front.
  const hall = rect(20, -363, 31, -352)
  const porch = rect(30.8, -359.6, 33.4, -355.4)
  for (const [i, h] of [
    [0, 3.5],
    [1, 2.9]
  ]) {
    const base = b + i * 4
    for (const [p, last] of [
      [hall, false],
      [porch, true]
    ] as const) {
      for (let e = 0; e < 3; e++) {
        const f = new Line(...p[e], ...p[(e + 1) % 4])
        const door = last && e === 1 && !i
        const bays = last ? 1 : e === 1 ? 3 : 4
        k.arcade(f, 0.2, f.len - 0.2, base, base + h, bays, 0, 0.5, tone, {
          r: 0.27,
          kind: 'round',
          layer: L.WHITE,
          solid: false
        })
        // Leaning balcony walls covered in figures.
        if (!door && !(e === 1 && !last && !i)) {
          k.bar(f, 0, f.len, base - 0.25, base + 1, -0.2, 0.18, L.WHITE, tone)
          for (let s = 0; s < f.len - 0.2; s += 2.2)
            k.picture(
              f,
              s,
              Math.min(f.len, s + 2.2),
              base - 0.2,
              base + 0.95,
              0.21,
              L.CARVED,
              pale2
            )
          k.block(f, 0, f.len, base, base + 1, -0.3, 0.1)
        }
        k.eave(f, 0, f.len, base + h + 0.35, 1.2, pale2, 1.6, 0, [1.1, 1.1])
      }
      k.m.prism(p, base + h, base + h + 0.5, L.WHITE, tone)
      k.m.cap(p, base + h + 0.5, L.MARBLE, tone)
      k.ceiling(p, base + h, tone)
      k.s.prism(p, base + h, base + h + 0.4)
    }
  }
  for (const x of [23.5, 27.5])
    for (const z of [-360, -355]) k.pillar(x, b, z, 0.32, 3.5, tone, true)
  const roof = b + 7.3
  bellRoof(k, hall, roof, 3.6, 6, tone, pale2)
  bellRoof(k, porch, roof, 1.9, 4, tone, pale2)
  // Porch and the brass Garuda under its canopy.
  k.chhatri(37, y, cz, 1.35, 2.5, tone, { roof: 'dome' })
  figure(k, 37, y + 0.3, cz, 1.7, TONE.brass, 2)
  for (const [x, z, h] of [
    [4, -368, Math.PI / 2],
    [36.5, -368, Math.PI / 2],
    [4, -349, Math.PI / 2],
    [36.5, -349, Math.PI / 2]
  ])
    shrine(k, x, z, y, 1.7, 9.4, tone, h)
}

/** Carved bands wrapped round the foot of a temple wall, one sheet for every few metres. */
function frieze(k: Kit, p: readonly Point[], y0: number, y1: number, o: number, tone: Rgb) {
  for (let i = 0; i < p.length; i++) {
    const f = new Line(...p[i], ...p[(i + 1) % p.length])
    if (f.len < 0.5) continue
    const n = Math.max(1, Math.round(f.len / 3))
    for (let q = 0; q < n; q++)
      k.picture(f, (f.len * q) / n, (f.len * (q + 1)) / n, y0, y1, o, L.CARVED, tone)
  }
}

/** A temple hall roof: low steps that shrink towards a finial, each edged with small stone bells. */
function bellRoof(
  k: Kit,
  p: readonly Point[],
  y: number,
  h: number,
  steps: number,
  tone: Rgb,
  bells: Rgb
) {
  const mid: Point = [(p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2]
  const n = k.fine ? steps : 3
  for (let i = 0; i < n; i++) {
    const s = 1.02 - (i / n) * 0.82
    const q = p.map(([x, z]): Point => [mid[0] + (x - mid[0]) * s, mid[1] + (z - mid[1]) * s])
    const at = y + (h * i) / n
    k.m.prism(q, at, at + (h / n) * 0.72, L.WHITE, tone)
    k.m.cap(q, at + (h / n) * 0.72, L.WHITE, shade(tone, 0.9))
    const lip = grow(q, 0.12)
    k.m.prism(lip, at + (h / n) * 0.72, at + h / n, L.WHITE, bells)
    k.m.cap(lip, at + h / n, L.WHITE, bells)
    if (!k.fine) continue
    for (let e = 0; e < 4; e++) {
      const f = new Line(...q[e], ...q[(e + 1) % 4])
      const m = Math.max(1, Math.round(f.len / 1.3))
      for (let j = 0; j < m; j++) {
        const [x, z] = f.flat((f.len * (j + 0.5)) / m, -0.3)
        k.m.lathe(
          x,
          at + h / n,
          z,
          [
            [0.36, 0],
            [0.36, 0.16],
            [0.2, 0.36],
            [0.001, 0.6]
          ],
          6,
          L.WHITE,
          bells
        )
      }
    }
  }
  k.finial(...mid3(mid, y + h), 0.4, tone)
}

const mid3 = (p: Point, y: number): [number, number, number] => [p[0], y, p[1]]

/** A carved standing figure about h metres tall, for friezes. */
export function figure(k: Kit, x: number, y: number, z: number, h: number, tone: Rgb, wide = 1) {
  k.m.lathe(
    x,
    y,
    z,
    [
      [h * 0.13 * wide, 0],
      [h * 0.09 * wide, h * 0.3],
      [h * 0.13 * wide, h * 0.48],
      [h * 0.15 * wide, h * 0.72],
      [h * 0.05, h * 0.8],
      [h * 0.09, h * 0.9],
      [0.001, h]
    ],
    5,
    L.WHITE,
    tone
  )
}

/** A round bastion with a sloping foot, a moulded lip, and battlements. */
function drum(
  k: Kit,
  x: number,
  z: number,
  y: number,
  r: number,
  h: number,
  tone: Rgb,
  dome: boolean,
  layer: number = L.WHITE,
  ribs = false
) {
  const n = 12
  k.m.lathe(
    x,
    y - 2.5,
    z,
    [
      [r * 1.16, 0],
      [r * 1.1, 3.4],
      [r, 5],
      [r, h + 2.5]
    ],
    k.fine ? 18 : 10,
    layer,
    tone
  )
  k.m.lathe(
    x,
    y + h - 1.9,
    z,
    [
      [r, 0],
      [r + 0.2, 0.08],
      [r + 0.2, 0.3],
      [r, 0.38]
    ],
    k.fine ? 18 : 10,
    L.WHITE,
    cream
  )
  if (ribs && k.fine) {
    // Flat ribs circle the bastion, with a small window between them on every side.
    for (let q = 2.6; q < h - 2.4; q += 1.7)
      k.m.lathe(
        x,
        y + q,
        z,
        [
          [r, 0],
          [r + 0.14, 0.05],
          [r + 0.14, 0.26],
          [r, 0.32]
        ],
        18,
        layer,
        shade(tone, 0.94)
      )
    const o = ring(x, z, r + 0.02, 12)
    for (let i = 0; i < 12; i += 2) {
      const f = new Line(...o[i], ...o[i + 1])
      k.pane(f, f.len / 2 - 0.26, f.len / 2 + 0.26, y + 4.75, y + 5.6, 0.03, 'dark')
    }
  }
  k.m.cap(ring(x, z, r, 18), y + h, L.CONCRETE, TONE.grey)
  k.s.prism(ring(x, z, r * 1.06, n), y - 2.5, y + h)
  const p = ring(x, z, r + 0.05, n)
  for (let i = 0; i < n; i++) {
    const f = new Line(...p[i], ...p[(i + 1) % n])
    k.crown(f, 0, f.len, y + h, 'merlon', cream)
  }
  if (dome) k.chhatri(x, y + h, z, r * 0.52, 2.6, cream, { sides: 8, dome: pale })
}

/** A walled-city gate: a clear arched passage between bastions, with rooms and battlements above. f is its outer face. */
function pol(
  k: Kit,
  f: Line,
  y: number,
  deep: number,
  o: {
    w?: number
    h?: number
    tall?: number
    r?: number
    tone?: Rgb
    sides?: boolean
    both?: boolean
    dome?: boolean
    layer?: number
    /** Bastions with flat ribs and small windows. */
    ribs?: boolean
    /** Colour of the painted frame round the arch. */
    painted?: Rgb
  }
) {
  const w = o.w ?? 5.4
  const h = o.h ?? 6.2
  const tall = o.tall ?? 11.5
  const r = o.r ?? 3.8
  const tone = o.tone ?? buff
  const mid = f.len / 2
  const passages: [number, number, number][] = [[mid, w, h]]
  if (o.sides) passages.push([mid - w / 2 - 4.2, 3, 4], [mid + w / 2 + 4.2, 3, 4])
  arch(k, f, y, deep, passages, tall, tone, true, o.layer)
  // Heavy timber doors stand folded back inside the passage.
  for (const e of [-1, 1]) {
    const s = mid + e * (w / 2 - 0.1)
    k.bar(f, s - 0.09, s + 0.09, y + 0.1, y + h * 0.72, -1.5 - w / 2, -1.5, L.WOOD, hex('#b5835a'))
    for (let i = 0; i < 4 && k.fine; i++)
      k.bar(
        f,
        s - e * 0.12 - 0.05,
        s - e * 0.12 + 0.05,
        y + 0.6 + i * 1.05,
        y + 0.75 + i * 1.05,
        -1.5 - w / 2,
        -1.5,
        L.PAINT,
        TONE.iron
      )
  }
  for (const s of [0, f.len]) {
    drum(k, ...f.flat(s, -r * 0.3), y, r, tall - 1.5, tone, o.dome ?? true, o.layer, o.ribs)
    if (o.both)
      drum(k, ...f.flat(s, -deep + r * 0.3), y, r, tall - 1.5, tone, false, o.layer, o.ribs)
  }
  // Rows of shallow alcoves decorate the wall above the arch.
  if (k.fine)
    for (const face of [f, new Line(...f.flat(f.len, -deep), ...f.flat(0, -deep))])
      for (let s = r + 0.5; s < f.len - r - 0.8; s += 1.15) {
        const lift = y + tall - 3.1
        if (lift < y + h + 1.2) break
        k.bar(face, s - 0.4, s + 0.4, lift - 0.12, lift, 0, 0.16, L.WHITE, cream)
        k.pane(face, s - 0.27, s + 0.27, lift, lift + 0.95, 0.06, 'dark')
        k.bar(face, s - 0.36, s + 0.36, lift + 0.95, lift + 1.06, 0, 0.14, L.WHITE, cream)
      }
  if (o.painted) {
    for (const e of [-1, 1]) {
      const s = mid + e * (w / 2 + 0.34)
      k.bar(f, s - 0.2, s + 0.2, y, y + h + 0.5, 0, 0.09, L.PAINT, o.painted)
    }
    k.bar(
      f,
      mid - w / 2 - 0.54,
      mid + w / 2 + 0.54,
      y + h + 0.5,
      y + h + 0.95,
      0,
      0.11,
      L.PAINT,
      o.painted
    )
  }
  k.chhatri(...at3(f, mid, -deep / 2, y + tall), 2.4, 2.8, cream, {
    roof: 'bangla',
    hz: 1.7,
    turn: Math.atan2(f.dz, f.dx),
    dome: pale
  })
}

/** The wall round the royal cenotaphs of Ahar, broken where a tomb or road meets it, with a gate on the north side. */
export function aharWall(k: Kit, t: Tiler) {
  const { w } = t
  const built = new Occupancy(w)
  const lime = hex('#e9e0cc')
  const corners: Point[] = [
    [3692, -1178.5],
    [3697, -1200],
    [3696.6, -1348],
    [3590, -1350],
    [3590, -1178.5]
  ]
  for (let i = 0; i < corners.length; i++) {
    const f = new Line(...corners[i], ...corners[(i + 1) % corners.length])
    for (let s = 0; s + 3 <= f.len + 0.1; s += 3) {
      const free = [0, 1.5, 3].every(q => {
        const [x, z] = f.flat(s + q)
        const road = w.nearestRoad(x, z, 20, e => w.edgeClass[e] <= ROAD.foot)
        return (!road || road.d > w.edgeWidth[road.edge] / 2 + 0.6) && !built.blocked(x, z)
      })
      const gate = i === 4 && s > 84 && s < 90
      if (!free || gate) continue
      const y = Math.min(k.g(...f.flat(s)), k.g(...f.flat(s + 3)))
      k.bar(f, s, s + 3, y - 1, y + 2.1, -0.25, 0.25, L.PLASTER_WORN, lime)
      k.bar(f, s, s + 3, y + 2.1, y + 2.28, -0.36, 0.36, L.WHITE, lime)
      k.block(f, s, s + 3, y - 1, y + 2.3, -0.25, 0.25)
    }
  }
  const f = new Line(...corners[4], ...corners[0])
  const y = k.g(...f.flat(88.5))
  for (const s of [83.6, 90]) {
    k.bar(f, s, s + 1.4, y - 0.5, y + 4, -0.7, 0.7, L.PLASTER_WORN, lime)
    k.block(f, s, s + 1.4, y - 0.5, y + 4, -0.7, 0.7)
    k.chhatri(...f.at(s + 0.7, y + 4), 0.75, 1.5, lime, { dome: lime })
  }
  k.bar(f, 83.6, 91.4, y + 3.3, y + 4, -0.5, 0.5, L.WHITE, lime)
}

/** What is left of the old city wall beside a gate. It ends at the first house or road. */
function rampart(k: Kit, t: Tiler, from: Point, to: Point, y: number, tone: Rgb) {
  const { w } = t
  const built = new Occupancy(w)
  const len = Math.hypot(to[0] - from[0], to[1] - from[1])
  const step = 3
  const [ux, uz] = [(to[0] - from[0]) / len, (to[1] - from[1]) / len]
  for (let s = 0; s + step <= len + 0.1; s += step) {
    const p = (q: number): Point => [from[0] + ux * q, from[1] + uz * q]
    const free = [s, s + step / 2, s + step].every(q => {
      const [x, z] = p(q)
      const road = w.nearestRoad(x, z, 20, e => w.edgeClass[e] <= ROAD.foot)
      return (!road || road.d > w.edgeWidth[road.edge] / 2 + 1.6) && !built.blocked(x, z)
    })
    if (!free) return
    const f = new Line(...p(s), ...p(s + step))
    k.bar(f, 0, step, y - 2, y + 5.4, -0.9, 0.9, L.RUBBLE, tone)
    k.block(f, 0, step, y - 2, y + 5.4, -0.9, 0.9)
    k.crown(f, 0, step, y + 5.4, 'merlon', tone, L.RUBBLE, 0.7)
    k.crown(f.flip(), 0, step, y + 5.4, 'merlon', tone, L.RUBBLE, 0.7)
  }
}

/** The surviving gates of the old city wall, each with a passage at least 5 m wide. */
export function cityGates(k: Kit, t: Tiler, name: string) {
  const { ground, w } = t
  switch (name) {
    case 'Hathi Pol': {
      const y = ground.at(415, -1144)
      pol(k, new Line(402, -1151, 428, -1151), y, 13, {
        r: 3.4,
        tall: 11.5,
        both: true,
        layer: L.PLASTER_WORN,
        tone: hex('#cdb995'),
        sides: true
      })
      // The real gate is a square tower: a tall block with battlements stands over the passage.
      const sand = hex('#d2bf9b')
      k.mass(
        rect(406, -1149, 424, -1139.5),
        y + 11.4,
        [
          {
            h: 4.4,
            band: true,
            win: { w: 1.1, h: 1.9, sill: 1, gap: 3, fill: 'dark' }
          }
        ],
        { crown: 'merlon', tone: sand, trim: sand }
      )
      k.chhatri(415, y + 15.8, -1144.2, 1.7, 2.4, cream)
      rampart(k, t, [402, -1146], [392, -1146], y, sand)
      rampart(k, t, [428, -1146], [438, -1146], y, sand)
      for (const x of [407.5, 422.5]) {
        k.slab(turned(x, -1153.6, 1.2, 2.1, 0), y - 1, y + 0.7, L.ASHLAR, stone)
        k.elephant(x, y + 0.7, -1153.6, Math.PI, 2.3, hex('#8f8c86'), {
          howdah: hex('#c4453a'),
          trunkUp: true
        })
      }
      // A small tank with a fountain stands before the gate.
      fountain(k, 415, -1157.4, 2.1, stone)
      k.drape(turned(415, -1144, 24, 11, 0), L.SQUARE, TARMAC, 0.03, 1 / 9)
      break
    }
    case 'Delhi Gate': {
      const y = ground.at(1168, -995)
      pol(k, new Line(1156, -1000, 1180.6, -1000), y, 11, {
        r: 3.8,
        sides: true,
        layer: L.PLASTER_WORN,
        painted: hex('#9c3a2c'),
        tone: hex('#c9ab8f')
      })
      k.drape(rect(1149, -1008, 1187, -984), L.SQUARE, TARMAC, 0.03, 1 / 9)
      break
    }
    case 'Suraj Pol': {
      const y = ground.at(1273, -341)
      pol(k, new Line(1278, -352, 1278, -330), y, 10, {
        r: 3.6,
        tall: 12.6,
        ribs: true,
        layer: L.PLASTER_WORN,
        tone: hex('#c8b38b')
      })
      rampart(k, t, [1273, -356], [1273, -392], y, hex('#d9b983'))
      rampart(k, t, [1273, -326], [1273, -290], y, hex('#d9b983'))
      k.drape(rect(1264, -358, 1292, -324), L.SQUARE, TARMAC, 0.03, 1 / 9)
      // A half-round garden with one tall tree faces the gate.
      const half = ring(1283, -341, 11, 24, -Math.PI / 2).slice(0, 13)
      k.drape(half, L.LUSH, hex('#b9c08a'), 0.12, 1 / 2.4)
      for (let i = 0; i < half.length - 1; i++) {
        const f = new Line(...half[i], ...half[i + 1])
        const at = ground.at(...f.flat(f.len / 2))
        k.bar(f, 0, f.len, at - 0.3, at + 0.42, -0.14, 0.14, L.PLASTER_WORN, stone)
        k.block(f, 0, f.len, at - 0.3, at + 0.42, -0.14, 0.14)
      }
      k.tree(TREE.fig, 1288, -333.4, 0.95)
      for (const [px, pz] of [
        [1285, -349],
        [1291, -343],
        [1286.5, -345],
        [1287, -338.5],
        [1291.5, -339.5]
      ] as const)
        k.tree(px > 1290 ? TREE.flower : TREE.bush, px, pz, 0.8)
      break
    }
    case 'Udaipol': {
      const y = ground.at(1600, 33)
      pol(k, new Line(1603.8, 22, 1603.8, 43.4), y, 7.6, {
        r: 3.2,
        tall: 10.5,
        tone: hex('#e3bf86')
      })
      k.drape(rect(1590, 18, 1610, 48), L.PAVER, paving)
      break
    }
    case 'Kishan Pol': {
      const p = new Plan(829.5, 1002, -0.21)
      const y = ground.at(829.5, 1002)
      pol(k, p.line(9, -10, 9, 10), y, 15, {
        r: 4,
        tall: 11.5,
        both: true,
        layer: L.PLASTER_WORN,
        tone: hex('#d9bd86')
      })
      break
    }
    case 'Chand Pol': {
      const near = w.nearestRoad(-166, -681, 12, e => w.deck[e] === 1 && w.edgeClass[e] < ROAD.foot)
      const y = near ? ground.roadY(near.edge, near.x, near.z, near.s) : ground.at(-162, -681)
      const x = near?.x ?? -166
      const z = near?.z ?? -681
      const dx = near?.dx ?? 1
      const dz = near?.dz ?? 0
      const s = Math.sign(dx) || 1
      // The outer face looks west over the bridge.
      const f = new Line(
        x - dx * s * 4 - dz * s * 11,
        z - dz * s * 4 + dx * s * 11,
        x - dx * s * 4 + dz * s * 11,
        z - dz * s * 4 - dx * s * 11
      )
      pol(k, f, y, 8, { w: 6.4, h: 7.4, r: 3.6, tall: 12.4, tone: hex('#ead7ad') })
      for (const [px, pz] of [f.flat(0, -4), f.flat(f.len, -4)])
        k.m.prism(ring(px, pz, 4.2, 12), y - 7, y - 2.4, L.RUBBLE, stone)
      break
    }
    case 'Daiji Bridge Pol': {
      const near = w.nearestRoad(
        -187,
        -532,
        12,
        e => w.edgeClass[e] === ROAD.foot && w.edgeLen[e] > 40
      )
      const y = near ? ground.roadY(near.edge, near.x, near.z, near.s) : ground.at(-187, -532)
      const x = near?.x ?? -187
      const z = near?.z ?? -534
      const dx = Math.abs(near?.dx ?? 1)
      const dz = (near?.dz ?? 0) * Math.sign(near?.dx ?? 1)
      const f = new Line(
        x - dx * 2.5 - dz * 6,
        z - dz * 2.5 + dx * 6,
        x - dx * 2.5 + dz * 6,
        z - dz * 2.5 - dx * 6
      )
      pol(k, f, y, 5, { w: 3.4, h: 4, tall: 7.4, r: 2.2, tone: hex('#ecdcb6') })
      for (const [px, pz] of [f.flat(0, -2), f.flat(f.len, -2)])
        k.m.prism(ring(px, pz, 2.6, 10), y - 6, y - 2.4, L.RUBBLE, stone)
      k.m.prism(turned(x, z, 2.4, 5.6, Math.atan2(dz, dx)), y - 6, y - 0.4, L.RUBBLE, stone)
      break
    }
  }
}

/** Ghanta Ghar: a weathered stone base with jewellers in its arches, a white belfry with four clock faces, and tiered eaves. */
export function clockTower(k: Kit, x: number, z: number, a: number) {
  const y = k.g(x, z)
  const p = new Plan(x, z, a)
  const dark = hex('#6e7682')
  const wood = hex('#4f463b')
  const box = (h: number) => p.rect(-h, -h, h, h)
  k.slab(box(4.1), y - 1, y + 0.5, L.ASHLAR, hex('#858a90'))
  k.mass(
    box(3.4),
    y + 0.4,
    [
      {
        h: 4.6,
        win: { w: 2.6, h: 3.3, sill: 0.1, gap: 4.2, fill: 'dark', depth: 0.7 },
        band: true,
        eave: 1.7,
        layer: L.ASHLAR,
        tone: dark
      },
      {
        h: 4,
        win: { w: 2.2, h: 2.4, sill: 1, gap: 4.2, fill: 'dark', depth: 0.6 },
        band: true,
        eave: 1.5,
        layer: L.ASHLAR,
        tone: dark
      }
    ],
    { crown: 'none', trim: hex('#5f646b') }
  )
  const b = y + 9
  // The carved balcony of the upper stone storey.
  for (const f of sides(box(3.85))) {
    k.bar(f, 0, f.len, y + 5.2, y + 5.4, -0.5, 0, L.ASHLAR, dark)
    k.crown(f, 0, f.len, y + 5.4, 'rail', hex('#6f6a60'))
  }
  for (const [i, f] of sides(box(3.4)).entries()) {
    k.crown(f, 0, f.len, b, 'rail', hex('#77726a'))
    if (i % 2) continue
    // Jewellers trade from two of the arches.
    const m = f.len / 2
    k.pane(f, m - 1.3, m + 1.3, y + 0.5, y + 2.9, -0.45, 'shutter')
    const [cx, cz] = f.flat(m, 0.25)
    k.m.box(cx, y + 0.5, cz, 1.25, 0.95, 0.3, f.dx, f.dz, L.WOOD, hex('#7d5a3a'))
    k.m.box(cx, y + 1.45, cz, 1.25, 0.22, 0.3, f.dx, f.dz, L.OF_GLASS, hex('#dfeaea'))
    k.s.box(cx, y + 0.5, cz, 1.25, 1.2, 0.3, f.dx, f.dz)
    const n = i ? 67 : 7
    panel(
      k.m,
      f.flat(m - 1.5, 0.12),
      f.flat(m + 1.5, 0.12),
      y + 3.85,
      y + 4.6,
      signUv(n),
      SIGN_LAYERS[n >> 3]
    )
  }
  k.mass(
    box(2.6),
    b,
    [
      {
        h: 5.2,
        win: { w: 2.1, h: 3.8, sill: 0.5, gap: 3.6, fill: 'dark', depth: 0.7 },
        band: true
      },
      { h: 4.4, band: true },
      { h: 0.9, eave: 1.5 }
    ],
    { tone: white, trim: pale, crown: 'none', layer: L.WHITE }
  )
  const c = b + 5.2
  for (const f of sides(box(2.6))) {
    // Clock faces with raised rims and hands at ten past ten.
    dial(k, f, f.len / 2, c + 2.1, 0.95)
    // Three tiers of dark timber eaves step out under the roof.
    for (const [i, d] of [0.8, 1.25, 1.7].entries()) {
      const top = c + 3.5 + i * 0.62
      k.eave(f, 0, f.len, top, d, wood, 0, 0, [d, d])
      if (k.fine)
        for (let s = 0.3; s < f.len; s += 0.8) k.bracket(f, s, top - 0.1, 0.5, d * 0.7, 0.07, wood)
    }
    k.jharokha(f, f.len / 2, b + 0.3, 2.6, 0.01, 0.7, wood, { roof: 'flat', bays: 1 })
    k.bar(f, -0.6, f.len + 0.6, c - 0.25, c, 0, 0.6, L.WOOD, wood)
  }
  k.loft(
    box(2.7),
    x,
    z,
    b + 10.5,
    [
      [1.15, 0],
      [0.75, 0.9],
      [0.45, 1.7],
      [0.1, 2.4]
    ],
    L.WHITE,
    pale
  )
  k.finial(x, b + 12.8, z, 0.4)
}

const sides = (p: readonly Point[]) => p.map((q, i) => new Line(...q, ...p[(i + 1) % p.length]))

function dial(k: Kit, f: Line, s: number, y: number, r: number) {
  const n = k.fine ? 20 : 8
  const disc = (rr: number, o: number, tone: Rgb) => {
    const m = f.at(s, y, o)
    for (let i = 0; i < n; i += 2) {
      const q = (j: number): [number, number, number] => {
        const a = (j / n) * Math.PI * 2
        return f.at(s + Math.cos(a) * rr, y + Math.sin(a) * rr, o)
      }
      k.face(m, q(i), q(i + 1), q(i + 2), [f.dz, 0, -f.dx], L.PAINT, tone)
    }
  }
  disc(r * 1.14, 0.06, hex('#5a4634'))
  disc(r, 0.09, hex('#fbf8ee'))
  for (let i = 0; i < 12 && k.fine; i++) {
    const a = (i / 12) * Math.PI * 2
    k.panel(
      f,
      s + Math.cos(a) * r * 0.82 - 0.04,
      s + Math.cos(a) * r * 0.82 + 0.04,
      y + Math.sin(a) * r * 0.82 - 0.09,
      y + Math.sin(a) * r * 0.82 + 0.09,
      0.11,
      L.PAINT,
      TONE.black
    )
  }
  for (const [a, l] of [
    [2.62, 0.5],
    [0.52, 0.72]
  ])
    k.m.bar(
      f.at(s, y, 0.13),
      f.at(s + Math.cos(a) * r * l, y + Math.sin(a) * r * l, 0.13),
      0.035,
      TONE.black
    )
}

/**
 * The small square at the gate of Gangaur Ghat, where the story starts: an old banyan on a stone platform,
 * a wall shrine, a tea stall, upturned boats, flower baskets, and the garden wall of the haveli.
 */
export function gangaurChowk(k: Kit) {
  const r = random(4120)
  const old = hex('#9d9585')
  // Cobbles survive at the houses and round the tree. Tarmac covers the rest.
  k.drape(rect(-104, -412, -100.6, -398.2), L.COBBLE, old, 0.04)
  k.drape(rect(-126, -402, -116, -398), L.COBBLE, old, 0.04)
  k.drape(ring(-120.3, -405.6, 5, 10), L.COBBLE, shade(old, 0.92), 0.05)
  // The ring of floodlights that rises over the gate in photos.
  highMast(k.m, { x: -116.6, y: k.g(-116.6, -398.3), z: -398.3, dx: 1, dz: 0 }, [], k.s)
  // Shops and house lamps light this square already, so the mast adds one pool in the dark middle.
  k.lamps.push(-110.5, k.g(-110, -408) + 7, -408)
  // The banyan stands on a chabutra with two steps, where people sit through the afternoon.
  const [tx, tz] = [-120.3, -405.6]
  const base = k.low(ring(tx, tz, 3.4, 8)) - 0.6
  const top = k.high(ring(tx, tz, 2.6, 8)) + 0.5
  k.slab(ring(tx, tz, 3.1, 8, Math.PI / 8), base, top - 0.25, L.ASHLAR, stone, L.ASHLAR, slate)
  k.slab(ring(tx, tz, 2.6, 8, Math.PI / 8), base, top, L.DIRT, hex('#b5a58a'), L.ASHLAR, stone)
  k.tree(TREE.banyan, tx, tz, 1.15, top)
  // A lamp-black stone smeared with vermilion leans on the trunk, under a saffron flag.
  k.m.box(tx + 0.9, top, tz - 0.7, 0.22, 0.5, 0.16, 0.8, 0.6, L.PAINT, hex('#d8552a'), 1)
  k.flag(tx + 1.2, top, tz - 0.9, 3.2, hex('#e8742a'))
  // The wall shrine beside the shops: a white niche under a small dome.
  const [sx, sz] = [-108.4, -399.2]
  const sy = k.g(sx, sz)
  k.slab(rect(sx - 0.8, sz - 0.7, sx + 0.8, sz + 0.7), sy - 0.8, sy + 0.55, L.WHITE, white, L.WHITE)
  k.chhatri(sx, sy + 0.55, sz, 0.62, 1.15, white, { dome: hex('#e8742a'), tip: GOLD, solid: true })
  k.m.box(sx, sy + 0.55, sz, 0.2, 0.42, 0.14, 1, 0, L.PAINT, hex('#c9401f'), 1)
  k.flag(sx + 0.7, sy + 0.55, sz + 0.6, 2.6, hex('#c9401f'))
  // Marigolds and roses for the ghat, sold from flat cane baskets on the ground.
  for (const [x, z, tone] of [
    [-107.1, -399.7, '#e8a01c'],
    [-106.3, -400.1, '#d8552a'],
    [-109.9, -400.2, '#f0c22a'],
    [-117.6, -408.6, '#e8a01c'],
    [-116.9, -407.9, '#c93a4a'],
    [-117, -406.9, '#f0c22a']
  ] as const) {
    const y = k.g(x, z)
    k.m.lathe(
      x,
      y,
      z,
      [
        [0.3, 0],
        [0.42, 0.16],
        [0.4, 0.18]
      ],
      10,
      L.WOOD,
      hex('#b08a54')
    )
    k.m.lathe(
      x,
      y + 0.15,
      z,
      [
        [0.38, 0],
        [0.26, 0.12],
        [0.02, 0.2]
      ],
      10,
      L.PAINT,
      hex(tone)
    )
    // Tall enough that nobody steps up into the flowers.
    k.s.box(x, y, z, 0.32, 0.65, 0.32, 1, 0)
  }
  // Tea at the corner of the footpath, and a fruit cart on the lane side.
  teaStall(k.m, { x: -102.4, y: k.g(-102.4, -407.6), z: -407.6, dx: 0, dz: 1 }, r, k.s)
  cart(k.m, { x: -113.4, y: k.g(-113.4, -414.4), z: -414.4, dx: 1, dz: 0 }, r)
  k.s.box(-113.4, k.g(-113.4, -414.4), -414.4, 0.98, 1, 0.55, 1, 0)
  // The haveli's garden wall closes the gap to the shops. Two fishing boats lie upturned against it.
  const wall = new Line(-125.6, -397.4, -116, -397.4)
  const w0 = k.low([wall.flat(0), wall.flat(wall.len)]) - 0.6
  const w1 = k.high([wall.flat(0), wall.flat(wall.len)]) + 1.9
  k.bar(wall, 0, wall.len, w0, w1, -0.22, 0.22, L.STAINED, hex('#e6dcc6'))
  k.bar(wall, -0.1, wall.len + 0.1, w1, w1 + 0.14, -0.3, 0.3, L.WHITE, cream)
  k.block(wall, 0, wall.len, w0, w1 + 0.14, -0.22, 0.22)
  for (const [x, z, g] of [
    [-121.5, -392.5, 1.1],
    [-120.3, -381, 1.25],
    [-119.6, -368, 1],
    [-120.8, -354, 1.15]
  ])
    k.tree(z === -381 ? TREE.banyan : TREE.neem, x, z, g)
  for (const [z, lift, tone] of [
    [-399.3, 0, '#7a5a3c'],
    [-400.6, 0, '#3f6f8a'],
    [-399.9, 0.55, '#8a3b2e']
  ] as const) {
    const y = k.g(-122, z) + 0.34 + lift
    k.limb(
      [
        [-124.9, y - 0.05, z, 0.05],
        [-124.2, y, z, 0.34],
        [-122.4, y + 0.04, z, 0.52],
        [-120.6, y, z, 0.4],
        [-119.6, y - 0.05, z, 0.08]
      ],
      hex(tone),
      8,
      L.WOOD,
      0.62
    )
  }
  k.block(
    new Line(-124.9, -399.2, -119.6, -399.2),
    0,
    5.3,
    k.g(-122, -400) - 0.3,
    k.g(-122, -400) + 1.2,
    -0.6,
    1.7
  )
  // A stone trough and a hand pump, where cows drink on the way down to the water.
  const [px, pz] = [-101.2, -399.4]
  const py = k.g(px, pz)
  k.slab(
    rect(px - 0.5, pz - 0.9, px + 0.5, pz + 0.9),
    py - 0.6,
    py + 0.5,
    L.ASHLAR,
    slate,
    L.ASHLAR
  )
  k.m.tube(px, py, pz + 1.25, 0.05, 0.05, 1.1, 6, L.PAINT, TONE.iron)
  k.m.box(px, py + 1.05, pz + 1.1, 0.04, 0.05, 0.32, 1, 0, L.PAINT, TONE.iron, 1)
}
