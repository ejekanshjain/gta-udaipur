import { expect, test } from 'bun:test'
import data from '../../../assets-src/voices/lines.json'
import { SINGLE } from './passing'
import { voiceOf } from './people'
import { type Line, Script } from './script'

const lines = data.lines as Line[]

test('the voice script stays within what gets recorded', () => {
  const chars = lines.reduce((n, l) => n + l.spoken.length, 0)
  expect(chars).toBeLessThan(100000)
  expect(new Set(lines.map(l => l.id)).size).toBe(lines.length)
  for (const l of lines) {
    // Ids are file names, and a line should last five seconds at most.
    expect(l.id).toMatch(/^[a-zA-Z0-9]+(_[a-zA-Z0-9]+)*_\d+$/)
    expect(l.text.length).toBeLessThan(100)
    expect(l.text).not.toMatch(/[[\]]/)
    expect(
      l.spoken
        .replace(/\[[^\]]+\]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    ).toBe(l.text)
    expect(l.en.length).toBeGreaterThan(0)
    expect(data.voices).toHaveProperty(l.voice)
    if (l.voice.startsWith('child')) expect(l.curse).toBeUndefined()
  }
})

test('conversations have four to eight turns in order', () => {
  for (const t of new Script(data as never).talks) {
    expect(t.length).toBeGreaterThanOrEqual(4)
    expect(t.length).toBeLessThanOrEqual(8)
    expect(t.map(l => l.turn)).toEqual(t.map((_, i) => i + 1))
    expect(new Set(t.map(l => l.voice)).size).toBeGreaterThan(1)
  }
})

test('a voice uses every line before it repeats one, and can leave out swearing', () => {
  const s = new Script(data as never)
  const n = lines.filter(l => l.voice === 'auto1' && l.situation === 'bumped').length
  const said = Array.from({ length: n }, () => s.pick('auto1', 'bumped')?.id)
  expect(new Set(said).size).toBe(n)
  s.curses = false
  for (let i = 0; i < n * 2; i++) expect(s.pick('auto1', 'bumped')?.curse).toBeUndefined()
})

test('someone keeps one voice, and those who only speak in passing are a minority without conversations', () => {
  const locals = ['shirt_1', 'kurta_2', 'saree_1', 'ghagra_1']
  let passing = 0
  for (const look of locals)
    for (let i = 0; i < 250; i++) {
      const v = voiceOf(look, i / 250 + 0.0007)
      expect(voiceOf(look, i / 250 + 0.0007)).toBe(v)
      if (v && SINGLE.has(v)) passing++
    }
  expect(passing).toBeGreaterThan(80)
  expect(passing).toBeLessThan(400)
  expect(
    new Script(data as ConstructorParameters<typeof Script>[0]).talks.some(t =>
      t.some(l => SINGLE.has(l.voice))
    )
  ).toBe(false)
})

test('every line of the script and the story has a recording in a pack', async () => {
  const story = await import('../../../assets-src/voices/story.json')
  const { cues, packs } = await import('../../../public/audio/voices/index.json')
  const known = cues as unknown as Record<string, number[]>
  // These missions wait for their recordings. Until then their lines show as subtitles.
  const waiting = ['letters', 'camel', 'lorry']
  const silent = [...data.lines, ...story.lines]
    .filter(l => !known[l.id] && !waiting.includes(l.situation))
    .map(l => l.id)
  expect(silent).toEqual([])
  for (const [pack, start, bytes] of Object.values(known))
    expect(start + bytes).toBeLessThanOrEqual(packs[pack][2] as number)
})
