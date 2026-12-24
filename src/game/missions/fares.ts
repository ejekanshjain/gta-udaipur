import type { Vehicle } from '../../vehicles'
import { ROAD } from '../../world/data'
import { pick } from '../../world/rand'
import type { Game } from '../game'
import { areaAt } from '../roads'
import type { MissionDef } from './script'

export const STOPS: [string, number, number][] = [
  ['Jagdish Chowk', 77, -345],
  ['Hathi Pol', 424, -1193],
  ['Delhi Gate', 1137, -965],
  ['Surajpole', 1320, -330],
  ['Udaipole Bus Stand', 1690, 60],
  ['Udaipur City Station', 1594, 987],
  ['Chetak Circle', 646, -1531],
  ['Fateh Sagar Pal', -531, -2341],
  ['Sukhadia Circle', 760, -2700],
  ['Celebration Mall', 1871, -3878],
  ['Saheliyon Ki Bari', 218, -2773],
  ['Dudh Talai', 165, 761],
  ['Gulab Bagh', 684, 165]
]

const CHAT = [
  'Bhaiya, meter se chaloge? No? I knew it.',
  'First time I have seen the lake this full. Good rain this year.',
  'Slow down near the ghat, the cows are out.',
  'My cousin says the Monsoon Palace is haunted. My cousin is an idiot.',
  'Drop me before my mother-in-law calls again.',
  'You drive like the Rana’s own horse. Keep going!',
  'I ate three mirchi bada. Please avoid the potholes.',
  'Is this the short way or the tourist way?'
]

/** Taxi work: pick someone up, drive them across town, get paid by distance and care. */
export function fares(g: Game, v: Vehicle): MissionDef {
  return {
    id: 'fares',
    title: 'Taxi Work',
    giver: '',
    brief: '',
    hero: g.player.hero,
    reward: 0,
    x: g.player.pos.x,
    z: g.player.pos.z,
    after: [],
    run: async m => {
      let streak = 0
      let earned = 0
      m.after(() => {
        if (earned) g.notify('Shift Over', `You earned ₹${earned} from fares.`, 'info')
      })
      m.tough(v)
      m.failIf(() => v.wrecked, 'Your vehicle was destroyed.')
      m.failIf(() => g.police.stars > 1, 'No one rides with a wanted driver.')
      m.failIf(() => !g.player.inVehicle, '')
      for (;;) {
        const { x, z } = g.player.pos
        const a = Math.random() * Math.PI * 2
        const r = 90 + Math.random() * 160
        const at = g.world.nearestRoad(
          x + Math.cos(a) * r,
          z + Math.sin(a) * r,
          200,
          e => g.world.edgeClass[e] <= ROAD.street && g.world.edgeWidth[e] > 4
        )
        if (!at) {
          await m.wait(1)
          continue
        }
        const side = g.world.edgeWidth[at.edge] / 2 + 0.6
        const looks = g.people
          .crowdFor(g.crowd.areaKind(at.x, at.z))
          .filter(l => !g.people.info(l).child)
        const guest = m.actor(
          pick(looks, Math.random()),
          at.x + at.dz * side,
          at.z - at.dx * side,
          Math.atan2(-at.dz, at.dx)
        )
        guest.person.play('wave', { loop: true })
        await m.goTo(at.x, at.z, {
          radius: 9,
          stop: true,
          vehicle: v,
          text: 'Pick up the passenger, or get out to end your shift',
          label: 'Passenger',
          kind: 'taxi'
        })
        guest.person.stop('wave')
        const enough = m.clock + 8
        await m.until(() => {
          const d = v.spec.seats[1]?.door ?? v.spec.seats[0].door
          const c = Math.cos(v.heading)
          const s = Math.sin(v.heading)
          guest.moveTo(
            v.position.x + d.x * c + d.z * s,
            v.position.z - d.x * s + d.z * c,
            2.4,
            1 / 60
          )
          return guest.pos.distanceTo(v.position) < 2.6 || m.clock > enough
        })
        m.seat(guest, v, Math.min(1, v.spec.seats.length - 1))
        g.sound.play('doorClose', { at: v.position })
        const [name, tx, tz] = pick(
          STOPS.filter(s => Math.hypot(s[1] - x, s[2] - z) > 500),
          Math.random()
        )
        const far = Math.hypot(tx - at.x, tz - at.z)
        const health = v.health
        let late = false
        m.timer(32 + far / 8.2, () => {
          late = true
          m.objective('You took too long. Stop to let the passenger out')
        })
        // The recorded passenger is a man.
        const spoken = g.people.info(guest.look).sex === 'm'
        if (!spoken || !g.talk.tell('fare', 'go', v.position))
          void m.say('Passenger', pick(CHAT, Math.random())).catch(() => {})
        await m.goTo(tx, tz, {
          radius: 11,
          stop: true,
          vehicle: v,
          text: `Drive to ${name}`,
          label: name,
          kind: 'taxi',
          cancel: () => late && Math.abs(v.speed) < 3
        })
        const spare = m.left
        m.timer(null)
        m.unseat(guest)
        guest.keep = false
        guest.team = 'civilian'
        guest.mood = 'calm'
        if (spoken)
          g.talk.tell('fare', late || health - v.health > 0.06 ? 'bad' : 'good', guest.pos)
        if (late) {
          streak = 0
          g.notify('Too Slow', 'The passenger got out without paying.', 'bad')
          await m.wait(2)
          continue
        }
        guest.person.play('namaste')
        streak++
        const tip = Math.round(Math.max(0, spare) * 1.2) + streak * 8
        const pay = Math.max(30, Math.round(30 + far * 0.055 + tip - (health - v.health) * 160))
        g.stats.fares++
        earned += pay
        g.pay(pay)
        g.notify('Fare Paid', `₹${pay} for the ride to ${areaAt(tx, tz)}.`, 'good')
        await m.wait(2)
      }
    }
  }
}
