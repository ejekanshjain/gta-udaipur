/** Key hints. They show gamepad buttons after you touch a gamepad. */
import { Fragment } from 'react'
import { usePad } from './nav'
import { PAD_KEYS } from './text'

export function Cap({ k, pad }: { k: string; pad?: string }) {
  const onPad = usePad()
  return <kbd className="cap">{onPad ? (pad ?? PAD_KEYS[k] ?? k) : k}</kbd>
}

/** Text with {key} parts drawn as key caps. */
export function Keyed({ text }: { text: string }) {
  return text.split(/\{([^}]+)\}/).map((part, i) =>
    i % 2 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one string never reorder.
      <Cap key={i} k={part} />
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of one string never reorder.
      <Fragment key={i}>{part}</Fragment>
    )
  )
}
