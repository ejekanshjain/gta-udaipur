import type { Script } from '../missions/script'

export type Medal = 'gold' | 'silver' | 'bronze'
/** Drives the icon on the maps and the colour of the marker. */
export type Kind = 'race' | 'stunt' | 'job' | 'game' | 'ride' | 'fight'
/** How a score is counted: races and trials want a low one, everything else a high one. */
export type Unit =
  | 'time'
  | 'place'
  | 'miss'
  | 'runs'
  | 'kites'
  | 'weight'
  | 'chips'
  | 'bouts'
  | 'waves'
  | 'points'
  | 'metres'
  | 'speed'
  | 'rupees'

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
  /** Set when you may bet on yourself: the score that wins, that in words, and how many times the money comes back. */
  bets?: readonly [score: number, text: string, times: number]
  /** Runs by itself when you pass through, with no marker or start card. */
  auto?: boolean
  /** Rides that only take you somewhere pay nothing and keep no score. */
  plain?: boolean
  /** Control hints on the start card: action, key. */
  keys: readonly (readonly [action: string, key: string])[]
  /**
   * Loads the code and runs it. Resolves with the score.
   * Work that goes on until you slip up calls keep after each success, so the score counts however it ends.
   */
  run: (m: Script, a: Activity, keep: (o: Outcome) => void) => Promise<Outcome>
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
  /** What wins the bet, such as "Come first". */
  wins: string
  times: number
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
  /** The figure that matters most, such as your place in a race, and its label. */
  big?: { value: string; small: string }
  /** Whether the running clock shows. */
  clock?: boolean
  rows?: [label: string, value: string][]
  /** A bar that reads `live.meter`. band is the good stretch, from 0 to 1. */
  meter?: { label: string; band?: readonly [number, number] }
  /** The card table of teen patti, which draws its own layout. */
  cards?: CardTable
  keys?: readonly (readonly [action: string, key: string])[]
}

/** Values that change every frame. The overlay reads them without a React update. */
export const live = { clock: 0, meter: 0, mark: 0 }

export interface CardPlayer {
  name: string
  chips: number
  seen: boolean
  packed: boolean
  turn: boolean
  said: string
  /** Face up, or null while hidden. */
  cards: number[] | null
}

export interface CardMove {
  id: string
  label: string
  cost: number
}

/** The mat during teen patti. */
export interface CardTable {
  pot: number
  deal: string
  players: CardPlayer[]
  /** Name of the hand you hold, once you have looked. */
  hand: string
  moves: CardMove[]
  pick: number
}
