import * as THREE from 'three'
import {
  type Action,
  type Area,
  DRUNK,
  gaitOf,
  type LookId,
  type Manner,
  WITH_CHILD
} from '../people'
import { ACTIONS } from '../people/actions'
import type { Vehicle } from '../vehicles'
import { COVER, inBazaar, inOldCity, ROAD } from '../world/data'
import { hash, pick } from '../world/rand'
import { SQUARES } from '../world/squares'
import type { Game } from './game'
import { fallSound } from './noises'
import { Npc } from './npc'
import { other } from './roads'
import { Space } from './space'
import type { Casting } from './talk/talk'

/** Metres a second that a walker shifts sideways to let a vehicle by. */
const SIDESTEP = 1.2

/** Pavement walk along a street. */
interface Walk {
  edge: number
  node: number
  s: number
  side: number
  pace: number
  /** Whom this person walks beside: a child holds their hand, and a friend talks with them. */
  with?: Npc
  /** Which of two friends talks with their hands now. */
  says?: Npc | null
  /** How far beside the middle of the street they keep, and when to look again. Houses can stand in the usual line. */
  off?: number
  /** The same, eased, so nobody zigzags along a row of houses. */
  now?: number
  lookAt?: number
  /** Until when they stay on the line a vehicle pushed them to. */
  keepAt?: number
  /** When they may change to the other side of the street again. */
  crossAt?: number
  /** Share of that distance they really keep. People who run spread over the whole street. */
  wide?: number
  /** Where they were at the last check of whether they get on, when that was, and how many checks found them held up. */
  px?: number
  pz?: number
  pe?: number
  ps?: number
  checkAt?: number
  held?: number
}

/** Something people stop to look at: a fight, a body, a crash, or a stir further up the street. */
interface Sight {
  at: THREE.Vector3
  /** From how far passers-by notice it. */
  range: number
  until: number
}
/** What someone does about a sight: stand and stare, film it, or hurry past. */
interface Gaze {
  s: Sight
  from: number
  until: number
  how: 'stare' | 'film' | 'pass'
}

/** How someone runs from danger. */
interface Flight {
  /** The street they take, or null in the open. */
  k: Walk | null
  pace: number
  /** Where they go to hide instead, and when they give up on it. */
  hide: { x: number; z: number } | null
  until: number
  /** When they trip and fall. */
  trip: number
  /** Seconds after which they calm down, once they are far enough. */
  stop: number
  told: number
  tellAt: number
}

/** The steady walk under a load, for men and for women. */
const CARRY: Manner[] = [
  { walk: 'w_easy', pace: 1.05 },
  { walk: 'wf_proud', pace: 0.95 }
]
/** Most bodies in the scene at once, drivers and passengers included. */
export const MOST = 180
const O = { x: 0, z: 0, dx: 0, dz: 0 }
const P2 = { x: 0, z: 0, dx: 0, dz: 0 }
const P = new THREE.Vector3()
const F = new THREE.Vector3()
const LENS = new THREE.Vector3()
const FRUSTUM = new THREE.Frustum()
const PV = new THREE.Matrix4()

/**
 * Seconds until someone jumps out of the way of a vehicle, or Infinity when they freeze. speed is in metres a second,
 * left the seconds until it hits, and r a random number from 0 to 1. 0 always gets clear, as in ordinary traffic.
 */
export function leapDelay(speed: number, left: number, r: number) {
  // A slow vehicle gives everyone time. At speed few people see it coming.
  const quick = speed < 7 ? 0.6 : speed < 13 ? 0.28 : 0.15
  if (r <= quick) return Math.min(0.12, left * 0.2)
  // A few throw themselves clear at the last moment. More jump too late to get fully clear.
  if (r < quick + 0.08) return Math.max(0.1, left - 0.5)
  return r < quick + 0.3 ? Math.max(0.1, left - 0.22) : Number.POSITIVE_INFINITY
}

/** Pedestrians: walking, chatting, selling, watching, and running for cover. */
export class Crowd {
  readonly all: Npc[] = []
  private readonly walks = new Map<Npc, Walk>()
  /** How those who run get away. */
  private readonly flights = new Map<Npc, Flight>()
  /** How many people the news of a danger went through before it reached someone. */
  private readonly heard = new WeakMap<Npc, number>()
  private readonly posts = new Map<string, Npc>()
  private readonly fled = new Map<Npc, THREE.Vector3>()
  /** Who stands where, so that someone pushed aside can go back. */
  private readonly places = new Map<Npc, { x: number; z: number; h: number; since: number }>()
  private readonly sights: Sight[] = []
  private readonly gazes = new Map<Npc, Gaze>()
  /** The last sight that each person made up their mind about. */
  private readonly noticed = new WeakMap<Npc, Sight>()
  readonly space: Space
  target = 26
  enabled = true
  /** True while the world is hidden, so people may appear close by and in view. */
  private hidden = false
  private spawnAt = 0
  private stallAt = 0

  constructor(private readonly g: Game) {
    this.space = new Space(g)
  }

  /** Registers someone so bullets, vehicles, and clean-up know about them. */
  add(n: Npc) {
    this.all.push(n)
    return n
  }

  spawnNpc(look: LookId, x: number, z: number, heading: number) {
    return this.add(new Npc(this.g, look, x, z, heading))
  }

  /** What sort of people belong at a place. */
  areaKind(x: number, z: number): Area {
    const w = this.g.world
    if (x > -260 && x < 260 && z > -760 && z < 120) return Math.random() < 0.35 ? 'tourist' : 'old'
    // Ambrai Ghat, the lake front of Fateh Sagar, and the garden of the maids.
    if (Math.hypot(x + 360, z + 150) < 230) return Math.random() < 0.6 ? 'tourist' : 'old'
    if (Math.hypot(x + 560, z + 2400) < 380 || Math.hypot(x - 200, z + 2850) < 170)
      return Math.random() < 0.4 ? 'tourist' : 'modern'
    if (x > -260 && x < 1600 && z > -1250 && z < 1000) return 'old'
    const c = w.coverAt(x, z)
    return c === COVER.urban || c === COVER.suburb || c === COVER.paved ? 'modern' : 'village'
  }

  nearest(at: THREE.Vector3, range: number, ok: (n: Npc) => boolean) {
    let best: Npc | null = null
    let d = range
    for (const n of this.all) {
      const q = n.pos.distanceTo(at)
      if (q < d && ok(n)) {
        d = q
        best = n
      }
    }
    return best
  }

  private inView(p: THREE.Vector3) {
    return FRUSTUM.containsPoint(p)
  }

  /** Whether a spot is on screen. */
  sees(x: number, z: number) {
    return this.inView(P.set(x, this.g.surface(x, z) + 1, z))
  }

  /** Metres from the middle of a street to where people walk. */
  kerb(e: number) {
    return this.offset(e)
  }

  /** Sends someone off along the nearest street. */
  stroll(n: Npc) {
    const { world: w } = this.g
    const hit = w.nearestRoad(n.pos.x, n.pos.z, 40, e => w.edgeClass[e] <= ROAD.foot && !w.deck[e])
    if (!hit) return
    this.walks.set(n, {
      edge: hit.edge,
      node: Math.random() < 0.5 ? w.edgeA[hit.edge] : w.edgeB[hit.edge],
      s: hit.s,
      side: (n.pos.x - hit.x) * hit.dz - (n.pos.z - hit.z) * hit.dx > 0 ? -1 : 1,
      pace: this.manner(n)
    })
  }

  /** Gives a walker their own way of walking, and returns the pace that suits it. */
  private manner(n: Npc) {
    const { person } = n
    const { hour } = this.g.view.sky
    const { sex } = person.info
    const late = hour > 21.5 || hour < 4
    person.gait =
      late && sex === 'm' && person.seed % 1 < 0.1 ? DRUNK : gaitOf(person.info, person.seed)
    return person.gait.pace * (0.9 + Math.random() * 0.2)
  }

  /** What some walkers carry: a pot or a basket on the head, a tray, or the stick of old age. */
  private load(n: Npc, k: Walk) {
    const { info } = n.person
    if (info.child) return
    const r = Math.random()
    if (info.elder) {
      if (r < 0.4) n.person.play('cane', { loop: true, upper: true })
      return
    }
    const old = inOldCity(n.pos.x, n.pos.z)
    const what =
      info.sex === 'f'
        ? r < (old ? 0.05 : 0.1)
          ? 'carryPot'
          : r < 0.13
            ? 'carryBasket'
            : null
        : r < 0.05
          ? 'carryBasket'
          : r < 0.08
            ? 'carryTray'
            : null
    if (!what) return
    n.person.gait = CARRY[info.sex === 'f' ? 1 : 0]
    k.pace = n.person.gait.pace
    n.person.play(what, { loop: true, upper: true })
  }

  /** Whether a house, a stall, a pole, or a parked vehicle takes up a point. */
  private shut(x: number, z: number) {
    const { g } = this
    return g.occupancy.blocked(x, z) || g.parkedAt(x, z, 0.2) || g.solidAt(x, z, g.surface(x, z))
  }

  /** Puts someone at the left side of a walker: a child who holds their hand, or a friend. */
  private bring(n: Npc, k: Walk, looks: LookId[]) {
    if (!looks.length) return
    const other = this.spawnNpc(pick(looks, Math.random()), n.pos.x, n.pos.z, n.heading)
    const { isChild } = other.person
    const side = isChild ? 0.46 : 0.8
    const [s, c] = [Math.sin(n.heading), Math.cos(n.heading)]
    const [x, z] = [n.pos.x + c * side, n.pos.z - s * side]
    // Without room beside each other, one starts out behind.
    const tight = this.shut(x, z)
    other.pos.set(tight ? n.pos.x - s : x, n.pos.y, tight ? n.pos.z - c : z)
    this.manner(other)
    other.mate = n
    if (isChild) n.person.gait = WITH_CHILD
    k.pace = isChild ? WITH_CHILD.pace : Math.min(k.pace, 1.1)
    this.walks.set(other, { ...k, with: n })
  }

  /** Walks a child or a friend beside a walker. Returns false once the two have parted. */
  private lead(n: Npc, k: Walk, dt: number) {
    const adult = k.with
    if (!adult) return false
    const s = Math.sin(adult.heading)
    const c = Math.cos(adult.heading)
    const near = n.pos.distanceTo(adult.pos)
    if (adult.gone || adult.mood !== 'calm' || adult.downFor > 0 || near > 6) {
      this.letGo(n, adult)
      k.with = undefined
      n.mate = null
      k.says?.person.stop('talk')
      return false
    }
    const { isChild } = n.person
    // Where the street is too narrow for two, a friend falls in behind.
    if (this.g.time > (k.lookAt ?? 0)) {
      k.lookAt = this.g.time + 0.4
      const wide = isChild ? 0.6 : 0.95
      const x = adult.pos.x + c * wide + s * 0.7
      const z = adult.pos.z - s * wide + c * 0.7
      const tight = this.shut(x, z)
      k.off = tight ? 0 : isChild ? 0.46 : 0.8
      if (tight && isChild) this.letGo(n, adult)
    }
    const side = k.off ?? (isChild ? 0.46 : 0.8)
    const back = side ? 0 : 0.95
    const dx = adult.pos.x + c * side - s * back - n.pos.x
    const dz = adult.pos.z - s * side - c * back - n.pos.z
    // How far they lag behind their place, and how far beside it they are. They make up for the first by their pace
    // alone, so nobody turns round because the other fell behind.
    const lag = dx * s + dz * c
    const aside = dx * c - dz * s
    const pace = adult.speed + THREE.MathUtils.clamp(lag * 1.2, -0.6, 0.8)
    if (pace < 0.25 && Math.hypot(dx, dz) < 0.5) {
      n.halt(dt)
      n.turn(adult.heading, dt, 3)
    } else
      n.moveTo(
        n.pos.x + c * aside + s * 1.8,
        n.pos.z - s * aside + c * 1.8,
        Math.max(0.35, pace),
        dt,
        true
      )
    if (!isChild) {
      this.converse(n, adult, k)
      return true
    }
    if (near > 0.95 || !k.off || adult.pos.distanceTo(this.g.player.pos) > 30) this.letGo(n, adult)
    else {
      // The hands meet between the two, at the height of the child's shoulder.
      P.addVectors(n.pos, adult.pos).multiplyScalar(0.5)
      P.y = n.pos.y + n.person.height * 0.72
      P.x += s * 0.05
      P.z += c * 0.05
      adult.person.reachFor('handL', P, 0.6)
      n.person.reachFor('handR', P, 0.6)
    }
    return true
  }

  /** Two friends on the move: one talks with their hands for some seconds, then the other, then neither. */
  private converse(a: Npc, b: Npc, k: Walk) {
    const says = [a, b, null][Math.floor(this.g.time / 6 + a.person.seed * 9) % 3]
    if (says) {
      const hears = says === a ? b : a
      hears.person.glance(P.copy(says.pos).setY(says.pos.y + says.person.eyeHeight))
    }
    if (says === k.says) return
    k.says?.person.stop('talk', 0.4)
    k.says = says
    for (const n of [a, b]) n.person.glance(null)
    says?.person.play('talk', { loop: true, upper: true })
  }

  private letGo(child: Npc, adult: Npc) {
    adult.person.reachFor('handL', null)
    child.person.reachFor('handR', null)
  }

  private offset(e: number) {
    const w = this.g.world
    const hw = w.edgeWidth[e] / 2
    // Bridges have no pavement, so people keep inside the parapet.
    if (w.deck[e]) return Math.max(0.5, hw - 0.7)
    return w.edgeClass[e] <= ROAD.tertiary
      ? hw + 0.95
      : w.edgeClass[e] === ROAD.foot
        ? 0.5
        : Math.max(0.8, hw - 0.45)
  }

  /**
   * How far beside the middle of a street someone can walk at a place without brushing the houses. They keep as close
   * to their usual line as walls, stalls, and parked vehicles let them, and cross over when that side is full.
   */
  private room(e: number, s: number, side: number, wide = 1) {
    const { world: w, occupancy, player } = this.g
    w.along(e, s, P2)
    const most = this.offset(e) * wide
    const near = Math.hypot(P2.x - player.pos.x, P2.z - player.pos.z) < 45
    const y = near ? this.g.surface(P2.x, P2.z) : 0
    let open = 0
    for (let off = most; off > -most; off -= 0.4) {
      const o = (off + (off > 0 ? 0.35 : -0.35)) * side
      if (occupancy.blocked(P2.x - P2.dz * o, P2.z + P2.dx * o)) continue
      const x = P2.x - P2.dz * off * side
      const z = P2.z + P2.dx * off * side
      if (!near || !(this.g.parkedAt(x, z, 0.35) || this.g.solidAt(x, z, y))) return off * side
      if (!open) open = off * side
    }
    return open
  }

  private spawn() {
    const { world: w, player, people } = this.g
    if (people.group.children.length > MOST) return
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2
      // Most people belong to the streets round you, not to the far end of the quarter.
      const r = (this.hidden ? 5 : 18) + Math.random() ** 1.45 * 58
      const hit = w.nearestRoad(
        player.pos.x + Math.cos(a) * r,
        player.pos.z + Math.sin(a) * r,
        30,
        e => w.edgeClass[e] <= ROAD.foot && w.edgeLen[e] > 8
      )
      if (!hit) continue
      const side = Math.random() < 0.5 ? 1 : -1
      const off = this.room(hit.edge, hit.s, side)
      P.set(hit.x - hit.dz * off, 0, hit.z + hit.dx * off)
      P.y = this.g.surface(P.x, P.z) + 1
      const d = P.distanceTo(player.pos)
      if (
        d < (this.hidden ? 5 : 14) ||
        (!this.hidden && d < 60 && this.inView(P) && this.seen(P)) ||
        this.shut(P.x, P.z) ||
        this.space.taken(P.x, P.z, 0.35)
      )
        continue
      // By day the first tries look for a place in the open around you, not behind the houses.
      const { night } = this.g
      if (i < 2 && night < 0.5 && this.g.weather.rain < 0.2 && !this.seen(P)) continue
      // shirt_3 comes in Veer's colours, so it stays out of the crowd.
      const list = people.crowdFor(this.areaKind(P.x, P.z)).filter(l => l !== 'shirt_3')
      const hour = this.g.view.sky.hour
      // Nobody wears the clothes of someone who is already close by, or the street fills with twins.
      const worn = new Set(this.all.filter(n => n.pos.distanceTo(P) < 28).map(n => n.look))
      const rain = this.g.weather.rain > 0.2
      const cold = hour < 9.5 || hour > 18.5
      const out = list.filter(l => {
        const { child, hours, when } = people.info(l)
        return (
          (!child || (hour > 7 && hour < 19)) &&
          (!hours || (hour > hours[0] && hour < hours[1])) &&
          (!when || (when === 'rain' ? rain : cold && !rain))
        )
      })
      const fresh = out.filter(l => !worn.has(l))
      const look = pick(fresh.length ? fresh : out, Math.random())
      const n = this.spawnNpc(look, P.x, P.z, Math.atan2(hit.dx, hit.dz))
      const roll = Math.random()
      if (roll < 0.74) {
        const k: Walk = {
          edge: hit.edge,
          node: this.towards(hit.edge, Math.random() < 0.7),
          s: hit.s,
          side,
          pace: this.manner(n)
        }
        this.walks.set(n, k)
        const { info } = n.person
        const brings =
          roll > (info.sex === 'f' ? 0.14 : 0.24) ? (roll < 0.3 ? 'child' : 'friend') : ''
        if (!brings || roll > 0.44) this.load(n, k)
        else if (!info.child && !info.elder)
          this.bring(
            n,
            k,
            out.filter(l => {
              const o = people.info(l)
              return brings === 'child'
                ? o.child
                : l !== look && !o.child && !o.elder && o.sex === info.sex
            })
          )
        if (roll < 0.08) n.person.play(roll < 0.04 ? 'phone' : 'text', { loop: true, upper: true })
      } else this.loiter(n, hit.dx, hit.dz, side)
      return
    }
  }

  /** Whether nothing stands between a point in view and the hero or the lens, so someone who appears there would pop. */
  private seen(at: THREE.Vector3) {
    const { player, view } = this.g
    LENS.copy(view.camera.position).setY(view.camera.position.y - 1.5)
    return this.g.clearView(player.pos, at) || this.g.clearView(LENS, at)
  }

  /** The end of a street that lies nearer to the player, or the other one. */
  private towards(e: number, near: boolean) {
    const { world: w, player } = this.g
    w.along(e, 0, O)
    const a = Math.hypot(O.x - player.pos.x, O.z - player.pos.z)
    w.along(e, w.edgeLen[e], O)
    const b = Math.hypot(O.x - player.pos.x, O.z - player.pos.z)
    return a < b === near ? w.edgeA[e] : w.edgeB[e]
  }

  /** Fills the pavements at once, behind the loading screen. */
  populate() {
    this.hidden = true
    const want = this.target * this.density()
    this.vacant.clear()
    this.stalls()
    for (let i = 0; i < 140 && this.all.length < want; i++) {
      this.space.fill()
      this.spawn()
    }
    this.hidden = false
  }

  /** Someone standing about, often with a friend to talk to. */
  private loiter(n: Npc, dx: number, dz: number, side: number) {
    n.heading = Math.atan2(dz * side, -dx * side)
    const r = Math.random()
    const cast =
      r < 0.62 && !n.person.isChild ? this.g.talk.casting(this.areaKind(n.pos.x, n.pos.z)) : null
    const spot =
      cast && this.corner(n.pos.x, n.pos.z, n.heading, cast.looks.length > 2 ? 0.75 : 0.53)
    if (cast && spot) {
      this.ring(cast, spot.x, spot.z, n.heading)
      this.drop(n)
      return
    }
    if (n.person.isChild) return
    // Nobody stares at a wall when the street is behind them.
    const open = [0, 0.8, -0.8, 1.6, -1.6, Math.PI].find(
      a =>
        !this.shut(
          n.pos.x + Math.sin(n.heading + a) * 0.85,
          n.pos.z + Math.cos(n.heading + a) * 0.85
        )
    )
    n.heading += open ?? 0
    // Alone: on the phone, over a glass of tea, or down on the kerb.
    const old = this.areaKind(n.pos.x, n.pos.z) !== 'modern' && n.person.info.sex === 'm'
    const upper = r < 0.8 || !old
    const what: Action =
      r < 0.67
        ? 'text'
        : r < 0.71
          ? 'phone'
          : !old
            ? 'ponder'
            : r < 0.8
              ? 'chai'
              : r < 0.9
                ? 'squat'
                : 'sitKnees'
    // People sit down against a house, never out in the lane.
    if (!upper && !this.lean(n)) n.person.play('chai', { loop: true, upper: true })
    else n.person.play(what, { loop: true, upper })
  }

  /** Moves someone back against the wall behind them. Returns false when there is none within a few steps. */
  private lean(n: Npc) {
    const [s, c] = [Math.sin(n.heading), Math.cos(n.heading)]
    for (let d = 0.3; d < 2.4; d += 0.15) {
      if (!this.shut(n.pos.x - s * d, n.pos.z - c * d)) continue
      n.pos.x -= s * (d - 0.4)
      n.pos.z -= c * (d - 0.4)
      return true
    }
    return false
  }

  /**
   * The middle of a free round patch beside a street, as far from the road as the houses allow. heading looks towards
   * the road. Null when a chat there would block the way.
   */
  private corner(px: number, pz: number, heading: number, ring: number) {
    const { g } = this
    const [s, c] = [Math.sin(heading), Math.cos(heading)]
    for (const out of [-1.4, -0.8, -0.3, 0.2]) {
      const x = px + s * out
      const z = pz + c * out
      let open = !this.space.taken(x, z, ring + 0.3) && !g.parkedAt(x, z, ring + 0.2)
      for (let i = 0; open && i < 8; i++) {
        const qx = x + Math.sin(i * 0.785) * (ring + 0.15)
        const qz = z + Math.cos(i * 0.785) * (ring + 0.15)
        open = !g.occupancy.blocked(qx, qz) && !g.solidAt(qx, qz, g.surface(qx, qz))
      }
      if (!open) continue
      P.set(x, g.surface(x, z) + 1, z)
      if (!this.hidden && this.inView(P) && this.seen(P)) return null
      // Traffic and other people still have to get past.
      const r = g.world.nearestRoad(x, z, 9, e => g.world.edgeClass[e] <= ROAD.foot)
      if (!r || Math.hypot(r.x - x, r.z - z) > ring + 1) return { x, z }
    }
    return null
  }

  /** Stands everyone in a chat in a ring, facing the middle. */
  private ring(cast: Casting, x: number, z: number, heading: number) {
    const k = cast.looks.length
    const ring = k > 2 ? 0.75 : 0.53
    const group = cast.looks.map((look, i) => {
      const a = heading + Math.PI + (i / k) * Math.PI * 2
      return this.spawnNpc(look, x + Math.sin(a) * ring, z + Math.cos(a) * ring, a + Math.PI)
    })
    for (const m of group) m.person.play('listen', { loop: true })
    this.g.talk.chat(group, cast)
    return group
  }

  /** Auto drivers who wait by their vehicles at the squares and chat until a passenger comes. */
  private ranks() {
    const { player, view } = this.g
    if (view.sky.hour < 6 || view.sky.hour > 22.5) return
    for (const q of SQUARES)
      for (const [x, z] of q.drivers) {
        const k = `rank:${x}:${z}`
        const d = Math.hypot(x - player.pos.x, z - player.pos.z)
        if (this.posts.has(k) || d > 70 || !this.takes(k, x, z, d)) continue
        // At a square with one free spot, a chat and a lone driver take turns.
        const alone = q.drivers.length > 1 ? x === q.drivers[1][0] : Math.random() < 0.5
        const cast = alone ? null : this.g.talk.casting('old', true)
        if (cast) this.posts.set(k, this.ring(cast, x, z, 0)[0])
        else {
          const n = this.spawnNpc('driver', x, z, Math.random() * 6.28)
          this.g.talk.cast(n, 'standDriver')
          n.person.play('phone', { loop: true, upper: true })
          this.posts.set(k, n)
          this.lone.add(n)
        }
      }
  }

  /** Auto drivers who wait alone and offer you a ride. */
  private readonly lone = new Set<Npc>()

  /** A driver who waits for a passenger close to you, or null. */
  waiting(range: number) {
    for (const n of this.lone) {
      if (n.gone || n.mood !== 'calm') this.lone.delete(n)
      else if (n.pos.distanceTo(this.g.player.pos) < range) return n
    }
    return null
  }

  /** Posts that someone ran from, and when the next person may take each. */
  private readonly vacant = new Map<string, number>()

  /** Whether someone may take up a post d metres away now: nobody just fled it, and you would not see them appear. */
  private takes(k: string, x: number, z: number, d: number) {
    if (this.g.time < (this.vacant.get(k) ?? 0)) return false
    if (this.hidden) return true
    P.set(x, this.g.surface(x, z) + 1, z)
    return d >= 12 && (d > 55 || !this.inView(P) || !this.seen(P))
  }

  /** Vendors behind the market carts. */
  private stalls() {
    const { streamer, player, people } = this.g
    for (const [k, n] of this.posts)
      if (n.gone || n.pos.distanceTo(player.pos) > 95 || n.mood !== 'calm') {
        if (n.mood === 'calm') this.drop(n)
        // Whoever fled stays away for a while. Another one at once would only run too.
        else this.vacant.set(k, this.g.time + 45)
        this.posts.delete(k)
      }
    if (this.g.view.sky.hour < 7 || this.g.view.sky.hour > 22) return
    this.ranks()
    for (const t of streamer.nearTiles())
      for (let i = 0; i < t.stalls.length; i += 4) {
        if (this.posts.size > 9) return
        const k = `${t.tx}:${t.tz}:${i}`
        if (this.posts.has(k)) continue
        const d = Math.hypot(t.stalls[i] - player.pos.x, t.stalls[i + 2] - player.pos.z)
        if (d > 70 || !this.takes(k, t.stalls[i], t.stalls[i + 2], d)) continue
        const list = people.crowdFor('old').filter(l => people.info(l).sex === 'm')
        const n = this.spawnNpc(
          pick(list, hash(t.tx, t.tz, i)),
          t.stalls[i],
          t.stalls[i + 2],
          t.stalls[i + 3]
        )
        const tea = hash(i, t.tz) < 0.55
        this.g.talk.cast(n, tea ? 'chaiwala' : 'shopkeeper', {
          goods: tea
            ? { name: 'chai', price: 10, heal: 12 }
            : hash(i, t.tx, 7) < 0.5
              ? { name: 'a mirchi bada', price: 30, heal: 20 }
              : { name: 'a lassi', price: 40, heal: 25 },
          tag: k
        })
        n.person.play(tea ? 'pour' : 'fry', { loop: true })
        this.posts.set(k, n)
      }
  }

  walking(n: Npc) {
    return this.walks.has(n)
  }

  /** Changes how fast someone walks along the pavement. */
  pace(n: Npc, speed: number) {
    const k = this.walks.get(n)
    if (k) k.pace = speed
  }

  /** Takes someone off their usual walk, so another system can lead them. */
  take(n: Npc) {
    this.forgetPlans(n)
  }

  /** Drops whatever someone was about to do. */
  private forgetPlans(n: Npc) {
    this.walks.delete(n)
    this.fled.delete(n)
    this.flights.delete(n)
    this.places.delete(n)
    this.gazes.delete(n)
  }

  /** When a crowd may gasp together again. */
  private gaspAt = 0

  /** Sends people running from a point. A ceremony or a procession goes on when mild is set. */
  scare(at: THREE.Vector3, range: number, mild = false) {
    this.g.traffic.panic(at, range * 1.3)
    if (range > 60) this.g.talk.commentary.say('explosion')
    // Those too far off to run turn round to see what it was.
    if (range > 5) this.draw(at, range + 22, 6)
    let near = 999
    let seen = 0
    for (const n of this.all) {
      const d = n.pos.distanceTo(at)
      if (d > range || !n.alive || n.team !== 'civilian' || n.downFor > 0) continue
      if (n.keep) {
        if (range < 20) continue
        if (!this.g.street.carts.some(c => c.n === n)) {
          this.cringe(n, at)
          continue
        }
        // Whoever pushes a cart lets go of it.
        n.keep = false
      }
      // Someone already in the fight doesn't scare.
      if (n.mood === 'hunt' && n.health > 22) continue
      // Nor does someone who wants their car back, unless there are guns or a blast.
      if (n.act && range < 30) continue
      if (mild && this.g.life.owns(n)) continue
      near = Math.min(near, d)
      this.panic(n, at)
      seen++
      const word = range > 60 ? 'explosion' : range > 40 ? 'scared' : 'brawl'
      if (d < 22 && this.g.talk.react(n, word)) continue
      // Not everyone finds words. Some gasp or scream, each a little later than the one before.
      const cry = d < 16 && range > 25 && Math.random() < 0.55 ? 'scream' : 'gasp'
      if (d < 35) this.g.later(Math.random() * 0.9, () => n.gone || this.g.talk.cry(n, cry, 0.5))
    }
    // A burst of shots scares the same crowd many times, but it draws breath once.
    if (seen > 7 && this.g.time > this.gaspAt) {
      this.gaspAt = this.g.time + 7
      this.g.sound.play(near < 14 ? 'gasp' : 'shout', { at, gain: 0.4 })
    }
  }

  /** Someone who stays at their post, such as a keeper or a vendor, ducks for a while and then goes on as before. */
  private cringe(n: Npc, at: THREE.Vector3) {
    const { person } = n
    const { time, missions, talk } = this.g
    if (missions.active || talk.partner === n || time < (this.cringed.get(n) ?? 0)) return
    const back = 5 + Math.random() * 4
    this.cringed.set(n, time + back + 1.5)
    const from = at.clone()
    const { habit } = person
    const low = person.down || person.isChild || n.speed > 0.2
    this.g.later(0.1 + Math.random() * 0.5, () => {
      if (n.gone || !n.alive || n.downFor > 0) return
      person.glance(from)
      if (!low) person.play('duck', { onDone: () => person.play('cower') })
    })
    this.g.later(back, () => {
      if (n.gone || !n.alive || n.downFor > 0) return
      person.glance(null)
      if (low) return
      const on = () =>
        habit && person.play(habit.action, { loop: true, upper: habit.upper, rate: habit.rate })
      if (person.playing('cower')) person.play('unduck', { onDone: on })
      else person.stop('duck')
    })
  }
  private readonly cringed = new WeakMap<Npc, number>()

  private panic(n: Npc, from: THREE.Vector3, told = 0) {
    this.forgetPlans(n)
    this.heard.set(n, told)
    n.person.glance(null)
    this.fled.set(n, from.clone())
    n.person.guard = false
    n.person.stop()
    // Children have no such pose, so they always run.
    const cower =
      !told && !n.person.isChild && n.person.seed % 1 < 0.22 && n.pos.distanceTo(from) < 16
    n.setMood(cower ? 'cower' : 'flee')
    if (cower) {
      const { person } = n
      // Some drop and cover their heads. Others stand and shake.
      if (person.seed % 1 < 0.08) person.play('fright')
      else person.play('duck', { onDone: () => n.mood === 'cower' && person.play('cower') })
    } else if (this.freeze(n) > 0.25) n.person.play('startle')
  }

  /** Seconds that someone stands rooted before they run. Nobody starts at the same moment as their neighbour. */
  private freeze(n: Npc) {
    return ((n.person.seed * 31.7) % 1) ** 2 * 0.9
  }

  /** Makes someone run away from a point. */
  startle(n: Npc, from: THREE.Vector3) {
    this.panic(n, from)
  }

  /** Makes a local come after you with bare hands. */
  rile(n: Npc) {
    this.walks.delete(n)
    n.setMood('hunt')
    n.since = 0
  }

  /** Bystanders react to someone being hurt. */
  witness(victim: Npc, by: 'player' | 'other', dead: boolean) {
    if (by === 'player') this.g.economy.street.hurt(victim, dead)
    if (victim.team === 'gang' && by === 'player' && !dead) return
    this.scare(victim.pos, dead ? 32 : 13, by === 'other' && !dead)
    if (victim.alive && victim.team === 'civilian' && !victim.keep) {
      // Some people hit back until they are badly hurt. The rest run.
      if (by === 'player' && victim.person.seed % 1 > 0.6 && victim.health > 22) {
        this.rile(victim)
      } else this.panic(victim, this.g.player.pos)
    }
  }

  private walk(n: Npc, k: Walk, dt: number) {
    if (k.with && this.lead(n, k, dt)) return
    const p = this.g.player
    if (!p.inVehicle) {
      const dx = n.pos.x - p.pos.x
      const dz = n.pos.z - p.pos.z
      const near = Math.hypot(dx, dz)
      if (near < 0.62 && Math.abs(p.speed) > 1.2) this.bump(n, dx / near, dz / near)
    }
    this.follow(n, k, dt, list => pick(list, Math.random()))
    this.getOn(n, k)
  }

  /** Someone who does not get on turns back, and if that does not help either, stops for a while. */
  private getOn(n: Npc, k: Walk) {
    const { time } = this.g
    if (time < (k.checkAt ?? 0)) return
    const went = Math.hypot(n.pos.x - (k.px ?? 1e9), n.pos.z - (k.pz ?? 1e9))
    // Someone who goes round in a loop before a parked cart covers ground, and still gets nowhere along the street.
    const along = k.edge === k.pe ? Math.abs(k.s - (k.ps ?? 1e9)) : 1e9
    k.checkAt = time + 1.4
    k.px = n.pos.x
    k.pz = n.pos.z
    k.ps = k.s
    k.pe = k.edge
    if (Math.min(went, along) > k.pace * 0.45) {
      k.held = 0
      return
    }
    k.held = (k.held ?? 0) + 1
    if (k.held < 2 || k.with) return
    const { world: w } = this.g
    if (k.held === 2) {
      // The other way, on the other side of the street.
      k.node = other(w, k.edge, k.node)
      k.side = -k.side
      k.lookAt = 0
      return
    }
    if (k.held < 4) return
    this.walks.delete(n)
    n.person.play(n.person.seed % 1 < 0.5 ? 'text' : 'ponder', { loop: true, upper: true })
    this.g.later(6 + Math.random() * 8, () => {
      if (n.gone || n.mood !== 'calm' || this.walks.has(n) || this.g.life.owns(n)) return
      n.person.stop()
      this.stroll(n)
    })
  }

  /** Moves someone along the edge of the streets. choose picks the street to take at a crossing. */
  private follow(n: Npc, k: Walk, dt: number, choose: (edges: number[]) => number) {
    const { world: w } = this.g
    const toB = k.node === w.edgeB[k.edge]
    const len = w.edgeLen[k.edge]
    if (k.s > len || k.s < 0) {
      const list = w.edgesAt(k.node).filter(e => w.edgeClass[e] <= ROAD.foot)
      const next = list.length > 1 ? choose(list.filter(e => e !== k.edge)) : k.edge
      if (next === undefined) {
        k.s = THREE.MathUtils.clamp(k.s, 0, len)
        k.node = other(w, k.edge, k.node)
        return
      }
      k.s = w.edgeA[next] === k.node ? 0.5 : w.edgeLen[next] - 0.5
      // Keep to the same side as seen by the walker, not by the map.
      if ((w.edgeA[next] === k.node) !== toB) k.side = -k.side
      k.edge = next
      k.node = other(w, next, k.node)
      k.lookAt = 0
    }
    const on = k.node === w.edgeB[k.edge] ? 1 : -1
    // Aim a little ahead on the pavement, so corners are cut naturally.
    const lead = 1.5 + k.pace * 0.35
    const ahead = THREE.MathUtils.clamp(k.s + on * lead, 0, w.edgeLen[k.edge])
    if (this.g.time > (k.lookAt ?? 0)) {
      k.lookAt = this.g.time + 0.3
      // They see a parked car early enough to pass it in one easy line.
      const far = THREE.MathUtils.clamp(k.s + on * (lead + 2), 0, w.edgeLen[k.edge])
      w.along(k.edge, ahead, O)
      let off = this.room(k.edge, far, k.side, k.wide)
      if (this.shut(O.x - O.dz * off, O.z + O.dx * off))
        off = this.room(k.edge, ahead, k.side, k.wide)
      // Whoever has crossed to the other side stays there for a while, or two parked carts would send them to and fro.
      const cross = k.off !== undefined && Math.abs(off - k.off) > 1
      if (!cross || this.g.time > (k.crossAt ?? 0)) {
        if (cross) k.crossAt = this.g.time + 5
        k.off = off
      }
    }
    w.along(k.edge, ahead, O)
    k.now ??= k.off ?? 0
    if (this.g.time > (k.keepAt ?? 0)) k.now += ((k.off ?? 0) - k.now) * Math.min(1, dt * 1.6)
    let off = k.now
    // A drunk weaves across half the pavement.
    if (n.person.gait === DRUNK) off += Math.sin(this.g.time * 0.8 + n.person.seed * 40) * 0.55
    const d = n.moveTo(O.x - O.dz * off, O.z + O.dx * off, k.pace, dt, true)
    // The mark waits for whoever falls behind, so nobody heads for a point round the next corner through a house.
    k.s += on * k.pace * dt * THREE.MathUtils.clamp(lead + 2 - d, 0, 1.4)
  }

  /** The hero shoulders into someone in passing: they stagger aside, and look back at who it was. */
  private bump(n: Npc, x: number, z: number) {
    if (this.g.time < (this.bumped.get(n) ?? 0) || n.person.isChild) return
    this.bumped.set(n, this.g.time + 2.5)
    n.stunned = n.person.stagger(P.set(x, 0, z), 0.12, 'chest') * 0.7
    n.person.glance(this.g.player.pos)
    this.g.later(1.8, () => n.gone || n.person.glance(null))
    this.g.talk.cry(n, 'gasp', 0.3)
  }
  private readonly bumped = new WeakMap<Npc, number>()

  /**
   * What someone decided when a vehicle came at them: when they jump, to which side, and whether they dive, which
   * ends at land. shown is the pose they hold: 1 for the flinch and 2 for the dive.
   */
  private readonly wits = new WeakMap<
    Npc,
    { until: number; jump: number; way: number; dive: boolean; land: number; shown: number }
  >()

  /** Carries a dive towards heading h until it lands, then leaves the person on the ground for a moment. */
  private dive(n: Npc, w: { land: number; shown: number }, h: number, dt: number) {
    if (this.g.time < w.land) {
      n.turn(h, dt, 18)
      n.speed = Math.max(n.speed, 2.5)
      n.moveTo(n.pos.x + Math.sin(h) * 4, n.pos.z + Math.cos(h) * 4, 5.4, dt)
      return
    }
    w.shown = 0
    n.fall()
    this.g.sound.play(fallSound(this.g, n.pos.x, n.pos.z), { at: n.pos, gain: 0.5 })
  }

  /** Steps out of the way of a driver who has waited for a moment. */
  private clearWay(n: Npc, v: Vehicle) {
    if (n.mood !== 'calm' || n.act || n.keep) return
    const dx = n.pos.x - v.position.x
    const dz = n.pos.z - v.position.z
    if (dx * dx + dz * dz > 36 || this.g.traffic.patience(v) < 1) return
    const s = Math.sin(v.heading)
    const c = Math.cos(v.heading)
    const f = dx * s + dz * c - v.spec.size.z / 2
    const side = -dx * c + dz * s
    if (f < -0.3 || f > 2.6 || Math.abs(side) > v.spec.size.x / 2 + 0.45) return
    const way = side > 0 ? 1 : -1
    this.aside.set(n, { until: this.g.time + 0.8, x: -c * way, z: s * way })
    n.person.glance(P.copy(v.position).setY(v.position.y + 1))
  }
  /** Who steps out of the way of a slow vehicle, until when, and which way. */
  private readonly aside = new WeakMap<Npc, { until: number; x: number; z: number }>()

  /** Freezes or jumps clear of vehicles, and gets knocked down. Returns true while it moves the person. */
  private road(n: Npc, dt: number) {
    const { fleet, player, time } = this.g
    const playing = this.g.life.owns(n)
    for (const v of fleet.all) {
      // Drivers wait for a wedding or an accident. Only you can break it up.
      if (playing && v !== player.vehicle) continue
      const sp = Math.abs(v.speed)
      if (sp < 2.2) {
        if (v.mode === 'rail') this.clearWay(n, v)
        continue
      }

      const dx = n.pos.x - v.position.x
      const dz = n.pos.z - v.position.z
      if (Math.abs(dx) > 16 || Math.abs(dz) > 16 || Math.abs(n.pos.y - v.position.y) > 3) continue
      const s = Math.sin(v.heading) * Math.sign(v.speed)
      const c = Math.cos(v.heading) * Math.sign(v.speed)
      const f = dx * s + dz * c
      const side = -dx * c + dz * s
      const hx = v.spec.size.x / 2 + (v === player.vehicle ? 0.32 : 0.22)
      const hz = v.spec.size.z / 2 + 0.2
      if (Math.abs(side) < hx && Math.abs(f) < hz) {
        const mine = v === player.vehicle
        // Whatever they were doing about it ends here.
        const wit = this.wits.get(n)
        if (wit) wit.shown = 0
        F.set(s, 0.32, c).multiplyScalar(Math.min(900, sp * 62))
        n.speed = 0
        const harm = Math.max(0, (sp - 3.5) * 6.5)
        if (mine ? sp < 3 : sp < 4.5 && n.mood === 'calm') {
          // A creeping vehicle only makes people step aside. From you it is a nudge, not a crime.
          n.shove((side > 0 ? -c : c) * 0.12, (side > 0 ? s : -s) * 0.12)
          this.g.talk.cry(n, 'gasp', 0.02)
          return true
        }
        if (!mine && v.mode === 'rail' && sp < 8) {
          // Drivers stand on the brakes, and whoever was in the way stumbles clear of the bumper.
          const out = Math.min(0.3, hx - Math.abs(side) + 0.1)
          n.shove((side > 0 ? -c : c) * out, (side > 0 ? s : -s) * out)
          this.g.traffic.brake(v)
          if (n.stunned <= 0 && !n.person.isChild)
            n.stunned = n.person.stagger(
              P.set(side > 0 ? -c : c, 0, side > 0 ? s : -s),
              0.25,
              'chest'
            )
          this.g.talk.cry(n, 'gasp', 0.5)
          return true
        }
        if (n.person.isChild) {
          // Children always leap aside.
          n.shove((side > 0 ? -c : c) * 0.4, (side > 0 ? s : -s) * 0.4)
          this.panic(n, v.position)
        } else {
          n.hurt(harm, mine ? 'player' : 'other', F, 'spine', {
            car: { speed: sp, out: side < 0 ? -1 : 1, by: v.body.handle }
          })
          this.g.sound.play('carHit', { at: n.pos, gain: Math.min(1.2, 0.5 + sp * 0.05) })
          if (sp > 4) {
            if (v.spec.class === 'car') this.g.sound.play('bodyMetal', { at: n.pos, gain: 0.7 })
            else this.g.sound.play('crashSmall', { at: n.pos, gain: 0.35 })
            v.damage(Math.min(0.03, sp * 0.001))
            if (v.mode === 'driven') {
              const l = v.body.linvel()
              const k = v.spec.class === 'bike' ? 0.72 : v.spec.class === 'heavy' ? 0.98 : 0.93
              v.body.setLinvel({ x: l.x * k, y: l.y, z: l.z * k }, true)
            }
          }
          if (mine) {
            this.g.camera.jolt(0.2)
            this.g.police.crime(
              n.team === 'police' ? 'hitCop' : n.alive ? 'runOver' : 'murder',
              n.pos
            )
          }
        }
        return true
      }
      if (f <= 0 || f > 2 + sp * 1.1 || Math.abs(side) > hx + 0.6) continue
      if (n.mood !== 'calm') continue
      if (sp < 4) {
        // Someone in front of a vehicle that creeps along steps out of its way without a fuss.
        if (v === player.vehicle || f > hz + 3 || Math.abs(side) > hx + 0.15 || playing) continue
        const way = side > 0 ? 1 : -1
        this.aside.set(n, { until: time + 0.7, x: -c * way, z: s * way })
        continue
      }
      // People make up their mind once, so you can read them and hit those who freeze.
      let w = this.wits.get(n)
      if (!w || time > w.until) {
        if (w?.shown) n.person.stop(w.shown === 1 ? 'startle' : 'dodge', 0.2)
        const left = f / sp
        const jump = leapDelay(sp, left, v === player.vehicle ? Math.random() : 0)
        // Whoever jumps late throws themselves flat. The others have time to run.
        const dive = jump > left * 0.25 && jump < 9
        w = { until: time + 3, jump: time + jump, way: side > 0 ? 1 : -1, dive, land: 0, shown: 0 }
        this.wits.set(n, w)
        this.g.talk.cry(n, v === player.vehicle && sp > 11 ? 'scream' : 'gasp', 0.4)
      }
      n.person.lookAt(P.copy(v.position).setY(v.position.y + 1))
      const h = Math.atan2(-c * w.way, s * w.way)
      if (time < w.jump) {
        n.halt(dt)
        // The head follows the vehicle at once. The body turns only when there is time to turn back.
        if (w.jump - time > 0.4) n.face(v.position.x, v.position.z, dt)
        // Only those who wait long enough to be seen flinch.
        if (!w.shown && w.jump - time > 0.15) {
          w.shown = 1
          n.person.play('startle')
        }
      } else if (!w.dive) {
        if (w.shown) n.person.stop('startle', 0.12)
        w.shown = 0
        // Part of the way they were going stays in the jump, so nobody spins on their heel.
        const x = Math.sin(h) + Math.sin(n.heading) * 0.6
        const z = Math.cos(h) + Math.cos(n.heading) * 0.6
        n.moveTo(n.pos.x + x * 3, n.pos.z + z * 3, 4.2, dt)
      } else if (w.shown < 2) {
        if (w.shown) n.person.stop('startle', 0.08)
        w.shown = 2
        w.land = time + 0.42
        n.person.play('dodge')
      } else this.dive(n, w, h, dt)
      return true
    }
    const w = this.wits.get(n)
    // A dive goes on to the ground even once the vehicle has passed.
    if (w?.shown === 2) {
      this.dive(n, w, n.heading, dt)
      return true
    }
    // The danger has passed, so the hands come down.
    if (w?.shown) {
      n.person.stop('startle', 0.3)
      w.shown = 0
    }
    const go = this.aside.get(n)
    if (!go || time > go.until || n.mood !== 'calm') return false
    if (this.walks.has(n)) {
      // They step sideways and walk on, so nobody turns back and forth before each bumper.
      n.shove(go.x * dt * SIDESTEP, go.z * dt * SIDESTEP)
      this.settle(n)
      return false
    }
    n.moveTo(n.pos.x + go.x * 2, n.pos.z + go.z * 2, 1.7, dt)
    return true
  }

  update(dt: number) {
    const { player, time, view } = this.g
    FRUSTUM.setFromProjectionMatrix(
      PV.multiplyMatrices(view.camera.projectionMatrix, view.camera.matrixWorldInverse),
      THREE.WebGLCoordinateSystem,
      view.camera.reversedDepth
    )
    this.space.fill()
    this.look()
    for (let i = this.all.length - 1; i >= 0; i--) {
      const n = this.all[i]
      if (n.gone) {
        this.forget(n)
        continue
      }
      // Riders move with their vehicle, which must not run them over.
      if (this.g.seats.has(n)) continue
      const d = n.pos.distanceTo(player.pos)
      if (
        !n.keep &&
        !this.g.life.owns(n) &&
        (d > 115 ||
          (d > 70 && !this.inView(n.pos)) ||
          (!n.alive && n.since > 25 && (d > 30 || !this.inView(n.pos))))
      ) {
        this.drop(n)
        continue
      }
      if (n.downFor === 0 && n.alive) {
        if (d < 3.5) this.flinch(n)
        if (this.road(n, dt)) {
          this.settle(n)
          n.update(dt)
          continue
        }
        if (n.reel(dt)) {
          n.update(dt)
          continue
        }
        if (n.act?.(dt)) {
          n.update(dt)
          continue
        }
        const k = this.walks.get(n)
        if (
          n.mood === 'calm' &&
          (this.g.talk.holds(n, dt) || this.g.riding.watched(n, dt) || this.g.life.moves(n, dt))
        ) {
          n.update(dt)
          continue
        }
        if (n.mood === 'calm') {
          if (this.g.police.phoning(n.pos)) n.halt(dt)
          else if (this.gaze(n, k, dt)) {
            n.update(dt)
            continue
          } else if (k) this.walk(n, k, dt)
          else this.stay(n, dt)
          if (d < 3.2 && player.speed < 0.4 && !k)
            n.person.lookAt(P.copy(player.pos).setY(player.pos.y + 1.6))
          else if (!this.g.talk.chatting(n)) n.person.lookAt(null)
        } else if (n.mood === 'flee') this.flee(n, dt)
        else if (n.mood === 'cower') {
          n.halt(dt)
          if (n.since > 9) this.rise(n)
        } else if (n.mood === 'hunt' && n.team === 'civilian') this.brawl(n, dt)
      }
      n.update(dt)
    }
    if (!this.enabled) return
    if (time > this.spawnAt && this.all.length < this.target * this.density()) {
      this.spawnAt = time + 0.15
      this.spawn()
    }
    if (time > this.stallAt) {
      this.stallAt = time + 1
      this.stalls()
    }
  }

  /** Whoever you run straight at sees it coming, and steps out of your way at the last moment. */
  private flinch(n: Npc) {
    const { player: p, time } = this.g
    if (p.inVehicle || p.speed < 3.2 || n.mood !== 'calm' || n.keep || n.act) return
    if (time < (this.dodged.get(n) ?? 0) || this.g.life.owns(n)) return
    const dx = n.pos.x - p.pos.x
    const dz = n.pos.z - p.pos.z
    const v = Math.hypot(p.vel.x, p.vel.z) || 1
    const ahead = (dx * p.vel.x + dz * p.vel.z) / v
    const side = (dx * p.vel.z - dz * p.vel.x) / v
    if (ahead < 0.3 || ahead > 1 + v * 0.35 || Math.abs(side) > 0.7) return
    this.dodged.set(n, time + 3)
    // Some see you too late.
    if (Math.random() < 0.2) return
    const way = side > 0 ? 1 : -1
    this.aside.set(n, { until: time + 0.45, x: (p.vel.z / v) * way, z: (-p.vel.x / v) * way })
    n.person.glance(P.copy(p.pos).setY(p.pos.y + 1.6))
    this.g.later(1.6, () => n.gone || n.person.glance(null))
    this.g.talk.cry(n, 'gasp', 0.35)
  }
  private readonly dodged = new WeakMap<Npc, number>()

  /** Whoever had to make room for a vehicle goes on from there, instead of stepping back in front of the next one. */
  private settle(n: Npc) {
    const p = this.places.get(n)
    if (p) {
      p.x = n.pos.x
      p.z = n.pos.z
      p.since = this.g.time
    }
    const k = this.walks.get(n)
    if (!k || k.with) return
    const { world: w } = this.g
    w.along(k.edge, THREE.MathUtils.clamp(k.s, 0, w.edgeLen[k.edge]), P2)
    const dx = n.pos.x - P2.x
    const dz = n.pos.z - P2.z
    k.now = THREE.MathUtils.clamp(dz * P2.dx - dx * P2.dz, -9, 9)
    k.keepAt = this.g.time + 3
    k.s = THREE.MathUtils.clamp(k.s + dx * P2.dx + dz * P2.dz, 0, w.edgeLen[k.edge])
  }

  /** Whoever stands about keeps their place. Pushed out of it, they step back once there is room. */
  private stay(n: Npc, dt: number) {
    const { time } = this.g
    let p = this.places.get(n)
    if (time > (this.checked.get(n) ?? 0)) {
      // A stall that loads late can close round someone. They step out of it.
      if (!n.keep && n.trapped) {
        this.places.delete(n)
        n.moveTo(n.pos.x + Math.sin(n.heading), n.pos.z + Math.cos(n.heading), 1, dt, true)
        return
      }
      this.checked.set(n, time + 2 + Math.random())
    }
    if (!p) {
      if (n.speed < 0.1) this.places.set(n, { x: n.pos.x, z: n.pos.z, h: n.heading, since: time })
      n.halt(dt)
      return
    }
    const off = Math.hypot(p.x - n.pos.x, p.z - n.pos.z)
    if (off < 0.22) p.since = time
    if (off > 6) {
      // Someone else has led them away.
      p = { x: n.pos.x, z: n.pos.z, h: n.heading, since: time }
      this.places.set(n, p)
    } else if (time - p.since > 1.1 && !this.space.taken(p.x, p.z, 0.05)) {
      n.moveTo(p.x, p.z, 0.9, dt)
      return
    }
    n.halt(dt)
    if (time - p.since < 0.1 || off < 0.5) n.turn(p.h, dt, 4)
  }

  /** When to look again whether someone who stands about has room. */
  private readonly checked = new WeakMap<Npc, number>()

  /** Puts something in the street that people stop to look at. */
  draw(at: THREE.Vector3, range: number, seconds: number) {
    const { time } = this.g
    const old = this.sights.find(s => s.at.distanceTo(at) < 4)
    if (old) {
      old.at.copy(at)
      old.range = Math.max(old.range, range)
      old.until = Math.max(old.until, time + seconds)
    } else if (this.sights.length < 8)
      this.sights.push({ at: at.clone(), range, until: time + seconds })
  }

  private lookAt = 0
  /** A few times a second, everyone calm takes in what goes on near them. */
  private look() {
    const { time, player, life, seats, police } = this.g
    if (time < this.lookAt) return
    this.lookAt = time + 0.3
    // Whoever lies on the ground draws a crowd, and so does a fight with you.
    for (const n of this.all)
      if (n.pos.distanceToSquared(player.pos) < 3600) {
        if (!n.alive || n.downFor > 1) this.draw(n.pos, 11, 3)
        else if (n.mood === 'hunt' && n.pos.distanceTo(player.pos) < 4) this.draw(n.pos, 15, 1.5)
      }
    for (let i = this.sights.length - 1; i >= 0; i--)
      if (time > this.sights[i].until) this.sights.splice(i, 1)
    if (!this.sights.length) return
    for (const n of this.all) {
      if (n.mood !== 'calm' || n.team !== 'civilian' || n.keep || n.act || n.downFor > 0) continue
      if (seats.has(n) || life.owns(n) || this.g.talk.partner === n) continue
      for (const s of this.sights) {
        const d = n.pos.distanceTo(s.at)
        const old = this.noticed.get(n)
        if (d > s.range || d < 0.5 || old === s) continue
        this.noticed.set(n, s)
        if (police.phoning(n.pos)) break
        const r = Math.random()
        const how = n.person.isChild || r < 0.3 ? 'pass' : r < 0.52 ? 'film' : 'stare'
        const from = time + 0.1 + Math.random() * 0.8
        this.gazes.set(n, { s, from, until: from + 4 + Math.random() * 7, how })
        break
      }
    }
  }

  /** Runs what someone does about a sight. Returns false when they carry on with their day. */
  private gaze(n: Npc, k: Walk | undefined, dt: number) {
    const q = this.gazes.get(n)
    if (!q) return false
    const { time } = this.g
    if (time < q.from) return false
    const d = n.pos.distanceTo(q.s.at)
    P.copy(q.s.at).setY(q.s.at.y + 1)
    if (time > q.until || (time > q.s.until && time > q.from + 2.5)) {
      this.gazes.delete(n)
      n.person.glance(null)
      if (q.how === 'film') n.person.stop('photo')
      // Nobody who comes upon a body walks on right through it. Most go back the way they came.
      if (k && d < 9 && !k.with && this.ahead(k, q.s.at, n))
        k.node = other(this.g.world, k.edge, k.node)
      return false
    }
    n.person.glance(P)
    if (q.how === 'pass' && (!k || d > 2.4)) return false
    if (d < 2.4) {
      // Too close for comfort.
      n.moveTo(n.pos.x * 2 - q.s.at.x, n.pos.z * 2 - q.s.at.z, 1.3, dt)
      return true
    }
    n.halt(dt)
    n.face(q.s.at.x, q.s.at.z, dt)
    if (q.how === 'film' && !n.person.playing('photo'))
      n.person.play('photo', { upper: true, loop: true, rate: 0.6 })
    return true
  }

  /** Whether a walk leads towards a point. */
  private ahead(k: Walk, at: THREE.Vector3, n: Npc) {
    const { world: w } = this.g
    w.along(k.edge, THREE.MathUtils.clamp(k.s, 0, w.edgeLen[k.edge]), P2)
    const on = k.node === w.edgeB[k.edge] ? 1 : -1
    return ((at.x - n.pos.x) * P2.dx + (at.z - n.pos.z) * P2.dz) * on > 0
  }

  /** How someone gets away: into hiding, or along the street they stand in. Out in the open they run straight. */
  private escape(n: Npc, from: THREE.Vector3): Flight {
    const { world: w, time } = this.g
    // Everyone has their own legs and their own fear.
    const fit = n.person.info.elder ? 0 : n.person.isChild ? 0.4 : (n.person.seed * 57) % 1
    const f: Flight = {
      k: null,
      pace: 3.4 + fit * 2.7,
      hide: Math.random() < 0.2 ? this.shelter(n, from) : null,
      until: time + 6,
      trip: Math.random() < 0.06 ? time + 0.6 + Math.random() * 3 : 1e9,
      stop: 8 + Math.random() * 8,
      told: this.heard.get(n) ?? 0,
      tellAt: time
    }
    const hit = w.nearestRoad(n.pos.x, n.pos.z, 14, e => w.edgeClass[e] <= ROAD.foot)
    if (f.hide || !hit) return f
    const away = (n.pos.x - from.x) * hit.dx + (n.pos.z - from.z) * hit.dz
    const side = (n.pos.x - hit.x) * hit.dz - (n.pos.z - hit.z) * hit.dx > 0 ? -1 : 1
    const node = away > 0 ? w.edgeB[hit.edge] : w.edgeA[hit.edge]
    f.k = { edge: hit.edge, node, s: hit.s, side, pace: f.pace, wide: 0.15 + Math.random() * 0.85 }
    return f
  }

  /** Which street someone who runs takes: any that leads away will do, so a crowd breaks up at every crossing. */
  private flight(edges: number[], k: Walk, from: THREE.Vector3) {
    const { world: w } = this.g
    const here = Math.hypot(w.nodes[k.node * 2] - from.x, w.nodes[k.node * 2 + 1] - from.z)
    const good = edges.filter(e => this.leads(e, k, from) > here + 3)
    if (good.length) return pick(good, Math.random())
    return edges.reduce(
      (a, b) => (this.leads(b, k, from) > this.leads(a, k, from) ? b : a),
      edges[0]
    )
  }

  /** How far from the danger a street ends when someone takes it from the crossing they have reached. */
  private leads(e: number, k: Walk, from: THREE.Vector3) {
    const { world: w } = this.g
    w.along(
      e,
      w.edgeA[e] === k.node ? Math.min(40, w.edgeLen[e]) : Math.max(0, w.edgeLen[e] - 40),
      P2
    )
    return Math.hypot(P2.x - from.x, P2.z - from.z)
  }

  /** Gets someone up again. Whoever had found cover walks off, and the others run while they can. */
  private rise(n: Npc) {
    const hid = !!this.flights.get(n)?.hide
    this.flights.delete(n)
    // They are on their feet before they set off.
    n.stunned = 0.7
    n.person.stop('fright')
    if (n.person.playing('cower')) n.person.play('unduck')
    if (!hid) {
      n.setMood('flee')
      return
    }
    this.fled.delete(n)
    n.setMood('calm')
    this.stroll(n)
  }

  /** The far side of a cart or a parked vehicle close by, for someone who would rather hide than run. */
  private shelter(n: Npc, from: THREE.Vector3) {
    let best: { x: number; z: number } | null = null
    let near = 13
    const consider = (x: number, z: number, room: number) => {
      const away = Math.hypot(x - from.x, z - from.z)
      const d = Math.hypot(x - n.pos.x, z - n.pos.z)
      if (d > near || away < 6) return
      const hx = x + ((x - from.x) / away) * room
      const hz = z + ((z - from.z) / away) * room
      if (this.space.taken(hx, hz, 0.35) || this.g.parkedAt(hx, hz, 0.25)) return
      if (this.g.solidAt(hx, hz, this.g.surface(hx, hz)) || this.g.occupancy.blocked(hx, hz)) return
      near = d
      best = { x: hx, z: hz }
    }
    for (const v of this.g.fleet.all)
      if (v.mode === 'rest' && v.spec.class !== 'bike' && Math.abs(v.speed) < 0.5)
        consider(v.position.x, v.position.z, v.spec.size.x / 2 + 0.55)
    for (const t of this.g.streamer.nearTiles())
      for (let i = 0; i < t.stalls.length; i += 4) consider(t.stalls[i], t.stalls[i + 2], 0.5)
    return best as { x: number; z: number } | null
  }

  /** Fear jumps from whoever runs past to those who saw nothing, but not for ever. */
  private spread(n: Npc, f: Flight, from: THREE.Vector3) {
    if (f.told > 1 || n.since > 6 || this.g.time < f.tellAt) return
    f.tellAt = this.g.time + 0.35
    for (const o of this.all) {
      if (o.mood !== 'calm' || o.team !== 'civilian' || o.keep || o.act || !o.alive) continue
      if (o.downFor > 0 || o.pos.distanceToSquared(n.pos) > 20 || this.g.life.owns(o)) continue
      if (this.g.seats.has(o)) continue
      if (Math.random() < 0.3) {
        this.panic(o, from, f.told + 1)
      } else if (!this.gazes.has(o)) {
        // Others stop and wonder what is going on over there.
        const t = this.g.time
        this.gazes.set(o, {
          s: { at: from, range: 0, until: t + 9 },
          from: t + Math.random() * 0.5,
          until: t + 3 + Math.random() * 5,
          how: Math.random() < 0.3 ? 'film' : 'stare'
        })
      }
    }
  }

  private flee(n: Npc, dt: number) {
    const from = this.fled.get(n) ?? this.g.player.pos
    if (n.since < this.freeze(n)) {
      n.halt(dt)
      n.face(from.x, from.z, dt)
      return
    }
    if (n.person.playing('startle')) n.person.stop('startle', 0.15)
    const { time } = this.g
    let f = this.flights.get(n)
    if (!f) {
      f = this.escape(n, from)
      this.flights.set(n, f)
    }
    this.spread(n, f, from)
    const l = n.pos.distanceTo(from)
    if (f.hide) {
      if (n.moveTo(f.hide.x, f.hide.z, f.pace, dt) < 0.45 || time > f.until) {
        n.setMood('cower')
        n.person.play('duck', { onDone: () => n.mood === 'cower' && n.person.play('cower') })
      }
      return
    }
    // Now and then somebody trips.
    if (time > f.trip && n.speed > 3.5) {
      f.trip = 1e9
      n.fall()
      this.g.sound.play(fallSound(this.g, n.pos.x, n.pos.z), { at: n.pos, gain: 0.5 })
      return
    }
    const tired = n.since > 9 ? 0.72 : 1
    const { k } = f
    if (k) {
      k.pace = f.pace * tired
      this.follow(n, k, dt, edges => this.flight(edges, k, from))
      // Whoever does not get on tries the other way, and then ducks where they are.
      if (time > (k.checkAt ?? 0)) {
        const went = Math.hypot(n.pos.x - (k.px ?? 1e9), n.pos.z - (k.pz ?? 1e9))
        k.checkAt = time + 0.9
        k.px = n.pos.x
        k.pz = n.pos.z
        k.held = went > 1.3 ? 0 : (k.held ?? 0) + 1
        if (k.held === 1) {
          k.wide = 0.2
          k.lookAt = 0
        } else if (k.held > 2) n.setMood('cower')
        if (n.mood === 'cower') n.person.play('cower')
      }
    } else {
      const a = Math.atan2(n.pos.x - from.x, n.pos.z - from.z) + Math.sin(n.person.seed * 91) * 0.7
      n.moveTo(n.pos.x + Math.sin(a) * 8, n.pos.z + Math.cos(a) * 8, f.pace * tired, dt)
    }
    if (n.since > f.stop && l > 32) {
      n.mood = 'calm'
      this.fled.delete(n)
      this.flights.delete(n)
      this.stroll(n)
    }
  }

  /** An angry local who fights with bare hands. */
  brawl(n: Npc, dt: number, damage = 7) {
    const { player: p, time } = this.g
    const d = n.pos.distanceTo(p.pos)
    if (p.inVehicle || d > 28 || n.since > 22) {
      n.person.guard = false
      if (n.team === 'civilian') n.setMood('flee')
      return
    }
    // One attacker comes in at a time. The others circle just out of reach.
    const mine =
      this.attacker === n ||
      !this.attacker?.alive ||
      this.attacker.mood !== 'hunt' ||
      time > this.attackerUntil
    if (mine && this.attacker !== n) {
      this.attacker = n
      this.attackerUntil = time + 3.5
    }
    const want = mine ? 1.05 : 2.6
    n.person.guard = d < 5
    if (d > want + 0.25) n.moveTo(p.pos.x, p.pos.z, d > 4 ? 4.6 : 2, dt)
    else {
      n.halt(dt)
      n.face(p.pos.x, p.pos.z, dt)
      if (mine) this.swing(n, damage)
    }
  }
  private attacker: Npc | null = null
  private attackerUntil = 0

  private readonly swings = new WeakMap<Npc, number>()

  /** One melee attack when ready. */
  swing(
    n: Npc,
    damage: number,
    action: 'punchL' | 'punchR' | 'kick' | 'swing' = Math.random() < 0.5 ? 'punchL' : 'punchR'
  ) {
    const { time, player, sound } = this.g
    if (time < (this.swings.get(n) ?? 0)) return
    this.swings.set(n, time + 0.85 + Math.random() * 0.7)
    n.person.play(action)
    sound.play('whoosh', { at: n.pos })
    this.g.talk.cry(n, 'effort', 0.45)
    this.g.combat.melee.incoming(n, ACTIONS[action].contact ?? 0.18)
    this.g.later(ACTIONS[action].contact ?? 0.18, () => {
      if (
        !n.alive ||
        n.downFor ||
        n.stunned > 0 ||
        n.pos.distanceTo(player.pos) > 1.7 ||
        player.inVehicle
      )
        return
      const through = this.g.combat.melee.meet(n)
      if (through < 1) {
        if (through) player.hurt(damage * through, n.pos, n.team === 'police' ? 'lathi' : 'beaten')
        return
      }
      player.strike(damage, n.pos, n.team === 'police' ? 'lathi' : 'beaten')
      sound.play(action === 'swing' ? 'lathi' : 'punch', { at: player.pos })
      this.g.camera.jolt(0.22)
    })
  }

  private density() {
    const { x, z } = this.g.player.pos
    const cv = this.g.world.coverAt(x, z)
    const busy =
      cv === COVER.urban
        ? 1
        : cv === COVER.suburb || cv === COVER.paved
          ? 0.7
          : cv === COVER.park
            ? 0.8
            : 0.25
    // The lanes of the bazaar are narrow, so they look just as full with a few people less than the old city's squares.
    return (
      busy *
      this.g.life.bustle *
      (inBazaar(x, z) ? 1.85 : inOldCity(x, z) ? 1.9 : 1) *
      (this.g.settings.quality === 'low' ? 0.65 : 1)
    )
  }

  private forget(n: Npc) {
    const i = this.all.indexOf(n)
    if (i >= 0) this.all.splice(i, 1)
    this.forgetPlans(n)
  }

  drop(n: Npc) {
    n.remove()
    this.forget(n)
  }

  clear(everyone = false) {
    for (const n of [...this.all]) if (everyone || !n.keep) this.drop(n)
    this.posts.clear()
  }
}
