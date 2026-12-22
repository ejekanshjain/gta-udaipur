/** Music tied to play: the title theme, three mission tension loops, and short stingers. */
import {
  add,
  clamp,
  fade,
  filter,
  gain,
  limit,
  type Mono,
  mono,
  noise,
  pink,
  SR,
  type Stereo
} from '../dsp'
import {
  hit,
  legato,
  machine,
  membrane,
  pad,
  pluck,
  samples,
  santoor,
  sitar,
  sub,
  tumbi
} from '../instruments'
import { play, riser, sarangi, stroke, tanpura } from '../kit'
import { type Note, Song, sargam, type Track } from '../song'
import { both, pungi } from './folk'
import { grid, vowel } from './pop'
import { drums } from './rock'

const RING = [50, 57, 62, 64, 65, 67, 69, 70, 72, 74, 77]
const wideSarangi = (s: Song, n: Note[], o = {}) => both(sarangi(s, n, RING, o), 14)
const at = (s: Song, sa: number, text: string, start: number, v = 0.8, unit = 0.5) =>
  sargam(text, { sa, unit, beat: s.beat, bar: 8, start, v })
/** Low brass and strings: a saw stack whose filter opens with the attack. */
const brass = (s: Song, t: Track, notes: number[], beat: number, d: number, cut = 1300, v = 1) =>
  t.wide(pad(notes, d * s.beat, s.r, { cut, attack: 0.09, release: 0.5, voices: 6 }), s.at(beat), v)

/** "Mewar": nagada drums on the ramparts, a sarangi call that leaps a fifth, then the modern city drops in. */
export function title(): Stereo {
  const s = new Song(75, 128, 701, {
    room: { time: 3.6, damp: 0.32, pre: 0.025 },
    echoBeats: 0.75,
    lufs: -14.5,
    tail: 5
  })
  const ng = s.track('nagada', {
    level: -17.5,
    rev: -9,
    comp: { threshold: -10, ratio: 2.5, attack: 0.02 }
  })
  const nd = s.track('nagadi', { level: -23, rev: -11, pan: 0.3 })
  const sg = s.track('sarangi', { level: -17, rev: -9, echo: -19 })
  const lo = s.track('low sarangi', { level: -22, rev: -11, pan: -0.25 })
  const br = s.track('brass', { level: -21, rev: -10 })
  const tp = s.track('tanpura', { level: -29 })
  const wd = s.track('wind', { level: -34 })
  const cn = s.track('conch', { level: -23, rev: -6, pan: 0.2 })
  const kick = s.track('kick', { level: -18.5 })
  const bs = s.track('808', { level: -18, duck: [kick, 6] })
  const dr = s.track('drums', { level: -20, rev: -16 })
  const st = s.track('sitar', { level: -21, rev: -13, echo: -16, pan: 0.22 })
  const vx = s.track('voices', { level: -22.5, rev: -8 })
  const fx = s.track('fx', { level: -25, rev: -8 })
  // The call: sa leaps to pa, circles it, and falls home by a different step each time.
  const theme = `| ~S - P - - - [mg] m | ~P - - - d - P - | m - P - ~g - R g | ~R - - - S - - -
    | ~S - P - - - [mP] n | ~S' - - - n - d P | [dP] m g - ~R - g R | ~S - - - - - . . |`
  const rise = `| ~P - S' - - - [nd] n | ~R' - - - S' - n - | d - S' - ~n - d P | ~P - - - m - g -
    | ~g - m - ~P - n - | ~S' - - - g' - R' S' | [nS'] n d P ~m - g R | ~S - - - - - . . |`
  tp.wide([tanpura(s, 50, 0, 126 * s.beat), tanpura(s, 50, 1.7, 126 * s.beat)], 0)
  const air = filter(pink(s.seconds, s.r), 'band', 500, 0.5)
  for (let i = 0; i < air.length; i++)
    air[i] *= 0.5 + 0.5 * Math.sin(i / SR / 2.3) * Math.sin(i / SR / 3.7)
  wd.wide([air, filter(pink(s.seconds, s.r), 'band', 420, 0.5)], 0)
  cn.put(hit(samples('conch')[0].x, 0.8), s.at(4))
  cn.put(hit(samples('conch')[0].x, 0.8, 0.97), s.at(76))

  // Drums alone, spaced wide, then marching, then under the beat.
  play(s, ng, { O: 'nagada', o: 'nagada' }, 'O.......|O...O...', {
    at: 0,
    unit: 0.5,
    times: 2,
    v: 0.95
  })
  play(s, nd, { x: 'nagadi' }, '..xx..xx|x.x.xxxx', { at: 8, unit: 0.25, times: 1, v: 0.6 })
  play(s, ng, { O: 'nagada' }, 'O...O.O.|O...O...', { at: 16, unit: 0.5, times: 4, v: 0.75 })
  play(s, nd, { x: 'nagadi' }, 'x.xxx.x.x.xxx.xx', { at: 32, unit: 0.25, times: 4, v: 0.6 })
  play(s, ng, { O: 'nagada' }, 'O..OO.O.|O..OO.OO', { at: 48, unit: 0.5, times: 3, v: 0.95 })
  play(s, nd, { x: 'nagadi' }, 'x.xxx.xxx.xxx.xx', { at: 48, unit: 0.25, times: 6, v: 0.8 })
  play(s, ng, { O: 'nagada' }, 'O.O.O.O.OOOOOOOO', { at: 72, unit: 0.25, times: 1, v: 0.9 })
  play(s, ng, { O: 'nagada' }, 'O..O..O.|O..O..OO', { at: 80, unit: 0.5, times: 4, v: 0.85 })
  play(s, nd, { x: 'nagadi' }, 'x.xxx.xxx.xxx.xx', { at: 80, unit: 0.25, times: 8, v: 0.7 })
  play(s, ng, { O: 'nagada' }, 'O.......|O.......|O', { at: 112, unit: 0.5, v: 0.95 })

  sg.wide(
    wideSarangi(
      s,
      [
        ...at(s, 62, theme, 16, 0.75),
        ...at(s, 62, rise, 48, 0.85),
        ...at(s, 62, theme, 80, 0.9),
        ...at(s, 62, '| ~S - P - - - [mg] m | ~P - - - - - - - | ~g - R - ~S - - - |', 112, 0.6)
      ],
      { slide: 0.24, vibrato: 0.3 }
    ),
    0
  )
  lo.wide(
    wideSarangi(s, [...at(s, 50, rise, 48, 0.7), ...at(s, 50, theme, 80, 0.7)], {
      slide: 0.24,
      low: true
    }),
    0
  )
  // Dm, Bb, C, Dm, Dm, Bb, Gm, Dm
  const chords = [
    [38, 50, 57, 62],
    [34, 46, 58, 62],
    [36, 48, 55, 60],
    [38, 50, 57, 62],
    [38, 50, 57, 65],
    [34, 46, 58, 62],
    [31, 46, 55, 58],
    [38, 50, 57, 62]
  ]
  for (let i = 0; i < 8; i++) {
    brass(s, br, chords[i], 48 + i * 4, 3.7, 900 + i * 90, 0.8)
    brass(s, br, chords[i], 80 + i * 4, 1.4, 1900)
    brass(s, br, chords[i], 81.5 + i * 4, 2.1, 1500, 0.8)
  }
  brass(s, br, chords[0], 112, 7, 800, 0.8)
  const choir = at(
    s,
    62,
    '| S - - - - - - - | S - - - R - - - | m - - - g - - - | R - - - S - - - |',
    80,
    0.8
  )
  for (const [m, p] of [
    [0, -0.5],
    [0.07, 0.5],
    [-12, -0.15],
    [-11.94, 0.25]
  ]) {
    const twice = [...choir, ...choir.map(n => ({ ...n, t: n.t + 16 * s.beat }))]
    vx.put(
      vowel(
        s,
        twice.map(n => ({ ...n, m: n.m + m })),
        [480, 900, 2450],
        [700, 1150, 2500]
      ),
      0,
      1,
      p
    )
  }
  // The drop, felt at 150: half-time clap, rolling hats, a sliding 808, and a sitar figure.
  grid(s, kick, { kick: 'x.....x...x.....|x..x......x.....' }, 80, 4)
  for (let bar = 0; bar < 8; bar++) {
    for (let i = 0; i < 32; i++) {
      const roll = bar % 4 === 3 && i > 25
      if (i % 2 === 0 || roll || (bar % 2 && i === 13))
        dr.put(
          machine('hat', 0.22 * (i % 8 === 0 ? 1.2 : 0.8), s.r),
          s.at(80 + bar * 4 + i / 8),
          1,
          0.2
        )
    }
    dr.put(machine('clap', 0.8, s.r), s.at(82 + bar * 4))
    dr.put(machine('snare', 0.6, s.r), s.at(82 + bar * 4))
  }
  const root = [26, 22, 24, 26, 26, 22, 19, 26]
  const low: Note[] = []
  root.forEach((m, i) => {
    const up = m < 24 ? m + 12 : m
    low.push(
      { t: s.at(80 + i * 4), d: 1.4 * s.beat, m: up, v: 0.95 },
      { t: s.at(81.5 + i * 4), d: 1 * s.beat, m: up, v: 0.85 },
      { t: s.at(82.5 + i * 4), d: 1.4 * s.beat, m: up + (i % 2 ? 7 : 0), v: 0.8, slide: true }
    )
  })
  low.push({ t: s.at(112), d: 6 * s.beat, m: 26, v: 0.95 })
  const b = sub(low, s.seconds, { drive: 2.6, decay: 1.3, punch: 9 })
  bs.wide([b, b.slice()], 0)
  const figure = at(s, 62, "| S P S' P g' R' S' P | S P n P d P m g |".repeat(4), 80, 0.75, 0.25)
  for (const n of [...figure, ...figure.map(n => ({ ...n, t: n.t + 16 * s.beat }))])
    st.put(sitar(n.m, 0.5, s.r, { v: n.v }), n.t + s.r.bell() * 0.004)
  st.put(sitar(50, 4, s.r, { v: 0.9 }), s.at(120))
  fx.put(riser(8 * s.beat, s.r), s.at(72), 0.4)
  fx.put(hit(samples('cymswell')[1].x, 0.7), s.at(80) - 3.9)
  for (const x of [48, 80, 112]) fx.put(hit(samples('crash')[0].x, 0.6), s.at(x))
  fx.put(hit(samples('gong')[0].x, 0.8), s.at(112))
  return s.render()
}

/** Folds the reverb tail of a loop back over its start. */
export function loop(x: Stereo, seconds: number): Stereo {
  const n = Math.round(seconds * SR)
  const out = x.map(c => {
    const y = c.slice(0, n)
    for (let i = n; i < c.length; i++) y[i - n] += c[i]
    return y
  }) as Stereo
  return limit(out, 0.84) as Stereo
}

/** Mission music at 112 BPM. All three levels share a tempo and a key, so the game can cross-fade between them. */
export function tension(level: 1 | 2 | 3): Stereo {
  const beats = 64
  const s = new Song(112, beats, 800 + level, {
    room: { time: level === 1 ? 2.8 : 1.4, damp: 0.4 },
    echoBeats: 0.75,
    lufs: [-21, -16, -14.5][level - 1],
    tail: 3
  })
  const sa = 50
  const kick = s.track('pulse', { level: level === 1 ? -22 : -18.5 })
  const bs = s.track('bass', { level: level === 1 ? -25 : -18.5, duck: [kick, 5] })
  const pc = s.track('percussion', { level: [-29, -18, -18.5][level - 1], rev: -15 })
  const tk = s.track('khartal', { level: level === 1 ? -31 : -28, rev: -14, pan: -0.35 })
  const ln = s.track('line', { level: level === 1 ? -25 : -21, rev: -12, echo: -14, pan: 0.2 })
  const pd = s.track('pad', { level: level === 1 ? -25 : -25, rev: -10 })
  const r = s.r
  // The scale is S r g m P d n, whose flat second keeps the ear on edge.
  if (level === 1) {
    for (let b = 0; b < beats; b += 4) {
      kick.put(
        membrane(
          46,
          [
            [1, 1, 0.5],
            [2, 0.3, 0.2]
          ],
          { r, hit: 0.1 }
        ),
        s.at(b),
        0.9
      )
      kick.put(
        membrane(
          43,
          [
            [1, 1, 0.5],
            [2, 0.3, 0.2]
          ],
          { r, hit: 0.1 }
        ),
        s.at(b + 0.5),
        0.6
      )
    }
    for (let b = 0; b < beats; b += 16) {
      pd.wide(
        pad([38, 45, 50], 16 * s.beat, r, { cut: 420, attack: 2, release: 2, voices: 6 }),
        s.at(b)
      )
      pd.wide(pad([51, 62], 6 * s.beat, r, { cut: 700, attack: 2.5, release: 2 }), s.at(b + 8), 0.6)
    }
    play(s, tk, { x: 'khartal' }, 'x..x..x.|x..x.x..', {
      at: 0,
      unit: 0.5,
      times: 8,
      v: 0.6,
      ms: 3
    })
    const pluckLine = sargam(
      '| S . . r | . . S . | . . . . | n, . . . | S . . r | . . g . | r . S . | . . . . |',
      { sa, unit: 0.5, beat: s.beat, bar: 4 }
    )
    for (let b = 0; b < beats; b += 16)
      for (const n of pluckLine)
        ln.put(sitar(n.m, 1.2, r, { v: n.v * 0.7, tone: 2600 }), n.t + b * s.beat)
    const low = mono(s.seconds)
    for (let b = 0; b < beats; b += 8)
      add(low, pluck(26, 4, r, { buzz: 1, t60: 5, damp: 0.4 }), s.at(b))
    bs.wide([low, low.slice()], 0)
    play(s, pc, { B: 'B', K: 'K' }, '......K.|....B...|......K.|..K.B.B.', {
      at: 0,
      unit: 0.5,
      times: 4,
      v: 0.7
    })
    const ghost = legato(
      s.seconds,
      sargam('| ~P - - - | - - ~d - | - - - - | ~P - - - |', {
        sa: 74,
        unit: 2,
        beat: s.beat,
        bar: 4,
        start: 0,
        v: 0.5
      }).concat(
        sargam('| ~r - - - | - - ~S - | - - - - | - - - - |', {
          sa: 74,
          unit: 2,
          beat: s.beat,
          bar: 4,
          start: 32,
          v: 0.5
        })
      ),
      'erhu',
      r,
      { attack: 1, slide: 0.8, vibrato: 0.4, release: 1 }
    )
    ln.put(ghost, 0, 0.12, -0.5)
    return loop(s.render(), beats * s.beat)
  }
  const roots = [0, 0, 1, 0, 0, 0, -2, 1]
  const line: Note[] = []
  for (let bar = 0; bar < beats / 4; bar++) {
    const m = 26 + roots[bar % 8]
    ;[0, 0.75, 1.5, 2, 2.75, 3.5].forEach((x, i) => {
      line.push({
        t: s.at(bar * 4 + x),
        d: 0.45 * s.beat,
        m: m + (i === 5 ? 12 : i === 3 ? 7 : 0),
        v: 0.9
      })
    })
    if (level === 3)
      brass(
        s,
        pd,
        [38, 45, 50, 57].map(n => n + roots[bar % 8]),
        bar * 4,
        0.5,
        3200
      )
    if (level === 3)
      brass(
        s,
        pd,
        [38, 45, 51, 57].map(n => n + roots[bar % 8]),
        bar * 4 + 1.5,
        0.4,
        2600,
        0.8
      )
  }
  const b = sub(line, s.seconds, { drive: level === 3 ? 5 : 3, decay: 0.4, punch: 5 })
  if (level === 3) add(b, filter(b.slice(), 'high', 700), 0, 1.5)
  bs.wide([b, b.slice()], 0)
  grid(s, kick, { kick: level === 3 ? 'x.x...x.x..x..x.' : 'x.....x...x.....' }, 0, beats / 4)
  play(
    s,
    pc,
    { D: 'D', N: 'N', T: 'T', K: 'K', B: 'B', G: 'G' },
    'D.TKN.KTB.N.KTNT|DTTKNTKTB.NTB.B.',
    { at: 0, unit: 0.25, times: 8, v: 0.85 }
  )
  play(s, tk, { x: 'khartal' }, 'x.xxx.xxx.xxx.xx', {
    at: 0,
    unit: 0.25,
    times: beats / 4,
    v: 0.75
  })
  const riff = '| S S r S g r S n, | S S r S P m g r | S S r S g r S n, | r g m P d P m g |'
  for (let x = 0; x < beats; x += 16)
    for (const n of sargam(riff, { sa: x % 32 ? sa + 12 : sa, unit: 0.5, beat: s.beat, bar: 8 }))
      ln.put(
        (level === 3 ? tumbi : sitar)(
          n.m + (level === 3 ? 12 : 0),
          0.3,
          r,
          (level === 3 ? n.v : { v: n.v }) as never
        ),
        n.t + x * s.beat
      )
  if (level === 2) {
    for (let x = 0; x < beats; x += 8)
      pd.wide(
        pad([50, 57, x % 16 ? 63 : 62], 7.5 * s.beat, r, { cut: 1500, attack: 0.4, release: 0.6 }),
        s.at(x)
      )
    play(s, pc, { O: 'dhol', x: 'tilli' }, 'O...x.x...O.x...', {
      at: 32,
      unit: 0.25,
      times: 8,
      v: 0.85
    })
  } else {
    drums(s, pc, 0, beats / 4, { snare: '....x.......x..o', hat: 'x.x.x.x.x.x.x.x.' }, 0.8)
    play(s, pc, { O: 'nagada', x: 'nagadi' }, 'O.xxO.xxO.O.xxxx', { at: 12, unit: 0.25, v: 1 })
    play(s, pc, { O: 'nagada', x: 'nagadi' }, 'O.xxO.xxO.O.xxxx', { at: 28, unit: 0.25, v: 1 })
    play(s, pc, { O: 'dhol', x: 'tilli' }, 'O..xx.xxO.O.x.xx', {
      at: 32,
      unit: 0.25,
      times: 8,
      v: 0.8
    })
    const high = sargam(
      '| ~S - - - r - S - | ~n, - - - S - - - | ~g - - - r - g - | ~r - - - S - - - |',
      { sa: 74, unit: 1, beat: s.beat, bar: 8, start: 32, v: 0.7 }
    )
    ln.put(sarangi(s, high, RING, { slide: 0.2 }), 0, 0.35, -0.3)
  }
  return loop(s.render(), beats * s.beat)
}

/** Short musical cues for mission results and the police. */
export const cues: Record<string, () => Stereo> = {
  missionStart() {
    const s = new Song(100, 4, 901, { room: { time: 2.2 }, lufs: -15, tail: 2 })
    const ng = s.track('nagada', { level: -17, rev: -12 })
    const sg = s.track('sarangi', { level: -18, rev: -10 })
    play(s, ng, { O: 'nagada' }, 'O.OO', { at: 0, unit: 0.5, v: 1 })
    sg.wide(
      wideSarangi(s, sargam("[Pn] ~S' - -", { sa: 62, unit: 0.75, beat: s.beat, start: 0.5 })),
      0
    )
    return s.render(false)
  },
  missionPass() {
    const s = new Song(120, 10, 907, { room: { time: 1.8 }, lufs: -14, tail: 2 })
    const pu = s.track('reeds', { level: -17, rev: -12 })
    const dh = s.track('dhol', { level: -17, rev: -15 })
    const st = s.track('strings', { level: -20, rev: -10 })
    const br = s.track('brass', { level: -20, rev: -12 })
    const tune = sargam("S R [GP] D | S' - [DS'] R' | ~G' - R' [S'D] | ~S' - - -", {
      sa: 62,
      unit: 0.5,
      beat: s.beat,
      start: 0.5,
      v: 0.9
    })
    pu.wide(both(pungi(s, tune, 62, 0.2, 9 * s.beat), 9), 0)
    pu.wide(both(sarangi(s, tune, [50, 57, 62, 66, 69, 71, 74])), 0, 0.5)
    play(s, dh, { O: 'dhol', x: 'tilli' }, 'xxxxO.xxO.xxO.xxO.xxOOOOO', {
      at: 0.5,
      unit: 0.25,
      v: 0.95
    })
    for (const n of sargam("[SRGP] [DS'R'G'] P' - -", {
      sa: 62,
      unit: 0.5,
      beat: s.beat,
      start: 6
    }))
      st.put(santoor(n.m, 1.6, s.r, n.v), n.t)
    brass(s, br, [50, 57, 62, 66], 2.5, 1.8, 1800)
    brass(s, br, [45, 57, 61, 64], 4.5, 1.8, 1800)
    brass(s, br, [50, 57, 62, 66, 69], 6.5, 3, 2600)
    return s.render(false)
  },
  missionFail() {
    const s = new Song(80, 6, 911, { room: { time: 2.8 }, lufs: -16, tail: 2 })
    const sg = s.track('sarangi', { level: -18, rev: -9 })
    const ng = s.track('drum', { level: -18, rev: -9 })
    const br = s.track('brass', { level: -21, rev: -10 })
    sg.wide(
      wideSarangi(
        s,
        sargam('~P - m [gm] ~r - ~S - - -', { sa: 62, unit: 0.5, beat: s.beat, v: 0.8 }),
        { slide: 0.35 }
      ),
      0
    )
    play(s, ng, { O: 'nagada' }, 'O...O.O', { at: 0, unit: 0.5, v: 0.9 })
    brass(s, br, [38, 45, 51], 0, 2.6, 700)
    brass(s, br, [38, 45, 50], 3, 2.5, 600)
    return s.render(false)
  },
  wasted() {
    const s = new Song(60, 5, 919, { room: { time: 4 }, lufs: -16, tail: 2.5 })
    const ng = s.track('boom', { level: -17, rev: -8 })
    const sg = s.track('sarangi', { level: -20, rev: -6 })
    const br = s.track('drone', { level: -20, rev: -9 })
    ng.put(hit(stroke('nagada', 1, s.r), 1, 0.6), 0)
    ng.put(hit(stroke('nagada', 1, s.r), 0.7, 0.55), 2.2)
    ng.put(hit(samples('gong')[0].x, 0.5, 0.6), 0)
    const fall: Note[] = [
      { t: 0.3, d: 1.2, m: 69, v: 0.8 },
      { t: 1.5, d: 3, m: 50, v: 0.7, slide: true }
    ]
    sg.wide(
      both(
        legato(s.seconds, fall, 'erhu', s.r, {
          slide: 1.4,
          vibrato: 0.5,
          attack: 0.2,
          release: 1,
          reach: 24
        }),
        20
      ),
      0
    )
    br.wide(pad([26, 38, 45, 51], 3.6, s.r, { cut: 520, attack: 0.05, release: 2, voices: 6 }), 0)
    return s.render(false)
  },
  busted() {
    const s = new Song(96, 5, 929, { room: { time: 1.8 }, lufs: -15, tail: 1.8 })
    const ng = s.track('drums', { level: -17, rev: -13 })
    const br = s.track('brass', { level: -18.5, rev: -12 })
    const mt = s.track('cell door', { level: -20, rev: -8 })
    play(s, ng, { O: 'nagada', x: 'nagadi' }, 'O..xO..xO', { at: 0, unit: 0.25, v: 1 })
    brass(s, br, [38, 50, 57, 62], 0, 0.6, 2400)
    brass(s, br, [39, 51, 58, 63], 1, 0.6, 2200)
    brass(s, br, [38, 50, 57, 62], 2, 2, 1500)
    // Iron on iron: a barred door slams on the last beat.
    const clang = membrane(
      172,
      [
        [1, 0.8, 0.5],
        [2.76, 0.6, 0.9],
        [5.4, 0.5, 0.7],
        [8.9, 0.4, 0.4],
        [13.3, 0.2, 0.25]
      ],
      { r: s.r, hit: 2, hitFreq: 1800, hitLen: 0.01 }
    )
    mt.put(clang, s.at(2))
    mt.put(hit(clang, 0.4, 1.12), s.at(2) + 0.09)
    return s.render(false)
  },
  wantedUp() {
    const s = new Song(150, 2, 937, { room: { time: 1.2 }, lufs: -16, tail: 0.6 })
    const tm = s.track('tumbi', { level: -18, rev: -14 })
    const nd = s.track('drum', { level: -19, rev: -16 })
    for (const n of sargam("S r S'", { sa: 69, unit: 0.25, beat: s.beat, v: 0.9 }))
      tm.put(tumbi(n.m, 0.4, s.r, n.v), n.t)
    play(s, nd, { x: 'nagadi', O: 'nagada' }, 'xxO', { at: 0, unit: 0.25, v: 0.95 })
    return s.render(false)
  }
}

const strum = (
  list: [m: number, t: number, v: number][],
  len: number,
  r = new Song(60, 1, 5).r
) => {
  const x = mono(len)
  for (const [m, t, v] of list) add(x, santoor(m, len - t - 0.05, r, v), t)
  return fade(x, 0, len * 0.4)
}
/** Menu and pickup sounds, all played on the santoor so they belong together. */
export const taps: Record<string, () => Mono> = {
  uiMove: () =>
    gain(
      fade(hit(stroke('khartal', 0.9, new Song(60, 1, 3).r), 1, 0.85).slice(0, 0.06 * SR), 0, 0.03),
      1
    ),
  uiSelect: () =>
    strum(
      [
        [74, 0, 0.7],
        [81, 0.055, 0.8]
      ],
      0.5
    ),
  uiBack: () =>
    strum(
      [
        [76, 0, 0.6],
        [69, 0.055, 0.6]
      ],
      0.45
    ),
  pickup: () =>
    strum(
      [
        [74, 0, 0.7],
        [78, 0.05, 0.7],
        [81, 0.1, 0.8],
        [86, 0.15, 0.9]
      ],
      0.7
    ),
  phoneRing() {
    // A plucked ringtone over the buzz of a phone on a table.
    const r = new Song(60, 1, 9).r
    const x = mono(2)
    const tune = sargam("S' D P D S' . D P G P R G S . . .", {
      sa: 74,
      unit: 0.115,
      beat: 1,
      v: 0.8
    })
    for (const n of tune) add(x, tumbi(n.m, 0.22, r, n.v), n.t, 0.5)
    const buzz = noise(2, r)
    for (let i = 0; i < buzz.length; i++) {
      const t = i / SR
      const on = clamp((t % 1) * 60, 0, 1) * clamp((0.55 - (t % 1)) * 60, 0, 1)
      buzz[i] = (Math.sign(Math.sin(2 * Math.PI * 158 * t)) * 0.5 + buzz[i] * 0.15) * on
    }
    return add(x, filter(filter(buzz, 'low', 900), 'high', 120), 0, 0.16)
  }
}
