import type { HeroId } from '../store'

/** What the hero says at moments the commentator also watches. Moments without an entry leave the hero silent. */
const WORDS: Record<string, string> = {
  crash: 'crash',
  steal: 'carjack',
  beaten: 'low',
  hurt: 'hurt',
  wanted: 'police',
  escape: 'escape',
  buffalo: 'buffalo',
  camel: 'camel',
  nearmiss: 'bump',
  swim: 'swim',
  jump: 'jump',
  idle: 'idle',
  rain: 'rain',
  win: 'win',
  punch: 'taunt'
}

/** Decides when the hero speaks up. Pure, so tests can run it. */
export class HeroWords {
  private freeAt = 10
  private last = ''

  /** The voice and situation for a moment, or null to stay quiet. r is a random number from 0 to 1. */
  pick(moment: string, hero: HeroId, time: number, r: number) {
    const situation = WORDS[moment]
    if (!situation || time < this.freeAt || situation === this.last || r > 0.5) return null
    this.last = situation
    // Heroes with a remark for everything soon get tiring.
    this.freeAt = time + 22 + r * 36
    return { voice: hero, situation }
  }
}
