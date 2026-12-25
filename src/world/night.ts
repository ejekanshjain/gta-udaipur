import { LIST } from '../game/activities/list'
import { STRANGERS } from '../game/activities/tales'
import { ATMS, BUSINESSES, HOMES, SHOPS } from '../game/economy/places'
import { STORY } from '../game/missions/story'
import type { World } from './data'
import { buildLandmarks } from './landmarks'
import type { Light } from './lights'
import { Tiler } from './tile'

/** The least lamp light at a place where something starts. A lamp 8 m away gives this much. */
export const LIT = 0.22

/** Places that nothing in the data files names, but where you wait or walk at night. */
const WAYS = [
  { id: 'Bansi Ghat slope', x: -50, z: 101 },
  { id: 'Bansi Ghat steps', x: -45, z: 136 },
  { id: 'Hanuman Ghat road', x: -354.8, z: -229.4 },
  { id: 'Hiran Magri', x: 3431, z: 1835 }
]

/** Measures the lamp light on the ground the way the game draws it. For tests and tools only. */
export class Night {
  readonly tiler: Tiler
  readonly landmarks: ReturnType<typeof buildLandmarks>
  private readonly tiles = new Map<string, ArrayLike<number>>()
  private readonly extra: number[] = []

  constructor(private readonly w: World) {
    this.tiler = new Tiler(w)
    this.landmarks = buildLandmarks(this.tiler)
  }

  /** Every place where you can start something. Shops and homes count from the street in front of them. */
  places() {
    const front = (s: { id: string; x: number; z: number; dx: number; dz: number }) => ({
      id: s.id,
      x: s.x + s.dz * 2,
      z: s.z - s.dx * 2
    })
    return [
      ...STORY.map(({ id, x, z }) => ({ id, x, z })),
      // Air races start above the ground.
      ...LIST.filter(a => a.y === undefined).map(({ id, x, z }) => ({ id, x, z })),
      ...STRANGERS.map(({ id, x, z }) => ({ id, x, z })),
      ...[...SHOPS, ...HOMES, ...BUSINESSES, ...ATMS].map(front),
      ...WAYS
    ]
  }

  /** Counts a lamp that is not in the city's data yet. */
  add([x, z, a]: Light) {
    this.extra.push(x + Math.sin(a) * 1.3, 0, z + Math.cos(a) * 1.3)
  }

  /** Light at a point, from 0 to 1.6, as in src/render/lamps.ts. */
  at(x: number, z: number) {
    const [tx, tz] = this.w.tileOf(x, z)
    const sets: ArrayLike<number>[] = [this.extra]
    for (const l of this.landmarks)
      if (l.lamps && Math.hypot(l.x - x, l.z - z) < 700) sets.push(l.lamps)
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++) {
        const [ox, oz] = [x - this.w.h.x0 - (tx + i) * 256, z - this.w.h.z0 - (tz + j) * 256]
        if (ox > -27 && oz > -27 && ox < 283 && oz < 283) sets.push(this.tile(tx + i, tz + j))
      }
    let sum = 0
    for (const s of sets)
      for (let i = 0; i < s.length; i += 3) {
        const r2 = ((s[i] - x) ** 2 + (s[i + 2] - z) ** 2) / 676
        if (r2 < 1) sum += (1 + r2 * 23.8) ** -0.75 * (1 - r2)
      }
    return Math.min(sum, 1.25) ** 2
  }

  private tile(tx: number, tz: number) {
    const key = `${tx},${tz}`
    let t = this.tiles.get(key)
    if (!t) {
      t = this.tiler.near(tx, tz).lamps
      this.tiles.set(key, t)
    }
    return t
  }
}
