import type { VehicleKind } from '../../vehicles'
import { SPECS, TUNING, type Tuning } from '../../vehicles/specs'
import { fields, num } from '../save'

/** What a garage did to one vehicle. */
export interface Build {
  /** Colours are 0xrrggbb. */
  color: number
  finish: number
  art: number
  artColor: number
  lamps: number
  horn: number
  plate: string
  engine: number
  brakes: number
  tyres: number
  suspension: number
}
export type Part = 'engine' | 'brakes' | 'tyres' | 'suspension'
/** Steps each part can be improved. */
export const STEPS = 3
export const PARTS: readonly Part[] = ['engine', 'brakes', 'tyres', 'suspension']

/** What a clean one costs in Udaipur, in rupees of this game. Zero means nobody would touch it, such as a police jeep. */
export const VALUE: Record<VehicleKind, number> = {
  oldScooter: 1800,
  scooter: 2600,
  commuter: 3000,
  escooter: 4200,
  bullet: 6500,
  erickshaw: 3600,
  auto: 4800,
  old800: 4200,
  nano: 5200,
  alto: 7000,
  omni: 6200,
  jeep: 8800,
  wagon: 9000,
  taxi: 8000,
  ambassador: 9500,
  hatch: 11000,
  tempo: 12000,
  tractor: 14000,
  bolero: 16000,
  sedan: 18500,
  venue: 22000,
  scorpio: 30000,
  minibus: 21000,
  thar: 25000,
  truck: 36000,
  tanker: 34000,
  digger: 40000,
  bus: 42000,
  fortuner: 44000,
  sports: 95000,
  muscle: 62000,
  tuner: 58000,
  tourBoat: 20000,
  speedBoat: 34000,
  police: 0,
  ambulance: 0,
  policeBoat: 0,
  plane: 0,
  heli: 0,
  airliner: 0
}

export const COLORS: readonly (readonly [name: string, hex: number])[] = [
  ['Lake White', 0xf2efe6],
  ['Marble Grey', 0x9a9a98],
  ['Kohl Black', 0x15151a],
  ['Sindoor Red', 0xb8201c],
  ['Kesariya Orange', 0xe0651a],
  ['Haldi Yellow', 0xe8b020],
  ['Neem Green', 0x2f7a3c],
  ['Peacock Teal', 0x0f7f86],
  ['Pichola Blue', 0x1f56a8],
  ['Indigo', 0x232a6a],
  ['Rani Pink', 0xd0256f],
  ['Jamun Purple', 0x5a2468]
]
export const FINISHES = [
  { name: 'Gloss', note: 'Plain paint with a clear coat.', share: 0.02, floor: 120 },
  { name: 'Metallic', note: 'Fine flakes that glitter in the sun.', share: 0.035, floor: 260 },
  { name: 'Pearl', note: 'The colour turns as you walk around it.', share: 0.06, floor: 600 },
  { name: 'Matte', note: 'No shine at all. Dust loves it.', share: 0.04, floor: 320 },
  { name: 'Polished Metal', note: 'Like the inside of a steel thali.', share: 0.1, floor: 1400 }
] as const
export const ARTS = [
  { name: 'No Artwork', note: 'Clean panels.', price: 0 },
  {
    name: 'Racing Stripes',
    note: 'Two lines, worth ten kilometres an hour in your head.',
    price: 220
  },
  { name: 'Leheriya Waves', note: 'Tie-dye zigzags along both sides.', price: 450 },
  {
    name: 'Lorry Garland',
    note: 'Marigolds and diamonds, painted the way truck painters do.',
    price: 900
  },
  { name: 'Peacock Feathers', note: 'Rows of eyes from a mor pankh.', price: 1200 },
  { name: 'Block Check', note: 'A belt of squares below the windows.', price: 380 }
] as const
export const LAMPS = [
  { name: 'Warm Lamps', note: 'What it left the factory with.', price: 0, color: 0 },
  {
    name: 'White Lamps',
    note: 'Bright and clean on dark hill roads.',
    price: 280,
    color: 0xe8f0ff
  },
  { name: 'Blue Lamps', note: 'Not legal. Not subtle.', price: 420, color: 0x6a9cff },
  { name: 'Yellow Fog Lamps', note: 'For winter mornings at Badi.', price: 320, color: 0xffb83a }
] as const
export const PART_TEXT: Record<
  Part,
  { name: string; notes: readonly string[]; share: number; floor: number }
> = {
  engine: {
    name: 'Engine',
    notes: [
      'A clean carburettor and new plugs.',
      'A bigger bore and a free exhaust.',
      'Everything Pappu knows. Pulls like a goods train.'
    ],
    share: 0.07,
    floor: 420
  },
  brakes: {
    name: 'Brakes',
    notes: [
      'New pads.',
      'Bigger discs that stay cool downhill.',
      'Race callipers. Hold on to something.'
    ],
    share: 0.035,
    floor: 220
  },
  tyres: {
    name: 'Tyres',
    notes: [
      'Fresh rubber with real tread.',
      'Soft tyres that hold on in corners.',
      'Rally tyres that forgive gravel and sand.'
    ],
    share: 0.03,
    floor: 200
  },
  suspension: {
    name: 'Suspension',
    notes: [
      'New bushes. The rattle is gone.',
      'Stiffer springs for flat corners.',
      'Low and firm, with gas dampers.'
    ],
    share: 0.03,
    floor: 200
  }
}

const tidy = (n: number) => Math.round(n / 10) * 10
export const paintPrice = (kind: VehicleKind, finish: number) =>
  tidy(Math.max(FINISHES[finish].floor, VALUE[kind] * FINISHES[finish].share))
/** Each step costs more than the one before. */
export const partPrice = (kind: VehicleKind, part: Part, step: number) =>
  tidy(Math.max(PART_TEXT[part].floor, VALUE[kind] * PART_TEXT[part].share) * (0.4 + step * 0.6))
export const repairPrice = (kind: VehicleKind, health: number) =>
  health > 0.985 ? 0 : tidy(Math.max(40, (1 - health) * Math.max(VALUE[kind], 3000) * 0.06))
export const papersPrice = (kind: VehicleKind) => tidy(Math.max(250, VALUE[kind] * 0.12))
export const insurancePrice = (kind: VehicleKind) => tidy(Math.max(150, VALUE[kind] * 0.06))
/** What the tow yard wants before it lets a vehicle go. */
export const towPrice = (kind: VehicleKind, insured: boolean) =>
  tidy(Math.max(insured ? 100 : 250, VALUE[kind] * (insured ? 0.01 : 0.05)))

/** How a vehicle drives after garage work. */
export function tuned(kind: VehicleKind, b: Build): { tuning: Tuning; top: number } {
  const t = TUNING[kind]
  return {
    tuning: {
      ...t,
      pull: t.pull * (1 + b.engine * 0.15),
      power: t.power * (1 + b.engine * 0.2),
      brake: t.brake * (1 + b.brakes * 0.16),
      grip: t.grip * (1 + b.tyres * 0.09),
      bend: t.bend * (1 + b.tyres * 0.07),
      loose: t.loose * (1 - b.tyres * 0.14),
      spring: t.spring * (1 + b.suspension * 0.09),
      damp: Math.min(0.75, t.damp + b.suspension * 0.06),
      level: Math.min(0.95, t.level + b.suspension * 0.07),
      mass: t.mass - b.suspension * 0.025
    },
    top: SPECS[kind].topSpeed * (1 + b.engine * 0.06)
  }
}

const step = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.floor(num(v, 0))))
const color = (v: unknown, or: number) => step(v ?? or, 0xffffff)

/** Checks a build from a save. */
export function readBuild(v: unknown): Build {
  const b = fields(v)
  return {
    color: color(b.color, 0xf2efe6),
    finish: step(b.finish, FINISHES.length - 1),
    art: step(b.art, ARTS.length - 1),
    artColor: color(b.artColor, 0xf2efe6),
    lamps: step(b.lamps, LAMPS.length - 1),
    horn: step(b.horn, 99),
    plate:
      typeof b.plate === 'string' && /^RJ27[A-Z]{2}\d{4}$/.test(b.plate) ? b.plate : 'RJ27MW1559',
    engine: step(b.engine, STEPS),
    brakes: step(b.brakes, STEPS),
    tyres: step(b.tyres, STEPS),
    suspension: step(b.suspension, STEPS)
  }
}
