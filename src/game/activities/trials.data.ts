import { ROOFS } from './roofs.data'
import type { Activity } from './types'

/** A course through gates in the air or over the roofs. */
export interface TrialSpec {
  id: string
  title: string
  hindi: string
  brief: string
  x: number
  z: number
  /** Gold, silver, and bronze times in seconds. */
  medals: [number, number, number]
  reward: number
  ride: 'heli' | 'plane' | null
  /** Gates as x, height, z. Heights count from the ground or water in the air, and from the sea on foot. */
  path: [x: number, y: number, z: number][]
  /** Boards laid between roofs: both ends. */
  planks?: [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number][]
}

export const TRIALS: TrialSpec[] = [
  {
    id: 'fly-lakes',
    title: 'Two Lakes Tour',
    hindi: 'दो झीलें',
    brief: 'Fly the helicopter from Pichola to Fateh Sagar and back through sixteen rings.',
    x: 108,
    z: 912,
    medals: [115, 145, 190],
    reward: 1500,
    ride: 'heli',
    path: [
      [30, 45, 900],
      [-200, 30, 820],
      [-420, 26, 700],
      [-620, 40, 420],
      [-560, 22, 120],
      [-440, 16, -80],
      [-290, 30, -360],
      [-230, 55, -700],
      [-240, 34, -1100],
      [-420, 45, -1600],
      [-700, 18, -2050],
      [-1100, 14, -2420],
      [-980, 30, -2800],
      [-650, 60, -2650],
      [-300, 95, -2640],
      [150, 40, -2900]
    ]
  },
  {
    id: 'fly-palace',
    title: 'Monsoon Palace Climb',
    hindi: 'मानसून महल',
    brief: 'Up from Fateh Sagar, over the ridge, and once round the palace on the peak.',
    x: -1840,
    z: -2085,
    medals: [100, 125, 165],
    reward: 1500,
    ride: 'heli',
    path: [
      [-1780, 40, -2200],
      [-2150, 60, -2150],
      [-2600, 60, -2050],
      [-3050, 55, -1850],
      [-3500, 60, -1700],
      [-3950, 70, -1650],
      [-4330, 45, -1700],
      [-4560, 60, -1900],
      [-4480, 50, -2080],
      [-4250, 60, -1980],
      [-3900, 70, -2300],
      [-3400, 60, -2600]
    ]
  },
  {
    id: 'fly-plane',
    title: 'Dabok Air Circus',
    hindi: 'हवाई सर्कस',
    brief:
      'Take the trainer from the runway through the hills round the airport. Keep your speed up.',
    x: 20960,
    z: -4850,
    medals: [120, 145, 185],
    reward: 1800,
    ride: 'plane',
    path: [
      [21400, 60, -4500],
      [22300, 110, -4300],
      [23200, 130, -4700],
      [23700, 120, -5600],
      [23300, 100, -6600],
      [22300, 80, -7100],
      [21100, 110, -7000],
      [20000, 120, -6700],
      [19000, 90, -6100],
      [18700, 60, -5200],
      [19300, 45, -4500],
      [20200, 30, -4400]
    ]
  }
]

const ROOF_RUNS: Omit<TrialSpec, 'ride' | 'path' | 'planks'>[] = [
  {
    id: 'roof-chowk',
    title: 'First Steps',
    hindi: 'पहली छलांग',
    brief:
      'A short run over the roofs behind Jagdish Chowk. Kite season taught every child this route.',
    x: 73,
    z: -532,
    medals: [13, 18, 28],
    reward: 500
  },
  {
    id: 'roof-lane',
    title: 'Clock Tower Roofs',
    hindi: 'घंटाघर की छतें',
    brief: 'From roof to roof above the spice lanes. Nine planks, no railings.',
    x: 136,
    z: -644,
    medals: [23, 31, 46],
    reward: 800
  },
  {
    id: 'roof-bazaar',
    title: 'Bada Bazaar Sky Road',
    hindi: 'बाज़ार की छतें',
    brief: 'The long way over Bada Bazaar without touching the street. Seventeen planks.',
    x: 281,
    z: -655,
    medals: [35, 47, 70],
    reward: 1200
  }
]
TRIALS.push(...ROOF_RUNS.map(r => ({ ...r, ride: null, ...ROOFS[r.id] })))

const load = () => import('./trials')

export const TRIAL_LIST: Activity[] = TRIALS.map(t => ({
  id: t.id,
  kind: t.ride ? 'stunt' : 'race',
  title: t.title,
  hindi: t.hindi,
  brief: t.brief,
  x: t.x,
  z: t.z,
  unit: 'time',
  medals: t.medals,
  reward: t.reward,
  keys:
    t.ride === 'heli'
      ? [
          ['Lean forward', 'W|LS'],
          ['Turn', 'A D'],
          ['Climb', 'Shift'],
          ['Descend', 'Ctrl']
        ]
      : t.ride === 'plane'
        ? [
            ['Power', 'W|LS'],
            ['Bank', 'A D'],
            ['Nose up', 'Shift'],
            ['Nose down', 'Ctrl']
          ]
        : [
            ['Run, then sprint', 'Shift'],
            ['Jump or climb', 'Space'],
            ['Back to the last gate', 'R']
          ],
  run: async m => (await load()).trial(m, t)
}))

/** Parachute drops: where you leave from, and the target. */
export interface DropSpec {
  id: string
  title: string
  hindi: string
  brief: string
  x: number
  z: number
  /** Height above the ground where you step out, or 0 to run off the edge on foot. */
  from: { x: number; z: number; up: number; heading: number }
  to: { x: number; z: number }
  medals: [number, number, number]
  reward: number
}

export const DROPS: DropSpec[] = [
  {
    id: 'drop-palace',
    title: 'Monsoon Palace Leap',
    hindi: 'महल से छलांग',
    brief: 'Step out high above the Monsoon Palace and glide to the target on the plain below.',
    x: -4416,
    z: -1886,
    from: { x: -4380, z: -1840, up: 270, heading: 1.3 },
    to: { x: -3560, z: -1900 },
    medals: [4, 12, 30],
    reward: 1200
  },
  {
    id: 'drop-moti',
    title: 'Fateh Sagar Drop',
    hindi: 'फ़तेह सागर',
    brief: 'Step out 600 m above the lake and find the lawn on Nehru Island.',
    x: -545,
    z: -2395,
    from: { x: -700, z: -2900, up: 600, heading: 3.6 },
    to: { x: -1015, z: -2170 },
    medals: [5, 14, 32],
    reward: 1200
  },
  {
    id: 'drop-karni',
    title: 'Karni Mata Dive',
    hindi: 'करणी गोता',
    brief: 'From the hilltop by the ropeway, past the wires, to the open ground by Dudh Talai.',
    x: 560,
    z: 1100,
    from: { x: 530, z: 1080, up: 170, heading: -2.38 },
    to: { x: 300, z: 840 },
    medals: [4, 12, 28],
    reward: 1000
  }
]

export const DROP_LIST: Activity[] = DROPS.map(d => ({
  id: d.id,
  kind: 'stunt',
  title: d.title,
  hindi: d.hindi,
  brief: d.brief,
  x: d.x,
  z: d.z,
  unit: 'miss',
  medals: d.medals,
  reward: d.reward,
  keys: [
    ['Open the parachute', 'Space'],
    ['Steer', 'A D'],
    ['Dive', 'W|LS'],
    ['Slow down to land', 'S|LS']
  ],
  run: async m => (await load()).drop(m, d)
}))
