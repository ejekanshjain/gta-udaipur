/**
 * Measures and draws audio files, for checking sounds without speakers.
 *
 * Usage: bun assets-src/audio/analyse.ts out.png file [file…]
 * Prints peak, RMS, loudness, clipped samples, and estimated tempo. Draws a spectrogram on a pitch scale, with a
 * line at every C, above the waveform.
 */
import { spawnSync } from 'node:child_process'
import { fft, loudness, type Mono, peak, read, rms, SR } from './dsp'

const W = 1500
const H = 300
const LO = 28
const HI = 135

/** Finds the tempo from the autocorrelation of the onset strength. */
export function tempo(x: Mono) {
  const hop = 512
  const on: number[] = []
  let last = 0
  for (let i = 0; i + hop <= x.length; i += hop) {
    let s = 0
    for (let k = i + 1; k < i + hop; k++) s += (x[k] - x[k - 1]) ** 2
    const e = Math.log(1e-7 + s)
    on.push(Math.max(0, e - last))
    last = e
  }
  const m = on.reduce((a, b) => a + b, 0) / on.length
  let best = [0, 0]
  for (let bpm = 60; bpm < 190; bpm += 0.25) {
    let s = 0
    for (const mult of [1, 2, 4]) {
      const lag = (60 / bpm) * mult * (SR / hop)
      const a = Math.floor(lag)
      const f = lag - a
      let c = 0
      for (let i = 0; i + a + 1 < on.length; i++)
        c += (on[i] - m) * ((on[i + a] - m) * (1 - f) + (on[i + a + 1] - m) * f)
      s += c / (on.length - a)
    }
    if (s > best[1]) best = [bpm, s]
  }
  return best[0]
}

function draw(x: Mono): Uint8Array {
  const img = new Uint8Array(W * (H + 60) * 3)
  const N = 8192
  const re = new Float64Array(N)
  const im = new Float64Array(N)
  const n = Math.min(N, Math.max(2048, Math.floor(x.length / 12)))
  for (let c = 0; c < W; c++) {
    const mid = Math.floor(((c + 0.5) / W) * x.length)
    re.fill(0)
    im.fill(0)
    for (let i = 0; i < n; i++)
      re[i] = (x[mid - (n >> 1) + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n))
    fft(re, im)
    for (let y = 0; y < H; y++) {
      const m = HI - ((HI - LO) * y) / H
      const b0 = (440 * 2 ** ((m - 69 - 0.18) / 12) * N) / SR
      const b1 = (440 * 2 ** ((m - 69 + 0.18) / 12) * N) / SR
      let p = 0
      for (let b = Math.round(b0); b <= Math.max(Math.round(b0), Math.floor(b1)); b++)
        p = Math.max(p, re[b] * re[b] + im[b] * im[b])
      const v = Math.max(0, Math.min(1, (10 * Math.log10(p / (n * n) + 1e-14) + 100) / 88))
      const o = (y * W + c) * 3
      const grid = Math.abs((m / 12) % 1) < 0.02 ? 45 : 0
      img[o] = Math.min(255, 255 * Math.min(1, v * 1.7) * v + grid)
      img[o + 1] = Math.min(255, 255 * Math.max(0, v * 1.7 - 0.7) + grid)
      img[o + 2] = Math.min(
        255,
        255 * Math.min(1, Math.max(0, v < 0.5 ? v * 1.3 : 1.3 - v * 1.2)) + grid
      )
    }
    let a = 0
    let b = 0
    for (let i = Math.floor((c / W) * x.length); i < ((c + 1) / W) * x.length; i++) {
      a = Math.min(a, x[i])
      b = Math.max(b, x[i])
    }
    for (let y = Math.round(30 - b * 29); y <= Math.round(30 - a * 29); y++) {
      const o = ((H + Math.max(0, Math.min(59, y))) * W + c) * 3
      img[o] = 120
      img[o + 1] = 220
      img[o + 2] = 160
    }
  }
  return img
}

/** Saves one image with a row for each signal. */
export function sheet(out: string, list: Mono[]) {
  const rows = list.map(draw)
  const all = new Uint8Array(rows.reduce((s, r) => s + r.length, 0))
  rows.forEach((r, i) => {
    all.set(r, i * r.length)
  })
  const args = [
    '-v',
    'error',
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgb24',
    '-s',
    `${W}x${(H + 60) * list.length}`
  ]
  const r = spawnSync('ffmpeg', [...args, '-i', '-', out], { input: all })
  if (r.status !== 0) throw new Error(`ffmpeg could not write ${out}. ${r.stderr}`)
}

export function report(name: string, ch: Mono[]) {
  const clipped = ch.reduce(
    (s, x) => s + x.reduce((n, v) => n + (Math.abs(v) >= 0.999 ? 1 : 0), 0),
    0
  )
  const d = (v: number) => (20 * Math.log10(v + 1e-9)).toFixed(1)
  const s = ch[0].length / SR
  console.log(
    `${name}: ${s.toFixed(2)} s, peak ${d(peak(...ch))} dB, RMS ${d(rms(...ch))} dB, ${loudness(ch).toFixed(1)} LUFS, ${clipped} clipped${s > 8 ? `, about ${tempo(ch[0])} BPM` : ''}`
  )
}

if (import.meta.main) {
  const [out, ...files] = process.argv.slice(2)
  const from = Number(process.env.FROM ?? 0)
  const len = process.env.LEN ? Number(process.env.LEN) : undefined
  const list = files.map(f => {
    const ch = read(f, 2, from, len)
    report(f.split('/').at(-1) as string, ch)
    return ch[0]
  })
  if (out !== '-') sheet(out, list)
}
