import * as THREE from 'three'
import { shared } from './shared'

const MOST = 320

const VERT = /* glsl */ `
attribute vec2 look;
varying vec2 vAt; varying vec2 vLook;
uniform vec3 uSunDir;
void main() {
  vAt = position.xz;
  vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.0);
  // A real shadow leans away from the sun. This one leans a little, so it agrees with the light.
  p.xz -= uSunDir.xz * (0.22 * length(instanceMatrix[0].xyz));
  vLook = vec2(look.x * (1.0 - smoothstep(110.0, 150.0, distance(p.xyz, cameraPosition))), look.y);
  gl_Position = projectionMatrix * viewMatrix * p;
}`

const FRAG = /* glsl */ `
varying vec2 vAt; varying vec2 vLook;
void main() {
  // Corner 2 draws a disc. Higher corners square it off into the footprint of a car.
  vec2 a = pow(abs(vAt), vec2(vLook.y));
  float d = pow(a.x + a.y, 1.0 / vLook.y);
  gl_FragColor = vec4(0.0, 0.0, 0.0, vLook.x * (1.0 - smoothstep(0.35, 1.0, d)));
}`

/**
 * Soft dark patches on the ground under people, animals, and vehicles.
 * They ground everything that stands beyond the reach of the real shadows, and deepen the contact up close.
 * Each frame call begin, then disc or slab for everything on the ground, then end.
 */
export class Blobs {
  readonly mesh: THREE.InstancedMesh
  private readonly look = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2)
  private n = 0

  constructor() {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    g.setAttribute('look', this.look)
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: { uSunDir: shared.uSunDir },
        transparent: true,
        depthWrite: false
      }),
      MOST
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    // Lake reflections skip this layer.
    this.mesh.layers.set(1)
    this.mesh.count = 0
  }

  begin() {
    this.n = 0
  }

  /** A round patch of radius r metres on the ground at x, y, z. strength runs from 0 to 1. */
  disc(x: number, y: number, z: number, r: number, strength: number) {
    if (this.n >= MOST || strength <= 0.01) return
    M.makeScale(r, 1, r).setPosition(x, y + 0.04 + r * 0.05, z)
    this.put(strength, 2)
  }

  /** The footprint of a vehicle: w by l metres on the ground at x, y, z, turned and tilted like the body. */
  slab(
    x: number,
    y: number,
    z: number,
    turn: THREE.Quaternion,
    w: number,
    l: number,
    strength: number
  ) {
    if (this.n >= MOST || strength <= 0.01) return
    UP.set(0, 1, 0).applyQuaternion(turn)
    // A vehicle on its side or roof keeps a level patch.
    if (UP.y < 0.75) {
      F.set(0, 0, 1).applyQuaternion(turn)
      Q.setFromAxisAngle(UP.set(0, 1, 0), Math.atan2(F.x, F.z))
    } else Q.copy(turn)
    M.compose(P.set(x, y + 0.06, z), Q, S.set(w * 0.62, 1, l * 0.6))
    this.put(strength, 4)
  }

  private put(strength: number, corner: number) {
    this.mesh.setMatrixAt(this.n, M)
    this.look.array[this.n * 2] = strength
    this.look.array[this.n * 2 + 1] = corner
    this.n++
  }

  end() {
    this.mesh.count = this.n
    this.mesh.instanceMatrix.needsUpdate = true
    this.look.needsUpdate = true
  }
}

const M = new THREE.Matrix4()
const P = new THREE.Vector3()
const S = new THREE.Vector3()
const Q = new THREE.Quaternion()
const UP = new THREE.Vector3()
const F = new THREE.Vector3()
