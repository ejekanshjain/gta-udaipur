/** The weapon wheel, drawn as an open lotus with one petal per class. */

import { useEffect, useRef, useState } from 'react'
import { gamepad } from '../game/gamepad'
import { store, useGame, type WeaponId } from '../game/store'
import { CLASSES, inClass, isMelee, spec, type WeaponClass } from '../game/weapons/data'
import { useFrame } from './frame'
import { WeaponArt } from './icons'
import { sound } from './nav'

const PETAL =
  'M0 -92C-26 -108 -68 -140 -68 -186C-66 -222 -28 -238 0 -272C28 -238 66 -222 68 -186C68 -140 26 -108 0 -92Z'
const STEP = 360 / CLASSES.length
const CLASS_NAMES: Record<WeaponClass, string> = {
  melee: 'Melee',
  handgun: 'Handguns',
  smg: 'Submachine Guns',
  shotgun: 'Shotguns',
  rifle: 'Rifles',
  sniper: 'Scoped Rifles',
  thrown: 'Thrown',
  heavy: 'Heavy'
}

/** The last weapon you chose in each class, kept while the wheel is closed. */
const recent = new Map<WeaponClass, WeaponId>()

/** Tracks a direction from mouse movement, the mouse position, or the right stick. */
export function useAim(onAim: (x: number, y: number) => void) {
  const v = useRef({ x: 0, y: 0 })
  const latest = useRef(onAim)
  latest.current = onAim
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const p = v.current
      if (document.pointerLockElement) {
        p.x += e.movementX
        p.y += e.movementY
        const l = Math.hypot(p.x, p.y)
        if (l > 90) {
          p.x *= 90 / l
          p.y *= 90 / l
        }
      } else {
        p.x = e.clientX - innerWidth / 2
        p.y = e.clientY - innerHeight / 2
      }
      if (Math.hypot(p.x, p.y) > 28) latest.current(p.x, p.y)
    }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [])
  useFrame(() => {
    const p = gamepad()
    if (p && Math.hypot(p.axes[2], p.axes[3]) > 0.5) latest.current(p.axes[2], p.axes[3])
  })
}

function Wheel() {
  const weapons = useGame(s => s.weapons)
  const current = useGame(s => s.weapon)
  const [pick, setPick] = useState<WeaponId>(current)
  const chosen = useRef(pick)
  const owned = (id: WeaponId) => weapons.find(w => w.id === id)
  const mine = (c: WeaponClass) => inClass(c).filter(owned)
  /** The weapon a petal shows: the last one you used there, or the first you own. */
  const face = (c: WeaponClass) => {
    if (spec(pick).class === c) return pick
    const list = mine(c)
    const last = recent.get(c)
    return last && list.includes(last) ? last : list[0]
  }

  const choose = (id: WeaponId | undefined) => {
    if (!id || id === chosen.current) return
    chosen.current = id
    recent.set(spec(id).class, id)
    setPick(id)
    sound('move')
  }
  const step = (d: number) => {
    const list = mine(spec(chosen.current).class)
    choose(list[(list.indexOf(chosen.current) + d + list.length) % list.length])
  }
  const turn = useRef(step)
  turn.current = step

  useAim((x, y) => {
    const a = (Math.atan2(x, -y) * 180) / Math.PI
    const c = CLASSES[Math.round(((a + 360) % 360) / STEP) % CLASSES.length]
    if (c !== spec(chosen.current).class) choose(face(c))
  })
  useEffect(() => {
    recent.set(spec(chosen.current).class, chosen.current)
    const roll = (e: WheelEvent) => turn.current(Math.sign(e.deltaY))
    const key = (e: KeyboardEvent) => {
      if (e.code === 'KeyQ' || e.code === 'ArrowLeft') turn.current(-1)
      if (e.code === 'KeyE' || e.code === 'ArrowRight') turn.current(1)
    }
    window.addEventListener('wheel', roll, { passive: true })
    window.addEventListener('keydown', key)
    // Letting go of the key closes the wheel and equips the petal you point at.
    return () => {
      window.removeEventListener('wheel', roll)
      window.removeEventListener('keydown', key)
      if (chosen.current !== store.state.weapon)
        store.send({ do: 'pickWeapon', id: chosen.current })
    }
  }, [])
  // The triggers step through a class, as nothing fires while the wheel is open.
  const pulled = useRef(true)
  useFrame(() => {
    const p = gamepad()
    if (!p) return
    const d = (p.buttons[7]?.value > 0.5 ? 1 : 0) - (p.buttons[6]?.value > 0.5 ? 1 : 0)
    if (d && !pulled.current) turn.current(d)
    pulled.current = d !== 0
  })

  const w = owned(pick)
  const s = spec(pick)
  const list = mine(s.class)
  return (
    <div className="bg-raat/55 absolute inset-0 grid animate-[appear_.12s] place-items-center">
      <div className="relative size-[44rem] max-h-[96vh] max-w-[96vh]">
        <svg viewBox="-280 -280 560 560" className="size-full" aria-hidden="true">
          {CLASSES.map((c, i) => {
            const on = c === s.class
            const have = mine(c).length > 0
            return (
              <g key={c} transform={`rotate(${i * STEP}) ${on ? 'translate(0 -8)' : ''}`}>
                <path
                  d={PETAL}
                  fill={on ? '#ff2f7d' : have ? '#26388c' : '#15205c'}
                  opacity={have ? 1 : 0.75}
                  stroke="#0b1034"
                  strokeWidth="7"
                  strokeLinejoin="round"
                />
                <path
                  d={PETAL}
                  transform="translate(0 -28) scale(.84)"
                  fill="none"
                  stroke={on ? '#ffb91f' : have ? '#8f9be0' : '#3a4790'}
                  strokeWidth="2.4"
                />
              </g>
            )
          })}
          <circle r="104" fill="#0b1034" />
          <circle r="96" fill="none" stroke="#ffb91f" strokeWidth="2.500" />
        </svg>
        {CLASSES.map((c, i) => {
          const a = (i * STEP * Math.PI) / 180
          const id = face(c)
          const have = id && owned(id)
          const count = mine(c).length
          return (
            <div
              key={c}
              className="absolute grid w-[7.4rem] -translate-1/2 justify-items-center"
              style={{ left: `${50 + Math.sin(a) * 33.5}%`, top: `${50 - Math.cos(a) * 33.5}%` }}
            >
              <WeaponArt
                id={id ?? inClass(c)[0]}
                fitted={have ? have.fitted : undefined}
                paint={have ? have.paint : undefined}
                className={have ? 'text-chuna w-full' : 'text-dhool w-full opacity-25'}
              />
              {have && !isMelee(id) && (
                <span className="inked figures tight text-[1.15rem] leading-none font-extrabold">
                  {have.clip + have.spare}
                </span>
              )}
              {count > 1 && (
                <span className="mt-1 flex gap-1" aria-hidden="true">
                  {mine(c).map(m => (
                    <i
                      key={m}
                      className={`size-[0.42rem] rotate-45 ${m === id ? 'bg-haldi' : 'bg-chuna/45'}`}
                    />
                  ))}
                </span>
              )}
            </div>
          )
        })}
        <div className="absolute inset-0 grid place-content-center justify-items-center text-center">
          <div className="text-dhool text-[1rem] leading-none font-semibold">
            {CLASS_NAMES[s.class]}
          </div>
          <div className="font-sign mt-1 max-w-[11rem] text-[1.6rem] leading-[1.05]">{s.name}</div>
          <div className="text-haldi mt-1 text-[1.2rem] leading-tight">{s.hindi}</div>
          {w && s.clip > 0 && (
            <div className="figures tight mt-1 text-[1.4rem] leading-none font-extrabold">
              {s.class === 'thrown' || s.action === 'belt'
                ? w.clip + w.spare
                : `${w.clip} / ${w.spare}`}
            </div>
          )}
          {list.length > 1 && (
            <div className="text-dhool mt-1.5 text-[0.95rem] leading-none font-medium">
              Scroll for {list.length - 1} more
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function WeaponWheel() {
  return useGame(s => s.wheelOpen) ? <Wheel /> : null
}
