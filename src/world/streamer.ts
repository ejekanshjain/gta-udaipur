import * as THREE from 'three'
import { type terrainMaterial, toGeometry } from '../render/materials'
import { Occlusion } from '../render/occlusion'
import { solid } from '../render/shadows'
import type { World } from './data'
import type { LandmarkData } from './landmarks'
import { type MeshData, upTo } from './mesh'
import type { TileData } from './tile'
import type { Job } from './worker'

/** One patch of a detailed tile. Far away it draws only its large triangles, which come first in its index range. */
interface Part {
  geo: THREE.BufferGeometry
  start: number
  count: number
  core: number
  x: number
  y: number
  z: number
  r: number
  fine: boolean
}

interface Piece {
  group: THREE.Group
  data: TileData
  parts: Part[]
  /** Stops asking whether the houses in front cover this piece. */
  unwatch: (() => void) | null
  /** The city mesh of a far block, with its buildings in order of size. */
  sized: { geo: THREE.BufferGeometry; sizes: Float32Array; ends: Uint32Array } | null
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
  /** True when far holds the horizon version, with only main roads and the largest buildings. */
  coarse: boolean
  pending: boolean
  slots: Slot[]
  split: boolean
}

export interface StreamOptions {
  near: number
  mid: number
  far: number
  /** Past this distance a block shows only main roads and its largest buildings. */
  horizon: number
}

/** Houses this close hide enough behind them to be worth drawing twice, in metres. */
const FIRST = 70
/** Most triangles to draw twice in a frame. A mesh that would go over it is left out. */
const FIRST_MOST = 90_000
const PRIMER = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
const NOWHERE = new THREE.Sphere()
const SPENT: MeshData = {
  pos: new Float32Array(),
  nrm: new Int8Array(),
  uv: new Float32Array(),
  tint: new Uint8Array(),
  meta: new Uint8Array(),
  index: new Uint32Array()
}
/** Frees the page's copy of each buffer once the graphics card has it. */
const lean = (g: THREE.BufferGeometry) => {
  function free(this: THREE.BufferAttribute) {
    this.array = this.array.subarray(0, 0).slice() as typeof this.array
  }
  for (const a of [...Object.values(g.attributes), g.index])
    if (a) (a as THREE.BufferAttribute).onUpload(free)
  return g
}
/** From street level, buildings past this many metres are specks in the haze. Only the hills behind them show. */
const HAZE = 4000
/** A triangle of a distant landmark that covers less of a pixel than this is left out. */
const SPECK_AREA = 0.25
/** From the street, a far block starts to lose its smallest houses at THIN[0] metres. At THIN[1] none under THIN[2] square metres are left. */
const THIN = [1200, 2800, 300]
const V = new THREE.Vector3()
const SPECK = new THREE.BufferAttribute(new Float32Array(3), 3)

/**
 * Keeps the right amount of city around the camera.
 * Near tiles have full detail, middle tiles are painted boxes, and far 1 km blocks hold hills and large buildings.
 */
export class Streamer {
  readonly group = new THREE.Group()
  readonly occlusion = new Occlusion()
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
    kind: 'near' | 'mid' | 'far' | 'horizon'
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
  options: StreamOptions = { near: 150, mid: 1150, far: 15000, horizon: 3000 }
  /** Slots and landmarks swapped to their simple versions while the lake mirror is drawn. */
  private readonly swapped: THREE.Object3D[] = []
  /** Stand-ins for the city meshes around the camera. Their depth is drawn before the picture. */
  readonly first = new THREE.Scene()
  private readonly firsts: THREE.Mesh[] = []

  constructor(
    private readonly w: World,
    buf: ArrayBuffer,
    private readonly city: THREE.Material,
    private readonly land: ReturnType<typeof terrainMaterial>,
    private readonly riverMat: THREE.Material
  ) {
    this.group.add(this.occlusion.group)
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
        this.blocks.push({ bx, bz, far: null, coarse: false, pending: false, slots, split: false })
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
          const mesh = new THREE.Mesh(lean(toGeometry(m)), this.city)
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
          const mesh = place(d.mesh, d, true)
          const coarse = d.lod ? place(d.lod, d, false) : null
          this.landmarkMeshes.push({ mesh, coarse, d })
          this.watch(
            coarse ? [mesh, coarse] : [mesh],
            [d.mesh, d.lod],
            d.x,
            d.z,
            true,
            () => mesh.visible || !!coarse?.visible
          )
        }
        res()
      }) as never)
    })
  }

  /** Has the graphics card leave meshes out while houses cover them. x and z are where their boxes are measured from. */
  private watch(
    meshes: THREE.Object3D[],
    shapes: (MeshData | null | undefined)[],
    x: number,
    z: number,
    always: boolean,
    shown: () => boolean
  ) {
    const b = new THREE.Box3()
    for (const s of shapes)
      if (s?.box) {
        b.expandByPoint(V.fromArray(s.box))
        b.expandByPoint(V.fromArray(s.box, 3))
      }
    if (b.isEmpty()) return null
    b.translate(V.set(x, 0, z))
    return this.occlusion.watch(meshes, b.min, b.max, always, shown)
  }

  /**
   * Points the stand-ins at every city mesh that reaches within FIRST metres of the camera. Call once the frame's
   * visibility is settled. depth is the material from cityDepthMaterial.
   */
  occluders(eye: THREE.Vector3, depth: THREE.Material, reach = FIRST) {
    let n = 0
    let triangles = 0
    const take = (o: THREE.Object3D, x: number, z: number) => {
      const m = o as THREE.Mesh
      const s = m.geometry?.boundingSphere
      if (m.material !== this.city || !m.visible || !s) return
      const d = Math.hypot(x + s.center.x - eye.x, s.center.y - eye.y, z + s.center.z - eye.z)
      // A wide mesh counts by its nearer half, or a landmark across the lake would be drawn twice for nothing.
      if (d - s.radius * 0.6 > reach) return
      const range = m.geometry.drawRange.count
      const size = (Number.isFinite(range) ? range : (m.geometry.index?.count ?? 0)) / 3
      if (triangles + size > FIRST_MOST && reach === FIRST) return
      triangles += size
      let t = this.firsts[n]
      if (!t) {
        t = this.firsts[n] = new THREE.Mesh(m.geometry, depth)
        t.matrixAutoUpdate = t.matrixWorldAutoUpdate = false
        this.first.add(t)
      }
      n++
      t.geometry = m.geometry
      t.matrixWorld.copy(m.matrixWorld)
      t.visible = true
    }
    for (const o of this.group.children) {
      if (!o.visible) continue
      if ((o as THREE.Mesh).isMesh) take(o, o.position.x, o.position.z)
      else for (const c of o.children) take(c, o.position.x, o.position.z)
    }
    for (let i = n; i < this.firsts.length; i++) this.firsts[i].visible = false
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
    const parts: Part[] = []
    let sized: Piece['sized'] = null
    const { city, terrain } = t
    // The shapes only need to live on the graphics card. Keeping copies costs up to 30 MB a tile.
    t.city = t.terrain = SPENT
    if (city.index.length) {
      const geo = lean(toGeometry(city))
      const p = city.patches
      const core = city.core
      if (city.sizes && city.ends) sized = { geo, sizes: city.sizes, ends: city.ends }
      if (!p) add(geo, this.city, true)
      else
        for (let i = 0; i < p.length; i += 6) {
          // Patches share the vertex buffers and differ only in the range they draw.
          const part = new THREE.BufferGeometry()
          for (const k in geo.attributes) part.setAttribute(k, geo.attributes[k])
          part.setIndex(geo.index)
          const large = core ? core[i / 6] : p[i + 1]
          part.setDrawRange(p[i], large)
          part.boundingSphere = new THREE.Sphere(
            new THREE.Vector3(p[i + 2], p[i + 3], p[i + 4]),
            p[i + 5]
          )
          if (large < p[i + 1])
            parts.push({
              geo: part,
              start: p[i],
              count: p[i + 1],
              core: large,
              x: g.position.x + p[i + 2],
              y: p[i + 3],
              z: g.position.z + p[i + 4],
              r: p[i + 5],
              fine: false
            })
          add(part, this.city, true)
        }
    }
    add(lean(toGeometry(terrain)), this.land, false)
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
    // Detailed tiles stand around you, where little covers them.
    const unwatch = city.patches
      ? null
      : this.watch(g.children, [city, terrain], g.position.x, g.position.z, false, () => g.visible)
    return { group: g, data: t, parts, unwatch, sized }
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
        // One shape for good. A new one for every buffer would leave its record behind on the graphics card.
        m = new THREE.Mesh(new THREE.BufferGeometry(), PRIMER)
        m.geometry.setDrawRange(0, 0)
        m.geometry.boundingSphere = NOWHERE
        m.frustumCulled = false
        m.matrixAutoUpdate = false
        this.primers.push(m)
        this.group.add(m)
      }
      const index = b.array instanceof Uint32Array || b.array instanceof Uint16Array
      m.geometry.setAttribute('position', index ? SPECK : b)
      m.geometry.setIndex(index ? b : null)
      m.visible = true
    }
  }

  private drop(p: Piece | null) {
    if (!p) return
    p.unwatch?.()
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

  /** x, z, and eye place the camera. y is its height above the ground. */
  update(x: number, z: number, y: number, eye: number) {
    const { near, mid, far, horizon } = this.options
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
        // A band of 300 m either side stops a block from flipping back and forth at the line.
        const coarse = bd > horizon + (b.far && !b.coarse ? 300 : b.far ? -300 : 0)
        if (wantFar && !b.pending && (!b.far || b.coarse !== coarse))
          this.queue.push({
            kind: coarse ? 'horizon' : 'far',
            tx: b.bx,
            tz: b.bz,
            d: 3000 + bd,
            done: t => {
              const p = this.piece(t, 1024, false)
              this.warm(p, () => {
                b.pending = false
                this.drop(b.far)
                b.far = p
                b.coarse = coarse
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
      this.refine(x, eye, z)
      this.thin(x, z, eye, high)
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
        const block = q.kind === 'far' || q.kind === 'horizon'
        const b =
          this.blocks[
            Math.floor(block ? q.tz : q.tz / 4) * Math.ceil(this.w.h.nx / 4) +
              Math.floor(block ? q.tx : q.tx / 4)
          ]
        if (block) b.pending = true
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

  /** Draws the small parts of detailed tiles only near the camera: pots, railings, bulbs, and wires. */
  private refine(x: number, y: number, z: number) {
    for (const b of this.blocks) {
      if (!b.split) continue
      for (const s of b.slots) {
        if (!s.near?.group.visible) continue
        for (const q of s.near.parts) {
          const fine = Math.hypot(q.x - x, q.y - y, q.z - z) - q.r < (q.fine ? 52 : 45)
          if (fine === q.fine) continue
          q.fine = fine
          q.geo.setDrawRange(q.start, fine ? q.count : q.core)
        }
      }
    }
  }

  /** Leaves out buildings that the haze swallows, and the smallest houses of blocks you see from the street. */
  private thin(x: number, z: number, eye: number, high: number) {
    const { x0, z0 } = this.w.h
    for (const b of this.blocks) {
      if (!b.far) continue
      const d = this.dist(x0 + b.bx * 1024, z0 + b.bz * 1024, 1024, x, z)
      const s = b.far.sized
      if (!b.coarse && s) {
        // From a hill or the air you look down on the block and see every roof, so it stays whole.
        const land = (b.far.group.children[1] as THREE.Mesh).geometry.boundingSphere
        const above = eye - (land?.center.y ?? eye)
        const flat = THREE.MathUtils.clamp((110 - above) / 70, 0, 1)
        const far = THREE.MathUtils.clamp((d - THIN[0]) / (THIN[1] - THIN[0]), 0, 1)
        s.geo.setDrawRange(0, upTo(s.sizes, s.ends, THIN[2] * far * flat))
      }
      if (!b.coarse) continue
      const near = high > 120 || d < HAZE
      for (const m of b.far.group.children)
        if ((m as THREE.Mesh).material === this.city) m.visible = near
    }
  }

  /**
   * Swaps detailed tiles and landmarks for their simple versions, or back.
   * The lake mirror is small and rippled, so it never shows the difference.
   */
  simplify(on: boolean) {
    const list = this.swapped
    if (!on) {
      for (const o of list) o.visible = !o.visible
      list.length = 0
      return
    }
    for (const b of this.blocks) {
      if (!b.split) {
        // Past the horizon distance only hills show in the ripples, so the buildings stay out.
        if (b.coarse && b.far?.group.visible)
          for (const m of b.far.group.children)
            if (m.visible && (m as THREE.Mesh).material === this.city) {
              m.visible = false
              list.push(m)
            }
        continue
      }
      for (const s of b.slots)
        if (s.near?.group.visible && s.mid) {
          s.near.group.visible = false
          s.mid.group.visible = true
          list.push(s.near.group, s.mid.group)
        }
    }
    for (const { mesh, coarse } of this.landmarkMeshes)
      if (mesh.visible && coarse) {
        mesh.visible = false
        coarse.visible = true
        list.push(mesh, coarse)
      }
  }

  /** Picks the full or coarse model of each landmark by distance. pixel is the width of a screen pixel one metre away. */
  cullLandmarks(x: number, z: number, pixel: number) {
    for (const { mesh, coarse, d } of this.landmarkMeshes) {
      const r = Math.hypot(d.x - x, d.z - z)
      const full = !coarse || r < (d.near ?? 400)
      mesh.visible = full && r < d.range
      if (!coarse) continue
      coarse.visible = !full && r < d.range
      const { sizes, ends } = d.lod ?? {}
      const ball = coarse.geometry.boundingSphere
      if (!coarse.visible || !sizes || !ends || !ball) continue
      const reach = Math.max(
        0,
        Math.hypot(d.x + ball.center.x - x, d.z + ball.center.z - z) - ball.radius
      )
      coarse.geometry.setDrawRange(0, upTo(sizes, ends, SPECK_AREA * (reach * pixel) ** 2))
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
