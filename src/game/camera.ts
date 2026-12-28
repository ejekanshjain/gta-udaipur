import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { rumble } from './gamepad'
import type { Input } from './input'
import { GROUP, type Physics } from './physics'
import type { Settings } from './store'

const V = new THREE.Vector3()
const EYE = new THREE.Vector3()
const SEEN = new THREE.Vector3()
const RIGHT = new THREE.Vector3()
const SPOT = { x: 0, y: 0, z: 0 }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** The ways round the hero that a view against a wall tries, nearest first, in radians. */
const ASIDE = [-0.9, 0.9, -1.2, 1.2, -1.5, 1.5]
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
  /** Whether the driver works the pedals, even when nothing moves. */
  pedal: boolean
  /** How steeply the vehicle climbs, in radians. */
  climb: number
  /** Where the hero's eyes are, for the first-person view. */
  eye: THREE.Vector3
  /** How far the vehicle's body leans outward and nods, in radians. */
  lean: number
  nod: number
  /** Which way is up inside the vehicle. Null on foot. */
  up: THREE.Vector3 | null
  /** 0 on tarmac to 1 on dirt, while the wheels roll over it. */
  rough: number
  /** Metres that a diver is below the surface of a lake. 0 for everybody else. */
  dive: number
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
  /** Seconds since you last aimed. */
  private aimed = 9
  /** Tilts the horizon, in radians. */
  roll = 0
  /** Looks through the hero's eyes. */
  first = false
  /** Films the vehicle you drive from the roadside, the wheels, and the air. */
  cinema = false
  private scene = { kind: 0, till: 0, side: 1, blind: 0, fresh: true, eye: new THREE.Vector3() }
  /** Speed that trails the real one, so the view hangs back when you pull away and closes in when you brake. */
  private trail = 0
  private climb = 0
  /** Metres the view hangs back when the vehicle pulls away. */
  private hang = 0
  private sway = 0
  private facing: number | null = null
  private bump = 0
  private readonly at = new THREE.Vector3()
  private back = 0
  private idle = 0
  /** The vehicle's heading a frame ago, how fast it turns in radians a second, and seconds spent reversing. */
  private course: number | null = null
  private turning = 0
  private backing = 0
  private shake = 0
  private reach = 5
  /** A fixed film shot that replaces the follow camera: where it stands and what it frames. */
  shot: { eye: THREE.Vector3; look: THREE.Vector3; fov: number } | null = null
  private readonly look = new THREE.Vector3()
  /** What the crosshair was on before this frame, which it stays on while the view closes in. */
  private readonly mark = new THREE.Vector3()
  private filming: object | null = null
  private lift = 0
  /** How far the view must tip down to find room behind the hero, and how far it has, in radians. */
  private steep = 0
  private tilt = 0
  /** How far round the hero the view must stand where there is no room behind or above, and how far it does, in radians. */
  private aside = 0
  private swung = 0
  private readonly ball = new RAPIER.Ball(0.35)
  private readonly bead = new RAPIER.Ball(0.12)
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly physics: Physics,
    /** Height of the lake at a point, or -Infinity on land. */
    private readonly water: (x: number, z: number) => number
  ) {}

  /**
   * How far the view must move up or down to stay out of a lake, or to follow a diver under it. Over water it stops
   * just above the surface. It passes through as the hero does, so you never see a lake from inside without diving.
   */
  private wade(eye: THREE.Vector3, dive: number) {
    const level = this.water(eye.x, eye.z)
    const under = THREE.MathUtils.smoothstep(dive, 0.35, 1.1)
    const least = level + 0.22 - under * 4
    const most = under > 0 ? level - 0.3 + (1 - under) * 4 : Number.POSITIVE_INFINITY
    return THREE.MathUtils.clamp(eye.y, least, Math.max(least, most)) - eye.y
  }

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

  /** Cuts between moving film shots of the vehicle. A shot that a wall blocks for half a second ends early. */
  private shootRide(dt: number, t: CameraTarget, ignore: RAPIER.RigidBody | null) {
    const s = this.scene
    const c = this.camera
    const now = performance.now() / 1000
    const h = t.heading ?? 0
    const [fx, fz] = [Math.sin(h), Math.cos(h)]
    const long = t.distance * 0.42
    if (now > s.till || s.blind > 0.5 || s.eye.distanceTo(SEEN.set(t.x, t.y, t.z)) > 75) {
      s.kind = (s.kind + 1 + Math.floor(Math.random() * 3)) % 5
      s.till = now + 4.5 + Math.random() * 3
      s.side = Math.random() < 0.5 ? 1 : -1
      s.blind = 0
      s.fresh = true
    }
    // Where the camera stands: ahead of the vehicle, to its left, and above the road.
    let [ahead, left, up, fov] = [0, 0, 0, 40]
    if (s.kind === 0) [ahead, left, up, fov] = [long * 0.4, long + 1.6, 0.35, 58]
    else if (s.kind === 1) [ahead, left, up, fov] = [long + 3.6, 1.7, 0.9, 46]
    else if (s.kind === 2) [ahead, left, up, fov] = [-9 - long, 5, 15, 40]
    else if (s.kind === 3) [ahead, left, up, fov] = [-long - 0.9, long * 0.5 + 0.9, 0.05, 66]
    left *= s.side
    if (s.kind === 4) {
      // A tripod by the road that waits for the vehicle and pans after it.
      if (s.fresh) {
        const far = 14 + Math.abs(t.speed) * 1.5
        s.eye.set(t.x + fx * far + fz * 5 * s.side, t.y + 1.3, t.z + fz * far - fx * 5 * s.side)
        SPOT.x = s.eye.x
        SPOT.y = s.eye.y + 6
        SPOT.z = s.eye.z
        this.ray.origin = { ...SPOT }
        this.ray.dir.x = this.ray.dir.z = 0
        this.ray.dir.y = -1
        const hit = this.physics.world.castRay(this.ray, 14, true, undefined, GROUP.rayWorld)
        if (hit) s.eye.y = SPOT.y - hit.timeOfImpact + 1.2
      }
      const d = s.eye.distanceTo(SEEN.set(t.x, t.y, t.z))
      fov = THREE.MathUtils.clamp(1150 / Math.max(10, d), 16, 55)
    } else {
      EYE.set(t.x + fx * ahead + fz * left, t.y + up, t.z + fz * ahead - fx * left)
      // The rig keeps up with the vehicle and only its offset swings round softly.
      if (s.fresh) this.swing.copy(EYE).sub(SEEN.set(t.x, t.y, t.z))
      else this.swing.lerp(EYE.sub(SEEN.set(t.x, t.y, t.z)), 1 - Math.exp(-dt * 3))
      s.eye.set(t.x, t.y, t.z).add(this.swing)
    }
    const look = SEEN.set(t.x, t.y + t.height * 0.35, t.z)
    if (s.kind === 0) look.set(t.x + fx * 1.4, t.y + 0.5, t.z + fz * 1.4)
    // Walls between the lens and the vehicle spoil the shot.
    V.copy(s.eye).sub(look)
    const d = V.length()
    this.ray.origin = { x: look.x, y: look.y, z: look.z }
    this.ray.dir.x = V.x / d
    this.ray.dir.y = V.y / d
    this.ray.dir.z = V.z / d
    const hit = this.physics.world.castRay(
      this.ray,
      d + 0.2,
      true,
      undefined,
      GROUP.rayWorld,
      undefined,
      ignore ?? undefined
    )
    s.blind = hit ? s.blind + dt : 0
    c.position.copy(s.eye)
    if (hit && s.kind !== 4)
      c.position.copy(look).addScaledVector(V, Math.max(0.6, hit.timeOfImpact - 0.25) / d)
    this.shake *= Math.exp(-dt * 7)
    const q = now * 1000
    const jitter =
      s.kind === 2 ? 0.02 : Math.min(0.03, Math.abs(t.speed) * 0.0011) + this.shake * 0.05
    c.position.y += Math.sin(q * 0.031) * Math.sin(q * 0.011) * jitter
    c.lookAt(look)
    if (s.fresh || Math.abs(fov - c.fov) > 0.05) {
      c.fov = s.fresh ? fov : c.fov + (fov - c.fov) * Math.min(1, dt * 5)
      c.updateProjectionMatrix()
    }
    s.fresh = false
    this.yaw = h
  }
  private readonly swing = new THREE.Vector3()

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

  /** Looks past the other shoulder while a wall takes the room on the usual side. */
  private swapped = false
  private shoulder(t: CameraTarget, aiming: boolean) {
    const { side } = this.sights
    if (!aiming || !side || t.heading !== null) {
      this.swapped = false
      return side
    }
    const way = Math.sign(side)
    const [x, z] = [-Math.cos(this.yaw) * way, Math.sin(this.yaw) * way]
    const need = Math.abs(side) + 0.28
    const y = this.at.y + t.height
    const usual = this.feel(this.at.x, y, this.at.z, x, 0, z, 1.6, null)
    // It takes more room to come back than to leave, so the view never flickers between the two.
    if (this.swapped) this.swapped = usual < need + 0.25
    else if (usual < need - 0.12)
      this.swapped = this.feel(this.at.x, y, this.at.z, -x, 0, -z, 1.6, null) > usual + 0.25
    return this.swapped ? -side : side
  }

  /** Metres to the nearest wall along a line, or reach when there is none. */
  private feel(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
    ignore: RAPIER.RigidBody | null
  ) {
    const { ray } = this
    ray.origin.x = x
    ray.origin.y = y
    ray.origin.z = z
    ray.dir.x = dx
    ray.dir.y = dy
    ray.dir.z = dz
    const hit = this.physics.world.castRay(
      ray,
      reach,
      true,
      undefined,
      // An aiming view stays low beside a bus and closes in, instead of rising over the roof.
      this.aimed ? GROUP.rayCamera : GROUP.rayAim,
      undefined,
      ignore ?? undefined
    )
    return hit?.timeOfImpact ?? reach
  }

  /** Metres of free space behind the hero for a view that looks along a heading. */
  private open(yaw: number, height: number) {
    const { x, y, z } = this.at
    return this.feel(x, y + height, z, -Math.sin(yaw), 0, -Math.cos(yaw), 3, null)
  }

  /** The view from the hero's side, for a hero with their back to a wall. yaw is where it would look with room behind. */
  private beside(dt: number, t: CameraTarget, yaw: number) {
    const a = yaw + this.swung
    const room = Math.min(2.5, Math.max(0.2, this.open(a, t.height) - 0.35))
    this.reach = Math.min(this.reach + (room - this.reach) * Math.min(1, dt * 12), room)
    EYE.set(
      this.at.x - Math.sin(a) * this.reach,
      this.at.y + t.height + 0.1,
      this.at.z - Math.cos(a) * this.reach
    )
    // Keep the lens off the wall that the hero leans on.
    const wall = this.feel(EYE.x, EYE.y, EYE.z, -Math.sin(yaw), 0, -Math.cos(yaw), 0.3, null)
    EYE.x += Math.sin(yaw) * (0.3 - wall)
    EYE.z += Math.cos(yaw) * (0.3 - wall)
    const look = yaw + this.swung * 0.62
    const cp = Math.cos(this.pitch)
    this.camera.position.copy(EYE)
    this.camera.lookAt(
      EYE.x + Math.sin(look) * cp * 10,
      EYE.y + Math.sin(this.pitch) * 10,
      EYE.z + Math.cos(look) * cp * 10
    )
    this.widen(dt, 62)
  }

  /** Metres of free space along a line and beside it, wide enough for the whole view. */
  private clear(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    reach: number,
    left: number,
    right: number,
    ignore: RAPIER.RigidBody | null
  ) {
    const [rx, rz] = [RIGHT.x, RIGHT.z]
    return Math.min(
      this.feel(x, y, z, dx, dy, dz, reach, ignore),
      this.feel(x + rx * right, y, z + rz * right, dx, dy, dz, reach, ignore),
      this.feel(x - rx * left, y, z - rz * left, dx, dy, dz, reach, ignore)
    )
  }

  /** Finds the spot under the crosshair before the camera moves. */
  private sightOn() {
    const { mark, ray } = this
    const p = this.camera.position
    const f = this.forward
    // Start past the hero, whose own back is no target.
    const from = this.reach + 0.4
    ray.origin.x = p.x + f.x * from
    ray.origin.y = p.y + f.y * from
    ray.origin.z = p.z + f.z * from
    ray.dir.x = f.x
    ray.dir.y = f.y
    ray.dir.z = f.z
    const hit = this.physics.world.castRay(ray, 60, true, undefined, GROUP.rayShot)
    mark.copy(p).addScaledVector(f, from + Math.max(2, hit?.timeOfImpact ?? 60))
  }

  /** Turns the view back to that spot from the camera's new place. */
  private stayOn(eye: THREE.Vector3, yaw: number, pitch: number) {
    const x = this.mark.x - eye.x
    const z = this.mark.z - eye.z
    const turn = Math.atan2(x, z) - yaw
    const tip = Math.atan2(this.mark.y - eye.y, Math.hypot(x, z)) - pitch
    this.yaw += THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.06, 0.06)
    this.pitch += THREE.MathUtils.clamp(tip, -0.06, 0.06)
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
    // Start at full length. A wall behind the hero still pulls the view in at once.
    this.reach = 99
    this.lift = this.tilt = this.steep = this.swung = this.aside = 0
  }

  /** Swings the view softly to a heading, unless you look around yourself. */
  turnTo(yaw: number, dt: number) {
    if (this.idle > 0.4) this.yaw += wrap(yaw - this.yaw) * (1 - Math.exp(-dt * 3))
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
    if (this.cinema && t.heading !== null && !aiming) {
      this.shootRide(dt, t, ignore)
      return
    }
    this.cinema = false
    // Raising a gun moves the camera to the shoulder. Hold the crosshair on the same spot, so the view does not swing.
    const shoulder = this.shoulder(t, aiming)
    const moving =
      Math.abs((aiming ? 1 : 0) - this.aim) > 0.004 ||
      (aiming && Math.abs(shoulder - this.now.side) > 0.01)
    const closing = !this.first && moving
    if (closing) this.sightOn()
    const [yaw0, pitch0] = [this.yaw, this.pitch]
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
      this.now[k] +=
        ((k === 'side' ? shoulder : this.sights[k]) - this.now[k]) * (this.aim < 0.1 ? 1 : ease)
    // A nudge of the mouse is no wish to look around.
    this.idle = Math.abs(dx) + Math.abs(dy) > 0.004 ? 0 : this.idle + dt
    this.aim += ((aiming ? 1 : 0) - this.aim) * (1 - Math.exp(-dt * 24))
    this.aimed = aiming ? 0 : this.aimed + dt
    if (t.heading === null) this.course = null
    else {
      const spun = this.course === null ? 0 : wrap(t.heading - this.course)
      this.course = t.heading
      if (Math.abs(spun) < 0.4) {
        this.turning += (spun / Math.max(dt, 1e-3) - this.turning) * Math.min(1, dt * 12)
        // While you look around, the view still turns with the vehicle.
        if (this.idle < 0.9 && !this.first) this.yaw += spun
      }
      this.backing = t.speed < -3 ? this.backing + dt : 0
      // Stuck or creeping in a lane, you still want to see past the bonnet, not the wall beside you.
      if (this.idle >= 0.9 && (Math.abs(t.speed) > 1.2 || t.pedal)) {
        // The view swings into the bend a little ahead of the bonnet, so you see where you go.
        const lead = t.speed > 0 ? THREE.MathUtils.clamp(this.turning * 0.42, -0.5, 0.5) : 0
        const want = this.backing > 1.2 ? t.heading + Math.PI : t.heading + lead
        const pace = Math.min(5.5, (t.pedal ? 2 : 1.2) + Math.abs(t.speed) * 0.3)
        this.yaw += wrap(want - this.yaw) * (1 - Math.exp(-dt * pace))
        this.pitch += (-0.13 + this.climb * 0.75 - this.pitch) * Math.min(1, dt * 1.2)
      }
    }
    this.climb += (t.climb - this.climb) * Math.min(1, dt * 3)
    this.trail += (t.speed - this.trail) * Math.min(1, dt * 2.2)
    this.back = input.held('lookBack') ? 1 : 0
    const follow = 1 - Math.exp(-dt * (22 + Math.abs(t.speed) * 30))
    this.at.x += (t.x - this.at.x) * follow
    this.at.z += (t.z - this.at.z) * follow
    this.at.y += (t.y - this.at.y) * (1 - Math.exp(-dt * 10))

    if (this.first) {
      this.inside(dt, t, s.shake)
      return
    }
    this.facing = null
    const yaw = this.yaw + this.back * Math.PI
    let cp = Math.cos(this.pitch)
    let fx = Math.sin(yaw) * cp
    let fy = Math.sin(this.pitch)
    let fz = Math.cos(yaw) * cp
    RIGHT.set(-Math.cos(yaw), 0, Math.sin(yaw))
    // The view swings a little to the outside of a bend, and hangs back when you pull away.
    // A crash stops the vehicle at once, but the view closes in softly.
    const hang = THREE.MathUtils.clamp(
      Math.sign(t.speed) * (t.speed - this.trail) * 0.32,
      -0.9,
      1.6
    )
    // The vehicle leaves the view behind at once, so you see the throttle bite.
    this.hang += (hang - this.hang) * Math.min(1, dt * (hang > this.hang ? 12 : 5))
    this.sway += ((t.heading === null ? 0 : t.lean) - this.sway) * Math.min(1, dt * 4)
    const far =
      t.distance * this.zoom * (1 - this.aim) +
      this.now.back * this.aim +
      Math.min(1.6, Math.abs(t.speed) * 0.035) +
      this.hang
    let side = 0.42 * (1 - this.aim) * (t.distance < 5 ? 1 : 0) + this.now.side * this.aim
    side += this.sway * 5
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
      const solid = this.aimed ? GROUP.rayWorld : GROUP.rayAim
      const wall = this.physics.world.castRay(ray, 1.2, true, undefined, solid)
      if (wall) side = way * Math.min(Math.abs(side), Math.max(0, wall.timeOfImpact - 0.28))
    }
    const up = t.height + 0.12 * this.aim
    const ox = this.at.x + RIGHT.x * side
    const oy = this.at.y + up
    const oz = this.at.z + RIGHT.z * side

    // Pull in front of walls. At least two rays must hit, so lamp posts and wires never make the view jump.
    const away = far + 0.35
    const mid = this.feel(ox, oy, oz, -fx, -fy, -fz, away, ignore)
    // The outer rays start on this side of any wall beside the hero, or they would miss it from behind.
    const right = Math.min(0.3, this.feel(ox, oy, oz, RIGHT.x, 0, RIGHT.z, 0.36, ignore) - 0.06)
    const left = Math.min(0.3, this.feel(ox, oy, oz, -RIGHT.x, 0, -RIGHT.z, 0.36, ignore) - 0.06)
    const a = this.feel(ox + RIGHT.x * right, oy, oz + RIGHT.z * right, -fx, -fy, -fz, away, ignore)
    const b = this.feel(ox - RIGHT.x * left, oy, oz - RIGHT.z * left, -fx, -fy, -fz, away, ignore)
    // The view stands off to one side, so an awning that ends at the hero's shoulder leaves those rays free and still hides them.
    // Only an awning on the line from their head to the lens counts, so no lamp post makes the view jump.
    let cover = away
    if (t.heading === null && side) {
      const { ray } = this
      ray.origin.x = this.at.x
      ray.origin.y = oy
      ray.origin.z = this.at.z
      const dx = RIGHT.x * side - fx * away
      const dy = -fy * away
      const dz = RIGHT.z * side - fz * away
      const len = Math.hypot(dx, dy, dz)
      ray.dir.x = dx / len
      ray.dir.y = dy / len
      ray.dir.z = dz / len
      const hit = this.physics.world.castRay(ray, len, true, undefined, GROUP.rayShade)
      if (hit) cover = Math.min(hit.timeOfImpact, away - 0.01)
    }
    const hits = +(mid < away) + +(a < away) + +(b < away) + (cover < away ? 2 : 0)
    const wall = Math.min(mid, a, b, cover)
    let room = hits > 1 ? Math.max(wall - 0.3, Math.min(0.2, wall * 0.6)) : far
    // With a wall close behind, the view climbs and looks down on the hero instead of ending up inside them.
    const tight = room < (this.steep > 0 ? 1.9 : 1.3) && this.aim < 0.05 && this.pitch < 0.25
    // It takes less room to stay up than to climb, so the view never flips between the two.
    const least = this.steep > 0 ? 1.7 : 2.1
    let steep = 0
    // Under an awning or a balcony the view from above would show its cloth and hide the hero.
    if (
      tight &&
      this.feel(ox, oy, oz, 0, 1, 0, 3.5, ignore) >= 3.5 &&
      this.feel(this.at.x, oy, this.at.z, 0, 1, 0, 3.5, ignore) >= 3.5
    )
      for (const down of [0.45, 0.8, 1.1]) {
        const p = Math.max(this.pitch - down, -1.25)
        const c = Math.cos(p)
        const [dx, dy, dz] = [-Math.sin(yaw) * c, -Math.sin(p), -Math.cos(yaw) * c]
        if (this.clear(ox, oy, oz, dx, dy, dz, away, left, right, ignore) < least) continue
        steep = this.pitch - p
        break
      }
    this.steep = steep
    this.tilt += (steep - this.tilt) * Math.min(1, dt * (steep > this.tilt ? 9 : aiming ? 16 : 4))
    if (this.tilt > 0.01) {
      const p = this.pitch - this.tilt
      cp = Math.cos(p)
      fx = Math.sin(yaw) * cp
      fy = Math.sin(p)
      fz = Math.cos(yaw) * cp
      const open = this.clear(ox, oy, oz, -fx, -fy, -fz, away, left, right, ignore)
      room = open < away ? Math.max(open - 0.3, Math.min(0.2, open * 0.6)) : far
    }
    if (t.heading === null) {
      // Flat against a wall the view slides round to the hero's side, and looks past them into the open.
      if (!tight || steep) this.aside = 0
      else if (!this.aside || this.open(yaw + this.aside, t.height) < 1.5) {
        this.aside = 0
        for (const w of ASIDE) {
          if (this.open(yaw + w, t.height) < 2.2) continue
          this.aside = w
          break
        }
      }
      this.swung += (this.aside - this.swung) * Math.min(1, dt * (this.aside ? 12 : 5))
      if (Math.abs(this.swung) > 0.02 && !aiming) {
        this.beside(dt, t, yaw)
        return
      }
    }
    // It stops at a wall at once, and eases back out.
    this.reach = Math.min(
      this.reach +
        (Math.min(room, far) - this.reach) * Math.min(1, dt * (this.aimed < 0.5 ? 14 : 4)),
      room
    )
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
        this.aimed ? this.ball : this.bead,
        undefined,
        GROUP.rayVehicle,
        undefined,
        ignore ?? undefined
      )
      if (!inside) break
    }
    this.lift += (over - this.lift) * Math.min(1, dt * (over > this.lift ? 14 : 2.5))
    EYE.y += this.lift
    const wade = this.wade(EYE, t.dive)
    EYE.y += wade
    if (closing && !this.back) this.stayOn(EYE, yaw0, pitch0)

    this.shake *= Math.exp(-dt * 7)
    const c = this.camera
    const jar = this.shake * s.shake * 0.12
    if (jar > 2e-4) {
      const q = performance.now() * 0.05
      EYE.x += Math.sin(q * 1.7) * jar
      EYE.y += Math.sin(q * 2.3 + 1) * jar
      EYE.z += Math.sin(q * 1.9 + 2) * jar
    }
    // The road hums through the camera from about 90 km/h, and dirt does so from walking speed.
    const pace = Math.abs(t.speed)
    const hum =
      s.shake *
      (THREE.MathUtils.clamp((pace - 25) / 45, 0, 1) * 0.022 +
        t.rough * Math.min(1, pace / 14) * 0.02)
    if (hum > 0 && t.heading !== null) {
      this.bump += dt * 60
      EYE.y += Math.sin(this.bump * 0.83) * Math.sin(this.bump * 0.31) * hum
    }
    c.position.copy(EYE)
    const to = this.back || this.tilt > 0.01 ? null : this.forward
    c.lookAt(
      EYE.x + (to?.x ?? fx) * 10,
      // The hero stays in the picture while the lake holds the view up.
      EYE.y + (to?.y ?? fy) * 10 - this.lift * 1.6 - (wade * 10) / Math.max(1.2, this.reach),
      EYE.z + (to?.z ?? fz) * 10
    )
    const tilt = this.roll + this.sway * 0.32
    if (tilt) c.rotateZ(tilt)
    if (t.nod) c.rotateX(t.nod * 0.22 * s.shake)
    this.widen(dt, 62 - this.aim * (62 - this.now.fov) + Math.min(20, Math.abs(t.speed) * 0.42))
  }

  private widen(dt: number, fov: number) {
    const c = this.camera
    if (Math.abs(fov - c.fov) < 0.05) return
    c.fov += (fov - c.fov) * (1 - Math.exp(-dt * (this.aim > 0.02 ? 34 : 7)))
    c.updateProjectionMatrix()
  }

  /** The view through the hero's eyes. In a vehicle it turns, tilts, and leans with the cabin. */
  private inside(dt: number, t: CameraTarget, shake: number) {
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
    c.position.y += Math.sin(performance.now() * 0.11) * this.shake * shake * 0.05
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
