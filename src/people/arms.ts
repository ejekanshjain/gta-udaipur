import * as THREE from 'three'
import { qmul, qrot, type Rig } from './rig'
import { BONE } from './skeleton'

/** How an object is held: pistols, long guns, a stick carried low, a blade or bat, a tube on the shoulder, a thing to throw, or a heavy gun at the hip. */
export type Grip = 'pistol' | 'long' | 'stick' | 'blade' | 'shoulder' | 'throw' | 'hip'

/** What the hands do besides holding: reloads, bolts, and throws. Points are in the object's own space. */
export interface Work {
  /** How far each hand has left its hold for its point, 0 to 1. The object stays put when the right hand leaves. */
  l: number
  left: number[]
  r: number
  right: number[]
  /** Extra turns of the object in radians: muzzle up, and top to the left. */
  pitch: number
  roll: number
  /** Brings the object up in front of the chest, 0 to 1. */
  near: number
  /** Throwing arm: 0 is off, 0 to 1 draws back, and 1 to 2 comes over the top. */
  toss: number
  /** Draws from the hip or the back: 1 has the hand at the holster. */
  draw: number
}
export const idleWork = (): Work => ({
  l: 0,
  left: [0, 0, 0],
  r: 0,
  right: [0, 0, 0],
  pitch: 0,
  roll: 0,
  near: 0,
  toss: 0,
  draw: 0
})

export interface Hold {
  kind: Grip
  fore: number[]
  work?: Work
  /** Where the object is in root space while the right hand is off it: x, y, and z axes, then the position. */
  frame?: number[]
}

/** How the body moves under a weapon: pace is 0 standing, 1 at a jog, and 2 at a sprint. bob is how far the hips are above their average height, in metres. */
export interface Gait {
  pace: number
  bob: number
  /** How far the knees are bent in a crouch, from 0 to 1. */
  low: number
}

/** Where a closed hand holds an object, as a share of the way from the wrist to the knuckles. */
export const PALM_AT = 0.5
/** The same distance in metres. */
const PALM = 0.047

const BOX = new THREE.Box3()
const PART = new THREE.Box3()
const INV = new THREE.Matrix4()

/**
 * Works out how to hold an object from its shape, with +z along the fingers and +y towards the thumb.
 * fore is where the left hand supports a long gun. userData.points sets both by hand, and userData.work moves the hands.
 */
export function gripOf(o: THREE.Object3D): Hold {
  const { points } = o.userData
  if (points)
    return {
      kind: points.grip,
      fore: points.fore,
      work: o.userData.work,
      frame: new Array(12).fill(0)
    }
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
  return { kind, fore: [0, 0.02, Math.min(0.32, BOX.max.z * 0.5)] }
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

const G = [0, 0, 0]
const T = [0, 0, 0]

/** Tips the barrel up, then rolls the top of the object to the left. */
function twist(pitch: number, roll: number) {
  if (!pitch && !roll) return
  const [c, s] = [Math.cos(pitch), Math.sin(pitch)]
  for (let k = 0; k < 3; k++) {
    const d = D[k]
    D[k] = d * c + U[k] * s
    U[k] = U[k] * c - d * s
  }
  const [a, b] = [Math.cos(roll), Math.sin(roll)]
  for (let k = 0; k < 3; k++) {
    const u = U[k]
    U[k] = u * a + S[k] * b
    S[k] = S[k] * a - u * b
  }
}

/** Root-space point of a spot on the object. */
function spot(p: ArrayLike<number>) {
  for (let k = 0; k < 3; k++) T[k] = AT[k] + S[k] * p[0] + U[k] * p[1] + D[k] * p[2]
}

/** Puts the right hand on the grip, or on the bolt while the object stays where it was. */
function rightHand(rig: Rig, g: Hold, out: number, weight: number) {
  const w = g.work
  for (let k = 0; k < 3; k++) {
    F[k] = D[k]
    N[k] = S[k]
    G[k] = AT[k]
  }
  if (g.frame)
    for (let k = 0; k < 3; k++) {
      g.frame[k] = S[k]
      g.frame[k + 3] = U[k]
      g.frame[k + 6] = D[k]
      g.frame[k + 9] = AT[k]
    }
  if (w && w.r > 0.001) {
    spot(w.right)
    for (let k = 0; k < 3; k++) {
      G[k] += (T[k] - G[k]) * w.r
      F[k] = D[k] * (1 - 0.3 * w.r) + S[k] * 0.45 * w.r
      N[k] = S[k] * (1 - 0.4 * w.r) - U[k] * 0.6 * w.r
    }
  }
  place(rig, 'R', G[0], G[1], G[2], out, weight)
}

/** Lays the left palm under a point on the object, or takes it to the magazine. */
function leftHand(rig: Rig, g: Hold, out: number, weight: number) {
  const w = g.work
  const l = w ? w.l : 0
  spot(g.fore)
  for (let k = 0; k < 3; k++) G[k] = T[k]
  if (w && l > 0) {
    spot(w.left)
    for (let k = 0; k < 3; k++) G[k] += (T[k] - G[k]) * l
  }
  for (let k = 0; k < 3; k++) {
    F[k] = D[k] * (0.62 - 0.3 * l) - S[k] * 0.78 + U[k] * (0.1 + 0.4 * l)
    N[k] = U[k] * (1 - 0.4 * l) - S[k] * (0.25 + 0.5 * l)
  }
  place(rig, 'L', G[0], G[1], G[2], out, weight)
}

/** Swings the throwing arm: back past the ear, then over and down. t runs 0 to 2. */
function toss(rig: Rig, t: number) {
  const r = BONE.R_UpperArm * 3
  const { pos } = rig
  const back = Math.min(1, t)
  const over = Math.max(0, t - 1)
  const k = back * back * (3 - 2 * back)
  // An arc in the plane of the throw, about the shoulder.
  const a = 0.35 + k * 2.6 - over * 3.4
  const reach = 0.36 + 0.2 * Math.sin(Math.min(1, over * 1.6) * Math.PI)
  const y = -Math.cos(a) * reach
  const z = Math.sin(a) * reach * (over > 0.15 || k < 0.35 ? 1 : 0.4) - k * 0.24 * (1 - over)
  F[0] = 0.05
  F[1] = Math.sin(a) * 0.8 + 0.3
  F[2] = Math.cos(a) * 0.9 * (over ? -1 : 1) + over
  N[0] = 0.5
  N[1] = -0.2
  N[2] = 0.8
  const w = Math.min(1, t * 5, (2 - t) * 4)
  place(rig, 'R', pos[r] - 0.1, pos[r + 1] + y, pos[r + 2] + z, 0.9, w)
  // The free hand points at the target while the other draws back.
  const l = BONE.L_UpperArm * 3
  F[0] = -0.15
  F[1] = 0.25
  F[2] = 1
  N[0] = -0.3
  N[1] = -1
  N[2] = 0
  place(rig, 'L', pos[l] + 0.02, pos[l + 1] + 0.02, pos[l + 2] + 0.42, 0.5, w * k * (1 - over))
}

/** Takes hold of two points in root space, such as someone's collar. */
export function grasp(rig: Rig, l: ArrayLike<number>, r: ArrayLike<number>, weight: number) {
  for (const s of ['L', 'R'] as const) {
    const p = s === 'L' ? l : r
    F[0] = s === 'L' ? -0.35 : 0.35
    F[1] = 0.15
    F[2] = 1
    N[0] = s === 'L' ? -0.6 : 0.6
    N[1] = -0.6
    N[2] = 0.2
    place(rig, s, p[0], p[1], p[2], 0.7, weight)
  }
}

/**
 * Puts both hands on a long gun or one on a stick. aim blends from a low carry to the shoulder, dir points at the
 * target from the shoulder, kick is recoil in metres, and free is how far no other action uses the arms.
 */
export function carry(
  rig: Rig,
  grip: Hold,
  dir: ArrayLike<number>,
  aim: number,
  kick: number,
  free: number,
  gait: Gait
) {
  hands(rig, grip, dir, aim, kick, free, gait)
  const draw = grip.work?.draw ?? 0
  if (draw < 0.01) return
  // The right hand comes from the hip, or from over the shoulder for anything long.
  const { pos } = rig
  const back = grip.kind === 'long' || grip.kind === 'shoulder' || grip.kind === 'hip'
  const b = (back ? BONE.R_UpperArm : BONE.Pelvis) * 3
  F[0] = 0
  F[1] = back ? 0.7 : -1
  F[2] = back ? -0.7 : 0.15
  N[0] = 1
  N[1] = 0
  N[2] = 0
  place(
    rig,
    'R',
    pos[b] - (back ? 0.02 : 0.2),
    pos[b + 1] + (back ? 0.16 : 0.03),
    pos[b + 2] + (back ? -0.1 : 0),
    0.8,
    draw * draw * (3 - 2 * draw)
  )
}

function hands(
  rig: Rig,
  grip: Hold,
  dir: ArrayLike<number>,
  aim: number,
  kick: number,
  free: number,
  gait: Gait
) {
  const { pos } = rig
  const { kind, work } = grip
  if (work && work.toss > 0) {
    toss(rig, work.toss)
    return
  }
  if (kind === 'throw') return
  const near = work ? work.near : 0
  const weight = Math.max(free, aim, near)
  if (weight < 0.01) return
  const r = BONE.R_UpperArm * 3
  const l = BONE.L_UpperArm * 3
  const c = BONE.Spine2 * 3
  const h = BONE.Pelvis * 3
  const jog = Math.min(1, gait.pace)
  const run = Math.max(0, gait.pace - 1)
  if (kind === 'stick' || kind === 'blade') {
    // Tip low and ahead, outside the right leg and clear of the ground. The arm keeps part of its swing.
    const blade = kind === 'blade'
    D[0] = blade ? -0.1 : -0.14
    D[1] = (blade ? -0.85 + 0.4 * jog : -0.36) + 0.3 * gait.low
    D[2] = blade ? 0.55 + 0.2 * jog : 0.92
    frame()
    for (let k = 0; k < 3; k++) {
      F[k] = D[k]
      N[k] = S[k]
    }
    const w = BONE.R_Hand * 3
    const swing = 0.3 + 0.25 * jog - 0.2 * run
    G[0] = pos[h] - 0.25
    G[1] = pos[h + 1] + 0.03 + 0.1 * gait.low
    G[2] = pos[h + 2] + 0.12
    for (let k = 0; k < 3; k++) G[k] += (pos[w + k] + D[k] * PALM + S[k] * 0.03 - G[k]) * swing
    place(rig, 'R', G[0], G[1], G[2], 0.8, free * (1 - aim))
    return
  }
  const a = aim * aim * (3 - 2 * aim)
  if (kind === 'shoulder') {
    // Carried low in both hands like a heavy rifle. The tube goes onto the shoulder to aim.
    for (let k = 0; k < 6; k++) LOW[k] = HEAVY[k] + (DUCK[k] - HEAVY[k]) * gait.low
    chestTurn(rig, 1)
    lean(LOW, 0)
    lean(LOW, 3)
    for (let k = 0; k < 3; k++) D[k] = LOW[k] * (1 - a) + dir[k] * a
    D[1] += kick
    frame()
    twist(work ? work.pitch : 0, work ? work.roll : 0)
    LOW[4] -= gait.bob
    for (let k = 0; k < 3; k++)
      AT[k] =
        (pos[c + k] + LOW[3 + k]) * (1 - a) +
        (pos[r + k] + D[k] * (0.2 - kick * 0.6) - U[k] * 0.035 - S[k] * 0.035) * a
    rightHand(rig, grip, 0.7, weight)
    leftHand(rig, grip, 0.4, weight)
    return
  }
  if (kind === 'hip') {
    // Both arms hang from the weight. The barrels droop until you fire, and near lifts the gun into a first-person view.
    for (let k = 0; k < 3; k++) D[k] = SAG[k] * (1 - a) + dir[k] * a
    frame()
    twist(work ? work.pitch : 0, work ? work.roll : 0)
    AT[0] = pos[h] - 0.25 + near * 0.05
    AT[1] = pos[h + 1] + 0.1 + near * 0.2
    AT[2] = pos[h + 2] + 0.03 + near * 0.12
    for (let k = 0; k < 3; k++) AT[k] -= D[k] * kick * 0.5
    rightHand(rig, grip, 0.9, weight)
    // The left palm closes over the handle from above.
    spot(grip.fore)
    for (let k = 0; k < 3; k++) {
      F[k] = D[k] * 0.8 - U[k] * 0.55 - S[k] * 0.12
      N[k] = -U[k] * 0.9 - D[k] * 0.45
    }
    place(rig, 'L', T[0], T[1], T[2], 0.7, weight)
    return
  }
  if (kind === 'long') {
    // Held low across the body, and closer and higher the faster the legs go. The gun follows the chest, so it
    // sways with every step. Reloads bring it level.
    for (let k = 0; k < 6; k++) {
      LOW[k] = STAND[k] + (JOG[k] - STAND[k]) * jog + (SPRINT[k] - JOG[k]) * run
      LOW[k] += (DUCK[k] - LOW[k]) * gait.low
    }
    for (let k = 0; k < 3; k++) LOW[k] += (LEVEL[k] - LOW[k]) * near
    LOW[4] += near * 0.06
    LOW[5] += near * 0.04
    // The muzzle swings a little further than the shoulders do.
    chestTurn(rig, 1 + 0.4 * jog)
    lean(LOW, 0)
    lean(LOW, 3)
    for (let k = 0; k < 3; k++) D[k] = LOW[k] * (1 - a) + dir[k] * a
    D[1] += kick * 1.6
    frame()
    twist(work ? work.pitch : 0, work ? work.roll : 0)
    const shoulder = [pos[r] + S[0] * 0.09, pos[r + 1] + 0.035, pos[r + 2] + S[2] * 0.09]
    LOW[4] -= gait.bob
    for (let k = 0; k < 3; k++)
      AT[k] = (pos[c + k] + LOW[3 + k]) * (1 - a) + (shoulder[k] + D[k] * (0.35 - kick)) * a
    rightHand(rig, grip, 0.75, weight)
    leftHand(rig, grip, 0.45, weight)
    return
  }
  if (near < 0.01 && aim < 1 && free > 0.01) {
    // A pistol at the side swings with the arm, with the wrist bent so the muzzle never rises above the ground ahead.
    const e = BONE.R_Forearm * 3
    const w = BONE.R_Hand * 3
    for (let k = 0; k < 3; k++) D[k] = pos[w + k] - pos[e + k]
    const l = Math.hypot(D[0], D[1], D[2]) || 1
    D[0] = D[0] / l - 0.05
    D[1] = Math.min(D[1] / l, -0.45)
    D[2] = Math.max(D[2] / l, 0.1)
    frame()
    for (let k = 0; k < 3; k++) {
      F[k] = D[k]
      N[k] = S[k]
    }
    rig.aimHand('R', F, N, free * (1 - a))
  }
  if (aim < 0.01 && near < 0.01) return
  if (near > 0.01) {
    // Handguns come back to the chest to load, muzzle up and turned so the well faces the left hand.
    for (let k = 0; k < 3; k++) D[k] = [0.34, 0.3, 0.9][k]
    frame()
    twist(work ? work.pitch : 0, work ? work.roll : 0)
    AT[0] = pos[c] - 0.07
    AT[1] = pos[c + 1] + 0.02
    AT[2] = pos[c + 2] + 0.33
    rightHand(rig, grip, 0.55, near)
    leftHand(rig, grip, 0.55, near)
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

const SAG = [0.16, -0.3, 0.94]
/** Long gun carries: the way the barrel points, then the grip from the chest joint, both in the chest's own frame. */
const STAND = [0.8, -0.36, 0.48, -0.14, -0.18, 0.17]
const JOG = [0.78, -0.2, 0.59, -0.13, -0.2, 0.19]
const SPRINT = [0.93, 0.1, 0.34, -0.11, -0.15, 0.2]
const LEVEL = [0.42, 0.12, 0.9]
const LOW = [0, 0, 0, 0, 0, 0]
const CHEST = [0, 0, 0, 1]
const BACK = [0, 0, 0, 1]
const HEAVY = [0.74, -0.2, 0.64, -0.17, -0.2, 0.17]
const DUCK = [0.84, -0.06, 0.54, -0.12, -0.1, 0.23]
const TURN = [0, 1, 0, 1]

/**
 * Reads how the chest has turned from its rest pose: its heading, times swing, and half its lean, which stops at 20
 * degrees so a crouch does not push a gun into the ground. lean() then applies it.
 */
function chestTurn(rig: Rig, swing: number) {
  const b = BONE.Spine2 * 4
  const r = rig.rest.rot
  BACK[0] = -r[b]
  BACK[1] = -r[b + 1]
  BACK[2] = -r[b + 2]
  BACK[3] = r[b + 3]
  qmul(CHEST, 0, rig.rot, b, BACK, 0)
  T[0] = 0
  T[1] = 0
  T[2] = 1
  qrot(T, 0, CHEST, 0, T, 0)
  const yaw = Math.atan2(T[0], T[2]) * swing
  const pitch = Math.min(0.35, Math.max(-0.3, -Math.asin(Math.min(1, Math.max(-1, T[1]))) * 0.5))
  TURN[0] = Math.sin(yaw)
  TURN[1] = Math.cos(yaw)
  TURN[2] = Math.sin(pitch)
  TURN[3] = Math.cos(pitch)
}

/** Turns the vector at v[i] by what chestTurn() read. */
function lean(v: number[], i: number) {
  const y = v[i + 1] * TURN[3] - v[i + 2] * TURN[2]
  const z = v[i + 1] * TURN[2] + v[i + 2] * TURN[3]
  const x = v[i]
  v[i] = x * TURN[1] + z * TURN[0]
  v[i + 1] = y
  v[i + 2] = z * TURN[1] - x * TURN[0]
}
