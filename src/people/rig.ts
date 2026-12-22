import { BONE, NB, PARENT } from './skeleton'

type A = Float32Array | number[]

/** out = a * b. out may be a or b. */
export function qmul(out: A, o: number, a: A, i: number, b: A, j: number) {
  const ax = a[i]
  const ay = a[i + 1]
  const az = a[i + 2]
  const aw = a[i + 3]
  const bx = b[j]
  const by = b[j + 1]
  const bz = b[j + 2]
  const bw = b[j + 3]
  out[o] = aw * bx + ax * bw + ay * bz - az * by
  out[o + 1] = aw * by - ax * bz + ay * bw + az * bx
  out[o + 2] = aw * bz + ax * by - ay * bx + az * bw
  out[o + 3] = aw * bw - ax * bx - ay * by - az * bz
}

/** out = inverse(a) * b. */
export function qlocal(out: A, o: number, a: A, i: number, b: A, j: number) {
  Q[0] = -a[i]
  Q[1] = -a[i + 1]
  Q[2] = -a[i + 2]
  Q[3] = a[i + 3]
  qmul(out, o, Q, 0, b, j)
}

/** Rotates the vector at v[j] by the quaternion at q[i]. */
export function qrot(out: A, o: number, q: A, i: number, v: A, j: number) {
  const x = q[i]
  const y = q[i + 1]
  const z = q[i + 2]
  const w = q[i + 3]
  const vx = v[j]
  const vy = v[j + 1]
  const vz = v[j + 2]
  const tx = 2 * (y * vz - z * vy)
  const ty = 2 * (z * vx - x * vz)
  const tz = 2 * (x * vy - y * vx)
  out[o] = vx + w * tx + y * tz - z * ty
  out[o + 1] = vy + w * ty + z * tx - x * tz
  out[o + 2] = vz + w * tz + x * ty - y * tx
}

/** Shortest rotation that turns direction a into direction b. Neither needs unit length. */
export function qbetween(
  out: A,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number
) {
  const k = Math.sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz))
  let w = k + ax * bx + ay * by + az * bz
  let x = ay * bz - az * by
  let y = az * bx - ax * bz
  let z = ax * by - ay * bx
  if (w < 1e-6 * k) {
    w = 0
    x = Math.abs(ax) > Math.abs(az) ? -ay : 0
    y = Math.abs(ax) > Math.abs(az) ? ax : -az
    z = Math.abs(ax) > Math.abs(az) ? 0 : ay
  }
  const n = 1 / (Math.hypot(x, y, z, w) || 1)
  out[0] = x * n
  out[1] = y * n
  out[2] = z * n
  out[3] = w * n
}

export function qaxis(out: A, x: number, y: number, z: number, angle: number) {
  const s = Math.sin(angle / 2)
  out[0] = x * s
  out[1] = y * s
  out[2] = z * s
  out[3] = Math.cos(angle / 2)
}

const Q = [0, 0, 0, 1]
const R = [0, 0, 0, 1]

/** The bind pose of one body type, with joint offsets from each parent. */
export class Rest {
  readonly pos = new Float32Array(NB * 3)
  readonly rot = new Float32Array(NB * 4)
  readonly offset = new Float32Array(NB * 3)
  readonly local = new Float32Array(NB * 4)

  /** bind holds x, y, z, qx, qy, qz, qw per bone in metres. */
  constructor(bind: Float32Array) {
    for (let b = 0; b < NB; b++) {
      for (let k = 0; k < 3; k++) this.pos[b * 3 + k] = bind[b * 7 + k]
      for (let k = 0; k < 4; k++) this.rot[b * 4 + k] = bind[b * 7 + 3 + k]
      const p = PARENT[b]
      if (p < 0) {
        this.local.set(this.rot.subarray(0, 4), 0)
        continue
      }
      qlocal(this.local, b * 4, this.rot, p * 4, this.rot, b * 4)
      const d = [0, 1, 2].map(k => this.pos[b * 3 + k] - this.pos[p * 3 + k])
      const inv = [
        -this.rot[p * 4],
        -this.rot[p * 4 + 1],
        -this.rot[p * 4 + 2],
        this.rot[p * 4 + 3]
      ]
      qrot(this.offset, b * 3, inv, 0, d, 0)
    }
  }

  get hipHeight() {
    return this.pos[1]
  }
}

/** One posed skeleton. local and hips are the inputs. fk() fills the root-space joints. */
export class Rig {
  readonly local = new Float32Array(NB * 4)
  readonly hips = new Float32Array(3)
  readonly pos = new Float32Array(NB * 3)
  readonly rot = new Float32Array(NB * 4)

  constructor(public rest: Rest) {
    this.local.set(rest.local)
    this.hips.set(rest.pos.subarray(0, 3))
  }

  /** Recomputes bones from first up to but not including end. */
  fk(first = 0, end = NB) {
    const { pos, rot, local, hips } = this
    const { offset } = this.rest
    for (let b = first; b < end; b++) {
      const p = PARENT[b]
      if (p < 0) {
        for (let k = 0; k < 3; k++) pos[k] = hips[k]
        for (let k = 0; k < 4; k++) rot[k] = local[k]
        continue
      }
      qmul(rot, b * 4, rot, p * 4, local, b * 4)
      qrot(pos, b * 3, rot, p * 4, offset, b * 3)
      pos[b * 3] += pos[p * 3]
      pos[b * 3 + 1] += pos[p * 3 + 1]
      pos[b * 3 + 2] += pos[p * 3 + 2]
    }
  }

  /** Turns a bone by the root-space rotation q, scaled by weight, then updates it and the run of bones to end. */
  turn(b: number, q: A, weight: number, end: number) {
    let { 0: x, 1: y, 2: z, 3: w } = q
    if (w < 0) {
      x = -x
      y = -y
      z = -z
      w = -w
    }
    x *= weight
    y *= weight
    z *= weight
    w = 1 - weight + w * weight
    const n = 1 / Math.hypot(x, y, z, w)
    R[0] = x * n
    R[1] = y * n
    R[2] = z * n
    R[3] = w * n
    qmul(this.rot, b * 4, R, 0, this.rot, b * 4)
    this.relocal(b)
    this.fk(b, end)
  }

  /** Rebuilds a bone's local rotation from its root-space rotation. */
  relocal(b: number) {
    const p = PARENT[b]
    if (p < 0) for (let k = 0; k < 4; k++) this.local[k] = this.rot[k]
    else qlocal(this.local, b * 4, this.rot, p * 4, this.rot, b * 4)
  }

  /**
   * Two-bone IK. Moves the hand or foot at the end of a limb to a root-space point.
   * top is the upper arm or thigh. The pole pulls the elbow or knee towards a direction.
   */
  reach(
    top: number,
    x: number,
    y: number,
    z: number,
    px: number,
    py: number,
    pz: number,
    weight = 1
  ) {
    const { pos } = this
    const mid = top + 1
    const tip = top + 2
    const end = top === BONE.L_UpperArm || top === BONE.R_UpperArm ? top + 13 : top + 4
    const ax = pos[top * 3]
    const ay = pos[top * 3 + 1]
    const az = pos[top * 3 + 2]
    if (weight < 1) {
      x = pos[tip * 3] + (x - pos[tip * 3]) * weight
      y = pos[tip * 3 + 1] + (y - pos[tip * 3 + 1]) * weight
      z = pos[tip * 3 + 2] + (z - pos[tip * 3 + 2]) * weight
    }
    const l1 = dist(pos, top, mid)
    const l2 = dist(pos, mid, tip)
    let dx = x - ax
    let dy = y - ay
    let dz = z - az
    const raw = Math.hypot(dx, dy, dz) || 1e-6
    const d = Math.min(Math.max(raw, Math.abs(l1 - l2) + 0.01), (l1 + l2) * 0.998)
    dx /= raw
    dy /= raw
    dz /= raw
    // Pole made perpendicular to the limb.
    const k = px * dx + py * dy + pz * dz
    px -= k * dx
    py -= k * dy
    pz -= k * dz
    const pn = Math.hypot(px, py, pz) || 1
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    const out = Math.sqrt(Math.max(0, l1 * l1 - along * along)) / pn
    qbetween(
      T,
      pos[mid * 3] - ax,
      pos[mid * 3 + 1] - ay,
      pos[mid * 3 + 2] - az,
      dx * along + px * out,
      dy * along + py * out,
      dz * along + pz * out
    )
    this.turn(top, T, 1, end)
    const mx = pos[mid * 3]
    const my = pos[mid * 3 + 1]
    const mz = pos[mid * 3 + 2]
    qbetween(
      T,
      pos[tip * 3] - mx,
      pos[tip * 3 + 1] - my,
      pos[tip * 3 + 2] - mz,
      ax + dx * d - mx,
      ay + dy * d - my,
      az + dz * d - mz
    )
    this.turn(mid, T, 1, end)
  }

  /** Points a hand's fingers along f with the palm facing p. */
  aimHand(s: 'L' | 'R', f: A, p: A, weight = 1) {
    const h = BONE[`${s}_Hand`]
    const { pos } = this
    const m = BONE[`${s}_Finger2`] * 3
    const i = BONE[`${s}_Finger1`] * 3
    const k = BONE[`${s}_Finger4`] * 3
    qbetween(
      T,
      pos[m] - pos[h * 3],
      pos[m + 1] - pos[h * 3 + 1],
      pos[m + 2] - pos[h * 3 + 2],
      f[0],
      f[1],
      f[2]
    )
    this.turn(h, T, weight, h + 11)
    // Palm normal: from the knuckle line crossed with the finger direction.
    const ax = pos[i] - pos[k]
    const ay = pos[i + 1] - pos[k + 1]
    const az = pos[i + 2] - pos[k + 2]
    const sg = s === 'L' ? 1 : -1
    const nx = sg * (f[1] * az - f[2] * ay)
    const ny = sg * (f[2] * ax - f[0] * az)
    const nz = sg * (f[0] * ay - f[1] * ax)
    const n = Math.hypot(nx, ny, nz) || 1
    const l = Math.hypot(f[0], f[1], f[2]) || 1
    const c = (nx * p[0] + ny * p[1] + nz * p[2]) / n
    const t =
      ((ny * p[2] - nz * p[1]) * f[0] +
        (nz * p[0] - nx * p[2]) * f[1] +
        (nx * p[1] - ny * p[0]) * f[2]) /
      (n * l)
    qaxis(T, f[0] / l, f[1] / l, f[2] / l, Math.atan2(t, c))
    this.turn(h, T, weight, h + 11)
  }
}

const T = [0, 0, 0, 1]
const dist = (p: Float32Array, a: number, b: number) =>
  Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2])
