/** The full painted map. Drag, scroll, pinch, arrow keys, and the stick all move it. */

import { useEffect, useMemo, useRef, useState } from 'react'
import { gamepad } from '../game/gamepad'
import { type Blip, store, useGame } from '../game/store'
import { fitCanvas, reducedMotion, useFrame } from './frame'
import { BLIPS, blipSprite, Icon } from './icons'
import { Cap, PadCap } from './Keys'
import { sound, usePad } from './nav'
import { artSprite, LABELS, type Label } from './places'
import { drawMap, getWorld, type MapFrame, onMapChange, toScreen } from './worldMap'

const at = { x: 0, y: 0 }
const CLOSEST = 0.45

const TEXT: Record<Label['kind'], { size: number; fill: string; edge: string; sign?: boolean }> = {
  city: { size: 34, fill: '#fff3dc', edge: '#0b1034', sign: true },
  area: { size: 16, fill: '#3a1238', edge: '#ffe9cf' },
  village: { size: 15, fill: '#4a2410', edge: '#f3d79a' },
  lake: { size: 20, fill: '#d8efff', edge: '#16306f', sign: true },
  sight: { size: 16, fill: '#fff3dc', edge: '#0b1034' },
  hill: { size: 18, fill: '#f4ffe2', edge: '#24503a', sign: true }
}

const EVERYDAY = new Set<Blip['kind']>([
  'clothes',
  'barber',
  'food',
  'cash',
  'shop',
  'garage',
  'fuel',
  'hospital',
  'taxi'
])

const texts = new Map<string, HTMLCanvasElement>()
const textKey = (l: Label, ratio: number) => `${l.name}${l.x}@${ratio}`

/** A cached label, so a frame only copies images. */
function textSprite(l: Label, ratio: number) {
  const key = textKey(l, ratio)
  let c = texts.get(key)
  if (c) return c
  c = document.createElement('canvas')
  const x = c.getContext('2d') as CanvasRenderingContext2D
  const t = TEXT[l.kind]
  const size = t.size * ratio
  const main = t.sign ? `${size}px Sign` : `700 ${size}px Anek`
  const small = `${t.sign ? '' : '700 '}${size * 0.86}px ${t.sign ? 'Sign' : 'Anek'}`
  x.font = main
  const a = x.measureText(l.name).width
  x.font = small
  const b = l.hindi ? x.measureText(l.hindi).width : 0
  const pad = size * 0.4
  c.width = Math.ceil(Math.max(a, b) + pad * 2)
  c.height = Math.ceil(size * (l.hindi ? 2.3 : 1.35) + pad)
  x.lineJoin = 'round'
  x.textAlign = 'center'
  x.textBaseline = 'alphabetic'
  x.strokeStyle = t.edge
  x.fillStyle = t.fill
  x.lineWidth = size * 0.26
  const put = (s: string, font: string, y: number) => {
    x.font = font
    x.strokeText(s, (c as HTMLCanvasElement).width / 2, y)
    x.fillText(s, (c as HTMLCanvasElement).width / 2, y)
  }
  put(l.name, main, size * 1.08)
  if (l.hindi) put(l.hindi, small, size * 2.12)
  texts.set(key, c)
  return c
}

/** A round distance that fits the scale bar. */
function scaleStep(mpp: number) {
  const target = mpp * 130
  const p = 10 ** Math.floor(Math.log10(target))
  const n = target / p
  return (n >= 5 ? 5 : n >= 2 ? 2 : 1) * p
}

/** Sets the waypoint, or clears it when you pick the same spot again. */
export function setWaypoint(x: number, z: number) {
  store.send({ do: 'waypoint', x, z })
  sound('ok')
}

export function MapView({ compact, start }: { compact?: boolean; start?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const barText = useRef<HTMLSpanElement>(null)
  const blips = useGame(s => s.blips)
  const waypoint = useGame(s => s.waypoint)
  const pad = usePad()
  const [cursorOn, setCursorOn] = useState(false)
  const cam = useRef({
    x: store.state.me.x,
    z: store.state.me.z,
    /** Metres per CSS pixel. */
    mpp: compact ? 5 : 4.2,
    tx: store.state.me.x,
    tz: store.state.me.z,
    tmpp: compact ? 5 : 4.2,
    vx: 0,
    vz: 0,
    dirty: true,
    /** True once the ground is painted. Names and signs follow a frame later, so opening the map never stalls. */
    opened: false,
    route: null as Float32Array | null,
    path: new Path2D(),
    hover: null as { x: number; y: number } | null,
    held: new Set<string>(),
    lastA: true,
    lastX: true,
    lastY: true
  })
  const frame = useRef<MapFrame>({ x: 0, z: 0, mpp: 1, rot: 0, w: 1, h: 1, px: 0, py: 0 })
  const edge = useRef({ l: 0, r: 0, t: 0, b: 0 })
  const drag = useRef({ pointers: new Map<number, { x: number; y: number }>(), moved: 0, gap: 0 })

  useEffect(
    () =>
      onMapChange(() => {
        cam.current.dirty = true
      }),
    []
  )

  /** Space the bars and legend cover, in CSS pixels. The map can slide clear of them. */
  const margins = () => {
    if (compact) return { l: 0, r: 0, t: 0, b: 0 }
    const u = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
    return { l: 1.6 * u, r: 17.4 * u, t: 7.2 * u, b: 5 * u }
  }

  /** The scale at which the whole map fits between the bars. */
  const widest = () => {
    const w = getWorld()
    const c = canvas.current
    if (!w || !c) return 24
    const wide = w.h.nx * w.h.tile
    const tall = w.h.nz * w.h.tile
    if (compact) return Math.min(wide / c.clientWidth, tall / c.clientHeight)
    const e = edge.current
    return Math.max(wide / (c.clientWidth - e.l - e.r), tall / (c.clientHeight - e.t - e.b))
  }

  /** Zooms while the world point under (sx, sy) stays put. Coordinates are CSS pixels from the centre. */
  const zoom = (factor: number, sx = 0, sy = 0) => {
    const m = cam.current
    const next = Math.max(CLOSEST, Math.min(widest(), m.tmpp * factor))
    m.tx += sx * (m.tmpp - next)
    m.tz += sy * (m.tmpp - next)
    m.tmpp = next
    m.vx = m.vz = 0
  }

  const place = (sx: number, sy: number) => {
    const m = cam.current
    const x = m.x + sx * m.mpp
    const z = m.z + sy * m.mpp
    const w = store.state.waypoint
    const near = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z) < 14 * m.mpp
    if (w && near(w)) {
      store.send({ do: 'clearWaypoint' })
      sound('back')
      return
    }
    const b = store.state.blips.find(near)
    setWaypoint(b?.x ?? x, b?.z ?? z)
  }

  const warp = useGame(s => s.cheats.on.includes('UDANCHHOO'))
  /** Teleports to a screen point, or to the waypoint or the middle of the map when none is given. */
  const jump = (at?: { x: number; y: number } | null) => {
    const m = cam.current
    const w = store.state.waypoint
    const c = canvas.current
    if (!warp || !c) return
    sound('ok')
    if (at)
      store.send({
        do: 'teleport',
        x: m.x + (at.x - c.clientWidth / 2) * m.mpp,
        z: m.z + (at.y - c.clientHeight / 2) * m.mpp
      })
    else store.send({ do: 'teleport', x: w?.x ?? m.x, z: w?.z ?? m.z })
  }

  const go = (x: number, z: number, mpp?: number) => {
    const m = cam.current
    m.tx = x
    m.tz = z
    m.vx = m.vz = 0
    if (mpp) m.tmpp = Math.min(m.tmpp, mpp)
  }

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    // React listens to wheel events passively, which would let the page scroll.
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = c.getBoundingClientRect()
      zoom(
        1.0016 ** Math.max(-240, Math.min(240, e.deltaY * (e.deltaMode ? 30 : 1))),
        e.clientX - r.left - r.width / 2,
        e.clientY - r.top - r.height / 2
      )
    }
    c.addEventListener('wheel', wheel, { passive: false })
    return () => c.removeEventListener('wheel', wheel)
  })

  useFrame(dt => {
    const c = canvas.current
    const w = getWorld()
    if (!c || !w || !c.clientWidth) return
    const m = cam.current
    const s = store.state
    const oldWidth = c.width
    const ratio = fitCanvas(c)
    if (c.width !== oldWidth) {
      m.dirty = true
      edge.current = margins()
    }

    // Keys and stick.
    let kx = 0
    let ky = 0
    let kz = 0
    if (m.held.has('ArrowLeft') || m.held.has('KeyA')) kx--
    if (m.held.has('ArrowRight') || m.held.has('KeyD')) kx++
    if (m.held.has('ArrowUp') || m.held.has('KeyW')) ky--
    if (m.held.has('ArrowDown') || m.held.has('KeyS')) ky++
    if (m.held.has('Minus')) kz++
    if (m.held.has('Equal')) kz--
    const p = gamepad()
    if (p) {
      if (Math.hypot(p.axes[0], p.axes[1]) > 0.18) {
        kx += p.axes[0]
        ky += p.axes[1]
      }
      kz += (p.buttons[6]?.value ?? 0) - (p.buttons[7]?.value ?? 0)
      const a = !!p.buttons[0]?.pressed && document.activeElement === c
      if (a && !m.lastA) place(0, 0)
      m.lastA = !!p.buttons[0]?.pressed
      const x = !!p.buttons[2]?.pressed
      if (x && !m.lastX && s.waypoint) store.send({ do: 'clearWaypoint' })
      m.lastX = x
      const y = !!p.buttons[3]?.pressed
      if (y && !m.lastY) jump({ x: c.clientWidth / 2, y: c.clientHeight / 2 })
      m.lastY = y
    }
    if (kx || ky) {
      m.tx += kx * m.tmpp * 780 * dt
      m.tz += ky * m.tmpp * 780 * dt
      if (!cursorOn) setCursorOn(true)
    }
    if (kz) zoom(1 + kz * dt * 1.6)

    if (!drag.current.pointers.size && (Math.abs(m.vx) > 1 || Math.abs(m.vz) > 1)) {
      m.tx += m.vx * dt
      m.tz += m.vz * dt
      const slow = Math.exp(-dt * 5)
      m.vx *= slow
      m.vz *= slow
    }
    m.tmpp = Math.max(CLOSEST, Math.min(widest(), m.tmpp))
    const hx = (c.clientWidth / 2) * m.tmpp
    const hz = (c.clientHeight / 2) * m.tmpp
    const { x0, z0, nx, nz, tile } = w.h
    const e = edge.current
    const keep = (v: number, lo: number, hi: number) =>
      lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v))
    m.tx = keep(m.tx, x0 + hx - e.l * m.tmpp, x0 + nx * tile - hx + e.r * m.tmpp)
    m.tz = keep(m.tz, z0 + hz - e.t * m.tmpp, z0 + nz * tile - hz + e.b * m.tmpp)
    const ease = reducedMotion() || drag.current.pointers.size ? 1 : 1 - Math.exp(-dt * 16)
    const settle = (a: number, b: number, tiny: number) =>
      Math.abs(b - a) < tiny ? b : a + (b - a) * ease
    const px = m.x
    const pz = m.z
    const pm = m.mpp
    m.x = settle(m.x, m.tx, m.mpp * 0.1)
    m.z = settle(m.z, m.tz, m.mpp * 0.1)
    m.mpp = settle(m.mpp, m.tmpp, m.mpp * 0.0008)
    if (px !== m.x || pz !== m.z || pm !== m.mpp) m.dirty = true
    if (s.route !== m.route) {
      m.route = s.route
      m.path = new Path2D()
      if (s.route)
        for (let i = 0; i < s.route.length; i += 2) m.path.lineTo(s.route[i], s.route[i + 1])
      m.dirty = true
    }
    if (!m.dirty) return
    m.dirty = false
    paint(c, ratio)
  })

  const paint = (c: HTMLCanvasElement, ratio: number) => {
    const x = c.getContext('2d', { alpha: false }) as CanvasRenderingContext2D
    const m = cam.current
    const s = store.state
    const f = frame.current
    f.x = m.x
    f.z = m.z
    f.mpp = m.mpp / ratio
    f.w = c.width
    f.h = c.height
    f.px = c.width / 2
    f.py = c.height / 2
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.fillStyle = '#15205c'
    x.fillRect(0, 0, c.width, c.height)
    drawMap(x, f, 'atlas')
    const world = getWorld()
    if (world && !compact) {
      // The ruled margin of a miniature, just outside the painting.
      const { x0, z0, nx, nz, tile } = world.h
      for (const [out, width, color] of [
        [4, 8, '#ea3a24'],
        [10, 2.5, '#ffb91f']
      ] as const) {
        const d = out * m.mpp
        x.strokeStyle = color
        x.lineWidth = width * m.mpp
        x.strokeRect(x0 - d, z0 - d, nx * tile + d * 2, nz * tile + d * 2)
      }
    }
    if (m.route) {
      x.lineJoin = x.lineCap = 'round'
      x.strokeStyle = '#0b1034'
      x.lineWidth = 9 * m.mpp
      x.stroke(m.path)
      x.strokeStyle = '#ff2f7d'
      x.lineWidth = 5.5 * m.mpp
      x.stroke(m.path)
    }
    x.setTransform(1, 0, 0, 1, 0, 0)
    if (!m.opened) {
      m.opened = m.dirty = true
      return
    }

    // New names take a few ms of drawing a frame, and the rest wait for the next one.
    const until = performance.now() + 4
    // Landmarks first, then names. A name that would cover an earlier one is skipped.
    const boxes: number[] = []
    const free = (l: number, t: number, r: number, b: number) => {
      for (let i = 0; i < boxes.length; i += 4)
        if (l < boxes[i + 2] && r > boxes[i] && t < boxes[i + 3] && b > boxes[i + 1]) return false
      boxes.push(l, t, r, b)
      return true
    }
    const k = compact ? 0.72 : 1
    for (const l of LABELS) {
      if (m.mpp > l.upTo * (compact ? 0.8 : 1) || m.mpp < (l.from ?? 0)) continue
      toScreen(f, l.x, l.z, at)
      if (at.x < -150 || at.y < -100 || at.x > c.width + 150 || at.y > c.height + 100) continue
      if (performance.now() > until && !texts.has(textKey(l, ratio))) {
        m.dirty = true
        continue
      }
      const t = textSprite(l, ratio)
      const w = t.width * k
      const h = t.height * k
      let top = at.y - h / 2
      if (l.art) {
        const size = Math.max(40, Math.min(74, 54 * (l.upTo / m.mpp) ** 0.22)) * ratio * k
        if (!free(at.x - size / 2.4, at.y - size / 2, at.x + size / 2.4, at.y + size / 2.4))
          continue
        x.drawImage(
          artSprite(l.art, Math.round(size / 8) * 8),
          at.x - size / 2,
          at.y - size / 2,
          size,
          size
        )
        top = at.y + size / 2.4 + 1
      }
      if (free(at.x - w / 2, top, at.x + w / 2, top + h * 0.9))
        x.drawImage(t, at.x - w / 2, top, w, h)
    }

    const size = (compact ? 22 : 30) * ratio
    let near: Blip | null = null
    for (const b of s.blips) {
      // Everyday services would bury the city from far out.
      if (m.mpp > 12 && EVERYDAY.has(b.kind)) continue
      toScreen(f, b.x, b.z, at)
      x.drawImage(blipSprite(b.kind, size), at.x - size / 2, at.y - size / 2, size, size)
      if (m.hover && Math.hypot(at.x - m.hover.x * ratio, at.y - m.hover.y * ratio) < size * 0.6)
        near = b
    }
    if (s.waypoint) {
      toScreen(f, s.waypoint.x, s.waypoint.z, at)
      const w = size * 1.35
      x.drawImage(blipSprite('waypoint', Math.round(w)), at.x - w / 2, at.y - w * 0.92, w, w)
    }
    toScreen(f, s.me.x, s.me.z, at)
    x.translate(at.x, at.y)
    x.rotate(s.me.heading)
    x.scale(ratio * (compact ? 0.9 : 1.35), ratio * (compact ? 0.9 : 1.35))
    x.beginPath()
    x.moveTo(0, -12)
    x.lineTo(9, 10)
    x.lineTo(0, 5.5)
    x.lineTo(-9, 10)
    x.closePath()
    x.lineJoin = 'round'
    x.strokeStyle = '#0b1034'
    x.lineWidth = 7
    x.stroke()
    x.strokeStyle = '#ff2f7d'
    x.lineWidth = 2
    x.fillStyle = '#fff3dc'
    x.fill()
    x.setTransform(1, 0, 0, 1, 0, 0)

    if (near) {
      toScreen(f, near.x, near.z, at)
      x.font = `700 ${16 * ratio}px Anek`
      const w = x.measureText(near.label).width + 20 * ratio
      x.fillStyle = '#0b1034'
      x.fillRect(at.x - w / 2, at.y - size / 2 - 32 * ratio, w, 27 * ratio)
      x.fillStyle = BLIPS[near.kind].color
      x.fillRect(at.x - w / 2, at.y - size / 2 - 5 * ratio, w, 3 * ratio)
      x.fillStyle = '#fff3dc'
      x.textAlign = 'center'
      x.fillText(near.label, at.x, at.y - size / 2 - 12 * ratio)
    }

    if (bar.current && barText.current) {
      const metres = scaleStep(m.mpp)
      bar.current.style.width = `${metres / m.mpp}px`
      const text = metres >= 1000 ? `${metres / 1000} km` : `${metres} m`
      if (barText.current.textContent !== text) barText.current.textContent = text
    }
  }

  // Blips and the waypoint change from outside, so they force a repaint.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the effect runs because these values changed.
  useEffect(() => {
    cam.current.dirty = true
  }, [blips, waypoint])

  const local = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const kinds = useMemo(() => {
    const seen = new Map<Blip['kind'], Blip[]>()
    for (const b of blips) {
      const list = seen.get(b.kind)
      if (list) list.push(b)
      else seen.set(b.kind, [b])
    }
    return [...seen]
  }, [blips])
  const turn = useRef<Record<string, number>>({})

  return (
    <div className="absolute inset-0">
      <canvas
        ref={canvas}
        tabIndex={0}
        data-stick
        data-start={start ? '' : undefined}
        aria-label="Map of Udaipur. Use the arrow keys to move and Enter to set a waypoint."
        className="absolute inset-0 size-full cursor-crosshair touch-none outline-none"
        onKeyDown={e => {
          const code = e.code
          if (/^(Arrow|Key[WASD]$|Minus|Equal)/.test(code)) {
            cam.current.held.add(code)
            e.preventDefault()
            e.stopPropagation()
          } else if (code === 'KeyG' && warp) {
            if (!e.repeat)
              jump(
                cam.current.hover ?? {
                  x: e.currentTarget.clientWidth / 2,
                  y: e.currentTarget.clientHeight / 2
                }
              )
            e.preventDefault()
            e.stopPropagation()
          } else if (code === 'Enter' || code === 'Space') {
            if (!e.repeat) place(0, 0)
            setCursorOn(true)
            e.preventDefault()
            e.stopPropagation()
          }
        }}
        onKeyUp={e => cam.current.held.delete(e.code)}
        onBlur={() => cam.current.held.clear()}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId)
          const d = drag.current
          d.pointers.set(e.pointerId, local(e))
          d.moved = 0
          d.gap = 0
          cam.current.vx = cam.current.vz = 0
          setCursorOn(false)
        }}
        onPointerMove={e => {
          const d = drag.current
          const m = cam.current
          const now = local(e)
          const before = d.pointers.get(e.pointerId)
          if (!before) {
            m.hover = now
            if (store.state.blips.length) m.dirty = true
            return
          }
          d.pointers.set(e.pointerId, now)
          const dx = now.x - before.x
          const dy = now.y - before.y
          d.moved += Math.hypot(dx, dy)
          const share = 1 / d.pointers.size
          m.tx -= dx * m.tmpp * share
          m.tz -= dy * m.tmpp * share
          m.vx = m.vx * 0.6 - dx * m.tmpp * 24
          m.vz = m.vz * 0.6 - dy * m.tmpp * 24
          if (d.pointers.size === 2) {
            const [a, b] = [...d.pointers.values()]
            const gap = Math.hypot(a.x - b.x, a.y - b.y)
            const c = e.currentTarget
            if (d.gap)
              zoom(
                d.gap / gap,
                (a.x + b.x) / 2 - c.clientWidth / 2,
                (a.y + b.y) / 2 - c.clientHeight / 2
              )
            d.gap = gap
          }
        }}
        onPointerUp={e => {
          const d = drag.current
          const c = e.currentTarget
          const p = local(e)
          const alone = d.pointers.size === 1
          d.pointers.delete(e.pointerId)
          d.gap = 0
          if (alone && d.moved < 6) place(p.x - c.clientWidth / 2, p.y - c.clientHeight / 2)
        }}
        onDoubleClick={e => {
          const r = e.currentTarget.getBoundingClientRect()
          jump({ x: e.clientX - r.left, y: e.clientY - r.top })
        }}
        onPointerCancel={e => drag.current.pointers.delete(e.pointerId)}
        onPointerLeave={() => {
          cam.current.hover = null
          cam.current.dirty = true
        }}
        onContextMenu={e => e.preventDefault()}
      />
      {(cursorOn || pad) && (
        <svg
          viewBox="-20 -20 40 40"
          className="pointer-events-none absolute top-1/2 left-1/2 size-[2.6rem] -translate-1/2"
          fill="none"
          aria-hidden="true"
        >
          <path d="M0-18v11M0 18V7M-18 0h11M18 0H7" stroke="#0b1034" strokeWidth="6" />
          <path d="M0-18v11M0 18V7M-18 0h11M18 0H7" stroke="#ff2f7d" strokeWidth="2.6" />
        </svg>
      )}
      <div
        className={`pointer-events-none absolute flex flex-col ${compact ? 'bottom-2 left-2 text-[0.85rem]' : 'bottom-[4.6rem] left-[1.6rem] text-[1.15rem]'}`}
      >
        <span ref={barText} className="inked figures leading-tight font-bold" />
        <div ref={bar} className="border-raat bg-chuna h-[0.5rem] border-2" />
      </div>
      {!compact && (
        <div className="bg-raat/92 absolute top-[6.4rem] right-[1.4rem] flex max-h-[calc(100%-11rem)] w-[14.5rem] flex-col p-2">
          <button
            type="button"
            className="ribbon flex items-center gap-2.5 px-3 py-1.5 text-left text-[1.2rem]"
            onClick={() => go(store.state.me.x, store.state.me.z, 3)}
          >
            <svg viewBox="-12 -13 24 26" className="size-[1.6rem]" aria-hidden="true">
              <path d="M0-11L8 10 0 5.500-8 10Z" fill="#fff3dc" />
            </svg>
            You
          </button>
          {warp && (
            <button
              type="button"
              className="ribbon flex items-center gap-2.5 px-3 py-1.5 text-left text-[1.2rem]"
              onClick={() => jump()}
            >
              <Icon name="play" className="text-haldi size-[1.6rem]" />
              Teleport Here
              <span className="ml-auto">
                <Cap k="G" pad="Y" />
              </span>
            </button>
          )}
          {waypoint && (
            <button
              type="button"
              className="ribbon flex items-center gap-2.5 px-3 py-1.5 text-left text-[1.2rem]"
              onClick={() => {
                store.send({ do: 'clearWaypoint' })
                sound('back')
                canvas.current?.focus()
              }}
            >
              <Icon name="waypoint" className="text-rani size-[1.6rem]" />
              Clear Waypoint
            </button>
          )}
          <div className="scroll min-h-0">
            {kinds.map(([kind, list]) => (
              <button
                key={kind}
                type="button"
                className="ribbon flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[1.2rem]"
                onClick={() => {
                  const i = (turn.current[kind] ?? -1) + 1
                  turn.current[kind] = i
                  const b = list[i % list.length]
                  go(b.x, b.z, 3)
                }}
              >
                <span style={{ color: BLIPS[kind].color }}>
                  <Icon name={kind} className="size-[1.6rem]" />
                </span>
                {BLIPS[kind].name}
                {list.length > 1 && (
                  <span className="figures text-dhool ml-auto pr-3">{list.length}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
      {compact && (
        <div className="absolute right-2 bottom-2 flex flex-col gap-1.5">
          {(['+', '−'] as const).map(t => (
            <button
              key={t}
              type="button"
              aria-label={t === '+' ? 'Zoom In' : 'Zoom Out'}
              className="focusable bg-raat grid size-[2.2rem] place-items-center text-[1.5rem] leading-none font-bold"
              onClick={() => zoom(t === '+' ? 0.6 : 1.7)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function MapHints() {
  const pad = usePad()
  const warp = useGame(s => s.cheats.on.includes('UDANCHHOO'))
  const teleport = warp && (
    <span>{pad ? <PadCap k="Y" /> : <Cap k="Double-Click" />} Teleport Here</span>
  )
  return pad ? (
    <>
      <span>
        <PadCap k="LS" /> Move
      </span>
      <span>
        <PadCap k="LT" /> <PadCap k="RT" /> Zoom
      </span>
      <span>
        <PadCap k="A" /> Set Waypoint
      </span>
      {teleport}
    </>
  ) : (
    <>
      <span>
        <Cap k="Drag" /> Move
      </span>
      <span>
        <Cap k="Scroll" /> Zoom
      </span>
      <span>
        <Cap k="Click" /> Set Waypoint
      </span>
      {teleport}
    </>
  )
}
