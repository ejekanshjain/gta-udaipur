import { beforeAll, expect, test } from 'bun:test'
import { World } from '../../world/data'
import { Occupancy } from '../../world/occupancy'
import { spot } from '../driver'
import { Navigator } from '../roads'
import { LIST } from './list'
import { lay } from './races'
import { RACES } from './races.data'

let w: World
let nav: Navigator

beforeAll(async () => {
  const raw = Bun.gunzipSync(
    new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer())
  )
  w = new World(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
  nav = new Navigator(w)
})

test('every marker stands in the open on dry land', () => {
  const o = new Occupancy(w)
  const bad = LIST.filter(
    a => !a.auto && a.y === undefined && (o.blocked(a.x, a.z) || w.shoreAt(a.x, a.z) < 1)
  ).map(a => a.id)
  expect(bad).toEqual([])
  expect(new Set(LIST.map(a => a.id)).size).toBe(LIST.length)
})

test('races are 1 to 12 km long, and boats keep clear of the shore', () => {
  const at = spot()
  for (const r of RACES) {
    const c = lay({ world: w, nav }, r)
    expect(c.length, r.id).toBeGreaterThan(1000)
    expect(c.length, r.id).toBeLessThan(12000)
    if (r.ride !== 'speedBoat') continue
    for (let s = 0; s < c.length; s += 10) {
      c.at(s, at)
      expect(w.shoreAt(at.x, at.z), `${r.id} at ${s} m`).toBeLessThan(-10)
    }
  }
})
