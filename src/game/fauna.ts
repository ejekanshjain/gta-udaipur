import * as THREE from 'three'
import type { Animal, AnimalKind, Flock, Zone } from '../animals'
import { Fan } from '../animals/fan'
import type { Vehicle } from '../vehicles'
import { COVER, ROAD } from '../world/data'
import { pick } from '../world/rand'
import { Dogs } from './dogs'
import type { Game } from './game'
import { Keepers } from './keepers'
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
/** Most loose animals of a kind around the hero, so no street turns into a farm of one sort. */
const MOST: Partial<Record<AnimalKind, number>> = { cow: 6, dog: 7, goat: 6, pig: 3, cat: 2 }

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
  /** Riders, carts, and keepers. */
  readonly keepers: Keepers
  /** Fixed animals that died or left, and when their place may fill again. */
  private readonly empty = new Map<string, number>()
  private readonly struck = new WeakMap<Animal, number>()
  /** What the last ray hit. */
  readonly target: { a: Animal | null; t: number; zone: Zone } = { a: null, t: 0, zone: 'body' }

  constructor(private readonly g: Game) {
    this.dogs = new Dogs(g)
    this.keepers = new Keepers(g)
    g.view.scene.add(this.fan.mesh)
    g.view.noMirror.push(this.fan.mesh)
    g.animals.soaring.onSound = (id, p) => g.sound.animals.play(id, p)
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

  /** Adds an animal that someone else looks after and removes. */
  stock(k: AnimalKind, x: number, z: number, heading: number) {
    return this.voice(this.g.animals.create(k, x, z, heading, Math.random()))
  }

  /** Names the person who minds an animal. */
  mind(a: Animal, n: Npc) {
    this.owners.set(a, n)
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
      g.talk.react(owner, 'insult', { loud: 1.5 }) || g.talk.cry(owner, 'scream')
    }
    this.outrage(a, killed)
  }

  /** Nobody in Udaipur stands by while someone harms a cow. */
  private outrage(a: Animal, killed: boolean) {
    const { g } = this
    const holy = a.kind === 'cow' ? 1 : a.kind === 'elephant' || a.kind === 'camel' ? 0.6 : 0.25
    let left = Math.round(holy * (killed ? 6 : 3))
    for (const n of g.crowd.all) {
      if (n.mood !== 'calm' || n.team !== 'civilian' || n.keep || !n.alive || n.person.isChild)
        continue
      if (n.pos.distanceTo(a.position) > 24) continue
      if (!g.talk.react(n, 'insult', { loud: 1.4 })) g.talk.cry(n, 'gasp', 0.6)
      if (left <= 0) {
        n.person.play('argue', { upper: true })
        continue
      }
      left--
      n.person.stop()
      n.setMood('hunt')
    }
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

  /** Whether a point lies on the runway or the grass beside it. */
  private airfield(x: number, z: number) {
    const { runway } = this.g.world.h.airport
    const [a, b] = [runway[0], runway[runway.length - 1]]
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
    const l = Math.hypot(dx, dz)
    const along = ((x - a[0]) * dx + (z - a[1]) * dz) / l
    const off = Math.abs((x - a[0]) * dz - (z - a[1]) * dx) / l
    return off < 260 && along > -400 && along < l + 400
  }

  private kindAt(cv: number): AnimalKind {
    const r = Math.random()
    if (cv === COVER.urban)
      return r < 0.4 ? 'cow' : r < 0.72 ? 'dog' : r < 0.84 ? 'goat' : r < 0.93 ? 'cat' : 'pig'
    if (cv === COVER.suburb || cv === COVER.paved)
      return r < 0.4 ? 'cow' : r < 0.72 ? 'dog' : r < 0.82 ? 'pig' : r < 0.9 ? 'goat' : 'buffalo'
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
    // The airfield is fenced. A buffalo on the runway ends a flight before it begins.
    if (this.airfield(x, z)) return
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
      g.parkedAt(px, pz, 0.8) ||
      g.crowd.space.taken(px, pz, 0.7) ||
      (FRUSTUM.containsPoint(P) && r < 80) ||
      g.solidAt(px, pz, P.y - 0.7)
    )
      return
    const k = this.kindAt(w.coverAt(px, pz))
    if (this.loose.filter(q => q.kind === k).length >= (MOST[k] ?? 5)) return
    // Beside a street they stand along it, so no cow has her head in a house.
    const along = road ? Math.atan2(road.dx, road.dz) + (Math.random() < 0.5 ? Math.PI : 0) : 0
    const put = (x: number, z: number, young = false) => {
      const h = road ? along + (Math.random() - 0.5) * 0.7 : Math.random() * 6.3
      const b = this.voice(g.animals.create(k, x, z, h, Math.random(), young))
      this.loose.push(b)
      return b
    }
    // Room for a friend a few steps away.
    const beside = (i: number, gap: number) => {
      const a = i * 2.4 + px
      const x = px + Math.sin(a) * gap * (1 + i * 0.3)
      const z = pz + Math.cos(a) * gap * (1 + i * 0.3)
      return g.occupancy.blocked(x, z) ||
        g.parkedAt(x, z, 0.8) ||
        g.crowd.space.taken(x, z, 0.4) ||
        g.solidAt(x, z, g.ground.at(x, z))
        ? null
        : { x, z }
    }
    if (k === 'cow' && road && Math.random() < 0.3 && w.edgeWidth[road.edge] > 5.5) {
      // Some cows own the middle of the road.
      put(road.x + Math.random(), road.z + Math.random()).behave('lie')
      const at = Math.random() < 0.5 ? beside(1, 2.6) : null
      if (at) put(at.x, at.z).behave('lie')
      return
    }
    if (k === 'dog') {
      const car = this.shade(px, pz)
      if (car && Math.random() < 0.5) {
        put(car.x, car.z).behave('lie')
        return
      }
    }
    const first = put(px, pz)
    first.behave(
      (k === 'cow' && Math.random() < 0.35) || (k === 'dog' && Math.random() < 0.35)
        ? 'lie'
        : Math.random() < 0.6
          ? 'wander'
          : 'idle'
    )
    if (k === 'cow' || k === 'buffalo') {
      const at = Math.random() < 0.35 ? beside(1, 1.7) : null
      if (at) put(at.x, at.z, true).behave('follow', first.position)
    }
    if (k === 'dog' || k === 'goat' || k === 'pig') {
      const n = k === 'goat' ? 2 + Math.floor(Math.random() * 4) : Math.floor(Math.random() * 3)
      for (let i = 1; i <= n; i++) {
        const at = beside(i, 1.8)
        if (at) put(at.x, at.z, Math.random() < (k === 'goat' ? 0.35 : 0.12)).behave('wander')
      }
    }
  }

  /** A parked vehicle nearby with shade beside it. */
  private shade(x: number, z: number) {
    for (const v of this.g.fleet.all) {
      if (v.mode !== 'rest' || v.spec.class === 'bike') continue
      if (Math.abs(v.position.x - x) > 22 || Math.abs(v.position.z - z) > 22) continue
      const side = v.spec.size.x * 0.32
      return {
        x: v.position.x + Math.cos(v.heading) * side,
        z: v.position.z - Math.sin(v.heading) * side
      }
    }
    return null
  }

  private readonly fan = new Fan()
  private dancer: Animal | null = null
  private prankAt = 8

  /** Small dramas: cows raid the vegetable carts, langurs snatch and run, and goats knock heads. */
  private pranks() {
    const { g } = this
    if (g.time < this.prankAt) return
    this.prankAt = g.time + 5 + Math.random() * 7
    if (!this.dancer || this.dancer.dead || this.dancer.dance === 0) {
      this.dancer = this.loose.find(q => q.kind === 'peacock' && !q.dead) ?? null
      if (this.dancer && Math.random() < 0.5) this.dancer.display(14 + Math.random() * 10)
    }
    // Rain sends the small ones under parked cars.
    if (g.weather.rain > 0.3)
      for (const b of this.loose) {
        if (b.kind !== 'dog' && b.kind !== 'cat' && b.kind !== 'goat') continue
        const car = b.dead || b.speed > 0.1 ? null : this.shade(b.position.x, b.position.z)
        if (car) b.visit(car.x, car.z, 'lie', 60)
      }
    const a = pick(this.loose, Math.random())
    if (!a || a.dead || a.young || a.rein) return
    if (a.kind === 'goat') {
      const b = this.loose.find(
        q =>
          q !== a &&
          q.kind === 'goat' &&
          !q.young &&
          !q.dead &&
          q.position.distanceTo(a.position) < 5
      )
      if (b) {
        a.butt(b)
        b.butt(a)
      }
      return
    }
    if (a.kind !== 'cow' && a.kind !== 'langur') return
    for (const t of g.streamer.nearTiles())
      for (let i = 0; i < t.stalls.length; i += 4) {
        const [x, z, h] = [t.stalls[i], t.stalls[i + 2], t.stalls[i + 3]]
        if (Math.abs(x - a.position.x) > 26 || Math.abs(z - a.position.z) > 26) continue
        const reach = a.radius + 1.7
        const gx = x + Math.sin(h) * reach
        const gz = z + Math.cos(h) * reach
        if (g.solidAt(gx, gz, g.ground.at(gx, gz))) continue
        a.visit(gx, gz, 'graze', 9)
        this.shoo(a, x, z)
        return
      }
  }

  /** The vendor lets a thief eat for a moment, then chases it off. */
  private shoo(a: Animal, x: number, z: number) {
    const { g } = this
    const until = g.time + 34
    const look = () => {
      if (a.dead || a.rein || g.time > until || !g.animals.all.has(a)) return
      if (Math.hypot(a.position.x - x, a.position.z - z) > a.radius + 2.6) {
        g.later(0.8, look)
        return
      }
      g.later(2.5 + Math.random() * 3, () => {
        P.set(x, a.position.y, z)
        const n = g.crowd.nearest(P, 4.5, q => q.alive && q.mood === 'calm' && !q.person.isChild)
        if (!n || a.dead || a.rein) return
        n.face(a.position.x, a.position.z, 0.2)
        n.person.play('argue', { upper: true })
        g.talk.react(n, a.kind === 'dog' ? 'dog' : 'insult', { loud: 1.2 })
        if (a.kind === 'langur') g.sound.play('langurBark', { at: a.position })
        g.later(0.7, () => a.alarm(x, z, a.kind === 'langur' ? 5 : 2.5))
      })
    }
    look()
  }

  private roofAt = 5

  /** Langurs leap from ledge to ledge above the street. */
  private roofs() {
    const { g } = this
    if (g.time < this.roofAt) return
    this.roofAt = g.time + 2.5 + Math.random() * 4
    const all = [...this.fixed].filter(([k, a]) => k[0] === 'r' && !a.dead && a.perch !== null)
    const one = pick(all, Math.random())
    if (!one) return
    const [, a] = one
    const { x, z, y } = a.position
    for (let i = 0; i < 9; i++) {
      const h = Math.random() * Math.PI * 2
      const d = 2 + Math.random() * 4.5
      const px = x + Math.sin(h) * d
      const pz = z + Math.cos(h) * d
      const top = this.top(px, pz, y + 2.5, 5)
      if (top === null || top - g.ground.at(px, pz) < 2.2) continue
      // Both feet need a flat place.
      const near = this.top(px + Math.sin(h) * 0.35, pz + Math.cos(h) * 0.35, y + 2.5, 5)
      if (near === null || Math.abs(near - top) > 0.12) continue
      a.spring(px, top, pz)
      if (Math.random() < 0.3) a.cry('call')
      return
    }
  }

  /** The first solid height below a point, or null when there is none within reach. */
  private top(x: number, z: number, from: number, reach: number) {
    const { ray, physics } = this.g
    ray.origin.x = x
    ray.origin.y = from
    ray.origin.z = z
    ray.dir.x = ray.dir.z = 0
    ray.dir.y = -1
    const hit = physics.world.castRay(ray, reach, true, undefined, GROUP.rayWorld)
    return hit && hit.timeOfImpact > 0.05 ? from - hit.timeOfImpact : null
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
      if (this.loose.length < 20 && animals.all.size < 58) this.spawn()
      this.pranks()
      this.roofs()
      animals.soaring.hour = view.sky.hour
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
    this.keepers.drive(dt)
    animals.update(dt, view.camera, t, n)
    this.keepers.carry()
    this.fan.update(this.dancer, g.time)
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
    this.keepers.clear()
    for (const a of [...animals.all]) animals.remove(a)
    for (const a of this.kept) animals.remove(a)
    this.kept.clear()
    this.owners.clear()
    this.dogs.clear()
    this.dancer = null
    this.empty.clear()
    for (const a of this.loose) animals.remove(a)
    this.loose.length = 0
    for (const a of this.fixed.values()) animals.remove(a)
    this.fixed.clear()
    for (const f of this.flocks.values()) animals.remove(f)
    this.flocks.clear()
  }
}
