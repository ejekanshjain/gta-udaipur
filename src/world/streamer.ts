import * as THREE from 'three'
import { type terrainMaterial, toGeometry } from '../render/materials'
import { solid } from '../render/shadows'
import type { World } from './data'
import type { LandmarkData } from './landmarks'
import type { TileData } from './tile'
import type { Job } from './worker'

interface Piece {
  group: THREE.Group
  data: TileData
}

interface Slot {
  tx: number
  tz: number
  near: Piece | null
  mid: Piece | null
  want: 'near' | 'mid' | null
  pending: Set<string>
}

interface Block {
  bx: number
  bz: number
  far: Piece | null
  pending: boolean
  slots: Slot[]
  split: boolean
}

export interface StreamOptions {
  near: number
  mid: number
  far: number
}

const PRIMER = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
const NOWHERE = new THREE.Sphere()
const SPECK = new THREE.BufferAttribute(new Float32Array(3), 3)

/**
 * Keeps the right amount of city around the camera.
 * Near tiles have full detail, middle tiles are painted boxes, and far 1 km blocks hold hills and large buildings.
 */
export class Streamer {
  readonly group = new THREE.Group()
  readonly landmarks: LandmarkData[] = []
  private readonly landmarkMeshes: {
    mesh: THREE.Mesh
    coarse: THREE.Mesh | null
    d: LandmarkData
  }[] = []
  private readonly blocks: Block[] = []
  private readonly workers: Worker[] = []
  private readonly busy: number[] = []
  private readonly jobs = new Map<number, (d: never) => void>()
  private readonly queue: {
    kind: 'near' | 'mid' | 'far'
    tx: number
    tz: number
    d: number
    done: (t: TileData) => void
  }[] = []
  /** Finished tiles waiting for their upload. d is how much they matter, nearest first. */
  private readonly ready: { d: number; run: () => void }[] = []
  /** Pieces whose buffers are still on the way to the graphics card. */
  private readonly warming: { buffers: THREE.BufferAttribute[]; show: () => void }[] = []
  /** Never seen. Drawing it sends one buffer to the graphics card. */
  private readonly primers: THREE.Mesh[] = []
  /** Uploads everything at once, for loading screens. */
  rush = true
  private nextId = 1
  private tick = 0
  /** Counts changes to what is on screen, so cached shadows know when to redraw. */
  stamp = 0
  /** Runs when a near tile appears or goes, so physics and street life can follow. */
  onNear: ((t: TileData, shown: boolean) => void) | null = null
  onTrees: (() => void) | null = null
  options: StreamOptions = { near: 150, mid: 1150, far: 15000 }

  constructor(
    private readonly w: World,
    buf: ArrayBuffer,
    private readonly city: THREE.Material,
    private readonly land: ReturnType<typeof terrainMaterial>,
    private readonly riverMat: THREE.Material
  ) {
    const n = Math.max(2, Math.min(4, Math.floor((navigator.hardwareConcurrency || 4) / 2)))
    for (let i = 0; i < n; i++) {
      const k = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      const copy = buf.slice(0)
      k.postMessage({ init: copy }, [copy])
      k.onmessage = (e: MessageEvent<{ id: number; data: never }>) => {
        this.busy[i]--
        const f = this.jobs.get(e.data.id)
        this.jobs.delete(e.data.id)
        f?.(e.data.data)
      }
      k.onerror = e => {
        this.busy[i] = Math.max(0, this.busy[i] - 1)
        console.error('A mesh worker failed. Some tiles stay empty.', e.message)
      }
      this.workers.push(k)
      this.busy.push(0)
    }
    for (let bz = 0; bz < Math.ceil(w.h.nz / 4); bz++)
      for (let bx = 0; bx < Math.ceil(w.h.nx / 4); bx++) {
        const slots: Slot[] = []
        for (let j = 0; j < 4; j++)
          for (let i = 0; i < 4; i++) {
            const tx = bx * 4 + i
            const tz = bz * 4 + j
            if (tx < w.h.nx && tz < w.h.nz)
              slots.push({ tx, tz, near: null, mid: null, want: null, pending: new Set() })
          }
        this.blocks.push({ bx, bz, far: null, pending: false, slots, split: false })
      }
  }

  private send(i: number, job: Job, done: (d: never) => void) {
    this.jobs.set(job.id, done)
    this.busy[i]++
    this.workers[i].postMessage(job)
  }

  loadLandmarks() {
    return new Promise<void>(res => {
      this.send(0, { id: this.nextId++, kind: 'landmarks' }, ((list: LandmarkData[]) => {
        const place = (m: LandmarkData['mesh'], d: LandmarkData, cast: boolean) => {
          const mesh = new THREE.Mesh(toGeometry(m), this.city)
          mesh.position.set(d.x, 0, d.z)
          // The full model shades the streets around it. The coarse one only shows from far away.
          solid(mesh, cast, true)
          mesh.receiveShadow = true
          mesh.matrixAutoUpdate = false
          mesh.updateMatrix()
          this.group.add(mesh)
          return mesh
        }
        for (const d of list) {
          this.landmarks.push(d)
          this.landmarkMeshes.push({
            mesh: place(d.mesh, d, true),
            coarse: d.lod ? place(d.lod, d, false) : null,
            d
          })
        }
        res()
      }) as never)
    })
  }

  private dist(x0: number, z0: number, size: number, x: number, z: number) {
    const dx = Math.max(x0 - x, 0, x - x0 - size)
    const dz = Math.max(z0 - z, 0, z - z0 - size)
    return Math.hypot(dx, dz)
  }

  /** sharp is for pieces close enough to cast into the detailed shadow map. */
  private piece(t: TileData, size: number, sharp: boolean): Piece {
    const g = new THREE.Group()
    const { x0, z0 } = this.w.h
    g.position.set(x0 + t.tx * size, 0, z0 + t.tz * size)
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => {
      const mesh = new THREE.Mesh(geo, m)
      solid(mesh, cast && sharp, cast)
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      g.add(mesh)
    }
    if (t.city.index.length) {
      const geo = toGeometry(t.city)
      const p = t.city.patches
      if (!p) add(geo, this.city, true)
      else
        for (let i = 0; i < p.length; i += 6) {
          // Patches share the vertex buffers and differ only in the range they draw.
          const part = new THREE.BufferGeometry()
          for (const k in geo.attributes) part.setAttribute(k, geo.attributes[k])
          part.setIndex(geo.index)
          part.setDrawRange(p[i], p[i + 1])
          part.boundingSphere = new THREE.Sphere(
            new THREE.Vector3(p[i + 2], p[i + 3], p[i + 4]),
            p[i + 5]
          )
          add(part, this.city, true)
        }
    }
    add(toGeometry(t.terrain), this.land, false)
    if (t.river) {
      const geo = new THREE.BufferGeometry()
      const p = t.river
      for (let i = 0; i < p.length; i += 3) {
        p[i] -= g.position.x
        p[i + 2] -= g.position.z
      }
      geo.setAttribute('position', new THREE.BufferAttribute(p, 3))
      add(geo, this.riverMat, false)
      // Water sits on its own layer so it never appears in its own reflection.
      const water = g.children[g.children.length - 1]
      water.layers.set(1)
      water.receiveShadow = false
    }
    g.updateMatrixWorld()
    g.visible = false
    this.group.add(g)
    return { group: g, data: t }
  }

  /** Sends a new piece to the graphics card over a few frames, then runs show. One big upload would stall a frame. */
  private warm(p: Piece, show: () => void) {
    const buffers = new Set<THREE.BufferAttribute>()
    for (const c of p.group.children) {
      const { geometry } = c as THREE.Mesh
      for (const k in geometry.attributes)
        buffers.add(geometry.attributes[k] as THREE.BufferAttribute)
      if (geometry.index) buffers.add(geometry.index)
    }
    this.warming.push({ buffers: [...buffers], show })
  }

  private upload() {
    for (const m of this.primers) m.visible = false
    let room = this.rush ? 4e8 : 9e5
    let used = 0
    while (this.warming.length && room > 0) {
      const w = this.warming[0]
      const b = w.buffers.pop()
      if (!b) {
        this.warming.shift()
        w.show()
        continue
      }
      room -= b.array.byteLength
      let m = this.primers[used++]
      if (!m) {
        m = new THREE.Mesh(new THREE.BufferGeometry(), PRIMER)
        m.frustumCulled = false
        m.matrixAutoUpdate = false
        this.primers.push(m)
        this.group.add(m)
      }
      m.geometry = new THREE.BufferGeometry()
      m.geometry.setDrawRange(0, 0)
      m.geometry.boundingSphere = NOWHERE
      if (b.array instanceof Uint32Array || b.array instanceof Uint16Array) {
        m.geometry.setAttribute('position', SPECK)
        m.geometry.setIndex(b)
      } else m.geometry.setAttribute('position', b)
      m.visible = true
    }
  }

  private drop(p: Piece | null) {
    if (!p) return
    this.group.remove(p.group)
    for (const c of p.group.children) (c as THREE.Mesh).geometry.dispose()
  }

  /** True once the detailed street at a point is on screen. */
  detailed(x: number, z: number) {
    const [tx, tz] = this.w.tileOf(x, z)
    for (const b of this.blocks)
      for (const s of b.slots) if (s.tx === tx && s.tz === tz) return !!s.near?.group.visible
    return true
  }

  /** Percentage of wanted near and middle tiles that are on screen, for the loading bar. */
  progress(x: number, z: number) {
    let want = 0
    let have = 0
    for (const b of this.blocks)
      for (const s of b.slots) {
        if (
          !s.want ||
          this.dist(this.w.h.x0 + s.tx * 256, this.w.h.z0 + s.tz * 256, 256, x, z) > 700
        )
          continue
        want++
        if (s.want === 'near' ? s.near : s.mid) have++
      }
    return want ? have / want : 0
  }

  update(x: number, z: number, y: number) {
    const { near, mid, far } = this.options
    const { x0, z0 } = this.w.h
    // From the air, near detail is wasted. Drop it as you climb.
    const high = Math.max(0, y - 140)
    const nearR = high > 260 ? -1 : near
    this.tick++
    if (this.tick % 6 === 1) {
      this.queue.length = 0
      for (const b of this.blocks) {
        const bd = this.dist(x0 + b.bx * 1024, z0 + b.bz * 1024, 1024, x, z)
        b.split = bd < mid
        const wantFar = !b.split && bd < far
        if (wantFar && !b.far && !b.pending)
          this.queue.push({
            kind: 'far',
            tx: b.bx,
            tz: b.bz,
            d: 3000 + bd,
            done: t => {
              const p = this.piece(t, 1024, false)
              this.warm(p, () => {
                b.pending = false
                b.far = p
              })
            }
          })
        if (b.far && bd > far * 1.15) {
          this.drop(b.far)
          b.far = null
        }
        for (const s of b.slots) {
          const d = this.dist(x0 + s.tx * 256, z0 + s.tz * 256, 256, x, z)
          s.want = !b.split ? null : d < nearR ? 'near' : 'mid'
          if (s.want && !s[s.want] && !s.pending.has(s.want)) {
            const k = s.want
            this.queue.push({
              kind: k,
              tx: s.tx,
              tz: s.tz,
              d: k === 'near' ? d : 200 + d,
              done: t => {
                const p = this.piece(t, 256, true)
                this.warm(p, () => {
                  s.pending.delete(k)
                  s[k] = p
                  this.onTrees?.()
                })
              }
            })
          }
          if (s.near && d > near + 90) {
            this.onNear?.(s.near.data, false)
            this.drop(s.near)
            s.near = null
          }
          if (s.mid && bd > mid * 1.3) {
            this.drop(s.mid)
            s.mid = null
          }
        }
      }
      this.queue.sort((a, b) => b.d - a.d)
    }
    this.dispatch()
    if (this.rush) for (const f of this.ready.splice(0)) f.run()
    else if (this.warming.length < 2 && this.ready.length) {
      // The ground under your feet goes first, however many distant blocks are waiting.
      let best = 0
      for (let i = 1; i < this.ready.length; i++) if (this.ready[i].d < this.ready[best].d) best = i
      this.ready.splice(best, 1)[0].run()
    }
    this.upload()
    this.show()
  }

  private dispatch() {
    for (let i = 0; i < this.workers.length; i++) {
      while (this.busy[i] < 2 && this.queue.length) {
        const q = this.queue.pop()
        if (!q) break
        const b =
          this.blocks[
            Math.floor(q.kind === 'far' ? q.tz : q.tz / 4) * Math.ceil(this.w.h.nx / 4) +
              Math.floor(q.kind === 'far' ? q.tx : q.tx / 4)
          ]
        if (q.kind === 'far') b.pending = true
        else b.slots.find(s => s.tx === q.tx && s.tz === q.tz)?.pending.add(q.kind)
        this.send(i, { id: this.nextId++, kind: q.kind, tx: q.tx, tz: q.tz }, ((t: TileData) => {
          this.ready.push({ d: q.d, run: () => q.done(t) })
        }) as never)
      }
    }
  }

  private show() {
    for (const b of this.blocks) {
      let whole = b.split
      if (b.split) for (const s of b.slots) if (!s.near && !s.mid) whole = false
      if (b.far && b.far.group.visible === whole) {
        b.far.group.visible = !whole
        this.stamp++
      }
      for (const s of b.slots) {
        const on = whole || (b.split && !b.far)
        const n = on && s.near && (s.want === 'near' || !s.mid) ? s.near : null
        const was = !!s.near?.group.visible || !!s.mid?.group.visible
        if (s.near && !!n !== s.near.group.visible) {
          s.near.group.visible = !!n
          this.onNear?.(s.near.data, !!n)
        }
        if (s.mid) s.mid.group.visible = !!on && !n
        // Swapping a street for its detailed version barely moves its shadow. A street that appears or goes does.
        if (was !== (!!n || !!s.mid?.group.visible)) this.stamp++
      }
    }
  }

  /** Picks the full or coarse model of each landmark by distance. */
  cullLandmarks(x: number, z: number) {
    for (const { mesh, coarse, d } of this.landmarkMeshes) {
      const r = Math.hypot(d.x - x, d.z - z)
      const full = !coarse || r < (d.near ?? 400)
      mesh.visible = full && r < d.range
      if (coarse) coarse.visible = !full && r < d.range
    }
  }

  *trees() {
    for (const d of this.landmarks) if (d.trees?.length) yield d.trees
    for (const b of this.blocks)
      for (const s of b.slots) {
        const p = s.mid ?? s.near
        if (p?.data.trees.length) yield p.data.trees
      }
  }

  *nearTiles() {
    for (const b of this.blocks)
      for (const s of b.slots) if (s.near?.group.visible) yield s.near.data
  }
}
