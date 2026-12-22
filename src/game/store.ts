import { useSyncExternalStore } from 'react'

export type Screen =
  | 'loading'
  | 'title'
  | 'play'
  | 'pause'
  | 'map'
  | 'phone'
  | 'wasted'
  | 'busted'
  | 'passed'
  | 'failed'
export type HeroId = 'veer' | 'meera'
export type WeaponId = 'fists' | 'lathi' | 'pistol' | 'smg' | 'shotgun'

export interface Blip {
  id: string
  x: number
  z: number
  /** Drives the icon and colour on both maps. */
  kind:
    | 'mission'
    | 'objective'
    | 'enemy'
    | 'police'
    | 'shop'
    | 'garage'
    | 'hospital'
    | 'fuel'
    | 'taxi'
    | 'race'
    | 'home'
    | 'waypoint'
    | 'friend'
    | 'airport'
    | 'photo'
  label: string
  /** Shown at the edge of the minimap when out of range. */
  pinned?: boolean
}

/** Everything the interface shows. The game writes it, and React reads it. */
export interface GameState {
  screen: Screen
  loading: { label: string; done: number }
  hero: HeroId
  /** 0 to 1. */
  health: number
  armour: number
  stamina: number
  money: number
  /** 0 to 5 stars. */
  wanted: number
  /** True while police have lost sight of you and the stars are about to clear. */
  evading: boolean
  weapon: WeaponId
  weapons: { id: WeaponId; clip: number; spare: number }[]
  wheelOpen: boolean
  aiming: boolean
  /** Clock as minutes since midnight. */
  clock: number
  /** Your position and facing in radians, clockwise from north. */
  me: { x: number; z: number; heading: number }
  /** Camera facing in radians, clockwise from north. The minimap turns with it. */
  view: number
  vehicle: {
    name: string
    speed: number
    gear: string
    damage: number
    station: string
    altitude?: number
  } | null
  /** Area and street under you. Shown briefly when either changes. */
  place: { street: string; area: string }
  objective: string
  /** Seconds left, or null when a mission has no limit. */
  timer: number | null
  counter: { label: string; value: number; of: number } | null
  subtitle: { who: string; text: string } | null
  /** A key hint such as "Press F to get in". {key} parts become key caps. */
  prompt: string
  /** Short message in the corner. id changes for each new one. */
  notice: { id: number; title: string; text: string; tone: 'info' | 'good' | 'bad' } | null
  mission: { title: string; result?: string; reward?: number; stats?: [string, string][] } | null
  blips: Blip[]
  waypoint: { x: number; z: number } | null
  /** Flat x, z list of the driving route to the objective or waypoint. */
  route: Float32Array | null
  fps: number
}

export interface Settings {
  quality: 'low' | 'medium' | 'high'
  sensitivity: number
  invertY: boolean
  master: number
  music: number
  effects: number
  showFps: boolean
  subtitles: boolean
}

const initial: GameState = {
  screen: 'loading',
  loading: { label: '', done: 0 },
  hero: 'veer',
  health: 1,
  armour: 0,
  stamina: 1,
  money: 0,
  wanted: 0,
  evading: false,
  weapon: 'fists',
  weapons: [{ id: 'fists', clip: 0, spare: 0 }],
  wheelOpen: false,
  aiming: false,
  clock: 16 * 60,
  me: { x: 0, z: 0, heading: 0 },
  view: 0,
  vehicle: null,
  place: { street: '', area: '' },
  objective: '',
  timer: null,
  counter: null,
  subtitle: null,
  prompt: '',
  notice: null,
  mission: null,
  blips: [],
  waypoint: null,
  route: null,
  fps: 0
}

/** What the interface can ask the game to do. */
export type Command =
  | { do: 'start'; fresh: boolean }
  | { do: 'resume' }
  | { do: 'pause' }
  | { do: 'openMap' }
  | { do: 'quit' }
  | { do: 'retry' }
  | { do: 'continue' }
  | { do: 'waypoint'; x: number; z: number }
  | { do: 'clearWaypoint' }
  | { do: 'startMission'; id: string }
  | { do: 'callTaxi'; x: number; z: number }
  | { do: 'pickWeapon'; id: WeaponId }
  | { do: 'settings'; settings: Settings }

/** A tiny external store. Fields change often, so components subscribe to one slice each. */
class Store {
  state = initial
  private readonly subs = new Set<() => void>()
  /** The game installs its handler here. */
  send: (c: Command) => void = () => {}

  set(p: Partial<GameState>) {
    let changed = false
    for (const k in p)
      if (!Object.is(p[k as keyof GameState], this.state[k as keyof GameState])) changed = true
    if (!changed) return
    this.state = { ...this.state, ...p }
    for (const f of this.subs) f()
  }

  subscribe = (f: () => void) => {
    this.subs.add(f)
    return () => this.subs.delete(f)
  }
}

export const store = new Store()

/** Reads one field. Return primitives or stable references from the selector. */
export function useGame<T>(pick: (s: GameState) => T) {
  return useSyncExternalStore(store.subscribe, () => pick(store.state))
}
