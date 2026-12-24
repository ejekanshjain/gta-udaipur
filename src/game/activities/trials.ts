import * as THREE from 'three'
import { Copter, Plane } from '../../vehicles/air'
import type { Game } from '../game'
import type { Script } from '../missions/script'
import { store } from '../store'
import { countdown } from './course'
import { layPlanks } from './planks'
import { mount } from './races'
import type { DropSpec, TrialSpec } from './trials.data'
import { live, type Outcome } from './types'

const RING = 15
const V = new THREE.Vector3()

const glow = (c: string, k = 1.6) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false })

/** Height of the ground, or of the lake where there is one. */
const floor = (g: Game, x: number, z: number) =>
  g.world.shoreAt(x, z) < 0 ? g.world.waterLevel(x, z) : g.ground.at(x, z)

/** A timed run through gates, by air or over the roofs. */
export async function trial(m: Script, t: TrialSpec): Promise<Outcome> {
  const { g } = m
  const p = g.player
  const at = t.path.map(([x, y, z]) => new THREE.Vector3(x, t.ride ? floor(g, x, z) + y : y, z))
  const [first, second] = at
  const heading = Math.atan2(second.x - first.x, second.z - first.z)
  if (Math.hypot(p.pos.x - first.x, p.pos.z - first.z) > 500)
    await g.travel(first.x, first.z, heading)
  let v = p.vehicle
  let lift = () => {}
  if (t.ride) {
    // You begin in the air, some way before the first ring.
    const back = t.ride === 'plane' ? 260 : 90
    V.set(first.x - Math.sin(heading) * back, first.y + 6, first.z - Math.cos(heading) * back)
    v = m.vehicle(t.ride, V.x, V.z, heading)
    v.place(V.x, V.y, V.z, heading)
    v.mode = 'driven'
    mount(g, v)
    m.tough(v, 0.4)
  } else {
    lift = layPlanks(g, t.id, t.planks ?? [])
    p.place(first.x, first.z, heading, first.y)
    g.camera.snap({ ...p.focus, heading })
  }
  const shape = new THREE.TorusGeometry(1, t.ride ? 0.045 : 0.05, 8, 48)
  const next = m.prop(new THREE.Mesh(shape, glow('#ffb02e'))) as THREE.Mesh
  const after = m.prop(new THREE.Mesh(shape, glow('#4fc3f7', 1.1))) as THREE.Mesh
  const reach = t.ride ? RING : 1.5
  let n = t.ride ? 0 : 1
  const blip = {
    id: 'gate',
    x: 0,
    z: 0,
    kind: 'objective' as const,
    label: 'Next Gate',
    pinned: true
  }
  g.activities.marks.push(blip)
  const show = () => {
    const a = at[n]
    const b = at[n + 1]
    next.visible = !!a
    after.visible = !!b
    if (a) {
      const from = at[n - 1] ?? V
      next.position.copy(a)
      if (!t.ride) next.position.y += 1.2
      next.scale.setScalar(t.ride ? RING : 1.1)
      next.lookAt(
        b
          ? V.copy(b).sub(from).add(next.position)
          : next.position.clone().sub(from).add(next.position)
      )
      blip.x = a.x
      blip.z = a.z
    }
    if (b) {
      after.position.copy(b)
      if (!t.ride) after.position.y += 1.2
      after.scale.setScalar(t.ride ? RING * 0.8 : 0.8)
      after.lookAt(b.x * 2 - a.x, after.position.y, b.z * 2 - a.z)
    }
    store.set({
      play: {
        clock: true,
        rows: [[t.ride ? 'Ring' : 'Gate', `${Math.min(n + 1, at.length)} / ${at.length}`]]
      }
    })
  }
  show()
  /** Holds an aircraft in place, engine ready, until the start. */
  const hold = () => {
    if (!v || !t.ride) return
    v.place(V.x, V.y, V.z, heading)
    if (v.sim instanceof Copter) v.sim.spool = 1
    else if (v.sim instanceof Plane) v.sim.lever = 1
  }
  const hover = V.clone()
  V.copy(hover)
  let going = false
  let start = 0
  if (t.ride) {
    m.failIf(() => !v || v.wrecked, 'You wrecked the aircraft.')
    m.failIf(() => going && p.vehicle !== v, 'You left the aircraft.')
  }
  p.frozen = true
  m.always(() => {
    if (!going) {
      V.copy(hover)
      hold()
      return
    }
    live.clock = m.clock - start
    next.material instanceof THREE.MeshBasicMaterial &&
      next.scale.setScalar((t.ride ? RING : 1.1) * (1 + Math.sin(m.clock * 5) * 0.03))
    // A fall costs time, not bones.
    const low = Math.min(at[Math.max(0, n - 1)].y, at[n]?.y ?? 1e9) - 3.2
    if (!t.ride && (g.input.hit('reload') || (p.state === 'foot' && p.pos.y < low))) {
      const b = at[Math.max(0, n - 1)]
      p.place(b.x, b.z, p.heading, b.y)
      g.sound.play('uiBack')
    }
    const a = at[n]
    if (!a) return
    const d = t.ride
      ? p.pos.distanceTo(a)
      : Math.hypot(p.pos.x - a.x, p.pos.z - a.z) + Math.max(0, Math.abs(p.pos.y - a.y) - 1.2)
    if (d > reach + (t.ride ? 2 : 0.4)) return
    n++
    g.sound.play('pickup', { gain: 0.8, rate: 1 + n * 0.02 })
    show()
  })
  await m.wait(0.4)
  await countdown(g, s => m.wait(s))
  if (v && t.ride === 'plane')
    v.body.setLinvel({ x: Math.sin(heading) * 46, y: 0, z: Math.cos(heading) * 46 }, true)
  going = true
  start = m.clock
  p.frozen = false
  try {
    await m.until(() => n >= at.length)
  } finally {
    lift()
  }
  const score = m.clock - start
  g.activities.banner('Finish!', '', 'good')
  g.sound.play('cheer', { gain: 0.8 })
  await m.wait(1.4)
  // Leave you safely on the ground rather than in an aircraft that is about to vanish.
  if (v && t.ride) m.keepVehicle(v)
  return { score }
}

/** A jump from height to a target. The score is how far from its middle you land. */
export async function drop(m: Script, d: DropSpec): Promise<Outcome> {
  const { g } = m
  const p = g.player
  const { from, to } = d
  if (Math.hypot(p.pos.x - from.x, p.pos.z - from.z) > 260)
    await g.travel(from.x, from.z, from.heading)
  const rings = new THREE.Group()
  const y = g.ground.at(to.x, to.z)
  // Painted rings that follow the ground.
  for (const [r0, r1, c] of [
    [0, 2, '#ff2f7d'],
    [5, 6, '#ffb91f'],
    [12, 13, '#fff3dc'],
    [24, 25, '#14b8aa']
  ] as const) {
    const s = new THREE.RingGeometry(r0, r1, 56, 1).rotateX(-Math.PI / 2)
    const q = s.getAttribute('position')
    for (let i = 0; i < q.count; i++)
      q.setY(i, g.ground.at(to.x + q.getX(i), to.z + q.getZ(i)) - y + 0.12)
    rings.add(new THREE.Mesh(s, glow(c, 1)))
  }
  rings.position.set(to.x, y, to.z)
  m.prop(rings)
  const beacon = g.markers.beacon(to.x, to.z, 5, '#ff3f7f')
  const smoke = m.prop(
    new THREE.Mesh(
      new THREE.CylinderGeometry(1.2, 1.2, 160, 12, 1, true).translate(0, 80, 0),
      new THREE.MeshBasicMaterial({
        color: '#ff5f9a',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false
      })
    )
  )
  smoke.position.set(to.x, y, to.z)
  g.setGoal({ x: to.x, z: to.z, label: 'Target', kind: 'objective' })
  p.place(from.x, from.z, from.heading, g.ground.at(from.x, from.z) + from.up)
  g.camera.snap({ ...p.focus, heading: from.heading })
  g.camera.pitch = -0.5
  store.set({ play: { rows: [['Target', '']] } })
  let look = 0
  m.always(() => {
    if (m.clock < look) return
    look = m.clock + 0.2
    const away = Math.hypot(p.pos.x - to.x, p.pos.z - to.z)
    const up = p.pos.y - y
    store.set({
      play: {
        rows: [
          ['Target', `${Math.round(away)} m`],
          ['Height', `${Math.max(0, Math.round(up))} m`]
        ],
        keys: g.activities.chute.open
          ? [
              ['Dive', 'W|LS'],
              ['Flare', 'S|LS']
            ]
          : undefined
      }
    })
  })
  // Down means standing, swimming, or lying on the ground after the fall.
  await m.until(
    () =>
      m.clock > 2 &&
      !g.activities.chute.open &&
      (p.state !== 'foot' || p.pos.y - g.surface(p.pos.x, p.pos.z, p.pos.y) < 0.4)
  )
  beacon()
  if (p.state === 'swim') m.fail('You landed in the lake.')
  const score = Math.hypot(p.pos.x - to.x, p.pos.z - to.z)
  if (p.health <= 0) m.fail('')
  g.activities.banner(
    score < 6 ? 'Bullseye!' : `${score.toFixed(1)} m Off`,
    '',
    score < 30 ? 'good' : 'bad'
  )
  await m.wait(1.8)
  return { score }
}
