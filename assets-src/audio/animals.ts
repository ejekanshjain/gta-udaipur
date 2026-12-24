/**
 * Builds the voices of the animals: public/audio/animals.ogg and src/audio/animals.json.
 * Every recording is CC0 from Freesound. The script finds the loudest calls in each one, evens them out, and packs them.
 *
 * Usage: bun assets-src/audio/animals.ts [cache_folder]
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { type Mono, read, SR, write } from './dsp'

/** Freesound id, user id, and how many calls to take. */
type Take = [sound: number, user: number, calls: number]
interface Entry {
  from: Take[]
  /** Shortest and longest call to keep, in seconds. */
  length: [number, number]
}

const CALLS: Record<string, Entry> = {
  moo: {
    from: [
      [59245, 91975, 1],
      [353682, 6443293, 2],
      [860984, 15895934, 1]
    ],
    length: [0.7, 2.8]
  },
  low: { from: [[513560, 2898771, 3]], length: [0.5, 2.6] },
  snort: {
    from: [
      [397236, 4889106, 1],
      [538697, 11519060, 2]
    ],
    length: [0.2, 1.4]
  },
  bleat: {
    from: [
      [683259, 14040168, 1],
      [677220, 14166079, 1],
      [691476, 14040168, 1]
    ],
    length: [0.3, 1.4]
  },
  kid: {
    from: [
      [200333, 3159560, 2],
      [330004, 5520472, 1]
    ],
    length: [0.25, 1.2]
  },
  bark: {
    from: [
      [535457, 2587400, 1],
      [630648, 7228277, 1],
      [699822, 15173053, 1],
      [245114, 1038806, 2]
    ],
    length: [0.1, 0.5]
  },
  growl: {
    from: [
      [829986, 16968183, 1],
      [876918, 71257, 1],
      [518978, 11452209, 1]
    ],
    length: [0.5, 1.6]
  },
  whine: {
    from: [
      [798651, 16968183, 2],
      [635114, 13907218, 1]
    ],
    length: [0.25, 1.3]
  },
  yelp: {
    from: [
      [160478, 1038806, 3],
      [827319, 71257, 1]
    ],
    length: [0.12, 0.8]
  },
  howl: { from: [[577651, 1511977, 2]], length: [1.6, 4.5] },
  camel: {
    from: [
      [693564, 954919, 2],
      [709306, 15219648, 2]
    ],
    length: [0.6, 2.8]
  },
  neigh: { from: [[437110, 2524442, 2]], length: [0.8, 2.6] },
  whinny: {
    from: [
      [347036, 1708499, 2],
      [479675, 2524442, 1]
    ],
    length: [0.6, 2.4]
  },
  trumpet: {
    from: [
      [885934, 11277034, 1],
      [527845, 11431915, 1],
      [507467, 2977885, 1]
    ],
    length: [0.6, 2.8]
  },
  whoop: { from: [[819670, 754558, 3]], length: [0.25, 1.4] },
  peacock: {
    from: [
      [688203, 2247456, 1],
      [810711, 1481531, 2]
    ],
    length: [0.4, 2.2]
  },
  quack: {
    from: [
      [517792, 8031303, 1],
      [581151, 13080218, 1],
      [592376, 3728489, 2]
    ],
    length: [0.12, 0.9]
  },
  bray: {
    from: [
      [675411, 2524442, 1],
      [705300, 1661766, 1]
    ],
    length: [1.4, 4.5]
  },
  grunt: {
    from: [
      [842313, 15895934, 1],
      [479661, 2524442, 2]
    ],
    length: [0.15, 1]
  },
  squeal: {
    from: [
      [833439, 15115102, 2],
      [233177, 4056007, 1]
    ],
    length: [0.2, 1.2]
  },
  meow: { from: [[756236, 13973196, 3]], length: [0.3, 1.3] },
  hiss: {
    from: [
      [826834, 16011171, 1],
      [146963, 2580450, 1]
    ],
    length: [0.3, 1]
  },
  caw: {
    from: [
      [813114, 71257, 1],
      [406818, 2414299, 3]
    ],
    length: [0.2, 1]
  },
  parakeet: {
    from: [
      [854188, 8908475, 2],
      [838455, 15895934, 1]
    ],
    length: [0.6, 2.4]
  },
  flap: {
    from: [
      [689998, 2247456, 1],
      [543117, 1218735, 1],
      [479605, 2524442, 1]
    ],
    length: [0.3, 1.8]
  },
  hoofStone: { from: [[481917, 2524442, 5]], length: [0.05, 0.22] },
  hoofEarth: { from: [[479698, 2524442, 4]], length: [0.05, 0.25] },
  collapse: {
    from: [
      [504626, 4437257, 1],
      [673424, 13324371, 1]
    ],
    length: [0.3, 1.5]
  }
}

const cache = path.resolve(process.argv[2] ?? 'claude-scratchpad/audio-cache')
const root = path.join(import.meta.dirname, '../..')

const saved = (id: number) => path.join(cache, 'fs', `${id}.ogg`)

async function download([id, user]: Take) {
  if (existsSync(saved(id))) return
  const url = `https://cdn.freesound.org/previews/${Math.floor(id / 1000)}/${id}_${user}-hq.ogg`
  const r = await fetch(url, { signal: AbortSignal.timeout(60_000) })
  if (!r.ok) throw new Error(`${url} answered ${r.status}, so its call is missing.`)
  mkdirSync(path.join(cache, 'fs'), { recursive: true })
  await Bun.write(saved(id), await r.arrayBuffer())
}

const mono = (id: number) => read(saved(id))[0]

const HOP = Math.round(SR * 0.008)
/** Loudness of each 8 ms slice, without rumble below about 90 Hz. */
function envelope(x: Mono) {
  const out = new Float32Array(Math.ceil(x.length / HOP))
  let low = 0
  const k = 1 - Math.exp((-2 * Math.PI * 90) / SR)
  for (let i = 0, n = 0; i < x.length; i += HOP, n++) {
    let e = 0
    for (let j = i; j < Math.min(x.length, i + HOP); j++) {
      low += (x[j] - low) * k
      e += (x[j] - low) ** 2
    }
    out[n] = Math.sqrt(e / HOP)
  }
  return out
}

/** The strongest separate calls in a recording. */
function calls(x: Mono, want: number, [least, most]: [number, number]) {
  const e = envelope(x)
  const sorted = [...e].sort((a, b) => a - b)
  const top = sorted[Math.floor(sorted.length * 0.995)]
  const floor = Math.max(top * 0.14, sorted[Math.floor(sorted.length * 0.3)] * 2)
  const runs: { a: number; b: number; power: number }[] = []
  let a = -1
  let quiet = 0
  const gap = Math.max(3, Math.round((Math.min(0.14, least * 0.5) * SR) / HOP))
  for (let i = 0; i <= e.length; i++) {
    const on = i < e.length && e[i] > floor
    if (on) {
      if (a < 0) a = i
      quiet = 0
    } else if (a >= 0 && (++quiet > gap || i === e.length)) {
      const b = i - quiet + 1
      const size = ((b - a) * HOP) / SR
      let power = 0
      for (let k = a; k < b; k++) power += e[k] ** 2
      // One clean call beats a long mess.
      if (size >= least * 0.7)
        runs.push({ a, b, power: Math.sqrt(power / (b - a)) * (size > most ? 0.6 : 1) })
      a = -1
      quiet = 0
    }
  }
  return runs
    .sort((p, q) => q.power - p.power)
    .slice(0, want)
    .map(r => {
      const from = Math.max(0, r.a * HOP - 256)
      const to = Math.min(x.length, from + Math.round(most * SR), r.b * HOP + Math.round(SR * 0.06))
      const cut = x.slice(from, to)
      let rms = 0
      let peak = 0
      for (const v of cut) {
        rms += v * v
        peak = Math.max(peak, Math.abs(v))
      }
      rms = Math.sqrt(rms / cut.length)
      const g = Math.min(0.19 / rms, 0.92 / peak)
      const tail = Math.min(cut.length / 3, SR * 0.12)
      for (let i = 0; i < cut.length; i++)
        cut[i] *= g * Math.min(1, i / 128) * Math.min(1, (cut.length - i) / tail)
      return cut
    })
}

// Downloads run side by side. A slow one must not hold up the rest.
const takes = Object.values(CALLS).flatMap(c => c.from)
await Promise.all(takes.map(download))
const sheet: Record<string, [start: number, length: number][]> = {}
const parts: Mono[] = []
let at = 0
const round = (v: number) => Math.round(v * 1000) / 1000
for (const [name, { from, length }] of Object.entries(CALLS)) {
  sheet[name] = []
  for (const t of from)
    for (const c of calls(mono(t[0]), t[2], length)) {
      sheet[name].push([round(at / SR), round(c.length / SR)])
      parts.push(c, new Float32Array(Math.round(SR * 0.05)))
      at += c.length + Math.round(SR * 0.05)
    }
  // Calls from extra/calls are single and clean already.
  const dir = path.join(import.meta.dirname, 'extra/calls')
  for (const f of readdirSync(dir).filter(f => f.startsWith(`${name}_`)))
    for (const c of calls(read(path.join(dir, f))[0], 1, [length[0], 3])) {
      sheet[name].push([round(at / SR), round(c.length / SR)])
      parts.push(c, new Float32Array(Math.round(SR * 0.05)))
      at += c.length + Math.round(SR * 0.05)
    }
  if (!sheet[name].length) throw new Error(`No call was found for "${name}".`)
  console.log(name, sheet[name].map(s => s[1]).join(' '))
}
const all = new Float32Array(at)
let o = 0
for (const p of parts) {
  all.set(p, o)
  o += p.length
}
write(path.join(root, 'public/audio/animals.ogg'), [all], ['-c:a', 'libvorbis', '-q:a', '3'])
writeFileSync(path.join(root, 'src/audio/animals.json'), `${JSON.stringify(sheet, null, 2)}\n`)
