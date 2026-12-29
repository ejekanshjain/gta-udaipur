import { Vector3 } from 'three'
import type { SeatPose, VehicleKind, VehicleSpec } from './types'

/** How a vehicle drives. Forces scale with mass, so numbers read as accelerations. */
export interface Tuning {
  /** Peak pull in m/s², and engine power in watts per kg. */
  pull: number
  power: number
  brake: number
  /** Tyre grip on dry asphalt. */
  grip: number
  /** How much grip loose ground takes away, 0 to 1. */
  loose: number
  /** Largest road-wheel angle in radians, and body springs in Hz. */
  lock: number
  spring: number
  damp: number
  /** Height of the centre of mass, and how far ahead of the middle it sits. */
  mass: number
  ahead: number
  /** 0 lets corners tip the body fully, 1 keeps it flat. */
  level: number
  drive: 'front' | 'rear' | 'all'
  gears: number
  /** Share of side grip the rear keeps with the handbrake on. */
  slide: number
  /** Sideways acceleration at full steering in m/s². It sets the tightest bend at every speed. */
  bend: number
  /** Share of its pull a light machine gives as it moves off. The rest comes in by 45 km/h, and a hill gets all of it. */
  ease: number
  /** Extra pull when the clutch drops. Enough of it spins the tyres. */
  kick: number
  /** Lean in radians where a hidden hand starts to hold the vehicle up. */
  tip: number
  /** How far the body leans outward and nods, in radians for each m/s², and how fast it rocks, in Hz. */
  lean: number
  nod: number
  rock: number
}

/** Vehicles pull, stop, and grip harder than their real twins, so driving feels eager. Top speeds stay real. */
const EAGER = { pull: 1.5, power: 1.5, grip: 1.25, brake: 1.18 }

const tune = (t: Partial<Tuning>): Tuning => {
  const full: Tuning = {
    pull: 3.6,
    power: 46,
    brake: 8.6,
    grip: 1,
    loose: 0.38,
    lock: 0.66,
    spring: 1.55,
    damp: 0.42,
    mass: 0.5,
    ahead: 0,
    level: 0.72,
    drive: 'front',
    gears: 5,
    slide: 0.42,
    bend: 15,
    ease: 1,
    kick: 0.5,
    tip: 0.16,
    lean: 0.0048,
    nod: 0.004,
    rock: 1.35,
    ...t
  }
  for (const k of Object.keys(EAGER) as (keyof typeof EAGER)[]) full[k] *= EAGER[k]
  return full
}

export const TUNING: Record<VehicleKind, Tuning> = {
  bullet: tune({
    ease: 0.48,
    bend: 14,
    pull: 5.2,
    power: 72,
    brake: 8,
    lock: 0.62,
    spring: 2,
    mass: 0.55,
    drive: 'rear',
    nod: 0.0036,
    rock: 1.5
  }),
  commuter: tune({
    ease: 0.46,
    bend: 14.5,
    pull: 3.9,
    power: 42,
    brake: 7.4,
    lock: 0.7,
    spring: 2.1,
    mass: 0.55,
    drive: 'rear',
    gears: 4,
    nod: 0.004,
    rock: 1.6
  }),
  scooter: tune({
    ease: 0.34,
    bend: 14,
    pull: 3.7,
    power: 38,
    brake: 7.2,
    lock: 0.75,
    spring: 2.2,
    mass: 0.5,
    drive: 'rear',
    gears: 1,
    nod: 0.0042,
    rock: 1.75
  }),
  escooter: tune({
    ease: 0.42,
    bend: 14,
    pull: 4.4,
    power: 40,
    brake: 7.6,
    lock: 0.75,
    spring: 2.1,
    mass: 0.44,
    drive: 'rear',
    gears: 1,
    nod: 0.0038,
    rock: 1.7
  }),
  oldScooter: tune({
    ease: 0.45,
    bend: 13,
    pull: 3.2,
    power: 31,
    brake: 6.6,
    lock: 0.75,
    spring: 2.2,
    mass: 0.5,
    drive: 'rear',
    gears: 4,
    nod: 0.0046,
    rock: 1.6
  }),
  auto: tune({
    ease: 0.46,
    bend: 9.2,
    pull: 3.3,
    power: 26,
    brake: 6.6,
    grip: 0.92,
    lock: 0.98,
    spring: 1.9,
    damp: 0.34,
    mass: 0.56,
    level: 0.5,
    drive: 'rear',
    gears: 4,
    slide: 0.62,
    kick: 0.3,
    lean: 0.008,
    nod: 0.005,
    rock: 1.7,
    tip: 0.1
  }),
  erickshaw: tune({
    ease: 0.7,
    bend: 7.6,
    pull: 2.6,
    power: 13,
    brake: 5.4,
    grip: 0.88,
    lock: 0.98,
    spring: 1.8,
    damp: 0.36,
    mass: 0.42,
    level: 0.5,
    drive: 'rear',
    gears: 1,
    slide: 0.66,
    kick: 0,
    lean: 0.007,
    nod: 0.0045,
    rock: 1.5,
    tip: 0.1
  }),
  old800: tune({
    bend: 13.5,
    pull: 3.1,
    power: 36,
    brake: 7.6,
    grip: 0.96,
    lock: 0.72,
    spring: 1.5,
    gears: 4,
    lean: 0.0058,
    nod: 0.0048,
    rock: 1.45,
    kick: 0.3
  }),
  nano: tune({
    bend: 13.5,
    pull: 3,
    power: 34,
    grip: 0.96,
    lock: 0.74,
    spring: 1.6,
    mass: 0.54,
    drive: 'rear',
    gears: 4,
    lean: 0.006,
    rock: 1.6,
    kick: 0.25
  }),
  alto: tune({
    bend: 14,
    pull: 3.3,
    power: 40,
    lock: 0.7,
    spring: 1.6,
    lean: 0.0052,
    rock: 1.55,
    kick: 0.3
  }),
  hatch: tune({
    bend: 16.5,
    pull: 3.9,
    power: 56,
    grip: 1.06,
    lean: 0.004,
    nod: 0.0036,
    rock: 1.6,
    kick: 0.35
  }),
  wagon: tune({
    bend: 14,
    pull: 3.5,
    power: 46,
    lock: 0.7,
    spring: 1.5,
    mass: 0.56,
    lean: 0.0058,
    rock: 1.4,
    kick: 0.3
  }),
  omni: tune({
    bend: 12.5,
    pull: 3.1,
    power: 34,
    brake: 7.2,
    grip: 0.93,
    lock: 0.76,
    spring: 1.5,
    mass: 0.62,
    level: 0.66,
    drive: 'rear',
    gears: 4,
    lean: 0.0062,
    nod: 0.0052,
    rock: 1.3,
    kick: 0.25,
    tip: 0.13
  }),
  venue: tune({
    bend: 15,
    pull: 4,
    power: 60,
    grip: 1.04,
    loose: 0.3,
    spring: 1.5,
    mass: 0.58,
    gears: 6,
    lean: 0.0048,
    rock: 1.35,
    kick: 0.35
  }),
  sedan: tune({ pull: 3.9, power: 56, lean: 0.0045, nod: 0.0036, rock: 1.3, kick: 0.25 }),
  taxi: tune({ bend: 14.5, pull: 3.6, power: 48, kick: 0.2 }),
  ambassador: tune({
    bend: 11.5,
    pull: 2.9,
    power: 34,
    brake: 7.4,
    grip: 0.92,
    spring: 1.25,
    damp: 0.32,
    mass: 0.58,
    level: 0.6,
    drive: 'rear',
    gears: 4,
    lean: 0.0052,
    nod: 0.0052,
    rock: 1,
    kick: 0.7
  }),
  bolero: tune({
    bend: 14,
    pull: 3.2,
    power: 40,
    brake: 7.8,
    loose: 0.24,
    spring: 1.45,
    mass: 0.66,
    level: 0.7,
    drive: 'rear',
    lean: 0.005,
    rock: 1.15
  }),
  police: tune({
    bend: 16,
    pull: 4.6,
    power: 74,
    brake: 9,
    grip: 1.08,
    loose: 0.22,
    spring: 1.6,
    mass: 0.6,
    level: 0.78,
    drive: 'rear',
    lean: 0.0044,
    nod: 0.0038,
    rock: 1.35,
    kick: 0.7
  }),
  thar: tune({
    bend: 13.5,
    pull: 4.3,
    power: 62,
    loose: 0.14,
    spring: 1.4,
    mass: 0.66,
    level: 0.7,
    drive: 'all',
    lean: 0.0058,
    nod: 0.005,
    rock: 1.1,
    kick: 0.8
  }),
  jeep: tune({
    bend: 12.5,
    pull: 3.6,
    power: 38,
    brake: 7,
    loose: 0.14,
    spring: 1.6,
    mass: 0.62,
    level: 0.7,
    drive: 'all',
    gears: 4,
    lean: 0.0056,
    nod: 0.0052,
    rock: 1.35,
    kick: 0.6
  }),
  scorpio: tune({
    bend: 14,
    pull: 4,
    power: 60,
    brake: 8.2,
    loose: 0.2,
    spring: 1.35,
    mass: 0.68,
    level: 0.68,
    drive: 'rear',
    gears: 6,
    lean: 0.0062,
    nod: 0.005,
    rock: 1,
    kick: 0.7
  }),
  fortuner: tune({
    bend: 15.5,
    pull: 4.4,
    power: 72,
    loose: 0.18,
    spring: 1.4,
    mass: 0.68,
    level: 0.74,
    drive: 'all',
    gears: 6,
    lean: 0.0055,
    nod: 0.0044,
    rock: 1.05
  }),
  sports: tune({
    bend: 21,
    pull: 8.4,
    power: 210,
    brake: 11,
    grip: 1.36,
    loose: 0.4,
    lock: 0.6,
    spring: 2.3,
    damp: 0.5,
    mass: 0.36,
    level: 0.9,
    drive: 'all',
    gears: 7,
    slide: 0.5,
    lean: 0.002,
    nod: 0.0022,
    rock: 2.1,
    kick: 0.9
  }),
  /** Heavy, with far more pull than its rear tyres can hold. */
  muscle: tune({
    bend: 15,
    pull: 7.6,
    power: 165,
    brake: 9,
    grip: 1.12,
    loose: 0.42,
    lock: 0.68,
    spring: 1.6,
    damp: 0.4,
    mass: 0.46,
    ahead: 0.08,
    level: 0.8,
    drive: 'rear',
    slide: 0.36,
    lean: 0.0044,
    nod: 0.0052,
    rock: 1.35,
    kick: 1.5
  }),
  /** Light and quick to turn, with a tail that steps out on the handbrake and comes back. */
  tuner: tune({
    bend: 20,
    pull: 7.4,
    power: 172,
    brake: 10.6,
    grip: 1.3,
    loose: 0.34,
    lock: 0.72,
    spring: 2.1,
    damp: 0.48,
    mass: 0.4,
    level: 0.88,
    drive: 'all',
    gears: 6,
    slide: 0.34,
    lean: 0.0024,
    nod: 0.0026,
    rock: 1.9,
    kick: 0.8
  }),
  bus: tune({
    bend: 9.5,
    pull: 2.9,
    power: 14.5,
    brake: 6,
    grip: 0.86,
    lock: 0.84,
    spring: 1.25,
    damp: 0.36,
    mass: 0.98,
    level: 0.62,
    drive: 'rear',
    gears: 6,
    slide: 0.6,
    lean: 0.0044,
    nod: 0.0032,
    rock: 0.75,
    kick: 0
  }),
  minibus: tune({
    bend: 11,
    pull: 3,
    power: 18,
    brake: 6.6,
    grip: 0.9,
    lock: 0.8,
    spring: 1.35,
    mass: 0.88,
    level: 0.64,
    drive: 'rear',
    lean: 0.0055,
    nod: 0.0036,
    rock: 0.9,
    kick: 0.1
  }),
  truck: tune({
    bend: 9.5,
    pull: 2.9,
    power: 12.5,
    brake: 5.6,
    grip: 0.86,
    lock: 0.8,
    spring: 1.4,
    damp: 0.38,
    mass: 1.05,
    level: 0.62,
    drive: 'rear',
    gears: 6,
    slide: 0.62,
    lean: 0.005,
    nod: 0.003,
    rock: 0.85,
    kick: 0.1
  }),
  tanker: tune({
    bend: 9,
    pull: 2.7,
    power: 11,
    brake: 5.4,
    grip: 0.86,
    lock: 0.8,
    spring: 1.35,
    damp: 0.34,
    mass: 1.1,
    level: 0.6,
    drive: 'rear',
    gears: 6,
    slide: 0.62,
    // Half-full tanks slosh.
    lean: 0.006,
    nod: 0.0038,
    rock: 0.7,
    kick: 0
  }),
  digger: tune({
    bend: 8.6,
    pull: 3.2,
    power: 9,
    brake: 5,
    grip: 0.95,
    loose: 0.08,
    lock: 0.85,
    spring: 2.2,
    mass: 0.9,
    level: 0.7,
    drive: 'all',
    gears: 4,
    slide: 0.7,
    lean: 0.0026,
    nod: 0.0034,
    rock: 1.5,
    kick: 0.2
  }),
  tractor: tune({
    bend: 9,
    pull: 3.3,
    power: 11,
    brake: 5,
    grip: 0.95,
    loose: 0.08,
    lock: 0.95,
    spring: 2.4,
    mass: 0.75,
    level: 0.7,
    drive: 'rear',
    gears: 4,
    slide: 0.7,
    lean: 0.003,
    nod: 0.003,
    rock: 2,
    kick: 0.3
  }),
  tempo: tune({
    bend: 11.5,
    pull: 3,
    power: 28,
    brake: 7,
    grip: 0.92,
    lock: 0.74,
    spring: 1.6,
    mass: 0.6,
    level: 0.62,
    drive: 'rear',
    lean: 0.0025,
    rock: 1.2,
    kick: 0.3,
    tip: 0.12
  }),
  ambulance: tune({
    bend: 13,
    pull: 3.3,
    power: 42,
    brake: 7.8,
    lock: 0.72,
    spring: 1.5,
    mass: 0.6,
    level: 0.68,
    drive: 'rear',
    lean: 0.005,
    nod: 0.004,
    rock: 1.1
  }),
  tourBoat: tune({ pull: 0.55, mass: 0.25 }),
  speedBoat: tune({ pull: 3.6, mass: 0.6 }),
  policeBoat: tune({ pull: 3.1, mass: 0.75 }),
  plane: tune({
    pull: 4.4,
    brake: 6,
    lock: 0.5,
    spring: 2,
    damp: 0.5,
    mass: 1.05,
    level: 0.8,
    ahead: 1.22
  }),
  heli: tune({ mass: 1.3, ahead: 1.3 }),
  airliner: tune({ spring: 1.2, mass: 3, level: 1 })
}

type P3 = [number, number, number]
type Row = [
  name: string,
  cls: VehicleSpec['class'],
  size: P3,
  mass: number,
  topKmh: number,
  camera: [number, number],
  /** Cushion position, pose, and side of the door: 1 is left. */
  seats: [P3, SeatPose, (1 | -1 | P3)?][],
  /** Middle of the steering wheel or handlebar, and half the distance between hands. */
  hands: [P3, number]
]

const rider = (y: number, z: number, back: number): Row[6] => [
  [[0, y, z], 'bike', 1],
  [[0, y + 0.015, z - back], 'pillion', 1]
]
/** Driver on the right, one passenger beside, and rear seats. India drives right-hand cars. */
const cabin = (
  x: number,
  y: number,
  z: number,
  rear?: number,
  third = false,
  /** How much lower the rear roof makes people sit. */
  dip = 0.04
): Row[6] => [
  [[-x, y, z], 'car', -1],
  [[x, y, z], 'passenger', 1],
  ...(rear === undefined
    ? []
    : ([
        [[x, y - dip, rear], 'passenger', 1],
        [[-x, y - dip, rear], 'passenger', -1],
        ...(third ? [[[0, y - dip, rear], 'passenger', 1]] : [])
      ] as Row[6]))
]

const ROWS: Record<VehicleKind, Row> = {
  bullet: [
    'Aravalli Thump 350',
    'bike',
    [0.78, 1.2, 2.16],
    190,
    122,
    [3.6, 1.35],
    [
      [[0, 0.75, -0.17], 'bike', 1],
      [[0, 0.81, -0.54], 'pillion', 1]
    ],
    [[0, 1.0, 0.27], 0.31]
  ],
  commuter: [
    'Mewar Dhavak 110',
    'bike',
    [0.7, 1.24, 2],
    112,
    92,
    [3.4, 1.3],
    rider(0.8, -0.24, 0.36),
    [[0, 1.05, 0.24], 0.27]
  ],
  scooter: [
    'Pichola Sathi',
    'bike',
    [0.86, 1.25, 1.83],
    109,
    85,
    [3.3, 1.3],
    rider(0.75, -0.2, 0.34),
    [[0, 0.96, 0.28], 0.27]
  ],
  escooter: [
    'Vidyut E1',
    'bike',
    [0.86, 1.2, 1.83],
    121,
    90,
    [3.3, 1.3],
    rider(0.76, -0.2, 0.34),
    [[0, 1.05, 0.27], 0.25]
  ],
  oldScooter: [
    'Hathi Chaal 150',
    'bike',
    [0.66, 1.09, 1.78],
    105,
    78,
    [3.3, 1.25],
    rider(0.77, -0.16, 0.33),
    [[0, 0.96, 0.33], 0.27]
  ],
  auto: [
    'Gangaur Auto',
    'car',
    [1.3, 1.74, 2.68],
    370,
    56,
    [4.7, 1.9],
    [
      [[0, 0.61, 0.12], 'auto', -1],
      [[0.28, 0.58, -0.66], 'passenger', 1],
      [[-0.28, 0.58, -0.66], 'passenger', -1],
      [[0, 0.58, -0.66], 'passenger', 1]
    ],
    [[0, 1.0, 0.62], 0.25]
  ],
  erickshaw: [
    'Sheher Savari',
    'car',
    [1.05, 1.83, 2.78],
    360,
    28,
    [4.6, 1.95],
    [
      [[0, 0.7, 0.3], 'auto', -1],
      [[0.25, 0.71, -0.98], 'passenger', 1],
      [[-0.25, 0.71, -0.98], 'passenger', -1]
    ],
    [[0, 1.03, 0.69], 0.26]
  ],
  old800: [
    'Gauraiya 800',
    'car',
    [1.44, 1.4, 3.36],
    650,
    122,
    [5, 1.75],
    cabin(0.3, 0.37, -0.08, -0.74, false, 0.03),
    [[-0.3, 0.93, 0.35], 0.15]
  ],
  alto: [
    'Chidiya LX',
    'car',
    [1.5, 1.47, 3.43],
    730,
    140,
    [5.1, 1.75],
    cabin(0.33, 0.4, -0.1, -0.86),
    [[-0.29, 0.92, 0.29], 0.15]
  ],
  nano: [
    'Titli',
    'car',
    [1.5, 1.65, 3.1],
    640,
    105,
    [5, 1.75],
    cabin(0.36, 0.55, 0.04, -0.78),
    [[-0.4, 1.02, 0.45], 0.14]
  ],
  hatch: [
    'Morni',
    'car',
    [1.72, 1.5, 3.84],
    890,
    165,
    [5.3, 1.7],
    cabin(0.36, 0.4, -0.08, -0.86),
    [[-0.36, 0.95, 0.34], 0.15]
  ],
  wagon: [
    'Dabba VXi',
    'car',
    [1.48, 1.64, 3.6],
    850,
    150,
    [5.2, 1.85],
    cabin(0.3, 0.6, 0, -0.78),
    [[-0.31, 0.98, 0.44], 0.15]
  ],
  omni: [
    'Parivar Van',
    'car',
    [1.42, 1.62, 3.37],
    790,
    110,
    [5.2, 1.9],
    cabin(0.33, 0.52, 0.6, -0.3),
    [[-0.33, 1.02, 1.02], 0.15]
  ],
  venue: [
    'Nagina SX',
    'car',
    [1.76, 1.58, 4],
    1120,
    172,
    [5.6, 1.85],
    cabin(0.33, 0.52, 0.02, -0.8),
    [[-0.34, 1.04, 0.46], 0.15]
  ],
  sedan: [
    'Fateh LX',
    'car',
    [1.74, 1.49, 3.98],
    890,
    172,
    [5.6, 1.75],
    cabin(0.35, 0.4, -0.06, -0.86, true, 0.03),
    [[-0.325, 0.94, 0.34], 0.16]
  ],
  taxi: [
    'Fateh Tour',
    'car',
    [1.74, 1.56, 3.98],
    920,
    158,
    [5.6, 1.8],
    cabin(0.35, 0.4, -0.06, -0.86, true, 0.03),
    [[-0.325, 0.94, 0.34], 0.16]
  ],
  ambassador: [
    'Rajdhani Mark 4',
    'car',
    [1.74, 1.64, 4.32],
    1180,
    130,
    [5.8, 1.85],
    cabin(0.36, 0.6, 0.17, -0.66, true, 0.07),
    [[-0.36, 1, 0.52], 0.17]
  ],
  bolero: [
    'Dungar 4x2',
    'car',
    [1.76, 1.79, 4.25],
    1620,
    130,
    [6, 2.05],
    cabin(0.39, 0.71, 0.2, -0.75, true, 0.02),
    [[-0.375, 1.04, 0.74], 0.17]
  ],
  police: [
    'Dungar Police',
    'car',
    [1.76, 1.95, 4.25],
    1650,
    160,
    [6, 2.05],
    cabin(0.39, 0.71, 0.2, -0.75, true, 0.02),
    [[-0.375, 1.04, 0.74], 0.17]
  ],
  thar: [
    'Marudhar 4x4',
    'car',
    [1.82, 1.71, 3.99],
    1750,
    152,
    [5.8, 2],
    cabin(0.36, 0.65, -0.1),
    [[-0.36, 1.15, 0.42], 0.17]
  ],
  jeep: [
    'Fauji Jeep',
    'car',
    [1.9, 1.95, 3.9],
    1350,
    105,
    [5.8, 2],
    cabin(0.38, 0.88, -0.62, -1.3),
    [[-0.34, 1.32, -0.2], 0.16]
  ],
  scorpio: [
    'Bichhu S11',
    'car',
    [1.82, 1.98, 4.45],
    1900,
    165,
    [6.2, 2.1],
    cabin(0.36, 0.75, 0.14, -0.72, true, 0.02),
    [[-0.37, 1.2, 0.64], 0.16]
  ],
  fortuner: [
    'Durbar V6',
    'car',
    [1.86, 1.83, 4.8],
    2100,
    180,
    [6.4, 2.1],
    cabin(0.42, 0.67, 0.12, -0.8, true, 0.02),
    [[-0.42, 1.14, 0.55], 0.16]
  ],
  sports: [
    'Bijli GT',
    'car',
    [2, 1.12, 4.4],
    1380,
    265,
    [5.6, 1.45],
    cabin(0.38, 0.08, 0.02),
    [[-0.38, 0.44, 0.45], 0.14]
  ],
  muscle: [
    'Sirohi V8',
    'car',
    [1.94, 1.36, 4.9],
    1720,
    235,
    [6, 1.7],
    cabin(0.36, 0.32, -0.12),
    [[-0.36, 0.84, 0.32], 0.17]
  ],
  tuner: [
    'Baaz Turbo',
    'car',
    [1.9, 1.32, 4.44],
    1290,
    248,
    [5.6, 1.6],
    cabin(0.35, 0.25, -0.08),
    [[-0.35, 0.78, 0.36], 0.15]
  ],
  bus: [
    'Rajasthan Transport',
    'heavy',
    [2.5, 2.98, 11.4],
    10200,
    92,
    [13, 3.9],
    [
      [[-0.75, 1.24, 4.55], 'car', 1],
      ...[1.6, 0.05, -0.96, -2.73].flatMap(
        z =>
          [
            [[0.79, 1.25, z], 'passenger', 1],
            [[-0.79, 1.25, z], 'passenger', 1]
          ] as Row[6]
      )
    ],
    [[-0.75, 1.44, 5.02], 0.2]
  ],
  minibus: [
    'Nagar Seva',
    'heavy',
    [2.45, 3.15, 7.1],
    5200,
    95,
    [9.4, 3.4],
    [
      [[-0.73, 1.3, 2.42], 'car', -1],
      ...[0.3, -0.5, -1.3].flatMap(
        z =>
          [
            [[0.88, 1.25, z], 'passenger', 1],
            [[-0.88, 1.25, z], 'passenger', 1]
          ] as Row[6]
      )
    ],
    [[-0.73, 1.55, 2.86], 0.2]
  ],
  truck: [
    'Mewar Goods Carrier',
    'heavy',
    [2.6, 3.4, 8.4],
    9000,
    82,
    [11.2, 3.9],
    [
      [[-0.57, 1.5, 3.02], 'car', -1],
      [[0.57, 1.5, 3.02], 'passenger', 1]
    ],
    [[-0.55, 1.64, 3.3], 0.21]
  ],
  tanker: [
    'Mewar Jal Tanker',
    'heavy',
    [2.6, 3.4, 8.5],
    11500,
    72,
    [11.2, 3.9],
    [
      [[-0.57, 1.5, 3.02], 'car', -1],
      [[0.57, 1.5, 3.02], 'passenger', 1]
    ],
    [[-0.55, 1.64, 3.3], 0.21]
  ],
  digger: [
    'Khudai 3D',
    'heavy',
    [2.3, 3.4, 6.95],
    7800,
    38,
    [9.4, 3.6],
    [[[0, 1.45, -0.75], 'car', [1.45, 0, 0.32]]],
    [[0, 1.72, -0.35], 0.17]
  ],
  tractor: [
    'Kisan 45',
    'heavy',
    [1.95, 2.31, 7.4],
    2400,
    36,
    [8.4, 2.9],
    // You climb on ahead of the big rear wheel.
    [[[0, 1.12, -0.24], 'car', [1.0, 0, 0.45]]],
    [[0, 1.38, 0.13], 0.16]
  ],
  tempo: [
    'Gilehri Load',
    'car',
    [1.68, 2, 3.8],
    1050,
    95,
    [5.9, 2.1],
    cabin(0.39, 0.91, 0.72),
    [[-0.38, 1.18, 1.06], 0.16]
  ],
  ambulance: [
    'Sewa Ambulance',
    'car',
    [1.45, 2.05, 3.4],
    1020,
    130,
    [5.7, 2],
    cabin(0.29, 0.85, 0.84),
    [[-0.27, 1.12, 1.2], 0.16]
  ],
  tourBoat: [
    'Pichola Nauka',
    'boat',
    [2.45, 2.9, 9],
    1900,
    21,
    [10.5, 3.4],
    [
      [[-0.55, 0.28, 1.8], 'boat', 1],
      ...[1.55, 0.69, -0.17, -1.03, -1.89, -2.75].flatMap(z =>
        [0.62, 0, -0.62].map(x => [[x, 0.28, z], 'boat', 1] as Row[6][number])
      )
    ],
    [[-0.56, 0.84, 2.26], 0.16]
  ],
  speedBoat: [
    'Jal Bijli',
    'boat',
    [2.9, 2.9, 7],
    1500,
    76,
    [9, 2.9],
    [
      [[-0.8, 0.9, -0.05], 'boat', -1],
      [[0.8, 0.9, -0.2], 'boat', 1],
      [[0.62, 0.9, 1.75], 'boat', 1],
      [[-0.62, 0.9, 1.75], 'boat', -1]
    ],
    [[-0.81, 1.02, 0.45], 0.15]
  ],
  policeBoat: [
    'Jal Police',
    'boat',
    [2.93, 4, 8.4],
    2600,
    70,
    [10.5, 3.6],
    [
      [[-0.45, 1, 0.1], 'boat', -1],
      [[0.45, 1, 0.1], 'boat', 1]
    ],
    [[-0.45, 1.32, 0.54], 0.16]
  ],
  plane: [
    'Garuda Trainer',
    'air',
    [10.76, 2.78, 7.3],
    1050,
    225,
    [11, 3],
    [
      [[0.27, 0.89, 1.42], 'car', 1],
      [[-0.27, 0.89, 1.42], 'passenger', -1]
    ],
    [[0.29, 1.34, 1.82], 0.1]
  ],
  heli: [
    'Baaz 130',
    'air',
    [2.3, 3.3, 10.6],
    1900,
    215,
    [13, 3.6],
    [
      [[-0.57, 0.93, 2.96], 'car', -1],
      [[0, 0.93, 2.96], 'passenger', 1],
      [[0.57, 0.93, 2.96], 'passenger', 1],
      [[-0.57, 0.93, 2.06], 'passenger', -1],
      [[0.57, 0.93, 2.06], 'passenger', 1]
    ],
    [[-0.57, 1.22, 3.4], 0.1]
  ],
  airliner: [
    'Mewar Air',
    'air',
    [33.9, 11.4, 37.5],
    42000,
    30,
    [38, 12],
    [[[0.5, 3.75, 15.9], 'car', 1]],
    [[0.5, 4, 16.4], 0.2]
  ]
}

export const SPECS = Object.fromEntries(
  Object.entries(ROWS).map(([k, [name, cls, size, mass, top, cam, seats, hands]]) => {
    const kind = k as VehicleKind
    const reach =
      cls === 'bike' ? 0.55 : kind === 'plane' || kind === 'airliner' ? 1.2 : size[0] / 2 + 0.42
    const [mid, half] = hands
    const spec: VehicleSpec = {
      kind,
      name,
      class: cls,
      seats: seats.map(([p, pose, door = 1]) => ({
        pos: new Vector3(...p),
        pose,
        door: Array.isArray(door)
          ? new Vector3(...door)
          : new Vector3(
              door * reach,
              0,
              kind === 'bus'
                ? p[2] > 3.5
                  ? 4.7
                  : 5.05
                : kind === 'minibus' && p[2] < 2
                  ? 1.2
                  : p[2]
            )
      })),
      hands: {
        l: new Vector3(mid[0] + half, mid[1], mid[2]),
        r: new Vector3(mid[0] - half, mid[1], mid[2])
      },
      size: new Vector3(...size),
      mass,
      topSpeed: top / 3.6,
      camera: { distance: cam[0], height: cam[1] }
    }
    return [kind, spec]
  })
) as Record<VehicleKind, VehicleSpec>

/** Body colours weighted to what drives on Indian roads. */
const COMMON: [number, number][] = [
  [0xeceae4, 40],
  [0xb9bcbe, 16],
  [0x6e7377, 12],
  [0x17191c, 8],
  [0x9c1c1a, 8],
  [0x1f3f77, 7],
  [0x5a3a24, 5],
  [0xc8b68e, 4]
]
const PAINT: Partial<Record<VehicleKind, [number, number][]>> = {
  bullet: [
    [0x101214, 5],
    [0x5b1416, 3],
    [0x1f3a2c, 2],
    [0x8a8d90, 1]
  ],
  commuter: [
    [0x14161a, 4],
    [0x8f1916, 4],
    [0x1c3b7a, 3],
    [0x60666b, 1]
  ],
  scooter: [
    [0xe4e2dc, 4],
    [0x6d7276, 3],
    [0x7c1c1e, 3],
    [0x1d3f6d, 2],
    [0x20242a, 2]
  ],
  oldScooter: [
    [0x9fb7ab, 2],
    [0xd9d2ba, 3],
    [0x41658a, 2],
    [0x8d2a22, 1],
    [0x5f7f5a, 2]
  ],
  auto: [
    [0x24262a, 4],
    [0x1f6a3a, 3]
  ],
  old800: [
    [0xefeee6, 6],
    [0x8c1b22, 4],
    [0xa9adb2, 2],
    [0x2f4a6b, 2],
    [0x6e7d5f, 1]
  ],
  alto: [
    [0xefeeea, 6],
    [0xb9bcbe, 4],
    [0x9c1c1a, 2],
    [0x6e7377, 2],
    [0x2a5a94, 1],
    [0x8a9a3a, 1]
  ],
  nano: [
    [0xd9a514, 3],
    [0xefeeea, 2],
    [0xb9bcbe, 2],
    [0xb3301f, 1],
    [0x7da0bd, 1]
  ],
  taxi: [[0xeceae4, 1]],
  escooter: [
    [0xb9bec6, 3],
    [0x20242a, 3],
    [0xefeeea, 2],
    [0x2f4f6d, 2],
    [0x8c1c1f, 1]
  ],
  erickshaw: [
    [0xb3201c, 5],
    [0x1c4f9c, 3],
    [0x1f7a3f, 3],
    [0xd99a10, 1]
  ],
  wagon: [
    [0xefeeea, 5],
    [0xb9bcbe, 4],
    [0x8a6a4a, 1],
    [0x9c1c1a, 1],
    [0x4b5a6b, 1]
  ],
  omni: [
    [0xefeee6, 8],
    [0xa9adb2, 2],
    [0x5f7488, 1],
    [0x8c1b22, 1]
  ],
  venue: [
    [0xefeeea, 4],
    [0x6e7377, 2],
    [0xa3201b, 2],
    [0x16325c, 2],
    [0x17191c, 1]
  ],
  jeep: [
    [0x4b5638, 4],
    [0x8a7d57, 2],
    [0x2a4a3a, 1],
    [0xc9c4b4, 1]
  ],
  scorpio: [
    [0xefeeea, 6],
    [0x15171a, 3],
    [0xa9adb2, 1],
    [0x7a1a1a, 1]
  ],
  bus: [
    [0xefe9dc, 4],
    [0xd9d4c4, 1]
  ],
  tanker: [
    [0xe9e6dc, 3],
    [0x2f6da8, 2],
    [0x2f7a4a, 1]
  ],
  digger: [[0xffffff, 1]],
  ambassador: [
    [0xeceae4, 6],
    [0xd5cda9, 2],
    [0x1e2226, 1],
    [0x6a7f8c, 1]
  ],
  bolero: [
    [0xeceae4, 6],
    [0xb9bcbe, 3],
    [0x6b4a30, 1],
    [0x5d6266, 1]
  ],
  police: [[0xf0efeb, 1]],
  thar: [
    [0x15171a, 3],
    [0x8c1c18, 3],
    [0x3e4a38, 2],
    [0xd9d5c8, 2]
  ],
  fortuner: [
    [0x0e1012, 5],
    [0xefeeea, 2],
    [0x4b4f54, 1]
  ],
  sports: [
    [0xb3160f, 3],
    [0xd98a06, 2],
    [0x0f3f8f, 2],
    [0xe6e6e4, 1]
  ],
  muscle: [
    [0x5e1420, 3],
    [0xc58a16, 2],
    [0x27503a, 2],
    [0xe6dcc3, 1]
  ],
  tuner: [
    [0x0f7f86, 3],
    [0xd0256f, 2],
    [0xeeeeea, 2],
    [0x4a2a70, 1]
  ],
  minibus: [
    [0xd9651e, 4],
    [0xe9e4d6, 2],
    [0x2a63a8, 2]
  ],
  tempo: [
    [0xeceae4, 4],
    [0xc49416, 2],
    [0x8d1c18, 2],
    [0x1f4c86, 1]
  ],
  ambulance: [[0xf2f1ee, 1]],
  heli: [
    [0x1f58a6, 2],
    [0xa3201b, 1],
    [0xe08a1a, 1]
  ],
  truck: [[0xffffff, 1]]
}

export function pickColor(kind: VehicleKind, r: number) {
  const list = PAINT[kind] ?? COMMON
  let at = r * list.reduce((s, c) => s + c[1], 0)
  for (const [c, w] of list) {
    at -= w
    if (at <= 0) return c
  }
  return list[0][0]
}

/** Three-wheelers with a driver in the middle and open sides. */
export const RICKSHAWS: ReadonlySet<VehicleKind> = new Set(['auto', 'erickshaw'])
/** Two-wheelers with a floor for the feet instead of pegs. */
export const SCOOTERS: ReadonlySet<VehicleKind> = new Set(['scooter', 'escooter', 'oldScooter'])

/** Boats float with this height of the model at the surface. */
export const WATERLINE: Partial<Record<VehicleKind, number>> = {
  tourBoat: 0.02,
  speedBoat: 0.42,
  policeBoat: 0.62
}
