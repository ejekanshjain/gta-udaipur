/** Weathering shared by the old palaces: stained plaster and painted shadows for the far models. */
import { L } from '../layers'
import { hex, type Rgb, shade } from '../mesh'
import { noise } from '../rand'
import type { Kit, Line } from './kit'

const SOOT = hex('#4c463e')
const LIME = hex('#ebdfd0')
const PEACH = hex('#cba68a')
const STONE = hex('#a3948a')

/** Blends two colours. */
export const mix = (a: Rgb, b: Rgb, k: number): Rgb => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k
]

/**
 * Weathering for one range of the palace. Rain runs fall from every ledge, damp darkens the foot, paler squares
 * show where plaster was repaired, and worn turns broken stretches to old peach wash and grey-pink stone.
 * Set it as Kit.age while the range is built.
 */
export function weather(
  ledges: readonly number[],
  foot: number,
  wear = 1,
  worn = 0
): NonNullable<Kit['age']> {
  return (x, y, z, tone) => {
    const u = x * 0.93 + z * 1.07
    let d = 30
    for (const l of ledges) {
      const e = l - y
      if (e > -0.05 && e < d) d = e
    }
    const column = Math.min(
      1,
      Math.max(0, noise(u * 1.3, 1.5, 21) * 0.6 + noise(u * 3.1, 4.5, 22) * 0.6 - 0.5) * 3.4
    )
    // Some stretches of wall stay almost clean.
    const much = 0.25 + 0.75 * Math.min(1, Math.max(0, noise(u * 0.07, 3.3, 28) * 2.4 - 0.6))
    // Runs break off and pick up again, or the wall would look folded like cloth.
    const broken = Math.min(1, Math.max(0, noise(u * 0.8, y * 0.45, 35) * 2.2 - 0.5))
    const run = column * broken * much * Math.exp(-d / (1.5 + 8 * noise(u * 0.4, 7.5, 23)))
    const damp = Math.max(0, 1 - (y - foot) / 4)
    const repair = noise(Math.floor(u / 5.5) * 3.1, Math.floor(y / 3.7) * 2.3, 25) > 0.7 ? 0.6 : 0
    // Broad grey blooms where the lime has weathered, on top of the runs.
    const bloom = Math.max(0, noise(u * 0.09, y * 0.13, 27) - 0.5) * 1.1
    let c = shade(mix(tone, LIME, repair), 0.82 + 0.26 * noise(u * 0.05, y * 0.08, 24))
    if (worn) {
      // Two old coats show in broken bands, each with its own torn edge, so no two bays wear alike.
      const torn = (noise(u * 0.9, y * 0.8, 33) - 0.5) * 0.3
      const wash = noise(u * 0.11, y * 0.16, 26) + torn - 0.46
      const stone = noise(u * 0.13, y * 0.31, 34) + torn - 0.6
      c = mix(c, PEACH, worn * Math.min(0.6, Math.max(0, wash * 4)))
      c = mix(c, STONE, worn * Math.min(0.75, Math.max(0, stone * 6)))
    }
    return mix(c, SOOT, Math.min(0.85, wear * (run * 0.75 + damp * 0.45 + bloom * 0.35)))
  }
}

/** Dark lines under ledges and eaves. The far model has no mouldings, so their shadows are painted on. */
export function shadows(
  k: Kit,
  f: Line,
  s0: number,
  s1: number,
  ys: readonly number[],
  tone: Rgb,
  o = 0.05
) {
  if (k.fine) return
  for (const y of ys) k.panel(f, s0, s1, y - 0.55, y, o, L.WHITE, shade(tone, 0.5))
}
