import * as THREE from 'three'
import { file } from '../file'
import { patch } from '../render/shared'
import { loadTexture } from '../render/textures'
import type { Sex } from './clips'
import type { LookData } from './lookFile'
import { BONE } from './skeleton'
import { type Arrays, type Ribbons, STEPS } from './strands'

export type LookId = string

/** What the bake says about one look. */
export interface LookInfo {
  sex: Sex
  /** Areas this look belongs to. An empty list keeps it out of random crowds. */
  areas: string[]
  /** The hours of the day between which this look joins the crowd. Without it, all day. */
  hours?: [number, number]
  /** Wool is for the cold hours, and raincoats for rain. Without it, any weather. */
  when?: 'cold' | 'rain'
  /** Old people stoop a little and walk slowly. */
  elder?: boolean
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
  sheet ??= loadTexture(file('people/strands.webp'), t => {
    t.anisotropy = 4
  })
  return sheet
}

let worker: Worker | null = null
let nextId = 0
const jobs = new Map<number, { done: (d: LookData) => void; fail: (e: Error) => void }>()

/** Has the worker fetch and prepare one model file. */
function readInWorker(url: string) {
  if (!worker) {
    worker = new Worker(new URL('./look.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; data?: LookData; error?: string }>) => {
      const { id, data, error } = e.data
      const job = jobs.get(id)
      jobs.delete(id)
      if (data) job?.done(data)
      else job?.fail(new Error(`${error} This person stays hidden.`))
    }
  }
  const id = nextId++
  worker.postMessage({ id, url: new URL(url, location.href).href })
  return new Promise<LookData>((done, fail) => jobs.set(id, { done, fail }))
}

/** Shared geometry and textures of one look. Persons with the same look and colours share a material too. */
export class Look {
  /** From the closest detail level to the farthest. */
  readonly lods: THREE.BufferGeometry[] = []
  /** Loose hair, moustaches, beards, brows, and lashes, for close range only. */
  hair: THREE.BufferGeometry | null = null
  hairMaterial: THREE.MeshStandardMaterial | null = null
  /** Hair above this bind-pose plane hides under a turban. Zero hides nothing. */
  readonly lid = { value: new THREE.Vector4(0, 0, 0, 0) }
  /** 0 for bare hands, then 1 to 3 for ever richer henna. Only Meera's looks draw it. */
  readonly mehndi = { value: 0 }
  /** Middle and radius of the left and right eyeball in the bind pose. */
  eyes: number[][] = []
  height = 1.7
  /** The closest detail level, with rounded heads and hands. */
  close!: THREE.BufferGeometry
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
    const picture = (name: string, colour = false) =>
      loadTexture(file(`people/${this.id}${name}.webp`), t => {
        if (!colour) return
        t.colorSpace = THREE.SRGBColorSpace
        t.anisotropy = 4
      })
    const [data, map, mask, normal, strands] = await Promise.all([
      readInWorker(file(`people/${this.id}.bin`)),
      picture('', true),
      picture('.mask'),
      this.info.normal ? picture('.normal') : null,
      loadSheet()
    ])
    this.height = data.height
    this.map = map
    this.mask = mask
    this.normal = normal
    this.eyes = data.eyes
    const make = attributes(data.body)
    this.lods.push(...data.lods.map(make))
    this.close = attributes(data.smooth)(data.smooth.index)
    if (data.hair) this.hair = ribbons(data.hair)
    this.hairMaterial = hairMaterial(map, strands, this.lid)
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
    const light = this.info.areas.length ? 0.82 + 0.08 * (key & 3) : 1
    const henna = this.id.startsWith('meera')
    patch(m, `person${this.normal ? 'N' : ''}${henna ? 'M' : ''}`, {
      open: 'body',
      fill: true,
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
      fragmentHead: `varying float vAo; varying vec4 vEye; float skin, relief, woven, fold; ${henna ? MEHNDI : ''}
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
        // The mask's alpha runs from skin at a half, past leather and hair, to woven cloth at one.
        skin = clamp(3.0 - mask.a * 4.0, 0.0, 1.0) * (1.0 - vEye.w);
        woven = clamp(mask.a * 4.0 - 3.0, 0.0, 1.0);
        relief = dot(texel.rgb, vec3(0.3, 0.59, 0.11));
        // The alpha of cloth holds the height of its folds: 9 mm either side of 0.775.
        fold = (texel.a - 0.775) * 0.04 * woven;
        // Threads cross about every three millimetres. They fade out before they are too small to draw.
        vec2 thread = vMapUv * 1150.0;
        float fine = woven * smoothstep(0.75, 0.25, max(fwidth(thread.x), fwidth(thread.y)));
        float weave = cos(thread.x * 3.1416) * cos(thread.y * 3.1416) * fine;
        texel.rgb *= 1.0 + 0.1 * weave;
        float bare = 1.0 - clamp(slots.r + slots.g + slots.b, 0.0, 1.0);
        texel.rgb = max(vec3(0.0), texel.rgb * bare * uRest + uSlotA * texel.rgb * slots.r + uSlotB * texel.rgb * slots.g + uSlotC * texel.rgb * slots.b);
        ${henna ? 'if (uMehndi > 0.5) texel.rgb *= mix(vec3(1.0), vec3(0.42, 0.17, 0.1), min(1.0, skin) * mehndi(vBind));' : ''}
        texel.rgb *= mix(0.42, 1.0, smoothstep(0.1, 0.95, vAo));
        // Sunlit cotton is about 60 percent reflective. Brighter paint would burn out in the bloom pass.
        texel.rgb *= mix(1.0, 0.66, smoothstep(0.3, 0.85, dot(texel.rgb, vec3(0.3, 0.59, 0.11))));
        // Cloth keeps room under white, so the sun still models its folds, and a strong dye keeps its hue when the sun is on it.
        float peak = max(texel.r, max(texel.g, texel.b));
        texel.rgb *= mix(1.0, mix(1.0, 0.8, smoothstep(0.3, 0.62, peak)), woven);
        // A valley between folds is in its own shade: darker, a little warmer, and as deep in colour. A ridge catches more light.
        float dip = smoothstep(0.0004, 0.0075, -fold), ridge = smoothstep(0.0004, 0.0075, fold);
        texel.rgb *= mix(vec3(1.0), vec3(0.64, 0.6, 0.57), dip) * (1.0 + 0.1 * ridge);
        // Painted skin carries its own shading, which reads as near black in the shade. Lift the darkest skin the most.
        texel.rgb *= mix(1.0, clamp(pow(dot(texel.rgb, vec3(0.3, 0.59, 0.11)) + 0.004, -0.22) * 0.82, 1.0, 1.9), min(1.0, skin));
        if (vEye.w > 0.5) texel.rgb = eyeball(normalize(vEye.xyz));
        diffuseColor *= texel;`,
      // Pores and creases come from the painted skin itself, so every face gets them without another texture.
      normal: `#include <normal_fragment_maps>
        // Cloth gets its creases, raised prints, and threads the same way.
        // Hair, leather, and metal are neither. Their painted strands and grain stand out the most.
        float sleek = (1.0 - skin - woven) * (1.0 - vEye.w), bump = max(max(skin, woven), sleek);
        if (bump > 0.1) {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          float high = relief * (mix(0.0022, 0.006, skin) + 0.02 * sleek) + weave * 0.001${this.normal ? '' : ' + fold * 2.4'};
          // A seam in the picture can jump in height between two pixels. No real slope is steeper than this.
          float steep = 1.5 * max(length(sx), length(sy));
          vec2 dh = clamp(vec2(dFdx(high), dFdy(high)), -steep, steep) * bump;
          normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
        }
        // Loose fibres catch the light where cloth turns away from the eye, which keeps it from looking like plastic.
        float fuzz = 1.0 - abs(dot(normal, normalize(vViewPosition)));
        diffuseColor.rgb *= 1.0 + woven * 0.55 * fuzz * fuzz * fuzz;
        roughnessFactor = mix(mix(mix(mix(roughnessFactor, 0.94, woven), 0.58, skin), 0.46, sleek), 0.08, vEye.w);`,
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
    for (const g of [...this.lods, this.close, this.hair]) g?.dispose()
    this.hairMaterial?.dispose()
    for (const m of this.materials.values()) m.dispose()
    for (const t of [this.map, this.mask, this.normal]) t?.dispose()
  }
}

/** Loose hair as a mesh shape. */
export function ribbons(r: Ribbons) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(r.pos, 4))
  g.setAttribute('normal', new THREE.BufferAttribute(r.nrm, 4, true))
  g.setAttribute('uv', new THREE.BufferAttribute(r.uv, 2, true))
  g.setAttribute('tint', new THREE.BufferAttribute(r.tint, 4, true))
  g.setAttribute('mass', new THREE.BufferAttribute(r.mass, 4, true))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(r.si, 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(r.sw, 4, true))
  g.setIndex(new THREE.BufferAttribute(r.index, 1))
  return g
}

/** Builds geometries that share one set of vertices. */
function attributes(a: Arrays) {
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
    open: 'body',
    fill: true,
    uniforms: { tStrands: { value: strands }, uLid: lid },
    vertexHead:
      'attribute vec4 tint; attribute vec3 mass; varying vec4 vTint; varying vec3 vMass; varying float vUnder; uniform vec4 uLid;',
    vertex: `vTint = tint; vMass = mass; vUnder = dot(position / ${STEPS}.0, uLid.xyz) + uLid.w;`,
    fragmentHead:
      'uniform sampler2D tStrands; varying vec4 vTint; varying vec3 vMass; varying float vUnder;',
    map: `
      if (vUnder > 0.0) discard;
      vec4 lock = texture2D(tStrands, vMapUv), card = texture2D(map, vMapUv);
      // Single strands stand out from the mass: the sheet's own light and dark, pushed apart.
      float strand = lock.r * lock.r * 2.6;
      strand = mix(strand, strand * strand * 1.15, 0.6);
      // A lock under three pixels wide cannot show its strands. Dark and pale ones would sparkle like wire on the skin,
      // so it takes the colour of all the hair around it and closes up, as hair does from a few steps away.
      float thin = smoothstep(3.6, 1.3, 0.117 / max(fwidth(vMapUv.x), 1e-5));
      vec3 own = mix(pow(vTint.rgb, vec3(2.2)) * strand, pow(vMass, vec3(2.2)) * 0.74, thin);
      float cover = min(1.0, lock.a * mix(1.25, 3.2, thin));
      vec4 texel = vTint.a > 0.5 ? vec4(own, cover) : card;
      if (texel.a < 0.02) discard;
      diffuseColor *= texel;`,
    // Cards have no back: both sides take the light of the head they lie on.
    normal: `normal = normalize(vNormal);
      // Oiled hair shines in a band across the strands. Each strand tips the band a little, so it breaks up.
      roughnessFactor = 0.42;
      vec3 run = normalize(dFdx(vViewPosition) * dFdy(vMapUv.y) - dFdy(vViewPosition) * dFdx(vMapUv.y) + 1e-7);
      normal = normalize(normal + run * (lock.g - 0.5) * 0.7 * vTint.a * (1.0 - thin));`
  })
  const compile = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    compile(s, r)
    // Hair scatters light between strands, so it mirrors less of the sky than a solid surface.
    s.fragmentShader = s.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.55;'
    )
  }
  return m
}
