/**
 * Fills the empty plots beside the main roads of the newer city, and writes them to src/world/plots.ts.
 * The satellite outlines miss many buildings there. Each gap gets what its area would hold: a row of shops,
 * a colony house behind a gate, flats, a workshop, a school, or a half-built frame. Some plots stay walled and empty.
 *
 * Fields, hills, parks, shores, and ground far from other buildings stay open. A plot keeps off roads, paths,
 * tracks, doors, landmarks, and every coordinate that the game's own files name.
 *
 * Usage: bun tools/fill_plots.ts
 * Run it again after a map build, or after you add a place to the game beside a main road.
 */
import { BUILDING, COVER, inOldCity, type Point, ROAD, USE, World, ZONE } from '../src/world/data'
import { Ground } from '../src/world/ground'
import { onLandmark, onYard } from '../src/world/landmarks/clear'
import { inside, Occupancy } from '../src/world/occupancy'
import { type Plot, packPlots, plotCorners } from '../src/world/plot'
import { pick, random } from '../src/world/rand'
import { Street } from '../src/world/street'

/** The city as far as its built-up edge, clear of the airport and the villages. */
const CITY = { x0: -2800, x1: 6800, z0: -4600, z1: 2700 }

const raw = Bun.gunzipSync(new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer()))
const w = new World(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
)
w.bare = true
const ground = new Ground(w)
const built = new Occupancy(w)

/** Metres of clear ground that each class of road keeps beside it. */
const CLEAR = [3.2, 3.2, 3.2, 2.8, 2, 1.6, 1.4, 1.2, 7]

/** Metres by which a point misses the clear strip of the nearest road, negative inside it. */
function room(x: number, z: number) {
  const s = w.segmentsNear(x, z)
  let best = 1e9
  for (let i = 0; i < s.length; i += 2) {
    const e = s[i]
    const p = s[i + 1] * 2
    const [ax, az, bx, bz] = [w.pts[p], w.pts[p + 1], w.pts[p + 2], w.pts[p + 3]]
    const [dx, dz] = [bx - ax, bz - az]
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))
    )
    best = Math.min(
      best,
      Math.hypot(x - ax - dx * t, z - az - dz * t) - w.edgeWidth[e] / 2 - CLEAR[w.edgeClass[e]]
    )
  }
  return best
}

// ---------------------------------------------------------------- ground that stays free
const cell = (x: number, z: number) => Math.round(z) * 65536 + Math.round(x)
const kept = new Set<number>()
const keep = (x: number, z: number, r: number) => {
  for (let i = -r; i <= r; i++)
    for (let j = -r; j <= r; j++) if (i * i + j * j <= r * r) kept.add(cell(x + i, z + j))
}

// Every pair of numbers in the game's files that could be a place in the city is taken for one.
for await (const f of new Bun.Glob('src/{game,world}/**/*.ts').scan('.')) {
  if (/plots\.ts|houses\.ts|lakerow\.ts|clear\.ts|\.test\.ts/.test(f)) continue
  const text = await Bun.file(f).text()
  // Missions and side jobs need room around their places for people and vehicles.
  for (const m of text.matchAll(
    /(?:x:\s*)?(-?\d{2,4}(?:\.\d+)?),\s*(?:z:\s*)?(-?\d{2,4}(?:\.\d+)?)(?![\d.])/g
  ))
    keep(+m[1], +m[2], /missions|activities/.test(f) ? 15 : 9)
}
for (const p of w.h.tanks) keep(p[0], p[1], 7)
for (const l of w.h.lines) for (const p of l) keep(p[0], p[1], 6)
for (const p of w.places)
  if (/^(tourism=(att|art|mus|view)|historic|leisure|amenity=(place_of|bus|foun))/.test(p.kind))
    keep(p.x, p.z, 9)
// Filling stations stand on the clear spot nearest to their place on the map.
for (const s of (new Street(w, ground, built, room) as unknown as { fuel(): Plot[] }).fuel())
  keep(s.x, s.z, 15)

// The way from each door to the road stays open, and the houses within 120 m are counted.
const DENSE = 40
const dense = new Map<number, { n: number; works: number; villas: number }>()
const block = (x: number, z: number) => Math.floor(z / DENSE) * 65536 + Math.floor(x / DENSE)
for (let tx = 0; tx < w.h.nx; tx++)
  for (let tz = 0; tz < w.h.nz; tz++) {
    const [ox, oz] = [w.h.x0 + tx * 256, w.h.z0 + tz * 256]
    if (ox < CITY.x0 - 512 || ox > CITY.x1 + 256 || oz < CITY.z0 - 512 || oz > CITY.z1 + 256)
      continue
    for (const b of built.list(tx, tz)) {
      const [x, z] = b.pts[0]
      const k = block(x, z)
      const c = dense.get(k) ?? { n: 0, works: 0, villas: 0 }
      dense.set(k, c)
      c.n++
      if (b.zone === ZONE.industry) c.works++
      if (b.zone === ZONE.villas) c.villas++
      if (b.front >= b.pts.length || b.setback < 1.5) continue
      const [a, d] = [b.pts[b.front], b.pts[(b.front + 1) % b.pts.length]]
      const l = Math.hypot(d[0] - a[0], d[1] - a[1]) || 1
      const [nx, nz] = [(d[1] - a[1]) / l, -(d[0] - a[0]) / l]
      for (let v = 0; v < b.setback; v += 0.7)
        for (let u = -2; u <= 2; u += 0.7)
          kept.add(cell((a[0] + d[0]) / 2 + nx * v - nz * u, (a[1] + d[1]) / 2 + nz * v + nx * u))
    }
  }

function around(x: number, z: number) {
  const o = { n: 0, works: 0, villas: 0 }
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const c = dense.get(block(x + i * DENSE, z + j * DENSE))
      if (!c) continue
      o.n += c.n
      o.works += c.works
      o.villas += c.villas
    }
  return o
}

/** Houses within about 140 m that make a place part of the city, by its ground. Ground left out stays open. */
const TOWN: Partial<Record<number, number>> = {
  [COVER.urban]: 8,
  [COVER.suburb]: 12,
  [COVER.paved]: 8,
  [COVER.earth]: 24,
  [COVER.farm]: 30,
  [COVER.sand]: 30
}

// ---------------------------------------------------------------- plots
interface Kind {
  type: number
  /** Narrowest, widest, deepest, and shallowest it is built, in metres. */
  size: readonly [number, number, number, number]
  floors: readonly number[]
  /** Metres from the road edge to its front wall. */
  back: number
  use?: number
  /** Metres from its front to the wall that closes its yard. */
  yard?: number
}

const KINDS = {
  shops: { type: BUILDING.shop, size: [5, 9, 13, 5], floors: [1, 2, 2, 2, 3, 3, 4], back: 3.7 },
  showroom: { type: BUILDING.office, size: [11, 17, 15, 9], floors: [2, 3, 3, 4, 5], back: 5.5 },
  market: { type: BUILDING.shop, size: [13, 20, 14, 8], floors: [2, 3, 3, 4], back: 4.5 },
  home: { type: BUILDING.house, size: [8, 13, 13, 7], floors: [1, 2, 2, 2, 3], back: 8, yard: 4.4 },
  /** A house on a plot too shallow for a yard. */
  row: { type: BUILDING.house, size: [6, 10, 12, 5.5], floors: [1, 2, 2, 3], back: 3.9, yard: 1 },
  flats: { type: BUILDING.apartment, size: [14, 20, 16, 10], floors: [4, 4, 5, 6], back: 6 },
  works: { type: BUILDING.industrial, size: [12, 20, 18, 9], floors: [1, 2], back: 7 },
  school: {
    type: BUILDING.institution,
    size: [28, 40, 13, 10],
    floors: [2, 3],
    back: 15,
    use: USE.school,
    yard: 11.5
  },
  frame: { type: BUILDING.frame, size: [8, 14, 13, 7], floors: [2, 3, 3, 4], back: 5 }
} as const satisfies Record<string, Kind>
type Use = keyof typeof KINDS | 'open'

/** What fills a stretch, by its road and its area. A larger share comes up more often. */
const MIX: Record<
  'main' | 'side' | 'colony' | 'lane' | 'works',
  readonly (readonly [Use, number])[]
> = {
  main: [
    ['shops', 46],
    ['market', 16],
    ['showroom', 9],
    ['home', 7],
    ['flats', 6],
    ['works', 3],
    ['frame', 4],
    ['open', 9]
  ],
  side: [
    ['shops', 33],
    ['market', 8],
    ['home', 34],
    ['flats', 6],
    ['works', 2],
    ['frame', 5],
    ['open', 12]
  ],
  colony: [
    ['shops', 18],
    ['home', 56],
    ['flats', 6],
    ['frame', 6],
    ['open', 14]
  ],
  // A street without a name: homes, a corner shop, and plots that still wait for their owners.
  lane: [
    ['home', 58],
    ['shops', 6],
    ['flats', 5],
    ['frame', 7],
    ['open', 24]
  ],
  works: [
    ['shops', 24],
    ['market', 6],
    ['works', 46],
    ['frame', 4],
    ['open', 20]
  ]
}
/** What a plot holds when the first choice doesn't fit. */
const NEXT: Record<Exclude<Use, 'open'>, readonly Exclude<Use, 'open'>[]> = {
  shops: ['row'],
  market: ['shops'],
  showroom: ['market', 'shops'],
  home: ['row'],
  row: [],
  flats: ['frame', 'shops'],
  works: ['shops'],
  school: ['home', 'shops'],
  frame: ['row']
}
function choose(list: (typeof MIX)['main'], r: number): Use {
  let k = r * list.reduce((s, [, n]) => s + n, 0)
  for (const [use, n] of list) {
    k -= n
    if (k < 0) return use
  }
  return list[0][0]
}

const plots: Plot[] = []
const near = new Map<number, Plot[]>()
const AREA = 48
const area = (x: number, z: number) => Math.floor(z / AREA) * 65536 + Math.floor(x / AREA)

/** True when two plots overlap. Plots that share a wall don't. */
function meets(p: Plot, q: Plot) {
  if (Math.hypot(p.x - q.x, p.z - q.z) > (p.width + p.depth + q.width + q.depth) / 2) return false
  const [a, b] = [plotCorners(p), plotCorners(q)]
  for (const t of [p.turn, q.turn])
    for (const h of [t, t + Math.PI / 2]) {
      const [nx, nz] = [Math.sin(h), Math.cos(h)]
      const span = (c: readonly Point[]) => {
        const d = c.map(([x, z]) => x * nx + z * nz)
        return [Math.min(...d), Math.max(...d)]
      }
      const [a0, a1] = span(a)
      const [b0, b1] = span(b)
      if (a1 < b0 + 0.08 || b1 < a0 + 0.08) return false
    }
  return true
}

/** The same for streets without a name and for second rows. Only ground that the map calls town counts. */
const CLOSE: Partial<Record<number, number>> = {
  [COVER.urban]: 22,
  [COVER.suburb]: 40,
  [COVER.paved]: 22
}

/** True where the ground under a plot is free, level, and part of the city. close asks for more houses around. */
function free(p: Plot, back: number, close = false) {
  const pts = plotCorners(p)
  const wide = plotCorners({ ...p, width: p.width + 0.7, depth: p.depth + 0.7 })
  let low = 1e9
  let high = -1e9
  const [nx, nz] = [Math.sin(p.turn), Math.cos(p.turn)]
  const hd = p.depth / 2
  const c = w.coverAt(p.x, p.z)
  const need = close ? CLOSE[c] : TOWN[c]
  if (need === undefined || around(p.x, p.z).n < need) return false
  // Most places fail at a corner or on another plot, so these cheap questions come first.
  for (const [x, z] of pts)
    if (kept.has(cell(x, z)) || built.at(x, z) || room(x, z) < 0) return false
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const q of near.get(area(p.x + i * AREA, p.z + j * AREA)) ?? [])
        if (meets(p, q)) return false
  // The yard in front must be free as well, apart from the strip that the road keeps.
  const nu = Math.ceil((p.width + 0.7) / 0.8)
  for (let v = -hd - 0.9; v <= hd + Math.max(0, back - 3.6); v += 0.8)
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu - 0.5) * (p.width + 0.7)
      const x = p.x + nx * v - nz * u
      const z = p.z + nz * v + nx * u
      if (
        kept.has(cell(x, z)) ||
        built.at(x, z) ||
        onLandmark(x, z) ||
        onYard(x, z) ||
        room(x, z) < 0
      )
        return false
    }
  for (let i = 0; i < 4; i++) {
    const [a, b] = [wide[i], wide[(i + 1) % 4]]
    for (let k = 0; k < 1; k += 0.03)
      if (built.at(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k)) return false
  }
  for (const [x, z] of [...pts, [p.x, p.z] as Point]) {
    if (TOWN[w.coverAt(x, z)] === undefined || w.shoreAt(x, z) < 25) return false
    const [tx, tz] = w.tileOf(x, z)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const b of built.list(tx + i, tz + j))
          if (Math.abs(b.pts[0][0] - x) < 60 && b.pts.some(q => inside(q[0], q[1], wide)))
            return false
    const y = ground.at(x, z)
    low = Math.min(low, y)
    high = Math.max(high, y)
  }
  return high - low <= 2.4
}

const o = { x: 0, z: 0, dx: 0, dz: 0 }
const named = (e: number) => !!w.h.names[w.edgeName[e]]
const order = [...w.edgeClass.keys()]
  .filter(e => {
    const c = w.edgeClass[e]
    return !w.deck[e] && (c <= ROAD.street || (c <= ROAD.service && named(e)))
  })
  // Main roads choose first, then named streets, then the rest.
  .sort((a, b) => w.edgeClass[a] - w.edgeClass[b] || Number(named(b)) - Number(named(a)) || a - b)

/** The last school on each kilometre square, so that no road has two in sight of each other. */
const schools: Point[] = []

for (const e of order) {
  const cls = w.edgeClass[e]
  const len = w.edgeLen[e]
  const hw = w.edgeWidth[e] / 2
  const lane = cls === ROAD.street && !named(e)
  for (const side of [-1, 1]) {
    const r = random(e * 613 + side)
    let use: Use = 'open'
    let until = -1
    let zone: number = ZONE.city
    let paint = 0
    for (let s = 2; s < len - 2; ) {
      w.along(e, s, o)
      if (o.x < CITY.x0 || o.x > CITY.x1 || o.z < CITY.z0 || o.z > CITY.z1 || inOldCity(o.x, o.z)) {
        s += 10
        continue
      }
      if (lane && CLOSE[w.coverAt(o.x, o.z)] === undefined) {
        s += 10
        continue
      }
      // The strip between two carriageways stays clear.
      if (side > 0 && w.edgeFlags[e] & 1) {
        const [x, z] = [o.x - o.dz * (hw + 12), o.z + o.dx * (hw + 12)]
        const q = w.nearestRoad(x, z, 26, k => k !== e && w.edgeClass[k] === cls)
        if (q && q.d < 26 && Math.abs(q.dx * o.dx + q.dz * o.dz) > 0.9) {
          s += 6
          continue
        }
      }
      // One owner, trade, or builder takes 20 to 60 m, as real roads change block by block.
      if (s >= until) {
        until = s + 20 + r() * 40
        const n = around(o.x, o.z)
        zone = n.villas > n.n / 2 ? ZONE.villas : cls <= ROAD.tertiary ? ZONE.city : ZONE.sector
        const mix =
          n.works > n.n * 0.12
            ? 'works'
            : cls <= ROAD.secondary
              ? 'main'
              : cls === ROAD.tertiary
                ? 'side'
                : lane
                  ? 'lane'
                  : 'colony'
        use = choose(MIX[mix], r())
        paint = Math.floor(r() * 256)
        if (
          cls >= ROAD.secondary &&
          r() < 0.05 &&
          schools.every(q => Math.hypot(q[0] - o.x, q[1] - o.z) > 900)
        )
          use = 'school'
        if (use === 'open') {
          s += 12 + r() * 14
          until = s
          continue
        }
      }
      if (use === 'open') break
      // The kind that suits the block comes first. A narrow or shallow gap takes a small shop.
      let done = false
      for (const kind of [use, ...NEXT[use]]) {
        const k: Kind = KINDS[kind]
        const [w0, w1, d1, d0] = k.size
        const wide = w0 + r() * (w1 - w0)
        const deep = d0 + (d1 - d0) * (0.5 + r() * 0.5)
        const floors = pick(k.floors, r())
        const slack = r() * 0.5
        for (const width of [wide, w0]) {
          for (let depth = deep; depth >= d0 && !done; depth -= 1.5) {
            w.along(e, Math.min(len, s + width / 2), o)
            const out = hw + k.back + slack + depth / 2
            const p: Plot = {
              type: k.type,
              floors,
              zone: k.type === BUILDING.industrial ? ZONE.industry : zone,
              use: k.use ?? USE.none,
              setback: k.yard ?? k.back + slack,
              x: o.x - o.dz * out * side,
              z: o.z + o.dx * out * side,
              // The front looks back at the road.
              turn: Math.atan2(o.dz * side, -o.dx * side),
              width,
              depth,
              seed: kind === 'shops' ? Math.floor(r() * 256) : (paint + Math.floor(s)) & 255
            }
            if (!free(p, k.back + slack, lane)) continue
            plots.push(p)
            const a = near.get(area(p.x, p.z))
            if (a) a.push(p)
            else near.set(area(p.x, p.z), [p])
            if (kind === 'school') schools.push([p.x, p.z])
            // Shops share their walls. A house keeps a passage beside it.
            s +=
              width +
              (kind === 'shops' ? 0 : kind === 'market' || kind === 'showroom' ? 0.3 : 1.2 + r())
            if (kind === 'school') until = s
            done = true
          }
          if (done) break
        }
        if (done) break
      }
      if (!done) s += lane ? 2.5 : 1
    }
  }
}

// Homes fill the open land behind the first row, with their backs to it. A passage of 2 m stays between them.
const first = plots.length
for (const q of plots.slice()) {
  const r = random(Math.round(q.x * 31 + q.z * 17))
  if (r() < 0.65) continue
  const [nx, nz] = [Math.sin(q.turn), Math.cos(q.turn)]
  const width = Math.max(7, Math.min(12, q.width - r()))
  for (const depth of [11, 9, 7.5]) {
    const out = q.depth / 2 + 2 + depth / 2
    const p: Plot = {
      type: BUILDING.house,
      floors: pick([1, 2, 2, 3], r()),
      zone: q.zone === ZONE.industry ? ZONE.sector : q.zone,
      use: USE.none,
      setback: 1,
      x: q.x - nx * out,
      z: q.z - nz * out,
      turn: q.turn + Math.PI,
      width,
      depth,
      seed: Math.floor(r() * 256)
    }
    if (!free(p, 4.6, true)) continue
    plots.push(p)
    const a = near.get(area(p.x, p.z))
    if (a) a.push(p)
    else near.set(area(p.x, p.z), [p])
    break
  }
}
console.log(`${plots.length - first} of them stand in a second row`)

const count: Record<string, number> = {}
for (const p of plots) {
  const n = Object.keys(BUILDING).find(k => BUILDING[k as keyof typeof BUILDING] === p.type) ?? '?'
  count[n] = (count[n] ?? 0) + 1
}
await Bun.write('src/world/plots.ts', packPlots(plots, w))
console.log(
  `${plots.length} plots`,
  count,
  `${(await Bun.file('src/world/plots.ts').arrayBuffer()).byteLength} bytes`
)
