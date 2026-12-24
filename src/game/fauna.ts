import * as THREE from 'three'
import type { Animal, AnimalKind, Flock } from '../animals'
import { COVER, ROAD } from '../world/data'
import { pick } from '../world/rand'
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

  constructor(private readonly g: Game) {}

  private voice(a: Animal) {
    a.onSound = (id, p) => this.g.sound.play(id, { at: p, gain: 0.7 })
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
    animals.update(dt, view.camera, t, n)
  }

  /** Pushes animals out of the way of the player's vehicle. */
  private bumps() {
    const v = this.g.player.vehicle
    if (!v || Math.abs(v.speed) < 0.8) return
    const s = Math.sin(v.heading)
    const c = Math.cos(v.heading)
    for (const a of this.g.animals.all) {
      const dx = a.position.x - v.position.x
      const dz = a.position.z - v.position.z
      // A plane that flies over a cow must not hit it.
      if (Math.abs(dx) > 8 || Math.abs(dz) > 8 || Math.abs(a.position.y - v.position.y) > 3)
        continue
      const f = dx * s + dz * c
      const q = dx * c - dz * s
      if (
        Math.abs(f) > v.spec.size.z / 2 + a.radius ||
        Math.abs(q) > v.spec.size.x / 2 + a.radius * 0.7
      )
        continue
      a.shove(s * v.speed, c * v.speed)
      if (
        Math.abs(v.speed) > 5 &&
        (a.kind === 'cow' || a.kind === 'buffalo' || a.kind === 'elephant')
      ) {
        // A cow weighs as much as a small car.
        const l = v.body.linvel()
        v.body.setLinvel({ x: l.x * 0.35, y: l.y, z: l.z * 0.35 }, true)
        v.damage(Math.min(0.2, Math.abs(v.speed) * 0.006))
        this.g.sound.play('crashSmall', { at: v.position })
      }
    }
  }

  private places() {
    const { player, animals } = this.g
    FLOCKS.forEach(([x, z, n], i) => {
      const d = Math.hypot(x - player.pos.x, z - player.pos.z)
      const f = this.flocks.get(i)
      if (d < 130 && !f && this.g.view.sky.hour > 6 && this.g.view.sky.hour < 19) {
        const birds = animals.flock(x, z, n)
        birds.onSound = (id, p) => this.g.sound.play(id, { at: p, gain: 0.8 })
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
      if (d < 120 && !a) {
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
        } else if (!a && d < 120) this.perch(key, x, z)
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
    for (const a of this.loose) animals.remove(a)
    this.loose.length = 0
    for (const a of this.fixed.values()) animals.remove(a)
    this.fixed.clear()
    for (const f of this.flocks.values()) animals.remove(f)
    this.flocks.clear()
  }
}
