import type data from '../../../assets-src/voices/lines.json'

export type VoiceId = keyof typeof data.voices

export interface Voice {
  /** What the subtitle calls the speaker, such as "Chai Seller". */
  name: string
  sex: string
  language: string
  /** Casting note for whoever records the voice. */
  note: string
}

export interface Line {
  /** Also the name of the recording. The words of an id never change once it has landed. */
  id: string
  voice: VoiceId
  situation: string
  emotion: string
  priority: number
  /** What the subtitle shows. */
  text: string
  /** The same words with delivery tags such as [laughs] for the voice model. */
  spoken: string
  en: string
  /** Mild swearing. A setting may leave these out. */
  curse?: boolean
  /** Overheard conversations share an id and run in turn order. */
  talk?: string
  turn?: number
}

/** Every spoken line of the city, sorted by who says it and when. */
export class Script {
  readonly voices: Record<VoiceId, Voice>
  /** Overheard conversations, each in turn order. */
  readonly talks: Line[][] = []
  /** Leaves out mild swearing when false. */
  curses = true
  private readonly sets = new Map<string, Line[]>()
  /** When each line was last said, so nobody repeats what you heard a moment ago. */
  private readonly said = new Map<Line, number>()
  private count = 0

  constructor(source: { voices: Record<string, Voice>; lines: Line[] }) {
    this.voices = source.voices as Record<VoiceId, Voice>
    const talks = new Map<string, Line[]>()
    for (const l of source.lines) {
      const [map, key] = l.talk ? [talks, l.talk] : [this.sets, `${l.voice}:${l.situation}`]
      const list = map.get(key)
      if (list) list.push(l)
      else map.set(key, [l])
    }
    for (const t of talks.values()) this.talks.push(t.sort((a, b) => (a.turn ?? 0) - (b.turn ?? 0)))
  }

  /** Loads the script as its own download, so it does not slow the start of the game. */
  static async load() {
    const m = await import('../../../assets-src/voices/lines.json')
    return new Script(m.default as { voices: Record<string, Voice>; lines: Line[] })
  }

  has(voice: VoiceId, situation: string) {
    return this.sets.has(`${voice}:${situation}`)
  }

  /** The line that this voice has not used for the longest time, with some luck among the oldest. */
  pick(voice: VoiceId, situation: string, random = Math.random()): Line | null {
    const list = this.sets.get(`${voice}:${situation}`)
    if (!list) return null
    let best: Line | null = null
    let score = Number.POSITIVE_INFINITY
    const from = Math.floor(random * list.length)
    for (let i = 0; i < list.length; i++) {
      const l = list[(from + i) % list.length]
      if (l.curse && !this.curses) continue
      const at = this.said.get(l) ?? -1
      if (at < score) {
        score = at
        best = l
      }
    }
    if (best) this.said.set(best, this.count++)
    return best
  }
}

/** Seconds a line takes to say when it has no recording yet. */
export const speakTime = (l: Line) => Math.min(5, 0.9 + l.text.length * 0.062)
