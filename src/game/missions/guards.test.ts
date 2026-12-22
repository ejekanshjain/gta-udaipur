import { expect, test } from 'bun:test'
import { notice } from './guards'

test('guards never notice someone behind them who walks', () => {
  expect(notice(2, -1, 1.7, true)).toBe(0)
  expect(notice(2, -1, 6, true)).toBeGreaterThan(0)
})

test('walls hide you, and walking shortens how far guards see', () => {
  expect(notice(6, 1, 6, false)).toBe(0)
  expect(notice(14, 1, 6, true)).toBeGreaterThan(0)
  expect(notice(14, 1, 1.7, true)).toBe(0)
})

test('a glimpse at the edge of sight leaves seconds to hide, and a face-to-face meeting does not', () => {
  expect(1 / notice(16, 1, 6, true)).toBeGreaterThan(3)
  expect(1 / notice(2, 1, 6, true)).toBeLessThan(1)
})
