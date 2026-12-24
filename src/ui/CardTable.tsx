/** Teen patti: the pot, who is still in, your three cards, and what you can do. */
import { RANKS, SUITS } from '../game/activities/games/cards'
import type { CardPlayer, CardTable as Table } from '../game/activities/types'
import { Keyed } from './Keys'

const count = new Intl.NumberFormat('en-IN')

function Card({ card, small, turn }: { card: number | null; small?: boolean; turn: number }) {
  const size = small ? 'h-[4.3rem] w-[3rem]' : 'h-[9.4rem] w-[6.6rem]'
  const lean = { transform: `rotate(${turn}deg)` }
  if (card === null)
    return (
      <div
        className={`${size} border-chuna border-[0.24rem] shadow-[0_0_0_0.14rem_var(--color-raat)]`}
        style={lean}
      >
        <div className="leheriya size-full" />
      </div>
    )
  const red = card % 2 === 1
  const [rank, suit] = [RANKS[card >> 2], SUITS[card & 3]]
  return (
    <div
      className={`${size} bg-chuna relative font-extrabold shadow-[0_0_0_0.14rem_var(--color-raat)] ${red ? 'text-[#d3261a]' : 'text-raat'}`}
      style={lean}
      role="img"
      aria-label={`${rank} ${suit}`}
    >
      <span
        className={`tight absolute top-[0.1em] left-[0.25em] leading-none ${small ? 'text-[1.5rem]' : 'text-[2.6rem]'}`}
      >
        {rank}
      </span>
      <span
        className={`absolute right-[0.18em] bottom-0 leading-none ${small ? 'text-[2.1rem]' : 'text-[4.8rem]'}`}
      >
        {suit}
      </span>
    </div>
  )
}

function Rival({ p }: { p: CardPlayer }) {
  return (
    <div className={`w-[14rem] ${p.packed ? 'opacity-45' : ''}`}>
      <div
        className={`bg-raat px-3 py-1.5 ${p.turn ? 'shadow-[inset_0_-0.3rem_0_var(--color-haldi)]' : ''}`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[1.25rem]">{p.name}</span>
          <span className="figures tight text-haldi text-[1.4rem] font-extrabold">
            {count.format(p.chips)}
          </span>
        </div>
        <div className="text-dhool text-[1.05rem]">
          {p.packed ? 'Packed' : p.seen ? 'Has looked' : 'Playing blind'}
        </div>
      </div>
      <div className="mt-2 flex justify-center gap-1">
        {!p.packed &&
          (p.cards ?? [null, null, null]).map((c, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a hand is three fixed places.
            <Card key={i} card={c} small turn={(i - 1) * 5} />
          ))}
      </div>
      {p.said && (
        <p className="inked mt-1.5 text-center text-[1.2rem] leading-tight text-balance">
          “{p.said}”
        </p>
      )}
    </div>
  )
}

export default function CardTable({ table: t }: { table: Table }) {
  const [me, ...rest] = t.players
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute inset-x-0 top-[1.4rem] flex justify-center gap-[2.4rem]">
        {rest.map(p => (
          <Rival key={p.name} p={p} />
        ))}
      </div>
      <div className="absolute top-[1.4rem] left-[1.7rem]">
        <div className="bg-haldi text-raat px-4 py-1.5">
          <div className="text-[1.1rem] leading-tight font-extrabold">Pot</div>
          <div className="figures font-sign text-[2.6rem] leading-none">{count.format(t.pot)}</div>
        </div>
        <div className="bg-raat text-dhool mt-1 px-4 py-1 text-[1.15rem]">Hand {t.deal}</div>
      </div>
      <div className="absolute inset-x-0 bottom-[1.8rem] flex flex-col items-center">
        <div className="mb-2 flex items-end gap-2">
          {(me.cards ?? [null, null, null]).map((c, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a hand is three fixed places.
            <Card key={i} card={me.packed ? null : c} turn={(i - 1) * 6} />
          ))}
        </div>
        <div className="flex items-stretch gap-2">
          <div className="bg-raat grid min-w-[12rem] place-items-center px-4 py-1">
            <span className="text-dhool text-[1.05rem]">
              {me.packed ? 'Packed' : t.hand || 'Blind'}
            </span>
            <span className="figures tight text-haldi text-[1.8rem] leading-none font-extrabold">
              {count.format(me.chips)} chips
            </span>
          </div>
          {t.moves.map((m, i) => (
            <div
              key={m.id}
              className={`px-5 py-1.5 text-center ${i === t.pick ? 'bg-rani text-chuna' : 'bg-haldi text-raat'}`}
            >
              <div className="text-[1.35rem] leading-tight font-extrabold">{m.label}</div>
              <div className="figures text-[1.1rem] leading-tight">
                {m.cost ? count.format(m.cost) : 'Free'}
              </div>
            </div>
          ))}
        </div>
        {t.moves.length > 0 && (
          <div className="inked mt-2 text-[1.2rem]">
            <Keyed text="{A} {D} Choose   {Space} Play it   {F} Leave" />
          </div>
        )}
      </div>
    </div>
  )
}
