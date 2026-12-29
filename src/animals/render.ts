import * as THREE from 'three'
import { patch } from '../render/shared'
import { COAT, ROW } from './pose'
import type { Baked } from './rig'

type Shader = THREE.WebGLProgramParametersWithUniforms

/** Most animals that can exist at once. Each owns a row of the bone texture. */
export const ROWS = 96
/** Most animals of one kind drawn at one level of detail. */
const BATCH = 48

/** Bone matrices and coats of every animal, read by the vertex shader. */
export const bones = new Float32Array(ROWS * ROW * 4)
export const boneTexture = new THREE.DataTexture(
  bones,
  ROW,
  ROWS,
  THREE.RGBAFormat,
  THREE.FloatType
)

const SKIN = /* glsl */ `
attribute vec4 aBone; attribute vec4 aWeight; attribute vec4 aPaint; attribute float aRow;
uniform sampler2D uBones;
vec4 cell(float b, int k) { return texelFetch(uBones, ivec2(int(b) * 3 + k, int(aRow)), 0); }
mat3x4 skinOf() {
  mat3x4 m = mat3x4(cell(aBone.x, 0), cell(aBone.x, 1), cell(aBone.x, 2)) * aWeight.x;
  m += mat3x4(cell(aBone.y, 0), cell(aBone.y, 1), cell(aBone.y, 2)) * aWeight.y;
  if (aWeight.z > 0.0) m += mat3x4(cell(aBone.z, 0), cell(aBone.z, 1), cell(aBone.z, 2)) * aWeight.z;
  if (aWeight.w > 0.0) m += mat3x4(cell(aBone.w, 0), cell(aBone.w, 1), cell(aBone.w, 2)) * aWeight.w;
  return m;
}
vec4 coat(int k) { return texelFetch(uBones, ivec2(${COAT} + k, int(aRow)), 0); }
`
/** Tack that this animal does not wear shrinks to nothing. */
const WORN = 'if (aPaint.a > 0.5 && coat(2).w < 0.5) transformed *= 0.0;'

const HEAD = /* glsl */ `
varying vec2 vTex; varying vec4 vInk; varying vec3 vMark; varying vec3 vRest;
varying vec4 vCoatA; varying vec4 vCoatB; varying vec4 vCoatC;
`
const FRAG = /* glsl */ `
${HEAD}
uniform sampler2D uSkin; uniform vec4 uLook;
float vAo;
float hash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float relief = 0.0, fuzz = 0.0, sheen = 0.0;
`
/** uLook: strands per metre, strand strength, texture relief in metres, and iridescence. */
const MAP = /* glsl */ `
vec4 tex = texture2D(uSkin, vTex);
#ifdef CARDS
  vec2 tw = vTex * 1024.0;
  float mip = max(0.0, 0.5 * log2(max(dot(dFdx(tw), dFdx(tw)), dot(dFdy(tw), dFdy(tw)))));
  if (tex.a * (1.0 + mip * 0.35) < 0.42) discard;
#endif
const vec3 LUM = vec3(0.3, 0.59, 0.11);
float lum = dot(tex.rgb, LUM);
float wide = dot(textureLod(uSkin, vTex, 4.5).rgb, LUM);
float detail = clamp(sqrt(lum / max(wide, 0.004)), 0.55, 1.45);
vec3 ink = vInk.rgb * vInk.rgb;
vec3 col = tex.rgb * ink;
float px = length(fwidth(vRest));
if (uLook.x > 0.0) {
  float f = uLook.x;
  vec3 q = mix(vRest * vec3(f, f, f * 0.17), vRest * vec3(f, f * 0.17, f), vMark.z);
  float near = 1.0 - smoothstep(0.35, 1.1, px * f);
  fuzz = near > 0.0 ? (noise3(q) * 0.65 + noise3(q * 2.3 + 7.0) * 0.35 - 0.5) * near : 0.0;
}
if (vMark.y > 0.004) {
  vec3 s = vRest * vCoatC.x + vCoatC.y;
  float n = noise3(s) * 0.62 + noise3(s * 2.7 + 3.1) * 0.27 + noise3(s * 9.0) * 0.11 + fuzz * 0.05;
  float spot = smoothstep(-vCoatC.z, vCoatC.z, vCoatB.w - n + fuzz * 0.03);
  // Brindle: dark stripes that run down the flanks and break up.
  if (vCoatC.z > 0.5) {
    float w = sin((vRest.z * 175.0 + noise3(vRest * vec3(26.0, 13.0, 26.0)) * 9.0) * (1.0 - vMark.z * 0.75) + vRest.y * 60.0);
    float gap = noise3(vRest * vec3(60.0, 26.0, 60.0));
    spot = smoothstep(-0.5, 1.1, w * 0.8 + (gap - 0.45) * 3.4 + fuzz) * 0.62;
  }
  vec3 own = mix(vCoatA.rgb, vCoatB.rgb, spot) * mix(1.0, detail, 0.75) * (0.88 + 0.24 * noise3(vRest * 7.0 + vCoatC.y));
  vec3 kept = tex.rgb * mix(vCoatA.rgb * 1.6, vec3(1.0), 0.35);
  col = mix(col, mix(own, kept, vCoatA.w) * ink, vMark.y);
}
float fur = uLook.y * (1.0 - vInk.a);
col *= 1.0 + fuzz * fur;
vAo = vMark.x;
diffuseColor.rgb = col * mix(0.72, 1.0, vAo);
if (uLook.w > 0.0) {
  // Throat feathers shift between blue, green, and violet.
  float blue = smoothstep(0.012, 0.09, max(tex.b, tex.g * 0.9) - tex.r);
  float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
  sheen = blue * uLook.w;
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.5, 1.5, 0.9), vec3(0.9, 0.95, 1.5), facing) * 1.25, sheen);
}
relief = lum * uLook.z + fuzz * fur * 0.0009;
`
const NORMAL = /* glsl */ `
{
  vec3 ax = dFdx(-vViewPosition), ay = dFdy(-vViewPosition);
  float hx = dFdx(relief), hy = dFdy(relief);
  vec3 r1 = cross(ay, normal), r2 = cross(normal, ax);
  float det = dot(ax, r1) * faceDirection;
  float fade = 1.0 - smoothstep(0.002, 0.012, px);
  normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2) * fade);
}`

/** Street lamps hang overhead, so backs catch more of their light than bellies. */
export const LAMP_GLSL = /* glsl */ `
if (uNight > 0.01) {
  vec2 luv = (vWorld.xz - uLampRect.xy) * uLampRect.z;
  if (all(greaterThan(luv, vec2(0.0))) && all(lessThan(luv, vec2(1.0)))) {
    vec3 pool = texture2D(uLamps, luv).rgb;
    float up = inverseTransformDirection(normal, viewMatrix).y * 0.5 + 0.5;
    totalEmissiveRadiance += diffuseColor.rgb * pool * pool * uNight * mix(0.16, 1.15, up * up) * openSky;
  }
}`

/** Lit skin and its shadow twin for one kind of animal. */
export function skinMaterials(texture: THREE.Texture, look: THREE.Vector4, cards: boolean) {
  const uniforms = {
    uBones: { value: boneTexture },
    uSkin: { value: texture },
    uLook: { value: look }
  }
  const m = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    roughness: 0.93,
    metalness: 0
  })
  if (cards) m.defines = { ...m.defines, CARDS: '' }
  patch(m, `animal${cards ? '-cards' : ''}`, {
    open: 'body',
    uniforms,
    vertexHead: `attribute vec4 aInk;\n${SKIN}\n${HEAD}`,
    fragmentHead: FRAG,
    map: MAP,
    normal: `#include <normal_fragment_maps>\n${NORMAL}`,
    emissive: `float openSky = vAo;\n${LAMP_GLSL}`,
    lamps: false
  })
  const inner = m.onBeforeCompile
  m.onBeforeCompile = (s: Shader, r) => {
    inner.call(m, s, r)
    s.vertexShader = s.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        mat3x4 bend = skinOf();
        objectNormal = objectNormal * mat3(bend[0].xyz, bend[1].xyz, bend[2].xyz);`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${WORN}
        vRest = transformed; vTex = uv; vInk = aInk; vMark = aPaint.xyz;
        vCoatA = coat(0); vCoatB = coat(1); vCoatC = coat(2);
        transformed = vec4(transformed, 1.0) * bend;`
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = mix(mix(roughness, 0.42, sheen), 0.16, vInk.a);'
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sheen * 0.35;')
      .replace(
        '#include <aomap_fragment>',
        `{
          float rim = 1.0 - saturate(dot(geometryNormal, geometryViewDir));
          reflectedLight.indirectDiffuse *= vAo * (1.0 + rim * rim * rim * 0.7 * uLook.y);
          reflectedLight.indirectSpecular *= vAo * vAo;
          // Low sun glows through the ends of the hair.
          reflectedLight.directDiffuse *= 1.0 + rim * rim * 0.35 * uLook.y;
        }`
      )
  }
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  if (cards) depth.defines = { ...depth.defines, CARDS: '' }
  depth.onBeforeCompile = (s: Shader) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${SKIN}\nvarying vec2 vTex;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${WORN}
        vTex = uv;
        transformed = vec4(transformed, 1.0) * skinOf();`
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vTex; uniform sampler2D uSkin;'
      )
      .replace(
        '#include <map_fragment>',
        '#ifdef CARDS\nif (texture2D(uSkin, vTex).a < 0.4) discard;\n#endif'
      )
  }
  depth.customProgramCacheKey = () => `animal-depth${cards}`
  return { lit: m, depth }
}

/** The unpacked file and helpers to build geometry from it. */
export interface Pack {
  data: ArrayBuffer
  start: number
  kinds: Map<string, Baked>
}

/** Fetches and unpacks every animal model. */
export async function fetchPack(url: string): Promise<Pack> {
  const res = await fetch(url)
  if (!res.ok || !res.body)
    throw new Error(`The animal models at ${url} did not load (${res.status}).`)
  const data = await new Response(
    res.body.pipeThrough(new DecompressionStream('gzip'))
  ).arrayBuffer()
  const length = new DataView(data).getUint32(0, true)
  const list = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length))) as Baked[]
  return { data, start: 4 + length, kinds: new Map(list.map(b => [b.kind, b])) }
}

/** Vertex and index buffers of one model. Every level of detail shares them. */
export function buffers(pack: Pack, b: Baked) {
  const n = b.vertices
  let o = pack.start + b.offset
  const packed = new Uint16Array(pack.data, o, n * 4)
  const pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++)
    for (let d = 0; d < 3; d++) pos[i * 3 + d] = b.low[d] + (packed[i * 4 + d] / 65535) * b.size[d]
  o += n * 8
  const bytes = (signed: boolean) => {
    const a = signed ? new Int8Array(pack.data, o, n * 4) : new Uint8Array(pack.data, o, n * 4)
    o += n * 4
    return a
  }
  const at = { position: new THREE.BufferAttribute(pos, 3) } as Record<
    string,
    THREE.BufferAttribute
  >
  at.normal = new THREE.BufferAttribute(bytes(true), 4, true)
  at.uv = new THREE.BufferAttribute(new Uint16Array(pack.data, o, n * 2), 2, true)
  o += n * 4
  at.aBone = new THREE.BufferAttribute(bytes(false), 4)
  at.aWeight = new THREE.BufferAttribute(bytes(false), 4, true)
  at.aInk = new THREE.BufferAttribute(bytes(false), 4, true)
  const paint = new Uint8Array(bytes(false))
  // The accessory number is a whole count, stored next to three fractions.
  for (let i = 3; i < paint.length; i += 4) paint[i] = paint[i] ? 255 : 0
  at.aPaint = new THREE.BufferAttribute(paint, 4, true)
  const index = new THREE.BufferAttribute(
    new Uint16Array(pack.data, pack.start + b.indexOffset, b.indexCount),
    1
  )
  return { at, index }
}

/** Draws every animal of one kind, with one mesh for each level of detail. */
export class Herd {
  readonly meshes: THREE.Mesh<THREE.InstancedBufferGeometry>[] = []
  private readonly rows: THREE.InstancedBufferAttribute[] = []
  private readonly counts: number[] = []

  constructor(pack: Pack, b: Baked, texture: THREE.Texture, look: THREE.Vector4, cards: boolean) {
    const { at, index } = buffers(pack, b)
    const { lit, depth } = skinMaterials(texture, look, cards)
    b.lods.forEach(([start, count], i) => {
      const g = new THREE.InstancedBufferGeometry()
      for (const [k, a] of Object.entries(at)) g.setAttribute(k, a)
      const row = new THREE.InstancedBufferAttribute(new Float32Array(BATCH), 1)
      row.setUsage(THREE.DynamicDrawUsage)
      g.setAttribute('aRow', row)
      g.setIndex(index)
      g.setDrawRange(start, count)
      g.instanceCount = 0
      const mesh = new THREE.Mesh(g, lit)
      mesh.customDepthMaterial = depth
      mesh.castShadow = mesh.receiveShadow = true
      // The herd culls each animal itself.
      mesh.frustumCulled = false
      mesh.visible = false
      // The shadow map is too coarse to show more than the next simpler level.
      const [from, much] = b.lods[Math.min(i + 1, b.lods.length - 1)]
      mesh.onBeforeShadow = () => g.setDrawRange(from, much)
      mesh.onAfterShadow = () => g.setDrawRange(start, count)
      this.meshes.push(mesh)
      this.rows.push(row)
      this.counts.push(0)
    })
  }

  begin() {
    this.counts.fill(0)
  }

  add(level: number, row: number) {
    const l = Math.min(level, this.meshes.length - 1)
    const k = this.counts[l]
    if (k >= BATCH) return
    const a = this.rows[l]
    if (a.array[k] !== row) {
      a.array[k] = row
      a.needsUpdate = true
    }
    this.counts[l] = k + 1
  }

  end() {
    this.meshes.forEach((m, l) => {
      m.geometry.instanceCount = this.counts[l]
      m.visible = this.counts[l] > 0
    })
  }
}

export const loadSkin = async (loader: THREE.TextureLoader, url: string) => {
  const t = await loader.loadAsync(url)
  t.flipY = false
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}
