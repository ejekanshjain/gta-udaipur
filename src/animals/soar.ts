import type * as THREE from 'three'
import type { Env } from './animal'
import type { Birds } from './flock'
import type { Sound } from './voice'

type Kind = 'kite' | 'parakeet' | 'crow' | 'egret'

/** Colours red, green, blue, and how much of the plumage pattern they hide, then size against a pigeon and wingbeats a second. */
const LOOK: Record<Kind, readonly [number, number, number, number, number, number]> = {
  kite: [0.3, 0.19, 0.11, 0.75, 3.7, 2.2],
  parakeet: [0.22, 0.75, 0.16, 1, 0.85, 7.5],
  crow: [0.075, 0.075, 0.09, 1, 1.45, 3.6],
  egret: [1.5, 1.5, 1.45, 1, 2.1, 2.8]
}

interface Bird {
  /** Place in the group: sideways, up, and back, in metres. */
  x: number
  y: number
  z: number
  clock: number
  /** How hard it flaps now, from 0 for a glide to 1. */
  effort: number
  own: number
}

/** Birds of one kind that fly together. */
interface Group {
  kind: Kind
  birds: Bird[]
  /** Circling groups turn about a point. The others cross the sky once. */
  circle: { x: number; z: number; r: number; spin: number } | null
  x: number
  y: number
  z: number
  heading: number
  speed: number
  left: number
  callAt: number
}

const TAU = Math.PI * 2

/** The birds overhead: kites that ride the warm air, parakeets that race home, crows, and lines of egrets. */
export class Soaring {
  onSound: ((id: Sound, at: THREE.Vector3) => void) | null = null
  /** Hour of the day, set by the game. */
  hour = 12
  private readonly groups: Group[] = []
  private wait = 2

  constructor(
    private readonly env: Env,
    private readonly at: THREE.Vector3
  ) {}

  private add(kind: Kind, eye: THREE.Vector3) {
    const a = Math.random() * TAU
    const away =
      kind === 'kite' ? 40 + Math.random() * 70 : kind === 'crow' ? 25 + Math.random() * 30 : 150
    const x = eye.x + Math.sin(a) * away
    const z = eye.z + Math.cos(a) * away
    const ground = this.env.ground(x, z)
    const n =
      kind === 'kite'
        ? 1 + Math.floor(Math.random() * 3)
        : kind === 'crow'
          ? 2 + Math.floor(Math.random() * 3)
          : kind === 'egret'
            ? 5 + Math.floor(Math.random() * 5)
            : 8 + Math.floor(Math.random() * 9)
    const round = kind === 'kite' || kind === 'crow'
    this.groups.push({
      kind,
      birds: Array.from({ length: n }, (_, i) => {
        const own = Math.random()
        // Egrets hold a loose V. Parakeets bunch up.
        const wing = i % 2 ? 1 : -1
        const rank = Math.ceil(i / 2)
        return kind === 'egret'
          ? {
              x: wing * rank * 1.5,
              y: own * 0.4,
              z: -rank * 1.7,
              clock: rank * 0.7,
              effort: 1,
              own
            }
          : {
              x: (Math.random() - 0.5) * (round ? 26 : 9),
              y: (Math.random() - 0.5) * (round ? 9 : 4),
              z: (Math.random() - 0.5) * (round ? 26 : 11),
              clock: own * TAU,
              effort: 0,
              own
            }
      }),
      circle: round
        ? {
            x,
            z,
            r: kind === 'kite' ? 16 + Math.random() * 20 : 11,
            spin: Math.random() < 0.5 ? 1 : -1
          }
        : null,
      x,
      y:
        ground +
        (kind === 'kite'
          ? 34 + Math.random() * 34
          : kind === 'crow'
            ? 12 + Math.random() * 7
            : kind === 'egret'
              ? 20
              : 15 + Math.random() * 8),
      z,
      heading: a + Math.PI + (Math.random() - 0.5) * 0.7,
      speed: kind === 'kite' ? 8 : kind === 'crow' ? 7.5 : kind === 'egret' ? 9 : 15,
      left: round ? 60 + Math.random() * 60 : 300 / (kind === 'egret' ? 9 : 15),
      callAt: 1 + Math.random() * 4
    })
  }

  update(dt: number, birds: Birds, eye: THREE.Vector3, ax: number, ay: number, az: number) {
    this.wait -= dt
    if (this.wait <= 0) {
      this.wait = 5 + Math.random() * 7
      const has = (k: Kind) => this.groups.some(g => g.kind === k)
      const { hour } = this
      const day = hour > 6.2 && hour < 18.8
      if (day && hour > 8 && hour < 17.5 && !has('kite')) this.add('kite', eye)
      else if (day && !has('crow')) this.add('crow', eye)
      else if (day && !has('parakeet') && Math.random() < 0.45) this.add('parakeet', eye)
      else if ((hour < 8.5 || hour > 16.5) && day && !has('egret') && Math.random() < 0.5)
        this.add('egret', eye)
    }
    for (let i = this.groups.length - 1; i >= 0; i--) {
      const g = this.groups[i]
      g.left -= dt
      const c = g.circle
      if (g.left < 0 || (c && Math.hypot(c.x - eye.x, c.z - eye.z) > 230)) {
        this.groups.splice(i, 1)
        continue
      }
      if (!c) {
        g.x += Math.sin(g.heading) * g.speed * dt
        g.z += Math.cos(g.heading) * g.speed * dt
      }
      this.draw(g, dt, birds, ax, ay, az)
      g.callAt -= dt
      if (g.callAt <= 0 && g.kind !== 'kite' && g.kind !== 'egret') {
        g.callAt = g.kind === 'crow' ? 4 + Math.random() * 9 : 2.2
        this.at.set(g.x, g.y, g.z)
        this.onSound?.(g.kind === 'crow' ? 'caw' : 'parakeet', this.at)
      }
    }
  }

  private draw(g: Group, dt: number, birds: Birds, ax: number, ay: number, az: number) {
    const [red, green, blue, plain, size, beat] = LOOK[g.kind]
    const s = Math.sin(g.heading)
    const c = Math.cos(g.heading)
    for (const b of g.birds) {
      const k = birds.next(1)
      if (k < 0) return
      const d = birds.buffer(1)
      let { x, y, z, heading } = g
      let bank = 0
      if (g.circle) {
        const r = g.circle.r + b.x * 0.4
        b.clock += dt
        const a = b.own * TAU + (b.clock * g.speed * g.circle.spin) / r
        x = g.circle.x + b.x + Math.sin(a) * r
        z = g.circle.z + b.z + Math.cos(a) * r
        y += b.y + Math.sin(b.clock * 0.13 + b.own * 7) * 3
        heading = a + (g.circle.spin * Math.PI) / 2
        bank = -g.circle.spin * 0.38
        b.effort +=
          ((Math.sin(b.clock * 0.6 + b.own * 20) > (g.kind === 'kite' ? 0.93 : 0.1) ? 1 : 0) -
            b.effort) *
          Math.min(1, dt * 3)
      } else {
        b.clock += dt
        const drift = Math.sin(b.clock * 1.3 + b.own * 9) * 0.5
        x += c * (b.x + drift) + s * b.z
        z += c * b.z - s * (b.x + drift)
        y += b.y + Math.sin(b.clock * 2.1 + b.own * 5) * 0.35
        b.effort +=
          ((Math.sin(b.clock * 1.7 + b.own * 11) > -0.5 ? 1 : 0.15) - b.effort) *
          Math.min(1, dt * 5)
      }
      const flap = b.clock * beat * TAU + b.own * TAU
      const amp = b.effort * (g.kind === 'kite' ? 0.45 : 0.75)
      d[k] = x - ax
      d[k + 1] = y - ay
      d[k + 2] = z - az
      d[k + 3] = heading
      d[k + 4] = Math.sin(flap) * amp + (1 - b.effort) * 0.12
      d[k + 5] = -Math.cos(flap) * amp * 0.7 - 0.05
      d[k + 6] = 0.04
      d[k + 7] = bank
      d[k + 8] = red
      d[k + 9] = green
      d[k + 10] = blue
      d[k + 11] = plain
      d[k + 12] = size
    }
  }
}
