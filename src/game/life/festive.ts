import * as THREE from 'three'
import { ROAD } from '../../world/data'
import type { Game } from '../game'
import type { Festival } from './schedule'

const LAMPS = 260
const SPARKS = 900
const COLOURS = ['#ff2f7d', '#ffb91f', '#22c55e', '#38bdf8', '#a855f7', '#ff6a2a']
const C = new THREE.Color()
const O = { x: 0, z: 0, dx: 0, dz: 0 }
const KITES = 36
const M = new THREE.Matrix4()
const E = new THREE.Euler()
const Q = new THREE.Quaternion()
const V = new THREE.Vector3()
const S = new THREE.Vector3(2.4, 2.4, 2.4)

/** Festival decorations: oil lamps and fireworks at Diwali, colour at Holi, and kites on Nirjala Ekadashi. */
export class Festive {
  private readonly lamps: THREE.Points
  private readonly sparks: THREE.Points
  private readonly speed = new Float32Array(SPARKS * 3)
  private readonly life = new Float32Array(SPARKS)
  private readonly fade = new Float32Array(SPARKS)
  private readonly heavy = new Float32Array(SPARKS)
  /** How solid each spark is. Powder stays thin, so you see through the cloud. */
  private readonly thick = new Float32Array(SPARKS)
  private at = 0
  private alive = 0
  private nextRocket = 0
  private readonly laid = new THREE.Vector2(1e9, 0)
  private readonly kites: THREE.InstancedMesh
  /** Where the kites hang around. It follows you in big steps, so they seem to belong to the roofs. */
  private readonly sky = new THREE.Vector3(1e9, 0, 0)

  constructor(
    private readonly g: Game,
    group: THREE.Group
  ) {
    const dots = (n: number, size: number, additive: boolean) => {
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4))
      const m = new THREE.PointsMaterial({
        size,
        map: glow(),
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        sizeAttenuation: true,
        toneMapped: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
      })
      const p = new THREE.Points(geo, m)
      p.frustumCulled = false
      p.visible = false
      group.add(p)
      return p
    }
    this.lamps = dots(LAMPS, 0.16, true)
    const paper = new THREE.PlaneGeometry(1, 1).rotateZ(Math.PI / 4)
    this.kites = new THREE.InstancedMesh(
      paper,
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      KITES
    )
    for (let i = 0; i < KITES; i++) this.kites.setColorAt(i, C.set(COLOURS[i % COLOURS.length]))
    this.kites.frustumCulled = false
    this.kites.visible = false
    group.add(this.kites)
    this.sparks = dots(SPARKS, 0.75, false)
  }

  /** Sets lamps along both kerbs of the streets around you, once you have moved on a little. */
  private light() {
    const { g, laid } = this
    const { x, z } = g.player.pos
    if (Math.hypot(x - laid.x, z - laid.y) < 35) return
    laid.set(x, z)
    const w = g.world
    const pos = this.lamps.geometry.attributes.position as THREE.BufferAttribute
    const col = this.lamps.geometry.attributes.color as THREE.BufferAttribute
    const seen = new Set<number>()
    let n = 0
    for (let r = 0; r < 75 && n < LAMPS; r += 12)
      for (let a = 0; a < 6.28 && n < LAMPS; a += 0.7) {
        const hit = w.nearestRoad(
          x + Math.sin(a) * r,
          z + Math.cos(a) * r,
          14,
          e => w.edgeClass[e] <= ROAD.foot
        )
        if (!hit || seen.has(hit.edge)) continue
        seen.add(hit.edge)
        const off = g.crowd.kerb(hit.edge) + 0.75
        for (let s = 1; s < w.edgeLen[hit.edge] && n < LAMPS; s += 2.2)
          for (const side of [1, -1]) {
            if (n >= LAMPS) break
            w.along(hit.edge, s, O)
            const [px, pz] = [O.x - O.dz * side * off, O.z + O.dx * side * off]
            if (Math.hypot(px - x, pz - z) > 80) continue
            pos.setXYZ(n, px, g.ground.at(px, pz) + 0.09, pz)
            col.setXYZW(n, 1, 0.42 + (n % 5) * 0.03, 0.07, 1)
            n++
          }
      }
    this.lamps.geometry.setDrawRange(0, n)
    pos.needsUpdate = col.needsUpdate = true
  }

  private spark(
    x: number,
    y: number,
    z: number,
    v: [number, number, number],
    life: number,
    heavy: number
  ) {
    const i = this.at
    this.at = (this.at + 1) % SPARKS
    const pos = this.sparks.geometry.attributes.position.array as Float32Array
    const col = this.sparks.geometry.attributes.color.array as Float32Array
    pos[i * 3] = x
    pos[i * 3 + 1] = y
    pos[i * 3 + 2] = z
    this.speed.set(v, i * 3)
    this.life[i] = this.fade[i] = life
    this.heavy[i] = heavy
    this.thick[i] = heavy > 2 ? 1 : 0.32
    col[i * 4] = C.r
    col[i * 4 + 1] = C.g
    col[i * 4 + 2] = C.b
    col[i * 4 + 3] = this.thick[i]
    this.alive = Math.max(this.alive, life)
  }

  private rocket() {
    const { x, z } = this.g.player.pos
    const a = Math.random() * 6.28
    const r = 60 + Math.random() * 130
    const [px, pz] = [x + Math.sin(a) * r, z + Math.cos(a) * r]
    const y = this.g.ground.at(px, pz) + 45 + Math.random() * 30
    C.set(COLOURS[Math.floor(Math.random() * COLOURS.length)]).multiplyScalar(2.2)
    for (let i = 0; i < 90; i++) {
      const u = Math.random() * 2 - 1
      const b = Math.random() * 6.28
      const s = Math.sqrt(1 - u * u) * 13
      this.spark(px, y, pz, [Math.sin(b) * s, u * 13, Math.cos(b) * s], 1.6 + Math.random(), 4)
    }
    const kind = Math.floor(Math.random() * 3)
    this.g.later(r / 340, () =>
      this.g.sound.play((['firework', 'firecracker', 'firecrackers'] as const)[kind], {
        gain: 0.2,
        rate: 1 + Math.random() * 0.3
      })
    )
  }

  /** Paper kites that dart and hang over the roofs around you. */
  private fly() {
    const { g, sky, kites } = this
    const { x, z } = g.player.pos
    if (Math.hypot(x - sky.x, z - sky.z) > 160) sky.set(x, g.ground.at(x, z), z)
    for (let i = 0; i < KITES; i++) {
      const a = i * 2.4
      const r = 28 + ((i * 37) % 110)
      const t = g.time * (0.35 + (i % 5) * 0.06) + i * 1.7
      V.set(
        sky.x + Math.cos(a) * r + Math.sin(t) * 7,
        sky.y + 26 + ((i * 13) % 32) + Math.sin(t * 1.7) * 4,
        sky.z + Math.sin(a) * r + Math.cos(t * 0.8) * 7
      )
      Q.setFromEuler(E.set(-0.5, a + Math.sin(t) * 0.4, Math.sin(t * 2.1) * 0.7))
      kites.setMatrixAt(i, M.compose(V, Q, S))
    }
    kites.instanceMatrix.needsUpdate = true
  }

  /** One handful of colour thrown into the air. */
  powder(at: THREE.Vector3) {
    C.set(COLOURS[Math.floor(Math.random() * COLOURS.length)])
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.28
      const s = Math.random() * 1.3
      this.spark(
        at.x,
        at.y + 1.3,
        at.z,
        [Math.sin(a) * s, 0.9 + Math.random() * 1.6, Math.cos(a) * s],
        1.8 + Math.random(),
        1.1
      )
    }
  }

  update(dt: number, festival: Festival) {
    const { g, sparks } = this
    const night = g.night > 0.4
    this.lamps.visible = festival === 'diwali' && night
    if (this.lamps.visible) {
      this.light()
      ;(this.lamps.material as THREE.PointsMaterial).size = 0.16 + Math.sin(g.time * 9) * 0.015
      if (g.time > this.nextRocket) {
        this.nextRocket = g.time + 1.2 + Math.random() * 4
        this.rocket()
      }
    }
    this.kites.visible = festival === 'ekadashi' && g.night < 0.3
    if (this.kites.visible) this.fly()
    this.alive -= dt
    sparks.visible = this.alive > 0
    if (!sparks.visible) return
    const pos = sparks.geometry.attributes.position as THREE.BufferAttribute
    const col = sparks.geometry.attributes.color as THREE.BufferAttribute
    const p = pos.array as Float32Array
    const c = col.array as Float32Array
    const drag = Math.exp(-dt * 1.1)
    for (let i = 0; i < SPARKS; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      for (let k = 0; k < 3; k++) {
        p[i * 3 + k] += this.speed[i * 3 + k] * dt
        this.speed[i * 3 + k] *= drag
      }
      this.speed[i * 3 + 1] -= this.heavy[i] * dt
      c[i * 4 + 3] = this.thick[i] * Math.max(0, this.life[i] / this.fade[i])
    }
    pos.needsUpdate = col.needsUpdate = true
  }
}

/** A soft round dot. */
function glow() {
  const c = document.createElement('canvas')
  c.width = c.height = 32
  const x = c.getContext('2d') as CanvasRenderingContext2D
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,.55)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 32, 32)
  return new THREE.CanvasTexture(c)
}
