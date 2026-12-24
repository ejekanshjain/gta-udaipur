/** What you can say to the person in front of you, and the words that float over people you overhear. */
import { useRef } from 'react'
import { useGame } from '../game/store'
import { BUBBLES } from '../game/talk/bubbles'
import { useFrame } from './frame'
import { Cap } from './Keys'

/** A short list beside the hero. The marked row carries the button that says it. */
export function TalkMenu() {
  const talk = useGame(s => (s.prompt.includes('{E}') ? null : s.talk))
  if (!talk) return null
  return (
    <div className="absolute right-[1.60rem] bottom-[9.50rem] flex w-[17rem] animate-[rise_.15s] flex-col items-end gap-[0.30rem]">
      <div className="inked font-sign text-[1.45rem] leading-none">{talk.who}</div>
      {talk.options.map((o, i) => {
        const on = i === talk.at
        return (
          <div
            key={o.act}
            className={`flex items-center gap-2 text-[1.35rem] leading-none transition-transform duration-100 ${on ? 'text-haldi' : 'translate-x-0 opacity-85'}`}
          >
            <span className="inked">{o.label}</span>
            <span className="grid w-[2.40rem] place-items-center">
              {on ? (
                <Cap k="E" />
              ) : i === (talk.at + 1) % talk.options.length ? (
                <Cap k="Q" />
              ) : null}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/** Speech over heads. The game places the bubbles, and this only moves the elements. */
export function Bubbles() {
  const on = useGame(s => s.settings.subtitles)
  const els = useRef<(HTMLDivElement | null)[]>([])
  const ids = useRef(BUBBLES.map(() => 0))
  useFrame(() => {
    for (let i = 0; i < BUBBLES.length; i++) {
      const b = BUBBLES[i]
      const el = els.current[i]
      if (!el) continue
      if (b.id !== ids.current[i]) {
        ids.current[i] = b.id
        const [who, text, en] = el.children as unknown as HTMLElement[]
        who.textContent = b.who
        text.textContent = b.text
        en.textContent = b.en
      }
      const o = b.id ? b.alpha.toFixed(2) : '0'
      if (el.style.opacity !== o) el.style.opacity = o
      if (o === '0' || o === '0.00') continue
      el.style.transform = `translate(${(b.x * innerWidth).toFixed(1)}px, ${(b.y * innerHeight).toFixed(1)}px) translate(-50%, -100%)`
    }
  })
  if (!on) return null
  return BUBBLES.map((_, i) => (
    <div
      // biome-ignore lint/suspicious/noArrayIndexKey: this is a fixed pool of bubbles.
      key={i}
      ref={el => {
        els.current[i] = el
      }}
      className="inked absolute top-0 left-0 w-max max-w-[19rem] text-center leading-[1.15] opacity-0 will-change-transform"
    >
      <div className="text-[0.95rem] font-extrabold text-[#5fe0d2]" />
      <div className="text-[1.20rem] text-balance" />
      <div className="text-dhool text-[1rem] text-balance" />
    </div>
  ))
}

/** The commentator's joke, on a crooked paper sign. */
export function Joke() {
  const joke = useGame(s => (s.settings.subtitles ? s.joke : null))
  if (!joke) return null
  return (
    <div className="absolute inset-x-0 top-[13%] flex justify-center">
      <div
        key={joke.id}
        className="bg-haldi text-raat max-w-[34rem] -rotate-2 animate-[stamp_.22s] px-[1.40rem] py-[0.70rem] text-center shadow-[0.30rem_0.30rem_0_var(--color-rani),0.30rem_0.30rem_0_0.16rem_var(--color-raat)] outline-[0.18rem] outline-[#0b1034]"
      >
        <div className="text-[1.65rem] leading-[1.15] font-extrabold text-balance">{joke.text}</div>
        <div className="mt-[0.15rem] text-[1.10rem] leading-[1.15] text-balance opacity-75">
          {joke.en}
        </div>
      </div>
    </div>
  )
}
