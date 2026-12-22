/** The loading screen: a painting of the lake, a tip, and a leheriya progress ribbon. */
import { useEffect, useState } from 'react'
import { useGame } from '../game/store'
import { Keyed } from './Keys'
import { Logo } from './Logo'
import { Skyline } from './Skyline'
import { TIPS } from './text'

export function Loading() {
  const { label, done } = useGame(s => s.loading)
  const [i, setI] = useState(() => Math.floor(Math.random() * TIPS.length))
  useEffect(() => {
    const t = setInterval(() => setI(n => (n + 1) % TIPS.length), 6500)
    return () => clearInterval(t)
  }, [])
  const tip = TIPS[i]
  const percent = Math.round(Math.max(0, Math.min(1, done)) * 100)
  return (
    <div className="bg-raat absolute inset-0">
      <Skyline className="absolute inset-0 size-full" />
      <Logo className="absolute top-[2.2rem] left-[2.6rem] h-[17rem]" />
      <div className="absolute right-[2.6rem] bottom-[5.2rem] w-[33rem] max-w-[52vw] text-right">
        <div key={i} className="animate-[rise_.4s]">
          <span className="inked lean font-sign text-haldi text-[2.3rem] leading-none">
            {tip.hindi}
          </span>
          <p className="inked mt-1.5 text-[1.5rem] leading-[1.28] text-balance">
            <Keyed text={tip.text} />
          </p>
        </div>
      </div>
      <div className="bg-raat absolute inset-x-0 bottom-0">
        <div className="flex items-baseline justify-between px-[2.6rem] py-1.5 text-[1.2rem]">
          <span role="status">{label}</span>
          <span className="figures tight text-[1.6rem] font-extrabold">{percent}%</span>
        </div>
        <div
          className="bg-neel h-[1.1rem]"
          role="progressbar"
          aria-label="Loading"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="leheriya h-full transition-[width] duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </div>
  )
}
