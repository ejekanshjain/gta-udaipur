import * as THREE from 'three'
import { COVER, type Point, type World } from '../world/data'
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
uniform sampler2D uWaves, uMirror, uMirrorSoft, uShore, uBanks;
/** Whether the mirror is on, the height of the lake it was drawn for, and how wide the soft mirror is smeared, in radians. */
uniform vec3 uMirrorOn;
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
vec2 ripples(vec2 p, float size, float speed, float sharp) {
  vec2 q = vec2(dot(p, vec2(0.6, 0.8)) * 0.55, dot(p, WIND) - uTime * speed) / size;
  vec2 s = texture2D(uWaves, q, sharp).rg * 2.0 - 1.0;
  return vec2(0.6, 0.8) * s.x * 0.55 + WIND * s.y;
}
float shoreAt(vec2 p) {
  return texture2D(uShore, (p - uShoreRect.xy) * uShoreRect.zw).r * 64.0;
}
void main() {
  vec2 p = vWorld.xz;
  vec3 eye = cameraPosition - vWorld;
  float dist = length(eye);
  vec3 v = eye / dist;
  vec2 to = v.xz / max(length(v.xz), 1e-3);
  float shore = shoreAt(p);
  // Gusts ruffle some of the lake more than the rest. Banks and houses shelter the edge.
  float gust = texture2D(uWaves, p / 410.0 + uTime * vec2(-0.0011, 0.0008)).b * 0.6
    + texture2D(uWaves, p.yx / 131.0 + uTime * vec2(0.0019, -0.0013)).b * 0.4;
  float sigma = mix(0.095, 0.17, smoothstep(0.36, 0.62, gust)) * (0.65 + uAir.x * 1.1) * mix(0.55, 1.0, smoothstep(2.0, 50.0, shore)) * (1.0 - uCalm) + uAir.y * 0.05;
  // A lake this small never builds the steep seas of open water.
  sigma = min(sigma, 0.2);
  // Seen at a low angle a pixel is far longer than it is wide. Sampling for its width keeps the ripples as fine dashes.
  float sharp = max(log2(max(v.y, 0.09)) * 0.75, -2.6);
  vec2 w = ripples(p, 11.0, 0.5, sharp) * 0.4 + ripples(p.yx + 3.7, 4.1, 0.38, sharp) * 0.8;
  if (dist < 260.0) w += ripples(p, 1.3, 0.27, sharp) * 0.75 * smoothstep(260.0, 90.0, dist);
  if (dist < 40.0) w += ripples(p.yx - 1.3, 0.47, 0.18, 0.0) * 0.7 * smoothstep(40.0, 8.0, dist);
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
  float dull = sigma * (0.65 + 0.35 * lost);
  // Crests also hide the troughs behind them, which takes a little more.
  float f = 0.02 + 0.86 * pow(graze, 5.0 * exp(-2.69 * dull)) / (1.0 + 22.7 * pow(dull, 1.5));
  vec3 r = reflect(-v, n);
  // At a low angle you see more of the facets that lean towards you, so they mirror a higher and bluer part of the sky.
  float lift = 1.6 * sigma * min(1.0, sigma / max(v.y, 0.01));
  float up = abs(r.y) + lift;
  float s = max(dot(normalize(r.xz + 1e-5), normalize(uSunDir.xz + 1e-5)), 0.0);
  // Only the flattest facets catch the pale band at the horizon.
  vec3 sky = mix(uSkyHigh, mix(uHaze, uHazeSun, s * s * s) * 0.8, exp(-up * 7.0));
  float lean = dot(w, to);
  float hidden = 0.0;
  if (uMirrorOn.x > 0.5 && abs(vWorld.y - uMirrorOn.y) < 0.6) {
    // How far the mirrored bank lies past this point: one look ahead on the shore map tells a bank from open water.
    float near = max(shore, 4.0), next = shoreAt(p - to * near), open = smoothstep(0.35, 1.0, next / near);
    float ahead = near + next + open * open * 300.0;
    // A ripple bends the image of a far house a long way and the image of a wall beside it hardly at all.
    float par = ahead / (dist + ahead);
    vec2 uv = vClip.xy / vClip.w * 0.5 + 0.5;
    uv.y = 1.0 - uv.y;
    // A slope towards you lifts the reflected ray by twice its angle. A sideways slope counts less the lower you look.
    uv += vec2(dot(w, vec2(-to.y, to.x)) * (0.15 + v.y) * 2.0, lean * 2.0 + lift) * par * uLens;
    float wide = 2.0 * rough * par;
    vec4 m = texture2D(uMirror, clamp(uv, 0.002, 0.998));
    if (wide > uMirrorOn.z * 0.2) {
      // The soft mirror is smeared by a fixed width. Rougher water spreads the image further, so it thins out.
      vec4 soft = texture2D(uMirrorSoft, clamp(uv, 0.002, 0.998));
      m = mix(m, soft, smoothstep(0.2, 0.8, wide / uMirrorOn.z)) * min(1.0, 1.3 * uMirrorOn.z / wide);
    }
    sky = sky * (1.0 - m.a) + m.rgb;
    hidden = m.a;
  }
  if (uNight > 0.05 || uMirrorOn.x < 0.5) {
    float turn = to.y / (abs(to.x) + abs(to.y));
    // The bearing as a share of the full turn, without the cost of an arc tangent.
    turn = (to.x < 0.0 ? 3.0 - turn : 1.0 + turn) * 0.25;
    vec4 bank = texture2D(uBanks, vec2(turn, 0.5));
    float far = bank.g * 2000.0 - dist * length(v.xz);
    // The lit city hangs as a warm band over the far bank.
    sky += vec3(0.04, 0.024, 0.011) * exp(-up * 8.5) * uNight * (0.25 + bank.r) * (1.0 - hidden);
    if (bank.r > 0.02 && far > 4.0) {
      if (uMirrorOn.x < 0.5) {
        // Without the mirror, houses on the bank still show as a band of wall in the facets that look low enough.
        float top = bank.b * 64.0 / far;
        float seen = bank.r * smoothstep(top + 1.5 * sigma, top - 1.5 * sigma, v.y + 2.0 * lean + lift);
        vec3 wall = vec3(0.6, 0.53, 0.44) * (uSunColor * max(dot(uSunDir.xz, to), 0.0) * 0.3 + uHaze * 0.5 + vec3(0.03, 0.022, 0.014) * uNight);
        sky = mix(sky, wall, seen);
        hidden = seen;
      }
      if (uNight > 0.05) {
        // Lamps and windows draw long streaks towards you. They are too small and bright for the mirror.
        // Sideways slopes shake each streak from side to side.
        float cellAt = turn * 520.0 + dot(w, vec2(-to.y, to.x)) / sigma * 0.22, cell = floor(cellAt);
        vec3 rnd = fract(sin(cell * vec3(12.9898, 78.233, 37.719)) * 43758.5453);
        // Lamps stand in groups along a ghat, with dark stretches between them.
        float lit = step(0.62 - 0.3 * sin(cell * 0.21) * sin(cell * 0.057 + 1.3), rnd.x);
        // A lamp at this height shows where a facet lifts the reflected ray onto it.
        float miss = (2.5 + rnd.y * 9.0) / far - v.y - 2.0 * lean;
        float reach = 2.0 * sigma + 0.012;
        float line = smoothstep(0.5, 0.1, abs(fract(cellAt) - 0.5)) * lit;
        vec3 lamp = mix(vec3(1.0, 0.6, 0.26), vec3(0.95, 0.9, 0.8), step(0.82, rnd.z));
        sky += lamp * line * exp(-miss * miss / (2.0 * reach * reach)) * (0.002 + 0.016 * rnd.z * rnd.z) / reach * bank.r * uNight;
      }
    }
  }
  // Clear navy in the middle, and green-brown over silt and weed by the banks.
  float edge = exp(-shore / 11.0);
  vec3 deep = mix(vec3(0.011, 0.028, 0.036), vec3(0.040, 0.050, 0.024), edge * 0.85);
  if (edge > 0.05) deep = mix(deep, vec3(0.016, 0.030, 0.008), smoothstep(0.5, 0.64, texture2D(uWaves, p / 37.0).b) * smoothstep(0.05, 0.4, edge) * 0.8);
  // The whole sky lights the water from above, so its depths stay blue when the horizon turns gold.
  vec3 body = deep * (uHaze * 0.6 + uSkyHigh * 0.9 + uSunColor * max(uSunDir.y, 0.0) * 0.32);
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
/** How far to smear, then the mip level to read. */
uniform vec2 reach;
void main() {
  vec4 c = vec4(0.0);
  float sum = 0.0;
  for (int i = -6; i <= 6; i++) {
    float k = float(i) / 6.0, g = exp(-k * k * 2.2);
    c += textureLod(t, clamp(vUv + vec2(0.0, k * reach.x), 0.002, 0.998), reach.y) * g;
    sum += g;
  }
  gl_FragColor = c / sum;
}`

/** Bearings around the camera on the map of lit banks. */
const BEARINGS = 128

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
    uniforms: { t: { value: this.target.texture }, reach: { value: new THREE.Vector2(0.1, 2) } },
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
  private readonly on = { value: new THREE.Vector3() }
  /** For each bearing from the camera: how brightly the bank is lit, its distance over 2 km, and its skyline over 64 m. */
  private readonly banks = new Uint8Array(BEARINGS * 4)
  private readonly bankMap = new THREE.DataTexture(this.banks, BEARINGS, 1)
  private readonly scanned = new THREE.Vector2(1e9, 1e9)
  private readonly lens = { value: new THREE.Vector2(0.5, 0.87) }
  /** Wind and rain, each 0 to 1. They roughen the water. */
  readonly air = new THREE.Vector2(0.15, 0)
  private readonly still = { value: 0 }
  /** Asks the graphics card whether any water pixel was drawn. */
  private query: WebGLQuery | null = null
  private asking = false
  private seen = true
  mirror = true

  constructor(private readonly world: World) {
    const { x0, z0, fstep, lakes } = world.h
    this.bankMap.wrapS = THREE.RepeatWrapping
    this.bankMap.minFilter = this.bankMap.magFilter = THREE.LinearFilter
    this.quad.frustumCulled = false
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        ...shared,
        uWaves: { value: waves() },
        uMirror: { value: this.target.texture },
        uMirrorSoft: { value: this.soft.texture },
        uMirrorOn: this.on,
        uBanks: { value: this.bankMap },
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

  /** Looks along every bearing for the bank across the water and notes how built-up it is. */
  private scan(from: THREE.Vector3) {
    if (Math.abs(from.x - this.scanned.x) + Math.abs(from.z - this.scanned.y) < 12) return
    this.scanned.set(from.x, from.z)
    const w = this.world
    for (let i = 0; i < BEARINGS; i++) {
      // The same bearing as in the water shader, which points from the water to the camera.
      const turn = ((i + 0.5) / BEARINGS) * 4
      const t = turn < 2 ? turn - 1 : 3 - turn
      const l = Math.hypot(1 - Math.abs(t), t)
      const dx = ((turn < 2 ? -1 : 1) * (1 - Math.abs(t))) / l
      const dz = -t / l
      let d = 0
      let wet = false
      for (let k = 0; k < 90 && d < 2000; k++) {
        const s = w.shoreAt(from.x + dx * d, from.z + dz * d)
        if (s < -1) wet = true
        else if (wet && s >= 0) break
        d += Math.max(6, Math.abs(s) * 0.9)
      }
      let lit = 0
      let rise = 0
      if (wet && d < 2000) {
        const near = w.waterLevel(from.x + dx * (d - 4), from.z + dz * (d - 4))
        const level = Number.isFinite(near) ? near : this.level
        for (const inland of [12, 40, 90, 160]) {
          const x = from.x + dx * (d + inland)
          const z = from.z + dz * (d + inland)
          lit = Math.max(lit, LIT[w.coverAt(x, z)] ?? 0)
          rise = Math.max(rise, w.rawHeight(x, z) - level)
        }
      }
      this.banks[i * 4] = lit * 255
      this.banks[i * 4 + 1] = Math.min(255, (d / 2000) * 255)
      // Houses stand about 12 m above the slope they are built on.
      this.banks[i * 4 + 2] = THREE.MathUtils.clamp(rise + 12, 0, 63) * 4
    }
    this.bankMap.needsUpdate = true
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
    // The soft mirror is smeared for a typical ripple, seen halfway to the far bank.
    const lens = cam.projectionMatrix.elements[5] / 2
    const typical = 0.12 * (0.65 + this.air.x * 1.1) * (1 - this.still.value) + this.air.y * 0.05
    const reach = Math.min(0.45, 2.5 * typical * lens)
    this.smear.uniforms.reach.value.set(reach, THREE.MathUtils.clamp(Math.log2(reach * 48), 1, 4))
    this.on.value.set(
      this.mirror && best < 900 && cam.position.y > level ? 1 : 0,
      level,
      (reach * 0.48) / lens
    )
    this.lens.value.set(cam.projectionMatrix.elements[0] / 2, lens)
    if (best < 900 && (!this.mirror || shared.uNight.value > 0.05)) this.scan(cam.position)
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

/** How brightly a bank is lit after dark, by its land cover. */
const LIT: Record<number, number> = { [COVER.urban]: 1, [COVER.suburb]: 0.55, [COVER.paved]: 0.5 }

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
