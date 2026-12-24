import type * as THREE from 'three'
import type { Model } from './models'

/** Joints of the digger's arms as height and place along its length: front loader, its bucket, rear boom, and the rear arm on it. */
export const JOINTS = {
  loader: [0, 1.62, 0.42],
  scoop: [0, 0.2, 2.6],
  boom: [0, 0.54, -2.33],
  dipper: [0, 2.83, -2.6]
} as const
/** Where the lip of the front bucket is when the loader is raised so far, from 0 to 1, in the digger's own space. */
export function lip(front: number, out: THREE.Vector3) {
  const a = front * 1.05
  const [, ly, lz] = JOINTS.loader
  const [dy, dz] = [JOINTS.scoop[1] - ly, JOINTS.scoop[2] - lz]
  return out.set(
    0,
    ly + dy * Math.cos(a) + dz * Math.sin(a),
    lz + dz * Math.cos(a) - dy * Math.sin(a) + 0.7
  )
}
type Arm = keyof typeof JOINTS
const ARMS = Object.keys(JOINTS) as Arm[]

/** Which arm a piece of the model belongs to, from its box. Null is the body. */
function armOf(lo: number[], hi: number[]): Arm | null {
  const wide = Math.max(-lo[0], hi[0])
  if (lo[2] > 2.6 || (lo[2] > 2.12 && lo[1] > 0.4 && hi[2] > 2.4)) return 'scoop'
  if (hi[2] > 1.9) return 'loader'
  if (hi[2] > 0.4 && lo[2] > 0.1 && lo[1] > 0.95 && lo[0] * hi[0] > 0 && wide > 0.36 && wide < 0.6)
    return 'loader'
  if (hi[2] > -1.8 || lo[2] > -2.2 || wide > 0.45) return null
  if (lo[2] < -2.7) return 'dipper'
  // The post that the boom turns on stays with the body.
  return hi[1] < 1.35 && lo[2] > -2.4 ? null : 'boom'
}

/** Frees the arms of the digger, which came welded to its body, by the separate pieces it is made of. */
export function freeArms(m: Pick<Model, 'parts' | 'lods'>) {
  const at = m.parts.findIndex(p => p.name.startsWith('wheel'))
  for (const [level, l] of m.lods.entries()) {
    const surf = l.geometry.attributes.surf.array as Uint8Array
    for (let i = 3; i < surf.length; i += 4) if (surf[i] >= at) surf[i] += ARMS.length
    // From far away the arms stay still.
    if (level > 1) continue
    const pos = l.geometry.attributes.position.array
    const index = l.geometry.index?.array ?? []
    const root = Int32Array.from({ length: pos.length / 3 }, (_, i) => i)
    const find = (i: number) => {
      while (root[i] !== i) {
        root[i] = root[root[i]]
        i = root[i]
      }
      return i
    }
    // Corners at one spot belong together, whatever their paint or direction.
    const spots = new Map<string, number>()
    for (let i = 0; i < root.length; i++) {
      const k = [0, 1, 2].map(a => Math.round(pos[i * 3 + a] * 1000)).join()
      const first = spots.get(k)
      if (first === undefined) spots.set(k, i)
      else root[find(i)] = find(first)
    }
    for (let t = 0; t < index.length; t += 3)
      for (const k of [1, 2]) root[find(index[t + k])] = find(index[t])
    const boxes = new Map<number, { lo: number[]; hi: number[] }>()
    for (let i = 0; i < root.length; i++) {
      const r = find(i)
      let b = boxes.get(r)
      if (!b) {
        b = { lo: [9, 9, 9], hi: [-9, -9, -9] }
        boxes.set(r, b)
      }
      for (let a = 0; a < 3; a++) {
        b.lo[a] = Math.min(b.lo[a], pos[i * 3 + a])
        b.hi[a] = Math.max(b.hi[a], pos[i * 3 + a])
      }
    }
    for (let i = 0; i < root.length; i++) {
      const b = boxes.get(find(i))
      const arm = b && surf[i * 4 + 3] === 0 ? armOf(b.lo, b.hi) : null
      if (arm) surf[i * 4 + 3] = at + ARMS.indexOf(arm)
    }
  }
  m.parts.splice(
    at,
    0,
    ...ARMS.map(name => ({
      name,
      pivot: [...JOINTS[name]] as [number, number, number],
      box: [0, 0, 0, 0, 0, 0] as [number, number, number, number, number, number]
    }))
  )
}
