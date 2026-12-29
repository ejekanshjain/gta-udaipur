import type RAPIER from '@dimforge/rapier3d-compat'
import { GROUP } from '../game/physics'
import { type Env, type Frame, GRAVITY, RAY } from './body'
import type { Part } from './models'
import type { Tuning } from './specs'
import type { Input } from './types'

/** How far above the hub each suspension ray starts. */
const REACH = 0.32

export interface Wheel {
  /** Index of the drawn part, or -1. */
  part: number
  x: number
  z: number
  r: number
  front: boolean
  driven: boolean
  /** Share of the weight it carries at rest. */
  share: number
  /** How far the spring lets the wheel drop when it leaves the ground. */
  sag: number
  /** Metres of spring travel used. 0 is standing still on flat ground. */
  squash: number
  load: number
  touching: boolean
  /** 0 grips, 1 slides. */
  slip: number
  spin: number
  /** Where the tyre meets the ground. */
  at: { x: number; y: number; z: number }
  loose: number
  /** How much faster the tyre's surface runs than the road, in m/s, while the engine overpowers it. */
  whirl: number
  /** Shot out: it grips badly and drags. */
  flat: boolean
  /** Metres rolled since it burst. After some of them the rubber is gone and the rim grinds on the road. */
  rolled: number
}

/** Metres that a burst tyre lasts before the rim touches the road. */
export const SHRED = 60

export interface Drive {
  /** Current road-wheel angle. Positive turns left. */
  steer: number
  rpm: number
  gear: string
  slip: number
  braking: boolean
  reversing: boolean
}

/** Springs, tyres, and engine for anything that rolls on three or more wheels. Two-wheelers build on it. */
export class Wheels implements Drive {
  readonly wheels: Wheel[]
  steer = 0
  rpm = 0
  gear = 'N'
  slip = 0
  braking = false
  reversing = false
  grounded = 0
  /** Metres between the axles. */
  readonly base: number
  protected readonly drag: number
  /** Metres from the centre of mass to the front axle. */
  private readonly nose: number
  /** Set to stop the parking brake holding a slow vehicle, as a plane needs. */
  free = false
  /** Share of its power the engine still gives, and how far bent steering pulls to the left, in radians. */
  vigour = 1
  bias = 0
  /** A wall touches this side: 1 is left. Front wheels turned hard into it would only hold the vehicle there. */
  fence = 0
  /** Hardest knock from the road since someone last read it, in m/s of spring travel. */
  thump = 0
  /** Seconds left of a gear change, while the engine is off the wheels. */
  shift = 0
  private cog = 1
  private stuck = 0
  private still = 0

  constructor(
    protected readonly world: RAPIER.World,
    protected readonly env: Env,
    readonly frame: Frame,
    readonly tuning: Tuning,
    readonly top: number,
    parts: Part[],
    /** Height of the centre of mass. */
    protected readonly high: number
  ) {
    const list = parts
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.name.startsWith('wheel') && !p.name.startsWith('wheelT'))
    const zs = list.map(({ p }) => p.pivot[2])
    const front = Math.max(...zs)
    const rear = Math.min(...zs)
    this.base = Math.max(0.6, front - rear)
    const mid = (front + rear) / 2
    this.wheels = list.map(({ p, i }) => ({
      part: i,
      x: p.pivot[0],
      z: p.pivot[2],
      r: (p.box[4] - p.box[1]) / 2,
      front: p.pivot[2] > mid,
      driven: tuning.drive === 'all' || p.pivot[2] > mid === (tuning.drive === 'front'),
      share: 0,
      sag: GRAVITY / (2 * Math.PI * tuning.spring) ** 2,
      squash: 0,
      load: 0,
      touching: false,
      slip: 0,
      spin: 0,
      at: { x: 0, y: 0, z: 0 },
      loose: 0,
      whirl: 0,
      flat: false,
      rolled: 0
    }))
    // Source models are a little lopsided. Matching each axle's two sides stops them pulling off the road.
    for (const w of this.wheels) {
      const axle = this.wheels.filter(o => Math.abs(o.z - w.z) < 0.25)
      const wide = axle.reduce((sum, o) => sum + Math.abs(o.x), 0) / axle.length
      const round = axle.reduce((sum, o) => sum + o.r, 0) / axle.length
      const at = axle.reduce((sum, o) => sum + o.z, 0) / axle.length
      for (const o of axle) {
        // A two-wheeler's tyres run in one line, or it would pull to one side.
        o.x = axle.length > 1 ? Math.sign(o.x) * wide : 0
        o.r = round
        o.z = at
      }
    }
    // The centre of mass sits over the body's origin, so nearer axles carry more.
    const f = this.wheels.filter(w => w.front)
    const r = this.wheels.filter(w => !w.front)
    const zf = f.reduce((s, w) => s + w.z, 0) / f.length
    const zr = r.reduce((s, w) => s + w.z, 0) / r.length
    const onFront = Math.min(0.75, Math.max(0.12, (tuning.ahead - zr) / (zf - zr)))
    for (const w of f) w.share = onFront / f.length
    for (const w of r) w.share = (1 - onFront) / r.length
    const roll = 0.12
    this.nose = zf - tuning.ahead
    this.drag = Math.max(1e-4, (tuning.power / top - roll) / (top * top))
  }

  /** The driver's hands, from -1 to 1. A held key winds the wheel on over a few frames, and letting go unwinds it faster. */
  protected hand = 0
  /** How quickly the hands wind on, against a car, and the extra angle that covers the slip of the tyres. */
  protected readonly wrist: number = 1
  protected readonly slack: number = SLACK

  /** Moves the hands and returns the front wheel angle they ask for: whatever makes the tightest bend this vehicle can take. */
  protected hands(h: number, input: Input, speed: number, loose: number) {
    const t = this.tuning
    const v = Math.max(1, Math.abs(speed))
    const to = Math.max(-1, Math.min(1, input.steer))
    const back = to * this.hand < 0 || Math.abs(to) < Math.abs(this.hand)
    this.hand += clamp(to - this.hand, (back ? 13 : Math.max(4.6, 8.8 - v * 0.17) * this.wrist) * h)
    // The first moments of a press turn gently, more so at speed. A tap is a small correction and a hold is a bend.
    // The stick of a controller already knows small from large, so it only gets the gentle start near its middle.
    const soft = Math.abs(this.hand) ** (1 + Math.min(CURVE, v * 0.06))
    // Below about 45 km/h there is a little more to give, for street corners. On the highway there is a little less.
    const pace = 1 + 0.15 * share((19 - v) / 7) - 0.18 * share((v - 20) / 7)
    const bend = t.bend * (1 - t.loose * loose * LOOSE) * pace
    return (
      -Math.sign(this.hand) *
      soft *
      Math.min(t.lock, Math.atan((this.base * bend) / (v * v)) + this.slack)
    )
  }

  /** Casts each wheel to the ground and pushes the body up. */
  protected springs(h: number) {
    const { frame: b, tuning: t, wheels, world } = this
    const { p, u, l, f, v, w, com } = b
    const omega = 2 * Math.PI * t.spring
    this.grounded = 0
    RAY.dir.x = -u.x
    RAY.dir.y = -u.y
    RAY.dir.z = -u.z
    for (const i of wheels) {
      const y = i.r + REACH
      const o = RAY.origin
      o.x = p.x + l.x * i.x + u.x * y + f.x * i.z
      o.y = p.y + l.y * i.x + u.y * y + f.y * i.z
      o.z = p.z + l.z * i.x + u.z * y + f.z * i.z
      const hit = world.castRayAndGetNormal(
        RAY,
        y + i.sag,
        true,
        undefined,
        GROUP.rayWorld,
        undefined,
        b.body
      )
      i.touching = false
      i.load = 0
      if (!hit || hit.normal.x * u.x + hit.normal.y * u.y + hit.normal.z * u.z < 0.25) {
        // A hanging wheel drops to the end of its spring.
        i.squash += (-i.sag - i.squash) * Math.min(1, h * 9)
        continue
      }
      const d = hit.timeOfImpact
      // A kerb, a pothole, or a speed bump moves the spring faster than any bend does.
      if (i.squash > -i.sag * 0.9) this.thump = Math.max(this.thump, (y - d - i.squash) / h)
      i.squash = y - d
      i.touching = true
      this.grounded++
      i.at.x = o.x - u.x * d
      i.at.y = o.y - u.y * d
      i.at.z = o.z - u.z * d
      const [rx, ry, rz] = [i.at.x - com.x, i.at.y - com.y, i.at.z - com.z]
      const [vx, vy, vz] = [
        v.x + w.y * rz - w.z * ry,
        v.y + w.z * rx - w.x * rz,
        v.z + w.x * ry - w.y * rx
      ]
      const n = hit.normal
      const into = -(vx * n.x + vy * n.y + vz * n.z)
      const m = b.mass * i.share
      let push = m * omega * omega * (i.squash + i.sag)
      push += 2 * (into > 0 ? t.damp : t.damp * 1.35) * m * omega * into
      // Bump stops keep the body off the tyres.
      if (i.squash > 0.09) push += m * omega * omega * 7 * (i.squash - 0.09)
      i.load = Math.min(Math.max(0, push), m * GRAVITY * 7)
      b.impulse(n.x * i.load * h, n.y * i.load * h, n.z * i.load * h, i.at.x, i.at.y, i.at.z)
      i.loose = this.env.firm ? 1 - this.env.firm(i.at.x, i.at.z) : 0
      NORMALS[wheels.indexOf(i)] = n
    }
  }

  step(h: number, input: Input, parked: boolean, boost: number) {
    const { frame: b, tuning: t, wheels } = this
    const speed = b.speed
    const { u, l, f, v, w, com } = b
    this.springs(h)

    // Pedals: the same key brakes and then reverses, as in most driving games.
    const idle = parked || (!this.free && Math.abs(input.throttle) < 0.03 && Math.abs(speed) < 0.9)
    let drive = 0
    let brake = 0
    if (parked) brake = 1
    else if (input.throttle > 0) {
      if (speed < -0.6) brake = input.throttle
      else drive = input.throttle
    } else if (input.throttle < 0) {
      if (speed > 0.6) brake = -input.throttle
      else drive = input.throttle * 0.8
    } else if (idle) brake = 1
    this.braking = brake > 0.05 && !parked
    this.reversing = !parked && (drive < 0 || speed < -0.6)
    // Held against the handbrake at a standstill, the engine spins the wheels on the spot.
    const burn = !parked && input.handbrake && drive > 0.5 && Math.abs(speed) < 4
    const cap = drive < 0 ? 8.5 : this.top * (0.55 + 0.45 * this.vigour) * (1 + boost * 0.12)
    const pull =
      (this.shift > 0 ? 0.25 : 1) *
      this.vigour *
      this.gentle(speed, drive) *
      Math.min(t.pull, (t.power * (1 + boost * 0.5)) / Math.max(1, Math.abs(speed))) *
      // A dropped clutch hits harder than a steady pull.
      (1 + (drive > 0 ? t.kick * Math.max(0, 1 - Math.abs(speed) / 9) : 0))
    const fade = Math.min(1, Math.max(0, (cap * 1.03 - Math.abs(speed)) / (cap * 0.04)))
    const engine = drive * pull * fade * b.mass

    const side = v.x * l.x + v.y * l.y + v.z * l.z
    const drift = Math.abs(speed) > 5 ? Math.atan2(side, Math.abs(speed)) : 0
    if (!parked) {
      const loose = wheels.reduce((n, i) => n + i.loose, 0) / wheels.length
      let want = this.hands(h, input, speed, loose) + (speed > 2 ? this.bias : 0)
      if (speed > 2) {
        // The front tyres never turn further from their own path than where they grip best. So they can't plough
        // wide in a bend, they pull the car straight on release, and they point into a slide by themselves.
        const path = Math.atan2(side + b.about(u) * this.nose, speed)
        const most = PEAK + 0.1 * loose + Math.max(0, 6 - speed) * 0.12
        want = Math.max(path - most, Math.min(path + most, want))
      }
      if (want * this.fence > 0) want = clamp(want, 0.05)
      this.steer += clamp(Math.max(-t.lock, Math.min(t.lock, want)) - this.steer, 9 * h)
    }

    const motors = wheels.reduce((s, i) => s + (i.driven && i.touching ? 1 : 0), 0) || 1
    const [cs, sn] = [Math.cos(this.steer), Math.sin(this.steer)]
    const high = this.high * t.level
    let worst = 0
    for (let k = 0; k < wheels.length; k++) {
      const i = wheels[k]
      if (!i.touching) {
        i.slip = 0
        i.whirl = 0
        if (i.driven && drive) i.spin += drive * 40 * h
        else i.spin += (speed / i.r) * h
        continue
      }
      const n = NORMALS[k]
      // Rolling direction on the ground plane, then left across it.
      const [ax, ay, az] = i.front
        ? [f.x * cs + l.x * sn, f.y * cs + l.y * sn, f.z * cs + l.z * sn]
        : [f.x, f.y, f.z]
      const dn = ax * n.x + ay * n.y + az * n.z
      let [fx, fy, fz] = [ax - n.x * dn, ay - n.y * dn, az - n.z * dn]
      const fl = 1 / Math.hypot(fx, fy, fz)
      fx *= fl
      fy *= fl
      fz *= fl
      const [lx, ly, lz] = [n.y * fz - n.z * fy, n.z * fx - n.x * fz, n.x * fy - n.y * fx]
      const [rx, ry, rz] = [i.at.x - com.x, i.at.y - com.y, i.at.z - com.z]
      const [vx, vy, vz] = [
        v.x + w.y * rz - w.z * ry,
        v.y + w.z * rx - w.x * rz,
        v.z + w.x * ry - w.y * rx
      ]
      const roll = vx * fx + vy * fy + vz * fz
      const slide = vx * lx + vy * ly + vz * lz
      const m = b.mass * i.share
      const grip = t.grip * (1 - t.loose * i.loose) * (i.flat ? 0.6 : 1) * i.load
      const locked = input.handbrake && !i.front && !parked && !(burn && i.driven)
      // Tyres hold better sideways than they pull, and the rear pair holds a little better than the front, so the tail stays put.
      const hold =
        ((grip * (1 - t.loose * i.loose * LOOSE)) / (1 - t.loose * i.loose)) *
        (i.front ? SIDE : locked ? 1 : SIDE * 1.15)
      const angle = Math.atan2(Math.abs(slide), Math.abs(roll) + 0.7)
      const peak = PEAK + 0.1 * i.loose
      const bite =
        angle < peak ? Math.sin((angle / peak) * 1.5708) : 1 - Math.min(0.2, (angle - peak) * 0.35)
      // Never push harder than it takes to stop the slide in one step, or parked cars would tremble.
      const stop = (m / h) * 0.8
      let across =
        -Math.sign(slide) * Math.min(hold * bite, Math.abs(slide - GRAVITY * h * ly) * stop)
      if (Math.abs(slide) < 0.3) across = clamp(-(slide - GRAVITY * h * ly) * stop, hold)
      let along = i.driven && !locked ? engine / motors : 0
      // At town speeds and above, the electronics hold the power back to what the tyre can take.
      if (speed > (t.drive === 'front' ? 5 : 11)) along = clamp(along, grip * 0.92)
      const asked = Math.abs(along)
      if (asked > grip * 0.96 || i.whirl > 0.3 || (burn && i.driven)) {
        // The tyre breaks loose. A sliding tyre pulls less, so the engine runs away until it finds grip again.
        along = Math.sign(along || 1) * Math.min(burn ? grip * 0.12 : grip * 0.9, asked + 0.01)
        const spare = burn ? 6 : (asked - grip * 0.9) / (b.mass / motors) / 0.14
        const calm = speed > (t.drive === 'front' ? 5 : 11) ? 14 : 0
        i.whirl += (spare - i.whirl * 0.8 - calm) * h
        i.whirl = Math.max(0, Math.min(burn ? 13 : 9, i.whirl))
        across *= 1 - 0.4 * Math.min(1, i.whirl / 6)
      } else i.whirl = 0
      if (burn && i.front && !i.driven) along = clamp(-(roll - GRAVITY * h * fy) * stop, grip)
      if (brake > 0 || locked) {
        const force = locked
          ? grip * 0.75
          : t.brake * b.mass * i.share * brake * (i.front ? 1.12 : 0.88)
        along += clamp(-(roll - GRAVITY * h * fy) * stop, Math.min(force, grip * 1.05))
      }
      if (locked) across *= t.slide
      if (i.flat && Math.abs(roll) > 0.5) along -= Math.sign(roll) * m * 1.1
      const total = Math.hypot(along, (across * grip) / Math.max(hold, 1e-6))
      let over = 0
      if (total > grip && grip > 0) {
        over = Math.min(1, (total / grip - 1) * 1.4)
        const k2 = grip / total
        along *= k2
        across *= k2
      }
      const skid = Math.abs(slide) > 1.4 ? Math.min(1, Math.max(0, (angle - peak) * 3.2)) : 0
      i.slip = Math.max(
        over * (Math.abs(roll) > 1 || drive ? 1 : 0),
        Math.min(1, i.whirl / 5),
        skid,
        locked && Math.abs(roll) > 1.5 ? 0.9 : 0
      )
      worst = Math.max(worst, i.slip)
      const lift = high
      b.impulse(
        (fx * along + lx * across) * h,
        (fy * along + ly * across) * h,
        (fz * along + lz * across) * h,
        i.at.x + u.x * lift,
        i.at.y + u.y * lift,
        i.at.z + u.z * lift
      )
      i.spin += locked ? 0 : ((roll + i.whirl * Math.sign(drive)) / i.r) * h
      if (i.flat) i.rolled += Math.abs(roll) * h
    }
    this.slip += (worst - this.slip) * Math.min(1, h * (worst > this.slip ? 30 : 12))

    // Rolling and air resistance set the top speed.
    if (this.grounded && !idle) {
      const coast = drive === 0 ? 0.45 : 0
      const s = Math.hypot(v.x, v.y, v.z)
      if (s > 0.1) {
        const r = Math.min((0.12 + coast + this.drag * s * s) * b.mass * h, s * b.mass * 0.5) / s
        b.centre(-v.x * r, -v.y * r, -v.z * r)
      }
    }
    // The engine also carries part of the weight up a hill, or front wheels would only spin on the steepest lanes.
    if (this.grounded > 1 && drive * f.y > 0.04) {
      const k = Math.abs(drive) * fade * b.mass * GRAVITY * f.y * CLIMB * h
      b.centre(f.x * k, f.y * k, f.z * k)
    }
    // Once the handbrake is off, the body turns no faster than the wheels ask for, so you can always drive out of a slide.
    if (!input.handbrake && !parked && this.grounded > 1) {
      const yaw = b.about(u)
      const ask = (speed * Math.tan(this.steer)) / this.base
      const more = Math.abs(yaw) - Math.abs(ask) * (yaw * ask > 0 ? 1 : 0) - 0.35
      const wild = Math.max(0, more) + (yaw * drift < 0 ? Math.max(0, Math.abs(drift) - 0.25) : 0)
      if (wild > 0) b.spin(0, -yaw * Math.min(1, wild * 7 * h), 0)
      // Power pulls a sliding car round to where its nose points.
      if (drive > 0.2 && Math.abs(side) > 1.5) {
        const k = Math.min(1, 1.1 * h) * drive * b.mass * side
        b.centre(-l.x * k, 0, -l.z * k)
        const fwd = Math.abs(k) * 0.55
        b.centre(f.x * fwd, 0, f.z * fwd)
      }
    }
    // The clutch bites at once: the first metre comes quicker than the engine alone would give it.
    if (this.grounded > 1 && drive && !burn) this.shove(drive, speed, h)
    // The handbrake throws the tail out the way you steer, until the slide carries itself. Long vehicles swing slower.
    if (input.handbrake && !parked && speed > 5 && this.grounded > 1) {
      const more = -this.hand * FLICK * Math.min(1, 3.2 / this.base) - b.about(u)
      if (more * this.hand < 0 && Math.abs(drift) < 0.45) b.spin(0, more * Math.min(1, 5 * h), 0)
    }
    this.balance(h, input, parked)
    this.engine(h, speed, Math.abs(drive), parked)
    this.settle(h, idle)
  }

  /** Share of the pull that a light machine gives now. Two-wheelers and rickshaws build up over the first 45 km/h. */
  protected gentle(speed: number, drive: number) {
    const { ease } = this.tuning
    if (ease === 1 || drive <= 0) return 1
    const hill = share(this.frame.f.y * 6)
    const pace = Math.abs(speed)
    // The first step comes at full strength, so the key answers at once.
    const first = share((2.2 - pace) / 1.4)
    return Math.min(1, ease + (1 - ease) * Math.max(hill, first, share(pace / 11 - 0.2)))
  }

  /** Extra push along the nose in the first moments of a pull, which fades out by walking speed. */
  protected shove(drive: number, speed: number, h: number) {
    const { f, mass } = this.frame
    const k = drive * this.tuning.pull * SHOVE * share(1 - Math.abs(speed) / 4) * mass * h
    this.frame.centre(f.x * k, f.y * k, f.z * k)
  }

  /** Keeps small bumps from flipping the car, damps tumbling, and rights it when it's stuck on its roof. */
  protected balance(h: number, input: Input, parked: boolean) {
    const { frame: b } = this
    const lean = Math.asin(Math.max(-1, Math.min(1, b.l.y)))
    const { tip } = this.tuning
    if (this.grounded < this.wheels.length && b.u.y > 0.25 && Math.abs(lean) > tip) {
      // Where the driver's weight catches the vehicle: an inner wheel may lift, but it never goes over by itself.
      const back = (Math.abs(lean) - tip) * 130 + 1.1
      b.spin(0, 0, -(Math.sign(lean) * Math.min(26, back) + b.about(b.f) * 7) * h)
    }
    if (!this.grounded) {
      const k = Math.min(1, 0.6 * h)
      b.spin(-b.about(b.l) * k, -b.about(b.u) * k, -b.about(b.f) * k)
      if (!parked && b.u.y > 0) b.spin(input.throttle * 0.9 * h, -input.steer * 0.7 * h, 0)
    }
    const slow = Math.hypot(b.v.x, b.v.y, b.v.z) < 1.6
    const wants = !parked && (Math.abs(input.throttle) > 0.1 || Math.abs(input.steer) > 0.1)
    this.stuck = b.u.y < 0.4 && slow && wants ? this.stuck + h : Math.max(0, this.stuck - h)
    if (this.stuck > 1.2) {
      // Roll back over the nearer side, with a hop to clear the ground.
      const over = Math.sign(b.l.y || 1)
      if (b.v.y < 1.2) b.centre(0, b.mass * GRAVITY * 1.25 * h, 0)
      b.spin(0, 0, (-over * 3.4 - b.about(b.f)) * Math.min(1, h * 8))
      if (b.u.y > 0.35) this.stuck = 0
    }
  }

  protected engine(h: number, speed: number, pedal: number, parked: boolean) {
    const n = this.tuning.gears
    const v = Math.abs(speed)
    if (parked) {
      this.gear = 'P'
      this.rpm += (0 - this.rpm) * Math.min(1, h * 4)
      return
    }
    // Gears are spaced so that lower ones are short. A gear holds on a little below its range, so it never hunts.
    const end = (g: number) => this.top * (g / n) ** 1.35
    this.shift -= h
    while (this.cog < n && v > end(this.cog)) {
      this.cog++
      if (pedal > 0.3) this.shift = 0.09 + 0.16 * Math.min(1, 30 / this.top)
    }
    while (this.cog > 1 && v < end(this.cog - 1) * 0.86) this.cog--
    const gear = this.cog
    const low = gear > 1 ? end(gear - 1) * 0.62 : 0
    const high = end(gear)
    const turn = 0.16 + 0.84 * Math.min(1, Math.max(0, (v - low * 0.6) / (high - low * 0.6)))
    const want = v < 1.5 ? 0.16 + pedal * 0.5 : Math.max(0.16, turn * (0.72 + 0.28 * pedal))
    // Between gears the revs fall off, and spinning wheels let them run up.
    const free = this.shift > 0 ? -0.22 : this.slip * pedal * 0.4
    this.rpm += (Math.max(0.16, Math.min(1, want + free)) - this.rpm) * Math.min(1, h * 15)
    this.gear = this.reversing ? 'R' : v < 0.4 && pedal < 0.05 ? 'N' : String(gear)
  }

  /** Lets a vehicle that has stopped go to sleep, so it costs nothing and can't creep. */
  protected settle(h: number, idle: boolean) {
    const { frame: b } = this
    const v = Math.hypot(b.v.x, b.v.y, b.v.z)
    const w = Math.hypot(b.w.x, b.w.y, b.w.z)
    this.still =
      idle && v < 0.12 && w < 0.12 && (this.grounded > 1 || b.u.y < 0.5) ? this.still + h : 0
    if (this.still > 0.5) {
      this.still = 0
      ZERO.x = ZERO.y = ZERO.z = 0
      b.body.setLinvel(ZERO, false)
      b.body.setAngvel(ZERO, false)
      b.body.sleep()
    }
  }
}

const NORMALS: { x: number; y: number; z: number }[] = []
/** Slip angle where a tyre grips best, extra angle that covers it, and how much better tyres hold sideways. */
const PEAK = 0.14
const SLACK = 0.05
/** How much gentler the first moments of a press are at speed than a straight line would be. */
const CURVE = 0.5
const SIDE = 1.6
/** Share of a loose surface's grip loss that counts sideways. Dirt costs traction and braking first, or nothing would turn off the road. */
const LOOSE = 0.3
/** Share of a hill's pull that never reaches the tyres while you drive up it. */
const CLIMB = 0.6
/** Share of the engine's pull that the clutch adds at a standstill, and how fast the handbrake swings the tail, in rad/s. */
const SHOVE = 0.8
const FLICK = 1.9
const ZERO = { x: 0, y: 0, z: 0 }
const share = (v: number) => Math.max(0, Math.min(1, v))
const clamp = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v))

/** How far a stopped two-wheeler tips towards the foot its rider puts down, in radians. */
export const REST_LEAN = 0.075

/** Motorcycles and scooters: two wheels in line, held up by balance instead of width. */
export class Bike extends Wheels {
  /** Lean to the left in radians. */
  lean = 0
  /** Down after a crash, until someone picks it up. */
  fallen = false
  private rear = 0
  // A two-wheeler leans instead of slipping, so its bars need no extra angle. With it, a light touch already gave a full turn.
  protected readonly wrist = 0.95
  protected readonly slack = 0.01

  step(h: number, input: Input, parked: boolean, boost: number) {
    const { frame: b, tuning: t, wheels } = this
    const { u, l, f, v, com } = b
    if (this.fallen) {
      this.grounded = 0
      this.slip = 0
      this.rpm *= 1 - Math.min(1, h * 3)
      super.balance(h, input, true)
      this.settle(h, true)
      return
    }
    const speed = b.speed
    this.springs(h)
    let drive = 0
    let brake = 0
    if (parked) brake = 1
    else if (input.throttle > 0) {
      if (speed < -0.6) brake = input.throttle
      else drive = input.throttle
    } else if (input.throttle < 0) {
      if (speed > 0.5) brake = -input.throttle
      else drive = input.throttle * 0.45
    }
    const idle = parked || (Math.abs(input.throttle) < 0.03 && Math.abs(speed) < 0.7)
    if (idle) brake = 1
    this.braking = brake > 0.05 && !parked
    this.reversing = drive < 0 || speed < -0.6
    const cap = drive < 0 ? 2.2 : this.top * (0.55 + 0.45 * this.vigour) * (1 + boost * 0.1)
    const fade = Math.min(1, Math.max(0, (cap * 1.03 - Math.abs(speed)) / (cap * 0.05)))
    const pull =
      (this.shift > 0 ? 0.25 : 1) *
      this.vigour *
      this.gentle(speed, drive) *
      Math.min(
        t.pull * (1 + boost * 0.3),
        (t.power * (1 + boost * 0.4)) / Math.max(1, Math.abs(speed))
      )

    const wheelOn = wheels.filter(i => i.touching).length
    const loose = wheels.reduce((s, i) => s + (i.touching ? i.loose : 0), 0) / Math.max(1, wheelOn)
    let want = parked ? 0.35 : this.hands(h, input, speed, loose)
    if (!parked && want * this.fence > 0) want = clamp(want, 0.03)
    this.steer += clamp(want - this.steer, (parked ? 4 : 9) * h)
    const grip = t.grip * (1 - t.loose * loose) * GRAVITY
    const rearOn = wheels.some(i => !i.front && i.touching)
    const frontOn = wheels.some(i => i.front && i.touching)

    // Turn rate the front wheel asks for, held within what the tyres can take.
    const ask = (speed * Math.tan(this.steer)) / this.base
    const most = (t.bend * (1 - t.loose * loose * LOOSE)) / Math.max(1.5, Math.abs(speed))
    const turn = Math.max(-most, Math.min(most, ask))
    let burn = false
    if (wheelOn) {
      const kick = input.handbrake && !parked && Math.abs(speed) > 4 ? 1.5 : 1
      // It turns about the vertical, whatever the lean.
      const more = (turn * kick - b.w.y) * Math.min(1, h * (frontOn ? 24 : 4))
      b.spin(more * l.y, more * u.y, 0)
      // Side grip cancels the slide. A locked rear wheel lets the tail step out.
      const flat = Math.hypot(l.x, l.z) || 1
      const [lx, lz] = [l.x / flat, l.z / flat]
      const slide = v.x * lx + v.z * lz
      const hold =
        ((grip * (1 - t.loose * loose * LOOSE)) / (1 - t.loose * loose)) *
        SIDE *
        (input.handbrake && !parked ? 0.36 : 1) *
        b.mass *
        h
      const across = clamp(-slide * b.mass * 0.7, hold)
      // Pushing at the tyres is what balances the lean, as on a real bike.
      const g = this.high
      b.impulse(lx * across, 0, lz * across, com.x - u.x * g, com.y - u.y * g, com.z - u.z * g)
      const long = Math.hypot(f.x, f.z) || 1
      const [fx, fz] = [f.x / long, f.z / long]
      const slope = f.y / long
      // With the front brake held, power spins the rear wheel on the spot.
      burn = input.handbrake && !parked && drive > 0.5 && Math.abs(speed) < 3
      let force = rearOn && !burn ? drive * pull * fade * b.mass : 0
      if (force) this.shove(drive, speed, h)
      const roll = v.x * fx + v.z * fz
      const stopping = Math.max(brake * t.brake, input.handbrake && !parked ? t.brake * 0.55 : 0)

      if (stopping)
        force += clamp(
          (-(roll - GRAVITY * h * slope) * b.mass * 0.8) / h,
          Math.min(stopping, grip) * b.mass
        )
      const slow = drive === 0 && !idle ? 0.35 : 0
      force -=
        Math.sign(roll) *
        Math.min(
          (0.1 + slow + this.drag * roll * roll) * b.mass,
          (Math.abs(roll) * b.mass * 0.5) / h
        )
      // Pushing below the centre of mass dips the front under braking and lifts it under power.
      const low = this.high * 0.32
      b.impulse(
        fx * force * h,
        slope * force * h,
        fz * force * h,
        com.x - u.x * low,
        com.y - u.y * low,
        com.z - u.z * low
      )
      const spare = Math.abs(slide) > 1.2 ? Math.min(1, Math.abs(slide) / 4) : 0
      // On loose ground a full throttle spins the rear wheel at launch.
      const claw = drive > 0.9 && loose > 0.5 && speed < 6 ? 0.55 : 0
      this.rear = burn
        ? 1
        : Math.max(spare, claw, input.handbrake && !parked && Math.abs(roll) > 2 ? 0.8 : 0)
    } else this.rear = 0
    this.slip += (this.rear - this.slip) * Math.min(1, h * 12)
    for (const i of wheels) {
      i.slip = i.front ? 0 : this.rear
      i.spin +=
        (burn && !i.front ? 38 : input.handbrake && !i.front && !parked ? 0 : speed / i.r) * h
    }

    // Balance: lean into the turn, stand on the side stand when parked, and rest on the rider's left foot at a stop until the throttle opens.
    this.lean = Math.asin(clamp(-l.y, 1))
    const target = parked
      ? 0.14
      : clamp(
          Math.atan((speed * turn) / GRAVITY) +
            (Math.abs(speed) < 1 ? -input.steer * 0.05 : 0) +
            REST_LEAN * Math.max(0, 1 - Math.abs(speed) / 0.9 - Math.abs(input.throttle)),
          0.78
        )
    if (wheelOn || b.u.y > 0.3) {
      const rate = b.about(f)
      b.spin(0, 0, -((target - this.lean) * 170 + rate * 24) * h)
    }
    // With boost held, full throttle lifts the front wheel near 20 degrees, and hard braking lifts the rear.
    const nose = Math.asin(clamp(f.y, 1))
    if (boost > 0 && drive > 0.6 && rearOn && speed > 1.5 && speed < 25)
      b.spin(-((0.36 - nose) * 70 + b.about(l) * 5) * h, 0, 0)
    else if (boost > 0 && brake > 0.6 && !parked && frontOn && speed > 4)
      b.spin(-((-0.42 - nose) * 60 + b.about(l) * 6) * h, 0, 0)
    else if (!frontOn && rearOn) b.spin(3.2 * h, 0, 0)
    if (!wheelOn) {
      const k = Math.min(1, 1.6 * h)
      // The rider brings the wheels in line with the flight, so jumps end on the tyres.
      const path = clamp(Math.atan2(v.y, Math.max(2, Math.abs(speed))) * 0.6, 0.5)
      const tip = parked ? 0 : input.throttle * 0.8 + (nose - path) * 5
      b.spin(-b.about(l) * k + tip * h, -b.about(u) * k, 0)
    } else b.spin((turn * l.y - b.about(l)) * Math.min(1, 1.2 * h), 0, 0)
    this.engine(h, speed, Math.abs(drive), parked)
    this.settle(h, idle)
  }
}
