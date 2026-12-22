import * as THREE from 'three'
import { patch } from '../render/shared'
import { type Sex, unpack } from './clips'

export type LookId = string

/** What the bake says about one look. */
export interface LookInfo {
  sex: Sex
  /** Areas this look belongs to. An empty list keeps it out of random crowds. */
  areas: string[]
  /** Children only walk. They ignore violence. */
  child?: boolean
  /** Wears a skirt, robe, or dhoti that hangs from panel bones. */
  skirt?: boolean
  normal?: boolean
  /** Colour choices per person. Each entry maps a slot to a new colour. */
  variants?: Partial<Record<Slot, string>>[]
  /** Painted colour of each slot. */
  base?: Partial<Record<Slot, string>>
  gait?: string
  idle?: string
  size?: number
}
type Slot = 'a' | 'b' | 'c'

const ROOT = '/people/'

/**
 * Matrix that repaints cloth. It turns the painted colour into the wanted one.
 * White threads and black shadows stay as they are, so prints keep their pattern.
 */
export function recolour(out: THREE.Matrix3, from?: string, to?: string) {
  if (!from || !to) return out.identity()
  const a = new THREE.Color(from)
  const b = new THREE.Color(to)
  const spread = Math.max(a.r, a.g, a.b) - Math.min(a.r, a.g, a.b)
  // A greyish cloth has no hue to turn, so scale its channels instead.
  if (spread < 0.12) return out.set(b.r / a.r, 0, 0, 0, b.g / a.g, 0, 0, 0, b.b / a.b)
  const basis = (c: THREE.Color) => {
    const n = new THREE.Vector3(1, 1, 1).cross(new THREE.Vector3(c.r, c.g, c.b))
    if (n.lengthSq() < 1e-4) n.set(1, -1, 0).multiplyScalar(0.05)
    return new THREE.Matrix3(1, c.r, n.x, 1, c.g, n.y, 1, c.b, n.z)
  }
  return out.copy(basis(b)).multiply(basis(a).invert())
}

/** Shared geometry and textures of one look. Persons with the same look and colours share a material too. */
export class Look {
  /** From the closest detail level to the farthest. */
  readonly lods: THREE.BufferGeometry[] = []
  height = 1.7
  private map: THREE.Texture | null = null
  private mask: THREE.Texture | null = null
  private normal: THREE.Texture | null = null
  private readonly materials = new Map<number, THREE.MeshStandardMaterial>()
  private loading: Promise<void> | null = null
  ready = false

  constructor(
    readonly id: LookId,
    readonly info: LookInfo
  ) {}

  load() {
    this.loading ??= this.fetch()
    return this.loading
  }

  private async fetch() {
    const textures = new THREE.TextureLoader().setPath(ROOT)
    const [res, map, mask, normal] = await Promise.all([
      fetch(`${ROOT}${this.id}.bin`),
      textures.loadAsync(`${this.id}.webp`),
      textures.loadAsync(`${this.id}.mask.webp`),
      this.info.normal ? textures.loadAsync(`${this.id}.normal.webp`) : null
    ])
    if (!res.ok)
      throw new Error(
        `Loading the ${this.id} model failed with status ${res.status}, so this person stays hidden.`
      )
    const { meta, array } = unpack<{ lods: number[]; height: number }>(await res.arrayBuffer())
    this.height = meta.height
    for (const t of [map, mask, normal]) if (t) t.flipY = false
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    this.map = map
    this.mask = mask
    this.normal = normal
    const pos = new THREE.BufferAttribute(array('pos') as Int16Array, 4)
    const surface = new THREE.InterleavedBuffer(array('nrm') as Int8Array, 4)
    const uv = new THREE.BufferAttribute(array('uv') as Uint16Array, 2, true)
    const si = new THREE.BufferAttribute(array('si') as Uint8Array, 4)
    const sw = new THREE.BufferAttribute(array('sw') as Uint8Array, 4, true)
    const index = array('index') as Uint16Array
    let at = 0
    for (const n of meta.lods) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', pos)
      g.setAttribute('normal', new THREE.InterleavedBufferAttribute(surface, 3, 0, true))
      g.setAttribute('ao', new THREE.InterleavedBufferAttribute(surface, 1, 3, true))
      g.setAttribute('uv', uv)
      g.setAttribute('skinIndex', si)
      g.setAttribute('skinWeight', sw)
      g.setIndex(new THREE.BufferAttribute(index.subarray(at, at + n), 1))
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3)
      this.lods.unshift(g)
      at += n
    }
    this.ready = true
  }

  get variants() {
    return this.info.variants?.length ?? 1
  }

  /** The material for one colour choice. tone shifts skin a little between 0 and 1. */
  material(variant: number, tone: number) {
    const key = variant * 4 + Math.min(3, Math.floor(tone * 4))
    let m = this.materials.get(key)
    if (m) return m
    m = new THREE.MeshStandardMaterial({
      map: this.map,
      normalMap: this.normal,
      alphaTest: 0.5,
      roughness: 0.82,
      side: THREE.DoubleSide
    })
    const pick = this.info.variants?.[variant] ?? {}
    const base = this.info.base ?? {}
    const slot = (s: Slot) => ({ value: recolour(new THREE.Matrix3(), base[s], pick[s]) })
    const light = this.info.variants ? 0.86 + 0.09 * (key & 3) : 1
    patch(m, `person${this.normal ? 'N' : ''}`, {
      uniforms: {
        tMask: { value: this.mask },
        uSlotA: slot('a'),
        uSlotB: slot('b'),
        uSlotC: slot('c'),
        uRest: { value: light }
      },
      vertexHead: 'attribute float ao;\nvarying float vAo;',
      vertex: 'vAo = ao;',
      fragmentHead: `varying float vAo; float personSkin;
        uniform sampler2D tMask; uniform mat3 uSlotA; uniform mat3 uSlotB; uniform mat3 uSlotC; uniform float uRest;`,
      map: `
        vec4 texel = texture2D(map, vMapUv);
        vec3 slots = texture2D(tMask, vMapUv).rgb;
        float bare = 1.0 - clamp(slots.r + slots.g + slots.b, 0.0, 1.0);
        texel.rgb = max(vec3(0.0), texel.rgb * bare * uRest + uSlotA * texel.rgb * slots.r + uSlotB * texel.rgb * slots.g + uSlotC * texel.rgb * slots.b);
        texel.rgb *= mix(0.42, 1.0, smoothstep(0.1, 0.95, vAo));
        // Sunlit cotton is about 60 percent reflective. Brighter paint would burn out in the bloom pass.
        texel.rgb *= mix(1.0, 0.66, smoothstep(0.3, 0.85, dot(texel.rgb, vec3(0.3, 0.59, 0.11))));
        diffuseColor *= texel;`
    })
    this.materials.set(key, m)
    return m
  }

  dispose() {
    for (const g of this.lods) g.dispose()
    for (const m of this.materials.values()) m.dispose()
    for (const t of [this.map, this.mask, this.normal]) t?.dispose()
  }
}
