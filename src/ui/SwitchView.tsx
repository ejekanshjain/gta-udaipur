/** The view from high above while you change heroes, and the meter of the ability each one has. */
import { useGame } from '../game/store'
import { Cap } from './Keys'
import { HEROES } from './text'

export function SwitchView() {
  const to = useGame(s => s.switching?.to)
  const step = useGame(s => s.switching?.step ?? 0)
  if (!to) return null
  const h = HEROES[to]
  return (
    <div className="pointer-events-none fixed inset-0">
      {/* A flash on every jump of the camera. */}
      <div key={step} className="absolute inset-0 animate-[burst_.35s_both] bg-white/40" />
      <div className="absolute inset-0 shadow-[inset_0_0_14rem_3rem_#0b1034]" />
      <div className="absolute inset-x-0 bottom-[12vh] text-center">
        <div className="inked font-sign text-[4.6rem] leading-none">{h.name}</div>
        <div
          className="inked lean font-sign text-[2.4rem] leading-tight"
          style={{ color: h.color }}
        >
          {h.hindi}
        </div>
        <div className="inked mt-1 text-[1.4rem]">{h.trade}</div>
      </div>
    </div>
  )
}

const ABILITY = {
  veer: {
    name: 'Mechanic’s Focus',
    icon: 'M12 3a9 9 0 1 0 .01 0zM12 9.500a2.500 2.500 0 1 0 .01 0zM3 11h6.500M14.500 11H21M12 14.500V21'
  },
  meera: {
    name: 'Sharp Eye',
    icon: 'M2 12c4-6 7-8 10-8s6 2 10 8c-4 6-7 8-10 8s-6-2-10-8zM12 8.500a3.500 3.500 0 1 0 .01 0z'
  }
}

/** A round meter beside the map. It fills with time and with the things the hero is good at. */
export function Special() {
  const hero = useGame(s => s.hero)
  const charge = useGame(s => s.special.charge)
  const on = useGame(s => s.special.on)
  const a = ABILITY[hero]
  const { color } = HEROES[hero]
  const full = charge > 0.98
  const round = Math.PI * 2 * 21
  return (
    // biome-ignore lint/a11y/useSemanticElements: the native meter can't be drawn as a ring.
    <div
      role="meter"
      aria-label={a.name}
      aria-valuenow={Math.round(charge * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="flex items-center gap-2"
    >
      <svg
        viewBox="0 0 52 52"
        className={`size-[3.4rem] ${on ? 'scale-110' : ''}`}
        aria-hidden="true"
      >
        <circle cx="26" cy="26" r="25" fill="#0b1034" />
        <circle cx="26" cy="26" r="21" fill="none" stroke="#26388c" strokeWidth="5" />
        <circle
          cx="26"
          cy="26"
          r="21"
          fill="none"
          stroke={on ? '#fff3dc' : color}
          strokeWidth="5"
          strokeDasharray={`${round * charge} ${round}`}
          transform="rotate(-90 26 26)"
        />
        <g transform="translate(14 14)">
          <path
            d={a.icon}
            fill="none"
            stroke={full || on ? '#fff3dc' : '#8f98cf'}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>
      </svg>
      {full && !on && (
        <span className="text-[1.05rem]">
          <Cap k="Z" pad="L3" />
        </span>
      )}
    </div>
  )
}
