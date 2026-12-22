/** Prabhat Vani: a morning bhajan with harmonium and manjira, and a slow raag at sunrise. */
import { hz, type Stereo } from '../dsp'
import { hit, legato, samples, santoor } from '../instruments'
import { bansuri, bols, play, sarangi, stroke, tanpura } from '../kit'
import { type Note, Song, sargam } from '../song'
import { both } from './folk'
import { vowel } from './pop'

const octave = (n: Note[], m: number, v = 1) => n.map(x => ({ ...x, m: x.m + m, v: x.v * v }))

/** 88 BPM bhajan in raag Bhairav. The harmonium leads each line and the gathering repeats it. */
export function bhajan(): Stereo {
  const s = new Song(88, 164, 503, { room: { time: 2.6, damp: 0.4 }, lufs: -16 })
  const sa = 61
  const o = { sa, unit: 0.5, beat: s.beat, bar: 8 }
  const hm = s.track('harmonium', { level: -19, rev: -14, pan: -0.12 })
  const kr = s.track('gathering', { level: -20.5, rev: -8 })
  const fl = s.track('bansuri', { level: -22, rev: -10, pan: 0.25 })
  const sg = s.track('sarangi', { level: -23, rev: -11, pan: -0.3 })
  const tb = s.track('tabla', { level: -19.5, rev: -17, comp: { threshold: -18, ratio: 2.5 } })
  const dh = s.track('dholak', { level: -23, rev: -18, pan: 0.2 })
  const mj = s.track('manjira', { level: -29, rev: -13, pan: 0.38 })
  const cl = s.track('claps', { level: -31, rev: -8, pan: -0.1 })
  const tp = s.track('tanpura', { level: -27 })
  const bl = s.track('bells', { level: -29, rev: -6 })
  const reed = {
    attack: 0.05,
    release: 0.09,
    step: 0.012,
    slide: 0.03,
    vibrato: 0,
    rebow: 0.12,
    reach: 1.6,
    drift: 0.015
  }
  const A1 = '| S - ~r - G - - m | G - [Pm] G ~m - G - |'
  const A2 = '| r - G - [mG] r S - | N, - r - ~S - - - |'
  const B1 = '| P - d - P - m P | [dP] m G m ~P - - - |'
  const B2 = "| ~S' - N d P - [dP] m | G m [PG] r ~S - - - |"
  const C1 = "| S' - - - [NS'] r' S' - | N - ~d - P - - - |"
  const at = (t: string, b: number, v = 0.8) => sargam(t, { ...o, start: b, v })
  // Lines of eight beats: call, answer, call, answer.
  const plan: [string, number][] = [
    [A1, 16],
    [A2, 32],
    [B1, 48],
    [B2, 64],
    [C1, 80],
    [B2, 96],
    [A1, 112],
    [A2, 128]
  ]
  const call = plan.flatMap(([t, b]) => at(t, b))
  const answer = plan.flatMap(([t, b]) => at(t, b + 8))
  const opening = at(
    '| ~S - - - - - r - | ~G - - - m G ~r - | G - m - ~P - - - | [mP] m G r ~S - . . |',
    0,
    0.6
  )
  const h = legato(s.seconds, [...opening, ...call, ...answer], 'harmonium', s.r, reed)
  hm.wide(both(h, 8), 0)
  // The left hand holds sa and pa under everything, breathing with the bellows.
  const hold: Note[] = []
  for (let b = 0; b < 160; b += 8)
    hold.push({ t: b * s.beat, d: 7.98 * s.beat, m: sa - 12, v: 0.42 })
  hm.wide(both(legato(s.seconds, hold, 'harmonium', s.r, reed), 13), 0)
  hm.wide(both(legato(s.seconds, octave(hold, 7, 0.7), 'harmonium', s.r, reed), 9), 0)
  for (const [m, pan, v] of [
    [0, -0.5, 0.8],
    [0, 0.5, 0.8],
    [-12, -0.2, 1],
    [-12, 0.3, 0.9]
  ] as const)
    kr.put(
      vowel(
        s,
        octave(answer, m + s.r.bi() * 0.08).map(n => ({ ...n, t: n.t + s.r.range(0, 0.03) })),
        [420, 900, 2400],
        [680, 1150, 2500]
      ),
      0,
      v,
      pan
    )
  fl.wide(
    both(
      bansuri(s, [
        ...answer.filter(n => n.t >= 56 * s.beat),
        ...at(C1, 144, 0.7),
        ...at(B2, 152, 0.7)
      ])
    ),
    0
  )
  sg.wide(
    both(
      sarangi(
        s,
        [...answer.filter(n => n.t >= 72 * s.beat), ...at(C1, 144), ...at(B2, 152)],
        [49, 56, 61, 62, 65, 66, 68, 69, 73]
      )
    ),
    0
  )
  tp.wide([tanpura(s, sa, 0, 160 * s.beat), tanpura(s, sa, 1.4, 160 * s.beat)], 0)
  bols(s, tb, hz(sa), 'D.nD.Dn.|T.nT.Tn.', { at: 16, unit: 0.25, times: 16, v: 0.7 })
  bols(s, tb, hz(sa), 'D.nD.Dne|T.nT.Tkk', { at: 80, unit: 0.25, times: 15, v: 0.82 })
  bols(s, tb, hz(sa), 'DeneDeneDkDkDnDn', { at: 140, unit: 0.25, v: 0.95 })
  bols(s, tb, hz(sa), 'DnnDnDne|TnnTnTnk', { at: 144, unit: 0.25, times: 4, v: 0.9 })
  play(s, dh, { D: 'D', N: 'N', G: 'G', T: 'T' }, 'D..NG.N.D..NG.NT', {
    at: 80,
    unit: 0.25,
    times: 20,
    v: 0.7
  })
  for (let b = 16; b < 160; b++) {
    mj.put(stroke('manjira', b % 2 ? 0.55 : 0.8, s.r), s.human(b, 4))
    mj.put(stroke('manjiraclosed', 0.7, s.r), s.human(b + 0.5, 4))
    if (b >= 80 && b % 2) cl.put(stroke('clap', 0.8, s.r), s.human(b, 9))
  }
  for (const b of [0, 8, 16, 80, 144, 160])
    bl.put(hit(samples('nepalbell')[1].x, 0.8, 0.55), s.at(b))
  return s.render()
}

/** Ahir Bhairav at dawn: free bansuri over tanpura, then a slow eight-beat cycle. */
export function pratah(): Stereo {
  const s = new Song(66, 112, 547, {
    room: { time: 4, damp: 0.3, pre: 0.03 },
    echoBeats: 1,
    lufs: -17,
    tail: 5
  })
  const sa = 62
  const o = { sa, unit: 0.5, beat: s.beat, bar: 8 }
  const fl = s.track('bansuri', { level: -18, rev: -7 })
  const st = s.track('santoor', { level: -24, rev: -7, echo: -16, pan: 0.3 })
  const sg = s.track('sarangi', { level: -22, rev: -8, pan: -0.25 })
  const tp = s.track('tanpura', { level: -24 })
  const tb = s.track('tabla', { level: -22, rev: -13, pan: 0.08 })
  const bl = s.track('bells', { level: -29, rev: -5, pan: -0.2 })
  const hm = s.track('harmonium', { level: -30, rev: -10 })
  const alap = `| ~S - - - - - n, - | ~r - - - - S - - | n, - r - ~G - - - | m G ~r - S - - -
    | ~G - m - ~P - - - | - - D - ~n - D - | ~P - - - m - G - | [mG] ~r - - S - - - |`
  const gat = `| S - [rG] m ~G - r - | G m P - ~D - - - | n - D P [mP] m G - | m G ~r - ~S - - -
    | G m D n ~S' - - - | [nS'] r' S' - ~n - D - | P [Dn] D P ~m - G - | [Gm] [PG] ~r - S - . . |`
  tp.wide([tanpura(s, sa, 0, 108 * s.beat), tanpura(s, sa, 1.8, 108 * s.beat)], 0)
  fl.wide(
    both(
      bansuri(
        s,
        [
          ...sargam(alap, { ...o, start: 4, v: 0.75 }),
          ...sargam(gat, { ...o, start: 44, v: 0.8 }),
          ...sargam(gat.split('|').slice(5, 9).join('|').concat('|'), { ...o, start: 92, v: 0.8 })
        ],
        { slide: 0.4, vibrato: 0.34 }
      ),
      18
    ),
    0
  )
  sg.wide(
    both(
      sarangi(
        s,
        [
          ...sargam('| ~S - - - - - - - | ~D, - - - n, - - - | ~r - - - S - - - |', {
            ...o,
            start: 32,
            v: 0.55
          }),
          ...sargam(gat.split('|').slice(1, 5).join('|').concat('|'), { ...o, start: 76, v: 0.8 })
        ],
        [50, 57, 62, 63, 66, 67, 69, 71, 72, 74],
        { slide: 0.34 }
      )
    ),
    0
  )
  const drops = `| . . . . [SrGm] - - - | . . . . . . . . | . . [PDnS'] - - - . . | . . . . . . . . |`
  for (const b of [12, 28, 60, 76, 92])
    for (const n of sargam(drops, { ...o, start: b, v: 0.6 }).filter(n => n.t < 108 * s.beat))
      st.put(santoor(n.m, 3, s.r, n.v), n.t)
  for (let b = 44; b < 108; b += 1)
    if (b % 4 === 0) st.put(santoor(sa - 12, 3, s.r, 0.5), s.human(b))
  bols(s, tb, hz(sa), 'D...e.n.|u.k.e.n.|T...e.n.|D.e.D.n.', {
    at: 44,
    unit: 0.25,
    times: 4,
    v: 0.6
  })
  bols(s, tb, hz(sa), 'D.neD.n.|u.k.e.ne|T.neT.n.|D.enD.nn', {
    at: 76,
    unit: 0.25,
    times: 4,
    v: 0.68
  })
  for (const b of [0, 16, 32, 44, 76, 92, 108])
    bl.put(hit(samples('nepalbell')[b % 3].x, 0.7, 0.5), s.at(b))
  const reed = { attack: 0.8, release: 1.2, vibrato: 0, reach: 1.6 }
  hm.wide(
    both(
      legato(s.seconds, [{ t: 0, d: 106 * s.beat, m: sa - 12, v: 0.6 }], 'harmonium', s.r, reed),
      13
    ),
    0
  )
  hm.wide(
    both(
      legato(s.seconds, [{ t: 0.4, d: 105 * s.beat, m: sa - 5, v: 0.4 }], 'harmonium', s.r, reed),
      9
    ),
    0
  )
  return s.render()
}

/** Station ident: three temple bells, a harmonium breath, and manjira. */
export function ident(): Stereo {
  const s = new Song(88, 6, 71, { room: { time: 3.5 }, lufs: -17, tail: 3 })
  const bl = s.track('bells', { level: -19, rev: -6 })
  const hm = s.track('harmonium', { level: -20, rev: -10 })
  const mj = s.track('manjira', { level: -27, rev: -10 })
  ;[0, 1, 2].forEach(i => {
    bl.put(hit(samples('nepalbell')[i].x, 0.8, 0.5), i * 0.7)
  })
  const n = sargam('[SrGm] ~P - - -', { sa: 61, unit: 1, beat: s.beat, start: 1.5 })
  hm.wide(
    both(
      legato(s.seconds, n, 'harmonium', s.r, {
        attack: 0.06,
        vibrato: 0,
        reach: 1.6,
        step: 0.015,
        release: 0.4
      })
    ),
    0
  )
  for (const b of [2.5, 3, 3.5, 4.5]) mj.put(stroke('manjira', 0.8, s.r), s.at(b))
  return s.render(false)
}
