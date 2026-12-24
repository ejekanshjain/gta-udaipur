import type { Kind } from './people'
import type { VoiceId } from './script'

/** Something you can say or do to the person in front of you. */
export type Act =
  | 'greet'
  | 'tease'
  | 'calm'
  | 'rob'
  | 'praise'
  | 'ask'
  | 'joke'
  | 'buy'
  | 'haggle'
  | 'half'
  | 'less'
  | 'give'
  | 'photo'
  | 'show'
  | 'point'
  | 'refuse'

export interface Goods {
  name: string
  price: number
  /** Health it gives back. */
  heal: number
}

/** Everything that decides what you can say and how they take it. */
export interface Meeting {
  voice: VoiceId
  kind: Kind
  /** near before the first word, open while you talk, way when they ask for directions, and price while you bargain. */
  phase: 'near' | 'open' | 'way' | 'price'
  /** 0 is calm. It rises each time you tease, bump, or scare them. */
  anger: number
  /** From -3 to 3. */
  liking: number
  /** How often you have talked before. */
  met: number
  /** You hold a weapon. */
  armed: boolean
  stars: number
  /** Share of the story you have finished, from 0 to 1. */
  fame: number
  hour: number
  rain: number
  hot: boolean
  goods: Goods | null
  robbed: boolean
}

/** What happens after the answer. */
export type Next =
  | 'open'
  | 'price'
  | 'sold'
  | 'end'
  | 'slap'
  | 'fight'
  | 'chase'
  | 'flee'
  | 'police'
  | 'hand'
  | 'lead'
  | 'photo'

export interface Reply {
  /** Situation in the voice script. */
  say: string
  next: Next
  anger?: number
  liking?: number
}

/** Up to three things you can do now. The first one is the default. */
export function options(m: Meeting): Act[] {
  if (m.phase === 'way') return ['show', 'point', 'refuse']
  if (m.phase === 'price') return ['half', 'less', 'buy']
  const robs = m.armed && !m.robbed && m.kind !== 'child' && m.kind !== 'police'
  if (m.phase === 'near') {
    if (m.anger > 1) return robs ? ['calm', 'rob', 'tease'] : ['calm', 'tease']
    return robs ? ['greet', 'rob', 'tease'] : ['greet', 'tease']
  }
  if (m.anger > 0) return ['calm', 'tease']
  if (m.goods) return ['buy', 'haggle', 'ask']
  switch (m.kind) {
    case 'tourist':
      return ['photo', 'praise', 'joke']
    case 'holy':
      return ['give', 'ask', 'praise']
    case 'thug':
    case 'police':
      return ['praise', 'ask', 'tease']
    case 'child':
      return ['joke', 'praise', 'tease']
    default:
      return ['ask', 'praise', 'joke']
  }
}

/** Who raises a hand, who runs after you, and who calls the police once you go too far. */
const TEMPER: Partial<Record<VoiceId, Next[]>> = {
  thug: ['fight'],
  youngMan2: ['fight', 'chase'],
  auto1: ['chase', 'fight', 'slap'],
  youngMan1: ['chase', 'slap'],
  housewife: ['slap', 'slap', 'end'],
  oldWoman: ['slap', 'end'],
  youngWoman1: ['slap', 'police'],
  youngWoman2: ['police', 'end'],
  constable: ['police'],
  shopkeeper: ['end', 'slap'],
  chaiwala: ['end', 'chase'],
  child: ['flee'],
  touristMan1: ['end'],
  touristMan2: ['end', 'slap'],
  touristWoman: ['end', 'police']
}

/** The price a seller accepts, as a share of the asking price. Friends pay less. */
export const floorPrice = (liking: number) => 0.75 - Math.max(-1, liking) * 0.08

/** Decides how someone takes what you did. r is a random number from 0 to 1. */
export function answer(m: Meeting, act: Act, r: number): Reply {
  switch (act) {
    case 'greet':
      return { say: greeting(m, r), next: m.stars > 1 && m.kind !== 'thug' ? 'end' : 'open' }
    case 'tease': {
      const anger = m.anger + (m.liking > 1 ? 0.5 : 1)
      if (m.liking > 1 && m.anger === 0) return { say: 'laugh', next: 'open', anger }
      if (anger < 1.5) return { say: 'insult', next: 'open', anger, liking: -1 }
      const list = TEMPER[m.voice] ?? ['end']
      const next = list[Math.floor(r * list.length)]
      const say =
        next === 'fight'
          ? 'taunt'
          : next === 'chase'
            ? 'chase'
            : next === 'police'
              ? m.kind === 'police'
                ? 'arrest'
                : 'police'
              : 'insult'
      return { say, next, anger, liking: -2 }
    }
    case 'calm':
      return r < 0.6 + m.liking * 0.12 - Math.max(0, m.anger - 2) * 0.15
        ? { say: 'calm', next: 'open', anger: 0 }
        : { say: 'insult', next: 'end', anger: m.anger }
    case 'rob':
      if (m.kind === 'thug' || (m.voice === 'youngMan2' && r < 0.35))
        return { say: 'robbed', next: 'fight', anger: 3, liking: -3 }
      return { say: 'robbed', next: 'hand', anger: 2, liking: -3 }
    case 'praise':
      return { say: 'kind', next: 'open', liking: 1 }
    case 'joke':
      // The same joke does not land every time.
      return r < 0.72 + m.liking * 0.1
        ? { say: 'laugh', next: 'open', liking: 1 }
        : { say: 'insult', next: 'open', anger: m.anger + 0.5 }
    case 'ask':
      return { say: r < 0.6 || m.goods ? 'tell' : 'smalltalk', next: 'open' }
    case 'buy':
      return { say: 'deal', next: 'sold' }
    case 'haggle':
      return { say: 'haggle', next: 'price' }
    case 'half':
      return r * 0.35 + 0.5 > floorPrice(m.liking)
        ? { say: 'deal', next: 'sold' }
        : { say: 'haggle', next: 'price', liking: -1 }
    case 'less':
      return 0.72 + r * 0.12 > floorPrice(m.liking)
        ? { say: 'deal', next: 'sold' }
        : { say: 'haggle', next: 'price' }
    case 'give':
      return { say: m.kind === 'holy' ? 'bless' : 'thanks', next: 'end', liking: 2, anger: 0 }
    case 'photo':
      return { say: 'thanks', next: 'photo', liking: 1 }
    case 'show':
      return { say: 'follow', next: 'lead', liking: 1 }
    case 'point':
      return { say: 'thanks', next: 'end', liking: 1 }
    case 'refuse':
      return { say: 'giveup', next: 'end' }
  }
}

/** What someone answers to a hello, from the weather to your face in the news. */
function greeting(m: Meeting, r: number) {
  if (m.stars > 1) return 'wanted'
  if (m.liking < 0) return 'insult'
  if (m.met > 0) return 'smalltalk'
  if (m.fame > 0.4 && r < 0.3) return 'fame'
  if (r > 0.45) {
    if (m.rain > 0.3) return 'rain'
    if (m.hour > 22 || m.hour < 5) return 'night'
    if (m.hot) return 'heat'
  }
  return 'greet'
}

/** Rupees someone carries. Shopkeepers and visitors have more. */
export const purse = (kind: Kind, goods: boolean, r: number) =>
  Math.round((kind === 'tourist' ? 220 : goods ? 160 : kind === 'holy' ? 6 : 50) * (0.5 + r))
