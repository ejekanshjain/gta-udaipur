import { beforeAll, describe, expect, test } from 'bun:test'
import { World } from '../data'
import { Tiler } from '../tile'
import { buildLandmarks, type LandmarkData } from './index'

let tiler: Tiler
let all: LandmarkData[]

beforeAll(async () => {
  const packed = await Bun.file('public/world/udaipur.bin').bytes()
  const raw = Bun.gunzipSync(packed)
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
  tiler = new Tiler(new World(buf))
  all = buildLandmarks(tiler)
})

const find = (name: string) => {
  const d = all.find(l => l.name === name)
  if (!d) throw new Error(`Landmark ${name} is missing from the build.`)
  return d
}

/** Distance along a ray to the first collision triangle, up to max. */
function cast(d: LandmarkData, o: number[], v: number[], max: number) {
  const { pos, index } = d.solid
  let best = max
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3]
    const e = [0, 1, 2].map(k => pos[b + k] - pos[a + k])
    const f = [0, 1, 2].map(k => pos[c + k] - pos[a + k])
    const p = [v[1] * f[2] - v[2] * f[1], v[2] * f[0] - v[0] * f[2], v[0] * f[1] - v[1] * f[0]]
    const det = e[0] * p[0] + e[1] * p[1] + e[2] * p[2]
    if (Math.abs(det) < 1e-9) continue
    const s = [0, 1, 2].map(k => o[k] - pos[a + k])
    const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det
    if (u < 0 || u > 1) continue
    const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]]
    const w = (v[0] * q[0] + v[1] * q[1] + v[2] * q[2]) / det
    if (w < 0 || u + w > 1) continue
    const t = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det
    if (t > 1e-4 && t < best) best = t
  }
  return best
}

describe('landmarks', () => {
  test('stay inside the triangle budget with finite vertices', () => {
    const count = (d: LandmarkData) => d.mesh.index.length / 3
    expect(count(find('City Palace'))).toBeLessThanOrEqual(150_000)
    expect(all.reduce((n, d) => n + count(d), 0)).toBeLessThan(700_000)
    for (const d of all) {
      expect(d.mesh.pos.every(Number.isFinite)).toBe(true)
      expect(d.solid.pos.every(Number.isFinite)).toBe(true)
    }
  })

  // Each lane runs through a gate that players drive or ride through.
  const lanes: [string, [number, number], [number, number]][] = [
    ['City Palace', [23.4, -206], [23.4, -188]],
    ['City Palace', [18.9, -164], [18.9, -144]],
    ['Hathi Pol', [415, -1160], [415, -1130]],
    ['Delhi Gate', [1168.3, -1006], [1168.3, -984]],
    ['Suraj Pol', [1284, -341], [1262, -341]],
    ['Udaipol', [1609, 32.7], [1592, 32.7]],
    ['Kishan Pol', [842, 999.3], [817, 1004.7]],
    ['Chand Pol', [-178, -683], [-156, -679.2]]
  ]
  test.each(lanes)('%s leaves its road clear', (name, a, b) => {
    const d = find(name)
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    const road = tiler.w.nearestRoad(
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      4,
      e => !!tiler.w.deck[e]
    )
    const y = road
      ? tiler.ground.roadY(road.edge, road.x, road.z, road.s)
      : Math.max(tiler.ground.at(...a), tiler.ground.at(...b))
    for (const side of [-2.45, 0, 2.45])
      for (const h of [0.6, 2.5, 4.9])
        expect(cast(d, [a[0] - dz * side, y + h, a[1] + dx * side], [dx, 0, dz], l)).toBe(l)
  })

  test('the runway is one level surface', () => {
    const d = find('Airport')
    const { runway } = tiler.w.h.airport
    const [a, b] = [runway[0], runway[runway.length - 1]]
    const heights = [0, 0.2, 0.41, 0.63, 0.87, 1].flatMap(t =>
      [-9, 0, 9].map(o => {
        const x = a[0] + (b[0] - a[0]) * t
        const z = a[1] + (b[1] - a[1]) * t + o
        return 600 - cast(d, [x, 600, z], [0, -1, 0], 200)
      })
    )
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.001)
  })
})
