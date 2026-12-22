/** The loading illustration: Lake Pichola at dusk, with the City Palace, the Lake Palace, and the Aravalli hills. */
import { arch, chhatri, dome, n, rect } from './palace'

/** A small repeatable random source, so the painting is the same every time. */
function random(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

interface Paint {
  wall: string
  shade: string
  trim: string
  lit: string
  dark: string
}

const blank = (): Paint => ({ wall: '', shade: '', trim: '', lit: '', dark: '' })

/** One palace block: wall, shaded side, string courses, arched windows, and a battlement. */
function block(
  p: Paint,
  rnd: () => number,
  x: number,
  y: number,
  w: number,
  h: number,
  floors: number
) {
  p.wall += rect(x, y - h, w, h)
  p.shade += rect(x + w * 0.86, y - h, w * 0.14, h)
  const fh = h / (floors + 0.35)
  for (let f = 0; f < floors; f++) {
    const base = y - fh * (f + 0.35)
    p.trim += rect(x - 1.5, base + fh * 0.12, w + 3, 2.2)
    const count = Math.max(1, Math.round(w / 17))
    for (let i = 0; i < count; i++) {
      const wx = x + ((i + 0.5) * w) / count
      const a = arch(wx, base, 7, fh * 0.56)
      if (rnd() < 0.62) p.lit += a
      else p.dark += a
      if (i % 3 === 1 && f > 0) {
        // Jharokha: a hood above and a bracketed sill below.
        p.trim += `M${n(wx - 9)} ${n(base - fh * 0.56)}Q${n(wx)} ${n(base - fh * 0.92)} ${n(wx + 9)} ${n(base - fh * 0.56)}z`
        p.trim += rect(wx - 8, base, 16, 3)
      }
    }
  }
  for (let i = 0; i < w / 9; i++) p.wall += rect(x + i * 9 + 1.5, y - h - 5, 5.5, 5.5)
}

/** An octagonal tower with a chhatri on top. */
function tower(
  p: Paint,
  rnd: () => number,
  x: number,
  y: number,
  w: number,
  h: number,
  floors: number
) {
  block(p, rnd, x - w / 2, y, w, h, floors)
  p.wall += chhatri(x, y - h - 4, w * 0.86)
}

const palace = (() => {
  const p = blank()
  const front = blank()
  const r = random(11)
  // The long lake front, highest at the old royal apartments in the middle.
  block(p, r, 800, 560, 150, 74, 3)
  block(p, r, 940, 560, 130, 128, 5)
  block(p, r, 1150, 560, 150, 176, 6)
  block(p, r, 1060, 560, 110, 154, 6)
  block(p, r, 1290, 560, 120, 138, 5)
  block(p, r, 1400, 560, 210, 98, 4)
  block(p, r, 1185, 386, 78, 34, 1)
  tower(front, r, 944, 560, 34, 146, 6)
  tower(front, r, 1062, 560, 40, 184, 7)
  tower(front, r, 1156, 560, 38, 206, 8)
  tower(front, r, 1296, 560, 42, 200, 8)
  tower(front, r, 1408, 560, 36, 152, 6)
  tower(front, r, 1520, 560, 32, 118, 4)
  for (const [x, y, w] of [
    [1000, 428, 26],
    [1110, 402, 28],
    [1224, 348, 40],
    [1198, 350, 20],
    [1250, 350, 20],
    [1352, 418, 28],
    [1460, 458, 24],
    [1570, 458, 24],
    [830, 482, 22],
    [890, 482, 22]
  ])
    p.wall += chhatri(x, y, w)
  return [p, front]
})()

const lakePalace = (() => {
  const p = blank()
  const r = random(5)
  block(p, r, 246, 628, 330, 36, 1)
  block(p, r, 290, 594, 90, 28, 1)
  block(p, r, 420, 594, 110, 30, 1)
  for (const [x, y, w] of [
    [256, 590, 22],
    [566, 590, 22],
    [304, 564, 20],
    [366, 564, 20],
    [434, 562, 22],
    [516, 562, 22],
    [475, 562, 32],
    [400, 590, 24]
  ])
    p.wall += chhatri(x, y, w)
  p.trim += rect(236, 626, 350, 7)
  return p
})()

/** Houses and ghats of the old city along the far shore. */
const town = (() => {
  const p = blank()
  const r = random(29)
  let x = 560
  while (x < 830) {
    const w = 24 + r() * 30
    block(p, r, x, 560, w, 26 + r() * 34, 2)
    x += w - 1
  }
  // The stepped spire of the Jagdish temple.
  p.wall += 'M742 520L748 474L753 456L757 436L760 420L763 436L767 456L772 474L778 520Z'
  p.trim += 'M744 502h32v2h-32zM747 484h26v2h-26zM750 466h20v2h-20z'
  return p
})()

const ridge = (seed: number, base: number, tall: number, stepX: number) => {
  const r = random(seed)
  let d = 'M-20 640'
  for (let x = -20; x <= 1640; x += stepX) {
    const y =
      base -
      tall * (0.35 + 0.65 * Math.abs(Math.sin(x * 0.0041 + seed) * Math.cos(x * 0.0017 + seed * 2)))
    d += `L${x} ${n(y - r() * tall * 0.16)}`
  }
  return `${d}L1640 640Z`
}
const FAR = ridge(3, 500, 150, 34)
const NEAR = ridge(8, 545, 110, 22)

/** Curled cloud bands, as painted above Mewar hunting scenes. */
const cloud = (x: number, y: number, s: number) =>
  `M${n(x)} ${n(y)}c${n(20 * s)} ${n(-16 * s)} ${n(44 * s)} ${n(-14 * s)} ${n(52 * s)} 0c${n(12 * s)} ${n(-26 * s)} ${n(58 * s)} ${n(-28 * s)} ${n(66 * s)} ${n(-2 * s)}c${n(16 * s)} ${n(-14 * s)} ${n(44 * s)} ${n(-8 * s)} ${n(44 * s)} ${n(8 * s)}c${n(22 * s)} ${n(-4 * s)} ${n(50 * s)} ${n(2 * s)} ${n(60 * s)} ${n(12 * s)}c${n(-70 * s)} ${n(-5 * s)} ${n(-200 * s)} ${n(6 * s)} ${n(-262 * s)} ${n(2 * s)}c${n(6 * s)} ${n(-12 * s)} ${n(22 * s)} ${n(-18 * s)} ${n(40 * s)} ${n(-20 * s)}z`
const CLOUDS =
  cloud(130, 170, 1.1) + cloud(820, 130, 1.3) + cloud(1290, 210, 0.9) + cloud(480, 262, 0.8)

const glints = (seed: number, count: number, y0: number, y1: number, x0: number, x1: number) => {
  const r = random(seed)
  let d = ''
  for (let i = 0; i < count; i++) {
    const t = r()
    const y = y0 + (y1 - y0) * t * t
    const w = 14 + r() * 40 + t * 60
    const x = x0 + (x1 - x0) * r()
    const h = 1.2 + t * 3
    d += `M${n(x)} ${n(y)}q${n(w / 2)} ${n(-h * 1.6)} ${n(w)} 0q${n(-w / 2)} ${n(h * 1.6)} ${n(-w)} 0z`
  }
  return d
}
const SPARK_A = glints(17, 70, 640, 890, -60, 1600)
const SPARK_B = glints(23, 60, 645, 890, -60, 1600)
const GOLD = glints(31, 46, 640, 880, 70, 330)
const LAMPS = glints(41, 80, 636, 800, 820, 1580)

/** Sun rays in the shape of the Mewar emblem. */
const RAYS = Array.from({ length: 32 }, (_, i) => {
  const a = (i / 32) * Math.PI * 2
  const r = i % 2 ? 96 : 118
  const p = (rr: number, da: number) => `${n(Math.cos(a + da) * rr)} ${n(Math.sin(a + da) * rr)}`
  return `M${p(74, -0.075)}L${p(r, 0)}L${p(74, 0.075)}Z`
}).join('')

function Building({
  p,
  wall,
  shade,
  trim
}: {
  p: Paint
  wall: string
  shade: string
  trim: string
}) {
  return (
    <>
      <path d={p.wall} fill={wall} />
      <path d={p.shade} fill={shade} />
      <path d={p.trim} fill={trim} />
      <path d={p.dark} fill="#5b1f52" />
      <path d={p.lit} fill="#ffe07a" />
    </>
  )
}

const BIRD = 'M0 0Q-9 -11 -20 -7Q-9 -6 0 4Q9 -6 20 -7Q9 -11 0 0Z'
const FLOCK: [number, number, number][] = [
  [0, 0, 1],
  [46, 20, 0.8],
  [88, -6, 0.9],
  [130, 26, 0.7],
  [-40, 34, 0.75],
  [168, 6, 0.6]
]

function Shore() {
  return (
    <>
      <Building p={town} wall="#e8876a" shade="#c45f62" trim="#ffc79a" />
      <Building p={palace[0]} wall="#f7b27c" shade="#dc8268" trim="#ffe6bf" />
      <Building p={palace[1]} wall="#ffcb90" shade="#e58b6a" trim="#fff0cf" />
      <path d="M560 560H1640V584H560Z" fill="#8c3a5e" />
      <path d="M560 560H1640V564H560Z" fill="#ffd9a6" />
      {/* Trees along the lake wall. */}
      <path
        d="M690 562c-16 0-24-12-16-22 -4-14 14-22 24-14 12-8 28 2 24 16 8 10-2 22-16 20zM1018 562c-18 0-26-14-17-25 -3-15 17-23 27-14 13-9 30 3 26 18 8 11-3 23-18 21zM1378 562c-20 0-28-14-18-26 -4-16 18-24 28-15 14-9 32 3 28 18 9 12-3 25-20 23zM1604 562c-18 0-26-14-17-25 -3-15 17-23 27-14 13-9 30 3 26 18z"
        fill="#1f5a5a"
      />
    </>
  )
}

export function Skyline({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#101a52" />
          <stop offset=".3" stopColor="#2c3a8c" />
          <stop offset=".52" stopColor="#c2417a" />
          <stop offset=".74" stopColor="#ff7a3c" />
          <stop offset="1" stopColor="#ffd05a" />
        </linearGradient>
        <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0805a" />
          <stop offset=".14" stopColor="#b04a7c" />
          <stop offset=".42" stopColor="#2f4a9c" />
          <stop offset="1" stopColor="#0d1a52" />
        </linearGradient>
        <radialGradient id="glow">
          <stop offset=".3" stopColor="#ffe08a" stopOpacity=".75" />
          <stop offset="1" stopColor="#ff9a4a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".62" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="mirror" maskUnits="userSpaceOnUse" x="0" y="584" width="1640" height="300">
          <rect x="0" y="584" width="1640" height="230" fill="url(#fade)" />
        </mask>
      </defs>
      <rect width="1600" height="620" fill="url(#sky)" />
      <g transform="scale(1 .52)">
        <path d={CLOUDS} fill="#ff9a6e" opacity=".55" />
        <path d={CLOUDS} fill="none" stroke="#ffe2b0" strokeWidth="2.4" opacity=".6" />
      </g>
      <g transform="translate(214 392)">
        <circle r="190" fill="url(#glow)" />
        <path d={RAYS} fill="#ffcf3f" />
        <circle r="70" fill="#fff0b8" />
        <circle r="60" fill="#ffb91f" />
      </g>
      <path d={FAR} fill="#8a3f7e" />
      <path d={NEAR} fill="#57306f" />
      {/* The Monsoon Palace on its hill. */}
      <path d="M300 520C380 470 430 412 484 402L530 402C590 420 640 470 740 540Z" fill="#57306f" />
      <path
        d={`${rect(470, 384, 58, 22)}${rect(484, 370, 30, 16)}${dome(499, 370, 20)}${dome(476, 384, 11)}${dome(522, 384, 11)}`}
        fill="#ffb07a"
      />
      <rect y="584" width="1600" height="320" fill="url(#lake)" />
      <Shore />
      <g mask="url(#mirror)">
        <g transform="matrix(1 0 0 -.8 0 1052)">
          <Shore />
        </g>
      </g>
      <g
        className="animate-[drift_9s_ease-in-out_infinite_alternate]"
        style={{ '--dx': '2.4%' } as object}
      >
        <path d={LAMPS} fill="#ffd98a" opacity=".6" />
        <path d={GOLD} fill="#ffe08a" opacity=".85" />
        <path d={SPARK_A} fill="#ffb08a" opacity=".34" />
      </g>
      <g
        className="animate-[drift_13s_ease-in-out_infinite_alternate]"
        style={{ '--dx': '-2.6%' } as object}
      >
        <path d={SPARK_B} fill="#8fb4ff" opacity=".34" />
      </g>
      <g transform="translate(-70 78) scale(1.18)">
        <g opacity=".34" transform="matrix(1 0 0 -.8 0 1136)">
          <path d={lakePalace.wall} fill="#fff0dc" />
        </g>
        <Building p={lakePalace} wall="#fff6e8" shade="#e7bfc0" trim="#ffffff" />
      </g>
      {/* A shikara crossing the lake. */}
      <g
        className="animate-[drift_60s_linear_infinite_alternate]"
        style={{ '--dx': '14%' } as object}
      >
        <g transform="translate(760 742)" fill="#0b1034">
          <path d="M-86 0C-60 22 50 22 96 -8C74 2 -56 6 -86 0Z" />
          <path d="M-30 -30h62l8 6h-78zM-26 -26h3v28h-3zM26 -26h3v26h-3zM52 -40l4-1 16 60-4 1z" />
          <path d="M46 -34c-4-1-6-5-4-9s7-5 10-2 2 8-1 10l6 12-2 22h-12z" />
          <path d="M-8 -14a5 5 0 1 1 8 0l6 14h-20zM10 -12a5 5 0 1 1 8 0l5 12h-18z" />
          <path d="M-80 22C-40 30 60 30 90 18C60 38 -50 40 -80 22Z" opacity=".35" />
        </g>
      </g>
      <g
        className="animate-[drift_70s_linear_infinite]"
        style={{ '--dx': '80%', '--dy': '-6%' } as object}
      >
        <g transform="translate(420 250)" fill="#170f3a">
          {FLOCK.map(([x, y, s], i) => (
            <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
              <path
                d={BIRD}
                className="animate-[flap_.7s_ease-in-out_infinite]"
                style={{ animationDelay: `${-i * 0.17}s` }}
              />
            </g>
          ))}
        </g>
      </g>
    </svg>
  )
}

/** The palace front as a flat frieze for the foot of menu pages. */
export function Frieze({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 330 1610 232"
      preserveAspectRatio="xMaxYMax slice"
      className={className}
      fill="var(--color-nila)"
      aria-hidden="true"
    >
      <path d={`${FAR}M560 560h1100v4H560z`} opacity=".35" />
      <path d={town.wall + palace[0].wall} opacity=".55" />
      <path d={palace[1].wall} opacity=".75" />
      <path d={town.lit + palace[0].lit + palace[1].lit} fill="var(--color-neel)" />
    </svg>
  )
}
