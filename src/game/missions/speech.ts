import type data from '../../../assets-src/voices/story.json'
import type { Line } from '../talk/script'

/** One recorded piece of a story line. A long line is spoken in several pieces, one after the other. */
export type Piece = Pick<Line, 'id' | 'voice' | 'text' | 'en'>

/** Finds the recordings of a story line by its English words, which are what the mission scripts hold. */
export class Speech {
  /** Speeches by their full English text. Two people may say the same words. */
  private readonly all = new Map<string, { name: string; pieces: Piece[] }[]>()

  constructor(source: { voices: Record<string, { name: string }>; lines: Line[] }) {
    const talks = new Map<string, Line[]>()
    for (const l of source.lines) {
      const key = l.talk ?? l.id
      const list = talks.get(key)
      if (list) list.push(l)
      else talks.set(key, [l])
    }
    for (const list of talks.values()) {
      const pieces = list.sort((a, b) => (a.turn ?? 0) - (b.turn ?? 0))
      const text = pieces.map(p => p.en).join(' ')
      const same = this.all.get(text) ?? []
      same.push({ name: source.voices[pieces[0].voice]?.name ?? '', pieces })
      this.all.set(text, same)
    }
  }

  static async load() {
    const m = await import('../../../assets-src/voices/story.json')
    return new Speech(m.default as unknown as typeof data & { lines: Line[] })
  }

  /** The pieces of a line, or null when nobody has written it for the voices yet. */
  find(who: string, text: string) {
    const list = this.all.get(text)
    return (list?.find(s => s.name.includes(who)) ?? list?.[0])?.pieces ?? null
  }
}
