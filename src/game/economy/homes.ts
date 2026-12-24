import { L } from '../../world/layers'
import type { Game } from '../game'
import { fields, num, texts } from '../save'
import { store } from '../store'
import { GARMENTS, garment, type Slot } from './catalog'
import type { Desk } from './counter'
import { type Built, before, buildFront, HOUSE_DEEP } from './front'
import { elapsed } from './hours'
import type { Economy } from './index'
import { HOMES, type Home } from './places'
import { buildRoom, ROOM, SPOTS } from './room'
import { garmentRow, posing } from './shops'

const NEAR = 130
const FAR = 170
/** How far above the street a room floats. Nobody sees it, because it exists only while you are inside. */
const UP = 70
/** Hours you must be awake before you can sleep again. */
const RESTED = 7

interface Front extends Built {
  home: Home
}

const FACES: Record<Home['style'], { door: number; window: number; over: number }> = {
  haveli: { door: L.HV_DOOR, window: L.HV_WIN_SHUT, over: L.HV_WIN },
  flat: { door: L.MD_DOOR, window: L.MD_WIN, over: L.MD_WIN_B },
  villa: { door: L.MD_DOOR, window: L.MD_WIN, over: L.MD_BALC },
  farm: { door: L.HV_DOOR, window: L.MD_WIN_B, over: L.MD_WIN }
}

const RACKS: [string, Slot[]][] = [
  ['Outfits', ['outfit']],
  ['Turbans', ['head']],
  ['Glasses', ['eyes']],
  ['Jewellery', ['neck', 'ears', 'brow']]
]

/** Homes you can buy: their fronts on the street, the room inside, sleep, clothes, and parking. */
export class Homes {
  readonly owned = new Set<string>()
  private readonly fronts = new Map<string, Front>()
  private room: ReturnType<typeof buildRoom> | null = null
  private inside: Home | null = null
  private at = 0
  /** Hours awake since you last slept. */
  awake = 12
  private hour = -1

  constructor(
    private readonly g: Game,
    private readonly e: Economy
  ) {}

  /** Where a save puts you: the doorstep while you are inside a room, else null. */
  get doorstep() {
    const h = this.inside
    return h && { x: h.x + h.dz * 0.8, z: h.z - h.dx * 0.8, heading: Math.atan2(h.dz, -h.dx) }
  }

  get indoors() {
    return !!this.inside
  }

  private door(h: Home) {
    const v = -h.depth + HOUSE_DEEP + 0.5
    return { x: h.x + h.dz * v, z: h.z - h.dx * v }
  }

  private here() {
    const p = this.g.player
    if (p.inVehicle || p.state !== 'foot' || this.inside) return null
    for (const f of this.fronts.values())
      if (before(f.home, p.pos) && Math.abs(p.pos.y - f.y) < 2) return f
    return null
  }

  /** Which home's yard a point is in. Vehicles left there are safe. */
  yardAt(x: number, z: number) {
    for (const h of HOMES) {
      if (!this.owned.has(h.id)) continue
      const u = (x - h.x) * h.dx + (z - h.z) * h.dz
      const v = (x - h.x) * h.dz - (z - h.z) * h.dx
      if (Math.abs(u) < h.half + 0.5 && v > -h.depth && v < 1.4) return h
    }
    return null
  }

  private spot() {
    const h = this.inside
    if (!h || !this.room) return null
    const { pos } = this.g.player
    const u = (pos.x - h.x) * h.dx + (pos.z - h.z) * h.dz
    const v = (pos.x - h.x) * h.dz - (pos.z - h.z) * h.dx
    let best: keyof typeof SPOTS | null = null
    let near = 1.35
    for (const k of Object.keys(SPOTS) as (keyof typeof SPOTS)[]) {
      const d = Math.hypot(SPOTS[k][0] - u, SPOTS[k][1] - v)
      if (d < near) {
        near = d
        best = k
      }
    }
    return best
  }

  prompt() {
    const s = this.spot()
    if (s)
      return {
        door: 'Press {E} to go outside',
        bed: 'Press {E} to sleep or save',
        wardrobe: 'Press {E} to change clothes',
        tv: 'Press {E} to change the channel'
      }[s]
    if (this.inside) return ''
    const f = this.here()
    if (!f) return ''
    if (!this.owned.has(f.home.id)) return `Press {E} to look at ${f.home.name}`
    return this.g.police.stars
      ? 'Lose the police before you go home'
      : `Press {E} to enter ${f.home.name}`
  }

  use() {
    const s = this.spot()
    if (s && this.inside) {
      if (s === 'door') void this.leave()
      else if (s === 'bed') this.e.counter.open(this.bed(this.inside))
      else if (s === 'wardrobe') this.e.counter.open(this.closet(this.inside))
      else this.room?.channel()
      return true
    }
    if (this.inside) return true
    const f = this.here()
    if (!f) return false
    if (!this.owned.has(f.home.id)) {
      this.e.counter.open(this.sale(f))
      if (f.home.style === 'haveli')
        this.g.talk.tell('stallKeeper', 'haveli', this.g.player.pos.clone())
    } else if (!this.g.police.stars) void this.enter(f.home)
    return true
  }

  /** Fades to black, runs the change, and fades back. */
  private async fade(run: () => void | Promise<void>) {
    const { g } = this
    g.player.frozen = true
    store.set({ dark: true })
    await new Promise(r => setTimeout(r, 380))
    await run()
    await new Promise(r => setTimeout(r, 160))
    store.set({ dark: false })
    g.player.frozen = false
  }

  private enter(h: Home) {
    const { g } = this
    return this.fade(() => {
      const y = g.surface(h.x, h.z) + UP
      const room = buildRoom(h, y, g.view.cityMaterial)
      this.room = room
      this.inside = h
      g.view.scene.add(room.group)
      g.physics.addStatic('room', room.solid)
      this.outside(false)
      const [u, v] = SPOTS.door
      const p = { x: h.x + h.dx * u + h.dz * (v - 0.5), z: h.z + h.dz * u - h.dx * (v - 0.5) }
      const heading = Math.atan2(-h.dz, h.dx)
      g.player.place(p.x, p.z, heading, y + 0.05)
      g.camera.snap({ ...g.player.focus, heading })
      g.sound.play('doorWoodOpen')
    })
  }

  private leave() {
    const h = this.inside
    if (!h) return
    const { g } = this
    return this.fade(() => {
      this.drop()
      const d = this.door(h)
      const heading = Math.atan2(h.dz, -h.dx)
      g.player.place(d.x, d.z, heading)
      g.camera.snap({ ...g.player.focus, heading })
      g.sound.play('doorWoodClose')
    })
  }

  /** The city rests while you are inside: nobody walks, drives, or gets drawn. */
  private outside(on: boolean) {
    const { view, crowd, traffic } = this.g
    crowd.enabled = traffic.enabled = on
    view.streamer.group.visible = view.trees.group.visible = view.rain.mesh.visible = on
    // One bulb under the ceiling lights the room.
    const { inside: h, room } = this
    view.indoors = on || !h || !room ? null : new Float32Array([h.x, room.y + ROOM.tall, h.z])
    view.lampsDirty = true
  }

  private drop() {
    if (!this.room) return
    this.outside(true)
    this.g.view.scene.remove(this.room.group)
    this.g.physics.removeStatic('room')
    this.room.dispose()
    this.room = null
    this.inside = null
  }

  private sale(f: Front): Desk {
    const { g, e } = this
    const h = f.home
    return {
      title: h.name,
      hindi: h.hindi,
      keeper: 'Broker Jain Sahab',
      face: 5,
      greeting: h.pitch,
      verb: 'Buy',
      shelves: () => [
        {
          name: 'For Sale',
          rows: [
            {
              id: 'buy',
              name: 'Buy This Home',
              note: `A bed, a wardrobe, a television, and parking for ${h.parking}. No rent, ever.`,
              price: h.price
            }
          ]
        }
      ],
      pick: () => {
        if (!e.charge(h.price, 'The broker'))
          return 'Bring the full amount. Banks do not lend to people like us.'
        this.owned.add(h.id)
        this.rebuild(f)
        e.changed()
        e.counter.close()
        e.feed.post('home', h.name)
        g.sound.play('missionPass')
        g.notify('Home Sweet Home', `${h.name} is yours. Walk up to the door to go in.`, 'good')
        return ''
      },
      frame: (shot, turn) => {
        const [fx, fz] = [h.dz, -h.dx]
        const a = turn * 0.4
        shot.fov = 48
        shot.eye.set(
          h.x + fx * 6 + h.dx * (a * 4 - 1.5),
          f.y + 2.6,
          h.z + fz * 6 + h.dz * (a * 4 - 1.5)
        )
        shot.look.set(
          h.x - fx * h.depth * 0.6 - fz * 2.4,
          f.y + 2.2,
          h.z - fz * h.depth * 0.6 + fx * 2.4
        )
      }
    }
  }

  /** Sleep moves the clock, heals you, and saves. */
  private bed(h: Home): Desk {
    const { g, e } = this
    const tired = this.awake >= RESTED
    const rows = [
      { id: '7', name: 'Sleep until Morning', note: 'Wake at 7:00 with full health.' },
      { id: '18', name: 'Sleep until Evening', note: 'Wake at 18:00, when the streets cool down.' },
      { id: '23', name: 'Sleep until Night', note: 'Wake at 23:00, when few people watch.' }
    ].map(r => ({
      ...r,
      note: tired
        ? r.note
        : `You slept not long ago. Come back in ${Math.ceil(RESTED - this.awake)} hours.`,
      price: 0,
      state: tired ? undefined : ('locked' as const)
    }))
    return {
      title: h.name,
      hindi: h.hindi,
      greeting: tired
        ? 'Your back hurts, and the bed knows it.'
        : 'You are wide awake. You can still save.',
      verb: 'Go',
      shelves: () => [
        {
          name: 'Bed',
          rows: [
            ...rows,
            {
              id: 'save',
              name: 'Save the Game',
              note: 'You start here when you load it.',
              price: 0
            }
          ]
        }
      ],
      pick: id => {
        if (id === 'save') {
          if (g.missions.active) return 'You can’t save in the middle of a mission.'
          g.save()
          g.notify('Game Saved', `You start at ${h.name} next time.`, 'good')
          return 'Saved. The city will wait.'
        }
        e.counter.close()
        void this.sleep(Number(id), h)
        return ''
      },
      frame: this.look('bed', 3.1, 1.5)
    }
  }

  private async sleep(to: number, h: Home) {
    const { g } = this
    await this.fade(async () => {
      const slept = (to - g.view.sky.hour + 24) % 24
      // Time runs in steps, so days, income, and parked vehicles all notice the night.
      const from = g.view.sky.hour
      for (let i = 1; i <= 6; i++) {
        g.view.sky.hour = (from + (slept * i) / 6) % 24
        this.e.pass()
      }
      this.awake = 0
      g.player.health = 100
      g.player.stamina = 1
      g.save()
      await new Promise(r => setTimeout(r, 900))
    })
    g.notify(
      'Good Morning'.replace('Morning', to < 12 ? 'Morning' : to < 20 ? 'Evening' : 'Night'),
      `You feel rested. The game is saved at ${h.name}.`,
      'good'
    )
  }

  /** Everything you own, to put on for free. */
  private closet(h: Home): Desk {
    const { g, e } = this
    const { hero, person } = g.player
    const { wardrobe, counter } = e
    const mine = (slots: Slot[]) =>
      GARMENTS.filter(
        x =>
          x.hero === hero &&
          slots.includes(x.slot) &&
          (x.colors ?? ['']).some((_, i) => wardrobe.owns(hero, x, i))
      )
    let slot: Slot = 'outfit'
    const racks = RACKS.filter(([, s]) => mine(s).length)
    return {
      title: 'Your Wardrobe',
      hindi: 'आपकी अलमारी',
      greeting: 'Everything you bought hangs here. Shops sell the rest.',
      verb: 'Wear',
      turns: true,
      shelves: () =>
        racks.map(([name, slots]) => ({
          name,
          rows: mine(slots).map(x => {
            const r = garmentRow(e, hero, x, counter.chosen(x.id))
            // Colours you never bought stay in the shop.
            return r.state
              ? r
              : { ...r, note: `${x.note} You don’t own this colour.`, price: null, state: 'locked' }
          })
        })),
      see: (id, color) => {
        const x = garment(hero, id)
        if (!x) return
        slot = x.slot
        wardrobe.dress(person, hero, { g: x, color })
      },
      pick: (id, color) => {
        const x = garment(hero, id)
        if (!x || !wardrobe.owns(hero, x, color)) return
        wardrobe.toggle(hero, x, color)
        wardrobe.dress(person, hero)
        e.changed()
        return 'Good. Now go and be seen.'
      },
      frame: posing(g, { dx: h.dz, dz: -h.dx }, () => slot, 2.9),
      close: () => wardrobe.dress(person, hero)
    }
  }

  private look(to: keyof typeof SPOTS, back: number, high: number): Desk['frame'] {
    return shot => {
      const h = this.inside
      if (!h || !this.room) return
      const [u, v] = SPOTS[to]
      const x = h.x + h.dx * u + h.dz * v
      const z = h.z + h.dz * u - h.dx * v
      shot.fov = 52
      const { y } = this.room
      shot.eye.set(
        h.x + h.dx * -u * 0.7 + h.dz * back * 0.8,
        y + high + 0.4,
        h.z + h.dz * -u * 0.7 - h.dx * back * 0.8
      )
      shot.look.set(x - h.dx * 1.1, y + 0.7, z - h.dz * 1.1)
    }
  }

  update(dt: number) {
    const { g } = this
    this.room?.update(dt, this.e)
    if (g.time < this.at) return
    this.at = g.time + 0.5
    const { pos } = g.player
    // Travel, arrest, and death take you out without using the door.
    // The corners lie further from the middle than the walls.
    if (
      this.inside &&
      Math.hypot(this.inside.x - pos.x, this.inside.z - pos.z) > ROOM.wide + ROOM.deep
    )
      this.drop()
    for (const f of this.fronts.values())
      if (Math.hypot(f.home.x - pos.x, f.home.z - pos.z) > FAR) this.lower(f)
    for (const h of HOMES)
      if (!this.fronts.has(h.id) && Math.hypot(h.x - pos.x, h.z - pos.z) < NEAR) {
        this.raise(h)
        return
      }
  }

  /** Keeps count of how long you have been awake. */
  pass() {
    const h = this.g.view.sky.hour
    if (this.hour >= 0) this.awake += elapsed(this.hour, h)
    this.hour = h
  }

  private rebuild(f: Front) {
    this.lower(f)
    this.raise(f.home)
  }

  private lower(f: Front) {
    this.g.view.scene.remove(f.group)
    this.g.physics.removeStatic(`home:${f.home.id}`)
    f.dispose()
    this.fronts.delete(f.home.id)
  }

  clear() {
    this.drop()
    for (const f of [...this.fronts.values()]) this.lower(f)
  }

  private raise(h: Home) {
    const { g } = this
    const owned = this.owned.has(h.id)
    const front = buildFront(
      {
        ...h,
        ...FACES[h.style],
        sign: owned ? h.name : 'For Sale',
        signHindi: owned ? h.hindi : 'बिकाऊ है',
        signPaint: owned ? '#26508a' : '#b02a2a'
      },
      (x, z) => g.ground.at(x, z),
      g.view.cityMaterial
    )
    g.view.scene.add(front.group)
    g.physics.addStatic(`home:${h.id}`, front.solid)
    this.fronts.set(h.id, { home: h, ...front })
  }

  *blips() {
    for (const h of HOMES)
      yield {
        id: h.id,
        x: h.x,
        z: h.z,
        kind: 'home' as const,
        label: this.owned.has(h.id) ? h.name : `${h.name}, for sale`
      }
  }

  write() {
    return { owned: [...this.owned], awake: Math.round(this.awake) }
  }

  read(data: unknown) {
    const d = fields(data)
    this.owned.clear()
    for (const h of HOMES) if (!h.price || texts(d.owned).includes(h.id)) this.owned.add(h.id)
    this.awake = num(d.awake, 12)
    this.hour = -1
  }
}
