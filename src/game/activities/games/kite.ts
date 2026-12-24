import * as THREE from 'three'
import type { Game } from '../../game'
import { store } from '../../store'
import type { Activity } from '../types'
import { live } from '../types'
import { canLeave, film } from './stage'

/** The roof you fly from: the top of the triple arch at Gangaur Ghat, with only the lake in front. */
const ROOF = { x: -145, y: 607.3, z: -395 }
/** Heading the wind blows, out over the lake. */
const WIND = -1.45
/** The sky you fly in is a sheet this far out, in metres. */
const FAR = 46
const WIDE = 34
const LOW = 5
const HIGH = 38
const LIVES = 3

const PAINTS: [string, string][] = [
  ['#ff2f7d', '#ffd23f'],
  ['#1f9e8f', '#fff3dc'],
  ['#e8452c', '#1a2150'],
  ['#7b3fe4', '#ffb91f'],
  ['#2f8f5b', '#ff8a3c'],
  ['#101431', '#ff4a30']
]
const NAMES = ['Munna', 'Kallu', 'Pinky Didi', 'Guddu', 'Rafiq Bhai', 'Bunty', 'Lala Ji', 'Dadi Ma']

/** Which side of a line from a to b a point lies on. */
const turn = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
  (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)

/** Whether two flat segments cross. */
export function cross(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
) {
  return (
    turn(ax, ay, bx, by, cx, cy) > 0 !== turn(ax, ay, bx, by, dx, dy) > 0 &&
    turn(cx, cy, dx, dy, ax, ay) > 0 !== turn(cx, cy, dx, dy, bx, by) > 0
  )
}

/** A paper kite: two colours, crossed sticks, and a short tail. */
function paper(paint: [string, string]) {
  const g = new THREE.Group()
  const half = (side: number, color: string) => {
    const s = new THREE.BufferGeometry()
    const [w, h] = [1.15, 1.2]
    s.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, h, 0, side * w, 0, -0.12, 0, -h, 0], 3)
    )
    s.computeVertexNormals()
    return new THREE.Mesh(
      s,
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false })
    )
  }
  const stick = new THREE.MeshBasicMaterial({ color: '#5a3a1c', fog: false })
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.4, 0.04), stick)
  const bow = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.05, 0.04), stick)
  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 0.6, 3),
    new THREE.MeshBasicMaterial({ color: paint[0], fog: false })
  )
  tail.position.y = -1.4
  g.add(half(1, paint[0]), half(-1, paint[1]), spine, bow, tail)
  return g
}

/** One kite in the flat sheet of sky: where it is, where its nose points, and how much line it has left. */
class Kite {
  readonly body: THREE.Group
  readonly line: THREE.Line
  private readonly pts = new Float32Array(3 * 16)
  /** Nose direction, 0 is up and positive leans right. */
  nose = 0
  spin = 0
  vx = 0
  vy = 0
  /** Line left, from 1 to 0. */
  strength = 1
  cut = false

  constructor(
    private readonly g: Game,
    paint: [string, string],
    public x: number,
    public y: number,
    /** Where its flier stands, on the same sheet. */
    readonly hx: number,
    readonly hy: number,
    readonly hand: THREE.Vector3
  ) {
    this.body = paper(paint)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(this.pts, 3))
    this.line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color: paint[0], transparent: true, opacity: 0.9, fog: false })
    )
    this.line.frustumCulled = false
    g.view.scene.add(this.body, this.line)
  }

  get speed() {
    return Math.hypot(this.vx, this.vy)
  }

  /** Pulling the line drives the kite along its nose. A slack line lets it sink and drift. */
  fly(dt: number, steer: number, pull: boolean, slack: boolean) {
    if (this.cut) {
      this.vx += (3.5 - this.vx) * dt
      this.vy += (-4.5 - this.vy) * dt
      this.spin += dt * 2
      this.nose += Math.sin(this.spin * 2.4) * dt * 4
    } else {
      this.nose += steer * dt * (pull ? 1.7 : 3.6)
      const gust = Math.sin(this.g.time * 0.7 + this.hx) * 0.5
      if (!steer && !pull) this.nose += Math.sin(this.g.time * 1.9 + this.hx) * dt * 0.5
      const drive = pull ? 17 : slack ? -3 : 2.4
      const k = Math.min(1, dt * (pull ? 4.2 : 1.8))
      this.vx += (Math.sin(this.nose) * drive + gust - this.vx) * k
      this.vy += (Math.cos(this.nose) * drive - (pull ? 0 : 1.6) - this.vy) * k
    }
    this.x += this.vx * dt
    this.y += this.vy * dt
    if (this.cut) return
    // The line only reaches so far, and the roofs are below.
    if (Math.abs(this.x) > WIDE) {
      this.x = Math.sign(this.x) * WIDE
      this.vx *= -0.2
    }
    if (this.y > HIGH) this.y = HIGH
    if (this.y < LOW) {
      this.y = LOW
      this.vy = Math.max(1, this.vy)
      this.nose *= 1 - dt * 3
    }
  }

  /** Places the paper and hangs the line. */
  draw(
    out: (x: number, y: number, o: THREE.Vector3) => THREE.Vector3,
    face: number,
    mark: boolean
  ) {
    out(this.x, this.y, this.body.position)
    this.body.rotation.set(-0.35, face, 0, 'YXZ')
    this.body.rotateZ(-this.nose)
    const { hand, pts, body } = this
    const n = 15
    const sag = this.cut ? 6 : Math.max(0.6, 3.4 - this.speed * 0.16)
    for (let i = 0; i <= n; i++) {
      const t = i / n
      pts[i * 3] = hand.x + (body.position.x - hand.x) * t
      pts[i * 3 + 1] = hand.y + (body.position.y - hand.y) * t - Math.sin(t * Math.PI) * sag
      pts[i * 3 + 2] = hand.z + (body.position.z - hand.z) * t
    }
    this.line.geometry.attributes.position.needsUpdate = true
    ;(this.line.material as THREE.LineBasicMaterial).color.set(mark ? '#ffffff' : '#ffe9b8')
  }

  remove() {
    this.g.view.scene.remove(this.body, this.line)
    this.line.geometry.dispose()
  }
}

/** Fly from a roof, saw through other lines, and keep your own. */
export const play: Activity['run'] = async (m, a) => {
  const { g } = m
  const p = g.player
  canLeave(m)
  p.place(ROOF.x, ROOF.z, WIND, ROOF.y)
  p.frozen = true
  const F = new THREE.Vector3(Math.sin(WIND), 0, Math.cos(WIND))
  const R = new THREE.Vector3(-Math.cos(WIND), 0, Math.sin(WIND))
  const hand = new THREE.Vector3(ROOF.x, ROOF.y + 1.35, ROOF.z).addScaledVector(F, 0.35)
  const out = (x: number, y: number, o: THREE.Vector3) =>
    o
      .copy(hand)
      .addScaledVector(F, FAR - Math.abs(x) * 0.25)
      .addScaledVector(R, x)
      .setY(hand.y + y)
  const kites = new Set<Kite>()
  const shot = film(g, 52)
  shot.eye
    .set(ROOF.x, ROOF.y + 1.5, ROOF.z)
    .addScaledVector(F, -5.4)
    .addScaledVector(R, 1.6)
  p.person.play('work', { loop: true, upper: true })

  let lives = LIVES
  let cuts = 0
  let mine: Kite
  const send = () => {
    mine = new Kite(g, PAINTS[(LIVES - lives) % 2], 0, 14, 0, 0, hand)
    kites.add(mine)
  }
  send()
  interface Rival {
    k: Kite
    name: string
    skill: number
    next: number
    pull: boolean
    aim: number
  }
  const rivals: Rival[] = []
  let sent = 0
  const challenge = () => {
    const side = sent % 2 ? -1 : 1
    const from = side * (20 + (sent % 3) * 5)
    const at = new THREE.Vector3()
      .copy(hand)
      .addScaledVector(R, from)
      .addScaledVector(F, 8)
      .setY(hand.y - 2.5)
    const k = new Kite(g, PAINTS[(sent + 2) % PAINTS.length], from * 1.15, 12, from, -2.5, at)
    k.strength = 0.75 + Math.min(0.8, sent * 0.09)
    kites.add(k)
    rivals.push({
      k,
      name: NAMES[sent % NAMES.length],
      skill: Math.min(1, 0.3 + sent * 0.08),
      next: 0,
      pull: false,
      aim: 0
    })
    sent++
  }
  const hud = () =>
    store.set({
      play: {
        big: { value: `${cuts}`, small: 'Kites cut' },
        rows: [
          ['Kites left', `${lives}`],
          ['Against', rivals.map(r => r.name).join(', ') || 'Nobody yet']
        ],
        meter: { label: 'Your line' }
      }
    })
  const wait = { until: 0 }
  let rub = 0
  let boost = 0
  hud()
  g.activities.banner('Kati Patang!', 'Cross their line at speed, and never sit still on it.')
  wait.until = m.clock + 2
  let mean = 0
  m.always(dt => {
    const { input } = g
    // Space gives a hard pull that needs a breath in between. Holding it still pulls, only softer.
    if (input.hit('jump') || input.hit('fire')) boost = 0.55
    boost = Math.max(0, boost - dt)
    const pull = boost > 0 || input.held('jump') || input.held('fire') || input.moveY > 0.4
    mine.fly(dt, input.moveX, pull, input.moveY < -0.4)
    const up = mine.cut ? 0 : 1
    g.sound.loop('kite', 'mine', up * Math.min(1, 0.3 + mine.speed / 20), p.pos)
    g.sound.loop('reel', 'mine', up && input.moveY < -0.4 ? 0.7 : 0, p.pos)
    if (!mine.cut) mine.strength = Math.min(1, mine.strength + dt * 0.012)
    let touching = false
    for (let i = rivals.length - 1; i >= 0; i--) {
      const r = rivals[i]
      const { k } = r
      if (m.clock > r.next) {
        // They line up across your string, then dart through it.
        r.next = m.clock + 0.5 + Math.random() * (1.5 - r.skill)
        const over = mine.x + (mine.hx - mine.x) * 0.3
        const up = mine.y * 0.72
        r.aim = Math.atan2(
          over - k.x + (Math.random() - 0.5) * 9,
          up - k.y + (Math.random() - 0.5) * 9
        )
        r.pull = Math.random() < 0.45 + r.skill * 0.4
      }
      const d = Math.atan2(Math.sin(r.aim - k.nose), Math.cos(r.aim - k.nose))
      k.fly(dt, THREE.MathUtils.clamp(d * 2, -1, 1), r.pull && Math.abs(d) < 0.7, false)
      if (!mine.cut && cross(mine.hx, mine.hy, mine.x, mine.y, k.hx, k.hy, k.x, k.y)) {
        touching = true
        // The line that runs fast over the other does the cutting.
        k.strength -= dt * (0.05 + (mine.speed / 17) ** 1.5 * 0.85)
        mine.strength -= dt * (0.04 + (k.speed / 17) ** 1.5 * (0.32 + r.skill * 0.34))
        rub += dt
        if (rub > 0.12) {
          rub = 0
          g.sound.play('scrape', { gain: 0.18, rate: 1.9 })
        }
      }
      if (k.strength <= 0 && !k.cut) {
        k.cut = true
        g.sound.play('kiteSnap')
        rivals.splice(i, 1)
        cuts++
        g.activities.banner('Kaata Hai!', `${r.name} is out of the sky.`, 'good')
        g.talk.cry(p, 'cheer')
        p.person.play('cheer', { upper: true })
        wait.until = m.clock + 1.8
        hud()
      }
    }
    if (mine.strength <= 0 && !mine.cut) {
      mine.cut = true
      lives--
      g.activities.banner('Your Line Is Cut', lives ? 'Send up another one.' : '', 'bad')
      g.talk.cry(p, 'gasp')
      if (lives) g.later(1.6, () => lives > 0 && kites.size && send())
      hud()
    }
    live.meter = Math.max(0, mine.strength)
    // One rival at first, two once you know what you are doing, three near the end.
    const most = cuts >= 7 ? 3 : cuts >= 3 ? 2 : 1
    if (m.clock > wait.until && rivals.length < most) {
      challenge()
      wait.until = m.clock + 5
      hud()
    }
    mean += ((touching ? 1 : 0) - mean) * Math.min(1, dt * 6)
    for (const k of kites) {
      k.draw(out, WIND + Math.PI, mean > 0.4)
      if (k.cut && k.y < -12) {
        k.remove()
        kites.delete(k)
      }
    }
    p.person.lookAt(mine.body.position)
    // Keep your kite and the nearest rival in the picture.
    const near = rivals[0]?.k ?? mine
    const x = mine.x * 0.72 + near.x * 0.28
    const y = mine.y * 0.7 + near.y * 0.3
    out(x * 0.62, Math.max(9, y * 0.72), shot.look)
  })
  try {
    await m.until(() => lives <= 0 || cuts >= 12)
    await m.wait(2)
  } finally {
    g.sound.loop('kite', 'mine', 0, p.pos)
    g.sound.loop('reel', 'mine', 0, p.pos)
    p.person.lookAt(null)
    p.person.stop('work')
    for (const k of kites) k.remove()
    kites.clear()
    // Down the stairs again, to where you came in.
    if (p.state === 'foot') p.place(a.x, a.z, 0)
  }
  return { score: cuts }
}
