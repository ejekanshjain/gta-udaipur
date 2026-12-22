import * as THREE from 'three'
import type { Vehicle } from '../vehicles'
import { ROAD } from '../world/data'
import { Driver } from './driver'
import type { Game } from './game'
import type { Npc } from './npc'
import { store } from './store'

export type Crime =
  'theft' | 'assault' | 'carjack' | 'runOver' | 'gunfire' | 'murder' | 'hitCop' | 'scripted'

/** How much each crime adds. A star is lit for each threshold passed. */
const HEAT: Record<Crime, number> = {
  theft: 6,
  assault: 9,
  carjack: 16,
  runOver: 18,
  gunfire: 9,
  murder: 34,
  hitCop: 38,
  scripted: 0
}
const STARS = [14, 45, 95, 170, 280]

interface Unit {
  driver: Driver
  crew: number
  out: Npc[]
  leaveAt: number
}

const P = new THREE.Vector3()

/** The wanted level and the officers who answer it. */
export class Police {
  heat = 0
  stars = 0
  private units: Unit[] = []
  private readonly foot: Npc[] = []
  private unseen = 0
  private callAt = 0
  private cuffs = 0
  private readonly fireAt = new WeakMap<Npc, number>()
  /** Where you were last seen. */
  readonly lastSeen = new THREE.Vector3()
  /** Missions can switch off the normal response. */
  enabled = true
  /** Stars can't fall below this while a mission holds them. */
  floor = 0

  constructor(private readonly g: Game) {}

  crime(c: Crime, at: THREE.Vector3) {
    if (!this.enabled || this.g.safe) return
    // Small crimes need a witness.
    const seen =
      c === 'murder' ||
      c === 'hitCop' ||
      c === 'gunfire' ||
      this.g.crowd.all.some(
        n => n.alive && n.pos.distanceTo(at) < 38 && n.pos.distanceTo(at) > 0.5
      ) ||
      this.sees()
    if (!seen) return
    this.heat = Math.min(330, this.heat + HEAT[c] * (this.stars ? 0.7 : 1))
    this.unseen = 0
    this.lastSeen.copy(this.g.player.pos)
    this.count()
  }

  /** Sets the wanted level outright. */
  set(stars: number) {
    this.heat = stars ? STARS[stars - 1] + 1 : 0
    this.unseen = 0
    this.lastSeen.copy(this.g.player.pos)
    this.count()
  }

  private count() {
    const n = Math.max(this.floor, STARS.filter(t => this.heat >= t).length)
    if (n > this.stars) this.g.sound.play('wantedUp')
    if (n === 0 && this.stars > 0) this.standDown()
    this.stars = n
    store.set({ wanted: n })
  }

  /** Whether any officer has eyes on the player. */
  private sees() {
    const p = this.g.player.pos
    for (const u of this.units)
      if (u.driver.v.position.distanceTo(p) < 55 && this.g.clearView(u.driver.v.position, p))
        return true
    for (const n of this.foot)
      if (n.alive && n.pos.distanceTo(p) < 45 && this.g.clearView(n.pos, p)) return true
    return false
  }

  /** Sends a jeep from a street out of sight. */
  private dispatch() {
    const { world: w, player, fleet } = this.g
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 95 + Math.random() * 90
      const hit = w.nearestRoad(
        player.pos.x + Math.cos(a) * r,
        player.pos.z + Math.sin(a) * r,
        60,
        e => w.edgeClass[e] <= ROAD.street && w.edgeWidth[e] > 4.4
      )
      if (!hit || Math.hypot(hit.x - player.pos.x, hit.z - player.pos.z) < 75) continue
      P.set(hit.x, this.g.ground.at(hit.x, hit.z), hit.z)
      if ([...fleet.all].some(v => v.position.distanceTo(P) < 7)) continue
      const toward = (player.pos.x - hit.x) * hit.dx + (player.pos.z - hit.z) * hit.dz > 0 ? 1 : -1
      const v = fleet.spawn(
        'police',
        hit.x,
        P.y + 0.6,
        hit.z,
        Math.atan2(hit.dx * toward, hit.dz * toward),
        { mode: 'driven' }
      )
      v.siren = true
      v.lights = this.g.night > 0.3
      const d = new Driver(this.g, v)
      d.nerve = 0.62 + this.stars * 0.07
      this.units.push({ driver: d, crew: this.stars >= 3 ? 3 : 2, out: [], leaveAt: 0 })
      return
    }
  }

  /** Puts a unit's officers on the street. */
  private deploy(u: Unit) {
    const v = u.driver.v
    for (let i = 0; i < u.crew; i++) {
      const door = P.copy(v.spec.seats[Math.min(i, v.spec.seats.length - 1)].door)
        .applyQuaternion(v.quaternion)
        .add(v.position)
      const n = this.g.crowd.spawnNpc(
        this.stars >= 4 ? 'armed' : 'constable',
        door.x,
        door.z,
        v.heading
      )
      n.team = 'police'
      n.keep = true
      n.health = 75 + this.stars * 10
      n.armed = this.stars >= 2
      n.mood = 'hunt'
      this.g.combat.arm(
        n.person,
        `cop${n.person.seed}`,
        n.armed ? (this.stars >= 4 ? 'smg' : 'pistol') : 'lathi'
      )
      this.foot.push(n)
      u.out.push(n)
    }
    u.crew = 0
    v.engineOn = false
    this.g.sound.play('doorOpen', { at: v.position })
  }

  update(dt: number) {
    const { player, time } = this.g
    const p = player.pos
    if (this.stars === 0) {
      this.heat = Math.max(0, this.heat - dt * 0.8)
      if (this.units.length || this.foot.length) this.sweep()
      return
    }
    const seen = this.sees()
    if (seen) {
      this.unseen = 0
      this.lastSeen.copy(p)
    } else this.unseen += dt
    const hide = 9 + this.stars * 7
    const evading = this.unseen > 2.5
    store.set({ evading })
    if (this.unseen > hide && !this.floor) {
      this.heat = 0
      this.count()
      store.set({ evading: false })
      return
    }
    const want = Math.min(5, 1 + Math.floor(this.stars * 0.9))
    this.units = this.units.filter(u => {
      const d = u.driver.v.position.distanceTo(p)
      if (d > 300 || (u.driver.v.wrecked && d > 60)) {
        this.scrap(u)
        return false
      }
      return true
    })
    const active = this.units.filter(
      u => !u.driver.v.wrecked && (u.crew > 0 || u.out.some(n => n.alive))
    ).length
    if (active < want && time > this.callAt) {
      this.callAt = time + 7 - this.stars
      this.dispatch()
    }
    const goal = evading ? this.lastSeen : p
    for (const u of this.units) this.chase(u, goal, dt)
    this.cuffs = Math.max(0, this.cuffs - dt * 0.7)
    for (let i = this.foot.length - 1; i >= 0; i--) {
      const n = this.foot[i]
      if (n.gone || !n.alive || n.pos.distanceTo(p) > 140) {
        n.keep = false
        this.foot.splice(i, 1)
        continue
      }
      if (n.downFor === 0) this.pursue(n, goal, seen, dt)
    }
    if (this.cuffs > 1.7 && player.state !== 'dead') {
      this.cuffs = 0
      this.g.busted()
    }
    const lead = this.units.find(u => u.driver.v.siren && !u.driver.v.wrecked)
    this.g.sound.siren(!!lead, lead ? lead.driver.v.position : null)
  }

  private chase(u: Unit, goal: THREE.Vector3, dt: number) {
    const { player } = this.g
    const v = u.driver.v
    if (u.crew === 0) {
      v.input.throttle = 0
      v.input.handbrake = true
      return
    }
    const d = v.position.distanceTo(goal)
    const slow =
      Math.abs(player.inVehicle && player.vehicle ? player.vehicle.speed : player.speed) < 7
    u.driver.ram = this.stars >= 2 && player.inVehicle
    u.driver.gap = u.driver.ram ? 0 : 8
    u.driver.update(dt, goal.x, goal.z, player.inVehicle ? Math.abs(player.vehicle?.speed ?? 0) : 0)
    if ((d < 15 && slow && Math.abs(v.speed) < 3.5) || (v.health < 0.25 && Math.abs(v.speed) < 3))
      this.deploy(u)
  }

  /** One officer on foot: close in, arrest, or shoot. */
  private pursue(n: Npc, goal: THREE.Vector3, seen: boolean, dt: number) {
    const { player, crowd, combat, time } = this.g
    const d = n.pos.distanceTo(player.pos)
    const speed = player.inVehicle ? Math.abs(player.vehicle?.speed ?? 0) : player.speed
    const lethal =
      this.stars >= 3 ||
      (this.stars >= 2 && combat.current !== 'fists' && combat.current !== 'lathi')
    if (lethal && n.armed && seen && d < 34 && d > 3) {
      n.halt(dt)
      n.face(player.pos.x, player.pos.z, dt)
      n.person.lookAt(P.copy(player.pos).setY(player.pos.y + 1.2))
      if (!n.person.playing('aim')) n.person.play('aim', { loop: true, upper: true })
      if (time > (this.fireAt.get(n) ?? 0) && this.g.clearView(n.pos, player.pos)) {
        this.fireAt.set(n, time + (this.stars >= 4 ? 0.28 : 0.9) + Math.random() * 0.7)
        combat.npcShoot(n, 0.35 + this.stars * 0.1, this.stars >= 4 ? 'smg' : 'pistol')
      }
      return
    }
    if (n.person.playing('aim')) n.person.stop('aim')
    n.person.lookAt(null)
    if (d > 1.7) {
      n.moveTo(goal.x, goal.z, d > 7 ? 5.7 : 3.4, dt)
      return
    }
    n.halt(dt)
    n.face(player.pos.x, player.pos.z, dt)
    if (speed < 1.2 && player.state !== 'down') this.cuffs += dt * 1.7
    else if (!player.inVehicle && this.stars >= 2) crowd.swing(n, 9, 'swing')
  }

  private scrap(u: Unit) {
    for (const n of u.out) if (n.alive) this.g.crowd.drop(n)
    this.g.fleet.remove(u.driver.v)
  }

  /** The search is over: sirens off, officers walk away. */
  private standDown() {
    this.g.sound.siren(false, null)
    for (const u of this.units) {
      u.driver.v.siren = false
      u.driver.v.input.throttle = 0
      u.driver.v.input.handbrake = true
      u.leaveAt = this.g.time
    }
    for (const n of this.foot) {
      n.keep = false
      n.person.stop()
      n.mood = 'calm'
    }
  }

  /** Removes leftover units once they are out of sight. */
  private sweep() {
    const p = this.g.player.pos
    this.units = this.units.filter(u => {
      if (u.driver.v.position.distanceTo(p) < 90 && this.g.time - u.leaveAt < 40) return true
      if (u.driver.v === this.g.player.vehicle) return false
      this.scrap(u)
      return false
    })
    for (let i = this.foot.length - 1; i >= 0; i--)
      if (this.foot[i].gone || !this.foot[i].alive) this.foot.splice(i, 1)
    if (!this.units.length) this.foot.length = 0
  }

  /** The player drove off in a police vehicle. */
  lost(v: Vehicle) {
    this.units = this.units.filter(u => u.driver.v !== v)
  }

  /** Clears the wanted level and every officer. */
  reset() {
    this.heat = 0
    this.floor = 0
    this.unseen = 0
    this.cuffs = 0
    for (const u of this.units) this.scrap(u)
    this.units = []
    for (const n of this.foot) if (!n.gone) this.g.crowd.drop(n)
    this.foot.length = 0
    this.stars = 0
    this.g.sound.siren(false, null)
    store.set({ wanted: 0, evading: false })
  }

  /** Vehicle positions for the map. */
  *blips() {
    for (const u of this.units) if (!u.driver.v.wrecked) yield u.driver.v.position
    for (const n of this.foot) if (n.alive) yield n.pos
  }
}
