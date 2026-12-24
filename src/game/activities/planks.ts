import * as THREE from 'three'
import { toGeometry } from '../../render/materials'
import { L } from '../../world/layers'
import { hex, MeshBuilder } from '../../world/mesh'
import type { Game } from '../game'

const WIDE = 0.55
const PAST = 0.7

/** Lays boards between roofs, solid enough to run on. Returns a function that takes them away. */
export function layPlanks(
  g: Game,
  key: string,
  list: readonly (readonly [number, number, number, number, number, number])[]
) {
  if (!list.length) return () => {}
  const m = new MeshBuilder(0, 0)
  const pos: number[] = []
  const index: number[] = []
  const [ox, oz] = [list[0][0], list[0][2]]
  list.forEach(([ax, ay, az, bx, by, bz], n) => {
    const l = Math.hypot(bx - ax, bz - az)
    const [dx, dz] = [(bx - ax) / l, (bz - az) / l]
    const rise = (by - ay) / l
    // Three boards side by side, resting on both roofs.
    for (let k = -1; k <= 1; k++) {
      const side = k * WIDE * 0.68
      const sag = 0.05 + Math.abs(k) * 0.015
      const at = (s: number, w: number, h: number): [number, number, number] => [
        ax - ox + dx * s + dz * (side + w),
        ay + rise * s + h,
        az - oz + dz * s - dx * (side + w)
      ]
      const tone = hex(['#b98a55', '#a87a48', '#c79c66'][(n + k + 3) % 3])
      const [s0, s1, w] = [-PAST, l + PAST, WIDE * 0.32]
      const u = (s1 - s0) * 0.4
      const uv = [
        [0, 0],
        [u, 0],
        [u, 0.3],
        [0, 0.3]
      ] as const
      m.quad(
        [at(s0, w, sag), at(s0, -w, sag), at(s1, -w, sag), at(s1, w, sag)].reverse(),
        [
          [0, 0],
          [0, 0.3],
          [u, 0.3],
          [u, 0]
        ],
        L.WOOD,
        tone
      )
      m.quad(
        [at(s0, w, sag - 0.06), at(s1, w, sag - 0.06), at(s1, w, sag), at(s0, w, sag)],
        uv,
        L.WOOD,
        tone
      )
      m.quad(
        [at(s1, -w, sag - 0.06), at(s0, -w, sag - 0.06), at(s0, -w, sag), at(s1, -w, sag)],
        uv,
        L.WOOD,
        tone
      )
      m.quad(
        [
          at(s0, -w, sag - 0.06),
          at(s1, -w, sag - 0.06),
          at(s1, w, sag - 0.06),
          at(s0, w, sag - 0.06)
        ],
        uv,
        L.WOOD,
        tone
      )
    }
    const i = pos.length / 3
    for (const s of [-PAST, l + PAST])
      for (const w of [WIDE + 0.1, -WIDE - 0.1])
        pos.push(ax + dx * s + dz * w, ay + rise * s + 0.05, az + dz * s - dx * w)
    index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3, i, i + 2, i + 1, i + 2, i + 3, i + 1)
  })
  const mesh = new THREE.Mesh(toGeometry(m.build()), g.view.cityMaterial)
  mesh.position.set(ox, 0, oz)
  mesh.castShadow = mesh.receiveShadow = true
  g.view.scene.add(mesh)
  g.physics.addStatic(key, { pos: new Float32Array(pos), index: new Uint32Array(index) })
  return () => {
    g.view.scene.remove(mesh)
    mesh.geometry.dispose()
    g.physics.removeStatic(key)
  }
}
