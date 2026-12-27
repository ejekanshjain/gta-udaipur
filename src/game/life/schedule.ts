/** What the city does by hour, weather, and festival. Pure rules, so tests can run them without the game. */
export type Festival = 'diwali' | 'holi' | 'gangaur' | 'ekadashi' | null

/** Small and large things that happen on the street. */
export type SceneKind =
  | 'sweeper'
  | 'milkman'
  | 'school'
  | 'chai'
  | 'cards'
  | 'cricket'
  | 'elder'
  | 'baraat'
  | 'aarti'
  | 'rally'
  | 'argument'
  | 'thief'
  | 'accident'
  | 'fire'
  | 'guard'
  | 'gang'
  | 'tour'
  | 'lost'
  | 'photo'
  | 'gangaur'
  | 'holi'
  | 'haggle'
  | 'mechanic'
  | 'tailor'
  | 'resters'
  | 'shrine'

/** Calendar days that pass in one day of play, so a whole year takes about 36 of them. */
const PACE = 10
/** Day of the year on which a new game starts: 10 October, a few days before the season of lights. */
const START = 283

/** Day of the year for each festival, as in 2026. The moon moves them by a week or two each year. */
const DAYS: [Exclude<Festival, null>, number][] = [
  ['holi', 63],
  ['gangaur', 80],
  // Nirjala Ekadashi, the kite day of Mewar: 25 June 2026.
  ['ekadashi', 176],
  ['diwali', 312]
]

/** Day of the year in the city, from days played. */
export const dayOfYear = (played: number) => ((START + played * PACE - 1) % 365) + 1

/** The festival on a day of play, or on the real date. Each lasts for one day of play. */
export function festivalOn(played: number, today?: Date): Festival {
  const day = dayOfYear(played)
  for (const [f, at] of DAYS) if (day <= at && at < day + PACE) return f
  if (!today) return null
  const real = Math.floor((today.getTime() - new Date(today.getFullYear(), 0, 0).getTime()) / 864e5)
  for (const [f, at] of DAYS) if (Math.abs(real - at) <= 1) return f
  return null
}

/** Share of the usual crowd that is out, from 0 to 1.25. */
export function bustle(hour: number, festival: Festival, shelter: number) {
  // Empty before dawn, offices and schools by nine, a quiet hot noon, and a full bazaar in the evening.
  const curve: [number, number][] = [
    [0, 0.14],
    [4.5, 0.1],
    [6, 0.4],
    [8, 0.8],
    [10, 1],
    [13, 0.85],
    [15, 0.75],
    [18, 1.15],
    [20, 1.2],
    [21.5, 0.8],
    [23, 0.3],
    [24, 0.14]
  ]
  let v = curve[0][1]
  for (let i = 1; i < curve.length; i++)
    if (hour <= curve[i][0]) {
      const [a, b] = [curve[i - 1], curve[i]]
      v = a[1] + ((hour - a[0]) / (b[0] - a[0])) * (b[1] - a[1])
      break
    }
  if (festival) v = Math.min(1.25, v * 1.2 + (hour > 18 ? 0.25 : 0.05))
  return v * (1 - 0.6 * shelter)
}

interface Rule {
  /** From and to in hours. A to past 24 runs over midnight. */
  hours: [number, number][]
  /** Relative odds. */
  odds: number
  /** Needs dry weather. */
  dry?: boolean
  where?: ('old' | 'tourist' | 'modern' | 'village')[]
  festival?: Exclude<Festival, null>
}

export const RULES: Record<SceneKind, Rule> = {
  sweeper: {
    hours: [
      [4.8, 11],
      [16, 19]
    ],
    odds: 4,
    dry: true
  },
  haggle: { hours: [[8, 21.5]], odds: 5, dry: true, where: ['old', 'tourist', 'village'] },
  mechanic: { hours: [[9, 20]], odds: 3, dry: true, where: ['old', 'modern'] },
  tailor: { hours: [[9, 20.5]], odds: 4, dry: true, where: ['old', 'village', 'tourist'] },
  resters: { hours: [[9, 22]], odds: 5, dry: true, where: ['old', 'village', 'tourist'] },
  shrine: {
    hours: [
      [5.5, 11],
      [17, 21]
    ],
    odds: 3,
    where: ['old', 'tourist', 'village']
  },
  milkman: { hours: [[5, 8.5]], odds: 4 },
  school: {
    hours: [
      [7, 8.6],
      [12.8, 14.5]
    ],
    odds: 5
  },
  chai: { hours: [[6, 22.5]], odds: 5 },
  cards: { hours: [[10, 21]], odds: 2, dry: true, where: ['old', 'village', 'modern'] },
  cricket: {
    hours: [
      [7, 11],
      [15.5, 18.8]
    ],
    odds: 3,
    dry: true,
    where: ['old', 'modern', 'village']
  },
  elder: { hours: [[6, 21]], odds: 2, where: ['old', 'tourist'] },
  baraat: { hours: [[18.5, 23.5]], odds: 1.6, dry: true, where: ['old', 'modern'] },
  aarti: { hours: [[18.3, 20.2]], odds: 0 },
  rally: {
    hours: [
      [10, 13],
      [16, 18.5]
    ],
    odds: 0.6,
    dry: true,
    where: ['old', 'modern']
  },
  argument: { hours: [[8, 22]], odds: 1.6 },
  thief: { hours: [[10, 23]], odds: 1 },
  accident: { hours: [[7, 23]], odds: 0.8, where: ['modern', 'old'] },
  fire: { hours: [[9, 24]], odds: 0.4, dry: true, where: ['old', 'modern'] },
  guard: { hours: [[22, 29]], odds: 5 },
  gang: { hours: [[16, 27]], odds: 1.5 },
  tour: { hours: [[8.5, 18.5]], odds: 4, dry: true, where: ['tourist'] },
  lost: { hours: [[8.5, 20]], odds: 3, dry: true, where: ['tourist'] },
  photo: { hours: [[8, 19]], odds: 4, dry: true, where: ['tourist'] },
  gangaur: { hours: [[16, 20]], odds: 8, festival: 'gangaur', where: ['old', 'tourist'] },
  holi: { hours: [[8, 14]], odds: 12, festival: 'holi' }
}

const inside = (hour: number, [from, to]: [number, number]) =>
  (hour >= from && hour < to) || (to > 24 && hour < to - 24)

/** Whether a scene may start now and here. */
export function fits(
  k: SceneKind,
  o: { hour: number; rain: number; area: string; festival: Festival }
) {
  const r = RULES[k]
  return (
    r.hours.some(h => inside(o.hour, h)) &&
    !(r.dry && o.rain > 0.2) &&
    (!r.where || r.where.includes(o.area as 'old')) &&
    (!r.festival || r.festival === o.festival)
  )
}

/** Picks a scene by its odds. r is a random number from 0 to 1. Null when nothing fits. */
export function choose(
  o: { hour: number; rain: number; area: string; festival: Festival; skip: ReadonlySet<SceneKind> },
  r: number
): SceneKind | null {
  const list = (Object.keys(RULES) as SceneKind[]).filter(
    k => RULES[k].odds > 0 && !o.skip.has(k) && fits(k, o)
  )
  let left = r * list.reduce((n, k) => n + RULES[k].odds, 0)
  for (const k of list) {
    left -= RULES[k].odds
    if (left < 0) return k
  }
  return null
}
