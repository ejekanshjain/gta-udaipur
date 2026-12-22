import * as THREE from 'three'
import { shared } from './shared'

interface Phase {
  /** Sun height, -1 to 1. */
  h: number
  top: THREE.Color
  low: THREE.Color
  sun: THREE.Color
  sunPower: number
  ambient: number
  fog: number
}

const phase = (
  h: number,
  top: string,
  low: string,
  sun: string,
  sunPower: number,
  ambient: number,
  fog: number
): Phase => ({
  h,
  top: new THREE.Color(top),
  low: new THREE.Color(low),
  sun: new THREE.Color(sun),
  sunPower,
  ambient,
  fog
})

/** Udaipur light through the day: dusty gold at the horizon, pale blue at noon, violet dusk. */
const PHASES = [
  phase(-0.3, '#0a1226', '#1c2a44', '#8fa6d8', 0.5, 1.5, 0.00011),
  phase(-0.1, '#26345c', '#8a6a66', '#8fa6d8', 0.3, 1.2, 0.00013),
  phase(0.0, '#4c6591', '#f0a56a', '#ff8a4a', 0.7, 0.8, 0.00014),
  phase(0.13, '#5d84ad', '#e9cba6', '#ffbf80', 2.2, 1.15, 0.00012),
  phase(0.35, '#5088bd', '#d6d9d4', '#ffe6c4', 3.2, 1.45, 0.0001),
  phase(1.0, '#4a86bf', '#cbd8dd', '#fff4e2', 3.7, 1.6, 0.00009)
]

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p;
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_Position.z = 0.0;
  #else
    gl_Position.z = gl_Position.w * 0.999999;
  #endif
}`

const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uSkyTop, uSkyLow, uSunDir, uSunColor;
uniform float uTime, uNight, uCloud;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  vec3 c = mix(uSkyLow, uSkyTop, pow(clamp(up * 1.9, 0.0, 1.0), 0.55));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunColor * (pow(s, 8.0) * 0.05 + pow(s, 90.0) * 0.16) * (1.0 - uNight * 0.7);
  if (d.y > 0.02) {
    vec2 p = d.xz / (d.y + 0.12) * 1.15 + uTime * 0.004;
    float n = fbm(p);
    float k = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.34, n) * smoothstep(0.02, 0.2, d.y);
    float light = fbm(p + uSunDir.xz * 0.18);
    vec3 cc = mix(uSunColor * 0.30 + uSkyLow * 0.75, uSkyTop * 0.55 + uSkyLow * 0.35, smoothstep(0.35, 0.75, light));
    c = mix(c, cc, k * 0.85);
  }
  if (uNight > 0.4) {
    vec2 g = vec2(atan(d.z, d.x) * 90.0, d.y * 130.0);
    float st = h21(floor(g));
    float tw = step(0.9955, st) * smoothstep(0.16, 0.0, length(fract(g) - 0.5));
    c += tw * (uNight - 0.4) * 1.6 * smoothstep(0.05, 0.3, d.y);
  }
  c += uSunColor * smoothstep(0.99955, 0.9998, s) * mix(7.0, 1.2, uNight);
  gl_FragColor = vec4(c, 1.0);
}`

/** Sun, moon, ambient light, haze, and the sky dome, all driven by the hour of the day. */
export class Sky {
  readonly mesh: THREE.Mesh
  readonly sun = new THREE.DirectionalLight('#fff', 3)
  readonly ambient = new THREE.HemisphereLight('#fff', '#8a7a62', 1)
  readonly fog = new THREE.FogExp2('#cfd9dc', 0.0001)
  private readonly cloud = { value: 0.42 }
  /** Local time in hours. */
  hour = 16.5
  haze = 1

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(100, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uCloud: this.cloud },
        vertexShader: VERT,
        fragmentShader: FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = -10
    scene.add(this.mesh, this.sun, this.sun.target, this.ambient)
    scene.fog = this.fog
    this.sun.castShadow = true
  }

  set clouds(v: number) {
    this.cloud.value = v
  }

  setShadow(size: number, reach: number) {
    const s = this.sun.shadow
    this.sun.castShadow = size > 0
    if (!size) return
    if (s.mapSize.x !== size) {
      s.mapSize.set(size, size)
      s.map?.dispose()
      s.map = null
    }
    s.camera.left = s.camera.bottom = -reach
    s.camera.right = s.camera.top = reach
    s.camera.near = 1
    s.camera.far = 520
    s.bias = -0.0004
    s.normalBias = 0.05
    s.camera.updateProjectionMatrix()
  }

  /** Moves the sun, blends colours, and centres the shadow on a point. */
  update(center: THREE.Vector3) {
    const a = ((this.hour - 6) / 12) * Math.PI
    const h = Math.sin(a)
    // The sun crosses the southern sky (+z), since Udaipur is at 24.6° north.
    const dir = shared.uSunDir.value.set(Math.cos(a), Math.sin(a) * 0.86, 0.5).normalize()
    let i = 0
    while (i < PHASES.length - 2 && h > PHASES[i + 1].h) i++
    const p = PHASES[i]
    const q = PHASES[i + 1]
    const t = Math.max(0, Math.min(1, (h - p.h) / (q.h - p.h)))
    const mix = (k: 'sunPower' | 'ambient' | 'fog') => p[k] + (q[k] - p[k]) * t
    shared.uNight.value = Math.max(0, Math.min(1, (0.06 - h) / 0.16))
    shared.uSkyTop.value.lerpColors(p.top, q.top, t)
    shared.uSkyLow.value.lerpColors(p.low, q.low, t)
    shared.uSunColor.value.lerpColors(p.sun, q.sun, t)
    // After dark the light comes from a moon on the opposite side.
    if (h < -0.03) dir.set(-Math.cos(a) * 0.6, 0.62, 0.5).normalize()
    this.sun.color.copy(shared.uSunColor.value)
    this.sun.intensity = mix('sunPower')
    this.ambient.color.lerpColors(shared.uSkyTop.value, shared.uSkyLow.value, 0.55)
    this.ambient.groundColor
      .copy(shared.uSunColor.value)
      .lerp(shared.uSkyLow.value, 0.5)
      .multiply(GROUND)
    this.ambient.intensity = mix('ambient') * 1.9
    this.fog.color.copy(shared.uSkyLow.value).lerp(shared.uSkyTop.value, 0.12)
    this.fog.density = mix('fog') * this.haze
    const cam = this.sun.shadow.camera
    const texel = (cam.right - cam.left) / this.sun.shadow.mapSize.x
    // Snapping the shadow box to whole texels stops edges from shimmering as you move.
    ORIGIN.lookAt(dir, ZERO, UP)
    INV.copy(ORIGIN).invert()
    V.copy(center).applyMatrix4(INV)
    V.x = Math.round(V.x / texel) * texel
    V.y = Math.round(V.y / texel) * texel
    V.applyMatrix4(ORIGIN)
    this.sun.target.position.copy(V)
    this.sun.position.copy(V).addScaledVector(dir, 260)
  }
}

const GROUND = new THREE.Color('#c2ab88')
const ORIGIN = new THREE.Matrix4()
const INV = new THREE.Matrix4()
const V = new THREE.Vector3()
const ZERO = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
