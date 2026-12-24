import * as THREE from 'three'
import type { Vehicle } from '../vehicles'
import { COVER, ROAD } from '../world/data'
import { onLandmark } from '../world/landmarks/clear'
import type { Game } from './game'
import type { Npc } from './npc'
import type { Car } from './traffic'

/** One piece of bad driving by the player, for whoever wants to shout about it. */
export interface Fright {
  /**
   * pass: went by too close at speed. swerve: forced a driver to brake or dodge. bump: hit a vehicle.
   * wrongWay: drives against the traffic. footpath: drives where people walk.
   */
  kind: 'pass' | 'swerve' | 'bump' | 'wrongWay' | 'footpath'
  /** Where the frightened person or vehicle is. Reused, so copy it to keep it. */
  at: THREE.Vector3
  /** How bad it was, from 0 to 1. */
  how: number
  /** The traffic vehicle it happened to, with its riders. Null for people on foot. */
  car: Car | null
  /** The person on foot it happened to. Null for vehicles. */
  npc: Npc | null
}

/** Seconds before the same vehicle or person complains again. */
const REST = 7
const FAST = 9
const clamp = THREE.MathUtils.clamp

/** Watches how the player drives and tells listeners who got a fright. */
export class Reckless {
  /** Add a function here to hear about bad driving. */
  readonly listeners = new Set<(f: Fright) => void>()
  private readonly event: Fright = {
    kind: 'pass',
    at: new THREE.Vector3(),
    how: 0,
    car: null,
    npc: null
  }
  private readonly told = new WeakMap<object, number>()
  private lookAt = 0
  private against = 0
  private kerb = 0

  constructor(private readonly g: Game) {}

  /** Passengers in the player's vehicle duck when it crashes or when it is thrown about, and one of them says so. */
  aboard(v: Vehicle, how: number) {
    const { g } = this
    if (how < 0.3) return
    for (const [n, s] of g.seats) {
      if (s.v !== v || !s.seat || n.gone) continue
      n.person.play('cower', { upper: true })
      g.later(0.9 + how, () => n.person.stop('cower'))
      if (g.time < this.cryAt) continue
      this.cryAt = g.time + 6
      g.talk.speak(n, how > 0.6 ? 'scared' : 'nearmiss', true, 1.2)
    }
  }
  private cryAt = 0

  /** Tells every listener. Returns false when this person or vehicle complained a moment ago. */
  tell(kind: Fright['kind'], how: number, who: Car | Npc) {
    const { time } = this.g
    const key = 'v' in who ? who.v : who
    if (time < (this.told.get(key) ?? 0)) return false
    this.told.set(key, time + REST)
    const { event: e } = this
    e.kind = kind
    e.how = clamp(how, 0, 1)
    e.car = 'v' in who ? who : null
    e.npc = 'v' in who ? null : who
    e.at.copy('v' in who ? who.v.position : who.pos)
    for (const f of this.listeners) f(e)
    return true
  }

  update(cars: readonly Car[]) {
    const { time, player } = this.g
    if (time < this.lookAt) return
    this.lookAt = time + 0.1
    const v = player.vehicle
    const speed = v ? Math.abs(v.speed) : 0
    if (!v || !player.inVehicle || speed < 5 || v.spec.class === 'boat' || v.spec.class === 'air') {
      this.against = this.kerb = 0
      return
    }
    if (speed > FAST) this.passes(v, speed, cars)
    this.lanes(v, speed, cars)
  }

  /** Finds who the vehicle brushed past in the last moment. */
  private passes(v: Vehicle, speed: number, cars: readonly Car[]) {
    const way = v.heading + (v.speed < 0 ? Math.PI : 0)
    const [s, c] = [Math.sin(way), Math.cos(way)]
    const { x: wide, z: long } = v.spec.size
    /** Clear space beside the vehicle in metres, or null when they aren't level with it. */
    const beside = (x: number, z: number, half: number, reach: number) => {
      const [dx, dz] = [x - v.position.x, z - v.position.z]
      if (Math.abs(dx * s + dz * c) > long / 2 + reach) return null
      return Math.abs(dx * c - dz * s) - wide / 2 - half
    }
    for (const q of cars) {
      if (q.v.mode !== 'rail') continue
      const closing = Math.abs(speed - q.speed * Math.cos(q.heading - way))
      if (closing < 7) continue
      const gap = beside(q.x, q.z, q.v.spec.size.x / 2, q.v.spec.size.z / 2)
      if (gap !== null && gap < 0.9 && gap > -0.4)
        this.tell('pass', (closing / 28) * (1.3 - gap), q)
    }
    for (const n of this.g.crowd.all) {
      if (!n.alive || n.downFor > 0 || this.g.seats.has(n)) continue
      if (Math.abs(n.pos.y - v.position.y) > 2.5) continue
      const gap = beside(n.pos.x, n.pos.z, 0.25, 0.8)
      if (gap !== null && gap < 1.2) this.tell('pass', (speed / 24) * (1.4 - gap), n)
    }
  }

  /** Notices driving against the traffic and along the footpath. */
  private lanes(v: Vehicle, speed: number, cars: readonly Car[]) {
    const { world: w, crowd } = this.g
    const { x, z } = v.position
    const r = w.nearestRoad(x, z, 14, e => w.edgeClass[e] <= ROAD.street)
    if (!r) {
      this.against = this.kerb = 0
      return
    }
    const half = w.edgeWidth[r.edge] / 2
    const along = Math.sin(v.heading) * r.dx + Math.cos(v.heading) * r.dz
    // Metres right of the middle, seen in the direction of travel.
    const right = ((z - r.z) * r.dx - (x - r.x) * r.dz) * Math.sign(along)
    const wrong =
      w.edgeFlags[r.edge] & 1 ? along < -0.7 : Math.abs(along) > 0.8 && half > 2.6 && right > 1.1
    this.against = wrong && r.d < half ? this.against + 0.1 : 0
    const cover = w.coverAt(x, z)
    const town = cover === COVER.urban || cover === COVER.paved || cover === COVER.suburb
    this.kerb =
      town && r.d > half + 0.2 && r.d < half + 4 && !onLandmark(x, z) ? this.kerb + 0.1 : 0
    if (this.against > 1.2) {
      const near = closest(cars, q => (q.v.mode === 'rail' ? q.v.position : null), v.position, 28)
      if (near && this.tell('wrongWay', speed / 24, near)) this.against = 0
    }
    if (this.kerb > 0.4) {
      const near = closest(crowd.all, n => (n.alive ? n.pos : null), v.position, 14)
      if (near && this.tell('footpath', speed / 16, near)) this.kerb = 0
    }
  }
}

/** The nearest item within reach. at returns null for ones to skip. */
function closest<T>(
  list: readonly T[],
  at: (t: T) => THREE.Vector3 | null,
  to: THREE.Vector3,
  reach: number
) {
  let best: T | null = null
  let d = reach
  for (const t of list) {
    const p = at(t)
    const q = p ? p.distanceTo(to) : 1e9
    if (q < d) {
      d = q
      best = t
    }
  }
  return best
}
