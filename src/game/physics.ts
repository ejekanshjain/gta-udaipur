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
  /** For ray casts that should only see the ground, buildings, and bridges. */
  rayWorld: bits(0xffff, 0x0001),
  /** For taking cover: buildings and vehicles. */
  rayCover: bits(0xffff, 0x0003),
  /** For the camera: vehicles only. */
  rayVehicle: bits(0xffff, 0x0002),
  /** For bullets: buildings, vehicles, and props. People are tested separately. */
  rayShot: bits(0xffff, 0x0013)
}

/** Owns the Rapier world and the static colliders of nearby tiles and landmarks. */
export class Physics {
  readonly world: RAPIER.World
  readonly events = new RAPIER.EventQueue(true)
  private readonly statics = new Map<string, RAPIER.RigidBody>()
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

  addStatic(key: string, c: Collision) {
    if (this.statics.has(key) || !c.index.length) return
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    this.world.createCollider(
      RAPIER.ColliderDesc.trimesh(c.pos, c.index)
        .setFriction(0.9)
        .setRestitution(0.05)
        .setCollisionGroups(GROUP.world),
      body
    )
    this.statics.set(key, body)
  }

  removeStatic(key: string) {
    const b = this.statics.get(key)
    if (!b) return
    this.world.removeRigidBody(b)
    this.statics.delete(key)
  }

  hasStatic(key: string) {
    return this.statics.has(key)
  }

  /** Makes shapes added since the last step visible to ray casts, without moving anything. */
  refresh() {
    this.world.timestep = 1e-6
    this.world.step(this.events)
    this.world.timestep = Physics.STEP
  }

  /** Runs as many fixed steps as the frame needs. before runs ahead of each step. Returns the leftover fraction for smoothing. */
  step(dt: number, before: (h: number) => void) {
    this.left = Math.min(this.left + dt, Physics.STEP * 4)
    while (this.left >= Physics.STEP) {
      before(Physics.STEP)
      this.world.step(this.events)
      this.left -= Physics.STEP
    }
    return this.left / Physics.STEP
  }
}
