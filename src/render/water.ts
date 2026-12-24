import * as THREE from 'three'
import type { Point, World } from '../world/data'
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
uniform sampler2D uWaves, uMirror, uMirrorSoft, uShore;
/** Whether the mirror is on, then the height of the lake it was drawn for. */
uniform vec2 uMirrorOn;
/** Half the projection scale: how much of the picture one radian covers. */
uniform vec2 uLens;
/** Corner of the shore map, then 1 / its size. */
uniform vec4 uShoreRect;
/** Wind and rain, each 0 to 1. */
uniform vec2 uAir;
uniform float uCalm;
uniform vec3 uSunDir, uSunColor;
uniform float uTime, uNight, uPixel;
${SKY_GLSL}
${HAZE_GLSL}
const vec2 WIND = vec2(0.8, -0.6);
/** Ripple slopes at one scale. Crests run longer across the wind than along it. */
vec2 ripples(vec2 p, float size, float speed) {
  vec2 q = vec2(dot(p, vec2(0.6, 0.8)) * 0.55, dot(p, WIND) - uTime * speed) / size;
  vec2 s = texture2D(uWaves, q).rg * 2.0 - 1.0;
  return vec2(0.6, 0.8) * s.x * 0.55 + WIND * s.y;
}
void main() {
  vec2 p = vWorld.xz;
  vec3 eye = cameraPosition - vWorld;
  float dist = length(eye);
  vec3 v = eye / dist;
  float shore = texture2D(uShore, (p - uShoreRect.xy) * uShoreRect.zw).r * 64.0;
  // Gusts ruffle some of the lake and leave the rest calm. Banks and houses shelter the edge.
  float gust = texture2D(uWaves, p / 410.0 + uTime * vec2(-0.0011, 0.0008)).b * 0.6
    + texture2D(uWaves, p.yx / 131.0 + uTime * vec2(0.0019, -0.0013)).b * 0.4;
  float sigma = mix(0.035, 0.13, smoothstep(0.38, 0.6, gust)) * (0.65 + uAir.x * 1.1) * mix(0.55, 1.0, smoothstep(2.0, 50.0, shore)) * (1.0 - uCalm) + uAir.y * 0.05;
  vec2 w = ripples(p, 21.0, 0.55) * 0.55 + ripples(p.yx + 3.7, 6.3, 0.42) * 0.8;
  if (dist < 160.0) w += ripples(p, 1.9, 0.3) * 0.7 * smoothstep(160.0, 60.0, dist);
  if (dist < 40.0) w += ripples(p.yx - 1.3, 0.62, 0.2) * 0.75 * smoothstep(40.0, 8.0, dist);
  w *= sigma * 3.1;
  if (uAir.y > 0.02 && dist < 45.0) {
    // Raindrops leave rings.
    vec2 cell = floor(p * 2.2), f = fract(p * 2.2) - 0.5;
    float r = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453), age = fract(uTime * 1.2 + r * 9.0), l = length(f);
    w += f / (l + 0.05) * sin((l - age * 0.5) * 38.0) * smoothstep(0.1, 0.0, abs(l - age * 0.5)) * (1.0 - age) * 0.5 * uAir.y * smoothstep(45.0, 20.0, dist);
  }
  // Ripples smaller than a pixel blur the reflection instead of bending it.
  float lost = smoothstep(0.03, 1.4, dist * uPixel / max(v.y, 0.04));
  float rough = sigma * (0.3 + 0.7 * lost);
  vec3 n = normalize(vec3(w.x, 1.0, w.y));
  float graze = 1.0 - clamp(dot(n, v), 0.0, 1.0);
  // Rough water reflects far less at a low angle than a flat mirror (Bruneton's average over all the facets).
  float f = 0.02 + 0.98 * pow(graze, 5.0 * exp(-2.69 * rough)) / (1.0 + 22.7 * pow(rough, 1.5));
  vec3 r = reflect(-v, n);
  // The facets you see lean towards you, so they mirror a higher and darker part of the sky.
  float up = abs(r.y) + rough * 1.5 * (1.0 - v.y);
  float s = max(dot(normalize(r.xz + 1e-5), normalize(uSunDir.xz + 1e-5)), 0.0);
  vec3 sky = mix(uSkyHigh, mix(uHaze, uHazeSun, s * s * s), exp(-up * 4.5));
  // After dark the lit city hangs as a warm band over the far bank. Without the mirror it also stands in for the lamps.
  sky += vec3(0.055, 0.032, 0.015) * exp(-up * 8.5) * uNight * (uMirrorOn.x > 0.5 ? 0.6 : 1.1);
  float hidden = 0.0;
  if (uMirrorOn.x > 0.5 && abs(vWorld.y - uMirrorOn.y) < 0.6) {
    vec2 uv = vClip.xy / vClip.w * 0.5 + 0.5;
    uv.y = 1.0 - uv.y;
    vec2 to = v.xz / max(length(v.xz), 1e-3);
    // A slope towards you lifts the reflected ray by twice its angle. A sideways slope counts less the lower you look.
    uv += vec2(dot(w, vec2(-to.y, to.x)) * (0.15 + v.y), dot(w, to)) * 2.0 * uLens;
    uv = clamp(uv, 0.002, 0.998);
    vec4 m = mix(texture2D(uMirror, uv), texture2D(uMirrorSoft, clamp(uv + vec2(0.0, rough * uLens.y), 0.002, 0.998)), smoothstep(0.015, 0.06, rough));
    // Bulbs are far brighter than the picture can hold, so their streaks need a lift.
    sky = sky * (1.0 - m.a) + m.rgb * (1.0 + uNight * 1.6);
    hidden = m.a;
  }
  // Clear navy in the middle, and green-brown over silt and weed by the banks.
  float edge = exp(-shore / 11.0);
  vec3 deep = mix(vec3(0.011, 0.028, 0.036), vec3(0.040, 0.050, 0.024), edge * 0.85);
  if (edge > 0.05) deep = mix(deep, vec3(0.016, 0.030, 0.008), smoothstep(0.5, 0.64, texture2D(uWaves, p / 37.0).b) * smoothstep(0.05, 0.4, edge) * 0.8);
  vec3 body = deep * (uHaze * 1.1 + uSunColor * max(uSunDir.y, 0.0) * 0.32);
  vec3 col = mix(body, sky, f);
  // Sun glitter: the share of facets that tilt exactly right to flash at you (Cox and Munk).
  vec3 h = normalize(v + uSunDir);
  vec2 miss = h.xz / max(h.y, 0.05) - w;
  float spread = rough * rough * 0.7 + 0.0005;
  float flash = exp(-dot(miss, miss) / (2.0 * spread)) / (6.2832 * spread);
  if (flash > 0.001) {
    float hy = h.y * h.y;
    float fh = 0.02 + 0.98 * pow(1.0 - clamp(dot(v, h), 0.0, 1.0), 5.0);
    // Far off, single flashes still show as sparks.
    float spark = smoothstep(0.62, 0.8, texture2D(uWaves, p / 5.3 + uTime * vec2(0.05, -0.04), -2.5).b);
    col += uSunColor * min(3.1416 * fh * flash / (4.0 * max(v.y, 0.1) * hy * hy), 2.6) * mix(0.55 + spark, 0.2 + 3.0 * spark, lost) * (1.0 - hidden);
  }
  gl_FragColor = vec4(col, 1.0);
  gl_FragColor.rgb = haze(col, vWorld - cameraPosition, vFogDepth, fogDensity);
}`

/** Smears the mirror up and down, as a field of small ripples does. Alpha marks what is not sky. */
const SMEAR = /* glsl */ `
varying vec2 vUv;
uniform sampler2D t;
uniform float reach;
void main() {
  vec4 c = vec4(0.0);
  float sum = 0.0;
  for (int i = -6; i <= 6; i++) {
    float k = float(i) / 6.0, g = exp(-k * k * 2.2);
    c += textureLod(t, clamp(vUv + vec2(0.0, k * reach), 0.002, 0.998), 2.0) * g;
    sum += g;
  }
  gl_FragColor = c / sum;
}`

/** Tileable ripples built from summed sine waves: slopes in red and green, and height in blue. */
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
      d[i * 4 + 2] = 128 + Math.max(-127, Math.min(127, h[i] * 64))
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

/** Distance from the shore out to 64 m, for the whole map. Land reads 0. */
function shoreMap(w: World) {
  const d = new Uint8Array(w.fw * w.fh)
  for (let i = 0; i < d.length; i++) d[i] = Math.min(255, Math.max(0, -w.shore[i] * 4))
  const t = new THREE.DataTexture(d, w.fw, w.fh, THREE.RedFormat)
  t.unpackAlignment = 1
  t.minFilter = t.magFilter = THREE.LinearFilter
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
  private readonly target = new THREE.WebGLRenderTarget(512, 288, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter
  })
  private readonly soft = new THREE.WebGLRenderTarget(256, 144, {
    type: THREE.HalfFloatType,
    depthBuffer: false
  })
  private readonly smear = new THREE.ShaderMaterial({
    vertexShader:
      'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: SMEAR,
    uniforms: { t: { value: this.target.texture }, reach: { value: 0.1 } },
    depthTest: false,
    depthWrite: false
  })
  private readonly quad = new THREE.Mesh(
    new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)
    ),
    this.smear
  )
  private readonly camera = new THREE.PerspectiveCamera()
  private readonly lakes: { mesh: THREE.Mesh; level: number; box: THREE.Box3 }[] = []
  /** Height of the lake surface nearest the camera, which is where mist settles. */
  level = 0
  private readonly on = { value: new THREE.Vector2() }
  private readonly lens = { value: new THREE.Vector2(0.5, 0.87) }
  /** Wind and rain, each 0 to 1. They roughen the water. */
  readonly air = new THREE.Vector2(0.15, 0)
  private readonly still = { value: 0 }
  /** Asks the graphics card whether any water pixel was drawn. */
  private query: WebGLQuery | null = null
  private asking = false
  private seen = true
  mirror = true

  constructor(world: World) {
    const { x0, z0, fstep, lakes } = world.h
    this.quad.frustumCulled = false
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        ...shared,
        uWaves: { value: waves() },
        uMirror: { value: this.target.texture },
        uMirrorSoft: { value: this.soft.texture },
        uMirrorOn: this.on,
        uLens: this.lens,
        uAir: { value: this.air },
        uCalm: this.still,
        uShore: { value: shoreMap(world) },
        // Samples sit on the grid points, so the picture starts half a step before the first one.
        uShoreRect: {
          value: new THREE.Vector4(
            x0 - fstep / 2,
            z0 - fstep / 2,
            1 / (world.fw * fstep),
            1 / (world.fh * fstep)
          )
        }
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

  /** How far the ripples have died down, 0 to 1. */
  set calm(v: number) {
    this.still.value = v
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
    this.on.value.set(this.mirror && best < 900 && cam.position.y > level ? 1 : 0, level)
    this.lens.value.set(cam.projectionMatrix.elements[0] / 2, cam.projectionMatrix.elements[5] / 2)
    if (!this.on.value.x || !this.visible(renderer)) return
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
    // Sky stays clear in the mirror, so the water can draw its own rough reflection of it.
    const alpha = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(scene, c)
    this.smear.uniforms.reach.value =
      (0.05 + this.air.x * 0.1) * (1 - this.still.value * 0.5) * 2.4 * this.lens.value.y
    renderer.setRenderTarget(this.soft)
    renderer.render(this.quad, c)
    renderer.setRenderTarget(null)
    renderer.setClearAlpha(alpha)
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
