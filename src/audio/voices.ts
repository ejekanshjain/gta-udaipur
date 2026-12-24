import type { Bank } from './bank'
import { move, panner } from './engine'

type Cue = [pack: number, start: number, bytes: number, seconds: number]
type Pack = [name: string, version: string, bytes: number]
type At = { x: number; y: number; z: number }

const ROOT = `${import.meta.env.BASE_URL}audio/voices/`
/** Metres a second, for the pitch shift of someone you rush past. */
const SOUND = 343
/** Most packs of whole sentences in memory, at up to 1 MB each. The browser cache keeps the rest. */
const KEEP = 16
/** People who can talk at the same time, and cries that may play on top of them. */
const TALKERS = 6
const CRIERS = 5
/** Seconds after which a cry comes too late to make sense. */
const LATE = 0.35

/** Which actor a person has: the first, second, or third recording of the same words. */
export type Cast = '' | '@b' | '@c'

/** Whoever says a line. Every frame gives them its loudness and how bright it sounds, both from 0 to 1, then null. */
export interface Mouth {
  voice: number | null
  tone: number
}

/** Seconds of sound behind each step of the lips. */
const STEP = 0.04

/** Loudness and brightness of a recording, step by step, for the lips. Even steps hold one and odd steps the other. */
function outline(buffer: AudioBuffer) {
  const data = buffer.getChannelData(0)
  const size = Math.floor(buffer.sampleRate * STEP)
  const out = new Float32Array(Math.ceil(data.length / size) * 2)
  let top = 0.02
  for (let i = 0; i < out.length; i += 2) {
    let power = 0
    let crossed = 0
    const from = (i / 2) * size
    const to = Math.min(data.length, from + size)
    // Every other sample is plenty to see a syllable.
    for (let k = from + 2; k < to; k += 2) {
      power += data[k] * data[k]
      if (data[k] > 0 !== data[k - 2] > 0) crossed++
    }
    out[i] = Math.sqrt(power / (size / 2))
    top = Math.max(top, out[i])
    // Vowels cross zero up to about 1,500 times a second, and an s far more.
    out[i + 1] = Math.min(1, crossed / STEP / 5000)
  }
  for (let i = 0; i < out.length; i += 2) out[i] = Math.min(1, (out[i] / top) * 1.35)
  return out
}

interface Speaking {
  source: AudioBufferSourceNode
  pan: PannerNode
  at: At
  far: number
  rate: number
  cry: boolean
}

interface Say {
  /** Lifts shouts over an engine. */
  loud?: number
  /** Where a voice without a place goes, such as the radio. */
  out?: AudioNode
  /** Playback speed, for a slight change of pitch. */
  rate?: number
  /** A gasp or a scream. It plays over talk, but only at once. */
  cry?: boolean
  /** Whose lips follow the sound. */
  mouth?: Mouth
}

/**
 * Plays recorded lines at the place of whoever says them. Each voice is one file of small clips. A clip is
 * decoded only when someone says it, so a thousand lines cost little memory.
 */
export class Voices {
  private index: Record<string, Cue> = {}
  private packs: Pack[] = []
  /** Loaded packs, the one used last at the end. */
  private readonly loaded = new Map<number, Promise<ArrayBuffer | null>>()
  /** Packs that are here, so that a line from them starts at once. */
  private readonly here = new Set<number>()
  private readonly now: Speaking[] = []
  private readonly mouths = new Set<{
    mouth: Mouth
    steps: Float32Array
    from: number
    rate: number
  }>()
  /** Lines that play or load now, so that cut() can end them. */
  private readonly live = new Map<string, AudioBufferSourceNode | null>()

  constructor(private readonly bank: () => Bank | undefined) {
    // Until the lines are recorded there is nothing to load, and people only move their lips.
    this.listed = fetch(`${ROOT}index.json`, { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : { packs: [], cues: {} }))
      .then((i: { packs: Pack[]; cues: Record<string, Cue> }) => {
        this.packs = i.packs
        this.index = i.cues
      })
      .catch(() => {})
  }

  /** Settles once the list of recordings is here. */
  private readonly listed: Promise<void>

  /** Seconds a line lasts, or null when it has no recording. */
  length(id: string) {
    return this.index[id]?.[3] ?? null
  }

  /** The actors recorded for a voice. */
  casts(voice: string): Cast[] {
    let list = this.actors.get(voice)
    if (!list) {
      list = (['', '@b', '@c'] as const).filter(c => this.packs.some(p => p[0] === voice + c))
      if (this.packs.length) this.actors.set(voice, list)
    }
    return list
  }
  private readonly actors = new Map<string, Cast[]>()

  private pack(at: number) {
    let pack = this.loaded.get(at)
    this.loaded.delete(at)
    const [name, version, bytes] = this.packs[at]
    // A pack of another length belongs to another version of the game, so its clips sit elsewhere.
    pack ??= fetch(`${ROOT}${name}.bin?v=${version}`)
      .then(r => (r.ok ? r.arrayBuffer() : null))
      .then(b => (b?.byteLength === bytes ? b : null))
      .catch(() => null)
      .then(b => {
        if (b) this.here.add(at)
        // A lost connection must not silence a voice for good.
        else this.loaded.delete(at)
        return b
      })
    this.loaded.set(at, pack)
    const long = [...this.loaded.keys()].filter(k => !/\.cry$|^story-/.test(this.packs[k][0]))
    if (long.length > KEEP) {
      this.loaded.delete(long[0])
      this.here.delete(long[0])
    }
    return pack
  }

  /** Whether a line can start at once. If not, its pack begins to load. Lines without a recording are always ready. */
  ready(id: string) {
    const cue = this.index[id]
    if (!cue || this.here.has(cue[0])) return true
    void this.pack(cue[0])
    return false
  }

  /** Fetches some voices ahead of time, one after the other, so they leave room for the city. */
  async warm(list: string[]) {
    await this.listed
    for (const v of list) await this.fetch(v)
  }

  /** Loads the pack with this name, such as housewife@b.cry. Costs nothing when it is there already. */
  async fetch(name: string) {
    const at = this.packs.findIndex(p => p[0] === name)
    if (at >= 0) await this.pack(at)
  }

  /** Says a line. at is read every frame, so the voice moves with the speaker. Null plays it flat. */
  async say(id: string, at: At | null, o: Say = {}) {
    const { loud = 1, out, rate = 1, cry = false, mouth } = o
    const cue = this.index[id]
    const bank = this.bank()
    if (!cue || !bank || (this.lead && this.lead !== id)) return
    if (at && this.now.filter(s => s.cry === cry).length >= (cry ? CRIERS : TALKERS)) return
    const { ctx } = bank
    const asked = ctx.currentTime
    this.live.set(id, null)
    const data = await this.pack(cue[0])
    const buffer =
      data && (await ctx.decodeAudioData(data.slice(cue[1], cue[1] + cue[2])).catch(() => null))
    // Someone may have skipped the line while it loaded.
    if (!buffer || !this.live.has(id) || (cry && ctx.currentTime - asked > LATE)) {
      if (!this.live.get(id)) this.live.delete(id)
      return
    }
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate })
    this.live.set(id, source)
    if (mouth) {
      const m = { mouth, steps: outline(buffer), from: ctx.currentTime, rate }
      this.mouths.add(m)
      source.addEventListener('ended', () => {
        this.mouths.delete(m)
        if (![...this.mouths].some(o => o.mouth === mouth)) mouth.voice = null
      })
    }
    const gain = new GainNode(ctx, { gain: 1.15 * loud })
    source.connect(gain)
    source.addEventListener('ended', () => {
      // Someone else may have started the same words meanwhile.
      if (this.live.get(id) === source) this.live.delete(id)
      gain.disconnect()
    })
    if (!at) {
      // The commentator sits next to you, not in the street.
      gain.connect(out ?? bank.speech)
      this.flat = out ? null : source
      source.start()
      return
    }
    const pan = panner(ctx, 2.6 + loud * 1.6)
    move(pan, at)
    const echo = new GainNode(ctx, { gain: 0.12 })
    gain.connect(pan).connect(bank.speech)
    pan.connect(echo).connect(bank.reverb)
    const s: Speaking = { source, pan, at, far: -1, rate, cry }
    this.now.push(s)
    source.addEventListener('ended', () => {
      this.now.splice(this.now.indexOf(s), 1)
      pan.disconnect()
      echo.disconnect()
    })
    source.start()
  }

  /** The line without a place that plays now, such as the commentator's. */
  private flat: AudioBufferSourceNode | null = null

  /** The story line that plays now. Nobody else speaks meanwhile, on the street or on the radio. */
  private lead: string | null = null

  /** Clears the air for a story line, or opens it again with null. */
  yield(id: string | null) {
    this.lead = id
    if (id) for (const other of [...this.live.keys()]) if (other !== id) this.cut(other)
  }

  /** Ends a line early. */
  cut(id: string) {
    this.live.get(id)?.stop()
    this.live.delete(id)
  }

  /** Moves the voices with their speakers and bends their pitch as you race past. Call every frame. */
  update(dt: number) {
    const bank = this.bank()
    if (!bank || !dt) return
    let near = !!this.flat && [...this.live.values()].includes(this.flat)
    for (const { mouth, steps, from, rate } of this.mouths) {
      // The lips lead the sound a little, as real ones do.
      const i = Math.floor(((bank.ctx.currentTime - from) * rate + 0.05) / STEP) * 2
      mouth.voice = steps[i] ?? 0
      mouth.tone = steps[i + 1] ?? 0
    }
    for (const s of this.now) {
      move(s.pan, s.at)
      const d = Math.hypot(s.at.x - bank.ear.x, s.at.y - bank.ear.y, s.at.z - bank.ear.z)
      if (s.far >= 0) {
        const away = Math.max(-45, Math.min(45, (d - s.far) / dt))
        s.source.playbackRate.setTargetAtTime(
          (s.rate * SOUND) / (SOUND + away),
          bank.ctx.currentTime,
          0.06
        )
      }
      s.far = d
      near ||= !s.cry && d < 11
    }
    bank.yield(this.lead ? 2 : near ? 1 : 0)
  }
}
