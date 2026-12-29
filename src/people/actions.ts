import type { Sex } from './clips'
import type { Prop } from './props'

export type Move = 'walk' | 'run' | 'sprint'
export type Action =
  | 'umbrella'
  | 'punchL'
  | 'punchR'
  | 'kick'
  | 'swing'
  | 'swingBack'
  | 'swingDown'
  | 'counter'
  | 'throw'
  | 'aim'
  | 'shoot'
  | 'reload'
  | 'hit'
  | 'fall'
  | 'land'
  | 'climb'
  | 'roll'
  | 'talk'
  | 'listen'
  | 'argue'
  | 'laugh'
  | 'phone'
  | 'text'
  | 'wave'
  | 'clap'
  | 'cheer'
  | 'dance'
  | 'sit'
  | 'drive'
  | 'ride'
  | 'enterCar'
  | 'cower'
  | 'handsUp'
  | 'swim'
  | 'namaste'
  | 'work'
  | 'photo'
  | 'die'
  | 'eat'
  | 'shrug'
  | 'take'
  | 'sweep'
  | 'pour'
  | 'fry'
  | 'weigh'
  | 'hammer'
  | 'sew'
  | 'selfie'
  | 'squat'
  | 'sitGround'
  | 'lounge'
  | 'pray'
  | 'carryPot'
  | 'carryBasket'
  | 'carryTray'
  | 'cane'
  | 'chai'
  | 'paper'
  | 'knock'
  | 'push'
  | 'fix'
  | 'cuffed'
  | 'cuff'
  | 'bitten'
  | 'shakeOff'
  | 'vault'
  | 'ladder'
  | 'dive'
  | 'tread'
  | 'startle'
  | 'dodge'
  | 'duck'
  | 'unduck'
  | 'fright'
  | 'dust'
  | 'nail'
  | 'haggle'
  | 'quarrel'
  | 'ponder'
  | 'refuse'
  | 'nod'
  | 'sitKnees'
  | 'stomp'
  | 'beatDown'

/** A bone that things can hang on. */
export type Anchor = 'head' | 'handR' | 'handL' | 'spine' | 'hips'

/** A prop an action brings with it: where it hangs, then an offset in metres and a turn in radians. */
export type Held = [
  prop: Prop,
  on: Anchor,
  at?: [number, number, number],
  turn?: [number, number, number]
]

interface ActionInfo {
  /** Clip choices. A name that starts with _ takes the person's sex as a prefix. */
  clips: string[]
  loop?: boolean
  rate?: number
  fade?: number
  /** Moves the mouth. */
  speaks?: boolean
  /** Children ignore it. */
  violent?: boolean
  /** Keeps the last frame until stopped. */
  holds?: boolean
  /** Seconds from the start until a blow meets its target. */
  contact?: number
  /** Things in the hands or on the head while it plays. */
  props?: Held[]
}

export const ACTIONS: Record<Action, ActionInfo> = {
  punchL: { clips: ['punchL'], fade: 0.05, contact: 0.12, violent: true },
  punchR: { clips: ['punchR'], fade: 0.05, contact: 0.15, violent: true },
  kick: { clips: ['kick'], fade: 0.06, contact: 0.2, violent: true },
  swing: { clips: ['swing'], fade: 0.06, contact: 0.21, violent: true },
  // The second and third blows of a combo with a stick or a blade, and the hook that answers a blocked blow.
  swingBack: { clips: ['swingBack'], fade: 0.06, contact: 0.21, violent: true },
  swingDown: { clips: ['swingDown'], fade: 0.06, contact: 0.26, violent: true },
  counter: { clips: ['counter'], fade: 0.06, contact: 0.24, violent: true },
  // Overhand, for grenades and bottles. The hand lets go after 0.38 seconds.
  throw: { clips: ['throw'], fade: 0.08, violent: true },
  aim: { clips: ['aim'], loop: true, fade: 0.14, violent: true },
  shoot: { clips: ['shoot'], rate: 1.6, fade: 0.03, violent: true },
  reload: { clips: ['reload'], fade: 0.15, violent: true },
  hit: { clips: ['hit', 'hit2'], fade: 0.05, violent: true },
  fall: { clips: ['fall'], loop: true, fade: 0.25 },
  // A deep landing after a long drop. Jumps land by themselves, through Person.land().
  land: { clips: ['land'], rate: 1.4, fade: 0.07 },
  climb: { clips: ['climb'], fade: 0.08, holds: true },
  roll: { clips: ['roll'], rate: 1.35, fade: 0.08, violent: true },
  talk: { clips: ['_talk', '_talk2', '_talk3'], loop: true, fade: 0.4, speaks: true },
  listen: { clips: ['_listen'], loop: true, fade: 0.5 },
  argue: { clips: ['argue', 'row'], loop: true, fade: 0.35, speaks: true },
  laugh: { clips: ['laugh', 'chuckle'], loop: true, fade: 0.35, speaks: true },
  phone: { clips: ['_phone'], loop: true, fade: 0.4, speaks: true, props: [['phone', 'handR']] },
  text: { clips: ['_text'], loop: true, fade: 0.4, props: [['phone', 'handR']] },
  wave: { clips: ['wave'], fade: 0.25 },
  clap: { clips: ['_clap'], loop: true, fade: 0.3 },
  cheer: { clips: ['cheer'], loop: true, fade: 0.3 },
  dance: { clips: ['_dance', 'dance2'], loop: true, fade: 0.4 },
  sit: { clips: ['_sit', '_sit2'], loop: true, fade: 0.35 },
  drive: { clips: ['drive'], loop: true, fade: 0.3 },
  ride: { clips: ['drive'], loop: true, fade: 0.3 },
  enterCar: { clips: ['enter'], rate: 1.3, fade: 0.15, holds: true },
  cower: { clips: ['cower2', 'cower3'], loop: true, fade: 0.25, violent: true },
  handsUp: { clips: ['_handsUp'], loop: true, fade: 0.25, violent: true },
  swim: { clips: ['swim'], loop: true, fade: 0.3 },
  namaste: { clips: ['_namaste'], fade: 0.25 },
  work: { clips: ['work'], loop: true, fade: 0.35 },
  photo: { clips: ['photo'], fade: 0.3, props: [['phone', 'handR']] },
  eat: { clips: ['munch'], loop: true, fade: 0.3 },
  shrug: { clips: ['shrug'], fade: 0.25 },
  take: { clips: ['pickup'], fade: 0.2 },

  // Street life. Each one brings its own props, and the crowd plays them by name.
  // Work, standing: sweep (broom), pour (chai pan and glass), fry (ladle), weigh (hand balance), push (a cart).
  // Work, low: hammer (squatting), fix (kneeling). Work, seated: play sew with upper set on someone who sits.
  // Rest: squat, sitKnees (knees up), sitGround (cross-legged, root on the seat), lounge (legs out, root on the seat), pray, chai, paper.
  // On the move, with upper set: carryPot, carryBasket, carryTray, cane (also set Person.stoop).
  // Others: selfie, knock, cuff and cuffed for an arrest, bitten and shakeOff for a dog on the right leg.
  sweep: { clips: ['sweep'], loop: true, fade: 0.4, props: [['broom', 'handR']] },
  pour: {
    clips: ['pour'],
    loop: true,
    fade: 0.4,
    props: [
      ['pan', 'handR'],
      ['glass', 'handL']
    ]
  },
  fry: { clips: ['fry'], loop: true, fade: 0.4, props: [['ladle', 'handR']] },
  weigh: { clips: ['weigh'], loop: true, fade: 0.4, props: [['scale', 'handR']] },
  hammer: { clips: ['hammer'], loop: true, fade: 0.35, props: [['hammer', 'handR']] },
  sew: { clips: ['sew'], loop: true, fade: 0.4, props: [['cloth', 'handL']] },
  selfie: { clips: ['selfie'], loop: true, fade: 0.4, props: [['phone', 'handR']] },
  squat: { clips: ['squat'], loop: true, fade: 0.45 },
  sitGround: { clips: ['sitGround'], loop: true, fade: 0.45 },
  lounge: { clips: ['lounge'], loop: true, fade: 0.45 },
  pray: { clips: ['pray'], loop: true, fade: 0.4 },
  carryPot: {
    clips: ['carryHead'],
    loop: true,
    fade: 0.4,
    props: [['pot', 'head', [0, 0.19, 0.01]]]
  },
  carryBasket: {
    clips: ['carryHead'],
    loop: true,
    fade: 0.4,
    props: [['basket', 'head', [0, 0.2, 0.01]]]
  },
  carryTray: {
    clips: ['carryTray'],
    loop: true,
    fade: 0.4,
    props: [['tray', 'spine', [0, -0.2, 0.36]]]
  },
  cane: { clips: ['cane'], loop: true, fade: 0.4, props: [['stick', 'handR']] },
  chai: { clips: ['chai', 'sip'], loop: true, fade: 0.4, props: [['glass', 'handR']] },
  umbrella: {
    clips: ['chai'],
    loop: true,
    fade: 0.4,
    props: [['umbrella', 'handR', [0, 0, 0], [0, 0, 0]]]
  },
  paper: { clips: ['paper'], loop: true, fade: 0.4, props: [['paper', 'handR']] },
  knock: { clips: ['knock'], fade: 0.25 },
  push: { clips: ['push'], loop: true, fade: 0.3 },
  fix: { clips: ['fix'], loop: true, fade: 0.4, props: [['hammer', 'handR']] },
  cuffed: { clips: ['cuffed'], loop: true, fade: 0.3, props: [['cuffs', 'handR']] },
  cuff: { clips: ['cuff'], fade: 0.2 },
  bitten: { clips: ['bitten'], loop: true, fade: 0.15, violent: true },
  shakeOff: { clips: ['shakeOff'], fade: 0.12, violent: true },

  // Moves of the hero.
  vault: { clips: ['vault'], fade: 0.1 },
  ladder: { clips: ['ladder'], loop: true, fade: 0.2 },
  dive: { clips: ['dive'], fade: 0.12, holds: true },
  tread: { clips: ['tread'], loop: true, fade: 0.4 },
  // In front of a vehicle: a flinch that holds, and a headlong dive that ends on the ground.
  startle: { clips: ['startle'], fade: 0.08, holds: true },
  dodge: { clips: ['dodge'], fade: 0.06, holds: true },
  // Under fire: a drop into a crouch that cower goes on from, the way back up, and a tremble on both feet.
  duck: { clips: ['duck'], fade: 0.08, holds: true, violent: true },
  unduck: { clips: ['unduck'], fade: 0.15 },
  fright: { clips: ['fright'], loop: true, fade: 0.15, violent: true },
  // After a fall: a hand brushes the clothes.
  dust: { clips: ['_dust'], fade: 0.3 },
  // Trade: nail (hammering at a bench), haggle (counting out money), quarrel, ponder, refuse.
  nail: { clips: ['nail'], loop: true, fade: 0.35, props: [['hammer', 'handR']] },
  haggle: { clips: ['buy', 'pay'], fade: 0.35 },
  quarrel: { clips: ['row'], loop: true, fade: 0.35, speaks: true },
  ponder: { clips: ['ponder'], loop: true, fade: 0.4 },
  refuse: { clips: ['deny'], fade: 0.3 },
  nod: { clips: ['_nod'], fade: 0.3 },
  // On the ground with the knees up, the root on the surface.
  sitKnees: { clips: ['sitKnees'], loop: true, fade: 0.45 },
  // On someone who lies on the ground.
  stomp: { clips: ['stomp', 'kickLow'], fade: 0.06, contact: 0.27, violent: true },
  beatDown: { clips: ['beatDown'], fade: 0.06, contact: 0.25, violent: true },
  die: { clips: ['die'], fade: 0.12, violent: true, holds: true }
}

/** Resolves a clip name for a body. Children borrow the adult clips. */
export const clipFor = (name: string, sex: Sex) =>
  name[0] === '_' ? (sex === 'm' || sex === 'b' ? 'm' : 'f') + name : name
