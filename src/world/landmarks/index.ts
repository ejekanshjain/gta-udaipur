import type { MeshData } from '../mesh'
import type { Collision, Tiler } from '../tile'

export interface LandmarkData {
  name: string
  x: number
  z: number
  /** Distance in metres at which the model disappears. */
  range: number
  mesh: MeshData
  solid: Collision
}

/** Builds every hand-shaped landmark once, at startup. */
export function buildLandmarks(_t: Tiler): LandmarkData[] {
  return []
}
