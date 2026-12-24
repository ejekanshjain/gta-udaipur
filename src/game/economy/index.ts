import type { Game } from '../game'
import { fields } from '../save'
import type { Blip, Command } from '../store'
import { Counter } from './counter'
import { Meals } from './meals'
import { Shops } from './shops'
import { Wardrobe } from './wardrobe'

/** Money, shops, and everything you own. */
export class Economy {
  readonly wardrobe = new Wardrobe()
  readonly counter: Counter
  readonly meals: Meals
  readonly shops: Shops

  constructor(private readonly g: Game) {
    this.counter = new Counter(g)
    this.meals = new Meals(g)
    this.shops = new Shops(g, this)
    g.saves.add('economy', {
      write: () => ({ wardrobe: this.wardrobe.write() }),
      read: data => {
        this.wardrobe.read(fields(data).wardrobe)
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

  /** Takes money for something. Returns false and says so when you can't afford it. */
  charge(n: number, where: string) {
    const { g } = this
    if (g.money < n) {
      g.sound.play('uiBack')
      g.notify('Not Enough Money', `${where} wants ₹${n}. You have ₹${g.money}.`, 'bad')
      return false
    }
    g.pay(-n)
    g.sound.play('cash')
    return true
  }

  /** Saves after you buy or change something, so a closed tab never costs you. */
  changed() {
    this.g.save()
  }

  prompt() {
    return this.shops.prompt()
  }

  /** Handles the use button. Returns true when it did something. */
  use() {
    return this.shops.use()
  }

  command(c: Extract<Command, { do: 'counter' }>) {
    this.counter.command(c)
  }

  update(dt: number) {
    this.shops.update(dt)
    this.meals.update(dt)
    this.counter.update(dt)
  }

  *blips(): Iterable<Blip> {
    yield* this.shops.blips()
  }
}
