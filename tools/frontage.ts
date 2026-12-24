/**
 * Measures how much of each main road of the newer city has something standing beside it.
 * A stretch counts as built when a house, wall, shop, or yard stands within 25 m of the road edge.
 *
 * Usage: bun tools/frontage.ts [--gaps] [--bare]
 * --bare measures the map without the plots that tools/fill_plots.ts fills.
 * --gaps also lists the longest empty stretches with the reason they stay empty.
 */
import { COVER, inOldCity, ROAD, World } from '../src/world/data'
import { Ground } from '../src/world/ground'
import { onLandmark } from '../src/world/landmarks/clear'
import { MeshBuilder } from '../src/world/mesh'
import { Occupancy } from '../src/world/occupancy'
import { Street } from '../src/world/street'
import { Solid, Tiler } from '../src/world/tile'

const REACH = 25
const STEP = 5

/** The city box measured here, clear of the villages and the airport. */
const CITY = { x0: -2800, x1: 6800, z0: -4600, z1: 2700 }

/** Unnamed stretches of the highway through the city count under one name. */
const nameOf = (w: World, e: number) => w.h.names[w.edgeName[e]] || CLASS[w.edgeClass[e]]
const CLASS = ['(highway)', '(primary)', '(secondary)', '(tertiary)']

const raw = Bun.gunzipSync(new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer()))
const w = new World(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
)
w.bare = process.argv.includes('--bare')
const ground = new Ground(w)
const built = new Occupancy(w)
const tiler = new Tiler(w)
const gap = (x: number, z: number) =>
  (tiler as unknown as { roadGap(x: number, z: number): number }).roadGap(x, z)

/** Cells of 1 m that a wall, shop, or yard covers. */
const walls = new Set<number>()
const key = (x: number, z: number) => Math.round(z) * 65536 + Math.round(x)
class Footprint extends Solid {
  override box(...[x, , z, hx, h, hz, dx, dz]: Parameters<Solid['box']>) {
    if (Math.max(hx, hz) < 1.5 || h < 1) return
    for (let u = -hx; u <= hx; u += 0.7)
      for (let v = -hz; v <= hz + 0.01; v += Math.max(0.3, hz))
        walls.add(key(x + dx * u - dz * v, z + dz * u + dx * v))
  }
}
const done = new Set<number>()
function dress(x: number, z: number) {
  const [tx, tz] = w.tileOf(x, z)
  const k = tz * 4096 + tx
  if (done.has(k)) return
  done.add(k)
  built.warm(tx, tz)
  const [ox, oz] = [w.h.x0 + tx * 256, w.h.z0 + tz * 256]
  new Street(w, ground, built, gap).dress(
    {
      m: new MeshBuilder(ox, oz),
      solid: new Footprint(),
      lamps: [],
      within: (a, b) => a >= ox && a < ox + 256 && b >= oz && b < oz + 256
    },
    ox,
    oz
  )
}

interface Row {
  all: number
  full: number
  house: number
}
const rows = new Map<string, Row>()
/** Frontage on ground that the map calls built up, without shores, hills, parks, and fields. */
const town: Row = { all: 0, full: 0, house: 0 }
const TOWN: number[] = [COVER.urban, COVER.suburb, COVER.paved]
const gaps: { name: string; l: number; x: number; z: number; side: number; why: string }[] = []
const o = { x: 0, z: 0, dx: 0, dz: 0 }

/** Why nothing stands beside an empty spot. */
function reason(x: number, z: number, nx: number, nz: number) {
  let wet = false
  let mark = false
  let road = 0
  const cover = w.coverAt(x + nx * 12, z + nz * 12)
  for (let d = 2; d < REACH; d += 2) {
    const [px, pz] = [x + nx * d, z + nz * d]
    wet ||= w.shoreAt(px, pz) < 3
    mark ||= onLandmark(px, pz)
    if (gap(px, pz) < 2) road++
  }
  if (wet) return 'water'
  if (mark) return 'landmark'
  if (road > 4) return 'road'
  return Object.keys(COVER).find(k => COVER[k as keyof typeof COVER] === cover) ?? '?'
}

for (let e = 0; e < w.edgeClass.length; e++) {
  if (
    w.edgeClass[e] > ROAD.tertiary &&
    !(w.edgeClass[e] === ROAD.street && w.h.names[w.edgeName[e]])
  )
    continue
  if (w.deck[e]) continue
  const name = nameOf(w, e)
  const hw = w.edgeWidth[e] / 2
  for (const side of w.edgeFlags[e] & 1 ? [-1] : [-1, 1]) {
    let run: { n: number; x: number; z: number; why: Record<string, number> } | null = null
    const close = () => {
      if (run && run.n * STEP >= 40)
        gaps.push({
          name,
          l: run.n * STEP,
          x: Math.round(run.x),
          z: Math.round(run.z),
          side,
          why: Object.entries(run.why)
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => `${k} ${v}`)
            .join(', ')
        })
      run = null
    }
    for (let s = STEP / 2; s < w.edgeLen[e]; s += STEP) {
      w.along(e, s, o)
      if (o.x < CITY.x0 || o.x > CITY.x1 || o.z < CITY.z0 || o.z > CITY.z1 || inOldCity(o.x, o.z))
        continue
      const [nx, nz] = [-o.dz * side, o.dx * side]
      const [x, z] = [o.x + nx * hw, o.z + nz * hw]
      // The mouth of a side road is not frontage.
      if (gap(x + nx * 2, z + nz * 2) < 0.5) continue
      dress(x, z)
      dress(x + nx * REACH, z + nz * REACH)
      const row = rows.get(name) ?? { all: 0, full: 0, house: 0 }
      rows.set(name, row)
      row.all++
      const city =
        TOWN.includes(w.coverAt(x + nx * 12, z + nz * 12)) &&
        w.shoreAt(x + nx * 25, z + nz * 25) > 25
      if (city) town.all++
      let hit = ''
      for (let d = 0.5; d <= REACH && !hit; d += 0.5) {
        const [px, pz] = [x + nx * d, z + nz * d]
        if (built.at(px, pz)) hit = 'house'
        else if (walls.has(key(px, pz))) hit = 'wall'
      }
      if (hit) {
        row.full++
        if (hit === 'house') row.house++
        if (city) town.full++
        if (city && hit === 'house') town.house++
        close()
      } else {
        run ??= { n: 0, x: 0, z: 0, why: {} }
        run.n++
        run.x += (x - run.x) / run.n
        run.z += (z - run.z) / run.n
        const why = reason(x, z, nx, nz)
        run.why[why] = (run.why[why] ?? 0) + 1
      }
    }
    close()
  }
}

const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`.padStart(4)
const total = { all: 0, full: 0, house: 0 }

console.log(`${'road'.padEnd(30)}   metres  built  house first`)
for (const [name, r] of [...rows].sort((a, b) => b[1].all - a[1].all)) {
  total.all += r.all
  total.full += r.full
  total.house += r.house
  if (r.all * STEP >= 300)
    console.log(
      `${name.padEnd(30)} ${String(r.all * STEP).padStart(8)}  ${pct(r.full, r.all)}   ${pct(r.house, r.all)}`
    )
}
console.log(
  `all ${total.all * STEP} m: built ${pct(total.full, total.all)}, house ${pct(total.house, total.all)}`
)
console.log(
  `built-up ground ${town.all * STEP} m: built ${pct(town.full, town.all)}, house ${pct(town.house, town.all)}`
)
const why: Record<string, number> = {}
for (const g of gaps) {
  const k = g.why.split(' ')[0]
  why[k] = (why[k] ?? 0) + g.l
}
console.log('metres of gaps over 40 m by main reason', why)
if (process.argv.includes('--gaps'))
  for (const g of gaps.sort((a, b) => b.l - a.l).slice(0, 400))
    console.log(`${g.l} m  ${g.name}  ${g.x}, ${g.z}  side ${g.side}  ${g.why}`)
