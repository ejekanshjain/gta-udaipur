import * as THREE from 'three'
import type { Vehicle, VehicleKind } from '../../vehicles'
import { ROAD } from '../../world/data'
import { pick } from '../../world/rand'
import type { Game } from '../game'
import type { Script } from '../missions/script'
import type { Npc } from '../npc'
import { areaAt } from '../roads'
import { store } from '../store'
import { mount, sweep } from './races'
import { tow } from './tow'
import { live, type Outcome } from './types'

/** Where the road meets the hospital. The building itself stands 75 m further in. */
export const HOSPITAL_GATE = { x: 830, z: -1318 }

type Keep = (o: Outcome) => void
type Run = (m: Script, keep: Keep) => Promise<Outcome>

const V = new THREE.Vector3()

/** Metres by road between two places. */
function byRoad(g: Game, x0: number, z0: number, x1: number, z1: number) {
  const l = g.nav.line(x0, z0, x1, z1)
  if (!l) return Number.POSITIVE_INFINITY
  let d = 0
  for (let i = 2; i < l.length; i += 2) d += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1])
  return d
}

/** A street corner between two distances from a point, wide enough to stop at. */
export function corner(g: Game, x: number, z: number, near: number, far: number, wide = 4.4) {
  const w = g.world
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2
    const r = near + Math.random() * (far - near)
    const at = w.nearestRoad(
      x + Math.cos(a) * r,
      z + Math.sin(a) * r,
      120,
      e => w.edgeClass[e] <= ROAD.street && w.edgeWidth[e] >= wide
    )
    if (!at) continue
    const d = Math.hypot(at.x - x, at.z - z)
    if (d < near * 0.75 || d > far * 1.2) continue
    // It must be a place you can drive to without a long way round water or walls.
    if (byRoad(g, x, z, at.x, at.z) < d * 1.9 + 120) return at
  }
  return null
}

/** Puts the hero at the wheel of a work vehicle: the one they sit in, or a fresh one on the street next to a place. */
function hire(m: Script, kind: VehicleKind, x: number, z: number, color?: number) {
  const { g } = m
  const mine = g.player.inVehicle ? g.player.vehicle : null
  let v = mine?.kind === kind && !mine.wrecked && mine.health > 0.5 ? mine : null
  if (!v) {
    const r = g.world.nearestRoad(x, z, 80, e => g.world.edgeClass[e] <= 5)
    const at = r ?? { x, z, dx: 0, dz: 1 }
    sweep(g, at.x, at.z, 14)
    v = m.vehicle(kind, at.x, at.z, Math.atan2(at.dx, at.dz), { color })
  }
  const work = v
  m.tough(work, 0.45)
  mount(g, work)
  m.failIf(() => work.wrecked, `The ${work.spec.name} is a wreck.`)
  let away = 0
  m.always(dt => {
    away = g.player.vehicle === work || g.player.state === 'boarding' ? 0 : away + dt
    if (away > 25) m.lose('You walked off the job.')
  })
  return work
}

/** Anyone who fits the area and is grown up. */
const local = (g: Game, x: number, z: number) =>
  pick(
    g.people.crowdFor(g.crowd.areaKind(x, z)).filter(l => !g.people.info(l).child),
    Math.random()
  )

/** Brings someone to a vehicle door and into a seat. Gives up walking after a while, so nobody gets stuck. */
async function climbIn(m: Script, n: Npc, v: Vehicle, seat: number) {
  const { g } = m
  const from = m.clock
  n.person.stop()
  const d = v.spec.seats[seat].door
  await m.until(() => {
    V.copy(d).applyQuaternion(v.quaternion).add(v.position)
    n.moveTo(V.x, V.z, 2.6, 1 / 60)
    return Math.hypot(n.pos.x - V.x, n.pos.z - V.z) < 0.7 || m.clock - from > 6
  })
  m.seat(n, v, seat)
  g.sound.play('doorClose', { at: v.position })
}

/** A quick patch-up between rounds, so an old dent does not end a good run. */
const mend = (v: Vehicle) => {
  v.health = Math.min(1, v.health + 0.25)
}

/** Lets a passenger out for good. */
function climbOut(m: Script, n: Npc) {
  m.unseat(n)
  n.keep = false
  n.team = 'civilian'
  n.mood = 'calm'
}

const hud = (value: string, small: string, rows: [string, string][] = [], label?: string) =>
  store.set({ play: { big: { value, small }, rows, ...(label ? { meter: { label } } : {}) } })

/** Rounds of patients, one more each time. */
const ambulance: Run = async (m, keep) => {
  const { g } = m
  const base = HOSPITAL_GATE
  const v = hire(m, 'ambulance', base.x, base.z)
  v.siren = true
  let earned = 0
  let saved = 0
  // Knocks shake the patients and take seconds off their clock.
  let health = v.health
  let riding = 0
  m.always(() => {
    if (v.health < health - 0.012 && riding) {
      const cost = Math.min(9, (health - v.health) * 90)
      m.timer(Math.max(1, m.left - cost))
      g.activities.banner('', `Careful! −${cost.toFixed(0)}s`, 'bad')
    }
    health = v.health
  })
  for (let level = 1; ; level++) {
    const count = Math.min(3, Math.ceil(level / 2))
    hud(`${level}`, 'Round', [['Saved', `${saved}`]])
    const spots = Array.from({ length: count }, () =>
      corner(g, base.x, base.z, 250 + level * 60, 500 + level * 170)
    ).filter(s => s !== null)
    const sick = spots.map(s => {
      const k = m.kerb(s.x, s.z)
      const n = m.actor(local(g, k.x, k.z), k.x, k.z, k.heading)
      n.person.feel('worried')
      n.person.play('sit', { loop: true })
      return { n, s }
    })
    let way = 0
    let last = base as { x: number; z: number }
    for (const { s } of [...sick, { s: base }]) {
      way += byRoad(g, last.x, last.z, s.x, s.z)
      last = s
    }
    m.timer(50 + way / (7.5 + level * 0.4) + count * 12)
    riding = 0
    for (const { n, s } of sick) {
      const left = sick.length - riding
      await m.goTo(s.x, s.z, {
        radius: 9,
        stop: true,
        vehicle: v,
        text: left > 1 ? `Pick up ${left} patients` : 'Pick up the patient',
        label: 'Patient',
        kind: 'hospital'
      })
      await climbIn(m, n, v, Math.min(1 + riding, v.spec.seats.length - 1))
      riding++
    }
    await m.goTo(base.x, base.z, {
      radius: 12,
      stop: true,
      vehicle: v,
      text: 'Get them to the hospital',
      label: 'Hospital',
      kind: 'hospital'
    })
    const spare = m.left
    m.timer(null)
    for (const { n } of sick) {
      climbOut(m, n)
      n.person.play('namaste')
    }
    riding = 0
    saved += sick.length
    const pay = Math.round(60 * sick.length + spare * 2 + level * 20)
    earned += pay
    g.pay(pay)
    g.activities.banner(`Round ${level} Done`, `${sick.length} saved  +₹${pay}`, 'good')
    g.activities.progress.add('patients', sick.length)
    mend(v)
    keep({ score: level, earned, lines: [['Patients saved', `${saved}`]] })
    if (level >= 12) return { score: level, earned, lines: [['Patients saved', `${saved}`]] }
    await m.wait(2.4)
  }
}

const CROOKS: [string, VehicleKind][] = [
  ['Chain snatchers', 'commuter'],
  ['Idol thieves', 'hatch'],
  ['Sand mafia', 'bolero'],
  ['Fake ticket gang', 'auto'],
  ['Liquor runners', 'sedan'],
  ['Car thieves', 'fortuner'],
  ['Contract goons', 'thar'],
  ['The getaway crew', 'sports']
]

/** Chases in a borrowed police jeep. */
const police: Run = async (m, keep) => {
  const { g } = m
  g.police.enabled = false
  const v = hire(m, 'police', 420, -1120)
  v.siren = true
  if (!g.combat.ammo.pistol.owned) g.combat.give('pistol', 36)
  let earned = 0
  for (let level = 1; ; level++) {
    const [name, kind] = CROOKS[(level - 1) % CROOKS.length]
    hud(`${level}`, 'Chase', [['Wanted', name]])
    const at = await find(m, () => corner(g, v.position.x, v.position.z, 70, 150))
    const car = m.vehicle(kind, at.x, at.z, Math.atan2(at.dx, at.dz))
    car.soak = Math.min(0.45, level * 0.05)
    const crew = 1 + Math.min(car.spec.seats.length - 1, Math.floor(level / 2))
    const men = Array.from({ length: Math.min(3, crew) }, (_, i) => {
      if (i && level > 2) return m.gunner('enforcer', car, i, 0.05 + level * 0.012)
      const n = m.actor('enforcer', car.position.x, car.position.z, 0)
      m.seat(n, car, i)
      return n
    })
    const goal = new THREE.Vector3()
    let fresh = -1
    const d = m.chase(car, () => goal)
    d.ram = false
    d.nerve = 0.46 + Math.min(0.42, level * 0.045)
    d.pace = 1.25 + level * 0.1
    const flee = () => {
      // Always run for a corner that leads away from you.
      const away = Math.atan2(car.position.x - v.position.x, car.position.z - v.position.z)
      const far = 500 + Math.random() * 500
      const a = away + (Math.random() - 0.5) * 1.6
      const r = g.world.nearestRoad(
        car.position.x + Math.sin(a) * far,
        car.position.z + Math.cos(a) * far,
        400,
        e => g.world.edgeClass[e] <= ROAD.street
      )
      if (r) goal.set(r.x, 0, r.z)
      fresh = m.clock + 14
    }
    flee()
    const stop = m.track(car, 'enemy', name)
    m.objective(`Stop the ${car.spec.name}`)
    m.timer(110 + level * 5)
    let pinned = 0
    let away = 0
    // They drive off gently until they notice you.
    const from = m.clock
    d.cap = 7
    await m.until(() => {
      if (m.clock > fresh || d.arrived) flee()
      const close = car.position.distanceTo(v.position)
      live.meter = 1 - Math.max(0, (car.health - 0.42) / 0.58)
      if (d.cap < 99 && (close < 35 || m.clock - from > 8)) d.cap = 99
      away = close > 420 ? away + 1 / 60 : 0
      if (away > 8) m.lose('They got away.')
      pinned = Math.abs(car.speed) < 1 && close < 9 ? pinned + 1 / 60 : 0
      const down = 'fallen' in car.sim && car.sim.fallen === true && close < 25
      return down || car.health < 0.42 || car.wrecked || pinned > 1.5
    })
    stop()
    m.timer(null)
    m.halt(car)
    m.objective('')
    for (const n of men) {
      if (n.gone || !n.alive) continue
      m.unseat(n)
      n.keep = false
      n.team = 'civilian'
      n.person.play('handsUp', { loop: true })
    }
    const pay = 150 + level * 60
    earned += pay
    g.pay(pay)
    g.activities.progress.add('crooks')
    g.activities.banner('Got Them', `${name}  +₹${pay}`, 'good')
    keep({ score: level, earned })
    mend(v)
    if (level >= 12) return { score: level, earned }
    await m.wait(3.5)
    for (const n of men) if (!n.gone && n.alive) n.setMood('flee')
  }
}

/** Keeps asking for a place until there is one. */
async function find<T>(m: Script, f: () => T | null): Promise<T> {
  for (;;) {
    const t = f()
    if (t) return t
    await m.wait(0.5)
  }
}

const THANKS = [
  'Shukriya beta. Tell Sushila less salt.',
  'On time! My husband owes me ten rupees.',
  'Is there achar? There is achar. Good.',
  'Leave it with the peon. No, not him.',
  'You are new. The last boy ate one.',
  'Still steaming. You may come to my wedding.'
]

/** Hot lunches by scooter. */
const tiffin: Run = async (m, keep) => {
  const { g } = m
  const v = hire(m, 'scooter', 1050, -640, 0xd8402c)
  let earned = 0
  let heat = 1
  let hot = false
  let last = V.clone().set(0, 0, 0)
  const vel = new THREE.Vector3()
  m.always(dt => {
    if (!hot) return
    // Heat fades with time. Hard knocks and landings spill the dal.
    heat -= dt * cool
    vel.copy(v.body.linvel() as THREE.Vector3)
    const jolt = vel.distanceTo(last)
    if (jolt > 2.6 && last.lengthSq() > 0.1) {
      heat -= Math.min(0.16, jolt * 0.018)
      g.activities.banner('', 'Dal overboard!', 'bad')
    }
    last = last.copy(vel)
    live.meter = heat
    if (heat <= 0) m.lose('The tiffin went cold, and Sushila heard about it.')
  })
  let cool = 0
  for (let n = 1; ; n++) {
    hud(`${n}`, 'Tiffin', [['Earned', `₹${earned}`]], 'Hot')
    const far = 160 + n * 45
    const at = await find(m, () => corner(g, v.position.x, v.position.z, far * 0.6, far + 120, 3))
    const k = m.kerb(at.x, at.z)
    const who = m.actor(local(g, k.x, k.z), k.x, k.z, k.heading)
    who.person.play('wave', { loop: true })
    heat = 1
    cool = 1 / (24 + (m.road(at.x, at.z) / 8.4) * Math.max(0.72, 1 - n * 0.018))
    last.set(0, 0, 0)
    hot = true
    await m.goTo(at.x, at.z, {
      radius: 6,
      stop: true,
      vehicle: v,
      text: 'Deliver the tiffin while it is hot',
      label: 'Tiffin'
    })
    hot = false
    who.person.stop('wave')
    who.person.play('namaste')
    who.keep = false
    who.team = 'civilian'
    who.mood = 'calm'
    const pay = Math.round(25 + n * 4 + heat * 45)
    earned += pay
    g.pay(pay)
    g.activities.progress.add('tiffins')
    const man = g.people.info(who.look).sex === 'm'
    if (!man || Math.random() < 0.5 || !g.talk.tell('fare', 'tiffin', who.pos))
      void m.say('Customer', pick(THANKS, Math.random())).catch(() => {})
    keep({ score: n, earned })
    if (n >= 20) return { score: n, earned }
    await m.wait(1.2)
  }
}

const SIGHTS: [name: string, x: number, z: number, fact: string][] = [
  [
    'Hanuman Ghat',
    -300,
    -430,
    'Hanuman Ghat, the quiet side. People come here to look at the side you came from.'
  ],
  [
    'Ambrai Ghat',
    -300,
    -170,
    'Ambrai Ghat. Order chai, look back at the palace, and forget what you paid for the chai.'
  ],
  [
    'City Palace',
    -205,
    -20,
    'The City Palace. Udai Singh began it in 1559, and 22 Maharanas kept adding rooms.'
  ],
  [
    'Lake Palace',
    -430,
    40,
    'Jag Niwas covers its whole island. Built in 1746 as a summer palace, so the marble seems to float.'
  ]
]

/** A guided boat tour. The score is what the guests write in the visitors' book. */
const tour: Run = async m => {
  const { g } = m
  const v = m.vehicle('tourBoat', -196, -372, 2.6)
  mount(g, v)
  m.failIf(() => v.wrecked, 'The boat is a wreck.')
  m.failIf(() => g.player.vehicle !== v, 'You left your guests in the middle of the lake.')
  const looks = g.people.crowdFor('tourist').filter(l => !g.people.info(l).child)
  const seats = v.spec.seats.length
  for (let i = 1; i < Math.min(seats, 5); i++) {
    const n = m.actor(looks[i % looks.length], v.position.x, v.position.z, 0)
    m.seat(n, v, i)
  }
  let joy = 0.8
  let health = v.health
  let heading = v.heading
  m.always(dt => {
    // Hard turns wet their shoes, and bumps scare them.
    const turn = Math.abs(Math.atan2(Math.sin(v.heading - heading), Math.cos(v.heading - heading)))
    heading = v.heading
    if (turn / Math.max(dt, 1e-3) > 0.75 && Math.abs(v.speed) > 3) joy -= dt * 0.06
    if (v.health < health - 0.004) {
      joy -= 0.09
      g.activities.banner('', 'The guests scream', 'bad')
      g.sound.play('gasp', { at: v.position })
    }
    health = v.health
    joy -= dt * 0.0006
    joy = Math.max(0, Math.min(1, joy))
    live.meter = joy
    if (joy <= 0.12) m.lose('The guests demand their money back.')
  })
  let seen = 0
  await m.say('You', 'Khamma ghani, and welcome aboard. Keep your hands in and your phones dry.')
  for (const [name, x, z, fact] of SIGHTS) {
    hud(`${seen + 1} / ${SIGHTS.length}`, 'Sight', [['Next', name]], 'Happy guests')
    const spot = open(g, x, z)
    await m.goTo(spot.x, spot.z, {
      radius: 26,
      vehicle: v,
      text: `Take them past ${name}`,
      label: name
    })
    // Slow down, or the story is lost in the noise of the motor.
    m.objective('Slow down while they take photos')
    const from = m.clock
    let calm = 0
    void m.say('You', fact).catch(() => {})
    await m.until(() => {
      if (Math.abs(v.speed) < 3.4) calm += 1 / 60
      return calm > 4.5 || m.clock - from > 12
    })
    m.objective('')
    joy = Math.min(1, joy + (calm > 4 ? 0.09 : -0.05))
    g.sound.play('cameraClick')
    seen++
  }
  await m.goTo(-196, -372, {
    radius: 16,
    stop: true,
    vehicle: v,
    text: 'Bring them back to Gangaur Ghat',
    label: 'Gangaur Ghat'
  })
  const score = Math.round(joy * 100)
  const tip = Math.round(joy * 400)
  g.pay(tip)
  g.activities.progress.add('tours')
  return {
    score,
    earned: tip,
    lines: [
      [
        'Visitors’ book',
        score > 90 ? '“Best boat in Rajasthan”' : score > 70 ? '“Lovely, damp”' : '“It floated”'
      ]
    ]
  }
}

/** The nearest open water to a point. */
function open(g: Game, x: number, z: number) {
  for (let r = 0; r < 160; r += 8)
    for (let a = 0; a < 6.28; a += 0.5) {
      const [px, pz] = [x + Math.sin(a) * r, z + Math.cos(a) * r]
      if (g.world.shoreAt(px, pz) < -14) return { x: px, z: pz }
    }
  return { x, z }
}

/** Marble by lorry. */
const lorry: Run = async (m, keep) => {
  const { g } = m
  const v = hire(m, 'truck', 6600, 300)
  let earned = 0
  let slabs = 1
  let loaded = false
  let frail = 1
  let next = 0
  const last = new THREE.Vector3()
  const now = new THREE.Vector3()
  m.always(() => {
    now.copy(v.body.linvel() as THREE.Vector3)
    const jolt = now.distanceTo(last)
    // One knock lasts several frames and counts once.
    if (loaded && jolt > 1.7 && m.clock > next) {
      next = m.clock + 0.5
      slabs = Math.max(0, slabs - (jolt - 1.2) * 0.03 * frail)
      g.sound.play('glass', { at: v.position, gain: 0.6 })
      if (slabs <= 0) m.lose('Nothing left on the lorry but gravel.')
    }
    last.copy(now)
    live.meter = slabs
  })
  for (let n = 1; ; n++) {
    // Each load goes further than the last.
    const { x: fx, z: fz } = v.position
    const { x, z } = await find(m, () => corner(g, fx, fz, 700 + n * 250, 1100 + n * 400, 6))
    hud(`${n}`, 'Load', [['Earned', `₹${earned}`]], 'Whole slabs')
    slabs = 1
    frail = 0.5 + n * 0.12
    loaded = true
    const way = m.road(x, z)
    m.timer(85 + way / (7.5 + n * 0.4))
    await m.goTo(x, z, {
      radius: 14,
      stop: true,
      vehicle: v,
      text: `Deliver the marble to a building site in ${areaAt(x, z)}`,
      label: 'Delivery'
    })
    m.timer(null)
    loaded = false
    const pay = Math.round(way * 0.11 * (0.4 + slabs * 0.6))
    earned += pay
    g.pay(pay)
    g.activities.progress.add('loads')
    mend(v)
    g.activities.banner('Delivered', `${Math.round(slabs * 100)}% whole  +₹${pay}`, 'good')
    keep({ score: n, earned })
    if (n >= 8) return { score: n, earned }
    await m.wait(2)
    hud(`${n + 1}`, 'Load', [['Earned', `₹${earned}`]])
    // The next load waits at the nearest yard, so you never drive empty for long.
    const back = await find(m, () => corner(g, v.position.x, v.position.z, 200, 450, 6))
    await m.goTo(back.x, back.z, {
      radius: 12,
      stop: true,
      vehicle: v,
      text: 'Pick up the next load',
      label: 'Load'
    })
    g.sound.play('land', { at: v.position })
    await m.wait(1)
  }
}

/** Broken-down vehicles on a rope. */
const rope: Run = async (m, keep) => {
  const { g } = m
  const home = { x: 1389, z: -197 }
  const v = hire(m, 'thar', home.x, home.z, 0x2c5f9e)
  const kinds: VehicleKind[] = ['auto', 'alto', 'ambassador', 'tempo', 'hatch', 'bolero', 'taxi']
  let earned = 0
  for (let n = 1; ; n++) {
    hud(`${n}`, 'Tow', [['Earned', `₹${earned}`]])
    const at = await find(m, () => corner(g, home.x, home.z, 180 + n * 70, 380 + n * 130, 5))
    const side = g.world.edgeWidth[at.edge] / 2 - 1.1
    const car = m.vehicle(
      kinds[(n - 1) % kinds.length],
      at.x + at.dz * side,
      at.z - at.dx * side,
      Math.atan2(at.dx, at.dz)
    )
    m.tough(car, 0.7, 0.3)
    const owner = m.kerb(at.x, at.z)
    const who = m.actor(local(g, owner.x, owner.z), owner.x, owner.z, owner.heading)
    who.person.play('argue', { loop: true })
    m.timer(60 + (m.road(at.x, at.z) + byRoad(g, at.x, at.z, home.x, home.z)) / 8)
    await tow(m, v, car, home, () => {
      who.person.stop('argue')
      who.keep = false
      who.team = 'civilian'
      who.mood = 'calm'
    })
    const spare = m.left
    m.timer(null)
    const pay = Math.round(110 + n * 35 + spare * 1.5)
    earned += pay
    g.pay(pay)
    g.activities.progress.add('tows')
    mend(v)
    g.activities.banner('Towed', `${car.spec.name}  +₹${pay}`, 'good')
    keep({ score: n, earned })
    if (n >= 8) return { score: n, earned }
    await m.wait(1.5)
  }
}

export const JOB_RUNS: Record<string, Run> = {
  'job-ambulance': ambulance,
  'job-police': police,
  'job-tiffin': tiffin,
  'job-tour': tour,
  'job-lorry': lorry,
  'job-tow': rope
}
