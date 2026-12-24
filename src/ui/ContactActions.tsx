/** What you can ask of a contact, shared by the phone and the pause menu. */
import { type Contact, store } from '../game/store'
import { sound } from './nav'

/** Friendship from 0 to 100, drawn as ten marigolds. */
export function Friendship({ love }: { love: number }) {
  return (
    <div className="flex items-center gap-1" role="img" aria-label={`Friendship ${love} of 100`}>
      {Array.from({ length: 10 }, (_, i) => (
        <svg
          // biome-ignore lint/suspicious/noArrayIndexKey: these are identical flowers in a fixed order.
          key={i}
          viewBox="-12 -12 24 24"
          className="size-[1.3rem]"
          aria-hidden="true"
        >
          {[0, 45, 90, 135].map(a => (
            <ellipse
              key={a}
              rx="11"
              ry="4.600"
              transform={`rotate(${a})`}
              fill={i * 10 < love ? '#ff8a1f' : '#26388c'}
            />
          ))}
          <circle r="4" fill={i * 10 < love ? '#ffd23f' : '#15205c'} />
        </svg>
      ))}
    </div>
  )
}

export function ContactActions({ contact }: { contact: Contact }) {
  return (
    <div className="flex flex-col">
      {contact.actions.map((a, i) => (
        <button
          key={a.id}
          type="button"
          data-start={i === 0 ? '' : undefined}
          aria-disabled={a.off}
          className={`ribbon flex flex-col py-2 pr-6 pl-4 text-left ${a.off ? 'opacity-60' : ''}`}
          onClick={() => {
            // A favour you can't ask for yet stays readable, so its note says why.
            if (a.off) return sound('back')
            sound('ok')
            store.send({ do: 'call', id: contact.id, action: a.id })
          }}
        >
          <span className="text-[1.25rem] leading-tight">{a.name}</span>
          <span className="text-dhool text-[1rem] leading-tight font-medium">{a.note}</span>
        </button>
      ))}
    </div>
  )
}
