/** The robbery board on the garage wall: two ways in, three jobs to fill, and what it all costs. */
import { useState } from 'react'
import {
  APPROACHES,
  type Approach,
  handOf,
  type Plan,
  ROLES,
  type Role,
  share,
  TAKE
} from '../game/missions/plan'
import { store, useGame } from '../game/store'
import { Cap } from './Keys'
import { sound, useMenu } from './nav'
import { BigButton } from './Pause'
import { faceOf, Portrait } from './Portrait'
import { Frieze } from './Skyline'
import { money } from './text'

/** A sketch of the yard from above, with the way in marked in pink. */
function Sketch({ way }: { way: Approach }) {
  return (
    <svg viewBox="0 0 200 120" className="w-full" aria-hidden="true">
      <rect width="200" height="120" fill="#f3e3c3" />
      <g fill="none" stroke="#26388c" strokeWidth="3">
        <path d="M150 46V12H20V60M20 72V108H150V74" />
        <path d="M34 22h44v36H34zM34 40h44M56 22v36" strokeWidth="1.600" />
        <path d="M30 80h26v20H30z" fill="#e9b7a0" />
      </g>
      <path d="M176 0v120M190 0v120" stroke="#8b8577" strokeWidth="2" strokeDasharray="8 5" />
      {way === 'quiet' ? (
        <g fill="none" stroke="#e0287a" strokeWidth="4" strokeLinecap="round">
          <path d="M182 60H122" />
          <path d="M112 64c-14 26-26 30-50 28" strokeDasharray="1 8" />
        </g>
      ) : (
        <g fill="none" stroke="#e0287a" strokeWidth="6" strokeLinejoin="round">
          <path d="M192 60H92M106 48L90 60l16 12" />
          <path d="M150 38l-6 9M158 40l2 8M150 82l-6-9" strokeWidth="3" />
        </g>
      )}
      <path d="M36 84l10 10M46 84l-10 10" stroke="#c4271b" strokeWidth="4" />
    </svg>
  )
}

export function PlanBoard() {
  const spared = useGame(s => s.plan?.munna ?? false)
  const [plan, setPlan] = useState<Plan>(() => store.state.plan?.plan as Plan)
  const root = useMenu<HTMLDivElement>(a => {
    // The robbery needs a plan, so the only way out is through the button.
    if (a !== 'back') return false
    root.current?.querySelector<HTMLElement>('[data-done] button')?.focus()
    return true
  })
  const cuts = (Object.keys(ROLES) as Role[]).reduce((n, r) => n + handOf(plan, r).cut, 0)
  return (
    <div
      ref={root}
      role="dialog"
      aria-label="Plan the robbery"
      className="bg-neel absolute inset-0 animate-[appear_.09s]"
    >
      <Frieze className="absolute inset-x-0 bottom-[3.4rem] h-[13rem] w-full" />
      <header className="bg-raat absolute inset-x-0 top-0">
        <div className="flex h-[4.9rem] items-center justify-between px-[4rem]">
          <h2 className="font-sign text-[2.3rem] leading-none">The Board</h2>
          <p className="text-dhool text-[1.2rem]">Singhal Lake Resort, site office</p>
        </div>
        <div className="leheriya h-[0.75rem]" />
      </header>
      <div className="scroll absolute inset-x-[4rem] top-[6.8rem] bottom-[4.4rem] flex gap-[3rem] p-1">
        <section className="w-[25rem] shrink-0 max-[1100px]:w-[20rem]">
          <h3 className="font-sign text-haldi mb-2 text-[1.7rem]">The Way In</h3>
          <div className="flex flex-col gap-3">
            {(Object.keys(APPROACHES) as Approach[]).map((id, i) => {
              const on = plan.approach === id
              const a = APPROACHES[id]
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={on}
                  data-start={i === 0 ? '' : undefined}
                  className={`focusable flex gap-3 p-2.5 text-left ${on ? 'bg-haldi text-raat' : 'bg-raat'}`}
                  onClick={() => {
                    setPlan({ ...plan, approach: id })
                    sound('ok')
                  }}
                >
                  <span className="w-[9rem] shrink-0 -rotate-2 self-start border-4 border-white shadow-md">
                    <Sketch way={id} />
                  </span>
                  <span>
                    <span className="font-sign block text-[1.45rem] leading-tight">{a.name}</span>
                    <span className="block text-[1.05rem] leading-snug font-medium">{a.about}</span>
                    <span className="mt-1 block text-[1rem] font-extrabold">Needs: {a.needs}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
        <section className="min-w-0 flex-1">
          <h3 className="font-sign text-haldi mb-2 text-[1.7rem]">The Crew</h3>
          <div className="flex flex-col gap-3">
            {(Object.keys(ROLES) as Role[]).map(r => (
              <fieldset key={r} aria-label={ROLES[r].name} className="flex items-stretch gap-3">
                <div className="flex w-[7.5rem] shrink-0 items-center text-[1.25rem]">
                  {ROLES[r].name}
                </div>
                {ROLES[r].hands.map(h => {
                  const on = handOf(plan, r).id === h.id
                  const away = h.id === 'munna' && !spared
                  return (
                    <button
                      key={h.id}
                      type="button"
                      aria-pressed={on}
                      disabled={away}
                      className={`focusable flex flex-1 items-center gap-3 p-2 text-left ${on ? 'bg-haldi text-raat' : 'bg-raat'} disabled:opacity-50`}
                      onClick={() => {
                        setPlan({ ...plan, crew: { ...plan.crew, [r]: h.id } })
                        sound('ok')
                      }}
                    >
                      <Portrait face={faceOf(h.name)} className="size-[4.6rem] shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-[1.3rem] leading-tight">{h.name}</span>
                        <span className="block text-[1rem] leading-snug font-medium">
                          {away ? 'You handed him to the police. He is still upset.' : h.about}
                        </span>
                        <span className="figures mt-0.5 flex items-center gap-2 text-[1rem] font-extrabold">
                          {Math.round(h.cut * 100)}% cut
                          <span
                            className="flex gap-1"
                            role="img"
                            aria-label={`Skill ${Math.round(h.skill * 5)} of 5`}
                          >
                            {[1, 2, 3, 4, 5].map(n => (
                              <span
                                key={n}
                                className={`size-[0.6rem] rotate-45 ${n <= Math.round(h.skill * 5) ? 'bg-rani' : on ? 'bg-raat/25' : 'bg-nila'}`}
                              />
                            ))}
                          </span>
                        </span>
                      </span>
                    </button>
                  )
                })}
              </fieldset>
            ))}
          </div>
          <div className="bg-raat mt-4 flex items-center gap-8 px-5 py-3">
            {(
              [
                ['In the safe', money(TAKE)],
                ['Crew takes', `${Math.round(cuts * 100)}%`],
                ['Your share', money(share(plan))]
              ] as const
            ).map(([label, value], i) => (
              <div key={label}>
                <div className="text-dhool text-[1.1rem]">{label}</div>
                <div
                  className={`figures tight text-[1.9rem] leading-tight font-extrabold ${i === 2 ? 'text-haldi' : ''}`}
                >
                  {value}
                </div>
              </div>
            ))}
            <div className="ml-auto" data-done>
              <BigButton onClick={() => store.send({ do: 'plan', plan })}>
                Lock In the Plan
              </BigButton>
            </div>
          </div>
        </section>
      </div>
      <footer className="bg-raat absolute inset-x-0 bottom-0 flex h-[3.4rem] items-center px-[2rem] text-[1.15rem]">
        <Cap k="Enter" /> Select
      </footer>
    </div>
  )
}
