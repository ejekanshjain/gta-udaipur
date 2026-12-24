/** The Cheats page of the pause menu, and the dialler on the phone. */
import { useEffect, useState } from 'react'
import { buttonsFor, byNumber, CHEATS, dial } from '../game/codes'
import { store, useGame } from '../game/store'
import { PadCap } from './Keys'
import { sound, usePad } from './nav'

const GROUPS = [...new Set(CHEATS.map(c => c.group))]
/** Splits a long number into groups of three, so you can read it while dialling. */
const spaced = (n: string) => n.replace(/(...)(?=.)/g, '$1 ')

export function Cheats() {
  const { found, on, reveal, used } = useGame(s => s.cheats)
  const pad = usePad()
  const known = (code: string) => reveal || found.includes(code)
  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-x-8 gap-y-2">
        <p className="max-w-[44rem] text-[1.25rem] leading-snug font-medium">
          Type a code during play, dial it in the Jugaad app, or press its buttons on a controller.
          A mission or activity you use one in gives no medal.
        </p>
        <button
          type="button"
          data-start=""
          aria-pressed={reveal}
          onClick={() => {
            sound('ok')
            store.send({ do: 'revealCheats', on: !reveal })
          }}
          className={`focusable ml-auto px-5 py-1.5 text-[1.25rem] ${reveal ? 'bg-haldi text-raat' : 'bg-raat text-chuna'}`}
        >
          {reveal ? 'Hide Unknown Codes' : 'Reveal All Codes'}
        </button>
      </div>
      <p className="figures text-dhool mb-2 text-[1.1rem]">
        {found.length} of {CHEATS.length} discovered. Used {used} {used === 1 ? 'time' : 'times'} in
        this save.
      </p>
      <div className="scroll min-h-0 flex-1 columns-2 gap-x-[3rem] max-[1150px]:columns-1">
        {GROUPS.map(g => (
          <section key={g} className="mb-5">
            <h3 className="font-sign text-haldi mb-1 break-after-avoid text-[1.7rem] leading-none">
              {g}
            </h3>
            {CHEATS.filter(c => c.group === g).map(c => {
              const show = known(c.code)
              const live = on.includes(c.code)
              return (
                <button
                  key={c.code}
                  type="button"
                  disabled={!show}
                  onClick={() => store.send({ do: 'cheat', code: c.code })}
                  className="ribbon border-nila flex w-full break-inside-avoid items-center gap-3 border-b-2 py-1.5 pr-3 pl-2 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[1.15rem] ${show ? '' : 'text-dhool'}`}>
                      {show ? c.name : 'Not Discovered'}
                      {live && <span className="ml-2 text-[1rem] text-[#4be3b4]">On</span>}
                    </span>
                    {show && (
                      <span className="figures text-dhool block text-[0.95rem] leading-tight">
                        {spaced(dial(c.code))}
                      </span>
                    )}
                  </span>
                  {show &&
                    (pad ? (
                      <span className="flex shrink-0 gap-1 text-[0.8rem]">
                        {buttonsFor(c.code).map((b, i) => (
                          // biome-ignore lint/suspicious/noArrayIndexKey: a sequence repeats buttons and never changes.
                          <PadCap key={i} k={b} />
                        ))}
                      </span>
                    ) : (
                      <span className="text-haldi shrink-0 text-[1.1rem] font-extrabold tracking-wide">
                        {c.code}
                      </span>
                    ))}
                </button>
              )
            })}
          </section>
        ))}
      </div>
    </div>
  )
}

const KEYS = [
  ['1', ''],
  ['2', 'ABC'],
  ['3', 'DEF'],
  ['4', 'GHI'],
  ['5', 'JKL'],
  ['6', 'MNO'],
  ['7', 'PQRS'],
  ['8', 'TUV'],
  ['9', 'WXYZ'],
  ['*', ''],
  ['0', ''],
  ['#', '']
] as const

/** A keypad for codes. Dial a code by the letters on the keys, or type it. */
export function Dialler() {
  const [text, setText] = useState('')
  const known = byNumber(text)
  const press = (k: string) => {
    sound('move')
    setText(t => (t + k).slice(0, 14))
  }
  const call = () => {
    if (!text) return
    store.send({ do: 'cheat', code: text })
  }
  // The number row and letters dial too. Capture runs before the menu takes W, A, S, D, Q, and E.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const letter = /^Key([A-Z])$/.exec(e.code)?.[1]
      const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code)?.[1]
      if (letter || digit) setText(t => (t + (digit ?? dial(letter ?? ''))).slice(0, 14))
      else if (e.code === 'Backspace' && text) setText(t => t.slice(0, -1))
      else return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [text])
  return (
    <div className="flex h-full flex-col px-4 pb-3">
      <output className="figures tight flex min-h-[4.4rem] flex-col justify-center text-center text-[1.65rem] leading-tight font-extrabold">
        {text ? spaced(text) : <span className="text-dhool text-[1.1rem]">Dial a code</span>}
        {known && <span className="text-[1rem] text-[#4be3b4]">{known.name}</span>}
      </output>
      <div className="grid flex-1 grid-cols-3 gap-2">
        {KEYS.map(([k, letters], i) => (
          <button
            key={k}
            type="button"
            data-start={i === 4 ? '' : undefined}
            onClick={() => press(k)}
            className="focusable bg-neel grid place-content-center text-center"
          >
            <span className="figures text-[1.6rem] leading-none font-extrabold">{k}</span>
            <span className="text-dhool h-[0.9rem] text-[0.8rem] leading-none font-bold">
              {letters}
            </span>
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setText(t => t.slice(0, -1))}
          className="focusable bg-nila py-2 text-[1.15rem]"
        >
          Delete
        </button>
        <button
          type="button"
          onClick={call}
          className="focusable text-raat bg-[#4be3b4] py-2 text-[1.15rem] font-extrabold"
        >
          Call
        </button>
      </div>
    </div>
  )
}
