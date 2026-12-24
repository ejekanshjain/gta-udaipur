import * as THREE from 'three'
import type { Lake, Point } from '../world/data'
import { LAYER } from './shadows'
import { HAZE_GLSL, SKY_GLSL, shared } from './shared'

const VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
varying vec3 vWorld;
varying vec4 vClip;
void main() {
  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
  vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  vClip = gl_Position;
  #include <fog_vertex>
}`

const FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
varying vec3 vWorld;
varying vec4 vClip;
uniform sampler2D uWaves, uMirror, uLamps;
uniform vec3 uLampRect;
uniform vec3 uSunDir, uSunColor;
uniform float uTime, uNight, uMirrorOn;
${SKY_GLSL}
${HAZE_GLSL}
void main() {
  vec2 p = vWorld.xz;
  float dist = length(cameraPosition - vWorld);
  vec2 a = texture2D(uWaves, p / 19.0 + vec2(uTime * 0.017, uTime * 0.011)).rg * 2.0 - 1.0;
  vec2 b = texture2D(uWaves, p / 7.3 - vec2(uTime * 0.027, -uTime * 0.021)).rg * 2.0 - 1.0;
  vec2 c = texture2D(uWaves, p / 83.0 + vec2(-uTime * 0.006, uTime * 0.008)).rg * 2.0 - 1.0;
  float calm = 1.0 / (1.0 + dist * 0.004);
  vec2 w = (a * 0.5 + b * 0.4 + c * 0.6) * (0.10 * calm + 0.035);
  vec3 n = normalize(vec3(w.x, 1.0, w.y));
  vec3 v = normalize(cameraPosition - vWorld);
  float f = 0.03 + 0.97 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  vec3 r = reflect(-v, n);
  r.y = abs(r.y);
  vec3 sky = skyPhoto(normalize(vec3(r.x, r.y + 0.03, r.z)));
  if (uMirrorOn > 0.5) {
    vec2 uv = vClip.xy / vClip.w * 0.5 + 0.5;
    uv.y = 1.0 - uv.y;
    uv += w * vec2(0.34, -0.8);
    vec4 m = texture2D(uMirror, clamp(uv, 0.002, 0.998));
    sky = mix(sky, m.rgb, 0.9);
  }
  // Pichola runs green-brown near the ghats and darker in the middle.
  vec3 deep = mix(vec3(0.050, 0.075, 0.048), vec3(0.030, 0.056, 0.050), smoothstep(-0.2, 0.3, c.x));
  vec3 body = deep * (uHaze * 1.4 + uSunColor * max(uSunDir.y, 0.0) * 0.32);
  vec3 col = mix(body, sky, clamp(f * 1.05 + 0.05, 0.0, 1.0));
  float s = max(dot(r, uSunDir), 0.0);
  col += uSunColor * (pow(s, 600.0) * 1.6 + pow(s, 70.0) * 0.05);
  gl_FragColor = vec4(col, 1.0);
  gl_FragColor.rgb = haze(col, vWorld - cameraPosition, vFogDepth, fogDensity);
}`

/** Tileable ripple normals built from summed sine waves. */
function waves() {
  const n = 256
  const h = new Float32Array(n * n)
  for (let k = 0; k < 46; k++) {
    const a = ((k * 2.399) % (Math.PI * 2)) + 0.3
    const f = 2 + Math.floor(k * 0.42)
    const fx = Math.round(Math.cos(a) * f)
    const fy = Math.round(Math.sin(a) * f)
    const amp = 1 / (1 + f)
    const ph = k * 1.7
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        h[y * n + x] += Math.sin(((x * fx + y * fy) / n) * Math.PI * 2 + ph) * amp
  }
  const d = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x
      const dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)]
      const dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]
      d[i * 4] = 128 + Math.max(-127, Math.min(127, dx * 210))
      d[i * 4 + 1] = 128 + Math.max(-127, Math.min(127, dy * 210))
      d[i * 4 + 3] = 255
    }
  const t = new THREE.DataTexture(d, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

/** Pushes an outline outwards so its edge hides under the bank. */
function grow(p: Point[], d: number) {
  let area = 0
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length]
    area += p[i][0] * q[1] - q[0] * p[i][1]
  }
  const s = area > 0 ? d : -d
  return p.map((c, i) => {
    const a = p[(i + p.length - 1) % p.length]
    const b = p[(i + 1) % p.length]
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const l = Math.hypot(dx, dz) || 1
    return new THREE.Vector2(c[0] + (dz / l) * s, c[1] - (dx / l) * s)
  })
}

/** Every lake and river surface, with planar reflections of the skyline on nearby lakes. */
export class Water {
  readonly group = new THREE.Group()
  readonly material: THREE.ShaderMaterial
  private readonly target = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType })
  private readonly camera = new THREE.PerspectiveCamera()
  private readonly lakes: { mesh: THREE.Mesh; level: number; box: THREE.Box3 }[] = []
  /** Height of the lake surface nearest the camera, which is where mist settles. */
  level = 0
  private readonly on = { value: 0 }
  /** Asks the graphics card whether any water pixel was drawn. */
  private query: WebGLQuery | null = null
  private asking = false
  private seen = true
  mirror = true

  constructor(lakes: Lake[]) {
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        ...shared,
        uWaves: { value: waves() },
        uMirror: { value: this.target.texture },
        uMirrorOn: this.on
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      fog: true
    })
    for (const l of lakes)
      for (const ring of l.rings) {
        if (ring.length < 4) continue
        const o = ring[0]
        const pts = grow(ring.slice(0, -1), 14)
        const tris = THREE.ShapeUtils.triangulateShape(pts, [])
        const pos = new Float32Array(pts.length * 3)
        pts.forEach((p, i) => {
          pos[i * 3] = p.x - o[0]
          pos[i * 3 + 2] = p.y - o[1]
        })
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
        g.setIndex(tris.flatMap(t => [t[0], t[2], t[1]]))
        // Rings may run either way round, so make every triangle face up.
        const ix = g.index as THREE.BufferAttribute
        for (let i = 0; i < ix.count; i += 3) {
          const [a, b, c] = [ix.getX(i) * 3, ix.getX(i + 1) * 3, ix.getX(i + 2) * 3]
          const up =
            (pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) -
            (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2])
          if (up < 0) {
            const t = ix.getX(i + 1)
            ix.setX(i + 1, ix.getX(i + 2))
            ix.setX(i + 2, t)
          }
        }
        const mesh = new THREE.Mesh(g, this.material)
        mesh.position.set(o[0], l.level, o[1])
        mesh.updateMatrixWorld()
        mesh.layers.set(1)
        // Draw after the city, so hidden water costs nothing and counts as unseen.
        mesh.renderOrder = 2
        mesh.onBeforeRender = r => this.ask(r, mesh)
        mesh.onAfterRender = r => this.asked(r, mesh)
        this.group.add(mesh)
        this.lakes.push({ mesh, level: l.level, box: new THREE.Box3().setFromObject(mesh) })
        this.level ||= l.level
      }
  }

  private nearest: THREE.Mesh | null = null

  private ask(r: THREE.WebGLRenderer, mesh: THREE.Mesh) {
    if (mesh !== this.nearest || this.asking) return
    const gl = r.getContext() as WebGL2RenderingContext
    this.query ??= gl.createQuery()
    if (this.query) gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, this.query)
  }

  private asked(r: THREE.WebGLRenderer, mesh: THREE.Mesh) {
    if (mesh !== this.nearest || this.asking || !this.query) return
    const gl = r.getContext() as WebGL2RenderingContext
    gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE)
    this.asking = true
    this.drawn = true
  }
  private drawn = false
  private readonly shown: boolean[] = []

  /** Reads the answer once it is ready. Water outside the view was never drawn, so it counts as unseen. */
  private visible(r: THREE.WebGLRenderer) {
    if (this.asking && this.query) {
      const gl = r.getContext() as WebGL2RenderingContext
      if (gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) {
        this.seen = !!gl.getQueryParameter(this.query, gl.QUERY_RESULT)
        this.asking = false
      }
    } else if (!this.drawn) this.seen = false
    this.drawn = false
    return this.seen
  }

  /** Renders the mirrored skyline when a lake is close enough to matter. */
  reflect(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    cam: THREE.PerspectiveCamera,
    hide: THREE.Object3D[],
    city: { simplify(on: boolean): void }
  ) {
    let best = 900
    let level = 0
    for (const l of this.lakes) {
      const d = l.box.distanceToPoint(V.set(cam.position.x, l.level, cam.position.z))
      if (d < best) {
        best = d
        level = l.level
        this.nearest = l.mesh
      }
    }
    if (best < 900) this.level = level
    this.on.value = this.mirror && best < 900 && cam.position.y > level ? 1 : 0
    if (!this.on.value || !this.visible(renderer)) return
    const c = this.camera
    c.copy(cam, false)
    // three.js sets this flag lazily, which would overwrite the skewed plane below.
    Object.assign(c, { _reversedDepth: cam.reversedDepth })
    c.position.y = 2 * level - cam.position.y
    cam.getWorldDirection(V)
    V.y *= -1
    c.up.set(0, 1, 0)
    c.lookAt(V.add(c.position))
    c.near = 1
    // Nothing further than this shows through the ripples.
    c.far = 7000
    c.layers.set(0)
    c.layers.enable(LAYER.solid)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    // Clip everything below the surface with a skewed near plane.
    const plane = P.set(N.set(0, 1, 0), -level + 0.15).applyMatrix4(c.matrixWorldInverse)
    clipNear(c.projectionMatrix, plane, c.far, renderer.capabilities.reversedDepthBuffer)
    for (let i = 0; i < hide.length; i++) {
      this.shown[i] = hide[i].visible
      hide[i].visible = false
    }
    this.group.visible = false
    city.simplify(true)
    const auto = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(scene, c)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate = auto
    city.simplify(false)
    this.group.visible = true
    for (let i = 0; i < hide.length; i++) hide[i].visible = this.shown[i]
  }
}

/** Replaces the near plane of a projection matrix with an arbitrary view-space plane (Lengyel's method). */
function clipNear(m: THREE.Matrix4, plane: THREE.Plane, far: number, reversed: boolean) {
  const e = m.elements
  const c = C.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
  const q = Q.set((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, 0)
  if (reversed) {
    // Near maps to 1 here, so the third row is the w row minus the plane.
    q.w = 1 / far
    c.multiplyScalar(-1 / c.dot(q))
    e[2] = c.x
    e[6] = c.y
    e[10] = c.z - 1
    e[14] = c.w
    return
  }
  q.w = (1 + e[10]) / e[14]
  c.multiplyScalar(2 / c.dot(q))
  e[2] = c.x
  e[6] = c.y
  e[10] = c.z + 1
  e[14] = c.w
}

const V = new THREE.Vector3()
const N = new THREE.Vector3()
const P = new THREE.Plane()
const C = new THREE.Vector4()
const Q = new THREE.Vector4()
