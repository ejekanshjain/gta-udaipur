import * as THREE from 'three'
import type { Vehicle } from '../vehicles'
import type { Game } from './game'
import type { Player } from './player'

/** Seconds to sit down or stand up. */
const SIT = 0.42
/** Seconds to slide between the door and the seat. */
const SLIDE = 0.55
const WALK = 3.1
const M = new THREE.Matrix4()
const ONE = new THREE.Vector3()
const V = new THREE.Vector3()
const Q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)
const ease = (t: number) => t * t * (3 - 2 * t)
const clamp = THREE.MathUtils.clamp

/** Walks the hero round to the nearest door, sits them down, and brings them back out. */
export class Boarding {
  vehicle: Vehicle
  private phase: 'walk' | 'in' | 'across' | 'out'
  private t = 0
  private age = 0
  private via = 0
  /** Corners to walk round and the door, in the vehicle's own space. */
  private readonly way: [x: number, z: number][] = []
  private readonly fromAt = new THREE.Vector3()
  private readonly fromTurn = new THREE.Quaternion()
  private readonly to = new THREE.Vector3()

  constructor(
    private readonly g: Game,
    private readonly p: Player,
    v: Vehicle,
    /** Where to stand after getting out. Leave it out to get in. */
    out?: { at: THREE.Vector3; seat: number }
  ) {
    this.vehicle = v
    if (out) {
      this.phase = 'out'
      this.via = out.seat
      this.to.copy(out.at)
      const r = p.person.root
      this.fromAt.copy(r.position)
      this.fromTurn.copy(r.quaternion)
      p.person.seatTime = SIT
      p.person.pose(null)
      v.openDoor(this.via, true)
      g.sound.play('doorOpen', { at: v.position })
      return
    }
    this.phase = 'walk'
    this.plan()
  }

  /** Picks the closer front door, and the way round the bodywork to reach it. */
  private plan() {
    const { vehicle: v, p } = this
    const { seats, size } = v.spec
    const local = V.copy(p.pos).sub(v.position).applyQuaternion(Q.copy(v.quaternion).invert())
    const [x, z] = [local.x, local.z]
    let best = 1e9
    const w = size.x / 2 + 0.42
    const l = size.z / 2 + 0.45
    seats.forEach((s, i) => {
      const twin =
        i > 0 && Math.abs(s.pos.z - seats[0].pos.z) < 0.35 && s.pos.x * seats[0].pos.x < 0
      if (i > 0 && !twin) return
      // Two-wheelers, autos, and tractors are open on both sides.
      const open = v.spec.class === 'bike' || v.kind === 'auto' || v.kind === 'tractor'
      const sides = open ? [s.door.x, -s.door.x] : [s.door.x]
      for (const dx of sides) {
        const door: [number, number] = [dx, s.door.z]
        const across = Math.sign(x) !== Math.sign(dx) && Math.abs(z) < l
        const ends: [number, number][][] = across
          ? [1, -1].map(e => [[Math.sign(x || 1) * w, e * l], [Math.sign(dx) * w, e * l], door])
          : [[door]]
        for (const path of ends) {
          let far = i ? 0.8 : 0
          let [ax, az] = [x, z]
          for (const [bx, bz] of path) {
            far += Math.hypot(bx - ax, bz - az)
            ax = bx
            az = bz
          }
          this.world(dx, s.door.z, ONE)
          if (this.g.solidAt(ONE.x, ONE.z, v.position.y)) far += 40
          if (far < best) {
            best = far
            this.via = i
            this.way.splice(0, this.way.length, ...path)
          }
        }
      }
    })
  }

  private world(x: number, z: number, out: THREE.Vector3) {
    return out.set(x, 0, z).applyQuaternion(this.vehicle.quaternion).add(this.vehicle.position)
  }

  /** Runs once a frame. Returns 'in' or 'out' when finished, or 'lost' when the vehicle got away. */
  update(dt: number): 'in' | 'out' | 'lost' | null {
    const { g, p, vehicle: v } = this
    this.t += dt
    this.age += dt
    const { root } = p.person
    if (this.phase === 'walk') {
      if (Math.abs(v.speed) > 3 || this.age > 5 || v.wrecked) return 'lost'
      const next = this.way[0]
      this.world(next[0], next[1], V)
      const dx = V.x - p.pos.x
      const dz = V.z - p.pos.z
      const d = Math.hypot(dx, dz)
      const step = Math.min(d, WALK * dt)
      if (d > 0.02) {
        p.pos.x += (dx / d) * step
        p.pos.z += (dz / d) * step
        this.turn(Math.atan2(dx, dz), dt, 12)
      }
      p.pos.y += (g.surface(p.pos.x, p.pos.z, p.pos.y) - p.pos.y) * Math.min(1, dt * 14)
      root.position.copy(p.pos)
      root.rotation.set(0, p.heading, 0)
      p.person.locomote(d > 0.3 ? WALK : 1.2)
      if (d < 0.14) {
        this.way.shift()
        if (!this.way.length) this.sit()
      }
      return null
    }
    if (this.phase === 'in') {
      const k = ease(clamp(this.t / SLIDE, 0, 1))
      const down = ease(clamp(this.t / SIT, 0, 1))
      v.seatMatrix(this.via, M)
      M.decompose(V, Q, ONE)
      root.position.set(
        this.fromAt.x + (V.x - this.fromAt.x) * k,
        this.fromAt.y + (V.y - this.fromAt.y) * down,
        this.fromAt.z + (V.z - this.fromAt.z) * k
      )
      root.quaternion.slerpQuaternions(this.fromTurn, Q, k)
      p.person.locomote(0)
      if (this.t < SLIDE) return null
      if (!this.via) return 'in'
      this.phase = 'across'
      this.t = 0
      v.openDoor(this.via, false)
      g.sound.play('doorClose', { at: v.position })
      return null
    }
    if (this.phase === 'across') {
      const k = ease(clamp(this.t / 0.4, 0, 1))
      v.seatMatrix(this.via, M)
      M.decompose(this.fromAt, Q, ONE)
      v.seatMatrix(0, M)
      M.decompose(V, Q, ONE)
      root.position.lerpVectors(this.fromAt, V, k)
      root.quaternion.copy(Q)
      return k < 1 ? null : 'in'
    }
    const k = ease(clamp(this.t / SLIDE, 0, 1))
    const up = ease(clamp((this.t - (SLIDE - SIT)) / SIT, 0, 1))
    root.position.set(
      this.fromAt.x + (this.to.x - this.fromAt.x) * k,
      this.fromAt.y + (this.to.y - this.fromAt.y) * up,
      this.fromAt.z + (this.to.z - this.fromAt.z) * k
    )
    root.quaternion.slerpQuaternions(this.fromTurn, Q.setFromAxisAngle(UP, p.heading), k)
    p.pos.copy(root.position)
    p.person.locomote(0)
    if (this.t < SLIDE) return null
    v.openDoor(this.via, false)
    g.sound.play('doorClose', { at: v.position })
    return 'out'
  }

  private turn(want: number, dt: number, rate: number) {
    const d = want - this.p.heading
    this.p.heading += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * rate)
  }

  /** At the door: opens it, then sits down facing forward. */
  private sit() {
    const { g, p, vehicle: v } = this
    this.phase = 'in'
    this.t = 0
    this.fromAt.copy(p.pos)
    this.fromTurn.copy(p.person.root.quaternion)
    v.openDoor(this.via, true)
    g.sound.play(v.spec.class === 'bike' ? 'step' : 'doorOpen', { at: p.pos })
    p.person.seatTime = SIT
    g.settle(p.person, v, 0)
  }
}
