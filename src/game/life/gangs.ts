import type { Game } from '../game'
import type { Npc } from '../npc'
import { fields, num } from '../save'
import type { Stage } from './stage'

interface Crew {
  id: string
  name: string
  /** Where they rule: x, z, and radius. */
  areas: [x: number, z: number, r: number][]
  /** Colour of the cloth round their heads. */
  cloth: 'clothRed' | 'clothBlue'
}

/** Two made-up crews that split the old town between them. */
export const CREWS: Crew[] = [
  {
    id: 'pol',
    name: 'Hathipol Boys',
    areas: [
      [400, -1130, 420],
      [210, -600, 260],
      [660, -1540, 380]
    ],
    cloth: 'clothRed'
  },
  {
    id: 'gate',
    name: 'Surajpole Company',
    areas: [
      [1280, -340, 420],
      [1600, 60, 420],
      [1020, -640, 260]
    ],
    cloth: 'clothBlue'
  }
]

/** The crew that rules a place, or null on neutral ground. The lake front belongs to nobody. */
export function crewAt(x: number, z: number): Crew | null {
  for (const c of CREWS) if (c.areas.some(([a, b, r]) => Math.hypot(x - a, z - b) < r)) return c
  return null
}

/** What each crew thinks of you. Beat one up and its friends remember, while the other crew warms to you. */
export class Gangs {
  /** From -3, a friend, to 5, an enemy on sight. */
  readonly grudge: Record<string, number> = { pol: 0, gate: 0 }
  private readonly counted = new WeakSet<Npc>()

  constructor(private readonly g: Game) {
    g.saves.add('gangs', {
      write: () => ({ ...this.grudge }),
      read: d => {
        const s = fields(d)
        for (const c of CREWS) this.grudge[c.id] = Math.max(-3, Math.min(5, num(s[c.id], 0)))
      }
    })
  }

  /** Runs a crew on its corner. */
  watch(s: Stage, crew: Crew, list: Npc[], dt: number) {
    const { g, grudge } = this
    const { player, talk, police, crowd } = g
    for (const n of list)
      if ((!n.alive || n.health < 25) && !this.counted.has(n)) {
        this.counted.add(n)
        grudge[crew.id] = Math.min(5, grudge[crew.id] + 1)
        for (const o of CREWS) if (o !== crew) grudge[o.id] = Math.max(-3, grudge[o.id] - 0.5)
        if (grudge[crew.id] === 3)
          g.notify(crew.name, 'They now attack you on sight in their streets.', 'bad')
      }
    const d = Math.hypot(player.pos.x - s.x, player.pos.z - s.z)
    const foe = grudge[crew.id] >= 3
    const hurt = list.some(n => n.mood === 'hunt' || (n.alive && n.health < 60))
    if (hurt || (foe && d < 13 && player.state === 'foot' && !g.safe)) {
      if (!hurt) talk.react(list[0], 'taunt', { main: true, loud: 1.6 })
      for (const n of list) if (s.free(n)) crowd.rile(n)
      return
    }
    // They do not like strangers who stand about on their corner.
    if (d > 4.5 || player.state !== 'foot' || police.stars || talk.talking) return
    this.near += dt
    if (this.near < 5) return
    this.near = -20
    talk.react(list[0], grudge[crew.id] < 0 ? 'kind' : 'smalltalk', { main: true, stop: 3 })
  }
  private near = 0
}
