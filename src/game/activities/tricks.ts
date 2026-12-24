import type { Vehicle } from '../../vehicles'
import type { Game } from '../game'
import type { Activities, Feature } from './index'

/** Shortest stretch worth a mention, in metres. */
const LEAST = { wheelie: 18, stoppie: 5, drift: 22, air: 14 }
const NAMES = { wheelie: 'Wheelie', stoppie: 'Stoppie', drift: 'Drift', air: 'Air' }
type Trick = keyof typeof LEAST

/** Pays small sums for near misses, wheelies, stoppies, drifts, and long jumps while you ride around. */
export class Tricks implements Feature {
  /** Metres and seconds of each trick under way. */
  private readonly run: Record<Trick, { m: number; gap: number }> = {
    wheelie: { m: 0, gap: 0 },
    stoppie: { m: 0, gap: 0 },
    drift: { m: 0, gap: 0 },
    air: { m: 0, gap: 0 }
  }
  /** When each vehicle was last passed closely, so it counts once. */
  private readonly passed = new WeakMap<Vehicle, number>()
  private misses = 0
  private missAt = -99
  private health = 1
  private last: Vehicle | null = null

  constructor(
    private readonly g: Game,
    private readonly all: Activities
  ) {}

  update(dt: number) {
    const { g } = this
    const v = g.player.inVehicle ? g.player.vehicle : null
    if (!v || v.spec.class === 'boat' || v.spec.class === 'air') {
      this.last = null
      this.misses = 0
      return
    }
    if (v !== this.last) {
      this.last = v
      this.health = v.health
      for (const k in this.run) this.run[k as Trick].m = 0
    }
    // Any knock breaks the chain.
    if (v.health < this.health - 0.004) {
      this.misses = 0
      for (const k in this.run) this.run[k as Trick].m = 0
    }
    this.health = v.health
    this.close(v)
    if (!('wheels' in v.sim)) return
    let front = false
    let rear = false
    for (const w of v.sim.wheels)
      if (w.touching)
        if (w.front) front = true
        else rear = true
    const speed = Math.abs(v.speed)
    const bike = v.spec.class === 'bike' && !('fallen' in v.sim && v.sim.fallen)
    this.track('wheelie', bike && rear && !front && speed > 3, speed, dt)
    this.track('stoppie', bike && front && !rear && speed > 3, speed, dt)
    this.track('drift', v.slip > 0.3 && v.drift > 0.15 && speed > 7 && (front || rear), speed, dt)
    this.track('air', !front && !rear && speed > 8, speed, dt)
  }

  /** Adds to a trick while it lasts, and pays when it ends well. */
  private track(k: Trick, on: boolean, speed: number, dt: number) {
    const r = this.run[k]
    if (on) {
      r.m += speed * dt
      r.gap = 0
      return
    }
    if (!r.m) return
    r.gap += dt
    if (r.gap < 0.35) return
    const m = r.m
    r.m = 0
    if (m < LEAST[k]) return
    const { totals } = this.all.progress
    const best = totals[`best-${k}`] ?? 0
    const pay = Math.min(60, Math.round(m / 4))
    this.g.pay(pay)
    if (m > best) totals[`best-${k}`] = m
    this.all.banner(
      '',
      `${NAMES[k]} ${m.toFixed(0)} m  +₹${pay}${m > best && best ? '  New best' : ''}`
    )
  }

  /** Counts vehicles that flash past within an arm's length. */
  private close(v: Vehicle) {
    const { g } = this
    if (this.misses && g.time - this.missAt > 3.5) {
      const pay = this.misses * this.misses * 3
      g.pay(pay)
      this.all.progress.add('misses', this.misses)
      this.all.banner('', `${this.misses} near ${this.misses > 1 ? 'misses' : 'miss'}  +₹${pay}`)
      this.misses = 0
    }
    if (Math.abs(v.speed) < 13) return
    const [s, c] = [Math.sin(v.heading), Math.cos(v.heading)]
    for (const o of g.fleet.all) {
      if (o === v || o.wrecked) continue
      const dx = o.position.x - v.position.x
      const dz = o.position.z - v.position.z
      if (dx * dx + dz * dz > 40 || Math.abs(o.position.y - v.position.y) > 2) continue
      const along = Math.abs(dx * s + dz * c)
      const gap = Math.abs(dx * c - dz * s) - (v.spec.size.x + o.spec.size.x) / 2
      if (along > 1.6 || gap < 0.02 || gap > 0.75) continue
      if (g.time - (this.passed.get(o) ?? -99) < 6) continue
      this.passed.set(o, g.time)
      this.misses++
      this.missAt = g.time
      g.sound.play('whoosh', { gain: 0.7, rate: 1.3 })
      if (this.misses > 1) this.all.banner('', `Near miss x${this.misses}`)
    }
  }
}
