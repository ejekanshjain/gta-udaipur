import type { Point } from './data'

/** A building that stands on a plot the satellite outlines left empty: a box that faces its road. */
export interface Plot {
  type: number
  floors: number
  zone: number
  use: number
  /** Metres from the front wall to the end of its yard. */
  setback: number
  /** The middle of the box. */
  x: number
  z: number
  /** Heading of the outward normal of the front wall. */
  turn: number
  width: number
  depth: number
  /** 0 to 255. The place adds the rest. */
  seed: number
}

/** World-space corners. The front runs from the first to the second. */
export function plotCorners(p: Plot): Point[] {
  const [nx, nz] = [Math.sin(p.turn), Math.cos(p.turn)]
  const [w, d] = [p.width / 2, p.depth / 2]
  return [
    [p.x + nx * d + nz * w, p.z + nz * d - nx * w],
    [p.x + nx * d - nz * w, p.z + nz * d + nx * w],
    [p.x - nx * d - nz * w, p.z - nz * d + nx * w],
    [p.x - nx * d + nz * w, p.z - nz * d - nx * w]
  ]
}

const SIZE = 14
const TURN = 65536 / (Math.PI * 2)
interface Grid {
  h: { x0: number; z0: number; tile: number }
}

/** Reads the plots back, 14 bytes each: tile, place, turn, size, kind, area, yard, and seed. */
export function unpackPlots(text: string, { h }: Grid): Plot[] {
  const s = atob(text)
  const v = new DataView(Uint8Array.from(s, c => c.charCodeAt(0)).buffer)
  const out: Plot[] = []
  for (let o = 0; o + SIZE <= v.byteLength; o += SIZE) {
    const [kind, area] = [v.getUint8(o + 10), v.getUint8(o + 11)]
    out.push({
      x: h.x0 + v.getUint8(o) * h.tile + v.getUint16(o + 2) / 200,
      z: h.z0 + v.getUint8(o + 1) * h.tile + v.getUint16(o + 4) / 200,
      turn: v.getUint16(o + 6) / TURN,
      width: v.getUint8(o + 8) / 6,
      depth: v.getUint8(o + 9) / 6,
      type: kind >> 4,
      floors: kind & 15,
      zone: area >> 4,
      use: area & 15,
      setback: v.getUint8(o + 12) / 8,
      seed: v.getUint8(o + 13)
    })
  }
  return out
}

/** The source of plots.ts, for tools/fill_plots.ts. */
export function packPlots(plots: readonly Plot[], { h }: Grid) {
  const v = new DataView(new ArrayBuffer(plots.length * SIZE))
  plots.forEach((p, i) => {
    const o = i * SIZE
    const [tx, tz] = [Math.floor((p.x - h.x0) / h.tile), Math.floor((p.z - h.z0) / h.tile)]
    v.setUint8(o, tx)
    v.setUint8(o + 1, tz)
    v.setUint16(o + 2, (p.x - h.x0 - tx * h.tile) * 200)
    v.setUint16(o + 4, (p.z - h.z0 - tz * h.tile) * 200)
    v.setUint16(o + 6, ((p.turn + Math.PI * 2) % (Math.PI * 2)) * TURN)
    v.setUint8(o + 8, Math.floor(p.width * 6))
    v.setUint8(o + 9, Math.floor(p.depth * 6))
    v.setUint8(o + 10, (p.type << 4) | p.floors)
    v.setUint8(o + 11, (p.zone << 4) | p.use)
    v.setUint8(o + 12, p.setback * 8)
    v.setUint8(o + 13, p.seed)
  })
  const text = btoa(Array.from(new Uint8Array(v.buffer), c => String.fromCharCode(c)).join(''))
  return `/** Buildings on plots that the satellite outlines left empty. Written by tools/fill_plots.ts. Don't edit it by hand. */\nexport const PLOTS =\n  '${text}'\n`
}
