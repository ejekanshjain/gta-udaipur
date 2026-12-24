import { expect, test } from 'bun:test'
import { leapDelay } from './crowd'

/** Share of people a car hits, when it takes 0.35 s of running to get clear. */
const hit = (speed: number) => {
  let n = 0
  for (let i = 1; i <= 1000; i++) if (leapDelay(speed, 0.9, i / 1000) > 0.9 - 0.35) n++
  return n / 1000
}

test('most people fail to dodge a fast car, and most dodge a slow one', () => {
  expect(hit(16)).toBeGreaterThan(0.75)
  expect(hit(10)).toBeGreaterThan(0.6)
  expect(hit(5)).toBeLessThan(0.5)
})

test('ordinary traffic never runs people over', () => {
  for (const speed of [5, 10, 16]) expect(leapDelay(speed, 0.9, 0)).toBeLessThan(0.2)
})
