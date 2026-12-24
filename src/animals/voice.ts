import type { AnimalKind } from './kinds'

/** Every sound an animal makes. The audio engine holds a recording for each. */
export type Sound =
  | 'moo'
  | 'low'
  | 'snort'
  | 'bleat'
  | 'kid'
  | 'bark'
  | 'growl'
  | 'whine'
  | 'yelp'
  | 'howl'
  | 'camel'
  | 'neigh'
  | 'whinny'
  | 'trumpet'
  | 'whoop'
  | 'peacock'
  | 'pigeons'
  | 'quack'
  | 'bray'
  | 'grunt'
  | 'squeal'
  | 'meow'
  | 'hiss'
  | 'caw'
  | 'parakeet'
  | 'flap'
  | 'collapse'

/** What an animal says when it calls out, gets angry, takes fright, and feels pain, and the seconds between calls. */
export interface Voice {
  call: Sound
  angry: Sound
  scared: Sound
  pain: Sound
  every: readonly [number, number]
  /** Playback speed for its size. */
  pitch: number
}

const v = (
  call: Sound,
  angry: Sound,
  scared: Sound,
  pain: Sound,
  every: readonly [number, number],
  pitch = 1
): Voice => ({ call, angry, scared, pain, every, pitch })

export const VOICES: Record<AnimalKind, Voice> = {
  cow: v('moo', 'snort', 'low', 'moo', [25, 80]),
  buffalo: v('low', 'snort', 'low', 'low', [25, 80], 0.82),
  dog: v('bark', 'growl', 'whine', 'yelp', [30, 110]),
  goat: v('bleat', 'bleat', 'bleat', 'bleat', [9, 34]),
  langur: v('whoop', 'hiss', 'whoop', 'squeal', [24, 90], 1.1),
  camel: v('camel', 'camel', 'camel', 'camel', [20, 60]),
  elephant: v('snort', 'trumpet', 'trumpet', 'trumpet', [18, 50], 0.6),
  horse: v('whinny', 'neigh', 'neigh', 'neigh', [18, 60]),
  donkey: v('bray', 'bray', 'snort', 'bray', [35, 120]),
  pig: v('grunt', 'grunt', 'squeal', 'squeal', [6, 22]),
  cat: v('meow', 'hiss', 'hiss', 'meow', [18, 70]),
  peacock: v('peacock', 'peacock', 'peacock', 'peacock', [25, 80]),
  duck: v('quack', 'quack', 'quack', 'quack', [6, 26])
}
