import * as THREE from 'three'
import { shared } from '../render/shared'

const COUNT = 900
const MARKS = 700

const noise = /* glsl */ `
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`

/** How a puff behaves: colour, whether it glows, growth, drag, and rise. */
interface Look {
  color: [number, number, number]
  /** 0 is lit by the sky, 1 glows by itself. */
  glow: number
  alpha: number
  grow: number
  drag: number
  rise: number
  life: number
}

const LOOKS = {
  exhaust: {
    color: [0.32, 0.31, 0.3],
    glow: 0,
    alpha: 0.16,
    grow: 1.1,
    drag: 1.6,
    rise: 0.5,
    life: 0.9
  },
  diesel: {
    color: [0.05, 0.05, 0.055],
    glow: 0,
    alpha: 0.34,
    grow: 1.6,
    drag: 1.4,
    rise: 1,
    life: 1.3
  },
  tyre: {
    color: [0.7, 0.69, 0.67],
    glow: 0,
    alpha: 0.26,
    grow: 2.1,
    drag: 1.8,
    rise: 0.7,
    life: 1.3
  },
  dust: {
    color: [0.52, 0.4, 0.27],
    glow: 0,
    alpha: 0.34,
    grow: 2.3,
    drag: 1.5,
    rise: 0.45,
    life: 1.7
  },
  smoke: {
    color: [0.36, 0.36, 0.37],
    glow: 0,
    alpha: 0.3,
    grow: 1.5,
    drag: 0.8,
    rise: 1.7,
    life: 2.2
  },
  soot: {
    color: [0.02, 0.02, 0.02],
    glow: 0,
    alpha: 0.6,
    grow: 2,
    drag: 0.6,
    rise: 2.6,
    life: 2.8
  },
  fire: {
    color: [1, 0.34, 0.06],
    glow: 1,
    alpha: 0.8,
    grow: 0.5,
    drag: 1.2,
    rise: 2.4,
    life: 0.55
  },
  blast: { color: [1, 0.42, 0.1], glow: 1, alpha: 0.95, grow: 3.2, drag: 3.4, rise: 2, life: 0.7 },
  spark: { color: [1, 0.6, 0.2], glow: 2, alpha: 1, grow: 0, drag: 0.3, rise: -9, life: 0.5 },
  spray: {
    color: [0.93, 0.96, 0.97],
    glow: 0,
    alpha: 0.2,
    grow: 2.2,
    drag: 1.6,
    rise: -3.4,
    life: 0.6
  },
  steam: {
    color: [0.85, 0.86, 0.87],
    glow: 0,
    alpha: 0.2,
    grow: 1.6,
    drag: 1,
    rise: 1.4,
    life: 1.5
  },
  pink: {
    color: [0.9, 0.16, 0.42],
    glow: 0,
    alpha: 0.5,
    grow: 1.1,
    drag: 0.9,
    rise: 0.35,
    life: 3.6
  },
  saffron: {
    color: [0.95, 0.45, 0.08],
    glow: 0,
    alpha: 0.5,
    grow: 1.1,
    drag: 0.9,
    rise: 0.35,
    life: 3.6
  },
  green: {
    color: [0.12, 0.6, 0.32],
    glow: 0,
    alpha: 0.5,
    grow: 1.1,
    drag: 0.9,
    rise: 0.35,
    life: 3.6
  },
  star: { color: [1, 1, 1], glow: 2, alpha: 1, grow: 0, drag: 1.6, rise: -2.4, life: 1.3 }
} satisfies Record<string, Look>
export type Puff = keyof typeof LOOKS

/** Smoke, dust, fire, sparks, spray, and skid marks. Everything comes from fixed pools. */
export class Effects {
  readonly group = new THREE.Group()
  private readonly place = new Float32Array(COUNT * 4)
  private readonly tone = new Float32Array(COUNT * 4)
  private readonly extra = new Float32Array(COUNT * 4)
  private readonly speed = new Float32Array(COUNT * 3)
  private readonly age = new Float32Array(COUNT).fill(9)
  private readonly look: Look[] = new Array(COUNT).fill(LOOKS.exhaust)
  private readonly big = new Float32Array(COUNT)
  private next = 0
  private alive = 0
  private readonly puffs: THREE.InstancedBufferGeometry
  private readonly origin = new THREE.Vector3()
  private readonly marks: THREE.BufferGeometry
  private readonly markMesh: THREE.Mesh
  private mark = 0
  private readonly seed = { v: 1 }

  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1)
    this.puffs = new THREE.InstancedBufferGeometry()
    this.puffs.index = quad.index
    this.puffs.setAttribute('position', quad.attributes.position)
    const add = (name: string, a: Float32Array) => {
      const b = new THREE.InstancedBufferAttribute(a, 4)
      b.setUsage(THREE.DynamicDrawUsage)
      this.puffs.setAttribute(name, b)
    }
    add('place', this.place)
    add('tone', this.tone)
    add('extra', this.extra)
    this.puffs.instanceCount = 0
    const cloud = new THREE.Mesh(
      this.puffs,
      new THREE.ShaderMaterial({
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        // Alpha blending and glow in one pass: glowing puffs write no alpha.
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
          attribute vec4 place, tone, extra;
          varying vec2 vUv; varying vec4 vTone; varying vec4 vExtra; varying float vFade;
          void main() {
            vUv = position.xy; vTone = tone; vExtra = extra;
            vec4 c = modelViewMatrix * vec4(place.xyz, 1.0);
            float s = sin(extra.y), k = cos(extra.y);
            vec2 q = mat2(k, s, -s, k) * position.xy * place.w;
            c.xy += q;
            vFade = smoothstep(0.3, 1.6, -c.z);
            gl_Position = projectionMatrix * c;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv; varying vec4 vTone; varying vec4 vExtra; varying float vFade;
          uniform vec3 uHaze, uSunColor; uniform float uNight;
          ${noise}
          void main() {
            float r = length(vUv) * 2.0;
            if (r > 1.0) discard;
            float n = vn(vUv * 5.0 + vExtra.z * 17.0) * 0.65 + vn(vUv * 12.0 - vExtra.z * 9.0) * 0.35;
            float body = vExtra.x > 1.5 ? smoothstep(1.0, 0.0, r) : smoothstep(1.0, 0.25, r + (n - 0.5) * 0.9);
            float a = vTone.a * body * vFade;
            if (a < 0.004) discard;
            vec3 lit = vTone.rgb * (uHaze * 0.8 + uSunColor * 0.13 * (1.0 - vUv.y * -0.8));
            vec3 hot = vTone.rgb * mix(1.9, 2.6, uNight) * (0.5 + n);
            float glow = min(vExtra.x, 1.0);
            gl_FragColor = vec4(mix(lit, hot, glow) * a, a * (1.0 - glow * 0.85));
          }`
      })
    )
    cloud.frustumCulled = false
    cloud.renderOrder = 6

    this.marks = new THREE.BufferGeometry()
    this.marks.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3).setUsage(THREE.DynamicDrawUsage)
    )
    this.marks.setAttribute(
      'dark',
      new THREE.BufferAttribute(new Float32Array(MARKS * 4), 1).setUsage(THREE.DynamicDrawUsage)
    )
    this.marks.setAttribute(
      'side',
      new THREE.BufferAttribute(
        new Float32Array(MARKS * 4).map((_, i) => (i % 2 ? 1 : -1)),
        1
      )
    )
    const index = new Uint16Array(MARKS * 6)
    for (let i = 0; i < MARKS; i++)
      index.set(
        [0, 1, 2, 2, 1, 3].map(k => k + i * 4),
        i * 6
      )
    this.marks.setIndex(new THREE.BufferAttribute(index, 1))
    this.markMesh = new THREE.Mesh(
      this.marks,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader:
          'attribute float dark, side; varying float vDark, vSide; void main() { vDark = dark; vSide = side; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying float vDark, vSide; void main() { float a = vDark * smoothstep(1.0, 0.7, abs(vSide)); if (a < 0.01) discard; gl_FragColor = vec4(0.018, 0.017, 0.016, a); }'
      })
    )
    this.markMesh.frustumCulled = false
    this.markMesh.renderOrder = 1
    this.group.add(this.markMesh, cloud)
  }

  private random() {
    // A tiny generator avoids Math.random's cost in bursts and keeps tests repeatable.
    this.seed.v = (this.seed.v * 16807) % 2147483647
    return this.seed.v / 2147483647
  }

  /** Releases one puff. size is metres across. */
  puff(
    kind: Puff,
    x: number,
    y: number,
    z: number,
    size: number,
    vx = 0,
    vy = 0,
    vz = 0,
    spread = 0.3,
    /** Replaces the kind's own colour, as in fireworks. */
    color?: [number, number, number]
  ) {
    const i = this.next
    this.next = (this.next + 1) % COUNT
    this.alive = Math.min(COUNT, Math.max(this.alive, i + 1))
    const r = () => (this.random() - 0.5) * 2 * spread
    const l: Look = color ? { ...LOOKS[kind], color } : LOOKS[kind]
    this.look[i] = l
    this.age[i] = 0
    this.big[i] = size * (0.75 + this.random() * 0.5)
    this.place[i * 4] = x - this.origin.x + r() * 0.3
    this.place[i * 4 + 1] = y - this.origin.y + r() * 0.3
    this.place[i * 4 + 2] = z - this.origin.z + r() * 0.3
    this.speed[i * 3] = vx + r()
    this.speed[i * 3 + 1] = vy + r() * 0.6
    this.speed[i * 3 + 2] = vz + r()
    this.extra[i * 4] = l.glow
    this.extra[i * 4 + 1] = this.random() * 6.28
    this.extra[i * 4 + 2] = this.random()
    this.extra[i * 4 + 3] = 0
  }

  explode(x: number, y: number, z: number, size: number) {
    for (let i = 0; i < 20; i++) {
      const a = this.random() * 6.28
      const s = (2 + this.random() * 7) * size
      this.puff(
        'blast',
        x,
        y + 0.6,
        z,
        0.95 * size,
        Math.cos(a) * s,
        1 + this.random() * 5 * size,
        Math.sin(a) * s,
        1
      )
    }
    for (let i = 0; i < 22; i++) {
      const a = this.random() * 6.28
      const s = (1 + this.random() * 3.5) * size
      this.puff(
        'soot',
        x,
        y + 1,
        z,
        2 * size,
        Math.cos(a) * s,
        2 + this.random() * 4,
        Math.sin(a) * s,
        1
      )
    }
    this.sparks(x, y + 0.6, z, 40, 9)
  }

  sparks(x: number, y: number, z: number, count: number, force: number) {
    for (let i = 0; i < count; i++) {
      const a = this.random() * 6.28
      const s = force * (0.3 + this.random() * 0.7)
      this.puff(
        'spark',
        x,
        y,
        z,
        0.06,
        Math.cos(a) * s,
        this.random() * s * 0.8,
        Math.sin(a) * s,
        0.5
      )
    }
  }

  /** Lays one piece of tyre mark between two points. l is the direction across it, and w is half its width. */
  skid(
    a: THREE.Vector3,
    b: THREE.Vector3,
    lx: number,
    lz: number,
    w: number,
    dark: number,
    darkBefore: number
  ) {
    const i = this.mark
    this.mark = (this.mark + 1) % MARKS
    const p = this.marks.attributes.position.array as Float32Array
    const d = this.marks.attributes.dark.array as Float32Array
    const o = this.markAt
    const put = (k: number, x: number, y: number, z: number, v: number) => {
      p[(i * 4 + k) * 3] = x - o.x
      p[(i * 4 + k) * 3 + 1] = y - o.y + 0.02
      p[(i * 4 + k) * 3 + 2] = z - o.z
      d[i * 4 + k] = v
    }
    put(0, a.x - lx * w, a.y, a.z - lz * w, darkBefore)
    put(1, a.x + lx * w, a.y, a.z + lz * w, darkBefore)
    put(2, b.x - lx * w, b.y, b.z - lz * w, dark)
    put(3, b.x + lx * w, b.y, b.z + lz * w, dark)
    this.marks.attributes.position.needsUpdate = true
    this.marks.attributes.dark.needsUpdate = true
  }
  private readonly markAt = new THREE.Vector3()

  update(dt: number, camera: THREE.Vector3) {
    // Both pools follow the camera in large steps, which keeps vertex positions small and precise.
    const { origin, markAt } = this
    if (origin.distanceToSquared(camera) > 400 * 400) {
      const [dx, dy, dz] = [
        Math.round(camera.x) - origin.x,
        Math.round(camera.y) - origin.y,
        Math.round(camera.z) - origin.z
      ]
      for (let i = 0; i < COUNT; i++) {
        this.place[i * 4] -= dx
        this.place[i * 4 + 1] -= dy
        this.place[i * 4 + 2] -= dz
      }
      origin.set(origin.x + dx, origin.y + dy, origin.z + dz)
    }
    if (markAt.distanceToSquared(camera) > 700 * 700) {
      markAt.set(Math.round(camera.x), Math.round(camera.y), Math.round(camera.z))
      ;(this.marks.attributes.dark.array as Float32Array).fill(0)
      this.marks.attributes.dark.needsUpdate = true
    }
    this.markMesh.position.copy(markAt)
    this.group.children[1].position.copy(origin)
    let last = 0
    for (let i = 0; i < this.alive; i++) {
      const l = this.look[i]
      const age = this.age[i] + dt
      this.age[i] = age
      if (age >= l.life) {
        this.place[i * 4 + 3] = 0
        continue
      }
      last = i + 1
      const k = Math.exp(-l.drag * dt)
      const s = this.speed
      const spark = l.glow > 1
      s[i * 3] *= k
      s[i * 3 + 1] = spark
        ? s[i * 3 + 1] + l.rise * dt
        : s[i * 3 + 1] * k + l.rise * dt * (l.rise < 0 ? 1 : l.drag)
      s[i * 3 + 2] *= k
      this.place[i * 4] += s[i * 3] * dt
      this.place[i * 4 + 1] += s[i * 3 + 1] * dt
      this.place[i * 4 + 2] += s[i * 3 + 2] * dt
      const t = age / l.life
      this.place[i * 4 + 3] = this.big[i] * (1 + l.grow * t)
      this.extra[i * 4 + 1] += dt * 0.35 * (i & 1 ? 1 : -1)
      this.tone[i * 4] = l.color[0]
      this.tone[i * 4 + 1] = l.color[1] * (l.glow ? 1 - t * 0.6 : 1)
      this.tone[i * 4 + 2] = l.color[2]
      this.tone[i * 4 + 3] = l.alpha * Math.min(1, t * 8) * (1 - t) ** (l.glow ? 0.7 : 1.3)
    }
    this.alive = last
    if (this.next > last + 40 && last < COUNT / 2) this.next = last
    this.puffs.instanceCount = last
    if (last)
      for (const n of ['place', 'tone', 'extra']) this.puffs.attributes[n].needsUpdate = true
  }
}
