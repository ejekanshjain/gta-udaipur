import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { GROUP, PASSING } from '../game/physics'
import type { Rest, Rig } from './rig'
import { BONE, NB } from './skeleton'

/** Turns of a joint away from the rest pose: x bends, y twists, and z leans sideways, all in radians. */
type Turn = readonly [x: number, y: number, z: number]

interface Part {
  bone: string
  /** Bone at the far end of a limb. */
  to?: string
  radius: number
  mass: number
  parent: number
  /** Extra length past the far bone. */
  extend?: number
  /** Joint limits. Elbows and knees only bend, and they bend one way. */
  min: Turn
  max: Turn
  /** Share of the body's muscle tone. */
  tone: number
}

const mirror = (p: Part): Part => ({
  ...p,
  bone: p.bone.replace('R_', 'L_'),
  to: p.to?.replace('R_', 'L_'),
  min: [p.min[0], -p.max[1], -p.max[2]],
  max: [p.max[0], -p.min[1], -p.min[2]]
})
const UPPER_ARM: Part = {
  bone: 'R_UpperArm',
  to: 'R_Forearm',
  radius: 0.042,
  mass: 2.4,
  parent: 1,
  min: [-1.7, -1.1, -2],
  max: [1.1, 1.6, 0.85],
  tone: 3.2
}
const FOREARM: Part = {
  bone: 'R_Forearm',
  to: 'R_Hand',
  radius: 0.036,
  mass: 1.8,
  parent: 3,
  extend: 0.13,
  min: [-0.3, -0.9, -0.12],
  max: [2.1, 0.9, 0.12],
  tone: 2
}
const THIGH: Part = {
  bone: 'R_Thigh',
  to: 'R_Calf',
  radius: 0.068,
  mass: 9,
  parent: 0,
  min: [-1.6, -0.45, -0.7],
  max: [0.3, 0.45, 0.12],
  tone: 1
}
const CALF: Part = {
  bone: 'R_Calf',
  to: 'R_Foot',
  radius: 0.048,
  mass: 4,
  parent: 7,
  min: [0, -0.12, -0.08],
  max: [2.2, 0.12, 0.08],
  tone: 1
}
const FOOT: Part = {
  bone: 'R_Foot',
  radius: 0.02,
  mass: 1.4,
  parent: 9,
  min: [-0.45, -0.25, -0.25],
  max: [0.65, 0.25, 0.25],
  tone: 0.7
}
/** Right limbs come before left ones, so a mirrored part keeps its parent one further on. */
const both = (p: Part) => [p, { ...mirror(p), parent: p.parent + (p.parent > 1 ? 1 : 0) }]
const PARTS: Part[] = [
  { bone: 'Pelvis', radius: 0.05, mass: 13, parent: -1, min: [0, 0, 0], max: [0, 0, 0], tone: 1 },
  {
    bone: 'Spine1',
    radius: 0.05,
    mass: 24,
    parent: 0,
    min: [-0.35, -0.45, -0.35],
    max: [0.75, 0.45, 0.35],
    tone: 1.6
  },
  {
    bone: 'Head',
    radius: 0.098,
    mass: 5,
    parent: 1,
    min: [-0.6, -0.9, -0.45],
    max: [0.75, 0.9, 0.45],
    tone: 1
  },
  ...both(UPPER_ARM),
  ...both(FOREARM),
  ...both(THIGH),
  ...both(CALF),
  ...both(FOOT)
]
const [PELVIS, CHEST, SKULL, R_ARM, L_ARM, R_FORE, L_FORE, R_THIGH, L_THIGH, R_CALF, L_CALF] =
  PARTS.keys()
const HINGES = [R_FORE, L_FORE, R_CALF, L_CALF]
const MASS = PARTS.reduce((s, p) => s + p.mass, 0)

const A = new THREE.Vector3()
const B = new THREE.Vector3()
const C = new THREE.Vector3()
const Q = new THREE.Quaternion()
const R = new THREE.Quaternion()
const S = new THREE.Quaternion()
const I = new THREE.Quaternion()
const M = new THREE.Matrix4()
const DOWN = new THREE.Vector3(0, -1, 0)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** A target turn for every joint. Muscles pull towards it. */
type Pose = Float32Array
/** Builds a pose. Arms take a direction for the upper arm and a bend for the elbow. Right comes first, then left. */
function pose(o: {
  chest?: Turn
  head?: Turn
  arms?: [right: Turn, left: Turn]
  elbows?: [number, number]
  hips?: [number, number]
  apart?: number
  knees?: [number, number]
  feet?: number
}): Pose {
  const out = new Float32Array(PARTS.length * 3)
  const set = (i: number, t: Turn) => out.set(t, i * 3)
  if (o.chest) set(CHEST, o.chest)
  if (o.head) set(SKULL, o.head)
  for (const [k, arm, fore, thigh, calf] of [
    [0, R_ARM, R_FORE, R_THIGH, R_CALF],
    [1, L_ARM, L_FORE, L_THIGH, L_CALF]
  ]) {
    const side = k ? 1 : -1
    if (o.arms) {
      // The rest pose holds the arms out and down.
      A.set(side * 0.72, -0.69, 0.02).normalize()
      Q.setFromUnitVectors(A, B.fromArray(o.arms[k]).normalize())
      set(arm, [2 * Math.asin(Q.x), 2 * Math.asin(Q.y), 2 * Math.asin(Q.z)])
    }
    if (o.elbows) set(fore, [o.elbows[k], 0, 0])
    if (o.hips) set(thigh, [o.hips[k], 0, side * (o.apart ?? 0)])
    if (o.knees) set(calf, [o.knees[k], 0, 0])
    set(calf + 2, [o.feet ?? 0, 0, 0])
  }
  return out
}

/** How people try to land, by the side they fall towards. */
const BRACE = {
  back: pose({
    chest: [0.35, 0, 0],
    head: [0.55, 0, 0],
    arms: [
      [-0.6, -0.65, -0.5],
      [0.6, -0.65, -0.5]
    ],
    elbows: [0.45, 0.45],
    hips: [-0.95, -0.75],
    knees: [1.05, 0.8],
    apart: 0.12
  }),
  front: pose({
    chest: [-0.05, 0, 0],
    head: [-0.35, 0, 0],
    arms: [
      [-0.35, -0.3, 0.9],
      [0.35, -0.3, 0.9]
    ],
    elbows: [0.6, 0.6],
    hips: [-0.3, -0.5],
    knees: [0.8, 0.55],
    apart: 0.1
  }),
  left: pose({
    chest: [0.15, 0, 0.12],
    head: [0.15, 0, 0.3],
    arms: [
      [0.05, -0.55, 0.8],
      [0.75, -0.55, 0.25]
    ],
    elbows: [1.2, 0.4],
    hips: [-0.7, -0.5],
    knees: [0.9, 0.8],
    apart: 0.05
  }),
  right: pose({
    chest: [0.15, 0, -0.12],
    head: [0.15, 0, -0.3],
    arms: [
      [-0.75, -0.55, 0.25],
      [-0.05, -0.55, 0.8]
    ],
    elbows: [0.4, 1.2],
    hips: [-0.5, -0.7],
    knees: [0.8, 0.9],
    apart: 0.05
  })
}
/** Knees fold under a body whose legs have gone. */
const CRUMPLE = pose({
  chest: [0.45, 0.12, 0.08],
  head: [0.6, 0.2, 0.1],
  arms: [
    [-0.3, -0.95, 0.1],
    [0.3, -0.95, 0.1]
  ],
  elbows: [0.25, 0.25],
  hips: [-0.75, -0.95],
  knees: [1.75, 1.95],
  feet: 0.4
})
/** Loose limbs of someone lying down. */
const LIE = pose({
  chest: [0.04, 0, 0],
  head: [0.08, 0.1, 0],
  arms: [
    [-0.75, -0.65, 0.1],
    [0.6, -0.8, 0.1]
  ],
  elbows: [0.35, 0.5],
  hips: [-0.1, -0.22],
  knees: [0.15, 0.4],
  apart: 0.12,
  feet: 0.3
})

/** The same on the front: straight legs, or the feet would stick up. */
const LIE_FRONT = pose({
  chest: [-0.05, 0, 0],
  head: [-0.1, 0.5, 0],
  arms: [
    [-0.8, -0.5, 0.3],
    [0.85, -0.2, 0.45]
  ],
  elbows: [0.7, 1.1],
  hips: [0.05, -0.1],
  knees: [0.02, 0.12],
  apart: 0.14,
  feet: 0.6
})
/** Swaps the sides of a pose. */
function flip(p: Pose): Pose {
  const out = new Float32Array(p.length)
  const put = (to: number, from: number) => {
    out[to * 3] = p[from * 3]
    out[to * 3 + 1] = -p[from * 3 + 1]
    out[to * 3 + 2] = -p[from * 3 + 2]
  }
  put(CHEST, CHEST)
  put(SKULL, SKULL)
  for (let i = R_ARM; i < PARTS.length; i += 2) {
    put(i, i + 1)
    put(i + 1, i)
  }
  return out
}
/** Turns a thigh about its own length, so a bent knee falls outwards. */
const splay = (p: Pose, right: number, left: number) => {
  p[R_THIGH * 3 + 1] = -right
  p[L_THIGH * 3 + 1] = left
  return p
}
/** Other ways to end up on the back: no two bodies lie alike. */
const SPRAWL = [
  // One arm thrown up past the head, a hand on the belly, and a knee fallen open.
  splay(
    pose({
      chest: [0.03, 0.06, 0],
      head: [0.05, -0.45, 0],
      arms: [
        [-0.55, 0.75, 0.05],
        [0.35, -0.75, 0.5]
      ],
      elbows: [1.15, 1.35],
      hips: [-0.75, -0.08],
      knees: [1.25, 0.12],
      apart: 0.3,
      feet: 0.35
    }),
    0.4,
    0.15
  ),
  // Arms wide and legs apart, one knee up.
  splay(
    pose({
      chest: [0.02, -0.05, 0],
      head: [0.1, 0.5, 0.1],
      arms: [
        [-0.97, -0.12, 0.04],
        [0.93, -0.3, 0.04]
      ],
      elbows: [0.45, 0.95],
      hips: [-0.12, -0.6],
      knees: [0.2, 1.0],
      apart: 0.32,
      feet: 0.4
    }),
    0.2,
    0.3
  ),
  // Curled a little to one side, with the hands near the chest.
  splay(
    pose({
      chest: [0.25, 0.3, 0.12],
      head: [0.3, 0.3, 0.15],
      arms: [
        [-0.2, -0.7, 0.6],
        [0.6, -0.7, 0.3]
      ],
      elbows: [1.5, 1.0],
      hips: [-0.55, -0.85],
      knees: [0.9, 1.3],
      apart: 0.1,
      feet: 0.3
    }),
    -0.3,
    0.4
  )
]
/** Other ways to end up on the front. */
const SPRAWL_FRONT = [
  // One arm up by the head and the other along the side, with a leg out.
  pose({
    chest: [-0.04, 0.08, 0],
    head: [-0.08, -0.6, 0],
    arms: [
      [-0.5, 0.8, 0.2],
      [0.45, -0.85, 0.1]
    ],
    elbows: [1.0, 0.3],
    hips: [0.04, -0.06],
    knees: [0.05, 0.3],
    apart: 0.34,
    feet: 0.6
  }),
  // Both hands up near the face.
  pose({
    chest: [-0.06, 0, 0],
    head: [-0.05, 0.65, 0],
    arms: [
      [-0.75, 0.45, 0.3],
      [0.7, 0.55, 0.3]
    ],
    elbows: [1.5, 1.35],
    hips: [0.05, 0.02],
    knees: [0.25, 0.04],
    apart: 0.2,
    feet: 0.6
  })
]
const LIES = [LIE, flip(LIE), ...SPRAWL, ...SPRAWL.map(flip)]
const LIES_FRONT = [LIE_FRONT, flip(LIE_FRONT), ...SPRAWL_FRONT, ...SPRAWL_FRONT.map(flip)]

/** Arms swing out and forward when the body is knocked from under them. */
const FLAIL = pose({
  arms: [
    [-0.8, 0.05, 0.6],
    [0.75, -0.2, 0.65]
  ],
  elbows: [0.5, 0.3]
})

/** Fixed facts of one skeleton: where each part and joint sits in the rest pose. */
interface Frame {
  /** Middle of each part. */
  mid: THREE.Vector3[]
  joint: THREE.Vector3[]
  /** Direction and length of each limb. */
  dir: THREE.Vector3[]
  length: number[]
  /** Axes that each joint's limits are measured in. */
  axes: THREE.Quaternion[]
}
const frames = new WeakMap<Rest, Frame>()
function frameOf(rest: Rest) {
  const found = frames.get(rest)
  if (found) return found
  const at = (n: string) => new THREE.Vector3().fromArray(rest.pos, BONE[n] * 3)
  const f: Frame = { mid: [], joint: [], dir: [], length: [], axes: [] }
  for (const p of PARTS) {
    const from = at(p.bone)
    const dir = p.to ? at(p.to).sub(from) : new THREE.Vector3(0, 1, 0)
    const length = p.to ? dir.length() + (p.extend ?? 0) : 0
    dir.normalize()
    const mid = from.clone().addScaledVector(dir, length / 2)
    if (p.bone === 'Pelvis') mid.y += 0.04
    if (p.bone === 'Spine1') mid.y += (at('Neck').y - from.y) * 0.45
    if (p.bone === 'Head') mid.set(0, from.y + 0.095, from.z + 0.02)
    if (p.bone.includes('Foot')) mid.set(from.x * 1.12, 0.045, from.z + 0.06)
    f.mid.push(mid)
    f.joint.push(from)
    f.dir.push(dir)
    f.length.push(length)
    const axes = new THREE.Quaternion()
    if (p.bone.includes('Forearm')) {
      // The hinge of the elbow is the bone's own side axis, and it bends the other way round it.
      const x = new THREE.Vector3(0, 0, -1).applyQuaternion(Q.fromArray(rest.rot, BONE[p.bone] * 4))
      x.addScaledVector(dir, -x.dot(dir)).normalize()
      axes.setFromRotationMatrix(M.makeBasis(x, dir, new THREE.Vector3().crossVectors(x, dir)))
    }
    f.axes.push(axes)
  }
  frames.set(rest, f)
  return f
}

export interface Blow {
  /** Where it lands: head, spine, hips, or a bone's own name. */
  bone: string
  force: THREE.Vector3
  /**
   * Set when a vehicle did it: its speed in metres a second, and out as 1 or -1 for the side of its nose the person
   * stood on, measured along (-force.z, force.x). by is the vehicle's body, which the person passes over.
   */
  car?: { speed: number; out: number; by?: number }
  /** Set when a bike or an animal threw its rider: the body it leaves, or -1. The velocity carries the throw. */
  spill?: number
}

/** What knocked someone over, apart from the blow itself. */
export type Cause = Pick<Blow, 'car' | 'spill'>

/** Joint settings that the typed joint classes leave out. */
interface RawJoints {
  jointSetLimits(joint: number, axis: number, min: number, max: number): void
  jointConfigureMotorPosition(
    joint: number,
    axis: number,
    target: number,
    stiffness: number,
    damping: number
  ): void
}
const ANGLES = [RAPIER.JointAxis.AngX, RAPIER.JointAxis.AngY, RAPIER.JointAxis.AngZ] as const

/**
 * Thirteen jointed bodies that take over a person's skeleton. Muscles hold the body together while it falls: they pull
 * towards a landing pose for the side it falls on, then let go. The physics solver runs the muscles and the joint limits
 * inside every fixed step, so falls look the same at any frame rate.
 */
export class Ragdoll {
  private bodies: RAPIER.RigidBody[] = []
  private joints: RAPIER.ImpulseJoint[] = []
  private readonly frame: Frame
  private readonly last: { p: THREE.Vector3; q: THREE.Quaternion }[] = []
  /** Turn of each joint when the fall began. */
  private readonly start = new Float32Array(PARTS.length * 3)
  private readonly want = new Float32Array(PARTS.length * 3)
  private frozen = false
  private time = 0
  /** Seconds since the hips or chest met the ground, or -1. */
  private landed = -1
  private still = 0
  /** Fastest speed downward so far. */
  private plunge = 0
  /** Seconds since a hard landing, or -1. */
  private crash = -1
  /** Whether a vehicle or blast threw the body through the air. */
  private readonly thrown: boolean
  /** Fastest turn of the whole body while it flies, in radians a second. Vehicles raise it. */
  private tumble = 0
  /** Seconds until the body meets the vehicle that struck it again. It would otherwise wedge against the bumper. */
  private clear = 0
  private readonly shapes: RAPIER.Collider[] = []
  /** Which way the blow sends the person, from their own point of view: left and forward. */
  private readonly way = [0, 0]
  private readonly uneven = 0.85 + Math.random() * 0.3
  /** The side a dead body slumps to: 1 for left and -1 for right. */
  private readonly slump = Math.random() < 0.5 ? -1 : 1
  /** How this body comes to lie, on its back and on its front. */
  private readonly rest = [
    LIES[Math.floor(Math.random() * LIES.length)],
    LIES_FRONT[Math.floor(Math.random() * LIES_FRONT.length)]
  ]

  constructor(
    private readonly world: RAPIER.World,
    rig: Rig,
    matrix: THREE.Matrix4,
    private readonly scale: number,
    velocity: THREE.Vector3,
    blow?: Blow,
    /** Drops at once like a cut string, instead of fighting the fall. */
    readonly dead = false
  ) {
    const { rest } = rig
    const f = frameOf(rest)
    this.frame = f
    const turn = R.setFromRotationMatrix(matrix).clone()
    const force = blow?.force ?? DOWN
    const hit = blow ? force.length() : 0
    this.thrown = !!blow?.car || blow?.spill !== undefined || hit > 240 || velocity.length() > 7
    PARTS.forEach((p, i) => {
      const b = BONE[p.bone] * 4
      // Every body's own axes are the person's axes in the rest pose.
      const q = new THREE.Quaternion()
        .fromArray(rig.rot, b)
        .multiply(Q.fromArray(rest.rot, b).invert())
        .premultiply(turn)
      const mid = new THREE.Vector3()
        .fromArray(rig.pos, BONE[p.bone] * 3)
        .multiplyScalar(scale)
        .applyMatrix4(matrix)
        .add(A.copy(f.mid[i]).sub(f.joint[i]).multiplyScalar(scale).applyQuaternion(q))
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(mid.x, mid.y, mid.z)
          .setRotation(q)
          .setLinvel(velocity.x, velocity.y, velocity.z)
          .setLinearDamping(0.08)
          .setAngularDamping(0.6)
          .setAdditionalSolverIterations(6)
          .setCcdEnabled(i < 3)
      )
      this.shapes.push(
        world.createCollider(this.shape(i).setMass(p.mass).setCollisionGroups(GROUP.ragdoll), body)
      )
      this.bodies.push(body)
      this.last.push({ p: mid.clone(), q: q.clone() })
      if (p.parent < 0) return
      const a1 = f.joint[i].clone().sub(f.mid[p.parent]).multiplyScalar(scale)
      const a2 = f.joint[i].clone().sub(f.mid[i]).multiplyScalar(scale)
      const joint = world.createImpulseJoint(
        RAPIER.JointData.spherical(a1, a2),
        this.bodies[p.parent],
        body,
        true
      )
      joint.setFrameX1(f.axes[i])
      joint.setFrameX2(f.axes[i])
      joint.setContactsEnabled(false)
      this.joints.push(joint)
      this.turnOf(i, this.start, i * 3)
    })
    this.strike(velocity, force, hit, blow?.bone ?? 'spine', turn, blow)
    this.update(0)
  }

  private shape(i: number) {
    const p = PARTS[i]
    const s = this.scale
    const r = p.radius * s
    const c = RAPIER.ColliderDesc
    if (i === PELVIS) return c.roundCuboid(0.095 * s, 0.05 * s, 0.05 * s, r).setFriction(0.7)
    if (i === CHEST) return c.roundCuboid(0.115 * s, 0.12 * s, 0.05 * s, r).setFriction(0.7)
    if (i === SKULL) return c.ball(r).setFriction(0.7)
    if (!p.to) return c.roundCuboid(0.022 * s, 0.015 * s, 0.1 * s, r).setFriction(1.1)
    return c
      .capsule(Math.max(0.01, (this.frame.length[i] / 2) * s - r), r)
      .setRotation(Q.setFromUnitVectors(A.set(0, 1, 0), this.frame.dir[i]))
      .setFriction(i >= R_CALF ? 0.9 : 0.6)
  }

  /**
   * Turns a blow into movement of the whole body. A punch topples: the feet stay, and the speed grows with height.
   * Vehicles and blasts throw every part at one speed, with a slow turn.
   */
  private strike(
    velocity: THREE.Vector3,
    force: THREE.Vector3,
    hit: number,
    bone: string,
    turn: THREE.Quaternion,
    blow?: Blow
  ) {
    const car = blow?.car
    const flat = Math.hypot(force.x, force.z)
    const head = /head|neck/i.test(bone)
    let [dx, dz] = [0, 0]
    if (flat > 1) [dx, dz] = [force.x / flat, force.z / flat]
    else {
      // Someone who only falls pitches the way they were going, or the way they face.
      const run = Math.hypot(velocity.x, velocity.z)
      if (run > 0.3) [dx, dz] = [velocity.x / run, velocity.z / run]
      else {
        A.set(0, 0, 1).applyQuaternion(turn)
        ;[dx, dz] = [A.x, A.z]
      }
    }
    A.set(dx, 0, dz).applyQuaternion(Q.copy(turn).invert())
    this.way[0] = A.x
    this.way[1] = A.z
    let feet = Number.POSITIVE_INFINITY
    let middle = 0
    this.bodies.forEach((b, i) => {
      const y = b.translation().y
      feet = Math.min(feet, y)
      middle += (y * PARTS[i].mass) / MASS
    })
    const tall = Math.max(0.5, middle - feet)
    const along = velocity.x * dx + velocity.z * dz
    // Speed gained in metres a second.
    let speed: number
    let rise = 0
    // Speed to the side, along (-dz, dx).
    let aside = 0
    // Radians a second, tipping the head the way of the blow.
    let spin: number
    if (flat <= 1) {
      speed = 0
      // Someone who already lies flat in the air, as in a dive, only drops.
      const upright = this.bodies[CHEST].translation().y - this.bodies[PELVIS].translation().y
      spin = 2 * clamp(upright / 0.25, 0, 1)
    } else if (car) {
      // A slow bumper sweeps the legs and the body drops beside the car. A fast one sends it up and over the roof.
      const k = smooth(5.5, 19.5, car.speed)
      speed = car.speed * (1.12 - 0.42 * k) - along
      // Height grows with the square of this, so 45 km/h stays low and 70 km/h goes over the roof.
      rise = 1 + 0.6 * k + 3.6 * k ** 3
      aside = (2.2 - 1.2 * k) * car.out
      spin = -2 - 3 * k * k
      this.tumble = -spin
      if (k > 0.05 && car.by !== undefined) this.pass(car.by, 0.85)
    } else if (blow?.spill !== undefined) {
      // Head first over the bars or the shoulder, with the speed they already had.
      speed = 0
      rise = Math.max(0, clamp(1.1 + 0.12 * along, 1.1, 2.6) - velocity.y)
      spin = 2.4 + 0.08 * Math.min(12, along)
      this.tumble = spin
      if (blow.spill >= 0) this.pass(blow.spill, 0.6)
    } else if (this.thrown) {
      speed = clamp(Math.max(hit / 130, along) - along, 0, 8)
      rise = Math.min(
        3.2,
        0.7 + 0.16 * Math.max(speed, along) + (Math.max(0, force.y) / Math.max(1, hit)) * 1.4
      )
      // Bumpers take the legs, so the head lags. Blasts push all of the body.
      spin = force.y / Math.max(1, hit) > 0.45 ? 0.8 : -1.6 - Math.random() * 0.7
    } else {
      speed = Math.min(1.5, (hit * (flat / Math.max(1, hit))) / 85) * (this.dead ? 0.5 : 1)
      spin = speed / tall
      if (/hips|pelvis|thigh|calf/i.test(bone)) spin *= 0.4
      if (head) spin *= 1.15
    }
    const yaw = (Math.random() - 0.5) * (this.thrown ? 1.6 : this.dead ? 1.4 : 0.7)
    // Tips from up towards the blow's direction.
    // A dead body also keels over to one side.
    A.set(1, 0, 0).applyQuaternion(turn)
    const keel = this.dead ? 0.7 * this.slump : 0
    const wx = dz * spin + A.z * keel
    const wz = -dx * spin - A.x * keel
    const mx = this.bodies[PELVIS].translation().x
    const mz = this.bodies[PELVIS].translation().z
    this.bodies.forEach((b, i) => {
      const p = b.translation()
      const x = p.x - mx
      const y = p.y - middle
      const z = p.z - mz
      B.set(
        velocity.x + dx * speed - dz * aside + yaw * z - wz * y,
        velocity.y + rise + wz * x - wx * z,
        velocity.z + dz * speed + dx * aside + wx * y - yaw * x
      )
      b.setLinvel(B, true)
      b.setAngvel(C.set(wx, yaw, wz), true)
      // The struck part leads, and the rest follow through the joints.
      if (!this.thrown && i === SKULL && head) b.setAngvel(C.set(wx * 3, yaw * 3, wz * 3), true)
    })
  }

  /** Lets the body through one vehicle for some seconds. It still meets every other one. */
  private pass(by: number, seconds: number) {
    this.clear = seconds
    for (const b of this.bodies) PASSING.set(b.handle, by)
    for (const c of this.shapes) c.setActiveHooks(RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS)
  }

  private meet() {
    for (const b of this.bodies) PASSING.delete(b.handle)
  }

  /** Writes how far a joint has turned from rest, about its own axes. */
  private turnOf(i: number, out: Float32Array, at: number) {
    const f = this.frame.axes[i]
    Q.copy(this.bodies[PARTS[i].parent].rotation() as THREE.Quaternion)
      .multiply(f)
      .invert()
      .multiply(S.copy(this.bodies[i].rotation() as THREE.Quaternion))
      .multiply(f)
    const s = Q.w < 0 ? -2 : 2
    out[at] = s * Math.asin(clamp(Q.x, -1, 1))
    out[at + 1] = s * Math.asin(clamp(Q.y, -1, 1))
    out[at + 2] = s * Math.asin(clamp(Q.z, -1, 1))
  }

  /** Moves the muscles through the fall. Call it once per frame. */
  update(dt: number) {
    if (this.frozen) return
    this.time += dt
    const { time, want, start, bodies } = this
    if (this.clear > 0 && time >= this.clear) {
      this.clear = 0
      this.meet()
    }
    if (this.asleep(dt)) return
    if (this.landed < 0) {
      if (this.touching()) this.landed = 0
    } else this.landed += dt
    this.absorb(dt)
    this.steady()
    for (const i of HINGES) this.unbend(i)

    // Which way is down for the chest: left and forward.
    A.copy(DOWN).applyQuaternion(Q.copy(bodies[CHEST].rotation() as THREE.Quaternion).invert())
    const trust = smooth(0.1, 0.5, Math.hypot(A.x, A.z))
    const left = this.way[0] * (1 - trust) + A.x * trust
    const front = this.way[1] * (1 - trust) + A.z * trust
    const sum = Math.abs(left) + Math.abs(front) || 1
    const brace = front < 0 ? BRACE.back : BRACE.front
    const side = left > 0 ? BRACE.left : BRACE.right
    const s = Math.abs(left) / sum

    // Nobody balances on their seat or knees. A push on the chest lays them down, unless a wall holds it.
    Q.copy(bodies[PELVIS].rotation() as THREE.Quaternion)
    const upright = this.landed < 0 ? 0 : B.set(0, 1, 0).applyQuaternion(Q).y
    if (dt > 0 && upright > 0.35 && this.landed > 0.05 && this.landed < 1.6) {
      // Shins behind the hips mean kneeling, which tips forward. Legs in front tip backward.
      const hip = bodies[PELVIS].translation()
      const [r, l] = [bodies[R_CALF].translation(), bodies[L_CALF].translation()]
      C.set(0, 0, 1).applyQuaternion(Q)
      const ahead = ((r.x + l.x) / 2 - hip.x) * C.x + ((r.z + l.z) / 2 - hip.z) * C.z
      C.setY(-0.1)
        .normalize()
        .multiplyScalar((ahead > 0.05 ? -1 : 1) * PARTS[CHEST].mass * 9 * dt)
      bodies[CHEST].applyImpulse(C, true)
    }

    // Muscles answer after a moment, then relax once the body is down.
    const react = this.dead ? smooth(0, 0.12, time) : smooth(0.04, 0.3, time)
    const down = this.landed < 0 ? 0 : smooth(0.05, this.dead ? 0.35 : 0.6, this.landed)
    const tired = this.dead ? smooth(0.2, 0.55, time) : smooth(1.3, 2.4, time)
    const loose = Math.max(down, tired)
    const lie = this.rest[A.z > 0 ? 1 : 0]
    const flail = this.dead ? 0 : smooth(0.02, 0.14, time) * (1 - smooth(0.22, 0.42, time))
    for (let k = 0; k < want.length; k++) {
      let goal = this.dead ? CRUMPLE[k] : brace[k] * (1 - s) + side[k] * s
      if (k >= R_ARM * 3 && k < R_THIGH * 3) goal += (FLAIL[k] - goal) * flail
      const bent = start[k] * (1 - react) + goal * react
      want[k] = bent * (1 - loose) + lie[k] * loose
    }
    if (this.dead) {
      // Limp knees roll to one side instead of standing up.
      for (const i of [R_THIGH, L_THIGH]) want[i * 3 + 1] += 0.4 * this.slump * loose
      want[CHEST * 3 + 1] += 0.3 * this.slump * react
      want[CHEST * 3 + 2] -= 0.2 * this.slump * react
    }
    const raw = (this.joints[0] as unknown as { rawSet: RawJoints }).rawSet
    const ease = smooth(0, 0.35, time)
    for (let i = 1; i < PARTS.length; i++) {
      const p = PARTS[i]
      const joint = this.joints[i - 1].handle
      const leg = i >= R_THIGH
      let power = p.tone * (this.dead ? (leg ? 70 : 9) : 170)
      // Knees give way first.
      if (leg && !this.dead) power *= (1 - 0.55 * react) * (i % 2 ? this.uneven : 2 - this.uneven)
      // Legs fold under a hard landing.
      if (leg && this.crash >= 0) power *= 0.1
      // Legs keep pulling until they lie flat, or people would come to rest on their knees.
      const flatten = leg
        ? 24 + 70 * (1 - smooth(0.3, 0.7, upright)) * (1 - smooth(0.9, 1.5, this.landed)) * down
        : 12
      power = power * (1 - loose) + flatten * loose
      const drag = (leg ? 1.5 : 1.1) * Math.sqrt(power) + 1 + (leg ? 5 : 1.5) * down
      for (let k = 0; k < 3; k++) {
        const o = i * 3 + k
        raw.jointConfigureMotorPosition(joint, ANGLES[k], want[o], power, drag)
        // A pose outside the limits is let back in slowly instead of snapping.
        if (time - dt < 0.4)
          raw.jointSetLimits(
            joint,
            ANGLES[k],
            Math.min(p.min[k], start[o] * (1 - ease) + p.min[k] * ease),
            Math.max(p.max[k], start[o] * (1 - ease) + p.max[k] * ease)
          )
      }
    }
  }

  /** Whether the hips, chest, or head rest on something. */
  private touching() {
    if (this.time < 0.12) return false
    let hit = false
    for (const i of [PELVIS, CHEST, SKULL]) {
      const own = this.bodies[i].collider(0)
      // The world lists pairs that are only close, so ask for real contact points.
      this.world.contactPairsWith(own, other => {
        this.world.contactPair(own, other, m => {
          for (let k = 0; k < m.numContacts(); k++) if (m.contactDist(k) < 0.01) hit = true
        })
      })
      if (hit) return true
    }
    return false
  }

  /** Takes the spring out of a hard landing. Joints squeezed past their stops would throw the body back up. */
  private absorb(dt: number) {
    const fall = -this.bodies[PELVIS].linvel().y
    this.plunge = Math.max(this.plunge, fall)
    if (this.crash >= 0) this.crash += dt
    else if (this.plunge > 4.5 && fall < this.plunge * 0.4) this.crash = 0
    if (this.crash < 0 || this.crash > 0.6) return
    for (const b of this.bodies) {
      const v = b.linvel()
      if (v.y > 0.3) b.setLinvel({ x: v.x, y: 0.3, z: v.z }, true)
      const w = b.angvel()
      const spin = Math.hypot(w.x, w.y, w.z)
      if (spin > 5)
        b.setAngvel({ x: (w.x / spin) * 5, y: (w.y / spin) * 5, z: (w.z / spin) * 5 }, true)
    }
  }

  /** Stops somersaults. No fall turns the whole body faster than about half a turn a second. */
  private steady() {
    const { bodies } = this
    A.set(0, 0, 0)
    B.set(0, 0, 0)
    bodies.forEach((b, i) => {
      A.addScaledVector(b.translation() as THREE.Vector3, PARTS[i].mass / MASS)
      B.addScaledVector(b.linvel() as THREE.Vector3, PARTS[i].mass / MASS)
    })
    // Angular momentum over a rough inertia gives the turn of the body as a whole.
    let inertia = 0
    let lx = 0
    let ly = 0
    let lz = 0
    for (let i = 0; i < bodies.length; i++) {
      const p = bodies[i].translation()
      const v = bodies[i].linvel()
      const m = PARTS[i].mass
      const [x, y, z] = [p.x - A.x, p.y - A.y, p.z - A.z]
      const [vx, vy, vz] = [v.x - B.x, v.y - B.y, v.z - B.z]
      lx += m * (y * vz - z * vy)
      ly += m * (z * vx - x * vz)
      lz += m * (x * vy - y * vx)
      inertia += m * (x * x + y * y + z * z)
    }
    C.set(lx, ly, lz).divideScalar(inertia || 1)
    const spin = C.length()
    const most = this.landed < 0 ? Math.max(this.tumble, this.time < 0.5 ? 3 : 1.8) : 2.2
    if (spin <= most) return
    C.multiplyScalar(most / spin - 1)
    for (const b of bodies) {
      const p = b.translation()
      const v = b.linvel()
      const w = b.angvel()
      const [x, y, z] = [p.x - A.x, p.y - A.y, p.z - A.z]
      b.setLinvel(
        { x: v.x + C.y * z - C.z * y, y: v.y + C.z * x - C.x * z, z: v.z + C.x * y - C.y * x },
        true
      )
      b.setAngvel({ x: w.x + C.x, y: w.y + C.y, z: w.z + C.z }, true)
    }
  }

  /** Puts an elbow or knee back when a crash forced it past its stop, because the solver would hold it there. */
  private unbend(i: number) {
    const p = PARTS[i]
    const f = this.frame.axes[i]
    const up = this.bodies[p.parent]
    const body = this.bodies[i]
    R.copy(up.rotation() as THREE.Quaternion).multiply(f)
    Q.copy(R)
      .invert()
      .multiply(S.copy(body.rotation() as THREE.Quaternion))
      .multiply(f)
    let bend = 2 * Math.atan2(Q.x, Q.w)
    if (bend > Math.PI) bend -= Math.PI * 2
    if (bend < -Math.PI) bend += Math.PI * 2
    const [min, max] = [Math.min(p.min[0], this.start[i * 3]), p.max[0]]
    if (bend > min - 0.45 && bend < max + 0.85) return
    // Far below zero means the joint folded all the way round.
    const to = bend < -1.5 || bend > max ? max : min
    S.setFromAxisAngle(A.set(1, 0, 0), to)
      .premultiply(R)
      .multiply(Q.copy(f).invert())
    const { joint, mid } = this.frame
    A.copy(joint[i]).sub(mid[p.parent]).multiplyScalar(this.scale)
    A.applyQuaternion(Q.copy(up.rotation() as THREE.Quaternion)).add(
      up.translation() as THREE.Vector3
    )
    A.sub(B.copy(joint[i]).sub(mid[i]).multiplyScalar(this.scale).applyQuaternion(S))
    body.setRotation(S, true)
    body.setTranslation(A, true)
    body.setAngvel(up.angvel(), true)
  }

  /** Brings a slow body to rest and leaves it asleep until something moves it. */
  private asleep(dt: number) {
    if (this.landed < 0.25) return false
    let fast = 0
    for (const b of this.bodies) {
      const v = b.linvel()
      const w = b.angvel()
      fast = Math.max(fast, Math.hypot(v.x, v.y, v.z), Math.hypot(w.x, w.y, w.z) * 0.12)
    }
    if (this.still < 0) {
      // Something heavy hit the sleeping body.
      if (fast < 0.5) return true
      this.still = 0
      this.landed = 0.3
      for (const b of this.bodies) this.calm(b, 0)
    }
    const calm = smooth(0.35, 1.3, this.landed) * (1 - smooth(0.8, 2.5, fast))
    for (const b of this.bodies) this.calm(b, calm)
    // The longer someone lies there, the less of a twitch is allowed.
    const least = 0.12 + 0.5 * smooth(0.7, 1.4, this.landed) + 0.8 * smooth(1.8, 3, this.landed)
    this.still = fast < least ? this.still + dt : 0
    if (this.still < 0.12) return false
    for (const b of this.bodies) b.sleep()
    this.still = -1
    return true
  }

  private calm(b: RAPIER.RigidBody, k: number) {
    b.setLinearDamping(0.08 + 3 * k)
    b.setAngularDamping(0.6 + 9 * k)
  }

  /** Copies body rotations into a rig, relative to a root matrix. */
  write(rig: Rig, matrix: THREE.Matrix4, scale: number) {
    const { rest } = rig
    if (!this.frozen)
      this.bodies.forEach((b, i) => {
        this.last[i].p.copy(b.translation() as THREE.Vector3)
        this.last[i].q.copy(b.rotation() as THREE.Quaternion)
      })
    I.setFromRotationMatrix(matrix).invert()
    this.hips(A).applyMatrix4(M.copy(matrix).invert()).divideScalar(scale)
    rig.hips[0] = A.x
    rig.hips[1] = A.y
    rig.hips[2] = A.z
    // World rotations for the bones that own a body, then the rest follow their parents.
    PARTS.forEach((p, i) => {
      const b = BONE[p.bone]
      Q.copy(I)
        .multiply(this.last[i].q)
        .multiply(R.fromArray(rest.rot, b * 4))
        .toArray(rig.rot, b * 4)
      OWN[b] = 1
    })
    for (let b = 0; b < NB; b++) {
      if (OWN[b]) rig.relocal(b)
      // Parents come first, so a bone without a body is placed before its children read it.
      else rig.fk(b, b + 1)
    }
    rig.fk()
  }

  /** World position of the hip joint. */
  hips(out: THREE.Vector3) {
    const { p, q } = this.last[PELVIS]
    return out
      .copy(this.frame.joint[PELVIS])
      .sub(this.frame.mid[PELVIS])
      .multiplyScalar(this.scale)
      .applyQuaternion(q)
      .add(p)
  }

  /** Height of solid ground under the hips. */
  floor() {
    const p = this.last[PELVIS].p
    const hit = this.world.castRay(
      new RAPIER.Ray({ x: p.x, y: p.y + 0.4, z: p.z }, { x: 0, y: -1, z: 0 }),
      3,
      true,
      undefined,
      GROUP.rayWorld
    )
    return hit ? p.y + 0.4 - hit.timeOfImpact : null
  }

  /** Whether the body has come down and nearly stopped. */
  get resting() {
    if (this.frozen || this.still < 0) return true
    const v = this.bodies[PELVIS].linvel()
    const fast = Math.hypot(v.x, v.y, v.z)
    // A body caught against a wheel never lies quite still, so it counts as down after a moment.
    return (this.landed > 0.25 && fast < 0.9) || (this.time > 1.8 && fast < 2.5)
  }

  /** Whether the body lies on its back rather than on its front. */
  get faceUp() {
    return B.set(0, 0, 1).applyQuaternion(this.last[CHEST].q).y > 0
  }

  /** Heading to get up in. From the front people rise towards the head, and from the back towards the feet. */
  heading() {
    const d = A.copy(this.last[SKULL].p).sub(this.last[PELVIS].p)
    const s = this.faceUp ? -1 : 1
    return Math.atan2(d.x * s, d.z * s)
  }

  /** Stops simulating but keeps the pose. */
  freeze() {
    if (this.frozen) return
    this.bodies.forEach((b, i) => {
      this.last[i].p.copy(b.translation() as THREE.Vector3)
      this.last[i].q.copy(b.rotation() as THREE.Quaternion)
    })
    this.drop()
  }

  private drop() {
    this.frozen = true
    this.meet()
    for (const b of this.bodies) this.world.removeRigidBody(b)
    this.bodies = []
    this.joints = []
  }

  remove() {
    if (!this.frozen) this.drop()
  }
}

const OWN = new Uint8Array(NB)
