import * as THREE from 'three'
import type { Vehicle } from '../../vehicles/vehicle'
import type { Game } from '../game'
import type { Npc } from '../npc'
import type { CounterRow, HeroId } from '../store'
import { DISHES, dish, GARMENTS, type Garment, garment, type Slot } from './catalog'
import type { Desk } from './counter'
import { garageDesk } from './garage'
import type { Economy } from './index'
import { DRIVE_IN, SHOPS, type Shop } from './places'
import { buildShed, buildStall, sizeOf } from './stall'
import { scrapDesk, towDesk } from './yard'

const V = new THREE.Vector3()
/** Stalls appear and their keepers come to work inside this distance. */
const NEAR = 130
const FAR = 170

/** What each kind of shop has on its shelves. */
type Rack = 'clothes' | 'barber' | 'jeweller'
const RACKS: Record<Rack, [name: string, slots: Slot[]][]> = {
  clothes: [
    ['Outfits', ['outfit']],
    ['Sunglasses', ['eyes']]
  ],
  barber: [
    ['Turbans', ['head']],
    ['Hair', ['hair']],
    ['Moustache and Beard', ['face']],
    ['Colour', ['dye']]
  ],
  jeweller: [
    ['Ears and Hair', ['ears', 'brow']],
    ['Neck', ['neck']],
    ['Mehndi', ['hands']]
  ]
}
/** Slots that need the camera close to the face. */
const FACE = new Set<Slot>(['head', 'eyes', 'neck', 'ears', 'brow', 'hair', 'face', 'dye'])

/** Which painted portrait suits each keeper. */
const FACES: Record<string, number> = {
  saree_1: 3,
  saree_2: 3,
  salwar_1: 6,
  turban_1: 0,
  turban_2: 5,
  kurta_2: 2,
  nehru: 5
}

const SAY = {
  poor: [
    'That will not cover it, hukum.',
    'Come back with the full amount.',
    'I have children to feed, bhai.'
  ],
  sold: [
    'Very fine choice.',
    'It suits you, hukum.',
    'Wear it in good health.',
    'Your mother will be proud.'
  ],
  worn: ['Looks good on you.', 'There. Look in the mirror.', 'Yes. That one.'],
  off: ['Back to simple. Also good.', 'As you like.'],
  food: [
    'Eat while it is hot.',
    'More chutney?',
    'Finish it. I am watching.',
    'Made with my own hands.'
  ],
  full: ['You are full. Even I can see that.']
}
const say = (k: keyof typeof SAY) => SAY[k][Math.floor(Math.random() * SAY[k].length)]

interface Open {
  shop: Shop
  stall: ReturnType<typeof buildStall>
  y: number
  keeper: Npc | null
  greeted: boolean
  /** Game time when a keeper who ran away dares to come back. */
  shutUntil: number
}

/** Turns the hero to face the street, where the camera stands. */
export function posing(
  g: Game,
  to: { dx: number; dz: number },
  slot: () => Slot,
  far = 3.5
): Desk['frame'] {
  const { player } = g
  const base = Math.atan2(to.dz, -to.dx)
  return (shot, turn) => {
    player.heading = base + turn
    const s = slot()
    const near = FACE.has(s)
    const hands = s === 'hands'
    const h = player.person.eyeHeight
    const dist = near ? 1.05 : hands ? 1.45 : far
    const up = near ? h - (s === 'neck' ? 0.22 : s === 'head' ? -0.03 : 0.02) : hands ? 1.28 : 0.94
    // The panel covers the left third, so the hero stands right of the middle.
    const side = near ? 0.24 : hands ? 0.34 : 0.85
    const [fx, fz] = [to.dz, -to.dx]
    const p = player.pos
    shot.fov = near ? 34 : 36
    shot.eye.set(
      p.x + fx * dist + fz * side * 0.2,
      p.y + up + (near ? 0.03 : 0.35),
      p.z + fz * dist - fx * side * 0.2
    )
    shot.look.set(p.x - fz * side, p.y + up, p.z + fx * side)
  }
}

/** The stalls near you, the people behind them, and what happens when you step up to one. */
export class Shops {
  private readonly open = new Map<string, Open>()
  private at = 0

  constructor(
    private readonly g: Game,
    private readonly e: Economy
  ) {}

  /** The shop whose counter you stand at. */
  here() {
    const p = this.g.player
    if (!p.inVehicle && p.state !== 'foot') return null
    for (const o of this.open.values()) {
      const drive = DRIVE_IN.has(o.shop.kind)
      if (p.inVehicle && !drive) continue
      const { half, depth } = sizeOf(o.shop.kind)
      const dx = p.pos.x - o.shop.x
      const dz = p.pos.z - o.shop.z
      const u = dx * o.shop.dx + dz * o.shop.dz
      const v = dx * o.shop.dz - dz * o.shop.dx
      if (
        Math.abs(u) < half &&
        v > (drive ? -depth : -0.4) &&
        v < (p.inVehicle ? 3.5 : 2.2) &&
        Math.abs(p.pos.y - o.y) < 2
      )
        return o
    }
    return null
  }

  /** Shops with their stall up inside some metres. */
  *near(range: number) {
    const p = this.g.player.pos
    for (const { shop } of this.open.values())
      if (Math.hypot(shop.x - p.x, shop.z - p.z) < range) yield shop
  }

  /** A man behind a counter says his line. The women keep their own voices. */
  private word(o: Open, situation: string) {
    if (o.keeper && this.g.people.info(o.shop.keeper).sex === 'm')
      this.g.talk.tell('stallKeeper', situation, o.keeper.pos)
  }

  private closed(o: Open) {
    const h = this.g.view.sky.hour
    return (
      !o.keeper?.alive || o.keeper.mood !== 'calm' || h < o.shop.hours[0] || h >= o.shop.hours[1]
    )
  }

  /** Points a driver who rolls past to a shed they can drive into. */
  private passing() {
    const p = this.g.player
    if (!p.inVehicle || !p.vehicle || Math.abs(p.vehicle.speed) > 9 || this.g.missions.active)
      return ''
    for (const { shop, y } of this.open.values()) {
      if (!DRIVE_IN.has(shop.kind) || Math.abs(p.pos.y - y) > 3) continue
      if (Math.hypot(shop.x - p.pos.x, shop.z - p.pos.z) > 20) continue
      const why = {
        garage: 'work on this vehicle',
        scrap: 'sell this vehicle',
        tow: 'collect a towed one'
      }
      return `Drive into ${shop.name} to ${why[shop.kind as keyof typeof why]}`
    }
    return ''
  }

  prompt() {
    const o = this.here()
    if (!o) return this.passing()
    if (o.shop.kind === 'garage') {
      if (this.closed(o)) return `Nobody is working at ${o.shop.name}`
      if (!this.g.player.inVehicle) return 'Drive a vehicle in and they will work on it'
      if (this.g.police.stars && this.g.police.watching)
        return 'Lose the police first. They can see you'
      return `Press {E} to work on your ${this.g.player.vehicle?.spec.name}`
    }
    if (this.g.police.stars && this.g.police.watching)
      return `${o.shop.keeperName} won’t serve you while police can see you`
    const h = this.g.view.sky.hour
    if (h < o.shop.hours[0] || h >= o.shop.hours[1])
      return `${o.shop.name} opens at ${o.shop.hours[0]}:00`
    if (this.e.street.robbed(o.shop.id)) return `${o.shop.name} was robbed. It opens again tomorrow`
    if (this.closed(o)) return `Nobody is serving at ${o.shop.name}`
    if (o.shop.kind === 'tow') return 'Press {E} to collect a towed vehicle'
    if (o.shop.kind === 'scrap')
      return this.g.player.inVehicle
        ? `Press {E} to sell this ${this.g.player.vehicle?.spec.name}`
        : 'Kalu buys vehicles, no questions. Drive one in'
    return `Press {E} to ${o.shop.kind === 'food' ? 'eat at' : 'shop at'} ${o.shop.name}`
  }

  use() {
    const o = this.here()
    if (!o) return false
    const { g, e } = this
    const { kind } = o.shop
    const v = g.player.inVehicle ? g.player.vehicle : null
    if (this.closed(o) || e.street.robbed(o.shop.id) || (g.police.stars && g.police.watching))
      return true
    if ((kind === 'garage' || kind === 'scrap') && !v) return true
    const desk =
      kind === 'garage' && v
        ? garageDesk(g, e, o.shop, v, o.y)
        : kind === 'scrap' && v
          ? scrapDesk(g, e, o.shop, v, o.y)
          : kind === 'tow'
            ? towDesk(g, e, o.shop, o.y)
            : kind === 'food'
              ? this.kitchen(o)
              : this.rack(o)
    if (typeof desk === 'string') {
      g.notify(o.shop.keeperName, desk)
      return true
    }
    if (desk) {
      this.e.counter.open(desk)
      if (kind === 'clothes') this.word(o, 'cloth')
      if (kind === 'garage' && v && v.health < 0.9) this.word(o, 'garage')
    } else {
      this.react(o, false)
      this.g.notify(o.shop.keeperName, GREET[kind as Rack][this.g.player.hero])
    }
    return true
  }

  /** Raises stalls as you come near and takes them down when you leave. At most one is built per check. */
  update(dt: number) {
    const { g } = this
    const { pos } = g.player
    for (const o of this.open.values()) this.serve(o, dt)
    if (g.time < this.at) return
    this.at = g.time + 0.4
    for (const o of this.open.values())
      if (Math.hypot(o.shop.x - pos.x, o.shop.z - pos.z) > FAR) this.shut(o)
    for (const shop of SHOPS)
      if (!this.open.has(shop.id) && Math.hypot(shop.x - pos.x, shop.z - pos.z) < NEAR) {
        this.raise(shop)
        return
      }
  }

  private raise(shop: Shop) {
    const { g } = this
    let y = g.ground.at(shop.x, shop.z)
    const { half, depth } = sizeOf(shop.kind)
    for (const u of [-half, half])
      for (const v of [0, -depth])
        y = Math.max(
          y,
          g.ground.at(shop.x + shop.dx * u + shop.dz * v, shop.z + shop.dz * u - shop.dx * v)
        )
    const city = g.view.cityMaterial
    const stall = DRIVE_IN.has(shop.kind)
      ? buildShed(shop, y, (x, z) => g.ground.at(x, z), city)
      : buildStall(shop, y, city)
    g.view.scene.add(stall.group)
    g.physics.addStatic(`shop:${shop.id}`, stall.solid)
    this.open.set(shop.id, { shop, stall, y, keeper: null, greeted: false, shutUntil: 0 })
  }

  private shut(o: Open) {
    this.g.view.scene.remove(o.stall.group)
    this.g.physics.removeStatic(`shop:${o.shop.id}`)
    o.stall.dispose()
    if (o.keeper) this.g.crowd.drop(o.keeper)
    this.open.delete(o.shop.id)
  }

  /** Takes every stall down before the world around the hero changes. */
  clear() {
    for (const o of [...this.open.values()]) this.shut(o)
  }

  /** The keeper of a stall that you crash into gives you an earful, and the street hears it. */
  struck(v: Vehicle) {
    for (const { shop, keeper } of this.open.values()) {
      if (!keeper?.alive || keeper.mood !== 'calm') continue
      const d = Math.hypot(shop.x - v.position.x, shop.z - v.position.z)
      if (d < sizeOf(shop.kind).half + v.spec.size.z / 2 + 1.5)
        this.g.traffic.reckless.tell('bump', 0.8, keeper)
    }
  }

  private serve(o: Open, dt: number) {
    const { g } = this
    const { shop } = o
    const h = g.view.sky.hour
    const working = h >= shop.hours[0] && h < shop.hours[1]
    if (o.keeper?.gone) o.keeper = null
    const d = Math.hypot(shop.x - g.player.pos.x, shop.z - g.player.pos.z)
    if (!o.keeper) {
      if (!working || g.time < o.shutUntil || d > 70 || this.e.street.robbed(shop.id)) return
      const [u, v] = sizeOf(shop.kind).keeper
      const x = shop.x + shop.dx * u + shop.dz * v
      const z = shop.z + shop.dz * u - shop.dx * v
      const n = g.crowd.spawnNpc(shop.keeper, x, z, Math.atan2(shop.dz, -shop.dx))
      n.pos.y = o.y + 0.08
      n.keep = true
      n.person.play('work', { loop: true, upper: true, rate: 0.6 })
      o.keeper = n
      return
    }
    const n = o.keeper
    if (!n.alive || n.mood !== 'calm') {
      // Whoever scared them has to leave before they open again.
      n.keep = false
      o.shutUntil = g.time + 240
      return
    }
    if (!working && d > 30) {
      g.crowd.drop(n)
      o.keeper = null
      return
    }
    if (!DRIVE_IN.has(shop.kind) && d < 9 && this.e.street.threaten(shop, n)) return
    // The floor of the stall sits above the pavement that the crowd walks on.
    n.pos.y = o.y + (DRIVE_IN.has(shop.kind) ? 0 : 0.08)
    n.turn(Math.atan2(shop.dz, -shop.dx), dt, 4)
    if (d < 5 && !o.greeted) {
      o.greeted = true
      n.person.stop('work')
      n.person.feel('happy')
      n.person.play('namaste')
    } else if (d > 12 && o.greeted) {
      o.greeted = false
      n.person.play('work', { loop: true, upper: true, rate: 0.6 })
    }
    if (d < 6) n.person.lookAt(V.copy(g.player.pos).setY(g.player.pos.y + 1.55))
  }

  private react(o: Open, ok: boolean) {
    const p = o.keeper?.person
    if (!p) return
    p.feel(ok ? 'happy' : 'worried')
    p.play(ok ? 'talk' : 'shrug', { loop: false, upper: true })
  }

  /** Clothes, turbans, jewellery, and haircuts: what you look at goes on at once, and you pay to keep it. */
  private rack(o: Open): Desk | null {
    const { g, e } = this
    const hero = g.player.hero
    const { wardrobe, counter } = e
    const { kind } = o.shop
    const racks = RACKS[kind as Rack]
      .map(([name, slots]) => ({
        name,
        list: GARMENTS.filter(x => x.hero === hero && slots.includes(x.slot))
      }))
      .filter(r => r.list.length)
    // Some counters have nothing for this hero.
    if (!racks.length) return null
    let slot: Slot = racks[0].list[0].slot
    return {
      title: o.shop.name,
      hindi: o.shop.hindi,
      keeper: o.shop.keeperName,
      face: FACES[o.shop.keeper],
      greeting: GREET[kind as Rack][hero],
      verb: 'Buy',
      turns: true,
      shelves: () =>
        racks.map(r => ({
          name: r.name,
          rows: r.list.map(x => garmentRow(e, hero, x, counter.chosen(x.id)))
        })),
      see: (id, color) => {
        const x = garment(hero, id)
        if (!x) return
        slot = x.slot
        wardrobe.dress(g.player.person, hero, { g: x, color })
        // Raised palms show the henna.
        if (slot === 'hands') g.player.person.play('handsUp', { loop: true, upper: true })
        else g.player.person.stop('handsUp')
      },
      pick: (id, color) => {
        const x = garment(hero, id)
        if (!x) return
        slot = x.slot
        const price = wardrobe.price(hero, x, color)
        if (!wardrobe.owns(hero, x, color)) {
          if (!e.charge(price, o.shop.name)) {
            this.react(o, false)
            return say('poor')
          }
          wardrobe.add(hero, x, color)
          this.react(o, true)
          if (kind === 'clothes') this.word(o, 'cloth')
        }
        const was = wardrobe.worn(hero, x.slot)
        wardrobe.toggle(hero, x, color)
        wardrobe.dress(g.player.person, hero)
        const now = wardrobe.worn(hero, x.slot)
        e.changed()
        return now?.id !== x.id && was?.id === x.id ? say('off') : price ? say('sold') : say('worn')
      },
      frame: posing(g, o.shop, () => slot),
      close: () => {
        g.player.person.stop('handsUp')
        wardrobe.dress(g.player.person, hero)
      }
    }
  }

  /** Food you eat on the spot. */
  private kitchen(o: Open): Desk {
    const { g, e } = this
    const menu = o.shop.menu ?? []
    return {
      title: o.shop.name,
      hindi: o.shop.hindi,
      keeper: o.shop.keeperName,
      face: FACES[o.shop.keeper],
      greeting: `${dish(menu[0])?.name}, fresh this minute. Sit, sit.`,
      verb: 'Eat',
      shelves: () => [
        {
          name: 'Menu',
          rows: DISHES.filter(d => menu.includes(d.id)).map(d => ({
            id: d.id,
            name: d.name,
            note: `${d.note} Restores ${d.heal}% health${d.energy ? ` and keeps you fresh for ${d.energy} min` : ''}.`,
            price: d.price
          }))
        }
      ],
      pick: id => {
        const d = dish(id)
        if (!d) return
        if (g.player.health >= 100 && !d.energy) return say('full')
        if (!e.charge(d.price, o.shop.name)) {
          this.react(o, false)
          return say('poor')
        }
        this.react(o, true)
        this.word(o, d.id)
        e.meals.eat(d)
        return say('food')
      },
      frame: posing(g, o.shop, () => 'outfit'),
      close: () => e.meals.stop()
    }
  }

  *blips() {
    for (const s of SHOPS)
      yield {
        id: s.id,
        x: s.x,
        z: s.z,
        kind: DRIVE_IN.has(s.kind)
          ? ('garage' as const)
          : s.kind === 'food'
            ? ('food' as const)
            : s.kind === 'clothes'
              ? ('clothes' as const)
              : ('barber' as const),
        label: s.name
      }
  }
}

const GREET: Record<Rack, Record<HeroId, string>> = {
  clothes: {
    veer: 'Padharo sa! That shirt has seen some accidents. Let me help.',
    meera: 'Padharo sa! New leheriya came from the dyers this morning.'
  },
  barber: {
    veer: 'Sit, hukum. A man without a turban is a house without a roof.',
    meera: 'No turban for you, beti? Then sit for some tea at least.'
  },
  jeweller: {
    veer: 'For you, or for someone you will not name?',
    meera: 'Hands first. Then we talk about gold.'
  }
}

/** A garment as a counter row. Its price follows the colour you look at. */
export function garmentRow(e: Economy, hero: HeroId, x: Garment, chosen?: number): CounterRow {
  const now = e.wardrobe.worn(hero, x.slot)
  const color = chosen ?? (now?.id === x.id ? now.color : 0)
  const owned = e.wardrobe.owns(hero, x, color)
  return {
    id: x.id,
    name: x.name,
    note: x.note,
    price: owned ? 0 : e.wardrobe.price(hero, x, color),
    state: now?.id === x.id && now.color === color ? 'on' : owned ? 'owned' : undefined,
    swatches: x.colors,
    swatch: color
  }
}
