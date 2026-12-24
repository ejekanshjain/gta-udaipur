import * as THREE from 'three'
import { COVER } from '../../world/data'
import type { Game } from '../game'
import type { Npc } from '../npc'
import { store } from '../store'

const V = new THREE.Vector3()
const BUSHES = new Set<number>([COVER.park, COVER.farm, COVER.forest, COVER.scrub])

/** What gives you away: noise, light, and being in someone's line of sight. */
export class Stealth {
  /** Toggled with the crouch button on foot. */
  sneaking = false
  /** Knees bent, by choice or behind a low wall. */
  low = false
  /** 0 is invisible and 1 is in plain sight, for people 10 m away. */
  shown = 1
  private noiseAt = -9
  private noiseReach = 0
  private readonly noiseFrom = new THREE.Vector3()

  constructor(private readonly g: Game) {}

  /** Tells people within reach metres where a sound came from. */
  noise(at: THREE.Vector3, reach: number) {
    this.noiseAt = this.g.time
    this.noiseReach = reach * this.g.economy.hush
    this.noiseFrom.copy(at)
  }

  /** Whether someone heard the last noise, up to 1.5 s ago. */
  hears(n: Npc) {
    return this.g.time - this.noiseAt < 1.5 && n.pos.distanceTo(this.noiseFrom) < this.noiseReach
  }

  update(dt: number) {
    const { player, input, night, world } = this.g
    if (player.state !== 'foot') this.sneaking = false
    else if (input.hit('crouch') && !player.frozen) this.sneaking = !this.sneaking
    else if (this.sneaking && player.speed > 4.4) this.sneaking = false
    const { cover, melee } = this.g.combat
    this.low =
      ((this.sneaking && !melee.choking) || cover.crouched) && !player.person.playing('roll')
    let see = 1 - night * 0.45
    if (this.sneaking) see *= 0.55
    if (cover.blind) see *= 0.5
    // Parks and scrub hide someone who keeps low.
    if (this.sneaking && BUSHES.has(world.coverAt(player.pos.x, player.pos.z)) && !player.onRoad)
      see *= 0.6
    if (player.speed > 3) see *= 1.25
    this.publish()
    this.shown += (Math.min(1, see) - this.shown) * Math.min(1, dt * 4)
  }

  /** Sends the sight cones of nearby enemies and police to the minimap while you sneak. */
  private publish() {
    if (this.g.time < this.showAt) return
    this.showAt = this.g.time + 0.12
    if (!this.sneaking) {
      if (store.state.watchers.length) store.set({ watchers: [] })
      return
    }
    const { player, crowd } = this.g
    store.set({
      watchers: crowd.all
        .filter(
          n =>
            (n.team === 'police' || n.team === 'gang') &&
            n.alive &&
            n.downFor === 0 &&
            n.pos.distanceTo(player.pos) < 70
        )
        .map(n => ({
          x: n.pos.x,
          z: n.pos.z,
          heading: n.heading,
          reach: this.reach,
          seen: this.seenBy(n)
        }))
    })
  }
  private showAt = 0

  /** How far away someone who isn't looking for you would notice you. */
  get reach() {
    return 26 * this.shown
  }

  /** Whether someone sees the hero now: in front of them, close enough for the light, and nothing between. */
  seenBy(n: Npc) {
    const { player } = this.g
    V.copy(player.pos).sub(n.pos)
    const d = Math.hypot(V.x, V.z)
    if (d > this.reach || !n.alive || n.downFor > 0) return false
    const a = Math.atan2(V.x, V.z) - n.heading
    const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
    // Straight ahead sees furthest. Behind, they only notice someone who runs.
    if (off > 1.05 && !(d < 3 && player.speed > 2.5)) return false
    if (off > 0.6 && d > this.reach * 0.6) return false
    return this.g.clearView(n.pos, player.pos)
  }

  /** Someone who has no idea you are behind them. */
  unaware(n: Npc) {
    if (n.mood === 'hunt' || n.mood === 'flee' || this.g.gang.isAwake(n) || n.stunned > 0)
      return false
    const { player } = this.g
    const a = Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z) - n.heading
    return Math.cos(a) < -0.25
  }
}
