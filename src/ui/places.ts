/** Names and landmark art for the maps. Positions are world metres. */
import { arch, chhatri, dome, rect } from './palace'

type Kind = 'city' | 'area' | 'village' | 'lake' | 'sight' | 'hill'

export interface Label {
  name: string
  hindi?: string
  x: number
  z: number
  kind: Kind
  /** Shown while the map is at this scale or closer, in metres per pixel. */
  upTo: number
  art?: ArtName
  /** Hidden closer than this scale. */
  from?: number
}

/** Layers of flat colour on a 64 unit square, ground at y = 58. */
type Art = [path: string, color: string][]
const WHITE = '#fff8ea'
const GOLD = '#ffb91f'
const RED = '#e8452c'
const PLUM = '#5b1f52'
const GREEN = '#2f8f5b'
const BLUE = '#3f7be0'

const ART = {
  palace: [
    [
      rect(5, 34, 54, 24) +
        rect(18, 24, 28, 12) +
        chhatri(11, 34, 11) +
        chhatri(53, 34, 11) +
        chhatri(32, 24, 17),
      '#ffd08a'
    ],
    [
      arch(13, 56, 6, 10) +
        arch(32, 58, 9, 14) +
        arch(51, 56, 6, 10) +
        arch(24, 34, 4, 7) +
        arch(40, 34, 4, 7),
      PLUM
    ],
    [rect(5, 42, 54, 2) + rect(18, 35, 28, 2), RED]
  ],
  lakepalace: [
    [rect(6, 38, 52, 15) + chhatri(14, 38, 11) + chhatri(50, 38, 11) + chhatri(32, 38, 16), WHITE],
    [
      arch(15, 53, 5, 9) +
        arch(24, 53, 5, 9) +
        arch(32, 53, 6, 11) +
        arch(40, 53, 5, 9) +
        arch(49, 53, 5, 9),
      PLUM
    ],
    ['M2 53H62C56 60 8 60 2 53Z', BLUE]
  ],
  fort: [
    ['M2 58C14 46 20 40 32 40S50 46 62 58Z', GREEN],
    [
      rect(14, 26, 36, 17) +
        rect(24, 18, 16, 10) +
        dome(32, 18, 13) +
        dome(17, 26, 8) +
        dome(47, 26, 8),
      WHITE
    ],
    [arch(21, 42, 4, 8) + arch(32, 42, 5, 10) + arch(43, 42, 4, 8), PLUM]
  ],
  temple: [
    [`M20 50L23 32L28 16L32 6L36 16L41 32L44 50Z${rect(12, 50, 40, 8)}`, WHITE],
    [`M32 6V-1L42 3L32 6Z${rect(22, 36, 20, 2)}${rect(25, 26, 14, 2)}`, RED],
    [arch(32, 58, 9, 14), PLUM]
  ],
  clock: [
    [rect(23, 22, 18, 36) + dome(32, 22, 18) + rect(20, 38, 24, 3), '#ffd08a'],
    ['M32 25a6 6 0 1 0 .01 0z', WHITE],
    [`M31.300 27h1.400v4h3v1.400h-4.400z${arch(32, 58, 8, 13)}`, PLUM]
  ],
  gate: [
    [
      rect(8, 24, 14, 34) +
        rect(42, 24, 14, 34) +
        rect(20, 28, 24, 30) +
        dome(15, 24, 12) +
        dome(49, 24, 12),
      '#ffcf97'
    ],
    [arch(32, 58, 15, 24) + arch(15, 42, 5, 9) + arch(49, 42, 5, 9), PLUM],
    [rect(20, 28, 24, 2.5), RED]
  ],
  station: [
    ['M14 16Q14 10 20 10H44Q50 10 50 16V44Q50 48 46 48H18Q14 48 14 44Z', BLUE],
    [rect(19, 17, 26, 13), WHITE],
    ['M20 38a3 3 0 1 0 .01 0zM44 38a3 3 0 1 0 .01 0z', GOLD],
    [`M18 50h5l-5 8h-5zM41 50h5l5 8h-5z${rect(16, 53, 32, 2)}`, PLUM]
  ],
  airport: [
    [
      'M32 4C35 4 36.500 9 36.500 15V24L58 38V44L36.500 38V49L43 54V58L32 55L21 58V54L27.500 49V38L6 44V38L27.500 24V15C27.500 9 29 4 32 4Z',
      WHITE
    ],
    ['M6 40L27.500 33V38L6 44ZM58 40L36.500 33V38L58 44Z', RED]
  ],
  observatory: [
    [`${rect(20, 32, 24, 24)}M18 32A14 14 0 0 1 46 32Z`, WHITE],
    [`M30 18h5v14h-5z${arch(32, 56, 7, 12)}`, PLUM],
    ['M4 55H60C54 62 10 62 4 55Z', GREEN]
  ],
  garden: [
    [
      'M14 50C2 50 2 34 10 32C10 20 26 20 26 32C34 36 30 50 20 50ZM44 50C32 50 34 34 40 32C40 20 56 20 56 32C64 36 60 50 50 50Z',
      GREEN
    ],
    [`M22 58C22 50 42 50 42 58Z${rect(30.5, 38, 3, 16)}`, WHITE],
    ['M32 38C26 30 20 34 19 42C23 36 28 36 32 40C36 36 41 36 45 42C44 34 38 30 32 38Z', BLUE]
  ],
  haveli: [
    [rect(8, 22, 48, 36) + rect(6, 20, 52, 4), WHITE],
    [arch(18, 38, 7, 11) + arch(32, 38, 7, 11) + arch(46, 38, 7, 11) + arch(32, 58, 10, 16), PLUM],
    [rect(8, 40, 48, 2.5) + arch(17, 57, 7, 11) + arch(47, 57, 7, 11), RED]
  ],
  boat: [
    ['M4 42C16 54 46 54 60 38C50 44 16 46 4 42Z', RED],
    [rect(18, 22, 28, 4) + rect(20, 26, 3, 18) + rect(41, 26, 3, 17), WHITE],
    ['M2 54Q10 49 18 54T34 54T50 54T62 53V58H2Z', BLUE]
  ]
} satisfies Record<string, Art>
export type ArtName = keyof typeof ART

const sprites = new Map<string, HTMLCanvasElement>()

/** A cached landmark drawing, `size` canvas pixels square. */
export function artSprite(name: ArtName, size: number) {
  const px = Math.round(size)
  const key = `${name}${px}`
  let c = sprites.get(key)
  if (c) return c
  c = document.createElement('canvas')
  c.width = c.height = px
  const x = c.getContext('2d') as CanvasRenderingContext2D
  x.scale(px / 76, px / 76)
  x.translate(6, 11)
  x.lineJoin = 'round'
  const art: Art = ART[name]
  x.strokeStyle = '#0b1034'
  x.lineWidth = 7
  for (const [d] of art) x.stroke(new Path2D(d))
  for (const [d, color] of art) {
    x.fillStyle = color
    x.fill(new Path2D(d))
  }
  sprites.set(key, c)
  return c
}

const row = (
  name: string,
  hindi: string,
  x: number,
  z: number,
  kind: Kind,
  upTo: number,
  art?: ArtName
): Label => ({ name, hindi, x, z, kind, upTo, art })

export const LABELS: Label[] = [
  { ...row('Udaipur', 'उदयपुर', 4300, -3300, 'city', 99), from: 9 },
  row('Sajjangarh', 'सज्जनगढ़', -4461, -1866, 'sight', 60, 'fort'),
  row('City Palace', 'सिटी पैलेस', 8, 60, 'sight', 26, 'palace'),
  row('Lake Palace', 'जग निवास', -347, 116, 'sight', 9, 'lakepalace'),
  row('Jag Mandir', 'जग मंदिर', -530, 968, 'sight', 9, 'lakepalace'),
  row('Jagdish Temple', 'जगदीश मंदिर', 26, -356, 'sight', 6, 'temple'),
  row('Clock Tower', 'घंटाघर', 208, -597, 'sight', 5, 'clock'),
  row('Gangaur Ghat', 'गणगौर घाट', -157, -398, 'sight', 3.4, 'boat'),
  row('Bagore ki Haveli', 'बागोर की हवेली', -102, -352, 'sight', 1.2, 'haveli'),
  row('Ambrai Ghat', 'अमराई घाट', -361, -147, 'sight', 2.6, 'boat'),
  row('Hathi Pol', 'हाथी पोल', 408, -1146, 'sight', 6, 'gate'),
  row('Chand Pol', 'चांद पोल', -167, -690, 'sight', 3, 'gate'),
  row('Delhi Gate', 'दिल्ली गेट', 1167, -996, 'sight', 6, 'gate'),
  row('Suraj Pol', 'सूरज पोल', 1275, -341, 'sight', 6, 'gate'),
  row('Udaipol', 'उदिया पोल', 1599, 30, 'sight', 6, 'gate'),
  row('Kishan Pol', 'किशन पोल', 822, 1001, 'sight', 4, 'gate'),
  row('Udaipur City Station', 'उदयपुर सिटी स्टेशन', 1625, 950, 'sight', 14, 'station'),
  row('Maharana Pratap Airport', 'महाराणा प्रताप हवाई अड्डा', 20980, -4720, 'sight', 60, 'airport'),
  row('Solar Observatory', 'सौर वेधशाला', -960, -3092, 'sight', 12, 'observatory'),
  row('Nehru Island', 'नेहरू उद्यान', -1026, -2160, 'sight', 6, 'garden'),
  row('Saheliyon ki Bari', 'सहेलियों की बाड़ी', 224, -2973, 'sight', 10, 'garden'),
  row('Gulab Bagh', 'गुलाब बाग', 900, 560, 'sight', 8, 'garden'),
  row('Moti Magri', 'मोती मगरी', -302, -2638, 'sight', 5, 'garden'),
  row('Lake Pichola', 'पिछोला झील', -1100, 640, 'lake', 24),
  row('Fateh Sagar', 'फ़तेह सागर', -1100, -2560, 'lake', 24),
  row('Swaroop Sagar', 'स्वरूप सागर', -330, -1150, 'lake', 5),
  row('Udai Sagar', 'उदय सागर', 12300, 1050, 'lake', 60),
  row('Badi Lake', 'बड़ी झील', -6100, -4300, 'lake', 24),
  row('Govardhan Sagar', 'गोवर्धन सागर', 30, 3560, 'lake', 10),
  row('Roop Sagar', 'रूप सागर', 3900, -2620, 'lake', 7),
  row('Dudh Talai', 'दूध तलाई', 110, 850, 'lake', 2.4),
  row('Jagdish Chowk', 'जगदीश चौक', 95, -300, 'area', 1.6),
  row('Lal Ghat', 'लाल घाट', -100, -255, 'area', 1.6),
  row('Hanuman Ghat', 'हनुमान घाट', -330, -520, 'area', 2.4),
  row('Bada Bazar', 'बड़ा बाज़ार', 270, -760, 'area', 2),
  row('Bapu Bazar', 'बापू बाज़ार', 1120, -640, 'area', 3),
  row('Dhan Mandi', 'धान मंडी', 900, -560, 'area', 2),
  row('Ambamata', 'अंबामाता', -1000, -900, 'area', 6),
  row('Mulla Talai', 'मल्ला तलाई', -1800, -1000, 'area', 8),
  row('Chetak Circle', 'चेतक सर्कल', 620, -1640, 'area', 5),
  row('Fatehpura', 'फ़तहपुरा', 420, -3650, 'area', 8),
  row('Sukhadia Circle', 'सुखाड़िया सर्कल', 808, -2737, 'area', 6),
  row('Ashok Nagar', 'अशोक नगर', 2150, -1500, 'area', 7),
  row('Hiran Magri', 'हिरण मगरी', 3400, 1700, 'area', 13),
  row('Pratapnagar', 'प्रताप नगर', 6600, -1500, 'area', 13),
  row('Govardhan Vilas', 'गोवर्धन विलास', 550, 4300, 'area', 13),
  row('Savina', 'सवीना', 2311, 2500, 'area', 10),
  row('Ayad', 'आयड़', 2914, -900, 'area', 8),
  row('Aravalli Hills', 'अरावली', 10800, -6900, 'hill', 60),
  row('Aravalli Hills', 'अरावली', -2700, 4300, 'hill', 30),
  row('Sajjangarh Sanctuary', '', -5100, -3000, 'hill', 9),
  row('Debari', 'देबारी', 10673, -2371, 'village', 26),
  row('Dabok', 'डबोक', 18281, -5540, 'village', 26),
  row('Umra', 'उमरड़ा', 10222, 5971, 'village', 26),
  row('Bargaon', 'बड़गांव', -71, -6418, 'village', 20),
  row('Badi', 'बड़ी', -4600, -5850, 'village', 20),
  row('Kodiyat', 'कोडियात', -7147, -668, 'village', 20),
  row('Thoor', 'थूर', -4162, -10137, 'village', 26),
  row('Madar', 'मदार', -7327, -10722, 'village', 20),
  row('Gadwa', '', 16763, -3289, 'village', 20),
  row('Khemli', '', 16741, -11124, 'village', 26),
  row('Lakarwas', '', 12547, 2363, 'village', 20),
  row('Merta', '', 17704, -6550, 'village', 20),
  row('Nandwel', '', 20169, -2470, 'village', 20),
  row('Matoon', '', 11143, 1936, 'village', 14),
  row('Barda', '', -7628, -8632, 'village', 14),
  row('Kavita', '', -3530, -11200, 'village', 14),
  row('Bhekra', '', 16166, 1463, 'village', 20),
  row('Goonpara', '', 22828, -1520, 'village', 20),
  row('Jaspura', '', 24235, 1095, 'village', 14),
  row('Mandesar', '', 23019, -4090, 'village', 14),
  row('Ghanoli', '', 22202, -5869, 'village', 14),
  row('Namri', '', 24120, -9529, 'village', 14)
]
