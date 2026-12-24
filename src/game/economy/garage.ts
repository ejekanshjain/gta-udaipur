import * as THREE from 'three'
import type { Vehicle } from '../../vehicles'
import { SPECS } from '../../vehicles'
import type { Game } from '../game'
import type { CounterRow } from '../store'
import {
  ARTS,
  type Build,
  COLORS,
  FINISHES,
  LAMPS,
  PART_TEXT,
  PARTS,
  type Part,
  paintPrice,
  partPrice,
  repairPrice,
  STEPS,
  VALUE
} from './build'
import type { Desk } from './counter'
import { HORNS, toot } from './horns'
import type { Economy } from './index'
import type { Shop } from './places'
import { MOST } from './rides'

const SWATCHES = COLORS.map(([, c]) => `#${c.toString(16).padStart(6, '0')}`)
/** Numbers people queue for at the transport office. */
const PLATES: readonly [text: string, note: string, price: number][] = [
  ['RJ27MW0007', 'Everyone at the office wanted this one.', 2200],
  ['RJ27VR0001', 'V for Veer. Number one.', 3600],
  ['RJ27MR0002', 'M for Meera. She let you go first.', 1800],
  ['RJ27UD1559', 'The year the city was founded.', 1500],
  ['RJ27GG0786', 'A number that brings blessings.', 1900],
  ['RJ27OK9999', 'Traffic police remember it. For good or bad.', 2400]
]
const OUT = new THREE.Vector3()
/** Vehicles nobody works on, because the whole city knows who owns them. */
const BANNED = new Set(['police', 'ambulance', 'policeBoat'])

/** The workshop: paint, artwork, parts, horns, plates, papers, and repairs for whatever you drove in. */
export function garageDesk(
  g: Game,
  e: Economy,
  shop: Shop,
  first: Vehicle,
  floor: number
): Desk | string {
  const { rides } = e
  if (BANNED.has(first.kind)) return `${shop.keeperName} won’t touch a government vehicle`
  if (SPECS[first.kind].class === 'heavy' && first.spec.size.z > 9 && shop.id !== 'garage-sukher')
    return 'Too long for this workshop. Try Sukher Truck Art'
  let v = first
  const { kind } = v
  const base = Math.atan2(shop.dz, -shop.dx)
  let shown = Number.NaN
  const build = () => rides.build(v)
  const spec = () => PARTS.map(p => build()[p]).join()
  const drives = spec()
  const show = (b: Build) => rides.paint(v, b)
  const pay = (price: number, done: () => void, line: string) => {
    if (!e.charge(price, shop.name)) return 'No money, no spanner. That is the rule here.'
    done()
    show(build())
    e.changed()
    return line
  }

  /** Fresh paint hides you from the police, as long as none of them watched you drive in. */
  const vanish = () => {
    if (g.police.stars && !g.police.watching) {
      g.police.reset()
      g.notify('Stars Cleared', 'The police are looking for a different vehicle now.', 'good')
    }
  }

  const paints = (): CounterRow[] =>
    FINISHES.map((f, i) => {
      const color =
        e.counter.chosen(`finish-${i}`) ??
        Math.max(
          0,
          COLORS.findIndex(([, c]) => c === build().color)
        )
      const on = build().finish === i && build().color === COLORS[color][1]
      return {
        id: `finish-${i}`,
        name: `${f.name} Paint`,
        note: `${COLORS[color][0]}. ${f.note}`,
        price: paintPrice(kind, i),
        state: on && !g.police.stars ? 'on' : undefined,
        swatches: SWATCHES,
        swatch: color
      }
    })
  const arts = (): CounterRow[] =>
    ARTS.map((a, i) => {
      const color =
        e.counter.chosen(`art-${i}`) ??
        Math.max(
          0,
          COLORS.findIndex(([, c]) => c === build().artColor)
        )
      const on = build().art === i && (!i || build().artColor === COLORS[color][1])
      return {
        id: `art-${i}`,
        name: a.name,
        note: a.note,
        price: a.price,
        state: on ? 'on' : undefined,
        swatches: i ? SWATCHES : undefined,
        swatch: color
      }
    })
  const parts = (): CounterRow[] =>
    PARTS.map(p => {
      const n = build()[p]
      return {
        id: `part-${p}`,
        name: PART_TEXT[p].name,
        note: n < STEPS ? PART_TEXT[p].notes[n] : 'Nothing left to improve.',
        price: n < STEPS ? partPrice(kind, p, n + 1) : null,
        state: n < STEPS ? undefined : 'on',
        level: [n, STEPS]
      }
    })
  const extras = (): CounterRow[] => [
    ...HORNS.map((h, i) => ({
      id: `horn-${i}`,
      name: h.name,
      note: h.note,
      price: h.price,
      state: build().horn === i ? ('on' as const) : undefined
    })),
    ...LAMPS.map((l, i) => ({
      id: `lamps-${i}`,
      name: l.name,
      note: l.note,
      price: l.price,
      state: build().lamps === i ? ('on' as const) : undefined
    }))
  ]
  const papers = (): CounterRow[] => {
    const own = rides.of(v)
    const plain = build().plate
    return [
      own
        ? {
            id: 'insure',
            name: 'Insurance',
            note: own.insured
              ? 'If it burns, a new one waits at the tow yard with all its parts.'
              : 'Without it, a burnt vehicle is gone for good.',
            price: own.insured ? null : rides.insurance(own),
            state: own.insured ? 'on' : undefined
          }
        : {
            id: 'register',
            name: 'Registration in Your Name',
            note:
              rides.list.length >= MOST
                ? `You already own ${MOST} vehicles. Sell one first.`
                : 'It becomes yours. It stays where you park it and appears on your phone.',
            price: rides.papers(v),
            state: rides.list.length >= MOST ? 'locked' : undefined
          },
      {
        id: 'plate-new',
        name: `Plate ${pretty(plain)}`,
        note: 'Another ordinary number, straight from the pile.',
        price: 200
      },
      ...PLATES.map(([text, note, price]) => ({
        id: `plate-${text}`,
        name: pretty(text),
        note,
        price,
        state: plain === text ? ('on' as const) : undefined
      }))
    ]
  }

  return {
    title: shop.name,
    hindi: shop.hindi,
    keeper: shop.keeperName,
    face: shop.keeper === 'turban_1' ? 0 : 1,
    greeting: g.police.stars
      ? 'Quick, inside. What colour do you want to be?'
      : `${SPECS[kind].name}? Bring it, bring it. We make it new.`,
    verb: 'Fit',
    turns: true,
    shelves: () => [
      {
        name: 'Repair and Paint',
        rows: [
          {
            id: 'repair',
            name: 'Full Repair',
            note:
              v.health > 0.985
                ? 'Not a scratch on it.'
                : `It is at ${Math.round(v.health * 100)}% health.`,
            price: v.health > 0.985 ? null : repairPrice(kind, v.health),
            state: v.health > 0.985 ? 'on' : undefined
          },
          ...paints()
        ]
      },
      { name: 'Artwork', rows: arts() },
      { name: 'Performance', rows: parts() },
      { name: 'Horns and Lamps', rows: extras() },
      { name: 'Plates and Papers', rows: papers() }
    ],
    see: (id, color) => {
      const [what, n] = id.split('-')
      const b = { ...build() }
      if (what === 'finish') Object.assign(b, { finish: Number(n), color: COLORS[color][1] })
      else if (what === 'art') Object.assign(b, { art: Number(n), artColor: COLORS[color][1] })
      else if (what === 'lamps') b.lamps = Number(n)
      else if (what === 'horn') toot(g, v, Number(n))
      else if (what === 'plate' && n !== 'new') b.plate = n
      v.lights = what === 'lamps' || g.night > 0.35
      show(b)
    },
    pick: (id, color) => {
      const [what, n] = id.split('-')
      const b = build()
      if (what === 'repair') {
        if (v.health > 0.985) return 'Nothing to fix. Go break something first.'
        return pay(
          repairPrice(kind, v.health),
          () => {
            v.health = 1
            v = rides.rebuild(v)
            shown = Number.NaN
          },
          'Beaten straight and buffed. Your turn to dent it again.'
        )
      }
      if (what === 'finish') {
        const i = Number(n)
        if (b.finish === i && b.color === COLORS[color][1] && !g.police.stars)
          return 'It already has that coat.'
        return pay(
          paintPrice(kind, i),
          () => {
            Object.assign(b, { finish: i, color: COLORS[color][1] })
            vanish()
          },
          'Two coats and a lacquer. Do not lean on it.'
        )
      }
      if (what === 'art') {
        if (b.art === Number(n) && b.artColor === COLORS[color][1]) return 'That is already on it.'
        return pay(
          ARTS[Number(n)].price,
          () => Object.assign(b, { art: Number(n), artColor: COLORS[color][1] }),
          'Hand painted. No stickers in this shop.'
        )
      }
      if (what === 'part') {
        const p = n as Part
        if (b[p] >= STEPS) return 'It cannot get any better than this.'
        return pay(
          partPrice(kind, p, b[p] + 1),
          () => b[p]++,
          'Fitted and tested around the block. Twice.'
        )
      }
      if (what === 'horn') {
        if (b.horn === Number(n)) return 'That one is on it already.'
        return pay(
          HORNS[Number(n)].price,
          () => {
            b.horn = Number(n)
            toot(g, v, b.horn)
          },
          'My neighbours thank you for leaving.'
        )
      }
      if (what === 'lamps') {
        if (b.lamps === Number(n)) return 'Those are in already.'
        return pay(
          LAMPS[Number(n)].price,
          () => (b.lamps = Number(n)),
          'Aimed low, so you do not blind the cows.'
        )
      }
      if (what === 'register')
        return pay(
          rides.papers(v),
          () => rides.register(v),
          'Stamped, signed, and only a little creased.'
        )
      const own = rides.of(v)
      if (what === 'insure' && own)
        return own.insured
          ? 'You are covered.'
          : pay(
              rides.insurance(own),
              () => (own.insured = true),
              'Read the small print. I did not.'
            )
      if (what === 'plate') {
        const text = n === 'new' ? fresh() : n
        if (b.plate === text) return 'That is your number already.'
        return pay(
          n === 'new' ? 200 : (PLATES.find(p => p[0] === n)?.[2] ?? 0),
          () => (b.plate = text),
          'Screwed on tight.'
        )
      }
    },
    frame: (shot, turn) => {
      const heading = base + 0.45 + turn
      // The floor turns like a potter's wheel, so the camera can stay in the street.
      if (heading !== shown) {
        shown = heading
        OUT.set(shop.x - shop.dz * 2.7, floor, shop.z + shop.dx * 2.7)
        v.place(OUT.x, floor + 0.05, OUT.z, heading)
      }
      const { x, z } = v.position
      const long = Math.max(3, v.spec.size.z)
      const d = 2.4 + long * 0.95
      const [fx, fz] = [shop.dz, -shop.dx]
      const side = 0.32 * d
      shot.fov = 42
      shot.eye.set(x + fx * d + fz * 0.8, floor + 1.15 + long * 0.13, z + fz * d - fx * 0.8)
      shot.look.set(x - fz * side, floor + 0.5 + v.spec.size.y * 0.16, z + fx * side)
    },
    close: () => {
      rides.paint(v, build())
      // New parts change springs and gears, so the vehicle is put together again.
      if (spec() !== drives) v = rides.rebuild(v)
      v.place(OUT.x, floor + 0.05, OUT.z, base)
      if (VALUE[kind]) e.changed()
    }
  }
}

const fresh = () => {
  const l = 'ABCDEFGHJKLMNPRSTUVWXYZ'
  const c = () => l[Math.floor(Math.random() * l.length)]
  return `RJ27${c()}${c()}${1000 + Math.floor(Math.random() * 9000)}`
}
export const pretty = (p: string) =>
  `${p.slice(0, 2)} ${p.slice(2, 4)} ${p.slice(4, 6)} ${p.slice(6)}`
