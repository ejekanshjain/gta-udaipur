/**
 * Every character in the game. Each look mixes a body, a head, and a face from the source avatars,
 * then says how to paint them and which garments to add. Slots a, b, and c can change colour per person.
 */

const SKIN = { fair: '#ae7c56', wheat: '#9f6e49', brown: '#8a5d3a', deep: '#6f482c' }
const BLACK = '#15110f'
const GREY = '#5d5853'
const WHITE = '#d9d4cb'
const EYES = '#3a2214'

const legs =
  (hi, lo = 0.13) =>
  (_, y) =>
    y > lo && y < hi
const mojari = { on: 'shoes', color: '#5a3520', contrast: 0.7 }

/** Cloth over the shoulders with a scooped neck, for painting tops onto bare skin. */
const scoop = (hem, front, sleeve) =>
  `(K != 4) * smooth(${hem - 0.005}, ${hem + 0.005}, y) * np.maximum(smooth(0.082, 0.09, ax), smooth(${front} + 0.004, ${front} - 0.004, y - 2.4 * ax * ax - (z < -0.05) * 0.03)) * (arm < ${sleeve})`
const sleeves = (_, n) => (n.includes('UpperArm') ? 0.004 : 0)

/** Bare-armed body with a painted blouse and midriff, for sarees and ghagras. */
const blouse = (skin, color, { hem = 1.1, front = 1.335, sleeve = 0.6, ...o } = {}) => ({
  body: 'Female_Party_01',
  skin,
  allBare: ['sleeves', 'legs'],
  bare: ['torso'],
  hide: legs(0.9),
  paint: [
    { on: 'all', color: skin, contrast: 0.12, where: '(K == 1)' },
    { on: 'shoes', color: '#6b3b22', contrast: 0.6 },
    { on: 'all', color, slot: 'b', contrast: 0.15, where: scoop(hem, front, sleeve), ...o }
  ],
  shapeBody: sleeves
})

/** A long scarf pleated over the left shoulder. */
const DUPATTA = {
  nu: 14,
  nv: 48,
  gap: 0.012,
  path: [
    [0.09, 0.74, 0.19, 0.085, 1, 0, 0, 0.3],
    [0.095, 1.0, 0.18, 0.08, 1, 0, 0, 0.28],
    [0.1, 1.22, 0.17, 0.07, 1, 0, 0, 0.24],
    [0.11, 1.38, 0.08, 0.06, 1, 0, 0, 0.2],
    [0.115, 1.43, -0.05, 0.055, 1, 0, 0, 0.19],
    [0.115, 1.34, -0.17, 0.065, 1, 0, 0, 0.22],
    [0.11, 1.1, -0.21, 0.08, 1, 0, 0, 0.26],
    [0.105, 0.72, -0.23, 0.09, 1, 0, 0, 0.3]
  ],
  pins: [[0.48, 0.58, 3]]
}

/** A checked cloth round the neck with both ends in front. */
const GAMCHA = {
  nu: 10,
  nv: 40,
  gap: 0.011,
  path: [
    [0.09, 1.02, 0.17, 0.045, 1, 0, 0, 0.12],
    [0.095, 1.22, 0.16, 0.045, 1, 0, 0, 0.12],
    [0.1, 1.42, 0.09, 0.045, 1, 0.1, 0, 0.12],
    [0.085, 1.5, -0.03, 0.04, 0.8, -0.5, 0, 0.12],
    [0, 1.51, -0.1, 0.04, 0, 1, 0, 0.12],
    [-0.085, 1.5, -0.03, 0.04, -0.8, -0.5, 0, 0.12],
    [-0.1, 1.42, 0.09, 0.045, -1, 0.1, 0, 0.12],
    [-0.095, 1.22, 0.16, 0.045, -1, 0, 0, 0.12],
    [-0.09, 1.0, 0.17, 0.045, -1, 0, 0, 0.12]
  ],
  pins: [[0.4, 0.6, 3]]
}

/** The loose end of a saree: across the chest from the right hip, over the left shoulder, and down the back. */
const PALLU = {
  nu: 16,
  nv: 54,
  gap: 0.011,
  path: [
    [-0.17, 0.99, 0.02, 0.09, 0, 1, 0, 0.3],
    [-0.12, 1.07, 0.13, 0.12, 0.35, 0.94, 0, 0.42],
    [0, 1.2, 0.16, 0.12, 0.55, 0.8, 0, 0.5],
    [0.09, 1.36, 0.08, 0.075, 0.9, 0.4, 0, 0.4],
    [0.12, 1.42, -0.05, 0.06, 1, 0, 0, 0.36],
    [0.11, 1.3, -0.17, 0.09, 1, 0, 0, 0.42],
    [0.1, 1.0, -0.22, 0.13, 1, 0, 0, 0.5],
    [0.1, 0.68, -0.24, 0.16, 1, 0, 0, 0.5]
  ],
  pins: [
    [0, 0.02],
    [0.52, 0.6, 3]
  ]
}

const man = o => ({
  sex: 'm',
  hair: BLACK,
  eyes: EYES,
  size: 0.955,
  skin: SKIN.wheat,
  areas: [],
  ...o
})
const woman = o => ({
  sex: 'f',
  hair: BLACK,
  eyes: EYES,
  size: 0.935,
  skin: SKIN.fair,
  kajal: 0.35,
  areas: [],
  ...o
})
const CITY = ['old', 'modern']
const JEANS = { on: 'bottom', color: '#33475f', denim: 1, slot: 'b', contrast: 0.9 }

/** White kurta and pyjama that other outfits start from. */
const kurta = (top, bottom = '#e6dfd1', extra = []) => ({
  body: 'Male_Adult_15',
  bare: ['shoes'],
  paint: [
    { on: 'top', slot: 'a', ...top },
    { on: 'bottom', color: bottom, slot: 'b' },
    mojari,
    ...extra
  ]
})
/** Sleeveless jacket painted over a kurta, with buttons and a slightly raised edge. */
const waistcoat = (color, button = '#2a2320') => [
  { on: 'all', color, slot: 'c', contrast: 0.7, where: '(K == 1) * smooth(0.925, 0.93, y)' },
  {
    on: 'all',
    color: '#0c0a09',
    alpha: 0.5,
    where: '(K == 1) * (z > 0) * (ax < 0.0035) * (y > 0.93) * (y < 1.5)'
  },
  {
    on: 'all',
    color: button,
    where:
      '(K == 1) * (z > 0) * (np.hypot(x + 0.012, (y - 0.98) % 0.085 - 0.0425) < 0.0065) * (y > 0.98) * (y < 1.5)'
  }
]
const raised = ([, y], n) => (/Spine|Pelvis|Neck/.test(n) && y > 0.93 ? 0.007 : 0)

const saree = (colors, o = {}) => ({
  skirt: {
    print: 'block',
    colors,
    cm: [90, 98],
    slot: 'a',
    bands: [{ at: 91, wide: 9, gold: '#cf9c3c' }],
    ...o
  },
  pallu: {
    print: 'block',
    colors,
    cm: [170, 60],
    kind: 'cloth',
    slot: 'a',
    border: { gold: '#cf9c3c', wide: 4 },
    ...o,
    bands: undefined
  }
})
const SAREE_SKIRT = { waist: 0.095, hem: 0.03, flare: 1.75, pleats: 1.4, folds: 9 }

/** @type {any[]} */
export const LOOKS = [
  // Heroes
  man({
    id: 'veer',
    hero: true,
    atlas: 2048,
    normal: 1024,
    size: 0.985,
    body: 'Male_Adult_08',
    head: 'Male_Adult_07',
    face: 'Male_Adult_17',
    stubble: 0.3,
    bare: ['sleeves', 'torso'],
    paint: [
      { on: 'top', color: '#a8482a', contrast: 0.9 },
      { on: 'bottom', color: '#33475f', denim: 1, contrast: 0.9 },
      { on: 'shoes', color: '#5b3a24' }
    ]
  }),
  woman({
    id: 'meera',
    hero: true,
    atlas: 2048,
    normal: 1024,
    size: 0.965,
    body: 'Female_Adult_03',
    head: 'Female_Adult_07',
    face: 'Female_Adult_14',
    brow: 0.215,
    bindi: '#8a1420',
    allBare: ['sleeves'],
    bare: ['torso'],
    paint: [
      { on: 'top', print: 'block', colors: ['#2f5d73', '#e2c78f', '#c8693a'] },
      { on: 'bottom', color: '#3b5270', denim: 1, contrast: 0.7 },
      { on: 'shoes', color: '#7a4a28' },
      {
        on: 'all',
        print: 'block',
        colors: ['#2f5d73', '#e2c78f', '#c8693a'],
        contrast: 0.5,
        where: `${scoop(1.2, 1.345, 0.95)} * (K != 2)`
      }
    ],
    shapeBody: sleeves,
    wear: [
      ['braid', { long: 0.46 }],
      ['bangles', { count: 2, arms: ['L'] }]
    ]
  }),

  // Story
  man({
    id: 'retainer',
    ...kurta({ color: '#e2d6bd', slot: undefined }),
    head: 'Male_Adult_05',
    elder: true,
    cards: false,
    normal: 512,
    hair: WHITE,
    beard: '#e6e2da',
    gait: 'm_stroll',
    beads: '#e8dcc0',
    tiles: {
      turban: {
        print: 'bandhani',
        colors: ['#a3151c', '#f0dcae', '#e8a93a'],
        cm: [38, 34],
        gold: '#d8a645'
      }
    },
    wear: [
      ['moustache', { size: 2, curl: 1.25, long: 1.2 }],
      ['turban', { wraps: 9, bulk: 0.026, tail: 0.5, fan: 0.09 }],
      ['mala', { drop: 0.24, bead: 0.0055 }]
    ]
  }),
  man({
    id: 'villain',
    body: 'Business_Male_01',
    head: 'Male_Adult_20',
    face: 'Male_Adult_21',
    dropBody: [[0.33, 0.84, 0.62, 1]],
    normal: 512,
    size: 0.99,
    skin: SKIN.fair,
    stubble: 0.1,
    paint: [
      { on: 'all', color: '#1b2233', contrast: 0.55, where: '(K != 4) * (K != 3)' },
      { on: 'shoes', color: '#1c1512' },
      {
        on: 'all',
        color: '#a3202c',
        where: '(K == 1) * (z > 0.02) * (x > 0.142) * (x < 0.185) * (y > 1.272) * (y < 1.297)'
      }
    ],
    tiles: { jacket: { color: '#1b2233', cm: [27, 53], buttons: '#d3a548' } },
    wear: [['bandhgala'], ['moustache', { size: 0.8, curl: 0 }]]
  }),
  man({
    id: 'enforcer',
    body: 'Male_Adult_14',
    head: 'Business_Male_04',
    face: 'Male_Adult_17',
    normal: 512,
    size: 1.03,
    jaw: 0.07,
    skin: SKIN.brown,
    stubble: 0.34,
    beads: '#c99a3c',
    gait: 'm_cool',
    paint: [
      { on: 'top', color: '#1d1b1c' },
      { on: 'bottom', color: '#2e3138', denim: 1 },
      { on: 'shoes', color: '#1b1614' }
    ],
    wear: [
      ['moustache', { size: 1.3, curl: 0.2, long: 1 }],
      ['mala', { drop: 0.09, bead: 0.0032, n: 60 }]
    ]
  }),
  man({
    id: 'driver',
    body: 'Wood_Male_01',
    head: 'Male_Adult_07',
    face: 'Wood_Male_01',
    skin: SKIN.brown,
    stubble: 0.25,
    paint: [
      { on: 'top', color: '#9d8455' },
      { on: 'bottom', color: '#4c463c' },
      { on: 'shoes', color: '#4b2f1d' }
    ],
    tiles: {
      gamcha: { print: 'check', colors: ['#c43b2c', '#efe4d0'], cm: [150, 45], kind: 'cloth' }
    },
    wear: [
      ['moustache', { size: 1, curl: 0.1 }],
      ['sash', { tile: 'gamcha', ...GAMCHA }]
    ]
  }),
  woman({
    ...blouse(SKIN.wheat, '#20384a', { hem: 1.09, sleeve: 0.85 }),
    id: 'curator',
    head: 'Female_Adult_07',
    face: 'Female_Adult_14',
    brow: 0.22,
    skin: SKIN.wheat,
    normal: 512,
    cards: false,
    bindi: '#5d1020',
    tiles: saree(['#7d8f6a', '#e9dcb4', '#20384a']),
    wear: [
      ['skirt', SAREE_SKIRT],
      ['sash', { tile: 'pallu', ...PALLU }],
      ['bun'],
      ['bangles', { count: 2 }]
    ],
    bangles: ['#d3a03c', '#20384a', '#d3a03c']
  }),

  // Police
  man({
    id: 'constable',
    body: 'Police_Male_01',
    head: 'Male_Adult_20',
    face: 'Police_Male_01',
    skin: SKIN.brown,
    gearFrom: 'Police_Male_01',
    gearColor: '#3a2416',
    erase: [
      [0.1, 0.48, 0.2, 0.57],
      [0.81, 0.48, 0.91, 0.57],
      [0.38, 0.35, 0.46, 0.4],
      [0.55, 0.35, 0.64, 0.4]
    ],
    paint: [
      { on: 'top', color: '#a58a5c' },
      { on: 'bottom', color: '#9c8155' },
      { on: 'shoes', color: '#4a2a18' },
      { on: 'all', color: '#40261a', where: '(K == 1) * (y > 0.985) * (y < 1.03)' }
    ],
    tiles: { cap: { color: '#8c7143', cm: [60, 30] } },
    wear: [
      ['moustache', { size: 1, curl: 0.4 }],
      ['cap', { kind: 'beret' }]
    ]
  }),
  man({
    id: 'inspector',
    body: 'Police_Male_05',
    face: 'Male_Adult_15',
    // The source is a naval officer. Drop the emblem and paint out every insignia.
    dropHead: [[0.112, 0.585, 0.25, 0.776]],
    size: 0.975,
    bare: ['sleeves'],
    paint: [
      {
        on: 'top',
        color: '#a88d5e',
        flat: [
          [0.27, 0.45, 0.375, 0.61],
          [0.635, 0.45, 0.72, 0.61]
        ]
      },
      { on: 'bottom', color: '#9c8155' },
      { on: 'shoes', color: '#4a2a18' }
    ],
    paintHead: [
      { box: [0.33, 0.63, 0.67, 0.78], color: '#14110f', contrast: 0, dark: true },
      { box: [0.31, 0.79, 0.79, 0.915], color: '#5a3018', contrast: 0.3, dark: true },
      { box: [0.19, 0.58, 1, 0.93], color: '#a08452', white: true, contrast: 1 }
    ],
    wear: [['moustache', { size: 1.05, curl: 0.5 }]]
  }),
  man({
    id: 'armed',
    body: 'Police_Male_01',
    head: 'Male_Adult_20',
    face: 'Male_Adult_17',
    skin: SKIN.brown,
    gearFrom: 'Police_Male_01',
    erase: [
      [0.1, 0.48, 0.2, 0.57],
      [0.81, 0.48, 0.91, 0.57],
      [0.38, 0.35, 0.46, 0.4],
      [0.55, 0.35, 0.64, 0.4]
    ],
    paint: [
      { on: 'top', color: '#8f7a50' },
      { on: 'bottom', color: '#86714a' },
      { on: 'shoes', color: '#1e1814' }
    ],
    tiles: {
      cap: { color: '#4b4a36', cm: [60, 30] },
      vest: { color: '#23262a', cm: [110, 40] }
    },
    wear: [['moustache', { size: 0.9, curl: 0.1 }], ['vest'], ['cap', { kind: 'helmet' }]]
  }),

  // Men of the city
  man({
    id: 'shirt_1',
    areas: ['old', 'modern', 'tourist'],
    body: 'Male_Adult_08',
    head: 'Medical_Male_01',
    face: 'Wood_Male_01',
    bare: ['sleeves', 'torso'],
    stubble: 0.12,
    paint: [
      {
        on: 'top',
        print: 'plaid',
        colors: ['#8fa9c4', '#33517a', '#c9d3da'],
        slot: 'a',
        contrast: 0.9
      },
      { on: 'bottom', color: '#3a3d45', slot: 'b' },
      { on: 'shoes', color: '#3a2417' }
    ],
    variants: [
      {},
      { a: '#c99a8f', b: '#54483a' },
      { a: '#9bb39a', b: '#2f3a4a' },
      { a: '#d1c39a', b: '#3d3a38' },
      { a: '#b3a3c4', b: '#2c2e33' }
    ]
  }),
  man({
    id: 'shirt_2',
    areas: CITY,
    body: 'Male_Adult_14',
    face: 'Police_Male_01',
    skin: SKIN.brown,
    stubble: 0.12,
    paint: [
      { on: 'top', color: '#cfd6dc', slot: 'a' },
      { on: 'bottom', color: '#5a4b3a', slot: 'b' },
      { on: 'shoes', color: '#2e1c12' }
    ],
    variants: [
      {},
      { a: '#d9c79e', b: '#3a3a3f' },
      { a: '#9fb6cf', b: '#2d3340' },
      { a: '#c8a7a0', b: '#4a4036' },
      { a: '#e6e2d6', b: '#6b5b43' }
    ],
    wear: [['moustache', { size: 1.05, curl: 0 }]]
  }),
  man({
    id: 'shirt_3',
    areas: ['old', 'modern', 'village'],
    body: 'Wood_Male_01',
    head: 'Male_Adult_20',
    face: 'Male_Adult_15',
    skin: SKIN.brown,
    stubble: 0,
    paint: [{ on: 'top', color: '#b9583f', slot: 'a' }, JEANS, { on: 'shoes', color: '#5b3a24' }],
    variants: [
      {},
      { a: '#5d7f8f' },
      { a: '#d8cfb8', b: '#4a4f58' },
      { a: '#6f7f4f' },
      { a: '#8f5a7a', b: '#2d3238' }
    ]
  }),
  man({
    id: 'student_m',
    areas: ['modern', 'tourist'],
    body: 'Male_Adult_06',
    head: 'Male_Adult_10',
    face: 'Male_Adult_21',
    bare: ['sleeves'],
    gait: 'm_cool',
    skin: SKIN.fair,
    paint: [
      { on: 'top', color: '#5c7f63', slot: 'a' },
      { ...JEANS, slot: undefined },
      { on: 'shoes', color: '#d7d4cd', contrast: 0.9 }
    ],
    tiles: { bag: { color: '#2d3444', cm: [70, 45], slot: 'c' } },
    variants: [
      {},
      { a: '#d5a53b', c: '#5b2a2a' },
      { a: '#b84a3c', c: '#23323a' },
      { a: '#d9d5cc', c: '#3a4a35' }
    ],
    wear: [['bag']]
  }),
  man({
    id: 'tshirt',
    areas: CITY,
    body: 'Male_Adult_09',
    head: 'Male_Adult_08',
    face: 'Male_Adult_17',
    bare: ['sleeves'],
    skin: SKIN.brown,
    stubble: 0.18,
    erase: [
      [0.4, 0.5, 0.62, 0.7],
      [0.03, 0.7, 0.16, 0.83]
    ],
    paint: [
      { on: 'top', color: '#8a2f35', slot: 'a', contrast: 0.5 },
      JEANS,
      { on: 'shoes', color: '#6d5a46' }
    ],
    variants: [
      {},
      { a: '#2f4a6b' },
      { a: '#d2cdbf', b: '#3a3a3d' },
      { a: '#3c5a46' },
      { a: '#d08a2c', b: '#39424d' }
    ]
  }),
  man({
    id: 'shopkeeper',
    areas: ['old', 'tourist'],
    body: 'Business_Male_04',
    head: 'Male_Adult_14',
    skin: SKIN.wheat,
    hair: '#2a2522',
    size: 0.94,
    gait: 'm_stroll',
    paint: [
      { on: 'top', color: '#d8d2c4' },
      { on: 'bottom', color: '#4b4238' },
      {
        on: 'all',
        color: '#5a2f2b',
        slot: 'c',
        contrast: 0.25,
        where: '(K == 1) * np.maximum(smooth(0.32, 0.27, src), z < 0) * (y > 0.8) * (y < 1.535)'
      }
    ],
    variants: [{}, { c: '#2f3f4f' }, { c: '#5b5a3a' }, { c: '#6e5a48' }],
    wear: [['moustache', { size: 1.1, curl: 0 }]]
  }),
  man({
    id: 'kurta_1',
    areas: ['old', 'tourist', 'modern'],
    ...kurta({ color: '#c7d3cf' }),
    head: 'Male_Adult_07',
    face: 'Male_Adult_17',
    stubble: 0.15,
    variants: [
      {},
      { a: '#d9b27a' },
      { a: '#a9bfd6', b: '#dfe3e6' },
      { a: '#c98f7a', b: '#e9e0cf' },
      { a: '#e4e0d4' },
      { a: '#8fa58a' }
    ]
  }),
  man({
    id: 'kurta_2',
    areas: ['old'],
    ...kurta({ color: '#e4e2dc' }),
    skin: SKIN.fair,
    variants: [{}, { a: '#bcd0de', b: '#dfe5e8' }, { a: '#d9d0b4' }, { a: '#a8b49c', b: '#d6d8cc' }]
  }),
  man({
    id: 'nehru',
    areas: ['old', 'modern'],
    ...kurta({ color: '#e8e3d6' }, '#e8e3d6', waistcoat('#4a3b2e')),
    head: 'Male_Adult_14',
    face: 'Male_Adult_05',
    elder: true,
    hair: '#8f8a84',
    beard: '#8f8a84',
    gait: 'm_stroll',
    shapeBody: raised,
    tiles: { cap: { color: '#e9e6de', cm: [60, 30] } },
    variants: [{}, { c: '#2f3f50' }, { c: '#6b2f2c' }, { c: '#5a6048' }],
    wear: [
      ['moustache', { size: 1.1, curl: 0 }],
      ['cap', { kind: 'topi' }]
    ]
  }),
  man({
    id: 'turban_1',
    areas: ['old', 'village', 'tourist'],
    ...kurta({ color: '#dcd6c8' }, '#e3ddcf'),
    head: 'Male_Adult_07',
    face: 'Police_Male_01',
    cards: false,
    skin: SKIN.brown,
    stubble: 0.35,
    hide: (_, y) => y > 0.1 && y < 0.6,
    tiles: {
      turban: {
        print: 'leheriya',
        colors: ['#d3392b', '#f0b429', '#d3392b', '#1f7a55'],
        cm: [38, 34],
        slot: 'c'
      },
      dhoti: { color: '#e6dfd0', cm: [70, 60] }
    },
    variants: [{}, { c: '#d32f7a' }, { c: '#e0701c' }, { c: '#7a3fa0' }],
    wear: [
      ['dhoti'],
      ['moustache', { size: 1.15, curl: 1, long: 1.05 }],
      ['turban', { wraps: 9, bulk: 0.034, roll: 0.018 }]
    ]
  }),
  man({
    id: 'turban_2',
    areas: ['village', 'old'],
    ...kurta({ color: '#d9d0ba' }, '#e0d8c6'),
    head: 'Male_Adult_05',
    elder: true,
    cards: false,
    skin: SKIN.deep,
    hair: WHITE,
    beard: '#cfc9be',
    gait: 'm_stroll',
    hide: (_, y) => y > 0.1 && y < 0.6,
    tiles: {
      turban: {
        print: 'bandhani',
        colors: ['#c2202c', '#f6e7bd', '#f0b429'],
        cm: [38, 34],
        slot: 'c'
      },
      dhoti: { color: '#ddd4c0', cm: [70, 60] },
      gamcha: { print: 'check', colors: ['#e8dfcc', '#b03a2e'], cm: [150, 45], kind: 'cloth' }
    },
    variants: [{}, { c: '#d9a01c' }, { c: '#c9441f' }, { c: '#a81f5e' }],
    wear: [
      ['dhoti'],
      ['beard', { long: 0.035, bulge: 0.01 }],
      ['moustache', { size: 1.9, curl: 0.9, long: 1.15 }],
      ['sash', { tile: 'gamcha', ...GAMCHA }],
      ['turban', { wraps: 10, bulk: 0.04, roll: 0.019, twist: 1.6 }]
    ]
  }),
  man({
    id: 'boatman',
    areas: ['tourist'],
    body: 'Male_Adult_09',
    head: 'Male_Adult_20',
    face: 'Police_Male_01',
    skin: SKIN.deep,
    bare: ['sleeves'],
    stubble: 0.3,
    erase: [
      [0.4, 0.5, 0.62, 0.7],
      [0.03, 0.7, 0.16, 0.83]
    ],
    paint: [
      { on: 'top', color: '#c9c2ae', contrast: 0.5 },
      { on: 'bottom', color: '#4f5a5e' },
      { on: 'shoes', color: '#4a2f1e' }
    ],
    tiles: {
      gamcha: { print: 'check', colors: ['#2f6b7a', '#e6dcc4'], cm: [150, 45], kind: 'cloth' }
    },
    wear: [
      ['moustache', { size: 1, curl: 0.2 }],
      ['sash', { tile: 'gamcha', ...GAMCHA }]
    ]
  }),
  man({
    id: 'sadhu',
    areas: ['old', 'tourist'],
    body: 'Male_Adult_21',
    head: 'Male_Adult_05',
    drop: ['keffiyeh'],
    cards: false,
    elder: true,
    skin: SKIN.brown,
    hair: WHITE,
    beard: '#d6cfc0',
    tilak: '#d8431c',
    gait: 'm_stroll',
    size: 0.94,
    paint: [
      { on: 'top', color: '#d06a1c' },
      { on: 'bottom', color: '#d06a1c' },
      { on: 'shoes', color: '#4a2c1a' }
    ],
    tiles: {
      turban: { color: '#d8641a', cm: [38, 34] },
      shawl: {
        color: '#b9481a',
        cm: [190, 50],
        kind: 'cloth',
        border: { gold: '#d99a3c', wide: 2 }
      }
    },
    wear: [
      ['beard', { long: 0.17 }],
      ['moustache', { size: 1.4, curl: -0.4, droop: 0.8 }],
      ['turban', { wraps: 7, bulk: 0.018, twist: 1.5 }],
      [
        'sash',
        {
          tile: 'shawl',
          ...GAMCHA,
          nu: 12,
          path: GAMCHA.path.map(p => [
            p[0] * 1.15,
            p[1] < 1.05 ? 0.82 : p[1],
            p[2],
            p[3] * 1.35,
            ...p.slice(4, 7),
            p[7] * 1.4
          ])
        }
      ],
      ['mala', { drop: 0.28, bead: 0.008 }]
    ]
  }),

  // Women
  woman({
    ...blouse(SKIN.fair, '#7d1a35'),
    id: 'saree_1',
    areas: ['old', 'modern', 'tourist'],
    head: 'Female_Adult_11',
    face: 'Female_Adult_10',
    bindi: '#a01020',
    sindoor: true,
    tiles: saree(['#b3202f', '#e6b34d', '#7d1a35']),
    variants: [
      {},
      { a: '#1f6f7d', b: '#c2571f' },
      { a: '#c96a1f', b: '#7a1f2c' },
      { a: '#6d3a8c', b: '#c79a2f' },
      { a: '#3f7a45', b: '#a02a3a' }
    ],
    wear: [
      ['skirt', SAREE_SKIRT],
      ['sash', { tile: 'pallu', ...PALLU }],
      ['bangles', { count: 4 }]
    ]
  }),
  woman({
    ...blouse(SKIN.brown, '#5a4a7a', { hem: 1.08 }),
    id: 'saree_2',
    areas: ['old', 'village'],
    head: 'Female_Adult_11',
    face: 'Female_Adult_06',
    cards: false,
    skin: SKIN.brown,
    hair: GREY,
    bindi: '#a01020',
    gait: 'f_slow',
    tiles: {
      skirt: {
        print: 'stripe',
        colors: ['#d8cdb6', '#7a5aa0'],
        cm: [90, 98],
        slot: 'a',
        bands: [{ at: 92, wide: 8, color: '#5a3a80' }]
      },
      odhni: {
        print: 'stripe',
        colors: ['#d8cdb6', '#7a5aa0'],
        cm: [150, 105],
        slot: 'a',
        border: { gold: '#6a4a90', wide: 4 }
      }
    },
    variants: [
      {},
      { a: '#c9d6d8', b: '#2f6a70' },
      { a: '#e3c9a0', b: '#8a3a20' },
      { a: '#d9b9b9', b: '#7a2a3a' }
    ],
    wear: [
      ['skirt', { ...SAREE_SKIRT, flare: 1.9 }],
      ['odhni', { wide: 1.35, long: 1.0 }],
      ['bangles', { count: 3 }]
    ]
  }),
  woman({
    ...blouse(SKIN.brown, '#c2361f', { hem: 1.05 }),
    id: 'ghagra_1',
    areas: ['old', 'village', 'tourist'],
    head: 'Female_Adult_11',
    face: 'Female_Adult_10',
    cards: false,
    skin: SKIN.brown,
    kajal: 0.6,
    bindi: '#a01020',
    tiles: {
      skirt: {
        print: 'leheriya',
        colors: ['#b5162b', '#e88f1c', '#b5162b', '#7a1245'],
        cm: [100, 98],
        slot: 'a',
        size: 1.1,
        bands: [
          { at: 84, wide: 3, gold: '#dcab45' },
          { at: 90, wide: 7, print: 'bandhani', colors: ['#14603f', '#f3dfa6'] },
          { at: 95.5, wide: 4, gold: '#dcab45' }
        ]
      },
      odhni: {
        print: 'bandhani',
        colors: ['#d8901a', '#fff1cf', '#b5162b'],
        cm: [150, 105],
        slot: 'c',
        border: { gold: '#dcab45', wide: 3, band: '#a3151c' }
      }
    },
    variants: [
      {},
      { a: '#1f7a4a', c: '#c2204a', b: '#1f5a7a' },
      { a: '#7a2a9a', c: '#d8541a', b: '#a02a5a' },
      { a: '#d0641a', c: '#1f8a7a', b: '#7a1a2a' }
    ],
    wear: [
      ['skirt', { waist: 0.095, flare: 4.2, hem: 0.04, folds: 16 }],
      ['odhni'],
      ['bangles', { count: 5 }]
    ]
  }),
  woman({
    ...blouse(SKIN.brown, '#1e1a1c', { hem: 1.05, sleeve: 0.95 }),
    id: 'ghagra_2',
    areas: ['village', 'old'],
    head: 'Female_Adult_11',
    face: 'Female_Adult_06',
    cards: false,
    skin: SKIN.brown,
    kajal: 0.5,
    bangles: ['#eae4d6', '#eae4d6', '#c23030'],
    tiles: {
      skirt: {
        print: 'block',
        colors: ['#1f1b1e', '#d23a2a', '#e8c25a'],
        cm: [100, 98],
        slot: 'a',
        bands: [
          { at: 88, wide: 10, print: 'block', colors: ['#a81c26', '#f0d48a'] },
          { at: 95.5, wide: 3, gold: '#c9c4b8' }
        ]
      },
      odhni: {
        print: 'bandhani',
        colors: ['#a81826', '#f6e3b4', '#e8b23a'],
        cm: [150, 105],
        slot: 'c',
        border: { gold: '#d9d3c4', wide: 2.5, band: '#1f1b1e' }
      }
    },
    variants: [{}, { c: '#d06a1a' }, { c: '#b01a6a' }, { c: '#d8a81a' }],
    wear: [
      ['skirt', { waist: 0.095, flare: 3.8, hem: 0.05, folds: 15 }],
      ['odhni', { wide: 1.6 }],
      ['bangles', { count: 8, at: 0.45 }]
    ]
  }),
  woman({
    id: 'salwar_1',
    areas: ['old', 'modern', 'tourist'],
    body: 'Medical_Female_01',
    head: 'Female_Adult_07',
    face: 'Female_Adult_06',
    bare: ['torso', 'sleeves'],
    paint: [
      { on: 'top', print: 'block', colors: ['#1f7a6d', '#f2e3b8', '#e0a030'], slot: 'a' },
      { on: 'bottom', color: '#e9ddc2', slot: 'b' },
      { on: 'shoes', color: '#8a5a34' }
    ],
    tiles: {
      dupatta: {
        color: '#d9822b',
        cm: [190, 40],
        kind: 'cloth',
        slot: 'c',
        border: { gold: '#e3c27a', wide: 2.5 }
      }
    },
    variants: [
      {},
      { a: '#b03060', b: '#f0e6d2', c: '#2f8a8a' },
      { a: '#3a5fa0', b: '#dfe3ea', c: '#c04a6a' },
      { a: '#d0702a', b: '#efe0c4', c: '#2f7a6a' },
      { a: '#6a4a9a', b: '#e9e2ee', c: '#d99ab0' }
    ],
    wear: [
      ['braid', { long: 0.4 }],
      ['sash', { tile: 'dupatta', ...DUPATTA }]
    ]
  }),
  woman({
    id: 'salwar_2',
    areas: ['old', 'modern'],
    body: 'Female_Adult_06',
    bare: ['shoes'],
    scarf: '#c9487a',
    paint: [
      { on: 'top', color: '#5a4f8a', slot: 'a' },
      { on: 'bottom', color: '#4a4076', slot: 'b' }
    ],
    paintHead: [{ box: [0, 0, 1, 1], color: '#c9487a', white: true, slot: 'c', contrast: 1 }],
    variants: [
      {},
      { a: '#2f7a72', b: '#266058', c: '#e0a83a' },
      { a: '#a04a2f', b: '#7a3826', c: '#e8d9b8' },
      { a: '#2f3f5a', b: '#26334a', c: '#8fb0c9' }
    ]
  }),
  woman({
    id: 'kurti_1',
    areas: ['modern', 'tourist'],
    body: 'Female_Adult_03',
    head: 'Female_Adult_11',
    skin: SKIN.wheat,
    allBare: ['sleeves'],
    bare: ['torso'],
    paint: [
      { on: 'top', print: 'block', colors: ['#c9502f', '#f4e2b8', '#7a1f2c'], slot: 'a' },
      { on: 'bottom', color: '#e6dcc6', slot: 'b', contrast: 0.28 },
      { on: 'shoes', color: '#7a4a28' },
      {
        on: 'all',
        print: 'block',
        colors: ['#c9502f', '#f4e2b8', '#7a1f2c'],
        slot: 'a',
        contrast: 0.5,
        where: `${scoop(1.2, 1.345, 0.5)} * (K != 2)`
      }
    ],
    shapeBody: sleeves,
    variants: [
      {},
      { a: '#2f8a8a', b: '#d9d3dc' },
      { a: '#d9a02f', b: '#a8606a' },
      { a: '#a03a7a', b: '#8f9ab0' }
    ]
  }),
  woman({
    id: 'student_f',
    areas: ['modern', 'tourist'],
    body: 'Female_Adult_14',
    head: 'Female_Adult_03',
    face: 'Female_Adult_14',
    brow: 0.215,
    skin: SKIN.fair,
    bare: ['torso'],
    paint: [{ on: 'top', color: '#b5626a', slot: 'a' }, JEANS, { on: 'shoes', color: '#5a4030' }],
    tiles: { bag: { color: '#6a4a34', cm: [70, 45], slot: 'c' } },
    variants: [
      {},
      { a: '#4f7a8a', c: '#2f3444' },
      { a: '#c9a24a', c: '#4a3a5a' },
      { a: '#7a8a5a', c: '#8a4a34' }
    ],
    wear: [['bag', { size: 0.85 }]]
  }),
  woman({
    id: 'rida',
    areas: ['old'],
    body: 'Female_Adult_10',
    kajal: 0,
    bare: ['shoes'],
    paint: [
      { on: 'top', color: '#8fb3c4', slot: 'a', contrast: 0.7 },
      { on: 'bottom', color: '#8fb3c4', slot: 'a', contrast: 0.7 },
      {
        on: 'all',
        print: 'block',
        colors: ['#f0e6d6', '#c9587a', '#5a8a5a'],
        where: '(K != 4) * (K != 3) * (y < 0.17) * (y > 0.03)'
      }
    ],
    variants: [{}, { a: '#d3a0b0' }, { a: '#b8c79a' }, { a: '#d9c08a' }, { a: '#b0a3cc' }]
  }),

  // Visitors
  man({
    id: 'tourist_m',
    areas: ['tourist'],
    body: 'Male_Adult_05',
    hair: undefined,
    eyes: undefined,
    skin: undefined,
    smile: 0,
    size: 1
  }),
  man({
    id: 'tourist_m2',
    areas: ['tourist'],
    body: 'Male_Adult_20',
    hair: undefined,
    eyes: undefined,
    skin: undefined,
    size: 1.01,
    bare: ['sleeves'],
    paint: [{ on: 'top', color: '#5d7688', slot: 'a' }],
    variants: [{}, { a: '#8a5a4a' }, { a: '#6a7a5a' }],
    tiles: { bag: { color: '#4a5238', cm: [70, 45] } },
    wear: [['bag', { size: 1.25 }]]
  }),
  woman({
    id: 'tourist_f',
    areas: ['tourist'],
    body: 'Female_Adult_12',
    hair: undefined,
    eyes: undefined,
    skin: undefined,
    kajal: 0,
    size: 0.98,
    erase: [[0.5, 0.52, 0.62, 0.68]],
    waistline: 0.95,
    bare: ['legs', 'torso'],
    paint: [{ on: 'top', color: '#d9cdb4', slot: 'a', contrast: 0.6 }],
    variants: [{}, { a: '#9ab8b0' }, { a: '#d8a090' }]
  }),

  // Schoolchildren. They only ever walk past.
  {
    id: 'school_b',
    sex: 'b',
    child: true,
    areas: ['old', 'modern'],
    body: 'Male_Child_01',
    skin: SKIN.wheat,
    hair: BLACK,
    eyes: EYES,
    size: 0.95,
    erase: [[0.4, 0.5, 0.6, 0.74]],
    paint: [
      { on: 'top', color: '#e6e8ea', contrast: 0.6 },
      { on: 'bottom', color: '#4a4f5a', contrast: 0.3 },
      { on: 'shoes', color: '#1c1a1a', contrast: 0.6 },
      {
        on: 'all',
        color: '#7a1f2c',
        where: '(K == 1) * (z > 0) * (ax < 0.009 + 0.035 * (1.17 - y)) * (y > 0.93) * (y < 1.17)'
      }
    ],
    tiles: { bag: { color: '#2f4a7a', cm: [70, 45], slot: 'c' } },
    variants: [{}, { c: '#8a2f35' }, { c: '#3a6a4a' }],
    wear: [['bag', { size: 0.85 }]]
  },
  {
    id: 'school_g',
    blond: true,
    erase: [[0.55, 0.76, 0.66, 0.84]],
    sex: 'g',
    child: true,
    areas: ['old', 'modern'],
    body: 'Female_Child_01',
    skin: SKIN.wheat,
    hair: BLACK,
    eyes: EYES,
    size: 0.95,
    paint: [
      { on: 'top', color: '#7fa6c9', contrast: 0.6 },
      { on: 'bottom', color: '#e9eaec', contrast: 0.7 },
      { on: 'shoes', color: '#1c1a1a', contrast: 0.6 },
      {
        on: 'all',
        color: '#eceef0',
        where:
          '(K == 1) * (np.abs(ax - 0.02 - 0.32 * np.maximum(0, y - 0.97)) < 0.017) * (y > 0.95)'
      }
    ],
    tiles: { bag: { color: '#8a2f5a', cm: [70, 45], slot: 'c' } },
    variants: [{}, { c: '#2f4a7a' }, { c: '#7a5a2f' }],
    wear: [['bag', { size: 0.85 }]]
  }
]
