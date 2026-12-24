import type { Game } from '../game'
import { texts } from '../save'
import { store } from '../store'
import type { Economy } from './index'
import { BUSINESSES, HOMES } from './places'

interface Tip {
  id: string
  from: 'kaka' | 'pappu'
  /** What to write once it matters, or an empty string while it does not. */
  text: (g: Game, e: Economy) => string
  /** A place to mark on the map with it. */
  at?: (e: Economy) => { x: number; z: number } | undefined
}

const funds = (g: Game, e: Economy) => g.money + e.bank
const cheapest = (e: Economy) => BUSINESSES.find(b => !e.trade.books.has(b.id))

/** Short messages that point to the next good thing to do with your time or money. Order sets priority. */
const TIPS: Tip[] = [
  {
    id: 'jobs',
    from: 'kaka',
    text: g =>
      g.missions.done.size > 0 && g.money < 2500 && !g.activities.progress.best.size
        ? 'Short of money? Tiffin, ambulance, and boat work pay from the first round. Look for the yellow marks.'
        : ''
  },
  {
    id: 'papers',
    from: 'pappu',
    text: (g, e) => {
      const { player } = g
      const v = player.inVehicle && player.seat === 0 ? player.vehicle : null
      if (!v || e.rides.list.length || !g.missions.done.size) return ''
      const n = e.rides.papers(v)
      return n && funds(g, e) > n * 1.5
        ? `Nice ${v.spec.name}. Bring it to my garage and put it in your name for ₹${n}, or you will lose it.`
        : ''
    }
  },
  {
    id: 'bank',
    from: 'kaka',
    text: (g, e) =>
      g.money >= 3000 && !e.bank
        ? 'Hospitals and police take a share of your cash. Put it in a cash machine.'
        : ''
  },
  {
    id: 'business',
    from: 'kaka',
    text: (g, e) => {
      const b = cheapest(e)
      return b && !e.trade.books.size && funds(g, e) >= b.price
        ? `${b.name} is for sale. ₹${b.price} once, then ₹${b.income} every midnight. I marked it.`
        : ''
    },
    at: cheapest
  },
  {
    id: 'sleep',
    from: 'kaka',
    text: g => {
      const { hour } = g.view.sky
      return hour > 21 || hour < 4
        ? 'It is late. Your room above the workshop has a bed. Sleep heals you and skips the night.'
        : ''
    }
  },
  {
    id: 'home',
    from: 'kaka',
    text: (g, e) => {
      const h = HOMES.find(q => q.price && !e.homes.owned.has(q.id))
      return h && e.trade.books.size && e.homes.owned.size < 2 && funds(g, e) >= h.price * 1.3
        ? `${h.name} is for sale for ₹${h.price}. A bed and parking near your work.`
        : ''
    }
  },
  {
    id: 'paint',
    from: 'pappu',
    text: g =>
      g.stats.arrests > 0
        ? 'Next time, drive to a garage while they can’t see you. New paint, no stars.'
        : ''
  }
]

/** Seconds of quiet between two messages. */
const GAP = 100

/** Sends each tip once, in a calm moment. */
export class Advice {
  private readonly seen = new Set<string>()
  private at = 60

  constructor(
    private readonly g: Game,
    private readonly e: Economy
  ) {}

  update() {
    const { g, e } = this
    if (g.time < this.at) return
    this.at = g.time + 3
    if (g.missions.active || g.activities.busy || g.police.stars || g.talk.talking) return
    for (const t of TIPS) {
      if (this.seen.has(t.id)) continue
      const text = t.text(g, e)
      if (!text) continue
      this.seen.add(t.id)
      this.at = g.time + GAP
      g.missions.text(t.from, text)
      const to = t.at?.(e)
      if (to && !store.state.waypoint) store.send({ do: 'waypoint', x: to.x, z: to.z })
      return
    }
  }

  write() {
    return [...this.seen]
  }

  read(data: unknown) {
    this.seen.clear()
    this.at = this.g.time + 60
    for (const id of texts(data)) this.seen.add(id)
  }
}
