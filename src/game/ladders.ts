import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patch } from '../render/shared'
import { BUILDING } from '../world/data'
import { hash } from '../world/rand'
import type { Game } from './game'
import { GROUP } from './physics'

/** An iron ladder on a wall. nx, nz point away from the wall, and x, z is the foot on the wall's face. */
export interface Ladder {
  x: number
  z: number
  nx: number
  nz: number
  /** Heights of the ground, of the top of the wall, and of the roof behind it. */
  foot: number
  top: number
  roof: number
}

/** Metres that climbers keep between their middle and the wall. */
export const OFF = 0.44
/** Share of houses with a ladder up the back. */
const SHARE = 0.12
const SEGMENTS = 700
const NEAR = 170
const TYPES = new Set<number>([BUILDING.oldHouse, BUILDING.oldShop, BUILDING.house, BUILDING.shop])

/** One metre of ladder: two rails, three rungs, and a bracket into the wall. */
function segment() {
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number, tint: number) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed()
    const c = new THREE.Color(tint)
    const n = g.attributes.position.count
    g.setAttribute(
      'color',
      new THREE.BufferAttribute(
        new Float32Array(n * 3).map((_, i) => c.toArray()[i % 3]),
        3
      )
    )
    return g
  }
  const parts = [-0.2, 0.2].flatMap(x => [
    bar(0.035, 1, 0.045, x, 0.5, 0.16, 0x4a4f4b),
    bar(0.03, 0.03, 0.16, x, 0.5, 0.08, 0x5a4334)
  ])
  for (const y of [1 / 6, 0.5, 5 / 6]) parts.push(bar(0.4, 0.026, 0.026, 0, y, 0.16, 0x6b625a))
  return mergeGeometries(parts)
}

/**
 * Ladders up the backs of low houses, so roofs can be reached and crossed. Each one is checked against the real wall
 * before it goes up: a straight face all the way, open ground at its foot, and a roof to step onto.
 */
export class Ladders {
  readonly near: Ladder[] = []
  private readonly tiles = new Map<string, Ladder[]>()
  private readonly mesh: THREE.InstancedMesh
  private readonly at = new THREE.Matrix4()
  private readonly turn = new THREE.Quaternion()
  private nextAt = 0

  constructor(private readonly g: Game) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })
    patch(m, 'street', { open: 'thing' })
    this.mesh = new THREE.InstancedMesh(segment(), m, SEGMENTS)
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    // Bars this thin cast no shadow that anyone would miss.
    this.mesh.receiveShadow = true
    g.fleet.group.add(this.mesh)
  }

  /** Puts up the ladders of one more tile near the player, and takes down those far away. */
  update() {
    const { time, player, world, physics } = this.g
    if (time < this.nextAt) return
    this.nextAt = time + 0.4
    const { tile, x0, z0 } = world.h
    for (const key of this.tiles.keys()) if (!physics.hasStatic(key)) this.strip(key)
    let best = ''
    let far = NEAR
    const [px, pz] = world.tileOf(player.pos.x, player.pos.z)
    for (let tx = px - 1; tx <= px + 1; tx++)
      for (let tz = pz - 1; tz <= pz + 1; tz++) {
        const key = `${tx}:${tz}`
        if (this.tiles.has(key) || !physics.hasStatic(key)) continue
        const d = Math.hypot(
          x0 + (tx + 0.5) * tile - player.pos.x,
          z0 + (tz + 0.5) * tile - player.pos.z
        )
        if (d < far) {
          far = d
          best = key
        }
      }
    if (!best) return
    const [tx, tz] = best.split(':').map(Number)
    this.tiles.set(best, this.fit(tx, tz))
    this.draw()
  }

  private strip(key: string) {
    this.tiles.delete(key)
    this.draw()
  }

  private fit(tx: number, tz: number) {
    const { world, occupancy } = this.g
    const out: Ladder[] = []
    for (const b of world.buildings(tx, tz)) {
      if (!TYPES.has(b.type) || b.height < 3 || b.height > 11 || hash(b.seed, 61) > SHARE) continue
      // The longest wall that does not face the street.
      let [len, edge] = [2, -1]
      for (let i = 0; i < b.pts.length; i++) {
        const [a, c] = [b.pts[i], b.pts[(i + 1) % b.pts.length]]
        const l = Math.hypot(c[0] - a[0], c[1] - a[1])
        if (i === b.front || l <= len) continue
        const [nx, nz] = [(c[1] - a[1]) / l, -(c[0] - a[0]) / l]
        const [mx, mz] = [a[0] + (c[0] - a[0]) * 0.28, a[1] + (c[1] - a[1]) * 0.28]
        if (occupancy.blocked(mx + nx * 0.9, mz + nz * 0.9)) continue
        ;[len, edge] = [l, i]
      }
      if (edge < 0) continue
      const [a, c] = [b.pts[edge], b.pts[(edge + 1) % b.pts.length]]
      const at = this.check(
        a[0] + (c[0] - a[0]) * 0.28,
        a[1] + (c[1] - a[1]) * 0.28,
        (c[1] - a[1]) / len,
        -(c[0] - a[0]) / len
      )
      if (at) out.push(at)
    }
    return out
  }

  /** Feels the wall from the outside. Returns null when a ledge, a neighbour, or a missing roof is in the way. */
  private check(x: number, z: number, nx: number, nz: number): Ladder | null {
    const { g } = this
    const { ray } = g
    const cast = (
      ox: number,
      oy: number,
      oz: number,
      dx: number,
      dy: number,
      dz: number,
      l: number,
      group = GROUP.rayWorld
    ) => {
      Object.assign(ray.origin, { x: ox, y: oy, z: oz })
      Object.assign(ray.dir, { x: dx, y: dy, z: dz })
      const hit = g.physics.world.castRay(ray, l, true, undefined, group)
      return hit ? hit.timeOfImpact : null
    }
    const [ox, oz] = [x + nx * 1.1, z + nz * 1.1]
    const foot = g.surface(ox, oz)
    if (g.solidAt(ox, oz, foot) || g.world.shoreAt(ox, oz) < 1) return null
    let face = -1
    let top = 0
    for (let h = 0.5; h < 12; h += 0.3) {
      const d = cast(ox, foot + h, oz, -nx, 0, -nz, 1.9)
      if (d === null) {
        top = foot + h - 0.15
        break
      }
      if (face < 0) face = d
      if (Math.abs(d - face) > 0.12) return null
    }
    if (!top || top - foot < 2.6) return null
    // The foot stands on the wall that the rays met, not on the mapped outline.
    const [wx, wz] = [ox - nx * face, oz - nz * face]
    // A thin ledge can lie between two of those rays. The climber would pass through it.
    for (const out of [0.2, OFF, OFF + 0.25])
      if (
        cast(
          wx + nx * out,
          foot + 0.4,
          wz + nz * out,
          0,
          1,
          0,
          top - foot - 0.4,
          GROUP.rayCamera
        ) !== null
      )
        return null
    const down = cast(wx - nx * 0.9, top + 1.6, wz - nz * 0.9, 0, -1, 0, 3.4)
    if (down === null || down < 0.8) return null
    return { x: wx, z: wz, nx, nz, foot, top, roof: top + 1.6 - down }
  }

  private draw() {
    this.near.length = 0
    const { pos } = this.g.player
    for (const list of this.tiles.values()) this.near.push(...list)
    // The closest ones go up first, in case there are more than fit.
    const far = (l: Ladder) => (l.x - pos.x) ** 2 + (l.z - pos.z) ** 2
    this.near.sort((a, b) => far(a) - far(b))
    let n = 0
    for (const l of this.near) {
      this.turn.setFromAxisAngle(this.mesh.up, Math.atan2(l.nx, l.nz))
      const high = l.top + 0.12 - l.foot
      const pieces = Math.max(1, Math.round(high))
      for (let i = 0; i < pieces && n < SEGMENTS; i++) {
        const y = l.foot + (i * high) / pieces
        this.at.makeRotationFromQuaternion(this.turn)
        this.at.scale(new THREE.Vector3(1, high / pieces, 1))
        this.at.setPosition(l.x, y, l.z)
        this.mesh.setMatrixAt(n++, this.at)
      }
    }
    this.mesh.count = n
    this.mesh.instanceMatrix.needsUpdate = true
  }

  /** The ladder that someone at a point reaches for while they move along dx, dz. */
  reach(p: { x: number; y: number; z: number }, dx: number, dz: number): Ladder | null {
    for (const l of this.near) {
      const out = (p.x - l.x) * l.nx + (p.z - l.z) * l.nz
      const side = Math.abs((p.x - l.x) * l.nz - (p.z - l.z) * l.nx)
      if (side > 0.65) continue
      const into = -(dx * l.nx + dz * l.nz)
      // From the ground or a jump, against the wall.
      if (into > 0.7 && out > 0 && out < 0.75 && p.y > l.foot - 1 && p.y < l.top - 1) return l
      // From the roof, over the edge.
      if (into < -0.75 && out < 0 && out > -1.2 && Math.abs(p.y - l.roof) < 0.7) return l
    }
    return null
  }
}
