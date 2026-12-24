import type { Person } from '../../people'
import { fields, texts } from '../save'
import type { HeroId } from '../store'
import { GARMENTS, type Garment, garment, type Slot } from './catalog'

/** A garment in one of its colours. */
export interface Worn {
  id: string
  color: number
}
type Outfit = Partial<Record<Slot, Worn>>

const HEROES: HeroId[] = ['veer', 'meera']
const SLOTS: Slot[] = [
  'outfit',
  'head',
  'eyes',
  'neck',
  'ears',
  'brow',
  'hair',
  'face',
  'dye',
  'hands'
]
/** What you wear when you wear nothing special in a place. These cost nothing. */
const BASE: Record<HeroId, Partial<Record<Slot, string>>> = {
  veer: { outfit: 'veer', hair: 'crop', face: 'stubble', dye: 'black' },
  meera: { outfit: 'meera' }
}
const TURBANS = new Set(GARMENTS.filter(g => g.slot === 'head').map(g => g.id))
const MEHNDI = ['', 'mehndi-fingers', 'mehndi-bel', 'mehndi-bridal']

const key = (id: string, color: number) => `${id}:${color}`

/** Clothes, turbans, jewellery, and haircuts of both heroes: what they own and what they have on. */
export class Wardrobe {
  private readonly owned: Record<HeroId, Set<string>> = { veer: new Set(), meera: new Set() }
  private readonly on: Record<HeroId, Outfit> = { veer: {}, meera: {} }

  /** What a hero has on in one place, with their usual look as the fallback. */
  worn(hero: HeroId, slot: Slot): Worn | null {
    const w = this.on[hero][slot]
    if (w) return w
    const id = BASE[hero][slot]
    return id ? { id, color: 0 } : null
  }

  owns(hero: HeroId, g: Garment, color: number) {
    return !g.price || this.owned[hero].has(key(g.id, color))
  }

  /** A garment you own in another colour costs less, because the tailor has your size. */
  price(hero: HeroId, g: Garment, color: number) {
    if (this.owns(hero, g, color)) return 0
    const known = g.colors?.some((_, i) => this.owned[hero].has(key(g.id, i)))
    return known ? Math.round((g.price * 0.6) / 10) * 10 : g.price
  }

  add(hero: HeroId, g: Garment, color: number) {
    this.owned[hero].add(key(g.id, color))
  }

  /** Puts something on, or takes it off when it is already worn and nothing has to replace it. */
  toggle(hero: HeroId, g: Garment, color: number) {
    const now = this.on[hero][g.slot]
    if (now?.id === g.id && now.color === color) delete this.on[hero][g.slot]
    else this.on[hero][g.slot] = { id: g.id, color }
  }

  /** Dresses a person as one hero. trial shows one more garment without wearing it for real. */
  dress(p: Person, hero: HeroId, trial?: { g: Garment; color: number }) {
    const at = (s: Slot) =>
      trial?.g.slot === s ? { id: trial.g.id, color: trial.color } : this.worn(hero, s)
    const outfit = at('outfit') ?? { id: hero, color: 0 }
    p.dress(outfit.id, outfit.color)
    const head = at('head')
    const pieces = (['head', 'eyes', 'neck', 'ears', 'brow'] as const).flatMap(s => at(s)?.id ?? [])
    p.accessorise(`${hero}_gear`, {
      pieces,
      cloth: head ? garment(hero, head.id)?.colors?.[head.color] : undefined,
      covered: pieces.some(i => TURBANS.has(i))
    })
    if (hero === 'veer')
      p.trim(
        'veer_cuts',
        at('hair')?.id ?? 'crop',
        at('face')?.id ?? 'stubble',
        at('dye')?.id ?? 'black'
      )
    else p.trim(null)
    p.mehndi = Math.max(0, MEHNDI.indexOf(at('hands')?.id ?? ''))
  }

  /** A short text that changes with your clothes. Police descriptions compare it. */
  signature(hero: HeroId) {
    return (['outfit', 'head', 'eyes'] as const)
      .map(s => this.worn(hero, s))
      .map(w => (w ? key(w.id, w.color) : '-'))
      .join('|')
  }

  write() {
    return Object.fromEntries(
      HEROES.map(h => [
        h,
        {
          owned: [...this.owned[h]],
          on: Object.entries(this.on[h]).map(([s, w]) => [s, w.id, w.color])
        }
      ])
    )
  }

  /** Drops anything that is no longer sold, so an old save can't dress a hero in a missing model. */
  read(data: unknown) {
    const all = fields(data)
    for (const h of HEROES) {
      const d = fields(all[h])
      const real = (id: string, color: number) => {
        const g = garment(h, id)
        return g && Number.isInteger(color) && color >= 0 && color < (g.colors?.length ?? 1)
          ? g
          : null
      }
      this.owned[h].clear()
      for (const k of texts(d.owned)) {
        const [id, c] = k.split(':')
        if (real(id, Number(c))) this.owned[h].add(k)
      }
      this.on[h] = {}
      for (const e of Array.isArray(d.on) ? d.on : []) {
        if (!Array.isArray(e)) continue
        const [slot, id, color] = e
        const g = real(String(id), Number(color))
        if (g && g.slot === slot && SLOTS.includes(slot) && this.owns(h, g, Number(color)))
          this.on[h][g.slot] = { id: g.id, color: Number(color) }
      }
    }
  }
}
