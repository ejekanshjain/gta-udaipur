/** Dhamaal: Hindi hip-hop, bhangra pop, and a slow bansuri trap tune. */
import { Biquad, clamp, hz, type Mono, mono, SR, type Stereo } from '../dsp'
import { hit, machine, membrane, pad, pluck, samples, sitar, sub, tumbi } from '../instruments'
import { bansuri, play, riser, stroke } from '../kit'
import { type Note, Song, sargam, type Track } from '../song'
import { both } from './folk'

/** Drum-machine grid: one row of steps for each voice, on sixteenths. */
export function grid(
  s: Song,
  t: Track,
  rows: Partial<Record<Parameters<typeof machine>[0], string>>,
  at: number,
  times: number,
  v = 1
) {
  for (const [kind, row] of Object.entries(rows) as [Parameters<typeof machine>[0], string][]) {
    const seq = [...row.replace(/[\s|]/g, '')]
    const vol = { kick: 1, snare: 0.75, clap: 0.7, hat: 0.24, open: 0.22, rim: 0.4 }[kind]
    for (let k = 0; k < times; k++)
      seq.forEach((c, i) => {
        if (c === '.') return
        const g = vol * v * (c === 'x' ? 1 : c === 'o' ? 0.55 : 0.8) * (1 + s.r.bell() * 0.08)
        const b = at + (k * seq.length + i) * 0.25
        // R is a fast roll inside one step.
        const n = c === 'R' ? 3 : 1
        for (let j = 0; j < n; j++)
          t.put(
            machine(kind, g * (1 - j * 0.15), s.r),
            s.human(b + (j * 0.25) / n, kind === 'kick' ? 0 : 3),
            1,
            kind === 'hat' ? 0.18 : 0
          )
      })
  }
}

/** A choir-like synth that sings one vowel, for hooks without words. */
export function vowel(
  s: Song,
  notes: Note[],
  from: [number, number, number],
  to: [number, number, number]
): Mono {
  const out = mono(s.seconds)
  notes.forEach((n, k) => {
    const len = Math.round((n.d + 0.12) * SR)
    const o0 = Math.round(n.t * SR)
    const f = [
      new Biquad('band', from[0], 7),
      new Biquad('band', from[1], 9),
      new Biquad('band', from[2], 9)
    ]
    const p = [s.r.next(), s.r.next()]
    const start = n.slide && k ? notes[k - 1].m : n.m - 0.6
    for (let i = 0; i < len && o0 + i < out.length; i++) {
      const t = i / SR
      const m =
        n.m +
        (start - n.m) * Math.exp(-t / 0.035) +
        0.18 * Math.sin(t * 34) * clamp((t - 0.2) * 4, 0, 1)
      let x = 0
      for (let j = 0; j < 2; j++) {
        p[j] = (p[j] + hz(m + (j ? 0.07 : -0.07)) / SR) % 1
        x += Math.exp(-p[j] * 9) - 0.11
      }
      if (i % 64 === 0) {
        const g = clamp(t / 0.12, 0, 1)
        for (let j = 0; j < 3; j++) f[j].set('band', from[j] + (to[j] - from[j]) * g, 7 + j)
      }
      const e = clamp(t / 0.012, 0, 1) * (t > n.d ? Math.exp(-(t - n.d) / 0.03) : 1)
      out[o0 + i] +=
        (f[0].tick(x) + f[1].tick(x) * 0.7 + f[2].tick(x) * 0.35 + s.r.bi() * 0.004) * e * n.v
    }
  })
  return out
}
const AA: [number, number, number] = [760, 1250, 2600]
const OO: [number, number, number] = [380, 850, 2350]
const EE: [number, number, number] = [320, 2150, 2900]

const notes = (t: Track, list: Note[], f: (n: Note) => Mono, pan = 0) => {
  for (const n of list) t.put(f(n), n.t, n.v, pan)
}
const lower = (n: Note[], m: number, v = 1) => n.map(x => ({ ...x, m: x.m + m, v: x.v * v }))

/** 92 BPM hip-hop around a tumbi riff with a flat second, a sliding 808, and dhol fills. */
export function galli(): Stereo {
  const s = new Song(92, 160, 101, {
    room: { time: 1.1, damp: 0.5 },
    echoBeats: 0.75,
    lufs: -13.5,
    swing: 0.14,
    tail: 2.5
  })
  const sa = 62
  const o = { sa, beat: s.beat }
  const dr = s.track('drums', {
    level: -17.5,
    rev: -24,
    comp: { threshold: -10, ratio: 3, attack: 0.015 }
  })
  const kick = s.track('kick', { level: -18.5 })
  const bs = s.track('808', { level: -18, duck: [kick, 7] })
  const tm = s.track('tumbi', { level: -20, rev: -16, echo: -15, pan: -0.12 })
  const st = s.track('sitar', { level: -22, rev: -14, echo: -17, pan: 0.25 })
  const pd = s.track('pad', { level: -27, rev: -12, duck: [kick, 5] })
  const dh = s.track('dhol', { level: -21, rev: -18 })
  const vx = s.track('voice', { level: -22, rev: -13, echo: -14, pan: 0.1 })
  const fx = s.track('fx', { level: -26, rev: -12 })

  const riff =
    '| ^S . S g | r S . n, | S . [Sr] g | [mg] r S . | ^S . S g | r S . P | [mP] g [rg] r | S . . . |'
  const riff2 =
    "| ^S' . S' n | P [mP] g . | m . [Pm] g | [rg] r S . | ^S' . [S'n] P | d P [mP] g | [mg] r [Sr] n, | S . . . |"
  const twang = (n: Note) => tumbi(n.m, 0.32, s.r, n.v)
  const at = (t: string, b: number, v = 0.8) => sargam(t, { ...o, unit: 0.5, bar: 4, start: b, v })
  for (const b of [0, 16, 32, 64, 80, 112, 128, 144])
    notes(tm, at(b === 80 || b === 144 ? riff2 : riff, b), twang)
  // Sitar answers with a pulled note at the end of each line.
  const pull = (n: Note) =>
    sitar(n.m, 1.1, s.r, {
      v: n.v,
      bend: t =>
        n.d > 0.5 ? 2 * clamp((t - 0.12) / 0.16, 0, 1) - 2 * clamp((t - 0.5) / 0.2, 0, 1) : 0
    })
  const answer =
    '| . . . . | . . [PP] m | g - - . | . . . . | . . . . | . . [n,S] [gr] | S - - - | . . . . |'
  for (const b of [16, 32, 64, 80, 112, 128, 144]) notes(st, at(answer, b), pull)
  const verse = '| S - - . | . . n, S | r - - S | . . . . | g - - . | . r g r | S - - - | . . . . |'
  for (const b of [48, 96]) notes(st, at(verse, b, 0.9), pull)

  const line = sargam(
    '| S - - . | S . - ~S | g - ~r - | . S . . | S - - . | . . n, . | r - - ~g | ~S - . . |',
    { ...o, unit: 0.5, bar: 4 }
  )
  const low: Note[] = []
  for (let b = 16; b < 160; b += 16)
    if (b !== 96) low.push(...line.map(n => ({ ...n, t: n.t + b * s.beat, m: n.m - 36, v: 0.9 })))
  const lowB = sub(low, s.seconds, { drive: 2.6, decay: 0.75, punch: 7 })
  bs.wide([lowB, lowB.slice()], 0)

  const K = 'x..x..x...x.....|x..x..x....x..x.'
  const beats: [number, number][] = [
    [16, 32],
    [64, 32],
    [112, 48]
  ]
  for (const [b, len] of beats) {
    grid(s, kick, { kick: K }, b, len / 8)
    grid(
      s,
      dr,
      {
        snare: '....x.......x..o',
        hat: 'x.xxx.x.x.xxx.xR',
        open: '..............x.',
        clap: '....x.......x...'
      },
      b,
      len / 4
    )
    grid(s, dr, { rim: '...x..x....x..x.' }, b, len / 4, 0.7)
  }
  // The verse strips back to 808, finger snaps, and dhol.
  for (const b of [48, 96]) {
    grid(s, kick, { kick: 'x.....x...x.....' }, b, 4)
    grid(s, dr, { hat: 'x...x...x...x.xx', clap: '....x.......x...' }, b, 4, 0.8)
    play(s, dh, { O: 'dhol', x: 'tilli' }, 'O..x..xx..O.x.x.', {
      at: b,
      unit: 0.25,
      times: 3,
      v: 0.75
    })
    play(s, dh, { O: 'dhol', x: 'tilli' }, 'O.xxO.xxO.O.xxxx', { at: b + 12, unit: 0.25, v: 1 })
  }
  play(s, dh, { O: 'dhol', x: 'tilli' }, 'O..xx.xxO.xxO.xx', {
    at: 112,
    unit: 0.25,
    times: 12,
    v: 0.8
  })
  play(s, dh, { O: 'dhol', x: 'tilli' }, 'O...x...O...x.xx', { at: 12, unit: 0.25, v: 0.8 })
  for (let b = 16; b < 160; b += 16) {
    pd.wide(pad([50, 57, 62, 65], 7.9 * s.beat, s.r, { cut: 900 }), s.at(b))
    pd.wide(pad([51, 55, 62, 63], 3.9 * s.beat, s.r, { cut: 900 }), s.at(b + 8))
    pd.wide(pad([50, 57, 60, 65], 3.9 * s.beat, s.r, { cut: 900 }), s.at(b + 12))
  }
  const chant = sargam(
    '| P . P . | [Pm] g . . | P . P . | [mg] r S . | P . P . | [Pm] g . . | n . P . | [mg] r S . |',
    { ...o, unit: 0.5, bar: 4, v: 0.8 }
  )
  for (const b of [64, 80, 128, 144]) {
    const x = vowel(
      s,
      chant.map(n => ({ ...n, t: n.t + b * s.beat })),
      OO,
      AA
    )
    vx.put(x, 0)
    if (b >= 128)
      vx.put(
        vowel(
          s,
          lower(chant, -12, 0.8).map(n => ({ ...n, t: n.t + b * s.beat })),
          AA,
          OO
        ),
        0,
        1,
        -0.3
      )
  }
  for (const b of [12, 60, 108]) fx.put(riser(4 * s.beat, s.r), s.at(b), 0.4)
  for (const b of [16, 64, 112]) fx.put(hit(samples('crash')[0].x, 0.6), s.at(b))
  return s.render()
}

/** The swung dhol beat of bhangra: heavy cane on 1 and the late off-beats, thin cane filling between. */
function chaal(s: Song, t: Track, at: number, bars: number, v: number) {
  const sw = 0.1
  for (let b = 0; b < bars; b++)
    for (const [step, name, g] of [
      [0, 'dhol', 1],
      [0.75 + sw, 'tilli', 0.55],
      [1, 'tilli', 0.8],
      [1.75 + sw, 'dhol', 0.7],
      [2, 'tilli', 0.8],
      [2.5, 'dhol', 0.9],
      [2.75 + sw, 'tilli', 0.55],
      [3, 'tilli', 0.85],
      [3.5, 'dhol', 0.65],
      [3.75 + sw, 'tilli', 0.6]
    ] as [number, string, number][])
      t.put(stroke(name, v * g * (1 + s.r.bell() * 0.12), s.r), s.human(at + b * 4 + step, 4))
}

/** 106 BPM bhangra pop with a four-on-the-floor kick, bright saw chords, and a sitar hook in Khamaj. */
export function shaadi(): Stereo {
  const s = new Song(106, 184, 211, {
    room: { time: 1.4, damp: 0.4 },
    echoBeats: 0.75,
    lufs: -13,
    tail: 2.5
  })
  const sa = 64
  const o = { sa, beat: s.beat }
  const kick = s.track('kick', { level: -18 })
  const dr = s.track('drums', { level: -20, rev: -22 })
  const dh = s.track('dhol', {
    level: -18,
    rev: -18,
    comp: { threshold: -12, ratio: 3, attack: 0.01 }
  })
  const bs = s.track('bass', { level: -18.5, duck: [kick, 8] })
  const ch = s.track('chords', { level: -22, rev: -14, duck: [kick, 7] })
  const st = s.track('sitar', { level: -19.5, rev: -14, echo: -18, pan: -0.1 })
  const tm = s.track('tumbi', { level: -22, rev: -16, echo: -16, pan: 0.3 })
  const vx = s.track('voice', { level: -20, rev: -12, echo: -17 })
  const al = s.track('low strings', { level: -25, rev: -12, pan: 0.1 })
  const fx = s.track('fx', { level: -25, rev: -10 })

  // I, bVII, IV, I: chords that fit Khamaj, with its flat seventh.
  const roots = [0, -2, 5, 0, 0, -2, 5, 7]
  const triad = [
    [0, 4, 7, 12],
    [-2, 2, 5, 10],
    [-3, 0, 5, 9],
    [0, 4, 7, 10],
    [0, 4, 7, 12],
    [-2, 2, 5, 10],
    [-3, 0, 5, 9],
    [-1, 2, 7, 11]
  ]
  const hook = `| ^P . [PD] n | D P [mP] G | ^m . [mP] D | P m [GR] G | ^P . [PD] n | S' [nS'] D P | [mP] [DP] m G | R . S . |`
  const verse = `| S - [SR] G | m - G R | ~G - - - | . . R S | n, - S R | G - [RG] m | ~R - - - | . . . . |`
  const chorus = `| G - P P | D - P m | ~G - m P | ~P - - - | G - P P | n - D P | [mP] [DP] m G | ~S - - - |`
  const at = (t: string, b: number, v = 0.8) => sargam(t, { ...o, unit: 0.5, bar: 4, start: b, v })
  const pick = (n: Note) => sitar(n.m, 0.9, s.r, { v: n.v })

  for (const b of [8, 24, 72, 88, 136, 152, 168]) notes(st, at(hook, b), pick)
  for (const b of [88, 152, 168])
    notes(
      tm,
      lower(at(hook, b), 12, 0.7).map(n => ({ ...n, m: n.m > 86 ? n.m - 12 : n.m })),
      n => tumbi(n.m, 0.28, s.r, n.v)
    )
  for (const b of [40, 120]) {
    vx.put(vowel(s, at(verse, b, 0.8), EE, OO), 0)
    notes(
      tm,
      at(
        '| . . . . | . . . . | . . [PP] [nP] | P . . . | . . . . | . . . . | . . [PP] [DP] | m . . . |',
        b
      ),
      n => tumbi(n.m, 0.3, s.r, n.v)
    )
  }
  for (const b of [56, 72, 88, 152, 168]) {
    const x = vowel(s, at(chorus, b, 0.85), OO, AA)
    vx.put(x, 0)
    vx.put(
      vowel(
        s,
        lower(at(chorus, b, 0.5), -5).map(n => ({
          ...n,
          m: n.m + ([11, 6, 1].includes((n.m + 120 - sa) % 12) ? -1 : 0)
        })),
        OO,
        AA
      ),
      0.012,
      1,
      0.45
    )
    vx.put(vowel(s, lower(at(chorus, b, 0.5), -12), OO, AA), 0.02, 1, -0.45)
  }
  for (let bar = 0; bar < 46; bar++) {
    const b = bar * 4
    const q = Math.floor(bar / 1) % 8
    const full = (bar >= 6 && bar < 10) || (bar >= 14 && bar < 26) || (bar >= 34 && bar < 46)
    if (bar >= 2 && bar < 46) {
      const stabs = full ? [0, 0.75, 1.5, 2.5, 3.25] : [0]
      for (const x of stabs) {
        const d = (full ? 0.4 : 3.6) * s.beat
        ch.wide(
          pad(
            triad[q].map(n => sa + n),
            d,
            s.r,
            { cut: full ? 4200 : 1500, attack: full ? 0.01 : 0.3, release: 0.18, voices: 6 }
          ),
          s.at(b + x),
          full ? 1 : 0.6
        )
      }
    }
    if (full) grid(s, kick, { kick: 'x...x...x...x...' }, b, 1)
    else if (bar >= 10 && bar < 14) grid(s, kick, { kick: 'x.......x.....x.' }, b, 1)
    if (full)
      grid(
        s,
        dr,
        { hat: 'x.o.x.o.x.o.x.oo', open: '..x...x...x...x.', clap: '....x.......x...' },
        b,
        1
      )
    else if (bar >= 10) grid(s, dr, { hat: 'x.o.x.o.x.o.x.o.', rim: '....x.......x...' }, b, 1, 0.8)
    if (bar >= 2 && bar < 46 && !(bar >= 26 && bar < 30))
      chaal(s, dh, b, 1, bar < 6 ? 0.7 : full ? 0.95 : 0.6)
  }
  const low: Note[] = []
  for (let bar = 6; bar < 46; bar++) {
    if (bar >= 26 && bar < 30) continue
    for (const [x, d, up] of [
      [0, 0.7, 0],
      [0.75, 0.5, 0],
      [1.5, 0.9, 0],
      [2.5, 0.7, 12],
      [3.25, 0.6, 0]
    ])
      low.push({ t: s.at(bar * 4 + x), d: d * s.beat, m: 28 + roots[bar % 8] + up, v: 0.85 })
  }
  const b1 = sub(low, s.seconds, { drive: 3, decay: 0.6, punch: 5 })
  bs.wide([b1, b1.slice()], 0)
  // The middle drops to a drone and one plucked line before the last chorus.
  notes(st, at(verse, 104, 0.9), n =>
    sitar(n.m, 1.6, s.r, {
      v: n.v,
      bend: t =>
        n.d > 0.6 ? 2 * clamp((t - 0.25) / 0.2, 0, 1) - 2 * clamp((t - 0.8) / 0.25, 0, 1) : 0
    })
  )
  for (const b of [104, 108, 112, 116]) al.put(pluck(40, 3.4, s.r, { buzz: 1, t60: 4 }), s.at(b))
  play(s, dh, { O: 'dhol', x: 'tilli' }, 'O.xxO.xxO.xxOxOx', { at: 4, unit: 0.25, v: 0.9 })
  play(s, dh, { O: 'dhol', x: 'tilli' }, 'xxxxxxxxxxxxxxxxOxOxOxOxOOOOOOOO', {
    at: 116,
    unit: 0.125,
    v: 0.85
  })
  for (const b of [20, 52, 132]) fx.put(riser(4 * s.beat, s.r), s.at(b), 0.5)
  for (const b of [24, 56, 88, 136, 168]) fx.put(hit(samples('crash')[1].x, 0.7), s.at(b))
  return s.render()
}

/** 70 BPM trap with bansuri: half-time drums, wide pads in Charukeshi, and a singing 808. */
export function raat(): Stereo {
  const s = new Song(140, 208, 307, {
    room: { time: 2.6, damp: 0.35 },
    echoBeats: 1.5,
    echoFeedback: 0.45,
    lufs: -14,
    tail: 3
  })
  const sa = 61
  const o = { sa, beat: s.beat, unit: 1, bar: 8 }
  const kick = s.track('kick', { level: -19 })
  const dr = s.track('drums', { level: -19, rev: -20 })
  const bs = s.track('808', { level: -17.5, duck: [kick, 6] })
  const pd = s.track('pad', { level: -23.5, rev: -10, duck: [kick, 5] })
  const fl = s.track('bansuri', { level: -18, rev: -9, echo: -15 })
  const pl = s.track('pluck', { level: -23, rev: -12, echo: -13, pan: 0.2 })
  const vx = s.track('voice', { level: -23, rev: -9, echo: -13, pan: -0.15 })
  const tb = s.track('bayan', { level: -24, rev: -18 })
  const fx = s.track('fx', { level: -27, rev: -9 })
  // Charukeshi: a major third under a flat sixth and seventh, bright and sad at once.
  const A = `| S - ~G - m G R - | ~G - - - P - - - | d - ~P - m G [mG] R | ~S - - - - - . . |
    | P - ~d - n - d P | ~S' - - - n d ~P - | m - [Pm] G R - n, R | ~S - - - - - . . |`
  const B = `| S' - - - ~R' - S' - | n - ~d - P - - - | m P d n ~d - P m | ~G - - - - - . . |
    | S' - - - ~G' - R' S' | n - ~R' - S' - - - | [dn] d P m G - R - | ~S - - - - - . . |`
  const roots = [0, 0, 5, 0, 7, 0, 5, 0]
  const chords = [
    [0, 4, 7, 14],
    [0, 4, 7, 12],
    [-4, 0, 5, 8],
    [0, 4, 7, 12],
    [-5, -2, 2, 5],
    [-2, 4, 7, 12],
    [-4, 0, 5, 8],
    [0, 4, 7, 12]
  ]
  const f = [
    ...sargam(A, { ...o, start: 16 }),
    ...sargam(A, { ...o, start: 48, v: 0.8 }),
    ...sargam(B, { ...o, start: 80, v: 0.8 }),
    ...sargam(A, { ...o, start: 136, v: 0.8 }),
    ...sargam(B, { ...o, start: 168, v: 0.85 })
  ].filter(n => n.t < 206 * s.beat)
  // Sections last 32 beats, or 64 at the end, so the last B plays one half.
  fl.wide(both(bansuri(s, f, { slide: 0.3, vibrato: 0.32 }), 15), 0)
  for (let bar = 0; bar < 25; bar++) {
    const b = bar * 8
    const q = bar < 2 ? 0 : (bar - 2) % 8
    pd.wide(
      pad(
        chords[q].map(n => 49 + n),
        7.8 * s.beat,
        s.r,
        { cut: bar < 2 ? 700 : 1700, attack: 0.5, release: 1.4, voices: 6 }
      ),
      s.at(b)
    )
    // A music-box line of plucked strings turns over each chord.
    if (bar >= 2 && bar !== 14)
      for (let i = 0; i < 16; i++) {
        const c = chords[q]
        const n = c[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]] + (i % 8 > 4 ? 12 : 0)
        pl.put(
          pluck(61 + n, 0.7, s.r, { v: i % 4 ? 0.45 : 0.65, damp: 0.25, t60: 1.6, tone: 5200 }),
          s.human(b + i / 2, 4)
        )
      }
    const drums = (bar >= 6 && bar < 14) || (bar >= 17 && bar < 25)
    if (drums) {
      grid(
        s,
        kick,
        { kick: bar % 2 ? 'x.........x.......x.............' : 'x.............x.....x...........' },
        b,
        1
      )
      grid(
        s,
        dr,
        {
          snare: '................x...............',
          clap: '................x..............o',
          hat:
            bar % 4 === 3 ? 'x.x.x.x.x.x.RRx.x.x.x.x.xxxxRRRR' : 'x.x.x.x.x.xxx.x.x.x.x.R.x.x.x.x.',
          open: '......................x.........'
        },
        b,
        1
      )
      if (bar % 2)
        tb.put(
          membrane(
            82,
            [
              [1, 1, 1.1],
              [2, 0.3, 0.5]
            ],
            { r: s.r, hit: 0.3, bend: t => 0.8 + 0.7 * clamp((t - 0.05) / 0.3, 0, 1) }
          ),
          s.at(b + 6)
        )
    }
  }
  const low: Note[] = []
  for (let bar = 6; bar < 25; bar++) {
    if (bar >= 14 && bar < 17) continue
    const r = 25 + roots[(bar - 2) % 8]
    low.push({ t: s.at(bar * 8), d: 3.2 * s.beat, m: r, v: 0.9 })
    low.push({
      t: s.at(bar * 8 + (bar % 2 ? 4.5 : 5)),
      d: 1 * s.beat,
      m: r + (bar % 2 ? 7 : 0),
      v: 0.8
    })
    low.push({
      t: s.at(bar * 8 + 6),
      d: 1.8 * s.beat,
      m: r + (bar % 4 === 3 ? 12 : 0),
      v: 0.75,
      slide: true
    })
  }
  const b1 = sub(low, s.seconds, { drive: 2.4, decay: 1.3, punch: 8 })
  bs.wide([b1, b1.slice()], 0)
  const hum = sargam(
    '| P - - - d - P - | ~G - - - - - . . | m - - - P - m - | ~R - - - - - . . |',
    { ...o, v: 0.7 }
  )
  for (const b of [80, 168])
    vx.put(
      vowel(
        s,
        hum.map(n => ({ ...n, t: n.t + b * s.beat })),
        OO,
        AA
      ),
      0
    )
  for (const b of [40, 128]) fx.put(riser(8 * s.beat, s.r), s.at(b), 0.4)
  for (const b of [48, 136]) fx.put(hit(samples('crash')[0].x, 0.5), s.at(b))
  return s.render()
}

/** Station ident: a dhol roll into one bright chord with a tumbi tag. */
export function ident(): Stereo {
  const s = new Song(106, 7, 17, { room: { time: 1.5 }, echoBeats: 0.75, lufs: -14, tail: 1.5 })
  const dh = s.track('dhol', { level: -17, rev: -16 })
  const tm = s.track('tumbi', { level: -18, rev: -14, echo: -12 })
  const pd = s.track('pad', { level: -20, rev: -10 })
  const bs = s.track('808', { level: -18 })
  play(s, dh, { O: 'dhol', x: 'tilli' }, 'O.xxO.xxOxOxOOOOO', { at: 0, unit: 0.25, v: 1 })
  notes(
    tm,
    sargam("P n S' [PD] [nD] P S' .", { sa: 64, unit: 0.5, beat: s.beat, start: 0, v: 0.9 }),
    n => tumbi(n.m, 0.4, s.r, n.v)
  )
  pd.wide(
    pad([52, 59, 64, 68, 71, 74], 1.6, s.r, { cut: 4000, attack: 0.02, release: 1.2, voices: 6 }),
    s.at(4)
  )
  const x = sub([{ t: s.at(4), d: 1.8, m: 28, v: 0.9 }], s.seconds, { decay: 1.2 })
  bs.wide([x, x.slice()], 0)
  return s.render(false)
}
