/** Test bench for src/audio: every sound, engine, bed, and station, with a live spectrogram. */
import { Vector3 } from 'three'
import { type Ambience, type EngineKind, Sound, type SoundId, type Space } from '../src/audio'
import clips from '../src/audio/clips.json'

// Listen in on whatever reaches the speakers, without adding a hook to the game code.
let probe: AnalyserNode | undefined
const connect = AudioNode.prototype.connect as (this: AudioNode, ...a: unknown[]) => AudioNode
AudioNode.prototype.connect = function (this: AudioNode, ...a: unknown[]) {
  if (a[0] instanceof AudioDestinationNode && !probe) {
    probe = new AnalyserNode(this.context, { fftSize: 4096, smoothingTimeConstant: 0 })
    connect.call(this, probe)
    Object.assign(window, { tap: this })
  }
  return connect.apply(this, a)
} as typeof AudioNode.prototype.connect

const sound = new Sound()
const app = document.getElementById('app') as HTMLElement
const ear = new Vector3(0, 600, 0)
const ahead = new Vector3(0, 0, 1)
Object.assign(window, { sound, ear, ahead, Vector3 })

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', to: Element = app) => {
  const e = document.createElement(tag)
  e.textContent = text
  to.append(e)
  return e
}
const button = (text: string, f: (b: HTMLButtonElement) => void, to: Element = app) => {
  const b = make('button', text, to)
  b.onclick = () => f(b)
  return b
}
const slider = (text: string, value: number, f: (v: number) => void, to: Element, max = 1) => {
  const l = make('label', '', to)
  make('span', text, l)
  const i = make('input', '', l)
  i.type = 'range'
  i.min = '0'
  i.max = String(max)
  i.step = '0.01'
  i.value = String(value)
  i.oninput = () => f(Number(i.value))
}
/** Buttons where one stays pressed. */
const choice = (items: [string, () => void][], to: Element = app) => {
  const list = items.map(([text, f]) =>
    button(
      text,
      b => {
        for (const x of list) x.ariaPressed = String(x === b)
        f()
      },
      to
    )
  )
}

button('Unlock', async b => {
  await sound.unlock()
  b.textContent = 'Unlocked'
})
button('Pause', b => {
  const on = b.ariaPressed !== 'true'
  b.ariaPressed = String(on)
  sound.pause(on)
})
const canvas = make('canvas')
canvas.width = 1160
canvas.height = 160
const stats = make('pre', 'Peak and cost appear here.')

const vol = { master: 1, music: 1, effects: 1 }
const volumes = make('div')
volumes.className = 'mix'
for (const k of ['master', 'music', 'effects'] as const)
  slider(
    k,
    1,
    v => {
      vol[k] = v
      sound.volume(vol)
    },
    volumes
  )

make('h2', 'Position of the Next Sound')
const where = make('div')
where.className = 'mix'
let distance = 0
let angle = 0
slider(
  'distance',
  0,
  v => {
    distance = v
  },
  where,
  300
)
slider(
  'angle',
  0,
  v => {
    angle = v
  },
  where,
  6.28
)
const spot = () => new Vector3(Math.sin(angle) * distance, 600, Math.cos(angle) * distance)
choice((['open', 'lane', 'interior'] as Space[]).map(s => [s, () => sound.space(s)]))

make('h2', 'Effects')
const ids = [...Object.keys(clips.shots), ...Object.keys(clips.cues)].filter(
  k => !['koel', 'tuning'].includes(k)
) as SoundId[]
for (const id of ids) button(id, () => sound.play(id, distance ? { at: spot() } : {}))

make('h2', 'Engines')
const running: (() => void)[] = []
for (const kind of Object.keys(clips.engines) as EngineKind[]) {
  const row = make('div')
  row.className = 'row'
  make('b', kind, row)
  const s = { rpm: 0, load: 0.2, gain: 1, d: 0 }
  let voice: ReturnType<Sound['engine']> | undefined
  const at = new Vector3()
  button(
    'Start',
    b => {
      if (voice) voice.stop()
      voice = voice ? undefined : sound.engine(kind)
      b.textContent = voice ? 'Stop' : 'Start'
    },
    row
  )
  slider(
    'rpm',
    0,
    v => {
      s.rpm = v
    },
    row
  )
  slider(
    'load',
    0.2,
    v => {
      s.load = v
    },
    row
  )
  slider(
    'distance',
    0,
    v => {
      s.d = v
    },
    row,
    200
  )
  slider(
    'gain',
    1,
    v => {
      s.gain = v
    },
    row,
    2
  )
  running.push(() =>
    voice?.set({ rpm: s.rpm, load: s.load, gain: s.gain, at: s.d ? at.set(s.d, 600, 0) : null })
  )
}

make('h2', 'Continuous')
const cont = make('div')
cont.className = 'mix'
slider('skid', 0, v => sound.skid(v), cont)
slider('wind', 0, v => sound.wind(v), cont)
button(
  'Siren',
  b => {
    const on = b.ariaPressed !== 'true'
    b.ariaPressed = String(on)
    sound.siren(on, distance ? spot() : null)
  },
  cont
)

make('h2', 'Ambience')
const beds = make('div')
beds.className = 'mix'
const mood: Ambience = {
  traffic: 0,
  crowd: 0,
  water: 0,
  birds: 0,
  night: 0,
  temple: 0,
  wild: 0,
  airport: 0
}
for (const k of Object.keys(mood) as (keyof Ambience)[])
  slider(
    k,
    0,
    v => {
      mood[k] = v
      sound.ambience(mood)
    },
    beds
  )

make('h2', 'Radio')
choice([
  ['Off', () => sound.radio(null)],
  ...sound.stations.map((s): [string, () => void] => [
    `${s.name}: ${s.tagline}`,
    () => sound.radio(s.id)
  ])
])
make('h2', 'Mission Music')
choice(
  ([0, 1, 2, 3] as const).map(l => [
    ['Off', 'Sneaking', 'Chase', 'Fight'][l],
    () => sound.tension(l)
  ])
)
choice([
  ['Title Theme', () => sound.titleTheme(true)],
  ['Title Off', () => sound.titleTheme(false)]
])

const g = canvas.getContext('2d') as CanvasRenderingContext2D
const bins = new Uint8Array(2048)
const wave = new Float32Array(4096)
let x = 0
let cost = 0
let top = 0
const loop = () => {
  const t = performance.now()
  sound.listener(ear, ahead)
  for (const f of running) f()
  cost += (performance.now() - t - cost) * 0.05
  if (probe) {
    probe.getByteFrequencyData(bins)
    probe.getFloatTimeDomainData(wave)
    let p = 0
    for (const v of wave) p = Math.max(p, Math.abs(v))
    top = Math.max(p, top * 0.98)
    for (let y = 0; y < 160; y++) {
      const v = bins[Math.min(2047, Math.floor(3 * 2 ** (y / 17)))]
      g.fillStyle = `hsl(${45 - v / 8} 90% ${v / 4.2}%)`
      g.fillRect(x, 159 - y, 2, 1)
    }
    x = (x + 2) % canvas.width
    stats.textContent = `Peak ${(20 * Math.log10(top + 1e-6)).toFixed(1)} dB. Main thread ${cost.toFixed(3)} ms a frame.`
  }
  requestAnimationFrame(loop)
}
loop()
