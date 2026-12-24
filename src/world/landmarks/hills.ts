import type { Point } from '../data'
import { L } from '../layers'
import { hex, type MeshData, type Rgb } from '../mesh'
import { TREE } from '../tile'
import { grow, Kit, Line, rect, ring, type Storey, TONE, turned, type Win } from './kit'
import { arch, parasol } from './palace'
import { shrine } from './town'
import { sign } from './transport'

const { white, cream, pale, marble } = TONE

/** Sajjangarh: whitewashed blocks that step up the summit to a tall tower with stacked stone galleries. */
export function monsoonPalace(k: Kit) {
  const wall = hex('#efebe0')
  const grey = hex('#a8a59b')
  const terrace = rect(-4447, -1884, -4424, -1836)
  // The real terrace stands a full storey above the forecourt where the road ends.
  const T = k.high(terrace) + 5
  const foot = 884
  const slits: Win = {
    w: 0.7,
    h: 0.95,
    sill: 1.6,
    gap: 4.6,
    kind: 'rect',
    fill: 'dark',
    depth: 0.4
  }
  const tall: Win = {
    w: 1.1,
    h: 2,
    sill: 0.9,
    gap: 4.4,
    kind: 'cusp',
    fill: 'dark',
    depth: 0.45,
    hood: true
  }
  const o = {
    tone: wall,
    trim: hex('#dcd6c6'),
    layer: L.WHITE,
    crown: 'plain' as const,
    roofTone: hex('#c3beb0')
  }
  k.slab(terrace, foot, T, L.PAVER, hex('#d9d3c6'), L.WHITE, wall)
  // Blocks from the lowest wings to the highest hall.
  const lift = (p: Point[], floors: Storey[], extra = {}) => {
    const y0 = Math.min(k.low(grow(p, 1)), T) - 1.5
    return k.mass(p, y0, [{ h: T - y0 }, ...floors], { ...o, ...extra })
  }
  lift(rect(-4476, -1889, -4431, -1880), [
    { h: 4.4, win: tall, band: true },
    { h: 3.2, win: slits, band: true, eave: 0.6 }
  ])
  lift(rect(-4480, -1880, -4447, -1844), [
    { h: 5, win: tall, band: true },
    { h: 5.6, win: slits, band: true, eave: 0.6 }
  ])
  lift(rect(-4470, -1844, -4440, -1836), [{ h: 4.6, win: tall, band: true }], { crown: 'rail' })
  lift(rect(-4472, -1876, -4452, -1862), [{ h: 10 }, { h: 6, win: slits, band: true, eave: 0.6 }])
  lift(rect(-4470, -1862, -4456, -1849), [{ h: 10 }, { h: 9.5, win: slits, band: true }])
  // The tall tower with its porch, open galleries, and dome.
  const tw = rect(-4457, -1861.5, -4445.5, -1848.5)
  const t0 = T - 2
  const top = k.mass(
    tw,
    t0,
    [
      { h: 7.2 },
      { h: 7.8 },
      { h: 5.4, win: slits },
      {
        h: 4.2,
        win: { ...tall, w: 1, h: 1.7, gap: 2, kind: 'rect', hood: false },
        band: true,
        eave: 1.3
      }
    ],
    { ...o, crown: 'rail', trim: grey }
  )
  const east = new Line(-4445.5, -1861.5, -4445.5, -1848.5)
  const mid = east.len / 2
  k.arcade(east, mid - 4.2, mid + 4.2, T + 1.1, T + 5.8, 3, 2.6, 0.5, hex('#c9c3b4'), { r: 0.26 })
  k.panel(east, mid - 4.2, mid + 4.2, T + 1.1, T + 5.8, 0.03, L.PAINT, hex('#6a5f52'))
  k.bar(east, mid - 4.6, mid + 4.6, T - 1, T + 1.1, 0, 2.9, L.MARBLE, grey)
  k.block(east, mid - 4.6, mid + 4.6, T - 1, T + 1.1, 0, 2.9)
  k.stairs(east, mid - 3.4, mid + 3.4, 5, T, 2.9, T + 1.1, grey, L.MARBLE)
  k.bar(east, mid - 4.4, mid + 4.4, T + 5.8, T + 6.2, 0, 2.7, L.WHITE, grey)
  k.block(east, mid - 4.4, mid + 4.4, T + 5.8, T + 6.2, 0, 2.7)
  k.eave(east, mid - 4.4, mid + 4.4, T + 6.5, 4, grey, 1.4, 0, [1, 1])
  for (const f of [east, new Line(-4457, -1861.5, -4445.5, -1861.5)]) {
    const c = f.len / 2
    for (const [y, w, d] of [
      [T + 8.6, 8.4, 1.7],
      [T + 12.6, 8, 1.4]
    ])
      k.jharokha(f, c, y, w, 3, d, grey, { bays: 5, roof: 'flat' })
    k.jharokha(f, c, T + 16.8, 6, 2.6, 1.1, grey, { bays: 4, roof: 'flat' })
  }
  k.chhatri(-4451.2, top - 0.2, -1855, 4, 2.4, hex('#d8d2c2'), {
    hz: 4.2,
    plinth: 0.4,
    dome: hex('#e6dcc0'),
    roof: 'bangla',
    solid: false
  })
  for (const [x, z] of [
    [-4456, -1860.5],
    [-4446.5, -1860.5],
    [-4456, -1849.5],
    [-4446.5, -1849.5]
  ])
    k.dome(x, top + 0.9, z, 0.8, pale, 12)
  // The second turret, open on all sides.
  const ty = T + 10.6
  k.mass(rect(-4457, -1880, -4449, -1872), ty - 0.5, [{ h: 5, win: tall, band: true, eave: 0.8 }], {
    ...o,
    crown: 'rail'
  })
  k.chhatri(-4453, ty + 4.5, -1876, 2.9, 3.4, grey, {
    sides: 8,
    dome: hex('#ece0bd'),
    solid: false
  })
  // Round bastions at the corners.
  for (const [x, z, r, h, rail] of [
    [-4429.4, -1887, 4.6, 0, 1],
    [-4478, -1863, 13, 5, 0],
    [-4472, -1888, 3.8, 6, 0],
    [-4429, -1837.5, 3.8, 3.4, 0],
    [-4468, -1838, 3.6, 4, 0]
  ]) {
    const n = r > 8 ? 28 : 16
    k.m.lathe(
      x,
      foot,
      z,
      [
        [r * 1.1, 0],
        [r, T + h - foot]
      ],
      n,
      L.WHITE,
      wall
    )
    k.m.lathe(
      x,
      T + h - 0.4,
      z,
      [
        [r, 0],
        [r + 0.35, 0.1],
        [r + 0.35, 0.35],
        [r, 0.42]
      ],
      n,
      L.WHITE,
      grey
    )
    const p = ring(x, z, r, n / 2)
    k.m.cap(ring(x, z, r, n), T + h + 0.03, L.PAVER, hex('#cfc9bb'))
    k.s.prism(p, foot, T + h)
    for (let i = 0; i < p.length; i++) {
      const f = new Line(...p[i], ...p[(i + 1) % p.length])
      const [mx, mz] = f.flat(f.len / 2, 1)
      if (mx > -4447 && mx < -4424 && mz > -1884 && mz < -1836 && !h) continue
      k.crown(f, 0, f.len, T + h, rail ? 'rail' : 'plain', wall)
    }
  }
  // Gate at the head of the ramp.
  const g = new Line(-4424, -1851.5, -4424, -1841.5)
  arch(k, g, T, 8, [[5, 5, 5.4]], 8.4, wall, false, L.WHITE)
  k.mass(rect(-4431, -1850, -4425, -1843), T + 8.4, [{ h: 1.8, band: true, eave: 0.9 }], {
    ...o,
    crown: 'rail'
  })
  k.eave(g, 1.6, 8.4, T + 6.8, 1.4, grey, 1.2, 0, [0.5, 0.5])
  for (const s of [0.9, 9.1]) k.chhatri(...at(g, s, -1.2, T + 8.4), 0.9, 1.8, wall)
  // East terrace railing on both sides of the gate and the bastion.
  const edge = new Line(-4424, -1884, -4424, -1836)
  k.crown(edge, 3, 32.5, T, 'rail', cream)
  k.crown(edge, 42.5, 46, T, 'rail', cream)
  k.crown(new Line(-4424, -1836, -4440, -1836), 2, 14, T, 'rail', cream)
  // The approach ramp climbs along the outer wall.
  const start = k.g(-4421, -1896)
  const z0 = -1896
  const z1 = -1852
  ramp(k, -4424, -4418.2, z0, start, z1, T, wall)
  k.slab(rect(-4424, z1, -4418.2, -1841), foot, T, L.PAVER, hex('#cfc8ba'), L.WHITE, wall)
  const lip = new Line(-4418.2, z1, -4418.2, -1841)
  k.crown(lip, 0, lip.len, T, 'plain', wall)
  k.crown(new Line(-4418.2, -1841, -4424, -1841), 0, 5.8, T, 'plain', wall)
  for (const [x, z, s] of [
    [-4437, -1876, 0.7],
    [-4436, -1866, 0.6]
  ]) {
    k.slab(ring(x, z, 1.4, 8), T, T + 0.5, L.MARBLE, pale)
    k.tree(TREE.flower, x, z, s + 0.4, T + 0.4)
  }
  k.flood(new Line(-4447, -1884, -4447, -1838), 11, 2)
  k.flood(new Line(-4476, -1890, -4431, -1890), 11, 2)
  for (const z of [-1880, -1870, -1860]) k.lamp(-4428, z, 3.2, T)
  // The ramp's inner side, where it starts ahead of the terrace.
  const rise = (z: number) => start + ((T - start) * (z - z0)) / (z1 - z0)
  k.face(
    [-4424, start - 2, -1884],
    [-4424, start - 2, z0],
    [-4424, start, z0],
    [-4424, rise(-1884), -1884],
    [-1, 0, 0],
    L.WHITE,
    wall,
    1 / 4
  )
  k.s.quad(
    [-4424, start - 2, -1884],
    [-4424, start - 2, z0],
    [-4424, start, z0],
    [-4424, rise(-1884), -1884]
  )
  sajjanGrounds(k)
  sajjanGate(k)
}

/** The cafe terrace at the road's end and the walled lawn that looks back at the palace. */
function sajjanGrounds(k: Kit) {
  const rubble = hex('#b3a488')
  const coping = hex('#e9e4d6')
  // Cafe terrace beside the foot of the ramp.
  const cafe = rect(-4416.6, -1894, -4403, -1880)
  const cy = k.g(-4417, -1895) + 0.1
  k.slab(cafe, k.low(cafe) - 1.5, cy, L.PAVER, hex('#d8d0bf'), L.RUBBLE, rubble)
  const [n, e, s] = [0, 1, 2].map(i => new Line(...cafe[i], ...cafe[(i + 1) % 4]))
  k.crown(e, 0, e.len, cy, 'plain', coping)
  k.crown(s, 0, s.len, cy, 'plain', coping)
  k.crown(n, 5, n.len, cy, 'plain', coping)
  for (const [x, z] of [
    [-4413, -1890.5],
    [-4407.5, -1890.5],
    [-4413, -1884.5],
    [-4407.5, -1884.5]
  ])
    parasol(k, x, cy, z, hex('#f4f1e8'), hex('#cfcabb'))
  const board = new Line(-4404.2, -1880.6, -4410.2, -1880.6)
  k.bar(board, 0, 6, cy + 1.1, cy + 2.9, 0, 0.14, L.PAINT, hex('#6d2440'))
  sign(k, board, 3, cy + 2.15, 0.42, 0.16, 'BADAL MAHAL', hex('#f3ead6'))
  sign(k, board, 3, cy + 1.45, 0.26, 0.16, 'CAFE', hex('#e2c896'))
  for (const s0 of [0.3, 5.7])
    k.bar(board, s0 - 0.07, s0 + 0.07, cy, cy + 1.1, 0.02, 0.12, L.PAINT, TONE.iron)
  for (const [x, z] of [
    [-4415.6, -1881.2],
    [-4403.8, -1893.2]
  ]) {
    k.m.lathe(
      x,
      cy,
      z,
      [
        [0.28, 0],
        [0.4, 0.5],
        [0.34, 0.56]
      ],
      8,
      L.PAINT,
      hex('#b5673f')
    )
    k.tree(TREE.flower, x, z, 0.45, cy + 0.5)
  }
  // The lawn stands on a rubble wall above the falling slope.
  const [lx, lz] = [-4364, -1884]
  const lawn = ring(lx, lz, 18, 20, 0, 0.6)
  const ly = Math.max(...lawn.map(p => k.g(...p))) + 0.3
  k.slab(lawn, k.low(lawn) - 1.5, ly, L.GRASS, hex('#f2e6a8'), L.RUBBLE, rubble, 1 / 4)
  for (let i = 0; i < lawn.length; i++) {
    const f = new Line(...lawn[i], ...lawn[(i + 1) % lawn.length])
    k.band(f, 0, f.len, ly - 0.35, ly + 0.12, 0.12, coping)
    const [mx, mz] = f.flat(f.len / 2, -1)
    // People walk in where the hillside meets the lawn.
    if (k.g(...f.flat(f.len / 2, 0.8)) > ly - 0.75) continue
    // Golden duranta, clipped low.
    k.m.box(mx, ly, mz, f.len / 2 + 0.2, 1, 0.55, f.dx, f.dz, L.LUSH, hex('#f4f59a'), 1 / 1.5)
    k.s.box(mx, ly, mz, f.len / 2 + 0.2, 1, 0.55, f.dx, f.dz)
  }
  k.tree(TREE.neem, lx + 13, lz + 1, 1.1, ly)
  k.tree(TREE.flower, lx - 11, lz + 5, 1.5, ly)
  k.tree(TREE.flower, lx + 2, lz - 9, 1.1, ly)
  for (const [u, v] of [
    [12, -5],
    [0, 9]
  ])
    k.lamp(lx + u, lz + v, 3.2, ly)
}

/** The entrance gate on the hill road: fluted pillars with urns, flanked by two domed kiosks. */
function sajjanGate(k: Kit) {
  const yellow = hex('#ecdf9c')
  const trim = hex('#f6f0cf')
  const [x, z] = [-4292, -1971.05]
  const y = k.g(x, z)
  for (const side of [-1, 1]) {
    const pz = z + side * 5.6
    const py = Math.min(y, k.g(x, pz)) - 0.4
    k.m.box(x, py, pz, 0.62, 0.7 + y - py, 0.62, 1, 0, L.WHITE, trim)
    k.m.box(x, y + 0.3, pz, 0.5, 3, 0.5, 1, 0, L.WHITE, yellow)
    // Fluting on the faces that drivers see.
    for (const u of [-1, 1])
      for (const v of [-0.3, 0, 0.3])
        k.m.box(x + u * 0.5, y + 0.5, pz + v, 0.03, 2.6, 0.07, 1, 0, L.WHITE, trim, 1 / 3, false)
    k.m.box(x, y + 3.3, pz, 0.64, 0.26, 0.64, 1, 0, L.WHITE, trim)
    k.m.lathe(
      x,
      y + 3.56,
      pz,
      [
        [0.3, 0],
        [0.2, 0.12],
        [0.38, 0.36],
        [0.38, 0.74],
        [0.26, 0.86],
        [0.34, 0.98],
        [0.1, 1.16],
        [0.001, 1.3]
      ],
      8,
      L.WHITE,
      trim
    )
    k.s.box(x, py, pz, 0.62, 4 + y - py, 0.62, 1, 0)
    const kz = z + side * 9.2
    const ky = k.g(x, kz)
    k.chhatri(x, Math.max(ky, y - 0.6), kz, 1.15, 2.5, yellow, { dome: hex('#e6d27a'), tip: trim })
    if (ky < y - 0.6)
      k.slab(rect(x - 1.4, kz - 1.4, x + 1.4, kz + 1.4), ky - 1, y - 0.6, L.WHITE, trim)
    // A low painted wall runs downhill from the gate on the valley side.
    const end = k.g(x + 4, z + side * 6.6) < k.g(x + 4, z - side * 6.6) ? side : 0
    if (!end) continue
    const wz = z + side * 6.2
    const top = (wx: number) => k.g(wx, wz) + 0.9
    for (let i = 0; i < 3; i++) {
      const [a, b] = [x + 1.6 + i * 4, x + 5.6 + i * 4]
      for (const [o, nz] of [
        [-0.16, -1],
        [0.16, 1]
      ])
        k.face(
          [a, top(a) - 2, wz + o],
          [b, top(b) - 2, wz + o],
          [b, top(b), wz + o],
          [a, top(a), wz + o],
          [0, 0, nz],
          L.WHITE,
          hex('#efe6c4')
        )
      k.face(
        [a, top(a), wz - 0.16],
        [b, top(b), wz - 0.16],
        [b, top(b), wz + 0.16],
        [a, top(a), wz + 0.16],
        [0, 1, 0],
        L.WHITE,
        trim
      )
      k.s.quad([a, top(a) - 2, wz], [b, top(b) - 2, wz], [b, top(b), wz], [a, top(a), wz])
    }
  }
}

const at = (f: Line, s: number, o: number, y: number): [number, number, number] => {
  const [x, z] = f.flat(s, o)
  return [x, y, z]
}

/** A drivable slope along z between two heights, with a parapet on its east side. */
function ramp(
  k: Kit,
  x0: number,
  x1: number,
  z0: number,
  y0: number,
  z1: number,
  y1: number,
  tone: Rgb
) {
  const n = 6
  for (let i = 0; i < n; i++) {
    const za = z0 + ((z1 - z0) * i) / n
    const zb = z0 + ((z1 - z0) * (i + 1)) / n
    const ya = y0 + ((y1 - y0) * i) / n
    const yb = y0 + ((y1 - y0) * (i + 1)) / n
    k.face(
      [x0, ya, za],
      [x1, ya, za],
      [x1, yb, zb],
      [x0, yb, zb],
      [0, 1, 0],
      L.PAVER,
      hex('#c9c2b4'),
      1 / 4
    )
    for (const [x, h, s] of [
      [x1, 1, 1],
      [x1 - 0.35, 1, -1]
    ])
      k.face(
        [x, ya - (s > 0 ? 14 : 0), za],
        [x, yb - (s > 0 ? 14 : 0), zb],
        [x, yb + h, zb],
        [x, ya + h, za],
        [s, 0, 0],
        L.WHITE,
        tone,
        1 / 4
      )
    k.face(
      [x1 - 0.35, ya + 1, za],
      [x1, ya + 1, za],
      [x1, yb + 1, zb],
      [x1 - 0.35, yb + 1, zb],
      [0, 1, 0],
      L.WHITE,
      tone
    )
  }
  k.s.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1])
  for (const x of [x1, x1 - 0.35])
    k.s.quad([x, y0 - 6, z0], [x, y0 + 1, z0], [x, y1 + 1, z1], [x, y0 - 6, z1])
}

/** The white hilltop temple of Karni Mata with its viewing terrace. */
export function karniMata(k: Kit) {
  temple(k, 582, 1148, -0.3, 13, 10, 11, hex('#f4efe2'), hex('#cf6a4c'))
  // Sunset point: a railed terrace at the north end of the ridge, facing Lake Pichola.
  lookout(k, 573, 1100, 7.5, 3.6)
}

/**
 * A round railed terrace on a hillside with benches that face the angle view, two lamps, and a saffron flag.
 * You walk on where the terrace meets the slope.
 */
export function lookout(k: Kit, x: number, z: number, r: number, view: number) {
  const p = ring(x, z, r, 14)
  const y = Math.max(...p.map(q => k.g(...q))) + 0.12
  k.slab(p, k.low(p) - 1.5, y, L.PAVER, hex('#ded6c4'), L.RUBBLE, hex('#c9bca2'))
  for (let i = 0; i < p.length; i++) {
    const f = new Line(...p[i], ...p[(i + 1) % p.length])
    if (k.g(...f.flat(f.len / 2, 1)) > y - 0.4) continue
    k.crown(f, 0, f.len, y, 'rail', white)
  }
  for (const a of [view - 1, view, view + 1]) {
    const [bx, bz] = [x + Math.cos(a) * r * 0.7, z + Math.sin(a) * r * 0.7]
    k.m.box(
      bx,
      y + 0.4,
      bz,
      0.9,
      0.07,
      0.24,
      -Math.sin(a),
      Math.cos(a),
      L.WOOD,
      hex('#8a6a45'),
      1,
      true,
      true
    )
    for (const e of [-0.7, 0.7])
      k.m.box(
        bx - Math.sin(a) * e,
        y,
        bz + Math.cos(a) * e,
        0.05,
        0.4,
        0.2,
        -Math.sin(a),
        Math.cos(a),
        L.PAINT,
        TONE.iron,
        1,
        false
      )
    k.s.box(bx, y, bz, 0.9, 0.45, 0.24, -Math.sin(a), Math.cos(a))
  }
  for (const e of [-0.6, 0.6]) {
    const a = view + Math.PI + e
    k.lamp(x + Math.cos(a) * r * 0.86, z + Math.sin(a) * r * 0.86, 3.4, y)
  }
  k.flag(
    x + Math.cos(view + 1.1) * r * 0.84,
    y,
    z + Math.sin(view + 1.1) * r * 0.84,
    6,
    hex('#e8862a')
  )
}

/** Neemach Mata's temple on the hill north of Fateh Sagar. */
export function neemachMata(k: Kit) {
  temple(k, -766, -4063, 0.35, 15, 11, 13.5, hex('#f1ead8'), hex('#e08a2a'))
}

/** A walled terrace with a domed hall, a spired shrine, and steps on its lower side. */
export function temple(
  k: Kit,
  x: number,
  z: number,
  a: number,
  hx: number,
  hz: number,
  h: number,
  tone: Rgb,
  accent: Rgb
) {
  const p = turned(x, z, hx, hz, a)
  const y = k.high(p) + 0.15
  const foot = k.low(p) - 2
  // Hill temples whitewash their retaining walls.
  k.slab(p, foot, y, L.MARBLE, marble, L.WHITE, hex('#ebe5d6'))
  const c = Math.cos(a)
  const s = Math.sin(a)
  const on = (u: number, v: number): Point => [x + u * c - v * s, z + u * s + v * c]
  const gap = 2.4
  let best = 0
  let low = 1e9
  const lines = p.map((q, i) => new Line(...q, ...p[(i + 1) % 4]))
  for (const [i, f] of lines.entries()) {
    const g = k.g(...f.flat(f.len / 2, 4))
    // Steps leave from the side with the gentlest drop.
    if (Math.abs(y - g) < low) {
      low = Math.abs(y - g)
      best = i
    }
  }
  for (const [i, f] of lines.entries()) {
    k.band(f, 0, f.len, y - 0.3, y, 0.16, tone)
    if (i === best) {
      k.crown(f, 0, f.len / 2 - gap, y, 'rail', tone)
      k.crown(f, f.len / 2 + gap, f.len, y, 'rail', tone)
      const drop = Math.max(0.4, y - k.g(...f.flat(f.len / 2, low * 1.9)))
      k.stairs(f, f.len / 2 - gap, f.len / 2 + gap, drop * 1.9, y - drop, 0, y, marble, L.MARBLE, 2)
      for (const e of [-1, 1]) {
        const [bx, bz] = f.flat(f.len / 2 + e * (gap + 0.9), -1)
        k.chhatri(bx, y, bz, 0.9, 2.4, tone, { dome: accent, tip: TONE.brass })
      }
    } else k.crown(f, 0, f.len, y, 'rail', tone)
  }
  const heading = Math.atan2(lines[best].dz, -lines[best].dx)
  const [sx, sz] = on(-hx * 0.3, 0)
  shrine(k, sx, sz, y, 2.9, h, tone, heading)
  // Pillared hall in front of the shrine.
  const [mx, mz] = [sx + Math.sin(heading) * 6.4, sz + Math.cos(heading) * 6.4]
  k.chhatri(mx, y, mz, 3, 3.3, tone, { turn: a, dome: tone, tip: TONE.brass })
  const [bx, bz] = on(hx * 0.62, -hz * 0.55)
  k.mass(
    turned(bx, bz, hx * 0.26, hz * 0.3, a),
    y - 0.05,
    [
      { h: 3.6, win: { w: 1.1, h: 2.1, sill: 0.5, gap: 2.6, fill: 'green' }, band: true, eave: 0.7 }
    ],
    { tone, trim: tone, crown: 'rail' }
  )
  k.flag(...at(lines[(best + 2) % 4], 2, -1.5, y), 7, accent)
  k.flag(...at(lines[(best + 2) % 4], lines[(best + 2) % 4].len - 2, -1.5, y), 7, accent)
}

const LOWER: Point = [318, 990]
const UPPER: Point = [556, 1120]
/** Rope height above a station's ground. Cabin floors stop level with the platform. */
const DOCK = 5.05

export interface Cabin {
  x: number
  y: number
  z: number
  /** Heading of the cabin's front, in the game's convention. */
  h: number
}

/**
 * The Karni Mata ropeway. Returns a function that fills out with six cabin positions for a time in seconds.
 * Three cabins climb while three descend. They pause for 14 s at each station.
 */
export function ropeway(g: (x: number, z: number) => number) {
  const [ax, az] = LOWER
  const [bx, bz] = UPPER
  const len = Math.hypot(bx - ax, bz - az)
  const dx = (bx - ax) / len
  const dz = (bz - az) / len
  const ya = g(ax, az) + DOCK
  const yb = g(bx, bz) + DOCK
  const h = Math.atan2(dx, dz)
  const RIDE = 95
  const REST = 14
  // The rope rests on pylons that keep it clear of the hill. Heights come from the upper hull of the ground.
  const N = 60
  const need = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N
    if (i === 0) return ya
    if (i === N) return yb
    const [x, z] = [ax + dx * len * t, az + dz * len * t]
    const side = [-3.6, 0, 3.6].map(o => g(x - dz * o, z + dx * o))
    return Math.max(...side) + Math.min(8.6, 5.6 + Math.min(t, 1 - t) * 40)
  })
  const hull: number[] = []
  for (let i = 0; i <= N; i++) {
    while (hull.length > 1) {
      const a = hull[hull.length - 2]
      const b = hull[hull.length - 1]
      if ((need[b] - need[a]) * (i - a) > (need[i] - need[a]) * (b - a)) break
      hull.pop()
    }
    hull.push(i)
  }
  // One pylon per 27 m of rope is enough, so drop hull points that crowd the last one kept.
  const spaced = [0]
  for (const i of hull) if (i - spaced[spaced.length - 1] >= 6 && N - i >= 6) spaced.push(i)
  spaced.push(N)
  const rope = (t: number) => {
    const s = Math.min(N - 1e-6, Math.max(0, t * N))
    let k = 0
    while (k < spaced.length - 2 && spaced[k + 1] <= s) k++
    const a = spaced[k]
    const b = spaced[k + 1]
    const u = (s - a) / (b - a)
    return need[a] + (need[b] - need[a]) * u - Math.sin(u * Math.PI) * ((b - a) / N) * 1.6
  }
  const pylons = spaced.slice(1, -1).map(i => i / N)
  const cable = (t: number, side: number, out: Cabin) => {
    out.x = ax + dx * len * t - dz * 2.6 * side
    out.z = az + dz * len * t + dx * 2.6 * side
    out.y = rope(t)
    out.h = h
    return out
  }
  const at = (time: number, out: Cabin[]) => {
    const loop = 2 * (RIDE + REST)
    const p = ((time % loop) + loop) % loop
    const leg = p < RIDE + REST ? p : p - RIDE - REST
    const q = Math.min(1, leg / RIDE)
    const ease = q * q * (3 - 2 * q)
    const up = p < RIDE + REST ? ease : 1 - ease
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? 1 : -1
      const base = side > 0 ? up : 1 - up
      const t = 0.03 + base * 0.88 + (i % 3) * 0.03
      out[i] ??= { x: 0, y: 0, z: 0, h: 0 }
      cable(t, side, out[i])
      // Cabins hang 3.4 m below the rope.
      out[i].y -= 3.4
    }
    return out
  }
  return { at, cable, pylons, len, dx, dz, h, loop: 2 * (RIDE + REST), half: RIDE + REST }
}

/** One ropeway cabin at the origin, facing +z, with its hanger rising to the rope 3.4 m above its floor centre. */
export function cabinMesh(tone: Rgb = hex('#7cc242')): MeshData {
  const k = new Kit(0, 0, () => 0)
  const shell: [number, number][] = [
    [0.5, 0],
    [0.95, 0.18],
    [1.05, 0.7],
    [1.02, 0.95],
    [0.98, 1.65],
    [0.85, 1.95],
    [0.4, 2.1],
    [0.001, 2.12]
  ]
  k.m.lathe(0, 0, 0, shell.slice(0, 4), 12, L.PAINT, tone, 0, Math.PI / 12)
  k.m.lathe(0, 0, 0, shell.slice(3, 5), 12, L.PAINT, hex('#39464d'), 0, Math.PI / 12)
  k.m.lathe(0, 0, 0, shell.slice(4), 12, L.PAINT, tone, 0, Math.PI / 12)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    k.m.bar(
      [Math.cos(a) * 1.03, 0.95, Math.sin(a) * 1.03],
      [Math.cos(a) * 0.99, 1.68, Math.sin(a) * 0.99],
      0.04,
      tone
    )
  }
  k.m.bar([0, 2.1, 0], [0.32, 2.7, 0], 0.05, TONE.iron)
  k.m.bar([0.32, 2.7, 0], [0.32, 3.2, 0], 0.05, TONE.iron)
  k.m.bar([0.32, 3.2, 0], [0, 3.4, 0], 0.05, TONE.iron)
  k.m.box(0, 3.3, 0, 0.12, 0.2, 0.35, 1, 0, L.PAINT, TONE.iron)
  return k.m.build()
}

/** Ropeway stations, pylons, and cables. The moving cabins are drawn by the game. */
export function ropewayLine(k: Kit) {
  const { cable, pylons, dx, dz, h } = ropeway(k.g)
  const steel = hex('#c9ced1')
  const angle = Math.atan2(dz, dx)
  for (const [p, end] of [
    [LOWER, -1],
    [UPPER, 1]
  ] as const) {
    const [x, z] = p
    const deck = turned(x, z, 7, 6.5, angle)
    const y = k.g(x, z) + 1.4
    const foot = k.low(deck) - 2
    k.slab(deck, foot, y, L.PAVER, hex('#d6d2c8'), L.CONCRETE, hex('#d8d2c4'))
    for (const [u, v] of [
      [-6, -5.6],
      [6, -5.6],
      [-6, 5.6],
      [6, 5.6]
    ]) {
      const px = x + u * dx - v * dz
      const pz = z + u * dz + v * dx
      k.m.box(px, y, pz, 0.25, 6.4, 0.25, dx, dz, L.PAINT, hex('#8fb7a0'))
      k.s.box(px, y, pz, 0.25, 6.4, 0.25, dx, dz)
    }
    // A shallow vaulted roof over the platform.
    const roof = turned(x, z, 8.2, 7.6, angle)
    k.m.prism(roof, y + 6.4, y + 6.8, L.PAINT, hex('#e8efe8'))
    k.ceiling(roof, y + 6.4, hex('#dfe5df'))
    k.loft(
      roof,
      x,
      z,
      y + 6.8,
      [
        [1, 0],
        [0.72, 0.9],
        [0.3, 1.3]
      ],
      L.TIN,
      hex('#a9cbb6')
    )
    k.s.prism(roof, y + 6.4, y + 7.6)
    // Ticket room behind the platform, bullwheel frame above it.
    const room = turned(x + dx * end * 4.6, z + dz * end * 4.6, 2, 3, angle)
    k.mass(
      room,
      y,
      [
        {
          h: 3.2,
          win: { w: 1.3, h: 1.4, sill: 1, gap: 2.4, kind: 'rect', fill: 'glass' },
          band: true
        }
      ],
      { tone: white, crown: 'none' }
    )
    k.m.box(x + dx * end * 4.6, y + 3.6, z + dz * end * 4.6, 0.3, 1.2, 3, dx, dz, L.PAINT, steel)
    const f = new Line(...deck[0], ...deck[1])
    const side = new Line(...deck[2], ...deck[3])
    k.crown(f, 0, f.len, y, 'rail', pale)
    const drop = Math.max(0.3, y - k.g(...side.flat(7, 3)))
    k.crown(side, 0, 4.6, y, 'rail', pale)
    k.crown(side, 9.4, side.len, y, 'rail', pale)
    k.stairs(side, 4.6, 9.4, drop * 1.9, y - drop, 0, y, TONE.grey, L.CONCRETE, 2)
  }
  const a = { x: 0, y: 0, z: 0, h: 0 }
  const b = { x: 0, y: 0, z: 0, h: 0 }
  for (const s of [-1, 1])
    for (let i = 0; i < 30; i++) {
      cable(i / 30, s, a)
      cable((i + 1) / 30, s, b)
      k.m.bar([a.x, a.y, a.z], [b.x, b.y, b.z], 0.045, TONE.iron)
    }
  for (const t of pylons) {
    cable(t, 1, a)
    cable(t, -1, b)
    const x = (a.x + b.x) / 2
    const z = (a.z + b.z) / 2
    const y = k.g(x, z)
    k.m.lathe(
      x,
      y - 1.5,
      z,
      [
        [0.75, 0],
        [0.75, 1.9],
        [0.5, 2],
        [0.32, a.y - y + 1.7]
      ],
      10,
      L.PAINT,
      hex('#7fb08f')
    )
    k.m.bar([a.x, a.y + 0.25, a.z], [b.x, b.y + 0.25, b.z], 0.16, hex('#7fb08f'))
    for (const q of [a, b])
      k.m.box(q.x, q.y - 0.12, q.z, 0.12, 0.3, 1.1, Math.cos(h), -Math.sin(h), L.PAINT, TONE.iron)
    k.s.box(x, y - 1, z, 0.6, a.y - y + 1, 0.6, 1, 0)
  }
}
