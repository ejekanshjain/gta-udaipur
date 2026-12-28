import { expect, test } from 'bun:test'
import type { Game } from './game'
import type { Npc } from './npc'
import { Space } from './space'

const person = (x: number, z: number, heading = 0, speed = 0) =>
  ({
    pos: { x, y: 0, z },
    heading,
    speed,
    alive: true,
    downFor: 0,
    mate: null,
    person: { isChild: false }
  }) as unknown as Npc

const street = (all: Npc[], animals: object[] = []) => {
  const s = new Space({
    player: { pos: { x: 0, y: 0, z: -9 }, vel: { x: 0, z: 0 }, inVehicle: false },
    crowd: { all },
    animals: { all: animals },
    street: { carts: [] },
    fleet: { all: [] },
    view: { camera: { position: { x: 0, y: 0, z: -9 } } },
    life: { scenes: [], litter: [] },
    seats: new Map()
  } as unknown as Game)
  s.fill()
  return s
}

test('a walker minds who comes towards them, but not who walks away or waits for them', () => {
  const me = person(0, 0)
  const towards = person(0.1, 3, Math.PI, 1.2)
  const s = street([me, towards])
  expect(s.risk(me, 0, 1.2, 0, 9)).toBeGreaterThan(0)
  expect(s.risk(me, 1.2, 0, 9, 0)).toBe(0)
  expect(s.risk(me, 0, 1.2, 0.1, 3)).toBe(0)
  expect(street([me, person(0, 1, 0, 1.2)]).risk(me, 0, 1.2, 0, 9)).toBe(0)
})

test('friends side by side do not dodge each other', () => {
  const me = person(0, 0)
  const friend = person(0.6, 0, -0.4, 1.2)
  expect(street([me, friend]).risk(me, 0.3, 1.2, 0, 9)).toBeGreaterThan(0)
  friend.mate = me
  expect(street([me, friend]).risk(me, 0.3, 1.2, 0, 9)).toBe(0)
})

test('a cow bars the way along her whole length', () => {
  const me = person(0, 0)
  const cow = {
    kind: 'cow',
    radius: 0.9,
    position: { x: 0, y: 0, z: 2 },
    heading: Math.PI / 2,
    speed: 0
  }
  const s = street([me], [cow])
  for (const x of [-0.6, 0, 0.6]) {
    me.pos.x = x
    expect(s.risk(me, 0, 1.3, x, 9)).toBeGreaterThan(0)
  }
  me.pos.x = 1.8
  expect(s.risk(me, 0, 1.3, 1.8, 9)).toBe(0)
})
