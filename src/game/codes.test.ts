import { expect, test } from 'bun:test'
import { buttonsFor, byNumber, byPad, CHEATS, CodeBuffer, dial } from './codes'

const type = (b: CodeBuffer, text: string, at = 0, gap = 100) => {
  let last = b.type(text[0], at)
  for (let i = 1; i < text.length; i++) last = b.type(text[i], at + i * gap)
  return last
}

test('every code works by letters, phone number, and controller, and none clash', () => {
  for (const c of CHEATS) {
    expect(type(new CodeBuffer(), c.code).cheat).toBe(c)
    expect(byNumber(dial(c.code))).toBe(c)
    expect(byPad(buttonsFor(c.code))).toBe(c)
  }
  // A code inside another would fire before you finish typing.
  for (const a of CHEATS)
    for (const b of CHEATS) if (a !== b) expect(b.code.includes(a.code)).toBe(false)
})

test('the letters before a code is recognised never open a menu', () => {
  // M opens the map, P and T the pause menu and phone, F takes the nearest vehicle, and E starts missions.
  for (const c of CHEATS) expect(c.code.slice(0, 2)).not.toMatch(/[MPTFEX]/)
})

test('walking about before a code does not spoil it, and a pause starts over', () => {
  const b = new CodeBuffer()
  expect(type(b, 'WASDDAKHAMMAGHANI').cheat?.code).toBe('KHAMMAGHANI')
  type(b, 'RANA', 10_000)
  expect(type(b, 'JI', 15_000).cheat).toBeNull()
})

test('a code keeps its letters from the controls once it is recognised', () => {
  const b = new CodeBuffer()
  expect(b.type('K', 0).took).toBe(false)
  expect(b.type('H', 100).took).toBe(false)
  expect(b.type('A', 200).took).toBe(true)
  expect(b.type('M', 300).took).toBe(true)
  expect(b.type('W', 400).took).toBe(false)
})
