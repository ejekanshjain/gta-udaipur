import * as THREE from 'three'
import { ROAD, type World } from '../../world/data'
import { clearSky } from '../clock'
import { Route, spot } from '../driver'
import type { Game } from '../game'
import type { Script } from '../missions/script'
import { store } from '../store'
import { sweep } from './races'
import type { Outcome } from './types'

type Run = (m: Script) => Promise<Outcome>

const DONE: Outcome = { score: 1 }
const A = spot()

/** Takes the fare, or sends you away. */
function fare(m: Script, n: number) {
  if (m.g.money < n) m.fail(`The ticket costs ₹${n}.`)
  m.g.pay(-n)
}

/** Waits for a test, or for Space, which skips the rest. Returns whether you skipped. */
async function until(m: Script, test: () => boolean) {
  let skip = false
  const from = m.clock
  store.set({ play: { keys: [['Skip the ride', 'Space']] } })
  await m.until(() => {
    if (m.clock - from > 1.2 && m.g.input.hit('jump')) skip = true
    return skip || test()
  })
  store.set({ play: null })
  return skip
}

/** Sets you down at the end of a ride. After a skip, the new place loads first. */
async function arrive(m: Script, skipped: boolean, x: number, z: number, heading: number) {
  const { g } = m
  const p = g.player
  p.carried = null
  p.frozen = false
  p.person.root.visible = true
  p.person.pose(null)
  if (p.vehicle) p.place(p.pos.x, p.pos.z, heading)
  if (skipped || Math.hypot(p.pos.x - x, p.pos.z - z) > 90) await g.travel(x, z, heading)
  // Looks for the floor from above, because a boat sits lower than the lawn it lands you on.
  else p.place(x, z, heading, g.surface(x, z, g.ground.at(x, z) + 6))
}

const TALK = [
  'On your right, the lake your phone will make look bluer.',
  'That white one is the Lake Palace. One night costs a scooter.',
  'Jag Mandir ahead. A prince hid there from his father. Relatable.',
  'Please do not touch the water. The water has seen things.'
]

const ropeway =
  (up: boolean): Run =>
  async m => {
    const { g } = m
    fare(m, 80)
    const p = g.player
    const cabin = g.cables.board(up)
    p.frozen = true
    p.person.root.visible = false
    const seat = { x: 0, y: 0, z: 0, heading: cabin.h, distance: 8.5, height: 2.2 }
    const follow = () => {
      seat.x = cabin.x
      seat.y = cabin.y
      seat.z = cabin.z
    }
    follow()
    p.carried = seat
    g.camera.snap({ ...p.focus, heading: cabin.h + (up ? 2.5 : -0.6) })
    m.always(follow)
    g.sound.play('doorClose')
    const end = up ? { x: 548, z: 1132 } : { x: 318, z: 977 }
    let still = 0
    let last = cabin.x
    let skipped = false
    try {
      skipped = await until(m, () => {
        g.sound.loop('cabin', 'ropeway', 0.8, p.pos)
        still = Math.abs(cabin.x - last) < 0.002 && m.clock > 12 ? still + 1 : 0
        last = cabin.x
        return still > 20
      })
    } finally {
      g.sound.loop('cabin', 'ropeway', 0, p.pos)
    }
    await arrive(m, skipped, end.x, end.z, up ? 0.5 : 3)
    return DONE
  }

const bus: Run = async m => {
  const { g } = m
  fare(m, 20)
  const r = g.world.nearestRoad(1690, 60, 60, e => g.world.edgeClass[e] <= 4)
  const at = r ?? { x: 1690, z: 60, dx: 0, dz: 1 }
  const course = new Route()
  course.course(g.world, g.nav, [
    [1690, 60],
    [1320, -330],
    [1137, -965],
    [646, -1531],
    [760, -2700]
  ])
  course.at(12, A)
  sweep(g, at.x, at.z, 26)
  const v = m.vehicle('bus', A.x, A.z, Math.atan2(A.dx, A.dz))
  const driver = m.actor('driver', v.position.x, v.position.z, 0)
  m.seat(driver, v, 0)
  const looks = g.people.crowdFor('modern')
  for (let i = 2; i < Math.min(6, v.spec.seats.length); i++)
    m.seat(m.actor(looks[(i * 3) % looks.length], v.position.x, v.position.z, 0), v, i)
  const p = g.player
  p.sit(v, 1)
  g.camera.snap(p.focus)
  const end = { x: 1e5, z: 1e5 }
  const d = m.chase(
    v,
    () => end,
    () => 9
  )
  d.follow(course)
  d.nerve = 0.55
  d.pace = 1
  g.sound.play('hornBus', { at: v.position })
  let off = false
  m.always(() => {
    if (p.vehicle !== v && p.state !== 'boarding') off = true
  })
  const skipped = await until(m, () => off || d.done > course.length - 14)
  m.halt(v)
  // Getting off in the middle of the road is a proud local habit.
  if (off) return DONE
  course.at(course.length - 6, A)
  const k = m.kerb(A.x, A.z)
  await arrive(m, skipped, k.x, k.z, k.heading)
  return DONE
}

const boat: Run = async m => {
  const { g } = m
  fare(m, 300)
  // The last boat waits for the sun, so you see it set over the lake and not over your shoulder in the dark.
  const { sky } = g.view
  if (sky.hour < 16.8 || sky.hour > 17.6) await clearSky(g, 16.8)
  const course = new Route()
  course.open(
    [
      [-215, -262],
      [-262, -120],
      [-330, -90],
      [-480, -20],
      [-560, 160],
      [-540, 420],
      [-500, 650],
      [-440, 860]
    ],
    8,
    12
  )
  course.at(4, A)
  const v = m.vehicle('tourBoat', A.x, A.z, Math.atan2(A.dx, A.dz))
  const pilot = m.actor('boatman', v.position.x, v.position.z, 0)
  m.seat(pilot, v, 0)
  const looks = g.people.crowdFor('tourist')
  for (let i = 2; i < Math.min(6, v.spec.seats.length); i++)
    m.seat(m.actor(looks[i % looks.length], v.position.x, v.position.z, 0), v, i)
  const p = g.player
  p.sit(v, 1)
  g.camera.snap(p.focus)
  const end = { x: 1e5, z: 1e5 }
  const d = m.chase(
    v,
    () => end,
    () => 20
  )
  d.nerve = 1
  d.follow(course)
  let said = 0
  m.always(() => {
    if (said < TALK.length && d.done > 60 + said * 260)
      void m.say('Boatman', TALK[said++], null).catch(() => {})
  })
  const skipped = await until(m, () => d.done > course.length - 8 || p.vehicle !== v)
  m.halt(v)
  await arrive(m, skipped, -455, 930, 0)
  return DONE
}

/** The railway line from a point, followed for some metres by the straightest track. */
export function track(w: World, x: number, z: number, metres: number) {
  const rail = (e: number) => w.edgeClass[e] === ROAD.rail
  const at = w.nearestRoad(x, z, 200, rail)
  if (!at) return []
  const pts: [number, number][] = []
  const lay = (e: number, from: number) => {
    const a = w.edgeStart[e]
    const b = w.edgeStart[e + 1]
    const own: [number, number][] = []
    for (let i = a; i < b; i++) own.push([w.pts[i * 2], w.pts[i * 2 + 1]])
    if (w.edgeA[e] !== from) own.reverse()
    pts.push(...(pts.length ? own.slice(1) : own))
  }
  let e = at.edge
  let n = w.edgeB[e]
  let long = 0
  const seen = new Set<number>()
  while (long < metres) {
    lay(e, n)
    seen.add(e)
    long += w.edgeLen[e]
    n = w.edgeA[e] === n ? w.edgeB[e] : w.edgeA[e]
    const [p, q] = pts.slice(-2)
    let best = -1
    let score = 0.5
    for (const o of w.edgesAt(n)) {
      if (!rail(o) || seen.has(o)) continue
      const i = w.edgeA[o] === n ? w.edgeStart[o] + 1 : w.edgeStart[o + 1] - 2
      const [bx, bz] = [w.pts[i * 2] - q[0], w.pts[i * 2 + 1] - q[1]]
      const [ax, az] = [q[0] - p[0], q[1] - p[1]]
      const c = (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1)
      if (c > score) {
        score = c
        best = o
      }
    }
    if (best < 0) break
    e = best
  }
  return pts
}

const train: Run = async m => {
  const { g } = m
  fare(m, 30)
  const course = new Route()
  course.open(track(g.world, 1650, 840, 4900), 2, 20)
  const cars = g.fleet.train
  const home = cars.map(c => ({ at: c.at.clone(), turn: c.turn.clone() }))
  const front = course.find(1650, 840, 0, 600).s
  // Each carriage keeps its distance from the front of the engine.
  const back = cars.map(c => Math.hypot(c.at.x - 1650, c.at.z - 840))
  const lift = cars.map(c => c.at.y - g.ground.at(c.at.x, c.at.z))
  const Y = new THREE.Vector3(0, 1, 0)
  const p = g.player
  let s = front
  let speed = 0
  let clack = 0
  const last = course.length - 60
  const seat = { x: 0, y: 0, z: 0, heading: 0, distance: 17, height: 5.4 }
  p.frozen = true
  p.person.root.visible = false
  const run = (dt: number) => {
    const left = last - s
    speed = Math.max(0, Math.min(19, speed + dt * 0.9, Math.sqrt(1.5 * Math.max(0, left))))
    s = Math.min(last, s + speed * dt)
    clack += speed * dt
    if (clack > 13) {
      clack = 0
      g.sound.play('step', { gain: 0.5, rate: 0.55 })
    }
    cars.forEach((c, i) => {
      course.at(s - back[i], A)
      c.at.set(A.x, g.ground.at(A.x, A.z) + lift[i], A.z)
      c.turn.setFromAxisAngle(Y, Math.atan2(A.dx, A.dz))
      if (i !== 2) return
      seat.x = A.x
      seat.y = c.at.y
      seat.z = A.z
      seat.heading = Math.atan2(A.dx, A.dz)
    })
  }
  run(0)
  p.carried = seat
  g.camera.snap({ ...p.focus, heading: seat.heading + 0.5 })
  m.always(run)
  g.sound.play('hornTruck', { gain: 1.2, rate: 0.62 })
  try {
    const skipped = await until(m, () => s >= last - 0.5)
    course.at(last, A)
    const k = m.kerb(A.x + 25, A.z + 25)
    await arrive(m, skipped, k.x, k.z, k.heading)
  } finally {
    cars.forEach((c, i) => {
      c.at.copy(home[i].at)
      c.turn.copy(home[i].turn)
    })
  }
  return DONE
}

/** Undoes whatever a ride did to you when it is called off halfway. */
export function getOff(g: Game) {
  g.player.carried = null
  g.player.person.root.visible = true
}

const safe =
  (run: Run): Run =>
  async m => {
    // The driver answers for the driving, not you.
    m.g.police.enabled = false
    try {
      return await run(m)
    } finally {
      getOff(m.g)
    }
  }

export const RIDE_RUNS: Record<string, Run> = {
  'ride-up': safe(ropeway(true)),
  'ride-down': safe(ropeway(false)),
  'ride-bus': safe(bus),
  'ride-boat': safe(boat),
  'ride-train': safe(train)
}
