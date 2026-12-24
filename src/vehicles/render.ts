import * as THREE from 'three'
import { fleetMaterials, HEAD, MAX_DENTS, MAX_PARTS, WIDTH } from './material'
import type { Library, Model } from './models'

/** Most vehicles that can exist at once. */
export const CAPACITY = 256
/** Distances where each detail level ends, for a car-sized vehicle. Smaller and larger ones scale them. */
const NEAR = 14
const MID = 62
/** Beyond this distance, a shadow comes from the coarsest level. */
const CRISP = 12

const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const V = new THREE.Vector3()
const ONE = new THREE.Vector3(1, 1, 1)
const SPHERE = new THREE.Sphere()
const FRUSTUM = new THREE.Frustum()

const indexOf = (g: THREE.BufferGeometry) => (g.index as THREE.BufferAttribute).array as Uint32Array

/** Draws every vehicle with one call for solid parts and one for glass, whatever mix is on screen. */
export class Renderer {
  readonly group = new THREE.Group()
  private readonly solid: THREE.BatchedMesh
  private readonly glass: THREE.BatchedMesh
  private readonly state = new Float32Array(WIDTH * CAPACITY * 4)
  private readonly texture = new THREE.DataTexture(
    this.state,
    WIDTH,
    CAPACITY,
    THREE.RGBAFormat,
    THREE.FloatType
  )
  /** Batch geometry numbers: model name to one per detail level. */
  private readonly ids = new Map<string, { solid: number[]; glass: number }>()
  private readonly level = new Int8Array(CAPACITY).fill(-1)
  private readonly kind = new Array<{ solid: number[]; glass: number } | null>(CAPACITY).fill(null)
  private readonly free: number[] = []
  /** Distance from the camera, and size, of each vehicle on screen. */
  private readonly away = new Float32Array(CAPACITY)
  private readonly span = new Float32Array(CAPACITY)
  private readonly origin = this.group.position

  constructor(readonly library: Library) {
    let vertices = 0
    let indices = 0
    let clear = 0
    let clearIndices = 0
    for (const m of library.models.values())
      m.lods.forEach((l, i) => {
        vertices += l.geometry.attributes.position.count
        indices += l.solid
        if (i) return
        clear += l.geometry.attributes.position.count
        clearIndices += (l.geometry.index?.count ?? 0) - l.solid
      })
    this.texture.needsUpdate = true
    const mats = fleetMaterials(library, this.texture)
    this.solid = new THREE.BatchedMesh(CAPACITY, vertices, indices, mats.solid)
    this.glass = new THREE.BatchedMesh(CAPACITY, clear, Math.max(3, clearIndices), mats.glass)
    this.solid.customDepthMaterial = mats.depth
    this.solid.castShadow = this.solid.receiveShadow = this.glass.receiveShadow = true
    for (const b of [this.solid, this.glass]) {
      b.frustumCulled = false
      // Culling happens once in update(), so each pass can reuse the list. Reflections and shadows need every one.
      b.perObjectFrustumCulled = false
      this.group.add(b)
    }
    this.solid.sortObjects = false
    this.glass.renderOrder = 2
    for (const [name, m] of library.models) this.ids.set(name, this.upload(m))
    const any = this.ids.values().next().value
    if (!any) throw new Error('The vehicle file holds no models, so nothing can be drawn.')
    for (let i = 0; i < CAPACITY; i++) {
      this.solid.addInstance(any.solid[0])
      this.glass.addInstance(Math.max(0, any.glass))
      this.solid.setVisibleAt(i, false)
      this.glass.setVisibleAt(i, false)
      this.free.push(CAPACITY - 1 - i)
    }
    // Shadows use the coarser levels, which have solid windows, and only vehicles that the shadow map reaches.
    const draw = THREE.BatchedMesh.prototype.onBeforeShadow
    this.solid.onBeforeShadow = (...a) => {
      const sun = a[3]
      M.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse)
      FRUSTUM.setFromProjectionMatrix(M, sun.coordinateSystem, sun.reversedDepth)
      for (let i = 0; i < CAPACITY; i++) {
        const k = this.kind[i]
        if (!k || this.level[i] < 0) continue
        this.solid.getMatrixAt(i, M)
        SPHERE.center.setFromMatrixPosition(M).add(this.origin)
        SPHERE.radius = this.span[i] * 1.3
        if (!FRUSTUM.intersectsSphere(SPHERE)) this.solid.setVisibleAt(i, false)
        else {
          const crisp = this.level[i] < 2 && this.away[i] < CRISP + this.span[i]
          this.solid.setGeometryIdAt(i, k.solid[crisp ? 1 : 2])
        }
      }
      draw.apply(this.solid, a)
    }
    this.solid.onAfterShadow = () => {
      for (let i = 0; i < CAPACITY; i++) {
        const k = this.kind[i]
        if (!k || this.level[i] < 0) continue
        this.solid.setVisibleAt(i, true)
        this.solid.setGeometryIdAt(i, k.solid[this.level[i]])
      }
    }
  }

  private upload(m: Model) {
    const solid = m.lods.map(l => {
      const g = l.geometry.clone()
      g.setIndex(new THREE.BufferAttribute(indexOf(l.geometry).slice(0, l.solid), 1))
      return this.solid.addGeometry(g)
    })
    const near = m.lods[0]
    const index = indexOf(near.geometry)
    let glass = -1
    if (index.length > near.solid) {
      // Only the vertices that glass uses go into the glass batch.
      const map = new Map<number, number>()
      const out = new Uint32Array(index.length - near.solid)
      for (let i = near.solid; i < index.length; i++) {
        let n = map.get(index[i])
        if (n === undefined) {
          n = map.size
          map.set(index[i], n)
        }
        out[i - near.solid] = n
      }
      const g = new THREE.BufferGeometry()
      for (const [name, a] of Object.entries(near.geometry.attributes)) {
        const src = a.array as Float32Array
        const Kind = src.constructor as new (n: number) => Float32Array
        const dst = new Kind(map.size * a.itemSize)
        for (const [from, to] of map)
          for (let e = 0; e < a.itemSize; e++) dst[to * a.itemSize + e] = src[from * a.itemSize + e]
        g.setAttribute(name, new THREE.BufferAttribute(dst, a.itemSize, a.normalized))
      }
      g.setIndex(new THREE.BufferAttribute(out, 1))
      glass = this.glass.addGeometry(g)
    }
    for (const l of m.lods) l.geometry.dispose()
    return { solid, glass }
  }

  /** Reserves a row for a vehicle. Returns -1 when the fleet is full. */
  take(model: string) {
    const ids = this.ids.get(model)
    if (!ids) throw new Error(`No vehicle model is called ${model}.`)
    const slot = this.free.pop()
    if (slot === undefined) return -1
    this.kind[slot] = ids
    this.level[slot] = -1
    this.state.fill(0, slot * WIDTH * 4, (slot + 1) * WIDTH * 4)
    this.state[this.at(slot, 4)] = MAX_PARTS
    for (let p = 0; p < MAX_PARTS; p++) this.still(slot, p)
    return slot
  }

  give(slot: number) {
    this.solid.setVisibleAt(slot, false)
    this.glass.setVisibleAt(slot, false)
    this.kind[slot] = null
    this.level[slot] = -1
    this.free.push(slot)
  }

  private at(slot: number, texel: number) {
    return (slot * WIDTH + texel) * 4
  }

  /** Writes one of the general texels listed in material.ts. */
  set(slot: number, texel: number, x: number, y: number, z: number, w: number) {
    const o = this.at(slot, texel)
    const s = this.state
    s[o] = x
    s[o + 1] = y
    s[o + 2] = z
    s[o + 3] = w
  }

  setDent(slot: number, i: number, x: number, y: number, z: number, depth: number) {
    this.set(slot, 6 + (i % MAX_DENTS), x, y, z, depth)
  }

  private rows(slot: number, part: number, r: readonly number[], x: number, y: number, z: number) {
    const o = this.at(slot, HEAD + part * 3)
    const s = this.state
    for (let i = 0; i < 3; i++) {
      s[o + i * 4] = r[i * 3]
      s[o + i * 4 + 1] = r[i * 3 + 1]
      s[o + i * 4 + 2] = r[i * 3 + 2]
    }
    s[o + 3] = x
    s[o + 7] = y
    s[o + 11] = z
  }

  still(slot: number, part: number) {
    this.rows(slot, part, IDENTITY, 0, 0, 0)
  }

  /** Folds a part away, once it fell off. */
  hide(slot: number, part: number) {
    this.rows(slot, part, NOTHING, 0, 0, 0)
  }

  /** Copies a vehicle's paint and dents to another slot that draws a single part of the same model. */
  lone(from: number, to: number, part: number) {
    const s = this.state
    s.copyWithin(this.at(to, 0), this.at(from, 0), this.at(from, HEAD))
    this.set(to, 1, 0, 0, 0, 0)
    this.set(to, 4, s[this.at(from, 4)], part, 0, 0)
    this.still(to, part)
  }

  /** A wheel: spins about its axle, steers, and rides up and down. */
  wheel(
    slot: number,
    part: number,
    p: readonly number[],
    spin: number,
    steer: number,
    lift: number
  ) {
    const [c, s] = [Math.cos(steer), Math.sin(steer)]
    const [a, b] = [Math.cos(spin), Math.sin(spin)]
    R[0] = c
    R[1] = s * b
    R[2] = s * a
    R[3] = 0
    R[4] = a
    R[5] = -b
    R[6] = -s
    R[7] = c * b
    R[8] = c * a
    this.place(slot, part, p, 0, lift, 0)
  }

  /** Turns a part about any axis through its pivot. */
  turn(
    slot: number,
    part: number,
    p: readonly number[],
    ax: number,
    ay: number,
    az: number,
    angle: number,
    dx = 0,
    dy = 0,
    dz = 0
  ) {
    axis(ax, ay, az, angle, R)
    this.place(slot, part, p, dx, dy, dz)
  }

  /** A wheel carried by a turning fork or trolley. */
  carried(
    slot: number,
    part: number,
    p: readonly number[],
    spin: number,
    hub: readonly number[],
    ax: number,
    ay: number,
    az: number,
    angle: number,
    dy = 0
  ) {
    axis(ax, ay, az, angle, F)
    const [a, b] = [Math.cos(spin), Math.sin(spin)]
    for (let i = 0; i < 3; i++) {
      R[i * 3] = F[i * 3]
      R[i * 3 + 1] = F[i * 3 + 1] * a + F[i * 3 + 2] * b
      R[i * 3 + 2] = -F[i * 3 + 1] * b + F[i * 3 + 2] * a
    }
    const [x, y, z] = [p[0] - hub[0], p[1] - hub[1], p[2] - hub[2]]
    this.place(
      slot,
      part,
      p,
      F[0] * x + F[1] * y + F[2] * z - x,
      F[3] * x + F[4] * y + F[5] * z - y + dy,
      F[6] * x + F[7] * y + F[8] * z - z
    )
  }

  private place(
    slot: number,
    part: number,
    p: readonly number[],
    dx: number,
    dy: number,
    dz: number
  ) {
    this.rows(
      slot,
      part,
      R,
      p[0] + dx - (R[0] * p[0] + R[1] * p[1] + R[2] * p[2]),
      p[1] + dy - (R[3] * p[0] + R[4] * p[1] + R[5] * p[2]),
      p[2] + dz - (R[6] * p[0] + R[7] * p[1] + R[8] * p[2])
    )
  }

  /** Starts a frame: moves the group near the camera so distant coordinates keep their precision. */
  begin(camera: THREE.Camera) {
    camera.updateMatrixWorld()
    V.setFromMatrixPosition(camera.matrixWorld)
    this.origin.set(Math.round(V.x / 32) * 32, Math.round(V.y / 32) * 32, Math.round(V.z / 32) * 32)
    this.group.updateMatrixWorld()
    M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    FRUSTUM.setFromProjectionMatrix(M, camera.coordinateSystem, camera.reversedDepth)
    this.eye.copy(V)
  }
  private readonly eye = new THREE.Vector3()

  /** Places a vehicle and picks its detail level. Returns the level, or -1 when it's out of sight. */
  show(slot: number, p: THREE.Vector3, q: THREE.Quaternion, radius: number, close: boolean) {
    const k = this.kind[slot]
    if (!k) return -1
    const d = p.distanceTo(this.eye)
    SPHERE.center.copy(p)
    SPHERE.center.y += radius * 0.4
    // The margin keeps shadows of vehicles behind you on screen.
    SPHERE.radius = radius * 1.2 + 9
    const seen = d < 260 + radius * 130 && FRUSTUM.intersectsSphere(SPHERE)
    this.away[slot] = d
    this.span[slot] = radius
    // A scooter covers half as much of the screen as a car, so it changes sooner. Streets hold dozens of them.
    const big = radius < 2 ? Math.max(0.55, radius / 2) : Math.max(1, radius / 2.7)
    const was = this.level[slot]
    // Levels overlap a little so vehicles near a border don't flicker between two.
    const edge = (at: number, l: number) => at * (was >= 0 && was <= l ? 1.08 : 1)
    const level = !seen
      ? -1
      : close || d < edge(NEAR * big, 0)
        ? 0
        : d < edge(MID * Math.sqrt(big), 1)
          ? 1
          : 2
    if (level !== was) {
      this.level[slot] = level
      this.solid.setVisibleAt(slot, level >= 0)
      this.glass.setVisibleAt(slot, level === 0 && k.glass >= 0)
      if (level >= 0) this.solid.setGeometryIdAt(slot, k.solid[level])
      if (level === 0 && k.glass >= 0) this.glass.setGeometryIdAt(slot, k.glass)
    }
    if (level >= 0) {
      M.compose(V.copy(p).sub(this.origin), Q.copy(q), ONE)
      this.solid.setMatrixAt(slot, M)
      if (level === 0) this.glass.setMatrixAt(slot, M)
    }
    return level
  }

  end() {
    this.texture.needsUpdate = true
  }
}

const R = [1, 0, 0, 0, 1, 0, 0, 0, 1]
const F = [1, 0, 0, 0, 1, 0, 0, 0, 1]
const NOTHING = [0, 0, 0, 0, 0, 0, 0, 0, 0]
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1]

function axis(x: number, y: number, z: number, a: number, m: number[]) {
  const c = Math.cos(a)
  const s = Math.sin(a)
  const t = 1 - c
  m[0] = t * x * x + c
  m[1] = t * x * y - s * z
  m[2] = t * x * z + s * y
  m[3] = t * x * y + s * z
  m[4] = t * y * y + c
  m[5] = t * y * z - s * x
  m[6] = t * x * z - s * y
  m[7] = t * y * z + s * x
  m[8] = t * z * z + c
}
