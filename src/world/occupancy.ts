import type { Building, Point, World } from './data'

const CELL = 16

export const inside = (x: number, z: number, p: readonly Point[]) => {
  let c = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i]
    const b = p[j]
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c
  }
  return c
}

/** Answers which building covers a point. Tiles are indexed the first time they are asked about. */
export class Occupancy {
  private readonly lists = new Map<number, Building[]>()
  private readonly grid = new Map<number, Building[]>()

  constructor(private readonly w: World) {}

  /** The buildings whose centre lies in a tile. */
  list(tx: number, tz: number) {
    const key = tz * 4096 + tx
    let l = this.lists.get(key)
    if (l) return l
    l = this.w.buildings(tx, tz)
    this.lists.set(key, l)
    for (const b of l) {
      let x0 = 1e9
      let x1 = -1e9
      let z0 = 1e9
      let z1 = -1e9
      for (const [x, z] of b.pts) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        z0 = Math.min(z0, z)
        z1 = Math.max(z1, z)
      }
      for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
        for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
          const k = (cx + 4096) * 16384 + cz + 4096
          const a = this.grid.get(k)
          if (a) a.push(b)
          else this.grid.set(k, [b])
        }
    }
    return l
  }

  /** Loads a tile and its neighbours, so lookups near its edges see every building. */
  warm(tx: number, tz: number) {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) this.list(tx + i, tz + j)
  }

  at(x: number, z: number, skip?: Building) {
    const a = this.grid.get((Math.floor(x / CELL) + 4096) * 16384 + Math.floor(z / CELL) + 4096)
    if (a) for (const b of a) if (b !== skip && inside(x, z, b.pts)) return b
    return null
  }

  /** Like at, but loads the surrounding tiles first. For use on the main thread. */
  blocked(x: number, z: number) {
    const [tx, tz] = this.w.tileOf(x, z)
    if (!this.lists.has(tz * 4096 + tx)) this.warm(tx, tz)
    return !!this.at(x, z)
  }
}
