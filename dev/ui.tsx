/**
 * Runs the interface against a mock game that moves every field.
 * URL options: ?screen=title, ?bg=night, ?still to freeze the mock, and ?bare to hide the button panel.
 */
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import { type GameState, type Screen, store } from '../src/game/store'
import { App } from '../src/ui/App'
import { cost } from '../src/ui/frame'
import { setWorld } from '../src/ui/worldMap'
import { fetchWorld, World } from '../src/world/data'

const query = new URLSearchParams(location.search)
const BACKDROPS: Record<string, string> = {
  day: '/claude-scratchpad/shots/a_street.jpg',
  white: '/claude-scratchpad/ref/citypal2_3.jpg',
  dusk: '/claude-scratchpad/shots/h_dusk.jpg',
  night: '/claude-scratchpad/shots/d_night.jpg',
  lake: '/claude-scratchpad/shots/b_lake.jpg'
}
const backdrop = (name: string) => {
  const e = document.getElementById('backdrop')
  if (e) e.style.backgroundImage = `url(${BACKDROPS[name]})`
}
backdrop(query.get('bg') ?? 'day')

const blips: GameState['blips'] = [
  { id: 'm1', x: 230, z: -560, kind: 'mission', label: 'Kaka Bhanwar', pinned: true },
  { id: 'm2', x: 1560, z: 900, kind: 'mission', label: 'Station Master Joshi' },
  { id: 'o', x: 420, z: -1120, kind: 'objective', label: 'Hathi Pol', pinned: true },
  { id: 'p1', x: 160, z: -420, kind: 'police', label: 'Police' },
  { id: 'e1', x: 60, z: -250, kind: 'enemy', label: 'Ghat gang' },
  { id: 's1', x: 120, z: -300, kind: 'shop', label: 'Lal Ghat Textiles' },
  { id: 's2', x: 1100, z: -960, kind: 'shop', label: 'Bapu Bazar Outfitters' },
  { id: 'g1', x: 700, z: -900, kind: 'garage', label: 'Hathi Pol Motor Works' },
  { id: 'g2', x: 3400, z: 1500, kind: 'garage', label: 'Hiran Magri Garage' },
  { id: 'h1', x: 1001, z: -1408, kind: 'hospital', label: 'General Hospital' },
  { id: 'f1', x: 1131, z: -1552, kind: 'fuel', label: 'Court Circle Pump' },
  { id: 'f2', x: 8722, z: -2025, kind: 'fuel', label: 'Debari Road Pump' },
  { id: 't1', x: 1599, z: 130, kind: 'taxi', label: 'Taxi stand' },
  { id: 'r1', x: -330, z: -2300, kind: 'race', label: 'Fateh Sagar Sprint' },
  { id: 'home', x: -60, z: -300, kind: 'home', label: 'Rooftop flat' },
  { id: 'fr', x: -240, z: -640, kind: 'friend', label: 'Meera' },
  { id: 'a', x: 20650, z: -4700, kind: 'airport', label: 'Terminal' },
  { id: 'ph', x: -4400, z: -1800, kind: 'photo', label: 'Sunset from Sajjangarh' }
]

store.set({
  hasSave: query.get('save') !== '0',
  money: 12480,
  armour: 0.6,
  health: 0.82,
  blips,
  weapon: 'pistol',
  weapons: [
    { id: 'fists', clip: 0, spare: 0 },
    { id: 'lathi', clip: 0, spare: 0 },
    { id: 'pistol', clip: 9, spare: 48 },
    { id: 'smg', clip: 24, spare: 120 }
  ],
  objective: 'Follow the milk van to {E} Hathi Pol without being seen'.replace('{E} ', ''),
  place: { area: 'Jagdish Chowk', street: 'City Palace Road' },
  contacts: [
    {
      id: 'Kaka Bhanwar',
      name: 'Kaka Bhanwar',
      role: 'Runs the garage at Hathi Pol',
      friend: 40,
      actions: [
        {
          id: 'work',
          name: 'Ask for Work',
          note: 'The Milk Run. Marks it on your map',
          off: false
        },
        { id: 'hang', name: 'Spend Time Together', note: 'Go somewhere and talk', off: false },
        { id: 'favour', name: 'Ask for Supplies', note: 'For close friends only', off: true }
      ]
    },
    {
      id: 'Meera',
      name: 'Meera',
      role: 'Pilots boats, holds grudges',
      friend: 40,
      actions: [
        {
          id: 'work',
          name: 'Ask for Work',
          note: 'The Milk Run. Marks it on your map',
          off: false
        },
        { id: 'hang', name: 'Spend Time Together', note: 'Go somewhere and talk', off: false },
        { id: 'favour', name: 'Ask for Supplies', note: 'For close friends only', off: true }
      ]
    },
    {
      id: 'Station Master Joshi',
      name: 'Station Master Joshi',
      role: 'Knows every parcel in town',
      friend: 40,
      actions: [
        {
          id: 'work',
          name: 'Ask for Work',
          note: 'The Milk Run. Marks it on your map',
          off: false
        },
        { id: 'hang', name: 'Spend Time Together', note: 'Go somewhere and talk', off: false },
        { id: 'favour', name: 'Ask for Supplies', note: 'For close friends only', off: true }
      ]
    },
    {
      id: 'Bhuaji',
      name: 'Bhuaji',
      role: 'Family news, delivered at volume',
      friend: 40,
      actions: [
        {
          id: 'work',
          name: 'Ask for Work',
          note: 'The Milk Run. Marks it on your map',
          off: false
        },
        { id: 'hang', name: 'Spend Time Together', note: 'Go somewhere and talk', off: false },
        { id: 'favour', name: 'Ask for Supplies', note: 'For close friends only', off: true }
      ]
    },
    {
      id: 'Inspector Rathore',
      name: 'Inspector Rathore',
      role: 'Would like a word',
      friend: 40,
      actions: [
        {
          id: 'work',
          name: 'Ask for Work',
          note: 'The Milk Run. Marks it on your map',
          off: false
        },
        { id: 'hang', name: 'Spend Time Together', note: 'Go somewhere and talk', off: false },
        { id: 'favour', name: 'Ask for Supplies', note: 'For close friends only', off: true }
      ]
    }
  ],
  messages: [
    { id: 1, from: 'Bhuaji', text: 'Beta, wear a helmet. Also get married.', at: 580, read: true },
    {
      id: 2,
      from: 'Kaka Bhanwar',
      text: 'The van leaves Bada Bazar at six. Bring the auto with working brakes.',
      at: 930,
      read: false
    },
    {
      id: 3,
      from: 'Kaka Bhanwar',
      text: 'Correction: bring any auto. I sold the brakes.',
      at: 934,
      read: false
    },
    {
      id: 4,
      from: 'Inspector Rathore',
      text: 'Is this your scooter in the lake?',
      at: 950,
      read: false
    }
  ],
  missions: [
    {
      id: '1',
      title: 'Chai and Consequences',
      giver: 'Kaka Bhanwar',
      brief: 'Deliver twelve cups of chai across the old city. Someone else is after the thermos.',
      status: 'done',
      hero: 'veer',
      reward: 800,
      goals: [
        { text: 'Finish within 4 minutes', met: true },
        { text: 'Keep the vehicle in good shape', met: true },
        { text: 'Stay unseen', met: false }
      ],
      x: 230,
      z: -560
    },
    {
      id: '2',
      title: 'The Milk Run',
      giver: 'Kaka Bhanwar',
      brief:
        'A milk van carries something that is not milk. Follow it to Hathi Pol and find out what.',
      status: 'active',
      hero: 'veer',
      reward: 2500,
      goals: [
        { text: 'Finish within 4 minutes', met: true },
        { text: 'Keep the vehicle in good shape', met: true },
        { text: 'Stay unseen', met: false }
      ],
      x: 230,
      z: -560
    },
    {
      id: '3',
      title: 'Low Tide',
      giver: 'Meera',
      brief:
        'The lake is down two metres, and an old iron box shows by Jag Mandir. Reach it before the ferry crew does.',
      status: 'open',
      hero: 'meera',
      reward: 4000,
      goals: [
        { text: 'Finish within 4 minutes', met: true },
        { text: 'Keep the vehicle in good shape', met: true },
        { text: 'Stay unseen', met: false }
      ],
      x: -120,
      z: -405
    },
    {
      id: '4',
      title: 'Platform Zero',
      giver: 'Station Master Joshi',
      brief: 'Meet the night train and leave with the wrong suitcase.',
      status: 'open',
      reward: 5200,
      goals: [
        { text: 'Finish within 4 minutes', met: true },
        { text: 'Keep the vehicle in good shape', met: true },
        { text: 'Stay unseen', met: false }
      ],
      x: 1560,
      z: 900
    },
    {
      id: '5',
      title: 'Baraat Breakdown',
      giver: 'Bhuaji',
      brief: 'Get the groom to the wedding. The horse has other plans.',
      status: 'locked',
      reward: 6000,
      goals: [
        { text: 'Finish within 4 minutes', met: true },
        { text: 'Keep the vehicle in good shape', met: true },
        { text: 'Stay unseen', met: false }
      ]
    },
    {
      id: '6',
      title: 'Monsoon Heights',
      giver: 'Meera',
      brief: '',
      status: 'locked',
      reward: 9000,
      goals: [
        { text: 'Finish within 4 minutes', met: true },
        { text: 'Keep the vehicle in good shape', met: true },
        { text: 'Stay unseen', met: false }
      ]
    },
    {
      id: '7',
      title: 'Last Boat to Jag Mandir',
      giver: 'Meera',
      brief: '',
      status: 'locked',
      reward: 15000,
      goals: [
        { text: 'Finish within 4 minutes', met: true },
        { text: 'Keep the vehicle in good shape', met: true },
        { text: 'Stay unseen', met: false }
      ]
    }
  ],
  stats: [
    ['Time played', '6 h 42 min'],
    ['Distance driven', '212 km'],
    ['Distance walked', '31 km'],
    ['Distance by boat', '8 km'],
    ['Top speed', '143 km/h'],
    ['Vehicles taken', '57'],
    ['Times wasted', '11'],
    ['Times busted', '4'],
    ['Photos taken', '26'],
    ['Cows bumped', '3'],
    ['Longest jump', '34 m'],
    ['Highest wanted level', '4 stars']
  ]
})

let still = query.has('still')
let hits = 0
let notes = 0

/** Shows a screen with the state it needs. */
function show(name: string) {
  const base: Partial<GameState> = { wheelOpen: false, heroOpen: false, mission: null }
  const m = { title: 'The Milk Run' }
  const extra: Record<string, Partial<GameState>> = {
    passed: {
      mission: {
        ...m,
        result: 'The van was full of stolen temple bells.',
        reward: 2500,
        stats: [
          ['Time', '4:12'],
          ['Damage', '18%'],
          ['Accuracy', '64%'],
          ['Cows bumped', '0']
        ],
        goals: [
          { text: 'Finish within 4 minutes', met: true },
          { text: 'Keep the vehicle in good shape', met: true },
          { text: 'Stay unseen', met: false }
        ]
      }
    },
    failed: {
      mission: { ...m, result: 'The driver spotted you at Clock Tower.', checkpoint: true }
    },
    wheel: { screen: 'play', wheelOpen: true },
    heroes: { screen: 'play', heroOpen: true },
    begin: { screen: 'play', mission: m },
    fly: {
      screen: 'play',
      vehicle: {
        name: 'Pushpak 172',
        speed: 190,
        gear: 'N',
        damage: 0,
        station: '',
        altitude: 1240
      }
    },
    foot: { screen: 'play', vehicle: null }
  }
  store.set({ ...base, screen: name as Screen, ...extra[name] })
}

store.send = c => {
  console.log('command', JSON.stringify(c))
  if (c.do === 'resume' || c.do === 'continue' || c.do === 'start' || c.do === 'retry') show('play')
  if (c.do === 'pause') show('pause')
  if (c.do === 'openMap') show('map')
  if (c.do === 'quit') show('title')
  if (c.do === 'waypoint') store.set({ waypoint: { x: c.x, z: c.z } })
  if (c.do === 'clearWaypoint') store.set({ waypoint: null })
  if (c.do === 'pickWeapon') store.set({ weapon: c.id })
  if (c.do === 'switchHero') store.set({ hero: c.id })
  if (c.do === 'readMessages')
    store.set({
      messages: store.state.messages.map(m => (m.from === c.from ? { ...m, read: true } : m))
    })
}

window.addEventListener('keydown', e => {
  if (store.state.screen !== 'play' || e.repeat) return
  if (e.code === 'Escape') show('pause')
  if (e.code === 'KeyM') show('map')
  if (e.code === 'KeyT') show('phone')
  if (e.code === 'KeyX') store.set({ heroOpen: true })
  if (e.code === 'Tab') {
    e.preventDefault()
    store.set({ wheelOpen: true })
  }
})
window.addEventListener('keyup', e => {
  if (e.code === 'KeyX') store.set({ heroOpen: false })
  if (e.code === 'Tab') store.set({ wheelOpen: false })
})

const world = new World(await fetchWorld('/world/udaipur.bin'))
setWorld(world)

/** Shortest drive between two points, as a flat list of x and z. */
function drive(ax: number, az: number, bx: number, bz: number) {
  const nearest = (x: number, z: number) => {
    const r = world.nearestRoad(x, z, 400, e => world.edgeClass[e] <= 5)
    return r ? world.edgeA[r.edge] : 0
  }
  const from = nearest(ax, az)
  const to = nearest(bx, bz)
  const dist = new Map([[from, 0]])
  const via = new Map<number, number>()
  const open = new Set([from])
  while (open.size) {
    let n = -1
    for (const o of open) if (n < 0 || (dist.get(o) as number) < (dist.get(n) as number)) n = o
    open.delete(n)
    if (n === to) break
    for (const e of world.edgesAt(n)) {
      if (world.edgeClass[e] > 5) continue
      const m = world.edgeA[e] === n ? world.edgeB[e] : world.edgeA[e]
      const d = (dist.get(n) as number) + world.edgeLen[e]
      if (d < (dist.get(m) ?? 1e9)) {
        dist.set(m, d)
        via.set(m, e)
        open.add(m)
      }
    }
  }
  const out: number[] = []
  for (let n = to; n !== from; ) {
    const e = via.get(n)
    if (e === undefined) break
    const forward = world.edgeB[e] === n
    const a = world.edgeStart[e]
    const b = world.edgeStart[e + 1] - 1
    if (forward) for (let p = b; p > a; p--) out.push(world.pts[p * 2 + 1], world.pts[p * 2])
    else for (let p = a; p < b; p++) out.push(world.pts[p * 2 + 1], world.pts[p * 2])
    n = forward ? world.edgeA[e] : world.edgeB[e]
  }
  return new Float32Array(out.reverse())
}
const path = drive(26, -300, 1131, -1552)
const samples: { x: number; z: number; h: number }[] = []
for (let i = 0; i + 3 < path.length; i += 2) {
  const dx = path[i + 2] - path[i]
  const dz = path[i + 3] - path[i + 1]
  const l = Math.hypot(dx, dz)
  for (let s = 0; s < l; s += 1)
    samples.push({
      x: path[i] + (dx * s) / l,
      z: path[i + 1] + (dz * s) / l,
      h: Math.atan2(dx, -dz)
    })
}
store.set({ route: path, waypoint: null })

const LINES = [
  { who: 'Veer', text: 'That van has one brake light and no shame.' },
  { who: 'Meera', text: 'Stay two cars back. He checks his mirror at every cow.' },
  { who: 'Kaka Bhanwar', text: 'If you scratch my auto, I scratch your name off the payroll.' }
]
const PLACES = [
  { area: 'Jagdish Chowk', street: 'City Palace Road' },
  { area: 'Clock Tower', street: 'Bada Bazar Road' },
  { area: 'Hathi Pol', street: 'Ashwini Road' }
]

let clock = 17 * 60 + 40
let walked = 40
let turn = samples[0].h
let last = performance.now()
/** Moves the mock by dt seconds. `at` picks a fixed moment for screenshots. */
function step(dt: number) {
  const s = store.state
  clock += dt * 0.5
  const speed = s.vehicle ? 46 + Math.sin(clock * 3) * 38 : 6
  walked = (walked + (speed / 3.6) * dt) % samples.length
  const p = samples[Math.floor(walked)]
  const d = Math.atan2(Math.sin(p.h - turn), Math.cos(p.h - turn))
  turn += d * Math.min(1, dt * 4)
  const phase = Math.floor(clock / 4) % 3
  const beat = Math.floor(clock)
  const next: Partial<GameState> = {
    clock,
    me: { x: p.x, z: p.z, heading: p.h },
    view: turn,
    fps: 1 / Math.max(dt, 0.001),
    health: 0.55 + Math.sin(clock * 0.9) * 0.42,
    armour: Math.max(0, 0.4 + Math.sin(clock * 0.6) * 0.5),
    stamina: 0.6 + Math.sin(clock * 2) * 0.4,
    wanted: phase + 1,
    evading: phase === 1,
    aiming: beat % 6 > 2,
    subtitle: LINES[phase],
    place: PLACES[phase],
    timer: Math.max(0, 40 - ((clock * 4) % 44)),
    counter: { label: 'Bells recovered', value: beat % 5, of: 5 }
  }
  if (s.vehicle && s.vehicle.altitude === undefined)
    next.vehicle = {
      name: 'Bajrang Auto Rickshaw',
      speed,
      gear: String(1 + Math.floor(speed / 22)),
      damage: (clock * 0.05) % 1,
      station: 'Radio Mewar 94.3'
    }
  else if (s.vehicle)
    next.vehicle = {
      ...s.vehicle,
      altitude: 1240 + Math.sin(clock) * 60,
      speed: 190 + Math.sin(clock) * 8
    }
  store.set(next)
}

const events = {
  hurt: () => store.set({ hurt: { id: ++hits, angle: Math.random() * 6.28 } }),
  hit: () => store.set({ hit: { id: ++hits, kill: hits % 3 === 0 } }),
  cash: () => store.set({ money: store.state.money + 500 }),
  spend: () => store.set({ money: store.state.money - 1200 }),
  prompt: () => store.set({ prompt: store.state.prompt ? '' : 'Press {F} to get in' }),
  notice: () =>
    store.set({
      notice: {
        id: ++notes,
        title: ['New Contact', 'Game Saved', 'Engine Failing'][notes % 3],
        text: [
          'Meera is now in your phone. Press {T} to call.',
          'Sleep well.',
          'Find a garage before it stops.'
        ][notes % 3],
        tone: (['info', 'good', 'bad'] as const)[notes % 3]
      }
    }),
  drive: () =>
    store.set({
      vehicle: store.state.vehicle
        ? null
        : {
            name: 'Bajrang Auto Rickshaw',
            speed: 40,
            gear: '2',
            damage: 0.3,
            station: 'Radio Mewar 94.3'
          }
    }),
  weapon: () => {
    const all = store.state.weapons
    store.set({
      weapon: all[(all.findIndex(w => w.id === store.state.weapon) + 1) % all.length].id
    })
  },
  still: () => {
    still = !still
  }
}
Object.assign(window, { store, show, events, step, cost, backdrop })

events.drive()
step(0.016)
let load = 0
function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  if (store.state.screen === 'loading') {
    load = (load + dt * 0.12) % 1
    store.set({
      loading: {
        label: load < 0.5 ? 'Painting the City Palace' : 'Filling Lake Pichola',
        done: load
      }
    })
  }
  if (!still) step(dt)
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
show(query.get('screen') ?? 'play')
createRoot(document.getElementById('root') as HTMLElement).render(<App />)

if (!query.has('bare')) {
  const Panel = () => (
    <div
      style={{
        position: 'fixed',
        top: 4,
        left: '32%',
        zIndex: 9,
        display: 'flex',
        flexWrap: 'wrap',
        gap: 3,
        width: '36%',
        opacity: 0.85,
        font: '11px sans-serif'
      }}
    >
      {[
        'loading',
        'title',
        'play',
        'foot',
        'fly',
        'begin',
        'wheel',
        'heroes',
        'pause',
        'map',
        'phone',
        'passed',
        'failed',
        'wasted',
        'busted'
      ].map(s => (
        <button
          key={s}
          type="button"
          tabIndex={-1}
          style={{ background: '#fff', color: '#000', padding: '1px 5px' }}
          onClick={() => show(s)}
        >
          {s}
        </button>
      ))}
      {Object.entries(events).map(([k, f]) => (
        <button
          key={k}
          type="button"
          tabIndex={-1}
          style={{ background: '#fd6', color: '#000', padding: '1px 5px' }}
          onClick={f}
        >
          {k}
        </button>
      ))}
      {Object.keys(BACKDROPS).map(k => (
        <button
          key={k}
          type="button"
          tabIndex={-1}
          style={{ background: '#9df', color: '#000', padding: '1px 5px' }}
          onClick={() => backdrop(k)}
        >
          {k}
        </button>
      ))}
    </div>
  )
  createRoot(document.getElementById('panel') as HTMLElement).render(<Panel />)
}
Object.assign(window, { ready: true })
