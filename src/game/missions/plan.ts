/** The robbery plan: how you go in, who comes along, and what each choice costs. The board and the missions share it. */
export type Approach = 'quiet' | 'loud'
export type Role = 'lock' | 'drive' | 'cover'

export interface Hand {
  id: string
  name: string
  about: string
  /** Share of the take. */
  cut: number
  /** 0 to 1: a faster lock, a better car, or a surer aim. */
  skill: number
}

export interface Plan {
  approach: Approach
  crew: Record<Role, string>
}

/** Cash in the safe. */
export const TAKE = 24_000

export const APPROACHES: Record<Approach, { name: string; about: string; needs: string }> = {
  quiet: {
    name: 'The Caterers',
    about: 'Drive in with the wedding food, slip past the guards, and leave before the sweets.',
    needs: 'A caterer’s tempo'
  },
  loud: {
    name: 'The Demolition',
    about: 'Take the gate off with a truck. Hold the yard until the safe opens.',
    needs: 'A heavy truck'
  }
}

export const ROLES: Record<Role, { name: string; hands: Hand[] }> = {
  lock: {
    name: 'Locksmith',
    hands: [
      {
        id: 'chhotu',
        name: 'Chhotu',
        about: 'Opens scooters. A safe is just a big scooter.',
        cut: 0.08,
        skill: 0.35
      },
      {
        id: 'ustad',
        name: 'Ustad Rahim',
        about: 'Built half the safes in this city. Slowly regrets it.',
        cut: 0.16,
        skill: 0.9
      }
    ]
  },
  drive: {
    name: 'Driver',
    hands: [
      {
        id: 'pappu',
        name: 'Pappu',
        about: 'Brings a hatchback and a hammer.',
        cut: 0.07,
        skill: 0.4
      },
      {
        id: 'rani',
        name: 'Raftaar Rani',
        about: 'Three-time winner of a race nobody admits to.',
        cut: 0.15,
        skill: 0.9
      }
    ]
  },
  cover: {
    name: 'Muscle',
    hands: [
      {
        id: 'bhima',
        name: 'Bhima',
        about: 'Wrestler. Shoots like one too, but you feel safer.',
        cut: 0.12,
        skill: 0.75
      },
      {
        id: 'munna',
        name: 'Munna',
        about: 'Owes you a favour, and knows this yard by heart.',
        cut: 0.03,
        skill: 0.5
      }
    ]
  }
}

export const DEFAULT_PLAN: Plan = {
  approach: 'quiet',
  crew: { lock: 'chhotu', drive: 'pappu', cover: 'bhima' }
}

export const handOf = (p: Plan, r: Role) =>
  ROLES[r].hands.find(h => h.id === p.crew[r]) ?? ROLES[r].hands[0]

/** What is left for you after the crew takes its shares. kept is the part of the money that survived. */
export const share = (p: Plan, kept = 1) =>
  Math.round(
    (TAKE * kept * (1 - handOf(p, 'lock').cut - handOf(p, 'drive').cut - handOf(p, 'cover').cut)) /
      10
  ) * 10

/** Turns saved or sent data into a plan that can be played. Munna only comes if you once let him go. */
export function safePlan(v: unknown, munna: boolean): Plan {
  const o = (v && typeof v === 'object' ? v : {}) as { approach?: unknown; crew?: unknown }
  const crew = (o.crew && typeof o.crew === 'object' ? o.crew : {}) as Record<string, unknown>
  const pick = (r: Role) => {
    const h = ROLES[r].hands.find(q => q.id === crew[r])
    return h && (h.id !== 'munna' || munna) ? h.id : ROLES[r].hands[0].id
  }
  return {
    approach: o.approach === 'loud' ? 'loud' : 'quiet',
    crew: { lock: pick('lock'), drive: pick('drive'), cover: pick('cover') }
  }
}
