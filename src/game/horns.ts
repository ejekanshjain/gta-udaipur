import type { SoundId } from '../audio'
import { RICKSHAWS, type Vehicle } from '../vehicles'
import type { Game } from './game'

/** A tap to say hello, leaning on it, or losing patience. */
export type Mood = 'tap' | 'long' | 'angry'

/** Presses of the horn: seconds from the start, and whether the driver leans on it. */
const PATTERNS: Record<Mood, readonly (readonly (readonly [at: number, long: boolean])[])[]> = {
  tap: [
    [[0, false]],
    [[0, false]],
    [
      [0, false],
      [0.24, false]
    ],
    [
      [0, false],
      [0.34, false]
    ]
  ],
  long: [
    [[0, true]],
    [
      [0, false],
      [0.3, true]
    ]
  ],
  angry: [
    [
      [0, false],
      [0.23, false],
      [0.46, true]
    ],
    [
      [0, true],
      [1.15, true]
    ],
    [
      [0, false],
      [0.2, false],
      [0.4, false],
      [0.6, false],
      [0.85, true]
    ]
  ]
}

type Horn = 'horn' | 'hornAuto' | 'hornBike' | 'hornBus' | 'hornTruck'
const hornOf = (v: Vehicle): Horn =>
  RICKSHAWS.has(v.kind)
    ? 'hornAuto'
    : v.spec.class === 'bike'
      ? 'hornBike'
      : v.kind === 'bus' || v.kind === 'minibus'
        ? 'hornBus'
        : v.spec.class === 'heavy'
          ? 'hornTruck'
          : 'horn'

/** One press of a vehicle's own horn, which sounds the same every time. */
export function press(g: Game, v: Vehicle, long: boolean, gain = 1) {
  const horn = hornOf(v)
  const id: SoundId = long ? `${horn}Long` : horn
  g.sound.play(id, {
    at: v.position,
    gain,
    own: v.seed,
    rate: 0.94 + ((v.seed * 0.618) % 1) * 0.12
  })
}

/** Sounds the horn the way the driver feels. An angry lorry plays its tune. */
export function honk(g: Game, v: Vehicle, mood: Mood, gain = 1) {
  if (mood === 'angry' && v.spec.class === 'heavy' && hornOf(v) === 'hornTruck') {
    g.sound.play('hornTruckTune', { at: v.position, gain, own: v.seed })
    return
  }
  const list = PATTERNS[mood]
  for (const [at, long] of list[Math.floor(Math.random() * list.length)])
    g.later(at, () => {
      if (!v.dead) press(g, v, long, gain)
    })
}
