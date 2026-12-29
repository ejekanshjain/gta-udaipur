import type { VehicleKind } from '../../vehicles'
import type { Activity } from './types'

/** A race course and the field that runs it. */
export interface RaceSpec {
  id: string
  title: string
  hindi: string
  brief: string
  /** Where the marker stands. */
  x: number
  z: number
  reward: number
  /** Places the course goes through. The road finds its own way between them. */
  stops: [x: number, z: number][]
  /** Open courses run straight through the points over water, this far to each side. */
  open?: number
  laps?: number
  /** The machine you get. Arrive in one of `own` and you race your own. */
  ride: VehicleKind
  own?: VehicleKind[]
  field: VehicleKind[]
  /** How good the field is, from 0.7 to 1. */
  skill: number
  /** Metres between gates. */
  gates?: number
}

const CARS: VehicleKind[] = [
  'old800',
  'nano',
  'alto',
  'wagon',
  'omni',
  'hatch',
  'venue',
  'sedan',
  'taxi',
  'ambassador',
  'bolero',
  'thar',
  'jeep',
  'scorpio',
  'fortuner',
  'sports',
  'muscle',
  'tuner'
]
const BIKES: VehicleKind[] = ['bullet', 'commuter', 'scooter', 'escooter', 'oldScooter']

export const RACES: RaceSpec[] = [
  {
    id: 'race-pal',
    title: 'Rani Road Sprint',
    hindi: 'रानी रोड दौड़',
    brief: 'Up Rani Road with the water beside you all the way. A good first race.',
    x: -1190,
    z: -1747,
    reward: 900,
    stops: [
      [-1173, -1764],
      [-1914, -2113],
      [-1821, -2957],
      [-1076, -3572]
    ],
    ride: 'hatch',
    own: CARS,
    field: ['hatch', 'alto', 'sedan', 'taxi', 'hatch'],
    skill: 0.74
  },
  {
    id: 'race-gates',
    title: 'Seven Gates',
    hindi: 'सात पोल',
    brief: 'One lap past the old city gates, through the worst traffic in Rajasthan.',
    x: 436,
    z: -1198,
    reward: 1400,
    stops: [
      [424, -1193],
      [1137, -965],
      [1320, -330],
      [1690, 60],
      [1200, 600],
      [684, 165],
      [424, -1193]
    ],
    ride: 'sedan',
    own: CARS,
    field: ['sedan', 'ambassador', 'thar', 'hatch', 'bolero'],
    skill: 0.86
  },
  {
    id: 'race-circle',
    title: 'Full Circle',
    hindi: 'पूरा चक्कर',
    brief: 'The whole way round Fateh Sagar in the fastest cars in the city. 10 km, flat out.',
    x: -1919,
    z: -2912,
    reward: 2600,
    stops: [
      [-1821, -2957],
      [-1076, -3572],
      [-545, -2360],
      [-1173, -1764],
      [-1914, -2113],
      [-1821, -2957]
    ],
    ride: 'sports',
    own: ['sports', 'fortuner'],
    field: ['sports', 'fortuner', 'sports', 'fortuner', 'sports'],
    skill: 0.92
  },
  {
    id: 'race-hill',
    title: 'Sajjangarh Hill Climb',
    hindi: 'सज्जनगढ़ चढ़ाई',
    brief: 'Bikes only, from the gate to the Monsoon Palace. The hairpins decide it.',
    x: -3118,
    z: -1668,
    reward: 1500,
    stops: [
      [-3132, -1657],
      [-4440, -1830]
    ],
    ride: 'bullet',
    own: BIKES,
    field: ['bullet', 'commuter', 'bullet', 'commuter', 'bullet'],
    skill: 0.86,
    gates: 170
  },
  {
    id: 'race-scooter',
    title: 'Scooter Samaj Derby',
    hindi: 'स्कूटर समाज',
    brief: 'Round the west bank and home through Chand Pol on scooters older than the riders.',
    x: -368,
    z: -290,
    reward: 800,
    stops: [
      [-385, -300],
      [-1000, -900],
      [-330, -1150],
      [62, -352]
    ],
    ride: 'oldScooter',
    own: ['scooter', 'oldScooter'],
    field: ['oldScooter', 'scooter', 'oldScooter', 'scooter', 'oldScooter'],
    skill: 0.82
  },
  {
    id: 'race-auto',
    title: 'Old City Auto Dash',
    hindi: 'ऑटो रफ़्तार',
    brief: 'Three wheels, narrow lanes, no meter. Lean out in the bends.',
    x: 91,
    z: -326,
    reward: 1000,
    stops: [
      [77, -345],
      [400, -1150],
      [-150, -970],
      [77, -345]
    ],
    ride: 'auto',
    own: ['auto'],
    field: ['auto', 'auto', 'auto', 'auto'],
    skill: 0.86,
    gates: 150
  },
  {
    id: 'race-bus',
    title: 'Last Bus Home',
    hindi: 'आख़िरी बस',
    brief: 'Private operators race from Udaipole to Hiran Magri for the last passengers.',
    x: 1707,
    z: 43,
    reward: 1300,
    stops: [
      [1690, 60],
      [1594, 987],
      [3300, 1900]
    ],
    ride: 'bus',
    own: ['bus', 'minibus'],
    field: ['minibus', 'bus', 'minibus'],
    skill: 0.82
  },
  {
    id: 'race-pichola',
    title: 'Pichola Regatta',
    hindi: 'पिछोला रेगाटा',
    brief: 'Speed boats round the Lake Palace and Jag Mandir. Mind the shikaras.',
    x: -121,
    z: -286,
    reward: 1600,
    stops: [
      [-262, -250],
      [-262, -60],
      [-500, 100],
      [-330, 320],
      [-300, 650],
      [-420, 1080],
      [-700, 1100],
      [-720, 800],
      [-560, 480],
      [-560, 40],
      [-330, -120],
      [-262, -230]
    ],
    open: 11,
    ride: 'speedBoat',
    own: [],
    field: ['speedBoat', 'speedBoat', 'policeBoat', 'speedBoat'],
    skill: 0.97,
    gates: 140
  },
  {
    id: 'race-island',
    title: 'Nehru Island Loops',
    hindi: 'नेहरू टापू',
    brief: 'Two tight laps round the island garden in Fateh Sagar.',
    x: -535,
    z: -2356,
    reward: 1200,
    stops: [
      [-680, -2330],
      [-840, -2080],
      [-1080, -1960],
      [-1290, -2130],
      [-1230, -2420],
      [-980, -2520],
      [-760, -2480],
      [-680, -2330]
    ],
    open: 11,
    laps: 2,
    ride: 'speedBoat',
    own: [],
    field: ['speedBoat', 'speedBoat', 'speedBoat'],
    skill: 0.88,
    gates: 200
  },
  {
    id: 'race-badi',
    title: 'Badi Farm Rally',
    hindi: 'बड़ी रैली',
    brief:
      'One fast lap of the farm roads behind Badi Lake. Field walls on both sides, buffaloes on none.',
    x: -4497,
    z: -5351,
    reward: 1700,
    stops: [
      [-4504, -5359],
      [-4871, -5935],
      [-5186, -5439],
      [-5421, -5127],
      [-4991, -4897],
      [-4504, -5359]
    ],
    ride: 'thar',
    own: ['thar', 'bolero', 'fortuner'],
    field: ['thar', 'bolero', 'thar', 'bolero', 'fortuner'],
    skill: 0.86
  },
  {
    id: 'race-tractor',
    title: 'Tractor Tamasha',
    hindi: 'ट्रैक्टर तमाशा',
    brief:
      'Bargaon settles its land disputes the honest way: tractors, trolleys on, first to the far field.',
    x: 360,
    z: -4996,
    reward: 900,
    stops: [
      [330, -5010],
      [420, -5600]
    ],
    ride: 'tractor',
    own: ['tractor'],
    field: ['tractor', 'tractor', 'tractor'],
    skill: 0.9
  }
]

const load = () => import('./races')

export const RACE_LIST: Activity[] = RACES.map(r => ({
  id: r.id,
  kind: 'race',
  title: r.title,
  hindi: r.hindi,
  brief: r.brief,
  x: r.x,
  z: r.z,
  unit: 'place',
  medals: [1, 2, 3],
  reward: r.reward,
  bets: [1, 'Come first', 3],
  keys:
    r.open === 11
      ? [
          ['Throttle', 'W'],
          ['Slow down', 'S'],
          ['Back to the last gate', 'R'],
          ['Change camera', 'V']
        ]
      : [
          ['Accelerate', 'W'],
          ['Brake', 'S'],
          ['Handbrake', 'Space|RB'],
          ['Back to the last gate', 'R']
        ],
  run: async m => (await load()).race(m, r)
}))
