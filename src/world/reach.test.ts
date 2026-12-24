import { expect, test } from 'bun:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { STRANGERS } from '../game/activities/tales'
import { STORY } from '../game/missions/story'
import { World } from './data'
import { Tiler } from './tile'

const STEP = 0.7

test('a street with room to walk leads to everyone with a story', async () => {
  await RAPIER.init()
  const raw = Bun.gunzipSync(await Bun.file('public/world/udaipur.bin').bytes())
  const w = new World(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
  )
  const tiler = new Tiler(w)
  const physics = new RAPIER.World({ x: 0, y: 0, z: 0 })
  physics.timestep = 1e-6
  const built = new Set<string>()
  const build = (x: number, z: number) => {
    const [tx, tz] = w.tileOf(x, z)
    if (built.has(`${tx}:${tz}`)) return
    built.add(`${tx}:${tz}`)
    const { solid } = tiler.near(tx, tz)
    if (solid)
      physics.createCollider(
        RAPIER.ColliderDesc.trimesh(solid.pos, solid.index.slice(0, solid.shades))
      )
  }
  const places = [
    ...STRANGERS.map(s => ({ name: s.name, x: s.x, z: s.z })),
    ...STORY.map(m => ({ name: m.title, x: m.x, z: m.z }))
  ]
  for (const p of places)
    for (const d of [-25, 25]) build(p.x + d, p.z + d), build(p.x + d, p.z - d)
  physics.step()
  const body = new RAPIER.Ball(0.42)
  // A cot stands lower than a wall, and stops you as well.
  const free = (x: number, z: number) =>
    [0.7, 1.15].every(
      h =>
        !physics.intersectionWithShape(
          { x, y: tiler.ground.at(x, z) + h, z },
          { x: 0, y: 0, z: 0, w: 1 },
          body
        )
    )
  const lost: string[] = []
  for (const p of places) {
    // Spread out from the place until a street is under your feet.
    const seen = new Set(['0:0'])
    const open: [number, number][] = [[0, 0]]
    let out = false
    while (open.length && !out) {
      const [i, k] = open.shift() as [number, number]
      const [x, z] = [p.x + i * STEP, p.z + k * STEP]
      const r = w.nearestRoad(x, z, 6, () => true)
      if (r && r.d < w.edgeWidth[r.edge] / 2) out = true
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ]) {
        const key = `${i + a}:${k + b}`
        if (seen.has(key) || Math.abs(i + a) > 45 || Math.abs(k + b) > 45) continue
        seen.add(key)
        if (free(x + a * STEP, z + b * STEP)) open.push([i + a, k + b])
      }
    }
    if (!out || !free(p.x, p.z)) lost.push(`${p.name} at ${p.x}, ${p.z}`)
  }
  expect(lost).toEqual([])
})
