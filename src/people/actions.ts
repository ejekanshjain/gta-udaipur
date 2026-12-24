import type { Sex } from './clips'

export type Move = 'walk' | 'run' | 'sprint'
export type Action =
  | 'punchL'
  | 'punchR'
  | 'kick'
  | 'swing'
  | 'aim'
  | 'shoot'
  | 'reload'
  | 'hit'
  | 'jump'
  | 'fall'
  | 'land'
  | 'climb'
  | 'roll'
  | 'talk'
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
}

export const ACTIONS: Record<Action, ActionInfo> = {
  punchL: { clips: ['punchL'], fade: 0.05, contact: 0.17, violent: true },
  punchR: { clips: ['punchR'], fade: 0.05, contact: 0.18, violent: true },
  kick: { clips: ['kick'], fade: 0.06, contact: 0.22, violent: true },
  swing: { clips: ['swing'], fade: 0.06, contact: 0.21, violent: true },
  aim: { clips: ['aim'], loop: true, fade: 0.14, violent: true },
  shoot: { clips: ['shoot'], rate: 1.6, fade: 0.03, violent: true },
  reload: { clips: ['reload'], fade: 0.15, violent: true },
  hit: { clips: ['hit', 'hit2'], fade: 0.05, violent: true },
  jump: { clips: ['jump'], fade: 0.07, holds: true },
  fall: { clips: ['fall'], loop: true, fade: 0.25 },
  land: { clips: ['land'], rate: 1.4, fade: 0.07 },
  climb: { clips: ['climb'], fade: 0.08, holds: true },
  roll: { clips: ['roll'], rate: 1.35, fade: 0.08, violent: true },
  talk: { clips: ['_talk', '_talk2', '_listen'], loop: true, fade: 0.4, speaks: true },
  argue: { clips: ['argue'], loop: true, fade: 0.35, speaks: true },
  laugh: { clips: ['laugh'], loop: true, fade: 0.35, speaks: true },
  phone: { clips: ['_phone'], loop: true, fade: 0.4, speaks: true },
  text: { clips: ['_text'], loop: true, fade: 0.4 },
  wave: { clips: ['wave'], fade: 0.25 },
  clap: { clips: ['_clap'], loop: true, fade: 0.3 },
  cheer: { clips: ['cheer'], loop: true, fade: 0.3 },
  dance: { clips: ['_dance', 'dance2'], loop: true, fade: 0.4 },
  sit: { clips: ['_sit'], loop: true, fade: 0.35 },
  drive: { clips: ['drive'], loop: true, fade: 0.3 },
  ride: { clips: ['drive'], loop: true, fade: 0.3 },
  enterCar: { clips: ['enter'], rate: 1.3, fade: 0.15, holds: true },
  cower: { clips: ['_cower'], loop: true, fade: 0.25, violent: true },
  handsUp: { clips: ['_handsUp'], loop: true, fade: 0.25, violent: true },
  swim: { clips: ['swim'], loop: true, fade: 0.3 },
  namaste: { clips: ['_namaste'], fade: 0.25 },
  work: { clips: ['work'], loop: true, fade: 0.35 },
  photo: { clips: ['photo'], fade: 0.3 },
  eat: { clips: ['chai'], loop: true, rate: 1.3, fade: 0.3 },
  shrug: { clips: ['shrug'], fade: 0.25 },
  take: { clips: ['pickup'], fade: 0.2 },
  die: { clips: ['die'], fade: 0.12, violent: true, holds: true }
}

/** Resolves a clip name for a body. Children borrow the adult clips. */
export const clipFor = (name: string, sex: Sex) =>
  name[0] === '_' ? (sex === 'm' || sex === 'b' ? 'm' : 'f') + name : name
