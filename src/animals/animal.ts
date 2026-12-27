import * as THREE from 'three'
import { type AnimalKind, color, KINDS, type Kind } from './kinds'
import { COAT, type Fold, makePose, type Pose, type Rig, ROW, solve } from './pose'
import { bones } from './render'
import { CHEST, HEAD, PELVIS } from './rig'
import { type Sound, VOICES } from './voice'

export interface Env {
  ground: (x: number, z: number) => number
  water: (x: number, z: number) => number
  blocked: (x: number, z: number) => boolean
  /** Whether a vehicle stands at a point. */
  parked: (x: number, z: number) => boolean
}

/** chase runs a moving target down. */
export type Mode = 'idle' | 'wander' | 'lie' | 'flee' | 'follow' | 'still' | 'chase'
/** Where a blow or a bullet lands. */
export type Zone = 'head' | 'body' | 'leg'
type Act = 'stand' | 'graze' | 'lie' | 'sit' | 'sleep' | 'scratch' | 'stroll' | 'bark'

/**
 * The reins of an animal that a rider or a cart steers. Whoever holds them moves the animal and keeps these up to date,
 * and the animal steps its feet, bends its body, and shows its temper.
 */
export interface Rein {
  x: number
  z: number
  heading: number
  speed: number
  /** Turning speed in radians a second. */
  turning: number
  /** Height of the ground under the shoulders and hips, or of the body while it jumps, falls, or swims. */
  front: number
  rear: number
  /** Null on the ground. From 0 to 1 through a leap. */
  air: number | null
  swim: boolean
  /** Goes down on its knees for the rider. */
  kneel: boolean
  /** Puts its head down to eat. */
  graze?: boolean
  /** How hard it bucks, from 0 to 1. */
  buck: number
  /** Height of the floor under a foot. */
  floor: (x: number, z: number) => number
}

interface Step {
  /** World position of the planted toe. */
  x: number
  y: number
  z: number
  yaw: number
  /** Where the current step began, its progress from 0 to 1, and its length in seconds. Progress 1 means planted. */
  fx: number
  fy: number
  fz: number
  /** Height of the ground where the foot will land. */
  ty: number
  t: number
  time: number
  phase: number
}

const { clamp, lerp, smoothstep, euclideanModulo } = THREE.MathUtils
const ease = (t: number) => t * t * (3 - 2 * t)
/** Moves a value towards a target at a speed that does not depend on the frame rate. */
const near = (v: number, to: number, rate: number, dt: number) =>
  to + (v - to) * Math.exp(-rate * dt)
const wrap = (a: number) => euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI
const step = (v: number, to: number, by: number) =>
  v < to ? Math.min(to, v + by) : Math.max(to, v - by)

const SPOT = new THREE.Vector3()
const BASIS = new THREE.Matrix4()
const SIDE = new THREE.Vector3()
const UP = new THREE.Vector3()
const AHEAD = new THREE.Vector3()

export class Animal {
  readonly position = new THREE.Vector3()
  heading = 0
  readonly radius: number
  readonly height: number
  /** rate is the playback speed: small animals sound higher. */
  onSound: ((id: Sound, at: THREE.Vector3, rate: number) => void) | null = null
  /** Height of a wall or roof to stand on instead of the ground. Langurs use it on parapets. */
  perch: number | null = null

  /** Row of the bone texture. The herd assigns it. */
  row = 0
  /** Forward speed in metres a second. */
  speed = 0
  /** Set while someone rides, leads, or drives this animal. */
  rein: Rein | null = null
  /** What the last drawn frame was measured from. */
  private readonly drawn = new THREE.Vector3()
  /** Where it is in a buck, in radians. */
  private bucking = 0
  health: number
  dead = false
  /** Seconds since it died. */
  since = 0
  /** Falls to its left or right, how fast it topples, and whether it has hit the ground. */
  private toppleTo = 1
  private topple = 0
  /** A hurt leg and how badly, from 0 to 1. */
  private lameLeg = 0
  private lame = 0
  /** Teeth in something, from 0 to 1. The head shakes and the body pulls back. */
  bite = 0
  /** Wags its tail and looks up at someone it likes. */
  glad = false

  private readonly spec: Kind
  private readonly pose: Pose = makePose()
  private readonly scale: number
  private readonly folds: [Fold, Fold]
  private readonly feet: Step[] = []
  private readonly floor: [number, number] = [0, 0]
  private readonly home = new THREE.Vector3()
  private readonly goal = new THREE.Vector3()
  private mode: Mode = 'wander'
  private target: THREE.Vector3 | null = null
  private act: Act = 'stand'
  private actLeft = 2
  private want = 0
  private stride = 0
  private turning = 0
  private down = 0
  private seat = 0
  private side = 0
  private loose = 0
  private scared = 0
  private barkAt = 0
  private voiceLeft: number
  private clock: number
  private jaw = 0
  private lookAt = 0
  private lookLeft = 0
  private earLeft = 1
  private earFlick = 0
  private earSide = 0
  private flickLeft = 3
  private flick = 0
  private pushX = 0
  /** Seconds since the last knock. A car touches an animal for many frames, but it is one knock. */
  private struck = 9
  private pushZ = 0
  private rock = 0
  private rockV = 0
  private grazing = 0
  private climb = 0
  private pecking = 0
  /** Leap state: seconds in the air, total seconds, and both ends. */
  private air = 0
  private airTime = 0
  private readonly from = new THREE.Vector3()
  private readonly to = new THREE.Vector3()
  private seedState: number
  private started = false

  constructor(
    readonly kind: AnimalKind,
    private readonly rig: Rig,
    private readonly env: Env,
    x: number,
    z: number,
    heading: number,
    seed: number,
    /** Calves, kids, and pups are half size with big heads. */
    readonly young = false
  ) {
    this.spec = KINDS[kind]
    this.health = this.spec.health
    this.seedState = (Math.floor(Math.abs(seed) * 7919) + 1) >>> 0
    this.scale = 1 + (this.random() * 2 - 1) * this.spec.vary
    if (young) this.scale *= 0.5
    this.clock = this.random() * 50
    this.voiceLeft = 3 + this.random() * VOICES[kind].every[1]
    this.position.set(x, this.heightAt(x, z), z)
    this.home.copy(this.position)
    this.heading = heading
    const { low, size } = rig.baked
    this.height = (low[1] + size[1]) * this.scale
    this.radius = Math.max(rig.back, size[0]) * 0.75 * this.scale
    this.folds = this.makeFolds()
    for (let i = 0; i < 4; i++)
      this.feet.push({
        x: 0,
        y: 0,
        z: 0,
        yaw: heading,
        fx: 0,
        fy: 0,
        fz: 0,
        ty: 0,
        t: 1,
        time: 0.4,
        phase: 0
      })
    this.plant()
    this.paint()
    this.settleIn()
  }

  /** Starts in the middle of an act, so a new herd is not all standing. */
  private settleIn() {
    this.pick()
    this.down = this.act === 'lie' || this.act === 'sleep' ? 1 : 0
    this.seat = this.act === 'sit' ? 1 : 0
    this.side = this.act === 'sleep' ? 1 : 0
  }

  private random() {
    this.seedState = (Math.imul(this.seedState, 1664525) + 1013904223) >>> 0
    let t = this.seedState
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  private heightAt(x: number, z: number) {
    if (this.perch !== null) return this.perch
    if (this.rein) return this.rein.floor(x, z)
    const g = this.env.ground(x, z)
    return Math.max(g, this.env.water(x, z) - this.draught)
  }

  /** Half of all dogs lie flat on their side. */
  private get dozes() {
    return this.kind === 'dog' && this.coatSeed > 30
  }

  private get afloat() {
    if (this.rein) return this.rein.swim
    return this.floats
  }

  private floats = false
  private soundAt = 0
  /** Measures the water a few times a second, because looking up the ground is slow. */
  private sound(dt: number) {
    this.soundAt -= dt
    if (this.soundAt > 0) return
    this.soundAt = 0.2 + this.random() * 0.1
    const { x, z } = this.position
    const water = this.env.water(x, z)
    this.floats = water > -1e8 && water - this.draught > this.env.ground(x, z)
  }

  /** How deep its feet hang when it floats. Ducks ride on the water, and the rest swim up to their backs. */
  private get draught() {
    return this.kind === 'duck' ? 0.1 : this.rig.at[CHEST].y * this.scale * 1.12
  }

  /** The way to shallow water, for an animal left out of its depth. */
  private ashore() {
    const { x, z } = this.position
    let best = this.heading
    let high = -1e9
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      for (const d of [8, 20, 40]) {
        const y = this.env.ground(x + Math.sin(a) * d, z + Math.cos(a) * d) - d * 0.05
        if (y > high) {
          high = y
          best = a
        }
      }
    }
    return best
  }
  private shoreAt = 0
  private shoreWay = 0

  private makeFolds(): [Fold, Fold] {
    const [f, , h] = this.rig.legs
    const thick = f.a.y * 0.055
    return [
      this.spec.paws
        ? { x: f.a.x * 1.15, y: thick * 0.6, z: f.l2 * 0.92, shin: -1.4, foot: 0.05 }
        : { x: f.a.x * 1.05, y: thick, z: f.l1 * 0.72, shin: 1.5, foot: 1.25 },
      {
        x: h.a.x * (this.spec.paws ? 1.35 : 1.7),
        y: thick * 0.7,
        z: this.spec.paws ? h.l2 * 0.12 : -h.l1 * 0.05,
        shin: -1.42,
        foot: 0.05
      }
    ]
  }

  /** Writes this animal's colours to its row of the bone texture. */
  private paint() {
    let pick = this.random() * this.spec.coats.reduce((t, c) => t + c.share, 0)
    let c = this.spec.coats[0]
    for (const k of this.spec.coats) {
      c = k
      pick -= k.share
      if (pick <= 0) break
    }
    this.coat = c
    this.coatShade = 0.9 + this.random() * 0.2
    this.coatSeed = this.random() * 60
    this.coatCover = c.cover ? c.cover + (this.random() - 0.5) * 0.12 : 0
    this.tack = this.random() < (c.tack ?? 0) ? 1 : 0
  }
  private coat = KINDS.cow.coats[0]
  private coatShade = 1
  private coatSeed = 0
  private coatCover = 0
  private tack = 0

  /** Puts the cloth, garlands, and loads on or takes them off. coat picks a colour from the list of its kind. */
  wear(on: boolean, coat?: number) {
    this.tack = on ? 1 : 0
    if (coat !== undefined) this.coat = this.spec.coats[coat]
    this.dress()
  }

  /** Copies the coat to the row that the herd assigned. */
  dress() {
    const o = (this.row * ROW + COAT) * 4
    const a = color(this.coat.base)
    const b = color(this.coat.patch)
    const s = this.coatShade
    bones.set(
      [a.r * s, a.g * s, a.b * s, this.coat.keep, b.r * s, b.g * s, b.b * s, this.coatCover],
      o
    )
    bones.set(
      [
        this.coat.scale,
        this.coatSeed,
        this.coat.brindle ? 1 : (this.coat.soft ?? 0.015),
        this.tack
      ],
      o + 8
    )
  }

  behave(mode: Mode, target?: THREE.Vector3) {
    this.mode = mode
    this.target = target ?? null
    this.home.copy(this.position)
    this.actLeft = 0
    this.scared = 0
    if (!this.started) {
      // An animal that has not been seen yet takes up its pose at once.
      this.down = mode === 'lie' && this.spec.lie ? 1 : 0
      this.seat = mode === 'lie' && !this.spec.lie && this.spec.sit ? 1 : 0
      this.side = mode === 'lie' && this.dozes ? 1 : 0
      if (mode === 'idle' || mode === 'wander') this.settleIn()
    }
    if (mode === 'flee') {
      this.scared = 6
      this.runFrom(
        target?.x ?? this.position.x - Math.sin(this.heading),
        target?.z ?? this.position.z - Math.cos(this.heading)
      )
    }
  }

  shove(vx: number, vz: number) {
    if (this.rein) return
    const v = Math.hypot(vx, vz)
    if (v < 0.3) return
    const heavy = this.spec.mass
    // A body this size takes only part of a car's speed.
    const share = clamp(0.9 / (0.6 + heavy * 6), 0.02, 0.9)
    const firm = heavy > 0.25 && v < 6
    const k = firm ? 0.06 : share
    const s = Math.sin(this.heading)
    const c = Math.cos(this.heading)
    this.pushX += vx * k
    this.pushZ += vz * k
    const m = Math.hypot(this.pushX, this.pushZ)
    if (m > 5) {
      this.pushX *= 5 / m
      this.pushZ *= 5 / m
    }
    // Sideways part of the blow rocks the body.
    if (this.struck > 0.2) this.rockV += clamp((vx * c - vz * s) * (firm ? 0.12 : 0.3), -1.6, 1.6)
    const first = this.struck > 0.6
    this.struck = 0
    if (first) {
      this.cry(v > 5 ? 'pain' : 'scared')
    }
    if (firm) {
      this.lookAt = clamp(wrap(Math.atan2(-vx, -vz) - this.heading), -1.1, 1.1)
      this.lookLeft = 2
      this.rouse()
    } else {
      this.scared = heavy > 0.25 ? 3 : 5
      this.runFrom(this.position.x - vx, this.position.z - vz)
    }
  }

  private say(id: Sound) {
    this.onSound?.(id, this.position, VOICES[this.kind].pitch * this.scale ** -0.6)
  }

  /** Calls out in its own voice. */
  cry(why: 'call' | 'angry' | 'scared' | 'pain') {
    this.jaw = 0.5
    this.say(VOICES[this.kind][why])
  }

  /**
   * Takes damage from a blow that travels along x, z. A hurt leg limps, and an animal with no health left collapses.
   * Returns true when this blow kills it.
   */
  hurt(amount: number, x: number, z: number, zone: Zone = 'body') {
    if (this.dead) return false
    const l = Math.hypot(x, z) || 1
    const s = Math.sin(this.heading)
    const c = Math.cos(this.heading)
    const across = (x * c - z * s) / l
    const share = amount / this.spec.health
    this.health -= amount * (zone === 'head' ? 2.4 : zone === 'leg' ? 0.6 : 1)
    this.rockV += across * clamp(0.5 + share * 4, 0.5, 2.4)
    this.landing = Math.min(1, this.landing + 0.25 + share)
    if (zone === 'leg') this.lame = Math.min(1, this.lame + 0.25 + share * 2)
    if (this.health < this.spec.health * 0.45) this.lame = Math.max(this.lame, 0.55)
    if (this.lame > 0 && this.lameLeg === 0) this.lameLeg = 1 + Math.floor(this.random() * 4)
    if (this.health <= 0) {
      this.die(across || this.random() - 0.5)
      this.pushX += (x / l) * Math.min(2.5, share * 3)
      this.pushZ += (z / l) * Math.min(2.5, share * 3)
      return true
    }
    this.cry('pain')
    if (this.mode === 'still' || this.mode === 'lie') this.mode = 'wander'
    this.scared = 7 + this.random() * 5
    this.bite = 0
    this.runFrom(this.position.x - x / l, this.position.z - z / l)
    return false
  }

  /** Runs from a point for a while. */
  alarm(x: number, z: number, seconds: number) {
    if (this.dead || this.rein) return
    if (this.mode !== 'wander') this.behave('wander')
    this.bite = 0
    this.scared = seconds
    this.runFrom(x, z)
  }

  /** Moves the place it wanders around. */
  settleAt(p: THREE.Vector3) {
    this.home.copy(p)
  }

  /** Drags its feet to a spot that something else decides, facing a way. */
  lead(x: number, z: number, heading: number, dt: number) {
    const k = Math.min(1, dt * 14)
    if (this.free(x, z)) {
      this.position.x += (x - this.position.x) * k
      this.position.z += (z - this.position.z) * k
    }
    this.heading = wrap(this.heading + wrap(heading - this.heading) * k)
  }

  /** Puts its head down to eat for some seconds. */
  eat(seconds: number) {
    this.eating = seconds
  }
  private eating = 0

  /** The legs give way and it topples onto its side. */
  private die(across: number) {
    this.dead = true
    this.health = 0
    this.since = 0
    this.toppleTo = across > 0 ? -1 : 1
    this.topple = 0.4 + Math.min(1, this.speed * 0.12)
    this.pushX += Math.sin(this.heading) * this.speed * 0.6
    this.pushZ += Math.cos(this.heading) * this.speed * 0.6
    this.speed = this.want = this.turning = 0
    this.bite = 0
    this.rein = null
    this.airTime = 0
    this.act = 'lie'
    this.cry('pain')
  }

  /** The fall: the knees buckle, then the weight tips over, lands, and rocks once. */
  private collapse(dt: number) {
    this.since += dt
    this.down = Math.min(1, this.down + dt / (0.32 + this.height * 0.14))
    this.seat = Math.max(0, this.seat - dt * 3)
    if (this.since > 0.12 && (this.side < 1 || this.topple !== 0)) {
      this.topple += (1.2 + this.side * 11) * dt * (1.15 / Math.sqrt(0.6 + this.height * 0.5))
      this.side += this.topple * dt
      if (this.side >= 1) {
        this.side = 1
        if (this.topple > 1.2) this.say('collapse')
        this.topple = this.topple > 1 ? -this.topple * 0.16 : 0
      }
    }
    const slow = Math.exp(-dt * (2 + this.side * 5))
    this.pushX *= slow
    this.pushZ *= slow
    const p = this.position
    const x = p.x + this.pushX * dt
    const z = p.z + this.pushZ * dt
    if (this.free(x, z)) {
      p.x = x
      p.z = z
    }
    this.settleOn(dt, 9)
  }

  /**
   * Where a ray meets this animal: the distance and the part, or null when it passes by.
   * Legs and body are thick lines, and the head is a ball.
   */
  hitBy(from: THREE.Vector3, dir: THREE.Vector3, most: number): { t: number; zone: Zone } | null {
    const { position: p, scale, rig } = this
    const reach = this.radius * 2 + this.height
    const ox = p.x - from.x
    const oy = p.y + this.height / 2 - from.y
    const oz = p.z - from.z
    const near = ox * dir.x + oy * dir.y + oz * dir.z
    if (near < -reach || near > most + reach) return null
    if (ox * ox + oy * oy + oz * oz - near * near > reach * reach) return null
    let best: { t: number; zone: Zone } | null = null
    const thick = this.flank * scale
    const test = (bone: number, up: number, r: number, zone: Zone) => {
      const at = rig.at[bone]
      this.anchor(bone, [at.x, at.y + up, at.z], SPOT)
      const x = SPOT.x - from.x
      const y = SPOT.y - from.y
      const z = SPOT.z - from.z
      const t = x * dir.x + y * dir.y + z * dir.z
      const miss = x * x + y * y + z * z - t * t
      if (t < 0 || t > most || miss > r * r) return
      const hit = t - Math.sqrt(r * r - miss)
      if (!best || hit < best.t) best = { t: Math.max(0, hit), zone }
    }
    test(HEAD, 0, Math.max(0.09, thick * 0.75), 'head')
    test(PELVIS, 0, thick * 1.15, 'body')
    test(PELVIS + 1, 0, thick * 1.2, 'body')
    test(CHEST, 0, thick * 1.2, 'body')
    for (const l of [13, 17, 21, 25]) {
      test(l + 1, 0, thick * 0.45, 'leg')
      test(l + 2, 0, thick * 0.4, 'leg')
      test(l + 3, 0, thick * 0.35, 'leg')
    }
    return best
  }

  /** Half the width of the barrel on the still model. */
  private get flank() {
    return this.spec.flank ?? this.rig.baked.size[0] * 0.36
  }

  /** Gets up from lying, sitting, or sleeping. */
  private rouse() {
    if (this.act === 'lie' || this.act === 'sit' || this.act === 'sleep') {
      this.act = 'stand'
      this.actLeft = 3
    }
  }

  private runFrom(x: number, z: number) {
    const away = Math.atan2(this.position.x - x, this.position.z - z)
    this.act = 'stroll'
    this.actLeft = 6
    for (let i = 0; i < 9; i++) {
      const a = away + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.45 + (this.random() - 0.5) * 0.3
      const d = 9 + this.random() * 7
      if (
        this.free(this.position.x + Math.sin(a) * d, this.position.z + Math.cos(a) * d) &&
        this.free(this.position.x + Math.sin(a) * 2, this.position.z + Math.cos(a) * 2)
      ) {
        this.goal.set(this.position.x + Math.sin(a) * d, 0, this.position.z + Math.cos(a) * d)
        return
      }
    }
    this.goal.set(this.position.x + Math.sin(away) * 6, 0, this.position.z + Math.cos(away) * 6)
  }

  private free(x: number, z: number) {
    if (this.env.blocked(x, z)) return false
    // One that a vehicle parked beside must still be able to walk off.
    const { x: px, z: pz } = this.position
    if (!this.rein && this.env.parked(x, z) && !this.env.parked(px, pz)) return false
    const wet = this.env.water(x, z) > this.env.ground(x, z) + 0.15
    return this.kind === 'duck' ? wet || !this.afloat : !wet || this.afloat
  }

  /** Chooses the next thing to do. */
  private pick() {
    const { acts } = this.spec
    const roam = this.mode === 'wander' ? acts.stroll : 0
    let r =
      this.random() *
      (acts.stand + acts.graze + acts.lie + acts.sit + acts.sleep + acts.scratch + roam)
    const list: [Act, number, number, number][] = [
      ['stand', acts.stand, 4, 12],
      ['graze', acts.graze, 5, 12],
      ['lie', acts.lie, 40, 90],
      ['sit', acts.sit, 10, 40],
      ['sleep', acts.sleep, 40, 100],
      ['scratch', acts.scratch, 2, 4],
      ['stroll', roam, 6, 16]
    ]
    for (const [act, share, low, high] of list) {
      r -= share
      if (share > 0 && r <= 0) {
        this.act = act
        this.actLeft = low + this.random() * (high - low)
        break
      }
    }
    if (this.act !== 'stroll') return
    const reach = this.kind === 'langur' ? 6 : 12
    for (let i = 0; i < 6; i++) {
      const a = this.random() * Math.PI * 2
      const d = (0.3 + this.random() * 0.7) * reach
      this.goal.set(this.home.x + Math.sin(a) * d, 0, this.home.z + Math.cos(a) * d)
      if (this.free(this.goal.x, this.goal.z)) return
    }
    this.act = 'stand'
  }

  /** Watches for fast things nearby. Threats are x, z, speed triples. */
  private watch(threats: Float32Array, count: number) {
    if (this.scared > 0 || this.mode === 'still' || this.mode === 'follow') return
    const { shy } = this.spec
    for (let i = 0; i < count; i++) {
      const dx = threats[i * 3] - this.position.x
      const dz = threats[i * 3 + 1] - this.position.z
      const v = threats[i * 3 + 2]
      const d2 = dx * dx + dz * dz
      if (d2 > 144) continue
      const d = Math.sqrt(d2)
      if (v > 3.2 && d < shy + this.radius + Math.max(0, v - 6) * 0.25) {
        if (this.spec.mass > 0.25 && v < 7) {
          this.lookAt = clamp(wrap(Math.atan2(dx, dz) - this.heading), -1.1, 1.1)
          this.lookLeft = 1.5
          continue
        }
        // A dog barks at a runner, but runs from a car.
        if (this.kind === 'dog' && v < 7.5) {
          if (this.act !== 'bark') {
            this.act = 'bark'
            this.actLeft = 2.5 + this.random() * 2
            this.goal.set(threats[i * 3], 0, threats[i * 3 + 1])
          }
          return
        }
        this.scared = 2.5 + this.random() * 2
        this.runFrom(threats[i * 3], threats[i * 3 + 1])
        if (this.random() < 0.6) this.cry('scared')
        return
      }
      // Anything close and slow earns a look.
      if (d < 5 && v > 0.3 && this.lookLeft <= 0) {
        const a = wrap(Math.atan2(dx, dz) - this.heading)
        if (Math.abs(a) < 1.7) {
          this.lookAt = clamp(a, -1.1, 1.1)
          this.lookLeft = 1.5 + this.random() * 2
        }
      }
    }
  }

  /** Decides on a speed and a direction. Returns the wanted heading. */
  private steer(dt: number) {
    this.scared = Math.max(0, this.scared - dt)
    this.actLeft -= dt
    const p = this.position
    this.eating = Math.max(0, this.eating - dt)
    if (this.kind !== 'duck' && this.perch === null && this.afloat) {
      this.shoreAt -= dt
      if (this.shoreAt <= 0) {
        this.shoreAt = 2
        this.shoreWay = this.ashore()
      }
      this.act = 'stroll'
      this.actLeft = 1
      this.want = this.spec.walk * 1.3
      return this.shoreWay
    }
    if (this.butting > 0 && this.rival) {
      this.butting -= dt
      const dx = this.rival.position.x - p.x
      const dz = this.rival.position.z - p.z
      const gap = Math.hypot(dx, dz) - (this.radius + this.rival.radius) * 1.3
      this.act = 'stand'
      this.want = 0
      this.position.x += (dx * gap * dt * 2.5) / (gap + 1)
      this.position.z += (dz * gap * dt * 2.5) / (gap + 1)
      if (this.butting <= 0 || this.rival.dead) {
        this.butting = 0
        this.rival = null
        this.behave('wander')
      }
      return Math.atan2(dx, dz)
    }
    if (this.mode === 'still' && this.scared <= 0) {
      this.act = this.eating > 0 ? 'graze' : 'stand'
      this.want = 0
      return this.heading
    }
    if (this.mode === 'lie' && this.scared <= 0) {
      this.act = this.dozes ? 'sleep' : this.spec.lie ? 'lie' : this.spec.sit ? 'sit' : 'stand'
      this.want = 0
      return this.heading
    }
    if (this.mode === 'chase' && this.target && this.scared <= 0) {
      const dx = this.target.x - p.x
      const dz = this.target.z - p.z
      const d = Math.hypot(dx, dz)
      this.act = 'stroll'
      this.want = this.bite > 0 ? 0 : this.spec.run * clamp(d * 0.5, 0.15, 1.1)
      this.barkAt -= dt
      if (this.barkAt <= 0 && this.bite <= 0) {
        this.barkAt = 0.35 + this.random() * 0.6
        this.jaw = 0.55
        this.say(this.random() < 0.15 ? 'growl' : 'bark')
      }
      return Math.atan2(dx, dz)
    }
    if (this.mode === 'follow' && this.target && this.scared <= 0) {
      const dx = this.target.x - p.x
      const dz = this.target.z - p.z
      const d = Math.hypot(dx, dz)
      this.act = 'stroll'
      const gap = this.radius + 0.9
      if (d < gap) {
        this.want = 0
        this.act = 'stand'
        return this.heading
      }
      if (this.kind === 'langur' && d > 2.2 && Math.abs(this.target.y - p.y) > 0.8)
        this.leap(this.target)
      const { walk, trot, run } = this.spec
      this.want =
        d > gap + 9 ? run * 0.8 : d > gap + 2.5 ? trot : walk * clamp((d - gap) * 1.2, 0.35, 1)
      return Math.atan2(dx, dz)
    }
    if (this.act === 'bark') {
      this.want = 0
      this.barkAt -= dt
      if (this.barkAt <= 0) {
        this.barkAt = 0.32 + this.random() * 0.5
        this.jaw = 0.55
        this.rockV += (this.random() - 0.5) * 0.4
        this.say('bark')
      }
      if (this.actLeft <= 0) this.pick()
      return Math.atan2(this.goal.x - p.x, this.goal.z - p.z)
    }
    if (this.actLeft <= 0 && this.scared <= 0) this.pick()
    if (this.act !== 'stroll') {
      this.want = 0
      return this.heading
    }
    const dx = this.goal.x - p.x
    const dz = this.goal.z - p.z
    const d = Math.hypot(dx, dz)
    if (d < 0.5 + this.radius * 0.4) {
      this.act = this.errand?.act ?? 'stand'
      this.actLeft = this.errand?.seconds ?? 1.5 + this.random() * 5
      this.errand = null
      this.scared = Math.min(this.scared, 0.5)
      this.want = 0
      return this.heading
    }
    this.want =
      this.scared > 0
        ? this.spec.mass > 0.25
          ? this.spec.trot * 1.2
          : this.spec.run
        : this.spec.walk * (0.85 + this.scale * 0.15)
    if (
      this.kind === 'langur' &&
      this.scared <= 0 &&
      this.speed > 0.5 &&
      d > 2 &&
      this.random() < dt * 0.35
    )
      this.leap(this.goal)
    // Kids can't walk far without a hop.
    if (this.young && this.kind === 'goat' && this.speed > 0.3 && this.random() < dt * 0.9)
      this.leap(this.goal, 0.9)
    return Math.atan2(dx, dz)
  }

  /** A langur springs towards a point and lands up to 4 metres away. */
  private leap(to: THREE.Vector3, most = 4) {
    if (this.airTime > 0 || this.down > 0.05 || this.seat > 0.05) return
    const dx = to.x - this.position.x
    const dz = to.z - this.position.z
    const d = Math.min(Math.hypot(dx, dz), most)
    const a = Math.atan2(dx, dz)
    const x = this.position.x + Math.sin(a) * d
    const z = this.position.z + Math.cos(a) * d
    if (!this.free(x, z)) return
    this.from.copy(this.position)
    this.to.set(x, this.heightAt(x, z), z)
    this.airTime = 0.42 + d * 0.09
    this.air = 0
  }

  /** Leaps to an exact spot, such as the edge of the next roof, and stays at that height. */
  spring(x: number, y: number, z: number) {
    if (this.airTime > 0 || this.dead) return
    this.from.copy(this.position)
    this.to.set(x, y, z)
    const d = Math.hypot(x - this.position.x, z - this.position.z)
    this.heading = Math.atan2(x - this.position.x, z - this.position.z)
    this.perch = y
    this.airTime = 0.4 + d * 0.085
    this.air = 0
    this.seat = this.down = 0
    this.act = 'stand'
    this.actLeft = 2
  }

  /** Walks to a spot, does something there for a while, then carries on as before. */
  visit(x: number, z: number, act: 'graze' | 'stand' | 'lie', seconds: number) {
    if (this.dead || this.rein || this.scared > 0) return
    if (this.mode !== 'wander') this.behave('wander')
    this.act = 'stroll'
    this.actLeft = 40
    this.goal.set(x, 0, z)
    this.errand = { act, seconds }
  }
  private errand: { act: 'graze' | 'stand' | 'lie'; seconds: number } | null = null

  /** A peacock opens its train and turns slowly for some seconds. */
  display(seconds: number) {
    if (this.dead || this.kind !== 'peacock') return
    this.behave('still')
    this.dancing = seconds
    this.cry('call')
  }
  private dancing = 0
  /** How far the train is open, from 0 to 1. */
  dance = 0

  /** Rears up and knocks heads with another of its kind. Call it on both. */
  butt(other: Animal) {
    if (this.dead || this.rein || this.scared > 0 || this.airTime > 0) return
    this.behave('still')
    this.rival = other
    this.butting = 5.2
  }
  private rival: Animal | null = null
  private butting = 0

  /** Finds a way past whatever stands between it and the one it follows. */
  private goRound(wish: number) {
    const { x, z } = this.position
    const reach = this.radius + 1.2
    if (this.detourFor > 0) wish -= this.detour
    for (const a of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6]) {
      const w = wish + a
      if (!this.free(x + Math.sin(w) * reach, z + Math.cos(w) * reach)) continue
      this.detour = a
      this.detourFor = 0.9 + this.random() * 0.6
      return
    }
  }
  private detour = 0
  private detourFor = 0

  /** Puts every foot at rest under the body. */
  private plant() {
    const s = Math.sin(this.heading)
    const c = Math.cos(this.heading)
    this.feet.forEach((f, i) => {
      const e = this.rig.legs[i].e
      f.x = f.fx = this.position.x + (e.x * c + e.z * s) * this.scale
      f.z = f.fz = this.position.z + (e.z * c - e.x * s) * this.scale
      f.y = f.fy = this.heightAt(f.x, f.z)
      f.yaw = this.heading
      f.t = 1
    })
  }

  /** Hands over the reins, or lets the animal go its own way again with null. */
  steerBy(r: Rein | null) {
    this.rein = r
    this.scared = 0
    this.airTime = 0
    this.pushX = this.pushZ = 0
    this.act = 'stand'
    this.actLeft = 3 + this.random() * 4
    this.home.copy(this.position)
  }

  /** From 0 on its feet to 1 lying down. */
  get kneeling() {
    return this.down
  }

  /** Follows the reins. */
  private follow(r: Rein, dt: number) {
    this.act = r.kneel && this.spec.lie ? 'lie' : r.graze ? 'graze' : 'stand'
    this.want = r.speed
    this.speed = r.speed
    this.turning = near(this.turning, r.turning, 8, dt)
    this.heading = r.heading
    // A handler's tap brings it down faster than a rest at noon.
    this.down = step(this.down, this.act === 'lie' ? 1 : 0, (dt / this.spec.settle) * 2.5)
    this.seat = step(this.seat, 0, dt * 2)
    this.side = step(this.side, 0, dt * 2)
    this.position.x = r.x
    this.position.z = r.z
    if (this.flying && r.air === null) this.landing = 1
    if (r.air === null && this.loose > 0.5 && !r.swim && this.flying) this.plant()
    this.flying = r.air !== null
    if (!this.started) {
      this.started = true
      this.smoothF = r.front
      this.smoothR = r.rear
    }
    const rate = this.flying || r.swim ? 45 : 13
    this.smoothF = near(this.smoothF, r.front, rate, dt)
    this.smoothR = near(this.smoothR, r.rear, rate, dt)
    this.position.y = (this.smoothF + this.smoothR) / 2
  }
  private flying = false

  /** Moves the animal. Runs every frame, even out of sight. */
  move(dt: number, threats: Float32Array, count: number) {
    this.clock += dt
    this.struck += dt
    if (this.dead) {
      this.collapse(dt)
      return
    }
    this.lame = Math.max(0, this.lame - dt * 0.006)
    if (this.dancing > 0 || this.dance > 0) {
      if (this.scared > 0) this.dancing = 0
      this.dancing -= dt
      this.dance = clamp(this.dance + (this.dancing > 0 ? dt * 0.7 : -dt * 1.4), 0, 1)
      if (this.dancing <= 0 && this.dance === 0 && this.mode === 'still') this.behave('wander')
    }
    if (this.rein) {
      this.follow(this.rein, dt)
      return
    }
    this.sound(dt)
    this.watch(threats, count)
    this.detourFor -= dt
    const wish = this.steer(dt) + (this.detourFor > 0 ? this.detour : 0)
    const { spec } = this
    // Nothing walks until it is back on its feet.
    const up = this.down < 0.02 && this.seat < 0.05 && this.side < 0.05
    const lying = this.act === 'lie' || this.act === 'sleep'
    const pace = this.scared > 0 ? 2.4 : 1
    this.down = step(this.down, lying ? 1 : 0, (dt / spec.settle) * pace)
    this.seat = step(
      this.seat,
      this.act === 'sit' || this.act === 'scratch' ? 1 : 0,
      (dt / (spec.settle * 0.8)) * pace
    )
    this.side = step(this.side, this.act === 'sleep' && this.down >= 1 ? 1 : 0, (dt / 1.2) * pace)

    const off = wrap(wish - this.heading)
    const want = up ? this.want * (Math.abs(off) > 1.2 ? 0.35 : 1) : 0
    const grip = this.scared > 0 ? 7 : 2.2
    this.speed = step(
      this.speed,
      want * (1 - this.lame * 0.55),
      dt * grip * (0.4 + spec.walk * 0.5)
    )
    const spin = this.dance > 0.5 ? Math.sin(this.clock * 0.35) * 0.3 : 0
    const swivel = up
      ? clamp(off * 2.5, -1, 1) * spec.turn * (0.45 + Math.min(1, this.speed / spec.walk) * 0.55)
      : 0
    const still = this.want === 0 && this.act !== 'bark' && this.butting <= 0
    this.turning = near(this.turning, still ? spin : swivel, 6, dt)
    this.heading = wrap(this.heading + this.turning * dt)

    const p = this.position
    if (this.airTime > 0) {
      this.air += dt
      const t = Math.min(1, this.air / this.airTime)
      p.lerpVectors(this.from, this.to, t)
      const rise = 0.35 + Math.max(0, this.to.y - this.from.y) * 0.25
      p.y += 4 * rise * t * (1 - t)
      if (t >= 1) {
        this.airTime = 0
        this.speed = spec.walk
        this.landing = 1
        this.plant()
      }
      return
    }
    let dx = (Math.sin(this.heading) * this.speed + this.pushX) * dt
    let dz = (Math.cos(this.heading) * this.speed + this.pushZ) * dt
    const slow = Math.exp(-3.2 * dt)
    this.pushX *= slow
    this.pushZ *= slow
    if (dx || dz) {
      const m = Math.hypot(dx, dz)
      const r = this.radius * 0.8
      if (!this.free(p.x + dx + (dx / m) * r, p.z + dz + (dz / m) * r)) {
        dx = dz = 0
        this.speed = Math.min(this.speed, 0.2)
        this.pushX = this.pushZ = 0
        if (this.mode === 'follow' || this.mode === 'chase') this.goRound(wish)
        else if (this.act === 'stroll') {
          this.actLeft = 0
          this.scared = Math.min(this.scared, 0.3)
        }
      }
      p.x += dx
      p.z += dz
    }
    this.settleOn(dt, 11, !!(dx || dz))

    this.voiceLeft -= dt
    if (this.voiceLeft <= 0) {
      const [low, high] = VOICES[this.kind].every
      this.voiceLeft = low + this.random() * (high - low)
      if (this.act !== 'sleep') this.cry('call')
    }
  }
  /** Eases the hips and shoulders to the ground under them. */
  private settleOn(dt: number, rate: number, moved = false) {
    const p = this.position
    this.climb -= dt
    if (moved || this.climb < 0 || !this.started) {
      this.climb = 0.5
      const s = Math.sin(this.heading)
      const c = Math.cos(this.heading)
      const zf = this.rig.at[CHEST].z * this.scale
      const zr = this.rig.at[PELVIS].z * this.scale
      this.groundF = this.heightAt(p.x + s * zf, p.z + c * zf)
      this.groundR = this.heightAt(p.x + s * zr, p.z + c * zr)
    }
    if (!this.started) {
      this.started = true
      this.smoothF = this.groundF
      this.smoothR = this.groundR
    }
    this.smoothF = near(this.smoothF, this.groundF, rate, dt)
    this.smoothR = near(this.smoothR, this.groundR, rate, dt)
    p.y = (this.smoothF + this.smoothR) / 2
  }
  private hitch = 0
  private clash = 0
  /** Hip and shoulder heights when it lies. Animals that never rest need some to fall to. */
  private get lieAt(): readonly [number, number] {
    const { at } = this.rig
    return this.spec.lie ?? [at[PELVIS].y * 0.4, at[CHEST].y * 0.42]
  }
  private groundF = 0
  private groundR = 0
  private smoothF = 0
  private smoothR = 0
  private landing = 0

  /** Steps the feet, moves every joint, and writes the bones. Runs only for animals that can be seen. */
  animate(dt: number, ax: number, ay: number, az: number) {
    const { spec, rig, pose, position: p, scale } = this
    const v = this.speed
    const hip = rig.legs[2].a.y * scale
    // Longer strides at higher speed, measured from real animals of every size.
    const froude = Math.max(0.02, (v * v) / (9.81 * hip))
    const small = this.kind === 'peacock' || this.kind === 'duck' ? 1.5 : 1
    const length = (small > 1 ? 1.9 : 2.35) * hip * froude ** 0.3
    const rate = v / length
    const gait = v < spec.walk * 1.45 ? 'walk' : v < (spec.trot + spec.run) * 0.45 ? 'trot' : 'run'
    // A foot stays down only as long as its leg can reach it.
    const duty = clamp(
      gait === 'walk' ? 0.72 - froude * 0.5 : gait === 'trot' ? 0.5 - v * 0.02 : 0.34,
      0.2,
      Math.min(0.72, (1.7 * rig.reach * scale) / length)
    )
    this.stride = (this.stride + rate * dt) % 1
    const phases = spec.gaits[gait]
    const s = Math.sin(this.heading)
    const c = Math.cos(this.heading)
    const vx = s * v + this.pushX
    const vz = c * v + this.pushZ
    const shoved = Math.abs(this.pushX) + Math.abs(this.pushZ) > 0.15
    const settled = this.down > 0.02 || this.seat > 0.02 || this.side > 0.02
    const airborne = this.airTime > 0 || this.flying
    const leapt = this.rein?.air ?? (this.airTime > 0 ? this.air / this.airTime : 0)
    const buck = this.rein?.buck ?? 0
    this.bucking = buck > 0.02 ? this.bucking + dt * (8.2 - Math.min(3, hip) * 0.8) : 0
    // The hindquarters fly up, then the forehand.
    const kick = buck * Math.max(0, Math.sin(this.bucking))
    const rear = buck * Math.max(0, -Math.sin(this.bucking))
    const swim = this.afloat
    this.loose = near(this.loose, airborne || swim ? 1 : 0, airborne ? 18 : 9, dt)
    let lifted = 0
    for (let i = 0; i < 4; i++) if (this.feet[i].t < 1) lifted++
    let bob = 0
    for (let i = 0; i < 4; i++) {
      const f = this.feet[i]
      const e = rig.legs[i].e
      const hx = (e.x * c + e.z * s) * scale
      const hz = (e.z * c - e.x * s) * scale
      if (f.t >= 1) {
        const off = Math.hypot(p.x + hx - f.x, p.z + hz - f.z)
        const phase = (this.stride + phases[i]) % 1
        if (v > 0.12) {
          // Lift when the gait clock says so, or when the leg can stretch no further.
          const behind = (p.x + hx - f.x) * s + (p.z + hz - f.z) * c
          const due =
            phase >= duty * (i === this.lameLeg - 1 ? 1 - this.lame * 0.5 : 1) &&
            phase < duty + (1 - duty) * 0.6 &&
            (f.phase < duty || behind > 0)
          if (due || off > rig.reach * scale * 1.05) {
            f.t = 0
            f.time = clamp((1 - duty) / rate, 0.09, 0.9)
          }
        } else if (
          !airborne &&
          ((lifted < 1 && off > hip * 0.07) ||
            (shoved && lifted < 3 && off > hip * 0.12) ||
            Math.abs(wrap(this.heading - f.yaw)) > 0.45) &&
          !(settled && this.side > 0.5)
        ) {
          f.t = 0
          f.time = shoved ? 0.16 : 0.26 + hip * 0.2
          lifted++
        }
        f.phase = phase
        if (f.t === 0) {
          f.fx = f.x
          f.fy = f.y
          f.fz = f.z
          f.ty = Number.NaN
        }
      }
      const foot = pose.feet[i]
      foot.pitch = 0
      foot.shin = 0
      let wx = f.x
      let wy = f.y
      let wz = f.z
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / f.time)
        const t = f.t
        const sample = Number.isNaN(f.ty) || (t > 0.55 && t - dt / f.time <= 0.55) || t >= 1
        const left = (1 - t) * f.time
        // Land ahead of the resting spot, so the foot passes under the hip halfway through its stance.
        const lead = left + (v > 0.12 ? duty / rate / 2 : shoved ? 0.12 : 0)
        const yaw = this.turning * lead
        const tx = p.x + hx + hz * yaw + vx * lead
        const tz = p.z + hz - hx * yaw + vz * lead
        // Two or three height look-ups a step are enough.
        if (sample) f.ty = this.heightAt(tx, tz)
        const ty = f.ty
        const k = ease(t)
        wx = lerp(f.fx, tx, k)
        wz = lerp(f.fz, tz, k)
        const high =
          spec.lift *
          hip *
          (gait === 'walk' ? 1 : gait === 'trot' ? 1.4 : 1.7) *
          (v > 0.12 ? 1 : 0.6)
        const arc = Math.sin(Math.PI * t ** 0.85)
        wy = lerp(f.fy, ty, k) + high * arc
        // The toe trails as it leaves the ground and swings level to land.
        const curl = Math.sin(Math.PI * Math.min(1, t * 1.15)) * (gait === 'walk' ? 0.75 : 1.15)
        foot.pitch = (1 - t) * curl * 1.4
        foot.shin = curl * (i < 2 ? 0.75 : 0.32)
        if (t >= 1) {
          f.x = wx = tx
          f.y = wy = ty
          f.z = wz = tz
          f.yaw = this.heading
        }
      } else if (v > 0.12) {
        // The heel peels up before the toe leaves.
        const behind = ((p.x + hx - f.x) * s + (p.z + hz - f.z) * c) / length
        foot.pitch = clamp((behind - 0.12) * 3.2, 0, 0.7)
      }
      const lx = wx - p.x
      const lz = wz - p.z
      foot.x = (lx * c - lz * s) / scale
      foot.z = (lx * s + lz * c) / scale
      foot.y = (wy - p.y) / scale
      foot.yaw = wrap((f.t < 1 ? lerp(f.yaw, this.heading, ease(f.t)) : f.yaw) - this.heading)
      if (Math.abs(foot.yaw) > 0.8) foot.yaw = 0
      // In the air, afloat, or asleep, the legs belong to the body and not to the ground.
      const free = Math.max(this.loose, ease(this.side))
      if (free > 0.001) {
        const paddle = swim
          ? this.kind !== 'duck'
            ? Math.sin(this.clock * (3.2 + v * 1.6) + phases[i] * Math.PI * 2) * hip * 0.2
            : Math.sin(this.clock * (3 + v * 9) + i * Math.PI) * 0.03 * Math.min(1, 0.25 + v * 3)
          : 0
        const reach = airborne ? (i < 2 ? 0.55 : -0.7) * hip * Math.cos(leapt * Math.PI) : 0
        const bent = airborne
          ? hip * 0.3
          : this.side > 0
            ? hip * 0.12 - (rig.at[PELVIS].y - this.lieAt[0]) * scale
            : 0
        foot.x = lerp(foot.x, e.x, free)
        foot.y = lerp(foot.y, e.y + bent / scale + (swim ? 0.02 : 0), free)
        foot.z = lerp(
          foot.z,
          e.z + reach + paddle + (this.side > 0 ? (i < 2 ? 0.1 : 0.14) * hip : 0),
          free
        )
        foot.pitch = lerp(foot.pitch, airborne ? 0.7 : this.side > 0 ? 0.5 : 0.3, free)
        foot.yaw *= 1 - free
      }
      if (buck > 0.02) {
        const up = i < 2 ? rear : kick
        foot.y += (up * hip * (i < 2 ? 0.3 : 0.62)) / scale
        foot.z -= (up * hip * (i < 2 ? 0.05 : 0.5)) / scale
        foot.pitch += up * (i < 2 ? 0.8 : 1.3)
        foot.shin += up * 0.3
      }
    }

    // Lying down goes front first. Getting up goes hind first, the way cattle do it.
    const dropF = ease(clamp(this.down / 0.55, 0, 1))
    const dropR = ease(clamp((this.down - 0.35) / 0.65, 0, 1))
    const seat = ease(this.seat)
    const lie = this.lieAt
    this.landing = near(this.landing, 0, 6, dt)
    const wave = this.stride * Math.PI * 4
    const go = Math.min(1, v / spec.walk)
    const waterfowl = this.kind === 'duck' || this.kind === 'peacock'
    if (gait === 'run') bob = Math.sin(this.stride * Math.PI * 2) * hip * 0.05
    else bob = Math.cos(wave) * hip * (gait === 'trot' ? 0.022 : 0.012) * go
    const hipY = rig.at[PELVIS].y
    const chestY = rig.at[CHEST].y
    const restF = (this.smoothF - p.y) / scale
    const restR = (this.smoothR - p.y) / scale
    this.floor[0] = restR
    this.floor[1] = restF
    pose.front = restF + bob - dropF * (chestY - lie[1]) - this.landing * hip * 0.2
    pose.rear = restR + (gait === 'run' ? -bob * 1.3 : bob * 0.8) - this.landing * hip * 0.15
    pose.rear -= Math.max(dropR * (hipY - lie[0]), seat * (hipY - (spec.sit ?? hipY)))
    pose.rear += (kick * 0.34 - rear * 0.06) * hip
    pose.front += (rear * 0.26 - kick * 0.05) * hip
    if (this.butting > 0) {
      // Up on the hind legs, a pause, then down head first.
      const t = (this.butting % 2.6) / 2.6
      const up = t > 0.3 ? Math.sin(Math.min(1, (1 - t) / 0.45) * Math.PI * 0.5) : 0
      const drop = t <= 0.3 ? Math.sin((1 - t / 0.3) * Math.PI) : 0
      pose.front += up * hip * 0.5
      pose.rear -= up * hip * 0.06
      pose.neck += up * 0.5 + drop * 0.55
      pose.head += drop * 0.4
      for (let i = 0; i < 2; i++) {
        pose.feet[i].y += up * hip * 0.62
        pose.feet[i].z += up * hip * 0.12
        pose.feet[i].pitch += up * 1.1
      }
      if (t < 0.22 && this.clash > 0.3) this.say('collapse')
      this.clash = t
    }
    if (this.lame > 0.02 && !this.dead && this.lameLeg) {
      // It drops onto the sound leg and lifts itself off the bad one.
      const k = this.lameLeg - 1
      const bears = this.feet[k].t >= 1 ? 1 : -1
      this.hitch = near(this.hitch, (v > 0.1 ? bears : 0.4) * this.lame, 12, dt)
      if (k < 2) pose.front += this.hitch * hip * 0.045
      else pose.rear += this.hitch * hip * 0.045
      pose.roll += this.hitch * (k % 2 ? 0.05 : -0.05)
    }
    // Legs lose reach on long strides, so the body sinks a little with speed.
    pose.front -= go * hip * 0.018 + (gait === 'run' ? hip * 0.05 : 0)
    pose.rear -= go * hip * 0.018 + (gait === 'run' ? hip * 0.05 : 0)
    pose.sit = seat
    pose.sway = Math.sin(this.stride * Math.PI * 2 + 0.6) * hip * 0.018 * go * (waterfowl ? 2 : 1)
    pose.twist = Math.sin(this.stride * Math.PI * 2) * 0.035 * go * (waterfowl ? 2.4 : 1)
    pose.twist += buck * Math.sin(this.bucking * 0.5) * 0.16
    pose.flex =
      gait === 'run'
        ? Math.sin(this.stride * Math.PI * 2 + 0.9) *
          (spec.mass < 0.1 ? 0.24 : this.kind === 'horse' ? 0.05 : 0.09)
        : 0
    if (airborne) pose.flex = Math.cos(leapt * Math.PI) * -0.35
    this.rockV += (-this.rock * 60 - this.rockV * 7) * dt
    this.rock += this.rockV * dt
    const lean = this.down > 0 && !spec.paws ? 0.09 * dropR * (this.coatSeed > 30 ? 1 : -1) : 0
    pose.roll = clamp(this.rock, -0.22, 0.22) + lean - clamp(this.turning * v * 0.02, -0.13, 0.13)
    pose.roll += buck * Math.sin(this.bucking * 0.5 + 0.8) * 0.12
    pose.breath =
      Math.sin(this.clock * (v > 2 ? 9 : 1.7 / Math.cbrt(hip))) * (v > 2 ? 0.012 : 0.008)

    // Head: look around, feed, nod in time with the steps, and hang low in sleep.
    this.lookLeft -= dt
    if (this.lookLeft <= 0) {
      this.lookLeft = 1.5 + this.random() * 5
      this.lookAt = this.random() < 0.4 ? 0 : (this.random() - 0.5) * 1.5
    }
    const calm = this.act === 'graze' || this.side > 0.1 ? 0.15 : v > spec.trot ? 0.1 : 1
    const chase = this.act === 'bark' ? 0 : this.lookAt * calm + this.turning * 0.35
    pose.look = near(pose.look, chase, waterfowl || spec.mass < 0.05 ? 7 : 2.4, dt)
    this.grazing = near(
      this.grazing,
      this.act === 'graze' && v < 0.1 && spec.graze ? 1 : 0,
      waterfowl ? 5 : 2.6,
      dt
    )
    const graze = spec.graze ?? [0, 0]
    // Birds peck and lift. Grazing animals keep their heads down and tear.
    this.pecking += dt * (waterfowl ? 0.7 : 0.35)
    const peck = waterfowl
      ? smoothstep(Math.sin(this.pecking * 6.28), -0.1, 0.5) *
        (0.9 + 0.1 * Math.sin(this.clock * 17))
      : 0.93 + 0.07 * Math.sin(this.clock * 2.6)
    const fast = clamp((v - spec.walk) / Math.max(0.1, spec.run - spec.walk), 0, 1)
    const nod = waterfowl
      ? Math.sin(wave + 1) * 0.16 * go
      : Math.cos(wave + (gait === 'walk' ? 1.1 : 0)) *
        (this.kind === 'elephant' ? 0.03 : 0.055) *
        go
    const slump = this.down * (spec.paws ? 0.5 : 0.12)
    pose.dip = this.grazing * graze[0] * peck
    pose.front -= this.grazing * graze[1] * hip * (waterfowl ? peck : 1)
    pose.neck =
      spec.carry[0] + fast * 0.3 + nod + slump + (this.act === 'bark' ? -0.15 - this.jaw * 0.3 : 0)
    // A bucking animal drops its head between its knees and throws it up again.
    pose.neck += buck * (0.45 - rear * 0.9)
    if (this.kind === 'camel') {
      // A camel holds its head high while its hindquarters rise and fall.
      const pitch = Math.max(0, pose.rear - pose.front) / rig.back
      pose.neck -= Math.min(this.dead ? 0.4 : 1.1, pitch * 1.1) + this.down * 0.35
    }
    pose.head = spec.carry[1] - fast * 0.18 - nod * 0.4 + -(this.act === 'bark' ? 0.25 : 0)

    if (swim && !waterfowl) {
      // Chin up, nose just above the water.
      pose.neck -= 0.3 + Math.sin(this.clock * 2.3) * 0.03
      pose.head += 0.12
    }
    if (this.lame > 0.02 && this.lameLeg && this.lameLeg < 3) pose.neck -= this.hitch * 0.2
    if (this.bite > 0) {
      // Teeth in, it braces its feet and shakes its head.
      const b = this.bite
      pose.front -= b * hip * 0.12
      pose.rear -= b * hip * 0.2
      pose.neck += b * 0.1
      pose.look = Math.sin(this.clock * 21) * 0.5 * b
      this.jaw = Math.max(this.jaw, 0.22 * b)
    }
    if (this.dead) {
      const f = this.side
      pose.neck = lerp(pose.neck, 0.12, f)
      pose.head = lerp(pose.head, 0.1, f)
      pose.look = -0.55 * f * this.toppleTo
      pose.breath = 0
      this.jaw = 0.16
    }
    // Mouth: cattle chew sideways in bouts, and barks snap shut.
    this.jaw = near(this.jaw, 0, 9, dt)
    const bout = Math.sin(this.clock * 0.37) > -0.45 ? 1 : 0
    const chewing = (v < 0.1 ? spec.chew : 0) * bout * (this.grazing > 0.4 ? 1.3 : 1)
    pose.jaw =
      this.jaw +
      (chewing && !this.dead ? Math.sin(this.clock * 6.4) * 0.075 * Math.min(1, chewing) : 0)

    // Ears flick one at a time.
    this.earLeft -= dt
    if (this.earLeft <= 0) {
      this.earLeft = 0.5 + this.random() * 3.5
      this.earFlick = 1
      this.earSide = this.random() < 0.5 ? 0 : 1
    }
    this.earFlick = Math.max(0, this.earFlick - dt * 3.2)
    const shake = Math.sin(this.earFlick * 14) * this.earFlick
    if (this.kind === 'elephant') {
      const fan = Math.sin(this.clock * 1.5) * 0.5 + 0.5
      pose.ears[0] = pose.ears[1] = fan * fan * 0.55
    } else {
      pose.ears[0] = shake * (this.earSide ? 0.1 : 0.55) + fast * 0.4
      pose.ears[1] = shake * (this.earSide ? 0.55 : 0.1) + fast * 0.4
    }

    // Tail: a slow swing, and a swat at flies now and then.
    this.flickLeft -= dt
    if (this.flickLeft <= 0) {
      this.flickLeft = 2 + this.random() * 7
      this.flick = (this.random() < 0.5 ? -1 : 1) * spec.tail.flick
    }
    this.flick = near(this.flick, 0, 2.4, dt)
    pose.tailPhase = this.clock * spec.tail.pace * (this.act === 'bark' ? 2.4 : 1)
    pose.tailWave =
      spec.tail.wave * (1 - this.down * 0.6) * (this.act === 'bark' ? 2 : 1) +
      Math.abs(this.flick) * 0.35
    pose.tailSide = Math.sin(this.clock * 3.1) * this.flick + pose.sway * 0.6
    // Resting animals lay the tail along the ground, or let it hang from a wall.
    const flat = Math.max(dropR, seat)
    if (this.kind === 'dog') {
      pose.tailUp = this.scared > 0 ? -1.2 : flat * -1.15
      pose.tailBend = this.scared > 0 ? -0.15 : flat * -0.42
    } else if (this.kind === 'langur') {
      const hang = this.perch !== null ? -1.75 : -0.95
      pose.tailUp = seat * hang - fast * 0.4 - (airborne ? 0.6 : 0)
      pose.tailBend = seat * -0.5
    } else if (waterfowl) {
      pose.tailUp = this.dance * 1.55
      pose.tailBend = 0
    } else {
      pose.tailUp = fast * 0.5 + flat * 0.45
      pose.tailBend = flat * 0.36 + fast * 0.12
    }
    pose.trunk = Math.sin(this.clock * 0.6) * 0.09 + (go > 0.2 ? 0 : 0.05)
    pose.trunkSide =
      Math.sin(this.clock * 0.83 + 1) * 0.11 + Math.sin(this.stride * Math.PI * 2) * 0.05 * go

    if (this.glad) {
      pose.tailPhase = this.clock * 15
      pose.tailWave = 0.9
      pose.sway += Math.sin(this.clock * 15) * hip * 0.02
    }
    if (this.dead) {
      pose.tailWave = pose.tailSide = 0
      pose.tailUp = -0.35
      pose.tailBend = -0.1
      pose.ears[0] = pose.ears[1] = 0.3
      pose.trunk = pose.trunkSide = 0.1
    }
    const F = pose.feet
    F[0].fold = F[1].fold = dropF * (1 - this.side * 0.85)
    F[2].fold = F[3].fold = Math.max(dropR, seat) * (1 - this.side * 0.75)
    if (this.act === 'scratch' && this.seat > 0.8) {
      // One hind foot rakes at the neck.
      F[2].fold = 0
      F[2].x = rig.legs[2].a.x * 2.1
      F[2].z = rig.at[CHEST].z * 0.62
      F[2].y = rig.at[CHEST].y * (0.4 + 0.07 * Math.sin(this.clock * 34))
      F[2].pitch = 0.6
      F[2].shin = -0.5
      F[2].yaw = 0
      pose.head += 0.25
      pose.look = -0.75
    }

    const rolled = this.dead ? this.side : ease(this.side)
    const tip = rolled * (this.dead ? 1.5 : 1.42)
    const way = this.dead ? this.toppleTo : 1
    let rx = p.x - ax
    let ry = p.y - ay
    let rz = p.z - az
    if (tip > 0) {
      // Rolls onto the flank and rests on half its own width.
      const high = (lie[1] + lie[0]) / 2
      const wide = this.flank * 0.96
      pose.roll += tip * way
      const over = Math.sin(tip) * high * scale * way
      rx += c * over
      rz -= s * over
      ry += (lerp(high, wide, rolled) - high * Math.cos(tip)) * scale
    }
    this.drawn.set(ax, ay, az)
    solve(
      rig,
      pose,
      this.folds,
      this.floor,
      rx,
      ry,
      rz,
      this.heading,
      scale,
      bones,
      this.row,
      this.young ? 1.28 : 1
    )
  }

  /** Follows a point on the body, such as the back or the nose. at is where the point is on the still model. */
  anchor(
    bone: number,
    at: readonly [number, number, number],
    pos: THREE.Vector3,
    turn?: THREE.Quaternion
  ) {
    const o = (this.row * ROW + bone * 3) * 4
    const m = bones
    const [x, y, z] = at
    pos.set(
      m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3],
      m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + m[o + 7],
      m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + m[o + 11]
    )
    pos.add(this.drawn)
    if (!turn) return
    BASIS.makeBasis(
      SIDE.set(m[o], m[o + 4], m[o + 8]).normalize(),
      UP.set(m[o + 1], m[o + 5], m[o + 9]).normalize(),
      AHEAD.set(m[o + 2], m[o + 6], m[o + 10]).normalize()
    )
    turn.setFromRotationMatrix(BASIS)
  }

  /** A joint of the still model, such as the nose. */
  joint(name: string) {
    const [x, y, z] = this.rig.baked.joints[name]
    return { x, y, z }
  }

  /** Tonnes. */
  get mass() {
    return this.spec.mass
  }

  /** Size against the still model. */
  get size() {
    return this.scale
  }
}
