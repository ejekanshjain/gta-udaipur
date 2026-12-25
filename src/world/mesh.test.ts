import { expect, test } from 'bun:test'
import { bySize, MeshBuilder, upTo } from './mesh'

test('a distant view draws the large triangles and leaves the specks', () => {
  const m = new MeshBuilder(0, 0).build()
  // Three triangles of 0.005, 50, and 0.5 square metres.
  m.pos = new Float32Array([
    0, 0, 0, 0.1, 0, 0, 0, 0.1, 0, 0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0
  ])
  m.index = new Uint32Array([0, 1, 2, 3, 4, 5, 6, 7, 8])
  bySize(m)
  expect([...m.index]).toEqual([3, 4, 5, 6, 7, 8, 0, 1, 2])
  const { sizes, ends } = m
  if (!sizes || !ends) throw new Error('bySize left out the steps.')
  expect(upTo(sizes, ends, 0)).toBe(9)
  expect(upTo(sizes, ends, 0.1)).toBe(6)
  expect(upTo(sizes, ends, 2)).toBe(3)
  expect(upTo(sizes, ends, 40)).toBe(3)
  expect(upTo(sizes, ends, 600)).toBe(0)
})
