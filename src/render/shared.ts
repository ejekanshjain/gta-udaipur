import * as THREE from 'three'

/** Uniforms shared by every world material. Updated once a frame by the sky and the street-light map. */
export const shared = {
  uTime: { value: 0 },
  /** 0 in daylight, 1 at night. */
  uNight: { value: 0 },
  uSkyTop: { value: new THREE.Color() },
  uSkyLow: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color() },
  /** Top-down map of street-lamp pools around the player. */
  uLamps: { value: null as THREE.Texture | null },
  /** x and z of the lamp map's corner, then 1 / its size. */
  uLampRect: { value: new THREE.Vector3(0, 0, 1) }
}

// Distance haze: blue light scatters first, so far hills turn blue-grey before they fade.
THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  vec3 fogKeep = exp(-vFogDepth * fogDensity * vec3(0.82, 1.0, 1.22));
  gl_FragColor.rgb = gl_FragColor.rgb * fogKeep + fogColor * (1.0 - fogKeep);
#endif
`

type Shader = THREE.WebGLProgramParametersWithUniforms

/** Adds lamp-light and any extra code to a built-in three.js material. */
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
  }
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
        uniform float uNight; uniform float uTime;
        uniform vec3 uSkyTop; uniform vec3 uSkyLow; uniform vec3 uSunDir; uniform vec3 uSunColor;
        uniform sampler2D uLamps; uniform vec3 uLampRect;
        `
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
            totalEmissiveRadiance += diffuseColor.rgb * pool * pool * 2.4 * uNight;
          }
        }`
        }`
      )
  }
  m.customProgramCacheKey = () => key
}
