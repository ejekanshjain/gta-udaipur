import { expect, test } from 'bun:test'
import data from '../../../assets-src/voices/lines.json'
import { answer, type Meeting, options } from './choices'
import { kindOf } from './people'
import type { VoiceId } from './script'

const meet = (o: Partial<Meeting> = {}): Meeting => ({
  voice: 'youngMan1',
  kind: 'local',
  phase: 'near',
  anger: 0,
  liking: 0,
  met: 0,
  armed: false,
  stars: 0,
  fame: 0,
  hour: 10,
  rain: 0,
  hot: false,
  goods: null,
  robbed: false,
  ...o
})

test('offers what fits the person and the moment', () => {
  expect(options(meet())).toEqual(['greet', 'tease'])
  expect(options(meet({ armed: true }))).toContain('rob')
  expect(options(meet({ armed: true, kind: 'child' }))).not.toContain('rob')
  expect(options(meet({ armed: true, robbed: true }))).not.toContain('rob')
  expect(options(meet({ anger: 2 }))[0]).toBe('calm')
  const goods = { name: 'chai', price: 10, heal: 10 }
  expect(options(meet({ phase: 'open', goods }))).toEqual(['buy', 'haggle', 'ask'])
  expect(options(meet({ phase: 'open', kind: 'holy' }))[0]).toBe('give')
  expect(options(meet({ phase: 'way' }))[0]).toBe('show')
})

test('teasing a hothead twice goes too far, and a friend laughs first', () => {
  const once = answer(meet({ voice: 'thug', kind: 'thug' }), 'tease', 0.5)
  expect(once.then).toBe('open')
  const twice = answer(meet({ voice: 'thug', kind: 'thug', anger: once.anger }), 'tease', 0.5)
  expect(twice.then).toBe('fight')
  expect(answer(meet({ liking: 2 }), 'tease', 0.5).say).toBe('laugh')
})

test('children and holy people never turn violent', () => {
  for (const voice of ['child', 'sadhu'] as VoiceId[])
    for (let r = 0; r < 1; r += 0.1)
      expect(['end', 'flee']).toContain(
        answer(meet({ voice, kind: kindOf(voice), anger: 3 }), 'tease', r).then
      )
})

test('friends get a better price', () => {
  const goods = { name: 'chai', price: 10, heal: 10 }
  const deals = (liking: number) =>
    Array.from({ length: 50 }, (_, i) => answer(meet({ goods, liking }), 'half', i / 50)).filter(
      a => a.then === 'sold'
    ).length
  expect(deals(3)).toBeGreaterThan(deals(0))
  expect(deals(0)).toBeGreaterThan(0)
})

test('every voice has words for the answers it must always give', () => {
  const has = new Set(data.lines.map(l => `${l.voice}:${l.situation}`))
  const missing: string[] = []
  // Radio voices, the commentator, and the heroes are nobody you can walk up to.
  const apart = /^(commentator|dj|radio|veer|meera)/
  for (const v of Object.keys(data.voices).filter(v => !apart.test(v)))
    for (const s of ['greet', 'kind', 'insult', 'bumped', 'nearmiss', 'weapon', 'scared'])
      if (!has.has(`${v}:${s}`)) missing.push(`${v}:${s}`)
  expect(missing).toEqual([])
})
