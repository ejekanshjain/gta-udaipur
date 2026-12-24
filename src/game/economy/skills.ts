import { fields, num } from '../save'
import type { HeroId } from '../store'

export type Skill =
  'stamina' | 'driving' | 'shooting' | 'strength' | 'stealth' | 'riding' | 'flying'

export const SKILLS: readonly { id: Skill; name: string; grows: string; gives: string }[] = [
  {
    id: 'stamina',
    name: 'Stamina',
    grows: 'Sprint and swim',
    gives: 'You run longer before you tire'
  },
  {
    id: 'driving',
    name: 'Driving',
    grows: 'Drive fast without crashing',
    gives: 'Crashes hurt you and your vehicle less'
  },
  {
    id: 'shooting',
    name: 'Shooting',
    grows: 'Hit what you aim at',
    gives: 'Your shots stray less'
  },
  { id: 'strength', name: 'Strength', grows: 'Land punches and sticks', gives: 'You hit harder' },
  {
    id: 'stealth',
    name: 'Stealth',
    grows: 'Sneak close to people',
    gives: 'Your noise carries less far'
  },
  {
    id: 'riding',
    name: 'Riding',
    grows: 'Ride horses, camels, and cows',
    gives: 'Animals throw you off less'
  },
  {
    id: 'flying',
    name: 'Flying',
    grows: 'Fly without hitting anything',
    gives: 'Rough landings hurt you and the aircraft less'
  }
]

/** Veer grew up under vehicles, and Meera on the water with a sharp eye. */
const BORN: Record<HeroId, Record<Skill, number>> = {
  veer: {
    stamina: 20,
    driving: 45,
    shooting: 15,
    strength: 35,
    stealth: 10,
    riding: 20,
    flying: 5
  },
  meera: {
    stamina: 35,
    driving: 20,
    shooting: 40,
    strength: 12,
    stealth: 40,
    riding: 10,
    flying: 20
  }
}

/** How good each hero is at things, from 0 to 100. Skills grow with use, faster at the start than near the top. */
export class Skills {
  private readonly points: Record<HeroId, Record<Skill, number>> = {
    veer: { ...BORN.veer },
    meera: { ...BORN.meera }
  }
  /** Runs when a skill passes another ten points. */
  onStep: ((hero: HeroId, skill: Skill, level: number) => void) | null = null

  /** 0 to 1. */
  of(hero: HeroId, skill: Skill) {
    return this.points[hero][skill] / 100
  }

  /** Adds practice. The last points take four times as long as the first. */
  train(hero: HeroId, skill: Skill, amount: number) {
    const p = this.points[hero]
    const was = p[skill]
    p[skill] = Math.min(100, was + amount * (1 - 0.75 * (was / 100)))
    if (Math.floor(p[skill] / 10) > Math.floor(was / 10))
      this.onStep?.(hero, skill, Math.floor(p[skill]))
  }

  write() {
    return this.points
  }

  read(data: unknown) {
    const all = fields(data)
    for (const h of ['veer', 'meera'] as const) {
      const d = fields(all[h])
      for (const { id } of SKILLS)
        this.points[h][id] = Math.min(100, Math.max(0, num(d[id], BORN[h][id])))
    }
  }
}
