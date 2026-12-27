import { expect, test } from 'bun:test'
import type * as THREE from 'three'
import { Pace, rateOf } from './pace'

const renderer = {
  getContext: () => ({ getExtension: () => null })
} as unknown as THREE.WebGLRenderer

/**
 * Plays seconds of a game whose frame costs base + pixels * fraction squared ms on the graphics card, on a screen of
 * hz. clock is the card's clock speed, which stretches every time it reports. Returns the pacer and how often the
 * rhythm changed in the second half.
 */
function play(hz: number, base: number, pixels: number, least: number, seconds = 30, clock = 1) {
  const p = new Pace(renderer)
  p.least = least
  p.reset()
  const gap = 1000 / hz
  let now = 0
  let flips = 0
  let late = 0
  let frames = 0
  p.clock(1, 1.7)
  while (now < seconds * 1000) {
    now += gap
    if (p.beat(now)) continue
    const cost = base + pixels * p.fraction ** 2
    // A frame that overruns its slot shows one or more refreshes late.
    const extra = Math.max(0, Math.ceil((cost + 1.5) / gap) * gap - gap * p.every)
    now += extra
    const every = p.every
    // Late means later than the rhythm the pacer aims for, whatever rate it takes the screen to have.
    const due = p.refresh * p.every
    p.clock((cost - 1.7) / clock, 1.7 / clock)
    p.steer(true)
    if (now > seconds * 500) {
      frames++
      if (gap * every + extra > due * 1.2) late++
      if (p.every !== every) flips++
    }
  }
  return { p, flips, late: late / frames }
}

test('a measured gap snaps to the rate of a real screen', () => {
  expect(rateOf(13.34)).toBe(75)
  expect(rateOf(16.61)).toBe(60)
  expect(rateOf(6.95)).toBe(144)
})

test('a 75 Hz screen gets every refresh, at a smaller size', () => {
  const { p, flips, late } = play(75, 4, 9, 0.8)
  expect(p.hertz).toBe(75)
  expect(p.every).toBe(1)
  expect(p.gpuMs).toBeLessThan(p.budget + 0.4)
  expect(p.fraction).toBeGreaterThan(0.8)
  expect(flips).toBe(0)
  expect(late).toBeLessThan(0.01)
})

test('a heavy street is answered within a second', () => {
  const { p } = play(75, 3, 8, 0.8, 5)
  // The street now costs 2 ms more.
  let now = 5000
  for (let i = 0; i < 75; i++) {
    now += 1000 / 75
    p.beat(now)
    p.clock(3.3 + 8 * p.fraction ** 2, 1.7)
    p.steer(true)
  }
  expect(p.gpuMs).toBeLessThan(p.budget + 0.5)
})

test('a 144 Hz screen gets an even 72 pictures a second', () => {
  const { p, flips, late } = play(144, 4, 10.6, 0.8)
  // Whether it reads as 144 Hz on every second refresh or as 72 Hz, the picture comes 72 times a second.
  expect(p.hertz / p.every).toBe(72)
  expect(flips).toBe(0)
  expect(late).toBeLessThan(0.01)
})

test('a frame too heavy for 60 Hz settles on an even 30', () => {
  const { p, flips } = play(60, 6, 16, 0.8)
  expect(p.every).toBe(2)
  expect(p.fraction).toBe(1)
  expect(flips).toBe(0)
})

test('a frame that makes three refreshes in four still gets an even rhythm', () => {
  const p = new Pace(renderer)
  p.least = 0.8
  p.reset()
  p.clock(1, 1.7)
  let now = 0
  for (let i = 0; i < 60 * 6; i++) {
    now += 1000 / 60
    if (p.beat(now)) continue
    // Every fourth picture comes one refresh late.
    if (p.every === 1 && i % 4 === 0) now += 1000 / 60
    p.clock(13.5, 1.7)
    p.steer(true)
  }
  expect(p.every).toBe(2)
})

test('ten seconds of long frames on a loading screen do not hide a 75 Hz screen', () => {
  const p = new Pace(renderer)
  p.least = 0.8
  p.reset()
  p.clock(1, 1.7)
  const gap = 1000 / 75
  let now = 0
  // Loading: every frame takes two or three refreshes.
  for (let i = 0; i < 400; i++) {
    now += gap * (2 + (i % 2))
    p.beat(now)
  }
  expect(p.hertz).toBe(60)
  // Play: a frame of 4 + 9 * size squared ms, with 1.5 ms for the browser.
  for (let i = 0; i < 75 * 8; i++) {
    now += gap
    if (p.beat(now)) continue
    const cost = 4 + 9 * p.fraction ** 2
    now += Math.max(0, Math.ceil((cost + 1.5) / gap) * gap - gap * p.every)
    p.clock(cost - 1.7, 1.7)
    p.steer(true)
  }
  expect(p.hertz).toBe(75)
  expect(p.every).toBe(1)
  expect(p.gpuMs).toBeLessThan(p.budget + 0.4)
})

test('a light frame keeps its full size and every refresh', () => {
  const { p } = play(60, 3, 6, 0.8)
  expect(p.every).toBe(1)
  expect(p.fraction).toBe(1)
})

test('a slowed clock does not pass for a heavy frame', () => {
  const { p } = play(75, 3, 5, 0.8, 30, 0.6)
  expect(p.fraction).toBe(1)
  expect(p.gpuMs).toBeCloseTo(8, 0)
})

test('the rhythm returns when the street empties', () => {
  const { p } = play(144, 4, 10.6, 0.8, 20)
  // The same pacer now meets a frame of 5 ms.
  let now = 20_000
  for (let i = 0; i < 144 * 10; i++) {
    now += 1000 / 144
    if (p.beat(now)) continue
    p.clock(1 + 2.3 * p.fraction ** 2, 1.7)
    p.steer(true)
  }
  expect(p.every).toBe(1)
})
