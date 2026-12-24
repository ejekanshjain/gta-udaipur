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
  kurta_1: ['shopkeeper', 'auto1', 'chaiwala'],
  kurta_2: ['chaiwala', 'shopkeeper'],
  nehru: ['shopkeeper'],
  turban_1: ['oldMan'],
  turban_2: ['oldMan'],
  boatman: ['oldMan'],
  retainer: ['oldMan'],
  driver: ['auto1'],
  sadhu: ['sadhu'],
  saree_1: ['housewife'],
  saree_2: ['oldWoman'],
  ghagra_1: ['housewife', 'oldWoman'],
  ghagra_2: ['oldWoman'],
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
  bandsman: ['auto1']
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
const SHARE = 0.28

export function voiceOf(look: LookId, seed: number): VoiceId | null {
  const passer = PASSERS[look]
  if (passer && (seed * 613) % 1 < SHARE) return passer
  const list = VOICES[look]
  return list ? list[Math.floor(seed * 997) % list.length] : null
}

export const kindOf = (v: VoiceId): Kind => KINDS[v] ?? 'local'

/** Looks that can speak with a voice. */
export const looksFor = (v: VoiceId) => Object.keys(VOICES).filter(l => VOICES[l].includes(v))
