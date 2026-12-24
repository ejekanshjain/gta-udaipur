import type { Game } from '../game'
import { store } from '../store'
import { HeroWords } from './hero'
import { type Script, speakTime } from './script'

/** How often the commentator speaks: never, now and then, or all the time. */
export type Chatter = 'off' | 'some' | 'all'

/** Shortest and longest silence between two lines, in seconds of play. */
const GAPS: Record<Chatter, [number, number]> = { off: [1e9, 1e9], some: [25, 40], all: [6, 10] }
/** Moments that always deserve a joke. The others wait their turn and pass quietly at times. */
const BIG = new Set([
  'wasted',
  'busted',
  'thrown',
  'camelThrown',
  'sunk',
  'explosion',
  'win',
  'lose',
  'escape',
  'parachute',
  'bitten'
])

/** When the next joke may come. Pure, so tests can run it. */
export class Timing {
  private freeAt = 8
  private last = ''
  private endAt = 0
  private chantAt = 0

  /** Whether a situation gets a line now. r and q are random numbers from 0 to 1. */
  allows(situation: string, mode: Chatter, time: number, r: number) {
    // The running chant belongs to the chase itself, so it does not wait for the gap between two jokes.
    if (situation === 'scurry')
      return mode !== 'off' && time > this.chantAt && time > this.endAt + 3
    if (mode === 'off' || time < this.freeAt || situation === this.last) return false
    return mode === 'all' || BIG.has(situation) || r < 0.55
  }

  /** Call when a line plays. */
  spoke(situation: string, mode: Chatter, time: number, seconds: number, q: number) {
    const [least, most] = GAPS[mode]
    this.endAt = time + seconds
    if (situation === 'scurry') this.chantAt = time + seconds + 30 + q * 30
    this.last = situation
    this.freeAt = time + seconds + least + q * (most - least)
  }
}

/** An over-excited voice that nobody in the street can hear. It comments on what you get up to. */
export class Commentary {
  private readonly timing = new Timing()
  private readonly words = new HeroWords()
  private endAt = 0
  private id = 0
  private at = 0
  private fast = 0
  /** Seconds the hero has been running for their life, or galloping. */
  private dash = 0
  private still = 0
  private stars = 0
  private money = -1
  private health = 100
  private hits = 0
  private hitId = 0
  private thrown = 0
  /** Whether the last animal you rode was a camel, because the camel has a joke of its own. */
  private camel = false
  private state = ''
  private screen = ''
  private rain = false
  private chute = false
  private mount = false
  private drowned = false
  /** The vehicle a cow last held up. */
  private blocked: object | null = null

  constructor(
    private readonly g: Game,
    private readonly script: () => Script | null
  ) {}

  /** Something happened. Most of the time nothing is said. */
  say(situation: string) {
    const { g } = this
    const mode = g.settings.commentary
    const s = store.state
    // Story talk, the radio, phone calls, and cutscenes belong to the people in them.
    if (s.cinema || s.radio || s.screen === 'phone' || g.missions.speaking) return
    // One of the two speaks, never both.
    if (g.time < this.endAt) return
    const words = this.words.pick(situation, g.player.hero, g.time, Math.random())
    if (words && s.screen === 'play') {
      this.endAt = g.time + g.talk.hero(words.situation) + 0.4
      return
    }
    if (!this.timing.allows(situation, mode, g.time, Math.random())) return
    const line = this.script()?.pick('commentator', situation)
    if (!line || !g.sound.speech.ready(line.id)) return
    const seconds = g.sound.speech.length(line.id) ?? speakTime(line)
    this.timing.spoke(situation, mode, g.time, seconds, Math.random())
    void g.sound.speech.say(line.id, null, { loud: 1.1 })
    this.endAt = g.time + seconds + 0.6
    store.set({ joke: { id: ++this.id, text: line.text, en: line.en } })
  }

  update() {
    const { g } = this
    const { time, player, police } = g
    if (this.endAt && time > this.endAt) {
      this.endAt = 0
      store.set({ joke: null })
    }
    if (time < this.at) return
    const step = 0.25
    this.at = time + step
    const s = store.state
    this.screens(s.screen)
    if (s.screen !== 'play') return
    const v = player.inVehicle ? player.vehicle : null
    const speed = v ? Math.abs(v.speed) : 0
    this.fast = v && speed > 27 && v.spec.class !== 'air' ? this.fast + step : 0
    if (this.fast > 3) this.say('speed')
    if (v && v.airborne > 0.9 && speed > 8 && v.spec.class !== 'air' && v.spec.class !== 'boat')
      this.say('jump')
    if (v?.drowned && !this.drowned) this.say('sunk')
    this.drowned = !!v?.drowned
    // Weather and money.
    const rain = g.weather.rain > 0.35
    if (rain && !this.rain) this.say('rain')
    this.rain = rain
    if (this.money >= 0) {
      if (g.money - this.money >= 500) this.say('money')
      else if (g.money < 15 && this.money >= 15) this.say('broke')
    }
    this.money = g.money
    // The law.
    if (police.stars > this.stars) this.say('wanted')
    else if (!police.stars && this.stars && police.escaped) this.say('escape')
    this.stars = police.stars
    // Fights.
    if (s.hit && s.hit.id !== this.hitId) {
      this.hitId = s.hit.id
      if (s.hit.kill) this.say('knockout')
      else if (s.weapon === 'fists' && ++this.hits % 3 === 0) this.say('punch')
    }
    if (player.health < 35 && this.health >= 35) this.say('beaten')
    else if (player.health < this.health - 12) this.say('hurt')
    this.health = player.health
    // Animals.
    const thrown = g.stats.thrown ?? 0
    if (thrown > this.thrown) this.say(this.camel ? 'camelThrown' : 'thrown')
    this.thrown = thrown
    const { riding } = g.riding
    if (riding && !this.mount) {
      const kind = g.riding.beast?.kind
      this.camel = kind === 'camel'
      this.say(kind === 'buffalo' ? 'buffalo' : 'beast')
      if (kind === 'camel') this.say('camel')
    }
    this.mount = riding
    // What the hero is up to.
    const flees =
      player.state === 'foot' && player.speed > 4.8 && (police.stars > 0 || g.fauna.dogs.hunt)
    this.dash = flees || g.riding.gallop ? this.dash + step : 0
    if (this.dash > 1.6) this.say('scurry')
    const state = player.state
    if (state !== this.state) {
      if (state === 'swim') this.say('swim')
      else if (state === 'down' && this.state === 'foot') this.say('fall')
      this.state = state
    }
    const { open } = g.activities.chute
    if (open && !this.chute) this.say('parachute')
    this.chute = open
    const quiet = state === 'foot' && player.speed < 0.1 && !g.talk.talking
    this.still = quiet ? this.still + step : 0
    if (this.still > 45) {
      this.still = 0
      this.say('idle')
    }
    if (quiet && g.life.scenes.some(q => q.kind === 'baraat' || q.kind === 'holi'))
      if (this.still > 4 && this.still < 4.5) this.say('dance')
    if (v && speed < 0.6 && v !== this.blocked)
      for (const a of g.animals.all)
        if (
          a.kind === 'cow' &&
          !a.dead &&
          a.position.distanceTo(v.position) < v.spec.size.z / 2 + 2.5
        ) {
          this.blocked = v
          this.say('cow')
          break
        }
  }

  private screens(screen: string) {
    if (screen === this.screen) return
    this.screen = screen
    if (screen === 'wasted' || screen === 'busted') this.say(screen)
    else if (screen === 'passed') this.say('win')
    else if (screen === 'failed') this.say('lose')
    else if (screen === 'result') this.say(store.state.result?.medal ? 'win' : 'lose')
  }
}
