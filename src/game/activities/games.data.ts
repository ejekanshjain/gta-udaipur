import type { Activity } from './types'

/** Games with a marker. x and z are where you start. The code places its own stage from there. */
export const GAMES: Omit<Activity, 'kind' | 'run'>[] = [
  {
    id: 'game-cricket',
    title: 'Gully Cricket',
    hindi: 'गली क्रिकेट',
    brief:
      'Twelve balls, three wickets, and a boundary marked with slippers. Time the swing and pick your side.',
    x: 924,
    z: 456,
    unit: 'runs',
    medals: [40, 28, 14],
    reward: 900,
    keys: [
      ['Swing', 'Space'],
      ['Pick your side', 'A D'],
      ['Hit it in the air', 'W|LS']
    ]
  },
  {
    id: 'game-kite',
    title: 'Nirjala Ekadashi Kites',
    hindi: 'पतंगबाज़ी',
    brief:
      'Udaipur flies its kites on Nirjala Ekadashi, in the June heat. Dart your line across theirs. The one that moves cuts.',
    x: -56,
    z: -489,
    unit: 'kites',
    medals: [10, 7, 3],
    reward: 1000,
    keys: [
      ['Turn the nose', 'A D'],
      ['Pull to dart', 'Space'],
      ['Let out line', 'S|LS']
    ]
  },
  {
    id: 'game-fishing',
    title: 'Badi Lake Angling',
    hindi: 'बड़ी झील',
    brief:
      'Four quiet minutes with a rod. Cast far, wait for the float to go under, and keep the line in the good stretch.',
    x: -5877,
    z: -4502,
    unit: 'weight',
    medals: [28, 17, 8],
    reward: 900,
    keys: [
      ['Cast, strike, and reel', 'Space'],
      ['Lean against the fish', 'A D']
    ]
  },
  {
    id: 'game-range',
    title: 'Matka Range',
    hindi: 'मटका निशाना',
    brief:
      'Ninety seconds, a hillside, and forty clay pots. Quick doubles score extra. Leave the goat’s portrait alone.',
    x: -156,
    z: 2030,
    unit: 'points',
    medals: [1600, 900, 400],
    reward: 1000,
    keys: [
      ['Aim', 'Right Mouse'],
      ['Fire', 'Left Mouse'],
      ['Reload', 'R']
    ]
  },
  {
    id: 'game-carrom',
    title: 'Chowk Carrom',
    hindi: 'कैरम',
    brief:
      'Nine white pieces against nine black, on a board older than the players. Clear your colour before he clears his.',
    x: -32,
    z: -484,
    unit: 'points',
    medals: [22, 16, 10],
    reward: 1100,
    bets: [10, 'Win the game', 2],
    keys: [
      ['Slide the striker', 'A D'],
      ['Aim', 'Mouse'],
      ['Hold for power', 'Space']
    ]
  },
  {
    id: 'game-patti',
    title: 'Teen Patti Night',
    hindi: 'तीन पत्ती',
    brief:
      'Seven hands with play money and three liars. Play blind to pay half. Nobody here has ever folded a pair.',
    x: 4,
    z: -520,
    unit: 'chips',
    medals: [2200, 1500, 1050],
    reward: 1200,
    keys: [
      ['Choose', 'A D'],
      ['Play it', 'Space']
    ]
  },
  {
    id: 'game-kushti',
    title: 'Akhada Kushti',
    hindi: 'अखाड़ा कुश्ती',
    brief:
      'Five wrestlers, one pit of turmeric and mud. Push when he tires, turn his grip, and put his shoulders on the ground.',
    x: 852,
    z: 208,
    unit: 'bouts',
    medals: [5, 3, 1],
    reward: 1300,
    keys: [
      ['Push', 'Space'],
      ['Counter his move', 'W|LS A S|LS D']
    ]
  }
]

const LOAD: Record<string, () => Promise<{ play: Activity['run'] }>> = {
  'game-cricket': () => import('./games/cricket'),
  'game-kite': () => import('./games/kite'),
  'game-fishing': () => import('./games/fishing'),
  'game-range': () => import('./games/range'),
  'game-carrom': () => import('./games/carrom'),
  'game-patti': () => import('./games/patti'),
  'game-kushti': () => import('./games/kushti')
}

export const GAME_LIST: Activity[] = GAMES.map(g => ({
  ...g,
  kind: 'game',
  run: async (m, a, keep) => (await LOAD[g.id]()).play(m, a, keep)
}))
