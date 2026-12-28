import * as THREE from 'three'
import type { Game } from '../game'
import type { Npc } from '../npc'
import { Boats } from './boats'
import { Festive } from './festive'
import { crewAt, Gangs } from './gangs'
import { Rainwear } from './rainwear'
import { aarti, SCENES } from './scenes'
import { bustle, choose, type Festival, festivalOn, type SceneKind } from './schedule'
import { type Spot, Stage } from './stage'
import { TRADES } from './trades'
import { Visitors } from './visitors'

/** Scenes that fill a whole street. Only one of them runs at a time. */
const BIG = new Set<SceneKind>(['baraat', 'rally', 'gangaur', 'aarti', 'holi'])
/** Scenes that would hold up a car chase. */
const BLOCKS = new Set<SceneKind>(['baraat', 'rally', 'gangaur', 'accident', 'cricket', 'holi'])
/** Evening prayers: x, z, and the heading of whoever stands there. */
const PRAYERS: [number, number, number][] = [
  [52, -352, -1.57],
  [-138, -404, -1.57]
]
const V = new THREE.Vector3()
/** How far a scene lives from you before it goes away. */
const FAR = 115

/** The daily life of the city beyond single passers-by: scenes, festivals, visitors, and how busy the streets are. */
export class Life {
  readonly group = new THREE.Group()
  readonly scenes: Stage[] = []
  readonly visitors: Visitors
  readonly gangs: Gangs
  private readonly rainwear: Rainwear
  private readonly boats: Boats
  private readonly festive: Festive
  private readonly parts = new Map<Npc, Stage>()
  /** Things left by scenes that ended, until nobody sees them go. */
  readonly litter: Stage[] = []
  private nextAt = 3
  private checkAt = 0
  private lastKind: SceneKind | null = null
  private readonly skip = new Set<SceneKind>()

  constructor(private readonly g: Game) {
    this.group.name = 'life'
    this.festive = new Festive(g, this.group)
    this.visitors = new Visitors(g)
    this.gangs = new Gangs(g)
    this.rainwear = new Rainwear(g)
    this.boats = new Boats(g)
  }

  get festival(): Festival {
    return festivalOn(this.g.weather.day, new Date())
  }

  /** Share of the usual crowd that is out now. */
  get bustle() {
    return bustle(this.g.view.sky.hour, this.festival, this.g.weather.shelter)
  }

  /** Someone who belongs to a scene or follows you. The crowd must not clear them away. */
  owns(n: Npc) {
    return this.parts.has(n) || this.visitors.guests.has(n)
  }

  /** Runs what someone does in their scene. False means they are free, so the crowd moves them. */
  moves(n: Npc, dt: number) {
    if (this.visitors.moves(n, dt)) return true
    const act = this.parts.get(n)?.acts.get(n)
    if (!act) return false
    act(dt)
    return true
  }

  /** A puff of bright powder for Holi. */
  colour(at: THREE.Vector3) {
    this.festive.powder(at)
  }

  /** Starts a scene at a spot. Tests and events call it directly. */
  start(kind: SceneKind, spot: Spot) {
    const make = kind === 'aarti' ? aarti : (SCENES[kind] ?? TRADES[kind])
    if (!make) return null
    if (BLOCKS.has(kind)) this.g.traffic.makeRoom(spot.x, spot.z, 24)
    const s = new Stage(this.g, kind, spot)
    make(s)
    for (const n of s.people) this.parts.set(n, s)
    this.scenes.push(s)
    this.lastKind = kind
    return s
  }

  /** The people go back to their day. Their things stay until you look away. */
  private finish(s: Stage) {
    s.over = true
    for (const f of s.ends.splice(0)) f()
    for (const n of s.people) {
      if (this.parts.get(n) !== s) continue
      this.parts.delete(n)
      if (!s.free(n)) continue
      n.person.stop()
      n.person.speech = null
      this.g.crowd.stroll(n)
    }
    this.litter.push(s)
  }

  /** Takes a whole scene away at once. */
  private drop(s: Stage) {
    for (const n of s.people) {
      this.parts.delete(n)
      if (!n.gone && this.g.talk.partner !== n) this.g.crowd.drop(n)
    }
    s.dispose()
  }

  clear() {
    for (const s of [...this.scenes, ...this.litter]) this.drop(s)
    this.scenes.length = this.litter.length = 0
    this.visitors.clear()
    this.boats.clear()
    this.nextAt = this.g.time + 2
  }

  /** A free place beside a street that you cannot see. */
  private place(kind: SceneKind): Spot | null {
    const big = BIG.has(kind)
    const { g } = this
    const { world: w, player, crowd } = g
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2
      const r = (big ? 48 : 16) + Math.random() * 40
      const hit = w.nearestRoad(
        player.pos.x + Math.sin(a) * r,
        player.pos.z + Math.cos(a) * r,
        25,
        e =>
          w.edgeClass[e] <= (big ? 5 : 8) &&
          w.edgeLen[e] > (big ? 25 : 12) &&
          !w.deck[e] &&
          (!big || w.edgeWidth[e] > 4) &&
          (kind !== 'cricket' || (w.edgeWidth[e] > 4.5 && w.edgeClass[e] >= 4))
      )
      if (!hit) continue
      const side = Math.random() < 0.5 ? 1 : -1
      const off = big ? 0 : crowd.kerb(hit.edge)
      const s: Spot = {
        edge: hit.edge,
        s: hit.s,
        x: hit.x - hit.dz * side * off,
        z: hit.z + hit.dx * side * off,
        dx: hit.dx,
        dz: hit.dz,
        side
      }
      const d = Math.hypot(s.x - player.pos.x, s.z - player.pos.z)
      if (d < (big ? 40 : 13) || (d < 75 && crowd.sees(s.x, s.z))) continue
      if (!big && (g.occupancy.blocked(s.x, s.z) || g.solidAt(s.x, s.z, g.surface(s.x, s.z))))
        continue
      if (!big && this.parked(s.x, s.z)) continue
      if (this.scenes.some(o => Math.hypot(o.x - s.x, o.z - s.z) < (big ? 24 : 14))) continue
      // Where you see it once you turn round, if there is such a place.
      if (
        i < 9 &&
        g.night < 0.5 &&
        !g.clearView(player.pos, V.set(s.x, g.surface(s.x, s.z) + 1.4, s.z))
      )
        continue
      return s
    }
    return null
  }

  /** Whether a vehicle stands where the scene would go. */
  private parked(x: number, z: number) {
    for (const v of this.g.fleet.all)
      if (Math.hypot(v.position.x - x, v.position.z - z) < 3.2) return true
    return false
  }

  private near(s: Stage) {
    return Math.hypot(s.x - this.g.player.pos.x, s.z - this.g.player.pos.z)
  }

  /** Decides whether something new happens now. */
  private plan() {
    const { g, skip } = this
    const { hour } = g.view.sky
    const busy = !!g.missions.active || g.police.stars > 2
    // Prayers happen where they always do.
    if (!busy && hour > 18.4 && hour < 20.2)
      for (const [x, z, h] of PRAYERS) {
        const d = Math.hypot(x - g.player.pos.x, z - g.player.pos.z)
        if (d > 85 || this.scenes.some(s => s.kind === 'aarti' && Math.hypot(s.x - x, s.z - z) < 5))
          continue
        if (d < 40 && g.crowd.sees(x, z)) continue
        // The people face the way the heading points, with the road frame turned to match.
        this.start('aarti', { edge: 0, s: 0, x, z, dx: Math.cos(h), dz: -Math.sin(h), side: 1 })
        return
      }
    skip.clear()
    for (const s of this.scenes) skip.add(s.kind)
    if (this.lastKind) skip.add(this.lastKind)
    if (busy || this.scenes.some(s => BIG.has(s.kind))) for (const k of BIG) skip.add(k)
    if (busy) {
      for (const k of BLOCKS) skip.add(k)
      skip.add('lost').add('thief')
    }
    const { x, z } = g.player.pos
    const area = g.crowd.areaKind(x, z)
    if (area === 'village') for (const k of ['guard', 'chai', 'rally'] as const) skip.add(k)
    if (!crewAt(x, z)) skip.add('gang')
    const kind = choose(
      { hour, rain: g.weather.rain, area, festival: this.festival, skip },
      Math.random()
    )
    if (!kind) return
    const spot = this.place(kind)
    if (spot) this.start(kind, spot)
  }

  update(dt: number) {
    const { g, scenes, litter } = this
    const { time } = g
    for (let i = scenes.length - 1; i >= 0; i--) {
      const s = scenes[i]
      s.t += dt
      let gone = 0
      for (const n of s.people) if (!s.free(n)) gone++
      // Once people run or fall, the play is over for everyone.
      const broken = gone > s.people.length * 0.4 && s.kind !== 'thief'
      if (s.tick?.(dt) || broken) {
        scenes.splice(i, 1)
        this.finish(s)
      } else if (this.near(s) > FAR) {
        scenes.splice(i, 1)
        this.drop(s)
      }
    }
    this.festive.update(dt, this.festival)
    this.visitors.update(dt)
    this.boats.update(dt)
    if (time < this.checkAt) return
    this.checkAt = time + 0.5
    this.rainwear.update()
    for (let i = litter.length - 1; i >= 0; i--) {
      const s = litter[i]
      const { x, z } = s.spot
      if (this.near(s) < 22 || (this.near(s) < 60 && g.crowd.sees(x, z))) continue
      litter.splice(i, 1)
      s.dispose()
    }
    // A mission needs the road.
    if (g.missions.active) for (const s of scenes) if (BLOCKS.has(s.kind)) s.tick = () => true
    if (time < this.nextAt || scenes.length >= 6 || !g.crowd.enabled) return
    this.nextAt = time + 3 + Math.random() * 6
    this.plan()
  }
}
