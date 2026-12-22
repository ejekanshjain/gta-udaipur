/**
 * Signal processing for the offline audio build: buffers, filters, dynamics, reverb, and file conversion.
 * Everything runs at 48 kHz, the native rate of Opus.
 */
import { spawnSync } from 'node:child_process'

export const SR = 48000
export type Mono = Float32Array
export type Stereo = [Mono, Mono]

export const mono = (seconds: number): Mono => new Float32Array(Math.ceil(seconds * SR))
export const stereo = (seconds: number): Stereo => [mono(seconds), mono(seconds)]
export const db = (d: number) => 10 ** (d / 20)
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
export const clamp = (x: number, a: number, b: number) => (x < a ? a : Math.min(x, b))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** A seeded random generator, so every build produces the same files. */
export class Rand {
  constructor(private s = 1) {}
  next() {
    this.s = (this.s + 0x6d2b79f5) | 0
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  /** Uniform in -1..1. */
  bi() {
    return this.next() * 2 - 1
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next()
  }
  /** Bell-shaped in about -1..1. */
  bell() {
    return (this.bi() + this.bi() + this.bi()) / 3
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)]
  }
  chance(p: number) {
    return this.next() < p
  }
}

/** Reads any audio file through ffmpeg. */
export function read(file: string, channels: 1 | 2 = 1, from = 0, seconds?: number): Mono[] {
  const args = ['-v', 'error', '-ss', String(from), '-i', file]
  if (seconds) args.push('-t', String(seconds))
  args.push('-ac', String(channels), '-ar', String(SR), '-f', 'f32le', '-')
  const r = spawnSync('ffmpeg', args, { maxBuffer: 2 ** 31 })
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${file}. ${r.stderr}`)
  const all = new Float32Array(new Uint8Array(r.stdout).buffer, 0, r.stdout.length >> 2)
  if (channels === 1) return [all]
  const n = all.length >> 1
  const out = [new Float32Array(n), new Float32Array(n)]
  for (let i = 0; i < n; i++) {
    out[0][i] = all[i * 2]
    out[1][i] = all[i * 2 + 1]
  }
  return out
}

/** Writes channels to a file. The extension and extra ffmpeg arguments choose the codec. */
export function write(file: string, ch: Mono[], codec: string[] = []) {
  const n = ch[0].length
  const data = new Float32Array(n * ch.length)
  for (let c = 0; c < ch.length; c++) for (let i = 0; i < n; i++) data[i * ch.length + c] = ch[c][i]
  const r = spawnSync(
    'ffmpeg',
    // prettier-ignore
    [
      '-v',
      'error',
      '-y',
      '-f',
      'f32le',
      '-ar',
      String(SR),
      '-ac',
      String(ch.length),
      '-i',
      '-',
      '-map_metadata',
      '-1',
      ...codec,
      file
    ],
    { input: new Uint8Array(data.buffer), maxBuffer: 2 ** 30 }
  )
  if (r.status !== 0) throw new Error(`ffmpeg could not write ${file}. ${r.stderr}`)
}
/** Opus at a target bitrate, in kilobits per second. */
export const opus = (kbps: number) => ['-c:a', 'libopus', '-b:a', `${kbps}k`, '-vbr', 'constrained']

type Shape = 'low' | 'high' | 'band' | 'notch' | 'peak' | 'lowshelf' | 'highshelf'

/** A biquad filter with the coefficients from the Audio EQ Cookbook. */
export class Biquad {
  private b0 = 1
  private b1 = 0
  private b2 = 0
  private a1 = 0
  private a2 = 0
  private z1 = 0
  private z2 = 0
  constructor(shape: Shape, f: number, q = Math.SQRT1_2, gainDb = 0) {
    this.set(shape, f, q, gainDb)
  }
  set(shape: Shape, f: number, q = Math.SQRT1_2, gainDb = 0) {
    const w = (2 * Math.PI * clamp(f, 5, SR * 0.49)) / SR
    const c = Math.cos(w)
    const s = Math.sin(w)
    const al = s / (2 * q)
    const A = 10 ** (gainDb / 40)
    let b: [number, number, number]
    let a: [number, number, number]
    if (shape === 'low') {
      b = [(1 - c) / 2, 1 - c, (1 - c) / 2]
      a = [1 + al, -2 * c, 1 - al]
    } else if (shape === 'high') {
      b = [(1 + c) / 2, -1 - c, (1 + c) / 2]
      a = [1 + al, -2 * c, 1 - al]
    } else if (shape === 'band') {
      b = [al, 0, -al]
      a = [1 + al, -2 * c, 1 - al]
    } else if (shape === 'notch') {
      b = [1, -2 * c, 1]
      a = [1 + al, -2 * c, 1 - al]
    } else if (shape === 'peak') {
      b = [1 + al * A, -2 * c, 1 - al * A]
      a = [1 + al / A, -2 * c, 1 - al / A]
    } else {
      const k = 2 * Math.sqrt(A) * al
      const p = A + 1
      const m = A - 1
      const d = shape === 'lowshelf' ? 1 : -1
      b = [A * (p - d * m * c + k), 2 * d * A * (m - d * p * c), A * (p - d * m * c - k)]
      a = [p + d * m * c + k, -2 * d * (m + d * p * c), p + d * m * c - k]
    }
    this.b0 = b[0] / a[0]
    this.b1 = b[1] / a[0]
    this.b2 = b[2] / a[0]
    this.a1 = a[1] / a[0]
    this.a2 = a[2] / a[0]
    return this
  }
  tick(x: number) {
    const y = this.b0 * x + this.z1
    this.z1 = this.b1 * x - this.a1 * y + this.z2
    this.z2 = this.b2 * x - this.a2 * y
    return y
  }
  run(x: Mono) {
    for (let i = 0; i < x.length; i++) x[i] = this.tick(x[i])
    return x
  }
}
/** Filters a buffer in place. */
export const filter = (x: Mono, shape: Shape, f: number, q?: number, g?: number) =>
  new Biquad(shape, f, q, g).run(x)

export function gain(x: Mono, g: number) {
  for (let i = 0; i < x.length; i++) x[i] *= g
  return x
}
/** Adds src into dst at a time in seconds. */
export function add(dst: Mono, src: Mono, at = 0, g = 1) {
  const o = Math.round(at * SR)
  const a = Math.max(0, -o)
  const n = Math.min(src.length, dst.length - o)
  for (let i = a; i < n; i++) dst[o + i] += src[i] * g
  return dst
}
/** Equal-power pan, -1 left to 1 right. */
export const pan = (p: number): [number, number] => [
  Math.cos(((p + 1) * Math.PI) / 4),
  Math.sin(((p + 1) * Math.PI) / 4)
]
export function fade(x: Mono, inS: number, outS: number) {
  const a = Math.min(x.length, Math.round(inS * SR))
  const b = Math.min(x.length, Math.round(outS * SR))
  for (let i = 0; i < a; i++) x[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / a)
  for (let i = 0; i < b; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / b)
  return x
}
export function peak(...ch: Mono[]) {
  let p = 0
  for (const x of ch) for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]))
  return p
}
export function rms(...ch: Mono[]) {
  let s = 0
  let n = 0
  for (const x of ch) {
    for (let i = 0; i < x.length; i++) s += x[i] * x[i]
    n += x.length
  }
  return Math.sqrt(s / Math.max(1, n))
}
export const normalise = (x: Mono, level = 1) => gain(x, level / (peak(x) || 1))
export function noise(seconds: number, r: Rand) {
  const x = mono(seconds)
  for (let i = 0; i < x.length; i++) x[i] = r.bi()
  return x
}
/** Pink noise from six one-pole stages. */
export function pink(seconds: number, r: Rand) {
  const x = mono(seconds)
  const s = new Float64Array(6)
  const p = [0.99886, 0.99332, 0.969, 0.8665, 0.55, -0.7616]
  const g = [0.0555179, 0.0750759, 0.153852, 0.3104856, 0.5329522, -0.016898]
  for (let i = 0; i < x.length; i++) {
    const w = r.bi()
    let y = w * 0.5362
    for (let k = 0; k < 6; k++) {
      s[k] = p[k] * s[k] + w * g[k]
      y += s[k]
    }
    x[i] = y * 0.11
  }
  return x
}
export function saturate(x: Mono, drive: number) {
  const k = 1 / Math.tanh(drive)
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) * k
  return x
}

/** Reads a buffer at a fractional position with cubic interpolation. */
export function at(x: Mono, p: number) {
  const i = Math.floor(p)
  if (i < 1 || i + 2 >= x.length) return 0
  const f = p - i
  const a = x[i - 1]
  const b = x[i]
  const c = x[i + 1]
  const d = x[i + 2]
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
}
/** Resamples a buffer by a playback rate. */
export function speed(x: Mono, rate: number) {
  const out = new Float32Array(Math.floor(x.length / rate))
  for (let i = 0; i < out.length; i++) out[i] = at(x, i * rate)
  return out
}

/** Feed-forward compressor with a stereo-linked detector. Pass key to compress from another signal. */
export function compress(
  ch: Mono[],
  o: {
    threshold: number
    ratio: number
    attack?: number
    release?: number
    makeup?: number
    key?: Mono[]
  }
) {
  const a = Math.exp(-1 / (SR * (o.attack ?? 0.01)))
  const r = Math.exp(-1 / (SR * (o.release ?? 0.15)))
  const key = o.key ?? ch
  const up = db(o.makeup ?? 0)
  let env = 0
  for (let i = 0; i < ch[0].length; i++) {
    let p = 0
    for (const k of key) p = Math.max(p, Math.abs(k[i]))
    env = p > env ? a * env + (1 - a) * p : r * env + (1 - r) * p
    const over = 20 * Math.log10(env + 1e-9) - o.threshold
    const g = over > 0 ? db(over * (1 / o.ratio - 1)) : 1
    for (const x of ch) x[i] *= g * up
  }
  return ch
}

/** Look-ahead peak limiter. */
export function limit(ch: Mono[], ceiling = 0.89) {
  const look = Math.round(SR * 0.004)
  const n = ch[0].length
  const rel = Math.exp(-1 / (SR * 0.09))
  // The lowest gain needed inside the look-ahead window, tracked with a monotonic queue.
  const need = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let p = 0
    for (const x of ch) p = Math.max(p, Math.abs(x[i]))
    need[i] = p > ceiling ? ceiling / p : 1
  }
  const q = new Int32Array(n)
  let head = 0
  let tail = 0
  let g = 1
  for (let i = 0; i < n + look; i++) {
    if (i < n) {
      while (tail > head && need[q[tail - 1]] >= need[i]) tail--
      q[tail++] = i
    }
    const o = i - look
    if (o < 0) continue
    while (head < tail && q[head] < o) head++
    const target = head < tail ? need[q[head]] : 1
    g = target < g ? g + (target - g) * 0.03 : 1 - (1 - g) * rel
    if (g > target) g = Math.min(g, mix(g, target, 0.03))
    for (const x of ch) x[o] = clamp(x[o] * g, -ceiling, ceiling)
  }
  return ch
}

/** An eight-line feedback delay network. Returns the wet signal only. */
export function reverb(
  input: Stereo,
  o: { time: number; size?: number; damp?: number; pre?: number; low?: number; tail?: number }
): Stereo {
  const size = o.size ?? 1
  const lens = [1123, 1327, 1559, 1801, 2089, 2341, 2707, 3049].map(l => Math.round(l * size))
  const n = input[0].length + Math.round((o.tail ?? 0) * SR)
  const out: Stereo = [new Float32Array(n), new Float32Array(n)]
  const lines = lens.map(l => new Float32Array(l + 64))
  const fb = lens.map(l => 10 ** ((-3 * l) / SR / o.time))
  const lp = new Float64Array(8)
  const v = new Float64Array(8)
  const damp = o.damp ?? 0.35
  const pre = Math.round((o.pre ?? 0.015) * SR)
  // Four all-pass diffusers a side smear the attack before the network.
  const ap = [142, 379, 107, 277, 157, 389, 113, 263].map(
    l => new Float32Array(Math.round(l * 1.09))
  )
  const hp = [new Biquad('high', o.low ?? 160), new Biquad('high', o.low ?? 160)]
  for (let i = 0; i < n; i++) {
    const s = [0, 0]
    for (let c = 0; c < 2; c++) {
      let x = i >= pre && i - pre < input[c].length ? hp[c].tick(input[c][i - pre]) : 0
      for (let k = 0; k < 4; k++) {
        const b = ap[c * 4 + k]
        const j = i % b.length
        const d = b[j]
        const y = d - 0.62 * x
        b[j] = x + 0.62 * y
        x = y
      }
      s[c] = x
    }
    let sum = 0
    for (let k = 0; k < 8; k++) {
      const L = lines[k]
      const w = lens[k] - 8 + 7 * Math.sin((i * (0.31 + k * 0.07) * 6.283) / SR + k)
      let p = i - w
      if (p < 0) p += L.length * Math.ceil(-p / L.length)
      const a = Math.floor(p)
      const f = p - a
      const y = L[a % L.length] * (1 - f) + L[(a + 1) % L.length] * f
      lp[k] += (y * fb[k] - lp[k]) * (1 - damp)
      v[k] = lp[k]
      sum += v[k]
    }
    sum *= 0.25
    let l = 0
    let r = 0
    for (let k = 0; k < 8; k++) {
      lines[k][i % lines[k].length] = v[k] - sum + s[k & 1] * 0.5
      if (k & 1) r += k & 2 ? -v[k] : v[k]
      else l += k & 2 ? -v[k] : v[k]
    }
    out[0][i] = l * 0.6
    out[1][i] = r * 0.6
  }
  return out
}

/** Tempo echo that alternates between the two sides. */
export function echo(input: Stereo, time: number, feedback: number, tone = 3500): Stereo {
  const n = input[0].length
  const d = Math.round(time * SR)
  const out: Stereo = [new Float32Array(n), new Float32Array(n)]
  const f = [new Biquad('low', tone), new Biquad('low', tone)]
  const h = [new Biquad('high', 250), new Biquad('high', 250)]
  for (let i = d; i < n; i++) {
    const m = (input[0][i - d] + input[1][i - d]) * 0.5
    out[0][i] = h[0].tick(f[0].tick(m + out[1][i - d] * feedback))
    out[1][i] = h[1].tick(f[1].tick(out[0][i - d] * feedback * 1.1))
  }
  return out
}

/** Integrated loudness in LUFS (ITU-R BS.1770) with both gates. */
export function loudness(ch: Mono[]) {
  const w = ch.map(x =>
    filter(filter(x.slice(), 'highshelf', 1500, Math.SQRT1_2, 4), 'high', 38, 0.5)
  )
  const step = SR / 10
  const p: number[] = []
  for (let i = 0; i + step * 4 <= w[0].length; i += step) {
    let s = 0
    for (const x of w) for (let k = i; k < i + step * 4; k++) s += x[k] * x[k]
    p.push(s / (step * 4))
  }
  const lufs = (v: number) => -0.691 + 10 * Math.log10(v + 1e-12)
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)
  const abs = p.filter(v => lufs(v) > -70)
  const g = lufs(mean(abs)) - 10
  return lufs(mean(abs.filter(v => lufs(v) > g)))
}

/** In-place complex FFT. The length must be a power of two. */
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1
    for (; j & b; b >>= 1) j ^= b
    j ^= b
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len
    for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k)
      const s = Math.sin(a * k)
      for (let i = k; i < n; i += len) {
        const j = i + len / 2
        const x = re[j] * c - im[j] * s
        const y = re[j] * s + im[j] * c
        re[j] = re[i] - x
        im[j] = im[i] - y
        re[i] += x
        im[i] += y
      }
    }
  }
}

/** Fundamental frequency of a window by the YIN method, or 0 when it has no clear pitch. */
export function pitch(x: Mono, from: number, lo = 60, hi = 1600, size = 2048) {
  const maxLag = Math.floor(SR / lo)
  if (from + size + maxLag >= x.length) return 0
  const d = new Float64Array(maxLag + 1)
  let run = 0
  let best = 0
  for (let l = 1; l <= maxLag; l++) {
    let s = 0
    for (let i = 0; i < size; i += 2) {
      const e = x[from + i] - x[from + i + l]
      s += e * e
    }
    run += s
    d[l] = (s * l) / (run || 1)
  }
  for (let l = Math.floor(SR / hi); l < maxLag; l++) {
    if (d[l] < 0.15 && d[l] <= d[l + 1]) {
      best = l
      break
    }
  }
  if (!best) return 0
  const a = d[best - 1]
  const b = d[best]
  const c = d[best + 1]
  return SR / (best + (0.5 * (a - c)) / (a - 2 * b + c || 1))
}
