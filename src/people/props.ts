import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patch } from '../render/shared'

/**
 * Things people carry and work with. Actions in ACTIONS put them in a hand by themselves, and Person.carry() hangs one
 * on a bone for as long as you like.
 *
 * broom   short grass broom            pan     chai saucepan with a long handle
 * glass   small glass of chai          ladle   long frying ladle
 * scale   hand balance with two pans   hammer  small hammer
 * phone   smartphone                   pot     brass water pot
 * basket  cane basket of vegetables    tray    steel tray with glasses of chai
 * stick   walking stick                paper   folded newspaper
 * bag     cloth shopping bag           cloth   piece of cloth being sewn
 * cuffs   handcuffs                    umbrella  black rain umbrella, open
 */
export type Prop =
  | 'broom'
  | 'pan'
  | 'glass'
  | 'ladle'
  | 'scale'
  | 'hammer'
  | 'phone'
  | 'pot'
  | 'basket'
  | 'tray'
  | 'stick'
  | 'paper'
  | 'bag'
  | 'cloth'
  | 'cuffs'
  | 'umbrella'

const C = new THREE.Color()
const M = new THREE.Matrix4()
const E = new THREE.Euler()
const P = new THREE.Vector3()
const Q = new THREE.Quaternion()
const S = new THREE.Vector3(1, 1, 1)

/** Paints a shape one colour and moves it into place. Angles are in radians. */
function part(
  g: THREE.BufferGeometry,
  colour: string,
  at: [number, number, number] = [0, 0, 0],
  turn: [number, number, number] = [0, 0, 0]
) {
  const flat = g.index ? g.toNonIndexed() : g
  flat.applyMatrix4(M.compose(P.set(...at), Q.setFromEuler(E.set(...turn)), S))
  C.set(colour)
  const n = flat.getAttribute('position').count
  const rgb = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) C.toArray(rgb, i * 3)
  flat.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
  flat.deleteAttribute('uv')
  return flat
}

const rod = (r: number, length: number, sides = 6, tip = r) =>
  new THREE.CylinderGeometry(r, tip, length, sides, 1)
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z)
/** A round vessel from a profile of [radius, height] pairs. */
const turned = (profile: [number, number][], sides = 10) =>
  new THREE.LatheGeometry(
    profile.map(p => new THREE.Vector2(p[0], p[1])),
    sides
  )

const STEEL = '#b9bcc0'
const BRASS = '#c79a3c'
const WOOD = '#6e4a2a'
const CHAI = '#a86a36'

const HALF = Math.PI / 2
/**
 * A tool that lies across the palm, such as a hammer. Build it with the grip at the origin, +z towards its far end
 * and +y as its top. The wrist drops when a fist holds something out, so the tool sits halfway between thumb and
 * knuckles.
 */
const across = (parts: THREE.BufferGeometry[]) => parts.map(g => g.rotateX(-Math.PI / 4))

/**
 * Each prop is built where a closed right hand holds it: the origin is the middle of the palm, +z runs along the
 * fingers, +y points to the thumb, and +x comes out of the palm. Things carried on the head stand on the origin.
 */
const BUILD: Record<Prop, () => THREE.BufferGeometry[]> = {
  broom: () =>
    across([
      part(rod(0.017, 0.3, 6), '#b89a4e', [0, 0, 0.05], [HALF, 0, 0]),
      part(rod(0.021, 0.03, 6), '#8c3b2a', [0, 0, 0.2], [HALF, 0, 0]),
      part(
        new THREE.ConeGeometry(0.13, 0.5, 9, 1, true).scale(1, 1, 0.3),
        '#c9b060',
        [0, 0, 0.45],
        [-HALF, 0, 0]
      ),
      part(
        new THREE.ConeGeometry(0.08, 0.46, 7, 1, true).scale(1, 1, 0.3),
        '#a88f48',
        [0, 0, 0.43],
        [-HALF, 0, 0]
      )
    ]),
  pan: () =>
    across([
      part(
        turned([
          [0, 0],
          [0.075, 0],
          [0.085, 0.09],
          [0.078, 0.09],
          [0.07, 0.012],
          [0, 0.012]
        ]),
        '#aeb1b4',
        [0, -0.05, 0.27]
      ),
      part(new THREE.CircleGeometry(0.074, 10), CHAI, [0, 0.015, 0.27], [-HALF, 0, 0]),
      part(box(0.022, 0.014, 0.24), '#2a2a2c', [0, 0.03, 0.08])
    ]),
  glass: () => [
    part(
      turned(
        [
          [0, 0],
          [0.022, 0],
          [0.03, 0.085],
          [0.026, 0.085],
          [0.02, 0.008],
          [0, 0.008]
        ],
        8
      ),
      '#d9e2e4',
      [0.01, -0.04, 0.01]
    ),
    part(new THREE.CircleGeometry(0.026, 8), CHAI, [0.01, 0.03, 0.01], [-HALF, 0, 0])
  ],
  ladle: () =>
    across([
      part(rod(0.007, 0.56, 5), STEEL, [0, 0, 0.2], [HALF, 0, 0]),
      part(rod(0.014, 0.13, 6), WOOD, [0, 0, -0.02], [HALF, 0, 0]),
      part(rod(0.07, 0.008, 10), STEEL, [0, -0.02, 0.5], [0.3, 0, 0])
    ]),
  scale: () => {
    const parts = [
      part(rod(0.005, 0.07, 5), BRASS, [0, -0.03, 0]),
      part(box(0.44, 0.012, 0.012), BRASS, [0, -0.07, 0])
    ]
    for (const x of [-0.21, 0.21]) {
      for (const a of [0, 2.1, 4.2])
        parts.push(
          part(
            rod(0.0025, 0.3, 3),
            '#3a3a3a',
            [x + Math.cos(a) * 0.035, -0.215, Math.sin(a) * 0.035],
            [Math.sin(a) * 0.23, 0, -Math.cos(a) * 0.23]
          )
        )
      parts.push(
        part(
          turned([
            [0, 0],
            [0.06, 0.004],
            [0.075, 0.02]
          ]),
          BRASS,
          [x, -0.375, 0]
        )
      )
    }
    parts.push(part(new THREE.SphereGeometry(0.035, 6, 4), '#7a8f3a', [0.21, -0.345, 0]))
    parts.push(part(rod(0.022, 0.03, 6), '#55575a', [-0.21, -0.355, 0]))
    return parts
  },
  hammer: () =>
    across([
      part(rod(0.013, 0.27, 6), WOOD, [0, 0, 0.08], [HALF, 0, 0]),
      part(box(0.035, 0.09, 0.035), '#4d4f52', [0, 0, 0.21])
    ]),
  phone: () => [
    part(box(0.009, 0.072, 0.15), '#16171a', [0.012, 0.005, 0.03]),
    part(box(0.002, 0.064, 0.136), '#39516b', [0.0175, 0.005, 0.03])
  ],
  pot: () => [
    part(
      turned(
        [
          [0, 0],
          [0.07, 0.005],
          [0.14, 0.07],
          [0.155, 0.14],
          [0.13, 0.215],
          [0.075, 0.25],
          [0.07, 0.275],
          [0.095, 0.295]
        ],
        12
      ),
      BRASS
    ),
    part(new THREE.TorusGeometry(0.075, 0.022, 5, 10), '#b8472e', [0, 0, 0], [HALF, 0, 0])
  ],
  basket: () => {
    const parts = [
      part(
        turned(
          [
            [0, 0],
            [0.14, 0],
            [0.23, 0.11],
            [0.215, 0.11],
            [0.13, 0.015],
            [0, 0.015]
          ],
          12
        ),
        '#a9834a'
      ),
      part(new THREE.CircleGeometry(0.2, 12), '#55702c', [0, 0.085, 0], [-HALF, 0, 0])
    ]
    const heap = ['#b7281e', '#6f8f2e', '#d9c9a4', '#7a2f6b', '#c4551d']
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4
      const r = 0.035 + (i % 4) * 0.04
      parts.push(
        part(new THREE.SphereGeometry(0.042, 6, 4), heap[i % heap.length], [
          Math.cos(a) * r,
          0.105 + (i % 2) * 0.012,
          Math.sin(a) * r
        ])
      )
    }
    return parts
  },
  tray: () => {
    const parts = [
      part(
        turned(
          [
            [0, 0],
            [0.17, 0],
            [0.185, 0.02],
            [0.175, 0.02],
            [0.165, 0.006],
            [0, 0.006]
          ],
          14
        ),
        STEEL
      )
    ]
    for (let i = 0; i < 5; i++) {
      const a = i * 1.256
      const at: [number, number, number] = [Math.cos(a) * 0.09, 0.006, Math.sin(a) * 0.09]
      parts.push(part(rod(0.026, 0.075, 7, 0.02), '#d9e2e4', [at[0], 0.044, at[2]]))
      parts.push(
        part(new THREE.CircleGeometry(0.024, 7), CHAI, [at[0], 0.083, at[2]], [-HALF, 0, 0])
      )
    }
    return parts
  },
  stick: () => [
    part(rod(0.013, 0.92, 6, 0.01), '#5a3d22', [0, -0.4, 0]),
    part(rod(0.016, 0.11, 6), '#4a3019', [0, 0.06, 0.03], [1.1, 0, 0])
  ],
  // Held upright in the fist: the shaft runs up past the shoulder to a canopy over the head.
  umbrella: () => [
    part(rod(0.006, 0.86, 6), '#2a2a2e', [0, 0.38, 0]),
    part(rod(0.013, 0.11, 6), '#4a3019', [0, -0.02, 0]),
    // A shallow dome of eight panels, with the ferrule on top.
    part(new THREE.SphereGeometry(0.725, 8, 3, 0, Math.PI * 2, 0, 0.761), '#1b1b20', [0, 0.085, 0]),
    part(rod(0.007, 0.05, 5, 0.004), '#2a2a2e', [0, 0.835, 0], [Math.PI, 0, 0])
  ],
  paper: () => [
    part(box(0.004, 0.3, 0.2), '#d8d4c6', [0.012, 0.06, 0.02]),
    part(box(0.005, 0.26, 0.07), '#8d8a80', [0.012, 0.06, -0.02]),
    part(box(0.005, 0.04, 0.16), '#4a4844', [0.012, 0.17, 0.02])
  ],
  bag: () => [
    part(box(0.1, 0.27, 0.3), '#c9a24b', [0, -0.3, 0]),
    part(box(0.102, 0.05, 0.302), '#8c2f24', [0, -0.3, 0]),
    part(rod(0.006, 0.17, 4), '#8c2f24', [0, -0.085, 0.07], [-0.35, 0, 0]),
    part(rod(0.006, 0.17, 4), '#8c2f24', [0, -0.085, -0.07], [0.35, 0, 0])
  ],
  cloth: () => [
    part(box(0.004, 0.24, 0.3), '#b5283c', [0.01, -0.1, 0.02], [0, 0, 0.25]),
    part(box(0.005, 0.03, 0.3), '#d9b23c', [0.036, -0.2, 0.02], [0, 0, 0.25])
  ],
  cuffs: () => [
    part(new THREE.TorusGeometry(0.036, 0.006, 4, 10), STEEL, [0, 0, -0.045], [0, HALF, 0]),
    part(new THREE.TorusGeometry(0.036, 0.006, 4, 10), STEEL, [0, 0, 0.045], [0, HALF, 0]),
    part(rod(0.004, 0.03, 4), STEEL, [0, 0, 0], [HALF, 0, 0])
  ]
}

const shapes = new Map<Prop, THREE.BufferGeometry>()
let material: THREE.MeshStandardMaterial | undefined

/** A new model of a prop. Every copy shares one shape and one material. */
export function makeProp(name: Prop) {
  let g = shapes.get(name)
  if (!g) {
    g = mergeGeometries(BUILD[name]())
    g.computeVertexNormals()
    shapes.set(name, g)
  }
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.08,
      side: THREE.DoubleSide
    })
    patch(material, 'prop', { fill: true, open: 'body' })
  }
  const m = new THREE.Mesh(g, material)
  m.name = name
  m.castShadow = true
  return m
}
