import * as THREE from 'three'
import { SPECS, type Vehicle, type VehicleKind } from '../vehicles'
import { byCode, byNumber, byPad, type Cheat, CodeBuffer, PADS } from './codes'
import type { Game } from './game'
import { gamepad } from './gamepad'
import type { Npc } from './npc'
import { fields, texts } from './save'
import { store } from './store'
import { IDS, spec, type WeaponId } from './weapons/data'

const VEHICLES: Record<string, VehicleKind> = {
  DHAANSU: 'sports',
  GADGADAHAT: 'muscle',
  SANSANI: 'tuner',
  LAALBATTI: 'ambassador',
  VIDHAYAK: 'fortuner',
  BICHHU: 'scorpio',
  DAROGA: 'police',
  BACHAO: 'ambulance',
  HORNPLEASE: 'truck',
  KHUDAI: 'digger',
  JUNGLEE: 'thar',
  DUGDUG: 'bullet',
  OYEAUTO: 'auto',
  KISAAN: 'tractor',
  BASDEKHO: 'bus',
  HAWAHAWAI: 'heli',
  HAWAIJAHAAZ: 'plane',
  NAAVWAALE: 'speedBoat'
}
const BEASTS = {
  OONTWAALA: 'camel',
  BHAINS: 'buffalo',
  GAAYJI: 'cow',
  CHETAKGHODA: 'horse',
  HAATHISAATHI: 'elephant'
} as const
const SKIES = {
  DHOOP: 'clear',
  BAADAL: 'cloudy',
  KOHRA: 'mist',
  DHUNDHLA: 'haze',
  AANDHI: 'dust',
  RIMJHIM: 'drizzle',
  SAAWAN: 'monsoon'
} as const
const HOURS: Record<string, number> = { SUBAHSUBAH: 7, SHAAMHOGAYI: 18.4, AADHIRAAT: 0.2 }
/** Turning one on turns the other off. */
const RIVALS: Record<string, string> = {
  LAMBOO: 'CHOTU',
  CHOTU: 'LAMBOO',
  DHAMAKA: 'AGNIBAAN',
  AGNIBAAN: 'DHAMAKA',
  DANGAL: 'BAARAAT',
  BAARAAT: 'DANGAL'
}

const F = new THREE.Vector3()

/** Cheat codes: typed during play, dialled on the phone, or entered on a controller. */
export class Cheats {
  /** Codes that are on now. They all switch off when a save loads. */
  readonly on = new Set<string>()
  /** Codes you have entered at least once, so the menu can list them. */
  private found = new Set<string>()
  private reveal = false
  /** Whether a cheat helped with the mission or activity under way, which costs its record. */
  tainted = false
  /** The vehicle you called last. Until you get in, it wins over traffic that stands closer. */
  called: Vehicle | null = null
  private readonly buffer = new CodeBuffer()
  private readonly pressed: string[] = []
  private readonly down = new Set<number>()
  private pressedAt = 0
  private actAt = 0
  private falling = false
  private readonly rioters = new Map<Npc, { foe: Npc | null; blowAt: number }>()

  constructor(private readonly g: Game) {
    g.input.onLetter = l => {
      const { cheat, took } = this.buffer.type(l, performance.now())
      if (cheat) this.enter(cheat)
      return took
    }
    g.saves.add('cheats', {
      write: () => ({ found: [...this.found], reveal: this.reveal }),
      read: data => {
        const d = fields(data)
        this.reset()
        this.found = new Set(texts(d.found).filter(x => !!byCode(x)))
        this.reveal = d.reveal === true
        this.publish()
      }
    })
  }

  has(code: string) {
    return this.on.has(code)
  }

  /** Multipliers and switches that other systems read. */
  get run() {
    return this.has('BHAAGBHAAG') ? 1.75 : 1
  }
  get swim() {
    return this.has('GHADIYAL') ? 3 : 1
  }
  get jump() {
    return this.has('LANGOOR') ? 2.6 : 1
  }
  get gravity() {
    return this.has('CHANDAMAMA') ? 0.28 : 1
  }
  get tempo() {
    return this.has('AARAAMSE') ? 0.38 : 1
  }
  /** Blows and bullets hit harder from a giant. */
  get strength() {
    return this.has('LAMBOO') ? 2.2 : 1
  }
  get size() {
    return this.has('LAMBOO') ? 1.75 : this.has('CHOTU') ? 0.42 : 1
  }
  get invincible() {
    return this.has('RANAJI')
  }
  /** No harm from landing. */
  get soft() {
    return this.falling || this.has('LANGOOR') || this.has('RANAJI')
  }

  /** Starts a clean record for a mission or activity. Cheats already on still count against it. */
  begin() {
    this.tainted = this.on.size > 0
  }

  /** Looks a code up by its letters or its phone number, and enters it. Returns false when there is none. */
  tryCode(text: string) {
    const found = byCode(text) ?? byNumber(text)
    if (found) this.enter(found)
    return !!found
  }

  setReveal(on: boolean) {
    this.reveal = on
    this.publish()
  }

  private enter(x: Cheat) {
    const { g } = this
    const { code } = x
    let done: string | null = null
    if (x.toggle) {
      if (this.on.delete(code)) done = 'Off'
      else {
        this.on.add(code)
        const rival = RIVALS[code]
        if (rival && this.on.delete(rival)) this.change(rival, false)
        done = 'On'
      }
      this.change(code, this.on.has(code))
    } else done = this.once(code)
    if (done === null) return
    if (code === 'UDANCHHOO' && done === 'On')
      g.later(3.5, () => g.notify('Open the Map', 'Double-click any place to go there.'))
    this.found.add(code)
    this.tainted = true
    g.stats.cheats = (g.stats.cheats ?? 0) + 1
    g.sound.play('missionStart', { gain: 0.5, rate: 1.6 })
    g.notify(
      x.toggle ? `${x.name} ${done}` : x.name,
      done === 'On' || done === 'Off' ? code : done,
      'good'
    )
    this.publish()
  }

  private refuse(text: string) {
    this.g.notify('Cheat Refused', text, 'bad')
    return null
  }

  /** Runs a cheat that happens once. Returns the line to show, or null when it could not run. */
  private once(code: string): string | null {
    const { g } = this
    const { player, police } = g
    if (code in VEHICLES) return this.vehicle(VEHICLES[code])
    if (code in BEASTS) return this.beast(BEASTS[code as keyof typeof BEASTS])
    if (code in SKIES) {
      g.weather.set(SKIES[code as keyof typeof SKIES])
      return code
    }
    if (code in HOURS) {
      g.view.sky.hour = HOURS[code]
      return code
    }
    switch (code) {
      case 'KHAMMAGHANI':
        player.health = player.armour = 100
        player.stamina = 1
        if (player.vehicle) g.repair(player.vehicle)
        return 'Khamma ghani, hukum.'
      case 'LAKHPATI':
        g.pay(100000)
        return 'Do not tell the income tax office.'
      case 'AKHADA':
        this.arsenal(id => spec(id).class === 'melee' || id === 'stone')
        return 'Bajrang Bali approves.'
      case 'SHASTRAGAAR':
        this.arsenal(
          id => id === 'minigun' || !['melee', 'thrown', 'heavy'].includes(spec(id).class)
        )
        return 'The royal armoury is open.'
      case 'DHAAYDHAAY':
        this.arsenal(id => id === 'minigun')
        g.combat.select('minigun')
        return 'Lift with your knees, hukum.'
      case 'DIWALI':
        this.arsenal(id => id !== 'minigun' && ['thrown', 'heavy'].includes(spec(id).class))
        return 'The neighbours have been warned.'
      case 'CHORCHOR':
        if (this.has('DAMAADJI'))
          return this.refuse('Never Wanted is on. Enter DAMAADJI to end it.')
        police.set(Math.min(5, police.stars + 1))
        return 'Somebody shouted.'
      case 'CHAIPAANI':
        if (police.floor) return this.refuse('This mission keeps the police on you.')
        police.reset()
        return 'The file has gone missing.'
      case 'UDANKHATOLA': {
        if (player.state !== 'foot' || g.missions.active)
          return this.refuse('Stand on the ground, outside a mission.')
        player.place(player.pos.x, player.pos.z, player.heading, player.pos.y + 650)
        this.falling = true
        return 'You land safely, once.'
      }
      case 'CHALOCHALO': {
        const w = store.state.waypoint
        if (g.missions.active) return this.refuse('Finish your mission first.')
        if (!w) return this.refuse('Set a waypoint on the map first.')
        void g.arrive(w.x, w.z)
        return 'Boom Shankar.'
      }
    }
    return null
  }

  private arsenal(want: (id: WeaponId) => boolean) {
    const { combat } = this.g
    for (const id of IDS) {
      if (id === 'fists' || !want(id)) continue
      combat.give(id, spec(id).most)
    }
  }

  /** Drops a vehicle in front of the hero, or on the nearest water for a boat. */
  private vehicle(kind: VehicleKind) {
    const { g } = this
    const { player, world } = g
    if (player.state !== 'foot' && player.state !== 'swim') return this.refuse('Get out first.')
    const boat = kind === 'speedBoat'
    const { size } = SPECS[kind]
    for (let r = size.x / 2 + 1.8; r < (boat ? 60 : 24); r += 1)
      for (const a of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.1]) {
        // It stands across your view, clear of you but close enough to get in without a step.
        const room = [Math.cos(a) * r, Math.sin(a) * r].map(Math.abs)
        if (!boat && Math.max(room[0] - size.x / 2, room[1] - size.z / 2) < 1.4) continue
        const h = player.heading + a
        const [x, z] = [player.pos.x + Math.sin(h) * r, player.pos.z + Math.cos(h) * r]
        const wet = world.shoreAt(x, z) < (boat ? -3 : 0)
        const y = boat ? world.waterLevel(x, z) : g.surface(x, z)
        if (wet !== boat || (!boat && (g.solidAt(x, z, y) || Math.abs(y - player.pos.y) > 3)))
          continue
        const near = [...g.fleet.all].some(v => Math.hypot(v.position.x - x, v.position.z - z) < 4)
        if (near) continue
        const v = g.fleet.spawn(kind, x, y + 0.4, z, player.heading + (boat ? 0 : Math.PI / 2))
        if (!v) return this.refuse('The street is full. Move on and try again.')
        g.traffic.loose.add(v)
        this.called = v
        return 'Keys are inside. No questions.'
      }
    return this.refuse(boat ? 'Stand by a lake first.' : 'There is no room here.')
  }

  private beast(kind: (typeof BEASTS)[keyof typeof BEASTS]) {
    if (this.g.player.state !== 'foot') return this.refuse('Stand on the ground first.')
    if (!this.g.riding.spawn(kind)) return this.refuse('There is no room here.')
    return 'Somebody’s uncle wants it back by evening.'
  }

  /** Switches the lasting effect of a cheat. */
  private change(code: string, on: boolean) {
    const { g } = this
    const { mods } = g.combat
    if (code === 'GOLGAPPA') mods.infinite = on
    else if (code === 'DHAMAKA') mods.load = on ? 'blast' : null
    else if (code === 'AGNIBAAN') mods.load = on ? 'fire' : null
    else if (code === 'GHOONSA') mods.punch = on
    else if (code === 'DAMAADJI') {
      if (on && !g.police.floor) g.police.reset()
    } else if (code === 'UDTIGAADI') g.traffic.lift = on ? 1 : 0
    else if (code === 'SARDARD') g.people.headSize = on ? 2.1 : 1
    else if (code === 'LAMBOO' || code === 'CHOTU') g.player.person.grow(this.size)
    else if (code === 'CHANDAMAMA') g.physics.world.gravity.y = -9.81 * this.gravity
    else if (code === 'DAARU') {
      if (!on) g.camera.roll = 0
    } else if ((code === 'DANGAL' || code === 'BAARAAT') && !on) this.calm()
  }

  /** Sends rioters and dancers back to their day. */
  private calm() {
    for (const n of this.rioters.keys()) {
      if (n.gone || !n.alive) continue
      n.person.stop()
      n.person.guard = false
      n.mood = 'calm'
      n.setMood('flee')
    }
    this.rioters.clear()
  }

  reset() {
    for (const code of [...this.on]) {
      this.on.delete(code)
      this.change(code, false)
    }
    this.falling = false
    this.tainted = false
    this.called = null
  }

  update(dt: number) {
    const { g } = this
    const { player, time } = g
    this.pad()
    if (this.falling && (player.standing || player.state !== 'foot')) this.falling = false
    if (this.has('JHATPAT')) g.view.sky.hour = (g.view.sky.hour + dt * 0.35) % 24
    if (this.has('DAARU')) {
      // The world leans one way and your feet go the other.
      g.camera.roll = Math.sin(time * 0.9) * 0.13 + Math.sin(time * 1.7) * 0.05
      g.camera.yaw += Math.sin(time * 0.7) * 0.22 * dt
      const push = Math.hypot(g.input.moveX, g.input.moveY)
      if (push > 0.1) g.input.moveX += Math.sin(time * 1.3) * 0.55
    }
    if (this.has('GOLGAPPA')) player.stamina = 1
    if (this.has('DAMAADJI') && g.police.stars && !g.police.floor) g.police.reset()
    if (this.has('JAIPURROAD') && time > this.actAt) g.traffic.panic(player.pos, 300)
    if ((this.has('DANGAL') || this.has('BAARAAT')) && time > this.actAt) this.gather()
    if (time > this.actAt) this.actAt = time + 0.5
    if (this.has('DANGAL')) this.riot(dt)
  }

  /** Brings nearby pedestrians into the riot or the dance. */
  private gather() {
    const { g } = this
    for (const [n] of this.rioters) if (n.gone || !n.alive) this.rioters.delete(n)
    for (const n of g.crowd.all) {
      if (this.rioters.size > 26) return
      if (
        this.rioters.has(n) ||
        !n.alive ||
        n.keep ||
        n.team !== 'civilian' ||
        n.downFor > 0 ||
        g.seats.has(n) ||
        n.pos.distanceTo(g.player.pos) > 55
      )
        continue
      g.crowd.take(n)
      n.mood = 'scripted'
      n.person.stop()
      if (this.has('BAARAAT')) n.person.play('dance', { loop: true })
      this.rioters.set(n, { foe: null, blowAt: g.time + Math.random() * 1.5 })
    }
    if (this.has('BAARAAT'))
      for (const n of this.rioters.keys())
        if (n.mood === 'scripted' && n.downFor === 0 && !n.person.playing('dance'))
          n.person.play('dance', { loop: true })
  }

  /** Everyone picks the nearest person and swings. */
  private riot(dt: number) {
    const { g } = this
    const near = g.player.pos
    for (const [n, r] of this.rioters) {
      if (!n.alive || n.gone || n.downFor > 0 || n.stunned > 0 || n.person.isChild) continue
      if (n.mood !== 'scripted') n.mood = 'scripted'
      if (!r.foe?.alive || r.foe.gone || r.foe.downFor > 0 || g.time > r.blowAt + 6) {
        r.foe = null
        let best = 18
        for (const o of this.rioters.keys()) {
          if (o === n || !o.alive || o.downFor > 0 || o.person.isChild) continue
          const d = o.pos.distanceTo(n.pos)
          if (d < best) {
            best = d
            r.foe = o
          }
        }
        // Whoever stands closest to you fancies their chances.
        if (g.player.state === 'foot' && n.pos.distanceTo(near) < Math.min(best, 4)) r.foe = null
      }
      const at = r.foe ? r.foe.pos : near
      const d = n.pos.distanceTo(at)
      n.person.guard = d < 4
      if (d > 1.15) {
        n.moveTo(at.x, at.z, d > 3 ? 4.4 : 1.9, dt)
        continue
      }
      n.halt(dt)
      n.face(at.x, at.z, dt)
      if (g.time < r.blowAt) continue
      r.blowAt = g.time + 0.9 + Math.random()
      const { foe } = r
      if (!foe) {
        g.crowd.swing(n, 5)
        continue
      }
      n.person.play(Math.random() < 0.5 ? 'punchL' : 'punchR')
      g.later(0.18, () => {
        if (!foe.alive || foe.downFor > 0 || !n.alive || n.downFor > 0) return
        F.copy(foe.pos).sub(n.pos).setY(0).normalize()
        foe.stunned = foe.person.stagger(F, 0.35, 'head')
        foe.hurt(9, 'other')
        if (n.pos.distanceTo(near) < 25) g.sound.play('punch', { at: foe.pos, gain: 0.6 })
      })
    }
  }

  /** Reads controller presses and looks for a sequence in the last eight. */
  private pad() {
    const p = gamepad()
    if (!p) return
    const now = performance.now()
    for (const [i, name] of PADS) {
      const on = (p.buttons[i]?.value ?? 0) > 0.5
      if (!on) {
        this.down.delete(i)
        continue
      }
      if (this.down.has(i)) continue
      this.down.add(i)
      if (now - this.pressedAt > 1800) this.pressed.length = 0
      this.pressedAt = now
      this.pressed.push(name)
      if (this.pressed.length > 8) this.pressed.shift()
      const cheat = byPad(this.pressed)
      if (cheat) {
        this.pressed.length = 0
        this.enter(cheat)
      }
    }
  }

  publish() {
    store.set({
      cheats: {
        found: [...this.found],
        on: [...this.on],
        reveal: this.reveal,
        used: this.g.stats?.cheats ?? 0
      }
    })
  }
}
