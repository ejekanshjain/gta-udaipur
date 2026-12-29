import * as THREE from 'three'
import type { EngineKind } from '../audio'
import type { VehicleKind } from '../vehicles'
import { COVER, ROAD } from '../world/data'
import type { Game } from './game'
import { store } from './store'

const ENGINES: Partial<Record<VehicleKind, EngineKind>> = {
  bullet: 'bullet',
  commuter: 'bike',
  scooter: 'scooter',
  oldScooter: 'scooter',
  escooter: 'electric',
  erickshaw: 'electric',
  auto: 'auto',
  sports: 'sports',
  muscle: 'sports',
  tuner: 'sports',
  bus: 'heavy',
  minibus: 'diesel',
  truck: 'heavy',
  tanker: 'heavy',
  digger: 'tractor',
  tractor: 'tractor',
  tempo: 'diesel',
  bolero: 'diesel',
  police: 'diesel',
  thar: 'diesel',
  jeep: 'diesel',
  scorpio: 'diesel',
  fortuner: 'diesel',
  ambulance: 'diesel',
  ambassador: 'diesel',
  tourBoat: 'boat',
  speedBoat: 'boat',
  policeBoat: 'boat',
  plane: 'prop',
  heli: 'heli'
}

/** How deep an engine sounds next to others of its sort. */
const PITCH: Partial<Record<VehicleKind, number>> = { muscle: 0.62, tuner: 1.12 }

const TEMPLES: [number, number][] = [
  [26, -356],
  [582, 1148],
  [-766, -4063],
  [-882, -1561],
  [854, 341]
]

/** Fountains loud enough to hear: Sukhadia Circle, Chetak Circle, Saheliyon Ki Bari twice, the town gate, and the island garden. */
const FOUNTAINS = [
  [808, -2737],
  [676, -1617],
  [171.5, -2948],
  [155.7, -3008],
  [415, -1157.4],
  [150, 835]
] as const

/** Decides what the city sounds like where you stand, and gives nearby traffic its engines. */
export class Ambience {
  private at = 0
  /** Speeds of nearby traffic at the last look. */
  private readonly pace = new WeakMap<object, number>()
  private readonly voices = new Map<object, ReturnType<Game['sound']['engine']>>()

  constructor(private readonly g: Game) {}

  engineFor(k: VehicleKind): EngineKind {
    return ENGINES[k] ?? 'petrol'
  }

  pitchOf(k: VehicleKind) {
    return PITCH[k] ?? 1
  }

  update(dt: number) {
    const { g } = this
    this.at -= dt
    if (this.at <= 0) {
      this.at = 0.4
      this.beds()
      this.nearby()
      this.people()
      this.things()
    }
    for (const c of g.traffic.cars)
      this.voices
        .get(c.v)
        ?.set({ rpm: Math.min(1, 0.22 + c.speed / 16), load: 0.4, at: c.v.position, gain: 0.5 })
  }

  /** Ambient beds from land cover, water, time of day, and landmarks. */
  private beds() {
    const { g } = this
    const { x, z } = g.player.pos
    const w = g.world
    const cv = w.coverAt(x, z)
    const town = cv === COVER.urban ? 1 : cv === COVER.suburb || cv === COVER.paved ? 0.7 : 0.12
    const shore = w.shoreAt(x, z)
    const road = w.nearestRoad(x, z, 60, e => w.edgeClass[e] <= ROAD.tertiary)
    const awake = 1 - g.night * 0.65
    const way = w.nearestRoad(x, z, 12, () => true)
    const paved = cv === COVER.paved || cv === COVER.airfield || cv === COVER.urban
    this.soft = !paved && !(way && way.d < w.edgeWidth[way.edge] / 2 + 0.6)
    const temple = Math.max(0, ...TEMPLES.map(([a, b]) => 1 - Math.hypot(a - x, b - z) / 90))
    const air = Math.max(0, 1 - Math.hypot(x - 21000, z + 4700) / 1500)
    // Walls keep most of the street out.
    const live = store.state.screen !== 'loading' && !g.economy.homes.indoors
    // The bazaars of the old city hum with voices. Elsewhere people only pass by.
    const old = g.crowd.areaKind(x, z) === 'old'
    const people = Math.min(1, g.crowd.all.length / 26) * town * awake
    const lake = Math.max(0, 1 - Math.max(0, shore) / 45)
    // Steps lead into the water where the city meets it.
    const ghat = town > 0.6 ? 1 - g.night * 0.6 : 0
    g.sound.ambience({
      traffic: live ? (road ? Math.max(0.15, 1 - road.d / 60) : 0) * town * awake : 0,
      crowd: live && !old ? people : 0,
      bazaar: live && old ? people : 0,
      water: live ? lake * (1 - ghat) : 0,
      ghat: live ? lake * ghat : 0,
      rain: live ? g.weather.rain : 0,
      station: live ? Math.max(0, 1 - Math.hypot(x - 1640, z - 980) / 190) * awake : 0,
      birds: live ? (1 - g.weather.rain) * (1 - g.night) * (1.1 - town * 0.7) : 0,
      night: live ? g.night * (1.2 - town * 0.6) : 0,
      temple: live ? temple : 0,
      wild: live ? Math.max(0, 0.8 - town) : 0,
      airport: live ? air : 0
    })
    // Tall walls on both sides of a narrow street throw sound back.
    const lane = w.nearestRoad(x, z, 8, e => w.edgeWidth[e] < 5.5)
    g.sound.space(g.economy.homes.indoors ? 'interior' : lane && town > 0.6 ? 'lane' : 'open')
    g.sound.wind(
      Math.max(
        g.weather.rain * 0.35,
        g.weather.air.dust * 0.9,
        g.player.glide
          ? Math.min(1, 0.3 + g.player.glide.length() / 26)
          : g.player.vehicle
            ? Math.min(1, Math.abs(g.player.vehicle.speed) / 45)
            : 0
      )
    )
  }

  private readonly men = new THREE.Vector3()
  private readonly women = new THREE.Vector3()
  /** The murmur of the men and the women around you, each from where they stand, and the pan of the closest kitchen. */
  private people() {
    const { g, men, women } = this
    const p = g.player.pos
    let [m, w, c] = [0, 0, 0]
    men.set(0, 0, 0)
    women.set(0, 0, 0)
    for (const n of g.crowd.all) {
      if (!n.alive || n.mood !== 'calm' || n.pos.distanceTo(p) > 22) continue
      if (n.person.isChild) {
        this.kids.copy(n.pos)
        c++
      } else if (g.people.info(n.look).sex === 'f') {
        women.add(n.pos)
        w++
      } else {
        men.add(n.pos)
        m++
      }
    }
    // Two people talk. It takes a few to murmur.
    if (m) men.divideScalar(m)
    if (w) women.divideScalar(w)
    g.sound.loop('men', 'street', m > 2 ? Math.min(1, m / 12) : 0, men)
    g.sound.loop('children', 'street', c > 2 ? Math.min(1, c / 8) : 0, this.kids)
    g.sound.loop('room', 'home', g.economy.homes.indoors ? 0.7 : 0, p)
    g.sound.loop('under', 'lake', g.player.state === 'swim' && g.player.depth > 0.45 ? 1 : 0, p)
    g.sound.loop('women', 'street', w > 2 ? Math.min(1, w / 12) : 0, women)
    const awake = g.view.sky.hour > 7 && g.view.sky.hour < 22
    let far = 24
    if (awake)
      for (const s of g.economy.shops.near(far)) {
        const d = Math.hypot(s.x - p.x, s.z - p.z)
        if (s.kind !== 'food' || d > far) continue
        far = d
        this.pan.set(s.x, g.ground.at(s.x, s.z) + 1, s.z)
      }
    g.sound.loop('fry', 'street', far < 24 ? 0.8 : 0, this.pan)
  }
  private readonly pan = new THREE.Vector3()
  private readonly kids = new THREE.Vector3()

  private breathAt = 0
  private rollAt = 0
  /** Shopkeepers of the old city roll up their shutters in the morning and pull them down at night. */
  private shutters() {
    const { g } = this
    const { hour } = g.view.sky
    const up = hour > 8.3 && hour < 10
    if ((!up && !(hour > 20.5 && hour < 22.3)) || g.time < this.rollAt) return
    this.rollAt = g.time + 9 + Math.random() * 16
    const p = g.player.pos
    if (g.crowd.areaKind(p.x, p.z) !== 'old') return
    const a = Math.random() * 6.28
    const r = g.world.nearestRoad(p.x + Math.sin(a) * 24, p.z + Math.cos(a) * 24, 14, () => true)
    if (!r) return
    const at = new THREE.Vector3(r.x, g.ground.at(r.x, r.z) + 1.5, r.z)
    g.sound.play(up ? 'shutterUp' : 'shutterDown', { at })
  }

  /** Whether the ground here is dirt, sand, or grass, for the sound of tyres. */
  soft = false
  private readonly thing = new THREE.Vector3()

  /** Things nearby that make a steady sound: fountains, a handcart, and rain on a tin roof. */
  private things() {
    const { g, thing } = this
    const p = g.player.pos
    const { sound } = g
    let far = 60
    for (const [x, z] of FOUNTAINS) {
      const d = Math.hypot(x - p.x, z - p.z)
      if (d < far) {
        far = d
        thing.set(x, g.ground.at(x, z) + 1, z)
      }
    }
    sound.loop('fountain', 'park', far < 60 ? 0.8 : 0, thing)
    far = 22
    let cart: THREE.Vector3 | null = null
    for (const c of g.street.carts) {
      const d = c.at.distanceTo(p)
      if (c.tip === null && c.n.speed > 0.2 && d < far) {
        far = d
        cart = c.at
      }
    }
    sound.loop('cart', 'street', cart ? 0.7 : 0, cart ?? p)
    // Market stalls have tin roofs.
    far = 18
    if (g.weather.rain > 0.2)
      for (const t of g.streamer.nearTiles())
        for (let i = 0; i < t.stalls.length; i += 4) {
          const d = Math.hypot(t.stalls[i] - p.x, t.stalls[i + 2] - p.z)
          if (d >= far) continue
          far = d
          thing.set(t.stalls[i], t.stalls[i + 1] + 2.2, t.stalls[i + 2])
        }
    this.shutters()
    if (g.riding.gallop && g.riding.beast?.kind === 'horse' && g.time > this.breathAt) {
      this.breathAt = g.time + 2.1
      sound.play('horseBreath', { at: p })
    }
    sound.loop('roof', 'night', g.night > 0.6 && p.y - g.ground.at(p.x, p.z) > 5 ? 0.6 : 0, p)
    sound.loop('tin', 'stall', far < 18 && g.weather.rain > 0.2 ? g.weather.rain * 0.9 : 0, thing)
  }

  /** Gives the few closest vehicles a voice each. */
  private nearby() {
    const { g } = this
    const near = g.traffic.cars
      .map(c => ({ c, d: c.v.position.distanceTo(g.player.pos) }))
      .filter(q => q.d < 45)
      .sort((a, b) => a.d - b.d)
      .slice(0, 5)
    const keep = new Set<object>(near.map(q => q.c.v))
    for (const [v, e] of this.voices)
      if (!keep.has(v)) {
        e.stop()
        this.voices.delete(v)
      }
    for (const { c } of near) {
      // Old brakes sing as a bus pulls up, and the air sighs out of a lorry.
      const was = this.pace.get(c.v) ?? 0
      if (c.v.spec.class === 'heavy' && was > 1.5 && c.speed < 0.8)
        g.sound.play(c.v.kind === 'bus' && Math.random() < 0.5 ? 'brakeSqueal' : 'airBrake', {
          at: c.v.position,
          gain: 0.6
        })
      this.pace.set(c.v, c.speed)
    }
    for (const { c } of near)
      if (!this.voices.has(c.v)) this.voices.set(c.v, g.sound.engine(this.engineFor(c.v.kind)))
  }
}
