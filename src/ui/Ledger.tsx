/** Phone apps for money: the bank, homes and businesses, vehicles, work, and skills. */
import type { ReactNode } from 'react'
import { type Ledger, store, useGame } from '../game/store'
import { Icon, type IconName } from './icons'
import { sound } from './nav'
import { money } from './text'

const go = (x: number, z: number) => {
  sound('ok')
  store.send({ do: 'waypoint', x, z })
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pb-3">
      <h4 className="text-haldi px-4 pt-2 pb-1 text-[1.1rem]">{title}</h4>
      {children}
    </section>
  )
}

function Row({
  icon,
  name,
  note,
  side,
  bad,
  onClick
}: {
  icon: IconName
  name: string
  note: string
  side?: ReactNode
  bad?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="ribbon flex w-full items-center gap-3 py-2 pr-4 pl-4 text-left"
      onClick={onClick}
    >
      <Icon
        name={icon}
        className={`size-[1.7rem] shrink-0 ${bad ? 'text-[#ff8f7d]' : 'text-haldi'}`}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[1.18rem]">{name}</span>
        <span className="text-dhool block text-[1rem] leading-snug font-medium">{note}</span>
      </span>
      {side && <span className="figures tight text-[1.2rem] font-extrabold">{side}</span>}
    </button>
  )
}

const useLedger = () => useGame(s => s.ledger)

export function Bank() {
  const cash = useGame(s => s.money)
  const bank = useGame(s => s.bank)
  const income = useLedger()?.income ?? 0
  const blips = useGame(s => s.blips)
  const me = store.state.me
  const near = blips
    .filter(b => b.kind === 'cash')
    .sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]
  return (
    <>
      <div className="mx-4 mb-3 bg-[#1c4a6e] p-4 shadow-[inset_0_0_0_0.16rem_var(--color-haldi)]">
        <div className="text-[1.05rem]">Mewar Sahakari Bank</div>
        <div className="figures tight mt-1 text-[2.4rem] leading-none font-extrabold">
          {money(bank)}
        </div>
        <div className="mt-2 text-[1.05rem] font-medium">Cash in your pocket: {money(cash)}</div>
      </div>
      <p className="text-dhool px-4 pb-2 text-[1.05rem] leading-snug font-medium">
        Hospitals and the police take a share of your cash. They can’t touch your account, and shops
        accept your card.
      </p>
      <Section title="Every Midnight">
        <p className="figures px-4 text-[1.3rem]">
          {income ? `+${money(income)} from businesses` : 'No income yet'}
        </p>
      </Section>
      {near && (
        <Row
          icon="cash"
          name="Nearest Cash Machine"
          note="Sets a waypoint on your map"
          onClick={() => go(near.x, near.z)}
        />
      )}
    </>
  )
}

function Trade({ t }: { t: Ledger['trades'][number] }) {
  if (!t.owned)
    return (
      <Row
        icon="business"
        name={t.name}
        note={`Pays ${money(t.income)} a day`}
        side={money(t.price)}
        onClick={() => go(t.x, t.z)}
      />
    )
  const low = t.stock[0] === 0
  return (
    <>
      <Row
        icon="business"
        bad={t.trouble || low}
        name={t.name}
        note={
          t.trouble
            ? 'Goondas are there now. Go and help'
            : low
              ? 'Out of stock and earning nothing'
              : `${money(t.income)} a day, stock for ${t.stock[0]} of ${t.stock[1]} days`
        }
        onClick={() => go(t.x, t.z)}
      />
      {t.stock[0] < t.stock[1] && !t.trouble && (
        <button
          type="button"
          className="focusable text-haldi mb-1 ml-[3.7rem] px-1 text-[1.05rem]"
          onClick={() => {
            sound('ok')
            store.send({ do: 'ledger', act: 'stock', id: t.id })
          }}
        >
          Order stock for {money(t.refill)}
        </button>
      )}
    </>
  )
}

export function Property() {
  const l = useLedger()
  if (!l) return null
  const mine = l.trades.filter(t => t.owned)
  return (
    <>
      <Section title="Your Homes">
        {l.homes
          .filter(h => h.owned)
          .map(h => (
            <Row
              key={h.id}
              icon="home"
              name={h.name}
              note={h.parking}
              onClick={() => go(h.x, h.z)}
            />
          ))}
      </Section>
      {mine.length > 0 && (
        <Section title="Your Businesses">
          {mine.map(t => (
            <Trade key={t.id} t={t} />
          ))}
        </Section>
      )}
      <Section title="For Sale">
        {l.trades
          .filter(t => !t.owned)
          .map(t => (
            <Trade key={t.id} t={t} />
          ))}
        {l.homes
          .filter(h => !h.owned)
          .map(h => (
            <Row
              key={h.id}
              icon="home"
              name={h.name}
              note="A bed, a wardrobe, and parking"
              side={money(h.price)}
              onClick={() => go(h.x, h.z)}
            />
          ))}
      </Section>
    </>
  )
}

export function Vehicles() {
  const l = useLedger()
  if (!l) return null
  if (!l.rides.length)
    return (
      <p className="p-5 text-[1.15rem] leading-snug">
        You own no vehicles. Drive one into a garage and buy its registration.
      </p>
    )
  return l.rides.map(r => (
    <div key={r.id} className="border-nila border-b-2 py-1">
      <Row
        icon="car"
        bad={r.towed}
        name={r.name}
        note={`${r.plate}. ${r.where}. ${Math.round(r.health * 100)}% health${r.insured ? ', insured' : ''}`}
        onClick={() => go(r.x, r.z)}
      />
      {!r.towed && (
        <button
          type="button"
          className="focusable text-haldi mb-1 ml-[3.7rem] px-1 text-[1.05rem]"
          onClick={() => {
            sound('ok')
            store.send({ do: 'ledger', act: 'bring', id: String(r.id) })
          }}
        >
          Have it brought here for {money(150)}
        </button>
      )}
    </div>
  ))
}

export function Jobs() {
  const missions = useGame(s => s.missions)
  const open = missions.filter(m => m.status === 'open')
  const l = useLedger()
  const help = l?.trades.filter(t => t.owned && (t.trouble || !t.stock[0])) ?? []
  return (
    <>
      {help.length > 0 && (
        <Section title="Your Businesses Need You">
          {help.map(t => (
            <Row
              key={t.id}
              icon="business"
              bad
              name={t.name}
              note={t.trouble ? 'Throw the goondas out' : 'Fetch new stock'}
              onClick={() => go(t.x, t.z)}
            />
          ))}
        </Section>
      )}
      <Section title="People Asking for You">
        {open.length ? (
          open.map(m => (
            <Row
              key={m.id}
              icon="mission"
              name={m.title}
              note={m.giver}
              side={money(m.reward)}
              onClick={() => m.x !== undefined && m.z !== undefined && go(m.x, m.z)}
            />
          ))
        ) : (
          <p className="px-4 text-[1.1rem] font-medium">
            Nobody needs anything right now. Enjoy it.
          </p>
        )}
      </Section>
      <Section title="Always Hiring">
        <p className="px-4 text-[1.1rem] leading-snug font-medium">
          Sit in any auto or taxi and press the use button to pick up passengers. Kalu at the scrap
          yard pays for vehicles.
        </p>
      </Section>
    </>
  )
}

export function SkillList() {
  const l = useLedger()
  if (!l) return null
  return l.skills.map(s => (
    <div key={s.name} className="px-4 py-2">
      <div className="flex justify-between text-[1.2rem]">
        <span>{s.name}</span>
        <span className="figures text-haldi">{Math.round(s.value * 100)}</span>
      </div>
      <div className="bg-nila mt-1 h-[0.55rem]">
        <div className="bg-haldi h-full" style={{ width: `${s.value * 100}%` }} />
      </div>
      <p className="text-dhool mt-1 text-[1rem] leading-snug font-medium">
        {s.grows}. {s.gives}.
      </p>
    </div>
  ))
}
