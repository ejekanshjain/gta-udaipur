import type { Sound as Cry } from '../animals/voice'
import sheet from './animals.json'
import type { Bank } from './bank'
import { move, panner } from './engine'
import type { FreshClips } from './fresh'

/** Animal voices, plus hooves on stone and earth. */
export type AnimalSound = Cry | 'hoofStone' | 'hoofEarth'

/** Loudness, metres at which a call starts to fall away, and metres beyond which nobody hears it. */
const MIX: Record<AnimalSound, readonly [gain: number, near: number, far: number]> = {
  moo: [0.6, 6, 130],
  low: [0.55, 5, 110],
  snort: [0.4, 3, 45],
  bleat: [0.42, 4, 90],
  kid: [0.36, 4, 80],
  bark: [0.6, 6, 170],
  growl: [0.5, 3, 40],
  whine: [0.32, 3, 40],
  yelp: [0.55, 5, 110],
  howl: [0.4, 14, 320],
  camel: [0.6, 5, 110],
  neigh: [0.65, 7, 180],
  whinny: [0.5, 6, 140],
  trumpet: [0.9, 12, 320],
  whoop: [0.6, 10, 240],
  peacock: [0.6, 10, 320],
  pigeons: [0.35, 4, 60],
  quack: [0.35, 4, 80],
  bray: [0.65, 8, 220],
  grunt: [0.4, 3, 50],
  squeal: [0.5, 5, 110],
  meow: [0.35, 3, 45],
  hiss: [0.35, 2, 30],
  caw: [0.4, 8, 170],
  parakeet: [0.4, 8, 150],
  flap: [0.5, 5, 70],
  collapse: [0.9, 5, 80],
  hoofStone: [0.42, 3, 60],
  hoofEarth: [0.4, 3, 50]
}
const VOICES = 14
const cuts = sheet as unknown as Record<string, [number, number][]>

/** Plays the calls of animals out of one file. Far calls sound duller, and the quietest one gives way when it gets loud. */
export class AnimalCalls {
  private readonly live: { source: AudioBufferSourceNode; gain: GainNode; score: number }[] = []
  private readonly last = new Map<AnimalSound, { at: number; k: number }>()

  constructor(
    private readonly bank: () => Bank | null,
    private readonly fresh: () => FreshClips | undefined
  ) {}

  play(id: AnimalSound, at: { x: number; y: number; z: number }, gain = 1, rate = 1) {
    const bank = this.bank()
    const buffer = bank?.buffer('animals')
    if (!bank || !buffer) return
    const { ctx, ear } = bank
    const [level, near, far] = MIX[id]
    const d = Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z)
    if (d > far) return
    const now = ctx.currentTime
    const was = this.last.get(id)
    if (was && now - was.at < 0.03) return
    const score = (level * gain * near) / Math.max(near, d)
    if (score < 0.004) return
    if (this.live.length >= VOICES) {
      let worst = this.live[0]
      for (const v of this.live) if (v.score < worst.score) worst = v
      if (worst.score >= score) return
      worst.gain.gain.setTargetAtTime(0, now, 0.01)
      worst.source.stop(now + 0.06)
      this.live.splice(this.live.indexOf(worst), 1)
    }
    const list = cuts[id === 'pigeons' ? 'flap' : id]
    let k = Math.floor(Math.random() * list.length)
    // Never the same call twice running.
    if (list.length > 1 && k === was?.k) k = (k + 1) % list.length
    this.last.set(id, { at: now, k })
    // Half the time a newer recording plays, which doubles the variety.
    const own = Math.random() < 0.5 ? this.fresh()?.call(id) : null
    const source = new AudioBufferSourceNode(ctx, {
      buffer: own ?? buffer,
      playbackRate: rate * (0.95 + Math.random() * 0.1)
    })
    const volume = new GainNode(ctx, { gain: level * gain * (0.85 + Math.random() * 0.25) })
    const air = new BiquadFilterNode(ctx, {
      type: 'lowpass',
      frequency: Math.max(700, 20_000 * Math.exp(-d / 90)),
      Q: 0.3
    })
    const pan = panner(ctx, near)
    move(pan, at)
    source.connect(volume).connect(air).connect(pan).connect(bank.world)
    const echo = new GainNode(ctx, { gain: 0.25 * (1 + Math.min(1.5, d / 60)) })
    pan.connect(echo).connect(bank.reverb)
    const voice = { source, gain: volume, score }
    this.live.push(voice)
    source.onended = () => {
      const i = this.live.indexOf(voice)
      if (i >= 0) this.live.splice(i, 1)
      pan.disconnect()
      volume.disconnect()
      echo.disconnect()
    }
    if (own) source.start()
    else source.start(0, ...list[k])
  }
}
