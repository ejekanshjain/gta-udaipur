/** Start and result cards for activities, and the overlay that shows while one runs. */
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react'
import { live, type Medal } from '../game/activities/types'
import { store, useGame } from '../game/store'
import { useFrame } from './frame'
import { Icon } from './icons'
import { Cap, Keyed } from './Keys'
import { useMenu, usePad } from './nav'
import { BigButton } from './Pause'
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
      className="absolute inset-0 grid animate-[appear_.2s] place-items-center bg-[rgba(11,16,52,.6)]"
    >
      <div className="board w-[62rem] max-w-[92vw] animate-[rise_.25s_both]">{children}</div>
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
      <div className="px-[2.6rem] pt-[2rem] pb-[2.2rem]">
        <div className="flex items-start gap-5">
          <Icon name={a.kind} className="text-haldi mt-1 size-[4.2rem] shrink-0" />
          <div className="min-w-0 flex-1">
            <h2 className="font-sign text-[3.4rem] leading-none text-balance">{a.title}</h2>
            <p className="lean font-sign text-rani mt-2 text-[1.9rem] leading-none">{a.hindi}</p>
          </div>
          {a.medal && <MedalArt medal={a.medal} className="size-[5rem] shrink-0" />}
        </div>
        <p className="short:mt-3 mt-5 max-w-[48rem] text-[1.45rem] leading-snug font-medium">
          {a.brief}
        </p>
        <div className="short:mt-3 mt-6 flex gap-[3rem]">
          {a.medals.length > 0 && (
            <dl className="flex gap-7">
              {a.medals.map(([m, value]) => (
                <div key={m} className="flex items-center gap-2.5">
                  <MedalArt medal={m} className="size-[2.9rem]" />
                  <div>
                    <dt className="text-dhool text-[1.05rem] leading-tight">{METAL[m].name}</dt>
                    <dd className="figures tight text-[1.6rem] leading-tight font-extrabold">
                      {value}
                    </dd>
                  </div>
                </div>
              ))}
            </dl>
          )}
          {a.best && (
            <div className="border-nila border-l-2 pl-[2.4rem]">
              <div className="text-dhool text-[1.05rem] leading-tight">Your best</div>
              <div className="figures tight text-haldi text-[1.6rem] leading-tight font-extrabold">
                {a.best}
              </div>
            </div>
          )}
        </div>
        {a.bets.length > 1 && (
          <div className="short:mt-3 mt-6 flex items-center gap-3">
            <span className="text-dhool mr-1 text-[1.25rem]">Bet on yourself</span>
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
                className={`focusable px-4 py-1 text-[1.3rem] font-extrabold ${b === bet ? 'bg-chuna text-raat' : 'bg-raat text-chuna'}`}
              >
                {b ? money(b) : 'No Bet'}
              </button>
            ))}
            {bet > 0 && <span className="text-[1.2rem]">Win {money(bet * 3)}</span>}
          </div>
        )}
        <div className="border-nila short:mt-3 mt-6 flex flex-wrap gap-x-7 gap-y-2 border-t-2 pt-4 text-[1.2rem]">
          {a.keys.map(([action, key]) => (
            <span key={action} className="whitespace-nowrap">
              <Caps keys={key} /> <span className="text-dhool ml-1">{action}</span>
            </span>
          ))}
        </div>
        <div className="short:mt-3 mt-6 flex gap-4">
          <BigButton start onClick={() => store.send({ do: 'activity', act: 'start', bet })}>
            Start
          </BigButton>
          <BigButton onClick={() => store.send({ do: 'activity', act: 'close' })}>
            Not Now
          </BigButton>
        </div>
      </div>
    </Sheet>
  )
}

function ResultCard() {
  const r = useGame(s => s.result)
  if (!r) return null
  return (
    <Sheet label={`${r.title} result`}>
      <div className="leheriya m-[0.46rem] h-[1rem]" />
      <div className="flex flex-col items-center px-[2.6rem] pt-[1.4rem] pb-[2.2rem] text-center">
        <h2 className="font-sign text-[2.4rem] leading-none">{r.title}</h2>
        <MedalArt
          medal={r.medal}
          className="short:size-[7rem] mt-4 size-[11rem] animate-[stamp_.4s_.25s_both]"
        />
        <p className="font-sign text-haldi mt-3 text-[2.8rem] leading-none">
          {r.medal ? METAL[r.medal].name : r.failed && !r.score ? 'Called Off' : 'No Medal'}
        </p>
        {r.failed && <p className="mt-3 max-w-[38rem] text-[1.4rem]">{r.failed}</p>}
        <dl className="bg-raat short:mt-3 mt-5 flex flex-wrap justify-center gap-x-[2.8rem] gap-y-2 px-[2rem] py-3">
          {[
            ...(r.score ? [['Result', r.score]] : []),
            ...(r.best ? [[r.record ? 'New best' : 'Your best', r.best]] : []),
            ...r.lines,
            ['Earned', money(r.pay)]
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-dhool text-[1.05rem]">{label}</dt>
              <dd
                className={`figures tight text-[1.7rem] leading-tight font-extrabold ${label === 'New best' ? 'text-[#4be3b4]' : ''}`}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="short:mt-3 mt-6 flex gap-4">
          <BigButton start={!!r.medal} onClick={() => store.send({ do: 'activity', act: 'close' })}>
            Continue
          </BigButton>
          <BigButton start={!r.medal} onClick={() => store.send({ do: 'activity', act: 'again' })}>
            Try Again
          </BigButton>
        </div>
      </div>
    </Sheet>
  )
}

export function ActivityCards() {
  const screen = useGame(s => s.screen)
  return screen === 'activity' ? <StartCard /> : screen === 'result' ? <ResultCard /> : null
}

/** Key caps for one action, such as "A D". On a controller, keys that share a stick show it once. */
function Caps({ keys }: { keys: string }) {
  const pad = usePad()
  const list = keys.includes('Mouse') ? [keys] : keys.split(' ')
  const seen = new Set<string>()
  return list
    .filter(k => {
      const name = pad ? (PAD_KEYS[k] ?? k) : k
      return !seen.has(name) && seen.add(name)
    })
    .map(k => <Cap key={k} k={k} />)
}

const TONE = { info: '#fff3dc', good: '#ffb91f', bad: '#ff6a55' }

/** Large painted words, such as a countdown or a trick. */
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
    <div
      key={b.id}
      role="status"
      className="pointer-events-none absolute inset-x-0 top-[23%] flex flex-col items-center"
    >
      <div
        className={`inked font-sign -rotate-2 animate-[stamp_.24s_both] leading-none ${b.text.length < 3 ? 'text-[9rem]' : 'text-[4.4rem]'}`}
        style={{ color: TONE[b.tone] }}
      >
        {b.text}
      </div>
      {b.small && <div className="inked figures mt-2 text-[1.7rem] font-extrabold">{b.small}</div>}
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
  return <span ref={el} className="figures tight text-[2.4rem] leading-none font-extrabold" />
}

/** A bar whose needle follows `live.meter`. `live.mark` moves a second one, such as a rival or a target. */
function Meter({ label, band }: { label: string; band?: readonly [number, number] }) {
  const needle = useRef<HTMLDivElement>(null)
  const mark = useRef<HTMLDivElement>(null)
  useFrame(() => {
    if (needle.current) needle.current.style.left = `${Math.max(0, Math.min(1, live.meter)) * 100}%`
    if (mark.current) mark.current.style.left = `${Math.max(0, Math.min(1, live.mark)) * 100}%`
  })
  return (
    <div className="w-[26rem] max-w-[60vw]">
      <div className="inked mb-1 text-center text-[1.25rem]">{label}</div>
      <div className="bg-raat relative h-[1.5rem] p-[0.2rem]" role="img" aria-label={label}>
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
            className="bg-chuna absolute -inset-y-[0.5rem] w-[0.5rem] -translate-x-1/2 shadow-[0_0_0_0.16rem_var(--color-raat)]"
          />
        </div>
      </div>
    </div>
  )
}

/** Place, clock, and tallies of the running activity, plus its control hints. */
export function PlayOverlay() {
  const play = useGame(s => s.play)
  const hidden = useGame(s => s.cinema)
  if (!play || hidden) return null
  if (play.cards)
    return (
      <Suspense>
        <Cards table={play.cards} />
      </Suspense>
    )
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute top-[1.4rem] left-1/2 flex -translate-x-1/2 items-stretch gap-[0.35rem]">
        {play.big && (
          <div className="bg-haldi text-raat flex items-baseline gap-2 px-4 py-1.5">
            <span className="font-sign text-[2.6rem] leading-none">{play.big.value}</span>
            <span className="text-[1.2rem] font-extrabold">{play.big.small}</span>
          </div>
        )}
        {play.clock && (
          <div className="bg-raat grid place-items-center px-4">
            <Clock />
          </div>
        )}
        {play.rows?.map(([label, value]) => (
          <div key={label} className="bg-raat px-4 py-1.5 text-center">
            <div className="text-dhool text-[1rem] leading-tight">{label}</div>
            <div className="figures tight text-[1.45rem] leading-tight font-extrabold">
              <Keyed text={value} />
            </div>
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-[2rem] flex flex-col items-center gap-3">
        {play.meter && <Meter label={play.meter.label} band={play.meter.band} />}
        {play.keys && (
          <div className="inked flex flex-wrap justify-center gap-x-6 text-[1.2rem]">
            {play.keys.map(([action, key]) => (
              <span key={action} className="whitespace-nowrap">
                <Caps keys={key} /> {action}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
