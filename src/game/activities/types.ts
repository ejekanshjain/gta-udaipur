import type { Script } from '../missions/script'

export type Medal = 'gold' | 'silver' | 'bronze'
/** Drives the icon on the maps and the colour of the marker. */
export type Kind = 'race' | 'stunt' | 'job' | 'game' | 'ride' | 'fight'
/** How a score is counted: races and trials want a low one, everything else a high one. */
export type Unit = 'time' | 'place' | 'points' | 'metres' | 'speed' | 'rupees'

/** Something to do that starts at a marker, ends with a card, and keeps your best score. */
export interface Activity {
  id: string
  kind: Kind
  title: string
  hindi: string
  /** One or two sentences on the start card. */
  brief: string
  x: number
  z: number
  /** Heading you face at the start. */
  heading?: number
  /** Height just above the floor to stand on, for markers on roofs. */
  y?: number
  unit: Unit
  /** The scores that earn gold, silver, and bronze. */
  medals: readonly [number, number, number]
  /** What gold pays the first time. Silver pays 60 percent and bronze 35 percent. */
  reward: number
  /** Whether you may bet money on yourself. */
  bets?: boolean
  /** Rides that only take you somewhere pay nothing and keep no score. */
  plain?: boolean
  /** Control hints on the start card: action, key. */
  keys: readonly (readonly [action: string, key: string])[]
  /** Loads the code and runs it. Resolves with the score. */
  run: (m: Script, a: Activity) => Promise<Outcome>
}

export interface Outcome {
  score: number
  /** Rows on the result card. */
  lines?: [label: string, value: string][]
  /** Money earned on the way, already paid. */
  earned?: number
}

/** The start card. */
export interface StartCard {
  id: string
  kind: Kind
  title: string
  hindi: string
  brief: string
  medals: [Medal, string][]
  best: string
  medal: Medal | null
  bets: number[]
  keys: readonly (readonly [action: string, key: string])[]
}

/** The result card. */
export interface ResultCard {
  title: string
  medal: Medal | null
  /** Why it ended early, or empty when it ran to the end. */
  failed: string
  score: string
  record: boolean
  best: string
  pay: number
  lines: [string, string][]
}

/** One row of the completion page. */
export interface ActivityRow {
  id: string
  kind: Kind
  title: string
  brief: string
  medal: Medal | null
  best: string
  done: boolean
  x: number
  z: number
}

/** Progress through one group of things to do. */
export interface Tally {
  name: string
  done: number
  of: number
}

/** What the overlay shows while an activity runs. Change it rarely. Fast values go through `live`. */
export interface PlayHud {
  /** A large figure, such as your place in a race. */
  big?: { value: string; small: string }
  /** Whether the running clock shows. */
  clock?: boolean
  rows?: [label: string, value: string][]
  /** A bar that reads `live.meter`. band is the good stretch, from 0 to 1. */
  meter?: { label: string; band?: readonly [number, number] }
  /** A vertical power or timing bar works the same way. */
  keys?: readonly (readonly [action: string, key: string])[]
}

/** Values that change every frame. The overlay reads them without a React update. */
export const live = { clock: 0, meter: 0, mark: 0 }
