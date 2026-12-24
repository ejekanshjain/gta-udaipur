import { expect, test } from 'bun:test'
import { medalFor, Progress, show } from './progress'

const sprint = { id: 'sprint', unit: 'time', medals: [60, 70, 90], reward: 1000 } as const
const darts = { id: 'darts', unit: 'points', medals: [100, 80, 50], reward: 100 } as const

test('gives medals for low times and high points, at the exact limit too', () => {
  expect(medalFor(sprint, 60)).toBe('gold')
  expect(medalFor(sprint, 60.01)).toBe('silver')
  expect(medalFor(sprint, 91)).toBeNull()
  expect(medalFor(darts, 100)).toBe('gold')
  expect(medalFor(darts, 50)).toBe('bronze')
  expect(medalFor(darts, 49)).toBeNull()
})

test('pays the difference for a better medal and a tenth for a repeat', () => {
  const p = new Progress()
  expect(p.finish(sprint, 80)).toEqual({ medal: 'bronze', record: true, pay: 350 })
  expect(p.finish(sprint, 59)).toEqual({ medal: 'gold', record: true, pay: 650 })
  expect(p.finish(sprint, 65)).toEqual({ medal: 'silver', record: false, pay: 60 })
  expect(p.best.get('sprint')).toEqual({ score: 59, medal: 'gold', plays: 3 })
})

test('survives a round trip and drops broken rows', () => {
  const p = new Progress()
  p.finish(darts, 85)
  p.found.add('painting-1')
  p.add('drift', 120)
  const q = new Progress()
  q.read(JSON.parse(JSON.stringify(p.write())))
  expect(q.best.get('darts')).toEqual({ score: 85, medal: 'silver', plays: 1 })
  expect([...q.found]).toEqual(['painting-1'])
  expect(q.totals.drift).toBe(120)
  q.read({ best: [['a', 'x'], 4, ['b', 3, 'platinum', -2]], found: [1, 'c'], totals: { d: 'no' } })
  expect([...q.best.keys()]).toEqual(['b'])
  expect(q.best.get('b')).toEqual({ score: 3, medal: null, plays: 1 })
  expect(q.totals).toEqual({ d: 0 })
  q.read(undefined)
  expect(q.best.size + q.found.size).toBe(0)
})

test('writes times and places the way cards show them', () => {
  expect(show('time', 83.456)).toBe('1:23.45')
  expect(show('place', 1)).toBe('1st')
  expect(show('place', 5)).toBe('5th')
})
