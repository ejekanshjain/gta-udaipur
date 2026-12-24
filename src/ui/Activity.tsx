/** Start and result cards for activities, and the overlay that shows while one runs. */
import {
  type CSSProperties,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useRef,
  useState
} from 'react'
import { live, type Medal } from '../game/activities/types'
import { store, useGame } from '../game/store'
import { useFrame } from './frame'
import { Icon } from './icons'
import { Cap, Keyed } from './Keys'
import { useMenu, usePad } from './nav'
import { money, PAD_KEYS } from './text'

const Cards = lazy(() => import('./CardTable'))

const METAL: Record<Medal, { name: string; face: string; edge: string; ink: string }> = {
  gold: { name: 'Gold', face: '#ffc52e', edge: '#c9820a', ink: '#7a4300' },
  silver: { name: 'Silver', face: '#dfe5f2', edge: '#8f9bbd', ink: '#46517a' },
  bronze: { name: 'Bronze', face: '#e2955a', edge: '#9c5426', ink: '#5e2b0d' }
}

/** A struck medal with the sun of Mewar on it, or an empty socket. */
export function MedalArt({ medal, className }: { medal: Medal | null; className?: string }) {
  const m = medal && METAL[medal]
  const rays = Array.from({ length: 12 }, (_, i) => (i / 12) * 360)
  return (
    <svg
      viewBox="-20 -20 40 40"
      className={className}
      role="img"
      aria-label={m ? `${m.name} medal` : 'No medal'}
    >
      <circle r="18" fill={m ? m.edge : '#0b1034'} stroke="#0b1034" strokeWidth="2.500" />
      <circle r="14.500" fill={m ? m.face : '#1c2a6e'} />
      {m && (
        <g fill={m.ink}>
          {rays.map(a => (
            <path key={a} d="M-1.500-7.600L0-12.500L1.500-7.600Z" transform={`rotate(${a})`} />
          ))}
          <circle r="6.300" />
          <path d="M-2.900-1a1 1 0 0 1 2 0zM.9-1a1 1 0 0 1 2 0z" fill={m.face} />
          <path
            d="M-3.600 1.800q3.600 2.600 7.200 0"
            fill="none"
            stroke={m.face}
            strokeWidth="1.200"
          />
        </g>
      )}
    </svg>
  )
}

function Sheet({ label, children }: { label: string; children: ReactNode }) {
  const root = useMenu<HTMLDivElement>(a => {
    if (a !== 'back') return false
    store.send({ do: 'activity', act: 'close' })
    return true
  })
  return (
    <div
      ref={root}
      role="dialog"
      aria-label={label}
      className="scroll absolute top-[1.5rem] left-[1.7rem] max-h-[calc(100vh-3rem)] w-[25rem] max-w-[92vw] animate-[slidein_.2s] bg-[rgba(11,16,52,.92)]"
      style={{ '--from': '-2rem' } as CSSProperties}
    >
      {children}
    </div>
  )
}

function StartCard() {
  const a = useGame(s => s.activity)
  const cash = useGame(s => s.money)
  const [bet, setBet] = useState(0)
  if (!a) return null
  return (
    <Sheet label={a.title}>
      <div className="px-5 pt-4 pb-5">
        <div className="flex items-center gap-3">
          <Icon name={a.kind} className="text-haldi size-[2rem] shrink-0" />
          <h2 className="font-sign min-w-0 flex-1 text-[1.7rem] leading-none text-balance">
            {a.title}
          </h2>
          {a.medal && <MedalArt medal={a.medal} className="size-[2rem] shrink-0" />}
        </div>
        <p className="mt-2.5 text-[1.12rem] leading-snug font-medium">{a.brief}</p>
        {a.medals.length > 0 && (
          <dl className="mt-3 flex gap-5">
            {a.medals.map(([m, value]) => (
              <div key={m} className="flex items-center gap-1.5">
                <dt>
                  <MedalArt medal={m} className="size-[1.5rem]" />
                </dt>
                <dd className="figures tight text-[1.2rem] font-extrabold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {a.best && (
          <p className="text-dhool mt-2 text-[1.05rem]">
            Your best{' '}
            <span className="figures tight text-haldi text-[1.2rem] font-extrabold">{a.best}</span>
          </p>
        )}
        {a.bets.length > 1 && (
          <div className="mt-3 flex items-center gap-2 text-[1.1rem]">
            <span className="text-dhool">Bet</span>
            {a.bets.map(b => (
              <button
                key={b}
                type="button"
                aria-pressed={b === bet}
                disabled={b > cash}
                onClick={() => {
                  setBet(b)
                  store.send({ do: 'sound', id: 'move' })
                }}
                className={`focusable px-2.5 py-0.5 font-extrabold ${b === bet ? 'bg-chuna text-raat' : 'bg-nila text-chuna'}`}
              >
                {b ? money(b) : 'None'}
              </button>
            ))}
          </div>
        )}
        {bet > 0 && (
          <p className="mt-1.5 text-[1.05rem]">
            {a.wins} to win {money(bet * (a.times - 1))}
          </p>
        )}
        <div className="border-nila mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-t-2 pt-3 text-[1.05rem]">
          {a.keys.map(([action, key]) => (
            <span key={action} className="whitespace-nowrap">
              <Caps keys={key} /> <span className="text-dhool ml-0.5">{action}</span>
            </span>
          ))}
        </div>
        <div className="mt-4 flex gap-3">
          <SmallButton start onClick={() => store.send({ do: 'activity', act: 'start', bet })}>
            Start
          </SmallButton>
          <SmallButton onClick={() => store.send({ do: 'activity', act: 'close' })}>
            Not Now
          </SmallButton>
        </div>
      </div>
    </Sheet>
  )
}

function SmallButton({
  start,
  onClick,
  children
}: {
  start?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      data-start={start || undefined}
      onClick={onClick}
      className="focusable bg-haldi text-raat px-4 py-1.5 text-[1.2rem] font-extrabold"
    >
      {children}
    </button>
  )
}

function ResultCard() {
  const r = useGame(s => s.result)
  if (!r) return null
  const rows = [
    ...(r.score ? [['Result', r.score]] : []),
    ...(r.best && r.best !== r.score ? [['Your best', r.best]] : []),
    ...r.lines,
    ['Earned', money(r.pay)]
  ]
  return (
    <Sheet label={`${r.title} result`}>
      <div className="px-5 pt-4 pb-5">
        <div className="flex items-center gap-3">
          <MedalArt
            medal={r.medal}
            className="size-[3.4rem] shrink-0 animate-[stamp_.4s_.15s_both]"
          />
          <div className="min-w-0">
            <h2 className="text-[1.15rem] leading-tight">{r.title}</h2>
            <p className="font-sign text-haldi text-[1.7rem] leading-none">
              {r.medal ? METAL[r.medal].name : r.failed && !r.score ? 'Called Off' : 'No Medal'}
              {r.record && ', New Best'}
            </p>
          </div>
        </div>
        {r.failed && <p className="mt-2.5 text-[1.12rem] leading-snug">{r.failed}</p>}
        <dl className="border-nila mt-3 border-t-2 pt-2 text-[1.12rem]">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-0.5">
              <dt className="text-dhool">{label}</dt>
              <dd className="figures tight text-right text-[1.2rem] font-extrabold">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3.5 flex gap-3">
          <SmallButton
            start={!!r.medal}
            onClick={() => store.send({ do: 'activity', act: 'close' })}
          >
            Continue
          </SmallButton>
          <SmallButton
            start={!r.medal}
            onClick={() => store.send({ do: 'activity', act: 'again' })}
          >
            Try Again
          </SmallButton>
        </div>
      </div>
    </Sheet>
  )
}

export function ActivityCards() {
  const screen = useGame(s => s.screen)
  return screen === 'activity' ? <StartCard /> : screen === 'result' ? <ResultCard /> : null
}

/**
 * Key caps for one action, such as "A D". "Space|RB" names the controller button where the usual one is wrong. On a
 * controller, keys that share a stick show it once.
 */
function Caps({ keys }: { keys: string }) {
  const pad = usePad()
  const list = keys.includes('Mouse') ? [keys] : keys.split(' ')
  const seen = new Set<string>()
  return list
    .map(k => k.split('|'))
    .filter(([k, button]) => {
      const name = pad ? (button ?? PAD_KEYS[k] ?? k) : k
      return !seen.has(name) && seen.add(name)
    })
    .map(([k, button]) => <Cap key={k} k={k} pad={button} />)
}

const TONE = { info: '#fff3dc', good: '#ffb91f', bad: '#ff6a55' }

/** Short painted words above the subtitles, such as a countdown or a trick. */
export function Banner() {
  const b = useGame(s => s.banner)
  const [shown, setShown] = useState(0)
  const seen = useRef(b?.id ?? 0)
  useEffect(() => {
    if (!b || b.id === seen.current) return
    seen.current = b.id
    setShown(b.id)
    const t = setTimeout(() => setShown(0), b.text.length < 3 ? 800 : 2100)
    return () => clearTimeout(t)
  }, [b])
  if (!b || shown !== b.id) return null
  return (
    <div key={b.id} role="status" className="flex animate-[appear_.12s] flex-col items-center">
      <div
        className={`inked font-sign leading-none ${b.text.length < 3 ? 'text-[2.8rem]' : 'text-[1.6rem]'}`}
        style={{ color: TONE[b.tone] }}
      >
        {b.text}
      </div>
      {b.small && <div className="inked figures mt-1 text-[1rem] font-bold">{b.small}</div>}
    </div>
  )
}

function Clock() {
  const el = useRef<HTMLSpanElement>(null)
  const last = useRef('')
  useFrame(() => {
    const t = Math.floor(live.clock * 10)
    const text = `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}`
    if (text === last.current || !el.current) return
    last.current = text
    el.current.textContent = text
  })
  return <span ref={el} className="figures tight text-[1.25rem] leading-none font-extrabold" />
}

/** A bar whose needle follows `live.meter`. `live.mark` moves a second one, such as a rival or a target. */
function Meter({ label, band }: { label: string; band?: readonly [number, number] }) {
  const needle = useRef<HTMLDivElement>(null)
  const mark = useRef<HTMLDivElement>(null)
  useFrame(() => {
    if (needle.current) needle.current.style.left = `${Math.max(0, Math.min(1, live.meter)) * 100}%`
    if (!mark.current) return
    mark.current.style.left = `${Math.max(0, Math.min(1, live.mark)) * 100}%`
    mark.current.hidden = !live.mark
  })
  return (
    <div className="w-[17rem] max-w-[60vw]">
      <div className="inked mb-1 text-center text-[1.1rem]">{label}</div>
      <div className="bg-raat relative h-[0.95rem] p-[0.15rem]" role="img" aria-label={label}>
        <div className="bg-nila relative h-full">
          {band && (
            <div
              className="absolute inset-y-0 bg-[#22d3c2]"
              style={{ left: `${band[0] * 100}%`, width: `${(band[1] - band[0]) * 100}%` }}
            />
          )}
          <div ref={mark} className="bg-rani absolute inset-y-0 w-[0.3rem] -translate-x-1/2" />
          <div
            ref={needle}
            className="bg-chuna absolute -inset-y-[0.3rem] w-[0.35rem] -translate-x-1/2 shadow-[0_0_0_0.12rem_var(--color-raat)]"
          />
        </div>
      </div>
    </div>
  )
}

/** One line in the stack at the bottom right: a small label and its value. */
function Bar({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bg-raat/70 flex h-[1.6rem] min-w-[9.5rem] items-center justify-between gap-3 px-2.5">
      <span className="text-dhool text-[0.95rem]">{label}</span>
      <span className="figures tight text-[1.1rem] leading-none font-extrabold">{children}</span>
    </div>
  )
}

/** Place, clock, and tallies of the running activity. */
export function PlayBars() {
  const play = useGame(s => (s.play?.cards ? null : s.play))
  if (!play || !(play.big || play.clock || play.rows?.length)) return null
  return (
    <div className="flex flex-col gap-[0.2rem]">
      {play.rows?.map(([label, value]) => (
        <Bar key={label} label={label}>
          <Keyed text={value} />
        </Bar>
      ))}
      {play.big && (
        <Bar label={play.big.small}>
          <span className="text-haldi text-[1.25rem]">{play.big.value}</span>
        </Bar>
      )}
      {play.clock && (
        <Bar label="Time">
          <Clock />
        </Bar>
      )}
    </div>
  )
}

/** The bar you time or watch. */
export function PlayMeter() {
  const meter = useGame(s => s.play?.meter)
  return meter ? <Meter label={meter.label} band={meter.band} /> : null
}

/** Controls of the running activity. They go once you have had time to read them. */
export function KeyHelp() {
  const keys = useGame(s => s.play?.keys)
  const id = keys?.map(k => k.join()).join() ?? ''
  const [shown, setShown] = useState('')
  useEffect(() => {
    setShown(id)
    const t = setTimeout(() => setShown(''), 10_000)
    return () => clearTimeout(t)
  }, [id])
  if (!keys || !shown || shown !== id) return null
  return (
    <div className="bg-raat/70 grid max-w-[17rem] gap-1 px-2.5 py-1.5 text-[0.95rem]">
      {keys.map(([action, key]) => (
        <span key={action} className="whitespace-nowrap">
          <Caps keys={key} /> {action}
        </span>
      ))}
    </div>
  )
}

/** The card table of teen patti. */
export function PlayTable() {
  const cards = useGame(s => s.play?.cards)
  return cards ? (
    <Suspense>
      <Cards table={cards} />
    </Suspense>
  ) : null
}
