/** A Mewar sun for each mission: gold for three goals, silver for two, and bronze for one. */

const METAL = [
  ['#2b3a86', '#1b2769', 'No Medal'],
  ['#d98a4e', '#8a4a22', 'Bronze'],
  ['#dfe6f5', '#7f8cb4', 'Silver'],
  ['#ffc53a', '#c26a10', 'Gold']
]

const POINTS = Array.from({ length: 32 }, (_, i) => {
  const a = (i / 32) * Math.PI * 2
  const r = i % 2 ? 33 : 47
  return `${(50 + Math.sin(a) * r).toFixed(1)},${(50 - Math.cos(a) * r).toFixed(1)}`
}).join(' ')

export const medalName = (met: number) => METAL[met][2]

export function Medal({ met, className }: { met: number; className?: string }) {
  const [light, dark, name] = METAL[met]
  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label={name}>
      <polygon
        points={POINTS}
        fill={light}
        stroke="#0b1034"
        strokeWidth="5"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
      <circle cx="50" cy="50" r="26" fill={dark} />
      <circle cx="50" cy="50" r="22" fill={light} />
      {met > 0 ? (
        <g fill="none" stroke={dark} strokeWidth="3" strokeLinecap="round">
          <path d="M38 46q4-4 8 0M54 46q4-4 8 0M50 47v8" />
          <path d="M39 60q5.500-4 11 0q5.500-4 11 0" strokeWidth="4" />
        </g>
      ) : (
        <path d="M42 50h16" stroke={dark} strokeWidth="4" />
      )}
    </svg>
  )
}

/** The goals of a mission, each with a tick once you met it. */
export function Goals({ goals }: { goals: { text: string; met: boolean }[] }) {
  return (
    <ul className="flex flex-col gap-1.5 text-left text-[1.25rem]">
      {goals.map(g => (
        <li key={g.text} className={`flex items-center gap-3 ${g.met ? '' : 'text-dhool'}`}>
          <svg viewBox="0 0 20 20" className="size-[1.3rem] shrink-0" aria-hidden="true">
            <path
              d="M10 1l9 9-9 9-9-9Z"
              fill={g.met ? '#ffb91f' : '#0b1034'}
              stroke={g.met ? '#0b1034' : '#b9bfe6'}
              strokeWidth="1.600"
            />
            {g.met && <path d="M6 10l3 3 5-6" fill="none" stroke="#0b1034" strokeWidth="2.400" />}
          </svg>
          <span>
            {g.text}
            <span className="sr-only">{g.met ? ', done' : ', not done yet'}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
