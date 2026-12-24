import { expect, test } from 'bun:test'
import { HANDS, kindOf, RANKS, SUITS, shuffled, strength, worth } from './cards'

const hand = (text: string) =>
  text.split(' ').map(t => RANKS.indexOf(t.slice(0, -1)) * 4 + 'SHCD'.indexOf(t.slice(-1)))

test('orders every kind of hand the way teen patti does', () => {
  const up = [
    '2S 3H 5D',
    'AS KH 10D',
    '2S 2H 3D',
    'AS AH KD',
    '2S 4S 7S',
    'AH KH 9H',
    '2S 3H 4D',
    'AS 2H 3D',
    'AS KH QD',
    '4C 5C 6C',
    '2S 2H 2D',
    'AS AH AD'
  ].map(t => worth(hand(t)))
  expect([...up].sort((a, b) => a - b)).toEqual(up)
  expect(HANDS[kindOf(hand('9S 9H 2D'))]).toBe('Pair')
  expect(HANDS[kindOf(hand('QC KC AC'))]).toBe('Pure Sequence')
})

test('deals 52 different cards, and stronger hands feel stronger', () => {
  let s = 1
  const deck = shuffled(() => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  })
  expect(new Set(deck).size).toBe(52)
  expect(SUITS.length * RANKS.length).toBe(52)
  expect(strength(hand('2S 3H 5D'))).toBeLessThan(strength(hand('KS QH 9D')))
  expect(strength(hand('AS KH 9D'))).toBeLessThan(strength(hand('2S 2H 3D')))
  expect(strength(hand('AS AH KD'))).toBeLessThan(strength(hand('2S 4S 7S')))
})
