import { beforeAll, expect, test } from 'bun:test'
import { World } from '../../world/data'
import { Occupancy } from '../../world/occupancy'
import { Navigator } from '../roads'
import { STORY } from './story'

let w: World
let nav: Navigator
let built: Occupancy

beforeAll(async () => {
  const raw = Bun.gunzipSync(
    new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer())
  )
  w = new World(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
  nav = new Navigator(w)
  built = new Occupancy(w)
})

test('every mission unlocks from a new game', () => {
  const done = new Set<string>()
  for (let i = 0; i < STORY.length; i++)
    for (const m of STORY) if (m.after.every(a => done.has(a))) done.add(m.id)
  expect([...done].sort()).toEqual(STORY.map(m => m.id).sort())
})

test('every mission starts on open, dry ground that you can drive to', () => {
  const s = nav.nodeNear(60, -360)
  for (const m of STORY) {
    expect([m.id, built.blocked(m.x, m.z), w.shoreAt(m.x, m.z) > 1]).toEqual([m.id, false, true])
    const g = nav.nodeNear(m.x, m.z, 300)
    expect([m.id, nav.path(s, g, false) !== null]).toEqual([m.id, true])
  }
})
