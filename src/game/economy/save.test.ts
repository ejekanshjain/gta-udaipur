import { describe, expect, test } from 'bun:test'
import type { Game } from '../game'
import { Trade } from './business'
import { Heroes } from './heroes'
import { Homes } from './homes'
import { elapsed, midnight } from './hours'
import type { Economy } from './index'
import { Rides } from './rides'
import { Skills } from './skills'

// These systems only touch the world while it runs. Reading and writing a save needs none of it.
const g = { player: { vehicle: null }, fleet: { all: new Set() } } as unknown as Game
const e = {} as Economy
const json = (v: unknown) => JSON.parse(JSON.stringify(v))

describe('what you own survives a save', () => {
  test('vehicles keep their work, insurance, and place, and stolen kinds are dropped', () => {
    const a = new Rides(g, e)
    a.read([
      {
        kind: 'hatch',
        build: { plate: 'RJ27MW0007', engine: 2, color: 0x123456 },
        health: 0.8,
        insured: true,
        spot: { x: 5, z: 6, heading: 1 },
        home: 'home-villa',
        left: 3
      },
      { kind: 'police', build: {}, spot: 'yard' },
      { kind: 'nonsense' },
      'broken'
    ])
    expect(a.list.length).toBe(1)
    const b = new Rides(g, e)
    b.read(json(a.write()))
    expect(b.list[0]).toMatchObject({
      kind: 'hatch',
      health: 0.8,
      insured: true,
      home: 'home-villa',
      left: 3
    })
    expect(b.list[0].build).toMatchObject({ plate: 'RJ27MW0007', engine: 2, color: 0x123456 })
    expect(b.list[0].spot).toEqual({ x: 5, z: 6, heading: 1 })
  })

  test('a vehicle with a broken place waits in the tow yard instead of the middle of nowhere', () => {
    const r = new Rides(g, e)
    r.read([{ kind: 'scooter', build: {}, spot: { x: 'far' } }])
    expect(r.list[0].spot).toBe('yard')
  })

  test('everyone owns the first room, and unknown homes are ignored', () => {
    const h = new Homes(g, e)
    h.read(undefined)
    expect([...h.owned]).toEqual(['home-hathipol'])
    h.read({ owned: ['home-villa', 'taj-mahal'] })
    expect([...h.owned].sort()).toEqual(['home-hathipol', 'home-villa'])
    const again = new Homes(g, e)
    again.read(json(h.write()))
    expect(again.owned.has('home-villa')).toBe(true)
  })

  test('businesses keep their books inside sane limits', () => {
    const t = new Trade(g, e)
    t.read({ 'biz-chai': { stock: 99, level: 9, earned: 500 }, fake: { stock: 1 } })
    expect(t.write()).toEqual({ 'biz-chai': { stock: 4, level: 3, trouble: 0, earned: 500 } })
  })

  test('skills start different for each hero, grow slower near the top, and stay within 100', () => {
    const s = new Skills()
    expect(s.of('veer', 'driving')).toBeGreaterThan(s.of('meera', 'driving'))
    const low = s.of('veer', 'flying')
    s.train('veer', 'flying', 1)
    const early = s.of('veer', 'flying') - low
    s.read({ veer: { flying: 95 } })
    s.train('veer', 'flying', 1)
    expect(s.of('veer', 'flying') - 0.95).toBeLessThan(early)
    s.train('veer', 'flying', 1e6)
    expect(s.of('veer', 'flying')).toBe(1)
    s.read({ veer: { flying: 'lots' } })
    expect(s.of('veer', 'flying')).toBe(low)
  })

  test('a hero remembers where you left the other one', () => {
    const h = new Heroes(g, e)
    h.read({ charge: 5, left: { meera: { x: 1, z: 2, heading: 0, at: 9 }, veer: { x: 'no' } } })
    expect(json(h.write())).toEqual({
      charge: 1,
      left: { meera: { x: 1, z: 2, heading: 0, at: 9 } }
    })
  })
})

describe('the clock', () => {
  test('midnight counts once, and turning the clock back a little is not a new day', () => {
    expect(elapsed(23.5, 0.5)).toBe(1)
    expect(midnight(23.5, 0.5)).toBe(true)
    expect(midnight(9, 7.5)).toBe(false)
    expect(elapsed(9, 7.5)).toBe(0)
    expect(midnight(1.2, 23.9)).toBe(false)
    expect(elapsed(22, 7)).toBe(9)
  })
})
