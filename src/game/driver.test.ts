import { beforeAll, expect, test } from 'bun:test'
import { World } from '../world/data'
import { Route } from './driver'
import { Navigator } from './roads'

let w: World
let nav: Navigator
const spot = () => ({ x: 0, z: 0, dx: 0, dz: 1, half: 0, pace: 0 })

beforeAll(async () => {
  const raw = Bun.gunzipSync(
    new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer())
  )
  w = new World(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
  nav = new Navigator(w)
})

/** Celebration Mall to the Sajjangarh gate, the longest drive an AI makes. */
const MALL = { x: 1834, z: -3894 }
const GATE = { x: -3125, z: -1650 }

test('a route follows roads without gaps and ends at the target', () => {
  const r = new Route()
  expect(r.plan(w, nav, MALL, -2.07, GATE)).toBe(true)
  const a = spot()
  const b = spot()
  let off = 0
  for (let s = 0; s + 2 <= r.length; s += 2) {
    r.at(s, a)
    r.at(s + 2, b)
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(2.01)
    const near = w.nearestRoad(a.x, a.z, 20, () => true)
    off = Math.max(off, near?.d ?? 99)
  }
  expect(off).toBeLessThan(0.5)
  r.at(r.length, a)
  expect(Math.hypot(a.x - GATE.x, a.z - GATE.z)).toBeLessThan(40)
})

test('a route sets off the way the vehicle faces', () => {
  const r = new Route()
  const hit = w.nearestRoad(MALL.x, MALL.z, 60, e => w.edgeClass[e] <= 4)
  if (!hit) throw new Error('The mall has no road.')
  const a = spot()
  for (const way of [1, -1]) {
    // Both targets lie well ahead, so neither needs a turn back.
    const to = { x: hit.x + hit.dx * way * 30, z: hit.z + hit.dz * way * 30 }
    r.plan(w, nav, hit, Math.atan2(hit.dx * way, hit.dz * way), to)
    r.at(1, a)
    expect(a.dx * hit.dx * way + a.dz * hit.dz * way).toBeGreaterThan(0.9)
  }
})

test('bends ahead lower the speed limit in time to brake', () => {
  const r = new Route()
  r.plan(w, nav, MALL, -2.07, GATE)
  // Metre by metre the limit eases down. A sudden drop would mean a bend the driver saw too late.
  let v = r.limit(0, 30, 4.6, 5, 1.5)
  for (let s = 0; s < r.length - 20; s += 1) {
    const next = r.limit(s, v, 4.6, 5, 1.5)
    expect(v - next).toBeLessThan(3)
    v = Math.min(30, next)
    expect(v).toBeGreaterThan(1.5)
  }
})

test('a route to where you already are still gives a place and a direction', () => {
  const r = new Route()
  r.plan(w, nav, MALL, 0, MALL)
  const a = spot()
  r.at(5, a)
  expect(r.length).toBe(0)
  expect(Object.values(a).every(Number.isFinite)).toBe(true)
  expect(r.find(MALL.x, MALL.z, -20, 10).s).toBe(0)
})

test('the line on the map ends where the course does', () => {
  const r = new Route()
  r.plan(w, nav, MALL, -2.07, GATE)
  const a = spot()
  for (const s of [500, 1234.5, r.length]) {
    const line = r.line(s)
    r.at(s, a)
    expect(Math.hypot(line[line.length - 2] - a.x, line[line.length - 1] - a.z)).toBeLessThan(0.01)
  }
})
