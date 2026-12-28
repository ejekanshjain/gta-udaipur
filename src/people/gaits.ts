import type { LookInfo } from './look'

/** A walk with character: its clip, the pace it suits in m/s, and how a frightened person of that kind runs. */
export interface Manner {
  walk: string
  pace: number
  run?: string
  /** The clip at full speed, for a run that keeps its character when it turns into a sprint. */
  sprint?: string
  /** How much quicker than the clip they step, so that neighbours fall out of step. */
  beat?: number
  /** The clip itself is bent with age, so the body gets no stoop on top. */
  bent?: boolean
}

/** The brisk walk of the heroes. They jog and sprint as everyone does. */
export const HERO: Record<'m' | 'f', Manner> = {
  m: { walk: 'w_brisk', pace: 2 },
  f: { walk: 'wf_brisk', pace: 1.92 }
}

const MEN: [share: number, gait: Manner][] = [
  [3, { walk: 'm_walk', pace: 1.3 }],
  [4, { walk: 'w_easy', pace: 1.25 }],
  [2, { walk: 'm_stroll', pace: 0.85 }],
  [2, { walk: 'w_plain', pace: 1 }],
  [2, { walk: 'w_behind', pace: 0.85 }],
  [2, { walk: 'w_pockets', pace: 1.05 }],
  [1, { walk: 'w_folded', pace: 0.9 }],
  [1, { walk: 'w_proud', pace: 1.15 }],
  [1, { walk: 'm_cool', pace: 1.1 }],
  [1, { walk: 'w_low', pace: 0.75 }],
  [1, { walk: 'w_stout', pace: 0.95 }],
  [2, { walk: 'w_brisk', pace: 1.75 }],
  [1, { walk: 'w_hurry', pace: 1.95 }]
]
const WOMEN: [share: number, gait: Manner][] = [
  [3, { walk: 'f_walk', pace: 1.2 }],
  [3, { walk: 'wf_plain', pace: 1.05 }],
  [3, { walk: 'wf_easy', pace: 1 }],
  [2, { walk: 'wf_calm', pace: 0.65 }],
  [2, { walk: 'wf_proud', pace: 1.15 }],
  [2, { walk: 'wf_brisk', pace: 1.7 }]
]
const OLD: [share: number, gait: Manner][] = [
  [2, { walk: 'w_behind', pace: 0.7 }],
  [2, { walk: 'w_elder', pace: 0.45, bent: true }],
  [1, { walk: 'w_old', pace: 0.34, bent: true }],
  [2, { walk: 'w_low', pace: 0.6 }]
]
const OLD_WOMEN: [share: number, gait: Manner][] = [
  [2, { walk: 'wf_calm', pace: 0.55 }],
  [1, { walk: 'w_low', pace: 0.55 }]
]
/** Walks for one occasion. */
export const DRUNK: Manner = { walk: 'w_drunk', pace: 0.8 }
/** In the rain: head down, and at a run with the arms over it. */
export const WET: Manner = { walk: 'w_hurry', pace: 1.95, run: 'r_duck' }
export const WITH_CHILD: Manner = { walk: 'w_child', pace: 0.95 }
export const HURT_MAN: Manner = { walk: 'w_leg', pace: 0.6, run: 'r_hurt' }
export const HURT_WOMAN: Manner = { walk: 'wf_hurt', pace: 0.85, run: 'rf_hurt' }

/** The walk someone was born with. The seed keeps it theirs. */
export function gaitOf(info: LookInfo, seed: number): Manner {
  const men = info.sex === 'm' || info.sex === 'b'
  const child = info.sex === 'b' || info.sex === 'g'
  if (child) return { walk: men ? 'm_walk' : 'f_walk', pace: 1.15 }
  const list = info.elder ? (men ? OLD : OLD_WOMEN) : men ? MEN : WOMEN
  let r = ((seed * 7919.31) % 1) * list.reduce((s, [n]) => s + n, 0)
  let found = list[0][1]
  for (const [share, gait] of list) {
    found = gait
    if (r < share) break
    r -= share
  }
  const own = info.gait && !info.elder && r % 1 > 0.5
  const run = men
    ? ['m_run', 'r_duck', 'r_wild'][Math.floor(seed * 977) % 3]
    : ['f_run', 'rf_fast'][Math.floor(seed * 977) % 2]
  // Someone who ducks at a jog still ducks flat out.
  const sprint = run === 'r_duck' ? 'r_duck2' : undefined
  const beat = 0.96 + ((seed * 31.7) % 1) * 0.08
  return own
    ? { walk: info.gait as string, pace: 0.9, run, sprint, beat }
    : { ...found, run, sprint, beat }
}
