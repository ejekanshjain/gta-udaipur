import * as THREE from 'three'
import { toGeometry } from '../../render/materials'
import { L } from '../../world/layers'
import { hex, MeshBuilder, type Rgb, shade } from '../../world/mesh'
import { at, panel, type Spot } from '../../world/props'
import { Solid } from '../../world/tile'
import type { Site } from './places'
import { hangSign } from './stall'

/** How deep the building behind a yard is. */
export const HOUSE_DEEP = 2.3

export interface FrontSpec extends Site {
  half: number
  depth: number
  floors: number
  color: string
  /** Texture layers of the middle bay, the other ground floor bays, and the floors above. */
  door: number
  window: number
  over: number
  sign: string
  signHindi: string
  signPaint: string
  /** Stands things in the yard. */
  extra?: (m: MeshBuilder, s: Spot, solid: Solid) => void
}

export interface Built {
  /** Height of the yard. */
  y: number
  group: THREE.Group
  solid: { pos: Float32Array; index: Uint32Array }
  dispose: () => void
}

/** Whether someone stands in the yard of a front, or on the pavement right before it. */
export function before(h: Site & { half: number; depth: number }, p: { x: number; z: number }) {
  const u = (p.x - h.x) * h.dx + (p.z - h.z) * h.dz
  const v = (p.x - h.x) * h.dz - (p.z - h.z) * h.dx
  return Math.abs(u) < h.half && v > -h.depth && v < 1.2
}

/** A house or shop front with a door, windows, a paved yard on level ground, gate posts, and a painted sign. */
export function buildFront(
  h: FrontSpec,
  ground: (x: number, z: number) => number,
  city: THREE.Material
): Built {
  const level = (u: number, v: number) =>
    ground(h.x + h.dx * u + h.dz * v, h.z + h.dz * u - h.dx * v)
  let y = -1e9
  for (const u of [-h.half, 0, h.half])
    for (const v of [0, -h.depth / 2, -h.depth]) y = Math.max(y, level(u, v))
  const m = new MeshBuilder(h.x, h.z)
  const solid = new Solid()
  const s: Spot = { x: h.x, y, z: h.z, dx: h.dx, dz: h.dz }
  const c = hex(h.color)
  const box = (
    u: number,
    v: number,
    up: number,
    size: readonly [number, number, number],
    layer: number,
    tint: Rgb,
    uv = 1 / 2
  ) => {
    const p = at(s, u, v)
    m.box(p[0], y + up, p[1], size[0], size[1], size[2], s.dx, s.dz, layer, tint, uv)
    solid.box(p[0], y + up, p[1], size[0], size[1], size[2], s.dx, s.dz)
  }
  const tall = h.floors * 3.2
  const back = -h.depth + HOUSE_DEEP / 2
  box(0, -h.depth / 2, -2.4, [h.half, 2.4, h.depth / 2], L.PAVER, [188, 178, 164], 1 / 2)
  // Where the street lies much lower, the ramp reaches out further, so a car can climb it.
  const run = Math.min(3.2, Math.max(1.6, (y - level(0, 1.6)) / 0.3))
  const foot = (u: number): [number, number, number] => {
    const p = at(s, u, run)
    return [p[0], level(u, run) - 0.04, p[1]]
  }
  const lip = (u: number): [number, number, number] => {
    const p = at(s, u, 0)
    return [p[0], y, p[1]]
  }
  const ramp = [foot(-h.half), foot(h.half), lip(h.half), lip(-h.half)] as const
  const uv: [number, number][] = [
    [0, 0],
    [3, 0],
    [3, 0.8],
    [0, 0.8]
  ]
  m.quad(ramp, uv, L.PAVER, [176, 166, 152])
  solid.quad(ramp[0], ramp[1], ramp[2], ramp[3])
  solid.quad(ramp[1], ramp[0], ramp[3], ramp[2])
  box(0, back, 0, [h.half, tall, HOUSE_DEEP / 2], L.PLASTER, c)
  box(0, back, tall, [h.half + 0.12, 0.16, HOUSE_DEEP / 2 + 0.12], L.PLASTER, shade(c, 0.86))
  // Bays across the front: the door in the middle of the ground floor, windows everywhere else.
  const face = -h.depth + HOUSE_DEEP + 0.02
  const bays = Math.max(3, Math.round((h.half * 2) / 2.2) | 1)
  const w = (h.half * 2) / bays
  const { door, window, over } = h
  for (let f = 0; f < h.floors; f++)
    for (let i = 0; i < bays; i++) {
      const u = -h.half + i * w
      const mid = i === (bays - 1) / 2
      panel(
        m,
        at(s, u, face),
        at(s, u + w, face),
        y + f * 3.2,
        y + (f + 1) * 3.2,
        [0, 0, 1, 1],
        f ? over : mid ? door : window,
        shade(c, 1.12)
      )
    }
  for (const k of [-1, 1]) {
    box(k * (h.half - 0.16), -0.2, 0, [0.16, 1.5, 0.16], L.PLASTER, shade(c, 0.9))
    box(
      k * (h.half - 0.08),
      -(h.depth - HOUSE_DEEP) / 2,
      0,
      [0.08, 0.95, (h.depth - HOUSE_DEEP) / 2],
      L.PLASTER,
      shade(c, 0.94)
    )
  }

  h.extra?.(m, s, solid)
  const group = new THREE.Group()
  const body = new THREE.Mesh(toGeometry(m.build()), city)
  body.position.set(h.x, 0, h.z)
  body.castShadow = body.receiveShadow = true
  const sign = hangSign(h.sign, h.signHindi, h.signPaint, Math.min(3.2, h.half * 0.8))
  const p = at(s, 0, face + 0.14)
  sign.mesh.position.set(p[0], y + 2.95, p[1])
  sign.mesh.rotation.y = Math.atan2(h.dz, -h.dx)
  group.add(body, sign.mesh)
  return {
    y,
    group,
    solid: { pos: new Float32Array(solid.pos), index: new Uint32Array(solid.index) },
    dispose: () => {
      body.geometry.dispose()
      sign.dispose()
    }
  }
}
