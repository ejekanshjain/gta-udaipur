/** What you can say to the person in front of you. */
import { useGame } from '../game/store'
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
