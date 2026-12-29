import { expect, test } from 'bun:test'
import { Solid } from './tile'

/** How many of a shape's triangles stop the camera, and how many stop bodies only. */
const sort = (hx: number, h: number, hz: number) => {
  const s = new Solid()
  // Turned by 45 degrees, where the bounds of the outline are wider than the box.
  s.box(10, 600, -20, hx, h, hz, Math.SQRT1_2, Math.SQRT1_2)
  const c = s.build()
  return { hard: (c.smalls ?? c.index.length) / 3, small: (c.index.length - (c.smalls ?? 0)) / 3 }
}

test('posts, pillars, and carts stop bodies but never the camera', () => {
  for (const [hx, h, hz] of [
    [0.08, 6, 0.08],
    [0.3, 3.2, 0.3],
    [0.9, 1.1, 0.25],
    [0.5, 2.4, 0.2]
  ]) {
    const { hard, small } = sort(hx, h, hz)
    expect(hard).toBe(0)
    expect(small).toBeGreaterThan(0)
  }
})

test('houses, long walls, and plinths stop the camera', () => {
  for (const [hx, h, hz] of [
    [5, 7, 4],
    [6, 1.8, 0.1],
    [0.6, 3, 0.5],
    [2, 0.6, 1.5]
  ]) {
    const { hard, small } = sort(hx, h, hz)
    expect(hard).toBeGreaterThan(0)
    expect(small).toBe(0)
  }
})
