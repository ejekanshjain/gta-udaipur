/** The counter of a shop, garage, wardrobe, or front door. The live game shows beside it. */
import { useEffect, useRef } from 'react'
import { gamepad } from '../game/gamepad'
import { type CounterRow, type CounterView, store, useGame } from '../game/store'
import { useFrame } from './frame'
import { Icon } from './icons'
import { Cap } from './Keys'
import { sound, useMenu, usePad } from './nav'
import { CAST, faceOf, Portrait } from './Portrait'
import { money } from './text'

const see = (id: string) => store.send({ do: 'counter', act: 'see', id })
const swatch = (r: CounterRow, n: number) => {
  sound('move')
  store.send({ do: 'counter', act: 'swatch', id: r.id, n })
}

function Price({ row, verb, cash }: { row: CounterRow; verb: string; cash: number }) {
  if (row.state === 'on') return <Icon name="check" className="text-haldi size-[1.6rem]" />
  if (row.state === 'locked') return <Icon name="lock" className="text-dhool size-[1.5rem]" />
  if (row.state === 'owned') return <span className="text-dhool text-[1.05rem]">Yours</span>
  if (row.price === null) return null
  if (row.gain)
    return (
      <span className="figures tight text-[1.4rem] font-extrabold text-[#4be3b4]">
        +{money(row.price)}
      </span>
    )
  if (!row.price) return <span className="text-haldi text-[1.15rem]">{verb}</span>
  return (
    <span
      className={`figures tight text-[1.4rem] font-extrabold ${row.price > cash ? 'text-[#ff8f7d]' : 'text-haldi'}`}
    >
      {money(row.price)}
    </span>
  )
}

function Row({
  row,
  view,
  cash,
  first
}: {
  row: CounterRow
  view: CounterView
  cash: number
  first: boolean
}) {
  const colors = row.swatches
  return (
    <button
      type="button"
      data-row={row.id}
      data-start={first || undefined}
      aria-disabled={row.state === 'locked'}
      className="ribbon group block w-full py-2 pr-5 pl-4 text-left"
      onFocus={() => see(row.id)}
      onClick={() => {
        sound('ok')
        store.send({ do: 'counter', act: 'pick', id: row.id })
      }}
    >
      <span className="flex items-center gap-3">
        <span className="min-w-0 flex-1 truncate text-[1.3rem]">{row.name}</span>
        <Price row={row} verb={view.verb} cash={cash} />
      </span>
      {row.level && (
        <span
          className="mt-1 flex gap-1"
          role="img"
          aria-label={`Level ${row.level[0]} of ${row.level[1]}`}
        >
          {Array.from({ length: row.level[1] }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: the steps never reorder.
              key={i}
              className={`h-[0.45rem] flex-1 ${i < (row.level?.[0] ?? 0) ? 'bg-haldi' : 'bg-raat'}`}
            />
          ))}
        </span>
      )}
      <span className="text-dhool hidden text-[1.05rem] leading-snug font-medium group-focus:block">
        {row.note}
      </span>
      {colors && colors.length > 1 && (
        <span className="mt-1.5 hidden gap-1.5 pb-1 group-focus:flex">
          {colors.map((c, i) => (
            // biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: left and right choose a colour from the row itself.
            <span
              key={c}
              onClick={e => {
                e.stopPropagation()
                swatch(row, i)
              }}
              className={`size-[1.7rem] rounded-full ${i === row.swatch ? 'shadow-[0_0_0_0.15rem_var(--color-raat),0_0_0_0.32rem_var(--color-chuna)]' : 'shadow-[0_0_0_0.15rem_var(--color-raat)]'}`}
              style={{ background: c }}
            />
          ))}
        </span>
      )}
    </button>
  )
}

function Panel({ view }: { view: CounterView }) {
  const cash = useGame(s => s.money + s.bank)
  const pad = usePad()
  const list = useRef<HTMLDivElement>(null)
  const drag = useRef<number | null>(null)
  const tab = (n: number) => {
    sound('tab')
    store.send({ do: 'counter', act: 'tab', n })
  }
  const close = () => {
    sound('back')
    store.send({ do: 'counter', act: 'close' })
  }
  const root = useMenu<HTMLDivElement>(a => {
    if (a === 'back') close()
    else if (view.tabs.length > 1 && (a === 'prev' || a === 'next')) tab(a === 'next' ? 1 : -1)
    else if (a === 'left' || a === 'right') {
      const id = (document.activeElement as HTMLElement | null)?.dataset.row
      const row = view.rows.find(r => r.id === id)
      const n = row?.swatches?.length ?? 0
      if (!row || n < 2) return false
      swatch(row, ((row.swatch ?? 0) + (a === 'right' ? 1 : -1) + n) % n)
    } else return false
    return true
  })
  // A new shelf starts at its first row.
  // biome-ignore lint/correctness/useExhaustiveDependencies: focus moves when the shelf changes.
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
    list.current?.scrollTo(0, 0)
  }, [view.tab, view.title])
  useFrame(dt => {
    const x = gamepad()?.axes[2] ?? 0
    if (view.turns && Math.abs(x) > 0.2) store.send({ do: 'counter', act: 'turn', n: x * dt * 3 })
  })
  return (
    <div ref={root} role="dialog" aria-label={view.title} className="absolute inset-0">
      {/* Dragging beside the board turns whatever is on show. */}
      <div
        className="absolute inset-0"
        onPointerDown={e => {
          drag.current = e.clientX
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e => {
          if (drag.current === null || !view.turns) return
          store.send({ do: 'counter', act: 'turn', n: (e.clientX - drag.current) * 0.01 })
          drag.current = e.clientX
        }}
        onPointerUp={() => {
          drag.current = null
        }}
      />
      <div className="board absolute top-[2.4rem] bottom-[2.4rem] left-[2.4rem] flex w-[27rem] animate-[rise_.11s_ease-out] flex-col p-[1.1rem]">
        <header className="flex items-center gap-3 pb-3">
          {view.keeper && (
            <Portrait
              face={view.face === undefined ? faceOf(view.keeper) : CAST[view.face]}
              className="size-[5rem] shrink-0"
            />
          )}
          <div className="min-w-0">
            <h2 className="font-sign text-[1.9rem] leading-none">{view.title}</h2>
            <div className="lean font-sign text-haldi mt-1 text-[1.25rem] leading-none">
              {view.hindi}
            </div>
          </div>
        </header>
        <p
          aria-live="polite"
          className="bg-raat min-h-[3.4rem] px-3 py-2 text-[1.15rem] leading-snug font-medium"
        >
          {view.keeper && <span className="text-haldi font-bold">{view.keeper}: </span>}
          {view.line}
        </p>
        {view.tabs.length > 1 && (
          <div className="mt-3 flex items-center gap-2">
            <button type="button" tabIndex={-1} aria-label="Previous Shelf" onClick={() => tab(-1)}>
              <Cap k="Q" pad="LB" />
            </button>
            <div className="font-sign min-w-0 flex-1 truncate text-center text-[1.45rem] leading-tight">
              {view.tabs[view.tab]}
            </div>
            <button type="button" tabIndex={-1} aria-label="Next Shelf" onClick={() => tab(1)}>
              <Cap k="E" pad="RB" />
            </button>
          </div>
        )}
        <div ref={list} className="scroll mt-2 min-h-0 flex-1">
          {view.rows.map((r, i) => (
            <Row key={r.id} row={r} view={view} cash={cash} first={!i} />
          ))}
        </div>
        <footer className="mt-2 flex items-center gap-4 text-[1.1rem]">
          <span className="figures tight text-haldi flex-1 text-[1.7rem] leading-none font-extrabold">
            {money(cash)}
          </span>
          {view.turns && <span>{pad ? <Cap k="RS" pad="RS" /> : 'Drag'} to turn</span>}
          <button type="button" tabIndex={-1} onClick={close}>
            <Cap k="Esc" pad="B" /> Leave
          </button>
        </footer>
      </div>
    </div>
  )
}

export function Counter() {
  const view = useGame(s => s.desk)
  return view && <Panel view={view} />
}
