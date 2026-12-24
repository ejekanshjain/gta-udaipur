import type { HeroId } from '../store'

/** Where on the body something is worn. Wearing one thing takes off whatever was in the same place. */
export type Slot =
  'outfit' | 'head' | 'eyes' | 'neck' | 'ears' | 'brow' | 'hair' | 'face' | 'dye' | 'hands'

export interface Garment {
  id: string
  slot: Slot
  hero: HeroId
  name: string
  note: string
  price: number
  /** Colours of the swatches. The order matches the variants of the look for outfits. */
  colors?: readonly string[]
}

const v = (g: Omit<Garment, 'hero'>): Garment => ({ ...g, hero: 'veer' })
const m = (g: Omit<Garment, 'hero'>): Garment => ({ ...g, hero: 'meera' })
/** Turban cloth from the dyers of Udaipur: natural, saffron, turmeric, rani pink, neem green, and indigo. */
const DYES = ['#c2202c', '#e0701c', '#d9a01c', '#c92a6e', '#2f7a45', '#2f4a8a']

/** Everything a hero can wear. The first outfit of each hero is what they start in. */
export const GARMENTS: readonly Garment[] = [
  v({
    id: 'veer',
    slot: 'outfit',
    name: 'Rust Shirt and Jeans',
    note: 'What you woke up in. Smells of two-stroke oil.',
    price: 0
  }),
  v({
    id: 'veer_shirt',
    slot: 'outfit',
    name: 'Checked Shirt and Jeans',
    note: 'Soft cotton with rolled sleeves.',
    price: 320,
    colors: ['#8fa9c4', '#c98a7a', '#9bb39a', '#d8b45a', '#a99ac8']
  }),
  v({
    id: 'veer_tee',
    slot: 'outfit',
    name: 'T-shirt, Jeans, and Sneakers',
    note: 'Easy to run in. You often have to.',
    price: 260,
    colors: ['#7a2a30', '#26282c', '#d2cdbf', '#2f4a6b', '#d08a2c']
  }),
  v({
    id: 'veer_kurta',
    slot: 'outfit',
    name: 'Kurta Pyjama and Juttis',
    note: 'Cool on a May afternoon.',
    price: 540,
    colors: ['#c7d3cf', '#d9b27a', '#7fa3cc', '#c4553a', '#e4e0d4', '#5f8a66']
  }),
  v({
    id: 'veer_dhoti',
    slot: 'outfit',
    name: 'Dhoti, Kurta, and Gamcha',
    note: 'How the villages around Badi dress.',
    price: 480,
    colors: ['#dcd6c8', '#e0b060', '#a9bfd6', '#d8a08a']
  }),
  v({
    id: 'veer_nehru',
    slot: 'outfit',
    name: 'Kurta with a Waistcoat',
    note: 'People start calling you Neta Ji.',
    price: 980,
    colors: ['#4a3b2e', '#2f3f50', '#7a2f2c', '#5a6048', '#b0772a']
  }),
  v({
    id: 'veer_achkan',
    slot: 'outfit',
    name: 'Jodhpuri Bandhgala',
    note: 'Gold buttons and a silk pocket square. Made for weddings.',
    price: 2800,
    colors: ['#cbc6bd', '#232c48', '#5a1f2c', '#1f4a3a', '#2a2a2c']
  }),
  m({
    id: 'meera',
    slot: 'outfit',
    name: 'Indigo Kurti and Jeans',
    note: 'Block printed in Akola. Dries fast after a swim.',
    price: 0
  }),
  m({
    id: 'meera_kurti',
    slot: 'outfit',
    name: 'Printed Kurti and Trousers',
    note: 'Light cotton for long days on the boat.',
    price: 380,
    colors: ['#c9502f', '#2f8a8a', '#d9a02f', '#a03a7a', '#33363e']
  }),
  m({
    id: 'meera_salwar',
    slot: 'outfit',
    name: 'Salwar Suit with a Dupatta',
    note: 'The dupatta has a gota edge.',
    price: 620,
    colors: ['#1f7a6d', '#b03060', '#3a5fa0', '#d0702a', '#6a4a9a']
  }),
  m({
    id: 'meera_saree',
    slot: 'outfit',
    name: 'Silk Saree with Jasmine',
    note: 'Gold border, fresh gajra in the hair.',
    price: 1900,
    colors: ['#b3202f', '#1f6f7d', '#c96a1f', '#6d3a8c', '#3f7a45', '#d98aa0']
  }),
  m({
    id: 'meera_lehenga',
    slot: 'outfit',
    name: 'Leheriya Lehenga and Odhni',
    note: 'Sixteen folds of cloth and a nath. Turns every head.',
    price: 3400,
    colors: ['#b5162b', '#1f7a4a', '#7a2a9a', '#1f5fa0', '#c2407a']
  }),

  v({
    id: 'mewari',
    slot: 'head',
    name: 'Mewari Pagdi',
    note: 'Wrapped low and wide, in tie-dyed bandhani.',
    price: 420,
    colors: DYES
  }),
  v({
    id: 'leheriya',
    slot: 'head',
    name: 'Leheriya Pagdi',
    note: 'Waves of dye for the monsoon, with a short tail.',
    price: 520,
    colors: ['#d3392b', '#d9a01c', '#c92a6e', '#2f7a45', '#2f4a8a']
  }),
  v({
    id: 'gwala',
    slot: 'head',
    name: 'Gwala Pagdi',
    note: 'A herder’s turban. Big enough to nap on.',
    price: 360,
    colors: ['#d3392b', '#c92a6e', '#d9a01c']
  }),
  v({
    id: 'safa',
    slot: 'head',
    name: 'Kesariya Safa',
    note: 'Plain saffron with a long tail and a fan.',
    price: 680,
    colors: ['#d8641a', '#d9a01c', '#c92a6e', '#b3202f', '#e6dcc6']
  }),
  v({
    id: 'amarshahi',
    slot: 'head',
    name: 'Amarshahi Pagdi',
    note: 'Tied like the old court of Mewar, edged in gold gota.',
    price: 1650,
    colors: ['#a3151c', '#2f4a8a', '#2f7a45', '#7a3fa0']
  }),
  v({
    id: 'shades',
    slot: 'eyes',
    name: 'Black Sunglasses',
    note: 'Sold by weight outside the station.',
    price: 180
  }),
  v({
    id: 'specs',
    slot: 'eyes',
    name: 'Thin Spectacles',
    note: 'No numbers in the lenses. You look honest.',
    price: 140
  }),
  v({
    id: 'mala',
    slot: 'neck',
    name: 'Rudraksha Mala',
    note: 'Forty beads from Haridwar.',
    price: 350
  }),
  v({
    id: 'chain',
    slot: 'neck',
    name: 'Gold Chain',
    note: 'Twenty-two carat. Loud from across the road.',
    price: 5200
  }),
  v({
    id: 'murki',
    slot: 'ears',
    name: 'Gold Murki',
    note: 'Small ear studs Mewari men have worn for centuries.',
    price: 1400
  }),
  m({
    id: 'shades',
    slot: 'eyes',
    name: 'Big Sunglasses',
    note: 'Film star, or hiding from one.',
    price: 220
  }),
  m({
    id: 'studs',
    slot: 'ears',
    name: 'Silver Studs',
    note: 'Hand cut in the lanes behind the clock tower.',
    price: 260
  }),
  m({
    id: 'jhumka',
    slot: 'ears',
    name: 'Gold Jhumkas',
    note: 'They ring a little when you run.',
    price: 2400
  }),
  m({
    id: 'moti',
    slot: 'neck',
    name: 'Pearl String',
    note: 'Freshwater pearls on silk thread.',
    price: 900
  }),
  m({ id: 'haar', slot: 'neck', name: 'Gold Haar', note: 'A long bridal necklace.', price: 6800 }),
  m({
    id: 'borla',
    slot: 'brow',
    name: 'Borla',
    note: 'The round gold bead of Rajasthan, worn at the parting.',
    price: 1800
  }),
  m({
    id: 'mehndi-fingers',
    slot: 'hands',
    name: 'Fingertip Mehndi',
    note: 'Dark tips and a sun on the palm. Quick to dry.',
    price: 80
  }),
  m({
    id: 'mehndi-bel',
    slot: 'hands',
    name: 'Bel Mehndi',
    note: 'One vine from wrist to fingertip.',
    price: 160
  }),
  m({
    id: 'mehndi-bridal',
    slot: 'hands',
    name: 'Bridal Mehndi',
    note: 'Peacocks and lotuses up to the forearm.',
    price: 600
  }),

  v({ id: 'crop', slot: 'hair', name: 'Short Crop', note: 'Your usual.', price: 0 }),
  v({
    id: 'side',
    slot: 'hair',
    name: 'Side Parting',
    note: 'Ready for a passport photo.',
    price: 60
  }),
  v({
    id: 'back',
    slot: 'hair',
    name: 'Combed Back',
    note: 'With a palm of coconut oil.',
    price: 70
  }),
  v({
    id: 'wild',
    slot: 'hair',
    name: 'Long and Loose',
    note: 'Your mother would not approve.',
    price: 90
  }),
  v({
    id: 'stubble',
    slot: 'face',
    name: 'Stubble',
    note: 'Two days old. It never changes.',
    price: 0
  }),
  v({ id: 'chevron', slot: 'face', name: 'Plain Moustache', note: 'The bank manager.', price: 50 }),
  v({
    id: 'handlebar',
    slot: 'face',
    name: 'Handlebar Moustache',
    note: 'Waxed and curled at the ends.',
    price: 90
  }),
  v({
    id: 'rajput',
    slot: 'face',
    name: 'Rajput Moustache',
    note: 'Swept up to the cheeks. Carries expectations.',
    price: 140
  }),
  v({
    id: 'beard',
    slot: 'face',
    name: 'Short Beard',
    note: 'Trimmed with a steady hand.',
    price: 80
  }),
  v({
    id: 'dadhi',
    slot: 'face',
    name: 'Parted Beard',
    note: 'Split down the middle, the way palace guards wear it.',
    price: 180
  }),
  v({ id: 'black', slot: 'dye', name: 'Natural Black', note: 'No colour.', price: 0 }),
  v({ id: 'henna', slot: 'dye', name: 'Henna Red', note: 'An uncle’s favourite.', price: 60 }),
  v({
    id: 'grey',
    slot: 'dye',
    name: 'Silver Grey',
    note: 'Instant respect at weddings.',
    price: 120
  })
]

export interface Dish {
  id: string
  name: string
  note: string
  price: number
  /** Health points out of 100. */
  heal: number
  /** Minutes during which you tire half as fast. */
  energy: number
  /** What you hold while you eat it. */
  served: 'glass' | 'cup' | 'plate' | 'bite'
}

export const DISHES: readonly Dish[] = [
  {
    id: 'chai',
    name: 'Kulhad Chai',
    note: 'Ginger, cardamom, and a clay cup.',
    price: 10,
    heal: 6,
    energy: 3,
    served: 'cup'
  },
  {
    id: 'poha',
    name: 'Poha',
    note: 'Flattened rice with lemon and sev.',
    price: 30,
    heal: 22,
    energy: 0,
    served: 'plate'
  },
  {
    id: 'toast',
    name: 'Butter Toast',
    note: 'Burnt on one side for flavour.',
    price: 25,
    heal: 15,
    energy: 0,
    served: 'bite'
  },
  {
    id: 'lassi',
    name: 'Malai Lassi',
    note: 'So thick you need a spoon.',
    price: 45,
    heal: 25,
    energy: 5,
    served: 'glass'
  },
  {
    id: 'jalebi',
    name: 'Hot Jalebi',
    note: 'Straight from the kadhai into syrup.',
    price: 40,
    heal: 20,
    energy: 4,
    served: 'bite'
  },
  {
    id: 'rabdi',
    name: 'Kesar Rabdi',
    note: 'Milk boiled down for hours, with saffron on top.',
    price: 50,
    heal: 30,
    energy: 4,
    served: 'cup'
  },
  {
    id: 'kachori',
    name: 'Pyaaz Kachori',
    note: 'Onion and spice in a crisp shell.',
    price: 35,
    heal: 28,
    energy: 0,
    served: 'bite'
  },
  {
    id: 'mirchi',
    name: 'Mirchi Bada',
    note: 'A whole green chilli. Do not ask for water.',
    price: 30,
    heal: 24,
    energy: 2,
    served: 'bite'
  },
  {
    id: 'panipuri',
    name: 'Pani Puri',
    note: 'Six pieces, eaten standing up.',
    price: 30,
    heal: 18,
    energy: 1,
    served: 'bite'
  },
  {
    id: 'noodles',
    name: 'Masala Noodles',
    note: 'Best with fog on the lake.',
    price: 50,
    heal: 30,
    energy: 0,
    served: 'plate'
  },
  {
    id: 'gatte',
    name: 'Gatte ki Sabzi',
    note: 'Gram flour dumplings in curd gravy, with roti.',
    price: 90,
    heal: 60,
    energy: 0,
    served: 'plate'
  },
  {
    id: 'baati',
    name: 'Dal Baati Churma',
    note: 'Baked in embers and drowned in ghee.',
    price: 140,
    heal: 100,
    energy: 6,
    served: 'plate'
  }
]

export const garment = (hero: HeroId, id: string) =>
  GARMENTS.find(g => g.hero === hero && g.id === id)
export const dish = (id: string) => DISHES.find(d => d.id === id)
