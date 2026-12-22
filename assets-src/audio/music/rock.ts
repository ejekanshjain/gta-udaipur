/** Highway 27: indie rock for open roads, with guitar lines that bend like a sarangi. */
import { add, filter, hz, type Mono, mono, type Rand, SR, saturate } from '../dsp'
import { amp, chorus, hit, membrane, pluck, samples, tuned } from '../instruments'
import { play } from '../kit'
import { type Note, Song, sargam, type Track } from '../song'

/** One drum-kit bar for each repeat. Rows are sixteenths. O is an open hat and o a ghost note. */
export function drums(
  s: Song,
  t: Track,
  at: number,
  bars: number,
  rows: Partial<Record<'kick' | 'snare' | 'hat' | 'ride' | 'tom' | 'crash', string>>,
  v = 1
) {
  const vol = { kick: 0.95, snare: 0.8, hat: 0.4, ride: 0.35, tom: 0.75, crash: 0.55 }
  for (const [name, row] of Object.entries(rows) as [keyof typeof vol, string][]) {
    const seq = [...row.replace(/[\s|]/g, '')]
    for (let k = 0; k < bars; k++)
      seq.forEach((c, i) => {
        if (c === '.') return
        const g =
          vol[name] * v * (c === 'o' ? 0.4 : 1) * (i % 4 ? 0.82 : 1) * (1 + s.r.bell() * 0.1)
        const smp = c === 'O' ? 'hatopen' : name === 'snare' && c === 'o' ? 'ghost' : name
        const rate = name === 'tom' ? (c === 'l' ? 0.8 : 1.15) : 1
        t.put(
          hit(s.r.pick(samples(smp)).x, g, rate),
          s.human(at + (k * seq.length + i) * 0.25, 5),
          1,
          name === 'hat'
            ? 0.3
            : name === 'ride'
              ? -0.35
              : name === 'tom'
                ? c === 'l'
                  ? 0.35
                  : -0.25
                : 0
        )
      })
  }
}

/** A dry strummed chord. down is the stroke direction and mute stops the strings with the palm. */
function strum(
  notes: number[],
  d: number,
  r: Rand,
  o: { down?: boolean; mute?: boolean; v?: number } = {}
): Mono {
  const out = mono(d + 0.2)
  const order = o.down === false ? [...notes].reverse() : notes
  order.forEach((m, i) => {
    const x = tuned('guitar', m, d, r, o.mute ? 0.03 : 0.1)
    if (o.mute) {
      filter(x, 'low', 1100, 0.7)
      for (let k = 0; k < x.length; k++) x[k] *= Math.exp(-k / SR / 0.075)
    }
    add(out, x, i * 0.009 * r.range(0.7, 1.4), (o.v ?? 0.8) * r.range(0.85, 1))
  })
  return out
}
const five = (m: number) => [m, m + 7, m + 12]

/** A singing overdriven lead. Glides become string bends. */
export function lead(s: Song, notes: Note[], drive = 9): Mono {
  const dry = mono(s.seconds)
  notes.forEach((n, k) => {
    const from = n.slide && k ? notes[k - 1].m - n.m : 0
    const bend = (t: number) =>
      from * Math.exp(-((t / 0.09) ** 2)) +
      0.28 * Math.sin(t * 34) * Math.max(0, Math.min(1, (t - 0.28) * 3))
    add(
      dry,
      pluck(n.m, n.d + 0.02, s.r, {
        v: n.v,
        t60: 9,
        damp: 0.22,
        pos: 0.18,
        tone: 4200,
        bend,
        release: 0.03
      }),
      n.t
    )
  })
  // Slow compression ahead of the drive keeps long notes alive.
  let env = 0
  for (let i = 0; i < dry.length; i++) {
    const a = Math.abs(dry[i])
    env = a > env ? env + (a - env) * 0.01 : env * 0.99996
    dry[i] /= env + 0.03
  }
  return amp(dry, drive * 0.35, 1)
}

/** Records a part twice with different hands and pans the takes wide. */
function twice(
  s: Song,
  t: Track,
  drive: number,
  part: (put: (x: Mono, beat: number) => void) => void
) {
  for (const side of [-1, 1]) {
    const dry = mono(s.seconds)
    part((x, beat) => add(dry, x, s.human(beat, 7)))
    const wet = amp(dry, drive, side)
    t.put(wet, 0, 1, side * 0.85)
  }
}
const bassLine = (s: Song, list: [beat: number, m: number, d: number][]) => {
  const x = mono(s.seconds)
  for (const [b, m, d] of list)
    add(x, tuned('bass', m, d * s.beat * 0.94, s.r, 0.04), s.human(b, 4), s.r.range(0.85, 1))
  filter(x, 'peak', 90, 1, 3)
  const grit = filter(saturate(x.slice(), 5), 'band', 1300, 0.6)
  return add(x, grit, 0, 0.35)
}

/** 138 BPM and in E, with the flat seventh of a Khamaj tune in every chorus. */
export function highway() {
  const s = new Song(138, 256, 601, {
    room: { time: 1.5, damp: 0.45 },
    echoBeats: 0.75,
    lufs: -13,
    tail: 3
  })
  const dr = s.track('drums', {
    level: -17,
    rev: -19,
    comp: { threshold: -9, ratio: 4, attack: 0.012, release: 0.09 }
  })
  const bs = s.track('bass', { level: -19 })
  const rh = s.track('rhythm', { level: -18.5, rev: -24 })
  const cl = s.track('clean', { level: -21, rev: -13, echo: -16 })
  const ld = s.track('lead', { level: -18, rev: -14, echo: -14 })
  const o = { sa: 64, unit: 0.5, beat: s.beat, bar: 8 }
  // Verse E D A E, chorus A B C#m A then A B D E, in four-beat bars.
  const verse = [40, 38, 45, 40]
  const chorus = [45, 47, 49, 45, 45, 47, 38, 40]
  const arp = (root: number, minor = false) => {
    const third = minor ? 3 : 4
    const r = root < 45 ? root + 12 : root
    return [r, r + 7, r + 12, r + 12 + third, r + 19, r + 12 + third, r + 12, r + 7]
  }
  const hook = `| P - n - S' - ~n P | [DP] m G - R - - - | m - D - S' - ~D m | ~G - - - R G S - |`
  const hook2 = `| ~S' - - - n - D P | ~n - - - D - P m | G - m - P - ~D P | ~m - G R ~S - - - |`
  const tune = `| G - G m P - - G | ~D - - P m - G R | ~G - - - m - P D | ~P - - - - - . . | G - G m P - - G | ~D - - n ~S' - n D | P - m G ~R - - - | ~S - - - - - . . |`
  const sections: [string, number][] = [
    ['intro', 0],
    ['riff', 16],
    ['verse', 32],
    ['chorus', 64],
    ['riff', 96],
    ['verse', 112],
    ['chorus', 144],
    ['break', 176],
    ['chorus', 208],
    ['riff', 240]
  ]
  const bass: [number, number, number][] = []
  const leadNotes: Note[] = []
  const strums: [number, number[], number, boolean, boolean][] = []
  for (const [name, at] of sections) {
    const bars = name === 'verse' || name === 'chorus' || name === 'break' ? 8 : 4
    for (let i = 0; i < bars; i++) {
      const b = at + i * 4
      const root = name === 'chorus' ? chorus[i] : verse[i % 4]
      const low = root > 40 ? root - 12 : root
      if (name === 'intro' || name === 'verse' || name === 'break')
        arp(root).forEach((m, k) => {
          const [l, r] = chorus2(tuned('guitar', m, 0.9, s.r, 0.3))
          cl.wide([l, r], s.human(b + k * 0.5, 6), k % 4 ? 0.7 : 1)
        })
      if (name === 'riff')
        for (const [x, d, m, mute] of [
          [0, 0.45, 0, false],
          [0.5, 0.2, 0, true],
          [0.75, 0.2, 0, true],
          [1, 0.45, 0, false],
          [1.5, 0.45, 3, false],
          [2, 0.95, 0, false],
          [3, 0.2, 0, true],
          [3.25, 0.2, 0, true],
          [3.5, 0.45, -2, false]
        ] as const)
          strums.push([b + x, five(root + m), d, mute, true])
      if (name === 'verse')
        for (let k = 0; k < 8; k++)
          strums.push([b + k / 2, five(root).slice(0, 2), 0.3, true, true])
      if (name === 'chorus')
        for (const [x, d, down] of [
          [0, 1.4, true],
          [1.5, 0.45, false],
          [2, 0.9, true],
          [3, 0.45, true],
          [3.5, 0.45, false]
        ] as const)
          strums.push([b + x, five(root), d, false, down])
      if (name === 'break') continue
      if (name === 'intro' && i < 2) continue
      for (let k = 0; k < 8; k++)
        bass.push([
          b + k / 2,
          low + (k === 7 ? (i % 2 ? 7 : -2) : 0) < 25
            ? low
            : low + (k === 7 ? (i % 2 ? 7 : -2) : 0),
          0.5
        ])
    }
    if (name === 'riff')
      leadNotes.push(...sargam(at === 240 ? hook2 : hook, { ...o, start: at, v: 0.8 }))
    if (name === 'chorus') leadNotes.push(...sargam(tune, { ...o, start: at, v: 0.8 }))
    if (name === 'break')
      leadNotes.push(
        ...sargam(
          `| ~S - - - ~R - G - | ~m - - - G - R - | ~G - P - ~D - - - | ~P - - - - - . . | ~n - - - D - P - | ~D - S' - ~n - - - | ~S' - - - ~R' - S' n | ~S' - - - - - - - |`,
          { ...o, start: at, v: 0.7 }
        )
      )
  }
  twice(s, rh, 7, put => {
    for (const [b, notes, d, mute, down] of strums)
      put(strum(notes, d * s.beat, s.r, { mute, down }), b)
    put(strum([40, 47, 52, 56, 59, 64], 3, s.r), 256)
  })
  ld.put(lead(s, leadNotes), 0, 1, 0.1)
  const b1 = bassLine(s, [...bass, [256, 28, 4]])
  bs.wide([b1, b1.slice()], 0)

  drums(s, dr, 12, 1, { tom: '........h.h.l.l.', snare: 'x...x...x.x.xxxx' }, 0.8)
  for (const at of [16, 96, 240])
    drums(s, dr, at, 4, {
      kick: 'x.x...x.x.x...x.',
      snare: '....x.......x...',
      hat: 'O.x.O.x.O.x.O.x.'
    })
  for (const at of [32, 112]) {
    drums(
      s,
      dr,
      at,
      7,
      { kick: 'x.......x.x.....', snare: '....x..o....x...', hat: 'x.x.x.x.x.x.x.xo' },
      0.85
    )
    drums(s, dr, at + 28, 1, {
      kick: 'x.......x.......',
      snare: '....x.x.x.xxxxxx',
      tom: '............h.l.'
    })
  }
  for (const at of [64, 144, 208]) {
    drums(s, dr, at, 3, {
      kick: 'x..x..x.x..x..x.',
      snare: '....x.......x...',
      ride: 'x.x.x.x.x.x.x.x.'
    })
    drums(s, dr, at + 12, 1, {
      kick: 'x..x..x.x.......',
      snare: '....x.......x.xx',
      hat: 'O...O...O.......'
    })
    drums(s, dr, at + 16, 3, {
      kick: 'x..x..x.x..x..x.',
      snare: '....x.......x...',
      ride: 'x.x.x.x.x.x.x.x.'
    })
    drums(s, dr, at + 28, 1, {
      kick: 'x..x..x.x...x...',
      snare: '....x...x.x.x.xx',
      tom: '..........h.l.l.'
    })
  }
  drums(s, dr, 176, 4, { kick: 'x...............', hat: 'x...x...x...x...' }, 0.6)
  drums(s, dr, 192, 3, { kick: 'x...x...x...x...', tom: 'h.h.h.h.l.l.l.l.' }, 0.7)
  drums(s, dr, 204, 1, { snare: 'x.x.x.x.xxxxxxxx', kick: 'x...x...x...x...' }, 0.95)
  for (const b of [16, 64, 80, 96, 144, 160, 208, 224, 240, 256])
    drums(s, dr, b, 1, { crash: 'x', kick: 'x' })
  return s.render()
}
const chorus2 = (x: Mono) => chorus(x, 0.0026, 0.9)

/** 92 BPM in D minor: a slow climb to the hill fort, with dhol under the drum kit. */
export function sajjangarh() {
  const s = new Song(92, 160, 641, {
    room: { time: 2.6, damp: 0.35 },
    echoBeats: 0.75,
    echoFeedback: 0.45,
    lufs: -13.5,
    tail: 4
  })
  const dr = s.track('drums', {
    level: -17.5,
    rev: -15,
    comp: { threshold: -9, ratio: 4, attack: 0.012, release: 0.12 }
  })
  const bs = s.track('bass', { level: -19 })
  const rh = s.track('rhythm', { level: -19.5, rev: -18 })
  const cl = s.track('clean', { level: -20.5, rev: -10, echo: -12 })
  const ld = s.track('lead', { level: -17.5, rev: -11, echo: -13 })
  const dh = s.track('dhol', { level: -21, rev: -14 })
  const o = { sa: 62, unit: 0.5, beat: s.beat, bar: 8 }
  // Dm, Bb, F, C, with G major in the last bar for the raised sixth of raag Kafi.
  const roots = [38, 46, 41, 48, 38, 46, 43, 45]
  const thirds = [3, 4, 4, 4, 3, 4, 4, 3]
  const verse = `| S - - R ~g - - - | R - g R ~S - - - | m - - g ~P - - - | ~g - R - - - . . | S - - R ~g - m P | ~D - - P ~m - - - | g - [mg] R n, - S - | ~S - - - - - . . |`
  const chorus = `| ~P - - - n - P m | ~P - - - g - m P | ~S' - - - n - D P | ~g - m - ~R - - - | ~P - - - n - S' R' | ~g' - - R' ~S' - n - | D - n D P - m g | ~R - g R ~S - - - |`
  const bass: [number, number, number][] = []
  const strums: [number, number[], number][] = []
  for (let bar = 0; bar < 40; bar++) {
    const b = bar * 4
    const q = bar % 8
    const root = roots[q]
    const loud = (bar >= 16 && bar < 24) || bar >= 32
    const r = root > 45 ? root : root + 12
    if (!loud || bar % 2 === 0)
      [0, 7, 12, 12 + thirds[q], 19, 12 + thirds[q], 12, 7].forEach((m, k) => {
        const [x, y] = chorus2(tuned('guitar', r + m > 73 ? r + m - 12 : r + m, 1.3, s.r, 0.4))
        cl.wide([x, y], s.human(b + k / 2, 7), k % 4 ? 0.65 : 0.95)
      })
    const low = root > 40 ? root - 12 : root
    if (bar >= 8)
      for (const [x, d, m] of [
        [0, 1.4, 0],
        [1.5, 0.5, 0],
        [2, 1, 0],
        [3, 0.5, 7],
        [3.5, 0.5, 0]
      ])
        bass.push([b + x, low + m, d])
    if (loud)
      for (const [x, d] of [
        [0, 1.45],
        [1.5, 0.45],
        [2, 1.9]
      ])
        strums.push([b + x, five(root > 45 ? root - 12 + 12 : root), d])
    else if (bar >= 12) strums.push([b, five(root), 3.8])
  }
  twice(s, rh, 6, put => {
    for (const [b, n, d] of strums) put(strum(n, d * s.beat, s.r, {}), b)
    put(strum([38, 45, 50, 53, 57], 4, s.r), 160)
  })
  const notes = [
    ...sargam(verse, { ...o, start: 32, v: 0.7 }),
    ...sargam(chorus, { ...o, start: 64, v: 0.85 }),
    ...sargam(verse, { ...o, start: 96, v: 0.75 }),
    ...sargam(chorus, { ...o, start: 128, v: 0.9 })
  ]
  ld.put(lead(s, notes, 7), 0)
  ld.put(
    lead(
      s,
      notes.filter(n => n.t >= 128 * s.beat).map(n => ({ ...n, m: n.m - 12, v: n.v * 0.6 })),
      7
    ),
    0.015,
    0.55,
    -0.4
  )
  const b1 = bassLine(s, [...bass, [160, 26, 4]])
  bs.wide([b1, b1.slice()], 0)
  drums(s, dr, 16, 4, { kick: 'x.........x.....', hat: 'x...x...x...x...' }, 0.6)
  drums(
    s,
    dr,
    32,
    7,
    { kick: 'x.....x...x.....', snare: '....x.......x..o', hat: 'x.x.x.x.x.x.x.x.' },
    0.8
  )
  drums(s, dr, 60, 1, {
    kick: 'x...x...x...x...',
    snare: '....x...x.x.xxxx',
    tom: '......h...h.l.l.'
  })
  drums(
    s,
    dr,
    96,
    7,
    { kick: 'x.....x...x..x..', snare: '....x..o.o..x..o', ride: 'x.x.x.x.x.x.x.x.' },
    0.85
  )
  drums(s, dr, 124, 1, {
    kick: 'x...x...x...x...',
    snare: 'x.x.x.x.xxxxxxxx',
    tom: '........h.h.l.l.'
  })
  for (const at of [64, 128]) {
    drums(s, dr, at, 8, {
      kick: 'x..x..x...x.....',
      snare: '....x.......x..o',
      hat: 'O...O...O...O...'
    })
    play(s, dh, { O: 'dhol', x: 'tilli' }, 'O..x..xxO.O.x.xx', { at, unit: 0.25, times: 8, v: 0.9 })
  }
  for (const b of [32, 64, 80, 96, 128, 144, 160]) drums(s, dr, b, 1, { crash: 'x', kick: 'x' })
  dr.put(membrane(hz(38) / 2, [[1, 1, 2]], { r: s.r, hit: 0.2 }), s.at(160))
  return s.render()
}

/** Station ident: one ringing chord, a bent lead note, and a tom fill. */
export function ident() {
  const s = new Song(138, 10, 61, { room: { time: 1.8 }, echoBeats: 0.75, lufs: -14, tail: 1.8 })
  const dr = s.track('drums', { level: -18, rev: -16 })
  const rh = s.track('rhythm', { level: -18, rev: -18 })
  const ld = s.track('lead', { level: -18, rev: -12, echo: -12 })
  drums(s, dr, 0, 1, { tom: 'h.hhl.llh.h.l.l.', snare: '........x.x.xxxx' })
  drums(s, dr, 4, 1, { crash: 'x', kick: 'x' })
  twice(s, rh, 6, put => put(strum([40, 47, 52, 56, 59], 2.4, s.r), 4))
  ld.put(lead(s, sargam("P n ~S' - - - -", { sa: 64, unit: 0.5, beat: s.beat, start: 3 })), 0)
  return s.render(false)
}
