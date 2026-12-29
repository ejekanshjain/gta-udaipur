/** How each vehicle is assembled: which source model, which pieces are wheels, lamps, or doors, and what gets built in code. */

import {
  buildCoach,
  buildErickshaw,
  buildSacks,
  buildTank,
  buildTourBoat,
  buildTrolley,
  cabin,
  garland,
  lightBar,
  nimbuMirchi,
  roofRack,
  wheelArch
} from './bake_vehicles_code'
import { buildMuscle, buildTuner } from './bake_vehicles_coupes'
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
  | { op: 'paint'; hue: number; tol?: number; sat?: number; dark?: number }
  | { op: 'two'; second: string }
  | { op: 'smudge'; rect: [number, number, number, number] }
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
  /** For scans: throws away whatever lies below this plane, given as its upward direction and height in the units of the source. */
  above?: [number, number, number, number]
  /** Pieces thrown away before the model is measured. */
  without?: RegExp
  rules: Rule[]
  build?: (b: Build) => void
  fix?: (m: { corner: number[]; looks: (Look & { image: number; piece?: number })[] }) => {
    corner: number[]
    looks: (Look & { image: number; piece?: number })[]
  }
  /** Sets every wheel on the ground. */
  level?: boolean
  /** Cuts a source with millions of triangles to about this many before anything else. */
  thin?: number
  tris: [number, number, number]
  wheelTris?: [number, number, number]
  texture?: number
  /** Keeps only the used corner of each picture. */
  crop?: boolean
  images?: { match: RegExp; size?: number; repeat?: number; ops?: Repaint[] }[]
  pivots?: Record<string, [number, number, number]>
  /** Parts whose hidden faces must stay, such as doors that open. */
  keepInside?: RegExp
  /** Share of the triangle budget kept for paint and glass, for models with heavy cabins. */
  skin?: number
  /** Longest edge up close, in metres. Large flat panels need corners in the open to be lit right. */
  facet?: number
  /** Longest occlusion ray in metres. */
  reach?: number
  /** Pictures laid over the body. rect is [left, bottom, right, top] in metres, read from outside. */
  decals?: Decal[]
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

/** Rules for a packed model, whose materials and nodes are named by tools/bake_vehicles_lib.ts. */
const packed = (bike = false): Rule[] => [
  { match: /extra/, drop: true },
  { match: /\|(paint|second) rgb/, look: { ...paint } },
  { match: /\|dark/, look: { ...LOOK.glass, glass: false } },
  { match: /\|glass/, look: LOOK.glass },
  { match: /\|head/, code: 'head' },
  { match: /\|tail/, code: 'tail' },
  { match: /\|signal/, code: 'signal' },
  { match: /^steer/, part: bike ? 'fork' : 'steer' },
  { match: /^wheel2/, part: bike ? 'wheelF' : 'wheelFL' },
  { match: /^wheel3/, part: 'wheelFR' },
  { match: /^wheel4/, part: bike ? 'wheelR' : 'wheelRL' },
  { match: /^wheel5/, part: 'wheelRR' }
]

const paint: Partial<Look> = { color: LOOK.paint.color, rough: 0.3, metal: 0, code: 'paint' }
const bikeWheels = (front: number, rear: number, r: number, half: number): Rule[] => [
  { part: 'wheelF', box: [-half, half, -0.1, r * 2 + 0.03, front - r - 0.03, front + r + 0.03] },
  { part: 'wheelR', box: [-half, half, -0.1, r * 2 + 0.03, rear - r - 0.03, rear + r + 0.03] }
]

type Mesh = Parameters<NonNullable<Model['fix']>>[0]

/** The exhaust, crossmembers, and floor pan under a low car, as one dark shape that also hides its riders' shoes. */
const pan = (b: Build, half: number, y0: number, y1: number, z0: number, z1: number) =>
  b.box(-half, y0, z0, half, y1, z1, LOOK.dark, 0.03)

/**
 * Turns outer panels that were saved facing the cabin, or they would be lit as if they were inside it.
 * shell gives how far out, up, and back a panel must lie, and only what is behind z counts.
 */
const outward =
  ([side, top, back]: [number, number, number], z: number) =>
  (m: Mesh) => {
    const c = m.corner
    m.looks.forEach((l, t) => {
      const at = [0, 1, 2].map(a => (c[t * 24 + a] + c[t * 24 + 8 + a] + c[t * 24 + 16 + a]) / 3)
      const axis = Math.abs(at[0]) > side ? 0 : at[2] < -back ? 2 : at[1] > top ? 1 : -1
      if (axis < 0 || at[2] > z || at[1] < 0.35 || l.part.startsWith('wheel')) return
      const n = c[t * 24 + 3 + axis] + c[t * 24 + 11 + axis] + c[t * 24 + 19 + axis]
      if (Math.abs(n) < 1.8 || n * (axis === 1 ? 1 : at[axis]) > 0) return
      for (let k = t * 24; k < t * 24 + 24; k += 8) for (let a = 3; a < 6; a++) c[k + a] *= -1
      // Its own piece, so the bake does not turn it back with its neighbours.
      l.piece = undefined
    })
    return m
  }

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

/** The goods lorry, whose chassis and cab also carry the water tank. */
const LORRY: Model = {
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
  fix: outward([1.12, 9, 9], 2.2),
  facet: 0.42,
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
}

/** The compact saloon that half the taxis in the city are. */
const dzire = (build: (b: Build) => void): Model => ({
  source: 'dzire',
  length: 3.98,
  crop: true,
  rules: [
    ...packed(),
    // Keeps the skin clear of the door trim behind it once both are simplified.
    { match: /\|paint/, inflate: 0.008 },
    { box: [-0.09, 0.09, 0.5, 0.66, 1.9, _], size: 0.17, drop: true },
    ...doors(
      0.7,
      0.54,
      [
        [-0.21, 0.24],
        [0.75, 0.24],
        [0.81, 0.6],
        [0.81, 0.85],
        [0.77, 1],
        [-0.262, 1]
      ],
      [
        [-0.262, 1],
        [0.77, 1],
        [0.64, 1.13],
        [0.38, 1.32],
        [0.08, 1.43],
        [-0.36, 1.43]
      ]
    )
  ],
  keepInside: /door/,
  build: b => {
    b.badge(0, 0.58, 1.985, 0.055, 1)
    pan(b, 0.6, 0.13, 0.28, -1.15, 0.9)
    build(b)
  },
  skin: 0.6,
  tris: [22000, 3800, 500],
  wheelTris: [900, 170, 28]
})

/** The square utility that villages, contractors, and the police drive. */
const utility = (build: (b: Build) => void, decals: Decal[] = []): Model => ({
  source: 'maxitruck',
  length: 4.25,
  crop: true,
  rules: [
    ...packed(),
    { match: /picture/, drop: true },
    // Axle stubs must not swing with the front wheels.
    { match: /^wheel/, cut: true, box: [-0.62, 0.62, _, _, _, _], part: 'body' },
    ...doors(
      0.62,
      0.55,
      [
        [-0.167, 0.44],
        [0.915, 0.44],
        [0.925, 1.082],
        [-0.167, 1.082]
      ],
      [
        [-0.167, 1.082],
        [0.925, 1.082],
        [0.86, 1.14],
        [0.53, 1.653],
        [-0.167, 1.653]
      ]
    )
  ],
  keepInside: /door/,
  build: b => {
    // Dark wheel houses and floor, or you see daylight over the rear wheels.
    b.box(-0.68, 0.4, -1.75, 0.68, 0.8, 0.9, LOOK.dark)
    build(b)
  },
  decals,
  fix: outward([0.76, 1.66, 1.8], -0.15),
  facet: 0.5,
  skin: 0.6,
  tris: [22000, 3900, 500],
  wheelTris: [1100, 200, 30]
})

export const MODELS: Record<string, Model> = {
  bullet: {
    source: 'enfield',
    length: 2.16,
    crop: true,
    rules: [
      ...packed(true),
      { match: /\|metal picture/, look: {}, metal: 0.7, rough: 0.42 },
      { match: /\|plain picture/, rough: 0.6 }
    ],
    build: b => {
      b.plate(0, 0.545, -1.05, 0.2, 0.15, -1, 'plate2', 'body', -0.1)
      b.plate(0, 0.79, 0.62, 0.24, 0.06, 1, 'plate', 'fork', 0.3)
      nimbuMirchi(b, 0.12, 0.72, 0.56)
    },
    tris: [19000, 3600, 440],
    wheelTris: [1700, 420, 60],
    texture: 768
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
    source: 'jupiter',
    forward: [-0.6929, -0.0189, 0.7208],
    up: [-0.0503, 0.9989, 0.0015],
    above: [-0.0385, 0.9992, -0.0108, -7.98],
    length: 1.83,
    // The scan loses the last bit of its tyres with the ground.
    shift: [0, 0.018, 0],
    rules: [
      // It was scanned on its centre stand.
      { cut: true, box: [_, _, _, 0.17, -0.32, 0.12], drop: true },
      { cut: true, box: [_, _, 0.8, _, 0.2, _], part: 'fork' },
      { cut: true, box: [-0.1, 0.1, 0.87, 0.99, 0.36, _], code: 'head' },
      { cut: true, box: [-0.11, 0.11, 0.5, 0.66, _, -0.72], code: 'tail' },
      { cut: true, box: [-0.2, 0.2, _, 0.52, 0.42, _], part: 'fork' },
      { cut: true, box: [-0.075, 0.075, _, 0.44, 0.41, 0.865], part: 'wheelF' },
      { cut: true, box: [-0.075, 0.075, _, 0.44, -0.79, -0.33], part: 'wheelR' }
    ],
    build: b => {
      const tyre = (z: number, y: number, part: string) =>
        b.lathe(
          0,
          y,
          z,
          [
            [-0.03, 0.175],
            [-0.046, 0.19],
            [-0.03, 0.205],
            [0, 0.211],
            [0.03, 0.205],
            [0.046, 0.19],
            [0.03, 0.175]
          ],
          { ...LOOK.rubber, part },
          26
        )
      tyre(0.655, 0.211, 'wheelF')
      tyre(-0.556, 0.211, 'wheelR')
      b.plate(0, 0.875, 0.575, 0.24, 0.05, 1, 'plate', 'body', 0.35)
      b.plate(0, 0.44, -0.86, 0.19, 0.15, -1, 'plate2', 'body', -0.25)
    },
    images: [
      {
        match: /./,
        ops: [
          { op: 'smudge', rect: [0.126, 0.418, 0.163, 0.458] },
          { op: 'smudge', rect: [0.716, 0.723, 0.752, 0.752] },
          { op: 'smudge', rect: [0.2, 0.96, 0.226, 0.988] },
          { op: 'smudge', rect: [0.05, 0.624, 0.066, 0.635] },
          { op: 'smudge', rect: [0.836, 0.925, 0.872, 0.943] },
          { op: 'fill', rect: [0.026, 0.592, 0.08, 0.61], color: '#c9c7c0' },
          { op: 'fill', rect: [0, 0.918, 0.036, 0.964], color: '#c9c7c0' },
          { op: 'paint', hue: 0.59, tol: 0.16, sat: 0.2, dark: 0.05 }
        ]
      }
    ],
    tris: [17000, 3300, 420],
    wheelTris: [1300, 300, 50],
    texture: 1024
  },
  escooter: {
    source: 'escooter',
    length: 1.83,
    crop: true,
    rules: packed(true),
    build: b => {
      b.plate(0, 0.46, -0.915, 0.2, 0.15, -1, 'plate2', 'body', -0.35)
    },
    tris: [16000, 3200, 420],
    wheelTris: [1500, 360, 60]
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
    source: 'tuktuk',
    length: 2.68,
    crop: true,
    rules: [
      ...packed(true).map(r => (r.part === 'wheelR' ? { ...r, part: 'wheelRL' } : r)),
      // The mudguard turns with the front wheel.
      { match: /^body/, cut: true, box: [-0.16, 0.16, 0.05, 0.62, 1.0, _], part: 'fork' }
    ],
    build: b => {
      const bar: Look = { ...LOOK.steel, part: 'fork' }
      b.tube(
        [
          [-0.28, 1.0, 0.62],
          [-0.1, 1.02, 0.72],
          [0.1, 1.02, 0.72],
          [0.28, 1.0, 0.62]
        ],
        0.014,
        bar,
        6
      )
      b.tube(
        [
          [0, 1.02, 0.72],
          [0, 0.5, 0.86]
        ],
        0.03,
        bar,
        8
      )
      for (const s of [1, -1])
        b.tube(
          [
            [s * 0.19, 1.01, 0.67],
            [s * 0.31, 0.995, 0.6]
          ],
          0.02,
          { ...LOOK.rubber, part: 'fork' },
          6
        )
      b.plate(0, 0.62, -1.3, 0.34, 0.18, -1, 'yellowPlate2')
      b.plate(0, 1.0, 1.06, 0.34, 0.08, 1, 'yellowPlate', 'body', 0.2)
      nimbuMirchi(b, 0.36, 0.33, -1.35)
      garland(b, [-0.4, 1.5, 0.76], [0.4, 1.5, 0.76], 0.12)
    },
    tris: [18000, 3600, 500],
    wheelTris: [900, 200, 40],
    texture: 768,
    images: [{ match: /^paint/, size: 768, ops: [{ op: 'two', second: '#d99a10' }] }]
  },
  erickshaw: {
    length: 2.8,
    rules: [],
    build: buildErickshaw,
    facet: 0.4,
    tris: [16000, 3200, 460],
    wheelTris: [700, 170, 36]
  },
  old800: {
    source: 'old800',
    length: 3.36,
    crop: true,
    rules: [
      ...packed(),
      ...doors(
        0.6,
        0.48,
        [
          [-0.225, 0.29],
          [0.747, 0.29],
          [0.757, 0.714],
          [0.728, 0.914],
          [-0.252, 0.914]
        ],
        [
          [-0.252, 0.914],
          [0.728, 0.914],
          [0.547, 1.114],
          [0.319, 1.314],
          [0.167, 1.352],
          [-0.31, 1.352]
        ]
      )
    ],
    keepInside: /door/,
    build: b => {
      b.plate(0, 0.44, 1.695, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.44, -1.7, 0.5, 0.11, -1, 'plate')
      pan(b, 0.5, 0.12, 0.3, -1.1, 0.85)
      nimbuMirchi(b, 0.3, 0.31, 1.69)
      roofRack(b, 0.5, 1.42, -0.95, 0.15, false)
    },
    skin: 0.62,
    tris: [20000, 3600, 480],
    wheelTris: [900, 170, 28]
  },
  alto: {
    source: 'alto800',
    length: 3.43,
    crop: true,
    rules: [
      ...packed(),
      // The maker's ring makes room for the fleet's own badge.
      { box: [-0.08, 0.08, 0.6, 0.78, 1.6, _], size: 0.15, drop: true },
      ...doors(
        0.62,
        0.48,
        [
          [-0.245, 0.27],
          [0.665, 0.27],
          [0.74, 0.5],
          [0.745, 0.75],
          [0.7, 0.97],
          [-0.285, 0.97]
        ],
        [
          [-0.285, 0.97],
          [0.7, 0.97],
          [0.325, 1.27],
          [0.045, 1.42],
          [-0.365, 1.42]
        ]
      )
    ],
    keepInside: /door/,
    build: b => {
      b.badge(0, 0.695, 1.685, 0.042, 1)
      b.plate(0, 0.46, 1.725, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.52, -1.722, 0.5, 0.11, -1, 'plate')
      pan(b, 0.54, 0.13, 0.28, -1.1, 0.85)
      nimbuMirchi(b, 0.3, 0.3, 1.71)
    },
    skin: 0.62,
    tris: [20000, 3600, 480],
    wheelTris: [900, 170, 28]
  },
  nano: {
    source: 'nano',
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
    source: 'swift',
    length: 3.84,
    thin: 110000,
    without: /License_Plate/,
    rules: [
      { match: /Ablaze_Red/, look: { ...paint }, inflate: 0.012 },
      { match: /PARTS_GLASS/, look: LOOK.glass },
      { match: /HEADLIGHT_GLASS/, look: LOOK.cover },
      { match: /HEADLIGHT_(HALOGEN|LED|SHINEY|CHROME)/, look: LOOK.lens },
      { match: /TAILLIGHT|BREAKLIGHT/, look: LOOK.tail },
      { match: /ORRANGE/, look: orange, code: 'signal' },
      { match: /WHEEL_(BLACK_MAT|CHROME)/, look: LOOK.steel },
      { match: /DEFOGER/, drop: true },
      { match: /REARCHROME/, drop: true },
      { match: /PARTS_CHROME/, size: 0.3, drop: true },
      ...wheels(1.12, -1.327, 0.31, 0.5, 0.95),
      ...doors(
        0.68,
        0.52,
        [
          [-0.32, 0.27],
          [0.68, 0.27],
          [0.75, 0.6],
          [0.76, 0.85],
          [0.74, 1],
          [-0.37, 1]
        ],
        [
          [-0.37, 1],
          [0.74, 1],
          [0.33, 1.36],
          [0.15, 1.4],
          [-0.43, 1.4]
        ]
      )
    ],
    build: b => {
      b.badge(0, 0.63, 1.9, 0.055, 1)
      pan(b, 0.6, 0.13, 0.28, -1.0, 0.8)
      b.plate(0, 0.46, 1.925, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.52, -1.92, 0.5, 0.11, -1, 'plate')
      nimbuMirchi(b, 0.35, 0.24, 1.9)
    },
    keepInside: /door/,
    skin: 0.62,
    tris: [22000, 3800, 500],
    wheelTris: [1000, 180, 28]
  },
  wagon: {
    source: 'wagon',
    length: 3.6,
    thin: 130000,
    without: /logo|Material\.00[578]\||Text/,
    rules: [
      {
        match: /\|(Material\.01[567]|Material\.001|Material\.006|material_0)\|/,
        look: { ...paint }
      },
      { match: /Material\.014/, look: LOOK.glass },
      { match: /Material\.00[23]\|/, look: LOOK.plastic },
      { match: /Material\.004/, look: LOOK.steel },
      { match: /Material\.010/, code: 'head' },
      { match: /Material\.011/, code: 'tail' },
      ...wheels(1.085, -1.251, 0.29, 0.5, 0.95),
      { match: /Front door/, part: 'doorF*' },
      { match: /Material\.014/, cut: true, box: [0.5, _, _, _, -0.4, 0.74], part: 'doorFL' },
      { match: /Material\.014/, cut: true, box: [_, -0.5, _, _, -0.4, 0.74], part: 'doorFR' }
    ],
    build: b => {
      cabin(b, {
        half: 0.6,
        floor: 0.32,
        seat: 0.62,
        front: 0.0,
        rear: -0.78,
        dash: 0.5,
        dashTop: 0.98
      })
      steering(b, -0.31, 0.98, 0.44, 0.18, 0.9)
      b.badge(0, 0.7, 1.72, 0.05, 1)
      pan(b, 0.55, 0.17, 0.3, -0.95, 0.8)
      b.plate(0, 0.46, 1.8, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.72, -1.72, 0.5, 0.11, -1, 'plate')
      nimbuMirchi(b, 0.35, 0.24, 1.76)
    },
    keepInside: /door/,
    skin: 0.66,
    tris: [20000, 3700, 480],
    texture: 256
  },
  omni: {
    source: 'omni',
    length: 3.37,
    thin: 130000,
    without:
      /Exhaust|Tyre\.Top|Wheel\.002|Carton|box_1|Rope|RoofRack|Fenders|Radiator|Pipe|NumPlate|Plate|Sticker|FrontVent|FrontText|Bumper|Copper|Antenna|Undercarriage/,
    rules: [
      { match: /\|Body\|/, plain: true, look: { ...paint } },
      { match: /\|Glass\|/, look: LOOK.glass },
      { match: /FrontGrill/, plain: true, look: LOOK.plastic },
      { match: /DarkGlass|HeadlightCover|Display/, plain: true, look: LOOK.lens },
      { match: /chrome_red/, look: LOOK.tail },
      { match: /chrome_orange/, look: orange, code: 'signal' },
      { match: /\|Tyre\|/, plain: true, look: LOOK.rubber },
      { match: /_Rim/, look: LOOK.steel },
      { match: /Tyre_F|Wheel_Rim/, part: 'wheelF*' },
      { match: /Tyre_r|Wheel\.001/, part: 'wheelR*' },
      {
        match: /^(?!.*(\|Body\||Tyre|Wheel|Glass))/,
        cut: true,
        box: [_, _, 0.45, 0.67, -1.6, 1.4],
        drop: true
      },
      // The body behind the front wheels was cut up for them. A plain panel takes its place.
      { cut: true, not: /Tyre|Wheel/, box: [0.5, _, _, 0.545, 0.4, 1.12], drop: true },
      { cut: true, not: /Tyre|Wheel/, box: [_, -0.5, _, 0.545, 0.4, 1.12], drop: true },
      // Brackets of the wide arches.
      { cut: true, not: /Tyre|Wheel/, box: [0.76, _, _, 0.8, _, _], drop: true },
      { cut: true, not: /Tyre|Wheel/, box: [_, -0.76, _, 0.8, _, _], drop: true },
      ...doors(
        0.56,
        0.44,
        [
          [0.52, 0.54],
          [1.3, 0.54],
          [1.43, 0.95],
          [0.52, 0.95]
        ],
        [
          [0.52, 0.95],
          [1.43, 0.95],
          [1.33, 1.1],
          [1.03, 1.46],
          [0.53, 1.46]
        ]
      )
    ],
    // The show car's wide wheels go back to what the factory fitted.
    fix: m => {
      m.looks.forEach((l, t) => {
        if (!l.part.startsWith('wheel')) return
        const side = l.part.endsWith('L') ? 1 : -1
        for (let i = t * 24; i < t * 24 + 24; i += 8)
          m.corner[i] = side * 0.585 + (m.corner[i] - side * 0.725) * 0.42
      })
      return m
    },
    build: b => {
      for (const s of [1, -1]) {
        wheelArch(b, [s * 0.7, s * 0.655], 1.01, 0.27, 0.315, [0.38, 1.42], 0.56, 0.14)
        wheelArch(b, [s * 0.675, s * 0.7], -0.85, 0.27, 0.315, [-1.65, -0.4], 0.64, 0.17)
        // Plain hub caps, which are pressed flat with the wheels.
        for (const z of [1.01, -0.85])
          b.lathe(
            s * 0.84,
            0.27,
            z,
            [
              [s * 0, 0.15],
              [s * 0.05, 0.13],
              [s * 0.08, 0.05],
              [s * 0.084, 0.001]
            ],
            { ...LOOK.steel, part: `wheel${z > 0 ? 'F' : 'R'}${s > 0 ? 'L' : 'R'}` },
            20
          )
      }
      b.box(-0.655, 0.2, -1.67, 0.655, 0.62, -1.62, LOOK.paint, 0.01)
      b.box(-0.68, 0.3, -1.76, 0.68, 0.44, -1.66, LOOK.plastic, 0.03)
      b.box(-0.68, 0.3, 1.66, 0.68, 0.44, 1.76, LOOK.plastic, 0.03)
      b.box(-0.6, 0.2, -1.6, 0.6, 0.32, 1.55, LOOK.dark)
      for (const z of [1.01, -0.85]) b.box(-0.5, 0.3, z - 0.34, 0.5, 0.6, z + 0.34, LOOK.dark)
      steering(b, -0.33, 1.02, 1.02, 0.18, 0.6)
      b.plate(0, 0.38, 1.768, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.38, -1.768, 0.5, 0.11, -1, 'plate')
      nimbuMirchi(b, 0.35, 0.26, 1.75)
      roofRack(b, 0.5, 1.66, -1.3, 0.5, false)
    },
    keepInside: /door/,
    skin: 0.66,
    tris: [20000, 3700, 480],
    texture: 128
  },
  venue: {
    source: 'venue',
    length: 3.995,
    without: /Chrome_Logo/,
    rules: [
      { match: /\|(Material|Secondary)\|/, look: { ...paint } },
      { match: /\|Window\|/, look: LOOK.glass },
      { match: /Headlight_Lens/, look: LOOK.cover },
      { match: /Headlight_Base|White_Emission/, look: LOOK.lens },
      { match: /Tail_Lamp|Red_Emission/, look: LOOK.tail },
      { match: /Orange/, look: orange, code: 'signal' },
      { match: /Wheel_White|Wheel_Black/, look: LOOK.steel },
      { match: /\|(Grill|Black|Side_Plastic|Window_Plastic)\|/, look: LOOK.plastic },
      { match: /\|Tire\|/, look: LOOK.rubber },
      { match: /\|Window\|/, box: [_, _, 1.5, _, _, _], look: LOOK.plastic },
      ...wheels(1.207, -1.29, 0.33, 0.5, 0.95),
      ...doors(
        0.7,
        0.55,
        [
          [-0.2, 0.47],
          [0.66, 0.47],
          [0.74, 0.75],
          [0.72, 1.05],
          [-0.25, 1.05]
        ],
        [
          [-0.25, 1.05],
          [0.72, 1.05],
          [0.45, 1.35],
          [0.2, 1.47],
          [-0.33, 1.47]
        ]
      )
    ],
    build: b => {
      cabin(b, {
        half: 0.66,
        floor: 0.36,
        seat: 0.52,
        front: 0.02,
        rear: -0.8,
        dash: 0.52,
        dashTop: 1.06
      })
      steering(b, -0.34, 1.04, 0.46, 0.18, 0.9)
      b.box(-0.17, 0.72, 1.85, 0.17, 0.85, 1.965, LOOK.plastic, 0.02)
      b.badge(0, 0.79, 1.97, 0.05, 1)
      b.plate(0, 0.5, 2.0, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.62, -1.98, 0.5, 0.11, -1, 'plate')
      nimbuMirchi(b, 0.35, 0.26, 1.98)
    },
    keepInside: /door/,
    skin: 0.7,
    tris: [20000, 3700, 480]
  },
  sedan: dzire(b => {
    b.plate(0, 0.42, 2.0, 0.5, 0.11, 1, 'plate')
    b.plate(0, 0.86, -1.985, 0.5, 0.11, -1, 'plate')
    nimbuMirchi(b, 0.35, 0.26, 1.96)
  }),
  taxi: dzire(b => {
    b.plate(0, 0.42, 2.0, 0.5, 0.11, 1, 'yellowPlate')
    b.plate(0, 0.86, -1.985, 0.5, 0.11, -1, 'yellowPlate')
    nimbuMirchi(b, 0.35, 0.26, 1.96)
    roofRack(b, 0.52, 1.5, -0.75, 0.3, false)
    garland(b, [-0.3, 0.8, 1.98], [0.3, 0.8, 1.98], 0.13)
  }),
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
  bolero: utility(b => {
    b.plate(0, 0.52, 2.105, 0.5, 0.11, 1, 'plate')
    b.plate(-0.55, 0.62, -2.09, 0.42, 0.11, -1, 'plate')
    nimbuMirchi(b, 0.3, 0.34, 2.12)
    garland(b, [-0.5, 1.0, 2.0], [0.5, 1.0, 2.0], 0.16)
    roofRack(b, 0.66, 1.8, -1.75, 0.5, false)
  }),
  police: utility(
    b => {
      b.plate(0, 0.52, 2.105, 0.5, 0.11, 1, 'plate')
      b.plate(-0.55, 0.62, -2.09, 0.42, 0.11, -1, 'plate')
      lightBar(b, 0, 1.83, 0.35, 1.2)
    },
    [
      { tex: 'd:police', from: 'left', rect: [0.8, 0.72, 0.02, 0.94] },
      { tex: 'd:police', from: 'right', rect: [0.02, 0.72, 0.8, 0.94] },
      { tex: 'd:policeHindi', from: 'left', rect: [-0.5, 0.93, -1.5, 1.08] },
      { tex: 'd:policeHindi', from: 'right', rect: [-1.5, 0.93, -0.5, 1.08] },
      { tex: 'd:stripe', from: 'left', rect: [1.0, 0.62, -0.85, 0.69] },
      { tex: 'd:stripe', from: 'right', rect: [-0.85, 0.62, 1.0, 0.69] },
      { tex: 'd:police', from: 'top', rect: [-0.42, 1.62, 0.42, 1.36], depth: [0.8, 1.35] }
    ]
  ),
  thar: {
    source: 'thar',
    length: 3.99,
    thin: 150000,
    without: /Material\.003/,
    rules: [
      { match: /Car_Paint/, look: { ...paint } },
      { match: /Glass_-_Tinted/, look: LOOK.glass },
      { match: /Metal_-_Chrome/, drop: true },
      { match: /Ridged_-_Trunk/, look: LOOK.cover },
      { match: /emission|Material\.002|Mirror/, look: LOOK.lens },
      { match: /white_Rear|GLOSYY|Red_-_Bump/, look: LOOK.tail },
      { match: /Orange|Ridged_-_UV/, look: orange, code: 'signal' },
      { match: /\|Tire\|/, look: LOOK.rubber },
      ...wheels(1.36, -0.93, 0.41, 0.4, 1),
      ...doors(
        0.66,
        0.58,
        [
          [-0.36, 0.42],
          [0.6, 0.42],
          [0.6, 1.15],
          [-0.36, 1.15]
        ],
        [
          [-0.36, 1.15],
          [0.6, 1.15],
          [0.41, 1.64],
          [-0.36, 1.64]
        ]
      )
    ],
    build: b => {
      b.badge(0, 0.98, 1.94, 0.05, 1)
      b.plate(0, 0.6, 2.012, 0.5, 0.11, 1, 'plate')
      b.plate(0.42, 0.62, -1.7, 0.34, 0.2, -1, 'plate2')
      nimbuMirchi(b, 0.35, 0.42, 1.97)
    },
    keepInside: /door/,
    tris: [23000, 3900, 500],
    wheelTris: [1700, 220, 32]
  },
  jeep: {
    source: 'jeep',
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
    source: 'legender',
    length: 4.8,
    thin: 130000,
    without: /\|material\|/,
    rules: [
      { match: /parts16SG/, look: { ...paint }, inflate: 0.03 },
      { match: /display30SG|parts10SG|button1SG/, look: LOOK.glass },
      { match: /polySurface3216SG/, look: LOOK.tail },
      { match: /Color_M03|Llight_BT3SG/, look: LOOK.lens },
      { match: /pPlane13SG/, drop: true },
      { match: /lambert9SG/, look: LOOK.rubber },
      {
        match: /group43|max5SG|brakedisk/,
        look: { color: [0.5, 0.52, 0.54], rough: 0.35, metal: 0.25 }
      },
      { match: /reflectorSG/, box: [-0.6, 0.6, 0.6, 1.4, _, -2.1], size: 0.5, drop: true },
      ...wheels(1.38, -1.36, 0.39, 0.5, 1),
      ...doors(
        0.78,
        0.62,
        [
          [-0.2, 0.48],
          [0.87, 0.48],
          [0.9, 0.8],
          [0.86, 1.24],
          [-0.2, 1.24]
        ],
        [
          [-0.2, 1.24],
          [0.86, 1.24],
          [0.4, 1.62],
          [0.15, 1.72],
          [-0.2, 1.72]
        ]
      )
    ],
    build: b => {
      b.badge(0, 1.0, 2.3, 0.055, 1)
      b.plate(0, 0.58, 2.41, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.93, -2.4, 0.5, 0.11, -1, 'plate')
      nimbuMirchi(b, 0.35, 0.4, 2.36)
    },
    keepInside: /door/,
    skin: 0.6,
    tris: [27000, 4200, 520],
    wheelTris: [2200, 260, 32]
  },
  scorpio: {
    source: 'scorpio',
    forward: turn(180),
    length: 4.45,
    thin: 140000,
    rules: [
      { match: /Material\.(00[6789]|021)\|/, look: { ...paint } },
      { match: /Material\.022/, look: LOOK.glass },
      { match: /Material\.02[0]\||Material\.01[089]\||material_0/, look: LOOK.plastic },
      { match: /Material\.02[89]\|/, look: LOOK.tail },
      {
        match: /Material\.02[35]\|/,
        look: { color: [0.42, 0.45, 0.48], rough: 0.12, metal: 0.5 },
        code: 'head'
      },
      { match: /Material\.024/, look: orange, code: 'signal' },
      { match: /\|Material(\.01[123])?\|/, look: LOOK.steel },
      { match: /Material\.01[4567]/, look: LOOK.rubber },
      ...wheels(1.51, -1.22, 0.4, 0.5, 1),
      ...doors(
        0.72,
        0.6,
        [
          [-0.135, 0.42],
          [0.78, 0.42],
          [0.79, 1.25],
          [-0.135, 1.25]
        ],
        [
          [-0.135, 1.25],
          [0.79, 1.25],
          [0.38, 1.76],
          [-0.1, 1.76]
        ]
      )
    ],
    build: b => {
      cabin(b, {
        half: 0.72,
        floor: 0.5,
        seat: 0.76,
        front: 0.16,
        rear: -0.72,
        dash: 0.7,
        dashTop: 1.22
      })
      steering(b, -0.37, 1.2, 0.64, 0.19, 0.85)
      b.badge(0, 1.0, 2.22, 0.055, 1)
      b.plate(0, 0.58, 2.24, 0.5, 0.11, 1, 'plate')
      b.plate(0, 0.86, -2.17, 0.5, 0.11, -1, 'plate')
      nimbuMirchi(b, 0.35, 0.4, 2.22)
    },
    keepInside: /door/,
    skin: 0.66,
    tris: [22000, 3900, 500]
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
  muscle: {
    length: 4.9,
    rules: [],
    build: buildMuscle,
    keepInside: /door/,
    tris: [22000, 4400, 500]
  },
  tuner: {
    length: 4.4,
    rules: [],
    build: buildTuner,
    keepInside: /door/,
    tris: [22000, 4400, 500]
  },
  bus: {
    source: 'citybus',
    length: 11.4,
    crop: true,
    rules: [
      ...packed(),
      // Another town's signs.
      { uv: [0, 0.3, 1, 0.6], count: [1, 60], drop: true },
      { slice: true, box: [1.05, _, 0.42, 2.57, 4.9, 5.27], part: 'doorFL' },
      { slice: true, box: [1.05, _, 0.42, 2.57, 4.52, 4.9], part: 'doorFL2' }
    ],
    keepInside: /door/,
    build: b => {
      roofRack(b, 0.9, 2.94, -4.6, 1.2)
      b.plate(0, 0.5, 5.75, 0.5, 0.12, 1, 'yellowPlate')
      b.plate(0, 0.62, -5.74, 0.42, 0.24, -1, 'yellowPlate2')
      nimbuMirchi(b, 0.5, 0.32, 5.74)
      garland(b, [-0.75, 2.2, 5.6], [0.75, 2.2, 5.6], 0.2)
    },
    decals: [
      { tex: 'd:blue', from: 'left', rect: [5.74, 0.28, -5.74, 0.66] },
      { tex: 'd:blue', from: 'right', rect: [-5.74, 0.28, 5.74, 0.66] },
      { tex: 'd:blue', from: 'front', rect: [-1.25, 0.28, 1.25, 0.44], depth: [5, 9] },
      { tex: 'd:roadways', from: 'left', rect: [2.1, 0.98, -1.3, 1.4] },
      { tex: 'd:roadways', from: 'right', rect: [-1.3, 0.98, 2.1, 1.4] }
    ],
    tris: [25000, 5000, 660],
    texture: 384,
    reach: 1.8
  },
  minibus: {
    source: 'etalon',
    forward: turn(180),
    length: 7.1,
    mirror: true,
    without: /Text|FireExt|Object_520/,
    rules: [
      { match: /\|yellow\|/, look: { ...paint } },
      { match: /\|glass\|/, look: LOOK.glass },
      { match: /red_lamp/, look: LOOK.tail },
      { match: /\|metal\|/, look: { color: [0.2, 0.21, 0.22], rough: 0.5, metal: 0.3 } },
      { cut: true, box: [0.68, 1.0, 0.95, 1.11, 3.3, _], look: LOOK.lens },
      { cut: true, box: [-1.0, -0.68, 0.95, 1.11, 3.3, _], look: LOOK.lens },
      ...wheels(2.26, -1.56, 0.44, 0.5, 1.4),
      { slice: true, box: [1.0, _, 0.42, 2.92, 1.2, 1.6], part: 'doorFL' },
      { slice: true, box: [1.0, _, 0.42, 2.92, 0.78, 1.2], part: 'doorFL2' },
      { slice: true, box: [_, -1.0, 0.75, 2.8, 2.62, 3.3], part: 'doorFR' }
    ],
    // Bodies built on this chassis in India sit lower than the city version it was modelled from.
    fix: m => {
      for (let i = 1; i < m.corner.length; i += 8)
        if (m.corner[i] > 1) m.corner[i] = 1 + (m.corner[i] - 1) * 0.86
      return m
    },
    keepInside: /door/,
    build: b => {
      b.decal(
        'd:cityroute',
        [-0.72, 2.95, 3.33],
        [0.72, 2.95, 3.33],
        [0.72, 3.2, 3.27],
        [-0.72, 3.2, 3.27]
      )
      b.plate(0, 0.66, 3.57, 0.5, 0.12, 1, 'yellowPlate')
      b.plate(0, 0.72, -3.57, 0.42, 0.24, -1, 'yellowPlate2')
      nimbuMirchi(b, 0.5, 0.5, 3.57)
      garland(b, [-0.8, 2.85, 3.36], [0.8, 2.85, 3.36], 0.2)
    },
    decals: [
      { tex: 'd:city', from: 'left', rect: [0.6, 0.86, -2.0, 1.16] },
      { tex: 'd:city', from: 'right', rect: [-2.0, 0.86, 1.4, 1.16] }
    ],
    tris: [23000, 4400, 580],
    reach: 1.8
  },
  truck: {
    ...LORRY,
    build: b => {
      LORRY.build?.(b)
      nimbuMirchi(b, 0.5, 0.5, 4.2)
      garland(b, [-0.8, 2.3, 3.72], [0.8, 2.3, 3.72], 0.22)
    }
  },
  tanker: {
    ...LORRY,
    rules: [...LORRY.rules, { not: /WHEEL/, cut: true, box: [_, _, 1.0, _, _, 2.05], drop: true }],
    build: b => {
      steering(b, -0.55, 1.62, 3.32, 0.24, 0.65)
      buildTank(b)
      b.box(-1.0, 0.86, -4.28, 1.0, 1.42, -4.2, LOOK.dark)
      b.decal(
        'd:tailboard',
        [1.0, 0.86, -4.29],
        [-1.0, 0.86, -4.29],
        [-1.0, 1.42, -4.29],
        [1.0, 1.42, -4.29]
      )
      b.plate(0, 0.66, -4.24, 0.42, 0.24, -1, 'yellowPlate2')
      b.plate(0, 0.72, 4.2, 0.5, 0.12, 1, 'yellowPlate')
      nimbuMirchi(b, 0.5, 0.5, 4.2)
    },
    decals: [
      { tex: 'd:water', from: 'left', rect: [1.1, 1.62, -2.7, 2.32] },
      { tex: 'd:water', from: 'right', rect: [-2.7, 1.62, 1.1, 2.32] }
    ]
  },
  digger: {
    source: 'digger',
    length: 6.95,
    rules: [
      { match: /./, glass: false, tint: [0.86, 0.86, 0.86], metal: 0.25, rough: 0.8 },
      ...wheels(1.24, -0.76, 0.52, 0.3, 1.25, 0.72)
    ],
    build: b => {
      b.plate(0, 0.9, -2.35, 0.42, 0.24, -1, 'yellowPlate2')
    },
    tris: [26000, 5200, 760],
    wheelTris: [1700, 260, 36],
    texture: 832,
    images: [
      {
        match: /./,
        ops: [
          [0.73, 0.226, 0.772, 0.275],
          [0.737, 0.388, 0.778, 0.436],
          [0.39, 0.596, 0.43, 0.622],
          [0.582, 0.628, 0.617, 0.663],
          [0.013, 0.218, 0.034, 0.246],
          [0.84, 0.248, 0.856, 0.278]
        ].map(rect => ({
          op: 'fill',
          rect: rect as [number, number, number, number],
          color: '#e0981a'
        }))
      }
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
    texture: 768,
    reach: 2.5
  },
  coach: { length: 22, rules: [], build: buildCoach, tris: [22000, 4000, 400], reach: 2 }
}
