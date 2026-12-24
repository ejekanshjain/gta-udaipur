/** What you can say to the person in front of you. */
import { useEffect, useRef, useState } from 'react'
import { useGame } from '../game/store'
import { Cap } from './Keys'

/** One line at the edge: the answer {E} gives now. The whole list opens while you go through it. */
export function TalkMenu() {
  const talk = useGame(s => (s.prompt.includes('{E}') ? null : s.talk))
  const at = talk?.at ?? 0
  const who = talk?.who ?? ''
  const last = useRef({ at, who })
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const moved = last.current.who === who && last.current.at !== at
    last.current = { at, who }
    setOpen(moved)
    if (!moved) return
    const t = setTimeout(() => setOpen(false), 2500)
    return () => clearTimeout(t)
  }, [at, who])
  if (!talk) return null
  return (
    <div className="absolute right-[1.2rem] bottom-[8.5rem] flex animate-[appear_.15s] flex-col items-end gap-1 text-[1rem] leading-none">
      <div className="inked text-dhool text-[0.9rem]">{talk.who}</div>
      {talk.options.map((o, i) =>
        i === talk.at ? (
          <div key={o.act} className="flex items-center gap-1.5">
            <span className="inked text-haldi">{o.label}</span>
            <Cap k="E" />
            {talk.options.length > 1 && <Cap k="Q" />}
          </div>
        ) : (
          open && (
            <div key={o.act} className="inked opacity-80">
              {o.label}
            </div>
          )
        )
      )}
    </div>
  )
}
