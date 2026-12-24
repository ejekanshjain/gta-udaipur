import * as THREE from 'three'
import { shared } from '../../render/shared'
import type { Vehicle } from '../../vehicles'
import type { Effects } from '../../vehicles/effects'

/** What a bullet or blast met. It decides the dust, the hole, and the sound. */
export type Surface =
  'stone' | 'plaster' | 'asphalt' | 'metal' | 'glass' | 'wood' | 'water' | 'earth' | 'flesh'

const V = new THREE.Vector3()

const Z = new THREE.Vector3(0, 0, 1)
const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const S = new THREE.Vector3()
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0)

const HOLES = 240
const SHELLS = 170
const TRACES = 40
const DARTS = 48
/** Metres a second that a dart travels, and its length in metres. */
const DART_SPEED = 330
const DART_LONG = 7
const FLASHES = 10
const CHUNKS = 48
const FLAMES = 72

const NOISE = /* glsl */ `
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`

/** Hole patterns by number, for the shader. */
const HOLE = { stone: 0, plaster: 1, metal: 2, glass: 3, wood: 4, earth: 5, asphalt: 0, scorch: 6 }

interface Hole {
  life: number
  /** A vehicle the hole rides on, with its place in the vehicle's space. */
  v: Vehicle | null
  local: THREE.Matrix4
}
interface Bit {
  life: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  spin: number
  turn: number
  axis: THREE.Vector3
  floor: number
  size: number
  rang: boolean
  /** Lies on the ground, already drawn in its last place. */
  still: boolean
}

const bit = (): Bit => ({
  life: 0,
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  spin: 0,
  turn: 0,
  axis: new THREE.Vector3(1, 0, 0),
  floor: 0,
  size: 1,
  rang: false,
  still: false
})

/** Everything a shot leaves behind: flash, tracer, brass, holes, flying chips, and flames. All from fixed pools. */
export class ShotFx {
  readonly group = new THREE.Group()
  private readonly holes: THREE.InstancedMesh
  private readonly holeKind: THREE.InstancedBufferAttribute
  private readonly holeList: Hole[] = []
  private hole = 0
  private readonly shells: THREE.InstancedMesh
  private readonly shellList: Bit[] = []
  private shell = 0
  private readonly chunks: THREE.InstancedMesh
  private readonly chunkList: Bit[] = []
  private chunk = 0
  private readonly traces: THREE.InstancedMesh
  private readonly traceLife = new Float32Array(TRACES)
  private trace_ = 0
  private readonly darts: THREE.InstancedMesh
  private readonly dartAge: THREE.InstancedBufferAttribute
  private readonly dartLife = new Float32Array(DARTS)
  private dart_ = 0
  private readonly flashes: THREE.InstancedMesh
  private readonly flashLife = new Float32Array(FLASHES)
  private flash_ = 0
  private readonly flames: THREE.InstancedMesh
  private readonly flameData: THREE.InstancedBufferAttribute
  private flameCount = 0
  /** Called when a case first hits the ground. */
  onRing: ((at: THREE.Vector3, big: boolean) => void) | null = null

  constructor(private readonly puffs: Effects) {
    const pool = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => {
      const i = new THREE.InstancedMesh(g, m, n)
      i.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      i.frustumCulled = false
      i.visible = false
      for (let k = 0; k < n; k++) i.setMatrixAt(k, HIDE)
      this.group.add(i)
      return i
    }

    const quad = new THREE.PlaneGeometry(1, 1)
    this.holeKind = new THREE.InstancedBufferAttribute(new Float32Array(HOLES * 3), 3)
    this.holeKind.setUsage(THREE.DynamicDrawUsage)
    quad.setAttribute('info', this.holeKind)
    this.holes = pool(
      quad,
      new THREE.ShaderMaterial({
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        vertexShader: /* glsl */ `
          attribute vec3 info; varying vec2 vUv2; varying vec3 vInfo;
          void main() { vUv2 = position.xy * 2.0; vInfo = info; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv2; varying vec3 vInfo; uniform vec3 uHaze, uSunColor;
          ${NOISE}
          void main() {
            float r = length(vUv2), a = atan(vUv2.y, vUv2.x), s = vInfo.y * 37.0;
            if (r > 1.0) discard;
            float ragged = vn(vec2(a * 2.2 + s, s)) * 0.5 + vn(vec2(a * 6.0 - s, s + 4.0)) * 0.3;
            vec3 c = vec3(0.03); float o = 0.0;
            vec3 light = uHaze * 0.75 + uSunColor * 0.09;
            int k = int(vInfo.x + 0.5);
            if (k == 0 || k == 1) {
              // A dark core in a chipped crater. Plaster chips wide and pale.
              float rim = k == 1 ? 0.62 : 0.4;
              float chip = smoothstep(rim + ragged * 0.4, rim + ragged * 0.4 - 0.1, r);
              float core = smoothstep(0.24, 0.14, r + ragged * 0.05);
              vec3 pale = (k == 1 ? vec3(0.72, 0.66, 0.56) : vec3(0.5, 0.47, 0.42)) * light;
              float shade = 0.75 + 0.5 * vn(vUv2 * 9.0 + s) - 0.35 * vUv2.y;
              c = mix(pale * shade, vec3(0.02), core);
              o = max(chip * (k == 1 ? 0.95 : 0.85), core);
            } else if (k == 2) {
              float core = smoothstep(0.3, 0.24, r);
              float ring = smoothstep(0.52, 0.4, r) * (1.0 - core);
              c = mix(vec3(0.62) * light * (0.7 + 0.8 * vn(vec2(a * 5.0, s))), vec3(0.012), core);
              o = max(ring * 0.9, core);
            } else if (k == 3) {
              // A star of cracks round a small hole.
              float rays = smoothstep(0.045 / max(r, 0.08), 0.0, abs(sin(a * 5.5 + s + vn(vec2(r * 5.0, s)) * 1.6)));
              float rings = smoothstep(0.06, 0.0, abs(fract(r * 3.4 + vn(vec2(a * 3.0, s)) * 0.5) - 0.5)) * 0.6;
              float core = smoothstep(0.1, 0.07, r);
              c = mix(vec3(0.95) * light, vec3(0.01), core);
              o = max(max(rays, rings) * smoothstep(1.0, 0.25, r) * 0.85, core);
            } else if (k == 4) {
              float split = smoothstep(0.3, 0.1, abs(vUv2.x) * 2.4 + ragged * 0.2) * smoothstep(0.95, 0.4, abs(vUv2.y));
              float core = smoothstep(0.26, 0.16, r);
              c = mix(vec3(0.62, 0.42, 0.22) * light, vec3(0.02), core); o = max(split * 0.85, core);
            } else if (k == 5) {
              float pit = smoothstep(0.75 + ragged * 0.25, 0.2, r);
              c = vec3(0.13, 0.09, 0.06) * light; o = pit * 0.75;
            } else {
              float n = vn(vUv2 * 3.0 + s) * 0.6 + vn(vUv2 * 9.0 - s) * 0.4;
              o = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.7) * 0.88;
              c = vec3(0.014, 0.012, 0.011) * (0.6 + n);
            }
            o *= vInfo.z;
            if (o < 0.01) discard;
            gl_FragColor = vec4(c, o);
          }`
      }),
      HOLES
    )
    this.holes.renderOrder = 1
    for (let i = 0; i < HOLES; i++)
      this.holeList.push({ life: 0, v: null, local: new THREE.Matrix4() })

    const brass = new THREE.MeshStandardMaterial({
      color: '#d8a640',
      roughness: 0.3,
      metalness: 0.6,
      emissive: '#3a2606'
    })
    this.shells = pool(new THREE.CylinderGeometry(0.0055, 0.0055, 0.022, 7), brass, SHELLS)
    const chip = new THREE.DodecahedronGeometry(0.5, 0)
    this.chunks = pool(chip, new THREE.MeshLambertMaterial({ color: '#ffffff' }), CHUNKS)
    this.chunks.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CHUNKS * 3), 3)
    for (let i = 0; i < SHELLS; i++) this.shellList.push(bit())
    for (let i = 0; i < CHUNKS; i++) this.chunkList.push(bit())

    const streak = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
    this.traces = pool(
      streak,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec2 q;
          void main() {
            // The strip turns round its own length to face the camera.
            q = vec2(position.x * 2.0, position.y);
            vec3 from = instanceMatrix[3].xyz, along = instanceMatrix[2].xyz;
            vec3 at = from + along * position.y;
            vec3 side = normalize(cross(along, cameraPosition - at));
            float wide = max(0.012, distance(cameraPosition, at) * 0.0011);
            gl_Position = projectionMatrix * viewMatrix * vec4(at + side * position.x * wide * 2.0, 1.0);
          }`,
        fragmentShader:
          'varying vec2 q; void main() { float a = (1.0 - abs(q.x)) * smoothstep(0.0, 0.7, q.y); gl_FragColor = vec4(vec3(3.2, 2.1, 0.9) * a, a); }'
      }),
      TRACES
    )
    const needle = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
    this.dartAge = new THREE.InstancedBufferAttribute(new Float32Array(DARTS), 1)
    this.dartAge.setUsage(THREE.DynamicDrawUsage)
    needle.setAttribute('gone', this.dartAge)
    this.darts = pool(
      needle,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float gone; varying vec2 q;
          void main() {
            q = vec2(position.x * 2.0, position.y);
            vec3 from = instanceMatrix[3].xyz, along = instanceMatrix[2].xyz;
            float len = max(length(along), 0.01);
            // The streak flies from the muzzle and shortens as it goes into whatever it hits.
            float at = clamp(gone - ${DART_LONG.toFixed(1)} * (1.0 - position.y), 0.0, len);
            vec3 p = from + along * (at / len);
            vec3 side = normalize(cross(along, cameraPosition - p));
            float wide = max(0.016, distance(cameraPosition, p) * 0.0013);
            gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.x * wide * 2.0, 1.0);
          }`,
        fragmentShader:
          'varying vec2 q; void main() { float a = (1.0 - abs(q.x)) * smoothstep(0.0, 0.85, q.y); gl_FragColor = vec4(mix(vec3(3.6, 1.1, 0.2), vec3(5.0, 3.6, 1.7), q.y) * a, a); }'
      }),
      DARTS
    )
    this.flashes = pool(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec2 q; varying float seed;
          void main() {
            q = position.xy * 2.0; seed = instanceMatrix[3].x * 7.0 + instanceMatrix[3].z * 3.0;
            float size = length(instanceMatrix[0].xyz);
            vec4 c = viewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
            c.xy += position.xy * size; c.z += 0.05;
            gl_Position = projectionMatrix * c;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 q; varying float seed; ${NOISE}
          void main() {
            float r = length(q), a = atan(q.y, q.x);
            float star = pow(abs(cos(a * 2.5 + seed)), 5.0) * 0.55 + vn(vec2(a * 3.0, seed)) * 0.4;
            float body = smoothstep(0.24 + star * 0.75, 0.0, r);
            float core = smoothstep(0.3, 0.0, r);
            gl_FragColor = vec4(vec3(5.0, 2.4, 0.7) * body + vec3(6.0, 5.0, 3.4) * core, body);
          }`
      }),
      FLASHES
    )
    const flame = new THREE.PlaneGeometry(1, 1).translate(0, 0.42, 0)
    this.flameData = new THREE.InstancedBufferAttribute(new Float32Array(FLAMES * 4), 4)
    this.flameData.setUsage(THREE.DynamicDrawUsage)
    flame.setAttribute('flame', this.flameData)
    this.flames = pool(
      flame,
      new THREE.ShaderMaterial({
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
          attribute vec4 flame; varying vec2 q; varying vec2 info;
          void main() {
            q = vec2(position.x * 2.0, position.y + 0.08); info = vec2(fract(flame.x * 3.7 + flame.z * 1.9) * 20.0, flame.w);
            vec3 to = cameraPosition - flame.xyz; vec3 side = normalize(vec3(to.z, 0.0, -to.x));
            vec3 at = flame.xyz + side * position.x * flame.w * 0.95 + vec3(0.0, position.y * flame.w * 1.35, 0.0);
            gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 q; varying vec2 info; uniform float uTime, uNight; ${NOISE}
          void main() {
            float t = uTime * 2.1 + info.x;
            vec2 p = vec2(q.x * 1.6 + info.x, q.y * 1.7 - t);
            float n = vn(p * 1.7) * 0.6 + vn(p * 4.1 + 3.0) * 0.4;
            float x = q.x + (vn(vec2(info.x, q.y * 2.0 - t * 1.2)) - 0.5) * 0.7 * q.y;
            float shape = 1.0 - abs(x) * (1.05 + q.y * 1.5) - q.y * 0.75;
            float f = smoothstep(0.05, 0.62, shape + (n - 0.5) * 1.05) * smoothstep(0.0, 0.12, q.y);
            if (f < 0.01) discard;
            vec3 c = mix(vec3(0.75, 0.09, 0.01), vec3(1.0, 0.42, 0.05), smoothstep(0.1, 0.55, f));
            c = mix(c, vec3(1.0, 0.82, 0.38), smoothstep(0.6, 1.0, f));
            gl_FragColor = vec4(c * f * mix(2.3, 3.0, uNight), f * 0.4);
          }`
      }),
      FLAMES
    )
    this.flames.renderOrder = 7
  }

  /** The star of light at a muzzle. */
  flash(at: THREE.Vector3, size: number) {
    const i = this.flash_
    this.flash_ = (i + 1) % FLASHES
    this.flashLife[i] = 0.045
    M.makeScale(size, size, size).setPosition(at)
    this.flashes.setMatrixAt(i, M)
    this.flashes.instanceMatrix.needsUpdate = true
    this.flashes.visible = true
  }

  /** A bullet's streak between two points. */
  trace(a: THREE.Vector3, b: THREE.Vector3) {
    const i = this.trace_
    this.trace_ = (i + 1) % TRACES
    this.traceLife[i] = 0.05
    V.copy(b).sub(a)
    M.identity().setPosition(a)
    M.elements[8] = V.x
    M.elements[9] = V.y
    M.elements[10] = V.z
    this.traces.setMatrixAt(i, M)
    this.traces.instanceMatrix.needsUpdate = true
    this.traces.visible = true
  }

  /** A streak that you can follow as it flies between two points. late holds it back by some seconds. */
  dart(a: THREE.Vector3, b: THREE.Vector3, late = 0) {
    const i = this.dart_
    this.dart_ = (i + 1) % DARTS
    V.copy(b).sub(a)
    const len = V.length()
    this.dartLife[i] = late + (len + DART_LONG) / DART_SPEED
    this.dartAge.setX(i, -late * DART_SPEED)
    M.identity().setPosition(a)
    M.elements[8] = V.x
    M.elements[9] = V.y
    M.elements[10] = V.z
    this.darts.setMatrixAt(i, M)
    this.darts.instanceMatrix.needsUpdate = true
    this.darts.visible = true
  }

  private fly(dt: number) {
    for (let i = 0; i < DARTS; i++)
      if (this.dartLife[i] > 0) this.dartAge.setX(i, this.dartAge.getX(i) + dt * DART_SPEED)
    this.dartAge.needsUpdate = true
    this.fade(this.darts, this.dartLife, dt)
  }

  /** Marks a surface. The mark follows v when it is on a vehicle. */
  mark(
    kind: keyof typeof HOLE,
    at: THREE.Vector3,
    normal: THREE.Vector3,
    size: number,
    v: Vehicle | null = null,
    life = 60
  ) {
    const i = this.hole
    this.hole = (i + 1) % HOLES
    const h = this.holeList[i]
    h.life = life
    h.v = v
    Q.setFromUnitVectors(Z, normal)
    V.copy(at).addScaledVector(normal, 0.006)
    M.compose(V, Q, S.setScalar(size))
    if (v) {
      Q.copy(v.quaternion).invert()
      h.local
        .makeRotationFromQuaternion(Q)
        .multiply(W4.makeTranslation(-v.position.x, -v.position.y, -v.position.z))
        .multiply(M)
    }
    this.holes.setMatrixAt(i, M)
    this.holeKind.setXYZ(i, HOLE[kind], Math.random(), 1)
    this.holeKind.needsUpdate = true
    this.holes.instanceMatrix.needsUpdate = true
    this.holes.visible = true
  }

  /** Throws an empty case out of a gun. big is a shotgun shell. */
  eject(at: THREE.Vector3, vx: number, vy: number, vz: number, floor: number, big: boolean) {
    const b = this.shellList[this.shell]
    this.shell = (this.shell + 1) % SHELLS
    this.launch(b, at, vx, vy, vz, floor, big ? 2.3 : 1, 7)
    b.spin = 14 + Math.random() * 16
    this.shells.visible = true
  }

  /** Throws a chip of rubble. */
  chip(
    at: THREE.Vector3,
    vx: number,
    vy: number,
    vz: number,
    floor: number,
    size: number,
    color: THREE.Color
  ) {
    const i = this.chunk
    this.chunk = (i + 1) % CHUNKS
    this.launch(this.chunkList[i], at, vx, vy, vz, floor, size, 3.5 + Math.random() * 2)
    this.chunkList[i].spin = 5 + Math.random() * 12
    this.chunks.setColorAt(i, color)
    if (this.chunks.instanceColor) this.chunks.instanceColor.needsUpdate = true
    this.chunks.visible = true
  }

  private launch(
    b: Bit,
    at: THREE.Vector3,
    vx: number,
    vy: number,
    vz: number,
    floor: number,
    size: number,
    life: number
  ) {
    b.x = at.x
    b.y = at.y
    b.z = at.z
    b.vx = vx
    b.vy = vy
    b.vz = vz
    b.floor = floor
    b.size = size
    b.life = life
    b.rang = b.still = false
    b.turn = Math.random() * 6
    b.axis.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
  }

  /** Shows one flame this frame. Call for every flame before update. */
  flame(x: number, y: number, z: number, size: number) {
    if (this.flameCount >= FLAMES) return
    this.flameData.setXYZW(this.flameCount++, x, y, z, size)
  }

  /** Dust, sparks, chips, splinters, or spray where a bullet meets a surface, plus its hole. */
  impact(
    kind: Surface,
    at: THREE.Vector3,
    n: THREE.Vector3,
    size: number,
    v: Vehicle | null = null
  ) {
    const { puffs } = this
    const [x, y, z] = [at.x + n.x * 0.04, at.y + n.y * 0.04, at.z + n.z * 0.04]
    const away = (k: number) => [n.x * k, n.y * k + 0.3, n.z * k] as const
    if (kind === 'water') {
      for (let i = 0; i < 5; i++)
        puffs.puff('spray', x, y, z, 0.16 * size, 0, 2.6 + i * 0.7, 0, 0.7)
      return
    }
    if (kind === 'flesh') {
      // Cloth dust only.
      puffs.puff('dust', x, y, z, 0.12, ...away(0.6), 0.5)
      return
    }
    if (kind === 'metal') {
      puffs.sparks(x, y, z, 5, 3.4)
      puffs.puff('exhaust', x, y, z, 0.12, ...away(0.8), 0.2)
    } else if (kind === 'glass') {
      puffs.puff('spray', x, y, z, 0.07, ...away(1), 0.9)
      puffs.puff('spray', x, y, z, 0.05, ...away(1.6), 0.9)
    } else {
      const pale = kind === 'plaster' || kind === 'stone' ? 'tyre' : 'dust'
      const n2 = kind === 'earth' ? 4 : 3
      for (let i = 0; i < n2; i++)
        puffs.puff(pale, x, y, z, 0.13 * size, ...away(0.7 + i * 1.1), 0.45)
      if (kind === 'stone' || kind === 'asphalt') puffs.sparks(x, y, z, 2, 2)
      CHIP.set(
        kind === 'wood'
          ? '#a8743c'
          : kind === 'plaster'
            ? '#d8c8a8'
            : kind === 'earth'
              ? '#6b4a2e'
              : '#8b8378'
      )
      for (let i = 0; i < 2; i++)
        this.chip(
          at,
          n.x * 2.4 + (Math.random() - 0.5) * 2.4,
          n.y * 2.4 + 1.2 + Math.random() * 1.6,
          n.z * 2.4 + (Math.random() - 0.5) * 2.4,
          at.y - 1.6,
          0.012 + Math.random() * 0.016,
          CHIP
        )
    }
    const wide = {
      stone: 0.13,
      plaster: 0.19,
      asphalt: 0.12,
      metal: 0.05,
      glass: 0.3,
      wood: 0.1,
      earth: 0.16
    }[kind]
    this.mark(kind, at, n, wide * (0.8 + Math.random() * 0.5) * Math.min(1.5, size), v)
  }

  update(dt: number) {
    if (this.holes.visible) this.age(dt)
    if (this.traces.visible) this.fade(this.traces, this.traceLife, dt)
    if (this.darts.visible) this.fly(dt)
    if (this.flashes.visible) this.fade(this.flashes, this.flashLife, dt)
    if (this.shells.visible) this.tumble(this.shells, this.shellList, dt, true)
    if (this.chunks.visible) this.tumble(this.chunks, this.chunkList, dt, false)
    this.flames.visible = this.flameCount > 0
    if (this.flameCount) {
      this.flames.count = this.flameCount
      this.flameData.needsUpdate = true
      this.flameCount = 0
    }
  }

  private fade(m: THREE.InstancedMesh, life: Float32Array, dt: number) {
    let live = false
    for (let i = 0; i < life.length; i++) {
      if (life[i] <= 0) continue
      life[i] -= dt
      if (life[i] <= 0) {
        m.setMatrixAt(i, HIDE)
        m.instanceMatrix.needsUpdate = true
      } else live = true
    }
    m.visible = live
  }

  private age(dt: number) {
    let live = false
    let moved = false
    for (let i = 0; i < HOLES; i++) {
      const h = this.holeList[i]
      if (h.life <= 0) continue
      h.life -= dt
      if (h.life <= 0) {
        this.holes.setMatrixAt(i, HIDE)
        h.v = null
        moved = true
        continue
      }
      live = true
      if (h.life < 4) {
        this.holeKind.setZ(i, h.life / 4)
        this.holeKind.needsUpdate = true
      }
      if (h.v) {
        M.makeRotationFromQuaternion(h.v.quaternion).setPosition(h.v.position).multiply(h.local)
        this.holes.setMatrixAt(i, M)
        moved = true
      }
    }
    if (moved) this.holes.instanceMatrix.needsUpdate = true
    this.holes.visible = live
  }

  /** Removes marks from a vehicle, as when its glass falls out or it is repaired. */
  wipe(v: Vehicle) {
    for (const h of this.holeList) if (h.v === v) h.life = Math.min(h.life, 0.001)
  }

  private tumble(m: THREE.InstancedMesh, list: Bit[], dt: number, ring: boolean) {
    let live = false
    for (let i = 0; i < list.length; i++) {
      const b = list[i]
      if (b.life <= 0) continue
      b.life -= dt
      live = true
      // A case at rest needs no more work until it fades.
      if (ring && b.rang && !b.vy && b.life > 0.5 && b.still) continue
      b.vy -= 9.81 * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      const low = b.floor + (ring ? 0.006 * b.size : b.size * 0.3)
      if (b.y < low) {
        b.y = low
        if (ring && !b.rang) this.onRing?.(V.set(b.x, b.y, b.z), b.size > 1.5)
        b.rang = true
        b.vy = Math.abs(b.vy) > 0.7 ? Math.abs(b.vy) * 0.34 : 0
        b.vx *= 0.45
        b.vz *= 0.45
        b.spin *= b.vy ? 0.5 : 0
        // Cases end up lying on their side.
        if (!b.vy && ring) b.axis.set(b.axis.z, 0, -b.axis.x).normalize()
      }
      b.turn += b.spin * dt
      b.still = b.rang && !b.vy && Math.abs(b.vx) + Math.abs(b.vz) < 0.01
      if (ring && b.rang && !b.vy) Q.setFromAxisAngle(b.axis, Math.PI / 2)
      else Q.setFromAxisAngle(b.axis, b.turn)
      const k = b.size * Math.min(1, b.life * 2)
      M.compose(V.set(b.x, b.y, b.z), Q, S.setScalar(k))
      m.setMatrixAt(i, b.life > 0 ? M : HIDE)
    }
    m.instanceMatrix.needsUpdate = true
    m.visible = live
  }

  clear() {
    for (const h of this.holeList) h.life = Math.min(h.life, 0.001)
  }
}

const W4 = new THREE.Matrix4()
const CHIP = new THREE.Color()
