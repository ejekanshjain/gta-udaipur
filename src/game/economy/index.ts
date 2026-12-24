import { SPECS, type Vehicle } from '../../vehicles'
import type { Game } from '../game'
import { areaAt } from '../roads'
import { fields, num } from '../save'
import { type Blip, type Command, store } from '../store'
import { Advice } from './advice'
import { bailBill, hospitalBill, keepsWeapons } from './bills'
import { FULL, incomeOf, refillPrice, Trade } from './business'
import { Counter } from './counter'
import { Feed } from './feed'
import { pretty } from './garage'
import { Heroes } from './heroes'
import { Homes } from './homes'
import { toot } from './horns'
import { midnight } from './hours'
import { Meals } from './meals'
import { BUSINESSES, HOMES, SHOPS } from './places'
import { Rides } from './rides'
import { Shops } from './shops'
import { SKILLS, type Skill, Skills } from './skills'
import { Street } from './street'
import { Wardrobe } from './wardrobe'

/** What Pappu charges to bring you a vehicle. */
export const DELIVERY = 150

/** Money, shops, and everything you own. */
export class Economy {
  readonly wardrobe = new Wardrobe()
  readonly counter: Counter
  readonly meals: Meals
  readonly shops: Shops
  readonly rides: Rides
  readonly homes: Homes
  readonly trade: Trade
  readonly feed: Feed
  readonly street: Street
  readonly heroes: Heroes
  readonly skills = new Skills()
  private readonly advice: Advice
  /** Money in the bank. Nothing takes it but you. */
  bank = 0
  /** Stars you had when the police caught you. */
  private caughtAt = 1

  /** Vehicles the scrap dealer bought since midnight. */
  soldToday = 0

  /** Days since the story began, for income, bills, and prices that recover overnight. */
  day = 0
  private hour = -1

  constructor(private readonly g: Game) {
    this.counter = new Counter(g)
    this.meals = new Meals(g)
    this.shops = new Shops(g, this)
    this.rides = new Rides(g, this)
    this.homes = new Homes(g, this)
    this.trade = new Trade(g, this)
    this.feed = new Feed(g)
    this.street = new Street(g, this)
    this.heroes = new Heroes(g, this)
    this.advice = new Advice(g, this)
    this.skills.onStep = (_, skill, level) => {
      const s = SKILLS.find(q => q.id === skill)
      if (s) g.notify(`${s.name} ${level}`, `${s.gives}.`, 'good')
    }
    g.saves.add('economy', {
      write: () => ({
        wardrobe: this.wardrobe.write(),
        rides: this.rides.write(),
        homes: this.homes.write(),
        trade: this.trade.write(),
        feed: this.feed.write(),
        heroes: this.heroes.write(),
        skills: this.skills.write(),
        advice: this.advice.write(),
        robbed: this.street.write(),
        bank: this.bank,
        day: this.day,
        soldToday: this.soldToday
      }),
      read: data => {
        const d = fields(data)
        this.wardrobe.read(d.wardrobe)
        this.rides.read(d.rides)
        this.homes.read(d.homes)
        this.trade.read(d.trade)
        this.feed.read(d.feed)
        this.heroes.read(d.heroes)
        this.skills.read(d.skills)
        this.advice.read(d.advice)
        this.street.read(d.robbed)
        this.bank = Math.max(0, Math.floor(num(d.bank, 0)))
        this.day = Math.floor(num(d.day, 0))
        this.soldToday = Math.floor(num(d.soldToday, 0))
        this.hour = -1
        this.show()
        this.dress()
      }
    })
  }

  /** Dresses the hero you play in what they own. */
  dress() {
    // The save loads before the hero exists.
    const p = this.g.player
    if (p) this.wardrobe.dress(p.person, p.hero)
  }

  /** Takes money for something: cash first, then your bank card. Returns false and says so when you can't afford it. */
  charge(n: number, where: string) {
    const { g } = this
    const cash = Math.min(g.money, n)
    if (cash + this.bank < n) {
      g.sound.play('uiBack')
      g.notify('Not Enough Money', `${where} wants ₹${n}. You have ₹${g.money + this.bank}.`, 'bad')
      return false
    }
    this.bank -= n - cash
    g.pay(-cash)
    g.sound.play('cash')
    this.show()
    return true
  }

  /** Moves cash into the bank, or out of it when n is negative. */
  transfer(n: number) {
    const amount = n > 0 ? Math.min(n, this.g.money) : -Math.min(-n, this.bank)
    this.bank += amount
    this.g.pay(-amount)
    this.show()
    this.changed()
  }

  /** What you can spend in total, for price tags. */
  private show() {
    store.set({ bank: this.bank })
  }

  /** Remembers how wanted you were, before the police close the case. */
  caught(stars: number) {
    this.caughtAt = Math.max(1, stars)
  }

  /** The bill after a death or an arrest, and whether the police keep your weapons. */
  bill(kind: 'wasted' | 'busted') {
    const { money } = this.g
    return kind === 'wasted'
      ? { fee: hospitalBill(money), strip: false }
      : { fee: bailBill(money, this.caughtAt), strip: !keepsWeapons(this.caughtAt) }
  }

  /** Saves after you buy or change something, so a closed tab never costs you. */
  changed() {
    this.g.save()
  }

  /** Sounds the horn a garage fitted. Returns false when the vehicle still has its own. */
  horn(v: Vehicle) {
    return toot(this.g, v, this.rides.horn(v))
  }

  /** Everything around the hero is about to go, because they travel far away. */
  clear() {
    this.shops.clear()
    this.homes.clear()
    this.trade.clear()
    this.street.clear()
    this.rides.clear()
  }

  prompt() {
    return this.street.prompt() || this.homes.prompt() || this.trade.prompt() || this.shops.prompt()
  }

  private skill(s: Skill) {
    return this.skills.of(this.g.player.hero, s)
  }

  /** Seconds of sprinting before the hero tires. Food doubles it for a while. */
  get wind() {
    return (10 + 12 * this.skill('stamina')) * (this.g.time < this.meals.freshUntil ? 2 : 1)
  }

  /** How far shots stray, where 1 is the weapon's own spread. */
  get hands() {
    return (1.2 - 0.45 * this.skill('shooting')) * this.heroes.steady
  }

  /** How much harder a blow lands. Each one is practice. */
  fist() {
    this.skills.train(this.g.player.hero, 'strength', 0.18)
    return 0.9 + 0.4 * this.skill('strength')
  }

  /** How far your noise carries, where 1 is the usual distance. */
  get hush() {
    return 1.1 - 0.45 * this.skill('stealth')
  }

  /** How wild an animal gets under the hero, where 1 is a beginner. */
  get seat() {
    return 1 - 0.45 * this.skill('riding')
  }

  /** How much of a crash the hero feels, where 1 is a beginner. */
  brace(v: Vehicle) {
    return 1 - 0.4 * this.skill(v.spec.class === 'air' ? 'flying' : 'driving')
  }

  private hits = 0
  private crashed = 0
  /** Turns what you do into practice. Runs four times a second. */
  private practise() {
    const { g } = this
    if (g.time < this.practiceAt) return
    this.practiceAt = g.time + 0.25
    const { player } = g
    const { hero } = player
    const learn = (s: Skill, n: number) => this.skills.train(hero, s, n)
    const v = player.inVehicle ? player.vehicle : null
    if (v) {
      const air = v.spec.class === 'air'
      v.soak = Math.max(v.soak, 0.45 * this.skill(air ? 'flying' : 'driving'))
      if (v.crashed !== this.crashed) this.crashed = v.crashed
      else if (air) learn('flying', 0.02)
      else if (player.speed > 14) learn('driving', 0.012)
      if (player.speed > 42 && !air) this.feed.post('fast', v.spec.name)
      if (v.fallen && v.spec.class !== 'bike') this.feed.post('crash', v.spec.name)
    } else if (g.riding.riding) learn('riding', 0.03)
    else if (player.state === 'swim') {
      learn('stamina', 0.012)
      this.feed.post('swim')
    } else if (player.state === 'foot') {
      if (player.speed > 4.6) learn('stamina', 0.02)
      if (g.combat.stealth.sneaking && g.crowd.nearest(player.pos, 9, n => n.alive))
        learn('stealth', 0.03)
    }
    const hit = store.state.hit?.id ?? 0
    if (hit !== this.hits) {
      this.hits = hit
      if (player.aiming) {
        learn('shooting', store.state.hit?.kill ? 0.5 : 0.22)
        if (hero === 'meera') this.heroes.earn(0.03)
      }
    }
    // The city notices when the police start and stop chasing you.
    const { stars } = g.police
    if (stars >= 2 && this.stars < 2) this.feed.post('chase')
    else if (!stars && this.stars >= 2 && player.state !== 'dead') this.feed.post('escape')
    this.stars = stars
  }
  private practiceAt = 0
  private stars = 0

  /** Handles the use button. Returns true when it did something. */
  use() {
    return this.street.use() || this.homes.use() || this.trade.use() || this.shops.use()
  }

  /** Writes everything you own to the phone. */
  ledger() {
    const { rides, trade, homes, skills, g } = this
    store.set({
      ledger: {
        income: BUSINESSES.reduce((n, b) => {
          const k = trade.books.get(b.id)
          return n + (k?.stock && !k.trouble ? incomeOf(b, k.level) : 0)
        }, 0),
        homes: HOMES.map(({ id, name, price, parking, x, z }) => ({
          id,
          name,
          price,
          x,
          z,
          owned: homes.owned.has(id),
          parking: `${rides.list.filter(r => r.home === id).length} of ${parking} parked`
        })),
        trades: BUSINESSES.map(b => {
          const k = trade.books.get(b.id)
          return {
            id: b.id,
            name: b.name,
            owned: !!k,
            price: b.price,
            income: incomeOf(b, k?.level ?? 0),
            stock: [k?.stock ?? 0, FULL],
            trouble: !!k?.trouble,
            refill: k ? refillPrice(b, k) : 0,
            x: b.x,
            z: b.z
          }
        }),
        rides: rides.list.map(r => {
          const at = r.spot === 'yard' ? (SHOPS.find(s => s.kind === 'tow') ?? SHOPS[0]) : r.spot
          return {
            id: r.id,
            name: SPECS[r.kind].name,
            plate: pretty(r.build.plate),
            towed: r.spot === 'yard',
            where:
              r.spot === 'yard'
                ? 'Tow yard'
                : (HOMES.find(h => h.id === r.home)?.name ?? areaAt(at.x, at.z)),
            insured: r.insured,
            health: r.health,
            x: at.x,
            z: at.z
          }
        }),
        skills: SKILLS.map(s => ({
          name: s.name,
          grows: s.grows,
          gives: s.gives,
          value: skills.of(g.player.hero, s.id)
        }))
      }
    })
  }

  /** Things you can arrange by phone. */
  phone(act: 'stock' | 'bring', id: string) {
    const { g } = this
    if (act === 'stock') {
      const b = BUSINESSES.find(q => q.id === id)
      const k = this.trade.books.get(id)
      if (!b || !k || k.stock >= FULL || !this.charge(refillPrice(b, k), b.name)) return
      k.stock = FULL
      this.changed()
      this.ledger()
      return
    }
    const r = this.rides.list.find(q => String(q.id) === id)
    if (!r || r.spot === 'yard') return
    g.resume()
    const { x, z } = g.player.pos
    const road = g.world.nearestRoad(x, z, 70, e => g.world.edgeClass[e] <= 5)
    const boat = SPECS[r.kind].class === 'boat'
    if (
      !road ||
      boat ||
      g.missions.active ||
      g.police.stars ||
      this.rides.vehicle(r) === g.player.vehicle
    ) {
      g.notify(
        'Pappu',
        boat
          ? 'A boat? On the road? No, bhai.'
          : 'I can’t bring it there now. Stand near a quiet street.',
        'bad'
      )
      return
    }
    if (!this.charge(DELIVERY, 'Pappu')) return
    g.notify('Pappu', `Bringing your ${SPECS[r.kind].name}. Two minutes, which means five.`, 'info')
    g.later(5, () => {
      this.rides.bring(r, road.x, road.z, Math.atan2(road.dx, road.dz))
      g.notify('Pappu', `Your ${SPECS[r.kind].name} is on the road beside you.`, 'good')
    })
  }

  command(c: Extract<Command, { do: 'counter' }>) {
    this.counter.command(c)
  }

  /** Lets everything that runs on the clock notice that time went by. */
  pass() {
    this.calendar()
    this.homes.pass()
    this.trade.pass()
    this.rides.pass()
  }

  /** Counts days by watching the clock pass midnight, whether you wait, sleep, or drive. */
  private calendar() {
    const h = this.g.view.sky.hour
    if (this.hour >= 0 && midnight(this.hour, h)) {
      this.day++
      this.soldToday = 0
      this.feed.newDay(this.day)
      this.trade.newDay(this.day)
    }
    this.hour = h
  }

  /** dt is world time, and real is yours, which an ability does not slow. */
  update(dt: number, real: number) {
    this.practise()
    this.heroes.update(real)
    this.pass()
    this.shops.update(dt)
    this.homes.update(dt)
    this.trade.update()
    this.street.update(dt)
    this.rides.update()
    this.meals.update(dt)
    this.counter.update(dt)
    this.advice.update()
  }

  private marks: Blip[] = []
  private marksAt = -1
  /** Every place of yours and everything for sale. Listed again once a second, because the map asks far more often. */
  blips() {
    if (this.g.time > this.marksAt || !this.marks.length) {
      this.marksAt = this.g.time + 1
      this.marks = [
        ...this.shops.blips(),
        ...this.homes.blips(),
        ...this.trade.blips(),
        ...this.street.blips()
      ]
    }
    return this.marks
  }
}
