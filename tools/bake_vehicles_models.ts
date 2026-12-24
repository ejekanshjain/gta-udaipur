/** How each vehicle is assembled: which source model, which pieces are wheels, lamps, or doors, and what gets built in code. */

import {
  buildAutoHood,
  buildCoach,
  buildSacks,
  buildTourBoat,
  buildTrolley,
  lightBar,
  roofRack
} from './bake_vehicles_code'
import type { Code } from './bake_vehicles_lib'
import { type Build, LOOK, type Look } from './bake_vehicles_parts'

/** x range, y range, z range in vehicle space: +x is the left side, y = 0 is the ground, +z is forward. Undefined means no limit. */
type Range = (number | undefined)[]

export interface Pick {
  /** Tested against "node path|material name|". */
  match?: RegExp
  not?: RegExp
  box?: Range
  /** Tests each triangle's middle instead of the bounds of its whole connected piece. */
  cut?: boolean
  /** Cuts the triangles along the faces of the box first, then picks what lies inside. Lifts a door out of a fused body. */
  slice?: boolean
  /** Narrows a cut or a slice to a shape seen from the side: corners as [z, y] that bulge outwards all the way round. */
  outline?: [number, number][]
  /** Triangle count range of the connected piece. */
  count?: [number, number]
  /** Largest dimension of the connected piece in metres. */
  size?: number
  /** Picks loose pieces that lie wholly inside this part of the texture: left, top, right, bottom. */
  uv?: [number, number, number, number]
}

export interface Rule extends Pick {
  drop?: boolean
  /** Turns the piece about an upright axis at x and z. */
  swing?: { at: [number, number]; angle: number }
  /** Pushes the surface outwards, in metres. */
  inflate?: number
  /** Shifts the piece, in metres. */
  move?: [number, number, number]
  /** Moves the pieces to a part. A * becomes L or R by side. */
  part?: string
  code?: Code | 'signal'
  look?: Partial<Look>
  glass?: boolean
  /** Drops the texture and keeps the material's plain colour. */
  plain?: boolean
  tint?: [number, number, number]
  rough?: number
  metal?: number
}

export type Repaint =
  | { op: 'fill'; rect: [number, number, number, number]; color: string; mask?: number }
  | { op: 'paint'; hue: number; tol?: number; sat?: number }
  | { op: 'light'; val?: number }
  | { op: 'hue'; hue: number; to: string; tol?: number }
  | { op: 'gain'; by: number; gamma?: number }
  | { op: 'grey'; by: number }

export interface Model {
  source?: string
  /** Directions in the source file that become +z and +y. */
  forward?: [number, number, number]
  up?: [number, number, number]
  length: number
  shift?: [number, number, number]
  mirror?: boolean
  /** Pieces thrown away before the model is measured. */
  without?: RegExp
  rules: Rule[]
  build?: (b: Build) => void
  fix?: (m: { corner: number[]; looks: (Look & { image: number })[] }) => {
    corner: number[]
    looks: (Look & { image: number })[]
  }
  /** Sets every wheel on the ground. */
  level?: boolean
  tris: [number, number, number]
  wheelTris?: [number, number, number]
  texture?: number
  images?: { match: RegExp; size?: number; repeat?: number; ops?: Repaint[] }[]
  pivots?: Record<string, [number, number, number]>
  /** Parts whose hidden faces must stay, such as doors that open. */
  keepInside?: RegExp
  /** Share of the triangle budget kept for paint and glass, for models with heavy cabins. */
  skin?: number
  /** Longest occlusion ray in metres. */
  reach?: number
  /** Pictures laid over the body. rect is [left, bottom, right, top] in metres, read from outside. */
  decals?: Decal[]
  /** The source paints by palette, so each triangle takes one plain colour. paint lists [hue, tolerance] for the body. */
  palette?: { paint: [number, number]; sat?: number }
}

export interface Decal {
  tex: string
  /** The direction you look from. */
  from: 'left' | 'right' | 'front' | 'back' | 'top'
  /** Across, bottom, across, top. Across is z for sides and x for front, back, and top. */
  rect: [number, number, number, number]
  /** Range along the view axis that may take the picture. */
  depth?: [number, number]
  look?: Partial<Look>
}

/** An open end of a range. */
const _ = undefined

const turn = (deg: number): [number, number, number] => [
  -Math.sin((deg * Math.PI) / 180),
  0,
  Math.cos((deg * Math.PI) / 180)
]

/**
 * Rules that cut a front door out of each side of a fused body. Corners are [z, y] seen from the side: the panel below
 * the window line, and the window frame above it. The frame leans in, so it starts nearer the middle of the car.
 */
const doors = (
  skin: number,
  glass: number,
  panel: [number, number][],
  frame: [number, number][]
): Rule[] =>
  [1, -1].flatMap(s =>
    (
      [
        [skin, panel],
        [glass, frame]
      ] as const
    ).map(([x, outline]) => ({
      slice: true,
      box: (s > 0 ? [x, _, _, _, _, _] : [_, -x, _, _, _, _]) as Range,
      outline,
      part: 'doorF*'
    }))
  )

/** Rules that pick four wheels by where they are. */
const wheels = (
  front: number,
  rear: number,
  r: number,
  inner: number,
  outer: number,
  rRear = r
): Rule[] =>
  (
    [
      ['F', front, r],
      ['R', rear, rRear]
    ] as const
  ).flatMap(([n, z, q]) =>
    [1, -1].map(s => ({
      part: `wheel${n}*`,
      box: [
        s > 0 ? inner : -outer,
        s > 0 ? outer : -inner,
        -0.12,
        q * 2 + 0.06,
        z - q - 0.05,
        z + q + 0.05
      ]
    }))
  )

const paint: Partial<Look> = { color: LOOK.paint.color, rough: 0.3, metal: 0, code: 'paint' }
const bikeWheels = (front: number, rear: number, r: number, half: number): Rule[] => [
  { part: 'wheelF', box: [-half, half, -0.1, r * 2 + 0.03, front - r - 0.03, front + r + 0.03] },
  { part: 'wheelR', box: [-half, half, -0.1, r * 2 + 0.03, rear - r - 0.03, rear + r + 0.03] }
]

type Mesh = Parameters<NonNullable<Model['fix']>>[0]

/** Swaps front wheels saved at a steering angle for copies of the straight rear ones. */
const straighten = (dz: number) => (m: Mesh) => {
  const corner: number[] = []
  const looks: Mesh['looks'] = []
  m.looks.forEach((l, t) => {
    if (l.part.startsWith('wheelF')) return
    const c = m.corner.slice(t * 24, t * 24 + 24)
    corner.push(...c)
    looks.push(l)
    if (!l.part.startsWith('wheelR')) return
    for (let k = 2; k < 24; k += 8) c[k] += dz
    corner.push(...c)
    looks.push({ ...l, part: l.part.replace('wheelR', 'wheelF') })
  })
  return { corner, looks }
}
/** Rules that remove flat stickers cut from these areas of the source picture. */
const patches = (...list: [number, number, number, number][]): Rule[] =>
  list.map(uv => ({ uv, count: [1, 12], drop: true }))
const DOOR = { at: [-0.575, 1.86] as [number, number], angle: -0.93 }
const orange: Partial<Look> = { color: [0.75, 0.2, 0.01], rough: 0.2, metal: 0 }
const steering = (b: Build, x: number, y: number, z: number, r: number, tilt: number) => {
  const l: Look = { ...LOOK.plastic, part: 'steer' }
  const ring = Array.from({ length: 21 }, (_, i) => {
    const a = (i / 20) * Math.PI * 2
    const v = Math.sin(a) * r
    return [x + Math.cos(a) * r, y + v * Math.cos(tilt), z - v * Math.sin(tilt)] as [
      number,
      number,
      number
    ]
  })
  b.tube(ring, 0.016, l, 6)
  for (const a of [0.4, 2.74, 4.71])
    b.tube(
      [
        [x, y, z],
        [
          x + Math.cos(a) * r,
          y + Math.sin(a) * r * Math.cos(tilt),
          z - Math.sin(a) * r * Math.sin(tilt)
        ]
      ],
      0.013,
      l,
      5
    )
  b.tube(
    [
      [x, y, z],
      [x, y - 0.3 * Math.sin(tilt), z + 0.3 * Math.cos(tilt)]
    ],
    0.02,
    { ...LOOK.plastic },
    6
  )
}

/** Badge-free grille, bumper, and lamps for the utility SUV. */
const boleroExtras = (b: Build) => {
  steering(b, -0.38, 1.08, 0.62, 0.19, 0.9)
  b.plate(0, 0.44, 2.2, 0.5, 0.11, 1, 'plate')
  b.plate(-0.42, 0.62, -1.93, 0.42, 0.11, -1, 'plate')
  for (const x of [-0.68, 0.68]) {
    b.box(x - 0.08, 0.72, -1.86, x + 0.08, 0.98, -1.835, LOOK.tail, 0.01)
    b.box(
      x - 0.07,
      0.36,
      2.13,
      x + 0.07,
      0.42,
      2.2,
      { ...LOOK.lens, ...orange, code: x > 0 ? 'left' : 'right' },
      0.01
    )
  }
}

/** Shrinks oversized wheels about their contact point and lowers the body to suit. */
const smallerWheels = (k: number) => (m: Mesh) => {
  const mid = new Map<string, number[]>()
  m.looks.forEach((l, t) => {
    if (!l.part.startsWith('wheel')) return
    const b = mid.get(l.part) ?? [9, 9, -9, -9]
    for (let i = t * 24; i < t * 24 + 24; i += 8) {
      b[0] = Math.min(b[0], m.corner[i])
      b[1] = Math.min(b[1], m.corner[i + 2])
      b[2] = Math.max(b[2], m.corner[i])
      b[3] = Math.max(b[3], m.corner[i + 2])
    }
    mid.set(l.part, b)
  })
  const drop = 0.505 * 2 * (1 - k) * 0.72
  m.looks.forEach((l, t) => {
    const b = mid.get(l.part)
    for (let i = t * 24; i < t * 24 + 24; i += 8) {
      if (b) {
        const side = b[0] > 0 ? -0.06 : 0.06
        m.corner[i] = (m.corner[i] - (b[0] + b[2]) / 2) * k * 0.74 + (b[0] + b[2]) / 2 + side
        m.corner[i + 1] *= k
        m.corner[i + 2] = (m.corner[i + 2] - (b[1] + b[3]) / 2) * k + (b[1] + b[3]) / 2
      } else m.corner[i + 1] -= drop
    }
  })
  return m
}

export const MODELS: Record<string, Model> = {
  bullet: {
    source: 'bullet',
    length: 2.13,
    rules: [
      { match: /acmat_11\|/, look: { ...paint } },
      { match: /acmat_(15|16|2|6)\|/, look: LOOK.chrome },
      { match: /acmat_7\|/, code: 'tail' },
      { match: /acmat_12\|/, look: { ...LOOK.lens } },
      {
        match: /acmat_(13|19)\|/,
        look: { color: [0.75, 0.2, 0.01], rough: 0.2, metal: 0 },
        code: 'signal'
      },
      { part: 'fork', box: [_, _, 0.24, _, 0.2, _] },
      { part: 'fork', box: [_, _, 0.85, _, 0.13, _] },
      ...bikeWheels(0.72, -0.7, 0.345, 0.09)
    ],
    build: b => {
      b.plate(0, 0.545, -1.055, 0.2, 0.15, -1, 'plate2', 'body', -0.2)
      b.plate(0, 0.765, 0.7, 0.24, 0.06, 1, 'plate', 'fork', 0.25)
    },
    tris: [15000, 3200, 420],
    wheelTris: [2600, 500, 60],
    texture: 128
  },
  commuter: {
    source: 'commuter',
    // It was modelled on its centre stand, so it needs tipping level.
    forward: [0, 0.0726, 1],
    up: [0, 1, -0.0726],
    length: 2.0,
    without: /\|ground\|/,
    rules: [
      { match: /Cylinder\.028/, drop: true },
      { box: [_, _, _, 0.2, -0.3, 0.25], size: 0.35, drop: true },
      { part: 'fork', box: [_, _, 0.3, _, 0.36, _] },
      { part: 'fork', box: [_, _, 0.92, _, 0.2, _] },
      ...bikeWheels(0.7, -0.55, 0.3, 0.11)
    ],
    build: b => {
      b.plate(0, 0.48, -0.965, 0.19, 0.14, -1, 'plate2', 'body', -0.25)
    },
    tris: [15000, 3200, 420],
    wheelTris: [2200, 420, 60],
    texture: 768,
    images: [
      {
        match: /./,
        ops: [
          { op: 'fill', rect: [0.45, 0.15, 0.49, 0.2], color: '#3c46a0' },
          { op: 'fill', rect: [0.215, 0.5, 0.26, 0.56], color: '#3c46a0' },
          { op: 'fill', rect: [0.22, 0.605, 0.255, 0.67], color: '#17181a' },
          { op: 'fill', rect: [0.58, 0.57, 0.61, 0.64], color: '#17181a' },
          { op: 'paint', hue: 0.66, tol: 0.08, sat: 0.35 },
          { op: 'hue', hue: 0.33, to: '#1a1a1a', tol: 0.08 }
        ]
      }
    ]
  },
  scooter: {
    source: 'scooter',
    length: 1.76,
    rules: [
      { match: /Material\.(010|004|012|008|009|011)\|/, drop: true },
      // Loose straps and buckles from the luggage it used to carry.
      { box: [0.235, _, _, 0.98, _, -0.05], drop: true },
      { box: [_, -0.235, _, 0.98, _, -0.05], drop: true },
      { match: /\|Material\.001\|/, look: { ...paint } },
      { match: /\|Material\|/, look: { color: [0.72, 0.72, 0.7], rough: 0.35, metal: 0 } },
      { match: /Material\.002/, look: LOOK.chrome },
      { match: /Material\.006/, code: 'tail', tint: [0.5, 0.02, 0.015] },
      {
        match: /Material\.005/,
        look: { color: [0.75, 0.2, 0.01], rough: 0.2, metal: 0 },
        code: 'signal'
      },
      { match: /Material\.007/, drop: true },
      { match: /Material\.003/, box: [_, _, 0.8, _, _, _], look: LOOK.lens },
      { part: 'fork', box: [_, _, 1.0, _, 0.1, _] },
      { part: 'fork', box: [-0.17, 0.17, 0.0, 0.66, 0.34, _] },
      ...bikeWheels(0.67, -0.55, 0.21, 0.12)
    ],
    build: b => {
      b.plate(0, 0.36, -0.86, 0.2, 0.15, -1, 'plate2', 'body', -0.15)
      b.disc(0, 0.985, 0.475, 0.095, 1, { ...LOOK.lens, part: 'fork' }, 0.03)
    },
    tris: [15000, 3000, 420],
    wheelTris: [1900, 360, 60]
  },
  oldScooter: {
    source: 'oldScooter',
    forward: turn(180),
    length: 1.78,
    rules: [
      { match: /\|(material|\.014)\|/, look: { ...paint } },
      { match: /\|\.(001|004|019|020)\|/, look: LOOK.steel },
      { match: /\|\.003\|/, count: [20000, 99999], drop: true },
      { match: /\|\.010\|/, code: 'tail', tint: [0.45, 0.015, 0.01] },
      { match: /\|\.012\|/, look: LOOK.lens },
      { part: 'fork', box: [_, _, 0.88, _, 0.2, _] },
      { part: 'fork', box: [-0.13, 0.13, 0.0, 0.66, 0.34, _] },
      ...bikeWheels(0.655, -0.56, 0.21, 0.12)
    ],
    build: b => {
      b.plate(0, 0.345, -0.94, 0.19, 0.15, -1, 'plate2', 'body', -0.28)
    },
    tris: [15000, 3000, 420],
    wheelTris: [1900, 360, 60]
  },
  auto: {
    source: 'auto',
    length: 2.7,
    without: /MiniGun01/,
    rules: [
      { match: /BodyAcc_14/, box: [_, _, 0.5, _, _, 0.8], drop: true },
      { match: /Fron_W|FrontSus|TukBody1\//, part: 'fork' },
      { match: /TukBody1\//, part: 'fork' },
      { match: /Handle\//, part: 'fork' },
      { match: /number|Number|Plate/, box: [_, _, _, _, 0.9, _], drop: true },
      { match: /BW_01/, part: 'wheelR*' },
      { match: /Fron_W/, part: 'wheelF' },
      { match: /Headglass/, look: LOOK.lens },
      { match: /Tail_L/, code: 'tail' },
      { match: /Sideindicate/, code: 'signal' },
      { match: /Winshield\//, look: LOOK.glass }
    ],
    build: b => {
      buildAutoHood(b)
      b.plate(0, 0.52, -1.335, 0.34, 0.2, -1, 'yellowPlate2')
      b.plate(0, 1.08, 1.1, 0.34, 0.08, 1, 'yellowPlate', 'body', 0.2)
    },
    tris: [20000, 3800, 520],
    wheelTris: [900, 200, 40],
    texture: 256,
    images: [
      { match: /TireandSeats/, size: 512 },
      {
        match: /Tuk_Bdy/,
        size: 1024,
        ops: [
          { op: 'fill', rect: [0.24, 0.03, 0.32, 0.125], color: '#b80000' },
          { op: 'fill', rect: [0.25, 0.3, 0.32, 0.39], color: '#b80000' },
          { op: 'fill', rect: [0.435, 0.335, 0.47, 0.375], color: '#b80000' },
          { op: 'paint', hue: 0, tol: 0.05, sat: 0.5 }
        ]
      }
    ],
    keepInside: /fork/
  },
  alto: {
    source: 'alto',
    forward: turn(90),
    length: 3.1,
    mirror: true,
    rules: [
      { match: /carpaint/, look: { ...paint } },
      {
        match: /carpaint/,
        box: [-0.65, 0.65, 0.36, 0.6, _, -1.4],
        count: [5000, 99999],
        drop: true
      },
      { match: /carpaint/, box: [-0.65, 0.65, 0.36, 0.6, _, -1.4], look: LOOK.plastic },
      { match: /Architectural_Glass|Transparent_Glass/, look: LOOK.glass },
      {
        match: /Transparent_Glass|Object_22/,
        box: [_, _, 0.6, 1.1, 0.95, _],
        look: { ...LOOK.lens }
      },
      { match: /chrome_red|red_glass/, look: LOOK.tail },
      { match: /chrome_red|red_glass/, box: [_, _, _, _, 0, _], look: orange, code: 'signal' },
      { match: /\|chrome\|/, box: [-0.13, 0.13, 0.5, 1.2, 1, _], size: 0.2, drop: true },
      { match: /\|chrome\|/, box: [-0.13, 0.13, 0.5, 1.2, _, -1.2], size: 0.2, drop: true },
      { match: /chrome_orage/, look: orange, code: 'signal' },
      ...wheels(1.06, -1.21, 0.24, 0.6, 0.86),
      ...doors(
        0.66,
        0.5,
        [
          [-0.217, 0.355],
          [0.61, 0.355],
          [0.69, 0.756],
          [0.65, 1.04],
          [-0.225, 1.04]
        ],
        [
          [-0.225, 1.04],
          [0.65, 1.04],
          [0, 1.547],
          [-0.23, 1.547]
        ]
      )
    ],
    keepInside: /door/,
    build: b => {
      b.plate(0, 0.36, 1.56, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.73, -1.55, 0.5, 0.11, -1, 'plate')
    },
    skin: 0.62,
    tris: [20000, 3600, 480],
    texture: 128,
    images: [{ match: /pneu/, size: 256 }]
  },
  hatch: {
    source: 'hatch',
    forward: turn(90),
    length: 3.85,
    mirror: true,
    rules: [
      { match: /GLASS/, look: LOOK.glass },
      { match: /headlights_GLASS/, look: LOOK.cover },
      { match: /door_f[lr]/, part: 'doorF*' },
      { match: /door_r[lr]/, part: 'doorR*' },
      { match: /door_rear/, part: 'boot' },
      { match: /hood/, part: 'bonnet' },
      { cut: true, box: [0.4, 0.85, 0.6, 1.02, _, -1.45], code: 'tail' },
      { cut: true, box: [-0.85, -0.4, 0.6, 1.02, _, -1.45], code: 'tail' },
      ...wheels(1.095, -1.325, 0.29, 0.58, 0.83)
    ],
    build: b => {
      b.plate(0, 0.48, 1.94, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.81, -1.905, 0.5, 0.11, -1, 'plate')
    },
    tris: [14000, 3600, 480],
    texture: 1024,
    images: [
      { match: /body/, ops: [{ op: 'light', val: 0.5 }] },
      { match: /INTERIOR/, size: 256, ops: [{ op: 'gain', by: 1.35 }] }
    ],
    keepInside: /door/
  },
  sedan: {
    source: 'sedan',
    length: 4.2,
    mirror: true,
    without: /number_plate|suzuki_logo|esteem_logo/,
    rules: [
      { match: /back_(light|side)|trunk_light/, code: 'tail' },
      { match: /front_light_(cover|bulbs)|front_light_main/, code: 'head' },
      { match: /front_light_cover/, look: LOOK.cover },
      { match: /back_light_cover/, look: { ...LOOK.tail } },
      { match: /front_side_light/, code: 'signal' },
      { match: /plastic_trans/, box: [_, _, _, _, _, -1.7], look: { ...LOOK.tail } },
      { match: /plastic_trans_refl/, drop: true },
      { match: /glass_low/, look: LOOK.glass },
      { match: /glass_trim/, drop: true },
      { match: /front_door/, part: 'doorF*' },
      { match: /back_door/, part: 'doorR*' },
      { match: /steer_wheel/, part: 'steer' },
      ...wheels(1.32, -1.195, 0.29, 0.58, 0.83)
    ],
    build: b => {
      b.badge(0, 0.615, 1.995, 0.035, 1)
      b.plate(0, 0.41, 2.115, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.72, -2.02, 0.5, 0.11, -1, 'plate')
    },
    keepInside: /door/,
    tris: [24000, 3800, 500],
    texture: 512,
    images: [
      { match: /paint_low/, ops: [{ op: 'paint', hue: 0.15, tol: 0.09, sat: 0.2 }] },
      { match: /interior/, size: 256 },
      { match: /tyre|disc/, size: 256 },
      { match: /./, size: 128 }
    ]
  },
  taxi: {
    source: 'taxi',
    length: 4.25,
    mirror: true,
    without: /Nomer_low|Lable_low/,
    rules: [
      { match: /Glass_low/, look: LOOK.glass },
      { match: /Fara_1/, look: LOOK.cover },
      { match: /Fonar_low/, look: LOOK.tail },
      { match: /Povorotnik/, code: 'signal' },
      { match: /Fara_lamp|Fara_2/, code: 'head' },
      { match: /Dver_[12]_low/, box: [_, _, _, _, -0.27, _], part: 'doorF*' },
      { match: /Dver_[12]_low/, box: [_, _, _, _, _, -0.1], part: 'doorR*' },
      ...wheels(1.31, -1.3, 0.31, 0.55, 0.9)
    ],
    build: b => {
      b.badge(0, 0.685, 2.085, 0.05, 1)
      b.badge(0, 0.93, -2.085, 0.04, -1)
      b.plate(0, 0.42, 2.115, 0.5, 0.11, 1, 'yellowPlate')
      b.plate(0, 0.6, -2.14, 0.5, 0.11, -1, 'yellowPlate')
    },
    keepInside: /door/,
    tris: [20000, 3800, 500],
    texture: 1024,
    images: [
      { match: /Kuzov1/, ops: [{ op: 'paint', hue: 0.99, tol: 0.09, sat: 0.3 }] },
      { match: /Podveska/, size: 256 }
    ]
  },
  ambassador: {
    source: 'ambassador',
    forward: turn(90),
    length: 4.32,
    without: /Plane_6/,
    rules: [
      { match: /Car_Paint/, look: { ...paint } },
      { match: /Smuged/, look: { ...LOOK.lens } },
      {
        match: /Smuged/,
        box: [_, _, _, 0.7, 1.5, _],
        look: { color: [0.75, 0.25, 0.02], rough: 0.2 },
        code: 'signal'
      },
      { match: /Smuged/, box: [_, _, _, _, _, -1.5], look: LOOK.tail },
      { match: /Steel/, look: LOOK.chrome },
      { match: /Glass_dark/, look: LOOK.glass },
      { match: /Metal_Black_Dixon/, look: LOOK.rubber },
      { match: /Black_Metal/, look: LOOK.steel },
      ...wheels(1.44, -1.095, 0.335, 0.6, 0.84),
      ...doors(
        0.68,
        0.5,
        [
          [-0.027, 0.417],
          [0.921, 0.417],
          [0.921, 1.041],
          [-0.027, 1.041]
        ],
        [
          [-0.027, 1.041],
          [0.921, 1.041],
          [0.623, 1.474],
          [-0.027, 1.474]
        ]
      )
    ],
    keepInside: /door/,
    build: b => {
      steering(b, -0.36, 1.0, 0.52, 0.2, 1.05)
      b.box(-0.68, 0.84, 0.62, 0.68, 1.075, 0.9, LOOK.vinyl, 0.05)
      // Closes the gap to the engine bay.
      b.box(-0.7, 0.4, 0.88, 0.7, 1.06, 1.08, LOOK.dark, 0.03)
      b.box(-0.62, 0.52, -0.05, 0.62, 0.72, 0.46, LOOK.vinyl, 0.06)
      b.box(-0.62, 0.66, -0.22, 0.62, 1.16, -0.04, LOOK.vinyl, 0.06)
      b.box(-0.62, 0.52, -0.95, 0.62, 0.74, -0.42, LOOK.vinyl, 0.06)
      b.box(-0.62, 0.7, -1.12, 0.62, 1.16, -0.94, LOOK.vinyl, 0.06)
      b.box(-0.72, 0.3, -1.2, 0.72, 0.34, 0.95, LOOK.dark)
      b.plate(0, 0.365, 2.05, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.795, -2.05, 0.46, 0.1, -1, 'plate')
    },
    tris: [22000, 3800, 500]
  },
  bolero: {
    source: 'bolero',
    forward: [-0.005, 0.021, 1],
    up: [-0.187, 0.982, -0.021],
    length: 4.35,
    shift: [0, -0.13, 0],
    level: true,
    palette: { paint: [0.077, 0.04], sat: 0.22 },
    without: /Ground|Rock|RoofRack|Bag|Cube\.002|Plane\.00[34]\//,
    rules: [
      { match: /Glass/, look: LOOK.glass },
      { match: /Plane\.002/, box: [_, _, _, _, 1.9, _], code: 'head' },
      ...wheels(1.525, -0.82, 0.355, 0.47, 0.88),
      ...doors(
        0.66,
        0.5,
        [
          [-0.014, 0.472],
          [0.949, 0.472],
          [0.949, 1.095],
          [-0.014, 1.095]
        ],
        [
          [-0.014, 1.095],
          [0.949, 1.095],
          [0.569, 1.547],
          [-0.014, 1.547]
        ]
      )
    ],
    keepInside: /door/,
    build: boleroExtras,
    wheelTris: [1900, 220, 30],
    tris: [20000, 3800, 500]
  },
  police: {
    source: 'bolero',
    forward: [-0.005, 0.021, 1],
    up: [-0.187, 0.982, -0.021],
    length: 4.35,
    shift: [0, -0.13, 0],
    level: true,
    palette: { paint: [0.077, 0.04], sat: 0.22 },
    without: /Ground|Rock|RoofRack|Bag|Cube\.002|Plane\.00[34]\//,
    rules: [
      { match: /Glass/, look: LOOK.glass },
      { match: /Plane\.002/, box: [_, _, _, _, 1.9, _], code: 'head' },
      ...wheels(1.525, -0.82, 0.355, 0.47, 0.88),
      ...doors(
        0.66,
        0.5,
        [
          [-0.014, 0.472],
          [0.949, 0.472],
          [0.949, 1.095],
          [-0.014, 1.095]
        ],
        [
          [-0.014, 1.095],
          [0.949, 1.095],
          [0.569, 1.547],
          [-0.014, 1.547]
        ]
      )
    ],
    keepInside: /door/,
    build: b => {
      boleroExtras(b)
      lightBar(b, 0, 1.72, 0.35, 1.15)
    },
    decals: [
      { tex: 'd:police', from: 'left', rect: [0.98, 0.66, 0.08, 0.86] },
      { tex: 'd:police', from: 'right', rect: [0.08, 0.66, 0.98, 0.86] },
      { tex: 'd:policeHindi', from: 'left', rect: [-0.95, 0.96, -1.72, 1.1] },
      { tex: 'd:policeHindi', from: 'right', rect: [-1.72, 0.96, -0.95, 1.1] },
      { tex: 'd:stripe', from: 'left', rect: [2.02, 0.875, -1.78, 0.94] },
      { tex: 'd:stripe', from: 'right', rect: [-1.78, 0.875, 2.02, 0.94] },
      { tex: 'd:police', from: 'top', rect: [-0.42, 1.62, 0.42, 1.36], depth: [0.8, 1.35] }
    ],
    wheelTris: [1900, 220, 30],
    tris: [20000, 3800, 500]
  },
  thar: {
    source: 'thar',
    length: 3.9,
    mirror: true,
    rules: [
      { match: /GLASS/, look: LOOK.glass },
      { match: /1_low|2_low|3_low\.001|4_low_|4_low\.00[0-4]|5_low_/, code: 'paint' },
      { match: /2_low_Plane\.050/, box: [_, _, 0.95, _, -1.85, -0.5], look: LOOK.dark },
      { cut: true, box: [0.3, 0.62, 0.98, 1.3, 1.5, _], code: 'head' },
      { cut: true, box: [-0.62, -0.3, 0.98, 1.3, 1.5, _], code: 'head' },
      { cut: true, box: [0.58, 0.8, 0.95, 1.2, _, -1.86], code: 'tail' },
      { cut: true, box: [-0.8, -0.58, 0.95, 1.2, _, -1.86], code: 'tail' },
      ...wheels(1.27, -1.33, 0.53, 0.45, 1.12)
    ],
    fix: m => smallerWheels(0.78)(straighten(2.6)(m)),
    build: b => {
      b.plate(0, 0.72, 1.98, 0.5, 0.11, 1, 'plate')
      b.plate(0.35, 0.72, -1.99, 0.34, 0.2, -1, 'plate2')
    },
    tris: [22000, 3800, 500],
    wheelTris: [2300, 220, 32],
    texture: 720
  },
  fortuner: {
    source: 'fortuner',
    length: 4.8,
    mirror: true,
    rules: [
      { match: /varnish/, look: { ...paint } },
      { match: /\|glass\|/, look: LOOK.glass },
      { match: /blinker/, code: 'signal' },
      { match: /brakelights/, code: 'tail' },
      { match: /front_lamps/, look: LOOK.lens },
      { match: /rearlights_white/, code: 'reverse' },
      { match: /\|(chrome|metal)\|/, look: LOOK.chrome },
      { match: /wheel_metal/, look: LOOK.steel },
      { match: /exterior_chrome/, box: [-0.2, 0.2, _, _, _, _], drop: true },
      {
        match: /exterior_black_plastic/,
        box: [-0.22, 0.22, 0.7, 0.92, 2.2, 2.45],
        count: [150, 320],
        drop: true
      },
      { match: /driving_wheel/, part: 'steer' },
      ...wheels(1.48, -1.37, 0.38, 0.6, 0.95),
      ...doors(
        0.74,
        0.55,
        [
          [-0.117, 0.309],
          [0.949, 0.309],
          [0.949, 1.13],
          [-0.141, 1.13]
        ],
        [
          [-0.141, 1.13],
          [0.949, 1.13],
          [0.23, 1.547],
          [-0.157, 1.547]
        ]
      )
    ],
    keepInside: /door/,
    build: b => {
      b.plate(0, 0.6, 2.415, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.9, -2.37, 0.5, 0.11, -1, 'plate')
      b.badge(0, 0.805, 2.405, 0.055, 1)
      b.badge(0, 1.01, -2.33, 0.045, -1)
    },
    tris: [24000, 4000, 520],
    wheelTris: [1500, 200, 32]
  },
  sports: {
    source: 'sports',
    forward: turn(180),
    length: 4.4,
    without: /car_shadow/,
    rules: [
      { match: /car_tire/, look: LOOK.rubber },
      { match: /clearcoat/, look: { ...paint }, inflate: 0.007 },
      { match: /car_glass/, look: { ...LOOK.glass, glass: false } },
      { cut: true, box: [0.3, 1.0, 0.4, 0.8, 1.3, _], match: /car_body_car_body/, code: 'head' },
      { cut: true, box: [-1.0, -0.3, 0.4, 0.8, 1.3, _], match: /car_body_car_body/, code: 'head' },
      { cut: true, box: [_, _, 0.4, 0.95, _, -1.7], match: /car_body_car_body/, code: 'tail' },
      ...wheels(1.17, -1.35, 0.35, 0.5, 1.07),
      ...doors(
        0.7,
        0.5,
        [
          [-0.434, 0.163],
          [0.678, 0.163],
          [0.732, 0.746],
          [-0.434, 0.746]
        ],
        [
          [-0.434, 0.746],
          [0.732, 0.746],
          [0.271, 1.022],
          [-0.434, 1.022]
        ]
      )
    ],
    keepInside: /door/,
    build: b => {
      b.plate(0, 0.3, 2.21, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.45, -2.2, 0.5, 0.11, -1, 'plate')
    },
    tris: [24000, 4000, 500],
    texture: 512
  },
  bus: {
    source: 'bus',
    forward: turn(-90),
    length: 10.6,
    mirror: true,
    without: /1616862037160/,
    rules: [
      { match: /\|glass\|/, look: LOOK.glass },
      { match: /\|standard\|/, look: { color: [0.62, 0.6, 0.55], rough: 0.4, metal: 0 } },
      { match: /\|standard21\|/, look: { color: [0.55, 0.54, 0.5], rough: 0.5, metal: 0 } },
      {
        match: /\|standard(111|1111)\|/,
        look: { color: [0.015, 0.07, 0.27], rough: 0.4, metal: 0 }
      },
      { match: /\|standard2\|/, look: { color: [0.75, 0.2, 0.02], rough: 0.4, metal: 0 } },
      { match: /\|chrome\|/, look: LOOK.steel },
      { match: /\|seat\|/, look: { color: [0.03, 0.08, 0.2], rough: 0.75, metal: 0 } },
      { match: /\|material_7\|/, look: LOOK.steel },
      { match: /\|light\|/, look: { color: [0.9, 0.85, 0.7] } },
      { cut: true, box: [0.4, 1.05, 0.6, 0.95, 5.05, _], look: LOOK.lens },
      { cut: true, box: [-1.05, -0.4, 0.6, 0.95, 5.05, _], look: LOOK.lens },
      { cut: true, box: [0.75, 1.15, 0.7, 1.35, _, -5.15], look: LOOK.tail },
      { cut: true, box: [-1.15, -0.75, 0.7, 1.35, _, -5.15], look: LOOK.tail },
      { match: /\|material\|/, part: 'wheelF*' },
      { match: /\|material_4\|/, part: 'wheelR*' },
      // The front door has two leaves that fold into the stairwell.
      { cut: true, box: [0.95, 1.12, 0.3, 2.1, 4.045, 4.63], part: 'doorFL' },
      { cut: true, box: [0.95, 1.12, 0.3, 2.1, 3.5, 4.045], part: 'doorFL2' }
    ],
    keepInside: /door/,
    build: b => {
      roofRack(b, 0.85, 2.62, -4.2, 1.2)
      b.decal(
        'd:route',
        [-0.62, 2.3, 5.245],
        [0.62, 2.3, 5.245],
        [0.62, 2.58, 5.215],
        [-0.62, 2.58, 5.215]
      )
      b.plate(0, 0.47, 5.33, 0.5, 0.12, 1, 'yellowPlate')
      b.plate(0, 0.9, -5.33, 0.42, 0.24, -1, 'yellowPlate2')
    },
    decals: [
      { tex: 'd:blue', from: 'left', rect: [5.2, 0.24, -5.3, 0.6] },
      { tex: 'd:blue', from: 'right', rect: [-5.3, 0.24, 5.2, 0.6] },
      { tex: 'd:roadways', from: 'left', rect: [2.1, 0.62, -1.3, 1.08] },
      { tex: 'd:roadways', from: 'right', rect: [-1.3, 0.62, 2.1, 1.08] }
    ],
    tris: [24000, 4800, 640],
    texture: 256,
    images: [{ match: /./, ops: [{ op: 'hue', hue: 0.58, to: '#8b8d8e', tol: 0.12 }] }],
    reach: 1.8
  },
  minibus: {
    source: 'minibus',
    forward: turn(-90),
    length: 7,
    mirror: true,
    rules: [
      { match: /M_Glass/, look: LOOK.glass },
      {
        match: /\|Grey\|/,
        look: { color: [0.8, 0.78, 0.72], rough: 0.35, metal: 0, code: 'paint' }
      },
      {
        match: /\|(red\.001|red\.002)\|/,
        look: { color: [0.38, 0.03, 0.02], rough: 0.4, metal: 0 }
      },
      { match: /Metall/, look: LOOK.steel },
      { match: /\|Material\|/, look: { color: [0.3, 0.31, 0.32], rough: 0.5, metal: 0.3 } },
      { match: /\|material\|/, look: LOOK.tail },
      { match: /\|(None|wight)\|/, box: [_, _, _, _, 3, _], look: LOOK.lens },
      ...wheels(2.065, -1.565, 0.46, 0.9, 1.4),
      { slice: true, box: [-1.4, -1.1, 1.0, 2.34, 2.14, 2.88], part: 'doorFR' }
    ],
    keepInside: /door/,
    build: b => {
      roofRack(b, 0.9, 2.93, -2.7, 1.4)
      steering(b, -0.7, 1.35, 2.7, 0.23, 0.7)
      for (const z of [1.2, 0.45, -0.3, -1.05, -1.8, -2.55])
        for (const x of [-0.72, 0.72]) {
          b.box(x - 0.42, 1.0, z - 0.2, x + 0.42, 1.12, z + 0.22, LOOK.vinyl, 0.04)
          b.box(x - 0.42, 1.1, z - 0.28, x + 0.42, 1.72, z - 0.17, LOOK.vinyl, 0.04)
        }
      b.box(-1.05, 0.62, 2.0, -0.35, 1.6, 2.15, LOOK.vinyl, 0.05)
      b.decal(
        'd:miniroute',
        [-0.5, 2.7, 3.24],
        [0.5, 2.7, 3.24],
        [0.5, 2.86, 3.2],
        [-0.5, 2.86, 3.2]
      )
      b.plate(0, 0.65, 3.47, 0.5, 0.12, 1, 'yellowPlate')
      b.plate(0, 0.9, -3.47, 0.42, 0.24, -1, 'yellowPlate2')
    },
    decals: [
      { tex: 'd:yatra', from: 'left', rect: [-0.6, 1.02, -3.0, 1.36] },
      { tex: 'd:yatra', from: 'right', rect: [-2.6, 1.02, 0.6, 1.36] }
    ],
    tris: [22000, 4200, 560],
    reach: 1.8
  },
  truck: {
    source: 'truck',
    forward: turn(55.8),
    length: 8.4,
    without: /Mat_2/,
    rules: [
      { match: /Mat_1/, look: LOOK.glass },
      { match: /WHEEL/, box: [_, _, _, _, 1.5, _], part: 'wheelF*' },
      { match: /WHEEL/, box: [_, _, _, _, -1.7, 0], part: 'wheelR*' },
      { match: /WHEEL/, box: [_, _, _, _, _, -1.7], part: 'wheelS*' },
      { match: /material_3/, box: [_, _, 0.8, 1.2, 3.7, 3.9], code: 'head' },
      { match: /material_3/, box: [_, _, 0.8, 1.05, _, -3.55], code: 'tail' },
      { slice: true, box: [1.0, 1.3, 1.25, 2.47, 2.79, 3.62], part: 'doorFL' },
      { slice: true, box: [-1.3, -1.0, 1.25, 2.47, 2.79, 3.62], part: 'doorFR' }
    ],
    keepInside: /door/,
    build: b => {
      steering(b, -0.55, 1.62, 3.32, 0.24, 0.65)
      b.decal(
        'd:tailboard',
        [1.02, 1.34, -4.135],
        [-1.02, 1.34, -4.135],
        [-1.02, 2.1, -4.135],
        [1.02, 2.1, -4.135]
      )
      b.plate(0, 1.0, -4.1, 0.42, 0.24, -1, 'yellowPlate2')
      b.plate(0, 0.72, 4.2, 0.5, 0.12, 1, 'yellowPlate')
    },
    tris: [22000, 5200, 700],
    texture: 1024,
    images: [
      { match: /WHEEL/, size: 256, repeat: 1 },
      { match: /material_3/, ops: [{ op: 'gain', by: 1.25 }] },
      { match: /^material$/, repeat: 3, ops: [{ op: 'gain', by: 1.5, gamma: 0.9 }] }
    ],
    reach: 1.8
  },
  tractor: {
    source: 'tractor',
    length: 3.6,
    rules: [
      { match: /small_wheels/, box: [0.5, 0.9, _, _, _, _], part: 'wheelF*' },
      ...wheels(1.425, -0.59, 0.375, 0.48, 0.9, 0.585)
    ],
    build: b => {
      buildTrolley(b)
      b.plate(0, 0.72, -5.62, 0.42, 0.24, -1, 'yellowPlate2', 'trolley')
    },
    tris: [26000, 5600, 800],
    wheelTris: [1800, 260, 36],
    texture: 512,
    images: [
      { match: /hull|mudguard|roof/, size: 512, ops: [{ op: 'gain', by: 2.1, gamma: 0.85 }] },
      { match: /./, size: 320, ops: [{ op: 'gain', by: 2.1, gamma: 0.85 }] }
    ]
  },
  tempo: {
    source: 'tempo',
    forward: turn(180),
    length: 3.8,
    without: /engine_36|air purifier/,
    rules: [
      { match: /windshield|wind shield/, look: LOOK.glass },
      { match: /wind shield_54/, move: [0, -0.02, -0.055] },
      { match: /windshield grill/, look: LOOK.steel },
      { match: /carroceria\.004/, look: { ...paint } },
      { match: /Cargo box/, look: { color: [0.045, 0.11, 0.2], rough: 0.5, metal: 0.1 } },
      { match: /head light/, look: LOOK.lens },
      { match: /indicator light/, look: orange, code: 'signal' },
      { match: /tail light/, look: LOOK.tail },
      { match: /grill_41/, look: LOOK.plastic },
      { match: /seats/, look: LOOK.vinyl },
      { match: /Circle\.0(21|32|63|15)_/, look: LOOK.steel },
      { match: /door/, box: [_, _, 0.3, _, _, _], part: 'doorF*' },
      ...wheels(1.415, -0.97, 0.305, 0.27, 0.62)
    ],
    build: b => {
      steering(b, -0.38, 1.18, 1.06, 0.19, 0.8)
      b.box(-0.66, 0.95, 1.2, 0.66, 1.2, 1.55, LOOK.plastic, 0.05)
      buildSacks(b, 0.68, 0.7, -1.7, 0.1)
      b.badge(0, 0.955, 1.885, 0.06, 1)
      b.plate(0, 0.45, 1.915, 0.5, 0.11, 1, 'yellowPlate')
      b.plate(0, 0.5, -1.93, 0.42, 0.11, -1, 'yellowPlate')
    },
    keepInside: /door/,
    texture: 256,
    tris: [22000, 4000, 520]
  },
  ambulance: {
    source: 'ambulance',
    forward: turn(45),
    length: 3.4,
    mirror: true,
    without: /Object_(18|134|137|12|35|38|58)#/,
    rules: [
      { match: /Material_326/, look: LOOK.glass },
      { match: /S_Boya/, look: { ...paint } },
      { match: /\|Lights\|/, look: LOOK.lens },
      { match: /\|Signal\|/, look: orange, code: 'signal' },
      { match: /\|Stop\|/, look: LOOK.tail },
      { match: /\|Rims\|/, look: LOOK.steel },
      { match: /\|Tires\|/, look: LOOK.rubber },
      { match: /\|(Gray|mirror)\|/, look: LOOK.plastic },
      { match: /Wheel Stee/, part: 'steer' },
      ...wheels(0.94, -0.94, 0.3, 0.36, 0.84),
      ...doors(
        0.58,
        0.45,
        [
          [0.482, 0.715],
          [1.49, 0.715],
          [1.49, 1.257],
          [0.482, 1.257]
        ],
        [
          [0.482, 1.257],
          [1.49, 1.257],
          [1.125, 1.71],
          [0.482, 1.71]
        ]
      )
    ],
    keepInside: /door/,
    fix: straighten(1.88),
    build: b => {
      lightBar(b, 0, 1.92, 0.75, 0.95)
      b.plate(0, 0.62, 1.7, 0.46, 0.1, 1, 'yellowPlate')
      b.plate(0, 0.98, -1.625, 0.46, 0.1, -1, 'yellowPlate')
    },
    decals: [
      { tex: 'd:ambulanceMirror', from: 'front', rect: [-0.42, 1.03, 0.42, 1.16], depth: [1.2, 2] },
      { tex: 'd:ambulance', from: 'left', rect: [0.3, 0.92, -1.3, 1.16] },
      { tex: 'd:ambulance', from: 'right', rect: [-1.3, 0.92, 0.3, 1.16] },
      { tex: 'd:star', from: 'left', rect: [0.95, 0.62, 0.55, 1.02] },
      { tex: 'd:star', from: 'right', rect: [0.55, 0.62, 0.95, 1.02] },
      { tex: 'd:ambulanceHindi', from: 'back', rect: [0.4, 1.04, -0.4, 1.17] }
    ],
    tris: [24000, 4000, 520]
  },
  tourBoat: {
    length: 9,
    rules: [],
    build: buildTourBoat,
    tris: [16000, 4600, 800],
    reach: 1.6
  },
  speedBoat: {
    source: 'speedBoat',
    length: 7,
    without: /Alphas/,
    rules: [
      { match: /\|Glass\|/, look: LOOK.glass },
      // Maker's marks sit on their own patches.
      ...patches([0.03, 0.02, 0.17, 0.11], [0.09, 0.14, 0.24, 0.22], [0.39, 0.24, 0.66, 0.35]),
      { uv: [0.34, 0.35, 0.73, 0.49], count: [1, 400], drop: true },
      { match: /Yamaha_Base/, count: [1500, 99999], size: 0.35, drop: true }
    ],
    tris: [22000, 4200, 520],
    texture: 512,
    images: [
      {
        match: /Base/,
        ops: [{ op: 'fill', rect: [0.47, 0.88, 0.62, 0.93], color: '#141416' }]
      }
    ]
  },
  policeBoat: {
    source: 'policeBoat',
    length: 8.4,
    mirror: true,
    rules: patches(
      [0.23, 0, 0.56, 0.135],
      [0.62, 0.13, 0.95, 0.245],
      [0.74, 0.3, 1, 0.46],
      [0.72, 0.48, 1, 0.65],
      [0.2, 0.52, 0.7, 0.69],
      [0.8, 0.75, 1, 0.8],
      [0.66, 0.87, 0.89, 0.96]
    ),
    build: b => lightBar(b, 0, 2.62, 0.55, 1.1),
    decals: [
      { tex: 'd:police', from: 'left', rect: [0.4, 1.02, -1.9, 1.24], depth: [0.6, 2] },
      { tex: 'd:police', from: 'right', rect: [-1.9, 1.02, 0.4, 1.24], depth: [-2, -0.6] }
    ],
    tris: [22000, 4200, 520],
    texture: 576,
    images: [
      {
        match: /./,
        ops: [{ op: 'hue', hue: 0.96, to: '#1d3f86', tol: 0.12 }]
      }
    ]
  },
  plane: {
    source: 'plane',
    forward: turn(90),
    length: 7.3,
    without: /fuse\.png/,
    rules: [
      { match: /transparent/, look: LOOK.glass },
      // The cabin door was modelled open, so it swings shut about its front hinge.
      ...['DefaultWhite\\|', 'interior', 'transparentExt'].map(n => ({
        match: new RegExp(n),
        cut: true,
        box: [-1.5, -0.585, 0.98, 2.1, 1.1, 1.9],
        swing: DOOR
      })),
      { match: /GreenTrs/, look: { color: [0.01, 0.4, 0.05], rough: 0.2 } },
      { match: /RedTrs/, look: { color: [0.5, 0.01, 0.01], rough: 0.2 }, code: 'red' },
      { part: 'wheelF', box: [-0.13, 0.13, -0.1, 0.5, 2.55, 3.15] },
      { part: 'wheelR*', box: [1.5, 1.8, -0.1, 0.5, 0.6, 1.15] },
      { part: 'wheelR*', box: [-1.8, -1.5, -0.1, 0.5, 0.6, 1.15] },
      { part: 'prop', box: [-1.2, 1.2, 0.1, 2.3, 3.375, _] }
    ],
    pivots: { prop: [0, 1.185, 3.45] },
    tris: [26000, 4600, 600],
    texture: 64,
    images: [
      {
        match: /^DefaultWhite$/,
        size: 576,
        ops: [
          { op: 'fill', rect: [0.47, 0.67, 0.52, 0.72], color: '#d2d1ce' },
          { op: 'fill', rect: [0.55, 0.825, 0.6, 0.87], color: '#d2d1ce' },
          { op: 'fill', rect: [0.28, 0.675, 0.33, 0.705], color: '#d2d1ce' },
          { op: 'fill', rect: [0.73, 0.82, 0.79, 0.86], color: '#d2d1ce' },
          { op: 'fill', rect: [0.14, 0.725, 0.2, 0.739], color: '#d2d1ce' },
          { op: 'fill', rect: [0.88, 0.875, 0.93, 0.89], color: '#d2d1ce' }
        ]
      },
      { match: /interior|seats|model|profil/, size: 128 }
    ]
  },
  heli: {
    source: 'heli',
    forward: turn(-90),
    length: 10.6,
    shift: [1.055, 0, 0],
    rules: [
      {
        match: /elise/,
        look: { color: [0.02, 0.02, 0.022], rough: 0.5, metal: 0.2 },
        part: 'rotor'
      },
      { match: /\|rotor\|/, look: { color: [0.05, 0.05, 0.055], rough: 0.45, metal: 0.4 } },
      { match: /\|rotor\|/, box: [_, _, _, _, _, -3.5], part: 'tail' },
      { match: /\|glass\|/, look: LOOK.glass },
      { match: /\|black\|/, look: LOOK.plastic },
      { match: /\|interior\|/, look: LOOK.vinyl }
    ],
    pivots: { rotor: [0, 2.65, 1.14] },
    tris: [24000, 4400, 560],
    texture: 512,
    images: [
      {
        match: /body/,
        ops: [
          { op: 'fill', rect: [0.09, 0.36, 0.3, 0.6], color: '#0879dd' },
          { op: 'paint', hue: 0.575, tol: 0.08, sat: 0.5 }
        ]
      }
    ],
    reach: 1.8
  },
  airliner: {
    source: 'airliner',
    forward: turn(-90),
    length: 37.5,
    without: /cockpit|main_panel|fabrics|leather|dash_bored|Fabric|floor|a random|chair/,
    rules: [
      { match: /\|tail\|/, look: { color: [0.2, 0.012, 0.024], rough: 0.35, metal: 0 } },
      { match: /\|white\|/, look: { color: [0.72, 0.73, 0.74], rough: 0.32, metal: 0 } },
      { match: /Rubber/, look: LOOK.rubber },
      { match: /metal_1|gen_grey|dark_grew|\|grey\|/, plain: true }
    ],
    decals: [
      { tex: 'd:airline', from: 'left', rect: [13.2, 4.1, 5.2, 5.1], depth: [0.8, 3] },
      { tex: 'd:airline', from: 'right', rect: [5.2, 4.1, 13.2, 5.1], depth: [-3, -0.8] },
      { tex: 'd:sun', from: 'left', rect: [-14.6, 6.4, -17.4, 9.2], depth: [-0.4, 0.6] },
      { tex: 'd:sun', from: 'right', rect: [-17.4, 6.4, -14.6, 9.2], depth: [-0.6, 0.4] }
    ],
    tris: [14000, 4400, 800],
    texture: 768,
    images: [
      {
        match: /fuselarge/,
        ops: [
          { op: 'fill', rect: [0.015, 0.62, 0.06, 0.76], color: '#e4e9f2' },
          { op: 'fill', rect: [0.265, 0.62, 0.305, 0.76], color: '#e4e9f2' },
          { op: 'fill', rect: [0.532, 0.08, 0.605, 0.178], color: '#05164d' },
          { op: 'fill', rect: [0.532, 0.29, 0.605, 0.38], color: '#05164d' },
          { op: 'hue', hue: 0.66, to: '#7d1b2b', tol: 0.09 }
        ]
      }
    ],
    reach: 4
  },
  loco: {
    source: 'loco',
    forward: turn(180),
    length: 20,
    without: /node_[1-5]_/,
    rules: [],
    tris: [16000, 5000, 900],
    images: [{ match: /./, ops: [{ op: 'light', val: 0.6 }] }],
    texture: 1024,
    reach: 2.5
  },
  coach: { length: 22, rules: [], build: buildCoach, tris: [22000, 4000, 400], reach: 2 }
}
