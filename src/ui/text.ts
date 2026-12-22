/** Copy and lookup tables for the interface. */
import type { HeroId, WeaponId } from '../game/store'

export const HEROES: Record<
  HeroId,
  { name: string; hindi: string; trade: string; quote: string; color: string }
> = {
  veer: {
    name: 'Veer',
    hindi: 'वीर',
    trade: 'Rickshaw mechanic, Hathi Pol',
    quote: 'Every shortcut in this city goes through someone’s wedding.',
    color: '#ffb91f'
  },
  meera: {
    name: 'Meera',
    hindi: 'मीरा',
    trade: 'Boat pilot, Lal Ghat',
    quote: 'The lake keeps secrets. I charge extra.',
    color: '#ff2f7d'
  }
}

export const WEAPON_NAMES: Record<WeaponId, { name: string; hindi: string }> = {
  fists: { name: 'Fists', hindi: 'मुक्के' },
  lathi: { name: 'Lathi', hindi: 'लाठी' },
  pistol: { name: 'Pistol', hindi: 'तमंचा' },
  smg: { name: 'SMG', hindi: 'दनादन' },
  shotgun: { name: 'Shotgun', hindi: 'दुनाली' }
}

/** Hindi names for areas and streets. Keys are lower case. Names without an entry show in English only. */
const HINDI: Record<string, string> = {
  udaipur: 'उदयपुर',
  'old city': 'पुराना शहर',
  'city palace': 'सिटी पैलेस',
  'lake pichola': 'पिछोला झील',
  pichola: 'पिछोला',
  'fateh sagar': 'फ़तेह सागर',
  'fateh sagar lake': 'फ़तेह सागर झील',
  'swaroop sagar': 'स्वरूप सागर',
  'badi lake': 'बड़ी झील',
  'dudh talai': 'दूध तलाई',
  'udai sagar': 'उदय सागर',
  'govardhan sagar': 'गोवर्धन सागर',
  'lake palace': 'जग निवास',
  'jag mandir': 'जग मंदिर',
  'jagdish chowk': 'जगदीश चौक',
  'jagdish mandir': 'जगदीश मंदिर',
  'jagdish temple': 'जगदीश मंदिर',
  'jagdish temple road': 'जगदीश मंदिर मार्ग',
  'gangaur ghat': 'गणगौर घाट',
  'gangaur ghat marg': 'गणगौर घाट मार्ग',
  'lal ghat': 'लाल घाट',
  'ambrai ghat': 'अमराई घाट',
  'hanuman ghat': 'हनुमान घाट',
  'chand pol': 'चांद पोल',
  'brahm pol': 'ब्रह्म पोल',
  'hathi pol': 'हाथी पोल',
  'suraj pol': 'सूरज पोल',
  'delhi gate': 'दिल्ली गेट',
  udaipol: 'उदिया पोल',
  'kishan pol': 'किशन पोल',
  'amba pol': 'अंबा पोल',
  'clock tower': 'घंटाघर',
  'bada bazar': 'बड़ा बाज़ार',
  'bapu bazar': 'बापू बाज़ार',
  'nehru bazar': 'नेहरू बाज़ार',
  'dhan mandi': 'धान मंडी',
  mochiwada: 'मोचीवाड़ा',
  'gulab bagh': 'गुलाब बाग',
  'gulab bagh road': 'गुलाब बाग मार्ग',
  'saheliyon ki bari': 'सहेलियों की बाड़ी',
  'saheli marg': 'सहेली मार्ग',
  'sukhadia circle': 'सुखाड़िया सर्कल',
  'chetak circle': 'चेतक सर्कल',
  'court circle': 'कोर्ट सर्कल',
  fatehpura: 'फ़तहपुरा',
  panchwati: 'पंचवटी',
  'ashok nagar': 'अशोक नगर',
  'hiran magri': 'हिरण मगरी',
  'moti magri': 'मोती मगरी',
  bhupalpura: 'भूपालपुरा',
  pratapnagar: 'प्रताप नगर',
  'pratap nagar': 'प्रताप नगर',
  'mulla talai': 'मल्ला तलाई',
  ambamata: 'अंबामाता',
  savina: 'सवीना',
  goverdhanvilas: 'गोवर्धन विलास',
  sajjangarh: 'सज्जनगढ़',
  'monsoon palace': 'मानसून पैलेस',
  'university road': 'विश्वविद्यालय मार्ग',
  'lake pichola road': 'पिछोला झील मार्ग',
  'fateh sagar paal': 'फ़तेह सागर पाल',
  'rani road': 'रानी रोड',
  'airport road': 'हवाई अड्डा मार्ग',
  'udaipur bypass': 'उदयपुर बाईपास',
  'maharana pratap airport': 'महाराणा प्रताप हवाई अड्डा',
  'udaipur city station': 'उदयपुर सिटी स्टेशन',
  ayad: 'आयड़',
  ahar: 'आहाड़',
  shilpgram: 'शिल्पग्राम',
  badi: 'बड़ी',
  bargaon: 'बड़गांव',
  bedla: 'बेदला',
  bhuwana: 'भुवाणा',
  sukher: 'सुखेर',
  debari: 'देबारी',
  dabok: 'डबोक',
  umra: 'उमरड़ा',
  titardi: 'तितरड़ी',
  balicha: 'बलीचा',
  thoor: 'थूर',
  kodiyat: 'कोडियात',
  madar: 'मदार',
  aravalli: 'अरावली'
}
export const hindi = (name: string) => HINDI[name.toLowerCase()] ?? ''

export const TIPS: { hindi: string; text: string }[] = [
  {
    hindi: 'पिछोला',
    text: 'Lake Pichola is older than the city. Udai Singh built Udaipur beside it in 1559.'
  },
  {
    hindi: 'गाड़ी',
    text: 'Press {F} next to any vehicle to get in. Auto rickshaws fit lanes that stop a car.'
  },
  {
    hindi: 'पुलिस',
    text: 'Break line of sight and your stars start to flash. Stay hidden until they clear.'
  },
  {
    hindi: 'सज्जनगढ़',
    text: 'The Monsoon Palace sits 300 m above the lakes. Take the hairpin road up before sunset.'
  },
  {
    hindi: 'नक्शा',
    text: 'Press {M} for the full map. Click anywhere to set a waypoint.'
  },
  {
    hindi: 'घाट',
    text: 'Gangaur Ghat has a clear jetty. Boats start there, and so do most bad ideas.'
  },
  {
    hindi: 'पोल',
    text: 'A pol is a gate. The old city still has its elephant, sun, and moon gates.'
  },
  {
    hindi: 'वीर और मीरा',
    text: 'Hold {X} to switch between Veer and Meera. Each keeps a separate wallet of grudges.'
  },
  {
    hindi: 'गाय',
    text: 'Cows have right of way. They know it.'
  },
  {
    hindi: 'लाठी',
    text: 'Hold {Tab} to open the weapon wheel. Time slows while you choose.'
  },
  {
    hindi: 'आयड़',
    text: 'The Ayad river leads from the hills to the east side. It is also a quiet way out of town.'
  }
]

export interface Credit {
  name: string
  work: string
  licence: string
}

/** Shown on the Credits page. Add a row for every third-party source the game ships. */
export const CREDITS: Credit[] = [
  {
    name: 'OpenStreetMap contributors',
    work: 'Roads, lakes, places, and buildings',
    licence: 'Open Database License (ODbL)'
  },
  {
    name: 'Microsoft Global ML Building Footprints',
    work: 'Building outlines',
    licence: 'Open Database License (ODbL)'
  },
  { name: 'AWS Terrain Tiles, SRTM', work: 'Hills and elevation', licence: 'Public domain' },
  { name: 'Poly Haven', work: 'Ground, wall, and sky textures', licence: 'CC0' },
  { name: 'Microsoft Rocketbox', work: 'Character models', licence: 'MIT' },
  { name: 'Quaternius', work: 'Character animations', licence: 'CC0' },
  { name: 'Ek Type', work: 'Anek Devanagari typeface', licence: 'SIL Open Font License' },
  { name: 'Jonny Pinhorn', work: 'Shrikhand typeface', licence: 'SIL Open Font License' },
  { name: 'Indian Type Foundry', work: 'Rozha One typeface', licence: 'SIL Open Font License' }
]

/** Key and gamepad bindings by situation. `pad` uses Xbox names. */
export const CONTROLS: { group: string; rows: [action: string, key: string, pad: string][] }[] = [
  {
    group: 'On Foot',
    rows: [
      ['Move', 'W A S D', 'LS'],
      ['Look', 'Mouse', 'RS'],
      ['Sprint', 'Shift', 'A'],
      ['Jump or climb', 'Space', 'X'],
      ['Get in or out', 'F', 'Y'],
      ['Talk or use', 'E', 'D-Right'],
      ['Aim', 'Right Mouse', 'LT'],
      ['Attack', 'Left Mouse', 'RT'],
      ['Reload', 'R', 'B'],
      ['Weapon wheel', 'Tab', 'LB']
    ]
  },
  {
    group: 'Driving',
    rows: [
      ['Steer', 'A D', 'LS'],
      ['Accelerate', 'W', 'RT'],
      ['Brake or reverse', 'S', 'LT'],
      ['Handbrake', 'Space', 'RB'],
      ['Horn', 'H', 'LS'],
      ['Change station', 'Q', 'D-Left'],
      ['Change camera', 'V', 'Back']
    ]
  },
  {
    group: 'Flying',
    rows: [
      ['Pitch and roll', 'W A S D', 'LS'],
      ['Climb', 'Shift', 'RT'],
      ['Descend', 'Ctrl', 'LT'],
      ['Turn left or right', 'Q E', 'LB RB']
    ]
  },
  {
    group: 'Everywhere',
    rows: [
      ['Pause', 'Esc', 'Start'],
      ['Map', 'M', 'Back'],
      ['Phone', 'T', 'D-Up'],
      ['Switch hero', 'X', 'D-Down']
    ]
  }
]

/** Gamepad names for the keys that appear in prompts. */
export const PAD_KEYS: Record<string, string> = {
  F: 'Y',
  E: 'D-Right',
  R: 'B',
  M: 'Back',
  T: 'D-Up',
  X: 'D-Down',
  Q: 'D-Left',
  H: 'LS',
  Tab: 'LB',
  Esc: 'B',
  Enter: 'A',
  Space: 'X',
  Shift: 'A'
}

/** Posts in Jharokha, the in-game social feed. */
export const POSTS: { who: string; at: string; text: string; likes: number; face: number }[] = [
  {
    who: 'Ghat Ka Launda',
    at: '4 min',
    text: 'Tourist asked if the lake is filtered. Bhaiya, the photo is. The lake is not.',
    likes: 412,
    face: 1
  },
  {
    who: 'Chai Pe Charcha Udaipur',
    at: '12 min',
    text: 'Auto driver quoted me ₹300 from Jagdish Chowk to Jagdish Chowk.',
    likes: 1893,
    face: 2
  },
  {
    who: 'Bhuaji Official',
    at: '31 min',
    text: 'Three destination weddings on one lake tonight. My nephew is still single. Sharing his number below.',
    likes: 2740,
    face: 3
  },
  {
    who: 'Hathi Pol Traffic Alerts',
    at: '48 min',
    text: 'Jam cleared. Correction: the cow came back.',
    likes: 987,
    face: 4
  },
  {
    who: 'Royal Descendant (Verified)',
    at: '1 h',
    text: 'My great-grandfather owned that palace. Selling two passes for the light show, slightly used.',
    likes: 65,
    face: 5
  },
  {
    who: 'Mirchi Bada Reviews',
    at: '2 h',
    text: 'Ate one at Delhi Gate. I can see tomorrow. 5 stars.',
    likes: 3311,
    face: 6
  },
  {
    who: 'Fateh Sagar Joggers',
    at: '3 h',
    text: 'Group run at 6 am. Yesterday we ran 200 m and ate 14 plates of poha.',
    likes: 754,
    face: 0
  }
]
/** Taxi stops and fares. The taxi app adds your waypoint on top. */
export const STOPS: { name: string; x: number; z: number }[] = [
  { name: 'Jagdish Chowk', x: 62, z: -352 },
  { name: 'Gangaur Ghat', x: -120, z: -405 },
  { name: 'Udaipur City Station', x: 1560, z: 960 },
  { name: 'Fateh Sagar Paal', x: -330, z: -2300 },
  { name: 'Sajjangarh Gate', x: -3132, z: -1657 },
  { name: 'Maharana Pratap Airport', x: 20940, z: -4860 }
]

const rupee = new Intl.NumberFormat('en-IN')
export const money = (n: number) => `₹${rupee.format(Math.round(n))}`
export const clockText = (m: number) => {
  const h = Math.floor(m / 60) % 24
  return `${h % 12 || 12}:${String(Math.floor(m % 60)).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}
