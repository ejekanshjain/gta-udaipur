import * as THREE from 'three'
import { store } from '../../store'
import type { Activity } from '../types'
import { live } from '../types'
import {
  BASE,
  CORNER,
  type Disc,
  disc,
  opening,
  POCKET,
  plan,
  REACH,
  reachOf,
  STRIKER,
  step,
  still
} from './disc'
import { canLeave, fence, film, solid } from './stage'

/** Metres across the playing surface. */
const SIZE = 0.76
const TOP = 0.74

/** The painted face of the board: lines, circles, and the flower in the middle. */
function face() {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const x = c.getContext('2d') as CanvasRenderingContext2D
  const g = x.createLinearGradient(0, 0, 1024, 1024)
  g.addColorStop(0, '#d9a860')
  g.addColorStop(0.5, '#e3b46c')
  g.addColorStop(1, '#cf9c55')
  x.fillStyle = g
  x.fillRect(0, 0, 1024, 1024)
  // Grain, and years of powder.
  for (let i = 0; i < 260; i++) {
    x.strokeStyle = `rgba(${i % 2 ? '120,70,25' : '255,235,200'},${0.03 + Math.random() * 0.05})`
    x.lineWidth = 1 + Math.random() * 3
    x.beginPath()
    const y = Math.random() * 1024
    x.moveTo(0, y)
    x.bezierCurveTo(300, y + 14, 700, y - 14, 1024, y + Math.random() * 12)
    x.stroke()
  }
  const at = (v: number) => 512 + v * 1024
  x.strokeStyle = '#2a140a'
  x.lineWidth = 4
  for (let k = 0; k < 4; k++) {
    x.save()
    x.translate(512, 512)
    x.rotate((k * Math.PI) / 2)
    x.translate(-512, -512)
    for (const d of [BASE - 0.026, BASE + 0.026]) {
      x.beginPath()
      x.moveTo(at(-REACH), at(d))
      x.lineTo(at(REACH), at(d))
      x.stroke()
    }
    for (const s of [-1, 1]) {
      x.fillStyle = '#c4261d'
      x.beginPath()
      x.arc(at(s * REACH), at(BASE), 25, 0, 7)
      x.fill()
      x.stroke()
    }
    x.beginPath()
    x.moveTo(at(0.2), at(0.2))
    x.lineTo(at(0.4), at(0.4))
    x.stroke()
    x.beginPath()
    x.arc(at(0.2), at(0.2), 38, Math.PI * 0.4, Math.PI * 2.1)
    x.stroke()
    x.restore()
  }
  x.beginPath()
  x.arc(512, 512, 118, 0, 7)
  x.stroke()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    x.fillStyle = i % 2 ? '#c4261d' : '#2a140a'
    x.beginPath()
    x.moveTo(512, 512)
    x.lineTo(512 + Math.cos(a - 0.2) * 60, 512 + Math.sin(a - 0.2) * 60)
    x.lineTo(512 + Math.cos(a) * 112, 512 + Math.sin(a) * 112)
    x.lineTo(512 + Math.cos(a + 0.2) * 60, 512 + Math.sin(a + 0.2) * 60)
    x.fill()
  }
  x.fillStyle = '#0c0603'
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      x.beginPath()
      x.arc(at(sx * CORNER), at(sz * CORNER), POCKET * 1024 * 1.2, 0, 7)
      x.fill()
    }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const LINES = [
  'I learned this from my grandfather. He cheated too.',
  'Powder makes no difference. Skill, bhai.',
  'Touch the board again and it is a foul.',
  'My chai is getting cold. Play.'
]

/** A full game against the man who owns the board. You play white from the near side. */
export const play: Activity['run'] = async (m, a) => {
  const { g } = m
  const p = g.player
  canLeave(m)
  fence(m, a.x, a.z, 4.5)
  const y = g.surface(a.x, a.z)
  const h = p.heading
  const [sx, sz] = [Math.sin(h), Math.cos(h)]
  // The board lies one step in front of you, turned the way you face.
  const mid = new THREE.Vector3(a.x + sx * 0.72, y + TOP, a.z + sz * 0.72)
  const root = m.prop(new THREE.Group())
  root.position.copy(mid)
  root.rotation.y = h
  const wood = solid('#4a2412', 0.45)
  const top = new THREE.Mesh(
    new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: face(), roughness: 0.32 })
  )
  top.receiveShadow = true
  root.add(top)
  for (let k = 0; k < 4; k++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(SIZE + 0.13, 0.055, 0.065), wood)
    b.position.set(
      Math.sin((k * Math.PI) / 2) * (SIZE / 2 + 0.032),
      0.012,
      Math.cos((k * Math.PI) / 2) * (SIZE / 2 + 0.032)
    )
    b.rotation.y = (k * Math.PI) / 2
    b.castShadow = true
    root.add(b)
  }
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.29, TOP - 0.02, 20),
    solid('#2f6f78', 0.6)
  )
  drum.position.y = -TOP / 2
  drum.castShadow = true
  root.add(drum)
  const TONES = ['#f6e9c8', '#ece0c2', '#2b2320', '#c9202c']
  const meshes = new Map<Disc, THREE.Mesh>()
  const show = (d: Disc) => {
    const r = d.r * SIZE
    const o = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, d.side ? 0.0095 : 0.011, 30),
      solid(d.side ? TONES[d.side] : '#e7dcc0', 0.35)
    )
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.5, r * 0.62, 26).rotateX(-Math.PI / 2),
      solid(d.side === 2 ? '#6b5a50' : '#b06a2c', 0.5)
    )
    ring.position.y = 0.0062
    o.add(ring)
    o.castShadow = true
    root.add(o)
    meshes.set(d, o)
    return d
  }
  const coins = opening().map(show)
  const striker = show(disc(0, -BASE, 0))
  const list = [striker, ...coins]
  const aim = new THREE.Mesh(
    new THREE.PlaneGeometry(0.006, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5),
    new THREE.MeshBasicMaterial({ color: '#fff3dc', transparent: true, opacity: 0.75 })
  )
  // A ring where the striker first touches something, so you can judge the cut.
  const ghost = new THREE.Mesh(
    new THREE.RingGeometry(STRIKER * SIZE * 0.84, STRIKER * SIZE, 28).rotateX(-Math.PI / 2),
    aim.material
  )
  root.add(ghost, aim)

  p.place(a.x - sx * 0.1, a.z - sz * 0.1, h)
  p.frozen = true
  const foe = m.actor('kurta_1', a.x + sx * 1.55, a.z + sz * 1.55, h + Math.PI)
  const fans = [
    ['turban_2', 1.15, 0.9],
    ['student_m', -1.1, 0.8]
  ] as const
  for (const [look, side, on] of fans) {
    const [fx, fz] = [a.x + sx * on - sz * side, a.z + sz * on + sx * side]
    const n = m.actor(look, fx, fz, Math.atan2(mid.x - fx, mid.z - fz))
    n.person.lookAt(mid)
  }
  foe.person.lookAt(mid)
  p.person.lookAt(mid)
  const shot = film(g, 38)
  shot.eye.set(mid.x - sx * 0.66, mid.y + 1.12, mid.z - sz * 0.66)
  shot.look.set(mid.x - sx * 0.02, mid.y, mid.z - sz * 0.02)
  // Your own head would fill the picture.
  p.person.root.visible = false

  let turn: 1 | 2 = 1
  let queen: 0 | 1 | 2 = 0
  let owed = 0
  const left = (side: 1 | 2) => coins.filter(c => c.side === side && !c.sunk).length
  const hud = (label: string) =>
    store.set({
      play: {
        big: { value: turn === 1 ? 'You' : 'Him', small: 'To play' },
        rows: [
          ['Your white', `${left(1)}`],
          ['His black', `${left(2)}`],
          ['Queen', queen === 1 ? 'Yours' : queen === 2 ? 'His' : 'On the board']
        ],
        ...(label ? { meter: { label } } : {})
      }
    })
  const draw = () => {
    for (const [d, o] of meshes) {
      o.visible = !d.sunk
      // The board's own +z points away from you, and its +x to your left.
      o.position.set(d.x * SIZE, d.side ? 0.005 : 0.006, d.z * SIZE)
    }
  }
  let tick = 1 / 60
  m.always(dt => {
    tick = dt
  })
  /** Puts a coin back near the middle after a foul. */
  const give = (side: 1 | 2 | 3) => {
    const c = coins.find(q => q.sunk && q.side === side)
    if (!c) return
    c.sunk = false
    for (let r = 0; r < 0.2; r += 0.012)
      for (let t = 0; t < 6.28; t += 0.6) {
        c.x = Math.cos(t) * r
        c.z = Math.sin(t) * r
        if (coins.every(q => q === c || q.sunk || Math.hypot(q.x - c.x, q.z - c.z) > c.r * 2.05))
          return
      }
  }
  const place = (line: number, x: number) => {
    striker.sunk = false
    striker.vx = striker.vz = 0
    striker.x = x
    striker.z = line
  }
  const free = () =>
    coins.every(c => c.sunk || Math.hypot(c.x - striker.x, c.z - striker.z) > c.r + striker.r)

  void m.say('Bhanu', LINES[0], null).catch(() => {})
  for (;;) {
    const line = turn === 1 ? -BASE : BASE
    let angle = turn === 1 ? 0 : Math.PI
    let power = 0
    place(line, 0)
    hud(turn === 1 ? 'Power' : '')
    live.meter = 0
    if (turn === 1) {
      aim.visible = ghost.visible = true
      let charge = 0
      await m.until(() => {
        const { input } = g
        const held = input.held('jump') || input.held('fire')
        // Your right is the board's −x.
        if (!held)
          striker.x = THREE.MathUtils.clamp(striker.x - input.moveX * tick * 0.42, -REACH, REACH)
        angle = THREE.MathUtils.clamp(
          angle -
            input.lookX * 0.55 -
            (input.held('yawRight') ? tick : 0) +
            (input.held('yawLeft') ? tick : 0),
          -1.45,
          1.45
        )
        if (held && free()) charge += tick
        power = 0.35 + (1 - Math.abs(1 - ((charge * 0.9) % 2))) * 2.35
        live.meter = charge ? (power - 0.35) / 2.35 : 0
        aim.position.set(striker.x * SIZE, 0.008, striker.z * SIZE)
        aim.rotation.y = angle
        const far = reachOf(coins, striker.x, striker.z, angle) * SIZE
        aim.scale.z = far
        ghost.position.set(
          aim.position.x + Math.sin(angle) * far,
          0.012,
          aim.position.z + Math.cos(angle) * far
        )
        ;(aim.material as THREE.MeshBasicMaterial).color.set(free() ? '#fff3dc' : '#ff4a30')
        draw()
        return charge > 0.05 && !held
      })
      aim.visible = ghost.visible = false
    } else {
      const s = plan(coins, 2, line, Math.random)
      const until = m.clock + 1.1 + Math.random() * 0.8
      await m.until(() => {
        striker.x += (s.x - striker.x) * Math.min(1, tick * 5)
        draw()
        return m.clock > until
      })
      striker.x = s.x
      // He is good, not perfect.
      angle = s.angle + (Math.random() - 0.5) * 0.135
      power = s.power * (0.95 + Math.random() * 0.12)
      foe.person.play('take', { rate: 1.6 })
      await m.wait(0.35)
    }
    striker.vx = Math.sin(angle) * power
    striker.vz = Math.cos(angle) * power
    const before = coins.map(c => c.sunk)
    g.sound.play('step', { at: mid, rate: 2.1, gain: 0.9 })
    const began = m.clock
    let quiet = 0
    await m.until(() => {
      const knock = step(list, Math.min(tick, 0.05))
      if (knock > 0.12 && m.clock > quiet) {
        quiet = m.clock + 0.045
        g.sound.play('step', {
          at: mid,
          rate: 2.3 + Math.random() * 0.4,
          gain: Math.min(1.1, knock * 0.9)
        })
      }
      draw()
      return still(list) || m.clock - began > 9
    })
    const fell = coins.filter((c, i) => c.sunk && !before[i])
    if (fell.length) g.sound.play('land', { at: mid, gain: 0.5, rate: 1.4 })
    const mine = fell.filter(c => c.side === turn).length
    const other: 1 | 2 = turn === 1 ? 2 : 1
    let again = mine > 0
    let note = ''
    if (fell.some(c => c.side === 3)) {
      owed = turn
      again = true
      note = 'Now cover the queen'
    } else if (owed === turn) {
      if (mine) {
        queen = turn
        note = turn === 1 ? 'The queen is yours' : 'He takes the queen'
      } else {
        give(3)
        note = 'The queen goes back'
      }
      owed = 0
    }
    if (striker.sunk) {
      again = false
      give(turn)
      if (mine) give(turn)
      note = turn === 1 ? 'Foul. One coin goes back.' : 'He fouls'
    }
    if (note) g.activities.banner('', note, striker.sunk && turn === 1 ? 'bad' : 'info')
    else if (mine && turn === 1)
      g.activities.banner('', mine > 1 ? `${mine} in one shot!` : 'Pocketed', 'good')
    // The queen has to go before the last coin.
    if (!left(turn) && !queen && !owed) give(turn)
    draw()
    if (!left(1) || !left(2)) break
    if (!again) {
      turn = other
      if (Math.random() < 0.16)
        void m.say('Bhanu', LINES[1 + Math.floor(Math.random() * 3)], null).catch(() => {})
    }
    hud('')
    await m.wait(0.5)
  }
  p.person.root.visible = true
  p.person.lookAt(null)
  const won = !left(1)
  const score = won ? 10 + left(2) * 2 + (queen === 1 ? 5 : 0) : 9 - left(1)
  g.activities.banner(
    won ? 'You Win!' : 'He Wins',
    won ? 'Bhanu blames the powder.' : '',
    won ? 'good' : 'bad'
  )
  foe.person.play(won ? 'shrug' : 'cheer')
  await m.wait(2)
  return {
    score,
    lines: [
      ['Coins left', `${left(1)} to ${left(2)}`],
      ['Queen', queen === 1 ? 'Yours' : queen === 2 ? 'His' : 'Nobody’s']
    ]
  }
}
