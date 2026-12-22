import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { GROUP } from '../game/physics'
import type { Rig } from './rig'
import { BONE, NB, PARENT } from './skeleton'

interface Part {
  bone: string
  /** Bone at the far end. The capsule spans the two. */
  to: string
  radius: number
  mass: number
  parent: number
  /** Extra length past the far bone. */
  extend?: number
  /** Hinges bend one way. Others swing inside a cone, in radians. */
  hinge?: [min: number, max: number]
  cone?: number
}

const limb = (s: 'L' | 'R'): Part[] => [
  { bone: `${s}_UpperArm`, to: `${s}_Forearm`, radius: 0.045, mass: 2.4, parent: 1, cone: 1.5 },
  {
    bone: `${s}_Forearm`,
    to: `${s}_Hand`,
    radius: 0.038,
    mass: 1.8,
    parent: s === 'L' ? 3 : 5,
    extend: 0.1,
    hinge: [-0.05, 2.3]
  }
]
const leg = (s: 'L' | 'R', i: number): Part[] => [
  { bone: `${s}_Thigh`, to: `${s}_Calf`, radius: 0.07, mass: 9, parent: 0, cone: 1.15 },
  { bone: `${s}_Calf`, to: `${s}_Foot`, radius: 0.05, mass: 4, parent: i, hinge: [-0.05, 2.2] },
  { bone: `${s}_Foot`, to: `${s}_Toe0`, radius: 0.04, mass: 1.2, parent: i + 1, cone: 0.5 }
]
const PARTS: Part[] = [
  { bone: 'Pelvis', to: 'Spine', radius: 0.125, mass: 13, parent: -1 },
  { bone: 'Spine1', to: 'Neck', radius: 0.125, mass: 22, parent: 0, cone: 0.6 },
  { bone: 'Head', to: 'Head', radius: 0.1, mass: 5, parent: 1, cone: 0.75 },
  ...limb('L'),
  ...limb('R'),
  ...leg('L', 7),
  ...leg('R', 10)
]
/** Which part carries each bone. Bones in between take the nearest one up the chain. */
const PART_OF = new Int8Array(NB).fill(-1)
PARTS.forEach((p, i) => {
  PART_OF[BONE[p.bone]] = i
})
for (let b = 0; b < NB; b++) if (PART_OF[b] < 0) PART_OF[b] = PARENT[b] < 0 ? 0 : PART_OF[PARENT[b]]
PART_OF[BONE.Spine] = 0

const A = new THREE.Vector3()
const B = new THREE.Vector3()
const C = new THREE.Vector3()
const Q = new THREE.Quaternion()
const R = new THREE.Quaternion()
const S = new THREE.Quaternion()
const I = new THREE.Quaternion()

/** Thirteen jointed bodies that take over a person's skeleton. */
export class Ragdoll {
  private bodies: RAPIER.RigidBody[] = []
  /** Bone rotation relative to its body. */
  private readonly offset: THREE.Quaternion[] = []
  /** Hip joint relative to the pelvis body. */
  private readonly root = new THREE.Vector3()
  /** Rest rotation between each body and its parent, for the joint limits. */
  private readonly home: THREE.Quaternion[] = []
  private readonly last: { p: THREE.Vector3; q: THREE.Quaternion }[] = []
  private frozen = false

  constructor(
    private readonly world: RAPIER.World,
    rig: Rig,
    matrix: THREE.Matrix4,
    scale: number,
    velocity: THREE.Vector3,
    impulse?: { bone: string; force: THREE.Vector3 }
  ) {
    const turn = new THREE.Quaternion().setFromRotationMatrix(matrix)
    const at = (b: number, out: THREE.Vector3) =>
      out
        .fromArray(rig.pos, b * 3)
        .multiplyScalar(scale)
        .applyMatrix4(matrix)
    const rot = (b: number, out: THREE.Quaternion) =>
      out.fromArray(rig.rot, b * 4).premultiply(turn)
    PARTS.forEach((p, i) => {
      const from = at(BONE[p.bone], new THREE.Vector3())
      const to = at(BONE[p.to], new THREE.Vector3())
      if (i === 2) {
        // The skull sits above the neck joint.
        A.set(0, 0.09 * scale, 0.02).applyQuaternion(Q.copy(turn))
        to.copy(from).add(A)
      }
      const dir = to.clone().sub(from)
      const length = dir.length() + (p.extend ?? 0)
      dir.normalize()
      const mid = i === 2 ? to.clone() : from.clone().addScaledVector(dir, length / 2)
      const q = new THREE.Quaternion().setFromUnitVectors(A.set(0, 1, 0), dir)
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(mid.x, mid.y, mid.z)
          .setRotation(q)
          .setLinvel(velocity.x, velocity.y, velocity.z)
          .setLinearDamping(0.15)
          .setAngularDamping(1.6)
          .setAdditionalSolverIterations(4)
          .setCcdEnabled(i < 3)
      )
      const half = i === 2 ? 0.02 : Math.max(0.01, length / 2 - p.radius * 0.6)
      const shape =
        i < 2
          ? RAPIER.ColliderDesc.capsule(i ? 0.09 * scale : 0.05, p.radius * scale)
          : RAPIER.ColliderDesc.capsule(half * scale, p.radius * scale)
      world.createCollider(
        shape
          .setMass(p.mass)
          .setFriction(0.85)
          .setRestitution(0.02)
          .setCollisionGroups(GROUP.ragdoll),
        body
      )
      this.bodies.push(body)
      this.offset.push(q.clone().invert().multiply(rot(BONE[p.bone], Q)))
      if (i === 0) this.root.copy(at(BONE.Pelvis, A)).sub(mid).applyQuaternion(R.copy(q).invert())
      this.last.push({ p: mid.clone(), q: q.clone() })
      if (p.parent < 0) {
        this.home.push(new THREE.Quaternion())
        return
      }
      const up = this.bodies[p.parent]
      const upAt = B.copy(up.translation() as THREE.Vector3)
      const upQ = R.copy(up.rotation() as THREE.Quaternion).invert()
      const own = q.clone().invert()
      const a1 = from.clone().sub(upAt).applyQuaternion(upQ)
      const a2 = from.clone().sub(mid).applyQuaternion(own)
      this.home.push(upQ.clone().multiply(q))
      if (p.hinge) {
        // Elbows and knees turn about the axis square to the two bones, or the body's side axis when straight.
        const parentDir = from.clone().sub(at(BONE[PARTS[p.parent].bone], C)).normalize()
        const axis = parentDir.clone().cross(dir)
        const now = Math.asin(Math.min(1, axis.length()))
        const isLeg = p.bone.includes('Calf')
        const side = new THREE.Vector3(1, 0, 0).applyQuaternion(turn)
        if (axis.length() < 0.12) axis.copy(side).multiplyScalar(isLeg ? 1 : -1)
        axis.normalize()
        const local = axis.clone().applyQuaternion(upQ)
        this.hinges.push({ i, axis: local, now, min: p.hinge[0], max: p.hinge[1] })
      }
      world
        .createImpulseJoint(RAPIER.JointData.spherical(a1, a2), up, body, true)
        .setContactsEnabled(false)
    })
    if (impulse) {
      const b =
        BONE[impulse.bone] ??
        { head: BONE.Head, spine: BONE.Spine1, hips: 0 }[impulse.bone] ??
        BONE.Spine1
      this.bodies[PART_OF[b]].applyImpulse(impulse.force, true)
    }
  }

  private readonly hinges: {
    i: number
    axis: THREE.Vector3
    now: number
    min: number
    max: number
  }[] = []

  /** Keeps joints inside human limits. Runs once per rendered frame. */
  limit() {
    if (this.frozen) return
    PARTS.forEach((p, i) => {
      if (p.parent < 0 || !p.cone) return
      const up = this.bodies[p.parent]
      const body = this.bodies[i]
      R.copy(up.rotation() as THREE.Quaternion)
      S.copy(body.rotation() as THREE.Quaternion)
      // Turn since the rest pose, in world space.
      Q.copy(R).multiply(this.home[i]).invert().premultiply(S)
      push(up, body, Q, p.cone, p.mass)
    })
    for (const h of this.hinges) {
      const up = this.bodies[PARTS[h.i].parent]
      const body = this.bodies[h.i]
      R.copy(up.rotation() as THREE.Quaternion)
      S.copy(body.rotation() as THREE.Quaternion)
      Q.copy(R).multiply(this.home[h.i]).invert().premultiply(S)
      if (Q.w < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w)
      A.copy(h.axis).applyQuaternion(R)
      const along = 2 * Math.atan2(Q.x * A.x + Q.y * A.y + Q.z * A.z, Q.w)
      const angle = h.now + along
      const over = angle < h.min ? angle - h.min : angle > h.max ? angle - h.max : 0
      const m = PARTS[h.i].mass
      // Cancel sideways bending, then push back past the stops.
      B.set(Q.x, Q.y, Q.z)
        .addScaledVector(A, -(Q.x * A.x + Q.y * A.y + Q.z * A.z))
        .multiplyScalar(2)
      B.addScaledVector(A, over)
      kick(up, body, B, m)
    }
  }

  /** Copies body rotations into a rig, relative to a root matrix. */
  write(rig: Rig, matrix: THREE.Matrix4, scale: number) {
    if (!this.frozen)
      this.bodies.forEach((b, i) => {
        this.last[i].p.copy(b.translation() as THREE.Vector3)
        this.last[i].q.copy(b.rotation() as THREE.Quaternion)
      })
    I.setFromRotationMatrix(matrix).invert()
    A.copy(this.root).applyQuaternion(this.last[0].q).add(this.last[0].p)
    M.copy(matrix).invert()
    A.applyMatrix4(M).divideScalar(scale)
    rig.hips.set([A.x, A.y, A.z])
    // World rotations for the bones that own a body, then the rest follow their parents.
    PARTS.forEach((p, i) => {
      Q.copy(I).multiply(this.last[i].q).multiply(this.offset[i])
      Q.toArray(rig.rot, BONE[p.bone] * 4)
      OWN[BONE[p.bone]] = 1
    })
    for (let b = 0; b < NB; b++) {
      if (OWN[b]) rig.relocal(b)
      // Parents come first, so a bone without a body is placed before its children read it.
      else rig.fk(b, b + 1)
    }
    rig.fk()
  }

  hips(out: THREE.Vector3) {
    return out.copy(this.last[0].p)
  }

  /** Height of solid ground under the hips. */
  floor() {
    const p = this.last[0].p
    const hit = this.world.castRay(
      new RAPIER.Ray({ x: p.x, y: p.y + 0.4, z: p.z }, { x: 0, y: -1, z: 0 }),
      3,
      true,
      undefined,
      GROUP.rayWorld
    )
    return hit ? p.y + 0.4 - hit.timeOfImpact : null
  }

  /** Heading in which the body lies, from hips to head. */
  heading() {
    const d = A.copy(this.last[2].p).sub(this.last[0].p)
    // Face down gets up towards the head. Face up sits up towards the feet.
    B.set(0, 0, 1).applyQuaternion(Q.copy(this.last[1].q).multiply(this.offset[1]).multiply(FACING))
    const s = B.y > 0 ? -1 : 1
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
    for (const b of this.bodies) this.world.removeRigidBody(b)
    this.bodies = []
  }

  remove() {
    if (!this.frozen) this.drop()
  }
}

/** Set per rest pose: turns the chest bone's axes into the person's axes. */
export const FACING = new THREE.Quaternion()
const OWN = new Uint8Array(NB)
const M = new THREE.Matrix4()

/** Pushes two bodies back when their relative turn leaves a cone. */
function push(
  up: RAPIER.RigidBody,
  body: RAPIER.RigidBody,
  q: THREE.Quaternion,
  cone: number,
  mass: number
) {
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w)
  const s = Math.hypot(q.x, q.y, q.z)
  const angle = 2 * Math.atan2(s, q.w)
  if (angle <= cone) return
  B.set(q.x, q.y, q.z).multiplyScalar((angle - cone) / s)
  kick(up, body, B, mass)
}

/** Damped spring torque impulse against an angular error. */
function kick(up: RAPIER.RigidBody, body: RAPIER.RigidBody, error: THREE.Vector3, mass: number) {
  if (error.lengthSq() < 1e-6) return
  const a = body.angvel()
  const b = up.angvel()
  const n = C.copy(error).normalize()
  const spin = (a.x - b.x) * n.x + (a.y - b.y) * n.y + (a.z - b.z) * n.z
  // Inertia of a limb is roughly mass times a tenth of a metre squared.
  const inertia = mass * 0.012
  const j = -inertia * (Math.min(error.length(), 1) * 9 + Math.max(0, spin) * 0.6)
  n.multiplyScalar(j)
  body.applyTorqueImpulse(n, true)
  up.applyTorqueImpulse(n.negate(), true)
}
