/** Paints map tiles off the main thread. worldMap.ts sends requests and caches the images. */
import { COVER, ROAD, World } from '../world/data'
import { type MapMessage, MPP, type Theme, TILE, type TileJob } from './mapTiles'

type Rgb = [number, number, number]

interface Style {
  cover: Rgb[]
  old: Rgb
  oldLine: string
  water: Rgb
  deep: Rgb
  ripple: Rgb
  /** Strength of hill shading and of contour ink. */
  shade: number
  contour: number
  grain: number
  casing: string
  building: string
  buildingEdge: string
  roads: string[]
  rail: string
  tree: [string, string]
  furrow: string
  landmark: string
  runway: string
  apron: string
}

const hex = (h: string): Rgb => [
  Number.parseInt(h.slice(1, 3), 16),
  Number.parseInt(h.slice(3, 5), 16),
  Number.parseInt(h.slice(5, 7), 16)
]

/** Fills the cover table in the order of the COVER constants. */
const covers = (c: Record<keyof typeof COVER, string>) => {
  const out: Rgb[] = []
  for (const k in COVER) out[COVER[k as keyof typeof COVER]] = hex(c[k as keyof typeof COVER])
  return out
}

const STYLES: Record<Theme, Style> = {
  atlas: {
    cover: covers({
      earth: '#dcae5c',
      urban: '#ecc9a0',
      park: '#7fa552',
      farm: '#c9b24f',
      forest: '#4d8a5a',
      scrub: '#b9a452',
      rock: '#c98a74',
      water: '#2b5fa8',
      sand: '#ecca86',
      airfield: '#a7ad5c',
      suburb: '#e4b87c',
      paved: '#dcc3a8',
      river: '#3f7fb8'
    }),
    old: hex('#ffe9cf'),
    oldLine: '#c8321f',
    water: hex('#2a62ad'),
    deep: hex('#183a83'),
    ripple: hex('#a9d3ee'),
    shade: 1,
    contour: 0.16,
    grain: 7,
    casing: '#8a4a34',
    building: '#d79a72',
    buildingEdge: '#a8623f',
    roads: ['#ffb521', '#ffc94d', '#ffe08a', '#fff4d8', '#fff7e6', '#fff1da', '#9a4a34', '#a9683c'],
    rail: '#3a2140',
    tree: ['#2c6446', '#73ab5c'],
    furrow: 'rgba(120,96,28,.34)',
    landmark: '#ef9a4c',
    runway: '#4b4360',
    apron: '#b9a596'
  },
  glass: {
    cover: covers({
      earth: '#39406b',
      urban: '#454a78',
      park: '#2f7a5c',
      farm: '#4a5262',
      forest: '#22604f',
      scrub: '#3f4d62',
      rock: '#524770',
      water: '#0f9aa8',
      sand: '#5d5a72',
      airfield: '#3d5f62',
      suburb: '#40456f',
      paved: '#50557f',
      river: '#1590a3'
    }),
    old: hex('#7a3d63'),
    oldLine: '#ff9d6e',
    water: hex('#12a0ad'),
    deep: hex('#0a6f8c'),
    ripple: hex('#8ff0e4'),
    shade: 0.55,
    contour: 0.06,
    grain: 3,
    casing: '#171a3f',
    building: 'rgba(16,18,52,.38)',
    buildingEdge: 'rgba(16,18,52,0)',
    roads: ['#ffc23d', '#ffd67c', '#fff0cf', '#f6ead6', '#d9d3dc', '#b5b2c9', '#8f8bb0', '#8f8bb0'],
    rail: '#0d0f2b',
    tree: ['#1b4f43', '#2f8060'],
    furrow: 'rgba(0,0,0,0)',
    landmark: '#d9834f',
    runway: '#1c1f47',
    apron: '#5a5f88'
  }
}

let world: World
let box: Float32Array
let old: Float32Array
const OLD_CELL = 32

/** Repeatable noise in 0 to 1 for a pair of whole numbers. */
function hash(x: number, y: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function noise(x: number, y: number) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const u = fx * fx * (3 - 2 * fx)
  const v = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy)
  const b = hash(ix + 1, iy)
  const c = hash(ix, iy + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + hash(ix + 1, iy + 1)) * u * v
}

/** Builds edge bounds and a smooth density field of old-city houses. */
function prepare(w: World) {
  box = new Float32Array(w.h.edges * 4)
  for (let i = 0; i < w.h.edges; i++) {
    let x0 = 1e9
    let z0 = 1e9
    let x1 = -1e9
    let z1 = -1e9
    for (let p = w.edgeStart[i]; p < w.edgeStart[i + 1]; p++) {
      x0 = Math.min(x0, w.pts[p * 2])
      x1 = Math.max(x1, w.pts[p * 2])
      z0 = Math.min(z0, w.pts[p * 2 + 1])
      z1 = Math.max(z1, w.pts[p * 2 + 1])
    }
    box.set([x0, z0, x1, z1], i * 4)
  }
  let field = new Float32Array(w.hw * w.hh)
  for (let tz = 0; tz < w.h.nz; tz++)
    for (let tx = 0; tx < w.h.nx; tx++)
      for (const b of w.buildings(tx, tz))
        if (b.type <= 2) {
          const [x, z] = b.pts[0]
          const c = Math.round((z - w.h.z0) / OLD_CELL) * w.hw + Math.round((x - w.h.x0) / OLD_CELL)
          field[c] += 1
        }
  for (let pass = 0; pass < 3; pass++) {
    const next = new Float32Array(field.length)
    for (let i = w.hw + 1; i < field.length - w.hw - 1; i++)
      next[i] =
        (field[i] * 2 +
          field[i - 1] +
          field[i + 1] +
          field[i - w.hw] +
          field[i + w.hw] +
          field[i - w.hw - 1] +
          field[i + w.hw + 1]) /
        8
    field = next
  }
  old = field
}

function oldAt(x: number, z: number) {
  const fx = (x - world.h.x0) / OLD_CELL
  const fz = (z - world.h.z0) / OLD_CELL
  const ix = Math.max(0, Math.min(world.hw - 2, Math.floor(fx)))
  const iz = Math.max(0, Math.min(world.hh - 2, Math.floor(fz)))
  const tx = fx - ix
  const tz = fz - iz
  const i = iz * world.hw + ix
  return (
    (old[i] * (1 - tx) + old[i + 1] * tx) * (1 - tz) +
    (old[i + world.hw] * (1 - tx) + old[i + world.hw + 1] * tx) * tz
  )
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Land, water, hill shading, contours, and grain, one pixel at a time. */
function paintGround(img: ImageData, s: Style, x0: number, z0: number, mpp: number) {
  // Slow fields are sampled every fourth pixel and interpolated in between.
  const n = TILE / 4 + 2
  const row = n + 1
  const step = mpp * 4
  const field = () => new Float32Array(row * row)
  const height = field()
  const wobX = field()
  const wobZ = field()
  const fine = field()
  const pool = field()
  const dense = field()
  for (let j = 0, q = 0; j <= n; j++)
    for (let i = 0; i <= n; i++, q++) {
      const x = x0 + (i - 0.5) * step
      const z = z0 + (j - 0.5) * step
      height[q] = world.rawHeight(x, z)
      wobX[q] = noise(x / 60, z / 60) - 0.5
      wobZ[q] = noise(x / 60 + 9, z / 60 + 5) - 0.5
      fine[q] = noise(x / 17 + 40, z / 17) - 0.5
      pool[q] = (noise(x / (mpp * 90), z / (mpp * 90)) - 0.5) * s.grain * 2.4
      dense[q] = oldAt(x, z)
    }
  const gap = mpp >= 16 ? 50 : mpp >= 4 ? 25 : 12.5
  const steep = (1.5 + Math.log2(mpp + 1) * 0.5) * 1.5
  const reach = Math.min(26, mpp * 6 + 5) * 2
  const d = img.data
  const right = world.h.x0 + world.h.nx * world.h.tile
  const bottom = world.h.z0 + world.h.nz * world.h.tile
  for (let y = 0; y < TILE; y++) {
    const gy = (y + 2) / 4
    const iy = gy | 0
    const ty = gy - iy
    for (let x = 0; x < TILE; x++) {
      const wx = x0 + (x + 0.5) * mpp
      const wz = z0 + (y + 0.5) * mpp
      if (wx > right || wz > bottom) continue
      const o = (y * TILE + x) * 4
      const g = (hash(Math.round(wx / mpp), Math.round(wz / mpp)) - 0.5) * s.grain
      const shore = world.shoreAt(wx, wz) / mpp
      d[o + 3] = 255
      if (shore < 0) {
        // Shore rings thin out towards deep water, as in an engraved chart.
        const px = -shore
        const t = Math.min(1, px / 26)
        const r =
          px < 1.4
            ? 0.9
            : Math.abs(px - 5) < 0.6
              ? 0.5
              : Math.abs(px - 10) < 0.6
                ? 0.3
                : Math.abs(px - 16) < 0.6
                  ? 0.16
                  : 0
        for (let k = 0; k < 3; k++)
          d[o + k] = mix(mix(s.water[k], s.deep[k], t), s.ripple[k], r) + g * 0.6
        continue
      }
      const gx = (x + 2) / 4
      const ix = gx | 0
      const tx = gx - ix
      const q = iy * row + ix
      const w0 = (1 - tx) * (1 - ty)
      const w1 = tx * (1 - ty)
      const w2 = (1 - tx) * ty
      const w3 = tx * ty
      const near = (f: Float32Array) =>
        f[q] * w0 + f[q + 1] * w1 + f[q + row] * w2 + f[q + row + 1] * w3
      // Two octaves of wobble turn 16 m cells into brushed edges.
      const wob = near(wobX)
      const wob2 = near(fine)
      let cov = world.coverAt(wx + wob * reach + wob2 * 12, wz + near(wobZ) * reach - wob2 * 12)
      if (cov === COVER.water) cov = COVER.earth
      const c =
        cov !== COVER.park && near(dense) + (wob + wob2) * 0.12 > 0.34 ? s.old : s.cover[cov]
      const a = height[q]
      const b = height[q + 1]
      const e = height[q + row]
      const m = height[q + row + 1]
      const dx = ((b - a) * (1 - ty) + (m - e) * ty) / step
      const dz = ((e - a) * (1 - tx) + (m - b) * tx) / step
      const slope = Math.sqrt(dx * dx + dz * dz)
      // Light from the north west, cut into five flat tones like pigment washes. Flat ground stays clean.
      const flat = Math.max(0, Math.min(1, (slope - 0.05) * 14))
      const lit = Math.max(-1, Math.min(1, ((dx + dz) * steep + (wob + wob2) * 0.16) * flat))
      const tone = Math.round(lit * 2.5) / 2.5
      let f = 1 + tone * (tone > 0 ? 0.13 : 0.3) * s.shade
      if (slope > 0.09) {
        const level = near(height) / gap
        if (Math.abs(level - Math.round(level)) * gap < slope * mpp * 0.55)
          f -= s.contour * Math.min(1, (slope - 0.09) * 12)
      }
      if (shore < 1.2) f *= 0.55
      const add = g + near(pool)
      d[o] = c[0] * f + add
      d[o + 1] = c[1] * f + add
      // Shadows lean violet, as they do in the paintings.
      d[o + 2] = c[2] * f + add + (tone < 0 ? -tone * 16 : 0)
    }
  }
}

type Ctx = OffscreenCanvasRenderingContext2D

/** Tree tufts, field furrows, and wave marks, placed on a world grid so tiles line up. */
function paintMarks(c: Ctx, s: Style, x0: number, z0: number, mpp: number, theme: Theme) {
  const side = TILE * mpp
  const g = (theme === 'glass' ? 20 : mpp >= 16 ? 9 : 13) * mpp
  const right = world.h.x0 + world.h.nx * world.h.tile
  const bottom = world.h.z0 + world.h.nz * world.h.tile
  const r = theme === 'glass' ? 2.4 : mpp >= 16 ? 1.9 : 3.4
  for (let j = Math.floor(z0 / g) - 1; j <= (z0 + side) / g + 1; j++)
    for (let i = Math.floor(x0 / g) - 1; i <= (x0 + side) / g + 1; i++) {
      const k = hash(i * 7 + 3, j * 13 + 5)
      const x = (i + 0.2 + hash(i, j) * 0.7) * g
      const z = (j + 0.2 + hash(i + 51, j) * 0.7) * g
      if (x > right || z > bottom) continue
      const px = (x - x0) / mpp
      const py = (z - z0) / mpp
      const shore = world.shoreAt(x, z) / mpp
      if (shore < 0) {
        if (shore > -20 || k > 0.3 || theme === 'glass' || mpp > 8) continue
        c.strokeStyle = 'rgba(169,211,238,.42)'
        c.lineWidth = 1
        c.beginPath()
        c.moveTo(px - 8, py)
        c.quadraticCurveTo(px - 4, py - 4, px, py)
        c.quadraticCurveTo(px + 4, py + 4, px + 8, py)
        c.stroke()
        continue
      }
      if (shore < 5) continue
      const cov = world.coverAt(x, z)
      if (cov === COVER.farm && theme === 'atlas' && mpp <= 8 && k < 0.5) {
        const lean = hash(i >> 2, j >> 2) * 3
        c.strokeStyle = s.furrow
        c.lineWidth = 1
        c.beginPath()
        for (let l = -1; l <= 1; l++) {
          const ox = Math.cos(lean) * 5
          const oy = Math.sin(lean) * 5
          c.moveTo(px - ox - oy * l * 0.7, py - oy + ox * l * 0.7)
          c.lineTo(px + ox - oy * l * 0.7, py + oy + ox * l * 0.7)
        }
        c.stroke()
        continue
      }
      const chance =
        cov === COVER.forest ? 0.8 : cov === COVER.park ? 0.42 : cov === COVER.scrub ? 0.16 : 0
      if (k > chance) continue
      const rr = r * (0.75 + hash(i, j + 77) * 0.6)
      c.fillStyle = s.tree[0]
      c.beginPath()
      c.arc(px, py, rr, 0, 7)
      c.fill()
      c.fillStyle = s.tree[1]
      c.beginPath()
      c.arc(px - rr * 0.25, py - rr * 0.3, rr * 0.58, 0, 7)
      c.fill()
    }
}

function paintBuildings(c: Ctx, s: Style, x0: number, z0: number, mpp: number) {
  const side = TILE * mpp
  const [ax, az] = world.tileOf(x0 - 40, z0 - 40)
  const [bx, bz] = world.tileOf(x0 + side + 40, z0 + side + 40)
  c.fillStyle = s.building
  c.strokeStyle = s.buildingEdge
  c.lineWidth = 0.8
  for (let tz = az; tz <= bz; tz++)
    for (let tx = ax; tx <= bx; tx++) {
      // Short paths fill far faster than one path with thousands of houses.
      let n = 0
      c.beginPath()
      const flush = () => {
        c.fill()
        if (mpp <= 1) c.stroke()
      }
      for (const b of world.buildings(tx, tz)) {
        b.pts.forEach(([x, z], i) => {
          if (i) c.lineTo((x - x0) / mpp, (z - z0) / mpp)
          else c.moveTo((x - x0) / mpp, (z - z0) / mpp)
        })
        c.closePath()
        if (++n % 40 === 0) {
          flush()
          c.beginPath()
        }
      }
      flush()
    }
}

/** Narrowest drawn width in pixels for each road class, by level. */
const MIN_WIDTH = [
  [1.8, 1.3, 1, 0.6, 0, 0, 0, 0],
  [2.6, 1.9, 1.5, 1, 0, 0, 0, 0],
  [3.6, 2.8, 2.3, 1.7, 0.7, 0, 0, 0.5],
  [5, 4, 3.4, 2.7, 1.3, 0.9, 0.7, 0.8],
  [6.5, 5.5, 5, 4.2, 2.6, 1.8, 1, 1.2],
  [9, 8, 7, 6.5, 4.4, 3.4, 1.4, 1.8],
  [14, 12, 11, 10, 7.5, 6, 2, 2.4]
]

function paintRoads(c: Ctx, s: Style, x0: number, z0: number, level: number, theme: Theme) {
  const mpp = MPP[level]
  const side = TILE * mpp
  const pad = 40 * mpp
  const lists: number[][] = [[], [], [], [], [], [], [], [], []]
  for (let i = 0; i < world.h.edges; i++) {
    const k = world.edgeClass[i]
    if (k < 8 && !MIN_WIDTH[level][k]) continue
    const b = i * 4
    if (
      box[b] > x0 + side + pad ||
      box[b + 2] < x0 - pad ||
      box[b + 1] > z0 + side + pad ||
      box[b + 3] < z0 - pad
    )
      continue
    lists[k].push(i)
  }
  const trace = (k: number) => {
    c.beginPath()
    for (const i of lists[k])
      for (let p = world.edgeStart[i]; p < world.edgeStart[i + 1]; p++) {
        const x = (world.pts[p * 2] - x0) / mpp
        const y = (world.pts[p * 2 + 1] - z0) / mpp
        if (p === world.edgeStart[i]) c.moveTo(x, y)
        else c.lineTo(x, y)
      }
  }
  // The minimap is small, so its roads are drawn bolder.
  const bold = theme === 'glass' ? 1.35 : 1
  const width = (k: number) => {
    let sum = 0
    for (const i of lists[k]) sum += world.edgeWidth[i]
    return Math.max(MIN_WIDTH[level][k] * bold, lists[k].length ? sum / lists[k].length / mpp : 0)
  }
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const order = [5, 4, 3, 2, 1, 0]
  for (const k of [ROAD.track, ROAD.foot]) {
    if (!lists[k].length) continue
    trace(k)
    c.setLineDash(level >= 4 ? [5, 5] : [3, 3])
    c.strokeStyle = s.roads[k]
    c.lineWidth = width(k)
    c.stroke()
    c.setLineDash([])
  }
  if (level >= 2)
    for (const k of order) {
      if (!lists[k].length) continue
      if (k >= 4 && level < 4) continue
      trace(k)
      c.strokeStyle = s.casing
      c.lineWidth = width(k) + (level >= 4 ? 2.4 : 1.6)
      c.stroke()
    }
  for (const k of order) {
    if (!lists[k].length) continue
    trace(k)
    c.strokeStyle = s.roads[k]
    c.lineWidth = width(k)
    c.stroke()
  }
  if (lists[8].length && level >= 1) {
    trace(8)
    c.strokeStyle = s.rail
    c.lineWidth = level >= 4 ? 3 : 1.6
    c.stroke()
    c.lineWidth = level >= 4 ? 9 : 5
    c.lineCap = 'butt'
    c.setLineDash([1.5, level >= 4 ? 9 : 6])
    c.stroke()
    c.setLineDash([])
  }
}

function polygon(
  c: Ctx,
  ring: readonly (readonly [number, number])[],
  x0: number,
  z0: number,
  mpp: number
) {
  ring.forEach(([x, z], i) => {
    if (i) c.lineTo((x - x0) / mpp, (z - z0) / mpp)
    else c.moveTo((x - x0) / mpp, (z - z0) / mpp)
  })
}

/** Landmark footprints filled on the closer levels. */
const FILLED = [
  'City Palace',
  'Clock Tower',
  'Jagdish Mandir',
  'Sajjan Garh - Monsoon Palace',
  'Solar Observatory',
  'jagmandir palace',
  'Hathi Pol (Elephant Gate)',
  'Delhi Gate',
  'Suraj Pol (Sun Gate)',
  'Udaipol',
  'Kishan Pol',
  'Chand Pol'
]

function paint(job: TileJob) {
  const mpp = MPP[job.level]
  const s = STYLES[job.theme]
  const x0 = world.h.x0 + job.tx * TILE * mpp
  const z0 = world.h.z0 + job.ty * TILE * mpp
  const canvas = new OffscreenCanvas(TILE, TILE)
  // Painted on the processor. The graphics process also shows the game, and thousands of roads would hold it up.
  const c = canvas.getContext('2d', { willReadFrequently: true }) as Ctx
  const img = c.createImageData(TILE, TILE)
  paintGround(img, s, x0, z0, mpp)
  c.putImageData(img, 0, 0)
  paintMarks(c, s, x0, z0, mpp, job.theme)
  if (mpp <= 2 || (mpp <= 4 && job.theme === 'atlas')) paintBuildings(c, s, x0, z0, mpp)
  const { airport, walls, landmarks, piers } = world.h
  c.beginPath()
  for (const a of [...airport.aprons, ...airport.taxiways]) {
    polygon(c, a, x0, z0, mpp)
    c.closePath()
  }
  c.fillStyle = s.apron
  c.fill()
  c.lineCap = 'butt'
  c.beginPath()
  polygon(c, airport.runway, x0, z0, mpp)
  c.strokeStyle = s.runway
  c.lineWidth = Math.max(4, 50 / mpp)
  c.stroke()
  c.strokeStyle = '#fff4d8'
  c.lineWidth = Math.max(0.8, 2 / mpp)
  c.setLineDash([Math.max(4, 40 / mpp), Math.max(4, 40 / mpp)])
  c.stroke()
  c.setLineDash([])
  if (mpp <= 4) {
    c.beginPath()
    for (const p of piers) {
      polygon(c, p, x0, z0, mpp)
      c.closePath()
    }
    for (const name of FILLED) {
      const p = landmarks[name]
      if (!p) continue
      polygon(c, p, x0, z0, mpp)
      c.closePath()
    }
    c.fillStyle = s.landmark
    c.fill()
    c.strokeStyle = s.oldLine
    c.lineWidth = 1.4
    c.stroke()
  }
  paintRoads(c, s, x0, z0, job.level, job.theme)
  if (mpp <= 8) {
    c.lineCap = 'butt'
    c.strokeStyle = s.oldLine
    c.lineWidth = mpp <= 2 ? 3.4 : 2
    c.setLineDash(mpp <= 2 ? [7, 3] : [4, 2])
    c.beginPath()
    for (const w of walls) polygon(c, w, x0, z0, mpp)
    c.stroke()
    c.setLineDash([])
  }
  return canvas.transferToImageBitmap()
}

self.onmessage = (e: MessageEvent<MapMessage>) => {
  if ('world' in e.data) {
    world = new World(e.data.world)
    prepare(world)
    return
  }
  const image = paint(e.data)
  self.postMessage({ key: e.data.key, image }, { transfer: [image] })
}
