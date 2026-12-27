/** Settings rows. Each change applies at once and goes to the game. */
import type { ReactNode } from 'react'
import { store, useGame, type Settings as Values } from '../game/store'
import { sound } from './nav'

function change(p: Partial<Values>) {
  const settings = { ...store.state.settings, ...p }
  store.set({ settings })
  store.send({ do: 'settings', settings })
}

function Row({ label, help, children }: { label: string; help?: string; children: ReactNode }) {
  return (
    <div className="border-nila flex min-h-[3.6rem] items-center gap-6 border-b-2 py-1.5">
      <div className="w-[17rem] shrink-0">
        <div className="text-[1.35rem]">{label}</div>
        {help && <div className="text-dhool text-[1.05rem] leading-tight font-medium">{help}</div>}
      </div>
      <div className="flex min-w-0 flex-1 items-center">{children}</div>
    </div>
  )
}

function Choice<T extends string>({
  label,
  value,
  options,
  onPick,
  first
}: {
  label: string
  value: T
  options: [T, string][]
  onPick: (v: T) => void
  first?: boolean
}) {
  return (
    <fieldset aria-label={label} className="flex gap-2">
      {options.map(([v, name]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          data-start={first && v === value ? '' : undefined}
          className={`focusable min-w-[6.5rem] px-4 py-1.5 text-[1.25rem] ${v === value ? 'bg-haldi text-raat' : 'bg-raat text-dhool'}`}
          onClick={() => {
            onPick(v)
            sound('ok')
          }}
        >
          {name}
        </button>
      ))}
    </fieldset>
  )
}

const Switch = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => (
  <Choice
    label={label}
    value={on ? 'on' : 'off'}
    options={[
      ['off', 'Off'],
      ['on', 'On']
    ]}
    onPick={v => set(v === 'on')}
  />
)

function Slider({ label, value, set }: { label: string; value: number; set: (v: number) => void }) {
  const percent = Math.round(value * 100)
  return (
    <>
      <input
        type="range"
        aria-label={label}
        min={0}
        max={100}
        step={5}
        value={percent}
        onChange={e => set(Number(e.target.value) / 100)}
        className="range focusable w-[19rem]"
        style={{ '--fill': `${percent}%` } as React.CSSProperties}
      />
      <span className="figures ml-5 w-[3rem] text-right text-[1.3rem] font-extrabold">
        {percent}
      </span>
    </>
  )
}

export function Settings() {
  const s = useGame(g => g.settings)
  return (
    <div className="grid grid-cols-2 gap-x-[4rem] max-[1100px]:grid-cols-1">
      <section>
        <h3 className="font-sign text-haldi mb-1 text-[1.7rem]">Picture</h3>
        <Row label="Graphics quality" help="Lower it if driving feels choppy">
          <Choice
            first
            label="Graphics quality"
            value={s.quality}
            options={[
              ['low', 'Low'],
              ['medium', 'Medium'],
              ['high', 'High']
            ]}
            onPick={quality => change({ quality })}
          />
        </Row>
        <Row label="Subtitles">
          <Switch label="Subtitles" on={s.subtitles} set={subtitles => change({ subtitles })} />
        </Row>
        <Row label="Funny commentary" help="A cartoon voice jokes about what you do">
          <Choice
            label="Funny commentary"
            value={s.commentary}
            options={[
              ['off', 'Off'],
              ['some', 'Sometimes'],
              ['all', 'Non-Stop']
            ]}
            onPick={commentary => change({ commentary })}
          />
        </Row>
        <Row label="Swearing" help="Mild words when people lose their temper">
          <Switch label="Swearing" on={s.curses} set={curses => change({ curses })} />
        </Row>
        <Row label="Enemy health bars" help="Shown over whoever you hit or aim at">
          <Switch label="Enemy health bars" on={s.foeBars} set={foeBars => change({ foeBars })} />
        </Row>
        <Row label="Frame rate counter">
          <Switch label="Frame rate counter" on={s.showFps} set={showFps => change({ showFps })} />
        </Row>
        <h3 className="font-sign text-haldi mt-6 mb-1 text-[1.7rem]">Camera</h3>
        <Row label="Look sensitivity">
          <Slider
            label="Look sensitivity"
            value={s.sensitivity}
            set={sensitivity => change({ sensitivity })}
          />
        </Row>
        <Row label="Invert vertical look" help="Push up to look down">
          <Switch
            label="Invert vertical look"
            on={s.invertY}
            set={invertY => change({ invertY })}
          />
        </Row>
        <Row label="Camera shake" help="From crashes, shots, and rough roads">
          <Slider label="Camera shake" value={s.shake} set={shake => change({ shake })} />
        </Row>
        <h3 className="font-sign text-haldi mt-6 mb-1 text-[1.7rem]">Controller</h3>
        <Row label="Vibration">
          <Switch label="Vibration" on={s.vibration} set={vibration => change({ vibration })} />
        </Row>
      </section>
      <section>
        <h3 className="font-sign text-haldi mb-1 text-[1.7rem]">Sound</h3>
        <Row label="Overall volume">
          <Slider label="Overall volume" value={s.master} set={master => change({ master })} />
        </Row>
        <Row label="Radio and music">
          <Slider label="Radio and music" value={s.music} set={music => change({ music })} />
        </Row>
        <Row label="Effects">
          <Slider label="Effects" value={s.effects} set={effects => change({ effects })} />
        </Row>
      </section>
    </div>
  )
}
