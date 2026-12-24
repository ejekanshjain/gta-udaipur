import type { Game } from '../game'
import { ATTACHMENTS, type Attachment, PAINTS, type Paint, spec, type WeaponId } from './data'

export const ARMOUR = 500
export const PART_PRICE: Record<Attachment, number> = {
  suppressor: 1800,
  sight: 1400,
  extended: 900
}
export const PAINT_PRICE: Record<Paint, number> = {
  plain: 0,
  gold: 5000,
  rani: 700,
  mewar: 1500,
  truck: 900
}

/** One thing bought over the counter. */
export type Order =
  | { buy: 'weapon'; id: WeaponId }
  | { buy: 'ammo'; id: WeaponId }
  | { buy: 'part'; id: WeaponId; part: Attachment }
  | { buy: 'paint'; id: WeaponId; paint: Paint }
  | { buy: 'armour' }

/** Rounds in one box, cut to what you can still carry. */
export const boxOf = (id: WeaponId, spare: number) => Math.min(spec(id).box, spec(id).most - spare)

/** Sells one thing. Every price and limit is checked here, whatever the screen shows. */
export function sell(g: Game, o: Order) {
  const { combat, player } = g
  const charge = (n: number) => {
    if (g.money < n) {
      g.sound.play('uiBack')
      return false
    }
    if (n) g.pay(-n)
    g.sound.play('cash')
    return true
  }
  if (o.buy === 'armour') {
    if (player.armour < 100 && charge(ARMOUR)) player.armour = 100
    return
  }
  const s = spec(o.id)
  const a = combat.ammo[o.id]
  if (o.buy === 'weapon') {
    if (a.owned || !s.price || g.missions.done.size < s.after || !charge(s.price)) return
    combat.give(o.id, s.clip + boxOf(o.id, 0))
    combat.select(o.id)
    g.sound.play('pickup')
    return
  }
  if (!a.owned) return
  if (o.buy === 'ammo') {
    const n = boxOf(o.id, a.spare)
    // A part box costs its share.
    if (n > 0 && charge(Math.ceil((s.ammo * n) / s.box))) combat.give(o.id, n)
  } else if (o.buy === 'part') {
    if (!ATTACHMENTS.includes(o.part) || !s.fits.includes(o.part) || a.fitted.includes(o.part))
      return
    if (charge(PART_PRICE[o.part])) combat.fit(o.id, [...a.fitted, o.part], a.paint)
  } else if (PAINTS.includes(o.paint) && a.paint !== o.paint && charge(PAINT_PRICE[o.paint]))
    combat.fit(o.id, a.fitted, o.paint)
}
