export type Space = 'lane' | 'open' | 'interior'

const url = (name: string) => `${import.meta.env.BASE_URL}audio/${name}.ogg`

/**
 * The audio graph and the decoded files that every voice shares.
 *
 * Sounds in the city go to `world`, which the pause menu mutes. Speech, engines, and beds reach it through groups of
 * their own, so engines and the street make room while someone speaks. Menu sounds go to `ui`, and all music goes to
 * `music`. The three meet at the master gain, ahead of a limiter.
 */
export class Bank {
  readonly ctx: AudioContext
  readonly master: GainNode
  readonly effects: GainNode
  readonly world: GainNode
  readonly speech: GainNode
  readonly engines: GainNode
  readonly beds: GainNode
  readonly ui: GainNode
  readonly music: GainNode
  /** Input of the reverb. */
  readonly reverb: GainNode
  /** Position of the listener. */
  readonly ear = { x: 0, y: 0, z: 0 }
  private readonly buffers = new Map<string, AudioBuffer | null>()
  private readonly rooms: Record<Space, GainNode>

  constructor(private readonly bytes: Map<string, Promise<ArrayBuffer>>) {
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    this.ctx = ctx
    this.master = new GainNode(ctx)
    this.effects = new GainNode(ctx)
    this.world = new GainNode(ctx)
    // Shouts next to you peak near full level, so the group leaves room for everything else.
    this.speech = new GainNode(ctx, { gain: 0.8 })
    this.engines = new GainNode(ctx)
    this.beds = new GainNode(ctx)
    for (const g of [this.speech, this.engines, this.beds]) g.connect(this.world)
    this.ui = new GainNode(ctx)
    this.music = new GainNode(ctx)
    this.reverb = new GainNode(ctx)
    const limiter = new DynamicsCompressorNode(ctx, {
      threshold: -5,
      knee: 4,
      ratio: 20,
      attack: 0.002,
      release: 0.16
    })
    // Browsers add make-up gain to a compressor, so the level is taken back out.
    const trim = new GainNode(ctx, { gain: 0.74 })
    this.world.connect(this.effects)
    this.ui.connect(this.effects)
    this.effects.connect(this.master)
    this.music.connect(this.master)
    this.master.connect(limiter).connect(trim).connect(ctx.destination)
    this.rooms = {
      lane: this.room(0.75, 0.9, [0.011, 0.019, 0.031, 0.044, 0.058], 0),
      open: this.room(1.7, 0.42, [0.13, 0.21, 0.34], 1),
      interior: this.room(0.5, 0.7, [0.007, 0.013, 0.021, 0.027], 0)
    }
  }

  /** A convolver with a drawn impulse: a few distinct wall echoes, then a darkening tail. */
  private room(seconds: number, level: number, echoes: number[], on: number) {
    const { ctx } = this
    const n = Math.round(ctx.sampleRate * seconds)
    const impulse = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: ctx.sampleRate })
    for (let c = 0; c < 2; c++) {
      const x = impulse.getChannelData(c)
      let low = 0
      for (let i = 0; i < n; i++) {
        const t = i / n
        low += (Math.random() * 2 - 1 - low) * (0.75 - 0.6 * t)
        x[i] = low * Math.exp(-t * 6.2) * 0.5 * Math.min(1, i / 400)
      }
      echoes.forEach((e, k) => {
        const o = Math.round((e + (c ? 0.0017 : 0) * (k + 1)) * ctx.sampleRate)
        const g = 0.8 / (k + 1.3)
        for (let i = 0; i < 90 && o + i < n; i++)
          x[o + i] += (Math.random() * 2 - 1) * g * Math.exp(-i / 25)
      })
    }
    const input = new GainNode(ctx, { gain: on })
    const wet = new GainNode(ctx, { gain: level })
    this.reverb
      .connect(input)
      .connect(new ConvolverNode(ctx, { buffer: impulse }))
      .connect(wet)
      .connect(this.world)
    return input
  }

  space(kind: Space) {
    for (const [k, g] of Object.entries(this.rooms))
      g.gain.setTargetAtTime(k === kind ? 1 : 0, this.ctx.currentTime, 0.25)
  }

  /** Makes room for words you should follow: 0 for none, 1 for someone close, and 2 for the story. */
  yield(level: 0 | 1 | 2) {
    if (level === this.quiet) return
    this.quiet = level
    const now = this.ctx.currentTime
    // Down fast, so the first word is clear, and back up slowly.
    const tau = level ? 0.07 : 0.45
    this.engines.gain.setTargetAtTime([1, 0.55, 0.42][level], now, tau)
    this.beds.gain.setTargetAtTime([1, 0.75, 0.55][level], now, tau)
  }
  private quiet = 0

  /** The decoded file, or undefined while it loads. The first call starts loading. */
  buffer(name: string): AudioBuffer | undefined {
    if (!this.buffers.has(name)) void this.load(name)
    return this.buffers.get(name) ?? undefined
  }

  async load(name: string) {
    if (this.buffers.has(name)) return
    this.buffers.set(name, null)
    try {
      const data = await (this.bytes.get(name) ?? download(name))
      this.bytes.delete(name)
      this.buffers.set(name, await this.ctx.decodeAudioData(data))
    } catch (e) {
      console.error(`Could not load the sound file ${name}, so its sounds stay silent.`, e)
    }
  }
  /** Frees a decoded file. The browser cache keeps the download. */
  drop(name: string) {
    if (this.buffers.get(name)) this.buffers.delete(name)
  }
}

export async function download(name: string) {
  const r = await fetch(url(name))
  if (!r.ok) throw new Error(`${url(name)} answered ${r.status}.`)
  return r.arrayBuffer()
}
export { url }
