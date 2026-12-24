import * as THREE from 'three'
import type { Npc } from '../../npc'
import { store } from '../../store'
import type { Activity } from '../types'
import { live } from '../types'
import { canLeave, fence, film, solid } from './stage'

const PITCH = 14
const EDGE = 25
const BALLS = 12
const WICKETS = 3
const GRAVITY = 9.8
/** Seconds from the key press until the bat meets the ball. */
const REACH = 0.17
/** Seconds off perfect that still touch the ball. */
const WINDOW = 0.2

const SIX = ['Straight into the neem tree!', 'Lost ball! Six!', 'Somebody’s auntie has it now.']
const FOUR = ['Between the slippers. Four!', 'Along the ground, no chance.', 'Four! Shabash!']
const OUT = ['The brick is down!', 'Out! Even the umpire’s goat agrees.', 'Middle brick. Gone.']

/** What a swing does to the ball. early is negative when you swing too soon, in seconds. */
export function strike(early: number, side: number, loft: boolean, luck: number) {
  const miss = Math.abs(early)
  if (miss > WINDOW) return null
  const clean = 1 - miss / WINDOW
  // Too soon drags it to leg, too late slices it square.
  const angle =
    side * 1.15 + (early / WINDOW) * 1.05 * (1 - clean) + (luck - 0.5) * 0.25 * (1 - clean)
  const speed = 8 + clean ** 0.8 * (loft ? 17 : 20)
  const rise = loft ? 0.35 + clean * 0.3 : 0.04 + (1 - clean) * 0.3 * luck
  return { angle, speed, rise, clean }
}

/** Twelve balls on open ground with slippers for a boundary and bricks for a wicket. */
export const play: Activity['run'] = async (m, a) => {
  const { g } = m
  const p = g.player
  const [cx, cz] = [a.x, a.z - 6]
  // The bowler comes from +f. s points to your right as you face him.
  const h = -0.6
  const f = new THREE.Vector3(Math.sin(h), 0, Math.cos(h))
  const s = new THREE.Vector3(-Math.cos(h), 0, Math.sin(h))
  const at = (along: number, side: number, up = 0) => {
    const x = cx + f.x * along + s.x * side
    const z = cz + f.z * along + s.z * side
    return new THREE.Vector3(x, g.ground.at(x, z) + up, z)
  }
  fence(m, cx, cz, EDGE + 6)
  canLeave(m)
  const bat = at(-PITCH / 2, 0)
  p.place(bat.x + s.x * 0.45, bat.z + s.z * 0.45, h - 0.5)
  p.frozen = true
  g.combat.arm(p.person, 'cricket', 'bat')
  m.after(() => {
    g.combat.arm(p.person, 'cricket', 'fists')
    g.combat.select(g.combat.current)
  })

  // A strip of rolled earth, and no tall grass.
  g.view.clutter.enabled = false
  const strip = m.prop(
    new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.03, PITCH + 3), solid('#b98d5c', 1))
  )
  strip.position.copy(at(0, 0, 0.012))
  strip.rotation.y = h
  strip.receiveShadow = true
  // Bricks stand in for stumps. Slippers and stones mark the boundary.
  const bricks = m.prop(new THREE.Group())
  const clay = solid('#b4532f')
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.12), clay)
    b.position.copy(at(-PITCH / 2 - 0.75, 0, 0.06 + i * 0.125))
    b.rotation.y = h + (i % 2 ? 0.12 : -0.08)
    b.castShadow = true
    bricks.add(b)
  }
  const markers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.11, 0.05, 0.27),
    solid('#ffffff'),
    56
  )
  const M = new THREE.Matrix4()
  const colors = ['#2f6fd0', '#e0483a', '#f2c12e', '#3a9b57', '#efe6d2']
  for (let i = 0; i < 56; i++) {
    const t = (Math.floor(i / 2) / 28) * Math.PI * 2
    const q = at(Math.cos(t) * EDGE, Math.sin(t) * EDGE + (i % 2) * 0.16, 0.03)
    M.makeRotationY(t + i * 0.4).setPosition(q)
    markers.setMatrixAt(i, M)
    markers.setColorAt(i, new THREE.Color(colors[Math.floor(i / 2) % 5]))
  }
  m.prop(markers)
  const ball = m.prop(
    new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), solid('#d9402c', 0.55))
  )
  ball.castShadow = true
  ball.visible = false
  const spot = m.prop(
    new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.24, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.8 })
    )
  )
  spot.visible = false

  const looks = ['student_m', 'tshirt', 'school_b', 'shirt_2', 'kurta_1']
  const homes = [
    [4, -15],
    [6, 14],
    [17, -8],
    [18, 9],
    [-6, 19]
  ]
  const field: { n: Npc; home: THREE.Vector3 }[] = homes.map(([along, side], i) => {
    const q = at(along, side)
    return { n: m.actor(looks[i], q.x, q.z, h + Math.PI), home: q }
  })
  const keeperAt = at(-PITCH / 2 - 3.4, -0.4)
  const keeper = m.actor('shirt_1', keeperAt.x, keeperAt.z, h)
  const mark = at(PITCH / 2 + 6, 0.9)
  const bowler = m.actor('student_m', mark.x, mark.z, h + Math.PI)

  const shot = film(g, 36)
  const rest = () => {
    shot.eye.copy(at(-PITCH / 2 - 4.6, 0.95, 1.95))
    shot.look.copy(at(3, -0.15, 0.85))
  }
  rest()

  let runs = 0
  let wickets = 0
  let count = 0
  const over: string[] = []
  const hud = () =>
    store.set({
      play: {
        big: { value: `${runs}/${wickets}`, small: 'Runs' },
        rows: [
          ['Balls left', `${BALLS - count}`],
          ['This over', over.slice(-6).join('  ') || 'First ball']
        ],
        meter: { label: 'Swing as it reaches the bat', band: [0.44, 0.56] }
      }
    })
  hud()
  const vel = new THREE.Vector3()
  const pos = ball.position
  /** Runs once a frame while the ball is loose after a hit. */
  let chase: ((dt: number) => void) | null = null
  let tick = 1 / 60
  m.always(dt => {
    tick = dt
    chase?.(dt)
    for (const k of field)
      if (!chase) {
        if (k.n.pos.distanceTo(k.home) > 0.8) k.n.moveTo(k.home.x, k.home.z, 3, dt)
        else {
          k.n.halt(dt)
          k.n.face(bat.x, bat.z, dt)
        }
      }
    keeper.halt(dt)
    keeper.face(mark.x, mark.z, dt)
  })
  live.meter = 0
  await m.wait(1)

  while (count < BALLS && wickets < WICKETS) {
    // Run up.
    rest()
    ball.visible = false
    live.meter = 0
    const crease = at(PITCH / 2, 0.7)
    await m.until(() => bowler.moveTo(crease.x, crease.z, 4.6, tick) < 0.7)
    bowler.person.play('swing', { rate: 1.1 })
    await m.wait(0.22)
    // Faster as the innings goes on, with the odd slow one.
    const pace = (12 + count * 0.45 + Math.random() * 2) * (Math.random() < 0.22 ? 0.78 : 1)
    const line = (Math.random() - 0.5) * 0.9
    const from = at(PITCH / 2, 0.45, 2.1)
    const bounce = at(-PITCH / 2 + 3.2 + Math.random() * 3.4, line * 0.6, 0.05)
    const flight = from.distanceTo(bounce) / pace
    pos.copy(from)
    vel.copy(bounce).sub(from).divideScalar(flight)
    vel.y = (bounce.y - from.y + 0.5 * GRAVITY * flight * flight) / flight
    ball.visible = spot.visible = true
    spot.position.copy(bounce).setY(bounce.y - 0.02)
    g.sound.play('whoosh', { at: from, gain: 0.5 })
    // The ball meets the bat this long after it leaves the hand.
    const rise = at(-PITCH / 2 + 0.55, line, 0.75)
    const second = bounce.distanceTo(rise) / (pace * 0.86)
    const arrive = flight + second
    const thrown = m.clock
    let bounced = false
    let swung = -1
    let side = 0
    let loft = false
    await m.until(() => {
      const t = m.clock - thrown
      if (!bounced && t >= flight) {
        bounced = true
        spot.visible = false
        pos.copy(bounce)
        vel.copy(rise).sub(bounce).divideScalar(second)
        vel.y = (rise.y - bounce.y + 0.5 * GRAVITY * second * second) / second
        g.sound.play('step', { at: bounce, gain: 0.9, rate: 1.5 })
      }
      vel.y -= GRAVITY * tick
      pos.addScaledVector(vel, tick)
      live.meter = 0.5 + (t - arrive + REACH) * 0.62
      if (swung < 0 && (g.input.hit('jump') || g.input.hit('fire'))) {
        swung = t
        side = g.input.moveX
        loft = g.input.moveY > 0.3
        p.person.play('swing', { rate: 1.25 })
        g.sound.play('whoosh', { at: bat })
      }
      return t >= arrive
    })
    count++
    const hit = swung < 0 ? null : strike(swung + REACH - arrive, side, loft, Math.random())
    if (!hit) {
      const bowled = Math.abs(line) < 0.2
      // Let it run on past the bat.
      const until = m.clock + 0.55
      let broke = false
      await m.until(() => {
        vel.y -= GRAVITY * tick
        pos.addScaledVector(vel, tick)
        if (bowled && !broke && m.clock > until - 0.45) {
          broke = true
          ball.visible = false
          g.sound.play('batHit', { at: bat, rate: 0.7 })
          bricks.children.forEach((b, i) => {
            b.rotation.set(Math.random() * 2, Math.random() * 3, Math.random())
            b.position.copy(at(-PITCH / 2 - 0.9 - i * 0.12, (i - 2) * 0.16, 0.06))
          })
        }
        return m.clock > until
      })
      if (bowled) {
        wickets++
        over.push('W')
        g.activities.banner('Bowled!', OUT[wickets % OUT.length], 'bad')
        bowler.person.play('cheer', { loop: true })
      } else {
        over.push('•')
        g.activities.banner('', swung < 0 ? 'Left alone' : 'Missed it')
      }
    } else {
      // The camera follows the ball off the bat.
      g.sound.play('batHit', { at: bat, rate: 1.35, gain: 1.2 })
      g.hitStop(0.03 + hit.clean * 0.04)
      const [ca, sa] = [Math.cos(hit.angle), Math.sin(hit.angle)]
      vel
        .copy(f)
        .multiplyScalar(ca)
        .addScaledVector(s, sa)
        .multiplyScalar(hit.speed * Math.cos(hit.rise))
      vel.y = hit.speed * Math.sin(hit.rise)
      let time = 0
      let bounces = 0
      let end = ''
      const centre = at(0, 0)
      chase = dt => {
        time += dt
        vel.y -= GRAVITY * dt
        pos.addScaledVector(vel, dt)
        const floor = g.ground.at(pos.x, pos.z) + 0.05
        if (pos.y < floor) {
          pos.y = floor
          if (vel.y < -1.2) {
            bounces++
            vel.y *= -0.46
            vel.x *= 0.78
            vel.z *= 0.78
          } else {
            vel.y = 0
            const drag = Math.max(0, 1 - (dt * 2.6) / Math.max(0.3, Math.hypot(vel.x, vel.z)))
            vel.x *= drag
            vel.z *= drag
          }
        }
        if (Math.hypot(pos.x - centre.x, pos.z - centre.z) > EDGE) {
          end ||= bounces ? '4' : '6'
          return
        }
        // The two nearest run to where the ball is heading. The rest back up.
        const ahead = Math.min(1.4, time < 0.4 ? 0.4 : 1)
        const [tx, tz] = [pos.x + vel.x * ahead, pos.z + vel.z * ahead]
        const order = [...field].sort(
          (k, q) =>
            Math.hypot(k.n.pos.x - tx, k.n.pos.z - tz) - Math.hypot(q.n.pos.x - tx, q.n.pos.z - tz)
        )
        order.forEach((k, i) => {
          if (time < 0.25) return
          if (i < 2) k.n.moveTo(tx, tz, 5.4, dt)
          else k.n.face(pos.x, pos.z, dt)
          const near = Math.hypot(k.n.pos.x - pos.x, k.n.pos.z - pos.z)
          if (near > 1 || end) return
          if (!bounces && pos.y - k.n.pos.y < 2.4 && time > 0.45)
            end = Math.random() < 0.82 ? 'c' : ''
          else if (pos.y - k.n.pos.y < 1) end = `${Math.min(3, Math.floor(time / 1.9))}`
        })
      }
      const started = m.clock
      // Read through a function, because the loop above changes it between frames.
      const result = () => end
      await m.until(() => {
        shot.look.lerp(pos, 1 - Math.exp(-tick * 6))
        shot.eye.lerp(at(-PITCH / 2 - 4, 1.5, 3.4), 1 - Math.exp(-tick * 1.5))
        return result() !== '' || m.clock - started > 7
      })
      const got = result() || '3'
      if (got === '6' || got === '4') {
        // Let it fly on out of the picture.
        await m.wait(0.7)
      }
      chase = null
      if (got === 'c') {
        wickets++
        over.push('W')
        g.sound.play('groan', { gain: 0.8 })
        g.activities.banner('Caught!', 'He will talk about that one for years.', 'bad')
        for (const k of field) {
          k.n.person.play('cheer')
          g.later(Math.random() * 0.8, () => k.n.gone || g.talk.cry(k.n, 'cheer', 0.7))
        }
      } else {
        const n = Number(got)
        runs += n
        over.push(n ? `${n}` : '•')
        if (n === 6) g.activities.banner('Six!', SIX[runs % SIX.length], 'good')
        else if (n === 4) g.activities.banner('Four!', FOUR[runs % FOUR.length], 'good')
        else g.activities.banner(n ? `${n} Run${n > 1 ? 's' : ''}` : 'No Run')
        if (n > 3) g.sound.play('cheer', { gain: 0.9 })
      }
    }
    spot.visible = false
    hud()
    await m.wait(1.5)
    ball.visible = false
    bowler.person.stop('cheer')
    bricks.children.forEach((b, i) => {
      b.position.copy(at(-PITCH / 2 - 0.75, 0, 0.06 + i * 0.125))
      b.rotation.set(0, h + (i % 2 ? 0.12 : -0.08), 0)
    })
    const back = m.clock
    await m.until(() => bowler.moveTo(mark.x, mark.z, 3.4, tick) < 0.8 || m.clock - back > 3)
  }
  p.person.play(runs >= a.medals[2] ? 'cheer' : 'shrug')
  await m.wait(1.2)
  return { score: runs, lines: [['Wickets', `${wickets}`]] }
}
