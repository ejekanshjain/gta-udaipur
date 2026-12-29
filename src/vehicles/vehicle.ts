import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { GROUP } from '../game/physics'
import { Copter, Plane } from './air'
import { type Env, Frame } from './body'
import type { Model, Part } from './models'
import { RICKSHAWS, SPECS, TUNING, WATERLINE } from './specs'
import type { Input, Mode, VehicleKind, VehicleSpec } from './types'
import { Hull } from './water'
import { Bike, REST_LEAN, Wheels } from './wheels'

/** Off-roaders, which clear steps that stop a low car. */
const TALL = new Set<VehicleKind>(['thar', 'jeep', 'scorpio', 'fortuner', 'bolero', 'police'])

/**
 * A box with rounded edges whose four upright corners are cut off, so a pole or a house corner that catches the end of
 * the bumper turns the vehicle aside instead of stopping it dead.
 */
function bevelled(half: number[], r: number) {
  const [x, y, z] = [half[0] - r, half[1] - r, half[2] - r]
  const cut = x * BEVEL
  const long = Math.min(cut * 2.1, z * 0.3)
  const points: number[] = []
  for (const sy of [-y, y])
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) points.push(sx * (x - cut), sy, sz * z, sx * x, sy, sz * (z - long))
  return (
    RAPIER.ColliderDesc.roundConvexHull(new Float32Array(points), r) ??
    RAPIER.ColliderDesc.roundCuboid(x, y, z, r)
  )
}
/** Share of half the bumper that is cut off at each end. */
const BEVEL = 0.28

/** Half sizes and centres of the boxes that stand in for each shape. */
type Shape = [half: [number, number, number], at: [number, number, number]]

function shapes(kind: VehicleKind, spec: VehicleSpec, m: Model): Shape[] {
  const { x: w, y: h, z: l } = spec.size
  const mid = (m.box[5] + m.box[2]) / 2
  switch (kind) {
    case 'truck':
    case 'tanker':
      return [
        [
          [w * 0.45, 1.15, 1.05],
          [0, 1.85, 3.05]
        ],
        [
          [w * 0.44, 0.75, 3.1],
          [0, 1.6, -1.05]
        ],
        [
          [w * 0.4, 0.2, l * 0.48],
          [0, 0.72, 0]
        ]
      ]
    case 'digger':
      return [
        [
          [0.55, 0.85, 0.85],
          [0, 2.05, -0.55]
        ],
        [
          [0.9, 0.45, 2.1],
          [0, 0.95, 0]
        ],
        [
          [1.1, 0.4, 0.35],
          [0, 0.6, 2.95]
        ],
        [
          [0.35, 1.3, 0.5],
          [0, 1.9, -2.6]
        ]
      ]
    case 'tractor':
      return [
        [
          [0.42, 0.5, 1.7],
          [0, 1.02, 0.1]
        ],
        [
          [0.85, 0.42, 0.45],
          [0, 0.72, -0.59]
        ],
        [
          [0.98, 0.36, 1.55],
          [0, 1.14, -4]
        ]
      ]
    case 'plane':
      return [
        [
          [0.55, 0.55, 3.2],
          [0, 1.25, 0.3]
        ],
        [
          [5.2, 0.07, 0.75],
          [0, 1.02, 0.95]
        ],
        [
          [1.9, 0.06, 0.4],
          [0, 1.36, -3.1]
        ],
        [
          [0.05, 0.6, 0.5],
          [0, 2.1, -3]
        ]
      ]
    case 'heli':
      return [
        [
          [0.9, 0.75, 1.9],
          [0, 1.25, 2.2]
        ],
        [
          [0.18, 0.25, 2.6],
          [0, 1.7, -2.2]
        ],
        [
          [1.05, 0.05, 1.45],
          [0, 0.05, 1.75]
        ]
      ]
    case 'airliner':
      return [
        [
          [1.95, 1.95, 18.3],
          [0, 3.45, 0]
        ],
        [
          [16.5, 0.2, 2.2],
          [0, 2.6, 0.5]
        ],
        [
          [6.6, 0.9, 2],
          [0, 1.4, 5]
        ]
      ]
    default:
  }
  if (spec.class === 'bike')
    return [
      [
        [0.24, 0.24, l * 0.45],
        [0, 0.54, 0]
      ]
    ]
  if (spec.class === 'boat')
    return [
      [
        [w * 0.4, 0.42, l * 0.46],
        [0, (WATERLINE[kind] ?? 0) + 0.05, mid]
      ]
    ]
  if (spec.class === 'heavy')
    return [
      [
        [w * 0.46, h * 0.39, l * 0.48],
        [0, h * 0.56, mid]
      ]
    ]
  const low = kind === 'sports' ? 0.16 : TALL.has(kind) ? 0.4 : 0.29
  const tall = RICKSHAWS.has(kind) || kind === 'ambulance' || kind === 'omni' ? 0.46 : 0.3
  return [
    [
      [w * 0.48, h * 0.21, l * 0.485],
      [0, low + h * 0.21, mid]
    ],
    [
      [w * 0.42, h * 0.24, l * tall],
      [0, h * 0.72, mid - l * (kind === 'tempo' ? -0.24 : 0.06)]
    ]
  ]
}

const V = new THREE.Vector3()
const W = new THREE.Vector3()
const X = new THREE.Vector3()
const Y = new THREE.Vector3()
const Z = new THREE.Vector3()
const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const TIP = new THREE.Quaternion()
const HIT = { x: 0, z: 0, side: 0, n: 0 }
const FEEL = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })
/** A blow this hard, in m/s, throws the rider off a two-wheeler. */
export const SPILL = 8.5
const PULL = { x: 0, y: 0, z: 0 }

export type Sim = Wheels | Hull | Copter

/** A door or lid that no longer latches. open runs from 0 to 1. */
export interface Panel {
  open: number
  speed: number
  gone: boolean
}

/** One vehicle. Create them with Fleet.spawn. */
export class Vehicle {
  readonly spec: VehicleSpec
  readonly body: RAPIER.RigidBody
  readonly input: Input = {
    throttle: 0,
    steer: 0,
    handbrake: false,
    up: 0,
    pitch: 0,
    roll: 0,
    yaw: 0,
    boost: false
  }
  /** Smoothed pose for drawing and cameras. */
  readonly position = new THREE.Vector3()
  readonly quaternion = new THREE.Quaternion()
  health = 1
  burning = false
  wrecked = false
  /** Water killed the engine for good. */
  drowned = false
  /** Seconds spent deep in water. */
  flooded = 0
  /** Share of the height under water, for vehicles that aren't boats. */
  wet = 0
  splashed = false
  /** Seconds with every wheel off the ground, and how hard it last came down in m/s until someone reads it. */
  airborne = 0
  landed = 0
  /** The owner took the key, so the engine must be hot-wired. */
  locked = false
  /** Share of every hit that is shrugged off, and the health that hits can't take. Missions set them. */
  soak = 0
  least = 0
  engineOn = false
  lights = false
  /** Full beam, while the lights are on. */
  high = false
  /** Both indicators blink. */
  hazard = false
  siren = false
  indicator: -1 | 0 | 1 = 0
  braking = false
  /** Called on hard hits with the sudden change of speed in m/s, and the collider that was hit when it's known. */
  onCrash: ((force: number, other: number | null) => void) | null = null

  /** Everything below is for the fleet's own use. */
  readonly sim: Sim
  readonly frame: Frame
  readonly handles: number[] = []
  /** The door each seat uses. twin is the second leaf of a door that folds inwards, as on a bus. */
  readonly doors = new Map<
    number,
    { part: number; twin: number; want: number; now: number; box: Part['box'] }
  >()
  readonly before = new THREE.Vector3()
  readonly turnBefore = new THREE.Quaternion()
  readonly now = new THREE.Vector3()
  readonly turnNow = new THREE.Quaternion()
  dents = 0
  /** Doors, bonnets, and boot lids that a crash shook loose. */
  readonly panels = new Map<number, Panel>()
  /** Bits of the parts this one goes without, such as a roof rack or a garland. */
  bare = 0
  /** Set while a panel tears off, for the fleet to throw it on the road. */
  torn = 0
  /** Smashed lamps: head left and right, tail left and right. */
  readonly broken = [0, 0, 0, 0]
  /** Trolley angle behind a tractor. */
  hitch = 0
  hitchSpin = 0
  /** How far a digger has raised its front bucket and stretched out its rear arm, from 0 to 1. */
  readonly arms = { front: 0.12, back: 0 }
  private hitched = 0
  /** How far braking or pulling away pitches a traffic vehicle, and how far it rolls or leans. */
  dip = 0
  sway = 0
  /** The same two one step earlier, how fast they change, and the acceleration that drives them. */
  private readonly rock = {
    dip: 0,
    sway: 0,
    dipSpeed: 0,
    swaySpeed: 0,
    x: 0,
    z: 0,
    along: 0,
    side: 0
  }
  /** Rocking of the drawn body when someone gets on or off. Physics knows nothing of it. */
  private readonly heft = { nod: 0, roll: 0, nodSpeed: 0, rollSpeed: 0, hold: 0 }
  railSpin = 0
  railSteer = 0
  /** Set while nobody controls a vehicle that was knocked off its rail. */
  dazed = false
  level = -1
  smoke = 0
  /** Last tyre mark of each wheel. */
  readonly trail: { x: number; y: number; z: number; dark: number }[] = []
  private state: Mode
  private readonly last = { x: 0, y: 0, z: 0 }
  private moved = false
  private fresh = true
  private readonly target = { x: 0, y: 0, z: 0, heading: 0, speed: 0 }
  private readonly slope = { pitch: 0, roll: 0, x: 1e9, z: 0 }
  private calm = 0

  constructor(
    private readonly world: RAPIER.World,
    private readonly env: Env,
    readonly kind: VehicleKind,
    readonly model: Model,
    readonly slot: number,
    readonly seed: number,
    readonly color: number,
    x: number,
    y: number,
    z: number,
    heading: number,
    mode: Mode,
    private readonly tuning = TUNING[kind],
    /** Top speed in m/s. Engine work raises it. */
    top = SPECS[kind].topSpeed
  ) {
    const spec = SPECS[kind]
    this.spec = spec
    this.state = mode
    if (spec.class === 'boat') {
      const top = env.water(x, z)
      if (top !== -Infinity) y = top - (WATERLINE[kind] ?? 0)
    }
    Object.assign(this.target, { x, y, z, heading })
    this.lie(x, y, z, heading, 0, 1)
    const q = this.turnNow
    if (spec.class === 'bike' && mode === 'rest')
      q.multiply(Q.setFromAxisAngle(Z.set(0, 0, 1), -0.14))
    const desc = (
      kind === 'airliner'
        ? RAPIER.RigidBodyDesc.fixed()
        : mode === 'rail'
          ? RAPIER.RigidBodyDesc.kinematicPositionBased()
          : RAPIER.RigidBodyDesc.dynamic()
    )
      .setTranslation(x, y, z)
      .setRotation(q)
      .setCanSleep(true)
      .setCcdEnabled(mode === 'driven')
    const { x: w, y: h } = spec.size
    // The trolley follows on its own hitch, so the tractor turns like the short machine it is.
    const l = spec.size.z * (kind === 'tractor' ? 0.45 : 1)
    const m = spec.mass
    const bulk = spec.class === 'bike' ? 1.5 : 1
    const span = kind === 'plane' ? 5 : w
    const inertia = {
      x: ((m * (h * h + l * l)) / 12) * bulk,
      // Long vehicles swing round more willingly than their real twins.
      y: ((m * (span * span + l * l)) / 12) * bulk * (spec.class === 'heavy' ? 0.55 : 1),
      z: ((m * (span * span + h * h)) / 12) * (spec.class === 'bike' ? 1.2 : 1.25)
    }
    desc.setAdditionalMassProperties(m, { x: 0, y: tuning.mass, z: tuning.ahead }, inertia, {
      x: 0,
      y: 0,
      z: 0,
      w: 1
    })
    this.body = world.createRigidBody(desc)
    for (const [half, at] of shapes(kind, spec, model)) {
      const r = Math.min(0.07, half[1] * 0.4)
      // A bike is a lying capsule, so it can't balance on its own underside once it falls.
      const c = world.createCollider(
        (spec.class === 'bike'
          ? RAPIER.ColliderDesc.capsule(half[2] - half[0], half[0]).setRotation({
              x: Math.SQRT1_2,
              y: 0,
              z: 0,
              w: Math.SQRT1_2
            })
          : bevelled(half, r)
        )
          .setTranslation(at[0], at[1], at[2])
          .setDensity(0)
          // Bodywork slides along walls and other vehicles, so a brush costs little speed.
          .setFriction(spec.class === 'air' ? 0.8 : 0.12)
          .setFrictionCombineRule(
            spec.class === 'air'
              ? RAPIER.CoefficientCombineRule.Average
              : RAPIER.CoefficientCombineRule.Min
          )
          .setRestitution(0.12)
          .setCollisionGroups(GROUP.vehicle),
        this.body
      )
      this.handles.push(c.handle)
    }
    this.frame = new Frame(this.body, m, inertia)
    if (spec.class === 'boat')
      this.sim = new Hull(env, this.frame, tuning, top, WATERLINE[kind] ?? 0, spec.size, kind)
    else if (kind === 'heli') this.sim = new Copter(this.frame, top)
    else {
      const Kind = spec.class === 'bike' ? Bike : kind === 'plane' ? Plane : Wheels
      this.sim = new Kind(world, env, this.frame, tuning, top, model.parts, tuning.mass)
    }
    // Each seat takes the door on its side that it sits beside or, on a bus, the one its riders board by.
    spec.seats.forEach((s, i) => {
      if (Math.abs(s.pos.x) < 0.1) return
      const side = s.door.x > 0 ? 'L' : 'R'
      let part = -1
      let gap = 0.2
      model.parts.forEach((p, k) => {
        if (!/^door[FR][LR]$/.test(p.name) || p.name[5] !== side) return
        const far = Math.max(p.box[2] - s.door.z, s.door.z - p.box[5], 0)
        if (far < gap || (far === 0 && part < 0)) {
          gap = far
          part = k
        }
      })
      if (part < 0) return
      const twin = model.parts.findIndex(p => p.name === `${model.parts[part].name}2`)
      const box = model.parts[part].box
      this.doors.set(i, {
        part,
        twin,
        want: 0,
        now: 0,
        box:
          twin < 0
            ? box
            : (box.map((v, a) => (a === 2 ? model.parts[twin].box[2] : v)) as Part['box'])
      })
    })
    this.now.set(x, y, z)
    this.before.copy(this.now)
    this.position.copy(this.now)
    this.turnBefore.copy(this.turnNow)
    this.quaternion.copy(this.turnNow)
    this.quaternionStep.copy(this.turnNow)
    if (mode === 'rest' && spec.class !== 'boat' && kind !== 'airliner') this.body.sleep()
    this.engineOn = mode !== 'rest'
  }

  get mode() {
    return this.state
  }

  /** Beyond driving: burnt out or drowned. */
  get dead() {
    return this.wrecked || this.drowned
  }

  set mode(m: Mode) {
    this.dazed = false
    // A bike that fell while it was ridden is still in this mode, so stand it up before anything else.
    if (m === 'driven' && this.sim instanceof Bike && this.sim.fallen) this.pickUp()
    if (m === this.state || this.kind === 'airliner') return
    const was = this.state
    this.state = m
    if (m === 'rail') {
      const { x, y, z } = this.position
      Object.assign(this.target, { x, y, z, heading: this.heading, speed: 0 })
      this.now.copy(this.position)
      this.quaternionStep.copy(this.quaternion)
      this.turnNow.copy(this.quaternion)
      this.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true)
    } else if (was === 'rail') this.release()
    this.body.enableCcd(m === 'driven')
    if (m === 'driven') {
      this.engineOn = !this.dead
      this.body.wakeUp()
    }
    this.fresh = true
  }

  /** Turns rail traffic into a free body that keeps its speed. */
  private release() {
    const { target: t, body } = this
    body.setBodyType(RAPIER.RigidBodyType.Dynamic, true)
    PULL.x = Math.sin(t.heading) * t.speed
    PULL.y = 0
    PULL.z = Math.cos(t.heading) * t.speed
    body.setLinvel(PULL, true)
    PULL.x = PULL.y = PULL.z = 0
    body.setAngvel(PULL, true)
  }

  /** Knocks traffic off its rail just before a hard hit, so both vehicles share the blow. */
  knock() {
    if (this.state !== 'rail') return
    this.mode = 'driven'
    this.dazed = true
    // The hit that follows counts from the speed it had on its lane.
    const { target: t } = this
    this.last.x = Math.sin(t.heading) * t.speed
    this.last.y = 0
    this.last.z = Math.cos(t.heading) * t.speed
    this.fresh = false
  }

  /** Sets it down somewhere else, upright and at a steady speed along its heading. Aircraft keep their engines up. */
  put(x: number, y: number, z: number, heading: number, speed = 0) {
    this.mode = 'driven'
    const a = heading / 2
    const q = { x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }
    this.body.setTranslation({ x, y, z }, true)
    this.body.setRotation(q, true)
    this.body.setLinvel({ x: Math.sin(heading) * speed, y: 0, z: Math.cos(heading) * speed }, true)
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    this.position.set(x, y, z)
    this.before.copy(this.position)
    this.now.copy(this.position)
    this.quaternion.set(q.x, q.y, q.z, q.w)
    // The new speed is no crash.
    this.fresh = true
    if ('fallen' in this.sim) this.sim.fallen = false
    if ('spool' in this.sim) this.sim.spool = 1
    if ('lever' in this.sim) this.sim.lever = 0.85
  }

  private pickUp() {
    const f = this.frame
    f.read()
    const a = Math.atan2(f.f.x, f.f.z) / 2
    PULL.x = f.p.x
    PULL.y = f.p.y + 0.1
    PULL.z = f.p.z
    this.body.setTranslation(PULL, true)
    this.body.setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }, true)
    ;(this.sim as Bike).fallen = false
  }

  /** Works out pitch and roll from the ground under the wheels. Bridges sit above the terrain, so there it follows its own climb. */
  private lie(x: number, y: number, z: number, heading: number, climb: number, ease: number) {
    const { slope: s, spec, env } = this
    const [fx, fz] = [Math.sin(heading), Math.cos(heading)]
    if ((x - s.x) ** 2 + (z - s.z) ** 2 > 0.6 || ease === 1) {
      s.x = x
      s.z = z
      if (spec.class === 'boat' || spec.class === 'air') s.pitch = s.roll = 0
      else if (Math.abs(env.ground(x, z) - y) < 1) {
        const a = spec.size.z * 0.32
        const b = Math.max(0.3, spec.size.x * 0.4)
        s.pitch = Math.atan2(
          env.ground(x + fx * a, z + fz * a) - env.ground(x - fx * a, z - fz * a),
          a * 2
        )
        s.roll =
          spec.class === 'bike'
            ? 0
            : Math.atan2(
                env.ground(x + fz * b, z - fx * b) - env.ground(x - fz * b, z + fx * b),
                b * 2
              )
        s.pitch = THREE.MathUtils.clamp(s.pitch, -0.42, 0.42)
        s.roll = THREE.MathUtils.clamp(s.roll, -0.25, 0.25)
      } else {
        s.pitch = climb
        s.roll = 0
      }
    }
    Z.set(fx * Math.cos(s.pitch), Math.sin(s.pitch), fz * Math.cos(s.pitch))
    X.set(fz * Math.cos(s.roll), Math.sin(s.roll), -fx * Math.cos(s.roll))
    Y.crossVectors(Z, X).normalize()
    X.crossVectors(Y, Z)
    Q.setFromRotationMatrix(M.makeBasis(X, Y, Z))
    if (ease === 1) this.turnNow.copy(Q)
    else this.turnNow.slerp(Q, ease)
  }

  /** Target pose for traffic at the next step. The vehicle works out its own pitch and roll. */
  moveTo(x: number, y: number, z: number, heading: number, speed: number) {
    const t = this.target
    const h = 1 / 60
    const turn = Math.atan2(Math.sin(heading - t.heading), Math.cos(heading - t.heading))
    const pull = (speed - t.speed) / h
    const rate = Math.abs(speed) > 0.5 ? turn / h : 0
    const side = THREE.MathUtils.clamp((rate * speed) / 9.81, -0.7, 0.7)
    const lean =
      this.spec.class === 'bike'
        ? Math.atan(side) + REST_LEAN * Math.max(0, 1 - Math.abs(speed) / 0.9)
        : -side * 0.07
    this.carry(h, pull, lean, speed)
    const base = 'base' in this.sim ? this.sim.base : 2.5
    const steer = Math.abs(speed) > 0.8 ? Math.atan((rate * base) / speed) : this.railSteer
    // The handlebar steers into every wobble of a slow two-wheeler.
    const wobble = this.spec.class === 'bike' ? this.wobble(speed) * 2.2 : 0
    this.railSteer += (THREE.MathUtils.clamp(steer + wobble, -0.6, 0.6) - this.railSteer) * 0.15
    const way = Math.hypot(x - t.x, z - t.z)
    this.lie(x, y, z, heading, way > 0.01 ? Math.atan2(y - t.y, way) : this.slope.pitch, 0.14)
    t.x = x
    t.y = y
    t.z = z
    t.heading = heading
    t.speed = speed
    this.moved = true
  }

  /** How far a two-wheeler at walking pace tips from side to side, in radians. */
  private wobble(speed: number) {
    const slow = THREE.MathUtils.clamp((4.2 - speed) / 2.5, 0, 1) * Math.min(1, speed / 0.8)
    if (slow <= 0) return 0
    const t = this.railSpin * 1.5 + this.seed * 9
    return slow * (0.05 * Math.sin(t) + 0.025 * Math.sin(t * 1.9))
  }

  /**
   * Rocks a traffic vehicle on its springs: the nose dives as it stops and swings back once, the body leans out of
   * bends, and an uneven road shakes it.
   */
  private carry(h: number, pull: number, lean: number, speed: number) {
    const r = this.rock
    const bike = this.spec.class === 'bike'
    const w = 2 * Math.PI * (this.spec.class === 'heavy' ? 1 : 1.45)
    r.along += (THREE.MathUtils.clamp(pull, -7, 5) - r.along) * 0.2
    const rough = Math.min(1, Math.abs(speed) / 7) * (bike ? 0.004 : 0.0055)
    const d = this.railSpin
    const nod = r.along * (bike ? 0.005 : 0.0062) + rough * Math.sin(d * 1.31 + this.seed)
    const tip = bike
      ? lean + this.wobble(Math.abs(speed))
      : lean + rough * Math.sin(d * 0.83 + this.seed * 3)
    r.dipSpeed += ((nod - this.dip) * w * w - 0.75 * w * r.dipSpeed) * h
    r.swaySpeed += ((tip - this.sway) * w * w - (bike ? 1.5 : 0.6) * w * r.swaySpeed) * h
    this.dip += r.dipSpeed * h
    this.sway += r.swaySpeed * h
  }

  /** Before each physics step. */
  step(h: number) {
    const { body, frame: f, sim } = this
    if (this.kind === 'airliner') return
    if (this.state === 'rail') {
      this.before.copy(this.now)
      this.turnBefore.copy(this.quaternionStep)
      this.quaternionStep.copy(this.turnNow)
      this.railSpin += this.target.speed * h
      if (this.moved) {
        this.now.set(this.target.x, this.target.y, this.target.z)
        body.setNextKinematicTranslation(this.now)
        body.setNextKinematicRotation(this.turnNow)
        this.moved = false
      }
      return
    }
    if (!body.isEnabled()) this.revive()
    f.read()
    this.before.set(f.p.x, f.p.y, f.p.z)
    this.turnBefore.set(f.q.x, f.q.y, f.q.z, f.q.w)
    const parked = this.state === 'rest' || this.dazed || this.dead
    if (body.isSleeping()) {
      const { input: i } = this
      if (this.pinned) {
        const v = body.linvel()
        if (v.x * v.x + v.y * v.y + v.z * v.z > 0.004) body.wakeUp()
      } else this.pin(true)
      if (
        (parked && body.isSleeping()) ||
        !(i.throttle || i.steer || i.up || (sim instanceof Plane && sim.lever > 0.03))
      ) {
        // The rotor keeps spinning up or running down.
        if (sim instanceof Copter) sim.wind(h, parked)
        // A sleeping body stands still, so whatever wakes it shows up as a sudden change of speed.
        this.last.x = this.last.y = this.last.z = 0
        this.fresh = false
        if (body.isSleeping()) return
      }
      body.wakeUp()
    }
    if (this.pinned) this.pin(false)
    this.crash()
    this.scrape()
    f.push.x = f.push.y = f.push.z = 0
    if (this.spec.class !== 'boat') {
      this.hold()
      this.sink(h)
    }
    const boost = this.input.boost && !parked ? 1 : 0
    if (sim instanceof Wheels && !(sim instanceof Plane)) this.glance(h, parked, sim)
    if (sim instanceof Wheels) this.ail(sim)
    if (sim instanceof Copter)
      sim.step(h, this.input, parked, boost, this.touching(), f.p.y - this.env.ground(f.p.x, f.p.z))
    else sim.step(h, this.input, parked, boost)
    if (!(sim instanceof Copter)) this.braking = sim.braking
    this.lurch(h)
    if (sim instanceof Wheels && !this.fallen) {
      if (sim.grounded) {
        if (this.airborne > 0.3) this.landed = Math.max(0, -f.v.y)
        this.airborne = 0
      } else this.airborne += h
    }
    // Remember where our own forces and gravity should leave the velocity. Anything else is a crash.
    this.last.x = f.v.x + f.push.x / f.mass
    this.last.y = f.v.y + f.push.y / f.mass - (body.isSleeping() ? 0 : 9.81 * h)
    this.last.z = f.v.z + f.push.z / f.mass
    this.fresh = false
    if (this.kind === 'tractor') this.tow(h)
    if ((sim instanceof Hull && !sim.afloat) || sim instanceof Copter) this.rest(h, parked)
    else if (sim instanceof Hull && parked && f.v.x ** 2 + f.v.z ** 2 < 1e-3) this.calm += h
  }
  private readonly quaternionStep = this.turnNow.clone()

  /**
   * Holds a sleeping vehicle in place. Rapier still pulls a sleeping body down while it touches someone who moves, so
   * without this a vehicle you step out of sinks into the road and then jumps out of it.
   */
  private pin(on: boolean) {
    this.pinned = on
    this.body.setGravityScale(on ? 0 : 1, false)
    if (!on) return
    PULL.x = PULL.y = PULL.z = 0
    this.body.setLinvel(PULL, false)
    this.body.setAngvel(PULL, false)
  }
  private pinned = false

  /**
   * Rapier switches a body off when a collision gives it an impossible speed, for example against a tumbling bike.
   * This puts the vehicle back where it was one step earlier, with most of its speed gone.
   */
  private revive() {
    const { body, before, turnBefore: q, last } = this
    body.setEnabled(true)
    body.setTranslation(before, true)
    body.setRotation(q, true)
    const keep = Math.hypot(last.x, last.y, last.z) < 90 ? 0.4 : 0
    PULL.x = last.x * keep
    PULL.y = 0
    PULL.z = last.z * keep
    body.setLinvel(PULL, true)
    PULL.x = PULL.z = 0
    body.setAngvel(PULL, true)
    this.fresh = true
  }

  /** Keeps a vehicle from falling out of the world where the street isn't solid, or when it slipped underneath. */
  private hold() {
    const { p, v } = this.frame
    const floor = this.env.ground(p.x, p.z)
    const loose = this.env.solid?.(p.x, p.z) === false
    if (p.y > floor - (loose ? 0 : 0.5)) return
    p.y = floor
    v.y = Math.max(0, v.y)
    this.body.setTranslation(p, true)
    this.body.setLinvel(v, true)
    this.fresh = true
  }

  /** Water slows a vehicle, floats it for a few seconds, then fills it and kills the engine. */
  private sink(h: number) {
    const { frame: f, spec } = this
    const top = this.env.water(f.p.x, f.p.z)
    const bike = spec.class === 'bike'
    this.wet = THREE.MathUtils.clamp((top - f.p.y) / spec.size.y, 0, 1)
    if (this.wet < 0.12) return
    if (this.wet > (bike ? 0.6 : 0.42)) {
      this.flooded += h
      if (this.flooded > (bike ? 0.3 : 1.2) && !this.drowned) {
        this.drowned = true
        this.engineOn = this.lights = this.siren = this.burning = false
      }
    }
    // The cabin holds air at first. Equal lift and weight means it floats level.
    const air = bike ? 0.3 : Math.max(0.45, 1.5 - this.flooded * 0.16)
    const m = f.mass * h
    const { wet } = this
    f.centre(
      -f.v.x * 1.3 * wet * m,
      (Math.min(1, wet * 1.35) * air * 9.81 - f.v.y * 2.2 * wet) * m,
      -f.v.z * 1.3 * wet * m
    )
    // The engine's weight pulls the nose under.
    const nose = bike ? 0 : wet * 0.35 * Math.min(1, this.flooded * 0.3) * Math.max(0, f.f.y + 0.35)
    f.spin(
      (nose - f.about(f.l) * 1.6 * wet) * h,
      -f.about(f.u) * wet * h,
      -f.about(f.f) * 1.6 * wet * h
    )
  }

  /**
   * Holding the pedal against a wall turns the nose along it and keeps the vehicle moving, as a driver in a game
   * expects. A pole or a corner off the middle of the bumper is passed on its near side. Only a square hit stops you,
   * and if nothing has moved for two seconds after that, the vehicle quietly eases itself free.
   */
  private glance(h: number, parked: boolean, sim: Wheels) {
    const { frame: b, input, world, spec } = this
    sim.fence = 0
    const pedal = input.throttle
    if (parked || this.fallen || this.state !== 'driven' || Math.abs(pedal) < 0.15) {
      this.held = Math.max(0, this.held - h * 2)
      this.easing = 0
      return
    }
    const way = Math.sign(pedal)
    const flat = Math.hypot(b.f.x, b.f.z) || 1
    const [dx, dz] = [(b.f.x / flat) * way, (b.f.z / flat) * way]
    // Where walls touch the bodywork, and which way they push it.
    HIT.x = HIT.z = HIT.side = HIT.n = 0
    for (const own of this.handles) {
      const mine = world.getCollider(own)
      world.contactPairsWith(mine, other => {
        const host = other.parent()
        if (host && !host.isFixed()) return
        world.contactPair(mine, other, (m, flipped) => {
          const n = m.normal()
          // The normal points from the first shape to the second one.
          const k = flipped ? 1 : -1
          if (Math.abs(n.y) > 0.6) return
          const across = (n.x * b.l.x + n.z * b.l.z) * k
          const ahead = (n.x * dx + n.z * dz) * k < -0.04
          // Contacts are listed a little before the shapes touch, so take the ones that really press.
          for (let i = 0; i < m.numContacts(); i++) {
            if (m.contactDist(i) > 0.03) continue
            if (Math.abs(across) > 0.3) sim.fence = -Math.sign(across)
            if (!ahead) return
            const p = flipped ? m.localContactPoint2(i) : m.localContactPoint1(i)
            if (!p) continue
            const q = mine.rotation()
            V.set(p.x, p.y, p.z)
              .applyQuaternion(Q.set(q.x, q.y, q.z, q.w))
              .add(mine.translation() as THREE.Vector3)
            HIT.x += n.x * k
            HIT.z += n.z * k
            HIT.side += (V.x - b.com.x) * b.l.x + (V.z - b.com.z) * b.l.z
            HIT.n++
          }
        })
      })
    }
    const speed = Math.hypot(b.v.x, b.v.z)
    if (speed > 2.5) this.eased = 0
    this.held = speed < 0.5 ? this.held + h : Math.max(0, this.held - h * 3)
    if (this.held > 2 && this.easing <= 0) {
      // Each try that didn't help makes the next one longer.
      this.eased = Math.min(3, this.eased + 1)
      this.easing = 0.7 + this.eased * 0.4
      this.easeTo = input.steer ? -Math.sign(input.steer) : this.roomier()
      this.held = 0
    }
    const yaw = b.about(b.u)
    if (this.easing > 0) {
      // Back off a little, swing towards the open side, and slide clear of what holds the bumper.
      this.easing -= h
      const back = this.easing > 0.45 ? -way * 1.5 : way * 0.8
      const [vx, vz] = [
        (b.f.x / flat) * back + b.l.x * this.easeTo * 0.9,
        (b.f.z / flat) * back + b.l.z * this.easeTo * 0.9
      ]
      const k = Math.min(1, h * 9) * b.mass
      b.centre((vx - b.v.x) * k, 0, (vz - b.v.z) * k)
      b.spin(0, (this.easeTo * way * 1.1 - yaw) * Math.min(1, h * 9), 0)
      return
    }
    const size = Math.hypot(HIT.x, HIT.z)
    if (!HIT.n || size < 0.05) return
    const [nx, nz] = [HIT.x / size, HIT.z / size]
    const into = -(dx * nx + dz * nz)
    const side = HIT.side / HIT.n
    let turn: number
    if (into < 0.86) turn = Math.sign((dx + nx * into) * dz - (dz + nz * into) * dx)
    else if (Math.abs(side) > spec.size.x * 0.16) turn = -Math.sign(side) * way
    else if (input.steer) turn = -Math.sign(input.steer) * way
    else return
    if (!turn) return
    // Quick at a crawl and gentle at speed, where the blow itself already turns the vehicle.
    const slow = Math.max(0.25, 1 - speed / 14)
    const want = turn * (0.5 + 1.5 * into) * slow
    if (want * turn > yaw * turn) b.spin(0, (want - yaw) * Math.min(1, h * 12), 0)
    const [tx, tz] = [dx + nx * into, dz + nz * into]
    const long = Math.hypot(tx, tz) || 1
    const along = (b.v.x * tx + b.v.z * tz) / long
    const pull = along < 5 ? Math.abs(pedal) * 2.6 * b.mass * h * Math.min(1, long * 1.6) : 0
    const away = Math.max(0, 0.45 - (b.v.x * nx + b.v.z * nz)) * b.mass * Math.min(1, h * 8)
    b.centre((tx / long) * pull + nx * away, 0, (tz / long) * pull + nz * away)
  }
  /** Seconds the pedal was held without moving, seconds left of easing free, and the side it goes to: 1 is left. */
  private held = 0
  private easing = 0
  private eased = 0
  private easeTo = 1

  /** Which side has more open space: 1 for left and -1 for right. */
  private roomier() {
    const { frame: b, world, spec } = this
    const reach = (side: number) => {
      let far = 6
      for (const z of [0.4, 0, -0.4]) {
        FEEL.origin.x = b.com.x + b.f.x * z * spec.size.z
        FEEL.origin.y = b.com.y + 0.4
        FEEL.origin.z = b.com.z + b.f.z * z * spec.size.z
        FEEL.dir.x = b.l.x * side
        FEEL.dir.y = 0
        FEEL.dir.z = b.l.z * side
        const hit = world.castRay(FEEL, 6, true, undefined, GROUP.rayWorld, undefined, this.body)
        if (hit) far = Math.min(far, hit.timeOfImpact)
      }
      return far
    }
    return reach(1) >= reach(-1) ? 1 : -1
  }

  /** Bodywork that lies on the road grips it, so a fallen bike or an overturned car soon comes to rest. */
  private scrape() {
    const lies = this.fallen || this.frame.u.y < 0.35
    if (lies === this.lies || this.spec.class === 'air') return
    this.lies = lies
    for (const h of this.handles) this.world.getCollider(h).setFriction(lies ? 0.6 : 0.12)
  }
  private lies = false

  /** A damaged engine gives less power and coughs, and bent steering pulls to the side that was hit. */
  private ail(sim: Wheels) {
    const { health, broken } = this
    this.ran += 1 / 60
    let k = health > 0.7 ? 1 : 0.42 + (0.58 * health) / 0.7
    // Every few seconds a cylinder misses. The worse the engine, the longer.
    if (health < 0.45 && (this.ran + this.seed) % 2.7 < 0.16 + (0.45 - health) * 0.7) k *= 0.15
    sim.vigour = k
    sim.bias = health < 0.6 ? (broken[0] - broken[1]) * (0.6 - health) * 0.05 : 0
  }
  private ran = 0

  /** Rocks the body on its springs: outward in bends, nose up under power, and nose down under the brakes. */
  private lurch(h: number) {
    const { rock: r, frame: f, sim, spec } = this
    const t = this.tuning
    r.dip = this.dip
    r.sway = this.sway
    const rolls = sim instanceof Wheels && sim.grounded > 0 && !(sim instanceof Plane)
    // Collisions change the speed at once. Capping the push keeps them from slamming the body about.
    const [ax, az] = [
      THREE.MathUtils.clamp((f.v.x + f.push.x / f.mass - r.x) / h, -14, 14),
      THREE.MathUtils.clamp((f.v.z + f.push.z / f.mass - r.z) / h, -14, 14)
    ]
    r.x = f.v.x
    r.z = f.v.z
    const soft = Math.min(1, h * 22)
    r.along += ((rolls ? ax * f.f.x + az * f.f.z : 0) - r.along) * soft
    r.side += ((rolls && spec.class !== 'bike' ? ax * f.l.x + az * f.l.z : 0) - r.side) * soft
    const w = 2 * Math.PI * t.rock
    const nod = THREE.MathUtils.clamp(r.along * t.nod, -0.075, 0.06)
    const lean = THREE.MathUtils.clamp(-r.side * t.lean, -0.11, 0.11)
    r.dipSpeed += ((nod - this.dip) * w * w - 0.75 * w * r.dipSpeed) * h
    r.swaySpeed += ((lean - this.sway) * w * w - 0.7 * w * r.swaySpeed) * h
    this.dip += r.dipSpeed * h
    this.sway += r.swaySpeed * h
  }

  /** Puts things without wheels to sleep once they lie still. */
  private rest(h: number, parked: boolean) {
    const { v, w } = this.frame
    const spun = this.sim instanceof Copter && this.sim.spool > 0.01
    const still =
      parked && !spun && Math.hypot(v.x, v.y, v.z) < 0.08 && Math.hypot(w.x, w.y, w.z) < 0.08
    this.calm = still ? this.calm + h : 0
    if (this.calm > 0.6) this.body.sleep()
  }

  /** True when the skids rest on something. */
  private touching() {
    let hit = false
    const c = this.world.getCollider(this.handles[2])
    this.world.contactPairsWith(c, () => {
      hit = true
    })
    return hit
  }

  private crash() {
    if (this.fresh) return
    const { v } = this.frame
    const [dx, dy, dz] = [v.x - this.last.x, v.y - this.last.y, v.z - this.last.z]
    // Coming down hard on the wheels is part of a jump. Only the rest counts as a blow.
    const drop = dy > 0 && this.frame.u.y > 0.6 ? Math.max(0, dy - 7) : dy
    const hit = Math.hypot(dx, drop, dz)
    if (hit < 1.4) return
    let other: number | null = null
    for (const h of this.handles)
      this.world.contactPairsWith(this.world.getCollider(h), c => {
        other ??= c.handle
      })
    // The blow came from the side the vehicle was thrown away from.
    const { l, u, f } = this.frame
    V.set(
      -(dx * l.x + drop * l.y + dz * l.z),
      -(dx * u.x + drop * u.y + dz * u.z),
      -(dx * f.x + drop * f.y + dz * f.z)
    ).divideScalar(hit)
    const { size } = this.spec
    const k = Math.min(
      (size.x * 0.46) / Math.max(0.01, Math.abs(V.x)),
      (size.z * 0.48) / Math.max(0.01, Math.abs(V.z)),
      (size.y * 0.5) / Math.max(0.01, Math.abs(V.y))
    )
    V.multiplyScalar(k)
    V.y += size.y * 0.42
    V.z += (this.model.box[5] + this.model.box[2]) / 2
    if (hit > 2.6 && Math.abs(drop) < hit * 0.93) {
      this.dent(V, Math.min(0.32, 0.03 + (hit - 2.6) * 0.017))
      this.shake(V, hit)
      const tough = { heavy: 80, bike: 45, car: 56, boat: 56, air: 24 }[this.spec.class]
      const harm = ((hit - 2.6) / tough) ** 1.15
      // A bump dents parked vehicles and two-wheelers, but only fire or bullets blow them up.
      const spare = this.state === 'rest' || this.dazed || this.spec.class === 'bike'
      this.hurt(spare ? Math.min(harm, this.health - 0.25) : harm)
    }
    // A hit this hard also throws the rider, so nobody is left sitting on a bike that lies on its side.
    if (this.sim instanceof Bike && hit > SPILL && !this.sim.fallen) {
      this.sim.fallen = true
      this.frame.spin(0, 0, V.x > 0 ? 3.4 : -3.4)
    }
    this.crashAt.set(0, 0, 0).copy(V).applyQuaternion(this.turnBefore).add(this.before)
    this.crashed = hit
    this.onCrash?.(hit, other)
  }
  /** Set for one frame after a hit, for sparks and sound. */
  crashed = 0
  readonly crashAt = new THREE.Vector3()

  /** A hard hit springs the nearest panel open, and a second one tears it off. at is in body space. */
  private shake(at: THREE.Vector3, hit: number) {
    if (hit < 4.5) return
    const { parts } = this.model
    let near = 0
    let best = 0.75
    parts.forEach((p, i) => {
      if (!/^(door|bonnet|boot)/.test(p.name) || this.panels.get(i)?.gone) return
      const b = p.box
      const d = Math.hypot(
        Math.max(b[0] - at.x, 0, at.x - b[3]),
        Math.max(b[2] - at.z, 0, at.z - b[5])
      )
      if (d < best) {
        best = d
        near = i
      }
    })
    if (!near) return
    const p = this.panels.get(near)
    if (!p) this.panels.set(near, { open: 0.04, speed: Math.min(3, hit * 0.25), gone: false })
    else p.speed += Math.min(4, hit * 0.4)
    if ((p && hit > 5.5) || hit > 11) this.torn = near
  }

  /** Swings loose panels: doors with the turns, and lids with the wind and the bumps. */
  flap(dt: number) {
    const v = this.speed
    for (const [i, p] of this.panels) {
      if (p.gone) continue
      const { name, pivot } = this.model.parts[i]
      const door = name.startsWith('door')
      const pull = door
        ? this.rock.side * -Math.sign(pivot[0]) * 0.9 -
          this.rock.along * 0.5 -
          Math.max(0, v) * p.open * 0.25 -
          p.open * 1.2
        : name === 'bonnet'
          ? Math.max(0, v - 13) * 0.55 + Math.abs(this.rock.dipSpeed) * 9 - 7
          : Math.abs(this.rock.dipSpeed) * 14 - 5
      p.speed += (pull - p.speed * 1.4) * dt
      p.open += p.speed * dt
      const most = door ? 1 : 0.92
      const least = 0.03
      if (p.open > most) {
        p.open = most
        // Wind keeps tugging at a bonnet that stands up, until the hinges give.
        if (name === 'bonnet' && v > 17) this.strain += dt
        if (this.strain > 1.6) {
          this.strain = 0
          this.torn = i
        }
        p.speed *= -0.25
      } else if (p.open < least) {
        p.open = least
        p.speed *= -0.3
      }
    }
  }
  private strain = 0

  /** Pushes metal in at a point in body space. */
  dent(at: THREE.Vector3, depth: number) {
    this.onDent?.(this.dents++, at, depth)
    const [front, back] = [this.model.box[5], this.model.box[2]]
    const end = at.z > front - 0.7 ? 0 : at.z < back + 0.7 ? 2 : -1
    if (end >= 0 && depth > 0.05) {
      if (at.x > -0.35) this.broken[end] = 1
      if (at.x < 0.35) this.broken[end + 1] = 1
    }
  }
  onDent: ((n: number, at: THREE.Vector3, depth: number) => void) | null = null

  /** Smashed windows as bits: 1 front, 2 rear, 4 and 8 front left and right, 16 and 32 rear left and right. */
  panes = 0

  /** Mends everything a shot or a crash can break. */
  repair() {
    if (this.wrecked) return
    this.health = 1
    this.burning = false
    this.panes = 0
    this.dents = 0
    this.panels.clear()
    this.broken.fill(0)
    if ('wheels' in this.sim)
      for (const w of this.sim.wheels)
        if (w.flat) {
          w.flat = false
          w.rolled = 0
          w.r /= 0.86
        }
  }

  /** Which window a point in body space is on, as a bit. 0 is none. */
  paneAt(at: THREE.Vector3) {
    const { size, class: c } = this.spec
    if ((c !== 'car' && c !== 'heavy') || at.y < size.y * 0.52 || at.y > size.y * 0.93) return 0
    if (Math.abs(at.x) > size.x * 0.33) return (at.x > 0 ? 4 : 8) * (at.z > this.paneSplit ? 1 : 4)
    return at.z > this.paneSplit ? 1 : 2
  }

  /** Where the front side windows end, along the body. */
  get paneSplit() {
    return this.spec.class === 'heavy' ? this.spec.size.z * 0.3 : -this.spec.size.z * 0.02
  }

  /** Lets the air out of the tyre nearest a world point. Returns false when the shot was not at a wheel. */
  puncture(at: THREE.Vector3) {
    if (!('wheels' in this.sim)) return false
    W.copy(at).sub(this.position).applyQuaternion(Q.copy(this.quaternion).invert())
    for (const w of this.sim.wheels) {
      if (w.flat || Math.hypot(W.z - w.z, W.y - w.r) > w.r * 1.15 || Math.abs(W.x - w.x) > 0.4)
        continue
      w.flat = true
      w.r *= 0.86
      return true
    }
    return false
  }

  /** Hurts the vehicle. amount is a share of full health. at is where, in the world. */
  damage(amount: number, at?: THREE.Vector3) {
    if (at) {
      W.copy(at).sub(this.position).applyQuaternion(Q.copy(this.quaternion).invert())
      this.dent(W, Math.min(0.2, amount * 0.5))
    }
    this.hurt(amount)
  }

  private hurt(amount: number) {
    if (this.wrecked || !(amount > 0)) return
    this.health = Math.max(
      Math.min(this.least, this.health),
      this.health - amount * (1 - this.soak)
    )
    if (this.health < 0.22) this.burning = true
  }

  /** The trolley follows the hook like any trailer: it swings to line up with the way it's pulled. */
  private tow(h: number) {
    const { frame: f } = this
    const speed = f.speed
    const pull = (speed * Math.sin(this.hitch)) / 2.6
    this.hitch = THREE.MathUtils.clamp(
      this.hitch - (f.about(f.u) + (speed > 0 ? pull : pull * 0.35)) * h,
      -1.25,
      1.25
    )
    this.hitchSpin += (speed / 0.44) * h
    const a = this.hitch
    // Moving a collider wakes the body, so only do it when the trolley has swung.
    if (Math.abs(a - this.hitched) < 1e-3) return
    this.hitched = a
    const c = this.world.getCollider(this.handles[2])
    PULL.x = Math.sin(a) * -2.22
    PULL.y = 1.14
    PULL.z = -1.78 + Math.cos(a) * -2.22
    c.setTranslationWrtParent(PULL)
    c.setRotationWrtParent({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })
  }

  /** Signed speed along the nose in m/s. */
  get speed() {
    if (this.state === 'rail') return this.target.speed
    this.body.linvel(PULL)
    V.set(0, 0, 1).applyQuaternion(this.quaternion)
    return V.x * PULL.x + V.y * PULL.y + V.z * PULL.z
  }

  /** True for a two-wheeler lying on its side. */
  get fallen() {
    return this.sim instanceof Bike && this.sim.fallen
  }

  /** Compass angle: the nose points to (sin, 0, cos). */
  get heading() {
    V.set(0, 0, 1).applyQuaternion(this.quaternion)
    return Math.atan2(V.x, V.z)
  }

  set heading(a: number) {
    Q.setFromAxisAngle(Y.set(0, 1, 0), a - this.heading).multiply(this.quaternion)
    this.body.setRotation(Q, true)
    this.quaternion.copy(Q)
    this.turnBefore.copy(Q)
    this.turnNow.copy(Q)
    this.target.heading = a
    this.fresh = true
  }

  /** Engine speed from 0 to 1. */
  get rpm() {
    if (!this.engineOn) return 0
    return this.state === 'rail'
      ? 0.16 + 0.5 * Math.min(1, Math.abs(this.target.speed) / (this.spec.topSpeed * 0.6))
      : this.sim.rpm
  }

  get gear() {
    return this.state === 'rail' ? 'D' : this.sim.gear
  }

  /** How far the way it travels turns off the way it points, in radians. A slide passes 0.15, and locked wheels alone do not. */
  get drift() {
    const v = this.body.linvel()
    const [s, c] = [Math.sin(this.heading), Math.cos(this.heading)]
    const along = v.x * s + v.z * c
    return this.state === 'rail' || along < 3 ? 0 : Math.abs(Math.atan2(v.x * c - v.z * s, along))
  }

  /** Tyre slip from 0 to 1. */
  get slip() {
    return this.state === 'rail' ? 0 : this.sim.slip
  }

  openDoor(seat: number, open: boolean) {
    const d = this.doors.get(seat)
    if (d) d.want = open ? 1 : 0
  }

  /** Metres from the bodywork to someone beside it. Wings and rotors don't count. */
  gap(p: THREE.Vector3) {
    const { size } = this.spec
    V.copy(p).sub(this.position).applyQuaternion(Q.copy(this.quaternion).invert())
    const up = Math.max(0, V.y - size.y, -V.y - 1.6)
    const side = Math.max(0, Math.abs(V.x) - Math.min(size.x / 2, 1.5))
    return Math.hypot(side, up, Math.max(0, Math.abs(V.z) - size.z / 2))
  }

  /** How far the front wheels or the handlebar are turned, in radians. */
  get steer() {
    return this.mode === 'rail' ? this.railSteer : this.sim.steer
  }

  /**
   * Where the handle of a seat's door is now, in the vehicle's own space: the outside one, or the pull on the inside.
   * Returns false when the seat has no door. The hinge matches Fleet.door().
   */
  handle(seat: number, out: THREE.Vector3, inside = false) {
    const d = this.doors.get(seat)
    if (!d) return false
    const b = d.box
    const side = b[0] + b[3] > 0 ? 1 : -1
    const a = -side * d.now * d.now * (3 - 2 * d.now) * 1.12
    const hx = side > 0 ? b[3] - 0.06 : b[0] + 0.06
    const hz = b[5] - 0.04
    const x = (side > 0 ? b[3] : b[0]) + (inside ? -side * 0.1 : side * 0.03) - hx
    const z = (inside ? b[2] + (b[5] - b[2]) * 0.42 : b[2] + 0.14) - hz
    out.set(
      hx + x * Math.cos(a) + z * Math.sin(a),
      b[1] + (b[4] - b[1]) * (inside ? 0.4 : 0.5),
      hz - x * Math.sin(a) + z * Math.cos(a)
    )
    return true
  }

  /** World transform of a seat's cushion. */
  seatMatrix(i: number, out: THREE.Matrix4) {
    const seat = this.spec.seats[i] ?? this.spec.seats[0]
    V.copy(seat.pos).applyQuaternion(this.quaternion).add(this.position)
    if (!i || !(this.nod || this.roll)) return out.compose(V, this.quaternion, ONE)
    // Passengers have no wheel to hold, so they sway further than the cabin.
    Q.copy(this.quaternion)
      .multiply(TIP.setFromAxisAngle(X.set(1, 0, 0), -this.nod * 1.6))
      .multiply(TIP.setFromAxisAngle(Z.set(0, 0, 1), -this.roll * 1.6))
    return out.compose(V, Q, ONE)
  }

  /** Blends the last two physics poses for drawing. */
  smooth(alpha: number) {
    if (this.kind === 'airliner') return
    const { heft } = this
    if (this.state === 'rail') {
      this.position.lerpVectors(this.before, this.now, alpha)
      this.quaternion.slerpQuaternions(this.turnBefore, this.quaternionStep, alpha)
      this.tilt(this.dip + heft.nod, this.sway + heft.roll)
      return
    }
    const { body, now, turnNow } = this
    body.translation(now)
    body.rotation(turnNow)
    if (body.isSleeping()) {
      this.position.copy(now)
      this.quaternion.copy(turnNow)
      this.tilt(heft.nod, heft.roll)
      return
    }
    this.position.lerpVectors(this.before, now, alpha)
    this.quaternion.slerpQuaternions(this.turnBefore, turnNow, alpha)
    const { rock: r } = this
    this.tilt(
      r.dip + (this.dip - r.dip) * alpha + heft.nod,
      r.sway + (this.sway - r.sway) * alpha + heft.roll
    )
  }

  /** Someone's weight arrives or leaves: a push towards one side, 1 for the left, and a dip of the nose. */
  jolt(roll: number, nod = 0) {
    this.heft.rollSpeed += roll
    this.heft.nodSpeed += nod
  }

  /** Holds the drawn body at a lean in radians until the next call. Positive leans left. Pass 0 to let it swing upright. */
  lug(roll: number) {
    this.heft.hold = roll
  }

  /** Swings the body back after a jolt. Call it once a frame, before smooth(). */
  spring(dt: number) {
    const s = this.heft
    if (!(s.hold || s.roll || s.nod || s.rollSpeed || s.nodSpeed)) return
    const w = this.spec.class === 'bike' ? 13 : 10
    for (let left = Math.min(dt, 0.1); left > 0; left -= 0.01) {
      const h = Math.min(left, 0.01)
      s.rollSpeed += ((s.hold - s.roll) * w * w - 0.8 * w * s.rollSpeed) * h
      s.nodSpeed += (-s.nod * w * w - 0.8 * w * s.nodSpeed) * h
      s.roll += s.rollSpeed * h
      s.nod += s.nodSpeed * h
    }
    if (!s.hold && Math.abs(s.roll) + Math.abs(s.nod) < 2e-4 && Math.abs(s.rollSpeed) < 4e-3)
      s.roll = s.nod = s.rollSpeed = s.nodSpeed = 0
  }

  /** Leans the drawn body on its springs. The wheels stay on the road, which Fleet.pose() sees to. */
  private tilt(dip: number, sway: number) {
    this.nod = dip
    this.roll = sway
    if (!dip && !sway) return
    this.quaternion
      .multiply(Q.setFromAxisAngle(X.set(1, 0, 0), -dip))
      .multiply(Q.setFromAxisAngle(Z.set(0, 0, 1), -sway))
  }
  /** The lean that the drawn pose has now. */
  nod = 0
  roll = 0

  /** Moves the vehicle at once, for example after a respawn. */
  place(x: number, y: number, z: number, heading: number) {
    this.lie(x, y, z, heading, 0, 1)
    this.now.set(x, y, z)
    this.before.copy(this.now)
    this.position.copy(this.now)
    this.turnBefore.copy(this.turnNow)
    this.quaternionStep.copy(this.turnNow)
    this.quaternion.copy(this.turnNow)
    this.body.setTranslation(this.now, true)
    this.body.setRotation(this.turnNow, true)
    PULL.x = PULL.y = PULL.z = 0
    this.body.setLinvel(PULL, true)
    this.body.setAngvel(PULL, true)
    Object.assign(this.target, { x, y, z, heading, speed: 0 })
    this.fresh = true
  }
}

const ONE = new THREE.Vector3(1, 1, 1)
