import type { Clips, Sex } from './clips'
import { type Rest, Rig } from './rig'
import { BONE, NB } from './skeleton'

export type Seat = 'car' | 'bike' | 'auto' | 'passenger' | 'pillion' | 'boat'
/** How women in sarees and skirts ride pillion: both legs to the left. */
export const SIDE_SADDLE = 'side'

interface Shape {
  /** Hip joint above the cushion and ahead of the root. */
  hips: [y: number, z: number]
  /** Left foot relative to the cushion. The right foot mirrors it unless given. */
  foot: [x: number, y: number, z: number]
  right?: [x: number, y: number, z: number]
  /** Which way the knees point. */
  knee: [x: number, y: number, z: number]
  /** Forward lean of the back in radians. Negative reclines. */
  lean: number
  yaw?: number
  /** Resting hands when none are given. */
  hand: [x: number, y: number, z: number]
}

const SHAPES: Record<Seat | typeof SIDE_SADDLE, Shape> = {
  car: {
    hips: [0.1, 0],
    foot: [0.13, -0.24, 0.72],
    knee: [0.12, 1, 0.3],
    lean: -0.22,
    hand: [0.2, 0.3, 0.42]
  },
  passenger: {
    hips: [0.1, 0],
    foot: [0.12, -0.27, 0.62],
    knee: [0.08, 1, 0.3],
    lean: -0.2,
    hand: [0.13, 0.16, 0.36]
  },
  auto: {
    hips: [0.1, 0],
    foot: [0.15, -0.36, 0.42],
    knee: [0.2, 1, 0.7],
    lean: 0.02,
    hand: [0.24, 0.32, 0.42]
  },
  bike: {
    hips: [0.1, 0],
    foot: [0.2, -0.42, 0.13],
    knee: [0.32, 0.6, 1],
    lean: 0.12,
    hand: [0.32, 0.3, 0.48]
  },
  pillion: {
    hips: [0.1, 0],
    foot: [0.21, -0.37, 0.1],
    knee: [0.42, 0.6, 1],
    lean: 0.1,
    hand: [0.2, 0.18, 0.34]
  },
  side: {
    hips: [0.1, 0],
    foot: [0.36, -0.44, 0.1],
    right: [0.33, -0.42, 0.24],
    knee: [1, 0.6, 0.15],
    lean: 0.05,
    yaw: 0.95,
    hand: [0.12, 0.2, 0.3]
  },
  boat: {
    hips: [0.1, 0],
    foot: [0.14, -0.38, 0.42],
    knee: [0.15, 1, 0.6],
    lean: 0.1,
    hand: [0.22, 0.25, 0.42]
  }
}

const cache = new Map<string, { local: Float32Array; hips: Float32Array }>()

/** Builds a seated pose once per body type and reuses it. */
export function seatPose(clips: Clips, rest: Rest, sex: Sex, kind: Seat | typeof SIDE_SADDLE) {
  const key = `${sex}${kind}`
  const found = cache.get(key)
  if (found) return found
  const s = SHAPES[kind]
  const r = new Rig(rest)
  const small = rest.hipHeight / 0.9
  const sit = clips.list[sex === 'm' || sex === 'b' ? 'm_sit' : 'f_sit']
  clips.sample(sit, 0, r.local, r.hips, 1, false, 1)
  r.hips.set([0, s.hips[0], s.hips[1]])
  // Square the hips to the front, then recline.
  const half = (s.yaw ?? 0) / 2
  const up = [0, Math.sin(half), 0, Math.cos(half)]
  const { rot } = rest
  r.local.set(rot.subarray(0, 4), 0)
  r.fk()
  r.turn(BONE.Pelvis, up, 1, NB)
  const tip = (b: number, a: number) => r.turn(b, [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], 1, NB)
  for (const b of [BONE.Spine, BONE.Spine1, BONE.Spine2, BONE.Neck, BONE.Head]) {
    // Straighten what the chair clip bent, so every seat starts upright.
    for (let k = 0; k < 4; k++) r.rot[b * 4 + k] = rot[b * 4 + k]
    r.relocal(b)
    r.fk(b)
  }
  tip(BONE.Pelvis, Math.min(0, s.lean) - 0.12)
  tip(BONE.Spine, s.lean * 0.5 + 0.1)
  tip(BONE.Spine1, s.lean * 0.5 + 0.08)
  tip(BONE.Neck, -s.lean * 0.6)
  for (const side of ['L', 'R'] as const) {
    const x = side === 'L' ? 1 : -1
    const f =
      side === 'R' && s.right
        ? s.right
        : ([s.foot[0] * (s.yaw ? 1 : x), s.foot[1], s.foot[2]] as const)
    r.reach(
      BONE[`${side}_Thigh`],
      f[0],
      f[1] * small,
      f[2] * small,
      s.knee[0] * (s.yaw ? 1 : x),
      s.knee[1],
      s.knee[2]
    )
    // Flat feet that point where the knees do.
    const foot = BONE[`${side}_Foot`]
    const a = (s.yaw ? 0.9 : 0) / 2
    const y = [0, Math.sin(a), 0, Math.cos(a)]
    for (let k = 0; k < 4; k++) r.rot[foot * 4 + k] = rot[foot * 4 + k]
    r.relocal(foot)
    r.fk(foot, foot + 2)
    r.turn(foot, y, 1, foot + 2)
    r.reach(BONE[`${side}_UpperArm`], s.hand[0] * x, s.hand[1], s.hand[2] * small, x, -0.8, -0.3)
    r.aimHand(side, [-x * 0.2, -0.15, 1], [0, -1, 0])
  }
  const pose = { local: r.local.slice(), hips: r.hips.slice() }
  cache.set(key, pose)
  return pose
}
