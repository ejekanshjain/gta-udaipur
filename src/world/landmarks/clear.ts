import { JUMPS } from '../../game/activities/stunts.data'
import { ATMS, BUSINESSES, GROUNDS, HOMES, SHOPS } from '../../game/economy/places'

/** Islands of the newer city's circles whose centres circles.ts builds, as x, z, and radius. */
export const CIRCLES = {
  court: [1251, -1292, 3.6],
  fatehpura: [583.5, -3593.5, 6.2],
  shastri: [1589.5, -1164.5, 7.4],
  udaipol: [1669.5, 29, 5.2],
  reti: [1985, 1829.5, 5.6],
  rithas: [2562.5, 1836, 6.1]
} as const satisfies Record<string, readonly [number, number, number]>

/** Circles as [x, z, radius] where a landmark covers the ground. */
const DISCS: readonly (readonly [number, number, number])[] = [
  [41, 236, 46],
  [-357, 125, 76],
  [-225, -300, 14],
  [-837, 192, 26],
  [-302, -2638, 30],
  [-270, -2640, 22],
  [-345, -2638, 24],
  [811, -2737.6, 58],
  [-955, -3106, 32],
  [582, 1148, 17],
  [573, 1100, 10],
  [318, 990, 14],
  [556, 1120, 14],
  [-766, -4063, 19],
  [415, -1144, 27],
  [1168, -995, 22],
  [1168, -1024, 18],
  [1273, -341, 19],
  [1300, -341, 22],
  [1600, 33, 16],
  [829.5, 1002, 17],
  [-166, -681, 15],
  [-187, -532, 9],
  [205, -599, 8],
  [676, -1617, 13],
  [-2034, -4064, 46],
  [846, -1984, 30],
  [1027, 599, 27],
  [-1099, -91, 34],
  [-880, -1561, 26],
  [4775, -1430, 15],
  [-6685, -5303, 8],
  [612, 1458, 7],
  [-2326, 683, 20],
  [-2284, -2339, 23],
  [-1180, -5482, 10],
  [322, 336, 19],
  [-3683, -2061, 13],
  [955, 480, 22],
  [1074, 80, 16],
  [1645, -3398, 11.5],
  [500, -3666, 11],
  [520, -3666, 11],
  [540, -3667, 9],
  [21037, -4992, 64],
  [21288, -4941, 12],
  ...Object.values(CIRCLES),
  // Stalls, garages, and other places you can walk up to.
  ...GROUNDS,
  // The run-up and the landing of every stunt ramp, so no field wall, boulder, or tree stands in the line.
  ...JUMPS.flatMap(([, , x, z, h]) =>
    [-55, -35, -15, 5, 25, 45, 65].map(s => [x + Math.sin(h) * s, z + Math.cos(h) * s, 11] as const)
  )
]

/** Axis-aligned boxes as [x0, z0, x1, z1] where a landmark covers the ground. */
const BOXES: readonly (readonly [number, number, number, number])[] = [
  [46.5, -377, 63.5, -371.5],
  // City Palace, its slope to the lake, and the hotels.
  [-50, -200, 86, -128],
  [-120, -128, 100, 0],
  [-108, 0, 112, 107],
  [-62, 60, -44, 130],
  [-26, 133, 20, 222],
  // Jag Mandir and Nehru Park.
  [-692, 898, -412, 1048],
  [-1115, -2335, -930, -2070],
  // Gangaur Ghat, Jagdish Temple, and the smaller ghats.
  [-172, -434, -116, -333],
  [-3, -374, 53, -343],
  [-133, -281, -119, -254],
  [-338, -508, -318, -476],
  [-180, -500, -170, -468],
  [-415, -195, -362, -141],
  // The dam promenade of Fateh Sagar, in slanting steps.
  ...Array.from(
    { length: 9 },
    (_, i) => [-428 - i * 15.3, -2953 - i * 57.2, -396 - i * 15.3, -2892 - i * 57.2] as const
  ),
  // The pavilion on Doodh Talai.
  [196, 854, 210, 886],
  // The cascade garden and pool lawn of Udaivilas.
  [-1080, -118, -1001, -82],
  [-1094, -7, -1041, 64],
  // Sajjangarh and Saheliyon ki Bari's courts.
  [-4494, -1896, -4418, -1832],
  [-4418, -1896, -4401, -1878],
  [-4384, -1896, -4344, -1872],
  [-4296, -1983, -4270, -1959],
  [136, -2974, 194, -2921],
  [142, -3022, 170, -2994],
  [137, -2905, 161, -2880],
  // Stadium field, mall, and station.
  [508, -1898, 640, -1706],
  [1833, -4050, 1996, -3946],
  [1596, 812, 1664, 1086],
  // Terminal, aprons, and hangars.
  [20880, -4886, 21004, -4745],
  [20862, -4790, 21145, -4568],
  [21180, -4910, 21318, -4804]
]

/** Where customers stand: 1.5 m in front of every counter, door, and cash machine. */
const DOORS = [...SHOPS, ...HOMES, ...BUSINESSES, ...ATMS].map(
  s => [s.x + s.dz * 1.5, s.z - s.dx * 1.5] as const
)

/** True on the ground in front of a counter, which walls and stalls must leave open. */
export const atDoor = (x: number, z: number) =>
  DOORS.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 16)

/** True close to a shop, where a tree's crown would hang in front of the counter. */
export const underAwning = (x: number, z: number) =>
  GROUNDS.some(([cx, cz, r]) => (x - cx) ** 2 + (z - cz) ** 2 < (r + 4.5) ** 2)

/** Yards that a mission builds while it runs, with the way in from the road, as [x0, z0, x1, z1]. No wall or stall closes them. */
const YARDS: readonly (readonly [number, number, number, number])[] = [[-2050, -1484, -1970, -1432]]

export const onYard = (x: number, z: number) =>
  YARDS.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1)

/** The runway strip as start, unit direction, length, and half-width. */
const RUNWAY = { x: 20400.7, z: -4395.7, dx: 0.98912, dz: -0.1471, len: 2278, half: 75 }

const BOX = new Float64Array(BOXES.flat())
const DISC = new Float64Array(DISCS.flat())

/** True where a landmark stands, so the city mesher can keep trees, lamps, stalls, and parked cars off it. */
export function onLandmark(x: number, z: number) {
  if (x > 20300) {
    const px = x - RUNWAY.x
    const pz = z - RUNWAY.z
    const s = px * RUNWAY.dx + pz * RUNWAY.dz
    if (s > -240 && s < RUNWAY.len + 240 && Math.abs(px * RUNWAY.dz - pz * RUNWAY.dx) < RUNWAY.half)
      return true
  }
  // Feet, wheels, and hooves ask this thousands of times a second, so the loops run over flat lists and create nothing.
  for (let i = 0; i < BOX.length; i += 4)
    if (x > BOX[i] && z > BOX[i + 1] && x < BOX[i + 2] && z < BOX[i + 3]) return true
  for (let i = 0; i < DISC.length; i += 3) {
    const dx = x - DISC[i]
    const dz = z - DISC[i + 1]
    if (dx * dx + dz * dz < DISC[i + 2] * DISC[i + 2]) return true
  }
  return false
}
