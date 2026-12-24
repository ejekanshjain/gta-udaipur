import type { LookId } from '../../people'

/** Where a stall stands: the middle of its front edge and the unit direction along it. The street is on the (dz, -dx) side. */
export interface Site {
  x: number
  z: number
  dx: number
  dz: number
}

export type ShopKind = 'clothes' | 'barber' | 'jeweller' | 'food' | 'garage' | 'tow' | 'scrap'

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
const ALL = [0, 24] as const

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
    menu: ['lassi', 'rabdi', 'jalebi', 'kachori'],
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
    menu: ['kachori', 'rabdi', 'jalebi', 'chai'],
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
  },
  {
    id: 'garage-pappu',
    kind: 'garage',
    name: 'Pappu Motor Garage',
    hindi: 'पप्पू मोटर गैराज',
    keeper: 'tshirt',
    keeperName: 'Pappu',
    hours: ALL,
    x: 1392.6,
    z: -213.6,
    dx: -0.904,
    dz: -0.428
  },
  {
    id: 'garage-pratap',
    kind: 'garage',
    name: 'Pratap Auto Works',
    hindi: 'प्रताप ऑटो वर्क्स',
    keeper: 'shirt_2',
    keeperName: 'Yusuf Bhai',
    hours: ALL,
    x: 2619.5,
    z: -1942.2,
    dx: 0.672,
    dz: 0.74
  },
  {
    id: 'garage-sukher',
    kind: 'garage',
    name: 'Sukher Truck Art',
    hindi: 'सुखेर ट्रक आर्ट',
    keeper: 'turban_1',
    keeperName: 'Painter Madan',
    hours: ALL,
    x: 2490.2,
    z: -6478.6,
    dx: -0.93,
    dz: -0.368
  },
  {
    id: 'garage-airport',
    kind: 'garage',
    name: 'Dabok Motors',
    hindi: 'डबोक मोटर्स',
    keeper: 'tshirt',
    keeperName: 'Raju',
    hours: ALL,
    x: 20241.1,
    z: -4610.8,
    dx: 0.184,
    dz: -0.983
  },
  {
    id: 'tow',
    kind: 'tow',
    name: 'City Tow Yard',
    hindi: 'नगर टो यार्ड',
    keeper: 'constable',
    keeperName: 'Head Constable Meena',
    hours: ALL,
    x: 1979.7,
    z: 725.7,
    dx: 0.067,
    dz: 0.998
  },
  {
    id: 'scrap',
    kind: 'scrap',
    name: 'Kabadi Kalu Scrap',
    hindi: 'कबाड़ी कालू',
    keeper: 'shirt_1',
    keeperName: 'Kalu Kabadi',
    hours: ALL,
    x: 2269.2,
    z: 880.9,
    dx: 0.98,
    dz: 0.2
  }
]

/** Places you drive a vehicle into. */
export const DRIVE_IN: ReadonlySet<ShopKind> = new Set(['garage', 'tow', 'scrap'])

export interface Home extends Site {
  id: string
  name: string
  hindi: string
  /** Zero for the room you start with. */
  price: number
  /** What the broker says about it. */
  pitch: string
  style: 'haveli' | 'flat' | 'villa' | 'farm'
  color: string
  floors: number
  half: number
  depth: number
  /** Vehicles its yard keeps safe. */
  parking: number
}

export const HOMES: readonly Home[] = [
  {
    id: 'home-hathipol',
    name: 'Room Above the Workshop',
    hindi: 'वर्कशॉप के ऊपर का कमरा',
    price: 0,
    pitch: '',
    style: 'flat',
    color: '#d9b98a',
    floors: 2,
    half: 3,
    depth: 6.6,
    parking: 1,
    x: 447,
    z: -1032.6,
    dx: -0.904,
    dz: -0.427
  },
  {
    id: 'home-lalghat',
    name: 'Haveli Room, Lal Ghat',
    hindi: 'हवेली का कमरा, लाल घाट',
    price: 6500,
    pitch:
      'Lake breeze, palace view if you lean out far enough. Four hundred years old, only two leaks.',
    style: 'haveli',
    color: '#efe2c6',
    floors: 2,
    half: 3,
    depth: 5,
    parking: 1,
    x: -40.3,
    z: -209.6,
    dx: 0.518,
    dz: -0.855
  },
  {
    id: 'home-hiran',
    name: 'Hiran Magri Flat',
    hindi: 'हिरण मगरी फ्लैट',
    price: 14000,
    pitch: 'Sector four, near everything. Water comes twice a day, which is a luxury.',
    style: 'flat',
    color: '#c9d8d2',
    floors: 3,
    half: 4,
    depth: 7,
    parking: 2,
    x: 3276.4,
    z: 1657.2,
    dx: 0.988,
    dz: 0.152
  },
  {
    id: 'home-farm',
    name: 'Badi Farmhouse',
    hindi: 'बड़ी फार्महाउस',
    price: 32000,
    pitch: 'Quiet hills, mango trees, and the lake down the road. Leopards keep the rent low.',
    style: 'farm',
    color: '#cf9a6a',
    floors: 1,
    half: 5,
    depth: 9,
    parking: 3,
    x: -5042.3,
    z: -4266.3,
    dx: -0.766,
    dz: -0.643
  },
  {
    id: 'home-villa',
    name: 'Rani Road Lake Villa',
    hindi: 'रानी रोड लेक विला',
    price: 95000,
    pitch: 'Fateh Sagar at your feet. Your neighbours are ministers, so wave politely.',
    style: 'villa',
    color: '#f4f0e6',
    floors: 2,
    half: 4,
    depth: 8,
    parking: 3,
    x: -980.6,
    z: -1505.9,
    dx: 0.578,
    dz: 0.816
  }
]

export interface Business extends Site {
  id: string
  name: string
  hindi: string
  price: number
  /** Rupees each day it has stock. */
  income: number
  pitch: string
  /** What it runs out of, and the vehicle that carries a new load. */
  goods: string
  carrier: 'tempo' | 'auto' | 'truck' | 'minibus'
  style: 'tea' | 'yard' | 'jetty' | 'rooftop' | 'marble' | 'cinema' | 'puppet'
  color: string
  floors: number
  half: number
  depth: number
}

export const BUSINESSES: readonly Business[] = [
  {
    id: 'biz-chai',
    name: 'Chetak Chai Corner',
    hindi: 'चेतक चाय कॉर्नर',
    price: 4500,
    income: 650,
    pitch: 'Three colleges and one bus stop. Everybody drinks chai.',
    goods: 'milk and tea',
    carrier: 'auto',
    style: 'tea',
    color: '#d8b070',
    floors: 1,
    half: 1.9,
    depth: 4,
    x: 630,
    z: -1620,
    dx: 0.246,
    dz: -0.969
  },
  {
    id: 'biz-puppet',
    name: 'Kathputli Emporium',
    hindi: 'कठपुतली एम्पोरियम',
    price: 9000,
    income: 1200,
    pitch: 'Tourists leave the garden with empty hands. You fix that.',
    goods: 'puppets from the carvers',
    carrier: 'tempo',
    style: 'puppet',
    color: '#c9583a',
    floors: 2,
    half: 2.4,
    depth: 4.4,
    x: 157,
    z: -3065.1,
    dx: 1,
    dz: 0.014
  },
  {
    id: 'biz-auto',
    name: 'Udaipole Auto Fleet',
    hindi: 'उदिया पोल ऑटो फ्लीट',
    price: 13500,
    income: 1700,
    pitch: 'Nine autos, eight of them running. Drivers pay you every evening.',
    goods: 'spare parts',
    carrier: 'tempo',
    style: 'yard',
    color: '#e0c060',
    floors: 1,
    half: 4,
    depth: 6,
    x: 1760.6,
    z: 73.1,
    dx: 0.804,
    dz: -0.594
  },
  {
    id: 'biz-jetty',
    name: 'Dudh Talai Boat Jetty',
    hindi: 'दूध तलाई बोट जेटी',
    price: 24000,
    income: 2900,
    pitch: 'Sunset rides sell themselves. The boats need diesel, though.',
    goods: 'diesel and life jackets',
    carrier: 'tempo',
    style: 'jetty',
    color: '#7fb0b8',
    floors: 1,
    half: 2.4,
    depth: 4.4,
    x: 64.5,
    z: 754.2,
    dx: 0.993,
    dz: 0.117
  },
  {
    id: 'biz-rooftop',
    name: 'Hanuman Ghat Rooftop',
    hindi: 'हनुमान घाट रूफटॉप',
    price: 38000,
    income: 4400,
    pitch: 'Best view of the palace, and people pay double for a view.',
    goods: 'vegetables and paneer',
    carrier: 'auto',
    style: 'rooftop',
    color: '#f0e6d0',
    floors: 3,
    half: 3,
    depth: 5,
    x: -361.4,
    z: -534,
    dx: 0.152,
    dz: 0.988
  },
  {
    id: 'biz-cinema',
    name: 'Ashwini Talkies',
    hindi: 'अश्विनी टॉकीज़',
    price: 55000,
    income: 6200,
    pitch: 'One screen, six hundred seats, and samosas at the interval.',
    goods: 'film reels and snacks',
    carrier: 'minibus',
    style: 'cinema',
    color: '#b8485a',
    floors: 3,
    half: 4,
    depth: 6,
    x: 995.4,
    z: -1071.1,
    dx: -1,
    dz: -0.028
  },
  {
    id: 'biz-marble',
    name: 'Sukher Marble Yard',
    hindi: 'सुखेर मार्बल यार्ड',
    price: 78000,
    income: 8600,
    pitch: 'Half the floors in India start on this road.',
    goods: 'marble blocks',
    carrier: 'truck',
    style: 'marble',
    color: '#e6e4de',
    floors: 1,
    half: 6,
    depth: 9,
    x: 2592.1,
    z: -7053,
    dx: 0.461,
    dz: -0.887
  }
]

/** Cash machines of the fictional Mewar Sahakari Bank. */
export const ATMS: readonly (Site & { id: string })[] = [
  { id: 'atm-chowk', x: 39.6, z: -302.0, dx: 0.165, dz: -0.986 },
  { id: 'atm-delhigate', x: 1206.2, z: -915.2, dx: 0.02, dz: 1 },
  { id: 'atm-surajpol', x: 1297.8, z: -353.5, dx: 0.976, dz: 0.219 },
  { id: 'atm-station', x: 1494.5, z: 857.9, dx: -0.562, dz: 0.827 },
  { id: 'atm-chetak', x: 652.8, z: -1572.8, dx: -0.304, dz: 0.953 },
  { id: 'atm-sukhadia', x: 870.2, z: -2707.1, dx: 0.511, dz: -0.86 },
  { id: 'atm-fatehpura', x: 398.9, z: -3200, dx: 0.006, dz: 1 },
  { id: 'atm-hiran', x: 3335.9, z: 1539.3, dx: 0.961, dz: 0.275 },
  { id: 'atm-sukher', x: 2427.6, z: -6416.3, dx: -0.934, dz: -0.356 },
  { id: 'atm-airport', x: 20704.8, z: -4576.1, dx: 0.989, dz: -0.146 },
  { id: 'atm-mulla', x: -1695.5, z: -1015.9, dx: -0.967, dz: -0.255 },
  { id: 'atm-pratap', x: 2671.8, z: -2008.8, dx: -0.949, dz: -0.314 }
]

/** Ground the city keeps clear of trees, lamps, and parked cars, as x, z, and radius. */
export const GROUNDS: readonly (readonly [number, number, number])[] = [
  ...(SHOPS.map(s =>
    DRIVE_IN.has(s.kind) ? [s.x - s.dz * 2.5, s.z + s.dx * 2.5, 8] : [s.x, s.z, 3.4]
  ) as readonly (readonly [number, number, number])[]),
  ...[...HOMES, ...BUSINESSES].map(
    h => [h.x - (h.dz * h.depth) / 2, h.z + (h.dx * h.depth) / 2, h.depth * 0.75 + 1.5] as const
  )
]
