import { expect, test } from 'bun:test'
import data from '../../../assets-src/voices/lines.json'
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
