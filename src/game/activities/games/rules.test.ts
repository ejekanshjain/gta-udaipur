import { expect, test } from 'bun:test'
import { squad } from '../waves'
import { strike } from './cricket'
import { bite } from './fishing'
import { cross } from './kite'

test('a clean cricket shot goes further than a mistimed one, and a bad one misses', () => {
  const clean = strike(0, 0, false, 0.5)
  const late = strike(0.12, 0, false, 0.5)
  expect(strike(0.25, 0, true, 0.5)).toBeNull()
  expect(clean?.speed ?? 0).toBeGreaterThan(late?.speed ?? 99)
  // Late swings slice to the off side, early ones drag to leg.
  expect(late?.angle ?? 0).toBeGreaterThan(0)
  expect(strike(-0.12, 0, false, 0.5)?.angle ?? 0).toBeLessThan(0)
})

test('kite lines cut only where they really cross', () => {
  expect(cross(0, 0, 0, 20, -10, 5, 10, 12)).toBe(true)
  expect(cross(0, 0, 0, 20, 5, 0, 10, 12)).toBe(false)
  expect(cross(0, 0, 0, 20, -10, 25, 10, 30)).toBe(false)
})

test('long casts reach the heavy fish, short ones never do', () => {
  const names = (cast: number) =>
    new Set(Array.from({ length: 200 }, (_, i) => bite(cast, i / 200, 0.5).name))
  expect(names(0.1).has('Mahseer')).toBe(false)
  expect(names(1).has('Mahseer')).toBe(true)
  expect(names(0.1).has('Slipper')).toBe(true)
})

test('waves grow without end but never past nine at once', () => {
  expect(squad(1)).toEqual(['fists', 'fists'])
  expect(squad(10).length).toBeGreaterThan(squad(5).length)
  expect(squad(60).length).toBe(9)
})
