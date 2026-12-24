import type { Vehicle, VehicleKind } from '../vehicles'
import type { Game } from './game'

/** Boats by the ghats, aircraft at the airport, and rare cars, each with a fixed place of its own. */
const BERTHS: [kind: VehicleKind, x: number, z: number, heading: number][] = [
  ['tourBoat', -170.6, -434.4, 3.14],
  ['tourBoat', -324.6, -464.2, -0.15],
  ['tourBoat', 117.1, 889.5, 0.99],
  ['speedBoat', -382.2, -140.9, -0.8],
  ['speedBoat', -67.9, 107.3, -2.64],
  ['speedBoat', -526.6, -2342, -1.78],
  ['tourBoat', -1087.7, -1718.3, 1.49],
  ['speedBoat', -6390.3, -4618, 0.92],
  ['speedBoat', 11895.9, 1208.2, 0.88],
  ['heli', 20720, -4724, 0],
  ['heli', -1050, -394, -1.57],
  ['plane', 20746, -4735, 0],
  ['plane', 20762, -4735, 0],
  ['sports', 1912, -4054.6, 1.48],
  ['sports', -1024, -376.6, -1.57]
]
const NEAR = 240
const FAR = 300
/** Nothing appears closer than this unless the world is hidden. */
const VIEW = 75

/** Keeps special vehicles at their places while the player is around. Taking one leaves its place empty until you go far away. */
export class Berths {
  private readonly out = new Map<number, Vehicle>()
  private lookAt = 0

  constructor(private readonly g: Game) {}

  update(hidden: boolean) {
    const { time, player, fleet, missions } = this.g
    if (time < this.lookAt && !hidden) return
    this.lookAt = time + 0.8
    BERTHS.forEach(([kind, x, z, heading], i) => {
      const d = Math.hypot(x - player.pos.x, z - player.pos.z)
      const v = this.out.get(i)
      if (v && d > FAR) {
        // One that still stands here goes. One you took is cleaned up like any other vehicle.
        if (this.home(v, x, z)) fleet.remove(v)
        this.out.delete(i)
      } else if (!v && d < NEAR && (d > VIEW || hidden) && !missions.active) {
        const y = this.g.world.shoreAt(x, z) < 0 ? 0 : this.g.surface(x, z)
        this.out.set(i, fleet.spawn(kind, x, y, z, heading, { mode: 'rest' }))
      }
    })
  }

  private home(v: Vehicle, x: number, z: number) {
    return (
      this.g.fleet.all.has(v) &&
      v !== this.g.player.vehicle &&
      Math.hypot(v.position.x - x, v.position.z - z) < 14
    )
  }

  clear() {
    for (const [i, v] of this.out) {
      const [, x, z] = BERTHS[i]
      if (this.home(v, x, z)) this.g.fleet.remove(v)
    }
    this.out.clear()
  }
}
