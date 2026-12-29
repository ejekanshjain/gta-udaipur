import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patch } from '../render/shared'
import { COVER, ROAD } from '../world/data'
import type { Game } from './game'
import { GROUP } from './physics'

type Rgb = [number, number, number]
type Parts = THREE.BufferGeometry[]

export const paint = (g: THREE.BufferGeometry, [r, gr, b]: Rgb) => {
  const flat = g.index ? g.toNonIndexed() : g
  const n = flat.getAttribute('position').count
  const c = new THREE.Color().setRGB(r / 255, gr / 255, b / 255, THREE.SRGBColorSpace)
  const out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(out, i * 3)
  flat.setAttribute('color', new THREE.BufferAttribute(out, 3))
  flat.deleteAttribute('uv')
  return flat
}
export const box = (
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  c: Rgb,
  lean = 0
) => paint(new THREE.BoxGeometry(w, h, d).rotateX(lean).translate(x, y, z), c)
/** A turned shape from pairs of radius and height. */
const turned = (p: [number, number][], c: Rgb, sides = 14) =>
  paint(
    new THREE.LatheGeometry(
      p.map(([r, y]) => new THREE.Vector2(r, y)),
      sides
    ),
    c
  )

const WOOD: Rgb = [168, 128, 84]
export const crate = (fruit: Rgb): Parts => {
  const out: Parts = [box(0.5, 0.02, 0.34, 0, -0.13, 0, WOOD)]
  for (const y of [-0.09, 0.01, 0.11])
    out.push(
      box(0.52, 0.07, 0.016, 0, y, 0.18, WOOD),
      box(0.52, 0.07, 0.016, 0, y, -0.18, [150, 112, 72]),
      box(0.016, 0.07, 0.34, 0.26, y, 0, [158, 120, 78]),
      box(0.016, 0.07, 0.34, -0.26, y, 0, WOOD)
    )
  for (const x of [-0.235, 0.235])
    for (const z of [-0.155, 0.155]) out.push(box(0.03, 0.3, 0.03, x, 0, z, [134, 98, 62]))
  for (let i = 0; i < 15; i++) {
    const k = 0.86 + ((i * 7) % 5) * 0.06
    out.push(
      paint(
        new THREE.IcosahedronGeometry(0.052, 1).translate(
          -0.19 + (i % 5) * 0.095,
          0.1 + ((i * 3) % 4) * 0.012,
          -0.1 + Math.floor(i / 5) * 0.1
        ),
        fruit.map(v => Math.min(255, v * k)) as Rgb
      )
    )
  }
  return out
}
const chair = (c: Rgb): Parts => {
  const dark = c.map(v => v * 0.82) as Rgb
  const out: Parts = [
    box(0.44, 0.025, 0.42, 0, 0.02, 0, c),
    box(0.62, 0.06, 0.03, 0, 0.42, -0.25, c, -0.16)
  ]
  for (let i = 0; i < 5; i++)
    out.push(box(0.055, 0.4, 0.018, -0.16 + i * 0.08, 0.22, -0.225, c, -0.16))
  for (const x of [-0.22, 0.22]) {
    out.push(
      box(0.035, 0.42, 0.05, x, -0.19, 0.19, dark, -0.07),
      box(0.035, 0.44, 0.05, x, -0.19, -0.2, dark, 0.12),
      box(0.04, 0.02, 0.4, x, 0.22, -0.02, c),
      box(0.03, 0.2, 0.04, x, 0.11, 0.17, dark)
    )
  }
  return out
}
const drum: Parts = [
  turned(
    [
      [0, -0.44],
      [0.27, -0.44],
      [0.29, -0.4],
      [0.29, -0.16],
      [0.305, -0.14],
      [0.29, -0.12],
      [0.29, 0.14],
      [0.305, 0.16],
      [0.29, 0.18],
      [0.29, 0.38],
      [0.26, 0.44],
      [0, 0.44]
    ],
    [34, 84, 158],
    18
  )
]
const matka: Parts = [
  turned(
    [
      [0, -0.19],
      [0.1, -0.18],
      [0.19, -0.1],
      [0.22, 0],
      [0.19, 0.1],
      [0.1, 0.16],
      [0.085, 0.19],
      [0.12, 0.225],
      [0.1, 0.225],
      [0.07, 0.17]
    ],
    [172, 86, 52],
    18
  ),
  turned(
    [
      [0.2215, -0.012],
      [0.223, 0],
      [0.2215, 0.012]
    ],
    [236, 226, 208],
    18
  )
]
const carton: Parts = [
  box(0.62, 0.34, 0.36, 0, 0, 0, [178, 138, 92]),
  box(0.624, 0.004, 0.06, 0, 0.17, 0, [206, 178, 128]),
  box(0.2, 0.1, 0.002, 0.06, 0.02, 0.181, [186, 62, 48])
]
const can: Parts = [
  turned(
    [
      [0, -0.3],
      [0.15, -0.3],
      [0.16, -0.27],
      [0.16, 0.08],
      [0.09, 0.19],
      [0.09, 0.24],
      [0.12, 0.26],
      [0.12, 0.3],
      [0, 0.31]
    ],
    [184, 188, 192],
    16
  ),
  box(0.02, 0.12, 0.03, 0.14, 0.14, 0, [150, 154, 158]),
  box(0.02, 0.12, 0.03, -0.14, 0.14, 0, [150, 154, 158])
]
const YELLOW: Rgb = [238, 186, 30]
const barricade: Parts = [
  box(1.5, 0.05, 0.05, 0, 0.5, 0, YELLOW),
  box(1.5, 0.05, 0.05, 0, -0.36, 0, YELLOW),
  box(0.05, 1, 0.05, -0.73, 0.02, 0, YELLOW),
  box(0.05, 1, 0.05, 0.73, 0.02, 0, YELLOW),
  box(0.05, 0.05, 0.6, -0.73, -0.5, 0, [60, 60, 62]),
  box(0.05, 0.05, 0.6, 0.73, -0.5, 0, [60, 60, 62]),
  box(1.4, 0.34, 0.02, 0, 0.24, 0, [240, 238, 230]),
  ...[0, 1, 2, 3, 4].map(i => box(0.14, 0.34, 0.024, -0.56 + i * 0.28, 0.24, 0, [198, 34, 34])),
  ...[0, 1, 2, 3, 4, 5].map(i => box(0.02, 0.34, 0.02, -0.5 + i * 0.2, -0.16, 0, YELLOW))
]

interface Kind {
  parts: Parts
  /** Half extents of the collision box, or radius and half height of a cylinder. */
  half: [number, number, number] | [number, number]
  kg: number
  /** The sound it makes when it lands hard. */
  sound: 'crashSmall' | 'glass' | 'lathi'
}
const KINDS: Kind[] = [
  { parts: crate([232, 122, 26]), half: [0.27, 0.15, 0.19], kg: 9, sound: 'lathi' },
  { parts: crate([188, 40, 34]), half: [0.27, 0.15, 0.19], kg: 9, sound: 'lathi' },
  { parts: chair([188, 38, 44]), half: [0.23, 0.42, 0.24], kg: 3, sound: 'lathi' },
  { parts: chair([226, 226, 222]), half: [0.23, 0.42, 0.24], kg: 3, sound: 'lathi' },
  { parts: drum, half: [0.3, 0.44], kg: 14, sound: 'crashSmall' },
  { parts: matka, half: [0.2, 0.19], kg: 4, sound: 'glass' },
  { parts: carton, half: [0.23, 0.17, 0.18], kg: 4, sound: 'lathi' },
  { parts: can, half: [0.16, 0.3], kg: 7, sound: 'crashSmall' },
  { parts: barricade, half: [0.76, 0.52, 0.3], kg: 24, sound: 'crashSmall' }
]
/** Each stop along a street holds one of these groups, as indexes into KINDS. */
const GROUPS = [[0, 1, 0], [2, 2, 3], [4], [5, 5, 5], [6, 6], [7, 7], [3, 6], [4, 4], [0, 6]]
const BARRICADE = 8
const MAX = 56
const SPACING = 17
const SHOW = 85

interface Thing {
  kind: number
  body: RAPIER.RigidBody
  spot: string
  fall: number
  quiet: number
}

const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const P = new THREE.Vector3()
const ONE = new THREE.Vector3(1, 1, 1)
const AT = { x: 0, z: 0, dx: 0, dz: 1 }

const hash = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** Light things on the street that tumble when a vehicle, a blast, a bullet, or a foot meets them. */
export class Debris {
  readonly group = new THREE.Group()
  private readonly meshes: THREE.InstancedMesh[]
  private readonly things: Thing[] = []
  private readonly bodies = new Map<number, Thing>()
  private readonly spots = new Set<string>()
  private scanAt = 0
  private fresh = false

  constructor(private readonly g: Game) {
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.04
    })
    patch(m, 'debris', { open: 'thing' })
    this.meshes = KINDS.map(k => {
      const geo = mergeGeometries(k.parts)
      geo.computeVertexNormals()
      const mesh = new THREE.InstancedMesh(geo, m, MAX)
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.castShadow = mesh.receiveShadow = true
      this.group.add(mesh)
      return mesh
    })
  }

  /** Looks for street edges near the player that should hold something. */
  private scan(near: boolean) {
    const { world: w, player, occupancy } = this.g
    const { x, z } = player.pos
    for (const e of w.edgesIn(x - SHOW, z - SHOW, x + SHOW, z + SHOW)) {
      const c = w.edgeClass[e]
      if (c < ROAD.tertiary || c > ROAD.street || w.deck[e]) continue
      for (let s = 9; s < w.edgeLen[e] - 9; s += SPACING) {
        const spot = `${e}:${s}`
        if (this.spots.has(spot) || this.things.length > MAX - 4) continue
        const r = hash(e, s)
        if (r > 0.62) continue
        w.along(e, s, AT)
        const side = hash(s, e) < 0.5 ? 1 : -1
        const off = (w.edgeWidth[e] / 2 + 0.35) * side
        const [px, pz] = [AT.x - AT.dz * off, AT.z + AT.dx * off]
        const d = Math.hypot(px - x, pz - z)
        // New things appear far away, except behind a loading screen.
        if (d > SHOW - 5 || (d < 30 && !near)) continue
        const cover = w.coverAt(px, pz)
        if (cover !== COVER.urban && cover !== COVER.suburb && cover !== COVER.paved) continue
        const [ti, tj] = w.tileOf(px, pz)
        if (!this.g.physics.hasStatic(`${ti}:${tj}`)) continue
        const group = GROUPS[Math.floor((r / 0.62) * GROUPS.length)]
        this.spots.add(spot)
        group.forEach((kind, i) => {
          const along = (i - (group.length - 1) / 2) * 0.66
          const [tx, tz] = [px + AT.dx * along, pz + AT.dz * along]
          if (occupancy.blocked(tx, tz)) return
          const y = this.floor(tx, tz)
          if (y === null) return
          const turn = Math.atan2(AT.dx, AT.dz) + 1.57 * side + (hash(i, s + e) - 0.5) * 0.9
          this.add(kind, tx, y, tz, turn, spot)
        })
      }
    }
  }

  /** Height of the pavement or shop step at a point. Null when something taller stands there. */
  private floor(x: number, z: number) {
    const { ray, ground, physics } = this.g
    const y = ground.at(x, z)
    ray.origin.x = x
    ray.origin.y = y + 2.2
    ray.origin.z = z
    ray.dir.x = ray.dir.z = 0
    ray.dir.y = -1
    const hit = physics.world.castRay(ray, 3, true, undefined, GROUP.rayWorld)
    if (!hit) return null
    const top = y + 2.2 - hit.timeOfImpact
    return top - y < 0.6 ? top : null
  }

  /** Fills the streets around the player at once, right after a loading screen. */
  populate() {
    // Rays only see new ground after the next physics step.
    this.fresh = true
    this.scanAt = this.g.time + 0.05
  }

  /** Puts one thing on the ground. */
  private add(kind: number, x: number, y: number, z: number, heading: number, spot = '') {
    const k = KINDS[kind]
    const { world } = this.g.physics
    const tall = k.half[1]
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, y + tall + 0.02, z)
        .setRotation({ x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) })
        .setLinearDamping(0.15)
        // A pot or a drum on its side comes to rest within a metre, instead of rolling on like a ball.
        .setAngularDamping(k.half.length === 2 ? 4 : 0.5)
        .setSleeping(true)
    )
    const shape =
      k.half.length === 2
        ? RAPIER.ColliderDesc.cylinder(k.half[1], k.half[0])
        : RAPIER.ColliderDesc.cuboid(...k.half)
    world.createCollider(
      shape.setMass(k.kg).setFriction(0.7).setRestitution(0.18).setCollisionGroups(GROUP.prop),
      body
    )
    const t: Thing = { kind, body, spot, fall: 0, quiet: 0 }
    this.things.push(t)
    this.bodies.set(body.handle, t)
  }

  /** Scatters fruit crates around a point. */
  spill(at: THREE.Vector3) {
    for (let i = 0; i < 3 && this.things.length < MAX; i++)
      this.add(i % 2, at.x + Math.cos(i * 2.1) * 0.8, at.y + 0.5, at.z + Math.sin(i * 2.1) * 0.8, i)
  }

  /** Stands a police barricade across a road. */
  barricade(x: number, z: number, heading: number) {
    if (this.things.length < MAX) this.add(BARRICADE, x, this.g.surface(x, z), z, heading)
  }

  /** Pushes whatever this body is. Returns false when it is not a loose thing. */
  shove(body: RAPIER.RigidBody | null, dir: THREE.Vector3, at: THREE.Vector3, speed: number) {
    const t = body && this.bodies.get(body.handle)
    if (!t) return false
    const k = KINDS[t.kind].kg * speed
    t.body.applyImpulseAtPoint({ x: dir.x * k, y: dir.y * k + k * 0.15, z: dir.z * k }, at, true)
    return true
  }

  /** Throws everything near a blast. */
  blast(at: THREE.Vector3, radius: number) {
    for (const t of this.things) {
      const p = t.body.translation()
      P.set(p.x - at.x, p.y - at.y + 1.2, p.z - at.z)
      const d = P.length()
      if (d > radius * 1.6) continue
      P.normalize()
      this.shove(t.body, P, at, 16 * (1 - d / (radius * 1.8)))
    }
  }

  private kick(t: Thing) {
    const { player } = this.g
    const p = t.body.translation()
    const dx = p.x - player.pos.x
    const dz = p.z - player.pos.z
    const d = Math.hypot(dx, dz)
    const reach = 0.32 + KINDS[t.kind].half[0]
    if (d > reach || d < 0.01 || p.y - player.pos.y > 1.3 || p.y < player.pos.y - 0.5) return
    const into = (player.vel.x * dx + player.vel.z * dz) / d
    // Heavy things push back.
    const heavy = KINDS[t.kind].kg > 12
    if (heavy) player.push((-dx / d) * (reach - d), (-dz / d) * (reach - d))
    if (into < 0.4) return
    const v = t.body.linvel()
    const have = (v.x * dx + v.z * dz) / d
    // A foot pushes a box along the ground. It does not send it ahead faster than you walk, or into the air.
    const add = into * (heavy ? 0.25 : 0.7) - have
    if (add <= 0) return
    const k = KINDS[t.kind].kg * add
    t.body.applyImpulse({ x: (dx / d) * k, y: 0, z: (dz / d) * k }, true)
  }

  update(dt: number) {
    const { player, sound, time } = this.g
    if (time > this.scanAt) {
      this.scanAt = time + 0.6
      this.scan(this.fresh)
      this.fresh = false
    }
    for (const m of this.meshes) m.count = 0
    const foot = player.state === 'foot'
    for (let i = this.things.length - 1; i >= 0; i--) {
      const t = this.things[i]
      const p = t.body.translation()
      const far = Math.hypot(p.x - player.pos.x, p.z - player.pos.z)
      if (far > (t.kind === BARRICADE ? 240 : SHOW + 15) || p.y < player.pos.y - 60) {
        this.remove(i)
        continue
      }
      if (foot && far < 1.6) this.kick(t)
      if (!t.body.isSleeping()) {
        const v = t.body.linvel()
        const now = Math.hypot(v.x, v.y, v.z)
        t.quiet -= dt
        if (Math.abs(now - t.fall) > 2.4 && t.quiet < 0 && far < 45) {
          t.quiet = 0.35
          sound.play(KINDS[t.kind].sound, {
            at: P.set(p.x, p.y, p.z),
            gain: Math.min(0.6, 0.12 + Math.abs(now - t.fall) * 0.05)
          })
        }
        t.fall = now
      }
      const r = t.body.rotation()
      const mesh = this.meshes[t.kind]
      mesh.setMatrixAt(
        mesh.count++,
        M.compose(P.set(p.x, p.y, p.z), Q.set(r.x, r.y, r.z, r.w), ONE)
      )
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  private remove(i: number) {
    const [t] = this.things.splice(i, 1)
    this.bodies.delete(t.body.handle)
    this.g.physics.world.removeRigidBody(t.body)
    if (t.spot && !this.things.some(o => o.spot === t.spot)) this.spots.delete(t.spot)
  }

  clear() {
    for (let i = this.things.length - 1; i >= 0; i--) this.remove(i)
    this.spots.clear()
  }
}
