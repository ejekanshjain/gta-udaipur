import * as THREE from 'three'
import type { Rig } from './rig'
import { BONE } from './skeleton'

/** How an object is held: one hand on a pistol, two on a long gun, or a stick carried low. */
export type Grip = 'pistol' | 'long' | 'stick'

/** Where a closed hand holds an object, as a share of the way from the wrist to the knuckles. */
export const PALM_AT = 0.5
/** The same distance in metres. */
const PALM = 0.047

const BOX = new THREE.Box3()
const PART = new THREE.Box3()
const INV = new THREE.Matrix4()

/**
 * Works out how to hold an object from its shape, with +z along the fingers and +y towards the thumb.
 * fore is where the left hand supports a long gun. Set userData.fore as [x, y, z] to choose the spot.
 */
export function gripOf(o: THREE.Object3D): { kind: Grip; fore: number[] } {
  BOX.makeEmpty()
  o.updateMatrixWorld(true)
  INV.copy(o.matrixWorld).invert()
  o.traverse(m => {
    if (!(m instanceof THREE.Mesh)) return
    m.geometry.computeBoundingBox()
    if (m.geometry.boundingBox)
      BOX.union(PART.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).applyMatrix4(INV))
  })
  const length = BOX.max.z - BOX.min.z
  const kind = length < 0.4 ? 'pistol' : BOX.max.y - BOX.min.y < 0.07 ? 'stick' : 'long'
  return { kind, fore: o.userData.fore ?? [0, 0.02, Math.min(0.32, BOX.max.z * 0.5)] }
}

const D = [0, 0, 1]
const U = [0, 1, 0]
const S = [1, 0, 0]
const F = [0, 0, 1]
const N = [0, 0, 0]
/** Where the right hand holds the object, in root space. */
const AT = [0, 0, 0]

/** Fills U and S with the up and left directions of a barrel that points along D. */
function frame() {
  const l = Math.hypot(D[0], D[1], D[2]) || 1
  for (let k = 0; k < 3; k++) D[k] /= l
  const flat = Math.hypot(D[0], D[2]) || 1
  S[0] = D[2] / flat
  S[1] = 0
  S[2] = -D[0] / flat
  U[0] = D[1] * S[2] - D[2] * S[1]
  U[1] = D[2] * S[0] - D[0] * S[2]
  U[2] = D[0] * S[1] - D[1] * S[0]
}

/** Moves one hand so its palm centre meets a point, with fingers along F and the palm facing N. */
function place(
  rig: Rig,
  s: 'L' | 'R',
  x: number,
  y: number,
  z: number,
  out: number,
  weight: number
) {
  const l = Math.hypot(F[0], F[1], F[2]) || 1
  const m = Math.hypot(N[0], N[1], N[2]) || 1
  // The wrist sits a palm's length behind the grip and a little off its surface.
  const wx = x - (F[0] / l) * PALM - (N[0] / m) * 0.03
  const wy = y - (F[1] / l) * PALM - (N[1] / m) * 0.03
  const wz = z - (F[2] / l) * PALM - (N[2] / m) * 0.03
  rig.reach(BONE[`${s}_UpperArm`], wx, wy, wz, s === 'L' ? out : -out, -1, -0.25, weight)
  rig.aimHand(s, F, N, weight)
}

/**
 * Puts both hands on a long gun or one on a stick. aim blends from a low carry to the shoulder, dir points at the
 * target from the shoulder, kick is recoil in metres, and free is how far no other action uses the arms.
 */
export function carry(
  rig: Rig,
  grip: { kind: Grip; fore: number[] },
  dir: ArrayLike<number>,
  aim: number,
  kick: number,
  free: number
) {
  const { pos } = rig
  const weight = Math.max(free, aim)
  if (weight < 0.01) return
  const r = BONE.R_UpperArm * 3
  const l = BONE.L_UpperArm * 3
  const c = BONE.Spine2 * 3
  const h = BONE.Pelvis * 3
  if (grip.kind === 'stick') {
    // Tip low and ahead, clear of the ground on any step.
    D[0] = 0.12
    D[1] = -0.36
    D[2] = 0.92
    frame()
    for (let k = 0; k < 3; k++) {
      F[k] = D[k]
      N[k] = S[k]
    }
    place(rig, 'R', pos[h] - 0.23, pos[h + 1] + 0.04, pos[h + 2] + 0.14, 0.8, free * (1 - aim))
    return
  }
  const long = grip.kind === 'long'
  if (!long && aim < 0.01) return
  const a = aim * aim * (3 - 2 * aim)
  if (long) {
    // Barrel down and to the left while carried, then along the line of sight.
    const low = [0.62, -0.42, 0.66]
    for (let k = 0; k < 3; k++) D[k] = low[k] * (1 - a) + dir[k] * a
    D[1] += kick * 1.6
    frame()
    const shoulder = [pos[r] + S[0] * 0.075, pos[r + 1] + 0.035, pos[r + 2] + S[2] * 0.075]
    const chest = [pos[c] - 0.15, pos[c + 1] - 0.24, pos[c + 2] + 0.21]
    for (let k = 0; k < 3; k++)
      AT[k] = chest[k] * (1 - a) + (shoulder[k] + D[k] * (0.27 - kick)) * a
    for (let k = 0; k < 3; k++) {
      F[k] = D[k]
      N[k] = S[k]
    }
    place(rig, 'R', AT[0], AT[1], AT[2], 0.75, weight)
    // The left palm lies under the barrel, with the fingers across it.
    for (let k = 0; k < 3; k++) {
      F[k] = D[k] * 0.62 - S[k] * 0.78 + U[k] * 0.1
      N[k] = U[k] - S[k] * 0.25
    }
    const [fx, fy, fz] = grip.fore
    place(
      rig,
      'L',
      AT[0] + S[0] * fx + U[0] * fy + D[0] * fz,
      AT[1] + S[1] * fx + U[1] * fy + D[1] * fz,
      AT[2] + S[2] * fx + U[2] * fy + D[2] * fz,
      0.45,
      weight
    )
    return
  }
  // Pistol: the right arm already points at the target, so the left hand comes to wrap the grip.
  const w = BONE.R_Hand * 3
  const m = BONE.R_Finger2 * 3
  for (let k = 0; k < 3; k++) D[k] = pos[m + k] - pos[w + k]
  frame()
  // Level the barrel on the target, because the source clip points it a little high.
  for (let k = 0; k < 3; k++) {
    F[k] = dir[k] + (k === 1 ? kick * 2.2 : 0)
    N[k] = S[k]
  }
  rig.aimHand('R', F, N, a)
  for (let k = 0; k < 3; k++) D[k] = dir[k]
  frame()
  const left = Math.hypot(pos[m] - pos[l], pos[m + 1] - pos[l + 1], pos[m + 2] - pos[l + 2])
  if (left > 0.68) return
  for (let k = 0; k < 3; k++) {
    AT[k] = pos[w + k] * 0.45 + pos[m + k] * 0.55 + S[k] * 0.045 - U[k] * 0.03
    F[k] = D[k] * 0.9 - S[k] * 0.35 + U[k] * 0.25
    N[k] = -S[k]
  }
  place(rig, 'L', AT[0], AT[1], AT[2], 0.6, a)
}
