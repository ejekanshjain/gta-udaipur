/**
 * Finds the gaps between the houses that stand on Lake Pichola and writes a house for each into
 * src/world/lakerow.ts, so the banks read as one unbroken row from the water.
 *
 * Usage: bun tools/lake_row.ts
 * Run it again after a map build, because the gaps move with the outlines.
 */
import { type Building, type Point, ROAD, World } from '../src/world/data'
import { LAKE_ROW } from '../src/world/lakerow'
import { onLandmark } from '../src/world/landmarks/clear'
import { inside } from '../src/world/occupancy'
import { hash } from '../src/world/rand'

const raw = Bun.gunzipSync(new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer()))
const w = new World(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
)

/** Each bank is walked from north to south. from is a point on the water, and dir the way to the bank. */
const BANKS = [
  { from: -200, dir: 1, z0: -556, z1: -150 },
  { from: -262, dir: -1, z0: -556, z1: -150 }
]
/** The deepest a house reaches back from the water, and the shallowest worth building. */
const DEEP = 10
const SHALLOW = 5
/** Longer open stretches are ghats and gardens, and stay open. */
const OPEN = 45

const houses: Building[] = []
for (let tx = 0; tx < w.h.nx; tx++)
  for (let tz = 0; tz < w.h.nz; tz++) {
    const x = w.h.x0 + tx * w.h.tile
    const z = w.h.z0 + tz * w.h.tile
    if (x > -200 || x < -900 || z > 200 || z < -1100) continue
    // The row of an earlier run is left out, so the gaps are measured between mapped houses only.
    for (const b of w.buildings(tx, tz))
      if (!LAKE_ROW.some(r => r[3] === b.pts[0][0] && r[4] === b.pts[0][1])) houses.push(b)
  }
const signed = (p: readonly Point[]) =>
  p.reduce(
    (t, u, q) => t + (u[0] * p[(q + 1) % p.length][1] - p[(q + 1) % p.length][0] * u[1]) / 2,
    0
  )
const sign = signed(houses[0].pts) > 0
const roads = [...w.edgesIn(-600, -700, 0, 0)]

/** Metres from a point to the nearest road or path edge. */
function roadGap(x: number, z: number) {
  let best = 1e9
  for (const e of roads) {
    if (w.edgeClass[e] === ROAD.rail) continue
    for (let i = w.edgeStart[e]; i < w.edgeStart[e + 1] - 1; i++) {
      const [ax, az, bx, bz] = [w.pts[i * 2], w.pts[i * 2 + 1], w.pts[i * 2 + 2], w.pts[i * 2 + 3]]
      const [dx, dz] = [bx - ax, bz - az]
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - w.edgeWidth[e] / 2)
    }
  }
  return best
}

const built = (x: number, z: number) => houses.some(b => inside(x, z, b.pts))

interface Slot {
  p: Point
  n: Point
  deep: number
}

const out: Building[] = []
for (const bank of BANKS) {
  const slots: (Slot | null)[] = []
  for (let z = bank.z0; z <= bank.z1; z++) {
    let x = bank.from
    while (w.shoreAt(x, z) < 0 && Math.abs(x - bank.from) < 220) x += bank.dir * 0.25
    const e = 3
    const [gx, gz] = [
      w.shoreAt(x + e, z) - w.shoreAt(x - e, z),
      w.shoreAt(x, z + e) - w.shoreAt(x, z - e)
    ]
    const l = Math.hypot(gx, gz) || 1
    const n: Point = [gx / l, gz / l]
    let deep = 0
    for (let k = 1.2; k <= DEEP + 1.2; k += 0.4) {
      const [qx, qz] = [x + n[0] * k, z + n[1] * k]
      if (built(qx, qz) || roadGap(qx, qz) < 1.6 || onLandmark(qx, qz) || w.shoreAt(qx, qz) < 0.8)
        break
      deep = k - 1.2
    }
    // Only a bank that faces across the lake takes a row. Coves and bridge heads stay as they are.
    slots.push(deep >= SHALLOW && Math.abs(n[0]) > 0.75 ? { p: [x, z], n, deep } : null)
  }
  let i = 0
  while (i < slots.length) {
    if (!slots[i]) {
      i++
      continue
    }
    let j = i
    while (j < slots.length && slots[j]) j++
    const run = slots.slice(i, j) as Slot[]
    const len = Math.hypot(
      run[run.length - 1].p[0] - run[0].p[0],
      run[run.length - 1].p[1] - run[0].p[1]
    )
    if (len >= 3.5 && len <= OPEN) {
      const count = Math.max(1, Math.round(len / (6 + hash(i, 7) * 3)))
      for (let k = 0; k < count; k++) {
        const [s0, s1] = [
          Math.round((k / count) * (run.length - 1)),
          Math.round(((k + 1) / count) * (run.length - 1))
        ]
        const part = run.slice(s0, s1 + 1)
        const deep = Math.min(...part.map(s => s.deep)) - 0.4
        const [a, b] = [part[0], part[part.length - 1]]
        const n: Point = [(a.n[0] + b.n[0]) / 2, (a.n[1] + b.n[1]) / 2]
        const at = (s: Slot, d: number): Point => [
          Math.round((s.p[0] + n[0] * d) * 10) / 10,
          Math.round((s.p[1] + n[1] * d) * 10) / 10
        ]
        // Corners run so that the outward side of each wall is (dz, -dx), as the map's own outlines do.
        const pts = [at(a, 1.2), at(b, 1.2), at(b, 1.2 + deep), at(a, 1.2 + deep)]
        if (signed(pts) > 0 !== sign) pts.reverse()
        const seed = Math.floor(hash(Math.round(a.p[0]), Math.round(a.p[1]), 11) * 65535)
        const floors = 3 + Math.floor(hash(seed, 12) * 2.4) - (deep < 6.5 ? 1 : 0)
        out.push({
          type: hash(seed, 13) < 0.2 ? 2 : 0,
          height: floors * 3.3,
          floors,
          use: 0,
          zone: 2,
          front: 255,
          setback: 0,
          seed,
          pts
        })
      }
    }
    i = j
  }
}
console.log(`${out.length} houses`)
const lines = out.map(
  b => `  [${b.type}, ${b.floors}, ${b.seed}, ${b.pts.map(p => p.join(', ')).join(', ')}]`
)
await Bun.write(
  'src/world/lakerow.ts',
  `// Generated by tools/lake_row.ts. Do not edit by hand.

/**
 * Houses that close the gaps in the row along Lake Pichola, where the satellite outlines leave the bank bare.
 * Each is type, floors, seed, and four corners as x, z.
 */
export const LAKE_ROW: readonly (readonly number[])[] = [
${lines.join(',\n')}
]
`
)
