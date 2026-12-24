import type * as THREE from 'three'
import { COVER } from '../world/data'
import type { Game } from './game'
import type { Npc } from './npc'
import { store } from './store'

/** Seconds a witness needs to get their phone out and through to the control room. */
const CALL = 7.5
const REACH = 38

/** A bystander who saw a small crime and phones the police, unless someone stops them. */
export class Witness {
  private n: Npc | null = null
  private left = 0
  private report: (() => void) | null = null

  constructor(private readonly g: Game) {}

  /** Where the caller stands, for the map. */
  get at() {
    return this.n?.pos ?? null
  }

  /** Finds someone who saw it and starts their call. Returns false when nobody did. done runs if they get through. */
  look(at: THREE.Vector3, victim: THREE.Vector3 | null, done: () => void) {
    const { crowd, clearView, seats, player } = this.g
    let best: Npc | null = null
    let near = REACH
    for (const n of crowd.all) {
      if (!n.alive || n.downFor > 0 || n.person.isChild || n.team !== 'civilian') continue
      if (n.mood === 'scripted' || n.mood === 'hunt' || seats.has(n)) continue
      const d = n.pos.distanceTo(at)
      // The victim has other worries, and someone right beside you is easy to miss.
      if (d >= near || (victim && n.pos.distanceTo(victim) < 0.5)) continue
      if (!clearView.call(this.g, n.pos, player.pos)) continue
      near = d
      best = n
    }
    if (!best) return false
    // A second crime during the call only makes the caller hurry.
    if (this.n) {
      this.left = Math.min(this.left, 2.5)
      const first = this.report
      this.report = () => {
        first?.()
        done()
      }
      return true
    }
    this.n = best
    this.left = CALL
    this.report = done
    // Phone lines are poor out in the hills.
    const { x, z } = best.pos
    if (this.g.world.coverAt(x, z) === COVER.forest) this.left *= 1.5
    this.g.notify(
      'Someone Is Calling the Police',
      'Stop them or get away before they finish.',
      'bad'
    )
    return true
  }

  update(dt: number) {
    const { n, g } = this
    if (!n) return
    if (!n.alive || n.gone || n.downFor > 0) {
      this.stop()
      g.notify('Call Cut Off', 'The police never heard about it.', 'good')
      return
    }
    const threat = n.pos.distanceTo(g.player.pos)
    // A weapon in their face makes anyone put the phone away.
    if (g.player.aiming && threat < 9 && g.combat.current !== 'fists') {
      n.setMood('cower')
      n.person.play('cower', { loop: true })
      this.stop()
      g.notify('Call Cut Off', 'The police never heard about it.', 'good')
      return
    }
    if (n.mood === 'flee' || n.mood === 'cower') {
      // They get away from you first and phone from there.
      if (threat < 11) return
      n.mood = 'calm'
      n.person.stop('cower')
    }
    n.halt(dt)
    n.face(g.player.pos.x, g.player.pos.z, dt)
    if (!n.person.playing('phone')) {
      this.g.talk.react(n, 'police')
      n.person.play('phone', { loop: true, upper: true })
    }
    this.left -= dt
    if (this.left > 0) return
    const done = this.report
    this.stop()
    done?.()
  }

  stop() {
    this.n?.person.stop('phone')
    this.n = null
    this.report = null
  }

  /** Share of the call that is done, for the interface. */
  get progress() {
    return this.n && store.state.screen === 'play' ? 1 - this.left / CALL : 0
  }
}
