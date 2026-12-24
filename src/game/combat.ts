import * as THREE from 'three'
import type { Person } from '../people'
import type { Vehicle } from '../vehicles'
import type { Game } from './game'
import { padInUse, rumble } from './gamepad'
import type { Npc } from './npc'
import { store } from './store'
import { Ballistics, type Shot } from './weapons/ballistics'
import { Blasts } from './weapons/blasts'
import { Cover } from './weapons/cover'
import {
  type Attachment,
  type Carried,
  CLASSES,
  clipOf,
  empty,
  IDS,
  inClass,
  isGun,
  isHuge,
  isMelee,
  isThrown,
  type Paint,
  type SavedWeapon,
  spec,
  type WeaponId
} from './weapons/data'
import { Drops } from './weapons/drops'
import { ShotFx } from './weapons/fx'
import {
  cycling,
  ejectsAfter,
  type Held,
  makeHeld,
  pointOn,
  reloading,
  rest,
  showRounds
} from './weapons/handling'
import { Holsters } from './weapons/holsters'
import { Melee } from './weapons/melee'
import { Minigun, type Trigger } from './weapons/minigun'
import { Stealth } from './weapons/stealth'

const O = new THREE.Vector3()
const D = new THREE.Vector3()
const P = new THREE.Vector3()
const Q = new THREE.Vector3()
const F = new THREE.Vector3()
const N = new THREE.Vector3()
const LOOK = new THREE.Vector3()
const TURN = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

/** Metres that the picture shows above and below the hero's shoulder while aiming: from over the head to the hips. */
const FRAME = 0.94

/** How a gun is used by someone who isn't the hero. */
interface Shooter {
  held: Held | null
  id: WeaponId
  rounds: number
  /** Time the reload started, or -1. */
  loadAt: number
  shotAt: number
  person: Person
  /** The spinning barrels of a gunner, how long he holds the trigger, and where he aims, which trails behind you. */
  mini?: Minigun
  until?: number
  npc?: Npc
  aim?: THREE.Vector3
  trigger?: Trigger
}

/** Rules that cheats bend. */
export interface Mods {
  infinite: boolean
  load: 'blast' | 'fire' | null
  punch: boolean
}

/** Every weapon in play: what the hero holds, how it handles, and how everyone else shoots. */
export class Combat {
  readonly group = new THREE.Group()
  readonly fx: ShotFx
  readonly blasts: Blasts
  readonly cover: Cover
  readonly stealth: Stealth
  readonly melee: Melee
  readonly drops: Drops
  readonly mods: Mods = { infinite: false, load: null, punch: false }
  current: WeaponId = 'fists'
  readonly ammo = Object.fromEntries(IDS.map(id => [id, empty()])) as Record<WeaponId, Carried>
  /** The hero's weapon in hand. */
  private held: Held | null = null
  private readonly made = new Map<string, Held>()
  /** The hero's minigun while it is out. */
  private mini: Minigun | null = null
  private readonly minis = new Map<Held, Minigun>()
  private readonly trigger: Trigger = { pulled: false, rounds: 0, fire: () => this.stream() }
  private streamed = 0
  private readonly shooters = new Map<object, Shooter>()
  private readonly shots: Ballistics
  private readonly holsters: Holsters
  /** The last weapon used in each class, which the wheel and the scroll go back to. */
  readonly last = new Map<string, WeaponId>()
  private next = 0
  private loadAt = -1
  /** When you last asked for a reload. A press during a climb or a blow counts for a moment. */
  private askedAt = -9
  private shotAt = -9
  private ejected = true
  private drawAt = -9
  private tossAt = -1
  private tossed = true
  private bloom = 0
  private readonly flash: THREE.PointLight
  private flashFor = 0
  private flashFull = 0
  private readonly aimAt = new THREE.Vector3()
  private leaning = false
  private readonly grip = { l: new THREE.Vector3(), r: new THREE.Vector3() }
  /** The attacker the controller aim follows. Undefined until the next time you aim. */
  private locked: Npc | null | undefined

  constructor(private readonly g: Game) {
    this.ammo.fists.owned = true
    this.fx = new ShotFx(g.fleet.effects)
    this.fx.onRing = (at, big) =>
      g.sound.play('shellDrop', { at, gain: big ? 0.16 : 0.09, rate: big ? 1.1 : 2.4 })
    this.flash = new THREE.PointLight('#ffb45e', 0, 0, 1.6)
    this.blasts = new Blasts(g, this.fx, (x, y, z, s, t) => this.glow(x, y, z, s, t))
    this.shots = new Ballistics(g, this.fx, this.blasts)
    this.cover = new Cover(g)
    this.stealth = new Stealth(g)
    this.melee = new Melee(g)
    this.drops = new Drops(g)
    this.holsters = new Holsters()
    this.group.add(this.fx.group, this.blasts.group, this.drops.group)
    // Outside the group, which the lake mirror hides. Another number of lights means another set of shaders.
    g.view.scene.add(this.flash)
  }

  /** Lights the scene from a point. The stronger light wins, because there is only one. */
  private glow(x: number, y: number, z: number, strength: number, seconds: number) {
    if (this.flashFor > 0 && strength < this.flash.intensity) return
    this.flash.position.set(x, y, z)
    this.flash.intensity = this.flashFull = strength
    this.flashFor = Math.max(seconds, 0.02)
  }

  /** Hands a weapon to someone other than the hero. key tells holders apart. */
  arm(
    holder: { hold: (o: THREE.Object3D | null) => void; recoils?: number },
    key: string,
    id: WeaponId
  ) {
    if (id === 'fists') {
      holder.hold(null)
      this.shooters?.delete(holder)
      return
    }
    const h = makeHeld(id, [], 'plain', !isHuge(id))
    holder.hold(h.model)
    holder.recoils = 0.5 + spec(id).kick * 3
    const s: Shooter = {
      held: h,
      id,
      rounds: spec(id).clip,
      loadAt: -1,
      shotAt: -9,
      person: holder as Person
    }
    this.shooters?.set(holder, s)
    if (!isHuge(id)) return
    s.mini = new Minigun(this.g, h, key)
    s.mini.wear(s.person)
  }

  /** What someone carries now. */
  weaponOf(p: Person): WeaponId {
    return this.shooters.get(p)?.id ?? 'fists'
  }

  /** Knocks the weapon out of someone's hand. It falls where you can pick it up. */
  disarm(n: Npc) {
    const s = this.shooters.get(n.person)
    if (!s?.held) return false
    s.mini?.wear(null)
    this.drops.add(s.id, s.held.model, s.rounds)
    n.person.hold(null)
    n.armed = false
    this.shooters.delete(n.person)
    n.person.stop('aim')
    this.g.gang.disarmed(n)
    return true
  }

  give(id: WeaponId, rounds: number, fitted?: readonly Attachment[], paint?: Paint) {
    const a = this.ammo[id]
    a.owned = true
    if (fitted) a.fitted = [...fitted]
    if (paint) a.paint = paint
    a.spare = Math.min(spec(id).most, a.spare + rounds)
    if (spec(id).clip && a.clip === 0) this.fill(id)
    if (id === this.current) this.wield()
    this.dress()
    this.publish()
  }

  /** Fits or changes something on a weapon you own. */
  fit(id: WeaponId, fitted: Attachment[], paint: Paint) {
    const a = this.ammo[id]
    a.fitted = fitted
    a.paint = paint
    a.clip = Math.min(a.clip, clipOf(id, fitted))
    if (id === this.current) this.wield()
    this.dress()
    this.publish()
  }

  private fill(id: WeaponId, most = 999) {
    const a = this.ammo[id]
    const n = Math.min(clipOf(id, a.fitted) - a.clip, a.spare, most)
    a.clip += n
    if (!this.mods.infinite) a.spare -= n
  }

  select(id: WeaponId) {
    this.g.sound.expect(spec(id).sound, 'silenced', 'shellDrop', 'bulletStone')
    if (!this.ammo[id].owned || id === this.current) return
    this.melee.reset()
    this.current = id
    this.last.set(spec(id).class, id)
    this.loadAt = this.tossAt = -1
    this.next = Math.max(this.next, this.g.time + (isMelee(id) ? 0.12 : 0.28))
    this.bloom = 0
    this.wield()
    this.drawAt = this.g.time
    this.dress()
    this.publish()
    if (id !== 'fists')
      this.g.sound.play('whoosh', { at: this.g.player.pos, gain: 0.35, rate: 1.5 })
  }

  /** Steps to the next weapon you own: in this class only, or through every class. */
  cycle(step: number, inside = false) {
    const list = (inside ? inClass(spec(this.current).class) : CLASSES.flatMap(inClass)).filter(
      id => this.ammo[id].owned
    )
    const i = list.indexOf(this.current)
    this.select(list[(i + step + list.length) % list.length])
  }

  /** Puts the current weapon in the hero's hand with its attachments and paint. */
  private wield() {
    const { player } = this.g
    const id = this.g.player.inVehicle ? 'fists' : this.current
    this.held = id === 'fists' ? null : this.build(id)
    player?.person.hold(this.held?.model ?? null)
    this.strap()
    if (this.held && player) {
      player.person.recoils = 0.4 + spec(id).kick * 3.4
      rest(this.held)
      if (spec(id).action === 'tube') showRounds(this.held, this.ammo[id].clip)
    }
  }

  /** Straps the minigun's box on when you take it out, and off when you put it away. */
  private strap() {
    const { held, g } = this
    let mini: Minigun | null = null
    if (held && isHuge(held.id)) {
      mini = this.minis.get(held) ?? new Minigun(g, held, 'hero')
      this.minis.set(held, mini)
    }
    if (mini !== this.mini) this.mini?.wear(null)
    this.mini = mini
    mini?.wear(g.player.person)
    if (!mini && g.player && g.player.face !== null && !this.cover?.active) g.player.face = null
  }

  /** How much the gun in your hands holds you back: 0 not at all, 1 while you carry a minigun, 2 while it spins. */
  get burden() {
    return this.mini ? (this.mini.spin > 0.05 ? 2 : 1) : 0
  }

  private build(id: Exclude<WeaponId, 'fists'>) {
    const { fitted, paint } = this.ammo[id]
    const k = `${id}|${fitted}|${paint}`
    let h = this.made.get(k)
    if (!h) {
      h = makeHeld(id, fitted, paint)
      this.made.set(k, h)
    }
    return h
  }

  /** Hangs the weapons you are not holding on the body. */
  dress() {
    const { player } = this.g
    if (player)
      this.holsters.dress(player.person, this.current, this.ammo, this.last, player.inVehicle)
  }

  /** Called when the hero gets in or out of a vehicle. */
  seated() {
    this.leaning = false
    this.loadAt = this.tossAt = -1
    this.cover.leave()
    this.melee.reset()
    this.wield()
    this.dress()
  }

  /** Takes every weapon away, as the police do. */
  strip() {
    for (const id of IDS) if (id !== 'fists') Object.assign(this.ammo[id], empty())
    this.last.clear()
    this.current = 'fists'
    this.wield()
    this.dress()
    this.publish()
  }

  /** What the save keeps. */
  pack(): SavedWeapon[] {
    return IDS.filter(id => id !== 'fists' && this.ammo[id].owned).map(id => {
      const a = this.ammo[id]
      return [id, a.clip + a.spare, a.fitted, a.paint]
    })
  }

  unpack(list: SavedWeapon[]) {
    this.strip()
    for (const [id, n, fitted, paint] of list) this.give(id, n, fitted, paint)
  }

  publish() {
    store.set({
      weapon: this.current,
      weapons: IDS.filter(id => this.ammo[id].owned).map(id => ({
        id,
        clip: this.ammo[id].clip,
        spare: this.ammo[id].spare,
        fitted: this.ammo[id].fitted,
        paint: this.ammo[id].paint
      }))
    })
  }

  /** Marks the crosshair for a blow that landed. */
  marked(n: Npc) {
    store.set({ hit: { id: performance.now(), kill: !n.alive } })
  }

  smash(v: Vehicle, pane: number) {
    this.shots.smash(v, pane)
  }

  surfaceAt(x: number, y: number, z: number) {
    return this.shots.surface(P.set(x, y, z), UP)
  }

  /** Cheats that make your own blasts harmless to you. */
  get immuneToBlasts() {
    return this.mods.punch || this.mods.load === 'blast'
  }

  /** True while a blow is under way. */
  get busy() {
    return this.melee.busy
  }

  /** Guns you can fire with one hand on the wheel. */
  get oneHanded() {
    return spec(this.current).oneHanded
  }

  /** Whether you hold something that makes the police shoot. */
  get dangerous() {
    return !isMelee(this.current) && this.current !== 'stone'
  }

  /** How far shots may stray now, in radians. */
  private get spread() {
    const w = spec(this.current)
    const { player } = this.g
    const sight = this.ammo[this.current].fitted.includes('sight') ? 0.7 : 1
    const steady = this.stealth.sneaking || this.cover.active ? 0.7 : 1
    const moving = Math.min(1, player.speed / 4) * 0.012
    const hip = player.aiming ? 1 : 2.4
    const blind = this.cover.blind && !player.aiming ? 0.05 : 0
    return (
      (w.spread * hip * sight + this.bloom + moving) * steady * this.g.economy.hands +
      (player.aiming ? 0 : 0.012) +
      blind
    )
  }

  update(dt: number) {
    const { input, player, time } = this.g
    const w = spec(this.current)
    const a = this.ammo[this.current]
    const p = player.person
    this.stealth.update(dt)
    if (input.hit('reload')) this.askedAt = time
    this.bloom = Math.max(0, this.bloom - dt * (0.05 + this.bloom * 5))
    const { sights } = this.g.camera
    const foot = player.state === 'foot' && !player.frozen
    const menu = store.state.wheelOpen
    if (foot) {
      // Leaving a seat or an animal's back brings the weapon out again.
      if (!this.held && this.current !== 'fists') {
        this.wield()
        this.dress()
      }
      const melee = isMelee(this.current)
      const thrown = isThrown(this.current)
      const aiming = player.aiming && !melee
      sights.fov = melee ? 54 : w.zoom - (a.fitted.includes('sight') && !w.scope ? 5 : 0)
      // A longer zoom stands further back, so the hero fills the same left third of the picture with every gun.
      const { aspect } = this.g.camera.camera
      sights.back = melee
        ? 2.7
        : w.scope
          ? 0
          : Math.min(3, FRAME / Math.tan((sights.fov * Math.PI) / 360))
      sights.side = w.scope
        ? 0
        : this.cover.shoulder(
            this.g.camera.yaw,
            FRAME * Math.min(1.9, aspect) * (w.class === 'heavy' ? 0.42 : 0.36)
          )
      p.guard = melee && this.melee.squared && !this.stealth.sneaking
      const ready = aiming || (!melee && !thrown && time - this.shotAt < 0.9)
      if (ready) {
        if (aiming && !thrown) this.assist(dt)
        D.copy(this.g.camera.forward)
        p.lookAt(this.aimPoint())
        if (thrown) p.stop('aim')
        else if (!p.playing('aim')) p.play('aim', { loop: true, upper: true })
      } else {
        p.lookAt(null)
        if (p.playing('aim')) p.stop('aim')
        this.locked = undefined
      }
      // Q also moves through the talk menu, so it takes cover only when nobody is there to talk to.
      if (input.hit('cover') && !menu && !(store.state.talk && input.hit('radio'))) {
        if (this.cover.active) this.cover.leave()
        else if (!this.cover.enter())
          this.g.notify('No Cover Here', 'Stand next to a wall or a vehicle.')
      }
      if (!menu) {
        if (melee) this.melee.update(dt)
        else if (thrown) this.lob()
        else if (!this.mini) this.gun(dt, foot)
      }
    } else {
      if (player.state === 'driving') {
        this.seatLoad()
        this.driveBy()
      } else if (player.state === 'riding') {
        this.seatLoad()
        this.rideBy()
      } else if (p.playing('aim')) p.stop('aim')
      if (player.state !== 'driving') this.cover.leave()
      this.blasts.preview(null)
    }
    if (this.mini) this.turnBarrels(dt, foot && !menu)
    for (const m of this.minis.values()) if (m !== this.mini) m.rest(dt)
    this.pose()
    const scoped = foot && player.aiming && w.scope && this.g.camera.aim > 0.8
    p.root.visible = !scoped
    store.set({
      scope: scoped,
      spread: foot || this.leaning ? this.spread : 0,
      heat: this.mini?.heat ?? 0,
      overheated: !!this.mini?.hot,
      reloading: this.loadAt >= 0
    })
    this.others(dt)
    this.drops.update(dt)
    this.blasts.update(dt)
    this.fx.update(dt)
    this.flashFor -= dt
    if (this.flashFor <= 0) this.flash.intensity = 0
    else if (this.flashFull > 200)
      this.flash.intensity = this.flashFull * Math.min(1, this.flashFor * 6)
    // Scrolling on foot changes weapon, as it zooms the camera only from a vehicle.
    if (input.wheel && player.state === 'foot' && !store.state.wheelOpen) {
      if (!scoped) this.cycle(Math.sign(input.wheel))
      input.wheel = 0
    }
  }

  /** The far point under the crosshair. D already holds the view direction. */
  private aimPoint() {
    const { camera, player } = this.g
    this.aimAt.copy(camera.shot ? player.pos : camera.camera.position)
    if (camera.shot) this.aimAt.y += 1.55
    return this.aimAt.addScaledVector(D, 40)
  }

  /** Spins the minigun while you hold the trigger. It turns you to face the crosshair from the first turn of the barrels. */
  private turnBarrels(dt: number, ready: boolean) {
    const { mini, trigger } = this
    if (!mini) return
    const { input, player, camera, time, sound } = this.g
    const a = this.ammo[this.current]
    trigger.rounds = a.clip + a.spare
    trigger.pulled = ready && input.held('fire') && player.stunned <= 0
    if (trigger.pulled && !trigger.rounds && input.hit('fire'))
      sound.play('dryFire', { at: player.pos })
    if (trigger.pulled && trigger.rounds) this.shotAt = time
    mini.update(dt, trigger)
    if (!this.cover.active) player.face = ready && mini.spin > 0.3 ? camera.yaw : null
    if (mini.spin > 0.05 && !mini.firing) rumble(0.05, 0.12 + mini.spin * 0.2, 60)
  }

  /** One shot of the stream, which stands for two rounds. */
  private stream() {
    const { player, camera, crowd, police, fauna, stats } = this.g
    const w = spec(this.current)
    const a = this.ammo[this.current]
    if (!this.held) return
    this.streamed++
    if (!this.mods.infinite) {
      a.clip = Math.max(0, a.clip - 2)
      this.fill(this.current)
    }
    if (this.streamed % 2) this.publish()
    this.sightLine()
    pointOn(this.held, this.held.model.userData.points.muzzle, Q)
    camera.kick(w.climb, (Math.random() - 0.5) * 2 * w.sway)
    camera.jolt(0.075)
    rumble(0.8, 1, 90)
    this.shine(Q)
    this.shots.fire(
      O,
      D,
      {
        damage: w.damage * (this.g.cheats?.strength ?? 1),
        range: w.range,
        far: w.far,
        speed: 0,
        spread: this.spread,
        by: 'player',
        // Every round of a burst exploding would bury the street.
        load: this.streamed % 5 ? null : this.mods.load,
        stream: true
      },
      Q
    )
    this.spill(this.held, camera.yaw, player.pos.y)
    stats.shots = (stats.shots ?? 0) + 2
    if (this.streamed % 3) return
    this.stealth.noise(player.pos, 80)
    police.crime('gunfire', player.pos)
    crowd.scare(player.pos, 55)
    fauna.startle(player.pos, 60)
  }

  /** The flame of a minigun lights the whole street, and flickers. D holds the direction of fire. */
  private shine(at: THREE.Vector3) {
    const room = Math.max(0.15, this.shots.reach(at, D, 2) / 2)
    this.fx.flash(at, 0.55 + Math.random() * 0.3)
    this.glow(
      at.x + D.x * 0.3 * room,
      at.y + 0.35,
      at.z + D.z * 0.3 * room,
      (26 + Math.random() * 22) * room,
      0.06
    )
  }

  /** Two empty cases tumble out from under the feeder. yaw is where the gun points. */
  private spill(h: Held, yaw: number, floor: number) {
    pointOn(h, h.model.userData.points.port, P)
    const y = this.g.surface(P.x, P.z, floor)
    for (let i = 0; i < 2; i++) {
      const out = 0.7 + Math.random() * 1.3
      const ahead = (Math.random() - 0.35) * 0.9
      this.fx.eject(
        P,
        -Math.cos(yaw) * out + Math.sin(yaw) * ahead,
        0.2 + Math.random() * 0.9,
        Math.sin(yaw) * out + Math.cos(yaw) * ahead,
        y,
        false
      )
    }
  }

  /** Fires, reloads, and dry-fires the gun in hand. */
  private gun(_dt: number, _foot: boolean) {
    const { input, player, time, sound } = this.g
    const w = spec(this.current)
    const a = this.ammo[this.current]
    const full = clipOf(this.current, a.fitted)
    if (this.loadAt >= 0) {
      // Shells go in one at a time, so a shot can break off the reload.
      if (w.loads === 1 && input.hit('fire') && a.clip > 0) {
        this.loadAt = -1
        if (this.held) rest(this.held)
      }
      if (this.loadingUp(a, full, w.reload)) return
    }
    const click = input.hit('fire')
    if (time - this.askedAt < 0.5 && this.wantsLoad(a, full)) return
    if (a.clip === 0 && a.spare > 0 && click) {
      this.load()
      return
    }
    if (time < this.next || !(click || (w.auto && input.held('fire')))) return
    if (a.clip === 0) {
      if (!click) return
      this.next = time + 0.3
      sound.play('dryFire', { at: player.pos })
      player.person.play('shoot', { upper: true, rate: 3 })
      return
    }
    this.shoot()
    // An empty gun loads itself after a moment, as long as you let go.
    if (a.clip === 0 && a.spare > 0)
      this.g.later(Math.max(w.gap, 0.45), () => {
        if (
          this.ammo[this.current] === a &&
          a.clip === 0 &&
          this.loadAt < 0 &&
          player.state === 'foot'
        )
          this.load()
      })
  }

  /** Answers the reload button: loads the gun, or clicks and flashes the count when there is nothing to do. */
  private wantsLoad(a: Carried, full: number) {
    this.askedAt = -9
    if (a.spare > 0 && a.clip < full) {
      this.load()
      return true
    }
    this.g.sound.play('dryFire', { at: this.g.player.pos, gain: 0.5, rate: 1.5 })
    store.set({ ammoFlash: { id: performance.now(), full: a.clip >= full } })
    return false
  }

  /** Puts in what the reload under way has earned. Returns false once the gun is ready. */
  private loadingUp(a: Carried, full: number, seconds: number) {
    const { time, player, sound } = this.g
    const w = spec(this.current)
    if (this.loadAt < 0) return false
    if ((time - this.loadAt) / seconds >= 1) {
      this.fill(this.current, w.loads)
      if (this.held && w.action === 'tube') showRounds(this.held, a.clip)
      this.loadAt = w.loads === 1 && a.clip < full && a.spare > 0 ? time : -1
      if (this.loadAt >= 0) sound.play('dryFire', { at: player.pos, rate: 0.8 })
      else if (this.held) rest(this.held)
      this.publish()
    }
    return this.loadAt >= 0
  }

  private load() {
    const { player, time, sound } = this.g
    const w = spec(this.current)
    this.loadAt = time
    this.shotAt = -9
    const { action } = w
    const move =
      action === 'cylinder'
        ? 'reloadRevolver'
        : action === 'tube' || action === 'break'
          ? 'reloadShell'
          : w.class === 'handgun'
            ? 'reload'
            : 'reloadRifle'
    sound.play(move, { at: player.pos, rate: Math.min(1.4, 1.5 / Math.max(1, w.reload)) })
    // Broken-open and swung-out guns drop their empties.
    const n = w.action === 'break' ? w.clip : w.action === 'cylinder' ? 6 : 0
    if (n)
      this.g.later(w.reload * 0.26, () => {
        for (let i = 0; i < n; i++) this.brass(this.current !== 'revolver')
      })
  }

  /** Throws an empty case out of the port. */
  private brass(big: boolean) {
    const { held } = this
    const { player, camera } = this.g
    if (!held) return
    pointOn(held, held.model.userData.points.port, P)
    const y = camera.yaw
    const out = 1.4 + Math.random() * 1.1
    this.fx.eject(
      P,
      -Math.cos(y) * out + (Math.random() - 0.5) * 0.5,
      1.3 + Math.random() * 0.9,
      Math.sin(y) * out + (Math.random() - 0.5) * 0.5,
      this.g.surface(P.x, P.z, player.pos.y),
      big
    )
  }

  /** Moves the hands and the gun's parts through whatever is going on. */
  private pose() {
    const { held } = this
    if (!held) return
    const { time } = this.g
    const w = spec(held.id)
    held.work.draw = Math.max(0, 1 - (time - this.drawAt) / 0.3)
    if (this.mini) {
      held.work.near = this.g.camera.first ? 1 : 0
      return
    }
    if (this.tossAt >= 0) {
      const t = (time - this.tossAt) / 0.62
      held.work.toss = Math.min(2, t * 2)
      if (t >= 1) {
        this.tossAt = -1
        held.work.toss = 0
        held.model.visible = this.ammo[this.current].clip > 0
      }
      return
    }
    // Seated hands stay on the wheel or the reins, so the gun's parts stay put too.
    if (this.loadAt >= 0 && this.g.player.state !== 'foot') rest(held)
    else if (this.loadAt >= 0) reloading(held, Math.min(1, (time - this.loadAt) / w.reload))
    else {
      const t = time - this.shotAt
      if (t < 1.1) {
        cycling(held, t)
        const at = ejectsAfter(held.id)
        if (!this.ejected && at !== null && t > at) {
          this.ejected = true
          this.brass(held.id === 'shotgun')
          if (at > 0.3)
            this.g.sound.play(held.id === 'shotgun' ? 'reloadPump' : 'reloadBolt', {
              at: this.g.player.pos
            })
        }
      } else if (t < 1.4) rest(held)
    }
  }

  /** Aims and throws stones, bombs, and bottles. */
  private lob() {
    const { input, player, camera, time } = this.g
    const a = this.ammo[this.current]
    const w = spec(this.current)
    if (this.held) this.held.model.visible = a.clip > 0 || this.tossAt >= 0
    D.copy(camera.forward)
    const speed = w.speed * (this.g.cheats?.strength ?? 1)
    // Throws go up a little from where you look, so the arc ends near the crosshair.
    F.copy(D).multiplyScalar(speed)
    F.y += 3.4
    O.copy(player.pos)
    O.y += 1.75 - (player.person.crouch ? 0.45 : 0)
    O.x += -Math.cos(camera.yaw) * 0.25
    O.z += Math.sin(camera.yaw) * 0.25
    this.blasts.preview(player.aiming && a.clip > 0 && this.tossAt < 0 ? O : null, F)
    if (this.tossAt >= 0 && !this.tossed && time - this.tossAt > 0.62 * 0.62) {
      this.tossed = true
      if (this.held) this.held.model.visible = false
      if (this.current !== 'fists') this.blasts.launch(this.current, O, F, 'player')
      if (!this.mods.infinite) a.clip--
      this.fill(this.current)
      this.publish()
      this.g.sound.play('whoosh', { at: player.pos })
    }
    if (!input.hit('fire') || this.tossAt >= 0 || time < this.next) return
    if (a.clip === 0) {
      this.g.notify(`Out of ${w.name}s`, 'Bheru Hardware sells more.')
      this.next = time + 0.5
      return
    }
    player.heading = camera.yaw
    this.tossAt = time
    this.tossed = false
    this.next = time + w.gap
  }

  /** Takes the gun out to lean and shoot, or puts it away. */
  private lean() {
    this.held = this.leaning && this.current !== 'fists' ? this.build(this.current) : null
    this.g.player.person.hold(this.held?.model ?? null)
    if (!this.held) return
    rest(this.held)
    this.held.model.visible = true
  }

  /** Fires out of the window while the other hand steers. */
  private driveBy() {
    const { player, camera } = this.g
    const v = player.vehicle
    if (!v) return
    const p = player.person
    if (player.aiming !== this.leaning) {
      this.leaning = player.aiming
      this.lean()
      if (!this.held) {
        this.g.settle(p, v, player.seat)
        p.lookAt(null)
      }
    }
    if (!player.aiming) return
    D.copy(camera.forward)
    p.lookAt(this.aimAt.copy(p.position).addScaledVector(D, 30))
    const seat = v.spec.seats[player.seat]
    this.grip.l.copy(v.spec.hands.l).sub(seat.pos)
    // The arm points along the view, from the shoulder on the window side.
    F.copy(D).applyQuaternion(TURN.copy(v.quaternion).invert())
    this.grip.r.set(-0.2, 0.5, 0.05).addScaledVector(F, 0.58)
    p.pose(seat.pose, this.grip)
    this.oneHand()
  }

  /** Fires from an animal's back while the other hand holds on. */
  private rideBy() {
    const { player, camera, riding } = this.g
    const p = player.person
    if (player.aiming !== this.leaning) {
      this.leaning = player.aiming
      this.lean()
      if (!this.leaning) p.lookAt(null)
    }
    if (!player.aiming) return
    D.copy(camera.forward)
    p.lookAt(this.aimAt.copy(p.position).addScaledVector(D, 30))
    riding.point(D)
    this.oneHand()
  }

  /** Reloads in a seat or a saddle, whether or not the gun is out. It takes a little longer with one hand. */
  private seatLoad() {
    if (!this.oneHanded || isMelee(this.current)) return
    const a = this.ammo[this.current]
    const full = clipOf(this.current, a.fitted)
    if (this.loadingUp(a, full, spec(this.current).reload * 1.2)) return
    if (this.g.time - this.askedAt < 0.5) this.wantsLoad(a, full)
  }

  /** Trigger and magazine for a gun in one hand. */
  private oneHand() {
    const { player, input, time } = this.g
    const w = spec(this.current)
    const a = this.ammo[this.current]
    if (this.loadAt >= 0 || time < this.next) return
    if (a.clip === 0) {
      if (a.spare > 0) this.load()
      else if (input.hit('fire')) this.g.sound.play('dryFire', { at: player.pos })
    } else if (padInUse() || input.hit('fire') || (w.auto && input.held('fire'))) this.shoot()
  }

  /** Helps controller players aim: leans towards an attacker under the crosshair until you push the stick. */
  private assist(dt: number) {
    const { camera, input, player, crowd } = this.g
    if (!padInUse()) return
    const eye = camera.camera.position
    if (this.locked === undefined) {
      this.locked = null
      // Only someone almost under the crosshair, or the view would swing away from where you look.
      let best = 0.978
      for (const n of crowd.all) {
        if (!n.alive || !(n.armed || n.mood === 'hunt') || n.team === 'friend') continue
        D.copy(n.pos).sub(player.pos)
        const l = D.length()
        const k = D.dot(camera.forward) / l
        if (l > 48 || k < best || !this.g.clearView(player.pos, n.pos)) continue
        best = k
        this.locked = n
      }
    }
    const n = this.locked
    if (!n) return
    if (!n.alive || Math.abs(input.lookX) + Math.abs(input.lookY) > 0.022) {
      this.locked = null
      return
    }
    D.copy(n.pos).sub(eye)
    D.y += 1.25
    const yaw = Math.atan2(D.x, D.z) - camera.yaw
    // It leans towards them at 80 degrees a second at most.
    const most = dt * 1.4
    const pull = (k: number) => THREE.MathUtils.clamp(k * Math.min(1, dt * 9), -most, most)
    camera.yaw += pull(Math.atan2(Math.sin(yaw), Math.cos(yaw)))
    camera.pitch += pull(Math.atan2(D.y, Math.hypot(D.x, D.z)) - camera.pitch)
  }

  /** Puts the line of fire into O and D. */
  private sightLine() {
    const { player, camera } = this.g
    D.copy(camera.forward)
    // Start past the hero's shoulder so the ray can't hit your own back.
    O.copy(camera.camera.position).addScaledVector(
      D,
      camera.camera.position.distanceTo(player.pos) * 0.9
    )
    // During a film shot the camera stands elsewhere.
    if (camera.shot) O.copy(player.pos).setY(player.pos.y + 1.55)
  }

  private shoot() {
    const { player, time, camera } = this.g
    const id = this.current
    const w = spec(id)
    const a = this.ammo[id]
    const quiet = a.fitted.includes('suppressor')
    const spread = this.spread
    this.next = time + w.gap
    this.shotAt = time
    this.ejected = false
    if (!this.mods.infinite) a.clip--
    this.publish()
    const blind = this.cover.blind && !player.aiming
    if (!player.inVehicle && player.state !== 'riding') {
      if (!player.aiming) player.heading = camera.yaw
      player.person.play('shoot', { upper: true })
    }
    this.sightLine()
    if (blind) this.cover.blindFrom(O)
    if (this.held) pointOn(this.held, this.held.model.userData.points.muzzle, Q)
    else player.person.bone('handR').getWorldPosition(Q)
    if (camera.aim > 0.8 && w.scope)
      Q.copy(O)
        .addScaledVector(D, 0.5)
        .setY(O.y - 0.12)
    const steady = this.stealth.sneaking || this.cover.active ? 0.75 : 1
    camera.kick(w.climb * steady, (Math.random() - 0.5) * 2 * w.sway * steady)
    camera.jolt(w.kick * (w.scope ? 0.35 : 0.8))
    this.bloom = Math.min(w.loose, this.bloom + w.bloom)
    if (w.class === 'heavy') {
      this.fireRocket(spread)
      return
    }
    this.bang(id, Q, quiet)
    const s: Shot = {
      damage: w.damage * (this.g.cheats?.strength ?? 1),
      range: w.range,
      far: w.far,
      speed: w.speed,
      spread,
      by: 'player',
      load: this.mods.load
    }
    for (let i = 0; i < w.pellets; i++) {
      s.quiet = i > 3
      if (i === 1) s.load = null
      this.shots.fire(O, D, s, Q)
    }
    this.g.stats.shots = (this.g.stats.shots ?? 0) + 1
    // A suppressed shot carries across a room, not across the bazaar.
    this.stealth.noise(player.pos, quiet ? 9 : 60)
    if (quiet) {
      this.g.crowd.scare(player.pos, 6)
      return
    }
    this.g.police.crime('gunfire', player.pos)
    this.g.crowd.scare(player.pos, 45)
    this.g.fauna.startle(player.pos, 50)
  }

  /** The sound, light, and smoke of one shot. */
  private bang(id: WeaponId, at: THREE.Vector3, quiet: boolean) {
    const w = spec(id)
    const { sound } = this.g
    if (quiet) sound.play('silenced', { at, rate: w.pitch })
    else sound.play(w.sound, { at, rate: w.pitch * (0.97 + Math.random() * 0.06) })
    if (quiet) {
      this.g.fleet.effects.puff('exhaust', at.x, at.y, at.z, 0.1, D.x, 0.3, D.z, 0.2)
      return
    }
    this.fx.flash(at, 0.28 + w.kick * 0.75)
    // Held back from the muzzle, or a wall in front of it would burn out.
    const room = Math.max(0.12, this.shots.reach(at, D, 1.6) / 1.6)
    this.glow(at.x - D.x * 0.5, at.y + 0.25, at.z - D.z * 0.5, (7 + w.kick * 16) * room, 0.05)
    const smoke = 1 + Math.round(w.kick * 4)
    for (let i = 0; i < smoke; i++)
      this.g.fleet.effects.puff(
        'tyre',
        at.x,
        at.y,
        at.z,
        0.09 + w.kick * 0.12,
        D.x * (1.5 + i),
        0.3,
        D.z * (1.5 + i),
        0.25
      )
  }

  private fireRocket(spread: number) {
    const { player, sound } = this.g
    const id = this.current === 'launcher' ? 'launcher' : 'rockets'
    const w = spec(id)
    // Fly at whatever the crosshair is on.
    const reach = this.shots.reach(O, D, w.range)
    F.copy(O).addScaledVector(D, reach).sub(Q).normalize()
    F.x += (Math.random() - 0.5) * 2 * spread
    F.y += (Math.random() - 0.5) * 2 * spread + (id === 'rockets' ? 0.03 : 0)
    F.z += (Math.random() - 0.5) * 2 * spread
    F.normalize()
    this.blasts.launch(id, Q, F.multiplyScalar(w.speed), 'player')
    sound.play(w.sound, { at: player.pos, rate: w.pitch })
    this.glow(Q.x, Q.y, Q.z, 40, 0.09)
    // Backblast.
    if (this.held) pointOn(this.held, this.held.model.userData.points.port, P)
    for (let i = 0; i < (id === 'launcher' ? 9 : 3); i++)
      this.g.fleet.effects.puff(
        'tyre',
        P.x,
        P.y,
        P.z,
        0.4,
        -D.x * (3 + i),
        0.3,
        -D.z * (3 + i),
        0.5
      )
    if (this.held) showRounds(this.held, this.ammo[id].clip)
    this.g.police.crime('gunfire', player.pos)
    this.g.crowd.scare(player.pos, 45)
    this.stealth.noise(player.pos, 60)
  }

  /**
   * Fires for an enemy or officer with whatever they carry. skill is 0 to 1. Returns false while they reload, work the
   * bolt, or have nothing to fire.
   */
  npcShoot(n: Npc, skill: number, id?: WeaponId) {
    let s = this.shooters.get(n.person)
    if (!s) {
      if (!id) return false
      s = { held: null, id, rounds: spec(id).clip, loadAt: -1, shotAt: -9, person: n.person }
      this.shooters.set(n.person, s)
    }
    const { time, player } = this.g
    const w = spec(s.id)
    if (s.mini) {
      // He leans on the trigger for a while, which gives you time to run.
      s.npc = n
      s.until = time + 1.5
      return true
    }
    if (!isGun(s.id) || s.loadAt >= 0 || time - s.shotAt < w.gap) return false
    if (s.rounds <= 0) {
      s.loadAt = time
      this.g.sound.play('reload', { at: n.pos, gain: 0.6 })
      return false
    }
    s.rounds--
    s.shotAt = time
    if (s.held) pointOn(s.held, s.held.model.userData.points.muzzle, Q)
    else n.person.bone('handR').getWorldPosition(Q)
    n.person.play('shoot', { upper: true })
    P.copy(player.pos)
    P.y += player.inVehicle ? 0.6 : 1.15 - (player.person.crouch ? 0.4 : 0)
    D.copy(P).sub(Q)
    const dist = D.length()
    D.normalize()
    this.bang(s.id, Q, false)
    const shot: Shot = {
      damage: w.pellets > 1 ? w.damage * 0.28 : Math.min(24, w.damage * 0.42),
      range: Math.min(w.range, dist + 25),
      far: w.far,
      speed: 0,
      spread: 0.022 + (1 - skill) * 0.075 + Math.min(0.05, player.speed * 0.006),
      by: n
    }
    for (let i = 0; i < w.pellets; i++) {
      shot.quiet = i > 1
      this.shots.fire(Q, D, shot, Q)
    }
    if (dist < 40 && ejectsAfter(s.id) !== null) {
      N.set(D.z, 0, -D.x)
      this.fx.eject(Q, -N.x * 1.6, 1.6, -N.z * 1.6, n.pos.y, s.id === 'shotgun')
    }
    return true
  }

  /** Runs a gunner's minigun. His aim follows you slowly, so running sideways beats it. */
  private gunner(s: Shooter, dt: number) {
    const { mini, npc: n } = s
    if (!mini) return
    const { player, time } = this.g
    s.aim ??= new THREE.Vector3().copy(player.pos)
    s.aim.lerp(player.pos, 1 - Math.exp(-dt * 1.7))
    const able = !!n?.alive && n.downFor === 0 && n.stunned <= 0 && s.person.playing('aim')
    if (able) s.person.lookAt(LOOK.copy(s.aim).setY(s.aim.y + 1.1))
    s.trigger ??= { pulled: false, rounds: 99, fire: () => this.spray(s) }
    const t = s.trigger
    t.pulled = able && player.state !== 'dead' && time < (s.until ?? 0)
    mini.update(dt, t)
  }

  /** One shot from a gunner's minigun. Each one hurts little, because so many come. */
  private spray(s: Shooter) {
    const { held, aim, npc: n } = s
    if (!n || !held || !aim) return
    pointOn(held, held.model.userData.points.muzzle, Q)
    P.copy(aim).setY(aim.y + (this.g.player.inVehicle ? 0.6 : 1))
    D.copy(P).sub(Q)
    const range = D.length() + 25
    D.normalize()
    this.shine(Q)
    this.shots.fire(
      Q,
      D,
      { damage: 4.5, range, far: 0.6, speed: 0, spread: 0.05, by: n, stream: true },
      Q
    )
    this.spill(held, n.heading, n.pos.y)
  }

  /** Whether someone is busy putting in rounds. */
  loading(n: Npc) {
    return (this.shooters.get(n.person)?.loadAt ?? -1) >= 0
  }

  /** Reloads and dropped weapons of everyone else. */
  private others(dt: number) {
    const { time, crowd } = this.g
    for (const s of this.shooters.values()) {
      const { held } = s
      const w = spec(s.id)
      if (s.mini) this.gunner(s, dt)
      else if (s.loadAt >= 0) {
        const t = (time - s.loadAt) / Math.max(1.4, w.reload)
        if (t >= 1) {
          s.loadAt = -1
          s.rounds = w.clip
          if (held) rest(held)
        } else if (held) reloading(held, w.loads === 1 ? (t * 3) % 1 : t)
      } else if (held && w.action === 'bolt' && time - s.shotAt < 1.3)
        if (time - s.shotAt < 1.1) cycling(held, time - s.shotAt)
        else rest(held)
    }
    for (const n of crowd.all) {
      if (n.alive || n.since < 0.15) continue
      const s = this.shooters.get(n.person)
      if (!s) continue
      if (s.held) this.disarm(n)
      this.shooters.delete(n.person)
    }
    if (time > this.sweepAt) {
      this.sweepAt = time + 5
      for (const [k, s] of this.shooters)
        if (!s.person.root?.parent) {
          s.mini?.wear(null)
          this.shooters.delete(k)
        }
    }
  }
  private sweepAt = 0

  /** One shot at the hero from any point, such as a helicopter door. */
  volley(from: THREE.Vector3, at: THREE.Vector3, spread: number) {
    P.copy(at).setY(at.y + (this.g.player.inVehicle ? 0.6 : 1.1))
    D.copy(P).sub(from)
    const range = D.length() + 20
    D.normalize()
    this.fx.flash(from, 0.5)
    this.glow(from.x, from.y, from.z, 26, 0.05)
    this.shots.fire(from, D, { damage: 7, range, far: 1, speed: 0, spread, by: null }, from)
  }

  /** A vehicle blowing up, or a blast in a mission. */
  explode(at: THREE.Vector3, radius = 7) {
    this.g.economy.street.blast(at, radius)
    this.blasts.explode(at, radius, 0.85, 'other', true)
    // Fuel burns on the ground round the wreck.
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * 6.28
      const r = 0.6 + Math.random() * radius * 0.28
      const [x, z] = [at.x + Math.sin(a) * r, at.z + Math.cos(a) * r]
      const y = this.g.surface(x, z, at.y)
      if (Math.abs(y - at.y) < 2.5) this.blasts.fires.light(x, y, z, 1, 9 + Math.random() * 7)
    }
  }

  /** Forgets everything in the air and on the ground, for fast travel. */
  clear() {
    this.blasts.clear()
    this.fx.clear()
    this.drops.clear()
    this.cover.leave()
    this.melee.reset()
  }
}
