import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { SoundId } from '../../audio'
import type { Person } from '../../people'
import type { Vehicle } from '../../vehicles'
import { COVER, ROAD } from '../../world/data'
import { onLandmark } from '../../world/landmarks/clear'
import type { Game } from '../game'
import type { Npc } from '../npc'
import { GROUP } from '../physics'
import { store } from '../store'
import type { Blasts } from './blasts'
import { drop, falloff, ZONE_DAMAGE, type Zone, zoneAt } from './data'
import type { ShotFx, Surface } from './fx'

const D = new THREE.Vector3()
const O = new THREE.Vector3()
const E = new THREE.Vector3()
const N = new THREE.Vector3()
const F = new THREE.Vector3()
const SIDE = new THREE.Vector3()
const LOCAL = new THREE.Vector3()
const Q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

export interface Shot {
  damage: number
  range: number
  far: number
  /** Metres a second, for drop. 0 flies flat. */
  speed: number
  spread: number
  by: 'player' | Npc | null
  /** Rounds from the cheat menu. */
  load?: 'blast' | 'fire' | null
  /** Draws no streak, as for most pellets. */
  quiet?: boolean
  /** One of a stream from a minigun: flying streaks and heavier dust. */
  stream?: boolean
}

/** Traces bullets through people, glass, and light props, and decides what each one does where it lands. */
export class Ballistics {
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })
  private ricochetAt = 0
  /** Zone, side offset, and height of the last person a ray met. */
  private zone: Zone = 'chest'

  constructor(
    private readonly g: Game,
    private readonly fx: ShotFx,
    private readonly blasts: Blasts
  ) {}

  /** Fires one round. visual is where the streak starts, usually the muzzle. */
  fire(from: THREE.Vector3, dir: THREE.Vector3, s: Shot, visual: THREE.Vector3) {
    const a = Math.random() * Math.PI * 2
    const r = Math.sqrt(Math.random()) * s.spread
    SIDE.crossVectors(dir, UP).normalize()
    D.copy(dir)
      .addScaledVector(SIDE, Math.cos(a) * r)
      .addScaledVector(UP, Math.sin(a) * r)
      .normalize()
    O.copy(from)
    let damage = s.damage
    let gone = 0
    // Glass, bodies, and light props slow a bullet. Walls and sheet metal stop it.
    for (let pass = 0; pass < 4 && damage > 3; pass++) {
      const left = s.range - gone
      if (left <= 0.1) break
      const { keep, dist } = this.step(damage, left, gone, s, pass)
      gone += dist
      if (pass === 0 && s.stream) {
        this.fx.dart(visual, E)
        // The round between two shots passes close by.
        F.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
        this.fx.dart(visual, F.multiplyScalar(dist * s.spread * 2).add(E), 0.02)
      } else if (pass === 0 && !s.quiet) this.fx.trace(visual, E)
      if (!keep) break
      damage *= keep
      O.copy(E).addScaledVector(D, 0.12)
    }
  }

  private cast(reach: number, own: RAPIER.RigidBody | undefined) {
    const { ray } = this
    ray.origin.x = O.x
    ray.origin.y = O.y
    ray.origin.z = O.z
    ray.dir.x = D.x
    ray.dir.y = D.y
    ray.dir.z = D.z
    return this.g.physics.world.castRayAndGetNormal(
      ray,
      reach,
      true,
      undefined,
      GROUP.rayShot,
      undefined,
      own
    )
  }

  /** Metres to the first solid thing along a line. */
  reach(from: THREE.Vector3, dir: THREE.Vector3, most: number) {
    O.copy(from)
    D.copy(dir)
    const { player } = this.g
    return this.cast(most, (player.vehicle ?? player.carried?.by)?.body)?.timeOfImpact ?? most
  }

  /** Follows the bullet to the next thing it meets. keep is the share of its force that goes on. */
  private step(damage: number, reach: number, gone: number, s: Shot, pass: number) {
    const { g, fx } = this
    const { by } = s
    const mine = by === 'player'
    const own = mine ? (g.player.vehicle ?? g.player.carried?.by)?.body : undefined
    let hit = this.cast(reach, own)
    if (pass === 0 && s.speed && hit && hit.timeOfImpact > 60) {
      D.y -= drop(s.speed, hit.timeOfImpact) / hit.timeOfImpact
      D.normalize()
      hit = this.cast(reach, own)
    }
    let dist = hit ? hit.timeOfImpact : reach
    let person: Npc | null = null
    for (const n of g.crowd.all) {
      if (n === by || n.person.isChild || n.gone) continue
      if (!n.alive && n.downFor > 6) continue
      const t =
        n.downFor > 0 ? capsule(O, D, n.pos, 0.5, 0.42) : capsule(O, D, n.pos, tall(n.person), 0.26)
      if (t !== null && t < dist && !g.seats.has(n)) {
        dist = t
        person = n
        this.zone =
          n.downFor > 0
            ? 'gut'
            : zoneAt(
                (O.y + D.y * t - n.pos.y) / tall(n.person),
                offLine(O, D, n.pos) / n.person.height
              )
      }
    }
    const power = damage * falloff(s, gone + dist)
    if (!mine && g.player.state !== 'dead' && !g.player.inVehicle) {
      // A rider sits above the feet of the animal.
      const feet =
        g.player.state === 'riding'
          ? LOCAL.copy(g.player.person.root.position).setY(g.player.person.root.position.y - 0.5)
          : g.player.pos
      const t = capsule(O, D, feet, tall(g.player.person), 0.26)
      if (t !== null && t < dist) {
        g.player.hurt(power, by instanceof Object ? by.pos : O, this.gunOf(by))
        g.sound.play('bulletFlesh', { at: g.player.pos })
        E.copy(O).addScaledVector(D, t)
        return { keep: 0, dist: t }
      }
    }
    if (!mine) this.whizz(dist)
    const beast = g.fauna.aim(O, D, dist, mine ? g.riding.beast : null)
    if (beast) {
      dist = g.fauna.target.t
      E.copy(O).addScaledVector(D, dist)
      fx.impact('flesh', E, N.copy(D).negate(), 1)
      g.fauna.hurt(beast, power, D, g.fauna.target.zone, mine ? 'player' : 'other')
      if (mine) store.set({ hit: { id: performance.now(), kill: beast.dead } })
      this.effect(s)
      return { keep: 0.3, dist }
    }
    E.copy(O).addScaledVector(D, dist)
    const wet = this.water(dist)
    if (wet !== null) {
      E.copy(O).addScaledVector(D, wet)
      fx.impact('water', E, UP, 1)
      this.effect(s)
      return { keep: 0, dist: wet }
    }
    if (person) {
      this.wound(person, power, s)
      this.effect(s)
      return { keep: 0.45, dist }
    }
    if (!hit) return { keep: 0, dist }
    N.set(hit.normal.x, hit.normal.y, hit.normal.z)
    if (N.dot(D) > 0) N.negate()
    const v = g.fleet.fromCollider(hit.collider.handle)
    if (v) {
      const keep = this.vehicle(v, power, s)
      this.effect(s)
      return { keep, dist }
    }
    const body = hit.collider.parent()
    if (body?.isDynamic() && g.debris.shove(body, D, E, Math.min(3, power * 0.08))) {
      fx.impact('wood', E, N, 0.7)
      this.thud('bulletWood')
      this.effect(s)
      return { keep: 0.6, dist }
    }
    const kind = this.surface(E, N)
    fx.impact(kind, E, N, damage > 50 || s.stream ? 1.4 : 1)
    if (kind !== 'earth' && Math.random() < 0.2) this.thud('ricochet')
    else
      this.thud(kind === 'earth' ? 'bulletEarth' : kind === 'metal' ? 'bulletMetal' : 'bulletStone')
    this.effect(s)
    return { keep: 0, dist }
  }

  /** Cheat rounds burst or burn where they land. */
  private effect(s: Shot) {
    if (s.load === 'blast') this.blasts.explode(E, 2.6, 0.5, 'player')
    else if (s.load === 'fire') this.blasts.fires.light(E.x, E.y, E.z, 0.7, 5)
  }

  /** Distance along the ray to a lake surface before anything solid, or null. */
  private water(reach: number) {
    const w = this.g.world
    if (w.shoreAt(E.x, E.z) >= 0 || D.y >= -0.001) return null
    const t = (w.waterLevel(E.x, E.z) - O.y) / D.y
    return t > 0 && t < reach && w.shoreAt(O.x + D.x * t, O.z + D.z * t) < 0 ? t : null
  }

  /** What the ground or a wall is made of at a point. */
  surface(at: THREE.Vector3, n: THREE.Vector3): Surface {
    const w = this.g.world
    if (onLandmark(at.x, at.z)) return 'stone'
    if (n.y < 0.6) return 'plaster'
    const r = w.nearestRoad(at.x, at.z, 12, e => w.edgeClass[e] <= ROAD.service)
    if (r && r.d < w.edgeWidth[r.edge] / 2) return 'asphalt'
    const c = w.coverAt(at.x, at.z)
    return c === COVER.urban || c === COVER.paved ? 'stone' : 'earth'
  }

  private wound(n: Npc, power: number, s: Shot) {
    const { g } = this
    const { zone } = this
    const mine = s.by === 'player'
    const friend = n.team === 'friend' && mine
    const amount = friend ? 0 : power * ZONE_DAMAGE[zone]
    this.fx.impact('flesh', E, N.copy(D).negate(), 1)
    this.thud('bulletFlesh')
    const armed = n.armed
    n.hurt(
      amount,
      mine ? 'player' : 'other',
      F.copy(D).multiplyScalar(Math.min(155, 60 + amount)),
      zone === 'head' ? 'head' : 'spine'
    )
    if (n.alive && n.downFor === 0 && !friend) {
      // A leg wound can drop them. An arm wound can cost them the gun.
      if (zone === 'leg' && Math.random() < 0.3) n.fall(F.copy(D).multiplyScalar(45))
      else if (zone === 'arm' && armed && Math.random() < 0.3) g.combat.disarm(n)
    }
    if (!mine) return
    store.set({ hit: { id: performance.now(), kill: !n.alive } })
    if (friend) return
    g.police.crime(n.team === 'police' ? 'hitCop' : n.alive ? 'assault' : 'murder', n.pos)
  }

  /** Glass, tyres, fuel, and bodywork. Returns how much of the bullet goes on through. */
  private vehicle(v: Vehicle, power: number, s: Shot) {
    const { g, fx } = this
    if (v.wrecked) {
      fx.impact('metal', E, N, 1, v)
      return 0
    }
    if (v.puncture(E)) {
      g.sound.play('tyreBurst', { at: E, gain: 0.55 })
      fx.impact('earth', E, N, 0.4, v)
      return 0
    }
    LOCAL.copy(E).sub(v.position).applyQuaternion(Q.copy(v.quaternion).invert())
    const pane = v.paneAt(LOCAL)
    if (pane) {
      if (!(v.panes & pane)) {
        // The first hit stars the glass. The next ones bring it down.
        fx.impact('glass', E, N, 1, v)
        g.sound.play('glass', { at: E, gain: 0.55 })
        if (Math.random() < 0.55 || power > 40) this.smash(v, pane)
      }
      this.occupant(v, power * 0.8, s)
      return 0.75
    }
    const hard = v.spec.class === 'heavy' ? 760 : 420
    const near = LOCAL.z < -v.spec.size.z * 0.28 && LOCAL.y < v.spec.size.y * 0.6
    v.damage(power / hard, E)
    if (s.by === 'player') g.foes.hit(v)
    // A round through the tank starts a leak that catches fire.
    if (near && v.spec.class !== 'boat' && Math.random() < power / 420) v.burning = true
    if (v === g.player.vehicle && s.by !== 'player' && Math.random() < 0.6)
      g.player.hurt(power * 0.3, s.by instanceof Object ? s.by.pos : O, this.gunOf(s.by))
    else if (v.spec.class === 'bike') this.occupant(v, power * 0.5, s)
    fx.impact('metal', E, N, 1, v)
    this.thud('bulletMetal')
    return 0
  }

  /** A bullet that misses you by less than two metres cracks as it goes by. */
  private whizz(dist: number) {
    const { g } = this
    if (g.time < this.whizzAt) return
    const p = g.view.camera.position
    const t = (p.x - O.x) * D.x + (p.y - O.y) * D.y + (p.z - O.z) * D.z
    if (t < 6 || t > dist) return
    SIDE.copy(O).addScaledVector(D, t)
    if (SIDE.distanceToSquared(p) > 4) return
    this.whizzAt = g.time + 0.15
    g.sound.play('bulletBy', { at: SIDE })
  }
  private whizzAt = 0

  /** What a bullet hits. A burst makes one sound every few rounds. */
  private thud(id: SoundId) {
    const { g } = this
    if (g.time < this.ricochetAt) return
    this.ricochetAt = g.time + 0.09
    g.sound.play(id, { at: E, gain: 0.6 })
  }

  /** Drops one window out of its frame. */
  smash(v: Vehicle, pane: number) {
    if ((v.panes & pane) === pane) return
    v.panes |= pane
    this.fx.wipe(v)
    this.g.sound.play(pane & 1 ? 'windscreen' : 'glass', { at: v.position })
    const { size } = v.spec
    const front = pane & 1 ? 0.24 : pane & 2 ? -0.4 : 0
    const side = pane & 20 ? 0.45 : pane & 40 ? -0.45 : 0
    LOCAL.set(side * size.x, size.y * 0.7, front * size.z)
      .applyQuaternion(v.quaternion)
      .add(v.position)
    const e = this.g.fleet.effects
    for (let i = 0; i < 9; i++)
      e.puff(
        'spray',
        LOCAL.x + (Math.random() - 0.5) * 0.7,
        LOCAL.y,
        LOCAL.z + (Math.random() - 0.5) * 0.7,
        0.05,
        0,
        0.6,
        0,
        1.6
      )
  }

  /** Who fired at the player. Shots without a name come from police boats and helicopters while you are wanted. */
  private gunOf(by: Shot['by']) {
    return (by instanceof Object ? by.team === 'police' : this.g.police.stars > 0)
      ? 'police'
      : 'shot'
  }

  /** Someone inside is in the line of fire. */
  private occupant(v: Vehicle, power: number, s: Shot) {
    const { g } = this
    if (v === g.player.vehicle) {
      if (s.by !== 'player')
        g.player.hurt(power * 0.55, s.by instanceof Object ? s.by.pos : O, this.gunOf(s.by))
      return
    }
    for (const [n, seat] of g.seats)
      if (seat.v === v && n.alive && n.team !== 'friend' && Math.random() < 0.6) {
        n.health -= power
        if (n.health <= 0) {
          g.unseat(n)
          n.hurt(1, s.by === 'player' ? 'player' : 'other', F.copy(D).multiplyScalar(60))
        }
        if (s.by === 'player') store.set({ hit: { id: performance.now(), kill: !n.alive } })
        return
      }
    if (s.by === 'player' && g.traffic.wound(v, power)) {
      store.set({ hit: { id: performance.now(), kill: false } })
      g.police.crime('assault', v.position)
    }
  }
}

/** Height of the top of someone's head now. */
const tall = (p: Person) => p.height * (p.crouch || p.playing('roll') ? 0.68 : 1)

/** How far a line passes from someone's upright axis. */
function offLine(o: THREE.Vector3, d: THREE.Vector3, feet: THREE.Vector3) {
  const l = Math.hypot(d.x, d.z) || 1
  return Math.abs(((o.x - feet.x) * d.z - (o.z - feet.z) * d.x) / l)
}

/** Distance along a ray to a standing person, or null when it misses. */
export function capsule(
  o: THREE.Vector3,
  d: THREE.Vector3,
  feet: THREE.Vector3,
  height: number,
  r: number
) {
  const dx = o.x - feet.x
  const dz = o.z - feet.z
  const a = d.x * d.x + d.z * d.z
  if (a < 1e-6) return null
  const b = dx * d.x + dz * d.z
  const c = dx * dx + dz * dz - r * r
  const q = b * b - a * c
  if (q < 0) return null
  const t = (-b - Math.sqrt(q)) / a
  if (t < 0) return null
  const y = o.y + d.y * t - feet.y
  return y > 0.02 && y < height ? t : null
}
