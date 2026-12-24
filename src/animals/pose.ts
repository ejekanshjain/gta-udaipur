import * as THREE from 'three'
import {
  type Baked,
  BONE_COUNT,
  BONES,
  CHEST,
  EAR,
  HEAD,
  JAW,
  LEG,
  NECK,
  NECK2,
  PELVIS,
  SPINE,
  TAIL,
  TRUNK
} from './rig'

/** Texels per animal in the bone texture: three per bone, then the coat. */
export const ROW = 112
export const COAT = BONE_COUNT * 3

interface LegRest {
  a: THREE.Vector3
  /** Upper and lower bone lengths. */
  l1: number
  l2: number
  /** Rest directions: hip to hock, bend, and the bend axis. */
  u: THREE.Vector3
  n: THREE.Vector3
  d1: THREE.Vector3
  d2: THREE.Vector3
  bend: THREE.Vector3
  /** From fetlock up to hock, and from toe up to fetlock. */
  dc: THREE.Vector3
  ed: THREE.Vector3
  e: THREE.Vector3
}

/** Rest measurements of one kind of animal. */
export class Rig {
  readonly at: THREE.Vector3[]
  readonly has: boolean[]
  readonly legs: LegRest[] = []
  /** Distance from hips to shoulders and its slope at rest. */
  readonly back: number
  readonly slope: number
  /** How far a foot can trail or lead its shoulder on level ground. */
  readonly reach: number

  constructor(readonly baked: Baked) {
    const j = (k: string) => {
      const p = baked.joints[k]
      return p ? new THREE.Vector3(p[0], p[1], p[2]) : new THREE.Vector3()
    }
    this.at = BONES.map(b => j(b[0]))
    this.has = BONES.map(b => b[0] in baked.joints)
    const along = this.at[CHEST].clone().sub(this.at[PELVIS])
    this.back = Math.hypot(along.y, along.z)
    this.slope = Math.atan2(along.y, along.z)
    for (const l of ['fl', 'fr', 'hl', 'hr']) {
      const [a, b, c, d, e] = 'abcde'.split('').map(k => j(l + k))
      const u = c.clone().sub(a).normalize()
      const bend = b.clone().sub(a).addScaledVector(u, -b.clone().sub(a).dot(u)).normalize()
      this.legs.push({
        a,
        l1: a.distanceTo(b),
        l2: b.distanceTo(c),
        u,
        bend,
        n: u.clone().cross(bend),
        d1: b.clone().sub(a).normalize(),
        d2: c.clone().sub(b).normalize(),
        dc: c.clone().sub(d),
        ed: d.clone().sub(e),
        e
      })
    }
    const spans = this.legs.map(l => {
      const total = l.l1 + l.l2 + l.dc.length() + l.ed.y
      return Math.sqrt(Math.max(0, total * total * 0.97 - l.a.y * l.a.y))
    })
    this.reach = Math.max(this.legs[2].a.y * 0.3, Math.min(...spans))
  }
}

export interface Foot {
  /** Toe position in the animal's own frame. */
  x: number
  y: number
  z: number
  /** Toe-down angle of the hoof, extra fold of the shin, and turn of the foot against the body. */
  pitch: number
  shin: number
  yaw: number
  /** How far the leg follows its folded pose. */
  fold: number
}

/** Everything the solver needs to place one animal for a frame. Angles are radians. */
export interface Pose {
  /** Hip and shoulder heights above the rest pose. */
  rear: number
  front: number
  /** 1 keeps the shoulders over the forefeet as the hips drop, 0 keeps the hips in place. */
  sit: number
  sway: number
  flex: number
  twist: number
  roll: number
  breath: number
  neck: number
  /** Reaches the head down to the ground from the shoulders. */
  dip: number
  head: number
  look: number
  jaw: number
  ears: [number, number]
  tailUp: number
  /** Extra bend at every joint after the first. */
  tailBend: number
  tailSide: number
  tailWave: number
  tailPhase: number
  trunk: number
  trunkSide: number
  feet: [Foot, Foot, Foot, Foot]
}

export const makePose = (): Pose => ({
  rear: 0,
  front: 0,
  sit: 0,
  sway: 0,
  flex: 0,
  twist: 0,
  roll: 0,
  breath: 0,
  neck: 0,
  dip: 0,
  head: 0,
  look: 0,
  jaw: 0,
  ears: [0, 0],
  tailUp: 0,
  tailBend: 0,
  tailSide: 0,
  tailWave: 0,
  tailPhase: 0,
  trunk: 0,
  trunkSide: 0,
  feet: [0, 1, 2, 3].map(() => ({
    x: 0,
    y: 0,
    z: 0,
    pitch: 0,
    shin: 0,
    yaw: 0,
    fold: 0
  })) as unknown as Pose['feet']
})

/** Where the hock sits when a leg folds, with z counted from the hip or shoulder, and how the shin and foot turn. */
export interface Fold {
  x: number
  y: number
  z: number
  shin: number
  foot: number
}

const Q = BONES.map(() => new THREE.Quaternion())
const P = BONES.map(() => new THREE.Vector3())
const A = new THREE.Vector3()
const B = new THREE.Vector3()
const C = new THREE.Vector3()
const D = new THREE.Vector3()
const U = new THREE.Vector3()
const N = new THREE.Vector3()
const W = new THREE.Vector3()
const T = new THREE.Vector3()
const q0 = new THREE.Quaternion()
const q1 = new THREE.Quaternion()
const q2 = new THREE.Quaternion()
const E = new THREE.Euler()
const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)

const turn = (q: THREE.Quaternion, x: number, y: number, z: number) =>
  q.setFromEuler(E.set(x, y, z, 'YXZ'))

/** Hangs a bone from its parent and turns it by its own angles. */
function hang(rig: Rig, bone: number, parent: number, x: number, y: number, z: number) {
  Q[bone].copy(Q[parent]).multiply(turn(q0, x, y, z))
  P[bone].copy(rig.at[bone]).sub(rig.at[parent]).applyQuaternion(Q[parent]).add(P[parent])
}

/** Turns a rest direction to a new one while the bend axis goes from n0 to n1. */
function aim(
  out: THREE.Quaternion,
  d0: THREE.Vector3,
  d1: THREE.Vector3,
  n0: THREE.Vector3,
  n1: THREE.Vector3
) {
  q1.setFromUnitVectors(n0, n1)
  T.copy(d0).applyQuaternion(q1)
  const s = W.crossVectors(T, d1).dot(n1)
  out.setFromAxisAngle(n1, Math.atan2(s, T.dot(d1))).multiply(q1)
}

function leg(rig: Rig, k: number, f: Foot, fold: Fold | null, parent: number, floor: number) {
  const r = rig.legs[k]
  const bone = LEG[k]
  A.copy(r.a).sub(rig.at[parent]).applyQuaternion(Q[parent]).add(P[parent])
  let pitch = f.pitch
  // The shin leans with the whole leg, then folds on top of that.
  const lean =
    Math.atan2(f.z - A.z, Math.max(0.05, A.y - f.y)) - Math.atan2(r.e.z - r.a.z, r.a.y - r.e.y)
  let shin = f.shin - lean * (k < 2 ? 0.95 : 0.8)
  D.copy(r.ed).applyAxisAngle(X, pitch).applyAxisAngle(Y, f.yaw)
  D.x += f.x
  D.y += f.y
  D.z += f.z
  if (fold && f.fold > 0) {
    const t = f.fold
    shin += (fold.shin - shin) * t
    pitch += (fold.foot - pitch) * t
    // Fetlock position when folded: start at the hock and step back along the turned shin.
    T.copy(r.dc).applyAxisAngle(X, fold.shin)
    const side = k % 2 ? -1 : 1
    D.x += (fold.x * side - T.x * 0.3 - D.x) * t
    D.y += (fold.y + floor - T.y - D.y) * t
    D.z += (A.z + fold.z - T.z - D.z) * t
  }
  C.copy(r.dc).applyAxisAngle(X, shin).applyAxisAngle(Y, f.yaw).add(D)
  const most = (r.l1 + r.l2) * 0.998
  let len = U.copy(C).sub(A).length()
  // A leg at full stretch straightens its last joint before it leaves the ground.
  for (let i = 0; i < 3 && len > most; i++) {
    T.copy(A).sub(D).setLength(r.dc.length())
    C.sub(D).lerp(T, 0.6).setLength(r.dc.length()).add(D)
    len = U.copy(C).sub(A).length()
  }
  U.divideScalar(len)
  // Past that the foot gives way, because bones do not stretch.
  if (len > most) D.addScaledVector(U, most - len)
  const d = Math.min(Math.max(len, Math.abs(r.l1 - r.l2) + 0.004), most)
  q2.setFromUnitVectors(r.u, U)
  N.copy(r.n).applyQuaternion(q2)
  const a = (r.l1 * r.l1 - r.l2 * r.l2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, r.l1 * r.l1 - a * a))
  B.copy(r.bend).applyQuaternion(q2).multiplyScalar(h).addScaledVector(U, a).add(A)
  C.copy(U).multiplyScalar(d).add(A)
  P[bone].copy(A)
  P[bone + 1].copy(B)
  P[bone + 2].copy(C)
  P[bone + 3].copy(D)
  aim(Q[bone], r.d1, U.copy(B).sub(A).normalize(), r.n, N)
  aim(Q[bone + 1], r.d2, U.copy(C).sub(B).normalize(), r.n, N)
  Q[bone + 2].setFromUnitVectors(T.copy(r.dc).normalize(), U.copy(C).sub(D).normalize())
  Q[bone + 3].setFromAxisAngle(Y, f.yaw).multiply(q0.setFromAxisAngle(X, pitch))
}

/**
 * Solves one animal and writes its bone matrices to a texture row.
 * x, y, z is the root relative to the group that draws it, and floor lists the local ground under the hind and front feet.
 */
export function solve(
  rig: Rig,
  p: Pose,
  folds: [Fold, Fold] | null,
  floor: [number, number],
  x: number,
  y: number,
  z: number,
  heading: number,
  scale: number,
  out: Float32Array,
  row: number,
  /** Head size against an adult's. */
  head = 1
) {
  // The trunk of the body tips about the hips so that the shoulders reach their height.
  const hip = rig.at[PELVIS].y + p.rear
  const shoulder = rig.at[CHEST].y + p.front
  const tip = Math.asin(THREE.MathUtils.clamp((shoulder - hip) / rig.back, -0.98, 0.98)) - rig.slope
  P[PELVIS].set(
    p.sway,
    hip,
    rig.at[PELVIS].z + p.sit * rig.back * (Math.cos(rig.slope) - Math.cos(rig.slope + tip))
  )
  turn(Q[PELVIS], -tip + p.flex, 0, p.twist)
  hang(rig, SPINE, PELVIS, -p.flex, 0, -p.twist)
  hang(rig, CHEST, SPINE, -p.flex, 0, -p.twist)
  // A pitched body keeps its head level.
  const level = tip * 0.42 + p.flex * 0.5
  hang(rig, NECK, CHEST, p.neck * 0.5 + p.dip + level, p.look * 0.35, 0)
  hang(rig, NECK2, NECK, p.neck * 0.5 + p.dip * 0.3 + level, p.look * 0.35, 0)
  hang(rig, HEAD, NECK2, p.head - p.dip * 0.22 + level * 0.35, p.look * 0.3, 0)
  if (rig.has[JAW]) hang(rig, JAW, HEAD, Math.abs(p.jaw), p.jaw * 0.6, 0)
  if (rig.has[EAR]) {
    hang(rig, EAR, HEAD, p.ears[0] * 0.5, p.ears[0], 0)
    hang(rig, EAR + 1, HEAD, p.ears[1] * 0.5, -p.ears[1], 0)
  }
  if (rig.has[TAIL])
    for (let i = 0; i < 4; i++) {
      const w = Math.sin(p.tailPhase - i * 0.9)
      hang(
        rig,
        TAIL + i,
        i ? TAIL + i - 1 : PELVIS,
        i ? p.tailBend : p.tailUp + tip * 0.8,
        p.tailWave * w * 0.35,
        (p.tailSide + p.tailWave * w) * (0.35 + i * 0.25)
      )
    }
  if (rig.has[TRUNK])
    for (let i = 0; i < 5; i++)
      hang(
        rig,
        TRUNK + i,
        i ? TRUNK + i - 1 : HEAD,
        p.trunk * (0.25 + i * 0.2) + Math.sin(p.tailPhase * 0.5 - i * 0.7) * 0.03,
        0,
        p.trunkSide * (0.4 + i * 0.12)
      )
  leg(rig, 0, p.feet[0], folds?.[0] ?? null, CHEST, floor[1])
  leg(rig, 1, p.feet[1], folds?.[0] ?? null, CHEST, floor[1])
  leg(rig, 2, p.feet[2], folds?.[1] ?? null, PELVIS, floor[0])
  leg(rig, 3, p.feet[3], folds?.[1] ?? null, PELVIS, floor[0])

  // Rolling onto one side turns about the line where the body meets the ground.
  q2.setFromAxisAngle(Y, heading).multiply(q0.setFromEuler(E.set(0, 0, p.roll)))
  let o = row * ROW * 4
  for (let b = 0; b < BONE_COUNT; b++) {
    if (!rig.has[b]) {
      Q[b].identity()
      P[b].copy(rig.at[b])
    }
    q0.multiplyQuaternions(q2, Q[b])
    T.copy(P[b]).applyQuaternion(q2)
    const { x: qx, y: qy, z: qz, w: qw } = q0
    const skull = head !== 1 && b >= HEAD && b < TAIL
    if (skull && b > HEAD) {
      // Jaw and ears move out with the bigger skull.
      T.copy(P[b]).sub(P[HEAD]).multiplyScalar(head).add(P[HEAD]).applyQuaternion(q2)
    }
    const big = skull ? scale * head : scale
    const wide = b === SPINE || b === CHEST ? big * (1 + p.breath) : big
    const m00 = (1 - 2 * (qy * qy + qz * qz)) * wide
    const m01 = 2 * (qx * qy - qz * qw) * wide
    const m02 = 2 * (qx * qz + qy * qw) * big
    const m10 = 2 * (qx * qy + qz * qw) * wide
    const m11 = (1 - 2 * (qx * qx + qz * qz)) * wide
    const m12 = 2 * (qy * qz - qx * qw) * big
    const m20 = 2 * (qx * qz - qy * qw) * wide
    const m21 = 2 * (qy * qz + qx * qw) * wide
    const m22 = (1 - 2 * (qx * qx + qy * qy)) * big
    const r = rig.at[b]
    out[o] = m00
    out[o + 1] = m01
    out[o + 2] = m02
    out[o + 3] = x + T.x * scale - m00 * r.x - m01 * r.y - m02 * r.z
    out[o + 4] = m10
    out[o + 5] = m11
    out[o + 6] = m12
    out[o + 7] = y + T.y * scale - m10 * r.x - m11 * r.y - m12 * r.z
    out[o + 8] = m20
    out[o + 9] = m21
    out[o + 10] = m22
    out[o + 11] = z + T.z * scale - m20 * r.x - m21 * r.y - m22 * r.z
    o += 12
  }
}
