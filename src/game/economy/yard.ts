import { SPECS, type Vehicle } from '../../vehicles'
import type { Game } from '../game'
import { VALUE } from './build'
import type { Desk } from './counter'
import { pretty } from './garage'
import type { Economy } from './index'
import type { Shop } from './places'

/** What the scrap dealer pays: a share of the value that falls with damage and with every vehicle you bring that day. */
export const scrapPrice = (value: number, health: number, soldToday: number, own: boolean) =>
  Math.round((value * (own ? 0.13 : 0.08) * (0.35 + 0.65 * health) * 0.75 ** soldToday) / 10) * 10

const LOOK =
  (shop: Shop, floor: number): Desk['frame'] =>
  (shot, turn) => {
    const [fx, fz] = [shop.dz, -shop.dx]
    const a = turn * 0.4
    shot.fov = 46
    shot.eye.set(
      shop.x + fx * 7 + fz * (2 + a * 4),
      floor + 2.1,
      shop.z + fz * 7 - fx * (2 + a * 4)
    )
    shot.look.set(shop.x - fx * 3 - fz * 2.2, floor + 1.2, shop.z - fz * 3 + fx * 2.2)
  }

/** The yard where the city keeps what it towed, and where insurers leave replacements. */
export function towDesk(g: Game, e: Economy, shop: Shop, floor: number): Desk {
  const { rides } = e
  const here = () => rides.list.filter(r => r.spot === 'yard')
  return {
    title: shop.name,
    hindi: shop.hindi,
    keeper: shop.keeperName,
    face: 4,
    greeting: here().length
      ? 'Fill the form, pay the fee, and do not argue.'
      : 'Nothing of yours is here. Yet.',
    verb: 'Collect',
    shelves: () => [
      {
        name: 'Your Vehicles',
        rows: here().length
          ? here().map(r => ({
              id: String(r.id),
              name: SPECS[r.kind].name,
              note: `${pretty(r.build.plate)}. ${r.insured ? 'Insured, so the fee is small.' : 'No insurance, so the full fee applies.'}`,
              price: rides.fee(r)
            }))
          : [
              {
                id: 'none',
                name: 'No Vehicles Here',
                note: 'Vehicles you own come here when you leave them on the street for a day and a half.',
                price: null,
                state: 'locked' as const
              }
            ]
      }
    ],
    pick: id => {
      const r = rides.list.find(q => String(q.id) === id)
      if (r?.spot !== 'yard') return
      if (!e.charge(rides.fee(r), shop.name)) return 'The fee is the fee.'
      rides.bring(r, shop.x - shop.dz * 2.8, shop.z + shop.dx * 2.8, Math.atan2(shop.dz, -shop.dx))
      e.changed()
      e.counter.close()
      g.notify('Vehicle Released', `Your ${SPECS[r.kind].name} is in the yard behind you.`, 'good')
      return ''
    },
    frame: LOOK(shop, floor)
  }
}

/** Kalu buys anything with wheels, stolen or not, and pays less for each one you bring that day. */
export function scrapDesk(
  g: Game,
  e: Economy,
  shop: Shop,
  v: Vehicle,
  floor: number
): Desk | string {
  const own = e.rides.of(v)
  const value = VALUE[v.kind]
  if (!value) return 'Not that one. I like my yard without police in it.'
  const price = () => scrapPrice(value, v.health, e.soldToday, !!own)
  let sure = !own
  return {
    title: shop.name,
    hindi: shop.hindi,
    keeper: shop.keeperName,
    face: 1,
    greeting: own
      ? 'With papers? For you, a proper price.'
      : 'I did not see where it came from. You did not say.',
    verb: 'Sell',
    shelves: () => [
      {
        name: 'His Offer',
        rows: [
          {
            id: 'sell',
            name: `Sell the ${v.spec.name}`,
            note: `Health ${Math.round(v.health * 100)}%.${e.soldToday ? ' He pays less for each one you bring today.' : ''}`,
            price: price(),
            gain: true
          }
        ]
      }
    ],
    pick: () => {
      if (!sure) {
        sure = true
        return 'This one is in your name. Say it once more and it is mine.'
      }
      const n = price()
      if (own) e.rides.remove(own)
      e.soldToday++
      e.counter.close()
      const { x, z } = g.player.pos
      g.player.place(x + shop.dz * 5, z - shop.dx * 5, Math.atan2(-shop.dz, shop.dx))
      g.traffic.loose.delete(v)
      g.fleet.remove(v)
      g.pay(n)
      e.changed()
      g.notify('Sold for Scrap', `Kalu paid you ₹${n}.`, 'good')
      return ''
    },
    frame: LOOK(shop, floor)
  }
}
