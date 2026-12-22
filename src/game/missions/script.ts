import * as THREE from 'three'
import type { LookId } from '../../people'
import type { Vehicle, VehicleKind } from '../../vehicles'
import { Driver } from '../driver'
import type { Game } from '../game'
import type { Npc } from '../npc'
import { type Blip, type HeroId, store, type WeaponId } from '../store'

/** Thrown to unwind a mission. text is shown on the failed card, and is empty when the player quits. */
export class MissionEnd extends Error {
  constructor(readonly text: string) {
    super(text)
  }
}

export interface MissionDef {
  id: string
  title: string
  giver: string
  brief: string
  hero: HeroId
  reward: number
  /** Where the marker stands. */
  x: number
  z: number
  /** Hour of the day the mission starts at, or null to keep the clock. */
  hour?: number
  /** Missions that must be finished first. */
  after: string[]
  run: (m: Script) => Promise<void>
}

type Test = () => boolean

const EYES = new THREE.Vector3()

interface GoOptions {
  radius?: number
  text?: string
  label?: string
  /** The vehicle you must arrive in. */
  vehicle?: Vehicle
  /** Stop within this speed in m/s. */
  stop?: boolean
  kind?: Blip['kind']
}

/** Everything a mission script can do. Each method returns once its part of the story is over. */
export class Script {
  private ended: MissionEnd | null = null
  private readonly waiting: { test: Test; ok: () => void; no: (e: MissionEnd) => void }[] = []
  private readonly people: Npc[] = []
  private readonly vehicles: Vehicle[] = []
  private readonly props: THREE.Object3D[] = []
  private readonly rules: { test: Test; text: string }[] = []
  readonly drivers: {
    d: Driver
    to: () => THREE.Vector3 | { x: number; z: number }
    speed: () => number
  }[] = []
  private limit: number | null = null
  private readonly loops: ((dt: number) => void)[] = []
  /** Seconds since the mission began. */
  clock = 0

  constructor(readonly g: Game) {}

  /** Runs once a frame. */
  update(dt: number) {
    if (this.ended) return
    this.clock += dt
    if (this.limit !== null) {
      this.limit -= dt
      store.set({ timer: Math.max(0, this.limit) })
      if (this.limit <= 0) {
        this.end(new MissionEnd('You ran out of time.'))
        return
      }
    }
    for (const r of this.rules)
      if (r.test()) {
        this.end(new MissionEnd(r.text))
        return
      }
    for (const k of this.drivers) {
      const t = k.to()
      k.d.update(dt, t.x, t.z, k.speed())
    }
    for (const f of this.loops) f(dt)
    for (let i = this.waiting.length - 1; i >= 0; i--)
      if (this.waiting[i].test()) {
        const w = this.waiting.splice(i, 1)[0]
        w.ok()
      }
  }

  /** Stops the script and rejects whatever it is waiting for. */
  end(e: MissionEnd) {
    if (this.ended) return
    this.ended = e
    for (const w of this.waiting.splice(0)) w.no(e)
  }

  fail(text: string): never {
    throw new MissionEnd(text)
  }

  /** Waits until a test passes. */
  until(test: Test) {
    if (this.ended) return Promise.reject(this.ended)
    return new Promise<void>((ok, no) => this.waiting.push({ test, ok, no }))
  }

  wait(seconds: number) {
    const t = this.clock + seconds
    return this.until(() => this.clock >= t)
  }

  /** Fails the mission as soon as a test passes. Returns a function that lifts the rule. */
  failIf(test: Test, text: string) {
    const r = { test, text }
    this.rules.push(r)
    return () => {
      const i = this.rules.indexOf(r)
      if (i >= 0) this.rules.splice(i, 1)
    }
  }

  /** Runs a function every frame until the mission ends. */
  always(f: (dt: number) => void) {
    this.loops.push(f)
  }

  /** Starts a countdown, or stops it with null. */
  timer(seconds: number | null) {
    this.limit = seconds
    store.set({ timer: seconds })
  }

  /** Seconds left on the countdown. */
  get left() {
    return this.limit ?? 0
  }

  objective(text: string) {
    store.set({ objective: text })
  }

  counter(label: string, value: number, of: number) {
    store.set({ counter: of ? { label, value, of } : null })
  }

  private partner: Npc | null = null

  /** A line of dialogue, held long enough to read. Close conversations get film shots, and E skips a line. */
  async say(who: string, text: string, speaker?: Npc | null) {
    const { g } = this
    const p = g.player
    if (speaker) this.partner = speaker
    const other = this.partner
    const film =
      !!other &&
      !other.gone &&
      other.alive &&
      !g.seats.has(other) &&
      p.state === 'foot' &&
      other.pos.distanceTo(p.pos) < 7 &&
      !this.fighting
    if (film && other)
      this.frame(
        speaker ? other.pos : p.pos,
        speaker ? p.pos : other.pos,
        speaker ? other.person.height : p.person.height
      )
    store.set({ subtitle: { who, text }, cinema: film })
    const body = speaker?.person ?? (film ? p.person : null)
    body?.play('talk', { upper: true, loop: true })
    if (film) p.frozen = true
    const until = this.clock + 1.4 + text.length * 0.048
    const from = this.clock + 0.35
    try {
      await this.until(() => {
        if (film && other) {
          // Both turn to face each other while they talk.
          other.face(p.pos.x, p.pos.z, 1 / 60)
          p.turnTo(other.pos.x, other.pos.z)
          other.person.lookAt(EYES.copy(p.pos).setY(p.pos.y + 1.62))
          p.person.lookAt(EYES.copy(other.pos).setY(other.pos.y + other.person.height * 0.92))
        }
        return (
          this.clock >= until || (this.clock > from && (g.input.hit('use') || g.input.hit('jump')))
        )
      })
    } finally {
      body?.stop('talk')
      store.set({ subtitle: null })
      if (film) {
        // Hold the shot for a beat, in case another line follows.
        const mine = g.camera.shot
        g.later(0.12, () => {
          if (g.camera.shot !== mine) return
          g.camera.shot = null
          p.frozen = false
          store.set({ cinema: false })
        })
      }
    }
  }

  private get fighting() {
    return this.people.some(n => n.alive && this.g.gang.isAwake(n))
  }

  /** Frames one person over the other's shoulder, on whichever side has room. */
  private frame(who: THREE.Vector3, from: THREE.Vector3, height: number) {
    const dx = from.x - who.x
    const dz = from.z - who.z
    const l = Math.hypot(dx, dz) || 1
    const look = new THREE.Vector3(who.x, who.y + height * 0.9, who.z)
    let eye = new THREE.Vector3()
    for (const side of [0.62, -0.62, 1.1, -1.1]) {
      const reach = Math.min(1.75, l * 0.85)
      eye = new THREE.Vector3(
        who.x + (dx / l) * reach - (dz / l) * side,
        who.y + height * 0.93,
        who.z + (dz / l) * reach + (dx / l) * side
      )
      if (!this.g.solidAt(eye.x, eye.z, eye.y - 1.05)) break
    }
    this.g.camera.shot = { eye, look, fov: 34 }
  }

  /** Sends the player to a place, with a beacon and a route on the map. */
  async goTo(x: number, z: number, o: GoOptions = {}) {
    const { g } = this
    const r = o.radius ?? 5
    if (o.text) this.objective(o.text)
    const beacon = g.markers.beacon(x, z, r)
    g.setGoal({ x, z, label: o.label ?? 'Objective', kind: o.kind ?? 'objective' })
    try {
      await this.until(() => {
        const p = g.player
        if (Math.hypot(p.pos.x - x, p.pos.z - z) > r + (p.inVehicle ? 1.5 : 0)) return false
        if (o.vehicle && p.vehicle !== o.vehicle) return false
        return !o.stop || (p.inVehicle ? Math.abs(p.vehicle?.speed ?? 0) < 1.5 : true)
      })
    } finally {
      beacon()
      g.setGoal(null)
    }
    if (o.text) this.objective('')
  }

  /** Waits for the player to take the wheel of a vehicle. */
  async board(v: Vehicle, text: string) {
    this.objective(text)
    const stop = this.track(v, 'objective', v.spec.name)
    try {
      await this.until(() => this.g.player.vehicle === v && this.g.player.inVehicle)
    } finally {
      stop()
    }
    this.objective('')
  }

  /** Keeps a blip and an arrow on something that moves. Returns a function that removes them. */
  track(o: Vehicle | Npc, kind: Blip['kind'], label: string) {
    return this.g.markers.follow('pos' in o ? o.pos : o.position, kind, label)
  }

  /** Parks a vehicle in the world. A spot inside a building moves to the nearest street. */
  vehicle(kind: VehicleKind, x: number, z: number, heading: number, o?: { color?: number }) {
    const { g } = this
    if (g.occupancy.blocked(x, z)) {
      const r = g.world.nearestRoad(x, z, 80, e => g.world.edgeClass[e] <= 5)
      if (r) {
        x = r.x
        z = r.z
        heading = Math.atan2(r.dx, r.dz)
      }
    }
    const wet = g.world.shoreAt(x, z) < 0
    const v = g.fleet.spawn(
      kind,
      x,
      (wet ? g.world.waterLevel(x, z) : g.surface(x, z)) + 0.4,
      z,
      heading,
      { ...o, mode: 'rest' }
    )
    this.vehicles.push(v)
    return v
  }

  actor(look: LookId, x: number, z: number, heading: number) {
    const n = this.g.crowd.spawnNpc(look, x, z, heading)
    n.keep = true
    n.mood = 'scripted'
    n.team = 'friend'
    this.people.push(n)
    return n
  }

  /** A hostile who fights as soon as wake is called. */
  enemy(
    look: LookId,
    x: number,
    z: number,
    heading: number,
    weapon: WeaponId = 'fists',
    health = 70
  ) {
    const n = this.actor(look, x, z, heading)
    n.team = 'gang'
    n.health = health
    n.armed = weapon !== 'fists' && weapon !== 'lathi'
    this.g.combat.arm(n.person, `gang${n.person.seed}`, weapon)
    this.g.gang.add(n, weapon)
    return n
  }

  /** Waits until every listed enemy is out of the fight, with a counter. */
  async defeat(list: Npc[], text: string) {
    this.objective(text)
    for (const n of list) this.g.gang.wake(n)
    const stops = list.map(n => this.track(n, 'enemy', 'Enemy'))
    const live = list.map(() => true)
    try {
      await this.until(() => {
        let left = 0
        list.forEach((n, i) => {
          if (n.alive && !n.gone) left++
          else if (live[i]) {
            live[i] = false
            stops[i]()
          }
        })
        this.counter('Defeated', list.length - left, list.length)
        return left === 0
      })
    } finally {
      for (const s of stops) s()
      this.counter('', 0, 0)
    }
    this.objective('')
  }

  /** Gives a vehicle an AI driver that heads for a moving target. */
  chase(
    v: Vehicle,
    to: () => THREE.Vector3 | { x: number; z: number },
    speed: () => number = () => 0
  ) {
    const d = new Driver(this.g, v)
    this.drivers.push({ d, to, speed })
    return d
  }

  /** Seats someone in a vehicle for the rest of the mission. */
  seat(n: Npc, v: Vehicle, seat: number) {
    this.g.seats.set(n, { v, seat })
  }

  unseat(n: Npc) {
    this.g.unseat(n)
  }

  prop(o: THREE.Object3D) {
    this.g.view.scene.add(o)
    this.props.push(o)
    return o
  }

  /** Lets a vehicle stay in the world after the mission. */
  keepVehicle(v: Vehicle) {
    const i = this.vehicles.indexOf(v)
    if (i >= 0) this.vehicles.splice(i, 1)
    this.g.traffic.loose.add(v)
  }

  /** Clears everything the mission put in the world. */
  dispose() {
    this.timer(null)
    this.counter('', 0, 0)
    store.set({ objective: '', subtitle: null, cinema: false })
    this.g.camera.shot = null
    for (const n of this.people) {
      this.g.unseat(n)
      this.g.gang.remove(n)
      if (n.gone) continue
      n.keep = false
      if (n.alive) {
        n.person.stop()
        n.mood = 'calm'
        if (n.team === 'gang') n.setMood('flee')
        n.team = 'civilian'
      }
    }
    for (const v of this.vehicles) {
      v.input.throttle = 0
      v.input.handbrake = true
      this.g.traffic.loose.add(v)
    }
    for (const o of this.props) this.g.view.scene.remove(o)
    this.g.setGoal(null)
    this.g.markers.clear()
  }
}
