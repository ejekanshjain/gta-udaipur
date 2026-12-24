import type { Script } from '../missions/script'
import type { Npc } from '../npc'
import { store, type WeaponId } from '../store'
import { fence } from './games/stage'
import type { Activity, Outcome } from './types'

const REACH = 34
const LOOKS = ['tshirt', 'shirt_1', 'shirt_2', 'shirt_3', 'enforcer']
/** What each wave brings: how many, and what they carry in turn. */
const PLAN: [count: number, arms: WeaponId[]][] = [
  [2, ['fists']],
  [3, ['fists', 'lathi']],
  [4, ['lathi', 'fists']],
  [4, ['lathi', 'bat']],
  [4, ['fists', 'pistol']],
  [5, ['lathi', 'bat', 'pistol']],
  [6, ['bat', 'pistol']],
  [6, ['pistol', 'lathi']],
  [6, ['pistol', 'pistol', 'smg']],
  [7, ['pistol', 'smg', 'bat']]
]

/** How many come in a wave and with what. Past the last row they keep coming, one more every second wave. */
export function squad(wave: number) {
  const [count, arms] = PLAN[Math.min(wave, PLAN.length) - 1]
  const n = Math.min(9, count + Math.max(0, Math.floor((wave - PLAN.length) / 2)))
  return Array.from({ length: n }, (_, i) => arms[i % arms.length])
}

/** Wave after wave until you fall or leave the field. */
export async function waves(
  m: Script,
  a: Activity,
  keep: (o: Outcome) => void,
  turn: number
): Promise<Outcome> {
  const { g } = m
  const p = g.player
  fence(m, a.x, a.z, REACH)
  g.police.enabled = false
  g.sound.tension(2)
  let beaten = 0
  let earned = 0
  let away = 0
  m.always(dt => {
    away = Math.hypot(p.pos.x - a.x, p.pos.z - a.z) > REACH + 14 ? away + dt : 0
    if (away > 0 && away - dt <= 0)
      g.notify('Stay and Fight', 'Go back to the field within 10s.', 'bad')
    if (away > 10) m.lose('You left the field.')
  })
  for (let wave = 1; ; wave++) {
    store.set({
      play: { big: { value: `${wave}`, small: 'Wave' }, rows: [['Beaten', `${beaten}`]] }
    })
    g.activities.banner(`Wave ${wave}`, wave % 5 ? '' : 'They brought friends', 'bad')
    g.sound.play('shout', { gain: 0.8 })
    await m.wait(1.6)
    const arms = squad(wave)
    const from = (wave * 2.1 + turn) % 6.28
    const list: Npc[] = []
    for (const [i, arm] of arms.entries()) {
      // They arrive from one side, spread out along the edge of the field.
      let [x, z] = [a.x, a.z]
      for (let k = 0; k < 8; k++) {
        const t = from + (i - arms.length / 2) * 0.17 + k * 0.4
        const r = 25 - (k % 3) * 4
        x = a.x + Math.sin(t) * r
        z = a.z + Math.cos(t) * r
        if (!g.solidAt(x, z, g.surface(x, z))) break
      }
      const n = m.enemy(
        LOOKS[(i + wave) % LOOKS.length],
        x,
        z,
        from + Math.PI,
        arm,
        45 + Math.min(60, wave * 5)
      )
      list.push(n)
    }
    await m.defeat(list, `Beat wave ${wave}`)
    beaten += list.length
    const pay = 40 * wave
    earned += pay
    g.pay(pay)
    keep({ score: wave, earned, lines: [['Beaten', `${beaten}`]] })
    g.activities.progress.add('beaten', list.length)
    // A breather, a cup of chai, and a few rounds.
    p.health = Math.min(100, p.health + 30)
    if (wave >= 4) {
      const gun = g.combat.current
      const ammo = g.combat.ammo[gun === 'fists' ? 'pistol' : gun]
      if (ammo.owned) ammo.spare += 18
      g.combat.publish()
    }
    g.activities.banner(`Wave ${wave} Beaten`, `+₹${pay}, and a glass of chai`, 'good')
    if (wave >= 20) return { score: wave, earned, lines: [['Beaten', `${beaten}`]] }
    await m.wait(3.5)
  }
}
