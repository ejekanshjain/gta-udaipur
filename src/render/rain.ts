import * as THREE from 'three'
import { shared } from './shared'

const COUNT = 11000
const BOX = new THREE.Vector3(26, 16, 26)

const VERT = /* glsl */ `
attribute float side;
uniform float uTime, uFall, uNight, uLampBase; uniform vec3 uBox, uCam, uLampRect; uniform vec2 uWind; uniform sampler2D uLamps;
varying float vA; varying vec3 vGlow;
void main() {
  vec3 fall = normalize(vec3(uWind.x, -1.0, uWind.y));
  // Every drop lives in a box that wraps around the camera.
  vec3 p = position * uBox + fall * (uTime * (13.0 + 5.0 * fract(position.x * 91.0)));
  p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
  float d0 = distance(p, uCam);
  vec3 view = (p - uCam) / d0;
  vec3 across = normalize(cross(fall, view));
  float top = uv.y;
  p += fall * (0.5 - top) * 0.5 + across * side * (0.0012 + d0 * 0.0007);
  float d = distance(p, uCam);
  vA = uFall * smoothstep(1.2, 3.5, d) * smoothstep(13.0, 6.0, d) * (0.35 + 0.65 * top) * step(fract(position.z * 57.0), uFall);
  // At night a drop shows where it falls through the light of a lamp, and hardly anywhere else.
  vGlow = vec3(0.0);
  if (vA > 0.0 && uNight > 0.01) {
    vec4 lamp = textureLod(uLamps, (p.xz - uLampRect.xy) * uLampRect.z, 0.0);
    float high = p.y - uLampBase - lamp.a / max(lamp.r + lamp.g + lamp.b, 0.01);
    vGlow = lamp.rgb * lamp.rgb * smoothstep(1.5, -0.5, high) * uNight;
  }
  // A drop that would be invisible leaves the screen, so it costs no pixels.
  gl_Position = vA > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`

const FRAG = /* glsl */ `
uniform vec3 uHaze; varying float vA; varying vec3 vGlow;
void main() { gl_FragColor = vec4(uHaze * 1.9 + 0.025 + vGlow * 0.5, vA * (0.17 + 0.12 * min(vGlow.r, 1.0))); }`

/** Falling rain around the camera, drawn as thin streaks in one call. */
export class Rain {
  readonly mesh: THREE.Mesh
  private readonly fall = { value: 0 }
  private readonly cam = { value: new THREE.Vector3() }

  constructor() {
    const pos = new Float32Array(COUNT * 12)
    const uv = new Float32Array(COUNT * 8)
    const side = new Float32Array(COUNT * 4)
    const index = new Uint32Array(COUNT * 6)
    for (let i = 0; i < COUNT; i++) {
      const p = [Math.random(), Math.random(), Math.random()]
      for (let k = 0; k < 4; k++) {
        pos.set(p, i * 12 + k * 3)
        uv[i * 8 + k * 2 + 1] = k > 1 ? 1 : 0
        side[i * 4 + k] = k % 2 ? 1 : -1
      }
      index.set(
        [0, 1, 2, 2, 1, 3].map(v => v + i * 4),
        i * 6
      )
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('side', new THREE.BufferAttribute(side, 1))
    g.setIndex(new THREE.BufferAttribute(index, 1))
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          uTime: shared.uTime,
          uHaze: shared.uHaze,
          uNight: shared.uNight,
          uLamps: shared.uLamps,
          uLampRect: shared.uLampRect,
          uLampBase: shared.uLampBase,
          uFall: this.fall,
          uCam: this.cam,
          uBox: { value: BOX },
          uWind: { value: new THREE.Vector2(0.16, 0.07) }
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false
      })
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 8
    this.mesh.layers.set(1)
    this.mesh.visible = false
  }

  /** Strength of the rain, 0 to 1. */
  get amount() {
    return this.fall.value
  }

  update(amount: number, camera: THREE.Camera) {
    this.fall.value = amount
    this.mesh.visible = amount > 0.02
    this.cam.value.copy(camera.position)
  }
}
