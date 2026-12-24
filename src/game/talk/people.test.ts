import { expect, test } from 'bun:test'
import data from '../../../assets-src/voices/lines.json'
import looks from '../../../public/people/index.json'
import type { Cast } from '../../audio/voices'
import { Hush } from './cries'
import { castOf, voiceOf } from './people'
import type { VoiceId } from './script'

const ALL: Cast[] = ['', '@b', '@c']
const nobody = new Set<Cast>()

test('men get the voices of men and women the voices of women', () => {
  for (const [look, { sex }] of Object.entries(looks as Record<string, { sex: string }>)) {
    if (sex === 'b' || sex === 'g') continue
    for (let seed = 0; seed < 1; seed += 0.013) {
      const v = voiceOf(look, seed) as VoiceId | null
      if (v) expect(`${look} ${v} ${data.voices[v].sex}`).toBe(`${look} ${v} ${sex}`)
    }
  }
})

test('everyone who walks the streets has a voice', () => {
  const silent = Object.entries(looks as Record<string, { areas: string[] }>)
    .filter(([look, { areas }]) => areas.length && !voiceOf(look, 0.5))
    .map(([look]) => look)
  expect(silent).toEqual([])
})

test('keeps one actor for a person and gives a neighbour another', () => {
  const mine = castOf('shirt_1', 0.37, ALL, nobody)
  expect(castOf('shirt_1', 0.37, ALL, nobody)).toBe(mine)
  expect(castOf('shirt_1', 0.37, ALL, new Set([mine]))).not.toBe(mine)
  expect(
    new Set([...Array(40)].map((_, i) => castOf('shirt_1', i * 0.0137, ALL, nobody))).size
  ).toBe(3)
  // With a single recording there is nothing to choose from.
  expect(castOf('sadhu', 0.9, [''], new Set<Cast>(['']))).toBe('')
})

test('boys and girls never swap voices', () => {
  const crowded = new Set<Cast>(ALL)
  for (let seed = 0; seed < 1; seed += 0.1) {
    expect(castOf('school_b', seed, ALL, crowded)).toBe('@b')
    expect(castOf('school_g', seed, ALL, crowded)).toBe('@c')
  }
})

test('a person rests between cries, and a crowd never cries all at once', () => {
  const hush = new Hush()
  const one = {}
  hush.cried(one, 'hit', 10)
  expect(hush.allows(one, 'hit', 10.5)).toBe(false)
  expect(hush.allows(one, 'dying', 10.5)).toBe(true)
  expect(hush.allows(one, 'hit', 11.1)).toBe(true)
  for (let i = 0; i < 3; i++) hush.cried({}, 'gasp', 20)
  expect(hush.allows({}, 'gasp', 20.5)).toBe(false)
  expect(hush.allows({}, 'gasp', 21.2)).toBe(true)
})
