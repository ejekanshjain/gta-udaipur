import type { Game } from '../game'
import { type Contact, store } from '../store'
import { type FriendId, hangout, isFriend } from './friends'
import { STORY } from './story'

/** Friendship that opens a friend's special favour. */
const CLOSE = 50
/** Game hours between two favours, and between two outings with the same friend. */
const REST = 20

const PEOPLE: Record<string, { name: string; role: string }> = {
  kaka: { name: 'Kaka Bhanwar', role: 'Knows every ghat and every secret' },
  meera: { name: 'Meera', role: 'Restores paintings, plans trouble' },
  veer: { name: 'Veer', role: 'Fixes autos, breaks speed limits' },
  pappu: { name: 'Pappu Mechanic', role: 'Fixes anything with wheels' },
  doctor: { name: 'Dr. Lalita', role: 'Patches you up, no questions' }
}

interface Bond {
  /** 0 to 100. */
  love: number
  outings: number
  /** Seconds of play when each was last used. */
  out: number
  favour: number
}

const fresh = (): Bond => ({ love: 0, outings: 0, out: -1e9, favour: -1e9 })
const number = (v: unknown, or: number) => (typeof v === 'number' && Number.isFinite(v) ? v : or)

/** The people in your phone: work, favours, and time together. */
export class Contacts {
  private readonly bonds = new Map<FriendId, Bond>()

  constructor(private readonly g: Game) {}

  write() {
    return Object.fromEntries(
      [...this.bonds].map(([k, b]) => [k, { love: b.love, outings: b.outings }])
    )
  }

  read(data: Record<string, unknown>) {
    this.bonds.clear()
    for (const [k, v] of Object.entries(data)) {
      if (!isFriend(k) || !v || typeof v !== 'object') continue
      const b = v as Record<string, unknown>
      this.bonds.set(k, {
        ...fresh(),
        love: Math.max(0, Math.min(100, number(b.love, 0))),
        outings: Math.max(0, Math.floor(number(b.outings, 0)))
      })
    }
  }

  private bond(id: FriendId) {
    let b = this.bonds.get(id)
    if (!b) {
      b = fresh()
      this.bonds.set(id, b)
    }
    return b
  }

  /** An hour of the city's clock is 120 seconds of play. */
  private rested(since: number) {
    return this.g.time - since > REST * 120
  }

  /** The open mission a person would talk to you about. */
  private work(id: string) {
    const { missions } = this.g
    const giver = id === 'kaka' ? 'Kaka Bhanwar' : 'Meera'
    return STORY.find(m => missions.open(m) && m.giver === giver)
  }

  private favour(id: FriendId): { name: string; note: string; cost: number } {
    if (id === 'kaka')
      return { name: 'Ask for Supplies', note: 'Armour, and rounds for your guns', cost: 0 }
    if (id === 'pappu')
      return { name: 'Borrow His Jeep', note: 'A Marudhar jeep, free for the day', cost: 0 }
    return { name: 'Make the Police Look Away', note: 'Clears up to three stars', cost: 500 }
  }

  list(): Contact[] {
    const { g } = this
    const busy = g.missions.active ? 'Finish what you are doing first' : ''
    const other = g.player.hero === 'veer' ? 'meera' : 'veer'
    return ['kaka', other, 'pappu', 'doctor'].map(id => {
      const actions: Contact['actions'] = []
      const add = (a: string, name: string, note: string, off = '') =>
        actions.push({ id: a, name, note: off || note, off: !!off })
      if (id === 'kaka' || id === 'meera') {
        const w = this.work(id)
        add(
          'work',
          'Ask for Work',
          w ? `${w.title}. Marks it on your map` : '',
          w ? busy : 'Nothing right now'
        )
      }
      if (id === 'pappu')
        add(
          'auto',
          'Send an Auto',
          this.price('auto') ? '₹150, to the nearest road' : 'Free for a friend'
        )
      if (id === 'doctor') add('heal', 'House Call', '₹200, back to full health')
      if (isFriend(id)) {
        const b = this.bond(id)
        add(
          'hang',
          'Spend Time Together',
          'Go somewhere and talk',
          busy || (this.rested(b.out) ? '' : 'You met today. Try tomorrow')
        )
        const f = this.favour(id)
        add(
          'favour',
          f.name,
          f.cost ? `₹${f.cost}. ${f.note}` : f.note,
          b.love < CLOSE
            ? 'For close friends only'
            : this.rested(b.favour)
              ? ''
              : 'Once a day is enough'
        )
      }
      return { id, ...PEOPLE[id], friend: isFriend(id) ? this.bond(id).love : null, actions }
    })
  }

  private price(what: 'auto') {
    return what === 'auto' && this.bond('pappu').love >= CLOSE ? 0 : 150
  }

  /** Does one thing from a contact's page. The phone only offers actions that list() allows. */
  act(id: string, action: string) {
    const { g } = this
    const c = this.list().find(q => q.id === id)
    const a = c?.actions.find(q => q.id === action)
    g.resume()
    if (!c || !a || a.off) return
    const say = (text: string, tone: 'info' | 'good' | 'bad' = 'good') =>
      g.notify(c.name, text, tone)
    const pay = (n: number) => {
      if (g.money < n) {
        say(`That costs ₹${n}, and you are short.`, 'bad')
        return false
      }
      if (n) g.pay(-n)
      return true
    }
    if (action === 'work') {
      const w = this.work(id)
      if (!w) return
      say(`Meet me for ${w.title}. It is on your map.`, 'info')
      store.send({ do: 'waypoint', x: w.x, z: w.z })
    } else if (action === 'heal') {
      if (g.player.health > 99) say('You look healthy to me. Keep your money.', 'info')
      else if (pay(200)) {
        g.player.health = 100
        say('Drink water. Stay out of trouble. You will do one of those.')
      }
    } else if (action === 'auto') this.send('auto', this.price('auto'), pay, say)
    else if (action === 'hang' && isFriend(id)) {
      const b = this.bond(id)
      void g.missions.start(
        hangout(g, id, b.outings, worth => {
          const before = b.love
          b.love = Math.min(100, b.love + worth)
          b.outings++
          b.out = g.time
          say(
            before < CLOSE && b.love >= CLOSE
              ? `You are close friends now. ${this.favour(id).name} is in the phone.`
              : `Friendship ${b.love} of 100.`
          )
          g.save()
        })
      )
    } else if (action === 'favour' && isFriend(id)) {
      const b = this.bond(id)
      if (id === 'pappu') {
        if (!this.send('thar', 0, pay, say)) return
      } else if (id === 'kaka') {
        g.player.armour = 100
        for (const w of store.state.weapons) if (w.spare + w.clip > 0) g.combat.give(w.id, 40)
        say('A boy left a bag by your feet. You did not see him.')
      } else {
        if (!g.police.stars) return say('Nobody is looking for you.', 'info')
        if (g.police.stars > 3) return say('Too many of them. You are on your own.', 'bad')
        if (!pay(500)) return
        g.police.reset()
        say('They got a call about a stolen elephant. Go.')
      }
      b.favour = g.time
    }
  }

  /** Parks a vehicle on the road beside the player. */
  private send(
    kind: 'auto' | 'thar',
    cost: number,
    pay: (n: number) => boolean,
    say: (text: string, tone?: 'info' | 'good' | 'bad') => void
  ) {
    const { g } = this
    const { x, z } = g.player.pos
    const r = g.world.nearestRoad(x, z, 60, e => g.world.edgeClass[e] <= 5)
    if (!r) {
      say('No road there, boss. Walk to a street first.', 'bad')
      return false
    }
    if (!pay(cost)) return false
    g.later(2.5, () => {
      const spot = { x: r.x, z: r.z }
      for (const v of g.fleet.all)
        if (Math.hypot(v.position.x - spot.x, v.position.z - spot.z) < 5) {
          spot.x += r.dx * 7
          spot.z += r.dz * 7
        }
      const y = g.surface(spot.x, spot.z) + 0.5
      const v = g.fleet.spawn(kind, spot.x, y, spot.z, Math.atan2(r.dx, r.dz), { mode: 'rest' })
      g.traffic.loose.add(v)
      say(`Your ${v.spec.name} is on the road beside you.`)
    })
    return true
  }
}
