import * as THREE from 'three'
import { toGeometry } from '../../render/materials'
import { patch } from '../../render/shared'
import { L } from '../../world/layers'
import { hex, MeshBuilder } from '../../world/mesh'
import type { Game } from '../game'

/** Middle of the yard, off Mastan Baba Road by Fateh Sagar. */
export const SITE = { x: -2024, z: -1458 }
/** The gate faces the road in the east. Vehicles stop here first. */
export const GATE = { x: SITE.x + 20, z: SITE.z }
/** In front of the safe. */
export const SAFE = { x: SITE.x - 13.4, z: SITE.z + 11 }

const KEY = 'site'
const LEAF = 'site-gate'
const CEMENT = hex('#b9b4a8')
const BRICK = hex('#f0d2c2')

/** Rocky's half-built hotel: a walled yard with a gate, a concrete frame, cover, and the office with the safe. */
export class Site {
  private readonly group = new THREE.Group()
  private readonly leaves: THREE.Group[] = []
  private readonly solid: { pos: Float32Array; index: Uint32Array }
  private readonly gateSolid: { pos: Float32Array; index: Uint32Array }
  /** True while the gate stands open or lies on the ground. */
  open = true
  private fall = 0
  private broken = false

  constructor(private readonly g: Game) {
    const { x, z } = SITE
    const y = (dx: number, dz: number) => g.ground.at(x + dx, z + dz)
    const b = new MeshBuilder(x, z)
    /** A box on the ground at an offset from the middle. */
    const block = (
      dx: number,
      dz: number,
      hx: number,
      h: number,
      hz: number,
      layer: number,
      c: readonly [number, number, number],
      up = 0
    ) =>
      b.box(
        x + dx,
        y(dx, dz) + up - (up ? 0 : 0.6),
        z + dz,
        hx,
        up ? h : h + 0.6,
        hz,
        1,
        0,
        layer,
        c
      )
    // Trodden earth, laid in patches so it follows the ground.
    for (let dx = -18; dx < 20; dx += 4)
      for (let dz = -16; dz < 18; dz += 4) {
        const at = (a: number, c: number) =>
          [x + dx + a, y(dx + a, dz + c) + 0.05, z + dz + c] as const
        b.quad(
          [at(-2, 2), at(2, 2), at(2, -2), at(-2, -2)],
          [
            [dx / 4, dz / 4],
            [dx / 4 + 1, dz / 4],
            [dx / 4 + 1, dz / 4 + 1],
            [dx / 4, dz / 4 + 1]
          ],
          L.DIRT,
          hex('#efe3d0')
        )
      }
    // The wall, with the gate in the east and a gap in the west.
    block(0, -18, 20, 2.5, 0.13, L.BRICK, BRICK)
    block(0, 18, 20, 2.5, 0.13, L.BRICK, BRICK)
    block(20, -11.2, 0.13, 2.5, 6.8, L.BRICK, BRICK)
    block(20, 11.2, 0.13, 2.5, 6.8, L.BRICK, BRICK)
    block(-20, -8.9, 0.13, 2.5, 9.1, L.BRICK, BRICK)
    block(-20, 10.2, 0.13, 2.5, 7.8, L.BRICK, BRICK)
    for (const s of [-4.3, 4.3]) block(20, s, 0.35, 3.1, 0.35, L.PLASTER_WORN, hex('#e8c9a0'))
    // The frame: twelve columns, one floor, and the stubs of the next.
    for (const cx of [-16, -10, -4])
      for (const cz of [-14, -8, -2]) {
        block(cx, cz, 0.22, 3.3, 0.22, L.CONCRETE, CEMENT)
        const top = y(-10, -8) + 3.58
        b.box(x + cx, top, z + cz, 0.2, 1.1, 0.2, 1, 0, L.CONCRETE, CEMENT)
        for (const [a, c] of [
          [0.12, 0.12],
          [-0.12, 0.12],
          [0.12, -0.12],
          [-0.12, -0.12]
        ])
          b.bar(
            [x + cx + a, top + 1.1, z + cz + c],
            [x + cx + a * 1.6, top + 2, z + cz + c * 1.6],
            0.014,
            hex('#7a4a34')
          )
      }
    b.box(
      x - 10,
      y(-10, -8) + 3.3,
      z - 8,
      6.7,
      0.28,
      6.7,
      1,
      0,
      L.CONCRETE,
      CEMENT,
      1 / 3,
      true,
      true
    )
    // The office: three walls, a doorway in the east, a roof, and the safe against the far wall.
    const pink = hex('#e9b7a0')
    block(-12, 8.5, 3.6, 2.9, 0.12, L.PLASTER, pink)
    block(-12, 13.5, 3.6, 2.9, 0.12, L.PLASTER, pink)
    block(-15.5, 11, 0.12, 2.9, 2.5, L.PLASTER, pink)
    block(-8.5, 9.2, 0.12, 2.9, 0.7, L.PLASTER, pink)
    block(-8.5, 12.8, 0.12, 2.9, 0.7, L.PLASTER, pink)
    b.box(
      x - 12,
      y(-12, 11) + 2.9,
      z + 11,
      3.9,
      0.14,
      2.9,
      1,
      0,
      L.TIN,
      hex('#9fb0b8'),
      1 / 3,
      true,
      true
    )
    b.box(x - 14.7, y(-14.7, 11), z + 11, 0.45, 1.45, 0.5, 1, 0, L.PAINT, hex('#1f3d33'))
    b.box(x - 10, y(-10, 9.4), z + 9.4, 0.75, 0.75, 0.4, 1, 0, L.WOOD, hex('#8a5a34'))
    // Cement bags, bricks, sand, and a water tank to hide behind.
    for (const [dx, dz, hx, hz] of [
      [11, -9, 1.4, 0.7],
      [4, 3, 0.7, 1.5],
      [12, 7, 1.5, 0.7],
      [-3, 9, 0.7, 1.4],
      [2, -13, 1.6, 0.7]
    ])
      for (let row = 0; row < 5; row++) {
        const long = hx > hz
        const n = long ? Math.round(hx * 2.4) : Math.round(hz * 2.4)
        for (let i = 0; i < n - (row === 4 ? 1 : 0); i++) {
          const o = ((i + 0.5) / n - 0.5) * 2 + (row % 2 ? 0.12 : -0.04)
          const turn = Math.sin(row * 7 + i * 5 + dx) * 0.09
          b.box(
            x + dx + (long ? o * hx : 0),
            y(dx, dz) + row * 0.23 - 0.03,
            z + dz + (long ? 0 : o * hz),
            long ? hx / n - 0.02 : hx,
            0.22,
            long ? hz : hz / n - 0.02,
            Math.cos(turn),
            Math.sin(turn),
            L.PLASTER_WORN,
            hex(i % 3 ? '#cfc9b8' : '#b9b7ad')
          )
        }
      }
    for (const [dx, dz] of [
      [8, 14],
      [-2, 15],
      [15, -14]
    ])
      block(dx, dz, 1.1, 1, 0.8, L.BRICK, BRICK)
    b.lathe(
      x + 1,
      y(1, -4),
      z - 4.5,
      [
        [0.95, 0],
        [1, 0.3],
        [1, 1.5],
        [0.5, 1.8],
        [0.3, 1.95],
        [0, 1.95]
      ],
      14,
      L.PAINT,
      hex('#22252b')
    )
    const data = b.build()
    const mesh = new THREE.Mesh(toGeometry(data), g.view.cityMaterial)
    mesh.position.set(x, 0, z)
    mesh.castShadow = mesh.receiveShadow = true
    this.group.add(mesh)
    const world = new Float32Array(data.pos.length)
    for (let i = 0; i < world.length; i += 3) {
      world[i] = data.pos[i] + x
      world[i + 1] = data.pos[i + 1]
      world[i + 2] = data.pos[i + 2] + z
    }
    this.solid = { pos: world, index: data.index }

    // Two tin leaves that swing on their posts.
    const gy = y(20, 0)
    for (const s of [-1, 1]) {
      const leaf = new THREE.Group()
      const t = new MeshBuilder(0, 0)
      t.box(0, 0.12, -s * 2, 0.04, 2.3, 1.95, 1, 0, L.TIN, hex('#3f7fae'))
      const m = new THREE.Mesh(toGeometry(t.build()), g.view.cityMaterial)
      m.castShadow = true
      leaf.add(m)
      leaf.position.set(x + 20, gy, z + s * 4)
      this.leaves.push(leaf)
      this.group.add(leaf)
    }
    const shut = new MeshBuilder(0, 0)
    shut.box(x + 20, gy - 0.3, z, 0.12, 2.7, 4, 1, 0, L.TIN, hex('#3f7fae'))
    const s = shut.build()
    this.gateSolid = { pos: s.pos, index: s.index }

    this.group.add(this.board(gy))
    g.view.scene.add(this.group)
    this.setGate(true)
  }

  /** The hoarding beside the gate. */
  private board(gy: number) {
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 448
    const p = c.getContext('2d') as CanvasRenderingContext2D
    const draw = () => {
      const sky = p.createLinearGradient(0, 0, 0, 448)
      sky.addColorStop(0, '#f6a64c')
      sky.addColorStop(1, '#f7dcae')
      p.fillStyle = sky
      p.fillRect(0, 0, 1024, 448)
      p.fillStyle = '#1f5f8a'
      p.fillRect(0, 330, 1024, 118)
      p.fillStyle = '#c98d52'
      for (let i = 0; i < 9; i++)
        p.fillRect(560 + i * 48, 200 - (i % 3) * 30, 42, 140 + (i % 3) * 30)
      p.textAlign = 'left'
      p.fillStyle = '#7d1420'
      p.font = '92px Sign, serif'
      p.fillText('Singhal', 40, 130)
      p.fillText('Lake Resort', 40, 225)
      p.fillStyle = '#0b1034'
      p.font = '700 38px Anek, sans-serif'
      p.fillText('Opening soon. Again.', 44, 288)
      p.fillStyle = '#ffffff'
      p.fillText('150 rooms, 149 lake views', 44, 405)
    }
    draw()
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 4
    // The painted fonts can arrive after the board.
    void document.fonts?.ready.then(() => {
      draw()
      map.needsUpdate = true
    })
    const material = new THREE.MeshStandardMaterial({ map, roughness: 0.8 })
    patch(material, 'hoarding', { open: 'thing' })
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.8, 6.4), material)
    m.position.set(SITE.x + 20.4, gy + 3.9, SITE.z + 9)
    m.castShadow = true
    return m
  }

  /** Opens or closes the gate. A closed gate stops everything until something heavy hits it. */
  setGate(open: boolean) {
    this.open = open
    this.broken = false
    this.fall = 0
    this.g.physics.removeStatic(LEAF)
    for (const [i, l] of this.leaves.entries()) l.rotation.set(0, open ? (i ? -1.75 : 1.75) : 0, 0)
  }

  /** Knocks both leaves flat. */
  smash() {
    if (this.open) return
    this.open = true
    this.broken = true
    this.g.physics.removeStatic(LEAF)
    this.g.sound.play('crash', { at: this.leaves[0].position })
    this.g.camera.jolt(0.9)
  }

  update(dt: number) {
    const { g } = this
    const { pos } = g.player
    const d = Math.hypot(pos.x - SITE.x, pos.z - SITE.z)
    this.group.visible = d < 700
    if (d > 420) {
      g.physics.removeStatic(KEY)
      g.physics.removeStatic(LEAF)
      return
    }
    if (!g.physics.hasStatic(KEY)) g.physics.addStatic(KEY, this.solid)
    if (!this.open && !g.physics.hasStatic(LEAF)) g.physics.addStatic(LEAF, this.gateSolid)
    if (this.broken && this.fall < 1) {
      this.fall = Math.min(1, this.fall + dt * 2.4)
      for (const l of this.leaves) l.rotation.z = this.fall * this.fall * 1.5
    }
  }
}
