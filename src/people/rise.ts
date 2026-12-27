import type { Clip, Clips } from './clips'
import { qaxis, qbetween, qlocal, qmul, type Rig } from './rig'
import { BONE, NB } from './skeleton'

type V3 = [x: number, y: number, z: number]
/** One moment of getting up. Places are metres in the space of the person who will stand there, facing +z. */
interface Key {
  /** Seconds from the start. */
  t: number
  hips: V3
  /** Which way the spine and the belly point. */
  up: V3
  front: V3
  /** Forward bend of the back and the neck, in radians. */
  bend: number
  neck: number
  hands: [right: V3, left: V3]
  /** Which way the elbows and knees point. */
  elbows: [right: V3, left: V3]
  /** Ankles. */
  feet: [right: V3, left: V3]
  knees: [right: V3, left: V3]
}

const DOWN_KNEE: V3 = [0, -1, 0.35]
/** Both ways up end the same: one knee down, a hand on the other, then a push to stand. */
const kneel = (t: number, hand: V3): Key[] => [
  {
    t,
    hips: [-0.03, 0.47, -0.25],
    up: [-0.08, 0.85, 0.5],
    front: [0, -0.5, 0.85],
    bend: 0.3,
    neck: -0.3,
    hands: [hand, [0.13, 0.5, 0.06]],
    elbows: [
      [-0.6, 0.2, -0.6],
      [0.8, -0.2, -0.4]
    ],
    feet: [
      [-0.12, 0.1, -0.63],
      [0.11, 0.1, 0]
    ],
    knees: [DOWN_KNEE, [0.15, 0.4, 1]]
  },
  {
    t: t + 0.36,
    hips: [0.02, 0.68, -0.1],
    up: [0, 0.82, 0.57],
    front: [0, -0.57, 0.82],
    bend: 0.35,
    neck: -0.35,
    hands: [
      [-0.2, 0.52, 0.16],
      [0.13, 0.54, 0.12]
    ],
    elbows: [
      [-0.8, -0.2, -0.4],
      [0.8, -0.2, -0.4]
    ],
    feet: [
      [-0.12, 0.2, -0.36],
      [0.11, 0.1, 0]
    ],
    knees: [
      [-0.12, 0, 1],
      [0.12, 0, 1]
    ]
  },
  {
    t: t + 0.7,
    hips: [0, 0.87, -0.02],
    up: [0, 1, 0.08],
    front: [0, -0.08, 1],
    bend: 0.1,
    neck: 0,
    hands: [
      [-0.27, 0.85, 0.1],
      [0.27, 0.85, 0.1]
    ],
    elbows: [
      [-0.6, 0, -1],
      [0.6, 0, -1]
    ],
    feet: [
      [-0.12, 0.1, 0],
      [0.11, 0.1, 0]
    ],
    knees: [
      [-0.12, 0, 1],
      [0.12, 0, 1]
    ]
  }
]

/** From the back: roll onto the right side, push up with the hand, tuck the leg, and kneel. */
const BACK: Key[] = [
  {
    t: 0.42,
    hips: [-0.03, 0.14, -0.33],
    up: [-0.2, 0.35, -0.9],
    front: [-0.72, 0.62, 0.3],
    bend: 0.55,
    neck: 0.35,
    hands: [
      [-0.42, 0.07, -0.62],
      [-0.3, 0.12, -0.3]
    ],
    elbows: [
      [-0.5, 0.2, -1],
      [0.5, 0.8, 0]
    ],
    feet: [
      [-0.16, 0.08, 0.1],
      [0.11, 0.1, 0.06]
    ],
    knees: [
      [-0.8, 0.7, 0.4],
      [0.1, 1, 0.3]
    ]
  },
  {
    t: 0.8,
    hips: [-0.04, 0.21, -0.36],
    up: [-0.4, 0.88, -0.2],
    front: [-0.4, 0.05, 0.9],
    bend: 0.35,
    neck: 0,
    hands: [
      [-0.44, 0.06, -0.38],
      [0.1, 0.42, 0]
    ],
    elbows: [
      [-0.5, 0.1, -1],
      [0.8, 0.2, -0.4]
    ],
    feet: [
      [-0.05, 0.09, -0.36],
      [0.11, 0.1, 0]
    ],
    knees: [
      [-1, 0, 0.7],
      [0.12, 0.9, 0.5]
    ]
  },
  ...kneel(1.12, [-0.34, 0.07, -0.02])
]
/** From the front: hands under the shoulders, push to all fours, bring one foot through, and kneel. */
const FRONT: Key[] = [
  {
    t: 0.34,
    hips: [0, 0.13, -0.42],
    up: [0, 0.14, 1],
    front: [0, -1, 0.14],
    bend: -0.25,
    neck: -0.35,
    hands: [
      [-0.27, 0.07, 0.02],
      [0.27, 0.07, 0.02]
    ],
    elbows: [
      [-0.5, 0.9, -0.6],
      [0.5, 0.9, -0.6]
    ],
    feet: [
      [-0.13, 0.07, -1.2],
      [0.13, 0.07, -1.2]
    ],
    knees: [
      [-0.2, -1, 0],
      [0.2, -1, 0]
    ]
  },
  {
    t: 0.76,
    hips: [0, 0.47, -0.45],
    up: [0, 0.3, 0.95],
    front: [0, -0.95, 0.3],
    bend: 0.1,
    neck: -0.3,
    hands: [
      [-0.25, 0.07, 0.02],
      [0.27, 0.07, 0.02]
    ],
    elbows: [
      [-0.8, 0, -0.5],
      [0.8, 0, -0.5]
    ],
    feet: [
      [-0.13, 0.09, -0.88],
      [0.12, 0.16, -0.66]
    ],
    knees: [DOWN_KNEE, [0.2, -0.6, 0.8]]
  },
  ...kneel(1.08, [-0.25, 0.07, 0.02])
]

const flat = (k: Key) =>
  [k.t, k.hips, k.up, k.front, k.bend, k.neck, k.hands, k.elbows, k.feet, k.knees].flat(
    3
  ) as number[]
const WAYS = { back: BACK.map(flat), front: FRONT.map(flat) }
const WIDTH = WAYS.back[0].length
/** Where each group starts in a flattened key. */
const [HIPS, UP, FRONT_AT, BEND, NECK, HANDS, ELBOWS, FEET, KNEES] = [
  1, 4, 7, 10, 11, 12, 18, 24, 30
]

const K = new Float32Array(WIDTH)
const Q = [0, 0, 0, 1]
const P = [0, 0, 0, 1]
const F = [0, 0, 1]
const N = [0, -1, 0]
const ease = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

/** Smooth curve through the keys that never overshoots, so a planted hand or foot stays planted. */
function read(keys: number[][], t: number) {
  let i = 0
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++
  const [a, b] = [keys[i], keys[i + 1]]
  const h = b[0] - a[0]
  const u = Math.min(1, Math.max(0, (t - a[0]) / h))
  const before = keys[i - 1]
  const after = keys[i + 2]
  for (let k = 1; k < WIDTH; k++) {
    const d = (b[k] - a[k]) / h
    const m0 = before ? slope((a[k] - before[k]) / (a[0] - before[0]), d) : d * 0.6
    const m1 = after ? slope(d, (after[k] - b[k]) / (after[0] - b[0])) : 0
    const u2 = u * u
    const u3 = u2 * u
    K[k] =
      a[k] * (2 * u3 - 3 * u2 + 1) +
      b[k] * (3 * u2 - 2 * u3) +
      m0 * h * (u3 - 2 * u2 + u) +
      m1 * h * (u3 - u2)
  }
}
const slope = (a: number, b: number) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b))

/** Gets someone up from where a fall left them. */
export class Rise {
  /** Seconds the whole move takes. 0 means nobody is getting up. */
  length = 0
  time = 0
  private rate = 1
  private keys = WAYS.back
  /** The recorded way up. Without one the keyed poses play. */
  private clip: Clip | null = null
  /** The lying pose. */
  private readonly from = new Float32Array(NB * 4)
  private readonly hips = [0, 0, 0]
  /** Where the move takes place, in case the game puts the person elsewhere meanwhile. */
  private readonly place = { x: 0, y: 0, z: 0, yaw: 0 }

  /** Seconds left until the person stands. */
  get left() {
    return this.active ? (this.length - this.time) / this.rate : 0
  }

  get active() {
    return this.length > 0
  }

  /** The rig must hold the lying pose, seen from the root that the person will stand on. clip is the recorded way up. */
  start(
    rig: Rig,
    faceUp: boolean,
    x: number,
    y: number,
    z: number,
    yaw: number,
    rate = 1,
    clip: Clip | null = null
  ) {
    this.rate = rate
    this.clip = clip
    this.keys = faceUp ? WAYS.back : WAYS.front
    this.length = clip ? (clip.n - 1) / clip.fps : this.keys[this.keys.length - 1][0]
    this.time = 0
    this.from.set(rig.local)
    for (let k = 0; k < 3; k++) this.hips[k] = rig.hips[k]
    Object.assign(this.place, { x, y, z, yaw })
    return this.length / rate
  }

  /**
   * Replaces the pose. The rig comes in with the standing pose to end in. e is the person's world matrix, and ground
   * gives heights for the hands and feet.
   */
  apply(
    rig: Rig,
    dt: number,
    e: ArrayLike<number>,
    scale: number,
    ground: ((x: number, z: number) => number) | undefined,
    clips: Clips,
    hipScale: number
  ) {
    this.time += dt * this.rate
    const { time: t, keys, place, clip } = this
    if (t >= this.length) {
      this.length = 0
      return
    }
    STAND.set(rig.local)
    for (let k = 0; k < 3; k++) STAND_AT[k] = rig.hips[k]
    if (clip) clips.sample(clip, t * clip.fps, rig.local, rig.hips, 1, false, hipScale)
    else {
      read(keys, Math.max(t, keys[0][0]))
      this.pose(rig, scale, ground)
    }
    // Out of the lying pose, and at the end into the standing one.
    const lie = 1 - ease(t / (clip ? 0.3 : keys[0][0] * 1.1))
    if (lie > 0) mix(rig, this.from, this.hips, lie)
    const stand = ease((t - this.length + 0.34) / 0.34)
    if (stand > 0) mix(rig, STAND, STAND_AT, stand)
    // If the game moved or turned the person at the start, ease into the new place instead of jumping.
    const dx = place.x - e[12]
    const dz = place.z - e[14]
    const turn = Math.atan2(e[8], e[10])
    const yaw = Math.atan2(Math.sin(place.yaw - turn), Math.cos(place.yaw - turn))
    if (Math.abs(dx) + Math.abs(dz) + Math.abs(yaw) < 0.01) return
    const w = 1 - ease((t / this.length - 0.35) / 0.6)
    const a = yaw * w
    const [x, z] = [rig.hips[0], rig.hips[2]]
    const [c, s] = [Math.cos(a), Math.sin(a)]
    rig.hips[0] = x * c + z * s + ((dx * e[0] + dz * e[2]) / scale) * w
    rig.hips[2] = z * c - x * s + ((dx * e[8] + dz * e[10]) / scale) * w
    qaxis(Q, 0, 1, 0, a)
    qmul(rig.local, 0, Q, 0, rig.local, 0)
  }

  /** Builds the pose that K describes. */
  private pose(rig: Rig, scale: number, ground: ((x: number, z: number) => number) | undefined) {
    const { rest } = rig
    const { place } = this
    // The keys fit legs of this length.
    const size = rest.hipHeight / 0.895
    const [sin, cos] = [Math.sin(place.yaw), Math.cos(place.yaw)]
    const lift = (x: number, z: number) =>
      ground
        ? Math.min(
            0.5,
            Math.max(
              -0.5,
              ground(place.x + (x * cos + z * sin) * scale, place.z + (z * cos - x * sin) * scale) -
                place.y
            )
          ) / scale
        : 0
    rig.local.set(rest.local)
    // The belly direction made square to the spine gives the turn of the hips.
    let [ux, uy, uz] = [K[UP], K[UP + 1], K[UP + 2]]
    const ul = Math.hypot(ux, uy, uz)
    ux /= ul
    uy /= ul
    uz /= ul
    qbetween(Q, 0, 1, 0, ux, uy, uz)
    // Then roll about the spine until the front matches.
    const [fx, fy, fz] = [K[FRONT_AT], K[FRONT_AT + 1], K[FRONT_AT + 2]]
    turnVec(Q, 0, 0, 1)
    const d = fx * ux + fy * uy + fz * uz
    const [gx, gy, gz] = [fx - ux * d, fy - uy * d, fz - uz * d]
    const cx = T[1] * gz - T[2] * gy
    const cy = T[2] * gx - T[0] * gz
    const cz = T[0] * gy - T[1] * gx
    qaxis(P, ux, uy, uz, Math.atan2(cx * ux + cy * uy + cz * uz, T[0] * gx + T[1] * gy + T[2] * gz))
    qmul(Q, 0, P, 0, Q, 0)
    qmul(rig.local, 0, Q, 0, rest.rot, 0)
    rig.hips[0] = K[HIPS] * size
    rig.hips[1] = K[HIPS + 1] * size + lift(K[HIPS], K[HIPS + 2])
    rig.hips[2] = K[HIPS + 2] * size
    rig.fk()
    // The left side of the body is the axis for bending.
    turnVec(Q, 1, 0, 0)
    const [ax, ay, az] = T
    for (const b of SPINE) {
      qaxis(P, ax, ay, az, K[BEND] / 3)
      rig.turn(b, P, 1, NB)
    }
    qaxis(P, ax, ay, az, K[NECK])
    rig.turn(BONE.Neck, P, 1, BONE.REyeBlinkTop + 1)
    for (let i = 0; i < 2; i++) {
      const s = i ? 'L' : 'R'
      const h = HANDS + i * 3
      const el = ELBOWS + i * 3
      const y = K[h + 1] + lift(K[h], K[h + 2])
      rig.reach(ARMS[i], K[h] * size, y, K[h + 2] * size, K[el], K[el + 1], K[el + 2])
      F[0] = i ? -0.15 : 0.15
      F[1] = -0.15
      rig.aimHand(s, F, N)
      const f = FEET + i * 3
      const kn = KNEES + i * 3
      rig.reach(
        LEGS[i],
        K[f] * size,
        K[f + 1] + lift(K[f], K[f + 2]),
        K[f + 2] * size,
        K[kn],
        K[kn + 1],
        K[kn + 2]
      )
      this.sole(rig, LEGS[i] + 2)
    }
  }

  /** Flat soles under a standing leg, and pointed toes behind a kneeling one. */
  private sole(rig: Rig, foot: number) {
    const { pos, rot, rest } = rig
    const c = (foot - 1) * 3
    const a = foot * 3
    const [x, y, z] = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]]
    const steep = ease((y / (Math.hypot(x, y, z) || 1) - 0.15) / 0.5)
    // The foot as it hangs from the shin, then as it stands on the ground.
    for (let k = 0; k < 4; k++) Q[k] = rot[foot * 4 + k]
    let dot = 0
    for (let k = 0; k < 4; k++) dot += Q[k] * rest.rot[foot * 4 + k]
    const g = dot < 0 ? -1 : 1
    let n = 0
    for (let k = 0; k < 4; k++) {
      Q[k] = Q[k] * (1 - steep) * g + rest.rot[foot * 4 + k] * steep
      n += Q[k] ** 2
    }
    n = 1 / Math.sqrt(n || 1)
    for (let k = 0; k < 4; k++) rot[foot * 4 + k] = Q[k] * n
    qlocal(rig.local, foot * 4, rot, (foot - 1) * 4, rot, foot * 4)
    rig.fk(foot, foot + 2)
  }
}

const SPINE = [BONE.Spine, BONE.Spine1, BONE.Spine2]
const ARMS = [BONE.R_UpperArm, BONE.L_UpperArm]
const LEGS = [BONE.R_Thigh, BONE.L_Thigh]
const STAND = new Float32Array(NB * 4)
const STAND_AT = [0, 0, 0]
const T = [0, 0, 0]
/** Rotates a vector by q into T. */
function turnVec(q: number[], vx: number, vy: number, vz: number) {
  const [x, y, z, w] = q
  const tx = 2 * (y * vz - z * vy)
  const ty = 2 * (z * vx - x * vz)
  const tz = 2 * (x * vy - y * vx)
  T[0] = vx + w * tx + y * tz - z * ty
  T[1] = vy + w * ty + z * tx - x * tz
  T[2] = vz + w * tz + x * ty - y * tx
}

/** Blends a pose into the rig's local rotations. */
export function mix(rig: Rig, local: Float32Array, hips: ArrayLike<number>, w: number) {
  for (let b = 0; b < NB; b++) {
    const o = b * 4
    let d = 0
    for (let k = 0; k < 4; k++) d += rig.local[o + k] * local[o + k]
    const g = d < 0 ? -w : w
    let n = 0
    for (let k = 0; k < 4; k++) {
      rig.local[o + k] = rig.local[o + k] * (1 - w) + local[o + k] * g
      n += rig.local[o + k] ** 2
    }
    n = 1 / Math.sqrt(n || 1)
    for (let k = 0; k < 4; k++) rig.local[o + k] *= n
  }
  for (let k = 0; k < 3; k++) rig.hips[k] += (hips[k] - rig.hips[k]) * w
}
