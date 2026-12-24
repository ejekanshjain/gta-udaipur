import { expect, test } from 'bun:test'
import { safePlan, share, TAKE } from './plan'

test('a damaged plan becomes one you can play', () => {
  const p = safePlan({ approach: 7, crew: { lock: 'nobody', drive: 'rani' } }, false)
  expect(p).toEqual({ approach: 'quiet', crew: { lock: 'chhotu', drive: 'rani', cover: 'bhima' } })
  expect(safePlan(null, true)).toEqual(safePlan({}, false))
})

test('Munna comes only when you once let him go', () => {
  const want = { crew: { cover: 'munna' } }
  expect(safePlan(want, true).crew.cover).toBe('munna')
  expect(safePlan(want, false).crew.cover).toBe('bhima')
})

test('a better crew leaves you less money, and lost cash lowers every share', () => {
  const cheap = safePlan({ crew: { lock: 'chhotu', drive: 'pappu', cover: 'munna' } }, true)
  const best = safePlan({ crew: { lock: 'ustad', drive: 'rani', cover: 'bhima' } }, true)
  expect(share(cheap)).toBeGreaterThan(share(best))
  expect(share(best)).toBeGreaterThan(TAKE / 2)
  expect(share(cheap, 0.8)).toBeLessThan(share(cheap))
})
