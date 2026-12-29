import * as THREE from 'three'
import { HURT_MAN, HURT_WOMAN, type LookId, type Person } from '../people'
import type { Cause } from '../people/ragdoll'
import type { Game } from './game'

export type Mood = 'calm' | 'flee' | 'cower' | 'hunt' | 'dead' | 'scripted'

const V = new THREE.Vector3()
const V2 = new THREE.Vector3()
/** Turns to try when something stands in the way, the smallest first. People in India pass on the left. */
const TURNS = [0, 0.35, -0.35, 0.7, -0.7, 1.15, -1.15, 1.7, -1.7, 2.4, -2.4]

/** Ways to go on along a wall, as angles from the straight step. */
const SLIDES = [0, 0.5, -0.5, 1, -1, 1.4, -1.4]

/** One person in the world who isn't the player: a body with health, simple steering, and a mood. */
export class Npc {
  readonly person: Person
  readonly pos = new THREE.Vector3()
  heading: number
  speed = 0
  health = 60
  /** Most health seen so far, which the bar over their head counts as full. */
  full = 0
  mood: Mood = 'calm'
  /** Seconds since the mood last changed. */
  since = 0
  /** Set while the ragdoll is live. */
  downFor = 0
  /** Seconds they stay down. Some shake it off sooner than others. */
  private readonly lie = 2.4 + Math.random() * 2.2
  gone = false
  /** Marks story characters that crowds and cleanup must leave alone. */
  keep = false
  team: 'civilian' | 'police' | 'gang' | 'friend' = 'civilian'
  armed = false
  /** Seconds left of reeling from a blow. They can't act until it passes. */
  stunned = 0
  private slideX = 0
  private slideZ = 0
  /** Runs instead of the usual habits while it returns true, such as chasing a stolen car. A fall pauses it. */
  act: ((dt: number) => boolean) | null = null
  /** Runs when this person is hurt or killed. */
  onHurt: ((by: 'player' | 'other', dead: boolean) => void) | null = null
  /** Walks hand in hand or side by side with them, so the two never step round each other. */
  mate: Npc | null = null
  /** How far they turn from the straight way to get round something, how much of their pace that leaves, and when to look again. */
  private wall = 0
  private bend = 0
  private ease = 1
  private wallAt = 0
  /** Metres of ground right ahead that are known to be free, and the way they faced when they looked. */
  private blind = 0
  private faced = 0
  /** The pace the legs show, which follows how far the body really gets. */
  private stride = 0
  private readonly was = new THREE.Vector3()

  constructor(
    private readonly g: Game,
    readonly look: LookId,
    x: number,
    z: number,
    heading: number,
    seed?: number,
    /** A body that already exists, such as a driver pulled out of a car. */
    body?: Person
  ) {
    this.person = body ?? g.people.create(look, seed)
    this.person.easy = (this.person.seed * 91) % 1 > 0.5
    this.pos.set(x, g.surface(x, z), z)
    this.heading = heading
    this.was.copy(this.pos)
    this.sync()
  }

  get alive() {
    return this.mood !== 'dead'
  }

  get tall() {
    return this.person.height + 0.18
  }

  setMood(m: Mood) {
    if (this.mood === m || this.mood === 'dead') return
    this.mood = m
    this.since = 0
  }

  /**
   * Walks or runs towards a point, round whatever stands in the way. Returns the distance left. past says the point is
   * only a mark on the way, so a body there is walked round like any other.
   */
  moveTo(x: number, z: number, speed: number, dt: number, past = false) {
    const dx = x - this.pos.x
    const dz = z - this.pos.z
    const d = Math.hypot(dx, dz)
    if (d < 0.15) {
      this.speed *= Math.exp(-dt * 10)
      return d
    }
    const want = Math.atan2(dx, dz)
    // Look ahead every few frames and steer round whatever is there.
    if (this.g.time > this.wallAt) {
      // Whoever runs keeps to a decision for longer, or they would zigzag.
      this.wallAt = this.g.time + (speed > 2.5 ? 0.24 : 0.14) + (this.person.seed % 1) * 0.05
      this.steer(want, Math.min(speed, d * 3), past ? 1e9 : x, z)
    }
    if (past && speed <= 2.5 && this.wavers(want + this.wall)) {
      this.halt(dt)
      return d
    }
    // Walkers bend their way gently. Only those who run change it at once.
    this.bend += (this.wall - this.bend) * Math.min(1, dt * (speed > 2.5 ? 9 : 5))
    this.turn(want + this.bend, dt, speed > 2.5 ? 7 : 5)
    this.speed += (Math.min(speed, d * 3) * this.ease - this.speed) * Math.min(1, dt * 6)
    this.advance(dt)
    return d
  }

  /** Whether a walker would turn right round again so soon after the last time. They wait a moment instead of pacing. */
  private wavers(way: number) {
    const { time } = this.g
    const off = Math.abs(Math.atan2(Math.sin(way - this.heading), Math.cos(way - this.heading)))
    if (off < 1) this.about = false
    if (off < 2 || this.about) return false
    if (time < this.aboutAt) return true
    this.about = true
    this.aboutAt = time + 4
    return false
  }
  private about = false
  private aboutAt = 0

  /** Picks the smallest turn that leads past walls and bodies, and slows down when none does. */
  private steer(want: number, speed: number, x: number, z: number) {
    const { g, pos, mood } = this
    const reach = 0.6 + speed * 0.25
    this.ease = 1
    if (this.walled(pos.x, pos.z)) {
      // Whoever is inside a wall leaves by the shortest way.
      for (let r = 0.5; r < 3; r += 0.5)
        for (let i = 0; i < 8; i++) {
          const a = want + i * 0.785
          if (this.walled(pos.x + Math.sin(a) * r, pos.z + Math.cos(a) * r)) continue
          this.wall = Math.atan2(Math.sin(a - want), Math.cos(a - want))
          return
        }
    }
    const minds = (mood === 'calm' || mood === 'flee') && !this.act
    let least = 99
    let risk = 0
    let best = 0
    // Whoever has time waits for a gap instead of turning back.
    const most = mood === 'calm' ? 1.3 : 3
    const steady = speed > 2.5 ? 0.9 : 0.5
    for (const a of TURNS) {
      if (Math.abs(a) > most) break
      // Whoever has begun to pass on one side keeps to it.
      let cost = Math.abs(a) + Math.abs(a - this.wall) * steady
      if (cost >= least) continue
      const s = Math.sin(want + a)
      const c = Math.cos(want + a)
      const bad = minds ? g.crowd.space.risk(this, s * speed, c * speed, x, z) : 0
      cost += bad * 6
      // Two looks, because a parked scooter fits between one step and the next.
      if (
        cost < least &&
        (this.barred(pos.x + s * 0.38, pos.z + c * 0.38) ||
          this.barred(pos.x + s * reach, pos.z + c * reach))
      )
        cost += 7
      if (cost >= least) continue
      least = cost
      best = a
      risk = bad
    }
    this.wall = best
    if (risk > 0.35) this.ease = 1.25 - risk
    // Shut in on every side, a walker stands and waits. Whoever runs squeezes through.
    if (least > 6) this.ease = mood === 'calm' ? 0 : Math.min(this.ease, 0.4)
  }

  /** Turns smoothly towards a heading. */
  turn(want: number, dt: number, rate = 7) {
    const d = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading))
    this.heading += d * Math.min(1, dt * rate)
  }

  face(x: number, z: number, dt: number) {
    this.turn(Math.atan2(x - this.pos.x, z - this.pos.z), dt)
  }

  /** Whether a wall, a house, or a parked vehicle takes up a point. Whoever has business with a vehicle may touch it. */
  private barred(x: number, z: number) {
    if (this.walled(x, z)) return true
    const { g } = this
    if (g.player.pos.distanceToSquared(this.pos) > 1600) return false
    return (this.mood === 'calm' || this.mood === 'flee') && !this.act && g.parkedAt(x, z, 0.2)
  }

  /** Whether they stand inside something, because it was still on its way when they came. */
  get trapped() {
    return this.walled(this.pos.x, this.pos.z)
  }

  /** Whether a step leads from the street through the wall of a house. Nothing ever excuses that. */
  private enters(x: number, z: number) {
    const { occupancy, ground } = this.g
    const { pos } = this
    return (
      occupancy.blocked(x, z) && pos.y - ground.at(x, z) < 2.2 && !occupancy.blocked(pos.x, pos.z)
    )
  }

  /** Whether a point lies in a house or in something else that never moves. */
  private walled(x: number, z: number) {
    const { g, pos } = this
    // Walls are hollow, so the outline of a house tells whether a point is indoors. Roofs and terraces are fine.
    if (g.occupancy.blocked(x, z) && pos.y - g.ground.at(x, z) < 2.2) return true
    const { x: px, z: pz } = g.player.pos
    // Far from you nobody can tell whether someone brushes a stall.
    if ((x - px) ** 2 + (z - pz) ** 2 > 1600) return false
    return g.solidAt(x, z, pos.y)
  }

  /** Takes a step. A wall stops it, and what is left of the step slides along. */
  private advance(dt: number) {
    const { pos, heading } = this
    const step = this.speed * dt
    // One look covers the next hand's breadth, as long as they walk straight.
    this.blind -= step
    if (Math.abs(heading - this.faced) > 0.2) this.blind = 0
    if (this.blind <= 0) {
      const far = Math.max(0.12, step * 2)
      if (!this.barred(pos.x + Math.sin(heading) * far, pos.z + Math.cos(heading) * far)) {
        this.blind = far - step
        this.faced = heading
      }
    }
    if (this.blind > 0) {
      const x = pos.x + Math.sin(heading) * step
      const z = pos.z + Math.cos(heading) * step
      // Someone who brushes along a house may still graze its outline.
      if (!this.g.occupancy.blocked(x, z)) {
        pos.x = x
        pos.z = z
        return
      }
      this.blind = 0
    }
    // Someone who is already inside, such as a man at the back of his shop, may walk out.
    let inside: boolean | null = null
    for (const a of SLIDES) {
      const x = pos.x + Math.sin(heading + a) * step * Math.cos(a)
      const z = pos.z + Math.cos(heading + a) * step * Math.cos(a)
      if (this.barred(x, z)) {
        inside ??= this.barred(pos.x, pos.z)
        if (!inside || this.enters(x, z)) continue
      }
      pos.x = x
      pos.z = z
      return
    }
    this.speed *= Math.exp(-dt * 12)
  }

  /** Pushes someone aside, but never into a wall. */
  shove(dx: number, dz: number) {
    const { pos } = this
    if (this.enters(pos.x + dx, pos.z + dz)) return false
    if (this.walled(pos.x + dx, pos.z + dz) && !this.walled(pos.x, pos.z)) return false
    pos.x += dx
    pos.z += dz
    this.blind = 0
    return true
  }

  halt(dt: number) {
    this.speed *= Math.exp(-dt * 9)
    if (this.speed > 0.02) this.advance(dt)
  }

  /** Takes a punch, kick, or stick. dir is the way the blow travels. floor puts them on the ground. */
  strike(
    amount: number,
    dir: THREE.Vector3,
    power: number,
    floor: boolean,
    zone: 'head' | 'chest' = 'head'
  ) {
    if (!this.alive || this.person.isChild || this.downFor > 0) return
    this.hurt(amount, 'player', V2.copy(dir).setY(0.2).multiplyScalar(80))
    if (!this.alive) return
    if (floor) {
      this.fall(
        V2.copy(dir)
          .setY(0.25)
          .multiplyScalar(60 + power * 90)
      )
      return
    }
    // The body reels back first. Whatever they decide to do comes after.
    this.stunned = this.person.stagger(dir, power, zone)
    const k = (0.4 + power * 0.55) / this.stunned
    this.slideX = dir.x * k * 2
    this.slideZ = dir.z * k * 2
    this.speed = 0
  }

  /** Moves someone who reels back. Returns false once they have recovered. */
  reel(dt: number) {
    if (this.stunned <= 0) return false
    this.stunned -= dt
    const fade = Math.exp(-dt * 4)
    const x = this.pos.x + this.slideX * dt
    const z = this.pos.z + this.slideZ * dt
    if (!this.walled(x, z)) {
      this.pos.x = x
      this.pos.z = z
    }
    this.slideX *= fade
    this.slideZ *= fade
    return true
  }

  /** Applies damage and knocks the person down when it is enough. */
  hurt(amount: number, by: 'player' | 'other', push?: THREE.Vector3, bone = 'spine', how?: Cause) {
    if (!this.alive || this.person.isChild) return
    this.full = Math.max(this.full, this.health)
    if (by === 'player') this.g.foes.hit(this)
    this.health -= amount
    const dead = this.health <= 0
    if (dead) {
      this.mood = 'dead'
      this.since = 0
    }
    if (dead || (push && push.length() > 160)) this.fall(push, bone, how)
    else this.person.play('hit', { upper: this.speed > 0.5 })
    const flies = !!push && push.length() > 420
    this.g.talk.cry(this, dead ? 'dying' : flies ? 'plunge' : 'hit', dead || flies ? 0.85 : 0.8)
    this.onHurt?.(by, dead)
    this.g.crowd.witness(this, by, dead)
  }

  /** Drops into a ragdoll. how tells what did it, and velocity how they move when it is not a walk. */
  fall(push?: THREE.Vector3, bone = 'spine', how?: Cause, velocity?: THREE.Vector3) {
    if (this.downFor > 0 || this.person.isChild) return
    this.downFor = 0.001
    if (velocity) V.copy(velocity)
    else V.set(Math.sin(this.heading), 0, Math.cos(this.heading)).multiplyScalar(this.speed)
    this.person.ragdoll(
      this.g.physics.world,
      V,
      push ? { bone, force: push, ...how } : undefined,
      !this.alive
    )
  }

  /** Runs shared upkeep after the mood logic has moved the body. */
  update(dt: number) {
    this.since += dt
    if (this.downFor > 0) {
      this.downFor += dt
      this.was.copy(this.pos.copy(this.person.position))
      if (this.alive && this.downFor > this.lie && (this.person.resting || this.downFor > 7)) {
        this.downFor = 0
        this.pos.y = this.g.surface(this.pos.x, this.pos.z, this.pos.y)
        // They take part again only once they are back on their feet.
        this.stunned = this.person.recover()
        // Back on their feet, they brush off the dust before they walk on.
        this.g.later(this.stunned + 0.3, () => {
          if (!this.gone && this.mood === 'calm') this.person.play('dust', { upper: true })
        })
        this.slideX = this.slideZ = 0
        this.pos.copy(this.person.root.position)
        this.heading = this.person.root.rotation.y
        this.speed = 0
      }
      return
    }
    // Look down from their own height, so people keep to their floor when you stand on another.
    const y = this.g.surface(this.pos.x, this.pos.z, this.pos.y)
    // Feet climb stairs at once, and come down softly.
    this.pos.y += (y - this.pos.y) * Math.min(1, dt * (y > this.pos.y ? 30 : 14))
    // Whoever is badly hurt drags a leg, or holds their side as they run.
    if (this.health < 40 && this.alive && !this.keep)
      this.person.gait = this.person.info.sex === 'f' ? HURT_WOMAN : HURT_MAN
    // Legs never march on the spot: whoever is held up walks only as fast as they get on.
    const went = Math.hypot(this.pos.x - this.was.x, this.pos.z - this.was.z) / Math.max(dt, 1e-3)
    this.was.copy(this.pos)
    this.stride += (Math.min(this.speed, went * 1.1) - this.stride) * Math.min(1, dt * 12)
    this.person.locomote(this.stride)
    this.sync()
  }

  private sync() {
    this.person.root.position.copy(this.pos)
    this.person.root.rotation.y = this.heading
  }

  remove() {
    if (this.gone) return
    this.gone = true
    this.person.dispose()
  }
}
