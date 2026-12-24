import { expect, test } from 'bun:test'
import { BASE, disc, opening, plan, step, still } from './disc'

test('a straight shot pockets a coin in line with a corner, and everything comes to rest', () => {
  const coin = disc(0.3, 0.3, 1)
  const s = disc(0.05, 0.05, 0)
  s.vx = s.vz = 0.9
  const list = [s, coin]
  for (let i = 0; i < 600 && !still(list); i++) step(list, 1 / 60)
  expect(coin.sunk).toBe(true)
  expect(still(list)).toBe(true)
})

test('nothing leaves the board however hard the break is', () => {
  const list = [disc(0.02, -BASE, 0), ...opening()]
  list[0].vz = 2.7
  for (let i = 0; i < 900; i++) step(list, 1 / 30)
  for (const d of list) expect(Math.max(Math.abs(d.x), Math.abs(d.z))).toBeLessThanOrEqual(0.5)
  expect(still(list)).toBe(true)
})

test('the opponent finds an open pocket', () => {
  const coin = disc(0.25, 0, 2)
  const s = plan([coin], 2, BASE, () => 0.5)
  expect(s.score).toBeGreaterThan(0)
  const striker = disc(s.x, BASE, 0)
  striker.vx = Math.sin(s.angle) * s.power
  striker.vz = Math.cos(s.angle) * s.power
  const list = [striker, coin]
  for (let i = 0; i < 600; i++) step(list, 1 / 60)
  expect(coin.sunk).toBe(true)
})
