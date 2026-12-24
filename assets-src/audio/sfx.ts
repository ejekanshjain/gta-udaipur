/**
 * One-shot effects and short loops. Most are recordings with a layer added for weight.
 * Horns follow Indian streets: peeping bikes, two-tone cars, and trucks that play a tune on air horns.
 */

import { readdirSync } from 'node:fs'
import path from 'node:path'
import {
  add,
  at,
  Biquad,
  clamp,
  db,
  fade,
  filter,
  gain,
  hz,
  type Mono,
  mono,
  noise,
  normalise,
  peak,
  pink,
  Rand,
  read,
  reverb,
  SR,
  saturate,
  speed
} from './dsp'
import { seamless } from './engines'
import { hit, samples } from './instruments'

const r = new Rand(77)
export const cuts = (name: string) => samples(name).map(s => trim(s.x.slice()))
/** Starts a clip 2 ms before its first loud sample. */
function trim(x: Mono) {
  const p = peak(x) * 0.06
  let i = 0
  while (i < x.length && Math.abs(x[i]) < p) i++
  return x.slice(Math.max(0, i - 96))
}
/** Sets the loudest 80 ms of a clip to a level, and rounds off peaks that would clip. */
export function even(x: Mono, level = -13, tail = 0.05): Mono {
  const w = Math.round(0.08 * SR)
  let best = 0
  for (let i = 0; i < Math.max(1, x.length - w); i += w >> 2) {
    let s = 0
    for (let k = i; k < Math.min(x.length, i + w); k++) s += x[k] * x[k]
    best = Math.max(best, s / w)
  }
  gain(x, db(level) / (Math.sqrt(best) || 1))
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i])
    if (a > 0.7) x[i] = Math.sign(x[i]) * (0.7 + 0.24 * Math.tanh((a - 0.7) / 0.24))
  }
  // Drop the inaudible end of a decay.
  let n = x.length
  while (n > 0.05 * SR && Math.abs(x[n - 1]) < 0.0025) n--
  return fade(x.slice(0, n), 0.0008, Math.min(tail, n / SR / 3))
}
export const layer = (x: Mono, y: Mono, g: number, t = 0) => {
  const out = new Float32Array(Math.max(x.length, y.length + Math.round(t * SR)))
  add(out, x)
  return add(out, y, t, g)
}
export const sweep = (d: number, f0: number, f1: number, curve: number, len: number) => {
  const x = mono(d)
  let ph = 0
  for (let i = 0; i < x.length; i++) {
    const t = i / SR
    ph += (6.28318 * (f1 + (f0 - f1) * Math.exp(-t / curve))) / SR
    x[i] = Math.sin(ph) * Math.exp(-t / len)
  }
  return x
}
/** The report of a gun rolling round stone walls. */
export const report = (x: Mono, time: number, wet: number) => {
  const y = new Float32Array(x.length + Math.round(time * SR))
  y.set(normalise(x, 1))
  const w = reverb([y, y.slice()], { time, size: 1.3, damp: 0.55, pre: 0.03 })
  for (let i = 0; i < y.length; i++) y[i] += (w[0][i] + w[1][i]) * wet
  return y
}

/** An air-horn chord of one or more reeds at MIDI pitches, from the recorded horn. */
function reeds(notes: number[], d: number): Mono {
  const s = samples('airhorn')[0]
  const out = mono(d + 0.06)
  for (const m of notes) {
    const rate = 2 ** ((m - s.midi) / 12) * (1 + r.bell() * 0.002)
    const a = Math.round(s.x.length * 0.3)
    // Loop a whole number of cycles, so held notes stay smooth.
    const cycles = Math.floor((s.x.length * 0.45 * hz(s.midi)) / SR)
    const len = (cycles * SR) / hz(s.midi)
    let p = 1
    for (let i = 0; i < out.length; i++) {
      const t = i / SR
      const bend = 1 - 0.05 * Math.exp(-t / 0.02) - 0.04 * clamp((t - d) / 0.05, 0, 1)
      const e = Math.min(1, t / 0.006) * clamp((d + 0.05 - t) / 0.05, 0, 1)
      out[i] += at(s.x, p) * e
      p += rate * bend
      if (p > a + len) p -= len
    }
  }
  return gain(out, 1 / Math.sqrt(notes.length))
}
/** A tune for a truck: [pitch or chord, start, length]. */
const tune = (list: [number | number[], number, number][]) => {
  const x = mono(Math.max(...list.map(n => n[1] + n[2])) + 0.1)
  for (const [m, t, d] of list) add(x, reeds(Array.isArray(m) ? m : [m], d), t)
  return x
}
/** A disc horn: a steel plate buzzing at two close pitches through a small trumpet. */
function disc(pitches: number[], d: number, o: { nasal: number; grit?: number }): Mono {
  const x = mono(d + 0.04)
  for (const f of pitches) {
    let ph = r.next()
    for (let i = 0; i < x.length; i++) {
      const t = i / SR
      ph = (ph + (f * (1 - 0.06 * Math.exp(-t / 0.012))) / SR) % 1
      x[i] +=
        (Math.exp(-ph * 14) - 0.07 + (ph > 0.46 && ph < 0.52 ? -0.5 : 0)) *
        Math.min(1, t / 0.004) *
        clamp((d + 0.03 - t) / 0.03, 0, 1)
    }
  }
  filter(x, 'peak', o.nasal, 2.2, 14)
  filter(x, 'peak', o.nasal * 1.9, 2.5, 9)
  filter(x, 'high', 350)
  saturate(normalise(x, 1), o.grit ?? 2.5)
  return filter(x, 'low', 7500)
}
const twice = (f: () => Mono, gap: number) => {
  const a = f()
  return layer(a, f(), 1, gap)
}

const CALLS = path.join(import.meta.dirname, 'extra/calls')
/** More recordings of a clip, from extra/calls. */
const more = (name: string, level: number, tail = 0.15) =>
  readdirSync(CALLS)
    .filter(f => f.startsWith(`${name}_`))
    .sort()
    .map(f => even(trim(read(path.join(CALLS, f))[0]), level, tail))

const raw = (name: string) => [trim(read(path.join(CALLS, `${name}.mp3`))[0])]

/** One horn, pressed for d seconds: its own start and end around a steady middle that repeats without a seam. */
function press(x: Mono, d: number): Mono {
  const p = peak(x) * 0.4
  let a = 0
  while (a < x.length && Math.abs(x[a]) < p) a++
  // The first toot ends where 25 ms stay quiet.
  let b = a
  for (let i = a, quiet = 0; i < x.length && quiet < 0.025 * SR; i++) {
    quiet = Math.abs(x[i]) < p * 0.7 ? quiet + 1 : 0
    if (!quiet) b = i
  }
  const from = Math.round(a + (b - a) * 0.3)
  const loop = seamless(x.slice(from, Math.round(a + (b - a) * 0.85)), ((b - a) * 0.4) / SR, 0.02)
  // Even out the loop, or its swell would flutter each time round.
  const w = Math.round(0.012 * SR)
  const count = Math.max(1, Math.floor(loop.length / w))
  const swell = Array.from({ length: count }, (_, k) => {
    let e = 0
    for (let i = k * w; i < (k + 1) * w; i++) e += loop[i] ** 2
    return Math.sqrt(e / w)
  })
  const mean = swell.reduce((q, v) => q + v, 0) / count
  for (let i = 0; i < loop.length; i++) {
    const t = i / w - 0.5 + count
    const [k, f] = [Math.floor(t), t % 1]
    loop[i] *= mean / (swell[k % count] * (1 - f) + swell[(k + 1) % count] * f)
  }
  const out = mono(d)
  const start = Math.max(0, a - 96)
  const lead = from - start
  for (let i = 0; i < out.length; i++)
    out[i] = i < lead ? x[start + i] : loop[(i - lead) % loop.length]
  return fade(out, 0.001, 0.035)
}
/** The same horns tapped and leaned on. Both lists have one order, so a vehicle keeps its own horn. */
const horns = (name: string, level: number, list: () => Mono[]) => ({
  [name]: () => list().map(x => even(press(x, 0.17), level)),
  [`${name}Long`]: () => list().map(x => even(press(x, 0.95), level))
})

/** Every one-shot, by clip name, with its variants. */
export const shots: Record<string, () => Mono[]> = {
  pistol: () =>
    cuts('fxPistol').map(x =>
      even(
        report(
          layer(filter(x, 'peak', 2600, 0.8, 3), sweep(0.2, 170, 55, 0.025, 0.05), 0.7),
          0.9,
          0.22
        ),
        -9,
        0.5
      )
    ),
  smg: () =>
    cuts('fxSmg').map(x =>
      even(
        report(
          layer(
            filter(x.slice(0, 0.4 * SR), 'peak', 1900, 0.8, 4),
            sweep(0.12, 200, 80, 0.015, 0.03),
            0.5
          ),
          0.35,
          0.18
        ),
        -10,
        0.2
      )
    ),
  shotgun: () =>
    cuts('fxShotgun').map(x =>
      even(report(layer(x, sweep(0.5, 130, 38, 0.05, 0.13), 1), 1.2, 0.2), -8, 0.6)
    ),
  dryFire: () => cuts('fxDry').map(x => even(x, -16)),
  reload: () => cuts('fxReload').map(x => even(filter(x, 'high', 160), -15)),
  ricochet: () => cuts('fxRicochet').map(x => even(x, -14, 0.1)),
  punch: () =>
    cuts('fxPunch').map(x =>
      even(layer(filter(x, 'peak', 1800, 0.8, 5), sweep(0.14, 160, 62, 0.02, 0.04), 0.5), -11)
    ),
  whoosh: () => cuts('fxWhoosh').map(x => even(x, -16)),
  // A cane cuts the air, then cracks on whatever it meets.
  lathi: () =>
    [0.95, 1.08].map(v => {
      const x = even(speed(cuts('fxCane')[0], 1.35 * v), -19)
      const crack = hit(samples('wood')[0].x, 1, 0.62 * v, 0.05)
      add(crack, hit(cuts('fxPunch')[0], 0.8, 1.2 * v))
      return even(layer(x, normalise(crack, 0.8), 1, 0.1), -11)
    }),
  bodyFall: () =>
    cuts('fxFall').map(x => even(layer(x, sweep(0.25, 110, 45, 0.03, 0.07), 0.6, 0.02), -12, 0.2)),
  crash: () =>
    cuts('fxCrash').map(x => even(layer(x, sweep(0.5, 120, 36, 0.05, 0.12), 0.9), -8, 0.3)),
  crashSmall: () => cuts('fxClank').map(x => even(x, -11, 0.1)),
  scrape: () => cuts('fxScrape').map(x => even(filter(x, 'high', 220), -14, 0.12)),
  glass: () => cuts('fxGlass').map(x => even(filter(x, 'high', 250), -13, 0.2)),
  explosion: () => {
    const [a, b, c] = cuts('fxBoom')
    return [1, 0.85].map(k => {
      const x = layer(speed(a, k), normalise(speed(b, k), 0.9), 0.8)
      add(x, speed(c, k * 0.8), 0, 1.1)
      return even(layer(x, sweep(1.6, 95, 26, 0.14, 0.42), 1.1), -7, 1)
    })
  },
  splash: () => cuts('fxSplash').map(x => even(filter(x, 'high', 90), -12, 0.25)),
  doorOpen: () => cuts('fxDoorOpen').map(x => even(filter(x, 'high', 90), -15, 0.12)),
  doorClose: () => cuts('fxDoorClose').map(x => even(x, -12, 0.12)),
  starter: () =>
    cuts('fxStarter').map(x =>
      even(filter(filter(x, 'high', 150), 'peak', 1500, 0.8, 8), -14, 0.5)
    ),
  ...horns('horn', -11, () => [
    ...cuts('fxHorn'),
    ...raw('horn_2'),
    disc([415, 494], 0.4, { nasal: 1500 }),
    disc([392, 466], 0.4, { nasal: 1350 }),
    disc([349, 440], 0.4, { nasal: 1250 })
  ]),
  // The rasp of a rickshaw, lower and rougher than a bike.
  ...horns('hornAuto', -12, () => [
    ...raw('horn_1'),
    disc([392], 0.4, { nasal: 1750, grit: 5 }),
    disc([370, 377], 0.4, { nasal: 1600, grit: 5 })
  ]),
  // The thin peep of a commuter bike.
  ...horns('hornBike', -12, () => [
    ...raw('hornBike_1'),
    disc([480], 0.4, { nasal: 2300, grit: 4 }),
    disc([505], 0.4, { nasal: 2500, grit: 4 }),
    disc([455], 0.4, { nasal: 2200, grit: 4 })
  ]),
  ...horns('hornBus', -10, () => [
    ...cuts('fxBus'),
    ...raw('hornBus_1'),
    reeds([56, 59], 0.6),
    reeds([59, 63], 0.6)
  ]),
  ...horns('hornTruck', -9, () => [
    reeds([57, 61, 64], 0.6),
    reeds([54, 61], 0.6),
    reeds([61, 64], 0.6)
  ]),
  // Painted trucks carry several air horns on one compressor and play them in turn.
  hornTruckTune: () => [
    even(
      tune([
        [68, 0, 0.14],
        [64, 0.16, 0.14],
        [68, 0.32, 0.14],
        [71, 0.48, 0.14],
        [68, 0.64, 0.14],
        [64, 0.8, 0.5]
      ]),
      -9
    ),
    even(
      tune([
        [[57, 61], 0, 0.35],
        [[57, 61, 64], 0.42, 1.1]
      ]),
      -9
    ),
    even(
      tune([
        [61, 0, 0.09],
        [64, 0.1, 0.09],
        [68, 0.2, 0.09],
        [73, 0.3, 0.09],
        [68, 0.4, 0.09],
        [64, 0.5, 0.09],
        [61, 0.6, 0.09],
        [64, 0.7, 0.09],
        [68, 0.8, 0.09],
        [73, 0.9, 0.55]
      ]),
      -9
    )
  ],
  trainHorn: () => more('trainHorn', -10, 0.8),
  bell: () => cuts('fxCycle').map(x => even(x, -14, 0.4)),
  templeBell: () => [
    ...cuts('fxTemple').map(x => even(filter(filter(x, 'high', 300), 'high', 300), -13, 1.5)),
    ...more('templeBell', -13, 1.5)
  ],
  conch: () => [
    even(fade(samples('conch')[0].x.slice(1.3 * SR, 6.2 * SR), 0.05, 1.2), -13, 0.8),
    ...more('conch', -13, 0.8)
  ],
  moo: () => cuts('fxMoo').map(x => even(filter(x, 'high', 90), -13, 0.25)),
  bark: () => cuts('fxBark').map(x => even(x, -12, 0.15)),
  pigeons: () => [
    even(
      layer(filter(cuts('fxWings')[0], 'high', 120), even(cuts('fxCoo')[1], -18), 0.5, 0.2),
      -14,
      0.4
    ),
    even(filter(cuts('fxCoo')[0], 'high', 140), -17, 0.3)
  ],
  peacock: () => cuts('fxPeacock').map(x => even(filter(x, 'high', 350), -12, 0.25)),
  gasp: () => cuts('fxGasp').map(x => even(filter(x, 'high', 150), -14, 0.1)),
  shout: () => cuts('fxShout').map(x => even(filter(x, 'high', 130), -12, 0.1)),
  cheer: () => cuts('fxCheer').map(x => even(filter(x, 'high', 150), -14, 0.8)),
  step: () => cuts('fxStep').map(x => even(filter(x, 'high', 80), -17, 0.04)),
  stepWater: () =>
    cuts('fxSlush').map((x, i) =>
      even(
        layer(filter(speed(x, 0.8), 'low', 5200), hit(cuts('fxSplash')[i % 3], 0.35, 1.5, 0.08), 1),
        -15,
        0.08
      )
    ),
  jump: () =>
    cuts('fxWhoosh')
      .slice(0, 2)
      .map((x, i) =>
        even(layer(filter(speed(x, 0.7), 'low', 1800), cuts('fxStep')[i], 0.35), -18, 0.1)
      ),
  land: () =>
    cuts('fxHeel').map(x =>
      even(
        layer(
          x,
          layer(cuts('fxFall')[1].slice(0, 0.35 * SR), sweep(0.16, 120, 55, 0.02, 0.05), 0.6),
          0.5
        ),
        -13,
        0.1
      )
    ),
  cash: () => [
    even(
      layer(
        filter(cuts('fxCoins')[0], 'high', 500),
        hit(samples('chime')[0].x, 0.35, 2, 0.35),
        0.5,
        0.42
      ),
      -15,
      0.3
    ),
    even(filter(cuts('fxCoins')[1], 'high', 700), -15, 0.2)
  ],
  cameraClick: () => cuts('fxCamera').map(x => even(x, -14, 0.06)),
  koel: () => cuts('fxKoel').map(x => even(filter(x, 'high', 500), -14, 0.15)),
  // Radio dial noise between stations.
  tuning: () => {
    const x = filter(noise(0.42, r), 'band', 1800, 0.7)
    let ph = 0
    for (let i = 0; i < x.length; i++) {
      const t = i / SR
      ph += (2 * Math.PI * (900 + 1700 * Math.sin(t * 17) ** 2)) / SR
      x[i] = x[i] * (0.7 + 0.3 * Math.sin(t * 90)) + Math.sin(ph) * 0.16 * Math.sin(t * 29) ** 2
    }
    return [even(x, -21, 0.12)]
  }
}

/** Loops that run for as long as something happens. */
export const loops: Record<string, () => Mono> = {
  // A wailing electronic siren through a horn speaker: up fast, down slowly.
  siren() {
    const period = 3.1
    const x = mono(period * 2)
    let ph = 0
    const f = (t: number) => {
      const p = (t % period) / period
      const k =
        p < 0.42
          ? 0.5 - 0.5 * Math.cos((Math.PI * p) / 0.42)
          : 0.5 + 0.5 * Math.cos((Math.PI * (p - 0.42)) / 0.58)
      return 610 * 2 ** (k * 1.18)
    }
    let total = 0
    for (let i = 0; i < x.length; i++) total += f(i / SR) / SR
    const fix = Math.round(total) / total
    const b1 = new Biquad('peak', 1250, 1.2, 9)
    const b2 = new Biquad('peak', 2700, 2, 7)
    const lo = new Biquad('high', 480)
    const hi = new Biquad('low', 5200)
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < x.length; i++) {
        ph = (ph + (f(i / SR) * fix) / SR) % 1
        x[i] = hi.tick(
          lo.tick(
            b2.tick(
              b1.tick(Math.tanh(Math.sin(2 * Math.PI * ph) * 3) + 0.25 * Math.sin(4 * Math.PI * ph))
            )
          )
        )
      }
    return normalise(x, 0.7)
  },
  skid: () => normalise(filter(seamless(samples('fxSkid')[0].x, 5, 1), 'high', 260), 0.8),
  wind() {
    const x = pink(7, r)
    filter(x, 'low', 900, 0.6)
    filter(x, 'high', 60)
    const w = r.next() * 6
    for (let i = 0; i < x.length; i++) {
      const t = i / SR
      x[i] *= 0.7 + 0.2 * Math.sin(t * 2.1 + w) + 0.12 * Math.sin(t * 7.3)
    }
    const y = seamless(x, 5, 1.5)
    return normalise(y, 0.8)
  }
}
