import type { Bank } from './bank'
import { move, panner } from './engine'

type Cue = [start: number, bytes: number, seconds: number]
type At = { x: number; y: number; z: number }

const ROOT = `${import.meta.env.BASE_URL}audio/voices/`
/** Metres a second, for the pitch shift of someone you rush past. */
const SOUND = 343

interface Speaking {
  source: AudioBufferSourceNode
  pan: PannerNode
  at: At
  far: number
}

/**
 * Plays recorded lines at the place of whoever says them. Each voice is one file of small clips. A clip is
 * decoded only when someone says it, so a thousand lines cost little memory.
 */
export class Voices {
  private index: Record<string, Cue> = {}
  private readonly packs = new Map<string, Promise<ArrayBuffer | null>>()
  private readonly now: Speaking[] = []
  /** Lines that play or load now, so that cut() can end them. */
  private readonly live = new Map<string, AudioBufferSourceNode | null>()

  constructor(private readonly bank: () => Bank | undefined) {
    // Until the lines are recorded there is nothing to load, and people only move their lips.
    fetch(`${ROOT}index.json`)
      .then(r => (r.ok ? r.json() : {}))
      .then(i => {
        this.index = i as Record<string, Cue>
      })
      .catch(() => {})
  }

  /** Seconds a line lasts, or null when it has no recording. */
  length(id: string) {
    return this.index[id]?.[2] ?? null
  }

  private pack(voice: string) {
    let pack = this.packs.get(voice)
    if (!pack) {
      pack = fetch(`${ROOT}${voice}.bin`)
        .then(r => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null)
      this.packs.set(voice, pack)
    }
    return pack
  }

  /** Fetches some voices ahead of time, one after the other, once the city has loaded. */
  warm(list: string[]) {
    setTimeout(async () => {
      for (const v of list) await this.pack(v)
    }, 8000)
  }

  /** Says a line. at is read every frame, so the voice moves with the speaker. Null plays it flat, into out when given. loud lifts shouts over an engine. */
  async say(id: string, voice: string, at: At | null, loud = 1, out?: AudioNode) {
    const cue = this.index[id]
    const bank = this.bank()
    if (!cue || !bank || this.now.length > 5 || (this.lead && this.lead !== id)) return
    this.live.set(id, null)
    const data = await this.pack(voice)
    if (!data) return
    const { ctx } = bank
    const buffer = await ctx.decodeAudioData(data.slice(cue[0], cue[0] + cue[1])).catch(() => null)
    // Someone may have skipped the line while it loaded.
    if (!buffer || !this.live.has(id)) return
    const source = new AudioBufferSourceNode(ctx, { buffer })
    this.live.set(id, source)
    source.addEventListener('ended', () => this.live.delete(id))
    const gain = new GainNode(ctx, { gain: 1.15 * loud })
    if (!at) {
      // The commentator sits next to you, not in the street.
      source.connect(gain).connect(out ?? bank.world)
      source.start()
      return
    }
    const pan = panner(ctx, 2.6 + loud * 1.6)
    move(pan, at)
    source.connect(gain).connect(pan).connect(bank.world)
    pan.connect(new GainNode(ctx, { gain: 0.12 })).connect(bank.reverb)
    const s: Speaking = { source, pan, at, far: -1 }
    this.now.push(s)
    source.onended = () => {
      this.now.splice(this.now.indexOf(s), 1)
      pan.disconnect()
    }
    source.start()
  }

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
    for (const s of this.now) {
      move(s.pan, s.at)
      const d = Math.hypot(s.at.x - bank.ear.x, s.at.y - bank.ear.y, s.at.z - bank.ear.z)
      if (s.far >= 0) {
        const away = Math.max(-45, Math.min(45, (d - s.far) / dt))
        s.source.playbackRate.setTargetAtTime(SOUND / (SOUND + away), bank.ctx.currentTime, 0.06)
      }
      s.far = d
    }
  }
}
