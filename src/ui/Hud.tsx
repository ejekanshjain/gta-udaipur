/** Everything on screen during play. Fast values are written through refs, so React stays idle while you drive. */
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { BARS } from '../game/bars'
import { store, useGame } from '../game/store'
import { spec } from '../game/weapons/data'
import { fitCanvas, useFrame } from './frame'
import { HeroSwitch } from './HeroSwitch'
import { Icon, WeaponArt } from './icons'
import { Cap, Keyed } from './Keys'
import { Minimap } from './Minimap'
import { Special } from './SwitchView'
import { Bubbles, Joke, TalkMenu } from './Talk'
import { clockText, HEROES, hindi, money } from './text'
import { WeaponWheel } from './WeaponWheel'

/** A span whose text comes from the store on every frame. It touches the DOM only when the text changes. */
function Live({ read, className }: { read: () => string; className?: string }) {
  const el = useRef<HTMLSpanElement>(null)
  const last = useRef('')
  useFrame(() => {
    const t = read()
    if (t === last.current || !el.current) return
    last.current = t
    el.current.textContent = t
  })
  return <span ref={el} className={className} />
}

/** Mounts its children for a while each time `on` changes, then removes them. */
function Brief({
  on,
  seconds,
  children
}: {
  on: string | number
  seconds: number
  children: ReactNode
}) {
  const [shown, setShown] = useState<string | number>('')
  useEffect(() => {
    if (!on) return setShown('')
    setShown(on)
    const t = setTimeout(() => setShown(''), seconds * 1000)
    return () => clearTimeout(t)
  }, [on, seconds])
  if (!shown || shown !== on) return null
  return (
    <div
      key={shown}
      className="timed"
      style={
        { animation: `linger ${seconds}s both`, '--stay': `${seconds}s` } as React.CSSProperties
      }
    >
      {children}
    </div>
  )
}

function Stars() {
  const wanted = useGame(s => s.wanted)
  const evading = useGame(s => s.evading)
  if (!wanted) return null
  return (
    <div className="flex gap-[0.15rem]" role="img" aria-label={`Wanted level ${wanted} of 5`}>
      {[1, 2, 3, 4, 5].map(i => {
        const on = i <= wanted
        return (
          <svg
            key={`${i}${on}`}
            viewBox="-2 -2 28 28"
            className={`size-[2.3rem] ${on && !evading ? 'animate-[stamp_.35s]' : ''}`}
            style={
              on && evading
                ? { opacity: 0.5, animation: 'blink .9s steps(2, jump-none) infinite' }
                : undefined
            }
            aria-hidden="true"
          >
            <path
              d="M12 1.800l3 6.700 7.300.8-5.400 4.900 1.500 7.200L12 17.700l-6.400 3.700 1.500-7.200L1.700 9.300 9 8.500z"
              fill={on ? '#fff3dc' : '#0b1034'}
              fillOpacity={on ? 1 : 0.62}
              stroke="#0b1034"
              strokeWidth="4"
              paintOrder="stroke"
              strokeLinejoin="round"
            />
            {!on && (
              <path
                d="M12 5.5l2 4.5 4.9.5-3.6 3.3 1 4.8L12 16.1l-4.3 2.5 1-4.8-3.6-3.3 4.9-.5z"
                fill="none"
                stroke="#b9bfe6"
                strokeWidth="1.3"
                opacity=".7"
              />
            )}
            {on && (
              <path d="M12 7l1.600 3.500 3.800.4-2.800 2.600.8 3.700L12 15.300z" fill="#ea3a24" />
            )}
          </svg>
        )
      })}
    </div>
  )
}

function Money() {
  const target = useGame(s => s.money)
  const shown = useRef(target)
  const before = useRef(target)
  const [change, setChange] = useState(0)
  useEffect(() => {
    const d = target - before.current
    before.current = target
    if (!d) return
    setChange(d)
    const t = setTimeout(() => setChange(0), 3200)
    return () => clearTimeout(t)
  }, [target])
  return (
    <div className="relative">
      <Live
        className="inked figures tight text-haldi text-[2.50rem] leading-none font-extrabold"
        read={() => {
          const gap = store.state.money - shown.current
          shown.current = Math.abs(gap) < 1 ? store.state.money : shown.current + gap * 0.12
          return money(shown.current)
        }}
      />
      {change !== 0 && (
        <div
          key={target}
          className={`timed inked figures tight absolute top-full right-0 text-[1.60rem] leading-tight font-extrabold whitespace-nowrap ${change > 0 ? 'text-[#4be3b4]' : 'text-[#ff6a55]'}`}
          style={{ animation: 'linger 3.2s both', '--stay': '3.2s' } as React.CSSProperties}
        >
          {change > 0 ? '+' : '−'}
          {money(Math.abs(change))}
        </div>
      )}
    </div>
  )
}

function Weapon() {
  const id = useGame(s => s.weapon)
  const clip = useGame(s => s.weapons.find(w => w.id === s.weapon)?.clip ?? 0)
  const spare = useGame(s => s.weapons.find(w => w.id === s.weapon)?.spare ?? 0)
  const row = useGame(s => s.weapons.find(w => w.id === s.weapon))
  const driving = useGame(s => !!s.vehicle)
  if (id === 'fists' || (driving && !spec(id).oneHanded)) return null
  return (
    <div className="mt-[1.70rem] flex items-center gap-3">
      {spec(id).clip > 0 && (
        <div className="inked figures tight leading-none font-extrabold">
          <span className={`text-[2.20rem] ${clip === 0 ? 'text-[#ff6a55]' : ''}`}>{clip}</span>
          <span className="text-dhool ml-1.5 text-[1.40rem]">{spare}</span>
        </div>
      )}
      <WeaponArt
        key={id}
        id={id}
        fitted={row?.fitted}
        paint={row?.paint}
        className="w-[7rem] animate-[slidein_.18s]"
      />
    </div>
  )
}

function TopRight() {
  return (
    <div className="absolute top-[1.30rem] right-[1.60rem] flex flex-col items-end gap-1.5">
      <Live
        className="inked figures tight text-[1.35rem] leading-none"
        read={() => clockText(Math.floor(store.state.clock))}
      />
      <Money />
      <Weapon />
      <div className="mt-1">
        <Stars />
      </div>
    </div>
  )
}

const RAYS = 26

/** Half a sun: each lit ray is a slice of speed. */
function Speedometer() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const last = useRef('')
  const top = useRef(120)
  useFrame(() => {
    const v = store.state.vehicle
    const c = canvas.current
    if (!v || !c) return
    fitCanvas(c)
    const speed = Math.abs(v.speed)
    // The dial grows for fast vehicles, so an auto still fills it.
    top.current = Math.max(top.current, Math.ceil(speed / 60) * 60)
    const lit = (speed / top.current) * RAYS
    const key = `${lit.toFixed(1)},${c.width}`
    if (key === last.current) return
    last.current = key
    const x = c.getContext('2d') as CanvasRenderingContext2D
    const u = c.width / 13
    x.setTransform(u, 0, 0, u, c.width / 2, c.width / 2)
    x.clearRect(-7, -7, 14, 14)
    x.lineJoin = 'round'
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < RAYS; i++) {
        const a = Math.PI + ((i + 0.5) / RAYS) * Math.PI
        const half = 0.047
        const from = 4.9
        const to = i % 2 ? 5.75 : 6.15
        x.beginPath()
        x.moveTo(Math.cos(a - half) * from, Math.sin(a - half) * from)
        x.lineTo(Math.cos(a) * to, Math.sin(a) * to)
        x.lineTo(Math.cos(a + half) * from, Math.sin(a + half) * from)
        x.closePath()
        if (!pass) {
          x.strokeStyle = '#0b1034'
          x.lineWidth = 0.36
          x.stroke()
        } else {
          const t = i / RAYS
          x.fillStyle =
            i < lit ? (t > 0.82 ? '#ff2f7d' : t > 0.6 ? '#ff7a2e' : '#ffb91f') : '#39215a'
          x.fill()
        }
      }
  })
  return <canvas ref={canvas} className="absolute inset-x-0 top-0 size-[13rem]" />
}

/** On an animal: its breath, and a needle for your balance while it bucks. */
function MountGauge() {
  const wind = useGame(s => Math.round((s.vehicle?.mount?.wind ?? 1) * 40) / 40)
  const bucks = useGame(s => typeof s.vehicle?.mount?.sway === 'number')
  return (
    <>
      <div
        className="bg-raat absolute inset-x-[1.50rem] bottom-0 h-[0.60rem] p-[0.12rem]"
        role="img"
        aria-label={`Breath ${Math.round(wind * 100)}%`}
      >
        <div
          className={`h-full origin-left transition-transform ${wind < 0.2 ? 'bg-[#ff4a30]' : 'bg-haldi'}`}
          style={{ transform: `scaleX(${wind})` }}
        />
      </div>
      {bucks && <Balance />}
    </>
  )
}

/** The needle leans the way you fall. Red ends mean you are about to be thrown. */
function Balance() {
  const needle = useRef<HTMLDivElement>(null)
  useFrame(() => {
    const sway = store.state.vehicle?.mount?.sway ?? 0
    if (needle.current) needle.current.style.left = `${50 + sway * 47}%`
  })
  return (
    <div className="absolute inset-x-0 -top-[1.40rem] h-[1rem]" role="img" aria-label="Balance">
      <div className="bg-raat absolute inset-0 p-[0.16rem]">
        <div className="h-full bg-[linear-gradient(90deg,#ff4a30_0_18%,#ffb91f_18%_36%,#5fd38a_36%_64%,#ffb91f_64%_82%,#ff4a30_82%)]" />
      </div>
      <div
        ref={needle}
        className="bg-chuna absolute -inset-y-[0.30rem] left-1/2 w-[0.36rem] -translate-x-1/2 outline-2 outline-[#0b1034]"
      />
    </div>
  )
}

function Vehicle() {
  const name = useGame(s => s.vehicle?.name ?? '')
  const mounted = useGame(s => !!s.vehicle?.mount)
  const gear = useGame(s => s.vehicle?.gear ?? '')
  const damage = useGame(s => Math.round((s.vehicle?.damage ?? 0) * 20) / 20)
  if (!name) return null
  return (
    <div className="relative h-[7.40rem] w-[13rem] animate-[rise_.25s]">
      <Speedometer />
      <div className="absolute inset-x-0 bottom-[0.70rem] flex flex-col items-center">
        <Live
          className="inked figures tight text-[3.60rem] leading-[.9] font-extrabold"
          read={() => String(Math.round(Math.abs(store.state.vehicle?.speed ?? 0)))}
        />
        <div className="flex items-center gap-2">
          <span className="inked text-dhool text-[1.15rem]">km/h</span>
          {gear && (
            <span className="bg-raat text-haldi grid h-[1.50rem] min-w-[1.50rem] place-items-center px-1 text-[1.15rem] leading-none font-extrabold">
              {gear}
            </span>
          )}
          {damage > 0.04 && (
            <Icon
              name="garage"
              className={`size-[1.50rem] ${damage > 0.7 ? 'animate-[blink_.7s_infinite] text-[#ff4a30]' : damage > 0.35 ? 'text-[#ff9a3c]' : 'text-chuna'}`}
            />
          )}
        </div>
      </div>
      {mounted && <MountGauge />}
      {damage > 0.04 && (
        <div
          className="bg-raat absolute inset-x-[1.50rem] bottom-0 h-[0.50rem] p-[0.12rem]"
          role="img"
          aria-label={`Damage ${Math.round(damage * 100)}%`}
        >
          <div
            className="h-full origin-left bg-[#ff4a30] transition-transform"
            style={{ transform: `scaleX(${damage})` }}
          />
        </div>
      )}
    </div>
  )
}

function PlaceName() {
  const area = useGame(s => s.place.area)
  const street = useGame(s => s.place.street)
  const local = hindi(area)
  return (
    <>
      <Brief on={area} seconds={6}>
        <div className="flex items-baseline justify-end gap-[0.90rem]">
          {local && (
            <span className="inked lean font-sign text-rani text-[2.20rem] leading-none">
              {local}
            </span>
          )}
          <span className="inked font-sign text-[3rem] leading-none">{area}</span>
        </div>
      </Brief>
      <Brief on={street} seconds={5}>
        <div className="inked text-haldi text-right text-[1.40rem] leading-none">{street}</div>
      </Brief>
    </>
  )
}

function VehicleName() {
  const name = useGame(s => s.vehicle?.name ?? '')
  return (
    <Brief on={name} seconds={5}>
      <div className="inked font-sign text-right text-[1.90rem] leading-none">{name}</div>
    </Brief>
  )
}

function Timer() {
  const on = useGame(s => s.timer !== null)
  const hurry = useGame(s => s.timer !== null && s.timer < 15)
  if (!on) return null
  return (
    <div className="bg-raat flex items-center gap-3 py-1.5 pr-4 pl-3">
      <span className="text-dhool">Time left</span>
      <Live
        className={`figures tight text-[2rem] leading-none font-extrabold ${hurry ? 'animate-[blink_1s_infinite] text-[#ff6a55]' : ''}`}
        read={() => {
          const t = Math.max(0, store.state.timer ?? 0)
          const whole = Math.floor(t)
          return t < 15
            ? t.toFixed(1)
            : `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
        }}
      />
    </div>
  )
}

function Counter() {
  const c = useGame(s => s.counter)
  if (!c) return null
  return (
    <div className="bg-raat flex items-center gap-3 py-1.5 pr-4 pl-3">
      <span className="text-dhool">{c.label}</span>
      {c.of <= 8 ? (
        <span className="flex gap-1.5" role="img" aria-label={`${c.value} of ${c.of}`}>
          {Array.from({ length: c.of }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: these are identical pips in a fixed order.
              key={i}
              className={`size-[0.95rem] rotate-45 ${i < c.value ? 'bg-haldi' : 'bg-nila'}`}
            />
          ))}
        </span>
      ) : (
        <span className="figures tight text-[2rem] leading-none font-extrabold">
          {c.value} / {c.of}
        </span>
      )}
    </div>
  )
}

function BottomRight() {
  // The phone slides in over this corner.
  if (useGame(s => s.screen === 'phone')) return null
  return (
    <div className="absolute right-[1.60rem] bottom-[1.30rem] flex flex-col items-end gap-2.5">
      <PlaceName />
      <VehicleName />
      <Timer />
      <Counter />
      <Vehicle />
    </div>
  )
}

function BottomCentre({ film }: { film?: boolean }) {
  const subtitle = useGame(s => (s.settings.subtitles ? s.subtitle : null))
  const prompt = useGame(s => s.prompt)
  const who = subtitle?.who.toLowerCase()
  const color = who === 'veer' || who === 'meera' ? HEROES[who].color : '#5fe0d2'
  return (
    <div
      className={`absolute inset-x-0 mx-auto flex ${film ? 'bottom-[1.2rem]' : 'bottom-[4.6rem]'} w-[42rem] max-w-[46vw] flex-col items-center gap-4 text-center`}
    >
      {prompt && !film && (
        <div key={prompt} className="inked animate-[rise_.15s] text-[1.45rem]">
          <Keyed text={prompt} />
        </div>
      )}
      {subtitle && (
        <div className="inked text-[1.55rem] leading-[1.25] text-balance">
          {subtitle.who && (
            <span className="mr-2 font-extrabold" style={{ color }}>
              {subtitle.who}
              {subtitle.language && (
                <span className="text-dhool ml-2 text-[1.05rem] font-semibold">
                  {subtitle.language}
                </span>
              )}
            </span>
          )}
          {subtitle.text}
          {subtitle.en && (
            <div className="text-dhool mt-[0.15rem] text-[1.25rem] leading-[1.2]">
              {subtitle.en}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Objective() {
  const text = useGame(s => s.objective)
  if (!text) return null
  return (
    <div
      key={text}
      className="flex w-[27rem] max-w-[34vw] animate-[slidein_.3s] items-start gap-3"
      style={{ '--from': '-2rem' } as React.CSSProperties}
    >
      <span className="bg-haldi mt-[0.28rem] size-[1rem] shrink-0 rotate-45 shadow-[0_0_0_0.2rem_var(--color-raat)]" />
      <span className="inked text-[1.45rem] leading-[1.22] text-balance">
        <Keyed text={text} />
      </span>
    </div>
  )
}

const TONES = { info: '#ffb91f', good: '#22d3c2', bad: '#ff4a30' }

/** When the last notice came up, so it does not return each time the HUD does. */
const notified = { id: 0, at: 0 }

function Notice() {
  const notice = useGame(s => s.notice)
  if (notice && notice.id !== notified.id)
    Object.assign(notified, { id: notice.id, at: performance.now() })
  const [old] = useState(() => (performance.now() - notified.at > 6000 ? notified.id : 0))
  return (
    <Brief on={notice && notice.id !== old ? notice.id : 0} seconds={6}>
      {notice && (
        <div className="bg-raat w-[23rem] max-w-[34vw]" role="status">
          <div className="h-[0.40rem]" style={{ background: TONES[notice.tone] }} />
          <div className="px-4 pt-2.5 pb-3">
            <div
              className="font-sign text-[1.35rem] leading-tight"
              style={{ color: TONES[notice.tone] }}
            >
              {notice.title}
            </div>
            <div className="text-[1.15rem] leading-snug">
              <Keyed text={notice.text} />
            </div>
          </div>
        </div>
      )}
    </Brief>
  )
}

function Fps() {
  const on = useGame(s => s.settings.showFps)
  if (!on) return null
  return (
    <Live
      className="inked figures tight text-[1.10rem] leading-none"
      read={() => `${Math.round(store.state.fps)} fps`}
    />
  )
}

function TopLeft() {
  return (
    <div
      className="absolute top-[1.50rem] left-[1.70rem] flex flex-col items-start gap-4"
      style={{ '--from': '-1.5rem' } as React.CSSProperties}
    >
      <Fps />
      <Objective />
      <Notice />
    </div>
  )
}

function Radio() {
  const station = useGame(s => s.vehicle?.station ?? '')
  const line = useGame(s => (s.settings.subtitles ? s.radio : null))
  const busy = useGame(s => !!s.play)
  return (
    <div
      className={`absolute inset-x-0 flex justify-center ${busy ? 'top-[6.2rem]' : 'top-[1.60rem]'}`}
      style={{ '--from': '0' } as React.CSSProperties}
    >
      <Brief on={station} seconds={3.5}>
        <div className="inked flex items-center gap-2.5 text-[1.70rem] leading-none">
          <Icon name="radio" className="text-haldi size-[2rem] overflow-visible" />
          <span className="font-sign">{station}</span>
        </div>
      </Brief>
      {line && (
        <div className="inked absolute top-[2.6rem] w-[36rem] max-w-[44vw] animate-[rise_.2s] text-center">
          <div className="text-[1.2rem] leading-snug text-balance">
            <span className="text-haldi mr-2 font-extrabold">{line.who}</span>
            {line.text}
          </div>
          {line.en && (
            <div className="text-dhool text-[1.1rem] leading-snug text-balance">{line.en}</div>
          )}
        </div>
      )}
    </div>
  )
}

/** Aim marks that open as shots stray: four ticks for most guns and a ring for shotguns. */
function Crosshair() {
  const id = useGame(s => s.weapon)
  const aiming = useGame(s => s.aiming)
  const hit = useGame(s => s.hit)
  const scope = useGame(s => s.scope)
  const marks = useRef<SVGGElement>(null)
  const gap = useRef(12)
  const { class: kind } = spec(id)
  useFrame(() => {
    if (!marks.current) return
    // One unit is about 1.6 pixels at 900 lines, and a radian covers more of the screen when zoomed in.
    const want = Math.min(34, 6 + store.state.spread * 620)
    gap.current += (want - gap.current) * 0.35
    marks.current.style.setProperty('--gap', `${gap.current.toFixed(1)}px`)
  })
  if (kind === 'melee' || scope) return hit && kind === 'melee' ? <HitMark hit={hit} /> : null
  const ring = kind === 'shotgun'
  const tick = (turn: number) => (
    <path
      key={turn}
      d="M0 0v-8"
      style={{ transform: `rotate(${turn}deg) translateY(calc(var(--gap) * -1))` }}
    />
  )
  const shape = ring ? (
    <circle style={{ r: 'var(--gap)' } as React.CSSProperties} strokeDasharray="26 16.4" />
  ) : (
    [0, 90, 180, 270].map(tick)
  )
  return (
    <>
      <svg
        viewBox="-40 -40 80 80"
        className="absolute top-1/2 left-1/2 size-[5rem] -translate-1/2 overflow-visible"
        fill="none"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <g ref={marks} opacity={aiming ? 1 : 0}>
          <g stroke="#0b1034" strokeWidth="6" opacity=".75">
            {shape}
          </g>
          <g stroke="#fff3dc" strokeWidth="2.600">
            {shape}
          </g>
        </g>
        <circle
          r="2.600"
          fill="#fff3dc"
          stroke="#0b1034"
          strokeWidth="2"
          opacity={aiming ? 1 : 0.7}
        />
      </svg>
      {hit && <HitMark hit={hit} />}
    </>
  )
}

/** A small cross that flashes when you hit someone, red when they go down. */
function HitMark({ hit }: { hit: { id: number; kill: boolean } }) {
  return (
    <svg
      viewBox="-40 -40 80 80"
      className="absolute top-1/2 left-1/2 size-[5rem] -translate-1/2 overflow-visible"
      fill="none"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path
        key={hit.id}
        d="M-17-17l7 7M17-17l-7 7M-17 17l7-7M17 17l-7-7"
        stroke={hit.kill ? '#ff4a30' : '#fff'}
        strokeWidth={hit.kill ? 5 : 3.4}
        className="timed animate-[burst_.28s_both]"
        style={{ '--stay': '.28s' } as React.CSSProperties}
      />
    </svg>
  )
}

/** The view through a hunting scope: a dark tube, fine cross hairs, and marks for drop. */
function Scope() {
  const on = useGame(s => s.scope)
  if (!on) return null
  return (
    <div
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(circle at center, transparent 0 40vh, rgb(2 3 8 / .55) 41.500vh, #020308 44vh)'
      }}
    >
      <svg viewBox="-50 -50 100 100" className="absolute inset-0 size-full" aria-hidden="true">
        <g stroke="#0a0a0c" fill="none">
          <path d="M-41 0H-12M12 0H41M0 41V12M0-41V-12" strokeWidth=".9" />
          <path d="M-12 0H12M0-12V12" strokeWidth=".16" />
          <path d="M-2 4H2M-1.500 7H1.500M-1 10H1" strokeWidth=".18" />
        </g>
        <circle r=".28" fill="#e02020" />
      </svg>
    </div>
  )
}

const ARCS = 5

/** Red arcs that point at whoever hit you. They keep pointing as you turn. */
function Hurt() {
  const arcs = useRef<(SVGPathElement | null)[]>([])
  const flash = useRef<HTMLDivElement>(null)
  const mem = useRef({
    id: store.state.hurt?.id ?? 0,
    next: 0,
    hits: Array.from({ length: ARCS }, () => ({ angle: 0, life: 0 }))
  })
  useFrame(dt => {
    const m = mem.current
    const { hurt, view } = store.state
    if (hurt && hurt.id !== m.id) {
      m.id = hurt.id
      m.hits[m.next] = { angle: hurt.angle, life: 1 }
      m.next = (m.next + 1) % ARCS
    }
    let most = 0
    for (let i = 0; i < ARCS; i++) {
      const h = m.hits[i]
      const el = arcs.current[i]
      if (!el || h.life <= 0) continue
      h.life -= dt / 1.5
      most = Math.max(most, h.life)
      el.style.opacity = String(Math.max(0, Math.min(1, h.life * 1.8)))
      el.style.transform = `rotate(${h.angle - view}rad)`
    }
    if (flash.current) {
      const o = Math.max(0, most - 0.55).toFixed(2)
      if (flash.current.style.opacity !== o) flash.current.style.opacity = o
    }
  })
  const low = useGame(s => s.health < 0.25)
  const edge = 'radial-gradient(ellipse at center, transparent 52%, rgba(206,20,30,.78) 118%)'
  return (
    <>
      <div ref={flash} className="absolute inset-0 opacity-0" style={{ background: edge }} />
      {low && (
        <div
          className="absolute inset-0 animate-[blink_1.500s_ease-in-out_infinite]"
          style={{ background: edge }}
        />
      )}
      <svg
        viewBox="-200 -200 400 400"
        className="absolute top-1/2 left-1/2 size-[31rem] -translate-1/2"
        aria-hidden="true"
      >
        {mem.current.hits.map((_, i) => (
          <path
            // biome-ignore lint/suspicious/noArrayIndexKey: this is a fixed pool of arcs.
            key={i}
            ref={el => {
              arcs.current[i] = el
            }}
            d="M-62-172A183 183 0 0 1 62-172L38-158Q0-168-38-158ZM0-197L15-183Q0-186-15-183Z"
            fill="#ff3324"
            stroke="#0b1034"
            strokeWidth="2.500"
            opacity="0"
          />
        ))}
      </svg>
    </>
  )
}

/** One bar whose colour drops at once while a pale trail catches up, so you see how much each hit cost. */
function trail(m: { value: number; lag: number; hold: number }, value: number, dt: number) {
  if (value < m.value - 0.001) m.hold = 0.45
  m.value = value
  m.hold = Math.max(0, m.hold - dt)
  if (value >= m.lag) m.lag = value
  else if (!m.hold) m.lag = Math.max(value, m.lag - dt * 0.55)
  return m.lag
}

const LOW = 0.3

/** Your health and armour, always on screen under the minimap. */
function Vitals() {
  const box = useRef<HTMLDivElement>(null)
  const health = useRef<HTMLDivElement>(null)
  const lost = useRef<HTMLDivElement>(null)
  const armour = useRef<HTMLDivElement>(null)
  const mem = useRef({ value: 1, lag: 1, hold: 0, armour: -1, key: '' })
  const armoured = useGame(s => s.armour > 0.004)
  const low = useGame(s => s.health < LOW)
  useFrame(dt => {
    const s = store.state
    const m = mem.current
    const lag = trail(m, Math.max(0, Math.min(1, s.health)), dt)
    const key = `${m.value.toFixed(3)} ${lag.toFixed(3)} ${s.armour.toFixed(3)}`
    if (key === m.key || !health.current || !lost.current) return
    m.key = key
    health.current.style.transform = `scaleX(${m.value})`
    lost.current.style.transform = `scaleX(${lag})`
    if (armour.current) armour.current.style.transform = `scaleX(${Math.min(1, s.armour)})`
  })
  return (
    <div
      ref={box}
      className="absolute bottom-[1.05rem] left-[1.3rem] flex w-[14.8rem] flex-col gap-[0.28rem]"
      role="img"
      aria-label="Health and armour"
    >
      {armoured && (
        <div className="bg-raat h-[0.85rem] -skew-x-[18deg] p-[0.16rem]">
          <div ref={armour} className="h-full origin-left bg-[#35b8ff]" />
        </div>
      )}
      <div className="flex items-center">
        <div
          className={`relative h-[1.75rem] flex-1 -skew-x-[18deg] p-[0.22rem] ${low ? 'animate-[throb_.8s_ease-in-out_infinite]' : ''} bg-raat`}
        >
          <div className="relative h-full overflow-hidden bg-[#4a1430]">
            <div ref={lost} className="absolute inset-0 origin-left bg-[#ffe0a8]" />
            <div
              ref={health}
              className={`absolute inset-0 origin-left ${low ? 'bg-[#ff3b2a]' : 'bg-[#4fd15c]'}`}
            />
            <div className="absolute inset-x-0 top-0 h-[34%] bg-white/25" />
            {[25, 50, 75].map(p => (
              <div
                key={p}
                className="bg-raat/55 absolute inset-y-0 w-[0.12rem]"
                style={{ left: `${p}%` }}
              />
            ))}
          </div>
          <div className="absolute inset-0 flex skew-x-[18deg] items-center gap-1 pl-[0.55rem]">
            <Icon name="friend" className="inked size-[1.1rem] overflow-visible" />
            <Live
              className="inked figures tight text-[1.25rem] leading-none font-extrabold"
              read={() => String(Math.max(0, Math.ceil(store.state.health * 100)))}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

/** Small bars over whoever you fight. The game places them, and this only moves the elements. */
function FoeBars() {
  const els = useRef<(HTMLDivElement | null)[]>([])
  const mem = useRef(BARS.map(() => ({ value: 1, lag: 1, hold: 0, on: null as object | null })))
  useFrame(dt => {
    for (let i = 0; i < BARS.length; i++) {
      const b = BARS[i]
      const el = els.current[i]
      const m = mem.current[i]
      if (!el) continue
      if (!b.on || b.alpha < 0.01) {
        if (m.on) el.style.opacity = '0'
        m.on = null
        continue
      }
      if (m.on !== b.on) {
        m.on = b.on
        m.lag = m.value = b.value
      }
      const lag = trail(m, b.value, dt)
      const size = Math.max(0.6, Math.min(1, 11 / b.far))
      el.style.opacity = b.alpha.toFixed(2)
      el.style.transform = `translate(${(b.x * innerWidth).toFixed(1)}px, ${(b.y * innerHeight).toFixed(1)}px) translate(-50%, -100%) scale(${size.toFixed(2)})`
      const [late, now] = el.children as unknown as HTMLElement[]
      late.style.transform = `scaleX(${lag.toFixed(3)})`
      now.style.transform = `scaleX(${m.value.toFixed(3)})`
      now.style.background = m.value < LOW ? '#ff3b2a' : '#ffb91f'
    }
  })
  return BARS.map((_, i) => (
    <div
      // biome-ignore lint/suspicious/noArrayIndexKey: this is a fixed pool of bars.
      key={i}
      ref={el => {
        els.current[i] = el
      }}
      className="absolute top-0 left-0 h-[0.75rem] w-[6.4rem] overflow-hidden border-[0.16rem] border-[#0b1034] bg-[#4a1430] opacity-0 will-change-transform"
    >
      <div className="absolute inset-0 origin-left bg-[#ffe9cf]" />
      <div className="absolute inset-0 origin-left" />
    </div>
  ))
}

/** Two answers to a story question, side by side. */
function Choice() {
  const c = useGame(s => s.choice)
  if (!c) return null
  return (
    <div
      role="dialog"
      aria-label={c.text}
      className="pointer-events-auto absolute inset-x-0 bottom-[14vh] flex animate-[rise_.25s] flex-col items-center gap-5"
    >
      <div className="inked font-sign text-haldi text-[2.4rem] leading-tight">{c.text}</div>
      <div className="flex gap-6">
        {c.options.map((o, i) => (
          <button
            key={o}
            type="button"
            onClick={() => store.send({ do: 'answer', pick: i as 0 | 1 })}
            className="bg-raat hover:bg-rani border-haldi flex min-w-[18rem] items-center gap-3 border-l-[0.45rem] px-5 py-3 text-left text-[1.45rem]"
          >
            <Cap k={i ? 'F' : 'E'} />
            {o}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Hud() {
  // During a conversation only the subtitles stay.
  if (useGame(s => s.cinema))
    return (
      <div className="pointer-events-none absolute inset-0 z-10">
        <BottomCentre film />
        <div className="absolute right-[2rem] bottom-[1.6rem] text-[1.15rem]">
          <Cap k="Space" /> Skip
        </div>
        <Choice />
      </div>
    )
  return (
    <div className="pointer-events-none absolute inset-0">
      <Hurt />
      <FoeBars />
      <Scope />
      <Crosshair />
      <TopLeft />
      <Radio />
      <TopRight />
      <Minimap />
      <Vitals />
      <Bubbles />
      <Joke />
      <div className="absolute bottom-[2.2rem] left-[21rem]">
        <Special />
      </div>
      <BottomCentre />
      <BottomRight />
      <TalkMenu />
      <WeaponWheel />
      <HeroSwitch />
    </div>
  )
}
