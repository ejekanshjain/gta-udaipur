import { expect, test } from 'bun:test'
import { bustle, choose, dayOfYear, festivalOn, fits, type SceneKind } from './schedule'

const now = (o = {}) => ({ hour: 12, rain: 0, area: 'old', festival: null, ...o })

test('scenes keep to their hours, even past midnight', () => {
  expect(fits('sweeper', now({ hour: 5.5 }))).toBe(true)
  expect(fits('sweeper', now({ hour: 14 }))).toBe(false)
  expect(fits('guard', now({ hour: 23 }))).toBe(true)
  expect(fits('guard', now({ hour: 3 }))).toBe(true)
  expect(fits('guard', now({ hour: 6 }))).toBe(false)
})

test('rain sends the dry scenes home, and visitors stay where visitors go', () => {
  expect(fits('cricket', now({ hour: 17 }))).toBe(true)
  expect(fits('cricket', now({ hour: 17, rain: 0.8 }))).toBe(false)
  expect(fits('tour', now({ area: 'village' }))).toBe(false)
  expect(fits('tour', now({ area: 'tourist' }))).toBe(true)
})

test('each festival comes once in a year of play and lasts one day of play', () => {
  const days = Array.from({ length: 36 }, (_, i) => festivalOn(i)).filter(Boolean)
  expect(days.sort()).toEqual(['diwali', 'ekadashi', 'gangaur', 'holi'])
  // The first one comes early enough for most players to see.
  expect(Array.from({ length: 5 }, (_, i) => festivalOn(i))).toContain('diwali')
  expect(dayOfYear(0)).toBe(283)
})

test('festival scenes need their festival, and the real date counts too', () => {
  expect(fits('holi', now({ hour: 10 }))).toBe(false)
  expect(fits('holi', now({ hour: 10, festival: 'holi' }))).toBe(true)
  expect(festivalOn(10, new Date(2026, 10, 8))).toBe('diwali')
  expect(festivalOn(10, new Date(2026, 5, 25))).toBe('ekadashi')
  expect(festivalOn(10, new Date(2026, 6, 1))).toBeNull()
})

test('evenings are busier than nights, and rain clears the street', () => {
  expect(bustle(19.5, null, 0)).toBeGreaterThan(bustle(3, null, 0) * 5)
  expect(bustle(19.5, null, 1)).toBeLessThan(bustle(19.5, null, 0) * 0.5)
  expect(bustle(20, 'diwali', 0)).toBeGreaterThan(bustle(20, null, 0))
})

test('never picks a scene that is running or does not fit', () => {
  const skip = new Set<SceneKind>(['chai'])
  for (let r = 0; r < 1; r += 0.05) {
    const k = choose({ ...now({ hour: 19 }), skip } as Parameters<typeof choose>[0], r)
    expect(k).not.toBe('chai')
    if (k) expect(fits(k, now({ hour: 19 }))).toBe(true)
  }
})
