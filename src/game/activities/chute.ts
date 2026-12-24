import * as THREE from 'three'
import { patch } from '../../render/shared'
import type { Game } from '../game'

const CELLS = 14
const SPAN = 7.6
const CHORD = 2.6
/** Metres above the harness. */
const ABOVE = 5.6
/** Fall at least this far before the canopy may open. */
const CLEAR = 12

/** A square canopy in turban stripes, curved from tip to tip, with its lines. */
function buildCanopy() {
  const colors = ['#ff2f7d', '#ffb91f', '#fff3dc', '#14b8aa'].map(c => new THREE.Color(c))
  const pos: number[] = []
  const col: number[] = []
  const lines: number[] = []
  const at = (u: number, v: number, top: number) => {
    const a = (u - 0.5) * 1.5
    const r = SPAN / 1.5
    // A thin wing section: rounded nose, flat belly.
    const thick = top * 0.34 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)) ** 0.8
    return [
      Math.sin(a) * (r + thick),
      ABOVE - r + Math.cos(a) * (r + thick) - v * 0.12,
      (0.5 - v) * CHORD
    ]
  }
  const quad = (a: number[], b: number[], c: number[], d: number[], t: THREE.Color) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d)
    for (let i = 0; i < 6; i++) col.push(t.r, t.g, t.b)
  }
  for (let i = 0; i < CELLS; i++) {
    const tone = colors[i % 4]
    // Each cell bulges a little between its seams.
    for (let half = 0; half < 2; half++)
      for (let j = 0; j < 5; j++) {
        const [u0, u1] = [(i + half / 2) / CELLS, (i + (half + 1) / 2) / CELLS]
        const [v0, v1] = [j / 5, (j + 1) / 5]
        const [k0, k1] = half ? [1.22, 0.9] : [0.9, 1.22]
        quad(at(u0, v0, k0), at(u0, v1, k0), at(u1, v1, k1), at(u1, v0, k1), tone)
        quad(at(u1, v0, 0), at(u1, v1, 0), at(u0, v1, 0), at(u0, v0, 0), tone)
      }
  }
  for (let i = 0; i <= CELLS; i += 2)
    for (const v of [0.08, 0.5, 0.95]) {
      const side = i < CELLS / 2 ? -1 : 1
      lines.push(...at(i / CELLS, v, 0), side * 0.2, 1.62, 0)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  const cloth = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    side: THREE.DoubleSide
  })
  patch(cloth, 'canopy')
  const l = new THREE.BufferGeometry()
  l.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3))
  const group = new THREE.Group()
  const wing = new THREE.Mesh(g, cloth)
  wing.castShadow = true
  group.add(
    wing,
    new THREE.LineSegments(
      l,
      new THREE.LineBasicMaterial({ color: '#d8d2c4', transparent: true, opacity: 0.75 })
    )
  )
  return group
}

/** The parachute everyone packs in this city: opens in a long fall, steers, dives, and flares. */
export class Chute {
  private wing: THREE.Group | null = null
  private readonly v = new THREE.Vector3()
  open = false
  /** Metres fallen since your feet left something solid. */
  private top = 0
  private bank = 0
  private grow = 0
  private lastY = 0
  /** Sink rate at touchdown, for landing scores. */
  landed = 0

  constructor(private readonly g: Game) {}

  /** Whether there is air enough below to open now. */
  get ready() {
    const p = this.g.player
    return (
      !this.open &&
      p.state === 'foot' &&
      this.top - p.pos.y > CLEAR &&
      p.pos.y - this.g.surface(p.pos.x, p.pos.z, p.pos.y) > 9
    )
  }

  prompt() {
    return this.ready ? 'Press {Space} to open your parachute' : ''
  }

  update(dt: number) {
    const { g } = this
    const p = g.player
    if (p.state !== 'foot') {
      this.top = p.pos.y
      if (this.open) this.fold()
      return
    }
    const falling = p.pos.y < this.lastY - 1.5 * dt
    if (!falling && !this.open) this.top = p.pos.y
    this.lastY = p.pos.y
    if (!this.open) {
      if (g.input.hit('jump') && this.ready) this.deploy()
      return
    }
    const { input } = g
    this.grow = Math.min(1, this.grow + dt * 1.7)
    const water =
      g.world.shoreAt(p.pos.x, p.pos.z) < 0 ? g.world.waterLevel(p.pos.x, p.pos.z) : -1e9
    const height = p.pos.y - Math.max(water - 1, g.surface(p.pos.x, p.pos.z, p.pos.y))
    this.bank += (input.moveX - this.bank) * Math.min(1, dt * 2.6)
    p.heading -= this.bank * dt * 1.05
    const y = input.moveY
    const speed = 8.6 + (y > 0 ? y * 5 : y * 4.2)
    const sink = 4.4 + (y > 0 ? y * 4.4 : y * 2.3) + Math.abs(this.bank) * 1.6
    const k = Math.min(1, dt * 1.6)
    this.v.x += (Math.sin(p.heading) * speed - this.v.x) * k
    this.v.z += (Math.cos(p.heading) * speed - this.v.z) * k
    this.v.y += (-sink - this.v.y) * Math.min(1, dt * (this.grow < 1 ? 3.4 : 1.8))
    // The camera drifts round behind you while you leave it alone.
    const turn = Math.atan2(Math.sin(p.heading - g.camera.yaw), Math.cos(p.heading - g.camera.yaw))
    g.camera.yaw += turn * Math.min(1, dt * 0.9)
    const w = this.wing
    if (w) {
      const e = 1 - (1 - this.grow) ** 3
      w.position.copy(p.person.root.position)
      w.rotation.set(y * 0.16, p.heading, this.bank * 0.42, 'YXZ')
      w.scale.set(0.25 + e * 0.75, 0.6 + e * 0.4, 0.3 + e * 0.7)
    }
    if (height < 0.35 || p.state !== 'foot') {
      this.landed = -this.v.y
      this.fold()
      if (this.landed > 6.4) {
        p.hurt((this.landed - 5) * 6, null)
        if (p.health > 0) p.knock(new THREE.Vector3(0, -30, 0), this.v.clone())
      }
    }
  }

  private deploy() {
    const { g } = this
    const p = g.player
    this.wing ??= buildCanopy()
    g.view.scene.add(this.wing)
    this.open = true
    this.grow = 0
    this.bank = 0
    this.v.set(p.vel.x, -Math.min(38, Math.max(8, (this.top - p.pos.y) * 0.9)), p.vel.z)
    p.glide = this.v
    p.frozen = true
    p.person.stop('fall')
    p.person.play('handsUp', { upper: true, loop: true })
    g.sound.play('whoosh', { gain: 1.6, rate: 0.45 })
    g.camera.jolt(0.35)
  }

  private fold() {
    const { g } = this
    this.open = false
    g.player.glide = null
    g.player.frozen = false
    g.player.person.stop('handsUp')
    if (this.wing) g.view.scene.remove(this.wing)
    this.top = g.player.pos.y
  }
}
