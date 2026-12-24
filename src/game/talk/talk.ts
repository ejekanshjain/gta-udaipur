import * as THREE from 'three'
import { ACTIONS, type Action, type Area, type LookId, type Person } from '../../people'
import type { Game } from '../game'
import type { Npc } from '../npc'
import type { Fright } from '../reckless'
import { num } from '../save'
import { store } from '../store'
import { BUBBLES, type Bubble } from './bubbles'
import { type Act, answer, type Goods, type Meeting, options, purse, type Reply } from './choices'
import { Commentary } from './commentary'
import { type Kind, kindOf, looksFor, voiceOf } from './people'
import { type Line, Script, speakTime, type VoiceId } from './script'

/** Anyone who can speak: a person on foot, or a driver whose voice comes from the vehicle. */
interface Speaker {
  /** Remembers who spoke, so nobody shouts twice in a row. */
  key: object
  voice: VoiceId
  at: THREE.Vector3
  person: Person | null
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
  private readonly heads: ({ at: THREE.Vector3; high: number; until: number } | null)[] =
    BUBBLES.map(() => null)
  private bubbleId = 0
  private subtitle: { who: string; text: string } | null = null
  private subtitleEnd = 0
  private honks = 0
  private honkAt = 0
  private readonly timers: { at: number; run: () => void }[] = []

  constructor(private readonly g: Game) {
    this.commentary = new Commentary(g, () => this.script)
    void Script.load().then(s => {
      this.script = s
      // The heroes speak first and most often. Every other voice loads when its owner first speaks.
      g.sound.speech.warm(['veer', 'meera', 'commentator'])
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
    this.speak(n, place, true)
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
    return voice ? { key: n, voice, at: n.pos, person: n.person } : null
  }

  /** Someone on foot says a line that fits the situation. Returns how long it takes, or 0 when they have no words. */
  speak(n: Npc, situation: string, main = false, loud = 1) {
    const s = this.of(n)
    const t = s ? this.say(s, situation, main, loud) : 0
    if (!t) return 0
    const a = GESTURE[situation] ?? 'talk'
    const moving = n.speed > 0.5 || n.person.playing('sit')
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
    const line = script.pick(s.voice, situation)
    return line ? this.utter(s, line, main, loud) : 0
  }

  private utter(s: Speaker, line: Line, main: boolean, loud: number) {
    const { g } = this
    const seconds = g.sound.speech.length(line.id) ?? speakTime(line)
    this.rests.set(s.key, g.time + seconds)
    void g.sound.speech.say(line.id, line.voice, s.at, loud)
    if (s.person) s.person.speech = seconds
    const voice = this.script?.voices[line.voice]
    const who = voice?.name ?? ''
    const en = line.en === line.text ? '' : line.en
    if (main) this.show(who, voice?.language ?? '', line.text, en, seconds)
    else this.float(s, who, line.text, en, seconds)
    return seconds
  }

  /** The line at the bottom of the screen. Story talk always wins. */
  private show(who: string, language: string, text: string, en: string, seconds: number) {
    if (store.state.subtitle && store.state.subtitle !== this.subtitle) return
    this.subtitle = { who, text, language, en } as typeof this.subtitle
    this.subtitleEnd = this.g.time + seconds + 0.4
    store.set({ subtitle: this.subtitle })
  }

  /** Words over a head, for people you only overhear. */
  private float(s: Speaker, who: string, text: string, en: string, seconds: number) {
    if (s.at.distanceTo(this.g.player.pos) > 24) return
    const i = this.heads.findIndex(h => !h)
    if (i < 0) return
    const b = BUBBLES[i]
    b.who = who
    b.text = text
    b.en = en
    b.alpha = 0
    b.id = ++this.bubbleId
    this.heads[i] = {
      at: s.at,
      high: s.person ? s.person.height + 0.22 : 2.1,
      until: this.g.time + seconds + 0.3
    }
  }

  /** The hero says something to nobody in particular. Returns how long it takes. */
  hero(situation: string) {
    const { player } = this.g
    const s = { key: player, voice: player.hero, at: player.pos, person: player.person }
    return this.talking ? 0 : this.say(s, situation, true, 1.1)
  }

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

  private may(s: Speaker) {
    const { time } = this.g
    while (this.shouts.length && time - this.shouts[0] > 4) this.shouts.shift()
    return this.shouts.length < 3 && !this.busy(s.key) && !store.state.cinema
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
            : v.kind === 'auto'
              ? (v.position.x + v.position.z) % 2 > 1
                ? 'auto2'
                : 'auto1'
              : crew.length
                ? voiceOf(crew[0], riders[0]?.seed ?? 0.4)
                : null
      if (!voice) return
      who = { key: v, voice, at: v.position, person: riders[0] ?? null }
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

  /** Picks a conversation for people who stand together, with looks that suit the area. Null leaves them silent. */
  casting(area: Area): Casting | null {
    const { script, g } = this
    if (!script) return null
    const local = new Set(g.people.crowdFor(area))
    const from = Math.floor(Math.random() * script.talks.length)
    for (let i = 0; i < script.talks.length; i++) {
      const lines = script.talks[(from + i) % script.talks.length]
      if (this.chats.some(c => c.lines === lines)) continue
      const voices = [...new Set(lines.map(l => l.voice))]
      const looks: LookId[] = []
      for (const v of voices) {
        const fit = looksFor(v).filter(l => local.has(l))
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
      people[i].person.speech = 0
      cast.set(v, people[i])
    })
    this.chats.push({ cast, lines: c.lines, next: 0, at: 0 })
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
      if (near > 9 || g.time < c.at || this.talking || store.state.cinema) continue
      if (c.next >= c.lines.length) {
        // They have said it all. Much later they find something to talk about again.
        c.next = 0
        c.at = g.time + 90
        continue
      }
      const line = c.lines[c.next]
      const n = c.cast.get(line.voice)
      const s = n && this.of(n)
      if (!n || !s) continue
      c.next++
      const t = this.utter(s, line, false, 1)
      c.at = g.time + t + 0.35
      const a: Action = /laugh/.test(line.emotion) ? 'laugh' : 'talk'
      n.person.play(a, { loop: true })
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
      if (q > score && this.voiceFor(n)) {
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
    this.later(0.45, () => {
      if (this.partner !== n || !n.alive || n.gone) return
      const t =
        this.speak(n, say, true) || this.speak(n, 'smalltalk', true) || this.speak(n, 'greet', true)
      if (act === 'greet') memo.met++
      this.freeAt = g.time + Math.min(t, 1.6)
      this.leaveAt = g.time + t + PATIENCE
      this.follow(n, act, r, m, t)
    })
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
        g.sound.play('cash')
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
    this.place3d()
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
      this.search()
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
                : 'sell'
    this.anyone(say === 'sell' ? 12 : 7, say)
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

  /** Keeps each bubble over its speaker. */
  private place3d() {
    const { time, view } = this.g
    const { camera } = view
    for (let i = 0; i < BUBBLES.length; i++) {
      const h = this.heads[i]
      const b: Bubble = BUBBLES[i]
      if (!h) continue
      if (time > h.until) {
        this.heads[i] = null
        b.alpha = 0
        b.id = 0
        continue
      }
      V.copy(h.at)
      V.y += h.high
      const d = V.distanceTo(camera.position)
      V.project(camera)
      const ahead = Math.abs(V.z) <= 1 && Math.abs(V.x) < 0.96 && Math.abs(V.y) < 0.96
      b.x = V.x * 0.5 + 0.5
      b.y = 0.5 - V.y * 0.5
      b.alpha = ahead ? clamp((22 - d) / 6, 0, 1) : 0
    }
  }

  /** Forgets everyone nearby, for fast travel. */
  clear() {
    this.part()
    this.chats.length = 0
    this.stops.clear()
    this.timers.length = 0
    for (let i = 0; i < BUBBLES.length; i++) {
      this.heads[i] = null
      BUBBLES[i].alpha = 0
      BUBBLES[i].id = 0
    }
  }
}
