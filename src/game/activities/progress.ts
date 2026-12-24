import { fields, num, texts } from '../save'
import type { Activity, Medal, Unit } from './types'

export const MEDALS: readonly Medal[] = ['gold', 'silver', 'bronze']
const SHARE = [1, 0.6, 0.35]
const LOW = new Set<Unit>(['time', 'place', 'miss'])

/** Whether a beats b. */
export const better = (unit: Unit, a: number, b: number) => (LOW.has(unit) ? a < b : a > b)

/** The medal a score earns, or null. */
export function medalFor(a: Pick<Activity, 'unit' | 'medals'>, score: number): Medal | null {
  const i = a.medals.findIndex(m => score === m || better(a.unit, score, m))
  return i < 0 ? null : MEDALS[i]
}

const NAMES = {
  runs: ['run', 'runs'],
  kites: ['kite', 'kites'],
  chips: ['chip', 'chips'],
  bouts: ['bout', 'bouts'],
  waves: ['wave', 'waves']
} as const

const ORDINAL = ['', '1st', '2nd', '3rd']

/** A score in the words the cards use. */
export function show(unit: Unit, v: number): string {
  if (unit === 'time') {
    const t = Math.max(0, Math.floor(v * 100))
    return `${Math.floor(t / 6000)}:${String(Math.floor(t / 100) % 60).padStart(2, '0')}.${String(t % 100).padStart(2, '0')}`
  }
  if (unit === 'place') return ORDINAL[v] ?? `${v}th`
  if (unit === 'miss') return `${v.toFixed(1)} m off`
  if (unit === 'weight') return `${v.toFixed(1)} kg`
  if (unit in NAMES) return `${Math.round(v)} ${NAMES[unit as keyof typeof NAMES][v === 1 ? 0 : 1]}`
  if (unit === 'metres') return `${v < 100 ? v.toFixed(1) : Math.round(v)} m`
  if (unit === 'speed') return `${Math.round(v)} km/h`
  if (unit === 'rupees') return `₹${Math.round(v)}`
  return `${Math.round(v)}`
}

export interface Best {
  score: number
  medal: Medal | null
  plays: number
}

/**
 * Everything you have done outside the story: the best score of each activity, and named finds such as paintings,
 * jumps, and strangers.
 */
export class Progress {
  readonly best = new Map<string, Best>()
  readonly found = new Set<string>()
  /** Running totals, such as metres drifted or people helped. */
  readonly totals: Record<string, number> = {}

  /** Keeps a finished score. Returns what the attempt earned. */
  finish(a: Pick<Activity, 'id' | 'unit' | 'medals' | 'reward'>, score: number) {
    const old = this.best.get(a.id)
    const medal = medalFor(a, score)
    const record = !old || better(a.unit, score, old.score)
    const rank = medal ? MEDALS.indexOf(medal) : 3
    const was = old?.medal ? MEDALS.indexOf(old.medal) : 3
    this.best.set(a.id, {
      score: record ? score : old.score,
      medal: rank <= was ? medal : (old?.medal ?? null),
      plays: (old?.plays ?? 0) + 1
    })
    // A better medal pays the difference. Repeating one you already hold pays a tenth.
    const share = rank < 3 ? SHARE[rank] : 0
    const paid = was < 3 ? SHARE[was] : 0
    const pay = Math.round(a.reward * (share > paid ? share - paid : share * 0.1))
    return { medal, record, pay }
  }

  add(total: string, n = 1) {
    this.totals[total] = (this.totals[total] ?? 0) + n
    return this.totals[total]
  }

  write() {
    return {
      best: [...this.best].map(([id, b]) => [id, b.score, b.medal, b.plays]),
      found: [...this.found],
      totals: this.totals
    }
  }

  /** Takes back stored data and drops anything malformed. */
  read(data: unknown) {
    this.best.clear()
    this.found.clear()
    for (const k in this.totals) delete this.totals[k]
    const d = fields(data)
    for (const row of Array.isArray(d.best) ? d.best : []) {
      if (!Array.isArray(row) || typeof row[0] !== 'string') continue
      const score = num(row[1], Number.NaN)
      if (Number.isNaN(score)) continue
      this.best.set(row[0], {
        score,
        medal: MEDALS.includes(row[2]) ? row[2] : null,
        plays: Math.max(1, num(row[3], 1))
      })
    }
    for (const id of texts(d.found)) this.found.add(id)
    for (const [k, v] of Object.entries(fields(d.totals))) this.totals[k] = num(v, 0)
  }
}
