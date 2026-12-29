import { expect, test } from 'bun:test'
import { airTime, canJump, GRAVITY, LEAP } from './leap'

test('a jump key counts shortly before landing and shortly after a ledge, but never twice in the air', () => {
  // On the ground, pressed this step.
  expect(canJump(10, 10, 10, false)).toBe(true)
  // Pressed 140 ms before the feet touched down.
  expect(canJump(10, 9.86, 10, false)).toBe(true)
  expect(canJump(10, 9.8, 10, false)).toBe(false)
  // Walked off a ledge 100 ms ago, then 200 ms ago.
  expect(canJump(10, 10, 9.9, false)).toBe(true)
  expect(canJump(10, 10, 9.8, false)).toBe(false)
  // Already jumped: the key does nothing until the feet stand again.
  expect(canJump(10, 10, 9.95, true)).toBe(false)
  expect(canJump(10, 9.9, 10, true)).toBe(true)
})

test('the time to the ground matches the arc of a jump', () => {
  expect(airTime(LEAP, 0)).toBeCloseTo((2 * LEAP) / GRAVITY, 5)
  expect(airTime(0, 1)).toBeCloseTo(Math.sqrt(2 / GRAVITY), 5)
  expect(airTime(-3, 0)).toBe(0)
  expect(airTime(-3, -0.2)).toBe(0)
})
