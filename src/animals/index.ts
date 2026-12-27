import * as THREE from 'three'
import { file } from '../file'
import { Animal, type Env, type Rein, type Zone } from './animal'
import { Birds, Flock } from './flock'
import { type AnimalKind, KINDS } from './kinds'
import { Rig } from './pose'
import { boneTexture, fetchPack, Herd, loadSkin, type Pack, ROWS } from './render'
import { Soaring } from './soar'
import type { Sound } from './voice'

export type { AnimalKind, Env, Rein, Sound, Zone }
export { Animal, Flock }

/** Distances in metres at which animals switch to coarser meshes, and at which they vanish. */
const LEVELS = [13, 36]
const FAR = 230
const FAR_BIRDS = 160
/** Animals this close keep casting shadows when they are off screen. */
const SHADOW = 24

/** Every cow, dog, camel, and pigeon in the city. Add `group` to the scene and call `update` once a frame. */
export class Animals {
  readonly group = new THREE.Group()
  private readonly live = new Set<Animal>()
  private readonly flocks = new Set<Flock>()
  private readonly rigs = new Map<AnimalKind, Rig>()
  private readonly herds = new Map<AnimalKind, Herd>()
  private readonly birds: Birds
  private readonly free: number[] = Array.from({ length: ROWS }, (_, i) => ROWS - 1 - i)
  private readonly frustum = new THREE.Frustum()
  private readonly clip = new THREE.Matrix4()
  private readonly ball = new THREE.Sphere()
  private readonly eye = new THREE.Vector3()
  /** Milliseconds the last update took. */
  cost = 0
  private env: Env = {
    ground: () => 0,
    water: () => Number.NEGATIVE_INFINITY,
    blocked: () => false,
    parked: () => false
  }

  /** Birds overhead. */
  readonly soaring = new Soaring(this.env, new THREE.Vector3())

  private constructor(pack: Pack, skins: Map<string, THREE.Texture>) {
    this.group.name = 'animals'
    const skin = (kind: string) => {
      const t = skins.get(kind)
      if (!t) throw new Error(`The animal file has no ${kind} texture.`)
      return t
    }
    for (const kind of Object.keys(KINDS) as AnimalKind[]) {
      const b = pack.kinds.get(kind)
      if (!b) throw new Error(`The animal file has no ${kind} model.`)
      const k = KINDS[kind]
      this.rigs.set(kind, new Rig(b))
      const herd = new Herd(pack, b, skin(kind), new THREE.Vector4(...k.look), !!k.cards)
      this.herds.set(kind, herd)
      this.group.add(...herd.meshes)
    }
    this.birds = new Birds(pack, skin('pigeon'), skin('pigeon_wings'))
    this.group.add(...this.birds.meshes)
  }

  static async load() {
    const loader = new THREE.TextureLoader()
    const pack = await fetchPack(file('animals/animals.bin'))
    const skins = await Promise.all(
      [...pack.kinds.values()].map(
        async b => [b.kind, await loadSkin(loader, file(`animals/${b.texture}`))] as const
      )
    )
    return new Animals(pack, new Map(skins))
  }

  setWorld(env: Env) {
    Object.assign(this.env, env)
  }

  /** young makes a calf, a kid, or a pup. */
  create(kind: AnimalKind, x: number, z: number, heading: number, seed: number, young = false) {
    const row = this.free.pop()
    if (row === undefined)
      throw new Error(
        `The city holds at most ${ROWS} animals. Remove one before you add a ${kind}.`
      )
    const a = new Animal(kind, this.rigs.get(kind) as Rig, this.env, x, z, heading, seed, young)
    a.row = row
    a.dress()
    this.live.add(a)
    return a
  }

  flock(x: number, z: number, count: number) {
    const f = new Flock(this.env, x, z, count)
    this.flocks.add(f)
    return f
  }

  remove(a: Animal | Flock) {
    if (a instanceof Flock) this.flocks.delete(a)
    else if (this.live.delete(a)) this.free.push(a.row)
  }

  get all(): ReadonlySet<Animal> {
    return this.live
  }

  update(dt: number, camera: THREE.Camera, threats: Float32Array, count: number) {
    const began = performance.now()
    const step = Math.min(dt, 0.1)
    camera.updateMatrixWorld()
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.clip, camera.coordinateSystem, camera.reversedDepth)
    // Vertices stay close to the group origin, which keeps them exact far from the city centre.
    const g = this.group.position
    g.set(
      Math.round(this.eye.x / 32) * 32,
      Math.round(this.eye.y / 32) * 32,
      Math.round(this.eye.z / 32) * 32
    )
    for (const h of this.herds.values()) h.begin()
    let drawn = 0
    for (const a of this.live) {
      a.move(step, threats, count)
      const d = a.position.distanceTo(this.eye)
      if (d > FAR) continue
      const size = Math.max(a.height, a.radius * 2)
      this.ball.center.copy(a.position)
      this.ball.center.y += a.height / 2
      this.ball.radius = size
      // Riders and carts hang on the bones, so those stay fresh out of sight.
      if (!a.rein && d > SHADOW && !this.frustum.intersectsSphere(this.ball)) continue
      a.animate(step, g.x, g.y, g.z)
      // Small animals switch sooner, since they cover less of the screen.
      if (d > SHADOW && a.rein && !this.frustum.intersectsSphere(this.ball)) continue
      const far = d / Math.max(0.45, Math.min(1.6, size / 1.6))
      this.herds.get(a.kind)?.add(far < LEVELS[0] ? 0 : far < LEVELS[1] ? 1 : 2, a.row)
      drawn = Math.max(drawn, a.row + 1)
    }
    for (const h of this.herds.values()) h.end()
    if (drawn) {
      boneTexture.clearUpdateRanges()
      boneTexture.needsUpdate = true
    }
    this.birds.begin()
    for (const f of this.flocks) {
      const d = f.position.distanceTo(this.eye)
      if (d > FAR) continue
      this.ball.center.copy(f.position)
      this.ball.radius = 26
      f.update(
        step,
        this.birds,
        g.x,
        g.y,
        g.z,
        threats,
        count,
        d < FAR_BIRDS && this.frustum.intersectsSphere(this.ball)
      )
    }
    this.soaring.update(step, this.birds, this.eye, g.x, g.y, g.z)
    this.birds.end()
    this.cost = performance.now() - began
  }
}
