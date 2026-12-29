type Group = 'Hero' | 'Weapons' | 'Police' | 'World' | 'Time and Sky' | 'Vehicles' | 'Animals'

export interface Cheat {
  /** Typed during play. Letters only. Its first two letters never open a menu. */
  code: string
  name: string
  group: Group
  /** Stays on until you enter it again. */
  toggle?: boolean
}

const c = (group: Group, code: string, name: string, toggle = false): Cheat => ({
  code,
  name,
  group,
  toggle
})

export const CHEATS: readonly Cheat[] = [
  c('Hero', 'KHAMMAGHANI', 'Full Health and Armour'),
  c('Hero', 'RANAJI', 'Infinite Health', true),
  c('Hero', 'LANGOOR', 'Super Jump', true),
  c('Hero', 'BHAAGBHAAG', 'Fast Run', true),
  c('Hero', 'GHADIYAL', 'Fast Swim', true),
  c('Hero', 'LAMBOO', 'Giant Hero', true),
  c('Hero', 'CHOTU', 'Tiny Hero', true),
  c('Hero', 'DAARU', 'Drunk Camera', true),
  c('Hero', 'UDANKHATOLA', 'Skyfall'),
  c('Hero', 'LAKHPATI', '₹1,00,000'),
  c('Hero', 'CHALOCHALO', 'Go to Waypoint'),
  c('Hero', 'UDANCHHOO', 'Teleport from the Map', true),
  c('Weapons', 'AKHADA', 'Melee and Stones'),
  c('Weapons', 'SHASTRAGAAR', 'Every Gun'),
  c('Weapons', 'DIWALI', 'Bombs and Rockets'),
  c('Weapons', 'DHAAYDHAAY', 'Minigun'),
  c('Weapons', 'GOLGAPPA', 'Infinite Ammo', true),
  c('Weapons', 'DHAMAKA', 'Explosive Rounds', true),
  c('Weapons', 'AGNIBAAN', 'Fire Rounds', true),
  c('Weapons', 'GHOONSA', 'Explosive Punches', true),
  c('Police', 'CHORCHOR', 'Raise Wanted Level'),
  c('Police', 'CHAIPAANI', 'Clear Wanted Level'),
  c('Police', 'DAMAADJI', 'Never Wanted', true),
  c('World', 'DANGAL', 'Pedestrians Riot', true),
  c('World', 'BAARAAT', 'Everyone Dances', true),
  c('World', 'SARDARD', 'Big Heads', true),
  c('World', 'JAIPURROAD', 'Aggressive Drivers', true),
  c('World', 'UDTIGAADI', 'Flying Traffic', true),
  c('World', 'CHANDAMAMA', 'Low Gravity', true),
  c('World', 'AARAAMSE', 'Slow Motion', true),
  c('Time and Sky', 'JHATPAT', 'Fast Clock', true),
  c('Time and Sky', 'SUBAHSUBAH', 'Morning'),
  c('Time and Sky', 'SHAAMHOGAYI', 'Sunset'),
  c('Time and Sky', 'AADHIRAAT', 'Midnight'),
  c('Time and Sky', 'DHOOP', 'Clear Sky'),
  c('Time and Sky', 'BAADAL', 'Cloudy'),
  c('Time and Sky', 'KOHRA', 'Mist'),
  c('Time and Sky', 'DHUNDHLA', 'Haze'),
  c('Time and Sky', 'AANDHI', 'Dust Storm'),
  c('Time and Sky', 'RIMJHIM', 'Drizzle'),
  c('Time and Sky', 'SAAWAN', 'Monsoon Storm'),
  c('Vehicles', 'DHAANSU', 'Sports Car'),
  c('Vehicles', 'GADGADAHAT', 'Sirohi V8 Muscle Car'),
  c('Vehicles', 'SANSANI', 'Baaz Turbo Street Racer'),
  c('Vehicles', 'LAALBATTI', 'Old Government Car'),
  c('Vehicles', 'VIDHAYAK', 'Luxury SUV'),
  c('Vehicles', 'BICHHU', 'SUV'),
  c('Vehicles', 'DAROGA', 'Police Jeep'),
  c('Vehicles', 'BACHAO', 'Ambulance'),
  c('Vehicles', 'JUNGLEE', 'Thar'),
  c('Vehicles', 'DUGDUG', 'Bullet'),
  c('Vehicles', 'OYEAUTO', 'Auto'),
  c('Vehicles', 'KISAAN', 'Tractor'),
  c('Vehicles', 'BASDEKHO', 'Bus'),
  c('Vehicles', 'HORNPLEASE', 'Truck'),
  c('Vehicles', 'KHUDAI', 'Digger'),
  c('Vehicles', 'HAWAHAWAI', 'Helicopter'),
  c('Vehicles', 'HAWAIJAHAAZ', 'Plane'),
  c('Vehicles', 'NAAVWAALE', 'Speedboat'),
  c('Animals', 'OONTWAALA', 'Camel'),
  c('Animals', 'BHAINS', 'Buffalo'),
  c('Animals', 'GAAYJI', 'Cow'),
  c('Animals', 'CHETAKGHODA', 'Horse'),
  c('Animals', 'HAATHISAATHI', 'Elephant')
]

const BY_CODE = new Map(CHEATS.map(x => [x.code, x]))
export const byCode = (code: string) => BY_CODE.get(code.toUpperCase()) ?? null

/** The number to dial on the phone for a code, as spelled on a keypad. */
export const dial = (code: string) =>
  [...code].map(l => '22233344455566677778889999'[l.charCodeAt(0) - 65]).join('')
const BY_NUMBER = new Map(CHEATS.map(x => [dial(x.code), x]))
export const byNumber = (n: string) => BY_NUMBER.get(n.replace(/\D/g, '')) ?? null

/** Buttons a sequence may use, by gamepad index. None of them opens a menu on foot. */
export const PADS: [index: number, name: string][] = [
  [0, 'A'],
  [2, 'X'],
  [4, 'LB'],
  [5, 'RB'],
  [6, 'LT'],
  [7, 'RT'],
  [14, 'D-Left'],
  [15, 'D-Right']
]

/** Eight controller buttons for a code. The same code always gives the same buttons. */
export function buttonsFor(code: string) {
  let h = 2166136261
  for (const l of code) h = Math.imul(h ^ l.charCodeAt(0), 16777619) >>> 0
  const out: string[] = []
  for (let i = 0; i < 8; i++) {
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0
    out.push(PADS[(h >>> 9) % PADS.length][1])
  }
  return out
}
const BY_PAD = new Map(CHEATS.map(x => [buttonsFor(x.code).join(' '), x]))
export const byPad = (pressed: string[]) => BY_PAD.get(pressed.join(' ')) ?? null

/** Collects typed letters and says when they end in a code. */
export class CodeBuffer {
  private text = ''
  private at = 0

  /** Adds a letter. took is true when the letter belongs to a code already three letters in, so nothing else may use it. */
  type(letter: string, now: number): { cheat: Cheat | null; took: boolean } {
    // A pause starts over, so walking about never builds up a code.
    if (now - this.at > 1600) this.text = ''
    this.at = now
    this.text = (this.text + letter.toUpperCase()).slice(-16)
    for (let i = 0; i < this.text.length; i++) {
      const end = this.text.slice(i)
      const cheat = BY_CODE.get(end)
      if (cheat) {
        this.text = ''
        return { cheat, took: true }
      }
      if (end.length >= 3 && CHEATS.some(x => x.code.startsWith(end)))
        return { cheat: null, took: true }
    }
    return { cheat: null, took: false }
  }
}
