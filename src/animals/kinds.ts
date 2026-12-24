import * as THREE from 'three'

export type AnimalKind =
  | 'cow'
  | 'buffalo'
  | 'dog'
  | 'goat'
  | 'langur'
  | 'camel'
  | 'elephant'
  | 'horse'
  | 'donkey'
  | 'pig'
  | 'cat'
  | 'peacock'
  | 'duck'

/** One look: main colour, patch colour, how much is patched, patch size, and how much of the painted texture shows. */
export interface Coat {
  share: number
  base: string
  patch: string
  cover: number
  /** Patches per metre. */
  scale: number
  keep: number
  brindle?: boolean
  /** Blur at the edge of each patch, up to 0.4. */
  soft?: number
  /** Chance of wearing the optional tack. */
  tack?: number
}

export interface Kind {
  walk: number
  trot: number
  run: number
  /** Order of the feet in each gait, as fractions of a stride: front left, front right, hind left, hind right. */
  gaits: Record<'walk' | 'trot' | 'run', readonly [number, number, number, number]>
  /** Foot lift as a share of hip height. */
  lift: number
  /** Turning speed in radians a second. */
  turn: number
  /** Hip and shoulder heights when lying down, in metres. */
  lie: [number, number] | null
  /** Hip height when sitting. */
  sit: number | null
  /** Seconds to lie down or get up. */
  settle: number
  /** Dogs and langurs stretch the forearm out in front. Hoofed animals tuck it under. */
  paws: boolean
  /** Neck angle for feeding from the ground, and how far the shoulders sink as a share of hip height. */
  graze: [number, number] | null
  /** Neck angle when walking and running. */
  carry: [number, number]
  chew: number
  /** Metres at which it notices something fast, and how it reacts. */
  shy: number
  /** Share of idle time spent in each act. */
  acts: {
    stand: number
    graze: number
    lie: number
    sit: number
    sleep: number
    scratch: number
    stroll: number
  }
  /** Damage it can take. A pistol shot to the body does 26. */
  health: number
  /** Half the width of the barrel, for lying on its side. Leave it out to measure the model. */
  flank?: number
  /** Mass in tonnes, for being pushed. */
  mass: number
  /** Strands per metre, strand strength, texture relief in metres, and iridescence. */
  look: [number, number, number, number]
  cards?: boolean
  /** Random size, plus or minus. */
  vary: number
  tail: { wave: number; pace: number; flick: number }
  coats: Coat[]
}

const LATERAL = [0.25, 0.75, 0, 0.5] as const
const TROT = [0, 0.5, 0.5, 0] as const
/** Camels swing both legs of one side together. */
const PACE = [0.08, 0.58, 0, 0.5] as const
const GALLOP = [0.45, 0.58, 0, 0.12] as const

const plain: Coat = { share: 1, base: '#ffffff', patch: '#ffffff', cover: 0, scale: 1, keep: 1 }

export const KINDS: Record<AnimalKind, Kind> = {
  cow: {
    walk: 0.85,
    trot: 2.4,
    run: 5,
    gaits: { walk: LATERAL, trot: TROT, run: GALLOP },
    lift: 0.12,
    turn: 0.9,
    lie: [0.48, 0.53],
    sit: null,
    settle: 3.6,
    paws: false,
    graze: [1.2, 0.17],
    carry: [0.05, -0.05],
    chew: 1,
    shy: 1.6,
    acts: { stand: 4, graze: 2, lie: 3, sit: 0, sleep: 0, scratch: 0, stroll: 2.5 },
    health: 170,
    flank: 0.33,
    mass: 0.4,
    look: [230, 0.55, 0.006, 0],
    vary: 0.06,
    tail: { wave: 0.05, pace: 1.1, flick: 0.6 },
    coats: [
      {
        share: 3,
        base: '#e9e2d6',
        patch: '#8a5532',
        cover: 0.54,
        scale: 2.4,
        keep: 0.12,
        tack: 0.6
      },
      { share: 3, base: '#efeae2', patch: '#efeae2', cover: 0, scale: 1, keep: 0.62, tack: 0.3 },
      {
        share: 2,
        base: '#b9b2a8',
        patch: '#8b857d',
        cover: 0.45,
        scale: 1.4,
        keep: 0.6,
        soft: 0.25
      },
      {
        share: 2,
        base: '#946a45',
        patch: '#7c4c2c',
        cover: 0.4,
        scale: 1.2,
        keep: 0.25,
        soft: 0.25,
        tack: 0.4
      },
      { share: 1.5, base: '#e6dfd4', patch: '#241f1c', cover: 0.55, scale: 2.1, keep: 0.05 },
      {
        share: 1.5,
        base: '#2a2421',
        patch: '#4a3a2e',
        cover: 0.3,
        scale: 1.3,
        keep: 0.1,
        soft: 0.2
      }
    ]
  },
  buffalo: {
    walk: 0.75,
    trot: 2.2,
    run: 4.5,
    gaits: { walk: LATERAL, trot: TROT, run: GALLOP },
    lift: 0.1,
    turn: 0.8,
    lie: [0.56, 0.58],
    sit: null,
    settle: 3.8,
    paws: false,
    graze: [1.0, 0.12],
    carry: [0, 0],
    chew: 1,
    shy: 1.6,
    acts: { stand: 4, graze: 2, lie: 3, sit: 0, sleep: 0, scratch: 0, stroll: 2 },
    health: 200,
    flank: 0.33,
    mass: 0.55,
    look: [190, 0.4, 0.007, 0],
    vary: 0.06,
    tail: { wave: 0.05, pace: 1.1, flick: 0.6 },
    coats: [
      { share: 3, base: '#2b2725', patch: '#3a3330', cover: 0.45, scale: 1.6, keep: 0, soft: 0.25 },
      { share: 1, base: '#3f3833', patch: '#2b2725', cover: 0.45, scale: 1.6, keep: 0, soft: 0.25 }
    ]
  },
  dog: {
    walk: 1.0,
    trot: 2.4,
    run: 7,
    gaits: { walk: LATERAL, trot: TROT, run: GALLOP },
    lift: 0.11,
    turn: 3.2,
    lie: [0.105, 0.145],
    sit: 0.13,
    settle: 1.1,
    paws: true,
    graze: [1.3, 0.16],
    carry: [0.12, -0.05],
    chew: 0,
    shy: 6,
    acts: { stand: 2, graze: 1.2, lie: 2, sit: 2, sleep: 4, scratch: 1, stroll: 3 },
    health: 42,
    mass: 0.02,
    look: [420, 0.6, 0, 0],
    vary: 0.08,
    tail: { wave: 0.16, pace: 5, flick: 0.2 },
    coats: [
      { share: 3, base: '#e2cfae', patch: '#a08058', cover: 0.64, scale: 4.4, keep: 0, soft: 0.06 },
      { share: 2, base: '#a5865f', patch: '#8f6f49', cover: 0.5, scale: 4, keep: 0, soft: 0.2 },
      {
        share: 1.6,
        base: '#80644a',
        patch: '#33271f',
        cover: 0.5,
        scale: 4,
        keep: 0,
        brindle: true
      },
      { share: 1.6, base: '#e8e2d8', patch: '#1f1b19', cover: 0.55, scale: 4.2, keep: 0 },
      { share: 1, base: '#e4ddd0', patch: '#c99a62', cover: 0.4, scale: 4.6, keep: 0 },
      { share: 0.7, base: '#26211e', patch: '#3a2d24', cover: 0.4, scale: 3, keep: 0, soft: 0.2 }
    ]
  },
  goat: {
    walk: 0.95,
    trot: 2.2,
    run: 5.5,
    gaits: { walk: LATERAL, trot: TROT, run: GALLOP },
    lift: 0.14,
    turn: 2.4,
    lie: [0.215, 0.24],
    sit: null,
    settle: 1.6,
    paws: false,
    graze: [1.42, 0.14],
    carry: [0, 0],
    chew: 1.6,
    shy: 5,
    acts: { stand: 3, graze: 3.5, lie: 2, sit: 0, sleep: 0, scratch: 0, stroll: 3 },
    health: 48,
    mass: 0.04,
    look: [260, 0.6, 0.0032, 0],
    vary: 0.1,
    tail: { wave: 0.25, pace: 7, flick: 0.4 },
    coats: [
      { share: 3, base: '#ffffff', patch: '#ffffff', cover: 0, scale: 1, keep: 1 },
      { share: 2, base: '#e6dccb', patch: '#7a4420', cover: 0.52, scale: 5, keep: 0.1 },
      {
        share: 1.5,
        base: '#2a2320',
        patch: '#3b2e27',
        cover: 0.4,
        scale: 3,
        keep: 0.05,
        soft: 0.2
      },
      { share: 1.5, base: '#ece6da', patch: '#2a2320', cover: 0.5, scale: 4, keep: 0.05 },
      { share: 1, base: '#8a5230', patch: '#6a3a1e', cover: 0.4, scale: 3, keep: 0.2, soft: 0.2 }
    ]
  },
  langur: {
    walk: 0.9,
    trot: 2.4,
    run: 6,
    gaits: { walk: LATERAL, trot: TROT, run: GALLOP },
    lift: 0.14,
    turn: 3.4,
    lie: null,
    sit: 0.15,
    settle: 0.8,
    paws: true,
    graze: null,
    carry: [0.1, 0],
    chew: 0.8,
    shy: 3.2,
    acts: { stand: 1, graze: 0, lie: 0, sit: 8, sleep: 0, scratch: 0.8, stroll: 2.2 },
    health: 32,
    mass: 0.015,
    look: [300, 0.75, 0.003, 0],
    vary: 0.12,
    tail: { wave: 0.05, pace: 0.9, flick: 0.15 },
    coats: [
      { share: 3, base: '#6e675b', patch: '#554f46', cover: 0.45, scale: 4, keep: 0, soft: 0.3 },
      { share: 1, base: '#7d7464', patch: '#61594d', cover: 0.45, scale: 4, keep: 0, soft: 0.3 }
    ]
  },
  camel: {
    walk: 1.15,
    trot: 3,
    run: 7,
    gaits: { walk: PACE, trot: PACE, run: PACE },
    lift: 0.1,
    turn: 0.7,
    lie: [0.46, 0.5],
    sit: null,
    settle: 4.2,
    paws: false,
    graze: null,
    carry: [0.05, 0],
    chew: 0.9,
    shy: 1.6,
    acts: { stand: 5, graze: 0, lie: 2.5, sit: 0, sleep: 0, scratch: 0, stroll: 2 },
    health: 190,
    flank: 0.4,
    mass: 0.6,
    look: [150, 0.5, 0.006, 0],
    vary: 0.04,
    tail: { wave: 0.08, pace: 1.3, flick: 0.4 },
    coats: [plain]
  },
  elephant: {
    walk: 1.0,
    trot: 2.2,
    run: 3.6,
    gaits: { walk: LATERAL, trot: LATERAL, run: LATERAL },
    lift: 0.09,
    turn: 0.45,
    lie: [0.98, 1.02],
    sit: null,
    settle: 4.4,
    paws: false,
    graze: null,
    carry: [0, 0],
    chew: 0,
    shy: 1.5,
    acts: { stand: 5, graze: 0, lie: 0, sit: 0, sleep: 0, scratch: 0, stroll: 2 },
    health: 700,
    flank: 0.66,
    mass: 4,
    look: [0, 0, 0.012, 0],
    vary: 0.03,
    tail: { wave: 0.12, pace: 1.2, flick: 0.3 },
    coats: [plain]
  },
  horse: {
    walk: 1.4,
    trot: 3.2,
    run: 9,
    gaits: { walk: LATERAL, trot: TROT, run: GALLOP },
    lift: 0.14,
    turn: 1.2,
    lie: null,
    sit: null,
    settle: 3,
    paws: false,
    graze: null,
    carry: [0.08, 0.05],
    chew: 0.4,
    shy: 2.5,
    acts: { stand: 6, graze: 0, lie: 0, sit: 0, sleep: 0, scratch: 0, stroll: 1.5 },
    health: 160,
    flank: 0.3,
    mass: 0.45,
    look: [260, 0.3, 0.002, 0],
    cards: true,
    vary: 0.03,
    tail: { wave: 0.09, pace: 1.4, flick: 0.5 },
    coats: [
      { share: 3, base: '#cdcdcd', patch: '#cdcdcd', cover: 0, scale: 1, keep: 1, tack: 1 },
      { share: 2.5, base: '#6a3a1c', patch: '#53290f', cover: 0.4, scale: 1.4, keep: 0, soft: 0.3 },
      { share: 1.5, base: '#2a211c', patch: '#1d1714', cover: 0.4, scale: 1.4, keep: 0, soft: 0.3 },
      {
        share: 1.5,
        base: '#ddd6ca',
        patch: '#6b3a1e',
        cover: 0.48,
        scale: 1.9,
        keep: 0,
        tack: 0.3
      },
      { share: 1.2, base: '#8e8a86', patch: '#b5b1ab', cover: 0.5, scale: 5, keep: 0, soft: 0.35 }
    ]
  },
  donkey: {
    walk: 1,
    trot: 2.4,
    run: 6,
    gaits: { walk: LATERAL, trot: TROT, run: GALLOP },
    lift: 0.14,
    turn: 1.2,
    lie: null,
    sit: null,
    settle: 3,
    paws: false,
    graze: [1.35, 0.1],
    carry: [0.08, 0.05],
    chew: 0.4,
    shy: 2.5,
    acts: { stand: 6, graze: 3, lie: 0, sit: 0, sleep: 0, scratch: 0, stroll: 1.5 },
    health: 80,
    flank: 0.29,
    mass: 0.16,
    look: [260, 0.3, 0.002, 0],
    vary: 0.03,
    tail: { wave: 0.09, pace: 1.4, flick: 0.5 },
    coats: [
      { share: 3, base: '#8d847a', patch: '#7a7168', cover: 0.4, scale: 2, keep: 0.05, soft: 0.3 },
      {
        share: 1.4,
        base: '#5b4a3d',
        patch: '#4a3b30',
        cover: 0.4,
        scale: 2,
        keep: 0.05,
        soft: 0.3
      },
      { share: 1, base: '#c9c0b4', patch: '#b5aca0', cover: 0.4, scale: 2, keep: 0.05, soft: 0.3 }
    ]
  },
  pig: {
    walk: 0.8,
    trot: 2.2,
    run: 5,
    gaits: { walk: LATERAL, trot: TROT, run: GALLOP },
    lift: 0.12,
    turn: 1.8,
    lie: [0.17, 0.17],
    sit: null,
    settle: 1.8,
    paws: false,
    graze: [0.55, 0.12],
    carry: [0.1, 0],
    chew: 1,
    shy: 3.5,
    acts: { stand: 1.5, graze: 6, lie: 1.5, sit: 0, sleep: 0, scratch: 0, stroll: 4 },
    health: 60,
    flank: 0.17,
    mass: 0.09,
    look: [230, 0.8, 0.003, 0],
    vary: 0.1,
    tail: { wave: 0.3, pace: 6, flick: 0.5 },
    coats: [
      { share: 4, base: '#2c2725', patch: '#40362f', cover: 0.4, scale: 3, keep: 0.05, soft: 0.25 },
      {
        share: 1.5,
        base: '#4a3d35',
        patch: '#2e2724',
        cover: 0.45,
        scale: 3,
        keep: 0.05,
        soft: 0.2
      },
      { share: 1, base: '#c9a596', patch: '#2f2926', cover: 0.46, scale: 2.6, keep: 0.1 }
    ]
  },
  cat: {
    walk: 0.6,
    trot: 1.8,
    run: 7,
    gaits: { walk: LATERAL, trot: TROT, run: GALLOP },
    lift: 0.1,
    turn: 3.4,
    lie: [0.055, 0.075],
    sit: 0.075,
    settle: 0.9,
    paws: true,
    graze: null,
    carry: [0.05, 0],
    chew: 0,
    shy: 6,
    acts: { stand: 1.5, graze: 0, lie: 2, sit: 5, sleep: 0, scratch: 1, stroll: 2.5 },
    health: 20,
    mass: 0.005,
    look: [520, 0.7, 0, 0],
    vary: 0.08,
    tail: { wave: 0.18, pace: 1.6, flick: 0.4 },
    coats: [
      { share: 3, base: '#cdcdcd', patch: '#cdcdcd', cover: 0, scale: 1, keep: 1 },
      { share: 2, base: '#8a7f70', patch: '#3c342d', cover: 0.5, scale: 9, keep: 0, brindle: true },
      { share: 1.5, base: '#e8e2d8', patch: '#26211f', cover: 0.5, scale: 7, keep: 0 },
      { share: 1, base: '#23201f', patch: '#2d2827', cover: 0.3, scale: 5, keep: 0, soft: 0.2 }
    ]
  },
  peacock: {
    walk: 0.6,
    trot: 1.6,
    run: 3.6,
    gaits: { walk: [0, 0.5, 0, 0.5], trot: [0, 0.5, 0, 0.5], run: [0, 0.5, 0, 0.5] },
    lift: 0.3,
    turn: 2,
    lie: null,
    sit: null,
    settle: 1,
    paws: false,
    graze: [1.75, 0.12],
    carry: [0.05, 0],
    chew: 0,
    shy: 5,
    acts: { stand: 3, graze: 3, lie: 0, sit: 0, sleep: 0, scratch: 0, stroll: 3 },
    health: 14,
    mass: 0.005,
    look: [0, 0, 0.0016, 1],
    cards: true,
    vary: 0.06,
    tail: { wave: 0.03, pace: 1, flick: 0.05 },
    coats: [plain]
  },
  duck: {
    walk: 0.35,
    trot: 0.9,
    run: 1.8,
    gaits: { walk: [0, 0.5, 0, 0.5], trot: [0, 0.5, 0, 0.5], run: [0, 0.5, 0, 0.5] },
    lift: 0.3,
    turn: 1.6,
    lie: null,
    sit: null,
    settle: 1,
    paws: false,
    graze: [1.5, 0.1],
    carry: [0, 0],
    chew: 0,
    shy: 5,
    acts: { stand: 3, graze: 1.5, lie: 0, sit: 0, sleep: 0, scratch: 0, stroll: 4 },
    health: 9,
    mass: 0.003,
    look: [0, 0, 0.0012, 0.8],
    vary: 0.08,
    tail: { wave: 0.25, pace: 6, flick: 0.1 },
    coats: [plain]
  }
}

const COLORS = new Map<string, THREE.Color>()
/** A colour in linear light. */
export function color(hex: string) {
  let c = COLORS.get(hex)
  if (!c) {
    c = new THREE.Color(hex)
    COLORS.set(hex, c)
  }
  return c
}
