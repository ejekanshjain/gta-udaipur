import { expect, test } from 'bun:test'
import city from '../../../assets-src/voices/lines.json'
import story from '../../../assets-src/voices/story.json'
import type { Line } from '../talk/script'
import { Speech } from './speech'

const lines = story.lines as unknown as Line[]
const speech = new Speech({ voices: story.voices, lines })

test('every line that a mission speaks has words for the voices', async () => {
  const missing: string[] = []
  for (const file of ['story.ts', 'heist.ts', 'city.ts', 'encore.ts']) {
    const code = await Bun.file(`${import.meta.dir}/${file}`).text()
    // The words of a line sit in quotes after say( and end a sentence.
    for (const [call] of code.matchAll(/\bsay\((?:[^()]|\([^()]*\))*\)/g))
      for (const [, text] of call.matchAll(/'([^']*[.!?])'/g))
        if (!speech.find('', text)) missing.push(text)
  }
  expect(missing).toEqual([])
})

test('ids are new, voices exist, and pieces are short', () => {
  const ids = new Set(city.lines.map(l => l.id))
  for (const l of lines) {
    expect(ids.has(l.id)).toBe(false)
    ids.add(l.id)
    expect(l.voice in story.voices || l.voice in city.voices).toBe(true)
    // A line of up to 100 letters still fits two subtitle rows.
    expect(l.text.length).toBeLessThan(100)
  }
})

test('two locksmiths say the same words in their own voices', () => {
  const text = 'Open! Forty-one deeds, a lot of cash, and a photo of Rocky hugging a swan.'
  expect(speech.find('Ustad Rahim', text)?.[0].voice as string).toBe('rahim')
  expect(speech.find('Chhotu', text)?.[0].voice as string).toBe('chhotu')
})
