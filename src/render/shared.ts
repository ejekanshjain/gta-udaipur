import * as THREE from 'three'
import { CLOUD_GLSL, cloudMap } from './clouds'

/** Uniforms shared by every world material. Updated once a frame by the sky and the street-light map. */
export const shared = {
  uTime: { value: 0 },
  /** 0 in daylight, 1 at night. */
  uNight: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  /** 0 until dusk ends, then 1 in full night, when the sky photos give way to a drawn sky. */
  uDeep: { value: 0 },
  /** Sun or moon colour times its strength. */
  uSunColor: { value: new THREE.Color() },
  /** Two photographed skies and how far between them the light is. */
  uSkyA: { value: null as THREE.Texture | null },
  uSkyB: { value: null as THREE.Texture | null },
  uSkyMix: { value: 0 },
  uSkyGain: { value: new THREE.Vector2(1, 1) },
  /** Overcast sky and how much of it has moved in, 0 to 1. */
  uSkyC: { value: null as THREE.Texture | null },
  uCloudy: { value: 0 },
  uCloudyGain: { value: 1 },
  /** How wet the ground is, 0 to 1. */
  uWet: { value: 0 },
  /** Drawn daylight laid over the sky photos: how much of it, and the brightness that shows as white. */
  uPale: { value: new THREE.Vector2(0, 1) },
  /** Colours of the clear sky overhead and at the horizon. Water mirrors the first at every hour. */
  uSkyHigh: { value: new THREE.Color() },
  uSkyLow: { value: new THREE.Color() },
  /** Compass direction of the sun, which the sky photos are turned to match. */
  uSkyTurn: { value: 0 },
  /** Haze colour away from and towards the sun. */
  uHaze: { value: new THREE.Color() },
  uHazeSun: { value: new THREE.Color() },
  /** Top-down map of street-lamp pools around the player. */
  uLamps: { value: null as THREE.Texture | null },
  /** x and z of the lamp map's corner, then 1 / its size. */
  uLampRect: { value: new THREE.Vector3(0, 0, 1) },
  /** Height that the lamp map's heights are measured from. */
  uLampBase: { value: 0 },
  /** The drifting cloud deck: its map, then x and z drift and the share of sky it covers. */
  uCloudMap: { value: cloudMap() as THREE.Texture },
  uCloud: { value: new THREE.Vector3() },
  /** Metres from the camera to the hero or the vehicle it follows. Leaves in between open up. */
  uSubject: { value: 0 },
  /** Who the camera follows, and the metres around them that small things of the street leave free on the line from the lens. */
  uOpen: { value: new THREE.Vector4(0, -1e4, 0, 0.45) },
  /**
   * How far along that line things open up, 0 to 1: first for the street, then for people, who stop sooner so the
   * hero stays whole. The last value scales every opening, and is almost 0 while you look through the hero's eyes.
   */
  uOpenEnd: { value: new THREE.Vector3(0, 0, 1) },
  /** Mist that pools low: the height of its top in metres, its density, and 1 / its depth. */
  uMist: { value: new THREE.Vector3(0, 0, 0.1) },
  /** Cached sun shadows of the city: a sharp map around the player and a coarse one for the district. */
  uShadowNear: { value: null as THREE.Texture | null },
  uShadowFar: { value: null as THREE.Texture | null },
  /** World position to map position. Until a map is drawn, every point lands outside it. */
  uShadowNearMat: {
    value: new THREE.Matrix4().set(0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 1)
  },
  uShadowFarMat: { value: new THREE.Matrix4().set(0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 1) },
  /** Near map: 1 / size, then metres to step off the surface. The same pair for the far map. */
  uShadowBias: { value: new THREE.Vector4(0.001, 0.1, 0.001, 1) },
  /** A soft light on the speakers in night conversations: x, y, z, and strength. */
  uFilm: { value: new THREE.Vector4() },
  /** Soft light from behind the camera on people close by, so you always read the hero. */
  uFill: { value: new THREE.Color() },
  /** Width of one drawn pixel at a distance of 1 metre. */
  uPixel: { value: 0.0015 }
}

/** GLSL that reads the cached city shadows. 1 is lit, and 0 is shaded. */
export const SHADOW_GLSL = /* glsl */ `
uniform highp sampler2DShadow uShadowNear; uniform highp sampler2DShadow uShadowFar;
uniform mat4 uShadowNearMat; uniform mat4 uShadowFarMat; uniform vec4 uShadowBias;
float cityShadow(vec3 p, vec3 n, float taps) {
  #ifndef DOUBLE_SIDED
    // A wall that faces away from the sun gets no sunlight to shade.
    if (taps > 1.5 && dot(n, uSunDir) < -0.05) return 0.0;
  #endif
  // Step off the surface, further where the light only grazes it, so a wall never shades itself.
  float off = 1.5 - clamp(dot(n, uSunDir), 0.0, 1.0);
  vec3 c = (uShadowNearMat * vec4(p + n * (uShadowBias.y * off), 1.0)).xyz;
  vec2 e = abs(c.xy - 0.5);
  float edge = max(e.x, e.y);
  float far = 1.0;
  if (edge > 0.44) {
    vec3 f = (uShadowFarMat * vec4(p + n * (uShadowBias.w * off), 1.0)).xyz;
    vec2 g = abs(f.xy - 0.5);
    far = mix(texture(uShadowFar, f), 1.0, smoothstep(0.4, 0.5, max(g.x, g.y)));
    if (edge >= 0.5) return far;
  }
  float s;
  // Past 45 m a pixel is wider than the soft edge.
  if (taps < 1.5 || distance(p, cameraPosition) > 45.0) s = texture(uShadowNear, c);
  else {
    // Four taps, each already a blend of four texels, give a soft edge about 25 cm wide.
    float t = uShadowBias.x;
    s = 0.25 * (texture(uShadowNear, vec3(c.xy + vec2(-0.95, 0.35) * t, c.z)) + texture(uShadowNear, vec3(c.xy + vec2(0.35, 0.95) * t, c.z))
      + texture(uShadowNear, vec3(c.xy + vec2(0.95, -0.35) * t, c.z)) + texture(uShadowNear, vec3(c.xy + vec2(-0.35, -0.95) * t, c.z)));
  }
  return mix(s, far, smoothstep(0.44, 0.5, edge));
}`

/**
 * GLSL that opens small things up in front of the camera. lensGap is below 1 for a point close to the lens or on the
 * line to whoever the camera follows: near and wide are the metres that open at the two ends of that line. opened
 * speckles the last quarter away, so the edge is soft and nothing lies half-open over the picture.
 */
export const OPEN_GLSL = /* glsl */ `
uniform vec4 uOpen; uniform vec3 uOpenEnd;
float lensGap(vec3 p, float near, float wide, float end) {
  vec3 a = p - cameraPosition, b = uOpen.xyz - cameraPosition;
  float t = clamp(dot(a, b) / dot(b, b), 0.0, end);
  return length(a - b * t) / (mix(near, wide, t) * uOpenEnd.z);
}
bool opened(float gap) {
  return gap < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(0.75, 1.0, gap);
}`

/** The three.js sun loop, with the cached city shadow multiplied into the sunlight. */
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= sunShade;'
)

/** GLSL that reads the sky photo in any direction. Include after declaring the shared uniforms. */
export const SKY_GLSL = /* glsl */ `
uniform sampler2D uSkyA; uniform sampler2D uSkyB; uniform float uSkyMix; uniform vec2 uSkyGain; uniform float uSkyTurn;
uniform sampler2D uSkyC; uniform float uCloudy; uniform float uCloudyGain; uniform vec2 uPale; uniform vec3 uSkyHigh; uniform vec3 uSkyLow;
vec3 skyPhoto(vec3 d) {
  // Clean blue overhead, paling into the dust that hangs over Mewar.
  vec3 clear = mix(uSkyHigh, uSkyLow, exp(-max(d.y, 0.0) * 5.6));
  if (uPale.x > 0.99) return clear;
  float u = fract((atan(d.z, d.x) - uSkyTurn) / 6.2831853 + 0.5);
  float v = 1.0 - clamp(0.5 - asin(clamp(d.y, 0.0, 1.0)) / 3.14159265, 0.0, 0.5) * (1024.0 / 528.0);
  // Explicit gradients stop a seam where the angle wraps.
  vec2 q = vec2(u, v), gx = dFdx(d.xz) * 0.16, gy = dFdy(d.xz) * 0.16;
  // For most of the day only one of the two skies shows.
  vec3 a = uSkyMix < 0.995 ? textureGrad(uSkyA, q, gx, gy).rgb : vec3(0.0);
  vec3 b = uSkyMix > 0.005 ? textureGrad(uSkyB, q, gx, gy).rgb : vec3(0.0);
  vec3 c = mix(a * a * uSkyGain.x, b * b * uSkyGain.y, uSkyMix) * 4.0;
  if (uCloudy > 0.01) {
    vec3 o = textureGrad(uSkyC, q, gx, gy).rgb;
    c = mix(c, o * o * 4.0 * uCloudyGain, uCloudy);
  }
  return mix(c, clear, uPale.x);
}`

/** GLSL haze: blue light scatters first, and the air glows towards the sun. */
export const HAZE_GLSL = /* glsl */ `
uniform vec3 uHaze; uniform vec3 uHazeSun; uniform vec3 uMist;
vec3 haze(vec3 c, vec3 toPoint, float dist, float density) {
  float s = max(dot(normalize(toPoint.xz + 1e-5), normalize(uSunDir.xz + 1e-5)), 0.0);
  float depth = dist * density;
  if (uMist.y > 0.0) {
    // Mist thins out with height, so add up its density along the ray from the eye to the point.
    float a = max((cameraPosition.y - uMist.x) * uMist.z, -2.0), b = max(a + toPoint.y * uMist.z, -2.0);
    depth += dist * uMist.y * (abs(b - a) > 0.02 ? (exp(-a) - exp(-b)) / (b - a) : exp(-a));
  }
  vec3 keep = exp(-depth * vec3(0.82, 1.0, 1.25));
  return c * keep + mix(uHaze, uHazeSun, s * s * s) * (1.0 - keep);
}`

type Shader = THREE.WebGLProgramParametersWithUniforms

const OPENS = {
  thing: 'lensGap(vWorld, 0.8, uOpen.w, uOpenEnd.x)',
  body: 'lensGap(vWorld, 0.5, 0.35, uOpenEnd.y)',
  vehicle: 'length(vWorld - cameraPosition) / (0.6 * uOpenEnd.z)'
}

/** Adds haze, lamp light, and any extra code to a built-in three.js material. */
export function patch(
  m: THREE.Material,
  key: string,
  extra: {
    uniforms?: Record<string, THREE.IUniform>
    vertexHead?: string
    vertex?: string
    fragmentHead?: string
    map?: string
    normal?: string
    emissive?: string
    lamps?: boolean
    /**
     * For leaves and grass that overlap many times: one shadow tap instead of four, taken half a metre towards the
     * sun so that a leaf does not shade itself in a grid.
     */
    rough?: boolean
    /** Takes the soft fill for people and what they carry. */
    fill?: boolean
    /**
     * Opens up in front of the lens: a thing of the street does so on the whole line to the hero, a body only short
     * of them and closer to the lens, and a vehicle only right at the lens.
     */
    open?: 'thing' | 'body' | 'vehicle'
  } = {}
) {
  m.onBeforeCompile = (s: Shader) => {
    Object.assign(s.uniforms, shared, extra.uniforms)
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWorld;\nuniform float uTime;\n${extra.vertexHead ?? ''}`
      )
      .replace(
        '#include <project_vertex>',
        `${extra.vertex ?? ''}
        vec4 wp4 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
        #endif
        vWorld = (modelMatrix * wp4).xyz;
        #include <project_vertex>`
      )
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorld;
        uniform float uNight; uniform float uTime; uniform float uWet;
        uniform vec3 uSunDir; uniform vec3 uSunColor;
        uniform sampler2D uLamps; uniform vec3 uLampRect; uniform float uLampBase; uniform vec4 uFilm; uniform vec3 uFill;
        ${SKY_GLSL}
        ${HAZE_GLSL}
        ${SHADOW_GLSL}
        ${CLOUD_GLSL}
        ${OPEN_GLSL}`
      )
      .replace(
        'void main() {',
        `${extra.fragmentHead ?? ''}\nvoid main() {${extra.open ? `\nif (opened(${OPENS[extra.open]})) discard;` : ''}`
      )
      .replace('#include <map_fragment>', extra.map ?? '#include <map_fragment>')
      .replace('#include <normal_fragment_maps>', extra.normal ?? '#include <normal_fragment_maps>')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // How much sun reaches this point past buildings and trees. People and vehicles add theirs in the light loop.
        float sunShade = cityShadow(vWorld${extra.rough ? ' + uSunDir * 0.5' : ''}, inverseTransformDirection(normalize(vNormal), viewMatrix), ${extra.rough ? '1.0' : '4.0'});
        if (uCloud.z > 0.02 && sunShade > 0.0) sunShade *= cloudLight(vWorld);
        ${extra.emissive ?? ''}
        ${
          extra.fill
            ? `{
          float key = 0.5 + 0.5 * dot(normal, vec3(-0.36, 0.52, 0.775));
          float edge = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          float close = smoothstep(26.0, 5.0, length(vViewPosition));
          // White cotton would glow in the dark, so pale cloth takes less.
          close *= 1.0 - 0.6 * smoothstep(0.25, 0.6, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));
          // The rim parts a dark coat from a dark street.
          totalEmissiveRadiance += uFill * close * (diffuseColor.rgb * key * key + (diffuseColor.rgb + 0.04) * edge * edge * edge * 0.35);
        }`
            : ''
        }
        ${
          extra.lamps === false
            ? ''
            : `if (uNight > 0.01) {
          vec2 luv = (vWorld.xz - uLampRect.xy) * uLampRect.z;
          if (all(greaterThan(luv, vec2(0.0))) && all(lessThan(luv, vec2(1.0)))) {
            vec4 pool = texture2D(uLamps, luv);
            float sum = pool.r + pool.g + pool.b;
            if (sum > 0.004) {
              // Lamps shine down on the street: full strength from a man's height below the bulb, and little above it, so upper floors stay dark.
              float rise = vWorld.y - uLampBase - pool.a / sum;
              float reach = smoothstep(1.8, -1.5, rise) * smoothstep(-16.0, -8.0, rise) * 0.96 + 0.04;
              // The ground takes the light head on, a wall at a slant, and the underside of a balcony barely.
              reach *= 0.76 + 0.24 * dot(normal, viewMatrix[1].xyz);
              vec3 lit = min(pool.rgb, vec3(1.25));
              vec3 glow = diffuseColor.rgb * lit * lit * (0.3 * uNight * reach);
              // White cloth right under a bulb keeps its folds instead of burning out.
              totalEmissiveRadiance += glow / (1.0 + 0.7 * max(glow.r, glow.g));
            }
          }
          if (uFilm.w > 0.01) {
            vec3 toFilm = uFilm.xyz - vWorld;
            float lit = 0.25 + 0.75 * max(0.0, dot(normal, normalize((viewMatrix * vec4(toFilm, 0.0)).xyz)));
            totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.58) * uFilm.w * lit / (1.0 + dot(toFilm, toFilm) * 0.14);
          }
        }`
        }`
      )
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
          gl_FragColor.rgb = haze(gl_FragColor.rgb, vWorld - cameraPosition, vFogDepth, fogDensity);
        #endif`
      )
  }
  m.customProgramCacheKey = () => key
}
