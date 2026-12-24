import * as THREE from 'three'
import { patch } from '../render/shared'
import type { Env } from './animal'
import { buffers, LAMP_GLSL, type Pack } from './render'
import type { Sound } from './voice'

/** Most pigeons alive at once, over all flocks. */
export const BIRDS = 512
/** Numbers sent to the graphics card for each bird: place and heading, movement, colour, then size. */
const EACH = 13

const VERT = /* glsl */ `
attribute vec4 aPos; attribute vec4 aMove; attribute vec4 aTint; attribute float aSize;
vec3 tip(vec3 p, vec3 o, float a) { float s = sin(a), c = cos(a); p -= o; return o + vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 bank(vec3 p, float a) { float s = sin(a), c = cos(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
vec3 face(vec3 p, float a) { float s = sin(a), c = cos(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
`
/** On the ground. aMove holds the step clock, body dip, head thrust, and how fast it walks. */
const STAND = /* glsl */ `
vec3 pose(vec3 p) {
  float leg = 1.0 - smoothstep(0.03, 0.06, p.y);
  float side = p.x > 0.0 ? 0.0 : 3.14159;
  float swing = sin(aMove.x + side);
  p.z += leg * swing * 0.028 * aMove.w;
  p.y += leg * max(0.0, cos(aMove.x + side)) * 0.022 * aMove.w;
  // The body and drooping tail tip together about the hips. The legs stay upright.
  float body = max(smoothstep(0.045, 0.075, p.y), smoothstep(0.02, 0.05, -p.z));
  float neck = smoothstep(0.03, 0.12, p.z) * smoothstep(0.1, 0.17, p.y);
  p.z += neck * aMove.z * 0.03;
  vec3 q = tip(p, vec3(0.0, 0.14, 0.05), neck * aMove.y * 1.1);
  q = tip(q, vec3(0.0, 0.075, 0.0), body * (aMove.y * 0.75 + 0.2));
  return q;
}`
/** In the air. aMove holds the wing angle, how far the tips lag, body pitch, and bank. */
const FLY = /* glsl */ `
vec3 pose(vec3 p) {
  float s = sign(p.x), x = abs(p.x);
  float open = smoothstep(0.03, 0.06, x);
  // Wings pull in on the upstroke and in a fast glide.
  float hand = max(0.0, x - 0.16);
  float a = aMove.x * open;
  vec2 q = vec2(x - 0.035, p.y);
  float ca = cos(a), sa = sin(a);
  if (x > 0.035) {
    float b = a + aMove.y * smoothstep(0.1, 0.3, x);
    q = vec2(cos(a) * min(q.x, 0.125) + cos(b) * hand, sin(a) * min(q.x, 0.125) + sin(b) * hand) + vec2(-sa, ca) * p.y;
    p.z -= hand * (0.25 + 0.5 * max(0.0, -aMove.y));
    p.x = s * (q.x + 0.035);
    p.y = q.y;
  }
  p = tip(p, vec3(0.0), -aMove.z);
  return bank(p, aMove.w);
}`

const material = (skin: THREE.Texture, key: string, pose: string) => {
  const uniforms = { uSkin: { value: skin } }
  const m = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0
  })
  patch(m, key, {
    uniforms,
    vertexHead: `${VERT}${pose}\nattribute vec4 aInk; attribute vec4 aPaint; varying vec2 vTex; varying vec3 vShade; varying vec4 vHue;`,
    fragmentHead:
      'uniform sampler2D uSkin; varying vec2 vTex; varying vec3 vShade; varying vec4 vHue;',
    map: `vec3 tex = texture2D(uSkin, vTex).rgb;
      float grey = dot(tex, vec3(0.3, 0.59, 0.11));
      // Tint some birds white, dark, or brown, and keep the pink feet.
      float feet = smoothstep(0.04, 0.14, tex.r - tex.g);
      vec3 col = mix(mix(tex, vec3(grey), 0.55) * vHue.rgb, vec3(grey) * vHue.rgb * 1.5, vHue.a);
      float gloss = smoothstep(0.02, 0.12, tex.b - tex.r) * vShade.z;
      col *= mix(vec3(1.0), mix(vec3(0.7, 1.5, 1.0), vec3(1.25, 0.85, 1.4), abs(dot(normalize(vNormal), normalize(vViewPosition)))), gloss * 0.7);
      diffuseColor.rgb = mix(col, tex, feet) * mix(0.55, 1.0, vShade.x);`,
    emissive: `float openSky = vShade.x;\n${LAMP_GLSL}`,
    lamps: false
  })
  const bend = `
    vec3 at0 = pose(position);
    vec3 n0 = normalize(pose(position + normal * 0.004) - at0);`
  const inner = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    inner.call(m, s, r)
    s.vertexShader = s.vertexShader
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>\n${bend}\nobjectNormal = face(n0, aPos.w);`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTex = uv; vShade = vec3(aPaint.x, 0.0, smoothstep(0.03, 0.09, position.z)); vHue = aTint;
        transformed = face(at0, aPos.w) * aSize + aPos.xyz;`
      )
  }
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  depth.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT}${pose}`)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed = face(pose(position), aPos.w) * aSize + aPos.xyz;'
      )
  }
  depth.customProgramCacheKey = () => `${key}-depth`
  return { m, depth }
}

/** Draws every pigeon with one mesh for birds on the ground and one for birds in the air. */
export class Birds {
  readonly meshes: THREE.Mesh<THREE.InstancedBufferGeometry>[] = []
  private readonly data: Float32Array[] = []
  private readonly slots: THREE.InstancedInterleavedBuffer[] = []
  private readonly count = [0, 0]

  constructor(pack: Pack, standing: THREE.Texture, flying: THREE.Texture) {
    for (const [i, kind] of ['pigeon', 'pigeon_wings'].entries()) {
      const b = pack.kinds.get(kind)
      if (!b) throw new Error(`The animal file has no ${kind} model.`)
      const { at, index } = buffers(pack, b)
      const g = new THREE.InstancedBufferGeometry()
      for (const k of ['position', 'normal', 'uv', 'aPaint']) g.setAttribute(k, at[k])
      const data = new Float32Array(BIRDS * EACH)
      const slot = new THREE.InstancedInterleavedBuffer(data, EACH, 1)
      slot.setUsage(THREE.DynamicDrawUsage)
      g.setAttribute('aPos', new THREE.InterleavedBufferAttribute(slot, 4, 0))
      g.setAttribute('aMove', new THREE.InterleavedBufferAttribute(slot, 4, 4))
      g.setAttribute('aTint', new THREE.InterleavedBufferAttribute(slot, 4, 8))
      g.setAttribute('aSize', new THREE.InterleavedBufferAttribute(slot, 1, 12))
      g.setIndex(index)
      g.setDrawRange(b.lods[0][0], b.lods[0][1])
      const { m, depth } = material(
        i ? flying : standing,
        i ? 'pigeon-fly' : 'pigeon-stand',
        i ? FLY : STAND
      )
      const mesh = new THREE.Mesh(g, m)
      mesh.customDepthMaterial = depth
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      this.meshes.push(mesh)
      this.data.push(data)
      this.slots.push(slot)
    }
  }

  begin() {
    this.count[0] = this.count[1] = 0
  }

  /** Reserves the next bird and returns where its numbers start. Returns -1 when full. */
  next(flying: number) {
    const k = this.count[flying]
    if (k >= BIRDS) return -1
    this.count[flying] = k + 1
    return k * EACH
  }

  buffer(flying: number) {
    return this.data[flying]
  }

  end() {
    for (let i = 0; i < 2; i++) {
      const n = this.count[i]
      const mesh = this.meshes[i]
      mesh.geometry.instanceCount = n
      mesh.visible = n > 0
      const s = this.slots[i]
      s.clearUpdateRanges()
      if (n) {
        s.addUpdateRange(0, n * EACH)
        s.needsUpdate = true
      }
    }
  }
}

const GROUND = 0
const FLYING = 1
const LANDING = 2
const TAU = Math.PI * 2
/** Numbers kept for each bird. */
const N = 19
const [X, Y, Z, VX, VY, VZ, H, MODE, WAIT, CLOCK, DIP, PACE, GX, GZ, OWN, WING, BANK, PITCH, GY] =
  Array.from({ length: N }, (_, i) => i)

const TINTS = [
  [0.42, 0.47, 0.56, 0],
  [0.44, 0.48, 0.56, 0],
  [0.36, 0.4, 0.48, 0],
  [0.24, 0.25, 0.3, 0.4],
  [0.78, 0.76, 0.73, 0.85],
  [0.5, 0.37, 0.29, 0.7]
]

export class Flock {
  readonly position = new THREE.Vector3()
  onSound: ((id: Sound, at: THREE.Vector3) => void) | null = null
  private readonly s: Float32Array
  private readonly tint: Float32Array
  private aloft = 0
  private alarm = false
  private fromX = 0
  private fromZ = 0
  private readonly spread: number
  private readonly spin: number

  constructor(
    private readonly env: Env,
    x: number,
    z: number,
    readonly count: number
  ) {
    this.position.set(x, env.ground(x, z), z)
    this.s = new Float32Array(count * N)
    this.tint = new Float32Array(count * 4)
    this.spread = 1.2 + Math.sqrt(count) * 0.42
    this.spin = Math.random() < 0.5 ? 1 : -1
    for (let i = 0; i < count; i++) {
      const o = i * N
      this.spot(o)
      this.s[o + X] = this.s[o + GX]
      this.s[o + Z] = this.s[o + GZ]
      this.s[o + Y] = this.s[o + GY]
      this.s[o + H] = Math.random() * TAU
      this.s[o + CLOCK] = Math.random() * 20
      this.s[o + OWN] = Math.random()
      this.s[o + WAIT] = Math.random() * 3
      const t = TINTS[Math.floor(Math.random() ** 1.3 * TINTS.length)]
      const k = 0.85 + Math.random() * 0.3
      this.tint.set([t[0] * k, t[1] * k, t[2] * k, t[3]], i * 4)
    }
  }

  /** Picks a place on the ground, thickest near the middle of the flock. */
  private spot(o: number) {
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * TAU
      const r = Math.random() ** 0.7 * this.spread
      const x = this.position.x + Math.sin(a) * r
      const z = this.position.z + Math.cos(a) * r
      if (k < 5 && (this.env.blocked(x, z) || this.env.water(x, z) > this.env.ground(x, z)))
        continue
      this.s[o + GX] = x
      this.s[o + GZ] = z
      this.s[o + GY] = this.env.ground(x, z)
      return
    }
  }

  startle() {
    if (this.alarm) return
    this.alarm = true
    this.aloft = 9 + Math.random() * 6
    if (!this.fromX && !this.fromZ) {
      const a = Math.random() * TAU
      this.fromX = this.position.x + Math.sin(a) * 4
      this.fromZ = this.position.z + Math.cos(a) * 4
    }
    for (let i = 0; i < this.count; i++) {
      const o = i * N
      // The scare spreads outwards from whatever caused it.
      this.s[o + WAIT] =
        Math.hypot(this.s[o + X] - this.fromX, this.s[o + Z] - this.fromZ) * 0.055 +
        Math.random() * 0.22
    }
    this.onSound?.('pigeons', this.position)
  }

  update(
    dt: number,
    birds: Birds,
    ax: number,
    ay: number,
    az: number,
    threats: Float32Array,
    count: number,
    seen: boolean
  ) {
    const { s, position: c } = this
    let danger = false
    for (let i = 0; i < count; i++) {
      const v = threats[i * 3 + 2]
      const d = Math.hypot(threats[i * 3] - c.x, threats[i * 3 + 1] - c.z) - this.spread
      if (v > 2.6 && d < 2 + v * 0.45) {
        danger = true
        this.fromX = threats[i * 3]
        this.fromZ = threats[i * 3 + 1]
      }
    }
    if (danger) {
      if (this.alarm) this.aloft = Math.max(this.aloft, 4)
      else this.startle()
    }
    if (this.alarm) {
      this.aloft -= dt
      if (this.aloft < -9) {
        this.alarm = false
        this.fromX = this.fromZ = 0
      }
    }
    const down = this.aloft <= 0
    const push = 1 - Math.exp(-2.6 * dt)
    for (let i = 0; i < this.count; i++) {
      const o = i * N
      const own = s[o + OWN]
      s[o + WAIT] -= dt
      if (s[o + MODE] === GROUND) {
        if (this.alarm && !down && s[o + WAIT] <= 0) {
          s[o + MODE] = FLYING
          s[o + CLOCK] = own * TAU
          const a =
            Math.atan2(s[o + X] - this.fromX, s[o + Z] - this.fromZ) + (Math.random() - 0.5) * 1.1
          s[o + VX] = Math.sin(a) * 2.6
          s[o + VZ] = Math.cos(a) * 2.6
          s[o + VY] = 3.4 + Math.random() * 1.4
          s[o + H] = a
        } else this.forage(o, dt)
      } else this.fly(o, dt, own, down, push)
      if (!seen) continue
      const f = s[o + MODE] === GROUND ? 0 : 1
      const k = birds.next(f)
      if (k < 0) continue
      const d = birds.buffer(f)
      d[k] = s[o + X] - ax
      d[k + 1] = s[o + Y] - ay
      d[k + 2] = s[o + Z] - az
      d[k + 3] = s[o + H]
      if (f) {
        d[k + 4] = s[o + WING]
        d[k + 5] = s[o + DIP]
        d[k + 6] = s[o + PITCH]
        d[k + 7] = s[o + BANK]
      } else {
        d[k + 4] = s[o + CLOCK]
        d[k + 5] = s[o + DIP]
        // The head holds still in space, then snaps forward with each step.
        const t = (s[o + CLOCK] / Math.PI) % 1
        d[k + 6] =
          s[o + PACE] * (t < 0.3 ? t / 0.3 : 1 - ((t - 0.3) / 0.7) * 1.6) + (1 - s[o + PACE]) * 0.2
        d[k + 7] = s[o + PACE]
      }
      const t = i * 4
      d[k + 8] = this.tint[t]
      d[k + 9] = this.tint[t + 1]
      d[k + 10] = this.tint[t + 2]
      d[k + 11] = this.tint[t + 3]
      d[k + 12] = 1
    }
  }

  /** Walks, turns, and pecks. */
  private forage(o: number, dt: number) {
    const { s } = this
    const dx = s[o + GX] - s[o + X]
    const dz = s[o + GZ] - s[o + Z]
    const d = Math.hypot(dx, dz)
    const walking = s[o + PACE] > 0.5
    if (walking) {
      if (d < 0.06) {
        s[o + PACE] = 0
        s[o + WAIT] = 0.6 + Math.random() * 3.5
      } else {
        const a = Math.atan2(dx, dz) - s[o + H]
        s[o + H] +=
          (THREE.MathUtils.euclideanModulo(a + Math.PI, TAU) - Math.PI) * Math.min(1, dt * 7)
        const v = 0.22 + s[o + OWN] * 0.14
        const x = s[o + X] + Math.sin(s[o + H]) * v * dt
        const z = s[o + Z] + Math.cos(s[o + H]) * v * dt
        s[o + X] = x
        s[o + Z] = z
        // Ground height is costly to look up, so ease towards the height at the end of the walk.
        s[o + Y] += (s[o + GY] - s[o + Y]) * Math.min(1, (v * dt) / Math.max(d, 0.01))
        // One full step cycle covers 11 cm.
        s[o + CLOCK] = (s[o + CLOCK] + ((v * dt) / 0.11) * TAU) % (TAU * 64)
      }
      s[o + DIP] += (0 - s[o + DIP]) * Math.min(1, dt * 14)
      return
    }
    if (s[o + WAIT] <= 0) {
      s[o + PACE] = 1
      const far = Math.random() < 0.25
      if (far) this.spot(o)
      else {
        const a = s[o + H] + (Math.random() - 0.5) * 2.4
        s[o + GX] = s[o + X] + Math.sin(a) * (0.12 + Math.random() * 0.4)
        s[o + GZ] = s[o + Z] + Math.cos(a) * (0.12 + Math.random() * 0.4)
        if (Math.hypot(s[o + GX] - this.position.x, s[o + GZ] - this.position.z) > this.spread)
          this.spot(o)
        else s[o + GY] = this.env.ground(s[o + GX], s[o + GZ])
      }
    }
    // Two or three quick pecks, then a look around.
    const beat = (s[o + WAIT] * 1.15 + s[o + OWN] * 9) % 2.4
    const peck =
      beat < 1.5 && s[o + OWN] > 0.12 ? Math.max(0, Math.sin(beat * TAU * 1.333)) ** 0.7 : 0
    s[o + DIP] += (peck - s[o + DIP]) * Math.min(1, dt * 24)
  }

  private fly(o: number, dt: number, own: number, down: boolean, push: number) {
    const { s, position: c } = this
    const x = s[o + X]
    const y = s[o + Y]
    const z = s[o + Z]
    const land = down && s[o + WAIT] < -1.2 + own * 1.5 - 1
    let wx: number
    let wy: number
    let wz: number
    let flare = 0
    if (land && s[o + MODE] === FLYING) {
      s[o + MODE] = LANDING
      this.spot(o)
      s[o + BANK] = 0
    }
    if (s[o + MODE] === LANDING) {
      const dx = s[o + GX] - x
      const dz = s[o + GZ] - z
      const flat = Math.hypot(dx, dz)
      const ground = s[o + GY]
      const high = y - ground
      if (flat < 0.35 && high < 0.12) {
        s[o + MODE] = GROUND
        s[o + X] = s[o + GX]
        s[o + Z] = s[o + GZ]
        s[o + Y] = ground
        s[o + VX] = s[o + VY] = s[o + VZ] = 0
        s[o + PACE] = 0
        s[o + DIP] = 0
        s[o + WAIT] = 0.5 + own * 3
        return
      }
      flare = 1 - Math.min(1, Math.hypot(flat, high) / 3.2)
      const v = Math.min(8.5, 1.1 + flat * 1.25)
      wx = (dx / (flat + 1e-4)) * Math.min(v, flat * 3.4 + 0.1)
      wz = (dz / (flat + 1e-4)) * Math.min(v, flat * 3.4 + 0.1)
      // Follow a slope down to the landing place.
      wy = (ground + 0.04 + flat * 0.42 - y) * 1.7
      wy = Math.max(-4.5, Math.min(2.5, wy))
    } else {
      // Wheel around the square together, each bird on its own ring.
      const dx = x - c.x
      const dz = z - c.z
      const r = Math.hypot(dx, dz) + 1e-4
      const ring = 13 + own * 9 + Math.sin(this.aloft * 0.5 + own * 9) * 3
      const high = c.y + 8 + own * 5 + Math.sin(this.aloft * 0.8 + own * 14) * 1.6
      const pull = Math.max(-0.9, Math.min(0.9, (ring - r) * 0.14))
      const v = 9.6 + own * 1.4
      const k = Math.min(1, r / 6)
      wx =
        ((dx / r) * pull * v + (dz / r) * this.spin * v * k) * (0.55 + 0.45 * k) +
        s[o + VX] * (1 - k) * 0.6
      wz =
        ((dz / r) * pull * v - (dx / r) * this.spin * v * k) * (0.55 + 0.45 * k) +
        s[o + VZ] * (1 - k) * 0.6
      wy = Math.max(-2.5, Math.min(4.2, (high - y) * 1.2))
    }
    const k = s[o + MODE] === LANDING ? Math.min(1, push * 1.6) : push
    s[o + VX] += (wx - s[o + VX]) * k
    s[o + VY] += (wy - s[o + VY]) * k
    s[o + VZ] += (wz - s[o + VZ]) * k
    s[o + X] = x + s[o + VX] * dt
    s[o + Y] = Math.max(y + s[o + VY] * dt, (s[o + MODE] === LANDING ? s[o + GY] : c.y) + 0.03)
    s[o + Z] = z + s[o + VZ] * dt
    const flat = Math.hypot(s[o + VX], s[o + VZ])
    if (flat > 0.25) {
      const a = Math.atan2(s[o + VX], s[o + VZ]) - s[o + H]
      const off = THREE.MathUtils.euclideanModulo(a + Math.PI, TAU) - Math.PI
      const t = Math.max(-5 * dt, Math.min(5 * dt, off))
      s[o + H] += t
      const lean = Math.max(-0.75, Math.min(0.75, (-t / Math.max(dt, 0.001)) * flat * 0.07))
      s[o + BANK] += (lean - s[o + BANK]) * Math.min(1, dt * 5)
    }
    // Pigeons flap hard to climb and brake, and glide with raised wings between bursts.
    const climb = s[o + VY]
    const burst = (this.aloft * 0.42 + own * 5) % 1
    const effort = Math.max(
      0,
      Math.min(1, climb * 0.5 + 0.1),
      flare * 1.2,
      flat < 5 ? 1 : 0,
      burst < 0.62 && s[o + MODE] === FLYING ? 0.7 : 0
    )
    s[o + PACE] += (Math.min(1, effort) - s[o + PACE]) * Math.min(1, dt * 7)
    const amp = s[o + PACE]
    s[o + CLOCK] = (s[o + CLOCK] + dt * TAU * (5.6 + amp * 2.6)) % (TAU * 64)
    const beat = Math.sin(s[o + CLOCK])
    s[o + WING] = beat * amp * 0.95 + amp * 0.12 + (1 - amp) * 0.3
    s[o + DIP] = -Math.cos(s[o + CLOCK]) * amp * 0.75 - 0.06
    const pitch = Math.min(0.5, climb * 0.09) + flare * 0.95 + (flat < 4 ? 0.35 : 0)
    s[o + PITCH] += (pitch - s[o + PITCH]) * Math.min(1, dt * 7)
  }
}
