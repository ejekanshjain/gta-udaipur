import { World } from './data'
import { buildLandmarks } from './landmarks'
import { bySize, type MeshData, packMesh } from './mesh'
import { type TileData, Tiler } from './tile'

export type Job =
  | { id: number; kind: 'near' | 'mid' | 'far' | 'horizon'; tx: number; tz: number }
  | { id: number; kind: 'landmarks' }
export type ToWorker = { init: ArrayBuffer } | Job

let tiler: Tiler | null = null

const buffers = (m: MeshData) => [
  m.pos.buffer,
  m.nrm.buffer,
  m.uv.buffer,
  m.tint.buffer,
  m.meta.buffer,
  m.index.buffer,
  ...(m.short ? [m.short.buffer] : [])
]

self.onmessage = (e: MessageEvent<ToWorker>) => {
  if ('init' in e.data) {
    tiler = new Tiler(new World(e.data.init))
    return
  }
  if (!tiler) throw new Error('The mesh worker got a job before the map. That tile stays empty.')
  const job = e.data
  if (job.kind === 'landmarks') {
    const list = buildLandmarks(tiler)
    for (const l of list) {
      if (l.lod) bySize(l.lod)
      for (const m of [l.mesh, l.lod]) if (m) packMesh(m)
    }
    const moved = list.flatMap(l => [...buffers(l.mesh), l.solid.pos.buffer, l.solid.index.buffer])
    self.postMessage({ id: job.id, data: list }, { transfer: moved as ArrayBuffer[] })
    return
  }
  const t: TileData =
    job.kind === 'horizon' ? tiler.far(job.tx, job.tz, true) : tiler[job.kind](job.tx, job.tz)
  packMesh(t.city)
  packMesh(t.terrain)
  const list = new Set<ArrayBufferLike>([...buffers(t.city), ...buffers(t.terrain)])
  for (const a of [
    t.trees,
    t.lamps,
    t.parking,
    t.stalls,
    t.river,
    t.solid?.pos,
    t.solid?.index,
    t.city.patches,
    t.city.core
  ])
    if (a?.length) list.add(a.buffer)
  self.postMessage({ id: job.id, data: t }, { transfer: [...list] as ArrayBuffer[] })
}
