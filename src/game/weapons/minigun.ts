import * as THREE from 'three'
import type { Person } from '../../people'
import { shared } from '../../render/shared'
import type { Game } from '../game'
import type { Held } from './handling'
import { Kit, weaponMaterial } from './kit'

/** Shots a second. Each one stands for two rounds, and draws two streaks. */
const RATE = 25
/** Seconds to full speed, back to rest, of fire until it overheats, and of cooling from there. */
const UP = 0.7
const DOWN = 1.9
const HOT = 8
const COOL = 5.5
/** An overheated gun fires again once it has cooled to this. */
const READY = 0.62
const LINKS = 46
const STEP = 0.021

const A = new THREE.Vector3()
const B = new THREE.Vector3()
const C = new THREE.Vector3()
const D = new THREE.Vector3()
const P = new THREE.Vector3()
const T = new THREE.Vector3()
const SIDE = new THREE.Vector3()
const NORMAL = new THREE.Vector3()
const M = new THREE.Matrix4()

let link: THREE.BufferGeometry | null = null
let box: THREE.BufferGeometry | null = null
let metal: THREE.Material | null = null

/** One round in its clip, lying across the belt. */
function round() {
  if (link) return link
  const k = new Kit('plain')
  k.turn(
    'brass',
    0,
    [
      [-0.028, 0],
      [-0.028, 0.0062],
      [0.012, 0.0062],
      [0.018, 0.004],
      [0.018, 0]
    ],
    0,
    7
  )
  k.turn(
    'gold',
    0,
    [
      [0.018, 0.0039],
      [0.028, 0.0028],
      [0.036, 0]
    ],
    0,
    7
  )
  k.rod('steel', 0, -0.006, 0.006, 0.0078, 0, 7)
  link = k.build(true).get('body')?.geometry as THREE.BufferGeometry
  return link
}

/** The steel box of rounds on the back, with its straps. +x is left, and -z is behind. */
function pack() {
  if (box) return box
  const k = new Kit('plain')
  k.side(
    'olive',
    0.36,
    [
      [-0.09, -0.2],
      [0.075, -0.2],
      [0.082, -0.19],
      [0.082, 0.19],
      [0.07, 0.205],
      [-0.08, 0.205],
      [-0.095, 0.19],
      [-0.095, -0.19]
    ],
    0.012
  )
  k.block('olive', [0, 0.212, -0.008], [0.372, 0.03, 0.19])
  for (const x of [-0.11, 0, 0.11]) k.block('black', [x, -0.01, -0.097], [0.022, 0.33, 0.008])
  for (const x of [-0.12, 0.12]) k.block('worn', [x, 0.195, -0.106], [0.034, 0.06, 0.012])
  k.block('yellow', [0, 0.085, -0.103], [0.13, 0.05, 0.002])
  k.block('black', [0, 0.085, -0.1045], [0.1, 0.008, 0.001])
  // The mouth that the belt leaves by, low on the right.
  k.block('steel', [-0.2, -0.13, -0.01], [0.05, 0.09, 0.1])
  k.block('hole', [-0.2255, -0.13, -0.01], [0.002, 0.026, 0.076])
  for (const s of [-1, 1])
    k.wire(
      'leather',
      0.013,
      [
        [s * 0.11, 0.17, 0.075],
        [s * 0.115, 0.232, 0.13],
        [s * 0.12, 0.222, 0.225],
        [s * 0.135, 0.1, 0.302],
        [s * 0.17, -0.06, 0.23],
        [s * 0.15, -0.16, 0.08]
      ],
      26,
      5
    )
  box = k.build(true).get('body')?.geometry as THREE.BufferGeometry
  return box
}

export const HEAT = {
  vertexShader: /* glsl */ `
    varying float vZ;
    void main() { vZ = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * 0.0004, 1.0); }`,
  fragmentShader: /* glsl */ `
    varying float vZ; uniform float uHeat, uNight;
    void main() {
      // The middle of the barrels gets hottest, and the clamps soak some of it up.
      float at = smoothstep(0.36, 0.6, vZ) * smoothstep(1.02, 0.78, vZ);
      float h = clamp(uHeat * 1.25 - 0.25, 0.0, 1.0) * at;
      vec3 c = mix(vec3(0.5, 0.02, 0.0), vec3(1.0, 0.26, 0.03), smoothstep(0.25, 0.9, h));
      gl_FragColor = vec4(c * h * mix(1.5, 1.9, uNight), 1.0);
    }`
}

/** The tongue of flame, drawn along the barrels and turned to face the camera. */
export const FLAME = {
  vertexShader: /* glsl */ `
    uniform float uLong; varying vec2 q;
    void main() {
      vec3 from = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      vec3 way = normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
      vec3 side = normalize(cross(way, normalize(from)));
      // Seen end on, the strip would vanish, so it turns into a disc.
      float end = abs(dot(way, normalize(from)));
      vec3 up = normalize(cross(side, normalize(from)));
      q = vec2(position.x * 2.0, position.y);
      vec3 along = mix(way * uLong, up * 0.55, smoothstep(0.86, 0.99, end));
      vec3 at = from + along * (position.y - 0.06) + side * position.x * (0.3 + uLong * 0.07);
      gl_Position = projectionMatrix * vec4(at, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 q; uniform float uSeed;
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      float y = clamp(q.y, 0.0, 1.0);
      float n = vn(vec2(q.x * 2.4 + uSeed, y * 5.0 - uSeed * 3.0)) * 0.65 + vn(vec2(q.x * 6.0 - uSeed, y * 13.0 + uSeed)) * 0.35;
      // Narrow at the muzzle, widest a third of the way out, then torn to a point.
      float wide = mix(0.16, 0.62, smoothstep(0.0, 0.3, y)) * (1.0 - smoothstep(0.35, 1.0, y) * 0.85);
      float edge = abs(q.x + (n - 0.5) * 0.55 * y) / wide;
      float f = smoothstep(1.0, 0.1, edge + (n - 0.5) * 1.1) * smoothstep(1.0, 0.45, y + (n - 0.5) * 0.5) * smoothstep(0.0, 0.05, q.y);
      float core = smoothstep(0.62, 0.0, edge) * smoothstep(0.6, 0.0, y);
      if (f + core < 0.01) discard;
      gl_FragColor = vec4(vec3(4.6, 1.7, 0.36) * f + vec3(5.5, 4.4, 2.6) * core, 1.0);
    }`
}
const TONGUE = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)

/** What one frame of the gun needs from whoever holds it. */
export interface Trigger {
  pulled: boolean
  /** Fires one shot. The gun has already moved, so its muzzle is current. */
  fire: () => void
  /** Rounds left. */
  rounds: number
}

/**
 * A minigun in someone's hands. The barrels must spin before it fires, and run on afterwards. Long bursts heat them until
 * the gun stops to cool. It also draws the belt, the box on the back, the flame, and the glow, and makes the sounds.
 */
export class Minigun {
  /** Speed of the barrels, and how hot they are, from 0 to 1. */
  spin = 0
  heat = 0
  /** Too hot to fire. */
  hot = false
  firing = false
  private angle = 0
  private owed = 0
  private fed = 0
  private smoke = 0
  private flameFor = 0
  private readonly warm: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly tongue: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private readonly belt: THREE.InstancedMesh
  private readonly pack: THREE.Mesh
  private person: Person | null = null

  /** who tells the sounds of several guns apart. */
  constructor(
    private readonly g: Game,
    readonly held: Held,
    private readonly who: string
  ) {
    metal ??= weaponMaterial()
    const { parts, points } = held.model.userData
    this.warm = new THREE.Mesh(
      parts.barrels.geometry,
      new THREE.ShaderMaterial({
        ...HEAT,
        uniforms: { uHeat: { value: 0 }, uNight: shared.uNight },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    )
    parts.barrels.add(this.warm)
    this.tongue = new THREE.Mesh(
      TONGUE,
      new THREE.ShaderMaterial({
        ...FLAME,
        uniforms: { uLong: { value: 1 }, uSeed: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      })
    )
    this.tongue.position.set(...points.muzzle)
    this.tongue.frustumCulled = false
    this.tongue.renderOrder = 8
    held.model.add(this.tongue)
    this.warm.visible = this.tongue.visible = false
    this.belt = new THREE.InstancedMesh(round(), metal, LINKS)
    this.belt.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.belt.frustumCulled = false
    this.belt.castShadow = true
    this.pack = new THREE.Mesh(pack(), metal)
    this.pack.castShadow = this.pack.receiveShadow = true
    this.pack.position.set(0, -0.005, -0.21)
  }

  /** Straps the box on, or takes it off with null, which also stops the barrels. */
  wear(p: Person | null) {
    if (p === this.person) return
    this.person = p
    if (p) {
      p.bone('spine').add(this.pack)
      p.root.add(this.belt)
      return
    }
    this.pack.removeFromParent()
    this.belt.removeFromParent()
    this.stop()
  }

  private stop() {
    const { sound } = this.g
    this.spin = this.owed = this.flameFor = 0
    this.firing = false
    this.tongue.visible = false
    sound.loop('motor', this.who, 0, P)
    sound.loop('minigun', this.who, 0, P)
  }

  /** Lets the gun cool while nobody holds it. */
  rest(dt: number) {
    this.heat = Math.max(0, this.heat - dt / COOL)
    if (this.heat < READY) this.hot = false
  }

  update(dt: number, t: Trigger) {
    const { g, held } = this
    const { sound, fleet } = g
    const { model } = held
    const pulled = t.pulled && t.rounds > 0
    held.model.getWorldPosition(P)
    if (pulled && this.spin < 0.05) sound.play('minigunStart', { at: P })
    this.spin = pulled ? Math.min(1, this.spin + dt / UP) : Math.max(0, this.spin - dt / DOWN)
    const was = this.firing
    this.firing = pulled && this.spin >= 1 && !this.hot
    if (this.firing) {
      if (!was) this.owed = 1
      this.owed = Math.min(3, this.owed + dt * RATE)
      while (this.owed >= 1) {
        this.owed--
        t.fire()
        this.flameFor = 0.05
      }
      this.fed += dt * RATE * 2
      this.heat = Math.min(1, this.heat + dt / HOT)
      if (this.heat >= 1) {
        this.hot = true
        sound.play('overheat', { at: P })
      }
    } else this.rest(dt)
    if (was && !this.firing) sound.play('minigunEnd', { at: P })

    this.angle = (this.angle + this.spin * dt * 42) % (Math.PI * 2)
    model.userData.parts.barrels.rotation.z = this.angle
    // The weight of it shudders in the hands.
    const buzz = this.firing ? 0.011 : this.spin * 0.0025
    held.work.pitch = (Math.random() - 0.5) * buzz
    held.work.roll = (Math.random() - 0.5) * buzz * 1.6

    this.flameFor -= dt
    this.tongue.visible = this.flameFor > 0
    if (this.tongue.visible) {
      const u = this.tongue.material.uniforms
      u.uLong.value = 0.85 + Math.random() * 0.95
      u.uSeed.value = Math.random() * 40
    }
    this.warm.visible = this.heat > 0.2
    this.warm.material.uniforms.uHeat.value = this.heat

    sound.loop(
      'motor',
      this.who,
      this.spin > 0.02 ? 0.12 + this.spin * 0.3 : 0,
      P,
      0.25 + this.spin * 0.75
    )
    sound.loop('minigun', this.who, this.firing ? 1 : 0, P, 0.99 + Math.sin(g.time * 5) * 0.012)

    // Hot barrels smoke, most of all once they stop.
    this.smoke += this.heat > 0.3 ? dt * (this.firing ? 7 : 22 * this.heat) : 0
    while (this.smoke > 1) {
      this.smoke--
      model.localToWorld(A.set(0, 0.07, 0.55 + Math.random() * 0.36))
      fleet.effects.puff(this.hot ? 'steam' : 'exhaust', A.x, A.y, A.z, 0.09, 0, 0.55, 0, 0.14)
    }
    this.drape()
  }

  /** Hangs the belt between the box and the gun, in the holder's own space so it never trails behind. */
  private drape() {
    const p = this.person
    if (!p) return
    const { model } = this.held
    const spine = p.bone('spine')
    const hand = p.bone('handR')
    A.set(-0.226, -0.13, -0.01).add(this.pack.position).applyMatrix4(spine.matrix)
    model.updateMatrix()
    M.multiplyMatrices(hand.matrix, model.matrix)
    D.fromArray(model.userData.points.feed as number[]).applyMatrix4(M)
    // It leaves both ends sideways and sags on its own weight.
    B.set(-0.17, -0.2, -0.01).add(A)
    NORMAL.set(-0.24, -0.09, -0.02).transformDirection(M).multiplyScalar(0.24)
    C.copy(D).add(NORMAL)
    C.y -= 0.07
    let long = 0
    P.copy(A)
    for (let i = 1; i <= 8; i++) {
      this.along(i / 8)
      long += T.distanceTo(P)
      P.copy(T)
    }
    const n = Math.min(LINKS, Math.floor(long / STEP))
    const slide = this.fed % 1
    for (let i = 0; i < n; i++) {
      const t = (i + slide) / n
      this.along(Math.min(1, t + 0.02))
      P.copy(T)
      this.along(t)
      // x runs down the belt, z along the round, and y out of its face.
      SIDE.copy(P).sub(T).normalize()
      NORMAL.set(0, 0.25, 1).cross(SIDE).normalize()
      P.crossVectors(SIDE, NORMAL)
      M.makeBasis(SIDE, NORMAL, P).setPosition(T)
      this.belt.setMatrixAt(i, M)
    }
    this.belt.count = n
    this.belt.instanceMatrix.needsUpdate = true
  }

  /** A point on the curve A, B, C, D, into T. */
  private along(t: number) {
    const u = 1 - t
    T.set(0, 0, 0)
      .addScaledVector(A, u * u * u)
      .addScaledVector(B, 3 * u * u * t)
      .addScaledVector(C, 3 * u * t * t)
      .addScaledVector(D, t * t * t)
  }
}
