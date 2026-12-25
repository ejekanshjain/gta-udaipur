/**
 * The test driver: plays the running game through real key and mouse events, the way a person would.
 * It drives along the game's own routes, walks round walls, boards, fights, and shoots. Loaded by tools/play.mjs.
 */
import * as THREE from 'three'
import { Driver, Route } from '../../src/game/driver'
import type { Game } from '../../src/game/game'
import type { Checkpoint } from '../../src/game/missions/script'
import { STORY } from '../../src/game/missions/story'
import type { Npc } from '../../src/game/npc'
import { drivable } from '../../src/game/roads'
import { store } from '../../src/game/store'
import { isGun } from '../../src/game/weapons/data'
import type { Vehicle } from '../../src/vehicles'

declare global {
  interface Window {
    game: Game
    T: {
      budget: number
      step: number
      before: (() => void) | null
      draw: boolean
      live: () => boolean
      hold: () => boolean
    }
  }
}

const g = window.game
const T = window.T
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = THREE.MathUtils.clamp
const CELL = 0.6

/** How well the driver plays. Lower values stand for a careful or clumsy person. */
export const skill = {
  /** Share of the top speed it dares. */
  nerve: 0.8,
  /** How much faster than traffic it drives. */
  pace: 1.7,
  /** Sideways grip it trusts on two wheels, in m/s². */
  grip: 4.2,
  /** The same on four wheels. Rivals in a race trust about 9. */
  hold: 5,
  /** How hard it brakes for a stop, in m/s². */
  brake: 4.5,
  /** Radians of aim error. */
  shake: 0.012,
  /** Seconds before it reacts to a new enemy. */
  react: 0.35
}

const down = new Set<string>()
export function key(code: string, on: boolean) {
  if (down.has(code) === on) return
  if (on) down.add(code)
  else down.delete(code)
  window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }))
}
const ups: { code: string; at: number }[] = []
/** Presses a key for a moment, at most once every half second. */
const tapped = new Map<string, number>()
export function tap(code: string, every = 0.5) {
  if (g.time < (tapped.get(code) ?? 0)) return
  tapped.set(code, g.time + every)
  key(code, true)
  ups.push({ code, at: g.time + 0.09 })
}
const mice = new Set<number>()
export function mouse(button: number, on: boolean) {
  if (mice.has(button) === on) return
  if (on) mice.add(button)
  else mice.delete(button)
  const canvas = document.getElementById('view')
  if (on) canvas?.dispatchEvent(new MouseEvent('mousedown', { button, bubbles: true }))
  else window.dispatchEvent(new MouseEvent('mouseup', { button }))
}
const clicks = { at: 0 }
export function click(every: number) {
  if (g.time > clicks.at) {
    clicks.at = g.time + every
    mouse(0, true)
  } else mouse(0, false)
}
export function letGo() {
  for (const c of [...down]) key(c, false)
  for (const b of [...mice]) mouse(b, false)
  unhand()
}

/** Turns the view with the mouse, no faster than a hand would. */
export function look(yaw: number, pitch: number, dt: number, rate = 9) {
  const { camera, settings } = g
  const k = (0.35 + settings.sensitivity * 1.3) * (camera.aim > 0.5 ? 0.6 : 1)
  const most = rate * dt
  const dx = clamp(wrap(camera.yaw - yaw), -most, most) * 0.6
  const dy = clamp(camera.pitch - pitch, -most, most) * 0.6
  window.dispatchEvent(
    new MouseEvent('mousemove', { movementX: dx / k / 0.0023, movementY: dy / k / 0.0023 })
  )
}

/** Presses A or D for part of the time, as a person does with a keyboard. */
let duty = 0
/** With analog on, vehicles are driven with a controller instead of the keyboard. */
export const pad = { analog: true }
const sticks = {
  connected: true,
  index: 0,
  mapping: 'standard',
  id: 'Xbox test controller',
  axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }))
}
const press = (i: number, value: number) =>
  Object.assign(sticks.buttons[i], { value, pressed: value > 0.4 })
navigator.getGamepads = () => (pad.analog ? [sticks as unknown as Gamepad] : [])
/** Lets go of the controller, so that it does not fight the keyboard on foot. */
function unhand() {
  sticks.axes[0] = 0
  press(5, 0)
  press(6, 0)
  press(7, 0)
}
function steer(want: number) {
  if (pad.analog) {
    const v = clamp(want, -1, 1)
    // The game ignores the first 16% of the stick.
    sticks.axes[0] = Math.abs(v) < 0.01 ? 0 : Math.sign(v) * (0.16 + Math.abs(v) * 0.84)
    return
  }
  duty += clamp(want, -1, 1)
  const right = duty > 0.5
  const left = duty < -0.5
  if (right) duty -= 1
  if (left) duty += 1
  key('KeyD', right)
  key('KeyA', left)
}
let gasDuty = 0
function pedal(want: number) {
  if (pad.analog) {
    press(7, clamp(want, 0, 1))
    press(6, clamp(-want, 0, 1))
    return
  }
  gasDuty += clamp(want, -1, 1)
  const go = gasDuty > 0.5
  const stop = gasDuty < -0.5
  if (go) gasDuty -= 1
  if (stop) gasDuty += 1
  key('KeyW', go)
  key('KeyS', stop)
}

// ---- Driving ----

let ai: { d: Driver; v: Vehicle; input: Vehicle['input'] } | null = null
/** Borrows the game's own driver for its view of the road, and turns what it wants into key presses. */
function wheel(v: Vehicle) {
  if (ai?.v === v) return ai
  const input = { throttle: 0, steer: 0, handbrake: false, boost: false } as Vehicle['input']
  const mode = v.mode
  const ghost = Object.create(v, {
    input: { value: input },
    // The driver may not take the vehicle over, only read it.
    mode: { get: () => 'driven', set: () => {} },
    place: { value: () => {} },
    engineOn: { get: () => v.engineOn, set: () => {} }
  }) as Vehicle
  const d = new Driver(g, ghost)
  v.mode = mode
  d.ram = false
  ai = { d, v, input }
  return ai
}

/** Vehicles the driver must not swerve round, such as the plane it wants to ram. */
export function drive(
  x: number,
  z: number,
  dt: number,
  o: { stop?: number; cap?: number; ram?: boolean; speed?: number; gap?: number } = {}
) {
  const v = g.player.vehicle
  if (!v) return
  if (v.drowned) {
    // Like anyone would: foot down, until something happens.
    pedal(1)
    return
  }
  const { d, input } = wheel(v)
  const far = Math.hypot(x - v.position.x, z - v.position.z)
  const bike = v.spec.class === 'bike'
  d.nerve = skill.nerve
  // Two and three wheels want a calmer hand in narrow streets.
  d.pace = bike || v.kind === 'auto' ? skill.pace * 0.85 : skill.pace
  d.grip = bike ? skill.grip : v.spec.class === 'heavy' ? 2.6 : v.kind === 'auto' ? 3.4 : skill.hold
  d.ram = !!o.ram
  d.gap = o.gap ?? 0
  d.cap = o.cap ?? 99
  const p = d as unknown as {
    route: { find(x: number, z: number, a: number, b: number): { side: number } }
    s: number
    goal: THREE.Vector2
  }
  // Knocked off the road: find the way again.
  if (d.left > 0 && Math.abs(p.route.find(v.position.x, v.position.z, p.s - 6, p.s + 20).side) > 9)
    p.goal.set(1e9, 0)
  if (o.stop !== undefined && far < 60)
    d.cap = Math.min(d.cap, Math.sqrt(2 * skill.brake * Math.max(0, far - o.stop)))
  d.update(dt, x, z, o.speed ?? 0)
  steer(input.steer)
  pedal(input.throttle)
  if (pad.analog) press(5, input.handbrake && v.speed > 3 ? 1 : 0)
  else key('Space', input.handbrake && v.speed > 3)
}

/** Drives straight at a point over open ground, such as a runway. */
export function dash(x: number, z: number, cap = 99) {
  const v = g.player.vehicle
  if (!v) return
  const a = wrap(Math.atan2(x - v.position.x, z - v.position.z) - v.heading)
  steer(clamp(-a * 2.2, -1, 1))
  pedal(Math.abs(a) > 0.7 && v.speed > 9 ? -0.6 : clamp((cap - v.speed) * 0.4, -1, 1))
  press(5, 0)
}

// ---- Walking ----

/** Spots that held the walker up although they looked free, such as a cot or a low step. Forgotten after a while. */
const snags: { x: number; z: number; until: number }[] = []
const free = (x: number, z: number, y: number) => {
  for (const b of snags) if (g.time < b.until && Math.hypot(b.x - x, b.z - z) < 0.5) return false
  if (g.solidAt(x, z, y)) return false
  for (const v of g.fleet.all) {
    const [dx, dz] = [x - v.position.x, z - v.position.z]
    if (Math.abs(dx) > 7 || Math.abs(dz) > 7 || Math.abs(v.position.y - y) > 3) continue
    if (Math.abs(v.speed) > 1) continue
    const [s, c] = [Math.sin(v.heading), Math.cos(v.heading)]
    if (
      Math.abs(dx * c - dz * s) < v.spec.size.x / 2 + 0.35 &&
      Math.abs(dx * s + dz * c) < v.spec.size.z / 2 + 0.35
    )
      return false
  }
  return true
}
/** Free, with room for shoulders. */
const roomy = (x: number, z: number, y: number) => {
  const h = g.surface(x, z, y + 0.6)
  if (Math.abs(h - y) > 9 || (g.world.shoreAt(x, z) < 0 && h < g.world.waterLevel(x, z)))
    return false
  return (
    free(x, z, h) &&
    free(x + 0.25, z, h) &&
    free(x - 0.25, z, h) &&
    free(x, z + 0.25, h) &&
    free(x, z - 0.25, h)
  )
}
const straight = (x0: number, z0: number, x1: number, z1: number, y: number) => {
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4)
  for (let i = 1; i < n; i++)
    if (!roomy(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, y)) return false
  return true
}

/** The nearest street that no wall hides, or else the nearest one. */
function streetInView(x: number, z: number) {
  const { world: w } = g
  const y = g.surface(x, z)
  const skip = new Set<number>()
  let first: ReturnType<typeof w.nearestRoad> = null
  for (let i = 0; i < 8; i++) {
    const r = w.nearestRoad(x, z, 60, e => w.edgeClass[e] <= 7 && !skip.has(e))
    if (!r) break
    first ??= r
    if (r.d < 0.5 || g.clearView(new THREE.Vector3(x, y, z), new THREE.Vector3(r.x, y, r.z)))
      return r
    skip.add(r.edge)
  }
  return first
}

/** The shortest way on foot, over streets, footpaths, and steps, as x, z pairs. It starts and ends on the nearest street. */
function footway(x0: number, z0: number, x1: number, z1: number) {
  const w = g.world
  const any = (e: number) => w.edgeClass[e] <= 7
  const a = streetInView(x0, z0)
  const b = streetInView(x1, z1)
  if (!a || !b) return null
  if (a.edge === b.edge) return [x0, z0, a.x, a.z, b.x, b.z, x1, z1]
  const cost = new Map<number, number>()
  const from = new Map<number, number>()
  const open: [number, number][] = []
  const guess = (n: number) => Math.hypot(w.nodes[n * 2] - b.x, w.nodes[n * 2 + 1] - b.z)
  const reach = (n: number, c: number, e: number) => {
    if (c >= (cost.get(n) ?? 1e9)) return
    cost.set(n, c)
    from.set(n, e)
    open.push([c + guess(n), n])
  }
  reach(w.edgeA[a.edge], a.s, -1)
  reach(w.edgeB[a.edge], w.edgeLen[a.edge] - a.s, -1)
  const ends = [w.edgeA[b.edge], w.edgeB[b.edge]]
  let end = -1
  for (let left = 20000; open.length && left > 0; left--) {
    let m = 0
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i
    const [, n] = open.splice(m, 1)[0]
    if (ends.includes(n)) {
      end = n
      break
    }
    for (const e of w.edgesAt(n))
      if (any(e))
        reach(w.edgeA[e] === n ? w.edgeB[e] : w.edgeA[e], (cost.get(n) ?? 0) + w.edgeLen[e], e)
  }
  if (end < 0) return null
  const out: number[] = [x1, z1, b.x, b.z]
  let n = end
  out.push(w.nodes[n * 2], w.nodes[n * 2 + 1])
  for (let e = from.get(n) ?? -1; e >= 0; e = from.get(n) ?? -1) {
    const [s, t] = [w.edgeStart[e], w.edgeStart[e + 1]]
    if (w.edgeB[e] === n) for (let i = t - 1; i >= s; i--) out.push(w.pts[i * 2], w.pts[i * 2 + 1])
    else for (let i = s; i < t; i++) out.push(w.pts[i * 2], w.pts[i * 2 + 1])
    n = w.edgeA[e] === n ? w.edgeB[e] : w.edgeA[e]
  }
  out.push(a.x, a.z, x0, z0)
  const line: number[] = []
  for (let i = out.length - 2; i >= 0; i -= 2) line.push(out[i], out[i + 1])
  return line
}

/** A long walk along the streets. It keeps to the pavement and looks 12 m ahead. */
const trip = { x: 1e9, z: 0, line: null as number[] | null, at: 0, off: 0 }
function pavement(x: number, z: number): [number, number] {
  const p = g.player.pos
  if (Math.hypot(trip.x - x, trip.z - z) > 15 || trip.off > 14) {
    trip.line = footway(p.x, p.z, x, z)
    Object.assign(trip, { x, z, at: 0, off: 0 })
  }
  const l = trip.line
  if (!l || l.length < 4) return [x, z]
  // The nearest point of the way, searched only forwards, so a loop never sends the walker back.
  let best = 1e9
  for (let i = trip.at; i < l.length / 2 - 1 && i < trip.at + 30; i++) {
    const [ax, az, bx, bz] = [l[i * 2], l[i * 2 + 1], l[i * 2 + 2], l[i * 2 + 3]]
    const n = (bx - ax) ** 2 + (bz - az) ** 2 || 1
    const t = clamp(((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / n, 0, 1)
    const d = Math.hypot(ax + (bx - ax) * t - p.x, az + (bz - az) * t - p.z)
    if (d < best - 0.01) {
      best = d
      trip.at = i
    }
  }
  trip.off = best
  let left = 12
  let [cx, cz] = [p.x, p.z]
  for (let i = trip.at + 1; i < l.length / 2; i++) {
    const [bx, bz] = [l[i * 2], l[i * 2 + 1]]
    const n = Math.hypot(bx - cx, bz - cz)
    if (n >= left) {
      const [dx, dz] = [(bx - cx) / n, (bz - cz) / n]
      const [mx, mz] = [cx + dx * left, cz + dz * left]
      const hit = g.world.nearestRoad(mx, mz, 12, () => true)
      const off = hit ? g.crowd.kerb(hit.edge) : 0
      for (const k of [1, 0.6, -1, 0, -0.6])
        if (roomy(mx + dz * off * k, mz - dx * off * k, p.y))
          return [mx + dz * off * k, mz - dx * off * k]
      return [mx, mz]
    }
    left -= n
    cx = bx
    cz = bz
  }
  return [x, z]
}

/** How far from its end the last way on foot stopped, in metres. */
let short = 0
let way: {
  x: number
  z: number
  pts: [number, number][]
  at: number
  /** A long way out of a yard, which the walker follows to its end. */
  keep?: boolean
} | null = null
/** Finds a way on foot round walls and parked vehicles, on a grid of 0.6 m. */
function path(x: number, z: number, most = 4000): [number, number][] {
  const p = g.player.pos
  const D = Math.hypot(x - p.x, z - p.z)
  const R = Math.min(110, Math.ceil(Math.min(D, 45) / CELL) + 28)
  const size = R * 2 + 1
  const far = D > 45
  const [tx, tz] = far ? [p.x + ((x - p.x) / D) * 45, p.z + ((z - p.z) / D) * 45] : [x, z]
  const id = (i: number, k: number) => (k + R) * size + i + R
  const cost = new Float32Array(size * size).fill(1e9)
  const from = new Int32Array(size * size).fill(-1)
  const open: [number, number, number][] = [[0, 0, 0]]
  cost[id(0, 0)] = 0
  let best = { h: 1e9, n: id(0, 0) }
  let left = most
  const hgt = p.y
  while (open.length && left-- > 0) {
    let m = 0
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i
    const [, i, k] = open.splice(m, 1)[0]
    const h = Math.hypot(p.x + i * CELL - tx, p.z + k * CELL - tz)
    if (h < best.h) best = { h, n: id(i, k) }
    if (h < CELL) break
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1]
    ]) {
      const [ni, nk] = [i + a, k + b]
      if (Math.abs(ni) > R || Math.abs(nk) > R) continue
      const c = cost[id(i, k)] + Math.hypot(a, b) * CELL
      const n = id(ni, nk)
      if (cost[n] <= c + 1e-4) continue
      const [wx, wz] = [p.x + ni * CELL, p.z + nk * CELL]
      if (cost[n] === 1e9 && Math.hypot(wx - tx, wz - tz) > 1 && !roomy(wx, wz, hgt)) {
        cost[n] = -1
        continue
      }
      cost[n] = c
      from[n] = id(i, k)
      open.push([c + Math.hypot(wx - tx, wz - tz) * 1.25, ni, nk])
    }
  }
  short = best.h
  const out: [number, number][] = []
  for (let n = best.n; from[n] >= 0; n = from[n])
    out.push([p.x + ((n % size) - R) * CELL, p.z + (Math.floor(n / size) - R) * CELL])
  out.reverse()
  if (!far && best.h < CELL * 1.5) out.push([x, z])
  return out
}

/** Seconds until the walker bumps into something round that moves, going at vx, vz. */
const meets = (dx: number, dz: number, vx: number, vz: number, r: number) => {
  const c = dx * dx + dz * dz - r * r
  if (c < 0) return dx * vx + dz * vz > 0 ? 0 : 9
  const a = vx * vx + vz * vz
  const b = dx * vx + dz * vz
  const q = b * b - a * c
  return b <= 0 || q < 0 || a < 1e-4 ? 9 : (b - Math.sqrt(q)) / a
}
const TURNS = [0, 0.2, -0.2, 0.42, -0.42, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5]
let bend = 0
/** The heading nearest to a that steps round people, animals, and moving vehicles. not is whom you walk up to. */
function dodge(a: number, speed: number, not: THREE.Vector3 | null) {
  const p = g.player.pos
  const about: [number, number, number, number, number][] = []
  const add = (x: number, z: number, vx: number, vz: number, r: number) => {
    const [dx, dz] = [x - p.x, z - p.z]
    if (dx * dx + dz * dz < 49) about.push([dx, dz, vx, vz, r])
  }
  for (const n of g.crowd.all)
    if (!g.seats.has(n) && n.pos !== not && Math.abs(n.pos.y - p.y) < 2)
      add(
        n.pos.x,
        n.pos.z,
        Math.sin(n.heading) * n.speed,
        Math.cos(n.heading) * n.speed,
        n.downFor > 0 ? 1 : 0.75
      )
  for (const b of g.animals.all)
    if (b.position !== not) add(b.position.x, b.position.z, 0, 0, b.radius + 0.45)
  for (const v of g.fleet.all) {
    if (v.position.distanceToSquared(p) > 144) continue
    const [s, c] = [Math.sin(v.heading), Math.cos(v.heading)]
    const long = v.spec.size.z / 2 - v.spec.size.x / 2
    for (const k of long > 0.6 ? [-long, 0, long] : [0])
      add(
        v.position.x + s * k,
        v.position.z + c * k,
        s * v.speed,
        c * v.speed,
        v.spec.size.x / 2 + 0.5
      )
  }
  let best = 1e9
  let pick = 0
  for (const t of TURNS) {
    const [sx, sz] = [Math.sin(a + t), Math.cos(a + t)]
    let cost = Math.abs(t) + Math.abs(t - bend) * 0.35
    let hit = 9
    for (const [dx, dz, vx, vz, r] of about)
      hit = Math.min(hit, meets(dx, dz, sx * speed - vx, sz * speed - vz, r))
    if (hit < 1.8) cost += (1.8 - hit) * 2.2
    if (t && !roomy(p.x + sx * 0.8, p.z + sz * 0.8, p.y)) cost += 2.5
    if (cost < best) {
      best = cost
      pick = t
    }
  }
  bend = pick
  return a + pick
}

/** Looks hard for a way out of a yard or a dead end, to any street within 40 m. */
function detour(x: number, z: number) {
  const p = g.player.pos
  const streets = new Map<number, { x: number; z: number; far: number }>()
  for (let i = 0; i < 24; i++) {
    const [r, a] = [8 + (i % 3) * 13, i * 0.79]
    const s = g.world.nearestRoad(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 15, e =>
      drivable(g.world, e)
    )
    if (s) streets.set(s.edge, { x: s.x, z: s.z, far: Math.hypot(s.x - x, s.z - z) })
  }
  for (const s of [...streets.values()].sort((a, b) => a.far - b.far).slice(0, 5)) {
    const pts = path(s.x, s.z, 9000)
    if (short > 1.5) continue
    way = { x, z, pts, at: g.time + 40, keep: true }
    trip.x = 1e9
    return
  }
}

let stuck = { x: 0, z: 0, at: 0 }
let turned = { a: 0, until: 0 }
/**
 * Walks towards a point: along the pavement when it is far, round walls when it is near, and past people without a bump.
 * Returns the distance left.
 */
export function walk(
  x: number,
  z: number,
  dt: number,
  o: { run?: boolean; near?: number; quiet?: boolean; face?: boolean; to?: THREE.Vector3 } = {}
) {
  const p = g.player.pos
  const d = Math.hypot(x - p.x, z - p.z)
  if (!!o.quiet !== g.combat.stealth.sneaking) tap('ControlLeft')
  if (d < (o.near ?? 0.5)) {
    for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft']) key(c, false)
    return d
  }
  const [gx, gz] = d > 40 ? pavement(x, z) : [x, z]
  if (Math.hypot(p.x - stuck.x, p.z - stuck.z) > 0.6) stuck = { x: p.x, z: p.z, at: g.time }
  if (
    !way ||
    (Math.hypot(way.x - gx, way.z - gz) > 3 && !way.keep) ||
    g.time > way.at ||
    !way.pts.length
  ) {
    way = { x: gx, z: gz, pts: path(gx, gz), at: g.time + 2.5 }
    if (d > 40 && short > 3) detour(x, z)
  }
  while (way.pts.length > 1 && Math.hypot(way.pts[0][0] - p.x, way.pts[0][1] - p.z) < 0.7)
    way.pts.shift()
  // Head for the furthest point in a straight line, so the walk does not follow the grid.
  let to = 0
  for (const i of [12, 8, 5, 3, 1])
    if (i < way.pts.length && straight(p.x, p.z, way.pts[i][0], way.pts[i][1], p.y)) {
      to = i
      break
    }
  const [wx, wz] = way.pts[to] ?? [gx, gz]
  const wet = g.world.shoreAt(p.x, p.z) < 0 && p.y < g.world.waterLevel(p.x, p.z)
  const a = wet
    ? // Out of the water, straight for the land.
      Math.atan2(x - p.x, z - p.z)
    : g.time < turned.until
      ? turned.a
      : dodge(Math.atan2(wx - p.x, wz - p.z), o.run ? 5.5 : 3.4, o.to ?? null)
  if (!o.face) look(a, -0.12, dt, 3.5)
  const e = wrap(a - g.camera.yaw)
  key('KeyW', Math.cos(e) > 0.38)
  key('KeyS', Math.cos(e) < -0.38)
  key('KeyA', Math.sin(e) > 0.38)
  key('KeyD', Math.sin(e) < -0.38)
  key('ShiftLeft', !!o.run && !o.quiet && d > 6)
  if (g.time - stuck.at > 1.3) {
    // Something unseen is in the way here. Remember it, and look for a way round.
    snags.push({ x: p.x + Math.sin(a) * 0.8, z: p.z + Math.cos(a) * 0.8, until: g.time + 20 })
    if (snags.length > 40) snags.shift()
    stuck = { x: p.x, z: p.z, at: g.time }
    way.at = 0
    held++
    if (held % 4 === 3) tap('Space', 1.5)
    if (snags.filter(b => Math.hypot(b.x - p.x, b.z - p.z) < 1.5).length > 3) {
      // Cornered: turn round, over whatever stands in the way.
      snags.length = 0
      turned = { a: a + Math.PI, until: g.time + 1.6 }
      trip.x = 1e9
      tap('Space', 0.5)
    }
  }
  return d
}
/** What the walker aims for, for looking into a walk that goes wrong. */
export const heading = () => ({
  line: trip.line?.slice(0, 16).map(Math.round),
  at: trip.at,
  off: trip.off,
  way: way?.pts.slice(0, 4),
  to: way && [way.x, way.z],
  snags: snags.length
})
/** How many times something unseen held the walker up. */
export let held = 0

// ---- Riding ----

/** What the rider aims for, for the log. */
const aim = { text: '' }
const trail = { route: new Route(), x: 1e9, z: 0, s: 0 }
/** Rides an animal by road towards a point. gallop lets it use its breath. */
export function ride(
  x: number,
  z: number,
  dt: number,
  o: { gallop?: boolean; near?: number } = {}
) {
  const p = g.player.pos
  const d = Math.hypot(x - p.x, z - p.z)
  const go = d > (o.near ?? 3)
  let [tx, tz] = [x, z]
  if (d > 25) {
    const at = trail.route.length ? trail.route.find(p.x, p.z, trail.s - 6, trail.s + 30) : null
    if (at) trail.s = at.s
    if (
      !at ||
      trail.s > trail.route.length - 4 ||
      Math.abs(at.side) > 14 ||
      Math.hypot(trail.x - x, trail.z - z) > 30
    ) {
      Object.assign(trail, { x, z, s: 0 })
      trail.route.plan(g.world, g.nav, p, g.camera.yaw, { x, z })
    }
    // Keep left of the middle, a few metres ahead.
    const spot = trail.route.at(trail.s + 7 + g.player.speed * 1.3, {
      x: 0,
      z: 0,
      dx: 0,
      dz: 1,
      half: 3,
      pace: 0
    })
    tx = spot.x + spot.dz * 1.2
    tz = spot.z - spot.dx * 1.2
  }
  const a = Math.atan2(tx - p.x, tz - p.z)
  look(a, -0.15, dt, 4)
  if (trace.every)
    aim.text = `ride to ${tx.toFixed(0)},${tz.toFixed(0)} at ${trail.s.toFixed(0)} of ${trail.route.length.toFixed(0)}, want ${a.toFixed(2)}, view ${g.camera.yaw.toFixed(2)}, beast ${(g.riding.beast?.heading ?? 0).toFixed(2)}, speed ${g.player.speed.toFixed(1)}`
  // It stopped to think. A click of the tongue gets it going.
  if (/click your tongue/.test(store.state.prompt)) tap('KeyH', 1)
  // A and D pull the reins, and a full gallop turns wide, so slow down until it faces the way.
  const beast = g.riding.beast
  const off = beast ? wrap(a - beast.heading) : 0
  unhand()
  key('KeyA', go && off > 0.1)
  key('KeyD', go && off < -0.1)
  key('KeyS', false)
  key('KeyW', go && Math.abs(off) < 1.2)
  key(
    'ShiftLeft',
    go && !!o.gallop && Math.abs(off) < 0.3 && g.riding.wind > (down.has('ShiftLeft') ? 0.08 : 0.4)
  )
  return d
}

// ---- Fighting ----

const foe = { n: null as Npc | null, seen: 0, jitter: 0, at: 0 }
const EYE = new THREE.Vector3()
/** Fights the nearest of a list with whatever suits. */
export function fight(list: Npc[], dt: number, o: { melee?: boolean } = {}) {
  const p = g.player
  const c = g.combat
  const live = list.filter(n => n.alive && !n.gone && n.downFor <= 0 && !g.gang.surrendered(n))
  if (!live.length) {
    mouse(2, false)
    mouse(0, false)
    return false
  }
  const score = (n: Npc) =>
    n.pos.distanceTo(p.pos) + (g.clearView(p.pos, n.pos) ? 0 : 25) + (n === foe.n ? -3 : 0)
  live.sort((a, b) => score(a) - score(b))
  const n = live[0]
  if (n !== foe.n) {
    foe.n = n
    foe.seen = g.time
  }
  const d = n.pos.distanceTo(p.pos)
  const guns = o.melee ? [] : (['rifle', 'smg', 'shotgun', 'pistol'] as const)
  const gun = guns.find(
    w => c.ammo[w]?.owned && c.ammo[w].clip + c.ammo[w].spare > 0 && (w !== 'shotgun' || d < 14)
  )
  const arm = gun ?? (c.ammo.lathi?.owned ? 'lathi' : 'fists')
  if (c.current !== arm && g.time > (tapped.get('arm') ?? 0)) {
    tapped.set('arm', g.time + 1)
    c.select(arm)
  }
  const at = Math.atan2(n.pos.x - p.pos.x, n.pos.z - p.pos.z)
  if (!isGun(c.current)) {
    // Close in, block when a blow comes, and hit in between.
    const m = (c as unknown as { melee: { threatened: boolean } }).melee
    if (d > 1.7) {
      mouse(2, false)
      mouse(0, false)
      walk(n.pos.x, n.pos.z, dt, { run: d > 6, near: 1.4, to: n.pos })
    } else {
      for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ControlLeft']) key(k, false)
      look(at, -0.15, dt)
      if (m?.threatened && Math.sin(g.time * 7.3) > -0.2) click(0.3)
      else click(0.36)
    }
    return true
  }
  const view = g.clearView(p.pos, n.pos)
  if (!view || d > 32) {
    mouse(0, false)
    mouse(2, false)
    walk(n.pos.x, n.pos.z, dt, { run: d > 40, near: 6 })
    return true
  }
  mouse(2, true)
  if (g.time > foe.at) {
    foe.at = g.time + 0.35
    foe.jitter = (Math.random() - 0.5) * 2 * skill.shake
  }
  EYE.copy(g.camera.camera.position)
  const flat = Math.hypot(n.pos.x - EYE.x, n.pos.z - EYE.z)
  const yaw = Math.atan2(n.pos.x - EYE.x, n.pos.z - EYE.z) + foe.jitter
  const pitch = Math.atan2(n.pos.y + (n.person.crouch ? 0.8 : 1.15) - EYE.y, flat) + foe.jitter / 2
  look(yaw, pitch, dt)
  // Strafe, so that they have something to miss.
  const side = Math.floor(g.time / 1.3) % 2
  key('KeyA', !!side && d > 5)
  key('KeyD', !side && d > 5)
  key('KeyW', false)
  key('KeyS', d < 5)
  key('ShiftLeft', false)
  const w = c.ammo[c.current]
  const on = Math.abs(wrap(yaw - g.camera.yaw)) < 0.05 && Math.abs(pitch - g.camera.pitch) < 0.08
  if (w.clip === 0) {
    tap('KeyR')
    mouse(0, false)
  } else if (on && g.camera.aim > 0.6 && g.time - foe.seen > skill.react) click(0.17)
  else mouse(0, false)
  return true
}

// ---- Playing a mission ----

type M = { def: { id: string }; script: ScriptView } | null
interface ScriptView {
  clock: number
  people: Npc[]
  vehicles: Vehicle[]
  drivers: { d: Driver }[]
  mark: { parts: number }
}
export const active = () => g.missions.active as unknown as M

/** Answers given to story questions. */
export const plan = { answer: 0 as 0 | 1, approach: '' as string }
/** Moves for the moments that need more than driving, walking, or fighting. Return true to take over. */
export const special: Record<string, (s: ScriptView, dt: number) => boolean> = {}

let outAt = 0
/** Gets on or in a vehicle. */
export function board(v: Vehicle, dt: number) {
  const p = g.player
  if (p.inVehicle) {
    if (p.vehicle !== v) hopOut()
    return
  }
  if (p.state !== 'foot' && p.state !== 'swim') return
  const d = v.gap(p.pos)
  if (d > 2) walk(v.position.x, v.position.z, dt, { run: d > 8, near: 0.3 })
  else {
    letGo()
    tap('KeyF', 1.6)
  }
}
export function hopOut() {
  const v = g.player.vehicle
  if (!v) return
  unhand()
  key('KeyW', false)
  key('KeyA', false)
  key('KeyD', false)
  if (Math.abs(v.speed) > 1.2) key(v.speed > 0 ? 'KeyS' : 'KeyW', true)
  else if (g.time > outAt) {
    outAt = g.time + 2
    letGo()
    tap('KeyF')
  }
}

/** Awake enemies within reach. */
export const foes = (range = 40) =>
  (active()?.script.people ?? []).filter(
    n =>
      n.alive &&
      !n.gone &&
      n.team === 'gang' &&
      !g.seats.has(n) &&
      g.gang.isAwake(n) &&
      !g.gang.surrendered(n) &&
      n.pos.distanceTo(g.player.pos) < range
  )

export const tracked = (kind: string) => store.state.blips.filter(b => b.kind === kind)

/** Drives away from the police along the roads until the stars clear. */
let refuge: { x: number; z: number; at: number } | null = null
export function flee(dt: number) {
  const p = g.player.pos
  if (!refuge || Math.hypot(refuge.x - p.x, refuge.z - p.z) < 60 || g.time > refuge.at) {
    // Head for the junction, out of eight round the compass, that is furthest from every police vehicle.
    let best = -1
    const cops = [...g.police.blips()]
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const n = g.nav.nodeNear(p.x + Math.sin(a) * 700, p.z + Math.cos(a) * 700, 300)
      if (n < 0) continue
      const [x, z] = [g.world.nodes[n * 2], g.world.nodes[n * 2 + 1]]
      const near = Math.min(900, ...cops.map(c => Math.hypot(c.x - x, c.z - z)))
      const turn = Math.cos(a - (g.player.vehicle?.heading ?? 0)) * 260
      if (near + turn > best) {
        best = near + turn
        refuge = { x, z, at: g.time + 40 }
      }
    }
  }
  if (refuge) drive(refuge.x, refuge.z, dt)
}

let lineAt = 0
/** Does what the running script asks: goes to its goal, boards its vehicle, fights its enemies, and answers its questions. */
export function follow(s: ScriptView, dt: number) {
  const p = g.player
  const st = store.state
  if (st.choice) {
    letGo()
    // Read the question first.
    if (g.time > lineAt) {
      lineAt = g.time + 1.2
      tap(plan.answer ? 'KeyF' : 'KeyE')
    }
    return
  }
  if (p.frozen || p.state === 'boarding' || p.state === 'down') {
    letGo()
    return
  }
  const id = active()?.def.id ?? ''
  if (special[id]?.(s, dt)) return
  // Stop to fight only when on foot, or when there is nowhere to drive to.
  const near = foes(p.inVehicle ? 0 : 42)
  if (near.length && p.state === 'riding') {
    // Nobody swings a stick well from a horse.
    letGo()
    tap('KeyF', 1.5)
    return
  }
  if (near.length) {
    fight(near, dt)
    return
  }
  mouse(2, false)
  mouse(0, false)
  const goal = (
    g as unknown as { goal: { x: number; z: number; label: string; kind: string } | null }
  ).goal
  const want = tracked('objective').find(b =>
    s.vehicles.some(v => Math.hypot(v.position.x - b.x, v.position.z - b.z) < 1.5)
  )
  if (
    want &&
    (!p.vehicle ||
      !p.inVehicle ||
      Math.hypot(p.vehicle.position.x - want.x, p.vehicle.position.z - want.z) > 3)
  ) {
    const v = s.vehicles.find(q => Math.hypot(q.position.x - want.x, q.position.z - want.z) < 1.5)
    if (v) board(v, dt)
    return
  }
  if (g.police.stars && p.inVehicle && !goal) return flee(dt)
  if (p.inVehicle && /^Get out|^Leave the boat|^Step ashore/.test(st.objective)) return hopOut()
  if (goal) {
    const r = Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z)
    // Nobody walks far when their own vehicle stands near.
    if (r > 120 && p.state === 'foot') {
      const own = s.vehicles
        .filter(v => !v.dead && v.mode === 'rest' && v.spec.class !== 'boat')
        .sort((a, b) => a.gap(p.pos) - b.gap(p.pos))[0]
      if (own && own.gap(p.pos) < 160) {
        board(own, dt)
        return
      }
    }
    if (p.inVehicle) {
      // The last metres on foot, when the place is off the road.
      const road = g.world.nearestRoad(goal.x, goal.z, 200, () => true)
      const off = road ? road.d > 14 : false
      if (
        p.vehicle?.spec.class !== 'boat' &&
        off &&
        r < (road?.d ?? 0) + 25 &&
        !/Drive|drive|Park/.test(st.objective)
      )
        return hopOut()
      // The game's boat driver keeps clear of the shore, but a landing is beside it.
      if (
        p.vehicle?.spec.class === 'boat' &&
        [0.2, 0.4, 0.6, 0.8].every(
          k =>
            g.world.shoreAt(p.pos.x + (goal.x - p.pos.x) * k, p.pos.z + (goal.z - p.pos.z) * k) < -3
        ) &&
        r < 60 &&
        /^(Cross|Take|Bring|Get|Step|Lose)/.test(st.objective)
      )
        return dash(goal.x, goal.z, r < 8 ? 0 : 1 + r * 0.22)
      // Yards have no roads to follow.
      if ((road?.d ?? 0) > 9 && r < 45 && p.vehicle?.spec.class !== 'boat')
        return dash(goal.x, goal.z, r < 3 ? 0 : Math.min(7, 1 + r * 0.45))
      drive(goal.x, goal.z, dt, goal.kind === 'race' ? {} : { stop: 3 })
    } else if (p.state === 'riding') ride(goal.x, goal.z, dt, { near: 1.5 })
    else walk(goal.x, goal.z, dt, { run: r > 12, near: 0.6 })
    return
  }
  // Someone waits for you, with nothing but a mark on the map.
  const pal = tracked('friend')[0]
  if (pal) {
    if (p.inVehicle) drive(pal.x, pal.z, dt, { stop: 6 })
    else walk(pal.x, pal.z, dt, { near: 2 })
    return
  }
  // Nowhere to go: stand on the brake.
  if (p.inVehicle && p.vehicle && p.vehicle.spec.class !== 'air') {
    steer(0)
    pedal(clamp(-p.vehicle.speed * 0.5, -1, 1))
    return
  }
  for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ControlLeft', 'Space'])
    key(c, false)
}

export const report = {
  log: [] as string[],
  falls: 0,
  arrests: 0,
  still: 0,
  /** Set when the driver is stuck, so that the runner takes a picture. */
  snap: false
}
/** What holds the driver up. */
function around() {
  const p = g.player.pos
  const near = [
    ...[...g.fleet.all]
      .filter(v => v !== g.player.vehicle && v.position.distanceTo(p) < 9)
      .map(v => `${v.kind} ${v.position.distanceTo(p).toFixed(0)} m`),
    ...g.crowd.all
      .filter(n => n.pos.distanceTo(p) < 4 && !g.seats.has(n))
      .map(n => `person ${n.pos.distanceTo(p).toFixed(0)} m`),
    ...[...g.animals.all]
      .filter(a => a.position.distanceTo(p) < 6)
      .map(a => `${a.kind} ${a.position.distanceTo(p).toFixed(0)} m`)
  ]
  const d = ai?.d as unknown as
    | { side: number; room: number; s: number; reverse: number; route: { length: number } }
    | undefined
  const v = g.player.vehicle
  const i = v?.input
  return `near: ${near.join(', ') || 'nothing'}. heading ${(v?.heading ?? g.player.heading).toFixed(2)}${d && i ? `, pedal ${i.throttle} wheel ${i.steer} side ${d.side.toFixed(1)} room ${d.room.toFixed(1)} at ${d.s.toFixed(0)} of ${d.route.length.toFixed(0)}` : ''}`
}
let t0 = 0
export const say = (text: string) => {
  const p = g.player
  report.log.push(
    `${(g.time - t0).toFixed(0).padStart(4)}s ${text} [${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)} ${p.inVehicle ? `${((p.vehicle?.speed ?? 0) * 3.6).toFixed(0)} km/h car ${((p.vehicle?.health ?? 0) * 100).toFixed(0)}%` : p.state} you ${p.health.toFixed(0)}%]`
  )
}
/** Logs where the driver is, every so many seconds. */
export const trace = { every: 0, at: 0 }
const was = {
  state: '',
  health: 100,
  objective: '',
  sub: null as object | null,
  stars: 0,
  count: ''
}
let rest = { x: 0, z: 0, at: 0, told: 0 }
let lastTime = 0
/** Speed of the vehicle in the last step. */
let lastSpeed = 0
export const hooks: ((dt: number) => void)[] = []
/** Set to false to only watch. */
export const auto = { on: true }

let job: { run: (dt: number) => unknown; until: number; done: (ok: boolean) => void } | null = null
/**
 * Hands the controls to one job until it returns true, or until the seconds are over. Resolves to whether it finished.
 * Missions play themselves again once it ends.
 */
export const act = (run: (dt: number) => unknown, seconds = 30) =>
  new Promise<boolean>(done => {
    job?.done(false)
    job = { run, until: g.time + seconds, done }
  })
/** Walks or drives to a place, whichever you are doing. */
export const go = (
  x: number,
  z: number,
  seconds = 60,
  o: { run?: boolean; near?: number; stop?: number; cap?: number } = {}
) =>
  act(dt => {
    if (!g.player.inVehicle) return walk(x, z, dt, o) < (o.near ?? 0.5)
    drive(x, z, dt, { stop: o.stop ?? 3, cap: o.cap })
    const { pos, speed } = g.player
    return Math.hypot(x - pos.x, z - pos.z) < (o.near ?? 6) && Math.abs(speed) < 2
  }, seconds)

function before() {
  const dt = g.time - lastTime
  lastTime = g.time
  for (let i = ups.length - 1; i >= 0; i--)
    if (g.time >= ups[i].at) key(ups.splice(i, 1)[0].code, false)
  const st = store.state
  const a = active()
  if (st.screen !== 'play' || dt <= 0) return
  const p = g.player
  if (p.state !== was.state) {
    if (p.state === 'down') {
      report.falls++
      unhand()
      say(`knocked down at ${(lastSpeed * 3.6).toFixed(0)} km/h. ${around()}`)
    }
    was.state = p.state
  }
  if (p.inVehicle) lastSpeed = p.vehicle?.speed ?? 0
  if (p.health < was.health - 12) say(`lost ${(was.health - p.health).toFixed(0)}% health at once`)
  was.health = p.health
  if (st.objective !== was.objective) {
    was.objective = st.objective
    if (st.objective) say(`OBJECTIVE ${st.objective}`)
  }
  if (st.subtitle !== was.sub) {
    was.sub = st.subtitle
    if (st.subtitle) say(`  ${st.subtitle.who}: ${st.subtitle.text}`)
  }
  if (g.police.stars !== was.stars) {
    was.stars = g.police.stars
    say(`stars ${was.stars}`)
  }
  const count = st.counter ? `${st.counter.label} ${st.counter.value}/${st.counter.of}` : ''
  if (count !== was.count) {
    was.count = count
    if (count && !/Suspicion|Safe|Damage/.test(count)) say(count)
  }
  if (Math.hypot(p.pos.x - rest.x, p.pos.z - rest.z) > 3 || p.frozen)
    rest = { x: p.pos.x, z: p.pos.z, at: g.time, told: g.time + 12 }
  else if (g.time > rest.told) {
    rest.told = g.time + 20
    report.still++
    say(`STILL for ${(g.time - rest.at).toFixed(0)} s, ${st.prompt || st.objective} ${around()}`)
    report.snap = true
  }
  if (trace.every && g.time > trace.at) {
    trace.at = g.time + trace.every
    say(`TRACE ${g.player.state === 'riding' ? aim.text : around()}`)
  }
  for (const h of hooks) h(dt)
  if (job) {
    const j = job
    const ok = !!j.run(dt)
    if (ok || g.time > j.until) {
      if (job === j) job = null
      letGo()
      j.done(ok)
    }
  } else if (auto.on && a) follow(a.script, dt)
}

/** Makes the game run fast, and hands the controls to the driver. */
let fast = false
export function start(budget: number) {
  T.budget = budget
  if (fast) return
  fast = true
  const view = g.view as unknown as { render: (dt: number) => void }
  const draw = view.render.bind(g.view)
  let owed = 0
  view.render = dt => {
    owed += dt
    if (!T.draw) {
      g.view.camera.updateMatrixWorld()
      return
    }
    draw(Math.min(0.1, owed))
    owed = 0
  }
  T.live = () => ['play', 'wasted', 'busted'].includes(store.state.screen)
  let since = 0
  const bare = new Set<string>()
  T.hold = () => {
    const { pos, heading, vehicle } = g.player
    const far = Math.min(60, 12 + Math.abs(vehicle?.speed ?? 0) * 2.5)
    const h = vehicle?.heading ?? heading
    const solid = [0, far / 2, far].every(d => {
      const [tx, tz] = g.world.tileOf(pos.x + Math.sin(h) * d, pos.z + Math.cos(h) * d)
      return bare.has(`${tx}:${tz}`) || g.physics.hasStatic(`${tx}:${tz}`)
    })
    if (solid && !(g as unknown as { pending: boolean }).pending) since = 0
    else since ||= Date.now()
    if (!since || Date.now() - since < 1500) return since > 0
    // Some places have nothing solid at all, such as open water. Do not wait for them twice.
    since = 0
    for (const d of [0, far / 2, far])
      bare.add(g.world.tileOf(pos.x + Math.sin(h) * d, pos.z + Math.cos(h) * d).join(':'))
    return false
  }
  T.before = before
}
/** Builds an async function from the text of a test script. */
const Script = Object.getPrototypeOf(async () => {}).constructor as new (
  ...a: string[]
) => (...a: unknown[]) => Promise<void>

/** Puts the game before a mission, with all the others done, and starts it. from is a kept checkpoint. */
export async function begin(
  id: string,
  from: { mark?: Checkpoint; choices?: [string, number][] } | null,
  hack: string,
  budget: number
) {
  T.budget = 0
  letGo()
  g.missions.quit()
  g.calm()
  await new Promise(r => setTimeout(r, 100))
  g.resume()
  const def = STORY.find(m => m.id === id)
  if (!def) throw new Error(`There is no mission called ${id}.`)
  g.missions.restore(
    STORY.map(m => m.id).filter(m => m !== id),
    []
  )
  for (const [k, v] of from?.choices ?? []) g.missions.choices.set(k, v)
  g.combat.strip()
  g.combat.give('pistol', 60)
  g.player.health = 100
  hooks.length = 0
  Object.assign(skill, { pace: 1.7, brake: 4.5, nerve: 0.8 })
  if (hack) await new Script('P', 'g', 'store', hack)(api, g, store)
  Object.assign(report, { falls: 0, arrests: 0, still: 0, snap: false })
  t0 = lastTime = g.time
  if (from?.mark?.parts) void g.missions.start(def, from.mark)
  else {
    await g.travel(def.x + 1, def.z + 1, 0)
    g.resume()
    void g.missions.start(def)
  }
  rest = { x: 1e9, z: 0, at: g.time, told: g.time + 12 }
  start(budget)
}

/** Presses Retry From Checkpoint on the card. */
export function again() {
  letGo()
  store.send({ do: 'retry', fresh: false })
}

/** What happened since the last call. */
export const state = () => {
  // Lock in the robbery plan the way it stands on the board.
  if (store.state.screen === 'plan') store.send({ do: 'plan', plan: g.missions.plan })
  return read()
}
const read = () => ({
  time: g.time - t0,
  screen: store.state.screen,
  mission: store.state.mission,
  log: report.log.splice(0),
  snap: snapped(),
  falls: report.falls,
  /** Seconds without moving, outside conversations. */
  still: store.state.screen === 'play' ? g.time - rest.at : 0,
  mark: active()?.script.mark ?? null,
  choices: [...g.missions.choices]
})
const snapped = () => {
  const { snap } = report
  report.snap = false
  return snap
}
/** What a test script on a mission may use. */
const api = {
  report,
  hooks,
  auto,
  skill,
  plan,
  key,
  tap,
  mouse,
  look,
  drive,
  walk,
  act,
  go,
  follow,
  board,
  hopOut,
  letGo,
  say,
  active,
  special
}

export { g as game, store }

/** A fixed line of x, z pairs to race along, and how far along it you are. */
let track = { line: null as ArrayLike<number> | null, at: 0 }
/** Sideways grip a racer trusts in m/s², how hard they brake, and how far left of the middle they ride. */
export const racing = { grip: 6.5, brake: 6, left: 0.6, top: 60 }
/**
 * Races along a fixed line. It looks at the bends ahead and brakes for them, and never plans a new way, so a hairpin or a
 * fall cannot send it back down the hill.
 */
export function race(line: ArrayLike<number>) {
  const v = g.player.vehicle
  const n = line.length / 2
  if (!v || n < 3) return
  const { x, z } = v.position
  if (track.line !== line) track = { line, at: 0 }
  const off = (i: number) => Math.hypot(line[i * 2] - x, line[i * 2 + 1] - z)
  const [from, to] = track.at
    ? [Math.max(0, track.at - 1), Math.min(n, track.at + 25)]
    : [0, Math.ceil(n * 0.3)]
  let near = from
  for (let i = from; i < to; i++) if (off(i) < off(near)) near = i
  // Where a course doubles back, both legs lie side by side. Take the later one, or you circle there for good.
  for (let i = Math.min(to - 1, near + 6); i > near; i--)
    if (off(i) < off(near) + 3) {
      near = i
      break
    }
  track.at = near
  const speed = Math.max(0, v.speed)
  const reach = clamp(speed * 0.6, 5.5, 20)
  let i = Math.min(n - 1, near + 1)
  while (i < n - 1 && off(i) < reach) i++
  const [dx, dz] = [
    line[i * 2] - line[(i - 1) * 2] || 1e-3,
    line[i * 2 + 1] - line[(i - 1) * 2 + 1]
  ]
  // The point on the line one look ahead, so that sparse lines steer as smoothly as dense ones.
  const [px, pz] = [line[(i - 1) * 2], line[(i - 1) * 2 + 1]]
  const l = Math.hypot(dx, dz)
  let t = 1
  while (t > 0 && Math.hypot(px + dx * t - x, pz + dz * t - z) > reach) t -= 0.05
  t = Math.max(0, t)
  const left = near > n - 6 ? 0 : racing.left
  const tx = px + dx * t + (dz / l) * left
  const tz = pz + dz * t - (dx / l) * left
  const a = wrap(Math.atan2(tx - x, tz - z) - v.heading)
  // Bends ahead: how sharply the line turns within about 14 m of each point.
  let most = racing.top
  let way = off(near)
  for (let k = near; k < n - 1 && way < 140; k++) {
    const step = Math.hypot(line[k * 2 + 2] - line[k * 2], line[k * 2 + 3] - line[k * 2 + 1])
    if (k > near) way += step
    let turn = 0
    let run = 0
    for (let q = Math.max(1, k); q < n - 1 && run < 14; q++) {
      const h0 = Math.atan2(line[q * 2] - line[q * 2 - 2], line[q * 2 + 1] - line[q * 2 - 1])
      const h1 = Math.atan2(line[q * 2 + 2] - line[q * 2], line[q * 2 + 3] - line[q * 2 + 1])
      turn += wrap(h1 - h0)
      run += Math.hypot(line[q * 2 + 2] - line[q * 2], line[q * 2 + 3] - line[q * 2 + 1])
    }
    const bend = Math.sqrt(racing.grip / Math.max(1e-3, Math.abs(turn) / Math.max(14, run)))
    most = Math.min(most, Math.sqrt(bend * bend + 2 * racing.brake * Math.max(0, way - 4)))
  }
  if (Math.abs(a) > 1.2) most = Math.min(most, 5)
  // The last point is a gate to pass, not a place to circle.
  if (off(n - 1) < 45 && near > n - 12)
    most = Math.min(most, Math.abs(a) > 0.5 ? 3.5 : 6 + off(n - 1) * 0.4)
  // Against a wall: back off with the wheel turned the other way, as anyone would.
  if (Math.abs(v.speed) < 0.8 && most > 2) wedged.t += g.time - wedged.last
  else wedged.t = Math.max(0, wedged.t - (g.time - wedged.last))
  wedged.last = g.time
  if (wedged.t > 2) {
    wedged.t = -1
    wedged.until = g.time + 1.3
  }
  if (g.time < wedged.until) {
    steer(clamp(a * 2, -1, 1))
    pedal(-1)
    return
  }
  steer(clamp(-a * 2.4, -1, 1))
  pedal(clamp((most - speed) * 0.5, -1, 1))
  if (pad.analog) press(5, 0)
}
const wedged = { t: 0, last: 0, until: 0 }
/** The middle of the road from here to a place, as x, z pairs every 6 m. */
export function lane(x: number, z: number, heading: number, fx: number, fz: number) {
  const r = new Route()
  if (!r.plan(g.world, g.nav, { x, z }, heading, { x: fx, z: fz })) return null
  const at = { x: 0, z: 0, dx: 0, dz: 1, half: 3, pace: 0 }
  const out: number[] = []
  for (let s = 0; s < r.length; s += 6) {
    r.at(s, at)
    out.push(at.x, at.z)
  }
  return out
}
