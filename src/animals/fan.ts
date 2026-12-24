import * as THREE from 'three'
import { patch } from '../render/shared'
import type { Animal } from './animal'
import { PELVIS } from './rig'

const SPREAD = 3.5
const SIZE = 512

/** Paints the open train: rows of feathers that end in blue and gold eyes. x runs round the arc and y runs outwards. */
function plumage() {
  const c = document.createElement('canvas')
  c.width = SIZE * 2
  c.height = SIZE
  const x = c.getContext('2d') as CanvasRenderingContext2D
  // The arc is wider at the rim, so marks near the bottom are drawn wider to look round.
  const wide = (v: number) => 1 / Math.max(0.25, v)
  // A dark bed of down closes the gaps between the shafts.
  x.fillStyle = '#1f3a1c'
  x.fillRect(0, SIZE * 0.13, SIZE * 2, SIZE)
  const feather = (u: number, tip: number) => {
    const px = u * SIZE * 2
    const top = SIZE * (1 - tip)
    const w = 13 * wide(tip) * 0.8
    x.strokeStyle = '#7d8a3a'
    x.lineWidth = 2.2
    x.beginPath()
    x.moveTo(px, SIZE)
    x.lineTo(px, top)
    x.stroke()
    // Loose barbs down the shaft.
    for (let y = top + 14; y < SIZE; y += 5) {
      const k = 1 - (y - top) / (SIZE - top)
      x.strokeStyle = `rgba(${34 + k * 34}, ${66 + k * 34}, ${32 + k * 12}, .85)`
      x.lineWidth = 2
      x.beginPath()
      x.moveTo(px - w * (0.5 + k * 0.7), y - 9)
      x.lineTo(px, y)
      x.lineTo(px + w * (0.5 + k * 0.7), y - 9)
      x.stroke()
    }
    const eye = (r: number, dy: number, color: string) => {
      x.fillStyle = color
      x.beginPath()
      x.ellipse(px, top + 17 + dy, r * wide(tip), r * 1.15, 0, 0, Math.PI * 2)
      x.fill()
    }
    eye(17, 0, '#3f5c28')
    eye(13.5, 1, '#b08a2e')
    eye(10, 2, '#1d9a8f')
    eye(6, 3.5, '#122a78')
  }
  for (const [row, tip] of [0.52, 0.64, 0.76, 0.88, 0.99].entries()) {
    const n = 17 + row * 5
    for (let i = 0; i < n; i++) feather((i + (row % 2 ? 0.25 : 0.75)) / n, tip)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** A shallow dish of feathers, one metre from root to rim, that opens towards +z. */
function dish() {
  const [cols, rows] = [36, 5]
  const pos: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      const a = (c / cols - 0.5) * SPREAD
      const k = r / rows
      pos.push(
        Math.sin(a) * k,
        Math.cos(a) * k,
        0.24 * k * k - 0.1 * k + Math.sin(c * 1.7) * 0.012 * k
      )
      uv.push(c / cols, k)
      if (r === rows || c === cols) continue
      const i = r * (cols + 1) + c
      index.push(i, i + 1, i + cols + 1, i + 1, i + cols + 2, i + cols + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

const Q = new THREE.Quaternion()
const TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.22)

/** The open train of a peacock that dances. Only one or two show at a time, so each is a mesh of its own. */
export class Fan {
  readonly mesh: THREE.Mesh

  constructor() {
    const m = new THREE.MeshStandardMaterial({
      map: plumage(),
      color: 0xb9c2ae,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.5,
      metalness: 0.25
    })
    patch(m, 'fan')
    this.mesh = new THREE.Mesh(dish(), m)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.visible = false
  }

  /** Follows a dancing peacock, or hides when there is none. */
  update(a: Animal | null, time: number) {
    const open = a?.dance ?? 0
    this.mesh.visible = open > 0.02
    if (!a || open <= 0.02) return
    const t = a.joint('t0')
    a.anchor(PELVIS, [t.x, t.y - 0.02, t.z + 0.02], this.mesh.position, Q)
    this.mesh.quaternion.copy(Q).multiply(TILT)
    // It rattles its feathers in bursts.
    const rattle = Math.sin(time * 0.9) > 0.35 ? Math.sin(time * 70) * 0.012 : 0
    this.mesh.scale.set(1.45 * open * (0.98 + rattle), 1.45 * (0.35 + open * 0.65), 1.3)
  }
}
