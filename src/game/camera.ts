import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { shared } from '../render/shared'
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
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 }
/** Metres the lens keeps from houses, walls, and the ground. */
const SKIN = 0.32
/** Rays to either side of the line behind the hero, in radians. They feel a corner coming before it cuts that line. */
const FEELERS = [-0.6, -0.3, 0.3, 0.6]
/** Where the edges of the lens are, as metres to the right and up from its middle. */
const EDGES = [0.28, 0, -0.28, 0, 0, 0.22, 0, -0.22]
/** The ways the lens is pushed off a wall or the ground: to the right and up. */
const SIDES = [1, 0, -1, 0, 0, -1]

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
  /** Half the width of the hero, the vehicle, or the animal. The line of sight to them stays free this far around. */
  girth: number
  /** True while the hero is off the ground on foot. The view holds its height through a jump. */
  air: boolean
  /** Which way the hero faces on foot. */
  face: number
  /** Whoever the hero trades blows with, who stays in the picture too. */
  foe: { x: number; z: number } | null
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
  /** How fast the followed height changes, and the height a jump started from. */
  private rising = 0
  private floor = 0
  private back = 0
  private idle = 0
  /** The vehicle's heading a frame ago, and how fast it turns in radians a second. */
  private course: number | null = null
  private turning = 0
  private shake = 0
  /** The most metres from the hero to the lens that a wall behind them allows, and seconds since that wall let go. */
  private reach = 99
  private freed = 0
  /** Metres that corners beside the line of sight take off, or -1 before the first look. */
  private pinch = -1
  /** How fast the view turns, in radians a second. */
  private spin = 0
  /** Metres from the hero to the lens right now. */
  private lens = 3.5
  /** A fixed film shot that replaces the follow camera: where it stands and what it frames. */
  shot: { eye: THREE.Vector3; look: THREE.Vector3; fov: number } | null = null
  private readonly look = new THREE.Vector3()
  /** What the crosshair was on before this frame, which it stays on while the view closes in. */
  private readonly mark = new THREE.Vector3()
  private filming: object | null = null
  private lift = 0
  /** Which shoulder the view looks over, 1 or -1, and where it is on the way there. */
  private hand = 1
  private handed = 1
  /** 1 on foot and 0 at the wheel, eased, so the shoulder view never pops in. */
  private afoot = 1
  /** 0 in the open to 1 with a wall right behind the hero. */
  private tight = 0
  /** Metres the view rises over a vehicle with a wall behind it. */
  private rise = 0
  /** The slope the hero walks on along the view, as a tilt of the view in radians. */
  private tilt = 0
  /** Seconds in which the view still comes round behind a hero who has just left a vehicle. */
  private settling = 0
  private readonly was = new THREE.Vector3()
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
    this.opening(this.look.x, this.look.y, this.look.z, 0.4, 0.5)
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
    this.opening(t.x, t.y + 0.5, t.z, t.girth + 0.3, t.girth * 2.4 + 0.3)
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

  /**
   * Tells the picture who the camera follows, so the small things of the street open up on the line to them:
   * a point, the metres around it that stay free, and the metres in front of it where the opening ends.
   */
  private opening(x: number, y: number, z: number, wide: number, stop: number) {
    const far = Math.max(0.01, this.camera.position.distanceTo(SEEN.set(x, y, z)))
    shared.uOpen.value.set(x, y, z, wide)
    // People stop opening sooner than things, or the hero would open up with them.
    // Through the hero's own eyes nothing opens: their hands and the dashboard belong in the picture.
    shared.uOpenEnd.value.set(
      Math.max(0, 1 - stop / far),
      Math.max(0, 1 - (stop + 0.45) / far),
      this.first ? 1e-4 : 1
    )
  }

  /** The side to aim past while a wall takes the room at the usual shoulder. */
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

  /**
   * Metres to the nearest house, wall, or patch of ground along a line, or reach when there is none. Posts, awnings,
   * goods, people, and animals never count: the picture opens them up instead.
   */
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

  /** The same towards a point. */
  private reachTo(
    x: number,
    y: number,
    z: number,
    to: THREE.Vector3,
    ignore: RAPIER.RigidBody | null
  ) {
    const l = Math.hypot(to.x - x, to.y - y, to.z - z)
    if (l < 1e-3) return 0
    return this.feel(x, y, z, (to.x - x) / l, (to.y - y) / l, (to.z - z) / l, l, ignore) / l
  }

  /** Finds the spot under the crosshair before the camera moves. */
  private sightOn() {
    const { mark, ray } = this
    const p = this.camera.position
    const f = this.forward
    // Start past the hero, whose own back is no target.
    const from = this.lens + 0.4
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
    this.was.copy(this.at)
    this.floor = t.y
    if (t.heading !== null) this.yaw = t.heading
    this.pitch = -0.1
    this.trail = t.speed
    // Start at full length. A wall behind the hero still pulls the view in at once.
    this.reach = 99
    this.pinch = -1
    this.spin = 0
    this.freed = 9
    this.lift = this.rise = this.tilt = this.rising = this.tight = this.settling = 0
    this.hand = this.handed = 1
    this.afoot = t.heading === null ? 1 : 0
  }

  /** Seconds in which the view still swings behind a vehicle that you have just got into. */
  private boarded = 0

  /** Call when the hero takes the wheel. You see where you go before you ride off. */
  board() {
    this.boarded = 1.4
    this.idle = 1
  }

  /** Swings the view softly to a heading, unless you look around yourself. */
  turnTo(yaw: number, dt: number) {
    if (this.idle > 0.4) this.yaw += wrap(yaw - this.yaw) * (1 - Math.exp(-dt * 3))
  }

  get forward() {
    const pitch = this.pitch + this.tilt
    return V.set(
      Math.sin(this.yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(this.yaw) * Math.cos(pitch)
    )
  }

  /**
   * Follows the hero's height softly: steps and kerbs do not bob the picture, and a jump leaves it where it is
   * until the hero lands or falls well below where they took off.
   */
  private level(dt: number, t: CameraTarget) {
    const foot = t.heading === null
    let to = t.y
    if (foot && t.air) to = Math.min(t.y + 0.5, Math.max(this.floor, t.y - 1.3))
    else this.floor = t.y
    // A spring without overshoot. It settles in about a quarter of a second on foot, sooner at the wheel.
    const w = 2 / (foot ? (t.air ? 0.22 : 0.16) : 0.1)
    const x = w * dt
    const k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
    const off = this.at.y - to
    const push = (this.rising + w * off) * dt
    this.rising = (this.rising - w * push) * k
    this.at.y = to + (off + push) * k
    // The picture never loses the hero, however fast they fall or climb.
    this.at.y = THREE.MathUtils.clamp(this.at.y, t.y - 1.6, t.y + 1.6)
  }

  /** Looks a little up a slope that the hero climbs and down one that they descend, along the view. */
  private slope(dt: number, t: CameraTarget, aiming: boolean) {
    const dx = t.x - this.was.x
    const dz = t.z - this.was.z
    const dy = t.y - this.was.y
    this.was.set(t.x, t.y, t.z)
    const along = dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)
    const flat = Math.hypot(dx, dz)
    // A raised gun keeps the tilt the view had, so the crosshair does not drift off its mark.
    if (aiming) {
      this.pitch += this.tilt
      this.tilt = 0
    }
    let to = 0
    // Only a walk along the view counts, on the ground, at a pace a slope can explain.
    if (t.heading === null && !t.air && !aiming && flat > dt * 0.8 && Math.abs(dy) < flat)
      to = THREE.MathUtils.clamp(Math.atan2(dy, flat) * 0.55 * (along / flat), -0.16, 0.16)
    this.tilt += (to - this.tilt) * Math.min(1, dt * (flat > dt * 0.8 ? 1.6 : 0.6))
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
    const foot = t.heading === null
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
    if (foot) {
      // Out of a vehicle, the view comes round to where the hero looks and levels out, unless you take it yourself.
      if (this.course !== null) this.settling = 1.1
      this.course = null
      this.settling = this.idle < 0.3 || aiming ? 0 : Math.max(0, this.settling - dt)
      if (this.settling > 0) {
        const ease = 1 - Math.exp(-dt * 3.2)
        this.yaw += wrap(t.face - this.yaw) * ease
        this.pitch += (-0.12 - this.pitch) * ease
      }
      // Whoever you fight stays in the picture: the view follows them round once they near its edge.
      if (t.foe && !aiming && this.idle > 0.5) {
        const off = wrap(Math.atan2(t.foe.x - t.x, t.foe.z - t.z) - this.yaw)
        const past = Math.abs(off) - 0.42
        if (past > 0) this.yaw += Math.sign(off) * past * (1 - Math.exp(-dt * 3.5))
      }
      // Someone who lies on the street is seen from above, not from the level of their shoes.
      if (t.height < 0.9 && this.idle > 0.5)
        this.pitch += Math.min(0, -0.42 - this.pitch) * Math.min(1, dt * 2)
    } else {
      const heading = t.heading as number
      const spun = this.course === null ? 0 : wrap(heading - this.course)
      this.course = heading
      this.settling = 0
      if (Math.abs(spun) < 0.4) {
        this.turning += (spun / Math.max(dt, 1e-3) - this.turning) * Math.min(1, dt * 12)
        // While you look around, the view still turns with the vehicle.
        if (this.idle < 0.9 && !this.first) this.yaw += spun
      }
      // Stuck or creeping in a lane, you still want to see past the bonnet, not the wall beside you.
      this.boarded = this.idle < 0.9 ? 0 : Math.max(0, this.boarded - dt)
      if (this.idle >= 0.9 && (Math.abs(t.speed) > 1.2 || t.pedal || this.boarded)) {
        // The view swings into the bend a little ahead of the bonnet, so you see where you go. In reverse it stays
        // behind the vehicle: a view that turns round swaps left and right under your hands.
        const lead = t.speed > 0 ? THREE.MathUtils.clamp(this.turning * 0.42, -0.5, 0.5) : 0
        const pace = this.boarded ? 6 : Math.min(5.5, (t.pedal ? 2 : 1.2) + Math.abs(t.speed) * 0.3)
        this.yaw += wrap(heading + lead - this.yaw) * (1 - Math.exp(-dt * pace))
        // A vehicle that hangs on a kerb or lies on its side must not point the view at the sky.
        const level = THREE.MathUtils.clamp(-0.13 + this.climb * 0.75, -0.4, 0.12)
        this.pitch += (level - this.pitch) * Math.min(1, dt * 1.2)
      }
    }
    this.climb += (t.climb - this.climb) * Math.min(1, dt * 3)
    this.trail += (t.speed - this.trail) * Math.min(1, dt * 2.2)
    this.back = input.held('lookBack') ? 1 : 0
    const follow = 1 - Math.exp(-dt * (22 + Math.abs(t.speed) * 30))
    this.at.x += (t.x - this.at.x) * follow
    this.at.z += (t.z - this.at.z) * follow
    this.level(dt, t)
    this.slope(dt, t, aiming)

    if (this.first) {
      this.inside(dt, t, s.shake)
      this.opening(t.eye.x, t.eye.y, t.eye.z, 0.3, 0)
      return
    }
    this.facing = null
    const yaw = this.yaw + this.back * Math.PI
    const pitch = this.pitch + this.tilt
    const cp = Math.cos(pitch)
    const fx = Math.sin(yaw) * cp
    const fy = Math.sin(pitch)
    const fz = Math.cos(yaw) * cp
    RIGHT.set(-Math.cos(yaw), 0, Math.sin(yaw))
    // The view swings a little to the outside of a bend, and hangs back when you pull away.
    // A crash stops the vehicle at once, but the view closes in softly.
    // An animal is followed from closer than a car, so it pulls less far ahead.
    const hang = THREE.MathUtils.clamp(
      Math.sign(t.speed) * (t.speed - this.trail) * 0.32,
      -0.9,
      Math.min(1.6, t.distance * 0.22)
    )
    // The vehicle leaves the view behind at once, so you see the throttle bite.
    this.hang += (hang - this.hang) * Math.min(1, dt * (hang > this.hang ? 12 : 5))
    this.sway += ((foot ? 0 : t.lean) - this.sway) * Math.min(1, dt * 4)
    this.afoot += ((foot ? 1 : 0) - this.afoot) * Math.min(1, dt * 5)
    const far =
      t.distance * this.zoom * (1 - this.aim) +
      this.now.back * this.aim +
      Math.min(1.6, Math.abs(t.speed) * 0.035) +
      this.hang
    const y = this.at.y + t.height
    // With a wall close behind, the view looks over the shoulder on the open side.
    if (foot && !aiming) {
      const l = this.feel(this.at.x, y, this.at.z, -RIGHT.x, 0, -RIGHT.z, 1.4, null)
      const r = this.feel(this.at.x, y, this.at.z, RIGHT.x, 0, RIGHT.z, 1.4, null)
      const mine = this.hand > 0 ? r : l
      const other = this.hand > 0 ? l : r
      // It changes sides only in a tight spot and for clearly more room, so it never flickers along a row of shops.
      if (this.tight > 0.3 && mine < 0.75 && other > mine + 0.35) this.hand = -this.hand
      else if (this.hand < 0 && r > 1.1 && this.tight < 0.2) this.hand = 1
    } else this.hand = 1
    this.handed += (this.hand - this.handed) * Math.min(1, dt * 7)
    let side =
      (0.42 + 0.14 * this.tight) * (1 - this.aim) * this.afoot * this.handed +
      this.now.side * this.aim
    side += this.sway * 5
    if (foot && side) {
      // A wall beside the hero must not swallow the camera, which stands off to one side.
      const way = Math.sign(side)
      const wall = this.feel(this.at.x, y, this.at.z, RIGHT.x * way, 0, RIGHT.z * way, 1.2, null)
      side = way * Math.min(Math.abs(side), Math.max(0, wall - SKIN))
    }
    // At head height when it comes close, so the view looks past the hero's ear and not into their back.
    const up = t.height + 0.12 * Math.max(this.aim, this.tight * this.afoot)
    const ox = this.at.x + RIGHT.x * side
    const oy = this.at.y + up
    const oz = this.at.z + RIGHT.z * side

    // Houses, walls, and the ground stop the lens at once. Five lines to where it would stand keep its edges out too.
    const away = far + SKIN
    EYE.set(ox - fx * away, oy - fy * away, oz - fz * away)
    let part = this.reachTo(ox, oy, oz, EYE, ignore)
    for (let i = 0; i < EDGES.length; i += 2) {
      const a = EDGES[i]
      SEEN.set(EYE.x + RIGHT.x * a, EYE.y + EDGES[i + 1], EYE.z + RIGHT.z * a)
      part = Math.min(part, this.reachTo(ox, oy, oz, SEEN, ignore))
    }
    const limit = part < 1 ? Math.max(0.25, part * away - SKIN) : 99
    // In at once, and out softly after a short wait, so it does not pump in and out along a row of shops.
    if (limit <= this.reach) {
      this.reach = limit
      this.freed = 0
    } else {
      this.freed += dt
      if (this.freed > 0.35 || this.aimed < 0.5) {
        const out = 1 - Math.exp(-dt * (this.aimed < 0.5 ? 14 : 3.2))
        this.reach = Math.min(this.reach, far)
        this.reach += (Math.min(limit, far + 0.3) - this.reach) * out
        if (this.reach >= far) this.reach = 99
      }
    }
    // A corner beside that line pulls the view in softly before it cuts the line, so the picture does not jump there.
    let pinch = 0
    for (const a of FEELERS) {
      const bx = -Math.sin(yaw + a) * cp
      const bz = -Math.cos(yaw + a) * cp
      const hit = this.feel(ox, oy, oz, bx, -fy, bz, away, ignore)
      if (hit < away) pinch = Math.max(pinch, (far - hit) * (1 - Math.abs(a) / 0.75))
    }
    // A view that turns meets a corner sooner, so it also feels where it will stand in a sixth of a second.
    this.spin += (wrap(this.yaw - yaw0) / Math.max(dt, 1e-3) - this.spin) * Math.min(1, dt * 14)
    const lead = THREE.MathUtils.clamp(this.spin * 0.16, -0.9, 0.9)
    if (Math.abs(lead) > 0.05) {
      const bx = -Math.sin(yaw + lead) * cp
      const bz = -Math.cos(yaw + lead) * cp
      pinch = Math.max(pinch, (far - this.feel(ox, oy, oz, bx, -fy, bz, away, ignore)) * 0.85)
    }
    const quick = pinch > this.pinch ? 7 + Math.min(10, Math.abs(this.spin) * 3) : 2.2
    this.pinch =
      this.pinch < 0 ? pinch : this.pinch + (pinch - this.pinch) * (1 - Math.exp(-dt * quick))
    const reach = Math.max(0.25, Math.min(far - this.pinch, this.reach))
    this.lens = reach
    const tight = foot ? 1 - THREE.MathUtils.smoothstep(reach, 0.8, 1.7) : 0
    this.tight += (tight - this.tight) * Math.min(1, dt * (tight > this.tight ? 12 : 3))
    EYE.set(ox - fx * reach, oy - fy * reach, oz - fz * reach)
    // A vehicle with a wall behind it is seen from above its roof, not from inside its boot.
    let rise = 0
    if (!foot) {
      rise = THREE.MathUtils.clamp(1 - reach / Math.max(1, far), 0, 1) * Math.min(1.6, far * 0.3)
      rise = Math.min(rise, this.feel(EYE.x, EYE.y, EYE.z, 0, 1, 0, rise + SKIN, ignore) - SKIN)
    }
    this.rise += (Math.max(0, rise) - this.rise) * Math.min(1, dt * 6)
    EYE.y += this.rise
    // Keep the lens off a wall beside it and off the ground below it.
    for (let i = 0; i < SIDES.length; i += 2) {
      const a = SIDES[i]
      const b = SIDES[i + 1]
      const gap = this.feel(EYE.x, EYE.y, EYE.z, RIGHT.x * a, b, RIGHT.z * a, SKIN, ignore)
      if (gap >= SKIN) continue
      EYE.x -= RIGHT.x * a * (SKIN - gap)
      EYE.y -= b * (SKIN - gap)
      EYE.z -= RIGHT.z * a * (SKIN - gap)
    }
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
    if (hum > 0 && !foot) {
      this.bump += dt * 60
      EYE.y += Math.sin(this.bump * 0.83) * Math.sin(this.bump * 0.31) * hum
    }
    c.position.copy(EYE)
    const to = this.back ? null : this.forward
    // The hero or the vehicle stays in the picture while the view is held up over a roof or a lake.
    const held = this.lift + this.rise + wade
    c.lookAt(
      EYE.x + (to?.x ?? fx) * 10,
      EYE.y + (to?.y ?? fy) * 10 - (held * 10) / Math.max(2, reach + 1),
      EYE.z + (to?.z ?? fz) * 10
    )
    const tilt = this.roll + this.sway * 0.32
    if (tilt) c.rotateZ(tilt)
    if (t.nod) c.rotateX(t.nod * 0.22 * s.shake)
    this.widen(dt, 62 - this.aim * (62 - this.now.fov) + Math.min(20, Math.abs(t.speed) * 0.42))
    if (foot) this.opening(t.x, t.y + t.height * 0.72, t.z, t.girth + 0.05, t.girth + 0.05)
    else this.opening(t.x, t.y + 0.5, t.z, t.girth + 0.3, t.girth * 2.4 + 0.3)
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
