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
import { COVER, inBazaar, inOldCity, ROAD } from '../world/data'
import { hash, pick } from '../world/rand'
import { SQUARES } from '../world/squares'
import type { Game } from './game'
import { fallSound } from './noises'
import { Npc } from './npc'
import { other } from './roads'
import type { Casting } from './talk/talk'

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
  lookAt?: number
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
  /** The streets that people who run have taken. Null for those in the open. */
  private readonly flights = new Map<Npc, Walk | null>()
  private readonly posts = new Map<string, Npc>()
  private readonly fled = new Map<Npc, THREE.Vector3>()
  target = 26
  enabled = true
  /** True while the world is hidden, so people may appear close by and in view. */
  private hidden = false
  private spawnAt = 0
  private stallAt = 0

  constructor(private readonly g: Game) {}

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

  /** Puts someone at the left side of a walker: a child who holds their hand, or a friend. */
  private bring(n: Npc, k: Walk, looks: LookId[]) {
    if (!looks.length) return
    const other = this.spawnNpc(pick(looks, Math.random()), n.pos.x, n.pos.z, n.heading)
    const { isChild } = other.person
    const side = isChild ? 0.46 : 0.8
    other.pos.x += Math.cos(n.heading) * side
    other.pos.z -= Math.sin(n.heading) * side
    this.manner(other)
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
      k.says?.person.stop('talk')
      return false
    }
    const { isChild } = n.person
    const side = isChild ? 0.46 : 0.8
    n.moveTo(
      adult.pos.x + c * side + s * 0.9,
      adult.pos.z - s * side + c * 0.9,
      Math.max(0.4, adult.speed * (near > side + 0.3 ? 1.25 : 1)),
      dt
    )
    if (!isChild) {
      this.converse(n, adult, k)
      return true
    }
    if (near > 0.95 || adult.pos.distanceTo(this.g.player.pos) > 30) this.letGo(n, adult)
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

  /** How far beside the middle of a street someone can walk at a place without brushing the houses. */
  private room(e: number, s: number, side: number) {
    const { world: w, occupancy } = this.g
    w.along(e, s, P2)
    let off = this.offset(e)
    for (; off > 0.3; off -= 0.35) {
      const o = (off + 0.4) * side
      if (!occupancy.blocked(P2.x - P2.dz * o, P2.z + P2.dx * o)) break
    }
    return Math.max(0, off) * side
  }

  private spawn() {
    const { world: w, player, people } = this.g
    if (people.group.children.length > MOST) return
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2
      // Most people belong to the streets round you, not to the far end of the quarter.
      const r = (this.hidden ? 5 : 18) + Math.random() ** 1.7 * 58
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
        this.g.solidAt(P.x, P.z, P.y - 1) ||
        this.g.occupancy.blocked(P.x, P.z)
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
    for (let i = 0; i < 140 && this.all.length < want; i++) this.spawn()
    this.hidden = false
  }

  /** Someone standing about, often with a friend to talk to. */
  private loiter(n: Npc, dx: number, dz: number, side: number) {
    n.heading = Math.atan2(dz * side, -dx * side)
    const r = Math.random()
    const cast =
      r < 0.62 && !n.person.isChild ? this.g.talk.casting(this.areaKind(n.pos.x, n.pos.z)) : null
    if (cast) {
      this.ring(cast, n.pos.x, n.pos.z, n.heading)
      this.drop(n)
      return
    }
    if (n.person.isChild) return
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
    n.person.play(what, { loop: true, upper })
  }

  /** Stands everyone in a chat in a ring, facing the middle. */
  private ring(cast: Casting, px: number, pz: number, heading: number) {
    const k = cast.looks.length
    const ring = k > 2 ? 0.75 : 0.53
    const x = px + Math.sin(heading) * ring
    const z = pz + Math.cos(heading) * ring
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
    this.walks.delete(n)
    this.fled.delete(n)
    this.flights.delete(n)
  }

  /** When a crowd may gasp together again. */
  private gaspAt = 0

  /** Sends people running from a point. A ceremony or a procession goes on when mild is set. */
  scare(at: THREE.Vector3, range: number, mild = false) {
    this.g.traffic.panic(at, range * 1.3)
    if (range > 60) this.g.talk.commentary.say('explosion')
    let near = 999
    let seen = 0
    for (const n of this.all) {
      const d = n.pos.distanceTo(at)
      if (d > range || !n.alive || n.team !== 'civilian' || n.keep || n.downFor > 0) continue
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

  private panic(n: Npc, from: THREE.Vector3) {
    this.walks.delete(n)
    this.fled.set(n, from.clone())
    this.flights.delete(n)
    n.person.guard = false
    n.person.stop()
    const cower = n.person.seed % 1 < 0.22 && n.pos.distanceTo(from) < 16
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
    // Step round the player instead of walking through them.
    const p = this.g.player
    if (!p.inVehicle) {
      const dx = n.pos.x - p.pos.x
      const dz = n.pos.z - p.pos.z
      const near = Math.hypot(dx, dz)
      if (near < 0.62 && Math.abs(p.speed) > 1.2) this.bump(n, dx / near, dz / near)
      if (near < 1.1 && near > 0.01) {
        const push = ((1.1 - near) * 2.6 * dt) / near
        n.shove(dx * push - dz * push, dz * push + dx * push)
      }
    }
    this.follow(n, k, dt, list => pick(list, Math.random()))
  }

  /** Moves someone along the edge of the streets. choose picks the street to take at a crossing. */
  private follow(n: Npc, k: Walk, dt: number, choose: (edges: number[]) => number) {
    const { world: w } = this.g
    const toB = k.node === w.edgeB[k.edge]
    k.s += (toB ? 1 : -1) * k.pace * dt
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
      k.edge = next
      k.node = other(w, next, k.node)
    }
    // Aim a little ahead on the pavement, so corners are cut naturally.
    const ahead = THREE.MathUtils.clamp(k.s + (toB ? 1.8 : -1.8), 0, w.edgeLen[k.edge])
    w.along(k.edge, ahead, O)
    if (this.g.time > (k.lookAt ?? 0)) {
      k.lookAt = this.g.time + 0.3
      k.off = this.room(k.edge, ahead, k.side)
    }
    let off = k.off ?? 0
    // A drunk weaves across half the pavement.
    if (n.person.gait === DRUNK) off += Math.sin(this.g.time * 0.8 + n.person.seed * 40) * 0.55
    const d = n.moveTo(O.x - O.dz * off, O.z + O.dx * off, k.pace, dt)
    if (d > 6) k.s -= (toB ? 1 : -1) * k.pace * dt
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

  /** Freezes or jumps clear of vehicles, and gets knocked down. Returns true while it moves the person. */
  private road(n: Npc, dt: number) {
    const { fleet, player, time } = this.g
    const playing = this.g.life.owns(n)
    for (const v of fleet.all) {
      // Drivers wait for a wedding or an accident. Only you can break it up.
      if (playing && v !== player.vehicle) continue
      const sp = Math.abs(v.speed)
      if (sp < 2.2) continue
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
      if (n.mood !== 'calm' || sp < 4) continue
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
        n.face(v.position.x, v.position.z, dt)
        // Only those who wait long enough to be seen flinch.
        if (!w.shown && w.jump - time > 0.15) {
          w.shown = 1
          n.person.play('startle')
        }
      } else if (!w.dive) {
        if (w.shown) n.person.stop('startle', 0.12)
        w.shown = 0
        n.moveTo(n.pos.x + Math.sin(h) * 3, n.pos.z + Math.cos(h) * 3, 4.2, dt)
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
    return false
  }

  update(dt: number) {
    const { player, time, view } = this.g
    FRUSTUM.setFromProjectionMatrix(
      PV.multiplyMatrices(view.camera.projectionMatrix, view.camera.matrixWorldInverse),
      THREE.WebGLCoordinateSystem,
      view.camera.reversedDepth
    )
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
        if (this.road(n, dt) || n.reel(dt)) {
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
          else if (k) this.walk(n, k, dt)
          else n.halt(dt)
          if (d < 3.2 && player.speed < 0.4 && !k)
            n.person.lookAt(P.copy(player.pos).setY(player.pos.y + 1.6))
          else if (!this.g.talk.chatting(n)) n.person.lookAt(null)
        } else if (n.mood === 'flee') this.flee(n, dt)
        else if (n.mood === 'cower') {
          n.halt(dt)
          if (n.since > 9) {
            n.person.stop('fright')
            if (n.person.playing('cower')) n.person.play('unduck')
            n.setMood('flee')
          }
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

  /** The way out for someone who runs: along the street they stand in, away from the danger. Null out in the open. */
  private escape(n: Npc, from: THREE.Vector3, pace: number): Walk | null {
    const { world: w } = this.g
    const hit = w.nearestRoad(n.pos.x, n.pos.z, 14, e => w.edgeClass[e] <= ROAD.foot)
    if (!hit) return null
    const away = (n.pos.x - from.x) * hit.dx + (n.pos.z - from.z) * hit.dz
    const side = (n.pos.x - hit.x) * hit.dz - (n.pos.z - hit.z) * hit.dx > 0 ? -1 : 1
    const node = away > 0 ? w.edgeB[hit.edge] : w.edgeA[hit.edge]
    return { edge: hit.edge, node, s: hit.s, side, pace }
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

  private flee(n: Npc, dt: number) {
    const from = this.fled.get(n) ?? this.g.player.pos
    if (n.since < this.freeze(n)) {
      n.halt(dt)
      n.face(from.x, from.z, dt)
      return
    }
    if (n.person.playing('startle')) n.person.stop('startle', 0.15)
    const dx = n.pos.x - from.x
    const dz = n.pos.z - from.z
    const l = Math.hypot(dx, dz) || 1
    const pace = 4.9 + (n.person.seed % 1) * 0.9
    let k = this.flights.get(n)
    if (k === undefined) {
      k = this.escape(n, from, pace)
      this.flights.set(n, k)
    }
    if (k)
      this.follow(n, k, dt, edges =>
        // Whatever leads farthest from the danger.
        edges.reduce((a, b) => (this.leads(b, k, from) > this.leads(a, k, from) ? b : a))
      )
    else {
      const a = Math.atan2(dx / l, dz / l) + Math.sin(n.person.seed * 91) * 0.7
      n.moveTo(n.pos.x + Math.sin(a) * 8, n.pos.z + Math.cos(a) * 8, pace, dt)
    }
    if (n.since > 11 && l > 40) {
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
    // The bazaars are the fullest streets in the city, and the rest of the old city comes close.
    return (
      busy *
      this.g.life.bustle *
      (inBazaar(x, z) ? 2.5 : inOldCity(x, z) ? 2 : 1) *
      (this.g.settings.quality === 'low' ? 0.65 : 1)
    )
  }

  private forget(n: Npc) {
    const i = this.all.indexOf(n)
    if (i >= 0) this.all.splice(i, 1)
    this.walks.delete(n)
    this.fled.delete(n)
    this.flights.delete(n)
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
