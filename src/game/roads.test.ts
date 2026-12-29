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

test('the nearest road matches a search through every segment', () => {
  const brute = (x: number, z: number, range: number) => {
    let best = range
    for (let e = 0; e < w.edgeClass.length; e++)
      for (let p = w.edgeStart[e]; p < w.edgeStart[e + 1] - 1; p++) {
        const [ax, az, bx, bz] = w.pts.subarray(p * 2, p * 2 + 4)
        const [dx, dz] = [bx - ax, bz - az]
        const t = Math.max(
          0,
          Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))
        )
        best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t))
      }
    return best
  }
  for (let i = 0; i < 24; i++) {
    const x = -900 + ((i * 733) % 3000)
    const z = -2600 + ((i * 997) % 3400)
    const range = [9, 17, 40, 200][i % 4]
    const hit = w.nearestRoad(x, z, range, () => true)
    expect(hit?.d ?? range).toBeCloseTo(brute(x, z, range), 2)
  }
})

test('the route line starts beside you and never doubles back to the node behind', () => {
  // A spot on Jagdish Temple Road, 31 m past the junction it is nearest to, on the way to Hathi Pol.
  const r = nav.line(75.8, -393.6, 407, -1166) as Float32Array
  expect(Math.hypot(r[2] - 75.8, r[3] + 393.6)).toBeLessThan(4)
  const left = (i: number) => Math.hypot(r[i] - 407, r[i + 1] + 1166)
  expect(left(4)).toBeLessThan(left(2))
})
