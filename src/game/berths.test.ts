import { beforeAll, expect, test } from 'bun:test'
import { SPECS } from '../vehicles/specs'
import { ROAD, World } from '../world/data'
import { Ground } from '../world/ground'
import { Occupancy } from '../world/occupancy'
import { BERTHS } from './berths'

let w: World
let ground: Ground
let occupancy: Occupancy

beforeAll(async () => {
  const raw = Bun.gunzipSync(
    new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer())
  )
  w = new World(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
  ground = new Ground(w)
  occupancy = new Occupancy(w)
})

/** Points along the hull or body, with a margin around it. */
function outline([kind, x, z, h]: (typeof BERTHS)[number], margin: number) {
  const { size } = SPECS[kind]
  const [s, c] = [Math.sin(h), Math.cos(h)]
  const out: { x: number; z: number }[] = []
  for (const a of [-1, 0, 1])
    for (const b of [-1, 0, 1]) {
      const [f, l] = [a * (size.z / 2 + margin), b * (size.x / 2 + margin)]
      out.push({ x: x + s * f + c * l, z: z + c * f - s * l })
    }
  return out
}

test('every berth is clear of roads and buildings on the current map', () => {
  for (const b of BERTHS)
    for (const p of outline(b, 0)) {
      const where = `${b[0]} at ${b[1]}, ${b[2]}`
      const r = w.nearestRoad(p.x, p.z, 40, e => w.edgeClass[e] <= ROAD.service)
      if (r) expect(r.d - w.edgeWidth[r.edge] / 2, `${where} reaches a road`).toBeGreaterThan(0)
      expect(occupancy.blocked(p.x, p.z), `${where} is inside a building`).toBe(false)
    }
})

test('boats float clear of the lake bed, next to a bank you can step from', () => {
  for (const b of BERTHS) {
    if (SPECS[b[0]].class !== 'boat') continue
    const where = `${b[0]} at ${b[1]}, ${b[2]}`
    const level = w.waterLevel(b[1], b[2])
    for (const p of outline(b, 0)) {
      expect(w.shoreAt(p.x, p.z), `${where} touches land`).toBeLessThan(0)
      expect(level - ground.at(p.x, p.z), `${where} runs aground`).toBeGreaterThan(0.65)
    }
    // Shallow enough to walk up to the hull, rather than swim.
    const bank = outline(b, 3.2).some(
      p => level - ground.at(p.x, p.z) < 1.05 && !occupancy.blocked(p.x, p.z)
    )
    expect(bank, `${where} has no bank beside it`).toBe(true)
  }
})

test('aircraft and cars stand on level, dry ground', () => {
  for (const b of BERTHS) {
    if (SPECS[b[0]].class === 'boat') continue
    const where = `${b[0]} at ${b[1]}, ${b[2]}`
    const heights = outline(b, 0).map(p => ground.at(p.x, p.z))
    expect(Math.max(...heights) - Math.min(...heights), `${where} is on a slope`).toBeLessThan(0.7)
    for (const p of outline(b, 1)) expect(w.shoreAt(p.x, p.z), where).toBeGreaterThan(0)
  }
})
