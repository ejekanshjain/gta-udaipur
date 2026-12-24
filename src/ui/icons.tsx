/** Original icons as path data, shared by React and the map canvases. */
import type { Blip, WeaponId } from '../game/store'
import type { Attachment, Paint } from '../game/weapons/data'
import { thumb } from '../game/weapons/thumbs'

/** Paths on a 24 unit grid. `f` is filled and `s` is stroked. */
interface Glyph {
  f?: string
  s?: string
}

export const GLYPHS = {
  mission: { f: 'M9.6 3h4.8l-1 11h-2.8zM9.9 16.4h4.2v4.2H9.9z' },
  objective: { f: 'M12 3l9 9-9 9-9-9z' },
  enemy: { f: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z' },
  police: { f: 'M12 2.5l8 3v6c0 5-3.6 8.4-8 10-4.4-1.6-8-5-8-10v-6z' },
  shop: { f: 'M5 9h14l1.2 11.5H3.8z', s: 'M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11' },
  garage: {
    f: 'M20.6 6.8l-3.4 3.4-3.2-.6-.6-3.2 3.4-3.4a5.6 5.6 0 0 0-7 7.2l-6.4 6.4a2.3 2.3 0 0 0 3.4 3.4l6.4-6.4a5.6 5.6 0 0 0 7.4-6.8z'
  },
  hospital: { f: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z' },
  fuel: {
    f: 'M4 21V4.500a1.500 1.500 0 0 1 1.500-1.500h7a1.500 1.500 0 0 1 1.500 1.500V21zM6.500 5.500v4.500h5V5.500z',
    s: 'M14 11h1.500a1.500 1.500 0 0 1 1.500 1.500V17a1.700 1.700 0 0 0 3.400 0V8.500L17 5.500'
  },
  taxi: {
    f: 'M9.500 3h5v2.600h1.700c.9 0 1.600.5 1.900 1.300L19.600 11c.9.4 1.400 1.100 1.400 2v5h-1.800v1.800h-3V18H7.800v1.800h-3V18H3v-5c0-.9.500-1.600 1.400-2l1.500-4.100c.3-.8 1-1.300 1.900-1.300h1.700zM8 8l-1 3h10l-1-3z'
  },
  race: { f: 'M5 3h2v18H5zM8 4h11l-2.600 4.500L19 13H8z' },
  home: { f: 'M12 3l9.500 8.200-1.500 1.700-1-.8V20h-5v-5.500h-4V20H5v-7.900l-1 .8-1.500-1.700z' },
  friend: {
    f: 'M12 20.500C5 15.800 3 12.500 3 9.200A4.700 4.700 0 0 1 12 7a4.700 4.700 0 0 1 9 2.200c0 3.300-2 6.600-9 11.300z'
  },
  airport: {
    f: 'M12 2c1 0 1.600 1.300 1.600 3v4.200l8 5v2.300l-8-2.500v4.300l2.600 1.900V22L12 20.800 7.800 22v-1.800l2.600-1.900V14l-8 2.500v-2.300l8-5V5c0-1.700.6-3 1.600-3z'
  },
  photo: {
    f: 'M8.500 4h7l1.500 2.500h3A1.500 1.500 0 0 1 21.500 8v10.500A1.500 1.500 0 0 1 20 20H4a1.500 1.500 0 0 1-1.500-1.500V8A1.500 1.500 0 0 1 4 6.500h3zM12 9a4.200 4.200 0 1 0 0 8.400A4.200 4.200 0 0 0 12 9z'
  },
  clothes: {
    f: 'M8.500 3.500L3 6.500l2 4.500 2.500-1V21h9V10l2.500 1 2-4.500-5.500-3a3.700 3.700 0 0 1-7 0z'
  },
  barber: {
    f: 'M4 13C3 7 7 4 12 4s9 3 8 9c-2 1.500-5 2-8 2s-6-.5-8-2z',
    s: 'M5 9.500c5 2.500 10-3 14-2M4.500 13c5 1 11-3 15.500-1.500M16 15l2.500 6'
  },
  food: {
    f: 'M3 11h18c0 4.500-2.500 7-5.500 8v2h-7v-2C5.500 18 3 15.500 3 11z',
    s: 'M9 8.500c-1.500-2 1.500-3 0-5.500M14 8.500c-1.500-2 1.500-3 0-5.500'
  },
  business: { f: 'M3 9l2-5h14l2 5v1.500h-1.500V20h-15v-9.500H3zM7 12v5h4v-5zm6 0v8h4v-8z' },
  cash: { f: 'M2.500 6h19v12h-19zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z' },
  stunt: {
    f: 'M2.500 20.500h19V9zM5 3l7 .6-2.200 2.200 3.400 3.400-1.900 1.900-3.400-3.400L5.700 9.900z'
  },
  job: {
    f: 'M8.500 3.500h7V7H20v5.500H4V7h4.500zM10.800 5.700V7h2.400V5.700zM4 14.200h6.500v1.600h3v-1.600H20V20.500H4z'
  },
  game: { f: 'M12 1.800l7 8-7 9.200-7-9.200z', s: 'M12 18.500c3.500.8 1.500 3 5 3.700' },
  ride: {
    f: 'M3 2.500h18v2.400h-7.800V8H17a2.200 2.200 0 0 1 2.200 2.200V21H4.800V10.200A2.200 2.200 0 0 1 7 8h3.800V4.900H3zM7.500 11v4.500h3.600V11zm5.400 0v4.500h3.600V11z'
  },
  fight: {
    s: 'M4.500 4.500l15 15M19.500 4.500l-15 15',
    f: 'M12 8.500l3.500 3.500-3.500 3.500L8.500 12z'
  },
  event: {
    f: 'M10.500 17.700h3v3h-3z',
    s: 'M7.800 8.200a4.300 4.300 0 1 1 6.500 3.700c-1.700 1-2.300 1.700-2.300 3.600'
  },
  secret: { f: 'M3 3.500h18v17H3zM6 6.500v11h12v-11zM12 8l2.300 4-2.300 4-2.300-4z' },
  /** A horseshoe. */
  stable: {
    f: 'M12 2.5c-5 0-8 3.900-8 8.700 0 3.400 1.200 6.300 2.200 9.300h4.300c-1.200-3.300-2.300-6-2.300-9 0-2.900 1.400-4.800 3.800-4.800s3.800 1.900 3.800 4.800c0 3-1.100 5.700-2.300 9h4.300c1-3 2.200-5.900 2.200-9.300 0-4.800-3-8.700-8-8.700z'
  },
  waypoint: {
    f: 'M12 2a7.500 7.500 0 0 1 7.500 7.500c0 5-5 8.500-7.500 12.500-2.500-4-7.500-7.500-7.500-12.500A7.500 7.500 0 0 1 12 2zm0 4.700a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600z'
  },
  star: {
    f: 'M12 1.800l3 6.700 7.300.8-5.400 4.900 1.500 7.200L12 17.700l-6.400 3.700 1.500-7.200L1.700 9.300 9 8.500z'
  },
  phone: {
    f: 'M6.500 2.500h3l1.600 5-2.200 1.700a13 13 0 0 0 5.900 5.900l1.700-2.200 5 1.600v3a3 3 0 0 1-3.200 3C10.600 20 4 13.400 3.500 5.700a3 3 0 0 1 3-3.200z'
  },
  chat: { f: 'M3 4h18v12.500H11L6 21v-4.500H3zM7 8v1.600h10V8zm0 3.400V13h7v-1.600z' },
  window: {
    f: 'M4 22V11c0-1.500.8-2.300 1.800-2.800C6 6.500 7 5.500 8.500 5.200 9 3.800 10.300 3 12 1.500c1.700 1.500 3 2.300 3.500 3.700C17 5.500 18 6.500 18.200 8.200c1 .5 1.800 1.300 1.800 2.800v11zm3.500-2.500h9V12c0-2-1.700-3.700-4.500-5.500C9.200 8.300 7.500 10 7.500 12z'
  },
  map: {
    f: 'M3 5.500l6-2.500 6 2.500L21 3v15.500L15 21l-6-2.500L3 21zM9.800 5.600v11.300l4.400 1.800V7.400z'
  },
  lock: { f: 'M5 10h14v11H5z', s: 'M8 10V7.500a4 4 0 0 1 8 0V10' },
  key: {
    f: 'M7.500 7a5 5 0 1 0 4.700 6.600H15V17h3v-3.400h1V16h3v-6H12.200A5 5 0 0 0 7.500 7zm0 3.200a1.800 1.800 0 1 1 0 3.600 1.800 1.800 0 0 1 0-3.600z'
  },
  check: { s: 'M4 12.500l5.500 5.500L20 6.500' },
  play: { f: 'M7 4l13 8-13 8z' },
  car: {
    f: 'M7.800 5.500h8.400c.9 0 1.600.5 1.900 1.300L19.600 11c.9.4 1.400 1.100 1.400 2v5h-1.800v1.800h-3V18H7.800v1.800h-3V18H3v-5c0-.9.500-1.600 1.400-2l1.500-4.200c.3-.8 1-1.300 1.900-1.300zM8 8l-1 3h10l-1-3z'
  },
  radio: {
    f: 'M3 8h18v12H3zm5 2.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM14 11v1.600h5V11zm0 4v1.600h5V15z',
    s: 'M6 8l11-5'
  },
  heart: {
    s: 'M12 20C5.500 15.600 3.500 12.400 3.500 9.300A4.300 4.300 0 0 1 12 7.600a4.300 4.300 0 0 1 8.500 1.700C20.500 12.400 18.500 15.600 12 20z'
  }
} satisfies Record<string, Glyph>

export type IconName = keyof typeof GLYPHS

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const g: Glyph = GLYPHS[name]
  return (
    <svg viewBox="0 0 24 24" className={className ?? 'size-[1.25em]'} aria-hidden="true">
      {g.f && <path d={g.f} fill="currentColor" fillRule="evenodd" />}
      {g.s && (
        <path
          d={g.s}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}

/** Name, colour, and badge shape of each blip kind. `bare` blips draw the glyph with no badge. */
export const BLIPS: Record<Blip['kind'], { name: string; color: string; bare?: boolean }> = {
  mission: { name: 'Mission', color: '#ffb91f' },
  objective: { name: 'Objective', color: '#ffd23f', bare: true },
  waypoint: { name: 'Waypoint', color: '#ff2f7d', bare: true },
  enemy: { name: 'Enemy', color: '#ff3b2f', bare: true },
  police: { name: 'Police', color: '#4f9bff', bare: true },
  friend: { name: 'Friend', color: '#35d6a6' },
  shop: { name: 'Shop', color: '#ff8a4c' },
  garage: { name: 'Garage', color: '#c7d0ff' },
  hospital: { name: 'Hospital', color: '#ff6a78' },
  fuel: { name: 'Fuel', color: '#ffd98a' },
  taxi: { name: 'Taxi', color: '#ffe14d' },
  race: { name: 'Race', color: '#7ef0c8' },
  home: { name: 'Safehouse', color: '#fff3dc' },
  airport: { name: 'Airport', color: '#9fdcff' },
  photo: { name: 'Photo spot', color: '#f7a6ff' },
  clothes: { name: 'Clothes', color: '#ff8fc0' },
  barber: { name: 'Barber and jeweller', color: '#d9b3ff' },
  food: { name: 'Food', color: '#ffc06a' },
  business: { name: 'Business', color: '#9be08a' },
  cash: { name: 'ATM', color: '#8ee6d0' },
  stunt: { name: 'Stunt', color: '#ff9d5c' },
  job: { name: 'Side job', color: '#ffe14d' },
  game: { name: 'Game', color: '#d0a8ff' },
  ride: { name: 'Ride', color: '#9fdcff' },
  fight: { name: 'Survival', color: '#ff6a55' },
  event: { name: 'Stranger', color: '#5fe0d2' },
  secret: { name: 'Painting', color: '#ff8fc0' },
  stable: { name: 'Animals to ride', color: '#e0a36a' }
}

const INK = '#0b1034'
const sprites = new Map<string, HTMLCanvasElement>()

/** A cached blip image. `size` is in canvas pixels. */
export function blipSprite(kind: Blip['kind'], size: number) {
  const px = Math.round(size)
  const key = `${kind}${px}`
  let c = sprites.get(key)
  if (c) return c
  c = document.createElement('canvas')
  c.width = c.height = px
  const x = c.getContext('2d') as CanvasRenderingContext2D
  const { color, bare } = BLIPS[kind]
  const g: Glyph = GLYPHS[kind]
  x.scale(px / 32, px / 32)
  x.lineJoin = x.lineCap = 'round'
  if (!bare) {
    // An eight-lobed roundel, as on painted truck panels.
    x.beginPath()
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2
      const r = 13.2 + Math.abs(Math.sin(a * 4)) * 1.4
      x.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r)
    }
    x.fillStyle = kind === 'mission' ? color : INK
    x.strokeStyle = kind === 'mission' ? INK : color
    x.lineWidth = 2
    x.fill()
    x.stroke()
  }
  const k = bare ? 1.02 : 0.68
  x.translate(16 - 12 * k, 16 - 12 * k)
  x.scale(k, k)
  const ink = kind === 'mission' ? INK : color
  if (bare) {
    x.strokeStyle = INK
    x.lineWidth = 5
    if (g.f) x.stroke(new Path2D(g.f))
  }
  x.fillStyle = x.strokeStyle = ink
  x.lineWidth = 2.4
  if (g.f) x.fill(new Path2D(g.f), 'evenodd')
  if (g.s) x.stroke(new Path2D(g.s))
  sprites.set(key, c)
  return c
}

const FIST = {
  body: 'M30 18c0-5 6-7 9-4 1-5 9-6 11-1 2-4 9-4 10 1 4-3 9 0 9 5v11c0 7-5 12-12 12H45c-5 0-8-2-10-6l-7-11c-2-4 2-8 6-6l3 2z',
  cut: 'M39 15v9M50 13v10M60 15v9M37 21c6 3 12 5 20 4M45 33c5 2 9 2 13-1'
}
/** Dark edges keep a picture readable over any street. */
const EDGE: React.CSSProperties = {
  filter:
    'drop-shadow(1.5px 0 0 #0b1034) drop-shadow(-1.5px 0 0 #0b1034) drop-shadow(0 1.5px 0 #0b1034) drop-shadow(0 -1.5px 0 #0b1034)'
}

/** A picture of a weapon with its attachments and paint. */
export function WeaponArt({
  id,
  fitted,
  paint,
  className
}: {
  id: WeaponId
  fitted?: Attachment[]
  paint?: Paint
  className?: string
}) {
  if (id !== 'fists')
    return (
      <img src={thumb(id, fitted, paint)} alt="" className={className} style={EDGE} width={320} />
    )
  return (
    <svg viewBox="0 0 96 48" className={className} aria-hidden="true">
      <path
        d={FIST.body}
        fill="currentColor"
        stroke="var(--color-raat)"
        strokeWidth="5"
        paintOrder="stroke"
        strokeLinejoin="round"
      />
      <path
        d={FIST.cut}
        fill="none"
        stroke="var(--color-raat)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}
