import * as THREE from 'three'
import { SKY_GLSL, shared } from './shared'
import { SKIES } from './skies'

interface Phase {
  /** Sun height in degrees. */
  h: number
  sky: number
  gain: number
  sun: THREE.Color
  /** Strength of the sun, or of the moon after dark. */
  power: number
  fog: number
  exposure: number
}

const phase = (
  h: number,
  sky: number,
  gain: number,
  sun: string,
  power: number,
  fog: number,
  exposure: number
): Phase => ({ h, sky, gain, sun: new THREE.Color(sun), power, fog, exposure })

/** The day in Udaipur, from deep night to noon. */
const PHASES = [
  phase(-16, 0, 0.02, '#9db4e8', 0.22, 0.00009, 2.6),
  phase(-7, 0, 0.16, '#9db4e8', 0.12, 0.00011, 1.7),
  phase(1.5, 1, 0.62, '#ff8d4a', 1.4, 0.00013, 0.82),
  phase(15, 2, 1.0, '#ffc58c', 5.8, 0.00012, 0.54),
  phase(42, 3, 1.05, '#fff0dc', 7.8, 0.00009, 0.44),
  phase(90, 3, 1.1, '#fff5e8', 8.4, 0.00008, 0.42)
]

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  #ifdef USE_REVERSED_DEPTH_BUFFER
    gl_Position.z = 0.0;
  #else
    gl_Position.z = gl_Position.w * 0.999999;
  #endif
}`

const FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uSunDir, uSunColor, uHaze, uHazeSun;
uniform float uNight, uDisc;
uniform vec3 uBounce;
${SKY_GLSL}
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyPhoto(d);
  // Dust hangs low over the city, so the horizon melts into the haze that covers the hills.
  float s = max(dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz + 1e-5)), 0.0);
  vec3 hz = mix(uHaze, uHazeSun, s * s * s);
  c = mix(hz, c, smoothstep(-0.01, 0.16, d.y));
  if (uNight > 0.3 && d.y > 0.0) {
    vec3 q = d * 240.0;
    vec3 id = floor(q);
    float st = h21(id.xy + id.z * 17.3);
    float r = length(fract(q) - 0.5);
    c += vec3(0.75, 0.85, 1.0) * step(0.9965, st) * smoothstep(0.32, 0.0, r) * (uNight - 0.3) * 0.35 * smoothstep(0.02, 0.35, d.y) * (1.0 - uCloudy) * (0.3 + 0.7 * h21(id.yz));
  }
  float m = dot(d, uSunDir);
  float disc = smoothstep(0.99988, 0.99996, m);
  disc *= 1.0 - uCloudy;
  c += uSunColor * (disc * mix(9.0, 5.0, uNight) + pow(max(m, 0.0), 900.0) * 0.12) * uDisc;
  // Only light probes see below the horizon: sunlit dust and walls glow back into the shade.
  if (d.y < 0.0) c = mix(c, uBounce, smoothstep(0.0, -0.08, d.y));
  gl_FragColor = vec4(c, 1.0);
}`

/** Loads one square-root encoded sky photo. */
async function photo(name: string) {
  const t = await new THREE.TextureLoader().loadAsync(`/skies/${name}.webp`)
  t.wrapS = THREE.RepeatWrapping
  t.colorSpace = THREE.NoColorSpace
  t.minFilter = THREE.LinearFilter
  t.generateMipmaps = false
  return t
}

/** Sun, moon, ambient light, haze, and the sky dome, all driven by the hour of the day. */
export class Sky {
  readonly mesh: THREE.Mesh
  readonly sun = new THREE.DirectionalLight('#fff', 3)
  readonly fog = new THREE.FogExp2('#cfd9dc', 0.0001)
  private readonly disc = { value: 1 }
  private readonly bounce = { value: new THREE.Color() }
  private readonly pmrem: THREE.PMREMGenerator
  private readonly domeScene = new THREE.Scene()
  private env: THREE.WebGLRenderTarget | null = null
  private envAt = 1e9
  private envAir = 0
  /** Local time in hours. */
  hour = 16.5
  /** Share of the sky under cloud, dry haze, low mist, and blown dust, each 0 to 1. The weather sets them. */
  cloud = 0
  haze = 0
  mist = 0
  dust = 0
  exposure = 0.5

  constructor(
    private readonly scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    private readonly photos: THREE.Texture[]
  ) {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared, uDisc: this.disc, uBounce: this.bounce },
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    })
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), material)
    this.mesh.frustumCulled = false
    // Last of the solid things, so only pixels that still show sky pay for it.
    this.mesh.renderOrder = 1.5
    this.domeScene.add(new THREE.Mesh(this.mesh.geometry, material))
    this.pmrem = new THREE.PMREMGenerator(renderer)
    scene.add(this.mesh, this.sun, this.sun.target)
    scene.fog = this.fog
    this.sun.castShadow = true
    // Any layer above 0 makes three.js use this list, which leaves out the static city. Its shadows are cached.
    this.sun.shadow.camera.layers.enable(6)
  }

  static async load(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    return new Sky(scene, renderer, await Promise.all(SKIES.map(s => photo(s.name))))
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
    s.bias = -0.00006
    s.normalBias = 0.03
    s.radius = 1.6
    s.camera.updateProjectionMatrix()
  }

  /** Moves the sun, blends the skies, and centres the shadow on a point. */
  update(center: THREE.Vector3) {
    const a = ((this.hour - 6) / 12) * Math.PI
    const h = Math.sin(a) * 66
    const el = (h * Math.PI) / 180
    // East is +x. The sun crosses the southern sky (+z), since Udaipur is at 24.6 degrees north.
    const az = Math.atan2(0.55 * Math.max(0.12, Math.sin(a)), Math.cos(a))
    const dir = shared.uSunDir.value
    let i = 0
    while (i < PHASES.length - 2 && h > PHASES[i + 1].h) i++
    const p = PHASES[i]
    const q = PHASES[i + 1]
    const t = THREE.MathUtils.clamp((h - p.h) / (q.h - p.h), 0, 1)
    const mix = (x: number, y: number) => x + (y - x) * t
    shared.uNight.value = THREE.MathUtils.clamp((3 - h) / 9, 0, 1)
    shared.uSkyA.value = this.photos[p.sky]
    shared.uSkyB.value = this.photos[q.sky]
    shared.uSkyMix.value = t
    shared.uSkyGain.value.set(p.gain, q.gain)
    shared.uSkyTurn.value = az
    // Thin cloud leaves the sun out. Past half cover the sky greys over.
    const wet = THREE.MathUtils.smoothstep(this.cloud, 0.3, 1)
    const day = THREE.MathUtils.clamp((h + 6) / 16, 0.02, 1)
    shared.uSkyC.value = this.photos[4]
    shared.uCloudy.value = wet
    shared.uCloudyGain.value = day * 0.5
    if (h > -3) dir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))
    // After dark a high moon takes over.
    else dir.set(-0.45, 0.72, 0.52)
    dir.normalize()
    // Fade through zero while the light swaps from sun to moon.
    const swap = THREE.MathUtils.clamp(Math.abs(h + 3) / 3, 0, 1)
    this.sun.color.lerpColors(p.sun, q.sun, t)
    this.sun.intensity = mix(p.power, q.power) * swap * (1 - wet * 0.9) * (1 - this.dust * 0.75)
    shared.uSunColor.value.copy(this.sun.color).multiplyScalar(this.sun.intensity)
    this.exposure = mix(p.exposure, q.exposure) * (1 + wet * 0.12)
    const A = SKIES[p.sky]
    const B = SKIES[q.sky]
    for (const [u, k] of [
      ['uHaze', 'away'],
      ['uHazeSun', 'near']
    ] as const)
      shared[u].value.setRGB(
        mix(A[k][0] * p.gain, B[k][0] * q.gain),
        mix(A[k][1] * p.gain, B[k][1] * q.gain),
        mix(A[k][2] * p.gain, B[k][2] * q.gain)
      )
    const grey = SKIES[4].away
    TMP.setRGB(grey[0], grey[1], grey[2]).multiplyScalar(day * 0.47)
    shared.uHaze.value.lerp(TMP, wet)
    shared.uHazeSun.value.lerp(TMP, wet)
    TMP.setRGB(0.62, 0.45, 0.27).multiplyScalar(day * 0.9)
    shared.uHaze.value.lerp(TMP, this.dust * 0.85)
    shared.uHazeSun.value.lerp(TMP, this.dust * 0.7)
    this.fog.color.copy(shared.uHaze.value)
    this.fog.density =
      mix(p.fog, q.fog) * (1 + this.haze * 3 + wet * 4 + this.mist * 6 + this.dust * this.dust * 40)
    this.placeShadow(center, dir)
  }

  /** Re-renders reflections for cars and glass when the light has clearly changed. */
  refreshReflections() {
    const air = this.cloud + this.dust
    if (Math.abs(this.hour - this.envAt) < 0.25 && Math.abs(air - this.envAir) < 0.12) return
    this.envAt = this.hour
    this.envAir = air
    this.disc.value = 0.12
    const sun = shared.uSunColor.value
    const up = Math.max(0.15, shared.uSunDir.value.y)
    this.bounce.value
      .copy(shared.uHaze.value)
      .multiplyScalar(0.5)
      .add(TMP.copy(sun).multiplyScalar(up / Math.PI))
      .multiply(GROUND)
    const old = this.env
    this.env = this.pmrem.fromScene(this.domeScene, 0, 1, 1000)
    this.scene.environment = this.env.texture
    this.scene.environmentIntensity = 1.75
    this.disc.value = 1
    old?.dispose()
  }

  private placeShadow(center: THREE.Vector3, dir: THREE.Vector3) {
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

const TMP = new THREE.Color()
/** Average colour of streets and pale walls. */
const GROUND = new THREE.Color(0.62, 0.52, 0.4)
const ORIGIN = new THREE.Matrix4()
const INV = new THREE.Matrix4()
const V = new THREE.Vector3()
const ZERO = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
