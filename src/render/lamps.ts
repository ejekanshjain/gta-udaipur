import * as THREE from 'three'
import { shared } from './shared'

/** Side of the lamp map in metres and in pixels. */
const SIZE = 420
const PIXELS = 512
/** How far one lamp throws light along the ground, in metres. Past 8 m it is a faint skirt that joins one pool to the next. */
const REACH = 26
const MOST = 3000

const VERT = /* glsl */ `
attribute vec3 lamp;
varying vec2 vAt; varying float vCool; varying float vHigh;
uniform vec3 uRect; uniform float uBase;
void main() {
  vAt = position.xy;
  vCool = step(fract(floor(lamp.x) * 0.25), 0.1);
  vHigh = lamp.y - uBase;
  vec2 p = (lamp.xz + position.xy * ${REACH}.0 - uRect.xy) * uRect.z;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

const FRAG = /* glsl */ `
varying vec2 vAt; varying float vCool; varying float vHigh;
void main() {
  float r2 = dot(vAt, vAt);
  // Light from a lamp 5 m up thins with distance. Materials square this value, so store its root.
  float i = pow(1.0 + r2 * 23.8, -0.75) * max(1.0 - r2, 0.0);
  vec3 c = mix(vec3(1.0, 0.84, 0.62), vec3(0.88, 0.93, 1.0), vCool) * i;
  gl_FragColor = vec4(c, (c.r + c.g + c.b) * vHigh);
}`

/**
 * A top-down map of street-lamp and shop light around the player, drawn on the graphics card.
 * Colour is the light on the ground. Alpha divided by the sum of the colour is the height of the lamps above the
 * player when the map was drawn, so walls above them stay dark.
 */
export class Lamps {
  private readonly target = new THREE.WebGLRenderTarget(PIXELS, PIXELS, {
    type: THREE.HalfFloatType,
    depthBuffer: false
  })
  private readonly spots = new Float32Array(MOST * 3)
  private readonly attribute = new THREE.InstancedBufferAttribute(this.spots, 3)
  private readonly mesh: THREE.Mesh
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly rect = { value: new THREE.Vector3() }
  private readonly base = { value: 0 }

  constructor() {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)
    )
    g.setIndex([0, 1, 2, 2, 1, 3])
    g.setAttribute('lamp', this.attribute)
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: { uRect: this.rect, uBase: this.base },
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        // Light and weighted heights add up where pools overlap.
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor
      })
    )
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
    shared.uLamps.value = this.target.texture
  }

  /** Redraws the map around a point from lists of lamp positions, each x, y, z. */
  paint(renderer: THREE.WebGLRenderer, focus: THREE.Vector3, sets: Iterable<ArrayLike<number>>) {
    const x0 = focus.x - SIZE / 2
    const z0 = focus.z - SIZE / 2
    let n = 0
    for (const lamps of sets)
      for (let i = 0; i < lamps.length && n < MOST; i += 3) {
        const x = lamps[i] - x0
        const z = lamps[i + 2] - z0
        if (x < -REACH || z < -REACH || x > SIZE + REACH || z > SIZE + REACH) continue
        this.spots[n * 3] = lamps[i]
        this.spots[n * 3 + 1] = lamps[i + 1]
        this.spots[n * 3 + 2] = lamps[i + 2]
        n++
      }
    this.attribute.needsUpdate = true
    ;(this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n
    this.rect.value.set(x0, z0, 1 / SIZE)
    this.base.value = focus.y
    const was = renderer.getRenderTarget()
    const auto = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    const alpha = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(this.scene, this.camera)
    renderer.setRenderTarget(was)
    renderer.setClearAlpha(alpha)
    renderer.shadowMap.autoUpdate = auto
    shared.uLampRect.value.set(x0, z0, 1 / SIZE)
    shared.uLampBase.value = focus.y
  }
}
