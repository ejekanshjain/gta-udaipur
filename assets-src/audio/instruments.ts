/** Instruments: a legato sampler for bowed and blown leads, plucked string models, drum membranes, and synths. */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import {
  at,
  Biquad,
  clamp,
  db,
  fade,
  filter,
  hz,
  type Mono,
  mix,
  mono,
  noise,
  normalise,
  type Rand,
  read,
  SR,
  saturate,
  speed
} from './dsp'
import type { Note } from './song'

const dir = path.join(import.meta.dirname, 'samples')
interface Meta {
  file: string
  /** Measured pitch as a MIDI number, for tuned samples. */
  midi?: number
}
let index: Record<string, Meta[]> | undefined
const cache = new Map<string, Mono>()

/** Loads the recorded samples of one instrument. */
export function samples(name: string): { x: Mono; midi: number; file: string }[] {
  const file = path.join(dir, 'index.json')
  index ??= existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const list = index?.[name]
  if (!list) throw new Error(`There are no samples called ${name}.`)
  return list.map(m => {
    let x = cache.get(m.file)
    if (!x) {
      x = read(path.join(dir, m.file))[0]
      cache.set(m.file, x)
    }
    return { x, midi: m.midi ?? 60, file: m.file }
  })
}

/** Plays a tuned one-shot sample at a pitch, from the closest recorded note. */
export function tuned(name: string, m: number, d: number, r: Rand, release = 0.08): Mono {
  const list = samples(name)
  const near = Math.min(...list.map(s => Math.abs(s.midi - m)))
  const s = r.pick(list.filter(s => Math.abs(s.midi - m) < near + 0.6))
  const rate = 2 ** ((m - s.midi) / 12)
  const n = Math.min(Math.floor(s.x.length / rate) - 4, Math.round((d + release) * SR))
  const out = new Float32Array(Math.max(1, n))
  for (let i = 0; i < n; i++) out[i] = at(s.x, 1 + i * rate)
  return fade(out, 0, release)
}

/** A sustained recording with a loop, for the legato sampler. */
interface Zone {
  x: Mono
  midi: number
  a: number
  b: number
}
const zoneCache = new Map<string, Zone[]>()
function zones(name: string): Zone[] {
  let z = zoneCache.get(name)
  if (!z) {
    z = samples(name).map(s => {
      const n = s.x.length
      return { x: s.x, midi: s.midi, a: Math.floor(n * 0.25), b: Math.floor(n * 0.85) }
    })
    zoneCache.set(name, z)
  }
  return z
}

export interface Legato {
  /** Seconds for a normal finger change and for a glide. */
  step?: number
  slide?: number
  attack?: number
  release?: number
  vibrato?: number
  vibRate?: number
  /** How far the level drops between two notes that are not joined by a glide. */
  rebow?: number
  /** Highest distance in semitones a recording is stretched before the next one takes over. */
  reach?: number
  /** Added breath or bow noise, 0..1. */
  breath?: number
  drift?: number
}

/**
 * Plays a melody as one continuous voice. Pitch follows a curve through all notes, so glides, grace
 * notes, and vibrato bend the recording itself, as a finger does on a gut string.
 */
export function legato(
  seconds: number,
  notes: Note[],
  inst: string,
  r: Rand,
  o: Legato = {}
): Mono {
  const out = mono(seconds)
  const Z = zones(inst)
  const phrases: Note[][] = []
  for (const n of notes) {
    const p = phrases.at(-1)
    const last = p?.at(-1)
    if (p && last && n.t - (last.t + last.d) < 0.03) p.push(n)
    else phrases.push([n])
  }
  const step = o.step ?? 0.045
  const slide = o.slide ?? 0.18
  const attack = o.attack ?? 0.06
  const release = o.release ?? 0.12
  const vib = o.vibrato ?? 0.25
  const hiss = new Biquad('band', 2600, 0.6)
  for (const p of phrases) {
    const t0 = p[0].t
    const end = (p.at(-1) as Note).t + (p.at(-1) as Note).d
    const n = Math.round((end - t0 + release) * SR)
    // Voices: the current zone, and the one fading out behind it.
    let cur = pickZone(Z, p[0].m, r)
    let old: Zone | undefined
    let cp = 1
    let op = 0
    let x = 1
    let k = 0
    let level = 0
    let phase = r.next() * 6
    let drift = 0
    let aim = 0
    const rate = (o.vibRate ?? 5.4) * r.range(0.94, 1.06)
    const o0 = Math.round(t0 * SR)
    for (let i = 0; i < n && o0 + i < out.length; i++) {
      const t = i / SR + t0
      if (k + 1 < p.length && t >= p[k + 1].t) {
        k++
        if (Math.abs(p[k].m - cur.midi) > (o.reach ?? 2.6)) {
          const z = pickZone(Z, p[k].m, r)
          if (z !== cur) {
            old = cur
            op = cp
            cur = z
            cp = z.a * r.range(0.6, 1.1)
            x = 0
          }
        }
      }
      const a = p[k]
      const since = t - a.t
      // Pitch: ease from the previous note, then hold with drift and a growing vibrato.
      let m = a.m
      if (k > 0) {
        const g = Math.min(
          a.slide ? slide * (1 + Math.abs(a.m - p[k - 1].m) * 0.06) : step,
          a.d * 0.7
        )
        const f = clamp(since / g, 0, 1)
        m = mix(p[k - 1].m, a.m, f * f * (3 - 2 * f))
      } else if (a.slide) m -= 1.6 * Math.exp(-since / 0.07)
      if (i % 4800 === 0) aim = r.bi() * (o.drift ?? 0.05)
      drift += (aim - drift) * 0.0003
      const grow = clamp((since - 0.22) / 0.45, 0, 1)
      phase += (6.2832 * rate * (1 + drift)) / SR
      m += drift + vib * grow * Math.sin(phase)
      // Level: velocity, a swell on long notes, and a dip at each new bow stroke.
      let want = a.v * (1 + 0.18 * Math.sin(Math.min(1, since / a.d) * Math.PI) * Math.min(1, a.d))
      if (k > 0 && !a.slide && since < 0.05) want *= 1 - (o.rebow ?? 0.35)
      if (t > end) want = 0
      const tc = t > end ? release / 4 : i < attack * SR ? attack / 2 : 0.02
      level += (want - level) / (tc * SR)
      let y = zoneAt(cur, cp)
      cp = advance(cur, cp, 2 ** ((m - cur.midi) / 12))
      if (old && x < 1) {
        x = Math.min(1, x + 1 / (0.05 * SR))
        y = y * Math.sqrt(x) + zoneAt(old, op) * Math.sqrt(1 - x)
        op = advance(old, op, 2 ** ((m - old.midi) / 12))
      }
      if (o.breath) y += hiss.tick(r.bi()) * o.breath * (0.4 + 0.6 * Math.exp(-since / 0.05))
      out[o0 + i] += y * level
    }
  }
  return out
}
const LOOP = 0.12 * SR
/** Reads a zone, fading the end of its loop into the start. */
function zoneAt(z: Zone, p: number) {
  const y = at(z.x, p)
  const f = (p - (z.b - LOOP)) / LOOP
  if (f <= 0) return y
  return y * Math.sqrt(1 - Math.min(1, f)) + at(z.x, p - (z.b - z.a)) * Math.sqrt(Math.min(1, f))
}
const advance = (z: Zone, p: number, rate: number) => {
  const q = p + rate
  return q >= z.b ? q - (z.b - z.a) : q
}
function pickZone(Z: Zone[], m: number, r: Rand) {
  const near = Math.min(...Z.map(z => Math.abs(z.midi - m)))
  return r.pick(Z.filter(z => Math.abs(z.midi - m) <= near + 0.4))
}

/** Sympathetic strings: tuned combs that ring in answer to the input. Returns the ringing only. */
export function taraf(input: Mono, pitches: number[], t60 = 2.5, bright = 0.45): Mono {
  const out = new Float32Array(input.length)
  const hp = new Biquad('high', 300)
  const x = input.slice()
  for (let i = 0; i < x.length; i++) x[i] = hp.tick(x[i])
  for (const m of pitches) {
    const L = SR / hz(m) - 0.5
    const N = Math.ceil(L) + 2
    const buf = new Float32Array(N)
    const fb = 10 ** ((-3 * L) / SR / t60)
    let lp = 0
    for (let i = 0; i < x.length; i++) {
      const p = i - L + N * 2
      const a = Math.floor(p)
      const f = p - a
      const y = buf[a % N] * (1 - f) + buf[(a + 1) % N] * f
      lp += (y - lp) * (0.5 + bright * 0.5)
      buf[i % N] = x[i] * (1 - fb) + lp * fb
      out[i] += y
    }
  }
  return out
}

export interface Pluck {
  v?: number
  /** Seconds for the string to fall by 60 dB. */
  t60?: number
  /** Loop damping, 0 bright to 1 dull. */
  damp?: number
  /** Pluck position along the string, 0..0.5. */
  pos?: number
  /** Softness of the plectrum in Hz. Lower is softer. */
  tone?: number
  /** Buzz of a flat bridge (jawari), 0..1. */
  buzz?: number
  /** Pitch offset in semitones over time in seconds, for pulled strings. */
  bend?: (t: number) => number
  release?: number
}

/** A plucked string: a waveguide with a damped loop and an optional curved-bridge buzz. */
export function pluck(m: number, d: number, r: Rand, o: Pluck = {}): Mono {
  const rel = o.release ?? 0.08
  const out = mono(d + rel)
  const f0 = hz(m)
  const v = o.v ?? 0.8
  const N = Math.ceil(SR / f0) * 2 + 8
  const buf = new Float32Array(N)
  const L0 = SR / f0
  // Excitation: one period of noise shaped by the plectrum and by a comb at the pluck point.
  const burst = new Float32Array(Math.ceil(L0))
  const lp = new Biquad('low', (o.tone ?? 5000) * (0.5 + v * 0.6), 0.6)
  let mean = 0
  for (let i = 0; i < burst.length; i++) {
    const tri =
      i / L0 < (o.pos ?? 0.14) ? i / L0 / (o.pos ?? 0.14) : (1 - i / L0) / (1 - (o.pos ?? 0.14))
    burst[i] = lp.tick((tri * 1.2 - 0.6) * 0.8 + r.bi() * 0.7)
    mean += burst[i] / burst.length
  }
  const comb = Math.max(1, Math.round(L0 * (o.pos ?? 0.14)))
  const ex = burst.map(
    (b, i) => b - mean - 0.75 * (burst[(i - comb + burst.length * 4) % burst.length] - mean)
  )
  const damp = clamp(o.damp ?? 0.3, 0, 0.95) * 0.5
  const g = 10 ** (-3 / f0 / (o.t60 ?? 3))
  const buzz = (o.buzz ?? 0) * 0.0045 * L0
  let y1 = 0
  let prev = 0
  let dc = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / SR
    const L = o.bend ? L0 * 2 ** (-o.bend(t) / 12) : L0
    // The one-zero damping filter delays by about `damp` samples, so the line is shortened by it.
    const p = i - (L - damp - buzz * Math.max(0, prev)) + N * 4
    const a = Math.floor(p)
    const f = p - a
    const s0 = buf[(a - 1) % N]
    const s1 = buf[a % N]
    const s2 = buf[(a + 1) % N]
    const s3 = buf[(a + 2) % N]
    const y =
      s1 + 0.5 * f * (s2 - s0 + f * (2 * s0 - 5 * s1 + 4 * s2 - s3 + f * (3 * (s1 - s2) + s3 - s0)))
    let w = ((1 - damp) * y + damp * y1) * g
    y1 = y
    dc += (w - dc) * 0.0006
    w -= dc
    prev = w
    if (i < ex.length) w += ex[i] * v
    buf[i % N] = clamp(w, -3, 3)
    out[i] = w
  }
  return fade(out, 0, rel)
}

/** A sitar: a buzzing string, a sharp mizrab stroke, a gourd body, and pulls written as bends. */
export function sitar(m: number, d: number, r: Rand, o: Pluck = {}) {
  const x = pluck(m, d, r, { t60: 3.2, damp: 0.12, pos: 0.07, tone: 7500, buzz: 1, ...o })
  const click = fade(filter(noise(0.006, r), 'high', 2500), 0, 0.005)
  for (let i = 0; i < click.length; i++) x[i] += click[i] * 0.25
  filter(x, 'peak', 520, 1.2, 4)
  filter(x, 'peak', 2800, 0.9, 5)
  return filter(x, 'high', 110)
}

/** A santoor: three strings a course, struck near the bridge by a light wooden mallet. */
export function santoor(m: number, d: number, r: Rand, v = 0.8): Mono {
  const out = mono(d + 0.3)
  for (const c of [-0.035, 0.012, 0.04]) {
    const x = pluck(m + c, d, r, { v, t60: 3.6, damp: 0.1, pos: 0.11, tone: 4200, release: 0.3 })
    for (let i = 0; i < out.length; i++) out[i] += x[i] * 0.4
  }
  const knock = filter(noise(0.02, r), 'band', 900, 1.5)
  for (let i = 0; i < knock.length; i++) out[i] += knock[i] * Math.exp(-i / 200) * v * 0.7
  filter(out, 'peak', 3400, 0.8, 4)
  return filter(out, 'high', 180)
}

/** A tumbi: one thin, tight string with a hard snap. */
export const tumbi = (m: number, d: number, r: Rand, v = 0.8) => {
  const x = pluck(m, d, r, {
    v,
    t60: 0.9,
    damp: 0.08,
    pos: 0.05,
    tone: 11000,
    buzz: 0.5,
    bend: t => 0.7 * Math.exp(-t / 0.018),
    release: 0.04
  })
  filter(x, 'peak', 1900, 1, 7)
  return filter(x, 'high', 300)
}

/**
 * A drum head as a set of decaying modes plus a stroke of noise.
 * bend returns a pitch factor over time, which the heel of the hand controls on a bayan.
 */
export function membrane(
  f: number,
  modes: [ratio: number, amp: number, t60: number][],
  o: { bend?: (t: number) => number; hit?: number; hitFreq?: number; hitLen?: number; r: Rand }
): Mono {
  const len = Math.min(2.5, Math.max(...modes.map(m => m[2])) * 1.1)
  const out = mono(len)
  for (const [ratio, amp, t60] of modes) {
    let ph = o.r.next() * 0.4
    const dec = 10 ** (-3 / (t60 * SR))
    let e = amp
    for (let i = 0; i < out.length && e > 1e-5; i++) {
      ph += (6.28318 * f * ratio * (o.bend ? o.bend(i / SR) : 1)) / SR
      out[i] += Math.sin(ph) * e
      e *= dec
    }
  }
  const h = filter(noise(0.05, o.r), 'band', o.hitFreq ?? 2500, 0.7)
  const hl = (o.hitLen ?? 0.004) * SR
  for (let i = 0; i < h.length; i++) out[i] += h[i] * Math.exp(-i / hl) * (o.hit ?? 0.5)
  for (let i = 0; i < 24; i++) out[i] *= i / 24
  return out
}

/** Tabla strokes. f is the pitch of the right-hand drum in Hz, and the left drum sits near f / 3.2. */
export function tabla(bol: string, f: number, v: number, r: Rand): Mono {
  const w = 1 + r.bell() * 0.004
  let x: Mono
  if (bol === 'n')
    // Na: a sharp rim stroke. The ring finger mutes the fundamental.
    x = membrane(
      f * w,
      [
        [1, 0.12, 0.25],
        [2.0, 0.75, 0.75],
        [3.01, 0.55, 0.6],
        [4.02, 0.22, 0.35],
        [5.03, 0.14, 0.22],
        [6.1, 0.08, 0.14]
      ],
      { r, hit: 1.3, hitFreq: 3800, hitLen: 0.0025 }
    )
  else if (bol === 't')
    // Tin: a soft open stroke with a long ring.
    x = membrane(
      f * w,
      [
        [1, 0.5, 1.1],
        [2.0, 0.6, 1.0],
        [3.0, 0.16, 0.5],
        [4.0, 0.07, 0.3]
      ],
      { r, hit: 0.45, hitFreq: 2200 }
    )
  else if (bol === 'u')
    // Tun: the open middle of the head.
    x = membrane(
      f * w,
      [
        [1, 1, 0.9],
        [2.0, 0.12, 0.4],
        [2.9, 0.06, 0.2]
      ],
      { r, hit: 0.3, hitFreq: 1200, bend: t => 1 + 0.02 * Math.exp(-t / 0.03) }
    )
  else if (bol === 'e')
    // Te: a dead slap with flat fingers.
    x = membrane(
      f * 1.4 * w,
      [
        [1, 0.35, 0.05],
        [1.9, 0.3, 0.04],
        [3.3, 0.2, 0.03]
      ],
      { r, hit: 1.5, hitFreq: 1700, hitLen: 0.006 }
    )
  else if (bol === 'k')
    // Ke: a flat hand on the left drum.
    x = membrane(
      150 * w,
      [
        [1, 0.5, 0.07],
        [2.2, 0.35, 0.05],
        [4.1, 0.2, 0.03]
      ],
      { r, hit: 1.2, hitFreq: 850, hitLen: 0.008 }
    )
  else {
    // Ge: the left drum with the wrist pressing the pitch up.
    const b = f / 3.4
    const up = r.range(0.25, 0.5)
    x = membrane(
      b,
      [
        [1, 1, 1.0],
        [2.02, 0.35, 0.5],
        [3.1, 0.12, 0.25],
        [4.3, 0.06, 0.15]
      ],
      {
        r,
        hit: 0.7,
        hitFreq: 700,
        hitLen: 0.005,
        bend: t => 0.86 + up * (1 - Math.exp(-Math.max(0, t - 0.03) / 0.11))
      }
    )
  }
  for (let i = 0; i < x.length; i++) x[i] *= v * 0.55
  return x
}

/** Frame-drum, dholak, and nagada tones share this: a pitched thump that falls as the head relaxes. */
export function thump(
  f: number,
  v: number,
  r: Rand,
  o: { drop?: number; t60?: number; slap?: number } = {}
) {
  const drop = o.drop ?? 0.35
  const t = o.t60 ?? 0.6
  const x = membrane(
    f,
    [
      [1, 1, t],
      [1.59, 0.45, t * 0.55],
      [2.14, 0.3, t * 0.4],
      [2.65, 0.18, t * 0.3],
      [3.6, 0.1, t * 0.2]
    ],
    {
      r,
      hit: o.slap ?? 0.7,
      hitFreq: 1100,
      hitLen: 0.005,
      bend: s => 1 + drop * Math.exp(-s / 0.035)
    }
  )
  for (let i = 0; i < x.length; i++) x[i] *= v * 0.6
  return x
}

/** A jaw harp (morchang): one reed note whose overtones the mouth sweeps. vowel goes 0 dark to 1 bright. */
export function morchang(m: number, d: number, vowels: [number, number], v: number, r: Rand): Mono {
  const out = mono(d + 0.25)
  const f = hz(m)
  const b1 = new Biquad('band', 600, 6)
  const b2 = new Biquad('band', 1800, 7)
  const b3 = new Biquad('band', 3000, 5)
  let ph = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / SR
    ph += f / SR
    if (ph >= 1) ph -= 1
    // The reed passes the frame twice a cycle and gives two unequal pulses.
    const pulse = Math.exp(-ph * 26) - 0.55 * Math.exp(-((ph + 0.53) % 1) * 30)
    const x = pulse + r.bi() * 0.04 * Math.exp(-t / 0.05)
    if (i % 32 === 0) {
      const k = mix(vowels[0], vowels[1], clamp(t / d, 0, 1))
      b1.set('band', 320 + 520 * k, 5)
      b2.set('band', 800 + 1700 * k, 9)
      b3.set('band', 2400 + 900 * k, 7)
    }
    const e = Math.exp(-t / 0.5) * (t > d ? Math.exp(-(t - d) / 0.05) : 1)
    out[i] = (b1.tick(x) * 1.1 + b2.tick(x) * 1.6 + b3.tick(x) * 0.6 + pulse * 0.08) * e * v
  }
  return out
}

/** A detuned saw pad with a slow filter, for modern tracks. */
export function pad(
  pitches: number[],
  d: number,
  r: Rand,
  o: { cut?: number; attack?: number; release?: number; voices?: number } = {}
): [Mono, Mono] {
  const rel = o.release ?? 1.2
  const atk = o.attack ?? 0.6
  const L = mono(d + rel)
  const R = mono(d + rel)
  const vs = o.voices ?? 4
  for (const m of pitches)
    for (let k = 0; k < vs; k++) {
      const x = k % 2 ? R : L
      const f = hz(m + r.bi() * 0.09)
      let ph = r.next()
      const w = r.next() * 6
      for (let i = 0; i < x.length; i++) {
        const dt = (f * (1 + 0.0015 * Math.sin(w + i * 0.00004))) / SR
        ph += dt
        if (ph >= 1) ph -= 1
        // PolyBLEP keeps the saw free of aliasing.
        let s = 2 * ph - 1
        if (ph < dt) s -= -((ph / dt - 1) ** 2)
        else if (ph > 1 - dt) s -= ((ph - 1) / dt + 1) ** 2
        x[i] += s / (vs * pitches.length)
      }
    }
  for (const x of [L, R]) {
    const f1 = new Biquad('low', 1000, 0.6)
    const f2 = new Biquad('low', 1000, 0.8)
    for (let i = 0; i < x.length; i++) {
      const t = i / SR
      if (i % 64 === 0) {
        const c = (o.cut ?? 1400) * (0.7 + 0.3 * Math.sin(t * 0.7)) * Math.min(1, 0.4 + t / atk)
        f1.set('low', c, 0.6)
        f2.set('low', c, 0.9)
      }
      const e = Math.min(1, t / atk) * (t > d ? Math.max(0, 1 - (t - d) / rel) ** 2 : 1)
      x[i] = f2.tick(f1.tick(x[i])) * e
    }
  }
  return [L, R]
}

/** A long sine bass with a click of pitch at the front, driven until its overtones show on small speakers. */
export function sub(
  notes: Note[],
  seconds: number,
  o: { drive?: number; punch?: number; decay?: number; glide?: number } = {}
): Mono {
  const out = mono(seconds)
  let ph = 0
  notes.forEach((n, k) => {
    const len = Math.round(Math.min(n.d + 0.03, (notes[k + 1]?.t ?? 1e9) - n.t + 0.004) * SR)
    const o0 = Math.round(n.t * SR)
    const from = n.slide && k ? notes[k - 1].m : n.m
    ph = n.slide ? ph : 0
    for (let i = 0; i < len && o0 + i < out.length; i++) {
      const t = i / SR
      const f = clamp(t / (o.glide ?? 0.09), 0, 1)
      const m = mix(from, n.m, f) + (n.slide ? 0 : (o.punch ?? 12) * Math.exp(-t / 0.012))
      ph += (6.28318 * hz(m)) / SR
      const e = Math.exp(-t / (o.decay ?? 0.9)) * Math.min(1, i / 60) * Math.min(1, (len - i) / 200)
      out[o0 + i] += Math.sin(ph) * e * n.v
    }
  })
  return saturate(out, o.drive ?? 2.2)
}

/** Drum-machine voices. */
export function machine(
  kind: 'kick' | 'snare' | 'clap' | 'hat' | 'open' | 'rim',
  v: number,
  r: Rand
): Mono {
  let x: Mono
  if (kind === 'kick') {
    x = mono(0.42)
    let ph = 0
    for (let i = 0; i < x.length; i++) {
      const t = i / SR
      ph += (6.28318 * (47 + 170 * Math.exp(-t / 0.018) + 60 * Math.exp(-t / 0.06))) / SR
      x[i] = Math.sin(ph) * Math.exp(-t / 0.13) + r.bi() * 0.3 * Math.exp(-t / 0.002)
    }
    saturate(x, 1.8)
  } else if (kind === 'snare') {
    x = mono(0.3)
    const n = filter(noise(0.3, r), 'high', 1400)
    let ph = 0
    for (let i = 0; i < x.length; i++) {
      const t = i / SR
      ph += (6.28318 * (185 + 90 * Math.exp(-t / 0.012))) / SR
      x[i] = Math.sin(ph) * 0.7 * Math.exp(-t / 0.055) + n[i] * 0.75 * Math.exp(-t / 0.085)
    }
    saturate(x, 1.5)
  } else if (kind === 'clap') {
    x = mono(0.35)
    const n = filter(filter(noise(0.35, r), 'band', 1500, 0.9), 'high', 700)
    for (let i = 0; i < x.length; i++) {
      const t = i / SR
      let e = 0.75 * Math.exp(-Math.max(0, t - 0.03) / 0.075) * (t > 0.03 ? 1 : 0)
      for (const s of [0, 0.011, 0.021]) if (t >= s) e += 0.8 * Math.exp(-(t - s) / 0.004)
      x[i] = n[i] * e * 2.2
    }
  } else if (kind === 'rim') {
    x = membrane(
      1650,
      [
        [1, 0.8, 0.05],
        [0.42, 0.6, 0.04]
      ],
      { r, hit: 0.7, hitFreq: 3000 }
    )
  } else {
    const len = kind === 'hat' ? 0.09 : 0.45
    x = mono(len)
    const fs = [317, 465, 540, 813, 1047, 1240].map(f => f * r.range(0.995, 1.005))
    for (let i = 0; i < x.length; i++) {
      let s = 0
      for (const f of fs) s += ((i * f * 5.1) / SR) % 1 < 0.5 ? 1 : -1
      x[i] = (s / 6 + r.bi() * 0.6) * Math.exp((-i / SR) * (kind === 'hat' ? 48 : 9))
    }
    filter(filter(x, 'high', 7800), 'high', 6000)
    fade(x, 0, len * 0.3)
  }
  normalise(x, v)
  return x
}

/** A guitar amplifier: pre-gain, two soft-clipping stages, and a closed-back cabinet. */
export function amp(x: Mono, drive: number, bright = 0): Mono {
  filter(x, 'high', 120)
  filter(x, 'peak', 750, 0.7, 5)
  const n = x.length
  for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] * drive + 0.12) - Math.tanh(0.12)
  filter(x, 'high', 90)
  filter(x, 'low', 6500)
  for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] * 1.6)
  filter(x, 'low', 4700, 0.8)
  filter(x, 'low', 5600, 0.6)
  filter(x, 'peak', 130, 1, 3)
  filter(x, 'peak', 2600, 1.1, 4 + bright)
  filter(x, 'peak', 480, 1, -3)
  return x
}

/** Two slowly swept copies either side of the input. */
export function chorus(x: Mono, depth = 0.0022, rate = 0.6): [Mono, Mono] {
  const L = new Float32Array(x.length)
  const R = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) {
    const w = (i * rate * 6.283) / SR
    L[i] = x[i] * 0.75 + at(x, i - SR * (0.009 + depth * Math.sin(w))) * 0.55
    R[i] = x[i] * 0.75 + at(x, i - SR * (0.011 + depth * Math.sin(w + 2.1))) * 0.55
  }
  return [L, R]
}

/** Shapes a sampled hit: gain, pitch rate, and a shorter decay. */
export function hit(x: Mono, v: number, rate = 1, decay?: number) {
  const y = rate === 1 ? x.slice() : speed(x, rate)
  for (let i = 0; i < y.length; i++) y[i] *= v * (decay ? Math.exp(-i / SR / decay) : 1)
  return y
}
export { db }
