import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { VehicleSpec } from '../vehicles'
import type { Game } from './game'
import { GROUP } from './physics'

const RAY = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
/** Metres kept clear of the edge of the map. */
const EDGE = 60
/** Room above your feet. */
const HEAD = 2.1
/** Places further than this from the nearest shore count as open water. */
const DEEP = -1.5

export interface Spot {
  x: number
  y: number
  z: number
  heading: number
}

/** Moves a point inside the map. */
export function clamp(g: Game, x: number, z: number) {
  const { x0, z0, nx, nz, tile } = g.world.h
  return {
    x: THREE.MathUtils.clamp(x, x0 + EDGE, x0 + nx * tile - EDGE),
    z: THREE.MathUtils.clamp(z, z0 + EDGE, z0 + nz * tile - EDGE)
  }
}

/** The lowest floor under the sky at a point that has headroom and stands clear of water. Null when there is none. */
export function floorAt(g: Game, x: number, z: number) {
  const ground = g.ground.at(x, z)
  const wet = g.world.shoreAt(x, z) < 0
  const low = wet ? g.world.waterLevel(x, z) + 0.12 : ground - 0.6
  let top = ground + 160
  let above = top + 50
  let best: number | null = null
  RAY.origin.x = x
  RAY.origin.z = z
  // Read every floor from the top down, so a courtyard wins over the roof beside it.
  for (let i = 0; i < 12 && top > low; i++) {
    RAY.origin.y = top
    const hit = g.physics.world.castRayAndGetNormal(
      RAY,
      top - low + 1,
      true,
      undefined,
      GROUP.rayWorld
    )
    if (!hit) break
    const y = top - hit.timeOfImpact
    if (y < low) break
    if (hit.normal.y > 0.72 && above - y > HEAD) best = y
    if (Math.abs(hit.normal.y) > 0.2) above = y
    top = y - 0.12
  }
  const deck = g.deckY(x, z)
  if (deck !== null) return Math.max(best ?? deck, deck)
  return best
}

/** Whether a person can stand at a point and take a step from it. */
function stands(g: Game, x: number, z: number) {
  if (g.occupancy.blocked(x, z)) return null
  const y = floorAt(g, x, z)
  if (y === null || g.solidAt(x, z, y)) return null
  let free = 0
  for (const [dx, dz] of [
    [0.7, 0],
    [-0.7, 0],
    [0, 0.7],
    [0, -0.7]
  ]) {
    if (g.solidAt(x + dx, z + dz, y)) continue
    const next = floorAt(g, x + dx, z + dz)
    if (next !== null && Math.abs(next - y) < 0.6) free++
  }
  return free >= 3 ? y : null
}

/** Whether a vehicle fits: no walls inside its outline, and level enough to sit on. */
function parks(g: Game, x: number, z: number, heading: number, size: THREE.Vector3) {
  const [s, c] = [Math.sin(heading), Math.cos(heading)]
  let lo = 1e9
  let hi = -1e9
  for (const u of [-0.5, 0, 0.5])
    for (const v of [-0.5, -0.2, 0.2, 0.5]) {
      const a = u * (size.x + 0.8)
      const b = v * (size.z + 0.8)
      const px = x + c * a + s * b
      const pz = z - s * a + c * b
      if (g.world.shoreAt(px, pz) < 1 && g.deckY(px, pz) === null) return null
      if (g.occupancy.blocked(px, pz)) return null
      const y = g.surface(px, pz, g.ground.at(px, pz))
      if (g.solidAt(px, pz, y + 0.25)) return null
      lo = Math.min(lo, y)
      hi = Math.max(hi, y)
    }
  return hi - lo < 0.9 + size.z * 0.12 ? hi : null
}

/** Points in growing rings round a centre. */
function* rings(x: number, z: number, step: number, far: number) {
  yield [x, z] as const
  for (let r = step; r < far; r += Math.max(step, r * 0.14)) {
    const n = Math.max(6, Math.round((r * 6.28) / Math.max(step, r * 0.3)))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + r
      yield [x + Math.sin(a) * r, z + Math.cos(a) * r] as const
    }
  }
}

/** The nearest open place to stand. */
export function standNear(g: Game, x: number, z: number, far = 260): Spot | null {
  for (const [px, pz] of rings(x, z, 1.2, far)) {
    const at = clamp(g, px, pz)
    if (at.x !== px || at.z !== pz) continue
    const y = stands(g, px, pz)
    if (y !== null) return { x: px, y, z: pz, heading: g.player.heading }
  }
  return null
}

/** The nearest place a vehicle fits, along the road when there is one close by. */
export function parkNear(g: Game, x: number, z: number, spec: VehicleSpec): Spot | null {
  const w = g.world
  const big = spec.class === 'heavy' ? 2.6 : 1.6
  const road = w.nearestRoad(x, z, 1800, e => w.edgeClass[e] <= 6 && w.edgeWidth[e] > big * 1.5)
  if (road) {
    const h = Math.atan2(road.dx, road.dz)
    for (const s of [0, 5, -5, 10, -10, 18, -18, 28, -28]) {
      const [px, pz] = [road.x + road.dx * s, road.z + road.dz * s]
      const y = parks(g, px, pz, h, spec.size)
      if (y !== null) return { x: px, y, z: pz, heading: h }
    }
  }
  for (const [px, pz] of rings(x, z, 4, 400))
    for (const h of [g.player.heading, g.player.heading + 1.57]) {
      const y = parks(g, px, pz, h, spec.size)
      if (y !== null) return { x: px, y, z: pz, heading: h }
    }
  return null
}

/** The nearest water deep enough to float in. */
export function floatNear(g: Game, x: number, z: number, far = 2200): Spot | null {
  for (const [px, pz] of rings(x, z, 6, far))
    if (g.world.shoreAt(px, pz) < -7 && g.deckY(px, pz) === null)
      return { x: px, y: g.world.waterLevel(px, pz), z: pz, heading: g.player.heading }
  return null
}

/** The nearest dry land, a few steps from the edge. Works before anything there has loaded. */
export function shoreNear(g: Game, x: number, z: number) {
  for (const [px, pz] of rings(x, z, 5, 2600))
    if (g.world.shoreAt(px, pz) > 3 && !g.occupancy.blocked(px, pz)) return { x: px, z: pz }
  return { x, z }
}

export const openWater = (g: Game, x: number, z: number) => g.world.shoreAt(x, z) < DEEP
