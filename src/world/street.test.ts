import { beforeAll, describe, expect, test } from 'bun:test'
import { addBuilding } from './buildings'
import { ROAD, World } from './data'
import { Ground } from './ground'
import { MeshBuilder } from './mesh'
import { Occupancy } from './occupancy'
import { Street } from './street'
import { Solid } from './tile'

let w: World

beforeAll(async () => {
  const raw = Bun.gunzipSync(await Bun.file('public/world/udaipur.bin').bytes())
  w = new World(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
})

/** Metres from a point to the nearest carriageway edge, negative on the road. Bridges and paths don't count. */
const gap = (x: number, z: number, widest = ROAD.service as number) => {
  const hit = w.nearestRoad(x, z, 40, e => w.edgeClass[e] <= widest && !w.deck[e])
  return hit ? hit.d - w.edgeWidth[hit.edge] / 2 : 40
}

/** Solid props of the tile around a point, without the buildings themselves. */
function props(x: number, z: number) {
  const [tx, tz] = w.tileOf(x, z)
  const ox = w.h.x0 + tx * 256
  const oz = w.h.z0 + tz * 256
  const ground = new Ground(w)
  const built = new Occupancy(w)
  built.warm(tx, tz)
  const m = new MeshBuilder(ox, oz)
  const solid = new Solid()
  const lamps: number[] = []
  const street = new Street(w, ground, built, (a, b) => gap(a, b, ROAD.rail))
  street.dress(
    { m, solid, lamps, within: (a, b) => a >= ox && a < ox + 256 && b >= oz && b < oz + 256 },
    ox,
    oz
  )
  const site = {
    m,
    solid,
    lamps,
    gap,
    ground: (a: number, b: number) => ground.at(a, b),
    covered: (a: number, b: number, s: Parameters<Occupancy['at']>[2]) => built.at(a, b, s)
  }
  for (const b of built.list(tx, tz)) addBuilding(site, b)
  return { solid, lamps }
}

describe('street dressing', () => {
  for (const [name, x, z] of [
    ['Jagdish Chowk', 62, -350],
    ['Hathi Pol', 420, -1190],
    ['Hiran Magri', 3400, 1500],
    ['the highway', 8800, -2060]
  ] as const)
    test(`leaves the road clear at ${name}`, () => {
      const { solid } = props(x, z)
      expect(solid.pos.length).toBeGreaterThan(0)
      const worst: string[] = []
      for (let i = 0; i < solid.pos.length; i += 3) {
        const d = gap(solid.pos[i], solid.pos[i + 2])
        // Shop ledges reach up to 0.35 m over the tarmac's dusty rim, clear of the driving line.
        if (d < -0.4)
          worst.push(`${solid.pos[i].toFixed(1)}, ${solid.pos[i + 2].toFixed(1)}: ${d.toFixed(2)}`)
      }
      expect(worst).toEqual([])
    })
})
