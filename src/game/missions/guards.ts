import type { Npc } from '../npc'
import type { Script } from './script'

/** How far a guard sees someone who runs. Walking or crouching cuts it. */
const SIGHT = 17

/**
 * Suspicion added each second by one guard. d is metres away, front is 1 straight ahead and -1 behind, and
 * speed is how fast you move. Runners are heard close by, even from behind. shown falls from 1 as you crouch and as
 * night comes.
 */
export function notice(d: number, front: number, speed: number, seen: boolean, shown = 1) {
  const quiet = speed < 0.4 ? 0.55 : speed < 2 ? 0.7 : 1
  const reach = SIGHT * quiet * (0.4 + 0.6 * shown)
  if (seen && front > 0.5 && d < reach) return 0.22 + (1 - d / reach) * 1.1
  return speed > 3 && d < 5 ? 0.5 : 0
}

interface Guard {
  n: Npc
  loop: readonly (readonly [number, number])[]
  at: number
  rest: number
}

/** Guards who walk loops, stop at the corners, and grow suspicious of what they see. */
export class Watch {
  /** 0 is calm and 1 is caught. */
  seen = 0
  /** The highest it ever got. */
  peak = 0
  /** The guard who sees you now. */
  by: Npc | null = null
  private readonly guards: Guard[] = []
  private on = true

  constructor(private readonly m: Script) {
    m.always(dt => {
      if (this.on) this.update(dt)
    })
  }

  add(n: Npc, loop: Guard['loop']) {
    this.guards.push({ n, loop, at: 0, rest: 0 })
  }

  /** Ends the watch, for example when the alarm goes. */
  end() {
    this.on = false
    this.m.counter('', 0, 0)
  }

  /** Whether a guard walks up to another one who lies on the ground. */
  private found(n: Npc) {
    for (const { n: o } of this.guards) {
      if (o.alive || o.gone) continue
      const [dx, dz] = [o.pos.x - n.pos.x, o.pos.z - n.pos.z]
      const d = Math.hypot(dx, dz)
      if (d > 7 || (Math.sin(n.heading) * dx + Math.cos(n.heading) * dz) / (d || 1) < 0.5) continue
      if (this.m.g.clearView(n.pos, o.pos)) return true
    }
    return false
  }

  private update(dt: number) {
    const { g } = this.m
    const p = g.player
    let rate = 0
    this.by = null
    for (const k of this.guards) {
      const { n } = k
      // Whoever you hold by the neck has other worries.
      if (!n.alive || n.downFor > 0 || n.stunned > 0 || g.gang.isAwake(n)) continue
      const d = n.pos.distanceTo(p.pos)
      const front = Math.cos(Math.atan2(p.pos.x - n.pos.x, p.pos.z - n.pos.z) - n.heading)
      const { shown } = g.combat.stealth
      let r = notice(d, front, p.speed, d < SIGHT && g.clearView(n.pos, p.pos), shown)
      // A friend on the ground says more than a noise.
      if (!r && this.found(n)) r = 0.3
      if (r > rate) {
        rate = r
        this.by = n
      }
      if (r > 0 && this.seen > 0.35) {
        // He stops and stares, which is your cue to slip away.
        n.halt(dt)
        n.face(p.pos.x, p.pos.z, dt * 0.35)
        k.rest = 1.2
      } else if (k.rest > 0) {
        k.rest -= dt
        n.halt(dt)
      } else {
        const [x, z] = k.loop[k.at]
        if (n.moveTo(x, z, 1.25, dt) < 0.8) {
          k.at = (k.at + 1) % k.loop.length
          k.rest = 1.6
        }
      }
    }
    this.seen = Math.min(1, Math.max(0, this.seen + (rate || -0.28) * dt))
    this.peak = Math.max(this.peak, this.seen)
    const shown = Math.round(this.seen * 10)
    this.m.counter('Suspicion', shown, shown ? 10 : 0)
  }
}
