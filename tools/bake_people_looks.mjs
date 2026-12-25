/**
 * Every character in the game. Each look mixes a body, a head, and a face from the source avatars,
 * then says how to paint them and which garments to add. Slots a, b, and c can change colour per person.
 */

const SKIN = {
  fair: '#a87c5f',
  wheat: '#986a4d',
  olive: '#8b6247',
  brown: '#7d543b',
  dusk: '#6d4731',
  deep: '#5b3b29'
}
const BLACK = '#15110f'
const GREY = '#5d5853'
const WHITE = '#d9d4cb'
const EYES = '#3a2214'

const legs =
  (hi, lo = 0.13) =>
  (_, y) =>
    y > lo && y < hi
const mojari = { on: 'shoes', color: '#5a3520', contrast: 0.7 }

/**
 * A neckline as angles above the horizon, seen from the middle of the upper chest: at the front, the shoulders, and the back.
 * Cloth is painted below it, and the trim garment sews an edging along it.
 */
const NECKLINE = { at: [0, 1.37, -0.01], front: -0.3, side: 0.86, back: 0.02, square: 4 }
/** Cloth from a hem up to the neckline, for painting tops onto bare skin. */
const top = (hem, sleeve) =>
  `(K != 4) * smooth(${hem - 0.005}, ${hem + 0.005}, y) * neckline() * (arm < ${sleeve})`
const sleeves = (_, n) => (n.includes('UpperArm') ? 0.004 : 0)

/** Paints out the gold hairband of the avatar behind most women. bun scales its knot of hair, and 0 removes it for plaits. */
const knot = (bun, color = BLACK) => ({
  bun,
  paintHead: [
    { box: [0, 0, 0.14, 0.12], color, contrast: 0 },
    { box: [0.4, 0, 0.6, 0.1], color, contrast: 0 },
    { box: [0.86, 0, 1, 0.1], color, contrast: 0 }
  ]
})

/** Bare-armed body with a painted blouse and midriff, for sarees and ghagras. */
const blouse = (skin, color, { hem = 1.1, sleeve = 0.6, ...o } = {}) => ({
  body: 'Female_Party_01',
  skin,
  allBare: ['sleeves', 'legs'],
  bare: ['torso'],
  hide: legs(0.9),
  neckline: NECKLINE,
  paint: [
    { on: 'all', color: skin, contrast: 0.12, where: '(K == 1)' },
    { on: 'shoes', color: '#6b3b22', contrast: 0.6 },
    { on: 'all', color, slot: 'b', contrast: 0.15, where: top(hem, sleeve), ...o }
  ],
  shapeBody: sleeves
})

/** A long scarf pleated over the left shoulder. */
const DUPATTA = {
  nu: 14,
  nv: 48,
  gap: 0.012,
  weights: /Spine|Neck|Clav/,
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

/** A gamcha folded lengthwise and thrown over the left shoulder, as a man carries it all day. The front end hangs lower and wider than the back. */
const SHOULDER = {
  nu: 10,
  nv: 40,
  gap: 0.007,
  thick: 0.016,
  // The trunk carries it, so a raised arm slides out from under it.
  weights: /Spine|Neck|Clav/,
  path: [
    [0.1, 1.0, 0.2, 0.075, 1, 0, 0, 0.3],
    [0.105, 1.2, 0.19, 0.068, 1, 0, 0, 0.28],
    [0.115, 1.4, 0.11, 0.058, 1, 0, 0, 0.24],
    [0.125, 1.5, -0.03, 0.052, 1, 0, 0, 0.22],
    [0.12, 1.4, -0.17, 0.056, 1, 0, 0, 0.24],
    [0.112, 1.22, -0.215, 0.064, 1, 0, 0, 0.27],
    [0.108, 1.06, -0.22, 0.07, 1, 0, 0, 0.29]
  ],
  pins: [[0.45, 0.58, 3]]
}

/** The strap of a jhola: from the pouch at the left hip, over the right shoulder, and back down to it. */
const STRAP = {
  nu: 3,
  nv: 40,
  gap: 0.009,
  path: [
    [0.19, 0.97, 0.0, 0.017, 0, 0, 1, 0.034],
    [0.14, 1.1, 0.13, 0.017, 0.78, 0.62, 0, 0.034],
    [0.0, 1.28, 0.165, 0.017, 0.78, 0.62, 0, 0.034],
    [-0.09, 1.4, 0.1, 0.017, 0.9, 0.3, 0, 0.034],
    [-0.115, 1.445, -0.03, 0.017, 1, 0, 0, 0.034],
    [-0.07, 1.36, -0.14, 0.017, 0.9, 0.3, 0, 0.034],
    [0.04, 1.2, -0.17, 0.017, 0.78, 0.62, 0, 0.034],
    [0.15, 1.06, -0.13, 0.017, 0.78, 0.62, 0, 0.034],
    [0.19, 0.97, -0.03, 0.017, 0, 0, 1, 0.034]
  ],
  pins: [
    [0, 0.04],
    [0.44, 0.56, 3],
    [0.96, 1]
  ]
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

/**
 * The loose end of a saree in the nivi way: from the right hip across the body, pleated on the left shoulder, and down the back.
 * Its width runs square to its length, so it covers the waist in front and leaves it bare only at the right side.
 */
const PALLU = {
  nu: 16,
  nv: 54,
  gap: 0.008,
  thick: 0.009,
  hem: 0.25,
  weights: /Spine|Neck|Clav|Pelvis/,
  path: [
    [-0.17, 1.03, 0.02, 0.11, 0, -1, 0, 0.4],
    [-0.11, 1.08, 0.13, 0.13, 0.35, -0.94, 0, 0.46],
    [0, 1.2, 0.165, 0.14, 0.65, -0.76, 0, 0.5],
    [0.09, 1.33, 0.11, 0.1, 0.85, -0.5, 0, 0.44],
    [0.135, 1.42, -0.03, 0.055, 1, 0, 0, 0.38],
    [0.125, 1.3, -0.17, 0.075, 1, 0, 0, 0.42],
    [0.11, 1.0, -0.22, 0.11, 1, 0, 0, 0.5],
    [0.105, 0.72, -0.24, 0.14, 1, 0, 0, 0.5]
  ],
  pins: [
    [0, 0.02],
    [0.52, 0.6, 3]
  ]
}

/**
 * The loose end of a saree in the Rajasthani and Gujarati way: up the back, over the right shoulder, and spread
 * across the front with its corners tucked in at the hips, so the worked end shows.
 */
const PALLU_FRONT = {
  nu: 16,
  nv: 50,
  gap: 0.008,
  thick: 0.008,
  hem: 0.3,
  path: [
    [-0.12, 0.97, -0.19, 0.08, -1, 0, 0, 0.46],
    [-0.125, 1.25, -0.17, 0.07, -1, 0, 0, 0.42],
    [-0.13, 1.43, -0.03, 0.05, -1, 0, 0, 0.4],
    [-0.1, 1.33, 0.12, 0.07, -1, 0, 0, 0.42],
    [-0.05, 1.2, 0.16, 0.11, -1, 0, 0, 0.46],
    [-0.015, 1.08, 0.17, 0.14, -1, 0, 0, 0.48],
    [-0.005, 1.0, 0.19, 0.148, -1, 0, 0, 0.5],
    [0, 0.955, 0.2, 0.145, -1, 0, 0, 0.5]
  ],
  pins: [
    [0, 0.02],
    [0.26, 0.32, 3],
    [0.32, 1, 15],
    [0.93, 1, 1]
  ],
  slack: 0.97,
  over: [[0.8, 1.1, 0.012]]
}

const man = o => ({
  sex: 'm',
  hair: BLACK,
  eyes: EYES,
  size: 0.955,
  skin: SKIN.wheat,
  areas: [],
  strands: {},
  ...o
})
const woman = o => ({
  sex: 'f',
  hair: BLACK,
  eyes: EYES,
  size: 0.935,
  skin: SKIN.wheat,
  kajal: 0.35,
  areas: [],
  strands: { lashes: { long: 0.009 } },
  ...o
})
const CITY = ['old', 'modern']

const mirror = half => [
  ...half,
  ...half
    .slice(0, -1)
    .reverse()
    .map(([x, y, z, w, dx, dy, dz, c]) => [-x, y, z, w, -dx, dy, dz, c])
]
/**
 * A wool shawl wrapped the way it is worn on a cold morning: one end hangs in front of the left arm, the cloth goes
 * round the back and over the right shoulder, crosses the chest, and its other end is thrown back over the left shoulder.
 */
const SHAWL = {
  nu: 12,
  nv: 62,
  gap: 0.008,
  thick: 0.011,
  hem: 0.2,
  path: [
    [0.15, 0.9, 0.17, 0.105, 1, 0, 0, 0.5],
    [0.155, 1.15, 0.17, 0.11, 1, 0, 0, 0.5],
    [0.165, 1.36, 0.12, 0.115, 0.95, -0.3, 0, 0.5],
    [0.17, 1.46, -0.02, 0.12, 0.85, -0.52, 0, 0.5],
    [0.1, 1.38, -0.15, 0.14, 0.5, -0.86, 0, 0.5],
    [0, 1.35, -0.18, 0.15, 0, -1, 0, 0.5],
    [-0.1, 1.38, -0.15, 0.14, -0.5, -0.86, 0, 0.5],
    [-0.17, 1.46, -0.02, 0.12, -0.85, -0.52, 0, 0.5],
    [-0.14, 1.38, 0.12, 0.11, -0.7, -0.7, 0, 0.5],
    [-0.02, 1.37, 0.18, 0.1, -0.1, -1, 0, 0.5],
    [0.09, 1.42, 0.14, 0.085, 0.55, -0.83, 0, 0.5],
    [0.14, 1.5, 0.02, 0.075, 0.95, -0.3, 0, 0.5],
    [0.14, 1.4, -0.16, 0.085, 1, 0, 0, 0.5],
    [0.135, 1.12, -0.22, 0.1, 1, 0, 0, 0.5]
  ],
  pins: [
    [0.24, 0.27, 3],
    [0.5, 0.53, 3],
    [0.84, 0.87, 3]
  ],
  over: [[0.6, 1.1, 0.02]]
}
/** A muffler wound once round the neck, with one end longer than the other. */
const MUFFLER = {
  nu: 7,
  nv: 40,
  gap: 0.011,
  path: GAMCHA.path.map((q, i) => [
    q[0] * 0.78,
    i === 0 ? 1.12 : i === 8 ? 1.24 : q[1],
    q[2],
    0.03,
    ...q.slice(4, 7),
    0.085
  ]),
  pins: [[0.38, 0.62, 2]]
}
/** A cloth tied round the waist, as a kamarband or the towel of a man at work. */
const waistband = (y, wide, rx = 0.18, rz = 0.14) => ({
  nu: 5,
  nv: 44,
  gap: 0.009,
  path: Array.from({ length: 13 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2
    return [Math.sin(a) * rx, y, Math.cos(a) * rz, wide / 2, 0, 1, 0, wide * 1.25]
  }),
  pins: [[0, 1, 2]],
  weights: /Spine|Pelvis/
})
/** A bib apron from the chest to the middle of the thigh. It hangs from a neck strap and ties at the waist. */
const APRON = {
  nu: 9,
  nv: 30,
  gap: 0.008,
  on: 'all',
  flat: true,
  skirted: true,
  thick: 0,
  path: [
    [0, 1.31, 0.14, 0.085, 1, 0, 0, 0.17],
    [0, 1.16, 0.17, 0.115, 1, 0, 0, 0.23],
    [0, 1.02, 0.18, 0.18, 1, 0, 0, 0.36],
    [0, 0.84, 0.17, 0.19, 1, 0, 0, 0.38],
    [0, 0.66, 0.17, 0.19, 1, 0, 0, 0.38]
  ],
  pins: [
    [0, 0.02, 8],
    [0.42, 0.48, 8]
  ],
  weights: /Spine|Pelvis/
}
/** The strap of an apron round the back of the neck, and the tie round the waist. */
const APRON_STRAP = {
  nu: 2,
  nv: 26,
  gap: 0.008,
  thick: 0,
  path: mirror([
    [0.08, 1.31, 0.15, 0.011, 1, 0, 0, 0.022],
    [0.075, 1.42, 0.09, 0.011, 1, 0, 0, 0.022],
    [0.07, 1.485, -0.02, 0.011, 1, 0, 0, 0.022],
    [0, 1.47, -0.1, 0.011, 0, 1, 0, 0.022]
  ]),
  pins: [
    [0, 0.03],
    [0.97, 1]
  ],
  weights: /Spine|Neck|Clav/
}
const APRON_TIE = { ...waistband(1.03, 0.022, 0.21, 0.17), nu: 2, nv: 30, thick: 0 }
/** Centimetres of a turban tile. The widths repeat each print a whole number of times, so no seam shows. */
const TURBAN = [40.95, 34]
const JEANS = { on: 'bottom', color: '#33475f', denim: 1, slot: 'b', contrast: 0.9 }

/** A seam or crease at a place on the body in the bind pose. A shade below 1 darkens the cloth and keeps its colour choice. */
const stitch = (where, shade = 0.8) => ({ on: 'all', shade, where })
/** A buttoned front from y = low up to y = top, with a doubled strip of cloth and a stitch line along each edge. */
const placket = (low, top, { wide = 0.015, button = '#d9d2c2', step = 0.065 } = {}) => {
  const span = `(z > 0) * (y > ${low}) * (y < ${top})`
  const row = `(y - ${low + 0.018}) % ${step} - ${step / 2}`
  return [
    stitch(`${span} * (ax < ${wide})`, 1.05),
    stitch(`${span} * (np.abs(ax - ${wide}) < 0.003)`, 0.74),
    stitch(`(z > 0) * (ax < ${wide}) * (np.abs(y - ${low}) < 0.003)`, 0.74),
    stitch(`${span} * (y > ${low + 0.018}) * (np.hypot(x - 0.002, ${row} + 0.004) < 0.0105)`, 0.66),
    {
      on: 'all',
      color: button,
      hard: true,
      where: `${span} * (y > ${low + 0.018}) * (np.hypot(x, ${row}) < 0.0072)`
    }
  ]
}
/** A patch pocket whose lower corner nearest the middle is at x and y. */
const pocket = (x, y, w = 0.095, h = 0.1) => {
  const box = `np.maximum(np.abs(x - ${x + w / 2}) - ${w / 2}, np.abs(y - ${y + h / 2}) - ${h / 2})`
  return [
    stitch(`(z > 0) * (np.abs(${box}) < 0.003)`, 0.76),
    stitch(`(z > 0) * (${box} < 0) * (np.abs(y - ${y + h - 0.02}) < 0.002)`, 0.86)
  ]
}
/** The turned-up hem of a kurta at height y, and its cuffs. */
const hems = y => [
  // The side slits stand open: a dark wedge that widens towards the hem.
  stitch(
    `(arm < 0.05) * (ax > 0.09) * (y > ${y}) * (y < ${y + 0.2}) * (np.abs(z + 0.01) < (${y + 0.2} - y) * 0.11)`,
    0.42
  ),
  stitch(`(np.abs(y - ${y + 0.022}) < 0.003)`, 0.8),
  stitch(`(y < ${y + 0.022}) * (y > ${y - 0.02})`, 0.95),
  stitch('(np.abs(arm - 1.82) < 0.014)', 0.78)
]
/** Distance in the front view from the line between two points, as an expression for the painter. */
const line = (x0, y0, x1, y1) => {
  const [dx, dy] = [x1 - x0, y1 - y0]
  const t = `np.clip(((x - ${x0}) * ${dx} + (y - ${y0}) * ${dy}) / ${dx * dx + dy * dy}, 0, 1)`
  return `np.hypot(x - ${x0} - ${t} * ${dx}, y - ${y0} - ${t} * ${dy})`
}
const CORD = `(z > 0) * (np.minimum(${line(0.205, 1.5, 0.175, 1.4)}, ${line(0.175, 1.4, 0.108, 1.352)}) < 0.0058)`
const BADGE = (near, far, wide) =>
  `(x > 0) * (arm > ${near}) * (arm < ${far}) * (y > 1.44 - (ax - 0.21) * 0.961) * (np.abs(z + 0.01) < ${wide})`
/**
 * What a khaki uniform carries: a name plate over the right pocket, a whistle cord from the left shoulder to the
 * pocket, and a badge on the left arm. The crest belongs to no real force.
 */
const POLICE_TRIM = [
  {
    on: 'all',
    color: '#15161a',
    hard: true,
    where: '(z > 0) * (x < -0.07) * (x > -0.15) * (np.abs(y - 1.39) < 0.009)'
  },
  {
    on: 'all',
    color: '#d9d6cc',
    hard: true,
    where: '(z > 0) * (x < -0.085) * (x > -0.135) * (np.abs(y - 1.39) < 0.0028)'
  },
  stitch(CORD.replace('0.0058', '0.011'), 0.8),
  { on: 'all', color: '#1d2547', where: CORD },
  { on: 'all', color: '#8a2430', where: `${CORD} * ((x * 1.4 + y) % 0.03 < 0.008)` },
  { on: 'all', color: '#1d2547', where: '(x > 0) * (np.abs(arm - 0.075) < 0.014)' },
  { on: 'all', color: '#c9a03c', hard: true, where: BADGE(0.2, 0.42, 0.043) },
  { on: 'all', color: '#1f2a55', hard: true, where: BADGE(0.215, 0.405, 0.036) },
  { on: 'all', color: '#b3242c', hard: true, where: BADGE(0.28, 0.34, 0.014) }
]
const KURTA_SEAMS = [...placket(1.27, 1.525), ...pocket(0.062, 1.265), ...hems(0.575)]

/** Hand-spun kurta and pyjama that other outfits start from. */
const kurta = (top, bottom = '#e6dfd1', extra = []) => ({
  body: 'Male_Adult_15',
  bare: ['shoes'],
  paint: [
    {
      on: 'top',
      slot: 'a',
      ...(top.print ? top : { print: 'khadi', colors: [top.color], ...top, color: undefined })
    },
    typeof bottom === 'string' ? { on: 'bottom', color: bottom, slot: 'b' } : bottom,
    mojari,
    ...(top.plain ? [] : KURTA_SEAMS),
    ...extra
  ]
})
/** Sleeveless jacket painted over a kurta, with buttons and a slightly raised edge. */
const waistcoat = (color, button = '#2a2320') => [
  {
    on: 'all',
    print: 'khadi',
    colors: [color],
    slot: 'c',
    contrast: 0.7,
    where: '(K == 1) * smooth(0.925, 0.93, y)'
  },
  // A welt pocket on the chest, two at the waist, and a stitched hem.
  stitch('(K == 1) * (z > 0) * (x > 0.06) * (x < 0.14) * (np.abs(y - 1.335) < 0.004)', 0.68),
  stitch('(K == 1) * (z > 0) * (ax > 0.05) * (ax < 0.15) * (np.abs(y - 1.07) < 0.004)', 0.68),
  stitch('(K == 1) * (np.abs(y - 0.95) < 0.003)', 0.84),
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
/** Girth in metres added at the belly and the chest, mostly at the front. Negative values make a thin person. */
const girth =
  (belly, chest = belly * 0.35) =>
  ([, y], n, [, , front]) =>
    /Spine|Pelvis/.test(n)
      ? (belly * Math.exp(-(((y - 1.07) / 0.14) ** 2)) +
          chest * Math.exp(-(((y - 1.32) / 0.13) ** 2))) *
        (0.6 + 0.4 * Math.max(-0.5, front))
      : 0
/** A sleeveless pullover over a shirt, with a V neck and ribbing at the waist. */
const SWEATER =
  '(K == 1) * (arm < 0.03) * (y > 0.97) * (y < 1.53) * (1 - (z > 0) * (ax < (y - 1.33) * 0.5))'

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
const SAREE_SKIRT = { waist: 0.095, hem: 0.025, flare: 1.52, pleats: 1.4, folds: 7 }

/** The trouser legs of the kurta body, which its islands do not tell apart from the shirt. */
const pyjama = color => ({
  on: 'all',
  color,
  slot: 'b',
  where: '(K == 1) * (v < 0.42) * (((u < 0.315) + (u > 0.685)) > 0)'
})
/** What makes the heroes who they are. Every outfit in their wardrobe shares it. */
const VEER = {
  sculpt: { noseHook: 1.5, jaw: 2, cheekbone: 1.5, chin: 2, eyes: -0.1 },
  strands: { scalp: { comb: 'crop', long: 0.044, puff: 0.016, per: 2.4, messy: 0.45 } },
  cards: false,
  hero: true,
  atlas: 2048,
  normal: 1024,
  size: 0.985,
  head: 'Male_Adult_07',
  face: 'Male_Adult_17',
  stubble: 0.2
}
/** Haircuts, beards, and moustaches the barber offers Veer. Each one is grown on the same head and stored on its own. */
export const CUTS = {
  scalp: {
    crop: VEER.strands.scalp,
    side: { comb: 'side', long: 0.055, puff: 0.01 },
    back: { comb: 'back', long: 0.055, puff: 0.007 },
    wild: { comb: 'side', long: 0.075, puff: 0.014, messy: 0.35 }
  },
  face: {
    stubble: {},
    chevron: { moustache: { style: 'chevron', size: 1 } },
    handlebar: { moustache: { style: 'handlebar', size: 1.1 } },
    rajput: { moustache: { style: 'rajput', size: 1.15, dense: 1.3 } },
    beard: { beard: { long: 0.014, side: 0.009 }, moustache: { style: 'chevron', size: 0.9 } },
    dadhi: {
      beard: { long: 0.04, side: 0.02, part: 0.4 },
      moustache: { style: 'rajput', size: 1.1, dense: 1.2 }
    }
  }
}
const MEERA = {
  sculpt: { eyes: 0.03, noseLong: -1, lips: 0.8, cheekbone: 1.5, wide: -0.02 },
  strands: {
    lashes: { long: 0.0095 },
    scalp: { comb: 'part', long: 0.07, puff: 0.009, messy: 0.7 }
  },
  cards: false,
  hero: true,
  atlas: 2048,
  normal: 1024,
  size: 0.965,
  head: 'Female_Adult_11',
  face: 'Female_Adult_14',
  paintFace: 'Female_Adult_10',
  bindi: '#8a1420'
}

/** @type {any[]} */
export const LOOKS = [
  // Heroes
  ...[
    {
      id: 'veer',
      body: 'Male_Adult_08',
      bare: ['sleeves', 'torso'],
      // A steel kada, then the red of the thread tied at a temple.
      bangles: ['#b4b6b8', '#b3202a', '#d8a53a'],
      beads: '#17120f',
      paint: [
        // A hand-blocked shirt, washed until the madder went soft.
        {
          on: 'top',
          print: 'dabu',
          colors: ['#a5512f', '#e0c9a0', '#6a2a1c'],
          scale: 0.8,
          contrast: 0.9
        },
        // The sun has taken the colour from the shoulders and the top of the back.
        stitch('(K != 2) * smooth(1.38, 1.5, y) * (arm < 0.5)', 1.16),
        stitch('(K != 2) * smooth(0.96, 0.9, y)', 0.9),
        ...placket(0.93, 1.4, { button: '#e6dcc4', step: 0.085 }),
        ...pocket(0.05, 1.27, 0.09, 0.1),
        // The vest that shows in the open collar.
        {
          on: 'all',
          color: '#d9d4c6',
          contrast: 0.5,
          where: '(K == 1) * (z > 0.04) * (ax < (y - 1.4) * 0.5) * (y < 1.53)'
        },
        { on: 'bottom', color: '#465d7c', denim: 1, contrast: 0.9 },
        // Jeans fade where they rub: the thighs, the knees, and the seat.
        stitch(
          '(K == 2) * (z > 0.02) * smooth(0.36, 0.5, y) * smooth(0.86, 0.66, y) * smooth(0.075, 0.03, np.abs(ax - 0.1))',
          1.22
        ),
        stitch('(K == 2) * (z < -0.03) * smooth(0.78, 0.86, y) * smooth(0.98, 0.9, y)', 1.14),
        { on: 'all', color: '#3a2416', where: '(K == 2) * (y > 0.992) * (y < 1.03)' },
        {
          on: 'all',
          color: '#b08a3c',
          hard: true,
          where: '(K == 2) * (z > 0) * (ax < 0.022) * (y > 0.992) * (y < 1.03)'
        },
        { on: 'shoes', color: '#6b4226', contrast: 0.8 },
        stitch('(K == 3) * (z > 0.06) * (np.abs(ax - 0.1) < 0.012)', 1.25)
      ],
      tiles: {
        gamcha: {
          print: 'check',
          colors: ['#b3262a', '#e8e0cf'],
          cm: [150, 45],
          kind: 'cloth',
          border: { gold: '#e8e0cf', wide: 1.5, ends: 0 }
        }
      },
      wear: [
        ['sash', { tile: 'gamcha', ...SHOULDER }],
        ['bangles', { count: 2, arms: ['R'], at: 0.84 }],
        ['mala', { drop: 0.085, bead: 0.0024, n: 80, wide: 0.7, front: true }]
      ]
    },
    // The wardrobe a player can buy. The names and prices are in src/game/economy/wardrobe.ts.
    {
      id: 'veer_shirt',
      body: 'Male_Adult_08',
      bare: ['sleeves', 'torso'],
      paint: [
        {
          on: 'top',
          print: 'plaid',
          colors: ['#8fa9c4', '#33517a', '#c9d3da'],
          slot: 'a',
          contrast: 0.9
        },
        { ...JEANS },
        { on: 'shoes', color: '#3a2417' }
      ],
      variants: [
        {},
        { a: '#c98a7a', b: '#2f3138' },
        { a: '#9bb39a', b: '#4a4a46' },
        { a: '#d8b45a', b: '#2b3a52' },
        { a: '#a99ac8', b: '#26282e' }
      ]
    },
    {
      id: 'veer_tee',
      body: 'Male_Adult_09',
      bare: ['sleeves'],
      erase: [
        [0.4, 0.5, 0.62, 0.7],
        [0.03, 0.7, 0.16, 0.83]
      ],
      paint: [
        { on: 'top', color: '#7a2a30', slot: 'a', contrast: 0.5 },
        JEANS,
        { on: 'shoes', color: '#d7d4cd' }
      ],
      variants: [
        {},
        { a: '#26282c', b: '#4a5568' },
        { a: '#d2cdbf', b: '#3a3a3d' },
        { a: '#2f4a6b', b: '#2c3440' },
        { a: '#d08a2c', b: '#39424d' }
      ]
    },
    {
      id: 'veer_kurta',
      ...kurta({ color: '#c7d3cf' }, '#e6dfd1', [pyjama('#e6dfd1')]),
      variants: [
        {},
        { a: '#d9b27a' },
        { a: '#7fa3cc', b: '#dfe3e6' },
        { a: '#c4553a', b: '#e9e0cf' },
        { a: '#e4e0d4' },
        { a: '#5f8a66' }
      ]
    },
    {
      id: 'veer_nehru',
      ...kurta({ color: '#e8e3d6' }, '#e8e3d6', [pyjama('#e8e3d6'), ...waistcoat('#4a3b2e')]),
      shapeBody: raised,
      variants: [
        {},
        { c: '#2f3f50' },
        { c: '#7a2f2c', a: '#f0e2c4' },
        { c: '#5a6048' },
        { c: '#b0772a', a: '#efe6d2' }
      ]
    },
    {
      id: 'veer_achkan',
      // A pale base keeps gold thread gold when the cloth is recoloured darker.
      ...kurta(
        {
          print: 'jaal',
          colors: ['#cbc6bd', '#bbb5aa', '#d9d4cb'],
          scale: 0.7,
          plain: true,
          contrast: 0.6
        },
        '#e2dccd',
        [
          pyjama('#e2dccd'),
          {
            on: 'all',
            color: '#0d111d',
            alpha: 0.7,
            where: '(K == 1) * (z > 0) * (np.abs(x) < 0.0016) * (y < 1.5)'
          },
          {
            on: 'all',
            color: '#d9ab4c',
            where:
              '(K == 1) * (z > 0) * (np.hypot(x + 0.012, (y - 0.8) % 0.082 - 0.041) < 0.0075) * (y > 0.88) * (y < 1.46)'
          },
          {
            on: 'all',
            color: '#a3202c',
            where:
              '(K == 1) * (z > 0.02) * (x > 0.088) * (x < 0.135) * (np.abs(y - 1.3 - 0.12 * (x - 0.11)) < 0.012)'
          }
        ]
      ),
      variants: [{}, { a: '#232c48' }, { a: '#5a1f2c' }, { a: '#1f4a3a' }, { a: '#2a2a2c' }]
    },
    {
      id: 'veer_dhoti',
      ...kurta({ color: '#dcd6c8' }, '#e3ddcf', [pyjama('#e3ddcf')]),
      hide: (_, y) => y > 0.1 && y < 0.6,
      tiles: {
        dhoti: { print: 'khadi', colors: ['#e6dfd0'], cm: [70, 60] },
        gamcha: {
          print: 'check',
          colors: ['#c43b2c', '#efe4d0'],
          cm: [150, 45],
          kind: 'cloth',
          slot: 'c'
        }
      },
      variants: [
        {},
        { a: '#e0b060', c: '#2f6f8a' },
        { a: '#a9bfd6', c: '#d08a2c' },
        { a: '#d8a08a', c: '#3f7a4f' }
      ],
      wear: [['dhoti'], ['sash', { tile: 'gamcha', ...GAMCHA }]]
    }
  ].map(o => man({ ...VEER, ...o })),
  ...[
    {
      id: 'meera',
      ...knot(0),
      body: 'Female_Adult_03',
      neckline: { ...NECKLINE, front: -0.12 },
      allBare: ['sleeves'],
      bare: ['torso'],
      // Silver from the lanes behind Jagdish Temple.
      metal: '#c9ccd2',
      bangles: ['#c9ccd2', '#c9ccd2', '#c9ccd2'],
      beads: '#c9ccd2',
      paint: [
        { on: 'top', print: 'block', colors: ['#2f5d73', '#e2c78f', '#c8693a'] },
        { on: 'bottom', color: '#3b5270', denim: 1, contrast: 0.7 },
        { on: 'shoes', color: '#7a4a28' },
        {
          on: 'all',
          print: 'block',
          colors: ['#2f5d73', '#e2c78f', '#c8693a'],
          contrast: 0.5,
          where: `${top(1.2, 0.95)} * (K != 2)`
        },
        // An embroidered yoke with mirrors, and a worked band at the hem and the cuffs.
        {
          on: 'all',
          print: 'mirror',
          colors: ['#8a2f3a', '#e2c78f', '#d9a02f'],
          scale: 0.55,
          detail: true,
          contrast: 0.5,
          where: `${top(1.2, 0.95)} * (K != 2) * (z > 0) * (ax < 0.07) * (y > 1.2) * (y < 1.345)`
        },
        stitch(
          `${top(1.2, 0.95)} * (K != 2) * (z > 0) * (np.abs(np.maximum(ax - 0.07, 1.2 - y)) < 0.004) * (y < 1.345)`,
          1.5
        ),
        {
          on: 'all',
          print: 'zari',
          colors: ['#8a2f3a', '#d9a02f', '#e2c78f'],
          contrast: 0.5,
          where: '(K == 1) * (y < 0.9) * (y > 0.835)'
        },
        {
          on: 'all',
          print: 'zari',
          colors: ['#8a2f3a', '#d9a02f', '#e2c78f'],
          contrast: 0.5,
          where: '(np.abs(arm - 0.9) < 0.05)'
        },
        {
          on: 'all',
          color: '#e3b23a',
          where: '(K == 1) * (z > 0) * (np.hypot(x + 0.1, y - 0.93) < 0.012)'
        }
      ],
      tiles: {
        dupatta: {
          print: 'bandhani',
          colors: ['#c98f2e', '#f3e3b0', '#a8501f'],
          cm: [190, 40],
          kind: 'cloth',
          border: { gold: '#cfd2d6', wide: 2.2 }
        },
        jhola: {
          print: 'ajrakh',
          colors: ['#27375a', '#a8382c', '#e6dcc4'],
          cm: [60, 40],
          scale: 0.7
        }
      },
      shapeBody: sleeves,
      wear: [
        ['trim'],
        ['braid', { long: 0.54, size: 1.28, tie: 0.84 }],
        ['earrings', { drop: 0.026 }],
        ['nosepin'],
        ['bangles', { count: 3, arms: ['L'] }],
        ['bangles', { count: 1, arms: ['R'] }],
        ['mala', { drop: 0.1, bead: 0.0032, n: 64, wide: 0.78 }],
        ['sash', { tile: 'dupatta', ...DUPATTA, gap: 0.022 }],
        ['jhola'],
        ['sash', { tile: 'jhola', ...STRAP }]
      ]
    },
    {
      id: 'meera_kurti',
      ...knot(0),
      body: 'Female_Adult_03',
      neckline: { ...NECKLINE, front: -0.12 },
      allBare: ['sleeves'],
      bare: ['torso'],
      paint: [
        { on: 'top', print: 'buti', colors: ['#c9502f', '#f4e2b8', '#7a1f2c'], slot: 'a' },
        { on: 'bottom', color: '#e6dcc6', slot: 'b', contrast: 0.28 },
        { on: 'shoes', color: '#7a4a28' },
        {
          on: 'all',
          print: 'buti',
          colors: ['#c9502f', '#f4e2b8', '#7a1f2c'],
          slot: 'a',
          contrast: 0.5,
          where: `${top(1.2, 0.5)} * (K != 2)`
        }
      ],
      shapeBody: sleeves,
      wear: [['trim'], ['braid', { long: 0.54, size: 1.28, tie: 0.84 }], ['nosepin']],
      variants: [
        {},
        { a: '#2f8a8a', b: '#d9d3dc' },
        { a: '#d9a02f', b: '#a8606a' },
        { a: '#a03a7a', b: '#8f9ab0' },
        { a: '#33363e', b: '#c4552f' }
      ]
    },
    {
      id: 'meera_salwar',
      ...knot(0),
      body: 'Medical_Female_01',
      bare: ['torso', 'sleeves'],
      paint: [
        { on: 'top', print: 'jaal', colors: ['#1f7a6d', '#f2e3b8', '#e0a030'], slot: 'a' },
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
      wear: [['braid', { long: 0.42 }], ['nosepin'], ['sash', { tile: 'dupatta', ...DUPATTA }]]
    },
    {
      ...blouse(SKIN.fair, '#7d1a35', { hem: 1.1, sleeve: 0.6 }),
      id: 'meera_saree',
      ...knot(0.72),
      sindoor: false,
      tiles: saree(['#b3202f', '#e6b34d'], { print: 'zari' }),
      variants: [
        {},
        { a: '#1f6f7d', b: '#c2571f' },
        { a: '#c96a1f', b: '#7a1f2c' },
        { a: '#6d3a8c', b: '#c79a2f' },
        { a: '#3f7a45', b: '#a02a3a' },
        { a: '#d98aa0', b: '#8a2f4a' }
      ],
      wear: [
        ['trim'],
        ['garland'],
        ['nosepin'],
        ['skirt', SAREE_SKIRT],
        ['sash', { tile: 'pallu', ...PALLU }],
        ['bangles', { count: 4 }]
      ]
    },
    {
      ...blouse(SKIN.fair, '#c2361f', { hem: 1.05 }),
      id: 'meera_lehenga',
      ...knot(0.85),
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
        { a: '#1f5fa0', c: '#d0a020', b: '#1f3a6a' },
        { a: '#c2407a', c: '#1f8a7a', b: '#7a1a4a' }
      ],
      wear: [
        ['trim'],
        ['nosepin', { ring: true }],
        ['skirt', { waist: 0.095, flare: 4.2, hem: 0.04, folds: 16 }],
        ['odhni'],
        ['bangles', { count: 5 }]
      ]
    }
  ].map(o => woman({ ...MEERA, ...o })),
  // Headwear and jewellery that sit over any outfit. The mesh script keeps only the pieces, not the wearer.
  man({
    ...VEER,
    id: 'veer_gear',
    gear: true,
    normal: undefined,
    body: 'Male_Adult_08',
    strands: undefined,
    beads: '#5a2c1a',
    frame: '#17140f',
    tiles: {
      leheriya: {
        print: 'leheriya',
        colors: ['#d3392b', '#f0b429', '#d3392b', '#1f7a55'],
        cm: [36.27, 34],
        kind: 'turban',
        slot: 'c'
      },
      bandhani: {
        print: 'bandhani',
        colors: ['#c2202c', '#f6e7bd', '#f0b429'],
        cm: TURBAN,
        kind: 'turban',
        slot: 'c'
      },
      safa: { color: '#d8641a', cm: TURBAN, kind: 'turban', slot: 'c' },
      gota: {
        print: 'bandhani',
        colors: ['#a3151c', '#f0dcae', '#e8a93a'],
        cm: TURBAN,
        gold: '#d8a645',
        kind: 'turban',
        slot: 'c'
      }
    },
    wear: [
      [
        'turban',
        { as: 'mewari', tile: 'bandhani', wraps: 9, bulk: 0.034, roll: 0.018, solid: false }
      ],
      [
        'turban',
        { as: 'leheriya', tile: 'leheriya', wraps: 9, bulk: 0.03, tail: 0.42, solid: false }
      ],
      [
        'turban',
        { as: 'safa', tile: 'safa', wraps: 8, bulk: 0.026, tail: 0.55, fan: 0.08, solid: false }
      ],
      [
        'turban',
        {
          as: 'amarshahi',
          tile: 'gota',
          wraps: 10,
          bulk: 0.03,
          height: 0.085,
          cross: 0.03,
          fan: 0.07,
          tail: 0.5,
          solid: false
        }
      ],
      [
        'turban',
        {
          as: 'gwala',
          tile: 'leheriya',
          wraps: 10,
          bulk: 0.044,
          roll: 0.021,
          twist: 1.7,
          solid: false
        }
      ],
      ['glasses', { as: 'shades', wide: 0.027, high: 0.0205, lens: true, solid: false }],
      ['glasses', { as: 'specs', solid: false }],
      ['earrings', { as: 'murki', drop: 0.006, solid: false }],
      ['mala', { as: 'mala', drop: 0.2, bead: 0.005, solid: false }],
      [
        'mala',
        { as: 'chain', drop: 0.1, bead: 0.0026, n: 72, wide: 0.72, gold: true, solid: false }
      ]
    ]
  }),
  woman({
    ...MEERA,
    ...knot(0),
    id: 'meera_gear',
    gear: true,
    normal: undefined,
    body: 'Female_Adult_03',
    strands: undefined,
    beads: '#e9e2d0',
    frame: '#17140f',
    wear: [
      ['earrings', { as: 'studs', drop: 0.01, solid: false }],
      ['earrings', { as: 'jhumka', drop: 0.028, solid: false }],
      ['tikka', { as: 'borla', solid: false }],
      ['glasses', { as: 'shades', wide: 0.028, high: 0.022, lens: true, solid: false }],
      ['mala', { as: 'moti', drop: 0.09, bead: 0.0032, n: 64, wide: 0.8, solid: false }],
      ['mala', { as: 'haar', drop: 0.17, bead: 0.0042, n: 70, wide: 0.9, gold: true, solid: false }]
    ]
  }),

  // Story
  man({
    id: 'retainer',
    skin: SKIN.brown,
    sculpt: {
      noseLong: 4,
      noseHook: 3,
      brow: 2,
      hollow: 3,
      cheekbone: 3,
      long: 3,
      nostrils: 0.1,
      eyes: -0.1
    },
    strands: {
      scalp: { comb: 'back', long: 0.03 },
      beard: { long: 0.042, side: 0.032, part: 0.9, puff: 0.008, wide: 0.007 },
      moustache: { style: 'rajput', size: 1.3, dense: 1.4 }
    },
    greying: { pale: '#d6d1c6', share: 0.7 },
    // Iron grey, parted at the chin and brushed up to the ears in the Rajput way.
    beardGrey: { dark: '#3f3a35', pale: '#cbc5b8', share: 0.78 },
    moustacheGrey: { pale: '#dedad0', share: 0.94 },
    ...kurta({ color: '#e2d6bd', slot: undefined }),
    head: 'Male_Adult_05',
    face: 'Male_Adult_21',
    elder: true,
    cards: false,
    normal: 512,
    hair: WHITE,
    beard: '#8f897e',
    gait: 'm_stroll',
    beads: '#e8dcc0',
    tiles: {
      turban: {
        print: 'bandhani',
        colors: ['#a3151c', '#f0dcae', '#e8a93a'],
        cm: TURBAN,
        gold: '#d8a645'
      },
      kamarband: {
        print: 'bandhani',
        colors: ['#a3151c', '#f0dcae', '#e8a93a'],
        cm: [120, 26],
        kind: 'cloth'
      }
    },
    wear: [
      ['turban', { wraps: 9, bulk: 0.026, tail: 0.5, fan: 0.09 }],
      ['mala', { drop: 0.24, bead: 0.0055 }],
      // The red kamarband of a palace retainer, in the bandhani of his safa.
      ['sash', { tile: 'kamarband', ...waistband(1.0, 0.16) }]
    ]
  }),
  man({
    id: 'villain',
    sculpt: {
      noseLong: 3.5,
      noseHook: 4,
      hollow: 4,
      cheekbone: 4,
      chin: 3,
      brow: 2,
      wide: -0.03,
      long: 4,
      eyes: -0.12,
      lips: -0.6
    },
    strands: {
      scalp: { comb: 'back', long: 0.05, puff: 0.005, messy: 0.12, temples: 0.75 },
      moustache: { style: 'chevron', size: 0.75, lift: -3 }
    },
    greying: { pale: '#a19c95', share: 0.45 },
    beardGrey: { share: 0 },
    browGrey: { share: 0 },
    ...kurta(
      {
        print: 'jaal',
        colors: ['#1a2136', '#232c48', '#141a2c'],
        scale: 0.7,
        plain: true,
        slot: undefined,
        contrast: 0.6
      },
      '#d9d2c4',
      [
        {
          on: 'all',
          color: '#0d111d',
          alpha: 0.7,
          where: '(K == 1) * (z > 0) * (np.abs(x) < 0.0016) * (y < 1.5)'
        },
        {
          on: 'all',
          color: '#d9ab4c',
          where:
            '(K == 1) * (z > 0) * (np.hypot(x + 0.012, (y - 0.8) % 0.082 - 0.041) < 0.0075) * (y > 0.88) * (y < 1.46)'
        },
        {
          on: 'all',
          color: '#a3202c',
          where:
            '(K == 1) * (z > 0.02) * (x > 0.088) * (x < 0.135) * (np.abs(y - 1.3 - 0.12 * (x - 0.11)) < 0.012)'
        }
      ]
    ),
    head: 'Male_Adult_20',
    face: 'Male_Adult_21',
    normal: 512,
    size: 0.99,
    skin: SKIN.olive,
    stubble: 0.1,
    // A cream shawl over one shoulder, dark glasses, and gold: a man who wants to be taken for a minister.
    tiles: {
      shawl: {
        print: 'khadi',
        colors: ['#e6dcc2'],
        cm: [190, 50],
        kind: 'cloth',
        border: { gold: '#c9982e', wide: 3 }
      }
    },
    wear: [
      [
        'sash',
        {
          tile: 'shawl',
          ...SHOULDER,
          nu: 11,
          path: SHOULDER.path.map(q => [
            q[0],
            q[1],
            q[2],
            q[3] * 1.12,
            ...q.slice(4, 7),
            q[7] * 1.3
          ])
        }
      ],
      ['glasses', { wide: 0.027, high: 0.0205, lens: true }],
      ['mala', { drop: 0.12, bead: 0.0036, n: 64, wide: 0.75, gold: true }]
    ]
  }),
  man({
    id: 'enforcer',
    browGrey: { share: 0 },
    sculpt: {
      jaw: 7,
      jowl: 3,
      brow: 4,
      noseHook: -1.5,
      nostrils: 0.22,
      wide: 0.05,
      chin: 2,
      lips: 1,
      eyes: -0.2,
      mouth: 0.08
    },
    strands: { moustache: { style: 'horseshoe', size: 1.1, dense: 1.2 } },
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
    // Every one of Rocky's men knots the same red and black cloth round his neck.
    tiles: {
      gamcha: { print: 'check', colors: ['#b3161c', '#151214'], cm: [150, 30], kind: 'cloth' }
    },
    wear: [
      ['mala', { drop: 0.1, bead: 0.0028, n: 72, wide: 0.72 }],
      [
        'sash',
        {
          tile: 'gamcha',
          ...MUFFLER,
          nu: 8,
          path: MUFFLER.path.map(q => [...q.slice(0, 3), 0.04, ...q.slice(4, 7), 0.11])
        }
      ]
    ]
  }),
  man({
    id: 'driver',
    sculpt: {
      full: 6,
      jowl: 3,
      nostrils: 0.18,
      noseTip: 1.5,
      wide: 0.05,
      lips: 1.2,
      long: -3,
      mouth: 0.06,
      eyes: -0.08
    },
    strands: {
      scalp: { comb: 'side', long: 0.045, puff: 0.009 },
      moustache: { style: 'chevron', size: 1.2, lift: -2.5 }
    },
    cards: false,
    body: 'Wood_Male_01',
    head: 'Male_Adult_07',
    face: 'Wood_Male_01',
    skin: SKIN.dusk,
    stubble: 0.25,
    paint: [
      { on: 'top', color: '#9d8455' },
      { on: 'bottom', color: '#4c463c' },
      { on: 'shoes', color: '#4b2f1d' }
    ],
    tiles: {
      gamcha: { print: 'check', colors: ['#c43b2c', '#efe4d0'], cm: [150, 45], kind: 'cloth' }
    },
    wear: [['sash', { tile: 'gamcha', ...GAMCHA }]]
  }),
  woman({
    ...blouse(SKIN.wheat, '#20384a', { hem: 1.05, sleeve: 0.85 }),
    id: 'curator',
    ...knot(0.72),
    sculpt: {
      noseLong: 2.5,
      noseHook: 2,
      long: 4,
      cheekbone: 3,
      hollow: 1.5,
      wide: -0.03,
      chin: 1.5,
      eyes: -0.08
    },
    strands: { scalp: { comb: 'part', long: 0.06, puff: 0.003, temples: 0.7 } },
    greying: { pale: '#aaa59d', share: 0.55 },
    head: 'Female_Adult_11',
    face: 'Female_Adult_07',
    paintFace: 'Female_Adult_06',
    skin: SKIN.wheat,
    normal: 512,
    cards: false,
    bindi: '#5d1020',
    tiles: saree(['#7d8f6a', '#e9dcb4', '#20384a']),
    wear: [
      ['trim'],
      ['glasses'],
      ['earrings', { drop: 0.004 }],
      ['skirt', SAREE_SKIRT],
      ['sash', { tile: 'pallu', ...PALLU }],
      ['bangles', { count: 2 }]
    ],
    bangles: ['#d3a03c', '#20384a', '#d3a03c']
  }),

  // Police
  man({
    id: 'constable',
    sculpt: { full: 3, jowl: 2, nostrils: 0.1, brow: 1.5, eyes: -0.08 },
    strands: { scalp: { comb: 'crop', long: 0.026 }, moustache: { style: 'handlebar' } },
    body: 'Police_Male_01',
    head: 'Male_Adult_20',
    face: 'Police_Male_01',
    skin: SKIN.wheat,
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
      { on: 'all', color: '#40261a', hard: true, where: '(K == 1) * (y > 0.985) * (y < 1.03)' },
      ...POLICE_TRIM
    ],
    tiles: { cap: { color: '#8c7143', cm: [60, 30] } },
    wear: [['cap', { kind: 'beret' }]]
  }),
  man({
    id: 'inspector',
    strands: { moustache: { style: 'handlebar', size: 0.9 } },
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
      { on: 'shoes', color: '#4a2a18' },
      ...POLICE_TRIM,
      // Three stars and a ribbon on each shoulder strap mark the inspector.
      {
        on: 'all',
        color: '#1f2a55',
        hard: true,
        where: '(y > 1.47) * (ax > 0.168) * (ax < 0.186) * (np.abs(z + 0.01) < 0.05)'
      },
      {
        on: 'all',
        color: '#b3242c',
        hard: true,
        where: '(y > 1.47) * (ax > 0.174) * (ax < 0.18) * (np.abs(z + 0.01) < 0.05)'
      },
      {
        on: 'all',
        color: '#d8d6d0',
        hard: true,
        where:
          '(y > 1.47) * (np.hypot((ax - 0.115) % 0.02 - 0.01, z + 0.01) < 0.0062) * (ax > 0.105) * (ax < 0.165)'
      }
    ],
    paintHead: [
      { box: [0.33, 0.63, 0.67, 0.78], color: '#14110f', contrast: 0, dark: true },
      { box: [0.31, 0.79, 0.79, 0.915], color: '#5a3018', contrast: 0.3, dark: true },
      { box: [0.19, 0.58, 1, 0.93], color: '#a08452', white: true, contrast: 1 }
    ]
  }),
  man({
    id: 'armed',
    sculpt: { jaw: 5, chin: 3, brow: 2, nostrils: 0.08, eyes: -0.12 },
    strands: { scalp: { comb: 'crop', long: 0.026 }, moustache: { style: 'chevron' } },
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
    wear: [['vest'], ['cap', { kind: 'helmet' }]]
  }),

  // Men of the city
  man({
    id: 'shirt_1',
    sculpt: { long: 3, noseLong: 2, wide: -0.03, eyes: -0.08 },
    strands: { scalp: { comb: 'side', long: 0.05, puff: 0.006 } },
    cards: false,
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
    sculpt: { full: 4, noseLong: 2, nostrils: 0.12, jowl: 3, eyes: -0.08 },
    strands: { scalp: { comb: 'crop', long: 0.026 }, moustache: { style: 'chevron' } },
    areas: CITY,
    body: 'Male_Adult_14',
    face: 'Police_Male_01',
    skin: SKIN.brown,
    stubble: 0.12,
    paint: [
      { on: 'top', print: 'stripe', colors: ['#cfd6dc', '#7f93a8'], slot: 'a' },
      { on: 'bottom', color: '#5a4b3a', slot: 'b' },
      { on: 'shoes', color: '#2e1c12' }
    ],
    variants: [
      {},
      { a: '#d9c79e', b: '#3a3a3f' },
      { a: '#9fb6cf', b: '#2d3340' },
      { a: '#c8a7a0', b: '#4a4036' },
      { a: '#e6e2d6', b: '#6b5b43' }
    ]
  }),
  man({
    id: 'shirt_3',
    sculpt: { jaw: 3, noseHook: 2, hollow: 2, eyes: -0.06 },
    strands: {
      scalp: { comb: 'side', long: 0.04, puff: 0.006 },
      moustache: { style: 'chevron', size: 0.85 }
    },
    areas: ['old', 'modern', 'village'],
    body: 'Wood_Male_01',
    head: 'Male_Adult_20',
    face: 'Male_Adult_15',
    skin: SKIN.brown,
    stubble: 0,
    paint: [
      { on: 'top', print: 'check', colors: ['#b9583f', '#ead9c4', 1.3], slot: 'a' },
      JEANS,
      { on: 'shoes', color: '#5b3a24' }
    ],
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
    sculpt: { noseLong: 1.5, wide: -0.03, lips: 0.8, chin: -1 },
    strands: { scalp: { comb: 'side', long: 0.055, puff: 0.01 } },
    cards: false,
    areas: ['modern', 'tourist'],
    body: 'Male_Adult_06',
    head: 'Male_Adult_10',
    face: 'Male_Adult_21',
    bare: ['sleeves'],
    gait: 'm_cool',
    skin: SKIN.wheat,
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
    sculpt: { wide: 0.03, nostrils: 0.15, lips: 1.2, cheekbone: 2, eyes: -0.1 },
    strands: { scalp: { comb: 'crop', long: 0.03, puff: 0.008 } },
    cards: false,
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
    sculpt: { full: 6, jowl: 5, nostrils: 0.12, noseLong: 1 },
    strands: { scalp: { comb: 'crop', long: 0.026 }, moustache: { style: 'chevron', size: 0.95 } },
    areas: ['old', 'tourist'],
    body: 'Business_Male_04',
    head: 'Male_Adult_14',
    skin: SKIN.olive,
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
        fades: true,
        where: '(K == 1) * np.maximum(smooth(0.32, 0.27, src), z < 0) * (y > 0.8) * (y < 1.535)'
      }
    ],
    variants: [{}, { c: '#2f3f4f' }, { c: '#5b5a3a' }, { c: '#6e5a48' }]
  }),
  man({
    id: 'kurta_1',
    sculpt: { long: 4, hollow: 3, noseHook: 3, noseLong: 2, eyes: -0.12 },
    strands: { scalp: { comb: 'back', long: 0.045, puff: 0.008 } },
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
    strands: { scalp: { comb: 'crop', long: 0.03 }, beard: { long: 0.03, side: 0.014 } },
    areas: ['old'],
    ...kurta({ color: '#e4e2dc' }),
    skin: SKIN.wheat,
    paintHead: [{ box: [0, 0, 1, 0.2], color: '#e4dfd2', white: true, contrast: 1 }],
    variants: [{}, { a: '#bcd0de', b: '#dfe5e8' }, { a: '#d9d0b4' }, { a: '#a8b49c', b: '#d6d8cc' }]
  }),
  man({
    id: 'nehru',
    skin: SKIN.olive,
    sculpt: { full: 3, jowl: 3, noseLong: 1, eyes: -0.1 },
    strands: { scalp: { comb: 'back', long: 0.028 }, moustache: { style: 'chevron', size: 1.05 } },
    greying: { share: 0.6 },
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
    wear: [['cap', { kind: 'topi' }]]
  }),
  man({
    id: 'turban_1',
    sculpt: { noseLong: 3, noseHook: 2, cheekbone: 4, hollow: 3, brow: 2, eyes: -0.12 },
    strands: { scalp: { comb: 'crop', long: 0.026 }, moustache: { style: 'handlebar', size: 1.1 } },
    areas: ['old', 'village', 'tourist'],
    ...kurta({ color: '#dcd6c8' }, '#e3ddcf'),
    head: 'Male_Adult_07',
    face: 'Police_Male_01',
    cards: false,
    skin: SKIN.dusk,
    stubble: 0.35,
    hide: (_, y) => y > 0.1 && y < 0.6,
    tiles: {
      turban: {
        print: 'leheriya',
        colors: ['#d3392b', '#f0b429', '#d3392b', '#1f7a55'],
        cm: [36.27, 34],
        slot: 'c'
      },
      dhoti: { print: 'khadi', colors: ['#e6dfd0'], cm: [70, 60] }
    },
    variants: [{}, { c: '#d32f7a' }, { c: '#e0701c' }, { c: '#7a3fa0' }],
    wear: [
      ['dhoti'],
      ['earrings', { drop: 0.006 }],
      ['turban', { wraps: 10, bulk: 0.044, roll: 0.02, tail: 0.34 }]
    ]
  }),
  man({
    id: 'turban_2',
    sculpt: { noseLong: 2, nostrils: 0.15, cheekbone: 4, hollow: 5, brow: 3, eyes: -0.15 },
    strands: {
      scalp: { comb: 'back', long: 0.03 },
      beard: { long: 0.055, side: 0.022 },
      moustache: { style: 'rajput', size: 1 }
    },
    greying: { share: 0.85 },
    beardGrey: { dark: '#7d776e', share: 0.8 },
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
        cm: TURBAN,
        slot: 'c'
      },
      dhoti: { print: 'khadi', colors: ['#ddd4c0'], cm: [70, 60] },
      gamcha: { print: 'check', colors: ['#e8dfcc', '#b03a2e'], cm: [150, 45], kind: 'cloth' }
    },
    variants: [{}, { c: '#d9a01c' }, { c: '#c9441f' }, { c: '#a81f5e' }],
    wear: [
      ['dhoti'],
      ['sash', { tile: 'gamcha', ...GAMCHA }],
      ['turban', { wraps: 11, bulk: 0.05, roll: 0.02, twist: 1.6 }]
    ]
  }),
  man({
    id: 'boatman',
    sculpt: { nostrils: 0.18, lips: 1.4, jaw: 4, brow: 2, wide: 0.02, eyes: -0.1 },
    strands: { scalp: { comb: 'crop', long: 0.03 }, moustache: { style: 'handlebar', size: 0.9 } },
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
    wear: [['sash', { tile: 'gamcha', ...GAMCHA }]]
  }),
  man({
    id: 'sadhu',
    sculpt: { noseLong: 3, hollow: 5, cheekbone: 3, brow: 3, long: 3, eyes: -0.08 },
    strands: {
      scalp: { comb: 'back', long: 0.04 },
      beard: { long: 0.24, side: 0.07, per: 4, wide: 0.011, puff: 0.007 },
      moustache: { style: 'droop', size: 1.25, dense: 1.2 }
    },
    greying: { share: 0.8 },
    // Long, uncut, and yellowed by woodsmoke.
    beardGrey: { dark: '#7d7158', pale: '#d2c7ac', share: 0.6 },
    face: 'Male_Adult_15',
    areas: ['old', 'tourist'],
    body: 'Male_Adult_21',
    head: 'Male_Adult_05',
    drop: ['keffiyeh'],
    cards: false,
    elder: true,
    skin: SKIN.brown,
    hair: WHITE,
    beard: '#b3a88e',
    tilak: '#d8431c',
    gait: 'm_stroll',
    size: 0.94,
    paint: [
      { on: 'top', color: '#d06a1c' },
      { on: 'bottom', color: '#d06a1c' },
      { on: 'shoes', color: '#4a2c1a' }
    ],
    tiles: {
      turban: { color: '#d8641a', cm: TURBAN },
      shawl: {
        color: '#b9481a',
        cm: [190, 50],
        kind: 'cloth',
        border: { gold: '#d99a3c', wide: 2 }
      }
    },
    wear: [
      ['mala', { drop: 0.28, bead: 0.008, n: 56, front: true }],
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
      ]
    ]
  }),

  man({
    id: 'farmer',
    sculpt: { hollow: 5, cheekbone: 4, noseLong: 2, noseHook: 2, brow: 2, eyes: -0.14 },
    strands: { scalp: { comb: 'crop', long: 0.026 }, moustache: { style: 'handlebar', size: 1.2 } },
    greying: { share: 0.75 },
    areas: ['village', 'old'],
    ...kurta({ color: '#d8d2c2' }, '#ded6c4'),
    head: 'Male_Adult_20',
    face: 'Male_Adult_05',
    elder: true,
    cards: false,
    skin: SKIN.deep,
    hair: GREY,
    beard: '#b9b3a8',
    stubble: 0.3,
    gait: 'm_stroll',
    size: 0.94,
    hide: (_, y) => y > 0.1 && y < 0.6,
    shapeBody: girth(-0.014),
    tiles: {
      turban: { print: 'khadi', colors: ['#e2dac8'], cm: TURBAN, slot: 'c' },
      dhoti: { print: 'khadi', colors: ['#ddd4c0'], cm: [70, 60] }
    },
    variants: [{}, { c: '#c9441f' }, { c: '#d9a01c' }, { c: '#b3202f' }],
    wear: [
      ['dhoti'],
      ['earrings', { drop: 0.006 }],
      ['turban', { wraps: 10, bulk: 0.05, roll: 0.021, twist: 1.5, tail: 0.4 }]
    ]
  }),
  man({
    id: 'seth',
    sculpt: { full: 7, jowl: 6, nostrils: 0.12, noseLong: 1, eyes: -0.06 },
    strands: { scalp: { comb: 'back', long: 0.028 }, moustache: { style: 'rajput', size: 1.05 } },
    greying: { share: 0.35 },
    areas: ['old'],
    ...kurta({ color: '#e9e2cf' }, '#e6dfd1'),
    head: 'Male_Adult_14',
    cards: false,
    skin: SKIN.olive,
    tilak: '#c8321c',
    gait: 'm_stroll',
    size: 0.94,
    hide: (_, y) => y > 0.1 && y < 0.6,
    shapeBody: girth(0.05, 0.02),
    tiles: {
      turban: {
        print: 'mothra',
        colors: ['#e0701c', '#f0c040', '#c2204a'],
        cm: TURBAN,
        slot: 'c',
        gold: '#e3b445'
      },
      dhoti: { print: 'khadi', colors: ['#e6dfd0'], cm: [70, 60] }
    },
    variants: [{}, { c: '#c2204a' }, { c: '#d9a01c' }, { c: '#2f7a55' }],
    wear: [
      ['dhoti'],
      ['earrings', { drop: 0.006 }],
      ['mala', { drop: 0.22, bead: 0.0045, n: 60, gold: true }],
      ['turban', { wraps: 7, bulk: 0.03, roll: 0.017, height: 0.085, cross: 0.028 }]
    ]
  }),
  man({
    id: 'sweater',
    // Wool is for cold mornings and late evenings.
    hours: [5, 10.5],
    sculpt: { full: 3, noseLong: 2, jowl: 2, brow: 1, eyes: -0.08 },
    strands: {
      scalp: { comb: 'side', long: 0.04, puff: 0.005 },
      moustache: { style: 'chevron', size: 0.9 }
    },
    greying: { share: 0.45 },
    areas: CITY,
    body: 'Male_Adult_14',
    head: 'Male_Adult_08',
    face: 'Male_Adult_15',
    skin: SKIN.olive,
    hair: '#3a3532',
    paint: [
      { on: 'top', print: 'stripe', colors: ['#dfe3e6', '#93a2b5', 0.9], slot: 'b' },
      { on: 'bottom', color: '#4a4238' },
      { on: 'shoes', color: '#2e1c12' },
      { on: 'all', print: 'knit', colors: ['#7a2f35'], slot: 'a', contrast: 0.45, where: SWEATER },
      stitch(`${SWEATER} * (y < 1.025)`, 0.86)
    ],
    shapeBody: ([, y], n) => (/Spine|Pelvis/.test(n) && y > 0.97 ? 0.006 : 0),
    variants: [{}, { a: '#3f5a46' }, { a: '#2f3f5a' }, { a: '#8a6a3a' }, { a: '#5a5a5e' }]
  }),
  man({
    id: 'bohra',
    sculpt: { long: 2, noseHook: 2, brow: 1, eyes: -0.08 },
    strands: {
      scalp: { comb: 'crop', long: 0.024 },
      beard: { long: 0.045, side: 0.02 },
      moustache: { style: 'chevron', size: 0.8 }
    },
    greying: { share: 0.3 },
    areas: ['old'],
    ...kurta({ color: '#e9e7e0' }, '#e6e4dc'),
    head: 'Male_Adult_08',
    face: 'Male_Adult_21',
    cards: false,
    skin: SKIN.fair,
    tiles: { cap: { print: 'zari', colors: ['#ece9df', '#c9a03c'], scale: 0.45, cm: [60, 30] } },
    wear: [['cap', { kind: 'taqiyah' }]]
  }),
  man({
    id: 'youth',
    sculpt: { noseLong: 1, wide: -0.02, lips: 0.6, chin: -1, jaw: 1 },
    strands: {
      scalp: { comb: 'side', long: 0.06, puff: 0.012 },
      beard: { long: 0.012, side: 0.008 }
    },
    areas: ['modern', 'old', 'tourist'],
    ...kurta({ print: 'dabu', colors: ['#27457a', '#e6e0d0'] }, JEANS, [
      { ...pyjama('#33475f'), denim: 1 }
    ]),
    head: 'Male_Adult_10',
    face: 'Male_Adult_17',
    cards: false,
    skin: SKIN.wheat,
    gait: 'm_cool',
    shapeBody: girth(-0.01),
    bangles: ['#b4b6b8', '#b4b6b8', '#b4b6b8'],
    wear: [['bangles', { count: 1, arms: ['R'] }]],
    variants: [{}, { a: '#7a2a22' }, { a: '#2f5a46' }, { a: '#3a3a40' }, { a: '#a0541c' }]
  }),

  // Women
  woman({
    ...blouse(SKIN.fair, '#7d1a35', { hem: 1.07 }),
    id: 'saree_1',
    ...knot(0.72),
    sculpt: { full: 2, lips: 0.8, noseLong: 1 },
    strands: { lashes: { long: 0.009 }, scalp: { comb: 'part', long: 0.055, puff: 0.003 } },
    areas: ['old', 'modern', 'tourist'],
    head: 'Female_Adult_11',
    cards: false,
    face: 'Female_Adult_06',
    paintFace: 'Female_Adult_10',
    bindi: '#a01020',
    sindoor: true,
    tiles: saree(['#b3202f', '#f3e2b0', '#e6b34d'], { print: 'bandhani' }),
    variants: [
      {},
      { a: '#1f6f7d', b: '#c2571f' },
      { a: '#c96a1f', b: '#7a1f2c' },
      { a: '#6d3a8c', b: '#c79a2f' },
      { a: '#3f7a45', b: '#a02a3a' }
    ],
    wear: [
      ['trim'],
      ['garland'],
      ['earrings', { drop: 0.02 }],
      ['nosepin'],
      ['skirt', SAREE_SKIRT],
      ['sash', { tile: 'pallu', ...PALLU }],
      ['bangles', { count: 4 }]
    ]
  }),
  woman({
    ...blouse(SKIN.brown, '#5a4a7a', { hem: 1.08 }),
    id: 'saree_2',
    ...knot(0.85, GREY),
    elder: true,
    sculpt: { hollow: 3, cheekbone: 2, noseLong: 3, noseHook: 1.5, lips: -0.6, eyes: -0.12 },
    strands: { scalp: { comb: 'part', long: 0.05, puff: 0.002 } },
    greying: { dark: '#3b3733', share: 0.6 },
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
      ['trim'],
      ['earrings', { drop: 0.012 }],
      ['nosepin', { ring: false }],
      ['skirt', { ...SAREE_SKIRT, flare: 1.9 }],
      ['odhni', { wide: 1.35, long: 1.0 }],
      ['bangles', { count: 3 }]
    ]
  }),
  woman({
    ...blouse(SKIN.brown, '#c2361f', { hem: 1.05 }),
    id: 'ghagra_1',
    ...knot(0.85),
    sculpt: { cheekbone: 3, noseLong: 1.5, long: 2, lips: 1 },
    strands: { lashes: { long: 0.0095 }, scalp: { comb: 'part', long: 0.05, puff: 0.002 } },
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
      ['trim'],
      ['earrings', { drop: 0.026 }],
      ['nosepin', { ring: true }],
      ['tikka'],
      ['skirt', { waist: 0.095, flare: 4.2, hem: 0.04, folds: 16 }],
      ['odhni'],
      ['bangles', { count: 5 }]
    ]
  }),
  woman({
    ...blouse(SKIN.brown, '#1e1a1c', { hem: 1.05, sleeve: 0.95 }),
    id: 'ghagra_2',
    ...knot(0.85),
    sculpt: { jaw: 2, nostrils: 0.12, wide: 0.03, cheekbone: 3, noseLong: 1, eyes: -0.05 },
    strands: { lashes: { long: 0.009 }, scalp: { comb: 'part', long: 0.05, puff: 0.002 } },
    areas: ['village', 'old'],
    head: 'Female_Adult_11',
    face: 'Female_Adult_06',
    cards: false,
    skin: SKIN.brown,
    kajal: 0.5,
    bangles: ['#eae4d6', '#eae4d6', '#c23030'],
    tiles: {
      skirt: {
        print: 'buti',
        colors: ['#1f1b1e', '#d23a2a', '#e8c25a'],
        cm: [100, 98],
        slot: 'a',
        bands: [
          { at: 88, wide: 10, print: 'mirror', colors: ['#a81c26', '#f0d48a', '#2f7a5a'] },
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
      ['trim'],
      ['earrings', { drop: 0.026 }],
      ['nosepin', { ring: true }],
      ['tikka'],
      ['skirt', { waist: 0.095, flare: 3.8, hem: 0.05, folds: 15 }],
      ['odhni', { wide: 1.6 }],
      ['bangles', { count: 8, at: 0.45 }]
    ]
  }),
  woman({
    id: 'salwar_1',
    ...knot(0),
    sculpt: { wide: -0.02, noseLong: 1.5, noseHook: 1.2, long: 2, eyes: -0.06 },
    strands: { lashes: { long: 0.009 }, scalp: { comb: 'part', long: 0.055, puff: 0.003 } },
    areas: ['old', 'modern', 'tourist'],
    body: 'Medical_Female_01',
    head: 'Female_Adult_11',
    cards: false,
    face: 'Female_Adult_06',
    bare: ['torso', 'sleeves'],
    paint: [
      { on: 'top', print: 'block', colors: ['#1f7a6d', '#f2e3b8', '#e0a030'], slot: 'a' },
      { on: 'bottom', color: '#e9ddc2', slot: 'b' },
      { on: 'shoes', color: '#8a5a34' }
    ],
    tiles: {
      dupatta: {
        print: 'leheriya',
        colors: ['#d9822b', '#f0c24a', '#d9822b', '#c2483a'],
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
      ['braid', { long: 0.42 }],
      ['earrings', { drop: 0.018 }],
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
      { on: 'top', print: 'jaal', colors: ['#5a4f8a', '#d9cfe8', '#c9a84a'], slot: 'a' },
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
    ...knot(0.72),
    sculpt: { noseHook: 2.5, noseLong: 2, wide: -0.03, eyes: 0.04 },
    strands: { lashes: { long: 0.009 }, scalp: { comb: 'part', long: 0.055, puff: 0.003 } },
    areas: ['modern', 'tourist'],
    body: 'Female_Adult_03',
    head: 'Female_Adult_11',
    skin: SKIN.wheat,
    allBare: ['sleeves'],
    bare: ['torso'],
    paint: [
      { on: 'top', print: 'buti', colors: ['#c9502f', '#f4e2b8', '#7a1f2c'], slot: 'a' },
      { on: 'bottom', color: '#e6dcc6', slot: 'b', contrast: 0.28 },
      { on: 'shoes', color: '#7a4a28' },
      {
        on: 'all',
        print: 'buti',
        colors: ['#c9502f', '#f4e2b8', '#7a1f2c'],
        slot: 'a',
        contrast: 0.5,
        where: `${top(1.2, 0.5)} * (K != 2)`
      }
    ],
    neckline: { ...NECKLINE, front: -0.12 },
    shapeBody: sleeves,
    wear: [['trim'], ['earrings', { drop: 0.016 }]],
    cards: false,
    variants: [
      {},
      { a: '#2f8a8a', b: '#d9d3dc' },
      { a: '#d9a02f', b: '#a8606a' },
      { a: '#a03a7a', b: '#8f9ab0' }
    ]
  }),
  woman({
    id: 'student_f',
    sculpt: { full: 2, long: -2, lips: 0.8 },
    strands: { lashes: { long: 0.009 }, scalp: { comb: 'crop', long: 0.05 } },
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
      {
        on: 'top',
        print: 'jaal',
        colors: ['#8fb3c4', '#b4cfdb', '#dfe9ec'],
        slot: 'a',
        contrast: 0.7
      },
      {
        on: 'bottom',
        print: 'jaal',
        colors: ['#8fb3c4', '#b4cfdb', '#dfe9ec'],
        slot: 'a',
        contrast: 0.7
      },
      {
        on: 'all',
        print: 'block',
        colors: ['#f0e6d6', '#c9587a', '#5a8a5a'],
        where: '(K != 4) * (K != 3) * (y < 0.17) * (y > 0.03)'
      }
    ],
    variants: [{}, { a: '#d3a0b0' }, { a: '#b8c79a' }, { a: '#d9c08a' }, { a: '#b0a3cc' }]
  }),
  woman({
    id: 'burqa',
    sculpt: { noseLong: 1, lips: 0.6, cheekbone: 1 },
    areas: ['old'],
    body: 'Female_Adult_06',
    bare: ['shoes'],
    kajal: 0.55,
    scarf: '#1b1a1d',
    hide: legs(0.9),
    paint: [
      { on: 'all', color: '#1d1c20', contrast: 0.5, where: '(K != 3) * (K != 4)' },
      {
        on: 'all',
        print: 'zari',
        colors: ['#1d1c20', '#8a8f9c'],
        scale: 0.5,
        where: '(np.abs(arm - 1.78) < 0.06)'
      }
    ],
    paintHead: [{ box: [0, 0, 1, 1], color: '#1b1a1d', white: true, contrast: 1 }],
    tiles: {
      skirt: {
        color: '#1d1c20',
        cm: [90, 98],
        bands: [{ at: 92, wide: 7, print: 'zari', colors: ['#1d1c20', '#8a8f9c'], scale: 0.5 }]
      }
    },
    wear: [['skirt', { waist: 0.12, hem: 0.03, flare: 1.7, folds: 7 }]]
  }),
  woman({
    ...blouse(SKIN.olive, '#2f6a70', { hem: 1.05, sleeve: 0.8 }),
    id: 'saree_3',
    ...knot(0.8),
    sculpt: { full: 5, jowl: 3, lips: 0.8, noseLong: 1 },
    strands: { lashes: { long: 0.009 }, scalp: { comb: 'part', long: 0.05, puff: 0.002 } },
    areas: ['old', 'modern'],
    head: 'Female_Adult_11',
    face: 'Female_Adult_14',
    cards: false,
    bindi: '#a01020',
    sindoor: true,
    gait: 'f_slow',
    size: 0.92,
    shapeBody: (p, n, d) => sleeves(p, n) + girth(0.035, 0.012)(p, n, d),
    tiles: saree(['#e7c9d6', '#b02a5a'], { print: 'doria' }),
    variants: [
      {},
      { a: '#c9dcc4', b: '#8a3a20' },
      { a: '#e6d6a8', b: '#7a2a4a' },
      { a: '#c4d4e6', b: '#a04a1a' }
    ],
    wear: [
      ['trim'],
      ['garland'],
      ['earrings', { drop: 0.016 }],
      ['nosepin'],
      ['skirt', SAREE_SKIRT],
      ['sash', { tile: 'pallu', ...PALLU_FRONT }],
      ['bangles', { count: 6 }]
    ]
  }),
  woman({
    ...blouse(SKIN.deep, '#5a1420', { hem: 1.05, sleeve: 0.95 }),
    id: 'ghagra_3',
    ...knot(0.8, WHITE),
    sculpt: { hollow: 4, cheekbone: 3, noseLong: 2, jaw: 1, eyes: -0.08 },
    strands: { lashes: { long: 0.008 }, scalp: { comb: 'part', long: 0.05, puff: 0.002 } },
    greying: { dark: '#6b665f', share: 0.85 },
    elder: true,
    areas: ['village', 'old'],
    head: 'Female_Adult_11',
    face: 'Female_Adult_12',
    cards: false,
    hair: WHITE,
    kajal: 0.3,
    gait: 'f_slow',
    size: 0.9,
    shapeBody: (p, n, d) => sleeves(p, n) + girth(-0.01)(p, n, d),
    bangles: ['#eae4d6', '#eae4d6', '#eae4d6'],
    tiles: {
      skirt: {
        print: 'dabu',
        colors: ['#3a1820', '#d9b98a'],
        cm: [100, 98],
        slot: 'a',
        bands: [
          { at: 90, wide: 6, print: 'mothra', colors: ['#b3202f', '#e8b23a', '#1f6a4a'] },
          { at: 95.5, wide: 3, gold: '#c9c4b8' }
        ]
      },
      odhni: {
        print: 'mothra',
        colors: ['#b3202f', '#e8a23a', '#7a1245'],
        cm: [150, 105],
        slot: 'c',
        border: { gold: '#d9c48a', wide: 2.5, band: '#3a1820' }
      }
    },
    variants: [
      {},
      { c: '#c9601a', a: '#1f2f4a' },
      { c: '#a01a5a' },
      { c: '#d8a81a', a: '#2a3a24' }
    ],
    wear: [
      ['trim'],
      ['earrings', { drop: 0.02 }],
      ['nosepin', { ring: true }],
      ['tikka'],
      ['skirt', { waist: 0.095, flare: 3.4, hem: 0.06, folds: 14 }],
      ['odhni', { wide: 1.6 }],
      ['bangles', { count: 10, at: 0.4 }]
    ]
  }),
  woman({
    id: 'kurti_2',
    ...knot(0),
    sculpt: { wide: -0.02, lips: 1, noseLong: -0.5, chin: -1, eyes: 0.05 },
    strands: { lashes: { long: 0.0095 }, scalp: { comb: 'part', long: 0.06, puff: 0.003 } },
    areas: ['modern', 'old', 'tourist'],
    body: 'Female_Adult_03',
    head: 'Female_Adult_11',
    face: 'Female_Adult_07',
    skin: SKIN.fair,
    allBare: ['sleeves'],
    bare: ['torso'],
    paint: [
      { on: 'top', print: 'ajrakh', colors: ['#8a2a22', '#1d2f55'], slot: 'a' },
      { ...JEANS, contrast: 0.5 },
      { on: 'shoes', color: '#d9d4cc' },
      {
        on: 'all',
        print: 'ajrakh',
        colors: ['#8a2a22', '#1d2f55'],
        slot: 'a',
        contrast: 0.5,
        where: `${top(1.2, 0.85)} * (K != 2)`
      }
    ],
    neckline: { ...NECKLINE, front: -0.08 },
    shapeBody: (p, n, d) => sleeves(p, n) + girth(-0.008)(p, n, d),
    tiles: { bag: { color: '#3a3f4a', cm: [70, 45], slot: 'c' } },
    wear: [
      ['trim'],
      ['earrings', { drop: 0.012 }],
      ['braid', { long: 0.4 }],
      ['bag', { size: 0.85 }]
    ],
    cards: false,
    variants: [
      {},
      { a: '#1f5a5a', c: '#6a3a2a' },
      { a: '#2a3a6a', c: '#7a2a3a' },
      { a: '#4a6a2a', c: '#2a2a30' }
    ]
  }),

  // Visitors
  man({
    id: 'tourist_m',
    strands: { scalp: { comb: 'side', long: 0.035, puff: 0.006 } },
    greying: { dark: '#3a332d', share: 0.4 },
    cards: false,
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
    strands: { brows: null },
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
    paint: [{ on: 'top', print: 'khadi', colors: ['#d9cdb4'], slot: 'a', contrast: 0.6 }],
    variants: [{}, { a: '#9ab8b0' }, { a: '#d8a090' }]
  }),

  man({
    id: 'tourist_m3',
    sculpt: { full: 3, jowl: 2, noseTip: 1 },
    strands: { scalp: { comb: 'side', long: 0.03 }, beard: { long: 0.012, side: 0.01 } },
    areas: ['tourist'],
    body: 'Male_Adult_14',
    head: 'Male_Adult_05',
    hair: '#9c7448',
    beard: '#a87c50',
    eyes: '#5b7f96',
    // Two weeks of sun.
    skin: '#c9826a',
    size: 1.01,
    paint: [
      { on: 'top', print: 'khadi', colors: ['#e6dcc4'], slot: 'a', contrast: 0.7 },
      { on: 'bottom', color: '#a89468', slot: 'b' },
      { on: 'all', color: '#c98f78', contrast: 0.12, where: '(K == 1) * (y < 0.5) * (y > 0.1)' },
      { on: 'shoes', color: '#6b5138' }
    ],
    tiles: { cap: { color: '#cdb78a', cm: [60, 30] } },
    variants: [
      {},
      { a: '#9fb9c4', b: '#5c5a4c' },
      { a: '#d8a48c' },
      { a: '#e9e4d8', b: '#4d5a68' }
    ],
    wear: [['cap', { kind: 'sunhat' }]]
  }),
  man({
    id: 'tourist_m4',
    sculpt: { lips: 2, nostrils: 0.25, cheekbone: 2, jaw: 2 },
    strands: {
      scalp: { comb: 'crop', long: 0.012, puff: 0.004 },
      beard: { long: 0.008, side: 0.007 }
    },
    cards: false,
    areas: ['tourist'],
    body: 'Male_Adult_09',
    head: 'Male_Adult_08',
    face: 'Male_Adult_15',
    skin: '#4c3224',
    eyes: '#2a1a10',
    bare: ['sleeves'],
    size: 1.02,
    paint: [
      { on: 'top', color: '#e2a93a', slot: 'a' },
      { ...JEANS },
      { on: 'shoes', color: '#e3e0da', contrast: 0.9 }
    ],
    tiles: { bag: { color: '#3a5560', cm: [70, 45], slot: 'c' } },
    variants: [
      {},
      { a: '#d9e0e2', c: '#6a3a2c' },
      { a: '#3f8f86' },
      { a: '#c4523f', c: '#2c2f36' }
    ],
    wear: [['bag', { size: 1.2 }]]
  }),
  woman({
    id: 'tourist_f2',
    kajal: 0,
    areas: ['tourist'],
    sculpt: { long: 1, noseTip: 0.8 },
    strands: { lashes: { long: 0.007 }, scalp: { comb: 'part', long: 0.05 } },
    ...knot(0.8, '#8e4a26'),
    body: 'Female_Adult_06',
    head: 'Female_Adult_11',
    face: 'Female_Adult_12',
    hair: '#9a5228',
    eyes: '#5f7d5a',
    skin: '#c99a82',
    size: 0.975,
    bare: ['torso'],
    paint: [
      { on: 'top', color: '#ece5d4', slot: 'a', contrast: 0.6 },
      {
        on: 'bottom',
        print: 'dabu',
        colors: ['#1f4f78', '#f0e6d0'],
        slot: 'b',
        contrast: 0.6
      },
      { on: 'shoes', color: '#7a5030' }
    ],
    // The scarf from the first shop on the way to the palace.
    tiles: {
      dupatta: {
        print: 'bandhani',
        colors: ['#c22d6a', '#f7e3b0', '#e8a93a'],
        cm: [150, 45],
        kind: 'cloth',
        slot: 'c'
      }
    },
    variants: [{}, { a: '#b8cfd0', c: '#2f7d8a' }, { a: '#e9c9a4', c: '#7a3fa0' }],
    wear: [['sash', { tile: 'dupatta', ...DUPATTA }]]
  }),
  woman({
    id: 'tourist_f3',
    kajal: 0,
    areas: ['tourist'],
    sculpt: { wide: 0.03, noseLong: -2, long: -2, cheekbone: 2, eyes: -0.06 },
    strands: { lashes: { long: 0.007 }, scalp: { comb: 'crop', long: 0.05 } },
    body: 'Female_Adult_12',
    head: 'Female_Adult_03',
    face: 'Female_Adult_14',
    hair: '#1b1513',
    eyes: '#2f1d12',
    skin: '#c4977a',
    size: 0.94,
    waistline: 0.95,
    bare: ['legs', 'torso'],
    paint: [{ on: 'top', color: '#8fb0a4', slot: 'a', contrast: 0.6 }],
    tiles: { cap: { color: '#d9c79c', cm: [60, 30] } },
    variants: [{}, { a: '#e2c0b4' }, { a: '#d8d2c0' }],
    wear: [['cap', { kind: 'sunhat' }]]
  }),

  // People of the street scenes. Random crowds leave them out.
  man({
    id: 'guide',
    sculpt: { full: 2, noseHook: 2, nostrils: 0.1 },
    strands: {
      scalp: { comb: 'back', long: 0.035, puff: 0.006 },
      moustache: { style: 'chevron', size: 1.1 }
    },
    greying: { share: 0.3 },
    ...kurta({ color: '#dfe6e2' }, '#4a4238', waistcoat('#8a2a2a', '#d9ab4c')),
    head: 'Male_Adult_20',
    face: 'Male_Adult_05',
    skin: SKIN.brown,
    shapeBody: raised
  }),
  man({
    id: 'groom',
    sculpt: { jaw: 1.5, eyes: -0.05 },
    strands: { scalp: { comb: 'crop', long: 0.03 }, moustache: { style: 'chevron', size: 0.8 } },
    ...kurta(
      { print: 'zari', colors: ['#ead6a8', '#c9952e'], scale: 0.6, plain: true, contrast: 0.7 },
      '#8e1a2c',
      [
        {
          on: 'all',
          color: '#c9952e',
          where: '(K == 1) * (z > 0) * (np.abs(ax - 0.028) < 0.006) * (y > 0.6) * (y < 1.5)'
        }
      ]
    ),
    head: 'Male_Adult_07',
    face: 'Male_Adult_17',
    skin: SKIN.wheat,
    stubble: 0,
    tiles: {
      turban: {
        print: 'bandhani',
        colors: ['#b3132c', '#f6d98a', '#e8a93a'],
        cm: TURBAN,
        gold: '#e8b23a'
      }
    },
    wear: [
      ['turban', { wraps: 9, bulk: 0.03, tail: 0.6, fan: 0.11 }],
      ['mala', { drop: 0.36, bead: 0.017, n: 44 }]
    ]
  }),
  man({
    id: 'bandsman',
    strands: { scalp: { comb: 'crop', long: 0.02 }, moustache: { style: 'chevron' } },
    body: 'Male_Adult_14',
    face: 'Police_Male_01',
    skin: SKIN.dusk,
    stubble: 0.15,
    paint: [
      { on: 'top', color: '#b01e2a' },
      { on: 'bottom', color: '#e6e0d2' },
      { on: 'shoes', color: '#1d1512' },
      {
        on: 'all',
        color: '#e0ab3a',
        where: '(K == 1) * (z > 0) * (ax < 0.09) * (y % 0.08 < 0.014) * (y > 1.08) * (y < 1.42)'
      }
    ],
    tiles: { cap: { color: '#a81a26', cm: [60, 30], gold: '#e0ab3a' } },
    wear: [['cap', { kind: 'topi' }]]
  }),
  man({
    id: 'priest',
    sculpt: { full: 3, noseHook: 2, eyes: -0.06 },
    strands: { scalp: { comb: 'back', long: 0.02, temples: 0.6 } },
    greying: { share: 0.4 },
    ...kurta({ color: '#f0e4c8' }, '#e3ddcf'),
    head: 'Male_Adult_14',
    face: 'Male_Adult_05',
    skin: SKIN.olive,
    stubble: 0,
    hide: (_, y) => y > 0.1 && y < 0.6,
    tiles: {
      dhoti: { print: 'khadi', colors: ['#e58a2a'], cm: [70, 60] },
      gamcha: {
        color: '#d9601e',
        cm: [150, 45],
        kind: 'cloth',
        border: { gold: '#e8b23a', wide: 4 }
      }
    },
    wear: [
      ['dhoti'],
      ['sash', { tile: 'gamcha', ...GAMCHA }],
      ['mala', { drop: 0.22, bead: 0.007 }],
      // A long string of rudraksha over it.
      ['mala', { drop: 0.38, bead: 0.013, n: 46, front: true }]
    ]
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
    sex: 'g',
    child: true,
    areas: ['old', 'modern'],
    body: 'Female_Child_01',
    skin: SKIN.wheat,
    hair: BLACK,
    eyes: EYES,
    size: 0.95,
    paint: [
      { on: 'top', color: '#7fa6c9', contrast: 0.6, flat: [[0.54, 0.75, 0.67, 0.84]] },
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
  },

  // Story characters, each with one garment nobody else wears.
  man({
    // Pappu Mechanic: a boiler shirt with his own grease on it, and the red rag he wipes everything with.
    id: 'pappu',
    sculpt: { full: 6, jowl: 4, nostrils: 0.14, noseLong: 1, brow: 1 },
    strands: {
      scalp: { comb: 'crop', long: 0.022, puff: 0.006, messy: 0.5 },
      moustache: { style: 'handlebar', size: 1.25, dense: 1.3 }
    },
    body: 'Male_Adult_08',
    head: 'Male_Adult_14',
    skin: SKIN.dusk,
    stubble: 0.35,
    size: 0.93,
    gait: 'm_stroll',
    bangles: ['#b4b6b8'],
    paint: [
      { on: 'top', print: 'khadi', colors: ['#35557a'], contrast: 0.8 },
      { on: 'bottom', color: '#2b3340', denim: 1, contrast: 0.9 },
      { on: 'shoes', color: '#2a1d16' },
      ...placket(0.95, 1.42, { button: '#c9c4b8', step: 0.085 }),
      ...pocket(0.05, 1.27, 0.1, 0.11),
      ...pocket(-0.15, 1.27, 0.1, 0.11),
      // Grease where he wipes his hands, and on the thighs.
      stitch(
        '(K != 2) * (z > 0) * smooth(1.2, 1.0, y) * smooth(0.82, 0.95, y) * smooth(0.2, 0.05, ax)',
        0.62
      ),
      stitch(
        '(z > 0) * smooth(0.85, 0.7, y) * smooth(0.5, 0.62, y) * smooth(0.03, 0.09, ax) * smooth(0.17, 0.12, ax)',
        0.66
      )
    ],
    shapeBody: girth(0.055, 0.015),
    tiles: { rag: { print: 'check', colors: ['#b3261f', '#e6d9c0'], cm: [70, 34], kind: 'cloth' } },
    wear: [
      [
        'sash',
        {
          tile: 'rag',
          ...SHOULDER,
          nu: 8,
          path: SHOULDER.path.map(q => [q[0], Math.max(q[1], 1.14), ...q.slice(2)])
        }
      ],
      ['bangles', { count: 1, arms: ['R'] }]
    ]
  }),
  woman({
    // The widow of the haveli: a plain unbleached saree with a thin indigo edge, its end drawn over her head. No bangles, no bindi, no jewellery.
    ...blouse(SKIN.dusk, '#cfc6b2', { hem: 1.0, sleeve: 0.72 }),
    id: 'widow',
    ...knot(0.8, GREY),
    elder: true,
    sculpt: {
      hollow: 4,
      cheekbone: 2,
      noseLong: 2.5,
      noseHook: 1,
      lips: -0.5,
      eyes: -0.1,
      brow: 1
    },
    strands: { scalp: { comb: 'part', long: 0.05, puff: 0.002 } },
    greying: { dark: '#4a4642', share: 0.8 },
    head: 'Female_Adult_11',
    face: 'Female_Adult_06',
    cards: false,
    hair: GREY,
    gait: 'f_slow',
    size: 0.9,
    tiles: {
      skirt: {
        print: 'khadi',
        colors: ['#d6cfbd'],
        cm: [90, 98],
        bands: [{ at: 95.5, wide: 2.5, color: '#4a5878' }]
      },
      pallu: {
        print: 'khadi',
        colors: ['#d6cfbd'],
        cm: [170, 60],
        kind: 'cloth',
        border: { gold: '#4a5878', wide: 2 }
      },
      odhni: {
        print: 'khadi',
        colors: ['#d6cfbd'],
        cm: [120, 80],
        border: { gold: '#4a5878', wide: 2 }
      }
    },
    wear: [
      ['trim'],
      ['skirt', { ...SAREE_SKIRT, flare: 1.3 }],
      ['sash', { tile: 'pallu', ...PALLU }],
      ['odhni', { wide: 1.35, long: 0.98 }]
    ]
  }),
  man({
    // Munna: a yard boy in a football shirt, with a checked gamcha round his neck against the dust.
    id: 'munna',
    sculpt: { hollow: 2, cheekbone: 2, noseLong: -0.5, jaw: -1, eyes: 0.05, lips: 0.5 },
    strands: { scalp: { comb: 'side', long: 0.06, puff: 0.014, messy: 0.5 } },
    body: 'Male_Adult_09',
    head: 'Male_Adult_10',
    face: 'Male_Adult_21',
    skin: SKIN.dusk,
    size: 0.9,
    stubble: 0.08,
    bangles: ['#b3202a', '#d8a53a'],
    paint: [
      { on: 'top', print: 'stripe', colors: ['#e3b21c', '#1f4a9a', 0.82], contrast: 0.7 },
      { on: 'bottom', color: '#4a5a6e', denim: 1, contrast: 0.9 },
      { on: 'shoes', color: '#3a4a8a', contrast: 0.7 }
    ],
    shapeBody: girth(-0.02, -0.008),
    erase: [[0.4, 0.5, 0.62, 0.7]],
    tiles: {
      gamcha: { print: 'check', colors: ['#2f6a8a', '#e9e2d0'], cm: [150, 30], kind: 'cloth' }
    },
    wear: [
      ['sash', { tile: 'gamcha', ...GAMCHA }],
      ['bangles', { count: 2, arms: ['R'] }]
    ]
  }),
  woman({
    // Raftaar Rani: a black rider's jacket, a red scarf, and dark glasses.
    id: 'rani',
    ...knot(0),
    sculpt: { jaw: 1.5, cheekbone: 2.5, noseLong: 1, lips: 0.6, eyes: 0.02, wide: -0.02 },
    strands: { lashes: { long: 0.0095 }, scalp: { comb: 'part', long: 0.06, puff: 0.004 } },
    body: 'Female_Adult_03',
    head: 'Female_Adult_11',
    face: 'Female_Adult_12',
    cards: false,
    skin: SKIN.olive,
    size: 0.955,
    kajal: 0.6,
    paint: [
      { on: 'top', color: '#1b1a1c', contrast: 0.9, hard: true },
      { on: 'bottom', color: '#232a36', denim: 1, contrast: 0.9 },
      { on: 'shoes', color: '#191514' },
      // The zip and the seams of the jacket.
      {
        on: 'all',
        color: '#b9b4a8',
        hard: true,
        where: '(K == 1) * (z > 0) * (np.abs(x - 0.012) < 0.0035) * (y > 1.0) * (y < 1.47)'
      },
      stitch('(K == 1) * (np.abs(y - 1.03) < 0.004)', 1.5),
      stitch(
        '(K == 1) * (z > 0) * (ax > 0.07) * (ax < 0.15) * (np.abs(y - 1.14 - 0.3 * (ax - 0.07)) < 0.004)',
        1.6
      )
    ],
    tiles: { scarf: { print: 'khadi', colors: ['#c2202c'], cm: [150, 24], kind: 'cloth' } },
    wear: [
      ['braid', { long: 0.34, size: 0.95 }],
      ['glasses', { wide: 0.028, high: 0.021, lens: true }],
      ['earrings', { drop: 0.006 }],
      ['sash', { tile: 'scarf', ...MUFFLER }],
      ['bangles', { count: 1, arms: ['L'] }]
    ],
    bangles: ['#b4b6b8']
  }),
  man({
    // Ustad Rahim: an old locksmith in a charcoal waistcoat, a crochet cap, and round glasses.
    id: 'ustad',
    sculpt: { noseLong: 3.5, noseHook: 2.5, hollow: 4, cheekbone: 2, brow: 2, long: 2, eyes: -0.1 },
    strands: {
      scalp: { comb: 'back', long: 0.03 },
      beard: { long: 0.085, side: 0.012, per: 5, wide: 0.007 },
      moustache: { style: 'chevron', size: 0.6, dense: 0.6 }
    },
    greying: { pale: '#dedad2', share: 0.9 },
    // A neat white beard a fist long at the chin, with the cheeks and the lip kept short.
    beardGrey: { dark: '#77736c', pale: '#dcd9d2', share: 0.72 },
    ...kurta({ color: '#b9c2c4', slot: undefined }, '#d9d6cc', waistcoat('#3a3b3f', '#8a8478')),
    head: 'Male_Adult_05',
    elder: true,
    cards: false,
    skin: SKIN.dusk,
    hair: WHITE,
    beard: '#a9a59d',
    gait: 'm_stroll',
    size: 0.91,
    shapeBody: (p, n, d) => raised(p, n) + girth(-0.012)(p, n, d),
    tiles: { cap: { print: 'zari', colors: ['#ebe8de', '#d6d0c0'], scale: 0.4, cm: [60, 30] } },
    wear: [
      ['cap', { kind: 'taqiyah' }],
      ['glasses', { wide: 0.022, high: 0.021 }]
    ]
  }),

  // Winter and rain. `when` keeps them off the street at other times.
  man({
    // An old man with a shawl round his shoulders against the morning cold.
    id: 'shawl_m',
    when: 'cold',
    sculpt: { hollow: 4, cheekbone: 3, noseLong: 2.5, noseHook: 1.5, brow: 2, eyes: -0.12 },
    strands: {
      scalp: { comb: 'crop', long: 0.024 },
      moustache: { style: 'rajput', size: 1.2, dense: 1.3 }
    },
    greying: { share: 0.85 },
    areas: ['old', 'village', 'modern'],
    ...kurta({ color: '#dcd5c4', slot: undefined }, { on: 'bottom', color: '#ded6c4' }),
    head: 'Male_Adult_20',
    face: 'Male_Adult_05',
    elder: true,
    cards: false,
    skin: SKIN.dusk,
    hair: GREY,
    beard: '#c9c3b8',
    stubble: 0.35,
    gait: 'm_stroll',
    size: 0.925,
    hide: (_, y) => y > 0.1 && y < 0.6,
    shapeBody: girth(-0.01),
    tiles: {
      turban: { print: 'khadi', colors: ['#c9441f'], cm: TURBAN, slot: 'c' },
      dhoti: { print: 'khadi', colors: ['#ddd4c0'], cm: [70, 60] },
      shawl: {
        print: 'khadi',
        colors: ['#7a6248'],
        cm: [200, 84],
        kind: 'cloth',
        slot: 'a',
        border: { band: '#3a2e26', gold: '#b9a27a', wide: 1.5 }
      }
    },
    variants: [
      {},
      { a: '#4f5a52', c: '#d9a01c' },
      { a: '#7a3a36', c: '#e2dac8' },
      { a: '#5a5a66', c: '#b3202f' }
    ],
    wear: [
      ['dhoti'],
      ['turban', { wraps: 9, bulk: 0.04, roll: 0.02, twist: 1.5, tail: 0.3 }],
      ['sash', { tile: 'shawl', ...SHAWL }]
    ]
  }),
  woman({
    // A saree with a wool shawl over both shoulders, which hides the pallu.
    ...blouse(SKIN.olive, '#7a2a3a', { hem: 0.99, sleeve: 0.9 }),
    id: 'shawl_f',
    when: 'cold',
    ...knot(0.75),
    sculpt: { full: 3, lips: 0.6, noseLong: 1.5, jowl: 1 },
    strands: { lashes: { long: 0.009 }, scalp: { comb: 'part', long: 0.055, puff: 0.003 } },
    areas: ['old', 'modern'],
    head: 'Female_Adult_11',
    cards: false,
    face: 'Female_Adult_14',
    bindi: '#a01020',
    sindoor: true,
    gait: 'f_slow',
    size: 0.92,
    tiles: {
      skirt: saree(['#2f5a6a', '#e9dcb8', '#d9a53a'], { print: 'buti' }).skirt,
      shawl: {
        print: 'khadi',
        colors: ['#6a2630'],
        cm: [200, 84],
        kind: 'cloth',
        slot: 'c',
        border: { gold: '#c99a3c', wide: 2 }
      }
    },
    variants: [
      {},
      { a: '#7a3a5a', c: '#3f4a3a' },
      { a: '#a05a1f', c: '#4a2a4a' },
      { a: '#3f6a45', c: '#6e5a48' }
    ],
    wear: [
      ['trim'],
      ['earrings', { drop: 0.014 }],
      ['nosepin'],
      ['skirt', SAREE_SKIRT],
      ['sash', { tile: 'shawl', ...SHAWL }],
      ['bangles', { count: 3 }]
    ]
  }),
  man({
    // A padded jacket and a muffler, as half the city wears before the sun is up.
    id: 'jacket',
    when: 'cold',
    sculpt: { full: 2, noseLong: 1.5, jaw: 1, eyes: -0.05 },
    strands: {
      scalp: { comb: 'side', long: 0.04, puff: 0.004 },
      moustache: { style: 'chevron', size: 1.15, dense: 1.2 }
    },
    areas: ['old', 'modern', 'village'],
    body: 'Male_Adult_05',
    head: 'Male_Adult_08',
    face: 'Medical_Male_01',
    skin: SKIN.brown,
    paint: [
      { on: 'top', color: '#5a6a4a', slot: 'a', contrast: 0.8 },
      { on: 'bottom', color: '#4a4238', slot: 'b' },
      { on: 'shoes', color: '#2a2622' }
    ],
    tiles: {
      muffler: {
        print: 'check',
        colors: ['#7a2f35', '#d9cdb4'],
        cm: [150, 22],
        kind: 'cloth',
        slot: 'c'
      }
    },
    variants: [
      {},
      { a: '#3a4a66', c: '#5a5a5e' },
      { a: '#2e2c2c', b: '#3a4050', c: '#c98a1f' },
      { a: '#6a3a32', c: '#2f4a3a' }
    ],
    wear: [
      ['sash', { tile: 'muffler', ...MUFFLER }],
      ['bangles', { count: 1, arms: ['L'], at: 0.9 }]
    ],
    bangles: ['#2a2420']
  }),
  man({
    // A halwai at his pan: a vest, a bib apron, and a cloth on the shoulder for his hands.
    id: 'cook',
    sculpt: { full: 7, jowl: 5, nostrils: 0.12, noseLong: 0.5 },
    strands: {
      scalp: { comb: 'crop', long: 0.02 },
      moustache: { style: 'handlebar', size: 1.15, dense: 1.2 }
    },
    areas: ['old'],
    body: 'Male_Adult_09',
    head: 'Male_Adult_14',
    skin: SKIN.brown,
    hair: '#231f1c',
    size: 0.93,
    gait: 'm_stroll',
    paint: [
      { on: 'top', color: '#e6e1d4', contrast: 0.6 },
      { on: 'bottom', print: 'check', colors: ['#6e86a0', '#d8dde0'], scale: 1.6, contrast: 0.7 },
      { on: 'shoes', color: '#5a3520', contrast: 0.7 }
    ],
    shapeBody: girth(0.075, 0.02),
    tiles: {
      apron: { print: 'khadi', colors: ['#c9c2b0'], cm: [40, 66], kind: 'cloth', slot: 'c' },
      rag: { print: 'check', colors: ['#c98a1f', '#efe6d2'], cm: [90, 30], kind: 'cloth' }
    },
    variants: [{}, { c: '#8a9aa6' }, { c: '#b9a27a' }],
    wear: [
      ['sash', { tile: 'apron', ...APRON }],
      ['sash', { tile: 'apron', ...APRON_STRAP }],
      ['sash', { tile: 'apron', ...APRON_TIE }],
      [
        'sash',
        {
          tile: 'rag',
          ...SHOULDER,
          nu: 8,
          path: SHOULDER.path.map(q => [q[0], Math.max(q[1], 1.16), ...q.slice(2)])
        }
      ]
    ]
  })
]

/** The cut of the clothes on each source body, which decides how they fold. A look may name its own in `drape`. */
const DRAPE = {
  Male_Adult_08: { top: 'shirt', bottom: 'jeans' },
  Male_Adult_09: { top: 'tee', bottom: 'jeans' },
  Male_Adult_15: { top: 'kurta', bottom: 'pyjama' },
  Female_Adult_03: { top: 'shirt', bottom: 'jeans' },
  Medical_Female_01: { top: 'kurta', bottom: 'pyjama' },
  Female_Party_01: { top: 'tight', bottom: 'tight' },
  Wood_Male_01: { top: 'shirt', bottom: 'jeans' },
  Male_Adult_06: { top: 'tee', bottom: 'jeans' },
  Male_Adult_21: { top: 'robe', bottom: 'pyjama' },
  Female_Adult_06: { top: 'robe', bottom: 'pyjama' },
  Female_Adult_14: { top: 'knit', bottom: 'jeans' },
  Female_Adult_10: { top: 'robe', bottom: 'pyjama' },
  Male_Adult_05: { top: 'coat', bottom: 'trousers' },
  Male_Adult_20: { top: 'knit', bottom: 'jeans' },
  Female_Adult_12: { top: 'knit', bottom: 'jeans' },
  Male_Child_01: { top: 'tee', bottom: 'jeans' },
  Female_Child_01: { top: 'tee', bottom: 'jeans' }
}
for (const l of LOOKS) if (l.body) l.drape = { ...DRAPE[l.body], ...l.drape }

/** Small things people carry, by look: a watch, spectacles, anklets, and a build. They are added here so the looks above stay readable. */
const WATCH = ['bangles', { count: 1, arms: ['L'], at: 0.9 }]
const ANKLETS = ['bangles', { count: 1, ankle: true }]
const EXTRA = {
  shirt_1: { wear: [WATCH], bangles: ['#b4b6b8'], build: -0.012 },
  shirt_2: { wear: [WATCH, ['glasses', {}]], bangles: ['#2a2420'], build: 0.03 },
  student_m: { wear: [WATCH], bangles: ['#1c1c20'], build: -0.018 },
  tshirt: { wear: [WATCH], bangles: ['#b4b6b8'] },
  youth: { wear: [WATCH], bangles: ['#c9a03c'], build: -0.015 },
  shopkeeper: { wear: [WATCH, ['glasses', {}]], bangles: ['#c9a03c'], build: 0.045 },
  nehru: { wear: [['glasses', { wide: 0.023, high: 0.02 }], WATCH], bangles: ['#2a2420'] },
  kurta_1: { wear: [WATCH], bangles: ['#b4b6b8'], build: 0.02 },
  kurta_2: { build: -0.012 },
  sweater: { wear: [['glasses', {}], WATCH], bangles: ['#2a2420'], build: 0.03 },
  bohra: { wear: [['glasses', { wide: 0.023, high: 0.02 }]], build: 0.025 },
  turban_1: { build: 0.035 },
  boatman: { build: -0.016 },
  driver: { wear: [WATCH], bangles: ['#b4b6b8'], build: 0.02 },
  guide: { wear: [WATCH], bangles: ['#2a2420'] },
  salwar_1: { wear: [ANKLETS] },
  kurti_1: { wear: [ANKLETS, WATCH] },
  kurti_2: { wear: [ANKLETS] },
  student_f: { wear: [WATCH] },
  ghagra_1: { wear: [ANKLETS] },
  ghagra_3: { wear: [ANKLETS] }
}
for (const l of LOOKS) {
  const e = EXTRA[l.id]
  if (!e) continue
  l.wear = [...(l.wear ?? []), ...(e.wear ?? [])]
  if (e.bangles && !l.bangles) l.bangles = e.bangles
  if (e.build && !l.shapeBody) l.shapeBody = girth(e.build)
}
