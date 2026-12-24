import { expect, test } from 'bun:test'
import data from '../../assets-src/voices/lines.json'
import { STATIONS } from '../audio/music'
import { Schedule } from './radio'

/** Runs a schedule for some seconds and lists what it said, with the time of each. */
const listen = (s: Schedule, from: number, to: number, wanted = false) => {
  const out: [number, string][] = []
  for (let t = from; t < to; t += 0.5) {
    const slot = s.due(t, wanted, 0.5)
    if (slot) out.push([t, slot])
  }
  return out
}

test('a host greets you, then voices come every one to two minutes', () => {
  const s = new Schedule()
  s.tune('folk', 0, 0)
  const said = listen(s, 0, 1200)
  expect(said[0][1]).toBe('intro')
  for (let i = 1; i < said.length; i++) {
    const gap = said[i][0] - said[i - 1][0]
    expect(gap).toBeGreaterThan(50)
    expect(gap).toBeLessThan(120)
  }
  for (const slot of ['chat', 'news', 'ad']) expect(said.some(q => q[1] === slot)).toBe(true)
})

test('the news covers a chase at once, and not over and over', () => {
  const s = new Schedule()
  s.tune('rock', 0, 0)
  const said = listen(s, 0, 100, true).filter(q => q[1] === 'wanted')
  expect(said).toEqual([[0, 'wanted']])
})

test('silence while the radio is off, and no second greeting when you come straight back', () => {
  const s = new Schedule()
  s.tune('pop', 0, 0)
  listen(s, 0, 60)
  s.tune('', 60, 0)
  expect(listen(s, 60, 90)).toEqual([])
  s.tune('pop', 90, 0)
  expect(listen(s, 90, 110).map(q => q[1])).not.toContain('intro')
})

test('every station has a host with a greeting', () => {
  const hosts = ['djFolk', 'djPop', 'djLounge', 'djBhajan', 'djRock']
  expect(STATIONS).toHaveLength(hosts.length)
  for (const h of hosts)
    expect(data.lines.some(l => l.voice === h && l.situation === 'intro')).toBe(true)
})
