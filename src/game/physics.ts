import RAPIER from '@dimforge/rapier3d-compat'
import type { Collision } from '../world/tile'

/** Collision groups. The high 16 bits are what a shape is, and the low 16 bits are what it touches. */
const bits = (is: number, hits: number) => (is << 16) | hits
export const GROUP = {
  world: bits(0x0001, 0xffff),
  vehicle: bits(0x0002, 0xffff),
  person: bits(0x0004, 0x0003),
  ragdoll: bits(0x0008, 0x0003),
  prop: bits(0x0010, 0xffff),
  /** Awnings and other thin roofs, which only the camera's rays see. */
  shade: bits(0x0020, 0x8000),
  /** For ray casts that should only see the ground, buildings, and bridges. */
  rayWorld: bits(0xffff, 0x0001),
  /** For taking cover: buildings and vehicles. */
  rayCover: bits(0xffff, 0x0003),
  /** For the camera: buildings and awnings. */
  rayCamera: bits(0xffff, 0x0021),
  /** For the camera: awnings only. */
  rayShade: bits(0xffff, 0x0020),
  /** What the view keeps clear of while you aim: the same, and vehicles. */
  rayAim: bits(0xffff, 0x0023),
  /** For the camera: vehicles only. */
  rayVehicle: bits(0xffff, 0x0002),
  /** For bullets: buildings, vehicles, and props. People are tested separately. */
  rayShot: bits(0xffff, 0x0013)
}

/** Ragdoll parts that a vehicle struck, by body handle, and that vehicle's body. The two don't touch while the entry lasts. */
export const PASSING = new Map<number, number>()
export const HOOKS: RAPIER.PhysicsHooks = {
  filterContactPair: (_a, _b, a, b) =>
    PASSING.get(a) === b || PASSING.get(b) === a ? null : RAPIER.SolverFlags.COMPUTE_IMPULSE,
  filterIntersectionPair: () => true
}

/** Indices of a static shape that go in at once. Building the search tree for them takes about 2 ms. */
const PIECE = 6000

/** Owns the Rapier world and the static colliders of nearby tiles and landmarks. */
export class Physics {
  readonly world: RAPIER.World
  readonly events = new RAPIER.EventQueue(true)
  private readonly statics = new Map<string, RAPIER.RigidBody>()
  /** Shapes that are still going in, and how many of their indices are done. */
  private readonly growing = new Map<string, { body: RAPIER.RigidBody; at: number }>()
  private left = 0
  /** Fixed step in seconds. */
  static readonly STEP = 1 / 60

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    this.world.timestep = Physics.STEP
  }

  static async create() {
    await RAPIER.init()
    return new Physics()
  }

  /** Adds the next piece of a large shape, and keeps the frame short. The shape counts as solid once it is whole. */
  growStatic(key: string, c: Collision) {
    if (this.statics.has(key) || !c.index.length) return
    let g = this.growing.get(key)
    if (!g) {
      g = { body: this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), at: 0 }
      this.growing.set(key, g)
    }
    const shades = c.shades ?? c.index.length
    const thin = g.at >= shades
    const end = Math.min(g.at + PIECE, thin ? c.index.length : shades)
    const part = c.index.subarray(g.at, end)
    let low = part[0]
    let high = low
    for (const v of part) {
      if (v < low) low = v
      if (v > high) high = v
    }
    this.world.createCollider(
      RAPIER.ColliderDesc.trimesh(
        c.pos.subarray(low * 3, high * 3 + 3),
        part.map(v => v - low)
      )
        .setFriction(0.9)
        .setRestitution(0.05)
        .setCollisionGroups(thin ? GROUP.shade : GROUP.world),
      g.body
    )
    g.at = end
    if (g.at < c.index.length) return
    this.growing.delete(key)
    this.statics.set(key, g.body)
  }

  addStatic(key: string, c: Collision) {
    while (!this.statics.has(key) && c.index.length) this.growStatic(key, c)
  }

  removeStatic(key: string) {
    const b = this.statics.get(key) ?? this.growing.get(key)?.body
    if (!b) return
    this.world.removeRigidBody(b)
    this.statics.delete(key)
    this.growing.delete(key)
  }

  hasStatic(key: string) {
    return this.statics.has(key)
  }

  /** Makes shapes added since the last step visible to ray casts, without moving anything. */
  refresh() {
    this.world.timestep = 1e-6
    this.world.step(this.events, HOOKS)
    this.world.timestep = Physics.STEP
  }

  /** Runs as many fixed steps as the frame needs. before runs ahead of each step. Returns the leftover fraction for smoothing. */
  step(dt: number, before: (h: number) => void) {
    this.left = Math.min(this.left + dt, Physics.STEP * 3)
    while (this.left >= Physics.STEP) {
      before(Physics.STEP)
      this.world.step(this.events, HOOKS)
      this.left -= Physics.STEP
    }
    return this.left / Physics.STEP
  }
}
