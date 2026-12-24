import * as THREE from 'three'
import { HAZE_GLSL, shared } from '../render/shared'

/** Most boats with a wake at once, points kept behind each, and seconds until a point fades out. */
const BOATS = 8
const POINTS = 40
const LIFE = 11
/** Metres between points. */
const GAP = 2.2

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
/** Side from -1 to 1, half width in metres, age from 0 to 1, and strength. */
attribute vec4 info;
varying vec4 vInfo;
varying vec3 vWorld;
void main() {
  vInfo = info;
  vWorld = position;
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`

const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec4 vInfo;
varying vec3 vWorld;
uniform vec3 uSunDir, uSunColor;
${HAZE_GLSL}
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.0), f.x), f.y);
}
void main() {
  float side = abs(vInfo.x), age = vInfo.z, metres = side * vInfo.y;
  float broad = noise(vWorld.xz * 0.9), n = noise(vWorld.xz * 4.3) * 0.5 + noise(vWorld.xz * 12.7) * 0.5;
  float fade = (1.0 - age) * (1.0 - age) * vInfo.w;
  // Churned foam down the middle breaks into flecks as it ages.
  float core = smoothstep(1.5 + broad * 0.7 + age * 1.6, 0.1, metres);
  float foam = core * mix(0.4 + 0.6 * n, smoothstep(0.45, 0.8, n), smoothstep(0.02, 0.3, age)) * fade;
  // Two bow waves spread out in a V. Each has a bright crest and a dark trough behind it.
  // They rise a few metres behind the hull.
  float rise = smoothstep(1.6, 5.0, vInfo.y);
  float crest = smoothstep(0.14, 0.0, abs(side - 0.86 + (broad - 0.5) * 0.08)) * smoothstep(0.2, 0.8, broad * 0.6 + n * 0.5) * fade * rise;
  float trough = smoothstep(0.2, 0.0, abs(side - 0.62)) * fade * rise;
  float light = min(foam * 0.85 + crest * 0.32, 0.9), dark = trough * 0.38 * (1.0 - light);
  float a = light + dark;
  if (a < 0.004) discard;
  vec3 white = uHaze * 0.9 + uSunColor * max(uSunDir.y, 0.0) * 0.2;
  gl_FragColor = vec4(haze(white * light / a, vWorld - cameraPosition, vFogDepth, fogDensity), a);
}`

interface Trail {
  boat: object
  /** Ring of points, each x, z, sideways x, sideways z, strength, the time it was left, height, and beam. */
  points: Float32Array
  next: number
  count: number
}

/** Foam and spreading bow waves behind moving boats, drawn as ribbons on the water in one call. */
export class Wakes {
  readonly mesh: THREE.Mesh
  private readonly pos = new Float32Array(BOATS * (POINTS + 1) * 6)
  private readonly info = new Float32Array(BOATS * (POINTS + 1) * 8)
  private readonly trails: Trail[] = []
  private time = 0

  constructor() {
    const g = new THREE.BufferGeometry()
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)
    )
    g.setAttribute('info', new THREE.BufferAttribute(this.info, 4).setUsage(THREE.DynamicDrawUsage))
    const index: number[] = []
    for (let b = 0; b < BOATS; b++)
      for (let i = 0; i < POINTS; i++) {
        const a = (b * (POINTS + 1) + i) * 2
        index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
      }
    g.setIndex(index)
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...shared },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: true
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    // After the water, and out of its mirror.
    this.mesh.renderOrder = 3
    this.mesh.layers.set(1)
  }

  /** Call every frame for a boat under way. level is the height of the lake, and beam is the width of the hull. */
  leave(
    boat: object,
    x: number,
    level: number,
    z: number,
    heading: number,
    speed: number,
    beam: number
  ) {
    let t = this.trails.find(t => t.boat === boat)
    if (!t) {
      if (this.trails.length === BOATS) return
      t = { boat, points: new Float32Array(POINTS * 8), next: 0, count: 0 }
      this.trails.push(t)
    }
    const p = t.points
    const last = ((t.next + POINTS - 1) % POINTS) * 8
    if (t.count && Math.hypot(p[last] - x, p[last + 1] - z) < GAP) return
    // A boat that was moved elsewhere starts a new wake.
    if (t.count && Math.hypot(p[last] - x, p[last + 1] - z) > 12) t.count = 0
    const i = t.next * 8
    p[i] = x
    p[i + 1] = z
    p[i + 2] = Math.cos(heading)
    p[i + 3] = -Math.sin(heading)
    p[i + 4] = Math.min(1, speed / 7)
    p[i + 5] = this.time
    p[i + 6] = level + 0.04
    p[i + 7] = beam
    t.next = (t.next + 1) % POINTS
    t.count = Math.min(POINTS, t.count + 1)
  }

  update(dt: number) {
    this.time += dt
    for (let b = this.trails.length - 1; b >= 0; b--) {
      const t = this.trails[b]
      const last = ((t.next + POINTS - 1) % POINTS) * 8
      if (this.time - t.points[last + 5] > LIFE) this.trails.splice(b, 1)
    }
    const { length } = this.trails
    this.mesh.visible = length > 0
    if (!length) return
    this.mesh.geometry.setDrawRange(0, length * POINTS * 6)
    for (let b = 0; b < length; b++) {
      const t = this.trails[b]
      for (let i = 0; i <= POINTS; i++) {
        // Newest first. Slots past the end repeat the oldest point, so they cover no area.
        const back = Math.min(i, t.count - 1)
        const k = ((t.next - 1 - back + POINTS * 2) % POINTS) * 8
        const p = t.points
        const age = Math.min(1, (this.time - p[k + 5]) / LIFE)
        const half = p[k + 7] * 0.6 + age * LIFE * (0.5 + p[k + 4] * 0.9)
        const at = (b * (POINTS + 1) + i) * 2
        for (let s = 0; s < 2; s++) {
          const side = s * 2 - 1
          const v = (at + s) * 3
          this.pos[v] = p[k] + p[k + 2] * side * half
          this.pos[v + 1] = p[k + 6]
          this.pos[v + 2] = p[k + 1] + p[k + 3] * side * half
          const q = (at + s) * 4
          this.info[q] = side
          this.info[q + 1] = half
          this.info[q + 2] = i < t.count - 1 ? age : 1
          this.info[q + 3] = p[k + 4] * (1 - i / POINTS)
        }
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true
    this.mesh.geometry.attributes.info.needsUpdate = true
  }
}
