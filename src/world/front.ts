import type { Building, Point } from './data'
import type { MeshBuilder, Rgb } from './mesh'
import type { Spot } from './props'
import type { Solid } from './tile'

/** What the building code needs to know about the tile around a house. */
export interface BuildContext {
  m: MeshBuilder
  /** Ground height at a point. */
  ground: (x: number, z: number) => number
  /** The building that covers a point, if any. */
  covered: (x: number, z: number, self: Building) => Building | null
  /** Metres from a point to the nearest road edge. */
  gap: (x: number, z: number) => number
  /** Metres from a point to the nearest lake shore, negative over water. */
  shore: (x: number, z: number) => number
  solid: Solid
  /** Collects light heads as x, y, z. */
  lamps: number[]
  /** The texture layer a house paints beside its door, or 0. See doorPicture. */
  picture?: (b: Building) => number
}

/** One building with its colours and storeys worked out. */
export interface Shape {
  b: Building
  y: number
  top: number
  floors: number
  /** Height of one storey. */
  fh: number
  wall: Rgb
  /** Paint of the ground floor. */
  low: Rgb
  r: () => number
}

/** A wall that faces a street. */
export interface Front {
  a: Point
  d: Point
  len: number
  nx: number
  nz: number
  /** Direction along the wall from a to d. */
  dx: number
  dz: number
  bays: number
}

export const lerp = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t
]

/** A point on the front wall: t metres from corner a, out metres in front. */
export const on = (f: Front, t: number, out: number): Point => [
  f.a[0] + f.dx * t + f.nx * out,
  f.a[1] + f.dz * t + f.nz * out
]

/** A spot on the front wall, t metres from corner a, for placing props. */
export const spotOn = (f: Front, t: number, y: number, out = 0): Spot => {
  const [x, z] = on(f, t, out)
  return { x, y, z, dx: f.dx, dz: f.dz }
}

export const at3 = (p: Point, y: number): [number, number, number] => [p[0], y, p[1]]

/** Keeps the camera out of a balcony, a bay window, or an upper floor that hangs over the street. t is its middle. */
export function overhang(
  solid: Solid,
  f: Front,
  t: number,
  half: number,
  y: number,
  h: number,
  out: number
) {
  const [a, b, c, d] = [
    on(f, t - half, 0),
    on(f, t + half, 0),
    on(f, t + half, out),
    on(f, t - half, out)
  ]
  solid.shade(at3(a, y), at3(b, y), at3(c, y), at3(d, y))
  for (const [p, q] of [
    [a, d],
    [d, c],
    [c, b]
  ])
    solid.shade(at3(p, y), at3(q, y), at3(q, y + h), at3(p, y + h))
}
