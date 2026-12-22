import * as THREE from 'three'

const COUNT = 96

/** Night glow around lamps, pools of light on the road, and one real spotlight for the vehicle you drive. */
export class Lamps {
  readonly group = new THREE.Group()
  readonly spot = new THREE.SpotLight('#ffe9c8', 0, 75, 0.5, 0.75, 1.3)
  private readonly glow: THREE.InstancedBufferGeometry
  private readonly spots: THREE.InstancedBufferGeometry
  private readonly at = new Float32Array(COUNT * 4)
  private readonly tone = new Float32Array(COUNT * 4)
  /** Ground pools: place, forward direction, and strength. */
  private readonly place = new Float32Array(COUNT * 4)
  private readonly dir = new Float32Array(COUNT * 4)
  private readonly up = new Float32Array(COUNT * 4)
  private glows = 0
  private pools = 0
  private readonly origin = new THREE.Vector3()

  constructor() {
    const make = (names: [string, Float32Array][], shape: THREE.BufferGeometry) => {
      const g = new THREE.InstancedBufferGeometry()
      g.index = shape.index
      g.setAttribute('position', shape.attributes.position)
      for (const [n, a] of names)
        g.setAttribute(n, new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage))
      g.instanceCount = 0
      return g
    }
    const material = (vertexShader: string, fragmentShader: string) =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      })
    const quad = new THREE.PlaneGeometry(2, 2)
    this.glow = make(
      [
        ['at', this.at],
        ['tone', this.tone]
      ],
      quad
    )
    this.spots = make(
      [
        ['place', this.place],
        ['dir', this.dir],
        ['up', this.up]
      ],
      quad
    )
    const glow = new THREE.Mesh(
      this.glow,
      material(
        `attribute vec4 at, tone; varying vec2 vUv; varying vec4 vTone;
        void main() {
          vUv = position.xy; vTone = tone;
          vec4 c = modelViewMatrix * vec4(at.xyz, 1.0);
          float far = -c.z;
          // Pulled forward a little, so the lens itself does not hide its own glow.
          c.xyz *= 1.0 - 0.18 / max(far, 1.0);
          c.xy += position.xy * at.w * (1.0 + far * 0.012);
          gl_Position = projectionMatrix * c;
        }`,
        `varying vec2 vUv; varying vec4 vTone;
        void main() { float r = length(vUv); if (r > 1.0) discard; float a = 0.55 * pow(1.0 - r, 3.0) + 1.5 * pow(1.0 - r, 14.0); gl_FragColor = vec4(vTone.rgb * a * vTone.a, 1.0); }`
      )
    )
    const pool = new THREE.Mesh(
      this.spots,
      material(
        `attribute vec4 place, dir, up; varying vec2 vUv; varying float vPower;
        void main() {
          vUv = position.xy; vPower = place.w;
          vec3 side = normalize(cross(up.xyz, dir.xyz));
          float ahead = (position.y * 0.5 + 0.5) * dir.w;
          vec3 p = place.xyz + dir.xyz * ahead + side * position.x * (0.9 + ahead * 0.34) + up.xyz * 0.07;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
        `varying vec2 vUv; varying float vPower;
        void main() {
          float y = vUv.y * 0.5 + 0.5;
          float across = exp(-pow(abs(vUv.x) - 0.24, 2.0) * 9.0) * (1.0 - smoothstep(0.7, 1.0, abs(vUv.x)));
          float along = smoothstep(0.0, 0.16, y) * pow(1.0 - y, 1.5);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * across * along * vPower, 1.0);
        }`
      )
    )
    glow.frustumCulled = pool.frustumCulled = false
    glow.renderOrder = 5
    pool.renderOrder = 3
    this.group.add(glow, pool, this.spot, this.spot.target)
  }

  begin(origin: THREE.Vector3) {
    this.origin.copy(origin)
    this.group.children[0].position.copy(origin)
    this.group.children[1].position.copy(origin)
    this.glows = this.pools = 0
  }

  flare(p: THREE.Vector3, size: number, r: number, g: number, b: number, power: number) {
    if (this.glows >= COUNT || power < 0.01) return
    const i = this.glows++ * 4
    this.at[i] = p.x - this.origin.x
    this.at[i + 1] = p.y - this.origin.y
    this.at[i + 2] = p.z - this.origin.z
    this.at[i + 3] = size
    this.tone[i] = r
    this.tone[i + 1] = g
    this.tone[i + 2] = b
    this.tone[i + 3] = power
  }

  pool(
    p: THREE.Vector3,
    f: { x: number; y: number; z: number },
    u: { x: number; y: number; z: number },
    reach: number,
    power: number
  ) {
    if (this.pools >= COUNT || power < 0.01) return
    const i = this.pools++ * 4
    this.place[i] = p.x - this.origin.x
    this.place[i + 1] = p.y - this.origin.y
    this.place[i + 2] = p.z - this.origin.z
    this.place[i + 3] = power
    this.dir[i] = f.x
    this.dir[i + 1] = f.y
    this.dir[i + 2] = f.z
    this.dir[i + 3] = reach
    this.up[i] = u.x
    this.up[i + 1] = u.y
    this.up[i + 2] = u.z
  }

  end() {
    this.glow.instanceCount = this.glows
    this.spots.instanceCount = this.pools
    if (this.glows)
      this.glow.attributes.at.needsUpdate = this.glow.attributes.tone.needsUpdate = true
    if (this.pools)
      for (const n of ['place', 'dir', 'up']) this.spots.attributes[n].needsUpdate = true
  }
}
