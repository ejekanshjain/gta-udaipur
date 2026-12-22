/**
 * The skeleton every four-legged animal and large bird shares. tools/bake_animals.ts and the game both read this file.
 * Joints are points at rest. A bone starts at one joint, points at another, and turns about its start.
 */
export const JOINTS = [
  'pelvis',
  'spine',
  'chest',
  'neck',
  'neck2',
  'head',
  'nose',
  'jaw',
  'chin',
  'earL0',
  'earL1',
  'earR0',
  'earR1',
  't0',
  't1',
  't2',
  't3',
  't4',
  ...['fl', 'fr', 'hl', 'hr'].flatMap(l => ['a', 'b', 'c', 'd', 'e'].map(j => l + j)),
  'k0',
  'k1',
  'k2',
  'k3',
  'k4',
  'k5'
] as const

export type Joint = (typeof JOINTS)[number]

/** Bone number, start joint, and end joint. */
export const BONES: readonly [string, string][] = [
  ['pelvis', 'spine'],
  ['spine', 'chest'],
  ['chest', 'neck'],
  ['neck', 'neck2'],
  ['neck2', 'head'],
  ['head', 'nose'],
  ['jaw', 'chin'],
  ['earL0', 'earL1'],
  ['earR0', 'earR1'],
  ['t0', 't1'],
  ['t1', 't2'],
  ['t2', 't3'],
  ['t3', 't4'],
  ...['fl', 'fr', 'hl', 'hr'].flatMap(l =>
    ['ab', 'bc', 'cd', 'de'].map(p => [l + p[0], l + p[1]] as [string, string])
  ),
  ['k0', 'k1'],
  ['k1', 'k2'],
  ['k2', 'k3'],
  ['k3', 'k4'],
  ['k4', 'k5']
]

export const PELVIS = 0
export const SPINE = 1
export const CHEST = 2
export const NECK = 3
export const NECK2 = 4
export const HEAD = 5
export const JAW = 6
export const EAR = 7
export const TAIL = 9
/** First bone of each leg: front left, front right, hind left, hind right. */
export const LEG = [13, 17, 21, 25] as const
export const TRUNK = 29
export const BONE_COUNT = 34

/** What the baker writes for each kind of animal. Byte offsets point into the unpacked file. */
export interface Baked {
  kind: string
  joints: Record<string, [number, number, number]>
  vertices: number
  /** Vertex streams, one after another: position, normal, uv, bones, weights, colour, paint. */
  offset: number
  /** Start and length of each level of detail in the index list. */
  lods: [number, number][]
  indexOffset: number
  indexCount: number
  /** Positions unpack to low + value * size. */
  low: [number, number, number]
  size: [number, number, number]
  texture: string
}
