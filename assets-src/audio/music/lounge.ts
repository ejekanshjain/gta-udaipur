/** Pichola Nights: santoor and bansuri over electric piano, brushed drums, and round bass. */
import { hz, type Mono, mono, SR, type Stereo } from '../dsp'
import { chorus, hit, machine, membrane, pad, pluck, samples, santoor } from '../instruments'
import { bansuri, bols, play, stroke, tanpura } from '../kit'
import { type Note, Song, sargam, type Track } from '../song'
import { both } from './folk'

/** An electric piano: a soft FM tine with a bell on hard notes. */
export function tines(m: number, d: number, v: number): Mono {
  const out = mono(d + 0.35)
  const w = (2 * Math.PI * hz(m)) / SR
  for (let i = 0; i < out.length; i++) {
    const t = i / SR
    const e =
      Math.exp(-t / (1.6 - m * 0.008)) *
      Math.min(1, i / 90) *
      (t > d ? Math.exp(-(t - d) / 0.08) : 1)
    const ix = v * 1.5 * Math.exp(-t / 0.35) + 0.25
    out[i] =
      (Math.sin(w * i + ix * Math.sin(w * i)) +
        0.16 * v * Math.sin(w * 14 * i) * Math.exp(-t / 0.05)) *
      e *
      v
  }
  return out
}
/** A chord on electric piano, rolled from the bottom by a few milliseconds. */
function chord(s: Song, t: Track, notes: number[], beat: number, d: number, v: number) {
  notes.forEach((m, i) => {
    const x = tines(m, d * s.beat, v * (1 - i * 0.05))
    const [l, r] = chorus(x, 0.0016, 0.8)
    t.wide([l, r], s.human(beat, 6) + i * 0.012)
  })
}
/** A finger-played bass note from the recorded bass guitar's lower neck, made round with the tone rolled off. */
const bass = (s: Song, m: number, d: number, v: number) =>
  pluck(m, d, s.r, { v, t60: 2.2, damp: 0.62, pos: 0.28, tone: 900, release: 0.05 })

function kit(
  s: Song,
  t: Track,
  at: number,
  bars: number,
  o: { kick: string; snare: string; hat: string; v?: number }
) {
  const rows: [string, string, number][] = [
    ['kick', o.kick, 0.85],
    ['snare', o.snare, 0.4],
    ['hat', o.hat, 0.34]
  ]
  for (const [name, row, g] of rows)
    for (let k = 0; k < bars; k++)
      [...row.replace(/[\s|]/g, '')].forEach((c, i) => {
        if (c === '.') return
        const v = g * (o.v ?? 1) * (c === 'x' ? 1 : 0.5) * (1 + s.r.bell() * 0.14)
        const smp = name === 'snare' && c === 'o' ? 'ghost' : c === 'O' ? 'hatopen' : name
        t.put(
          hit(s.r.pick(samples(smp)).x, v),
          s.human(at + k * 4 + i * 0.25, 7) + (name === 'snare' ? 0.008 : 0),
          1,
          name === 'hat' ? 0.25 : 0
        )
      })
}

/** 84 BPM in raag Yaman: the raised fourth keeps every chord floating. */
export function jheel(): Stereo {
  const s = new Song(84, 164, 401, {
    room: { time: 2.8, damp: 0.3 },
    echoBeats: 0.75,
    lufs: -16,
    swing: 0.12,
    tail: 4
  })
  const sa = 62
  const o = { sa, unit: 0.5, beat: s.beat, bar: 8 }
  const st = s.track('santoor', { level: -19, rev: -9, echo: -15, pan: -0.15 })
  const ep = s.track('tines', { level: -23, rev: -14 })
  const pd = s.track('pad', { level: -27, rev: -8 })
  const bs = s.track('bass', { level: -21 })
  const dr = s.track('drums', {
    level: -23,
    rev: -18,
    comp: { threshold: -14, ratio: 3, attack: 0.02 }
  })
  const sh = s.track('shaker', { level: -33, pan: 0.4 })
  const fl = s.track('bansuri', { level: -20, rev: -7, echo: -14, pan: 0.12 })
  const bl = s.track('chime', { level: -32, rev: -6 })
  const chords = [
    [50, [57, 61, 64, 66]],
    [47, [57, 61, 62, 66]],
    [52, [56, 59, 62, 66]],
    [45, [55, 59, 61, 66]]
  ] as [number, number[]][]
  const A = `| . N, R G ~P - - - | [MG] R ~G - R - - - | . G M D ~N - - - | [DN] D ~P - M G - -
    | . M D N ~S' - - - | N - [DP] M ~D - P - | . R G P ~M - G R | G - R - ~S - . . |`
  const B = `| S' - [NS'] R' ~N - - - | D - [MD] N ~P - - - | M - [GM] P ~G - R - | N, - [RG] M ~P - - -
    | [GM] [DN] S' - ~R' - S' - | [NR'] [S'N] D - ~P - - - | . G [RG] P ~R - - - | [N,R] G R - ~S - . . |`
  // Hammers tremble on long notes, the way a santoor sustains.
  const hammer = (list: Note[]) => {
    for (const n of list) {
      const strokes = n.d > s.beat * 1.4 ? Math.floor(n.d / (s.beat / 4)) : 1
      for (let i = 0; i < strokes; i++) {
        const v = n.v * (i === 0 ? 1 : 0.22 + 0.2 * Math.sin((i / strokes) * Math.PI))
        st.put(
          santoor(n.m, i === strokes - 1 ? 2.6 : 0.6, s.r, v),
          n.t + (i * s.beat) / 4 + s.r.bell() * 0.005,
          1,
          i % 2 ? 0.12 : -0.12
        )
      }
    }
  }
  hammer(sargam(A, { ...o, start: 16 }))
  hammer(sargam(A, { ...o, start: 48, v: 0.7 }))
  hammer(sargam(B, { ...o, start: 112, v: 0.8 }))
  fl.wide(
    both(
      bansuri(
        s,
        [
          ...sargam(B, { ...o, start: 80 }),
          ...sargam(
            '| ~G - - - - - R - | ~P - - - - - - - | ~M - - - - - G - | ~R - - - - - - - |'.repeat(
              2
            ),
            { ...o, start: 112, v: 0.5 }
          ),
          ...sargam(A, { ...o, start: 144, v: 0.8 }).filter(n => n.t < 160 * s.beat)
        ],
        { slide: 0.24 }
      ),
      16
    ),
    0
  )
  for (let b = 0; b < 160; b += 4) {
    const [root, up] = chords[(b / 4) % 4]
    chord(s, ep, up, b, 2.4, 0.6)
    if (b >= 16) chord(s, ep, up.slice(1), b + 2.75, 0.8, 0.4)
    pd.wide(
      pad([root, ...up.map(n => n + (b % 8 ? 0 : 12))], 3.9 * s.beat, s.r, {
        cut: 1100,
        attack: 1.1,
        release: 1.6
      }),
      s.at(b)
    )
    if (b >= 16) {
      const low = root > 50 ? root - 24 : root - 12
      bs.put(bass(s, low, 1.6 * s.beat, 0.9), s.human(b))
      bs.put(bass(s, low + 7, 0.6 * s.beat, 0.6), s.human(b + 1.75))
      bs.put(bass(s, low, 1.1 * s.beat, 0.75), s.human(b + 2.5))
      if (b % 16 === 12) bs.put(bass(s, low + 12, 0.45 * s.beat, 0.6), s.human(b + 3.5))
    }
  }
  kit(s, dr, 32, 12, {
    kick: 'x......x..x.....',
    snare: '....x..o.o..x...',
    hat: 'x.o.x.o.x.o.x.oo'
  })
  kit(s, dr, 80, 19, {
    kick: 'x......x..x....o',
    snare: '....x..o.o..x..o',
    hat: 'x.o.x.oOx.o.x.oo'
  })
  for (let b = 32; b < 156; b += 0.5) sh.put(stroke('shaker', b % 1 ? 0.8 : 0.45, s.r), s.human(b))
  for (const b of [0, 32, 80, 112, 160]) bl.put(hit(samples('chime')[0].x, 0.6, 1.5), s.at(b))
  return s.render()
}

/** 76 BPM in raag Bageshri: bansuri, tabla, and a late-night Rhodes. */
export function ghat(): Stereo {
  const s = new Song(76, 132, 433, {
    room: { time: 3.2, damp: 0.35 },
    echoBeats: 0.75,
    echoFeedback: 0.5,
    lufs: -16,
    tail: 4
  })
  const sa = 60
  const o = { sa, unit: 0.5, beat: s.beat, bar: 8 }
  const fl = s.track('bansuri', { level: -18.5, rev: -8, echo: -16, pan: -0.05 })
  const ep = s.track('tines', { level: -22.5, rev: -14, echo: -22 })
  const pd = s.track('pad', { level: -26, rev: -8 })
  const bs = s.track('bass', { level: -20.5 })
  const tb = s.track('tabla', {
    level: -21,
    rev: -15,
    pan: 0.1,
    comp: { threshold: -18, ratio: 2.5 }
  })
  const kk = s.track('kick', { level: -23 })
  const st = s.track('santoor', { level: -25, rev: -7, echo: -12, pan: 0.35 })
  const tp = s.track('tanpura', { level: -33 })
  // C minor ninth, F ninth, A half-diminished over C, G minor seventh.
  const chords = [
    [36, [58, 62, 63, 67]],
    [41, [57, 60, 63, 67]],
    [36, [58, 62, 63, 67]],
    [34, [57, 60, 62, 65]]
  ] as [number, number[]][]
  const A = `| . n, S g ~m - - - | [gm] D ~m - g R S - | . S g m ~D - - - | n - [Dn] D ~m - - -
    | . g m D ~n - D - | ~S' - - - [nS'] n D m | . D [nD] m ~g - [mg] R | g - R - ~S - . . |`
  const B = `| m - D n ~S' - - - | [nS'] [g'R'] S' - ~n - D - | n - S' - [Dn] [S'n] D m | ~D - - - m - - -
    | [gm] [Dn] S' - ~R' - S' - | [nS'] n D - ~m - g - | m [Dm] g - ~R - S - | n, - S - ~S - . . |`
  tp.wide([tanpura(s, sa, 0, 128 * s.beat), tanpura(s, sa, 1.1, 128 * s.beat)], 0)
  fl.wide(
    both(
      bansuri(
        s,
        [
          ...sargam('| ~m - - - - - g - | ~S - - - - - . . |', { ...o, start: 4, v: 0.6 }),
          ...sargam(A, { ...o, start: 16 }),
          ...sargam(B, { ...o, start: 48, v: 0.8 }),
          ...sargam(A, { ...o, start: 96, v: 0.85 })
        ],
        { slide: 0.26, vibrato: 0.35 }
      ),
      17
    ),
    0
  )
  // An improvised-sounding santoor chorus while the flute rests.
  const solo = `| [Sg] [mD] n - D - m - | [mD] [nS'] g' - R' S' - - | [S'n] [Dm] [gm] D m - - - | [gR] [Sn,] S - g - m -
    | [Sg] [mD] [nS'] [g'm'] g' R' S' - | [nD] [mg] [mD] [nD] m - g - | [mD] n [Dm] g R - S - | [n,S] [gm] D - m - - - |`
  for (const n of sargam(solo, { ...o, start: 80, v: 0.75 }).filter(n => n.t < 98 * s.beat))
    st.put(santoor(n.m + 12 > 86 ? n.m : n.m + 12, 2, s.r, n.v), n.t + s.r.bell() * 0.006)
  for (let b = 0; b < 128; b += 4) {
    const [root, up] = chords[(b / 4) % 4]
    chord(s, ep, up, b, 1.4, 0.6)
    chord(s, ep, up, b + 1.5, 1.8, 0.42)
    pd.wide(
      pad([root + 12, ...up], 3.9 * s.beat, s.r, { cut: 900, attack: 1.2, release: 1.8 }),
      s.at(b)
    )
    if (b < 16) continue
    for (const [x, m, d] of [
      [0, 0, 1.3],
      [1.5, 0, 0.4],
      [2.5, 7, 0.5],
      [3, 12, 0.6]
    ])
      bs.put(bass(s, root + m, d * s.beat, x ? 0.7 : 0.95), s.human(b + x))
    kk.put(machine('kick', 0.8, s.r), s.at(b))
    kk.put(machine('kick', 0.55, s.r), s.at(b + 2.5))
    kk.put(machine('rim', 0.4, s.r), s.human(b + 1), 1, 0.2)
    kk.put(machine('rim', 0.4, s.r), s.human(b + 3), 1, 0.2)
  }
  bols(s, tb, hz(sa), 'D...n.e.|..n.k.e.', { at: 16, unit: 0.25, times: 8, v: 0.65 })
  bols(s, tb, hz(sa), 'D.eng.n.|k.n.D.ek', { at: 48, unit: 0.25, times: 7, v: 0.75 })
  bols(s, tb, hz(sa), 'DeneDenengnknene', { at: 76, unit: 0.25, v: 0.8 })
  bols(s, tb, hz(sa), 'D.engen.|k.nenDek', { at: 80, unit: 0.25, times: 11, v: 0.75 })
  bols(s, tb, hz(sa), 'D.neD.neDenekene', { at: 124, unit: 0.25, v: 0.8 })
  tb.put(
    membrane(
      75,
      [
        [1, 1, 1.4],
        [2, 0.3, 0.6]
      ],
      { r: s.r, hit: 0.3, bend: t => 0.9 + 0.5 * Math.min(1, t * 3) }
    ),
    s.at(128),
    0.5
  )
  play(s, kk, { s: 'shaker' }, 's.ss', { at: 48, unit: 0.25, times: 76, v: 0.22, pan: -0.4 })
  return s.render()
}

/** Station ident: a santoor run that settles on a late chord. */
export function ident(): Stereo {
  const s = new Song(84, 6, 51, { room: { time: 3 }, echoBeats: 0.75, lufs: -16, tail: 2.5 })
  const st = s.track('santoor', { level: -18, rev: -8, echo: -14 })
  const ep = s.track('tines', { level: -21, rev: -10 })
  for (const n of sargam("[SRGM] [DNS'R'] ~G' - - -", { sa: 62, unit: 0.75, beat: s.beat }))
    st.put(santoor(n.m, 2, s.r, n.v), n.t)
  chord(s, ep, [50, 57, 61, 64, 68], 1.5, 3, 0.7)
  return s.render(false)
}
