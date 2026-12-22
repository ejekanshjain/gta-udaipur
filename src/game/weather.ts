import { shared } from '../render/shared'
import type { Game } from './game'

/** Decides when it rains. Showers roll in slowly, soak the streets, and leave puddles that dry over a few minutes. */
export class Weather {
  /** Rain strength now, 0 to 1. */
  rain = 0
  private want = 0
  private changeAt = 420
  private flash = 0
  private thunderAt = 0

  constructor(private readonly g: Game) {}

  /** Starts or stops a shower. seconds is how long until the weather may change by itself. */
  set(rain: number, seconds = 240) {
    this.want = rain
    this.changeAt = this.g.time + seconds
  }

  /** Jumps straight to a state, for fast travel, missions, and tests. */
  snap(rain: number, seconds = 240) {
    this.set(rain, seconds)
    this.rain = rain
    shared.uWet.value = rain
  }

  update(dt: number) {
    const { g } = this
    if (g.time > this.changeAt && !g.missions.active) {
      if (this.want > 0) this.set(0, 500 + Math.random() * 700)
      else if (Math.random() < 0.5) this.set(0.55 + Math.random() * 0.45, 150 + Math.random() * 160)
      else this.changeAt = g.time + 300
    }
    const step = dt / 22
    this.rain += Math.max(-step, Math.min(step, this.want - this.rain))
    const wet = shared.uWet.value
    shared.uWet.value = Math.max(0, Math.min(1, wet + (this.rain > 0.2 ? dt / 30 : -dt / 150)))
    this.thunder(dt)
    g.view.sky.rain = Math.min(1, this.rain * 1.35)
    g.view.rain.update(Math.max(0, (this.rain - 0.25) / 0.75), g.view.camera)
  }

  private thunder(dt: number) {
    const { g } = this
    this.flash = Math.max(0, this.flash - dt * 4.5)
    g.view.flash = this.flash > 0.55 || (this.flash > 0.2 && this.flash < 0.36) ? this.flash : 0
    if (this.rain < 0.6 || g.time < this.thunderAt) return
    this.thunderAt = g.time + 14 + Math.random() * 30
    this.flash = 1
    g.later(0.8 + Math.random() * 2.4, () => g.sound.play('explosion', { gain: 0.3, rate: 0.45 }))
  }
}
