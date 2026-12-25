import { expect, test } from 'bun:test'
import { World } from './data'
import { LIT, Night } from './night'

test('a lamp lights every mission, shop, home, job, and stranger after dark', async () => {
  const raw = Bun.gunzipSync(await Bun.file('public/world/udaipur.bin').bytes())
  const w = new World(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
  )
  const night = new Night(w)
  const dark = night.places().filter(p => night.at(p.x, p.z) < LIT)
  expect(dark.map(p => `${p.id} at ${p.x}, ${p.z}`)).toEqual([])
}, 60000)
