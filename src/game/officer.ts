import * as THREE from 'three'
import type { Game } from './game'
import type { Npc } from './npc'

const V = new THREE.Vector3()
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** What an officer knows when they decide what to do. */
export interface Orders {
  stars: number
  /** Whether any officer sees the player now. */
  seen: boolean
  /** Where to look: the player, or the last place anyone saw them. */
  goal: THREE.Vector3
  /** Place in the ring around the player, and how many share it. */
  slot: number
  of: number
  /** Officers may shoot. */
  lethal: boolean
}

/** One officer on foot: surrounds, warns, strikes, arrests, or fights from a distance. */
export class Officer {
  private fireAt = 0
  private burst = 0
  private moveAt = 0
  private readonly spot = new THREE.Vector3()
  private relocating = false
  /** Seconds of sprinting left. Someone who ran out jogs until most of it is back. */
  private winded = false
  private breath = 2.5 + Math.random() * 3
  private wander = Math.random() * 6.28

  constructor(
    private readonly g: Game,
    readonly n: Npc
  ) {}

  get up() {
    const { n } = this
    // One who still climbs out of the jeep has no hands free.
    return n.alive && !n.gone && n.downFor === 0 && n.stunned <= 0 && !n.act
  }

  /** Distance to the player. */
  get far() {
    return this.n.pos.distanceTo(this.g.player.pos)
  }

  update(o: Orders, dt: number) {
    if (!this.up) return
    const { g, n } = this
    const { player } = g
    if (!o.seen) {
      this.search(o.goal, dt)
      return
    }
    const clear = g.clearView(n.pos, player.pos)
    if (o.lethal && n.armed) this.shootout(o, clear, dt)
    else this.close(o, dt)
  }

  /** Whoever carries a minigun walks. */
  private get pace() {
    return this.g.combat.weaponOf(this.n.person) === 'minigun' ? 0.42 : 1
  }

  private aim(on: boolean) {
    const { person } = this.n
    if (on && !person.playing('aim')) person.play('aim', { loop: true, upper: true })
    else if (!on && person.playing('aim')) person.stop('aim')
  }

  /** Runs to where the player was last seen, then fans out and looks around. */
  private search(goal: THREE.Vector3, dt: number) {
    const { n, g } = this
    this.aim(false)
    n.person.guard = false
    if (n.pos.distanceTo(goal) > 26) {
      n.moveTo(goal.x, goal.z, 5.2, dt)
      return
    }
    if (g.time > this.moveAt || n.pos.distanceTo(this.spot) < 1) {
      this.moveAt = g.time + 4 + Math.random() * 3
      this.wander += 1.4 + Math.random() * 1.6
      const r = 7 + Math.random() * 16
      this.spot.set(goal.x + Math.sin(this.wander) * r, goal.y, goal.z + Math.cos(this.wander) * r)
      if (g.solidAt(this.spot.x, this.spot.z, n.pos.y)) this.moveAt = g.time + 0.3
    }
    n.moveTo(this.spot.x, this.spot.z, 2.4, dt)
    // Glances from side to side while searching.
    const a = n.heading + Math.sin(g.time * 1.3 + this.wander) * 1.1
    n.person.lookAt(V.set(n.pos.x + Math.sin(a) * 5, n.pos.y + 1.5, n.pos.z + Math.cos(a) * 5))
  }

  /** Low heat: come in from all sides, order the player to stop, and use the lathi if they don't. */
  private close(o: Orders, dt: number) {
    const { g, n } = this
    const { player } = g
    this.aim(false)
    n.person.lookAt(V.copy(player.pos).setY(player.pos.y + 1.5))
    const d = this.far
    const inside = player.inVehicle
    const ring = inside ? (player.vehicle?.spec.size.x ?? 2) / 2 + 1 : 1.25
    // Each officer takes a different side, and only three come within reach.
    const front = o.slot < 3
    const angle = (o.slot / Math.max(1, Math.min(3, o.of))) * Math.PI * 2 + n.person.seed
    const r = front ? ring : 4.2
    const [x, z] =
      d > 7
        ? [player.pos.x, player.pos.z]
        : [player.pos.x + Math.sin(angle) * r, player.pos.z + Math.cos(angle) * r]
    const left = Math.hypot(n.pos.x - x, n.pos.z - z)
    n.person.guard = d < 6 && !this.g.police.arresting
    // Officers keep pace with a runner. Each one can sprint for a while and then needs to catch their breath.
    const run = inside ? 0 : player.speed
    // Someone who stands still at one star gives nobody a reason to run.
    const calm = o.stars < 2 && run < 0.8 && d < 14
    const hurry = !calm && (d > 6 || run > 2.5)
    const pace = hurry ? (this.winded ? 3.9 : 6.6) : calm ? 2 : 3.2
    // The second wind comes slowly, so a runner who paces their own breath pulls away.
    this.breath = Math.min(4, this.breath + (hurry && !this.winded ? -dt : dt * 0.45))
    if (this.breath < 0) this.winded = true
    else if (this.breath > 3.4) this.winded = false
    if (left > 0.45 && !(front && d < ring + 0.35)) n.moveTo(x, z, pace, dt)
    else {
      n.halt(dt)
      n.face(player.pos.x, player.pos.z, dt)
    }
    if (front && !inside && d < 1.75 && run > 2.5) g.police.grab(this)
    if (front && !inside && d < 1.9 && !this.g.police.arresting && this.g.police.patience <= 0)
      g.police.lathi(this)
  }

  /** High heat: fire in bursts from a distance, then run to a new angle. */
  private shootout(o: Orders, clear: boolean, dt: number) {
    const { g, n } = this
    const { player, time } = g
    const d = this.far
    n.person.guard = false
    if (this.relocating) {
      const left = n.moveTo(this.spot.x, this.spot.z, 4.6 * this.pace, dt)
      if (left < 0.7 || time > this.moveAt) {
        this.relocating = false
        this.moveAt = time + 2.2 + Math.random() * 2
        this.fireAt = Math.max(this.fireAt, time + 0.35)
      }
      return
    }
    if (!clear || d > 30) {
      this.aim(false)
      n.person.lookAt(null)
      n.moveTo(o.goal.x, o.goal.z, 5.6 * this.pace, dt)
      return
    }
    n.halt(dt)
    n.face(player.pos.x, player.pos.z, dt)
    n.person.lookAt(V.copy(player.pos).setY(player.pos.y + 1.2))
    this.aim(true)
    if (time > this.fireAt) {
      const heavy = o.stars >= 4
      if (this.burst <= 0)
        this.burst = heavy ? 4 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 2)
      this.burst--
      this.fireAt = time + (this.burst > 0 ? (heavy ? 0.11 : 0.38) : 0.9 + Math.random() * 1.1)
      g.combat.npcShoot(n, Math.min(0.9, 0.3 + o.stars * 0.09))
    }
    // Shift round the player so nobody stands still for long.
    if (this.pace < 1) this.moveAt = Math.max(this.moveAt, this.fireAt + 0.5)
    if (time > this.moveAt || d < 5) {
      this.aim(false)
      this.relocating = true
      this.moveAt = time + 2.6
      const now = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z)
      const turn = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.5)
      const r = THREE.MathUtils.clamp(d, 9, 19)
      this.spot.set(
        player.pos.x + Math.sin(wrap(now + turn)) * r,
        n.pos.y,
        player.pos.z + Math.cos(wrap(now + turn)) * r
      )
      if (g.solidAt(this.spot.x, this.spot.z, n.pos.y)) this.relocating = false
    }
  }

  /** Runs for a vehicle door. Returns true once there. */
  board(x: number, z: number, dt: number) {
    const { n } = this
    this.aim(false)
    n.person.guard = false
    n.person.lookAt(null)
    return n.moveTo(x, z, 5.6, dt) < 0.9
  }
}
