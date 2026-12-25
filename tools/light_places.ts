/**
 * Puts a street lamp beside every mission, shop, home, side job, and stranger that would start in the dark,
 * and writes them to src/world/lights.ts.
 *
 * A lamp stands 4.5 to 9 m from its place, off every road, wall, landmark, and stunt run-up.
 *
 * Usage: bun tools/light_places.ts
 * Run it again after a map build, or after you add a place to the game. src/world/lights.test.ts fails when one is dark.
 */
import { World } from '../src/world/data'
import { onLandmark } from '../src/world/landmarks/clear'
import { LIGHTS, type Light } from '../src/world/lights'
import { LIT, Night } from '../src/world/night'

const raw = Bun.gunzipSync(new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer()))
const w = new World(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
)
// Measure the city as it is without the lamps of the last run.
;(LIGHTS as Light[]).length = 0
const night = new Night(w)
const { ground, built } = night.tiler

/** Cells of 2 m that a landmark's walls or roofs cover, so a lamp never stands in one or indoors. */
const walls = new Set<string>()
const cell = (x: number, z: number) => `${Math.round(x / 2)},${Math.round(z / 2)}`
for (const { solid } of night.landmarks)
  for (let i = 0; i < solid.index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => solid.index[i + k] * 3)
    const p = solid.pos
    // Sample every wall and floor finely enough to touch each cell it crosses.
    const n = Math.min(
      60,
      Math.ceil(
        Math.max(
          Math.hypot(p[b] - p[a], p[b + 2] - p[a + 2]),
          Math.hypot(p[c] - p[a], p[c + 2] - p[a + 2])
        ) / 1.5
      ) + 1
    )
    for (let u = 0; u <= n; u++)
      for (let v = 0; v <= n - u; v++) {
        const at = (k: number) =>
          p[a + k] + ((p[b + k] - p[a + k]) * u + (p[c + k] - p[a + k]) * v) / n
        const [x, y, z] = [at(0), at(1), at(2)]
        const g = ground.at(x, z)
        if (y > g + 0.35) walls.add(cell(x, z))
      }
  }

/** Every pair of numbers in the game's files that could be a place, such as where a mission parks a car. */
const named: [number, number][] = []
for await (const f of new Bun.Glob('src/game/**/*.ts').scan('.'))
  for (const m of (await Bun.file(f).text()).matchAll(
    /(?:x:\s*)?(-?\d{2,5}(?:\.\d+)?),\s*(?:z:\s*)?(-?\d{2,5}(?:\.\d+)?)(?![\d.])/g
  ))
    named.push([+m[1], +m[2]])

/** Metres to the edge of the nearest road, path, or track. */
const gap = (x: number, z: number) => {
  const r = w.nearestRoad(x, z, 14, () => true)
  return r ? r.d - w.edgeWidth[r.edge] / 2 : 14
}

const out: Light[] = []
const failed: string[] = []
for (const p of night.places()) {
  if (night.at(p.x, p.z) >= LIT) continue
  let best: Light | null = null
  let score = 1e9
  for (let ring = 4.5; ring <= 9; ring += 0.75)
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2
      const [x, z] = [p.x + Math.sin(a) * ring, p.z + Math.cos(a) * ring]
      const g = gap(x, z)
      if (g < 0.6 || w.shoreAt(x, z) < 1.2 || walls.has(cell(x, z))) continue
      if (
        [0, 1, 2, 3].some(q =>
          built.blocked(x + Math.sin(q * 1.571) * 0.5, z + Math.cos(q * 1.571) * 0.5)
        )
      )
        continue
      if (onLandmark(x, z) && !onLandmark(p.x, p.z)) continue
      if (Math.abs(ground.at(x, z) - ground.at(p.x, p.z)) > 2.5) continue
      if (named.some(([a, b]) => Math.hypot(a - x, b - z) < 3.5)) continue
      if (night.places().some(o => Math.hypot(o.x - x, o.z - z) < 3.5)) continue
      // A lamp belongs at the edge of a road.
      const cost = ring + Math.min(g, 6) * 0.8
      if (cost < score) {
        score = cost
        best = [+x.toFixed(1), +z.toFixed(1), +(a + Math.PI).toFixed(2)]
      }
    }
  if (!best) {
    failed.push(`${p.id} at ${p.x}, ${p.z}`)
    continue
  }
  out.push(best)
  night.add(best)
}
await Bun.write(
  'src/world/lights.ts',
  `/** A street lamp that lights one place of the game: x, z, and the heading it leans towards. */
export type Light = readonly [x: number, z: number, heading: number]

/** Written by tools/light_places.ts. Don't edit by hand. */
export const LIGHTS: readonly Light[] = [
${out.map(l => `  [${l.join(', ')}]`).join(',\n')}
]
`
)
console.log(`${out.length} lamps written.`)
if (failed.length) console.log(`No free ground for a lamp near:\n${failed.join('\n')}`)
