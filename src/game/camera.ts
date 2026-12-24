import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { rumble } from './gamepad'
import type { Input } from './input'
import { GROUP, type Physics } from './physics'
import type { Settings } from './store'

const V = new THREE.Vector3()
const EYE = new THREE.Vector3()
const RIGHT = new THREE.Vector3()
const SPOT = { x: 0, y: 0, z: 0 }
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 }

export interface CameraTarget {
  /** Point to orbit, in world space. */
  x: number
  y: number
  z: number
  /** Heading the camera drifts back behind. Null leaves it where you put it. */
  heading: number | null
  distance: number
  height: number
  speed: number
  /** How steeply the vehicle climbs, in radians. */
  climb: number
  /** Where the hero's eyes are, for the first-person view. */
  eye: THREE.Vector3
  /** Which way is up inside the vehicle. Null on foot. */
  up: THREE.Vector3 | null
}

/** Third-person camera: orbit, over-the-shoulder aim, chase, and wall avoidance. */
export class GameCamera {
  /** Direction the camera looks along, as a heading (0 faces +z). */
  yaw = Math.PI
  pitch = -0.12
  /** 0 to 1 blend into the aiming position. */
  aim = 0
  /** The view while aiming: field of view, metres behind the hero, and metres to the right. */
  readonly sights = { fov: 44, back: 1.75, side: 0.62 }
  private readonly now = { fov: 44, back: 1.75, side: 0.62 }
  /** Recoil still to settle, and when the last shot was. */
  private recoil = 0
  private kickedFor = 9
  private zoom = 1
  /** Tilts the horizon, in radians. */
  roll = 0
  /** Looks through the hero's eyes. */
  first = false
  /** Speed that trails the real one, so the view hangs back when you pull away and closes in when you brake. */
  private trail = 0
  private climb = 0
  private facing: number | null = null
  private bump = 0
  private readonly at = new THREE.Vector3()
  private back = 0
  private idle = 0
  private shake = 0
  private reach = 5
  /** A fixed film shot that replaces the follow camera: where it stands and what it frames. */
  shot: { eye: THREE.Vector3; look: THREE.Vector3; fov: number } | null = null
  private readonly look = new THREE.Vector3()
  private filming: object | null = null
  private lift = 0
  private readonly ball = new RAPIER.Ball(0.35)
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly physics: Physics
  ) {}

  /** Holds a film shot with a slow handheld drift. */
  private film(dt: number, s: { eye: THREE.Vector3; look: THREE.Vector3; fov: number }) {
    const c = this.camera
    const q = performance.now() * 0.0006
    // A new shot is a hard cut. The same shot follows its subject softly.
    const k = this.filming === s ? 1 - Math.exp(-dt * 5) : 1
    this.filming = s
    EYE.copy(s.eye)
    EYE.x += Math.sin(q * 1.3) * 0.025
    EYE.y += Math.sin(q * 1.9 + 1) * 0.018
    c.position.lerp(EYE, k)
    this.look.lerp(s.look, k)
    c.lookAt(this.look)
    if (Math.abs(c.fov - s.fov) > 0.1) {
      c.fov = s.fov
      c.updateProjectionMatrix()
    }
  }

  /** Throws the view up and to one side. Most of the climb settles once you stop firing. */
  kick(up: number, side: number) {
    this.pitch += up
    this.yaw += side
    this.recoil += up * 0.8
    this.kickedFor = 0
  }

  /** Adds a jolt from crashes, blasts, and gunfire. */
  jolt(v: number) {
    rumble(v * 1.1, v * 0.8, 90 + v * 260)
    this.shake = Math.min(1.4, this.shake + v)
  }

  /** Steps between the close, normal, far, and first-person views. */
  cycle() {
    if (this.first) this.zoom = 0.65
    else if (this.zoom >= 1.3) {
      this.first = true
      return
    } else this.zoom = this.zoom < 0.85 ? 1 : 1.6
    this.first = false
  }

  snap(t: CameraTarget) {
    this.at.set(t.x, t.y, t.z)
    if (t.heading !== null) this.yaw = t.heading
    this.pitch = -0.1
    this.trail = t.speed
  }

  get forward() {
    return V.set(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    )
  }

  update(
    dt: number,
    t: CameraTarget,
    input: Input,
    s: Settings,
    aiming: boolean,
    ignore: RAPIER.RigidBody | null
  ) {
    if (this.shot) {
      this.film(dt, this.shot)
      return
    }
    this.filming = null
    const k = (0.35 + s.sensitivity * 1.3) * (aiming ? (0.62 * this.now.fov) / 44 : 1)
    const dx = input.lookX * k
    const dy = input.lookY * k * (s.invertY ? -1 : 1)
    this.yaw -= dx
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.25, 0.85)
    if (input.wheel) {
      this.zoom = THREE.MathUtils.clamp(this.zoom + input.wheel * 0.12, 0.6, 2.2)
      this.first = false
    }
    // Pulling the view down yourself uses up the recoil first.
    this.recoil = Math.max(0, this.recoil - Math.max(0, dy))
    this.kickedFor += dt
    if (this.recoil > 0 && this.kickedFor > 0.09) {
      const back = this.recoil * (1 - Math.exp(-dt * 7))
      this.recoil -= back
      this.pitch -= back
    }
    const ease = 1 - Math.exp(-dt * 13)
    for (const k of ['fov', 'back', 'side'] as const)
      this.now[k] += (this.sights[k] - this.now[k]) * (this.aim < 0.1 ? 1 : ease)
    this.idle = Math.abs(dx) + Math.abs(dy) > 0.0004 ? 0 : this.idle + dt
    this.aim += ((aiming ? 1 : 0) - this.aim) * Math.min(1, dt * 11)
    // Behind a moving vehicle, swing back in line once you stop steering the view.
    if (t.heading !== null && this.idle > 1.1 && Math.abs(t.speed) > 2.5) {
      const want = t.speed < -2.5 ? t.heading + Math.PI : t.heading
      const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw))
      this.yaw += d * Math.min(1, dt * (1.4 + Math.min(3, Math.abs(t.speed) * 0.09)))
      this.pitch += (-0.13 + this.climb * 0.75 - this.pitch) * Math.min(1, dt * 1.2)
    }
    this.climb += (t.climb - this.climb) * Math.min(1, dt * 3)
    this.trail += (t.speed - this.trail) * Math.min(1, dt * 2.2)
    this.back = input.held('lookBack') ? 1 : 0
    const follow = 1 - Math.exp(-dt * 16)
    this.at.x += (t.x - this.at.x) * (t.speed > 4 ? 1 : follow)
    this.at.z += (t.z - this.at.z) * (t.speed > 4 ? 1 : follow)
    this.at.y += (t.y - this.at.y) * (1 - Math.exp(-dt * 10))

    if (this.first) {
      this.inside(dt, t)
      return
    }
    this.facing = null
    const yaw = this.yaw + this.back * Math.PI
    const cp = Math.cos(this.pitch)
    const fx = Math.sin(yaw) * cp
    const fy = Math.sin(this.pitch)
    const fz = Math.cos(yaw) * cp
    RIGHT.set(-Math.cos(yaw), 0, Math.sin(yaw))
    const far =
      t.distance * this.zoom * (1 - this.aim) +
      this.now.back * this.aim +
      Math.min(1.6, Math.abs(t.speed) * 0.035) +
      THREE.MathUtils.clamp(Math.sign(t.speed) * (t.speed - this.trail) * 0.16, -0.7, 1.1)
    let side = 0.42 * (1 - this.aim) * (t.distance < 5 ? 1 : 0) + this.now.side * this.aim
    if (t.heading === null && side) {
      // A wall beside the hero must not swallow the camera, which stands off to one side.
      const way = Math.sign(side)
      const { ray } = this
      ray.origin.x = this.at.x
      ray.origin.y = this.at.y + t.height
      ray.origin.z = this.at.z
      ray.dir.x = RIGHT.x * way
      ray.dir.y = 0
      ray.dir.z = RIGHT.z * way
      const wall = this.physics.world.castRay(ray, 1.2, true, undefined, GROUP.rayWorld)
      if (wall) side = way * Math.min(Math.abs(side), Math.max(0, wall.timeOfImpact - 0.28))
    }
    const up = t.height + 0.12 * this.aim
    const ox = this.at.x + RIGHT.x * side
    const oy = this.at.y + up
    const oz = this.at.z + RIGHT.z * side

    // Pull in front of walls. Two rays side by side must both hit, so lamp posts and wires never make the view jump.
    this.ray.dir.x = -fx
    this.ray.dir.y = -fy
    this.ray.dir.z = -fz
    let room = 0
    for (const k of [-0.3, 0.3]) {
      this.ray.origin.x = ox + RIGHT.x * k
      this.ray.origin.y = oy
      this.ray.origin.z = oz + RIGHT.z * k
      const hit = this.physics.world.castRay(
        this.ray,
        far + 0.35,
        true,
        undefined,
        GROUP.rayWorld,
        undefined,
        ignore ?? undefined
      )
      room = Math.max(room, hit ? Math.max(0.35, hit.timeOfImpact - 0.3) : far)
    }
    // It closes in fast and eases back out.
    this.reach +=
      (Math.min(room, far) - this.reach) * Math.min(1, dt * (room < this.reach ? 24 : 4))
    EYE.set(ox - fx * this.reach, oy - fy * this.reach, oz - fz * this.reach)
    // Rise over a bus or car that drives where the camera is, instead of looking out from inside it.
    let over = 0
    for (; over < 3.6; over += 0.4) {
      SPOT.x = EYE.x
      SPOT.y = EYE.y + over
      SPOT.z = EYE.z
      const inside = this.physics.world.intersectionWithShape(
        SPOT,
        UPRIGHT,
        this.ball,
        undefined,
        GROUP.rayVehicle,
        undefined,
        ignore ?? undefined
      )
      if (!inside) break
    }
    this.lift += (over - this.lift) * Math.min(1, dt * (over > this.lift ? 14 : 2.5))
    EYE.y += this.lift

    this.shake *= Math.exp(-dt * 7)
    const c = this.camera
    if (this.shake > 0.002) {
      const q = performance.now() * 0.05
      EYE.x += Math.sin(q * 1.7) * this.shake * 0.12
      EYE.y += Math.sin(q * 2.3 + 1) * this.shake * 0.12
      EYE.z += Math.sin(q * 1.9 + 2) * this.shake * 0.12
    }
    // The road hums through the camera from about 90 km/h.
    const hum = THREE.MathUtils.clamp((Math.abs(t.speed) - 25) / 45, 0, 1) * 0.022
    if (hum > 0 && t.heading !== null) {
      this.bump += dt * 60
      EYE.y += Math.sin(this.bump * 0.83) * Math.sin(this.bump * 0.31) * hum
    }
    c.position.copy(EYE)
    c.lookAt(EYE.x + fx * 10, EYE.y + fy * 10 - this.lift * 1.6, EYE.z + fz * 10)
    if (this.roll) c.rotateZ(this.roll)
    this.widen(dt, 62 - this.aim * (62 - this.now.fov) + Math.min(20, Math.abs(t.speed) * 0.42))
  }

  private widen(dt: number, fov: number) {
    const c = this.camera
    if (Math.abs(fov - c.fov) < 0.05) return
    c.fov += (fov - c.fov) * Math.min(1, dt * (this.aim > 0.5 ? 13 : 6))
    c.updateProjectionMatrix()
  }

  /** The view through the hero's eyes. In a vehicle it turns, tilts, and leans with the cabin. */
  private inside(dt: number, t: CameraTarget) {
    if (t.heading !== null) {
      const d = this.facing === null ? 0 : t.heading - this.facing
      this.yaw += Math.atan2(Math.sin(d), Math.cos(d))
      this.facing = t.heading
    } else this.facing = null
    const yaw = this.yaw + this.back * Math.PI
    const pitch = this.pitch + (t.up ? 0.06 + t.climb * 0.25 : 0)
    const cp = Math.cos(pitch)
    V.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp)
    this.shake *= Math.exp(-dt * 7)
    const c = this.camera
    c.position.copy(t.eye)
    c.position.y += Math.sin(performance.now() * 0.11) * this.shake * 0.05
    if (t.up) c.up.copy(t.up)
    c.lookAt(EYE.copy(c.position).add(V))
    c.up.set(0, 1, 0)
    if (this.roll) c.rotateZ(this.roll)
    this.widen(
      dt,
      74 - this.aim * (74 - this.now.fov * 1.18) + Math.min(10, Math.abs(t.speed) * 0.2)
    )
  }
}
