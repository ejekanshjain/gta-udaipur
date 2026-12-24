import * as THREE from 'three'
import { patch } from '../render/shared'
import { type Sex, unpack } from './clips'
import { BONE, PARENT } from './skeleton'
import { growStrands, refine, STEPS } from './strands'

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
  /** Iris colour. */
  eyes?: string
  gait?: string
  idle?: string
  size?: number
  /** A set of turbans, glasses, and jewellery instead of a person. See gear.ts. */
  gear?: boolean
}
type Slot = 'a' | 'b' | 'c'

const ROOT = '/people/'

/** Henna drawn from the wrist outwards in the bind pose: fingertips and a sun, a vine, or a bridal pattern up the forearm. */
const MEHNDI = /* glsl */ `
  varying vec3 vBind; uniform float uMehndi;
  float ink(float d, float w) { return 1.0 - smoothstep(w, w + 0.0009 + fwidth(d), abs(d)); }
  float mehndi(vec3 b) {
    vec3 p = vec3(-abs(b.x), b.y, b.z) - vec3(-0.5244, 1.063, 0.0306), along = vec3(-0.689, -0.611, 0.389);
    float t = dot(p, along);
    if (t < -0.12 || length(p) > 0.24) return 0.0;
    vec3 side = normalize(cross(along, vec3(0.0, 1.0, 0.0)));
    float u = dot(p, side), r = length(vec2(t - 0.068, u)), a = atan(u, t - 0.068), k = 0.0;
    k = max(k, smoothstep(0.137, 0.139, t));
    k = max(k, max(ink(r - 0.012, 0.0012), step(r, 0.0065)));
    k = max(k, step(abs(r - 0.0175), 0.003 * abs(cos(a * 5.0))));
    if (uMehndi > 1.5) {
      float vine = u - 0.009 * sin(t * 90.0);
      k = max(k, ink(vine, 0.0009) * step(-0.03, t));
      vec2 leaf = vec2(fract(t * 58.0) - 0.5, (abs(vine) - 0.005) * 90.0);
      k = max(k, step(length(leaf * vec2(1.0, 1.7)), 0.34) * step(-0.03, t));
      k = max(k, ink(t + 0.004, 0.0014));
    }
    if (uMehndi > 2.5) {
      k = max(k, max(ink(t + 0.03, 0.0011), max(ink(t + 0.058, 0.0011), max(ink(t + 0.112, 0.002), ink(t + 0.106, 0.0008)))));
      vec2 cell = vec2(fract(t * 38.0) - 0.5, fract(u * 38.0 + 0.5 * floor(t * 38.0)) - 0.5);
      float d = length(cell);
      k = max(k, step(t, -0.004) * step(-0.106, t) * max(step(abs(d - 0.34), 0.07), step(d, 0.12)));
      k = max(k, step(0.095, t) * step(0.5, fract(t * 150.0)) * 0.9);
    }
    return k;
  }`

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

/** The hair clumps that all looks share. */
let sheet: Promise<THREE.Texture> | null = null
const loadSheet = () => {
  sheet ??= new THREE.TextureLoader().loadAsync(`${ROOT}strands.webp`).then(t => {
    t.flipY = false
    t.anisotropy = 4
    return t
  })
  return sheet
}

const HANDS = new Set([BONE.L_Hand, BONE.R_Hand])
const isHand = (b: number) => HANDS.has(b) || HANDS.has(PARENT[b]) || HANDS.has(PARENT[PARENT[b]])

type Attributes = Parameters<typeof refine>[0]

/** Shared geometry and textures of one look. Persons with the same look and colours share a material too. */
export class Look {
  /** From the closest detail level to the farthest. */
  readonly lods: THREE.BufferGeometry[] = []
  /** Loose hair, moustaches, beards, brows, and lashes, for close range only. */
  hair: THREE.BufferGeometry | null = null
  hairMaterial: THREE.MeshStandardMaterial | null = null
  /** Hair above this bind-pose plane hides under a turban. Zero hides nothing. */
  readonly lid = { value: new THREE.Vector4() }
  /** 0 for bare hands, then 1 to 3 for ever richer henna. Only Meera's looks draw it. */
  readonly mehndi = { value: 0 }
  /** Middle and radius of the left and right eyeball in the bind pose. */
  eyes: number[][] = []
  height = 1.7
  private smooth: THREE.BufferGeometry | null = null
  private source: { a: Attributes; index: Uint16Array; above: number } | null = null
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
    const [res, map, mask, normal, strands] = await Promise.all([
      fetch(`${ROOT}${this.id}.bin`),
      textures.loadAsync(`${this.id}.webp`),
      textures.loadAsync(`${this.id}.mask.webp`),
      this.info.normal ? textures.loadAsync(`${this.id}.normal.webp`) : null,
      loadSheet()
    ])
    if (!res.ok)
      throw new Error(
        `Loading the ${this.id} model failed with status ${res.status}, so this person stays hidden.`
      )
    const { meta, array } = unpack<{
      lods: number[]
      /** Index counts of loose hair cards and of the solid shapes that stand in for soft hair from afar. */
      soft: number
      core: number
      height: number
      eyes: number[][]
      tones?: [string, string][]
    }>(await res.arrayBuffer())
    this.height = meta.height
    for (const t of [map, mask, normal]) if (t) t.flipY = false
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    this.map = map
    this.mask = mask
    this.normal = normal
    this.eyes = meta.eyes
    const a: Attributes = {
      pos: array('pos') as Int16Array,
      nrm: array('nrm') as Int8Array,
      uv: array('uv') as Uint16Array,
      si: array('si') as Uint8Array,
      sw: array('sw') as Uint8Array
    }
    const index = array('index') as Uint16Array
    const make = attributes(a)
    let at = 0
    meta.lods.forEach((n, i) => {
      // The nearest level also draws the loose hair cards that follow it.
      this.lods.unshift(make(index.subarray(at, at + n + (i === 2 ? meta.soft + meta.core : 0))))
      at += n
    })
    this.source = {
      a,
      index: index.subarray(at - meta.lods[2], at),
      above: meta.eyes[0][1] - 0.36
    }
    const soft = { ...a, index: index.subarray(at, at + meta.soft) }
    if (meta.tones || meta.soft)
      this.hair = growStrands(
        meta.tones
          ? {
              card: array('hair_card') as Uint8Array,
              at: array('hair_at') as Int16Array,
              dir: array('hair_dir') as Int8Array,
              bone: array('hair_bone') as Uint8Array,
              tones: meta.tones
            }
          : null,
        soft
      )
    this.hairMaterial = hairMaterial(map, strands, this.lid)
    this.ready = true
  }

  /** The closest detail level, with rounded heads and hands. It is built the first time someone comes near. */
  get close() {
    if (!this.smooth && this.source) {
      const { a, index, above } = this.source
      const r = refine(a, index, above, isHand)
      this.smooth = attributes(r)(r.index)
      this.source = null
    }
    return this.smooth ?? this.lods[0]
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
    const light = this.info.areas.length ? 0.86 + 0.09 * (key & 3) : 1
    const henna = this.id.startsWith('meera')
    patch(m, `person${this.normal ? 'N' : ''}${henna ? 'M' : ''}`, {
      uniforms: {
        uMehndi: this.mehndi,
        tMask: { value: this.mask },
        uSlotA: slot('a'),
        uSlotB: slot('b'),
        uSlotC: slot('c'),
        uRest: { value: light },
        uIris: { value: new THREE.Color(this.info.eyes ?? '#5a3a22') }
      },
      vertexHead: `attribute float ao; varying float vAo; varying vec4 vEye; ${henna ? 'varying vec3 vBind;' : ''}`,
      // Eyeballs hang on their own two bones. Their rest direction says where the iris goes.
      vertex: `vAo = ao; vEye = vec4(normal, skinIndex.x == ${BONE.LEye}.0 || skinIndex.x == ${BONE.REye}.0 ? 1.0 : 0.0);`,
      fragmentHead: `varying float vAo; varying vec4 vEye; float skin, relief; ${henna ? MEHNDI : ''}
        uniform sampler2D tMask; uniform mat3 uSlotA; uniform mat3 uSlotB; uniform mat3 uSlotC; uniform float uRest; uniform vec3 uIris;
        // Drawn from the direction on the ball, so an eye stays sharp at any distance.
        vec3 eyeball(vec3 d) {
          float r = length(d.xy), a = atan(d.y, d.x), w = fwidth(r) + 0.012;
          vec3 white = mix(vec3(0.4, 0.35, 0.32), vec3(0.3, 0.15, 0.12), smoothstep(0.42, 0.85, r));
          float fibre = 0.75 + 0.35 * sin(a * 31.0 + sin(a * 13.0) * 2.0) * smoothstep(0.12, 0.3, r);
          vec3 iris = uIris * fibre * mix(1.25, 0.4, smoothstep(0.17, 0.35, r));
          vec3 c = mix(iris, white, smoothstep(0.365 - w, 0.365 + w, r));
          c *= 1.0 - 0.7 * smoothstep(0.075, 0.0, abs(r - 0.36));
          c *= smoothstep(0.165 - w, 0.165 + w, r) * 0.97 + 0.03;
          // The upper lid and its lashes shade the ball.
          return c * (1.0 - 0.72 * smoothstep(0.02, 0.5, d.y));
        }`,
      map: `
        vec4 texel = texture2D(map, vMapUv);
        vec4 mask = texture2D(tMask, vMapUv);
        vec3 slots = mask.rgb;
        skin = (1.0 - mask.a) * 2.0 * (1.0 - vEye.w);
        relief = dot(texel.rgb, vec3(0.3, 0.59, 0.11));
        float bare = 1.0 - clamp(slots.r + slots.g + slots.b, 0.0, 1.0);
        texel.rgb = max(vec3(0.0), texel.rgb * bare * uRest + uSlotA * texel.rgb * slots.r + uSlotB * texel.rgb * slots.g + uSlotC * texel.rgb * slots.b);
        ${henna ? 'if (uMehndi > 0.5) texel.rgb *= mix(vec3(1.0), vec3(0.42, 0.17, 0.1), min(1.0, skin) * mehndi(vBind));' : ''}
        texel.rgb *= mix(0.42, 1.0, smoothstep(0.1, 0.95, vAo));
        // Sunlit cotton is about 60 percent reflective. Brighter paint would burn out in the bloom pass.
        texel.rgb *= mix(1.0, 0.66, smoothstep(0.3, 0.85, dot(texel.rgb, vec3(0.3, 0.59, 0.11))));
        if (vEye.w > 0.5) texel.rgb = eyeball(normalize(vEye.xyz));
        diffuseColor *= texel;`,
      // Pores and creases come from the painted skin itself, so every face gets them without another texture.
      normal: `#include <normal_fragment_maps>
        if (skin > 0.1) {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          vec2 dh = vec2(dFdx(relief), dFdy(relief)) * 0.006 * skin;
          normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
        }
        roughnessFactor = mix(mix(roughnessFactor, 0.58, skin), 0.08, vEye.w);`,
      emissive: `
        vec3 sunView = (viewMatrix * vec4(uSunDir, 0.0)).xyz;
        if (vEye.w > 0.5) {
          // A small bright window in every eye keeps it alive, even in the shade.
          vec3 r = reflect(-normalize(vViewPosition), normal);
          float spark = smoothstep(0.955, 0.985, dot(r, normalize(vec3(-0.42, 0.5, 0.76))));
          totalEmissiveRadiance += spark * (uHaze * 1.1 + uSunColor * 0.09 + 0.05);
        } else {
          // Light bleeds red through skin where it turns away from the sun.
          float ndl = dot(normal, sunView);
          totalEmissiveRadiance += skin * diffuseColor.rgb * vec3(1.0, 0.3, 0.16) * uSunColor * 0.035 * smoothstep(-0.4, 0.0, ndl) * smoothstep(0.5, 0.05, ndl);
        }`
    })
    this.materials.set(key, m)
    return m
  }

  dispose() {
    for (const g of [...this.lods, this.smooth, this.hair]) g?.dispose()
    this.hairMaterial?.dispose()
    for (const m of this.materials.values()) m.dispose()
    for (const t of [this.map, this.mask, this.normal]) t?.dispose()
  }
}

/** Builds geometries that share one set of vertices. */
function attributes(a: Attributes) {
  const surface = new THREE.InterleavedBuffer(a.nrm, 4)
  const set = {
    position: new THREE.BufferAttribute(a.pos, 4),
    normal: new THREE.InterleavedBufferAttribute(surface, 3, 0, true),
    ao: new THREE.InterleavedBufferAttribute(surface, 1, 3, true),
    uv: new THREE.BufferAttribute(a.uv, 2, true),
    skinIndex: new THREE.BufferAttribute(a.si, 4),
    skinWeight: new THREE.BufferAttribute(a.sw, 4, true)
  }
  return (index: Uint16Array) => {
    const g = new THREE.BufferGeometry()
    for (const [k, v] of Object.entries(set)) g.setAttribute(k, v)
    g.setIndex(new THREE.BufferAttribute(index, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3)
    return g
  }
}

/** Soft-edged hair, blended over the skin. */
function hairMaterial(map: THREE.Texture, strands: THREE.Texture, lid: { value: THREE.Vector4 }) {
  const m = new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
    roughness: 0.62,
    side: THREE.DoubleSide
  })
  patch(m, 'person-hair', {
    uniforms: { tStrands: { value: strands }, uLid: lid },
    vertexHead: 'attribute vec4 tint; varying vec4 vTint; varying float vUnder; uniform vec4 uLid;',
    vertex: `vTint = tint; vUnder = dot(position / ${STEPS}.0, uLid.xyz) + uLid.w;`,
    fragmentHead: 'uniform sampler2D tStrands; varying vec4 vTint; varying float vUnder;',
    map: `
      if (vUnder > 0.0) discard;
      vec4 lock = texture2D(tStrands, vMapUv), card = texture2D(map, vMapUv);
      vec4 texel = vTint.a > 0.5 ? vec4(pow(vTint.rgb, vec3(2.2)) * lock.rgb * lock.rgb * 2.6, min(1.0, lock.a * 1.25)) : card;
      if (texel.a < 0.02) discard;
      diffuseColor *= texel;`,
    // Cards have no back: both sides take the light of the head they lie on.
    normal: 'normal = normalize(vNormal);'
  })
  const compile = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    compile(s, r)
    // Hair scatters light between strands, so it mirrors far less of the sky than a solid surface.
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.14;'
    )
  }
  return m
}
