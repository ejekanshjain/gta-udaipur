import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { Animal, AnimalKind, Rein } from '../animals'
import { type CartKind, cartMaterial, cartShape, Ropes } from '../animals/cart'
import { HEAD } from '../animals/rig'
import type { LookId, Person } from '../people'
import { Mounted } from '../people/mounted'
import { COVER, ROAD } from '../world/data'
import { pick } from '../world/rand'
import { MOST } from './crowd'
import type { Game } from './game'
import { MOUNTS, type Ridable } from './mounts'
import { Npc } from './npc'
import { GROUP } from './physics'
import { other } from './roads'
import type { Blip } from './store'

const V = new THREE.Vector3()
const W = new THREE.Vector3()
const O = { x: 0, z: 0, dx: 0, dz: 0 }
const E = new THREE.Euler()
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const { clamp } = THREE.MathUtils

/** Someone on an animal's back who is not the hero. */
interface Rider {
  person: Person
  pose: Mounted
  a: Animal
}

interface Cart {
  kind: CartKind
  group: THREE.Group
  wheels: THREE.Mesh
  body: RAPIER.RigidBody
  /** Axle position and heading. */
  x: number
  y: number
  z: number
  heading: number
  roll: number
  driver: Person | null
}

/** Animals that travel the roads together, led by the first one. */
interface Team {
  what: TeamKind
  lead: Animal
  rein: Rein
  /** A second bullock under the same yoke, or buffaloes that walk behind. */
  mate: { a: Animal; rein: Rein } | null
  followers: Animal[]
  cart: Cart | null
  handler: Npc | null
  /** Ropes run from here to the lead animal's nose. */
  edge: number
  node: number
  s: number
  pace: number
  speed: number
  heading: number
  x: number
  z: number
  waitAt: number
}

type TeamKind = 'bullockCart' | 'camelCart' | 'buffaloes' | 'camelRide' | 'groom' | 'donkeys'

/** The animal at the head of each team. */
const PULLS: Record<TeamKind, AnimalKind> = {
  bullockCart: 'cow',
  camelCart: 'camel',
  buffaloes: 'buffalo',
  camelRide: 'camel',
  groom: 'horse',
  donkeys: 'donkey'
}

/** An animal with a keeper that waits at one spot. */
interface Stand {
  kind: Ridable
  x: number
  z: number
  heading: number
  rider?: LookId[]
  keeper?: LookId
  label: string
}

/** Where to find animals to ride: ghats, the palace, the lakeside, and wedding stables. */
export const STANDS: readonly Stand[] = [
  { kind: 'elephant', x: 60, z: -120, heading: 1.6, rider: ['retainer'], label: 'Palace Elephant' },
  { kind: 'camel', x: -600, z: -2230, heading: 1.2, keeper: 'turban_1', label: 'Camel Rides' },
  {
    kind: 'camel',
    x: -545,
    z: -2330,
    heading: 1.4,
    rider: ['tourist_f'],
    keeper: 'kurta_2',
    label: 'Camel Rides'
  },
  { kind: 'horse', x: -552, z: -2322, heading: 1.1, keeper: 'kurta_1', label: 'Lake Horses' },
  { kind: 'horse', x: 94.6, z: -327, heading: 0.4, keeper: 'retainer', label: 'Wedding Horses' },
  { kind: 'horse', x: 97.4, z: -326.2, heading: 0.55, label: 'Wedding Horses' },
  { kind: 'camel', x: -115.1, z: -416.5, heading: -1.2, keeper: 'turban_2', label: 'Camel Rides' }
]

const HEAR = 230
const LOOKS: LookId[] = ['kurta_2', 'shirt_3', 'kurta_1', 'shirt_2']

/** Riders, carts, and keepers: the people of Udaipur who live and work with animals. */
export class Keepers {
  readonly ropes = new Ropes()
  private readonly riders = new Map<Animal, Rider>()
  private readonly teams: Team[] = []
  private readonly stands = new Map<number, { a: Animal; keeper: Npc | null }>()
  private readonly empty = new Map<number, number>()
  private at = 0
  private spawnAt = 6

  constructor(private readonly g: Game) {
    g.view.scene.add(this.ropes.mesh)
    g.view.noMirror.push(this.ropes.mesh)
  }

  /** Seats someone on an animal's back. */
  rider(a: Animal, looks: LookId[]) {
    const { people } = this.g
    const person = people.create(pick(looks, Math.random()))
    const pose = new Mounted(MOUNTS[a.kind as Ridable].saddle)
    person.root.position.copy(a.position)
    person.ride(pose)
    const r = { person, pose, a }
    this.riders.set(a, r)
    return r
  }

  /** Turns a rider into a person on the ground, for when the hero takes the animal or it goes down. */
  unseat(a: Animal, thrown = false) {
    const r = this.riders.get(a)
    if (!r) return null
    this.riders.delete(a)
    const { g } = this
    const side = a.heading + Math.PI / 2
    const x = a.position.x + Math.sin(side) * (a.radius + 0.6)
    const z = a.position.z + Math.cos(side) * (a.radius + 0.6)
    const n = g.crowd.add(new Npc(g, r.person.look, x, z, side, r.person.seed))
    r.person.dispose()
    if (thrown) {
      n.fall(V.set(Math.sin(side), 0.6, Math.cos(side)).multiplyScalar(90))
      n.setMood('flee')
    }
    return n
  }

  private reinFor(a: Animal): Rein {
    const { g } = this
    const y = a.position.y
    const rein: Rein = {
      x: a.position.x,
      z: a.position.z,
      heading: a.heading,
      speed: 0,
      turning: 0,
      front: y,
      rear: y,
      air: null,
      swim: false,
      kneel: false,
      buck: 0,
      floor: (x, z) => g.surface(x, z, a.position.y)
    }
    a.steerBy(rein)
    return rein
  }

  private makeCart(kind: CartKind, x: number, z: number, heading: number): Cart {
    const { g } = this
    const shape = cartShape(kind)
    const group = new THREE.Group()
    const body = new THREE.Mesh(shape.body, cartMaterial())
    const wheels = new THREE.Mesh(shape.wheels, cartMaterial())
    wheels.position.y = shape.radius
    for (const m of [body, wheels]) {
      m.castShadow = m.receiveShadow = true
      group.add(m)
    }
    g.view.scene.add(group)
    const rigid = g.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, g.ground.at(x, z), z)
    )
    const [bx, by, bz, ahead] = shape.box
    g.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(bx, by, bz)
        .setTranslation(0, by + 0.35, ahead)
        .setCollisionGroups(GROUP.vehicle),
      rigid
    )
    const driver = g.people.create(pick(LOOKS, Math.random()))
    driver.seatTime = 0.01
    driver.pose('auto')
    return {
      kind,
      group,
      wheels,
      body: rigid,
      x,
      y: g.ground.at(x, z),
      z,
      heading,
      roll: 0,
      driver
    }
  }

  /** Brings a team in on a road out of sight. */
  private spawn() {
    const { g } = this
    const w = g.world
    const { player } = g
    if (g.people.group.children.length > MOST - 5 || g.animals.all.size > 60) return
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 70 + Math.random() * 60
      const hit = w.nearestRoad(
        player.pos.x + Math.cos(a) * r,
        player.pos.z + Math.sin(a) * r,
        30,
        e =>
          w.edgeClass[e] >= ROAD.secondary &&
          w.edgeClass[e] <= ROAD.street &&
          w.edgeWidth[e] >= 3.8 &&
          w.edgeLen[e] > 24 &&
          !w.deck[e]
      )
      if (!hit) continue
      const d = Math.hypot(hit.x - player.pos.x, hit.z - player.pos.z)
      if (d < 55 || this.teams.some(t => Math.hypot(t.x - hit.x, t.z - hit.z) < 60)) continue
      if (
        g.view.camera
          .getWorldDirection(V)
          .dot(W.set(hit.x - player.pos.x, 0, hit.z - player.pos.z)) >
        d * 0.5
      )
        continue
      const lake = w.shoreAt(hit.x, hit.z) < 120
      const what = pick(
        (lake
          ? ['camelRide', 'camelRide', 'buffaloes', 'camelCart', 'groom']
          : ['bullockCart', 'camelCart', 'buffaloes', 'bullockCart', 'groom']) as TeamKind[],
        Math.random()
      )
      // Donkeys fit where carts can't.
      const tight = w.edgeWidth[hit.edge] < 5.4
      const town = w.coverAt(hit.x, hit.z) === COVER.urban
      this.form(tight || (town && Math.random() < 0.4) ? 'donkeys' : what, hit.edge, hit.s)
      return
    }
  }

  /** Sets up a team on a street. */
  form(what: TeamKind, edge: number, s: number) {
    const { g } = this
    const w = g.world
    w.along(edge, s, O)
    const back = Math.random() < 0.5
    const heading = Math.atan2(back ? -O.dx : O.dx, back ? -O.dz : O.dz)
    const side = this.lane(edge)
    const x = O.x + Math.cos(heading) * side
    const z = O.z - Math.sin(heading) * side
    const kind = PULLS[what]
    const lead = g.fauna.stock(kind, x, z, heading)
    const t: Team = {
      what,
      lead,
      rein: this.reinFor(lead),
      mate: null,
      followers: [],
      cart: null,
      handler: null,
      edge,
      node: back ? w.edgeA[edge] : w.edgeB[edge],
      s,
      pace: what === 'groom' ? 1.35 : what === 'camelCart' ? 1.6 : 1.05,
      speed: 0,
      heading,
      x,
      z,
      waitAt: 0
    }
    const [sx, cx] = [Math.sin(heading), Math.cos(heading)]
    if (what === 'bullockCart' || what === 'camelCart') {
      const cart = what === 'camelCart' ? 'camel' : 'bullock'
      const [ahead] = cartShape(cart).hitch
      t.cart = this.makeCart(cart, x - sx * ahead, z - cx * ahead, heading)
      if (cart === 'bullock') {
        const a = g.fauna.stock('cow', x + cx * 1.1, z - sx * 1.1, heading)
        t.mate = { a, rein: this.reinFor(a) }
      }
    }
    if (what === 'buffaloes') {
      this.rider(lead, LOOKS)
      for (let i = 1; i <= 2; i++) {
        const b = g.fauna.stock(
          'buffalo',
          x - sx * 3 * i + cx * 0.7,
          z - cx * 3 * i - sx * 0.7,
          heading
        )
        b.behave('follow', i === 1 ? lead.position : t.followers[0].position)
        t.followers.push(b)
      }
    }
    if (what === 'groom') lead.wear(true, 0)
    if (what === 'donkeys') {
      lead.wear(true)
      for (let i = 1; i <= 3; i++) {
        const b = g.fauna.stock('donkey', x - sx * 2 * i, z - cx * 2 * i, heading)
        b.wear(true)
        b.behave('follow', i === 1 ? lead.position : t.followers[i - 2].position)
        t.followers.push(b)
      }
    }
    if (what === 'camelRide')
      this.rider(lead, ['tourist_m', 'tourist_f', 'tourist_m2', 'student_m'])
    if (what === 'groom') this.rider(lead, ['retainer'])
    if (what === 'camelRide' || what === 'groom' || what === 'donkeys') {
      const n = g.crowd.spawnNpc(
        what === 'groom' ? 'kurta_1' : what === 'donkeys' ? 'turban_2' : 'kurta_2',
        x + sx * 2,
        z + cx * 2,
        heading
      )
      n.setMood('scripted')
      t.handler = n
      g.fauna.mind(lead, n)
    }
    this.teams.push(t)
    return t
  }

  private lane(edge: number) {
    return clamp(this.g.world.edgeWidth[edge] * 0.27, 0.9, 2.6)
  }

  /** Whether something stands in the way of a team. */
  private blocked(t: Team) {
    const { g } = this
    const s = Math.sin(t.heading)
    const c = Math.cos(t.heading)
    const test = (x: number, z: number, wide: number, far: number) => {
      const dx = x - t.x
      const dz = z - t.z
      const f = dx * s + dz * c
      return f > 0.6 && f < far && Math.abs(dx * c - dz * s) < wide
    }
    const { player } = g
    if (player.state !== 'driving' && test(player.pos.x, player.pos.z, 1, 3.2)) return true
    for (const v of g.fleet.all)
      if (test(v.position.x, v.position.z, 0.8 + v.spec.size.x / 2, 2.6 + v.spec.size.z / 2))
        return true
    for (const a of g.animals.all)
      if (
        a !== t.lead &&
        a !== t.mate?.a &&
        !t.followers.includes(a) &&
        test(a.position.x, a.position.z, a.radius + 0.4, 3 + a.radius)
      )
        return true
    return false
  }

  private walk(t: Team, dt: number) {
    const { g } = this
    const w = g.world
    const toB = t.node === w.edgeB[t.edge]
    if (g.time > t.waitAt) {
      t.waitAt = g.time + 0.3
      this.stop = this.blocked(t)
      t.pace = Math.abs(t.pace) * (this.stop ? -1 : 1)
    }
    const want = t.pace > 0 ? t.pace : 0
    t.speed += clamp(want - t.speed, -dt * 1.6, dt * 0.7)
    t.s += (toB ? 1 : -1) * t.speed * dt
    const len = w.edgeLen[t.edge]
    if (t.s > len - 1.5 || t.s < 1.5) {
      let best = -1
      let score = -9
      w.along(t.edge, clamp(t.s, 0, len), O)
      for (const e of w.edgesAt(t.node)) {
        if (
          e === t.edge ||
          w.edgeWidth[e] < (t.cart ? 5 : 3.5) ||
          w.edgeClass[e] > ROAD.service ||
          w.deck[e]
        )
          continue
        const m = other(w, e, t.node)
        const a = Math.atan2(
          w.nodes[m * 2] - w.nodes[t.node * 2],
          w.nodes[m * 2 + 1] - w.nodes[t.node * 2 + 1]
        )
        const turn = Math.abs(wrap(a - t.heading))
        const v = -turn + Math.random() * 0.6
        // A cart can't turn back on itself.
        if (turn < 1.9 && v > score) {
          score = v
          best = e
        }
      }
      if (best < 0) return false
      t.s = w.edgeA[best] === t.node ? 1.6 : w.edgeLen[best] - 1.6
      t.edge = best
      t.node = other(w, best, t.node)
    }
    const on = t.node === w.edgeB[t.edge]
    w.along(t.edge, clamp(t.s + (on ? 3.4 : -3.4), 0, w.edgeLen[t.edge]), O)
    const [dx, dz] = on ? [O.dx, O.dz] : [-O.dx, -O.dz]
    const side = this.lane(t.edge)
    // The left of the road, where slow traffic belongs.
    const gx = O.x + dz * side - t.x
    const gz = O.z - dx * side - t.z
    const off = wrap(Math.atan2(gx, gz) - t.heading)
    const turning = clamp(off * 1.6, -0.55, 0.55) * Math.min(1, t.speed)
    t.heading = wrap(t.heading + turning * dt)
    const far = Math.hypot(gx, gz)
    // Keep the marker on the map close to the real animal.
    if (far > 7) t.s -= (on ? 1 : -1) * t.speed * dt
    t.x += Math.sin(t.heading) * t.speed * dt
    t.z += Math.cos(t.heading) * t.speed * dt
    this.put(t.lead, t.rein, t.x, t.z, t.heading, t.speed, turning)
    if (t.mate)
      this.put(
        t.mate.a,
        t.mate.rein,
        t.x + Math.cos(t.heading) * 1.12,
        t.z - Math.sin(t.heading) * 1.12,
        t.heading,
        t.speed,
        turning
      )
    if (t.handler) {
      const n = t.handler
      const px = t.x + Math.sin(t.heading) * (t.lead.radius + 1.5) + Math.cos(t.heading) * 0.45
      const pz = t.z + Math.cos(t.heading) * (t.lead.radius + 1.5) - Math.sin(t.heading) * 0.45
      if (n.moveTo(px, pz, Math.max(0.4, t.speed * 1.25), dt) < 0.4 && t.speed < 0.2) n.halt(dt)
    }
    return true
  }
  private stop = false

  private put(
    a: Animal,
    r: Rein,
    x: number,
    z: number,
    heading: number,
    speed: number,
    turning: number
  ) {
    const f = a.radius * 0.75
    const s = Math.sin(heading) * f
    const c = Math.cos(heading) * f
    r.x = x
    r.z = z
    r.heading = heading
    r.speed = speed
    r.turning = turning
    r.front = r.floor(x + s, z + c)
    r.rear = r.floor(x - s, z - c)
  }

  /** Pulls the cart by its hitch, so it cuts corners and tips with the road like a real trailer. */
  private pull(t: Team, dt: number) {
    const { cart: k } = t
    if (!k) return
    const { g } = this
    const shape = cartShape(k.kind)
    const [ahead, high] = shape.hitch
    const wide = k.kind === 'bullock' ? 0.56 : 0
    const hx =
      t.x + Math.cos(t.heading) * wide + Math.sin(t.heading) * (k.kind === 'camel' ? -0.1 : 0.35)
    const hz =
      t.z - Math.sin(t.heading) * wide + Math.cos(t.heading) * (k.kind === 'camel' ? -0.1 : 0.35)
    const dx = hx - k.x
    const dz = hz - k.z
    const d = Math.hypot(dx, dz) || 1
    k.heading = Math.atan2(dx, dz)
    const s = Math.sin(k.heading)
    const c = Math.cos(k.heading)
    const roll = d - ahead
    k.x += s * roll
    k.z += c * roll
    const left = g.ground.at(k.x + c * 0.75, k.z - s * 0.75)
    const right = g.ground.at(k.x - c * 0.75, k.z + s * 0.75)
    k.y += ((left + right) / 2 - k.y) * Math.min(1, dt * 12)
    k.roll += (Math.atan2(left - right, 1.5) - k.roll) * Math.min(1, dt * 8)
    const hitch = t.lead.position.y + high - (k.y + high)
    // The bed creaks and nods in time with the hooves.
    const nod = Math.sin(g.time * 5.2) * 0.006 * Math.min(1, t.speed)
    k.group.position.set(k.x, k.y, k.z)
    k.group.quaternion.setFromEuler(
      E.set(-Math.atan2(hitch, ahead) + nod, k.heading, k.roll, 'YXZ')
    )
    k.wheels.rotation.x += roll / shape.radius
    k.body.setNextKinematicTranslation(k.group.position)
    k.body.setNextKinematicRotation(k.group.quaternion)
    if (k.driver) {
      const [x, y, z] = shape.seat
      k.driver.root.position.set(x, y, z).applyQuaternion(k.group.quaternion).add(k.group.position)
      k.driver.root.quaternion.copy(k.group.quaternion)
    }
    for (let i = 0; i < 2; i++)
      this.g.traffic.blockers.push(k.x + s * (i * 1.8 - 0.8), k.z + c * (i * 1.8 - 0.8), 0.95)
  }

  private disband(t: Team) {
    const { g } = this
    this.teams.splice(this.teams.indexOf(t), 1)
    for (const a of [t.lead, t.mate?.a, ...t.followers]) {
      if (!a || a === g.riding.beast || a === g.riding.friend || a.dead) continue
      const r = this.riders.get(a)
      r?.person.dispose()
      this.riders.delete(a)
      if (g.animals.all.has(a)) g.fauna.drop(a)
    }
    if (t.handler && !t.handler.gone && t.handler.mood === 'scripted') g.crowd.drop(t.handler)
    this.scrap(t)
  }

  private scrap(t: Team) {
    const { cart: k } = t
    if (!k) return
    k.group.removeFromParent()
    k.driver?.dispose()
    this.g.physics.world.removeRigidBody(k.body)
    t.cart = null
  }

  /** Breaks a team up on the spot: the animals go free, and people get down. */
  scatter(a: Animal) {
    const { g } = this
    const t = this.teams.find(q => q.lead === a || q.mate?.a === a || q.followers.includes(a))
    this.unseat(a, true)
    if (!t) return
    if (t.followers.includes(a)) {
      t.followers.splice(t.followers.indexOf(a), 1)
      return
    }
    this.teams.splice(this.teams.indexOf(t), 1)
    for (const b of [t.lead, t.mate?.a, ...t.followers]) {
      if (!b || b.dead || b === g.riding.beast) continue
      b.steerBy(null)
      b.alarm(a.position.x, a.position.z, 5)
      g.fauna.keep(b)
    }
    if (t.handler) t.handler.setMood('hunt')
    const { cart: k } = t
    if (!k) return
    if (k.driver) {
      const at = k.driver.root.position
      const n = g.crowd.add(new Npc(g, k.driver.look, at.x, at.z, k.heading, k.driver.seed))
      n.setMood('flee')
      k.driver.dispose()
      k.driver = null
    }
    // The empty cart stays until you are far away.
    this.wrecks.push(t)
  }
  private readonly wrecks: Team[] = []

  /** The hero takes an animal that belongs to someone here. */
  taken(a: Animal) {
    const { g } = this
    const n = this.unseat(a)
    if (n && !g.fauna.owner(a)) g.fauna.mind(a, n)
    const t = this.teams.find(q => q.lead === a || q.mate?.a === a)
    if (t) this.scatter(a)
  }

  /** Whether someone you can throw off rides this animal. */
  rides(a: Animal) {
    return this.riders.has(a)
  }

  /** Whether this animal works for someone, so nobody can hop on from behind. */
  yoked(a: Animal) {
    return this.teams.some(t => t.cart && (t.lead === a || t.mate?.a === a))
  }

  /** Runs before the animals move. */
  drive(dt: number) {
    const { g } = this
    const { player } = g
    this.g.traffic.blockers.length = 0
    if (g.time > this.at) {
      this.at = g.time + 0.6
      this.keepStands()
      for (let i = this.teams.length - 1; i >= 0; i--) {
        const t = this.teams[i]
        if (Math.hypot(t.x - player.pos.x, t.z - player.pos.z) > 175) this.disband(t)
      }
      for (let i = this.wrecks.length - 1; i >= 0; i--) {
        const k = this.wrecks[i].cart
        if (k && Math.hypot(k.x - player.pos.x, k.z - player.pos.z) < 140) continue
        this.scrap(this.wrecks[i])
        this.wrecks.splice(i, 1)
      }
      for (const a of this.riders.keys()) if (a.dead) this.unseat(a, true)
      const hour = g.view.sky.hour
      if (g.time > this.spawnAt && hour > 5.5 && hour < 21.5 && this.teams.length < 2) {
        this.spawnAt = g.time + 9 + Math.random() * 14
        this.spawn()
      }
    }
    for (const t of [...this.teams]) {
      if (t.lead.dead || t.mate?.a.dead || t.handler?.alive === false) {
        this.scatter(t.lead.dead ? t.lead : (t.mate?.a ?? t.lead))
        continue
      }
      if (!this.walk(t, dt)) {
        // The street ends here. Wait until nobody looks, then leave.
        t.speed = 0
        t.rein.speed = 0
        if (t.mate) t.mate.rein.speed = 0
        if (Math.hypot(t.x - player.pos.x, t.z - player.pos.z) > 70) this.disband(t)
        continue
      }
      this.pull(t, dt)
    }
    for (const t of this.wrecks) {
      const k = t.cart as Cart
      this.g.traffic.blockers.push(k.x, k.z, 1.2)
    }
  }

  /** Runs after the animals move: riders on their backs, and ropes in hand. */
  carry() {
    const { g } = this
    const { ropes } = this
    ropes.mesh.position.copy(g.animals.group.position)
    ropes.begin()
    for (const r of this.riders.values()) {
      const m = MOUNTS[r.a.kind as Ridable]
      r.a.anchor(m.seat.bone, m.seat.at, r.person.root.position, r.person.root.quaternion)
      r.person.locomote(0)
    }
    for (const t of this.teams) if (t.handler) this.lead(t.lead, t.handler)
    for (const s of this.stands.values()) if (s.keeper) this.lead(s.a, s.keeper)
    g.riding.reins(ropes)
    ropes.end()
  }

  /** A slack rope from a hand to a nose. */
  private lead(a: Animal, n: Npc) {
    const { g } = this
    if (n.gone || !n.alive || n.downFor || a.dead || a === g.riding.beast) return
    if (n.mood !== 'scripted' || a.position.distanceTo(g.player.pos) > 45) return
    this.nose(a, W)
    n.person.bone('handR').getWorldPosition(V)
    const d = V.distanceTo(W)
    if (d < 4.5) this.ropes.add(V, W, Math.max(0.05, 0.5 - d * 0.12))
  }

  /** The end of the halter, under the chin. */
  nose(a: Animal, out: THREE.Vector3) {
    const at = a.joint('nose')
    a.anchor(HEAD, [at.x, at.y + 0.04, at.z - 0.1], out)
    return out
  }

  /** Dry, level, open ground nearest to where a stand should be. Null while its streets are still loading. */
  private ground(i: number) {
    const now = this.spots.get(i)
    if (now) return now
    const { g } = this
    const s = STANDS[i]
    const reach = s.kind === 'elephant' ? 2 : 1.3
    for (let r = 0; r < 90; r += 1.5)
      for (let k = 0; k < Math.max(1, r * 2); k++) {
        const a = (k / Math.max(1, r * 2)) * Math.PI * 2
        const x = s.x + Math.sin(a) * r
        const z = s.z + Math.cos(a) * r
        if (g.world.shoreAt(x, z) < 6 || g.occupancy.blocked(x, z)) continue
        const y = g.surface(x, z)
        // A stand needs room all round, away from its neighbours and from traffic.
        let ok = !g.solidAt(x, z, y)
        for (let j = 0; j < 8 && ok; j++) {
          const [px, pz] = [x + Math.sin(j * 0.785) * reach, z + Math.cos(j * 0.785) * reach]
          ok = !g.solidAt(px, pz, y) && Math.abs(g.surface(px, pz) - y) < 0.35
        }
        const road = ok
          ? g.world.nearestRoad(x, z, 12, e => g.world.edgeClass[e] <= ROAD.street)
          : null
        if (!ok || (road && road.d < g.world.edgeWidth[road.edge] / 2 + 0.6)) continue
        if ([...this.spots.values()].some(q => Math.hypot(q.x - x, q.z - z) < 3.2)) continue
        const spot = { x, z }
        this.spots.set(i, spot)
        return spot
      }
    return null
  }
  private readonly spots = new Map<number, { x: number; z: number }>()

  /** Stocks the places where keepers wait with their animals. */
  private keepStands() {
    const { g } = this
    const { player } = g
    STANDS.forEach((s, i) => {
      const d = Math.hypot(s.x - player.pos.x, s.z - player.pos.z)
      const now = this.stands.get(i)
      if (now) {
        const { a, keeper } = now
        const busy = a === g.riding.beast || a === g.riding.friend
        if (busy || a.dead || !g.animals.all.has(a)) {
          this.stands.delete(i)
          this.empty.set(i, g.time + 240)
          if (keeper && !keeper.gone) keeper.keep = false
        } else if (d > HEAR) {
          this.riders.get(a)?.person.dispose()
          this.riders.delete(a)
          g.fauna.drop(a)
          if (keeper && !keeper.gone) g.crowd.drop(keeper)
          this.stands.delete(i)
        }
        return
      }
      if (d > 130 || g.time < (this.empty.get(i) ?? 0)) return
      const at = this.ground(i)
      if (!at) return
      const a = g.fauna.stock(s.kind, at.x, at.z, s.heading)
      a.behave('still')
      const wedding = s.label === 'Wedding Horses'
      if (s.kind === 'horse') a.wear(wedding, wedding ? 0 : 1 + (i % 4))
      if (s.rider) this.rider(a, s.rider)
      let keeper: Npc | null = null
      if (s.keeper) {
        const h = s.heading + 0.35
        const r = a.radius + 1.1
        keeper = g.crowd.spawnNpc(s.keeper, at.x + Math.sin(h) * r, at.z + Math.cos(h) * r, h + 2.2)
        keeper.keep = true
        keeper.setMood('scripted')
        g.fauna.mind(a, keeper)
      }
      this.stands.set(i, { a, keeper })
    })
  }

  /** Map markers for the places where you can find an animal to ride. */
  *blips(): Generator<Blip> {
    const seen = new Set<string>()
    for (const s of STANDS) {
      const id = `${s.label}${Math.round(s.x / 200)}`
      if (seen.has(id)) continue
      seen.add(id)
      const at = this.spots.get(STANDS.indexOf(s)) ?? s
      yield { id: `ride-${id}`, x: at.x, z: at.z, kind: 'stable', label: s.label }
    }
  }

  clear() {
    for (const t of [...this.teams]) this.disband(t)
    for (const t of this.wrecks) this.scrap(t)
    this.wrecks.length = 0
    for (const r of this.riders.values()) r.person.dispose()
    this.riders.clear()
    for (const { keeper } of this.stands.values())
      if (keeper && !keeper.gone) this.g.crowd.drop(keeper)
    this.stands.clear()
    this.empty.clear()
  }
}
