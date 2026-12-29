import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { Animal, Rein } from '../animals'
import type { Ropes } from '../animals/cart'
import { Mounted } from '../people/mounted'
import { ROAD } from '../world/data'
import type { CameraTarget } from './camera'
import type { Game } from './game'
import { rumble } from './gamepad'
import { Mood } from './moods'
import { MOUNTS, type Mount, RIDABLE, type Ridable, ridable } from './mounts'
import type { Npc } from './npc'
import { GROUP } from './physics'
import { store } from './store'

const { clamp } = THREE.MathUtils
const V = new THREE.Vector3()
const W = new THREE.Vector3()
const F = new THREE.Vector3()
const Q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const step = (v: number, to: number, by: number) =>
  v < to ? Math.min(to, v + by) : Math.max(to, v - by)

/** Walking speed on the way to the animal. */
const APPROACH = 2.6
/** Ground this much higher than the feet stops an animal like a wall. */
const STEP = 0.55
/** The deepest drop it walks off on its own. */
const DROP = 1.7

type Phase = 'walk' | 'kneel' | 'up' | 'rise' | 'ride' | 'fold' | 'down'

/** Where a rider feels for awnings: angles from straight ahead, and how far. */
const SHUN = [
  [Math.PI / 2, 0.75],
  [-Math.PI / 2, 0.75],
  [0.5, 1.9],
  [-0.5, 1.9]
] as const

/** Riding for the hero: climbing on, steering, staying on, and getting off. */
export class Riding {
  /** The animal under the hero, or the one they are climbing on or off. */
  beast: Animal | null = null
  /** The animal the hero rode last. It waits nearby and comes when you whistle. */
  friend: Animal | null = null
  /** Breath left for a gallop, from 0 to 1. */
  wind = 1
  /** Lean while the animal bucks, from -1 to 1. Past either end the hero falls. */
  sway = 0
  private phase: Phase = 'ride'
  private spec: Mount = MOUNTS.cow
  private kind: Ridable = 'cow'
  private pose: Mounted | null = null
  private t = 0
  /** 1 climbs from the animal's left and -1 from its right. */
  private side = 1
  private readonly body: RAPIER.RigidBody
  private collider: RAPIER.Collider | null = null
  private readonly mover: RAPIER.KinematicCharacterController
  private readonly pos = new THREE.Vector3()
  private readonly last = new THREE.Vector3()
  private readonly rein: Rein
  private heading = 0
  private lastHeading = 0
  private speed = 0
  private turning = 0
  private vy = 0
  private air = 0
  private flight = 0
  private front = 0
  private rear = 0
  /** How far the reins are pulled: -1 left, 1 right. It builds while a key is down and lets go at once. */
  private hand = 0
  private want = 0
  /** Turning speed that a wall ahead asks for, and seconds spent pushing without getting anywhere. */
  private guide = 0
  private pinned = 0
  private easing = 0
  private easeTo = 1
  private leap = false
  private swayV = 0
  private kickAt = 0
  private kick = 0
  private buckFor = 0
  private tired = false
  private braking = false
  private hoofAt = 0
  private patFor = 0
  private readonly reach = new THREE.Vector3()
  private lastShout = -99

  constructor(private readonly g: Game) {
    this.mood = new Mood(g, this)
    g.saves.add('mount', {
      write: () => this.mine,
      read: d => {
        this.mine = RIDABLE.find(k => k === d) ?? null
        this.friend = null
      }
    })
    const w = g.physics.world
    this.body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
    this.body.setEnabled(false)
    this.mover = w.createCharacterController(0.03)
    this.mover.setSlideEnabled(true)
    this.mover.setApplyImpulsesToDynamicBodies(false)
    this.rein = {
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      turning: 0,
      front: 0,
      rear: 0,
      air: null,
      swim: false,
      kneel: false,
      graze: false,
      buck: 0,
      floor: (x, z) => this.floor(x, z)
    }
  }

  /** The animal that was brought to you. It lets you ride at once and bucks only when it is hurt. */
  private tame: Animal | null = null

  /** Puts a ridable animal on open ground beside the hero, ready to climb on. */
  spawn(kind: Ridable): Animal | null {
    const { g } = this
    const { pos, heading } = g.player
    const reach = kind === 'elephant' ? 3.4 : 2.2
    for (let i = 0; i < 14; i++) {
      const a = heading + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.45
      const x = pos.x + Math.sin(a) * reach
      const z = pos.z + Math.cos(a) * reach
      const y = g.surface(x, z)
      if (g.solidAt(x, z, y) || Math.abs(y - pos.y) > 1) continue
      const b = g.fauna.adopt(kind, x, z, a + Math.PI / 2)
      this.remember(b)
      this.tame = b
      return b
    }
    return null
  }

  /** The closest animal the hero could climb on, and how far its side is. */
  near(at: THREE.Vector3, range: number) {
    let best: { a: Animal; d: number; kind: Ridable } | null = null
    for (const a of this.g.animals.all) {
      if (
        !ridable(a.kind) ||
        a.dead ||
        a.size < 0.8 ||
        a === this.beast ||
        // The groom keeps his horse. Other riders can lose theirs to you.
        (a.rein && !this.g.fauna.keepers.rides(a)) ||
        this.g.fauna.keepers.yoked(a)
      )
        continue
      const d = Math.hypot(a.position.x - at.x, a.position.z - at.z) - a.radius
      if (d < range && Math.abs(a.position.y - at.y) < 1.5 && (!best || d < best.d))
        best = { a, d, kind: a.kind }
    }
    return best
  }

  /** Trust of a kind of animal, from 0 to 1. It grows as you ride. */
  bond(kind: Ridable) {
    return clamp(this.g.stats[`bond_${kind}`] ?? 0, 0, 1)
  }

  private trust(more: number) {
    this.g.stats[`bond_${this.kind}`] = clamp(this.bond(this.kind) + more, 0, 1)
  }

  /** The kind of animal the hero rode last, kept in the save. */
  private mine: Ridable | null = null

  private remember(a: Animal) {
    if (ridable(a.kind)) this.mine = a.kind
    if (this.friend && this.friend !== a) this.g.fauna.release(this.friend)
    this.friend = a
  }

  /** Whether you ride almost as fast as the animal can run. */
  get gallop() {
    return !!this.beast && this.riding && this.speed > this.spec.gallop * 0.75
  }

  /** Whether the hero is in the saddle and in charge. */
  get riding() {
    return this.phase === 'ride' && !!this.beast
  }

  get swimming() {
    return this.rein.swim
  }

  /** Walks the hero to the nearer flank of an animal and up on its back. */
  board(a: Animal) {
    if (!ridable(a.kind)) return
    const { g } = this
    if (g.player.person.ragdolling) g.player.person.recover()
    this.kind = a.kind
    this.spec = MOUNTS[a.kind]
    this.beast = a
    this.pos.copy(a.position)
    this.last.copy(this.pos)
    this.heading = this.lastHeading = a.heading
    this.speed = this.turning = this.vy = this.air = this.want = this.hand = 0
    this.guide = this.pinned = this.easing = 0
    this.mood.settle()
    this.wind = 1
    this.sway = this.swayV = this.buckFor = this.patFor = 0
    this.tired = false
    this.leap = false
    this.front = this.rear = a.position.y
    this.sync(1)
    this.rein.kneel = this.rein.swim = this.rein.graze = false
    this.rein.buck = 0
    this.rein.air = null
    a.steerBy(this.rein)
    const s = Math.sin(a.heading)
    const c = Math.cos(a.heading)
    const dx = g.player.pos.x - a.position.x
    const dz = g.player.pos.z - a.position.z
    this.side = dx * c - dz * s >= 0 ? 1 : -1
    // The far side is better than a wall.
    this.spot(this.side, V)
    if (g.solidAt(V.x, V.z, V.y)) this.side *= -1
    this.phase = 'walk'
    this.t = 0
    g.fauna.keepers.taken(a)
    a.steerBy(this.rein)
    const owner = g.fauna.owner(a)
    if (owner) this.steal(a, owner)
  }

  /** Jumps a step to the side, away from a noise. */
  shy(from: THREE.Vector3) {
    const [s, c] = [Math.sin(this.heading), Math.cos(this.heading)]
    const left = (from.x - this.pos.x) * c - (from.z - this.pos.z) * s > 0
    this.guide = left ? -2.4 : 2.4
    this.startled = 0.35
    this.g.camera.jolt(0.12)
  }
  private startled = 0

  /** People stop to admire it. */
  show() {
    this.applaud(12, 'photo')
  }

  /** Someone was minding this animal. */
  private steal(a: Animal, owner: Npc) {
    const { g } = this
    g.police.crime('theft', a.position)
    owner.person.stop()
    owner.keep = false
    owner.setMood('hunt')
    owner.person.play('argue', { upper: true })
    g.talk.cry(owner, 'gasp')
    const word = a.kind === 'horse' ? 'Arre, my wedding horse!' : `Arre! That is my ${a.kind}!`
    store.set({ subtitle: { who: 'Owner', text: word } })
    g.later(3, () => {
      if (store.state.subtitle?.text === word) store.set({ subtitle: null })
    })
  }

  /** Where to stand beside the animal to climb on. */
  private spot(side: number, out: THREE.Vector3) {
    const a = this.beast as Animal
    const { at } = this.spec.seat
    const off = (this.kind === 'elephant' ? 1.25 : 0.72) * side
    const s = Math.sin(a.heading)
    const c = Math.cos(a.heading)
    const z = at[2] * a.size
    out.set(a.position.x + c * off + s * z, 0, a.position.z - s * off + c * z)
    out.y = this.stand(out.x, out.z, a.position.y)
    return out
  }

  /** Where the hero's feet go at a point: the ground, or treading water. */
  private stand(x: number, z: number, from: number) {
    const { g } = this
    let y = g.surface(x, z, from)
    if (this.phase === 'down') {
      // The banks of a causeway are solid, but only the physics engine knows them.
      const bank = this.floor(x, z)
      if (Math.abs(bank - from) < 1.2) y = Math.max(y, bank)
    }
    return g.world.shoreAt(x, z) < 5 ? Math.max(y, g.world.waterLevel(x, z) - 1.32) : y
  }

  /** Runs once a frame before physics. */
  control(dt: number) {
    const { g } = this
    const { input, player } = g
    const a = this.beast
    if (!a) return
    player.aiming =
      this.phase === 'ride' && !player.frozen && g.combat.oneHanded && input.held('aim')
    if (this.phase !== 'ride') return
    const { spec } = this
    const mx = player.frozen ? 0 : input.moveX
    const my = player.frozen ? 0 : input.moveY
    const wild = this.buckFor > 0
    if (wild) this.wrestle(dt, mx)
    if (this.beast !== a) return
    if (input.hit('enter') && !player.frozen && !wild) {
      this.getOff()
      return
    }
    // The keys pull the reins as a wheel turns a car, whatever the camera looks at. Back slows it, then steps it back.
    const to = wild ? 0 : clamp(mx, -1, 1)
    const eases = to * this.hand < 0 || Math.abs(to) < Math.abs(this.hand)
    this.hand += clamp(to - this.hand, -dt * (eases ? 14 : 8), dt * (eases ? 14 : 8))
    const go = my > 0.1
    const back = my < -0.3
    const spur = input.held('sprint') && my > 0.4 && this.wind > 0.02 && !wild
    const wet = this.rein.swim
    const pace = wet
      ? spur
        ? 2.6
        : 1.7
      : spur
        ? spec.gallop * (0.6 + 0.4 * Math.min(1, this.wind * 3))
        : input.held('crouch') || my < 0.6
          ? spec.walk
          : spec.trot
    this.want = wild
      ? 1.4
      : back
        ? this.speed > 0.4
          ? 0
          : -0.55 * spec.walk
        : go
          ? pace * this.mood.pace
          : Math.abs(mx) > 0.2
            ? spec.walk * 0.45
            : 0
    this.braking = back
    if (this.mood.holds) this.want = 0
    this.rein.graze = this.mood.grazes && this.speed < 0.3
    const fresh = 1 + this.bond(this.kind) * 0.6
    this.wind = clamp(this.wind + (spur ? -dt / (spec.wind * fresh) : dt / 8), 0, 1)
    if (this.wind <= 0.02 && !this.tired) {
      this.tired = true
      g.notify('Out of Breath', `${this.first} needs to trot for a moment.`, 'info')
    } else if (this.wind > 0.5) this.tired = false
    if (input.hit('jump') && !wild && spec.leap && !this.air && !wet) this.leap = true
    if (input.hit('use') && this.speed < 0.6 && !player.aiming) this.coax()
    this.mood.update(dt, go)
  }

  /** The first word of its name, for short messages. */
  get first() {
    return this.spec.name.split(' ')[0]
  }

  /** Strokes the neck and clicks the tongue. It ends whatever the animal was busy with, and it likes you more. */
  coax() {
    if (this.phase !== 'ride' || this.patFor || this.buckFor > 0) return
    const { g } = this
    this.patFor = 1.5
    this.trust(0.04)
    this.wind = Math.min(1, this.wind + 0.15)
    for (const wait of [0, 0.16])
      g.later(wait, () => g.sound.play('uiMove', { at: this.pos, rate: 0.7 }))
    this.mood.coaxed()
  }

  /** What the animal under the hero is like today. */
  readonly mood: Mood

  /** Makes the animal buck unless it trusts you. hard is from 0 to 1. */
  provoke(hard: number) {
    if (this.phase !== 'ride' || this.buckFor > 0 || this.rein.swim) return
    if (this.beast === this.tame && hard < 0.8) return
    // A practised rider sits so well that the animal calms down sooner.
    // Each fall teaches you its rhythm, so the next try is easier.
    const falls = this.falls.get(this.kind) ?? 0
    const anger = hard * (1 - this.bond(this.kind) * 0.85) * this.g.economy.seat * 0.75 ** falls
    if (anger < 0.14) return
    this.buckFor = 2.1 + anger * 3.4
    this.anger = anger
    this.sway = (Math.random() < 0.5 ? -1 : 1) * 0.12
    this.swayV = 0
    this.kickAt = 0
    this.beast?.cry('angry')
  }
  private anger = 0
  /** Times each kind threw the hero since it last calmed down. */
  private readonly falls = new Map<Ridable, number>()

  /** The animal under the hero was hit. It panics, or goes down and takes the hero with it. */
  hurt(killed: boolean) {
    if (!killed) {
      this.g.camera.jolt(0.3)
      if (this.phase === 'ride' && !this.buckFor) this.provoke(0.8)
      return
    }
    const { heading: h, speed } = this
    if (!this.pose) {
      this.let()
      this.g.player.place(this.g.player.pos.x, this.g.player.pos.z, this.g.player.heading)
      return
    }
    V.set(Math.sin(h) * speed * 0.8, 1.4, Math.cos(h) * speed * 0.8)
    F.set(Math.sin(h) * 60, 30, Math.cos(h) * 60)
    this.cast(V, F)
    this.g.player.hurt(5 + speed, null)
  }

  /** The skill check: lean against each throw of the back. */
  private wrestle(dt: number, mx: number) {
    const { g } = this
    this.buckFor -= dt
    this.kickAt -= dt
    if (this.kickAt <= 0) {
      this.kickAt = 0.62 + Math.random() * 0.5
      this.kick = (Math.random() < 0.5 ? -1 : 1) * (0.8 + this.anger * 1.65)
      rumble(0.5 + this.anger * 0.5, 0.6, 160)
      g.camera.jolt(0.1 + this.anger * 0.12)
    }
    this.swayV += (this.sway * 2.1 + this.kick * 1.1 + mx * 4.4) * dt
    this.swayV *= Math.exp(-1.7 * dt)
    this.kick *= Math.exp(-3 * dt)
    this.sway += this.swayV * dt
    if (Math.abs(this.sway) >= 1) {
      this.thrown(this.sway)
      return
    }
    if (this.buckFor > 0) return
    this.buckFor = 0
    this.trust(0.16)
    this.falls.delete(this.kind)
    g.notify('It Settles Down', `${this.spec.name} trusts you a little more.`, 'good')
  }

  /** Pitches the hero over the shoulder of the animal. */
  private thrown(side: number) {
    const { g } = this
    const { heading: h, speed } = this
    const a = this.beast as Animal
    // sway is positive to the rider's right, which is the animal's -x.
    const [rx, rz] = [-Math.cos(h) * Math.sign(side), Math.sin(h) * Math.sign(side)]
    V.set(rx * 2.6 + Math.sin(h) * speed * 0.7, 3.2, rz * 2.6 + Math.cos(h) * speed * 0.7)
    F.set(rx * 90, 70, rz * 90)
    this.falls.set(this.kind, (this.falls.get(this.kind) ?? 0) + 1)
    this.trust(0.06)
    this.cast(V, F)
    g.notify('Thrown Off', `Lean against each kick. ${this.first} is easier the next time.`, 'info')
    g.stats.thrown = (g.stats.thrown ?? 0) + 1
    g.player.hurt(6, null)
    g.camera.jolt(0.5)
    // It trots off a little way and waits, so you can try again.
    a.behave('flee', V.copy(g.player.pos).clone())
    g.later(1.6, () => {
      if (!a.rein && !a.dead) a.behave('still')
    })
    this.applaud(14, 'laugh')
  }

  /** Separates hero and animal at once and drops the hero as a ragdoll. */
  cast(velocity: THREE.Vector3, force: THREE.Vector3) {
    const { player } = this.g
    velocity = velocity.clone()
    force = force.clone()
    this.let()
    player.state = 'foot'
    player.knock(force, velocity, { spill: -1 })
  }

  /** Lets the animal go and clears everything the ride set. The hero's place is up to the caller. */
  let() {
    const a = this.beast
    const { player, combat } = this.g
    if (!a) return
    this.beast = null
    this.rein.buck = 0
    this.rein.kneel = false
    this.buckFor = 0
    this.body.setEnabled(false)
    if (this.collider) this.g.physics.world.removeCollider(this.collider, false)
    this.collider = null
    if (a.dead) this.mine = null
    else {
      a.steerBy(null)
      this.remember(a)
      if (!this.g.fauna.owner(a)) this.g.fauna.keep(a)
    }
    player.person.ride(null)
    player.person.lookAt(null)
    this.pose = null
    combat.arm(player.person, 'hero', combat.current)
    store.set({ vehicle: null })
  }

  private getOff() {
    if (this.speed > 4.5) {
      // Rolling off at speed hurts.
      const { heading: h, speed } = this
      V.set(Math.sin(h) * speed, 1.5, Math.cos(h) * speed)
      F.set(Math.cos(h) * 60, 30, -Math.sin(h) * 60)
      this.cast(V, F)
      this.g.player.hurt(speed * 1.6, null)
      return
    }
    this.want = 0
    this.phase = 'fold'
    this.t = 0
    this.g.player.aiming = false
    if (this.spec.kneels) this.rein.kneel = true
  }

  /** Highest solid floor under a point, from about the animal's knees down. */
  private floor(x: number, z: number) {
    const { ray, physics, ground } = this.g
    const y = this.pos.y + 0.95
    ray.origin.x = x
    ray.origin.y = y
    ray.origin.z = z
    ray.dir.x = ray.dir.z = 0
    ray.dir.y = -1
    const hit = physics.world.castRay(ray, 30, true, undefined, GROUP.rayWorld)
    const land = ground.at(x, z)
    const top = hit && hit.timeOfImpact > 0.01 ? y - hit.timeOfImpact : land
    // The physics engine sometimes misses the ground on steep streets.
    return Math.max(top, land < this.pos.y + 1.2 ? land : -1e9)
  }

  /** Moves the animal. Runs before every fixed physics step. */
  step(h: number) {
    const a = this.beast
    if (!a) return
    this.last.copy(this.pos)
    this.lastHeading = this.heading
    const { spec, g } = this
    if (this.phase !== 'ride' && this.phase !== 'fold') return
    const size = a.size
    const water =
      g.world.shoreAt(this.pos.x, this.pos.z) < 0
        ? g.world.waterLevel(this.pos.x, this.pos.z)
        : -1e9
    const fast = this.speed / spec.gallop
    this.unpin(h)
    const ease = this.easing > 0
    const want = ease ? -0.8 : this.want * (1 - Math.min(0.3, Math.abs(this.hand) * 0.3 * fast))
    const rate =
      Math.abs(want) > Math.abs(this.speed) && want * this.speed >= 0
        ? // The first step comes at once, and the long strides follow.
          spec.gain * (this.speed < spec.walk ? 3 : 1.15)
        : this.braking || ease
          ? 9
          : 3.2 + this.speed * 0.5
    if (!this.air) this.speed = step(this.speed, want, rate * h)
    const quick = THREE.MathUtils.lerp(spec.turn[0], spec.turn[1], Math.min(1, Math.max(0, fast)))
    let swing =
      this.buckFor > 0
        ? Math.sin(g.time * 1.9) * 0.9
        : -Math.sign(this.hand) * Math.abs(this.hand) ** 1.3 * quick
    // Pulling into a wall gives way to going along it.
    if (this.guide && (swing * this.guide <= 0 || Math.abs(swing) < Math.abs(this.guide)))
      swing = this.guide
    if (ease) swing = this.easeTo * 1.5
    this.turning += (swing - this.turning) * Math.min(1, h * 20)
    this.startled -= h
    if (this.startled <= 0) this.guide = 0
    const next = this.heading + this.turning * h
    const s = Math.sin(next)
    const c = Math.cos(next)
    const nose = (spec.body[0] + spec.body[1]) * size
    this.heading = wrap(next)
    let dx = Math.sin(this.heading) * this.speed * h
    let dz = Math.cos(this.heading) * this.speed * h
    const ahead = nose + 0.12
    const nx = this.pos.x + Math.sin(this.heading) * ahead
    const nz = this.pos.z + Math.cos(this.heading) * ahead
    const lead = this.floor(nx, nz)
    const down = this.pos.y - lead
    // The map's shore runs a little outside the wall that holds the water.
    const wet = g.world.shoreAt(nx, nz) < 5 ? g.world.waterLevel(nx, nz) - lead : 0
    const deep =
      !spec.swims &&
      this.bond(this.kind) < 0.3 &&
      !this.rein.swim &&
      wet > spec.body[2] * size * 0.85
    // No animal steps off a roof, though one that swims jumps into a lake.
    const cliff = down > DROP && wet < 1.2 && !this.air && !this.leap
    if (this.speed > 0.05 && (deep || cliff || (lead - this.pos.y > STEP && !this.rein.swim))) {
      // Round a step or a ledge there is often a way on one side.
      if (!deep && !cliff) this.guide = this.wayRound(ahead)
      dx = dz = 0
      if (this.speed > 4 && !deep && !this.guide) this.balk()
      this.speed = Math.min(this.speed, 0.3)
      if (deep) this.refuse()
    }
    if (this.collider) {
      this.mover.computeColliderMovement(
        this.collider,
        { x: dx, y: 0, z: dz },
        RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
        GROUP.person
      )
      const m = this.mover.computedMovement()
      const asked = Math.hypot(dx, dz)
      const got = Math.hypot(m.x, m.z)
      if (asked > 1e-4 && got < asked * 0.92 && this.speed > 0) {
        // It brushes along a wall and turns with it. Only a wall it runs straight into stops it.
        if (got > asked * 0.2)
          this.guide = Math.sign(m.x * c - m.z * s) * (0.7 + 1.5 * (1 - got / asked))
        this.speed = Math.max(0.8, Math.min(this.speed, got / h + 1.2))
      }
      this.pos.x += m.x
      this.pos.z += m.z
      this.feel(1, size)
      this.feel(-1, size)
      if (this.phase === 'ride') this.shun(size)
    }
    const f = spec.body[0] * size
    this.front = this.floor(this.pos.x + s * f, this.pos.z + c * f)
    this.rear = this.floor(this.pos.x - s * f, this.pos.z - c * f)
    const land = (this.front + this.rear) / 2
    // Afloat, the back stays just clear of the surface.
    const draught = spec.seat.at[1] * size * 0.86
    const swim = water - draught > land
    if (swim !== this.rein.swim) {
      this.rein.swim = swim
      if (swim) g.sound.play('splash', { at: this.pos })
    }
    if (swim) {
      const bob = Math.sin(g.time * 2.1) * 0.03
      this.pos.y += (water - draught + bob - this.pos.y) * Math.min(1, h * 5)
      this.front = this.rear = this.pos.y
      this.air = this.vy = 0
      return
    }
    if (this.leap) {
      this.leap = false
      this.vy = spec.leap
      this.air = 1e-3
      this.flight = (2 * spec.leap) / 13
      g.sound.play('jump', { at: this.pos, rate: 0.8 })
    }
    if (this.air || this.pos.y - land > 0.7) {
      if (!this.air) this.flight = 0.8
      this.air += h
      this.vy -= 13 * h
      this.pos.y += this.vy * h
      if (this.pos.y > land || this.vy > 0) {
        this.front = this.rear = this.pos.y
        return
      }
      const hard = -this.vy
      this.air = this.vy = 0
      g.sound.play('land', { at: this.pos, gain: 0.8 })
      g.camera.jolt(clamp(hard * 0.03, 0.08, 0.5))
      if (hard > 11) this.tumble(hard)
    }
    this.pos.y = land
  }

  /**
   * Feels for a wall in front of the nose or behind the rump, and eases the body away from it.
   * The solid body is shorter than the animal, so without this the head would go through walls.
   */
  private feel(end: 1 | -1, size: number) {
    const { ray, physics } = this.g
    const reach = (end > 0 ? this.spec.ends[0] : this.spec.ends[1]) * size
    ray.origin.x = this.pos.x
    ray.origin.y = this.pos.y + this.spec.body[2] * size
    ray.origin.z = this.pos.z
    ray.dir.x = Math.sin(this.heading) * end
    ray.dir.y = 0
    ray.dir.z = Math.cos(this.heading) * end
    const cast = () =>
      physics.world.castRayAndGetNormal(ray, reach, true, undefined, GROUP.rayWorld)
    let hit = cast()
    if (!hit) {
      // The low wall of a causeway passes under the belly, so feel for it at the knees too. A slope is no wall.
      ray.origin.y = this.pos.y + 0.6
      hit = cast()
      if (hit && Math.abs(hit.normal.y) > 0.5) return
    }
    if (!hit) return
    // A wall it brushes past pushes it sideways. One it faces holds it back.
    const { x, z } = hit.normal
    const into = -(x * ray.dir.x + z * ray.dir.z)
    if (into < 0.05) return
    const push = Math.min(0.12, (reach - hit.timeOfImpact) * into * 0.5)
    this.pos.x += x * push
    this.pos.z += z * push
    if (end < 0 || this.speed <= 0) return
    if (into > 0.94 && this.speed > 4.5) this.balk()
    this.speed = Math.min(this.speed, THREE.MathUtils.lerp(this.spec.gallop, 0.7, into))
    const [tx, tz] = [ray.dir.x + x * into, ray.dir.z + z * into]
    // It reads the wall like any animal: square to it, it turns to the open side by itself.
    const turn =
      into < 0.96
        ? Math.sign(tx * ray.dir.z - tz * ray.dir.x)
        : this.hand
          ? -Math.sign(this.hand)
          : this.roomier()
    if (turn) this.guide = turn * (0.8 + 1.6 * into)
  }

  /** Steers clear of awnings, which hang at the height of whoever sits up here. A person on foot walks under them. */
  private shun(size: number) {
    const { ray, physics } = this.g
    const seat = this.pos.y + this.spec.seat.at[1] * size
    ray.origin.x = this.pos.x
    ray.origin.z = this.pos.z
    ray.dir.y = 0
    for (const up of [0.15, 0.6, 1.05])
      for (const [turn, reach] of SHUN) {
        const a = this.heading + turn
        ray.origin.y = seat + up
        ray.dir.x = Math.sin(a)
        ray.dir.z = Math.cos(a)
        const hit = physics.world.castRay(ray, reach, true, undefined, GROUP.rayShade)
        if (!hit) continue
        // Away from it, to the side only, so nobody is held up by a piece of cloth.
        const side = Math.sign(turn)
        const push = Math.min(0.06, (reach - hit.timeOfImpact) * 0.25)
        this.pos.x -= Math.cos(this.heading) * side * push
        this.pos.z += Math.sin(this.heading) * side * push
        if (reach > 1) this.guide = -side * 0.9
      }
  }

  /** Looks for a floor it can step onto a little to the left and right. Returns the turning speed towards it, or 0. */
  private wayRound(ahead: number) {
    for (const a of [0.45, 0.9])
      for (const side of this.hand > 0 ? [-1, 1] : [1, -1]) {
        const h = this.heading + a * side
        const y = this.floor(this.pos.x + Math.sin(h) * ahead, this.pos.z + Math.cos(h) * ahead)
        if (Math.abs(y - this.pos.y) < STEP) return side * 1.8
      }
    return 0
  }

  /** Someone who pushes on for over a second without moving is stuck. It steps back and turns to the open side. */
  private unpin(h: number) {
    if (this.easing > 0) {
      this.easing -= h
      return
    }
    const moved = Math.hypot(this.pos.x - this.from.x, this.pos.z - this.from.z)
    if (moved > 0.35 || this.want < 0.5 || this.air || this.rein.swim) {
      this.from.copy(this.pos)
      this.pinned = 0
      return
    }
    this.pinned += h
    if (this.pinned < 1.3) return
    this.pinned = 0
    this.easing = 0.9
    this.easeTo = this.hand ? -Math.sign(this.hand) : this.roomier()
  }
  private readonly from = new THREE.Vector3()

  /** Which side has more open space: 1 for left and -1 for right. */
  private roomier() {
    const { ray, physics } = this.g
    const reach = (side: number) => {
      ray.origin.x = this.pos.x
      ray.origin.y = this.pos.y + 0.9
      ray.origin.z = this.pos.z
      ray.dir.x = Math.cos(this.heading) * side
      ray.dir.y = 0
      ray.dir.z = -Math.sin(this.heading) * side
      return physics.world.castRay(ray, 8, true, undefined, GROUP.rayWorld)?.timeOfImpact ?? 8
    }
    return reach(1) >= reach(-1) ? 1 : -1
  }

  /** Stops dead at a wall. The hero hangs on, or goes over its head at a gallop. */
  private balk() {
    const { g } = this
    const hard = this.speed / this.spec.gallop
    g.camera.jolt(0.25 + hard * 0.3)
    g.sound.play('bodyFall', { at: this.pos, gain: 0.5 })
    if (this.speed > 9.4 && this.phase === 'ride') this.pending = this.speed
  }
  /** Speed at which the hero leaves over the animal's head, once the physics step is over. */
  private pending = 0

  private tumble(hard: number) {
    if (this.phase === 'ride') this.pending = hard
  }

  /** A word on why the animal stops at the water. */
  private refuse() {
    const { g } = this
    if (g.time < this.lastShout + 8) return
    this.lastShout = g.time
    g.notify(
      'Too Deep',
      `${this.spec.name} won’t swim with a stranger. Ride together a little longer.`
    )
  }

  private sync(alpha: number) {
    const { rein } = this
    rein.x = this.last.x + (this.pos.x - this.last.x) * alpha
    rein.z = this.last.z + (this.pos.z - this.last.z) * alpha
    rein.heading = this.lastHeading + wrap(this.heading - this.lastHeading) * alpha
    rein.speed = this.speed
    rein.turning = this.turning
    rein.front = this.front
    rein.rear = this.rear
    rein.air = this.air ? Math.min(1, this.air / this.flight) : null
    const wild = this.buckFor > 0 ? Math.min(1, this.buckFor) * (0.55 + this.anger * 0.45) : 0
    rein.buck += (wild - rein.buck) * 0.2
  }

  /** Runs once a frame after physics, before the animals move. */
  update(dt: number, alpha: number) {
    const a = this.beast
    if (!a) return
    const { g } = this
    const { player } = g
    this.t += dt
    if (this.pending) {
      const v = this.pending
      this.pending = 0
      const h = this.heading
      V.set(Math.sin(h) * v * 0.75, 3, Math.cos(h) * v * 0.75)
      F.set(Math.sin(h) * 80, 60, Math.cos(h) * 80)
      this.cast(V, F)
      player.hurt(8, null)
      this.applaud(14, 'laugh')
      return
    }
    this.sync(alpha)
    if (this.phase === 'walk') this.approach(a, dt)
    if (this.phase === 'kneel' && (a.kneeling >= 0.98 || !this.spec.kneels)) this.climb()
    if (this.phase === 'rise' && a.kneeling <= 0.02) {
      this.phase = 'ride'
      this.t = 0
      const { temper } = this.spec
      if (Math.random() < temper * 1.3) this.g.later(0.9, () => this.provoke(temper))
    }
    if (this.phase === 'fold' && this.speed < 0.15 && (!this.spec.kneels || a.kneeling >= 0.98))
      this.climbDown()
    if (this.phase === 'ride') {
      player.speed = this.speed
      g.stats.rode = (g.stats.rode ?? 0) + this.speed * dt
      if (this.speed > 1) this.trust((this.speed * dt) / 900)
      this.patFor = Math.max(0, this.patFor - dt)
      this.hooves(dt)
      if (this.rein.swim) this.wake(dt)
      this.traffic()
      this.crowd()
    }
    if (this.phase !== 'walk') {
      player.pos.copy(a.position)
      player.heading = this.heading
    }
  }

  private approach(a: Animal, dt: number) {
    const { g } = this
    const { player } = g
    const p = player.person
    if (this.t > 6 || g.time - player.hurtAt < 0.2) {
      this.let()
      player.place(player.pos.x, player.pos.z, player.heading)
      return
    }
    // Round the head or the tail to reach the far side.
    this.spot(this.side, V)
    const s = Math.sin(a.heading)
    const c = Math.cos(a.heading)
    const dx = player.pos.x - a.position.x
    const dz = player.pos.z - a.position.z
    const x = dx * c - dz * s
    const z = dx * s + dz * c
    const wide = (this.kind === 'elephant' ? 1.25 : 0.72) * 0.75
    if (x * this.side < wide * 0.8) {
      const end = (z >= 0 ? 1 : -1) * (a.radius * 1.35 + 0.35)
      const out =
        Math.abs(z) < Math.abs(end) - 0.2
          ? Math.sign(x || 1) * (wide + 0.5)
          : this.side * (wide + 0.5)
      V.set(a.position.x + c * out + s * end, 0, a.position.z - s * out + c * end)
    }
    const gx = V.x - player.pos.x
    const gz = V.z - player.pos.z
    const d = Math.hypot(gx, gz)
    const go = Math.min(d, APPROACH * dt)
    if (d > 0.02) {
      player.pos.x += (gx / d) * go
      player.pos.z += (gz / d) * go
    }
    const face = d > 0.35 ? Math.atan2(gx, gz) : a.heading - (this.side * Math.PI) / 2
    player.heading += wrap(face - player.heading) * Math.min(1, dt * 11)
    const feet = this.stand(player.pos.x, player.pos.z, player.pos.y)
    player.pos.y += (feet - player.pos.y) * Math.min(1, dt * 14)
    const afloat = feet > g.surface(player.pos.x, player.pos.z, player.pos.y) + 0.3
    if (afloat && !p.playing('swim')) p.play('swim', { loop: true })
    else if (!afloat && p.playing('swim')) p.stop('swim')
    p.root.position.copy(player.pos)
    p.root.rotation.set(0, player.heading, 0)
    p.locomote(d > 0.3 ? APPROACH : 0.6)
    p.lookAt(W.copy(a.position).setY(a.position.y + a.height * 0.8))
    // In a tight lane the last step may be blocked, so close is close enough.
    const near = d < 0.1 || (this.t > 2.8 && d < 0.9)
    if (
      near &&
      Math.abs(wrap(a.heading - (this.side * Math.PI) / 2 - player.heading)) <
        (near && d > 0.1 ? 1.6 : 0.25)
    ) {
      this.phase = 'kneel'
      this.t = 0
      p.locomote(0)
      this.rein.kneel = this.spec.kneels
      if (this.spec.kneels) p.play('wave', { upper: true })
    }
  }

  private seat(pos: THREE.Vector3, turn: THREE.Quaternion) {
    const { bone, at } = this.spec.seat
    ;(this.beast as Animal).anchor(bone, at, pos, turn)
  }

  private climb() {
    const { g } = this
    const { person } = g.player
    person.lookAt(null)
    this.seat(V, Q)
    const high = V.y - g.player.pos.y
    this.pose = new Mounted(this.spec.saddle)
    person.stop()
    person.ride(this.pose)
    this.pose.mount(this.side, high, this.kind === 'elephant' ? 1.4 : 0.85)
    g.combat.arm(person, 'hero', 'fists')
    g.sound.play('jump', { at: g.player.pos })
    this.phase = 'up'
    this.t = 0
    const [half, round] = this.spec.body
    const size = (this.beast as Animal).size
    this.collider = g.physics.world.createCollider(
      RAPIER.ColliderDesc.capsule(half * size, round * size)
        .setRotation(new THREE.Quaternion().setFromAxisAngle(V.set(1, 0, 0), Math.PI / 2))
        .setCollisionGroups(GROUP.person),
      this.body
    )
    this.place()
    this.body.setEnabled(true)
  }

  /** Moves the solid body to where the animal is. */
  private place() {
    const y = this.pos.y + this.spec.body[2] * ((this.beast as Animal).size ?? 1)
    this.body.setNextKinematicTranslation({ x: this.pos.x, y, z: this.pos.z })
    this.body.setNextKinematicRotation(Q.setFromAxisAngle(UP, this.heading))
  }

  private climbDown() {
    const { g } = this
    this.phase = 'down'
    this.t = 0
    this.side = 1
    this.spot(1, V)
    if (g.solidAt(V.x, V.z, V.y) || this.steep(V)) this.side = -1
    this.spot(this.side, V)
    this.seat(W, Q)
    this.pose?.dismount(this.side, W.y - V.y, this.kind === 'elephant' ? 1.2 : 0.75)
  }

  /** Runs once a frame after the animals move: seats the hero on the moving back. */
  carry() {
    const a = this.beast
    if (!a) return
    const { g, pose } = this
    const { person, aiming } = g.player
    if (this.phase === 'ride' || this.phase === 'fold') this.place()
    if (!pose) return
    this.seat(person.root.position, person.root.quaternion)
    person.locomote(0)
    const fast = this.speed / this.spec.gallop
    pose.forward = fast > 0.5 ? (fast - 0.5) * 0.7 : 0
    // Leans into the turn, and hangs off the side when losing balance.
    pose.sideways = clamp(this.turning * this.speed * 0.035, -0.25, 0.25) + this.sway * 0.75
    pose.rough = this.rein.buck
    if (!aiming) pose.aim = this.patFor > 0 ? this.pat() : null
    if (this.phase === 'up' && pose.progress >= 1) {
      this.phase = this.spec.kneels ? 'rise' : 'ride'
      this.rein.kneel = false
      this.t = 0
      if (this.phase === 'ride') {
        const { temper } = this.spec
        g.later(0.7, () => this.provoke(temper))
      }
      this.announce()
    }
    if (this.phase === 'down' && pose.progress >= 1) {
      const { player } = g
      const h = this.heading - (this.side * Math.PI) / 2
      this.spot(this.side, V)
      const at = this.open(V.clone())
      // Left on top of a causeway's wall, the animal would drop into the lake. It steps back onto the road.
      const { position: b } = a
      const low = Math.max(g.surface(b.x, b.z, b.y), g.world.waterLevel(b.x, b.z) - 1.4)
      if (low < b.y - 1.5) {
        const road = g.world.nearestRoad(b.x, b.z, 10, () => true)
        const y = road ? g.surface(road.x, road.z, b.y) : 0
        if (road && Math.abs(y - b.y) < 3) b.set(road.x, y, road.z)
      }
      // The hands leave the animal's back as the feet take the weight.
      this.let()
      player.place(at.x, at.z, h, at.y)
      this.g.sound.play('step', { at })
      if (this.friend) this.friend.behave(this.g.fauna.owner(this.friend) ? 'still' : 'idle')
    }
  }

  /** Whether a place to stand is far below or above the animal, such as past the wall of a causeway. */
  private steep(at: THREE.Vector3) {
    return Math.abs(at.y - this.pos.y) > 1.2
  }

  /** The closest place to stand when both flanks are against a wall: before the head or behind the tail. */
  private open(at: THREE.Vector3) {
    const { g } = this
    const free = (x: number, z: number) => {
      const y = this.stand(x, z, this.pos.y)
      return !g.solidAt(x, z, y) && Math.abs(y - this.pos.y) <= 1.2 ? at.set(x, y, z) : null
    }
    if (!g.solidAt(at.x, at.z, at.y) && !this.steep(at)) return at
    const [s, c] = [Math.sin(this.heading), Math.cos(this.heading)]
    const size = (this.beast as Animal).size
    for (const z of [-this.spec.ends[1] * size - 0.5, this.spec.ends[0] * size + 0.5])
      for (const x of [0, 0.5, -0.5]) {
        const spot = free(this.pos.x + s * z + c * x, this.pos.z + c * z - s * x)
        if (spot) return spot
      }
    return at
  }

  /** Points the right arm along a direction in the world. */
  point(dir: THREE.Vector3) {
    if (!this.pose) return
    this.reach.copy(dir).applyQuaternion(Q.copy(this.g.player.person.root.quaternion).invert())
    this.reach.multiplyScalar(0.6)
    this.reach.x -= 0.18
    this.reach.y += 0.58
    this.pose.aim = this.reach
  }

  /** A hand that strokes the neck. */
  private pat() {
    const [, y, z] = this.spec.saddle.hand
    const q = Math.sin(this.patFor * 9)
    return this.reach.set(-0.2, y - 0.08 + Math.abs(q) * 0.05, z + 0.1 + q * 0.08)
  }

  private announce() {
    const { g } = this
    this.publish()
    if ((g.stats.rode ?? 0) < 1) g.stats.rode = 0
    this.applaud(16, 'laugh')
  }

  /** Spray off the shoulders and the sound of paddling. */
  private wake(dt: number) {
    const { g } = this
    this.hoofAt -= dt
    if (this.hoofAt > 0 || this.speed < 0.4) return
    this.hoofAt = 0.16
    const a = this.beast as Animal
    const [s, c] = [Math.sin(this.heading), Math.cos(this.heading)]
    const reach = this.spec.body[0] * a.size
    const y = g.world.waterLevel(this.pos.x, this.pos.z) + 0.05
    for (const side of [-1, 1])
      g.fleet.effects.puff(
        'spray',
        this.pos.x + s * reach + c * side * 0.35,
        y,
        this.pos.z + c * reach - s * side * 0.35,
        0.28,
        c * side * 0.8,
        0.35,
        -s * side * 0.8,
        0.6
      )
    if (Math.random() < 0.16) g.sound.play('stepWater', { at: this.pos, gain: 1, rate: 0.8 })
  }

  /** Beats of the hooves, for the ears and the hands on a controller. */
  private hooves(dt: number) {
    if (this.speed < 0.6 || this.air || this.rein.swim) return
    this.hoofAt -= dt
    if (this.hoofAt > 0) return
    const fast = this.speed / this.spec.gallop
    const heavy = this.kind === 'elephant' ? 1 : 0.6
    this.hoofAt = fast > 0.55 ? 0.13 + Math.random() * 0.05 : 0.6 / Math.sqrt(this.speed + 0.4)
    this.g.sound.animals.play(
      this.paved() ? 'hoofStone' : 'hoofEarth',
      this.pos,
      0.5 + fast * 0.6,
      this.kind === 'elephant' ? 0.55 : this.kind === 'camel' ? 0.75 : 1
    )
    if (fast > 0.55) rumble(0.12 * heavy + fast * 0.1, 0.12, 45)
  }

  /** A vehicle that hits the animal throws the hero off. People in its way go down. */
  private traffic() {
    const { g } = this
    const a = this.beast as Animal
    const reach = (this.spec.body[0] + this.spec.body[1]) * a.size
    for (const v of g.fleet.all) {
      const speed = Math.abs(v.speed)
      if (speed < 5) continue
      const dx = this.pos.x - v.position.x
      const dz = this.pos.z - v.position.z
      if (Math.abs(dx) > 8 || Math.abs(dz) > 8 || Math.abs(this.pos.y - v.position.y) > 3) continue
      const way = v.heading + (v.speed < 0 ? Math.PI : 0)
      const s = Math.sin(way)
      const c = Math.cos(way)
      const ahead = dx * s + dz * c
      const side = Math.abs(dx * c - dz * s)
      if (ahead < 0 || ahead > v.spec.size.z / 2 + reach * 0.7 + speed * 0.05) continue
      if (side > v.spec.size.x / 2 + reach * 0.6) continue
      V.set(s * speed * 0.55, 3.4, c * speed * 0.55)
      F.set(s * 160, 90, c * 160)
      this.cast(V, F)
      g.player.hurt(Math.max(5, (speed - 4) * 2.6), v.position)
      a.shove(s * speed, c * speed)
      v.damage(0.12)
      const l = v.body.linvel()
      v.body.setLinvel({ x: l.x * 0.4, y: l.y, z: l.z * 0.4 }, true)
      g.sound.play('crash', { at: a.position, gain: 0.6 })
      g.camera.jolt(0.8)
      return
    }
    if (this.speed < 1) return
    for (const n of g.crowd.all) {
      if (n.downFor > 0 || !n.alive || g.seats.has(n)) continue
      const dx = n.pos.x - this.pos.x
      const dz = n.pos.z - this.pos.z
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || Math.abs(n.pos.y - this.pos.y) > 1.5) continue
      const s = Math.sin(this.heading)
      const c = Math.cos(this.heading)
      const ahead = dx * s + dz * c
      const across = dx * c - dz * s
      const half = this.spec.body[1] * a.size + 0.3
      if (Math.abs(across) > half || Math.abs(ahead) > reach + 0.3 + this.speed * 0.06) continue
      const way = across < 0 ? -1 : 1
      if (this.speed > 4.5 && !n.person.isChild && !n.keep) {
        n.fall(
          F.set(s * 1 + c * way * 0.7, 0.35, c * 1 - s * way * 0.7).multiplyScalar(this.speed * 22)
        )
        n.hurt(this.speed * 1.4, 'player')
        g.sound.play('bodyFall', { at: n.pos })
        g.camera.jolt(0.15)
        g.police.crime(n.team === 'police' ? 'hitCop' : 'runOver', n.pos)
        this.shout()
      } else {
        // At a walk they step aside.
        const push = half - Math.abs(across) + 0.05
        n.pos.x += c * way * push * 0.35
        n.pos.z -= s * way * push * 0.35
      }
    }
  }

  /** Police have never had to say this before. */
  private shout() {
    const { g } = this
    if (!g.police.stars || g.time < this.lastShout + 14) return
    this.lastShout = g.time
    const word = {
      cow: 'cow',
      buffalo: 'buffalo',
      horse: 'horse',
      camel: 'camel',
      elephant: 'elephant'
    }[this.kind]
    const lines = [
      `Stop that ${word}!`,
      `Suspect is on a ${word}. Yes, sir, a ${word}.`,
      `Pull over! Park the ${word}!`,
      `Does the ${word} have a licence?`
    ]
    const text = lines[Math.floor(Math.random() * lines.length)]
    store.set({ subtitle: { who: 'Constable', text } })
    const key = this.beast ?? this
    g.talk.cry({ key, look: 'constable', seed: 0.3, at: this.pos }, 'gasp')
    g.later(3.2, () => {
      if (store.state.subtitle?.text === text) store.set({ subtitle: null })
    })
  }

  /** Whether the hooves ring on a road or thud on earth. Looks twice a second. */
  private paved() {
    const { g } = this
    if (g.time < this.pavedAt) return this.hard
    this.pavedAt = g.time + 0.5
    const { x, z } = this.pos
    const r = g.world.nearestRoad(x, z, 12, e => g.world.edgeClass[e] <= ROAD.service)
    this.hard = !!r && r.d < g.world.edgeWidth[r.edge] / 2 + 1
    return this.hard
  }
  private pavedAt = 0
  private hard = true

  private crowdAt = 0
  /** People who stopped to stare, until when. */
  private readonly staring = new Map<Npc, number>()

  /** Now and then a passer-by stops to laugh or film. */
  private crowd() {
    const { g } = this
    this.shout()
    if (g.time < this.crowdAt) return
    this.crowdAt = g.time + 0.8
    for (const [n, t] of this.staring) if (n.gone || g.time > t + 14) this.staring.delete(n)
    // Nobody looks twice at a horse.
    const odd = this.kind === 'horse' ? 0.12 : this.kind === 'camel' ? 0.25 : 0.55
    for (const n of g.crowd.all) {
      if (this.staring.has(n) || !this.calm(n)) continue
      if (n.pos.distanceTo(this.pos) < 11 && Math.random() < odd * 0.4)
        this.stare(n, Math.random() < 0.5 ? 'laugh' : 'photo')
    }
  }

  private calm(n: Npc) {
    return n.alive && n.mood === 'calm' && n.team === 'civilian' && !n.keep && n.downFor === 0
  }

  private stare(n: Npc, how: 'laugh' | 'photo') {
    this.staring.set(n, this.g.time + 3 + Math.random() * 3)
    n.person.play(how, { upper: true, loop: true, rate: how === 'photo' ? 0.6 : 1 })
    if (how === 'photo')
      this.g.later(1, () => this.g.sound.play('cameraClick', { at: n.pos, gain: 0.4 }))
  }

  /** Everyone close by reacts at once. */
  private applaud(range: number, how: 'laugh' | 'photo') {
    for (const n of this.g.crowd.all)
      if (this.calm(n) && n.pos.distanceTo(this.pos) < range && Math.random() < 0.6) {
        this.stare(n, Math.random() < 0.3 ? 'photo' : how)
        this.g.later(Math.random() * 1.2, () => {
          if (!n.gone) this.g.talk.cry(n, how === 'laugh' ? 'giggle' : 'gasp', 0.6)
        })
      }
  }

  /** Keeps a starer facing the show. Returns false for people with somewhere to be. */
  watched(n: Npc, dt: number) {
    const until = this.staring.get(n)
    if (until === undefined) return false
    if (this.g.time > until) {
      if (this.g.time < until + 0.5) {
        n.person.stop('laugh')
        n.person.stop('photo')
      }
      return false
    }
    n.halt(dt)
    n.face(this.pos.x, this.pos.z, dt)
    n.person.lookAt(
      V.copy(this.g.player.person.position).setY(this.g.player.person.position.y + 0.6)
    )
    return true
  }

  /** Calls the last animal you rode. One left far behind, or in an earlier game, walks in from out of view. */
  whistle() {
    const { g } = this
    const { player } = g
    if (this.beast) return
    if (this.friend && (this.friend.dead || !g.animals.all.has(this.friend))) this.friend = null
    if (!this.friend && !this.mine) return
    player.person.play('wave', { upper: true })
    if (!this.friend || this.friend.position.distanceTo(player.pos) > 90) this.fetch()
    const a = this.friend
    if (!a) return
    a.behave('follow', player.pos)
    a.cry('call')
    g.later(20, () => {
      if (this.friend === a && !a.rein && !a.dead) a.behave('idle')
    })
  }

  /** Puts the hero's animal on open ground behind the camera. */
  private fetch() {
    const { g } = this
    const { pos } = g.player
    if (!this.mine) return
    for (let i = 0; i < 16; i++) {
      const a = g.camera.yaw + Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.16
      const far = 16 + (i % 4) * 5
      const x = pos.x + Math.sin(a) * far
      const z = pos.z + Math.cos(a) * far
      const y = g.surface(x, z)
      if (g.world.shoreAt(x, z) < 4 || g.solidAt(x, z, y) || Math.abs(y - pos.y) > 4) continue
      if (this.friend) g.fauna.drop(this.friend)
      this.friend = g.fauna.adopt(this.mine, x, z, a + Math.PI)
      return
    }
  }

  /** Where the camera orbits. */
  focus(t: CameraTarget) {
    const p = this.pose ? this.g.player.person.root.position : this.pos
    const [far, up] = this.spec.view
    t.x = p.x
    t.y = p.y
    t.z = p.z
    t.heading = this.phase === 'ride' && !this.buckFor ? this.heading : null
    t.distance = this.pose ? far : 3.8
    t.height = this.pose ? up : 1.4
    t.speed = this.phase === 'ride' ? this.speed : 0
    // Once the hero is up, the view comes round behind them without a key.
    t.pedal = this.phase === 'ride' && (this.want !== 0 || this.t < 2)
    t.rough = 0
    t.girth = this.pose ? this.spec.body[1] + 0.35 : 0.4
    t.air = false
    t.face = this.heading
    t.foe = null
    t.lean = this.phase === 'ride' ? clamp(-this.turning * this.speed * 0.006, -0.08, 0.08) : 0
    return t
  }

  /** The corner readout: name, speed, breath, and balance. */
  publish() {
    if (!this.beast || this.phase === 'walk' || this.phase === 'kneel') return
    store.set({
      vehicle: {
        name: this.spec.name,
        speed: this.speed * 3.6,
        gear: '',
        damage: 0,
        station: '',
        mount: {
          wind: this.wind,
          sway: this.buckFor > 0 ? this.sway : null
        }
      }
    })
  }

  /** Reins from both hands to the halter. */
  reins(ropes: Ropes) {
    const a = this.beast
    if (!a || !this.pose || this.phase === 'up' || this.phase === 'down') return
    const { person, aiming } = this.g.player
    const { keepers } = this.g.fauna
    if (this.kind === 'elephant') return
    keepers.nose(a, W)
    const [s, c] = [Math.sin(this.heading), Math.cos(this.heading)]
    for (const hand of ['handL', 'handR'] as const) {
      if (hand === 'handR' && (aiming || this.patFor > 0)) continue
      const x = hand === 'handL' ? 0.09 : -0.09
      person.bone(hand).getWorldPosition(V)
      F.copy(W)
      F.x += c * x
      F.z -= s * x
      ropes.add(V, F, 0.1, 0.007)
    }
  }

  /** What to press right now. */
  prompt() {
    if (this.buckFor > 0) return 'Lean with {A D} to stay on'
    if (this.phase !== 'ride') return ''
    if (this.mood.holds) return 'Press {H} to click your tongue'
    if (this.speed < 0.6 && this.bond(this.kind) < 0.5 && !this.patFor) return 'Press {E} to pat'
    return ''
  }
}
