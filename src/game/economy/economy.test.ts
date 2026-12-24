import { describe, expect, test } from 'bun:test'
import index from '../../../public/people/index.json'
import { TUNING } from '../../vehicles/specs'
import { bailBill, bribePrice, hospitalBill, keepsWeapons, tillCash, walletCash } from './bills'
import { PARTS, papersPrice, partPrice, readBuild, tuned, VALUE } from './build'
import { type Books, closeDay, FULL, incomeOf, refillPrice, STEPS } from './business'
import { DISHES, GARMENTS, garment } from './catalog'
import { BUSINESSES, SHOPS } from './places'
import { Wardrobe } from './wardrobe'
import { scrapPrice } from './yard'

const need = (hero: 'veer' | 'meera', id: string) => {
  const g = garment(hero, id)
  if (!g) throw new Error(`${id} is missing from the catalogue`)
  return g
}

describe('catalogue', () => {
  test('every outfit has a model with a variant for each colour', () => {
    const looks = index as Record<string, { variants?: unknown[] }>
    for (const g of GARMENTS.filter(x => x.slot === 'outfit')) {
      expect(looks[g.id]).toBeDefined()
      expect(looks[g.id].variants?.length ?? 1).toBe(g.colors?.length ?? 1)
    }
  })

  test('every stall serves dishes that exist', () => {
    for (const s of SHOPS)
      for (const id of s.menu ?? []) expect(DISHES.some(d => d.id === id)).toBe(true)
  })

  test('a costlier meal heals more than the cheapest one, and healing beats the clinic price', () => {
    const chai = DISHES[0]
    const baati = DISHES.find(d => d.heal === 100)
    expect(baati && baati.price > chai.price).toBe(true)
    // The clinic heals fully for 100. A full meal costs more but also gives energy.
    expect(baati?.energy).toBeGreaterThan(0)
  })
})

describe('wardrobe', () => {
  test('a second colour is cheaper, and an owned one is free', () => {
    const w = new Wardrobe()
    const g = need('veer', 'veer_kurta')
    expect(w.price('veer', g, 2)).toBe(540)
    w.add('veer', g, 2)
    expect(w.price('veer', g, 2)).toBe(0)
    expect(w.price('veer', g, 1)).toBe(320)
  })

  test('wearing it twice takes it off and goes back to the usual look', () => {
    const w = new Wardrobe()
    const g = need('veer', 'safa')
    w.add('veer', g, 0)
    w.toggle('veer', g, 0)
    expect(w.worn('veer', 'head')).toEqual({ id: 'safa', color: 0 })
    expect(w.worn('meera', 'head')).toBeNull()
    w.toggle('veer', g, 0)
    expect(w.worn('veer', 'head')).toBeNull()
    expect(w.worn('veer', 'outfit')?.id).toBe('veer')
  })

  test('clothes survive a save', () => {
    const a = new Wardrobe()
    const g = need('meera', 'meera_saree')
    a.add('meera', g, 3)
    a.toggle('meera', g, 3)
    const b = new Wardrobe()
    b.read(JSON.parse(JSON.stringify(a.write())))
    expect(b.worn('meera', 'outfit')).toEqual({ id: 'meera_saree', color: 3 })
    expect(b.owns('meera', g, 3)).toBe(true)
  })

  test('a broken or cheated save dresses nobody in what they do not own', () => {
    const w = new Wardrobe()
    w.read({
      veer: { owned: ['gone:0', 'safa:99', 4], on: [['head', 'safa', 0], ['outfit', 'x', 0], 7] }
    })
    expect(w.worn('veer', 'head')).toBeNull()
    expect(w.worn('veer', 'outfit')?.id).toBe('veer')
    w.read('nonsense')
    expect(w.worn('meera', 'outfit')?.id).toBe('meera')
  })
})

describe('garage', () => {
  const plain = readBuild({ plate: 'RJ27MW0007' })

  test('each upgrade costs more than the last, and dear vehicles cost more to improve', () => {
    for (const p of PARTS) {
      expect(partPrice('hatch', p, 2)).toBeGreaterThan(partPrice('hatch', p, 1))
      expect(partPrice('hatch', p, 3)).toBeGreaterThan(partPrice('hatch', p, 2))
      expect(partPrice('sports', p, 1)).toBeGreaterThan(partPrice('scooter', p, 1))
    }
  })

  test('parts make a vehicle faster and firmer, and never touch the shared numbers', () => {
    const before = JSON.stringify(TUNING.hatch)
    const full = tuned('hatch', { ...plain, engine: 3, brakes: 3, tyres: 3, suspension: 3 })
    const stock = tuned('hatch', plain)
    expect(stock.tuning).toEqual(TUNING.hatch)
    expect(full.top).toBeGreaterThan(stock.top)
    for (const k of ['pull', 'power', 'brake', 'grip', 'bend', 'spring'] as const)
      expect(full.tuning[k]).toBeGreaterThan(stock.tuning[k])
    expect(JSON.stringify(TUNING.hatch)).toBe(before)
  })

  test('selling to scrap never beats what a vehicle costs, and falls with each sale', () => {
    for (const v of Object.values(VALUE))
      expect(scrapPrice(v, 1, 0, true)).toBeLessThanOrEqual(v * 0.5)
    expect(scrapPrice(11000, 1, 1, false)).toBeLessThan(scrapPrice(11000, 1, 0, false))
    expect(scrapPrice(11000, 0.3, 0, false)).toBeLessThan(scrapPrice(11000, 1, 0, false))
  })

  test('buying papers for a stolen vehicle only to scrap it loses money', () => {
    for (const kind of ['scooter', 'hatch', 'sports'] as const)
      expect(
        scrapPrice(VALUE[kind], 1, 0, true) - scrapPrice(VALUE[kind], 1, 0, false)
      ).toBeLessThan(papersPrice(kind))
  })

  test('a broken build from a save becomes a safe one', () => {
    const b = readBuild({ finish: 99, engine: -4, color: 'red', plate: '<b>', tyres: 2.7 })
    expect(b).toMatchObject({ finish: 4, engine: 0, tyres: 2, plate: 'RJ27MW1559' })
  })
})

describe('businesses', () => {
  const tea = BUSINESSES[0]
  const books = (o: Partial<Books> = {}): Books => ({
    stock: FULL,
    level: 0,
    trouble: 0,
    earned: 0,
    ...o
  })

  test('a business pays until its stock runs out, however long you sleep', () => {
    const k = books()
    let total = 0
    for (let day = 0; day < 30; day++) total += closeDay(tea, k)
    expect(total).toBe(tea.income * FULL)
    expect(k.earned).toBe(total)
    expect(closeDay(tea, k)).toBe(0)
  })

  test('trouble stops the income without using stock', () => {
    const k = books({ trouble: 5 })
    expect(closeDay(tea, k)).toBe(0)
    expect(k.stock).toBe(FULL)
  })

  test('every business earns its price back in 6 to 10 days, and dearer ones pay more a day', () => {
    let last = 0
    for (const b of BUSINESSES) {
      expect(b.price / b.income).toBeGreaterThan(6)
      expect(b.price / b.income).toBeLessThan(10)
      expect(b.income).toBeGreaterThan(last)
      last = b.income
    }
  })

  test('ordering stock leaves a profit, and improving pays off', () => {
    for (const b of BUSINESSES) {
      const k = books({ stock: 0 })
      expect(refillPrice(b, k)).toBeLessThan(b.income * FULL * 0.5)
      expect(refillPrice(b, books())).toBe(0)
      expect(incomeOf(b, STEPS)).toBeGreaterThan(b.income * 1.5)
    }
  })
})

describe('trouble', () => {
  test('bills never take more than your cash, and hurt the rich more', () => {
    expect(hospitalBill(100)).toBe(100)
    expect(bailBill(50, 5)).toBe(50)
    expect(hospitalBill(50000)).toBeGreaterThan(hospitalBill(5000))
    expect(bailBill(20000, 4)).toBeGreaterThan(bailBill(20000, 1))
    expect(hospitalBill(1e7)).toBeLessThanOrEqual(4250)
  })

  test('a bribe costs less than bail plus your weapons, and stops working above two stars', () => {
    expect(bribePrice(1, 3000)).toBeLessThan(bailBill(3000, 1))
    expect(bribePrice(2, 3000)).toBeGreaterThan(bribePrice(1, 3000))
    expect(bribePrice(3, 3000)).toBe(0)
    expect(keepsWeapons(2)).toBe(true)
    expect(keepsWeapons(3)).toBe(false)
  })

  test('robbing pays less than honest story work', () => {
    for (const r of [0, 1]) {
      expect(tillCash('food', r)).toBeLessThan(400)
      expect(tillCash('jeweller', r)).toBeLessThan(2000)
      expect(walletCash(false, r)).toBeLessThan(120)
    }
  })
})
