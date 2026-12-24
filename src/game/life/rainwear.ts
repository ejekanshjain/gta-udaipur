import type * as THREE from 'three'
import type { Game } from '../game'
import type { Npc } from '../npc'
import { prop } from './props'

/** Umbrellas cost one draw call each, so only some people own one. */
const MOST = 9

/** People open umbrellas when the rain starts, and the rest hurry home. */
export class Rainwear {
  private readonly open = new Map<Npc, THREE.Object3D>()
  private readonly wet = new WeakSet<Npc>()

  constructor(private readonly g: Game) {}

  /** Call about once a second. */
  update() {
    const { g, open } = this
    const raining = g.weather.rain > 0.25
    for (const [n, o] of open) {
      if (!n.gone && raining && n.mood === 'calm' && n.downFor === 0) continue
      open.delete(n)
      o.removeFromParent()
      if (n.gone) continue
      n.person.stop('phone')
      n.person.speech = null
      if (n.mood === 'calm') g.crowd.pace(n, 1.25)
    }
    if (!raining) return
    for (const n of g.crowd.all) {
      if (this.wet.has(n) || n.mood !== 'calm' || !g.crowd.walking(n)) continue
      this.wet.add(n)
      if (open.size < MOST && !n.person.isChild && n.person.seed % 1 < 0.55) {
        const o = prop(n.person.seed % 0.2 < 0.06 ? 'umbrellaRed' : 'umbrella')
        n.person.bone('spine').add(o)
        // One hand holds the shaft at shoulder height.
        n.person.play('phone', { loop: true, upper: true })
        n.person.speech = 0
        open.set(n, o)
      } else g.crowd.pace(n, 2.9 + (n.person.seed % 1) * 0.8)
    }
  }
}
