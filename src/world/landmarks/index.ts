import type { MeshData } from '../mesh'
import type { Collision, Tiler } from '../tile'
import {
  courtChouraha,
  fatehpuraCircle,
  retiStand,
  rithasCircle,
  shastriCircle,
  udaipolCircle
} from './circles'
import { lokKala, saraswati, udaivilas } from './civic'
import { CIRCLES } from './clear'
import { karniMata, monsoonPalace, neemachMata, ropewayLine } from './hills'
import { Kit } from './kit'
import { arsiVilas, doodhTalai, jagMandir, lakePalace, mohanMandir } from './lake'
import { lakeSide, queensSide } from './lakefront'
import {
  ambraiPark,
  fatehpuraMarket,
  gauravKendra,
  gurudwara,
  rajivGandhiGarden,
  rkCircle,
  roseGarden,
  tibetanMarket,
  vintageCars,
  zooGate
} from './loved'
import { cityPalace, laxmiChowk, palaceHotels } from './palace'
import {
  bund,
  chetakCircle,
  mall,
  motiMagri,
  nehruPark,
  saheliyon,
  shilpgram,
  solarObservatory,
  stadium,
  sukhadia
} from './parks'
import { bahubali, bohraGanesh, machlaPlatform, mahakaleshwar, pratapPark } from './spots'
import {
  aharWall,
  cityGates,
  clockTower,
  gangaur,
  gangaurChowk,
  ghats,
  jagdish,
  jagdishChowk
} from './town'
import { airport, station } from './transport'

export interface LandmarkData {
  name: string
  x: number
  z: number
  /** Distance in metres at which the model disappears. */
  range: number
  mesh: MeshData
  solid: Collision
  /** Cheaper mesh with the same origin. Show it instead of mesh beyond near metres. */
  lod?: MeshData
  near?: number
  /** Trees that belong to the site: kind, x, y, z, scale, turn, as in TileData.trees. */
  trees?: Float32Array
  /** Light heads at the site: x, y, z, as in TileData.lamps. */
  lamps?: Float32Array
}

interface Site {
  name: string
  x: number
  z: number
  range: number
  /** Distance at which the coarse mesh takes over. */
  near: number
  build: (k: Kit, t: Tiler) => void
}

const GATES: [string, number, number][] = [
  ['Hathi Pol', 415, -1144],
  ['Delhi Gate', 1168, -995],
  ['Suraj Pol', 1273, -341],
  ['Udaipol', 1600, 33],
  ['Kishan Pol', 829.5, 1002],
  ['Chand Pol', -166, -681],
  ['Daiji Bridge Pol', -187, -532]
]

const SITES: Site[] = [
  {
    name: 'City Palace',
    x: 0,
    z: -40,
    range: 9000,
    near: 300,
    build: cityPalace
  },
  {
    name: 'City Palace Lake Side',
    x: -70,
    z: -80,
    range: 9000,
    near: 280,
    build: (k, t) => lakeSide(k, t.w)
  },
  {
    name: 'Zenana Mahal and Lake Hotels',
    x: -40,
    z: 50,
    range: 9000,
    near: 280,
    build: k => {
      queensSide(k)
      laxmiChowk(k)
    }
  },
  {
    name: 'Fateh Prakash and Shiv Niwas',
    x: 10,
    z: 200,
    range: 9000,
    near: 320,
    build: (k, t) => palaceHotels(k, t.w)
  },
  {
    name: 'Lake Palace',
    x: -357,
    z: 125,
    range: 6000,
    near: 320,
    build: (k, t) => lakePalace(k, t.w)
  },
  {
    name: 'Jag Mandir',
    x: -540,
    z: 976,
    range: 6000,
    near: 320,
    build: (k, t) => jagMandir(k, t.w)
  },
  {
    name: 'Doodh Talai',
    x: 200,
    z: 870,
    range: 2200,
    near: 220,
    build: (k, t) => doodhTalai(k, t.w)
  },
  {
    name: 'Mohan Mandir',
    x: -225,
    z: -300,
    range: 2500,
    near: 200,
    build: (k, t) => mohanMandir(k, t.w)
  },
  {
    name: 'Arsi Vilas',
    x: -837,
    z: 192,
    range: 2500,
    near: 200,
    build: (k, t) => arsiVilas(k, t.w)
  },
  { name: 'Gangaur Ghat', x: -140, z: -380, range: 3000, near: 220, build: gangaur },
  { name: 'Gangaur Ghat Chowk', x: -112, z: -402, range: 500, near: 90, build: gangaurChowk },
  { name: 'Lake Ghats', x: -270, z: -320, range: 3000, near: 330, build: ghats },
  {
    name: 'Jagdish Temple',
    x: 20,
    z: -357,
    range: 4000,
    near: 200,
    build: k => {
      jagdish(k)
      jagdishChowk(k)
    }
  },
  ...GATES.map(
    ([name, x, z]): Site => ({
      name,
      x,
      z,
      range: 1800,
      near: 160,
      build: (k, t) => cityGates(k, t, name)
    })
  ),
  {
    name: 'Clock Tower',
    x: 205,
    z: -599,
    range: 1800,
    near: 150,
    build: k => clockTower(k, 205, -599, 0.6)
  },
  { name: 'Sajjangarh', x: -4453, z: -1862, range: 14000, near: 320, build: monsoonPalace },
  {
    name: 'Sukhadia Circle',
    x: 811,
    z: -2737.6,
    range: 1800,
    near: 180,
    build: (k, t) => sukhadia(k, t.w)
  },
  { name: 'Saheliyon ki Bari', x: 190, z: -2950, range: 1800, near: 260, build: saheliyon },
  {
    name: 'Moti Magri',
    x: -302,
    z: -2638,
    range: 3000,
    near: 160,
    build: (k, t) => motiMagri(k, t.w)
  },
  {
    name: 'Nehru Park',
    x: -1026,
    z: -2197,
    range: 4000,
    near: 300,
    build: (k, t) => nehruPark(k, t.w)
  },
  {
    name: 'Solar Observatory',
    x: -955,
    z: -3106,
    range: 4000,
    near: 200,
    build: (k, t) => solarObservatory(k, t.w)
  },
  { name: 'Fateh Sagar Bund', x: -440, z: -2660, range: 3500, near: 950, build: bund },
  { name: 'Karni Mata Temple', x: 582, z: 1148, range: 4000, near: 180, build: karniMata },
  { name: 'Karni Mata Ropeway', x: 437, z: 1055, range: 2500, near: 320, build: ropewayLine },
  { name: 'Neemach Mata Temple', x: -766, z: -4063, range: 4000, near: 180, build: neemachMata },
  {
    name: 'Celebration Mall',
    x: 1920,
    z: -4000,
    range: 2500,
    near: 280,
    build: (k, t) => mall(k, t.w)
  },
  { name: 'Chetak Circle', x: 676, z: -1617, range: 1500, near: 170, build: chetakCircle },
  { name: 'Ahar Cenotaphs', x: 3645, z: -1262, range: 1200, near: 200, build: aharWall },
  { name: 'Shilpgram', x: -2034, z: -4064, range: 1200, near: 180, build: shilpgram },
  { name: 'Bhupal Stadium', x: 575, z: -1801, range: 2500, near: 280, build: stadium },
  { name: 'Lok Kala Mandal', x: 846, z: -1984, range: 2200, near: 200, build: lokKala },
  { name: 'Saraswati Library', x: 1027, z: 599, range: 1800, near: 180, build: saraswati },
  { name: 'Udaivilas', x: -1099, z: -91, range: 5000, near: 260, build: udaivilas },
  { name: 'Mahakaleshwar Temple', x: -880, z: -1561, range: 2500, near: 180, build: mahakaleshwar },
  { name: 'Bohra Ganesh Temple', x: 4775, z: -1430, range: 1800, near: 160, build: bohraGanesh },
  { name: 'Bahubali Hills', x: -6685, z: -5303, range: 1500, near: 150, build: bahubali },
  { name: 'Machla Magra Lookout', x: 612, z: 1458, range: 1500, near: 150, build: machlaPlatform },
  { name: 'Pratap Park', x: -2326, z: 683, range: 1800, near: 200, build: pratapPark },
  {
    name: 'Rajiv Gandhi Garden',
    x: -2282,
    z: -2342,
    range: 900,
    near: 130,
    build: rajivGandhiGarden
  },
  { name: 'Pratap Gaurav Kendra', x: -1180, z: -5482, range: 5000, near: 200, build: gauravKendra },
  { name: 'Tibetan Market', x: 322, z: 336, range: 500, near: 110, build: tibetanMarket },
  { name: 'Sajjangarh Zoo Gate', x: -3683, z: -2063, range: 900, near: 130, build: zooGate },
  { name: 'Gulab Bagh Rose Garden', x: 955, z: 480, range: 700, near: 130, build: roseGarden },
  { name: 'Ambrai Ghat', x: -398, z: -172, range: 400, near: 120, build: ambraiPark },
  { name: 'Vintage Car Museum', x: 1074, z: 82, range: 700, near: 120, build: vintageCars },
  { name: 'Gurudwara', x: 2535, z: -309, range: 1800, near: 150, build: gurudwara },
  { name: 'RK Circle', x: 1645, z: -3398, range: 900, near: 130, build: rkCircle },
  ...(
    [
      ['Court Chouraha', CIRCLES.court, courtChouraha],
      ['Fatehpura Circle', CIRCLES.fatehpura, fatehpuraCircle],
      ['Shastri Circle', CIRCLES.shastri, shastriCircle],
      ['Udaipole Circle', CIRCLES.udaipol, udaipolCircle],
      ['Reti Stand', CIRCLES.reti, retiStand],
      ['Rithas Circle', CIRCLES.rithas, rithasCircle]
    ] as const
  ).map(([name, [x, z], build]) => ({ name, x, z, range: 900, near: 130, build })),
  { name: 'Fatehpura Market', x: 515, z: -3666, range: 500, near: 110, build: fatehpuraMarket },
  { name: 'Airport', x: 21000, z: -4700, range: 16000, near: 1500, build: airport },
  { name: 'Udaipur City Station', x: 1620, z: 948, range: 2500, near: 260, build: station }
]

/** Builds every hand-shaped landmark once, at startup. */
export function buildLandmarks(t: Tiler): LandmarkData[] {
  const g = (x: number, z: number) => t.ground.at(x, z)
  return SITES.map(({ name, x, z, range, near, build }) => {
    const coarse = new Kit(x, z, g, 1)
    build(coarse, t)
    const full = new Kit(x, z, g, 0, coarse.blocks)
    build(full, t)
    full.s.soften(full.m, g)
    return {
      name,
      x,
      z,
      range,
      near,
      mesh: full.m.build(),
      solid: full.s.build(),
      lod: coarse.m.build(),
      trees: new Float32Array(full.trees),
      lamps: new Float32Array(full.lamps)
    }
  })
}
