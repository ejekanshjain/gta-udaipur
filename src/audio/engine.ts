import type * as THREE from 'three'
import type { Bank } from './bank'
import clips from './clips.json'

export type EngineKind = keyof typeof clips.engines

/** Loudness of each vehicle, and the distance in metres at which it starts to fall away. */
const LEVEL: Record<EngineKind, [gain: number, near: number]> = {
  bullet: [0.75, 7],
  bike: [0.42, 5],
  scooter: [0.34, 4.5],
  auto: [0.5, 5.5],
  petrol: [0.36, 5],
  diesel: [0.44, 5.5],
  sports: [0.6, 7],
  heavy: [0.7, 8],
  tractor: [0.7, 8],
  boat: [0.5, 7],
  prop: [0.9, 16],
  heli: [1, 20],
  electric: [0.2, 4]
}
const MAX_VOICES = 12
const TAU = 0.03

export interface EngineState {
  /** Engine speed from idle at 0 to the red line at 1. */
  rpm: number
  load: number
  at: THREE.Vector3 | null
  gain?: number
  /** Bends the whole note, below 1 for a bigger engine. */
  pitch?: number
}

/**
 * One running engine. It holds a few loops recorded at rising speeds and plays the two nearest,
 * each bent to the exact speed, so the note climbs without a chipmunk edge.
 */
export class Engine {
  /** Set by the pool. A muted engine keeps its state but plays nothing. */
  allowed = true
  audible = 0
  private readonly out: GainNode
  private readonly tone: BiquadFilterNode
  private readonly send: GainNode
  private panner?: PannerNode
  private direct = false
  private sources: AudioBufferSourceNode[] = []
  private gains: GainNode[] = []
  /** Last values sent to the audio thread, to skip changes nobody could hear. */
  private last: Float32Array
  private readonly spread = 0.97 + Math.random() * 0.06
  private dist = -1
  private since = 0
  private shift = 1
  private dead = false
  /** Seconds the engine has held one speed. A steady note fades back, because ears tire of it. */
  private steady = 0
  private held = 0
  private heldAt = 0

  constructor(
    private readonly bank: Bank,
    private readonly kind: EngineKind,
    private readonly pool: Set<Engine>
  ) {
    const { ctx } = bank
    this.out = new GainNode(ctx, { gain: 0 })
    this.tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2000, Q: 0.4 })
    this.send = new GainNode(ctx, { gain: 0.12 })
    this.tone.connect(this.out)
    this.out.connect(this.send).connect(bank.reverb)
    this.last = new Float32Array(clips.engines[kind].loops.length * 2 + 2).fill(-1)
    pool.add(this)
  }

  /** Moves a parameter smoothly, but only when it differs enough to matter. */
  private aim(p: AudioParam, slot: number, v: number, tau = TAU) {
    const was = this.last[slot]
    if (Math.abs(v - was) <= Math.abs(was) * 0.006 + 0.0004) return
    this.last[slot] = v
    p.setTargetAtTime(v, this.bank.ctx.currentTime, tau)
  }

  set(o: EngineState) {
    if (this.dead) return
    const { ctx, ear } = this.bank
    const { idle, top, loops } = clips.engines[this.kind]
    const [level, near] = LEVEL[this.kind]
    let fall = 1
    let muffle = 1
    if (o.at) {
      const d = Math.hypot(o.at.x - ear.x, o.at.y - ear.y, o.at.z - ear.z)
      fall = near / Math.max(near, d)
      muffle = Math.exp(-d / 130)
      const dt = ctx.currentTime - this.since
      if (this.dist < 0 || dt > 0.5) {
        this.dist = d
        this.since = ctx.currentTime
      } else if (dt > 0.03) {
        // Doppler from the closing speed.
        const v = Math.max(-70, Math.min(70, (d - this.dist) / dt))
        this.shift += (343 / (343 + v) - this.shift) * 0.35
        this.dist = d
        this.since = ctx.currentTime
      }
    } else this.shift = 1
    const load = Math.min(1, Math.max(0, o.load))
    const rpm = Math.min(1.1, Math.max(0, o.rpm))
    if (Math.abs(rpm + load * 0.5 - this.held) > 0.12) {
      this.held = rpm + load * 0.5
      this.steady = 0
    } else this.steady += Math.min(0.1, Math.max(0, ctx.currentTime - this.heldAt))
    this.heldAt = ctx.currentTime
    const tired = o.at ? 1 : 1 - 0.35 * Math.min(1, Math.max(0, this.steady - 2) / 5)
    const gain =
      level * (o.gain ?? 1) * (0.5 + 0.28 * load + 0.22 * rpm) * (o.at ? 1 : 0.75) * tired
    this.audible = gain * fall
    if (!this.allowed || this.audible < 0.004) {
      this.silence()
      return
    }
    const buffer = this.bank.buffer('engines')
    if (!buffer) return
    if (!this.sources.length) this.start(buffer)
    this.place(o.at, near)
    if (this.panner && o.at) move(this.panner, o.at)

    const f = (idle + (top - idle) * rpm) * this.spread * (o.pitch ?? 1)
    let i = 0
    while (i < loops.length - 2 && f > loops[i + 1][0]) i++
    const x = Math.min(
      1,
      Math.max(0, Math.log(f / loops[i][0]) / Math.log(loops[i + 1][0] / loops[i][0]))
    )
    for (let k = 0; k < loops.length; k++) {
      const g = k === i ? Math.cos(x * 1.5708) : k === i + 1 ? Math.sin(x * 1.5708) : 0
      this.aim(this.gains[k].gain, k * 2, g)
      // A silent loop keeps its old speed until it is needed.
      if (g > 0)
        this.aim(
          this.sources[k].playbackRate,
          k * 2 + 1,
          Math.min(3, (f / loops[k][0]) * this.shift)
        )
    }
    const n = loops.length * 2
    this.aim(this.out.gain, n, gain)
    this.aim(
      this.tone.frequency,
      n + 1,
      Math.max(350, (1100 + 5200 * load + 5200 * rpm) * (0.15 + 0.85 * muffle))
    )
  }

  private start(buffer: AudioBuffer) {
    const { ctx } = this.bank
    this.last.fill(-1)
    for (const [, at, length] of clips.engines[this.kind].loops) {
      const s = new AudioBufferSourceNode(ctx, {
        buffer,
        loop: true,
        loopStart: at,
        loopEnd: at + length
      })
      const g = new GainNode(ctx, { gain: 0 })
      s.connect(g).connect(this.tone)
      // Engines of one kind start at different points, so a queue of them never beats in step.
      s.start(0, at + Math.random() * length)
      this.sources.push(s)
      this.gains.push(g)
    }
  }

  /** Routes the engine through a panner, or straight to the ears for your own vehicle. */
  private place(at: THREE.Vector3 | null, near: number) {
    const direct = !at
    if (direct === this.direct && (direct || this.panner)) return
    const first = !this.panner && !this.direct
    this.direct = direct
    if (!first) this.out.disconnect()
    if (!first) this.out.connect(this.send)
    if (direct) this.out.connect(this.bank.engines)
    else {
      this.panner ??= panner(this.bank.ctx, near)
      this.panner.connect(this.bank.engines)
      this.out.connect(this.panner)
    }
  }

  private silence() {
    if (!this.sources.length) return
    const { ctx } = this.bank
    this.out.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
    for (const s of this.sources) s.stop(ctx.currentTime + 0.2)
    this.sources = []
    this.gains = []
    this.last.fill(-1)
  }

  stop() {
    if (this.dead) return
    this.dead = true
    this.pool.delete(this)
    this.silence()
    setTimeout(() => {
      this.out.disconnect()
      this.send.disconnect()
      this.panner?.disconnect()
    }, 300)
  }
}

/** Lets only the loudest engines play. Call it a few times a second. */
export function thin(pool: Set<Engine>) {
  if (pool.size <= MAX_VOICES) {
    for (const e of pool) e.allowed = true
    return
  }
  const order = [...pool].sort((a, b) => b.audible - a.audible)
  // The band between the two limits stops engines of equal loudness from flickering.
  order.forEach((e, i) => {
    if (i < MAX_VOICES) e.allowed = true
    else if (i > MAX_VOICES + 2) e.allowed = false
  })
}

export function panner(ctx: BaseAudioContext, near: number) {
  return new PannerNode(ctx, {
    panningModel: 'equalpower',
    distanceModel: 'inverse',
    refDistance: near,
    rolloffFactor: 1,
    maxDistance: 10_000
  })
}
export function move(p: PannerNode, at: { x: number; y: number; z: number }) {
  p.positionX.value = at.x
  p.positionY.value = at.y
  p.positionZ.value = at.z
}
