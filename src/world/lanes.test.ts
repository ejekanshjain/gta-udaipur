import { expect, test } from 'bun:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { inOldCity, World } from './data'
import { Tiler } from './tile'

test('nothing solid reaches into an old-city street', async () => {
  await RAPIER.init()
  const raw = Bun.gunzipSync(await Bun.file('public/world/udaipur.bin').bytes())
  const w = new World(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
  )
  const tiler = new Tiler(w)
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  world.timestep = 1e-6
  const built = new Set<string>()
  const streets: number[] = []
  for (let e = 0; e < w.edgeClass.length; e++) {
    const first = w.edgeStart[e] * 2
    if (w.edgeClass[e] > 5 || w.edgeWidth[e] < 3 || !inOldCity(w.pts[first], w.pts[first + 1]))
      continue
    streets.push(e)
    for (let i = w.edgeStart[e]; i < w.edgeStart[e + 1]; i++) {
      const [x, z] = w.tileOf(w.pts[i * 2], w.pts[i * 2 + 1])
      if (built.has(`${x}:${z}`)) continue
      built.add(`${x}:${z}`)
      const { solid } = tiler.near(x, z)
      // Awnings and balconies stop only the camera.
      if (solid)
        world.createCollider(
          RAPIER.ColliderDesc.trimesh(solid.pos, solid.index.slice(0, solid.shades))
        )
    }
  }
  world.step()
  const at = { x: 0, z: 0, dx: 0, dz: 1 }
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })
  const bad = new Set<string>()
  for (const e of streets)
    for (let s = 0.5; s < w.edgeLen[e]; s += 0.6) {
      w.along(e, s, at)
      for (const side of [-1, 1]) {
        ray.origin = { x: at.x, y: tiler.ground.at(at.x, at.z) + 0.6, z: at.z }
        ray.dir = { x: at.dz * side, y: 0, z: -at.dx * side }
        const reach = w.edgeWidth[e] / 2 - 0.2
        const hit = world.castRayAndGetNormal(ray, reach, true)
        // Sloping ground can cut a level ray, and a wall can't slope.
        if (hit && Math.abs(hit.normal.y) < 0.3) bad.add(`${Math.round(at.x)},${Math.round(at.z)}`)
      }
    }
  expect([...bad]).toEqual([])
}, 30_000)
