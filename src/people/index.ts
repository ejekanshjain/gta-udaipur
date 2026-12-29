import * as THREE from 'three'
import { file } from '../file'
import { ACTIONS, type Action, type Move } from './actions'
import { Clips, type Sex } from './clips'
import { Look, type LookId, type LookInfo } from './look'
import { type Host, type Limb, LOD_CLOSE, type Mood, Person } from './person'
import type { Ragdoll } from './ragdoll'
import { Rest } from './rig'
import { leanSkinning } from './skinning'

export type { Anchor } from './actions'
export * from './gaits'
export type { GearSet } from './gear'
export { makeProp, type Prop } from './props'
export type { Zone } from './stagger'
export type { Action, Limb, LookId, Mood, Move }
export { ACTIONS, Person }
export type Area = 'old' | 'modern' | 'village' | 'tourist'

leanSkinning()

const SHADOWS = 18
/** Most people who show the finest model at once. Its rounded head only matters face to face. */
const FINE = 4
const V = new THREE.Vector3()
const F = new THREE.Vector3()

/** Owns every character: shared models, animation clips, and the per-frame update. */
export class People {
  readonly group = new THREE.Group()
  /** Looks for random pedestrians. */
  readonly crowd: LookId[]
  /** Ground height under a point. Set it to plant feet on slopes and steps. */
  ground?: (x: number, z: number) => number
  /** Milliseconds the last update took. */
  cost = 0
  private readonly people: Person[] = []
  private readonly looks = new Map<LookId, Look>()
  private readonly host: Host
  /** Every animation clip by name. */
  readonly clips: Clips
  private frame = 0
  /** How far shadows reach. It shrinks in a crush so at most SHADOWS people cast one. */
  private reach = 20
  /** How far the finest model reaches. It shrinks in a crush so that the nearest few keep it. */
  private round = LOD_CLOSE

  private constructor(clips: Clips, index: Record<LookId, LookInfo>) {
    this.group.name = 'people'
    this.clips = clips
    for (const [id, info] of Object.entries(index)) this.looks.set(id, new Look(id, info))
    this.crowd = Object.keys(index).filter(id => index[id].areas.length)
    for (const id in index) if (index[id].gear) this.looks.delete(id)
    const rests = new Map<Sex, Rest>()
    const people = this
    this.host = {
      clips,
      ragdolls: [] as Ragdoll[],
      headSize: 1,
      get ground() {
        return people.ground
      },
      look: id => {
        const l = this.looks.get(id)
        if (!l) throw new Error(`No look is called "${id}", so the person cannot be created.`)
        return l
      },
      rest: sex => {
        let r = rests.get(sex)
        if (!r) {
          r = new Rest(clips.binds[sex])
          rests.set(sex, r)
        }
        return r
      },
      remove: p => {
        const i = this.people.indexOf(p)
        if (i >= 0) this.people.splice(i, 1)
      }
    }
  }

  set headSize(k: number) {
    this.host.headSize = k
  }

  /** Loads the clips and the two heroes. Other looks load when they are first created or preloaded. */
  static async load(onProgress?: (done: number) => void) {
    let done = 0
    const step = <T>(v: T) => {
      onProgress?.(++done / 4)
      return v
    }
    const [clips, index] = await Promise.all([
      Clips.load(file('people/clips.bin')).then(step),
      fetch(file('people/index.json'))
        .then(r => r.json() as Promise<Record<LookId, LookInfo>>)
        .then(step)
    ])
    const p = new People(clips, index)
    await Promise.all(['veer', 'meera'].map(id => p.host.look(id).load().then(step)))
    return p
  }

  /** Fetches looks ahead of time so nobody pops in. */
  async preload(ids: LookId[]) {
    await Promise.all(ids.map(id => this.host.look(id).load()))
  }

  /** Everyone alive in the scene right now. */
  get live(): readonly Person[] {
    return this.people
  }

  /** Every look, for galleries and tests. */
  get all() {
    return [...this.looks.keys()]
  }

  info(id: LookId) {
    return this.host.look(id).info
  }

  crowdFor(area: Area) {
    return this.crowd.filter(id => this.info(id).areas.includes(area))
  }

  /** Everyone the streets of the city need, so nobody pops in later. */
  streetLooks() {
    return [...new Set([...this.crowdFor('old'), ...this.crowdFor('modern')])]
  }

  create(look: LookId, seed = Math.random()) {
    const p = new Person(this.host, look, seed)
    this.people.push(p)
    this.group.add(p.root)
    return p
  }

  /** Animates everyone. Far and unseen people update less often. */
  /** Whoever the camera looks out of, whose own arms must stay in the picture. */
  eyes: Person | null = null

  update(dt: number, camera: THREE.Camera) {
    const start = performance.now()
    this.frame++
    for (const d of this.host.ragdolls) d.update(dt)
    const eye = V.setFromMatrixPosition(camera.matrixWorld)
    let casters = 0
    let fine = 0
    const ahead = F.set(0, 0, -1).transformDirection(camera.matrixWorld)
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i]
      p.owed += dt
      const e = p.root.matrixWorld.elements
      const x = e[12] - eye.x
      const y = e[13] + 0.9 - eye.y
      const z = e[14] - eye.z
      const d = Math.hypot(x, y, z)
      const seen = d < 4 || (x * ahead.x + y * ahead.y + z * ahead.z) / d > 0.35
      const shadow = d < this.reach && (seen || d < 8)
      if (shadow) casters++
      // Anyone close to the lens opens up in the picture. Someone the lens is inside of is left out altogether.
      p.inLens = d < 0.3 && p !== this.eyes
      p.detail(d, shadow, seen ? this.round : 0)
      if (p.close) fine++
      const every = p.ragdolling ? 1 : !seen ? 10 : d < 18 ? 1 : d < 45 ? 2 : d < 90 ? 4 : 8
      if (every > 1 && (this.frame + i) % every) continue
      p.animate(Math.min(p.owed, 0.25))
      p.owed = 0
    }
    if (casters > SHADOWS) this.reach *= 0.94
    else if (casters < SHADOWS - 3) this.reach = Math.min(20, this.reach * 1.02)
    if (fine > FINE) this.round *= 0.94
    else if (fine < FINE) this.round = Math.min(LOD_CLOSE, this.round * 1.02)
    this.cost = performance.now() - start
  }

  dispose() {
    for (const p of [...this.people]) p.dispose()
    for (const l of this.looks.values()) l.dispose()
  }
}
