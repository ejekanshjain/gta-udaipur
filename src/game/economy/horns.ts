import type { SoundId } from '../../audio'
import type { Vehicle } from '../../vehicles'
import type { Game } from '../game'

/** Notes as seconds from the start and semitones from the horn's own pitch. */
interface Tune {
  name: string
  note: string
  price: number
  voice?: SoundId
  notes?: readonly (readonly [at: number, step: number])[]
}

/** Pressure horns from the lorry markets. Lorries across India carry tunes like these. */
export const HORNS: readonly Tune[] = [
  { name: 'Its Own Horn', note: 'As it came.', price: 0 },
  {
    name: 'Highway Double',
    note: 'Two notes that clear a lane.',
    price: 180,
    voice: 'hornTruck',
    notes: [
      [0, 5],
      [0.22, 0]
    ]
  },
  {
    name: 'Musical Lorry',
    note: 'Seven notes, up and down. Goats move for it.',
    price: 520,
    voice: 'hornTruck',
    notes: [
      [0, 0],
      [0.13, 4],
      [0.26, 7],
      [0.39, 12],
      [0.55, 7],
      [0.68, 4],
      [0.81, 0]
    ]
  },
  {
    name: 'Baraat March',
    note: 'The groom is late, and everyone should know.',
    price: 760,
    voice: 'hornBus',
    notes: [
      [0, 0],
      [0.16, 0],
      [0.32, 5],
      [0.48, 7],
      [0.72, 9],
      [0.88, 7],
      [1.04, 5],
      [1.24, 0]
    ]
  },
  {
    name: 'Night Bus to Jaipur',
    note: 'A falling tune you hear on every hill road.',
    price: 640,
    voice: 'hornBus',
    notes: [
      [0, 12],
      [0.12, 10],
      [0.24, 7],
      [0.36, 10],
      [0.48, 5],
      [0.6, 7],
      [0.72, 0]
    ]
  },
  {
    name: 'Peacock',
    note: 'Not a horn. An actual peacock.',
    price: 900,
    voice: 'peacock',
    notes: [[0, 0]]
  },
  {
    name: 'Temple Bell',
    note: 'People bow before they jump.',
    price: 480,
    voice: 'templeBell',
    notes: [[0, 7]]
  }
]

/** Sounds a fitted horn from a vehicle. Returns false when it has none. */
export function toot(g: Game, v: Vehicle, horn: number) {
  const { voice, notes } = HORNS[horn] ?? HORNS[0]
  if (!voice || !notes) return false
  for (const [at, step] of notes)
    g.later(at, () => g.sound.play(voice, { at: v.position, rate: 2 ** (step / 12), own: 0.1 }))
  return true
}
