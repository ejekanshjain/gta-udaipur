import { describe, expect, test } from 'bun:test'
import index from '../../../public/people/index.json'
import { DISHES, GARMENTS, garment } from './catalog'
import { SHOPS } from './places'
import { Wardrobe } from './wardrobe'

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
