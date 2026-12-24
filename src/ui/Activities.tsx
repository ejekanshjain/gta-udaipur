/** The Activities page: how much of the city you have finished, and every activity with its medal. */
import { useState } from 'react'
import type { ActivityRow, Kind, Tally } from '../game/activities/types'
import { store, useGame } from '../game/store'
import { MedalArt } from './Activity'
import { BLIPS, Icon } from './icons'
import { setWaypoint } from './MapView'
import { BigButton } from './Pause'

/** One share for each group, however many things it holds. */
const share = (t: Tally[]) =>
  t.length ? Math.floor((t.reduce((a, g) => a + g.done / g.of, 0) / t.length) * 100) : 0

const RANKS: [number, string][] = [
  [100, 'Maharana of Everything'],
  [80, 'Pride of Mewar'],
  [60, 'Hero of the Bazaar'],
  [40, 'Known at Every Ghat'],
  [20, 'Local'],
  [0, 'New in Town']
]

export function Activities() {
  const rows = useGame(s => s.activities)
  const tallies = useGame(s => s.tallies)
  const playing = useGame(s => s.playing)
  const [id, setId] = useState('')
  const row = rows.find(r => r.id === id)
  const whole = share(tallies)
  const kinds = [...new Set(rows.map(r => r.kind))]
  return (
    <div className="flex h-full gap-[3rem]">
      <div className="flex w-[25rem] shrink-0 flex-col">
        <div className="flex items-baseline gap-3">
          <span className="figures font-sign text-haldi text-[5rem] leading-none">{whole}%</span>
          <span className="text-[1.3rem]">{RANKS.find(r => whole >= r[0])?.[1]}</span>
        </div>
        <dl className="mt-4">
          {tallies.map(t => (
            <div key={t.name} className="py-[0.35rem]">
              <div className="flex justify-between text-[1.2rem]">
                <dt>{t.name}</dt>
                <dd className="figures text-dhool">
                  {t.done} of {t.of}
                </dd>
              </div>
              <div className="bg-raat mt-1 h-[0.45rem]">
                <div
                  className={`h-full ${t.done >= t.of ? 'bg-[#4be3b4]' : 'bg-haldi'}`}
                  style={{ width: `${(t.done / t.of) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </dl>
        {playing && (
          <div className="mt-5">
            <BigButton onClick={() => store.send({ do: 'activity', act: 'leave' })}>
              Leave This Activity
            </BigButton>
          </div>
        )}
      </div>
      <div className="scroll min-w-0 flex-1 pr-3">
        {kinds.map(k => (
          <Group key={k} kind={k} rows={rows.filter(r => r.kind === k)} pick={setId} at={id} />
        ))}
      </div>
      <div className="w-[21rem] shrink-0 max-[1100px]:hidden">
        {row ? (
          <>
            <MedalArt medal={row.medal} className="size-[7rem]" />
            <h3 className="font-sign mt-3 text-[2.3rem] leading-none text-balance">{row.title}</h3>
            <p className="mt-3 text-[1.25rem] leading-snug font-medium">{row.brief}</p>
            {row.best && (
              <p className="text-dhool mt-3 text-[1.25rem]">
                Your best{' '}
                <span className="figures tight text-haldi text-[1.6rem] font-extrabold">
                  {row.best}
                </span>
              </p>
            )}
          </>
        ) : (
          <p className="text-dhool text-[1.25rem] leading-snug">
            Pick an activity to see it here. Select it to set a waypoint.
          </p>
        )}
      </div>
    </div>
  )
}

function Group({
  kind,
  rows,
  pick,
  at
}: {
  kind: Kind
  rows: ActivityRow[]
  pick: (id: string) => void
  at: string
}) {
  return (
    <section className="mb-4">
      <h3
        className="font-sign border-nila flex items-center gap-2.5 border-b-2 pb-1 text-[1.6rem]"
        style={{ color: BLIPS[kind].color }}
      >
        <Icon name={kind} className="size-[1.6rem]" />
        {BLIPS[kind].name}
      </h3>
      <div className="grid grid-cols-2 gap-x-5">
        {rows.map(r => (
          <button
            key={r.id}
            type="button"
            aria-current={r.id === at}
            onFocus={() => pick(r.id)}
            onClick={() => {
              pick(r.id)
              setWaypoint(r.x, r.z)
            }}
            className="ribbon flex items-center gap-3 py-1.5 pr-5 pl-3 text-left text-[1.25rem]"
          >
            <MedalArt medal={r.medal} className="size-[1.9rem] shrink-0" />
            <span className="truncate">{r.title}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
