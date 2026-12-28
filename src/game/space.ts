import type { Game } from './game'
import type { Npc } from './npc'

/** How far from the hero bodies still make room for each other, and the most that count at once. */
const REACH = 55
const MOST = 320
/** Seconds that someone looks ahead for a body in their way. */
const AHEAD = 1.7
/** Half the width of a grown person, and of a child. */
export const WIDE = 0.25
const SMALL = 0.17

/**
 * Where everybody and everything that people walk round stands now: people, the hero, animals, handcarts,
 * vehicles on the move, and the things of street scenes. The crowd fills it once a frame, and walkers ask it which way is clear.
 */
export class Space {
  private readonly x = new Float32Array(MOST)
  private readonly y = new Float32Array(MOST)
  private readonly z = new Float32Array(MOST)
  private readonly r = new Float32Array(MOST)
  private readonly vx = new Float32Array(MOST)
  private readonly vz = new Float32Array(MOST)
  private readonly who: (Npc | null)[] = Array(MOST).fill(null)
  private n = 0
  /** Where the bodies end that belong to nobody in the crowd. Those never step aside. */
  private things = 0

  constructor(private readonly g: Game) {}

  private put(x: number, y: number, z: number, r: number, vx = 0, vz = 0, who: Npc | null = null) {
    const { player } = this.g
    if (this.n >= MOST || Math.abs(x - player.pos.x) > REACH || Math.abs(z - player.pos.z) > REACH)
      return
    const i = this.n++
    this.x[i] = x
    this.y[i] = y
    this.z[i] = z
    this.r[i] = r
    this.vx[i] = vx
    this.vz[i] = vz
    this.who[i] = who
  }

  /** A long body as two circles, such as a cow or a cart. */
  private long(x: number, y: number, z: number, h: number, half: number, r: number, v = 0) {
    const [s, c] = [Math.sin(h), Math.cos(h)]
    for (const k of [-half, half]) this.put(x + s * k, y, z + c * k, r, s * v, c * v)
  }

  fill() {
    const { player, crowd, animals, street, life, seats, fleet, view } = this.g
    this.n = 0
    for (const a of animals.all) {
      if (a.radius < 0.2) continue
      const { x, y, z } = a.position
      if (a.radius < 0.5)
        this.put(x, y, z, 0.26, Math.sin(a.heading) * a.speed, Math.cos(a.heading) * a.speed)
      else this.long(x, y, z, a.heading, a.radius * 0.55, a.radius * 0.5, a.speed)
    }
    for (const c of street.carts) this.long(c.at.x, c.at.y, c.at.z, c.heading, 0.4, 0.48)
    for (const s of life.scenes) this.props(s.things)
    for (const s of life.litter) this.props(s.things)
    this.things = this.n
    // Parked vehicles count as walls. The others are on their way, and people keep clear of where they will be.
    for (const v of fleet.all) {
      if (Math.abs(v.speed) <= 0.5) continue
      const { x, y, z } = v.position
      const { size } = v.spec
      const r = Math.min(1.1, size.x / 2)
      this.long(x, y, z, v.heading, size.z / 2 - r, r, v.speed)
      if (size.z > 3)
        this.put(x, y, z, r, Math.sin(v.heading) * v.speed, Math.cos(v.heading) * v.speed)
    }
    if (!player.inVehicle) {
      const { x, y, z } = player.pos
      this.put(x, y, z, WIDE, player.vel.x, player.vel.z)
      // Nobody walks up to the lens either, or a head fills the picture.
      const eye = view.camera.position
      if (Math.hypot(eye.x - x, eye.z - z) > 1.5 && Math.abs(eye.y - y - 1.5) < 1.5)
        this.put(eye.x, y, eye.z, 0.55, player.vel.x, player.vel.z)
    }
    for (const n of crowd.all) {
      if (!n.alive || n.downFor > 0 || seats.has(n)) continue
      const { x, y, z } = n.pos
      this.put(
        x,
        y,
        z,
        n.person.isChild ? SMALL : WIDE,
        Math.sin(n.heading) * n.speed,
        Math.cos(n.heading) * n.speed,
        n
      )
    }
  }

  private props(
    things: readonly { position: { x: number; y: number; z: number }; name: string }[]
  ) {
    for (const o of things)
      if (o.name !== 'ball') this.put(o.position.x, o.position.y, o.position.z, 0.3)
  }

  /**
   * How badly a walk at a velocity ends for someone: 0 when the way is clear, and up to 1 when they walk into a body
   * at once. gx and gz are where they are going, because whoever waits there is not in the way.
   */
  risk(n: Npc, vx: number, vz: number, gx: number, gz: number) {
    const { x, z } = n.pos
    const mine = n.person.isChild ? SMALL : WIDE
    let worst = 0
    for (let i = 0; i < this.n; i++) {
      const dx = this.x[i] - x
      const dz = this.z[i] - z
      if (dx > 9 || dx < -9 || dz > 9 || dz < -9) continue
      const who = this.who[i]
      if (who && (who === n || who === n.mate || who.mate === n)) continue
      const ux = this.vx[i] - vx
      const uz = this.vz[i] - vz
      const near = -(dx * ux + dz * uz)
      // They part already.
      if (near <= 0) continue
      const t = near / (ux * ux + uz * uz + 1e-6)
      if (t > AHEAD) continue
      const need = mine + this.r[i] + 0.1
      const miss = Math.hypot(dx + ux * t, dz + uz * t)
      if (miss > need || Math.abs(this.y[i] - n.pos.y) > 1.3) continue
      if (Math.hypot(this.x[i] - gx, this.z[i] - gz) < 0.5) continue
      worst = Math.max(worst, (1 - (t / AHEAD) * 0.7) * (0.35 + (0.65 * (need - miss)) / need))
    }
    return worst
  }

  /** Whether a body stands at a point already, so nobody else should. */
  taken(x: number, z: number, room: number) {
    for (let i = 0; i < this.n; i++)
      if (Math.hypot(this.x[i] - x, this.z[i] - z) < this.r[i] + room) return true
    return false
  }

  /** Eases someone out of animals and things they stand inside. */
  part(n: Npc) {
    const { x, y, z } = n.pos
    for (let i = 0; i < this.things; i++) {
      const dx = x - this.x[i]
      const dz = z - this.z[i]
      const need = this.r[i] + WIDE * 0.8
      if (dx > need || dx < -need || dz > need || dz < -need) continue
      const d = Math.hypot(dx, dz)
      if (d >= need || d < 0.01 || Math.abs(this.y[i] - y) > 1.2) continue
      const k = ((need - d) * 0.35) / d
      n.shove(dx * k, dz * k)
    }
  }
}
