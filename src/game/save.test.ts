import { expect, test } from 'bun:test'
import { repair } from './save'

test('a save from before heights, vehicles, and health were stored still loads', () => {
  const s = repair({ version: 1, hero: 'meera', x: 12, z: -300, money: 900, done: ['khamma'] })
  expect(s).toMatchObject({ hero: 'meera', x: 12, y: null, health: 100, ride: null, money: 900 })
})

test('damaged values fall back instead of reaching the game', () => {
  const s = repair({
    version: 1,
    hero: 7,
    x: 'left',
    y: Number.NaN,
    hour: -40,
    money: -5,
    health: 0,
    ride: 'toString',
    done: { length: 3 },
    weapons: [['pistol', 1e99], null, 'smg', [4, 4]],
    stats: ['a'],
    systems: 'none'
  })
  expect(s).toMatchObject({ hero: 'veer', x: 0, y: 0, hour: 0, money: 0, health: 1, ride: null })
  expect(s?.done).toEqual([])
  expect(s?.weapons.map(w => w[0])).toEqual(['pistol'])
})

test('anything that is not a save counts as no save', () => {
  for (const v of [null, 5, 'text', [], {}, { version: 9 }]) expect(repair(v)).toBeNull()
})
