/** Percussion for the compositions, and the grooves that several of them share. */
import { add, clamp, fade, filter, type Mono, mono, noise, type Rand, SR } from './dsp'
import { hit, legato, membrane, samples, tabla, taraf, thump } from './instruments'
import type { Note, Song, Track } from './song'

const any = (name: string, r: Rand) => r.pick(samples(name)).x

/**
 * One stroke of a folk drum or bell.
 *
 * Dholak: D both hands, G open bass, B bass that slides up, N treble rim, T soft treble, K bass slap.
 * Others are named in full.
 */
export function stroke(name: string, v: number, r: Rand): Mono {
  const w = 1 + r.bell() * 0.015
  switch (name) {
    case 'G':
    case 'B': {
      const x = mono(0.7)
      add(x, hit(any('dholakbass', r), v * 0.55, 1.05 * w, 0.22))
      const up = name === 'B' ? 0.75 : 0.12
      const m = membrane(
        name === 'B' ? 74 * w : 86 * w,
        [
          [1, 1, 0.75],
          [2.05, 0.3, 0.35],
          [3.1, 0.12, 0.18]
        ],
        {
          r,
          hit: 0.35,
          hitFreq: 500,
          bend: t => 1 + up * (1 - Math.exp(-Math.max(0, t - 0.05) / 0.07))
        }
      )
      return add(x, m, 0, v * 0.75)
    }
    case 'N': {
      const x = mono(0.5)
      add(x, hit(any('darbuka', r), v * 0.35, 1.12 * w, 0.09))
      const m = membrane(
        292 * w,
        [
          [1, 0.35, 0.2],
          [1.52, 0.75, 0.32],
          [2.31, 0.5, 0.22],
          [3.05, 0.3, 0.16],
          [4.2, 0.18, 0.1]
        ],
        { r, hit: 1.4, hitFreq: 3200, hitLen: 0.0025 }
      )
      return add(x, m, 0, v * 0.42)
    }
    case 'T': {
      const m = membrane(
        285 * w,
        [
          [1, 0.6, 0.12],
          [1.6, 0.4, 0.09],
          [2.4, 0.2, 0.06]
        ],
        { r, hit: 0.9, hitFreq: 1900, hitLen: 0.004 }
      )
      return hit(m, v * 0.45)
    }
    case 'K':
      return hit(any('conga', r), v * 0.55, 0.92 * w, 0.06)
    case 'D': {
      const x = stroke('G', v, r)
      return add(x, stroke('N', v * 0.9, r))
    }
    case 'nagada': {
      // A kettle drum a metre wide: a recorded bass drum over a tuned falling head.
      const x = mono(2.4)
      add(x, hit(any('bassdrum', r), v * 0.8, 1.05 * w, 0.8))
      add(x, hit(any('frame', r), v * 0.35, 0.72 * w, 0.4))
      return add(x, thump(62 * w, v * 0.8, r, { drop: 0.5, t60: 1.2, slap: 1 }))
    }
    case 'nagadi': {
      // The small, tight partner played with thin sticks.
      const x = mono(0.7)
      add(x, hit(any('conga', r), v * 0.4, 1.15 * w, 0.16))
      add(x, hit(any('tom', r), v * 0.5, 1.9 * w, 0.2))
      return add(x, thump(208 * w, v * 0.5, r, { drop: 0.12, t60: 0.4, slap: 1.5 }))
    }
    case 'dhol': {
      const x = mono(1)
      add(x, hit(any('bassdrum', r), v * 0.55, 1.35 * w, 0.24))
      return add(x, thump(78 * w, v * 0.8, r, { drop: 0.7, t60: 0.5, slap: 0.8 }))
    }
    case 'tilli': {
      // The thin cane on the treble side of a dhol.
      const x = mono(0.3)
      add(x, hit(any('snare', r), v * 0.18, 1.5 * w, 0.03))
      add(x, hit(any('darbuka', r), v * 0.5, 1.35 * w, 0.06))
      return add(
        x,
        membrane(
          430 * w,
          [
            [1, 0.5, 0.12],
            [1.6, 0.5, 0.1],
            [2.5, 0.3, 0.06]
          ],
          { r, hit: 1.6, hitFreq: 4200, hitLen: 0.002 }
        ),
        0,
        v * 0.35
      )
    }
    case 'khartal': {
      // Two pairs of teak plates with brass jingles.
      const x = mono(0.2)
      add(x, hit(any('claves', r), v * 0.32, r.range(1.25, 1.4), 0.02))
      add(x, hit(any('wood', r), v * 0.2, r.range(1.5, 1.7), 0.02))
      add(x, hit(any('tambourine', r), v * 0.28, 1.25 * w, 0.05))
      return filter(x, 'high', 900)
    }
    case 'manjira':
      return fade(hit(any('manjira', r), v * 0.6, 1.06 * w, 0.8).slice(0, 2.5 * SR), 0, 0.3)
    case 'manjiraclosed':
      return hit(any('fingercym', r), v * 0.5, 1 * w, 0.05)
    case 'ghungroo':
      return hit(any('ghungroo', r), v * 0.5, r.range(0.97, 1.06))
    case 'bell':
      return hit(any('nepalbell', r), v * 0.4, 0.5)
    case 'shaker':
      return hit(any('shaker', r), v * 0.5, w)
    case 'clap':
      return hit(any('claps', r), v * 0.6, w)
    case 'tamb':
      return hit(any('tambourine', r), v * 0.4, w)
    default:
      return hit(any(name, r), v, w)
  }
}

/** Plays a pattern on a track. Letters map to strokes, and an upper-case letter in accents is louder. */
export function play(
  s: Song,
  t: Track,
  map: Record<string, string>,
  text: string,
  o: { at: number; unit: number; times?: number; v?: number; pan?: number; ms?: number }
) {
  const seq = [...text.replace(/[\s|]/g, '')]
  for (let k = 0; k < (o.times ?? 1); k++)
    seq.forEach((c, i) => {
      if (c === '.') return
      const name = map[c] ?? c
      const step = (k * seq.length + i) * o.unit
      // Strong steps speak louder, and each stroke differs a little.
      const beat = (o.at + step) % 1
      const accent = beat < 0.01 ? 1 : Math.abs(beat - 0.5) < 0.01 ? 0.86 : 0.72
      const v = clamp((o.v ?? 0.8) * accent * (1 + s.r.bell() * 0.16), 0.05, 1.2)
      t.put(
        stroke(name, v, s.r),
        s.human(o.at + step, o.ms ?? 5),
        1,
        (o.pan ?? 0) + s.r.bi() * 0.04
      )
    })
}

/** Plays tabla bols on a track. Capital D is na with ge, and capital T is tin with ge. */
export function bols(
  s: Song,
  t: Track,
  sa: number,
  text: string,
  o: { at: number; unit: number; times?: number; v?: number }
) {
  const seq = [...text.replace(/[\s|]/g, '')]
  for (let k = 0; k < (o.times ?? 1); k++)
    seq.forEach((c, i) => {
      if (c === '.') return
      const at = o.at + (k * seq.length + i) * o.unit
      const v = (o.v ?? 0.8) * ((k * seq.length + i) % 4 === 0 ? 1 : 0.78) * (1 + s.r.bell() * 0.14)
      const when = s.human(at, 4)
      const two = c === 'D' ? 'ng' : c === 'T' ? 'tg' : c
      for (const b of two)
        t.put(tabla(b, sa, v, s.r), when, 1, b === 'g' || b === 'k' ? -0.18 : 0.14)
    })
}

/** A sarangi: bowed gut bent by the fingernail, a skin-covered body, and a bank of sympathetic strings. */
export function sarangi(
  s: Song,
  notes: Note[],
  ring: number[],
  o: { slide?: number; vibrato?: number; low?: boolean } = {}
): Mono {
  const p = {
    slide: o.slide ?? 0.2,
    vibrato: o.vibrato ?? 0.22,
    attack: 0.07,
    rebow: 0.3,
    reach: 3,
    drift: 0.06
  }
  const a = legato(s.seconds, notes, 'erhu', s.r, p)
  const b = legato(s.seconds, notes, 'sarangi', s.r, { ...p, reach: 7 })
  for (let i = 0; i < a.length; i++) a[i] = a[i] * 0.7 + b[i] * 0.42
  if (o.low) {
    // A kamaicha has a wide round belly and a dark, throaty tone.
    filter(a, 'peak', 330, 1, 6)
    filter(a, 'peak', 900, 1.4, 3)
    filter(a, 'highshelf', 3200, 0.7, -5)
  } else {
    filter(a, 'peak', 640, 1.3, 4)
    filter(a, 'peak', 1350, 1.6, 4)
    filter(a, 'peak', 2900, 1.2, 3)
    filter(a, 'highshelf', 6500, 0.7, -5)
  }
  filter(a, 'high', 120)
  add(a, taraf(a, ring, 2.2), 0, 0.4)
  return a
}

/** A bansuri: the recorded flute bent through the melody, with breath on each note. */
export const bansuri = (s: Song, notes: Note[], o: { slide?: number; vibrato?: number } = {}) => {
  const x = legato(s.seconds, notes, 'bansuri', s.r, {
    slide: o.slide ?? 0.16,
    vibrato: o.vibrato ?? 0.28,
    vibRate: 4.9,
    attack: 0.08,
    release: 0.16,
    rebow: 0.55,
    reach: 3.2,
    breath: 0.07
  })
  return filter(x, 'high', 160)
}

/** A long tanpura drone at the pitch of sa, from a recording, faded in and out. */
export function tanpura(s: Song, sa: number, from: number, to: number): Mono {
  const src = samples('tanpura')[0]
  const out = mono(s.seconds)
  // The recording drones on E. Any octave of the wanted note works, so take the closest.
  let shift = (sa - src.midi) % 12
  if (shift > 6) shift -= 12
  if (shift < -6) shift += 12
  const x = hit(src.x, 1, 2 ** (shift / 12))
  const len = x.length / SR - 1.5
  for (let t = from; t < to; t += len) {
    const seg = fade(x.slice(0, Math.min(x.length, Math.round((to - t + 1.5) * SR))), 1.4, 1.4)
    add(out, seg, t)
  }
  return filter(out, 'high', 90)
}

/** Wind-like noise that rises into a drop. */
export function riser(d: number, r: Rand): Mono {
  const x = filter(noise(d, r), 'high', 500)
  for (let i = 0; i < x.length; i++) x[i] *= (i / x.length) ** 2.5
  return fade(x, 0, 0.01)
}
