/** Full-width painted banners for the big moments: missions, death, and arrest. */
import { useEffect, useRef, useState } from 'react'
import { store, useGame } from '../game/store'
import { useFrame } from './frame'
import { Goals, Medal, medalName } from './Medal'
import { useMenu } from './nav'
import { BigButton } from './Pause'
import { money } from './text'

type End = 'passed' | 'failed' | 'wasted' | 'busted'

const LOOK: Record<
  End,
  { hindi: string; english: string; band: string; title: string; under: string; wash: string }
> = {
  passed: {
    hindi: 'काम हो गया',
    english: 'Mission Passed',
    band: '#ffb91f',
    title: '#d3261a',
    under: '#0b1034',
    wash: 'rgba(11,16,52,.62)'
  },
  failed: {
    hindi: 'काम बिगड़ गया',
    english: 'Mission Failed',
    band: '#d3261a',
    title: '#ffd23f',
    under: '#fff3dc',
    wash: 'rgba(30,6,24,.72)'
  },
  wasted: {
    hindi: 'काम तमाम',
    english: 'Wasted',
    band: '#0b1034',
    title: '#ff3b2f',
    under: '#fff3dc',
    wash: 'rgba(60,4,20,.66)'
  },
  busted: {
    hindi: 'धर लिए गए',
    english: 'Busted',
    band: '#26388c',
    title: '#fff3dc',
    under: '#ffb91f',
    wash: 'rgba(8,16,70,.72)'
  }
}

/** Counts the reward up once the banner has unrolled. */
function Reward({ amount }: { amount: number }) {
  const el = useRef<HTMLSpanElement>(null)
  const t = useRef(-0.7)
  useFrame(dt => {
    if (t.current >= 1 || !el.current) return
    t.current = Math.min(1, t.current + dt / 1.1)
    const k = Math.max(0, t.current)
    el.current.textContent = `+${money(amount * (1 - (1 - k) ** 3))}`
  })
  return (
    <span
      ref={el}
      className="inked figures tight text-haldi short:text-[2.8rem] text-[4rem] leading-none font-extrabold"
    >
      +{money(0)}
    </span>
  )
}

function Banner({ look }: { look: (typeof LOOK)[End] }) {
  return (
    <div className="-mx-[4rem] w-[calc(100%+8rem)] -rotate-2 animate-[unroll_.42s_cubic-bezier(.2,.8,.2,1)_both]">
      <div className="leheriya h-[1.5rem]" />
      <div className="bg-raat h-[0.4rem]" />
      <div
        className="short:h-[9.5rem] relative grid h-[15.5rem] place-content-center"
        style={{ background: look.band }}
      >
        <div className="flex animate-[stamp_.34s_.26s_both] flex-col items-center">
          <span
            className="lean font-sign short:text-[5.6rem] text-[9.4rem] leading-[1.02] whitespace-nowrap"
            style={{ color: look.title }}
          >
            {look.hindi}
          </span>
          <span
            className="font-sign short:text-[2.4rem] text-[3.5rem] leading-[1.05] whitespace-nowrap"
            style={{ color: look.under }}
          >
            {look.english}
          </span>
        </div>
      </div>
      <div className="bg-raat h-[0.4rem]" />
      <div className="leheriya h-[1.5rem]" />
    </div>
  )
}

function EndCard({ end }: { end: End }) {
  const mission = useGame(s => s.mission)
  const look = LOOK[end]
  const send = (d: 'continue' | 'retry') => store.send({ do: d })
  const root = useMenu<HTMLDivElement>(a => {
    if (a !== 'back') return false
    send('continue')
    return true
  })
  const mine = end === 'passed' || end === 'failed'
  const again = end === 'failed' || (!mine && !!mission)
  return (
    <div
      ref={root}
      role="dialog"
      aria-label={look.english}
      className="absolute inset-0 flex animate-[appear_.3s] flex-col justify-center overflow-hidden"
      style={{ background: look.wash }}
    >
      <Banner look={look} />
      <div className="short:mt-[1.2rem] mt-[2.4rem] flex animate-[rise_.4s_.7s_both] flex-col items-center text-center">
        {mission && (
          <>
            <div className="inked font-sign text-[2.4rem] leading-tight">{mission.title}</div>
            {mission.result && (
              <div className="inked mt-1 max-w-[44rem] text-[1.45rem] leading-snug">
                {mission.result}
              </div>
            )}
          </>
        )}
        {end === 'passed' && !!mission?.reward && (
          <div className="short:mt-0 mt-3">
            <Reward amount={mission.reward} />
          </div>
        )}
        {end === 'passed' && mission?.stats && (
          <dl className="bg-raat short:mt-2 short:py-1.5 mt-4 flex gap-[2.6rem] px-[2rem] py-3">
            {mission.stats.map(([label, value]) => (
              <div key={label}>
                <dt className="text-dhool text-[1.1rem]">{label}</dt>
                <dd className="figures tight text-[1.8rem] leading-tight font-extrabold">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {end === 'passed' && !!mission?.goals?.length && (
          <div className="bg-raat short:mt-2 short:py-1.5 mt-3 flex animate-[rise_.4s_1.500s_both] items-center gap-6 px-[2rem] py-3">
            <div className="text-center">
              <Medal
                met={mission.goals.filter(g => g.met).length}
                className="short:size-[3.6rem] size-[5.4rem] animate-[stamp_.4s_1.900s_both]"
              />
              <div className="text-[1.1rem]">
                {medalName(mission.goals.filter(g => g.met).length)}
              </div>
            </div>
            <Goals goals={mission.goals} />
          </div>
        )}
        {end === 'wasted' && (
          <p className="inked text-[1.45rem]">
            You wake up at the hospital. The bill finds you first.
          </p>
        )}
        {end === 'busted' && (
          <p className="inked text-[1.45rem]">
            The police keep your weapons and send you home with a lecture.
          </p>
        )}
        <div className="short:mt-3 mt-6 flex gap-4">
          {again && (
            <BigButton start onClick={() => send('retry')}>
              {mission?.checkpoint ? 'Retry From Checkpoint' : 'Try Again'}
            </BigButton>
          )}
          {again && mission?.checkpoint && (
            <BigButton onClick={() => store.send({ do: 'retry', fresh: true })}>
              Restart Mission
            </BigButton>
          )}
          <BigButton start={!again} onClick={() => send('continue')}>
            {again ? 'Give Up' : 'Continue'}
          </BigButton>
        </div>
      </div>
    </div>
  )
}

/** Announces a mission as it begins, then gets out of the way. */
export function MissionTitle() {
  const title = useGame(s =>
    s.screen === 'play' && s.mission && !s.mission.result ? s.mission.title : ''
  )
  const [shown, setShown] = useState('')
  useEffect(() => {
    setShown(title)
    if (!title) return
    const t = setTimeout(() => setShown(''), 4600)
    return () => clearTimeout(t)
  }, [title])
  if (!shown) return null
  return (
    <div
      key={shown}
      className="timed pointer-events-none absolute right-[4rem] bottom-[24%] flex flex-col items-end"
      style={
        { animation: 'linger 4.6s both', '--stay': '4.6s', '--from': '0' } as React.CSSProperties
      }
    >
      <div className="inked font-sign text-haldi max-w-[46rem] -rotate-2 animate-[stamp_.36s_.1s_both] text-right text-[4.6rem] leading-none text-balance">
        {shown}
      </div>
      <div className="leheriya mt-3 h-[1rem] w-[34rem] -rotate-2 animate-[unroll_.5s_.35s_both] shadow-[0_0_0_0.25rem_var(--color-raat)]" />
    </div>
  )
}

export function Cards() {
  const screen = useGame(s => s.screen)
  if (screen !== 'passed' && screen !== 'failed' && screen !== 'wasted' && screen !== 'busted')
    return null
  return <EndCard key={screen} end={screen} />
}
