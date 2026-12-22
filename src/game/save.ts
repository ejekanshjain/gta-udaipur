import { defaults, type HeroId, type Settings, type WeaponId } from './store'

const KEY = 'gta-udaipur-save'
const PREFS = 'gta-udaipur-settings'
const HINTS = 'gta-udaipur-hints'

export interface Save {
  version: 1
  hero: HeroId
  x: number
  z: number
  heading: number
  hour: number
  money: number
  done: string[]
  photos: string[]
  weapons: [WeaponId, number][]
  stats: Record<string, number>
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

const num = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? v : or)
const texts = (v: unknown) =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []

/** Reads the saved game, repairing anything missing or malformed. Returns null when there is none. */
export function loadSave(): Save | null {
  const s = read(KEY) as Partial<Save> | null
  if (!s || s.version !== 1) return null
  const stats: Record<string, number> = {}
  for (const [k, v] of Object.entries(s.stats ?? {})) stats[k] = num(v, 0)
  return {
    version: 1,
    hero: s.hero === 'meera' ? 'meera' : 'veer',
    x: num(s.x, 0),
    z: num(s.z, 0),
    heading: num(s.heading, 0),
    hour: num(s.hour, 9) % 24,
    money: Math.max(0, num(s.money, 0)),
    done: texts(s.done),
    photos: texts(s.photos),
    weapons: Array.isArray(s.weapons)
      ? s.weapons
          .filter(w => Array.isArray(w) && typeof w[0] === 'string')
          .map(w => [w[0], num(w[1], 0)])
      : [],
    stats
  }
}

export const storeSave = (s: Save) => write(KEY, s)

export function loadSettings(): Settings {
  const s = read(PREFS) as Partial<Settings> | null
  if (!s) return defaults
  const out: Settings = { ...defaults }
  for (const k of Object.keys(defaults) as (keyof Settings)[])
    if (typeof s[k] === typeof defaults[k]) Object.assign(out, { [k]: s[k] })
  if (!['low', 'medium', 'high'].includes(out.quality)) out.quality = defaults.quality
  return out
}

/** Control hints this player has already seen. */
export const loadHints = () => texts(read(HINTS))
export const storeHints = (ids: string[]) => write(HINTS, ids)

export const storeSettings = (s: Settings) => write(PREFS, s)
