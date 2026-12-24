import type { Bank } from './bank'
import { move, panner } from './engine'

export type Tune = 'baraat' | 'aarti' | 'drums'

/** Beats a minute, then sixteen steps: low hit, high slap, and bell. 1 is loud and 0 is silent. */
const PARTS: Record<Tune, { bpm: number; low: number[]; high: number[]; bell: number[] }> = {
  baraat: {
    bpm: 128,
    low: [1, 0, 0, 0.6, 0, 0, 1, 0, 0.9, 0, 0, 0.6, 0, 0.5, 1, 0],
    high: [0.4, 0, 0.7, 0, 0.8, 0.3, 0, 0.7, 0.4, 0, 0.7, 0, 0.8, 0.3, 0.5, 0.7],
    bell: [0.5, 0, 0, 0, 0.5, 0, 0, 0, 0.5, 0, 0, 0, 0.5, 0, 0, 0]
  },
  aarti: {
    bpm: 96,
    low: [0.7, 0, 0, 0, 0.4, 0, 0.4, 0, 0.7, 0, 0, 0, 0.4, 0, 0, 0],
    high: [0, 0, 0.3, 0, 0, 0, 0.3, 0, 0, 0, 0.3, 0, 0, 0, 0.3, 0],
    bell: [1, 0.3, 0.6, 0.3, 1, 0.3, 0.6, 0.3, 1, 0.3, 0.6, 0.3, 1, 0.3, 0.6, 0.3]
  },
  drums: {
    bpm: 112,
    low: [1, 0, 0, 0, 0.8, 0, 0.6, 0, 1, 0, 0, 0, 0.8, 0, 0, 0],
    high: [0, 0, 0.6, 0, 0, 0, 0.6, 0.3, 0, 0, 0.6, 0, 0, 0.4, 0.6, 0.4],
    bell: new Array(16).fill(0)
  }
}
/** Our own brass tune for weddings, as semitones above G. Each note lasts half a beat, and null is a breath. */
const TUNE: (number | null)[] = [
  0,
  4,
  5,
  7,
  7,
  null,
  9,
  7,
  5,
  4,
  5,
  7,
  4,
  null,
  0,
  null,
  7,
  9,
  10,
  12,
  12,
  null,
  10,
  9,
  7,
  9,
  7,
  5,
  4,
  2,
  0,
  null
]

/** A live band that walks through the city. It plays on the spot from drum hits and brass made in code. */
export class Band {
  private readonly out: GainNode
  private readonly pan: PannerNode
  private readonly noise: AudioBuffer
  private next = 0
  private step = 0
  private note = 0

  constructor(
    private readonly bank: Bank,
    private readonly tune: Tune
  ) {
    const { ctx } = bank
    this.out = new GainNode(ctx, { gain: 0 })
    this.out.gain.setTargetAtTime(tune === 'aarti' ? 0.5 : 0.8, ctx.currentTime, 0.8)
    this.pan = panner(ctx, 7)
    this.out.connect(this.pan).connect(bank.world)
    this.pan.connect(new GainNode(ctx, { gain: 0.2 })).connect(bank.reverb)
    this.noise = new AudioBuffer({ length: ctx.sampleRate / 4, sampleRate: ctx.sampleRate })
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    this.next = ctx.currentTime + 0.1
  }

  /** Moves the band and writes the next notes a moment ahead. Call every frame. */
  update(at: { x: number; y: number; z: number }) {
    move(this.pan, at)
    const { ctx } = this.bank
    const p = PARTS[this.tune]
    const beat = 60 / p.bpm
    if (this.next < ctx.currentTime - 1) this.next = ctx.currentTime + 0.05
    while (this.next < ctx.currentTime + 0.25) {
      const i = this.step++ % 16
      if (p.low[i]) this.hit(this.next, p.low[i], 62, 0.24)
      if (p.high[i]) this.slap(this.next, p.high[i])
      if (p.bell[i]) this.ring(this.next, p.bell[i])
      if (this.tune === 'baraat' && i % 2 === 0) {
        const n = TUNE[this.note++ % TUNE.length]
        if (n !== null) this.brass(this.next, n, beat * 0.46)
      }
      this.next += beat / 4
    }
  }

  private shape(t: number, level: number, seconds: number) {
    const g = new GainNode(this.bank.ctx, { gain: level })
    g.gain.setValueAtTime(level, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds)
    g.connect(this.out)
    return g
  }

  /** The deep side of a dhol. */
  private hit(t: number, k: number, hz: number, seconds: number) {
    const o = new OscillatorNode(this.bank.ctx, { frequency: hz * 2.6 })
    o.frequency.setValueAtTime(hz * 2.6, t)
    o.frequency.exponentialRampToValueAtTime(hz, t + 0.06)
    o.connect(this.shape(t, k * 0.9, seconds))
    o.start(t)
    o.stop(t + seconds)
  }

  /** The sharp stick side. */
  private slap(t: number, k: number) {
    const s = new AudioBufferSourceNode(this.bank.ctx, { buffer: this.noise })
    const f = new BiquadFilterNode(this.bank.ctx, { type: 'bandpass', frequency: 1900, Q: 1.4 })
    s.connect(f).connect(this.shape(t, k * 0.55, 0.07))
    s.start(t, Math.random() * 0.1, 0.08)
  }

  private ring(t: number, k: number) {
    const hz = this.tune === 'aarti' ? 1250 : 3100
    const g = this.shape(t, k * 0.1, this.tune === 'aarti' ? 0.5 : 0.12)
    for (const m of [1, 2.76, 5.4]) {
      const o = new OscillatorNode(this.bank.ctx, { frequency: hz * m })
      o.connect(g)
      o.start(t)
      o.stop(t + 0.5)
    }
  }

  private brass(t: number, semitone: number, seconds: number) {
    const { ctx } = this.bank
    const hz = 392 * 2 ** (semitone / 12)
    const g = new GainNode(ctx, { gain: 0 })
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.11, t + 0.03)
    g.gain.setValueAtTime(0.09, t + seconds * 0.75)
    g.gain.linearRampToValueAtTime(0, t + seconds)
    const f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2300, Q: 0.8 })
    // Three horns that never quite agree on the pitch.
    for (const cents of [-11, 3, 14]) {
      const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: hz, detune: cents })
      o.connect(f)
      o.start(t)
      o.stop(t + seconds)
    }
    f.connect(g).connect(this.out)
  }

  stop() {
    const { ctx } = this.bank
    this.out.gain.setTargetAtTime(0, ctx.currentTime, 0.4)
    setTimeout(() => this.pan.disconnect(), 2000)
  }
}
