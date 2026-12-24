import { beforeAll, expect, test } from 'bun:test'
import { JOBS } from '../game/activities/jobs.data'
import { RACES } from '../game/activities/races.data'
import { STRANGERS } from '../game/activities/tales'
import { GATE, SITE } from '../game/missions/site'
import { STORY } from '../game/missions/story'
import { ROAD, World } from './data'
import { onLandmark, onYard } from './landmarks/clear'
import { inside, Occupancy } from './occupancy'
import { type Plot, plotCorners, unpackPlots } from './plot'
import { PLOTS } from './plots'

let w: World
let plots: Plot[]

beforeAll(async () => {
  const raw = Bun.gunzipSync(await Bun.file('public/world/udaipur.bin').bytes())
  w = new World(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
  plots = unpackPlots(PLOTS, w)
})

/** Points along the outline, a metre or two apart. */
function* rim(p: Plot) {
  const c = plotCorners(p)
  for (let i = 0; i < 4; i++) {
    const [a, b] = [c[i], c[(i + 1) % 4]]
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5)
    for (let k = 0; k < n; k++)
      yield [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n] as const
  }
}

test('no filled plot stands on a road, path, track, landmark, or mapped house', () => {
  w.bare = true
  const built = new Occupancy(w)
  const bad: string[] = []
  for (const p of plots) {
    built.warm(...w.tileOf(p.x, p.z))
    for (const [x, z] of rim(p)) {
      const road = w.nearestRoad(x, z, 16, e => w.edgeClass[e] <= ROAD.rail)
      const why =
        road && road.d - w.edgeWidth[road.edge] / 2 < 0.9
          ? 'road'
          : onLandmark(x, z)
            ? 'landmark'
            : built.at(x, z)
              ? 'house'
              : ''
      if (why) {
        bad.push(`${why} at ${x.toFixed(1)}, ${z.toFixed(1)}`)
        break
      }
    }
  }
  expect(plots.length).toBeGreaterThan(5000)
  expect(bad).toEqual([])
})

test('no filled plot covers a mission, race, job, or stranger', () => {
  const places = [
    ...STORY.map(m => [m.x, m.z]),
    ...STRANGERS.map(s => [s.x, s.z]),
    ...RACES.flatMap(r => [[r.x, r.z], ...r.stops]),
    ...JOBS.map(j => [j.x, j.z])
  ]
  const hit = places.filter(([x, z]) =>
    plots.some(
      p =>
        Math.hypot(p.x - x, p.z - z) < 45 &&
        inside(x, z, plotCorners({ ...p, width: p.width + 4, depth: p.depth + 4 }))
    )
  )
  expect(hit).toEqual([])
  // Rocky's yard goes up only while its missions run, so no other check knows about it.
  const yard = plots.filter(
    p => p.x > SITE.x - 30 && p.x < GATE.x + 34 && Math.abs(p.z - SITE.z) < 30
  )
  expect(yard).toEqual([])
  for (const q of [SITE, GATE]) expect(onYard(q.x, q.z)).toBe(true)
})
