import * as THREE from 'three'
import { Vehicle } from '../vehicles'
import { BARS } from './bars'
import type { Game } from './game'
import type { Npc } from './npc'
import { store } from './store'

/** Anyone or anything with a health bar over it while you fight. */
export interface Foe {
  readonly pos: THREE.Vector3
  health: number
  /** Health when unhurt. */
  full: number
  /** Metres from pos to the bar. */
  tall: number
}

/** Seconds a bar stays after the last hit, and after you stop aiming at someone. */
const AFTER_HIT = 4
const AFTER_AIM = 0.6
const FADE = 0.5
const REACH = 60
const AT = new THREE.Vector3()

/** Shows small health bars over whoever you hit or aim at. */
export class Foes {
  private lookAt = 0
  private seeAt = 0

  constructor(private readonly g: Game) {}

  /** Call when the player hurts a person, vehicle, or animal. */
  hit(t: Foe | Vehicle) {
    // Someone you ran over is no opponent, so a drive through a crowd leaves no trail of bars.
    if (this.g.player.inVehicle && !this.g.player.aiming) return
    this.show(t, AFTER_HIT)
  }

  private show(t: Foe | Vehicle, seconds: number) {
    if (!store.state.settings.foeBars || t === this.g.player.vehicle) return
    const until = this.g.time + seconds
    let slot = BARS[0]
    for (const b of BARS) {
      if (b.on === t) {
        b.until = Math.max(b.until, until)
        return
      }
      if (b.until < slot.until) slot = b
    }
    slot.on = t
    slot.until = until
    slot.alpha = 0
    slot.open = true
    slot.up = 0
  }

  update(dt: number) {
    const { g } = this
    if (g.player.aiming && g.time > this.lookAt) {
      this.lookAt = g.time + 0.1
      const n = this.aimedAt()
      if (n) this.show(n, AFTER_AIM)
    }
    const { camera } = g.view
    // Nobody's bar shows through a wall. A few looks a second are enough to tell.
    const look = g.time > this.seeAt
    if (look) this.seeAt = g.time + 0.2
    for (const b of BARS) {
      if (!b.on) continue
      const t = b.on as Foe | Vehicle
      const left = b.until - g.time
      if (left <= 0) {
        b.on = null
        b.alpha = 0
        b.until = 0
        continue
      }
      const car = t instanceof Vehicle
      const at = car ? t.position : t.pos
      // Over someone who lies on the ground the bar comes down to them, instead of hanging where their head was.
      const flat = !car && 'downFor' in t && ((t as Npc).downFor > 0 || !(t as Npc).alive)
      const up = car ? t.spec.size.y + 0.35 : flat ? 0.75 : t.tall
      b.up = b.up ? b.up + (up - b.up) * Math.min(1, dt * 7) : up
      AT.set(at.x, at.y + b.up, at.z)
      b.far = AT.distanceTo(camera.position)
      AT.project(camera)
      b.x = AT.x * 0.5 + 0.5
      b.y = 0.5 - AT.y * 0.5
      b.value = Math.max(0, car ? t.health : t.health / t.full)
      // A finished fight needs only a short look at the empty bar.
      if (b.value <= 0) b.until = Math.min(b.until, g.time + 1.2)
      if (look) b.open = this.g.clearView(this.g.player.pos, at as THREE.Vector3)
      const seen = b.open && AT.z < 1 && b.far < REACH ? Math.min(1, left / FADE) : 0
      b.alpha += (seen - b.alpha) * Math.min(1, dt * 14)
    }
  }

  /** The person closest to the crosshair, if you can see them. */
  private aimedAt() {
    const { g } = this
    let best: Npc | null = null
    let score = 0.6
    for (const n of g.crowd.all) {
      if (!n.alive || n.team === 'friend') continue
      n.full = Math.max(n.full, n.health)
      AT.copy(n.pos)
      AT.y += 1.1
      const d = AT.distanceTo(g.view.camera.position)
      if (d > REACH) continue
      AT.project(g.view.camera)
      // Someone who walks past the camera is not the one you aim at.
      if (AT.z > 1 || Math.abs(AT.x) > 0.3 || Math.abs(AT.y) > 0.35) continue
      // How far the crosshair is from the body, in metres.
      const off = Math.hypot(AT.x * g.view.camera.aspect, AT.y * 0.6) * d * 0.45
      if (off < score) {
        score = off
        best = n
      }
    }
    return best && g.clearView(g.player.pos, best.pos) ? best : null
  }
}
