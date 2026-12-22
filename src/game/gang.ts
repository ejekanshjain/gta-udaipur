import * as THREE from 'three'
import type { Game } from './game'
import type { Npc } from './npc'
import type { WeaponId } from './store'

interface Fighter {
  weapon: WeaponId
  awake: boolean
  fireAt: number
  /** Side to circle towards while shooting. */
  drift: number
  driftAt: number
}

const P = new THREE.Vector3()

/** Mission enemies: they notice you, close in with sticks, or shoot from a distance and shift about. */
export class Gang {
  private readonly all = new Map<Npc, Fighter>()

  constructor(private readonly g: Game) {}

  add(n: Npc, weapon: WeaponId) {
    this.all.set(n, {
      weapon,
      awake: false,
      fireAt: 0,
      drift: Math.random() < 0.5 ? 1 : -1,
      driftAt: 0
    })
    n.onHurt = () => {
      // Hurting one alerts everyone near.
      for (const [m] of this.all) if (m.pos.distanceTo(n.pos) < 30) this.wake(m)
    }
  }

  wake(n: Npc) {
    const f = this.all.get(n)
    if (!f || f.awake || !n.alive) return
    f.awake = true
    f.fireAt = this.g.time + 0.6 + Math.random() * 0.8
    n.person.stop()
    n.mood = 'hunt'
  }

  isAwake(n: Npc) {
    return !!this.all.get(n)?.awake
  }

  remove(n: Npc) {
    this.all.delete(n)
  }

  update(dt: number) {
    const { player, time, combat, crowd } = this.g
    for (const [n, f] of this.all) {
      if (n.gone) {
        this.all.delete(n)
        continue
      }
      if (!f.awake || !n.alive || n.downFor > 0 || this.g.seats.has(n)) continue
      const d = n.pos.distanceTo(player.pos)
      if (player.state === 'dead') {
        n.halt(dt)
        continue
      }
      if (n.armed) {
        const clear = d < 48 && this.g.clearView(n.pos, player.pos)
        if (!clear || d > 34) {
          n.person.stop('aim')
          n.moveTo(player.pos.x, player.pos.z, 4.6, dt)
          continue
        }
        if (!n.person.playing('aim')) n.person.play('aim', { loop: true, upper: true })
        n.person.lookAt(P.copy(player.pos).setY(player.pos.y + 1.2))
        if (time > f.driftAt) {
          f.driftAt = time + 1.4 + Math.random() * 2.4
          f.drift = Math.random() < 0.35 ? 0 : -f.drift || 1
        }
        n.face(player.pos.x, player.pos.z, dt)
        n.halt(dt)
        if (f.drift) {
          const x = n.pos.x + Math.cos(n.heading) * f.drift * 1.5 * dt
          const z = n.pos.z - Math.sin(n.heading) * f.drift * 1.5 * dt
          if (
            !this.g.solidAt(
              x + Math.cos(n.heading) * f.drift * 0.5,
              z - Math.sin(n.heading) * f.drift * 0.5,
              n.pos.y
            )
          ) {
            n.pos.x = x
            n.pos.z = z
            n.speed = 1.2
          }
        }
        if (time > f.fireAt) {
          f.fireAt =
            time +
            (f.weapon === 'smg' ? 0.16 : 0.75) +
            Math.random() * (Math.random() < 0.2 ? 1.8 : 0.5)
          combat.npcShoot(n, 0.42, f.weapon)
        }
      } else if (d > 1.45) n.moveTo(player.pos.x, player.pos.z, d > 5 ? 5.1 : 2.6, dt)
      else {
        n.halt(dt)
        n.face(player.pos.x, player.pos.z, dt)
        if (f.weapon === 'lathi') crowd.swing(n, 11, 'swing')
        else crowd.swing(n, 7, Math.random() < 0.25 ? 'kick' : undefined)
      }
    }
  }
}
