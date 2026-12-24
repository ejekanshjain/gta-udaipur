import type { Game } from '../game'
import type { Npc } from '../npc'
import { store } from '../store'

/** Places that visitors ask for: x, z, and name. */
const PLACES: Record<string, [x: number, z: number, name: string]> = {
  wayPalace: [22, -190, 'City Palace'],
  wayTemple: [60, -345, 'Jagdish Temple'],
  wayGhat: [-118, -412, 'Gangaur Ghat'],
  wayTower: [215, -585, 'the clock tower']
}

/** Visitors you guide on foot or drive. They follow you, talk on the way, and tip you when you arrive. */
export class Visitors {
  /** Everyone who follows you now. */
  readonly guests = new Set<Npc>()
  private to: { x: number; z: number; name: string; far: number } | null = null
  private talkAt = 0
  private lostFor = 0

  constructor(private readonly g: Game) {
    g.talk.onLead = (n, place) => this.lead(n, place)
  }

  private lead(n: Npc, place: string) {
    const { g } = this
    const p = PLACES[place]
    if (!p || g.missions.active) return
    // Friends who stand close come along.
    for (const m of g.crowd.all)
      if (m.look.startsWith('tourist') && m.mood === 'calm' && m.pos.distanceTo(n.pos) < 3.5)
        this.guests.add(m)
    this.guests.add(n)
    for (const m of this.guests) m.person.stop()
    this.to = { x: p[0], z: p[1], name: p[2], far: Math.hypot(p[0] - n.pos.x, p[1] - n.pos.z) }
    this.lostFor = 0
    this.talkAt = g.time + 10
    g.setGoal({ x: p[0], z: p[1], label: p[2], kind: 'objective' })
    store.set({ objective: `Take the visitors to ${p[2]}` })
  }

  /** Walks a guest behind you, or to the door of your vehicle. */
  moves(n: Npc, dt: number) {
    if (!this.guests.has(n) || this.g.seats.has(n)) return false
    const { player } = this.g
    const v = player.inVehicle ? player.vehicle : null
    if (v && Math.abs(v.speed) < 2) {
      let seat = -1
      for (let s = 1; s < v.spec.seats.length; s++) {
        let taken = false
        for (const q of this.g.seats.values()) if (q.v === v && q.seat === s) taken = true
        if (!taken) {
          seat = s
          break
        }
      }
      if (seat > 0) {
        const d = n.moveTo(v.position.x, v.position.z, 3.2, dt)
        if (d < Math.max(v.spec.size.x, 1.2) + 0.7) {
          this.g.seats.set(n, { v, seat })
          this.g.sound.play('doorClose', { at: v.position, gain: 0.6 })
        }
        return true
      }
    }
    const i = [...this.guests].indexOf(n)
    const a = player.heading + Math.PI + (i % 2 ? 0.45 : -0.45)
    const x = player.pos.x + Math.sin(a) * (1.8 + i * 0.6)
    const z = player.pos.z + Math.cos(a) * (1.8 + i * 0.6)
    const d = Math.hypot(x - n.pos.x, z - n.pos.z)
    if (d > 0.7) n.moveTo(x, z, d > 5 ? 5.2 : d > 2 ? 3.2 : Math.max(1.4, player.speed), dt)
    else {
      n.halt(dt)
      n.face(player.pos.x, player.pos.z, dt)
    }
    return true
  }

  private first() {
    for (const n of this.guests) return n
    return null
  }

  /** Lets everyone go. */
  private end() {
    const { g } = this
    for (const n of this.guests) {
      g.unseat(n)
      if (!n.gone && n.mood === 'calm') g.crowd.stroll(n)
    }
    this.guests.clear()
    this.to = null
    g.setGoal(null)
    if (store.state.objective.startsWith('Take the visitors')) store.set({ objective: '' })
  }

  update(_dt: number) {
    const { g, to } = this
    if (!to) return
    for (const n of this.guests)
      if (n.gone || !n.alive || n.mood !== 'calm') {
        g.seats.delete(n)
        this.guests.delete(n)
      }
    const n = this.first()
    if (!n || g.missions.active) {
      this.end()
      return
    }
    const { player, talk, time } = g
    const seated = g.seats.has(n)
    // They would rather walk than sit beside you while you wreck the car.
    if (seated && (!player.inVehicle || g.seats.get(n)?.v !== player.vehicle))
      for (const m of this.guests) g.unseat(m)
    const far = Math.hypot(n.pos.x - player.pos.x, n.pos.z - player.pos.z)
    this.lostFor = far > 35 ? this.lostFor + _dt : 0
    if (this.lostFor > 14) {
      talk.speak(n, 'giveup', true)
      this.end()
      return
    }
    if (time > this.talkAt && !talk.talking) {
      this.talkAt = time + 14 + Math.random() * 10
      talk.speak(n, Math.random() < 0.5 ? 'smalltalk' : 'joke', true)
    }
    const d = Math.hypot(n.pos.x - to.x, n.pos.z - to.z)
    if (d < 14 && (!player.vehicle || Math.abs(player.vehicle.speed) < 2)) {
      const tip = Math.round(40 + to.far * 0.12 + this.guests.size * 15)
      talk.speak(n, 'tip', true)
      const name = to.name
      this.end()
      g.later(1.2, () => {
        g.pay(tip)
        g.stats.guided = (g.stats.guided ?? 0) + 1
        g.notify('Visitors Guided', `They found ${name} and tipped you ₹${tip}.`, 'good')
      })
    }
  }

  clear() {
    if (this.to) this.end()
  }
}
