import * as THREE from 'three'
import type { Vehicle, VehicleKind } from '../../vehicles'
import { type Driver, Route, spot } from '../driver'
import type { Game } from '../game'
import type { Script } from '../missions/script'
import { type Blip, store } from '../store'
import { countdown, Gates, gatesOf, progressAt } from './course'
import { show } from './progress'
import type { RaceSpec } from './races.data'
import { live, type Outcome } from './types'

const NAMES = ['Bablu Toofan', 'Chhotu Express', 'Rana Nitro', 'Lala Brakefail', 'Kishan Bullet']
const A = spot()
const FAR = 1e5

interface Rival {
  name: string
  v: Vehicle
  d: Driver
  blip: Blip
  /** Race time at the finish, or null while still running. */
  time: number | null
  /** Share of the machine's top speed they dare to use. */
  nerve: number
  /** The next lapse, and when they recover from it. */
  slipAt: number
  slipTo: number
}

/** Lays the course, laps included. */
export function lay(g: Pick<Game, 'world' | 'nav'>, r: Pick<RaceSpec, 'stops' | 'open' | 'laps'>) {
  const c = new Route()
  const laps = r.laps ?? 1
  const all = [...r.stops]
  for (let i = 1; i < laps; i++) all.push(...r.stops.slice(1))
  // The course carries on past the finish, so nobody brakes for the line.
  if (r.open) c.open(all, r.open, 40)
  else c.course(g.world, g.nav, all)
  return c
}

/** Takes parked cars and traffic off a stretch of road, so the grid has room. keep stays. */
export function sweep(
  g: Game,
  x: number,
  z: number,
  radius: number,
  keep: ReadonlySet<Vehicle> = new Set()
) {
  for (const v of [...g.fleet.all]) {
    if (v === g.player.vehicle || v.kind === 'airliner' || keep.has(v)) continue
    if (Math.hypot(v.position.x - x, v.position.z - z) > radius) continue
    g.traffic.release(v, false)
    g.fleet.remove(v)
  }
}

/** Puts you at the controls of a vehicle, whatever you were doing. */
export function mount(g: Game, v: Vehicle) {
  const p = g.player
  if (p.vehicle === v) return
  if (p.vehicle) p.place(p.pos.x, p.pos.z, p.heading)
  p.sit(v)
  g.camera.snap(p.focus)
}

/** A street race against drivers who fight for the lead and make mistakes. */
export async function race(m: Script, r: RaceSpec): Promise<Outcome> {
  const { g } = m
  const p = g.player
  const course = lay(g, r)
  const size = r.field.length + 1
  // Trolleys and buses need the whole road.
  const wide = r.ride === 'tractor' || r.ride === 'bus'
  const pair = !wide && (!!r.open || course.at(20, A).half > 2.6)
  const long = Math.max(
    ...[r.ride, ...r.field].map(k => (k === 'bus' ? 12 : k === 'tractor' ? 11 : 6.5))
  )
  const line = Math.ceil(size / (pair ? 2 : 1)) * long + 4
  const lap = (course.length - (r.open ? 0 : 6) - line) / (r.laps ?? 1)
  const end = course.length - (r.open ? 0 : 6)
  const gates = gatesOf(course, line, end, r.gates ?? 230)
  /** The grid fills from the front. You start last. */
  const slot = (i: number) => {
    const row = pair ? Math.floor(i / 2) : i
    course.at(line - 3 - row * long, A)
    const side = pair ? A.half * 0.48 * (i % 2 ? -1 : 1) : 0
    return { x: A.x + A.dz * side, z: A.z - A.dx * side, h: Math.atan2(A.dx, A.dz) }
  }
  course.at(line, A)
  if (Math.hypot(p.pos.x - A.x, p.pos.z - A.z) > 200) await g.travel(A.x, A.z, p.heading)
  const mine =
    p.inVehicle && p.vehicle && r.own?.includes(p.vehicle.kind) && !p.vehicle.wrecked
      ? p.vehicle
      : null
  course.at(line * 0.5, A)
  sweep(g, A.x, A.z, line + 25)
  // Nothing parked blocks the first bends.
  for (let s = line + 30; s < line + 200; s += 30) {
    course.at(s, A)
    sweep(g, A.x, A.z, 20)
  }
  const put = (kind: VehicleKind, i: number) => {
    const s = slot(i)
    const v = m.vehicle(kind, s.x, s.z, s.h)
    m.tough(v, 0.55, 0.3)
    return v
  }
  const me = mine ?? put(r.ride, size - 1)
  if (mine) {
    const s = slot(size - 1)
    mine.place(s.x, g.surface(s.x, s.z) + 0.3, s.z, s.h)
  }
  mount(g, me)
  p.frozen = true
  const looks = g.people.crowdFor('modern').filter(l => {
    const i = g.people.info(l)
    return !i.child && i.sex === 'm'
  })
  const rivals: Rival[] = r.field.map((kind, i) => {
    const v = put(kind, i)
    const who = m.actor(looks[(i * 3 + 1) % looks.length], v.position.x, v.position.z, v.heading)
    m.seat(who, v, 0)
    const d = m.chase(
      v,
      () => FINISH,
      () => 35
    )
    const nerve = r.skill * (1 - i * 0.022) * (kind === r.ride ? 1 : 1.02)
    d.follow(course)
    d.cap = 0
    const blip: Blip = { id: `rival-${i}`, x: 0, z: 0, kind: 'enemy', label: NAMES[i] }
    g.activities.marks.push(blip)
    return {
      name: NAMES[i],
      v,
      d,
      blip,
      time: null,
      nerve,
      slipAt: 8 + Math.random() * 14,
      slipTo: 0
    }
  })
  const field = new Set([me, ...rivals.map(k => k.v)])
  let taunts = 3
  let tauntAt = 0
  /** The closest rival has something to say, a few times in a race. */
  const taunt = () => {
    if (!taunts || m.clock < tauntAt) return
    for (const k of rivals)
      if (k.v.position.distanceTo(p.pos) < 18) {
        taunts--
        tauntAt = m.clock + 40
        g.talk.tell('rival', 'race', k.v.position, true, 1.5)
        return
      }
  }
  const lights = new Gates(g, gates)
  store.set({ route: course.line(r.laps ? lap + line : end) })
  let going = false
  let start = 0
  let away = 0
  /** Furthest point so far, and seconds without getting further. */
  let reached = 0
  let stuckHint = 0
  let place = size
  let at = 0
  let look = 0
  let first = Number.POSITIVE_INFINITY
  m.failIf(() => me.wrecked, `Your ${me.spec.name} is a wreck.`)
  const hud = () =>
    store.set({
      play: {
        big: { value: `${place} / ${size}`, small: 'Position' },
        clock: true,
        rows: [
          ...(r.laps
            ? [
                ['Lap', `${Math.min(r.laps, 1 + Math.floor(at / lap))} / ${r.laps}`] as [
                  string,
                  string
                ]
              ]
            : []),
          ['Gate', `${lights.next} / ${gates.length}`]
        ]
      }
    })
  m.always(dt => {
    for (const k of rivals) {
      k.blip.x = k.v.position.x
      k.blip.z = k.v.position.z
    }
    if (!going) return
    live.clock = m.clock - start
    at = progressAt(course, gates, lights.next, p.pos.x, p.pos.z)
    for (const k of rivals) pace(k, at, m.clock - start, end)
    if (m.clock > look) {
      look = m.clock + 0.25
      let n = 1
      for (const k of rivals) if (k.time !== null || k.d.done > at) n++
      if (n !== place) {
        place = n
        hud()
        taunt()
      }
      for (const k of rivals) if (k.time !== null) first = Math.min(first, k.time)
    }
    if (lights.pass(p.pos)) {
      g.sound.play('pickup', { gain: 0.8 })
      // A breather, so two falls early on do not decide a long race.
      if (p.health > 0) p.health = Math.min(100, p.health + 12)
      hud()
    }
    if (at > reached + 10) {
      reached = at
      stuckHint = 0
    }
    stuckHint += dt
    if (stuckHint > 14) {
      stuckHint = 0
      g.notify('Lost?', 'Press {R} to go back to the last gate.')
    }
    if (g.input.hit('reload') && p.state !== 'dead' && p.state !== 'down')
      back(g, me, course, lights.next ? gates[lights.next - 1].s : line, field)
    away = p.vehicle === me || p.state === 'boarding' ? 0 : away + dt
    if (away > 15) m.lose(`You left the ${me.spec.name} behind.`)
    if (Number.isFinite(first) && live.clock > first + 120)
      m.lose('The others went home without you.')
  })
  hud()
  g.sound.tension(1)
  // Officers look away from a race. They come back when it ends.
  g.police.enabled = false
  p.spared = true
  // Narrow streets jam when a whole field meets ordinary traffic.
  const crowd = g.traffic.target
  g.traffic.target = Math.round(crowd * (wide || course.at(20, A).half < 3.2 ? 0.2 : 0.55))
  try {
    await m.wait(0.6)
    await countdown(g, s => m.wait(s))
    going = true
    start = m.clock
    taunt()
    p.frozen = false
    // A clean getaway: revving as the count ends gives a small push.
    for (const k of rivals) k.d.cap = 99
    let hint = false
    await m.until(() => {
      if (away > 3 && !hint) {
        hint = true
        g.notify('Get Back In', 'Or press {R} to start again from the last gate.', 'bad')
      }
      return lights.finished
    })
  } finally {
    lights.dispose()
    g.sound.tension(0)
    g.traffic.target = crowd
  }
  const time = m.clock - start
  place = 1 + rivals.filter(k => k.time !== null).length
  hud()
  g.activities.banner(
    place === 1 ? 'Winner!' : show('place', place),
    '',
    place <= 3 ? 'good' : 'bad'
  )
  g.sound.play('cheer', { gain: 0.9 })
  const winner = rivals.find(k => k.time === first)
  await m.wait(2.2)
  if (!mine) m.keepVehicle(me)
  return {
    score: place,
    lines: [
      ['Time', show('time', time)],
      place === 1 || !winner
        ? ['Winner', 'You']
        : ['Winner', `${winner.name}, ${show('time', first)}`]
    ]
  }
}

const FINISH = { x: FAR, z: FAR }

/** Sets how hard a rival pushes. The field bunches up a little, and everyone has lapses. */
function pace(k: Rival, mine: number, clock: number, end: number) {
  const { d, v } = k
  if (k.time !== null) {
    d.cap = Math.max(0, d.cap - 0.06)
    return
  }
  const lead = d.done - mine
  d.nerve = k.nerve * THREE.MathUtils.clamp(1 - lead / 800, 0.72, 1.15)
  const bold = THREE.MathUtils.clamp(1 - lead / 500, 0.8, 1.5)
  d.grip = 10.5 * k.nerve * bold
  if (clock > k.slipAt && !k.slipTo) {
    // Half the lapses are a missed braking point, and half a moment of doubt.
    k.slipTo = clock + 1 + Math.random() * 1.4
    if (Math.random() < 0.5) d.cap = Math.max(5, v.speed * 0.6)
  }
  if (k.slipTo) {
    if (d.cap > 90) d.grip *= 1.6
    if (clock > k.slipTo) {
      k.slipTo = 0
      k.slipAt = clock + 9 + Math.random() * 20
      d.cap = 99
    }
  }
  if (d.done > end - 4) {
    k.time = clock
    d.cap = 9
  }
}

/** Sets the player back on the course at a gate, at the controls and facing the right way. */
function back(g: Game, v: Vehicle, course: Route, s: number, field: ReadonlySet<Vehicle>) {
  // Whatever held you up must not do it again.
  for (let k = 0; k <= 100; k += 20) {
    course.at(s + k, A)
    sweep(g, A.x, A.z, 13, field)
  }
  course.at(s, A)
  const wet = v.spec.class === 'boat'
  v.place(A.x, wet ? v.position.y : g.surface(A.x, A.z) + 0.3, A.z, Math.atan2(A.dx, A.dz))
  v.input.throttle = 0
  // One pulled out of a lake has to start again.
  if (v.drowned && !wet) {
    v.drowned = false
    v.flooded = 0
  }
  if (g.player.vehicle !== v) g.player.place(A.x, A.z, v.heading)
  mount(g, v)
  g.camera.snap(g.player.focus)
  g.sound.play('uiBack')
}
