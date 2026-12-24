import * as THREE from 'three'
import type { Person } from '../people'
import type { Vehicle } from '../vehicles'
import type { Game } from './game'
import { Npc } from './npc'
import { voiceOf } from './talk/people'

const V = new THREE.Vector3()
const FROM = new THREE.Vector3()

/** Seconds that a passenger takes from the seat to the street. */
const OUT = 0.7

/** What someone does whose vehicle you took: hits back, runs after it and shouts, or gets away. */
export type Temper = 'fight' | 'shout' | 'flee'

/** Picks a temper from the kind of person and a number from 0 to 1 that stays theirs. */
export function temper(voice: string | null, heavy: boolean, r: number): Temper {
  if (voice && /thug|youngMan2|auto|chaiwala/.test(voice)) return r < 0.7 ? 'fight' : 'shout'
  if (voice && /old|tourist|Woman|housewife|sadhu|guide/.test(voice))
    return r < 0.6 ? 'flee' : 'shout'
  return r < (heavy ? 0.5 : 0.25) ? 'fight' : r < 0.8 ? 'shout' : 'flee'
}

/** People who come out of vehicles: passengers who climb out, and drivers who want theirs back. */
export class Owners {
  constructor(private readonly g: Game) {}

  /** Turns someone in a seat into one of the crowd, who climbs out by their door. The body stays the same, so nobody pops. */
  alight(p: Person, v: Vehicle, seat: number) {
    const { g } = this
    const s = v.spec.seats[Math.min(seat, v.spec.seats.length - 1)]
    p.root.getWorldPosition(FROM)
    const from = FROM.clone()
    const to = V.copy(s.door).applyQuaternion(v.quaternion).add(v.position).clone()
    const n = g.crowd.add(new Npc(g, p.look, from.x, from.z, v.heading, p.seed, p))
    to.y = g.surface(to.x, to.z, v.position.y)
    n.pos.y = p.root.position.y = from.y
    p.seatTime = 0.4
    p.pose(null)
    v.openDoor(seat, true)
    const way = Math.atan2(to.x - from.x, to.z - from.z)
    let t = 0
    n.act = dt => {
      t += dt
      const k = Math.min(1, t / OUT)
      const e = k * k * (3 - 2 * k)
      // The feet follow the ground by themselves, so only the drop out of the seat needs help.
      n.pos.lerpVectors(from, to, e)
      n.pos.y = from.y + (to.y - from.y) * Math.min(1, e * 1.4)
      n.turn(way, dt, 8)
      n.speed = 0
      p.stoop = 0.5 * Math.sin(k * Math.PI)
      if (k < 1) return true
      p.stoop = 0
      n.act = null
      v.openDoor(seat, false)
      return false
    }
    return n
  }

  /** Lets a driver who was thrown out act on it once they are back on their feet. */
  robbed(n: Npc, v: Vehicle) {
    const { g } = this
    const r = (n.person.seed * 37.7) % 1
    const mood = temper(voiceOf(n.look, n.person.seed), v.spec.class === 'heavy', r)
    if (mood === 'flee') {
      g.crowd.startle(n, g.player.pos)
      return
    }
    // They stay calm in name only: act decides everything until they give up.
    n.setMood('calm')
    let t = 0
    let said = false
    let still = 0
    let bangAt = 0
    let over = 0
    n.act = dt => {
      const { player } = g
      // A shot or a blaze scares them out of it.
      if (n.mood !== 'calm') {
        n.act = null
        return false
      }
      t += dt
      const d = n.pos.distanceTo(v.position)
      const mine = player.vehicle === v
      if (!said) {
        said = true
        g.talk.react(n, mood === 'fight' ? 'robbed' : 'thief', { loud: 1.6 })
        n.person.feel('angry')
      }
      // Whoever fights goes for you as soon as you stand on the street.
      if (mood === 'fight' && !player.inVehicle && n.pos.distanceTo(player.pos) < 22) {
        n.act = null
        g.crowd.rile(n)
        return false
      }
      const near = d < (mood === 'fight' ? 26 : 15) && t < 12 && !over
      if (near && mine) {
        const gap = v.gap(n.pos)
        if (gap > 0.75) {
          n.person.stop('argue')
          V.copy(v.spec.seats[0].door).applyQuaternion(v.quaternion).add(v.position)
          n.moveTo(V.x, V.z, 5.2, dt)
          still = 0
          return true
        }
        n.halt(dt)
        n.face(player.pos.x, player.pos.z, dt)
        still += dt
        if (g.time > bangAt) {
          bangAt = g.time + 0.8
          n.person.play(mood === 'fight' ? 'punchR' : 'knock', { upper: true })
          g.later(0.2, () => g.sound.play('land', { at: v.position, gain: 0.5, rate: 1.5 }))
        }
        // Dawdle at the wheel and they pull you out again.
        if (mood === 'fight' && still > 2.2 && Math.abs(v.speed) < 1 && !g.safe) {
          n.act = null
          player.hauled(n.pos)
          g.crowd.rile(n)
          return false
        }
        return true
      }
      // It is gone. They shout after it, call someone, and walk off.
      if (!over) {
        over = t
        n.person.play('argue', { upper: true })
        g.talk.react(n, 'thief', { loud: 1.6 })
      }
      n.halt(dt)
      n.face(v.position.x, v.position.z, dt)
      if (t - over > 3.5) n.person.play('phone', { upper: true })
      if (t - over < 11) return true
      n.person.stop()
      n.person.feel('neutral')
      n.act = null
      g.crowd.stroll(n)
      return false
    }
  }
}
