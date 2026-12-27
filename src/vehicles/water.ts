import { type Env, type Frame, GRAVITY } from './body'
import type { Tuning } from './specs'
import type { Input, VehicleKind } from './types'
import type { Drive } from './wheels'

/** Small swell that boats ride. t is seconds. */
export const swell = (x: number, z: number, t: number) =>
  Math.sin(x * 0.42 + t * 1.25) * 0.02 +
  Math.sin(z * 0.31 - t * 0.95 + x * 0.12) * 0.024 +
  Math.sin((x + z) * 0.9 + t * 2.1) * 0.011

/** Boats: five floats hold the hull up, a propeller pushes the stern, and speed lifts the bow. */
export class Hull implements Drive {
  steer = 0
  rpm = 0
  gear = 'N'
  slip = 0
  braking = false
  reversing = false
  afloat = false
  time = 0
  /** The engine's pull as the hull feels it, so the bow lifts for a moment when you open the throttle. */
  private surge = 0
  private readonly points: [number, number][]

  constructor(
    private readonly env: Env,
    readonly frame: Frame,
    private readonly tuning: Tuning,
    readonly top: number,
    private readonly line: number,
    size: { x: number; z: number },
    private readonly kind: VehicleKind
  ) {
    const [x, z] = [size.x * 0.36, size.z * 0.38]
    this.points = [
      [x, z],
      [-x, z],
      [x, -z],
      [-x, -z],
      [0, 0]
    ]
  }

  step(h: number, input: Input, parked: boolean, boost: number) {
    const { frame: b, env } = this
    const { p, l, u, f, v, w, com } = b
    this.time += h
    const speed = b.speed
    let wet = 0
    const here = env.water(p.x, p.z)
    for (const [x, z] of this.points) {
      const y = this.line
      const [px, py, pz] = [
        p.x + l.x * x + u.x * y + f.x * z,
        p.y + l.y * x + u.y * y + f.y * z,
        p.z + l.z * x + u.z * y + f.z * z
      ]
      // The bow can reach over the bank while the boat lies in shallow water. Without this it would sink to its seats.
      const top = Math.max(here, env.water(px, pz))
      if (top === -Infinity) continue
      const deep = top + swell(px, pz, this.time) - py
      if (deep < -0.45) continue
      wet++
      const vy = v.y + w.z * (px - com.x) - w.x * (pz - com.z)
      const m = b.mass / this.points.length
      const lift = Math.min(3.2, Math.max(0, 1 + deep * 2.6)) * GRAVITY * m - vy * m * 2.4
      b.impulse(0, lift * h, 0, px, py, pz)
    }
    this.afloat = wet > 1
    const throttle = parked ? 0 : input.throttle
    const pull = this.tuning.pull * (1 + boost * 0.35)
    if (this.afloat) {
      const share = wet / this.points.length
      const flat = Math.hypot(f.x, f.z) || 1
      const [fx, fz] = [f.x / flat, f.z / flat]
      const [lx, lz] = [fz, -fx]
      const along = v.x * fx + v.z * fz
      const across = v.x * lx + v.z * lz
      // Reverse gear stops a moving boat harder than it drives one backwards.
      const back = along > 0.5 ? 0.9 : 0.5
      const push = throttle * (throttle < 0 ? back : 1) * pull * b.mass * share
      const drag =
        Math.sign(along) * (this.tuning.pull / this.top ** 2) * along * along * b.mass +
        along * b.mass * 0.02
      const side = across * b.mass * (parked ? 0.6 : 1.5)
      const force = (push - drag * share) * h
      b.centre(fx * force - lx * side * h, 0, fz * force - lz * side * h)
      // The rudder only bites with water moving past it.
      const flow = Math.min(1, Math.abs(along) / 5 + Math.max(0, throttle) * 0.45)
      const rate = this.kind === 'tourBoat' ? 0.42 : 0.95
      this.steer += (-input.steer * 0.5 * (parked ? 0 : 1) - this.steer) * Math.min(1, h * 10)
      const most = Math.min(rate, 8.5 / Math.max(1, Math.abs(along)))
      const turn = this.steer * 2 * most * flow * (along < -0.3 ? -1 : 1)
      b.spin(0, (turn - b.about(u)) * Math.min(1, h * (this.kind === 'tourBoat' ? 2.6 : 6)), 0)
      const plane = Math.min(1, Math.max(0, along / this.top - 0.12) * 2.2)
      const nose = Math.asin(Math.max(-1, Math.min(1, f.y)))
      const lean = Math.asin(Math.max(-1, Math.min(1, -l.y)))
      const quick = this.kind === 'tourBoat' ? 0.3 : 1
      const hump = Math.sin(Math.min(1, along / this.top / 0.75) * Math.PI) * 0.06
      const wantNose =
        (plane * 0.045 + Math.max(0, hump)) * quick +
        (Math.max(0, throttle) - this.surge * 0.6) * 0.05 * quick
      const wantLean = turn * plane * 0.34 * quick
      b.spin(
        -((wantNose - nose) * 12 - b.about(l) * -3) * h,
        0,
        -((wantLean - lean) * 14 + b.about(f) * 4) * h
      )
      // Planing hulls ride higher and slap over the swell.
      b.centre(0, plane * quick * b.mass * GRAVITY * 0.16 * h, 0)
      this.slip = Math.min(1, Math.abs(across) / 5)
    } else {
      b.spin(-b.about(l) * 0.4 * h, -b.about(u) * 0.4 * h, -b.about(f) * 0.4 * h)
      this.slip = 0
    }
    this.braking = throttle < 0 && speed > 0.5
    this.reversing = throttle < 0 && speed <= 0.5
    const want = parked
      ? 0
      : 0.14 + Math.abs(throttle) * 0.55 + Math.min(0.3, (Math.abs(speed) / this.top) * 0.3)
    this.surge += (want - this.surge) * Math.min(1, h * 2.4)
    this.rpm += (want - this.rpm) * Math.min(1, h * 7)
    this.gear = parked
      ? 'P'
      : throttle < 0 && speed < 0.5
        ? 'R'
        : Math.abs(throttle) < 0.05 && Math.abs(speed) < 0.5
          ? 'N'
          : 'F'
    if (!this.afloat) return
  }
}
