import * as THREE from 'three'
import type { Person } from '../people'
import type { Vehicle } from '../vehicles'
import { COVER } from '../world/data'
import { Driver, roomy } from './driver'
import type { Game } from './game'
import type { Npc } from './npc'
import { Officer, type Orders } from './officer'
import type { Harm } from './player'
import { other } from './roads'
import { store, type WeaponId } from './store'
import { Witness } from './witness'

export type Crime =
  | 'theft'
  | 'cruelty'
  | 'assault'
  | 'carjack'
  | 'runOver'
  | 'gunfire'
  | 'murder'
  | 'hitCop'
  | 'punchCop'
  | 'scripted'

/** What an officer carries. Constables bring revolvers and old bolt rifles, and the special force brings automatics. */
const sidearm = (stars: number, seed: number): WeaponId => {
  const r = (seed * 7.3) % 1
  if (stars >= 4) return r < 0.55 ? 'rifle' : 'smg'
  return r < 0.35 ? 'threenot' : r < 0.75 ? 'revolver' : 'pistol'
}

/** How much each crime adds. A star is lit for each threshold passed. */
const HEAT: Record<Crime, number> = {
  theft: 6,
  cruelty: 10,
  assault: 9,
  carjack: 16,
  runOver: 18,
  gunfire: 9,
  murder: 34,
  hitCop: 46,
  punchCop: 10,
  scripted: 0
}
const STARS = [14, 45, 95, 170, 280]
/** Patrol jeeps for each star count, and officers who fight on foot at once. */
const JEEPS = [0, 1, 2, 3, 4, 4]
/** Seconds between two jeeps, and seconds out of sight that end the search. A jeep you shake off from four stars on leaves a gap. */
const CALLS = [0, 5.7, 4.9, 4.1, 8, 7.5]
const SEARCH = [9, 16, 23, 30, 28, 30]
/** Seconds the helicopter stays over you before it turns back for fuel, and seconds until it returns. */
const FUEL = 32
const REFUEL = 34
/** Seconds an officer waits beside you, from the call to stop until the cuffs. */
const GIVE_UP = 5
/** The part of those seconds after which your hands go up. */
const HANDS = 2.6
/** Seconds the officer takes to put the cuffs on. */
const CUFFING = 1.6
/** How near an officer on the beat notices blows at the air, how many he puts up with, and for how long he remembers. */
const NOTICE = 8
const NERVE = 3
const REMEMBERS = 10

interface Unit {
  driver: Driver
  /** Officers still inside. */
  crew: number
  out: Officer[]
  /** chase: driving at the player. out: officers on foot. board: running back in. block: parked across the road. leave: going home. */
  state: 'chase' | 'out' | 'board' | 'block' | 'leave'
  since: number
  /** Seconds the jeep has stood still while chasing. */
  idle: number
  home: { x: number; z: number }
  /** When a boat crew may fire next. */
  fireAt: number
  /** Bodies of the officers inside, only near the player. */
  bodies: Person[]
}

/** What each star brings, told once a session as it lights up. */
const NEWS = [
  [
    'The Police Want You',
    'Officers come on foot and by jeep. Get out of their sight to lose them.'
  ],
  ['Two Stars', 'Jeeps ram you now. Armed people get shot at.'],
  ['Three Stars', 'Officers shoot on sight. Keep moving, or fight from cover.'],
  [
    'Four Stars',
    'The special force joins in. Smash through the barrier beside a roadblock, or turn off.'
  ],
  ['Five Stars', 'A helicopter follows you. Hide under a roof, or break away while it refuels.']
]

/** Explains a death in one sentence, with what to try next time. */
export function whyDead(harm: Harm, stars: number) {
  switch (harm) {
    case 'police':
      return stars >= 3
        ? 'The police shot you. From three stars they fire on sight, so break away early.'
        : 'The police shot you. Put the gun away at two stars, and they hold their fire.'
    case 'shot':
      return 'A gunman shot you. Fight from cover, or wear armour.'
    case 'blast':
      return 'An explosion caught you. A burning vehicle blows up within seconds.'
    case 'fire':
      return 'You burned. Step out of the flames at once.'
    case 'crash':
      return 'You crashed too hard. Brake before you hit something solid.'
    case 'jump':
      return 'You jumped out at speed. Slow down first.'
    case 'runOver':
      return 'A vehicle ran you over.'
    case 'drowned':
      return 'You ran out of air under water.'
    case 'dog':
      return 'A dog got the better of you. Food calms them.'
    case 'beaten':
      return 'You lost a fist fight. Block, or walk away.'
    default:
      return 'You fell too far.'
  }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const P = new THREE.Vector3()
const Q = new THREE.Vector3()
const M = new THREE.Matrix4()
const R = new THREE.Quaternion()
const SCALE = new THREE.Vector3()
const SPOT = { x: 0, z: 0, dx: 0, dz: 1 }

/** The wanted level and the officers who answer it. */
export class Police {
  heat = 0
  stars = 0
  private units: Unit[] = []
  /** Officers whose jeep is gone, and constables on the beat. */
  private readonly loose: Officer[] = []
  private readonly beat: Officer[] = []
  private unseen = 0
  private told = false
  private callAt = 0
  /** Until this time, bystanders tell officers where you are. */
  private tipped = 0
  private beatAt = 0
  private blockAt = 0
  private shoutAt = 0
  private cuffs = 0
  /** Seconds left to give up before officers use the lathi. */
  patience = 0
  private heli: {
    v: Vehicle
    angle: number
    fireAt: number
    burst: number
    at: THREE.Vector3
    heading: number
    speed: number
    /** Seconds of fuel left over you. Below 0 it flies home and looks away. */
    fuel: number
  } | null = null
  private heliAt = 0
  /** Whether the last hunt ended because they lost you, and not with an arrest or a death. */
  escaped = false
  /** Where you were last seen. */
  readonly lastSeen = new THREE.Vector3()
  /** Which way you went then, and how fast. */
  private lastWay = 0
  private lastPace = 0
  /** Missions can switch off the normal response. */
  enabled = true
  /** Stars can't fall below this while a mission holds them. */
  floor = 0

  /** The clothes and vehicle in the description. */
  /** The highest star whose meaning was explained. */
  private news = 0
  /** How the last arrest came about, for the end card. */
  caught = ''

  private wantedLook = ''
  private wantedRide: Vehicle | null = null
  private readonly witness: Witness

  constructor(private readonly g: Game) {
    this.witness = new Witness(g)
  }

  /** Reports something the player did. Officers act on what they see or hear. Quiet crimes need a caller. */
  crime(c: Crime, at: THREE.Vector3) {
    if (!this.enabled || this.g.safe) return
    if (c === 'carjack' || c === 'theft') this.g.talk.commentary.say('steal')
    const watched = this.beat.some(
      o => o.up && o.n.pos.distanceTo(at) < 48 && this.g.clearView(o.n.pos, at)
    )
    const loud = c === 'murder' || c === 'hitCop' || c === 'punchCop' || c === 'gunfire'
    if (watched || loud || this.stars || this.sees()) {
      this.add(c)
      // A constable who sees it happen, or feels it, steps in at once.
      if (watched || c === 'punchCop') this.first()
      return
    }
    const place = this.g.player.pos.clone()
    const ride = this.g.player.ridden
    this.witness.look(at, c === 'theft' || c === 'carjack' ? null : at, () => {
      this.add(c)
      this.first()
      // The caller describes what they saw, not where you went since.
      this.lastSeen.copy(place)
      this.wantedRide = ride
    })
  }

  private add(c: Crime) {
    // Fists and sticks alone never bring the jeeps: a street fight stays at one star. Bare hands on an officer end at
    // two, because at three they shoot.
    const cap =
      c === 'punchCop'
        ? STARS[2] - 1
        : c === 'assault' && !this.g.combat.dangerous
          ? STARS[1] - 1
          : 330
    const top = Math.max(this.heat, cap)
    this.heat = Math.min(top, this.heat + HEAT[c] * (this.stars ? 0.7 : 1))
    this.unseen = 0
    this.spotted()
    this.count()
  }

  /** Reports a blow at someone. A bare hand on an officer weighs less than a weapon, unless it kills. */
  struck(n: Npc) {
    const cop = n.team === 'police'
    const bare = this.g.combat.current === 'fists'
    this.crime(!n.alive ? 'murder' : !cop ? 'assault' : bare ? 'punchCop' : 'hitCop', n.pos)
  }

  /** A swing that met nobody. An officer on the beat close by turns round and warns you, then loses patience. */
  swung() {
    const { player, time, talk } = this.g
    if (!this.enabled || this.g.safe || this.stars) return
    const o = this.beat.find(k => k.up && k.far < NOTICE && this.g.clearView(k.n.pos, player.pos))
    if (!o) return
    if (time - this.warnedAt > REMEMBERS) this.swings = 0
    this.warnedAt = time
    this.swings++
    o.n.setMood('calm')
    if (this.swings === 1) {
      if (!talk.react(o.n, 'insult', { main: true, loud: 1.4, stop: 4 })) talk.hold(o.n, 4)
      o.n.person.play('argue', { upper: true })
    } else talk.hold(o.n, 4)
    if (this.swings > NERVE) {
      this.swings = 0
      this.add('assault')
      this.first()
    }
  }
  private warnedAt = -99
  private swings = 0

  /** Lights the first star. */
  private first() {
    this.heat = Math.max(this.heat, STARS[0] + 1)
    this.count()
  }

  /** Officers note where you are, what you wear, and what you drive. */
  private spotted() {
    const { player } = this.g
    this.lastSeen.copy(player.pos)
    this.lastWay = player.vehicle?.heading ?? player.heading
    this.lastPace = Math.abs(player.vehicle?.speed ?? player.speed)
    this.wantedLook = this.g.economy.wardrobe.signature(player.hero)
    this.wantedRide = player.vehicle
  }

  /** True when you no longer match the description: other clothes, or another vehicle than the one they look for. */
  get disguised() {
    const { player } = this.g
    if (this.unseen < 2) return false
    return (
      this.g.economy.wardrobe.signature(player.hero) !== this.wantedLook ||
      (player.inVehicle && !!player.vehicle && player.vehicle !== this.wantedRide)
    )
  }

  /** Whether this person is on the phone to the police, so the crowd leaves them standing. */
  phoning(at: THREE.Vector3) {
    return this.witness.at === at
  }

  /** Sets the wanted level outright. */
  set(stars: number) {
    this.heat = stars ? STARS[stars - 1] + 1 : 0
    this.unseen = 0
    this.spotted()
    this.count()
  }

  private count() {
    const { time, sound } = this.g
    const n = Math.max(this.floor, STARS.filter(t => this.heat >= t).length)
    if (n > this.stars) {
      sound.play('wantedUp')
      if (n > this.news && !this.g.missions.active) {
        this.news = n
        this.g.notify(NEWS[n - 1][0], NEWS[n - 1][1], 'bad')
      }
      this.tipped = Math.max(this.tipped, time + (this.stars ? 5 : 11))
      if (!this.stars) {
        // They know already, so the call no longer matters.
        this.witness.stop()
        this.callAt = time + 1.5
        this.patience = 5
        for (const o of this.beat.splice(0)) {
          o.n.mood = 'hunt'
          this.loose.push(o)
        }
      }
      if (n >= 5) {
        this.heliAt = time + 6
        this.heavyAt = Math.max(this.heavyAt, time + 25)
      }
      if (n >= 4) this.blockAt = Math.min(this.blockAt, time + 8)
    }
    if (n === 0 && this.stars > 0) {
      this.escaped = true
      this.standDown()
    }
    this.stars = n
    store.set({ wanted: n })
  }

  /** Every officer on foot. */
  private *feet() {
    for (const u of this.units) yield* u.out
    yield* this.loose
  }

  /** Whether police stand so close that nobody would believe they gave up. */
  private beside() {
    const p = this.g.player.pos
    for (const u of this.units) if (u.driver.v.position.distanceTo(p) < 22) return true
    for (const o of this.feet()) if (o.up && o.far < 22) return true
    return false
  }

  /** Whether any officer has eyes on the player. */
  private sees() {
    const p = this.g.player.pos
    // Someone who no longer fits the description must come close to be recognised.
    const eye = this.disguised ? 0.25 : 1
    for (const u of this.units)
      if (
        u.crew &&
        u.driver.v.position.distanceTo(p) < 60 * eye &&
        this.g.clearView(u.driver.v.position, p)
      )
        return true
    for (const o of this.feet())
      if (o.up && o.far < 45 * eye * this.g.combat.stealth.shown && this.g.clearView(o.n.pos, p))
        return true
    if (this.heli && this.heli.fuel > 0) {
      const h = this.heli.v.position
      if (
        Math.hypot(h.x - p.x, h.z - p.z) < 75 * eye &&
        this.g.clearView(P.copy(h).setY(h.y - 2), p)
      )
        return true
    }
    return false
  }

  /** True while officers have the player covered and the player holds still. */
  /** Whether an officer sees you, or did a moment ago. */
  get watching() {
    return this.unseen < 2.5
  }

  /** What to press while an arrest is under way. */
  get prompt() {
    if (this.grip && this.g.player.inVehicle)
      return this.g.player.vehicle?.spec.class === 'bike'
        ? 'An officer has hold of your bike. Hold {W} to ride off'
        : 'An officer has your door. Hold {W} to drive off'
    if (!this.arresting)
      return this.g.time < this.grabAt - 4.8 ? 'An officer has hold of you. Keep running' : ''
    if (this.cuffing) return ''
    const left = Math.max(1, Math.ceil(GIVE_UP - this.cuffs))
    if (this.g.player.inVehicle) return `Drive off, or keep still to give up: ${left}`
    if (this.g.player.state === 'down') return 'An officer has you on the ground'
    return this.g.economy.street.offer() || `Walk off, or keep still to give up: ${left}`
  }

  get arresting() {
    return this.cuffs > 0.2 || !!this.cuffing
  }

  /** A jeep on the road at a point, facing the player or across the road. */
  private jeep(x: number, z: number, heading: number, state: Unit['state']) {
    const { fleet, night, ground, time } = this.g
    const v = fleet.spawn('police', x, ground.at(x, z) + 0.3, z, heading, {
      mode: state === 'block' ? 'rest' : 'driven'
    })
    v.siren = true
    v.lights = night > 0.3
    const d = new Driver(this.g, v)
    d.nerve = Math.min(1, 0.82 + this.stars * 0.05)
    d.pace = 2.3 + Math.min(3, this.stars) * 0.3
    const u: Unit = {
      driver: d,
      crew: this.stars >= 3 ? 3 : 2,
      out: [],
      state,
      since: time,
      idle: 0,
      home: { x, z },
      fireAt: 0,
      bodies: []
    }
    this.units.push(u)
    return u
  }

  /** True while the player is out on a lake, where jeeps are no use. */
  private get afloat() {
    const { player, world: w } = this.g
    const cls = player.vehicle?.spec.class
    return (cls === 'boat' || player.state === 'swim') && w.shoreAt(player.pos.x, player.pos.z) < -8
  }

  /** Sends a police boat from open water behind the camera or far across the lake. */
  private launch() {
    const { world: w, player, view, fleet, time, night } = this.g
    const look = view.camera.getWorldDirection(Q)
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 70 + Math.random() * 90
      const [dx, dz] = [Math.sin(a), Math.cos(a)]
      const [x, z] = [player.pos.x + dx * r, player.pos.z + dz * r]
      if (w.shoreAt(x, z) > -9 || !this.free(x, z)) continue
      if (dx * look.x + dz * look.z > 0.3 && r < 130) continue
      // The same lake, not one behind a dam.
      if (Math.abs(w.waterLevel(x, z) - w.waterLevel(player.pos.x, player.pos.z)) > 0.5) continue
      let open = true
      for (let k = 0.1; k < 1; k += 0.1)
        if (w.shoreAt(player.pos.x + dx * r * k, player.pos.z + dz * r * k) > 0) open = false
      if (!open) continue
      const v = fleet.spawn('policeBoat', x, w.waterLevel(x, z), z, a + Math.PI, { mode: 'driven' })
      v.siren = true
      v.lights = night > 0.3
      const d = new Driver(this.g, v)
      d.nerve = Math.min(1, 0.8 + this.stars * 0.05)
      this.units.push({
        driver: d,
        crew: 2,
        out: [],
        state: 'chase',
        since: time,
        idle: 0,
        home: { x, z },
        fireAt: time + 3,
        bodies: []
      })
      return
    }
  }

  /** Works a police boat: closes in, comes alongside, and fires when the law allows it. */
  private patrolBoat(u: Unit, o: Orders, dt: number) {
    const { player, time, combat, sound } = this.g
    const { v } = u.driver
    const run = player.vehicle ? Math.abs(player.vehicle.speed) : 0
    u.driver.ram = this.stars >= 3
    u.driver.gap = 6
    u.driver.update(dt, o.goal.x, o.goal.z, run)
    const d = v.position.distanceTo(player.pos)
    if (!o.lethal || !o.seen || d > 45 || time < u.fireAt) return
    u.fireAt = time + 0.9 + Math.random() * 1.4
    P.copy(v.position).setY(v.position.y + 2)
    if (!this.g.clearView(v.position, player.pos)) return
    combat.volley(P, player.pos, 0.06)
    sound.play('pistol', { at: v.position })
  }

  private free(x: number, z: number) {
    for (const v of this.g.fleet.all)
      if (Math.hypot(v.position.x - x, v.position.z - z) < 7) return false
    return true
  }

  /** Sends a jeep from a street out of sight. While they search, it comes to where you were last seen, not to you. */
  private dispatch(evading: boolean) {
    const { world: w, player, view } = this.g
    const to = evading ? this.lastSeen : player.pos
    // Nobody searches a place you left long ago, and no jeep turns up beside you by chance.
    if (evading && to.distanceTo(player.pos) > 230) return
    const least = evading ? 90 : 42
    const look = view.camera.getWorldDirection(Q)
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 48 + Math.random() * (40 + i * 3)
      const [dx, dz] = [Math.sin(a), Math.cos(a)]
      const hit = w.nearestRoad(to.x + dx * r, to.z + dz * r, 40, e => roomy(w, e))
      if (!hit || Math.hypot(hit.x - player.pos.x, hit.z - player.pos.z) < least) continue
      if (!this.free(hit.x, hit.z)) continue
      // It must not pop up in front of you: either behind the camera or hidden by buildings.
      const ahead = dx * look.x + dz * look.z > 0.25
      if (
        ahead &&
        this.g.clearView(player.pos, P.set(hit.x, this.g.ground.at(hit.x, hit.z), hit.z))
      )
        continue
      const toward = (to.x - hit.x) * hit.dx + (to.z - hit.z) * hit.dz > 0 ? 1 : -1
      this.jeep(hit.x, hit.z, Math.atan2(hit.dx * toward, hit.dz * toward), 'chase')
      return
    }
  }

  /** The place on the player's own road a given distance ahead, taking the straightest way at each junction. */
  private ahead(v: Vehicle, metres: number) {
    const { world: w } = this.g
    const at = w.nearestRoad(v.position.x, v.position.z, 14, e => roomy(w, e))
    if (!at) return null
    let edge = at.edge
    const fwd = Math.sin(v.heading) * at.dx + Math.cos(v.heading) * at.dz >= 0
    let node = fwd ? w.edgeB[edge] : w.edgeA[edge]
    let left = metres - (fwd ? w.edgeLen[edge] - at.s : at.s)
    for (let hops = 0; left > 0 && hops < 40; hops++) {
      const from = other(w, edge, node)
      const way = Math.atan2(
        w.nodes[node * 2] - w.nodes[from * 2],
        w.nodes[node * 2 + 1] - w.nodes[from * 2 + 1]
      )
      let next = -1
      let best = 0.2
      for (const e of w.edgesAt(node)) {
        if (e === edge || !roomy(w, e)) continue
        const m = other(w, e, node)
        const a = Math.atan2(
          w.nodes[m * 2] - w.nodes[node * 2],
          w.nodes[m * 2 + 1] - w.nodes[node * 2 + 1]
        )
        if (Math.cos(a - way) > best) {
          best = Math.cos(a - way)
          next = e
        }
      }
      if (next < 0) return null
      edge = next
      node = other(w, edge, node)
      left -= w.edgeLen[edge]
    }
    if (w.deck[edge]) return null
    // What is left over counts back from the far node.
    const s = w.edgeB[edge] === node ? w.edgeLen[edge] + left : -left
    w.along(edge, s, SPOT)
    return { ...SPOT, half: w.edgeWidth[edge] / 2 }
  }

  /** Parks jeeps and barricades across the road ahead of a fleeing vehicle, out of sight when there is a bend. */
  private roadblock() {
    const v = this.g.player.vehicle
    if (!v) return false
    for (const far of [120, 150, 180, 210]) {
      const at = this.ahead(v, far)
      if (!at || Math.hypot(at.x - v.position.x, at.z - v.position.z) < 75) continue
      const { x, z, dx, dz, half } = at
      if (
        (far < 200 && this.g.clearView(v.position, P.set(x, this.g.ground.at(x, z), z))) ||
        !this.free(x, z)
      )
        continue
      const across = Math.atan2(dx, dz) + Math.PI / 2
      // Jeeps close one side of the road, or both sides of a wide one. Only light barriers stand in the gap.
      const side = Math.random() < 0.5 ? -1 : 1
      const wide = half > 5.5
      const off = wide ? half - 2.4 : Math.max(0.8, half - 2.2)
      for (const s of wide ? [-1, 1] : [side])
        this.deploy(this.jeep(x + dz * off * s, z - dx * off * s, across + s * 0.2, 'block'))
      for (const o of wide ? [-0.9, 0.9] : [-side * (half - 0.8), -side * (half - 2.6)])
        this.g.debris.barricade(x + dz * o - dx * 4, z - dx * o - dz * 4, across)
      return true
    }
    return false
  }

  /** Puts a unit's officers on the street. */
  private deploy(u: Unit) {
    const v = u.driver.v
    // They climb out from their seats by the doors, so nobody appears from nowhere.
    const inside = u.bodies.splice(0)
    const leave = (i: number) => {
      const seat = Math.min(i, 1, v.spec.seats.length - 1)
      let p = inside[i]
      if (!p) {
        p = this.g.people.create(this.stars >= 4 ? 'armed' : 'constable')
        v.seatMatrix(seat, M)
        M.decompose(p.root.position, p.root.quaternion, SCALE)
      }
      u.out.push(this.enlist(this.g.owners.alight(p, v, seat)))
    }
    for (let i = 0; i < u.crew; i++)
      if (i < 2) leave(i)
      // The third one follows by the same door once it is free.
      else this.g.later(0.9, () => this.units.includes(u) && !v.dead && leave(i))
    u.crew = 0
    if (u.state !== 'block') u.state = 'out'
    u.since = this.g.time
    v.engineOn = false
    v.input.throttle = 0
    v.input.handbrake = true
    this.g.sound.play('doorJeepOpen', { at: v.position })
  }

  /** At five stars one officer at a time brings a minigun, and the next comes a minute after he falls. */
  private gunner() {
    const { time } = this.g
    if (this.heavy && !this.heavy.gone && this.heavy.alive) {
      this.heavyAt = time + 60
      return false
    }
    return this.stars >= 5 && time > this.heavyAt
  }
  private heavy: Npc | null = null
  private heavyAt = 0

  private officer(x: number, z: number, heading: number) {
    const heavy = this.stars >= 4
    return this.enlist(this.g.crowd.spawnNpc(heavy ? 'armed' : 'constable', x, z, heading))
  }

  /** Makes someone an officer who hunts you, with the arms that your stars call for. */
  private enlist(n: Npc) {
    n.team = 'police'
    n.keep = true
    n.health = 75 + this.stars * 10
    const gunner = this.gunner()
    if (gunner) n.health = 240
    n.armed = this.stars >= 2
    n.mood = 'hunt'
    this.g.combat.arm(
      n.person,
      `cop${n.person.seed}`,
      gunner ? 'minigun' : n.armed ? sidearm(this.stars, n.person.seed) : 'lathi'
    )
    if (gunner) this.heavy = n
    return new Officer(this.g, n)
  }

  update(dt: number) {
    const { player, time, combat } = this.g
    const p = player.pos
    this.patrol()
    this.witness.update(dt)
    if (this.stars === 0) {
      this.heat = Math.max(0, this.heat - dt * 0.8)
      this.goHome(dt)
      return
    }
    // People point the way until the first officers get there, so nobody walks off before the chase began.
    const seen = this.sees() || (time < this.tipped && !this.disguised)
    if (seen) {
      this.unseen = 0
      this.spotted()
    } else {
      // They look for the wrong person, so the search dies down sooner.
      const hidden = this.disguised
      this.unseen += dt * (hidden ? 2.5 : 1)
      if (hidden && !this.told) {
        this.told = true
        this.g.notify(
          'They Lost Your Description',
          'Stay calm and keep away from officers.',
          'good'
        )
      }
    }
    const evading = this.unseen > 2
    store.set({ evading })
    if (this.unseen > SEARCH[this.stars] && !this.floor && !this.beside()) {
      this.heat = 0
      this.count()
      store.set({ evading: false })
      if (!this.g.missions.active)
        this.g.notify('You Lost Them', 'The police gave up the search.', 'good')
      return
    }
    this.muster(evading)
    const lethal = this.stars >= 3 || (this.stars >= 2 && combat.dangerous)
    const orders: Orders = {
      stars: this.stars,
      seen: !evading,
      goal: evading ? this.lastSeen : p,
      slot: 0,
      of: 0,
      lethal
    }
    // The closest officers take the front places.
    const feet = [...this.feet()].filter(o => o.up).sort((a, b) => a.far - b.far)
    orders.of = feet.length
    const busy = new Set<Officer>()
    for (const u of this.units) this.drive(u, orders, busy, dt)
    const hand = this.shackle(dt) ?? this.haul(feet, dt)
    if (hand) busy.add(hand)
    feet.forEach((o, i) => {
      orders.slot = i
      if (!busy.has(o)) o.update(orders, dt)
    })
    if (!hand) this.arrest(feet, lethal, dt)
    this.fly(orders, dt)
    const lead = this.units.find(u => u.driver.v.siren && u.crew && !u.driver.v.dead)
    this.g.sound.siren(!!lead, lead ? lead.driver.v.position : null)
    if (seen && time > this.shoutAt && feet.length && feet[0].far < 16 && !this.g.missions.active) {
      this.shoutAt = time + 9 + Math.random() * 5
      this.g.talk.react(feet[0].n, 'chase', { main: true, loud: 1.5 })
    }
  }

  /** Keeps enough jeeps coming and clears the ones left behind. */
  private muster(evading: boolean) {
    const { player, time } = this.g
    this.units = this.units.filter(u => {
      const d = u.driver.v.position.distanceTo(player.pos)
      const spent = u.driver.v.dead || (u.state === 'block' && d > 230)
      if (d > 320 || (spent && d > 70)) {
        this.scrap(u)
        return false
      }
      return true
    })
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const o = this.loose[i]
      if (o.n.gone || !o.n.alive || o.far > 130) {
        o.n.keep = false
        this.loose.splice(i, 1)
      }
    }
    const active = this.units.filter(
      u => u.state !== 'block' && !u.driver.v.dead && (u.crew > 0 || u.out.some(o => o.n.alive))
    ).length
    if (active < JEEPS[this.stars] && time > this.callAt) {
      this.callAt = time + CALLS[this.stars]
      if (!this.afloat) this.dispatch(evading)
      else if (
        this.units.filter(u => u.driver.v.kind === 'policeBoat').length < Math.min(3, this.stars)
      )
        this.launch()
    }
    const v = player.vehicle
    if (
      this.stars >= 4 &&
      v &&
      v.spec.class !== 'boat' &&
      v.spec.class !== 'air' &&
      v.speed > 9 &&
      time > this.blockAt
    ) {
      this.blockAt = time + (this.roadblock() ? 26 : 2)
    }
  }

  private drive(u: Unit, o: Orders, busy: Set<Officer>, dt: number) {
    const { player, time } = this.g
    const v = u.driver.v
    for (let i = u.out.length - 1; i >= 0; i--)
      if (u.out[i].n.gone || !u.out[i].n.alive) {
        u.out[i].n.keep = false
        u.out.splice(i, 1)
      }
    if (v.dead || v === player.vehicle) {
      this.loose.push(...u.out.splice(0))
      return
    }
    if (v.spec.class === 'boat') {
      this.patrolBoat(u, o, dt)
      return
    }
    const run = player.inVehicle
      ? Math.abs(player.vehicle?.speed ?? 0)
      : player.state === 'riding'
        ? player.speed
        : 0
    const d = v.position.distanceTo(o.goal)
    if (u.state === 'block') {
      if (v.mode !== 'rest') v.mode = 'rest'
      // The crew holds the line until you come close.
      if (d > 38)
        for (const k of u.out)
          if (k.up) {
            busy.add(k)
            k.n.halt(dt)
            k.n.face(player.pos.x, player.pos.z, dt)
          }
      // Once the player is past, or has turned off, the roadblock joins the chase.
      const past =
        (v.position.x - player.pos.x) * Math.sin(player.heading) +
        (v.position.z - player.pos.z) * Math.cos(player.heading)
      if ((past < 0 && d > 25 && run > 5) || (time - u.since > 30 && d > 60)) {
        u.state = 'board'
        u.since = time
      }
    }
    if (u.state === 'out') {
      if (v.mode !== 'rest' && Math.abs(v.speed) < 0.4) v.mode = 'rest'
      const near = Math.min(...u.out.map(k => k.far), 999)
      // The player drove off, so everyone runs back to the jeep.
      if (time - u.since > 1 && ((run > 5 && near > 7) || near > 45)) {
        u.state = 'board'
        u.since = time
      }
    }
    if (u.state === 'board') {
      let left = 0
      u.out.forEach((k, i) => {
        if (!k.up) return
        const at = k.n.pos.distanceTo(v.position)
        if (at > 60) return
        left++
        busy.add(k)
        const seat = v.spec.seats[Math.min(i, v.spec.seats.length - 1)]
        P.copy(seat.door).applyQuaternion(v.quaternion).add(v.position)
        if (!k.board(P.x, P.z, dt) && at > 2.2) return
        this.g.crowd.drop(k.n)
        u.crew++
        left--
      })
      u.out = u.out.filter(k => !k.n.gone)
      if ((!left || time - u.since > 9) && u.crew) {
        this.loose.push(...u.out.splice(0))
        u.state = 'chase'
        u.since = time
        this.g.sound.play('doorJeepClose', { at: v.position })
      } else if (!left && !u.crew) u.state = 'out'
      return
    }
    if (u.state !== 'chase') return
    if (v.mode === 'rest') {
      v.mode = 'driven'
      v.engineOn = true
    }
    u.driver.ram = this.stars >= 2 && player.inVehicle
    u.driver.gap = u.driver.ram ? 0 : 7
    const to = o.seen ? o.goal : this.guess(this.units.indexOf(u))
    u.driver.update(dt, to.x, to.z, run)
    // Stuck behind another jeep, a cart, or a cow: they get out and run.
    u.idle = Math.abs(v.speed) < 1.5 && time - u.since > 3 ? u.idle + dt : 0
    const near = d < 17 && Math.abs(v.speed) < 4
    if (run < 5 && (near || v.health < 0.25 || (u.idle > 1.6 && d < 90))) {
      u.idle = 0
      this.deploy(u)
    }
  }

  /** Where a jeep looks for you: on along the way you were going, each one a little to another side. */
  private guess(n: number) {
    // In steps, so the driver does not plan a new route in every frame.
    const far = Math.min(240, Math.floor(this.unseen / 4) * 4 * this.lastPace * 0.8)
    const a = this.lastWay + (n - (this.units.length - 1) / 2) * 0.6
    return Q.set(
      this.lastSeen.x + Math.sin(a) * far,
      this.lastSeen.y,
      this.lastSeen.z + Math.cos(a) * far
    )
  }

  /** Hold still with an officer beside you and you are arrested. Move or fight, and the lathis come out. */
  private arrest(feet: Officer[], lethal: boolean, dt: number) {
    const { player, combat } = this.g
    const v = player.vehicle
    const reach = v ? v.spec.size.x / 2 + 1.7 : 2
    const held =
      feet.some(o => o.far < reach) ||
      this.units.some(
        u =>
          u.driver.v.spec.class === 'boat' &&
          !u.driver.v.dead &&
          u.driver.v.position.distanceTo(player.pos) < 9
      )
    const still = (v ? Math.abs(v.speed) : player.speed) < 0.8 && !combat.busy && !player.aiming
    if (held && !still) this.patience -= dt * 2
    else if (held) this.patience -= dt * 0.25
    const down = player.state === 'down'
    if (held && (still || down) && !(lethal && combat.dangerous && !down))
      // A rider on an animal is harder to get hold of.
      this.cuffs += dt * (player.state === 'riding' ? 0.6 : 1)
    else {
      // A blow or a raised weapon ends the surrender for a second, so the hands never go up between two punches.
      this.cuffs = combat.busy || player.aiming ? -1 : Math.max(0, this.cuffs - dt * 2)
      if (this.cuffs <= 0) this.hauled = false
    }
    if (held && this.cuffs > 0 && !this.called) {
      this.called = true
      if (feet[0]) this.g.talk.react(feet[0].n, 'arrest', { main: true, loud: 1.4 })
    } else if (this.cuffs <= 0) this.called = false
    if (!v && !down) {
      const up = player.person.playing('handsUp')
      const give = this.cuffs > HANDS
      if (give && !up) player.person.play('handsUp', { loop: true, upper: true })
      else if (!give && up) player.person.stop('handsUp')
    }
    if (this.cuffs > GIVE_UP && player.state !== 'dead') {
      this.cuffs = 0
      this.caught = this.hauled
        ? 'You stopped, and an officer pulled you out.'
        : down
          ? 'You were on the ground when an officer reached you.'
          : v?.spec.class === 'boat'
            ? 'A police boat came alongside while you stood still.'
            : 'You kept still next to an officer.'
      this.hauled = false
      const o = feet.find(k => k.far < reach + 0.6)
      if (o && player.state === 'foot') this.cuff(o)
      else this.g.busted()
    }
  }

  /** An officer steps behind you and puts the cuffs on. From here on there is no way out. */
  private cuff(o: Officer) {
    const { player, sound } = this.g
    this.cuffing = { o, left: CUFFING, on: false }
    player.frozen = true
    player.vel.set(0, 0, 0)
    player.person.stop('handsUp')
    player.person.play('cuffed', { loop: true })
    sound.play('grab', { at: player.pos })
  }

  /** Runs while the cuffs go on. Returns the officer who does it, or null. */
  private shackle(dt: number) {
    const c = this.cuffing
    if (!c) return null
    const { player } = this.g
    const { n } = c.o
    // Close enough to reach the wrists, on the side the officer came from.
    const dx = n.pos.x - player.pos.x
    const dz = n.pos.z - player.pos.z
    const d = Math.hypot(dx, dz) || 1
    const k = Math.min(1, dt * 5) * (0.62 / d - 1)
    n.pos.x += dx * k
    n.pos.z += dz * k
    const away = Math.atan2(-dx, -dz)
    player.heading += wrap(away - player.heading) * Math.min(1, dt * 7)
    n.halt(dt)
    n.face(player.pos.x, player.pos.z, dt)
    n.person.guard = false
    if (!c.on) {
      c.on = true
      n.person.play('cuff')
    }
    c.left -= dt
    if (c.left <= 0) {
      this.cuffing = null
      this.g.busted()
    }
    return c.o
  }
  private cuffing: { o: Officer; left: number; on: boolean } | null = null
  /** Whether an officer told you to give up in this arrest. */
  private called = false

  /**
   * The nearest officer walks up to the driver's door of a stopped vehicle, opens it, and pulls you out. Driving off
   * at any moment before that saves you. Returns the officer who does it, or null.
   */
  private haul(feet: Officer[], dt: number) {
    const { player, sound, combat } = this.g
    const v = player.vehicle
    const o = feet.find(k => k.up && k.far < 5)
    const kind = v?.spec.class
    if (
      !v ||
      !o ||
      kind === 'boat' ||
      kind === 'air' ||
      player.seat !== 0 ||
      player.state !== 'driving' ||
      Math.abs(v.speed) > 0.8 ||
      (combat.dangerous && player.aiming)
    ) {
      this.grip = 0
      return null
    }
    const door = P.copy(v.spec.seats[0].door).applyQuaternion(v.quaternion).add(v.position)
    if (Math.hypot(o.n.pos.x - door.x, o.n.pos.z - door.z) > 0.75) {
      const at = this.round(v, o.n.pos, door)
      o.board(at.x, at.z, dt)
      this.grip = 0
      return o
    }
    o.n.halt(dt)
    o.n.face(v.position.x, v.position.z, dt)
    if (!this.grip) {
      v.openDoor(0, true)
      sound.play('doorJeepOpen', { at: door })
      o.n.person.play('take', { rate: 1.3 })
    }
    this.grip += dt
    this.cuffs = Math.max(this.cuffs, 0.4)
    if (this.grip > 0.75) {
      this.grip = 0
      player.hauled(o.n.pos)
      this.hauled = true
      // From here on you lie at their feet, so the cuffs come sooner.
      this.cuffs = GIVE_UP - 2
    }
    return o
  }
  private hauled = false

  /** Where to walk next to reach a door: straight there, or round the nearer end of the vehicle first. */
  private round(v: Vehicle, from: THREE.Vector3, door: THREE.Vector3) {
    const back = R.copy(v.quaternion).invert()
    const me = Q.copy(from).sub(v.position).applyQuaternion(back)
    const goal = v.spec.seats[0].door
    const { x: w, z: l } = v.spec.size
    const way = Math.sign(goal.x) || 1
    if (me.x * way > w / 2 - 0.1) return door
    const end = (me.z > 0 ? 1 : -1) * (l / 2 + 0.7)
    // Along the far side to the corner first, then across the end.
    const past = Math.abs(me.z) > l / 2 + 0.35
    return door
      .set(past ? way * (w / 2 + 0.5) : -way * (w / 2 + 0.5), 0, end)
      .applyQuaternion(v.quaternion)
      .add(v.position)
  }
  /** Seconds an officer has had a hand on the door. */
  private grip = 0

  /**
   * An officer who catches a runner gets hold of them. It costs most of your speed, and from two stars a blow of the
   * lathi as well. You tear loose at once if you keep running, and it takes a while before anyone gets a grip again.
   */
  grab(o: Officer) {
    const { player, time, sound } = this.g
    if (time < this.grabAt || player.state !== 'foot' || player.stunned > 0) return
    this.grabAt = time + 6
    this.patience = Math.min(this.patience, 0)
    o.n.person.play('take', { rate: 1.6, upper: true })
    player.vel.multiplyScalar(0.25)
    player.stunned = 0.5
    player.stamina = Math.max(0, player.stamina - 0.15)
    sound.play('bodyFall', { at: player.pos, gain: 0.4 })
    this.g.camera.jolt(0.18)
    if (this.stars > 1) this.lathi(o)
  }
  private grabAt = 0

  /** One blow at a time, however many officers stand round you. The last one puts you down for the cuffs. */
  lathi(o: Officer) {
    const { player, time, crowd } = this.g
    if (time < this.blowAt || player.state !== 'foot') return
    this.blowAt = time + 1.7
    crowd.swing(o.n, 9, 'swing')
    if (player.health > 25) return
    this.g.later(0.25, () => {
      if (player.state === 'foot' && this.stars)
        player.knock(P.copy(player.pos).sub(o.n.pos).setY(0.2).normalize().multiplyScalar(120))
    })
  }
  private blowAt = 0

  /** At five stars a helicopter circles overhead and fires in bursts. */
  private fly(o: Orders, dt: number) {
    const { player, fleet, time, combat, ground, sound } = this.g
    if (this.stars >= 5 && !this.heli && time > this.heliAt) {
      const a = Math.random() * 6.28
      const [x, z] = [player.pos.x + Math.sin(a) * 260, player.pos.z + Math.cos(a) * 260]
      const v = fleet.spawn('heli', x, ground.at(x, z) + 70, z, a + Math.PI, { mode: 'rail' })
      this.heli = {
        v,
        angle: a,
        fireAt: time + 5,
        burst: 0,
        at: v.position.clone(),
        heading: a + Math.PI,
        speed: 20,
        fuel: FUEL
      }
    }
    const h = this.heli
    if (!h) return
    if (h.v.burning || h.v.dead) {
      // Shot down: it drops out of its circle and falls.
      h.v.knock()
      this.g.traffic.loose.add(h.v)
      this.heli = null
      this.heliAt = time + 45
      this.crime('hitCop', h.v.position)
      return
    }
    h.angle += dt * 0.32
    const goal = o.goal
    const { at } = h
    const off = Math.hypot(at.x - goal.x, at.z - goal.z)
    if (off < 60 && h.fuel > 0) {
      h.fuel -= dt
      if (h.fuel <= 0 && !this.g.missions.active)
        this.g.notify(
          'The Helicopter Turns Back',
          'It needs fuel. Get out of sight before it returns.',
          'good'
        )
    }
    const home = h.fuel <= 0
    if (home && off > 330) {
      fleet.remove(h.v)
      this.heli = null
      this.heliAt = time + REFUEL
      return
    }
    // On the way home it flies straight on, away from you.
    const wide = home ? 420 : 34
    const way = home ? Math.atan2(at.x - goal.x, at.z - goal.z) : h.angle
    const tx = goal.x + Math.sin(way) * wide
    const tz = goal.z + Math.cos(way) * wide
    const d = Math.hypot(tx - at.x, tz - at.z)
    // Fast enough to catch any car, and it slows down gently above you.
    h.speed += THREE.MathUtils.clamp(Math.min(62, d * 0.9 + 6) - h.speed, -30 * dt, 14 * dt)
    const k = d > 0.1 ? Math.min(1, (h.speed * dt) / d) : 0
    const y = Math.max(ground.at(at.x, at.z), goal.y) + 30
    const want =
      d > 25 ? Math.atan2(tx - at.x, tz - at.z) : Math.atan2(goal.x - at.x, goal.z - at.z)
    const turn = Math.atan2(Math.sin(want - h.heading), Math.cos(want - h.heading))
    h.heading += THREE.MathUtils.clamp(turn, -1.6 * dt, 1.6 * dt)
    at.x += (tx - at.x) * k
    at.y += (y - at.y) * Math.min(1, dt * 0.8)
    at.z += (tz - at.z) * k
    h.v.moveTo(at.x, at.y, at.z, h.heading, h.speed * 0.3)
    if (o.seen && !home && d < 40 && time > h.fireAt) {
      if (h.burst <= 0) h.burst = 6
      h.burst--
      h.fireAt = time + (h.burst > 0 ? 0.12 : 3 + Math.random() * 2)
      combat.volley(Q.copy(at).setY(at.y - 0.6), player.pos, 0.05)
      sound.play('smg', { at })
    }
  }

  /** Keeps a constable or two on busy streets, so the law is there before you break it. */
  private patrol() {
    const { player, time, world: w, crowd, night } = this.g
    for (let i = this.beat.length - 1; i >= 0; i--) {
      const o = this.beat[i]
      if (o.n.gone || !o.n.alive || o.far > 120) {
        if (!o.n.gone && o.n.alive) crowd.drop(o.n)
        this.beat.splice(i, 1)
      }
    }
    if (
      !this.enabled ||
      this.stars ||
      time < this.beatAt ||
      this.beat.length >= (night > 0.5 ? 1 : 2)
    )
      return
    this.beatAt = time + 0.5
    const cover = w.coverAt(player.pos.x, player.pos.z)
    if (cover !== COVER.urban && cover !== COVER.paved && cover !== COVER.suburb) return
    const a = Math.random() * 6.28
    const r = 45 + Math.random() * 45
    const hit = w.nearestRoad(
      player.pos.x + Math.sin(a) * r,
      player.pos.z + Math.cos(a) * r,
      30,
      e => roomy(w, e)
    )
    if (!hit) return
    const off = w.edgeWidth[hit.edge] / 2 + 0.3
    const [x, z] = [hit.x - hit.dz * off, hit.z + hit.dx * off]
    if (this.g.occupancy.blocked(x, z) || Math.hypot(x - player.pos.x, z - player.pos.z) < 35)
      return
    const o = this.officer(x, z, Math.atan2(hit.x - x, hit.z - z))
    o.n.mood = 'calm'
    this.beat.push(o)
    this.beatAt = time + 6
  }

  /** Seats bodies for the officers inside, and takes them away when they get out or drive far off. Runs after physics. */
  seatCrew() {
    const { people, player } = this.g
    for (const u of this.units) {
      const { v } = u.driver
      const near = v.position.distanceToSquared(player.pos) < 5000
      const want = near && !v.dead && v !== player.vehicle ? Math.min(u.crew, 2) : 0
      while (u.bodies.length > want) u.bodies.pop()?.dispose()
      while (u.bodies.length < want) {
        const p = people.create(this.stars >= 4 ? 'armed' : 'constable')
        this.g.settle(p, v, u.bodies.length)
        u.bodies.push(p)
      }
      u.bodies.forEach((p, i) => {
        v.seatMatrix(i, M)
        M.decompose(p.root.position, p.root.quaternion, SCALE)
      })
    }
  }

  private scrap(u: Unit) {
    for (const p of u.bodies.splice(0)) p.dispose()
    for (const o of u.out) if (o.n.alive && !o.n.gone) this.g.crowd.drop(o.n)
    if (u.driver.v !== this.g.player.vehicle) this.g.fleet.remove(u.driver.v)
  }

  /** The search is over: sirens off, officers walk back and drive away. */
  private standDown() {
    const { player, time, sound } = this.g
    sound.siren(false, null)
    this.told = false
    this.cuffs = 0
    if (player.person.playing('handsUp')) player.person.stop('handsUp')
    for (const u of this.units) {
      u.driver.v.siren = false
      u.state = u.out.length ? 'board' : 'leave'
      u.since = time
      const a = Math.random() * 6.28
      u.home = { x: player.pos.x + Math.sin(a) * 260, z: player.pos.z + Math.cos(a) * 260 }
      for (const o of u.out) o.n.mood = 'calm'
    }
    for (const o of this.loose) {
      o.n.keep = false
      o.n.person.stop()
      o.n.person.guard = false
      o.n.mood = 'calm'
    }
    this.loose.length = 0
    if (this.heli) {
      this.g.fleet.remove(this.heli.v)
      this.heli = null
    }
  }

  /** Officers get back in and leave. Units vanish once they are out of sight. */
  private goHome(dt: number) {
    if (!this.units.length) return
    const { player, time, crowd } = this.g
    this.units = this.units.filter(u => {
      const v = u.driver.v
      if (v === player.vehicle) return false
      if (u.state === 'board') {
        u.out = u.out.filter((o, i) => {
          if (o.n.gone || !o.n.alive) return false
          if (!o.up) return true
          const seat = v.spec.seats[Math.min(i, v.spec.seats.length - 1)]
          P.copy(seat.door).applyQuaternion(v.quaternion).add(v.position)
          if (o.n.moveTo(P.x, P.z, 1.9, dt) > 0.9 && time - u.since < 25) return true
          crowd.drop(o.n)
          u.crew++
          return false
        })
        if (!u.out.length) {
          u.state = 'leave'
          u.since = time
        }
      } else if (!v.dead && u.crew) {
        if (v.mode === 'rest') v.mode = 'driven'
        u.driver.ram = false
        u.driver.gap = 0
        u.driver.pace = 1
        u.driver.update(dt, u.home.x, u.home.z)
      }
      const d = v.position.distanceTo(player.pos)
      if (d < 110 && time - u.since < 60) return true
      this.scrap(u)
      return false
    })
  }

  /** The player drove off in a police vehicle. */
  lost(v: Vehicle) {
    this.units = this.units.filter(u => {
      if (u.driver.v !== v) return true
      for (const p of u.bodies.splice(0)) p.dispose()
      this.loose.push(...u.out)
      return false
    })
  }

  /** Clears the wanted level and every officer. */
  reset() {
    this.escaped = false
    this.witness.stop()
    this.told = false
    this.tipped = 0
    this.heat = 0
    this.floor = 0
    this.unseen = 0
    this.cuffs = 0
    this.cuffing = null
    this.grip = 0
    for (const u of this.units) this.scrap(u)
    this.units = []
    for (const o of [...this.loose, ...this.beat]) if (!o.n.gone) this.g.crowd.drop(o.n)
    this.loose.length = this.beat.length = 0
    if (this.heli) {
      this.g.fleet.remove(this.heli.v)
      this.heli = null
    }
    this.stars = 0
    this.g.sound.siren(false, null)
    store.set({ wanted: 0, evading: false })
  }

  /** Vehicle positions for the map. */
  *blips() {
    for (const u of this.units) if (this.stars && !u.driver.v.dead) yield u.driver.v.position
    if (this.stars) for (const o of this.feet()) if (o.n.alive) yield o.n.pos
    if (this.heli) yield this.heli.v.position
    if (this.witness.at) yield this.witness.at
  }
}
