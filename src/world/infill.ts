/**
 * Houses drawn by hand where the satellite outlines leave a hole in the old city.
 * Each is type, floors, seed, the wall that carries the door, and four corners as x, z.
 */
const box = (
  type: number,
  floors: number,
  seed: number,
  front: number,
  x0: number,
  z0: number,
  x1: number,
  z1: number
) => [type, floors, seed, front, x1, z0, x1, z1, x0, z1, x0, z0]

/** Walls of a box in the order of its corners. */
const [EAST, WEST, NORTH] = [0, 2, 3]

export const INFILL: readonly (readonly number[])[] = [
  // The slope east of Bagore ki Haveli, which the map left as 35 by 85 m of bare paving. A small square
  // stays open at the gate of Gangaur Ghat, with shops on its south side and a footpath running south.
  box(1, 3, 4101, NORTH, -116, -398, -110, -388),
  box(1, 2, 4102, NORTH, -110, -398, -104.5, -389),
  box(2, 3, 4103, EAST, -116, -388, -104.5, -378),
  box(0, 4, 4104, EAST, -115, -377.5, -104.5, -369),
  box(0, 2, 4105, EAST, -116, -369, -105, -361),
  box(2, 3, 4106, EAST, -116, -361, -104.5, -351),
  box(0, 3, 4107, EAST, -115.5, -350.5, -105, -344),
  box(1, 2, 4111, WEST, -100.5, -411, -92.5, -404.5),
  box(0, 3, 4112, WEST, -100.5, -404.5, -90, -397),
  box(2, 4, 4113, WEST, -100, -397, -89.5, -388),
  box(0, 2, 4114, WEST, -100.5, -388, -90, -381),
  box(0, 3, 4115, WEST, -100, -381, -89.5, -373),
  box(1, 3, 4116, WEST, -100.5, -373, -90, -365),
  box(0, 2, 4117, WEST, -100, -365, -90.5, -357),
  box(2, 3, 4118, WEST, -100.5, -357, -90, -348)
]
