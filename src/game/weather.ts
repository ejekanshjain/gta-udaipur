import { shared } from '../render/shared'
import type { Game } from './game'
import { fields, num } from './save'

/** What the air is doing. Every figure runs from 0 to 1. */
export interface Air {
  /** Share of the sky under cloud. */
  cloud: number
  rain: number
  /** Dry haze that greys the distance. */
  haze: number
  /** Fog that lies low over lakes and fields. */
  mist: number
  /** Blown dust that turns the air ochre. */
  dust: number
  wind: number
}

export const WEATHER = {
  clear: { cloud: 0.14, rain: 0, haze: 0.12, mist: 0, dust: 0, wind: 0.15 },
  cloudy: { cloud: 0.72, rain: 0, haze: 0.22, mist: 0, dust: 0, wind: 0.3 },
  mist: { cloud: 0.25, rain: 0, haze: 0.35, mist: 1, dust: 0, wind: 0.03 },
  haze: { cloud: 0.08, rain: 0, haze: 1, mist: 0, dust: 0.2, wind: 0.1 },
  dust: { cloud: 0.5, rain: 0, haze: 0.7, mist: 0, dust: 1, wind: 1 },
  drizzle: { cloud: 0.88, rain: 0.35, haze: 0.35, mist: 0.12, dust: 0, wind: 0.3 },
  monsoon: { cloud: 1, rain: 1, haze: 0.5, mist: 0.08, dust: 0, wind: 0.75 }
} satisfies Record<string, Air>

/** Share of cloud on clear days, one after another. Many winter days have none at all. */
const FAIR = [0.07, 0, 0.16, 0.03, 0, 0.24, 0.1]

export type WeatherState = keyof typeof WEATHER
export const WEATHER_STATES = Object.keys(WEATHER) as WeatherState[]

/** How tyres hold the road, 1 when dry. Vehicles read it through their ground callback. */
export const road = { grip: 1 }

/** What may follow each state, with odds. Dawn and afternoon add their own choices in next(). */
const AFTER: Record<WeatherState, [WeatherState, number][]> = {
  clear: [
    ['clear', 0.45],
    ['cloudy', 0.4],
    ['haze', 0.15]
  ],
  cloudy: [
    ['clear', 0.45],
    ['drizzle', 0.35],
    ['monsoon', 0.12],
    ['haze', 0.08]
  ],
  mist: [
    ['clear', 0.75],
    ['cloudy', 0.25]
  ],
  haze: [
    ['clear', 0.5],
    ['cloudy', 0.3],
    ['dust', 0.2]
  ],
  dust: [
    ['cloudy', 0.4],
    ['drizzle', 0.35],
    ['clear', 0.25]
  ],
  drizzle: [
    ['cloudy', 0.45],
    ['monsoon', 0.35],
    ['clear', 0.2]
  ],
  monsoon: [
    ['drizzle', 0.5],
    ['cloudy', 0.5]
  ]
}

/** Shortest and longest stay of each state, in seconds of play. */
const STAY: Record<WeatherState, [number, number]> = {
  clear: [420, 900],
  cloudy: [300, 600],
  mist: [200, 320],
  haze: [300, 520],
  dust: [100, 170],
  drizzle: [160, 300],
  monsoon: [170, 320]
}

/**
 * The weather of Udaipur: clear, cloudy, mist, haze, dust, drizzle, and monsoon.
 * It changes by itself through the days. Call set('monsoon') to force one, and read state, air, and shelter.
 */
export class Weather {
  /** The air right now, part way between states while the weather turns. */
  readonly air: Air = { ...WEATHER.clear }
  /** Days played since the game began. */
  day = 0
  /** How badly people want a roof over them, 0 to 1. Crowds thin out as it rises. */
  shelter = 0
  private want: WeatherState = 'clear'
  private changeAt = 420
  private lastHour = -1
  private flash = 0
  private thunderAt = 0

  constructor(private readonly g: Game) {
    g.saves.add('weather', {
      write: () => ({ state: this.want, day: this.day }),
      read: d => {
        const s = fields(d)
        this.day = num(s.day, 0)
        const state = WEATHER_STATES.find(k => k === s.state) ?? 'clear'
        this.set(state, 240 + Math.random() * 300, true)
      }
    })
  }

  /** The weather in force, or the one it is turning into. */
  get state() {
    return this.want
  }

  /** The cloud this weather settles at. No two clear days in a row look the same. */
  private get cover() {
    return this.want === 'clear' ? FAIR[this.day % FAIR.length] : WEATHER[this.want].cloud
  }

  /** Rain strength now, 0 to 1. */
  get rain() {
    return this.air.rain
  }

  /**
   * Turns the weather to a state. It holds for seconds of play before it may change by itself.
   * now skips the slow change, for fast travel, missions, and tests.
   */
  set(state: WeatherState, seconds = 300, now = false) {
    this.want = state
    this.changeAt = this.g.time + seconds
    if (!now) return
    Object.assign(this.air, WEATHER[state], { cloud: this.cover })
    shared.uWet.value = this.air.rain > 0.2 ? 1 : 0
    this.apply()
  }

  /** Picks what follows the current state at this hour. */
  private next(hour: number): WeatherState {
    const options = [...AFTER[this.want]]
    // Dust storms build on hot afternoons before the rains.
    if (hour > 13 && hour < 18 && (this.want === 'clear' || this.want === 'haze'))
      options.push(['dust', 0.12], ['haze', 0.25])
    let r = Math.random() * options.reduce((a, o) => a + o[1], 0)
    for (const [state, odds] of options) {
      r -= odds
      if (r <= 0) return state
    }
    return 'clear'
  }

  update(dt: number) {
    const { g, air } = this
    const hour = g.view.sky.hour
    if (hour < this.lastHour - 12) this.day++
    const free = !g.missions.active
    // Winter mist gathers over the lakes before sunrise and burns off by mid-morning.
    if (free && this.lastHour >= 0 && this.lastHour < 5 && hour >= 5 && this.want === 'clear')
      if (Math.random() < 0.55) this.set('mist', (8.6 - hour) * 120)
    this.lastHour = hour
    if (g.time > this.changeAt && free) {
      const to = this.next(hour)
      const [least, most] = STAY[to]
      this.set(to, least + Math.random() * (most - least))
    }
    const to = WEATHER[this.want]
    // A dust storm arrives as a wall. Everything else drifts in.
    const step = dt / (this.want === 'dust' ? 16 : 30)
    for (const k of KEYS) {
      const goal = k === 'cloud' ? this.cover : to[k]
      air[k] += Math.max(-step, Math.min(step, goal - air[k]))
    }
    const wet = shared.uWet.value
    shared.uWet.value = Math.max(0, Math.min(1, wet + (air.rain > 0.2 ? dt / 30 : -dt / 150)))
    this.thunder(dt)
    this.apply()
  }

  /** Hands the air to the sky, the rain, the road, and the crowd. */
  private apply() {
    const { g, air } = this
    const { sky } = g.view
    sky.cloud = air.cloud
    sky.haze = air.haze
    sky.mist = air.mist
    sky.dust = air.dust
    sky.wind = air.wind
    // The first night has a bright moon just short of full. A month is 29.5 days.
    sky.moon = ((this.day + 12) % 29.5) / 29.5
    g.view.rain.update(Math.max(0, (air.rain - 0.2) / 0.8), g.view.camera)
    road.grip = 1 - 0.3 * shared.uWet.value - 0.12 * air.dust
    this.shelter = Math.min(1, Math.max(air.rain * 1.4 - 0.2, air.dust * 1.2 - 0.3, 0))
  }

  private thunder(dt: number) {
    const { g } = this
    this.flash = Math.max(0, this.flash - dt * 4.5)
    g.view.flash = this.flash > 0.55 || (this.flash > 0.2 && this.flash < 0.36) ? this.flash : 0
    if (this.air.rain < 0.6 || g.time < this.thunderAt) return
    this.thunderAt = g.time + 14 + Math.random() * 30
    this.flash = 1
    g.later(0.8 + Math.random() * 2.4, () => g.sound.play('thunder', { gain: 0.45, rate: 0.8 }))
  }
}

const KEYS = ['cloud', 'rain', 'haze', 'mist', 'dust', 'wind'] as const
