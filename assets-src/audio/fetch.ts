/**
 * Downloads the recordings listed in sources.ts, trims them, measures their pitch, and saves them in samples/.
 * The results are tracked in Git, so you only run this after changing sources.ts.
 *
 * Usage: bun assets-src/audio/fetch.ts [cache_folder] [name...]
 * With names it fetches only those and keeps every other sample.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fade, type Mono, peak, pitch, read, SR, write } from './dsp'
import { type Cut, FILES, RECORDINGS, TUNED } from './sources'

const out = path.join(import.meta.dirname, 'samples')
const cache = path.resolve(process.argv[2] ?? 'claude-scratchpad/audio-cache')
const only = process.argv.slice(3)
const wanted = (name: string) => !only.length || only.includes(name)
const index: Record<string, { file: string; midi?: number }[]> = only.length
  ? JSON.parse(readFileSync(path.join(out, 'index.json'), 'utf8'))
  : {}
for (const name of only) delete index[name]
if (!only.length) rmSync(out, { recursive: true, force: true })

async function get(url: string, file: string) {
  if (existsSync(file)) return file
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url} answered ${r.status}, so its sample is missing.`)
  mkdirSync(path.dirname(file), { recursive: true })
  await Bun.write(file, r)
  return file
}
const freesound = (c: Cut) =>
  get(
    `https://cdn.freesound.org/previews/${Math.floor(c[0] / 1000)}/${c[0]}_${c[1]}-hq.ogg`,
    path.join(cache, 'fs', `${c[0]}.ogg`)
  )

/** Median pitch of a recording as a MIDI number. */
function midi(x: Mono) {
  const f: number[] = []
  for (let i = Math.round(x.length * 0.15); i < x.length * 0.8; i += 2400) {
    const p = pitch(x, i, 30, 1500)
    if (p) f.push(p)
  }
  f.sort((a, b) => a - b)
  if (!f.length) return undefined
  return Math.round((69 + 12 * Math.log2(f[f.length >> 1] / 440)) * 100) / 100
}
/** Drops silence at the front. */
function trim(x: Mono) {
  const p = peak(x) * 0.02
  let i = 0
  while (i < x.length && Math.abs(x[i]) < p) i++
  return x.slice(Math.max(0, i - 96))
}
function save(name: string, n: number, ch: Mono[], tuned: boolean, level?: number) {
  const g = (level ?? 0.9) / (peak(...ch) || 1)
  for (const x of ch) {
    for (let i = 0; i < x.length; i++) x[i] *= g
    fade(x, 0.0005, Math.min(0.03, x.length / SR / 8))
  }
  const file = `${name}/${n}.ogg`
  mkdirSync(path.join(out, name), { recursive: true })
  write(path.join(out, file), ch, ['-c:a', 'libvorbis', '-q:a', ch.length === 2 ? '5' : '6'])
  index[name] ??= []
  index[name].push(tuned ? { file, midi: midi(ch[0]) } : { file })
}

for (const [group, tuned] of [
  [TUNED, true],
  [RECORDINGS, false]
] as const)
  for (const [name, cuts] of Object.entries(group).filter(([k]) => wanted(k)))
    for (const [n, c] of cuts.entries()) {
      const file = await freesound(c)
      const beds = name.startsWith('bed')
      const ch = read(file, beds ? 2 : 1, c[2], c[3] - c[2])
      save(name, n, ch, tuned)
    }

const link = (name: string, f: (typeof FILES)[string], p: string) =>
  get(
    `https://raw.githubusercontent.com/${f.repo}/${encodeURI(f.folder)}/${encodeURIComponent(p)}`,
    path.join(cache, 'inst', name, p)
  )
// Fetch in parallel first. The loop below then reads from the cache.
const files = Object.entries(FILES).filter(([k]) => wanted(k))
await Promise.all(files.flatMap(([name, f]) => f.files.map(p => link(name, f, p))))
for (const [name, f] of files)
  for (const [n, p] of f.files.entries()) {
    const x = read(await link(name, f, p))[0]
    const y = trim(x).slice(0, Math.round((f.seconds ?? 3) * SR))
    // Velocity layers keep their relative level.
    save(
      name,
      n,
      [y],
      !!f.tuned,
      f.layers ? Math.min(0.95, peak(y) * (f.layers === true ? 1 : f.layers)) : undefined
    )
  }
writeFileSync(path.join(out, 'index.json'), `${JSON.stringify(index, null, 1)}\n`)
const n = Object.values(index).reduce((s, l) => s + l.length, 0)
console.log(`Saved ${n} samples.`)
