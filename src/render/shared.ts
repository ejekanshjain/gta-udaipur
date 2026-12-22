import * as THREE from 'three'

/** Uniforms shared by every world material. Updated once a frame by the sky and the street-light map. */
export const shared = {
  uTime: { value: 0 },
  /** 0 in daylight, 1 at night. */
  uNight: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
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
  /** Compass direction of the sun, which the sky photos are turned to match. */
  uSkyTurn: { value: 0 },
  /** Haze colour away from and towards the sun. */
  uHaze: { value: new THREE.Color() },
  uHazeSun: { value: new THREE.Color() },
  /** Top-down map of street-lamp pools around the player. */
  uLamps: { value: null as THREE.Texture | null },
  /** x and z of the lamp map's corner, then 1 / its size. */
  uLampRect: { value: new THREE.Vector3(0, 0, 1) }
}

/** GLSL that reads the sky photo in any direction. Include after declaring the shared uniforms. */
export const SKY_GLSL = /* glsl */ `
uniform sampler2D uSkyA; uniform sampler2D uSkyB; uniform float uSkyMix; uniform vec2 uSkyGain; uniform float uSkyTurn;
uniform sampler2D uSkyC; uniform float uCloudy; uniform float uCloudyGain;
vec3 skyPhoto(vec3 d) {
  float u = fract((atan(d.z, d.x) - uSkyTurn) / 6.2831853 + 0.5);
  float v = 1.0 - clamp(0.5 - asin(clamp(d.y, 0.0, 1.0)) / 3.14159265, 0.0, 0.5) * (1024.0 / 528.0);
  // Explicit gradients stop a seam where the angle wraps.
  vec2 q = vec2(u, v), gx = dFdx(d.xz) * 0.16, gy = dFdy(d.xz) * 0.16;
  vec3 a = textureGrad(uSkyA, q, gx, gy).rgb, b = textureGrad(uSkyB, q, gx, gy).rgb;
  vec3 c = mix(a * a * uSkyGain.x, b * b * uSkyGain.y, uSkyMix) * 4.0;
  if (uCloudy > 0.01) {
    vec3 o = textureGrad(uSkyC, q, gx, gy).rgb;
    c = mix(c, o * o * 4.0 * uCloudyGain, uCloudy);
  }
  return c;
}`

/** GLSL haze: blue light scatters first, and the air glows towards the sun. */
export const HAZE_GLSL = /* glsl */ `
uniform vec3 uHaze; uniform vec3 uHazeSun;
vec3 haze(vec3 c, vec3 toPoint, float dist, float density) {
  float s = max(dot(normalize(toPoint.xz + 1e-5), normalize(uSunDir.xz + 1e-5)), 0.0);
  vec3 keep = exp(-dist * density * vec3(0.82, 1.0, 1.25));
  return c * keep + mix(uHaze, uHazeSun, s * s * s) * (1.0 - keep);
}`

type Shader = THREE.WebGLProgramParametersWithUniforms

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
        uniform sampler2D uLamps; uniform vec3 uLampRect;
        ${SKY_GLSL}
        ${HAZE_GLSL}`
      )
      .replace('void main() {', `${extra.fragmentHead ?? ''}\nvoid main() {`)
      .replace('#include <map_fragment>', extra.map ?? '#include <map_fragment>')
      .replace('#include <normal_fragment_maps>', extra.normal ?? '#include <normal_fragment_maps>')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        ${extra.emissive ?? ''}
        ${
          extra.lamps === false
            ? ''
            : `if (uNight > 0.01) {
          vec2 luv = (vWorld.xz - uLampRect.xy) * uLampRect.z;
          if (all(greaterThan(luv, vec2(0.0))) && all(lessThan(luv, vec2(1.0)))) {
            vec3 pool = texture2D(uLamps, luv).rgb;
            totalEmissiveRadiance += diffuseColor.rgb * pool * pool * 1.1 * uNight;
          }
        }`
        }`
      )
      .replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
          gl_FragColor.rgb = haze(gl_FragColor.rgb, vWorld - cameraPosition, vFogDepth, fogDensity);
        #endif`
      )
  }
  m.customProgramCacheKey = () => key
}
