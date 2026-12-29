import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patch } from '../render/shared'

/** The two carts of Rajasthan: a bullock cart with spoked wooden wheels, and a camel cart on old lorry tyres. */
export type CartKind = 'bullock' | 'camel'

/** Sizes in metres. The cart's origin is the ground under its axle, and it points along +z. */
export interface CartShape {
  body: THREE.BufferGeometry
  wheels: THREE.BufferGeometry
  /** Wheel radius and the hitch: how far ahead of the axle and how high it sits. */
  radius: number
  hitch: readonly [ahead: number, high: number]
  /** Where the driver sits. */
  seat: readonly [x: number, y: number, z: number]
  /** Half sizes of the solid box, and its middle ahead of the axle. */
  box: readonly [x: number, y: number, z: number, ahead: number]
}

const M = new THREE.Matrix4()
const C = new THREE.Color()

/** Steady noise from -1 to 1 at a point. */
const mottle = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 91.7 + y * 53.1 + z * 71.9) * 4375.5
  return (s - Math.floor(s)) * 2 - 1
}

/** Colours a part, with a little variation from corner to corner, and puts it in place. */
function part(
  g: THREE.BufferGeometry,
  color: string,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  rough = 0.12,
  /** Keeps the smooth shading of sacks and straw. Planks get flat sides. */
  round = false
) {
  g = g.index ? g.toNonIndexed() : g
  g.applyMatrix4(M.makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))
  if (!round) g.computeVertexNormals()
  const n = g.attributes.position.count
  const out = new Float32Array(n * 3)
  C.set(color)
  for (let i = 0; i < n; i += 3) {
    const s = Math.sin(i * 12.9898 + x * 78 + z * 37 + y * 11) * 43758.5453
    const k = 1 + (s - Math.floor(s) - 0.5) * 2 * rough
    for (let j = 0; j < 3; j++) {
      const p = g.attributes.position
      const v = i + j
      // Round parts are mottled by place, so their triangles don't show.
      const q = round ? 1 + mottle(p.getX(v), p.getY(v), p.getZ(v)) * rough * 1.6 : k
      out.set([C.r * q, C.g * q, C.b * q], v * 3)
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3))
  g.deleteAttribute('uv')
  return g
}
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z)
const rod = (r: number, l: number, n = 6) => new THREE.CylinderGeometry(r, r, l, n)

/** A heap of straw: a squashed ball with a ragged skin. */
function straw(w: number, h: number, l: number) {
  const g = new THREE.IcosahedronGeometry(1, 11)
  const { position: p, normal } = g.attributes
  const N = new THREE.Vector3()
  // Square shoulders, like straw packed in a net.
  const q = (v: number) => Math.sign(v) * Math.abs(v) ** 0.72
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const rag = mottle(x, y, z)
    const k = 1 + rag * 0.025 + Math.sin(x * 5 + z * 4) * 0.04 + Math.sin(z * 9 - y * 6) * 0.02
    N.set(q(x) / w, q(y) / h, q(z) / l).normalize()
    N.x += rag * 0.35
    N.y += mottle(z, x, y) * 0.35
    N.z += mottle(y, z, x) * 0.35
    N.normalize()
    normal.setXYZ(i, N.x, N.y, N.z)
    p.setXYZ(i, q(x) * w * k, Math.max(-0.25, q(y)) * h * k, q(z) * l * k)
  }
  return g
}

function bullock(): CartShape {
  const wood = '#6d4a2c'
  const dark = '#4a3120'
  const r = 0.66
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 6; i++)
    parts.push(part(box(0.2, 0.05, 2.5), wood, -0.54 + i * 0.215, 0.96, 0.1, 0, 0, 0, 0.2))
  for (const x of [-0.5, 0.5]) parts.push(part(box(0.09, 0.12, 2.7), dark, x, 0.88, 0.1))
  parts.push(part(box(1.25, 0.14, 0.14), dark, 0, 0.76, 0))
  // Stakes and rails keep the load on.
  for (const x of [-0.62, 0.62]) {
    for (const z of [-1, -0.35, 0.3, 0.95])
      parts.push(part(rod(0.025, 0.62), dark, x, 1.25, z, 0, 0, x * 0.18))
    parts.push(part(box(0.05, 0.06, 2.3), wood, x * 1.06, 1.42, 0))
    parts.push(part(box(0.04, 0.05, 2.3), wood, x * 1.02, 1.2, 0))
  }
  // Two poles run together to the yoke across both necks.
  for (const x of [-0.34, 0.34])
    parts.push(part(rod(0.045, 2.55), wood, x * 0.55, 1.02, 2.42, Math.PI / 2 - 0.08, 0, x * 0.32))
  parts.push(part(rod(0.05, 1.9, 8), dark, 0, 1.3, 3.55, 0, 0, Math.PI / 2))
  for (const x of [-0.85, -0.28, 0.28, 0.85]) parts.push(part(rod(0.018, 0.5), wood, x, 1.12, 3.55))
  for (const [x, z, a] of [
    [-0.3, -0.75, 0.2],
    [0.28, -0.8, -0.3],
    [-0.05, -0.35, 1.3],
    [0.3, -0.2, 0.5]
  ] as const) {
    const sack = new THREE.SphereGeometry(1, 9, 7).scale(0.27, 0.19, 0.42)
    parts.push(part(sack, z < -0.5 ? '#b79a6a' : '#c9b083', x, 1.16, z, 0, a, 0, 0.06, true))
  }
  parts.push(
    part(
      new THREE.SphereGeometry(1, 9, 7).scale(0.27, 0.17, 0.42),
      '#ad8f60',
      0,
      1.42,
      -0.62,
      0,
      0.9,
      0,
      0.06,
      true
    )
  )
  const wheel: THREE.BufferGeometry[] = [part(rod(0.05, 1.62, 8), dark, 0, 0, 0, 0, 0, Math.PI / 2)]
  for (const x of [-0.78, 0.78]) {
    wheel.push(
      part(
        new THREE.TorusGeometry(r - 0.06, 0.055, 6, 22).scale(1, 1, 1.1),
        wood,
        x,
        0,
        0,
        0,
        Math.PI / 2
      )
    )
    wheel.push(
      part(
        new THREE.TorusGeometry(r - 0.008, 0.014, 4, 22).scale(1, 1, 3.4),
        '#55504a',
        x,
        0,
        0,
        0,
        Math.PI / 2
      )
    )
    wheel.push(part(rod(0.11, 0.24, 10), dark, x, 0, 0, 0, 0, Math.PI / 2))
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      wheel.push(
        part(box(0.045, r - 0.12, 0.05), wood, x, (Math.cos(a) * r) / 2, (Math.sin(a) * r) / 2, a)
      )
    }
  }
  return {
    body: mergeGeometries(parts),
    wheels: mergeGeometries(wheel),
    radius: r,
    hitch: [3.55, 1.3],
    seat: [0, 1.02, 1.12],
    box: [0.85, 0.6, 1.4, 0.05]
  }
}

function camel(): CartShape {
  const wood = '#7a5a38'
  const blue = '#2c6f8a'
  const r = 0.46
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 9; i++)
    parts.push(part(box(0.2, 0.06, 3.5), wood, -0.86 + i * 0.215, 1, -0.1, 0, 0, 0, 0.18))
  for (const x of [-1, 1]) parts.push(part(box(0.07, 0.2, 3.56), blue, x * 0.99, 0.98, -0.1))
  for (const z of [-1.86, 1.66]) parts.push(part(box(1.98, 0.2, 0.07), blue, 0, 0.98, z))
  // Painted diamonds along the sides, as every camel cart has.
  for (const x of [-1.03, 1.03])
    for (let i = 0; i < 9; i++)
      parts.push(
        part(
          box(0.02, 0.1, 0.1),
          i % 2 ? '#e8b23a' : '#c9432f',
          x,
          0.98,
          -1.55 + i * 0.36,
          Math.PI / 4
        )
      )
  for (const x of [-0.42, 0.42]) parts.push(part(box(0.12, 0.18, 3), '#3b3530', x, 0.86, -0.1))
  parts.push(part(straw(1.12, 1.05, 1.42), '#b8954e', 0, 1.35, -0.45, 0, 0, 0, 0.24, true))
  for (const z of [-1.1, -0.4, 0.3])
    parts.push(
      part(
        new THREE.TorusGeometry(1.13, 0.014, 4, 18, Math.PI).scale(1, 1, 1),
        '#6a5a3a',
        0,
        1.32,
        z
      )
    )
  // Shafts rise along both flanks to the saddle.
  for (const x of [-0.56, 0.56])
    parts.push(part(rod(0.045, 3.4), wood, x, 1.26, 3.2, Math.PI / 2 - 0.2, 0, -x * 0.1))
  const wheel: THREE.BufferGeometry[] = [
    part(rod(0.05, 1.6, 8), '#3b3530', 0, 0, 0, 0, 0, Math.PI / 2)
  ]
  for (const x of [-0.72, 0.72]) {
    wheel.push(
      part(
        new THREE.TorusGeometry(r - 0.12, 0.12, 9, 24),
        '#1d1c1b',
        x,
        0,
        0,
        0,
        Math.PI / 2,
        0,
        0.05
      )
    )
    wheel.push(part(rod(r - 0.17, 0.1, 14), '#b5452f', x, 0, 0, 0, 0, Math.PI / 2))
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      wheel.push(
        part(
          rod(0.022, 0.14, 5),
          '#d8d2c4',
          x,
          Math.cos(a) * 0.13,
          Math.sin(a) * 0.13,
          0,
          0,
          Math.PI / 2
        )
      )
    }
  }
  return {
    body: mergeGeometries(parts),
    wheels: mergeGeometries(wheel),
    radius: r,
    hitch: [4.5, 1.55],
    seat: [0.2, 1.05, 1.42],
    box: [1.05, 0.75, 1.8, -0.1]
  }
}

const shapes = new Map<CartKind, CartShape>()
export function cartShape(kind: CartKind) {
  let s = shapes.get(kind)
  if (!s) {
    s = kind === 'camel' ? camel() : bullock()
    shapes.set(kind, s)
  }
  return s
}

let paint: THREE.MeshStandardMaterial | null = null
export function cartMaterial() {
  if (!paint) {
    paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
    patch(paint, 'cart', { open: 'thing' })
  }
  return paint
}

const A = new THREE.Vector3()
const B = new THREE.Vector3()
const D = new THREE.Vector3()
const Q = new THREE.Quaternion()
const S = new THREE.Vector3()
const Y = new THREE.Vector3(0, 1, 0)
const MOST = 72

/** Every lead rope and rein in the city, drawn with one call. Call begin, add each rope, then end once a frame. */
export class Ropes {
  readonly mesh: THREE.InstancedMesh
  private n = 0

  constructor() {
    const m = new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 1 })
    patch(m, 'rope', { open: 'thing' })
    this.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), m, MOST)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
  }

  begin() {
    this.n = 0
  }

  /** A rope from a to b that hangs by sag metres in the middle. */
  add(a: THREE.Vector3, b: THREE.Vector3, sag: number, thick = 0.008) {
    const { x, y, z } = this.mesh.position
    const pieces = sag > 0.02 ? 6 : 1
    A.copy(a)
    for (let i = 1; i <= pieces && this.n < MOST; i++) {
      const t = i / pieces
      B.lerpVectors(a, b, t)
      B.y -= 4 * sag * t * (1 - t)
      D.copy(B).sub(A)
      const l = D.length()
      if (l < 1e-4) continue
      Q.setFromUnitVectors(Y, D.divideScalar(l))
      A.lerp(B, 0.5)
      A.x -= x
      A.y -= y
      A.z -= z
      this.mesh.setMatrixAt(this.n++, M.compose(A, Q, S.set(thick, l * 1.04, thick)))
      A.copy(B)
    }
  }

  end() {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
