/** Key hints. They show PS5 or Xbox buttons after you touch a controller. */
import { Fragment } from 'react'
import type { PadBrand } from '../game/gamepad'
import { usePad, usePadBrand } from './nav'
import { PAD_KEYS } from './text'

/** Controller buttons are named after the Xbox layout. These are the other names they go by. */
const NAMES: Record<PadBrand, Record<string, string>> = {
  xbox: { L3: 'Press LS', R3: 'Press RS', Back: 'View', Start: 'Menu' },
  playstation: {
    LB: 'L1',
    RB: 'R1',
    LT: 'L2',
    RT: 'R2',
    LS: 'L',
    RS: 'R',
    Back: 'Create',
    Start: 'Options'
  }
}
const FACE = ['A', 'B', 'X', 'Y']
const XBOX = ['#107c10', '#c5281c', '#1b5fb8', '#b57900']
/** Cross, circle, square, and triangle, in a 20 unit box. */
const SHAPES: [path: string, color: string][] = [
  ['M4.500 4.500 15.500 15.500M15.500 4.500 4.500 15.500', '#2f63c9'],
  ['M10 3.500a6.500 6.500 0 1 0 .01 0Z', '#c4303f'],
  ['M4 4H16V16H4Z', '#b0428f'],
  ['M10 3.500 17 15.800H3Z', '#16857a']
]

/** One controller button, drawn the way it looks on the pad. */
export function PadCap({ k }: { k: string }) {
  const brand = usePadBrand()
  const i = FACE.indexOf(k)
  if (i < 0) return <kbd className="cap">{NAMES[brand][k] ?? k.replace('D-', 'D-pad ')}</kbd>
  if (brand === 'xbox')
    return (
      <kbd className="cap rounded-full" style={{ color: XBOX[i] }}>
        {k}
      </kbd>
    )
  const [path, color] = SHAPES[i]
  return (
    <kbd className="cap rounded-full" aria-label={['Cross', 'Circle', 'Square', 'Triangle'][i]}>
      <svg viewBox="0 0 20 20" className="size-[1em]" aria-hidden="true">
        <path d={path} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" />
      </svg>
    </kbd>
  )
}

export function Cap({ k, pad }: { k: string; pad?: string }) {
  const name = pad ?? PAD_KEYS[k]
  return usePad() && name ? <PadCap k={name} /> : <kbd className="cap">{k}</kbd>
}

/** Text with {key} parts drawn as key caps. {key|button} names the controller button where the usual one is wrong. */
export function Keyed({ text }: { text: string }) {
  return text.split(/\{([^}]+)\}/).map((part, i) =>
    i % 2 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one string never reorder.
      <Cap key={i} k={part.split('|')[0]} pad={part.split('|')[1]} />
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one string never reorder.
      <Fragment key={i}>{part}</Fragment>
    )
  )
}
