import type { Activity } from './types'

/** A camera that reads your speed as you pass, in either direction. */
export const TRAPS: {
  id: string
  title: string
  hindi: string
  x: number
  z: number
  medals: [number, number, number]
}[] = [
  {
    id: 'trap-rani',
    title: 'Rani Road Camera',
    hindi: 'रानी रोड',
    x: -1200,
    z: -3265,
    medals: [150, 120, 95]
  },
  {
    id: 'trap-airport',
    title: 'Airport Road Camera',
    hindi: 'हवाई मार्ग',
    x: 15938,
    z: -4612,
    medals: [200, 160, 120]
  },
  {
    id: 'trap-sukher',
    title: 'Sukher Highway Camera',
    hindi: 'सुखेर',
    x: 1290,
    z: -6544,
    medals: [180, 145, 110]
  },
  {
    id: 'trap-saheli',
    title: 'Saheli Marg Camera',
    hindi: 'सहेली मार्ग',
    x: 352,
    z: -2620,
    medals: [130, 105, 85]
  },
  {
    id: 'trap-savina',
    title: 'Hiran Magri Camera',
    hindi: 'हिरण मगरी',
    x: 2750,
    z: 2343,
    medals: [150, 120, 95]
  },
  {
    id: 'trap-pratap',
    title: 'Pratap Nagar Camera',
    hindi: 'प्रताप नगर',
    x: 6223,
    z: -1423,
    medals: [180, 145, 110]
  },
  {
    id: 'trap-debari',
    title: 'Debari Ghati Camera',
    hindi: 'देबारी घाटी',
    x: 9752,
    z: -3079,
    medals: [190, 150, 115]
  }
]

/** Bends to slide through from one end to the other. */
export const SLIDES: {
  id: string
  title: string
  hindi: string
  stops: [x: number, z: number][] /** The scored stretch, in metres along the way. */
  range: [from: number, to: number]
  medals: [number, number, number]
}[] = [
  {
    id: 'slide-hill',
    title: 'Sajjangarh Hairpins',
    hindi: 'सज्जनगढ़ मोड़',
    stops: [
      [-3132, -1657],
      [-4440, -1830]
    ],
    range: [2300, 3250],
    medals: [2600, 1500, 700]
  },
  {
    id: 'slide-rani',
    title: 'Rani Road Bends',
    hindi: 'रानी रोड मोड़',
    stops: [
      [-1914, -2113],
      [-1830, -2700]
    ],
    range: [20, 1100],
    medals: [2200, 1300, 600]
  },
  {
    id: 'slide-badi',
    title: 'Badi Road Sweepers',
    hindi: 'बड़ी सड़क',
    stops: [
      [-5200, -5250],
      [-5450, -4700]
    ],
    range: [20, 840],
    medals: [2200, 1300, 600]
  },
  {
    id: 'slide-pal',
    title: 'Swaroop Sagar Slide',
    hindi: 'फिसलन',
    stops: [
      [-324, -2312],
      [-700, -1900]
    ],
    range: [10, 900],
    medals: [2000, 1200, 550]
  }
]

const none = () => Promise.reject(new Error('This activity runs by itself.'))

export const ZONE_LIST: Activity[] = [
  ...TRAPS.map(t => ({
    id: t.id,
    kind: 'stunt' as const,
    title: t.title,
    hindi: t.hindi,
    brief: 'Pass the camera as fast as you can. It starts by itself.',
    x: t.x,
    z: t.z,
    unit: 'speed' as const,
    medals: t.medals,
    reward: 500,
    auto: true,
    keys: [],
    run: none
  })),
  ...SLIDES.map(t => ({
    id: t.id,
    kind: 'stunt' as const,
    title: t.title,
    hindi: t.hindi,
    brief:
      'Slide with the handbrake from one end to the other. Longer, faster, and more sideways scores more.',
    x: t.stops[0][0],
    z: t.stops[0][1],
    unit: 'points' as const,
    medals: t.medals,
    reward: 600,
    auto: true,
    keys: [],
    run: none
  }))
]
