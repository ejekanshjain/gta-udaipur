import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patch } from '../../render/shared'
import type { Paint } from './data'

type P2 = [number, number]
type P3 = [number, number, number]

/** Colour, roughness, metalness, pattern (0 metal, 1 wood, 2 bamboo, 3 cloth or rubber, 4 glass), and whether paint covers it. */
interface Finish {
  color: string
  rough: number
  metal: number
  pattern: number
  paint?: boolean
}

export const FINISH = {
  steel: { color: '#3a3d42', rough: 0.34, metal: 0.95, pattern: 0, paint: true },
  blued: { color: '#1d2026', rough: 0.28, metal: 0.9, pattern: 0, paint: true },
  bright: { color: '#c9ccd0', rough: 0.24, metal: 1, pattern: 0 },
  worn: { color: '#77726b', rough: 0.5, metal: 0.95, pattern: 0 },
  rust: { color: '#5b4638', rough: 0.72, metal: 0.6, pattern: 0, paint: true },
  brass: { color: '#c79a3e', rough: 0.3, metal: 1, pattern: 0 },
  gold: { color: '#e0b04a', rough: 0.22, metal: 1, pattern: 0 },
  black: { color: '#15161a', rough: 0.62, metal: 0.1, pattern: 3, paint: true },
  hole: { color: '#050506', rough: 1, metal: 0, pattern: 3 },
  polymer: { color: '#1b1c1f', rough: 0.55, metal: 0.05, pattern: 3 },
  walnut: { color: '#6a3b1f', rough: 0.42, metal: 0, pattern: 1 },
  teak: { color: '#8a5429', rough: 0.55, metal: 0, pattern: 1 },
  willow: { color: '#d9b987', rough: 0.6, metal: 0, pattern: 1 },
  crate: { color: '#b08650', rough: 0.85, metal: 0, pattern: 1 },
  bamboo: { color: '#c39a55', rough: 0.45, metal: 0, pattern: 2 },
  rubber: { color: '#a02828', rough: 0.8, metal: 0, pattern: 3 },
  tape: { color: '#2b2b2b', rough: 0.85, metal: 0, pattern: 3 },
  leather: { color: '#4a2716', rough: 0.6, metal: 0, pattern: 3 },
  twine: { color: '#2f7d3a', rough: 0.95, metal: 0, pattern: 3 },
  rag: { color: '#d8cbb0', rough: 0.95, metal: 0, pattern: 3 },
  olive: { color: '#4b5230', rough: 0.6, metal: 0.1, pattern: 3, paint: true },
  amber: { color: '#7a3c10', rough: 0.08, metal: 0.1, pattern: 4 },
  lens: { color: '#1b2f4a', rough: 0.04, metal: 0.6, pattern: 4 },
  red: { color: '#d02a20', rough: 0.7, metal: 0, pattern: 3 },
  pink: { color: '#e8357d', rough: 0.7, metal: 0, pattern: 3 },
  yellow: { color: '#f3b51e', rough: 0.7, metal: 0, pattern: 3 },
  blue: { color: '#2450c8', rough: 0.7, metal: 0, pattern: 3 },
  white: { color: '#eee6d4', rough: 0.7, metal: 0, pattern: 3 },
  stone: { color: '#8d8378', rough: 0.95, metal: 0, pattern: 3 }
} satisfies Record<string, Finish>
export type FinishId = keyof typeof FINISH

const C = new THREE.Color()
const TRUCK = ['#e5332a', '#f7c21a', '#1b8f5a', '#2447c4', '#f28a1c']

/** The colour, roughness, and metalness that paint gives a painted surface at a point along the gun. */
function painted(paint: Paint, f: Finish, z: number, y: number): [string, number, number] {
  if (!f.paint || paint === 'plain') return [f.color, f.rough, f.metal]
  if (paint === 'gold') return ['#d9a53a', 0.2, 1]
  if (paint === 'rani') return ['#e02a78', 0.32, 0.35]
  if (paint === 'mewar')
    return Math.abs(((z * 11) % 1) - 0.5) < 0.07 ? ['#e6b548', 0.25, 1] : ['#8c1420', 0.35, 0.35]
  const i = Math.floor(z * 26 + (y > 0.045 ? 2 : 0) + 100) % TRUCK.length
  return [TRUCK[i], 0.4, 0.1]
}

/**
 * Builds one weapon from side profiles, turned shapes, and rods. z runs towards the muzzle, y up, and -x is the right side.
 * Shapes go to the current part. Named parts stay separate meshes so they can move.
 */
export class Kit {
  private readonly parts = new Map<string, { list: THREE.BufferGeometry[]; pivot: P3 }>()
  private now = 'body'

  constructor(private readonly paint: Paint) {}

  /** Sends the next shapes to a part that turns and slides around pivot. */
  part(name: string, pivot: P3 = [0, 0, 0]) {
    this.now = name
    if (!this.parts.has(name)) this.parts.set(name, { list: [], pivot })
    return this
  }

  private add(g: THREE.BufferGeometry, id: FinishId) {
    const f: Finish = FINISH[id]
    const n = g.index ? g.toNonIndexed() : g
    for (const k of Object.keys(n.attributes))
      if (k !== 'position' && k !== 'normal') n.deleteAttribute(k)
    const pos = n.getAttribute('position')
    const color = new Float32Array(pos.count * 3)
    const surf = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      // Whole triangles share a stripe, so bands stay crisp.
      const j = i - (i % 3)
      const [c, r, m] = painted(this.paint, f, pos.getZ(j), pos.getY(j))
      C.set(c).toArray(color, i * 3)
      surf.set([r, m, f.pattern], i * 3)
    }
    n.setAttribute('color', new THREE.BufferAttribute(color, 3))
    n.setAttribute('surf', new THREE.BufferAttribute(surf, 3))
    if (!this.parts.has(this.now)) this.part(this.now)
    this.parts.get(this.now)?.list.push(n)
    return this
  }

  /** A plate with this outline of z and y points, `wide` thick, with rounded edges. */
  side(id: FinishId, wide: number, outline: P2[], round = 0.002, x = 0, holes: P2[][] = []) {
    const s = new THREE.Shape(outline.map(p => new THREE.Vector2(p[0], p[1])))
    for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))))
    return this.plate(id, s, wide, round, x)
  }

  /** The same with a smooth closed curve through the points. */
  curve(id: FinishId, wide: number, points: P2[], round = 0.002, x = 0, fine = 40) {
    const c = new THREE.CatmullRomCurve3(
      points.map(p => new THREE.Vector3(p[0], p[1], 0)),
      true,
      'centripetal'
    )
    return this.plate(
      id,
      new THREE.Shape(c.getPoints(fine).map(p => new THREE.Vector2(p.x, p.y))),
      wide,
      round,
      x
    )
  }

  private plate(id: FinishId, s: THREE.Shape, wide: number, round: number, x: number) {
    const r = Math.min(round, wide * 0.48)
    const g = new THREE.ExtrudeGeometry(s, {
      depth: wide - r * 2,
      bevelEnabled: true,
      bevelThickness: r,
      bevelSize: r,
      bevelOffset: -r,
      bevelSegments: r > 0.003 ? 4 : 2,
      curveSegments: 10
    })
    g.translate(0, 0, r - wide / 2)
    // The outline's x becomes z, its y stays y, and depth becomes -x.
    g.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, x, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1))
    return this.add(g, id)
  }

  /** A shape turned around an axis along z, from pairs of z and radius. */
  turn(id: FinishId, y: number, points: P2[], x = 0, sides = 16) {
    const g = new THREE.LatheGeometry(
      points.map(p => new THREE.Vector2(Math.max(p[1], 1e-5), p[0])),
      sides
    )
    g.rotateX(Math.PI / 2)
    g.translate(x, y, 0)
    return this.add(g, id)
  }

  /** A closed rod along z. */
  rod(id: FinishId, y: number, from: number, to: number, r: number, x = 0, sides = 14) {
    const e = Math.min(0.0015, r * 0.3)
    return this.turn(
      id,
      y,
      [
        [from, 0],
        [from, r - e],
        [from + e, r],
        [to - e, r],
        [to, r - e],
        [to, 0]
      ],
      x,
      sides
    )
  }

  /** A gun barrel: a rod with a dark bore at the muzzle. */
  barrel(id: FinishId, y: number, from: number, to: number, r: number, bore = r * 0.62, x = 0) {
    this.turn(
      id,
      y,
      [
        [from, 0],
        [from, r],
        [to - 0.001, r],
        [to, r - 0.001],
        [to, bore],
        [to - 0.012, bore]
      ],
      x
    )
    return this.turn(
      'hole',
      y,
      [
        [to - 0.012, bore],
        [to - 0.012, 0]
      ],
      x
    )
  }

  /** Bent wire or rod through 3D points. */
  wire(id: FinishId, r: number, points: P3[], fine = 24, sides = 7) {
    const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
    return this.add(new THREE.TubeGeometry(c, fine, r, sides), id)
  }

  block(id: FinishId, at: P3, size: P3, tilt = 0) {
    const g = new THREE.BoxGeometry(...size)
    g.rotateX(tilt)
    g.translate(...at)
    return this.add(g, id)
  }

  /** Any geometry, for shapes nothing else covers. */
  shape(id: FinishId, g: THREE.BufferGeometry) {
    return this.add(g, id)
  }

  /** Turns everything so far around the x axis, for handles that sit at an angle in the fist. */
  tilt(angle: number) {
    for (const p of this.parts.values()) for (const g of p.list) g.rotateX(-angle)
    return this
  }

  /** One geometry for each part, or a single one for all of them. */
  build(whole: boolean) {
    const out = new Map<string, { geometry: THREE.BufferGeometry; pivot: P3 }>()
    if (whole) {
      const all = [...this.parts].filter(([k]) => k !== 'hidden').flatMap(([, p]) => p.list)
      out.set('body', { geometry: mergeGeometries(all), pivot: [0, 0, 0] })
      return out
    }
    for (const [name, p] of this.parts) {
      if (!p.list.length || name === 'hidden') continue
      const geometry = mergeGeometries(p.list)
      geometry.translate(-p.pivot[0], -p.pivot[1], -p.pivot[2])
      out.set(name, { geometry, pivot: p.pivot })
    }
    return out
  }
}

type Shader = THREE.WebGLProgramParametersWithUniforms

/** One material for every weapon. Wood grain, bamboo rings, and scratches come from the shader. */
export function weaponMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })
  patch(m, 'weapons', {
    open: 'body',
    fill: true,
    vertexHead: 'attribute vec3 surf; varying vec3 vSurf; varying vec3 vAt;',
    vertex: 'vSurf = surf; vAt = position;',
    fragmentHead: /* glsl */ `
      varying vec3 vSurf; varying vec3 vAt;
      float wh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float wn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(wh(i), wh(i + vec3(1, 0, 0)), f.x), mix(wh(i + vec3(0, 1, 0)), wh(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(wh(i + vec3(0, 0, 1)), wh(i + vec3(1, 0, 1)), f.x), mix(wh(i + vec3(0, 1, 1)), wh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`,
    map: /* glsl */ `
      float kindOf = vSurf.z, smudge = wn(vAt * 90.0), shine = vSurf.x;
      if (kindOf < 0.5) {
        // Handling polishes the edges and leaves prints on the flats.
        float line = smoothstep(0.86, 0.95, wn(vec3(vAt.x * 60.0, vAt.y * 420.0, vAt.z * 38.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.86 + 0.28 * smudge), vec3(0.42), line * 0.22);
        shine = clamp(shine + (smudge - 0.5) * 0.22, 0.08, 1.0);
      } else if (kindOf < 1.5) {
        float ring = wn(vec3(vAt.x * 70.0, vAt.y * 95.0, vAt.z * 5.0)) * 5.0 + wn(vAt * vec3(260.0, 260.0, 12.0));
        float grain = 0.5 + 0.5 * sin(ring * 6.2831);
        diffuseColor.rgb *= mix(0.62, 1.16, grain) * (0.9 + 0.2 * smudge);
        shine += (1.0 - grain) * 0.14;
      } else if (kindOf < 2.5) {
        float grain = wn(vec3(vAt.xy * 420.0, vAt.z * 14.0));
        diffuseColor.rgb *= mix(0.74, 1.12, grain) * (0.86 + 0.24 * wn(vec3(vAt.z * 9.0)));
      } else if (kindOf < 3.5) {
        diffuseColor.rgb *= 0.84 + 0.3 * wn(vAt * 520.0);
      }`,
    emissive: /* glsl */ `
      if (vSurf.y > 0.3) {
        // No reflection probe covers the city, so metal mirrors the sky photo.
        vec3 eyeW = normalize(cameraPosition - vWorld);
        vec3 r = reflect(-eyeW, inverseTransformDirection(normal, viewMatrix));
        vec3 sky = r.y > 0.0 ? skyPhoto(normalize(r + vec3(0.0, 0.05, 0.0))) : uHaze * 0.3;
        sky = mix(uHaze * 0.3, sky, smoothstep(-0.1, 0.2, r.y));
        totalEmissiveRadiance += sky * diffuseColor.rgb * vSurf.y * (1.0 - shine) * 0.55;
      }`
  })
  const inner = m.onBeforeCompile
  m.onBeforeCompile = (s: Shader, r) => {
    inner.call(m, s, r)
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = clamp(shine, 0.05, 1.0);'
      )
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y * 0.8;')
  }
  return m
}
