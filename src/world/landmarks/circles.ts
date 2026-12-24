import { L } from '../layers'
import { hex, type Rgb } from '../mesh'
import { TREE } from '../tile'
import { CIRCLES } from './clear'
import { type Kit, ring, TONE } from './kit'

const lawn = hex('#a9c46a')
const sandstone = hex('#d9b28a')
const pink = hex('#d9a284')

/** A round bed inside a striped kerb. Returns the height of its lawn. */
function island(
  k: Kit,
  [x, z, r]: readonly [number, number, number],
  top: Rgb = lawn,
  layer: number = L.LUSH
) {
  const kerb = ring(x, z, r, k.fine ? 28 : 12)
  const y = Math.max(...kerb.map(p => k.g(...p))) + 0.05
  k.slab(kerb, y - 1.2, y + 0.38, layer, top, L.STRIPE, hex('#e8c23a'))
  return y + 0.38
}

/** Flowers and lamps in a ring. */
function beds(k: Kit, x: number, z: number, r: number, y: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    k.tree(TREE.flower, x + Math.cos(a) * r, z + Math.sin(a) * r, 0.5, y)
  }
}

/** Court Chouraha: a slim stone clock pillar. No open photo of the real centre was found, so this one is a guess. */
export function courtChouraha(k: Kit) {
  const [x, z] = CIRCLES.court
  const y = island(k, CIRCLES.court)
  k.slab(ring(x, z, 1.7, 8), y, y + 0.5, L.ASHLAR, sandstone)
  k.slab(ring(x, z, 1.25, 8), y + 0.5, y + 0.95, L.ASHLAR, sandstone)
  k.slab(ring(x, z, 0.62, 8), y + 0.95, y + 5, L.ASHLAR, pink)
  k.slab(ring(x, z, 0.95, 8), y + 5, y + 5.25, L.MARBLE, TONE.marble)
  k.m.box(x, y + 5.25, z, 0.72, 1.5, 0.72, 1, 0, L.ASHLAR, sandstone, 1 / 2)
  const face: Rgb = [244, 240, 226]
  const hand: Rgb = [34, 32, 32]
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    const [nx, nz] = [Math.sin(a), Math.cos(a)]
    const [cx, cz] = [x + nx * 0.75, z + nz * 0.75]
    k.m.box(cx, y + 5.48, cz, 0.52, 1.04, 0.03, nz, -nx, L.PAINT, face, 1)
    if (!k.fine) continue
    const p = (u: number, h: number): [number, number, number] => [
      cx + nx * 0.05 + nz * u,
      y + 6 + h,
      cz + nz * 0.05 - nx * u
    ]
    k.m.bar(p(0, 0), p(0.2, 0.16), 0.03, hand)
    k.m.bar(p(0, 0), p(-0.12, 0.38), 0.022, hand)
  }
  k.slab(ring(x, z, 1.05, 8), y + 6.75, y + 6.9, L.MARBLE, TONE.marble)
  k.m.dome(x, y + 6.9, z, 0.85, TONE.pale, k.fine ? 12 : 6)
  beds(k, x, z, 2.6, y, 7)
}

/** Fatehpura: a marble pavilion over a small jet, as at many circles of the city. Its real centre has no open photo. */
export function fatehpuraCircle(k: Kit) {
  const [x, z] = CIRCLES.fatehpura
  const y = island(k, CIRCLES.fatehpura)
  k.slab(ring(x, z, 3.4, 8), y, y + 0.45, L.PAVER, hex('#dccfb4'), L.MARBLE, TONE.marble)
  k.slab(ring(x, z, 2.9, 8), y + 0.45, y + 0.9, L.MARBLE, TONE.white)
  k.chhatri(x, y + 0.9, z, 2.1, 3.3, TONE.white, { sides: 8, dome: TONE.white })
  k.slab(ring(x, z, 0.8, 8), y + 0.9, y + 1.35, L.POOL, hex('#4c9c96'), L.MARBLE, TONE.marble)
  k.jet(x, y + 1.35, z, 1.3, 0.3, 5)
  beds(k, x, z, 4.8, y, 12)
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * Math.PI * 2
    k.lamp(x + Math.cos(a) * 5.4, z + Math.sin(a) * 5.4, 3.6, y)
  }
}

/** Shastri Circle: the national flag on a tall steel mast, over rings of flowers. */
export function shastriCircle(k: Kit) {
  const [x, z] = CIRCLES.shastri
  const y = island(k, CIRCLES.shastri)
  k.slab(ring(x, z, 2.2, 12), y, y + 0.4, L.MARBLE, TONE.marble)
  k.slab(ring(x, z, 1.4, 12), y + 0.4, y + 0.85, L.MARBLE, TONE.white)
  const top = y + 24
  k.m.tube(x, y + 0.85, z, 0.24, 0.11, 23.2, k.fine ? 10 : 5, L.PAINT, [214, 216, 218])
  k.s.box(x, y, z, 0.3, 12, 0.3, 1, 0)
  k.m.tube(x, top, z, 0.2, 0.05, 0.35, 6, L.PAINT, TONE.brass)
  // Three bands of cloth that swell in the wind, seen from both sides.
  const bands: Rgb[] = [
    [240, 130, 40],
    [244, 244, 240],
    [24, 124, 60]
  ]
  const n = k.fine ? 8 : 3
  const cloth = (t: number, h: number): [number, number, number] => [
    x + 0.15 + t * 5.4,
    top - 0.3 - h * 1.2 - t * 0.35,
    z + Math.sin(t * 7) * 0.34 * t
  ]
  bands.forEach((c, i) => {
    for (let j = 0; j < n; j++) {
      const q = [
        cloth(j / n, i + 1),
        cloth((j + 1) / n, i + 1),
        cloth((j + 1) / n, i),
        cloth(j / n, i)
      ]
      const uv: [number, number][] = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1]
      ]
      k.m.quad(q, uv, L.PAINT, c)
      k.m.quad([q[1], q[0], q[3], q[2]], uv, L.PAINT, c)
    }
  })
  // The wheel in the middle of the white band.
  const mid = cloth(0.5, 1.5)
  for (let i = 0; i < 12; i++) {
    const p = (a: number): [number, number, number] => [
      mid[0] + Math.cos(a) * 0.5,
      mid[1] + Math.sin(a) * 0.5,
      mid[2]
    ]
    const a = (i / 12) * Math.PI * 2
    k.m.bar(p(a), p(a + Math.PI / 6), 0.035, [28, 40, 120])
    if (k.fine) k.m.bar(mid, p(a), 0.014, [28, 40, 120])
  }
  beds(k, x, z, 3.6, y, 10)
  beds(k, x, z, 5.8, y, 16)
}

/** Udaipole: a bird tower with rows of nesting holes, and a dish of grain below. */
export function udaipolCircle(k: Kit) {
  const [x, z] = CIRCLES.udaipol
  const y = island(k, CIRCLES.udaipol, hex('#dccfb4'), L.PAVER)
  k.slab(ring(x, z, 2.6, 8), y, y + 0.5, L.ASHLAR, sandstone)
  k.slab(ring(x, z, 0.5, 8), y + 0.5, y + 3.4, L.ASHLAR, sandstone)
  let h = y + 3.4
  for (const r of [1.35, 1.15, 0.95]) {
    k.slab(ring(x, z, r + 0.22, 8), h, h + 0.14, L.MARBLE, TONE.marble)
    k.slab(ring(x, z, r, 8), h + 0.14, h + 1.3, L.PLASTER, [244, 232, 206])
    if (k.fine)
      for (let i = 0; i < 16; i++) {
        const a = ((i + 0.5) / 16) * Math.PI * 2
        const d = r * Math.cos(((i % 2 ? 1 : -1) * Math.PI) / 16) - 0.02
        k.m.box(
          x + Math.cos(a) * d,
          h + 0.5,
          z + Math.sin(a) * d,
          0.13,
          0.36,
          0.05,
          -Math.sin(a),
          Math.cos(a),
          L.PAINT,
          [62, 48, 40],
          1
        )
      }
    h += 1.3
  }
  k.slab(ring(x, z, 1.25, 8), h, h + 0.14, L.MARBLE, TONE.marble)
  k.m.dome(x, h + 0.14, z, 0.95, TONE.pale, k.fine ? 12 : 6)
  beds(k, x, z, 4.3, y, 10)
}

/** Reti Stand: an old banyan inside a round whitewashed seat, where labourers wait for work. */
export function retiStand(k: Kit) {
  const [x, z] = CIRCLES.reti
  const y = island(k, CIRCLES.reti, hex('#d8c3a0'), L.DIRT)
  k.slab(ring(x, z, 2.7, 14), y, y + 0.55, L.PAVER, hex('#dccfb4'), L.PLASTER, [238, 232, 218])
  k.tree(TREE.banyan, x, z, 1.35, y + 0.5)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    k.m.box(
      x + Math.cos(a) * 4.2,
      y,
      z + Math.sin(a) * 4.2,
      0.8,
      0.42,
      0.22,
      -Math.sin(a),
      Math.cos(a),
      L.MARBLE,
      TONE.marble,
      1
    )
    k.s.box(
      x + Math.cos(a) * 4.2,
      y,
      z + Math.sin(a) * 4.2,
      0.8,
      0.42,
      0.22,
      -Math.sin(a),
      Math.cos(a)
    )
  }
}

/** Rithas Circle: a stack of brass water pots, as women carry them home from the well, spilling into a basin. */
export function rithasCircle(k: Kit) {
  const [x, z] = CIRCLES.rithas
  const y = island(k, CIRCLES.rithas)
  k.slab(ring(x, z, 3.2, 16), y, y + 0.6, L.POOL, hex('#4c9c96'), L.MARBLE, TONE.marble)
  k.slab(ring(x, z, 1.3, 10), y, y + 1.3, L.ASHLAR, sandstone)
  let h = y + 1.3
  for (const r of [1.25, 1, 0.76, 0.54]) {
    k.m.lathe(
      x,
      h,
      z,
      [
        [r * 0.45, 0],
        [r * 0.95, r * 0.45],
        [r, r * 0.75],
        [r * 0.8, r * 1.15],
        [r * 0.42, r * 1.35],
        [r * 0.4, r * 1.5],
        [r * 0.58, r * 1.62]
      ],
      k.fine ? 16 : 8,
      L.PAINT,
      TONE.brass
    )
    h += r * 1.52
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    k.jet(x + Math.cos(a) * 2.4, y + 0.6, z + Math.sin(a) * 2.4, 1.1, 0.4, 3)
  }
  beds(k, x, z, 4.7, y, 12)
}
