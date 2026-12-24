import type { Activity } from './types'

/** Open ground where gangs come to settle things. */
const ARENAS: Pick<Activity, 'id' | 'title' | 'hindi' | 'brief' | 'x' | 'z' | 'reward'>[] = [
  {
    id: 'wave-gulab',
    title: 'Fists at Ashok Nagar',
    hindi: 'अखाड़ा',
    brief:
      'They heard you were strong. They came to check. Hands and sticks at first, and worse later.',
    x: 2092,
    z: -1844,
    reward: 1800
  },
  {
    id: 'wave-hills',
    title: 'Last Stand in the South Hills',
    hindi: 'आख़िरी मोर्चा',
    brief: 'The sand mafia wants this field. Hold it for as long as you can.',
    x: -708,
    z: 2012,
    reward: 2200
  },
  {
    id: 'wave-circle',
    title: 'Sukhadia Showdown',
    hindi: 'मुठभेड़',
    brief: 'A builder, a plot, and a very long queue of goons.',
    x: 1044,
    z: -2592,
    reward: 2000
  }
]

export const WAVE_LIST: Activity[] = ARENAS.map((a, i) => ({
  ...a,
  kind: 'fight',
  unit: 'waves',
  medals: [10, 6, 3],
  keys: [
    ['Attack', 'Left Mouse'],
    ['Aim', 'Right Mouse'],
    ['Change weapon', 'Tab']
  ],
  run: async (m, q, keep) => (await import('./waves')).waves(m, q, keep, i)
}))
