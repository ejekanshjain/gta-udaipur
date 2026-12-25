import type RAPIER from '@dimforge/rapier3d-compat'
import { type Env, type Frame, GRAVITY } from './body'
import type { Part } from './models'
import type { Tuning } from './specs'
import type { Input } from './types'
import { type Drive, Wheels } from './wheels'

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const NONE: Input = {
  throttle: 0,
  steer: 0,
  handbrake: false,
  up: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  boost: false
}
/** Wing area that gives a take-off speed near 85 km/h, and the angle where the wing lets go. */
const WING = 25
const STALL = 0.27

/** A light aeroplane. Throttle keys move the power lever, pitch above 0 lifts the nose, and roll above 0 banks right. */
export class Plane extends Wheels {
  /** Power lever, 0 to 1. */
  lever = 0
  /** Angle between the nose and the direction of flight. */
  angle = 0
  stalled = false
  private readonly ground: Input = { ...NONE }
  propeller = 0

  constructor(
    world: RAPIER.World,
    env: Env,
    frame: Frame,
    tuning: Tuning,
    top: number,
    parts: Part[],
    high: number
  ) {
    super(world, env, frame, tuning, top, parts, high)
    for (const w of this.wheels) w.driven = false
  }

  step(h: number, input: Input, parked: boolean, boost: number) {
    const b = this.frame
    const { v, f, u, l } = b
    const speed = b.speed
    const g = this.ground
    // On the wheels, the brake key slows the plane once the lever is closed.
    g.throttle = 0
    g.steer = clamp(input.steer + input.yaw, -1, 1)
    g.handbrake = false
    const taxi = this.grounded > 0 && input.throttle < 0 && this.lever < 0.05 && speed > 0.3
    g.throttle = taxi ? -1 : 0
    this.free = this.lever > 0.03
    super.step(h, g, parked, 0)
    if (!parked) this.lever = clamp(this.lever + input.throttle * h * 0.55, 0, 1)
    else this.lever = Math.max(0, this.lever - h)

    const air = Math.hypot(v.x, v.y, v.z)
    const dynamic = 0.5 * 1.06 * air * air
    const [vf, vu, vl] = [
      speed,
      v.x * u.x + v.y * u.y + v.z * u.z,
      v.x * l.x + v.y * l.y + v.z * l.z
    ]
    this.angle = air > 3 ? Math.atan2(-vu, Math.max(0.1, vf)) : 0
    const a = this.angle
    let lift = clamp(0.32 + 5 * a, -0.9, 0.32 + 5 * STALL)
    this.stalled = this.grounded === 0 && a > STALL && air > 5
    if (a > STALL) lift = Math.max(0.45, lift - (a - STALL) * 5.5)
    // Braking on the runway spoils the lift, so the wheels carry the weight and can bite.
    if (taxi) lift *= 0.2
    const force = dynamic * WING * lift
    b.centre(u.x * force * h, u.y * force * h, u.z * force * h)
    // In the air the same key opens the flaps, or the plane would glide over any field you pick.
    // They fold away near the landing speed, so holding the key cannot drop you out of the sky.
    const slows = this.grounded === 0 && input.throttle < 0 && this.lever < 0.05
    const flaps = slows ? 0.08 * clamp((air - 28) / 16, 0, 1) : 0
    const drag = dynamic * WING * (0.024 + flaps + 0.045 * lift * lift + (a > STALL ? 0.25 : 0))
    if (air > 0.5)
      b.centre((-v.x / air) * drag * h, (-v.y / air) * drag * h, (-v.z / air) * drag * h)
    // The keel stops the plane flying sideways.
    const skid = clamp(-vl * b.mass * 0.9, -b.mass * 9, b.mass * 9) * clamp(air / 25, 0, 1)
    b.centre(l.x * skid * h, l.y * skid * h, l.z * skid * h)
    const thrust =
      this.tuning.pull *
      (1 + boost * 0.3) *
      this.lever *
      b.mass *
      (1 - clamp(vf / this.top, 0, 1.2) ** 2 * 0.72)
    b.centre(f.x * thrust * h, f.y * thrust * h, f.z * thrust * h)

    const bite = clamp((air / 32) ** 2, 0, 1)
    if (this.grounded < 2 || air > 14) {
      const roll = clamp(input.roll || input.steer, -1, 1)
      const bank = Math.asin(clamp(-l.y, -1, 1))
      // Left alone, the nose holds the path that keeps the plane level in the turn.
      // A dive with the stick released pulls out gently.
      const path = Math.asin(clamp(v.y / Math.max(1, air), -1, 1))
      const load = 1 + clamp(-path * 1.6 - 0.12, 0, 1.6)
      const weight = (load * b.mass * GRAVITY) / Math.max(0.35, Math.cos(bank))
      const need = clamp(weight / Math.max(1, dynamic * WING), 0, 1.5)
      const trim = clamp((need - 0.32) / 5, -0.08, 0.2)
      const pitchRate =
        input.pitch * 0.95 +
        (Math.abs(input.pitch) < 0.05 && this.grounded === 0 ? (trim - a) * 3 : 0) -
        (this.stalled ? 0.7 : 0)
      const turn = air > 12 ? (GRAVITY * Math.tan(clamp(bank, -1.1, 1.1))) / air : 0
      // It leans up to about 60 degrees, so a held key never turns a beginner on their back.
      const room = clamp((0.95 - Math.atan2(l.y, u.y) * Math.sign(roll)) / 0.35, -1, 1)
      const rollRate = this.grounded
        ? 0
        : roll * 1.5 * room - (Math.abs(roll) < 0.05 ? -bank * 0.35 : 0)
      const k = Math.min(1, h * 5.5) * bite
      b.spin(
        (-pitchRate - Math.abs(turn * Math.sin(bank)) - b.about(l)) * k,
        (turn * Math.cos(bank) - input.yaw * 0.5 + vl * 0.03 - b.about(u)) * k * 0.8,
        (rollRate - b.about(f)) * k
      )
    }
    this.rpm += ((parked ? 0 : 0.2 + this.lever * 0.8) - this.rpm) * Math.min(1, h * 2)
    this.propeller += (this.rpm * 62 + vf * 0.15) * h
    this.gear = `${Math.round(this.lever * 100)}%`
  }

  /** What keeps a car off its side would also keep a flying plane from leaning into a turn. */
  protected balance(h: number, input: Input, parked: boolean) {
    if (this.grounded || this.frame.speed < 14) super.balance(h, input, parked)
  }
}

/** A light helicopter that hovers by itself when you let go. */
export class Copter implements Drive {
  steer = 0
  rpm = 0
  gear = 'N'
  slip = 0
  braking = false
  reversing = false
  rotor = 0
  /** Rotor speed, 0 to 1. It lifts above about 0.8. */
  spool = 0

  constructor(
    readonly frame: Frame,
    readonly top: number
  ) {}

  /** Speeds the rotor up, or lets it run down when nobody flies. */
  wind(h: number, parked: boolean) {
    this.spool = clamp(this.spool + (parked ? -0.16 : 0.24) * h, 0, 1)
    this.rotor += this.spool ** 1.5 * 34 * h
    if (parked) this.rpm = this.spool * 0.8
  }

  step(h: number, input: Input, parked: boolean, boost: number, touching: boolean, height: number) {
    const b = this.frame
    const { v, f, u, l } = b
    this.wind(h, parked)
    this.rpm =
      this.spool * (0.82 + 0.18 * Math.min(1, Math.abs(input.up) + Math.abs(input.throttle)))
    this.gear = parked ? 'P' : 'F'
    const power = clamp((this.spool - 0.72) / 0.2, 0, 1)
    if (power <= 0 || (touching && input.up <= 0.05 && Math.abs(v.y) < 0.6)) return
    const flat = Math.hypot(f.x, f.z) || 1
    const [fx, fz] = [f.x / flat, f.z / flat]
    const [lx, lz] = [fz, -fx]
    const fast = this.top * (boost ? 1 : 0.72)
    const ahead = clamp(input.throttle - input.pitch, -0.45, 1) * fast
    const across = -clamp(input.roll, -1, 1) * fast * 0.4
    // Descents ease off near the ground, so holding the key ends in a soft landing.
    const climb =
      input.up < 0 ? Math.max(input.up * 8, -Math.max(1, height * 0.6)) : Math.min(1, input.up) * 11
    const [ex, ez] = [fx * ahead + lx * across - v.x, fz * ahead + lz * across - v.z]
    const most = 8.5
    const gain = Math.min(1, most / Math.max(1e-3, Math.hypot(ex, ez) * 0.75)) * 0.75
    const [ax, az] = [ex * gain, ez * gain]
    const ay = clamp((climb - v.y) * 2.8, -9, 9)
    b.centre(ax * b.mass * h * power, (ay + GRAVITY) * b.mass * h * power, az * b.mass * h * power)
    // The body tilts the way it accelerates, and leans into its cruise.
    const push = ax * fx + az * fz
    const shove = ax * lx + az * lz
    const cruise = (v.x * fx + v.z * fz) / this.top
    const wantNose = clamp(-push * 0.045 - cruise * 0.13, -0.42, 0.34)
    const wantLean = clamp(shove * 0.05 + (-input.steer - input.yaw) * cruise * 0.35, -0.5, 0.5)
    const nose = Math.asin(clamp(f.y, -1, 1))
    const lean = Math.asin(clamp(-l.y, -1, 1))
    const turn = -clamp(input.yaw + input.steer, -1, 1) * 1.25
    this.steer = turn * 0.3
    const k = Math.min(1, h * 6) * power
    b.spin(
      -((wantNose - nose) * 3.2 + b.about(l)) * k,
      (turn - b.about(u)) * k * 0.7,
      -((wantLean - lean) * 3.2 + b.about(f)) * k
    )
  }
}
