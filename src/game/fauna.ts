import * as THREE from 'three'
import type { Animal, AnimalKind, Flock, Zone } from '../animals'
import type { Vehicle } from '../vehicles'
import { COVER, ROAD } from '../world/data'
import { pick } from '../world/rand'
import { Dogs } from './dogs'
import type { Game } from './game'
import type { Npc } from './npc'
import { GROUP } from './physics'

/** Places where pigeons always gather. */
const FLOCKS: [number, number, number][] = [
  [-150, -405, 42],
  [40, -372, 22],
  [20, -90, 26],
  [-560, -2300, 20],
  [808, -2690, 22]
]
const LANGURS: [number, number][] = [
  [-4430, -1835],
  [-4450, -1905],
  [590, 1120],
  [-3300, -1700]
]
/** Streets where langurs sit on roofs and walls above the crowd. */
const ROOFS: [number, number][] = [
  [-105, -400],
  [55, -360],
  [40, -150],
  [330, -470]
]
/** Decorated animals that wait for visitors. */
const SHOW: [AnimalKind, number, number, number][] = [
  ['elephant', 60, -120, 1.6],
  ['camel', -600, -2230, 1.2],
  ['camel', -545, -2330, 1.4],
  ['horse', 95, -340, 0.4]
]

const P = new THREE.Vector3()
const FRUSTUM = new THREE.Frustum()
const PV = new THREE.Matrix4()

/** Street cows, dogs, pigeons, and the other animals of the city. */
export class Fauna {
  private readonly loose: Animal[] = []
  private readonly fixed = new Map<string, Animal>()
  private readonly flocks = new Map<number, Flock>()
  /** Animals the hero rode or asked for. They stay until the hero goes far away. */
  private readonly kept = new Set<Animal>()
  /** People who mind an animal and object when you take it. */
  private readonly owners = new Map<Animal, Npc>()
  private readonly threats = new Float32Array(30)
  private at = 0

  readonly dogs: Dogs
  /** Fixed animals that died or left, and when their place may fill again. */
  private readonly empty = new Map<string, number>()
  private readonly struck = new WeakMap<Animal, number>()
  /** What the last ray hit. */
  readonly target: { a: Animal | null; t: number; zone: Zone } = { a: null, t: 0, zone: 'body' }

  constructor(private readonly g: Game) {
    this.dogs = new Dogs(g)
  }

  private voice(a: Animal) {
    a.onSound = (id, p, rate) => this.g.sound.animals.play(id, p, 1, rate)
    return a
  }

  /** Adds an animal that belongs to the hero. */
  adopt(k: AnimalKind, x: number, z: number, heading: number) {
    const a = this.voice(this.g.animals.create(k, x, z, heading, Math.random()))
    a.behave('still')
    this.kept.add(a)
    return a
  }

  /** Stops the city from clearing an animal away while the hero is close. */
  keep(a: Animal) {
    const i = this.loose.indexOf(a)
    if (i >= 0) this.loose.splice(i, 1)
    for (const [k, b] of this.fixed) if (b === a) this.fixed.delete(k)
    this.kept.add(a)
  }

  /** Takes an animal out of the world at once. */
  drop(a: Animal) {
    const i = this.loose.indexOf(a)
    if (i >= 0) this.loose.splice(i, 1)
    for (const [k, b] of this.fixed)
      if (b === a) {
        this.fixed.delete(k)
        this.empty.set(k, this.g.time + 600)
      }
    this.kept.delete(a)
    this.owners.delete(a)
    this.g.animals.remove(a)
  }

  /** Finds the first animal along a ray and leaves it in target. */
  aim(from: THREE.Vector3, dir: THREE.Vector3, most: number, skip: Animal | null = null) {
    const { target } = this
    target.a = null
    target.t = most
    for (const a of this.g.animals.all) {
      if (a === skip) continue
      const hit = a.hitBy(from, dir, target.t)
      if (!hit) continue
      target.a = a
      target.t = hit.t
      target.zone = hit.zone
    }
    return target.a
  }

  /**
   * Harms an animal, then lets everyone react. dir is the way the blow travels.
   * light is a scare such as a thrown stone, which nobody holds against you for long.
   */
  hurt(
    a: Animal,
    amount: number,
    dir: THREE.Vector3,
    zone: Zone,
    by: 'player' | 'other',
    light = false
  ) {
    if (a.dead) return
    const { g } = this
    const killed = a.hurt(amount, dir.x, dir.z, zone)
    if (a === g.riding.beast) g.riding.hurt(killed)
    if (a.kind === 'dog') this.dogs.provoked(a, by)
    this.herd(a, killed ? 26 : 14)
    if (light && !killed) return
    if (killed) {
      g.stats.beasts = (g.stats.beasts ?? 0) + (by === 'player' ? 1 : 0)
      const { x, y, z } = a.position
      g.later(0.7, () => {
        for (let i = 0; i < 6; i++)
          g.fleet.effects.puff('dust', x, y + 0.2, z, a.radius * 0.6, 0, 0.4, 0, 1.2)
      })
    }
    if (by !== 'player') return
    const owner = this.owner(a)
    g.police.crime('cruelty', a.position)
    if (killed && (a.kind === 'cow' || owner)) g.police.crime('cruelty', a.position)
    if (owner) {
      owner.person.stop()
      owner.keep = false
      owner.setMood('hunt')
      g.sound.play('shout', { at: owner.pos })
    }
    this.outrage(a, killed)
  }

  /** Nobody in Udaipur stands by while someone harms a cow. */
  private outrage(a: Animal, killed: boolean) {
    const { g } = this
    const holy = a.kind === 'cow' ? 1 : a.kind === 'elephant' || a.kind === 'camel' ? 0.6 : 0.25
    let left = Math.round(holy * (killed ? 6 : 3))
    let any = false
    for (const n of g.crowd.all) {
      if (n.mood !== 'calm' || n.team !== 'civilian' || n.keep || !n.alive || n.person.isChild)
        continue
      if (n.pos.distanceTo(a.position) > 24) continue
      any = true
      if (left <= 0) {
        n.person.play('argue', { upper: true })
        continue
      }
      left--
      n.person.stop()
      n.setMood('hunt')
    }
    if (any) g.sound.play('shout', { at: a.position })
  }

  /** Others of its kind close by take fright. */
  private herd(a: Animal, range: number) {
    for (const b of this.g.animals.all)
      if (b !== a && b.kind === a.kind && b.kind !== 'dog' && !b.dead)
        if (b.position.distanceTo(a.position) < range)
          b.alarm(a.position.x, a.position.z, 5 + Math.random() * 5)
  }

  /** A sudden noise: a horn, a shot, or a blast. Small animals bolt, and big ones may too. */
  startle(at: THREE.Vector3, range: number, hard = 1) {
    for (const a of this.g.animals.all) {
      if (a.dead || a.rein || a === this.dogs.pet) continue
      const d = a.position.distanceTo(at)
      const nerve = a.kind === 'cow' || a.kind === 'buffalo' || a.kind === 'elephant' ? 0.4 : 1
      if (d > range * nerve || a.kind === 'dog') continue
      if (Math.random() < hard) a.alarm(at.x, at.z, 3 + Math.random() * 4)
    }
    this.dogs.frighten(at, range * 0.7, hard * 0.6)
    const { riding } = this.g
    if (riding.beast && hard >= 1 && riding.beast.position.distanceTo(at) < range * 0.4)
      riding.provoke(0.45)
  }

  /** Harms every animal near a blast. */
  blast(at: THREE.Vector3, radius: number) {
    for (const a of this.g.animals.all) {
      const d = a.position.distanceTo(at)
      if (d < radius + a.radius)
        this.hurt(
          a,
          170 * (1 - d / (radius + a.radius)),
          P.copy(a.position).sub(at).normalize(),
          'body',
          'other'
        )
    }
    this.startle(at, 90)
  }

  /** The closest animal in front of someone, for fists and sticks. */
  before(at: THREE.Vector3, heading: number, range: number) {
    let best: Animal | null = null
    let far = range
    for (const a of this.g.animals.all) {
      if (a.dead || a === this.g.riding.beast) continue
      const dx = a.position.x - at.x
      const dz = a.position.z - at.z
      const d = Math.hypot(dx, dz) - a.radius * 0.8
      if (d > far || Math.abs(a.position.y - at.y) > 1.3) continue
      if ((dx * Math.sin(heading) + dz * Math.cos(heading)) / (Math.hypot(dx, dz) || 1) < 0.35)
        continue
      best = a
      far = d
    }
    return best
  }

  /** Clears bodies once nobody can see them go. */
  private bury() {
    const { g } = this
    for (const a of g.animals.all) {
      if (!a.dead || a.since < 45) continue
      const d = a.position.distanceTo(g.player.pos)
      if (d > 90 || (d > 25 && !FRUSTUM.containsPoint(a.position))) this.drop(a)
    }
  }

  /** Returns an animal to the street. */
  release(a: Animal) {
    if (!this.kept.delete(a)) return
    this.loose.push(a)
    a.behave('wander')
  }

  owner(a: Animal) {
    const n = this.owners.get(a)
    return n && !n.gone && n.alive ? n : null
  }

  private kindAt(cv: number): AnimalKind {
    const r = Math.random()
    if (cv === COVER.urban) return r < 0.55 ? 'cow' : r < 0.95 ? 'dog' : 'goat'
    if (cv === COVER.suburb || cv === COVER.paved)
      return r < 0.45 ? 'cow' : r < 0.9 ? 'dog' : 'buffalo'
    if (cv === COVER.forest || cv === COVER.rock || cv === COVER.park)
      return r < 0.4 ? 'peacock' : r < 0.7 ? 'langur' : 'goat'
    return pick(['goat', 'goat', 'cow', 'buffalo', 'dog', 'peacock'] as const, r)
  }

  private spawn() {
    const { g } = this
    const w = g.world
    const a = Math.random() * Math.PI * 2
    const r = 30 + Math.random() * 60
    const x = g.player.pos.x + Math.cos(a) * r
    const z = g.player.pos.z + Math.sin(a) * r
    if (w.shoreAt(x, z) < 4) return
    let px = x
    let pz = z
    // Cows and dogs keep to the street edge.
    const road = w.nearestRoad(
      x,
      z,
      30,
      e => w.edgeClass[e] <= ROAD.street && w.edgeClass[e] > ROAD.primary && !w.deck[e]
    )
    if (road) {
      const off = (w.edgeWidth[road.edge] / 2 - 0.5) * (Math.random() < 0.5 ? 1 : -1)
      px = road.x - road.dz * off
      pz = road.z + road.dx * off
    }
    P.set(px, g.ground.at(px, pz) + 0.7, pz)
    if (
      g.occupancy.blocked(px, pz) ||
      (FRUSTUM.containsPoint(P) && r < 80) ||
      g.solidAt(px, pz, P.y - 0.7)
    )
      return
    const k = this.kindAt(w.coverAt(px, pz))
    const b = this.voice(g.animals.create(k, px, pz, Math.random() * 6.3, Math.random()))
    b.behave(
      k === 'cow' && Math.random() < 0.35
        ? 'lie'
        : k === 'dog' && Math.random() < 0.4
          ? 'lie'
          : Math.random() < 0.5
            ? 'wander'
            : 'idle'
    )
    this.loose.push(b)
  }

  update(dt: number) {
    const { g } = this
    const { player, view, animals } = g
    this.at -= dt
    if (this.at <= 0) {
      this.at = 0.5
      FRUSTUM.setFromProjectionMatrix(
        PV.multiplyMatrices(view.camera.projectionMatrix, view.camera.matrixWorldInverse),
        THREE.WebGLCoordinateSystem,
        view.camera.reversedDepth
      )
      for (let i = this.loose.length - 1; i >= 0; i--) {
        const d = this.loose[i].position.distanceTo(player.pos)
        if (d > 125 || (d > 100 && !FRUSTUM.containsPoint(this.loose[i].position)))
          animals.remove(this.loose.splice(i, 1)[0])
      }
      this.bury()
      for (const a of this.kept)
        if (!a.rein && a.position.distanceTo(player.pos) > 180) {
          animals.remove(a)
          this.kept.delete(a)
        }
      if (this.loose.length < 11) this.spawn()
      this.places()
    }
    // Animals watch the player and the vehicles close to them.
    const t = this.threats
    t[0] = player.pos.x
    t[1] = player.pos.z
    t[2] = player.speed
    let n = 1
    for (const v of g.fleet.all) {
      if (n >= 10) break
      if (Math.abs(v.speed) < 2 || v === player.vehicle || v.position.distanceTo(player.pos) > 70)
        continue
      t[n * 3] = v.position.x
      t[n * 3 + 1] = v.position.z
      t[n * 3 + 2] = Math.abs(v.speed)
      n++
    }
    this.bumps()
    this.dogs.update(dt)
    if (player.state === 'foot' && !player.frozen && g.input.hit('use')) this.dogs.use()
    animals.update(dt, view.camera, t, n)
  }

  /** Vehicles that run into animals. Light ones are thrown aside, and a cow stops a car. */
  private bumps() {
    const { g } = this
    const mine = g.player.vehicle
    for (const v of g.fleet.all) {
      const speed = Math.abs(v.speed)
      if (speed < 0.8 || (v !== mine && (v.mode === 'rail' || speed < 3))) continue
      if (
        Math.abs(v.position.x - g.player.pos.x) > 90 ||
        Math.abs(v.position.z - g.player.pos.z) > 90
      )
        continue
      const s = Math.sin(v.heading)
      const c = Math.cos(v.heading)
      for (const a of g.animals.all) {
        const dx = a.position.x - v.position.x
        const dz = a.position.z - v.position.z
        // A plane that flies over a cow must not hit it.
        if (Math.abs(dx) > 8 || Math.abs(dz) > 8 || Math.abs(a.position.y - v.position.y) > 3)
          continue
        const f = dx * s + dz * c
        const q = dx * c - dz * s
        const low = a.dead ? 0.6 : 1
        if (
          Math.abs(f) > v.spec.size.z / 2 + a.radius * low ||
          Math.abs(q) > v.spec.size.x / 2 + a.radius * 0.7 * low
        )
          continue
        this.ram(v, a, s, c)
      }
    }
  }

  private ram(v: Vehicle, a: Animal, s: number, c: number) {
    const { g } = this
    const speed = Math.abs(v.speed)
    const heavy = a.mass > 0.25
    const bike = v.spec.class === 'bike'
    if (a.dead) {
      // A body slows the wheels like a speed breaker.
      if (heavy && speed > 3) {
        const l = v.body.linvel()
        v.body.setLinvel({ x: l.x * 0.9, y: l.y, z: l.z * 0.9 }, true)
      }
      return
    }
    a.shove(s * v.speed, c * v.speed)
    if (g.time < (this.struck.get(a) ?? 0)) return
    this.struck.set(a, g.time + 0.8)
    if (speed < 5) return
    P.set(s * Math.sign(v.speed), 0, c * Math.sign(v.speed))
    const harm = (speed - 4) ** 1.5 * (bike ? 1.8 : v.spec.class === 'heavy' ? 6 : 4)
    this.hurt(a, harm, P, 'body', v === g.player.vehicle ? 'player' : 'other')
    g.sound.play(heavy ? 'crashSmall' : 'bodyFall', { at: v.position })
    if (!heavy) return
    // A cow weighs as much as a small car.
    const l = v.body.linvel()
    v.body.setLinvel({ x: l.x * 0.35, y: l.y, z: l.z * 0.35 }, true)
    v.damage(Math.min(0.2, speed * 0.006))
    if (bike) v.onCrash?.(speed * 0.8, null)
  }

  private places() {
    const { g } = this
    const { player, animals } = g
    FLOCKS.forEach(([x, z, n], i) => {
      const d = Math.hypot(x - player.pos.x, z - player.pos.z)
      const f = this.flocks.get(i)
      if (d < 130 && !f && this.g.view.sky.hour > 6 && this.g.view.sky.hour < 19) {
        const birds = animals.flock(x, z, n)
        birds.onSound = (id, p) => this.g.sound.animals.play(id, p)
        this.flocks.set(i, birds)
      } else if (d > 170 && f) {
        animals.remove(f)
        this.flocks.delete(i)
      }
    })
    const keep = (
      key: string,
      k: AnimalKind,
      x: number,
      z: number,
      h: number,
      mode: 'idle' | 'still'
    ) => {
      const d = Math.hypot(x - player.pos.x, z - player.pos.z)
      const a = this.fixed.get(key)
      if (d < 120 && !a && g.time > (this.empty.get(key) ?? 0)) {
        const b = this.voice(animals.create(k, x, z, h, 0.3))
        b.behave(mode)
        this.fixed.set(key, b)
      } else if (d > 160 && a) {
        animals.remove(a)
        this.fixed.delete(key)
      }
    }
    LANGURS.forEach(([x, z], i) => {
      for (let k = 0; k < 3; k++)
        keep(`l${i}${k}`, 'langur', x + k * 3 - 3, z + (k % 2) * 2.5, k * 2, 'idle')
    })
    ROOFS.forEach(([x, z], i) => {
      for (let k = 0; k < 2; k++) {
        const key = `r${i}${k}`
        const a = this.fixed.get(key)
        const d = Math.hypot(x - player.pos.x, z - player.pos.z)
        if (a && d > 160) {
          animals.remove(a)
          this.fixed.delete(key)
        } else if (!a && d < 120 && g.time > (this.empty.get(key) ?? 0)) this.perch(key, x, z)
      }
    })
    SHOW.forEach(([k, x, z, h], i) => {
      keep(`s${i}`, k, x, z, h, 'still')
    })
  }

  /** Seats a langur on the edge of a random roof or wall near a place, facing the street. Tries again later if there is none. */
  private perch(key: string, x: number, z: number) {
    const { g } = this
    const ground = g.ground.at(x, z)
    const { ray } = g
    const h = Math.random() * Math.PI * 2
    const top = (d: number) => {
      ray.origin.x = x + Math.sin(h) * d
      ray.origin.y = ground + 14
      ray.origin.z = z + Math.cos(h) * d
      ray.dir.x = ray.dir.z = 0
      ray.dir.y = -1
      const hit = g.physics.world.castRay(ray, 13, true, undefined, GROUP.rayWorld)
      return hit ? 14 - hit.timeOfImpact : 0
    }
    // Walk outward until the first wall rises, then sit on its edge.
    for (let d = 3; d < 22; d += 0.4) {
      const y = top(d)
      if (y < 2) continue
      if (y > 11 || Math.abs(top(d + 0.3) - y) > 0.1) return
      const [px, pz] = [x + Math.sin(h) * (d + 0.1), z + Math.cos(h) * (d + 0.1)]
      const a = this.voice(g.animals.create('langur', px, pz, h + Math.PI, 0.3))
      a.perch = ground + y
      a.position.set(px, ground + y, pz)
      a.behave('still')
      this.fixed.set(key, a)
      return
    }
  }

  clear() {
    const { animals } = this.g
    for (const a of this.kept) animals.remove(a)
    this.kept.clear()
    this.owners.clear()
    this.dogs.clear()
    this.empty.clear()
    for (const a of this.loose) animals.remove(a)
    this.loose.length = 0
    for (const a of this.fixed.values()) animals.remove(a)
    this.fixed.clear()
    for (const f of this.flocks.values()) animals.remove(f)
    this.flocks.clear()
  }
}
