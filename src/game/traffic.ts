import * as THREE from 'three'
import type { LookId, Person } from '../people'
import type { Vehicle, VehicleKind } from '../vehicles'
import { COVER, ROAD } from '../world/data'
import { hash, pick } from '../world/rand'
import { PARK_STRIDE } from '../world/tile'
import type { Game } from './game'
import { Npc } from './npc'
import { canEnter, other, PACE } from './roads'

/** One traffic vehicle following lanes. */
interface Car {
  v: Vehicle
  /** x, y, z of the lane ahead. */
  path: number[]
  /** Metres travelled from the first path point. */
  s: number
  speed: number
  cruise: number
  node: number
  edge: number
  /** Which lane on one-way roads: 0 left, 1 right. */
  lane: number
  room: number
  thinkAt: number
  blocked: number
  /** Sideways offset while passing something parked. */
  shift: number
  shiftTo: number
  riders: Person[]
  hitAt: number
  /** Where the vehicle is, which way it points, and how sharply it turns, in radians a metre. */
  x: number
  y: number
  z: number
  heading: number
  turn: number
  /** Drives off in a panic until this time. */
  scared: number
  /** Keeps left for someone who hoots behind, until this time. */
  yields: number
}

const M = new THREE.Matrix4()
const S = new THREE.Vector3()
const P = new THREE.Vector3()
const FWD = new THREE.Vector3()
const FRUSTUM = new THREE.Frustum()
const PV = new THREE.Matrix4()

const LANE: VehicleKind[] = [
  'scooter',
  'commuter',
  'auto',
  'scooter',
  'bullet',
  'commuter',
  'auto',
  'oldScooter',
  'auto',
  'tempo'
]
const TOWN: VehicleKind[] = [
  'scooter',
  'commuter',
  'auto',
  'hatch',
  'alto',
  'scooter',
  'bullet',
  'sedan',
  'taxi',
  'auto',
  'bolero',
  'commuter',
  'hatch',
  'tempo',
  'thar',
  'ambassador',
  'fortuner',
  'minibus',
  'alto',
  'bus'
]
const HIGHWAY: VehicleKind[] = [
  'truck',
  'sedan',
  'hatch',
  'bus',
  'bolero',
  'truck',
  'commuter',
  'tempo',
  'fortuner',
  'tractor',
  'alto',
  'bullet',
  'taxi',
  'thar',
  'minibus',
  'sedan'
]

const TWO = new Set<VehicleKind>(['bullet', 'commuter', 'scooter', 'oldScooter'])

/** Sideways places to try when the way is blocked, in metres to the right of the lane. */
const FILTER = [1.2, -0.9, 2.2, 0]
const PASS = [2.1, 0]

/** Everyday traffic and parked vehicles around the player. */
export class Traffic {
  readonly cars: Car[] = []
  private readonly parked = new Map<string, Vehicle>()
  private readonly taken = new Set<string>()
  /** Vehicles left behind by someone, removed once far away. */
  readonly loose = new Set<Vehicle>()
  target = 30
  parkedMax = 20
  private spawnAt = 0
  private parkAt = 0
  enabled = true
  /** True while the world is hidden, so vehicles may appear close by and in view. */
  hidden = false

  constructor(private readonly g: Game) {}

  /** Appends the next street to a car's lane line. Returns false at a dead end. */
  private extend(c: Car) {
    const { world: w } = this.g
    const n = c.node
    const e = c.edge
    const px = c.path[c.path.length - 6] ?? 0
    const pz = c.path[c.path.length - 4] ?? 0
    const qx = c.path[c.path.length - 3]
    const qz = c.path[c.path.length - 1]
    const dir = Math.atan2(qx - px, qz - pz)
    let best = -1
    let score = -1
    for (const k of w.edgesAt(n)) {
      if (k === e || !canEnter(w, k, n) || w.edgeWidth[k] < 3.5) continue
      if (c.v.spec.class === 'heavy' && w.edgeWidth[k] < 6) continue
      const m = other(w, k, n)
      const a =
        Math.atan2(w.nodes[m * 2] - w.nodes[n * 2], w.nodes[m * 2 + 1] - w.nodes[n * 2 + 1]) - dir
      const turn = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
      if (turn > 2.6) continue
      const v = (6 - Math.min(5, w.edgeClass[k])) * (1.4 - turn * 0.3) * (0.4 + Math.random())
      if (v > score) {
        score = v
        best = k
      }
    }
    if (best < 0) {
      // Turn round at a dead end, unless the street is one-way.
      if (!canEnter(w, e, n)) return false
      best = e
    }
    this.lay(c, best, n)
    c.edge = best
    c.node = other(w, best, n)
    return true
  }

  /** Lane points along an edge, starting from node n. */
  private lay(c: Car, e: number, n: number) {
    const { world: w, ground } = this.g
    const fwd = w.edgeA[e] === n
    const a = w.edgeStart[e]
    const b = w.edgeStart[e + 1] - 1
    const count = b - a
    const one = !!(w.edgeFlags[e] & 1)
    const wd = w.edgeWidth[e]
    const off = one
      ? c.lane
        ? wd * 0.22
        : -wd * 0.22
      : -THREE.MathUtils.clamp(wd * 0.25, 0.8, 2.4)
    const at = (i: number) => (fwd ? a + i : b - i) * 2
    const len = w.edgeLen[e]
    // Hold back from both ends so the corner between two streets becomes a curve.
    const trim = Math.min(len * 0.32, wd * 0.5 + 2.2)
    let run = 0
    const pts: number[] = []
    for (let i = 0; i < count; i++) {
      const p = at(i)
      const q = at(i + 1)
      const dx = w.pts[q] - w.pts[p]
      const dz = w.pts[q + 1] - w.pts[p + 1]
      const l = Math.hypot(dx, dz) || 1e-6
      const nx = -dz / l
      const nz = dx / l
      const steps = Math.max(1, Math.ceil(l / 7))
      for (let k = i ? 1 : 0; k <= steps; k++) {
        const t = k / steps
        const s = run + l * t
        if (s < trim || s > len - trim) continue
        const cx = w.pts[p] + dx * t
        const cz = w.pts[p + 1] + dz * t
        const x = cx + nx * off
        const z = cz + nz * off
        pts.push(
          x,
          w.deck[e] ? ground.roadY(e, cx, cz, fwd ? s : len - s) + 0.012 : ground.at(x, z) + 0.012,
          z
        )
      }
      run += l
    }
    if (pts.length < 6) {
      const m = other(w, e, n)
      const x = (w.nodes[n * 2] + w.nodes[m * 2]) / 2
      const z = (w.nodes[n * 2 + 1] + w.nodes[m * 2 + 1]) / 2
      pts.length = 0
      pts.push(x, w.deck[e] ? ground.roadY(e, x, z, len / 2) + 0.012 : ground.at(x, z) + 0.012, z)
    }
    const L = c.path.length
    if (L >= 6 && pts.length >= 3) {
      // Quadratic curve through the junction.
      const ax = c.path[L - 3]
      const az = c.path[L - 1]
      const ay = c.path[L - 2]
      const bx = pts[0]
      const bz = pts[2]
      const by = pts[1]
      const nx = w.nodes[n * 2]
      const nz = w.nodes[n * 2 + 1]
      // Bend around the lane side of the junction, not its middle.
      const kx = nx + ((ax + bx) / 2 - nx) * 0.35
      const kz = nz + ((az + bz) / 2 - nz) * 0.35
      const steps = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 2.2))
      for (let i = 1; i < steps; i++) {
        const t = i / steps
        const u = 1 - t
        c.path.push(
          u * u * ax + 2 * u * t * kx + t * t * bx,
          ay + (by - ay) * t,
          u * u * az + 2 * u * t * kz + t * t * bz
        )
      }
    }
    c.path.push(...pts)
  }

  /** A point s metres ahead of the start of the path. */
  private sample(c: Car, s: number, out: THREE.Vector3, dir?: THREE.Vector3) {
    const p = c.path
    for (let i = 0; i + 5 < p.length; i += 3) {
      const dx = p[i + 3] - p[i]
      const dy = p[i + 4] - p[i + 1]
      const dz = p[i + 5] - p[i + 2]
      const l = Math.hypot(dx, dz)
      if (s <= l || i + 8 >= p.length) {
        const t = l > 1e-5 ? Math.min(1, s / l) : 0
        out.set(p[i] + dx * t, p[i + 1] + dy * t, p[i + 2] + dz * t)
        dir?.set(dx / (l || 1), 0, dz / (l || 1))
        return
      }
      s -= l
    }
  }

  private pathLength(c: Car) {
    let l = 0
    for (let i = 0; i + 5 < c.path.length; i += 3)
      l += Math.hypot(c.path[i + 3] - c.path[i], c.path[i + 5] - c.path[i + 2])
    return l
  }

  private kindFor(e: number): VehicleKind {
    const w = this.g.world
    const cls = w.edgeClass[e]
    if (w.edgeWidth[e] < 5.4) return pick(LANE, Math.random())
    return pick(
      cls === ROAD.trunk ? HIGHWAY : cls <= ROAD.tertiary ? TOWN : TOWN.slice(0, 13),
      Math.random()
    )
  }

  /** Brings one vehicle in on a street outside the camera's view. */
  private spawn() {
    const { world: w, player, crowd } = this.g
    for (let tries = 0; tries < 12; tries++) {
      const a = Math.random() * Math.PI * 2
      const r = (this.hidden ? 15 : 70) + Math.random() * 130
      const x = player.pos.x + Math.cos(a) * r
      const z = player.pos.z + Math.sin(a) * r
      const hit = w.nearestRoad(
        x,
        z,
        40,
        e => w.edgeClass[e] <= ROAD.street && w.edgeWidth[e] >= 4 && w.edgeLen[e] > 22
      )
      if (!hit) continue
      P.set(hit.x, this.g.ground.at(hit.x, hit.z) + 1, hit.z)
      const d = P.distanceTo(player.pos)
      if (d < (this.hidden ? 12 : 55) || (!this.hidden && d < 150 && this.inView(P))) continue
      if (this.cars.some(c => c.v.position.distanceToSquared(P) < 200)) continue
      const kind = this.kindFor(hit.edge)
      const start =
        canEnter(w, hit.edge, w.edgeA[hit.edge]) &&
        (Math.random() < 0.5 || !!(w.edgeFlags[hit.edge] & 1))
          ? w.edgeA[hit.edge]
          : w.edgeB[hit.edge]
      if (!canEnter(w, hit.edge, start)) continue
      const v = this.g.fleet.spawn(kind, P.x, P.y, P.z, 0, { mode: 'rail' })
      if (v.spec.class === 'heavy' && w.edgeWidth[hit.edge] < 6) {
        this.g.fleet.remove(v)
        continue
      }
      const c: Car = {
        v,
        path: [],
        s: 0,
        speed: 0,
        cruise: PACE[w.edgeClass[hit.edge]] * (0.75 + Math.random() * 0.4),
        node: other(w, hit.edge, start),
        edge: hit.edge,
        lane: v.spec.class === 'heavy' || Math.random() < 0.5 ? 0 : 1,
        room: 99,
        thinkAt: 0,
        blocked: 0,
        shift: 0,
        shiftTo: 0,
        riders: [],
        hitAt: 0,
        x: 0,
        y: 0,
        z: 0,
        heading: 0,
        turn: 0,
        scared: 0,
        yields: 0
      }
      this.lay(c, hit.edge, start)
      if (c.path.length < 9) {
        this.g.fleet.remove(v)
        continue
      }
      c.s = this.pathLength(c) * (0.2 + Math.random() * 0.5)
      c.speed = c.cruise * 0.7
      this.seatRiders(c, crowd.areaKind(P.x, P.z))
      this.board(c)
      this.cars.push(c)
      v.engineOn = true
      return
    }
  }

  /** Drivers, pillion riders, and auto passengers. */
  private seatRiders(c: Car, area: 'old' | 'modern' | 'village' | 'tourist') {
    const { people } = this.g
    const { spec } = c.v
    if (people.group.children.length > 95) return
    const looks = people.crowdFor(area).filter(l => !people.info(l).child)
    const men = looks.filter(l => people.info(l).sex === 'm')
    const seats = [0]
    if (
      spec.seats.length > 1 &&
      Math.random() < (TWO.has(spec.kind) ? 0.35 : spec.kind === 'auto' ? 0.6 : 0.3)
    )
      seats.push(1)
    for (const s of seats) {
      const look: LookId = pick(s === 0 && men.length ? men : looks, Math.random())
      const p = people.create(spec.kind === 'auto' && s === 0 ? 'driver' : look)
      this.g.settle(p, c.v, s)
      c.riders.push(p)
    }
  }

  private inView(p: THREE.Vector3) {
    return FRUSTUM.containsPoint(p)
  }

  /** Puts the vehicle on its lane at once, facing along it. */
  private board(c: Car) {
    this.sample(c, c.s, P, FWD)
    c.x = P.x + FWD.z * -c.shift
    c.z = P.z + FWD.x * c.shift
    c.y = P.y
    c.heading = Math.atan2(FWD.x, FWD.z)
    c.turn = 0
    c.v.heading = c.heading
    c.v.moveTo(c.x, c.y, c.z, c.heading, c.speed)
  }

  /** Steers towards a point further along the lane, within the vehicle's turning circle, and rolls forward. */
  private steer(c: Car, h: number) {
    const { spec } = c.v
    c.shift += (c.shiftTo - c.shift) * Math.min(1, h * 1.8)
    const look = 1.8 + spec.size.z * 0.3 + c.speed * 0.42
    this.sample(c, c.s + look, S, FWD)
    const dx = S.x + FWD.z * -c.shift - c.x
    const dz = S.z + FWD.x * c.shift - c.z
    const off = Math.atan2(dx, dz) - c.heading
    const miss = Math.atan2(Math.sin(off), Math.cos(off))
    const circle =
      spec.class === 'bike' ? 2 : spec.class === 'heavy' ? 7.5 : spec.kind === 'auto' ? 2.6 : 4.4
    // Turning back on a narrow street takes a tighter lock than the map leaves room for.
    const lock = Math.abs(miss) > 1.3 ? 2.2 / circle : 1 / circle
    const want = THREE.MathUtils.clamp(
      (2 * Math.sin(miss)) / Math.max(1.5, Math.hypot(dx, dz)),
      -lock,
      lock
    )
    // The wheel takes a moment to turn.
    const rate = (spec.class === 'heavy' ? 0.35 : 0.9) * h
    c.turn += THREE.MathUtils.clamp(
      (Math.abs(miss) > 1.5 ? Math.sign(miss) * lock : want) - c.turn,
      -rate,
      rate
    )
    c.heading += c.turn * c.speed * h
    c.x += Math.sin(c.heading) * c.speed * h
    c.z += Math.cos(c.heading) * c.speed * h
    // Progress is how far along the lane the vehicle really got.
    this.sample(c, c.s, P, FWD)
    const gone = (c.x - P.x) * FWD.x + (c.z - P.z) * FWD.z
    c.s += THREE.MathUtils.clamp(gone, 0, c.speed * h * 1.6 + 0.02)
    const ground = this.g.ground.at(c.x, c.z) + 0.012
    const y = Math.abs(P.y - ground) > 0.5 ? P.y : ground
    c.y += (y - c.y) * Math.min(1, h * 14)
    c.v.moveTo(c.x, c.y, c.z, c.heading, c.speed)
  }

  /** Takes the wheel again after a knock, from wherever the vehicle came to rest. */
  private rejoin(c: Car) {
    const { position: p } = c.v
    let best = 1e9
    let at = 0
    for (let s = Math.max(0, c.s - 20); s < c.s + 30; s += 1) {
      this.sample(c, s, S)
      const d = Math.hypot(S.x - p.x, S.z - p.z)
      if (d < best) {
        best = d
        at = s
      }
    }
    if (best > 14) return false
    Object.assign(c, {
      x: p.x,
      y: p.y,
      z: p.z,
      heading: c.v.heading,
      turn: 0,
      speed: 0,
      s: at,
      hitAt: 0,
      blocked: 0
    })
    c.v.mode = 'rail'
    return true
  }

  /** Room ahead before the next vehicle, person, or animal, measured along the lane. */
  private think(c: Car) {
    const { player, crowd, animals, time } = this.g
    c.thinkAt = time + 0.12 + Math.random() * 0.08
    const me = c.v
    const reach = 7 + c.speed * 2.1
    const half = me.spec.size.x / 2
    let room = 99
    let stuckBy: 'moving' | 'still' | 'oncoming' | null = null
    this.sample(c, c.s, P, FWD)
    const px = P.x
    const pz = P.z
    const test = (x: number, z: number, r: number, still: boolean, facing: number | null) => {
      const dx = x - px
      const dz = z - pz
      const f = dx * FWD.x + dz * FWD.z
      if (f < 0 || f > reach) return
      this.sample(c, c.s + f, S)
      const side = Math.hypot(x - S.x + FWD.z * c.shiftTo, z - S.z - FWD.x * c.shiftTo)
      const oncoming = facing !== null && Math.cos(facing - me.heading) < -0.3
      if (side > half + r + (oncoming ? -0.15 : 0.25)) return
      // Oncoming vehicles keep to their own side, so they only block when they stand in the way.
      if (oncoming && (!still || c.blocked > 5)) return
      const gap = f - me.spec.size.z / 2 - r
      if (gap < room) {
        room = gap
        stuckBy = oncoming ? 'oncoming' : still ? 'still' : 'moving'
      }
    }
    for (const v of this.g.fleet.all) {
      if (v === me) continue
      const q = v.position
      if (Math.abs(q.x - px) > reach || Math.abs(q.z - pz) > reach || Math.abs(q.y - P.y) > 4)
        continue
      test(
        q.x,
        q.z,
        v.spec.size.x * 0.62 + Math.abs(Math.sin(v.heading - me.heading)) * v.spec.size.z * 0.35,
        Math.abs(v.speed) < 0.4,
        v.heading
      )
    }
    if (!player.inVehicle) test(player.pos.x, player.pos.z, 0.45, player.speed < 0.3, null)
    // Drivers stop short of the camera too, so nobody parks across your view.
    const eye = this.g.view.camera.position
    if (!player.inVehicle && eye.distanceToSquared(player.pos) < 60)
      test(eye.x, eye.z, 0.7, true, null)
    for (const n of crowd.all)
      if (Math.abs(n.pos.x - px) < reach && Math.abs(n.pos.z - pz) < reach)
        test(n.pos.x, n.pos.z, 0.4, false, null)
    if (animals)
      for (const a of animals.all)
        if (Math.abs(a.position.x - px) < reach && Math.abs(a.position.z - pz) < reach)
          test(a.position.x, a.position.z, a.radius, true, null)
    c.room = room
    if (room < 2.5) {
      c.blocked += 0.16
      if (c.blocked > 1.4 && Math.random() < 0.06) this.honk(c)
      // Two vehicles that meet in a narrow lane both squeeze to the left.
      if (c.blocked > 0.6 && stuckBy === 'oncoming') c.shiftTo = -0.7
      else if (TWO.has(me.kind) ? c.blocked > 0.5 : c.blocked > 2.2 && stuckBy === 'still') {
        // Two-wheelers filter through any gap. Everyone else waits, then pulls out to the right.
        const ways = TWO.has(me.kind) ? FILTER : PASS
        const to = ways.find(k => k !== c.shiftTo && this.gapAt(c, k))
        if (to !== undefined) c.shiftTo = to
      }
      // Nothing moves, so go back the way you came.
      if (c.blocked > 9 && stuckBy !== 'moving' && this.turnBack(c)) return
    } else {
      c.blocked = Math.max(0, c.blocked - 0.3)
      if (time < c.yields) {
        if (this.gapAt(c, -0.9)) c.shiftTo = -0.9
      } else if (c.shiftTo && Math.random() < 0.03 && this.gapAt(c, 0)) c.shiftTo = 0
      if (Math.random() < 0.0035) this.honk(c)
    }
  }

  /** Turns round in the street, when it is wide enough and not one-way. */
  private turnBack(c: Car) {
    const { world: w } = this.g
    if (c.v.spec.class === 'heavy' || w.edgeFlags[c.edge] & 1 || w.edgeWidth[c.edge] < 5)
      return false
    if (!canEnter(w, c.edge, c.node) || !this.gapAt(c, 2.4)) return false
    const old = c.path
    c.path = []
    this.lay(c, c.edge, c.node)
    let best = 1e9
    let at = 0
    const long = this.pathLength(c)
    for (let s = 0; s < long; s += 1) {
      this.sample(c, s, S)
      const d = Math.hypot(S.x - c.x, S.z - c.z)
      if (d < best) {
        best = d
        at = s
      }
    }
    if (best > 9 || at > long - 4) {
      c.path = old
      return false
    }
    c.s = at
    c.node = other(w, c.edge, c.node)
    c.blocked = c.shift = c.shiftTo = 0
    return true
  }

  /** Someone hoots: vehicles just ahead of them keep left and hurry up. */
  hooted(by: Vehicle) {
    const [s, k] = [Math.sin(by.heading), Math.cos(by.heading)]
    for (const c of this.cars) {
      const dx = c.v.position.x - by.position.x
      const dz = c.v.position.z - by.position.z
      const f = dx * s + dz * k
      if (f < 0 || f > 32 || Math.abs(dx * k - dz * s) > 4.5) continue
      if (Math.cos(c.heading - by.heading) < 0.4) continue
      c.yields = this.g.time + 4 + Math.random() * 2
      if (Math.random() < 0.25) this.honk(c)
    }
  }

  /** Checks the mirrors: true when no vehicle is beside this one in the strip it wants to move to. */
  private gapAt(c: Car, shift: number) {
    const me = c.v
    this.sample(c, c.s, P, FWD)
    for (const v of this.g.fleet.all) {
      if (v === me) continue
      const dx = v.position.x - P.x
      const dz = v.position.z - P.z
      const long = (me.spec.size.z + v.spec.size.z) / 2
      const f = dx * FWD.x + dz * FWD.z
      if (f < -long - 3 || f > long + 1.5) continue
      const side = dz * FWD.x - dx * FWD.z
      if (Math.abs(side - shift) < (me.spec.size.x + v.spec.size.x) / 2 + 0.2) return false
    }
    return true
  }

  private honk(c: Car) {
    const k = c.v.spec
    this.g.sound.play(
      k.class === 'bike' || k.kind === 'auto'
        ? 'hornBike'
        : k.kind === 'bus'
          ? 'hornBus'
          : k.class === 'heavy'
            ? 'hornTruck'
            : 'horn',
      { at: c.v.position, gain: 0.55 }
    )
  }

  /** Runs before each fixed physics step. */
  step(h: number) {
    const { time } = this.g
    for (const c of this.cars) {
      if (c.v.mode !== 'rail') continue
      if (time > c.thinkAt) this.think(c)
      const safe = Math.max(0, c.room - 1.6)
      const hurry = time < c.scared ? 1.7 : time < c.yields ? 1.25 : 1
      const want = Math.min(c.cruise * hurry, Math.sqrt(2 * 3.2 * safe), this.bend(c) * hurry)
      const rate = want < c.speed ? 7 : 1.9 * hurry
      c.speed += THREE.MathUtils.clamp(want - c.speed, -rate * h, rate * h)
      c.v.braking = want < c.speed - 0.4
      this.steer(c, h)
    }
  }

  /** Speed limit from how sharply the lane turns ahead. */
  private bend(c: Car) {
    this.sample(c, c.s + 3, P, FWD)
    const a = Math.atan2(FWD.x, FWD.z)
    this.sample(c, c.s + 10 + c.speed * 0.5, P, FWD)
    const b = Math.atan2(FWD.x, FWD.z)
    const t = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))
    return t < 0.12 ? 99 : Math.max(2.6, 11 - t * 7)
  }

  /** Runs once a frame: spawning, clean-up, and seating people. */
  update(dt: number) {
    const { player, world: w, time, view } = this.g
    view.camera.updateMatrixWorld()
    FRUSTUM.setFromProjectionMatrix(
      PV.multiplyMatrices(view.camera.projectionMatrix, view.camera.matrixWorldInverse),
      THREE.WebGLCoordinateSystem,
      view.camera.reversedDepth
    )
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]
      const d = c.v.position.distanceTo(player.pos)
      if (c.v.mode !== 'rail') {
        // Knocked off its lane. The driver brakes, recovers, and drives on if the vehicle still can.
        c.hitAt ||= time
        c.v.input.throttle = 0
        c.v.input.handbrake = true
        const since = time - c.hitAt
        if (c.riders.length && since > 0.05) {
          if (c.v.fallen) this.spill(c)
          else if (c.v.health < 0.3 || c.v.dead) this.abandon(c, true)
          else if (since > 1.5 && Math.abs(c.v.speed) < 0.5) {
            const near = d < 14 && this.g.police.stars === 0
            if (near && hash(i, Math.floor(c.hitAt)) < 0.3) this.abandon(c, false, true)
            else if (since > 6 || !this.rejoin(c)) this.abandon(c)
            else this.honk(c)
          }
        }
        if (!c.riders.length) {
          c.v.mode = 'rest'
          this.loose.add(c.v)
          this.cars.splice(i, 1)
          continue
        }
      } else {
        while (c.s > 30 && c.path.length > 12) {
          const l = Math.hypot(c.path[3] - c.path[0], c.path[5] - c.path[2])
          if (c.s - l < 8) break
          c.path.splice(0, 3)
          c.s -= l
        }
        let ok = true
        for (let k = 0; k < 4 && ok && this.pathLength(c) - c.s < 45; k++) ok = this.extend(c)
        c.cruise +=
          (PACE[w.edgeClass[c.edge]] * (0.8 + hash(i, 3) * 0.35) - c.cruise) * Math.min(1, dt)
        if (
          (!ok && this.pathLength(c) - c.s < 3) ||
          (c.blocked > 14 && !this.inView(c.v.position))
        ) {
          this.drop(i)
          continue
        }
      }
      if (d > 260 || (d > 190 && !this.inView(c.v.position))) {
        this.drop(i)
        continue
      }
      this.seat(c)
    }
    for (const v of this.loose) {
      if (v === player.vehicle) {
        this.loose.delete(v)
        continue
      }
      const d = v.position.distanceTo(player.pos)
      if (d > 320 || (d > 130 && !this.inView(v.position))) {
        this.loose.delete(v)
        this.g.fleet.remove(v)
      }
    }
    if (!this.enabled) return
    if (time > this.spawnAt && this.cars.length < this.target * this.density()) {
      this.spawnAt = time + 0.12
      this.spawn()
    }
    if (time > this.parkAt) {
      this.parkAt = time + 0.6
      this.park()
    }
  }

  /** Fills the streets at once, behind the loading screen. */
  populate() {
    this.hidden = true
    const want = this.target * this.density()
    for (let i = 0; i < 60 && this.cars.length < want; i++) this.spawn()
    for (let i = 0; i < 8; i++) this.park()
    this.hidden = false
  }

  /** Quieter at night and in open country. */
  private density() {
    const h = this.g.view.sky.hour
    const cv = this.g.world.coverAt(this.g.player.pos.x, this.g.player.pos.z)
    const busy = cv === COVER.urban ? 1 : cv === COVER.suburb || cv === COVER.paved ? 0.8 : 0.55
    return busy * (h < 5.5 || h > 23 ? 0.35 : h < 7.5 || h > 21.5 ? 0.65 : 1)
  }

  private seat(c: Car) {
    c.riders.forEach((p, k) => {
      c.v.seatMatrix(k, M)
      M.decompose(p.root.position, p.root.quaternion, S)
    })
  }

  private drop(i: number) {
    const c = this.cars[i]
    for (const p of c.riders) p.dispose()
    this.g.fleet.remove(c.v)
    this.cars.splice(i, 1)
  }

  /** Throws riders off a bike that went down. */
  private spill(c: Car) {
    const v = c.v.body.linvel()
    for (const p of c.riders) {
      const at = c.v.position
      const n = this.g.crowd.add(new Npc(this.g, p.look, at.x, at.z, c.v.heading, p.seed))
      n.speed = Math.min(6, Math.hypot(v.x, v.z))
      n.hurt(12, 'other')
      n.fall(S.set(v.x, 1, v.z).multiplyScalar(8))
      p.dispose()
    }
    c.riders.length = 0
  }

  /** Drivers near trouble put their foot down. */
  panic(at: THREE.Vector3, radius: number) {
    for (const c of this.cars)
      if (c.v.position.distanceTo(at) < radius) c.scared = this.g.time + 10 + Math.random() * 6
  }

  /** Turns a vehicle's occupants into people on the street. */
  private abandon(c: Car, scared = false, angry = false) {
    c.riders.forEach((p, k) => {
      const door = P.copy(c.v.spec.seats[k].door).applyQuaternion(c.v.quaternion).add(c.v.position)
      const n = this.g.crowd.add(new Npc(this.g, p.look, door.x, door.z, c.v.heading, p.seed))
      if (scared) n.setMood('flee')
      else if (angry && k === 0) {
        n.setMood('hunt')
        this.g.sound.play('shout', { at: door })
      } else {
        n.person.play('argue', { upper: true })
        n.setMood('calm')
      }
      p.dispose()
    })
    c.riders.length = 0
  }

  /** Hands a vehicle to the player, turning out whoever was in it. */
  release(v: Vehicle, jacked: boolean) {
    for (const [k, q] of this.parked)
      if (q === v) {
        this.parked.delete(k)
        this.taken.add(k)
        if (jacked && !v.wrecked) this.g.police.crime('theft', v.position)
      }
    const i = this.cars.findIndex(c => c.v === v)
    if (i >= 0) {
      const c = this.cars[i]
      const had = c.riders.length > 0
      this.abandon(c, true)
      this.cars.splice(i, 1)
      if (jacked && had) {
        this.g.police.crime('carjack', v.position)
        this.g.sound.play('shout', { at: v.position })
      }
    }
    this.loose.delete(v)
  }

  /** Fills kerbside spaces near the player with parked vehicles. */
  private park() {
    const { player, streamer, fleet } = this.g
    for (const [k, v] of this.parked)
      if (v.position.distanceTo(player.pos) > 130) {
        fleet.remove(v)
        this.parked.delete(k)
      }
    let made = 0
    for (const t of streamer.nearTiles()) {
      const a = t.parking
      for (let i = 0; i < a.length; i += PARK_STRIDE) {
        if (this.parked.size >= this.parkedMax || made > 3) return
        const d = Math.hypot(a[i] - player.pos.x, a[i + 2] - player.pos.z)
        if (d > 105) continue
        const key = `${t.tx}:${t.tz}:${i}`
        if (this.parked.has(key) || this.taken.has(key)) continue
        P.set(a[i], a[i + 1] + 0.5, a[i + 2])
        if (!this.hidden && d < 40 && this.inView(P)) continue
        const r = hash(t.tx * 977 + i, t.tz, 5)
        const size = a[i + 4]
        const kind: VehicleKind =
          size === 0
            ? pick(['scooter', 'commuter', 'bullet', 'scooter', 'commuter', 'oldScooter'], r)
            : size === 2
              ? 'auto'
              : pick(
                  [
                    'alto',
                    'hatch',
                    'sedan',
                    'bolero',
                    'hatch',
                    'thar',
                    'alto',
                    'ambassador',
                    'fortuner',
                    'taxi'
                  ],
                  r
                )
        this.parked.set(
          key,
          fleet.spawn(kind, a[i], a[i + 1] + 0.012, a[i + 2], a[i + 3], { mode: 'rest' })
        )
        made++
      }
    }
  }

  /** Removes everything, for fast travel and restarts. */
  clear() {
    while (this.cars.length) this.drop(0)
    for (const v of this.parked.values()) this.g.fleet.remove(v)
    this.parked.clear()
    for (const v of this.loose) if (v !== this.g.player.vehicle) this.g.fleet.remove(v)
    this.loose.clear()
  }
}
