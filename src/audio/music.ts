import { type Bank, url } from './bank'
import clips from './clips.json'

export const STATIONS = [
  { id: 'folk', name: 'Radio Marudhar 91.7', tagline: 'Songs the desert remembers' },
  { id: 'pop', name: 'Dhamaal 104.2', tagline: 'Dhol, bass, and no brakes' },
  { id: 'lounge', name: 'Pichola Nights 98.0', tagline: 'Slow music for still water' },
  { id: 'devotional', name: 'Prabhat Vani 93.5', tagline: 'Bhajans from first light' },
  { id: 'rock', name: 'Highway 27 FM', tagline: 'Loud guitars for long roads' }
]
const LENGTH = clips.stations as Record<string, number>
/** Radio level under each tension level. */
const DUCK = [1, 0.5, 0.2, 0.14]

/** A streamed track that fades in and out. */
class Stream {
  private readonly el = new Audio()
  readonly gain: GainNode
  private id: string | null = null
  private timer = 0
  private held = false

  constructor(
    private readonly bank: Bank,
    out: AudioNode
  ) {
    this.el.loop = true
    this.el.preload = 'none'
    this.gain = new GainNode(bank.ctx, { gain: 0 })
    bank.ctx.createMediaElementSource(this.el).connect(this.gain).connect(out)
  }

  /** Plays a file from a position in seconds, or fades out for null. */
  play(id: string | null, o: { from?: number; level?: number; fade?: number } = {}) {
    if (id === this.id) return
    this.id = id
    const fade = o.fade ?? 0.3
    const now = this.bank.ctx.currentTime
    this.gain.gain.setTargetAtTime(0, now, id ? 0.04 : fade / 3)
    clearTimeout(this.timer)
    this.timer = window.setTimeout(
      () => {
        this.el.pause()
        if (!id) {
          // Emptying the element closes its connection, which browsers ration on HTTP/1.
          this.el.removeAttribute('src')
          this.el.load()
          return
        }
        this.el.src = url(id)
        if (o.from) this.el.currentTime = o.from
        this.gain.gain.setTargetAtTime(o.level ?? 1, this.bank.ctx.currentTime, fade / 3)
        this.start()
      },
      id ? 140 : fade * 1000 + 100
    )
  }
  hold() {
    this.held = true
    this.el.pause()
  }
  resume() {
    this.held = false
    this.start()
  }
  /** A station picked while the game is paused starts once it resumes. */
  private start() {
    if (!this.id || this.held) return
    this.el.play().catch(e => {
      // Changing the station aborts the last request, which is expected.
      if (e.name !== 'AbortError') console.warn(`The browser did not start ${this.id}.`, e)
    })
  }
}

/** Radio, mission tension, and the title theme. */
export class Music {
  /** Everything the car radio plays goes through here. */
  private readonly radioBus: GainNode
  private readonly songBus: GainNode
  private readonly voiceBus: GainNode
  private readonly tensionBus: GainNode
  private readonly radioStream: Stream
  private readonly title: Stream
  private stems: { source: AudioBufferSourceNode; gain: GainNode }[] = []
  private level = 0
  private quietAt = 0
  private station: string | null = null

  constructor(private readonly bank: Bank) {
    this.radioBus = new GainNode(bank.ctx)
    this.tensionBus = new GainNode(bank.ctx)
    this.radioBus.connect(bank.music)
    this.tensionBus.connect(bank.music)
    this.songBus = new GainNode(bank.ctx)
    this.voiceBus = new GainNode(bank.ctx, { gain: 1.4 })
    this.songBus.connect(this.radioBus)
    this.voiceBus.connect(this.radioBus)
    this.radioStream = new Stream(bank, this.songBus)
    this.title = new Stream(bank, bank.music)
  }

  /** Tunes in part-way through, because every station broadcasts whether or not you listen. */
  radio(id: string | null) {
    if (id === this.station) return
    this.station = id
    const at = STATIONS.findIndex(s => s.id === id)
    if (id && at < 0) throw new Error(`There is no radio station called ${id}.`)
    const from = id ? (Date.now() / 1000 + at * 71) % LENGTH[id] : 0
    this.radioStream.play(id, { from, level: 0.8, fade: id ? 0.5 : 0.25 })
  }

  tension(level: 0 | 1 | 2 | 3) {
    this.level = level
    this.radioBus.gain.setTargetAtTime(DUCK[level], this.bank.ctx.currentTime, 0.4)
    if (level) this.quietAt = 0
    this.tick()
  }

  /** Starts the three stems together once they load, and frees them after a quiet spell. */
  tick() {
    const { ctx } = this.bank
    if (!this.level && !this.stems.length) return
    const buffer = this.bank.buffer('tension')
    if (!buffer) return
    if (this.level && !this.stems.length) {
      const start = ctx.currentTime + 0.05
      this.stems = clips.tension.map(([at, length]) => {
        const source = new AudioBufferSourceNode(ctx, {
          buffer,
          loop: true,
          loopStart: at,
          loopEnd: at + length
        })
        const gain = new GainNode(ctx, { gain: 0 })
        source.connect(gain).connect(this.tensionBus)
        source.start(start, at)
        return { source, gain }
      })
    }
    this.stems.forEach((s, i) => {
      s.gain.gain.setTargetAtTime(
        i + 1 === this.level ? 0.85 : 0,
        ctx.currentTime,
        this.level ? 0.35 : 0.9
      )
    })
    if (this.level) return
    this.quietAt ||= ctx.currentTime
    if (ctx.currentTime - this.quietAt < 6) return
    for (const s of this.stems) {
      s.source.stop()
      s.gain.disconnect()
    }
    this.stems = []
    this.quietAt = 0
    this.bank.drop('tension')
  }

  /** The input for a voice on the radio, which the pause menu and the music slider also turn down. */
  get booth(): AudioNode {
    return this.voiceBus
  }

  /** Turns the song down while someone speaks over it. Turning it back up also cuts the speaker off. */
  duck(on: boolean) {
    this.voiceBus.gain.setTargetAtTime(on ? 1.4 : 0, this.bank.ctx.currentTime, on ? 0.01 : 0.06)
    this.songBus.gain.setTargetAtTime(on ? 0.22 : 1, this.bank.ctx.currentTime, on ? 0.12 : 0.5)
  }

  titleTheme(on: boolean) {
    this.title.play(on ? 'title' : null, { level: 0.9, fade: on ? 0.2 : 2.2 })
  }

  pause(on: boolean) {
    this.tensionBus.gain.setTargetAtTime(on ? 0 : 1, this.bank.ctx.currentTime, 0.06)
    if (on) this.radioStream.hold()
    else this.radioStream.resume()
  }
}
