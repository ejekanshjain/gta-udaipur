import type { Game } from './game'
import { loadHints, storeHints } from './save'
import { store } from './store'

interface Hint {
  id: string
  text: string
  /** True while the hint makes sense. */
  when: (g: Game) => boolean
  /** Still useful while the police hunt you. The others wait for a calm moment. */
  hunted?: true
}

const drives = (g: Game) => g.player.inVehicle && g.player.seat === 0
const air = (g: Game) => drives(g) && g.player.vehicle?.spec.class === 'air'

/** Teaches one control at a time, the first time it matters. Order sets priority. */
const HINTS: Hint[] = [
  {
    id: 'police',
    hunted: true,
    text: 'Get out of sight of the police and stay hidden until the stars go out',
    when: g => g.police.stars > 0
  },
  {
    id: 'heli',
    hunted: true,
    text: 'Hold {Shift|RT} to climb and {Ctrl|LT} to descend. Use {W A S D} to fly around',
    when: g => air(g) && g.player.vehicle?.kind === 'heli'
  },
  {
    id: 'plane',
    hunted: true,
    text: 'Use {W S} for power. Past 100 km/h, hold {Shift|RT} to take off',
    when: g => air(g) && g.player.vehicle?.kind !== 'heli'
  },
  {
    id: 'digger',
    text: 'Hold {Shift} to raise the bucket and {Ctrl} to lower it. Drive up to a parked car and lift to tip it over',
    when: g => drives(g) && g.player.vehicle?.kind === 'digger'
  },
  {
    id: 'drive',
    hunted: true,
    text: 'Use {W S|RT} to drive, {A D|LS} to steer, and {Space|RB} for the handbrake',
    when: g => drives(g) && !air(g)
  },
  {
    id: 'ride',
    text: 'Use {W A S D} to ride and hold {Shift} to gallop. Horses and camels jump with {Space}',
    when: g => g.riding.riding
  },
  {
    id: 'whistle',
    text: 'Press {H} to call the last animal you rode',
    when: g => g.player.state === 'foot' && !!g.riding.friend
  },
  {
    id: 'walk',
    // A new game opens with your back to the first marker.
    text: 'Use {W A S D} to walk. Move {Mouse} to turn around: Kaka waits behind you',
    when: g => g.player.state === 'foot'
  },
  {
    id: 'run',
    text: 'Hold {Shift} to run. Keep holding to sprint',
    when: g => g.player.state === 'foot'
  },
  {
    id: 'aim',
    hunted: true,
    text: 'Hold {Right Mouse} to aim, then press {Left Mouse} to fire',
    when: g => g.player.state === 'foot' && g.combat.dangerous
  },
  {
    id: 'reload',
    hunted: true,
    text: 'Press {R} to reload, whether you stand, run, aim, or drive',
    when: g => g.combat.dangerous && g.player.state === 'foot' && (g.stats.shots ?? 0) > 3
  },
  {
    id: 'cover',
    hunted: true,
    text: 'Press {Q|RB} next to a wall to take cover. Aim to lean out, or fire without aiming',
    when: g => g.player.state === 'foot' && g.combat.dangerous && !!store.state.wanted
  },
  {
    id: 'block',
    hunted: true,
    text: 'Hold {Right Mouse|LT} to block. Press {Left Mouse|RT} as a blow comes to counter it',
    when: g => g.player.state === 'foot' && !g.combat.dangerous && g.combat.melee.threatened
  },
  {
    id: 'grab',
    text: 'Press {R|B} beside someone to grab them, then hit or throw them',
    when: g => g.player.state === 'foot' && !g.combat.dangerous && g.combat.melee.squared
  },
  {
    id: 'wheel',
    text: 'Hold {Tab|LB} for the weapon wheel, or scroll to change weapon',
    when: g => g.player.state === 'foot' && store.state.weapons.length > 2
  },
  {
    id: 'sneak',
    text: 'Press {Ctrl|L3} to sneak. Attack someone from behind for a silent takedown',
    when: g => g.combat.stealth.sneaking
  },
  {
    id: 'focus',
    text: 'Press {Z|L3 + R3} to slow the world for a few seconds while you drive',
    when: g => drives(g) && !air(g) && g.player.hero === 'veer' && g.player.speed > 15
  },
  {
    id: 'phone',
    text: 'Press {T} for your phone: bank, jobs, homes, and vehicles',
    when: g => !g.missions.active && g.missions.done.size > 0
  },
  {
    id: 'switch',
    text: 'Hold {X} to switch between Veer and Meera',
    when: g => !g.missions.active && g.missions.done.size > 1 && !g.police.stars
  },
  {
    id: 'map',
    text: 'Press {M} for the map. Click any place to get directions',
    when: g => !g.missions.active
  },
  {
    id: 'radio',
    text: 'Press {Q} to change the radio station and {V} to move the camera',
    when: g => drives(g) && !air(g)
  }
]

const SHOW = 7
const GAP = 5

/** Picks the hint to show under the picture. Each one appears once, then never again on this computer. */
export class Hints {
  private readonly seen = new Set(loadHints())
  private now: Hint | null = null
  private until = 4

  constructor(private readonly g: Game) {}

  /** The hint to show now, or an empty string. */
  text() {
    const { g } = this
    // Games and scenes that hold you in place bring their own hints.
    if (g.player.frozen || g.missions.speaking) return ''
    if (this.now && (g.time > this.until || !this.now.when(g))) {
      this.now = null
      this.until = g.time + GAP
    }
    if (!this.now && g.time > this.until && !g.player.frozen) {
      this.now =
        HINTS.find(h => !this.seen.has(h.id) && (h.hunted || !g.police.stars) && h.when(g)) ?? null
      if (this.now) {
        this.until = g.time + SHOW
        this.seen.add(this.now.id)
        storeHints([...this.seen])
      }
    }
    return this.now?.text ?? ''
  }
}
