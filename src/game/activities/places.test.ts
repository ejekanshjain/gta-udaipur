import { beforeAll, expect, test } from 'bun:test'
import { World } from '../../world/data'
import { Occupancy } from '../../world/occupancy'
import { SQUARES } from '../../world/squares'
import { spot } from '../driver'
import { STANDS } from '../keepers'
import { STOPS } from '../missions/fares'
import { drivable, Navigator } from '../roads'
import { HOSPITAL_GATE } from './jobs'
import { LIST } from './list'
import { lay } from './races'
import { RACES } from './races.data'
import { track } from './rides'
import { JUMPS } from './stunts.data'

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

test('every place a job sends you to by vehicle lies at a road', () => {
  const far = [HOSPITAL_GATE, ...STOPS.map(([, x, z]) => ({ x, z }))].filter(
    p => (w.nearestRoad(p.x, p.z, 60, e => drivable(w, e))?.d ?? 99) > 9
  )
  expect(far).toEqual([])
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

test('no race starts on a bridge, where the grid could end up underneath', () => {
  const at = spot()
  const bad = RACES.filter(r => {
    if (r.open) return false
    const c = lay({ world: w, nav }, r)
    for (let s = 0; s < 80; s += 5) {
      c.at(s, at)
      const road = w.nearestRoad(at.x, at.z, 5, () => true)
      if (road && w.deck[road.edge]) return true
    }
    return false
  }).map(r => r.id)
  expect(bad).toEqual([])
})

test('ramps point downhill over open ground, and the train has 4 km of track', () => {
  const o = new Occupancy(w)
  for (const [id, , x, z, h] of JUMPS)
    for (let s = -60; s <= 80; s += 5) {
      const [px, pz] = [x + Math.sin(h) * s, z + Math.cos(h) * s]
      expect(o.blocked(px, pz), `${id} at ${s} m`).toBe(false)
    }
  const line = track(w, 1650, 840, 4900)
  let long = 0
  for (let i = 1; i < line.length; i++)
    long += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
  expect(long).toBeGreaterThan(4000)
})

test('nothing at a square stands in the road or in a wall', () => {
  const o = new Occupancy(w)
  const bad: string[] = []
  for (const q of SQUARES)
    for (const [list, half] of [
      [q.autos, 1.35],
      [q.bikes, 0.9],
      [q.carts, 0.5]
    ] as const)
      for (const [x, z, h] of list)
        for (const k of [-half, 0, half]) {
          const [px, pz] = [x + Math.sin(h) * k, z + Math.cos(h) * k]
          const r = w.nearestRoad(px, pz, 14, e => w.edgeClass[e] <= 7)
          if (o.blocked(px, pz) || (r && r.d < w.edgeWidth[r.edge] / 2))
            bad.push(`${q.name} ${x},${z}`)
        }
  expect(bad).toEqual([])
})

test('animals to ride wait outside the houses', () => {
  const o = new Occupancy(w)
  const inside = STANDS.filter(s =>
    [-1.2, 0, 1.2].some(d => o.blocked(s.x + d, s.z) || o.blocked(s.x, s.z + d))
  )
  expect(inside.map(s => s.label)).toEqual([])
})
