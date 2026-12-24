import type { Vehicle } from '../../vehicles'
import type { Npc } from '../npc'
import type { Script } from './script'

/** Walks with the hero, gets into whatever they drive when it stops, and gets out with them. */
export class Companion {
  private seat: { v: Vehicle; seat: number } | null = null
  /** Set to false to leave them where they stand. */
  following = true

  constructor(
    private readonly m: Script,
    readonly n: Npc,
    /** 1 for the first friend, 2 for the next, and so on. */
    private readonly place = 1
  ) {
    m.always(dt => this.update(dt))
  }

  get riding() {
    return !!this.seat
  }

  /** Puts them in a seat at once, as after a checkpoint. */
  ride(v: Vehicle) {
    this.seat = { v, seat: this.place }
    this.m.seat(this.n, v, this.place)
  }

  private update(dt: number) {
    const { g } = this.m
    const { n, place } = this
    const p = g.player
    if (!n.alive || n.gone || n.downFor > 0) return
    if (this.seat) {
      if (p.vehicle === this.seat.v || p.state === 'boarding') return
      if (Math.abs(this.seat.v.speed) > 2) return
      g.unseat(n)
      this.seat = null
    }
    if (!this.following) return
    const v = p.inVehicle ? p.vehicle : null
    const spot = v?.spec.seats[place]
    const far = Math.hypot(n.pos.x - p.pos.x, n.pos.z - p.pos.z)
    if (v && spot) {
      if (Math.abs(v.speed) > 1.5 && far < 40) return n.halt(dt)
      const c = Math.cos(v.heading)
      const s = Math.sin(v.heading)
      const { door } = spot
      const x = v.position.x + door.x * c + door.z * s
      const z = v.position.z - door.x * s + door.z * c
      if (n.moveTo(x, z, far > 6 ? 4.2 : 2.2, dt) > 0.7) return
      this.seat = { v, seat: place }
      this.m.seat(n, v, place)
      g.sound.play('doorClose', { at: v.position })
      return
    }
    // No room for them, so they wait where they are.
    if (v) return n.halt(dt)
    // Side by side when you stand, and a step behind when you walk.
    const side = place % 2 ? 1.1 : -1.1
    const back = p.speed > 1 ? 1.4 : 0.2
    const [sin, cos] = [Math.sin(p.heading), Math.cos(p.heading)]
    const x = p.pos.x + cos * side * Math.ceil(place / 2) - sin * back
    const z = p.pos.z - sin * side * Math.ceil(place / 2) - cos * back
    const gap = Math.hypot(n.pos.x - x, n.pos.z - z)
    if (gap > 1.3 || (gap > 0.6 && p.speed > 1))
      n.moveTo(x, z, Math.min(6.2, 1.2 + gap * 0.9 + p.speed * 0.6), dt)
    else {
      n.halt(dt)
      n.face(p.pos.x, p.pos.z, dt)
    }
  }
}
