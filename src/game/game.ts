import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { Animals } from '../animals'
import { Sound } from '../audio'
import { file } from '../file'
import { People, type Person } from '../people'
import { shared } from '../render/shared'
import { View } from '../render/view'
import { Fleet, type Vehicle } from '../vehicles'
import { SPECS } from '../vehicles/specs'
import { SPILL } from '../vehicles/vehicle'
import { COVER, fetchWorld, type World } from '../world/data'
import type { Ground } from '../world/ground'
import { onLandmark } from '../world/landmarks/clear'
import { Occupancy } from '../world/occupancy'
import type { Streamer } from '../world/streamer'
import { Activities } from './activities'
import { Ambience } from './ambience'
import { GameCamera } from './camera'
import { Cheats } from './cheats'
import { Combat } from './combat'
import { Contacts } from './contact'
import { Crowd } from './crowd'
import { Debris } from './debris'
import { Economy } from './economy'
import { Fauna } from './fauna'
import { Foes } from './foes'
import { brandOf, padInUse, setVibration } from './gamepad'
import { Gang } from './gang'
import { Hints } from './hints'
import { press } from './horns'
import { Input } from './input'
import { Ladders } from './ladders'
import { Life } from './life'
import { Markers } from './markers'
import { Missions } from './missions'
import { type Ridable, ridable } from './mounts'
import type { Npc } from './npc'
import { Owners } from './owners'
import { GROUP, Physics } from './physics'
import { Player } from './player'
import { Police, whyDead } from './police'
import { Radio } from './radio'
import { Riding } from './riding'
import { areaAt, drivable, Navigator, streetAt } from './roads'
import { Ropeway } from './ropeway'
import {
  loadSave,
  loadSettings,
  type Save,
  Saves,
  storeSave,
  storeSettings,
  watchSave
} from './save'
import {
  type Blip,
  type Command,
  type HeroId,
  loadFailed,
  type Settings,
  store,
  taxiFare
} from './store'
import { Street } from './street'
import { Talk } from './talk/talk'
import {
  clamp as clampToMap,
  floatNear,
  openWater,
  parkNear,
  type Spot,
  shoreNear,
  standNear
} from './teleport'
import { Traffic } from './traffic'
import { warmUp } from './warm'
import { sell } from './weapons/shop'
import { road, Weather } from './weather'

export interface Goal {
  x: number
  z: number
  label: string
  kind: Blip['kind']
}

/** Where a new game begins: the steps of Gangaur Ghat. */
// A new game opens on the three arches of Gangaur Ghat with the lake behind them. The first marker is 14 m behind you.
const START = { x: -122, z: -416, heading: 4.71 }
const HOSPITAL = { x: 905, z: -1320, heading: 0 }
const STATION = { x: 420, z: -1120, heading: 0 }

const M = new THREE.Matrix4()
const S = new THREE.Vector3()

/** Whether a point lies on the map with room for the streets around it. */
const inMap = (w: World, x: number, z: number) => {
  const { x0, z0, nx, nz, tile } = w.h
  return x > x0 + 50 && z > z0 + 50 && x < x0 + nx * tile - 50 && z < z0 + nz * tile - 50
}

/** The saved game. A damaged one can hold any position, and nothing exists outside the map. */
const savedGame = (w: World) => {
  const s = loadSave()
  return s && !inMap(w, s.x, s.z) ? { ...s, ...START, y: null, ride: null } : s
}

/** The running game. Owns every system and the order they update in. */
export class Game {
  readonly world: World
  readonly ground: Ground
  readonly streamer: Streamer
  readonly nav: Navigator
  readonly occupancy: Occupancy
  readonly input: Input
  readonly camera: GameCamera
  readonly player: Player
  readonly crowd: Crowd
  readonly traffic: Traffic
  readonly owners: Owners
  readonly ladders: Ladders
  readonly street: Street
  readonly police: Police
  readonly combat: Combat
  readonly gang: Gang
  readonly foes: Foes
  private readonly host: Radio
  readonly markers: Markers
  readonly missions: Missions
  readonly activities: Activities
  readonly fauna: Fauna
  readonly riding: Riding
  readonly ambience: Ambience
  readonly weather: Weather
  readonly economy: Economy
  readonly talk: Talk
  readonly life: Life
  /** Every system stores its progress through this. */
  readonly saves = new Saves()
  readonly cheats: Cheats
  private readonly hints: Hints
  private readonly contacts: Contacts
  readonly debris: Debris
  readonly cables: Ropeway
  settings: Settings
  /** Seconds of play, which stop while paused. */
  time = 0
  money = 0
  readonly stats: Record<string, number> = { drove: 0, walked: 0, arrests: 0, deaths: 0, fares: 0 }
  /** Passengers and drivers that missions place in vehicles. */
  readonly seats = new Map<Npc, { v: Vehicle; seat: number }>()
  private readonly timers: { at: number; run: () => void }[] = []
  private goal: Goal | null = null
  private waypoint: { x: number; z: number } | null = null
  private routeAt = 0
  private routeFrom = new THREE.Vector2(1e9, 0)
  private routeTo = new THREE.Vector2(1e9, 0)
  private publishAt = 0
  private promptAt = 0
  private saveAt = 0
  /** True after a save failed, until one works again. */
  private unsaved = false
  /** True while another tab holds newer progress than this one. */
  private elsewhere = false
  private blipsAt = 0
  private loading = true
  private last = 0
  private slow = 1
  private slowTo = 1
  /** Speed of the world while an activity slows it down, such as a stunt jump. */
  tempo = 1
  private noticeId = 0
  private engine: { v: Vehicle; e: ReturnType<Sound['engine']> } | null = null
  private station = 0
  private overAt = 0
  private frames = 0
  private fpsAt = 0
  readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  private readonly ball = new RAPIER.Ball(0.26)

  private constructor(
    readonly view: View,
    readonly physics: Physics,
    readonly people: People,
    readonly fleet: Fleet,
    readonly animals: Animals,
    readonly sound: Sound,
    canvas: HTMLElement,
    save: Save | null
  ) {
    this.world = view.world
    this.ground = view.ground
    this.streamer = view.streamer
    this.settings = loadSettings()
    setVibration(this.settings.vibration)
    this.nav = new Navigator(view.world)
    this.occupancy = new Occupancy(view.world)
    this.input = new Input(canvas)
    this.input.onAway = () => this.pause('pause')
    document.addEventListener('visibilitychange', () => this.sound.hush(document.hidden))
    people.ground = (x, z) => this.surface(x, z)
    this.camera = new GameCamera(view.camera, physics, (x, z) =>
      this.world.shoreAt(x, z) < 0 ? this.world.waterLevel(x, z) : Number.NEGATIVE_INFINITY
    )
    this.crowd = new Crowd(this)
    this.traffic = new Traffic(this)
    this.owners = new Owners(this)
    this.ladders = new Ladders(this)
    this.street = new Street(this)
    this.police = new Police(this)
    this.combat = new Combat(this)
    this.cheats = new Cheats(this)
    this.gang = new Gang(this)
    this.foes = new Foes(this)
    this.host = new Radio(this)
    this.markers = new Markers(this)
    this.missions = new Missions(this)
    this.activities = new Activities(this)
    this.fauna = new Fauna(this)
    this.riding = new Riding(this)
    this.ambience = new Ambience(this)
    this.weather = new Weather(this)
    this.economy = new Economy(this)
    this.talk = new Talk(this)
    this.life = new Life(this)
    view.scene.add(this.life.group)
    view.noMirror.push(this.life.group)
    window.addEventListener('gamepadconnected', e => {
      if (e.gamepad.mapping === 'standard')
        this.notify(
          `${brandOf(e.gamepad.id) === 'xbox' ? 'Xbox' : 'PlayStation'} Controller Connected`,
          'Button hints now match it.'
        )
      else
        this.notify(
          'Controller Not Supported Here',
          'This browser can’t read its buttons. Try Chrome or Edge.',
          'bad'
        )
    })
    this.hints = new Hints(this)
    this.contacts = new Contacts(this)
    this.debris = new Debris(this)
    view.scene.add(this.debris.group)
    view.noMirror.push(this.debris.group)
    this.cables = new Ropeway(this)
    this.fill()
    const at = save ?? { ...START, hero: 'veer' as HeroId }
    this.player = new Player(this, at.hero, at.x, at.z, at.heading)
    view.scene.add(people.group, fleet.group, animals.group, this.combat.group, this.markers.group)
    view.noMirror.push(people.group, animals.group, this.combat.group, this.markers.group)
    this.streamer.onNear = (t, shown) => {
      if (!shown) physics.removeStatic(`${t.tx}:${t.tz}`)
      this.view.lampsDirty = true
    }
    animals.setWorld({
      ground: (x, z) => this.surface(x, z),
      water: (x, z) =>
        this.world.shoreAt(x, z) < 0 ? this.world.waterLevel(x, z) : Number.NEGATIVE_INFINITY,
      // Stalls, poles, and trees count too, as far off as anybody can tell.
      blocked: (x, z) =>
        this.occupancy.blocked(x, z) ||
        (Math.hypot(x - this.player.pos.x, z - this.player.pos.z) < 45 &&
          this.solidAt(x, z, this.ground.at(x, z))),
      parked: (x, z) => this.parkedAt(x, z, 0.35)
    })
    fleet.onExplode = (v, at) => {
      if (v === this.player.vehicle) this.player.exit(true)
      this.combat.explode(at, v.spec.class === 'bike' ? 3.5 : 7)
    }
    fleet.onShed = v => this.sound.play('partFalls', { at: v.position })
    fleet.onSplash = (v, speed) =>
      this.sound.play('splashCar', { at: v.position, gain: Math.min(1.4, 0.4 + speed * 0.08) })
    if (save) this.restore(save)
    this.economy.dress()
    // Two tabs share one save. The one you play in last keeps its progress, so an older tab must not write over it.
    watchSave(() => {
      this.elsewhere = true
      store.set({ hasSave: true })
    })
  }

  /** Loads every asset and builds the game behind the loading screen. The streets follow with the start command. */
  static async create(canvas: HTMLCanvasElement) {
    const settings = loadSettings()
    store.set({ settings })
    const step = (label: string, done: number) => store.set({ loading: { label, done } })
    // You have just pressed a button, which is when browsers let sound start.
    const sound = new Sound()
    void sound.unlock().catch(() => {})
    // The map goes first, so the workers can build streets while the rest downloads.
    let arrived = () => {}
    const free = new Promise<void>(r => {
      arrived = r
    })
    const map = fetchWorld(file('world/udaipur.bin'), () => arrived())
    const cast = free.then(() => People.load())
    const dressed = cast.then(p => p.preload(p.streetLooks()))
    const rest = Promise.all([
      cast,
      free.then(() => Animals.load()),
      Physics.create(),
      free.then(() => Fleet.load()),
      dressed
    ])
    rest.catch(() => {})
    const view = await View.load(canvas, settings.quality, map, step)
    // The workers build the first streets, and the graphics card its shaders, while the rest arrives.
    const start = savedGame(view.world) ?? START
    const ahead = () =>
      view.streamer.update(start.x, start.z, 2, view.ground.at(start.x, start.z) + 2)
    const pump = setInterval(ahead, 30)
    void view.output.compile(view.scene, view.camera)
    step('Calling the people of Udaipur', 0.66)
    const [people, animals, physics] = await rest
    step('Fuelling autos and Bullets', 0.78)
    const w = view.world
    const fleet = new Fleet(physics.world, {
      ground: (x, z) => view.ground.at(x, z),
      water: (x, z) => (w.shoreAt(x, z) < 0 ? w.waterLevel(x, z) : Number.NEGATIVE_INFINITY),
      firm: (x, z) => {
        const r = w.nearestRoad(x, z, 9, () => true)
        // Rain and dust make every surface a little looser.
        if ((r && r.d < w.edgeWidth[r.edge] / 2 + 0.8) || onLandmark(x, z)) return road.grip
        const c = w.coverAt(x, z)
        // Yards and trodden ground between houses.
        if (c === COVER.suburb) return 0.6 * road.grip
        return c === COVER.urban || c === COVER.paved ? 0.8 * road.grip : 0
      },
      solid: (x, z) => {
        const [tx, tz] = w.tileOf(x, z)
        return physics.hasStatic(`${tx}:${tz}`)
      }
    })
    // The evening express waits at platform 1, nose to the north.
    fleet.addTrain(1650, view.ground.at(1650, 840) + 0.24, 840, Math.atan2(5, -74), 4)
    const save = savedGame(w)
    const g = new Game(view, physics, people, fleet, animals, sound, canvas, save)
    store.send = c => g.command(c)
    store.set({ hasSave: !!save })
    // Browsers allow sound only after the first press, which on the title also starts its music.
    const wake = () => {
      if (store.state.screen === 'title') g.sound.titleTheme(true)
      void g.sound.unlock()
    }
    for (const e of ['pointerdown', 'keydown'])
      window.addEventListener(e, wake, { once: true, capture: true })
    g.sound.volume({ master: settings.master, music: settings.music, effects: settings.effects })
    await warmUp(g)
    clearInterval(pump)
    g.last = performance.now()
    requestAnimationFrame(g.frame)
    store.set({ city: true })
    return g
  }

  /** Waits until the streets around the player are built and solid. */
  private async ready(step?: (label: string, done: number) => void) {
    this.loading = true
    this.streamer.rush = true
    const t0 = performance.now()
    const { people } = this
    // Load the looks this area needs now, so nobody pops in later.
    let dressed = false
    people
      .preload(people.streetLooks())
      .catch(e => console.error('Some people could not load, so the streets are emptier.', e))
      .finally(() => {
        dressed = true
      })
    for (;;) {
      await new Promise(r => setTimeout(r, 60))
      const { x, z } = this.player.pos
      const p = this.streamer.progress(x, z)
      const [tx, tz] = this.world.tileOf(x, z)
      const solid = this.physics.hasStatic(`${tx}:${tz}`)
      step?.('Opening the bazaars', Math.min(0.99, p))
      // Wait for the detailed street itself. The rough version sits higher and would cover the hero's feet.
      const drawn = this.streamer.detailed(x, z)
      if ((p > 0.985 && solid && drawn && dressed) || performance.now() - t0 > 45000) break
    }
    this.loading = false
    this.streamer.rush = false
    // Loading made every frame long, which says nothing about play.
    this.view.pace.reset()
    // New floors and walls answer ray casts only after a physics step.
    this.physics.refresh()
    this.player.place(this.player.pos.x, this.player.pos.z, this.player.heading)
    this.traffic.populate()
    this.crowd.populate()
    this.debris.populate()
    this.last = performance.now()
    // A few frames behind the loading screen send everyone who has arrived to the graphics card.
    await new Promise(r => setTimeout(r, 200))
  }

  /** Moves the player far away behind a loading screen. */
  async travel(x: number, z: number, heading: number, behind: 'loading' | 'switch' = 'loading') {
    const back = store.state.screen
    const flying = behind === 'switch'
    if (!flying)
      store.set({
        screen: 'loading',
        loading: { label: `Heading to ${areaAt(x, z)}`, done: this.filled }
      })
    this.view.loadAt = flying ? { x, z } : null
    this.input.active = false
    this.street.clear()
    this.economy.clear()
    this.traffic.clear()
    this.talk.clear()
    this.life.clear()
    this.crowd.clear()
    this.fauna.clear()
    this.debris.clear()
    this.combat.clear()
    // Streets load around the camera, so a film shot left on would load the old place.
    if (!flying) this.camera.shot = null
    this.player.place(x, z, heading)
    if (!flying) this.camera.snap({ ...this.player.focus, heading })
    await this.ready((label, done) =>
      store.set({ loading: { label, done: this.filled + done * (1 - this.filled) } })
    )
    this.view.loadAt = null
    if (flying) return
    store.set({ screen: back === 'loading' ? 'play' : back })
    this.input.active = store.state.screen === 'play'
  }

  /** Puts you back where a save left you: in the same vehicle, on the same roof, or on the nearest open ground. */
  private settleIn(s: Save) {
    const { player: p, world: w } = this
    p.health = s.health
    p.armour = s.armour
    // Bridges and causeways cross water too.
    const wet = w.shoreAt(s.x, s.z) < 0 && this.deckY(s.x, s.z) === null
    if (s.ride && (SPECS[s.ride].class === 'boat' ? wet : !wet)) {
      // Traffic may already stand on the spot.
      for (const v of [...this.fleet.all])
        if (v.kind !== 'airliner' && Math.hypot(v.position.x - s.x, v.position.z - s.z) < 7) {
          this.traffic.release(v, false)
          this.fleet.remove(v)
        }
      const y = this.surface(s.x, s.z, s.y ?? undefined)
      const v = this.fleet.spawn(s.ride, s.x, y + 0.5, s.z, s.heading, {
        mode: 'rest',
        color: s.rideColor ?? undefined
      })
      this.traffic.loose.add(v)
      p.sit(v)
      return
    }
    if (s.y !== null && !wet) {
      const { ray } = this
      Object.assign(ray.origin, { x: s.x, y: s.y + 1.2, z: s.z })
      Object.assign(ray.dir, { x: 0, y: -1, z: 0 })
      const floor = this.physics.world.castRay(ray, 2.4, true, undefined, GROUP.rayWorld)
      if (floor) {
        p.place(s.x, s.z, s.heading, ray.origin.y - floor.timeOfImpact)
        return
      }
    }
    if (!wet && !this.occupancy.blocked(s.x, s.z) && !this.solidAt(s.x, s.z, p.pos.y)) return
    const r = w.nearestRoad(s.x, s.z, 1500, e => w.edgeClass[e] <= 6)
    if (r) p.place(r.x, r.z, Math.atan2(r.dx, r.dz))
  }

  private restore(s: Save) {
    this.money = s.money
    this.view.sky.hour = s.hour
    Object.assign(this.stats, s.stats)
    this.combat.unpack(s.weapons)
    this.missions.restore(s.done, s.photos)
    this.saves.restore(s.systems)
    store.set({ hero: s.hero, money: s.money })
  }

  save() {
    if (this.elsewhere) return
    const p = this.player
    const v = p.inVehicle ? p.vehicle : null
    const flying = v?.spec.class === 'air' && v.position.y - this.surface(p.pos.x, p.pos.z) > 4
    // Closing the game on the Wasted or Busted card still costs the bill.
    const { screen } = store.state
    const card = screen === 'wasted' || screen === 'busted' ? screen : null
    // During a story mission you come back to its start, after a death to the hospital, and after an arrest to the station.
    const away =
      this.missions.anchor ??
      (card === 'busted' ? STATION : p.state === 'dead' ? HOSPITAL : this.economy.homes.doorstep)
    const stored = storeSave({
      version: 1,
      hero: p.hero,
      x: away?.x ?? p.pos.x,
      y: away || flying ? null : p.pos.y,
      z: away?.z ?? p.pos.z,
      heading: p.heading,
      health: p.health > 0 ? p.health : 100,
      armour: p.armour,
      // Vehicles with papers come back by themselves.
      ride:
        v && !this.economy.rides.of(v) && !away && !flying && !v.wrecked && v.health > 0.3
          ? v.kind
          : null,
      rideColor: v?.color ?? null,
      hour: this.view.sky.hour,
      money: this.money - (card ? this.economy.bill(card).fee : 0),
      done: [...this.missions.done],
      photos: [...this.missions.photos],
      weapons: this.combat.pack(),
      stats: this.stats,
      systems: this.saves.collect()
    })
    if (stored) store.set({ hasSave: true })
    else if (!this.unsaved)
      this.notify(
        'Progress Not Saved',
        'Your browser storage is full or blocked. Free some space or leave private browsing.',
        'bad'
      )
    this.unsaved = !stored
  }

  /** 0 by day, 1 at night. */
  get night() {
    return shared.uNight.value
  }

  /** True while nothing should hurt the player. */
  get safe() {
    return this.loading || store.state.screen !== 'play'
  }

  /** Freezes the action for an instant when a blow lands, so it feels heavy. */
  hitStop(seconds: number) {
    this.stop = seconds
  }
  private stop = 0

  /** Runs something later in game time. */
  later(seconds: number, run: () => void) {
    this.timers.push({ at: this.time + seconds, run })
  }

  notify(title: string, text: string, tone: 'info' | 'good' | 'bad' = 'info') {
    store.set({ notice: { id: ++this.noticeId, title, text, tone } })
  }

  pay(n: number) {
    this.money = Math.max(0, this.money + n)
    store.set({ money: this.money })
    if (n > 0) this.sound.play('cash')
  }

  /** Lays a soft contact shadow under everyone and everything that stands on the ground. */
  private grounding() {
    const { blobs, camera } = this.view
    const eye = camera.position
    blobs.begin()
    for (const p of this.people.live) {
      if (!p.root.visible || p.carried) continue
      const at = p.position
      if ((at.x - eye.x) ** 2 + (at.z - eye.z) ** 2 > 22500) continue
      // The ground under a jump stays put. Everyone else stands where their feet are.
      const y = p.ragdolling || p === this.player.person ? this.surface(at.x, at.z, at.y) : at.y
      blobs.disc(
        at.x,
        y,
        at.z,
        p.ragdolling ? 0.6 : 0.4,
        0.42 * (1 - Math.min(1, (at.y - y) / 2.5))
      )
    }
    for (const v of this.fleet.all) {
      const c = v.spec.class
      const at = v.position
      if (c === 'boat' || (at.x - eye.x) ** 2 + (at.z - eye.z) ** 2 > 22500) continue
      const y = this.surface(at.x, at.z, at.y)
      const lift = Math.max(0, at.y - y - 1.2)
      const { x, z } = v.spec.size
      if (c === 'bike') blobs.disc(at.x, y, at.z, z * 0.42, 0.4 * (1 - Math.min(1, lift / 3)))
      else blobs.slab(at.x, y, at.z, v.quaternion, x, z, 0.62 * (1 - Math.min(1, lift / 4)))
    }
    for (const a of this.animals.all) {
      const at = a.position
      if ((at.x - eye.x) ** 2 + (at.z - eye.z) ** 2 > 22500) continue
      const y = this.surface(at.x, at.z, at.y)
      blobs.disc(at.x, y, at.z, a.radius * 1.15, 0.4 * (1 - Math.min(1, Math.abs(at.y - y) / 1.5)))
    }
    blobs.end()
  }

  /** Walkable height at a point: terrain, bridge decks, and landmark floors. */
  surface(x: number, z: number, from?: number) {
    const g = this.ground.at(x, z)
    const deck = this.deckY(x, z)
    if (deck !== null) {
      // Someone on the street under a flyover stays there instead of popping up onto it.
      const at = from ?? this.player?.pos.y ?? deck
      return deck - g > 3 && at < deck - 2 ? g : Math.max(deck, g)
    }
    if (!onLandmark(x, z)) return g
    const { ray } = this
    ray.origin.x = x
    ray.origin.y = Math.max((from ?? this.player?.pos.y ?? g) + 1.6, g + 1)
    ray.origin.z = z
    ray.dir.x = 0
    ray.dir.y = -1
    ray.dir.z = 0
    const hit = this.physics.world.castRay(ray, 60, true, undefined, GROUP.rayWorld)
    return hit ? Math.max(ray.origin.y - hit.timeOfImpact, g - 0.5) : g
  }

  /** Height of the bridge or causeway at a point, or null when there is none. */
  deckY(x: number, z: number) {
    const s = this.world.segmentsNear(x, z)
    for (let i = 0; i < s.length; i += 2)
      if (this.world.deck[s[i]]) {
        const hit = this.world.nearestRoad(
          x,
          z,
          12,
          e => !!this.world.deck[e] && !this.ground.paves(e)
        )
        if (!hit || hit.d > this.world.edgeWidth[hit.edge] / 2 + 0.6) return null
        return this.ground.roadY(hit.edge, hit.x, hit.z, hit.s) + 0.05
      }
    return null
  }

  /** Whether a point lies in a vehicle that stands still, or less than room metres beside it. */
  parkedAt(x: number, z: number, room: number) {
    for (const v of this.fleet.all) {
      const dx = x - v.position.x
      const dz = z - v.position.z
      if (dx * dx + dz * dz > 80 || Math.abs(v.speed) > 0.5) continue
      const [s, c] = [Math.sin(v.heading), Math.cos(v.heading)]
      const { x: wide, z: long } = v.spec.size
      if (
        Math.abs(dx * s + dz * c) < long / 2 + room &&
        Math.abs(dx * c - dz * s) < wide / 2 + room
      )
        return true
    }
    return false
  }

  /** Whether a person at a point would be inside something solid. */
  solidAt(x: number, z: number, y: number) {
    const [tx, tz] = this.world.tileOf(x, z)
    if (!this.physics.hasStatic(`${tx}:${tz}`)) return this.occupancy.blocked(x, z)
    return !!this.physics.world.intersectionWithShape(
      { x, y: y + 1.05, z },
      { x: 0, y: 0, z: 0, w: 1 },
      this.ball,
      undefined,
      GROUP.rayWorld
    )
  }

  /** Whether two points can see each other past buildings and hills. */
  clearView(a: THREE.Vector3, b: THREE.Vector3) {
    if (this.combat.blasts.hides(a, b)) return false
    const { ray } = this
    const dx = b.x - a.x
    const dy = b.y - a.y
    const dz = b.z - a.z
    const l = Math.hypot(dx, dy, dz) || 1
    ray.origin.x = a.x
    ray.origin.y = a.y + 1.5
    ray.origin.z = a.z
    ray.dir.x = dx / l
    ray.dir.y = dy / l
    ray.dir.z = dz / l
    return !this.physics.world.castRay(ray, l - 0.3, true, undefined, GROUP.rayWorld)
  }

  vehicleNear(at: THREE.Vector3, range: number) {
    let best: { v: Vehicle; d: number } | null = null
    for (const v of this.fleet.all) {
      if (v.dead || v.kind === 'airliner' || Math.abs(v.speed) > 4) continue
      if (Math.abs(v.position.x - at.x) > 20 || Math.abs(v.position.z - at.z) > 20) continue
      const d = v.gap(at)
      // The vehicle a mission asks for, or one you called, wins over traffic that happens to pass.
      if (d < range - 1.6 && (v === this.cheats.called || this.markers.wants(v.position)))
        return { v, d }
      if (d < range - 1.6 && (!best || d < best.d)) best = { v, d }
    }
    return best
  }

  onBoard(v: Vehicle) {
    this.cheats.called = null
    this.engine?.e.stop()
    this.engine = null
    this.combat.seated()
    this.police.lost(v)
    v.onCrash = (force, _other) => {
      // The force is the sudden change of speed in m/s.
      const k = Math.min(1, force / 13)
      if (k < 0.12) return
      this.camera.jolt(k * 0.9)
      this.traffic.reckless.aboard(v, k)
      this.economy.shops.struck(v)
      const bike = v.spec.class === 'bike' && k > 0.4
      this.sound.play(
        bike ? 'crashBike' : k > 0.8 ? 'crash' : k > 0.4 ? 'crashMid' : 'crashSmall',
        {
          at: v.position,
          gain: 0.4 + k * 0.6
        }
      )
      if (k > 0.45) {
        this.talk.witness(v.position, null, 'crash')
        this.talk.commentary.say('crash')
      }
      // Harm grows with the square of the blow, as the energy does. No single crash kills someone in full health.
      const open = v.spec.class === 'bike'
      if (k > 0.45)
        this.player.hurt(
          Math.min(open ? 84 : 46, force * force * (open ? 0.135 : 0.065)) * this.economy.brace(v),
          null,
          'crash'
        )
      if (force > SPILL && v.spec.class === 'bike' && this.player.vehicle === v) {
        const push = new THREE.Vector3(
          Math.sin(v.heading),
          0.55,
          Math.cos(v.heading)
        ).multiplyScalar(260 + Math.abs(v.speed) * 14)
        const vel = new THREE.Vector3().copy(v.body.linvel() as THREE.Vector3)
        // The rider keeps the speed that the crash took from the bike.
        vel.addScaledVector(push.clone().setY(0).normalize(), Math.min(force, 16) * 0.6)
        this.player.exit(true)
        if (this.player.health > 0) {
          this.player.knock(push, vel, { spill: v.body.handle })
          this.player.dazed = Math.min(3.6, 0.9 + force * 0.13)
        }
      }
    }
    if (v.spec.class !== 'boat') this.sound.radio(this.sound.stations[this.station]?.id ?? null)
    this.stats.boarded = (this.stats.boarded ?? 0) + 1
    this.notifyVehicle(v)
  }

  private notifyVehicle(v: Vehicle) {
    store.set({
      vehicle: {
        name: v.spec.name,
        speed: 0,
        gear: v.gear,
        damage: 1 - v.health,
        station: this.stationName()
      }
    })
  }

  private stationName() {
    return this.station < this.sound.stations.length
      ? this.sound.stations[this.station].name
      : 'Radio Off'
  }

  onLeave(v: Vehicle) {
    this.engine?.e.stop()
    this.engine = null
    v.onCrash = null
    v.engineOn = v.high = false
    this.camera.cinema = false
    // Nobody holds the wheel now. Aircraft in the air and moving vehicles roll to a stop by themselves.
    v.mode = 'rest'
    this.traffic.loose.add(v)
    this.sound.radio(null)
    this.sound.skid(0)
    this.combat.seated()
    store.set({ vehicle: null })
  }

  /** Seats someone in a vehicle, with their hands on the controls when they drive. */
  settle(p: Person, v: Vehicle, seat: number) {
    const s = v.spec.seats[seat]
    if (seat) {
      p.pose(s.pose)
      return
    }
    // Hand points are given from the vehicle's origin, and people count from their own seat.
    let h = this.grips.get(v.kind)
    if (!h) {
      h = { l: v.spec.hands.l.clone().sub(s.pos), r: v.spec.hands.r.clone().sub(s.pos) }
      this.grips.set(v.kind, h)
    }
    p.pose(s.pose, h)
  }

  private readonly grips = new Map<string, { l: THREE.Vector3; r: THREE.Vector3 }>()

  unseat(n: Npc) {
    const s = this.seats.get(n)
    if (!s) return
    this.seats.delete(n)
    if (n.gone) return
    n.person.pose(null)
    const d = S.copy(s.v.spec.seats[s.seat].door).applyQuaternion(s.v.quaternion).add(s.v.position)
    n.pos.set(d.x, this.surface(d.x, d.z), d.z)
    n.heading = s.v.heading
    n.person.root.rotation.set(0, n.heading, 0)
  }

  /** Takes a goal off the map, unless something else has set its own since. */
  dropGoal(goal: Goal) {
    if (this.goal === goal) this.setGoal(null)
  }

  /** Sets the map goal and its driving route. */
  setGoal(goal: Goal | null) {
    this.goal = goal
    this.routeAt = 0
    if (!goal && !this.waypoint) store.set({ route: null })
  }

  wasted() {
    store.set({ lost: whyDead(this.player.harm, this.police.stars) })
    this.economy.feed.post('death')
    this.stats.deaths++
    this.sound.play('wasted')
    this.over('wasted')
  }

  busted() {
    // Officers keep hold of you behind the card. One arrest costs one bail.
    if (this.overAt) return
    store.set({ lost: this.police.caught })
    this.economy.caught(this.police.stars)
    this.economy.feed.post('arrest')
    this.stats.arrests++
    this.sound.play('busted')
    this.player.frozen = true
    this.player.person.play(this.player.vehicle ? 'handsUp' : 'cuffed', { loop: true })
    this.over('busted')
  }

  /** Slows time, greys the picture, then sends the player on. */
  private over(kind: 'wasted' | 'busted') {
    if (this.overAt) return
    this.overAt = this.time + 1.5
    this.slowTo = 0.32
    const story = this.missions.anchor
    this.missions.quit()
    this.input.release()
    this.input.active = false
    // Naming the mission makes the card offer another try.
    store.set({
      screen: kind,
      mission: story && { title: story.title, checkpoint: this.missions.midway }
    })
  }

  /** Undoes the slow, grey picture after a death or an arrest, and sends the police home. */
  calm() {
    this.slowTo = this.slow = 1
    this.overAt = 0
    this.view.output.grey = 0
    this.police.reset()
    this.player.frozen = false
    this.player.person.stop()
  }

  /** After the Wasted or Busted card: hospital or police station, with a bill. */
  private async recoverFrom(kind: 'wasted' | 'busted') {
    // Taken inside the click on Continue. Without it the mouse stays free and the first click in play is lost.
    this.input.capture()
    const at = kind === 'wasted' ? HOSPITAL : STATION
    // You come out onto the edge of a street and look along it, so no wall stands in the way of the view.
    const w = this.world
    const road = w.nearestRoad(at.x, at.z, 400, e => drivable(w, e) && w.edgeWidth[e] > 5)
    let [x, z, heading] = [at.x, at.z, at.heading]
    if (road) {
      const side = w.edgeWidth[road.edge] / 2 - 0.6
      const clear = !this.occupancy.blocked(road.x - road.dz * side, road.z + road.dx * side)
      x = road.x - road.dz * side * (clear ? 1 : -1)
      z = road.z + road.dx * side * (clear ? 1 : -1)
      heading = Math.atan2(road.dx, road.dz)
    }
    this.calm()
    const { fee, strip } = this.economy.bill(kind)
    this.pay(-fee)
    if (strip) this.combat.strip()
    this.combat.stealth.sneaking = false
    this.player.revive(x, z, heading)
    store.set({ screen: 'loading' })
    await this.travel(x, z, heading)
    this.faceOpen()
    store.set({ screen: 'play' })
    this.input.active = true
    this.notify(
      kind === 'wasted' ? 'Maharana Bhupal Hospital' : 'Hathipol Police Station',
      kind === 'wasted'
        ? `The treatment cost ₹${fee}.`
        : `Bail cost ₹${fee}.${strip ? ' The police kept your weapons.' : ''}`,
      'bad'
    )
  }

  private command(c: Command) {
    switch (c.do) {
      case 'start':
        this.begin(c.fresh).catch(loadFailed)
        break
      case 'resume':
        this.resume()
        break
      case 'pause':
        this.pause('pause')
        break
      case 'openMap':
        this.pause('map')
        break
      case 'quit':
        this.save()
        this.missions.quit()
        this.sound.titleTheme(true)
        this.sound.radio(null)
        this.input.release()
        this.input.active = false
        store.set({ screen: 'title' })
        break
      case 'retry':
        void this.missions.retry(c.fresh)
        break
      case 'plan':
        this.missions.setPlan(c.plan)
        break
      case 'answer':
        this.missions.answer = c.pick
        break
      case 'leaveMission':
        this.missions.quit()
        this.resume()
        break
      case 'continue':
        if (store.state.screen === 'wasted' || store.state.screen === 'busted')
          void this.recoverFrom(store.state.screen)
        else this.resume()
        break
      case 'waypoint':
        this.waypoint = { x: c.x, z: c.z }
        this.routeAt = 0
        store.set({ waypoint: this.waypoint })
        break
      case 'clearWaypoint':
        this.waypoint = null
        store.set({ waypoint: null, route: this.goal ? store.state.route : null })
        break
      case 'startMission':
        void this.missions.startFromMenu(c.id)
        break
      case 'callTaxi':
        void this.taxi(c.x, c.z)
        break
      case 'pickWeapon':
        this.combat.select(c.id)
        break
      case 'buy':
        if (store.state.screen === 'shop') sell(this, c.order)
        break
      case 'cheat':
        if (store.state.screen !== 'play') this.resume()
        if (!this.cheats.tryCode(c.code))
          this.notify('Number Not in Service', 'Check the code and dial again.', 'bad')
        break
      case 'teleport':
        void this.teleport(c.x, c.z)
        break
      case 'revealCheats':
        this.cheats.setReveal(c.on)
        break
      case 'settings':
        this.apply(c.settings)
        break
      case 'switchHero':
        this.switchHero(c.id)
        break
      case 'ledger':
        this.economy.phone(c.act, c.id)
        break
      case 'counter':
        this.economy.command(c)
        break
      case 'call':
        this.missions.contacts.act(c.id, c.action)
        break
      case 'readMessages':
        store.set({
          messages: store.state.messages.map(m => (m.from === c.from ? { ...m, read: true } : m))
        })
        break
      case 'activity':
        this.activities.command(c)
        break
      case 'photo':
        this.sound.play('cameraClick')
        this.missions.photo()
        this.talk.photo()
        break
      case 'sound':
        this.sound.play(
          c.id === 'ok'
            ? 'uiSelect'
            : c.id === 'back'
              ? 'uiBack'
              : c.id === 'shutter'
                ? 'cameraClick'
                : 'uiMove'
        )
        break
    }
  }

  /** Share of the loading bar that building the game has filled. Only the first start has one. */
  private filled = 0.8

  private async begin(fresh: boolean) {
    store.set({ screen: 'loading', loading: { label: 'Waking the city', done: this.filled } })
    // The game never waits for its sound, which slow files or a computer without speakers can hold up.
    void (async () => this.sound.unlock())().catch(e =>
      console.error('Sound could not start, so the game stays silent.', e)
    )
    this.sound.titleTheme(false)
    if (fresh) {
      this.money = 250
      this.missions.restore([], [])
      this.saves.restore({})
      this.combat.strip()
      this.police.reset()
      this.view.sky.hour = 7.6
      this.player.switchTo('veer')
      this.player.health = 100
      this.player.armour = 0
      this.station = 0
      this.waypoint = null
      for (const k in this.stats) this.stats[k] = 0
      store.set({ hero: 'veer', money: this.money, waypoint: null, route: null, messages: [] })
    }
    const save = fresh ? null : savedGame(this.world)
    // The title camera flew elsewhere, so load the streets around the hero before showing them.
    const at = save ?? START
    await this.travel(at.x, at.z, at.heading)
    this.filled = 0
    if (save) this.settleIn(save)
    // Whoever waits by a marker close by stands there when the picture opens.
    await this.missions.refresh()
    this.missions.attend()
    this.resume()
  }

  /** Goes back to play from any card or menu. */
  resume() {
    if (this.elsewhere) {
      this.elsewhere = false
      this.notify('Open in Another Tab', 'The tab you play in last keeps its progress.')
    }
    this.sound.pause(false)
    this.input.clear()
    this.input.active = true
    this.input.capture()
    store.set({ screen: 'play', mission: null })
  }

  private pause(screen: 'pause' | 'map' | 'phone') {
    if (store.state.screen !== 'play') return
    this.input.release()
    this.input.clear()
    this.input.active = false
    if (screen !== 'phone') this.sound.pause(true)
    this.missions.publish()
    this.activities.publish()
    if (screen === 'phone') this.economy.ledger()
    store.set({
      screen,
      stats: [
        ['Distance driven', `${(this.stats.drove / 1000).toFixed(1)} km`],
        ['Distance ridden', `${((this.stats.rode ?? 0) / 1000).toFixed(1)} km`],
        ['Animals harmed', `${this.stats.beasts ?? 0}`],
        ['Thrown by animals', `${this.stats.thrown ?? 0}`],
        ['Distance on foot', `${(this.stats.walked / 1000).toFixed(1)} km`],
        ['Photo spots found', `${this.missions.photos.size} of ${this.missions.spots}`],
        ['Taxi fares', `${this.stats.fares}`],
        ['Times arrested', `${this.stats.arrests}`],
        ['Times wasted', `${this.stats.deaths}`],
        ['Shots fired', `${this.stats.shots ?? 0}`],
        ['Silent takedowns', `${this.stats.takedowns ?? 0}`],
        ['Cheats used', `${this.stats.cheats ?? 0}`]
      ]
    })
  }

  private apply(s: Settings) {
    const q = s.quality !== this.settings.quality
    this.settings = s
    storeSettings(s)
    store.set({ settings: s })
    setVibration(s.vibration)
    this.sound.volume({ master: s.master, music: s.music, effects: s.effects })
    if (q) {
      this.view.setQuality(s.quality)
      // Draw behind the menu for a moment, so new shaders are ready before you return.
      this.covered = 0
    }
    this.fill()
  }

  /** How many vehicles and people the graphics quality allows. */
  private fill() {
    const q = this.settings.quality
    this.traffic.target = q === 'low' ? 26 : q === 'medium' ? 42 : 56
    this.traffic.parkedMax = q === 'low' ? 16 : 21
    this.crowd.target = q === 'low' ? 14 : q === 'medium' ? 24 : 34
  }

  private switchHero(id: HeroId) {
    void this.economy.heroes.fly(id)
  }

  /** Opens the counter at the hardware shop. */
  openShop() {
    this.talk.tell('stallKeeper', 'arms', this.player.pos.clone())
    this.input.release()
    this.input.clear()
    this.input.active = false
    this.sound.play('uiSelect')
    store.set({ screen: 'shop' })
  }

  /** Puts a vehicle back as new: health, glass, and tyres. */
  repair(v: Vehicle) {
    v.repair()
    this.combat.fx.wipe(v)
  }

  /** Moves you anywhere on the map with whatever you drive or ride. The place is loaded and solid before you get control. */
  private async teleport(x: number, z: number) {
    const { player, missions } = this
    if (!this.cheats.has('UDANCHHOO') || this.loading || this.overAt) return
    if (missions.busy || store.state.cinema || player.frozen || player.state === 'dead') {
      this.resume()
      this.notify('Not Now', 'Hear them out first. The map works again after this scene.', 'bad')
      return
    }
    const to = clampToMap(this, x, z)
    // A boat stays behind when no water lies near the place you picked.
    const ship = player.inVehicle && player.vehicle?.spec.class === 'boat'
    const v =
      player.inVehicle && !(ship && !floatNear(this, to.x, to.z, 500)) ? player.vehicle : null
    const { seat } = player
    const mount = this.riding.beast?.kind
    const beast = mount && ridable(mount) ? mount : null
    const cls = v?.spec.class
    const { heading } = player
    let at = to
    // Boats need water and everything else needs land. Aircraft arrive in the sky.
    const wet = openWater(this, to.x, to.z) && !onLandmark(to.x, to.z)
    if (cls === 'boat') at = floatNear(this, to.x, to.z, 500) ?? to
    else if (wet && (beast || (v && cls !== 'air'))) at = shoreNear(this, to.x, to.z)
    const boat = wet && !v && !beast
    if (boat) at = floatNear(this, to.x, to.z, 90) ?? shoreNear(this, to.x, to.z)
    store.set({ screen: 'play' })
    for (let tries = 0; ; tries++) {
      // Travelling clears vehicles you left behind, and a second leg must not take yours.
      if (v) this.traffic.loose.delete(v)
      await this.travel(at.x, at.z, heading)
      store.set({ screen: 'loading', loading: { label: 'Finding your feet', done: 1 } })
      this.input.active = false
      await this.settled()
      let spot: Spot | null
      const { x: ax, z: az } = at
      const ground = this.ground.at(ax, az)
      if (cls === 'air')
        spot = { x: ax, y: Math.max(ground, 0) + (v?.kind === 'plane' ? 170 : 34), z: az, heading }
      else if (cls === 'boat' || (boat && openWater(this, ax, az))) spot = floatNear(this, ax, az)
      else if (v) spot = parkNear(this, ax, az, v.spec)
      else spot = standNear(this, ax, az)
      // The first place may be all rooftops. Its nearest street is never far.
      if (!spot) {
        const r = this.world.nearestRoad(ax, az, 4000, e => this.world.edgeClass[e] <= 6)
        at = r && tries < 2 ? { x: r.x, z: r.z } : START
        continue
      }
      // Around the new spot the ground must be solid too.
      if (Math.hypot(spot.x - ax, spot.z - az) > 90 && tries < 3) {
        at = spot
        continue
      }
      this.arriveAt(spot, v, seat, beast, boat && openWater(this, spot.x, spot.z))
      break
    }
    this.resume()
    this.notify(areaAt(player.pos.x, player.pos.z), 'Udan chhoo!')
  }

  /** Stands, seats, or mounts the hero at the end of a teleport. */
  private arriveAt(
    at: Spot,
    v: Vehicle | null,
    seat: number,
    beast: Ridable | null,
    boat: boolean
  ) {
    const { player } = this
    this.camera.yaw = at.heading
    const near = [...this.fleet.all].filter(
      o => o !== v && Math.hypot(o.position.x - at.x, o.position.z - at.z) < 8
    )
    for (const o of near) {
      if (o.kind === 'airliner') continue
      this.traffic.release(o, false)
      this.fleet.remove(o)
    }
    if (v && this.fleet.all.has(v)) {
      const air = v.spec.class === 'air'
      v.put(at.x, at.y + (air ? 0 : 0.35), at.z, at.heading, v.kind === 'plane' ? 48 : 0)
      player.sit(v, seat)
    } else if (boat) {
      const b = this.fleet.spawn('speedBoat', at.x, at.y + 0.3, at.z, at.heading)
      if (b) {
        this.traffic.loose.add(b)
        player.sit(b)
      }
    } else {
      player.place(at.x, at.z, at.heading, at.y)
      if (beast) {
        const a = this.riding.spawn(beast)
        if (a) this.riding.board(a)
      }
    }
    this.camera.snap({ ...player.focus, heading: at.heading })
  }

  /** Turns the hero, after a trip, to the nearest direction that leaves room for the view behind them. */
  private faceOpen() {
    const { player, camera, ray, physics } = this
    const { x, y, z } = player.pos
    ray.origin.x = x
    ray.origin.y = y + 1.5
    ray.origin.z = z
    ray.dir.y = 0.12
    let best = player.heading
    let most = 0
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const a = player.heading + turn
      ray.dir.x = -Math.sin(a)
      ray.dir.z = -Math.cos(a)
      const hit = physics.world.castRay(ray, 4, true, undefined, GROUP.rayCamera)
      const room = hit?.timeOfImpact ?? 4
      if (room > most + 0.3) {
        most = room
        best = a
      }
    }
    player.heading = best
    camera.snap({ ...player.focus, heading: best })
  }

  /** Waits until everything solid near the hero has its collision, landmarks included. */
  private async settled() {
    const t0 = performance.now()
    let quiet = 0
    while (quiet < 4 && performance.now() - t0 < 12000) {
      await new Promise(r => setTimeout(r, 40))
      quiet = this.pending ? 0 : quiet + 1
    }
    this.physics.refresh()
  }
  /** True while tiles or landmarks near the hero still wait for their collision. */
  private pending = false

  /** Travels to the street nearest a point, on foot. */
  async arrive(x: number, z: number) {
    const n = this.nav.nodeNear(x, z, 1500)
    const at = n < 0 ? { x, z } : { x: this.world.nodes[n * 2], z: this.world.nodes[n * 2 + 1] }
    await this.travel(at.x + 3, at.z, this.player.heading)
    this.faceOpen()
    this.resume()
  }

  private async taxi(x: number, z: number) {
    const fare = taxiFare(Math.hypot(x - this.player.pos.x, z - this.player.pos.z))
    if (this.missions.active || this.police.stars) {
      this.resume()
      this.notify(
        'Taxi Unavailable',
        this.police.stars
          ? 'No driver will come while police are after you.'
          : 'Finish your mission first.',
        'bad'
      )
      return
    }
    if (this.money < fare) {
      this.resume()
      this.notify('Not Enough Money', `This ride costs ₹${fare}.`, 'bad')
      return
    }
    const n = this.nav.nodeNear(x, z, 1500)
    const at = n < 0 ? { x, z } : { x: this.world.nodes[n * 2], z: this.world.nodes[n * 2 + 1] }
    this.pay(-fare)
    this.view.sky.hour =
      (this.view.sky.hour +
        Math.min(1.2, Math.hypot(at.x - this.player.pos.x, at.z - this.player.pos.z) / 24000)) %
      24
    store.set({ screen: 'play' })
    await this.travel(at.x + 3, at.z, this.player.heading)
    this.faceOpen()
    this.resume()
    this.notify('You Have Arrived', `${areaAt(at.x, at.z)}. The ride cost ₹${fare}.`, 'info')
  }

  private readonly frame = (now: number) => {
    requestAnimationFrame(this.frame)
    // The browser can stamp a frame a little before the clock that set last. A frame without time would drop its key presses.
    if (now <= this.last) return
    // A screen faster than the graphics card gets a new picture on every second or third refresh, at an even rhythm.
    if (this.view.pace.beat(now)) return
    const real = Math.min(0.1, (now - this.last) / 1000)
    this.last = now
    const screen = store.state.screen
    const live =
      screen === 'play' ||
      screen === 'phone' ||
      screen === 'desk' ||
      screen === 'wasted' ||
      screen === 'busted'
    const { view, player, input } = this
    this.slow += (this.slowTo - this.slow) * Math.min(1, real * (this.overAt ? 6 : 18))
    this.stop = Math.max(0, this.stop - real)
    const dt = live && !this.loading ? real * this.slow * (this.stop > 0 ? 0.08 : 1) : 0
    this.time += dt
    input.poll(real)
    if (screen === 'play') this.keys()
    this.solids()
    if (dt > 0) {
      view.sky.hour = (view.sky.hour + dt / 120) % 24
      for (let i = this.timers.length - 1; i >= 0; i--)
        if (this.time >= this.timers[i].at) this.timers.splice(i, 1)[0].run()
      player.control(dt)
      this.missions.update(dt)
      this.activities.update(dt)
      this.police.update(dt)
      this.gang.update(dt)
      this.cheats.update(dt)
      const alpha = this.physics.step(dt, h => {
        player.step(h)
        this.traffic.step(h)
        this.fleet.step(h)
      })
      this.fleet.update(dt, alpha, view.camera, this.night)
      player.update(dt, alpha)
      this.talk.update(dt)
      this.life.update(dt)
      this.crowd.update(dt)
      this.contacts.update()
      this.debris.update(dt)
      this.traffic.update(dt)
      this.street.update(dt)
      this.ladders.update()
      this.police.seatCrew()
      this.rideAlong()
      this.fauna.update(dt)
      this.riding.carry()
      this.combat.update(dt)
      this.foes.update(dt)
      this.host.update()
      this.markers.update(dt)
      this.weather.update(dt)
      this.economy.update(dt, real)
      this.cables.update()
      this.people.eyes = this.camera.first ? player.person : null
      this.people.update(dt, view.camera)
      this.track(dt)
    } else if (screen === 'title' || screen === 'loading' || screen === 'switch') {
      this.fleet.update(0, 0, view.camera, this.night)
      this.people.update(real, view.camera)
    }
    if (screen === 'title') this.flyover(now / 1000)
    else if (screen !== 'loading')
      this.camera.update(
        real,
        player.focus,
        input,
        this.settings,
        player.aiming && !player.inVehicle,
        player.shell?.body ?? null
      )
    else this.camera.update(0.016, player.focus, input, this.settings, false, null)
    const eye = view.camera.position
    const lake = this.world.shoreAt(eye.x, eye.z) < 0 && this.world.waterLevel(eye.x, eye.z)
    view.sky.murk = lake !== false && eye.y < lake ? 1 : 0
    shared.uSubject.value = Math.min(
      16,
      view.camera.position.distanceTo(player.pos) - (player.inVehicle ? 1 : 0.4)
    )
    view.focus.set(
      view.camera.position.x * 0.4 + player.pos.x * 0.6,
      player.pos.y,
      view.camera.position.z * 0.4 + player.pos.z * 0.6
    )
    if (screen === 'title') view.focus.copy(view.camera.position)
    this.hearing(dt)
    this.publish()
    this.grounding()
    this.shading(real)
    // The pause menu and the map hide the city once they have faded in, so it need not be drawn.
    const hidden = screen === 'pause' || screen === 'map'
    this.covered = hidden ? this.covered + real : 0
    if (this.covered < 0.3) view.render(hidden ? 0 : real)
    input.end()
    this.measure(now)
  }

  private shadeSpot = 0
  /** Feels out how much of the street ahead lies in shade, one ray a frame. The picture opens up for it as eyes do. */
  private shading(dt: number) {
    const { ray, view } = this
    const sun = shared.uSunDir.value
    const { forward } = this.camera
    const i = this.shadeSpot
    this.shadeSpot = (i + 1) % 12
    const ahead = (i % 4) * 5
    const side = (Math.floor(i / 4) - 1) * 3
    ray.origin.x = this.player.pos.x + forward.x * ahead + forward.z * side
    ray.origin.y = this.player.pos.y + 1.5
    ray.origin.z = this.player.pos.z + forward.z * ahead - forward.x * side
    ray.dir.x = sun.x
    ray.dir.y = sun.y
    ray.dir.z = sun.z
    const hit = this.physics.world.castRay(ray, 150, true, undefined, GROUP.rayWorld)
    view.sky.shade += ((hit ? 1 : 0) - view.sky.shade) * Math.min(1, dt * 1.2)
  }

  /** Seconds that a menu has covered the whole screen. */
  private covered = 0

  /** A slow glide along the City Palace behind the title, or around you when you saved far away. */
  private flyover(t: number) {
    const c = this.view.camera
    const p = this.player.pos
    const near = Math.hypot(p.x, p.z) < 2600
    const [x, z] = near ? [0, 40] : [p.x, p.z]
    const y = this.ground.at(x, z)
    // The camera swings back and forth over the lake, so the palace always fills the frame.
    const a = Math.sin(t * 0.03) * 0.75 + Math.PI
    const r = near ? 285 : 130
    c.position.set(x + Math.cos(a) * r, y + 38 + Math.sin(t * 0.07) * 9, z + Math.sin(a) * r)
    c.lookAt(x - 60 * Math.sin(a), y + 14, z - 70)
    if (c.fov !== 42) {
      c.fov = 42
      c.updateProjectionMatrix()
    }
  }

  private keys() {
    const { input } = this
    if (input.hit('pause')) this.pause('pause')
    else if (input.hit('map')) this.pause('map')
    else if (input.hit('phone')) this.pause('phone')
    if (input.hit('camera')) this.camera.cycle()
    if (input.hit('special')) this.economy.heroes.toggle()
    const wheel = input.held('wheel') && !(this.player.inVehicle && padInUse())
    if (wheel !== store.state.wheelOpen) store.set({ wheelOpen: wheel })
    const hero = input.held('hero') && !this.missions.active
    if (hero !== store.state.heroOpen) store.set({ heroOpen: hero })
    this.slowTo = this.overAt
      ? 0.32
      : wheel || hero
        ? 0.25
        : this.cheats.tempo * this.tempo * this.economy.heroes.tempo
    if (this.player.state === 'foot' && input.hit('horn')) this.riding.whistle()
    if (this.player.state === 'riding' && input.hit('horn')) this.riding.coax()
    const v = this.player.vehicle
    if (v && this.player.inVehicle) {
      if (input.hit('horn')) {
        this.traffic.hooted(v)
        this.fauna.startle(v.position, 13, 0.7)
        this.leanAt = this.time + 0.24
        if (this.economy.horn(v)) this.leanAt = 1e9
        else press(this, v, false)
      }
      // Keep the key down to lean on the horn.
      if (input.held('horn') && this.time > this.leanAt) {
        this.leanAt = this.time + 0.95
        press(this, v, true)
      }
      if (input.hit('radio') && v.spec.class !== 'air') {
        this.station = (this.station + 1) % (this.sound.stations.length + 1)
        this.sound.radio(this.sound.stations[this.station]?.id ?? null)
      }
    }
  }

  /** Adds collision for nearby tiles and landmarks, a piece a frame, and drops distant ones. */
  private solids() {
    // Behind a loading screen a whole tile goes in at once.
    const add = this.loading ? 'addStatic' : 'growStatic'
    const { x, z } = this.player.pos
    let best = 1e9
    let pick: { key: string; run: () => void } | null = null
    for (const t of this.streamer.nearTiles()) {
      if (!t.solid) continue
      const key = `${t.tx}:${t.tz}`
      const x0 = this.world.h.x0 + t.tx * 256
      const z0 = this.world.h.z0 + t.tz * 256
      const d = Math.hypot(Math.max(x0 - x, 0, x - x0 - 256), Math.max(z0 - z, 0, z - z0 - 256))
      if (this.physics.hasStatic(key)) continue
      const { solid } = t
      if (d < 150 && d < best) {
        best = d
        pick = { key, run: () => this.physics[add](key, solid) }
      }
    }
    for (const l of this.streamer.landmarks) {
      const d = Math.hypot(l.x - x, l.z - z)
      const key = `landmark:${l.name}`
      if (d > 900) this.physics.removeStatic(key)
      else if (d < 700 && !this.physics.hasStatic(key) && d < best) {
        best = d
        pick = { key, run: () => this.physics[add](key, l.solid) }
      }
    }
    this.pending = !!pick
    pick?.run()
  }

  private rideAlong() {
    for (const [n, s] of this.seats) {
      if (n.gone || !this.fleet.all.has(s.v)) {
        this.seats.delete(n)
        continue
      }
      this.settle(n.person, s.v, s.seat)
      if (!s.seat) n.person.steering(s.v.steer, s.v.speed)
      s.v.seatMatrix(s.seat, M)
      M.decompose(n.person.root.position, n.person.root.quaternion, S)
      n.pos.copy(s.v.position)
      n.speed = 0
    }
  }

  /** Distance records for the Stats page. */
  private track(dt: number) {
    const { player } = this
    const d = player.speed * dt
    if (player.inVehicle) this.stats.drove += d
    // Riding keeps its own count.
    else if (player.state === 'riding') return
    else this.stats.walked += d
  }

  private hearing(dt: number) {
    const { player, sound, view } = this
    sound.listener(view.camera.position, this.camera.forward)
    this.ambience.update(dt)
    const v = player.inVehicle ? player.vehicle : null
    this.tyres(v)
    if (!v) return
    if (!this.engine) this.engine = { v, e: sound.engine(this.ambience.engineFor(v.kind)) }
    this.engine.e.set({
      rpm: v.rpm,
      // The driver lifts off between gears.
      load: 'shift' in v.sim && v.sim.shift > 0 ? 0.05 : Math.abs(v.input.throttle),
      at: null,
      gain: this.talk.shouted ? 0.6 : 1,
      pitch: this.ambience.pitchOf(v.kind)
    })
  }

  /** The wheels of your own vehicle: rolling, sliding, and changing gear, on asphalt or on dirt. */
  private tyres(v: Vehicle | null) {
    const { sound } = this
    const wheels = !!v && v.spec.class !== 'boat' && v.spec.class !== 'air'
    const { soft } = this.ambience
    const at = v?.position ?? this.player.pos
    const slip = wheels ? v.slip : 0
    const roll = wheels && !v.airborne ? Math.min(1, Math.abs(v.speed) / 32) ** 1.4 * 0.55 : 0
    sound.skid(soft ? 0 : slip)
    sound.loop('dirt', 'mine', soft ? Math.min(1, slip) * 0.6 : 0, at)
    sound.loop('road', 'mine', soft ? 0 : roll, at, 0.8 + roll * 0.6)
    sound.loop('gravel', 'mine', soft ? roll * 1.3 : 0, at, 0.8 + roll * 0.6)
    const shifts = !!v && 'shift' in v.sim && v.sim.shift > 0
    if (shifts && !this.shifted && v.spec.class !== 'bike')
      sound.play('gearShift', { at, gain: 0.5 })
    this.shifted = shifts
  }
  private shifted = false
  /** When the horn sounds again while you hold it. */
  private leanAt = 0

  /** Sends changed values to the interface. */
  private publish() {
    const { player, view } = this
    const now = performance.now()
    if (this.overAt) view.output.grey = Math.min(1, 1 - (this.overAt - this.time) / 1.5)
    view.output.hurt = Math.max(0, 0.75 - player.health / 60)
    const v = player.vehicle
    store.set({
      health: player.health / 100,
      armour: player.armour / 100,
      stamina: player.breath < 1 ? player.breath : player.stamina,
      me: { x: player.pos.x, z: player.pos.z, heading: Math.PI - player.heading },
      view: Math.PI - this.camera.yaw,
      aiming: player.aiming,
      ...(v && player.inVehicle
        ? {
            vehicle: {
              name: v.spec.name,
              speed: Math.abs(v.speed) * 3.6,
              gear: v.gear,
              damage: 1 - v.health,
              station: v.spec.class === 'air' ? '' : this.stationName(),
              altitude:
                v.spec.class === 'air'
                  ? v.position.y - this.ground.at(v.position.x, v.position.z)
                  : undefined
            }
          }
        : {})
    })
    this.riding.publish()
    if (this.time > this.saveAt && store.state.screen === 'play') {
      // Closing the tab saves too, but a crash or a flat battery would not.
      if (this.saveAt) this.save()
      this.saveAt = this.time + 60
    }
    if (now > this.publishAt) {
      this.publishAt = now + 400
      const { x, z } = player.pos
      const place = { street: streetAt(this.world, x, z), area: areaAt(x, z) }
      const old = store.state.place
      store.set({
        clock: Math.floor(view.sky.hour * 60),
        ...(place.area !== old.area || place.street !== old.street ? { place } : {})
      })
    }
    if (now > this.promptAt) {
      this.promptAt = now + 100
      this.prompt()
    }
    if (now > this.blipsAt) {
      this.blipsAt = now + 120
      this.missions.nudge()
      const blips: Blip[] = [
        ...this.missions.blips(),
        ...this.markers.blips(),
        ...this.economy.blips(),
        ...this.activities.blips(),
        ...this.fauna.keepers.blips()
      ]
      let i = 0
      for (const p of this.police.blips())
        blips.push({ id: `cop-${i++}`, x: p.x, z: p.z, kind: 'police', label: 'Police' })
      if (this.goal)
        blips.push({
          id: 'goal',
          x: this.goal.x,
          z: this.goal.z,
          kind: this.goal.kind,
          label: this.goal.label,
          pinned: true
        })
      store.set({ blips })
    }
    this.guide()
  }

  /** Keeps the route line up to date without searching every frame. */
  private guide() {
    const to = this.goal ?? this.waypoint
    if (!to || this.time < this.routeAt) return
    const { x, z } = this.player.pos
    if (this.waypoint && !this.goal && Math.hypot(x - to.x, z - to.z) < 18) {
      this.waypoint = null
      store.set({ waypoint: null, route: null })
      return
    }
    if (
      this.routeFrom.distanceTo(V2.set(x, z)) < 25 &&
      this.routeTo.distanceTo(V2.set(to.x, to.z)) < 5
    )
      return
    this.routeAt = this.time + 1.6
    this.routeFrom.set(x, z)
    this.routeTo.set(to.x, to.z)
    // Boats and aircraft go straight there. The road route would only mislead.
    const cls = this.player.inVehicle ? this.player.vehicle?.spec.class : null
    const free = cls === 'air' || cls === 'boat'
    store.set({
      route: free ? new Float32Array([x, z, to.x, to.z]) : this.nav.line(x, z, to.x, to.z)
    })
  }

  private prompt() {
    const { player } = this
    let text = ''
    if (player.state === 'foot' && !player.frozen && !player.carried) {
      text = this.activities.prompt() || this.missions.prompt()
      const near = this.vehicleNear(player.pos, 4.2)
      const beast = this.riding.near(player.pos, near ? Math.min(2.4, near.d) : 2.4)
      if (!text && beast) text = `Press {F} to ride the ${beast.kind}`
      // After a few rides you know the button, and streets are full of vehicles.
      else if (
        !text &&
        near &&
        ((this.stats.boarded ?? 0) < 5 || this.markers.wants(near.v.position))
      )
        text = `Press {F} to ${this.named(near.v)}`
    } else if (player.wiring > 0 && player.inVehicle) text = 'Hot-wiring the engine…'
    else if (player.inVehicle) text = this.activities.prompt() || this.missions.prompt()
    else if (player.state === 'riding') text = this.riding.prompt()
    if (player.state === 'foot' && !player.frozen && !this.missions.speaking)
      text = this.fauna.dogs.prompt(text)
    const law = this.police.prompt
    if (law) text = law
    store.set({ prompt: text || this.hints.text() })
  }

  /** What **F** does with a vehicle. The one a mission waits for keeps the words of the goal. */
  private named(v: Vehicle) {
    const { objective } = store.state
    if (this.markers.wants(v.position) && /^(Get|Take) /.test(objective))
      return objective[0].toLowerCase() + objective.slice(1)
    return `${v.spec.class === 'bike' ? 'ride' : 'get in'} the ${v.spec.name}`
  }

  /** Counts frames for the frame rate readout. */
  private measure(now: number) {
    this.frames++
    if (now - this.fpsAt < 1000) return
    const fps = (this.frames * 1000) / (now - this.fpsAt)
    this.frames = 0
    this.fpsAt = now
    if (this.settings.showFps || store.state.fps)
      store.set({ fps: this.settings.showFps ? Math.round(fps) : 0 })
  }
}

const V2 = new THREE.Vector2()
