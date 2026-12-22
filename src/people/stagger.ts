import { qaxis, type Rig } from './rig'
import { BONE, NB } from './skeleton'

/** Where a blow lands on someone who stays up. */
export type Zone = 'head' | 'chest' | 'gut'

const Q = [0, 0, 0, 1]
const FACE_END = BONE.REyeBlinkTop + 1
/** A jolt that peaks at the time tau and then dies away. */
const jolt = (t: number, tau: number) => (t > 0 ? (t / tau) * Math.exp(1 - t / tau) : 0)
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** The whole-body reaction to a blow that does not knock someone down. */
export class Stagger {
  /** Seconds the reaction takes. 0 means nothing is happening. */
  length = 0
  time = 0
  power = 0
  /** Direction of the blow over the ground, in the world. */
  x = 0
  z = 0
  private zone: Zone = 'chest'
  private side = 1

  get active() {
    return this.length > 0
  }

  start(x: number, z: number, power: number, zone: Zone) {
    this.x = x
    this.z = z
    this.power = Math.min(1, Math.max(0, power))
    this.zone = zone
    this.length = 0.45 + 0.45 * this.power
    this.time = 0
    this.side = Math.random() < 0.5 ? -1 : 1
    return this.length
  }

  /** How strongly the arms come up to guard, from 0 to 1. */
  get arms() {
    const t = this.time / this.length
    return smooth(0.18, 0.42, t) * (1 - smooth(0.72, 1, t)) * (0.7 + 0.3 * this.power)
  }

  /** Advances the clock. Returns whether the reaction is still running. */
  tick(dt: number) {
    this.time += dt
    if (this.time >= this.length) this.length = 0
    return this.active
  }

  /**
   * Bends a posed body. lx and lz are the blow's direction in the person's own space: left and forward.
   * The head answers first, then the chest, then the hips.
   */
  apply(rig: Rig, lx: number, lz: number) {
    const { time: t, power, zone, side } = this
    const fade = 1 - smooth(this.length * 0.6, this.length, t)
    const p = (0.4 + 0.6 * power) * fade
    const head = jolt(t, 0.055) * p
    const chest = jolt(t, 0.095) * p
    const slow = jolt(t, 0.16) * p
    // Weight shifts away from the blow and sinks into the knees.
    rig.hips[0] += lx * 0.07 * slow
    rig.hips[2] += lz * 0.07 * slow
    rig.hips[1] -= (zone === 'gut' ? 0.13 : 0.085) * slow + 0.035 * p
    rig.fk()
    // Tips the body along the blow. A belly blow folds it the other way.
    const lean = (bone: number, angle: number, end: number) => {
      qaxis(Q, lz, 0, -lx, angle)
      rig.turn(bone, Q, 1, end)
    }
    const spin = (bone: number, angle: number, end: number) => {
      qaxis(Q, 0, 1, 0, angle)
      rig.turn(bone, Q, 1, end)
    }
    // From the side, the body turns with the blow. From the front it goes either way.
    const twist = Math.abs(lx) > 0.5 ? Math.sign(lx) * (lz > 0 ? -1 : 1) : side
    if (zone === 'gut') {
      lean(BONE.Pelvis, -0.25 * slow, NB)
      lean(BONE.Spine1, -0.5 * slow, NB)
      lean(BONE.Spine2, -0.4 * chest, NB)
      lean(BONE.Neck, 0.3 * head - 0.3 * slow, FACE_END)
      spin(BONE.Spine1, 0.15 * twist * slow, NB)
    } else {
      const high = zone === 'head' ? 1 : 0.55
      lean(BONE.Pelvis, 0.12 * slow, NB)
      lean(BONE.Spine1, (zone === 'head' ? 0.22 : 0.34) * chest, NB)
      spin(BONE.Spine1, 0.3 * twist * chest, NB)
      spin(BONE.Spine2, 0.3 * twist * chest, NB)
      lean(BONE.Neck, 0.42 * high * head, FACE_END)
      lean(BONE.Head, 0.4 * high * head, FACE_END)
      spin(BONE.Head, 0.75 * high * twist * head, FACE_END)
    }
    // Arms fly out before they come up.
    for (const s of [-1, 1]) {
      const arm = s < 0 ? BONE.R_UpperArm : BONE.L_UpperArm
      qaxis(Q, -0.35, 0, s, (zone === 'gut' ? 0.15 : 0.5) * chest)
      rig.turn(arm, Q, 1, arm + 13)
      if (zone !== 'gut') continue
      // Both hands go to the belly.
      const c = BONE.Spine1 * 3
      rig.reach(
        arm,
        rig.pos[c] + s * 0.06,
        rig.pos[c + 1] - 0.02,
        rig.pos[c + 2] + 0.2,
        s * 0.8,
        -0.7,
        -0.2,
        Math.min(1, slow * 1.1)
      )
    }
  }
}
