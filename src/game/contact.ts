import * as THREE from 'three'
import type { Vehicle } from '../vehicles'
import type { Game } from './game'
import type { Npc } from './npc'

const BODY = 0.3
/** How far from the hips of someone on the ground you stand. */
const LYING = 0.5
const F = new THREE.Vector3()
/** Where a point lies inside a vehicle's outline, and the shortest way out. */
const OUT = { x: 0, z: 0 }

/** Finds whether a person overlaps a vehicle. Pushes along the side that needs the smallest move. */
function overlap(v: Vehicle, p: THREE.Vector3, pad: number) {
  const dx = p.x - v.position.x
  const dz = p.z - v.position.z
  const { x: w, y: h, z: l } = v.spec.size
  const reach = l / 2 + 1
  if (Math.abs(dx) > reach || Math.abs(dz) > reach) return false
  // Standing on the roof, or on another floor.
  const up = p.y - v.position.y
  if (up > h * 0.55 || up < -1.6) return false
  const s = Math.sin(v.heading)
  const c = Math.cos(v.heading)
  const ahead = dx * s + dz * c
  const side = dx * c - dz * s
  const x = w / 2 + pad - Math.abs(side)
  const z = l / 2 + pad - Math.abs(ahead)
  if (x <= 0 || z <= 0) return false
  if (x < z) {
    const k = side < 0 ? -x : x
    OUT.x = c * k
    OUT.z = -s * k
  } else {
    const k = ahead < 0 ? -z : z
    OUT.x = s * k
    OUT.z = c * k
  }
  return true
}

/** Stops people from passing through each other, animals, and vehicles, and decides who falls over. */
export class Contacts {
  private readonly bumped = new WeakMap<Npc, number>()

  constructor(private readonly g: Game) {}

  update() {
    const { player, crowd } = this.g
    const foot = player.state === 'foot'
    if (foot) {
      this.traffic()
      this.animals()
    }
    const all = crowd.all
    for (let i = 0; i < all.length; i++) {
      const n = all[i]
      if (foot && (n.downFor > 0 || !n.alive)) this.over(n)
      if (n.downFor > 0 || !n.alive || this.g.seats.has(n)) continue
      if (foot) this.meet(n)
      if (n.mood === 'scripted') continue
      if (foot) this.clearView(n)
      this.parked(n)
      crowd.space.part(n)
      for (let j = i + 1; j < all.length; j++) this.jostle(n, all[j])
    }
  }

  /** A vehicle throws you down when it hits you fast enough. */
  private traffic() {
    const { player, fleet, sound, camera } = this.g
    for (const v of fleet.all) {
      const speed = Math.abs(v.speed)
      if (v === player.bailed) continue
      // Reach ahead of the bumper. The hero's own body would stop the vehicle like a post.
      if (speed < 2.6 || !overlap(v, player.pos, BODY + 0.1 + speed * 0.05)) continue
      // The reach is for what lies ahead. A vehicle that passes beside you has missed.
      const beside =
        Math.cos(v.heading) * (player.pos.x - v.position.x) -
        Math.sin(v.heading) * (player.pos.z - v.position.z)
      if (Math.abs(beside) > v.spec.size.x / 2 + BODY) continue
      const way = v.heading + (v.speed < 0 ? Math.PI : 0)
      // Someone running into the side of a passing car only bounces off.
      const front =
        Math.sin(way) * (player.pos.x - v.position.x) +
        Math.cos(way) * (player.pos.z - v.position.z)
      if (front < v.spec.size.z * 0.18) continue
      const [s, c] = [Math.sin(way), Math.cos(way)]
      const side = (player.pos.z - v.position.z) * s - (player.pos.x - v.position.x) * c
      F.set(s, 0.32, c).multiplyScalar(Math.min(900, speed * 62))
      sound.play('crashSmall', { at: player.pos, gain: 0.35 + Math.min(0.5, speed / 30) })
      camera.jolt(Math.min(1, 0.25 + speed * 0.05))
      player.hurt(Math.max(3, (speed - 3) * 4.2), v.position, 'runOver')
      if (player.health > 0)
        player.knock(F, player.vel, {
          car: { speed, out: side < 0 ? -1 : 1, by: v.body.handle }
        })
      return
    }
  }

  /** Cows and camels don't move for you. */
  private animals() {
    const { player, animals } = this.g
    for (const a of animals.all) {
      if (a.radius < 0.25 || a.rein?.kneel) continue
      const dx = player.pos.x - a.position.x
      const dz = player.pos.z - a.position.z
      const min = a.radius + BODY
      const d = Math.hypot(dx, dz)
      if (d > min || d < 0.01 || Math.abs(player.pos.y - a.position.y) > 1.2) continue
      player.push((dx / d) * (min - d), (dz / d) * (min - d))
    }
  }

  /** You shoulder past people when you walk, and knock them over when you sprint. */
  private meet(n: Npc) {
    const { player, sound, time } = this.g
    const dx = n.pos.x - player.pos.x
    const dz = n.pos.z - player.pos.z
    const min = BODY * 2
    const d = Math.hypot(dx, dz)
    if (d > min || d < 0.01 || Math.abs(n.pos.y - player.pos.y) > 1.3) return
    const [ux, uz] = [dx / d, dz / d]
    const gap = min - d
    const closing = player.vel.x * ux + player.vel.z * uz
    // Story characters stand their ground.
    if (n.mood === 'scripted') {
      player.push(-ux * gap, -uz * gap)
      return
    }
    // Someone with a wall behind them cannot give way, so you stop.
    const yields = n.shove(ux * gap * 0.7, uz * gap * 0.7) ? 0.3 : 1
    player.push(-ux * gap * yields, -uz * gap * yields)
    if (closing < 1.2 || time < (this.bumped.get(n) ?? 0)) return
    this.bumped.set(n, time + 2.5)
    if (!this.g.talk.react(n, 'bumped', { stop: 1.6 })) this.g.talk.cry(n, 'gasp')
    if (closing > 5 && !n.person.isChild && n.team !== 'friend') {
      n.fall(F.set(ux, 0.15, uz).multiplyScalar(closing * 24))
      sound.play('punch', { at: n.pos, gain: 0.5 })
      this.g.camera.jolt(0.14)
      player.vel.multiplyScalar(0.45)
    } else n.person.play('hit', { upper: true })
  }

  /** Eases you off someone who lies on the ground, so you stand beside them and not in their chest. */
  private over(n: Npc) {
    const { player } = this.g
    const at = n.person.position
    const dx = player.pos.x - at.x
    const dz = player.pos.z - at.z
    const d = Math.hypot(dx, dz)
    if (d > LYING || d < 0.01 || Math.abs(at.y - player.pos.y) > 0.9) return
    const k = ((LYING - d) * 0.14) / d
    player.push(dx * k, dz * k)
  }

  /** Keeps passers-by from standing in front of the lens. */
  private clearView(n: Npc) {
    const eye = this.g.view.camera.position
    const dx = n.pos.x - eye.x
    const dz = n.pos.z - eye.z
    const d = Math.hypot(dx, dz)
    if (d > 0.9 || d < 0.01 || Math.abs(eye.y - n.pos.y - 1) > 1.4) return
    n.shove((dx / d) * (0.9 - d) * 0.3, (dz / d) * (0.9 - d) * 0.3)
  }

  /** Two people never share a spot. Whoever walks makes room for those who stand. */
  private jostle(a: Npc, b: Npc) {
    const dx = b.pos.x - a.pos.x
    const dz = b.pos.z - a.pos.z
    const min = BODY * 1.7
    if (Math.abs(dx) > min || Math.abs(dz) > min) return
    const d = Math.hypot(dx, dz)
    if (d > min || Math.abs(a.pos.y - b.pos.y) > 1.2) return
    if (b.downFor > 0 || !b.alive || this.g.seats.has(b)) return
    // A child holds the hand of whoever they walk with.
    if (d > 0.4 && (a.mate === b || b.mate === a)) return
    // Exact overlaps have no direction, so pick one.
    const [ux, uz] = d > 0.01 ? [dx / d, dz / d] : [1, 0]
    const gap = (min - d) * 0.6
    const [am, bm] = [a.speed > 0.3, b.speed > 0.3]
    const share = b.mood === 'scripted' || (am && !bm) ? 1 : bm && !am ? 0 : 0.5
    // Two who meet head-on slip past each other to the left instead of leaning on each other.
    const slip = am ? 0.5 : 0
    if (share) a.shove((-ux + uz * slip) * gap * share, (-uz - ux * slip) * gap * share)
    if (share < 1)
      b.shove((ux - uz * slip) * gap * (1 - share), (uz + ux * slip) * gap * (1 - share))
  }

  /** Walks people round parked and slow vehicles. Fast ones knock them down instead. */
  private parked(n: Npc) {
    for (const v of this.g.fleet.all) {
      if (Math.abs(v.speed) > 2.2 || !overlap(v, n.pos, 0.12)) continue
      n.shove(OUT.x * 0.5, OUT.z * 0.5)
      return
    }
  }
}
