import * as THREE from 'three'
import type { Cast } from '../../audio/voices'
import { ACTIONS, type Action, type Area, type LookId, type Person } from '../../people'
import { RICKSHAWS } from '../../vehicles'
import type { Game } from '../game'
import type { Npc } from '../npc'
import type { Player } from '../player'
import type { Fright } from '../reckless'
import { num } from '../save'
import { store } from '../store'
import { type Act, answer, type Goods, type Meeting, options, purse, type Reply } from './choices'
import { Commentary } from './commentary'
import { CRIES, type Cry, Hush } from './cries'
import { INSTEAD, Passing, SINGLE } from './passing'
import { castOf, type Kind, kindOf, looksFor, voiceOf } from './people'
import { type Line, Script, speakTime, type VoiceId } from './script'

/** Anyone who can speak: a person on foot, or a driver whose voice comes from the vehicle. */
interface Speaker {
  /** Remembers who spoke, so nobody shouts twice in a row. */
  key: object
  voice: VoiceId
  /** Which of the actors recorded for the voice. */
  cast: Cast
  at: THREE.Vector3
  person: Person | null
}

/** Someone without a body on the street, such as a driver. key tells them from everyone else. */
export interface Rider {
  key: object
  look: LookId
  seed: number
  at: THREE.Vector3
}

/** What someone remembers about you. */
interface Memo {
  anger: number
  liking: number
  met: number
  robbed: boolean
  /** Game time of the last word, so anger cools. */
  at: number
}

/** People who stand together and take turns. */
interface Chat {
  /** One person for each voice in the conversation. */
  cast: Map<VoiceId, Npc>
  lines: Line[]
  next: number
  at: number
  /** When the next one takes a turn at talking with their hands, out of earshot. */
  turn: number
}

export interface Casting {
  looks: LookId[]
  voices: VoiceId[]
  lines: Line[]
}

/** How close you must stand to talk. */
const REACH = 2.7
/** Seconds you may stay silent before they walk on. */
const PATIENCE = 9
/** Two people closer than this many metres do not get the same actor. */
const EARSHOT = 14
/** Nobody hears a cry from farther away. */
const CRY_FAR = 55
const V = new THREE.Vector3()
const { clamp } = THREE.MathUtils

const LABELS: Record<Act, string> = {
  greet: 'Greet',
  tease: 'Tease',
  calm: 'Calm',
  rob: 'Rob',
  praise: 'Compliment',
  ask: 'Ask',
  joke: 'Tell a Joke',
  buy: 'Buy',
  haggle: 'Haggle',
  half: 'Offer Half',
  less: 'Offer a Bit Less',
  give: 'Give ₹10',
  photo: 'Take Photo',
  show: 'Show the Way',
  point: 'Point the Way',
  refuse: 'Say No'
}

/** The body language of each answer. */
const GESTURE: Record<string, Action> = {
  greet: 'namaste',
  thanks: 'namaste',
  kind: 'namaste',
  bless: 'namaste',
  tip: 'namaste',
  laugh: 'laugh',
  joke: 'laugh',
  insult: 'argue',
  taunt: 'argue',
  chase: 'argue',
  bumped: 'argue',
  market: 'argue',
  footpath: 'argue',
  nearmiss: 'argue',
  cutoff: 'argue',
  honk: 'argue',
  hitnear: 'argue',
  thief: 'argue',
  photo: 'wave',
  police: 'phone'
}

/** Everything people say: talks with you, chats you overhear, and shouts at bad driving. */
export class Talk {
  script: Script | null = null
  readonly commentary: Commentary
  private readonly passing: Passing
  /** The person you face or talk to. */
  partner: Npc | null = null
  /** Someone agreed to follow you. The visitors' system listens. */
  onLead: (n: Npc, place: string) => void = () => {}
  /** A place someone wants to find, while they stand in front of you. */
  private place = ''
  private phase: Meeting['phase'] = 'near'
  private at = 0
  private price = 0
  /** You can answer from this moment. */
  private freeAt = 0
  private leaveAt = 0
  private lookAt = 0
  private swingEnd = 0
  private remarkAt = 20
  private readonly voices = new WeakMap<Npc, VoiceId>()
  private readonly casts = new WeakMap<object, Cast>()
  private readonly hush = new Hush()
  /** The line that someone is in the middle of. */
  private readonly lines = new WeakMap<object, { id: string; end: number }>()
  private warmAt = 0
  private readonly goods = new WeakMap<Npc, Goods>()
  private readonly kinds = new WeakMap<Npc, Kind>()
  private readonly tags = new WeakMap<Npc, string>()
  private readonly memos = new WeakMap<Npc, Memo>()
  /** Stall keepers know you from day to day, by the place of their stall. */
  private readonly regulars = new Map<string, Memo>()
  private readonly rests = new WeakMap<object, number>()
  private readonly chats: Chat[] = []
  /** People who stop for a moment to shout at you, and until when. */
  private readonly stops = new Map<Npc, number>()
  private readonly shouts: number[] = []
  private subtitle: { who: string; text: string; en: string } | null = null
  private subtitleEnd = 0
  private honks = 0
  private honkAt = 0
  private readonly timers: { at: number; run: () => void }[] = []

  constructor(private readonly g: Game) {
    this.commentary = new Commentary(g, () => this.script)
    this.passing = new Passing(g)
    void Script.load().then(s => {
      this.script = s
      // The heroes speak first and most often. Every other voice loads when its owner first speaks.
      const { hero } = g.player
      void g.sound.speech.warm([
        ...[`${hero}.cry`, hero, 'beatConstable', 'constable.cry', 'standDriver', 'hawker'],
        ...['commentator', 'townsman', 'aunty', 'watchman', hero === 'veer' ? 'meera' : 'veer']
      ])
    })
    g.traffic.reckless.listeners.add(f => this.fright(f))
    g.saves.add('talk', {
      write: () => [...this.regulars].slice(-60).map(([k, m]) => [k, m.liking, m.met]),
      read: d => {
        this.regulars.clear()
        if (!Array.isArray(d)) return
        for (const r of d)
          if (Array.isArray(r) && typeof r[0] === 'string')
            this.regulars.set(r[0], {
              anger: 0,
              liking: clamp(num(r[1], 0), -3, 3),
              met: Math.max(0, num(r[2], 0)),
              robbed: false,
              at: 0
            })
      }
    })
  }

  /** Says who someone is when their clothes do not tell, such as a tea seller or a guide. */
  cast(n: Npc, voice: VoiceId, o: { goods?: Goods; tag?: string; kind?: Kind } = {}) {
    this.voices.set(n, voice)
    if (o.goods) this.goods.set(n, o.goods)
    if (o.tag) this.tags.set(n, o.tag)
    if (o.kind) this.kinds.set(n, o.kind)
  }

  voiceFor(n: Npc) {
    let v = this.voices.get(n) ?? null
    if (!v) {
      v = voiceOf(n.look, n.person.seed)
      if (v) this.voices.set(n, v)
    }
    return v
  }

  /** The actor who speaks for someone, which stays the same for as long as you meet them. */
  private castFor(n: Npc, voice: VoiceId): Cast {
    let cast = this.casts.get(n)
    if (cast === undefined) {
      const near = new Set<Cast>()
      for (const o of this.g.crowd.all) {
        const c = o !== n && this.voices.get(o) === voice ? this.casts.get(o) : undefined
        if (c !== undefined && o.pos.distanceTo(n.pos) < EARSHOT) near.add(c)
      }
      const recorded = this.g.sound.speech.casts(voice)
      // The list of recordings may still be on its way.
      if (!recorded.length) return ''
      cast = castOf(n.look, n.person.seed, recorded, near)
      this.casts.set(n, cast)
    }
    return cast
  }

  private memo(n: Npc): Memo {
    const tag = this.tags.get(n)
    let m = this.memos.get(n) ?? (tag ? this.regulars.get(tag) : undefined)
    if (!m) m = { anger: 0, liking: 0, met: 0, robbed: false, at: this.g.time }
    this.memos.set(n, m)
    if (tag) this.regulars.set(tag, m)
    // Anger fades within a few minutes.
    m.anger = Math.max(0, m.anger - Math.max(0, this.g.time - m.at) / 60)
    m.at = this.g.time
    return m
  }

  /** True while someone stands still to talk or shout. The crowd leaves them alone meanwhile. */
  holds(n: Npc, dt: number) {
    const stop = this.stops.get(n)
    const mine = n === this.partner && this.phase !== 'near'
    if (!mine && (stop === undefined || this.g.time > stop)) {
      if (stop !== undefined) {
        this.stops.delete(n)
        n.person.stop('argue', 0.3)
      }
      return false
    }
    const p = this.g.player.pos
    n.halt(dt)
    n.face(p.x, p.z, dt)
    n.person.lookAt(V.copy(p).setY(p.y + (this.g.player.inVehicle ? 1.1 : 1.6)))
    return true
  }

  /** Whether a conversation with you is under way. */
  get talking() {
    return !!this.partner && this.phase !== 'near'
  }

  /** True for the moment someone shouts at your vehicle, so its engine makes room for them. */
  get shouted() {
    return this.shouts.length > 0 && this.g.time - this.shouts[this.shouts.length - 1] < 1.8
  }

  /** Someone walks up and asks for a place. place is a situation in the script, such as wayPalace. */
  ask(n: Npc, place: string) {
    if (this.talking || !this.ready()) return false
    this.partner = n
    this.place = place
    this.phase = 'way'
    if (!this.speak(n, place, true)) {
      // Their voice still loads. They come back to it in a moment.
      this.part(n)
      return false
    }
    this.leaveAt = this.freeAt + PATIENCE
    this.publish()
    return true
  }

  // Speaking

  private later(seconds: number, run: () => void) {
    this.timers.push({ at: this.g.time + seconds, run })
  }

  private of(n: Npc): Speaker | null {
    const voice = this.voiceFor(n)
    return voice
      ? { key: n, voice, cast: this.castFor(n, voice), at: n.pos, person: n.person }
      : null
  }

  /** Someone on foot says a line that fits the situation. Returns how long it takes, or 0 when they have no words. */
  speak(n: Npc, situation: string, main = false, loud = 1) {
    const s = this.of(n)
    const t = s ? this.say(s, situation, main, loud) : 0
    if (!t) return 0
    // Nobody walks off while you still read their words.
    if (main && n.mood === 'calm' && !n.act) this.hold(n, t + 0.4)
    // Whoever crouches or runs in fear only shouts.
    if (n.mood === 'cower' || n.mood === 'flee') return t
    const a = GESTURE[situation] ?? 'talk'
    const moving = n.speed > 0.5 || n.person.down
    n.person.play(a, { loop: ACTIONS[a].loop, upper: moving || a !== 'laugh' })
    if (ACTIONS[a].loop) this.later(t, () => n.person.stop(a, 0.35))
    n.person.feel(a === 'argue' ? 'angry' : a === 'laugh' || a === 'namaste' ? 'happy' : 'neutral')
    this.later(t + 2, () => n.person.feel('neutral'))
    return t
  }

  private say(s: Speaker, situation: string, main: boolean, loud = 1) {
    const { script, g } = this
    if (!script) return 0
    script.curses = g.settings.curses
    let line = script.pick(s.voice, situation)
    if (!line && SINGLE.has(s.voice)) line = script.pick(s.voice, INSTEAD[situation] ?? '')
    return line ? this.utter(s, line, main, loud) : 0
  }

  /** The recording of a line by the speaker's own actor, or by the first one. */
  private recording(s: Speaker, line: Line) {
    const own = line.id + s.cast
    return this.g.sound.speech.length(own) === null ? line.id : own
  }

  /** Says a line. While its recording still loads, nobody says anything, because a late line is worse than none. */
  private utter(s: Speaker, line: Line, main: boolean, loud: number) {
    const { g } = this
    const { speech } = g.sound
    const id = this.recording(s, line)
    if (!speech.ready(id) && !this.patient) return 0
    const seconds = speech.length(id) ?? speakTime(line)
    this.rests.set(s.key, g.time + seconds)
    this.lines.set(s.key, { id, end: g.time + seconds })
    void speech.say(id, s.at, { loud, mouth: s.person ?? undefined })
    if (s.person) s.person.speech = seconds
    // People you only overhear are heard, not subtitled, so the screen stays clear.
    if (main) this.show(line, seconds)
    return seconds
  }

  /** The line at the bottom of the screen. Story talk always wins. */
  private show(line: Line, seconds: number) {
    if (store.state.subtitle && store.state.subtitle !== this.subtitle) return
    this.subtitle = { who: '', text: line.text, en: line.en === line.text ? '' : line.en }
    // Some recordings end in a laugh or a breath. The words leave once anybody has read them.
    this.subtitleEnd = this.g.time + Math.min(seconds + 0.4, 1.8 + line.en.length * 0.06)
    store.set({ subtitle: this.subtitle })
  }

  /**
   * A single line from somewhere, outside any talk, such as a hawker's cry or a passenger's thanks. text shows it as a
   * subtitle. Returns how long it takes, or 0 when the voice has no such line.
   */
  tell(voice: VoiceId, situation: string, at: THREE.Vector3, text = true, loud = 1) {
    return this.say({ key: at, voice, cast: '', at, person: null }, situation, text, loud)
  }

  /** The hero says something to nobody in particular. Returns how long it takes. */
  hero(situation: string) {
    const { player } = this.g
    const s: Speaker = {
      key: player,
      voice: player.hero,
      cast: '',
      at: player.pos,
      person: player.person
    }
    return this.talking ? 0 : this.say(s, situation, true, 1.1)
  }

  /**
   * A gasp, a scream, or another short sound in that person's own voice. Rare enough that nobody sounds like a machine:
   * chance is how often it is heard at all, and each person rests between two. Returns whether it plays.
   */
  cry(who: Npc | Player | Rider, cry: Cry, chance = 1) {
    const { g, script } = this
    if (!script || Math.random() > chance || store.state.cinema) return false
    const s = this.throat(who)
    if (!s || s.at.distanceTo(g.player.pos) > CRY_FAR || !this.hush.allows(s.key, cry, g.time))
      return false
    const { loud, cuts } = CRIES[cry]
    const { speech } = g.sound
    const now = this.lines.get(s.key)
    if (now && g.time < now.end) {
      if (!cuts) return false
      speech.cut(now.id)
    }
    const line = script.pick(s.voice, cry)
    if (!line) return false
    const id = speech.length(line.id + s.cast) === null ? line.id : line.id + s.cast
    const seconds = speech.length(id)
    if (seconds === null) return false
    this.hush.cried(s.key, cry, g.time)
    // Words come after the cry, never over it.
    this.rests.set(s.key, Math.max(this.rests.get(s.key) ?? 0, g.time + seconds + 0.2))
    this.lines.set(s.key, { id, end: g.time + seconds })
    // The actors scream in falsetto, so a man in fright would sound like a woman. A slower tape brings him back down.
    const man = script.voices[s.voice].sex === 'm' && s.voice !== 'child'
    const low = man && (cry === 'plunge' || cry === 'scream') ? 0.88 : 1
    void speech.say(id, s.at, { loud, cry: true, rate: low * (0.97 + Math.random() * 0.06) })
    if (s.person) s.person.speech = seconds
    return true
  }

  /** Whose voice a cry has. People who speak in passing only borrow the voice that suits their look. */
  private throat(who: Npc | Player | Rider): Speaker | null {
    if (who === this.g.player) {
      const { hero, pos, person } = this.g.player
      return { key: who, voice: hero, cast: '', at: pos, person }
    }
    if ('key' in who) {
      const voice = voiceOf(who.look, who.seed, true)
      return (
        voice && { key: who.key, voice, cast: this.riderCast(who, voice), at: who.at, person: null }
      )
    }
    const n = who as Npc
    let voice = this.voiceFor(n)
    if (voice && !this.script?.has(voice, 'gasp')) voice = voiceOf(n.look, n.person.seed, true)
    return voice && { key: n, voice, cast: this.castFor(n, voice), at: n.pos, person: n.person }
  }

  private riderCast(r: Rider, voice: VoiceId): Cast {
    let cast = this.casts.get(r.key)
    if (cast === undefined) {
      cast = castOf(r.look, r.seed, this.g.sound.speech.casts(voice), new Set())
      this.casts.set(r.key, cast)
    }
    return cast
  }

  /** Fetches the cries of whoever is close, one at a time, because a late gasp is worse than none. */
  private warm() {
    const { g } = this
    if (g.time < this.warmAt) return
    this.warmAt = g.time + 0.4
    const n = g.crowd.nearest(g.player.pos, 32, m => m.alive && !this.warmed.has(m))
    if (!n) return
    this.warmed.add(n)
    const s = this.throat(n)
    if (s) void g.sound.speech.fetch(`${s.voice}${s.cast}.cry`)
  }
  private readonly warmed = new WeakSet<Npc>()

  /** Set while someone in a talk gives up waiting for a recording, so a dead connection never ends the talk. */
  private patient = false

  /** Fetches the sentences of whoever is close, one voice at a time. The police come first while they hunt you. */
  private gather() {
    const { g } = this
    if (this.gathering) return
    const fresh = (m: Npc) => m.alive && !this.gathered.has(m)
    const n =
      (g.police.stars > 0 &&
        g.crowd.nearest(g.player.pos, 45, m => fresh(m) && m.team === 'police')) ||
      g.crowd.nearest(g.player.pos, 16, fresh)
    if (!n) return
    this.gathered.add(n)
    const s = this.of(n)
    if (!s) return
    this.gathering = true
    void g.sound.speech.fetch(s.voice + s.cast).then(() => {
      this.gathering = false
    })
  }
  private gathering = false
  private readonly gathered = new WeakSet<Npc>()

  private busy(key: object) {
    return this.g.time < (this.rests.get(key) ?? 0)
  }

  /**
   * Someone reacts to what just happened. At most three people speak up within a few seconds, and the same person
   * waits before the next outburst.
   */
  react(n: Npc, situation: string, o: { main?: boolean; loud?: number; stop?: number } = {}) {
    const s = this.of(n)
    if (!s || !this.may(s)) return false
    const t = this.speak(n, situation, o.main, o.loud ?? 1.3)
    if (!t) return false
    this.outburst(s)
    if (o.stop && n.mood === 'calm') this.stops.set(n, this.g.time + Math.max(t, o.stop))
    return true
  }

  /** Keeps someone on the spot, facing you, for a few seconds. */
  hold(n: Npc, seconds: number) {
    this.stops.set(n, Math.max(this.stops.get(n) ?? 0, this.g.time + seconds))
  }

  private may(s: Speaker) {
    const { time } = this.g
    while (this.shouts.length && time - this.shouts[0] > 4) this.shouts.shift()
    return (
      this.shouts.length < 3 &&
      !this.busy(s.key) &&
      !store.state.cinema &&
      !this.g.missions.speaking
    )
  }

  private outburst(s: Speaker) {
    this.shouts.push(this.g.time)
    this.rests.set(s.key, this.g.time + 9)
  }

  // Bad driving

  /** Someone got a fright from your driving. They shout, and at times a witness joins in. */
  private fright(f: Fright) {
    const { g } = this
    const { how, kind } = f
    if (g.missions.active && how < 0.4) return
    // Calm brushes in slow traffic are part of life here.
    if (how < 0.12) return
    if (how > 0.6 && kind !== 'bump') this.commentary.say('nearmiss')
    let who: Speaker | null = null
    if (f.car) {
      const { v, crew, riders } = f.car
      const voice: VoiceId | null =
        v.spec.class === 'heavy'
          ? 'truckDriver'
          : v.kind === 'oldScooter'
            ? 'uncle'
            : RICKSHAWS.has(v.kind)
              ? this.driverOf(v)
              : crew.length
                ? voiceOf(crew[0], riders[0]?.seed ?? 0.4)
                : null
      if (!voice) return
      const seed = riders[0]?.seed ?? 0.4
      const cast = this.riderCast(
        { key: v, look: crew[0] ?? 'driver', seed, at: v.position },
        voice
      )
      who = { key: v, voice, cast, at: v.position, person: riders[0] ?? null }
      if (!this.may(who)) return
      const say =
        kind === 'bump'
          ? 'rammed'
          : kind === 'wrongWay'
            ? 'wrongside'
            : Math.random() < 0.3
              ? 'raw'
              : kind === 'swerve' && Math.random() < 0.4
                ? 'nearride'
                : 'cutoff'
      const t =
        this.say(who, say, true, 1.6) ||
        this.say(who, 'cutoff', true, 1.6) ||
        this.say(who, 'nearmiss', true, 1.6)
      if (!t) return
      this.outburst(who)
      const driver = riders[0]
      if (driver) {
        // Lean out and look at whoever did it.
        driver.feel('angry')
        this.later(4, () => driver.feel('neutral'))
      }
    } else if (f.npc) {
      const n = f.npc
      const riding = g.player.state === 'riding'
      const say = riding
        ? 'beast'
        : kind === 'footpath'
          ? 'footpath'
          : Math.random() < 0.35
            ? 'raw'
            : Math.random() < 0.5
              ? 'market'
              : 'nearmiss'
      if (!this.react(n, say, { main: true, loud: 1.6, stop: 2.6 })) return
      this.memo(n).anger += 0.6
      this.slapsBonnet(n)
    }
    if (how > 0.5) this.witness(f.at, f.npc, kind === 'bump' ? 'hitnear' : 'raw')
  }

  private readonly drivers = new WeakMap<object, VoiceId>()
  /** An auto driver keeps his voice for as long as you meet him. */
  private driverOf(v: object) {
    let voice = this.drivers.get(v)
    if (!voice) {
      voice = (['auto1', 'auto2', 'standDriver'] as const)[Math.floor(Math.random() * 3)]
      this.drivers.set(v, voice)
    }
    return voice
  }

  /** Someone with the camera pointed at them, or close to it, has something to say about it. */
  photo() {
    this.anyone(10, 'photo')
  }

  /** A bystander joins the shouting a beat later. */
  witness(at: THREE.Vector3, not: Npc | null, situation: string) {
    const n = this.g.crowd.nearest(
      at,
      15,
      m => m !== not && m.alive && m.mood === 'calm' && m.downFor === 0 && !this.busy(m)
    )
    if (n) this.later(0.5 + Math.random() * 0.7, () => this.react(n, situation, { stop: 2.2 }))
  }

  /** Someone angry next to a vehicle that stopped gives the bonnet a slap. */
  private slapsBonnet(n: Npc) {
    let tries = 0
    const look = () => {
      const { player, sound } = this.g
      const v = player.vehicle
      if (!v || n.gone || n.mood !== 'calm' || ++tries > 8) return
      if (Math.abs(v.speed) < 1.5 && n.pos.distanceTo(v.position) < v.spec.size.z / 2 + 1.6) {
        this.stops.set(n, this.g.time + 1.6)
        n.person.play('punchR', { upper: true, rate: 0.9 })
        this.later(0.2, () => sound.play('lathi', { at: n.pos, gain: 0.7 }))
        return
      }
      this.later(0.4, look)
    }
    this.later(0.6, look)
  }

  // Overheard chats

  /**
   * Picks a conversation for people who stand together, with looks that suit the area. drivers asks for one with an auto
   * driver in it. Null leaves them silent.
   */
  casting(area: Area, drivers = false): Casting | null {
    const { script, g } = this
    if (!script) return null
    const local = new Set(g.people.crowdFor(area))
    const from = Math.floor(Math.random() * script.talks.length)
    for (let i = 0; i < script.talks.length; i++) {
      const lines = script.talks[(from + i) % script.talks.length]
      if (this.chats.some(c => c.lines === lines)) continue
      const voices = [...new Set(lines.map(l => l.voice))]
      if (drivers && !voices.some(v => v === 'auto1' || v === 'auto2')) continue
      const looks: LookId[] = []
      for (const v of voices) {
        const fit =
          v === 'auto1' || v === 'auto2' ? ['driver'] : looksFor(v).filter(l => local.has(l))
        if (!fit.length) break
        looks.push(fit[Math.floor(Math.random() * fit.length)])
      }
      if (looks.length === voices.length) return { looks, voices, lines }
    }
    return null
  }

  /** Starts a chat between people the crowd placed. It plays once you come near. */
  chat(people: Npc[], c: Casting) {
    const cast = new Map<VoiceId, Npc>()
    c.voices.forEach((v, i) => {
      this.cast(people[i], v)
      // The actors of a conversation recorded it together.
      this.casts.set(people[i], '')
      people[i].person.speech = 0
      cast.set(v, people[i])
    })
    this.chats.push({ cast, lines: c.lines, next: 0, at: 0, turn: 0 })
  }

  /** Whether someone stands in a chat, where their eyes follow whoever speaks. */
  chatting(n: Npc) {
    for (const c of this.chats) for (const m of c.cast.values()) if (m === n) return true
    return false
  }

  private overhear() {
    const { g, chats } = this
    const p = g.player.pos
    for (let i = chats.length - 1; i >= 0; i--) {
      const c = chats[i]
      let near = 1e9
      let over = false
      for (const n of c.cast.values()) {
        if (n.gone || n.mood !== 'calm' || n === this.partner) over = true
        near = Math.min(near, n.pos.distanceTo(p))
      }
      if (over) {
        for (const n of c.cast.values()) if (!n.gone && n !== this.partner) n.person.speech = null
        chats.splice(i, 1)
        continue
      }
      const quiet = near > 9 || g.time < c.at || this.talking || store.state.cinema
      // Out of earshot, or between two talks, they go on with their hands.
      if (quiet && near < 60 && g.time > c.turn && g.time > c.at - 88) this.gesticulate(c)
      if (quiet) continue
      if (c.next >= c.lines.length) {
        // They have said it all. Much later they find something to talk about again.
        c.next = 0
        c.at = g.time + 90
        continue
      }
      const line = c.lines[c.next]
      const n = c.cast.get(line.voice)
      const s = n && this.of(n)
      if (!n || !s || !g.sound.speech.ready(this.recording(s, line))) continue
      c.next++
      const t = this.utter(s, line, false, 1)
      c.at = g.time + t + 0.35
      const a: Action = /laugh/.test(line.emotion) ? 'laugh' : 'talk'
      c.turn = c.at + 3
      n.person.play(a, { loop: true })
      // The others stop talking with their hands, watch the speaker, and nod now and then.
      for (const o of c.cast.values()) {
        if (o === n) continue
        o.person.play('listen', { loop: true })
        o.person.lookAt(V.copy(n.pos).setY(n.pos.y + n.person.eyeHeight))
        this.later(t * (0.5 + Math.random() * 0.5), () => o.person.agree())
      }
      n.person.lookAt(null)
    }
  }

  /** Someone in a group takes the next turn, too far off to hear, and the others watch and nod. */
  private gesticulate(c: Chat) {
    const all = [...c.cast.values()]
    const n = all[Math.floor(Math.random() * all.length)]
    const t = 3 + Math.random() * 4
    c.turn = this.g.time + t
    const r = Math.random()
    n.person.play(r < 0.1 ? 'laugh' : r < 0.2 ? 'quarrel' : 'talk', { loop: true })
    n.person.lookAt(null)
    for (const o of all) {
      if (o === n) continue
      o.person.play('listen', { loop: true })
      o.person.lookAt(V.copy(n.pos).setY(n.pos.y + n.person.eyeHeight))
      const say = Math.random()
      this.later(t * (0.3 + Math.random() * 0.6), () => {
        if (say < 0.45 && o.person.playing('listen'))
          o.person.play(say < 0.35 ? 'nod' : 'refuse', { upper: true })
      })
    }
  }

  // You and one person

  private ready() {
    const { g } = this
    const p = g.player
    return p.state === 'foot' && !p.frozen && !g.missions.active && !store.state.cinema && !g.safe
  }

  private meeting(n: Npc, voice: VoiceId): Meeting {
    const { g } = this
    const m = this.memo(n)
    const { hour } = g.view.sky
    const kind = this.kinds.get(n) ?? kindOf(voice)
    const goods = this.goods.get(n) ?? null
    return {
      voice,
      kind,
      phase: this.phase,
      anger: m.anger,
      liking: m.liking,
      met: m.met,
      armed: store.state.weapon !== 'fists',
      stars: g.police.stars,
      fame: g.missions.done.size / g.missions.total,
      hour,
      rain: g.weather.rain,
      hot: hour > 11.5 && hour < 16.5 && g.weather.state === 'clear',
      goods,
      robbed: m.robbed
    }
  }

  /** The person you look at and can reach. */
  private find() {
    const { g } = this
    const { player, crowd, camera } = g
    const sx = Math.sin(player.heading)
    const sz = Math.cos(player.heading)
    let best: Npc | null = null
    let score = 0.45
    for (const n of crowd.all) {
      if (n.keep || !n.alive || n.downFor > 0 || n.mood !== 'calm' || g.seats.has(n)) continue
      const dx = n.pos.x - player.pos.x
      const dz = n.pos.z - player.pos.z
      const d = Math.hypot(dx, dz)
      if (d > REACH || d < 0.1 || Math.abs(n.pos.y - player.pos.y) > 1.2) continue
      const face = (dx * sx + dz * sz) / d
      const look = (dx * camera.forward.x + dz * camera.forward.z) / d
      const q = Math.max(face, look) - d * 0.12 + (n === this.partner ? 0.25 : 0)
      const voice = q > score ? this.voiceFor(n) : null
      if (voice && !SINGLE.has(voice)) {
        score = q
        best = n
      }
    }
    return best
  }

  private publish() {
    const n = this.partner
    const voice = n && this.voiceFor(n)
    if (!n || !voice || this.g.time < this.freeAt) {
      if (store.state.talk) store.set({ talk: null })
      return
    }
    const m = this.meeting(n, voice)
    const list = options(m)
    this.at = Math.min(this.at, list.length - 1)
    const old = store.state.talk
    if (old && old.at === this.at && old.options.every((o, i) => o.act === list[i])) return
    store.set({
      talk: {
        who: this.script?.voices[voice].name ?? '',
        at: this.at,
        options: list.map(act => ({ act, label: this.label(act, m.goods) }))
      }
    })
  }

  private label(act: Act, goods: Goods | null) {
    if (!goods) return LABELS[act]
    const p = this.price || goods.price
    if (act === 'buy') return `Buy ${goods.name} for ₹${p}`
    if (act === 'half') return `Offer ₹${Math.ceil(p / 2)}`
    if (act === 'less') return `Offer ₹${Math.ceil(p * 0.75)}`
    return LABELS[act]
  }

  /** You chose something. The other person answers, and the talk goes on or ends. */
  private choose(act: Act) {
    const { g } = this
    const n = this.partner
    const voice = n && this.voiceFor(n)
    if (!n || !voice) return
    const m = this.meeting(n, voice)
    const memo = this.memo(n)
    const r = answer(m, act, Math.random())
    if (r.anger !== undefined) memo.anger = r.anger
    if (r.liking) memo.liking = clamp(memo.liking + r.liking, -3, 3)
    this.gesture(act, m)
    if (this.phase === 'near') {
      this.phase = 'open'
      this.swingEnd = g.time + 1.4
    }
    if (n.mood === 'calm') n.person.stop()
    const say =
      act === 'greet' && memo.met > 0 && r.say === 'smalltalk' && Math.random() < 0.6
        ? 'again'
        : act === 'greet' && r.say === 'smalltalk' && Math.random() < 0.4
          ? 'joke'
          : r.say
    // A short pause, as people have before they answer.
    this.freeAt = g.time + 1e6
    this.leaveAt = this.freeAt
    store.set({ talk: null })
    this.at = 0
    const until = g.time + 4
    const reply = () => {
      if (this.partner !== n || !n.alive || n.gone) return
      const s = this.of(n)
      this.patient = g.time > until
      const t =
        this.speak(n, say, true) || this.speak(n, 'smalltalk', true) || this.speak(n, 'greet', true)
      this.patient = false
      // Their voice still loads, so they take a moment longer to think.
      if (!t && s && g.time < until) {
        this.later(0.2, reply)
        return
      }
      if (act === 'greet') memo.met++
      this.freeAt = g.time + Math.min(t, 1.6)
      this.leaveAt = g.time + t + PATIENCE
      this.follow(n, act, r, m, t)
    }
    this.later(0.45, reply)
  }

  private gesture(act: Act, m: Meeting) {
    const { person } = this.g.player
    const a: Action =
      act === 'greet'
        ? m.kind === 'child' || m.kind === 'tourist'
          ? 'wave'
          : 'namaste'
        : act === 'tease'
          ? 'argue'
          : act === 'photo'
            ? 'photo'
            : act === 'joke'
              ? 'laugh'
              : 'talk'
    person.play(a, { upper: true, loop: ACTIONS[a].loop })
    if (ACTIONS[a].loop) this.later(1.3, () => person.stop(a, 0.3))
  }

  private follow(n: Npc, act: Act, r: Reply, m: Meeting, seconds: number) {
    const { g } = this
    const end = (wait = seconds) => {
      this.freeAt = g.time + 1e6
      this.later(wait, () => this.part(n))
    }
    switch (r.next) {
      case 'open':
        this.phase = 'open'
        return
      case 'price':
        this.price ||= m.goods?.price ?? 0
        this.phase = 'price'
        return
      case 'sold': {
        const goods = m.goods
        if (!goods) return end()
        const asked = this.price || goods.price
        const pays = Math.ceil(asked * (act === 'half' ? 0.5 : act === 'less' ? 0.75 : 1))
        if (g.money < pays) {
          g.notify('Not Enough Money', `You need ₹${pays}.`, 'bad')
          return end()
        }
        g.pay(-pays)
        g.sound.play('coins', { at: n.pos })
        g.sound.play('cash', { gain: 0.5 })
        if (goods.heal) g.player.health = Math.min(100, g.player.health + goods.heal)
        this.memo(n).liking = Math.min(3, this.memo(n).liking + 0.5)
        this.price = 0
        this.phase = 'open'
        return
      }
      case 'slap':
        this.later(Math.min(0.5, seconds), () => g.crowd.swing(n, 3, 'punchR'))
        return end()
      case 'fight':
      case 'chase':
        this.later(Math.min(1, seconds * 0.6), () => {
          this.part(n)
          g.crowd.rile(n)
        })
        return
      case 'flee':
        this.later(Math.min(1.2, seconds), () => {
          this.part(n)
          g.crowd.startle(n, g.player.pos)
        })
        return
      case 'police':
        if (m.kind === 'police') g.police.crime('assault', n.pos)
        else
          this.later(seconds + 3, () => {
            if (n.alive && !n.gone && n.pos.distanceTo(g.player.pos) < 40)
              g.police.crime('assault', n.pos)
          })
        return end()
      case 'hand': {
        this.memo(n).robbed = true
        n.person.play('handsUp', { loop: true, upper: true })
        this.later(Math.min(1.4, seconds), () => {
          if (!n.alive || n.gone) return
          n.person.stop('handsUp')
          g.pay(purse(m.kind, !!m.goods, Math.random()))
          g.police.crime('theft', n.pos)
          this.part(n)
          g.crowd.startle(n, g.player.pos)
        })
        return
      }
      case 'lead': {
        const { place } = this
        this.later(seconds * 0.7, () => {
          this.part(n)
          this.onLead(n, place)
        })
        return
      }
      case 'photo':
        g.sound.play('cameraClick')
        this.phase = 'open'
        return
      case 'end':
        if (act === 'give' && g.money >= 10) g.pay(-10)
        return end()
    }
  }

  /** The talk is over, and both go their way. */
  part(n: Npc | null = this.partner) {
    if (!n || n !== this.partner) return
    this.partner = null
    this.phase = 'near'
    this.place = ''
    this.price = 0
    this.at = 0
    this.freeAt = this.g.time + 1.2
    n.person.lookAt(null)
    n.person.speech = null
    if (store.state.talk) store.set({ talk: null })
  }

  // Every frame

  update(dt: number) {
    const { g, timers } = this
    const { time, player, input } = g
    for (let i = timers.length - 1; i >= 0; i--)
      if (time >= timers[i].at) timers.splice(i, 1)[0].run()
    g.sound.speech.update(dt)
    this.commentary.update()
    if (this.subtitle && time > this.subtitleEnd) {
      if (store.state.subtitle === this.subtitle) store.set({ subtitle: null })
      this.subtitle = null
    }
    if (player.inVehicle && input.hit('horn')) {
      this.honks = time - this.honkAt < 2.5 ? this.honks + 1 : 1
      this.honkAt = time
      if (this.honks > 3) {
        this.honks = 0
        this.anyone(14, 'honk', 2)
      }
    }
    if (time > this.lookAt) {
      this.lookAt = time + 0.12
      this.overhear()
      this.around()
      this.passing.update()
      this.search()
      this.warm()
      this.gather()
    }
    const n = this.partner
    if (!n) return
    if (this.talking) {
      const d = n.pos.distanceTo(player.pos)
      if (!this.ready() || n.gone || !n.alive || n.mood !== 'calm' || d > REACH + 1.4) {
        const left = !n.gone && n.alive && n.mood === 'calm' && this.ready()
        this.part(n)
        if (left && Math.random() < 0.5) this.speak(n, 'bye')
        return
      }
      if (time > this.leaveAt) {
        if (this.place) this.speak(n, 'giveup', true)
        this.part(n)
        return
      }
      if (player.speed < 0.3) player.turnTo(n.pos.x, n.pos.z)
      if (time < this.swingEnd) {
        // Ease the view over the shoulder, so you see who you talk to. Any move of your own takes it back.
        if (input.lookX || player.speed > 0.4) this.swingEnd = 0
        const want = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z) + 0.5
        const gap = Math.atan2(Math.sin(want - g.camera.yaw), Math.cos(want - g.camera.yaw))
        g.camera.yaw += gap * Math.min(1, dt * 3.2)
      }
    }
    const { talk } = store.state
    if (!talk || time < this.freeAt) return
    const count = talk.options.length
    const step = (this.talking ? Math.sign(input.wheel) : 0) + (input.hit('radio') ? 1 : 0)
    if (this.talking) input.wheel = 0
    if (step) {
      this.at = (this.at + step + count) % count
      g.sound.play('uiMove', { gain: 0.5 })
      store.set({ talk: { ...talk, at: this.at } })
      return
    }
    if (input.hit('use')) this.choose(talk.options[this.at].act as Act)
  }

  /** Finds whom you could talk to, and refreshes what you could say. */
  private search() {
    if (!this.talking) {
      const free = this.ready() && this.g.time > this.freeAt && !this.g.player.aiming
      const hunted = this.g.police.stars > 0 && store.state.weapon !== 'fists'
      const busy =
        !free || hunted || store.state.prompt.includes('{E}') || this.g.player.speed > 4.5
      const n = busy ? null : this.find()
      if (n !== this.partner) {
        this.partner = n
        this.at = 0
        const s = n && this.of(n)
        // Their answers load while you decide what to say.
        if (s) void this.g.sound.speech.fetch(s.voice + s.cast)
      }
    }
    this.publish()
  }

  /** Remarks from passers-by about the weather, your fame, the animal under you, or your horn. */
  private around() {
    const { g } = this
    const { time, player } = g
    if (time < this.remarkAt) return
    this.remarkAt = time + 7 + Math.random() * 9
    if (g.missions.active || store.state.cinema || player.inVehicle || this.talking) return
    if (g.riding.riding) {
      this.anyone(13, g.riding.beast?.kind === 'buffalo' ? 'buffalo' : 'beast')
      return
    }
    const { hour } = g.view.sky
    const say =
      g.police.stars > 1
        ? 'wanted'
        : g.weather.rain > 0.3
          ? g.weather.rain > 0.75 && Math.random() < 0.5
            ? 'flood'
            : 'rain'
          : g.missions.done.size / g.missions.total > 0.4 && Math.random() < 0.3
            ? 'fame'
            : hour > 22 || hour < 4.5
              ? 'night'
              : hour > 12 && hour < 16 && g.weather.state === 'clear'
                ? 'heat'
                : ((Math.random() < 0.6 ? this.passing.topic() : null) ?? 'sell')
    this.anyone(say === 'sell' ? 12 : 14, say)
  }

  /** The nearest free person with words for a situation says them. */
  private anyone(range: number, situation: string, stop = 0) {
    const { g, script } = this
    if (!script) return
    const n = g.crowd.nearest(g.player.pos, range, m => {
      if (m.mood !== 'calm' || !m.alive || m.keep || m.downFor > 0 || g.seats.has(m)) return false
      if (this.busy(m) || (situation === 'sell' && !this.goods.has(m))) return false
      const v = this.voiceFor(m)
      return !!v && script.has(v, situation)
    })
    if (n) this.react(n, situation, { loud: 1.1, stop })
  }

  /** Forgets everyone nearby, for fast travel. */
  clear() {
    this.part()
    this.chats.length = 0
    this.stops.clear()
    this.timers.length = 0
  }
}
