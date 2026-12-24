import RAPIER from '@dimforge/rapier3d-compat'

const GRAVITY = 9.81
const P = { x: 0, y: 0, z: 0 }
const Q = { x: 0, y: 0, z: 0 }

/** What the fleet knows about the world around it. */
export interface Env {
  /** Terrain height. */
  ground: (x: number, z: number) => number
  /** Surface height of the lake here, or -Infinity on land. */
  water: (x: number, z: number) => number
  /** 1 on roads and paving, 0 on loose ground. Everything counts as road when this is missing. */
  firm?: (x: number, z: number) => number
  /** False while the street here has no collision yet. Vehicles then rest on the bare ground height. */
  solid?: (x: number, z: number) => boolean
}

/** One rigid body read into plain numbers once a step, so the driving code never allocates. */
export class Frame {
  readonly p = { x: 0, y: 0, z: 0 }
  readonly q = { x: 0, y: 0, z: 0, w: 1 }
  readonly v = { x: 0, y: 0, z: 0 }
  readonly w = { x: 0, y: 0, z: 0 }
  readonly com = { x: 0, y: 0, z: 0 }
  /** Body axes in the world: left, up, forward. */
  readonly l = { x: 1, y: 0, z: 0 }
  readonly u = { x: 0, y: 1, z: 0 }
  readonly f = { x: 0, y: 0, z: 1 }
  /** Momentum added this step, so a crash can be told apart from our own forces. */
  readonly push = { x: 0, y: 0, z: 0 }

  constructor(
    readonly body: RAPIER.RigidBody,
    readonly mass: number,
    /** Moments about the left, up, and forward axes. */
    readonly inertia: { x: number; y: number; z: number }
  ) {}

  read() {
    const b = this.body
    b.translation(this.p)
    b.rotation(this.q)
    b.linvel(this.v)
    b.angvel(this.w)
    b.worldCom(this.com)
    const { x, y, z, w } = this.q
    this.l.x = 1 - 2 * (y * y + z * z)
    this.l.y = 2 * (x * y + z * w)
    this.l.z = 2 * (x * z - y * w)
    this.u.x = 2 * (x * y - z * w)
    this.u.y = 1 - 2 * (x * x + z * z)
    this.u.z = 2 * (y * z + x * w)
    this.f.x = 2 * (x * z + y * w)
    this.f.y = 2 * (y * z - x * w)
    this.f.z = 1 - 2 * (x * x + y * y)
    this.push.x = this.push.y = this.push.z = 0
  }

  get speed() {
    return this.v.x * this.f.x + this.v.y * this.f.y + this.v.z * this.f.z
  }

  /** Adds momentum at a world point. */
  impulse(x: number, y: number, z: number, px: number, py: number, pz: number) {
    P.x = x
    P.y = y
    P.z = z
    Q.x = px
    Q.y = py
    Q.z = pz
    this.body.applyImpulseAtPoint(P, Q, true)
    this.push.x += x
    this.push.y += y
    this.push.z += z
  }

  /** Adds momentum at the centre of mass. */
  centre(x: number, y: number, z: number) {
    P.x = x
    P.y = y
    P.z = z
    this.body.applyImpulse(P, true)
    this.push.x += x
    this.push.y += y
    this.push.z += z
  }

  /** Changes spin by an angular velocity given about the left, up, and forward axes. */
  spin(dl: number, du: number, df: number) {
    const { l, u, f, inertia: i } = this
    const [a, b, c] = [dl * i.x, du * i.y, df * i.z]
    P.x = l.x * a + u.x * b + f.x * c
    P.y = l.y * a + u.y * b + f.y * c
    P.z = l.z * a + u.z * b + f.z * c
    this.body.applyTorqueImpulse(P, true)
  }

  /** Spin about the left, up, and forward axes. */
  about(a: { x: number; y: number; z: number }) {
    return this.w.x * a.x + this.w.y * a.y + this.w.z * a.z
  }
}

export { GRAVITY }

const RAY = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })

export { RAY }
