import type { Vehicle, VehicleKind } from '../../vehicles'
import { SPECS } from '../../vehicles'
import type { Game } from '../game'
import { fields, num } from '../save'
import {
  type Build,
  insurancePrice,
  LAMPS,
  papersPrice,
  readBuild,
  towPrice,
  tuned,
  VALUE
} from './build'
import { elapsed } from './hours'
import type { Economy } from './index'

/** Where a vehicle of yours waits: parked at a spot, or in the tow yard. */
type Spot = { x: number; z: number; heading: number } | 'yard'

/** A vehicle with papers in your name. It stays yours until you sell it or lose it uninsured. */
export interface Ride {
  id: number
  kind: VehicleKind
  build: Build
  health: number
  insured: boolean
  spot: Spot
  /** The home whose parking it stands in. Those are never towed. */
  home?: string
  /** You sat in it when the game was saved. */
  driven?: boolean
  /** Hours of game time since you left it on a street. */
  left: number
}

/** Most vehicles one person can register. */
export const MOST = 12
const NEAR = 105
/** Game hours before a vehicle left on a street goes to the yard. */
const PATIENCE = 36

/** Vehicles you own: what a garage did to them, where they stand, insurance, and the tow yard. */
export class Rides {
  readonly list: Ride[] = []
  private readonly live = new Map<Ride, Vehicle>()
  /** Garage work on vehicles without papers, which lasts as long as the vehicle does. */
  private readonly builds = new WeakMap<Vehicle, Build>()
  private next = 1
  private at = 0
  private hour = -1
  /** Game hours since the last check. */
  private passed = 0

  constructor(
    private readonly g: Game,
    private readonly e: Economy
  ) {}

  of(v: Vehicle | null) {
    if (v) for (const [r, o] of this.live) if (o === v) return r
    return null
  }

  vehicle(r: Ride) {
    return this.live.get(r) ?? null
  }

  /** The garage work on any vehicle. One that was never touched gets a record of its factory state. */
  build(v: Vehicle) {
    const own = this.of(v)
    if (own) return own.build
    let b = this.builds.get(v)
    if (!b) {
      b = {
        color: v.color,
        finish: 0,
        art: 0,
        artColor: 0xf2efe6,
        lamps: 0,
        horn: 0,
        plate: this.g.fleet.plateOf(v),
        engine: 0,
        brakes: 0,
        tyres: 0,
        suspension: 0
      }
      this.builds.set(v, b)
    }
    return b
  }

  /** The fitted horn of a vehicle, or 0 for its own. */
  horn(v: Vehicle) {
    return (this.of(v)?.build ?? this.builds.get(v))?.horn ?? 0
  }

  /** Shows a build on a vehicle. */
  paint(v: Vehicle, b: Build) {
    this.g.fleet.restyle(v, { ...b, lamps: LAMPS[b.lamps].color, dirt: 0.06 })
  }

  private make(
    kind: VehicleKind,
    b: Build,
    x: number,
    y: number,
    z: number,
    heading: number,
    health: number
  ) {
    const v = this.g.fleet.spawn(kind, x, y, z, heading, {
      color: b.color,
      mode: 'rest',
      ...tuned(kind, b)
    })
    v.health = health
    this.paint(v, b)
    return v
  }

  /** Swaps a vehicle for one that drives the way its build says. The one you sit in keeps you in it. */
  rebuild(v: Vehicle) {
    const { g } = this
    const b = this.build(v)
    const own = this.of(v)
    const mine = g.player.vehicle === v
    const { x, y, z } = v.position
    const { heading, health, kind } = v
    if (mine) g.player.place(x, z, heading)
    g.traffic.loose.delete(v)
    g.fleet.remove(v)
    const fresh = this.make(kind, b, x, y, z, heading, health)
    if (own) this.live.set(own, fresh)
    else this.builds.set(fresh, b)
    if (mine) g.player.sit(fresh)
    else g.traffic.loose.add(fresh)
    return fresh
  }

  /** Puts a vehicle in your name. */
  register(v: Vehicle) {
    const r: Ride = {
      id: this.next++,
      kind: v.kind,
      build: this.build(v),
      health: v.health,
      insured: false,
      spot: { x: v.position.x, z: v.position.z, heading: v.heading },
      left: 0
    }
    this.list.push(r)
    this.live.set(r, v)
    return r
  }

  /** Gives up a vehicle for good. */
  remove(r: Ride) {
    this.live.delete(r)
    const i = this.list.indexOf(r)
    if (i >= 0) this.list.splice(i, 1)
  }

  private leave(r: Ride) {
    const v = this.live.get(r)
    this.live.delete(r)
    if (v && this.g.fleet.all.has(v) && v !== this.g.player.vehicle) {
      this.g.traffic.loose.delete(v)
      this.g.fleet.remove(v)
    }
  }

  /** Brings a vehicle to a spot. Its old copy disappears. */
  bring(r: Ride, x: number, z: number, heading: number, home?: string) {
    this.leave(r)
    r.spot = { x, z, heading }
    r.home = home
    r.left = 0
    this.appear(r)
  }

  private appear(r: Ride) {
    if (r.spot === 'yard' || this.live.has(r)) return
    const { g } = this
    const { x, z, heading } = r.spot
    const boat = SPECS[r.kind].class === 'boat'
    const v = this.make(
      r.kind,
      r.build,
      x,
      (boat ? g.world.waterLevel(x, z) : g.surface(x, z)) + 0.3,
      z,
      heading,
      r.health
    )
    this.live.set(r, v)
    if (r.driven && g.player.state === 'foot') g.player.sit(v)
    else g.traffic.loose.add(v)
    r.driven = false
  }

  pass() {
    const h = this.g.view.sky.hour
    if (this.hour >= 0) this.passed += elapsed(this.hour, h)
    this.hour = h
  }

  /** Follows every vehicle twice a second: where it stands, whether it burnt out, and whether the city towed it. */
  update() {
    const { g } = this
    if (g.time < this.at) return
    this.at = g.time + 0.5
    const { passed } = this
    this.passed = 0
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i]
      const v = this.live.get(r)
      if (!v) {
        if (r.spot === 'yard') continue
        if (!r.home) r.left += passed
        if (r.left > PATIENCE) {
          this.tow(r, 'You left it on the street too long.')
          continue
        }
        if (Math.hypot(r.spot.x - g.player.pos.x, r.spot.z - g.player.pos.z) < NEAR) this.appear(r)
        continue
      }
      if (v.wrecked) this.wreck(r)
      else if (!g.fleet.all.has(v)) this.live.delete(r)
      else {
        r.health = v.health
        r.spot = { x: v.position.x, z: v.position.z, heading: v.heading }
        if (v === g.player.vehicle) r.home = undefined
        else if (!r.home) this.shelter(r)
        if (v === g.player.vehicle) r.left = 0
        else if (!r.home) r.left += passed
      }
    }
  }

  /** A vehicle left in the yard of your home stays there for good, while there is room. */
  private shelter(r: Ride) {
    if (r.spot === 'yard') return
    const h = this.e.homes.yardAt(r.spot.x, r.spot.z)
    if (!h) return
    if (this.list.filter(o => o.home === h.id).length >= h.parking) {
      if (r.left < 0.02)
        this.g.notify(
          'Yard Full',
          `${h.name} has room for ${h.parking}. The city may tow this one.`,
          'bad'
        )
      return
    }
    r.home = h.id
    this.g.notify('Parked at Home', `Your ${SPECS[r.kind].name} is safe at ${h.name}.`, 'good')
  }

  private tow(r: Ride, why: string) {
    this.leave(r)
    r.spot = 'yard'
    r.home = undefined
    this.g.notify('Vehicle Towed', `Your ${SPECS[r.kind].name} is at the tow yard. ${why}`, 'bad')
  }

  private wreck(r: Ride) {
    this.live.delete(r)
    const { name } = SPECS[r.kind]
    if (r.insured) {
      r.spot = 'yard'
      r.home = undefined
      r.health = 1
      this.g.notify('Insurance Pays', `A new ${name} waits for you at the tow yard.`, 'good')
    } else {
      this.remove(r)
      this.g.notify('Vehicle Lost', `Your ${name} burnt out, and it had no insurance.`, 'bad')
    }
  }

  /** The world around you is about to be cleared, so every vehicle goes back to its spot on paper. */
  clear() {
    for (const r of [...this.live.keys()])
      if (this.live.get(r) !== this.g.player.vehicle) this.live.delete(r)
  }

  papers(v: Vehicle) {
    return papersPrice(v.kind)
  }

  insurance(r: Ride) {
    return insurancePrice(r.kind)
  }

  fee(r: Ride) {
    return towPrice(r.kind, r.insured)
  }

  write() {
    const mine = this.of(this.g.player.vehicle)
    return this.list.map(r => ({ ...r, driven: r === mine }))
  }

  read(data: unknown) {
    for (const r of [...this.live.keys()]) this.leave(r)
    this.list.length = 0
    this.next = 1
    for (const e of Array.isArray(data) ? data.slice(0, MOST) : []) {
      const r = fields(e)
      const kind = r.kind as VehicleKind
      if (!VALUE[kind]) continue
      const at = fields(r.spot)
      this.list.push({
        id: this.next++,
        kind,
        build: readBuild(r.build),
        health: Math.min(1, Math.max(0.2, num(r.health, 1))),
        insured: r.insured === true,
        spot:
          r.spot === 'yard' || typeof at.x !== 'number' || typeof at.z !== 'number'
            ? 'yard'
            : { x: num(at.x, 0), z: num(at.z, 0), heading: num(at.heading, 0) },
        home: typeof r.home === 'string' ? r.home : undefined,
        left: num(r.left, 0),
        driven: r.driven === true
      })
    }
  }
}
