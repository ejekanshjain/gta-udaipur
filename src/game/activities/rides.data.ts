import type { Activity } from './types'

/** Rides that take you somewhere while you look out of the window. */
export const RIDES: Pick<Activity, 'id' | 'title' | 'hindi' | 'brief' | 'x' | 'z'>[] = [
  {
    id: 'ride-up',
    title: 'Ropeway to Karni Mata',
    hindi: 'रोपवे',
    brief:
      'Up from Dudh Talai to the hilltop, with the whole lake turning gold below. A ticket is ₹80.',
    x: 318,
    z: 977
  },
  {
    id: 'ride-down',
    title: 'Ropeway to Dudh Talai',
    hindi: 'रोपवे वापसी',
    brief:
      'Back down to the lake. The ticket you bought at the bottom covers it, he says, then charges you ₹80.',
    x: 548,
    z: 1132
  },
  {
    id: 'ride-bus',
    title: 'City Bus to Sukhadia Circle',
    hindi: 'सिटी बस',
    brief:
      'Udaipole to Sukhadia Circle through the middle of town. ₹20, exact change, no arguments.',
    x: 1702,
    z: 32
  },
  {
    id: 'ride-boat',
    title: 'Sunset Boat',
    hindi: 'नौका विहार',
    brief:
      'Round the Lake Palace and over to Jag Mandir, while someone else does the steering. ₹300.',
    x: -118,
    z: -249
  },
  {
    id: 'ride-train',
    title: 'The Mavli Passenger',
    hindi: 'मावली पैसेंजर',
    brief:
      'From City Station through the backyards of Udaipur to Pratap Nagar. ₹30, window seat if you are quick.',
    x: 1600,
    z: 960
  }
]

export const RIDE_LIST: Activity[] = RIDES.map(r => ({
  ...r,
  kind: 'ride',
  unit: 'points',
  medals: [1, 1, 1],
  reward: 0,
  plain: true,
  keys: [
    ['Look around', 'Mouse'],
    ['Skip the ride', 'Space']
  ],
  run: async m => (await import('./rides')).RIDE_RUNS[r.id](m)
}))
