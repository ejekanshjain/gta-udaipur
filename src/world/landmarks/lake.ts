import type { Point, World } from '../data'
import { L } from '../layers'
import { hex, type Rgb, shade } from '../mesh'
import { TREE } from '../tile'
import { weather } from './aging'
import { grow, type Kit, Line, rect, ring, type Storey, TONE, turned, type Win } from './kit'
import { arch, parasol } from './palace'

const { white, marble, cream } = TONE
const paving = hex('#efe7d8')

/** Turns site coordinates (u, v) into world points, so a slightly rotated plan can be drawn square. */
export class Plan {
  private readonly c: number
  private readonly s: number
  constructor(
    readonly x: number,
    readonly z: number,
    readonly a: number
  ) {
    this.c = Math.cos(a)
    this.s = Math.sin(a)
  }
  at(u: number, v: number): Point {
    return [this.x + u * this.c - v * this.s, this.z + u * this.s + v * this.c]
  }
  rect(u0: number, v0: number, u1: number, v1: number): Point[] {
    return rect(u0, v0, u1, v1).map(([u, v]) => this.at(u, v))
  }
  line(u0: number, v0: number, u1: number, v1: number) {
    return new Line(...this.at(u0, v0), ...this.at(u1, v1))
  }
}

/** Puts an outline into the winding every builder expects and drops a repeated last point. */
export function outward(p: readonly Point[]): Point[] {
  const q = p.slice(
    0,
    Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.1 ? -1 : undefined
  )
  let a = 0
  for (let i = 0; i < q.length; i++) {
    const b = q[(i + 1) % q.length]
    a += q[i][0] * b[1] - b[0] * q[i][1]
  }
  return a > 0 ? q : q.reverse()
}

/** A quay that covers both the surveyed island and any extra bank in the ground data. */
export function quay(
  w: World,
  outline: readonly Point[],
  cx: number,
  cz: number,
  n = 56,
  reach = 26
): Point[] {
  const p = outward(outline)
  const r = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    let far = 4
    for (let k = 0; k < p.length; k++) {
      const [ax, az] = p[k]
      const [bx, bz] = p[(k + 1) % p.length]
      const ex = bx - ax
      const ez = bz - az
      const d = c * ez - s * ex
      if (Math.abs(d) < 1e-6) continue
      const t = ((ax - cx) * ez - (az - cz) * ex) / d
      const u = ((ax - cx) * s - (az - cz) * c) / d
      if (t > 0 && u >= 0 && u <= 1) far = Math.max(far, t)
    }
    let out = far + 0.4
    for (let d = far; d < far + reach; d += 1)
      if (w.shoreAt(cx + c * d, cz + s * d) > -2.2) out = d + 1.5
    return out
  })
  return r.map((_, i): Point => {
    const a = (i / n) * Math.PI * 2
    const m = Math.max(r[i], (r[(i + n - 1) % n] + r[i] * 2 + r[(i + 1) % n]) / 4)
    return [cx + Math.cos(a) * m, cz + Math.sin(a) * m]
  })
}

/** Stone retaining wall, floor, and railing for an island. Returns the floor height. */
function island(
  k: Kit,
  p: readonly Point[],
  level: number,
  floor: number,
  tone: Rgb,
  rail: 'rail' | 'merlon' | 'none',
  gaps: readonly Point[] = []
) {
  // Lake water leaves a dark tide mark on the lime plaster, and rain runs down from the coping.
  k.age = weather([floor - 0.25], level - 0.6, 0.9)
  for (let i = 0; i < p.length; i++) {
    const f = new Line(...p[i], ...p[(i + 1) % p.length])
    k.wall(f, 0, f.len, level - 1.5, floor, [], L.STAINED, tone)
  }
  k.age = null
  k.m.prism(grow(p, 0.12), level - 5, level + 0.3, L.RUBBLE, hex('#8b8670'))
  k.m.cap(p, floor, L.PAVER, paving, 1 / 4)
  k.s.prism(p, level - 5, floor)
  for (let i = 0; i < p.length; i++) {
    const f = new Line(...p[i], ...p[(i + 1) % p.length])
    const [mx, mz] = f.flat(f.len / 2)
    if (gaps.some(([x, z]) => Math.hypot(x - mx, z - mz) < 6)) continue
    k.band(f, 0, f.len, floor - 0.25, floor, 0.15, tone)
    k.crown(f, 0, f.len, floor, rail, tone)
  }
}

/** A roofed walk with arches along one side of a court. f faces into the court. */
export function cloister(
  k: Kit,
  f: Line,
  y: number,
  h: number,
  deep: number,
  bays: number,
  tone: Rgb
) {
  const o = deep
  k.arcade(f, 0, f.len, y, y + h, bays, o, 0.34, tone, { r: 0.17 })
  k.bar(f, 0, f.len, y + h, y + h + 0.22, 0, o + 0.05, L.WHITE, tone)
  k.eave(f, 0, f.len, y + h + 0.2, 0.75, tone, 0, o)
  k.crown(f, 0, f.len, y + h + 0.22, 'rail', tone, L.WHITE, o)
  k.block(f, 0, f.len, y + h, y + h + 0.22, 0, o)
}

/** The white marble hotel that fills Jag Niwas island, with three courts players can walk through. */
export function lakePalace(k: Kit, w: World) {
  const outline = w.h.landmarks['Jagniwas Island']
  const level = w.waterLevel(-355, 40)
  const base = quay(w, outline, -357, 125)
  const y = Math.max(k.high(base), level + 1.6) + 0.1
  const north: Point = [-336, 72]
  island(k, base, level, y, white, 'rail', [north])
  const p = new Plan(-357, 120, 0.07)
  const pair: Win = {
    w: 1.3,
    h: 1.95,
    sill: 0.85,
    gap: 5.4,
    pair: 1.8,
    kind: 'round',
    fill: 'dark',
    depth: 0.4
  }
  const wide: Win = { w: 1.5, h: 2.1, sill: 0.8, gap: 3.4, kind: 'cusp', fill: 'dark', depth: 0.4 }
  const o = {
    tone: white,
    trim: white,
    crown: 'rail' as const,
    layer: L.WHITE,
    roof: L.MARBLE,
    roofTone: hex('#e4ddcf')
  }
  const two: Storey[] = [
    { h: 0.7, band: true },
    { h: 3.9, win: pair, band: true },
    { h: 3.8, win: pair, band: true, eave: 0.6 }
  ]
  // Ranges that face the city have wider arches above. Nothing but kiosks rises past two storeys.
  const grand: Storey[] = [...two.slice(0, 2), { h: 4.3, win: wide, band: true, eave: 0.7 }]
  // The south end is the old part: a low terrace range, a sheer white wall behind it, and a tall block of four floors.
  const low: Storey[] = [
    { h: 0.7, band: true },
    { h: 4, win: { ...wide, gap: 2.4 }, band: true, eave: 0.6 }
  ]
  const sheer: Storey[] = [...two.slice(0, 2), { h: 7.6, band: true }]
  const tall: Storey[] = [
    ...two.slice(0, 2),
    { h: 3.6, win: wide, band: true, eave: 0.5 },
    { h: 3.4, win: pair, band: true, eave: 0.5 },
    { h: 3.2, win: { ...pair, h: 1.5 }, band: true, eave: 0.7 }
  ]
  const masses: [number, number, number, number, Storey[], number[]?][] = [
    [28, -8, 41, 31, two],
    [33, 31, 41, 59, low, [0]],
    [28, 31, 33, 60, sheer, [0]],
    [24, -31, 41, -8, grand, [2]],
    [-44, -41, 6, -29, two],
    [14, -41, 24, -29, grand, [1]],
    [-44, -29, -33, -1, two, [0]],
    [-33, -12, -14, -1, two, [3]],
    [-4, -16, 6, 30, grand],
    [-26, -1, -14, 28, two, [0]],
    [-14, -12, -4, 30, two, [1, 3]],
    [-17, 30, 15, 41, two, [0]],
    [-5, 41, 8, 63, two, [0]],
    [8, 60, 31, 71, tall]
  ]
  for (const [a, b, c, d, st, blank] of masses)
    k.mass(p.rect(a, b, c, d), y - 0.05, st, { ...o, blank })
  // Gateways: the north landing, and the ways between the three courts.
  arch(k, p.line(6, -41, 14, -41), y, 12, [[4, 4.6, 4.6]], 8.5, white, true, L.WHITE)
  arch(k, p.line(6, -29, 6, -16), y, 10, [[6.5, 3.6, 4]], 8.4, white, false, L.WHITE)
  arch(k, p.line(15, 30, 28, 30), y, 11, [[6.5, 3.8, 4.2]], 8.4, white, false, L.WHITE)
  // Cloisters on the sunny sides of each court.
  cloister(k, p.line(-33, -29, -4, -29).flip(), y, 3.5, 2.6, 9, white)
  cloister(k, p.line(-14, -12, -33, -12).flip(), y, 3.5, 2.4, 6, white)
  cloister(k, p.line(28, -7, 28, 29).flip(), y, 3.5, 2.6, 11, white)
  cloister(k, p.line(6, 29, 6, -15).flip(), y, 3.5, 2.6, 13, white)
  cloister(k, p.line(8, 60, 27, 60), y, 3.5, 2.4, 6, white)
  // Lily pond court, garden court, and pool court.
  garden(k, p, -28, -25, -8, -15, y)
  garden(k, p, 11, 0, 23, 24, y)
  const pool = p.rect(12, 44, 24, 55)
  k.m.prism(grow(pool, 0.4), y, y + 0.25, L.MARBLE, marble)
  k.m.cap(grow(pool, 0.4), y + 0.25, L.MARBLE, marble)
  k.m.cap(pool, y + 0.27, L.POOL, hex('#3fa5b8'))
  k.s.prism(grow(pool, 0.4), y, y + 0.25)
  for (const [u, v, r] of [
    [-24, 34, 8],
    [-36, 14, 6],
    [-20, 48, 5]
  ]) {
    const [x, z] = p.at(u, v)
    if (w.shoreAt(x, z) < 1) continue
    k.m.prism(ring(x, z, r + 0.3, 24), y, y + 0.14, L.MARBLE, marble)
    k.m.cap(ring(x, z, r + 0.3, 24), y + 0.14, L.LUSH, hex('#cfe0a0'))
    k.s.prism(ring(x, z, r + 0.3, 12), y, y + 0.14)
  }
  // The domed bays that bulge from the lake fronts.
  const kiosk: Storey[] = [
    { h: 0.7 },
    { h: 3.9, win: wide, band: true },
    { h: 4.3, win: wide, band: true, eave: 0.7 }
  ]
  // Only the bays at the corners and the middle one carry a dome.
  for (const [u, v, r, domed] of [
    [41, -14.7, 3.6, 1],
    [41, 32, 3.8, 0],
    [24, -41, 2.6, 0],
    [14, -41.5, 2.2, 0],
    [5, -41.5, 2.2, 0],
    [-44, -41, 2.4, 1],
    [-44, -1, 2.4, 0],
    [41, 58, 2.2, 1],
    [41, 44, 2, 1],
    [31, 71, 2.6, 2],
    [8, 71, 2.4, 2]
  ]) {
    const [x, z] = p.at(u, v)
    const kind = domed === 2 ? tall : v > 40 ? low : kiosk
    k.tower(x, z, r, y - 0.05, kind, {
      tone: white,
      trim: white,
      layer: L.WHITE,
      dome: domed ? white : null,
      turn: p.a + Math.PI / 8
    })
  }
  for (const s of [9, 30])
    k.jharokha(p.line(41, -8, 41, 31), s, y + 5, 4.4, 2.6, 1.4, white, { roof: 'bangla' })
  // Roof pavilions.
  for (const [u, v, half, h] of [
    [1, 4, 2, y + 8.9],
    [34, -26, 1.7, y + 8.9],
    [34, 20, 1.6, y + 8.4],
    [20, 65, 2, y + 14.8]
  ]) {
    const [x, z] = p.at(u, v)
    k.chhatri(x, h, z, half, 2.2, white, { turn: p.a, dome: white })
  }
  k.mass(p.rect(-12, 6, -6, 16), y + 8.4, [{ h: 2.7, win: pair, band: true }], o)
  for (const f of [
    p.line(41, -31, 41, 71),
    p.line(41, 71, 8, 71),
    p.line(-6, 63, -6, 41),
    p.line(-44, -1, -44, -41),
    p.line(-44, -41, 24, -41)
  ])
    k.flood(f, 12)
  // Landing steps and jetty on the north side.
  const f = p.line(4, -47, 16, -47)
  const reach = landing(k, w, f, y, level)
  const j = [
    f.flat(2.5, reach),
    f.flat(9.5, reach),
    f.flat(9.5, reach + 12),
    f.flat(2.5, reach + 12)
  ].reverse()
  k.slab(j, level - 3, level + 0.5, L.WOOD, hex('#e8cda4'), L.MARBLE, white)
  for (const [u, v, kind, s] of [
    [-20, -20, TREE.palm, 0.8],
    [17, 12, TREE.flower, 1.2],
    [13, 3, TREE.palm, 0.9],
    [21, 21, TREE.palm, 0.9],
    [21, 3, TREE.flower, 1],
    [-10, 34, TREE.flower, 0.1],
    [-38, 10, TREE.palm, 1],
    [-34, 20, TREE.palm, 0.9],
    [-24, 38, TREE.palm, 1],
    [-14, 50, TREE.palm, 1],
    [48, -26, TREE.palm, 0.9],
    [37, 65.5, TREE.banyan, 1.05],
    [17, 18, TREE.neem, 1.1],
    [-20, -24, TREE.neem, 0.9]
  ])
    if (s > 0.2) {
      const [x, z] = p.at(u, v)
      if (w.shoreAt(x, z) > -3 || u > -13) k.tree(kind, x, z, s, y)
    }
}

/** Steps from a quay edge down to the water. Returns how far they reach from line f. */
function landing(k: Kit, w: World, f: Line, y: number, level: number) {
  let edge = 0
  for (let d = 0; d < 30; d += 0.5) if (w.shoreAt(...f.flat(f.len / 2, d)) > -2.2) edge = d + 1.5
  k.stairs(f, 0, f.len, edge + (y - level) * 1.9, level - 0.6, edge - 1, y, marble, L.MARBLE, 3)
  return edge + (y - level) * 1.6
}

/** Lawn panels with clipped hedges around a small fountain. */
function garden(k: Kit, p: Plan, u0: number, v0: number, u1: number, v1: number, y: number) {
  const box = p.rect(u0, v0, u1, v1)
  k.m.prism(box, y, y + 0.16, L.MARBLE, marble)
  k.m.cap(box, y + 0.16, L.LUSH, hex('#cfe0a0'))
  k.s.prism(box, y, y + 0.16)
  const cu = (u0 + u1) / 2
  const cv = (v0 + v1) / 2
  const pond = p.rect(
    cu - (u1 - u0) * 0.22,
    cv - (v1 - v0) * 0.2,
    cu + (u1 - u0) * 0.22,
    cv + (v1 - v0) * 0.2
  )
  k.m.prism(grow(pond, 0.35), y, y + 0.42, L.MARBLE, marble)
  k.m.cap(grow(pond, 0.35), y + 0.42, L.MARBLE, marble)
  k.m.cap(pond, y + 0.44, L.POOL, hex('#54887c'))
  k.s.prism(grow(pond, 0.35), y, y + 0.42)
  for (const [u, v, a, b] of [
    [cu, v0 + 0.4, (u1 - u0) / 2 - 0.4, 0.3],
    [cu, v1 - 0.4, (u1 - u0) / 2 - 0.4, 0.3]
  ]) {
    const [x, z] = p.at(u, v)
    k.hedge(x, z, a, b, 0.75, p.a, y + 0.1)
  }
}

/** Doodh Talai: the white three-domed pavilion under the hill, its low lake wall with kiosks, and the tall jet. */
export function doodhTalai(k: Kit, w: World) {
  const level = w.waterLevel(150, 850)
  const f = new Line(199, 884, 199, 856)
  const deep = 9
  const y = level + 3
  const base = [f.flat(0, 0), f.flat(28, 0), f.flat(28, -deep), f.flat(0, -deep)]
  // The foot leans out into the water and carries two mouldings.
  k.slab(grow(base, 0.7), level - 5, level + 0.5, L.PLASTER_WORN, white)
  k.slab(base, level, y, L.MARBLE, hex('#e4ddcf'), L.PLASTER_WORN, white)
  for (const h of [0.6, 2.7])
    k.bar(f, -0.2, 28.2, level + h, level + h + 0.25, 0, 0.2, L.WHITE, white)
  const back = f.part(0, 28, -deep).flip()
  // Steps come down to the hill road through a gap in the middle of the back rail.
  const [gx, gz] = back.flat(14, 5)
  k.stairs(back, 12.2, 15.8, 6, k.g(gx, gz) - 0.1, 0, y, white, L.PLASTER_WORN)
  for (const [q, s0, s1, n] of [
    [f, 0.3, 27.7, 9],
    [back, 0.3, 12, 4],
    [back, 16, 27.7, 4]
  ] as const)
    k.arcade(q, s0, s1, y, y + 3.4, n, -0.35, 0.35, white, { r: 0.16, rail: 0.9, crown: 0.5 })
  const sides = [
    new Line(...f.flat(28, 0), ...f.flat(28, -deep)),
    new Line(...f.flat(0, -deep), ...f.flat(0, 0))
  ]
  for (const q of sides)
    k.arcade(q, 0.3, deep - 0.3, y, y + 3.4, 3, -0.35, 0.35, white, {
      r: 0.16,
      rail: 0.9,
      crown: 0.5
    })
  const roof = y + 3.4
  k.slab(base, roof, roof + 0.3, L.MARBLE, white, L.WHITE)
  for (const q of [f, back]) {
    k.eave(q, 0, 28, roof + 0.2, 0.9, white, 1.4, 0, [0.9, 0.9])
    k.crown(q, 0, 28, roof + 0.3, 'rail', white)
  }
  for (const q of sides) {
    k.eave(q, 0, deep, roof + 0.2, 0.9, white, 1.4, 0, [0.9, 0.9])
    k.crown(q, 0, deep, roof + 0.3, 'rail', white)
  }
  // The middle dome is oblong and stands on a drum, taller than its neighbours.
  const [mx, mz] = f.flat(14, -deep / 2)
  k.mass(
    [f.flat(9.6, -1), f.flat(18.4, -1), f.flat(18.4, 1 - deep), f.flat(9.6, 1 - deep)],
    roof,
    [{ h: 1.5, band: true, eave: 0.5 }],
    { tone: white, trim: white, crown: 'none' }
  )
  k.bangla(mx, roof + 1.5, mz, 4.4, 3.5, 3, Math.PI / 2, white, TONE.brass)
  for (const s of [4.6, 23.4]) {
    const [x, z] = f.flat(s, -deep / 2)
    k.slab(ring(x, z, 3, 8), roof, roof + 1, L.WHITE, white)
    k.dome(x, roof + 1, z, 2.7, white, 16, TONE.brass)
  }
  // A low white wall with kiosks stands along the western embankment.
  const bank: Point[] = [
    [207, 800],
    [186, 777],
    [168, 764]
  ]
  for (let i = 0; i + 1 < bank.length; i++) {
    const q = new Line(...bank[i], ...bank[i + 1])
    k.bar(q, 0, q.len, level - 1, level + 1.9, -0.2, 0.2, L.PLASTER_WORN, white)
  }
  k.jet(150, level - 0.1, 835, 13, 3.2, 10)
  k.jet(120, level - 0.1, 860, 5, 2, 8)
}

/** A lawn inside a clipped hedge, centred on (u, v) of a plan. */
function lawnBed(k: Kit, p: Plan, u: number, v: number, hu: number, hv: number, y: number) {
  k.m.cap(p.rect(u - hu, v - hv, u + hu, v + hv), y + 0.05, L.LUSH, hex('#cfe0a0'), 1 / 3)
  for (const [du, dv, a, b] of [
    [0, -hv, hu + 0.2, 0.28],
    [0, hv, hu + 0.2, 0.28],
    [-hu, 0, 0.28, hv - 0.2],
    [hu, 0, 0.28, hv - 0.2]
  ]) {
    const [x, z] = p.at(u + du, v + dv)
    k.hedge(x, z, a, b, 0.55, p.a, y)
  }
}

/** The garden island: Gul Mahal's dome, two sandstone pavilions, arcades, and the elephants at the landing. */
export function jagMandir(k: Kit, w: World) {
  const outline = outward(w.h.landmarks['Jagmandir Island'])
  const level = w.waterLevel(-550, 900)
  const base = quay(w, outline, -555, 978, 72, 36)
  const y = Math.max(k.high(base), level + 2.6) + 0.1
  const stone = hex('#dcc596')
  const buff = hex('#ead9b4')
  const ivory = hex('#b8a987')
  // Ghat steps on the north-east wall run down into the lake, so boats can land and swimmers can climb out.
  const dock = base.indexOf(nearest(base, -441, 935))
  const wall = new Line(...base[dock], ...base[(dock + 1) % base.length])
  island(k, base, level, y, buff, 'rail', [
    [-432, 985],
    [-424, 985],
    [-428, 975],
    [-428, 995],
    wall.flat(wall.len / 2)
  ])
  k.stairs(wall, wall.len / 2 - 3.5, wall.len / 2 + 3.5, 9.8, level - 2, 0, y, buff, L.ASHLAR, 3)
  for (const s of [-4.4, 4.4]) k.lamp(...wall.flat(wall.len / 2 + s, -0.8), 3.2, y)
  const p = new Plan(-478, 976, -0.12)
  gulMahal(k, p, y, stone)
  // The arcaded east front, with marble elephants standing in the water before it.
  const lime = hex('#e4dac0')
  const front = eastFront(base)
  const f = new Line(...front)
  const n = Math.max(8, Math.round(f.len / 3.4))
  k.arcade(f, 0, f.len, y, y + 3.9, n, -0.9, 0.45, lime, { r: 0.2 })
  k.bar(f, 0, f.len, y + 3.9, y + 4.15, -4, -0.75, L.WHITE, lime)
  k.block(f, 0, f.len, y + 3.9, y + 4.15, -4, -0.75)
  k.eave(f, 0, f.len, y + 4.1, 0.8, lime, 1.7, -0.75)
  k.crown(f, 0, f.len, y + 4.15, 'merlon', lime, L.WHITE, -0.75)
  k.arcade(f.flip(), 0, f.len, y, y + 3.9, n, 4, 0.4, lime, { r: 0.2 })
  const step = f.len / 8
  const heading = Math.atan2(f.dz, -f.dx)
  for (let i = 0; i < 8; i++) {
    const s = step * (i + 0.5)
    const [x, z] = f.flat(s, 1.9)
    // Each stands on a tall plastered block, level with the sill of the arcade, under a dark painted lip.
    const block = turned(x, z, 1.35, 2.4, Math.atan2(f.dz, f.dx))
    const stand = y - 0.7
    k.age = weather([stand], level - 0.4, 0.9)
    k.slab(block, level - 5, stand, L.MARBLE, ivory, L.STAINED, ivory)
    k.age = null
    k.m.prism(grow(block, 0.1), stand - 0.16, stand - 0.02, L.PAINT, hex('#4a4438'))
    k.elephant(x, stand, z, heading, 2.7, ivory, {
      trunkUp: true,
      howdah: hex('#9c8a66'),
      layer: L.STAINED
    })
  }
  // Curtains hang in every arch, white with a red one between, gathered to the pillars.
  for (let i = 0; k.fine && i < n; i++) {
    const [a, b] = [(f.len * i) / n + 0.22, (f.len * (i + 1)) / n - 0.22]
    const reach = (b - a) * 0.47
    for (const [s0, d] of [
      [a, 1],
      [b, -1]
    ])
      for (const [far, o, tint] of [
        [reach, -1.02, '#e8e2d4'],
        [reach * 0.8, -0.95, i % 2 ? '#a8242c' : '#dcd3c0']
      ] as const) {
        // Wide at the rail, tied in at waist height, and loose below.
        const pleats: [number, number][] = [
          [y + 3.1, far],
          [y + 2.2, far * 0.62],
          [y + 1.35, far * 0.2],
          [y + 0.15, far * 0.36]
        ]
        for (let j = 0; j < 3; j++) {
          const [y1, w1] = pleats[j]
          const [y0, w0] = pleats[j + 1]
          for (const out of [1, -1])
            k.face(
              f.at(s0, y0, o),
              f.at(s0 + d * w0, y0, o),
              f.at(s0 + d * w1, y1, o),
              f.at(s0, y1, o),
              [f.dz * out, 0, -f.dx * out],
              L.WHITE,
              shade(hex(tint), 1 - j * 0.06)
            )
        }
      }
  }
  const flags = [hex('#d8382b'), hex('#f08a24'), hex('#f5f2ea')]
  for (let i = 0; i < 10; i++) {
    const [x, z] = f.flat((f.len * (i + 0.5)) / 10, -1)
    k.flag(x, y + 4.6, z, 3.2, flags[i % 3])
  }
  // Four hedged lawns fill the court between Gul Mahal and the elephants, with a basin where the walks cross.
  const court = new Plan(-448, 983, -0.12)
  for (const [u, v] of [
    [-5.4, -8.4],
    [5.4, -8.4],
    [-5.4, 8.4],
    [5.4, 8.4]
  ]) {
    lawnBed(k, court, u, v, 3.9, 6.4, y)
    const [x, z] = court.at(u, v)
    k.tree(TREE.flower, x, z, 0.9, y)
    k.lamp(...court.at(Math.sign(u) * 1.2, v * 1.7), 3, y)
  }
  basin(k, ...court.at(0, 0), 1.25, y + 0.02)
  // West of Gul Mahal a second garden court fills the ground up to the long hall.
  const middle = new Plan(-494, 987, -0.12)
  for (const u of [-6.6, 6.6])
    for (const v of [-5, 5]) {
      lawnBed(k, middle, u, v, 4.9, 3.6, y)
      k.tree(TREE.flower, ...middle.at(u, v), 0.8, y)
      k.tree(TREE.ashoka, ...middle.at(u * 1.5, v * 1.4), 0.6, y)
    }
  basin(k, ...middle.at(0, 0), 1.1, y + 0.02)
  // The north walk has open grass between bands of stone, so people cross it freely.
  const north = new Plan(-497, 946, -0.12)
  for (const u of [-18, -6, 6, 18]) {
    k.m.cap(north.rect(u - 5, -4.6, u + 5, 4.6), y + 0.05, L.LUSH, hex('#cfe0a0'), 1 / 3)
    for (const v of [-4.9, 4.9])
      k.m.cap(north.rect(u - 5.3, v - 0.3, u + 5.3, v + 0.3), y + 0.06, L.MARBLE, white, 1 / 2)
  }
  // Lunch tables under white umbrellas, close to the landing.
  for (const [x, z] of [
    [-473, 1006],
    [-467, 1005.4],
    [-473.6, 1012],
    [-467.4, 1011.4]
  ])
    parasol(k, x, y, z, hex('#f4f1e8'), hex('#cfcabb'))
  // The landing pavilion on the south edge and the pillared restaurant wings.
  const south = nearest(base, -490, 1022)
  k.chhatri(south[0], y, south[1] - 6, 5, 3.6, white, { hz: 3.4, turn: -0.12, roof: 'bangla' })
  for (const [x, z, hx, hz, a] of [
    [-446, 951, 7, 4, -0.12],
    [-520, 1004, 13, 3.6, -0.12],
    [-560, 1012, 12, 3.4, -0.12]
  ])
    pavilion(k, x, z, hx, hz, a, y, x < -540 ? buff : white)
  // Long sandstone hall behind Gul Mahal.
  const hall = new Plan(-528, 968, -0.12)
  const win: Win = { w: 1.4, h: 2.4, sill: 0.4, gap: 3, kind: 'cusp', fill: 'dark', depth: 0.45 }
  k.mass(
    hall.rect(-16, -5, 16, 5),
    y - 0.05,
    [
      { h: 0.6, band: true },
      { h: 4.4, win, band: true, eave: 1 }
    ],
    { tone: hex('#e6cd96'), crown: 'rail', trim: buff }
  )
  k.stairs(hall.line(-3, -5, 3, -5), 0, 6, 1.4, y, 0, y + 0.6, marble)
  // Kunwar Pada's twin domed pavilions in warm sandstone.
  for (const [x, z] of [
    [-572, 940],
    [-574, 1000]
  ]) {
    k.slab(ring(x, z, 6.6, 8, Math.PI / 8), y, y + 1, L.PAVER, buff, L.ASHLAR)
    k.stairs(new Line(x + 1.6, z, x + 1.6, z + 3.2), 0, 3.2, 6.6, y, 4.4, y + 1, buff)
    k.tower(
      x,
      z,
      4.6,
      y + 1,
      [
        {
          h: 4.4,
          win: { w: 1.9, h: 3.2, sill: 0.3, gap: 3, fill: 'dark', depth: 0.6 },
          band: true,
          eave: 1.3
        },
        { h: 0.9 }
      ],
      { tone: stone, trim: stone, layer: L.ASHLAR, dome: hex('#e0c38a'), turn: Math.PI / 8 }
    )
  }
  // Lawn covers the west garden, crossed by paved walks.
  const west = base.filter(q => q[0] < -556)
  const green: Point[] = west.map(([x, z]): Point => {
    const d = Math.hypot(x + 608, z - 978)
    return [x - ((x + 608) / d) * 5, z - ((z - 978) / d) * 5]
  })
  k.m.cap(green, y + 0.03, L.LUSH, hex('#c6d79a'), 1 / 3)
  for (const w of [
    turned(-608, 978, 46, 1.5, 0),
    turned(-606, 978, 1.5, 40, 0),
    turned(-576, 968, 1.5, 36, 0.05)
  ])
    k.m.cap(w, y + 0.06, L.PAVER, paving)
  // The round lawn, its marble paths, and the fountains.
  const lawn: [number, number, number][] = [
    [-600, 978, 15],
    [-634, 962, 10],
    [-634, 1000, 11],
    [-566, 970, 9]
  ]
  for (const [x, z, r] of lawn) {
    k.m.prism(ring(x, z, r + 0.4, 28), y, y + 0.14, L.MARBLE, marble)
    k.m.cap(ring(x, z, r + 0.4, 28), y + 0.14, L.MARBLE, marble)
    k.m.cap(ring(x, z, r, 28), y + 0.17, L.LUSH, hex('#cfe0a0'))
    k.s.prism(ring(x, z, r + 0.4, 14), y, y + 0.15)
  }
  basin(k, -600, 978, 3, y + 0.16)
  basin(k, -634, 962, 2.2, y + 0.16)
  basin(k, -634, 1000, 2.2, y + 0.16)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2
    k.lamp(-600 + Math.cos(a) * 17.5, 978 + Math.sin(a) * 17.5, 3.2, y)
  }
  // Corner kiosks on the retaining wall.
  for (const [x, z] of [
    [-655, 962],
    [-652, 1022],
    [-594, 926],
    [-546, 924],
    [-442, 1000]
  ]) {
    const q = nearest(base, x, z)
    const d = Math.hypot(q[0] + 555, q[1] - 978)
    k.chhatri(q[0] - ((q[0] + 555) / d) * 3, y, q[1] - ((q[1] - 978) / d) * 3, 1.9, 2.8, white, {
      dome: white
    })
  }
  const inside = (x: number, z: number) => w.shoreAt(x, z) > -1
  for (const [x, z, kind, s] of [
    [-572, 984, TREE.banyan, 1.35],
    [-540, 942, TREE.neem, 1.7],
    [-516, 936, TREE.banyan, 1.2],
    [-630, 1012, TREE.banyan, 1.3],
    [-540, 1016, TREE.neem, 1.5],
    [-615, 950, TREE.neem, 1.3],
    [-645, 980, TREE.neem, 1.3],
    [-650, 1010, TREE.banyan, 1.1],
    [-618, 1018, TREE.neem, 1.3],
    [-590, 1012, TREE.palm, 1.3],
    [-584, 952, TREE.palm, 1.3],
    [-552, 950, TREE.banyan, 1.1],
    [-560, 930, TREE.neem, 1.2],
    [-540, 990, TREE.palm, 1.4],
    [-508, 984, TREE.palm, 1.5],
    [-500, 952, TREE.palm, 1.4],
    [-460, 958, TREE.palm, 1.3],
    [-463, 1002, TREE.neem, 1.2],
    [-506, 1002, TREE.neem, 1.2],
    [-622, 984, TREE.palm, 1.3],
    [-612, 996, TREE.flower, 1.2],
    [-612, 962, TREE.flower, 1.2],
    [-588, 966, TREE.flower, 1.2],
    [-588, 990, TREE.flower, 1.2],
    [-640, 948, TREE.palm, 1.2],
    [-480, 948, TREE.neem, 1.1],
    [-628, 940, TREE.neem, 1.2],
    [-606, 936, TREE.banyan, 1.2],
    [-590, 930, TREE.neem, 1.1],
    [-656, 996, TREE.neem, 1.2],
    [-640, 1024, TREE.neem, 1.2],
    [-600, 1022, TREE.banyan, 1],
    [-576, 1016, TREE.neem, 1.1],
    [-548, 922, TREE.neem, 1.1],
    [-544, 1008, TREE.neem, 1.1],
    [-520, 990, TREE.neem, 1.1],
    [-514, 950, TREE.neem, 1.2],
    [-470, 1010, TREE.palm, 1.3],
    [-452, 972, TREE.palm, 1.3]
  ])
    if (inside(x, z)) k.tree(kind, x, z, s, y)
}

/** Closest outline corner to a point. */
const nearest = (p: readonly Point[], x: number, z: number) =>
  p.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a))

/** The straight chord across the quay's east end. */
function eastFront(p: readonly Point[]): [number, number, number, number] {
  const a = nearest(p, -430, 964)
  const b = nearest(p, -432, 1004)
  return a[1] < b[1] ? [a[0], a[1], b[0], b[1]] : [b[0], b[1], a[0], a[1]]
}

function basin(k: Kit, x: number, z: number, r: number, y: number) {
  k.m.lathe(
    x,
    y - 0.1,
    z,
    [
      [r + 0.2, 0],
      [r + 0.2, 0.55],
      [r - 0.15, 0.55],
      [r - 0.15, 0.3]
    ],
    16,
    L.MARBLE,
    marble
  )
  k.m.cap(ring(x, z, r - 0.15, 16), y + 0.3, L.POOL, hex('#5a9ea0'))
  k.m.lathe(
    x,
    y,
    z,
    [
      [0.4, 0],
      [0.16, 0.4],
      [0.15, 0.9],
      [r * 0.36, 1.2],
      [r * 0.36, 1.27],
      [0.1, 1.25],
      [0.08, 1.8],
      [0.01, 2]
    ],
    12,
    L.MARBLE,
    marble
  )
  k.s.prism(ring(x, z, r + 0.2, 10), y - 0.1, y + 0.45)
}

/** A flat-roofed marble hall that is open on all sides. */
export function pavilion(
  k: Kit,
  x: number,
  z: number,
  hx: number,
  hz: number,
  a: number,
  y: number,
  tone: Rgb,
  h = 3.6
) {
  const p = turned(x, z, hx, hz, a)
  const foot = grow(p, 0.3)
  k.slab(foot, y, y + 0.35, L.MARBLE, marble)
  for (let i = 0; i < 4; i++) {
    const f = new Line(...p[i], ...p[(i + 1) % 4])
    k.arcade(
      f,
      0.2,
      f.len - 0.2,
      y + 0.35,
      y + h,
      Math.max(2, Math.round(f.len / 2.9)),
      0,
      0.36,
      tone,
      { r: 0.17, loop: true }
    )
    k.eave(f, 0, f.len, y + h + 0.1, 1, tone, 1.6, 0, [1, 1])
    k.crown(f, 0, f.len, y + h + 0.3, 'rail', tone)
  }
  k.m.prism(p, y + h, y + h + 0.3, L.WHITE, tone)
  k.m.cap(p, y + h + 0.3, L.MARBLE, tone)
  k.ceiling(p, y + h, tone)
  k.s.prism(p, y + h, y + h + 0.3)
}

/** Three storeys of old sandstone under a great plain dome, with overhanging kiosks at the corners. */
function gulMahal(k: Kit, p: Plan, y: number, stone: Rgb) {
  const half = 8.5
  const win: Win = { w: 1.2, h: 2, sill: 1, gap: 4, kind: 'rect', fill: 'dark', depth: 0.45 }
  const o = { tone: stone, trim: hex('#e8d6ac'), layer: L.ASHLAR, crown: 'none' as const }
  k.slab(p.rect(-11, -11, 11, 11), y, y + 0.8, L.PAVER, hex('#eadcc0'), L.ASHLAR, stone)
  for (const f of [
    p.line(-11, -11, 11, -11),
    p.line(11, -11, 11, 11),
    p.line(11, 11, -11, 11),
    p.line(-11, 11, -11, -11)
  ])
    k.stairs(f, 8.5, 13.5, 1.8, y, 0, y + 0.8, marble)
  const b = y + 0.8
  const top = k.mass(
    p.rect(-half, -half, half, half),
    b,
    [
      {
        h: 5,
        win: { ...win, w: 2, h: 3.4, sill: 0.3, gap: 5.4, kind: 'cusp', fill: 'dark', depth: 0.8 },
        band: true,
        eave: 1.2
      },
      { h: 4.2, win, band: true, eave: 0.9 }
    ],
    o
  )
  k.mass(
    p.rect(-7.2, -7.2, 7.2, 7.2),
    top,
    [{ h: 3.4, win: { ...win, h: 1.4, gap: 3.4 }, band: true, eave: 0.8 }],
    { ...o, crown: 'rail' }
  )
  const t = top + 3.4
  const dome = hex('#cfc4ae')
  k.m.lathe(
    p.x,
    t,
    p.z,
    [
      [6.5, 0],
      [6.5, 1.3],
      [6.8, 1.5],
      [6.6, 1.8]
    ],
    28,
    L.ASHLAR,
    stone
  )
  // Plain masonry dome, without the flutes of later buildings.
  k.m.lathe(
    p.x,
    t + 1.8,
    p.z,
    [
      [6.4, 0],
      [6.5, 1.2],
      [6.1, 2.8],
      [5, 4.3],
      [3.4, 5.4],
      [1.6, 6],
      [0.4, 6.1]
    ],
    k.fine ? 28 : 12,
    L.WHITE,
    dome
  )
  k.finial(p.x, t + 7.9, p.z, 0.75, stone)
  k.s.prism(ring(p.x, p.z, 6, 10), t, t + 5.5)
  for (const [u, v] of [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half]
  ]) {
    const [x, z] = p.at(u * 0.94, v * 0.94)
    // Kiosks hang over each corner on a stepped corbel.
    k.m.lathe(
      x,
      top - 1.6,
      z,
      [
        [0.4, 0],
        [1.1, 0.5],
        [1.6, 1],
        [2, 1.6]
      ],
      8,
      L.ASHLAR,
      stone
    )
    k.chhatri(x, top, z, 1.75, 2.5, hex('#ece0c4'), {
      turn: p.a,
      dome: hex('#efe5cd'),
      plinth: 0.3
    })
    k.m.cap(ring(x, z, 1.9, 8), top + 0.02, L.MARBLE, stone)
  }
  for (const f of [
    p.line(-half, -half, half, -half),
    p.line(half, -half, half, half),
    p.line(half, half, -half, half),
    p.line(-half, half, -half, -half)
  ])
    k.jharokha(f, half, b + 5.4, 3.4, 2.4, 1.3, hex('#eadbb8'), { roof: 'bangla' })
}

/** The pavilion on its own rock north of Gangaur Ghat: a long sandstone arcade round a walled room, with a kiosk at each corner. */
export function mohanMandir(k: Kit, w: World) {
  const level = w.waterLevel(-225, -320)
  const base = quay(w, ring(-225, -300, 11.5, 12), -225, -300, 24, 8)
  const y = Math.max(k.high(base), level + 1.2) + 0.1
  const tone = hex('#e6cf96')
  island(k, base, level, y, tone, 'none')
  pavilion(k, -225, -300, 6, 9.5, 0, y, tone, 4)
  k.mass(
    rect(-228.2, -306, -221.8, -294),
    y + 0.3,
    [
      {
        h: 3.7,
        win: { w: 1.1, h: 2, sill: 0.6, gap: 3.6, kind: 'cusp', fill: 'shutter' }
      }
    ],
    { tone: hex('#efe2bc'), crown: 'none', trim: cream }
  )
  for (const [x, z] of [
    [-230, -308.5],
    [-220, -308.5],
    [-220, -291.5],
    [-230, -291.5]
  ])
    k.chhatri(x, y + 4.3, z, 1, 1.7, tone, { dome: tone })
  k.flag(-225, y + 4.3, -300, 7, hex('#e08a2c'))
}

/** A ruined royal retreat on a walled rock, half taken over by scrub. */
export function arsiVilas(k: Kit, w: World) {
  const level = w.waterLevel(-837, 230)
  const base = quay(w, w.h.landmarks['Arsi Vikas'], -837, 192, 28, 14)
  const y = Math.max(k.high(base), level + 1.7) + 0.1
  const tone = hex('#cbb98f')
  island(k, base, level, y, tone, 'none')
  const o = { tone, trim: hex('#d8c9a3'), layer: L.PLASTER_WORN, crown: 'plain' as const }
  k.mass(
    rect(-852, 184, -841, 200),
    y - 0.1,
    [
      {
        h: 4.2,
        win: { w: 1.3, h: 2.2, sill: 0.6, gap: 3.4, kind: 'round', fill: 'dark' },
        band: true
      }
    ],
    o
  )
  k.mass(
    rect(-833, 183, -821, 187),
    y - 0.1,
    [
      {
        h: 3.2,
        win: { w: 1.3, h: 2, sill: 0.5, gap: 3.4, kind: 'round', fill: 'dark' },
        band: true
      }
    ],
    o
  )
  k.chhatri(-822, y, 197, 2, 2.6, tone)
  k.tree(TREE.neem, -833, 194, 1.1, y)
  k.tree(TREE.bush, -827, 191, 1.4, y)
  k.tree(TREE.dry, -838, 187, 1, y)
}
