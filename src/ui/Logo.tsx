/** The GTA Udaipur lockup. Every letter is drawn here, with palace arches for counters. */

/** A cusped palace arch standing on (x, y), w wide and h tall. A negative h hangs it, like a reflection. */
function arch(x: number, y: number, w: number, h: number) {
  const p = (u: number, v: number) => `${(x + (u * w) / 2).toFixed(1)} ${(y - v * h).toFixed(1)}`
  return `M${p(-1, 0)}L${p(-1, 0.46)}C${p(-1, 0.62)} ${p(-0.88, 0.72)} ${p(-0.62, 0.72)}C${p(-0.6, 0.88)} ${p(-0.22, 0.9)} ${p(0, 1.08)}C${p(0.22, 0.9)} ${p(0.6, 0.88)} ${p(0.62, 0.72)}C${p(0.88, 0.72)} ${p(1, 0.62)} ${p(1, 0.46)}L${p(1, 0)}Z`
}

// Each letter sits on a baseline at y = 0 and rises to its cap height.
const GTA = [
  // G
  `M46 -170H150V-122H66Q52 -122 52 -108V-58Q52 -46 64 -46H102V-66H84V-100H152V-24Q152 0 128 0H40Q0 0 0 -40V-126Q0 -170 46 -170Z`,
  // T, with bracketed arms
  `M164 -170H306V-124H290Q264 -124 264 -98V0H208V-98Q208 -124 182 -124H164Z`,
  // A
  `M352 -170H424L474 0H302ZM388 -132Q377 -112 377 -94A11 11 0 0 0 399 -94Q399 -112 388 -132Z`
]
const DOOR = arch(388, 0, 58, 66)

const CITY: [string, string][] = [
  [`M0 -96H72V-30Q72 0 42 0H30Q0 0 0 -30Z`, arch(36, -96.5, 25, -66)],
  [`M80 -96H122Q154 -96 154 -62V-34Q154 0 122 0H80Z`, arch(117, -20, 25, 58)],
  [
    `M178 -96H214L240 0H152Z`,
    `${arch(196, 0, 27, 40)}M196 -80Q189 -68 189 -62A7 7 0 0 0 203 -62Q203 -68 196 -80Z`
  ],
  [`M246 -96H280V0H246Z`, ''],
  [`M288 -96H332Q362 -96 362 -64Q362 -32 332 -32H322V0H288Z`, arch(326, -50, 21, 32)],
  [`M368 -96H440V-30Q440 0 410 0H398Q368 0 368 -30Z`, arch(404, -96.5, 25, -66)],
  [
    `M448 -96H492Q522 -96 522 -66Q522 -46 508 -38L526 0H448Z`,
    `${arch(486, -54, 21, 28)}${arch(486, 0, 21, 30)}`
  ]
]

export function Logo({ className }: { className?: string }) {
  const word = CITY.map(([a, b]) => a + b).join('')
  const gta = GTA.join('') + DOOR
  return (
    <svg viewBox="-34 -8 606 372" className={className} role="img" aria-label="GTA Udaipur">
      <defs>
        <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd94f" />
          <stop offset=".42" stopColor="#ff9a24" />
          <stop offset=".72" stopColor="#f5402f" />
          <stop offset="1" stopColor="#ff2f7d" />
        </linearGradient>
        <linearGradient id="lime" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#ffe3b4" />
        </linearGradient>
      </defs>
      <g strokeLinejoin="round" fillRule="evenodd">
        <g transform="translate(30 190)">
          <path d={gta} fill="#0b1034" stroke="#0b1034" strokeWidth="22" />
          {[10, 8, 6, 4, 2].map(o => (
            <path key={o} d={gta} fill="#8f1330" transform={`translate(${o * 0.9} ${o})`} />
          ))}
          <path d={gta} fill="url(#dusk)" stroke="#0b1034" strokeWidth="2.5" />
        </g>
        <g transform="translate(6 306)">
          <path d={word} fill="#0b1034" stroke="#0b1034" strokeWidth="22" />
          {[7, 5, 3, 1.5].map(o => (
            <path key={o} d={word} fill="#0c7f86" transform={`translate(${o * 0.9} ${o})`} />
          ))}
          <path d={word} fill="url(#lime)" stroke="#0b1034" strokeWidth="2.5" />
        </g>
      </g>
      <text
        x="556"
        y="346"
        textAnchor="end"
        fontFamily="var(--font-sign)"
        fontSize="62"
        fill="#ff2f7d"
        stroke="#0b1034"
        strokeWidth="13"
        strokeLinejoin="round"
        paintOrder="stroke"
        transform="skewX(-9) translate(50 0)"
      >
        उदयपुर
      </text>
    </svg>
  )
}
