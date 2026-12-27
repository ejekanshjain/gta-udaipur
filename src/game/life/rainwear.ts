import { WET } from '../../people'
import type { Game } from '../game'
import type { Npc } from '../npc'

/** Umbrellas cost one draw call each, so only walkers near you open one. */
const MOST = 16
const NEAR = 45

/** About half the walkers open an umbrella when the rain starts, and the rest hurry home. */
export class Rainwear {
  private readonly open = new Set<Npc>()
  private readonly wet = new WeakSet<Npc>()

  constructor(private readonly g: Game) {}

  /** Call about once a second. */
  update() {
    const { g, open } = this
    const raining = g.weather.rain > 0.25
    for (const n of open) {
      if (!n.gone && raining && n.mood === 'calm' && n.downFor === 0) continue
      open.delete(n)
      if (n.gone) continue
      n.person.stop('umbrella')
      if (n.mood === 'calm') g.crowd.pace(n, n.person.gait?.pace ?? 1.25)
    }
    if (!raining) return
    const { x, z } = g.player.pos
    for (const n of g.crowd.all) {
      if (this.wet.has(n) || n.mood !== 'calm' || !g.crowd.walking(n)) continue
      // Walkers farther off decide when they come closer.
      if (Math.hypot(n.pos.x - x, n.pos.z - z) > NEAR) continue
      this.wet.add(n)
      if (open.size < MOST && !n.person.isChild && n.person.seed % 1 < 0.55) {
        n.person.play('umbrella', { loop: true, upper: true })
        open.add(n)
      } else if (n.person.info.elder) g.crowd.pace(n, (n.person.gait?.pace ?? 0.7) * 1.25)
      else {
        // Some lower their heads and hurry. The rest run with their arms over their heads.
        const runs = n.person.isChild || (n.person.seed * 13) % 1 < 0.5
        if (!n.person.isChild) n.person.gait = WET
        g.crowd.pace(n, runs ? 3.1 + (n.person.seed % 1) * 0.6 : WET.pace)
      }
    }
  }
}
