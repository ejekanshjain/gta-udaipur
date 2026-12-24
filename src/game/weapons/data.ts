import type { SoundId } from '../../audio'

/** The slots of the weapon wheel, clockwise from the top. */
export const CLASSES = [
  'melee',
  'handgun',
  'smg',
  'shotgun',
  'rifle',
  'sniper',
  'thrown',
  'heavy'
] as const
export type WeaponClass = (typeof CLASSES)[number]

export const ATTACHMENTS = ['suppressor', 'sight', 'extended'] as const
export type Attachment = (typeof ATTACHMENTS)[number]
export const PAINTS = ['plain', 'gold', 'rani', 'mewar', 'truck'] as const
export type Paint = (typeof PAINTS)[number]

/** How the hands reload a gun, which also decides what moves on it. A belt feeds itself. */
export type Action = 'slide' | 'magazine' | 'cylinder' | 'break' | 'pump' | 'bolt' | 'tube' | 'belt'

export interface WeaponSpec {
  name: string
  hindi: string
  /** One line for the shop counter. */
  about: string
  class: WeaponClass
  /** Health points for one hit to the chest, or for one pellet. */
  damage: number
  /** Metres. */
  range: number
  /** Seconds between attacks. */
  gap: number
  /** Rounds a full gun holds. 0 for melee, 1 for thrown things. */
  clip: number
  /** Rounds you can carry besides the loaded ones. */
  most: number
  /** Half angle of the cone in radians while aiming and standing still. */
  spread: number
  /** Radians each shot adds to the cone, and the most it can add. */
  bloom: number
  loose: number
  pellets: number
  auto: boolean
  sound: SoundId
  /** Playback rate of the sound, so guns that share a recording differ. */
  pitch: number
  /** Camera climb per shot in radians, and how far it wanders sideways. */
  climb: number
  sway: number
  /** How hard the arms, camera, and controller jolt, 0 to 1. */
  kick: number
  /** Share of full damage left at the end of the range. */
  far: number
  /** Metres a second. Only slow projectiles and long shots drop. 0 lands at once. */
  speed: number
  /** Field of view while aiming. */
  zoom: number
  scope: boolean
  action: Action | null
  /** Seconds for a full reload, or for one round when loads is 1. */
  reload: number
  /** Rounds put in by one reload move. */
  loads: number
  fits: Attachment[]
  /** Rupees. 0 is not for sale. ammo buys one box of `box` rounds. */
  price: number
  ammo: number
  box: number
  /** Story missions you must pass before the shop shows it to you. */
  after: number
  /** Can be fired with one hand, from a vehicle seat. */
  oneHanded: boolean
}

const BASE: WeaponSpec = {
  name: '',
  hindi: '',
  about: '',
  class: 'melee',
  damage: 10,
  range: 1.5,
  gap: 0.42,
  clip: 0,
  most: 0,
  spread: 0,
  bloom: 0,
  loose: 0,
  pellets: 1,
  auto: false,
  sound: 'whoosh',
  pitch: 1,
  climb: 0,
  sway: 0,
  kick: 0,
  far: 1,
  speed: 0,
  zoom: 44,
  scope: false,
  action: null,
  reload: 0,
  loads: 99,
  fits: [],
  price: 0,
  ammo: 0,
  box: 0,
  after: 0,
  oneHanded: false
}
const of = (s: Partial<WeaponSpec>): WeaponSpec => ({ ...BASE, ...s })

export const WEAPONS = {
  fists: of({
    name: 'Fists',
    hindi: 'मुक्के',
    about: 'Free, and always with you.',
    damage: 14
  }),
  lathi: of({
    name: 'Lathi',
    hindi: 'लाठी',
    about: 'Oiled bamboo with an iron cap. The constables swear by it.',
    damage: 34,
    range: 2.1,
    gap: 0.7,
    price: 150
  }),
  bat: of({
    name: 'Cricket Bat',
    hindi: 'बल्ला',
    about: 'Kashmir willow. Gully rules apply.',
    damage: 40,
    range: 1.8,
    gap: 0.74,
    price: 450
  }),
  hockey: of({
    name: 'Hockey Stick',
    hindi: 'हॉकी',
    about: 'The national game, played without a ball.',
    damage: 36,
    range: 1.9,
    gap: 0.64,
    price: 380
  }),
  khukri: of({
    name: 'Khukri',
    hindi: 'खुखरी',
    about: 'Short, curved, and quick.',
    damage: 46,
    range: 1.6,
    gap: 0.48,
    price: 900
  }),
  talwar: of({
    name: 'Talwar',
    hindi: 'तलवार',
    about: 'A Mewar blade from somebody’s wedding. Still sharp.',
    damage: 72,
    range: 2,
    gap: 0.66,
    price: 5200,
    after: 3
  }),

  pistol: of({
    name: '9 mm Pistol',
    hindi: 'पिस्तौल',
    about: 'Steady, common, and easy to feed.',
    class: 'handgun',
    damage: 26,
    range: 90,
    gap: 0.17,
    clip: 13,
    most: 180,
    spread: 0.006,
    bloom: 0.006,
    loose: 0.03,
    sound: 'pistol',
    climb: 0.014,
    sway: 0.006,
    kick: 0.16,
    far: 0.45,
    action: 'slide',
    reload: 1.45,
    fits: ['suppressor', 'sight', 'extended'],
    price: 1200,
    ammo: 180,
    box: 39,
    oneHanded: true
  }),
  revolver: of({
    name: 'Service Revolver',
    hindi: 'रिवॉल्वर',
    about: 'Six heavy rounds. The old inspector’s favourite.',
    class: 'handgun',
    damage: 58,
    range: 95,
    gap: 0.42,
    clip: 6,
    most: 90,
    spread: 0.004,
    bloom: 0.016,
    loose: 0.04,
    sound: 'revolver',
    climb: 0.034,
    sway: 0.009,
    kick: 0.3,
    far: 0.55,
    action: 'cylinder',
    reload: 2.1,
    price: 2600,
    ammo: 260,
    box: 18,
    after: 2,
    oneHanded: true
  }),
  katta: of({
    name: 'Desi Katta',
    hindi: 'देसी कट्टा',
    about: 'One shot, made from a steering pipe. Stand clear of both ends.',
    class: 'handgun',
    damage: 78,
    range: 32,
    gap: 0.5,
    clip: 1,
    most: 40,
    spread: 0.024,
    bloom: 0.02,
    loose: 0.04,
    sound: 'katta',
    climb: 0.055,
    sway: 0.02,
    kick: 0.42,
    far: 0.25,
    action: 'break',
    reload: 1.5,
    price: 300,
    ammo: 90,
    box: 10,
    oneHanded: true
  }),

  smg: of({
    name: 'Sterling Carbine',
    hindi: 'कार्बाइन',
    about: 'Side magazine and a mad rattle. Police stores lost a few.',
    class: 'smg',
    damage: 17,
    range: 80,
    gap: 0.095,
    clip: 34,
    most: 340,
    spread: 0.012,
    bloom: 0.0035,
    loose: 0.036,
    auto: true,
    sound: 'smg',
    climb: 0.0055,
    sway: 0.006,
    kick: 0.11,
    far: 0.4,
    action: 'magazine',
    reload: 1.9,
    fits: ['suppressor', 'sight', 'extended'],
    price: 4200,
    ammo: 320,
    box: 102,
    after: 4,
    oneHanded: true
  }),

  dunali: of({
    name: 'Dunali',
    hindi: 'दुनाली',
    about: 'Two barrels, two opinions. For farms, weddings, and arguments.',
    class: 'shotgun',
    damage: 17,
    range: 30,
    gap: 0.26,
    clip: 2,
    most: 60,
    spread: 0.062,
    bloom: 0.02,
    loose: 0.03,
    pellets: 9,
    sound: 'shotgunDouble',
    pitch: 0.92,
    climb: 0.062,
    sway: 0.016,
    kick: 0.5,
    far: 0.2,
    action: 'break',
    reload: 2.1,
    price: 2400,
    ammo: 240,
    box: 20,
    after: 2
  }),
  shotgun: of({
    name: 'Pump Shotgun',
    hindi: 'पंप बंदूक',
    about: 'Six in the tube and a sound that ends most discussions.',
    class: 'shotgun',
    damage: 13,
    range: 36,
    gap: 0.88,
    clip: 6,
    most: 80,
    spread: 0.05,
    bloom: 0.012,
    loose: 0.02,
    pellets: 9,
    sound: 'shotgun',
    climb: 0.05,
    sway: 0.012,
    kick: 0.42,
    far: 0.25,
    action: 'tube',
    reload: 0.52,
    loads: 1,
    fits: ['suppressor', 'sight', 'extended'],
    price: 3600,
    ammo: 260,
    box: 24,
    after: 4
  }),

  rifle: of({
    name: 'Desi Assault Rifle',
    hindi: 'असॉल्ट राइफ़ल',
    about: 'Long, black, and reliable enough. Somebody will miss it.',
    class: 'rifle',
    damage: 29,
    range: 190,
    gap: 0.095,
    clip: 20,
    most: 300,
    spread: 0.005,
    bloom: 0.0035,
    loose: 0.03,
    auto: true,
    sound: 'rifle',
    climb: 0.0075,
    sway: 0.0045,
    kick: 0.17,
    far: 0.65,
    zoom: 38,
    action: 'magazine',
    reload: 2.2,
    fits: ['suppressor', 'sight', 'extended'],
    price: 9500,
    ammo: 520,
    box: 80,
    after: 6
  }),
  threenot: of({
    name: 'Point 303',
    hindi: 'थ्री नॉट थ्री',
    about: 'Bolt action, older than the constable who carried it.',
    class: 'rifle',
    damage: 92,
    range: 280,
    gap: 1.15,
    clip: 10,
    most: 90,
    spread: 0.0016,
    bloom: 0.012,
    loose: 0.02,
    sound: 'boltRifle',
    climb: 0.045,
    sway: 0.008,
    kick: 0.4,
    far: 0.8,
    speed: 740,
    zoom: 34,
    action: 'bolt',
    reload: 2.6,
    price: 4800,
    ammo: 300,
    box: 20,
    after: 3
  }),

  hunter: of({
    name: 'Shikari Rifle',
    hindi: 'शिकारी राइफ़ल',
    about: 'A royal hunting rifle with a long scope. Paper targets only, says the plaque.',
    class: 'sniper',
    damage: 130,
    range: 520,
    gap: 1.35,
    clip: 5,
    most: 45,
    spread: 0.0004,
    bloom: 0.01,
    loose: 0.02,
    sound: 'sniper',
    climb: 0.05,
    sway: 0.01,
    kick: 0.46,
    far: 0.9,
    speed: 820,
    zoom: 11,
    scope: true,
    action: 'bolt',
    reload: 2.8,
    fits: ['suppressor', 'extended'],
    price: 14500,
    ammo: 480,
    box: 15,
    after: 7
  }),

  stone: of({
    name: 'Stone',
    hindi: 'पत्थर',
    about: 'Pick one up anywhere.',
    class: 'thrown',
    damage: 22,
    range: 40,
    gap: 0.75,
    clip: 1,
    most: 24,
    speed: 21,
    price: 10,
    ammo: 10,
    box: 6
  }),
  sutli: of({
    name: 'Sutli Bomb',
    hindi: 'सुतली बम',
    about: 'Green twine, short fuse. The neighbours complain every Diwali.',
    class: 'thrown',
    damage: 120,
    range: 40,
    gap: 0.95,
    clip: 1,
    most: 24,
    speed: 17,
    price: 220,
    ammo: 220,
    box: 5
  }),
  molotov: of({
    name: 'Molotov',
    hindi: 'पेट्रोल बम',
    about: 'A rum bottle with the wrong thing in it.',
    class: 'thrown',
    damage: 10,
    range: 40,
    gap: 0.95,
    clip: 1,
    most: 15,
    speed: 16,
    price: 350,
    ammo: 350,
    box: 3,
    after: 2
  }),
  smoke: of({
    name: 'Smoke Bomb',
    hindi: 'धुआँ बम',
    about: 'Colour smoke from the wedding shop. Hides you from the police.',
    class: 'thrown',
    damage: 0,
    range: 40,
    gap: 0.95,
    clip: 1,
    most: 15,
    speed: 17,
    price: 200,
    ammo: 200,
    box: 4
  }),

  rockets: of({
    name: 'Diwali Rack',
    hindi: 'रॉकेट बाण',
    about: 'Six sky rockets in a crate. Aim is a suggestion.',
    class: 'heavy',
    damage: 60,
    range: 160,
    gap: 0.32,
    clip: 6,
    most: 36,
    spread: 0.03,
    bloom: 0.012,
    loose: 0.05,
    sound: 'rocketAway',
    pitch: 1.3,
    climb: 0.012,
    sway: 0.01,
    kick: 0.2,
    speed: 42,
    action: 'tube',
    reload: 0.45,
    loads: 1,
    price: 6500,
    ammo: 600,
    box: 12,
    after: 4
  }),
  launcher: of({
    name: 'Rocket Launcher',
    hindi: 'रॉकेट लॉन्चर',
    about: 'Do not ask where Bheru found it.',
    class: 'heavy',
    damage: 240,
    range: 320,
    gap: 1.2,
    clip: 1,
    most: 12,
    spread: 0.003,
    bloom: 0.02,
    loose: 0.02,
    sound: 'rocketAway',
    pitch: 0.85,
    climb: 0.05,
    sway: 0.01,
    kick: 0.6,
    speed: 58,
    zoom: 36,
    action: 'tube',
    reload: 2.2,
    price: 32000,
    ammo: 1800,
    box: 2,
    after: 9
  }),
  // Each shot stands for two rounds, so 25 shots a second feel like 50. See minigun.ts.
  minigun: of({
    name: 'Minigun',
    hindi: 'मिनीगन',
    about: 'Six barrels, one opinion. Bring a strong back and a better alibi.',
    class: 'heavy',
    damage: 34,
    range: 170,
    gap: 0.04,
    clip: 200,
    most: 1800,
    spread: 0.013,
    auto: true,
    sound: 'minigunEnd',
    climb: 0.0024,
    sway: 0.0022,
    kick: 0.5,
    far: 0.5,
    zoom: 50,
    action: 'belt',
    reload: 0.1,
    price: 125000,
    ammo: 3600,
    box: 400,
    after: 9
  })
} satisfies Record<string, WeaponSpec>

export type WeaponId = keyof typeof WEAPONS
export const IDS = Object.keys(WEAPONS) as WeaponId[]
export const spec = (id: WeaponId): WeaponSpec => WEAPONS[id]

export const inClass = (c: WeaponClass) => IDS.filter(id => WEAPONS[id].class === c)
export const isMelee = (id: WeaponId) => WEAPONS[id].class === 'melee'
export const isThrown = (id: WeaponId) => WEAPONS[id].class === 'thrown'
/** Slows you down, and needs both hands and firm ground. */
export const isHuge = (id: WeaponId) => id === 'minigun'
/** Fires rounds, so it makes noise and counts as armed. */
export const isGun = (id: WeaponId) => !isMelee(id) && !isThrown(id)
export const isBlade = (id: WeaponId) => id === 'talwar' || id === 'khukri'

/** One weapon you may own: what is loaded, what you carry, and what is fitted. */
export interface Carried {
  owned: boolean
  clip: number
  spare: number
  fitted: Attachment[]
  paint: Paint
}

export const empty = (): Carried => ({
  owned: false,
  clip: 0,
  spare: 0,
  fitted: [],
  paint: 'plain'
})

export const clipOf = (id: WeaponId, fitted: readonly Attachment[]) => {
  const c = spec(id).clip
  return fitted.includes('extended') ? Math.round(c * (id === 'smg' ? 1.5 : 1.6)) : c
}

/** Share of damage left after a distance: full for the first third of the range, then falling to `far`. */
export function falloff(s: { range: number; far: number }, d: number) {
  const k = Math.min(1, Math.max(0, d / s.range - 0.33) / 0.67)
  return 1 - (1 - s.far) * k
}

export type Zone = 'head' | 'chest' | 'gut' | 'arm' | 'leg'

/** Body zone from the height of a hit and its distance from the centre line, both as shares of body height. */
export function zoneAt(height: number, side: number): Zone {
  if (height > 0.86) return 'head'
  if (height < 0.47) return 'leg'
  if (side > 0.105) return 'arm'
  return height > 0.66 ? 'chest' : 'gut'
}

export const ZONE_DAMAGE: Record<Zone, number> = {
  head: 3.6,
  chest: 1.1,
  gut: 0.95,
  arm: 0.6,
  leg: 0.65
}

/** Metres that a round fired level falls over a distance. Rounds with no speed never fall. */
export const drop = (speed: number, d: number) =>
  speed && d > 60 ? 0.5 * 9.81 * ((d - 60) / speed) ** 2 : 0

/** What the save holds for each weapon. */
export type SavedWeapon = [id: WeaponId, rounds: number, fitted?: Attachment[], paint?: Paint]

const known = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (list as readonly string[]).includes(v)

/** Reads weapons from any version of the save. Unknown weapons and broken entries are left out. */
export function readWeapons(v: unknown): SavedWeapon[] {
  if (!Array.isArray(v)) return []
  const out: SavedWeapon[] = []
  for (const w of v) {
    if (!Array.isArray(w) || !known(IDS, w[0]) || w[0] === 'fists') continue
    const id = w[0]
    const s = spec(id)
    const n = typeof w[1] === 'number' && Number.isFinite(w[1]) ? Math.floor(w[1]) : 0
    const fitted = Array.isArray(w[2]) ? s.fits.filter(a => (w[2] as unknown[]).includes(a)) : []
    const rounds = Math.max(0, Math.min(s.most + clipOf(id, fitted), n))
    if (out.some(o => o[0] === id)) continue
    out.push([id, rounds, fitted, known(PAINTS, w[3]) ? w[3] : 'plain'])
  }
  return out
}
