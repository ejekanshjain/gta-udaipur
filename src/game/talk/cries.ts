/** Short sounds people make without words: pain, fright, effort, and joy. Each is a situation in the script. */
export type Cry = 'hit' | 'plunge' | 'dying' | 'effort' | 'gasp' | 'scream' | 'cheer' | 'giggle'

interface Rule {
  /** Seconds before the same person does it again. */
  rest: number
  loud: number
  /** Breaks into whatever they are saying. */
  cuts: boolean
  /** Still heard when the street is loud with cries. */
  first: boolean
}
const rule = (rest: number, loud: number, cuts: boolean, first = false): Rule => ({
  rest,
  loud,
  cuts,
  first
})
export const CRIES: Record<Cry, Rule> = {
  hit: rule(1, 1.1, true),
  plunge: rule(5, 1.5, true, true),
  dying: rule(60, 1.15, true, true),
  effort: rule(2.6, 0.7, false),
  gasp: rule(5, 1, false),
  scream: rule(7, 1.6, true),
  cheer: rule(4, 1.3, false),
  giggle: rule(9, 0.9, false)
}
/** Cries that may start within one second, so a crowd never sounds like a machine gun. */
const MOST = 3

/** Decides whether a cry is heard. Pure, so tests can run it. */
export class Hush {
  private readonly next = new WeakMap<object, number>()
  private readonly lately: number[] = []

  allows(who: object, cry: Cry, time: number) {
    const { first } = CRIES[cry]
    while (this.lately.length && time - this.lately[0] > 1) this.lately.shift()
    if (this.lately.length >= (first ? MOST + 2 : MOST)) return false
    return first || time >= (this.next.get(who) ?? 0)
  }

  cried(who: object, cry: Cry, time: number) {
    this.next.set(who, time + CRIES[cry].rest)
    this.lately.push(time)
  }
}
