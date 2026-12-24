import type { Bank } from './bank'
import type { Clip } from './mix'
import list from './sfx.json'

type Take = [pack: number, start: number, bytes: number, seconds: number]
const { packs, takes } = list as unknown as {
  packs: [name: string, version: string, bytes: number][]
  takes: Record<string, Take[]>
}

/**
 * Sounds that say more than the clips of effects.ogg: which recording they use, and the clip that plays until that
 * recording exists or has loaded. The clip also sets loudness and reach. The numbers are the speed and level of that
 * clip when it stands in, for sounds that are not much like it.
 */
export const FRESH = {
  shotgunDouble: ['gun_shotgun_double', 'shotgun'],
  silenced: ['gun_silenced', 'pistol', 1.7, 0.22],
  shotFar: ['gun_far', 'pistol'],
  bulletMetal: ['bullet_metal', 'crashSmall', 1.5, 0.35],
  bulletStone: ['bullet_stone', 'land', 1.7, 0.4],
  bulletEarth: ['bullet_dirt', 'land', 1.2, 0.35],
  bulletWood: ['bullet_wood', 'lathi', 1.5, 0.35],
  shellDrop: ['shell_drop', 'dryFire'],
  glassShop: ['glass_shop', 'glass'],
  glassLamp: ['glass_lamp', 'glass'],
  bodyEarth: ['body_earth', 'bodyFall'],
  carHit: ['body_car_hit', 'bodyFall'],
  punchBody: ['punch_body', 'punch'],
  kick: ['kick_body', 'punch'],
  slap: ['slap', 'punch'],
  block: ['block', 'punch', 1.3, 0.7],
  bladeHit: ['blade_hit', 'punch', 1.35, 1],
  batHit: ['bat_hit', 'lathi', 0.8, 1],
  bladeSwing: ['blade_swing', 'whoosh', 1.25, 1],
  stepRoad: ['step_road', 'step'],
  stepEarth: ['step_earth', 'step'],
  stepGrass: ['step_grass', 'step'],
  stepRun: ['step_run', 'step'],
  stepTin: ['step_tin', 'step', 0.8, 1],
  climbWall: ['climb_wall', 'jump'],
  doorTruckOpen: ['door_truck_open', 'doorOpen'],
  doorTruckClose: ['door_truck_close', 'doorClose'],
  doorJeepOpen: ['door_suv_open', 'doorOpen'],
  doorJeepClose: ['door_suv_close', 'doorClose'],
  doorLuxuryOpen: ['door_luxury_open', 'doorOpen'],
  doorLuxuryClose: ['door_luxury_close', 'doorClose'],
  doorBusOpen: ['door_bus_open', 'doorOpen'],
  doorBusClose: ['door_bus_close', 'doorClose'],
  doorWoodOpen: ['door_wood', 'doorOpen'],
  doorWoodClose: ['door_wood_close', 'doorClose'],
  startAuto: ['start_auto', 'starter'],
  startDiesel: ['start_diesel', 'starter', 0.85, 1],
  partFalls: ['part_falls', 'crashSmall'],
  crashMid: ['crash_mid', 'crash'],
  thunder: ['thunder', 'explosion', 0.55, 0.7],
  firecracker: ['firecracker', 'explosion', 1.6, 0.6],
  splashCar: ['splash_car', 'splash'],
  crowdPanic: ['crowd_panic', 'shout'],
  // Nothing we have comes close to these, so they stay silent until they are recorded.
  chaiGlass: ['chai_glass', 'glass', 1, 0],
  coppersmith: ['coppersmith', 'bell', 1, 0],
  silversmith: ['silversmith', 'bell', 1, 0],
  sewing: ['sewing_machine', 'bell', 1, 0],
  griddle: ['cook_tava', 'bell', 1, 0],
  chaiPour: ['chai_pour', 'glass', 1, 0],
  scale: ['scale_weights', 'bell', 1, 0],
  broom: ['broom', 'bell', 1, 0],
  cooker: ['pressure_cooker', 'bell', 1, 0],
  fingerWhistle: ['whistle_fingers', 'bark', 1, 0],
  swimStroke: ['swim_stroke', 'splash', 1.5, 0.15],
  explosionSmall: ['explosion_grenade', 'explosion', 1.15, 1],
  explosionFar: ['explosion_far', 'explosion', 0.8, 1],
  petrolCatches: ['fire_whoosh', 'whoosh', 0.45, 1],
  firework: ['firework_rocket', 'explosion', 1.6, 0.6],
  windscreen: ['glass_windscreen', 'glass'],
  bottle: ['glass_bottle', 'glass'],
  tyreBurst: ['tyre_burst', 'scrape', 1.8, 0.9],
  crashBike: ['crash_bike', 'crash'],
  crashCart: ['crash_cart', 'crash', 1, 0.7],
  airBrake: ['air_brake', 'scrape', 1, 0],
  reloadRifle: ['reload_rifle', 'reload'],
  reloadShell: ['reload_shell', 'reload', 1.4, 0.8],
  reloadPump: ['reload_pump', 'reload', 1.9, 0.5],
  reloadBolt: ['reload_bolt', 'reload', 1.9, 0.5],
  reloadRevolver: ['reload_revolver', 'reload'],
  gong: ['temple_gong', 'templeBell', 0.8, 0.8],
  clap: ['crowd_clap', 'cheer', 1, 0.6],
  cheerMen: ['crowd_cheer_men', 'cheer'],
  groan: ['crowd_groan', 'gasp'],
  kiteSnap: ['kite_snap', 'dryFire', 1, 0.5],
  bulletFlesh: ['bullet_flesh', 'punch', 1.4, 0.5],
  bulletBy: ['bullet_by', 'whoosh', 2.2, 1],
  firecrackers: ['firecracker_string', 'explosion', 1.8, 0.3],
  grab: ['cloth_grab', 'whoosh', 1.4, 1],
  swingHeavy: ['swing_heavy', 'whoosh', 0.85, 1],
  kickStart: ['kick_start', 'starter'],
  coins: ['coins', 'dryFire', 1, 0],
  transistor: ['transistor', 'bell', 1, 0],
  trainPass: ['train_pass', 'hornTruck', 1, 0],
  dogPack: ['dog_pack', 'bark'],
  langurBark: ['langur_bark', 'bark', 1, 0],
  gearShift: ['gear_shift', 'dryFire', 1, 0],
  oar: ['boat_oar', 'splash', 1, 0],
  shutterUp: ['shutter_up', 'doorOpen'],
  shutterDown: ['shutter_down', 'doorClose'],
  brakeSqueal: ['brake_squeal', 'scrape', 1, 0],
  bodyMetal: ['body_metal', 'crashSmall', 0.8, 0.5],
  suspension: ['suspension', 'land', 0.9, 0.6],
  horseBreath: ['horse_breath', 'whoosh', 1, 0]
} as const satisfies Record<
  string,
  readonly [recording: string, clip: Clip, speed?: number, level?: number]
>
export type Fresh = keyof typeof FRESH

/** Better recordings for clips that exist. The clip plays until one of these has loaded. */
const BETTER: Partial<Record<Clip, string>> = {
  pistol: 'gun_pistol',
  revolver: 'gun_revolver',
  katta: 'gun_katta',
  smg: 'gun_smg',
  shotgun: 'gun_shotgun_pump',
  rifle: 'gun_rifle',
  boltRifle: 'gun_bolt_rifle',
  sniper: 'gun_sniper',
  rocketAway: 'gun_rpg_launch',
  dryFire: 'gun_empty',
  reload: 'reload_magazine',
  explosion: 'explosion_car',
  glass: 'glass_window',
  punch: 'punch_face',
  lathi: 'lathi_hit',
  bodyFall: 'body_stone',
  step: 'step_stone',
  land: 'land_hard',
  doorOpen: 'door_car_open',
  doorClose: 'door_car_close',
  starter: 'start_car',
  crash: 'crash_heavy',
  crashSmall: 'crash_light',
  splash: 'splash_big',
  stepWater: 'step_wet',
  bell: 'cycle_bell',
  templeBell: 'temple_bell',
  conch: 'conch_long',
  cheer: 'crowd_cheer_mixed',
  gasp: 'crowd_gasp_mixed',
  moo: 'cow_moo',
  bark: 'dog_bark',
  peacock: 'peacock_call',
  pigeons: 'pigeons_fly',
  koel: 'koel_call',
  minigunStart: 'gun_minigun_start',
  minigunEnd: 'gun_minigun_stop'
}
/** The same for the calls of animals. */
const CALLS: Record<string, string> = {
  moo: 'cow_moo',
  low: 'buffalo_low',
  bleat: 'goat_bleat',
  bark: 'dog_bark',
  growl: 'dog_growl',
  yelp: 'dog_yelp',
  neigh: 'horse_neigh',
  bray: 'donkey_bray',
  camel: 'camel_groan',
  trumpet: 'elephant_trumpet',
  whoop: 'langur_whoop',
  grunt: 'pig_grunt',
  caw: 'crow_caw',
  peacock: 'peacock_call',
  meow: 'cat_meow',
  pigeons: 'pigeons_fly'
}

/** Recordings for loops, by the name the game calls them. */
const LOOPS = {
  minigun: 'gun_minigun',
  fire: 'fire_car',
  skid: 'skid_loop',
  rain: 'rain_street_loop',
  fry: 'cook_fry_loop',
  men: 'murmur_men_loop',
  women: 'murmur_women_loop',
  children: 'murmur_children_loop',
  water: 'lake_lap_loop',
  station: 'station_loop',
  room: 'shop_fan_loop',
  under: 'underwater_loop',
  kite: 'kite_flutter_loop',
  reel: 'kite_reel_loop',
  motor: 'gun_minigun_spin',
  tin: 'rain_tin_loop',
  roof: 'rooftop_night_loop',
  fountain: 'fountain_loop',
  cart: 'cart_roll_loop',
  stove: 'gas_stove_loop',
  cabin: 'cable_car_loop',
  dirt: 'skid_dirt_loop',
  road: 'roll_road_loop',
  gravel: 'roll_gravel_loop'
} as const
export type FreshLoop = keyof typeof LOOPS
/** Seconds repeated at both ends of a loop, outside of what plays. */
const PAD = 0.1

/** Most seconds of decoded sound to keep. At 48 kHz, 140 s take about 27 MB. */
const KEEP = 140

/**
 * Generated effects. Each group is one file of small clips, and a clip is decoded the first time it is wanted. A sound
 * never waits for that: until a take is ready, the older clip plays.
 */
export class FreshClips {
  private readonly bytes = new Map<number, Promise<ArrayBuffer | null>>()
  /** Decoded takes, the one used last at the end. Null while one is on its way. */
  private readonly ready = new Map<Take, AudioBuffer | null>()
  private seconds = 0
  private readonly last = new Map<string, Take>()

  constructor(private readonly bank: Bank) {}

  /** A take of this sound that can play now and did not play last, or null. */
  pick(id: Clip | Fresh) {
    return this.take(id in FRESH ? FRESH[id as Fresh][0] : BETTER[id as Clip])
  }

  /** The same for the call of an animal. */
  call(id: string) {
    return this.take(CALLS[id])
  }

  private take(name: string | undefined): AudioBuffer | null {
    const all = name && takes[name]
    if (!all) return null
    const last = this.last.get(name)
    const from = Math.floor(Math.random() * all.length)
    let best: Take | null = null
    for (let i = 0; i < all.length; i++) {
      const t = all[(from + i) % all.length]
      const has = this.ready.get(t)
      if (has === undefined) void this.decode(t)
      if (has && (!best || best === last)) best = t
    }
    const buffer = best && this.ready.get(best)
    if (!best || !buffer) return null
    this.last.set(name, best)
    this.ready.delete(best)
    this.ready.set(best, buffer)
    return buffer
  }

  /** The recording of a loop and the part to repeat, or null while there is none. The first call starts loading. */
  loop(id: string): { buffer: AudioBuffer; clip: [start: number, length: number] } | null {
    const take = id in LOOPS ? takes[LOOPS[id as FreshLoop]]?.[0] : undefined
    if (!take) return null
    const buffer = this.ready.get(take)
    if (buffer === undefined) void this.decode(take)
    return buffer ? { buffer, clip: [PAD, take[3] - PAD * 2] } : null
  }

  /** Decodes some sounds before anyone needs them. */
  warm(ids: (Clip | Fresh)[]) {
    for (const id of ids) this.pick(id)
  }

  private async decode(t: Take) {
    this.ready.set(t, null)
    let file = this.bytes.get(t[0])
    if (!file) {
      const [name, version, bytes] = packs[t[0]]
      file = fetch(`${import.meta.env.BASE_URL}audio/sfx/${name}.bin?v=${version}`)
        .then(r => (r.ok ? r.arrayBuffer() : null))
        // A pack of another length belongs to another version of the game.
        .then(b => (b?.byteLength === bytes ? b : null))
        .catch(() => null)
      this.bytes.set(t[0], file)
    }
    const data = await file
    const buffer =
      data && (await this.bank.ctx.decodeAudioData(data.slice(t[1], t[1] + t[2])).catch(() => null))
    if (!buffer) return
    this.ready.set(t, buffer)
    this.seconds += buffer.duration
    for (const [old, b] of this.ready) {
      if (this.seconds < KEEP) break
      if (!b || old === t) continue
      this.ready.delete(old)
      this.seconds -= b.duration
    }
  }
}
