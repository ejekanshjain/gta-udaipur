import * as THREE from 'three'
import { toGeometry } from '../render/materials'
import { cabinMesh, ropeway } from '../world/landmarks/hills'
import { hex } from '../world/mesh'
import type { Game } from './game'

const TONES = ['#7cc242', '#e2b23a', '#7cc242', '#d9553d', '#7cc242', '#3f8fc2']
const MIDDLE = { x: 440, z: 1060 }

/** The cable cars that climb from Dudh Talai to Karni Mata. */
export class Ropeway {
  private readonly line: ReturnType<typeof ropeway>
  private readonly cabins: THREE.Mesh[]
  /** Seconds the cabins run ahead of the clock, set so one leaves as soon as you board. */
  private ahead = 0
  private readonly at: Parameters<ReturnType<typeof ropeway>['at']>[1] = []

  constructor(private readonly g: Game) {
    this.line = ropeway((x, z) => g.ground.at(x, z))
    this.cabins = TONES.map(t => {
      const m = new THREE.Mesh(toGeometry(cabinMesh(hex(t))), g.view.cityMaterial)
      m.castShadow = true
      g.view.scene.add(m)
      return m
    })
  }

  /** Sends a cabin off from the bottom or the top station now, and returns where it is from then on. */
  board(up: boolean) {
    const { loop, half } = this.line
    this.ahead = (up ? loop : half) - 1.5 - this.g.time
    this.line.at(this.g.time + this.ahead, this.at)
    return this.at[1]
  }

  update() {
    const { player, time } = this.g
    const near = Math.hypot(player.pos.x - MIDDLE.x, player.pos.z - MIDDLE.z) < 1600
    for (const c of this.cabins) c.visible = near
    if (!near) return
    this.line.at(time + this.ahead, this.at)
    this.cabins.forEach((c, i) => {
      const p = this.at[i]
      c.position.set(p.x, p.y, p.z)
      c.rotation.y = p.h
    })
  }
}
