import { beforeEach, expect, test } from 'bun:test'
import { loadSave, Saves, storeSave } from './save'

const box = new Map<string, string>()
beforeEach(() => {
  box.clear()
  Object.assign(globalThis, {
    localStorage: {
      getItem: (k: string) => box.get(k) ?? null,
      setItem: (k: string, v: string) => box.set(k, v)
    }
  })
})

const old = { version: 1, hero: 'meera', x: 5, money: 900, done: ['a'], stats: { drove: 12 } }

test('a save from before the registry still loads', () => {
  box.set('gta-udaipur-save', JSON.stringify(old))
  const s = loadSave()
  expect(s).toMatchObject({ hero: 'meera', money: 900, done: ['a'], systems: {} })
  const saves = new Saves()
  let got: unknown = 'nothing yet'
  saves.add('races', { write: () => 1, read: d => (got = d) })
  saves.restore(s?.systems ?? {})
  expect(got).toBeUndefined()
})

test('data survives a round trip, including keys of systems that are not registered', () => {
  box.set('gta-udaipur-save', JSON.stringify(old))
  const s = loadSave()
  if (!s) throw new Error('no save')
  const saves = new Saves()
  saves.restore({ later: [1, 2] })
  saves.add('races', { write: () => ({ best: 61 }), read: () => {} })
  storeSave({ ...s, systems: saves.collect() })
  expect(loadSave()?.systems).toEqual({ later: [1, 2], races: { best: 61 } })
})

test('a new game clears every system, and one broken system does not stop the rest', () => {
  const saves = new Saves()
  saves.restore({ a: 'bad', b: 7 })
  let b: unknown
  saves.add('a', {
    write: () => 0,
    read: d => {
      if (d) throw new Error('bad data')
    }
  })
  saves.add('b', { write: () => b, read: d => (b = d) })
  expect(b).toBe(7)
  saves.restore({})
  expect(b).toBeUndefined()
  expect(saves.collect()).toEqual({ a: 0 })
  expect(() => saves.add('b', { write: () => 0, read: () => {} })).toThrow()
})
