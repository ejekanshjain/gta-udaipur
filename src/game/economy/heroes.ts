import * as THREE from 'three'
import type { Action } from '../../people'
import type { VehicleKind } from '../../vehicles'
import type { Game } from '../game'
import { fields, num } from '../save'
import { type HeroId, store } from '../store'
import type { Economy } from './index'

/** Seconds of the ability with a full meter, and seconds to fill it by waiting. */
const LASTS = 9
const FILLS = 100
/** How far Meera's eye reaches, and how many people it can mark. */
const SIGHT = 75
const MARKS = 12

interface Scene {
  x: number
  z: number
  heading: number
  /** Hours of the day when they might be here. */
  from: number
  to: number
  action?: Action
  /** What they sit in when you drop in. */
  vehicle?: VehicleKind
  line: string
}

/** What each hero does while you play the other one. */
const LIVES: Record<HeroId, readonly Scene[]> = {
  veer: [
    {
      x: 447,
      z: -1034,
      heading: 0.4,
      from: 8,
      to: 19,
      action: 'work',
      line: 'This carburettor has more moods than my aunt.'
    },
    {
      x: -105.5,
      z: -259.6,
      heading: 2.9,
      from: 6,
      to: 12,
      action: 'eat',
      line: 'First chai. Then the world.'
    },
    {
      x: 1690,
      z: 60,
      heading: 0.6,
      from: 7,
      to: 23,
      vehicle: 'auto',
      line: 'Meter? Bhaiya, the meter is a decoration.'
    },
    {
      x: 77,
      z: -345,
      heading: 1.2,
      from: 17,
      to: 24,
      action: 'laugh',
      line: 'And then the cow sat on the bonnet. I swear!'
    },
    {
      x: 646,
      z: -1531,
      heading: 0,
      from: 10,
      to: 24,
      action: 'argue',
      line: 'I said tomorrow. I did not say which tomorrow.'
    },
    {
      x: -531,
      z: -2341,
      heading: 1.6,
      from: 5,
      to: 9,
      vehicle: 'bullet',
      line: 'Empty road, full tank. God is kind today.'
    },
    {
      x: 1594,
      z: 987,
      heading: 3,
      from: 0,
      to: 24,
      action: 'phone',
      line: 'No, Kaka, I am NOT at the station. What train sound?'
    }
  ],
  meera: [
    {
      x: -122,
      z: -416,
      heading: -1.45,
      from: 5,
      to: 19,
      action: 'text',
      line: 'Six boats out, five back. Somebody is buying me diesel.'
    },
    {
      x: -640,
      z: 420,
      heading: 1.2,
      from: 7,
      to: 19,
      vehicle: 'speedBoat',
      line: 'Quiet water. It never stays that way with me on it.'
    },
    {
      x: -361,
      z: -147,
      heading: 1.3,
      from: 16,
      to: 22,
      action: 'photo',
      line: 'The palace at this hour. Even thieves should stop and look.'
    },
    {
      x: 224,
      z: -2905,
      heading: 0,
      from: 9,
      to: 18,
      action: 'phone',
      line: 'Yes, I can copy the painting. No, you can’t call it a copy.'
    },
    {
      x: 234,
      z: -563,
      heading: 1.4,
      from: 10,
      to: 21,
      action: 'talk',
      line: 'Seth Ji, silver was cheaper before you saw me walk in.'
    },
    {
      x: 60,
      z: 860,
      heading: 2,
      from: 18,
      to: 24,
      action: 'dance',
      line: 'You did not see that. Nobody saw that.'
    },
    {
      x: 760,
      z: -2700,
      heading: 1,
      from: 0,
      to: 24,
      vehicle: 'scooter',
      line: 'Four circles around the fountain. Still nobody following.'
    }
  ]
}

const EYE = new THREE.Vector3()

/** The two heroes: their lives when you are not watching, the flight between them, and one ability each. */
export class Heroes {
  /** How full the ability meter is, from 0 to 1. */
  charge = 1
  active = false
  private flying = false
  private readonly marks = new Map<object, () => void>()
  private markAt = 0
  /** Where you left each hero, and the hour counted from the first day. */
  private readonly left: Partial<
    Record<HeroId, { x: number; z: number; heading: number; at: number }>
  > = {}
  private shot = { eye: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50 }

  constructor(
    private readonly g: Game,
    private readonly e: Economy
  ) {}

  private get now() {
    return this.e.day * 24 + this.g.view.sky.hour
  }

  /** World speed asked for by an ability, where 1 is normal. */
  get tempo() {
    if (!this.active) return 1
    return this.g.player.hero === 'veer' ? 0.38 : 0.55
  }

  /** Smaller while Meera looks closely, which steadies her hands. */
  get steady() {
    return this.active && this.g.player.hero === 'meera' ? 0.35 : 1
  }

  /** Turns the ability on or off. */
  toggle() {
    const { g } = this
    if (this.active) return this.stop()
    const { player } = g
    if (this.charge < 0.12) {
      g.notify('Not Ready', 'Your focus is still coming back.', 'info')
      return
    }
    if (player.hero === 'veer' && !(player.inVehicle && player.vehicle?.spec.class !== 'air')) {
      g.notify('Mechanic’s Focus', 'Veer slows the world when he is driving.', 'info')
      return
    }
    this.active = true
    g.sound.play('whoosh', { rate: 0.5 })
    this.show()
  }

  private stop() {
    if (!this.active) return
    this.active = false
    for (const off of this.marks.values()) off()
    this.marks.clear()
    this.g.sound.play('whoosh', { rate: 0.8 })
    this.show()
  }

  /** Fills the meter for doing what the hero is good at. */
  earn(share: number) {
    this.charge = Math.min(1, this.charge + share)
  }

  private shown = -1
  private show() {
    const n = Math.round(this.charge * 60) / 60 + (this.active ? 10 : 0)
    if (n === this.shown) return
    this.shown = n
    store.set({ special: { charge: Math.round(this.charge * 60) / 60, on: this.active } })
  }

  /** real is the time that passed for you, not for the slowed world. */
  update(real: number) {
    const { g } = this
    const { player } = g
    if (this.active) {
      this.charge -= real / LASTS
      if (
        this.charge <= 0 ||
        player.state === 'dead' ||
        (player.hero === 'veer' && !player.inVehicle)
      )
        this.stop()
      this.charge = Math.max(0, this.charge)
      if (this.active && player.hero === 'meera') this.look()
    } else {
      this.charge = Math.min(1, this.charge + real / FILLS)
      // Speed is what clears Veer's head.
      if (player.hero === 'veer' && player.inVehicle && player.speed > 16) this.earn(real / 45)
    }
    this.show()
  }

  /** Marks everyone who could hurt you, and tourists with full wallets. */
  private look() {
    const { g } = this
    if (g.time < this.markAt) return
    this.markAt = g.time + 0.25
    for (const n of g.crowd.all) {
      const bad = n.team === 'police' || n.team === 'gang' || n.mood === 'hunt'
      const rich = n.team === 'civilian' && n.look.startsWith('tourist')
      const near = n.alive && !n.gone && n.pos.distanceTo(g.player.pos) < SIGHT
      const off = this.marks.get(n)
      if (off && !(near && (bad || rich))) {
        off()
        this.marks.delete(n)
      } else if (!off && near && (bad || rich) && this.marks.size < MARKS)
        this.marks.set(
          n,
          g.markers.follow(n.pos, bad ? 'enemy' : 'objective', bad ? 'Danger' : 'Full Wallet', true)
        )
    }
  }

  private scene(hero: HeroId): Scene | null {
    const was = this.left[hero]
    // Someone you left minutes ago is still where you left them.
    if (was && this.now - was.at < 1.5) return { ...was, from: 0, to: 24, line: '' }
    const h = this.g.view.sky.hour
    const list = LIVES[hero].filter(s => h >= s.from && h < s.to)
    const pick = list[Math.floor(Math.random() * list.length)]
    return pick ? { ...pick } : null
  }

  /** Rises above the city, crosses it, and drops to the other hero in the middle of whatever they are doing. */
  async fly(hero: HeroId) {
    const { g } = this
    const { player } = g
    if (this.flying || hero === player.hero || g.missions.active) return
    if (g.police.stars) {
      g.notify('Not Now', 'Lose the police before you switch.', 'bad')
      return
    }
    if (player.state !== 'foot' && player.state !== 'driving') return
    this.stop()
    this.flying = true
    const to = this.scene(hero)
    const from = { x: player.pos.x, z: player.pos.z, heading: player.heading, at: this.now }
    this.left[player.hero] = from
    g.input.release()
    g.input.clear()
    g.input.active = false
    player.frozen = true
    store.set({ screen: 'switch', switching: { to: hero, step: 0 } })
    const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
    // Three jumps up, like stepping onto higher and higher roofs.
    let y = g.surface(from.x, from.z)
    for (const [i, high] of [28, 130, 620].entries()) {
      this.hang(from.x, y, from.z, high)
      g.sound.play('whoosh', { rate: 0.55 - i * 0.08 })
      store.set({ switching: { to: hero, step: i + 1 } })
      await wait(620)
    }
    const at = to ?? { ...from, line: '', from: 0, to: 24 }
    // The camera crosses the city while the streets below the other hero load.
    let landed = false
    const loading = g.travel(at.x, at.z, at.heading, 'switch').then(() => {
      landed = true
    })
    const t0 = performance.now()
    const far = Math.hypot(at.x - from.x, at.z - from.z)
    const glide = Math.min(2600, 900 + far * 0.35)
    while (true) {
      const k = Math.min(1, (performance.now() - t0) / glide)
      const s = k * k * (3 - 2 * k)
      this.hang(from.x + (at.x - from.x) * s, y, from.z + (at.z - from.z) * s, 620, true)
      if (k >= 1 && landed) break
      await new Promise(r => requestAnimationFrame(r))
    }
    await loading
    player.switchTo(hero)
    store.set({ hero })
    this.arrive(at as Scene)
    y = g.surface(player.pos.x, player.pos.z)
    for (const [i, high] of [130, 28].entries()) {
      this.hang(player.pos.x, y, player.pos.z, high)
      g.sound.play('whoosh', { rate: 0.45 + i * 0.1 })
      store.set({ switching: { to: hero, step: 4 + i } })
      await wait(620)
    }
    g.camera.shot = null
    // In a vehicle the camera starts right behind it.
    g.camera.snap({ ...player.focus, heading: player.focus.heading ?? at.heading })
    player.frozen = false
    this.flying = false
    store.set({ switching: null })
    g.resume()
    g.missions.refresh()
    if (at.line) {
      store.set({ subtitle: { who: hero === 'veer' ? 'Veer' : 'Meera', text: at.line } })
      g.later(4.2, () => {
        if (store.state.subtitle?.text === at.line) store.set({ subtitle: null })
      })
    }
  }

  private arrive(s: Scene) {
    const { g } = this
    const { player } = g
    if (s.vehicle) {
      const boat = s.vehicle === 'speedBoat'
      const r = boat ? null : g.world.nearestRoad(s.x, s.z, 80, e => g.world.edgeClass[e] <= 4)
      const [x, z] = r ? [r.x, r.z] : [s.x, s.z]
      const heading = r ? Math.atan2(r.dx, r.dz) : s.heading
      const y = boat ? g.world.waterLevel(x, z) : g.surface(x, z) + 0.3
      const v = g.fleet.spawn(s.vehicle, x, y, z, heading, { mode: 'rest' })
      player.sit(v)
      s.heading = heading
      return
    }
    // They finish what they were doing. Walking off interrupts it.
    if (s.action) {
      const { action } = s
      player.person.play(action, { loop: true })
      const off = () => {
        if (player.speed > 0.3 || player.state !== 'foot' || this.flying) player.person.stop(action)
        else g.later(0.1, off)
      }
      g.later(0.3, off)
    }
  }

  /** Hangs the camera high above a point, looking almost straight down with north up. */
  private hang(x: number, y: number, z: number, high: number, soft = false) {
    EYE.set(x, y + high, z + high * 0.06)
    // A new shot is a hard cut. The same one glides.
    if (!soft) this.shot = { eye: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50 }
    this.shot.eye.copy(EYE)
    this.shot.look.set(x, y, z)
    this.g.camera.shot = this.shot
  }

  write() {
    return { charge: Math.round(this.charge * 100) / 100, left: this.left }
  }

  read(data: unknown) {
    const d = fields(data)
    this.charge = Math.min(1, Math.max(0, num(d.charge, 1)))
    const left = fields(d.left)
    for (const h of ['veer', 'meera'] as const) {
      const p = fields(left[h])
      if (typeof p.x === 'number' && typeof p.z === 'number')
        this.left[h] = {
          x: num(p.x, 0),
          z: num(p.z, 0),
          heading: num(p.heading, 0),
          at: num(p.at, 0)
        }
      else delete this.left[h]
    }
  }
}
