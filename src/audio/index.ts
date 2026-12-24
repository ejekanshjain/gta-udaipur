import type * as THREE from 'three'
import { AnimalCalls } from './animals'
import { Bank, download, type Space } from './bank'
import clips from './clips.json'
import { Engine, type EngineState, move, panner, thin } from './engine'
import { FRESH, type Fresh, FreshClips } from './fresh'
import { type Clip, MIX } from './mix'
import { Music, STATIONS } from './music'
import { Band, type Tune } from './street'
import { Voices } from './voices'

export type { Space } from './bank'
export type { EngineKind } from './engine'

import type { EngineKind } from './engine'

export type SoundId =
  | Fresh
  | 'pistol'
  | 'smg'
  | 'shotgun'
  | keyof typeof clips.guns.shots
  | 'dryFire'
  | 'reload'
  | 'ricochet'
  | 'punch'
  | 'whoosh'
  | 'lathi'
  | 'bodyFall'
  | 'crash'
  | 'crashSmall'
  | 'scrape'
  | 'glass'
  | 'explosion'
  | 'splash'
  | 'doorOpen'
  | 'doorClose'
  | 'starter'
  | 'horn'
  | 'hornBike'
  | 'hornTruck'
  | 'hornBus'
  | 'hornAuto'
  | 'hornLong'
  | 'hornBikeLong'
  | 'hornTruckLong'
  | 'hornBusLong'
  | 'hornAutoLong'
  | 'hornTruckTune'
  | 'bell'
  | 'templeBell'
  | 'conch'
  | 'trainHorn'
  | 'moo'
  | 'bark'
  | 'pigeons'
  | 'peacock'
  | 'gasp'
  | 'shout'
  | 'cheer'
  | 'step'
  | 'stepWater'
  | 'jump'
  | 'land'
  | 'pickup'
  | 'cash'
  | 'uiMove'
  | 'uiSelect'
  | 'uiBack'
  | 'missionStart'
  | 'missionPass'
  | 'missionFail'
  | 'wasted'
  | 'busted'
  | 'wantedUp'
  | 'phoneRing'
  | 'cameraClick'

export interface Ambience {
  traffic: number
  crowd: number
  water: number
  birds: number
  night: number
  temple: number
  wild: number
  airport: number
  bazaar: number
  ghat: number
  rain: number
  station: number
}
/** The recording of an evening aarti belongs to one temple, so it is a loop with a place. */
const BEDS = Object.keys(clips.beds).filter(k => k !== 'aarti') as (keyof Ambience)[]
/** Single sounds that drift in around the listener: which bed calls for them, chance a second, and loudness. */
const PASSING: [Clip | Fresh, keyof Ambience, number, number][] = [
  ['horn', 'traffic', 0.2, 0.3],
  ['hornBike', 'traffic', 0.26, 0.3],
  ['hornTruck', 'traffic', 0.05, 0.28],
  ['hornBus', 'traffic', 0.05, 0.25],
  ['bell', 'crowd', 0.07, 0.5],
  ['pigeons', 'crowd', 0.05, 0.6],
  ['moo', 'crowd', 0.02, 0.45],
  ['koel', 'birds', 0.08, 0.6],
  ['peacock', 'birds', 0.03, 0.4],
  ['peacock', 'wild', 0.03, 0.45],
  ['bark', 'night', 0.08, 0.35],
  ['templeBell', 'temple', 0.09, 0.5],
  ['conch', 'temple', 0.012, 0.4],
  ['bell', 'bazaar', 0.09, 0.5],
  ['coppersmith', 'bazaar', 0.05, 0.45],
  ['silversmith', 'bazaar', 0.04, 0.45],
  ['sewing', 'bazaar', 0.04, 0.45],
  ['griddle', 'bazaar', 0.05, 0.4],
  ['scale', 'bazaar', 0.03, 0.4],
  ['broom', 'bazaar', 0.02, 0.4],
  ['cooker', 'bazaar', 0.015, 0.4],
  ['transistor', 'bazaar', 0.02, 0.35],
  ['dogPack', 'night', 0.02, 0.4],
  ['trainPass', 'station', 0.012, 0.6],
  ['fingerWhistle', 'crowd', 0.01, 0.4],
  ['pigeons', 'ghat', 0.05, 0.6],
  ['oar', 'ghat', 0.06, 0.5],
  ['templeBell', 'ghat', 0.02, 0.35],
  ['trainHorn', 'station', 0.03, 0.5]
]
const MAX_VOICES = 32
const guns = clips.guns.shots as Record<string, number[][]>
const files: Record<string, number[][]> = {
  ...(clips.shots as Record<string, number[][]>),
  ...guns
}
const cues = clips.cues as Record<string, number[]>

interface Voice {
  source: AudioBufferSourceNode
  gain: GainNode
  id: Clip
  score: number
  began: number
}

/**
 * Loops that someone or something in the city makes: the minigun, its motor, a fire, and the bells of an aarti. Each has
 * its fade in seconds and its reach in metres.
 */
const LOOPS = {
  minigun: { fade: 0.018, near: 13 },
  motor: { fade: 0.05, near: 4 },
  fire: { fade: 0.35, near: 3.5 },
  aarti: { fade: 0.8, near: 9, free: true },
  fry: { fade: 0.6, near: 2.2 },
  men: { fade: 0.9, near: 6 },
  women: { fade: 0.9, near: 6 },
  children: { fade: 0.9, near: 6 },
  room: { fade: 0.6, near: 4 },
  under: { fade: 0.2, near: 20 },
  kite: { fade: 0.3, near: 30 },
  reel: { fade: 0.1, near: 4 },
  tin: { fade: 0.8, near: 4 },
  roof: { fade: 1.2, near: 20 },
  fountain: { fade: 0.8, near: 7 },
  cart: { fade: 0.4, near: 2.5 },
  stove: { fade: 0.6, near: 2 },
  cabin: { fade: 0.8, near: 6 },
  dirt: { fade: 0.06, near: 8 },
  road: { fade: 0.2, near: 8 },
  gravel: { fade: 0.2, near: 8 }
}

/** A looping sound with a level, such as tyre squeal. It frees its nodes after two silent seconds. */
class Held {
  private source?: AudioBufferSourceNode
  private gain?: GainNode
  private pan?: PannerNode
  private level = 0
  private quiet = 0
  /** The values last sent to the audio thread. */
  private sent = -1
  private rate = 1

  constructor(
    private readonly bank: Bank,
    private readonly file: string,
    private readonly clip: number[],
    private readonly o: { fade: number; near?: number; free?: boolean },
    private readonly out: GainNode = bank.world,
    /** A newer recording. While it loads, the loop stays silent and starts a moment later. */
    private readonly own?: () => ReturnType<FreshClips['loop']>
  ) {}

  set(level: number, at?: { x: number; y: number; z: number }, rate = 1) {
    // Snap to silence, so the last small step is always sent.
    this.level = level < 0.004 ? 0 : level
    if (!this.source) {
      if (!this.level) return
      const own = this.own?.()
      const buffer = own?.buffer ?? (this.file ? this.bank.buffer(this.file) : null)
      if (!buffer) return
      const { ctx } = this.bank
      const [start, length] = own?.clip ?? this.clip
      this.source = new AudioBufferSourceNode(ctx, {
        buffer,
        loop: true,
        loopStart: start,
        loopEnd: start + length
      })
      this.gain = new GainNode(ctx, { gain: 0 })
      this.source.connect(this.gain)
      if (this.o.near) {
        this.pan = panner(ctx, this.o.near)
        this.gain.connect(this.pan).connect(this.out)
        this.pan.connect(new GainNode(ctx, { gain: 0.3 })).connect(this.bank.reverb)
      } else this.gain.connect(this.out)
      this.source.start(0, start + Math.random() * length)
    }
    if (this.pan && at) move(this.pan, at)
    if (Math.abs(this.level - this.sent) < 0.004 && Math.abs(rate - this.rate) < 0.004) return
    this.sent = this.level
    this.rate = rate
    const now = this.bank.ctx.currentTime
    this.gain?.gain.setTargetAtTime(this.level, now, this.o.fade)
    this.source.playbackRate.setTargetAtTime(rate, now, 0.05)
  }

  /** Silent, with nothing playing. */
  get idle() {
    return !this.source && !this.level
  }

  /** Call twice a second. Retries a level whose file was still loading, and stops when silent. */
  tick() {
    if (this.level >= 0.002) {
      this.quiet = 0
      if (!this.source) this.set(this.level)
      return
    }
    if (!this.source || ++this.quiet < 4 + this.o.fade * 10) return
    this.source.stop()
    this.gain?.disconnect()
    this.pan?.disconnect()
    this.source = undefined
    this.gain = undefined
    this.pan = undefined
    this.sent = -1
    this.rate = 1
    if (this.o.free && this.file) this.bank.drop(this.file)
  }
}

/**
 * Everything the player hears. Make one at startup, then call unlock() from the first click or key press.
 * Other calls are safe before that: lasting state such as volume and the title theme applies on unlock,
 * and one-shots are dropped.
 */
export class Sound {
  readonly stations: { id: string; name: string; tagline: string }[] = STATIONS
  /** Voices of the animals, and hooves. */
  readonly animals = new AnimalCalls(
    () => (this.paused ? null : (this.bank ?? null)),
    () => this.fresh
  )
  /** Recorded speech of the people on the street. */
  readonly speech = new Voices(() => (this.paused ? undefined : this.bank))
  private bank?: Bank
  private music?: Music
  private fresh?: FreshClips
  private ready?: Promise<void>
  private readonly bytes = new Map<string, Promise<ArrayBuffer>>()
  private readonly voices: Voice[] = []
  private readonly engines = new Set<Engine>()
  private held?: { siren: Held; skid: Held; wind: Held; beds: Record<keyof Ambience, Held> }
  /** Loops that a gun or a fire holds, by who makes them. */
  private readonly loops = new Map<string, Held>()
  private readonly lastPlayed = new Map<Clip, number>()
  private readonly lastVariant = new Map<Clip, number>()
  private vol = { master: 1, music: 1, effects: 1 }
  private mood: Ambience = {
    traffic: 0,
    crowd: 0,
    water: 0,
    birds: 0,
    night: 0,
    temple: 0,
    wild: 0,
    airport: 0,
    bazaar: 0,
    ghat: 0,
    rain: 0,
    station: 0
  }
  private kind: Space = 'open'
  private station: string | null = null
  /** Level of the mission music. */
  tense: 0 | 1 | 2 | 3 = 0
  private theme = false
  private paused = false

  constructor() {
    for (const f of ['effects', 'guns', 'engines', 'cues', 'animals']) {
      const p = download(f)
      // The bank reports a failed download when it decodes the file.
      p.catch(() => {})
      this.bytes.set(f, p)
    }
  }

  /** Call from the first user gesture. Resolves when effects and engines can play. */
  unlock(): Promise<void> {
    if (this.ready) {
      void this.bank?.ctx.resume()
      return this.ready
    }
    const bank = new Bank(this.bytes)
    this.bank = bank
    this.music = new Music(bank)
    this.fresh = new FreshClips(bank)
    this.fresh.warm([
      'step',
      'stepRoad',
      'stepRun',
      'punch',
      'punchBody',
      'kick',
      'bodyFall',
      'carHit'
    ])
    // The rest waits until the city has loaded.
    setTimeout(
      () =>
        this.expect('doorOpen', 'doorClose', 'crash', 'crashSmall', 'glass', 'splash', 'thunder'),
      20_000
    )
    const [siren, skid, wind] = [clips.loops.siren, clips.loops.skid, clips.loops.wind]
    this.held = {
      siren: new Held(bank, 'effects', siren, { fade: 0.08, near: 14 }),
      skid: new Held(bank, 'effects', skid, { fade: 0.04 }, bank.world, this.newer('skid')),
      wind: new Held(bank, 'effects', wind, { fade: 0.15 }),
      beds: Object.fromEntries(
        BEDS.map(k => [
          k,
          new Held(
            bank,
            `bed-${k}`,
            [0.15, clips.beds[k]],
            { fade: 0.9, free: true },
            bank.beds,
            this.newer(k)
          )
        ])
      ) as Record<keyof Ambience, Held>
    }
    this.ready = Promise.all([
      bank.ctx.resume(),
      bank.load('effects'),
      bank.load('guns'),
      bank.load('engines'),
      bank.load('cues'),
      bank.load('animals')
    ]).then(() => {})
    this.volume(this.vol)
    bank.space(this.kind)
    if (this.theme) this.music.titleTheme(true)
    if (this.station) this.music.radio(this.station)
    if (this.tense) this.music.tension(this.tense)
    this.ambience(this.mood)
    if (this.paused) this.pause(true)
    setInterval(() => this.tick(), 500)
    return this.ready
  }

  /** Slider positions, 0..1. They are squared, so the middle of a slider sounds half as loud. */
  volume(v: { master: number; music: number; effects: number }): void {
    this.vol = { ...v }
    if (!this.bank) return
    const now = this.bank.ctx.currentTime
    this.bank.master.gain.setTargetAtTime(v.master ** 2, now, 0.03)
    this.bank.music.gain.setTargetAtTime(v.music ** 2, now, 0.03)
    this.bank.effects.gain.setTargetAtTime(v.effects ** 2, now, 0.03)
  }

  listener(pos: THREE.Vector3, forward: THREE.Vector3): void {
    if (!this.bank) return
    const { ear, ctx } = this.bank
    ear.x = pos.x
    ear.y = pos.y
    ear.z = pos.z
    const l = ctx.listener
    if (l.positionX) {
      l.positionX.value = pos.x
      l.positionY.value = pos.y
      l.positionZ.value = pos.z
      l.forwardX.value = forward.x
      l.forwardY.value = forward.y
      l.forwardZ.value = forward.z
    } else {
      // Firefox only has the older setters.
      l.setPosition(pos.x, pos.y, pos.z)
      l.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0)
    }
  }

  /** The reverb around the listener. */
  space(kind: Space): void {
    if (kind === this.kind) return
    this.kind = kind
    this.bank?.space(kind)
  }

  /** Gets sounds ready that are about to play, so the first one is already the right one. */
  expect(...ids: SoundId[]) {
    this.fresh?.warm(ids)
  }

  /** own keeps one take for whoever makes the sound, such as the horn of one car. */
  play(
    id: SoundId,
    o: { at?: THREE.Vector3; gain?: number; rate?: number; own?: number } = {}
  ): void {
    this.shot(id, o.at, o.gain ?? 1, o.rate ?? 1, o.own)
  }

  private shot(
    wanted: Clip | Fresh,
    at: { x: number; y: number; z: number } | undefined,
    level: number,
    rate: number,
    take?: number
  ) {
    const { bank } = this
    if (!bank) return
    const { ctx, ear } = bank
    // Without a recording of its own, a sound borrows the closest clip.
    const id: Clip = wanted in FRESH ? FRESH[wanted as Fresh][1] : (wanted as Clip)
    const mix = MIX[id]
    const menu = mix.rank === 9
    if (this.paused && !menu) return
    const now = ctx.currentTime
    // Two identical sounds in the same instant only make one louder and harsher.
    if (now - (this.lastPlayed.get(id) ?? -1) < 0.025) return
    const d = at ? Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z) : 0
    if (d > mix.far) return
    const fall = at ? (mix.near / Math.max(mix.near, d)) * Math.min(1, 4 * (1 - d / mix.far)) : 1
    const own = this.fresh?.pick(wanted)
    if (!own && wanted in FRESH) {
      const [, , speed = 1, quiet = 1]: readonly [string, Clip, number?, number?] =
        FRESH[wanted as Fresh]
      rate *= speed
      level *= quiet
    }
    const score = level * mix.gain * fall * mix.rank
    if (score < 0.002) return
    if (this.voices.length >= MAX_VOICES && !this.steal(score)) return

    const cue = cues[id]
    const variants = files[id]
    const buffer = own ?? bank.buffer(cue ? 'cues' : id in guns ? 'guns' : 'effects')
    if (!buffer) return
    let k = 0
    if (take !== undefined) k = Math.floor(take * 997) % variants.length
    else if (!own && !cue && variants.length > 1) {
      // Never the same recording twice running.
      k = Math.floor(Math.random() * (variants.length - 1))
      if (k >= (this.lastVariant.get(id) ?? variants.length)) k++
      this.lastVariant.set(id, k)
    }
    const [start, length] = own ? [0, own.duration] : (cue ?? variants[k])
    this.lastPlayed.set(id, now)

    const source = new AudioBufferSourceNode(ctx, {
      buffer,
      playbackRate: rate * (take === undefined ? 1 + (Math.random() * 2 - 1) * mix.vary : 1)
    })
    const gain = new GainNode(ctx, {
      gain: level * mix.gain * (menu ? 1 : 0.9 + Math.random() * 0.2)
    })
    source.connect(gain)
    let last: AudioNode = gain
    if (at) {
      // Air and walls take the top end away with distance.
      const air = new BiquadFilterNode(ctx, {
        type: 'lowpass',
        frequency: Math.max(600, 21_000 * Math.exp(-d / 95)),
        Q: 0.3
      })
      const p = panner(ctx, mix.near)
      move(p, at)
      last = gain.connect(air).connect(p)
    }
    last.connect(menu ? bank.ui : bank.world)
    if (mix.wet)
      last
        .connect(new GainNode(ctx, { gain: mix.wet * (1 + Math.min(1.5, d / 60)) }))
        .connect(bank.reverb)
    const voice: Voice = { source, gain, id, score, began: now }
    this.voices.push(voice)
    source.onended = () => {
      const i = this.voices.indexOf(voice)
      if (i >= 0) this.voices.splice(i, 1)
      last.disconnect()
      gain.disconnect()
    }
    source.start(0, start, length)
  }

  /** Fades out the least important voice if the new one matters more. */
  private steal(score: number) {
    let worst: Voice | undefined
    for (const v of this.voices) if (!worst || v.score < worst.score) worst = v
    if (!worst || worst.score >= score) return false
    const now = (this.bank as Bank).ctx.currentTime
    worst.gain.gain.setTargetAtTime(0, now, 0.008)
    worst.source.stop(now + 0.05)
    this.voices.splice(this.voices.indexOf(worst), 1)
    return true
  }

  /**
   * Continuous engine voice. rpm and load are 0..1. Set at to null for the player's own vehicle.
   * Call set() every frame. An engine that is too far to hear costs almost nothing.
   */
  engine(kind: EngineKind): { set(o: EngineState): void; stop(): void } {
    let voice: Engine | undefined
    let stopped = false
    return {
      set: o => {
        if (stopped || !this.bank) return
        voice ??= new Engine(this.bank, kind, this.engines)
        voice.set(o)
      },
      stop: () => {
        stopped = true
        voice?.stop()
      }
    }
  }

  /** A band that walks through the city, or null before the first click. Call update() every frame, then stop(). */
  band(tune: Tune) {
    return this.bank ? new Band(this.bank, tune) : null
  }

  private newer = (name: string) => () => this.fresh?.loop(name) ?? null
  /** Holds a loop for whoever makes it. Call it when the level changes, and with 0 to end it. */
  loop(name: keyof typeof LOOPS, who: string, level: number, at: THREE.Vector3, rate = 1) {
    if (!this.bank) return
    const key = `${name}|${who}`
    let l = this.loops.get(key)
    if (!l) {
      if (level <= 0) return
      l =
        name === 'aarti'
          ? new Held(this.bank, 'bed-aarti', [0.15, clips.beds.aarti], LOOPS.aarti)
          : new Held(
              this.bank,
              name in clips.guns.loops ? 'guns' : '',
              (clips.guns.loops as Record<string, number[]>)[name] ?? [0, 0],
              LOOPS[name],
              this.bank.world,
              this.newer(name)
            )
      this.loops.set(key, l)
    }
    l.set(level, at, rate)
  }

  siren(on: boolean, at: THREE.Vector3 | null): void {
    this.held?.siren.set(on ? 0.6 : 0, at ?? this.bank?.ear)
  }
  skid(amount: number): void {
    this.held?.skid.set(Math.min(1, amount) ** 1.3 * 0.5, undefined, 0.88 + amount * 0.2)
  }
  wind(amount: number): void {
    this.held?.wind.set(Math.min(1, amount) ** 1.6 * 0.5, undefined, 0.75 + amount * 0.6)
  }

  /** Ambient beds, each 0..1: traffic hum, market crowd, lake water, birds, crickets, temple, wild wind, airport. */
  ambience(m: Ambience): void {
    if (this.held && BEDS.every(k => Math.abs(m[k] - this.mood[k]) < 0.01)) {
      return
    }
    for (const k of BEDS) this.mood[k] = m[k]
    if (this.held) for (const k of BEDS) this.held.beds[k].set(m[k])
  }

  /** The station that plays, or null when the radio is off. */
  get tuned() {
    return this.station
  }

  /** Lets a radio voice speak over the song. Returns its length in seconds, or null when it has no recording. */
  host(id: string | null): number | null {
    const { music } = this
    music?.duck(!!id)
    const seconds = id ? this.speech.length(id) : null
    if (id && music && seconds !== null) void this.speech.say(id, null, { out: music.booth })
    return seconds
  }

  /** null switches the radio off. */
  radio(id: string | null): void {
    if (id === this.station) return
    this.station = id
    if (id && !this.paused) this.shot('tuning', undefined, 1, 1)
    this.music?.radio(id)
  }
  /** Tension music for missions: 0 off, 1 sneaking, 2 chase, 3 fight. Ducks the radio. */
  tension(level: 0 | 1 | 2 | 3): void {
    if (level === this.tense) return
    this.tense = level
    this.music?.tension(level)
  }
  titleTheme(on: boolean): void {
    this.theme = on
    this.music?.titleTheme(on)
  }
  /** Silences the city, the radio, and mission music. Menu sounds and the title theme keep playing. */
  pause(on: boolean): void {
    this.paused = on
    this.bank?.world.gain.setTargetAtTime(on ? 0 : 1, this.bank.ctx.currentTime, 0.05)
    this.music?.pause(on)
  }

  /** Stops every sound while the browser tab is hidden, because the game stands still then. */
  hush(on: boolean): void {
    if (on) void this.bank?.ctx.suspend()
    else void this.bank?.ctx.resume()
  }

  /** Slow housekeeping, twice a second. */
  private tick() {
    const { held, bank } = this
    if (!held || !bank) return
    this.music?.tick()
    thin(this.engines)
    held.siren.tick()
    held.skid.tick()
    held.wind.tick()
    for (const [k, l] of this.loops) {
      l.tick()
      if (l.idle) this.loops.delete(k)
    }
    for (const k of BEDS) held.beds[k].tick()
    if (this.paused) return
    for (const [id, bed, chance, level] of PASSING) {
      if (Math.random() > chance * this.mood[bed] * 0.5) continue
      const angle = Math.random() * Math.PI * 2
      const far = 18 + Math.random() * 50
      const { x, y, z } = bank.ear
      this.shot(
        id,
        { x: x + Math.sin(angle) * far, y: y + 2, z: z + Math.cos(angle) * far },
        level * 2,
        1
      )
      break
    }
  }
}
