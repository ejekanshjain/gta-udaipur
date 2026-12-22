import { qaxis, qmul, type Rig } from './rig'
import { BONE } from './skeleton'

const Q = [0, 0, 0, 1]
const F = [0, 0, 0, 1]
const LEGS = [BONE.L_Thigh, BONE.R_Thigh]

interface Foot {
  /** Where the ankle stands in the world. */
  x: number
  z: number
  /** Where the running step began. */
  fromX: number
  fromZ: number
  /** Progress of a step from 0 to 1, or -1 while the foot stands. */
  step: number
  /** Heading of the body when the foot came down. */
  yaw: number
  fromYaw: number
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/**
 * Keeps both feet on the ground and steps them after the body, for fighting stances and stumbles where no walk clip
 * fits. A foot stays exactly where it stands until the body leaves it behind, then it takes one clear step.
 */
export class Footwork {
  readonly feet: [Foot, Foot] = [foot(), foot()]
  /** Whether the feet were placed by this class in the last frame. */
  active = false
  /** Seconds one step takes, and how high it lifts. */
  pace = 0.2
  lift = 0.07
  /** How far a foot may fall behind before it steps, in metres. */
  slack = 0.1
  /** How far a foot may trail at all, and how far the hips may sink to reach it. */
  trail = 0.32
  sink = 0.12

  /** Remembers where the feet are while something else moves them, so taking over never pops. */
  follow(rig: Rig, e: ArrayLike<number>, scale: number) {
    this.active = false
    const yaw = Math.atan2(e[8], e[10])
    for (let i = 0; i < 2; i++) {
      const a = (LEGS[i] + 2) * 3
      const f = this.feet[i]
      const x = rig.pos[a] * scale
      const z = rig.pos[a + 2] * scale
      f.x = e[12] + x * e[0] + z * e[8]
      f.z = e[14] + x * e[2] + z * e[10]
      f.yaw = yaw
      f.step = -1
    }
  }

  /** Starts a step with the left (0) or right (1) foot now. */
  start(i: number) {
    const f = this.feet[i]
    f.step = 0
    f.fromX = f.x
    f.fromZ = f.z
    f.fromYaw = f.yaw
  }

  /**
   * Moves the posed feet to their places. The pose says where each foot belongs under the body, and leadX and leadZ say
   * how far ahead of it, in the world, a step should land.
   */
  apply(
    rig: Rig,
    e: ArrayLike<number>,
    scale: number,
    dt: number,
    leadX: number,
    leadZ: number,
    ground: ((x: number, z: number) => number) | undefined
  ) {
    this.active = true
    const { pos, rest } = rig
    const yaw = Math.atan2(e[8], e[10])
    let worst = this.slack
    let next = -1
    let busy = false
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i]
      const a = (LEGS[i] + 2) * 3
      const x = pos[a] * scale
      const z = pos[a + 2] * scale
      const wx = e[12] + x * e[0] + z * e[8]
      const wz = e[14] + x * e[2] + z * e[10]
      // A kick lifts its own foot, which then comes down wherever the pose puts it.
      const free = pos[a + 1] > rest.pos[a + 1] + 0.09
      if (free) {
        f.x = wx
        f.z = wz
        f.yaw = yaw
        f.step = -1
        busy = true
        FREE[i] = 1
        continue
      }
      FREE[i] = 0
      if (f.step >= 0) {
        f.step = Math.min(1, f.step + dt / this.pace)
        const t = f.step * f.step * (3 - 2 * f.step)
        f.x = f.fromX + (wx + leadX - f.fromX) * t
        f.z = f.fromZ + (wz + leadZ - f.fromZ) * t
        f.yaw = f.fromYaw + wrap(yaw - f.fromYaw) * t
        if (f.step >= 1) f.step = -1
        else busy = true
      }
      // When the body shoots forward, both feet spring after it instead of staying behind.
      const lag = Math.hypot(wx - f.x, wz - f.z)
      if (lag > this.trail) {
        if (f.step < 0) this.start(i)
        const k = this.trail / lag
        f.x = wx + (f.x - wx) * k
        f.z = wz + (f.z - wz) * k
        busy = true
      }
      const off = Math.hypot(wx - f.x, wz - f.z) + Math.abs(wrap(yaw - f.yaw)) * 0.16
      if (f.step < 0 && off > worst) {
        worst = off
        next = i
      }
    }
    if (!busy && next >= 0) this.start(next)

    // Drop the hips until both legs can reach.
    let drop = 0
    for (let i = 0; i < 2; i++) {
      this.spot(rig, i, e, scale, ground)
      if (FREE[i]) continue
      const h = LEGS[i] * 3
      const long = (length(pos, h, h + 3) + length(pos, h + 3, h + 6)) * 0.985
      const flat = Math.hypot(pos[h] - AT[0], pos[h + 2] - AT[2])
      const high = AT[1] + Math.sqrt(Math.max(0.05, long * long - flat * flat))
      drop = Math.max(drop, pos[h + 1] - high)
    }
    if (drop > 0) {
      drop = Math.min(drop, this.sink)
      rig.hips[1] -= drop
      for (let k = 1; k < pos.length; k += 3) pos[k] -= drop
    }
    for (let i = 0; i < 2; i++) {
      if (FREE[i]) continue
      const f = this.feet[i]
      const top = LEGS[i]
      const o = (top + 2) * 4
      for (let k = 0; k < 4; k++) F[k] = rig.rot[o + k]
      this.spot(rig, i, e, scale, ground)
      const turn = wrap(f.yaw - yaw)
      // The knee points where the foot does.
      const s = Math.sin(turn * 0.6)
      const c = Math.cos(turn * 0.6)
      const side = i ? -0.16 : 0.16
      rig.reach(top, AT[0], AT[1], AT[2], side * c + s, 0.1, c - side * s)
      qaxis(Q, 0, 1, 0, turn)
      qmul(rig.rot, o, Q, 0, F, 0)
      // Toes point down as the foot leaves the ground.
      if (f.step >= 0) {
        qaxis(
          Q,
          Math.cos(turn),
          0,
          -Math.sin(turn),
          0.5 * Math.sin(Math.min(1, f.step * 1.6) * Math.PI)
        )
        qmul(rig.rot, o, Q, 0, rig.rot, o)
      }
      rig.relocal(top + 2)
      rig.fk(top + 2, top + 4)
    }
  }

  /** Puts a foot's place into AT, in the person's own space. */
  private spot(
    rig: Rig,
    i: number,
    e: ArrayLike<number>,
    scale: number,
    ground: ((x: number, z: number) => number) | undefined
  ) {
    const f = this.feet[i]
    const dx = f.x - e[12]
    const dz = f.z - e[14]
    AT[0] = (dx * e[0] + dz * e[2]) / scale
    AT[2] = (dx * e[8] + dz * e[10]) / scale
    const base = ground ? Math.min(0.4, Math.max(-0.4, ground(f.x, f.z) - e[13])) : 0
    const up = f.step >= 0 ? Math.sin(f.step * Math.PI) * this.lift : 0
    AT[1] = rig.rest.pos[(LEGS[i] + 2) * 3 + 1] + (base + up) / scale
  }
}

const AT = [0, 0, 0]
const FREE = [0, 0]
function foot(): Foot {
  return { x: 0, z: 0, fromX: 0, fromZ: 0, step: -1, yaw: 0, fromYaw: 0 }
}
const length = (p: ArrayLike<number>, a: number, b: number) =>
  Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2])
