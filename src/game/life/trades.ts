import type { LookId } from '../../people'
import type { Npc } from '../npc'
import type { SceneKind } from './schedule'
import type { Stage } from './stage'

const some = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
const MEN: LookId[] = ['shirt_1', 'shirt_2', 'kurta_1', 'nehru']
const ELDERS: LookId[] = ['turban_1', 'turban_2']
const WOMEN: LookId[] = ['saree_1', 'salwar_1', 'ghagra_1', 'kurti_1']

/** Keeps someone in place, turned towards another person. */
const watch = (s: Stage, n: Npc, at: Npc) =>
  s.acts.set(n, dt => {
    n.halt(dt)
    n.face(at.pos.x, at.pos.z, dt)
  })
const still = (s: Stage, n: Npc) => s.acts.set(n, dt => n.halt(dt))

/** Calls next every few seconds, for things that people do in turns. */
function turns(s: Stage, from: number, to: number, next: () => void) {
  let at = 1 + Math.random() * 2
  return () => {
    if (s.t < at) return
    at = s.t + from + Math.random() * (to - from)
    next()
  }
}

/** Trades and rest at the side of the street: people who work, bargain, pray, and sit about. */
export const TRADES: Partial<Record<SceneKind, (s: Stage) => void>> = {
  // A customer and a seller over a crate: an offer, a head shake, a quarrel about the price, and the money.
  haggle: s => {
    s.put('crate', 0, 0)
    const seller = s.person(some(ELDERS), 0, -0.6, 0, 'villageMan')
    const buyer = s.person(some([...MEN, ...WOMEN]), 0.15, 0.75, Math.PI)
    watch(s, seller, buyer)
    watch(s, buyer, seller)
    let step = 0
    const go = turns(s, 5, 7, () => {
      if (!s.free(seller) || !s.free(buyer)) return
      const k = step++ % 5
      seller.person.stop()
      buyer.person.stop()
      if (k === 0) {
        seller.person.play('weigh', { loop: true })
        buyer.person.play('ponder', { loop: true })
      } else if (k === 1) {
        buyer.person.play('quarrel', { loop: true })
        seller.person.play('refuse')
      } else if (k === 2) {
        seller.person.play('quarrel', { loop: true })
        buyer.person.play('refuse')
      } else if (k === 3) {
        buyer.person.play('haggle')
        seller.person.play('listen', { loop: true })
      } else {
        seller.person.play('haggle')
        buyer.person.play('talk', { loop: true })
      }
    })
    s.tick = () => {
      go()
      return s.t > 150
    }
  },

  // A mechanic kneels at a motorbike, and its owner waits with a glass of tea.
  mechanic: s => {
    const p = s.at(0, 0.3)
    const { g } = s
    const y = g.surface(p.x, p.z)
    const v = g.fleet.spawn('commuter', p.x, y + 0.1, p.z, s.facing(Math.PI / 2), { mode: 'rest' })
    s.ends.push(() => {
      if (g.player.ridden !== v) g.traffic.leave(v)
    })
    const man = s.person('shirt_2', 0.25, 1, Math.PI)
    const owner = s.person(some(MEN), 1.5, 0.6, -1.2)
    still(s, man)
    man.person.play('fix', { loop: true })
    watch(s, owner, man)
    owner.person.play('chai', { loop: true })
    s.tick = () => s.t > 200 || g.player.ridden === v
  },

  // A tailor on a stool, a cobbler on the ground, or a carpenter at his bench.
  tailor: s => {
    const craft = some(['sew', 'sew', 'hammer', 'nail'] as const)
    const n = s.person(some(ELDERS), 0, -0.2, 0, 'oldMan')
    still(s, n)
    if (craft === 'nail') s.put('stool', 0, 0.28)
    if (craft !== 'sew') n.person.play(craft, { loop: true })
    else {
      s.put('stool', 0, -0.2)
      n.person.play('sit', { loop: true, fade: 0.01 })
      n.person.play('sew', { loop: true, upper: true })
    }
    s.tick = () => s.t > 240
  },

  // Friends who sit on the ground in the shade and talk.
  resters: s => {
    const list = [some(ELDERS), some(MEN), some(ELDERS)].map((look, i) => {
      const n = s.person(look, (i - 1) * 0.95, i === 1 ? -0.25 : 0.05, (1 - i) * 0.7)
      still(s, n)
      n.person.play((['sitKnees', 'squat', 'sitGround'] as const)[i], { loop: true })
      return n
    })
    const say = turns(s, 6, 11, () => {
      const n = some(list)
      if (s.free(n)) s.g.talk.react(n, some(['smalltalk', 'laugh', 'joke']))
    })
    s.tick = () => {
      say()
      return s.t > 220
    }
  },

  // A lamp by the wall and two people with joined hands.
  shrine: s => {
    s.put('lamp', 0, -0.45)
    for (const [i, look] of [some(WOMEN), some([...ELDERS, ...MEN])].entries()) {
      const n = s.person(look, i * 0.8 - 0.4, 0.35 + i * 0.15, Math.PI)
      still(s, n)
      n.person.play('pray', { loop: true })
    }
    s.tick = () => s.t > 70
  }
}
