import type { Activity } from './types'

type Row = Omit<Activity, 'kind' | 'run' | 'unit'>

const DRIVE = [
  ['Accelerate', 'W'],
  ['Brake', 'S'],
  ['Horn', 'H']
] as const

/** Side jobs. Each one gets harder until you slip up, and the score is how much you finished. */
export const JOBS: Row[] = [
  {
    id: 'job-ambulance',
    title: 'Ambulance Shift',
    hindi: 'एम्बुलेंस ड्यूटी',
    brief:
      'Bring the injured back before their time runs out. Every round adds a patient or a longer drive, and knocks cost them seconds.',
    x: 849,
    z: -1273,
    medals: [8, 5, 2],
    reward: 3000,
    keys: DRIVE
  },
  {
    id: 'job-police',
    title: 'Borrowed Uniform',
    hindi: 'उधार की वर्दी',
    brief:
      'Take the jeep nobody is watching and chase wanted men across the city. Ram them or shoot their vehicle until it stops.',
    x: 432,
    z: -1122,
    medals: [8, 5, 2],
    reward: 3500,
    keys: [...DRIVE, ['Aim a pistol', 'Right Mouse']]
  },
  {
    id: 'job-tiffin',
    title: 'Tiffin Express',
    hindi: 'टिफ़िन एक्सप्रेस',
    brief:
      'Sushila’s kitchen feeds half the bazaar. Get each tiffin to its door while the dal is hot, and mind the bumps.',
    x: 1054,
    z: -638,
    medals: [14, 9, 4],
    reward: 2200,
    keys: DRIVE
  },
  {
    id: 'job-tour',
    title: 'Pichola by Boat',
    hindi: 'पिछोला की सैर',
    brief:
      'Show visitors the lake. Pass each sight slowly, keep the boat steady, and tell a story they can repeat at home.',
    x: -146,
    z: -396,
    medals: [92, 78, 60],
    reward: 1800,
    keys: [
      ['Throttle', 'W'],
      ['Slow down', 'S'],
      ['Steer', 'A D']
    ]
  },
  {
    id: 'job-lorry',
    title: 'Marble from Madri',
    hindi: 'मार्बल की ढुलाई',
    brief:
      'Polished slabs, a tired lorry, and customers who count the cracks. Each load goes further and breaks more easily.',
    x: 6599,
    z: 298,
    medals: [6, 4, 2],
    reward: 3200,
    keys: DRIVE
  },
  {
    id: 'job-tow',
    title: 'Pappu’s Rope Service',
    hindi: 'पप्पू की रस्सी',
    brief:
      'Vehicles give up all over town. Hook them to the jeep and drag them to Pappu’s garage without snapping the rope.',
    x: 1392,
    z: -196,
    medals: [6, 4, 2],
    reward: 2800,
    keys: [...DRIVE, ['Hook or unhook', 'E']]
  }
]

const load = () => import('./jobs')

export const JOB_LIST: Activity[] = JOBS.map(j => ({
  ...j,
  kind: 'job',
  unit: 'points',
  run: async (m, _a, keep) => (await load()).JOB_RUNS[j.id](m, keep)
}))
