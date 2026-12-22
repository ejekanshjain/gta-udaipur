/** The weapon wheel, drawn as an open lotus with one petal per weapon. */

import { useEffect, useRef, useState } from 'react'
import { gamepad } from '../game/gamepad'
import { store, useGame, type WeaponId } from '../game/store'
import { useFrame } from './frame'
import { WeaponArt } from './icons'
import { sound } from './nav'
import { WEAPON_NAMES } from './text'

const ORDER: WeaponId[] = ['fists', 'lathi', 'pistol', 'shotgun', 'smg']
const PETAL =
  'M0 -88C-30 -104 -84 -146 -82 -190C-80 -222 -34 -236 0 -272C34 -236 80 -222 82 -190C84 -146 30 -104 0 -88Z'
const STEP = 360 / ORDER.length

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
  chosen.current = pick
  const owned = (id: WeaponId) => weapons.find(w => w.id === id)

  useAim((x, y) => {
    const a = (Math.atan2(x, -y) * 180) / Math.PI
    const id = ORDER[Math.round(((a + 360) % 360) / STEP) % ORDER.length]
    if (id === chosen.current || !owned(id)) return
    setPick(id)
    sound('move')
  })
  // Letting go of the key closes the wheel and equips the petal you point at.
  useEffect(
    () => () => {
      if (chosen.current !== store.state.weapon)
        store.send({ do: 'pickWeapon', id: chosen.current })
    },
    []
  )

  const w = owned(pick)
  return (
    <div className="bg-raat/55 absolute inset-0 grid animate-[appear_.12s] place-items-center">
      <div className="relative size-[39rem] max-h-[94vh] max-w-[94vh]">
        <svg viewBox="-280 -280 560 560" className="size-full" aria-hidden="true">
          {ORDER.map((id, i) => {
            const on = id === pick
            const have = owned(id)
            return (
              <g key={id} transform={`rotate(${i * STEP}) ${on ? 'translate(0 -8)' : ''}`}>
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
          <circle r="94" fill="#0b1034" />
          <circle r="86" fill="none" stroke="#ffb91f" strokeWidth="2.500" />
        </svg>
        {ORDER.map((id, i) => {
          const a = (i * STEP * Math.PI) / 180
          return (
            <div
              key={id}
              className="absolute w-[8.20rem] -translate-1/2"
              style={{ left: `${50 + Math.sin(a) * 31.5}%`, top: `${50 - Math.cos(a) * 31.5}%` }}
            >
              <WeaponArt
                id={id}
                className={owned(id) ? 'text-chuna w-full' : 'text-dhool w-full opacity-35'}
              />
            </div>
          )
        })}
        <div className="absolute inset-0 grid place-content-center text-center">
          <div className="font-sign text-[1.90rem] leading-none">{WEAPON_NAMES[pick].name}</div>
          <div className="text-haldi mt-1 text-[1.30rem] leading-tight">
            {WEAPON_NAMES[pick].hindi}
          </div>
          {w && (w.clip > 0 || w.spare > 0) && (
            <div className="figures tight mt-1 text-[1.50rem] leading-none font-extrabold">
              {w.clip} / {w.spare}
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
