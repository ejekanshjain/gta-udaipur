import { expect, test } from 'bun:test'
import {
  CLASSES,
  clipOf,
  falloff,
  IDS,
  inClass,
  isGun,
  readWeapons,
  spec,
  ZONE_DAMAGE,
  zoneAt
} from './data'

test('every class has a weapon, and every weapon can be bought, fed, and fired', () => {
  for (const c of CLASSES) expect(inClass(c).length).toBeGreaterThan(0)
  for (const id of IDS) {
    const s = spec(id)
    if (id !== 'fists') expect(s.price).toBeGreaterThan(0)
    if (!s.clip) continue
    expect(s.most).toBeGreaterThanOrEqual(s.clip)
    expect(s.box).toBeGreaterThan(0)
    expect(s.box).toBeLessThanOrEqual(s.most)
    if (!isGun(id)) continue
    expect(s.action).not.toBeNull()
    expect(s.reload).toBeGreaterThan(0)
    expect(s.loose).toBeGreaterThanOrEqual(s.bloom)
  }
})

test('damage never rises with distance, and a head shot beats every other zone', () => {
  for (const id of IDS) {
    const s = spec(id)
    let last = 1
    for (let d = 0; d <= s.range; d += s.range / 20) {
      const k = falloff(s, d)
      expect(k).toBeLessThanOrEqual(last + 1e-9)
      expect(k).toBeGreaterThanOrEqual(s.far - 1e-9)
      last = k
    }
  }
  expect(zoneAt(0.95, 0)).toBe('head')
  expect(zoneAt(0.75, 0.14)).toBe('arm')
  expect(zoneAt(0.2, 0.05)).toBe('leg')
  expect(Math.max(...Object.values(ZONE_DAMAGE))).toBe(ZONE_DAMAGE.head)
})

test('weapons from older saves load, and broken entries are dropped', () => {
  expect(
    readWeapons([
      ['lathi', 0],
      ['pistol', 60],
      ['shotgun', 24]
    ])
  ).toEqual([
    ['lathi', 0, [], 'plain'],
    ['pistol', 60, [], 'plain'],
    ['shotgun', 24, [], 'plain']
  ])
  expect(readWeapons([['bazooka', 5], 'pistol', null, ['fists', 1], ['smg', 'x']])).toEqual([
    ['smg', 0, [], 'plain']
  ])
  expect(readWeapons({ pistol: 5 })).toEqual([])
})

test('saved rounds, parts, and paint stay within what a weapon allows', () => {
  const [[, rounds, fitted, paint]] = readWeapons([
    ['pistol', 1e9, ['extended', 'extended', 'bayonet'], 'chrome']
  ])
  expect(fitted).toEqual(['extended'])
  expect(paint).toBe('plain')
  expect(rounds).toBe(spec('pistol').most + clipOf('pistol', ['extended']))
  expect(readWeapons([['katta', 5, ['suppressor'], 'gold']])).toEqual([['katta', 5, [], 'gold']])
})
