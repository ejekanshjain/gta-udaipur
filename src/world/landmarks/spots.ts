import { L } from '../layers'
import { hex, type Rgb } from '../mesh'
import { TREE } from '../tile'
import { lookout, temple } from './hills'
import { type Kit, Line, rect, TONE } from './kit'
import { letters } from './transport'

/** Mahakaleshwar: the white Shiva temple on the east shore of Fateh Sagar. */
export function mahakaleshwar(k: Kit) {
  temple(k, -880, -1561, 0, 18, 14, 15, hex('#f3efe4'), hex('#e08a2a'))
  for (const [x, z] of [
    [-905, -1580],
    [-905, -1542],
    [-855, -1542]
  ])
    k.tree(TREE.fig, x, z, 1.1)
}

/** Bohra Ganesh: the Ganesh temple that names its road, with vermilion domes. */
export function bohraGanesh(k: Kit) {
  temple(k, 4775, -1430, 0, 9, 8, 10, hex('#f1e6cf'), hex('#d2452c'))
}

/** Bahubali Hills: the flagged lookout over Badi Lake. */
export function bahubali(k: Kit) {
  lookout(k, -6685, -5303, 5, 1)
}

/** The viewing platform on the Machla Magra ridge, facing Lake Pichola. */
export function machlaPlatform(k: Kit) {
  lookout(k, 612, 1458, 4.2, 3.5)
}

/** A heart in the same seven-row dots as the lettering. */
const HEART = [0b0110110, 0b1111111, 0b1111111, 0b0111110, 0b0011100, 0b0001000]

/** Pratap Park: a paved lakeside terrace on Pichola's west shore with tall free-standing letters. */
export function pratapPark(k: Kit) {
  const deck = rect(-2338, 668, -2314, 698)
  const y = k.high(deck) + 0.15
  k.slab(deck, k.low(deck) - 1.5, y, L.PAVER, hex('#e2d8c2'), L.ASHLAR, hex('#d9cba8'))
  // Two long steps let you walk on from the path on the land side.
  k.stairs(new Line(-2338, 698, -2338, 668), 0, 30, 0.8, y - 0.45, 0, y, hex('#e2d8c2'), L.PAVER)
  // The letters stand on a plinth near the water and read from the park.
  const f = new Line(-2318, 696, -2318, 670)
  const u = 2.2 / 7
  const block = (s0: number, s1: number, y0: number, y1: number, tone: Rgb) => {
    const [x, z] = f.flat((s0 + s1) / 2)
    k.m.box(
      x,
      y + 0.5 + y0,
      z,
      (s1 - s0) / 2,
      y1 - y0,
      0.14,
      f.dx,
      f.dz,
      L.PAINT,
      tone,
      1,
      true,
      true
    )
  }
  k.m.box(-2318, y, 683, 12.2, 0.5, 0.45, f.dx, f.dz, L.MARBLE, TONE.marble)
  k.s.box(-2318, y, 683, 12.2, 2.9, 0.3, f.dx, f.dz)
  if (k.fine) {
    const blue = hex('#2f6fb3')
    letters('I', (x0, x1, y0, y1) => block(23.4 - x1 * u, 23.4 - x0 * u, y0 * u, y1 * u, blue))
    for (const [r, row] of HEART.entries())
      for (let c = 0; c < 7; c++)
        if (row & (64 >> c))
          block(20.9 - (c + 1) * u, 20.9 - c * u, (5.5 - r) * u, (6.5 - r) * u, hex('#d9342b'))
    letters('UDAIPUR', (x0, x1, y0, y1) =>
      block(10.6 - x1 * u, 10.6 - x0 * u, y0 * u, y1 * u, blue)
    )
  }
  // A rail at the water, with benches, lamps, palms, and flower beds behind the letters' viewers.
  k.crown(new Line(-2314, 698, -2314, 668).flip(), 0, 30, y, 'rail', TONE.white)
  for (const z of [672, 683, 694]) {
    k.m.box(-2331, y + 0.4, z, 0.24, 0.07, 0.9, 1, 0, L.WOOD, hex('#8a6a45'), 1, true, true)
    for (const e of [-0.7, 0.7]) k.m.box(-2331, y, z + e, 0.2, 0.4, 0.05, 1, 0, L.PAINT, TONE.iron)
    k.s.box(-2331, y, z, 0.24, 0.45, 0.9, 1, 0)
  }
  for (const z of [670, 696]) {
    k.lamp(-2326, z, 3.4, y)
    k.tree(TREE.palm, -2336, z, 1, y)
  }
  for (const z of [677.5, 688.5]) k.tree(TREE.flower, -2335.5, z, 0.8, y)
}
