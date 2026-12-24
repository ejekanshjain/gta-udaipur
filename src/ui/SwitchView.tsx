/** The view from high above while you change heroes, and the meter of the ability each one has. */
import { useGame } from '../game/store'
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
        <div className="inked font-sign text-[2.4rem] leading-none">{h.name}</div>
        <div
          className="inked lean font-sign text-[1.4rem] leading-tight"
          style={{ color: h.color }}
        >
          {h.hindi}
        </div>
        <div className="inked mt-1 text-[1.05rem]">{h.trade}</div>
      </div>
    </div>
  )
}

const ABILITY = { veer: 'Mechanic’s Focus', meera: 'Sharp Eye' }

/** A thin bar under your health. It fills with time and with the things the hero is good at. */
export function Special() {
  const hero = useGame(s => s.hero)
  const charge = useGame(s => s.special.charge)
  const on = useGame(s => s.special.on)
  return (
    // biome-ignore lint/a11y/useSemanticElements: the native meter can't be slanted.
    <div
      role="meter"
      aria-label={ABILITY[hero]}
      aria-valuenow={Math.round(charge * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      className="bg-raat h-[0.5rem] -skew-x-[18deg] p-[0.12rem]"
    >
      <div
        className="h-full origin-left"
        style={{
          transform: `scaleX(${charge})`,
          background: on ? '#fff3dc' : HEROES[hero].color,
          opacity: on || charge > 0.98 ? 1 : 0.6
        }}
      />
    </div>
  )
}
