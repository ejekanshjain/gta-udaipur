import * as THREE from 'three'
import type { Vehicle } from '../vehicles'
import { ROAD, type World } from '../world/data'
import type { Game } from './game'
import { honk } from './horns'
import { drivable, type Navigator, other, PACE } from './roads'

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = THREE.MathUtils.clamp
const V = new THREE.Vector3()

/** A place on a route: the middle of the road, its direction, half its width, and its everyday speed. */
export interface Spot {
  x: number
  z: number
  dx: number
  dz: number
  half: number
  pace: number
}
export const spot = (): Spot => ({ x: 0, z: 0, dx: 0, dz: 1, half: 3, pace: 10 })
const A = spot()
const B = spot()
const C = spot()
const FOUND = { s: 0, side: 0 }

/** The middle line of the roads between two places, measured in metres from the start. */
export class Route {
  /** x, z, metres from the start, half width, and pace for each point. */
  private readonly p: number[] = []

  get length() {
    return this.p.length ? this.p[this.p.length - 3] : 0
  }

  clear() {
    this.p.length = 0
  }

  private add(x: number, z: number, half: number, pace: number) {
    const { p } = this
    const n = p.length
    const l = n ? Math.hypot(x - p[n - 5], z - p[n - 4]) : 0
    if (n && l < 0.3) return
    p.push(x, z, n ? p[n - 3] + l : 0, half, pace)
  }

  /** Adds part of an edge, from s0 to s1 metres along it, in either direction. */
  private stretch(w: World, e: number, s0: number, s1: number) {
    const half = w.edgeWidth[e] / 2
    const pace = PACE[w.edgeClass[e]]
    const [from, to] = [w.edgeStart[e], w.edgeStart[e + 1] - 1]
    const put = (s: number) => {
      w.along(e, s, A)
      this.add(A.x, A.z, half, pace)
    }
    put(s0)
    const inner: number[] = []
    for (let i = from, s = 0; i < to; i++) {
      if (s > Math.min(s0, s1) && s < Math.max(s0, s1)) inner.push(i)
      s += Math.hypot(w.pts[i * 2 + 2] - w.pts[i * 2], w.pts[i * 2 + 3] - w.pts[i * 2 + 1])
    }
    if (s1 < s0) inner.reverse()
    for (const i of inner) this.add(w.pts[i * 2], w.pts[i * 2 + 1], half, pace)
    put(s1)
  }

  /** Finds the way by road. heading is where the vehicle faces, so it turns back only when it must. */
  plan(
    w: World,
    nav: Navigator,
    from: { x: number; z: number },
    heading: number,
    to: { x: number; z: number }
  ) {
    this.clear()
    const a = w.nearestRoad(from.x, from.z, 400, e => drivable(w, e))
    const b = w.nearestRoad(to.x, to.z, 400, e => drivable(w, e))
    if (!a || !b) return false
    if (a.edge === b.edge) {
      this.stretch(w, a.edge, a.s, b.s)
      return true
    }
    const ahead = Math.sin(heading) * a.dx + Math.cos(heading) * a.dz >= 0
    let n = ahead ? w.edgeB[a.edge] : w.edgeA[a.edge]
    const end = b.s < w.edgeLen[b.edge] / 2 ? w.edgeA[b.edge] : w.edgeB[b.edge]
    const path = nav.path(n, end) ?? nav.path(n, end, false)
    if (!path) return false
    if (path[0] === a.edge) {
      path.shift()
      n = other(w, a.edge, n)
    }
    this.stretch(w, a.edge, a.s, w.edgeB[a.edge] === n ? w.edgeLen[a.edge] : 0)
    for (const e of path) {
      const fwd = w.edgeA[e] === n
      const len = w.edgeLen[e]
      if (e === b.edge) {
        this.stretch(w, e, fwd ? 0 : len, b.s)
        return true
      }
      this.stretch(w, e, fwd ? 0 : len, fwd ? len : 0)
      n = other(w, e, n)
    }
    this.stretch(w, b.edge, w.edgeA[b.edge] === n ? 0 : w.edgeLen[b.edge], b.s)
    return true
  }

  /** Lays a fixed course by road through a list of places, such as a race track. */
  course(w: World, nav: Navigator, stops: readonly (readonly [x: number, z: number])[]) {
    this.clear()
    const start = nav.nodeNear(stops[0][0], stops[0][1])
    const edges: number[] = []
    let n = start
    for (const [x, z] of stops.slice(1)) {
      const end = nav.nodeNear(x, z)
      // A place on a side street would send the course there and straight back, so leave it out.
      for (const e of nav.path(n, end) ?? nav.path(n, end, false) ?? [])
        if (edges.at(-1) === e) edges.pop()
        else edges.push(e)
      n = end
    }
    n = start
    for (const e of edges) {
      const fwd = w.edgeA[e] === n
      this.stretch(w, e, fwd ? 0 : w.edgeLen[e], fwd ? w.edgeLen[e] : 0)
      n = other(w, e, n)
    }
  }

  /** Lays a smooth course through points on open ground, water, or in the air. */
  open(points: readonly (readonly [x: number, z: number])[], half: number, pace: number) {
    this.clear()
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)))
    const n = Math.ceil(curve.getLength() / 8)
    for (const q of curve.getSpacedPoints(n)) this.add(q.x, q.z, half, pace)
  }

  /** Reads the place s metres along. */
  at(s: number, out: Spot) {
    const { p } = this
    // A driver who is already there has a route of one point, or none, with no direction of its own.
    if (p.length < 10) {
      if (p.length) [out.x, out.z, , out.half, out.pace] = p
      return out
    }
    let lo = 0
    let hi = p.length / 5 - 2
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1
      if (p[m * 5 + 2] <= s) lo = m
      else hi = m - 1
    }
    const i = Math.max(0, lo) * 5
    const l = p[i + 7] - p[i + 2] || 1
    const t = clamp((s - p[i + 2]) / l, 0, 1)
    out.dx = (p[i + 5] - p[i]) / l
    out.dz = (p[i + 6] - p[i + 1]) / l
    out.x = p[i] + out.dx * l * t
    out.z = p[i + 1] + out.dz * l * t
    out.half = p[i + 8]
    out.pace = p[i + 9]
    return out
  }

  /** The first metres as flat x, z pairs, for the map. */
  line(to = this.length) {
    const out: number[] = []
    for (let i = 0; i < this.p.length && this.p[i + 2] <= to; i += 5)
      out.push(this.p[i], this.p[i + 1])
    // The end lies between two points on most courses. Without it the line stops at the bend before the finish.
    if (to < this.length) {
      this.at(to, A)
      out.push(A.x, A.z)
    }
    return new Float32Array(out)
  }

  /** The closest place between two distances. side is metres to the left of the middle. */
  find(x: number, z: number, from: number, to: number) {
    const { p } = this
    let best = 1e18
    FOUND.s = clamp(from, 0, this.length)
    FOUND.side = 0
    for (let i = 0; i + 9 < p.length; i += 5) {
      if (p[i + 7] < from) continue
      if (p[i + 2] > to) break
      const l = p[i + 7] - p[i + 2]
      const dx = (p[i + 5] - p[i]) / l
      const dz = (p[i + 6] - p[i + 1]) / l
      const [qx, qz] = [x - p[i], z - p[i + 1]]
      const t = clamp(qx * dx + qz * dz, 0, l)
      const d = (qx - dx * t) ** 2 + (qz - dz * t) ** 2
      if (d < best) {
        best = d
        FOUND.s = p[i + 2] + t
        FOUND.side = qx * dz - qz * dx
      }
    }
    return FOUND
  }

  /**
   * Top speed at s that still leaves room to brake for every bend ahead. grip and brake are in m/s². pace multiplies
   * the everyday speed of each road, and least is what the driver keeps up on any straight.
   */
  limit(s: number, speed: number, grip: number, brake: number, pace: number, least = 0) {
    const far = Math.min(this.length - s, (speed * speed) / (2 * brake) + 14)
    let v = 99
    for (let d = 0; d <= far; d += 2) {
      this.at(s + d - 5, B)
      this.at(s + d + 5, C)
      const bend = Math.abs(wrap(Math.atan2(C.dx, C.dz) - Math.atan2(B.dx, B.dz))) / 10
      const c = Math.min(Math.sqrt(grip / Math.max(bend, 1e-3)), Math.max(C.pace * pace, least))
      v = Math.min(v, Math.sqrt(c * c + 2 * brake * Math.max(0, d - 2)))
    }
    return v
  }
}

/** Places on the road to choose from, in shares of the lane offset and of the free half-width. */
const LINES = [1, 0, -1, 2, -2]

/**
 * Drives a vehicle by road, or over open water, towards a target.
 * Near the player it steers the real physics. Out of sight, or on rails, it follows the road exactly and can't get stuck.
 */
export class Driver {
  private route = new Route()
  /** True while the driver keeps to a course laid for it instead of finding its own way. */
  private fixed = false
  private planAt = 0
  private readonly goal = new THREE.Vector2(1e9, 0)
  private s = 0
  /** Metres left of the middle of the road. */
  private side = 0
  private lookAt = 0
  private room = 99
  private blocked = 0
  private still = 0
  private reverse = 0
  private fails = 0
  private swing = 1
  private sight = false
  /** How far the boat turns off the straight line, to clear the shore. */
  private bend = 0
  private hurt = 0
  /** Where the vehicle is while it follows the road exactly. */
  private readonly rail = { x: 0, z: 0, h: 0, speed: 0 }
  /** What is in the way: metres along the route, side, half width, half length, and speed along the route. */
  private readonly near: number[] = []
  /** Fraction of the vehicle's top speed the driver is willing to use. */
  nerve = 0.75
  /** How much faster than everyday traffic the driver goes. */
  pace = 1.6
  /** A hard speed limit in m/s. */
  cap = 99
  /** Stops this many metres short of the target. */
  gap = 0
  /** Drives straight at the target when it is near and in view, instead of keeping to the road. */
  ram = true
  /** Follows the road exactly unless something knocks it off. For races and people you tail. */
  rails = false
  arrived = false
  /** Sideways grip the driver trusts in bends, in m/s². Null keeps to what suits everyday driving. */
  grip: number | null = null

  constructor(
    private readonly g: Game,
    readonly v: Vehicle
  ) {
    v.mode = 'driven'
    v.engineOn = true
  }

  /** Keeps to a course from now on. Several drivers may share one. */
  follow(course: Route) {
    this.route = course
    this.fixed = true
    this.ram = false
    this.s = course.find(this.v.position.x, this.v.position.z, 0, 80).s
  }

  /** Metres covered along the route or course. */
  get done() {
    return this.s
  }

  /** Metres of road left to the target. */
  get left() {
    return Math.max(0, this.route.length - this.s)
  }

  private seen() {
    const { camera } = this.g.camera
    camera.getWorldDirection(V)
    const [dx, dz] = [this.v.position.x - camera.position.x, this.v.position.z - camera.position.z]
    const d = Math.hypot(dx, dz)
    return d < 12 || (d < 190 && (dx * V.x + dz * V.z) / d > 0.5)
  }

  /** Whether the streets here are solid enough to drive on. */
  private get firm() {
    const p = this.v.position
    const [tx, tz] = this.g.world.tileOf(p.x, p.z)
    return this.g.physics.hasStatic(`${tx}:${tz}`)
  }

  private replan(x: number, z: number) {
    const { g, v } = this
    if (this.fixed) return
    const moved = Math.hypot(x - this.goal.x, z - this.goal.y)
    if (g.time < this.planAt || (moved < 6 && this.route.length > 0)) return
    this.planAt = g.time + 1.6 + Math.random()
    this.goal.set(x, z)
    this.route.plan(g.world, g.nav, v.position, v.heading, { x, z })
    this.s = 0
  }

  /** Lists what stands or moves on the road ahead. */
  private scan(reach: number, x: number, z: number) {
    const { g, v, near, route, s } = this
    near.length = 0
    const p = v.position
    const put = (qx: number, qz: number, half: number, long: number, speed: number, h: number) => {
      if (Math.abs(qx - p.x) > reach || Math.abs(qz - p.z) > reach) return
      const f = route.find(qx, qz, s - 2, s + reach)
      if (f.s <= s + 0.5 || Math.abs(f.side) > 12) return
      route.at(f.s, A)
      const turn = Math.abs(Math.sin(h) * A.dz - Math.cos(h) * A.dx)
      near.push(
        f.s,
        f.side,
        half + turn * (long - half),
        long + turn * (half - long),
        speed * (Math.sin(h) * A.dx + Math.cos(h) * A.dz)
      )
    }
    for (const o of g.fleet.all) {
      if (o === v || Math.abs(o.position.y - p.y) > 4) continue
      if (this.ram && Math.hypot(o.position.x - x, o.position.z - z) < 2) continue
      put(o.position.x, o.position.z, o.spec.size.x / 2, o.spec.size.z / 2, o.speed, o.heading)
    }
    for (const n of g.crowd.all)
      if (n.alive && !g.seats.has(n)) put(n.pos.x, n.pos.z, 0.35, 0.35, n.speed, n.heading)
    for (const a of g.animals.all) put(a.position.x, a.position.z, a.radius, a.radius, 0, 0)
    if (!g.player.inVehicle && !this.ram) put(g.player.pos.x, g.player.pos.z, 0.4, 0.4, 0, 0)
  }

  /** Hoots at an animal that stands in the way, so it moves on. Without this a cow holds a lorry for good. */
  private shoo() {
    const { g, v } = this
    if (g.time < this.shooAt) return
    this.shooAt = g.time + 3
    const [s, c] = [Math.sin(v.heading), Math.cos(v.heading)]
    for (const a of g.animals.all) {
      const [dx, dz] = [a.position.x - v.position.x, a.position.z - v.position.z]
      const ahead = dx * s + dz * c
      if (ahead < 0 || ahead > 13 || Math.abs(dx * c - dz * s) > 3.5) continue
      honk(g, v, 'long', 0.8)
      g.fauna.startle(v.position, 34)
      return
    }
  }
  private shooAt = 0

  /** Picks the line through traffic that keeps the most speed. Sets side and room, a speed limit. */
  private weave(want: number, x: number, z: number) {
    const { v, near, route } = this
    const speed = Math.abs(v.speed)
    this.scan(14 + speed * 2.4, x, z)
    route.at(this.s + 6, A)
    const half = v.spec.size.x / 2
    const free = Math.max(0, A.half - half - 0.25)
    const lane = A.half > 2.4 ? clamp(A.half * 0.5, 0.8, 2.4) : 0
    // Racers squeeze past sooner.
    const bold = this.blocked > (this.fixed ? 0.6 : 4)
    let best = -1e9
    const old = this.side
    for (const k of LINES) {
      const side = clamp(Math.abs(k) === 2 ? Math.sign(k) * free : lane * k, -free, free)
      let limit = 99
      for (let i = 0; i < near.length; i += 5) {
        if (Math.abs(near[i + 1] - side) > half + near[i + 2] + (bold ? 0.05 : 0.4)) continue
        const gap = near[i] - this.s - near[i + 3] - v.spec.size.z / 2 - 1.2
        const their = near[i + 4]
        // Something that comes towards you eats up the gap as well.
        limit = Math.min(
          limit,
          their < -1
            ? Math.sqrt(6 * Math.max(0, gap - (gap * -their) / (speed - their + 1)))
            : Math.max(0, their) + Math.sqrt(8 * Math.max(0, gap))
        )
      }
      const score = Math.min(limit, want) - Math.abs(side - lane) * 0.5 - (side === old ? 0 : 0.6)
      if (score > best) {
        best = score
        this.side = side
        this.room = limit
      }
    }
    if (bold) this.room = Math.max(this.room, 3)
  }

  /** Bends a course over water away from the shore. Remembers its side, so it rounds islands. */
  private sail(want: number) {
    const { world: w } = this.g
    const p = this.v.position
    const far = 16 + Math.abs(this.v.speed) * 2.2
    const open = (a: number) => {
      for (let d = 5; d < far; ) {
        const room = -w.shoreAt(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d)
        if (room < 5) return d
        d += Math.max(4, room * 0.8)
      }
      return far
    }
    let best = -1
    let pick = 0
    for (let i = 0; i < 15; i++) {
      const turn = Math.ceil(i / 2) * 0.24 * (i % 2 ? 1 : -1)
      const score =
        open(want + turn) / far - Math.abs(turn) * 0.12 - Math.abs(turn - this.bend) * 0.1
      if (score > best + 1e-6) {
        best = score
        pick = turn
      }
    }
    this.bend = pick
  }

  /** Steers towards x, z. speed is how fast the target moves. */
  update(dt: number, x: number, z: number, speed = 0) {
    const { g, v } = this
    const i = v.input
    if (v.dead) {
      i.throttle = 0
      // A wreck beyond the loaded streets has no ground to lie on.
      if (!this.firm) v.body.sleep()
      return
    }
    // A knock leaves the driver stunned for a moment.
    const down = 'fallen' in v.sim && v.sim.fallen
    if ((v.dazed || down) && this.hurt <= 0) this.hurt = 1.4
    if (this.hurt > 0) {
      this.hurt -= dt
      i.throttle = 0
      if (this.hurt <= 0) {
        // Going through rest picks a fallen bike up.
        v.mode = 'rest'
        v.mode = 'driven'
      } else if (v.dazed || down) return
    }
    const railed = v.mode === 'rail'
    const p = railed ? this.rail : v.position
    const heading = railed ? this.rail.h : v.heading
    const boat = v.spec.class === 'boat'
    const direct = Math.hypot(x - p.x, z - p.z)
    this.arrived = direct < this.gap + 3 || (speed < 1 && this.route.length > 0 && this.left < 4)
    const look = g.time > this.lookAt
    if (look) {
      this.lookAt = g.time + 0.12
      this.sight = direct < 34 && g.clearView(v.position, V.set(x, v.position.y, z))
      if (!boat) this.switch(direct)
    }
    const hunt = this.ram && this.sight && v.mode !== 'rail'
    let want = v.spec.topSpeed * this.nerve
    let aim: number
    let reach: number
    if ((boat && !this.fixed) || hunt) {
      aim = Math.atan2(x - p.x, z - p.z)
      reach = direct
      if (boat) {
        if (look) this.sail(aim)
        aim += this.bend
      }
      want *= clamp(1.2 - Math.abs(wrap(aim - heading)) * 0.8, 0.25, 1)
    } else {
      this.replan(x, z)
      this.s = this.route.find(p.x, p.z, this.s - 4, this.s + 14 + Math.abs(v.speed)).s
      const grip = this.grip ?? (v.spec.class === 'heavy' ? 2.6 : 4.6)
      want = Math.min(
        want,
        this.route.limit(this.s, v.speed, grip, 5, this.pace, speed && speed + 5),
        speed + Math.sqrt(6 * Math.max(0, this.left - 3))
      )
      if (look) {
        this.weave(Math.min(want, this.cap), x, z)
        this.blocked = this.room < 1 ? this.blocked + 0.12 : Math.max(0, this.blocked - 0.03)
        if (this.blocked > 2.5 || this.fails > 1) this.shoo()
      }
      want = Math.min(want, this.room)
      this.route.at(this.s + 3.5 + Math.abs(v.speed) * 0.5, A)
      const [tx, tz] = [A.x + A.dz * this.side, A.z - A.dx * this.side]
      aim = Math.atan2(tx - p.x, tz - p.z)
      reach = Math.hypot(tx - p.x, tz - p.z)
    }
    want = Math.min(want, this.cap)
    if (direct < 45 && !this.rails)
      want = Math.min(want, Math.max(0, speed + (direct - this.gap) * 0.55))
    if (this.arrived && (this.gap || this.rails)) want = 0
    // Give a target that stopped some room, so nobody ends up pinned against a wall.
    if (this.gap > 5 && speed < 2 && direct < this.gap * 0.7) want = -3
    const a = wrap(aim - heading)
    if (v.mode === 'rail') this.glide(dt, want, a, reach)
    else this.steer(dt, want, a)
  }

  /** Moves between real physics and following the road exactly. */
  private switch(direct: number) {
    const { v } = this
    const from = v.position.distanceTo(this.g.player.pos)
    const seen = this.seen()
    if (v.mode === 'rail') {
      if (!this.rails && from < 80 && this.firm && this.fails < 3) v.mode = 'driven'
      else if (this.fails > 0 && direct > 30) this.fails = 0
      return
    }
    if (this.hurt > 0 || !this.route.length) return
    const f = this.route.find(v.position.x, v.position.z, this.s - 6, this.s + 20)
    const on = Math.abs(f.side) < 6
    const lost = !this.firm || (from > 100 && !seen) || (this.fails > 2 && !seen)
    if (lost && !on) {
      // Out of sight, so put it back on the road.
      this.route.at(f.s, A)
      v.place(A.x, this.g.surface(A.x, A.z), A.z, Math.atan2(A.dx, A.dz))
    }
    if (lost || (this.rails && on) || this.fails > 4) {
      Object.assign(this.rail, { x: v.position.x, z: v.position.z, h: v.heading, speed: v.speed })
      v.mode = 'rail'
    }
  }

  /** Follows the road like a car on rails, turning no tighter than it could. */
  private glide(dt: number, want: number, a: number, reach: number) {
    const { v, rail: r } = this
    // Nothing stops a vehicle on rails, so what it brushes against must not burn and blow up behind it.
    for (const o of this.g.fleet.all)
      if (o.health < 0.4 && o !== this.g.player.vehicle && !o.wrecked) {
        if (Math.hypot(o.position.x - r.x, o.position.z - r.z) > 9) continue
        o.health = 0.4
        o.burning = false
      }
    const pull = v.spec.class === 'heavy' ? 1.6 : 3.4
    v.braking = want < r.speed - 0.6
    r.speed = Math.max(0, r.speed + clamp(want - r.speed, -7 * dt, pull * dt))
    const tight = v.spec.class === 'bike' ? 2.6 : v.spec.size.z * 1.05
    const most = Math.min(r.speed / tight, 7 / Math.max(1, r.speed))
    r.h += clamp((2 * r.speed * Math.sin(a)) / Math.max(2, reach), -most, most) * dt
    r.x += Math.sin(r.h) * r.speed * dt
    r.z += Math.cos(r.h) * r.speed * dt
    v.moveTo(r.x, this.g.surface(r.x, r.z, v.position.y) + 0.012, r.z, r.h, r.speed)
  }

  /** Works the pedals and wheel, and backs out of dead ends. */
  private steer(dt: number, want: number, a: number) {
    const { v } = this
    const i = v.input
    // Steer right is positive, and heading grows to the left.
    i.steer = clamp(-a * (v.spec.class === 'bike' ? 3 : 2), -1, 1)
    i.throttle = clamp((want - v.speed) * 0.35, -1, 1)
    i.handbrake = (want < 0.2 && Math.abs(v.speed) < 2) || (Math.abs(a) > 1.1 && v.speed > 9)
    if (want < 0) {
      i.steer = 0
      this.still = 0
    } else if (this.reverse > 0) {
      this.reverse -= dt
      i.throttle = -0.8
      // After a few tries, back out at an angle instead of repeating the same move.
      i.steer = this.fails > 2 ? this.swing : -i.steer
      i.handbrake = false
    } else if (want > 1.2 && Math.abs(v.speed) < 0.8) {
      this.still += dt
      if (this.still > 1.5) {
        this.still = 0
        this.fails++
        this.reverse = 1.1 + Math.random() * 0.5 + Math.min(1.5, this.fails * 0.25)
        this.swing = Math.random() < 0.5 ? -1 : 1
      }
    } else {
      this.still = Math.max(0, this.still - dt)
      if (v.speed > 6) this.fails = 0
    }
  }
}

/** Whether an AI driver could start here: a street wide enough for a car. */
export const roomy = (w: World, e: number) => w.edgeClass[e] <= ROAD.street && w.edgeWidth[e] > 4.4
