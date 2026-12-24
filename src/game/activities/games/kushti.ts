import * as THREE from 'three'
import type { Person } from '../../../people'
import { rumble } from '../../gamepad'
import type { Npc } from '../../npc'
import { store } from '../../store'
import type { Activity } from '../types'
import { live } from '../types'
import { canLeave, fence, film, solid } from './stage'

const FOES: [name: string, look: string, power: number, wits: number][] = [
  ['Chhotu', 'shirt_1', 0.55, 0.95],
  ['Gopal Doodhwala', 'tshirt', 0.75, 0.82],
  ['Raghu Pahalwan', 'shirt_2', 0.95, 0.7],
  ['Bhim Singh', 'kurta_1', 1.15, 0.6],
  ['Ustad Jorawar', 'turban_1', 1.35, 0.5]
]
/** What he tries, how it reads on screen, and the way you must push the stick. */
const MOVES = [
  { say: 'He pulls left', x: 1, y: 0, key: 'Right {D}' },
  { say: 'He pulls right', x: -1, y: 0, key: 'Left {A}' },
  { say: 'He dives for your legs', x: 0, y: -1, key: 'Down {S|LS}' },
  { say: 'He leans back', x: 0, y: 1, key: 'Up {W|LS}' }
]
const V = new THREE.Vector3()

/** Tips the whole body forward from the feet. The game itself keeps people upright. */
const tip = (p: Person, angle: number) => {
  for (const c of p.root.children) c.rotation.x = angle
}

/** Mud wrestling: read his move, answer it, and push while he is short of breath. */
export const play: Activity['run'] = async (m, a, keep) => {
  try {
    return await bouts(m, a, keep)
  } finally {
    tip(m.g.player.person, 0)
  }
}

const bouts: Activity['run'] = async (m, a, keep) => {
  const { g } = m
  const p = g.player
  canLeave(m)
  const [cx, cz] = [a.x, a.z + 12]
  fence(m, cx, cz, 9)
  const y = g.ground.at(cx, cz)
  g.view.clutter.enabled = false
  const pit = m.prop(new THREE.Group())
  pit.position.set(cx, y, cz)
  const mud = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.12, 48), solid('#a4572c', 1))
  mud.position.y = 0.0
  mud.receiveShadow = true
  pit.add(mud)
  const brick = solid('#d9c9a8', 0.9)
  const flag = ['#ff8a1f', '#ffb91f', '#ff2f7d'].map(c => solid(c, 0.9))
  for (let i = 0; i < 28; i++) {
    const t = (i / 28) * Math.PI * 2
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.2, 0.24), brick)
    b.position.set(Math.cos(t) * 4.7, 0.08, Math.sin(t) * 4.7)
    b.rotation.y = -t + Math.PI / 2
    b.castShadow = true
    pit.add(b)
  }
  const pole = solid('#7a5230')
  for (let i = 0; i < 4; i++) {
    const t = (i / 4) * Math.PI * 2 + 0.78
    const o = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.2, 8), pole)
    o.position.set(Math.cos(t) * 5.1, 1.5, Math.sin(t) * 5.1)
    const w = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.9, 3).rotateZ(-Math.PI / 2),
      flag[i % 3]
    )
    w.position.set(Math.cos(t) * 5.1 + 0.45, 2.85, Math.sin(t) * 5.1)
    pit.add(o, w)
  }
  const crowd: Npc[] = []
  const looks = [
    'turban_2',
    'kurta_2',
    'school_b',
    'shirt_3',
    'nehru',
    'student_m',
    'boatman',
    'shopkeeper'
  ]
  for (let i = 0; i < 8; i++) {
    // They stand in the far half, where the camera sees them.
    const t = -0.4 + (i / 7 - 0.5) * 3
    const n = m.actor(looks[i], cx + Math.cos(t) * 6.2, cz + Math.sin(t) * 6.2, 0)
    n.heading = Math.atan2(cx - n.pos.x, cz - n.pos.z)
    n.person.play('clap', { loop: true })
    crowd.push(n)
  }
  const shot = film(g, 38)
  /** Where the pair stands, which way you face, and how far he has been driven back. */
  const pair = { x: cx, z: cz, h: 0.4 }
  let foe: Npc | null = null
  let grip = 0
  let shake = 0
  let circling = 0
  m.always(dt => {
    circling += dt
    pair.h += dt * 0.22 * Math.sin(circling * 0.6)
    const lean = grip * 1.3
    const [s, c] = [Math.sin(pair.h), Math.cos(pair.h)]
    const [px, pz] = [cx + s * lean, cz + c * lean]
    pair.x += (px - pair.x) * Math.min(1, dt * 4)
    pair.z += (pz - pair.z) * Math.min(1, dt * 4)
    shake = Math.max(0, shake - dt)
    const tremble = Math.sin(m.clock * 31) * 0.012 * (0.4 + shake)
    const gap = 0.52
    if (foe && !foe.downFor) {
      p.pos.set(pair.x - s * (gap + tremble), y + 0.07, pair.z - c * (gap + tremble))
      p.heading = pair.h
      tip(p.person, 0.3 + grip * 0.12)
      tip(foe.person, 0.3 - grip * 0.12)
      foe.pos.set(pair.x + s * (gap - tremble), y + 0.07, pair.z + c * (gap - tremble))
      foe.heading = pair.h + Math.PI
      p.person.locomote(0.5)
      foe.speed = 0.5
    }
    V.set(cx - Math.cos(0.4) * 4.7, y + 1.5, cz + Math.sin(0.4) * 4.7 - 0.8)
    shot.eye.copy(V)
    shot.look.set(pair.x, y + 0.95, pair.z)
  })
  p.place(cx, cz, pair.h, y + 0.07)
  p.frozen = true
  let won = 0
  for (const [name, look, power, wits] of FOES) {
    const hud = (label: string, key = '') =>
      store.set({
        play: {
          big: { value: `${won + 1} / ${FOES.length}`, small: 'Bout' },
          rows: [['Against', name], ...(key ? [['Answer', key] as [string, string]] : [])],
          meter: { label }
        }
      })
    grip = 0
    foe = m.actor(look, cx, cz, pair.h + Math.PI)
    foe.keep = true
    p.person.play('namaste')
    foe.person.play('namaste')
    g.activities.banner(name, won ? 'Next in the pit' : 'Wipe your hands with mud', 'info')
    hud('Your ground')
    live.meter = 0.5
    await m.wait(2)
    p.person.play('aim', { loop: true, upper: true })
    foe.person.play('aim', { loop: true, upper: true })
    g.sound.play('bell', { gain: 0.8 })
    let mine = 1
    let his = 1
    let next = m.clock + 1.6
    let move: (typeof MOVES)[number] | null = null
    let until = 0
    let last = m.clock
    let tired = false
    await m.until(() => {
      const dt = Math.min(0.1, m.clock - last)
      last = m.clock
      const { input } = g
      mine = Math.min(1, mine + dt * 0.2)
      his = Math.min(1, his + dt * 0.1)
      // He leans on you all the time, less when he is out of breath.
      grip -= dt * power * (tired ? 0.02 : 0.085)
      if (input.hit('jump') || input.hit('fire')) {
        const force = mine > 0.12 ? (tired ? 0.052 : 0.036) : 0.008
        grip += force / (0.7 + power * 0.4)
        his -= tired ? 0.02 : 0.05
        mine -= 0.085
        shake = 0.4
        g.sound.play('step', { at: p.pos, gain: 0.7, rate: 0.7 })
        rumble(0.25, 0.3, 60)
      }
      if (!tired && his < 0.3) {
        tired = true
        g.activities.banner('', 'He is out of breath. Push!', 'good')
        g.later(2.6, () => {
          tired = false
          his = 0.8
        })
      }
      if (!move && m.clock > next && !tired) {
        move = MOVES[Math.floor(Math.random() * MOVES.length)]
        until = m.clock + wits + 0.25
        hud(move.say, move.key)
        g.activities.banner(move.say, '', 'bad')
        g.sound.play('whoosh', { gain: 0.6 })
      } else if (move) {
        const { moveX: ix, moveY: iy } = input
        const right = move.x ? ix * move.x > 0.5 : iy * move.y > 0.5
        const wrong = !right && Math.hypot(ix, iy) > 0.6
        if (right || wrong || m.clock > until) {
          const good = right && m.clock <= until
          grip += good ? 0.17 : -0.2 * (0.6 + power * 0.5)
          his -= good ? 0.22 : 0
          V.set(Math.sin(pair.h), 0, Math.cos(pair.h)).multiplyScalar(good ? 1 : -1)
          ;(good ? foe : null)?.person.stagger(V, 0.3)
          if (!good) p.person.stagger(V, 0.3)
          g.activities.banner(
            '',
            good ? 'Turned it on him!' : 'He has your balance',
            good ? 'good' : 'bad'
          )
          g.sound.play('punch', { at: p.pos, gain: 0.5 })
          rumble(0.6, 0.4, 140)
          move = null
          next = m.clock + 1.3 + Math.random() * 1.6
          hud('Your ground')
        }
      }
      grip = THREE.MathUtils.clamp(grip, -1, 1)
      live.meter = 0.5 + grip / 2
      live.mark = 0.5 + his * 0.5
      return Math.abs(grip) >= 1
    })
    const good = grip >= 1
    tip(p.person, 0)
    tip(foe.person, 0)
    V.set(Math.sin(pair.h), 0.35, Math.cos(pair.h))
    p.person.stop('aim')
    foe.person.stop('aim')
    if (!good) {
      const f = foe
      foe = null
      f.person.play('cheer', { loop: true })
      p.knock(V.multiplyScalar(-190))
      g.sound.play('bodyFall', { at: p.pos })
      g.activities.banner('Pinned', `${name} helps you up. Come back stronger.`, 'bad')
      await m.wait(3.6)
      break
    }
    won++
    foe.fall(V.multiplyScalar(210))
    g.sound.play('bodyFall', { at: foe.pos })
    g.sound.play('cheerMen', { gain: 1 })
    g.camera.jolt(0.4)
    for (const n of crowd) n.person.play('cheer', { loop: true })
    p.person.play('cheer', { loop: true })
    g.activities.banner('Chit!', `${name} is on his back.`, 'good')
    keep({ score: won })
    const gone = foe
    foe = null
    await m.wait(3)
    for (const n of crowd) n.person.play('clap', { loop: true })
    p.person.stop('cheer')
    // He gets up and leaves the pit to the next man.
    const from = m.clock
    await m.until(() => {
      if (!gone.downFor && gone.stunned <= 0) gone.moveTo(cx + 5.6, cz - 4, 2, 1 / 60)
      return m.clock - from > 3.2
    })
    gone.keep = false
    gone.mood = 'calm'
    gone.team = 'civilian'
  }
  return { score: won }
}
