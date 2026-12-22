import { beforeAll, expect, test } from 'bun:test'
import { World } from '../world/data'
import { areaAt, Navigator, other } from './roads'

let w: World
let nav: Navigator

beforeAll(async () => {
  const raw = Bun.gunzipSync(
    new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer())
  )
  w = new World(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
  nav = new Navigator(w)
})

test('drives from Jagdish Chowk to the airport in one connected route', () => {
  const s = nav.nodeNear(60, -360)
  const g = nav.nodeNear(20900, -4900, 1500)
  const p = nav.path(s, g)
  expect(p).not.toBeNull()
  let n = s
  let len = 0
  for (const e of p ?? []) {
    expect([w.edgeA[e], w.edgeB[e]]).toContain(n)
    if (w.edgeFlags[e] & 1) expect(w.edgeA[e]).toBe(n)
    n = other(w, e, n)
    len += w.edgeLen[e]
  }
  expect(n).toBe(g)
  // The real drive is about 24 km.
  expect(len).toBeGreaterThan(20_000)
  expect(len).toBeLessThan(32_000)
})

test('reaches the Monsoon Palace and every city gate by road', () => {
  const s = nav.nodeNear(1280, -340)
  for (const [x, z] of [
    [-4430, -1800],
    [408, -1146],
    [1167, -996],
    [1599, 30],
    [832, 995],
    [-168, -682]
  ])
    expect(nav.path(s, nav.nodeNear(x, z), false)).not.toBeNull()
})

test('names the area around a point', () => {
  expect(areaAt(-347, 116)).toBe('Lake Palace')
  expect(areaAt(21400, -4700)).toBe('Maharana Pratap Airport')
})
