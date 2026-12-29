import * as THREE from 'three'
import type { LookId, Person } from '../people'
import { RICKSHAWS, type Vehicle, type VehicleKind } from '../vehicles'
import { SPECS } from '../vehicles/specs'
import { COVER, ROAD } from '../world/data'
import { hash, pick } from '../world/rand'
import { PARK_STRIDE } from '../world/tile'
import { Berths } from './berths'
import { MOST } from './crowd'
import type { Game } from './game'
import { honk } from './horns'
import { Npc } from './npc'
import { type Fright, Reckless } from './reckless'
import { canEnter, other, PACE } from './roads'

/** One traffic vehicle following lanes. */
export interface Car {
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
  /** Fastest safe speed for what is ahead. */
  limit: number
  thinkAt: number
  blocked: number
  /** Sideways offset from the lane in metres, right of it when positive. */
  shift: number
  shiftTo: number
  /** Where this driver likes to ride within the lane. */
  habit: number
  /** Metres from the middle of the road to the lane, right when positive, for the last two streets laid. */
  off: [number, number]
  /** Half the width of the last two streets laid. */
  half: [number, number]
  /** Dressed with marigold strings. */
  wedding: boolean
  /** Rides against the traffic along the right-hand edge. */
  wrong: boolean
  /** Everyone aboard. They only get bodies near the player. */
  crew: LookId[]
  riders: Person[]
  /** The driver stepped out, so nobody sits here until they return. */
  hollow: boolean
  /** Stands at the kerb until this time, and when it may stop again. */
  halt: number
  stopAt: number
  hitAt: number
  /** Where the vehicle is, which way it points, and how sharply it turns, in radians a metre. */
  x: number
  y: number
  z: number
  heading: number
  turn: number
  /** Drives off in a panic until this time. */
  scared: number
  /** Brakes and dodges to the left until this time. */
  dodge: number
  /** Flashes its headlights until this time. */
  flash: number
  /** Goes after the player until this time. */
  angry: number
  /** Forces its way out of a knot until this time. */
  bold: number
  /** Until when they brush past an animal that will not move. */
  grazes: number
  /** Keeps left for someone who hoots behind, until this time. */
  yields: number
  /** Pushes through whatever is in the way until this time. */
  pushes: number
  /** Whether something that will not move bars the street, such as a car left across it, alone or at the head of a queue. */
  barred: boolean
  /** Rolls back until this time, to make room for a way round. */
  backs: number
  /** Whom this driver waits for now. */
  after: Vehicle | null
  /** Goes first out of a ring of drivers who wait for each other, until this time. */
  first: number
}

const M = new THREE.Matrix4()
const S = new THREE.Vector3()
const P = new THREE.Vector3()
const FWD = new THREE.Vector3()
const B = new THREE.Vector3()
const FRUSTUM = new THREE.Frustum()
const PV = new THREE.Matrix4()

/** Metres beside a vehicle that clear someone on foot, and how fast it passes them that close. */
const BRUSH = 0.3
/** Metres a second a driver edges sideways past another vehicle. */
const EDGE = 0.7
const CREEP = 1.8
/** Seconds that a driver waits for a gap. After that a knot has no way out, and they push through whatever is in the way. */
const PATIENCE = 9
/** Seconds of waiting after which a driver looks whether everybody waits for everybody else. */
const RING = 1.4
/** Metres that a stop for a passenger keeps from the end of a street. */
const CLEAR = 22
/** Lines that drivers try as well once the street is barred. They lead over the kerb on either side. */
const AROUND = [-1.6, -2.5, 4.2, 5]

/** What drives where, with how common each kind is. Two of every three vehicles in Udaipur have two wheels. */
type Mix = Partial<Record<VehicleKind, number>>
const LANE: Mix = {
  scooter: 27,
  commuter: 26,
  bullet: 9,
  escooter: 4,
  oldScooter: 7,
  auto: 16,
  erickshaw: 6,
  tempo: 3,
  old800: 3,
  alto: 2
}
/** Inside the old city walls: small, old, and mostly on two or three wheels. */
const OLD: Mix = {
  scooter: 24,
  commuter: 23,
  bullet: 8,
  escooter: 4,
  oldScooter: 7,
  auto: 16,
  erickshaw: 6,
  old800: 5,
  alto: 4,
  wagon: 2,
  omni: 2,
  nano: 1.2,
  hatch: 2,
  taxi: 2.5,
  ambassador: 1.2,
  bolero: 1,
  tempo: 3.5
}
const TOWN: Mix = {
  scooter: 23,
  commuter: 22,
  bullet: 8,
  escooter: 4.5,
  oldScooter: 3.5,
  auto: 14,
  erickshaw: 4,
  alto: 7,
  hatch: 6,
  wagon: 5,
  old800: 2.5,
  omni: 2,
  nano: 1,
  sedan: 3.5,
  taxi: 3.5,
  venue: 3,
  bolero: 3,
  scorpio: 2,
  thar: 1,
  jeep: 0.4,
  ambassador: 0.5,
  fortuner: 0.8,
  tempo: 5,
  minibus: 4,
  bus: 1.6,
  tanker: 0.8,
  digger: 0.4,
  tractor: 0.6
}
const HIGHWAY: Mix = {
  truck: 16,
  tanker: 4,
  bus: 7,
  minibus: 3,
  digger: 1,
  tractor: 5,
  alto: 8,
  hatch: 8,
  wagon: 6,
  sedan: 8,
  taxi: 7,
  venue: 5,
  bolero: 9,
  scorpio: 5,
  fortuner: 2,
  thar: 2,
  jeep: 1,
  omni: 2.5,
  old800: 2.5,
  commuter: 15,
  bullet: 7,
  scooter: 6,
  tempo: 8,
  auto: 4
}
/** The walled city between the lake, Hathipol, Delhi Gate, Surajpole, and Udaipole, as [x, z] corners. */
const WALLS: [number, number][] = [
  [-300, -1000],
  [400, -1180],
  [1130, -1020],
  [1300, -340],
  [1500, 80],
  [500, 700],
  [-200, 500]
]

/** Whether a place lies inside the old city walls. */
export function walled(x: number, z: number) {
  let inside = false
  WALLS.forEach(([ax, az], i) => {
    const [bx, bz] = WALLS[(i + 1) % WALLS.length]
    if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) inside = !inside
  })
  return inside
}

/** Kinds that mostly stay at home after dark. */
const DAY = new Set<VehicleKind>([
  'bus',
  'minibus',
  'tractor',
  'digger',
  'tempo',
  'oldScooter',
  'erickshaw',
  'old800'
])
/** Lorries are kept off the city's roads by day, so most of them move at night. */
const NIGHT = new Set<VehicleKind>(['truck', 'tanker'])
/** Vans full of schoolchildren, and tankers that fill the roof tanks, each in their own hours. */
const EXTRA: Partial<Record<VehicleKind, [from: number, to: number, times: number][]>> = {
  omni: [
    [7, 8.5, 3],
    [13, 14.5, 3]
  ],
  tanker: [[5.5, 9.5, 2.5]]
}

function draw(mix: Mix, heavy: boolean, hour: number): VehicleKind {
  const dark = hour < 6 || hour > 21.5
  const weight = (k: VehicleKind, n: number) => {
    if (!heavy && SPECS[k].class === 'heavy') return 0
    const busy = EXTRA[k]?.find(([from, to]) => hour >= from && hour < to)?.[2] ?? 1
    return n * busy * (dark ? (NIGHT.has(k) ? 2 : DAY.has(k) ? 0.15 : 1) : 1)
  }
  const list = Object.entries(mix) as [VehicleKind, number][]
  let at = Math.random() * list.reduce((sum, [k, n]) => sum + weight(k, n), 0)
  for (const [k, n] of list) {
    at -= weight(k, n)
    if (at <= 0) return k
  }
  return 'scooter'
}

/** Junctions that choke in the rush: Delhi Gate, Surajpole, Chetak Circle, Udaipole, Hathipol, and the clock tower. */
const HUBS: [x: number, z: number, reach: number][] = [
  [1170, -1000, 300],
  [1280, -340, 300],
  [660, -1540, 340],
  [1600, 60, 280],
  [400, -1130, 240],
  [210, -600, 200]
]

/** How full the streets are through the day: quiet nights, a morning rush, a slack afternoon, and an evening rush. */
const HOURS: [hour: number, share: number][] = [
  [0, 0.14],
  [4.5, 0.1],
  [6, 0.35],
  [7.5, 0.8],
  [9, 1.3],
  [10.5, 1.2],
  [12.5, 0.9],
  [15, 0.85],
  [17, 1.25],
  [19.5, 1.35],
  [21, 0.85],
  [22.5, 0.4],
  [24, 0.14]
]

/** The share of everyday traffic that is out at an hour. */
export function rush(hour: number) {
  const i = Math.max(
    1,
    HOURS.findIndex(([h]) => h >= hour)
  )
  const [[a, p], [b, q]] = [HOURS[i - 1], HOURS[i]]
  return p + ((q - p) * (hour - a)) / (b - a)
}

/** Cars left at the kerb, in the old city and elsewhere. */
const KERB_OLD: VehicleKind[] = [
  'old800',
  'alto',
  'wagon',
  'nano',
  'ambassador',
  'old800',
  'hatch',
  'omni',
  'alto',
  'taxi',
  'bolero'
]
const KERB: VehicleKind[] = [
  'alto',
  'hatch',
  'sedan',
  'bolero',
  'wagon',
  'old800',
  'venue',
  'taxi',
  'alto',
  'scorpio',
  'hatch',
  'nano',
  'wagon',
  'omni',
  'fortuner',
  'thar',
  'sedan',
  'jeep',
  'ambassador'
]
const KERB_TWO: VehicleKind[] = [
  'scooter',
  'commuter',
  'bullet',
  'scooter',
  'commuter',
  'escooter',
  'commuter',
  'scooter',
  'oldScooter'
]

const TWO = new Set<VehicleKind>(['bullet', 'commuter', 'scooter', 'escooter', 'oldScooter'])

/** Sideways lines each kind of driver considers, in metres to the right of the lane. */
const LINES = {
  bike: [0, 0.9, -0.8, 1.7, 2.6, 3.4],
  auto: [0, 1.3, -0.7, 2.3, 3.1],
  car: [0, 2.1, -0.5, 3],
  heavy: [0, 1.2]
}
/** What a driver sees ahead: distance, sideways place, half width, half length, speed along the lane, and flags. */
const SEEN: number[] = []
/** The vehicle behind each entry of that list, or null for anything else. */
const WHO: (Vehicle | null)[] = []
const CROSSING = 1
const LIVING = 2

/**
 * Whether a car would touch another vehicle once it has rolled some metres further round its present bend. later is
 * how many seconds the other one drives on meanwhile.
 */
export function meets(c: Car, v: Vehicle, on: number, later = 0) {
  const { x: wide, z: long } = c.v.spec.size
  const { size, class: kind } = v.spec
  const bend = c.turn * on
  const [as, ac] = [Math.sin(c.heading + bend), Math.cos(c.heading + bend)]
  const [bs, bc] = [Math.sin(v.heading), Math.cos(v.heading)]
  const dx = v.position.x + bs * v.speed * later - c.x - Math.sin(c.heading + bend / 2) * on
  const dz = v.position.z + bc * v.speed * later - c.z - Math.cos(c.heading + bend / 2) * on
  // Handlebars and riders stick out less than a body does.
  const [w, l] = [size.x / 2 - (kind === 'bike' ? 0.15 : 0), size.z / 2]
  const same = Math.abs(as * bs + ac * bc)
  const over = Math.abs(as * bc - ac * bs)
  // Two boxes are apart when any side of either one separates them.
  return (
    Math.abs(dx * as + dz * ac) < long / 2 + l * same + w * over &&
    Math.abs(dx * ac - dz * as) < wide / 2 + l * over + w * same &&
    Math.abs(dx * bs + dz * bc) < l + (long / 2) * same + (wide / 2) * over &&
    Math.abs(dx * bc - dz * bs) < w + (long / 2) * over + (wide / 2) * same
  )
}

/** Everyday traffic and parked vehicles around the player. */
export class Traffic {
  readonly cars: Car[] = []
  private readonly parked = new Map<string, Vehicle>()
  private readonly taken = new Set<string>()
  /** Carts and other slow things in the road: x, z, and radius of each. The street fills it every frame. */
  readonly blockers: number[] = []
  /** Vehicles left behind by someone, removed once far away. */
  readonly loose = new Set<Vehicle>()
  /** 1 floats every lane above the street, for the flying traffic cheat. */
  lift = 0
  /** Vehicles on a normal street at a normal hour. */
  target = 34
  /** Share of that number which is out now. Story missions thin the streets, so their drives keep moving. */
  share = 1
  parkedMax = 21
  private spawnAt = 0
  private parkAt = 0
  enabled = true
  /** True while the world is hidden, so vehicles may appear close by and in view. */
  hidden = false

  /** Tells who got a fright from the player's driving. Voices and crowds listen to it. */
  readonly reckless: Reckless
  private readonly berths: Berths

  constructor(private readonly g: Game) {
    this.reckless = new Reckless(g)
    this.berths = new Berths(g)
    this.reckless.listeners.add(f => this.react(f))
  }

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
      const p = this.g.player.pos
      const v =
        this.g.time < c.angry
          ? 1e4 - Math.hypot(w.nodes[m * 2] - p.x, w.nodes[m * 2 + 1] - p.z)
          : (6 - Math.min(5, w.edgeClass[k])) * (1.4 - turn * 0.3) * (0.4 + Math.random())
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
    const lane = THREE.MathUtils.clamp(wd * 0.25, 0.8, 2.4)
    const off = one ? (c.lane ? wd * 0.22 : -wd * 0.22) : c.wrong ? wd / 2 - 0.7 : -lane
    c.off = [c.off[1], off]
    c.half = [c.half[1], wd / 2]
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

  private kindFor(e: number, x: number, z: number): VehicleKind {
    const w = this.g.world
    const mix =
      w.edgeWidth[e] < 5.4
        ? LANE
        : w.edgeClass[e] === ROAD.trunk
          ? HIGHWAY
          : walled(x, z)
            ? OLD
            : TOWN
    return draw(mix, w.edgeWidth[e] >= 6 && w.edgeClass[e] <= ROAD.tertiary, this.g.view.sky.hour)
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
      const start =
        canEnter(w, hit.edge, w.edgeA[hit.edge]) &&
        (Math.random() < 0.5 || !!(w.edgeFlags[hit.edge] & 1))
          ? w.edgeA[hit.edge]
          : w.edgeB[hit.edge]
      if (!canEnter(w, hit.edge, start)) continue
      const wedding = Math.random() < 0.012 && w.edgeWidth[hit.edge] > 5.4
      const kind = wedding ? 'ambassador' : this.kindFor(hit.edge, hit.x, hit.z)
      const long = SPECS[kind].size.z / 2 + 4
      let clear = true
      for (const v of this.g.fleet.all)
        if (Math.hypot(v.position.x - P.x, v.position.z - P.z) < long + v.spec.size.z / 2)
          clear = false
      if (!clear) continue
      const v = this.g.fleet.spawn(kind, P.x, P.y, P.z, 0, {
        mode: 'rail',
        ...(wedding ? { color: 0xeceae4 } : {})
      })
      const two = TWO.has(kind)
      const near = Math.random()
      const c: Car = {
        v,
        path: [],
        s: 0,
        speed: 0,
        cruise: PACE[w.edgeClass[hit.edge]] * (0.75 + Math.random() * 0.4),
        node: other(w, hit.edge, start),
        edge: hit.edge,
        lane: v.spec.class === 'heavy' || Math.random() < 0.5 ? 0 : 1,
        limit: 99,
        thinkAt: 0,
        blocked: 0,
        shift: 0,
        shiftTo: 0,
        habit: two ? (near < 0.5 ? -0.5 * Math.random() : 0.8 * Math.random()) : 0,
        off: [-2, -2],
        half: [w.edgeWidth[hit.edge] / 2, w.edgeWidth[hit.edge] / 2],
        wrong: two && w.edgeWidth[hit.edge] > 6 && !(w.edgeFlags[hit.edge] & 1) && near > 0.92,
        wedding,
        crew: this.crewFor(v, crowd.areaKind(P.x, P.z)),
        riders: [],
        hollow: false,
        halt: 0,
        stopAt: this.g.time + 6 + Math.random() * 50,
        hitAt: 0,
        x: 0,
        y: 0,
        z: 0,
        heading: 0,
        turn: 0,
        scared: 0,
        dodge: 0,
        flash: 0,
        angry: 0,
        bold: 0,
        grazes: 0,
        after: null,
        first: 0,
        yields: 0,
        pushes: 0,
        barred: false,
        backs: 0
      }
      this.lay(c, hit.edge, start)
      if (c.path.length < 9) {
        this.g.fleet.remove(v)
        continue
      }
      // Start at the place that was checked, not elsewhere on the street.
      c.s = Math.min(this.closest(c, 0, this.pathLength(c), P.x, P.z).s, this.pathLength(c) - 2)
      c.speed = c.cruise * 0.7
      this.board(c)
      this.cars.push(c)
      this.waits.set(v, c)
      v.engineOn = true
      return
    }
  }

  /** Who is aboard: a driver, often a pillion rider, and now and then a whole family on one scooter. */
  private crewFor(v: Vehicle, area: 'old' | 'modern' | 'village' | 'tourist') {
    const { people } = this.g
    const looks = people.crowdFor(area).filter(l => !people.info(l).child)
    const men = looks.filter(l => people.info(l).sex === 'm')
    const two = TWO.has(v.kind)
    const crew: LookId[] = [
      RICKSHAWS.has(v.kind) ? 'driver' : pick(men.length ? men : looks, Math.random())
    ]
    const full = Math.random()
    if (v.spec.seats.length > 1 && full < (two ? 0.42 : RICKSHAWS.has(v.kind) ? 0.7 : 0.35))
      crew.push(pick(looks, Math.random()))
    if (full < (two ? 0.09 : RICKSHAWS.has(v.kind) ? 0.35 : 0))
      crew.push(pick(looks, Math.random()))
    return crew
  }

  /** Gives the crew bodies near the player and takes them away again further off. */
  private seatRiders(c: Car, d: number) {
    const { people } = this.g
    const open = TWO.has(c.v.kind) || RICKSHAWS.has(c.v.kind) || c.v.kind === 'tractor'
    const reach = open ? 105 : 42
    if (c.riders.length) {
      if (d < reach * 1.2) return
      for (const p of c.riders) p.dispose()
      c.riders.length = 0
      return
    }
    if (c.hollow || d > reach || this.made > 1 || people.group.children.length > MOST) return
    this.made++
    c.crew.forEach((look, s) => {
      const p = people.create(look)
      this.g.settle(p, c.v, Math.min(s, c.v.spec.seats.length - 1))
      c.riders.push(p)
    })
  }
  private made = 0

  /** The place on a car's path nearest a point, between two distances. */
  private closest(c: Car, from: number, to: number, x: number, z: number) {
    let d = 1e9
    let at = from
    for (let s = from; s < to; s += 1) {
      this.sample(c, s, S)
      const q = Math.hypot(S.x - x, S.z - z)
      if (q < d) {
        d = q
        at = s
      }
    }
    return { s: at, d }
  }

  inView(p: THREE.Vector3) {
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
    c.shift += (c.shiftTo - c.shift) * Math.min(1, h * (TWO.has(spec.kind) ? 2.6 : 1.8))
    const look = 1.8 + spec.size.z * 0.3 + c.speed * 0.42
    this.sample(c, c.s + look, S, FWD)
    const dx = S.x + FWD.z * -c.shift - c.x
    const dz = S.z + FWD.x * c.shift - c.z
    const off = Math.atan2(dx, dz) - c.heading
    const miss = Math.atan2(Math.sin(off), Math.cos(off))
    const circle =
      spec.class === 'bike'
        ? 2
        : spec.class === 'heavy'
          ? 7.5
          : RICKSHAWS.has(spec.kind)
            ? 2.6
            : 4.4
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
      (c.speed < 0 ? 0 : Math.abs(miss) > 1.5 ? Math.sign(miss) * lock : want) - c.turn,
      -rate,
      rate
    )
    c.heading += c.turn * c.speed * h
    c.x += Math.sin(c.heading) * c.speed * h
    c.z += Math.cos(c.heading) * c.speed * h
    // Progress is how far along the lane the vehicle really got.
    this.sample(c, c.s, P, FWD)
    const gone = (c.x - P.x) * FWD.x + (c.z - P.z) * FWD.z
    c.s = Math.max(
      0,
      c.s + THREE.MathUtils.clamp(gone, Math.min(0, c.speed * h * 1.6), c.speed * h * 1.6 + 0.02)
    )
    const ground = this.g.ground.at(c.x, c.z) + 0.012
    // A bridge lies above the ground. Where it meets a street its height can fall below the tarmac.
    const y = P.y > ground + 0.25 ? P.y : ground
    // The flying traffic cheat lifts every lane to its own height.
    const up = this.lift * (5 + ((c.x * 0.013 + c.z * 0.017) % 1) * 2 + (c.v.seed % 7))
    const rise = up ? h * 0.8 : c.y - y > 1 ? h * 2 : h * 14
    c.y += (y + up - c.y) * Math.min(1, rise)
    c.v.moveTo(c.x, c.y, c.z, c.heading, c.speed)
  }

  /** Takes the wheel again after a knock, from wherever the vehicle came to rest. */
  private rejoin(c: Car) {
    const { position: p } = c.v
    const { s: at, d: best } = this.closest(c, Math.max(0, c.s - 20), c.s + 30, p.x, p.z)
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

  /** Lists what stands or moves ahead, then picks the line through it that keeps the most speed. */
  private think(c: Car) {
    const { player, crowd, animals, time } = this.g
    const me = c.v
    const { x: wide, z: long } = me.spec.size
    const far = me.position.distanceToSquared(player.pos) > 12000
    c.thinkAt = time + (far ? 0.28 : 0.13) + Math.random() * 0.07
    const reach = 9 + c.speed * 2.3
    if (c.blocked > 6) c.bold = time + 5
    if (c.blocked > 3) c.grazes = time + 6
    if (c.blocked > PATIENCE) c.pushes = time + 7
    const bold = time < c.bold
    SEEN.length = WHO.length = 0
    const first = time < c.first
    // It stays barred until the driver really gets away.
    c.barred = this.bars(c) || (c.barred && c.blocked > 0.5)
    this.sample(c, c.s, P, FWD)
    const [px, pz, sx, sz] = [P.x, P.z, FWD.x, FWD.z]
    const see = (
      x: number,
      z: number,
      r: number,
      l: number,
      speed: number,
      flags: number,
      who: Vehicle | null = null
    ) => {
      const [dx, dz] = [x - px, z - pz]
      if (dx * dx + dz * dz > (reach + l) ** 2) return
      const f = dx * sx + dz * sz
      if (f < 0) return
      this.sample(c, c.s + f, S, FWD)
      const side = (z - S.z) * FWD.x - (x - S.x) * FWD.z
      if (Math.abs(side) >= 6) return
      SEEN.push(f, side, r, l, speed, flags)
      WHO.push(who)
    }
    for (const v of this.g.fleet.all) {
      if (v === me) continue
      const q = v.position
      if (Math.abs(q.x - px) > reach + 6 || Math.abs(q.z - pz) > reach + 6) continue
      if (Math.abs(q.y - P.y) > 4) continue
      // Whoever is behind has to look out for themselves.
      if ((q.x - c.x) * Math.sin(c.heading) + (q.z - c.z) * Math.cos(c.heading) < 0) continue
      const turn = v.heading - c.heading
      const [along, over] = [Math.cos(turn), Math.abs(Math.sin(turn))]
      const { size } = v.spec
      see(
        q.x,
        q.z,
        size.x * 0.5 + (size.z - size.x) * 0.5 * over,
        size.z * 0.5 - (size.z - size.x) * 0.5 * over,
        v.speed * along,
        // The one that was made first goes first when two wait for each other.
        Math.abs(v.speed) < 1.2 &&
          v.mode === 'rail' &&
          (first ||
            (bold ? v.seed > me.seed || c.blocked > 22 : along < 0.93 && v.seed > me.seed)) &&
          // They squeeze past only where they fit. After a long wait nobody can see a way out, so they push through.
          (time < c.pushes || !meets(c, v, 1) || meets(c, v, 0))
          ? CROSSING
          : 0,
        v
      )
    }
    // Nobody on the road minds a player who flies over it or stands on a roof.
    const level = Math.abs(player.pos.y - P.y) < 4
    // The player shoots across or comes head-on: brake and dodge.
    const mine = player.inVehicle && level ? player.vehicle : null
    if (mine && time > c.dodge && c.speed > 1) {
      const [vx, vz] = [mine.position.x - px, mine.position.z - pz]
      const f = vx * sx + vz * sz
      const side = vz * sx - vx * sz
      const h = mine.heading
      const s = mine.speed
      const closing = c.speed - s * (Math.sin(h) * sx + Math.cos(h) * sz)
      const slide = s * (Math.cos(h) * sx - Math.sin(h) * sz)
      const when = (f - long / 2 - mine.spec.size.z / 2) / Math.max(1, closing)
      const clear = (wide + mine.spec.size.x) / 2 + 0.5
      if (
        f > 0 &&
        closing > 5 &&
        when < 1.4 &&
        Math.abs(side + slide * Math.max(0, when)) < clear
      ) {
        c.dodge = time + 1.1
        this.reckless.tell('swerve', closing / 26, c)
      }
    }
    // What stands right in front of the bumper, however the lane bends. Drivers brake for it whatever line they chose.
    let bumper = 99
    if (!player.inVehicle && level) {
      const [hs, hc] = [Math.sin(c.heading), Math.cos(c.heading)]
      // Someone who walks is seen where they are and where two more steps take them.
      const steps = player.speed < 0.5 ? 1 : 3
      for (let step = 0; step < steps; step++) {
        const x = player.pos.x + (step ? player.vel.x * step * 0.45 : 0)
        const z = player.pos.z + (step ? player.vel.z * step * 0.45 : 0)
        see(x, z, 0.5, 0.5, 0, LIVING)
        const ahead = (x - c.x) * hs + (z - c.z) * hc - long / 2
        const beside = Math.abs((x - c.x) * hc - (z - c.z) * hs) - wide / 2
        if (ahead < -0.6 || ahead > 2.5 + c.speed * 1.3 || beside > 0.7) continue
        // Creeping still lets the driver steer round someone who will not move.
        const gap = ahead - 0.6
        bumper = Math.min(bumper, gap < 0.3 ? 0 : Math.max(1.3, Math.sqrt(9 * gap)))
      }
    }
    // Drivers stop short of the camera too, so nobody parks across your view.
    const eye = this.g.view.camera.position
    if (!player.inVehicle && eye.distanceToSquared(player.pos) < 60)
      see(eye.x, eye.z, 0.7, 0.7, 0, 0)
    const [hs, hc] = [Math.sin(c.heading), Math.cos(c.heading)]
    for (const n of crowd.all) {
      if (Math.abs(n.pos.x - px) > reach || Math.abs(n.pos.z - pz) > reach) continue
      if (!n.alive || Math.abs(n.pos.y - P.y) > 3) continue
      see(n.pos.x, n.pos.z, 0.35, 0.35, 0, LIVING)
      // Drivers stop for whoever is in front of them, and slow down for whoever is about to be.
      for (let t = 0; t < (n.speed > 0.4 && c.speed > 1.5 ? 0.9 : 0.1); t += 0.4) {
        const x = n.pos.x + Math.sin(n.heading) * n.speed * t - c.x
        const z = n.pos.z + Math.cos(n.heading) * n.speed * t - c.z
        const ahead = x * hs + z * hc - long / 2 - c.speed * t * 0.5
        if (ahead < -0.4 || ahead > 1 + c.speed * 1.2) continue
        if (Math.abs(x * hc - z * hs) - wide / 2 > (t ? 0.1 : 0.24)) continue
        const slow = Math.max(1.4, Math.sqrt(8 * Math.max(0, ahead - 0.4)))
        bumper = Math.min(bumper, ahead < 0.45 && !t ? 0 : slow)
      }
    }
    const { blockers } = this
    for (let i = 0; i < blockers.length; i += 3)
      if (Math.abs(blockers[i] - px) < reach && Math.abs(blockers[i + 1] - pz) < reach)
        see(blockers[i], blockers[i + 1], blockers[i + 2], blockers[i + 2], 0, 0)
    for (const a of animals.all) {
      const { x, z } = a.position
      if (Math.abs(x - px) > reach || Math.abs(z - pz) > reach) continue
      if (a.radius < 0.5) {
        see(x, z, a.radius, a.radius, 0, LIVING)
        continue
      }
      // A cow is longer than it is wide, so drivers look at its head and its rump.
      for (const k of [-0.75, 0.75]) {
        const ax = x + Math.sin(a.heading) * a.radius * k
        const az = z + Math.cos(a.heading) * a.radius * k
        // Whoever has waited long enough brushes past its tail.
        const wary = time < c.grazes ? 0.05 : a.radius * 0.6
        const ahead = (ax - c.x) * hs + (az - c.z) * hc - long / 2
        // Already beside it, they roll on. In front of it, they stop.
        if (ahead < 0) continue
        see(ax, az, wary, wary, 0, LIVING)
        const beside = Math.abs((ax - c.x) * hc - (az - c.z) * hs) - wide / 2
        if (ahead > 1 + c.speed * 1.2 || beside > wary) continue
        const gap = ahead - wary - 0.3
        bumper = Math.min(bumper, gap < 0.1 ? 0 : Math.max(1.2, Math.sqrt(8 * gap)))
      }
    }

    for (const o of this.g.street.carts) see(o.at.x, o.at.z, 0.6, 1.2, 0, 0)

    const two = TWO.has(me.kind)
    // The longer they wait, the tighter the gaps they try.
    const pad = Math.max(0.06, (two ? 0.2 : 0.3) - c.blocked * 0.04)
    const stopped = time < c.halt
    const dodging = time < c.dodge
    const lines =
      LINES[
        two ? 'bike' : RICKSHAWS.has(me.kind) ? 'auto' : me.spec.class === 'heavy' ? 'heavy' : 'car'
      ]
    let best = -1e9
    let to = c.shiftTo
    let limit = 0
    // What still stands in front of where the vehicle is now, before a swerve has moved it clear.
    let here = 99
    for (let i = 0; i < SEEN.length; i += 6) {
      if (Math.abs(SEEN[i + 1] - c.shift) > wide / 2 + SEEN[i + 2] + 0.05) continue
      if (SEEN[i + 5] & CROSSING && (first || bold || c.blocked > 2)) continue
      const raw = SEEN[i] - long / 2 - SEEN[i + 3]
      const their = SEEN[i + 4]
      if (SEEN[i + 5] & LIVING && Math.abs(SEEN[i + 1] - c.shift) > wide / 2 + BRUSH)
        here = Math.min(here, CREEP)
      else if (raw < 0.3) here = Math.min(here, their > 0.5 ? their * 0.7 : 0)
      else here = Math.min(here, Math.max(1.3, Math.sqrt(Math.max(0, their) ** 2 + 6.4 * raw)))
    }
    // The last choice is to stay on the present line, which needs no gap in the mirrors.
    const round = c.barred && c.blocked > 1.5
    const most = round ? AROUND.length : 0
    for (let n = -most; n <= lines.length; n++) {
      const stay = n === lines.length
      const raw = stay ? c.shiftTo : n < 0 ? AROUND[n + most] : lines[n]
      const k = raw + (raw || stay ? 0 : c.habit)
      const place = Math.max(Math.abs(c.off[0] + k) - c.half[0], Math.abs(c.off[1] + k) - c.half[1])
      if (raw && !stay && place > (round ? 1.3 : 0.3) - wide / 2) continue
      if (n < 0 && this.walled(c, k)) continue
      // Over the middle of a two-way road, or against it, you meet people head-on.
      const across = c.off[0] < 0 && c.off[0] + k + wide / 2 > 0.25
      let v = 99
      let shut = false
      for (let i = 0; i < SEEN.length; i += 6) {
        const f = SEEN[i]
        const r = SEEN[i + 2]
        const l = SEEN[i + 3]
        const their = SEEN[i + 4]
        const flags = SEEN[i + 5]
        if (Math.abs(SEEN[i + 1] - k) > wide / 2 + r + pad) continue
        if (flags & CROSSING && (first || bold || c.blocked > 2)) continue
        const gap = Math.max(0, f - long / 2 - l - (two ? 0.7 : 1.3))
        // Past someone at the edge of the lane they creep, and do not wait.
        if (flags & LIVING && Math.abs(SEEN[i + 1] - k) > wide / 2 + BRUSH)
          v = Math.min(v, Math.max(CREEP, Math.sqrt(6.4 * gap)))
        else if (their < -0.8) {
          // Both use up the gap. Nobody pulls out when it will close within three seconds.
          const closing = Math.max(0, c.speed) + 1.5 - their
          if (across && raw && !stay && gap < closing * 3) shut = true
          v = Math.min(v, Math.sqrt((6.4 * gap * (Math.max(0, c.speed) + 1)) / closing))
        } else v = Math.min(v, Math.sqrt(Math.max(0, their) ** 2 + 6.4 * gap))
      }
      if (shut) continue
      const score =
        Math.min(v, c.cruise) -
        Math.abs(k - c.habit) * 0.45 -
        (across && raw ? 0.9 : 0) -
        (time < c.yields && k > -0.5 ? 1.2 : 0) -
        (Math.abs(k - c.shiftTo) < 0.05 ? 0 : 0.7)
      if (score <= best) continue
      if (Math.abs(k - c.shiftTo) > 0.3 && !this.gapAt(c, k)) continue
      best = score
      to = k
      limit = v
    }
    limit = Math.min(limit, here, bumper, this.room(c))
    if (dodging) limit *= 0.45
    if (stopped || dodging) to = Math.max(-c.half[1] - c.off[1] + wide / 2, -1.5)
    c.shiftTo = to
    c.limit = limit
    c.after = limit < 1 && !stopped ? this.holder(c) : null
    if (limit < 1 && !stopped) {
      c.blocked += c.thinkAt - time
      if (c.blocked > RING) this.untie(c)
      if (c.blocked > 1.2 && Math.random() < 0.05) this.honk(c)
      if (c.barred && c.blocked > 2 && time > c.backs + 2.5) {
        // Hoot, roll back, and try the ways round. Whoever still finds none turns back.
        if (c.backs && this.turnBack(c, true)) return
        c.backs = time + 1.8
        this.honk(c)
      }
      if (c.blocked > 9 && this.turnBack(c, c.blocked > 25)) return
    } else {
      c.blocked = Math.max(0, c.blocked - 0.3)
      // Indian drivers hoot to say they are there, most of all when they pass someone.
      if (Math.random() < (limit < c.cruise ? 0.012 : 0.001)) this.honk(c)
    }
  }

  /** The vehicle that holds a driver up: the first one the bumper would reach, or else the closest one in the lane. */
  private holder(c: Car) {
    let best: Vehicle | null = null
    let near = 3
    for (const v of this.g.fleet.all) {
      if (v === c.v || v.position.distanceToSquared(c.v.position) > 150) continue
      for (let on = 0; on < near; on += 0.5)
        if (meets(c, v, on)) {
          near = on
          best = v
        }
    }
    if (best) return best
    let gap = 1e9
    for (let i = 0; i < WHO.length; i++) {
      const raw = SEEN[i * 6] - SEEN[i * 6 + 3]
      if (
        !WHO[i] ||
        raw > gap ||
        Math.abs(SEEN[i * 6 + 1] - c.shift) > c.v.spec.size.x / 2 + SEEN[i * 6 + 2] + 0.3
      )
        continue
      gap = raw
      best = WHO[i]
    }
    return best
  }

  /**
   * Follows who waits for whom. In a ring nobody would ever move, so the driver who was made first goes. Whoever stands
   * at the kerb at the head of a queue drives on.
   */
  private untie(c: Car) {
    const { time } = this.g
    let lead = c
    let at: Car | undefined = c
    for (let i = 0; i < 14; i++) {
      at = at.after ? this.waits.get(at.after) : undefined
      if (!at) return
      if (time < at.halt) {
        at.halt = Math.min(at.halt, time + 1)
        at.stopAt = time + 20
        return
      }
      if (at === c) {
        if (lead !== c) return
        c.first = time + 4
        // No room to go first: they squeeze through.
        if (c.blocked > RING * 2.5) c.pushes = time + 4
        return
      }
      if (at.v.seed < lead.v.seed) lead = at
    }
  }

  /** Seconds that a driver in traffic has waited for whatever is in the way. */
  patience(v: Vehicle) {
    return this.waits.get(v)?.blocked ?? 0
  }

  /** Someone is right in front of the bumper, so the driver stops at once. */
  brake(v: Vehicle) {
    const c = this.waits.get(v)
    if (!c) return
    c.speed = Math.min(c.speed, 1.2)
    c.limit = 0
    c.thinkAt = Math.max(c.thinkAt, this.g.time + 0.25)
  }

  /** Fastest speed that still stops short of every body in the way the vehicle really points, whatever its lane says. */
  private room(c: Car) {
    const pushes = this.g.time < c.pushes
    let most = 99
    for (const v of this.g.fleet.all) {
      if (v === c.v || v.position.distanceToSquared(c.v.position) > 200) continue
      if (Math.abs(v.position.y - c.y) > 3 || (pushes && v.mode === 'rail')) continue
      if (meets(c, v, 0)) {
        // Touching already: whoever has the other in front waits, and the other rolls clear.
        const [dx, dz] = [v.position.x - c.x, v.position.z - c.z]
        const front = dx * Math.sin(c.heading) + dz * Math.cos(c.heading)
        const back = -dx * Math.sin(v.heading) - dz * Math.cos(v.heading)
        if (front > 0.4 && (back <= 0.4 || v.seed < c.v.seed)) return 0
        continue
      }
      const reach = 0.8 + c.speed * 0.25 + (c.speed * c.speed) / 10
      for (let on = 0.4; on < reach; on += 0.7) {
        const now = meets(c, v, on)
        const then = meets(c, v, on, on / Math.max(1.5, c.speed))
        const moves = Math.abs(v.speed) > 0.8 && v.mode === 'rail'
        // Whoever is in the way now but drives on will be gone.
        if (!then && (!now || moves)) continue
        // Two that would meet do not both wait. The one made first goes, unless the other is there already.
        if (!now && moves && v.seed > c.v.seed) break
        most = Math.min(most, on < 0.5 ? 0 : Math.sqrt(8 * (on - 0.4)))
        break
      }
    }
    return most
  }

  /** Whether a vehicle that will not move stands close in front, or one that waits for such a vehicle itself. */
  private bars(c: Car) {
    const [s, k] = [Math.sin(c.heading), Math.cos(c.heading)]
    for (const v of this.g.fleet.all) {
      if (v === c.v || Math.abs(v.speed) > 0.5) continue
      const [dx, dz] = [v.position.x - c.x, v.position.z - c.z]
      const ahead = dx * s + dz * k - (c.v.spec.size.z + v.spec.size.z) / 2
      if (ahead < -v.spec.size.z || ahead > 4.5 || dx * s + dz * k < 0) continue
      if (Math.abs(dx * k - dz * s) > (c.v.spec.size.x + v.spec.size.z) / 2 + 1) continue
      if (v.mode !== 'rail' || this.waits.get(v)?.barred) return true
    }
    for (const a of this.g.animals.all) {
      if (a.radius < 0.5 || a.speed > 0.5) continue
      const [dx, dz] = [a.position.x - c.x, a.position.z - c.z]
      const ahead = dx * s + dz * k - c.v.spec.size.z / 2 - a.radius
      if (ahead < -1 || ahead > 3) continue
      if (Math.abs(dx * k - dz * s) < c.v.spec.size.x / 2 + a.radius) return true
    }
    return false
  }
  private readonly waits = new WeakMap<Vehicle, Car>()

  /** Whether a line beside the lane runs into a house within the next few metres. */
  private walled(c: Car, shift: number) {
    for (const on of [2, 5, 8]) {
      this.sample(c, c.s + on, S, B)
      if (this.g.occupancy.blocked(S.x - B.z * shift, S.z + B.x * shift)) return true
    }
    return false
  }

  /** Whether a vehicle or the hero stands right behind. */
  private behind(c: Car) {
    const { player, fleet } = this.g
    for (const v of fleet.all) if (v !== c.v && meets(c, v, -0.6) && !meets(c, v, 0)) return true
    const [dx, dz] = [player.pos.x - c.x, player.pos.z - c.z]
    const back = -(dx * Math.sin(c.heading) + dz * Math.cos(c.heading)) - c.v.spec.size.z / 2
    return !player.inVehicle && back > -0.5 && back < 1.5 && Math.hypot(dx, dz) < c.v.spec.size.z
  }

  /** Turns round in the street, when it is wide enough and not one-way. */
  private turnBack(c: Car, anyway = false) {
    const { world: w } = this.g
    if (
      c.v.spec.class === 'heavy' ||
      (w.edgeFlags[c.edge] & 1 && !c.barred) ||
      (w.edgeWidth[c.edge] < 5 && !anyway)
    )
      return false
    if ((!canEnter(w, c.edge, c.node) && !c.barred) || !(anyway || this.gapAt(c, 2.4))) return false
    const old = c.path
    c.path = []
    this.lay(c, c.edge, c.node)
    const long = this.pathLength(c)
    const { s: at, d: best } = this.closest(c, 0, long, c.x, c.z)
    if (best > 9 || (at > long - 4 && !c.barred) || c.path.length < 6) {
      c.path = old
      return false
    }
    c.s = Math.min(at, long - 1)
    c.node = other(w, c.edge, c.node)
    c.backs = 0
    c.barred = false
    c.blocked = c.shift = c.shiftTo = 0
    // Nobody turns round on the spot without brushing past the ones beside them.
    c.pushes = this.g.time + 5
    c.wrong = false
    return true
  }

  /** What the driver does about it: a long hoot, flashing lights, and sometimes a chase. */
  private react(f: Fright) {
    const { car: c, how, kind } = f
    if (!c?.crew.length || c.v.mode !== 'rail') return
    const { time } = this.g
    if (Math.random() < 0.35 + how) {
      c.flash = time + 1.1
      this.hoot(c, how)
    }
    const small = c.v.spec.class !== 'heavy'
    if (small && kind !== 'pass' && how > 0.35 && Math.random() < 0.16) {
      c.angry = time + 14 + Math.random() * 8
      const p = this.g.player.pos
      const back = Math.sin(c.heading) * (p.x - c.x) + Math.cos(c.heading) * (p.z - c.z) < 0
      if (back) this.turnBack(c)
    }
  }

  /** Someone who chases the player hoots all the way, and gets out to argue when they catch up. */
  private pursue(c: Car, d: number) {
    const { time, player, police } = this.g
    c.flash = time + 0.3
    if (Math.random() < 0.02) this.hoot(c, 0.4)
    if (d > 9 || player.speed > 2.5 || police.stars) return false
    c.v.mode = 'rest'
    c.v.engineOn = false
    this.abandon(c, false, true)
    return true
  }

  /** Drivers who got out after a crash to have a word with you, and until when. */
  private readonly rows: { c: Car; n: Npc; until: number; back: boolean }[] = []

  /** The driver of a car you ran into climbs out to look at the damage and to tell you what they think of it. */
  private complain(c: Car) {
    const { time } = this.g
    const n = this.g.owners.alight(c.riders[0], c.v, 0)
    n.mood = 'scripted'
    c.riders.length = 0
    c.hollow = true
    c.v.engineOn = false
    const until = time + 8 + Math.random() * 5
    c.halt = until + 20
    c.stopAt = c.halt + 30
    this.rows.push({ c, n, until, back: false })
    this.g.later(1.4, () => {
      if (n.gone || n.mood !== 'scripted') return
      n.person.play('argue', { loop: true, upper: true })
      this.g.talk.react(n, 'rammed', { loud: 1.5 }) || this.g.talk.cry(n, 'gasp')
    })
  }

  /** Runs those talks, until everybody is back at the wheel or has better things to do. */
  private rowsOn(dt: number) {
    const { player, time, crowd } = this.g
    for (let i = this.rows.length - 1; i >= 0; i--) {
      const row = this.rows[i]
      const { c, n } = row
      const mine = this.cars.includes(c) && c.v.mode === 'rail'
      if (!mine || n.gone || !n.alive || n.downFor > 0 || n.mood !== 'scripted') {
        this.rows.splice(i, 1)
        n.person.stop('argue')
        // Without a driver the car stays where it is. Whoever takes it has the owner after them.
        if (mine) c.v.mode = 'rest'
        if (n.mood !== 'scripted') continue
        n.mood = 'calm'
        if (player.vehicle === c.v) n.setMood('hunt')
        else crowd.stroll(n)
        continue
      }
      if (n.act) continue
      const far = n.pos.distanceTo(player.pos)
      if (!row.back && time < row.until && far < 16) {
        // A few steps closer, but not into your arms.
        if (far > 2.6 && n.pos.distanceTo(c.v.position) < 4.5)
          n.moveTo(player.pos.x, player.pos.z, 1.5, dt)
        else {
          n.halt(dt)
          n.face(player.pos.x, player.pos.z, dt)
        }
        n.person.glance(player.pos)
        continue
      }
      if (!row.back) {
        row.back = true
        row.until = time + 9
        n.person.stop('argue')
        n.person.glance(null)
      }
      const door = P.copy(c.v.spec.seats[0].door).applyQuaternion(c.v.quaternion).add(c.v.position)
      if (n.moveTo(door.x, door.z, 1.8, dt) > 0.7 && time < row.until) continue
      crowd.drop(n)
      c.hollow = false
      c.v.engineOn = true
      c.halt = time + 1.2
      this.rows.splice(i, 1)
    }
  }

  /** Seconds the player has stood behind other traffic. */
  private waited = 0

  /**
   * Nobody likes a queue in a game. Once the player has waited a moment, those ahead cut their stops short, keep left,
   * and squeeze out of whatever knot they are in. A hoot counts as two more seconds.
   */
  private relieve(dt: number) {
    const { player, time } = this.g
    const v = player.inVehicle ? player.vehicle : null
    if (!v || v.spec.class === 'boat' || v.spec.class === 'air' || Math.abs(v.speed) > 2.5) {
      this.waited = Math.max(0, this.waited - dt * 2)
      return
    }
    this.waited += dt
    if (this.waited < 2.5) return
    this.waited = 2
    const [s, k] = [Math.sin(v.heading), Math.cos(v.heading)]
    for (const c of this.cars) {
      // Nobody sits in it to drive on.
      if (c.hollow) continue
      const [dx, dz] = [c.v.position.x - v.position.x, c.v.position.z - v.position.z]
      const f = dx * s + dz * k
      if (f < -2 || f > 60 || Math.abs(dx * k - dz * s) > 7) continue
      c.halt = Math.min(c.halt, time)
      c.stopAt = Math.max(c.stopAt, time + 30)
      c.bold = Math.max(c.bold, time + 3)
      if (c.blocked > 1) c.blocked += 0.7
      if (Math.cos(c.heading - v.heading) > 0.4) c.yields = time + 3
    }
  }

  /** Someone hoots: vehicles just ahead of them keep left and hurry up. */
  hooted(by: Vehicle) {
    if (by === this.g.player.vehicle) this.waited += 2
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

  /** Hoots once or in a short pattern. The street never plays more than a few at a time. */
  private honk(c: Car) {
    const { time, player } = this.g
    if (time < this.hootAt || c.v.position.distanceToSquared(player.pos) > 10000) return
    // The street hoots all day, but in turns.
    this.hootAt = time + 1.6 + Math.random() * 2.4
    this.g.riding.mood.hears(c.v.position)
    // Whoever waits long enough stops being polite.
    const mood = c.blocked > 7 ? 'angry' : c.blocked > 3 || Math.random() < 0.12 ? 'long' : 'tap'
    honk(this.g, c.v, mood, 0.5)
  }
  private hootAt = 0

  /** Leans on the horn. */
  private rageAt = 0
  private hoot(c: Car, how: number) {
    // One angry driver at a time is enough to make the point.
    if (this.g.time < this.rageAt) return
    this.rageAt = this.g.time + 2.2
    honk(this.g, c.v, 'angry', 0.75 + how * 0.25)
  }

  /** Runs before each fixed physics step. */
  step(h: number) {
    const { time, player } = this.g
    for (const c of this.cars) {
      if (c.v.mode !== 'rail') continue
      if (time > c.thinkAt && time >= c.backs) this.think(c)
      const hurry = time < c.scared || time < c.angry ? 1.7 : time < c.yields ? 1.25 : 1
      // Close to you every step counts. Further off a look now and then will do.
      const room = c.v.position.distanceToSquared(player.pos) < 8100 ? this.room(c) : 99
      if (time < c.backs) {
        // Rolls back in a straight line.
        c.speed += ((this.behind(c) ? 0 : -1.9) - c.speed) * Math.min(1, h * 5)
        this.steer(c, h)
        continue
      }
      if (c.speed < 0) c.speed = Math.min(0, c.speed + h * 6)
      const want =
        time < c.halt ? 0 : Math.min(c.cruise * hurry, c.limit, room, this.bend(c) * hurry)
      const rate =
        want < c.speed ? (time < c.halt ? 3 : 7) : (TWO.has(c.v.kind) ? 2.6 : 1.9) * hurry
      c.speed += THREE.MathUtils.clamp(want - c.speed, -rate * h, rate * h)
      c.v.braking = want < c.speed - 0.4
      this.steer(c, h)
      if (c.speed > 0.2 && room < 99) this.edge(c, h)
    }
  }

  /** Whoever rolls along with another vehicle at the bumper edges aside, so the two pass each other with a hand's breadth. */
  private edge(c: Car, h: number) {
    const [s, k] = [Math.sin(c.heading), Math.cos(c.heading)]
    for (const v of this.g.fleet.all) {
      if (v === c.v || v.position.distanceToSquared(c.v.position) > 110) continue
      if (Math.abs(v.position.y - c.y) > 3 || !(meets(c, v, 0) || meets(c, v, 1))) continue
      const left = (v.position.x - c.x) * k - (v.position.z - c.z) * s > 0 ? 1 : -1
      const go = left * EDGE * h
      const out = left * (c.v.spec.size.x / 2 + 0.1)
      const [x, z] = [c.x - k * go, c.z + s * go]
      if (this.g.occupancy.blocked(x - k * out, z + s * out)) return
      c.x = x
      c.z = z
      c.shift += go
      return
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
    this.made = 0
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]
      const d = c.v.position.distanceTo(player.pos)
      if (c.v.mode !== 'rail') {
        if (!c.hitAt && player.inVehicle && d < 9)
          this.reckless.tell('bump', 0.3 + player.speed / 25, c)
        // Knocked off its lane. The driver brakes, recovers, and drives on if the vehicle still can.
        if (!c.hitAt) {
          c.hitAt = time
          // The whole street turns round, and the driver looks for whoever did it.
          this.g.crowd.draw(c.v.position, 18, 4)
          if (d < 25) {
            c.riders[0]?.glance(player.pos)
            this.g.later(1, () => this.hoot(c, 0.8))
          }
        }
        c.v.input.throttle = 0
        c.v.input.handbrake = true
        const since = time - c.hitAt
        if (c.riders.length && since > 0.05) {
          if (c.v.fallen) this.spill(c)
          else if (c.v.health < 0.3 || c.v.dead) this.abandon(c, true)
          else if (since > 1.5 && Math.abs(c.v.speed) < 0.5) {
            const near = d < 14 && this.g.police.stars === 0
            const temper = hash(i, Math.floor(c.hitAt))
            if (near && temper < 0.25) this.abandon(c, false, true)
            else if (near && temper < 0.85 && c.riders.length === 1 && this.rejoin(c))
              this.complain(c)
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
        if (time > c.stopAt) this.pullOver(c)
        const night = this.g.night > 0.35
        c.v.lights = time < c.flash ? Math.floor(time * 7) % 2 === 0 : night
        if (time < c.angry && this.pursue(c, d)) {
          this.loose.add(c.v)
          this.cars.splice(i, 1)
          continue
        }
        while (c.s > 30 && c.path.length > 12) {
          const l = Math.hypot(c.path[3] - c.path[0], c.path[5] - c.path[2])
          if (c.s - l < 8) break
          c.path.splice(0, 3)
          c.s -= l
        }
        let ok = true
        for (let k = 0; k < 4 && ok && this.pathLength(c) - c.s < 45; k++) ok = this.extend(c)
        c.cruise +=
          (PACE[w.edgeClass[c.edge]] * (0.78 + hash(c.v.seed, 3) * 0.4) - c.cruise) *
          Math.min(1, dt)
        if (
          (!ok && this.pathLength(c) - c.s < 3) ||
          (c.blocked > 6 && d > 40 && !this.inView(c.v.position))
        ) {
          this.drop(i)
          continue
        }
      }
      if (d > 290 || (d > 230 && !this.inView(c.v.position))) {
        this.drop(i)
        continue
      }
      this.seatRiders(c, d)
      this.seat(c)
    }
    for (const v of this.loose) {
      // A mission's vehicle waits for you, however far you walk.
      if (v === player.vehicle || this.g.missions.needs(v)) {
        this.loose.delete(v)
        continue
      }
      const d = v.position.distanceTo(player.pos)
      if (d > 320 || (d > 130 && !this.inView(v.position))) {
        this.loose.delete(v)
        this.g.fleet.remove(v)
      }
    }
    this.reckless.update(this.cars)
    this.relieve(dt)
    this.rowsOn(dt)
    this.wail()
    if (!this.enabled) return
    this.berths.update(false)
    if (time > this.spawnAt && this.cars.length < this.target * this.density()) {
      this.spawnAt = time + 0.06
      this.spawn()
    }
    if (time > this.parkAt) {
      this.parkAt = time + 0.6
      this.park()
    }
  }

  /** Fills the streets at once, behind the loading screen. */
  populate() {
    // A retry in the middle of a race must not put traffic back on its closed road.
    if (!this.enabled) return
    this.hidden = true
    this.berths.update(true)
    const want = this.target * this.density()
    for (let i = 0; i < 150 && this.cars.length < want; i++) this.spawn()
    for (let i = 0; i < 8; i++) this.park()
    this.hidden = false
  }

  /** Follows the hour, the kind of place, and the junctions that choke in the rush. */
  private density() {
    const { x, z } = this.g.player.pos
    const cv = this.g.world.coverAt(x, z)
    const busy = cv === COVER.urban ? 1 : cv === COVER.suburb || cv === COVER.paved ? 0.8 : 0.5
    const hub = HUBS.some(([hx, hz, r]) => Math.hypot(x - hx, z - hz) < r) ? 1.3 : 1
    return busy * hub * rush(this.g.view.sky.hour) * this.share
  }

  /** Whether a junction lies close by, where a stop would hold up every street. */
  private crossing(c: Car) {
    const { world: w } = this.g
    for (const n of [w.edgeA[c.edge], w.edgeB[c.edge]])
      if (
        Math.hypot(w.nodes[n * 2] - c.x, w.nodes[n * 2 + 1] - c.z) < CLEAR &&
        w.edgesAt(n).filter(e => w.edgeWidth[e] >= 3.5).length > 2
      )
        return true
    return false
  }

  /** Autos and buses stop wherever someone waves, with no warning. */
  private pullOver(c: Car) {
    const { time } = this.g
    const { kind } = c.v
    const picks = RICKSHAWS.has(kind) || kind === 'bus' || kind === 'minibus' || kind === 'tempo'
    c.stopAt = time + (picks ? 25 + Math.random() * 60 : 60 + Math.random() * 160)
    if (!picks && Math.random() < 0.75) return
    // Not in the middle of a junction.
    if (this.bend(c) < 50 || c.blocked > 0.5 || this.crossing(c)) {
      c.stopAt = time + 2
      return
    }
    c.halt = time + 4 + Math.random() * 7
    c.v.indicator = -1
    this.g.later(c.halt - time, () => {
      c.v.indicator = 0
    })
    // A passenger climbs out and walks off.
    if (!RICKSHAWS.has(kind) || c.riders.length < 2) return
    this.g.later(2.5, () => {
      if (c.riders.length < 2 || c.v.mode !== 'rail' || c.speed > 0.5) return
      const p = c.riders.pop()
      c.crew.pop()
      if (p) this.g.crowd.stroll(this.g.owners.alight(p, c.v, Math.min(c.riders.length, 1)))
    })
  }

  private seat(c: Car) {
    const pack = c.riders.length > 2 && TWO.has(c.v.kind)
    c.riders.forEach((p, k) => {
      c.v.seatMatrix(Math.min(k, c.v.spec.seats.length - 1), M)
      M.decompose(p.root.position, p.root.quaternion, S)
      // Three on a bike squeeze together along the seat.
      if (pack) {
        const slide = k === 2 ? -0.2 : 0.09
        p.root.position.x += Math.sin(c.v.heading) * slide
        p.root.position.z += Math.cos(c.v.heading) * slide
      }
      if (!k) p.steering(c.v.steer, c.v.speed)
    })
  }

  private drop(i: number) {
    const c = this.cars[i]
    for (const p of c.riders) p.dispose()
    this.g.fleet.remove(c.v)
    this.cars.splice(i, 1)
  }

  /** Makes room for a procession or an accident in a street you cannot see. */
  makeRoom(x: number, z: number, radius: number) {
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const { position } = this.cars[i].v
      if (Math.hypot(position.x - x, position.z - z) < radius && !this.inView(position))
        this.drop(i)
    }
  }

  /** Throws riders off a bike that went down. */
  private spill(c: Car) {
    const v = c.v.body.linvel()
    for (const p of c.riders) {
      // The same body flies off from where it sat, so nobody pops.
      const [at, turn] = [p.root.position.clone(), p.root.quaternion.clone()]
      const n = this.g.crowd.add(new Npc(this.g, p.look, at.x, at.z, c.v.heading, p.seed, p))
      p.root.position.copy(at)
      p.root.quaternion.copy(turn)
      n.health -= 12
      const by = { spill: c.v.body.handle }
      n.fall(S.set(v.x, 0.3, v.z).multiplyScalar(12), 'spine', by, P.set(v.x, v.y, v.z))
    }
    c.riders.length = 0
  }

  /** Drivers near trouble put their foot down. */
  panic(at: THREE.Vector3, radius: number) {
    for (const c of this.cars)
      if (c.v.position.distanceTo(at) < radius) c.scared = this.g.time + 10 + Math.random() * 6
  }

  /** A bullet comes through the window. The driver bails out or slumps, and the vehicle is left where it stops. */
  wound(v: Vehicle, power: number) {
    const i = this.cars.findIndex(c => c.v === v)
    const c = this.cars[i]
    if (!c?.riders.length) return false
    c.scared = this.g.time + 12
    if (Math.random() > power / 45) return true
    const before = this.g.crowd.all.length
    this.abandon(c, true)
    const [driver] = this.g.crowd.all.slice(before)
    driver?.hurt(power * 1.6, 'player', S.set(0, 20, 0))
    this.cars.splice(i, 1)
    v.mode = 'rest'
    v.input.throttle = 0
    v.input.handbrake = true
    this.loose.add(v)
    return true
  }

  /** Hands over a parked vehicle that a street scene no longer needs. It goes once nobody sees it. */
  leave(v: Vehicle) {
    this.loose.add(v)
  }

  /** Turns a vehicle's occupants into people on the street. */
  private abandon(c: Car, scared = false, angry = false, keep = 0) {
    c.riders.forEach((p, k) => {
      if (k < keep) return
      const n = this.g.owners.alight(p, c.v, k)
      if (scared) n.setMood('flee')
      else if (angry && k === 0) {
        n.setMood('hunt')
        this.g.talk.react(n, 'rammed', { loud: 1.5 }) || this.g.talk.cry(n, 'gasp')
      } else {
        n.person.play('argue', { upper: true })
        n.setMood('calm')
      }
    })
    c.riders.length = 0
  }

  /** Sets off a car's alarm, which brings the street's eyes to it. */
  alarm(v: Vehicle) {
    if (v.spec.class !== 'car' || RICKSHAWS.has(v.kind) || hash(v.seed, 8) > 0.6) return
    this.alarms.set(v, this.g.time + 14)
  }
  private readonly alarms = new Map<Vehicle, number>()
  private wailAt = 0

  /** Hoots and blinks every vehicle whose alarm is on. */
  private wail() {
    const { time, sound, fleet, night } = this.g
    if (!this.alarms.size || time < this.wailAt) return
    this.wailAt = time + 0.42
    const beat = Math.floor(time / 0.42) % 2 === 0
    for (const [v, until] of this.alarms) {
      const over = time > until || v.dead || !fleet.all.has(v)
      v.indicator = over ? 0 : beat ? 1 : -1
      if (v !== this.g.player.vehicle) v.lights = !over && beat && night > 0
      if (over) this.alarms.delete(v)
      else if (beat) sound.play('horn', { at: v.position, gain: 0.7, rate: 1.18, own: v.seed })
    }
  }

  /**
   * Hands a vehicle to the player, turning out whoever was in it. The driver of a jacked vehicle stays in the seat
   * and is returned, for the player to pull out.
   */
  release(v: Vehicle, jacked: boolean) {
    let driver: Person | null = null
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
      if (jacked && had) {
        driver = c.riders[0]
        // Whoever has a stranger at the door stands on the brakes.
        v.mode = 'driven'
        v.input.throttle = v.input.steer = 0
        v.input.handbrake = true
      }
      this.abandon(c, true, false, driver ? 1 : 0)
      this.cars.splice(i, 1)
      if (jacked && had) {
        this.g.police.crime('carjack', v.position)
        if (driver)
          this.g.talk.cry(
            { key: driver, look: driver.look, seed: driver.seed, at: v.position },
            'scream'
          )
      }
    }
    this.loose.delete(v)
    return driver
  }

  /** Fills kerbside spaces near the player with parked vehicles. */
  private park() {
    const { player, streamer, fleet } = this.g
    for (const [k, v] of this.parked) {
      const d = v.position.distanceTo(player.pos)
      // What lies behind you makes room for what comes up ahead.
      if (d > 165 || (d > 95 && !this.inView(v.position))) {
        fleet.remove(v)
        this.parked.delete(k)
      }
    }
    let made = 0
    // The squares fill first, and only then the kerbs around them.
    for (const square of [true, false])
      for (const t of streamer.nearTiles()) {
        const a = t.parking
        for (let i = 0; i < a.length; i += PARK_STRIDE) {
          if (a[i + 4] > 2 !== square) continue
          if (this.parked.size >= this.parkedMax || made > 3) return
          const d = Math.hypot(a[i] - player.pos.x, a[i + 2] - player.pos.z)
          if (d > 145) continue
          const key = `${t.tx}:${t.tz}:${i}`
          if (this.parked.has(key) || this.taken.has(key)) continue
          P.set(a[i], a[i + 1] + 0.5, a[i + 2])
          // Far off, a new one is a few pixels. Closer, it would pop up before your eyes.
          const seen = this.inView(P)
          if (!this.hidden && (seen ? d < 105 : d > 90)) continue
          if (this.stands(P)) continue
          const r = hash(t.tx * 977 + i, t.tz, 5)
          const size = a[i + 4]
          const kind: VehicleKind =
            size === 0 || size === 3
              ? pick(KERB_TWO, r)
              : size === 2 || size === 4
                ? r < 0.22
                  ? 'erickshaw'
                  : 'auto'
                : pick(walled(P.x, P.z) ? KERB_OLD : KERB, r)
          const v = fleet.spawn(kind, a[i], a[i + 1] + 0.012, a[i + 2], a[i + 3], { mode: 'rest' })
          v.locked = true
          // A hard knock wakes the alarm. Whoever drives off with it hears crashes in their own way.
          v.onCrash = hit => {
            if (hit > 2.5 && this.parked.get(key) === v && !this.alarms.has(v)) this.alarm(v)
          }
          this.parked.set(key, v)
          made++
        }
      }
  }

  /** Whether a vehicle stands on a parking space already, such as the one you left there. */
  private stands(at: THREE.Vector3) {
    for (const v of this.g.fleet.all) {
      const { size } = v.spec
      const near = (size.x + size.z) / 4 + 2.2
      if (v.position.distanceToSquared(at) < near * near) return true
    }
    return false
  }

  /** Removes everything, for fast travel and restarts. */
  clear() {
    this.rows.length = 0
    while (this.cars.length) this.drop(0)
    for (const v of this.parked.values()) this.g.fleet.remove(v)
    this.parked.clear()
    this.berths.clear()
    for (const v of this.loose)
      if (v !== this.g.player.vehicle && !this.g.missions.needs(v)) this.g.fleet.remove(v)
    this.loose.clear()
  }
}
