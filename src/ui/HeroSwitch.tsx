/** Two palace windows, one for each hero. Release the key to switch. */
import { useEffect, useRef, useState } from 'react'
import { type HeroId, store, useGame } from '../game/store'
import { sound } from './nav'
import { FACES, Portrait } from './Portrait'
import { HEROES } from './text'
import { useAim } from './WeaponWheel'

const IDS: HeroId[] = ['veer', 'meera']
/** A cusped window, as a clip in percent of the box. */
const WINDOW =
  'path("M0 420V132C0 84 34 66 62 66C64 40 104 34 150 0C196 34 236 40 238 66C266 66 300 84 300 132V420Z")'

function Overlay() {
  const hero = useGame(s => s.hero)
  const [pick, setPick] = useState<HeroId>(hero)
  const chosen = useRef(pick)
  chosen.current = pick
  const choose = (id: HeroId) => {
    if (id === chosen.current) return
    setPick(id)
    sound('move')
  }
  useAim(x => choose(x < 0 ? 'veer' : 'meera'))
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') setPick('veer')
      if (e.code === 'ArrowRight' || e.code === 'KeyD') setPick('meera')
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      // Letting go of the key closes the overlay and switches to the window you point at.
      if (chosen.current !== store.state.hero) store.send({ do: 'switchHero', id: chosen.current })
    }
  }, [])
  return (
    <div className="bg-raat/70 absolute inset-0 grid animate-[appear_.12s] place-items-center">
      <div
        className="flex items-end gap-[48px]"
        style={{ zoom: Math.max(0.62, innerHeight / 900) }}
      >
        {IDS.map(id => {
          const h = HEROES[id]
          const on = id === pick
          return (
            <div key={id} className="w-[300px]">
              <div
                className="relative h-[420px] transition-transform duration-150"
                style={{ transform: on ? 'none' : 'translateY(1.2rem) scale(.92)' }}
              >
                <div
                  className="absolute inset-0"
                  style={{ clipPath: WINDOW, background: on ? h.color : '#3a4790' }}
                />
                <div
                  className="absolute inset-0 scale-[.955]"
                  style={{
                    clipPath: WINDOW,
                    filter: on ? undefined : 'saturate(.35) brightness(.55)'
                  }}
                >
                  <Portrait
                    face={FACES[id]}
                    flip={id === 'meera'}
                    className="bg-nila absolute bottom-0 left-[-60px] h-[420px] w-[420px]"
                  />
                </div>
              </div>
              <div className={on ? 'mt-3 text-center' : 'mt-3 text-center opacity-55'}>
                <div className="flex items-baseline justify-center gap-3">
                  <span className="inked font-sign text-[48px] leading-none">{h.name}</span>
                  <span
                    className="inked lean font-sign text-[35.2px] leading-none"
                    style={{ color: h.color }}
                  >
                    {h.hindi}
                  </span>
                </div>
                <div className="inked mt-1 text-[18.4px]">{h.trade}</div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function HeroSwitch() {
  return useGame(s => s.heroOpen) ? <Overlay /> : null
}
