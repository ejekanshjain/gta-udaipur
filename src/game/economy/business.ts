import type { LookId } from '../../people'
import { L } from '../../world/layers'
import { hex, type MeshBuilder, type Rgb } from '../../world/mesh'
import { at, type Spot, seats, teaStall, wares } from '../../world/props'
import { random } from '../../world/rand'
import type { Solid } from '../../world/tile'
import type { Game } from '../game'
import type { MissionDef } from '../missions/script'
import { areaAt } from '../roads'
import { fields, num } from '../save'
import type { CounterRow } from '../store'
import type { Desk } from './counter'
import { type Built, before, buildFront, HOUSE_DEEP } from './front'
import { elapsed } from './hours'
import type { Economy } from './index'
import { BUSINESSES, type Business } from './places'

const NEAR = 130
const FAR = 170
/** Days a full store room lasts. Income stops when it is empty, so sleeping all week earns nothing. */
export const FULL = 4
/** Improvements, each with a bigger share of income. */
export const STEPS = 3
/** Game hours you have to answer a call for help. */
const HELP = 8

export interface Books {
  /** Days of stock left. */
  stock: number
  level: number
  /** What went wrong, and how many hours you have left to fix it. */
  trouble: number
  /** Rupees earned since you bought it. */
  earned: number
}

export const incomeOf = (b: Business, level: number) =>
  Math.round((b.income * (1 + level * 0.25)) / 10) * 10
/** Filling the store room by phone costs a third of what the stock earns. Driving it yourself costs nothing. */
export const refillPrice = (b: Business, k: Books) =>
  Math.round(((FULL - k.stock) * incomeOf(b, k.level) * 0.33) / 10) * 10
export const improvePrice = (b: Business, level: number) =>
  Math.round((b.price * (0.3 + level * 0.25)) / 100) * 100

/** Closes the books at midnight. Returns what the business paid. */
export function closeDay(b: Business, k: Books) {
  if (k.stock <= 0 || k.trouble > 0) return 0
  k.stock--
  const n = incomeOf(b, k.level)
  k.earned += n
  return n
}

const FACE: Record<Business['style'], { door: number; window: number; over: number }> = {
  tea: { door: L.SH_KIRANA, window: L.SH_KIRANA, over: L.MD_WIN },
  puppet: { door: L.SH_PUPPETS, window: L.SH_CRAFT, over: L.HV_WIN },
  yard: { door: L.SH_SHUT_A, window: L.SH_SHUT_B, over: L.MD_WIN },
  jetty: { door: L.SH_GLASS, window: L.SH_CRAFT, over: L.HV_WIN },
  rooftop: { door: L.HV_DOOR, window: L.HV_WIN_SHUT, over: L.HV_ARCADE },
  cinema: { door: L.SH_GLASS, window: L.POSTER, over: L.OF_STRIP },
  marble: { door: L.SH_SHUT_A, window: L.IND_WIN, over: L.IND_WIN }
}
const BOSS: Record<Business['style'], [name: string, look: LookId]> = {
  tea: ['Chhotu', 'student_m'],
  puppet: ['Pushkar Bhat', 'turban_1'],
  yard: ['Shankar Lal', 'shirt_2'],
  jetty: ['Captain Nathu', 'boatman'],
  rooftop: ['Chef Leela', 'salwar_1'],
  cinema: ['Manager Tiwari', 'nehru'],
  marble: ['Foreman Dhanna', 'kurta_1']
}

interface Front extends Built {
  b: Business
}

/** Businesses you can buy. They pay every midnight, run out of stock, and get into trouble. */
export class Trade {
  readonly books = new Map<string, Books>()
  private readonly fronts = new Map<string, Front>()
  private at = 0
  private hour = -1

  constructor(
    private readonly g: Game,
    private readonly e: Economy
  ) {}

  private here() {
    const p = this.g.player
    if (p.inVehicle || p.state !== 'foot') return null
    for (const f of this.fronts.values())
      if (before(f.b, p.pos) && Math.abs(p.pos.y - f.y) < 2) return f
    return null
  }

  prompt() {
    const f = this.here()
    if (!f) return ''
    const k = this.books.get(f.b.id)
    if (!k) return `Press {E} to look at ${f.b.name}`
    return k.trouble > 0
      ? `Press {E} to help ${BOSS[f.b.style][0]}`
      : `Press {E} to run ${f.b.name}`
  }

  use() {
    const f = this.here()
    if (!f) return false
    const k = this.books.get(f.b.id)
    if (k && k.trouble > 0) this.defend(f.b, k)
    else this.e.counter.open(k ? this.office(f, k) : this.sale(f))
    return true
  }

  private view(f: Front): Desk['frame'] {
    const { b } = f
    return (shot, turn) => {
      const [fx, fz] = [b.dz, -b.dx]
      const a = turn * 0.4
      const back = 4.5 + b.half
      shot.fov = 48
      shot.eye.set(
        b.x + fx * back * 0.7 + b.dx * (a * 4 - 1.5),
        f.y + 2.3,
        b.z + fz * back * 0.7 + b.dz * (a * 4 - 1.5)
      )
      shot.look.set(
        b.x - fx * b.depth * 0.6 - fz * b.half * 0.7,
        f.y + 1.6,
        b.z - fz * b.depth * 0.6 + fx * b.half * 0.7
      )
    }
  }

  private sale(f: Front): Desk {
    const { b } = f
    return {
      title: b.name,
      hindi: b.hindi,
      keeper: 'Broker Jain Sahab',
      face: 5,
      greeting: b.pitch,
      verb: 'Buy',
      shelves: () => [
        {
          name: 'For Sale',
          rows: [
            {
              id: 'buy',
              name: 'Buy This Business',
              note: `Pays ₹${b.income} every midnight. A full store room of ${b.goods} lasts ${FULL} days.`,
              price: b.price
            }
          ]
        }
      ],
      pick: () => {
        if (!this.e.charge(b.price, 'The broker')) return 'Dreams are free. This is not.'
        this.books.set(b.id, { stock: FULL, level: 0, trouble: 0, earned: 0 })
        this.lower(f)
        this.raise(b)
        this.e.changed()
        this.e.counter.close()
        this.g.sound.play('missionPass')
        this.g.notify('Seth Ji', `${b.name} is yours. It pays ₹${b.income} every midnight.`, 'good')
        this.e.feed.post('buy', b.name)
        return ''
      },
      frame: this.view(f)
    }
  }

  private office(f: Front, k: Books): Desk {
    const { b } = f
    const [boss] = BOSS[b.style]
    const { e } = this
    return {
      title: b.name,
      hindi: b.hindi,
      keeper: boss,
      greeting: k.stock
        ? `We have ${b.goods} for ${k.stock} more ${k.stock === 1 ? 'day' : 'days'}, malik.`
        : `Malik, we are out of ${b.goods}. Nobody buys an empty shop.`,
      verb: 'Go',
      shelves: () => {
        const rows: CounterRow[] = [
          {
            id: 'fetch',
            name: 'Fetch Stock Yourself',
            note:
              k.stock === FULL
                ? 'The store room is full. Come back after a midnight or two.'
                : `Drive a load of ${b.goods} across town. Free, and it fills the store room.`,
            price: 0,
            level: [k.stock, FULL],
            state: k.stock === FULL ? 'locked' : undefined
          },
          {
            id: 'order',
            name: 'Order Stock',
            note: 'A supplier brings it. You pay for the ride.',
            price: refillPrice(b, k),
            state: k.stock === FULL ? 'locked' : undefined
          },
          {
            id: 'improve',
            name: 'Improve the Place',
            note:
              k.level < STEPS
                ? `Raises the daily income from ₹${incomeOf(b, k.level)} to ₹${incomeOf(b, k.level + 1)}.`
                : `As good as it gets. It pays ₹${incomeOf(b, k.level)} a day.`,
            price: k.level < STEPS ? improvePrice(b, k.level) : null,
            level: [k.level, STEPS],
            state: k.level < STEPS ? undefined : 'on'
          },
          {
            id: 'sell',
            name: 'Sell the Business',
            note: `Earned you ₹${k.earned} so far. The broker takes a third of the price.`,
            price: Math.round(b.price * 0.65),
            gain: true
          }
        ]
        return [{ name: 'Accounts', rows }]
      },
      pick: id => {
        if (id === 'order') {
          if (!e.charge(refillPrice(b, k), b.name))
            return 'We can fetch it ourselves, malik. The legs still work.'
          k.stock = FULL
          e.changed()
          return 'Everything is on the shelves.'
        }
        if (id === 'improve') {
          if (!e.charge(improvePrice(b, k.level), b.name)) return 'Next month, then.'
          k.level++
          e.changed()
          return 'Fresh paint and a better sign. People already look twice.'
        }
        if (id === 'sell') {
          this.books.delete(b.id)
          this.g.pay(Math.round(b.price * 0.65))
          this.lower(f)
          this.raise(b)
          e.changed()
          e.counter.close()
          return ''
        }
        e.counter.close()
        this.fetch(b, k)
        return ''
      },
      frame: this.view(f)
    }
  }

  /** Every midnight: pays you, and sometimes something goes wrong. */
  newDay(day: number) {
    let total = 0
    const empty: string[] = []
    for (const b of BUSINESSES) {
      const k = this.books.get(b.id)
      if (!k) continue
      total += closeDay(b, k)
      if (!k.stock) empty.push(b.name)
    }
    if (total) {
      this.g.pay(total)
      this.g.notify(
        'Daily Income',
        `Your businesses paid ₹${total}.${empty.length ? ` ${empty[0]} needs stock.` : ''}`,
        'good'
      )
    } else if (empty.length)
      this.g.notify('Out of Stock', `${empty[0]} earned nothing today.`, 'bad')
    this.risk(day)
  }

  /** Thugs visit one of your places every few days. It never happens to a place you just bought. */
  private risk(day: number) {
    const open = BUSINESSES.filter(b => {
      const k = this.books.get(b.id)
      return k && !k.trouble && k.earned > b.income
    })
    if (!open.length || day % 3 || [...this.books.values()].some(k => k.trouble > 0)) return
    const b = open[Math.floor(Math.random() * open.length)]
    const k = this.books.get(b.id)
    if (!k) return
    k.trouble = HELP
    this.g.notify(
      BOSS[b.style][0],
      `Malik, goondas are breaking ${b.name}! Come before they empty the till.`,
      'bad'
    )
    this.e.feed.post('raid', b.name)
  }

  pass() {
    const h = this.g.view.sky.hour
    const gone = this.hour < 0 ? 0 : elapsed(this.hour, h)
    this.hour = h
    if (this.g.missions.active) return
    for (const b of BUSINESSES) {
      const k = this.books.get(b.id)
      if (!k?.trouble) continue
      k.trouble = Math.max(0, k.trouble - gone)
      if (k.trouble) continue
      const lost = Math.min(this.g.money, incomeOf(b, k.level))
      k.stock = 0
      this.g.pay(-lost)
      this.g.notify(
        'Too Late',
        `The goondas took ₹${lost} and all the stock from ${b.name}.`,
        'bad'
      )
    }
  }

  private job(b: Business, title: string, run: MissionDef['run']): MissionDef {
    return {
      id: `biz-${b.id}`,
      title,
      giver: '',
      brief: '',
      hero: this.g.player.hero,
      reward: 0,
      x: b.x,
      z: b.z,
      after: [],
      run
    }
  }

  /** Beat the men who came to break your place. */
  private defend(b: Business, k: Books) {
    const { g, e } = this
    void g.missions.start(
      this.job(b, 'Protect the Shop', async m => {
        // Nobody calls the police on a shopkeeper who throws thieves out.
        g.police.enabled = false
        const n = b.price > 30000 ? 5 : b.price > 10000 ? 4 : 3
        const looks: LookId[] = ['enforcer', 'tshirt', 'shirt_3', 'shirt_2']
        const men = Array.from({ length: n }, (_, i) =>
          m.enemy(
            looks[i % looks.length],
            b.x + b.dz * (1.5 + i * 0.7) + b.dx * (i * 1.6 - n * 0.8),
            b.z - b.dx * (1.5 + i * 0.7) + b.dz * (i * 1.6 - n * 0.8),
            Math.atan2(-b.dz, b.dx)
          )
        )
        await m.say(BOSS[b.style][0], 'There! Those are the ones, malik!')
        await m.defeat(men, 'Throw the goondas out')
        k.trouble = 0
        const thanks = Math.round(incomeOf(b, k.level) / 20) * 10
        g.pay(thanks)
        e.changed()
        g.notify(
          'Shop Saved',
          `${b.name} is open again. The neighbours collected ₹${thanks} for you.`,
          'good'
        )
        e.feed.post('saved', b.name)
      })
    )
  }

  /** Take the shop's own vehicle to a wholesaler, load it, and bring it home. */
  private fetch(b: Business, k: Books) {
    const { g, e } = this
    void g.missions.start(
      this.job(b, 'Stock Run', async m => {
        // The wholesaler sits 350 to 700 m away, in whatever direction has a street.
        const a = Math.random() * Math.PI * 2
        const r = 350 + Math.random() * 350
        const at = m.kerb(b.x + Math.cos(a) * r, b.z + Math.sin(a) * r)
        const here = m.kerb(b.x + b.dz * 6, b.z - b.dx * 6)
        const v = m.vehicle(b.carrier, here.x, here.z, here.heading)
        m.tough(v, 0.6)
        m.failIf(() => v.wrecked, `The ${b.goods} went up in smoke.`)
        await m.board(v, `Get in the ${v.spec.name}`)
        await m.goTo(at.x, at.z, {
          radius: 9,
          stop: true,
          vehicle: v,
          text: `Drive to the wholesaler in ${areaAt(at.x, at.z)}`,
          label: 'Wholesaler',
          kind: 'business'
        })
        m.objective(`Wait while they load the ${b.goods}`)
        for (let i = 0; i < 3; i++) {
          await m.wait(0.8)
          g.sound.play('partFalls', { at: v.position, gain: 0.35 })
        }
        const start = v.health
        m.timer(50 + m.road(b.x, b.z) / 9)
        await m.goTo(b.x + b.dz * 1.5, b.z - b.dx * 1.5, {
          radius: 9,
          stop: true,
          vehicle: v,
          text: `Bring the ${b.goods} to ${b.name}`,
          label: b.name,
          kind: 'business'
        })
        m.timer(null)
        k.stock = FULL
        const tip = v.health > start - 0.05 ? Math.round(incomeOf(b, k.level) / 50) * 10 : 0
        if (tip) g.pay(tip)
        e.changed()
        g.notify(
          'Store Room Full',
          tip
            ? `Not a scratch on the load. ${BOSS[b.style][0]} found ₹${tip} for you.`
            : `${b.name} can trade for ${FULL} days.`,
          'good'
        )
      })
    )
  }

  update() {
    const { g } = this
    if (g.time < this.at) return
    this.at = g.time + 0.5
    const { pos } = g.player
    for (const f of this.fronts.values())
      if (Math.hypot(f.b.x - pos.x, f.b.z - pos.z) > FAR) this.lower(f)
    for (const b of BUSINESSES)
      if (!this.fronts.has(b.id) && Math.hypot(b.x - pos.x, b.z - pos.z) < NEAR) {
        this.raise(b)
        return
      }
  }

  private lower(f: Front) {
    this.g.view.scene.remove(f.group)
    this.g.physics.removeStatic(`biz:${f.b.id}`)
    f.dispose()
    this.fronts.delete(f.b.id)
  }

  clear() {
    for (const f of [...this.fronts.values()]) this.lower(f)
  }

  private raise(b: Business) {
    const { g } = this
    const front = buildFront(
      {
        ...b,
        ...FACE[b.style],
        sign: b.name,
        signHindi: b.hindi,
        signPaint: this.books.has(b.id) ? '#1f6a4a' : '#8a3a2a',
        extra: (m, s, solid) => dress(b, m, s, solid)
      },
      (x, z) => g.ground.at(x, z),
      g.view.cityMaterial
    )
    g.view.scene.add(front.group)
    g.physics.addStatic(`biz:${b.id}`, front.solid)
    this.fronts.set(b.id, { b, ...front })
  }

  *blips() {
    for (const b of BUSINESSES) {
      const k = this.books.get(b.id)
      yield {
        id: b.id,
        x: b.x,
        z: b.z,
        kind: k?.trouble ? ('enemy' as const) : ('business' as const),
        label: !k
          ? `${b.name}, for sale`
          : k.trouble
            ? `${b.name} needs help`
            : k.stock
              ? b.name
              : `${b.name}, out of stock`,
        pinned: !!k?.trouble
      }
    }
  }

  write() {
    return Object.fromEntries(this.books)
  }

  read(data: unknown) {
    this.books.clear()
    this.hour = -1
    const all = fields(data)
    for (const b of BUSINESSES) {
      if (!all[b.id]) continue
      const k = fields(all[b.id])
      const whole = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.floor(num(v, 0))))
      this.books.set(b.id, {
        stock: whole(k.stock, FULL),
        level: whole(k.level, STEPS),
        trouble: Math.min(HELP, Math.max(0, num(k.trouble, 0))),
        earned: whole(k.earned, 1e9)
      })
    }
  }
}

/** Things in the yard that say what a place does. */
function dress(b: Business, m: MeshBuilder, s: Spot, solid: Solid) {
  const r = random(b.price)
  const spot = (u: number, v: number): Spot => {
    const [x, z] = at(s, u, v)
    return { ...s, x, z }
  }
  const slab = (
    u: number,
    v: number,
    up: number,
    size: readonly [number, number, number],
    c: Rgb
  ) => {
    const p = at(s, u, v)
    m.box(p[0], s.y + up, p[1], size[0], size[1], size[2], s.dx, s.dz, L.MARBLE, c, 1 / 2)
    solid.box(p[0], s.y + up, p[1], size[0], size[1], size[2], s.dx, s.dz)
  }
  if (b.style === 'tea') teaStall(m, spot(-0.3, -0.55), r, solid)
  else if (b.style === 'rooftop' || b.style === 'jetty') seats(m, spot(-1.2, -1.2), 1.1, r, solid)
  else if (b.style === 'puppet') wares(m, spot(-1.4, -b.depth + HOUSE_DEEP), 0.8, 0.6, 2, r)
  else if (b.style === 'marble')
    for (let i = 0; i < 7; i++) {
      const c: Rgb = i % 3 ? [236, 234, 228] : hex('#b9c8b4')
      // Slabs lean in racks on one side, and rough blocks wait on the other.
      slab(-5 + i * 0.32, -3.4, 0, [0.06, 1.7 - (i % 2) * 0.2, 1.3], c)
      if (i < 4) slab(4.4 - (i % 2) * 0.2, -1.4 - i * 1.1, 0, [0.9, 0.8 + (i % 2) * 0.35, 0.48], c)
    }
  else wares(m, spot(-b.half + 1.1, -b.depth + HOUSE_DEEP), 0.9, 0.7, 4, r)
}

export const bossOf = (b: Business) => BOSS[b.style][0]
