import type { LookId } from '../../people'

/** Where a stall stands: the middle of its front edge and the unit direction along it. The street is on the (dz, -dx) side. */
export interface Site {
  x: number
  z: number
  dx: number
  dz: number
}

export type ShopKind = 'clothes' | 'barber' | 'jeweller' | 'food'

export interface Shop extends Site {
  id: string
  kind: ShopKind
  name: string
  hindi: string
  /** Who serves you, and the portrait the counter shows. */
  keeper: LookId
  keeperName: string
  /** Opening and closing hour. */
  hours: readonly [number, number]
  /** Food stalls list the dishes they cook. */
  menu?: readonly string[]
}

const DAY = [9, 22] as const
const LATE = [6, 24] as const

/** Free ground beside real streets, found by searching the map for spots clear of buildings, water, and roads. */
export const SHOPS: readonly Shop[] = [
  {
    id: 'cloth-bapu',
    kind: 'clothes',
    name: 'Rangrez Poshak',
    hindi: 'रंगरेज़ पोशाक',
    keeper: 'nehru',
    keeperName: 'Dinesh Rangrez',
    hours: DAY,
    x: 1105.5,
    z: -638.4,
    dx: 1,
    dz: -0.002
  },
  {
    id: 'cloth-hathipol',
    kind: 'clothes',
    name: 'Hathi Pol Kapda Bhandar',
    hindi: 'हाथी पोल कपड़ा भंडार',
    keeper: 'saree_1',
    keeperName: 'Kamla Bai',
    hours: DAY,
    x: 403.7,
    z: -1082.7,
    dx: -0.492,
    dz: 0.871
  },
  {
    id: 'cloth-sukhadia',
    kind: 'clothes',
    name: 'Panchvati Style House',
    hindi: 'पंचवटी स्टाइल हाउस',
    keeper: 'shirt_1',
    keeperName: 'Rohit',
    hours: DAY,
    x: 823.7,
    z: -2622,
    dx: -0.066,
    dz: -0.998
  },
  {
    id: 'cloth-hiran',
    kind: 'clothes',
    name: 'Magri Garments',
    hindi: 'मगरी गारमेंट्स',
    keeper: 'salwar_1',
    keeperName: 'Pooja',
    hours: DAY,
    x: 3281.9,
    z: 1494.4,
    dx: 0.06,
    dz: -0.998
  },
  {
    id: 'barber-jagdish',
    kind: 'barber',
    name: 'Raja Safa & Salon',
    hindi: 'राजा साफ़ा और सैलून',
    keeper: 'turban_1',
    keeperName: 'Ustad Bhera',
    hours: DAY,
    x: 92.6,
    z: -324.8,
    dx: -0.468,
    dz: -0.884
  },
  {
    id: 'barber-surajpol',
    kind: 'barber',
    name: 'Suraj Hair Dresser',
    hindi: 'सूरज हेयर ड्रेसर',
    keeper: 'shirt_2',
    keeperName: 'Salim Bhai',
    hours: DAY,
    x: 1254.8,
    z: -302.5,
    dx: 0.009,
    dz: 1
  },
  {
    id: 'barber-fatehpura',
    kind: 'barber',
    name: 'Fatehpura Pagdi Kendra',
    hindi: 'फतहपुरा पगड़ी केंद्र',
    keeper: 'kurta_2',
    keeperName: 'Hukma Ram',
    hours: DAY,
    x: 499.7,
    z: -3119.6,
    dx: 1,
    dz: -0.021
  },
  {
    id: 'jewel-clock',
    kind: 'jeweller',
    name: 'Chandi Chowk Jewellers',
    hindi: 'चांदी चौक ज्वेलर्स',
    keeper: 'shopkeeper',
    keeperName: 'Seth Gordhan',
    hours: DAY,
    x: 234.8,
    z: -565.9,
    dx: 0.161,
    dz: -0.987
  },
  {
    id: 'jewel-bada',
    kind: 'jeweller',
    name: 'Gangaur Mehndi & Bangles',
    hindi: 'गणगौर मेहंदी और चूड़ियां',
    keeper: 'saree_1',
    keeperName: 'Radha',
    hours: DAY,
    x: 315.8,
    z: -780.8,
    dx: 0.924,
    dz: -0.382
  },
  {
    id: 'food-lalghat',
    kind: 'food',
    name: 'Lal Ghat Chai',
    hindi: 'लाल घाट चाय',
    keeper: 'kurta_1',
    keeperName: 'Mangi Lal',
    hours: LATE,
    menu: ['chai', 'poha', 'toast'],
    x: -106.8,
    z: -260.3,
    dx: 0.993,
    dz: -0.122
  },
  {
    id: 'food-gangaur',
    kind: 'food',
    name: 'Gangaur Lassi Wala',
    hindi: 'गणगौर लस्सी वाला',
    keeper: 'turban_1',
    keeperName: 'Kaluji',
    hours: LATE,
    menu: ['lassi', 'jalebi', 'kachori'],
    x: -92.1,
    z: -451.3,
    dx: 0.692,
    dz: 0.722
  },
  {
    id: 'food-moti',
    kind: 'food',
    name: 'Moti Magri Mirchi Bada',
    hindi: 'मोती मगरी मिर्ची बड़ा',
    keeper: 'shopkeeper',
    keeperName: 'Bhairu Ji',
    hours: LATE,
    menu: ['mirchi', 'kachori', 'chai', 'lassi'],
    x: -287.7,
    z: -2499.3,
    dx: 0.83,
    dz: 0.557
  },
  {
    id: 'food-station',
    kind: 'food',
    name: 'Station Dal Baati',
    hindi: 'स्टेशन दाल बाटी',
    keeper: 'turban_2',
    keeperName: 'Maharaj Onkar',
    hours: LATE,
    menu: ['baati', 'gatte', 'chai', 'lassi'],
    x: 1529.8,
    z: 896.8,
    dx: -0.435,
    dz: 0.9
  },
  {
    id: 'food-sukhadia',
    kind: 'food',
    name: 'Circle Chaat Corner',
    hindi: 'सर्कल चाट कॉर्नर',
    keeper: 'tshirt',
    keeperName: 'Lokesh',
    hours: LATE,
    menu: ['panipuri', 'mirchi', 'jalebi', 'lassi'],
    x: 752.7,
    z: -2721.5,
    dx: -0.264,
    dz: -0.965
  },
  {
    id: 'food-delhigate',
    kind: 'food',
    name: 'Delhi Gate Kachori',
    hindi: 'दिल्ली गेट कचौरी',
    keeper: 'kurta_2',
    keeperName: 'Kishan Ji',
    hours: LATE,
    menu: ['kachori', 'mirchi', 'jalebi', 'chai'],
    x: 1167.5,
    z: -963.5,
    dx: 0.999,
    dz: 0.045
  },
  {
    id: 'food-hiran',
    kind: 'food',
    name: 'Magri Bhojnalaya',
    hindi: 'मगरी भोजनालय',
    keeper: 'saree_2',
    keeperName: 'Maa Sita',
    hours: LATE,
    menu: ['baati', 'gatte', 'poha', 'chai'],
    x: 3198.4,
    z: 1456.2,
    dx: -1,
    dz: 0.009
  },
  {
    id: 'food-airport',
    kind: 'food',
    name: 'Dabok Highway Dhaba',
    hindi: 'डबोक हाईवे ढाबा',
    keeper: 'turban_1',
    keeperName: 'Bhanwar Singh',
    hours: LATE,
    menu: ['baati', 'mirchi', 'chai', 'lassi'],
    x: 20663.2,
    z: -4570,
    dx: 0.989,
    dz: -0.146
  },
  {
    id: 'food-badi',
    kind: 'food',
    name: 'Badi Noodle Point',
    hindi: 'बड़ी नूडल पॉइंट',
    keeper: 'student_m',
    keeperName: 'Vicky',
    hours: LATE,
    menu: ['noodles', 'chai', 'toast'],
    x: -4946.2,
    z: -3864.3,
    dx: 0.142,
    dz: -0.99
  }
]

/** Ground the city keeps clear of trees, lamps, and parked cars, as x, z, and radius. */
export const GROUNDS: readonly (readonly [number, number, number])[] = SHOPS.map(s => [
  s.x,
  s.z,
  3.4
])
