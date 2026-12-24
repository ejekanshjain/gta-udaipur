import * as THREE from 'three'
import { qaxis, qmul, type Rig } from './rig'
import { BONE, NB } from './skeleton'

type Spot = readonly [x: number, y: number, z: number]

/** Where a rider's limbs rest on one kind of animal, in metres from the seat. +x is the animal's left and +z its head. */
export interface Saddle {
  /** Ankle and knee direction of the left leg. The right leg mirrors them. */
  foot: Spot
  knee: Spot
  /** Left hand on a rope, hump, or saddle. The right hand mirrors it. */
  hand: Spot
  /** Forward lean of the back in radians. */
  lean: number
  /** Turns the toes out and down. */
  toe: readonly [out: number, down: number]
}

/** Hips x y z, yaw, lean of the hips, bend of the back, feet, knee directions, hands. */
const SIZE = 24
const [HIP, YAW, LEAN, BEND, FOOT, KNEE, HAND] = [0, 3, 4, 5, 6, 12, 18]
type Frame = Float32Array

/** One step of the vault: its time from 0 to 1, then the pose. h is how high the seat is above the ground. */
type Key = [t: number, pose: (h: number, seat: Frame) => number[]]

const GROUND = 0.09
/** Onto the back from the animal's left: hands on, crouch, spring, leg over the rump, and down. */
const VAULT: Key[] = [
  [
    0,
    h => [
      0.68,
      0.92 - h,
      0.02,
      -1.35,
      0.04,
      0.1,
      0.72,
      GROUND - h,
      0.16,
      0.7,
      GROUND - h,
      -0.1,
      -1,
      0,
      0.3,
      -1,
      0,
      -0.1,
      0.1,
      0.1,
      0.34,
      0.12,
      0.07,
      -0.14
    ]
  ],
  [
    0.2,
    h => [
      0.76,
      0.68 - h,
      0.02,
      -1.35,
      0.4,
      0.3,
      0.72,
      GROUND - h,
      0.16,
      0.7,
      GROUND - h,
      -0.1,
      -1,
      0,
      0.4,
      -1,
      0,
      -0.2,
      0.08,
      0.1,
      0.34,
      0.1,
      0.07,
      -0.14
    ]
  ],
  [
    0.42,
    h => [
      0.52,
      Math.max(-0.02, 0.98 - h),
      0,
      -1.2,
      0.6,
      0.2,
      0.66,
      Math.max(-0.82, -h + 0.16),
      0.1,
      0.68,
      Math.max(-0.74, -h + 0.22),
      -0.16,
      -0.8,
      0,
      0.6,
      -0.8,
      0,
      0.3,
      0.02,
      0.06,
      0.34,
      0.05,
      0.05,
      -0.1
    ]
  ],
  [
    0.62,
    () => [
      0.26, 0.3, 0.02, -0.72, 0.85, 0.25, 0.5, -0.46, 0.02, 0.34, 0.3, -0.72, 0.5, 0, 1, -0.4, 1,
      0.2, 0.05, 0.08, 0.34, -0.1, 0.06, 0.12
    ]
  ],
  [
    0.78,
    () => [
      0.05, 0.27, 0.02, -0.2, 0.6, 0.2, 0.44, -0.42, 0.06, -0.4, 0.14, -0.42, 0.6, 0.3, 1, -1, 0.5,
      0.6, 0.08, 0.09, 0.34, -0.1, 0.08, 0.3
    ]
  ],
  [1, (_, seat) => [...seat]]
]

const clamp = THREE.MathUtils.clamp
const ease = (t: number) => t * t * (3 - 2 * t)
/** Speed at a key between two slopes. It never overshoots, so a planted foot stays on the ground. */
const slope = (a: number, b: number) =>
  a * b <= 0
    ? 0
    : Math.sign(a) * Math.min(Math.abs(a + b) / 2, 3 * Math.min(Math.abs(a), Math.abs(b)))
const F = new Float32Array(SIZE)
const Q = [0, 0, 0, 1]
const R = [0, 0, 0, 1]
const V = new THREE.Vector3()
const W = new THREE.Vector3()
const TQ = new THREE.Quaternion()
const PQ = new THREE.Quaternion()
const SPINE = [BONE.Spine, BONE.Spine1, BONE.Spine2]
const FLEX = [0.4, 0.35, 0.25]

/**
 * Poses a person on an animal's back. The person's root is the seat, turned with the animal's spine.
 * Give it to `Person.ride`. `mount` and `dismount` play the climb, and the back and hips absorb the gait on their own.
 */
export class Mounted {
  /** Leans the rider asks for: forward in a gallop, and sideways when losing balance. */
  forward = 0
  sideways = 0
  /** How wildly the back throws the rider, from 0 to 1. The body whips against it. */
  rough = 0
  /** Overrides the right hand while it aims a gun, from the seat. */
  aim: THREE.Vector3 | null = null
  /** Seconds the climb takes. */
  time = 1.15
  private phase: 'up' | 'sit' | 'down' | 'gone' = 'sit'
  private t = 0
  private side = 1
  private keys: { t: number; pose: Frame }[] = []
  private readonly rest = new Float32Array(SIZE)
  /** The torso as a damped weight above the hips: angles in the world and their speeds. */
  private readonly torso = [0, 0, 0, 0]
  /** How far the seat has thrown the hips up, and the speed. */
  private readonly hop = [0, 0]
  private lastY = Number.NaN
  private lastV = 0
  /** The pose to blend away from, with the hips in the world. */
  private readonly was = {
    left: 0,
    time: 0.22,
    local: new Float32Array(NB * 4),
    at: new THREE.Vector3(),
    turn: new THREE.Quaternion()
  }

  constructor(readonly saddle: Saddle) {
    const { foot: f, knee: k, hand: h } = saddle
    this.rest.set([
      0,
      0.1,
      0,
      0,
      0,
      0,
      ...f,
      -f[0],
      f[1],
      f[2],
      ...k,
      -k[0],
      k[1],
      k[2],
      ...h,
      -h[0],
      h[1],
      h[2]
    ])
  }

  /** Starts the climb. side is 1 from the animal's left and -1 from its right, and height is the seat above the ground. */
  mount(side: number, height: number, time = 1.15) {
    this.plan(side, height, time)
    this.phase = 'up'
  }

  dismount(side: number, height: number, time = 0.95) {
    this.plan(side, height, time)
    this.phase = 'down'
  }

  private plan(side: number, height: number, time: number) {
    this.side = side
    this.time = time
    this.t = 0
    this.keys = VAULT.map(([t, pose]) => ({ t, pose: Float32Array.from(pose(height, this.rest)) }))
  }

  /** Lets go, and blends into whatever the person does next. */
  leave() {
    this.phase = 'gone'
  }

  /** From 0 to 1 while climbing, then 1. */
  get progress() {
    return this.phase === 'sit' ? 1 : Math.min(1, this.t / this.time)
  }

  get gone() {
    return this.phase === 'gone' && this.was.left <= 0
  }

  /** Remembers the pose on screen to blend from. Call it before the root moves to the seat or back to the ground. */
  hold(rig: Rig, root: THREE.Object3D, scale: number) {
    const { was } = this
    was.left = was.time
    was.local.set(rig.local)
    was.at.set(rig.hips[0], rig.hips[1], rig.hips[2]).multiplyScalar(scale)
    was.at.applyQuaternion(root.quaternion).add(root.position)
    was.turn.set(rig.local[0], rig.local[1], rig.local[2], rig.local[3])
    was.turn.premultiply(root.quaternion)
  }

  /** Fills F with the climb at time t, mirrored for the right side. */
  private climb(t: number) {
    const { keys: k } = this
    let i = 0
    while (i < k.length - 2 && t > k[i + 1].t) i++
    const a = k[Math.max(0, i - 1)]
    const b = k[i]
    const c = k[i + 1]
    const d = k[Math.min(k.length - 1, i + 2)]
    const span = c.t - b.t
    const u = clamp((t - b.t) / span, 0, 1)
    // Speeds at the keys come from their neighbours, so the body never stops on the way.
    const u2 = u * u
    const u3 = u2 * u
    for (let j = 0; j < SIZE; j++) {
      const now = (c.pose[j] - b.pose[j]) / span
      const m0 = i ? slope((b.pose[j] - a.pose[j]) / (b.t - a.t), now) * span : 0
      const m1 = i < k.length - 2 ? slope(now, (d.pose[j] - c.pose[j]) / (d.t - c.t)) * span : 0
      F[j] =
        (2 * u3 - 3 * u2 + 1) * b.pose[j] +
        (u3 - 2 * u2 + u) * m0 +
        (3 * u2 - 2 * u3) * c.pose[j] +
        (u3 - u2) * m1
    }
    if (this.side > 0) return
    F[HIP] *= -1
    F[YAW] *= -1
    for (const at of [FOOT, KNEE, HAND])
      for (let j = 0; j < 3; j++) {
        const s = j ? 1 : -1
        const l = F[at + j]
        F[at + j] = F[at + 3 + j] * s
        F[at + 3 + j] = l * s
      }
  }

  /** Runs the springs of the torso and hips. sat is how much of the rider's weight is in the seat. */
  private balance(dt: number, root: THREE.Object3D) {
    const { torso: t, hop } = this
    // The seat's own tilt, read from where its up and forward axes point.
    V.set(0, 0, 1).applyQuaternion(root.quaternion)
    const pitch = -Math.asin(clamp(V.y, -1, 1))
    V.set(1, 0, 0).applyQuaternion(root.quaternion)
    const roll = Math.asin(clamp(V.y, -1, 1))
    const steps = Math.max(1, Math.ceil(dt / 0.012))
    const h = Math.min(dt, 0.1) / steps
    if (Number.isNaN(this.lastY) || Math.abs(root.position.y - this.lastY) > 0.6) {
      this.lastY = root.position.y
      this.lastV = 0
      t[0] = pitch
      t[1] = roll
    }
    const v = dt > 0 ? (root.position.y - this.lastY) / dt : 0
    const push = dt > 0 ? clamp((v - this.lastV) / dt, -25, 25) : 0
    this.lastY = root.position.y
    this.lastV = v
    for (let i = 0; i < steps; i++) {
      // The back follows a third of the tilt and keeps the head over the hips.
      t[2] += ((pitch * (0.3 - this.rough * 1.3) + this.forward - t[0]) * 70 - t[2] * 7.5) * h
      t[3] += ((roll * 0.25 + this.sideways - t[1]) * 70 - t[3] * 9.5) * h
      t[0] += t[2] * h
      t[1] += t[3] * h
      hop[1] += (-hop[0] * 260 - hop[1] * 20 - push * 0.5) * h
      hop[0] = clamp(hop[0] + hop[1] * h, -0.025, 0.09 + this.rough * 0.07)
    }
    return { pitch, roll }
  }

  /** Poses the rig. Returns false when the rider is on the ground and the usual animation should show. */
  apply(rig: Rig, dt: number, root: THREE.Object3D, scale: number) {
    const { was, saddle } = this
    was.left = Math.max(0, was.left - dt)
    if (this.phase === 'gone') {
      this.fade(rig, root, scale)
      return false
    }
    this.t += dt
    const k = Math.min(1, this.t / this.time)
    const sat =
      this.phase === 'sit'
        ? 1
        : ease(clamp(((this.phase === 'up' ? k : 1 - k) - 0.75) / 0.25, 0, 1))
    if (this.phase === 'sit') F.set(this.rest)
    else {
      this.climb(this.phase === 'up' ? k : 1 - k)
      if (this.phase === 'up' && k >= 1) {
        this.phase = 'sit'
        // The weight drops into the seat.
        this.hop[1] = -0.5
      }
    }
    const tilt = this.balance(dt, root)
    const { rest } = rig
    const s = 1 / scale
    rig.local.set(rest.local)
    const lean = saddle.lean * sat + (this.torso[0] - tilt.pitch) * sat
    const side = (this.torso[1] - tilt.roll) * sat
    rig.hips[0] = (F[HIP] - side * 0.05) * s
    rig.hips[1] = (F[HIP + 1] + this.hop[0] * sat) * s
    rig.hips[2] = (F[HIP + 2] - lean * 0.06) * s
    rig.fk()
    // Hips first, then the back in three parts, then the head back to level.
    qaxis(Q, 0, 1, 0, F[YAW])
    qaxis(R, 1, 0, 0, F[LEAN] + lean * 0.35)
    qmul(Q, 0, Q, 0, R, 0)
    rig.turn(BONE.Pelvis, Q, 1, NB)
    const bend = F[BEND] + lean * 0.65
    const c = Math.cos(F[YAW])
    const n = Math.sin(F[YAW])
    for (let i = 0; i < 3; i++) {
      qaxis(Q, c, 0, -n, bend * FLEX[i])
      qaxis(R, n, 0, c, side * FLEX[i])
      qmul(Q, 0, R, 0, Q, 0)
      rig.turn(SPINE[i], Q, 1, NB)
    }
    qaxis(Q, c, 0, -n, -(F[LEAN] + bend + tilt.pitch * 0.4) * 0.75)
    rig.turn(BONE.Neck, Q, 1, BONE.L_Clavicle)
    qaxis(Q, n, 0, c, -side * 0.6)
    rig.turn(BONE.Neck, Q, 1, BONE.L_Clavicle)
    this.limbs(rig, s, sat, c, n)
    if (was.left > 0) this.fade(rig, root, scale)
    return true
  }

  private limbs(rig: Rig, s: number, sat: number, c: number, n: number) {
    const { saddle } = this
    for (let i = 0; i < 2; i++) {
      const L = i === 0
      const x = L ? 1 : -1
      const f = FOOT + i * 3
      const k = KNEE + i * 3
      rig.reach(
        L ? BONE.L_Thigh : BONE.R_Thigh,
        F[f] * s,
        F[f + 1] * s,
        F[f + 2] * s,
        F[k],
        F[k + 1],
        F[k + 2]
      )
      const foot = L ? BONE.L_Foot : BONE.R_Foot
      for (let j = 0; j < 4; j++) rig.rot[foot * 4 + j] = rig.rest.rot[foot * 4 + j]
      rig.relocal(foot)
      rig.fk(foot, foot + 2)
      // Soles stay flat on the ground, and toes trail in the air.
      const up = clamp((F[f + 1] - this.keys0(f)) * 2, 0, 1) * (1 - sat)
      qaxis(Q, 0, 1, 0, F[YAW] + saddle.toe[0] * x * sat)
      qaxis(R, 1, 0, 0, saddle.toe[1] * sat + up * 0.7)
      qmul(Q, 0, Q, 0, R, 0)
      rig.turn(foot, Q, 1, foot + 2)
      const h = HAND + i * 3
      const arm = L ? BONE.L_UpperArm : BONE.R_UpperArm
      const aim = !L && this.aim && sat === 1 ? this.aim : null
      const hx = aim ? aim.x : F[h]
      const hy = aim ? aim.y : F[h + 1]
      const hz = aim ? aim.z : F[h + 2]
      rig.reach(
        arm,
        hx * s,
        (hy + (aim ? 0 : 0.03)) * s,
        (hz - (aim ? 0 : 0.05)) * s,
        x * 0.8 * c + 0.2 * n,
        -1,
        -x * 0.8 * n - 0.2 * c
      )
      if (aim) {
        const p = arm * 3
        V.set(hx * s - rig.pos[p], hy * s - rig.pos[p + 1], hz * s - rig.pos[p + 2])
        DIR[0] = V.x
        DIR[1] = V.y
        DIR[2] = V.z
        PALM[0] = 0.9
        PALM[1] = -0.3
      } else {
        DIR[0] = -x * 0.3 * c + n * 0.9
        DIR[1] = -0.35
        DIR[2] = x * 0.3 * n + c * 0.9
        PALM[0] = -x * 0.35 * sat
        PALM[1] = -1
      }
      PALM[2] = 0
      rig.aimHand(L ? 'L' : 'R', DIR, PALM)
    }
  }

  /** Height of a foot on the ground at the start of the climb. */
  private keys0(f: number) {
    return this.keys.length ? this.keys[0].pose[f + 1] : 0
  }

  /** Blends the remembered pose over the current one. */
  private fade(rig: Rig, root: THREE.Object3D, scale: number) {
    const { was } = this
    if (was.left <= 0) return
    const w = ease(was.left / was.time)
    const { local, hips } = rig
    PQ.copy(root.quaternion).invert()
    W.copy(was.at).sub(root.position).applyQuaternion(PQ).divideScalar(scale)
    TQ.copy(was.turn).premultiply(PQ)
    was.local[0] = TQ.x
    was.local[1] = TQ.y
    was.local[2] = TQ.z
    was.local[3] = TQ.w
    for (let o = 0; o < NB * 4; o += 4) {
      const a = was.local
      const d =
        a[o] * local[o] +
        a[o + 1] * local[o + 1] +
        a[o + 2] * local[o + 2] +
        a[o + 3] * local[o + 3]
      const g = d < 0 ? -w : w
      let l = 0
      for (let j = 0; j < 4; j++) {
        local[o + j] = local[o + j] * (1 - w) + a[o + j] * g
        l += local[o + j] ** 2
      }
      l = 1 / Math.sqrt(l)
      for (let j = 0; j < 4; j++) local[o + j] *= l
    }
    hips[0] += (W.x - hips[0]) * w
    hips[1] += (W.y - hips[1]) * w
    hips[2] += (W.z - hips[2]) * w
    rig.fk()
  }
}

const DIR = [0, 0, 1]
const PALM = [0, -1, 0]
