import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { Animal } from '../animals'
import type { Action, Person } from '../people'
import { HERO } from '../people/gaits'
import type { Cause } from '../people/ragdoll'
import type { Vehicle } from '../vehicles'
import { lip } from '../vehicles/digger'
import { ROAD } from '../world/data'
import { Boarding } from './boarding'
import type { CameraTarget } from './camera'
import type { Game } from './game'
import { padInUse, rumble } from './gamepad'
import { type Ladder, OFF } from './ladders'
import { airTime, canJump, GRAVITY, LEAP } from './leap'
import { doorSound, fallSound, startSound, stepSound } from './noises'
import type { Npc } from './npc'
import { GROUP } from './physics'
import { type HeroId, store } from './store'

const RADIUS = 0.28
const HALF = 0.58
/** Speeds on foot in m/s: with a weapon raised or sneaking, a brisk walk, a jog, and a sprint. */
const AIMED = 1.7
const WALK = 2
const JOG = 3.4
const SPRINT = 6.4
/** Seconds a held run takes to build from a jog into a sprint. */
const RUN_UP = 0.9
/** How hard a runner brakes once the keys are released, in m/s2. Keep it equal to PULL_UP in src/people/person.ts. */
const PULL_UP = 18
/** The fastest the body turns on foot, in radians a second: right round takes a quarter of a second. */
const TURN_RATE = 12
/** The same for a hero who stands and turns on the spot. */
const SPOT_RATE = 9

const V = new THREE.Vector3()
const M = new THREE.Matrix4()
const S = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
const TURN = new THREE.Quaternion()
const ASIDE = new THREE.Vector3()
const LIP = new THREE.Vector3()
const EDGE = new THREE.Vector3()
const BACK = new THREE.Quaternion()

/** What can hurt the hero. */
export type Harm =
  | 'police'
  | 'shot'
  | 'blast'
  | 'fire'
  | 'crash'
  | 'jump'
  | 'fall'
  | 'runOver'
  | 'drowned'
  | 'dog'
  | 'beaten'
  | 'lathi'

type State =
  'foot' | 'boarding' | 'driving' | 'riding' | 'swim' | 'down' | 'dead' | 'climb' | 'ladder'

/** The hero you control: walking, climbing, swimming, driving, fighting, and getting hurt. */
export class Player {
  person: Person
  hero: HeroId
  state: State = 'foot'
  /** Feet position. */
  readonly pos = new THREE.Vector3()
  /** Set during a race. Falls, crashes, and the pack behind you cost time there, not your life. */
  spared = false
  heading = 0
  /** Planar speed in m/s. */
  speed = 0
  health = 100
  armour = 0
  stamina = 1
  vehicle: Vehicle | null = null
  seat = 0
  /** Seconds of work left under the dashboard before a stolen engine starts. */
  wiring = 0
  /** Locks movement during scripted moments. */
  frozen = false
  /** When a scripted moment last held the hero. Space that skipped its last line must not make them jump. */
  private heldAt = -9
  aiming = false
  /** Heading the body holds whatever the legs do, as with your back to a wall. */
  face: number | null = null
  /** Seconds left of a roll, and its direction. */
  private rolling = 0
  private rollX = 0
  private rollZ = 0
  private readonly want = { x: 0, z: 0, speed: 0 }
  private vy = 0
  /** Set while a cabin or a train carries the hero: where they sit, and how far the camera stands off. */
  carried: {
    x: number
    y: number
    z: number
    heading: number
    distance: number
    height: number
    /** What carries them, when it is a vehicle. Their own shots pass through it. */
    by?: Vehicle
  } | null = null
  /** Set while a parachute carries the hero: the velocity it gives. */
  glide: THREE.Vector3 | null = null
  private grounded = true
  private airFrom = 0
  /** Whether the hero left the ground by jumping, and when the feet last stood on it. */
  private leapt = false
  private stoodAt = 0
  private readonly last = new THREE.Vector3()
  readonly vel = new THREE.Vector3()
  private readonly body: RAPIER.RigidBody
  private readonly collider: RAPIER.Collider
  private readonly mover: RAPIER.KinematicCharacterController
  private boarding: Boarding | null = null
  /** Whether you push to move while a scripted move still plays, which cuts its end short. */
  eager = false
  /** When the hero last stepped out, so a second tap on the key does not climb straight back in. */
  private outAt = -9
  private down = 0
  hurtAt = -99
  private stepAt = 0
  /** Whether the stick or keys were let go since the walk to a door began. */
  private let = false
  private wantX = 0
  private wantZ = 0
  private wantSpeed = 0
  /** Seconds the run button has been held on the move, and whether the hero is out of breath and can only jog. */
  private running = 0
  private winded = false
  private jumpAt = -9
  /** A wall being climbed: the ledge, the way over it, and progress in seconds. over is the top of a wall to vault. */
  private readonly ledge = {
    x: 0,
    y: 0,
    z: 0,
    fromX: 0,
    fromY: 0,
    fromZ: 0,
    t: 0,
    time: 0,
    over: 0
  }
  private grabAt = 0
  /** Metres below the surface that a swimmer wants to be. */
  depth = 0
  /** How far the feet hang under the surface: less for a crawl, which lies flat, than for treading water. */
  private float = 1.2
  /** Air left in the lungs, from 0 to 1. It runs down under water. */
  breath = 1
  private gaspAt = 0
  private readonly target: CameraTarget = {
    x: 0,
    y: 0,
    z: 0,
    heading: null,
    distance: 3.6,
    height: 1.5,
    speed: 0,
    pedal: false,
    climb: 0,
    lean: 0,
    nod: 0,
    eye: new THREE.Vector3(),
    up: null,
    rough: 0,
    dive: 0,
    girth: 0.4,
    air: false,
    face: 0,
    foe: null
  }
  private readonly cabinUp = new THREE.Vector3()

  constructor(
    private readonly g: Game,
    hero: HeroId,
    x: number,
    z: number,
    heading: number
  ) {
    this.hero = hero
    this.person = g.people.create(hero, 0.5)
    this.person.gait = HERO[this.person.info.sex === 'f' ? 'f' : 'm']
    const w = g.physics.world
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
    this.collider = w.createCollider(
      RAPIER.ColliderDesc.capsule(HALF, RADIUS).setCollisionGroups(GROUP.person),
      this.body
    )
    this.mover = w.createCharacterController(0.02)
    this.mover.enableAutostep(0.42, 0.18, true)
    this.mover.enableSnapToGround(0.35)
    this.mover.setMaxSlopeClimbAngle((52 * Math.PI) / 180)
    this.mover.setMinSlopeSlideAngle((60 * Math.PI) / 180)
    // One person can't shove a parked car.
    this.mover.setApplyImpulsesToDynamicBodies(false)
    this.place(x, z, heading)
  }

  /** Puts the hero on the ground at a point, on foot. */
  place(x: number, z: number, heading: number, y = this.g.surface(x, z)) {
    // A trip can start while you lie on the street, and after a death it always does. The body must come along at once.
    if (this.person.ragdolling) this.person.recover(9)
    this.stand(x, z, heading, y)
  }

  /** The same for a hero whose body gets up by itself. */
  private stand(x: number, z: number, heading: number, y: number) {
    this.leave()
    this.pos.set(x, y + 0.05, z)
    this.last.copy(this.pos)
    this.heading = heading
    this.vy = 0
    this.speed = 0
    this.vel.set(0, 0, 0)
    this.grounded = true
    this.airFrom = this.pos.y
    this.state = 'foot'
    this.body.setEnabled(true)
    this.syncBody()
    this.person.root.position.copy(this.pos)
    this.person.root.rotation.set(0, heading, 0)
  }

  switchTo(hero: HeroId) {
    if (hero === this.hero) return
    this.hero = hero
    this.person.look = hero
    this.person.gait = HERO[this.person.info.sex === 'f' ? 'f' : 'm']
    this.g.economy?.dress()
    this.person.grow(this.g.cheats.size)
    this.g.combat.dress()
  }

  private syncBody() {
    this.body.setTranslation({ x: this.pos.x, y: this.pos.y + HALF + RADIUS, z: this.pos.z }, false)
  }

  /** Finds the closest open spot when a fall ends inside a wall. */
  private unwedge() {
    const { g, pos } = this
    if (!g.solidAt(pos.x, pos.z, pos.y - 0.3) && !this.indoors(pos.x, pos.z, pos.y)) return
    for (let r = 0.6; r < 6; r += 0.6)
      for (let a = 0; a < 6.28; a += 0.52) {
        const x = pos.x + Math.sin(a) * r
        const z = pos.z + Math.cos(a) * r
        if (g.solidAt(x, z, g.surface(x, z, pos.y)) || g.occupancy.blocked(x, z)) continue
        pos.x = x
        pos.z = z
        return
      }
  }

  /** Turns on the spot towards a point. */
  turnTo(x: number, z: number) {
    const d = Math.atan2(x - this.pos.x, z - this.pos.z) - this.heading
    this.heading += Math.atan2(Math.sin(d), Math.cos(d)) * 0.12
  }

  /** Feet on something solid. */
  get standing() {
    return this.grounded
  }

  get inVehicle() {
    return this.state === 'driving'
  }

  /** Where the camera should orbit. */
  get focus(): CameraTarget {
    const t = this.target
    const { x, y, z } = this.pos
    t.dive = this.state === 'swim' ? this.g.world.waterLevel(x, z) - this.float - y : 0
    if (this.g.camera.first) {
      this.person.bone('head').getWorldPosition(t.eye)
      const a = this.vehicle ? this.vehicle.heading : this.heading
      t.eye.x += Math.sin(a) * 0.13
      t.eye.z += Math.cos(a) * 0.13
      t.eye.y += 0.07
    }
    if (this.vehicle && this.state === 'driving') {
      const v = this.vehicle
      t.up = this.cabinUp.set(0, 1, 0).applyQuaternion(v.quaternion)
      t.climb = Math.asin(
        THREE.MathUtils.clamp(V.set(0, 0, 1).applyQuaternion(v.quaternion).y, -1, 1)
      )
      t.x = v.position.x
      t.y = v.position.y + 0.3
      t.z = v.position.z
      t.heading = v.heading
      t.distance = v.spec.camera.distance
      t.height = v.spec.camera.height
      t.speed = v.speed
      t.pedal = Math.abs(v.input.throttle) > 0.1
      t.girth = v.spec.size.x / 2
      t.air = false
      t.foe = null
      t.lean = v.spec.class === 'bike' ? 0 : v.roll
      t.nod = v.nod
      t.rough = 0
      if ('wheels' in v.sim)
        for (const w of v.sim.wheels) if (w.touching) t.rough += w.loose / v.sim.wheels.length
      return t
    }
    if (this.state === 'riding') return this.g.riding.focus(t)
    // Follow the drawn position. The physics one moves in 60 Hz steps, which makes the hero judder.
    const p =
      this.state === 'down' || this.state === 'dead'
        ? this.person.position
        : this.person.root.position
    t.x = p.x
    t.y = p.y
    t.z = p.z
    t.heading = null
    t.up = null
    t.girth = 0.4
    t.air = !this.grounded && this.state === 'foot'
    t.face = this.heading
    t.foe = this.g.combat.melee.rival
    t.climb = t.lean = t.nod = t.rough = 0
    t.pedal = false
    t.distance = this.carried?.distance ?? (this.glide ? 10 : 3.5)
    // The view rises with the hero as they get to their feet.
    const low = 0.8 * Math.min(1, this.person.getUpTime / 0.9) + 0.42 * this.stoop
    const lying = this.state === 'down' || this.state === 'dead'
    t.height = this.carried?.height ?? (lying ? 0.7 : 1.5 - low)
    // The view stays outside a bus or a lorry until the hero stands on the street.
    const high = this.boarding?.leaving
    if (high) t.distance = Math.max(t.distance, high.spec.camera.distance * 0.75)
    t.speed = 0
    return t
  }

  /** Reads the controls. Runs once a frame, before physics. */
  control(dt: number) {
    const { input, camera } = this.g
    if (this.state === 'dead') return
    if (this.state === 'driving') {
      this.drive(dt)
      // Once the cabin is full, the hero swims out.
      if (this.vehicle?.drowned && (this.vehicle.wet >= 1 || this.vehicle.flooded > 4.5)) {
        this.exit(true)
        return
      }
      if (input.hit('enter') && !this.frozen) this.exit()
      return
    }
    if (this.state === 'riding') {
      this.g.riding.control(dt)
      return
    }
    if (this.frozen) this.heldAt = this.g.time
    this.eager = !this.frozen && Math.hypot(input.moveX, input.moveY) > 0.4
    if (this.state === 'boarding') {
      // Letting go and pushing again calls off the walk to a door.
      if (!this.eager) this.let = true
      else if (this.let && this.boarding?.walking) this.place(this.pos.x, this.pos.z, this.heading)
      return
    }
    if (this.state === 'down' || this.state === 'climb') return
    this.aiming = !this.frozen && input.held('aim') && this.state === 'foot'
    // On the back of a lorry there is nowhere to walk, climb, or board.
    if (this.carried) return
    let mx = this.frozen ? 0 : input.moveX
    let my = this.frozen ? 0 : input.moveY
    const push = Math.min(1, Math.hypot(mx, my))
    if (push > 0.01) {
      const l = Math.hypot(mx, my)
      mx /= l
      my /= l
    }
    const s = Math.sin(camera.yaw)
    const c = Math.cos(camera.yaw)
    this.wantX = s * my - c * mx
    this.wantZ = c * my + s * mx
    const { burden } = this.g.combat
    // A key or a light push walks. The run button jogs at once and builds into a sprint while breath lasts.
    const slow = this.aiming || this.g.combat.stealth.sneaking
    const run = input.held('sprint') && push > 0.5 && !this.aiming && burden < 2
    if (this.stamina <= 0.02) this.winded = true
    else if (this.stamina > 0.3 || !run) this.winded = false
    this.running = run && !this.winded ? this.running + dt : 0
    const build = THREE.MathUtils.smoothstep(this.running, 0.1, RUN_UP)
    const sprint = build > 0
    this.stamina = THREE.MathUtils.clamp(
      this.stamina + (sprint ? -dt / this.g.economy.wind : dt / 7),
      0,
      1
    )
    this.wantSpeed = slow
      ? push * AIMED
      : run
        ? push * (JOG + (SPRINT - JOG) * build)
        : !input.stick
          ? WALK
          : push < 0.6
            ? (WALK * push) / 0.6
            : JOG * push
    if (push < 0.01) this.wantSpeed = 0
    // A minigun turns a run into a trudge, and spinning barrels into a slow walk.
    if (burden && this.state === 'foot')
      this.wantSpeed = Math.min(
        this.wantSpeed * (sprint ? 0.68 : 0.82),
        burden > 1 ? 1.35 * push : 9
      )
    this.stunned = Math.max(0, this.stunned - dt)
    // A blow or a punch of your own plants your feet.
    if (this.person.getUpTime > 0.24) this.wantSpeed = 0
    else if (this.stunned > 0 || this.g.combat.busy) this.wantSpeed *= 0.12
    if (this.state === 'swim') this.wantSpeed = push * (sprint ? 2.6 : 1.7) * this.g.cheats.swim
    else if (sprint) this.wantSpeed *= this.g.cheats.run
    this.breathe(dt, input.held('crouch') && !this.frozen)
    this.pastime(dt)
    this.haul(dt)
    const { cover } = this.g.combat
    if (cover.active) {
      const w = this.want
      w.x = this.wantX
      w.z = this.wantZ
      w.speed = this.wantSpeed
      cover.steer(w, dt, this.aiming)
      this.wantX = w.x
      this.wantZ = w.z
      this.wantSpeed = w.speed
      if (cover.active) return
    }
    if (this.rolling > 0) {
      this.rolling -= dt
      this.wantX = this.rollX
      this.wantZ = this.rollZ
      this.wantSpeed = 5.4
      this.aiming = false
      return
    }
    if (this.state === 'ladder') {
      // Pushing the stick up climbs, whichever way the camera looks.
      this.wantSpeed = my * push
      if (input.hit('jump') || input.hit('enter') || input.hit('crouch')) this.letGo()
      return
    }
    if (this.state === 'foot' && push > 0.3 && burden < 2 && !this.aiming && !this.frozen) {
      const l =
        this.g.time - this.offAt > 0.6 && this.g.ladders.reach(this.pos, this.wantX, this.wantZ)
      if (l) {
        this.grasp(l)
        return
      }
    }
    const free = burden < 2 && !this.frozen && this.stunned <= 0 && this.g.time - this.heldAt > 1
    if (free && input.hit('jump') && this.aiming && push > 0.3 && this.grounded) {
      // Aiming and jumping dives into a roll.
      this.rolling = 0.62
      this.rollX = this.wantX
      this.rollZ = this.wantZ
      this.person.stop('aim')
      this.person.play('roll')
      this.g.sound.play('jump', { at: this.pos })
      return
    }
    if (free && input.hit('jump') && !this.climb()) this.jumpAt = this.g.time
    if (input.hit('enter') && !this.frozen && this.g.time - this.outAt > 0.45) this.tryBoard()
  }

  /** Starts a roll the way the hero moves. */
  private roll() {
    this.rolling = 0.8
    this.rollX = this.wantX
    this.rollZ = this.wantZ
    this.heading = Math.atan2(this.wantX, this.wantZ)
    this.stamina = Math.max(0, this.stamina - 0.1)
    this.person.play('roll', { rate: 1.75 })
    this.g.sound.play('land', { at: this.pos, gain: 0.5 })
  }

  /** Seconds a swimmer has pushed against a bank, and how far the body tips down or up on its way through the water. */
  private pressing = 0
  private tip = 0

  /** Pulls a swimmer out onto a bank, a jetty, or a step that they swim against. */
  private haul(dt: number) {
    const { x, z } = this.pos
    const deep = this.g.world.waterLevel(x, z) - this.pos.y
    // Someone who stands up to the waist in water before a wall gets out the same way.
    if (this.state !== 'swim' && (this.state !== 'foot' || deep < 0.6)) return
    const blocked = this.wantSpeed > 0.5 && this.speed < this.wantSpeed * 0.45
    this.pressing = blocked && this.depth < 0.3 ? this.pressing + dt : 0
    if (this.pressing < 0.22 || deep > 1.5) return
    this.pressing = 0
    if (this.climb(0.6, 3.2)) return
    // Too low to grab and too high to step on: a push up lifts the feet over it. A high wall is no use.
    const { ray, physics } = this.g
    Object.assign(ray.origin, { x, y: this.pos.y + 1.3, z })
    Object.assign(ray.dir, { x: this.wantX, y: 0, z: this.wantZ })
    if (physics.world.castRay(ray, 1, true, undefined, GROUP.rayWorld)) return
    if (this.state === 'swim') this.float = 0.45
    this.vy = 3.2
  }

  /** The ladder the hero is on or swings onto, and when they last let go of one. */
  private rungs: Ladder | null = null
  private offAt = -9

  /** Takes hold of a ladder: from the ground at once, and from the roof by stepping over the edge backwards. */
  private grasp(l: Ladder) {
    this.rungs = l
    const [x, z] = [l.x + l.nx * OFF, l.z + l.nz * OFF]
    this.person.stop('fall')
    if (this.pos.y > l.top - 1.2) {
      const y = l.top - 1.5
      this.swingOver(Math.atan2(-l.nx, -l.nz), x, y, z, 0.95, l.top + 0.5)
      this.person.play('ladder', { loop: true, rate: 1.4 })
      return
    }
    this.state = 'ladder'
    this.aiming = false
    this.vel.set(0, 0, 0)
    this.g.sound.play('step', { at: this.pos })
  }

  private letGo() {
    this.rungs = null
    this.offAt = this.g.time
    this.state = 'foot'
    this.person.stop('ladder', 0.2)
    this.vy = 0
    this.airFrom = this.pos.y
    this.grounded = false
  }

  /** Moves the hero along the rungs: up over the top, down to the ground, or a slide down with sprint. */
  private rung(h: number) {
    const l = this.rungs
    if (!l) return
    this.last.copy(this.pos)
    const w = this.wantSpeed
    const pace = w > 0.2 ? 1.55 * w : w < -0.2 ? (this.g.input.held('sprint') ? -5 : 1.9 * w) : 0
    this.vy += (pace - this.vy) * Math.min(1, h * 12)
    const k = Math.min(1, h * 12)
    this.pos.x += (l.x + l.nx * OFF - this.pos.x) * k
    this.pos.z += (l.z + l.nz * OFF - this.pos.z) * k
    this.pos.y += this.vy * h
    const d = Math.atan2(-l.nx, -l.nz) - this.heading
    this.heading += Math.atan2(Math.sin(d), Math.cos(d)) * k
    this.airFrom = this.pos.y
    this.speed = 0
    this.syncBody()
    if (this.pos.y < l.foot + 0.05 && this.vy <= 0) {
      this.pos.y = l.foot + 0.05
      this.letGo()
      this.grounded = true
    } else if (this.pos.y > l.top - 1.15 && this.vy > 0) {
      this.rungs = null
      this.offAt = this.g.time + 0.6
      this.person.stop('ladder', 0.15)
      const [x, z] = [l.x - l.nx * 0.75, l.z - l.nz * 0.75]
      this.swingOver(this.heading, x, l.roof + 0.03, z, 0.72, l.top + 0.3)
    }
  }

  private waited = 0
  private pastimes = 0
  private hobby: Action | null = null

  /** Left standing for a while, the hero reads the phone, dusts off, or takes a photo. Any key ends it at once. */
  private pastime(dt: number) {
    const { combat, input, police } = this.g
    const calm =
      this.state === 'foot' &&
      this.grounded &&
      this.wantSpeed === 0 &&
      !this.frozen &&
      !this.aiming &&
      !combat.busy &&
      combat.current === 'fists' &&
      !combat.stealth.sneaking &&
      !combat.cover.active &&
      !police.stars &&
      !input.hit('use')
    if (!calm) {
      this.waited = 0
      if (this.hobby) this.person.stop(this.hobby, 0.15)
      this.hobby = null
      return
    }
    this.waited += dt
    if (this.hobby && this.waited > 7) {
      this.person.stop(this.hobby, 0.4)
      this.hobby = null
      this.waited = 0
    } else if (!this.hobby && this.waited > 14) {
      this.hobby = (['text', 'dust', 'photo'] as const)[this.pastimes++ % 3]
      this.person.play(this.hobby, { upper: true })
      this.waited = 0
    }
  }

  /** Spends air under water and gets it back at the surface. dive holds the swimmer down. */
  private breathe(dt: number, dive: boolean) {
    const swim = this.state === 'swim'
    this.depth = THREE.MathUtils.clamp(this.depth + (swim && dive ? 1.7 : -2.6) * dt, 0, 5)
    this.float += ((this.wantSpeed > 0.3 ? 0.93 : 1.2) - this.float) * Math.min(1, dt * 3)
    const under = swim && this.depth > 0.45
    this.breath = THREE.MathUtils.clamp(this.breath + (under ? -dt / 28 : dt / 3.5), 0, 1)
    if (this.breath > 0 || this.g.time - this.gaspAt < 1) return
    this.gaspAt = this.g.time
    this.hurt(9, null, 'drowned')
  }

  /**
   * Grabs a wall or parapet in front that is up to 2.4 m high, or vaults one that is low and thin. least and most
   * bound the height of the top above the feet. Returns false when there is nothing to climb.
   */
  private climb(least = 0.6, most = 2.5) {
    if (this.state !== 'foot' && this.state !== 'swim') return false
    const { ray, physics } = this.g
    const a = this.wantSpeed > 0.1 ? Math.atan2(this.wantX, this.wantZ) : this.heading
    const [sx, sz] = [Math.sin(a), Math.cos(a)]
    const { x, y, z } = this.pos
    const cast = (dx: number, dy: number, dz: number, reach: number) => {
      ray.dir.x = dx
      ray.dir.y = dy
      ray.dir.z = dz
      return (
        physics.world.castRay(ray, reach, true, undefined, GROUP.rayWorld)?.timeOfImpact ?? null
      )
    }
    ray.origin.x = x
    ray.origin.z = z
    ray.origin.y = y + 0.5
    // A runner takes off further from a low wall.
    const early = this.grounded && this.speed > 2.5 ? 1.15 + this.speed * 0.22 : 1.15
    let wall = cast(sx, 0, sz, early)
    if (wall === null) {
      ray.origin.y = y + 1.2
      wall = cast(sx, 0, sz, 1.15)
    }
    if (wall === null) return false
    // In the air the hands only catch an edge that is above the waist.
    if (least > 0.6) {
      ray.origin.y = y + least - 0.15
      if (cast(sx, 0, sz, wall + 0.2) === null) return false
    }
    // Feel upward for the height where the wall ends. Thin parapets have no top surface to find from above.
    let top = 0
    for (let up = least; up <= most && !top; up += 0.1) {
      ray.origin.y = y + up
      if (cast(sx, 0, sz, wall + 0.2) === null) top = y + up
    }
    if (!top) return false
    if (top - y <= 1.25 && this.state === 'foot' && this.vault(a, wall, top)) return true
    if (wall > 1.15) return false
    const reach = wall + 0.34
    // There must be room to stand up there.
    for (const up of [0.3, 1, 1.6]) {
      ray.origin.y = top + up
      if (cast(sx, 0, sz, reach + 0.25) !== null) return false
    }
    ray.origin.x = x + sx * reach
    ray.origin.z = z + sz * reach
    ray.origin.y = top + 0.5
    const drop = cast(0, -1, 0, 0.75)
    if (drop !== null) top += 0.5 - drop
    Object.assign(this.ledge, {
      x: x + sx * reach,
      y: top,
      z: z + sz * reach,
      fromX: x,
      fromY: y,
      fromZ: z,
      t: 0,
      time: 0.3 + (top - y) * 0.26,
      over: 0
    })
    this.state = 'climb'
    this.heading = a
    this.aiming = false
    this.person.play('climb', { rate: 1 / this.ledge.time })
    this.g.sound.play('climbWall', { at: this.pos })
    this.g.talk.cry(this, 'effort', 0.7)
    return true
  }

  /**
   * Goes over a wall that is thin and no higher than the chest, with a hand on its top. wall is the distance to it
   * and top its height. Returns false when the far side is a platform, a long drop, or blocked.
   */
  private vault(a: number, wall: number, top: number) {
    const { ray, physics } = this.g
    const [sx, sz] = [Math.sin(a), Math.cos(a)]
    const { x, y, z } = this.pos
    const far = wall + 0.95
    const cast = (dx: number, dy: number, dz: number, reach: number) => {
      ray.dir.x = dx
      ray.dir.y = dy
      ray.dir.z = dz
      return (
        physics.world.castRay(ray, reach, true, undefined, GROUP.rayWorld)?.timeOfImpact ?? null
      )
    }
    ray.origin.x = x
    ray.origin.z = z
    for (const up of [0.25, 1]) {
      ray.origin.y = top + up
      if (cast(sx, 0, sz, far + 0.3) !== null) return false
    }
    ray.origin.x = x + sx * far
    ray.origin.z = z + sz * far
    ray.origin.y = top + 0.25
    const drop = cast(0, -1, 0, top + 0.25 - y + 1.6)
    if (drop === null) return false
    const ground = top + 0.25 - drop
    if (ground > top - 0.45) return false
    this.swingOver(
      a,
      x + sx * far,
      ground,
      z + sz * far,
      Math.max(0.5, far / Math.max(3.4, this.speed)),
      top
    )
    return true
  }

  /** Swings the hero to a point over something whose top is at a height, facing heading a. */
  private swingOver(a: number, x: number, y: number, z: number, time: number, top: number) {
    const { pos } = this
    Object.assign(this.ledge, { x, y, z, t: 0, time, over: top })
    Object.assign(this.ledge, { fromX: pos.x, fromY: pos.y, fromZ: pos.z })
    this.last.copy(pos)
    this.state = 'climb'
    this.heading = a
    this.aiming = false
    this.person.play('vault', { rate: 0.7 / time })
    this.g.sound.play('jump', { at: pos })
    this.g.talk.cry(this, 'effort', 0.35)
  }

  /** Pulls the hero up the wall first, then over the edge. A vault swings across in one arc. */
  private pull(h: number) {
    const l = this.ledge
    l.t += h
    const k = Math.min(1, l.t / l.time)
    const up = Math.min(1, k / 0.72)
    const over = Math.max(0, (k - 0.45) / 0.55)
    this.last.copy(this.pos)
    if (this.rungs) {
      // Backwards over the edge first, and only then down to the rungs.
      const out = Math.min(1, k / 0.6)
      const drop = Math.max(0, (k - 0.5) / 0.5)
      const top = Math.max(l.fromY, l.over - 0.45)
      const e = drop * drop * (3 - 2 * drop)
      this.pos.set(
        l.fromX + (l.x - l.fromX) * out,
        l.fromY + (top - l.fromY) * Math.min(1, k / 0.3) + (l.y - top) * e,
        l.fromZ + (l.z - l.fromZ) * out
      )
    } else if (l.over) {
      const e = k * k * (3 - 2 * k)
      // The hips clear the top by the height that the legs swing to.
      const lift = Math.max(0.05, l.over - 0.5 - Math.max(l.fromY, l.y))
      this.pos.set(
        l.fromX + (l.x - l.fromX) * k,
        l.fromY + (l.y - l.fromY) * e + lift * Math.sin(Math.min(1, k * 1.1) * Math.PI),
        l.fromZ + (l.z - l.fromZ) * k
      )
    } else
      this.pos.set(
        l.fromX + (l.x - l.fromX) * over * over,
        l.fromY + (l.y + 0.03 - l.fromY) * (1 - (1 - up) ** 2),
        l.fromZ + (l.z - l.fromZ) * over * over
      )
    this.speed = 0
    this.syncBody()
    if (k < 1) return
    this.state = 'foot'
    this.body.setEnabled(true)
    this.person.stop('climb')
    this.vy = 0
    if (this.rungs) {
      this.state = 'ladder'
      this.vel.set(0, 0, 0)
      return
    }
    const go = l.over ? 2.8 : 1.6
    this.vel.set(Math.sin(this.heading) * go, 0, Math.cos(this.heading) * go)
    this.grounded = true
    this.airFrom = this.pos.y
    this.g.sound.play('step', { at: this.pos })
  }

  /** Moves the capsule. Runs before every fixed physics step. */
  step(h: number) {
    if (this.carried) {
      this.last.copy(this.pos)
      this.pos.set(this.carried.x, this.carried.y, this.carried.z)
      this.heading = this.carried.heading
      this.speed = this.vy = 0
      this.airFrom = this.pos.y
      this.syncBody()
      return
    }
    if (this.state === 'climb') {
      this.pull(h)
      return
    }
    if (this.state === 'ladder') {
      this.rung(h)
      return
    }
    if (this.state === 'riding') {
      this.g.riding.step(h)
      return
    }
    if (
      this.state === 'boarding' ||
      this.state === 'driving' ||
      this.state === 'dead' ||
      this.state === 'down'
    )
      return
    this.last.copy(this.pos)
    // A sprinter needs a few steps to pull up and to reach full speed. Turning stays immediate.
    const now = Math.hypot(this.vel.x, this.vel.z)
    const slowing = this.wantSpeed < now - 0.3
    const rate = slowing
      ? 11 - THREE.MathUtils.clamp((now - WALK) / (SPRINT - WALK), 0, 1) * 5.5
      : this.wantSpeed > JOG + 0.5 && now > JOG * 0.8
        ? 5
        : 11
    const grip = this.grounded ? rate : this.state === 'swim' ? 2.6 : 1.6
    const k = 1 - Math.exp(-h * grip)
    if (this.wantSpeed === 0 && this.grounded && this.state === 'foot' && now > WALK) {
      // A runner with no key held pulls up at a steady rate: two braking steps over 1.2 m from a sprint.
      this.pivoting = 0
      const keep = Math.max(WALK, now - h * PULL_UP) / now
      this.vel.x *= keep
      this.vel.z *= keep
    } else if (!this.pivot(h, now) && !this.curve(h, now, k)) {
      let [x, z, go] = [this.wantX, this.wantZ, this.wantSpeed]
      if (this.strolling) {
        // A walker steps the way the body faces, so a turn is a short arc and the feet never slide sideways.
        x = Math.sin(this.heading)
        z = Math.cos(this.heading)
        go *= Math.max(0, this.wantX * x + this.wantZ * z)
      }
      this.vel.x += (x * go - this.vel.x) * k
      this.vel.z += (z * go - this.vel.z) * k
    }
    const water = this.g.world.waterLevel(this.pos.x, this.pos.z)
    const deep = this.g.world.shoreAt(this.pos.x, this.pos.z) < 0 && this.pos.y < water - 1.15
    if (deep && this.state !== 'swim') {
      this.state = 'swim'
      this.g.sound.play('splash', { at: this.pos })
      this.vy *= 0.2
    } else if (!deep && this.state === 'swim' && (this.grounded || this.pos.y > water - 0.35))
      this.state = 'foot'
    if (this.state === 'swim') {
      const off = water - this.float - this.depth - this.pos.y
      this.vy += (THREE.MathUtils.clamp(off * 4, -2, 1.9) - this.vy) * Math.min(1, h * 9)
      this.airFrom = this.pos.y
    } else {
      if (this.grounded) this.stoodAt = this.g.time
      if (canJump(this.g.time, this.jumpAt, this.stoodAt, this.leapt)) {
        this.jumpAt = -9
        this.vy = LEAP * this.g.cheats.jump
        this.grounded = false
        this.leapt = true
        this.g.sound.play('jump', { at: this.pos })
        this.g.talk.cry(this, 'effort', 0.35)
      }
      const last = this.vy
      this.vy -= GRAVITY * h * this.g.cheats.gravity
      // The scream starts once it is clear that this is no jump.
      if (!this.glide && this.vy < -11 && last >= -11) this.g.talk.cry(this, 'plunge')
      if (this.vy < -45) this.vy = -45
      if (this.glide) {
        this.vel.x = this.glide.x
        this.vel.z = this.glide.z
        this.vy = this.glide.y
        // The canopy takes the fall, however high it began.
        this.airFrom = this.pos.y
      } else if (
        // A jump that falls short of a roof or a wall still catches its edge.
        !this.grounded &&
        this.vy < 1.5 &&
        this.vy > -9 &&
        this.wantSpeed > 0.1 &&
        this.g.time - this.grabAt > 0.1
      ) {
        this.grabAt = this.g.time
        if (this.climb(0.9, 2)) return
      }
    }
    const was = this.grounded
    const x = this.vel.x * h + this.pushX
    const z = this.vel.z * h + this.pushZ
    this.pushX = this.pushZ = 0
    this.mover.computeColliderMovement(
      this.collider,
      { x, y: this.vy * h, z },
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
      GROUP.person
    )
    let m: { x: number; y: number; z: number } = this.mover.computedMovement()
    // Far from the origin the ground itself can hold a walker for one step, which stops the legs dead for a frame.
    const want = x * x + z * z
    if (was && want > 1e-4 && m.x * m.x + m.z * m.z < want * 0.04 && !this.walled())
      m = { x, y: 0, z }
    this.pos.x += m.x
    this.pos.y += m.y
    this.pos.z += m.z
    this.grounded = this.mover.computedGrounded()
    // The physics engine sometimes misses the ground on steep streets, so the true height is a hard floor.
    if (this.state === 'foot') {
      const floor = this.g.surface(this.pos.x, this.pos.z, this.pos.y)
      if (this.pos.y < floor + 0.005 && floor - this.pos.y < 1.5) {
        this.pos.y = floor + 0.005
        this.grounded = true
      }
    }
    if (this.grounded) {
      if (!was) this.land()
      this.leapt = false
      this.airFrom = this.pos.y
      // A diver who touches the bed must be free to rise again.
      if (this.vy < 0) this.vy = this.state === 'swim' ? 0 : -1
    } else this.airFrom = Math.max(this.airFrom, this.pos.y)
    this.speed = Math.hypot(this.pos.x - this.last.x, this.pos.z - this.last.z) / h
    this.body.setNextKinematicTranslation({
      x: this.pos.x,
      y: this.pos.y + HALF + RADIUS,
      z: this.pos.z
    })
  }

  /** Whether anything but the ground stopped the last movement. */
  private walled() {
    for (let i = 0; i < this.mover.numComputedCollisions(); i++) {
      const c = this.mover.computedCollision(i)
      if (c?.normal1 && Math.abs(c.normal1.y) < 0.8) return true
    }
    return false
  }

  /** Seconds left of a turn right round at a run, and how many of them the body spends turning. */
  private pivoting = 0
  private pivotTurn = 0

  /** Whether the hero walks freely on the ground: no run, no raised weapon, and nothing else that sets the facing. */
  private get strolling() {
    return (
      this.grounded &&
      this.state === 'foot' &&
      !this.aiming &&
      !this.g.camera.first &&
      this.face === null &&
      this.rolling <= 0 &&
      this.wantSpeed > 0.1 &&
      this.wantSpeed <= 2.2
    )
  }

  /**
   * Turns a runner right round: the feet plant and brake, the body swings about, and the run starts again. Returns
   * true while it lasts.
   */
  private pivot(h: number, now: number) {
    const on = this.grounded && this.state === 'foot' && !this.aiming && this.rolling <= 0
    if (!on || this.wantSpeed < 2.2) {
      this.pivoting = 0
      return false
    }
    if (this.pivoting <= 0) {
      if (now < 3) return false
      const off = Math.atan2(this.wantX, this.wantZ) - Math.atan2(this.vel.x, this.vel.z)
      if (Math.cos(off) > -0.67) return false
      const fast = THREE.MathUtils.clamp((now - JOG) / (SPRINT - JOG), 0, 1)
      this.pivotTurn = 0.24
      this.pivoting = this.pivotTurn + 0.14 + 0.08 * fast
    }
    this.pivoting -= h
    if (this.pivoting > this.pivotTurn) {
      const k = Math.exp(-h * 13)
      this.vel.x *= k
      this.vel.z *= k
    } else {
      const k = 1 - Math.exp(-h * 9)
      const go = this.wantSpeed * 0.55
      this.vel.x += (this.wantX * go - this.vel.x) * k
      this.vel.z += (this.wantZ * go - this.vel.z) * k
    }
    return true
  }

  /**
   * Bends the path of a runner who changes direction: the turn takes a few steps, tighter at a jog than at a sprint,
   * and a sharp one costs speed. Returns false for walkers, for anyone aiming, and for turning right round, which
   * brakes and starts again.
   */
  private curve(h: number, now: number, k: number) {
    if (
      !this.grounded ||
      this.state !== 'foot' ||
      this.aiming ||
      this.rolling > 0 ||
      now < 2.2 ||
      this.wantSpeed < 2.2
    )
      return false
    const at = Math.atan2(this.vel.x, this.vel.z)
    const to = Math.atan2(this.wantX, this.wantZ)
    const off = Math.atan2(Math.sin(to - at), Math.cos(to - at))
    if (Math.abs(off) > 2.3) return false
    const most = (6.5 - 3 * THREE.MathUtils.clamp((now - JOG) / (SPRINT - JOG), 0, 1)) * h
    const a = at + THREE.MathUtils.clamp(off, -most, most)
    const want = this.wantSpeed * (1 - 0.35 * Math.min(1, Math.abs(off) / 1.6))
    const v = now + (want - now) * k
    this.vel.x = Math.sin(a) * v
    this.vel.z = Math.cos(a) * v
    return true
  }

  private land() {
    const drop = this.airFrom - this.pos.y
    // A runner rolls out of a long drop, which takes half the harm out of it.
    const rolls =
      drop > 2.4 && drop <= 7 && this.wantSpeed > 2 && Math.hypot(this.vel.x, this.vel.z) > 2
    if (rolls) {
      const v = Math.hypot(this.vel.x, this.vel.z)
      this.wantX = this.vel.x / v
      this.wantZ = this.vel.z / v
      this.roll()
    } else if (drop > 0.7) {
      // A long drop ends in a deep crouch. A jump lands by itself.
      if (drop > 2) {
        this.g.talk.cry(this, 'effort', 0.6)
        this.person.play('land')
      }
      this.g.sound.play('land', { at: this.pos })
    }
    if (drop > 4.5 && !this.g.cheats.soft) {
      this.hurt((drop - 4) * (rolls ? 5.5 : 11), null)
      if (drop > 7 && this.health > 0) this.knock(V.set(0, -60, 0))
    }
  }

  /** Places the body between physics steps and drives the animation. */
  update(dt: number, alpha: number) {
    const p = this.person
    if (this.settling?.finish(dt)) this.settling = null
    if (this.state === 'boarding') this.board(dt)
    else if (this.state === 'riding') this.g.riding.update(dt, alpha)
    else if (this.state === 'driving' && this.vehicle) this.ride()
    else if (this.state === 'down') {
      this.down += dt
      this.pos.copy(p.position)
      // You are up again as soon as the body lies still, and sooner still when you push to move.
      const wait = Math.max(this.dazed, this.eager ? 0.55 : 1.1)
      const hull = this.bailed
      if (
        this.health > 0 &&
        this.down > 0.3 &&
        this.sunk > 0.25 &&
        (!hull || hull.gap(this.pos) > 0.4)
      ) {
        // Water wakes you. You come up and swim from where you went in.
        p.recover(3)
        this.place(this.pos.x, this.pos.z, this.heading, this.pos.y - 0.9)
      } else if (this.health > 0 && ((p.resting && this.down > wait) || this.down > 6)) {
        this.dazed = 0
        this.unwedge()
        this.stand(
          this.pos.x,
          this.pos.z,
          this.heading,
          Math.max(this.g.surface(this.pos.x, this.pos.z), this.pos.y - 0.9)
        )
        this.stunned = Math.max(0, p.recover(this.eager ? 1.7 : 1.4) - 0.24)
        this.pos.x = p.root.position.x
        this.pos.z = p.root.position.z
        this.unwedge()
        p.root.position.x = this.pos.x
        p.root.position.z = this.pos.z
        this.last.copy(this.pos)
        this.syncBody()
        this.heading = p.root.rotation.y
      }
    } else if (this.state !== 'dead') {
      const aim = this.aiming || this.g.camera.first
      if (aim) {
        const d = Math.atan2(
          Math.sin(this.g.camera.yaw - this.heading),
          Math.cos(this.g.camera.yaw - this.heading)
        )
        this.heading += d * Math.min(1, dt * 16)
      } else if (this.face !== null || this.wantSpeed > 0.1) {
        // A runner faces the way they travel, so the feet never slide sideways through a turn.
        const running =
          this.grounded && this.wantSpeed > 2.2 && Math.hypot(this.vel.x, this.vel.z) > 2.2
        const turning = this.pivoting > 0
        const want =
          this.face ??
          (running && !turning
            ? Math.atan2(this.vel.x, this.vel.z)
            : Math.atan2(this.wantX, this.wantZ))
        const d = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading))
        // In a turn right round the body holds its line while the feet brake, then swings about at a steady rate.
        if (!turning) {
          // From standing the body takes a third of a second to turn right round, so the feet can step with it.
          const most =
            dt * (this.grounded && Math.hypot(this.vel.x, this.vel.z) < 0.6 ? SPOT_RATE : TURN_RATE)
          this.heading += THREE.MathUtils.clamp(
            d * Math.min(1, dt * (this.grounded ? 11 : 3)),
            -most,
            most
          )
        } else if (this.pivoting < this.pivotTurn)
          this.heading += THREE.MathUtils.clamp(d, -dt * 14, dt * 14)
      }
      p.root.position.lerpVectors(this.last, this.pos, alpha)
      p.root.rotation.set(0, this.heading, 0)
      const swims = this.state === 'swim'
      const under = swims && this.depth > 0.2
      // Head first on the way down, and nose up on the way back to the air.
      const tip = under ? THREE.MathUtils.clamp(-this.vy * 0.55, -0.7, 1.05) : 0
      this.tip += (tip - this.tip) * Math.min(1, dt * 5)
      if (Math.abs(this.tip) > 0.01) {
        // The body tips about its middle, not its feet.
        TURN.setFromAxisAngle(V.set(Math.cos(this.heading), 0, -Math.sin(this.heading)), this.tip)
        p.root.quaternion.premultiply(TURN)
        p.root.position.y += 0.9
        p.root.position.add(V.set(0, -0.9, 0).applyQuaternion(TURN))
      }
      if (this.rungs) {
        // The view comes round behind the climber, away from the wall.
        const d = Math.atan2(-this.rungs.nx, -this.rungs.nz) - this.g.camera.yaw
        const off = Math.atan2(Math.sin(d), Math.cos(d))
        if (Math.abs(off) > 1) this.g.camera.yaw += off * Math.min(1, dt * 4)
      }
      // A parachute, a ladder, a wall, and water each pose the body themselves.
      if (this.grounded || this.state !== 'foot' || this.glide) p.land()
      else p.fly(this.vy, this.fallTime, this.leapt)
      if (this.state === 'ladder') {
        p.locomote(0)
        p.play('ladder', { loop: true, rate: Math.min(3, Math.abs(this.vy) / 0.6) })
      } else if (swims) {
        this.footsteps()
        // Still swimmers tread water.
        const stroke = this.wantSpeed > 0.3 || this.depth > 0.3 ? 'swim' : 'tread'
        if (!p.playing(stroke)) p.play(stroke, { loop: true })
        p.locomote(0)
      } else {
        if (p.playing('swim')) p.stop('swim')
        if (p.playing('tread')) p.stop('tread')
        if (p.playing('dive')) p.stop('dive')
        if (!this.grounded && !p.playing('fall') && !p.playing('dive')) {
          // Over deep water the hero goes in head first.
          const wet =
            this.g.world.shoreAt(this.pos.x, this.pos.z) < -1.5 &&
            Math.hypot(this.vel.x, this.vel.z) > 1
          if (wet && this.vy < (this.leapt ? -5.6 : -3.2)) p.play('dive')
          // Only a long drop flails. A jump and a step off an edge pose by how they fly.
          else if (!wet && this.vy < -7) p.play('fall', { loop: true })
        }
        if (this.grounded && p.playing('fall')) p.stop('fall')
        // While aiming, the legs step sideways and backwards under a chest that keeps its aim.
        const [sn, cs] = [Math.sin(this.heading), Math.cos(this.heading)]
        const fwd = this.vel.x * sn + this.vel.z * cs
        const left = this.vel.x * cs - this.vel.z * sn
        p.locomote(this.speed, aim && this.speed > 0.2 ? Math.atan2(left, fwd) : 0)
        p.pullUp = this.wantSpeed === 0 && this.grounded
        p.crouch = this.g.combat.stealth.low && this.grounded
        // Behind cover the view stays high enough to see over the wall.
        const knees = p.crouch && !this.g.combat.cover.active ? 1 : 0
        this.stoop += (knees - this.stoop) * Math.min(1, dt * 9)
        p.limp = THREE.MathUtils.clamp((40 - this.health) / 40, 0, 0.9)
        this.notice(dt)
        this.footsteps()
      }
    }
    if (this.health > 0 && this.health < 45 && this.g.time - this.hurtAt > 7)
      this.health = Math.min(45, this.health + dt * 3)
  }

  /** Seconds until the feet touch the ground again, along the way the hero flies. */
  private get fallTime() {
    const { x, y, z } = this.pos
    let t = 0
    // The second pass looks at the ground where the first one says the hero comes down.
    for (let i = 0; i < 2; i++)
      t = airTime(
        this.vy,
        y - this.g.surface(x + this.vel.x * t, z + this.vel.z * t, y),
        GRAVITY * this.g.cheats.gravity
      )
    return t
  }

  /** Metres that the hips of a fallen hero lie under a lake too deep to stand in, or a negative number. */
  private get sunk() {
    const { x, y, z } = this.pos
    const { world, ground } = this.g
    if (world.shoreAt(x, z) >= 0) return -1
    const level = world.waterLevel(x, z)
    return level - ground.at(x, z) > 1.3 ? level - y : -1
  }

  /** 0 to 1 as the view sinks with bent knees. */
  private stoop = 0

  private noticeAt = 0
  private noticed: Npc | Vehicle | null = null

  /** Lets the hero's eyes follow whoever walks by and whatever drives past. */
  private notice(dt: number) {
    const { g, pos, person } = this
    this.noticeAt -= dt
    if (this.noticeAt < 0) {
      this.noticeAt = 0.5 + Math.random() * 0.8
      this.noticed = null
      if (this.speed < 4.5 && Math.random() < 0.8) {
        const [sn, cs] = [Math.sin(this.heading), Math.cos(this.heading)]
        const ahead = (x: number, z: number) => (x - pos.x) * sn + (z - pos.z) * cs
        let best = 7
        for (const n of g.crowd.all) {
          const d = n.pos.distanceTo(pos)
          if (d < best && d > 0.6 && n.alive && ahead(n.pos.x, n.pos.z) > -0.3 * d) {
            best = d
            this.noticed = n
          }
        }
        if (!this.noticed)
          for (const v of g.fleet.all) {
            const d = v.position.distanceTo(pos)
            if (d < 13 && Math.abs(v.speed) > 3 && ahead(v.position.x, v.position.z) > 0) {
              this.noticed = v
              break
            }
          }
      }
    }
    const n = this.noticed
    if (!n) {
      // With nobody to watch, the head turns to where you look, as far as a neck goes.
      const { yaw } = g.camera
      const off = Math.atan2(Math.sin(yaw - this.heading), Math.cos(yaw - this.heading))
      if (Math.abs(off) < 0.2 || Math.abs(off) > 2 || this.state !== 'foot') person.glance(null)
      else
        person.glance(
          V.set(pos.x + Math.sin(yaw) * 8, pos.y + person.eyeHeight, pos.z + Math.cos(yaw) * 8)
        )
    } else if ('person' in n)
      person.glance(V.copy(n.person.position).setY(n.pos.y + n.person.eyeHeight))
    else person.glance(V.copy(n.position).setY(n.position.y + 1))
  }

  private footsteps() {
    if (this.state === 'swim' && this.speed > 0.6 && this.g.time > this.stepAt) {
      this.stepAt = this.g.time + (this.speed > 2 ? 0.75 : 1.1)
      if (this.depth < 0.4) this.g.sound.play('swimStroke', { at: this.pos })
      return
    }
    if (!this.grounded || this.speed < 0.7) return
    if (this.g.time < this.stepAt) return
    this.stepAt = this.g.time + 0.62 / Math.sqrt(this.speed)
    const up = this.pos.y - this.g.ground.at(this.pos.x, this.pos.z)
    this.g.sound.play(stepSound(this.g, this.pos.x, this.pos.z, up, this.speed > 4.5), {
      at: this.pos,
      gain: Math.min(1, 0.25 + this.speed * 0.1)
    })
  }

  /** Climbs onto an animal that stands beside the hero. */
  mount(a: Animal) {
    this.state = 'riding'
    this.settle()
    this.g.riding.board(a)
  }

  /** Walks to the nearest door within reach and gets in. */
  private tryBoard() {
    const near = this.g.vehicleNear(this.pos, 4.2)
    const beast = this.g.riding.near(this.pos, near ? Math.min(2.4, near.d) : 2.4)
    if (beast) {
      this.mount(beast.a)
      return
    }
    if (!near) return
    const driver = this.g.traffic.release(near.v, true)
    this.boarding = new Boarding(this.g, this, near.v, undefined, driver)
    this.let = false
    this.state = 'boarding'
    this.settle()
  }

  /** Stands still and hands the body over to a vehicle or an animal. */
  private settle() {
    this.aiming = false
    this.speed = 0
    this.vel.set(0, 0, 0)
    this.body.setEnabled(false)
    this.person.stop()
  }

  private board(dt: number) {
    const b = this.boarding
    if (!b) return
    const done = b.update(dt)
    if (done === 'in') {
      this.sit(b.vehicle)
      this.settling = b
    } else if (done) {
      this.place(this.pos.x, this.pos.z, this.heading, this.pos.y)
      this.outAt = this.g.time
    }
  }

  /** The move that still finishes after the hero took the wheel, such as pulling the door shut. */
  private settling: Boarding | null = null

  /** The vehicle the hero is in, getting into, or getting out of. */
  get ridden() {
    return this.vehicle ?? this.boarding?.vehicle ?? null
  }

  /** The vehicle the camera may see through: not one the hero still walks round to reach its door. */
  get shell() {
    return this.boarding?.walking ? null : this.ridden
  }

  /** Puts the hero straight into a seat. */
  sit(v: Vehicle, seat = 0) {
    this.boarding = null
    this.vehicle = v
    this.seat = seat
    this.state = 'driving'
    this.body.setEnabled(false)
    this.person.stop()
    this.person.seatTime = 0.22
    this.g.settle(this.person, v, seat)
    v.openDoor(seat, false)
    if (seat === 0) {
      v.mode = 'driven'
      this.g.camera.board()
    }
    const door = doorSound(v, false)
    if (door) this.g.sound.play(door, { at: v.position })
    this.wiring = v.locked && seat === 0 ? (v.spec.class === 'bike' ? 1 : 1.9) : 0
    if (this.wiring) {
      v.locked = v.engineOn = false
      if (v.doors.size) this.g.sound.play('glass', { at: v.position })
      this.g.traffic.alarm(v)
    } else {
      v.engineOn = !v.dead
      this.g.sound.play(startSound(v), { at: v.position })
    }
    this.beam = null
    this.lampFor = -1
    this.g.onBoard(v)
    this.ride()
  }

  private ride() {
    const v = this.vehicle
    if (!v) return
    v.seatMatrix(this.seat, M)
    const r = this.person.root
    M.decompose(r.position, r.quaternion, S)
    r.scale.setScalar(1)
    this.pos.copy(v.position)
    this.last.copy(this.pos)
    this.heading = v.heading
    this.speed = Math.abs(v.speed)
    this.person.locomote(0)
    if (this.seat === 0) this.person.steering(v.steer, v.speed)
  }

  /** Works the digger: up and down move the front bucket, or the rear arm with the handbrake on. */
  private dig(v: Vehicle, dt: number) {
    const { input, sound } = this.g
    const way = (input.held('up') ? 1 : 0) - (input.held('down') ? 1 : 0)
    v.input.boost = false
    const arm = v.input.handbrake ? 'back' : 'front'
    const to = THREE.MathUtils.clamp(v.arms[arm] + way * dt * 0.45, 0, 1)
    if (to !== v.arms[arm] && this.g.time > this.whineAt) {
      this.whineAt = this.g.time + 0.5
      sound.play('doorBusOpen', { at: v.position, gain: 0.35, rate: 0.6 })
    }
    v.arms[arm] = to
    this.scoop(v, arm === 'front' && way > 0)
  }

  /** The bucket hooks a car or bike in front of it as it rises, and tips it over. */
  private scoop(v: Vehicle, rising: boolean) {
    lip(v.arms.front, LIP).applyQuaternion(v.quaternion).add(v.position)
    if (rising && !this.load && v.arms.front < 0.5)
      for (const c of this.g.fleet.all)
        if (c !== v && c.spec.class !== 'heavy' && c.position.distanceToSquared(LIP) < 20) {
          if (this.under(c) > 0.9) continue
          c.knock()
          this.load = c
          break
        }
    const c = this.load
    if (!c) return
    if (this.under(c) > 1.3 || v.arms.front < 0.1) {
      this.load = null
      return
    }
    const { body } = c
    const rise = body.velocityAtPoint(EDGE).y
    const push = THREE.MathUtils.clamp((LIP.y - EDGE.y) * 5 - rise, 0, 2.5)
    if (push) body.applyImpulseAtPoint({ x: 0, y: push * body.mass() * 0.35, z: 0 }, EDGE, true)
  }
  /** Finds the spot low on a vehicle's side that is nearest to the bucket, as EDGE, and returns how far off it is. */
  private under(c: Vehicle) {
    const { x, z } = c.spec.size
    EDGE.copy(LIP).sub(c.position).applyQuaternion(BACK.copy(c.quaternion).invert())
    EDGE.x = THREE.MathUtils.clamp(EDGE.x, -x / 2, x / 2)
    EDGE.z = THREE.MathUtils.clamp(EDGE.z, -z / 2, z / 2)
    EDGE.y = 0.25
    EDGE.applyQuaternion(c.quaternion).add(c.position)
    return Math.hypot(EDGE.x - LIP.x, EDGE.z - LIP.z)
  }
  /** What the digger's bucket holds up. */
  private load: Vehicle | null = null
  private whineAt = 0

  private drive(dt: number) {
    const v = this.vehicle
    if (!v || this.seat !== 0) return
    if (this.wiring > 0) {
      const was = this.wiring
      this.wiring -= dt
      // The first spark never catches. The second one does.
      if (this.wiring <= 0 || (was > 0.8 && this.wiring <= 0.8))
        this.g.sound.play(startSound(v), { at: v.position, rate: this.wiring <= 0 ? 1 : 0.85 })
      v.input.throttle = v.input.steer = 0
      v.input.handbrake = true
      if (this.wiring <= 0) v.engineOn = !v.dead
      return
    }
    const { input } = this.g
    const i = v.input
    // The left trigger brakes, so controllers aim from a vehicle with the left bumper.
    this.aiming =
      !this.frozen &&
      this.g.combat.oneHanded &&
      v.spec.class !== 'air' &&
      input.held(padInUse() ? 'wheel' : 'aim')
    if (this.frozen) {
      i.throttle = 0
      i.steer = 0
      i.handbrake = true
      return
    }
    const air = v.spec.class === 'air'
    i.throttle = input.gas - input.brake
    i.steer = input.moveX
    i.handbrake = !air && input.held('handbrake')
    i.boost = input.held('sprint')
    if (v.kind === 'digger') this.dig(v, dt)
    if (air) {
      const climb = (input.held('up') ? 1 : 0) - (input.held('down') ? 1 : 0)
      i.throttle = input.moveY
      i.roll = v.kind === 'heli' ? 0 : input.moveX
      i.steer = v.kind === 'heli' ? input.moveX : 0
      i.yaw = (input.held('yawRight') ? 1 : 0) - (input.held('yawLeft') ? 1 : 0)
      // The helicopter lifts straight up. The plane raises its nose.
      i.up = v.kind === 'heli' ? climb : 0
      // Holding climb eases off near stalling speed, so a beginner stays in the air.
      i.pitch =
        v.kind === 'heli'
          ? 0
          : climb * (climb > 0 ? THREE.MathUtils.clamp((v.speed - 23) / 22, -0.25, 0.6) : 0.5)
      i.boost = false
    }
    this.lamps(v, dt)
    if (input.hit('film')) this.g.camera.cinema = !this.g.camera.cinema
    this.feel(v)
    if (v.landed) {
      const hard = Math.min(1, v.landed / 9)
      if (hard > 0.2) {
        this.g.camera.jolt(hard * 0.55)
        this.g.sound.play('land', { at: v.position, gain: 0.5 + hard, rate: 0.7 })
      }
      v.landed = 0
    }
  }

  /** What the driver set the headlights to: off, dipped, or full beam. Null follows the daylight. */
  private beam: 0 | 1 | 2 | null = null
  private lampFor = -1
  private turned = false

  /**
   * Headlights, indicators, and hazards. A tap on the lamp button steps the headlights. Holding it and steering
   * sets an indicator, and holding it while braking or pulling the stick back sets the hazards.
   */
  private lamps(v: Vehicle, dt: number) {
    const { input, night, sound } = this.g
    const click = () => sound.play('uiMove', { at: v.position, gain: 0.5 })
    const point = (way: -1 | 1) => {
      v.indicator = v.indicator === way ? 0 : way
      this.turned = false
      click()
    }
    if (input.hit('left')) point(-1)
    if (input.hit('right')) point(1)
    let hazard = input.hit('hazard')
    if (v.spec.class !== 'air') {
      if (input.hit('lamp')) this.lampFor = 0
      if (this.lampFor >= 0 && input.held('lamp')) {
        this.lampFor += dt
        const way = Math.abs(input.moveX) > 0.6 ? Math.sign(input.moveX) : 0
        if (this.lampFor > 0.16 && (way || input.moveY < -0.6)) {
          if (way) point(way as -1 | 1)
          else hazard = true
          this.lampFor = -1
        }
      } else if (this.lampFor >= 0) {
        const now = this.beam ?? (night > 0.35 ? 1 : 0)
        this.beam = ((now + 1) % 3) as 0 | 1 | 2
        this.lampFor = -1
        click()
      }
    }
    if (hazard) {
      v.hazard = !v.hazard
      click()
    }
    const beam = this.beam ?? (night > 0.35 ? 1 : 0)
    v.lights = beam > 0
    v.high = beam === 2
    // The stalk clicks back by itself once the turn is done.
    if (v.indicator) {
      const into = -v.steer * v.indicator
      if (into > 0.16) this.turned = true
      else if (this.turned && into < 0.03) {
        v.indicator = 0
        this.turned = false
      }
    }
  }

  /** Passes kerbs, bumps, gear changes, and spinning wheels on to the view, the speakers, and the controller. */
  private feel(v: Vehicle) {
    const { camera, sound } = this.g
    if (!('thump' in v.sim)) return
    const { sim } = v
    const hit = sim.thump
    sim.thump = 0
    // Every road is a little uneven, and speed makes more of it. Only real kerbs and holes count.
    const least = 1.4 + Math.abs(v.speed) * 0.12
    if (hit > least && Math.abs(v.speed) > 2 && this.g.time > this.thudAt) {
      const k = Math.min(1, (hit - least + 0.3) / 6)
      camera.jolt(k * 0.32)
      this.thudAt = this.g.time + 0.4
      sound.play('suspension', { at: v.position, gain: 0.35 + k * 0.7 })
    }
    // Wild driving frightens whoever rides along.
    if (Math.abs(v.roll) > 0.085 && Math.abs(v.speed) > 13) this.g.traffic.reckless.aboard(v, 0.35)
    if (v.slip > 0.5) rumble(0.12 * v.slip, 0.3 * v.slip, 60)
  }
  private thudAt = 0

  /** Whether a point on the ground lies within the walls of a house. The solids are hollow, so nothing else tells. */
  private indoors(x: number, z: number, y: number) {
    return this.g.occupancy.blocked(x, z) && y - this.g.ground.at(x, z) < 2.2
  }

  /** Whether a person fits at a point: no wall, and no vehicle other than v. */
  private fits(v: Vehicle, at: THREE.Vector3) {
    if (this.g.solidAt(at.x, at.z, v.position.y) || this.indoors(at.x, at.z, v.position.y))
      return false
    for (const o of this.g.fleet.all) if (o !== v && !o.dead && o.gap(at) < 0.25) return false
    return true
  }

  /** The best open spot to step out to, and whether it lies beside a door, so the hero can walk out of it. */
  private outside(v: Vehicle, seat: number, flat: boolean) {
    const { world } = this.g
    const door = v.spec.seats[seat].door
    const away = flat ? Math.max(v.spec.size.y, v.spec.size.x) * 0.5 + 0.8 : 0
    const turn = flat ? TURN.setFromAxisAngle(UP, v.heading) : v.quaternion
    let best: THREE.Vector3 | null = null
    for (const [sx, sz] of [
      [1, 0],
      [-1, 0],
      [1, -2.2],
      [-1, -2.2],
      [0, -v.spec.size.z * 0.5 - 0.7],
      [0, v.spec.size.z * 0.5 + 0.7]
    ]) {
      const x = flat ? sx * Math.sign(door.x || 1) * away : door.x * sx
      const p = V.set(x, 0, sx ? door.z + sz : sz)
        .applyQuaternion(turn)
        .add(v.position)
      // A vehicle on its side reaches further than its width.
      if (flat && sx)
        for (let i = 0; i < 6 && v.gap(p) < 0.35; i++)
          p.addScaledVector(ASIDE.set(x, 0, 0).normalize().applyQuaternion(turn), 0.4)
      if (!this.fits(v, p)) continue
      // Out of a boat, the hero takes the side that is closer to land.
      if (best && world.shoreAt(p.x, p.z) <= world.shoreAt(best.x, best.z)) continue
      best = p.clone()
      // A boat at rest lets you off towards the bank. A moving one must never drop you before its bow.
      if (v.spec.class !== 'boat' || Math.abs(v.speed) > 3)
        return { at: best, door: !flat && sz === 0 }
    }
    if (best) return { at: best, door: true }
    // Hemmed in on all sides: the nearest gap further off, or the roof.
    for (let r = 2; r < 9; r += 0.7)
      for (let a = 0; a < 6.28; a += 0.45) {
        V.set(Math.sin(a) * r, 0, Math.cos(a) * r).add(v.position)
        const y = this.g.surface(V.x, V.z, v.position.y)
        if (Math.abs(y - v.position.y) > 2.5 || v.gap(V) < 0.3 || !this.fits(v, V)) continue
        return { at: V.clone(), door: false }
      }
    return { at: null, door: false }
  }

  /** Steps out beside the vehicle, on whichever side is clear. now skips the climb out, for crashes and blasts. */
  exit(now = false) {
    const v = this.vehicle
    if (!v) return
    const seat = this.seat
    const { world } = this.g
    const surface = (x: number, z: number) => this.g.surface(x, z, v.position.y)
    const sky = v.spec.class === 'air' && v.position.y - surface(v.position.x, v.position.z) > 25
    const fast = Math.abs(v.speed) > 7 && !sky
    const tipped = V.set(0, 1, 0).applyQuaternion(v.quaternion).y < 0.8
    const { at: spot, door } = this.outside(v, seat, tipped)
    const vel = new THREE.Vector3().copy(v.body.linvel() as THREE.Vector3)
    const h = v.heading
    const from = this.person.root.position.clone()
    this.leave()
    const at = spot ?? v.position
    let y = Math.max(
      surface(at.x, at.z),
      world.shoreAt(at.x, at.z) < 0 ? world.waterLevel(at.x, at.z) - 1 : -1e9
    )
    if (!spot) y = Math.max(y, v.position.y + v.spec.size.y * 0.6)
    if (v.spec.class === 'air' && v.position.y - y > 3) y = v.position.y
    const level = Math.abs(y - v.position.y)
    if (!now && !fast && level < 1.5 && door) {
      this.state = 'boarding'
      this.body.setEnabled(false)
      this.heading = h
      this.boarding = new Boarding(this.g, this, v, { at: V.set(at.x, y, at.z), seat })
      return
    }
    if (!now && !fast && level < 4) {
      // Out of the top of a vehicle that lies on its side or is hemmed in, and down beside it.
      this.pos.copy(from)
      const top = Math.max(from.y, y) + (tipped ? 1.1 : 1.5)
      this.swingOver(Math.atan2(at.x - from.x, at.z - from.z), at.x, y, at.z, 0.8, top)
      this.body.setEnabled(false)
      this.outAt = this.g.time + 0.8
      return
    }
    this.place(at.x, at.z, h, y)
    if (fast) {
      this.jumped = v
      this.jumpedAt = this.g.time
      this.hurt(Math.abs(v.speed) * 0.9, null, 'jump')
      const out = V.set(at.x - from.x, 0, at.z - from.z).normalize()
      vel.addScaledVector(out, 1.5)
      if (this.health > 0) this.knock(vel.clone().multiplyScalar(12), vel, { spill: v.body.handle })
    }
  }

  /** The vehicle the hero jumped from at speed, and when. */
  private jumped: Vehicle | null = null
  private jumpedAt = -9

  /** The vehicle the hero jumped from a moment ago. It must not run over its own driver. */
  get bailed() {
    return this.g.time - this.jumpedAt < 3 ? this.jumped : null
  }

  /** An officer hauls the hero out of the driver's seat and onto the road. from is where the officer stands. */
  hauled(from: THREE.Vector3) {
    const v = this.vehicle
    if (!v) return
    const pull = new THREE.Vector3().copy(from).sub(v.position).setY(0).normalize()
    this.exit(true)
    // Out on the side of whoever pulls, not across the vehicle from them.
    V.copy(from).addScaledVector(pull, 0.6)
    if (this.fits(v, V)) this.place(V.x, V.z, this.heading)
    if (this.health > 0)
      this.knock(pull.clone().multiplyScalar(90), pull.multiplyScalar(1.8), {
        spill: v.body.handle
      })
  }

  private leave() {
    this.g.riding?.let()
    const v = this.vehicle
    if (v) {
      v.input.throttle = v.input.steer = 0
      v.input.handbrake = true
      this.g.onLeave(v)
    }
    this.vehicle = null
    this.rungs = null
    this.boarding?.drop()
    this.boarding = null
    this.person.pose(null)
    this.body.setEnabled(true)
    this.state = 'foot'
  }

  /** Moves the hero aside in the next step. Walls still stop them. */
  push(x: number, z: number) {
    this.pushX += x
    this.pushZ += z
  }
  private pushX = 0
  private pushZ = 0

  /** Throws the hero to the ground. how tells what did it: a vehicle, or a bike or animal that threw them. */
  knock(force: THREE.Vector3, velocity?: THREE.Vector3, how?: Cause) {
    if (this.state === 'down' || this.state === 'dead') return
    if (this.vehicle || this.state === 'riding') this.leave()
    this.rungs = null
    this.state = 'down'
    this.down = 0
    // The ragdoll takes the blows from here, not the standing body.
    this.body.setEnabled(false)
    this.person.ragdoll(this.g.physics.world, velocity ?? this.vel, {
      bone: 'spine',
      force,
      ...how
    })
    this.g.sound.play(fallSound(this.g, this.pos.x, this.pos.z), { at: this.pos })
    this.g.talk.cry(this, (velocity ?? this.vel).length() > 9 ? 'plunge' : 'hit')
  }

  /** Seconds a hard crash keeps the hero on the ground, however hard you push to get up. */
  dazed = 0

  /** What hurt the hero last, for the card that explains a death. */
  harm: Harm = 'fall'
  /** Police bullets taken lately, in health points, and when the last one hit. */
  private volley = 0
  private volleyAt = 0

  /** from is where the harm came from, for the direction arc. */
  hurt(amount: number, from: THREE.Vector3 | null, by: Harm = 'fall') {
    if (this.state === 'dead' || this.g.safe || this.carried || this.g.cheats.invincible) return
    if (by === 'police') {
      // However many officers fire, full health lasts long enough to turn, duck, or drive off.
      const { time, police } = this.g
      // Doors and seats stop part of it, and extra officers add nothing while you keep moving, so a good driver can
      // break away even from five stars.
      const shell = this.vehicle && this.vehicle.spec.class !== 'bike' ? 0.55 : 1
      const drain =
        (this.speed > 5 ? 2 + Math.min(3, police.stars) * 0.35 : 3.5 + police.stars * 0.6) * shell
      this.volley = Math.max(0, this.volley - (time - this.volleyAt) * drain)
      this.volleyAt = time
      amount = Math.min(amount, 16 - this.volley)
      if (amount < 0.5) return
      this.volley += amount
    }
    // The lathi beats you down for an arrest. It never kills.
    if (by === 'lathi') amount = Math.min(amount, Math.max(0, this.health - 6))
    if (this.spared && (by === 'crash' || by === 'runOver' || by === 'fall' || by === 'jump'))
      amount = Math.min(amount, 25, Math.max(0, this.health - 12))
    this.hurtAt = this.g.time
    this.harm = by
    const soak = Math.min(this.armour, amount * 0.75)
    this.armour -= soak
    this.health -= amount - soak
    const a = from ? Math.PI - Math.atan2(from.x - this.pos.x, from.z - this.pos.z) : 0
    if (from) store.set({ hurt: { id: performance.now(), angle: a } })
    const cry = this.health <= 0 ? 'dying' : amount > 4 ? 'hit' : null
    // Nobody cries out under water.
    if (cry && by !== 'drowned') this.g.talk.cry(this, cry, this.health <= 0 ? 1 : 0.8)
    if (this.health <= 0) this.die()
    else if (this.state === 'foot' && amount > 6)
      this.person.play('hit', { upper: this.speed > 0.5 })
  }

  /** Takes a punch or a stick: reels back and drops whatever they were doing. */
  strike(amount: number, from: THREE.Vector3, by: Harm = 'beaten') {
    if (this.state !== 'foot' || this.g.safe) return
    this.hurt(amount, from, by)
    if (this.health <= 0) return
    V.copy(this.pos).sub(from).setY(0).normalize()
    this.stunned = this.person.stagger(V, 0.35) * 0.6
    this.vel.addScaledVector(V, 1.6)
  }
  /** Seconds before the hero can act again after a blow. */
  stunned = 0

  private die() {
    this.health = 0
    if (this.vehicle || this.state === 'riding') this.leave()
    if (this.state !== 'down')
      this.person.ragdoll(
        this.g.physics.world,
        this.vel,
        { bone: 'spine', force: V.set(0, 30, 0) },
        true
      )
    this.state = 'dead'
    this.g.wasted()
  }

  revive(x: number, z: number, heading: number) {
    this.health = 100
    this.armour = 0
    this.place(x, z, heading)
  }

  /** Whether the hero stands on a street rather than inside a park or yard. */
  get onRoad() {
    const r = this.g.world.nearestRoad(
      this.pos.x,
      this.pos.z,
      12,
      e => this.g.world.edgeClass[e] <= ROAD.service
    )
    return !!r && r.d < this.g.world.edgeWidth[r.edge] / 2
  }
}
