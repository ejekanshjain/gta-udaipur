import * as THREE from 'three'
import type { Game } from './game'
import type { Npc } from './npc'
import type { WeaponId } from './store'
import { spec } from './weapons/data'

interface Fighter {
  weapon: WeaponId
  awake: boolean
  fireAt: number
  /** Side to circle or strafe towards. */
  drift: number
  driftAt: number
  /** Reeling from a hit until this time. */
  reelAt: number
  /** Where a gunman hides, and where he steps out to shoot. */
  cover: { x: number; z: number; px: number; pz: number } | null
  coverAt: number
  /** Shoots while true, and keeps his head down while false. */
  out: boolean
  turnAt: number
  /** Hands up and out of the fight. */
  gaveUp: boolean
  /** Has already decided whether to give up when alone and hurt. */
  asked: boolean
}

const P = new THREE.Vector3()
const Q = new THREE.Vector3()
/** How many may swing at once, and how many may shoot at once. The rest circle or keep down. */
const SWINGERS = 2
const SHOOTERS = 2

/** Mission enemies. Brawlers surround you and take turns. Gunmen find cover, step out, and fire in bursts. */
export class Gang {
  private readonly all = new Map<Npc, Fighter>()
  private readonly close: Npc[] = []
  private blowAt = 0

  constructor(private readonly g: Game) {}

  add(n: Npc, weapon: WeaponId) {
    const f: Fighter = {
      weapon,
      awake: false,
      fireAt: 0,
      drift: Math.random() < 0.5 ? 1 : -1,
      driftAt: 0,
      reelAt: 0,
      cover: null,
      coverAt: 0,
      out: true,
      turnAt: 0,
      gaveUp: false,
      asked: false
    }
    this.all.set(n, f)
    n.onHurt = () => {
      f.reelAt = this.g.time + 0.55
      f.drift = -f.drift
      f.cover = null
      if (n.alive) this.consider(n, f)
      // Hurting one alerts everyone near.
      for (const [m] of this.all) if (m.pos.distanceTo(n.pos) < 30) this.wake(m)
    }
  }

  wake(n: Npc) {
    const f = this.all.get(n)
    if (!f || f.awake || !n.alive) return
    f.awake = true
    f.fireAt = this.g.time + 0.9 + Math.random() * 1.2
    n.person.stop()
    n.mood = 'hunt'
  }

  /** They lost their weapon and fight on with their fists. */
  disarmed(n: Npc) {
    const f = this.all.get(n)
    if (f) {
      f.weapon = 'fists'
      f.cover = null
    }
  }

  /** The last one standing may throw the weapon down instead of dying for it. */
  private consider(n: Npc, f: Fighter) {
    if (f.asked || f.gaveUp || n.health > 32) return
    for (const [m, o] of this.all)
      if (m !== n && m.alive && !o.gaveUp && m.pos.distanceTo(n.pos) < 45) return
    f.asked = true
    if (Math.random() < 0.45) return
    f.gaveUp = true
    this.g.combat.disarm(n)
    n.person.stop()
    n.person.guard = n.person.crouch = false
    n.person.lookAt(null)
    n.mood = 'scripted'
    this.g.later(0.5, () => {
      if (!n.alive || n.downFor > 0) return
      n.person.play('handsUp', { loop: true })
      this.g.talk.react(n, 'scared') || this.g.talk.cry(n, 'gasp')
    })
  }

  /** Whether someone has surrendered. Missions count them as beaten. */
  surrendered(n: Npc) {
    return !!this.all.get(n)?.gaveUp
  }

  isAwake(n: Npc) {
    return !!this.all.get(n)?.awake
  }

  remove(n: Npc) {
    this.all.delete(n)
  }

  update(dt: number) {
    const { player, time } = this.g
    const { close } = this
    close.length = 0
    let shooting = 0
    for (const [n, f] of this.all) {
      if (n.gone) {
        this.all.delete(n)
        continue
      }
      if (!this.ready(n, f)) continue
      if (!n.armed) close.push(n)
      else if (f.out) shooting++
    }
    close.sort((a, b) => a.pos.distanceToSquared(player.pos) - b.pos.distanceToSquared(player.pos))
    for (const [n, f] of this.all) {
      if (!this.ready(n, f)) continue
      if (player.state === 'dead' || time < f.reelAt) {
        n.person.crouch = false
        n.person.stop('aim')
        n.halt(dt)
      } else if (n.armed) shooting = this.shoot(n, f, shooting, dt)
      else this.brawl(n, f, close.indexOf(n), dt)
    }
  }

  private ready(n: Npc, f: Fighter) {
    return f.awake && !f.gaveUp && n.alive && n.downFor === 0 && !this.g.seats.has(n)
  }

  /** The nearest two swing. The others circle just out of reach and wait for an opening. */
  private brawl(n: Npc, f: Fighter, rank: number, dt: number) {
    const { player, time, crowd } = this.g
    const p = player.pos
    const d = n.pos.distanceTo(p)
    if (rank < SWINGERS || d > 7) {
      if (d > 1.45) {
        n.moveTo(p.x, p.z, d > 5 ? 5.1 : 2.8, dt)
        return
      }
      n.halt(dt)
      n.face(p.x, p.z, dt)
      // One blow at a time, with a breath between, so you can read and answer each of them.
      if (time < this.blowAt) return
      this.blowAt = time + 0.8 + Math.random() * 0.8
      if (f.weapon !== 'fists') crowd.swing(n, Math.min(22, spec(f.weapon).damage * 0.27), 'swing')
      else crowd.swing(n, 6, Math.random() < 0.25 ? 'kick' : undefined)
      return
    }
    if (time > f.driftAt) {
      f.driftAt = time + 1.6 + Math.random() * 2
      if (Math.random() < 0.35) f.drift = -f.drift
    }
    const a = Math.atan2(n.pos.x - p.x, n.pos.z - p.z) + f.drift * 0.45
    const [x, z] = [p.x + Math.sin(a) * 3.5, p.z + Math.cos(a) * 3.5]
    if (this.g.solidAt(x, z, n.pos.y)) f.drift = -f.drift
    this.sidle(n, x, z, 1.7, dt)
  }

  /** Steps sideways or back while still facing the player. */
  private sidle(n: Npc, x: number, z: number, speed: number, dt: number) {
    const p = this.g.player.pos
    const dx = x - n.pos.x
    const dz = z - n.pos.z
    const d = Math.hypot(dx, dz)
    n.face(p.x, p.z, dt)
    n.speed = 0
    if (d < 0.1) return d
    const k = Math.min(1, (speed * dt) / d)
    const [nx, nz] = [n.pos.x + dx * k, n.pos.z + dz * k]
    if (this.g.solidAt(nx + (dx / d) * 0.3, nz + (dz / d) * 0.3, n.pos.y)) return 0
    n.pos.x = nx
    n.pos.z = nz
    // The legs move although the body does not turn into the step.
    n.speed = speed * 0.8
    return d
  }

  /** Looks for a wall corner near a gunman that hides him from the player. */
  private hide(n: Npc) {
    const { g } = this
    const p = g.player.pos
    const from = Math.random() * 6.28
    for (let i = 0; i < 9; i++) {
      const a = from + (i / 9) * Math.PI * 2
      const r = 3 + (i % 3) * 3
      const [x, z] = [n.pos.x + Math.sin(a) * r, n.pos.z + Math.cos(a) * r]
      if (g.solidAt(x, z, n.pos.y) || Math.hypot(x - p.x, z - p.z) < 8) continue
      Q.set(x, n.pos.y, z)
      if (g.clearView(Q, p)) continue
      const b = Math.atan2(p.x - x, p.z - z)
      for (const side of [1.5, -1.5]) {
        const [px, pz] = [x + Math.cos(b) * side, z - Math.sin(b) * side]
        if (!g.solidAt(px, pz, n.pos.y) && g.clearView(Q.set(px, n.pos.y, pz), p))
          return { x, z, px, pz }
      }
    }
    return null
  }

  /** Runs one gunman for a frame. Returns how many are shooting now. */
  private shoot(n: Npc, f: Fighter, shooting: number, dt: number) {
    const { g } = this
    const { player, time } = g
    const d = n.pos.distanceTo(player.pos)
    const clear = d < 48 && g.clearView(n.pos, player.pos)
    // An empty gun sends him back behind the wall.
    const loading = g.combat.loading(n)
    if (loading && f.out) {
      f.out = false
      shooting--
      f.turnAt = time + 1.6
    }
    n.person.crouch = !f.out && (!!f.cover || loading) && n.speed < 2.6
    if (time > f.turnAt) {
      if (f.out) {
        f.out = false
        shooting--
        f.turnAt = time + 1 + Math.random() * 1.3
      } else if (shooting < SHOOTERS) {
        f.out = true
        shooting++
        f.turnAt = time + 2 + Math.random() * 2
        f.fireAt = Math.max(f.fireAt, time + 0.45)
      }
    }
    if (time > f.coverAt && !f.cover && d < 34) {
      f.coverAt = time + 2.5 + Math.random() * 2
      f.cover = this.hide(n)
    }
    // Give a corner up once the player walks round it.
    if (
      f.cover &&
      (d > 40 || (!f.out && clear && Math.hypot(n.pos.x - f.cover.x, n.pos.z - f.cover.z) < 0.6))
    )
      f.cover = null
    if (f.cover) {
      const [x, z] = f.out ? [f.cover.px, f.cover.pz] : [f.cover.x, f.cover.z]
      const left = Math.hypot(n.pos.x - x, n.pos.z - z)
      if (left > 2.2) {
        n.person.stop('aim')
        n.moveTo(x, z, 4.6, dt)
        return shooting
      }
      this.sidle(n, x, z, 2.4, dt)
      if (!f.out) {
        n.person.stop('aim')
        // Now and then he sticks the gun round the corner without looking.
        if (!loading && d < 26 && time > f.fireAt && left < 0.6) {
          f.fireAt = time + 2.5 + Math.random() * 4
          if (Math.random() < 0.35) g.combat.npcShoot(n, 0)
        }
        return shooting
      }
    } else if (!clear || d > 30) {
      n.person.stop('aim')
      n.moveTo(player.pos.x, player.pos.z, 4.6, dt)
      return shooting
    } else {
      if (time > f.driftAt) {
        f.driftAt = time + 1.4 + Math.random() * 2.4
        f.drift = Math.random() < 0.25 ? 0 : -f.drift || 1
      }
      // Strafe, and back off from someone too close.
      const back = d < 7 ? 1 : 0
      const h = n.heading
      const [sx, sz] = [
        Math.cos(h) * f.drift - Math.sin(h) * back,
        -Math.sin(h) * f.drift - Math.cos(h) * back
      ]
      if (f.drift || back) this.sidle(n, n.pos.x + sx, n.pos.z + sz, f.out ? 1.5 : 2.6, dt)
      else {
        n.halt(dt)
        n.face(player.pos.x, player.pos.z, dt)
      }
    }
    if (!n.person.playing('aim')) n.person.play('aim', { loop: true, upper: true })
    n.person.lookAt(P.copy(player.pos).setY(player.pos.y + 1.2))
    if (f.out && clear && time > f.fireAt) {
      f.fireAt =
        time +
        (spec(f.weapon).auto ? 0.1 : Math.max(0.6, spec(f.weapon).gap)) +
        Math.random() * (Math.random() < 0.2 ? 1.8 : 0.5)
      g.combat.npcShoot(n, 0.42)
    }
    return shooting
  }
}
