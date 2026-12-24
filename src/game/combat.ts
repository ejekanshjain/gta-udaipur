import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { SoundId } from '../audio'
import { ACTIONS } from '../people/actions'
import { patch } from '../render/shared'
import type { Game } from './game'
import { padInUse } from './gamepad'
import type { Npc } from './npc'
import { GROUP } from './physics'
import { store, type WeaponId } from './store'

interface WeaponSpec {
  damage: number
  /** Metres. */
  range: number
  /** Seconds between attacks. */
  gap: number
  clip: number
  /** Cone half-angle in radians. */
  spread: number
  pellets: number
  auto: boolean
  sound: SoundId
  kick: number
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  fists: {
    damage: 14,
    range: 1.5,
    gap: 0.42,
    clip: 0,
    spread: 0,
    pellets: 0,
    auto: false,
    sound: 'whoosh',
    kick: 0
  },
  lathi: {
    damage: 34,
    range: 2.1,
    gap: 0.7,
    clip: 0,
    spread: 0,
    pellets: 0,
    auto: false,
    sound: 'whoosh',
    kick: 0
  },
  pistol: {
    damage: 26,
    range: 90,
    gap: 0.2,
    clip: 12,
    spread: 0.008,
    pellets: 1,
    auto: false,
    sound: 'pistol',
    kick: 0.16
  },
  smg: {
    damage: 15,
    range: 80,
    gap: 0.085,
    clip: 30,
    spread: 0.021,
    pellets: 1,
    auto: true,
    sound: 'smg',
    kick: 0.1
  },
  shotgun: {
    damage: 13,
    range: 34,
    gap: 0.85,
    clip: 6,
    spread: 0.055,
    pellets: 8,
    auto: false,
    sound: 'shotgun',
    kick: 0.42
  }
}

const O = new THREE.Vector3()
const D = new THREE.Vector3()
const P = new THREE.Vector3()
const Q = new THREE.Vector3()
const FEET = new THREE.Vector3()
const TURN = new THREE.Quaternion()
const F = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

/** Simple gun and stick models, held in the right hand (+z along the fingers, +y to the thumb). */
function model(id: WeaponId) {
  const g = new THREE.Group()
  const steel = new THREE.MeshStandardMaterial({
    color: '#2a2c30',
    roughness: 0.38,
    metalness: 0.85
  })
  const wood = new THREE.MeshStandardMaterial({ color: '#6a4326', roughness: 0.6 })
  const bamboo = new THREE.MeshStandardMaterial({ color: '#b98d52', roughness: 0.7 })
  for (const m of [steel, wood, bamboo]) patch(m, 'weapon')
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    m: THREE.Material,
    tilt = 0
  ) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m)
    b.position.set(x, y, z)
    b.rotation.x = tilt
    b.castShadow = true
    g.add(b)
  }
  const tube = (y: number, z: number, r: number, l: number, m: THREE.Material) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 10), m)
    c.rotation.x = Math.PI / 2
    c.position.set(0, y, z)
    c.castShadow = true
    g.add(c)
  }
  if (id === 'pistol') {
    box(0, 0.045, 0.1, 0.026, 0.034, 0.2, steel)
    tube(0.045, 0.21, 0.007, 0.02, steel)
    box(0, -0.01, 0.03, 0.026, 0.1, 0.042, wood, -0.22)
    box(0, 0.012, 0.085, 0.012, 0.006, 0.05, steel)
  } else if (id === 'smg') {
    box(0, 0.05, 0.12, 0.038, 0.06, 0.3, steel)
    tube(0.055, 0.34, 0.012, 0.16, steel)
    box(0, -0.02, 0.04, 0.03, 0.11, 0.045, steel, -0.2)
    box(0, -0.06, 0.17, 0.026, 0.19, 0.036, steel, 0.12)
    box(0, 0.04, -0.12, 0.03, 0.045, 0.22, wood)
  } else if (id === 'shotgun') {
    tube(0.055, 0.42, 0.014, 0.62, steel)
    tube(0.027, 0.38, 0.013, 0.5, steel)
    box(0, 0.028, 0.32, 0.042, 0.04, 0.17, wood)
    box(0, 0.045, 0.05, 0.036, 0.06, 0.2, steel)
    box(0, 0.01, -0.16, 0.036, 0.075, 0.28, wood, 0.16)
  } else if (id === 'lathi') tube(0.01, 0.38, 0.016, 1.15, bamboo)
  return g
}

interface Tracer {
  mesh: THREE.Mesh
  life: number
}

/** Every weapon in play: firing, melee, hits, and the sparks and dust they leave. */
export class Combat {
  readonly group = new THREE.Group()
  current: WeaponId = 'fists'
  readonly ammo: Record<WeaponId, { clip: number; spare: number; owned: boolean }> = {
    fists: { clip: 0, spare: 0, owned: true },
    lathi: { clip: 0, spare: 0, owned: false },
    pistol: { clip: 0, spare: 0, owned: false },
    smg: { clip: 0, spare: 0, owned: false },
    shotgun: { clip: 0, spare: 0, owned: false }
  }
  private readonly models = new Map<string, THREE.Group>()
  private next = 0
  private reloading = 0
  private combo = 0
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })
  private readonly tracers: Tracer[] = []
  private readonly flash: THREE.PointLight
  private flashFor = 0
  private readonly aimAt = new THREE.Vector3()

  constructor(private readonly g: Game) {
    const line = new THREE.BoxGeometry(0.018, 0.018, 1).translate(0, 0, 0.5)
    const glow = new THREE.MeshBasicMaterial({
      color: new THREE.Color(4, 3, 1.4),
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      fog: false
    })
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(line, glow)
      mesh.visible = false
      mesh.frustumCulled = false
      this.group.add(mesh)
      this.tracers.push({ mesh, life: 0 })
    }
    this.flash = new THREE.PointLight('#ffb45e', 0, 9, 1.6)
    this.group.add(this.flash)
  }

  /** Hands a weapon to someone, sharing one model per holder. */
  arm(holder: { hold: (o: THREE.Object3D | null) => void }, key: string, id: WeaponId) {
    if (id === 'fists') {
      holder.hold(null)
      return
    }
    const k = `${key}-${id}`
    let m = this.models.get(k)
    if (!m) {
      m = model(id)
      this.models.set(k, m)
    }
    holder.hold(m)
  }

  give(id: WeaponId, rounds: number) {
    const a = this.ammo[id]
    a.owned = true
    a.spare += rounds
    if (WEAPONS[id].clip && a.clip === 0) this.fill(id)
    this.publish()
  }

  private fill(id: WeaponId) {
    const a = this.ammo[id]
    const n = Math.min(WEAPONS[id].clip - a.clip, a.spare)
    a.clip += n
    a.spare -= n
  }

  select(id: WeaponId) {
    if (!this.ammo[id].owned || id === this.current) return
    this.current = id
    this.reloading = 0
    this.arm(this.g.player.person, 'hero', this.g.player.inVehicle ? 'fists' : id)
    this.publish()
  }

  /** Takes every weapon away, as the police do. */
  strip() {
    for (const k of Object.keys(this.ammo) as WeaponId[])
      if (k !== 'fists') this.ammo[k] = { clip: 0, spare: 0, owned: false }
    this.select('fists')
    this.publish()
  }

  /** The attacker the controller aim follows. Undefined until the next time you aim. */
  private locked: Npc | null | undefined

  publish() {
    store.set({
      weapon: this.current,
      weapons: (Object.keys(this.ammo) as WeaponId[])
        .filter(k => this.ammo[k].owned)
        .map(k => ({ id: k, clip: this.ammo[k].clip, spare: this.ammo[k].spare }))
    })
  }

  update(dt: number) {
    const { input, player, time } = this.g
    if (player.state === 'foot' && !player.frozen) {
      const w = WEAPONS[this.current]
      const a = this.ammo[this.current]
      const gun = w.clip > 0
      player.person.guard = !gun && time - this.struckAt < 2.4 && time > 0
      const p = player.person
      if (player.aiming) {
        if (gun) this.assist(dt)
        this.g.camera.camera.getWorldDirection(D)
        this.aimAt.copy(this.g.camera.camera.position).addScaledVector(D, 30)
        p.lookAt(this.aimAt)
        if (gun && !p.playing('aim')) p.play('aim', { loop: true, upper: true })
      } else {
        p.lookAt(null)
        if (p.playing('aim')) p.stop('aim')
        this.locked = undefined
      }
      if (this.reloading > 0) {
        this.reloading -= dt
        if (this.reloading <= 0) {
          this.fill(this.current)
          this.publish()
        }
      } else if (
        gun &&
        a.spare > 0 &&
        a.clip < w.clip &&
        (input.hit('reload') || (a.clip === 0 && input.hit('fire')))
      ) {
        this.reloading = 1.35
        p.play('reload', { upper: true })
        this.g.sound.play('reload', { at: player.pos })
      } else if (!gun && player.stunned <= 0) {
        // A click during a blow queues the next one, so fast clicking never drops a punch.
        if (input.hit('fire')) this.queued = true
        if (this.queued && time > this.next) this.strike()
        this.lunge(dt)
      } else if (time > this.next && (input.hit('fire') || (w.auto && input.held('fire')))) {
        if (!gun) return
        else if (a.clip === 0) {
          this.next = time + 0.3
          this.g.sound.play('dryFire', { at: player.pos })
        } else this.shoot()
      }
    } else if (player.state === 'driving') this.driveBy()
    else if (player.state === 'riding') this.rideBy()
    else if (player.person.playing('aim')) player.person.stop('aim')
    this.effects(dt)
  }

  /** Guns you can fire with one hand on the wheel. */
  get oneHanded() {
    return this.current === 'pistol' || this.current === 'smg'
  }
  private leaning = false
  private readonly grip = { l: new THREE.Vector3(), r: new THREE.Vector3() }

  /** Fires out of the window while the other hand steers. */
  private driveBy() {
    const { player, camera } = this.g
    const v = player.vehicle
    if (!v) return
    const p = player.person
    if (player.aiming !== this.leaning) {
      this.leaning = player.aiming
      this.arm(p, 'hero', this.leaning ? this.current : 'fists')
      if (!this.leaning) {
        this.g.settle(p, v, player.seat)
        p.lookAt(null)
      }
    }
    if (!player.aiming) return
    camera.camera.getWorldDirection(D)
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
      this.arm(p, 'hero', this.leaning ? this.current : 'fists')
      if (!this.leaning) p.lookAt(null)
    }
    if (!player.aiming) return
    camera.camera.getWorldDirection(D)
    p.lookAt(this.aimAt.copy(p.position).addScaledVector(D, 30))
    riding.point(D)
    this.oneHand()
  }

  /** Trigger and magazine for a gun in one hand. */
  private oneHand() {
    const { player, input, time } = this.g
    const w = WEAPONS[this.current]
    const a = this.ammo[this.current]
    const auto = padInUse()
    if (time < this.next) return
    if (a.clip === 0) {
      if (a.spare > 0) {
        this.next = time + 1.5
        this.fill(this.current)
        this.publish()
        this.g.sound.play('reload', { at: player.pos })
      } else if (input.hit('fire')) this.g.sound.play('dryFire', { at: player.pos })
    } else if (auto || input.hit('fire') || (w.auto && input.held('fire'))) this.shoot()
  }

  /** Helps controller players aim: snaps to an attacker near the crosshair and follows until you push the stick. */
  private assist(dt: number) {
    const { camera, input, player, crowd } = this.g
    if (!padInUse()) return
    const eye = camera.camera.position
    if (this.locked === undefined) {
      this.locked = null
      let best = 0.94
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
    const rate = Math.min(1, dt * 12)
    camera.yaw += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * rate
    camera.pitch += (Math.atan2(D.y, Math.hypot(D.x, D.z)) - camera.pitch) * rate
  }

  /** Swings at whoever you face, steps in to reach them, and lands the blow on the frame it connects. */
  private strike() {
    const { player, time, sound } = this.g
    const w = WEAPONS[this.current]
    const stick = this.current === 'lathi'
    // A pause resets the combo: left, right, then a kick that floors them.
    this.combo = time - this.struckAt > 1.1 ? 0 : (this.combo + 1) % 3
    this.struckAt = time
    this.queued = false
    const t = this.pickFoe(w.range + 1.9)
    if (t) player.heading = Math.atan2(t.pos.x - player.pos.x, t.pos.z - player.pos.z)
    const last = this.combo === 2
    const blow = stick ? 'swing' : last ? 'kick' : this.combo === 1 ? 'punchR' : 'punchL'
    const contact = ACTIONS[blow].contact ?? 0.18
    this.next = time + w.gap + (last ? 0.22 : 0)
    this.busyUntil = time + contact + 0.12
    this.foe = t
    this.reach = stick ? 1.35 : last ? 1.2 : 1
    player.person.play(blow)
    sound.play('whoosh', { at: player.pos })
    const beast = t ? null : this.g.fauna.before(player.pos, player.heading, w.range)
    this.g.later(contact, () => {
      if (beast && player.state === 'foot') {
        F.copy(beast.position).sub(player.pos).setY(0).normalize()
        this.g.fauna.hurt(beast, w.damage * (last ? 1.35 : 1), F, last ? 'leg' : 'body', 'player')
        sound.play(stick ? 'lathi' : 'punch', { at: beast.position })
        this.g.camera.jolt(0.15)
        store.set({ hit: { id: performance.now(), kill: beast.dead } })
        return
      }
      if (!t?.alive || t.downFor > 0 || player.state !== 'foot') return
      if (t.pos.distanceTo(player.pos) > w.range + 0.45) return
      F.copy(t.pos).sub(player.pos).setY(0).normalize()
      const power = stick ? 0.8 : last ? 0.9 : 0.4
      const armed = t.team === 'police' || t.team === 'gang'
      t.strike(
        w.damage * (last ? 1.35 : 1),
        F,
        power,
        last && (!armed || t.health < 60),
        last ? 'chest' : 'head'
      )
      sound.play(stick ? 'lathi' : 'punch', { at: t.pos })
      this.g.camera.jolt(0.1 + power * 0.14)
      this.g.hitStop(0.045 + power * 0.04)
      P.copy(t.pos).setY(t.pos.y + (last ? 1.05 : 1.5))
      this.dust(P, 0.1)
      store.set({ hit: { id: performance.now(), kill: !t.alive } })
      this.g.police.crime(t.team === 'police' ? 'hitCop' : 'assault', t.pos)
    })
  }
  private foe: Npc | null = null
  private reach = 0.85
  private struckAt = -9
  private busyUntil = -9
  private queued = false

  /** True while a blow is under way. */
  get busy() {
    return this.g.time < this.busyUntil
  }

  /** Slides the hero to striking distance while the arm comes round. */
  private lunge(dt: number) {
    const { player } = this.g
    const t = this.foe
    if (!t || !this.busy) return
    const dx = t.pos.x - player.pos.x
    const dz = t.pos.z - player.pos.z
    const d = Math.hypot(dx, dz)
    if (d < 0.05) return
    const step = THREE.MathUtils.clamp(d - this.reach, -1.5 * dt, 7 * dt)
    player.push((dx / d) * step, (dz / d) * step)
    player.heading = Math.atan2(dx, dz)
  }

  /** The best person to hit: close, in front of you or your camera, and still on their feet. */
  private pickFoe(range: number) {
    const { player, crowd, input, camera } = this.g
    const moving = Math.hypot(input.moveX, input.moveY) > 0.3
    let best: Npc | null = null
    let score = 1e9
    for (const n of crowd.all) {
      if (
        !n.alive ||
        n.downFor > 0 ||
        n.person.isChild ||
        n.team === 'friend' ||
        (n.mood === 'scripted' && n.team === 'civilian')
      )
        continue
      const d = n.pos.distanceTo(player.pos)
      if (d > range || Math.abs(n.pos.y - player.pos.y) > 1.2) continue
      const a = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z)
      const front = 1 - Math.max(Math.cos(a - player.heading), Math.cos(a - camera.yaw))
      if (front > (moving ? 0.9 : 1.3) && d > 1) continue
      const s = d + front * 1.4 - (n === this.foe ? 0.7 : 0) - (n.mood === 'hunt' ? 0.5 : 0)
      if (s < score) {
        score = s
        best = n
      }
    }
    return best
  }

  private shoot() {
    const { player, time, camera, sound } = this.g
    const w = WEAPONS[this.current]
    this.next = time + w.gap
    this.ammo[this.current].clip--
    this.publish()
    if (!player.inVehicle && player.state !== 'riding') {
      if (!player.aiming) player.heading = camera.yaw
      player.person.play('shoot', { upper: true })
    }
    sound.play(w.sound, { at: player.pos })
    camera.pitch += w.kick * 0.09
    camera.jolt(w.kick)
    camera.camera.getWorldDirection(D)
    // Start past the hero's shoulder so the ray can't hit your own back.
    O.copy(camera.camera.position).addScaledVector(
      D,
      camera.camera.position.distanceTo(player.pos) * 0.9
    )
    player.person.bone('handR').getWorldPosition(Q)
    this.muzzle(Q)
    const loose = player.aiming ? 1 : 2.6
    for (let i = 0; i < w.pellets; i++)
      this.bullet(O, D, w.spread * loose, w.range, w.damage, 'player', Q)
    this.g.police.crime('gunfire', player.pos)
    this.g.crowd.scare(player.pos, 45)
    this.g.fauna.startle(player.pos, 50)
  }

  /** Fires for an enemy or officer. skill is 0 to 1. */
  npcShoot(n: Npc, skill: number, id: WeaponId = 'pistol') {
    const w = WEAPONS[id]
    const p = this.g.player
    n.person.bone('handR').getWorldPosition(Q)
    n.person.play('shoot', { upper: true })
    P.copy(p.pos)
    P.y += p.inVehicle ? 0.6 : 1.15
    D.copy(P).sub(Q)
    const dist = D.length()
    D.normalize()
    this.muzzle(Q)
    this.g.sound.play(w.sound, { at: Q })
    const spread = 0.022 + (1 - skill) * 0.075 + Math.min(0.05, p.speed * 0.006)
    for (let i = 0; i < w.pellets; i++)
      this.bullet(Q, D, spread, Math.min(w.range, dist + 25), w.damage * 0.42, n, Q)
  }

  /** One shot at the hero from any point, such as a helicopter door. */
  volley(from: THREE.Vector3, at: THREE.Vector3, spread: number) {
    P.copy(at).setY(at.y + (this.g.player.inVehicle ? 0.6 : 1.1))
    D.copy(P).sub(from)
    const dist = D.length()
    D.normalize()
    this.muzzle(from)
    this.bullet(from, D, spread, dist + 20, WEAPONS.smg.damage * 0.4, null, from)
  }

  private muzzle(at: THREE.Vector3) {
    this.flash.position.copy(at)
    this.flash.intensity = 26
    this.flashFor = 0.05
  }

  private bullet(
    from: THREE.Vector3,
    dir: THREE.Vector3,
    spread: number,
    range: number,
    damage: number,
    /** Null for a shot with nobody to blame, such as one from the air. */
    by: 'player' | Npc | null,
    visual: THREE.Vector3
  ) {
    const g = this.g
    const a = Math.random() * Math.PI * 2
    const r = Math.sqrt(Math.random()) * spread
    const side = F.crossVectors(dir, UP).normalize()
    const d = new THREE.Vector3()
      .copy(dir)
      .addScaledVector(side, Math.cos(a) * r)
      .addScaledVector(UP, Math.sin(a) * r)
      .normalize()
    const { ray } = this
    ray.origin.x = from.x
    ray.origin.y = from.y
    ray.origin.z = from.z
    ray.dir.x = d.x
    ray.dir.y = d.y
    ray.dir.z = d.z
    const own = by === 'player' ? (g.player.vehicle?.body ?? undefined) : undefined
    const hit = g.physics.world.castRayAndGetNormal(
      ray,
      range,
      true,
      undefined,
      GROUP.rayShot,
      undefined,
      own
    )
    let dist = hit ? hit.timeOfImpact : range
    let person: Npc | null = null
    let height = 0
    for (const n of g.crowd.all) {
      if (n === by || !n.alive || n.person.isChild) continue
      const t = capsule(from, d, n.pos, n.person.height)
      if (t !== null && t < dist) {
        dist = t
        person = n
        height = from.y + d.y * t - n.pos.y
      }
    }
    if (by !== 'player' && g.player.state !== 'dead' && !g.player.inVehicle) {
      const feet =
        g.player.state === 'riding'
          ? FEET.copy(g.player.person.root.position).setY(g.player.person.root.position.y - 0.5)
          : g.player.pos
      const t = capsule(from, d, feet, 1.78)
      if (t !== null && t < dist) {
        g.player.hurt(damage, by?.pos ?? from)
        dist = t
        person = null
      }
    }
    const beast = g.fauna.aim(from, d, dist, by === 'player' ? g.riding.beast : null)
    if (beast) {
      dist = g.fauna.target.t
      person = null
    }
    P.copy(from).addScaledVector(d, dist)
    this.trace(visual, P)
    if (beast) {
      this.dust(P, 0.16)
      g.fauna.hurt(beast, damage, d, g.fauna.target.zone, by === 'player' ? 'player' : 'other')
      if (by === 'player') store.set({ hit: { id: performance.now(), kill: beast.dead } })
    } else if (person) {
      const head = height > person.person.height * 0.86
      const kill = damage * (head ? 3.4 : height < 0.8 ? 0.7 : 1)
      person.hurt(
        kill,
        by === 'player' ? 'player' : 'other',
        F.copy(d).multiplyScalar(130),
        head ? 'head' : 'spine'
      )
      this.dust(P, 0.16)
      if (by === 'player') {
        store.set({ hit: { id: performance.now(), kill: !person.alive } })
        g.police.crime(
          person.team === 'police' ? 'hitCop' : person.alive ? 'assault' : 'murder',
          person.pos
        )
      }
    } else if (hit && dist === hit.timeOfImpact) {
      const v = g.fleet.fromCollider(hit.collider.handle)
      if (v) {
        v.damage(damage / 420, P)
        if (by === 'player') g.foes.hit(v)
        if (v === g.player.vehicle && by !== 'player') g.player.hurt(damage * 0.35, by?.pos ?? from)
        this.g.fleet.effects.sparks(P.x, P.y, P.z, 5, 3)
      } else if (!g.debris.shove(hit.collider.parent(), d, P, damage * 0.12)) {
        this.dust(P, 0.34)
        if (Math.random() < 0.3) g.sound.play('ricochet', { at: P })
      }
    }
  }

  private trace(a: THREE.Vector3, b: THREE.Vector3) {
    const t = this.tracers.find(q => q.life <= 0)
    if (!t) return
    t.life = 0.05
    t.mesh.visible = true
    t.mesh.position.copy(a)
    t.mesh.lookAt(b)
    t.mesh.scale.z = a.distanceTo(b)
  }

  /** A small burst of dust off a wall, the ground, or cloth. */
  private dust(at: THREE.Vector3, size: number) {
    for (let i = 0; i < 4; i++)
      this.g.fleet.effects.puff('dust', at.x, at.y, at.z, size, 0, 0.7, 0, 1.1)
  }

  private effects(dt: number) {
    this.flashFor -= dt
    if (this.flashFor <= 0) this.flash.intensity = 0
    for (const t of this.tracers)
      if (t.life > 0) {
        t.life -= dt
        if (t.life <= 0) t.mesh.visible = false
      }
  }

  /** A vehicle blowing up, or a blast in a mission. */
  explode(at: THREE.Vector3, radius = 7) {
    const g = this.g
    g.sound.play('explosion', { at })
    const d = g.player.pos.distanceTo(at)
    g.camera.jolt(Math.max(0, 1.6 - d / 45))
    this.flash.position.copy(at)
    this.flash.position.y += 1.5
    this.flash.intensity = 900
    this.flashFor = 0.16
    for (const n of g.crowd.all) {
      const q = n.pos.distanceTo(at)
      if (q < radius)
        n.hurt(
          130 * (1 - q / radius),
          'other',
          F.copy(n.pos).sub(at).setY(1.5).normalize().multiplyScalar(420)
        )
    }
    if (d < radius) {
      F.copy(g.player.pos).sub(at).setY(2).normalize().multiplyScalar(260)
      g.player.hurt(110 * (1 - d / radius), at)
      if (g.player.health > 0) g.player.knock(F)
    }
    g.debris.blast(at, radius)
    g.fauna.blast(at, radius)
    g.crowd.scare(at, 80)
  }
}

/** Distance along a ray to a standing person, or null when it misses. */
function capsule(o: THREE.Vector3, d: THREE.Vector3, feet: THREE.Vector3, height: number) {
  const dx = o.x - feet.x
  const dz = o.z - feet.z
  const a = d.x * d.x + d.z * d.z
  if (a < 1e-6) return null
  const b = dx * d.x + dz * d.z
  const r = 0.26
  const c = dx * dx + dz * dz - r * r
  const q = b * b - a * c
  if (q < 0) return null
  const t = (-b - Math.sqrt(q)) / a
  if (t < 0) return null
  const y = o.y + d.y * t - feet.y
  return y > 0.02 && y < height ? t : null
}
