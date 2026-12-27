import type { VehicleKind } from '../vehicles'
import { SPECS } from '../vehicles/specs'
import { defaults, type HeroId, type Settings } from './store'
import { readWeapons, type SavedWeapon } from './weapons/data'

const KEY = 'gta-udaipur-save'
const PREFS = 'gta-udaipur-settings'
const HINTS = 'gta-udaipur-hints'

export interface Save {
  version: 1
  hero: HeroId
  x: number
  /** Height of your feet, so a roof or terrace is still under you. Null in older saves. */
  y: number | null
  z: number
  heading: number
  /** 1 to 100. */
  health: number
  armour: number
  /** What you were driving. */
  ride: VehicleKind | null
  /** Its colour. Null in older saves. */
  rideColor: number | null
  hour: number
  money: number
  done: string[]
  photos: string[]
  weapons: SavedWeapon[]
  stats: Record<string, number>
  /** What each registered system stored, by its key. See Saves. */
  systems: Record<string, unknown>
}

const read = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    // Private windows can block storage, and a broken save must not stop the game.
    return null
  }
}

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

/** Reads a number from saved data, or falls back when it is missing or broken. */
export const num = (v: unknown, or: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : or
const within = (v: unknown, or: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, num(v, or)))
/** Reads a list of strings from saved data and drops everything else. */
export const texts = (v: unknown) =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []
/** Reads an object from saved data, or an empty one when it is missing or broken. */
export const fields = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}

/** One system's part of the save. */
export interface Saved {
  /** Returns plain JSON data to store. */
  write(): unknown
  /** Takes back stored data. It is undefined for a new game and for older saves, so start from scratch then. Never trust its shape. */
  read(data: unknown): void
}

/**
 * Lets each system keep its own progress in the save.
 * Call g.saves.add('races', { write, read }) once, in the system's constructor.
 */
export class Saves {
  private readonly systems = new Map<string, Saved>()
  private data: Record<string, unknown> = {}

  /** Registers a system and hands it what the loaded save holds under its key. */
  add(key: string, system: Saved) {
    if (this.systems.has(key)) throw new Error(`Save key "${key}" is already in use.`)
    this.systems.set(key, system)
    this.give(key, system)
  }

  /** Hands every system its data. Pass {} to start a new game. */
  restore(data: Record<string, unknown>) {
    this.data = data
    for (const [key, system] of this.systems) this.give(key, system)
  }

  /** Collects every system's data. Data of systems that no longer exist stays in the save. */
  collect() {
    const out = { ...this.data }
    for (const [key, system] of this.systems)
      try {
        out[key] = system.write()
      } catch (e) {
        console.error(`Saving "${key}" failed. The save keeps its previous data.`, e)
      }
    this.data = out
    return out
  }

  /** One broken system must not stop the others from loading. */
  private give(key: string, system: Saved) {
    try {
      system.read(this.data[key])
    } catch (e) {
      console.error(`Loading "${key}" failed. It starts from scratch.`, e)
      system.read(undefined)
    }
  }
}

/** Reads the saved game. Returns null when there is none. */
export const loadSave = () => repair(read(KEY))

/** Turns whatever was stored into a safe save, replacing anything missing or malformed. */
export function repair(raw: unknown): Save | null {
  const s = fields(raw) as Partial<Save>
  if (s.version !== 1) return null
  const stats: Record<string, number> = {}
  for (const [k, v] of Object.entries(fields(s.stats))) stats[k] = Math.max(0, num(v, 0))
  return {
    version: 1,
    hero: s.hero === 'meera' ? 'meera' : 'veer',
    x: num(s.x, 0),
    y: typeof s.y === 'number' ? num(s.y, 0) : null,
    z: num(s.z, 0),
    heading: num(s.heading, 0) % (Math.PI * 2),
    health: within(s.health, 100, 1, 100),
    armour: within(s.armour, 0, 0, 100),
    ride: typeof s.ride === 'string' && Object.hasOwn(SPECS, s.ride) ? s.ride : null,
    rideColor: typeof s.rideColor === 'number' ? within(s.rideColor, 0, 0, 0xffffff) : null,
    hour: within(s.hour, 9, 0, 23.99),
    money: Math.round(within(s.money, 0, 0, 1e12)),
    done: texts(s.done),
    photos: texts(s.photos),
    weapons: readWeapons(s.weapons),
    stats,
    systems: fields(s.systems)
  }
}

/** Stores the game. Returns false when the browser refuses, as it does when storage is full or blocked. */
export const storeSave = (s: Save) => write(KEY, s)

/** Calls back when another tab of this browser stores a game. */
export const watchSave = (changed: () => void) =>
  window.addEventListener('storage', e => {
    if (e.key === KEY) changed()
  })

export function loadSettings(): Settings {
  const s = read(PREFS) as Partial<Settings> | null
  if (!s) return defaults
  const out: Settings = { ...defaults }
  for (const k of Object.keys(defaults) as (keyof Settings)[]) {
    const or = defaults[k]
    if (typeof s[k] !== typeof or) continue
    // Every number is a slider from 0 to 1. Stored text can hold larger ones, such as 1e999.
    Object.assign(out, { [k]: typeof or === 'number' ? within(s[k], or, 0, 1) : s[k] })
  }
  if (!['low', 'medium', 'high'].includes(out.quality)) out.quality = defaults.quality
  if (!['off', 'some', 'all'].includes(out.commentary)) out.commentary = defaults.commentary
  return out
}

/** Control hints this player has already seen. */
export const loadHints = () => texts(read(HINTS))
export const storeHints = (ids: string[]) => write(HINTS, ids)

export const storeSettings = (s: Settings) => write(PREFS, s)
