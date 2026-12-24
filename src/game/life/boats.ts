import * as THREE from 'three'
import type { LookId, Person } from '../../people'
import type { Vehicle } from '../../vehicles'
import type { Game } from '../game'

/** Loops that tour boats take on Lake Pichola and Fateh Sagar: middle x and z, then the two half widths. */
const LOOPS: [x: number, z: number, a: number, b: number][] = [
  [-330, 480, 90, 210],
  [-900, -2650, 220, 170]
]
const PACE = 2.6
/** Boats come and go this far from you. */
const NEAR = 330
const HIDE = 420
const PARTY: LookId[] = ['tourist_f2', 'tourist_m3', 'saree_1', 'nehru', 'tourist_f3', 'tourist_m4']
const SEATS = [2, 4, 8, 10, 13, 15]
const M = new THREE.Matrix4()
const S = new THREE.Vector3()

interface Tour {
  v: Vehicle
  /** Angle round the loop. */
  a: number
  loop: number
  crew: Person[]
}

/** Boats full of sightseers that cruise round the lakes. */
export class Boats {
  private readonly tours: Tour[] = []
  private at = 0

  constructor(private readonly g: Game) {}

  private point(i: number, a: number) {
    const [x, z, rx, rz] = LOOPS[i]
    return { x: x + Math.cos(a) * rx, z: z + Math.sin(a) * rz }
  }

  /** Whether a boat of this size floats free at a point. */
  private open(x: number, z: number) {
    return this.g.world.shoreAt(x, z) < -9
  }

  update(dt: number) {
    const { g, tours } = this
    const { time, player } = g
    if (time > this.at) {
      this.at = time + 2
      for (let i = tours.length - 1; i >= 0; i--) {
        const t = tours[i]
        const far = t.v.position.distanceTo(player.pos)
        // A boat you take, wreck, or ram stops being a tour.
        if (far < HIDE && t.v.mode === 'rail' && !t.v.wrecked) continue
        this.end(t, far >= HIDE)
        tours.splice(i, 1)
      }
      LOOPS.forEach((_, i) => {
        if (g.missions.active || tours.some(t => t.loop === i)) return
        const a = Math.random() * 6.28
        const p = this.point(i, a)
        const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z)
        if (d > NEAR || d < 130 || !this.open(p.x, p.z)) return
        this.start(i, a)
      })
    }
    for (const t of tours) {
      const [, , rx, rz] = LOOPS[t.loop]
      const step = (PACE * dt) / Math.hypot(Math.sin(t.a) * rx, Math.cos(t.a) * rz)
      let p = this.point(t.loop, t.a + step)
      // Swing wide of an island or a shallow bank by turning back round the loop.
      if (!this.open(p.x, p.z)) p = this.point(t.loop, t.a)
      else t.a += step
      const h = Math.atan2(-Math.sin(t.a) * rx, Math.cos(t.a) * rz)
      t.v.moveTo(p.x, g.world.waterLevel(p.x, p.z) - 0.02, p.z, h, PACE)
      const seen = t.v.position.distanceTo(player.pos) < 150
      t.crew.forEach((c, k) => {
        c.root.visible = seen
        if (!seen) return
        t.v.seatMatrix(k ? SEATS[k - 1] : 0, M)
        M.decompose(c.root.position, c.root.quaternion, S)
      })
    }
  }

  private start(loop: number, a: number) {
    const { g } = this
    const p = this.point(loop, a)
    const v = g.fleet.spawn('tourBoat', p.x, g.world.waterLevel(p.x, p.z), p.z, 0, { mode: 'rail' })
    const crew = ['boatman', ...PARTY].map((look, i) => {
      const c = g.people.create(look, (i * 0.37 + a) % 1)
      c.pose('boat')
      return c
    })
    this.tours.push({ v, a, loop, crew })
  }

  private end(t: Tour, away: boolean) {
    for (const c of t.crew) c.dispose()
    if (away) this.g.fleet.remove(t.v)
    else this.g.traffic.loose.add(t.v)
  }

  clear() {
    for (const t of this.tours.splice(0)) this.end(t, true)
  }
}
