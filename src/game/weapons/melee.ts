import * as THREE from 'three'
import { ACTIONS, type Action } from '../../people/actions'
import type { Game } from '../game'
import type { Npc } from '../npc'
import { store } from '../store'
import { isBlade, spec } from './data'

const F = new THREE.Vector3()
const P = new THREE.Vector3()

/** The first of these actions that the animation set has. */
const act = (...names: string[]) => names.find(n => n in ACTIONS) as Action

/** Seconds before a blow meets you in which a press of the attack button answers it. */
const COUNTER = 0.34
/** Raising your guard this late before a blow stops it dead. */
const PERFECT = 0.3

/** Fists, sticks, bats, and blades: combos, blocks, counters, grabs, throws, takedowns, and hits on the ground. */
export class Melee {
  private next = 0
  private combo = 0
  private struckAt = -9
  private busyUntil = -9
  private queued = false
  private foe: Npc | null = null
  private reach = 0.85
  private guardAt = -9
  private wasGuarding = false
  /** The blow on its way to you: who throws it and when it arrives. */
  private coming: { n: Npc; at: number } | null = null
  /** Someone you stopped cold, open to a counter until this time. */
  private open: { n: Npc; until: number } | null = null
  /** Someone in your grip. */
  private grip: { n: Npc; until: number; knees: number; choke: boolean } | null = null

  constructor(private readonly g: Game) {}

  /** True while a blow or a grab is under way. */
  get busy() {
    return this.g.time < this.busyUntil || !!this.grip
  }

  /** A blow is on its way now. */
  get threatened() {
    return !!this.coming && this.coming.at > this.g.time - 1
  }

  /** True while you have an arm round someone's neck. */
  get choking() {
    return !!this.grip?.choke
  }

  /** Whoever you trade blows with right now. The camera keeps them in the picture. */
  get rival() {
    const { time } = this.g
    const n = this.coming?.n ?? this.grip?.n ?? (time - this.struckAt < 2.4 ? this.foe : null)
    return n?.alive ? n.pos : null
  }

  /** Fists up after a blow, and while you block. */
  get squared() {
    const { player, time } = this.g
    return player.aiming || (time - this.struckAt < 2.4 && time > 0)
  }

  reset() {
    this.letGo()
    this.foe = null
    this.queued = false
    this.coming = this.open = null
  }

  update(dt: number) {
    const { input, player, time } = this.g
    const guarding = player.aiming
    if (guarding && !this.wasGuarding) this.guardAt = time
    this.wasGuarding = guarding
    if (this.grip) {
      this.hold(dt)
      return
    }
    if (player.stunned > 0) return
    // A click during a blow queues the next one, so fast clicking never drops a punch.
    if (input.hit('fire')) {
      if (this.counter()) return
      this.queued = true
    }
    if (input.hit('reload') && time > this.next && this.grab()) return
    if (this.queued && time > this.next) this.strike()
    this.lunge(dt)
  }

  /** Swings at whoever you face, steps in to reach them, and lands the blow on the frame it connects. */
  private strike() {
    const { player, time, sound, combat } = this.g
    const w = spec(combat.current)
    const bare = combat.current === 'fists'
    this.queued = false
    if (combat.stealth.sneaking) {
      const n = this.pick(1.9, true)
      if (n && combat.stealth.unaware(n)) {
        this.takedown(n)
        return
      }
    }
    // A pause resets the combo: left, right, then a kick that floors them.
    this.combo = time - this.struckAt > 1.1 ? 0 : (this.combo + 1) % 3
    this.struckAt = time
    const t = this.pick(w.range + 1.9)
    const down = t ? null : this.pick(1.7, false, true)
    if (down) {
      this.stomp(down)
      return
    }
    if (t) player.heading = Math.atan2(t.pos.x - player.pos.x, t.pos.z - player.pos.z)
    const last = this.combo === 2
    const blow = bare
      ? last
        ? 'kick'
        : this.combo === 1
          ? 'punchR'
          : 'punchL'
      : this.combo === 1
        ? act('swingBack', 'swing')
        : last
          ? act('swingDown', 'swing')
          : 'swing'
    // Light blades come round faster than a bat.
    const rate = bare ? 1 : Math.min(1.45, 0.7 / w.gap)
    const contact = (ACTIONS[blow].contact ?? 0.18) / rate
    this.next = time + w.gap + (last ? 0.22 : 0)
    this.busyUntil = time + contact + 0.12
    this.foe = t
    this.reach = bare ? (last ? 1.2 : 1) : Math.max(1.05, w.range - 0.72)
    player.person.play(blow, { rate: (ACTIONS[blow].rate ?? 1) * rate })
    if (isBlade(combat.current)) sound.play('bladeSwing', { at: player.pos })
    else sound.play(bare ? 'whoosh' : 'swingHeavy', { at: player.pos })
    this.g.talk.cry(player, 'effort', last ? 0.8 : 0.25)
    const beast = t ? null : this.g.fauna.before(player.pos, player.heading, w.range)
    this.g.later(contact, () => {
      if (beast && player.state === 'foot') {
        F.copy(beast.position).sub(player.pos).setY(0).normalize()
        this.g.fauna.hurt(beast, w.damage * (last ? 1.35 : 1), F, last ? 'leg' : 'body', 'player')
        sound.play(bare ? 'punch' : 'lathi', { at: beast.position })
        this.g.camera.jolt(0.15)
        store.set({ hit: { id: performance.now(), kill: beast.dead } })
        return
      }
      if (!t?.alive || t.downFor > 0 || player.state !== 'foot') {
        if (!t) {
          this.things(w.range)
          this.g.police.swung()
        }
        return
      }
      if (t.pos.distanceTo(player.pos) > w.range + 0.45) {
        this.g.police.swung()
        return
      }
      F.copy(t.pos).sub(player.pos).setY(0).normalize()
      const power = bare ? (last ? 0.9 : 0.4) : 0.8
      this.land(
        t,
        w.damage * (last ? 1.35 : 1) * this.g.economy.fist(),
        power,
        last,
        !bare || !last ? 'head' : 'chest'
      )
    })
  }

  /** The moment a blow connects. */
  private land(t: Npc, damage: number, power: number, last: boolean, zone: 'head' | 'chest') {
    const { player, sound, combat } = this.g
    const id = combat.current
    const armed = t.team === 'police' || t.team === 'gang'
    // Trained fighters hold up their arms now and then. A kick or a heavy weapon goes through.
    if (id === 'fists' && armed && t.person.guard && !last && Math.random() < 0.22) {
      t.person.play('hit', { upper: true })
      sound.play('block', { at: t.pos, gain: 0.6 })
      this.g.camera.jolt(0.06)
      return
    }
    // Crash through a gun hand.
    if (t.armed && (id !== 'fists' || last) && Math.random() < 0.55) combat.disarm(t)
    const punch = combat.mods.punch
    t.strike(damage, F, power, (last && (!armed || t.health < 60)) || punch, zone)
    if (punch) {
      P.copy(t.pos)
        .setY(t.pos.y + 0.8)
        .addScaledVector(F, 0.6)
      combat.blasts.explode(P, 3.4, 0.7, 'player')
    }
    const heavy = id === 'bat' || id === 'hockey' || id === 'lathi'
    const blow = isBlade(id)
      ? 'bladeHit'
      : id === 'bat' || id === 'hockey'
        ? 'batHit'
        : heavy
          ? 'lathi'
          : last
            ? 'kick'
            : zone === 'chest'
              ? 'punchBody'
              : 'punch'
    sound.play(blow, { at: t.pos })
    this.g.camera.jolt(0.1 + power * 0.14)
    this.g.hitStop(0.045 + power * 0.04)
    P.copy(t.pos).setY(t.pos.y + (zone === 'chest' ? 1.05 : 1.5))
    for (let i = 0; i < 4; i++)
      this.g.fleet.effects.puff('dust', P.x, P.y, P.z, 0.1, 0, 0.7, 0, 1.1)
    combat.marked(t)
    if (id !== 'fists' || last) player.vel.multiplyScalar(0.4)
    this.g.police.struck(t)
  }

  /** With nobody in reach, a swing can still smash a vehicle's window or dent it. */
  private things(range: number) {
    const { player, fleet, combat, sound } = this.g
    P.copy(player.pos).setY(player.pos.y + 1.15)
    F.set(Math.sin(player.heading), 0, Math.cos(player.heading))
    P.addScaledVector(F, Math.min(1, range * 0.55))
    for (const v of fleet.all) {
      if (v.wrecked || v.position.distanceToSquared(P) > 40) continue
      const l = LOCAL.copy(P).sub(v.position).applyQuaternion(Q.copy(v.quaternion).invert())
      if (Math.abs(l.x) > v.spec.size.x / 2 + 0.3 || Math.abs(l.z) > v.spec.size.z / 2 + 0.3)
        continue
      const pane = v.paneAt(l.setY(v.spec.size.y * 0.7))
      if (pane && combat.current !== 'fists') combat.smash(v, pane)
      v.damage(combat.current === 'fists' ? 0.004 : 0.018, P)
      sound.play('crashSmall', { at: P, gain: 0.5 })
      this.g.camera.jolt(0.12)
      return
    }
  }

  /** A blow is on its way to the hero. Crowd and gang fighters report every swing. */
  incoming(n: Npc, contact: number) {
    this.coming = { n, at: this.g.time + contact }
  }

  /** Answers a blow that is about to land, or one you stopped cold: they go down and lose their weapon. */
  private counter() {
    const { time, player, sound, combat } = this.g
    const c = this.coming
    const o = this.open
    const n =
      o && time < o.until && o.n.alive
        ? o.n
        : c && c.n.alive && c.at > time - 0.02 && c.at - time < COUNTER
          ? c.n
          : null
    if (!n || n.pos.distanceTo(player.pos) > 2.3 || n.downFor > 0) return false
    this.coming = this.open = null
    this.queued = false
    player.heading = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z)
    this.struckAt = time
    this.busyUntil = time + 0.45
    this.next = time + 0.6
    this.dodgeUntil = time + 0.5
    this.foe = n
    this.reach = 0.95
    const bare = combat.current === 'fists'
    const blow = act('counter', bare ? 'punchR' : 'swing')
    const contact = (ACTIONS[blow].contact ?? 0.18) * 0.85
    player.person.play(blow, { rate: (ACTIONS[blow].rate ?? 1) * 1.18 })
    sound.play('whoosh', { at: player.pos, rate: 1.2 })
    this.g.later(contact, () => {
      if (!n.alive || n.downFor > 0) return
      F.copy(n.pos).sub(player.pos).setY(0).normalize()
      combat.disarm(n)
      n.strike(spec(combat.current).damage * 1.7, F, 1, true, 'head')
      sound.play(bare ? 'punch' : 'lathi', { at: n.pos })
      this.g.hitStop(0.12)
      this.g.camera.jolt(0.3)
      combat.marked(n)
      this.g.police.struck(n)
    })
    return true
  }
  private dodgeUntil = -9

  /** Decides what a blow does when it reaches you. Returns the share of damage that gets through. */
  meet(n: Npc) {
    const { time, player, sound, input } = this.g
    if (time < this.dodgeUntil) return 0
    if (!input.held('aim') || player.stunned > 0 || player.state !== 'foot') return 1
    const a = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z) - player.heading
    if (Math.cos(a) < 0.1) return 1
    const { combat } = this.g
    if (!spec(combat.current).class.startsWith('melee')) return 0.8
    F.copy(n.pos).sub(player.pos).setY(0).normalize()
    if (time - this.guardAt < PERFECT) {
      // Guard up at the last instant: they bounce off and stand open.
      n.stunned = n.person.stagger(F, 0.5, 'head')
      this.open = { n, until: time + 0.9 }
      this.g.hitStop(0.09)
      sound.play(combat.current === 'fists' ? 'punch' : 'lathi', { at: player.pos, rate: 1.5 })
      this.g.camera.jolt(0.16)
      return 0
    }
    player.person.play('hit', { upper: true })
    player.push(-F.x * 0.12, -F.z * 0.12)
    sound.play('punch', { at: player.pos, gain: 0.5, rate: 1.25 })
    this.g.camera.jolt(0.1)
    return 0.15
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

  /** Takes hold of someone's collar. */
  private grab() {
    const { player, time, sound } = this.g
    const n = this.pick(1.9)
    if (!n || n.team === 'friend') return false
    this.grip = { n, until: time + 3.6, knees: 0, choke: false }
    this.foe = n
    this.busyUntil = time + 0.2
    this.next = time + 0.3
    this.struckAt = time
    player.heading = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z)
    n.person.stop()
    n.person.guard = false
    sound.play('grab', { at: player.pos })
    this.g.police.struck(n)
    return true
  }

  /** Silent, from behind: an arm round the neck until they go limp. */
  private takedown(n: Npc) {
    const { player, time } = this.g
    this.grip = { n, until: time + 1.35, knees: 0, choke: true }
    this.foe = n
    this.struckAt = time - 3
    this.next = time + 1.7
    n.person.stop()
    player.heading = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z)
  }

  private hold(dt: number) {
    const { grip } = this
    if (!grip) return
    const { player, time, input, sound, combat } = this.g
    const { n } = grip
    if (!n.alive || n.gone || n.downFor > 0 || player.state !== 'foot' || player.stunned > 0) {
      this.letGo()
      return
    }
    // They stand where your hands are, facing you, or facing away in a choke.
    const h = player.heading
    const far = grip.choke ? 0.36 : 0.52
    P.set(player.pos.x + Math.sin(h) * far, n.pos.y, player.pos.z + Math.cos(h) * far)
    const k = Math.min(1, dt * 14)
    n.pos.x += (P.x - n.pos.x) * k
    n.pos.z += (P.z - n.pos.z) * k
    n.speed = 0
    n.stunned = Math.max(n.stunned, 0.12)
    n.turn(grip.choke ? h : h + Math.PI, dt, 14)
    const chest = n.person.bone('spine').getWorldPosition(P)
    const [sx, sz] = [Math.cos(h), -Math.sin(h)]
    const up = grip.choke ? 0.2 : 0.12
    const wide = grip.choke ? 0.07 : 0.13
    const struggle = Math.sin(time * 17) * (grip.choke ? 0.02 : 0.008)
    player.person.grasp(
      GL.set(chest.x + sx * wide, chest.y + up + struggle, chest.z + sz * wide),
      GR.set(chest.x - sx * wide, chest.y + up - struggle, chest.z - sz * wide)
    )
    if (grip.choke) {
      n.person.crouch = time > grip.until - 0.75
      if (time < grip.until) return
      // Gone without a sound, so nobody is alerted.
      n.mood = 'dead'
      n.health = 0
      n.since = 0
      n.fall(F.set(-Math.sin(h) * 8, -10, -Math.cos(h) * 8))
      sound.play('bodyFall', { at: n.pos, gain: 0.3 })
      combat.marked(n)
      this.g.stats.takedowns = (this.g.stats.takedowns ?? 0) + 1
      this.letGo()
      return
    }
    if (input.hit('fire') && time > this.next && grip.knees < 3) {
      grip.knees++
      this.next = time + 0.55
      const blow = act('knee', 'kick')
      player.person.play(blow, { rate: 1.25 })
      this.g.later(0.16, () => {
        if (!n.alive || this.grip?.n !== n) return
        n.hurt(18, 'player', F.set(0, 5, 0))
        sound.play('punch', { at: n.pos })
        this.g.hitStop(0.05)
        this.g.camera.jolt(0.16)
        combat.marked(n)
        combat.disarm(n)
      })
    } else if (input.hit('reload') || time > grip.until || grip.knees >= 3) {
      if (grip.knees >= 3 && time < this.next - 0.2) return
      this.toss(n)
    }
  }

  /** Throws them the way you push, or straight ahead. */
  private toss(n: Npc) {
    const { player, input, camera, sound } = this.g
    const push = Math.hypot(input.moveX, input.moveY) > 0.3
    const a = push ? camera.yaw - Math.atan2(input.moveX, input.moveY) : player.heading
    player.heading = a
    player.person.play(act('throwOff', 'punchR'), { rate: 0.9 })
    this.letGo()
    F.set(Math.sin(a), 0.35, Math.cos(a))
    n.hurt(8, 'player')
    if (n.alive) n.fall(F.multiplyScalar(170))
    sound.play('whoosh', { at: player.pos, rate: 0.8 })
    this.g.camera.jolt(0.2)
    this.next = this.g.time + 0.5
  }

  private letGo() {
    if (!this.grip) return
    this.grip.n.person.crouch = false
    this.grip = null
    this.g.player.person.grasp(null, null)
  }

  /** A stamp or a downward blow on someone who is lying there. */
  private stomp(n: Npc) {
    const { player, time, sound, combat } = this.g
    const at = n.person.position
    player.heading = Math.atan2(at.x - player.pos.x, at.z - player.pos.z)
    const bare = combat.current === 'fists'
    const blow = act(bare ? 'stomp' : 'beatDown', bare ? 'kick' : 'swing')
    const contact = ACTIONS[blow].contact ?? 0.2
    player.person.play(blow)
    this.next = time + 0.62
    this.busyUntil = time + contact + 0.1
    // Steps in, so the foot comes down on them.
    this.foe = n
    this.reach = 0.55
    sound.play('whoosh', { at: player.pos })
    this.g.later(contact, () => {
      if (!n.alive || n.gone) return
      n.hurt(spec(combat.current).damage * 0.8, 'player')
      sound.play(bare ? 'punch' : 'lathi', { at })
      this.g.camera.jolt(0.18)
      this.g.hitStop(0.05)
      this.g.fleet.effects.puff('dust', at.x, at.y + 0.1, at.z, 0.4, 0, 0.4, 0, 0.8)
      combat.marked(n)
      this.g.police.struck(n)
    })
  }

  /** The best person to hit: close, in front of you or your camera, and on their feet, or down when low is set. */
  private pick(range: number, calm = false, low = false) {
    const { player, crowd, input, camera } = this.g
    const moving = Math.hypot(input.moveX, input.moveY) > 0.3
    let best: Npc | null = null
    let score = 1e9
    for (const n of crowd.all) {
      if (
        !n.alive ||
        n.downFor > 0 !== low ||
        n.person.isChild ||
        n.team === 'friend' ||
        this.g.seats.has(n) ||
        (n.mood === 'scripted' && n.team === 'civilian' && !calm)
      )
        continue
      const at = low ? n.person.position : n.pos
      const d = at.distanceTo(player.pos)
      if (d > range || Math.abs(at.y - player.pos.y) > 1.2) continue
      const a = Math.atan2(at.x - player.pos.x, at.z - player.pos.z)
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
}

const LOCAL = new THREE.Vector3()
const Q = new THREE.Quaternion()
const GL = new THREE.Vector3()
const GR = new THREE.Vector3()
