import type * as THREE from 'three'
import type { LookId } from '../../people'
import type { Game } from '../game'
import type { Npc } from '../npc'
import { other } from '../roads'
import type { VoiceId } from '../talk/script'
import { type PropKind, prop } from './props'
import type { SceneKind } from './schedule'

/** A place at the side of a street. (dx, dz) runs along it, and side says which kerb. */
export interface Spot {
  edge: number
  s: number
  x: number
  z: number
  dx: number
  dz: number
  side: number
}

const O = { x: 0, z: 0, dx: 0, dz: 0 }
const HEADING = Math.atan2

/**
 * One happening on the street, with its people and things. Positions are metres along the street and metres from the
 * spot towards the road. A scene owns its people until it ends, then they walk off like everyone else.
 */
export class Stage {
  readonly people: Npc[] = []
  readonly things: THREE.Object3D[] = []
  /** What each person does by themselves, every frame. People without an entry stand still. */
  readonly acts = new Map<Npc, (dt: number) => void>()
  /** Runs every frame. Return true to end the scene. */
  tick: ((dt: number) => boolean | undefined) | null = null
  /** Runs once when the scene ends or goes away. */
  readonly ends: (() => void)[] = []
  over = false
  /** Seconds since it began. */
  t = 0
  /** Middle of the scene, which moves with a procession. */
  x: number
  z: number

  constructor(
    readonly g: Game,
    readonly kind: SceneKind,
    readonly spot: Spot
  ) {
    this.x = spot.x
    this.z = spot.z
  }

  /** World position of a point: along the street, and out towards the road. */
  at(along: number, out: number) {
    const { x, z, dx, dz, side } = this.spot
    return { x: x + dx * along + dz * side * out, z: z + dz * along - dx * side * out }
  }

  /** Heading that looks towards the road, turned by an angle. */
  facing(turn = 0) {
    const { dx, dz, side } = this.spot
    return HEADING(dz * side, -dx * side) + turn
  }

  person(look: LookId, along: number, out: number, turn = 0, voice?: VoiceId) {
    let p = this.at(along, out)
    // Step out towards the road, or back from it, to the nearest place with room to stand.
    const full = (x: number, z: number) =>
      this.g.occupancy.blocked(x, z) ||
      this.g.solidAt(x, z, this.g.surface(x, z)) ||
      this.g.crowd.space.taken(x, z, 0.25)
    if (full(p.x, p.z)) {
      const step = [0.5, -0.5, 1, -1, 1.5, -1.5, 2, 2.5, 3].find(k => {
        const q = this.at(along, out + k)
        return !full(q.x, q.z)
      })
      p = step === undefined ? { x: this.spot.x, z: this.spot.z } : this.at(along, out + step)
    }
    const n = this.g.crowd.spawnNpc(look, p.x, p.z, this.facing(turn))
    if (voice) this.g.talk.cast(n, voice)
    this.people.push(n)
    return n
  }

  put(k: PropKind, along: number, out: number, turn = 0) {
    const o = prop(k)
    const p = this.at(along, out)
    o.position.set(p.x, this.g.surface(p.x, p.z), p.z)
    o.rotation.y = this.facing(turn)
    this.g.life.group.add(o)
    this.things.push(o)
    return o
  }

  /** Hangs something on a person: in a hand, or on the head or chest. */
  give(n: Npc, k: PropKind, where: 'r' | 'l' | 'head' | 'spine' = 'r') {
    const o = prop(k)
    if (where === 'r' || where === 'l') n.person.hold(o, where)
    else n.person.bone(where).add(o)
    return o
  }

  /** True while someone still plays their part. */
  free(n: Npc) {
    return !n.gone && n.alive && n.mood === 'calm' && n.downFor === 0
  }

  dispose() {
    for (const f of this.ends.splice(0)) f()
    for (const o of this.things.splice(0)) o.removeFromParent()
  }
}

const N = 160
const GAP = 0.5

/**
 * A line of people who follow a leader through the streets. The leader leaves a trail, and everyone else walks a fixed
 * distance behind on it, so the line bends round corners like a real procession.
 */
export class Procession {
  private readonly trail = new Float32Array(N * 2)
  private head = 0
  private edge: number
  private node: number
  private s: number
  private rest = 0
  private readonly p = { x: 0, z: 0, dx: 0, dz: 0 }

  constructor(
    private readonly g: Game,
    spot: Spot,
    /** Metres from the middle of the road, to the left of travel. */
    private readonly off: number,
    readonly pace: number,
    private readonly widest = 8
  ) {
    const w = g.world
    this.edge = spot.edge
    this.node = Math.random() < 0.5 ? w.edgeA[spot.edge] : w.edgeB[spot.edge]
    this.s = spot.s
    // The line starts already formed, back along the street.
    const toB = this.node === w.edgeB[this.edge]
    const len = w.edgeLen[this.edge]
    for (let i = 0; i < N; i++) {
      const s = spot.s - (toB ? 1 : -1) * (N - 1 - i) * GAP
      w.along(this.edge, Math.min(len, Math.max(0, s)), O)
      const over = s < 0 ? s : s > len ? s - len : 0
      this.trail[i * 2] = O.x + O.dx * over + O.dz * off * (toB ? 1 : -1)
      this.trail[i * 2 + 1] = O.z + O.dz * over - O.dx * off * (toB ? 1 : -1)
    }
    this.head = N - 1
  }

  /** Moves the leader's mark ahead. */
  advance(dt: number) {
    const { g } = this
    const w = g.world
    const toB = this.node === w.edgeB[this.edge]
    this.s += (toB ? 1 : -1) * this.pace * dt
    this.rest += this.pace * dt
    const len = w.edgeLen[this.edge]
    if (this.s > len || this.s < 0) {
      const list = w
        .edgesAt(this.node)
        .filter(e => e !== this.edge && w.edgeClass[e] <= this.widest && !w.deck[e])
      const e = list.length ? list[Math.floor(Math.random() * list.length)] : this.edge
      this.s = w.edgeA[e] === this.node ? 0 : w.edgeLen[e]
      this.edge = e
      this.node = other(w, e, this.node)
    }
    if (this.rest < GAP) return
    this.rest -= GAP
    w.along(this.edge, Math.max(0, Math.min(w.edgeLen[this.edge], this.s)), O)
    const k = this.node === w.edgeB[this.edge] ? 1 : -1
    this.head = (this.head + 1) % N
    this.trail[this.head * 2] = O.x + O.dz * this.off * k
    this.trail[this.head * 2 + 1] = O.z - O.dx * this.off * k
  }

  /** The point some metres behind the leader and to the left of the line. The result is reused. */
  point(back: number, side = 0) {
    const f = Math.min(N - 3, back / GAP + this.rest / GAP)
    const i = Math.floor(f)
    const t = f - i
    const a = ((this.head - i + N) % N) * 2
    const b = ((this.head - i - 1 + N) % N) * 2
    const { trail: r, p } = this
    const [x, z] = [r[a] + (r[b] - r[a]) * t, r[a + 1] + (r[b + 1] - r[a + 1]) * t]
    const [dx, dz] = [r[a] - r[b], r[a + 1] - r[b + 1]]
    const l = Math.hypot(dx, dz) || 1
    p.dx = dx / l
    p.dz = dz / l
    p.x = x + p.dz * side
    p.z = z - p.dx * side
    return p
  }

  /** Keeps someone at their place in the line. */
  follow(n: Npc, back: number, side: number, dt: number) {
    const p = this.point(back, side)
    const d = Math.hypot(p.x - n.pos.x, p.z - n.pos.z)
    if (d < 0.25) {
      n.halt(dt)
      return
    }
    n.moveTo(p.x, p.z, d > 3 ? Math.max(3.2, this.pace * 1.6) : this.pace * (0.85 + d * 0.35), dt)
  }
}
