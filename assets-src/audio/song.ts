/** The mixing desk and the notation the compositions are written in. */
import {
  add,
  Biquad,
  compress,
  db,
  echo,
  gain,
  limit,
  loudness,
  type Mono,
  pan,
  peak,
  Rand,
  reverb,
  SR,
  type Stereo,
  saturate,
  stereo
} from './dsp'

/** One note. Times are in seconds and m is a MIDI pitch, which may be fractional. */
export interface Note {
  t: number
  d: number
  m: number
  v: number
  /** Glide into this note from the one before (meend). */
  slide?: boolean
}

type Eq = [shape: ConstructorParameters<typeof Biquad>[0], f: number, q?: number, gain?: number]
interface TrackOptions {
  /** Loudness in the mix, in LUFS, whatever level the instrument was rendered at. */
  level: number
  pan?: number
  eq?: Eq[]
  /** Send levels in dB to the shared reverb and echo. */
  rev?: number
  echo?: number
  comp?: { threshold: number; ratio: number; attack?: number; release?: number; makeup?: number }
  drive?: number
  /** Duck this track under another one, by this many dB at most. */
  duck?: [Track, number]
}

export class Track {
  readonly ch: Stereo
  constructor(
    readonly song: Song,
    readonly name: string,
    readonly o: TrackOptions
  ) {
    this.ch = stereo(song.seconds)
  }
  /** Places a sound at a time in seconds. */
  put(x: Mono, t: number, g = 1, p = 0) {
    const [l, r] = pan(p)
    add(this.ch[0], x, t, g * l * Math.SQRT2)
    add(this.ch[1], x, t, g * r * Math.SQRT2)
  }
  wide(x: Stereo, t: number, g = 1) {
    add(this.ch[0], x[0], t, g)
    add(this.ch[1], x[1], t, g)
  }
}

export class Song {
  readonly beat: number
  readonly seconds: number
  readonly r: Rand
  readonly tracks: Track[] = []
  constructor(
    readonly bpm: number,
    readonly beats: number,
    seed: number,
    readonly o: {
      room?: Partial<Parameters<typeof reverb>[1]>
      echoBeats?: number
      echoFeedback?: number
      lufs?: number
      tail?: number
      swing?: number
    } = {}
  ) {
    this.beat = 60 / bpm
    this.seconds = beats * this.beat + (o.tail ?? 3)
    this.r = new Rand(seed)
  }
  track(name: string, o: TrackOptions) {
    const t = new Track(this, name, o)
    this.tracks.push(t)
    return t
  }
  /** Converts beats to seconds, with swing on the off-beat sixteenths. */
  at(beat: number) {
    const s = this.o.swing ?? 0
    const q = beat * 4
    const odd = Math.abs((q % 2) - 1) < 0.01
    return (beat + (odd ? s / 4 : 0)) * this.beat
  }
  /** at() with a few milliseconds of human error. */
  human(beat: number, ms = 5) {
    return Math.max(0, this.at(beat) + (this.r.bell() * ms) / 1000)
  }

  /** Mixes the tracks, then runs the master bus: glue compression, saturation, and a limiter. */
  render(log = true): Stereo {
    const n = Math.ceil(this.seconds * SR)
    const out: Stereo = [new Float32Array(n), new Float32Array(n)]
    const rev = stereo(this.seconds)
    const ech = stereo(this.seconds)
    for (const t of this.tracks) {
      for (const x of t.ch) {
        for (const e of t.o.eq ?? []) new Biquad(...e).run(x)
        if (t.o.drive) saturate(x, t.o.drive)
      }
      if (t.o.comp) compress(t.ch, t.o.comp)
      if (t.o.duck) {
        const [key, amount] = t.o.duck
        const f = 1 - db(-amount)
        const rel = Math.exp(-1 / (SR * 0.11))
        let env = 0
        for (let i = 0; i < n; i++) {
          const k = Math.min(1, Math.abs(key.ch[0][i]) * 3)
          env = k > env ? env + (k - env) * 0.01 : env * rel
          t.ch[0][i] *= 1 - f * env
          t.ch[1][i] *= 1 - f * env
        }
      }
      const p = t.o.pan ?? 0
      const now = loudness(t.ch)
      const g = Number.isFinite(now) && now > -100 ? db(t.o.level - now) : 0
      // Round off drum peaks that stand more than 15 dB over the track's loudness, as tape does.
      const knee = db(t.o.level + 13)
      for (let c = 0; c < 2; c++) {
        const x = gain(t.ch[c], g)
        for (let i = 0; i < n; i++) {
          const a = Math.abs(x[i])
          if (a > knee) x[i] = Math.sign(x[i]) * knee * (1 + 0.6 * Math.tanh((a / knee - 1) / 0.6))
        }
        gain(x, Math.min(1, c ? 1 + p : 1 - p))
      }
      if (log)
        console.log(
          `  ${t.name.padEnd(12)} ${now.toFixed(1)} to ${t.o.level} LUFS, peak ${(20 * Math.log10(peak(...t.ch) + 1e-9)).toFixed(1)} dB`
        )
      for (let c = 0; c < 2; c++) {
        add(out[c], t.ch[c])
        if (t.o.rev !== undefined) add(rev[c], t.ch[c], 0, db(t.o.rev))
        if (t.o.echo !== undefined) add(ech[c], t.ch[c], 0, db(t.o.echo))
      }
    }
    if (this.tracks.some(t => t.o.echo !== undefined)) {
      const e = echo(ech, (this.o.echoBeats ?? 0.75) * this.beat, this.o.echoFeedback ?? 0.4)
      for (let c = 0; c < 2; c++) {
        add(out[c], e[c])
        add(rev[c], e[c], 0, 0.3)
      }
    }
    const wet = reverb(rev, { time: 2, ...this.o.room })
    for (let c = 0; c < 2; c++) add(out[c], wet[c])
    return master(out, this.o.lufs ?? -15)
  }
}

/** Brings a mix to a loudness target without clipping. */
export function master(ch: Stereo, lufs: number): Stereo {
  for (const x of ch) new Biquad('high', 28).run(x)
  const pre = db(-18 - loudness(ch))
  for (const x of ch) gain(x, pre)
  compress(ch, { threshold: -16, ratio: 2, attack: 0.025, release: 0.22 })
  for (const x of ch) saturate(x, 0.5)
  for (let i = 0; i < 2; i++) {
    const g = db(lufs - loudness(ch))
    for (const x of ch) gain(x, g)
    limit(ch, 0.84)
  }
  return ch
}

const SARGAM: Record<string, number> = {
  S: 0,
  r: 1,
  R: 2,
  g: 3,
  G: 4,
  m: 5,
  M: 6,
  P: 7,
  d: 8,
  D: 9,
  n: 10,
  N: 11
}

/**
 * Reads a melody in sargam. Each token lasts one unit of beats.
 *
 * `S r R g G m M P d D n N` are the twelve notes, `'` raises an octave, and `,` lowers one.
 * `-` holds the note, `.` rests, `~G` glides into G, `{P}G` adds a grace note, `^S` accents, and
 * `[SRG]` fits several notes in one unit. `|` marks a bar, whose length is checked against `bar` units.
 */
export function sargam(
  text: string,
  o: { sa: number; unit: number; beat: number; start?: number; bar?: number; v?: number }
): Note[] {
  const out: Note[] = []
  let u = o.start ? o.start / o.unit : 0
  const first = u
  let since = 0
  const note = /(~)?(\^)?(?:\{([a-zA-Z][',]*)\})?([a-zA-Z])([',]*)/g
  const value = (n: string, marks: string) => {
    if (!(n in SARGAM)) throw new Error(`"${n}" is not a sargam note in "${text}".`)
    let m = o.sa + SARGAM[n]
    for (const c of marks) m += c === "'" ? 12 : -12
    return m
  }
  for (const tok of text.trim().split(/\s+/)) {
    if (/^\|+$/.test(tok)) {
      if (o.bar && since && since !== o.bar)
        throw new Error(
          `Bar of ${since} units, expected ${o.bar}, before unit ${u - first}: ${text}`
        )
      since = 0
      continue
    }
    const inner = tok.startsWith('[') ? tok.slice(1, -1) : tok
    const parts = inner.match(/-|\.|~?\^?(?:\{[^}]*\})?[a-zA-Z][',]*/g) ?? []
    const len = o.unit / parts.length
    parts.forEach((p, i) => {
      const t = (u * o.unit + i * len) * o.beat
      const d = len * o.beat
      if (p === '.') return
      const last = out.at(-1)
      if (p === '-') {
        if (last) last.d = t + d - last.t
        return
      }
      note.lastIndex = 0
      const m = note.exec(p)
      if (!m) throw new Error(`Cannot read "${p}".`)
      const v = (o.v ?? 0.75) * (m[2] ? 1.25 : 1)
      if (m[3]) {
        const g = Math.min(0.07, d * 0.3)
        out.push({ t, d: g, m: value(m[3][0], m[3].slice(1)), v: v * 0.8, slide: !!m[1] })
        out.push({ t: t + g, d: d - g, m: value(m[4], m[5]), v, slide: true })
      } else out.push({ t, d, m: value(m[4], m[5]), v, slide: !!m[1] })
    })
    u++
    since++
  }
  return out
}

/** Calls back for each symbol of a drum pattern. Spaces and bars are ignored, and dots rest. */
export function pattern(
  text: string,
  o: { start: number; unit: number; repeat?: number },
  hit: (symbol: string, beat: number, step: number) => void
) {
  const s = [...text.replace(/[\s|]/g, '')]
  for (let k = 0; k < (o.repeat ?? 1); k++)
    s.forEach((c, i) => {
      if (c !== '.') hit(c, o.start + (k * s.length + i) * o.unit, i)
    })
}
