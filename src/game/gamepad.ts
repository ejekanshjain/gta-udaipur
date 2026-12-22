/** PS5, PS4, and Xbox controllers: which one you hold, whether you are using it, and its vibration. */
export type PadBrand = 'xbox' | 'playstation'

let last = -1
let using = false
let vibrates = true
const subs = new Set<() => void>()

const touched = (p: Gamepad) =>
  p.buttons.some(b => b.pressed) || p.axes.some(a => Math.abs(a) > 0.6)

/** The controller you touched last. Browsers list its buttons in one agreed order, or we can't read it. */
export function gamepad(): Gamepad | null {
  let found: Gamepad | null = null
  for (const p of navigator.getGamepads?.() ?? []) {
    if (!p?.connected || p.mapping !== 'standard') continue
    if (touched(p)) last = p.index
    if (!found || p.index === last) found = p
  }
  return found
}

/** Sony controllers report vendor 054c, or a name such as "DualSense Wireless Controller". */
export const brandOf = (id: string): PadBrand =>
  /054c|dualsense|dualshock|playstation|sony|^wireless controller/i.test(id)
    ? 'playstation'
    : 'xbox'

export const padBrand = (): PadBrand => brandOf(gamepad()?.id ?? '')

/** True while the last input came from a controller. */
export const padInUse = () => using

export function setPadInUse(on: boolean) {
  if (using === on) return
  using = on
  // The mouse pointer hides while you play with a controller.
  document.documentElement.classList.toggle('pad', on)
  for (const f of subs) f()
}

/** Runs f whenever you switch between controller and keyboard, or plug a controller in or out. */
export function onPad(f: () => void) {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}

/** Notices a controller during play, when no menu reads it. */
export function watchPad() {
  if (using) return
  const p = gamepad()
  if (p && touched(p)) setPadInUse(true)
}

export function setVibration(on: boolean) {
  vibrates = on
}

/** Shakes the controller. strong is the heavy motor and weak the light one, from 0 to 1. */
export function rumble(strong: number, weak: number, ms: number) {
  if (!vibrates || !using) return
  gamepad()
    ?.vibrationActuator?.playEffect('dual-rumble', {
      duration: ms,
      strongMagnitude: Math.min(1, strong),
      weakMagnitude: Math.min(1, weak)
    })
    // Some controllers and browsers have no motors to drive.
    .catch(() => {})
}

for (const e of ['gamepadconnected', 'gamepaddisconnected'])
  window.addEventListener(e, () => {
    if (!gamepad()) using = false
    for (const f of subs) f()
  })
