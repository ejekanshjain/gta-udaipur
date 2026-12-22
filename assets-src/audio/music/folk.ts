/** Radio Marudhar: Rajasthani folk. Raag Maand, a Kalbeliya dance, and raag Desh. */
import { Biquad, clamp, hz, type Mono, mono, SR, type Stereo } from '../dsp'
import { morchang, pluck, santoor } from '../instruments'
import { bansuri, bols, play, sarangi, stroke, tanpura } from '../kit'
import { type Note, Song, sargam, type Track } from '../song'

const DHOLAK = { D: 'D', G: 'G', B: 'B', N: 'N', T: 'T', K: 'K' }
const shift = (n: Note[], m: number, v = 1) => n.map(x => ({ ...x, m: x.m + m, v: x.v * v }))

/** Rows of plucked notes on a track, for ektara and santoor parts. */
function strum(s: Song, t: Track, notes: Note[], f: (n: Note) => Mono, pan = 0) {
  for (const n of notes) t.put(f(n), Math.max(0, n.t + s.r.bell() * 0.006), n.v, pan)
}

/** A jaw harp riding the groove. Each letter picks a mouth shape. */
function harp(
  s: Song,
  t: Track,
  sa: number,
  text: string,
  o: { at: number; times: number; v?: number }
) {
  const mouth: Record<string, [number, number]> = {
    o: [0.1, 0.2],
    a: [0.75, 0.6],
    w: [0.1, 1],
    y: [1, 0.15],
    i: [0.95, 1]
  }
  const seq = [...text.replace(/[\s|]/g, '')]
  for (let k = 0; k < o.times; k++)
    seq.forEach((c, i) => {
      if (c === '.') return
      const b = o.at + (k * seq.length + i) * 0.25
      const v = (o.v ?? 0.7) * (i % 4 === 0 ? 1 : 0.7) * (1 + s.r.bell() * 0.15)
      t.put(morchang(sa, 0.25 * s.beat, mouth[c], v, s.r), s.human(b))
    })
}

/** Maand at a walking pace: kamaicha prelude, sarangi verse, khartal break, and a tihai to close. */
export function dhora(): Stereo {
  const s = new Song(92, 162, 11, { room: { time: 1.5, damp: 0.45 }, lufs: -15 })
  const sa = 62
  const o = { sa, unit: 0.5, beat: s.beat, bar: 8 }
  const ring = [50, 57, 62, 64, 66, 67, 69, 71, 73, 74, 76, 78]
  const lead = s.track('sarangi', {
    level: -18,
    rev: -13,
    pan: -0.08,
    comp: { threshold: -20, ratio: 2.5 }
  })
  const kam = s.track('kamaicha', { level: -22, rev: -14, pan: 0.22 })
  const dr = s.track('dholak', {
    level: -18,
    rev: -19,
    pan: 0.06,
    comp: { threshold: -16, ratio: 3, attack: 0.012 }
  })
  const kh = s.track('khartal', { level: -28, rev: -15, pan: -0.42 })
  const mo = s.track('morchang', { level: -28, rev: -20, pan: 0.42 })
  const tp = s.track('tanpura', { level: -31 })
  const ek = s.track('ektara', { level: -28, rev: -18, pan: 0.3 })
  const gh = s.track('ghungroo', { level: -30, rev: -12, pan: -0.2 })

  const A = `| S - ~G R m - G - | P - [mP] D P - - - | D - ~N P D - m P | G - [Rm] G S - . .
    | S - ~G R m - G P | D - [PD] N ~S' - - - | S' [ND] P m P [mG] R G | S - - - . . . . |`
  const B = `| P - D P N - D N | ~S' - - - [S'R'] S' N S' | R' - ~S' N S' - D - | P - [DN] D P - - -
    | P - D N ~S' - [ND] P | m - P D P - m G | ~m - G R [GR] S N, D, | ~S - - - . . . . |`
  const prelude = `| S - - ~R G - - - | ~m - G R ~S - - - | S - [RG] m ~P - - - | D - [Pm] G R [GR] ~S - |`

  tp.wide([tanpura(s, sa, 0, 160 * s.beat), tanpura(s, sa, 0.9, 160 * s.beat)], 0)
  kam.wide(
    both(
      sarangi(s, shift(sargam(prelude, { ...o, start: 1 }), -12), ring, { low: true, slide: 0.32 })
    ),
    0
  )
  const melody = [
    ...sargam(A, { ...o, start: 16 }),
    ...sargam(B, { ...o, start: 48 }),
    ...sargam(A, { ...o, start: 96, v: 0.82 }),
    ...sargam(B, { ...o, start: 128, v: 0.86 })
  ]
  lead.wide(both(sarangi(s, melody, ring)), 0)
  // The kamaicha answers in the gaps, then bows a low pulse under the second half.
  const reply = [
    ...sargam("| . . . . . . [S'N] [DP] | m G R S . . . . |", { ...o, start: 44 }),
    ...sargam('| . . . . [GR] [SR] G P | m G R [GR] S . . . |', { ...o, start: 76 }),
    ...sargam('| S, - S, P, S, - P, D, | S, - S, P, S, - N, - |'.repeat(4), {
      ...o,
      start: 96,
      v: 0.5
    })
  ]
  kam.wide(both(sarangi(s, shift(reply, -12), ring, { low: true, vibrato: 0.12 })), 0)

  play(s, dr, DHOLAK, 'D...N...|K...N...', { at: 16, unit: 0.25, times: 3, v: 0.62 })
  play(s, dr, DHOLAK, 'D.G.N.T.|N.K.B.NT', { at: 28, unit: 0.25, times: 4, v: 0.75 })
  play(s, dr, DHOLAK, 'D.G.N.TK|N.KTB.N.', { at: 44, unit: 0.25, times: 8, v: 0.8 })
  play(s, dr, DHOLAK, 'D.GTN.TK|N.KTB.NT', { at: 76, unit: 0.25, times: 1, v: 0.85 })
  // The break: dholak and khartal trade bars.
  play(s, dr, DHOLAK, 'DTKTNTKT|B.NTD.D.', { at: 80, unit: 0.25, v: 0.95 })
  play(s, dr, DHOLAK, 'D...N...|....B.B.', { at: 84, unit: 0.25, v: 0.7 })
  play(s, dr, DHOLAK, 'DTNTKTNT|BTNTBTNT', { at: 88, unit: 0.25, v: 0.95 })
  play(s, dr, DHOLAK, 'D.D.D...|NTNTDTDT', { at: 92, unit: 0.25, v: 1 })
  play(s, dr, DHOLAK, 'D.GTN.TK|N.KTB.NT D.G.NTTK|NTK.B.NT', {
    at: 96,
    unit: 0.25,
    times: 7,
    v: 0.86
  })
  play(s, dr, DHOLAK, 'D.N.D...|D.N.D...', { at: 152, unit: 0.25, v: 0.95 })
  play(s, dr, DHOLAK, 'D.N.D...', { at: 156, unit: 0.25, v: 1.05 })
  play(s, kh, { x: 'khartal' }, 'x.xxx.xxx.xxx.xx', { at: 48, unit: 0.25, times: 8, v: 0.7 })
  play(s, kh, { x: 'khartal' }, 'x.x.x.x.xxxxxxxx', { at: 80, unit: 0.25, v: 0.8 })
  play(s, kh, { x: 'khartal' }, 'xxxxxxxxx.xxxxxxxxxxxxxxx.x.x.x.', {
    at: 84,
    unit: 0.125,
    v: 0.95
  })
  play(s, kh, { x: 'khartal' }, 'x.xxx.xxx.xxxxxx', { at: 88, unit: 0.25, times: 17, v: 0.78 })
  harp(s, mo, 38, 'w.oaw.oa|y.oaw.yi', { at: 16, times: 8, v: 0.6 })
  harp(s, mo, 38, 'woaowoya|w.yiwoya', { at: 48, times: 16, v: 0.75 })
  harp(s, mo, 38, 'woaowoya|w.yiwoya', { at: 112, times: 10, v: 0.7 })
  for (const at of [16, 48, 96, 128, 156]) gh.put(stroke('ghungroo', 0.8, s.r), s.at(at))
  const drone = sargam('| S - P, S - P, S - |'.repeat(35), { ...o, start: 16 })
  strum(s, ek, shift(drone, -12), n => pluck(n.m, 1.1, s.r, { t60: 1.6, damp: 0.35, buzz: 0.6 }))
  return s.render()
}

/** Two copies of a mono part a few milliseconds apart, for width without phase trouble in mono. */
export function both(x: Mono, ms = 11): Stereo {
  const d = Math.round((SR * ms) / 1000)
  const R = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) R[i] = x[i] * 0.72 + (i >= d ? x[i - d] : 0) * 0.32
  return [x.slice(), R]
}

/** A pungi: two reed pipes in one gourd. One plays the melody with quick trills, the other holds sa. */
export function pungi(s: Song, notes: Note[], sa: number, from: number, to: number): Mono {
  const out = mono(s.seconds)
  const f1 = new Biquad('peak', 950, 2.2, 13)
  const f2 = new Biquad('peak', 1900, 2.5, 11)
  const f3 = new Biquad('peak', 3300, 2, 7)
  const lp = new Biquad('low', 6500, 0.7)
  const hp = new Biquad('high', 260)
  let k = -1
  let m = sa
  let level = 0
  let p1 = 0
  let p2 = 0
  let wob = 0
  for (let i = Math.round(from * SR); i < Math.min(out.length, (to + 0.4) * SR); i++) {
    const t = i / SR
    while (k + 1 < notes.length && t >= notes[k + 1].t) k++
    const n = k >= 0 && t < notes[k].t + notes[k].d + 0.02 ? notes[k] : undefined
    if (n) {
      const since = t - n.t
      const trill = n.d > 0.5 && since > 0.18 ? 0.22 * Math.sin(since * 2 * Math.PI * 6.6) : 0
      m += (n.m + trill - m) * (n.slide ? 0.0006 : 0.004)
    }
    level += ((n ? n.v : 0) - level) * 0.0012
    wob += (s.r.bi() * 0.03 - wob) * 0.001
    const saw = (p: number, w: number) => (p < w ? 1 - (2 * p) / w : -0.35) - 0.1
    p1 = (p1 + hz(m + wob * 3) / SR) % 1
    p2 = (p2 + hz(sa + wob * 2) / SR) % 1
    const env = clamp((t - from) / 0.15, 0, 1) * clamp((to + 0.35 - t) / 0.35, 0, 1)
    const x = saw(p1, 0.34) * level + saw(p2, 0.3) * 0.3 * env + s.r.bi() * 0.015 * env
    out[i] = lp.tick(f3.tick(f2.tick(f1.tick(hp.tick(x))))) * 0.16 * env
  }
  return out
}

/** A fast snake-charmer dance: pungi over dholak, khartal, and hand claps, with the sarangi joining in. */
export function kalbeliya(): Stereo {
  const s = new Song(132, 194, 23, { room: { time: 1.1, damp: 0.5 }, lufs: -14.5 })
  const sa = 61
  const o = { sa, unit: 0.5, beat: s.beat, bar: 8 }
  const pu = s.track('pungi', { level: -18, rev: -15, pan: -0.1, echo: -22 })
  const sg = s.track('sarangi', { level: -19, rev: -13, pan: 0.25 })
  const dr = s.track('dholak', {
    level: -17.5,
    rev: -20,
    comp: { threshold: -15, ratio: 3, attack: 0.01 }
  })
  const dl = s.track('dhol', { level: -19.5, rev: -16 })
  const kh = s.track('khartal', { level: -28, rev: -16, pan: -0.4 })
  const cl = s.track('claps', { level: -26, rev: -12, pan: 0.15 })
  const mo = s.track('morchang', { level: -29, pan: 0.45, rev: -20 })
  const gh = s.track('ghungroo', { level: -29, rev: -14, pan: 0.3 })
  const A = `| ^S S [Rg] R ~g - R S | n, S R g ~R - - - | ^m m [Pm] g ~m - g R | S [gR] S n, ~S - - - |`
  const A2 = `| ^S S [Rg] R ~g - [RS] [Rg] | m [gR] S R ~g - - - | ^P P [DP] m ~P [mg] R g | [Rg] R S n, ~S - - - |`
  const B = `| ^P P [DP] m ~P - m g | m P [nD] P ~m - - - | ^n D P m P [mg] R g | R [gR] S n, ~S - . . |`
  const B2 = `| ^S' - n D ~n - D P | [Dn] D P m ~P - - - | ^n D [Pm] P m [gR] [Rg] m | [gR] S n, R ~S - - - |`
  const at = (t: string, bar: number, v = 0.8) => sargam(t, { ...o, start: bar * 4, v })
  const lead = [
    ...sargam(
      '| ~S - - - - - ~g R | S - - - ~P - - - | ~m - [gR] S ~R - - - | [Rg] [mg] R S n, - ~S - |',
      { ...o }
    ),
    ...at(A, 4),
    ...at(A2, 8),
    ...at(B, 12),
    ...at(B2, 16),
    ...at(A, 24),
    ...at(B, 28, 0.9),
    ...at(B2, 32, 0.9),
    ...at(A2, 40, 0.95),
    ...at(A, 44, 0.95)
  ]
  pu.wide(both(pungi(s, lead, sa, 0, 192 * s.beat), 7), 0)
  const ring = [49, 56, 61, 63, 64, 66, 68, 70, 71, 73]
  sg.wide(
    both(
      sarangi(
        s,
        [
          ...sargam("| . . . . [S'n] [DP] m g | R - - - . . . . |", { ...o, start: 84 }),
          ...at(B, 28),
          ...at(B2, 32),
          ...at(
            "| ~S' - - - n - D - | ~P - - - m - g - | ~m - - - g - R - | ~S - - - - - . . |",
            36,
            0.75
          ),
          ...at(A2, 40),
          ...at(A, 44)
        ].filter(n => n.t < 192 * s.beat),
        ring,
        { slide: 0.12 }
      )
    ),
    0
  )
  play(s, dr, DHOLAK, 'D.TKN.K.|B.N.K.NT', { at: 16, unit: 0.25, times: 15, v: 0.85 })
  play(s, dr, DHOLAK, 'DTKTDTKT|NTNTB.B.', { at: 76, unit: 0.25, v: 1 })
  // The drum break builds from dhol alone to everyone.
  play(s, dr, DHOLAK, 'D.TKNTK.|BTN.KTNT', { at: 80, unit: 0.25, times: 3, v: 0.95 })
  play(s, dr, DHOLAK, 'DTNTDTNT|DTDTDTDT', { at: 92, unit: 0.25, v: 1.05 })
  play(s, dr, DHOLAK, 'D.TKN.KT|BTN.KTNT', { at: 96, unit: 0.25, times: 23, v: 0.92 })
  play(s, dl, { O: 'dhol', x: 'tilli' }, 'O...x.x.|..O.x...', {
    at: 48,
    unit: 0.25,
    times: 8,
    v: 0.7
  })
  play(s, dl, { O: 'dhol', x: 'tilli' }, 'O..xx.xx|O.O.x.xx', {
    at: 80,
    unit: 0.25,
    times: 4,
    v: 0.95
  })
  play(s, dl, { O: 'dhol', x: 'tilli' }, 'O...x.xx|..O.x.x.', {
    at: 96,
    unit: 0.25,
    times: 23,
    v: 0.85
  })
  play(s, kh, { x: 'khartal' }, 'x.xxx.xxx.xxxxxx', { at: 32, unit: 0.25, times: 12, v: 0.75 })
  play(s, kh, { x: 'khartal' }, 'xxxxxxxxx.x.x.x.xxxxxxxxxxxxxxxx', {
    at: 80,
    unit: 0.125,
    times: 4,
    v: 0.85
  })
  play(s, kh, { x: 'khartal' }, 'x.xxx.xxx.xxxxxx', { at: 96, unit: 0.25, times: 23, v: 0.8 })
  play(s, cl, { c: 'clap' }, '..c...c.', { at: 64, unit: 0.5, times: 4, v: 0.8 })
  play(s, cl, { c: 'clap' }, '..c...cc', { at: 80, unit: 0.5, times: 27, v: 0.9 })
  harp(s, mo, 37, 'w.wow.ya', { at: 16, times: 16, v: 0.6 })
  harp(s, mo, 37, 'wowowoya', { at: 96, times: 46, v: 0.65 })
  play(s, gh, { g: 'ghungroo' }, 'g...g.g.', { at: 80, unit: 0.5, times: 14, v: 0.8 })
  // Three equal phrases end the dance on the first beat.
  play(s, dr, DHOLAK, 'D.D.D...', { at: 188, unit: 0.25, times: 2, v: 1.1 })
  play(s, dl, { O: 'dhol' }, 'O', { at: 192, unit: 1, v: 1.1 })
  play(s, gh, { g: 'ghungroo' }, 'g', { at: 192, unit: 1, v: 1 })
  return s.render()
}

/** Raag Desh in six: bansuri and santoor for the rains. */
export function sawan(): Stereo {
  const s = new Song(152, 236, 37, { room: { time: 2.4, damp: 0.35 }, echoBeats: 1, lufs: -15.5 })
  const sa = 62
  const o = { sa, unit: 1, beat: s.beat, bar: 6 }
  const ring = [50, 57, 62, 64, 66, 67, 69, 71, 72, 73, 74, 76]
  const bn = s.track('bansuri', { level: -17.5, rev: -9, pan: -0.12, echo: -19 })
  const sg = s.track('sarangi', { level: -18, rev: -11, pan: 0.2 })
  const st = s.track('santoor', { level: -22.5, rev: -10, pan: 0.32, echo: -20 })
  const tb = s.track('tabla', { level: -19.5, rev: -17, comp: { threshold: -18, ratio: 2.5 } })
  const tp = s.track('tanpura', { level: -29 })
  const mj = s.track('manjira', { level: -32, rev: -12, pan: -0.45 })
  const lo = s.track('low string', { level: -25, rev: -20 })
  const A = `| R - m P - - | ~N - S' - - - | [R'S'] n D ~P - - | m G R ~G S -
    | R - m P [DP] m | G - ~R - - - | [Rm] P n D P [mG] | R G N, ~S - - |`
  const B = `| m - P N - N | ~S' - - - - - | N S' R' [m'G'] ~R' S' | [R'S'] n D ~P - -
    | P R' - ~S' n D | P D m G ~R - | R m P n D P | m G R ~G S - |`
  tp.wide([tanpura(s, sa, 0, 232 * s.beat), tanpura(s, sa, 1.3, 232 * s.beat)], 0)
  bn.wide(
    both(
      bansuri(s, [
        ...sargam("| ~R - - - - - | [Rm] P - - ~N S' | S' - - ~n D P | [mG] R - ~G S - |", o),
        ...sargam(A, { ...o, start: 24 }),
        ...sargam(A, { ...o, start: 72, v: 0.85 }),
        ...sargam(A, { ...o, start: 168, v: 0.9 }),
        ...sargam("| R - m P - - | ~N - S' - - - | ~S' - - - - - |", { ...o, start: 216 })
      ]),
      14
    ),
    0
  )
  sg.wide(
    both(
      sarangi(
        s,
        [
          ...sargam(B, { ...o, start: 120 }),
          ...sargam('| R - - - - - | m - - G - - | P - - - - - | R - - S - - |', {
            ...o,
            start: 192,
            v: 0.55
          })
        ],
        ring,
        { slide: 0.26 }
      )
    ),
    0
  )
  // The santoor opens with a roll, fills the gaps, then runs in steady thirds.
  const hammer = (n: Note) => santoor(n.m, 2.2, s.r, n.v)
  const fill = sargam(
    `| . . . [S'n] [DP] [mG] | R . . . [Rm] [PN] | S' . . . . . | . . . [RG] [S,] . |`.replace(
      '[S,]',
      'S'
    ),
    { ...o, start: 72 }
  )
  strum(s, st, sargam("| [SRmP] [NS'R'm'] R' . . . | . . . . . . |", { ...o, start: 18 }), hammer)
  strum(s, st, [...fill, ...fill.map(n => ({ ...n, t: n.t + 24 * s.beat }))], hammer)
  const run = `| [RS] [mR] [Pm] [NP] [S'N] [R'S'] | [nS'] [Dn] [PD] [mP] [Gm] [RG] | [mR] [Pm] [nP] [DP] [mP] [Gm] | [RG] [SR] [N,S] [RS] [mG] R |`
  for (const b of [120, 144, 168, 192])
    strum(s, st, sargam(run, { ...o, start: b, v: 0.5 }), hammer)
  strum(s, st, sargam("| S - . . . . | [SRmP] [NS'R'] ~S' - - - |", { ...o, start: 222 }), hammer)
  const root = sargam('| S - - P - - | S - - N, - P, | R - - P, - - | S - - P, - - |'.repeat(8), {
    ...o,
    start: 24
  })
  strum(s, lo, root, n => pluck(n.m - 24, 1.6, s.r, { t60: 2.4, damp: 0.5, tone: 2200, buzz: 0.3 }))
  bols(s, tb, hz(62), 'D.t.n.|D.u.n.', { at: 24, unit: 0.5, times: 8, v: 0.6 })
  bols(s, tb, hz(62), 'D.Den.|T.nek.', { at: 72, unit: 0.5, times: 8, v: 0.72 })
  bols(s, tb, hz(62), 'D.Dene|TeneDe', { at: 120, unit: 0.5, times: 16, v: 0.8 })
  bols(s, tb, hz(62), 'DeneDe|neDeneD', { at: 216, unit: 0.5, v: 0.85 })
  for (let b = 72; b < 216; b += 3) mj.put(stroke('manjira', b % 6 ? 0.45 : 0.7, s.r), s.human(b))
  mj.put(stroke('manjira', 0.9, s.r), s.at(222))
  return s.render()
}

/** Station ident: a jaw-harp twang, a khartal roll, and a sarangi call. */
export function ident(): Stereo {
  const s = new Song(120, 9, 5, { room: { time: 1.8 }, lufs: -15, tail: 1.5 })
  const sg = s.track('sarangi', { level: -18, rev: -9 })
  const mo = s.track('morchang', { level: -20, rev: -16 })
  const kh = s.track('khartal', { level: -26, rev: -12, pan: -0.3 })
  const na = s.track('nagada', { level: -18, rev: -12 })
  harp(s, mo, 38, 'w.woy.wi', { at: 0, times: 2, v: 0.9 })
  sg.wide(
    both(
      sarangi(
        s,
        sargam("[PD] [NS'] R' [S'N] ~S' - - -", { sa: 62, unit: 0.75, beat: s.beat, start: 1.5 }),
        [50, 57, 62, 66, 69, 74]
      )
    ),
    0
  )
  play(s, kh, { x: 'khartal' }, 'xxxxxxxxxxxx', { at: 2.5, unit: 0.125, v: 0.9 })
  play(s, na, { O: 'nagada' }, 'O..O.O..O', { at: 0, unit: 0.5, v: 0.8 })
  return s.render(false)
}
