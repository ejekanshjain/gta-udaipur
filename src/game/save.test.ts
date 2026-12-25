import { expect, test } from 'bun:test'
import { loadSettings, repair, storeSave } from './save'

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

/** Stands in for the browser's storage. full makes every write fail, as a full disk does. */
const fakeStorage = (items: Record<string, string>, full = false) => {
  Object.assign(globalThis, {
    localStorage: {
      getItem: (k: string) => items[k] ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new Error('QuotaExceededError')
        items[k] = v
      }
    }
  })
  return items
}

test('settings outside their range fall back, so a damaged file cannot stop the sound or flip the camera', () => {
  fakeStorage({
    'gta-udaipur-settings':
      '{"master":1e999,"music":-3,"effects":40,"sensitivity":-1,"quality":"ultra","invertY":5}'
  })
  expect(loadSettings()).toMatchObject({
    master: 0.8,
    music: 0,
    effects: 1,
    sensitivity: 0,
    quality: 'medium',
    invertY: false
  })
})

test('a save that storage refuses reports the failure', () => {
  const save = repair({ version: 1 })
  if (!save) throw new Error('The empty save did not load.')
  fakeStorage({}, true)
  expect(storeSave(save)).toBe(false)
  const items = fakeStorage({})
  expect(storeSave(save)).toBe(true)
  expect(repair(JSON.parse(items['gta-udaipur-save']))).toEqual(save)
})
