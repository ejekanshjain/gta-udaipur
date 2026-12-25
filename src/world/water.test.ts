import { expect, test } from 'bun:test'
import { World } from './data'
import { Ground } from './ground'

const raw = Bun.gunzipSync(await Bun.file('public/world/udaipur.bin').bytes())
const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer

test('every worker reads the same bridges and shores from one file', () => {
  const [a, b] = [new World(buf), new World(buf)]
  expect(Buffer.compare(a.deck, b.deck)).toBe(0)
  expect(Buffer.compare(a.shore, b.shore)).toBe(0)
})

test('no main road runs under a lake', () => {
  const w = new World(buf)
  const ground = new Ground(w)
  const at = { x: 0, z: 0, dx: 0, dz: 0 }
  const wet: string[] = []
  for (let e = 0; e < w.edgeClass.length; e++) {
    if (w.edgeClass[e] > 3) continue
    for (let s = 0; s <= w.edgeLen[e]; s += 4) {
      w.along(e, s, at)
      if (w.shoreAt(at.x, at.z) > 0) continue
      const dry = ground.roadY(e, at.x, at.z, s) - w.waterLevel(at.x, at.z)
      if (dry < 0.3) wet.push(`${at.x.toFixed(0)}, ${at.z.toFixed(0)}: ${dry.toFixed(1)} m`)
    }
  }
  expect(wet).toEqual([])
})

test('no street runs through a hill or drops into a stream', () => {
  const w = new World(buf)
  const ground = new Ground(w)
  const at = { x: 0, z: 0, dx: 0, dz: 0 }
  const bad: string[] = []
  for (let e = 0; e < w.edgeClass.length; e++) {
    if (w.deck[e] !== 1 || w.edgeClass[e] > 5) continue
    for (let s = 0; s <= w.edgeLen[e]; s += 4) {
      w.along(e, s, at)
      const under = ground.at(at.x, at.z) - ground.roadY(e, at.x, at.z, s)
      if (under > 1) bad.push(`${at.x.toFixed(0)}, ${at.z.toFixed(0)}: ${under.toFixed(1)} m`)
    }
  }
  expect(bad).toEqual([])
})
