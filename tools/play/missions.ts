/** What a person does in missions that need more than driving there or fighting them. */
import * as THREE from 'three'
import { live } from '../../src/game/activities/types'
import type { Npc } from '../../src/game/npc'
import type { Vehicle } from '../../src/vehicles'
import {
  board,
  dash,
  drive,
  fight,
  foes,
  game as g,
  hopOut,
  key,
  lane,
  letGo,
  look,
  mouse,
  race,
  ride,
  skill,
  special,
  store,
  tap,
  tracked,
  walk
} from './pilot'

const objective = (r: RegExp) => r.test(store.state.objective)

// Stay a good way behind Rocky, and stop when he does. Then walk up for the photo.
special.tail = (s, dt) => {
  const p = g.player
  if (objective(/photo/)) {
    const boss = s.people.find(n => (n as unknown as { look: string }).look === 'villain')
    if (p.inVehicle) hopOut()
    else if (boss) walk(boss.pos.x, boss.pos.z, dt, { near: 20 })
    return true
  }
  const d = s.drivers.find(k => k.d.rails)
  if (!d || !p.inVehicle) return false
  const v = d.d.v
  const gap = objective(/pulled over/) ? 55 : 42
  drive(v.position.x, v.position.z, dt, {
    gap,
    speed: Math.abs(v.speed),
    cap: Math.max(0, Math.abs(v.speed) + (v.position.distanceTo(p.pos) - gap) * 0.25)
  })
  return true
}

// The lathi is the point of this one.
special.lathi = (_s, dt) => {
  const near = foes(42)
  return near.length > 0 && fight(near, dt, { melee: true })
}

// Off the boat, up the lake stairs, and round the guards to the ledger.
let stairs: [number, number][] | null = null
special.pichola = (_s, dt) => {
  // Back the same way: down the steps, then to the boat at their foot.
  if (objective(/^Get back to your boat/) && g.player.state === 'foot' && !foes(30).length) {
    const at = g.player.pos
    if (Math.hypot(at.x + 435, at.z - 942.5) > 3 && at.x < -434) {
      walk(-435, 942.5, dt, { run: true, near: 1 })
      return true
    }
  }
  if (!objective(/^Leave the boat/)) {
    stairs = null
    return false
  }
  const p = g.player
  if (p.inVehicle) {
    hopOut()
    return true
  }
  if (p.state === 'boarding' || foes(42).length) return false
  stairs ??= [
    [-428.5, 934.3],
    [-435, 942.5]
  ]
  while (stairs.length && Math.hypot(stairs[0][0] - p.pos.x, stairs[0][1] - p.pos.z) < 1.4)
    stairs.shift()
  if (!stairs.length) return false
  walk(stairs[0][0], stairs[0][1], dt, { near: 0.6 })
  return true
}

// Down the quiet side of the courtyard, crouched when a guard is near.
let route: [number, number][] | null = null
special.sun = (_s, dt) => {
  if (!objective(/Sneak/)) return false
  const p = g.player.pos
  route ??= [
    [62, -160],
    [62, -100],
    [62, -30],
    [62, 20],
    [40, 34],
    [18, 38]
  ]
  while (route.length > 1 && Math.hypot(route[0][0] - p.x, route[0][1] - p.z) < 4) route.shift()
  walk(route[0][0], route[0][1], dt, { quiet: true, near: 0.8 })
  return true
}

const AT = new THREE.Vector3()
/** Stands in for a truck, so that the gun aims at it. */
const dummy = {
  alive: true,
  gone: false,
  downFor: 0,
  pos: new THREE.Vector3(),
  person: { crouch: false }
} as unknown as Npc
special.madri = (s, dt) => {
  if (!objective(/Blow up/)) return false
  const p = g.player
  if (p.inVehicle) {
    hopOut()
    return true
  }
  const near = foes(45)
  if (near.length) return fight(near, dt)
  if (g.time < thrown - 2.4) {
    letGo()
    return true
  }
  const t = s.vehicles
    .filter(v => v.kind === 'truck' && !v.wrecked)
    .sort((a, b) => a.position.distanceTo(p.pos) - b.position.distanceTo(p.pos))[0]
  if (!t) return false
  const d = t.position.distanceTo(p.pos)
  if (t.burning) {
    mouse(2, false)
    mouse(0, false)
    const h = Math.atan2(p.pos.x - t.position.x, p.pos.z - t.position.z)
    if (d < 16) walk(p.pos.x + Math.sin(h) * 8, p.pos.z + Math.cos(h) * 8, dt, { run: true })
    else letGo()
    return true
  }
  if (d > 15 || !g.clearView(p.pos, AT.copy(t.position))) {
    mouse(2, false)
    walk(t.position.x, t.position.z, dt, { near: 11, run: d > 30 })
    return true
  }
  // A sutli bomb from 14 m, then away.
  if (!g.combat.ammo.sutli.clip && !g.combat.ammo.sutli.spare) {
    dummy.pos.copy(t.position)
    return fight([dummy], dt)
  }
  if (g.combat.current !== 'sutli') g.combat.select('sutli')
  letGo()
  mouse(2, true)
  const yaw = Math.atan2(t.position.x - p.pos.x, t.position.z - p.pos.z)
  const eye = g.camera.camera.position
  look(yaw, Math.atan2(t.position.y + 0.5 - eye.y, d + 2), dt)
  if (
    Math.abs(Math.sin((yaw - g.camera.yaw) / 2)) < 0.03 &&
    g.camera.aim > 0.7 &&
    g.time > thrown
  ) {
    thrown = g.time + 4
    mouse(0, true)
  }
  return true
}
let thrown = 0

special.dabok = (s, _dt) => {
  const p = g.player
  const v = s.vehicles.find(q => q.kind === 'plane')
  if (!v || !p.inVehicle || !objective(/Ram/)) return false
  // Aim where the tail will be.
  const t = Math.min(3, v.position.distanceTo(p.pos) / 45)
  dash(
    v.position.x + Math.sin(v.heading) * v.speed * t,
    v.position.z + Math.cos(v.heading) * v.speed * t
  )
  return true
}

/** A flat field south of the Monsoon Palace, and the way in: from the west, straight along it. */
const FIELD = { x: -4600, z: 1450, h: 1.18 }
let lined = false
special.udaan = (_s, _dt) => {
  const p = g.player
  const v = p.vehicle
  if (!p.inVehicle || !v) return false
  const { x, z } = v.position
  const up = v.position.y - g.ground.at(x, z)
  const axis = (ax: number, az: number) =>
    Math.asin(THREE.MathUtils.clamp(AT.set(ax, 0, az).applyQuaternion(v.quaternion).y, -1, 1))
  const bank = axis(1, 0)
  const nose = axis(0, 1)
  const land = objective(/Land/)
  const lever = (v.sim as unknown as { lever: number }).lever
  let goal = (g as unknown as { goal: { x: number; z: number } | null }).goal
  // Metres still to fly to the near end of the field.
  const [fx, fz] = [Math.sin(FIELD.h), Math.cos(FIELD.h)]
  const along = (FIELD.x - x) * fx + (FIELD.z - z) * fz
  if (land) {
    const gate = { x: FIELD.x - fx * 2600, z: FIELD.z - fz * 2600 }
    if (Math.hypot(gate.x - x, gate.z - z) < 420) lined = true
    // On the way in, aim at a point on the centre line a little ahead.
    const on = lined ? Math.max(-880, along - 350) : 0
    goal = lined ? { x: FIELD.x - fx * on, z: FIELD.z - fz * on } : gate
  }
  const low = land && lined
  const gas = low ? (up < 9 || v.speed > 37 ? 0 : 0.4) : 0.98
  key('KeyW', lever < gas - 0.04)
  key('KeyS', lever > gas + 0.04 || (low && (v.speed > 37 || up < 9)))
  const h = goal ? Math.atan2(goal.x - x, goal.z - z) - v.heading : 0
  const want = Math.atan2(Math.sin(h), Math.cos(h))
  // Too close to turn onto: fly on, and come round from further out.
  const near = goal && !low && Math.hypot(goal.x - x, goal.z - z) < 1300
  const turn = near && Math.abs(want) > 0.9 ? 0 : want
  const lean = up < 25 ? 0 : THREE.MathUtils.clamp(turn * 1.2, -0.6, 0.6)
  const roll = up < 2 ? 0 : -(lean + bank)
  key('KeyD', roll > 0.06)
  key('KeyA', roll < -0.06)
  let high = 0
  for (const d of [0, 300, 700, 1200, 2000, 3000])
    high = Math.max(high, g.ground.at(x + Math.sin(v.heading) * d, z + Math.cos(v.heading) * d))
  const glide = g.ground.at(FIELD.x, FIELD.z) + Math.max(0, along) * 0.075
  const climb = low
    ? up < 14
      ? 0.03
      : THREE.MathUtils.clamp((glide - v.position.y) * 0.006 - 0.05, -0.17, 0.06)
    : up < 3 && v.speed < 27
      ? 0
      : THREE.MathUtils.clamp((high + 240 - v.position.y) * 0.002 + 0.02, -0.12, 0.2)
  key('ShiftLeft', climb - nose > 0.03)
  key('ControlLeft', climb - nose < -0.05)
  return true
}

/** Gets on the animal a mission offers, or off it. */
function mount(dt: number) {
  const p = g.player
  if (objective(/^Get off/)) {
    letGo()
    tap('KeyF', 1.5)
    return true
  }
  if (p.state !== 'foot' || !objective(/^Get (back )?on |Toofan/)) return false
  const lost = objective(/^Get back|Toofan/) ? g.riding.friend : null
  const b = lost ? { x: lost.position.x, z: lost.position.z } : tracked('objective')[0]
  if (!b) return true
  if (Math.hypot(b.x - p.pos.x, b.z - p.pos.z) > 2.2) walk(b.x, b.z, dt, { near: 1.2 })
  else {
    letGo()
    tap('KeyF', 1.5)
  }
  return true
}

special.camel = (_s, dt) => {
  if (mount(dt)) return true
  if (g.player.state !== 'riding') return false
  const flag = tracked('race')[0]
  if (objective(/^Race/) && flag) ride(flag.x, flag.z, dt, { gallop: true, near: 1 })
  else if (objective(/Toofan/)) {
    const b = tracked('objective')[0]
    if (!b) return true
    const p = g.player.pos
    const far = Math.hypot(b.x - p.x, b.z - p.z)
    // He keeps to the course, so follow the line on the map until he is close.
    const l = store.state.route
    if (far > 24 && l) {
      let near = 0
      for (let i = 0; i < l.length; i += 2)
        if (Math.hypot(l[i] - p.x, l[i + 1] - p.z) < Math.hypot(l[near] - p.x, l[near + 1] - p.z))
          near = i
      let to = Math.min(l.length - 2, near + 2)
      while (to + 2 < l.length && Math.hypot(l[to] - p.x, l[to + 1] - p.z) < 12) to += 2
      ride(l[to], l[to + 1], dt, { gallop: true, near: 1 })
    } else if (ride(b.x, b.z, dt, { gallop: true, near: 1 }) < 4.4) tap('KeyE')
  } else return false
  return true
}

special.letters = (_s, dt) => {
  // A jetty stands between the talk and the boat. Walk straight at the boat, and hop when something holds you up.
  const boat = _s.vehicles[0]
  if (
    objective(/^Take the speedboat|^Get back to your boat/) &&
    boat &&
    g.player.state !== 'boarding'
  ) {
    const p = g.player
    const gap = boat.gap(p.pos)
    if (p.inVehicle || gap > 26 || foes(20).length) return false
    if (gap < 2) {
      letGo()
      tap('KeyF', 1.6)
      return true
    }
    look(Math.atan2(boat.position.x - p.pos.x, boat.position.z - p.pos.z), -0.12, dt, 3.5)
    key('KeyW', true)
    if (p.speed < 0.6) tap('Space', 1.4)
    return true
  }
  // The landing is behind the headland, so round it first, both ways.
  const at = g.player.pos
  if (g.player.vehicle?.spec.class === 'boat' && at.x > -425)
    if ((objective(/^Cross/) && at.z > -130) || (objective(/^Lose|^Head/) && at.z < -105)) {
      drive(-440, -95, dt)
      return true
    }
  const goal = (g as unknown as { goal: { x: number; z: number } | null }).goal
  if (!objective(/Take the painting/) || !goal || foes(42).length) return false
  if (g.player.inVehicle) hopOut()
  else walk(goal.x, goal.z, dt, { quiet: true, near: 1 })
  return true
}

// From the back of the lorry: hold the trigger on the nearest vehicle, and let the barrels cool.
let cooling = false
special.lorry = (s, dt) => {
  if (!g.player.carried) return false
  const p = g.player.pos
  const t = s.vehicles
    .filter(v => v.kind !== 'truck' && !v.wrecked && v.position.distanceTo(p) < 90)
    .sort((a, b) => a.position.distanceTo(p) - b.position.distanceTo(p))[0]
  const heat = store.state.heat
  if (heat > 0.85 || store.state.overheated) cooling = true
  else if (heat < 0.4) cooling = false
  if (!t) {
    letGo()
    return true
  }
  mouse(2, true)
  const eye = g.camera.camera.position
  const yaw = Math.atan2(t.position.x - eye.x, t.position.z - eye.z)
  const pitch = Math.atan2(
    t.position.y + 0.8 - eye.y,
    Math.hypot(t.position.x - eye.x, t.position.z - eye.z)
  )
  look(yaw, pitch, dt)
  mouse(0, !cooling && Math.abs(Math.sin((yaw - g.camera.yaw) / 2)) < 0.05)
  return true
}

// Gently, or the water is on the road.
special.tanker = () => {
  Object.assign(skill, { pace: 1.05, brake: 1.6 })
  return false
}

special.strike = () => {
  Object.assign(skill, { pace: 1.35, brake: 2.5 })
  if (!objective(/ask them for the road/)) return false
  letGo()
  tap('KeyH', 1)
  return true
}

special.oonth = (_s, dt) => {
  if (mount(dt)) return true
  if (objective(/dance/)) {
    letGo()
    tap('KeyE')
    return true
  }
  const near = foes(42)
  if (near.length && g.player.state === 'foot') return fight(near, dt, { melee: true })
  if (objective(/Walk in front/)) {
    const b = tracked('friend')[0]
    if (b) walk(b.x, b.z, dt, { near: 5 })
    return true
  }
  const goal = (g as unknown as { goal: { x: number; z: number } | null }).goal
  if (g.player.state !== 'riding' || !goal) return false
  // Stop for a pat when he is about to lose his temper, and go on once he is calm.
  if (live.meter < 0.3) patting = true
  else if (live.meter > 0.7) patting = false
  if (patting) {
    letGo()
    tap('KeyE', 1.6)
  } else ride(goal.x, goal.z, dt, { gallop: live.meter > 0.5, near: 2 })
  return true
}
let patting = false

// Put the boat between the procession and the nearest dark boat.
special.gangaur = (s, dt) => {
  if (!objective(/Stay with|Bring the procession/) || !g.player.inVehicle) return false
  const nauka = s.vehicles.find(v => v.kind === 'tourBoat')
  if (!nauka) return false
  const at = nauka.position
  const dark = tracked('enemy').sort(
    (a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z)
  )[0]
  if (dark) dash(dark.x, dark.z, 14)
  else drive(at.x - 26, at.z - 8, dt, { stop: 2 })
  return true
}

// Park out of sight, then walk crouched from one photo spot to the next, and wait while a guard looks this way.
special.recce = (s, dt) => {
  const p = g.player
  const goal = (g as unknown as { goal: { x: number; z: number } | null }).goal
  if (objective(/^Press/)) {
    if (p.inVehicle) hopOut()
    else {
      letGo()
      tap('KeyE')
    }
    return true
  }
  // Back round the wall to the scooter, the way you came.
  if (objective(/^Leave before/) && p.state === 'foot') {
    const own = s.vehicles.find(v => v.kind === 'scooter')
    if (!own) return false
    if (p.pos.x < -2018) walk(p.pos.z > -1481 ? -2050 : -2010, -1486, dt, { run: true, near: 1 })
    else if (own.gap(p.pos) > 3) walk(own.position.x, own.position.z, dt, { run: true, near: 2 })
    else return false
    return true
  }
  if (!objective(/^Walk close/) || !goal) return false
  if (p.inVehicle) {
    if (Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z) > 45) return false
    if (Math.abs(p.speed) > 1) key('KeyS', true)
    else hopOut()
    return true
  }
  if (store.state.counter?.label === 'Suspicion' && store.state.counter.value > 2) {
    const near = s.people
      .filter(n => n.alive && n.pos.distanceTo(p.pos) < 25 && g.clearView(n.pos, p.pos))
      .sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0]
    if (near) {
      walk(p.pos.x * 2 - near.pos.x, p.pos.z * 2 - near.pos.z, dt, { quiet: true })
      return true
    }
  }
  // Round the outside of the yard wall, not back along the streets.
  const corner = objective(/gap in the back/) && p.pos.z < -1478 && p.pos.x > -2047
  const [x, z] = corner ? [-2050, -1485] : [goal.x, goal.z]
  walk(x, z, dt, { quiet: Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z) < 40, near: 1.5 })
  return true
}

// One fixed line from the start to the top. The next hairpin is never a surprise.
let hill: number[] | null = null
special.climb = () => {
  if (!g.player.inVehicle || g.player.frozen || !objective(/^Race/)) return false
  hill ??= lane(-2493, -1596, Math.atan2(-1, 0.2), -4420, -1892)
  if (hill) race(hill)
  return !!hill
}

// Far to go and no vehicle of your own: take the nearest one, like anybody would.
special.tools = (_s, dt) => {
  const p = g.player
  const goal = tracked('objective')[0]
  if (!goal || foes(p.inVehicle ? 0 : 42).length || !objective(/^Go and find/)) return false
  const far = Math.hypot(goal.x - p.pos.x, goal.z - p.pos.z)
  if (p.inVehicle && far > 16) {
    drive(goal.x, goal.z, dt, { stop: 10 })
    return true
  }
  if (p.state !== 'foot' || far < 200) return false
  let best: Vehicle | null = null
  for (const v of g.fleet.all)
    if (v.mode === 'rest' && !v.dead && (v.spec.class === 'car' || v.spec.class === 'bike'))
      if (v.gap(p.pos) < 70 && (!best || v.gap(p.pos) < best.gap(p.pos))) best = v
  if (!best) return false
  board(best, dt)
  return true
}
