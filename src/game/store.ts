import { useSyncExternalStore } from 'react'
import type { ActivityRow, PlayHud, ResultCard, StartCard, Tally } from './activities/types'
import type { Plan } from './missions/plan'
import type { Attachment, Paint, WeaponId } from './weapons/data'
import type { Order } from './weapons/shop'

export type Screen =
  | 'loading'
  | 'title'
  | 'play'
  | 'pause'
  | 'map'
  | 'phone'
  | 'desk'
  | 'switch'
  | 'shop'
  /** The robbery board. */
  | 'plan'
  | 'wasted'
  | 'busted'
  | 'passed'
  | 'failed'
  | 'activity'
  | 'result'
export type HeroId = 'veer' | 'meera'
export type { WeaponId }

export interface WeaponRow {
  id: WeaponId
  clip: number
  spare: number
  fitted: Attachment[]
  paint: Paint
}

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
    | 'clothes'
    | 'barber'
    | 'food'
    | 'business'
    | 'cash'
    | 'stunt'
    | 'job'
    | 'game'
    | 'ride'
    | 'fight'
    | 'event'
    | 'secret'
    | 'stable'
  label: string
  /** Shown at the edge of the minimap when out of range. */
  pinned?: boolean
}

/** One row in the mission list. */
export interface MissionInfo {
  id: string
  title: string
  /** Who gives the mission, such as "Kaka Bhanwar". */
  giver: string
  /** One or two sentences shown when the row is selected. */
  brief: string
  status: 'locked' | 'open' | 'active' | 'done'
  /** What to do well, and whether you ever have. Three make gold. */
  goals: { text: string; met: boolean }[]
  hero?: HeroId
  reward: number
  /** Where it starts. Lets the list set a waypoint. */
  x?: number
  z?: number
}

export interface Contact {
  id: string
  name: string
  /** What they do for you, such as "Fixes cars and flats". */
  role: string
  /** How close you are, from 0 to 100, or null for someone who is only business. */
  friend: number | null
  /** What you can ask of them now. off means the note says why not. */
  actions: { id: string; name: string; note: string; off: boolean }[]
}

export interface Message {
  id: number
  /** A contact id. */
  from: string
  text: string
  /** Minutes since midnight. */
  at: number
  read: boolean
}

/** What someone in the city wrote about you. */
export interface FeedPost {
  id: number
  who: string
  /** Which painted portrait they use. */
  face: number
  text: string
  /** Minutes since midnight, on which day. */
  at: number
  day: number
  likes: number
}

/** What the phone knows about everything you own. The game fills it when you open the phone. */
export interface Ledger {
  /** Rupees all open businesses pay each midnight. */
  income: number
  homes: {
    id: string
    name: string
    owned: boolean
    price: number
    parking: string
    x: number
    z: number
  }[]
  trades: {
    id: string
    name: string
    owned: boolean
    price: number
    income: number
    /** Days of stock left, out of how many. */
    stock: [number, number]
    trouble: boolean
    refill: number
    x: number
    z: number
  }[]
  rides: {
    id: number
    name: string
    plate: string
    where: string
    insured: boolean
    /** 0 to 1. */
    health: number
    towed: boolean
    x: number
    z: number
  }[]
  skills: { name: string; value: number; grows: string; gives: string }[]
}

/** One thing on a counter. */
export interface CounterRow {
  id: string
  name: string
  note: string
  /** Rupees, or null when nothing is for sale, such as a line of facts. */
  price: number | null
  /** True when you receive the price instead of paying it. */
  gain?: boolean
  /** What it is to you now. Leave it out for something you can buy. */
  state?: 'on' | 'owned' | 'locked'
  /** Colours to choose from, and the one shown. */
  swatches?: readonly string[]
  swatch?: number
  /** How far an upgrade has come, such as 2 of 4. */
  level?: [number, number]
}

/** A counter you stand at: a shop, a garage, a wardrobe, or a front door. */
export interface CounterView {
  title: string
  hindi: string
  /** Who talks to you. Leave it out when nobody is there. */
  keeper?: string
  /** Which painted portrait stands for them. */
  face?: number
  /** What they say now. */
  line: string
  tabs: readonly string[]
  tab: number
  rows: CounterRow[]
  /** The button text for things you can buy, such as "Buy" or "Eat". */
  verb: string
  /** Set when you can turn the hero or the vehicle on show. */
  turns?: boolean
}

/** Everything the interface shows. The game writes it, and React reads it. */
export interface GameState {
  screen: Screen
  /** failed says why loading stopped. The screen then offers to reload the page. */
  loading: { label: string; done: number; failed?: string }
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
  weapons: WeaponRow[]
  /** How far shots may stray, in radians. The crosshair opens with it. */
  spread: number
  /** How hot the barrels of a minigun are, 0 to 1, and whether it has stopped to cool. */
  heat: number
  overheated: boolean
  reloading: boolean
  /** Set when the reload button has nothing to do: the clip is full, or no rounds are left. */
  ammoFlash: { id: number; full: boolean } | null
  /** While you sneak: who could notice you, where they look as a heading, how far they see, and whether they see you. */
  watchers: { x: number; z: number; heading: number; reach: number; seen: boolean }[]
  /** True while you look through a scope. */
  scope: boolean
  /** Codes you know, codes that are on, and whether the menu shows them all. */
  cheats: { found: string[]; on: string[]; reveal: boolean; used: number }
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
    /** Set on an animal's back: breath left from 0 to 1, and the balance from -1 to 1 while it bucks. */
    mount?: { wind: number; sway: number | null }
  } | null
  /** Area and street under you. Shown briefly when either changes. */
  place: { street: string; area: string }
  objective: string
  /** Seconds left, or null when a mission has no limit. */
  timer: number | null
  counter: { label: string; value: number; of: number } | null
  subtitle: { who: string; text: string; en?: string } | null
  /** What the commentator says now. */
  joke: { id: number; text: string; en: string } | null
  /** The person in front of you and what you can do. at is the marked option. */
  talk: { who: string; options: { act: string; label: string }[]; at: number } | null
  /** What the radio says, in the host's words and in English. */
  radio: { who: string; text: string; en: string } | null
  /** What the robbery board starts from, and whether Munna owes you a favour. */
  plan: { plan: Plan; munna: boolean } | null
  /** Two answers to a story question. */
  choice: { text: string; options: [string, string] } | null
  /** A key hint such as "Press F to get in". {key} parts become key caps. */
  prompt: string
  /** Short message in the corner. id changes for each new one. */
  notice: { id: number; title: string; text: string; tone: 'info' | 'good' | 'bad' } | null
  /** Why you died or were arrested, for the end card. */
  lost: string
  mission: {
    title: string
    result?: string
    reward?: number
    stats?: [string, string][]
    /** Goals of the mission you passed, and whether you met them this time. */
    goals?: { text: string; met: boolean }[]
    /** True when a retry can start further on than the beginning. */
    checkpoint?: boolean
  } | null
  blips: Blip[]
  waypoint: { x: number; z: number } | null
  /** Flat x, z list of the driving route to the objective or waypoint. */
  route: Float32Array | null
  fps: number
  /** The values the menus show. The game loads them from the save and applies `settings` commands. */
  settings: Settings
  /** Whether the city stands behind the title. Before that, a picture of it does. */
  city: boolean
  /** Turns on Continue on the title screen. */
  hasSave: boolean
  missions: MissionInfo[]
  /** Label and value pairs for the Stats page, such as ["Distance driven", "212 km"]. */
  stats: [string, string][]
  contacts: Contact[]
  messages: Message[]
  /** Set on each hit you take. angle is the world bearing of the attacker, clockwise from north. */
  hurt: { id: number; angle: number } | null
  /** Set on each hit you land. Draws the crosshair hit marker. */
  hit: { id: number; kill: boolean } | null
  /** True while the hero switch key is held. */
  heroOpen: boolean
  /** True during a conversation: bars close in and the HUD hides. */
  cinema: boolean
  /** Money in the bank, which shops take by card. */
  bank: number
  feed: FeedPost[]
  ledger: Ledger | null
  /** The hero's ability: how full its meter is, and whether it runs now. */
  special: { charge: number; on: boolean }
  /** The flight between heroes: who you fly to, and which cut of the camera you are on. */
  switching: { to: HeroId; step: number } | null
  /** True while the picture fades to black, such as when you walk through a door or sleep. */
  dark: boolean
  /** The shop, garage, or front door you stand at. */
  desk: CounterView | null
  /** The start card of the activity you are looking at. */
  activity: StartCard | null
  result: ResultCard | null
  /** Overlay of the running activity. */
  play: PlayHud | null
  /** Large words in the middle of the picture. id changes for each new one. */
  banner: { id: number; text: string; small: string; tone: 'info' | 'good' | 'bad' } | null
  /** Rows and totals of the Activities page, sent when the pause menu opens. */
  activities: ActivityRow[]
  tallies: Tally[]
  /** True while an activity runs, so the pause menu can offer to leave it. */
  playing: boolean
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
  /** People may swear, mildly. */
  curses: boolean
  /** Funny commentary over play. */
  commentary: 'off' | 'some' | 'all'
  /** Small health bars over whoever you fight. */
  foeBars: boolean
  vibration: boolean
  /** How much crashes, rough roads, and shots shake the view, from 0 to 1. */
  shake: number
}

/** Price of a taxi ride in rupees, from metres as the crow flies. */
export const taxiFare = (metres: number) => Math.round(40 + metres * 0.02)

export const defaults: Settings = {
  quality: 'medium',
  sensitivity: 0.5,
  invertY: false,
  master: 0.8,
  music: 0.6,
  effects: 0.8,
  showFps: false,
  subtitles: true,
  curses: true,
  commentary: 'some',
  foeBars: true,
  vibration: true,
  shake: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 1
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
  weapons: [{ id: 'fists', clip: 0, spare: 0, fitted: [], paint: 'plain' }],
  spread: 0,
  heat: 0,
  overheated: false,
  reloading: false,
  ammoFlash: null,
  scope: false,
  watchers: [],
  cheats: { found: [], on: [], reveal: false, used: 0 },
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
  talk: null,
  joke: null,
  radio: null,
  plan: null,
  choice: null,
  prompt: '',
  notice: null,
  lost: '',
  mission: null,
  blips: [],
  waypoint: null,
  route: null,
  fps: 0,
  settings: defaults,
  city: false,
  hasSave: false,
  missions: [],
  stats: [],
  contacts: [],
  messages: [],
  hurt: null,
  hit: null,
  heroOpen: false,
  cinema: false,
  bank: 0,
  feed: [],
  ledger: null,
  special: { charge: 1, on: false },
  switching: null,
  dark: false,
  desk: null,
  activity: null,
  result: null,
  play: null,
  banner: null,
  activities: [],
  tallies: [],
  playing: false
}

/** What the interface can ask the game to do. */
export type Command =
  | { do: 'start'; fresh: boolean }
  | { do: 'resume' }
  | { do: 'pause' }
  | { do: 'openMap' }
  | { do: 'quit' }
  /** Tries the last mission again, from its last checkpoint unless fresh is set. */
  | { do: 'retry'; fresh?: boolean }
  | { do: 'leaveMission' }
  /** You locked in the robbery plan. */
  | { do: 'plan'; plan: Plan }
  /** You clicked an answer to a story question. */
  | { do: 'answer'; pick: 0 | 1 }
  | { do: 'continue' }
  | { do: 'waypoint'; x: number; z: number }
  | { do: 'clearWaypoint' }
  | { do: 'startMission'; id: string }
  | { do: 'callTaxi'; x: number; z: number }
  | { do: 'pickWeapon'; id: WeaponId }
  /** You paid for something at the weapon counter. */
  | { do: 'buy'; order: Order }
  /** You entered a cheat code or its phone number. */
  | { do: 'cheat'; code: string }
  /** You picked a place on the map with the teleport cheat on. */
  | { do: 'teleport'; x: number; z: number }
  | { do: 'revealCheats'; on: boolean }
  | { do: 'settings'; settings: Settings }
  | { do: 'switchHero'; id: HeroId }
  /** You asked a contact for something. */
  | { do: 'call'; id: string; action: string }
  /** You opened the messages from one contact. Mark them read. */
  | { do: 'readMessages'; from: string }
  /** You pressed the shutter in the phone camera. */
  | { do: 'photo' }
  /** From a phone app: have stock sent to a business, or a vehicle of yours brought to you. */
  | { do: 'ledger'; act: 'stock' | 'bring'; id: string }
  /** At a counter: change the tab, look at a thing, choose its colour, buy or use it, turn what is on show, or leave. */
  | { do: 'counter'; act: 'tab' | 'turn'; n: number }
  | { do: 'counter'; act: 'see' | 'pick'; id: string }
  | { do: 'counter'; act: 'swatch'; id: string; n: number }
  | { do: 'counter'; act: 'close' }
  /** A button on an activity card or in the pause menu. */
  | { do: 'activity'; act: 'start'; bet: number }
  | { do: 'activity'; act: 'close' | 'again' | 'leave' }
  /** A menu sound to play. */
  | { do: 'sound'; id: 'move' | 'ok' | 'back' | 'tab' | 'shutter' }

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

/** Shows that the game cannot go on and offers to reload the page, instead of a bar that never fills or a broken picture. */
export function loadFailed(e: unknown) {
  console.error('The game stopped.', e)
  const failed = e instanceof Error ? e.message : String(e)
  store.set({ screen: 'loading', loading: { ...store.state.loading, failed } })
}

/** Reads one field. Return primitives or stable references from the selector. */
export function useGame<T>(pick: (s: GameState) => T) {
  return useSyncExternalStore(store.subscribe, () => pick(store.state))
}
