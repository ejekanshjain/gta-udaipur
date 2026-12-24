/** The counter at Bheru Hardware: weapons by class, ammunition, parts, paint, and a vest. */
import { useState } from 'react'
import { store, useGame, type WeaponId } from '../game/store'
import {
  ATTACHMENTS,
  type Attachment,
  inClass,
  isHuge,
  isMelee,
  PAINTS,
  type Paint,
  spec,
  type WeaponClass
} from '../game/weapons/data'
import { ARMOUR, boxOf, type Order, PAINT_PRICE, PART_PRICE } from '../game/weapons/shop'
import { WeaponArt } from './icons'
import { Cap } from './Keys'
import { sound, useMenu } from './nav'
import { money } from './text'

const SHELVES: [WeaponClass[], string][] = [
  [['melee'], 'Sticks and Blades'],
  [['handgun'], 'Handguns'],
  [['smg', 'shotgun'], 'Shotguns and Carbines'],
  [['rifle', 'sniper'], 'Rifles'],
  [['thrown', 'heavy'], 'Bombs and Heavy Guns']
]
const PARTS: Record<Attachment, [name: string, about: string]> = {
  suppressor: ['Suppressor', 'Only people nearby hear you'],
  sight: ['Red Dot Sight', 'Tighter shots and a closer view'],
  extended: ['Extended Magazine', 'Half as many reloads']
}
const COLOURS: Record<Paint, [name: string, swatch: string]> = {
  plain: ['Factory Finish', '#3a3d42'],
  gold: ['Wedding Gold', '#e0b04a'],
  rani: ['Rani Pink', '#e02a78'],
  mewar: ['Mewar Red', '#8c1420'],
  truck: [
    'Truck Art',
    'linear-gradient(90deg,#e5332a 0 20%,#f7c21a 20% 40%,#1b8f5a 40% 60%,#2447c4 60% 80%,#f28a1c 80%)'
  ]
}

const buy = (order: Order) => store.send({ do: 'buy', order })

/** One figure on the spec sheet, from 0 to 1. */
function Bar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-dhool w-[6rem] text-[1.1rem]">{label}</span>
      <span className="bg-raat h-[0.7rem] flex-1">
        <span
          className="bg-haldi block h-full transition-[width] duration-150"
          style={{ width: `${Math.round(Math.max(0.04, Math.min(1, value)) * 100)}%` }}
        />
      </span>
    </div>
  )
}

/** A button with its price. It goes quiet when you can't afford it. */
function Priced({
  name,
  about,
  price,
  done,
  start,
  onClick
}: {
  name: string
  about?: string
  price: number
  /** Shown instead of the price once you have it. */
  done?: string
  start?: boolean
  onClick: () => void
}) {
  const cash = useGame(s => s.money)
  const poor = !done && cash < price
  return (
    <button
      type="button"
      data-start={start ? '' : undefined}
      aria-disabled={poor || !!done}
      onClick={() => !done && onClick()}
      className="focusable bg-raat flex w-full items-center gap-4 px-4 py-2 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[1.25rem] leading-tight">{name}</span>
        {about && (
          <span className="text-dhool block text-[1rem] leading-tight font-medium">{about}</span>
        )}
      </span>
      <span
        className={`figures shrink-0 text-[1.25rem] font-extrabold ${done ? 'text-[#4be3b4]' : poor ? 'text-[#ff6a55]' : 'text-haldi'}`}
      >
        {done ?? (price ? money(price) : 'Free')}
      </span>
    </button>
  )
}

export function Shop() {
  const weapons = useGame(s => s.weapons)
  const cash = useGame(s => s.money)
  const armour = useGame(s => s.armour)
  const passed = useGame(s => s.missions.filter(m => m.status === 'done').length)
  const [shelf, setShelf] = useState(0)
  const [id, setId] = useState<WeaponId>('lathi')
  const goods = (i: number) => SHELVES[i][0].flatMap(inClass).filter(w => spec(w).price > 0)
  const close = () => {
    sound('back')
    store.send({ do: 'resume' })
  }
  const go = (i: number) => {
    const n = (i + SHELVES.length) % SHELVES.length
    setShelf(n)
    setId(goods(n)[0])
    sound('tab')
  }
  const root = useMenu<HTMLDivElement>(a => {
    if (a === 'back') close()
    else if (a === 'prev') go(shelf - 1)
    else if (a === 'next') go(shelf + 1)
    else return false
    return true
  })
  const mine = weapons.find(w => w.id === id)
  const s = spec(id)
  const locked = passed < s.after && !mine
  const box = boxOf(id, mine?.spare ?? 0)
  return (
    <div
      ref={root}
      role="dialog"
      aria-label="Bheru Hardware"
      className="bg-neel absolute inset-0 animate-[appear_.15s]"
    >
      <header className="bg-raat flex h-[5.4rem] items-center gap-6 px-[2.4rem]">
        <h2 className="font-sign text-haldi text-[2.6rem] leading-none">Bheru Hardware</h2>
        <span className="lean font-sign text-rani text-[1.9rem] leading-none">भेरू हार्डवेयर</span>
        <span className="figures tight text-haldi ml-auto text-[2.2rem] font-extrabold">
          {money(cash)}
        </span>
      </header>
      <nav className="flex gap-1 px-[2.4rem] pt-4" aria-label="Shelves">
        {SHELVES.map(([, name], i) => (
          <button
            key={name}
            type="button"
            tabIndex={-1}
            aria-pressed={i === shelf}
            onClick={() => go(i)}
            className={`font-sign px-4 py-2 text-[1.45rem] leading-none ${i === shelf ? 'bg-haldi text-raat' : 'text-dhool hover:text-chuna'}`}
          >
            {name}
          </button>
        ))}
      </nav>
      <div className="absolute inset-x-[2.4rem] top-[10.4rem] bottom-[4.4rem] flex gap-[2.4rem]">
        <div key={shelf} className="scroll w-[24rem] shrink-0 max-[1100px]:w-[18rem]">
          {goods(shelf).map((w, i) => {
            const have = weapons.find(x => x.id === w)
            const shut = passed < spec(w).after && !have
            return (
              <button
                key={w}
                type="button"
                data-start={i === 0 ? '' : undefined}
                aria-current={w === id}
                onFocus={() => setId(w)}
                onClick={() => {
                  setId(w)
                  if (!have && !shut) buy({ buy: 'weapon', id: w })
                }}
                className="ribbon flex w-full items-center gap-3 py-2 pr-4 pl-4 text-left"
              >
                <WeaponArt
                  id={w}
                  fitted={have?.fitted}
                  paint={have?.paint}
                  className={`w-[6rem] shrink-0 ${shut ? 'opacity-30' : ''}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[1.25rem]">
                    {shut ? 'Under the Counter' : spec(w).name}
                  </span>
                  <span
                    className={`figures block text-[1.1rem] ${have ? 'text-[#4be3b4]' : shut ? 'text-dhool' : cash < spec(w).price ? 'text-[#ff6a55]' : 'text-haldi'}`}
                  >
                    {have
                      ? 'Owned'
                      : shut
                        ? `Pass ${spec(w).after} missions`
                        : money(spec(w).price)}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
        <div className="scroll min-w-0 flex-1">
          <div className="flex gap-[2rem] max-[1100px]:flex-col">
            <div className="min-w-0 flex-1">
              {/* The counter: wood, a cloth, and the piece lying on it. */}
              <div
                className="grid aspect-[2/1] w-full place-items-center"
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 45%, #c8283a 0 48%, #7c1022 100%) padding-box',
                  boxShadow: 'inset 0 0 0 .4rem #e0b04a, inset 0 0 0 .7rem #7c1022'
                }}
              >
                <WeaponArt
                  id={id}
                  fitted={mine?.fitted}
                  paint={mine?.paint}
                  className={`w-[82%] ${locked ? 'opacity-25' : ''}`}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-baseline gap-x-4">
                <h3 className="font-sign text-[2.5rem] leading-none">
                  {locked ? 'Under the Counter' : s.name}
                </h3>
                {!locked && (
                  <span className="lean font-sign text-rani text-[1.7rem] leading-none">
                    {s.hindi}
                  </span>
                )}
              </div>
              <p className="mt-2 text-[1.25rem] leading-snug font-medium">
                {locked
                  ? `“Prove yourself first. ${s.after} missions, then we talk.”`
                  : `“${s.about}”`}
              </p>
              {!locked && (
                <div className="mt-4 max-w-[28rem] space-y-1.5">
                  <Bar label="Damage" value={(s.damage * s.pellets) / 150} />
                  <Bar label="Speed" value={0.12 / s.gap + (s.auto ? 0 : 0.12)} />
                  <Bar label="Range" value={Math.sqrt(s.range / 520)} />
                  {s.class !== 'melee' && s.class !== 'thrown' && (
                    <Bar
                      label="Control"
                      value={1 - s.climb * 9 - s.spread * 4 - (isHuge(id) ? 0.6 : 0)}
                    />
                  )}
                </div>
              )}
            </div>
            <div className="w-[25rem] shrink-0 space-y-2 p-1 max-[1100px]:w-full">
              {!mine && !locked && (
                <Priced
                  name="Buy"
                  about={s.box ? `Comes with ${s.clip + s.box} rounds` : undefined}
                  price={s.price}
                  onClick={() => buy({ buy: 'weapon', id })}
                />
              )}
              {mine && !isMelee(id) && (
                <Priced
                  name={
                    box > 0 ? `${box} ${s.class === 'thrown' ? 'More' : 'Rounds'}` : 'Ammunition'
                  }
                  about={`You carry ${mine.clip + mine.spare} of ${s.most + s.clip}`}
                  price={Math.ceil((s.ammo * Math.max(0, box)) / s.box)}
                  done={box > 0 ? undefined : 'Full'}
                  onClick={() => buy({ buy: 'ammo', id })}
                />
              )}
              {mine &&
                ATTACHMENTS.filter(a => s.fits.includes(a)).map(a => (
                  <Priced
                    key={a}
                    name={PARTS[a][0]}
                    about={PARTS[a][1]}
                    price={PART_PRICE[a]}
                    done={mine.fitted.includes(a) ? 'Fitted' : undefined}
                    onClick={() => buy({ buy: 'part', id, part: a })}
                  />
                ))}
              {mine && s.class !== 'melee' && s.class !== 'thrown' && (
                <fieldset className="bg-raat px-4 py-2.5">
                  <legend className="sr-only">Paint</legend>
                  <div className="flex items-baseline justify-between text-[1.25rem]">
                    <span>{COLOURS[mine.paint][0]}</span>
                    <span className="text-dhool text-[1rem]">Paint</span>
                  </div>
                  <div className="mt-2 grid grid-cols-5 gap-2">
                    {PAINTS.map(p => (
                      <button
                        key={p}
                        type="button"
                        aria-label={`${COLOURS[p][0]}, ${PAINT_PRICE[p] ? money(PAINT_PRICE[p]) : 'free'}`}
                        aria-pressed={mine.paint === p}
                        onClick={() => buy({ buy: 'paint', id, paint: p })}
                        className="focusable p-1 text-center"
                      >
                        <span
                          className={`block h-[1.9rem] ${mine.paint === p ? 'outline-haldi outline-3' : ''}`}
                          style={{ background: COLOURS[p][1] }}
                        />
                        <span className="figures text-haldi mt-1 block text-[0.95rem] leading-none">
                          {PAINT_PRICE[p] ? money(PAINT_PRICE[p]) : 'Free'}
                        </span>
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
              <Priced
                name="Bulletproof Vest"
                about="Fills your armour bar"
                price={ARMOUR}
                done={armour >= 1 ? 'Wearing it' : undefined}
                onClick={() => buy({ buy: 'armour' })}
              />
            </div>
          </div>
        </div>
      </div>
      <footer className="bg-raat absolute inset-x-0 bottom-0 flex h-[3.4rem] items-center gap-7 px-[2.4rem] text-[1.15rem]">
        <span className="flex items-center gap-2">
          <Cap k="Q" pad="LB" />
          <Cap k="E" pad="RB" /> Shelf
        </span>
        <span className="flex items-center gap-2">
          <Cap k="Enter" pad="A" /> Buy
        </span>
        <button type="button" tabIndex={-1} onClick={close} className="flex items-center gap-2">
          <Cap k="Esc" pad="B" /> Leave
        </button>
      </footer>
    </div>
  )
}
