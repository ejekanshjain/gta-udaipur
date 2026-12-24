import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patch } from '../../render/shared'

type V3 = [x: number, y: number, z: number]
interface Part {
  g: THREE.BufferGeometry
  color: string
  at?: V3
  turn?: V3
  scale?: V3
}

const tube = (r: number, h: number, top = r, n = 7) => new THREE.CylinderGeometry(top, r, h, n)
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z)
const ball = (r: number) => new THREE.SphereGeometry(r, 9, 6)

/** One painted object from simple parts. y is up and z points ahead of whoever carries it. */
const build = (parts: Part[]) => {
  const e = new THREE.Euler()
  const q = new THREE.Quaternion()
  const m = new THREE.Matrix4()
  return mergeGeometries(
    parts.map(p => {
      const g = p.g.index ? p.g.toNonIndexed() : p.g
      g.applyMatrix4(
        m.compose(
          new THREE.Vector3(...(p.at ?? [0, 0, 0])),
          q.setFromEuler(e.set(...(p.turn ?? [0, 0, 0]))),
          new THREE.Vector3(...(p.scale ?? [1, 1, 1]))
        )
      )
      const c = new THREE.Color(p.color)
      const n = g.attributes.position.count
      const rgb = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) c.toArray(rgb, i * 3)
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
      g.deleteAttribute('uv')
      return g
    })
  )
}

/** An umbrella canopy: eight straight panels, some of them faded. */
const canopy = (r: number, h: number, colors: string[]) =>
  Array.from({ length: 8 }, (_, i) => {
    const [a, b] = [(i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2]
    const g = new THREE.BufferGeometry()
    const p = [0, h, 0, Math.sin(a) * r, 0, Math.cos(a) * r, Math.sin(b) * r, 0, Math.cos(b) * r]
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2))
    g.computeVertexNormals()
    return { g, color: colors[i % colors.length] }
  })

const MAKE = {
  broom: () => [
    { g: tube(0.012, 0.9), color: '#b48a4a', at: [0, 0.2, 0.05] },
    { g: tube(0.09, 0.45, 0.02, 9), color: '#cdb068', at: [0, -0.42, 0.05] }
  ],
  can: () => [
    { g: tube(0.17, 0.42, 0.17, 12), color: '#c9ced2', at: [0, 0.21, 0] },
    { g: tube(0.17, 0.1, 0.09, 12), color: '#b9bfc4', at: [0, 0.47, 0] },
    { g: tube(0.1, 0.06, 0.1, 12), color: '#dfe3e6', at: [0, 0.55, 0] }
  ],
  stool: () => [
    { g: box(0.36, 0.05, 0.36), color: '#2f6f9f', at: [0, 0.42, 0] },
    ...[-1, 1].flatMap(x =>
      [-1, 1].map(z => ({
        g: box(0.05, 0.42, 0.05),
        color: '#28608a',
        at: [x * 0.14, 0.2, z * 0.14] as V3
      }))
    )
  ],
  crate: () => [
    { g: box(0.62, 0.42, 0.62), color: '#8a6238', at: [0, 0.21, 0] },
    { g: box(0.7, 0.03, 0.7), color: '#a87c4a', at: [0, 0.44, 0] },
    ...[0, 1, 2, 3, 4, 5].map(i => ({
      g: box(0.06, 0.004, 0.09),
      color: i % 2 ? '#f4efe2' : '#c23b34',
      at: [Math.sin(i * 2.1) * 0.2, 0.46, Math.cos(i * 1.7) * 0.2] as V3,
      turn: [0, i, 0] as V3
    }))
  ],
  glass: () => [{ g: tube(0.026, 0.08, 0.032, 8), color: '#b5713a', at: [0.02, 0.02, 0.05] }],
  bat: () => [
    { g: tube(0.017, 0.3), color: '#2b2b30', turn: [Math.PI / 2, 0, 0], at: [0, 0, 0.05] },
    { g: box(0.1, 0.045, 0.56), color: '#d9b97c', at: [0, 0, 0.46] }
  ],
  ball: () => [{ g: ball(0.036), color: '#c8d63a' }],
  stumps: () => [
    { g: box(0.4, 0.3, 0.3), color: '#a3522f', at: [0, 0.15, 0] },
    { g: box(0.36, 0.3, 0.26), color: '#96492a', at: [0.01, 0.45, 0] }
  ],
  dhol: () => [
    {
      g: tube(0.19, 0.5, 0.19, 12),
      color: '#9c3a22',
      turn: [0, 0, Math.PI / 2],
      at: [0, 0.12, 0.34]
    },
    {
      g: tube(0.2, 0.04, 0.2, 12),
      color: '#efe6d2',
      turn: [0, 0, Math.PI / 2],
      at: [0.27, 0.12, 0.34]
    },
    {
      g: tube(0.2, 0.04, 0.2, 12),
      color: '#efe6d2',
      turn: [0, 0, Math.PI / 2],
      at: [-0.27, 0.12, 0.34]
    },
    {
      g: tube(0.195, 0.05, 0.195, 12),
      color: '#e8b23a',
      turn: [0, 0, Math.PI / 2],
      at: [0, 0.12, 0.34]
    }
  ],
  trumpet: () => [
    {
      g: tube(0.012, 0.42),
      color: '#d8a63a',
      turn: [Math.PI / 2 - 0.12, 0, 0],
      at: [0, -0.02, 0.36]
    },
    {
      g: tube(0.09, 0.16, 0.014, 10),
      color: '#e8bc50',
      turn: [-Math.PI / 2 - 0.12, 0, 0],
      at: [0, 0.04, 0.62]
    },
    { g: box(0.03, 0.09, 0.14), color: '#c8962e', at: [0, -0.02, 0.34] }
  ],
  /** Light frames that people carry on the head beside a wedding. */
  lights: () => [
    { g: tube(0.1, 0.08, 0.13, 8), color: '#7a2438', at: [0, 0.2, 0] },
    { g: tube(0.018, 0.7), color: '#c9a23c', at: [0, 0.55, 0] }
  ],
  parasol: () => [
    { g: tube(0.014, 1.1), color: '#c9a23c', at: [0.3, 0.1, 0.05] },
    ...canopy(0.75, 0.26, ['#c2183a', '#e8b23a']).map(p => ({ ...p, at: [0.3, 0.6, 0.05] as V3 }))
  ],
  umbrella: () => [
    { g: tube(0.009, 0.85), color: '#3a3a40', at: [-0.12, 0.05, 0.2] },
    ...canopy(0.58, 0.2, ['#1d1f26', '#23262e']).map(p => ({ ...p, at: [-0.12, 0.44, 0.2] as V3 }))
  ],
  umbrellaRed: () => [
    { g: tube(0.009, 0.85), color: '#5a4a3a', at: [-0.12, 0.05, 0.2] },
    ...canopy(0.58, 0.2, ['#b8243a', '#e2d3b0']).map(p => ({ ...p, at: [-0.12, 0.44, 0.2] as V3 }))
  ],
  flag: () => [
    { g: tube(0.011, 1.5), color: '#b48a4a', turn: [Math.PI / 2, 0, 0], at: [0, 0, 0.55] },
    { g: box(0.012, 0.42, 0.3), color: '#1c8a86', at: [0, 0.2, 1.14] },
    { g: box(0.013, 0.42, 0.3), color: '#f2b52c', at: [0, 0.2, 0.84] }
  ],
  guideFlag: () => [
    { g: tube(0.009, 0.75), color: '#d9d9d9', turn: [Math.PI / 2, 0, 0], at: [0, 0, 0.32] },
    { g: box(0.01, 0.2, 0.3), color: '#e2483a', at: [0, 0.11, 0.56] }
  ],
  mic: () => [
    { g: tube(0.016, 0.17), color: '#26262a', turn: [Math.PI / 2, 0, 0], at: [0, 0, 0.05] },
    { g: ball(0.032), color: '#8a8d92', at: [0, 0, 0.15] }
  ],
  camera: () => [
    { g: box(0.13, 0.085, 0.06), color: '#1d1e21', at: [0, -0.1, 0.17] },
    {
      g: tube(0.032, 0.07, 0.034, 10),
      color: '#2b2c30',
      turn: [Math.PI / 2, 0, 0],
      at: [0, -0.1, 0.23]
    }
  ],
  bucket: () => [{ g: tube(0.11, 0.24, 0.14, 10), color: '#2a6fb0', at: [0, -0.2, 0.02] }],
  purse: () => [
    { g: box(0.24, 0.17, 0.08), color: '#8e2a4a', at: [0, -0.13, 0.02] },
    { g: tube(0.006, 0.2), color: '#6a1c36', at: [0, 0, 0.02] }
  ],
  /** The painted wooden goddess that women carry on their heads at Gangaur. */
  idol: () => [
    { g: tube(0.14, 0.06, 0.14, 10), color: '#c9a23c', at: [0, 0.2, 0] },
    { g: tube(0.16, 0.42, 0.07, 10), color: '#c2183a', at: [0, 0.44, 0] },
    { g: tube(0.075, 0.16, 0.075, 8), color: '#e8b23a', at: [0, 0.7, 0] },
    { g: ball(0.075), color: '#c98d62', at: [0, 0.84, 0] },
    { g: tube(0.09, 0.09, 0.03, 8), color: '#e8b23a', at: [0, 0.94, 0] }
  ],
  bin: () => [
    { g: box(0.9, 0.7, 0.6), color: '#3f5a45', at: [0, 0.35, 0] },
    { g: box(0.7, 0.2, 0.45), color: '#6b5a44', at: [0, 0.75, 0] }
  ],
  clothRed: () => [
    {
      g: tube(0.105, 0.045, 0.1, 12),
      color: '#b3202c',
      at: [0, 0.115, 0.005],
      scale: [0.98, 1, 1.16]
    }
  ],
  clothBlue: () => [
    {
      g: tube(0.105, 0.045, 0.1, 12),
      color: '#1f4fa0',
      at: [0, 0.115, 0.005],
      scale: [0.98, 1, 1.16]
    }
  ],
  lathi: () => [
    { g: tube(0.016, 1.3), color: '#a8803f', turn: [Math.PI / 2, 0, 0], at: [0, 0, 0.35] }
  ],
  lamp: () => [
    { g: tube(0.03, 0.12, 0.012), color: '#d8a63a', at: [0, -0.04, 0.05] },
    { g: tube(0.05, 0.03, 0.11, 10), color: '#e8bc50', at: [0, 0.04, 0.05] }
  ],
  chair: () => [
    { g: box(0.42, 0.04, 0.42), color: '#d9d5cc', at: [0, 0.43, 0] },
    { g: box(0.42, 0.45, 0.04), color: '#d9d5cc', at: [0, 0.68, -0.2] },
    ...[-1, 1].flatMap(x =>
      [-1, 1].map(z => ({
        g: box(0.04, 0.43, 0.04),
        color: '#c4c0b6',
        at: [x * 0.18, 0.21, z * 0.18] as V3
      }))
    )
  ]
} satisfies Record<string, () => Part[]>
export type PropKind = keyof typeof MAKE

/** Parts of some props that shine by themselves. */
const SHINE: Partial<Record<PropKind, () => Part[]>> = {
  lights: () => [
    ...[0.62, 0.78, 0.94].flatMap((y, k) =>
      [-2, -1, 0, 1, 2].map(i => ({
        g: ball(0.034),
        color: ['#ffd890', '#ff9ab8', '#bfe8ff'][k],
        at: [i * (0.13 - k * 0.025), y, 0] as V3
      }))
    )
  ],
  lamp: () =>
    [0, 1, 2, 3, 4].map(i => ({
      g: new THREE.ConeGeometry(0.024, 0.1, 5),
      color: '#ffd27a',
      at: [Math.sin(i * 1.26) * 0.075, 0.11, 0.05 + Math.cos(i * 1.26) * 0.075] as V3
    }))
}

let paint: THREE.MeshStandardMaterial | null = null
let glow: THREE.MeshBasicMaterial | null = null
const shapes = new Map<string, THREE.BufferGeometry>()

const shape = (key: string, parts: () => Part[]) => {
  let g = shapes.get(key)
  if (!g) {
    g = build(parts())
    g.computeBoundingSphere()
    shapes.set(key, g)
  }
  return g
}

/** A prop to put on the ground or hang on someone. Copies share their shape and paint, so many cost little. */
export function prop(k: PropKind): THREE.Object3D {
  if (!paint) {
    paint = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.75,
      side: THREE.DoubleSide
    })
    patch(paint, 'street-prop')
  }
  const m = new THREE.Mesh(shape(k, MAKE[k]), paint)
  m.receiveShadow = true
  const shine = SHINE[k]
  if (shine) {
    glow ??= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    m.add(new THREE.Mesh(shape(`${k}*`, shine), glow))
  }
  return m
}
