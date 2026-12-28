/**
 * The title screen, with the menu on the left edge. A picture of the palace fills the rest. After a game, the live city
 * does.
 */
import { useState } from 'react'
import { file } from '../file'
import { store, useGame } from '../game/store'
import CREDITS from './credits.json'
import { Cap } from './Keys'
import { Logo } from './Logo'
import { sound, useMenu } from './nav'
import { BigButton, Controls } from './Pause'
import { Settings } from './Settings'
import { Frieze } from './Skyline'

type Page = 'Settings' | 'Controls' | 'Credits' | 'New Game'

function Credits() {
  return (
    <div>
      <p className="mb-5 max-w-[46rem] text-[1.3rem] leading-snug font-medium">
        The map uses data from OpenStreetMap contributors, available under the Open Database
        License, with building data from Google Open Buildings and ground colour from EOX.
        Characters, shops, and companies in the story are fictional.
      </p>
      <dl className="grid grid-cols-2 gap-x-[4rem] max-[950px]:grid-cols-1">
        {CREDITS.map(c => (
          <div key={c.name + c.work} className="border-nila border-b-2 py-2.5">
            <dt className="text-[1.35rem]">{c.name}</dt>
            <dd className="text-dhool flex justify-between gap-4 text-[1.1rem] font-medium">
              <span>{c.work}</span>
              <span className="text-haldi shrink-0">{c.licence}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Sheet({ page, close }: { page: Page; close: () => void }) {
  const root = useMenu<HTMLDivElement>(a => {
    if (a !== 'back') return false
    close()
    return true
  })
  return (
    <div
      ref={root}
      role="dialog"
      aria-label={page}
      className="bg-neel absolute inset-0 animate-[appear_.14s]"
    >
      <header className="bg-raat absolute inset-x-0 top-0">
        <h2 className="font-sign flex h-[4.9rem] items-center px-[4rem] text-[2.3rem] leading-none">
          {page}
        </h2>
        <div className="leheriya h-[0.75rem]" />
      </header>
      <Frieze className="absolute inset-x-0 bottom-[3.4rem] h-[13rem] w-full" />
      <div data-page className="scroll absolute inset-x-[4rem] top-[7.4rem] bottom-[4.4rem] p-1">
        {page === 'Settings' && <Settings />}
        {page === 'Controls' && <Controls />}
        {page === 'Credits' && <Credits />}
        {page === 'New Game' && (
          <div className="grid h-full place-content-center justify-items-center text-center">
            <h3 className="font-sign text-[3.6rem] leading-none">Start From the Beginning?</h3>
            <p className="mt-4 max-w-[30rem] text-[1.35rem]">A new game replaces your saved one.</p>
            <div className="mt-7 flex gap-4">
              <BigButton start onClick={close}>
                Keep My Save
              </BigButton>
              <BigButton onClick={() => store.send({ do: 'start', fresh: true })}>
                Start New Game
              </BigButton>
            </div>
          </div>
        )}
      </div>
      <footer className="bg-raat absolute inset-x-0 bottom-0 flex h-[3.4rem] items-center justify-end px-[2rem] text-[1.15rem]">
        <button
          type="button"
          onClick={() => {
            sound('back')
            close()
          }}
          className="focusable px-2"
        >
          <Cap k="Esc" /> Back
        </button>
      </footer>
    </div>
  )
}

export function Title() {
  const hasSave = useGame(s => s.hasSave)
  const city = useGame(s => s.city)
  const [page, setPage] = useState<Page | null>(null)
  const root = useMenu<HTMLDivElement>(() => false)
  const items: [string, () => void][] = [
    ['New Game', () => (hasSave ? setPage('New Game') : store.send({ do: 'start', fresh: true }))],
    ['Settings', () => setPage('Settings')],
    ['Controls', () => setPage('Controls')],
    ['Credits', () => setPage('Credits')]
  ]
  if (hasSave) items.unshift(['Continue', () => store.send({ do: 'start', fresh: false })])
  return (
    <>
      <div ref={root} className="absolute inset-0">
        {!city && (
          <img
            src={file('ui/title.webp')}
            alt=""
            className="absolute inset-0 size-full object-cover"
          />
        )}
        {/* A painted edge of dusk keeps the menu readable over a bright street. */}
        <div className="absolute inset-0 bg-[linear-gradient(100deg,rgba(11,16,52,.94)_0%,rgba(11,16,52,.78)_24%,rgba(11,16,52,.28)_46%,transparent_62%)]" />
        <div className="absolute inset-y-0 left-[4rem] flex flex-col justify-center gap-[2.4rem]">
          <Logo className="ml-[-1.4rem] h-[21rem] max-[950px]:h-[14rem]" />
          <nav className="flex w-[21rem] flex-col" aria-label="Main menu">
            {items.map(([name, act], i) => (
              <button
                key={name}
                type="button"
                data-start={i === 0 ? '' : undefined}
                onClick={() => {
                  sound('ok')
                  act()
                }}
                className="ribbon font-sign py-[0.5rem] pl-[1.3rem] text-left text-[2.2rem] leading-[1.15]"
              >
                {name}
              </button>
            ))}
          </nav>
        </div>
        <p className="inked absolute right-[1.6rem] bottom-[1.1rem] text-[1.05rem]">
          Map data © OpenStreetMap contributors
        </p>
      </div>
      {page && <Sheet key={page} page={page} close={() => setPage(null)} />}
    </>
  )
}
