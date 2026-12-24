/** Stunt jumps: x and z of the ramp's foot, the heading of the run, and a name. */
export const JUMPS: [id: string, name: string, x: number, z: number, heading: number][] = [
  ['jump-1', 'Dudh Talai Drop', 270, 1125, 3.65],
  ['jump-2', 'Moti Magri Leap', -107, -2586, 2.97],
  ['jump-3', 'Rani Road Flyer', -1810, -1950, 3.01],
  ['jump-4', 'Mallatalai Hop', -1066, -469, 1.5],
  ['jump-5', 'Shepherd’s Shortcut', -7361, -4619, 5.66],
  ['jump-6', 'Badi Ridge', -6485, -5765, 3.95],
  ['jump-7', 'Badi Lake Launch', -6614, -3505, 5.97],
  ['jump-8', 'Panther Point', -5939, -3016, 0.81],
  ['jump-9', 'Pratap Nagar Plunge', 6651, -1854, 0.62],
  ['jump-10', 'University Heights', 5584, -3387, 5.85],
  ['jump-11', 'Savina Slope', 3409, 3926, 2.34],
  ['jump-12', 'Pichola View', 191, 1845, 5.19],
  ['jump-13', 'Goverdhan Gulp', -1490, 4506, 1.32],
  ['jump-14', 'Bhuwana Bounce', 2465, -4576, 4.88],
  ['jump-15', 'Marble Mile', 1710, -7394, 5.11],
  ['jump-16', 'Udai Sagar Dive', 11049, 839, 4.97]
]

/** Bridges with room to fly beneath: a point on the deck and how far along it counts. */
export const BRIDGES: [id: string, name: string, x: number, z: number, reach: number][] = [
  ['under-1', 'Udai Sagar Viaduct', 12238, -663, 160],
  ['under-2', 'Goverdhan Bypass', -133, 3387, 160],
  ['under-3', 'Matoon Bridge', 14073, -387, 130],
  ['under-4', 'Rani Road Bridge', -1749, -1784, 70],
  ['under-5', 'Sukher Bridge', 685, -6267, 130],
  ['under-6', 'Lakarwas Bridge', 7583, 1179, 140]
]
