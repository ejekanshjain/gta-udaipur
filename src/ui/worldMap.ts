/** Shared map painting for the minimap, the full map, and the phone map. */
import type { World } from '../world/data'
import { type MapMessage, MPP, type Theme, TILE } from './mapTiles'
import Worker from './mapWorker?worker'

/** The part of the world on screen. mpp is metres per canvas pixel. rot turns the map clockwise. */
export interface MapFrame {
  x: number
  z: number
  mpp: number
  rot: number
  /** Canvas pixels. px and py are where x and z appear. */
  w: number
  h: number
  px: number
  py: number
}

const LIMIT = 90
/** Tiles the worker paints at once. A short queue lets newer requests go first. */
const ACTIVE = 2

let world: World | null = null
let worker: Worker | null = null
const tiles = new Map<string, ImageBitmap>()
const waiting = new Map<string, MapMessage & { key: string }>()
const active = new Set<string>()
const listeners = new Set<() => void>()

/** Hands the loaded map to the interface. Call it once, before play starts. */
export function setWorld(w: World) {
  world = w
  worker?.terminate()
  worker = new Worker()
  for (const t of tiles.values()) t.close()
  tiles.clear()
  waiting.clear()
  active.clear()
  worker.onmessage = (e: MessageEvent<{ key: string; image: ImageBitmap }>) => {
    const { key, image } = e.data
    active.delete(key)
    tiles.set(key, image)
    if (tiles.size > LIMIT) {
      const [oldest, bitmap] = tiles.entries().next().value as [string, ImageBitmap]
      bitmap.close()
      tiles.delete(oldest)
    }
    pump()
    for (const f of listeners) f()
  }
  worker.postMessage({ world: w.height.buffer } satisfies { world: ArrayBufferLike })
  for (const f of listeners) f()
}

export const getWorld = () => world

/** Runs f when a tile arrives or the world changes. */
export function onMapChange(f: () => void) {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}

function pump() {
  while (active.size < ACTIVE && waiting.size) {
    // The last tile asked for is the one on screen now.
    const key = [...waiting.keys()].pop() as string
    const job = waiting.get(key) as MapMessage
    waiting.delete(key)
    active.add(key)
    worker?.postMessage(job)
  }
}

function tile(theme: Theme, level: number, tx: number, ty: number) {
  const key = `${theme}${level}/${tx}/${ty}`
  const t = tiles.get(key)
  if (t) {
    // Moves the tile to the end of the map, which is the eviction order.
    tiles.delete(key)
    tiles.set(key, t)
    return t
  }
  if (!active.has(key)) {
    waiting.delete(key)
    waiting.set(key, { key, theme, level, tx, ty })
  }
  return null
}

/** Draws a tile, or the matching piece of a coarser one while the worker paints it. */
function drawTile(
  c: CanvasRenderingContext2D,
  theme: Theme,
  level: number,
  tx: number,
  ty: number
) {
  const side = TILE * MPP[level]
  const x = tx * side
  const y = ty * side
  const lap = MPP[level] * 0.6
  const t = tile(theme, level, tx, ty)
  if (t) {
    c.drawImage(t, x, y, side + lap, side + lap)
    return
  }
  for (let up = 1; up <= level; up++) {
    const n = 1 << up
    const key = `${theme}${level - up}/${Math.floor(tx / n)}/${Math.floor(ty / n)}`
    const p = tiles.get(key)
    if (!p) continue
    const s = TILE / n
    c.drawImage(p, (tx % n) * s, (ty % n) * s, s, s, x, y, side + lap, side + lap)
    return
  }
}

/** Paints the ground, water, and roads. The canvas transform is left in world metres for the caller. */
export function drawMap(c: CanvasRenderingContext2D, f: MapFrame, theme: Theme) {
  if (!world) return
  const { x0, z0, nx, nz, tile: size } = world.h
  let level = MPP.length - 1
  while (level > 0 && MPP[level] < f.mpp * 0.72) level--
  const side = TILE * MPP[level]
  const cos = Math.cos(f.rot)
  const sin = Math.sin(f.rot)
  const k = 1 / f.mpp
  // World to canvas, measured from the map corner so that tile coordinates stay small.
  const ox = f.x - x0
  const oz = f.z - z0
  c.setTransform(
    cos * k,
    sin * k,
    -sin * k,
    cos * k,
    f.px - (ox * cos - oz * sin) * k,
    f.py - (ox * sin + oz * cos) * k
  )
  let ax = 1e9
  let ay = 1e9
  let bx = -1e9
  let by = -1e9
  for (let i = 0; i < 4; i++) {
    const dx = ((i & 1 ? f.w : 0) - f.px) * f.mpp
    const dy = ((i & 2 ? f.h : 0) - f.py) * f.mpp
    const wx = ox + dx * cos + dy * sin
    const wy = oz - dx * sin + dy * cos
    ax = Math.min(ax, wx)
    bx = Math.max(bx, wx)
    ay = Math.min(ay, wy)
    by = Math.max(by, wy)
  }
  const tx1 = Math.min(Math.ceil((nx * size) / side) - 1, Math.floor(bx / side))
  const ty1 = Math.min(Math.ceil((nz * size) / side) - 1, Math.floor(by / side))
  c.imageSmoothingQuality = 'medium'
  // Drops requests for places you already left.
  waiting.clear()
  for (let ty = Math.max(0, Math.floor(ay / side)); ty <= ty1; ty++)
    for (let tx = Math.max(0, Math.floor(ax / side)); tx <= tx1; tx++)
      drawTile(c, theme, level, tx, ty)
  // The coarse sheet covers the whole map and paints first, so panning never shows a hole.
  for (let i = 0; i < 6; i++) tile(theme, 0, i % 3, (i / 3) | 0)
  pump()
  c.translate(-x0, -z0)
}

/** Canvas position of a world point. */
export function toScreen(f: MapFrame, x: number, z: number, out: { x: number; y: number }) {
  const dx = (x - f.x) / f.mpp
  const dz = (z - f.z) / f.mpp
  const cos = Math.cos(f.rot)
  const sin = Math.sin(f.rot)
  out.x = f.px + dx * cos - dz * sin
  out.y = f.py + dx * sin + dz * cos
  return out
}
