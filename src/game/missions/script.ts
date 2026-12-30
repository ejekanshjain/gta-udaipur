import * as THREE from 'three'
import type { LookId, Mood } from '../../people'
import type { Vehicle, VehicleKind } from '../../vehicles'
import { ROAD } from '../../world/data'
import { Driver, roomy } from '../driver'
import type { Game } from '../game'
import type { Npc } from '../npc'
import { type Blip, type HeroId, store, type WeaponId } from '../store'
import { isGun } from '../weapons/data'
import type { Piece } from './speech'

/** Thrown to unwind a mission. text is shown on the failed card, and is empty when the player quits. */
export class MissionEnd extends Error {
  constructor(readonly text: string) {
    super(text)
  }
}

/** The end of a mission part, and the tally up to it. */
export interface Checkpoint {
  parts: number
  clock: number
  you: number
  ride: number
  slips: number
}

/** Something to do well in a mission. All three earn gold. */
export interface MissionGoal {
  text: string
  met: (m: Script) => boolean
}

export interface MissionDef {
  id: string
  title: string
  giver: string
  brief: string
  hero: HeroId
  reward: number
  /** Where the marker stands. */
  x: number
  z: number
  /** Hour of the day the mission starts at, or null to keep the clock. */
  hour?: number
  /** Missions that must be finished first. */
  after: string[]
  /** Who stands by the marker until you start, so you see whom you came to meet: look, x, z. */
  waits?: [LookId, number, number]
  goals?: MissionGoal[]
  run: (m: Script) => Promise<void>
  /** Takes over the ending, so no story card shows. failed is the reason, or null when it ran to its end. */
  onEnd?: (failed: string | null) => void
}

type Test = () => boolean

const EYES = new THREE.Vector3()
const FACE = new THREE.Vector3()
/** Seconds that a talking face fills the picture before it cuts to the listener, and the height of the listener's eyes. */
const HOLD = 4.2
const EYE = 1.62
/** Seconds the title card covers the picture. Conversations open on a wide shot until then. */
const TITLE = 4.2

interface GoOptions {
  radius?: number
  text?: string
  label?: string
  /** The vehicle you must arrive in. */
  vehicle?: Vehicle
  /** Stop within this speed in m/s. */
  stop?: boolean
  kind?: Blip['kind']
  /** Gives up on the drive, and returns as if you had arrived. */
  cancel?: () => boolean
}

/** Everything a mission script can do. Each method returns once its part of the story is over. */
export class Script {
  private ended: MissionEnd | null = null
  private readonly waiting: { test: Test; ok: () => void; no: (e: MissionEnd) => void }[] = []
  private readonly people: Npc[] = []
  private readonly vehicles: Vehicle[] = []
  private readonly props: THREE.Object3D[] = []
  private readonly rules: { test: Test; text: string }[] = []
  readonly drivers: {
    d: Driver
    to: () => THREE.Vector3 | { x: number; z: number }
    speed: () => number
  }[] = []
  private limit: number | null = null
  private late: (() => void) | null = null
  private readonly endings: (() => void)[] = []
  private readonly loops: ((dt: number) => void)[] = []
  /** Seconds since the mission began. */
  clock = 0
  /** Health you lost so far, and damage your vehicles took, where 1 is a whole vehicle. */
  readonly harm = { you: 0, ride: 0 }
  /** Slips the script counts itself, such as being seen. */
  slips = 0
  /** Money on top of the fixed reward. */
  bonus = 0
  private health = 0
  private ride: { v: Vehicle; health: number } | null = null
  /** How many parts are behind you. */
  private parts = 0
  /** Where a retry starts, with the time and harm up to there, so a retry can't erase them. */
  mark: Checkpoint = { parts: 0, clock: 0, you: 0, ride: 0, slips: 0 }

  /** from is the checkpoint to carry on from after a failure. */
  constructor(
    readonly g: Game,
    private readonly from?: Checkpoint
  ) {
    this.health = g.player.health
    if (!from) return
    this.mark = from
    this.clock = from.clock
    this.slips = from.slips
    this.harm.you = from.you
    this.harm.ride = from.ride
  }

  /**
   * Plays one part of a mission. The end of a part is a checkpoint. After a retry, parts before the checkpoint
   * run skip in place of play, which sets the scene as play would have left it. last marks the part right before
   * the checkpoint, whose skip must also move the player.
   */
  async part<T>(play: () => Promise<T>, skip: (last: boolean) => T | Promise<T>): Promise<T> {
    const old = this.from?.parts ?? 0
    const n = ++this.parts
    if (n <= old) return skip(n === old)
    const out = await play()
    const { clock, slips, harm } = this
    this.mark = { parts: n, clock, slips, ...harm }
    return out
  }

  /** Moves the player to a checkpoint, in the driver's seat of ride when there is one. They face along the road by default. */
  async resume(x: number, z: number, ride?: Vehicle, heading?: number) {
    const { g } = this
    if (heading === undefined) {
      const r = g.world.nearestRoad(x, z, 40, e => g.world.edgeClass[e] <= ROAD.service)
      heading = r ? Math.atan2(r.dx, r.dz) : g.player.heading
    }
    g.player.frozen = false
    // Loading clears the streets, so the mission's own vehicle waits outside them.
    await g.travel(x, z, heading)
    if (this.ended) throw this.ended
    if (ride) {
      this.makeRoom(x, z)
      const wet = g.world.shoreAt(x, z) < 0
      ride.place(x, wet ? g.world.waterLevel(x, z) : g.surface(x, z) + 0.4, z, heading)
      g.player.sit(ride)
      g.camera.snap(g.player.focus)
    }
  }

  /** Adds up harm for the mission goals. */
  private tally() {
    const p = this.g.player
    if (p.health < this.health) this.harm.you += this.health - p.health
    this.health = p.health
    const v = p.inVehicle ? p.vehicle : null
    if (!v) this.ride = null
    else if (this.ride?.v !== v) this.ride = { v, health: v.health }
    else {
      if (v.health < this.ride.health) this.harm.ride += this.ride.health - v.health
      this.ride.health = v.health
    }
  }

  /** Runs once a frame. */
  update(dt: number) {
    if (this.ended) return
    this.clock += dt
    this.tally()
    if (this.limit !== null) {
      this.limit -= dt
      store.set({ timer: Math.max(0, this.limit) })
      if (this.limit <= 0 && this.late) {
        const late = this.late
        this.timer(null)
        late()
      } else if (this.limit <= 0) {
        this.end(new MissionEnd('You ran out of time.'))
        return
      }
    }
    for (const r of this.rules)
      if (r.test()) {
        this.end(new MissionEnd(r.text))
        return
      }
    for (const k of this.drivers) {
      const t = k.to()
      k.d.update(dt, t.x, t.z, k.speed())
    }
    this.free(dt)
    for (const f of this.loops) f(dt)
    if (this.ended) return
    // A test may end the mission, which empties the list.
    for (let i = this.waiting.length - 1; i >= 0 && !this.ended; i--)
      if (this.waiting[i].test() && !this.ended) {
        const w = this.waiting.splice(i, 1)[0]
        w.ok()
      }
  }

  /** Stops the script and rejects whatever it is waiting for. */
  end(e: MissionEnd) {
    if (this.ended) return
    this.ended = e
    for (const w of this.waiting.splice(0)) w.no(e)
  }

  private jam = 0
  private readonly jamAt = new THREE.Vector3()

  /** Sets a mission vehicle back on the road, or a boat on open water, when the player pushes the pedals and it stays wedged. */
  private free(dt: number) {
    const { g } = this
    const v = g.player.vehicle
    if (!v || v.spec.class === 'air' || !this.vehicles.includes(v)) return
    // Wheels can spin against whatever holds it, so watch the distance covered and not the speed.
    if (v.position.distanceTo(this.jamAt) > 1.5) {
      this.jamAt.copy(v.position)
      this.jam = 0
    }
    // One on the bed of a lake goes back soon, whether or not you push the pedal.
    if (!v.input.throttle && !v.drowned) return
    this.jam += v.drowned ? dt * 3 : dt
    if (this.jam < 6) return
    this.jam = 0
    const w = g.world
    const p = v.position
    if (v.spec.class === 'boat') {
      for (let r = 10; r < 90; r += 8)
        for (let a = 0; a < 6.28; a += 0.4) {
          const [x, z] = [p.x + Math.sin(a) * r, p.z + Math.cos(a) * r]
          if (w.shoreAt(x, z) > -14) continue
          v.place(x, w.waterLevel(x, z) + 0.2, z, a)
          return
        }
      return
    }
    for (let r = 5; r < 40; r += 5)
      for (let a = 0; a < 6; a++) {
        const [x, z] = [p.x + Math.sin(a * 1.05) * r, p.z + Math.cos(a * 1.05) * r]
        const at = w.nearestRoad(x, z, 12, e => w.edgeClass[e] <= ROAD.service)
        if (!at) continue
        // Two vehicles that overlap lock each other in place, so leave room for the longest bus.
        const spot = EYES.set(at.x, p.y, at.z)
        const room = (o: Vehicle) =>
          o === v || o.position.distanceTo(spot) > (o.spec.size.z + v.spec.size.z) / 2 + 0.6
        if (p.distanceTo(spot) < 3 || ![...g.fleet.all].every(room)) continue
        const way = at.dx * Math.sin(v.heading) + at.dz * Math.cos(v.heading) >= 0 ? 1 : -1
        // From the bottom of a lake, the way back is up onto the bridge.
        const from = v.drowned ? p.y + 12 : p.y
        v.place(at.x, g.surface(at.x, at.z, from) + 0.3, at.z, Math.atan2(at.dx * way, at.dz * way))
        // One pulled out of a lake has to start again, or the mission could never go on.
        if (v.drowned) {
          v.drowned = false
          v.flooded = 0
          v.engineOn = true
        }
        return
      }
  }

  /** Ends the mission from inside a rule or a loop, where throwing would stop the game. */
  lose(text: string) {
    this.end(new MissionEnd(text))
  }

  fail(text: string): never {
    throw new MissionEnd(text)
  }

  /** Waits until a test passes. */
  until(test: Test) {
    if (this.ended) return Promise.reject(this.ended)
    return new Promise<void>((ok, no) => this.waiting.push({ test, ok, no }))
  }

  wait(seconds: number) {
    const t = this.clock + seconds
    return this.until(() => this.clock >= t)
  }

  /** Fails the mission as soon as a test passes. Returns a function that lifts the rule. */
  failIf(test: Test, text: string) {
    const r = { test, text }
    this.rules.push(r)
    return () => {
      const i = this.rules.indexOf(r)
      if (i >= 0) this.rules.splice(i, 1)
    }
  }

  /** Lets a step run on while the story continues. Await the result when the story needs it. */
  meanwhile<T>(step: Promise<T>) {
    step.catch(() => {})
    return step
  }

  /** Runs a function once, however the mission ends. */
  after(f: () => void) {
    this.endings.push(f)
  }

  /** Runs a function every frame until the mission ends. */
  always(f: (dt: number) => void) {
    this.loops.push(f)
  }

  /** Starts a countdown, or stops it with null. Running out fails the mission unless late says otherwise. */
  timer(seconds: number | null, late: (() => void) | null = null) {
    this.limit = seconds
    this.late = late
    store.set({ timer: seconds })
  }

  /** Metres by road from the player to a place. */
  road(x: number, z: number) {
    const p = this.g.player.pos
    const l = this.g.nav.line(p.x, p.z, x, z)
    if (!l) return Math.hypot(x - p.x, z - p.z) * 1.4
    let d = 0
    for (let i = 2; i < l.length; i += 2) d += Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1])
    return d
  }

  /** Seconds left on the countdown. */
  get left() {
    return this.limit ?? 0
  }

  objective(text: string) {
    store.set({ objective: text })
  }

  counter(label: string, value: number, of: number) {
    store.set({ counter: of ? { label, value, of } : null })
  }

  private partner: Npc | null = null
  private spokenAt = -9

  /** True while story people talk, and for a breath after each line. Nobody else may speak or show a prompt then. */
  get speaking() {
    return this.clock - this.spokenAt < 1.5
  }

  /** A line of dialogue. Once all its pieces are recorded, they are spoken in turn. Until then it is only shown. */
  async say(who: string, text: string, speaker?: Npc | null, mood: Mood = 'neutral') {
    const { speech } = this.g.sound
    const pieces = this.g.missions.speech?.find(who, text)
    if (!pieces?.every(p => speech.length(p.id) !== null))
      return this.utter(who, text, speaker, mood)
    // The pack loads long before this. On a poor connection the talk waits for its sound, but never for long.
    const until = this.clock + 4
    if (!pieces.every(p => speech.ready(p.id)))
      await this.until(() => pieces.every(p => speech.ready(p.id)) || this.clock > until)
    for (const p of pieces) await this.utter(who, p.text, speaker, mood, p)
  }

  /** Shows one piece of dialogue, and plays its recording if it has one. Close conversations get film shots, and E skips it. */
  private async utter(
    who: string,
    text: string,
    speaker: Npc | null | undefined,
    mood: Mood,
    voiced?: Piece
  ) {
    const { g } = this
    const p = g.player
    if (speaker) this.partner = speaker
    const other = this.partner
    const film =
      !!other &&
      !other.gone &&
      other.alive &&
      !g.seats.has(other) &&
      p.state === 'foot' &&
      other.pos.distanceTo(p.pos) < 7 &&
      !this.fighting
    const close = () => {
      if (other)
        this.frame(
          speaker ? other.pos : p.pos,
          speaker ? p.pos : other.pos,
          speaker ? other.person.eyeHeight : p.person.eyeHeight
        )
    }
    this.spokenAt = Number.POSITIVE_INFINITY
    let wide = film && this.clock < TITLE
    if (wide && other) this.pair(p.pos, other.pos)
    else if (film) close()
    store.set({ subtitle: { who, text, en: voiced?.en }, cinema: film })
    const body = speaker?.person ?? (film ? p.person : null)
    const { speech } = g.sound
    const long = voiced ? speech.length(voiced.id) : null
    if (voiced && long !== null) {
      // The hero talks from where they are. Anyone else you cannot see is on the phone.
      const mine = !speaker && who.toLowerCase() === p.hero
      speech.yield(voiced.id)
      void speech.say(voiced.id, speaker?.pos ?? (mine ? p.pos : null), {
        loud: 1.1,
        mouth: body ?? (mine ? p.person : undefined)
      })
      if (body) body.speech = long
      else if (mine) p.person.speech = long
    }
    const act = mood === 'angry' ? 'argue' : 'talk'
    body?.play(act, { upper: true, loop: true })
    // The other one listens: they face the speaker and nod at the end of a phrase.
    const ear = film ? (speaker ? p.person : other?.person) : null
    ear?.play('listen', { upper: true, loop: true })
    // Everyone else in the scene looks at whoever speaks.
    const circle =
      film && speaker
        ? g.crowd.all.filter(
            n => n.mood === 'scripted' && n !== other && n.pos.distanceTo(speaker.pos) < 6
          )
        : []
    let nodAt = this.clock + 1
    let turnAt = this.clock + 4.5
    body?.feel(mood)
    if (film) p.frozen = true
    const until = this.clock + (long === null ? 1.4 + text.length * 0.048 : long + 0.25)
    const from = this.clock + 0.35
    // Several lines in a row are one speech, and the picture must not stand still through it.
    if (this.face !== who) this.faceAt = this.clock
    this.face = who
    let cutAt = Math.max(this.clock + 0.3, this.faceAt + HOLD)
    let away = false
    let seen = this.clock
    try {
      await this.until(() => {
        if (film && other) {
          // Both turn to face each other while they talk.
          other.face(p.pos.x, p.pos.z, 1 / 60)
          p.turnTo(other.pos.x, other.pos.z)
          // Whoever talks looks away for a moment now and then. Listeners keep their eyes on the speaker.
          const aside = (this.clock * 0.31) % 1 > 0.82 ? 0.7 : 0
          EYES.copy(p.pos).setY(p.pos.y + p.person.eyeHeight)
          if (speaker) EYES.x += aside
          other.person.lookAt(EYES)
          EYES.copy(other.pos).setY(other.pos.y + other.person.eyeHeight)
          if (!speaker) EYES.x += aside
          p.person.lookAt(EYES)
          for (const n of circle) {
            n.face(other.pos.x, other.pos.z, 1 / 60)
            n.person.lookAt(EYES)
          }
          if (this.clock > nodAt && (body?.voice ?? 0) < 0.12) {
            nodAt = this.clock + 1.4 + Math.random() * 2
            ear?.agree(0.8 + Math.random() * 0.6)
          }
          // A long line brings a new gesture.
          if (this.clock > turnAt) {
            turnAt = this.clock + 4.5
            body?.stop(act, 0.4)
            body?.play(act, { upper: true, loop: true })
          }
          if (wide && this.clock > TITLE) {
            wide = false
            close()
            cutAt = this.clock + HOLD
          }
          if (!wide && this.clock > cutAt) {
            // A long line cuts to whoever listens, and back.
            away = !away && until - this.clock > 1.5
            if (away) this.frame(speaker ? p.pos : other.pos, speaker ? other.pos : p.pos, EYE)
            else close()
            cutAt = this.clock + (away ? 1.9 : HOLD)
            this.faceAt = this.clock
          }
          // The lens creeps closer, so a shot is never a still picture.
          const { shot } = g.camera
          if (shot && !wide) shot.fov = Math.max(27, shot.fov - (this.clock - seen) * 0.55)
          seen = this.clock
        }
        return (
          this.clock >= until || (this.clock > from && (g.input.hit('use') || g.input.hit('jump')))
        )
      })
    } finally {
      if (voiced) {
        speech.cut(voiced.id)
        speech.yield(null)
      }
      if (body && long !== null) body.speech = null
      body?.stop(act)
      ear?.stop('listen')
      for (const n of circle) n.person.lookAt(null)
      body?.feel('neutral')
      store.set({ subtitle: null })
      this.spokenAt = this.clock
      if (film) {
        // Hold the shot for a beat, in case another line follows.
        const mine = g.camera.shot
        g.later(0.12, () => {
          if (g.camera.shot !== mine) return
          g.camera.shot = null
          p.frozen = false
          store.set({ cinema: false })
        })
      }
    }
  }

  /** Opens the robbery board and waits until you lock in a plan. */
  async plan() {
    const { g } = this
    const { missions } = g
    missions.planned = false
    g.input.release()
    g.input.clear()
    g.input.active = false
    store.set({
      screen: 'plan',
      plan: { plan: missions.plan, munna: missions.choices.get('munna') === 0 }
    })
    await this.until(() => missions.planned)
  }

  /** Whites out the picture for an instant, like a camera flash. */
  flash() {
    const { view } = this.g
    view.flash = 1
    this.g.later(0.08, () => {
      view.flash = 0
    })
  }

  /** Asks a story question with two answers, and remembers the pick under key for later missions. An empty key forgets it. */
  async choose(key: string, text: string, options: [string, string]) {
    const { g } = this
    const { missions, player } = g
    missions.answer = null
    // The last line's shot stays up while you think.
    await this.wait(0.05)
    const shot = g.camera.shot
    await this.wait(0.2)
    g.camera.shot = shot
    player.frozen = true
    store.set({ choice: { text, options }, cinema: true })
    g.sound.play('uiSelect')
    // A key still down from skipping the last line must not answer for you.
    const from = this.clock + 0.4
    try {
      await this.until(() => {
        if (this.clock > from && missions.answer === null) {
          if (g.input.hit('use') || g.input.moveX < -0.6) missions.answer = 0
          else if (g.input.hit('enter') || g.input.moveX > 0.6) missions.answer = 1
        }
        return missions.answer !== null
      })
    } finally {
      store.set({ choice: null, cinema: false })
      g.camera.shot = null
      player.frozen = false
    }
    const pick = missions.answer ?? 0
    g.sound.play('pickup')
    if (key) missions.choices.set(key, pick)
    return pick
  }

  /** Whose face fills the picture, and since when. */
  private face = ''
  private faceAt = 0

  private get fighting() {
    const { gang } = this.g
    return this.people.some(n => n.alive && gang.isAwake(n) && !gang.surrendered(n))
  }

  /** Whether a camera at eye has open air around it and nothing between it and a face. */
  private clear(eye: THREE.Vector3, face: THREE.Vector3) {
    const { g } = this
    if (g.solidAt(eye.x, eye.z, eye.y - 1.05) || g.surface(eye.x, eye.z, eye.y) > eye.y - 0.7)
      return false
    if (!g.clearView(EYES.copy(eye).setY(eye.y - 1.5), FACE.copy(face).setY(face.y - 1.5)))
      return false
    // Bystanders and parked vehicles must not fill the picture either.
    const l = eye.distanceTo(face)
    const near = (p: THREE.Vector3, r: number) => {
      const t =
        ((p.x - eye.x) * (face.x - eye.x) + (p.z - eye.z) * (face.z - eye.z)) / Math.max(0.1, l * l)
      if (t < -0.2 || t > 0.8) return false
      return Math.hypot(eye.x + (face.x - eye.x) * t - p.x, eye.z + (face.z - eye.z) * t - p.z) < r
    }
    for (const n of g.crowd.all) if (n !== this.partner && near(n.pos, 0.45)) return false
    for (const v of g.fleet.all) if (near(v.position, v.spec.size.z / 2)) return false
    return true
  }

  /** Frames one person over the other's shoulder, on whichever side has room. */
  private frame(who: THREE.Vector3, from: THREE.Vector3, eyes: number) {
    const dx = from.x - who.x
    const dz = from.z - who.z
    const l = Math.hypot(dx, dz) || 1
    const look = new THREE.Vector3(who.x, who.y + eyes - 0.04, who.z)
    // Two people who stand close would fill the shot with the back of a head, so go wider round them.
    const tight = l < 1.7
    const reach = tight ? 1.5 : Math.min(1.75, l * 0.85)
    const sides = tight ? [1.2, -1.2, 1.7, -1.7, 2.2, -2.2] : [0.62, -0.62, 1.1, -1.1, 1.7, -1.7]
    let best: THREE.Vector3 | null = null
    for (const side of sides) {
      const eye = new THREE.Vector3(
        who.x + (dx / l) * reach - (dz / l) * side,
        who.y + eyes + 0.02,
        who.z + (dz / l) * reach + (dx / l) * side
      )
      if (!this.clear(eye, look)) continue
      best = eye
      break
    }
    // With no clear view of the face, the picture stays behind the hero.
    this.g.camera.shot = best && { eye: best, look, fov: 34 }
  }

  /** A wide shot of two people from the side, which leaves the sky free for the title card. */
  private pair(a: THREE.Vector3, b: THREE.Vector3) {
    const dx = b.x - a.x
    const dz = b.z - a.z
    const l = Math.hypot(dx, dz) || 1
    const look = new THREE.Vector3((a.x + b.x) / 2, (a.y + b.y) / 2 + 1.5, (a.z + b.z) / 2)
    // Stand far enough back to fit both, however far apart they are.
    const back = Math.max(4.4, l * 1.5 + 1)
    for (const far of [back, -back, back * 0.75, back * -0.75]) {
      // Stand a little off the square, so neither face is a flat profile.
      const eye = new THREE.Vector3(
        look.x - (dz / l) * far + (dx / l) * 0.9,
        look.y + 0.1,
        look.z + (dx / l) * far + (dz / l) * 0.9
      )
      if (!this.clear(eye, look)) continue
      this.g.camera.shot = { eye, look, fov: 40 }
      return
    }
    this.frame(b, a, 1.62)
  }

  /** Sends the player to a place, with a beacon and a route on the map. */
  async goTo(x: number, z: number, o: GoOptions = {}) {
    const { g } = this
    const r = o.radius ?? 5
    if (o.text) this.objective(o.text)
    const beacon = g.markers.beacon(x, z, r)
    g.setGoal({ x, z, label: o.label ?? 'Objective', kind: o.kind ?? 'objective' })
    const far = Math.hypot(g.player.pos.x - x, g.player.pos.z - z)
    let out: (() => void) | null = null
    let warned = false
    let rolling = false
    try {
      await this.until(() => {
        if (o.cancel?.()) return true
        const p = g.player
        const v = o.vehicle
        if (v && (p.vehicle === v) === !!out && p.state !== 'boarding') {
          // On foot without the vehicle, the way back to it comes first.
          out?.()
          out = out ? null : this.track(v, 'objective', v.spec.name)
          this.objective(out ? `Get back in the ${v.spec.name}` : (o.text ?? ''))
        }
        if (v?.drowned && p.vehicle !== v) this.lose(`The ${v.spec.name} sank.`)
        if (v && out && v.position.distanceTo(p.pos) > 160)
          this.lose(`You left the ${v.spec.name} behind.`)
        const d = Math.hypot(p.pos.x - x, p.pos.z - z)
        if (d > far * 1.4 + 700) {
          if (!warned) g.notify('Wrong Way', 'Turn back, or the mission fails.', 'bad')
          warned = true
          if (d > far * 1.4 + 1200) this.lose('You went too far away.')
        } else warned = false
        const here = d <= r + (p.inVehicle ? 1.5 : 0) && (!o.vehicle || p.vehicle === o.vehicle)
        const fast = !!o.stop && p.inVehicle && Math.abs(p.vehicle?.speed ?? 0) >= 2.5
        // Driving through the ring does not count, so the goal says what does.
        if ((here && fast) !== rolling && !out) {
          rolling = !rolling
          this.objective(rolling ? 'Stop here' : (o.text ?? ''))
        }
        return here && !fast
      })
    } finally {
      ;(out as (() => void) | null)?.()
      beacon()
      g.setGoal(null)
    }
    if (o.text) this.objective('')
  }

  /** Waits for the player to take the wheel of a vehicle. */
  async board(v: Vehicle, text: string) {
    this.objective(text)
    const stop = this.track(v, 'objective', v.spec.name)
    try {
      await this.until(() => {
        const p = this.g.player
        if (v.drowned) this.lose(`The ${v.spec.name} sank.`)
        if (v.position.distanceTo(p.pos) > 400) this.lose(`You left the ${v.spec.name} behind.`)
        return p.vehicle === v && p.inVehicle
      })
    } finally {
      stop()
    }
    this.objective('')
  }

  /** Keeps a blip and an arrow on something that moves. Returns a function that removes them. */
  track(o: { position: THREE.Vector3 } | Npc, kind: Blip['kind'], label: string) {
    return this.g.markers.follow('pos' in o ? o.pos : o.position, kind, label)
  }

  /** Parks a vehicle in the world. A spot inside a building moves to the nearest street. */
  vehicle(kind: VehicleKind, x: number, z: number, heading: number, o?: { color?: number }) {
    const { g } = this
    if (g.occupancy.blocked(x, z)) {
      const r = g.world.nearestRoad(x, z, 80, e => g.world.edgeClass[e] <= 5)
      if (r) {
        x = r.x
        z = r.z
        heading = Math.atan2(r.dx, r.dz)
      }
    }
    this.makeRoom(x, z)
    const wet = g.world.shoreAt(x, z) < 0
    const v = g.fleet.spawn(
      kind,
      x,
      (wet ? g.world.waterLevel(x, z) : g.surface(x, z)) + 0.4,
      z,
      heading,
      { ...o, mode: 'rest' }
    )
    this.vehicles.push(v)
    return v
  }

  /** Takes away traffic and parked vehicles that stand where the mission needs one. */
  private makeRoom(x: number, z: number) {
    const { g } = this
    for (const v of [...g.fleet.all]) {
      if (v === g.player.vehicle || v.kind === 'airliner' || this.vehicles.includes(v)) continue
      if (Math.hypot(v.position.x - x, v.position.z - z) > 6) continue
      g.traffic.release(v, false)
      g.fleet.remove(v)
    }
  }

  /** The kerb nearest a point, with a heading that faces the street. Skips walls and water. */
  kerb(x: number, z: number) {
    const { g } = this
    const w = g.world
    const r = w.nearestRoad(x, z, 60, e => w.edgeClass[e] <= ROAD.service)
    if (r)
      for (const extra of [0.9, 1.6, 0.2, -0.5])
        for (const side of [1, -1]) {
          const off = (w.edgeWidth[r.edge] / 2 + extra) * side
          const [kx, kz] = [r.x + r.dz * off, r.z - r.dx * off]
          if (
            !g.occupancy.blocked(kx, kz) &&
            !g.solidAt(kx, kz, g.surface(kx, kz)) &&
            w.shoreAt(kx, kz) > 1
          )
            return { x: kx, z: kz, heading: Math.atan2(-r.dz * side, r.dx * side) }
        }
    return { x, z, heading: 0 }
  }

  /** A point on the driving route between two places, metres along it, and the way the route runs there. */
  ahead(from: { x: number; z: number }, to: { x: number; z: number }, metres: number) {
    const l = this.g.nav.line(from.x, from.z, to.x, to.z)
    let left = metres
    if (l)
      for (let i = 2; i < l.length; i += 2) {
        const [dx, dz] = [l[i] - l[i - 2], l[i + 1] - l[i - 1]]
        const d = Math.hypot(dx, dz)
        if (d > left && d > 0.1)
          return {
            x: l[i - 2] + (dx / d) * left,
            z: l[i - 1] + (dz / d) * left,
            heading: Math.atan2(dx, dz)
          }
        left -= d
      }
    return { ...to, heading: 0 }
  }

  /** Follows a place beside the stern of a boat. Boats that chase you come up there, and never lock bows with yours. */
  quarter(v: Vehicle, side: 1 | -1) {
    const at = { x: 0, z: 0 }
    return () => {
      const [s, c] = [Math.sin(v.heading), Math.cos(v.heading)]
      at.x = v.position.x - s * 5 + c * side * 6
      at.z = v.position.z - c * 5 - s * side * 6
      return at
    }
  }

  /** A stretch of road behind a vehicle and out of view, facing the way it went. */
  behind(v: Vehicle, metres: number) {
    const w = this.g.world
    const [s, c] = [Math.sin(v.heading), Math.cos(v.heading)]
    let best = { x: v.position.x - s * metres, z: v.position.z - c * metres, heading: v.heading }
    for (const k of [1, 1.3, 1.7, 0.8]) {
      const [x, z] = [v.position.x - s * metres * k, v.position.z - c * metres * k]
      const r = w.nearestRoad(x, z, 60, e => roomy(w, e))
      if (!r) continue
      const way = r.dx * s + r.dz * c > 0 ? 1 : -1
      best = { x: r.x, z: r.z, heading: Math.atan2(r.dx * way, r.dz * way) }
      if (r.d < 25) break
    }
    return best
  }

  /** from is a height just above the floor to stand on, for places with more than one. */
  actor(look: LookId, x: number, z: number, heading: number, from?: number) {
    const n = this.g.crowd.spawnNpc(look, x, z, heading)
    if (from !== undefined) n.pos.y = this.g.surface(x, z, from)
    return this.adopt(n)
  }

  /** Takes charge of someone who is already there. */
  adopt(n: Npc) {
    n.keep = true
    n.mood = 'scripted'
    n.team = 'friend'
    this.people.push(n)
    return n
  }

  /** A hostile who fights as soon as wake is called. */
  enemy(
    look: LookId,
    x: number,
    z: number,
    heading: number,
    weapon: WeaponId = 'fists',
    health = 70,
    from?: number
  ) {
    const n = this.actor(look, x, z, heading, from)
    n.team = 'gang'
    n.health = health
    n.armed = isGun(weapon)
    this.g.combat.arm(n.person, `gang${n.person.seed}`, weapon)
    this.g.gang.add(n, weapon)
    return n
  }

  /** Waits until every listed enemy is out of the fight, with a counter. */
  async defeat(list: Npc[], text: string) {
    this.objective(text)
    for (const n of list) this.g.gang.wake(n)
    const stops = list.map(n => this.track(n, 'enemy', 'Enemy'))
    const live = list.map(() => true)
    let warned = false
    try {
      await this.until(() => {
        let left = 0
        let near = 1e9
        list.forEach((n, i) => {
          if (n.alive && !n.gone && !this.g.gang.surrendered(n)) {
            left++
            near = Math.min(near, n.pos.distanceTo(this.g.player.pos))
          } else if (live[i]) {
            live[i] = false
            stops[i]()
          }
        })
        this.counter('Defeated', list.length - left, list.length)
        if (left && near > 130) {
          if (!warned)
            this.g.notify('Too Far', 'Go back to the fight, or the mission fails.', 'bad')
          warned = true
          if (near > 220) this.lose('You walked away from the fight.')
        } else warned = false
        return left === 0
      })
    } finally {
      for (const s of stops) s()
      this.counter('', 0, 0)
    }
    this.objective('')
  }

  /** Gives a vehicle an AI driver that heads for a moving target. */
  chase(
    v: Vehicle,
    to: () => THREE.Vector3 | { x: number; z: number },
    speed: () => number = () => 0
  ) {
    const d = new Driver(this.g, v)
    this.drivers.push({ d, to, speed })
    return d
  }

  /** Whether a vehicle belongs to this mission, so that nobody clears it away. */
  owns(v: Vehicle) {
    return this.vehicles.includes(v)
  }

  /** Ties a boat up whenever you step off it, so it waits where you left it. */
  moor(v: Vehicle) {
    this.always(() => {
      if (this.g.player.vehicle === v || v.wrecked || !this.g.fleet.all.has(v)) return
      const { y } = v.body.linvel()
      v.body.setLinvel({ x: 0, y, z: 0 }, false)
    })
  }

  /** Takes a share of the damage off a vehicle, so bumps do not end a long drive. It never falls below least. */
  tough(v: Vehicle, soak = 0.5, least = 0) {
    v.soak = soak
    v.least = least
  }

  /** Takes the driver out of a vehicle and parks it. */
  halt(v: Vehicle) {
    const i = this.drivers.findIndex(k => k.d.v === v)
    if (i >= 0) this.drivers.splice(i, 1)
    v.input.throttle = 0
    v.input.steer = 0
    v.input.handbrake = true
    if (!v.wrecked && v !== this.g.player.vehicle) v.mode = 'rest'
  }

  /** A gunman who shoots at the player from a moving vehicle. */
  gunner(look: LookId, v: Vehicle, seat: number, skill = 0.12) {
    const { g } = this
    const n = this.actor(look, v.position.x, v.position.z, 0)
    n.team = 'gang'
    g.combat.arm(n.person, `gang${n.person.seed}`, 'pistol')
    this.seat(n, v, seat)
    let next = this.clock + 5
    this.always(() => {
      if (this.clock < next || v.wrecked || !n.alive || g.player.state === 'dead') return
      next = this.clock + 3 + Math.random() * 3.5
      const at = g.player.pos
      if (v.position.distanceTo(at) < 27 && g.clearView(v.position, at)) g.combat.npcShoot(n, skill)
    })
    return n
  }

  /** Seats someone in a vehicle for the rest of the mission. */
  seat(n: Npc, v: Vehicle, seat: number) {
    this.g.seats.set(n, { v, seat })
  }

  unseat(n: Npc) {
    this.g.unseat(n)
  }

  prop(o: THREE.Object3D) {
    this.g.view.scene.add(o)
    this.props.push(o)
    return o
  }

  /** Lets a vehicle stay in the world after the mission. */
  keepVehicle(v: Vehicle) {
    v.soak = v.least = 0
    const i = this.vehicles.indexOf(v)
    if (i >= 0) this.vehicles.splice(i, 1)
    this.g.traffic.loose.add(v)
  }

  /** Clears everything the mission put in the world. */
  dispose() {
    for (const f of this.endings.splice(0)) f()
    this.timer(null)
    this.counter('', 0, 0)
    store.set({ objective: '', subtitle: null, cinema: false })
    this.g.camera.shot = null
    for (const n of this.people) {
      this.g.unseat(n)
      this.g.gang.remove(n)
      if (n.gone) continue
      n.keep = false
      if (n.alive) {
        n.person.stop()
        n.mood = 'calm'
        if (n.team === 'gang') n.setMood('flee')
        n.team = 'civilian'
      }
    }
    for (const v of this.vehicles) {
      v.soak = v.least = 0
      this.halt(v)
      this.g.traffic.loose.add(v)
    }
    for (const o of this.props) this.g.view.scene.remove(o)
    this.g.setGoal(null)
    this.g.markers.clear()
  }
}
