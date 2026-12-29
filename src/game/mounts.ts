import type { AnimalKind } from '../animals'
import { CHEST, SPINE } from '../animals/rig'
import type { Saddle } from '../people/mounted'

/** Animals that carry people. */
export type Ridable = 'cow' | 'buffalo' | 'horse' | 'camel' | 'elephant'
export const RIDABLE: readonly Ridable[] = ['cow', 'buffalo', 'horse', 'camel', 'elephant']
export const ridable = (k: AnimalKind): k is Ridable => (RIDABLE as readonly string[]).includes(k)

type Spot = readonly [x: number, y: number, z: number]

/** How one kind of animal carries a rider. Lengths are metres on the still model, and speeds are metres a second. */
export interface Mount {
  /** Pet name for the corner of the screen. */
  name: string
  /** The bone under the rider and the top of the back there. */
  seat: { bone: number; at: Spot }
  saddle: Saddle
  walk: number
  trot: number
  gallop: number
  /** Speed gained each second. */
  gain: number
  /** Turning speeds in radians a second, standing and at a gallop. */
  turn: readonly [number, number]
  /** Upward speed of a leap. 0 for animals that never leave the ground. */
  leap: number
  /** Takes to deep water with a stranger. The others need to trust you first. */
  swims: boolean
  /** Goes down on its knees to let the rider on. */
  kneels: boolean
  /** How much it minds a stranger on its back, from 0 to 1. */
  temper: number
  /** Seconds of gallop before it tires. */
  wind: number
  /** Half the length and the thickness of its body for walls, and the height of its middle. */
  body: readonly [half: number, round: number, high: number]
  /** From the middle of the body to the nose or tusks, and to the rump. */
  ends: readonly [nose: number, rump: number]
  /** Camera distance, and height above the seat. */
  view: readonly [far: number, up: number]
}

export const MOUNTS: Record<Ridable, Mount> = {
  cow: {
    name: 'Gauri the Cow',
    seat: { bone: SPINE, at: [0, 1.31, -0.3] },
    saddle: {
      foot: [0.41, -0.5, 0.1],
      knee: [0.75, 0.35, 1],
      hand: [0.09, 0.24, 0.34],
      lean: 0.06,
      toe: [0.35, 0.22]
    },
    walk: 1.3,
    trot: 3,
    gallop: 7.4,
    gain: 2.6,
    turn: [1.9, 1.25],
    leap: 0,
    swims: true,
    kneels: false,
    temper: 0.75,
    wind: 9,
    body: [0.55, 0.36, 0.95],
    ends: [1.35, 1.2],
    view: [3.6, 0.75]
  },
  buffalo: {
    name: 'Kajri the Buffalo',
    seat: { bone: SPINE, at: [0, 1.3, 0.02] },
    saddle: {
      foot: [0.42, -0.48, 0.12],
      knee: [0.8, 0.35, 1],
      hand: [0.1, 0.07, 0.4],
      lean: 0.2,
      toe: [0.4, 0.22]
    },
    walk: 1.2,
    trot: 2.8,
    gallop: 6.6,
    gain: 2,
    turn: [1.7, 1.1],
    leap: 0,
    swims: true,
    kneels: false,
    temper: 0.45,
    wind: 12,
    body: [0.6, 0.38, 0.92],
    ends: [1.65, 1.05],
    view: [3.7, 0.75]
  },
  horse: {
    name: 'Badal the Marwari Horse',
    seat: { bone: SPINE, at: [0, 1.34, 0.0] },
    saddle: {
      foot: [0.37, -0.56, 0.08],
      knee: [0.6, 0.35, 1],
      hand: [0.09, 0.27, 0.36],
      lean: 0.04,
      toe: [0.25, 0.1]
    },
    walk: 1.7,
    trot: 4,
    gallop: 12.5,
    gain: 4.2,
    turn: [2.3, 1.35],
    leap: 5.4,
    swims: false,
    kneels: false,
    temper: 0.4,
    wind: 16,
    body: [0.55, 0.33, 1.05],
    ends: [1.3, 1],
    view: [3.8, 0.8]
  },
  camel: {
    name: 'Raju the Camel',
    seat: { bone: SPINE, at: [0, 2.13, -0.14] },
    saddle: {
      foot: [0.43, -0.5, 0.2],
      knee: [0.7, 0.4, 1],
      hand: [0.05, 0.2, 0.33],
      lean: 0.02,
      toe: [0.3, 0.15]
    },
    walk: 1.6,
    trot: 3.8,
    gallop: 9.8,
    gain: 2.6,
    turn: [1.6, 1.05],
    leap: 4.4,
    swims: false,
    kneels: true,
    temper: 0.35,
    wind: 20,
    body: [0.65, 0.36, 1.5],
    ends: [1.6, 1.35],
    view: [4.4, 0.9]
  },
  elephant: {
    name: 'Moti the Elephant',
    seat: { bone: CHEST, at: [0, 2.76, 0.02] },
    saddle: {
      foot: [0.62, -0.42, 0.24],
      knee: [1, 0.3, 0.7],
      hand: [0.16, 0.1, 0.42],
      lean: 0.05,
      toe: [0.4, 0.15]
    },
    walk: 1.5,
    trot: 2.8,
    gallop: 5.6,
    gain: 1.5,
    turn: [1.1, 0.75],
    leap: 0,
    swims: true,
    kneels: true,
    temper: 0.2,
    wind: 14,
    body: [1.05, 0.62, 1.6],
    ends: [1.85, 2.2],
    view: [5.6, 1]
  }
}
