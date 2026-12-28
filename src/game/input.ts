import { gamepad, watchPad } from './gamepad'

export type Button =
  | 'jump'
  | 'sprint'
  | 'enter'
  | 'use'
  | 'aim'
  | 'fire'
  | 'reload'
  | 'wheel'
  | 'crouch'
  | 'cover'
  | 'handbrake'
  | 'horn'
  | 'radio'
  | 'camera'
  | 'pause'
  | 'map'
  | 'phone'
  | 'hero'
  | 'special'
  | 'up'
  | 'down'
  | 'yawLeft'
  | 'yawRight'
  | 'lookBack'
  | 'lamp'
  | 'left'
  | 'right'
  | 'hazard'
  | 'film'

const KEYS: Record<string, Button[]> = {
  Space: ['jump', 'handbrake'],
  ShiftLeft: ['sprint', 'up'],
  ShiftRight: ['sprint', 'up'],
  ControlLeft: ['crouch', 'down'],
  KeyF: ['enter'],
  KeyE: ['use', 'yawRight'],
  KeyQ: ['radio', 'yawLeft', 'cover'],
  KeyR: ['reload'],
  KeyH: ['horn'],
  KeyV: ['camera'],
  KeyC: ['lookBack'],
  Tab: ['wheel'],
  Escape: ['pause'],
  KeyP: ['pause'],
  KeyM: ['map'],
  KeyT: ['phone'],
  KeyX: ['hero'],
  KeyZ: ['special'],
  KeyL: ['lamp'],
  Comma: ['left'],
  Period: ['right'],
  Slash: ['hazard'],
  KeyB: ['film']
}

/** The wheel button picks what you scrolled to in a conversation. */
const MOUSE: Record<number, Button> = { 0: 'fire', 1: 'use', 2: 'aim' }

/** Standard gamepad layout: button index to actions. */
const PAD: Button[][] = [
  ['sprint', 'up'],
  ['reload', 'down', 'film'],
  ['jump', 'lamp'],
  ['enter'],
  ['wheel', 'yawLeft'],
  ['handbrake', 'yawRight', 'cover'],
  ['aim', 'down'],
  ['fire', 'up'],
  ['map'],
  ['pause'],
  ['horn', 'crouch'],
  ['camera'],
  ['phone'],
  ['hero'],
  ['radio'],
  ['use']
]

const dead = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84)

/** Reads the keyboard, mouse, and gamepad into one set of actions. Only live while the game has focus. */
export class Input {
  private readonly down = new Set<Button>()
  private readonly edge = new Set<Button>()
  private readonly keys = new Set<string>()
  /** Keys that went down since the last frame. A tap shorter than a frame still counts for one. */
  private readonly taps = new Set<string>()
  private readonly padDown = new Set<Button>()
  /** Look movement since the last frame, in radians before sensitivity. */
  lookX = 0
  lookY = 0
  wheel = 0
  /** Move stick: x right, y forward. */
  moveX = 0
  moveY = 0
  /** Whether the stick gives the move, so its light push can walk and its full push jog. */
  stick = false
  /** Analogue pedals, 0 to 1. */
  gas = 0
  brake = 0
  /** False while a menu is open. */
  active = false
  /** Called when the browser takes the mouse away or hides the tab during play. */
  onAway: () => void = () => {}
  /** Sees every typed letter first. Return true to keep it from the controls, as cheat codes do. */
  onLetter: ((letter: string) => boolean) | null = null
  private readonly off = new AbortController()

  constructor(private readonly canvas: HTMLElement) {
    const o = { signal: this.off.signal }
    window.addEventListener('keydown', e => this.key(e, true), o)
    window.addEventListener('keyup', e => this.key(e, false), o)
    window.addEventListener('blur', () => this.clear(), o)
    // Escape frees the mouse without sending a key, so a lost lock is the sign to pause.
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (this.active && document.pointerLockElement !== canvas) this.onAway()
      },
      o
    )
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden && this.active) this.onAway()
      },
      o
    )
    canvas.addEventListener('contextmenu', e => e.preventDefault(), o)
    canvas.addEventListener(
      'mousedown',
      e => {
        if (!this.active) return
        if (document.pointerLockElement !== canvas) {
          this.capture()
          return
        }
        this.set(MOUSE[e.button] ?? 'fire', true)
      },
      o
    )
    window.addEventListener('mouseup', e => this.set(MOUSE[e.button] ?? 'fire', false), o)
    window.addEventListener(
      'mousemove',
      e => {
        if (!this.active || document.pointerLockElement !== canvas) return
        this.lookX += e.movementX * 0.0023
        this.lookY += e.movementY * 0.0023
      },
      o
    )
    window.addEventListener(
      'wheel',
      e => {
        if (this.active) this.wheel += Math.sign(e.deltaY)
      },
      { ...o, passive: true }
    )
  }

  /** Hides the cursor and locks it to the game. */
  capture() {
    try {
      const p = this.canvas.requestPointerLock() as Promise<void> | undefined
      p?.catch(() => {})
    } catch {
      // Some browsers refuse right after Escape. The next click tries again.
    }
  }

  release() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }

  private key(e: KeyboardEvent, on: boolean) {
    if (e.target instanceof HTMLInputElement) return
    if (on && !this.active) return
    // Crouch is Ctrl, so without this Ctrl and R would reload the page instead of the gun.
    if (this.active && (e.ctrlKey || e.altKey) && e.code in KEYS) e.preventDefault()
    if (on && !e.repeat && !e.ctrlKey && !e.altKey && e.code.startsWith('Key'))
      if (this.onLetter?.(e.code.slice(3)) && !'WASDRC'.includes(e.code.slice(3)))
        // Typed codes keep only the letters that open or board things. Walking and reloading always work.
        return
    if (e.code === 'Tab' || e.code === 'Space' || e.code === 'Slash') e.preventDefault()
    if (on) {
      this.keys.add(e.code)
      this.taps.add(e.code)
    } else this.keys.delete(e.code)
    if (!e.repeat) for (const b of KEYS[e.code] ?? []) this.set(b, on)
  }

  private set(b: Button, on: boolean) {
    if (on) {
      // The browser can lose a release, so every fresh press counts even when the button still seems to be down.
      this.edge.add(b)
      this.down.add(b)
    } else this.down.delete(b)
  }

  clear() {
    this.keys.clear()
    this.taps.clear()
    this.down.clear()
    this.edge.clear()
    this.lookX = this.lookY = this.wheel = 0
    this.moveX = this.moveY = this.gas = this.brake = 0
  }

  /** Polls the gamepad and merges both devices. Call once at the start of a frame. */
  poll(dt: number) {
    const k = this.keys
    const on = (...c: string[]) => (c.some(x => k.has(x) || this.taps.has(x)) ? 1 : 0)
    this.moveX = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft')
    this.moveY = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown')
    this.gas = on('KeyW', 'ArrowUp')
    this.brake = on('KeyS', 'ArrowDown')
    watchPad()
    this.stick = false
    const pad = gamepad()
    if (!pad) return
    if (!this.active) {
      // The press that closes a menu must not also act in the game.
      PAD.forEach((list, i) => {
        for (const b of list)
          if ((pad.buttons[i]?.value ?? 0) > 0.4) this.padDown.add(b)
          else this.padDown.delete(b)
      })
      return
    }
    const x = dead(pad.axes[0])
    const y = dead(pad.axes[1])
    if (x || y) {
      this.stick = true
      this.moveX = x
      this.moveY = -y
    }
    const lx = dead(pad.axes[2])
    const ly = dead(pad.axes[3])
    this.lookX += lx * Math.abs(lx) * 3.4 * dt
    this.lookY += ly * Math.abs(ly) * 2.3 * dt
    this.gas = Math.max(this.gas, pad.buttons[7]?.value ?? 0)
    this.brake = Math.max(this.brake, pad.buttons[6]?.value ?? 0)
    // Pressing both sticks in is the ability. Alone they keep their own jobs.
    const both = !!pad.buttons[10]?.pressed && !!pad.buttons[11]?.pressed
    if (both && !this.padDown.has('special')) {
      this.padDown.add('special')
      this.set('special', true)
    } else if (!both && this.padDown.delete('special')) this.set('special', false)
    PAD.forEach((list, i) => {
      const p = (pad.buttons[i]?.value ?? 0) > 0.4
      for (const b of list) {
        if (p && !this.padDown.has(b)) {
          this.padDown.add(b)
          this.set(b, true)
        } else if (!p && this.padDown.delete(b)) this.set(b, false)
      }
    })
  }

  held(b: Button) {
    return this.down.has(b)
  }

  /** True once, on the frame a button goes down. */
  hit(b: Button) {
    return this.edge.has(b)
  }

  /** Forgets presses and look movement. Call at the end of a frame. */
  end() {
    this.edge.clear()
    this.taps.clear()
    this.lookX = this.lookY = this.wheel = 0
  }

  dispose() {
    this.off.abort()
  }
}
