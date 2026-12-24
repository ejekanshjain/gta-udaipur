/**
 * Renders every sound in the game into public/audio/ and writes src/audio/clips.json, which lists where each clip sits.
 *
 * Usage: bun assets-src/audio/build.ts [effects] [guns] [engines] [beds] [theme] [folk] [pop] [lounge] [devotional] [rock]
 * With no names it builds everything, one process for each part. It needs ffmpeg with libopus.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { report } from './analyse'
import {
  add,
  db,
  fade,
  filter,
  gain,
  loudness,
  type Mono,
  opus,
  Rand,
  read,
  SR,
  type Stereo,
  write
} from './dsp'
import * as engines from './engines'
import * as guns from './guns'
import * as devotional from './music/devotional'
import * as folk from './music/folk'
import * as lounge from './music/lounge'
import * as pop from './music/pop'
import * as rock from './music/rock'
import * as theme from './music/theme'
import { even, loops, shots } from './sfx'

const root = path.resolve(import.meta.dirname, '../..')
const out = path.join(root, 'public/audio')
const list = path.join(root, 'src/audio/clips.json')
mkdirSync(out, { recursive: true })

/** Start and length of a clip inside its file, in seconds. */
type Clip = [start: number, length: number]
type Part = Record<string, unknown>
/** Keeps clip times exact to a twentieth of a sample, so loops meet in phase. */
const round = (x: number) => Math.round(x * 1e6) / 1e6

/** Joins clips into one file with silence between them, and remembers where each one starts. */
class Sprite {
  private parts: { ch: Mono[]; at: number }[] = []
  private t = 0.05
  constructor(private channels: 1 | 2) {}
  add(ch: Mono[]): Clip {
    const clip: Clip = [round(this.t), round(ch[0].length / SR)]
    this.parts.push({ ch, at: this.t })
    this.t = Math.ceil((this.t + ch[0].length / SR + 0.12) * 100) / 100
    return clip
  }
  /** Adds a loop with its own ends copied on either side, so a decoder that blurs the edges cannot click. */
  loop(ch: Mono[]): Clip {
    const n = ch[0].length
    const pad = Math.min(n, Math.round(0.1 * SR))
    const wide = ch.map(x => {
      const y = new Float32Array(n + pad * 2)
      y.set(x.subarray(n - pad), 0)
      y.set(x, pad)
      y.set(x.subarray(0, pad), n + pad)
      return y
    })
    const [start] = this.add(wide)
    return [round(start + 0.1), round(n / SR)]
  }
  save(name: string, kbps: number) {
    const all = Array.from(
      { length: this.channels },
      () => new Float32Array(Math.ceil(this.t * SR))
    )
    for (const p of this.parts)
      for (let c = 0; c < this.channels; c++) add(all[c], p.ch[Math.min(c, p.ch.length - 1)], p.at)
    write(path.join(out, name), all, opus(kbps))
  }
}

/** Recordings in extra/<folder> called <name>_1.mp3 or <name>.mp3. */
const extra = (folder: string, name: string) => {
  const dir = path.join(import.meta.dirname, 'extra', folder)
  return readdirSync(dir)
    .filter(f => f.replace(/(_\d+)?\.mp3$/, '') === name)
    .sort()
    .map(f => path.join(dir, f))
}

/** One radio station as a single broadcast: ident, songs, and idents between them. */
function station(name: string, songs: (() => Stereo)[], ident: () => Stereo) {
  const id = ident()
  const own = songs.map(s => tidy(s()))
  const level = own.reduce((s, x) => s + loudness(x), 0) / own.length
  // Recorded songs play at the level of ours, one after each, and peaks round off instead of clipping.
  const others = extra('songs', name).map(f => {
    const x = tidy(read(f, 2) as Stereo)
    const g = db(level - loudness(x))
    for (const c of x) {
      gain(c, g)
      for (let i = 0; i < c.length; i++) {
        const a = Math.abs(c[i])
        if (a > 0.7) c[i] = Math.sign(c[i]) * (0.7 + 0.26 * Math.tanh((a - 0.7) / 0.26))
      }
    }
    return x
  })
  const mixed = own.flatMap((x, i) => (others[i] ? [x, others[i]] : [x]))
  const parts = [...mixed, ...others.slice(own.length)].flatMap(x => [id, x])
  const total = parts.reduce((s, p) => s + p[0].length + SR * 0.35, 0)
  const all: Stereo = [new Float32Array(total), new Float32Array(total)]
  let at = 0
  for (const p of parts) {
    for (let c = 0; c < 2; c++) all[c].set(p[c], at)
    at += p[0].length + Math.round(SR * 0.35)
  }
  report(name, all)
  write(path.join(out, `${name}.ogg`), all, opus(44))
  return { stations: { [name]: Math.round((total / SR) * 100) / 100 } }
}
/** Cuts silence from both ends of a song and fades the last tail. */
function tidy(x: Stereo): Stereo {
  const n = x[0].length
  let a = 0
  let b = n - 1
  while (a < n && Math.abs(x[0][a]) + Math.abs(x[1][a]) < 0.004) a++
  while (b > a && Math.abs(x[0][b]) + Math.abs(x[1][b]) < 0.004) b--
  return x.map(c => fade(c.slice(Math.max(0, a - 480), b), 0.004, 0.6)) as Stereo
}

/** The files of our own recordings for a bed. Some beds have none. */
const recorded = (name: string) => {
  const list = JSON.parse(
    readFileSync(path.join(import.meta.dirname, 'samples/index.json'), 'utf8')
  )
  return ((list[name] ?? []) as { file: string }[]).map(m =>
    path.join(import.meta.dirname, 'samples', m.file)
  )
}

const parts: Record<string, () => Part> = {
  effects() {
    const s = new Sprite(1)
    const one: Record<string, Clip[]> = {}
    for (const [k, f] of Object.entries(shots)) one[k] = f().map(x => s.add([x]))
    for (const [k, f] of Object.entries(theme.taps))
      one[k] = [s.add([even(f(), k === 'uiMove' ? -20 : -15, 0.04)])]
    const held: Record<string, Clip> = {}
    for (const [k, f] of Object.entries(loops)) held[k] = s.loop([f()])
    s.save('effects.ogg', 48)
    return { shots: one, loops: held }
  },
  guns() {
    const s = new Sprite(1)
    const one: Record<string, Clip[]> = {}
    for (const [k, f] of Object.entries(guns.shots)) one[k] = f().map(x => s.add([x]))
    const held: Record<string, Clip> = {}
    for (const [k, f] of Object.entries(guns.loops)) held[k] = s.loop([f()])
    s.save('guns.ogg', 64)
    return { guns: { shots: one, loops: held } }
  },
  engines() {
    const s = new Sprite(1)
    const r = new Rand(4)
    const all: Record<string, { idle: number; top: number; loops: [rate: number, ...Clip][] }> = {}
    for (const k of Object.keys(engines.ENGINES) as (keyof typeof engines.ENGINES)[]) {
      const { idle, top } = engines.ENGINES[k]
      all[k] = {
        idle,
        top,
        loops: engines
          .steps(k)
          .map(f => [round(f), ...s.loop([engines.level(engines.loop(k, f, r))])])
      }
    }
    all.heli = {
      idle: 4,
      top: 13,
      loops: [5, 8, 12].map(f => [f, ...s.loop([engines.level(engines.heli(f, r))])])
    }
    s.save('engines.ogg', 56)
    return { engines: all }
  },
  beds() {
    const beds: Record<string, number> = {}
    // Loudness of each bed at full, before the game mixes them.
    const level = {
      traffic: -24,
      crowd: -23,
      water: -27,
      birds: -26,
      night: -28,
      temple: -24,
      wild: -28,
      airport: -25,
      bazaar: -23,
      ghat: -25,
      rain: -24,
      station: -25,
      aarti: -22
    }
    for (const [k, lufs] of Object.entries(level)) {
      const name = `bed${k[0].toUpperCase()}${k.slice(1)}`
      const files = [...recorded(name), ...extra('beds', k)]
      const n = files.length
      const mixed: Stereo = [new Float32Array(SR * 60), new Float32Array(SR * 60)]
      let len = 60 * SR
      for (let i = 0; i < n; i++) {
        const ch = read(files[i], 2)
        for (const x of ch) {
          filter(
            x,
            'high',
            k === 'night' && !i
              ? 1400
              : k === 'temple' || k === 'birds'
                ? 250
                : k === 'water'
                  ? 130
                  : 70
          )
          if (k === 'traffic') filter(x, 'lowshelf', 160, 0.7, -5)
        }
        const g = db(-24 - loudness(ch)) * (i ? 0.55 : 1)
        len = Math.min(len, ch[0].length)
        for (let c = 0; c < 2; c++) add(mixed[c], ch[c], 0, g)
      }
      const cut = mixed.map(x => x.slice(0, len))
      const looped = cut.map(x => engines.seamless(x, len / SR - 2.6, 2.5))
      const g = db(lufs - loudness(looped))
      for (const x of looped) {
        gain(x, g)
        for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i])
      }
      const s = new Sprite(2)
      const [, length] = s.loop(looped)
      s.save(`bed-${k}.ogg`, 40)
      beds[k] = length
      report(k, looped)
    }
    return { beds }
  },
  theme() {
    const title = tidy(theme.title())
    report('title', title)
    write(path.join(out, 'title.ogg'), title, opus(48))
    const s = new Sprite(2)
    const tension = ([1, 2, 3] as const).map(l => s.loop(theme.tension(l)))
    s.save('tension.ogg', 44)
    const c = new Sprite(2)
    const cues: Record<string, Clip> = {}
    for (const [k, f] of Object.entries(theme.cues)) cues[k] = c.add(tidy(f()))
    c.save('cues.ogg', 48)
    return { tension, cues }
  },
  folk: () => station('folk', [folk.dhora, folk.kalbeliya, folk.sawan], folk.ident),
  pop: () => station('pop', [pop.shaadi, pop.galli, pop.raat], pop.ident),
  lounge: () => station('lounge', [lounge.jheel, lounge.ghat], lounge.ident),
  devotional: () => station('devotional', [devotional.pratah, devotional.bhajan], devotional.ident),
  rock: () => station('rock', [rock.highway, rock.sajjangarh], rock.ident)
}

const wanted = process.argv.slice(2)
if (wanted[0] === '--part') {
  // A child process prints its part of the clip list on the last line.
  console.log(`PART ${JSON.stringify(parts[wanted[1]]())}`)
} else {
  const names = wanted.length ? wanted : Object.keys(parts)
  const done = await Promise.all(
    names.map(async n => {
      const p = Bun.spawn(['bun', import.meta.path, '--part', n], {
        stdout: 'pipe',
        stderr: 'inherit'
      })
      const text = await new Response(p.stdout).text()
      if ((await p.exited) !== 0) throw new Error(`Building ${n} failed.`)
      console.log(
        text
          .split('\n')
          .filter(l => l && !l.startsWith('PART') && !l.startsWith('  '))
          .join('\n')
      )
      return JSON.parse(
        (text.split('\n').find(l => l.startsWith('PART')) as string).slice(5)
      ) as Part
    })
  )
  const clips = existing()
  for (const part of done)
    for (const [k, v] of Object.entries(part))
      clips[k] = k === 'stations' ? { ...(clips[k] as object), ...(v as object) } : v
  writeFileSync(list, `${JSON.stringify(clips)}\n`)
  Bun.spawnSync(['bunx', 'biome', 'format', '--write', list], { cwd: root })
  let total = 0
  for (const f of new Bun.Glob('*.ogg').scanSync(out)) total += statSync(path.join(out, f)).size
  console.log(`public/audio holds ${(total / 1e6).toFixed(2)} MB.`)
}
function existing(): Part {
  try {
    return JSON.parse(readFileSync(list, 'utf8'))
  } catch {
    return {}
  }
}
