/** The in-game phone. Its case is painted like the back of a truck. */
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { type Message, store, taxiFare, useGame } from '../game/store'
import { Dialler } from './Cheats'
import { ContactActions, Friendship } from './ContactActions'
import { Icon, type IconName } from './icons'
import { Bank, Jobs, Property, SkillList, Vehicles } from './Ledger'
import { MapView } from './MapView'
import { sound, useMenu } from './nav'
import { CAST, faceOf, Portrait } from './Portrait'
import { clockText, money, POSTS, STOPS } from './text'

type App = 'contacts' | 'cheats' | 'messages' | 'camera' | 'maps' | 'taxi' | 'social' | Money
type Money = 'bank' | 'property' | 'vehicles' | 'jobs' | 'skills'

const APPS: { id: App; name: string; icon: IconName; color: string; ink: string }[] = [
  { id: 'contacts', name: 'Contacts', icon: 'phone', color: '#14b8aa', ink: '#0b1034' },
  { id: 'messages', name: 'Messages', icon: 'chat', color: '#fff3dc', ink: '#ea3a24' },
  { id: 'maps', name: 'Maps', icon: 'map', color: '#7fa552', ink: '#0b1034' },
  { id: 'taxi', name: 'Sawari', icon: 'taxi', color: '#ffb91f', ink: '#0b1034' },
  { id: 'social', name: 'Jharokha', icon: 'window', color: '#ff2f7d', ink: '#fff3dc' },
  { id: 'cheats', name: 'Jugaad', icon: 'key', color: '#ea3a24', ink: '#fff3dc' },
  { id: 'camera', name: 'Camera', icon: 'photo', color: '#26388c', ink: '#fff3dc' },
  { id: 'bank', name: 'Bank', icon: 'cash', color: '#1c4a6e', ink: '#8ee6d0' },
  { id: 'property', name: 'Property', icon: 'home', color: '#9be08a', ink: '#0b1034' },
  { id: 'vehicles', name: 'Vehicles', icon: 'car', color: '#ea3a24', ink: '#fff3dc' },
  { id: 'jobs', name: 'Jobs', icon: 'mission', color: '#7d1f45', ink: '#ffb91f' },
  { id: 'skills', name: 'Skills', icon: 'star', color: '#ffd23f', ink: '#7d1f45' }
]

function Head({ title, back }: { title: string; back: () => void }) {
  return (
    <div className="flex items-center gap-2 px-3 pt-1 pb-2">
      <button
        type="button"
        aria-label="Back"
        onClick={back}
        className="focusable grid size-[2.2rem] place-items-center"
      >
        <svg viewBox="0 0 24 24" className="size-[1.5rem]" aria-hidden="true">
          <path
            d="M15 4l-8 8 8 8"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <h3 className="font-sign truncate pr-2 text-[1.7rem] leading-none">{title}</h3>
    </div>
  )
}

const ROW = 'ribbon flex w-full items-center gap-3 py-2 pr-4 pl-3 text-left'

function Contacts({ open, onOpen }: { open: string; onOpen: (id: string) => void }) {
  const contacts = useGame(s => s.contacts)
  const c = contacts.find(x => x.id === open)
  if (c)
    return (
      <div className="flex flex-col gap-3 pb-3">
        <div className="flex items-center gap-3 px-4">
          <Portrait face={faceOf(c.id)} className="size-[5rem] shrink-0" />
          <p className="text-dhool text-[1.1rem] leading-tight font-medium">{c.role}</p>
        </div>
        {c.friend !== null && (
          <div className="px-4">
            <Friendship love={c.friend} />
          </div>
        )}
        <ContactActions contact={c} />
      </div>
    )
  if (!contacts.length)
    return (
      <p className="p-5 text-[1.15rem]">
        No contacts yet. People you work for save their numbers here.
      </p>
    )
  return contacts.map(c => (
    <button
      key={c.id}
      type="button"
      className={ROW}
      onClick={() => {
        sound('ok')
        onOpen(c.id)
      }}
    >
      <Portrait face={faceOf(c.id)} className="size-[3.2rem] shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[1.25rem]">{c.name}</span>
        <span className="text-dhool block text-[1rem] leading-tight font-medium">{c.role}</span>
      </span>
    </button>
  ))
}

function Messages({ open, onOpen }: { open: string; onOpen: (from: string) => void }) {
  const messages = useGame(s => s.messages)
  const contacts = useGame(s => s.contacts)
  const nameOf = (id: string) => contacts.find(c => c.id === id)?.name ?? id
  if (open)
    return (
      <div className="flex flex-col items-start gap-2.5 px-4 py-2">
        {messages
          .filter(m => m.from === open)
          .map(m => (
            <div key={m.id} className="bg-nila max-w-[92%] px-3 py-2">
              <p className="text-[1.12rem] leading-snug font-medium">{m.text}</p>
              <p className="figures text-dhool text-[0.95rem]">{clockText(m.at)}</p>
            </div>
          ))}
      </div>
    )
  const latest = new Map<string, Message>()
  for (const m of messages) latest.set(m.from, m)
  if (!latest.size)
    return <p className="p-5 text-[1.15rem]">No messages. Enjoy the quiet while it lasts.</p>
  return [...latest.values()].reverse().map(m => (
    <button
      key={m.from}
      type="button"
      className={ROW}
      onClick={() => {
        sound('ok')
        store.send({ do: 'readMessages', from: m.from })
        onOpen(m.from)
      }}
    >
      <Portrait face={faceOf(m.from)} className="size-[3.2rem] shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[1.25rem]">{nameOf(m.from)}</span>
        <span
          className={`block truncate text-[1rem] ${m.read ? 'text-dhool font-medium' : 'font-bold'}`}
        >
          {m.text}
        </span>
      </span>
      {!m.read && (
        <span className="bg-rani size-[0.8rem] shrink-0 rotate-45" role="img" aria-label="Unread" />
      )}
    </button>
  ))
}

function Taxi() {
  const waypoint = useGame(s => s.waypoint)
  const cash = useGame(s => s.money)
  const stops = waypoint ? [{ name: 'Your Waypoint', ...waypoint }, ...STOPS] : STOPS
  return (
    <>
      <p className="text-dhool px-4 pb-2 text-[1.1rem] font-medium">
        Pick where to go. You pay when you get in.
      </p>
      {stops.map(s => {
        const { me } = store.state
        const cost = taxiFare(Math.hypot(s.x - me.x, s.z - me.z))
        const short = cost > cash
        return (
          <button
            key={s.name}
            type="button"
            disabled={short}
            className={`${ROW} disabled:opacity-45`}
            onClick={() => {
              sound('ok')
              store.send({ do: 'callTaxi', x: s.x, z: s.z })
            }}
          >
            <span className="min-w-0 flex-1 truncate text-[1.2rem]">{s.name}</span>
            <span className="figures tight text-haldi text-[1.35rem] font-extrabold">
              {money(cost)}
            </span>
          </button>
        )
      })}
    </>
  )
}

function Social() {
  const [liked, setLiked] = useState<string[]>([])
  const feed = useGame(s => s.feed)
  // What people wrote about you comes first, then the usual chatter of the city.
  const posts = [
    ...feed.map(p => ({
      key: `me-${p.id}`,
      who: `@${p.who}`,
      at: clockText(p.at),
      text: p.text,
      likes: p.likes,
      face: p.face
    })),
    ...POSTS.map(p => ({ ...p, key: p.who, at: `${p.at} ago` }))
  ]
  return posts.map(p => {
    const on = liked.includes(p.key)
    return (
      <article key={p.key} className="border-nila border-b-2 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <Portrait face={CAST[p.face]} className="size-[2.6rem] shrink-0" />
          <div className="min-w-0">
            <div className="truncate text-[1.15rem] leading-tight">{p.who}</div>
            <div className="text-dhool text-[0.95rem] font-medium">{p.at}</div>
          </div>
        </div>
        <p className="mt-2 text-[1.15rem] leading-snug font-medium">{p.text}</p>
        <button
          type="button"
          aria-pressed={on}
          aria-label={on ? 'Remove Like' : 'Like'}
          className={`focusable mt-1.5 flex items-center gap-1.5 px-1 py-0.5 ${on ? 'text-rani' : 'text-dhool'}`}
          onClick={() => {
            sound('ok')
            setLiked(on ? liked.filter(x => x !== p.key) : [...liked, p.key])
          }}
        >
          <Icon name={on ? 'friend' : 'heart'} className="size-[1.4rem]" />
          <span className="figures">{(p.likes + (on ? 1 : 0)).toLocaleString('en-IN')}</span>
        </button>
      </article>
    )
  })
}

/** The live game shows through the phone screen while the camera is open. */
function CameraApp({ back }: { back: () => void }) {
  const [shots, setShots] = useState(0)
  return (
    <div className="relative h-full">
      {shots > 0 && (
        <div key={shots} className="absolute inset-0 animate-[burst_.35s_both] bg-white" />
      )}
      <svg
        viewBox="0 0 300 560"
        className="absolute inset-0 size-full"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M30 110V80H60M240 80H270V110M270 400V430H240M60 430H30V400"
          stroke="#fff3dc"
          strokeWidth="4"
        />
      </svg>
      <div className="bg-raat/85 absolute inset-x-0 bottom-0 flex items-center justify-between px-6 py-4">
        <button type="button" className="focusable px-2 py-1 text-[1.15rem]" onClick={back}>
          Close
        </button>
        <button
          type="button"
          data-start
          aria-label="Take Photo"
          className="focusable border-raat bg-chuna size-[4.2rem] rounded-full border-[0.35rem] shadow-[0_0_0_0.25rem_var(--color-chuna)] active:scale-90"
          onClick={() => {
            setShots(shots + 1)
            sound('shutter')
            store.send({ do: 'photo' })
          }}
        />
        <span className="figures w-[3.6rem] text-right text-[1.15rem]">{shots || ''}</span>
      </div>
    </div>
  )
}

function Home({ onOpen }: { onOpen: (a: App) => void }) {
  const unread = useGame(s => s.messages.filter(m => !m.read).length)
  return (
    <div className="relative h-full overflow-hidden bg-[#1f6f78]">
      {/* Wallpaper: a lotus pond from a painted wall panel. */}
      <svg
        viewBox="0 0 300 560"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 size-full"
        aria-hidden="true"
      >
        <rect width="300" height="560" fill="#17335f" />
        <path d="M0 330C50 300 90 322 150 306S250 300 300 322V560H0Z" fill="#127f86" />
        <g fill="none" stroke="#5fd0c8" strokeWidth="2" opacity=".5">
          <path d="M14 360q18-10 36 0t36 0M180 352q18-10 36 0t36 0M60 520q18-10 36 0t36 0M196 540q18-10 36 0t36 0M8 440q18-10 36 0t36 0" />
        </g>
        {[
          [70, 420, 1],
          [214, 440, 1.25],
          [140, 500, 0.8]
        ].map(([x, y, k]) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${k})`}>
            <ellipse cy="26" rx="52" ry="12" fill="#1f5a4a" />
            <path
              d="M0 24C-44 20-52-4-50-14-34-14-26-6-22 0-26-20-18-34-12-40-4-30 0-24 0-24S4-30 12-40C18-34 26-20 22 0 26-6 34-14 50-14 52-4 44 20 0 24Z"
              fill="#ff6a9d"
              stroke="#7d1f45"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path
              d="M0 24C-16 10-16-12 0-30 16-12 16 10 0 24Z"
              fill="#ffd0dd"
              stroke="#7d1f45"
              strokeWidth="2.5"
            />
          </g>
        ))}
        <circle cx="230" cy="120" r="34" fill="#ffb91f" />
      </svg>
      <div className="relative px-5 pt-5">
        <div className="font-sign text-[3rem] leading-none">
          {clockText(store.state.clock).replace(/ .m/, '')}
        </div>
        <div className="mt-1 text-[1.2rem]">Udaipur, 31°</div>
      </div>
      <div className="absolute inset-x-0 top-[8.6rem] grid grid-cols-3 gap-y-3 px-3">
        {APPS.map(a => (
          <button
            key={a.id}
            type="button"
            onClick={() => {
              sound('ok')
              onOpen(a.id)
            }}
            className="group relative flex flex-col items-center gap-1 outline-none"
          >
            <span
              className="grid size-[4rem] place-items-center rounded-[1rem] shadow-[0_0_0_0.16rem_var(--color-raat)] group-focus:shadow-[0_0_0_0.16rem_var(--color-raat),0_0_0_0.42rem_var(--color-haldi)]"
              style={{ background: a.color, color: a.ink }}
            >
              <Icon name={a.icon} className="size-[2.5rem]" />
            </span>
            <span className="inked text-[1.05rem]">{a.name}</span>
            {a.id === 'messages' && unread > 0 && (
              <span className="figures bg-sindoor absolute -top-1 right-2 grid h-[1.5rem] min-w-[1.5rem] place-items-center px-1 text-[1rem] font-extrabold">
                {unread}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Phone() {
  const [app, setApp] = useState<App | null>(null)
  const [thread, setThread] = useState('')
  const clock = useGame(s => Math.floor(s.clock))
  const contacts = useGame(s => s.contacts)
  const page = useRef<HTMLDivElement>(null)
  const back = () => {
    if (thread) setThread('')
    else if (app) setApp(null)
    else store.send({ do: 'resume' })
    sound('back')
  }
  const root = useMenu<HTMLDivElement>(a => {
    if (a === 'phone') {
      store.send({ do: 'resume' })
      return true
    }
    if (a !== 'back') return false
    back()
    return true
  })
  // Each page hands focus to its first row.
  // biome-ignore lint/correctness/useExhaustiveDependencies: focus moves when the page changes.
  useEffect(() => {
    const start =
      page.current?.querySelector<HTMLElement>('[data-start]') ??
      page.current?.querySelector<HTMLElement>('button, canvas') ??
      root.current?.querySelector<HTMLElement>('button')
    start?.focus({ preventScroll: true })
  }, [app, thread])

  const title = thread
    ? (contacts.find(c => c.id === thread)?.name ?? 'Messages')
    : (APPS.find(a => a.id === app)?.name ?? '')
  const pages: Record<App, ReactNode> = {
    contacts: <Contacts open={thread} onOpen={setThread} />,
    messages: <Messages open={thread} onOpen={setThread} />,
    camera: <CameraApp back={back} />,
    maps: <MapView compact />,
    taxi: <Taxi />,
    social: <Social />,
    cheats: <Dialler />,
    bank: <Bank />,
    property: <Property />,
    vehicles: <Vehicles />,
    jobs: <Jobs />,
    skills: <SkillList />
  }
  const see = app === 'camera'
  return (
    <div
      ref={root}
      role="dialog"
      aria-label="Phone"
      className="absolute right-[2.4rem] bottom-[1.6rem] h-[39rem] max-h-[calc(100vh-1.6rem)] w-[20.5rem] animate-[rise_.11s_ease-out]"
    >
      {/* The case: leheriya, a painted border, and a cut-out for the screen. */}
      <div
        className="absolute inset-0 rounded-[2.2rem] shadow-[0_0_0_0.25rem_var(--color-raat)]"
        style={{
          border: '0.75rem solid var(--color-sindoor)',
          outline: '0.18rem solid var(--color-haldi)',
          outlineOffset: '-0.5rem'
        }}
      />
      <div
        className={`absolute inset-[0.75rem] flex flex-col overflow-hidden rounded-[1.5rem] ${see ? '' : 'bg-raat'}`}
      >
        <div
          className={`figures flex h-[2rem] shrink-0 items-center justify-between px-5 text-[1.05rem] ${see ? 'bg-raat/85' : 'bg-raat'}`}
        >
          <span>{clockText(clock)}</span>
          <span className="flex items-center gap-2">
            Pichola 4G
            <svg viewBox="0 0 22 12" className="h-[0.8rem]" aria-hidden="true">
              <path
                d="M1 1h17v10H1zM19.5 4h1.5v4h-1.5z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path d="M3 3h9v6H3z" fill="currentColor" />
            </svg>
          </span>
        </div>
        {app && !see && <Head title={title} back={back} />}
        <div
          ref={page}
          className={`relative min-h-0 flex-1 ${app && app !== 'maps' && !see ? 'scroll' : ''}`}
        >
          {app ? pages[app] : <Home onOpen={setApp} />}
        </div>
      </div>
    </div>
  )
}
