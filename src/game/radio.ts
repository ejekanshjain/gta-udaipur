import type { Game } from './game'
import { store } from './store'
import { type Line, Script, speakTime, type VoiceId } from './talk/script'

/** The host of each station, by station id. */
const HOSTS: Record<string, VoiceId> = {
  folk: 'djFolk',
  pop: 'djPop',
  lounge: 'djLounge',
  devotional: 'djBhajan',
  rock: 'djRock'
}

/** What comes on after what. Every station repeats this round, each from its own place in it. */
const ROUND = ['chat', 'ad', 'chat', 'news', 'call', 'ad', 'chat', 'news', 'bye'] as const
type Slot = (typeof ROUND)[number] | 'intro' | 'wanted'

/** Seconds of play between the end of one voice and the start of the next. */
const GAP = [55, 105] as const
/** A station you left this long ago greets you again. */
const FORGET = 240

/** Decides what the radio says next, and when. Pure, so tests can run it. */
export class Schedule {
  private readonly at = new Map<string, number>()
  private readonly heard = new Map<string, number>()
  private station = ''
  private next = 0
  private wantedAt = -1e9

  /** Call when you tune in or switch off. */
  tune(station: string, time: number, r: number) {
    if (station === this.station) return
    if (this.station) this.heard.set(this.station, time)
    this.station = station
    // The host waits for a few bars of music.
    this.next = time + 5 + r * 5
  }

  /** What to say now, or null while the music plays. r is a random number from 0 to 1. */
  due(time: number, wanted: boolean, r: number): Slot | null {
    if (!this.station) return null
    if (wanted && time > this.wantedAt + 150) {
      this.wantedAt = time
      this.next = time + GAP[0]
      return 'wanted'
    }
    if (time < this.next) return null
    this.next = time + GAP[0] + r * (GAP[1] - GAP[0])
    if (time > (this.heard.get(this.station) ?? -1e9) + FORGET) {
      this.heard.set(this.station, time)
      return 'intro'
    }
    this.heard.set(this.station, time)
    const i = this.at.get(this.station) ?? this.station.length % ROUND.length
    this.at.set(this.station, i + 1)
    return ROUND[i % ROUND.length]
  }
}

/** Hosts, news, and adverts between the songs on the car radio. */
export class Radio {
  private readonly schedule = new Schedule()
  private script: Script | null = null
  private asked = false
  private endAt = 0
  private station = ''

  constructor(private readonly g: Game) {}

  update() {
    const { g } = this
    const s = store.state
    const buffalo = g.player.state === 'riding' && g.riding.beast?.kind === 'buffalo'
    const chased = g.police.stars > 0 && buffalo
    // A buffalo has no radio, but every tea stall you pass has one, and this news is on all of them.
    const station = g.sound.tuned ?? (chased ? 'folk' : '')
    if (station !== this.station) {
      this.station = station
      this.schedule.tune(station, g.time, Math.random())
      if (station) void g.sound.speech.warm([HOSTS[station], 'radioAds', 'radioNews'])
      this.stop()
    }
    if (s.radio && g.time > this.endAt) this.stop()
    if (!station) return
    if (!this.asked) {
      this.asked = true
      void Script.load().then(q => {
        this.script = q
      })
    }
    // People in the story talk first.
    const busy = (!!g.missions.active && !!s.subtitle) || !!s.joke || s.cinema || g.sound.tense > 0
    if (s.radio) {
      if (busy) this.stop()
      return
    }
    if (busy || !this.script || s.screen !== 'play') return
    const slot = this.schedule.due(g.time, g.police.stars >= 3 || chased, Math.random())
    if (slot) this.say(slot, station, buffalo)
  }

  private say(slot: Slot, station: string, buffalo: boolean) {
    const { g, script } = this
    if (!script) return
    const [voice, situation]: [VoiceId, string] =
      slot === 'ad'
        ? ['radioAds', 'ad']
        : slot === 'news' || slot === 'wanted'
          ? ['radioNews', slot]
          : [HOSTS[station], slot]
    let line: Line | null = script.pick(voice, situation) ?? script.pick(HOSTS[station], 'chat')
    // The buffalo story airs only while there is a buffalo.
    if (slot === 'wanted') {
      const about = (l: Line | null) => !!l && /buffalo/i.test(l.en) === buffalo
      if (!about(line)) line = script.pick(voice, situation)
      if (!about(line)) line = null
    }
    if (!line) return
    const seconds = g.sound.host(line.id) ?? speakTime(line) + 1
    this.endAt = g.time + seconds + 0.6
    store.set({
      radio: {
        who: script.voices[line.voice].name,
        text: line.text,
        en: line.en === line.text ? '' : line.en
      }
    })
  }

  private stop() {
    this.g.sound.host(null)
    store.set({ radio: null })
  }
}
