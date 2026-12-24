/** The minimap: a stained-glass disc inside a Mewar sun, which turns red when your health is low. */
import { useEffect, useRef } from 'react'
import { type GameState, store } from '../game/store'
import { fitCanvas, useFrame } from './frame'
import { blipSprite } from './icons'
import { drawMap, type MapFrame, onMapChange, toScreen } from './worldMap'

/** Canvas side and map radius, in root font units. */
const SIDE = 12.4
const RADIUS = 4.57
const RAYS = 17

const TAU = Math.PI * 2
const at = { x: 0, y: 0 }
const frame: MapFrame = { x: 0, z: 0, mpp: 1, rot: 0, w: 0, h: 0, px: 0, py: 0 }

/** Paints the sun ring. It runs only when a value changes. */
function paintRing(c: CanvasRenderingContext2D, u: number, s: GameState, low: boolean) {
  const mid = (SIDE * u) / 2
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, c.canvas.width, c.canvas.height)
  c.translate(mid, mid)
  c.lineJoin = 'round'
  const r = RADIUS * u
  const ray = (a: number, half: number, from: number, to: number) => {
    c.beginPath()
    c.moveTo(Math.cos(a - half) * from, Math.sin(a - half) * from)
    c.lineTo(Math.cos(a) * to, Math.sin(a) * to)
    c.lineTo(Math.cos(a + half) * from, Math.sin(a + half) * from)
    c.closePath()
  }
  const inner = r + 0.62 * u
  for (let i = 0; i < RAYS * 2; i++) {
    ray((i / RAYS) * Math.PI, Math.PI / RAYS / 2.25, inner, inner + (i % 2 ? 0.86 : 1.22) * u)
    c.strokeStyle = '#0b1034'
    c.lineWidth = 0.34 * u
    c.stroke()
    c.fillStyle = low ? '#ff4a30' : '#ffb91f'
    c.fill()
  }
  const circle = (rad: number, width: number, color: string) => {
    c.beginPath()
    c.arc(0, 0, rad, 0, TAU)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  circle(r + 0.32 * u, 0.78 * u, '#0b1034')
  // Stamina is the thin arc between the glass and the rays.
  if (s.stamina < 0.995) {
    c.beginPath()
    c.arc(0, 0, r + 0.36 * u, Math.PI / 2, Math.PI / 2 + TAU * Math.max(0.001, s.stamina))
    c.strokeStyle = s.stamina < 0.2 ? '#ff2f7d' : '#fff3dc'
    c.lineWidth = 0.24 * u
    c.stroke()
  } else circle(r + 0.36 * u, 0.12 * u, '#ea3a24')
}

export function Minimap() {
  const map = useRef<HTMLCanvasElement>(null)
  const ring = useRef<HTMLCanvasElement>(null)
  const altitude = useRef<HTMLSpanElement>(null)
  const mem = useRef({
    mpp: 1.1,
    key: '',
    ringKey: '',
    seen: '',
    dirty: true,
    blips: null as GameState['blips'] | null,
    watchers: null as GameState['watchers'] | null,
    route: null as Float32Array | null,
    path: new Path2D()
  })

  useEffect(
    () =>
      onMapChange(() => {
        mem.current.dirty = true
      }),
    []
  )

  useFrame((dt, now) => {
    const c = map.current
    const o = ring.current
    if (!c || !o) return
    const s = store.state
    const m = mem.current
    const ratio = fitCanvas(c, 1.5)
    fitCanvas(o, 1.5)
    const u = o.width / SIDE
    const low = s.health < 0.3
    const ringKey = `${low},${Math.round(s.stamina * 200)},${o.width}`
    if (ringKey !== m.ringKey) {
      m.ringKey = ringKey
      paintRing(o.getContext('2d') as CanvasRenderingContext2D, u, s, low)
    }

    const fly = s.vehicle?.altitude
    if (altitude.current) {
      const text = fly === undefined ? '' : `${Math.round(fly).toLocaleString('en-IN')} m`
      if (text !== m.seen) {
        m.seen = text
        altitude.current.textContent = text
        altitude.current.parentElement?.toggleAttribute('hidden', !text)
      }
    }

    // The view widens with speed so that turns appear early enough.
    const speed = s.vehicle ? Math.abs(s.vehicle.speed) : 0
    const target = (fly === undefined ? 1.05 + Math.min(1, speed / 110) * 1.7 : 5) / ratio
    const next = m.mpp + (target - m.mpp) * Math.min(1, dt * 1.6)
    const moved = Math.abs(next - m.mpp) > 0.0005
    m.mpp = moved ? next : m.mpp
    const pulse = s.blips.some(b => b.kind === 'police') ? Math.floor(now / 260) % 2 : 0
    const key = `${s.me.x.toFixed(1)},${s.me.z.toFixed(1)},${s.me.heading.toFixed(2)},${s.view.toFixed(3)},${pulse},${c.width}`
    if (
      !m.dirty &&
      !moved &&
      key === m.key &&
      s.blips === m.blips &&
      s.route === m.route &&
      s.watchers === m.watchers
    )
      return
    m.watchers = s.watchers
    m.key = key
    m.dirty = false
    m.blips = s.blips

    const x = c.getContext('2d', { alpha: false }) as CanvasRenderingContext2D
    const w = c.width
    const r = w / 2
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.fillStyle = '#1c2350'
    x.fillRect(0, 0, w, w)
    frame.x = s.me.x
    frame.z = s.me.z
    frame.mpp = m.mpp
    frame.rot = -s.view
    frame.w = frame.h = w
    frame.px = r
    // You sit below the centre, so more of the road ahead is visible.
    frame.py = r * (s.vehicle ? 1.32 : 1.1)
    drawMap(x, frame, 'glass')

    if (s.route !== m.route) {
      m.route = s.route
      m.path = new Path2D()
      const p = s.route
      if (p) for (let i = 0; i < p.length; i += 2) m.path.lineTo(p[i], p[i + 1])
    }
    if (m.route) {
      x.lineJoin = x.lineCap = 'round'
      x.strokeStyle = '#0b1034'
      x.lineWidth = 8.5 * ratio * m.mpp
      x.stroke(m.path)
      x.strokeStyle = s.waypoint ? '#ff2f7d' : '#ffb91f'
      x.lineWidth = 5 * ratio * m.mpp
      x.stroke(m.path)
    }
    x.setTransform(1, 0, 0, 1, 0, 0)

    const size = 1.32 * u
    const edge = r - size * 0.58
    const blip = (
      kind: GameState['blips'][number]['kind'],
      bx: number,
      bz: number,
      pinned: boolean
    ) => {
      toScreen(frame, bx, bz, at)
      const dx = at.x - r
      const dy = at.y - r
      const d = Math.hypot(dx, dy)
      if (d > edge) {
        if (!pinned) {
          if (d > r + size) return
        } else {
          at.x = r + (dx / d) * edge
          at.y = r + (dy / d) * edge
        }
      }
      const k =
        kind === 'enemy' ? size * 0.72 : kind === 'police' ? size * (pulse ? 1.05 : 0.85) : size
      const lift = kind === 'waypoint' && d <= edge ? k * 0.42 : 0
      x.drawImage(blipSprite(kind, Math.round(size * 1.3)), at.x - k / 2, at.y - k / 2 - lift, k, k)
    }
    // Sight cones, while you sneak.
    for (const n of s.watchers) {
      x.beginPath()
      toScreen(frame, n.x, n.z, at)
      x.moveTo(at.x, at.y)
      for (let a = -1; a <= 1.01; a += 0.2) {
        const far = n.reach * (Math.abs(a) > 0.6 ? 0.6 : 1)
        const h = n.heading + a
        toScreen(frame, n.x + Math.sin(h) * far, n.z + Math.cos(h) * far, at)
        x.lineTo(at.x, at.y)
      }
      x.closePath()
      x.fillStyle = n.seen ? 'rgb(255 59 47 / .5)' : 'rgb(79 155 255 / .38)'
      x.fill()
    }
    for (const b of s.blips) blip(b.kind, b.x, b.z, !!b.pinned)
    if (s.waypoint) blip('waypoint', s.waypoint.x, s.waypoint.z, true)

    // Your arrow.
    x.translate(frame.px, frame.py)
    x.rotate(s.me.heading - s.view)
    const k = 0.074 * u
    x.scale(k, k)
    x.beginPath()
    x.moveTo(0, -9)
    x.lineTo(7, 8)
    x.lineTo(0, 4.4)
    x.lineTo(-7, 8)
    x.closePath()
    x.lineJoin = 'round'
    x.strokeStyle = '#0b1034'
    x.lineWidth = 5
    x.stroke()
    x.fillStyle = '#fff3dc'
    x.fill()

    // North sits on the rim.
    x.setTransform(1, 0, 0, 1, 0, 0)
    const nx = r + Math.sin(-s.view) * (r - 0.62 * u)
    const ny = r - Math.cos(-s.view) * (r - 0.62 * u)
    x.font = `800 ${Math.round(0.95 * u)}px Anek`
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.lineWidth = 0.34 * u
    x.strokeStyle = '#0b1034'
    x.strokeText('N', nx, ny + 0.05 * u)
    x.fillStyle = '#fff3dc'
    x.fillText('N', nx, ny + 0.05 * u)
  })

  return (
    <div
      className="absolute bottom-[2.4rem] left-[0.7rem]"
      style={{ width: `${SIDE}rem`, height: `${SIDE}rem` }}
    >
      <canvas
        ref={map}
        className="absolute rounded-full"
        style={{
          inset: `${SIDE / 2 - RADIUS - 0.08}rem`,
          width: `${(RADIUS + 0.08) * 2}rem`,
          height: `${(RADIUS + 0.08) * 2}rem`
        }}
      />
      <canvas ref={ring} className="absolute inset-0 size-full" />
      <div className="absolute bottom-[1.6rem] left-[100%] ml-1 whitespace-nowrap" hidden>
        <span
          ref={altitude}
          className="inked figures tight block text-[1.2rem] leading-none font-extrabold"
        />
        <span className="inked text-dhool block">above ground</span>
      </div>
    </div>
  )
}
