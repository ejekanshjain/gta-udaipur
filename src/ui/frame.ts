/** One animation loop shared by every moving part of the HUD. */
import { useEffect, useRef } from 'react'

type Tick = (dt: number, now: number) => void

const ticks = new Set<Tick>()
let running = 0
let last = 0
/** Milliseconds of script the interface used in the last frame. The dev page reads it. */
export const cost = { frame: 0 }

function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  const from = performance.now()
  for (const f of ticks) f(dt, now)
  cost.frame = performance.now() - from
  running = ticks.size ? requestAnimationFrame(loop) : 0
}

/** Runs f before every paint while the component is mounted. f may read fresh props. */
export function useFrame(f: Tick) {
  const latest = useRef(f)
  latest.current = f
  useEffect(() => {
    const tick: Tick = (dt, now) => latest.current(dt, now)
    ticks.add(tick)
    if (!running) {
      last = performance.now()
      running = requestAnimationFrame(loop)
    }
    return () => {
      ticks.delete(tick)
    }
  }, [])
}

const calm = matchMedia('(prefers-reduced-motion: reduce)')
export const reducedMotion = () => calm.matches

/** Box size of each canvas. Asking the page for it every frame makes the browser lay everything out again. */
const boxes = new WeakMap<Element, [w: number, h: number]>()
const watch = new ResizeObserver(list => {
  for (const e of list) boxes.set(e.target, [e.contentRect.width, e.contentRect.height])
})

/** Width and height of an element's box in CSS pixels, as the page last laid it out. Reading it costs no layout. */
export function boxOf(c: Element) {
  let box = boxes.get(c)
  if (!box) {
    box = [c.clientWidth, c.clientHeight]
    boxes.set(c, box)
    watch.observe(c)
  }
  return box
}

/** Sizes a canvas to its box. Returns the pixel ratio. */
export function fitCanvas(c: HTMLCanvasElement, max = 2) {
  const box = boxOf(c)
  const ratio = Math.min(max, devicePixelRatio || 1)
  const w = Math.round(box[0] * ratio)
  const h = Math.round(box[1] * ratio)
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  return ratio
}
