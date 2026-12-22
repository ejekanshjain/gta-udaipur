import * as THREE from 'three'
import type { Vehicle } from '../vehicles'
import type { Game } from './game'
import { other } from './roads'

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const V = new THREE.Vector3()

/** Drives a fully simulated vehicle towards a moving target, for police, rivals, and getaway cars. */
export class Driver {
  /** Flat x, z points still ahead. */
  private route: number[] = []
  private planAt = 0
  private stuck = 0
  private reverse = 0
  private readonly goal = new THREE.Vector2(1e9, 0)
  /** Fraction of the vehicle's top speed the driver is willing to use. */
  nerve = 0.75
  /** Stops this many metres short of the target. */
  gap = 0
  /** Drives straight at the target when it is near, instead of keeping to the road. */
  ram = true
  arrived = false

  constructor(
    private readonly g: Game,
    readonly v: Vehicle
  ) {
    v.mode = 'driven'
    v.engineOn = true
  }

  /** Replans when the target has moved to another street. */
  private plan(x: number, z: number) {
    const { nav, world: w, time } = this.g
    if (time < this.planAt && Math.hypot(x - this.goal.x, z - this.goal.y) < 25) return
    this.planAt = time + 2.2 + Math.random()
    this.goal.set(x, z)
    const p = this.v.position
    const a = nav.nodeNear(p.x + Math.sin(this.v.heading) * 9, p.z + Math.cos(this.v.heading) * 9)
    const b = nav.nodeNear(x, z)
    const path = nav.path(a, b, false)
    this.route.length = 0
    if (!path) return
    let n = a
    for (const e of path) {
      const s = w.edgeStart[e]
      const t = w.edgeStart[e + 1]
      if (w.edgeA[e] === n)
        for (let i = s; i < t; i++) this.route.push(w.pts[i * 2], w.pts[i * 2 + 1])
      else for (let i = t - 1; i >= s; i--) this.route.push(w.pts[i * 2], w.pts[i * 2 + 1])
      n = other(w, e, n)
    }
  }

  update(dt: number, x: number, z: number, targetSpeed = 0) {
    const v = this.v
    const i = v.input
    if (v.wrecked) {
      i.throttle = 0
      return
    }
    const p = v.position
    const direct = Math.hypot(x - p.x, z - p.z)
    this.arrived = direct < this.gap + 3
    let tx = x
    let tz = z
    if (!(this.ram && direct < 32)) {
      this.plan(x, z)
      const look = 5 + Math.abs(v.speed) * 0.75
      while (this.route.length > 2 && Math.hypot(this.route[0] - p.x, this.route[1] - p.z) < look)
        this.route.splice(0, 2)
      if (this.route.length) {
        tx = this.route[0]
        tz = this.route[1]
      }
    }
    const a = wrap(Math.atan2(tx - p.x, tz - p.z) - v.heading)
    // Steer right is positive, and heading grows to the left.
    i.steer = THREE.MathUtils.clamp(-a * 1.9, -1, 1)
    let bend = Math.abs(a)
    if (this.route.length > 3 && !(this.ram && direct < 32))
      bend = Math.max(
        bend,
        Math.abs(wrap(Math.atan2(this.route[2] - tx, this.route[3] - tz) - v.heading)) * 0.8
      )
    let want = v.spec.topSpeed * this.nerve * THREE.MathUtils.clamp(1.15 - bend * 0.95, 0.2, 1)
    if (direct < 45)
      want = Math.min(
        want,
        Math.max(targetSpeed + (direct - this.gap) * 0.55, this.gap && direct < this.gap ? 0 : 3)
      )
    i.throttle = THREE.MathUtils.clamp((want - v.speed) * 0.35, -1, 1)
    i.handbrake = Math.abs(a) > 1.1 && v.speed > 9
    if (this.arrived && this.gap) {
      i.throttle = v.speed > 0.6 ? -1 : 0
      i.handbrake = v.speed < 2
    }
    if (this.reverse > 0) {
      this.reverse -= dt
      i.throttle = -1
      i.steer = -i.steer
      i.handbrake = false
    } else if (!this.arrived && Math.abs(v.speed) < 0.8) {
      this.stuck += dt
      if (this.stuck > 1.6) {
        this.stuck = 0
        this.reverse = 1.3
      }
    } else this.stuck = Math.max(0, this.stuck - dt)
  }

  /** Distance to a point. */
  distance(at: THREE.Vector3) {
    return V.copy(at).sub(this.v.position).length()
  }
}
