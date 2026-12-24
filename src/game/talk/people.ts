import type { Cast } from '../../audio/voices'
import type { LookId } from '../../people'
import type { VoiceId } from './script'

/** What someone is to you, which decides what you can say to them. */
export type Kind = 'local' | 'vendor' | 'tourist' | 'holy' | 'police' | 'thug' | 'child' | 'guide'

/** Voices that suit each look. The person's seed picks one, so it stays the same for life. */
const VOICES: Record<LookId, VoiceId[]> = {
  shirt_1: ['youngMan1', 'youngMan2', 'auto1'],
  shirt_2: ['auto1', 'shopkeeper', 'youngMan2'],
  shirt_3: ['auto1', 'youngMan2'],
  student_m: ['youngMan1'],
  tshirt: ['youngMan2', 'youngMan1'],
  shopkeeper: ['shopkeeper'],
  kurta_1: ['shopkeeper', 'auto1', 'chaiwala', 'villageMan'],
  kurta_2: ['chaiwala', 'shopkeeper'],
  nehru: ['shopkeeper', 'uncle'],
  turban_1: ['oldMan', 'villageMan'],
  turban_2: ['oldMan', 'villageMan'],
  boatman: ['oldMan'],
  retainer: ['oldMan'],
  driver: ['auto1', 'auto2'],
  sadhu: ['sadhu'],
  saree_1: ['housewife'],
  saree_2: ['oldWoman'],
  ghagra_1: ['villageWoman', 'housewife', 'oldWoman'],
  ghagra_2: ['oldWoman', 'villageWoman'],
  salwar_1: ['youngWoman2', 'youngWoman1'],
  salwar_2: ['housewife', 'youngWoman2'],
  kurti_1: ['youngWoman1', 'youngWoman2'],
  student_f: ['youngWoman1'],
  rida: ['youngWoman2'],
  school_b: ['child'],
  school_g: ['child'],
  constable: ['constable'],
  inspector: ['constable'],
  armed: ['constable'],
  enforcer: ['thug'],
  villain: ['thug'],
  tourist_m: ['touristMan1'],
  tourist_m2: ['touristMan2'],
  tourist_f: ['touristWoman'],
  tourist_m3: ['touristMan1'],
  tourist_m4: ['touristMan2'],
  tourist_f2: ['touristWoman'],
  tourist_f3: ['touristWoman'],
  guide: ['guide'],
  priest: ['sadhu'],
  groom: ['youngMan1'],
  bandsman: ['auto1'],
  pappu: ['auto1'],
  widow: ['oldWoman'],
  munna: ['youngMan1'],
  rani: ['youngWoman2'],
  ustad: ['oldMan'],
  shawl_m: ['oldMan', 'villageMan'],
  shawl_f: ['housewife'],
  jacket: ['uncle', 'shopkeeper'],
  cook: ['chaiwala', 'shopkeeper'],
  farmer: ['villageMan', 'oldMan'],
  seth: ['uncle', 'shopkeeper'],
  sweater: ['uncle', 'shopkeeper'],
  bohra: ['youngMan1'],
  youth: ['youngMan2', 'youngMan1'],
  burqa: ['youngWoman2'],
  saree_3: ['housewife'],
  ghagra_3: ['oldWoman', 'villageWoman'],
  kurti_2: ['youngWoman2', 'youngWoman1']
}

const KINDS: Partial<Record<VoiceId, Kind>> = {
  sadhu: 'holy',
  constable: 'police',
  thug: 'thug',
  child: 'child',
  touristMan1: 'tourist',
  touristMan2: 'tourist',
  touristWoman: 'tourist',
  guide: 'guide'
}

/** Looks of local men and women, some of whom only ever speak in passing. */
const PASSERS: Partial<Record<LookId, VoiceId>> = {
  shirt_1: 'townsman',
  shirt_2: 'townsman',
  kurta_1: 'townsman',
  kurta_2: 'townsman',
  turban_1: 'townsman',
  saree_1: 'aunty',
  saree_2: 'aunty',
  ghagra_1: 'aunty',
  salwar_2: 'aunty'
}
/** Share of them, small enough that most people you meet will talk. */
const SHARE = 0.14

/** The voice of someone with this look. full skips the voices that only speak in passing. */
export function voiceOf(look: LookId, seed: number, full = false): VoiceId | null {
  const passer = PASSERS[look]
  if (passer && !full && (seed * 613) % 1 < SHARE) return passer
  const list = VOICES[look]
  return list ? list[Math.floor(seed * 997) % list.length] : null
}

/**
 * The actor who speaks for someone, out of those recorded for their voice. Their seed decides, unless a neighbour has
 * the same one. A boy keeps the boy's voice and a girl the girl's.
 */
export function castOf(
  look: LookId,
  seed: number,
  recorded: Cast[],
  near: ReadonlySet<Cast>
): Cast {
  const own: Cast | null = look === 'school_b' ? '@b' : look === 'school_g' ? '@c' : null
  // Until a child has its own actor, the first one speaks, never the one of the other sex.
  if (own) return recorded.includes(own) ? own : ''
  const from = Math.floor(seed * 7919)
  for (let i = 0; i < recorded.length; i++) {
    const cast = recorded[(from + i) % recorded.length]
    if (!near.has(cast)) return cast
  }
  return recorded[from % recorded.length] ?? ''
}

export const kindOf = (v: VoiceId): Kind => KINDS[v] ?? 'local'

/** Looks that can speak with a voice. */
export const looksFor = (v: VoiceId) => Object.keys(VOICES).filter(l => VOICES[l].includes(v))
