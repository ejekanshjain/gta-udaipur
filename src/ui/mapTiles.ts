/** Tile layout shared by the map worker and the main thread. */

/** Tile side in pixels. Level n covers TILE * MPP[n] metres. */
export const TILE = 512
/** Metres per pixel at each level, coarse to fine. */
export const MPP = [32, 16, 8, 4, 2, 1, 0.5]

/** `atlas` is the painted full map. `glass` is the darker stained-glass minimap. */
export type Theme = 'atlas' | 'glass'
export interface TileJob {
  key: string
  theme: Theme
  level: number
  tx: number
  ty: number
}
export type MapMessage = { world: ArrayBuffer } | TileJob
