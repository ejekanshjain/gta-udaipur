import * as THREE from 'three'
import { store } from '../../store'
import type { Activity } from '../types'
import { live } from '../types'
import { canLeave, film, solid } from './stage'

const LIMIT = 240
/** Name, lightest and heaviest in kilograms, and how hard it fights. */
const FISH: [string, number, number, number][] = [
  ['Slipper', 0.3, 0.3, 0.1],
  ['Tilapia', 0.4, 1.3, 0.45],
  ['Rohu', 1.2, 4, 0.7],
  ['Catla', 2, 6.5, 0.85],
  ['Singhara catfish', 2.5, 7, 1],
  ['Mahseer', 5, 13, 1.25]
]

/** Picks what bites. Longer casts reach heavier fish. roll and size run from 0 to 1. */
export function bite(cast: number, roll: number, size: number) {
  const best = 2 + Math.floor(cast * 3.99)
  const i =
    roll < 0.07 ? 0 : 1 + Math.min(best - 1, Math.floor(((roll - 0.07) / 0.93) ** 1.3 * best))
  const [name, lo, hi, fight] = FISH[i]
  return { name, weight: Math.round((lo + (hi - lo) * size ** 1.4) * 10) / 10, fight }
}

/** A bamboo rod, a float, and a lake that takes its time. */
export const play: Activity['run'] = async (m, a) => {
  const { g } = m
  const p = g.player
  const w = g.world
  canLeave(m)
  // Face the open water.
  let h = 0
  let deep = 1e9
  for (let t = 0; t < 6.28; t += 0.2) {
    const s = w.shoreAt(a.x + Math.sin(t) * 40, a.z + Math.cos(t) * 40)
    if (s < deep) {
      deep = s
      h = t
    }
  }
  const [sx, sz] = [Math.sin(h), Math.cos(h)]
  let [x, z] = [a.x, a.z]
  while (w.shoreAt(x, z) > 1.2) {
    x += sx * 0.5
    z += sz * 0.5
  }
  p.place(x, z, h)
  p.frozen = true
  const level = w.waterLevel(x + sx * 20, z + sz * 20)
  const rod = new THREE.Group()
  const cane = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.017, 2.9, 7).rotateX(Math.PI / 2).translate(0, 0, 1.2),
    solid('#b98a45', 0.6)
  )
  cane.castShadow = true
  const tip = new THREE.Object3D()
  tip.position.z = 2.65
  // Held at the hip, the rod points up and out over the water.
  const lift = new THREE.Group()
  lift.rotation.x = -0.72
  lift.add(cane, tip)
  rod.add(lift)
  p.person.hold(rod)
  p.person.play('aim', { loop: true, upper: true })
  const float = m.prop(new THREE.Group())
  const red = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 14, 10),
    new THREE.MeshStandardMaterial({ color: '#ff3b2f', roughness: 0.4, emissive: '#5a0c06' })
  )
  const white = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8),
    solid('#fff8ea', 0.5)
  )
  white.position.y = 0.25
  float.add(red, white)
  float.visible = false
  const pts = new Float32Array(3 * 14)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pts, 3))
  const line = new THREE.Line(
    geo,
    new THREE.LineBasicMaterial({ color: '#f5f2e6', transparent: true, opacity: 0.7 })
  )
  line.frustumCulled = false
  line.visible = false
  m.prop(line)
  const catchMesh = m.prop(new THREE.Group())
  const scale = new THREE.MeshStandardMaterial({
    color: '#b7b28e',
    roughness: 0.35,
    metalness: 0.35
  })
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12).scale(0.24, 0.42, 1), scale)
  const fin = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.32, 4).rotateX(Math.PI / 2).scale(0.2, 1.3, 1),
    scale
  )
  fin.position.z = -0.58
  catchMesh.add(body, fin)
  catchMesh.visible = false

  const shot = film(g, 44)
  // Stand the camera on whichever side has open air.
  const free = (o: number) =>
    !g.solidAt(x - sx * 3.6 - sz * o, z - sz * 3.6 + sx * o, p.pos.y + 0.6)
  const side = free(2.3) ? 2.3 : free(-2.3) ? -2.3 : 1.2
  const T = new THREE.Vector3()
  /** Distance and side of the float from you. */
  const at = { d: 0, side: 0, dip: 0 }
  let slack = 1
  let tight = 0
  m.always(() => {
    float.position.set(
      x + sx * at.d - sz * at.side,
      level + 0.03 + Math.sin(m.clock * 2.2) * 0.025 - at.dip,
      z + sz * at.d + sx * at.side
    )
    if (line.visible) {
      tip.getWorldPosition(T)
      for (let i = 0; i < 14; i++) {
        const t = i / 13
        pts[i * 3] = T.x + (float.position.x - T.x) * t
        pts[i * 3 + 1] =
          T.y + (float.position.y - T.y) * t - Math.sin(t * Math.PI) * slack * (0.3 + at.d * 0.04)
        pts[i * 3 + 2] = T.z + (float.position.z - T.z) * t
      }
      geo.attributes.position.needsUpdate = true
    }
    // The cane bends to the load.
    cane.rotation.x = tight * 0.16
    p.person.lookAt(line.visible ? float.position : null)
    const back = 3.6
    shot.eye.set(x - sx * back - sz * side, p.pos.y + 2, z - sz * back + sx * side)
    shot.look.set(
      x + sx * (4 + at.d * 0.55) - sz * at.side * 0.5,
      level + 0.6,
      z + sz * (4 + at.d * 0.55) + sx * at.side * 0.5
    )
  })
  const bag: [string, number][] = []
  const total = () => Math.round(bag.reduce((s, b) => s + b[1], 0) * 10) / 10
  const hud = (label: string, band?: readonly [number, number]) =>
    store.set({
      play: {
        big: { value: `${total().toFixed(1)} kg`, small: 'Bag' },
        rows: [['Last catch', bag.at(-1)?.[0] ?? 'Nothing yet']],
        ...(label ? { meter: { label, band } } : {})
      }
    })
  const press = () => g.input.hit('jump') || g.input.hit('fire')
  const held = () => g.input.held('jump') || g.input.held('fire')
  // The clock ends the session, but never in the middle of a fight.
  let late = false
  m.timer(LIMIT, () => {
    late = true
  })
  const over = () => late
  try {
    for (;;) {
      line.visible = float.visible = false
      at.d = at.side = at.dip = 0
      hud('Hold Space, and let go at the top')
      live.meter = 0
      await m.until(() => press() || over())
      if (over()) break
      // The power swings up and down until you let go.
      const from = m.clock
      await m.until(() => {
        live.meter = Math.abs((((((m.clock - from) * 0.8 + 1) % 2) + 2) % 2) - 1)
        return !held()
      })
      const power = live.meter
      p.person.play('swing', { rate: 0.8 })
      g.sound.play('whoosh', { at: p.pos })
      await m.wait(0.25)
      float.visible = line.visible = true
      const far = 7 + power * 24
      const go = m.clock
      slack = 0.4
      await m.until(() => {
        const t = Math.min(1, (m.clock - go) / 0.8)
        at.d = 2 + (far - 2) * t
        at.dip = -Math.sin(t * Math.PI) * (2 + power * 3.5) - (1 - t) * 1.6
        return t >= 1
      })
      at.dip = 0
      slack = 1
      g.sound.play('splash', { at: float.position, gain: 0.35, rate: 1.6 })
      const splash = (n: number) => {
        for (let i = 0; i < n; i++)
          g.fleet.effects.puff(
            'spray',
            float.position.x,
            level,
            float.position.z,
            0.16,
            Math.random() - 0.5,
            1.2,
            Math.random() - 0.5,
            0.6
          )
      }
      splash(6)
      p.person.play('aim', { loop: true, upper: true })
      hud('')
      // A nibble or two, then the real thing.
      let took = false
      let early = false
      for (let n = Math.floor(Math.random() * 3); n >= 0 && !early; n--) {
        const until = m.clock + 1.6 + Math.random() * 3.4
        await m.until(() => m.clock > until || press() || over())
        if (over()) break
        if (m.clock < until) {
          early = true
          break
        }
        const real = n === 0
        const begin = m.clock
        if (real) {
          g.sound.play('splash', { at: float.position, gain: 0.6, rate: 1.2 })
          g.camera.jolt(0.12)
          g.activities.banner('Now!', '', 'good')
          splash(5)
        }
        await m.until(() => {
          const t = m.clock - begin
          at.dip = real ? Math.min(0.4, t * 2) : Math.sin(Math.min(1, t / 0.4) * Math.PI) * 0.07
          if (real && t > 0.12 && press()) took = true
          if (!real && press()) early = true
          return took || early || t > (real ? 0.85 : 0.4)
        })
        at.dip = 0
      }
      if (over()) break
      if (!took) {
        g.activities.banner(early ? 'Too Soon' : 'Too Late', 'It got away with the bait.', 'bad')
        await m.wait(1.1)
        continue
      }
      const fish = bite(power, Math.random(), Math.random())
      // The fight: reel to raise the strain, let go to ease it, and lean against its runs.
      const band = [0.38, 0.74] as const
      hud('Keep the strain in the green', band)
      let strain = 0.5
      let run = 0
      let runAt = 0
      let red = 0
      let last = m.clock
      slack = 0.05
      let lost = ''
      await m.until(() => {
        const dt = Math.min(0.1, m.clock - last)
        last = m.clock
        if (m.clock > runAt) {
          runAt = m.clock + 0.8 + Math.random() * 1.6
          run = (Math.random() < 0.5 ? -1 : 1) * fish.fight
        }
        const lean = g.input.moveX * Math.sign(run || 1)
        const pull = fish.fight * (0.5 + Math.abs(run) * 0.35) - lean * 0.34
        strain += dt * ((held() ? 0.95 : -0.72) + (pull - 0.35) * 0.55)
        strain = Math.max(0, Math.min(1.08, strain))
        at.side += (run * 2.3 - at.side * 0.35) * dt
        const good = strain > band[0] && strain < band[1]
        at.d -=
          dt * (good && held() ? 4.6 : good ? 1.8 : strain >= band[1] ? 1.4 : -1.5 * fish.fight)
        at.d = Math.min(far + 5, at.d)
        at.dip = 0.12 + Math.sin(m.clock * 9) * 0.05
        live.meter = strain
        tight = strain
        red = strain > 0.97 ? red + dt : strain < 0.05 ? red + dt * 0.7 : Math.max(0, red - dt)
        if (Math.random() < dt * 5 * fish.fight) splash(1)
        if (red > 0.8) lost = strain > 0.5 ? 'The line snapped.' : 'It spat out the hook.'
        return !!lost || at.d < 2.4
      })
      tight = 0
      if (lost) {
        g.activities.banner('Lost It', lost, 'bad')
        g.sound.play('whoosh')
        await m.wait(1.3)
        continue
      }
      bag.push([`${fish.name}, ${fish.weight} kg`, fish.weight])
      g.sound.play('splash', { at: p.pos })
      g.sound.play('pickup')
      const big = 0.35 + Math.cbrt(fish.weight) * 0.22
      catchMesh.visible = fish.name !== 'Slipper'
      catchMesh.scale.setScalar(big)
      const shown = m.clock
      g.activities.banner(fish.name, `${fish.weight} kg`, 'good')
      hud('')
      line.visible = float.visible = false
      await m.until(() => {
        catchMesh.position.set(x + sx * 0.75, p.pos.y + 1.25, z + sz * 0.75)
        catchMesh.rotation.set(
          -1.2 + Math.sin(m.clock * 13) * 0.12,
          h + 1.2,
          Math.sin(m.clock * 9) * 0.22
        )
        return m.clock - shown > 1.9
      })
      catchMesh.visible = false
      if (over()) break
    }
  } finally {
    p.person.hold(null)
    p.person.stop('aim')
    p.person.lookAt(null)
    m.timer(null)
  }
  const best = [...bag].sort((q, r) => r[1] - q[1])[0]
  return {
    score: total(),
    lines: [
      ['Fish', `${bag.length}`],
      ['Best catch', best?.[0] ?? 'None']
    ]
  }
}
