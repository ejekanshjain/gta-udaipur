/**
 * Engine loops at several speeds for each kind of vehicle.
 *
 * Where a clean recording exists, the slowest loop is the recording itself. Faster loops place one exhaust pulse per
 * firing stroke, with small differences between cylinders and strokes, and take their tone from the recording.
 */
import {
  add,
  at,
  Biquad,
  clamp,
  db,
  fft,
  loudness,
  type Mono,
  normalise,
  pink,
  type Rand,
  SR,
  saturate
} from './dsp'
import { samples } from './instruments'

interface Engine {
  /** Firing strokes per second at idle and at the red line. */
  idle: number
  top: number
  cylinders: number
  /** Recording to match, by sample name, and the firing rate heard in it when it can loop as it is. */
  tone?: string
  real?: number
  /** Recording that gives the tone near the red line. */
  loud?: string
  /** Pipe length as its quarter-wave resonance in Hz, and how strongly it rings, 0..1. */
  pipe: number
  ring: number
  /** Seconds one pulse lasts at idle. */
  pulse: number
  /** Uneven strokes, 0..1. */
  rough: number
  /** Metal clatter on each stroke, and steady gear or fan noise. */
  clatter: number
  hiss: number
  drive: number
}

export const ENGINES = {
  bullet: {
    idle: 4.4,
    top: 40,
    cylinders: 1,
    tone: 'enBullet',
    loud: 'enBulletRev',
    pipe: 88,
    ring: 0.5,
    pulse: 0.03,
    rough: 0.35,
    clatter: 0.25,
    hiss: 0.05,
    drive: 1.5
  },
  bike: {
    idle: 9.5,
    top: 72,
    cylinders: 1,
    tone: 'enBike',
    real: 9.5,
    loud: 'enBikeRev',
    pipe: 150,
    ring: 0.5,
    pulse: 0.012,
    rough: 0.2,
    clatter: 0.2,
    hiss: 0.08,
    drive: 1.6
  },
  scooter: {
    idle: 12,
    top: 62,
    cylinders: 1,
    tone: 'enScooter',
    loud: 'enScooterRev',
    pipe: 170,
    ring: 0.45,
    pulse: 0.011,
    rough: 0.2,
    clatter: 0.25,
    hiss: 0.16,
    drive: 1.4
  },
  auto: {
    idle: 11,
    top: 50,
    cylinders: 1,
    tone: 'enAuto',
    pipe: 135,
    ring: 0.62,
    pulse: 0.014,
    rough: 0.4,
    clatter: 0.5,
    hiss: 0.12,
    drive: 2.2
  },
  petrol: {
    idle: 23,
    top: 185,
    cylinders: 4,
    tone: 'enPetrol',
    real: 23,
    pipe: 95,
    ring: 0.45,
    pulse: 0.007,
    rough: 0.12,
    clatter: 0.1,
    hiss: 0.14,
    drive: 1.2
  },
  diesel: {
    idle: 25,
    top: 145,
    cylinders: 4,
    tone: 'enDiesel',
    real: 25,
    pipe: 80,
    ring: 0.4,
    pulse: 0.008,
    rough: 0.18,
    clatter: 0.6,
    hiss: 0.18,
    drive: 1.3
  },
  sports: {
    idle: 42,
    top: 380,
    cylinders: 6,
    loud: 'enSports',
    pipe: 185,
    ring: 0.62,
    pulse: 0.004,
    rough: 0.1,
    clatter: 0.05,
    hiss: 0.08,
    drive: 2.4
  },
  heavy: {
    idle: 30,
    top: 112,
    cylinders: 6,
    tone: 'enHeavy',
    real: 30,
    pipe: 62,
    ring: 0.5,
    pulse: 0.01,
    rough: 0.2,
    clatter: 0.55,
    hiss: 0.25,
    drive: 1.6
  },
  tractor: {
    idle: 28.6,
    top: 70,
    cylinders: 3,
    tone: 'enTractor',
    real: 28.6,
    pipe: 105,
    ring: 0.6,
    pulse: 0.014,
    rough: 0.35,
    clatter: 0.7,
    hiss: 0.12,
    drive: 2
  },
  boat: {
    idle: 38,
    top: 175,
    cylinders: 2,
    tone: 'enBoat',
    pipe: 120,
    ring: 0.5,
    pulse: 0.008,
    rough: 0.2,
    clatter: 0.1,
    hiss: 0.3,
    drive: 1.4
  },
  prop: {
    idle: 40,
    top: 92,
    cylinders: 2,
    tone: 'enProp',
    pipe: 75,
    ring: 0.4,
    pulse: 0.008,
    rough: 0.12,
    clatter: 0.05,
    hiss: 0.3,
    drive: 1.8
  }
} satisfies Record<string, Engine>

/** Runs a stateful process over a loop twice and keeps the second pass, so the end meets the start. */
function circular(x: Mono, f: (v: number, i: number) => number) {
  const out = new Float32Array(x.length)
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < x.length; i++) out[i] = f(x[i], i)
  return out
}
const put = (x: Mono, p: Mono, i0: number, g: number, rate = 1) => {
  const n = Math.floor(p.length / rate) - 3
  for (let i = 0; i < n; i++)
    x[(((i0 + i) % x.length) + x.length) % x.length] += at(p, 1 + i * rate) * g
}

const BANDS = Array.from({ length: 28 }, (_, i) => 32 * 2 ** (i / 3))
/** Power in third-octave bands, in dB. */
export function bands(x: Mono) {
  const N = 16384
  const p = new Float64Array(BANDS.length)
  const re = new Float64Array(N)
  const im = new Float64Array(N)
  for (let o = 0; o < Math.max(1, x.length - N / 2); o += N / 2) {
    for (let i = 0; i < N; i++) {
      re[i] = x[(o + i) % x.length] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
      im[i] = 0
    }
    fft(re, im)
    for (let b = 0; b < BANDS.length; b++) {
      const lo = (BANDS[b] * 0.891 * N) / SR
      const hi = (BANDS[b] * 1.122 * N) / SR
      let s = 0
      for (let i = Math.floor(lo); i <= hi && i < N / 2; i++) s += re[i] ** 2 + im[i] ** 2
      p[b] += s
    }
  }
  const total = p.reduce((a, b) => a + b, 1e-12)
  return [...p].map(v => 10 * Math.log10(v / total + 1e-9))
}

/** Shapes a loop so its spectrum follows a reference, using a linear-phase filter wrapped around the loop. */
function match(x: Mono, ref: number[], amount: number, tilt: number) {
  const now = bands(x)
  const g = ref.map(
    (r, i) => clamp((r - now[i]) * amount, -20, 20) + tilt * Math.log2(BANDS[i] / 500)
  )
  const N = 4096
  const re = new Float64Array(N)
  const im = new Float64Array(N)
  for (let i = 0; i <= N / 2; i++) {
    const p = clamp(Math.log2(Math.max(20, (i * SR) / N) / 32) * 3, 0, BANDS.length - 1.001)
    const k = Math.floor(p)
    re[i] = db(g[k] + (g[k + 1] - g[k]) * (p - k))
    re[(N - i) % N] = re[i]
  }
  fft(re, im)
  const h = new Float32Array(N)
  for (let i = 0; i < N; i++)
    h[i] = (re[(i + N / 2) % N] / N) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
  // Convolve by FFT over a power-of-two block that holds the loop with its own ends wrapped on.
  let M = 1
  while (M < x.length + 2 * N) M *= 2
  const a = new Float64Array(M)
  const ai = new Float64Array(M)
  const b = new Float64Array(M)
  const bi = new Float64Array(M)
  for (let i = 0; i < x.length + N; i++) a[i] = x[(i + x.length - N) % x.length] ?? 0
  for (let i = 0; i < N; i++) b[i] = h[i]
  fft(a, ai)
  fft(b, bi)
  for (let i = 0; i < M; i++) {
    const r = a[i] * b[i] - ai[i] * bi[i]
    ai[i] = -(a[i] * bi[i] + ai[i] * b[i])
    a[i] = r
  }
  fft(a, ai)
  const out = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) out[i] = a[i + N] / M
  return out
}

/** Loops a steady recording by fading its end into its start. */
export function seamless(x: Mono, seconds: number, cross = 0.35): Mono {
  const n = Math.min(Math.round(seconds * SR), x.length - Math.round(cross * SR))
  const c = Math.round(cross * SR)
  const out = x.slice(0, n)
  for (let i = 0; i < c; i++) {
    const f = i / c
    out[i] = x[i] * Math.sqrt(f) + x[n + i] * Math.sqrt(1 - f)
  }
  return out
}

/** Cuts single thumps out of the slow idle recording of a Bullet. */
function thumps() {
  const x = samples('enBullet')[0].x
  const env = new Float32Array(x.length)
  const lp = new Biquad('low', 25)
  for (let i = 0; i < x.length; i++) env[i] = lp.tick(Math.abs(x[i]))
  const hits: number[] = []
  const max = env.reduce((a, b) => Math.max(a, b), 0)
  for (let i = 2400; i < x.length - SR * 0.25; i++) {
    let top = env[i] > max * 0.35
    for (let k = -4000; top && k <= 4000; k += 40) if (env[i + k] > env[i]) top = false
    if (top) {
      hits.push(i)
      i += 5000
    }
  }
  return hits.map(h => {
    const p = x.slice(Math.max(0, h - 1500), h + 9000)
    for (let i = 0; i < 300; i++) p[i] *= i / 300
    for (let i = 0; i < 4000; i++) p[p.length - 1 - i] *= i / 4000
    return normalise(p, 1)
  })
}

export function loop(kind: keyof typeof ENGINES, f: number, r: Rand): Mono {
  const e: Engine = ENGINES[kind]
  const load = clamp((f - e.idle) / (e.top - e.idle), 0, 1)
  if (e.real && load < 0.02) return normalise(seamless(samples(e.tone as string)[0].x, 2.6), 0.9)
  // A whole number of engine cycles, so cylinder patterns wrap too.
  const strokes =
    Math.max(1, Math.round((f * (load < 0.05 ? 3.2 : 1.6)) / e.cylinders)) * e.cylinders
  const period = SR / f
  const n = Math.round(strokes * period)
  let x: Mono = new Float32Array(n)
  const own = Array.from({ length: e.cylinders }, () => 1 + r.bell() * e.rough * 0.8)
  const late = Array.from({ length: e.cylinders }, () => r.bell() * e.rough * 0.05)
  if (kind === 'bullet') {
    const P = thumps()
    for (let s = 0; s < strokes; s++) {
      const p = r.pick(P)
      // Pulses shorten as revs rise, because the piston empties the cylinder faster.
      put(x, p, Math.round((s + r.bell() * 0.03) * period), r.range(0.8, 1), 1 + load * 0.75)
    }
  } else {
    const len = e.pulse * (1 - 0.55 * load) * SR
    const p = new Float32Array(Math.ceil(len * 7))
    for (let s = 0; s < strokes; s++) {
      const c = s % e.cylinders
      const hard = own[c] * (1 + r.bell() * e.rough)
      const t0 = (s + late[c] + r.bell() * e.rough * 0.04) * period
      for (let i = 0; i < p.length; i++)
        p[i] =
          (Math.exp(-i / len) - Math.exp(-i / (len * 0.22))) * (1 + r.bi() * 0.35) -
          0.12 * Math.exp(-i / (len * 2.5))
      put(x, p, Math.round(t0), hard)
    }
  }
  // The exhaust pipe: each pulse runs to the open end and returns upside down.
  if (kind !== 'bullet' || load > 0.05) {
    const L = SR / (e.pipe * 2) / (1 + load * 0.12)
    const line = new Float32Array(Math.ceil(L) + 4)
    let lp = 0
    let w = 0
    const ring = kind === 'bullet' ? e.ring * 0.5 : e.ring
    x = circular(x, v => {
      const p = w - L + line.length * 2
      const a = Math.floor(p)
      const y = line[a % line.length] * (1 - (p - a)) + line[(a + 1) % line.length] * (p - a)
      lp += (y - lp) * 0.42
      const o = v - lp * ring
      line[w % line.length] = o
      w = (w + 1) % (line.length * 1024)
      return o
    })
  }
  normalise(x, 1)
  saturate(x, e.drive * (0.7 + load * 0.6))
  // Valve gear, injectors, and moving air.
  const noise = pink(n / SR + 0.01, r)
  const c1 = new Biquad('band', 2300, 1.2)
  const c2 = new Biquad('band', 4100, 1.6)
  const air = new Biquad('band', 700 + 900 * load, 0.5)
  const metal = circular(noise.slice(0, n), (v, i) => {
    const ph = ((i / period) % 1) * period
    const tick = Math.exp(-ph / 90) + 0.5 * Math.exp(-(((i / period + 0.47) % 1) * period) / 60)
    return (
      (c1.tick(v) + c2.tick(v) * 0.8) * tick * e.clatter * 3.2 +
      air.tick(v) * e.hiss * (0.6 + load) * 1.6
    )
  })
  add(x, metal)
  if (e.tone || e.loud) {
    const low = e.tone ? bands(samples(e.tone)[0].x) : bands(samples(e.loud as string)[0].x)
    const high = e.loud ? bands(samples(e.loud)[0].x) : low
    const ref = low.map((v, i) => v + (high[i] - v) * load)
    x = match(x, ref, kind === 'bullet' ? 0.35 * load : 0.65, e.loud ? 0 : load * 0.9)
  }
  // Seam check aside, the mean must be zero, or crossfades would thump.
  let mean = 0
  for (const v of x) mean += v / n
  for (let i = 0; i < n; i++) x[i] -= mean
  return normalise(x, 0.9)
}

/** Helicopter: blade slap, tail rotor, and turbine whine. It loops over whole turns of the rotor. */
export function heli(blade: number, r: Rand): Mono {
  const turns = Math.round(blade * 1.5) * 2
  const period = SR / blade
  const n = Math.round(turns * period)
  const load = clamp((blade - 5) / 9, 0, 1)
  const src = pink(n / SR + 0.01, r)
  const low = new Biquad('low', 380, 0.8)
  const mid = new Biquad('band', 900, 0.6)
  const slap = circular(src.slice(0, n), (v, i) => {
    const p = (i / period) % 1
    const k = Math.floor(i / period) % 2 ? 0.88 : 1
    const thwop = Math.exp(-(((p - 0.12) / 0.075) ** 2)) * k
    const swish = 0.18 + 0.82 * Math.exp(-(((p - 0.2) / 0.18) ** 2))
    return (
      low.tick(v * 2.6 * thwop + Math.sin(p * 2 * Math.PI) * 0.0) * 2.4 + mid.tick(v) * swish * 1.1
    )
  })
  const out = new Float32Array(n)
  // Whole cycles only, so tones wrap.
  const whole = (f: number) => (Math.round((f * n) / SR) * 2 * Math.PI) / n
  const tail = whole(blade * 5.2)
  const wh = [whole(1450 + 900 * load), whole(2890 + 1800 * load), whole(3712 + 2100 * load)]
  const boom = (2 * Math.PI) / period
  for (let i = 0; i < n; i++) {
    const p = (i / period) % 1
    const thud =
      Math.exp(-(((p - 0.13) / 0.06) ** 2)) - 0.4 * Math.exp(-(((p - 0.27) / 0.07) ** 2)) - 0.045
    let tailY = 0
    for (let k = 1; k < 6; k++) tailY += Math.sin(tail * i * k + k) / k
    out[i] =
      slap[i] * 0.8 +
      thud * 0.75 +
      tailY * 0.05 +
      (Math.sin(wh[0] * i) * 0.5 + Math.sin(wh[1] * i) * 0.35 + Math.sin(wh[2] * i) * 0.25) *
        0.045 *
        (0.4 + load) +
      Math.sin(boom * i) * 0.05
  }
  return normalise(saturate(normalise(out, 1), 1.5), 0.9)
}

/** Sets loops to one loudness, so a rising engine never jumps in level between them. */
export function level(x: Mono) {
  const now = loudness([Float32Array.from({ length: SR * 3 }, (_, i) => x[i % x.length])])
  const g = db(-17 - now)
  for (let i = 0; i < x.length; i++) {
    const y = x[i] * g
    // Tall idle thumps are rounded off above 0.8 instead of clipping.
    x[i] =
      Math.abs(y) > 0.8 ? Math.sign(y) * (0.8 + 0.15 * Math.tanh((Math.abs(y) - 0.8) / 0.15)) : y
  }
  return x
}

/** Firing rates to record for an engine: idle first, then equal steps in pitch. */
export function steps(kind: keyof typeof ENGINES, count = 4) {
  const { idle, top } = ENGINES[kind]
  return Array.from({ length: count }, (_, i) => idle * (top / idle) ** ((i * 0.93) / (count - 1)))
}
