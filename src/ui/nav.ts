/** Menu control for keyboard, mouse, and gamepad. The top menu on the stack owns all input. */
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { gamepad, onPad, padBrand, padInUse, setPadInUse } from '../game/gamepad'
import { store } from '../game/store'

export type Action =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'ok'
  | 'back'
  | 'prev'
  | 'next'
  | 'alt'
  | 'map'
  | 'phone'
  | 'pause'
/** Return true when the menu handled the action itself. */
type Handler = (a: Action) => boolean | undefined

interface Menu {
  root: HTMLElement
  on: { current: Handler }
}

const stack: Menu[] = []
const FOCUSABLE =
  'button:not(:disabled):not([tabindex="-1"]), a[href], input:not(:disabled), [tabindex="0"]'

export const sound = (id: 'move' | 'ok' | 'back' | 'tab' | 'shutter') =>
  store.send({ do: 'sound', id })

const KEYS: Record<string, Action> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
  Enter: 'ok',
  Space: 'ok',
  Escape: 'back',
  Backspace: 'back',
  KeyQ: 'prev',
  KeyE: 'next',
  KeyM: 'map',
  KeyT: 'phone',
  KeyP: 'pause'
}

/** Pages of text have nothing to focus, so the same keys scroll them. */
const scroll = (page: Element | null, a: Action) =>
  page?.scrollBy({
    top: (a === 'down' ? 1 : a === 'up' ? -1 : 0) * page.clientHeight * 0.3,
    behavior: 'smooth'
  })

/** Moves focus to the closest control in a direction. */
function step(root: HTMLElement, a: Action) {
  const from = document.activeElement
  const all = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    e => e.offsetParent !== null || e.getClientRects().length > 0
  )
  if (!from || !root.contains(from)) {
    const page = root.querySelector('[data-page].scroll')
    if (page && !page.querySelector(FOCUSABLE)) scroll(page, a)
    else all[0]?.focus()
    return
  }
  let r = from.getBoundingClientRect()
  // The map fills the screen, so directions start from its centre.
  if (from.hasAttribute('data-stick'))
    r = new DOMRect(r.left + r.width / 2, r.top + r.height / 2, 0, 0)
  const vertical = a === 'up' || a === 'down'
  const sign = a === 'down' || a === 'right' ? 1 : -1
  let best: HTMLElement | null = null
  let score = 1e9
  for (const e of all) {
    if (e === from) continue
    const b = e.getBoundingClientRect()
    const along = vertical
      ? sign > 0
        ? b.top - r.bottom
        : r.top - b.bottom
      : sign > 0
        ? b.left - r.right
        : r.left - b.right
    if (along < -4) continue
    // Gap between the two boxes on the other axis. Overlapping boxes score best.
    const across = vertical
      ? Math.max(0, b.left - r.right, r.left - b.right)
      : Math.max(0, b.top - r.bottom, r.top - b.bottom)
    const centre = vertical
      ? Math.abs(b.left + b.width / 2 - r.left - r.width / 2)
      : Math.abs(b.top + b.height / 2 - r.top - r.height / 2)
    const s = Math.max(0, along) + across * 3 + centre * 0.12
    if (s < score) {
      score = s
      best = e
    }
  }
  if (!best) {
    scroll(root.querySelector('[data-page].scroll'), a)
    return
  }
  best.focus()
  best.scrollIntoView({ block: 'nearest' })
  sound('move')
}

const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

/** Nudges a slider the way a drag would, so React sees the change. */
function slide(e: HTMLInputElement, a: Action) {
  const v = Number(e.value) + (a === 'right' ? 1 : -1) * Number(e.step || 1)
  setValue?.call(e, String(v))
  e.dispatchEvent(new Event('input', { bubbles: true }))
}

function act(a: Action, fromPad: boolean) {
  const menu = stack.at(-1)
  if (!menu) return
  if (menu.on.current(a)) return
  const e = document.activeElement
  if (a === 'left' || a === 'right') {
    if (e instanceof HTMLInputElement && e.type === 'range') return slide(e, a)
    step(menu.root, a)
  } else if (a === 'up' || a === 'down') step(menu.root, a)
  else if (a === 'ok' && e instanceof HTMLElement && menu.root.contains(e)) {
    if (fromPad || !(e instanceof HTMLButtonElement)) e.click()
  }
}

window.addEventListener('keydown', e => {
  setPadInUse(false)
  const a = KEYS[e.code]
  if (!stack.length || !a || e.ctrlKey || e.altKey || e.metaKey) return
  const button = document.activeElement instanceof HTMLButtonElement
  // Buttons already answer Enter and Space.
  if (a === 'ok' && button) {
    if (e.repeat) e.preventDefault()
    return
  }
  e.preventDefault()
  // Closing a menu puts the game back in play at once. The game must not see the same Escape and pause again.
  e.stopImmediatePropagation()
  act(a, false)
})

window.addEventListener('pointermove', e => {
  if (e.movementX || e.movementY) setPadInUse(false)
  const menu = stack.at(-1)
  if (!menu || e.pointerType === 'touch') return
  const t = (e.target as Element).closest?.<HTMLElement>(FOCUSABLE)
  // The pointer and the keyboard share one highlight.
  if (t && t !== document.activeElement && menu.root.contains(t) && !e.buttons)
    t.focus({ preventScroll: true })
})

/** True while the last input came from a gamepad, so key hints show pad buttons. */
export const usePad = () => useSyncExternalStore(onPad, padInUse)

/** The controller in your hands, so hints show its own symbols. */
export const usePadBrand = () => useSyncExternalStore(onPad, padBrand)

const BUTTONS: [number, Action][] = [
  [0, 'ok'],
  [1, 'back'],
  [2, 'alt'],
  [4, 'prev'],
  [5, 'next'],
  [8, 'back'],
  [9, 'back'],
  [12, 'up'],
  [13, 'down'],
  [14, 'left'],
  [15, 'right']
]
const held = new Map<Action, number>()
let first = true

function poll() {
  const p = gamepad()
  if (p) {
    const now = performance.now()
    const down = new Set<Action>()
    for (const [i, a] of BUTTONS) if (p.buttons[i]?.pressed) down.add(a)
    // The map pans with the stick, so it opts out of stick navigation.
    if (!document.activeElement?.hasAttribute('data-stick')) {
      if (p.axes[1] < -0.6) down.add('up')
      if (p.axes[1] > 0.6) down.add('down')
      if (p.axes[0] < -0.6) down.add('left')
      if (p.axes[0] > 0.6) down.add('right')
    }
    if (down.size) setPadInUse(true)
    for (const a of down) {
      const next = held.get(a)
      if (next === undefined) {
        held.set(a, now + 380)
        // A button still down from play must not press the first menu item.
        if (!first) act(a, true)
      } else if (now > next && ['up', 'down', 'left', 'right'].includes(a)) {
        held.set(a, now + 110)
        act(a, true)
      }
    }
    for (const a of held.keys()) if (!down.has(a)) held.delete(a)
  }
  first = false
  if (stack.length) requestAnimationFrame(poll)
}

/** Makes an element a menu. It takes focus on open and gives it back on close. */
export function useMenu<T extends HTMLElement>(on: Handler) {
  const ref = useRef<T>(null)
  const handler = useRef(on)
  handler.current = on
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const before = document.activeElement
    const menu = { root, on: handler }
    stack.push(menu)
    if (stack.length === 1) {
      first = true
      requestAnimationFrame(poll)
    }
    const start = root.querySelector<HTMLElement>('[data-start]') ?? root.querySelector(FOCUSABLE)
    ;(start as HTMLElement | null)?.focus({ preventScroll: true })
    return () => {
      stack.splice(stack.indexOf(menu), 1)
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true })
    }
  }, [])
  return ref
}
