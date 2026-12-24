/** The pause menu: one painted sheet with a tab for each page. */
import { useState } from 'react'
import { type MissionInfo, store, useGame } from '../game/store'
import { Activities } from './Activities'
import { Cheats } from './Cheats'
import { ContactActions, Friendship } from './ContactActions'
import { Icon } from './icons'
import { Cap, PadCap } from './Keys'
import { MapHints, MapView, setWaypoint } from './MapView'
import { Goals, Medal } from './Medal'
import { sound, useMenu, usePadBrand } from './nav'
import { FACES, faceOf, Portrait } from './Portrait'
import { Settings } from './Settings'
import { Frieze } from './Skyline'
import { CONTROLS, clockText, HEROES, hindi, money } from './text'

const TABS = [
  'Map',
  'Missions',
  'Activities',
  'Contacts',
  'Stats',
  'Cheats',
  'Settings',
  'Controls',
  'Quit'
] as const
type Tab = (typeof TABS)[number]

const STATUS: Record<MissionInfo['status'], string> = {
  open: 'Ready to start',
  active: 'In progress',
  done: 'Complete',
  locked: 'Locked'
}

export function BigButton({
  children,
  onClick,
  start
}: {
  children: string
  onClick: () => void
  start?: boolean
}) {
  return (
    <button
      type="button"
      data-start={start ? '' : undefined}
      onClick={() => {
        sound('ok')
        onClick()
      }}
      className="focusable bg-haldi text-raat focus:bg-rani focus:text-chuna px-6 py-2 text-[1.4rem] font-extrabold"
    >
      {children}
    </button>
  )
}

function Missions() {
  const missions = useGame(s => s.missions)
  const [id, setId] = useState(
    () => (missions.find(m => m.status === 'active') ?? missions.find(m => m.status === 'open'))?.id
  )
  const m = missions.find(x => x.id === id) ?? missions[0]
  if (!m)
    return (
      <p className="max-w-[34rem] text-[1.4rem]">
        No missions yet. Walk to a mission marker on the map to meet someone with a problem.
      </p>
    )
  const done = missions.filter(x => x.status === 'done').length
  const busy = missions.some(x => x.status === 'active')
  return (
    <div className="flex h-full gap-[3.5rem]">
      <div className="flex w-[27rem] shrink-0 flex-col max-[950px]:w-[22rem]">
        <div className="figures text-dhool mb-2 text-[1.15rem]">
          {done} of {missions.length} complete
        </div>
        <div className="scroll min-h-0 flex-1">
          {missions.map(x => (
            <button
              key={x.id}
              type="button"
              aria-current={x.id === m.id}
              data-start={x.id === m.id ? '' : undefined}
              onFocus={() => setId(x.id)}
              onClick={() => setId(x.id)}
              className={`ribbon flex w-full items-center gap-3 py-2 pr-6 pl-4 text-left text-[1.35rem] ${x.status === 'locked' ? 'text-dhool' : ''}`}
            >
              <Icon
                name={
                  x.status === 'done'
                    ? 'check'
                    : x.status === 'locked'
                      ? 'lock'
                      : x.status === 'active'
                        ? 'play'
                        : 'mission'
                }
                className={`size-[1.4rem] shrink-0 ${x.status === 'done' ? 'text-[#4be3b4]' : x.status === 'locked' ? '' : 'text-haldi'}`}
              />
              <span className="min-w-0 flex-1 truncate">
                {x.status === 'locked' ? 'Unknown' : x.title}
              </span>
              {x.status === 'done' && (
                <Medal met={x.goals.filter(g => g.met).length} className="size-[1.8rem] shrink-0" />
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="scroll min-w-0 flex-1">
        <div className="flex items-start gap-8">
          <div className="min-w-0 flex-1">
            <h3 className="font-sign text-[3.2rem] leading-[1.02] text-balance">
              {m.status === 'locked' ? 'Not Yet Unlocked' : m.title}
            </h3>
            <p className="text-haldi mt-2 text-[1.3rem]">
              {STATUS[m.status]}
              {m.hero && m.status !== 'locked' && `, playable as ${HEROES[m.hero].name}`}
            </p>
            <p className="mt-4 max-w-[36rem] text-[1.4rem] leading-snug font-medium">
              {m.status === 'locked' ? 'Finish the missions above this one to unlock it.' : m.brief}
            </p>
          </div>
          {m.status !== 'locked' && (
            <figure className="w-[12rem] shrink-0 max-[950px]:hidden">
              <Portrait face={faceOf(m.giver)} className="size-[12rem]" />
              <figcaption className="mt-1.5 text-center text-[1.2rem]">{m.giver}</figcaption>
            </figure>
          )}
        </div>
        {m.status !== 'locked' && (
          <>
            {m.goals.length > 0 && (
              <div className="mt-6 flex items-center gap-6">
                <Medal met={m.goals.filter(g => g.met).length} className="size-[5rem] shrink-0" />
                <Goals goals={m.goals} />
              </div>
            )}
            <p className="text-dhool mt-5 text-[1.3rem]">
              Pays{' '}
              <span className="figures tight text-haldi ml-1 text-[2rem] font-extrabold">
                {money(m.reward)}
              </span>
            </p>
            <div className="mt-6 flex flex-wrap gap-4 p-1">
              {m.status === 'active' ? (
                <>
                  <BigButton onClick={() => store.send({ do: 'retry', fresh: true })}>
                    Restart Mission
                  </BigButton>
                  <BigButton onClick={() => store.send({ do: 'leaveMission' })}>
                    Leave Mission
                  </BigButton>
                </>
              ) : busy ? (
                <p className="text-dhool text-[1.3rem]">
                  Finish or leave your current mission first.
                </p>
              ) : (
                <BigButton onClick={() => store.send({ do: 'startMission', id: m.id })}>
                  {m.status === 'done' ? 'Replay Mission' : 'Start Mission'}
                </BigButton>
              )}
              {!busy && m.x !== undefined && m.z !== undefined && (
                <BigButton onClick={() => setWaypoint(m.x as number, m.z as number)}>
                  Set Waypoint
                </BigButton>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Contacts() {
  const contacts = useGame(s => s.contacts)
  const messages = useGame(s => s.messages)
  const [id, setId] = useState(contacts[0]?.id)
  const c = contacts.find(x => x.id === id)
  if (!c)
    return (
      <p className="max-w-[34rem] text-[1.4rem]">
        No contacts yet. People you work for save their numbers in your phone.
      </p>
    )
  const own = messages.filter(m => m.from === c.id)
  return (
    <div className="flex h-full gap-[3.5rem]">
      <div className="scroll w-[24rem] shrink-0">
        {contacts.map(x => (
          <button
            key={x.id}
            type="button"
            aria-current={x.id === c.id}
            onFocus={() => setId(x.id)}
            onClick={() => setId(x.id)}
            className="ribbon flex w-full items-center gap-4 py-2 pr-6 pl-4 text-left text-[1.35rem]"
          >
            <Portrait face={faceOf(x.id)} className="size-[3.2rem] shrink-0" />
            {x.name}
          </button>
        ))}
      </div>
      <div className="scroll min-w-0 flex-1">
        <div className="flex gap-8">
          <Portrait face={faceOf(c.id)} className="size-[13rem] shrink-0" />
          <div>
            <h3 className="font-sign text-[3rem] leading-none">{c.name}</h3>
            <p className="text-haldi mt-2 mb-5 text-[1.35rem]">{c.role}</p>
            {c.friend !== null && <Friendship love={c.friend} />}
          </div>
        </div>
        <div className="mt-5 max-w-[30rem]">
          <ContactActions contact={c} />
        </div>
        <div className="mt-6 flex max-w-[40rem] flex-col gap-3">
          {own.map(m => (
            <div key={m.id} className="bg-raat px-4 py-2.5">
              <p className="text-[1.25rem] leading-snug font-medium">{m.text}</p>
              <p className="figures text-dhool mt-0.5 text-[1.05rem]">{clockText(m.at)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function Stats() {
  const stats = useGame(s => s.stats)
  const cash = useGame(s => s.money)
  const hero = useGame(s => s.hero)
  const done = useGame(s => s.missions.filter(m => m.status === 'done').length)
  const total = useGame(s => s.missions.length)
  const h = HEROES[hero]
  return (
    <div className="flex h-full gap-[4rem]">
      <div className="w-[20rem] shrink-0 max-[950px]:w-[14rem]">
        <Portrait face={FACES[hero]} className="h-[20rem] w-full max-[950px]:h-[14rem]" />
        <div className="mt-3 flex items-baseline gap-3">
          <span className="font-sign text-[2.8rem] leading-none">{h.name}</span>
          <span className="lean font-sign text-rani text-[2rem] leading-none">{h.hindi}</span>
        </div>
        <p className="text-dhool mt-1.5 text-[1.2rem]">{h.trade}</p>
        <p className="mt-3 text-[1.25rem] leading-snug font-medium max-[950px]:hidden">
          “{h.quote}”
        </p>
      </div>
      <dl className="scroll min-w-0 flex-1 columns-2 gap-x-[4rem] max-[1100px]:columns-1">
        {[['Money', money(cash)], ['Missions complete', `${done} of ${total}`], ...stats].map(
          ([label, value]) => (
            <div
              key={label}
              className="border-nila flex break-inside-avoid items-baseline justify-between gap-4 border-b-2 py-2.5"
            >
              <dt className="text-dhool text-[1.25rem]">{label}</dt>
              <dd className="figures tight text-right text-[1.7rem] leading-none font-extrabold">
                {value}
              </dd>
            </div>
          )
        )}
      </dl>
    </div>
  )
}

export function Controls() {
  const brand = usePadBrand()
  return (
    <div className="columns-2 gap-x-[4.5rem]">
      {CONTROLS.map(g => (
        <section key={g.group} className="mb-5 break-inside-avoid">
          <div className="border-nila mb-1 flex items-baseline justify-between border-b-2 pb-1">
            <h3 className="font-sign text-haldi text-[1.7rem] leading-none">{g.group}</h3>
            <div className="text-dhool flex text-[1.05rem]">
              <span className="w-[9.5rem] text-right">Keyboard</span>
              <span className="w-[7.5rem] text-right">{brand === 'xbox' ? 'Xbox' : 'PS5'}</span>
            </div>
          </div>
          {g.rows.map(([action, key, pad]) => (
            <div key={action} className="flex items-center py-[0.27rem] text-[1.2rem]">
              <span className="flex-1">{action}</span>
              <span className="w-[9.5rem] text-right">
                {(key.includes('Mouse') ? [key] : key.split(' ')).map(k => (
                  <kbd key={k} className="cap">
                    {k}
                  </kbd>
                ))}
              </span>
              <span className="w-[7.5rem] text-right">
                {pad
                  .split(' ')
                  .filter(Boolean)
                  .map(k => (
                    <PadCap key={k} k={k} />
                  ))}
              </span>
            </div>
          ))}
        </section>
      ))}
      <p className="text-dhool break-inside-avoid text-[1.15rem] leading-snug">
        Connect a PS5 or Xbox controller by USB or Bluetooth, then press any button. The names above
        change to match it.
      </p>
    </div>
  )
}

function Quit({ stay }: { stay: () => void }) {
  return (
    <div className="grid h-full place-content-center justify-items-center text-center">
      <h3 className="font-sign text-[4rem] leading-none">Leaving So Soon?</h3>
      <p className="lean font-sign text-rani mt-3 text-[2.2rem]">फिर पधारो</p>
      <p className="mt-5 max-w-[30rem] text-[1.35rem]">
        The game saves your money, weapons, and position. A mission in progress starts over.
      </p>
      <div className="mt-7 flex gap-4">
        <BigButton start onClick={stay}>
          Keep Playing
        </BigButton>
        <BigButton onClick={() => store.send({ do: 'quit' })}>Quit to Title</BigButton>
      </div>
    </div>
  )
}

export function Pause() {
  const onMap = useGame(s => s.screen === 'map')
  const area = useGame(s => s.place.area)
  const clock = useGame(s => Math.floor(s.clock))
  const cash = useGame(s => s.money)
  const [tab, setTab] = useState<Tab>('Map')
  const resume = () => {
    sound('back')
    store.send({ do: 'resume' })
  }
  const turn = (by: number) => {
    setTab(TABS[(TABS.indexOf(tab) + by + TABS.length) % TABS.length])
    sound('tab')
    // The new page takes focus once React has drawn it.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const page = root.current?.querySelector('[data-page]')
        const start =
          page?.querySelector('[data-start]') ?? page?.querySelector('button, input, canvas')
        ;(start as HTMLElement | null)?.focus({ preventScroll: true })
      })
    )
  }
  const map = tab === 'Map'
  const root = useMenu<HTMLDivElement>(a => {
    if (a === 'back' || a === 'pause' || (a === 'map' && map)) resume()
    else if (a === 'map') setTab('Map')
    else if (a === 'prev') turn(-1)
    else if (a === 'next') turn(1)
    else return false
    return true
  })
  return (
    <div
      ref={root}
      className="bg-neel absolute inset-0 animate-[appear_.14s]"
      role="dialog"
      aria-label="Pause menu"
    >
      {!map && <Frieze className="absolute inset-x-0 bottom-[3.4rem] h-[13rem] w-full" />}
      <div
        data-page
        className={
          map
            ? 'absolute inset-0'
            : 'scroll absolute inset-x-[4rem] top-[7.4rem] bottom-[4.4rem] p-1'
        }
      >
        {map && <MapView start />}
        {tab === 'Missions' && <Missions />}
        {tab === 'Activities' && <Activities />}
        {tab === 'Contacts' && <Contacts />}
        {tab === 'Stats' && <Stats />}
        {tab === 'Cheats' && <Cheats />}
        {tab === 'Settings' && <Settings />}
        {tab === 'Controls' && <Controls />}
        {tab === 'Quit' && <Quit stay={resume} />}
      </div>
      <header className="bg-raat absolute inset-x-0 top-0">
        <div className="flex h-[4.9rem] items-center gap-1 px-[2rem]">
          <Cap k="Q" pad="LB" />
          <nav className="ml-3 flex" aria-label="Pages">
            {TABS.map(t => (
              <button
                key={t}
                type="button"
                tabIndex={-1}
                aria-current={t === tab ? 'page' : undefined}
                onClick={() => {
                  setTab(t)
                  sound('tab')
                }}
                className={`font-sign relative px-[1.1rem] py-2 text-[1.65rem] leading-none transition-colors ${t === tab ? 'text-raat' : 'text-dhool hover:text-chuna'}`}
              >
                {t === tab && (
                  <span className="bg-haldi absolute inset-0 -skew-x-[9deg]" aria-hidden="true" />
                )}
                <span className="relative">{t}</span>
              </button>
            ))}
          </nav>
          <span className="ml-3">
            <Cap k="E" pad="RB" />
          </span>
          <div className="ml-auto text-right leading-tight">
            <div className="figures tight text-haldi text-[1.6rem] leading-none font-extrabold">
              {money(cash)}
            </div>
            <div className="text-dhool mt-1 text-[1.1rem]">
              {clockText(clock)}
              {area && ` in ${area}`}
              {hindi(area) && <span className="text-rani ml-2">{hindi(area)}</span>}
            </div>
          </div>
        </div>
        <div className="leheriya h-[0.75rem]" />
      </header>
      <footer className="bg-raat absolute inset-x-0 bottom-0 flex h-[3.4rem] items-center gap-7 px-[2rem] text-[1.15rem]">
        {map && <MapHints />}
        {!map && (
          <span>
            <Cap k="Enter" /> Select
          </span>
        )}
        <button type="button" tabIndex={-1} className="ml-auto" onClick={resume}>
          <Cap k="Esc" /> {onMap ? 'Close Map' : 'Resume'}
        </button>
      </footer>
    </div>
  )
}
