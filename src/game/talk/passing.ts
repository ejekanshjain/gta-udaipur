import * as THREE from 'three'
import type { Game } from '../game'
import type { VoiceId } from './script'

/** Voices with single lines only. Nobody who has one can hold a conversation. */
export const SINGLE: ReadonlySet<VoiceId> = new Set<VoiceId>([
  'townsman',
  'aunty',
  'hawker',
  'standDriver',
  'vegetableSeller',
  'beatConstable',
  'fare',
  'rival',
  'stallKeeper',
  'watchman'
])

/** The closest thing a single-line voice can say when it has no words for a situation. */
export const INSTEAD: Readonly<Record<string, string>> = {
  raw: 'nearmiss',
  market: 'nearmiss',
  footpath: 'nearmiss',
  hitnear: 'nearmiss',
  bumped: 'nearmiss',
  crash: 'nearmiss',
  explosion: 'scared',
  brawl: 'scared'
}

/** Temples people talk about, and jetties where boatmen call. */
const TEMPLES = [
  [52, -352],
  [46, -233]
] as const
const JETTIES = [
  [-121, -286],
  [-138, -404],
  [64, 754],
  [-535, -2356]
] as const

const near = (list: readonly (readonly [number, number])[], p: THREE.Vector3, r: number) =>
  list.find(([x, z]) => Math.hypot(x - p.x, z - p.z) < r)

/** Calls that belong to a place and not to a talk: hawkers, boatmen, watchmen, auto stands, and officers in a chase. */
export class Passing {
  private cryAt = 6
  private boatAt = 15
  private nightAt = 20
  private lawAt = 0
  private standAt = 0
  private stillAt = 0
  private blockAt = 0
  private readonly from = new THREE.Vector3()

  constructor(private readonly g: Game) {}

  /** Says a line from a fixed point, so a speaker who walks on does not drag it along. */
  private call(voice: VoiceId, situation: string, x: number, z: number, loud = 1, text = false) {
    const { g } = this
    this.from.set(x, g.ground.at(x, z) + 1.5, z)
    return g.talk.tell(voice, situation, this.from.clone(), text, loud)
  }

  update() {
    const { g } = this
    const { time, player, police } = g
    if (police.stars) this.law()
    this.blocking()
    if (g.missions.active || police.stars || g.talk.talking || player.speed > 14) return
    const { hour } = g.view.sky
    if (time > this.cryAt && hour > 8 && hour < 21) this.cry()
    if (time > this.boatAt && hour > 7 && hour < 19) {
      const j = near(JETTIES, player.pos, 45)
      this.boatAt = time + (j ? 45 + Math.random() * 30 : 4)
      if (j) this.call('hawker', 'boat', j[0], j[1], 1.1)
    }
    if (time > this.nightAt && (hour > 23 || hour < 4)) {
      this.nightAt = time + 70 + Math.random() * 50
      const a = Math.random() * 6.28
      const { x, z } = player.pos
      if (g.crowd.areaKind(x, z) !== 'village')
        this.call('watchman', 'night', x + Math.sin(a) * 32, z + Math.cos(a) * 32, 1.2)
    }
    if (time > this.standAt && player.state === 'foot') {
      const n = g.crowd.waiting(6)
      this.standAt = time + (n ? 50 : 1)
      if (n) g.talk.react(n, 'greet', { main: true })
    }
  }

  /** One vendor cries out, from a cart that rolls by, a stall, or a shop front some way off. */
  private cry() {
    const { g } = this
    const p = g.player.pos
    const list: [x: number, z: number, situation: string][] = []
    const add = (x: number, z: number, situation: string) => {
      const d = Math.hypot(x - p.x, z - p.z)
      // Up close you see that nobody opens his mouth, and far off you hear nothing.
      if (d > 11 && d < 48) list.push([x, z, situation])
    }
    for (const c of g.street.carts) if (c.voice === 'hawker') add(c.at.x, c.at.z, 'sell')
    for (const t of g.streamer.nearTiles())
      for (let i = 0; i < t.stalls.length; i += 4) add(t.stalls[i], t.stalls[i + 2], 'sell')
    if (list.length) for (const s of g.economy.shops.near(48)) add(s.x, s.z, 'shopfront')
    else if (g.crowd.areaKind(p.x, p.z) === 'old') {
      // The bazaars are lined with shops, so someone calls from a door down the street.
      const a = Math.random() * 6.28
      const r = g.world.nearestRoad(p.x + Math.sin(a) * 26, p.z + Math.cos(a) * 26, 14, () => true)
      if (r) add(r.x, r.z, 'shopfront')
    }
    // A full street has more to sell, so it is louder than a lane with one cart.
    this.cryAt = g.time + (list.length ? 9 + Math.random() * 9 + 12 / list.length : 3)
    const pick = list[Math.floor(Math.random() * list.length)]
    if (!pick) return
    const front = pick[2] === 'shopfront' || Math.random() < 0.3 ? 'shopfront' : 'sell'
    this.call('hawker', front, pick[0], pick[1], 0.9)
  }

  /** The closest officer on foot or in a jeep shouts at you now and then. */
  private law() {
    const { g } = this
    if (g.time < this.lawAt) return
    this.lawAt = g.time + 1
    const p = g.player.pos
    const n = g.crowd.nearest(p, 28, q => q.team === 'police' && q.alive && q.downFor === 0)
    let at = n?.pos ?? null
    if (!at)
      for (const v of g.fleet.all)
        if (v.kind === 'police' && v !== g.player.vehicle && v.mode !== 'rest')
          if (v.position.distanceTo(p) < 30) at = v.position
    if (!at) return
    this.lawAt = g.time + 9 + Math.random() * 7
    const say = g.player.inVehicle
      ? g.police.stars >= 4 && Math.random() < 0.4
        ? 'roadblock'
        : Math.random() < 0.3
          ? 'pursuit'
          : 'chase'
      : g.police.watching
        ? 'chase'
        : 'search'
    g.talk.tell('beatConstable', say, at, true, 1.5)
  }

  /** An auto driver stuck behind your standing vehicle asks for room. */
  private blocking() {
    const { g } = this
    const v = g.player.inVehicle ? g.player.vehicle : null
    if (!v || Math.abs(v.speed) > 0.5) this.stillAt = g.time
    if (!v || g.time - this.stillAt < 5 || g.time < this.blockAt) return
    const [s, c] = [Math.sin(v.heading), Math.cos(v.heading)]
    for (const { v: o } of g.traffic.cars) {
      const [x, z] = [o.position.x - v.position.x, o.position.z - v.position.z]
      const behind = -(x * s + z * c)
      if (o.kind !== 'auto' || behind < 2 || behind > 9 || Math.abs(x * c - z * s) > 2) continue
      this.blockAt = g.time + 45
      g.talk.tell('standDriver', 'blocked', o.position, true, 1.5)
      return
    }
  }

  /** What someone nearby might remark on here: a temple, the lake, a cow, a dog, a wedding, or a hello. */
  topic(): string | null {
    const { g } = this
    const p = g.player.pos
    const list: string[] = []
    if (near(TEMPLES, p, 45)) list.push('temple')
    if (g.world.shoreAt(p.x, p.z) < 18) list.push('lake')
    for (const a of g.animals.all) {
      if (a.dead || a.position.distanceTo(p) > 14) continue
      if ((a.kind === 'cow' || a.kind === 'dog') && !list.includes(a.kind)) list.push(a.kind)
    }
    if (g.life.scenes.some(s => s.kind === 'baraat' && Math.hypot(s.x - p.x, s.z - p.z) < 40))
      list.push('wedding')
    return list[Math.floor(Math.random() * list.length)] ?? (Math.random() < 0.4 ? 'greet' : null)
  }
}
