/**
 * The guns that have a voice of their own, and fire. The minigun is a real burst with a pulse of recorded shots under it,
 * so it roars at 50 rounds a second and never turns into plain noise.
 */
import {
  add,
  filter,
  gain,
  type Mono,
  mono,
  noise,
  normalise,
  Rand,
  SR,
  saturate,
  speed
} from './dsp'
import { seamless } from './engines'
import { cuts, even, layer, report, sweep } from './sfx'

const r = new Rand(41)
/** Rounds a second of the minigun, which every loop is a whole number of. */
const RATE = 50

/** Adds src into a loop, wrapping what runs past its end back to the start. */
function wrap(x: Mono, src: Mono, at: number, g: number) {
  const o = Math.round(at * SR) + x.length
  for (let i = 0; i < src.length; i++) x[(o + i) % x.length] += src[i] * g
}

const roar = () => {
  const x = normalise(seamless(cuts('fxMinigun')[0].slice(0.5 * SR), 2.4, 0.5), 0.75)
  const shots = [...cuts('fxSmg'), ...cuts('fxRifle')].map(s =>
    normalise(filter(s.slice(0, 0.07 * SR), 'high', 120), 1)
  )
  const thud = sweep(0.05, 150, 58, 0.012, 0.016)
  for (let i = 0; i < 2.4 * RATE; i++) {
    const t = i / RATE + r.bell() * 0.0012
    wrap(x, speed(r.pick(shots), r.range(0.94, 1.08)), t, r.range(0.3, 0.42))
    wrap(x, thud, t, r.range(0.42, 0.5))
  }
  filter(x, 'peak', 1700, 0.8, 3)
  return normalise(saturate(normalise(x, 1), 1.9), 0.86)
}

/** The electric motor and the barrels ticking past, at full speed. The game slows it down for the spin up and down. */
const motor = () => {
  const x = mono(1.2)
  const click = filter(noise(0.006, r), 'band', 2600, 1.2)
  for (let i = 0; i < x.length; i++) {
    const t = i / SR
    const p = 2 * Math.PI * t
    // Gear whine with a slow beat, which repeats a whole number of times in the loop.
    const beat = 1 + 0.12 * Math.sin(p * 8.333333)
    x[i] =
      (0.34 * Math.sin(p * 610) +
        0.2 * Math.sin(p * 1220 + 0.7) +
        0.16 * Math.sin(p * 1830 + 2 * Math.sin(p * 50)) +
        0.1 * Math.sin(p * 305)) *
      beat
  }
  for (let i = 0; i < 1.2 * RATE; i++) wrap(x, click, i / RATE, i % 6 ? 0.55 : 0.85)
  wrap(x, filter(noise(1.2, r), 'band', 900, 0.6), 0, 0.12)
  return normalise(saturate(normalise(x, 1), 1.4), 0.6)
}

/** Steam off hot barrels, with the metal ticking as it cools. */
const hiss = () => {
  const x = filter(filter(noise(1.7, r), 'high', 2600), 'peak', 5200, 1, 5)
  for (let i = 0; i < x.length; i++) {
    const t = i / SR
    x[i] *= Math.min(1, t / 0.03) * Math.exp(-t * 2.6) * 0.5
  }
  for (const t of [0.22, 0.41, 0.52, 0.8, 1.13]) {
    const f = r.range(3100, 5200)
    const ping = mono(0.12)
    for (let i = 0; i < ping.length; i++)
      ping[i] = Math.sin((2 * Math.PI * f * i) / SR) * Math.exp((-i / SR) * 55)
    add(x, ping, t, 0.35)
  }
  return even(x, -17, 0.3)
}

const shot = (x: Mono, low: Mono, weight: number, time: number, wet: number, level: number) =>
  even(report(layer(x, low, weight), time, wet), level, 0.5)

export const shots: Record<string, () => Mono[]> = {
  revolver: () =>
    cuts('fxRevolver').map(x => shot(x, sweep(0.3, 150, 46, 0.03, 0.07), 0.8, 1, 0.22, -8.5)),
  // A steel pipe with a cartridge in it: a flat bang with a ring.
  katta: () =>
    [1.12, 1.2].map(k => {
      const x = speed(cuts('fxShotgun')[0].slice(0, 0.9 * SR), k)
      filter(x, 'peak', 980, 3, 9)
      return shot(x, sweep(0.2, 210, 80, 0.02, 0.05), 0.6, 0.6, 0.16, -9)
    }),
  rifle: () =>
    cuts('fxRifle').map(x =>
      shot(
        filter(x.slice(0, 0.6 * SR), 'peak', 1500, 0.8, 3),
        sweep(0.16, 170, 60, 0.018, 0.045),
        0.8,
        0.5,
        0.2,
        -9
      )
    ),
  // Old bolt rifles crack, then roll away over the rooftops.
  boltRifle: () =>
    cuts('fxSniper').map(x =>
      shot(speed(x, 1.12), sweep(0.4, 140, 44, 0.03, 0.09), 0.9, 1.5, 0.28, -8)
    ),
  sniper: () =>
    cuts('fxSniper').map(x =>
      shot(speed(x, 0.86), sweep(0.7, 120, 34, 0.05, 0.16), 1.1, 2.1, 0.34, -7.5)
    ),
  rocketAway: () =>
    cuts('fxRocket').map(x => even(layer(x, sweep(0.6, 100, 40, 0.09, 0.2), 0.7), -9, 0.4)),
  minigunStart: () => [even(speed(cuts('fxMinigun')[1], 2.5), -16, 0.08)],
  minigunEnd: () => [
    even(report(cuts('fxMinigun')[0].slice(3.72 * SR), 1.4, 0.3), -11, 0.5),
    even(report(speed(cuts('fxMinigun')[0].slice(3.72 * SR), 0.94), 1.4, 0.3), -11, 0.5)
  ],
  overheat: () => [hiss()]
}

export const loops: Record<string, () => Mono> = {
  minigun: roar,
  motor,
  fire: () => normalise(gain(filter(seamless(cuts('fxFire')[0], 7, 1), 'high', 70), 1), 0.8)
}
