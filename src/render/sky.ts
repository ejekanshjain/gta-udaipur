import * as THREE from 'three'
import { file } from '../file'
import { CLOUD_GLSL } from './clouds'
import { LAYER } from './shadows'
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
  phase(-16, 0, 0.03, '#9db4e8', 0.26, 0.00009, 1.5),
  phase(-7, 0, 0.16, '#9db4e8', 0.16, 0.00011, 1.5),
  phase(1.5, 1, 0.62, '#ffa25e', 7.5, 0.00013, 0.66),
  phase(8, 2, 0.9, '#ffc898', 6.6, 0.00012, 0.66),
  phase(16, 2, 1.0, '#ffe0c4', 6.6, 0.00011, 0.62),
  phase(26, 3, 1.0, '#ffeedc', 7.6, 0.0001, 0.6),
  phase(42, 3, 1.05, '#fff6ec', 8.2, 0.00009, 0.53),
  phase(90, 3, 1.1, '#fffaf3', 8.6, 0.00008, 0.5)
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
uniform float uNight, uDisc, uMoon, uFlash, uDeep, uGold, uDust, uMurk;
uniform vec3 uBounce, uWall;
${SKY_GLSL}
${CLOUD_GLSL}
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec3 d = normalize(vDir);
  if (uMurk > 0.0) {
    // From inside a lake there is only green water, brighter towards the surface.
    gl_FragColor = vec4(uHaze * (1.0 + 2.2 * smoothstep(0.0, 1.0, d.y)), 0.0);
    return;
  }
  vec3 c = skyPhoto(d);
  // A low sun deepens the colours.
  c = max(vec3(0.0), mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, mix(1.15, 1.0, max(uPale.x, max(smoothstep(0.5, 1.0, uNight), uCloudy)))));
  // Dust hangs low over the city, so the horizon melts into the haze that covers the hills.
  float s = dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz + 1e-5));
  float t = max(s, 0.0);
  vec3 hz = mix(uHaze, uHazeSun, t * t * t);
  // Film holds the colour round a low sun, where the photo burns out to white.
  c /= 1.0 + 0.45 * dot(c, vec3(0.3, 0.59, 0.11)) * (1.0 - uPale.x);
  c = mix(hz, c, smoothstep(-0.01, mix(0.16, 0.05, uPale.x), d.y));
  if (uGold > 0.0) {
    // Dust in the low light veils the blue, so the sky away from the sun pales to a grey lilac.
    float veil = uGold * (0.8 - 0.65 * t) * exp(-max(d.y, 0.0) * 1.2);
    c = mix(c, dot(c, vec3(0.3, 0.59, 0.11)) * vec3(1.32, 1.28, 1.4), veil);
  }
  if (uGold > 0.0 && d.y > 0.0) {
    // The low sun gilds the lower sky, most of all on its own side.
    float low = exp(-d.y * 3.2) * uGold * (0.45 + 0.55 * t);
    c *= mix(vec3(1.0), vec3(1.25, 0.86, 0.52), low);
  }
  if (uDeep > 0.0) {
    // Blue-black overhead. Lamps light the dust over the city, brightest just above the roofs.
    float up = max(d.y, 0.0);
    vec3 night = mix(vec3(0.0052, 0.0072, 0.0145), vec3(0.0011, 0.0021, 0.0062), smoothstep(0.0, 0.65, up));
    night += vec3(0.055, 0.032, 0.015) * exp(-up * 8.5);
    c = mix(c, mix(night, vec3(0.009, 0.0095, 0.012), uCloudy), uDeep);
  }
  if (uNight > 0.3 && d.y > 0.0) {
    vec3 q = d * 240.0;
    vec3 id = floor(q);
    float st = h21(id.xy + id.z * 17.3);
    float r = length(fract(q) - 0.5);
    float shine = step(mix(0.9965, 0.9925, uDeep), st) * smoothstep(0.5, 0.0, r) * (0.35 + uDeep);
    c += vec3(0.75, 0.85, 1.0) * shine * (uNight - 0.3) * 0.4 * smoothstep(0.02, 0.35, d.y) * (1.0 - uCloudy) * (0.3 + 0.7 * h21(id.yz));
  }
  float m = dot(d, uSunDir);
  float dark = smoothstep(0.35, 0.75, uNight);
  float disc = smoothstep(0.99988, 0.99996, m) * (1.0 - dark);
  vec3 glow = uSunColor * (disc * 9.0 + pow(max(m, 0.0), 900.0) * 0.12);
  if (dark > 0.0 && m > 0.9994) {
    // The moon is a ball lit from one side. uMoon runs from new at 0 through full at 0.5.
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), uSunDir)), up = cross(uSunDir, right);
    vec2 q = vec2(dot(d, right), dot(d, up)) / 0.0345;
    float r2 = dot(q, q);
    if (r2 < 1.0) {
      vec3 n = vec3(q, sqrt(1.0 - r2));
      float a = uMoon * 6.2831853;
      float lit = smoothstep(-0.04, 0.12, dot(n, vec3(sin(a), 0.0, -cos(a))));
      float seas = 0.78 + 0.22 * h21(floor(q * 5.0 + 3.0));
      glow += vec3(1.0, 0.96, 0.86) * (lit * seas * 0.55 + 0.012) * dark * smoothstep(1.0, 0.86, r2);
    }
  }
  glow *= (1.0 - uCloudy) * uDisc;
  if (d.y > 0.0 && uCloud.z > 0.02) {
    // Clouds take the colour of the light: white at noon, peach at dusk, and slate under the moon.
    float k = cloudSeen(cameraPosition, d) * smoothstep(0.01, 0.16, d.y);
    vec3 lit = (uSunColor * (0.1 + 0.16 * pow(max(m, 0.0), 6.0)) + mix(uHaze, hz, 0.5) * 1.15) * (1.0 - 0.7 * uDeep) + uFlash * vec3(0.5, 0.6, 0.8);
    // By day the thin parts stay see-through and the thick parts turn white.
    lit = mix(lit, vec3(0.92, 0.91, 0.89) * uPale.y, uPale.x);
    c = mix(c, lit * (1.0 - 0.45 * k * uCloud.z), k * mix(0.92, 0.8, uPale.x));
    glow *= 1.0 - k;
  }
  // Blown dust hides the sky. Only a pale patch shows where the sun stands.
  if (uDust > 0.0) c = mix(c, hz * (0.85 + 0.5 * pow(max(m, 0.0), 8.0)), uDust * (0.93 - 0.3 * max(d.y, 0.0)));
  c += glow * (1.0 - uDust) + uFlash * vec3(0.1, 0.12, 0.18);
  // Only light probes see these: sunlit ground glows up into the shade, and sunlit walls glow back across the street.
  if (d.y < 0.0) c = mix(c, uBounce, smoothstep(0.0, -0.08, d.y));
  else c += uWall * smoothstep(0.3, -0.5, s) * smoothstep(0.6, 0.05, d.y);
  // The lake mirror takes alpha 0 as open sky.
  gl_FragColor = vec4(c, 0.0);
}`

/** Loads one square-root encoded sky photo. */
async function photo(name: string) {
  const t = await new THREE.TextureLoader().loadAsync(file(`skies/${name}.webp`))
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
  /** What a lived-in city throws back after dark: lit dust overhead, and lamp and window light off the ground. */
  private readonly glow = new THREE.HemisphereLight('#000', '#000', 0)
  private readonly disc = { value: 1 }
  private readonly bounce = { value: new THREE.Color() }
  private readonly wall = { value: new THREE.Color(0, 0, 0) }
  private readonly moonPhase = { value: 0.5 }
  private readonly flashGlow = { value: 0 }
  private readonly gold = { value: 0 }
  private readonly dusty = { value: 0 }
  private driftAt = 0
  private readonly pmrem: THREE.PMREMGenerator
  private readonly domeScene = new THREE.Scene()
  private env: THREE.WebGLRenderTarget | null = null
  private envAt = 1e9
  private envAir = 0
  /** Brightness of the sky now, when its reflections were last drawn, and the ratio of the two. */
  private level = 0
  private envLevel = 0
  private envGain = 1
  /** Local time in hours. */
  hour = 16.5
  /** Share of the sky under cloud, dry haze, low mist, and blown dust, each 0 to 1. The weather sets them. */
  cloud = 0
  haze = 0
  mist = 0
  dust = 0
  /** Wind strength, 0 to 1. It drives the clouds. */
  wind = 0.2
  /** Phase of the moon: 0 is new, and 0.5 is full. */
  moon = 0.5
  /** Lightning brightness, 0 to 1. */
  flash = 0
  /** 1 while the camera is under the surface of a lake, which is green and hides everything past a few metres. */
  murk = 0
  private readonly murky = { value: 0 }
  /** Height of the nearest lake, where mist settles. */
  mistLevel = 0
  exposure = 0.5
  /** How much of the street around the hero lies in shade, 0 to 1. The picture opens up for it, as an eye does. */
  shade = 0
  /** How far the picture leans warm, 0 to 1. It peaks while the sun is low. */
  warmth = 0
  /** How built-up the ground around the hero is, 0 to 1. A town lights the dust above it after dark. */
  town = 1

  constructor(
    private readonly scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    private readonly photos: THREE.Texture[]
  ) {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        ...shared,
        uDisc: this.disc,
        uBounce: this.bounce,
        uWall: this.wall,
        uMoon: this.moonPhase,
        uFlash: this.flashGlow,
        uGold: this.gold,
        uDust: this.dusty,
        uMurk: this.murky
      },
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
    scene.add(this.mesh, this.sun, this.sun.target, this.glow)
    scene.fog = this.fog
    this.sun.castShadow = true
    // Any layer above 0 makes three.js use this list, which leaves out the static city. Its shadows are cached.
    this.sun.shadow.camera.layers.enable(LAYER.shade)
  }

  static async load(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    return new Sky(scene, renderer, await Promise.all(SKIES.map(s => photo(s.name))))
  }

  /** Sends every sky photo to the graphics card, so dusk and the first clouds cost nothing. */
  warm(renderer: THREE.WebGLRenderer) {
    for (const t of this.photos) renderer.initTexture(t)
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
    // Around sunset the light comes in a little above the true sun, so its last gold still reaches the upper floors.
    const lift = el + 0.17 * (1 - THREE.MathUtils.smoothstep(Math.abs(h - 1), 2, 9))
    if (h > -3)
      dir.set(Math.cos(az) * Math.cos(lift), Math.sin(lift), Math.sin(az) * Math.cos(lift))
    // After dark a high moon takes over.
    else dir.set(-0.45, 0.72, 0.52)
    dir.normalize()
    // A full moon gives four times the light of a thin crescent.
    const moonlit = h > -3 ? 1 : 0.25 + 0.75 * (0.5 - 0.5 * Math.cos(this.moon * Math.PI * 2))
    this.moonPhase.value = this.moon
    this.flashGlow.value = this.flash
    // Fade through zero while the light swaps from sun to moon.
    const swap = THREE.MathUtils.clamp(Math.abs(h + 3) / 3, 0, 1)
    this.sun.color.lerpColors(p.sun, q.sun, t)
    this.sun.intensity =
      mix(p.power, q.power) * swap * moonlit * (1 - wet * 0.9) * (1 - this.dust * 0.75)
    shared.uSunColor.value.copy(this.sun.color).multiplyScalar(this.sun.intensity)
    // Lightning is a cold white light from above the clouds, on top of whatever sun or moon there is.
    if (this.flash > 0) {
      this.sun.color.lerp(TMP.setRGB(0.8, 0.88, 1), 0.8)
      this.sun.intensity += this.flash * 5
    }
    const deep = THREE.MathUtils.smoothstep(-h, 13, 31)
    shared.uDeep.value = deep
    // The drawn night sky is far darker than the dusk photo. Lifting its light keeps the streets as bright as before.
    // While the sun is up the sky gives a fifth of the light, so shade stays clearly darker than sunlit stone.
    // A grey sky is one soft lamp as wide as the sky, so the street under it is evenly lit and never black.
    const sunny = THREE.MathUtils.smoothstep(h, -1, 8) * (1 - wet)
    this.scene.environmentIntensity =
      1.75 * (1 + deep * 1.6) * (1 - 0.36 * sunny) * (1 + 0.7 * wet) +
      this.flash * (2 + 14 * shared.uNight.value)
    // No street is black at 9 pm. Cloud holds the city's light down, so a wet night is greyer and no darker.
    this.glow.intensity = shared.uNight.value * 0.62
    // Over a town the glow is the warm grey of lamps on dust. Over fields it is the thin blue of the night sky.
    this.glow.color
      .setRGB(0.17, 0.22, 0.34)
      .lerp(TMP.setRGB(0.24, 0.27, 0.38), this.town)
      .lerp(TMP.setRGB(0.34, 0.31, 0.3), wet)
    this.glow.groundColor.setRGB(0.17, 0.13, 0.09)
    // By day sunlit walls and dust throw a warm light back into the shade, or it would be as blue as the sky above it.
    if (sunny > 0) {
      this.glow.intensity += sunny * (1 - this.dust * 0.6) * 2
      this.glow.color.lerp(TMP.setRGB(1, 0.84, 0.66), sunny)
      this.glow.groundColor.lerp(TMP.setRGB(1, 0.8, 0.58), sunny)
    }
    const now = shared.uTime.value
    const dt = Math.min(0.1, Math.max(0, now - this.driftAt))
    this.driftAt = now
    // The map is 2.6 km wide, so this is 8 to 45 metres a second along the monsoon wind from the south-west.
    const speed = (0.003 + this.wind * 0.014) * dt
    shared.uCloud.value.x -= speed * 0.8
    shared.uCloud.value.y += speed * 0.6
    shared.uCloud.value.z = this.cloud
    shared.uMist.value.set(this.mistLevel + 5, this.mist * 0.022, 1 / 9)
    const lit = THREE.MathUtils.smoothstep(h, -2, 12)
    // A low sun leaves whole streets in shade, so the picture opens further there than at noon.
    const open = 0.3 + 0.3 * (1 - THREE.MathUtils.smoothstep(h, 12, 30))
    // The picture opens under a grey day sky. A wet night has the city's glow, and its lamps would burn out.
    this.exposure =
      mix(p.exposure, q.exposure) *
      (1 + wet * 0.35 * lit) *
      (1 + this.shade * (1 - wet) * lit * open)
    const haze = THREE.MathUtils.smoothstep(h, 12, 27) * (1 - wet) * (1 - this.dust)
    // The haze keeps the same brightness on screen as the exposure changes through the day.
    const white = 1 / mix(p.exposure, q.exposure)
    shared.uPale.value.set(haze, white)
    // At night the fill keeps people readable. By day it is what pale walls and sand throw back into the shade.
    const n = shared.uNight.value
    shared.uFill.value.setRGB(0.1, 0.092, 0.082).lerp(TMP.setRGB(0.36, 0.34, 0.35), n)
    this.warmth =
      THREE.MathUtils.smoothstep(h, -4, 3) * (1 - THREE.MathUtils.smoothstep(h, 8, 30)) * (1 - wet)
    // Monsoon light is a soft neutral grey, so take the blue out of it.
    this.warmth += wet * 0.3 * lit
    this.gold.value = this.warmth * (1 - wet)
    this.dusty.value = this.dust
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
    const high = shared.uSkyHigh.value
    // Ripples mix the whole upper sky, so water takes its average light.
    high
      .setRGB(
        mix(A.up[0] * p.gain, B.up[0] * q.gain),
        mix(A.up[1] * p.gain, B.up[1] * q.gain),
        mix(A.up[2] * p.gain, B.up[2] * q.gain)
      )
      .multiplyScalar(1 / Math.PI)
    // The glow of a low sun spreads over the whole lake.
    high.lerp(shared.uHazeSun.value, 0.18)
    // At dusk the lake is the brightest thing below the skyline.
    high.multiplyScalar(1 + 1.6 * n)
    // Dry haze and mist wash the blue out. Far hills fade into the warm dust at the horizon.
    const milk = Math.min(1, this.haze * 0.75 + this.mist * 0.6)
    CLEAR.copy(BLUE).lerp(MILK, milk).multiplyScalar(white)
    high.lerp(CLEAR, haze)
    shared.uSkyLow.value.copy(LOW).multiplyScalar(white)
    CLEAR.copy(DUSTY).multiplyScalar(white)
    shared.uHaze.value.lerp(CLEAR, haze)
    shared.uHazeSun.value.lerp(shared.uHaze.value, 0.35).lerp(CLEAR.multiplyScalar(1.25), haze)
    high.lerp(TMP.setRGB(0.003, 0.005, 0.011), deep)
    shared.uHaze.value.lerp(TMP.setRGB(0.0095, 0.0092, 0.0125), deep)
    shared.uHazeSun.value.lerp(TMP.setRGB(0.0125, 0.0112, 0.0125), deep)
    const grey = SKIES[4].away
    TMP.setRGB(grey[0], grey[1], grey[2]).multiplyScalar(day * 0.47)
    shared.uHaze.value.lerp(TMP, wet)
    shared.uHazeSun.value.lerp(TMP, wet)
    high.lerp(TMP, wet)
    TMP.setRGB(0.62, 0.45, 0.27).multiplyScalar(day * 0.9)
    shared.uHaze.value.lerp(TMP, this.dust * 0.85)
    shared.uHazeSun.value.lerp(TMP, this.dust * 0.7)
    high.lerp(TMP, this.dust * 0.85)
    this.fog.color.copy(shared.uHaze.value)
    this.fog.density =
      mix(p.fog, q.fog) * (1 + this.haze * 3 + wet * 4 + this.mist * 2 + this.dust * this.dust * 40)
    // Sky reflections are redrawn in steps of nine minutes. Between them the light they give follows the sky.
    this.level =
      high.r + high.g + high.b + shared.uHaze.value.r + shared.uHaze.value.g + shared.uHaze.value.b
    this.envGain = this.envLevel ? THREE.MathUtils.clamp(this.level / this.envLevel, 0.5, 2) : 1
    this.scene.environmentIntensity *= this.envGain
    this.murky.value = this.murk
    if (this.murk) {
      shared.uHaze.value.setRGB(0.05, 0.085, 0.055).multiplyScalar(0.15 + 0.85 * day)
      shared.uHazeSun.value.copy(shared.uHaze.value).multiplyScalar(1.5)
      shared.uPale.value.x = 0
      this.fog.color.copy(shared.uHaze.value)
      this.fog.density = 0.17
    }
    this.placeShadow(center, dir)
  }

  /** Re-renders reflections for cars and glass when the light has clearly changed. Returns true when it did. */
  refreshReflections() {
    // From inside a lake the sky is only water.
    if (this.murk) return false
    const air = this.cloud + this.dust
    if (Math.abs(this.hour - this.envAt) < 0.15 && Math.abs(air - this.envAir) < 0.12) return false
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
      // Streets are darker than the pale walls above them, and half of what they throw back meets another wall first.
      .multiplyScalar(0.6)
    // The lower the sun, the more of it lands on walls instead of the ground.
    this.wall.value
      .copy(sun)
      .multiply(GROUND)
      .multiplyScalar((0.5 / Math.PI) * (1 - THREE.MathUtils.smoothstep(up, 0.25, 0.8)))
    const old = this.env
    this.env = this.pmrem.fromScene(this.domeScene, 0, 1, 1000, { size: 64 })
    this.scene.environment = this.env.texture
    this.scene.environmentIntensity /= this.envGain
    this.envLevel = this.level
    this.disc.value = 1
    this.wall.value.setScalar(0)
    old?.dispose()
    return true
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
const CLEAR = new THREE.Color()
/** The clear winter sky as it shows on screen before tone mapping: overhead, at the horizon, and in full haze. */
const BLUE = new THREE.Color(0.07, 0.155, 0.4)
const LOW = new THREE.Color(0.43, 0.49, 0.51)
const MILK = new THREE.Color(0.3, 0.35, 0.4)
/** Sunlit dust between you and the far hills. */
const DUSTY = new THREE.Color(0.32, 0.325, 0.31)
/** Average colour of streets and pale walls. */
const GROUND = new THREE.Color(0.6, 0.53, 0.44)
const ORIGIN = new THREE.Matrix4()
const INV = new THREE.Matrix4()
const V = new THREE.Vector3()
const ZERO = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
