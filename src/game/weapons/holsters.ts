import * as THREE from 'three'
import type { Person } from '../../people'
import { type Carried, isHuge, spec, type WeaponId } from './data'
import { Kit, weaponMaterial } from './kit'
import { weaponModel } from './models'

/** Places along the body, with +x to the left, y up, and z ahead. */
const SPOTS = {
  /** Muzzle up behind the left shoulder. */
  back: { bone: 'spine', at: [0.03, -0.02, -0.165], z: [0.5, 0.86, -0.06], x: [0, 0.07, -1] },
  tube: { bone: 'spine', at: [-0.02, 0.02, -0.2], z: [0.5, 0.86, -0.06], x: [0, 0.07, -1] },
  hip: { bone: 'hips', at: [-0.185, 0.02, 0.01], z: [0.04, -1, 0.1], x: [1, 0.04, 0] },
  /** Nearly level behind the left hip and turned outwards, so the leg never swings through a long blade. */
  belt: { bone: 'hips', at: [0.21, 0.07, 0.06], z: [0.22, 0.1, -0.97], x: [0.97, 0, 0.21] }
} as const
type Spot = keyof typeof SPOTS

const X = new THREE.Vector3()
const Y = new THREE.Vector3()
const Z = new THREE.Vector3()

const spotOf = (id: WeaponId): Spot | null => {
  const c = spec(id).class
  if (c === 'handgun') return 'hip'
  if (id === 'talwar' || id === 'khukri') return 'belt'
  if (c === 'thrown' || id === 'fists' || isHuge(id)) return null
  return c === 'heavy' ? 'tube' : 'back'
}

/** Shows a rifle on the back, a pistol in a leather holster, and a blade on the belt. */
export class Holsters {
  private readonly shown = new Map<Spot, { key: string; o: THREE.Object3D; person: Person }>()
  private leather: THREE.Mesh | null = null

  dress(
    p: Person,
    current: WeaponId,
    ammo: Record<WeaponId, Carried>,
    last: Map<string, WeaponId>,
    seated: boolean
  ) {
    const want = new Map<Spot, WeaponId>()
    // The weapon you used last in a slot hangs there. One slot shows one weapon.
    for (const id of [...last.values()].reverse()) {
      const s = spotOf(id)
      if (!s || id === current || !ammo[id].owned || seated) continue
      const slot = s === 'tube' ? 'back' : s
      // The minigun's box takes up the whole back.
      if (slot === 'back' && isHuge(current)) continue
      if (!want.has(slot)) want.set(slot, id)
    }
    for (const slot of ['back', 'hip', 'belt'] as const) {
      const id = want.get(slot)
      const old = this.shown.get(slot)
      const key = id && id !== 'fists' ? `${id}|${ammo[id].fitted}|${ammo[id].paint}` : ''
      if (old?.key === key && old.person === p) continue
      old?.o.removeFromParent()
      this.shown.delete(slot)
      if (!id || id === 'fists') continue
      const { fitted, paint } = ammo[id]
      const o = weaponModel(id, fitted, paint, true)
      const place = SPOTS[spotOf(id) ?? 'back']
      Z.fromArray(place.z).normalize()
      X.fromArray(place.x)
      Y.crossVectors(Z, X).normalize()
      X.crossVectors(Y, Z)
      o.matrixAutoUpdate = false
      o.matrix.makeBasis(X, Y, Z).setPosition(place.at[0], place.at[1], place.at[2])
      p.bone(place.bone).add(o)
      if (slot === 'hip') o.add(this.pouch())
      this.shown.set(slot, { key, o, person: p })
    }
  }

  /** A leather sleeve over the barrel. */
  private pouch() {
    if (this.leather) return this.leather
    const k = new Kit('plain')
    k.curve(
      'leather',
      0.04,
      [
        [-0.035, 0.074],
        [0.02, 0.08],
        [0.13, 0.076],
        [0.185, 0.07],
        [0.19, 0.038],
        [0.12, 0.022],
        [0.04, 0.004],
        [-0.01, 0.012]
      ],
      0.012
    )
    k.side(
      'leather',
      0.006,
      [
        [-0.05, 0.03],
        [-0.05, 0.075],
        [0.03, 0.075],
        [0.03, 0.03]
      ],
      0.002,
      0.02
    )
    const g = k.build(true).get('body')?.geometry
    this.leather = new THREE.Mesh(g, weaponMaterial())
    this.leather.castShadow = true
    return this.leather
  }
}
