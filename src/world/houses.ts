import { house, type Look } from './fronts'
import { L } from './layers'
import { hex } from './mesh'

/**
 * Houses copied from street photos, keyed by the first corner of the mapped outline, rounded to a metre.
 * Each street front is keyed by the outline corner where its wall starts, in the notation of parseSide.
 * Sources are listed per place in assets-src/PLACES.md.
 */
export const LOOKS: Record<string, Look> = {
  // Jagdish Chowk, clockwise from the temple steps.
  // The long weathered cream house north of the steps: arches on the left, a row of dark windows under a tin eave.
  '46,-377': house('#d3c7aa', '#c2b79c', 2, 'flags tank', {
    9: '0.3: n w / arcade2^; 0.7: n w a a / sash5^'
  }),
  // The white houses up Jagdish Temple Road.
  '59,-391': { wall: hex('#e6e3d8'), floors: 3, style: 'gallery', iron: hex('#d9dcd8') },
  '70,-386': { wall: hex('#e8e5da'), floors: 3, style: 'windows', windows: L.HV_WIN },
  // The tall pale yellow hotel: cream balconies, rows of teal arched windows, and a dome on the roof.
  '74,-364': house('#dcc98a', '#f1e4b8', 5, 'dome kiosk shed tank rail', {
    0: ': o.goods d o.craft^c / arcade3+jali / arches2~#e6d9a6! / arches2+solid~#e6d9a6 / arches2~#e6d9a6!^',
    3: ': g.jewel s / arcade1+jali / arches1~#e6d9a6',
    6: ': s o.craft^c / arches2+solid~#e6d9a6 / arches2~#e6d9a6 / arches2+solid~#e6d9a6 / arches2~#e6d9a6^'
  }),
  // The pale blue haveli over the lane gate, and the worn ochre house behind it.
  '87,-361': house('#a9b8c6', '#d5dde3', 3, 'tank', { 5: ': a / arcade2+jali / arcade2+jali' }),
  '92,-360': house('#cbb06c', '#e6d9aa', 3, 'rail tank plants', {
    5: '#c9ad68: s s^t / green2 / green2+rail#2c2e30; #dcc070: o.food^c s / sash2 / arcade2!^'
  }),
  // Worn ochre houses with green windows on the east side, one with a roof arcade.
  '78,-353': house('#cdb26c', '#e6d9aa', 3, 'rail tank', {
    0: ': s^t / green1 / green1',
    1: ': s s^t / green2 / green2'
  }),
  '84,-344': house('#cdb26c', '#e6d9aa', 3, 'tank tarp', {
    0: '1.2: s^t s^t / green2 / green2+rail#2c2e30; #d6bd78: o.goods^t s^t / sash2 / arcade2^'
  }),
  '85,-347': { wall: hex('#d6bd78'), floors: 3, style: 'arcade', windows: L.HV_ARCADE },
  // Low shops under tin sheets, then the pale green house with a black iron balcony and cloth to the street.
  '70,-343': house('#b9b09e', '#a8a090', 1, 'hoard tarp', {
    0: ': s^t o.goods^t s^t o.cloth^t',
    1: ': s^t s^t',
    2: ': o.kirana^t s^t s^t'
  }),
  '69,-341': house('#bcd0b2', '#dfe8d6', 3, 'tank plants', {
    1: ': s o.goods s / shut3 / shut3',
    2: ': o.cloth^c / shut1+rail#26282a / shut1',
    3: ': o.cloth / shut2+rail#26282a!/ shut2',
    4: ': s o.craft^c / shut2+rail#26282a / shut2'
  }),
  // Hotels and rooftop restaurants on the water, from a photo of Hanuman Ghat taken across the lake.
  // The tall cream hotel: an arcade with a white parapet on every floor, a red board, and domes on the roof.
  '-333,-463': house('#e8dfc4', '#f4eedd', 6, 'dome kiosk rail plants', {
    3: ': a a / arcade3+jali / arcade3+jali / arcade3+jali / triple3+jali / arcade3',
    4: ': a a a a / arcade5+jali / arcade5+jali / arcade5+jali / triple5+jali / arcade5!',
    5: ': a a a a a a a / arcade8+jali / arcade8+jali / arcade8+jali / triple8+jali / arcade8!'
  }),
  // A low white cafe with an open terrace over the lake.
  '-340,-450': house('#eeece6', '#d9d6cc', 2, 'shed plants rail', {
    4: ': n a a n / arches4+rail#2f5a7a!'
  }),
  '-335,-380': house('#efede7', '#dcd8cc', 3, 'kiosk rail plants', {
    2: ': a a / triple2+jali / triple2+jali!'
  }),
  '-321,-340': house('#f0eee9', '#e2dccb', 5, 'kiosk dome rail', {
    1: ': a a / triple2+jali / arcade2+jali / triple2+jali / arcade2',
    2: ': a a / triple2+jali / arcade2+jali / triple2+jali / arcade2!',
    4: ': n n / triple2+jali / triple2+jali / triple2+jali / triple2'
  }),
  '-321,-307': house('#ead8a6', '#f1e8cd', 5, 'shed plants rail tank', {
    3: ': a a / arcade3+jali / triple3+jali / arcade3+jali / triple3',
    4: ': a a a a / arcade5+jali / triple5+jali / arcade5+jali / triple5!'
  }),
  '-313,-289': house('#ecebe5', '#7e9fb4', 4, 'shed plants rail', {
    1: ': a n / blue2+jali / blue2+jali / blue2',
    9: ': a a / blue2+jali / blue2+jali! / blue2'
  }),
  '-340,-271': house('#eadfc6', '#f0e9d8', 3, 'kiosk rail plants', {
    4: ': a a a a / arcade4+jali / triple4+jali!'
  }),
  '-310,-341': house('#e7e4dc', '#c9b688', 3, 'shed plants rail', {
    2: ': a n a / arches3+jali / triple3+jali!'
  }),
  '-320,-322': house('#e4c9a6', '#efe3cd', 3, 'rail plants', {
    2: ': a a / pair2+jali / triple2+jali'
  }),
  // The white house of chhatris beside the steps of Hanuman Ghat.
  '-297,-525': house('#f1efe9', '#e4dfd2', 3, 'dome kiosk rail', {
    0: ': a a / arcade2+jali / triple2+jali',
    3: ': a a a / arcade3+jali / triple3+jali'
  }),
  '-303,-541': house('#ecd9a2', '#efe6cc', 4, 'shed plants rail', {
    3: ': n n / triple2+jali / triple2+jali / arcade2!'
  }),
  // Guest houses of the north shore, between the footbridge and Chandpole.
  '-240,-756': house('#e9e1cd', '#cbb98c', 3, 'shed plants rail', {
    3: ': a a / triple3+jali / triple3+jali!'
  }),
  '-222,-719': house('#eee9dd', '#9fb4b8', 4, 'shed plants rail tank', {
    0: ': a a a / triple3+jali / arches3+jali / triple3',
    1: ': a a a a / arcade5+jali / triple5+jali / arcade5!',
    3: ': a n n a / triple5+jali / triple5+jali / arcade5'
  }),
  '-218,-733': house('#e3c79c', '#efe2c6', 3, 'kiosk rail plants', {
    3: ': a a / arcade2+jali / triple2+jali!'
  }),
  '-177,-551': house('#e9e5da', '#c2a878', 4, 'shed plants rail', {
    0: ': n a / triple2+jali / triple2+jali / arcade2!'
  }),
  '-174,-571': house('#eed9ae', '#f2ead4', 4, 'kiosk rail plants', {
    0: ': a a a a / arcade4+jali / triple4+jali / arcade4+jali!'
  }),
  '-169,-593': house('#ecebe6', '#8ea9b6', 4, 'shed plants rail', {
    1: ': n a a / blue3+jali / blue3+jali / blue3!'
  }),
  '-149,-439': house('#e6d3a8', '#f0e7cf', 5, 'shed plants rail tank', {
    5: ': a a / triple2+jali / triple2+jali / triple2+jali / arcade2!'
  }),
  '-135,-473': house('#efece4', '#d3c49c', 5, 'kiosk dome rail', {
    3: ': n n / arches3+jali / triple3+jali / arches3+jali / triple3',
    5: ': a a / arcade2+jali / triple2+jali / arcade2+jali / triple2!'
  }),
  '-119,-302': house('#ecdcb8', '#f3ebd6', 4, 'kiosk rail plants flags', {
    0: ': a a a a a / arcade6+jali / triple6+jali / arcade6+jali!'
  }),
  // Bapu Bazaar, Nehru Bazaar, and the squares at Hathi Pol, Delhi Gate, and Surajpole. No open photo shows these
  // houses, so they follow descriptions of the bazaar and one street still: narrow shop houses with big boards.
  '1129,-926': house('#dccdb4', '#c5b28c', 4, 'tanks shed', {
    1: ': g.goods o.jewel / plain2 / grille2 / grille2',
    3: '1 #d8c79a: o.bags^c o.kirana^p o.shoes^c / glass4! / green4+rail#6a4a3a / green4^; 1 #e8d9c6: g.jewel s^c o.cloth / slide4 / slide4 / slide4^',
    18: ': g.cloth s^t / balc3 / balc3 / balc3'
  }),
  '1268,-926': house('#e8d9c6', '#8e6a4c', 3, 'hoard tanks', {
    0: ': s^t o.goods^p / plain2 / green2',
    2: '1 #e8d9c6: o.bangles^c s^c o.cloth / grille3+rail#3a3c40! / plain3^; 1 #eceae4: o.shoes^c o.bags o.shoes^t / grille3! / grille3^'
  }),
  '1130,-890': house('#e9e3d2', '#d6cfbf', 3, 'stair tank', {
    0: ': o.bags^p s^c / slide2 / slide2',
    2: ': o.sweets^t o.shoes^t / plain2+solid! / plain2^'
  }),
  '1130,-846': house('#cfd6d8', '#b9a88a', 2, 'tanks shed', {
    0: '1 #d9dfd2: o.kirana^c o.goods / glass3!; 1 #d8c79a: s o.cloth / glass3!'
  }),
  '1279,-759': house('#dccdb4', '#b9a88a', 4, 'tank', {
    1: '1 #dccdb4: s^t s o.bags^t / grille4! / grille4 / grille4; 1 #d8c79a: o.bags o.goods^t s^c / plain4! / plain4 / plain4^',
    3: ': s^t / plain2 / grille2 / grille2^',
    7: ': o.bags^p o.goods^t o.cloth g.goods / grille5+rail#6a4a3a! / grille5+rail#6a4a3a / plain5'
  }),
  '1261,-825': house('#e5d5ae', '#b9a88a', 4, 'tank', {
    3: '1 #d8c79a: o.cloth^c o.goods^c / grille3 / grille3 / grille3; 1 #d9dfd2: o.shoes^c s^p / slide3 / slide3 / slide3^'
  }),
  '1214,-891': house('#d9dfd2', '#d6cfbf', 4, 'stair tank', {
    2: ': d*0.6 o.bangles o.cloth^c / plain3! / slide3 / slide3'
  }),
  '1266,-860': house('#e3dcd6', '#93a19c', 3, 'tanks shed', {
    3: '1 #e3dcd6: o.kirana^c o.cloth^c / grille3! / grille3^; 1 #d8c79a: o.kirana o.cloth^t / plain3+rail#3a3c40 / slide3^',
    4: ': o.kirana^t s^c / green2+rail#3a3c40 / green2'
  }),
  '1214,-952': house('#d8c79a', '#c5b28c', 4, 'stair tank', {
    0: ': o.shoes^p s^p / grille2+rail#3a3c40 / grille2+rail#3a3c40 / grille2',
    1: ': o.goods o.shoes^c o.cloth^t s / slide5 / slide5 / slide5',
    4: '1 #e3dcd6: o.sweets^p o.jewel^t / grille3 / grille3 / grille3; 1 #eceae4: o.cloth^t o.goods^t / grille3! / grille3 / grille3^'
  }),
  '1234,-927': house('#e5d5ae', '#b9a88a', 4, 'mast tank', {
    0: ': o.sweets o.goods^p / balc2+rail#6a4a3a / balc2+rail#6a4a3a / balc2^',
    2: ': o.cloth o.sweets^t d*0.6 g.goods / balc5 / balc5 / plain5',
    4: ': o.kirana^p o.cloth / grille2+rail#3a3c40 / grille2+rail#3a3c40 / grille2'
  }),
  '1270,-781': house('#d9dfd2', '#b9a88a', 4, 'hoard tanks', {
    2: ': s^t s^p g.cloth / green4+rail#6a4a3a / green4+rail#6a4a3a / green4^',
    4: ': d*0.6 g.goods o.jewel / balc4 / balc4 / balc4^'
  }),
  '1273,-888': house('#e3dcd6', '#f0ece2', 3, 'tank', {
    1: ': o.sweets^c s^t o.sweets / slide3 / slide3',
    3: ': s^t o.kirana^c o.cloth^t o.cloth / grille4 / grille4'
  }),
  '1105,-932': house('#e5d5ae', '#b9a88a', 2, 'hoard tanks', {
    2: ': g.jewel o.cloth^t o.cloth^t / plain3'
  }),
  '1242,-778': house('#e3dcd6', '#8e6a4c', 4, 'tank hoard', {
    2: ': o.jewel^p o.bags^c d*0.6 / slide3+rail#3a3c40 / slide3+rail#3a3c40 / slide3'
  }),
  '1212,-918': house('#d8c79a', '#b9a88a', 4, 'tank hoard', {
    2: ': s^p o.cloth^c / plain2 / plain2 / plain2'
  }),
  '1126,-943': house('#d9dfd2', '#f0ece2', 3, 'hoard tanks', {
    5: ': s^t o.sweets / slide3 / plain3^'
  }),
  '1240,-972': house('#e8d9c6', '#93a19c', 3, 'mast tank', {
    0: '1 #cfd6d8: d*0.6 o.cloth^t / glass3! / slide3; 1 #e5d5ae: o.bangles o.bags^p / balc3+solid / balc3^'
  }),
  '1213,-927': house('#d9dfd2', '#d6cfbf', 2, 'mast tank', {
    1: ': s o.bangles o.kirana^c / glass3!',
    4: ': o.cloth^t o.bags^c / grille3^'
  }),
  '1285,-823': house('#eceae4', '#f0ece2', 4, 'tank', {
    0: ': g.goods o.cloth^t / balc2! / plain2 / balc2',
    2: ': o.jewel s^c / slide3 / slide3 / slide3',
    6: ': o.kirana^c o.cloth / slide2+rail#3a3c40 / slide2+rail#3a3c40 / slide2'
  }),
  '1126,-956': house('#d8c79a', '#b9a88a', 4, 'hoard tanks', {
    5: ': g.goods o.jewel^t / plain3 / plain3 / plain3'
  }),
  '1242,-786': house('#e5d5ae', '#c5b28c', 4, 'tanks shed', {
    2: ': g.jewel o.cloth^c g.cloth o.jewel^c / plain4+rail#6a4a3a / plain4+rail#6a4a3a / plain4'
  }),
  '1128,-838': house('#d9dfd2', '#f0ece2', 2, 'tank', {
    1: '1 #e9cfae: o.bangles o.cloth^c g.jewel / green3; 1 #e3dcd6: o.kirana^c o.sweets^t o.bangles^t / grille3'
  }),
  '1268,-922': house('#e5d5ae', '#c5b28c', 3, 'stair tank', {
    0: ': s^t / balc1 / balc1',
    4: ': o.shoes^p o.shoes^t o.jewel^c g.goods / slide4 / slide4'
  }),
  '1259,-787': house('#eceae4', '#93a19c', 3, 'mast tank', {
    3: ': o.cloth g.goods / balc2+rail#3a3c40 / balc2^',
    4: ': o.jewel^t o.cloth / glass2! / plain2'
  }),
  '1247,-809': house('#eceae4', '#d6cfbf', 3, 'stair tank', {
    2: ': s^t o.sweets / green2 / green2^'
  }),
  '1247,-816': house('#cfd6d8', '#b9a88a', 3, 'tank hoard', {
    2: ': o.cloth^t s^t / plain2+solid / plain2'
  }),
  '1263,-842': house('#d9dfd2', '#8e6a4c', 3, 'mast tank', {
    3: ': o.cloth d*0.6 s / grille3 / grille3'
  }),
  '1245,-872': house('#d9dfd2', '#8e6a4c', 4, 'stair tank', {
    2: ': o.sweets^t g.cloth g.goods / grille3 / plain3 / grille3'
  }),
  '1282,-798': house('#e5d5ae', '#8e6a4c', 2, 'tanks shed', {
    2: ': o.bags^t d*0.6 / slide2^'
  }),
  '1123,-859': house('#e8d9c6', '#d6cfbf', 3, 'hoard tanks', {
    0: ': o.kirana^c s^t o.kirana^p / glass3! / plain3'
  }),
  '1242,-910': house('#d9dfd2', '#8e6a4c', 4, 'tank hoard', {
    0: ': o.kirana^t s^c o.cloth / green3+rail#6a4a3a / green3+rail#6a4a3a / green3',
    2: ': s^t / plain2+rail#6a4a3a / green2+rail#6a4a3a / green2'
  }),
  '1107,-926': house('#e9cfae', '#b9a88a', 3, 'tank', {
    2: ': g.jewel s^t / glass2! / slide2'
  }),
  '1243,-972': house('#d8c79a', '#b9a88a', 4, 'tank', {
    3: ': o.jewel^t s o.cloth / plain3+solid / slide3+solid / plain3^'
  }),
  '1263,-851': house('#dccdb4', '#93a19c', 3, 'tank hoard', {
    3: ': s^t o.cloth^p / slide3+rail#6a4a3a! / plain3^'
  }),
  '1242,-770': house('#e8d9c6', '#8e6a4c', 4, 'tanks shed', {
    2: ': o.kirana s^c s^p / green3 / green3 / green3^'
  }),
  '1283,-804': house('#cfd6d8', '#f0ece2', 3, 'tanks shed', {
    1: ': g.jewel s^c / grille2+solid / grille2^'
  }),
  '1283,-809': house('#e3dcd6', '#d6cfbf', 3, 'tanks shed', {
    1: ': o.shoes^t s^t g.goods / grille3 / grille3^',
    3: ': s^t o.goods o.jewel / slide3! / slide3'
  }),
  '1239,-941': house('#d8c79a', '#c5b28c', 4, 'tanks shed', {
    0: ': o.bangles^c g.cloth / balc2 / balc2 / balc2^',
    2: ': o.cloth^c / glass2! / grille2 / grille2',
    4: ': o.cloth^t o.bangles^t / plain2 / slide2 / slide2^'
  }),
  '1228,-944': house('#cfd6d8', '#8e6a4c', 4, 'hoard tanks', {
    1: ': o.bangles^c o.bags^t / glass2! / slide2 / slide2^'
  }),
  '1247,-805': house('#cfd6d8', '#b9a88a', 2, 'stair tank', {
    2: ': o.jewel / glass2!'
  }),
  '1119,-965': house('#dccdb4', '#f0ece2', 4, 'tank', {
    2: ': o.shoes^t o.goods / grille2 / grille2 / grille2'
  }),
  '1123,-869': house('#dccdb4', '#d6cfbf', 3, 'stair tank', {
    0: ': g.jewel o.cloth^t / plain3! / plain3'
  }),
  '1257,-770': house('#e8d9c6', '#8e6a4c', 3, 'hoard tanks', {
    3: ': o.kirana^c d*0.6 / glass3! / green3'
  }),
  '1260,-882': house('#d9dfd2', '#b9a88a', 2, 'tank hoard', {
    3: ': g.jewel o.kirana^p d*0.6 / plain4^'
  }),
  '1117,-905': house('#dccdb4', '#c5b28c', 2, 'mast tank', {
    3: ': s^c o.sweets / grille2!'
  }),
  '1253,-899': house('#e9cfae', '#f0ece2', 3, 'hoard tanks', {
    1: ': d*0.6 / grille2 / grille2',
    3: ': o.bags^c / balc2 / balc2'
  }),
  '1245,-912': house('#e9e3d2', '#f0ece2', 4, 'stair tank', {
    0: ': o.shoes s / green2 / green2 / plain2^',
    2: ': o.bags^c / plain2+rail#6a4a3a / plain2+rail#6a4a3a / plain2^'
  }),
  '1238,-935': house('#eceae4', '#b9a88a', 4, 'mast tank', {
    0: ': s^c o.sweets^t / slide2 / slide2 / slide2^',
    2: ': o.cloth^c d*0.6 / green2 / green2 / green2^'
  }),
  '1137,-912': house('#d9dfd2', '#f0ece2', 4, 'tank hoard', {
    1: ': g.cloth / plain2+rail#3a3c40 / plain2+rail#3a3c40 / plain2^'
  }),
  '1226,-976': house('#dccdb4', '#b9a88a', 3, 'tank hoard', {
    0: ': s s^t / glass2! / plain2^'
  }),
  '1248,-902': house('#e5d5ae', '#b9a88a', 4, 'mast tank', {
    0: ': s^t / glass2! / green2+rail#3a3c40 / green2',
    4: ': g.goods o.goods / slide2 / slide2 / slide2'
  }),
  '1129,-963': house('#dccdb4', '#93a19c', 2, 'mast tank', {
    2: ': o.cloth^t o.sweets / slide2'
  }),
  '1110,-920': house('#dccdb4', '#f0ece2', 2, 'tank hoard', {
    2: ': g.cloth g.jewel / plain2'
  }),
  '1116,-898': house('#eceae4', '#b9a88a', 2, 'tank', {
    3: ': g.jewel / grille1!'
  }),
  '1203,-937': house('#e9e3d2', '#93a19c', 4, 'stair tank', {
    2: ': o.sweets^p d*0.6 / plain2 / grille2 / grille2^'
  }),
  '1271,-814': house('#e3dcd6', '#8e6a4c', 4, 'stair tank', {
    0: ': o.jewel^t g.goods / slide2+solid / slide2+solid / slide2^'
  }),
  '1267,-894': house('#dccdb4', '#93a19c', 2, 'tank', {
    0: ': s^t / glass2!'
  }),
  '1253,-901': house('#d8c79a', '#93a19c', 2, 'mast tank', {
    0: ': o.cloth / plain2!'
  }),
  '1261,-893': house('#e9cfae', '#93a19c', 2, 'tank', {
    3: ': g.goods / glass2!'
  }),
  '1232,-581': house('#cfd6d8', '#8e6a4c', 2, 'tanks shed', {
    5: '1 #d9dfd2: s^p o.shoes^t g.cloth / slide3!; 1 #e3dcd6: s^c o.cloth^t o.cloth^t / slide3!',
    7: ': o.cloth^c o.bangles^c o.kirana^t / grille3^'
  }),
  '1231,-709': house('#d9dfd2', '#d6cfbf', 2, 'shed rail', {
    8: ': s^t / glass2!',
    12: '1 #e5d5ae: g.cloth o.goods / slide3; 1 #d8c79a: o.bags^c s^c / plain3!^'
  }),
  '1250,-589': house('#dccdb4', '#b9a88a', 4, 'tank hoard', {
    0: '1 #e8d9c6: o.shoes^t o.sweets^t s^c / grille3+rail#6a4a3a / grille3+rail#6a4a3a / grille3^; 1 #e3dcd6: s s^c s^c / balc3 / balc3 / balc3^',
    2: ': o.bangles^c s o.goods^t / plain3+rail#3a3c40 / green3+rail#3a3c40 / green3',
    4: '1 #d8c79a: o.bangles^c g.goods o.shoes / plain3+rail#3a3c40 / plain3+rail#3a3c40 / plain3^; 1 #dccdb4: o.jewel^t o.cloth^p s^c / slide3 / slide3 / slide3; 1 #cfd6d8: o.jewel^t g.cloth o.jewel^t / slide3+rail#3a3c40 / slide3+rail#3a3c40 / slide3^'
  }),
  '1272,-681': house('#e9cfae', '#8e6a4c', 4, 'tank', {
    1: '1 #e5d5ae: o.kirana^c o.cloth o.kirana / green3! / green3 / plain3; 1 #eceae4: o.goods^t g.goods s^p / slide3 / slide3 / slide3; 1 #cfd6d8: s^c o.cloth s^c / plain3! / plain3 / plain3; 1 #eceae4: g.jewel o.cloth^p g.jewel / slide3+solid / slide3+solid / slide3',
    5: ': s^p g.goods / plain3! / plain3 / plain3^',
    7: ': g.cloth o.cloth^t o.cloth / balc3+rail#3a3c40 / balc3+rail#3a3c40 / balc3^'
  }),
  '1246,-678': house('#e3dcd6', '#8e6a4c', 2, 'hoard tanks', {
    9: '1 #d9dfd2: d*0.6 s^c / glass3!; 1 #e8d9c6: s o.sweets / glass3!'
  }),
  '1230,-618': house('#d8c79a', '#b9a88a', 2, 'stair tank', {
    4: '1 #cfd6d8: s^t o.shoes^t o.goods / green4; 1 #e8d9c6: d*0.6 o.jewel o.kirana^t / slide4^'
  }),
  '1275,-717': house('#e3dcd6', '#93a19c', 4, 'tanks shed', {
    1: '1 #eceae4: o.cloth s^t s / green3+rail#6a4a3a / green3+rail#6a4a3a / plain3; 1 #eceae4: s s^t d*0.6 / plain3+rail#6a4a3a / balc3+rail#6a4a3a / balc3',
    3: '1 #e9cfae: o.sweets g.cloth o.cloth^p / slide3+solid / slide3+solid / slide3^; 1 #eceae4: o.cloth^p s^c o.cloth / glass3! / balc3 / balc3'
  }),
  '1276,-733': house('#dccdb4', '#c5b28c', 4, 'stair tank', {
    1: '1 #d8c79a: d*0.6 o.kirana^c o.shoes^c / grille3 / grille3 / grille3; 1 #e5d5ae: o.shoes^p o.jewel^c o.shoes^t / grille3 / grille3 / grille3',
    3: ': s^t g.jewel o.bangles^p / balc3+solid / balc3+solid / balc3',
    7: ': o.cloth^t s^c / grille2+solid / plain2+solid / grille2'
  }),
  '1256,-756': house('#d9dfd2', '#8e6a4c', 3, 'shed rail', {
    3: ': s^p d*0.6 o.goods o.bangles^c / green5+rail#3a3c40! / green5'
  }),
  '1285,-528': house('#cfd6d8', '#93a19c', 4, 'mast tank', {
    1: ': o.cloth^p o.kirana^t s o.jewel^c / slide4 / plain4 / slide4'
  }),
  '1270,-513': house('#dccdb4', '#f0ece2', 4, 'tank hoard', {
    0: ': o.goods d*0.6 o.sweets s^c / slide4 / slide4 / slide4'
  }),
  '1269,-655': house('#d9dfd2', '#8e6a4c', 3, 'tanks shed', {
    1: ': o.shoes^c g.jewel o.cloth^c / plain3+solid / grille3',
    3: ': o.bags^p / grille2 / grille2',
    5: ': d*0.6 s^p g.jewel s^t / glass5! / green5'
  }),
  '1242,-738': house('#e9e3d2', '#8e6a4c', 2, 'tank', {
    4: ': g.jewel g.goods d*0.6 g.goods / plain5^',
    6: ': d*0.6 s^c / grille2!^'
  }),
  '1266,-630': house('#e3dcd6', '#f0ece2', 4, 'tank', {
    1: ': d*0.6 d*0.6 g.jewel / grille3 / grille3 / grille3^',
    3: ': o.jewel^p / plain1+solid / plain1+solid / plain1^',
    5: ': s^c g.cloth o.cloth^t s^c / glass5! / slide5+rail#3a3c40 / slide5'
  }),
  '1273,-689': house('#e9e3d2', '#b9a88a', 2, 'stair tank', {
    1: '1 #e9cfae: g.cloth o.goods o.shoes / green3; 1 #e9e3d2: o.kirana o.goods o.kirana^t / green3!^',
    3: '1 #d8c79a: s o.bangles^t g.goods / grille3^; 1 #e3dcd6: o.cloth s o.cloth^t / plain3'
  }),
  '1256,-538': house('#e9e3d2', '#c5b28c', 4, 'tank', {
    3: ': o.shoes^c o.cloth^t o.jewel^t / glass4! / slide4+solid / plain4^',
    4: ': s^t g.jewel o.cloth^c g.cloth / glass4! / green4 / green4'
  }),
  '1244,-648': house('#e3dcd6', '#c5b28c', 2, 'stair tank', {
    3: ': o.kirana o.cloth g.jewel o.cloth^c / slide4!'
  }),
  '1257,-672': house('#e3dcd6', '#8e6a4c', 4, 'tanks shed', {
    0: ': d*0.6 o.bangles^c s / plain3 / plain3 / plain3',
    2: ': o.cloth^c g.cloth d*0.6 / plain3+rail#6a4a3a / green3+rail#6a4a3a / plain3^'
  }),
  '1264,-612': house('#e9cfae', '#d6cfbf', 4, 'tanks shed', {
    1: '1 #cfd6d8: o.cloth^c o.cloth^t / slide3! / slide3 / slide3; 1 #e9e3d2: o.cloth o.cloth^c / slide3 / slide3 / slide3^',
    3: '1 #e9e3d2: o.jewel^t g.jewel / grille3 / grille3 / plain3; 1 #cfd6d8: o.jewel o.cloth^c / grille3+solid / grille3+solid / plain3^'
  }),
  '1244,-661': house('#d9dfd2', '#93a19c', 2, 'tank', {
    3: '1 #e9cfae: o.sweets o.cloth^c / grille3!^; 1 #e9cfae: o.cloth^p s^t / plain3'
  }),
  '1243,-526': house('#cfd6d8', '#b9a88a', 4, 'mast tank', {
    2: ': d*0.6 s o.sweets^t / glass3! / grille3 / plain3'
  }),
  '1244,-638': house('#cfd6d8', '#c5b28c', 2, 'tank hoard', {
    3: ': s o.cloth^p o.sweets^c / grille3^'
  }),
  '1220,-552': house('#e8d9c6', '#d6cfbf', 3, 'tank', {
    2: ': d*0.6 o.jewel^c / plain2+solid / slide2'
  }),
  '1274,-708': house('#e9e3d2', '#f0ece2', 2, 'mast tank', {
    1: ': o.jewel^t o.cloth g.goods / slide4',
    3: ': o.bangles^p g.cloth s^t / plain4'
  }),
  '1269,-530': house('#e5d5ae', '#8e6a4c', 4, 'tanks shed', {
    3: ': g.goods o.sweets / plain2! / slide2 / slide2'
  }),
  '1243,-746': house('#e3dcd6', '#d6cfbf', 3, 'tank hoard', {
    2: ': g.cloth g.goods o.cloth^t / balc4! / balc4'
  }),
  '1229,-705': house('#e8d9c6', '#8e6a4c', 2, 'hoard tanks', {
    2: ': d*0.6 g.cloth / green2^'
  }),
  '1251,-605': house('#e9cfae', '#d6cfbf', 4, 'tanks shed', {
    0: ': o.shoes o.cloth^t s^t o.cloth^t / slide5+solid / slide5+solid / slide5'
  }),
  '1254,-519': house('#e8d9c6', '#8e6a4c', 3, 'tanks shed', {
    3: ': g.cloth / glass2! / slide2'
  }),
  '1278,-750': house('#cfd6d8', '#b9a88a', 3, 'tanks shed', {
    1: ': g.cloth o.cloth^t d*0.6 / glass3! / plain3^',
    3: ': o.cloth^p d*0.6 o.cloth^c / slide3 / slide3'
  }),
  '1265,-625': house('#e5d5ae', '#93a19c', 4, 'hoard tanks', {
    1: ': d*0.6 / green2 / green2 / plain2',
    3: ': o.goods^c / grille2+rail#6a4a3a! / grille2+rail#6a4a3a / grille2'
  }),
  '1245,-725': house('#d8c79a', '#f0ece2', 2, 'mast tank', {
    2: ': g.jewel o.cloth o.cloth / balc4!^'
  }),
  '1264,-752': house('#dccdb4', '#d6cfbf', 4, 'tank', {
    0: ': s^c o.shoes^p g.goods / glass3! / slide3 / slide3^'
  }),
  '1243,-693': house('#dccdb4', '#8e6a4c', 2, 'hoard tanks', {
    2: '1 #e3dcd6: g.goods o.cloth^c / plain3^; 1 #e9cfae: d*0.6 s^t / plain3'
  }),
  '1260,-651': house('#cfd6d8', '#f0ece2', 3, 'hoard tanks', {
    1: ': g.cloth o.goods / plain2 / slide2',
    3: ': s^t o.bags / slide2+rail#6a4a3a / slide2^'
  }),
  '1269,-650': house('#e3dcd6', '#c5b28c', 2, 'hoard tanks', {
    1: ': o.sweets s^p / slide2!^',
    3: ': o.cloth^p o.bangles^c / grille2!^'
  }),
  '1254,-645': house('#eceae4', '#93a19c', 4, 'stair tank', {
    0: ': d*0.6 o.cloth^p / balc3+rail#6a4a3a! / balc3+rail#6a4a3a / balc3'
  }),
  '1255,-651': house('#e9cfae', '#c5b28c', 3, 'tank', {
    0: ': d*0.6 s / glass2! / balc2'
  }),
  '1253,-515': house('#eceae4', '#d6cfbf', 3, 'tank hoard', {
    3: ': o.jewel^c / glass1! / plain1'
  }),
  '1241,-722': house('#e8d9c6', '#8e6a4c', 2, 'stair tank', {
    2: ': s^c s / green2!'
  }),
  '1216,-301': house('#e8d9c6', '#f0ece2', 3, 'mast tank', {
    3: ': o.cloth^t s^t / plain2 / plain2^',
    7: ': o.cloth^t o.bangles^t / grille2+solid / grille2^'
  }),
  '1273,-439': house('#cfd6d8', '#93a19c', 4, 'stair tank', {
    0: '1 #e9cfae: g.cloth g.cloth o.cloth^c / glass3! / slide3 / slide3; 1 #e5d5ae: o.shoes^c s o.bangles^t / balc3+rail#3a3c40 / balc3+rail#3a3c40 / plain3; 1 #dccdb4: o.shoes^t g.jewel s / glass3! / grille3 / grille3; 1 #e9cfae: o.cloth^c o.bangles^t g.jewel / grille3+rail#6a4a3a / grille3+rail#6a4a3a / grille3^'
  }),
  '1233,-456': house('#dccdb4', '#b9a88a', 3, 'tanks shed', {
    2: '1 #dccdb4: s^c g.goods / plain3 / green3^; 1 #e8d9c6: s^t o.shoes^t / green3! / green3'
  }),
  '1245,-352': house('#dccdb4', '#8e6a4c', 4, 'tanks shed', {
    2: '1 #e8d9c6: o.shoes^p o.shoes^p o.bangles^c / balc3 / balc3 / plain3; 1 #cfd6d8: g.jewel o.sweets^p o.bags^c / plain3+rail#3a3c40 / plain3+rail#3a3c40 / plain3^',
    3: '1 #e3dcd6: s o.cloth^c / balc3 / balc3 / balc3; 1 #e3dcd6: s^c o.goods / green3+solid / green3+solid / green3'
  }),
  '1156,-305': house('#eceae4', '#c5b28c', 2, 'tanks shed', {
    3: ': o.cloth^c o.cloth^t o.bags^t / slide3'
  }),
  '1272,-472': house('#cfd6d8', '#8e6a4c', 4, 'shed rail', {
    0: '1 #eceae4: o.cloth^c s^t s / plain3+solid / grille3+solid / grille3^; 1 #e3dcd6: s^t o.sweets^t o.cloth^t / glass3! / green3 / green3'
  }),
  '1165,-311': house('#e9e3d2', '#c5b28c', 2, 'stair tank', {
    3: ': o.cloth^t s^t / slide2^'
  }),
  '1270,-497': house('#dccdb4', '#b9a88a', 3, 'tank hoard', {
    0: '1 #cfd6d8: o.jewel^p o.jewel^p s^p / grille3+solid / grille3; 1 #e3dcd6: g.cloth s^c o.cloth^c / glass3! / grille3'
  }),
  '1235,-441': house('#dccdb4', '#93a19c', 4, 'mast tank', {
    2: ': o.jewel^t o.kirana^p s^p / plain3! / plain3 / plain3'
  }),
  '1149,-322': house('#e9e3d2', '#b9a88a', 3, 'tank', {
    1: ': o.sweets^t s^c o.jewel s^c / grille4+rail#6a4a3a / grille4^'
  }),
  '1239,-379': house('#e5d5ae', '#f0ece2', 2, 'tanks shed', {
    2: ': o.cloth^p o.jewel^t o.kirana^t o.jewel^c / glass4!'
  }),
  '1216,-371': house('#cfd6d8', '#c5b28c', 2, 'mast tank', {
    2: ': o.sweets^t o.cloth o.cloth^t / slide4'
  }),
  '1181,-308': house('#d8c79a', '#f0ece2', 4, 'mast tank', {
    3: ': s^p / glass2! / slide2 / slide2'
  }),
  '1244,-355': house('#eceae4', '#8e6a4c', 4, 'hoard tanks', {
    0: ': s^t d*0.6 / slide3 / slide3 / slide3'
  }),
  '1242,-320': house('#cfd6d8', '#8e6a4c', 2, 'shed rail', {
    1: ': g.goods s^c g.goods o.jewel^t / glass4!'
  }),
  '1144,-352': house('#d8c79a', '#93a19c', 3, 'tank hoard', {
    5: '1 #e3dcd6: s^t o.cloth^c / balc3+solid! / plain3; 1 #cfd6d8: g.goods o.cloth / plain3+rail#6a4a3a / plain3'
  }),
  '1209,-320': house('#d8c79a', '#b9a88a', 3, 'tank', {
    2: ': s^p g.jewel s^t / glass3! / slide3^'
  }),
  '1199,-326': house('#e8d9c6', '#f0ece2', 4, 'tank hoard', {
    2: ': g.goods s^t o.kirana^c / plain4+rail#3a3c40 / slide4+rail#3a3c40 / slide4'
  }),
  '1148,-320': house('#e9cfae', '#b9a88a', 3, 'shed rail', {
    2: ': d*0.6 o.jewel o.kirana^t o.sweets^t / slide4 / slide4'
  }),
  '1244,-415': house('#e8d9c6', '#c5b28c', 3, 'tanks shed', {
    2: ': o.sweets^p o.kirana g.goods / plain4+rail#6a4a3a / balc4'
  }),
  '1105,-357': house('#e5d5ae', '#d6cfbf', 2, 'stair tank', {
    5: ': o.cloth^c / plain2!'
  }),
  '1184,-353': house('#d8c79a', '#8e6a4c', 2, 'hoard tanks', {
    3: ': s^t s^p s^p / slide3'
  }),
  '1193,-353': house('#dccdb4', '#8e6a4c', 2, 'tank', {
    3: '1 #e9e3d2: s^c o.shoes^c / slide3; 1 #e5d5ae: o.cloth^t o.cloth / green3'
  }),
  '1254,-507': house('#d8c79a', '#d6cfbf', 3, 'mast tank', {
    4: ': o.cloth s^t / plain3! / slide3'
  }),
  '1125,-341': house('#d8c79a', '#d6cfbf', 3, 'mast tank', {
    0: ': o.jewel^c o.sweets^c o.sweets^p / slide4+solid / slide4',
    6: ': o.kirana^c g.goods / slide2 / slide2'
  }),
  '1249,-392': house('#e8d9c6', '#8e6a4c', 2, 'tank', {
    2: ': s^p o.cloth^c s o.sweets^t / slide5!^'
  }),
  '1246,-470': house('#d8c79a', '#93a19c', 2, 'shed rail', {
    2: ': s o.cloth^p o.jewel^c g.jewel / balc5'
  }),
  '1176,-354': house('#cfd6d8', '#f0ece2', 3, 'shed rail', {
    3: ': o.goods o.kirana^p / slide3+rail#6a4a3a / slide3^'
  }),
  '1245,-482': house('#e3dcd6', '#d6cfbf', 2, 'tank', {
    2: ': g.goods o.jewel^p g.goods s^c / glass4!'
  }),
  '1246,-435': house('#cfd6d8', '#c5b28c', 2, 'mast tank', {
    2: ': o.cloth^t o.cloth^c o.cloth / green3'
  }),
  '1213,-352': house('#e9cfae', '#d6cfbf', 2, 'mast tank', {
    5: ': g.goods / green2!^'
  }),
  '1244,-498': house('#d8c79a', '#d6cfbf', 2, 'tank hoard', {
    2: ': s o.shoes^p o.jewel^c / plain3'
  }),
  '1163,-366': house('#e5d5ae', '#93a19c', 3, 'tanks shed', {
    2: ': g.cloth o.bags^c / plain2+solid / plain2^'
  }),
  '1244,-408': house('#d8c79a', '#b9a88a', 2, 'tank hoard', {
    2: ': o.goods^p o.bags^p / glass2!'
  }),
  '1230,-354': house('#e5d5ae', '#93a19c', 3, 'hoard tanks', {
    3: ': o.goods^c / glass1! / grille1',
    5: ': o.cloth^t / grille1+solid! / grille1'
  }),
  '1243,-385': house('#d8c79a', '#93a19c', 2, 'stair tank', {
    2: ': g.jewel o.bangles / balc2^'
  }),
  '1131,-351': house('#d9dfd2', '#d6cfbf', 2, 'tank', {
    3: ': g.jewel o.goods / grille3!^'
  }),
  '1123,-350': house('#e9cfae', '#c5b28c', 3, 'tank hoard', {
    3: ': g.jewel o.cloth^c g.goods / glass3! / slide3^'
  }),
  '1135,-334': house('#cfd6d8', '#f0ece2', 3, 'stair tank', {
    1: ': o.shoes / plain2+rail#6a4a3a / plain2',
    3: ': o.shoes s^t / slide2 / slide2'
  }),
  '1116,-350': house('#d8c79a', '#b9a88a', 2, 'tank hoard', {
    3: ': s^t g.jewel / grille2^'
  }),
  '1176,-333': house('#e5d5ae', '#c5b28c', 3, 'hoard tanks', {
    1: ': o.goods^t / plain2+solid / green2'
  }),
  '1138,-353': house('#e9e3d2', '#d6cfbf', 3, 'hoard tanks', {
    3: ': o.cloth^t o.jewel / green2+rail#6a4a3a! / green2^'
  }),
  '1110,-350': house('#e9e3d2', '#b9a88a', 2, 'tank hoard', {
    3: ': s o.bangles / slide2!'
  }),
  '1221,-339': house('#e8d9c6', '#c5b28c', 2, 'mast tank', {
    1: ': o.goods^c / green1^'
  }),
  '1308,-878': house('#d9dfd2', '#b9a88a', 4, 'tank', {
    0: '1 #e9cfae: s o.bangles^p o.cloth^c / glass3! / plain3 / grille3^; 1 #d9dfd2: o.sweets o.bangles o.shoes / plain3+rail#3a3c40 / plain3+rail#3a3c40 / plain3^; 1 #d9dfd2: o.kirana^c o.bags^t s^c / glass3! / slide3 / slide3^; 1 #cfd6d8: o.cloth^c o.cloth^t s^c / balc3+rail#6a4a3a! / balc3+rail#6a4a3a / balc3^'
  }),
  '1273,-830': house('#d8c79a', '#d6cfbf', 4, 'shed rail', {
    0: '1 #e8d9c6: o.cloth^c s^p o.bags^t / glass3! / plain3+solid / plain3; 1 #e9cfae: s^t s^t g.cloth / plain3 / plain3 / plain3; 1 #d8c79a: o.bangles^c o.cloth^t s^t / slide3 / plain3 / slide3',
    2: ': s^c / plain1 / plain1 / plain1^',
    4: '1 #d8c79a: s g.goods o.bags^t / balc4! / balc4 / balc4^; 1 #e5d5ae: g.cloth o.jewel^c o.cloth / grille4 / grille4 / grille4; 1 #e5d5ae: o.jewel s^t s / slide4! / slide4 / slide4'
  }),
  '1305,-842': house('#dccdb4', '#93a19c', 4, 'tanks shed', {
    0: '1 #dccdb4: o.bags^t g.goods / balc3+rail#6a4a3a / balc3+rail#6a4a3a / balc3^; 1 #cfd6d8: o.jewel^t g.cloth / balc3 / balc3 / balc3'
  }),
  '1300,-801': house('#cfd6d8', '#d6cfbf', 4, 'tank hoard', {
    0: ': o.sweets^c o.jewel g.goods o.jewel^c / plain5+rail#3a3c40 / plain5+rail#3a3c40 / plain5^'
  }),
  '1310,-783': house('#e8d9c6', '#d6cfbf', 4, 'tank hoard', {
    1: ': g.jewel g.jewel s^c o.jewel^p / grille5+rail#6a4a3a / grille5+rail#6a4a3a / grille5'
  }),
  '1280,-858': house('#eceae4', '#93a19c', 4, 'tanks shed', {
    0: ': o.cloth o.cloth / grille3+rail#6a4a3a / grille3+rail#6a4a3a / grille3',
    2: ': o.cloth^t s^t / green3 / green3 / green3',
    4: '1 #e9cfae: d*0.6 o.cloth / glass3! / grille3 / grille3; 1 #e5d5ae: o.cloth^c o.goods / glass3! / grille3 / grille3'
  }),
  '1282,-882': house('#cfd6d8', '#d6cfbf', 2, 'shed rail', {
    2: ': o.sweets^c g.goods s^t / glass3!'
  }),
  '1283,-891': house('#e9e3d2', '#b9a88a', 2, 'tanks shed', {
    2: ': d*0.6 / slide2'
  }),
  '1288,-680': house('#dccdb4', '#c5b28c', 4, 'shed rail', {
    0: '1 #e5d5ae: o.bags o.bangles^t / balc3+solid / balc3+solid / balc3; 1 #e5d5ae: o.cloth g.goods / slide3! / slide3 / slide3; 1 #e9cfae: d*0.6 o.cloth^c / grille3 / grille3 / grille3^'
  }),
  '1307,-747': house('#e9e3d2', '#c5b28c', 4, 'tanks shed', {
    1: '1 #e5d5ae: s^t g.cloth o.sweets^t / plain4+rail#3a3c40! / plain4+rail#3a3c40 / plain4; 1 #d9dfd2: g.goods g.goods g.goods / grille4 / grille4 / grille4^; 1 #e3dcd6: o.cloth^t o.kirana^c o.cloth / glass4! / balc4+rail#6a4a3a / balc4'
  }),
  '1278,-587': house('#d8c79a', '#c5b28c', 4, 'tank', {
    0: '1 #eceae4: o.shoes o.jewel^t g.cloth / green3 / green3 / green3; 1 #d9dfd2: g.cloth o.goods^t g.cloth / green3+solid! / green3+solid / green3; 1 #dccdb4: o.goods^p o.bags^p s^c / green3+rail#6a4a3a / green3+rail#6a4a3a / green3^'
  }),
  '1294,-612': house('#e5d5ae', '#93a19c', 4, 'tanks shed', {
    1: '1 #eceae4: g.jewel s^c s^c / balc3 / balc3 / balc3; 1 #e5d5ae: s s^c d*0.6 / slide3 / slide3 / slide3'
  }),
  '1297,-636': house('#d9dfd2', '#93a19c', 4, 'stair tank', {
    1: ': s^t o.cloth^t g.jewel / plain4 / plain4 / plain4^'
  }),
  '1286,-664': house('#e8d9c6', '#b9a88a', 4, 'hoard tanks', {
    0: '1 #e3dcd6: g.goods o.shoes s^p / grille3+rail#6a4a3a! / plain3+rail#6a4a3a / plain3; 1 #d8c79a: o.sweets^t o.shoes^p o.jewel / plain3 / grille3 / grille3'
  }),
  '1289,-569': house('#d9dfd2', '#8e6a4c', 3, 'stair tank', {
    1: ': o.cloth^p o.bangles^c g.goods / balc4! / balc4'
  }),
  '1288,-560': house('#e9e3d2', '#d6cfbf', 4, 'tank', {
    1: ': s s^t s / grille3 / plain3 / grille3'
  }),
  '1299,-654': house('#cfd6d8', '#93a19c', 4, 'shed rail', {
    1: ': o.sweets^p g.cloth o.jewel / grille3+rail#3a3c40 / grille3+rail#3a3c40 / grille3'
  }),
  '1286,-543': house('#e3dcd6', '#8e6a4c', 3, 'tank hoard', {
    1: ': o.shoes^p o.cloth s^c / slide3! / plain3^'
  }),
  '1287,-552': house('#dccdb4', '#d6cfbf', 4, 'shed rail', {
    1: ': g.goods o.jewel o.shoes^t / plain3+solid / balc3+solid / balc3^'
  }),
  '1290,-585': house('#d8c79a', '#f0ece2', 3, 'tank hoard', {
    2: ': o.goods d*0.6 / plain2 / plain2'
  }),
  '1276,-395': house('#e9e3d2', '#93a19c', 4, 'tank hoard', {
    0: '1 #d9dfd2: s^t o.bangles^t s^c / glass4! / slide4+solid / slide4; 1 #e9cfae: o.bags^p g.cloth o.cloth^c / green4+rail#3a3c40 / green4+rail#3a3c40 / plain4'
  }),
  '1287,-419': house('#e3dcd6', '#c5b28c', 4, 'tank', {
    1: ': g.jewel o.cloth o.bags^p / plain3! / grille3 / grille3'
  }),
  '458,-1203': house('#e5d5ae', '#8e6a4c', 3, 'mast tank', {
    3: '1 #eceae4: o.cloth^p g.goods d*0.6 / slide4! / slide4; 1 #d8c79a: d*0.6 o.cloth^c d*0.6 / plain4 / plain4',
    4: ': o.cloth^p o.cloth / balc2! / balc2^'
  }),
  '471,-1172': house('#cfd6d8', '#c5b28c', 3, 'hoard tanks', {
    1: ': s^c g.goods o.cloth^p o.sweets / glass4! / plain4'
  }),
  '396,-1082': house('#dccdb4', '#f0ece2', 3, 'hoard tanks', {
    1: ': s o.jewel d*0.6 / grille3 / plain3'
  }),
  '393,-1175': house('#d8c79a', '#8e6a4c', 4, 'tank', {
    7: ': o.cloth^t g.cloth / plain2 / plain2 / plain2^'
  }),
  '399,-1090': house('#e9cfae', '#c5b28c', 3, 'stair tank', {
    1: ': d*0.6 o.jewel / green2+rail#6a4a3a / green2'
  }),
  '401,-1095': house('#dccdb4', '#c5b28c', 3, 'mast tank', {
    1: ': o.jewel^t o.kirana^c / plain2! / plain2'
  }),
  '411,-1175': house('#e9e3d2', '#8e6a4c', 2, 'tank', {
    3: ': s^t / glass2!'
  }),
  // Amba Pol Road
  '-512,-1187': house('#ececea', '#d0d0cd', 4, 'tanks', {
    1: ': w n w w n w / slide8+solid / slide8 / slide8+solid'
  }),
  '-511,-1127': house('#5e99c8', '#d8d5ce', 1, 'shed', { 2: ': s- a o- s-' }),
  '-467,-1122': house('#ece4c8', '#8a5447', 1, 'shed', { 0: ': n w', 3: ': s s-' }),
  '-444,-1132': house('#b9c7d4', '#637c90', 1, 'stair', { 1: ': n d' }),
  '-442,-1022': house('#e0987d', '#c07862', 3, '', {
    5: ': a a n / sash3^ / sash3^',
    6: ': n a n n a n / arcade6+solid / sash8'
  }),
  '-403,-1049': house('#ece0db', '#b8aba4', 2, 'tank', {
    0: ': n w / sash2',
    1: ': d*0.6 n s- n / sash4'
  }),
  '-428,-987': house('#ececea', '#dcdcd9', 4, 'tank stair', {
    4: ': a a a / slide4+rail#b08a6a / slide4 / slide4+rail#b08a6a',
    7: ': w n w n / slide8 / slide8 / slide8'
  }),
  '-399,-968': house('#d8d8d6', '#b8b8b5', 5, 'tanks mast', {
    0: ': a n w n / slide4+solid / slide4 / slide4+solid / slide4'
  }),
  '-400,-848': house('#ecbc57', '#ece9e1', 2, 'shed plants rail kiosk', {
    0: '#e8c076: h h a / grille3',
    1: '#e8c076: h h / grille4',
    3: ': a w n w a n w n a w n w a n w n a w n w a n w n / arcade27+jali / triple27',
    5: ': n a n a n n a n a n n a n a n / arcade30 / pair30'
  }),
  '-408,-688': house('#ececea', '#4e69b8', 4, 'shed plants rail', {
    0: ': n g n g / slide4 / slide4 / arcade4'
  }),
  '-413,-668': house('#eae3d6', '#cac3d4', 2, 'rail shed', {
    2: '0.64: g s o.kirana o / arcade2+rail#8a8a90; 0.36 #ece5d3: o o / arcade2+solid#f0e8d2',
    3: '0.5 #d8c7a4: w o / arcade2+jali / arcade2!; 0.5: w d / arcade2+jali'
  }),
  // Ashwini Road
  '486,-1158': house('#ebe8df', '#8a6247', 4, 'tank stair', {
    0: ': s w w / grille3+solid#e9dcae / grille3 / grille3+solid#e9dcae',
    1: '0.52: o.cloth^c o.cloth^c- o.bags^c / slide3 / slide3 / slide3; 0.12 #c9ab94: d / sash1 / sash1 / sash1; 0.36 #e9ce8c: o.cloth o.food / slide2+solid#e0a86a! / slide2+solid#e9dcae / slide2+solid#e9dcae',
    4: ': o s- / grille^ / grille / grille^'
  }),
  '465,-1125': house('#dcd9d4', '#c4c1b8', 4, 'tank', {
    0: '0.7 #e0ded9: s / slide1 / blank+solid#d9d6ce / blank+solid#d9d6ce; 0.3 #c9ccc9: o.cloth / slide / slide^ / slide^',
    1: ': w s w s / grille^ / grille / grille^'
  }),
  '497,-1114': house('#e3e1dd', '#c9a794', 3, 'tank', { 3: ': w w w / blank / grille^' }),
  '606,-1128': house('#e0ddd8', '#d99793', 1, '', { 3: ': w d' }),
  // Bada Bazar Road
  '190,-578': house('#e5d19c', '#ece0bd', 2, 'shed', {
    0: ': s- w*2 / grille2',
    1: ': s s*1.3- / arcade3!',
    2: ': s s / arcade2'
  }),
  '196,-575': house('#e5d19c', '#ece0bd', 3, 'tank', {
    1: ': s s / arcade2+jali / grille2',
    2: ': s s- / arcade2+jali / grille2'
  }),
  '218,-598': house('#e0d2ac', '#e0d2ac', 3, 'tank', {
    0: '#d8d3c7: s s o / grille^ / grille / grille^',
    1: ': s- w s- / grille^ / grille^'
  }),
  '224,-588': house('#e8d9b1', '#ece2c7', 3, '', {
    1: ': g.jewel s*1.3 / sash2 / pair2',
    2: ': s- s / sash2 / sash2'
  }),
  '221,-579': house('#e5d19c', '#ece0bd', 3, 'tank stair', {
    1: ': s s o.food / arcade3+jali / grille3',
    2: ': s / arcade1+jali! / grille1'
  }),
  '228,-586': house('#d9cfbd', '#c9bfac', 3, '', { 3: ': g.jewel^t g.jewel / grille^ / grille^' }),
  '242,-583': house('#d6d1c7', '#d6d1c7', 3, 'tank', {
    0: '0.48 #dedbd2: g.jewel / grille^ / grille^; 0.52 #cfcabf: s^c s^c / blank / sash'
  }),
  '258,-582': house('#d9d4cb', '#d9d4cb', 3, 'tank shed', {
    0: '0.33 #d4cfc8: s s- / triple3 / grille^; 0.18 #3f9154: g.jewel^c / slide1 / slide1; 0.24 #dccfbc: o.jewel^c / sash2 / jali2; 0.24 #d8c393: s / grille1 / blank'
  }),
  '244,-572': house('#cfc9bf', '#e0dbd3', 4, 'tank', {
    3: ': o.jewel s- / slide2+solid#d8d0c2 / shut2 / shut2'
  }),
  '245,-571': house('#b9b0a6', '#b9b0a6', 1, '', { 1: ': s^t' }),
  '255,-569': house('#dcbe78', '#e9d49d', 2, '', { 2: ': o.jewel^t o.jewel^t- / grille2' }),
  '267,-581': house('#ddd6c6', '#ddd6c6', 3, 'shed tank', {
    4: '0.25 #e2dac5: o.kirana^t / blank+rail#4c4a48! / blank; 0.25 #d5cdbd: s / blank / blank; 0.25 #cbc8c3: o.jewel^t / blank+solid#b9b6b0 / arcade1; 0.25 #c4c6c4: o.kirana^t / blank! / shut1^'
  }),
  '277,-581': house('#d3a37b', '#e3c09c', 3, 'shed', {
    4: ': o.kirana^c g.jewel / arcade2+jali#9a6238 / sash'
  }),
  '290,-558': house('#cfc7ba', '#cfc7ba', 3, 'tank stair', {
    10: '0.04 #b9a995: g.jewel / arcade1+solid#a98f74 / jali1; 0.04 #b5a794: g.jewel*1.2 / arcade1+jali / blank; 0.04 #d5d2cd: g.jewel / grille^ / blank; 0.5 #e4e1da: o.jewel^t s^t / arcade2+jali / blank; 0.38 #b2b8c4: o.jewel / grille^ / jali2'
  }),
  '290,-586': house('#d9dcdc', '#e8e6e0', 4, '', {
    3: ': o.jewel^t o.jewel^c / jali2 / sash2^ / sash2^'
  }),
  '297,-585': house('#e3d6a6', '#ece5c8', 3, '', {
    3: ': o.cloth*0.6 o.jewel^c / blank / grille^'
  }),
  '302,-585': house('#cfd2cf', '#cfd2cf', 3, 'tank', {
    3: '0.55 #cacfcc: o.jewel^c o.jewel^c / blank! / blank; 0.45 #d8cbc1: o^c o.kirana^c / blank! / grille2'
  }),
  '325,-593': house('#e0ddd6', '#ece9e2', 3, '', { 3: ': o s*1.2 / arcade2+jali / pair2' }),
  '314,-587': house('#d3d2d0', '#d3d2d0', 3, 'tank', {
    5: '0.55 #dad3c6: o.cloth^c*1.4 s / grille^ / sash; 0.45 #cfd0d2: o.jewel^c o.jewel^c / grille2 / grille2'
  }),
  '337,-595': house('#abaeb4', '#c25c78', 4, 'tank', {
    3: '0.38 #c9c6c1: o^c / shut1+rail / slide1 / slide1; 0.62 #b0b3b8: g g / slide2 / strip2! / strip2'
  }),
  '321,-572': house('#b9b1a9', '#d2cbc2', 3, '', { 2: ': o.cloth o.cloth^c / arcade2 / triple2' }),
  '321,-570': house('#d9d9d6', '#d9d9d6', 3, 'kiosk', {
    6: '0.44 #a86f5b: o.cloth o.cloth / arcade2+solid#9a5640 / arcade2; 0.56: d d / grille^ / grille^'
  }),
  '344,-593': house('#d2d0ca', '#66b3a8', 3, '', {
    5: ': g.jewel o.cloth / pair2+rail#57b3a6 / slide2'
  }),
  '326,-574': house('#c7ad92', '#c7ad92', 3, '', { 2: ': s / sash1 / blank+rail' }),
  '352,-598': house('#dad7cf', '#dad7cf', 3, 'tank shed', {
    2: ': s- w*2 / grille3 / grille3',
    3: '0.21 #e2c376: g / shut1^ / grille1; 0.21 #dcdad5: o.jewel / grille1 / blank; 0.23 #e6e4df: o.cloth / shut1 / sash1; 0.35 #c9c6be: g.jewel / shut1+solid / sash1^'
  }),
  '346,-586': house('#a99c8d', '#a99c8d', 3, 'shed tank', {
    4: '0.15 #c9c1b4: o.cloth^t / blank / arcade1; 0.28 #b3aa9c: o.jewel o.sweets / blank+rail#6a645c / blank!; 0.19 #b0a390: o.cloth o.cloth / grille2 / blank; 0.38 #a3998e: g g.jewel g / sash4 / arcade4'
  }),
  '368,-598': house('#e3e0d8', '#d2cdc3', 4, 'tank', {
    0: ': s- s o.cloth / slide3 / grille^ / grille^',
    3: '0.5: g.jewel g.jewel / blank! / strip2 / blank+solid; 0.5 #eceae5: s- o / blank / blank / blank'
  }),
  '377,-600': house('#d6d1c7', '#d6d1c7', 3, 'tank', {
    3: '0.31 #d0c6b3: o^t / shut1^ / blank+rail; 0.31 #eceae5: g.jewel / slide1 / jali1; 0.37 #aaa69d: o^t / shut1+solid#b5b0a4 / blank+rail'
  }),
  '364,-583': house('#b5afa8', '#c9c3bc', 4, 'tank', {
    1: ': g*1.2 g.jewel- / blank+solid#c4bdb4 / grille3+rail#3a3a3c / grille3+rail#3a3a3c'
  }),
  '373,-584': house('#d9c39f', '#e9dcc0', 4, 'tank', {
    1: ': o.jewel^t*1.3 g / pair3 / grille3+solid#d6b98a / grille3+solid#d6b98a'
  }),
  '381,-585': house('#cfcbc4', '#cfcbc4', 3, 'tank', {
    1: ': o.cloth*1.6 o.cloth / blank! / grille2'
  }),
  '390,-588': house('#d9ae95', '#e6c5af', 3, 'stair', {
    1: ': o.cloth / shut1^ / blank+rail#7a2a2a'
  }),
  '395,-588': house('#cfcdd2', '#cfcdd2', 3, 'tank', {
    1: ': g.jewel s / grille2+solid#d9d6da / pair2',
    2: ': w w w / blank / blank'
  }),
  '433,-593': house('#cfccc4', '#cfccc4', 3, 'tank', {
    1: ': o.jewel o.jewel o.jewel / grille^ / grille^',
    3: ': o.cloth o.cloth^t s- / grille^ / grille^'
  }),
  '443,-589': house('#e3e1df', '#9ca1a4', 3, 'tank', {
    1: ': g*0.8 / slide1 / grille1',
    3: ': o / grille^ / grille^'
  }),
  // Bari Badi Road
  '327,-990': house('#e2d29b', '#7a525f', 3, '', { 6: ': s / sash1 / sash1' }),
  '339,-986': house('#e3d5b8', '#b9a992', 4, 'tank', {
    4: ': s^t s^t s*1.9- / blank / grille4 / grille4'
  }),
  '354,-1001': house('#d9b16e', '#e9d3a7', 3, 'shed', {
    0: ': s w s w / grille^ / grille^',
    3: ': s s / triple2 / sash'
  }),
  '326,-976': house('#e0d294', '#9a5749', 2, 'tanks', {
    2: '#e4e5e8: w w w w / grille4',
    5: '#e4e5e8: w / grille1 / grille1',
    6: ': w d*0.6 w / strip3'
  }),
  '356,-996': house('#c97e87', '#e9ded7', 4, 'tank', {
    2: ': s s- / sash2 / sash2 / sash2',
    3: ': s / shut1! / sash / sash'
  }),
  '358,-987': house('#e0988f', '#ecd2c8', 5, 'tank', {
    0: ': s s / pair2^ / slide2^ / slide2 / slide2^',
    3: ': s- d s- / sash3^ / pair3^ / pair3 / pair3^'
  }),
  '365,-986': house('#d9c4ba', '#e9ded4', 3, '', { 3: ': s s- / sash2 / sash' }),
  '356,-970': house('#cfc6b8', '#a89e90', 3, 'tank', { 2: ': s- w s*1.3 / teal2 / blank' }),
  '361,-970': house('#b9b3a6', '#8a857b', 3, '', {
    0: ': w d w / blank / grille3',
    1: ': n*0.7 d s / blank / grille2',
    2: '#d9ccba: s d / grille^ / grille^'
  }),
  '386,-984': house('#e2daca', '#ece7da', 4, 'tank', {
    0: ': s s- s d*0.6 s- / slide4+solid / grille4 / grille4'
  }),
  '335,-937': house('#e3ded6', '#b97c69', 3, 'tank', {
    0: '0.37 #e0d2aa: a s^t / jali2+jali / sash; 0.63: s^t s^t / sash4 / grille^',
    3: '0.19 #e6c9bc: s / sash1! / grille^ / grille^; 0.42 #c2bab1: s s- a*0.7 / slide2! / grille3; 0.39 #a39c93: w w / blank / grille2'
  }),
  '373,-970': house('#e0d6c7', '#ece6db', 3, '', { 1: ': w*0.6 s^t d / grille3 / sash' }),
  '405,-981': house('#e6decb', '#e6decb', 4, '', { 2: ': s / grille^ / sash1 / sash1' }),
  '385,-983': house('#dcd5ca', '#c9c1b2', 4, 'tank', {
    3: ': s*1.4 s*1.3 d*0.6 s / slide3 / grille^ / grille^'
  }),
  '402,-961': house('#e6dac9', '#ece5da', 4, 'tank tanks', {
    2: ': s s d*1.2 s*1.4 w s / grille5+solid / grille5^ / grille5^'
  }),
  '408,-1005': house('#ece5d4', '#d9b07c', 4, 'tank', {
    2: ': w*0.6 s- s / grille2+rail / slide^ / slide^'
  }),
  '419,-976': house('#e6d5a6', '#8390b0', 3, 'tank', {
    3: ': s*1.4 s*0.6- s*1.4 s*0.6- / arcade4+jali / grille4'
  }),
  '429,-976': house('#e0b1a5', '#8390b0', 3, '', { 3: ': s s s / grille3+solid / sash' }),
  '453,-977': house('#e5a69e', '#ece1da', 3, 'tank', {
    0: '0.44: s*1.2- s*1.2- / sash3 / sash2 / sash2; 0.23 #ecc9c1: d / jali1 / jali1 / jali1; 0.32 #d2d0cb: d w*0.7 / slide1+solid / blank'
  }),
  '455,-972': house('#e6d59c', '#ece0b9', 3, '', { 3: ': d n*0.6 / triple3+solid#e9d9a4 / blank' }),
  '448,-958': house('#e9e1b7', '#a8808f', 4, 'tank', { 2: ': s- s d*0.6 / sash3 / sash3 / sash3' }),
  '449,-955': house('#e4d8d0', '#b98484', 3, 'tank', {
    1: '0.73: s d*0.6 s / slide3+solid#e9d4cc / slide3+solid#b95a50 / slide3+solid#b95a50; 0.27 #c9c3c5: s / sash2 / sash'
  }),
  '473,-968': house('#e9cab4', '#ecdacc', 3, 'tank', {
    3: ': w*0.7 s w s^t / arcade3+jali / grille3'
  }),
  '476,-954': house('#e9bc99', '#ecd3be', 4, 'tank', {
    2: ': s s^t s s^t / sash4+jali#c05a48 / sash / sash'
  }),
  // Bhatiyani Chotta
  '91,-347': house('#c1d4da', '#e9ecea', 4, 'shed plants rail', {
    1: ': a o.art^t / pair2+jali / pair2 / pair2'
  }),
  '70,-322': house('#dad7cd', '#bdb9ad', 3, 'shed plants rail', { 2: ': w s- / blank! / strip2' }),
  '88,-332': house('#e6dec8', '#c9c0a8', 3, 'tank stair', {
    4: ': w s*0.8 / arcade1+jali / grille1'
  }),
  '84,-317': house('#7d7e7c', '#666866', 1, '', { 2: ': w*0.5 a*2.2 w*0.5' }),
  '101,-314': house('#eadebd', '#ece4cc', 3, 'tanks', {
    0: '0.42 #ece3cc: d*0.6 g.cloth^c*1.4 / grille1^ / strip1 / slide1; 0.58: o.bags^t o.cloth^t- / blank2 / grille2+solid'
  }),
  '87,-301': house('#eceae2', '#cfc9ba', 3, 'tank', {
    2: ': o.jewel^t o.cloth^c / blank2 / grille2'
  }),
  '102,-313': house('#e9e5d9', '#8a8376', 2, '', {
    6: ': d*0.6 o.kirana*1.4 / arcade2+jali#b0a896'
  }),
  '97,-298': house('#e4e1d7', '#92a39d', 3, '', { 2: ': s- / blank1 / grille1' }),
  '112,-305': house('#e9e3d4', '#c4baa2', 2, '', { 0: ': d*0.8 o.kirana*1.2 a*0.9 / jali2' }),
  '102,-289': house('#dcd1a9', '#b0a27a', 3, 'tank', {
    1: ': s^t*1.4 s- / blank2 / grille2',
    2: ': w d*0.6 w d*0.6 / grille4 / grille4'
  }),
  '129,-294': house('#e9e1ca', '#d2c8ab', 2, 'tank stair', { 3: ': w w / grille2' }),
  '122,-270': house('#e6e1d5', '#b0a895', 2, 'stair', {
    2: '0.44: w a^t / arcade2+jali; 0.56: w w / blank'
  }),
  '139,-274': house('#e6e0d0', '#c9c1aa', 3, '', { 2: ': s*1.5 d*0.6 / arcade2+jali / grille2' }),
  '154,-276': house('#ecebe8', '#cfcdc7', 3, 'tank shed plants rail', {
    0: ': o.food s g.bags*1.5 / arcade2+jali / grille3'
  }),
  '139,-259': house('#e9e4d7', '#d6cebb', 3, 'stair tank', {
    1: '#ece9e0: a*0.8 o / green1+solid#e6e2d6 / pair1',
    3: ': d*0.8 a*1.3 n*0.7 / blank3+solid#e9e3d3 / grille2'
  }),
  '157,-264': house('#e9e5d9', '#b9b19f', 3, 'stair tanks', {
    3: ': s- / blank1+solid#e2ddcc / grille1^'
  }),
  '172,-233': house('#e6d3a8', '#ece2c8', 2, 'shed plants rail', {
    0: '0.29 #ece9e1: a / pair1 / pair1; 0.71: g.art- g.art- / pair2'
  }),
  // Brahm pol Road
  '-496,-678': house('#a89b86', '#8a7d6a', 1, '', { 0: ': w w' }),
  '-475,-669': house('#ece2c8', '#e0d3b1', 3, 'tank', { 3: ': s- d*0.6 o s- / blank4 / pair4' }),
  '-474,-659': house('#ece4d3', '#d4c7a8', 3, '', {
    4: ': o.cloth d*0.6 s- o.cloth d*0.6 s- / sash6+solid / sash6'
  }),
  '-457,-661': house('#ece9e2', '#e0dbd1', 3, '', {
    0: ': s s- d*0.6 s- s- / arcade6+jali#f4f2ec / sash5'
  }),
  '-435,-658': house('#e5ece4', '#b8ab96', 3, '', { 3: ': o.cloth s*1.4- d / sash3 / sash3' }),
  '-426,-656': house('#e8d7d0', '#c8a19c', 3, 'tank', {
    1: ': o.cloth^c o.cloth o.cloth^c o.cloth / arcade4+solid / arcade4',
    4: ': o.cloth^c o.cloth^t- g d*0.6 / arcade4+solid / sash4'
  }),
  '-419,-643': house('#e8dbc0', '#d4c5a5', 3, '', {
    2: ': o.kirana- d s d / sash3! / arcade3+solid'
  }),
  '-430,-634': house('#e4d2b7', '#c8b492', 3, '', {
    1: ': o.kirana- o.sweets*1.8 s- o.kirana^t- / timber3+jali! / sash4'
  }),
  '-418,-636': house('#e0e6da', '#b8b8ab', 2, 'shed', {
    1: ': o.kirana- d o^t- d o.kirana^t- / blank6+rail#d8dcd4'
  }),
  // Chamanpura Road
  '443,-1199': house('#e9d7a8', '#ece0be', 3, 'tank stair', {
    1: ': s o.kirana / arcade2+rail#4a4238 / arcade2',
    4: '0.53: s- o / arcade2 / sash; 0.47: s- o / arcade2 / arcade2'
  }),
  '399,-1175': house('#b3b0aa', '#c4c1ba', 4, 'tank shed', {
    3: '0.03 #b9b4ab: o.cloth / grille1! / grille1 / grille1; 0.07 #e9e9e8: s / slide1! / sash1+solid#e9e9e8 / sash1+solid#e9e9e8; 0.06 #e9e9e8: s / slide1! / blank+solid#e9e9e8 / blank+solid#e9e9e8; 0.84: o.cloth o.cloth o.bags / slide3! / sash4 / sash4+rail#b0a898',
    4: ': o^t s o^t s / grille^ / grille / grille^'
  }),
  // Chandpole Bridge
  '-276,-694': house('#ece7d8', '#d8d0bb', 3, 'tank', { 3: ': a o.food s g / blank4 / sash3' }),
  '-262,-701': house('#ece2c9', '#ece6d5', 3, '', { 3: ': o o o o / triple4 / triple4' }),
  '-272,-685': house('#d8c7a6', '#b8a786', 2, 'shed', {
    3: '0.41: s w*0.5 / arcade2+rail; 0.59: g*1.4 w / sash2+rail'
  }),
  '-248,-698': house('#ecebe9', '#ece9e2', 2, 'stair rail kiosk shed plants', {
    1: ': n n n / pair4 / pair4 / pair4 / pair4',
    3: '0.22 #d8d6d1: d / arcade1+jali; 0.78: s- a*1.4 w / arcade3+jali / arcade3 / arcade3+jali / arcade3'
  }),
  '-254,-667': house('#e6dbc3', '#c8bb9e', 2, 'tank', {
    8: '0.48 #e8dbbc: o.art^t*1.6 a / blank+solid / sash2; 0.52: w o.food*1.6 d*0.6 / sash3'
  }),
  '-250,-679': house('#ece4cb', '#eceae4', 2, 'shed plants rail', {
    1: ': g- / slide1+rail',
    2: ': w n w / pair4+solid#f4f2ea!'
  }),
  '-251,-670': house('#ecdfbe', '#cbc1ac', 2, 'shed', { 2: ': w d*0.5 w / sash3' }),
  // City Palace Road
  '31,-305': house('#ebe2d1', '#ece6da', 5, 'tank', {
    3: ': o.bags^c- o.cloth^c*1.3 o.cloth^c- / slide3+rail#c9ccd0 / slide3 / slide3 / slide3'
  }),
  '31,-301': house('#e5d8b7', '#b5a78f', 3, '', { 3: ': s*1.3 d*0.7 / arcade1+jali / arcade1' }),
  '47,-315': house('#ecdfb2', '#ece5cb', 4, 'stair tanks', {
    0: ': o.bags^t g.art^t*1.9 / slide2!^ / grille2+solid#f3e6b8 / grille2+solid#f3e6b8'
  }),
  '14,-290': house('#e2d5b3', '#a99a83', 3, '', {
    5: ': o.cloth^c g.art g.art- / arcade2+jali / pair3'
  }),
  '17,-274': house('#d9cbab', '#b9ab8e', 2, 'shed plants rail', {
    2: ': o.art^t o.shoes^c o.cloth^c- o.cloth^t / arcade4'
  }),
  '4,-230': house('#d9cdb7', '#eae1cc', 1, 'shed plants rail', {
    6: ': o.food^c o.art w*0.6 o.food^c o.art w*0.6 o.food^c o.art w*0.6',
    10: '0.18 #e8cd8a: w w / pair2; 0.32 #c9ba9d: o.cloth^t o.cloth^t o.cloth^t; 0.5 #c9ba9d: o.cloth^t o.bags^c- o.cloth^t o.bags^c-'
  }),
  '68,-302': house('#ecdcb2', '#ece5cb', 4, 'stair tank', {
    3: '0.32 #ecdfb2: g.art- / slide1^ / slide1 / slide1^; 0.68: o.art*1.7 a / slide2^ / grille2+solid#f3e6b8 / slide2^'
  }),
  '36,-284': house('#ece4d3', '#dccfb7', 4, 'stair tank', {
    0: ': o.art^t o.cloth^t- / grille2^ / grille2+rail#5b5048 / grille2+rail#5b5048',
    1: ': w / grille2 / grille2 / grille2'
  }),
  '47,-250': house('#ece0c3', '#ece5d3', 2, 'tank', { 0: ': s o.cloth^t / blank2' }),
  // Daiji Bridge
  '-299,-545': house('#ececea', '#ece9e2', 6, 'shed plants rail mast tank', {
    1: ': w w / triple3 / triple3 / triple3 / triple3 / triple3',
    3: ': w w / triple3+jali / triple3 / triple3 / triple3 / triple3'
  }),
  // Dhanmandi Road
  '646,-662': house('#dcd9d5', '#b83f4e', 3, '', { 3: ': s^c a / blank! / blank!' }),
  // Dr Zakir Hussain Marg
  '497,-973': house('#e5e5e8', '#88b8d0', 3, 'tank', {
    2: ': o.sweets^t o.sweets^t o.sweets^t o.sweets^t / pair4 / slide^',
    3: ': o.sweets^t o.sweets^t o.sweets^t / triple3 / slide^'
  }),
  // Ganesh Pura
  '410,-1093': house('#9a9a95', '#9a9a95', 4, '', { 1: ': s- s / grille^ / grille / grille^' }),
  '423,-1106': house('#e3ddbc', '#94ae90', 4, 'tank', {
    0: ': o / slide1+jali#c9d2a8 / slide1+jali#c9d2a8 / slide1+jali#c9d2a8',
    1: ': o.food s- s / slide3 / slide3 / slide3',
    3: ': o s o.cloth / slide3+jali#c9d2a8 / slide3 / slide3+jali#c9d2a8'
  }),
  '444,-1110': house('#cfccc0', '#cfccc0', 4, 'rail mast', {
    1: '0.56: o o- o o- / grille4+rail#4a5a6a / sash4 / sash4; 0.44 #d6d6d8: s s s / blank! / slide3 / slide3'
  }),
  // Gangaur Ghat
  '-102,-424': house('#d9c4a9', '#ece1cd', 3, 'shed plants rail', {
    5: '#ece6d9: o.food g.art / grille2 / pair2',
    11: ': n / pair1 / pair1 / pair1',
    13: '0.23 #ecc463: d*0.8 / grille1+rail#23231f / grille1 / pair1; 0.77: g.food*1.4 d*0.6 s- / triple3 / grille3+rail#3a3a3c / triple3'
  }),
  '-73,-431': house('#e9d9b2', '#ece4cd', 3, 'shed plants rail', {
    0: ': g- g- g- g- / pair7 / pair7',
    3: ': s- s- s- s- / triple7 / triple7'
  }),
  '-61,-441': house('#eceae2', '#cfc6ae', 4, 'rail tank', {
    0: ': a o.cloth^t s- / arcade3+jali / triple3 / triple3'
  }),
  '-67,-437': house('#e6d5b9', '#b8a37f', 3, '', { 0: ': g s- / grille2^ / grille2' }),
  '-52,-434': house('#e9c199', '#ecdfca', 3, 'shed plants rail', {
    0: ': g.food*1.2 o.bags^c / pair3 / grille3+solid'
  }),
  '-35,-423': house('#ece1c7', '#c9ad79', 3, 'shed plants rail stair tank', {
    0: '0.44: o.art^t a o.art^t*1.2 / arcade3+jali / grille4+jali / triple4 / triple4; 0.42 #c2d5e2: o.art d*0.7 / pair2+rail#2f5a8a / pair2; 0.14 #e4d2ab: g*0.8 / arcade1+jali / triple1 / triple1'
  }),
  '-33,-421': house('#e9e1ca', '#9a8363', 2, 'shed plants rail', {
    4: '0.47 #dcba99: o / triple2; 0.53: n d*0.6 / grille1 / pair1',
    5: '0.46 #ece9e1: a*1.2 g.food o.cloth^c- / arcade3+jali / pair4+jali / pair4; 0.54: o^c d*0.6 o^c d*0.6 / grille3+rail#6a4a34 / pair4'
  }),
  '-24,-403': house('#ece8de', '#d3c196', 5, 'shed plants rail kiosk', {
    1: ': o.cloth g.cloth- a*1.2 / arcade2+jali / triple3+jali / triple3 / arcade2+jali',
    2: ': w s- n / pair3 / grille3 / grille3 / grille3',
    3: ': n a n / pair3 / grille3 / grille3 / grille3'
  }),
  '-5,-414': house('#ece8df', '#d8c496', 4, 'shed plants rail kiosk', {
    0: ': w s- n / grille3 / triple3 / triple3',
    3: '0.51: o.food^c a*0.8 / arcade2+jali / triple2 / grille2; 0.49: g.food*1.2 a o.cloth^t / arcade2+jali / triple3 / arcade2+jali'
  }),
  '32,-413': house('#d9c7a4', '#ece2c8', 2, 'shed plants rail', {
    2: ': o.jewel^t o.bags^t- d*0.6 / triple3',
    4: ': w w w w / grille7'
  }),
  '11,-385': house('#e9e3d3', '#9c4a41', 3, 'rail', { 1: ': s- / grille1! / grille1' }),
  '29,-394': house('#e8d6a6', '#ece3c7', 4, 'tank', {
    0: ': o.art^t g.art / arcade2+jali / grille2^ / grille2^'
  }),
  '30,-390': house('#ece8dd', '#d9d0ba', 4, 'shed plants rail', {
    3: ': g.jewel*1.4 d*0.7 / triple2 / triple2+jali / arcade2+jali'
  }),
  '22,-382': house('#ece7d8', '#c9bc98', 3, 'shed plants rail', {
    1: '0.6: o.art d*0.7 / pair2 / pair2+jali; 0.4 #e2c998: o.art^t / arcade1+jali / grille1 / triple1'
  }),
  '45,-379': house('#e9dec7', '#c9bda2', 3, 'tank shed', {
    0: ': o.food^t*1.3 g o.food^c o.art^t / grille3+rail#4a5058 / grille3',
    1: ': w d*0.6 / grille2 / grille2',
    3: ': s- w / grille2 / grille2'
  }),
  // Gangaur Ghat Marg
  '-133,-418': house('#ece8dd', '#cdb687', 3, 'shed plants rail', {
    0: ': a a / arcade2+jali / pair2 / pair2',
    3: '#cbd9dc: g.food d*0.7 g.food d*0.7 / pair4+rail#2f4f6a / pair4',
    4: ': g.food*1.3 o.art^t / arcade2+jali / pair2+jali / pair2'
  }),
  '-113,-422': house('#ece8de', '#8a6f4f', 4, 'shed plants rail', {
    5: ': g.sweets^c*1.3 o.bags^t / pair2+solid#e9dfc4 / grille2 / pair2'
  }),
  '-101,-412': house('#ece7dc', '#d0bd95', 4, 'kiosk tank', {
    1: ': o.cloth^t a / arcade2+jali / pair3 / pair3',
    2: ': w n s- / grille3 / grille3 / grille3'
  }),
  '-86,-426': house('#e9d9b2', '#ece4cd', 3, 'shed plants rail', {
    3: ': o.kirana^t- d*0.7 o.art / pair3! / pair3+jali'
  }),
  '-85,-413': house('#e7deca', '#9c7f59', 2, 'shed plants rail', {
    1: ': o.food^t o.art o.food^t o.art / pair6'
  }),
  // Hathi Pol
  '387,-1176': house('#e2d5b6', '#b9ac92', 5, 'shed tank', {
    0: '0.09 #b9b58f: s / strip1 / strip1 / strip1 / strip1; 0.18: o.art o.cloth / slide2! / sash2 / sash2 / sash2; 0.16 #e6c5b2: o.cloth / sash2 / sash2^ / sash2 / sash2^; 0.58: s s o.art s s o.art / grille6 / sash / sash / sash',
    3: ': w w w w / blank / blank / blank / blank'
  }),
  '386,-1175': house('#dedfde', '#cacccd', 4, 'shed', {
    3: ': s s- / slide3 / blank+solid#e6e8ea! / blank+solid#d9dadb'
  }),
  '369,-1151': house('#e2d5b6', '#d9a98d', 2, '', {
    0: ': o.cloth o.cloth / slide3!',
    1: ': s- o.cloth s s- o s- s / grille^',
    3: ': o.cloth s o.art s s / grille^'
  }),
  '359,-1125': house('#ebe8e3', '#d9d6ce', 3, 'shed', {
    0: ': s- s o / grille^ / grille^',
    1: ': s s- s- / pair4 / blank',
    2: ': s w s / triple4 / triple4'
  }),
  '367,-1112': house('#e9e6e0', '#d9d5cb', 3, 'shed', {
    0: ': s- w s- w s- w s- w / grille^ / grille^',
    6: '0.75 #ecebe9: o.cloth o.cloth / pair3+solid#f0efec / blank+rail#6a6a68; 0.25 #ecebe9: s / triple1+solid#f0efec / blank+rail#6a6a68',
    8: ': s s- o / pair3 / pair3',
    9: ': o / triple1+solid#ece9e2 / triple1',
    10: ': s s / blank / arcade2+jali#f0ede6'
  }),
  '415,-1100': house('#d9c7c1', '#b9a9a1', 2, 'stair', {
    1: ': s w w s w w / grille^',
    2: ': o.cloth*1.5 o.cloth*1.4 s o.cloth s s / slide5',
    3: '0.5: o.cloth o.art s / grille^; 0.5: s- w / grille^'
  }),
  // Hathi Pol Road
  '517,-1291': house('#e9dcbe', '#8a5442', 2, '', { 5: ': s*1.4 s*1.1 o.shoes^c*0.8 / sash4^' }),
  '485,-1257': house('#c4c4c4', '#dcdcdc', 3, '', {
    0: ': w w w w / grille6 / grille6',
    3: ': g.cloth*1.2 o.cloth s- / slide2 / slide2'
  }),
  '501,-1282': house('#9a968d', '#858077', 3, 'shed tank', {
    2: ': o^t s^t- o^t s^t- / sash5 / grille4',
    3: ': w d w / grille^ / grille^'
  }),
  '479,-1241': house('#dcdcda', '#e6d3a6', 4, 'stair', {
    0: ': w w w w / blank / blank / blank',
    3: ': s s- s- / jali3 / strip2! / strip2'
  }),
  '467,-1233': house('#e9eaec', '#9a3c49', 2, '', {
    0: ': s / slide1',
    3: ': o^t d / slide2+solid#e9eaec'
  }),
  '537,-1268': house('#d9bd88', '#c4a772', 1, '', {
    1: '0.13 #9ba08e: o.food s; 0.48 #cfab70: s s- s s- w; 0.25 #e1e2e4: s s*1.3; 0.15 #d9d6d1: a a'
  }),
  '521,-1249': house('#cfc9bd', '#b9b3a7', 1, 'shed', { 1: ': o.food s o.food s' }),
  '517,-1243': house('#9ba389', '#818a71', 3, 'shed', {
    1: '0.55 #c4bdb2: s s- / blank! / blank; 0.45: o a / sash2 / blank'
  }),
  '508,-1234': house('#738a60', '#597047', 2, 'stair', {
    0: ': w w w w / sash',
    1: '0.36 #e2e0db: s / glass!; 0.36: o.jewel / grille1!; 0.27 #a89c8a: o.sweets^c / blank'
  }),
  '474,-1187': house('#b3aa96', '#9a9281', 1, 'shed', {
    3: '0.84: o o o s s- s o^t; 0.16: o.kirana'
  }),
  '472,-1183': house('#e0ddc7', '#cfcaae', 4, 'shed', {
    0: ': s w s w / grille^ / grille / grille^',
    1: ': o.art^t / arcade1 / triple1 / blank',
    2: ': s- w s- w / arcade5 / grille^ / grille^'
  }),
  '458,-1156': house('#c4becb', '#d7d3dc', 3, 'stair rail', {
    0: ': o^c o^c o.cloth^c o.cloth^c / slide4+rail#7a7480! / sash5',
    1: ': s^t o.cloth s- s o.kirana o / sash6 / sash6',
    5: ': o.cloth s o.cloth o.cloth s o.cloth / grille^ / grille^'
  }),
  // Jagdish Temple Road
  '172,-565': house('#e5ddc9', '#cfc7b3', 3, 'tank', { 1: ': s- s / sash2! / sash' }),
  '124,-512': house('#e0d3b1', '#9a8d70', 2, '', { 5: ': o.cloth^t o.food / blank2' }),
  '173,-571': house('#e9e3d3', '#d9d1bd', 4, 'shed tank', {
    1: ': s o.sweets*1.2 / grille2+solid#e4dfd2! / sash2 / sash2'
  }),
  '126,-506': house('#d9d1bf', '#9a917d', 3, 'shed', { 3: ': d*0.6 / arcade1 / blank1' }),
  '118,-493': house('#e9e5db', '#b5aa8f', 2, '', { 3: ': a a a / triple3' }),
  '97,-470': house('#e9dfd9', '#ece7e4', 2, '', { 2: ': s^t o.jewel*1.4 / jali3' }),
  '110,-478': house('#e9d3cd', '#ece6e2', 2, '', {
    3: '0.49 #ece5e0: a*1.2 / jali1; 0.51: s- / jali1'
  }),
  '117,-487': house('#dccfaa', '#8a8374', 2, 'shed', { 2: ': s- o.kirana^t o.kirana^t / blank3' }),
  '103,-461': house('#ece5cf', '#dcd1b0', 4, 'tank stair', {
    3: ': o.kirana*1.4 / grille1+rail#3f3a36 / blank1+jali / grille1'
  }),
  '95,-448': house('#bdb299', '#857c69', 3, 'shed', {
    0: ': o.food w*0.7 / arcade2 / grille2',
    3: ': o.kirana o*1.4 s- / arcade3+jali / arcade4'
  }),
  '105,-451': house('#eadcaf', '#ece5cb', 4, 'tank', {
    5: ': a o.kirana^t a o.kirana^t a o.kirana^t / arcade6+jali / blank6^ / grille6'
  }),
  '85,-445': house('#e6e3d9', '#eceae4', 1, '', { 2: ': w o.sweets^c- w' }),
  '126,-482': house('#e6e3da', '#c4bdac', 3, 'tank', {
    0: ': o.cloth^t- s*1.4 / grille2 / grille2',
    1: ': o^t- s- / grille2 / grille2',
    2: ': s- d*0.6 s- d*0.6 / grille4 / grille4'
  }),
  '151,-504': house('#eceae3', '#eceae6', 3, 'tanks stair', {
    0: ': o.jewel^t o.art a*0.6 o.kirana- / grille4 / blank4^'
  }),
  '130,-474': house('#ebe5d6', '#ece8dc', 3, 'rail', {
    1: ': d*1.2 o.art d*0.8 / blank3! / grille3',
    3: ': s- o.kirana^t- d*0.6 / grille3 / grille3'
  }),
  '88,-424': house('#e9e6e0', '#eceae4', 1, 'rail', { 10: ': s^t- o^t*1.5' }),
  '89,-432': house('#e6e3d9', '#eceae4', 1, '', { 3: ': o.sweets^c o.sweets^c o.sweets^c' }),
  '71,-415': house('#b9af9a', '#8f8775', 3, 'shed', {
    2: ': o.cloth^t s^t o.sweets^t s / arcade4+rail#5f3f2e / grille4'
  }),
  '71,-400': house('#ecdfb3', '#ece5cb', 4, 'stair tanks', {
    3: ': s*0.9- a^t*1.1 o.sweets^c a*1.4 a*0.9 / triple5 / triple5+jali / grille5'
  }),
  '127,-456': house('#e9e3d1', '#ece8d9', 4, 'stair', {
    1: ': s d*0.7 s^t / blank2^ / blank2 / blank2'
  }),
  '124,-443': house('#ecdba6', '#e09855', 4, 'stair tank', {
    1: ': o^t*1.4 s^t- o^t*1.4 s^t- / pair3 / blank4 / blank4'
  }),
  '122,-432': house('#e1e2ea', '#e9e9ec', 2, 'tank', { 1: ': o.jewel^t d*0.7 / timber2+jali' }),
  '105,-397': house('#cfccc7', '#e9e7e3', 3, 'tanks stair', {
    5: '0.55 #e8e6e1: o.cloth^c o.jewel^t o.bags^t / grille3+jali#f0eeea / grille3; 0.45 #ececea: g.jewel^t s^t / blank2 / grille2',
    6: ': g.cloth w*0.4 g.cloth- w*0.4 s- g.cloth w*0.4 g.cloth- w*0.4 s- / strip8 / strip8 / strip8',
    7: ': o.jewel s- o.food a o.jewel s- o.art d*0.6 / grille7+solid#e2e0da / slide7 / slide7'
  }),
  '101,-389': house('#e6d9af', '#b9ac8c', 2, '', { 2: ': g.food*1.2 s^t d*0.8 / arcade2+jali' }),
  '115,-400': house('#cfccc7', '#e9e7e3', 4, 'tanks stair', {
    1: ': g.cloth*1.3 o.cloth*1.3 o.cloth w*0.5 / strip2+solid#e2e0da / grille3+solid#e2e0da / grille3+solid#e2e0da'
  }),
  '97,-380': house('#e3e1db', '#eceae5', 4, 'tank stair', {
    1: ': g.bags^t o.cloth*0.8 / strip2 / grille2+jali#f0eee8 / pair2'
  }),
  '-29,-198': house('#e6ceaf', '#ecdfcc', 3, '', {
    1: '#eadcb9: o.art^c o.art^c o.art^c o.art^c / triple4 / grille4',
    3: ': o.art^t o.art^t o.art^t o.art^t / arcade4+jali / triple7'
  }),
  '11,-200': house('#e2d6bb', '#b09e77', 2, 'tank', {
    4: ': o.food^t o.food^t o.food^t o.food^t o.food^t o.food^t / grille10 / grille10 / grille10',
    5: '#ece3cf: g*1.5 g*0.8- s- g*1.5 g*0.8- s- / triple6^'
  }),
  // Lake Pichola Road
  '-401,-653': house('#ece5d3', '#e4dcc6', 2, '', {
    1: '#eceae4: d*0.6 w d*0.6 w / grille+solid / grille',
    5: '#ece5d4: s- o.food- / slide2+solid!',
    6: '0.36: s s- / arcade2+solid#f0e8d2; 0.64 #eceae4: o.food g.jewel o.food g.jewel / sash4+solid / sash4',
    7: ': o.food s s- o.food s s- / arcade7+solid#f0e8d2'
  }),
  '-382,-665': house('#d8cfba', '#b8ab93', 1, 'shed', {
    0: '#ece5d4: s- w s- w / grille^',
    2: ': w',
    3: ': w w w w w w w',
    7: '0.52 #e4ddcc: o^t g.jewel o^t g.jewel; 0.48 #e8e3d6: s s s s / slide3'
  }),
  '-383,-658': house('#ece2ce', '#e2d6bd', 3, 'stair', {
    0: ': w / blank / blank',
    3: ': o o.kirana^t / blank / grille2'
  }),
  '-381,-636': house('#ece6d8', '#e0d8c5', 2, '', {
    2: '0.76: s*2 d*0.6 / slide2+rail#6a3a22 / sash2; 0.24: o.food / arcade1+jali / arcade1',
    7: '#ecbf48: o.food o / blank'
  }),
  '-376,-647': house('#ece3d1', '#e4d8c1', 2, 'tank', {
    0: '0.79 #ece2ce: a a a / arcade3+jali; 0.21 #ece2ce: o.food^t / blank',
    1: ': w w w / arcade3+jali / grille3'
  }),
  '-365,-659': house('#e2d6bd', '#b0a388', 1, '', { 1: ': a*1.4' }),
  '-357,-656': house('#e6dec8', '#c8bea3', 2, 'tank', {
    1: ': g.jewel*1.4 s- d*0.6 o.food s- / blank'
  }),
  '-387,-606': house('#ecd8c8', '#ece0d4', 2, 'tank', { 2: ': w d*0.6 o.kirana s- / grille^' }),
  '-384,-598': house('#ece9e2', '#eadcd1', 3, '', { 4: ': d*0.6 s- w*1.2 / arcade2+jali / jali2' }),
  '-381,-577': house('#ecd6c2', '#ecdfd1', 3, 'tank stair', {
    2: ': s- o.sweets d*0.6 n o*1.3 / sash4 / sash4'
  }),
  '-373,-563': house('#ece8e0', '#d8d0c4', 2, '', { 4: ': s^t*1.5 d / grille3' }),
  '-375,-557': house('#eab399', '#d99b81', 3, '', { 2: ': o.art^t*1.3 d / sash2+solid / grille^' }),
  '-360,-564': house('#ecdbc1', '#ece2d0', 3, 'tank', {
    0: ': d*0.6 d*0.7 s*1.4 / sash3 / grille^'
  }),
  '-330,-543': house('#ecdcc3', '#ece4d4', 3, 'tanks', {
    1: ': d d d d / sash6 / sash6',
    3: '#ece1c8: s- o.cloth d*0.6 / sash3 / sash3'
  }),
  '-356,-535': house('#ece0c7', '#e6d7b9', 3, 'tank', {
    4: ': o.kirana d*0.6 / grille2^ / grille2^'
  }),
  '-354,-523': house('#d2b79e', '#9a775c', 3, '', {
    3: ': o.cloth d*0.6 o.cloth d*0.6 / blank4 / blank5'
  }),
  '-370,-504': house('#e6d3a6', '#ece0c4', 3, 'shed plants rail tank', {
    3: ': o d*0.6 s- o d*0.6 s- / sash6 / sash6'
  }),
  '-371,-495': house('#d9ba88', '#e8d3ac', 3, 'tank stair', {
    1: ': n d*0.6 n s- / sash4 / sash4',
    2: ': o.art^t*1.6 o^t d*0.6 / sash4 / sash4'
  }),
  '-333,-506': house('#e9c171', '#ecdcaf', 4, 'shed plants rail', {
    1: ': g^c w / triple2+jali#f3e6c0 / triple2 / triple2+jali#f3e6c0',
    2: '0.71: o.art^c a o.art^c a / pair6+jali#f3e6c0 / pair6 / pair6+jali#f3e6c0; 0.29: w w / triple2 / triple2 / triple2'
  }),
  '-318,-530': house('#eceae6', '#ece1d0', 6, 'shed plants rail tank', {
    1: ': w w w / triple4 / triple4 / triple4 / triple4 / triple4',
    3: ': w w w / pair4 / pair4 / pair4 / pair4 / pair4'
  }),
  '-366,-462': house('#ece4d1', '#b07561', 5, 'stair tanks', {
    2: ': w w w / slide4 / slide4 / slide4 / slide4',
    3: ': a a a a a a a / slide12+rail#3a3c40 / slide12 / slide12+rail#3a3c40 / slide12'
  }),
  '-315,-514': house('#ececea', '#e4e2dd', 5, 'tank', {
    3: ': o.food d*0.6 s- / grille3+rail / grille3 / grille3+rail / grille3'
  }),
  '-379,-441': house('#ece9e2', '#e2dacc', 1, 'shed plants rail tank', {
    4: '0.78: a a a a; 0.22 #ece4c9: n / slide2+rail / slide2 / slide2 / slide2!',
    7: '#ece4c9: w w / slide3 / slide3 / slide3 / slide3'
  }),
  '-345,-462': house('#e8ddc4', '#ece4ce', 2, 'kiosk dome', {
    0: ': o s- o.cloth / grille4',
    2: ': n a*2 n / arcade3+jali'
  }),
  '-361,-442': house('#ecc48b', '#ece6dc', 3, '', {
    1: ': w w / triple3 / triple3',
    2: ': s*1.5 o.kirana*0.5- d o.kirana*0.6- / triple3 / triple3'
  }),
  '-372,-434': house('#eceae5', '#d8d3c7', 5, 'tank', {
    2: ': w s- g / slide3 / slide3 / slide3 / slide3'
  }),
  '-367,-429': house('#e8e3d9', '#cfc7b8', 4, '', {
    2: ': g.art*1.4 d / jali2+rail#6a3a2a / slide2 / slide2'
  }),
  '-373,-429': house('#e8cab9', '#ecd8cb', 3, 'stair', {
    2: ': o.cloth o.cloth o.cloth / blank! / sash3',
    3: ': w w d*0.6 w w d*0.6 w w d*0.6 / blank / sash9'
  }),
  '-358,-401': house('#eae7de', '#d2cdc1', 3, 'tank stair', {
    3: '#b9b3a9: w d*0.6 w / sash3 / sash3 / sash3',
    4: ': s- g*1.5 s- / slide3+rail#5a7a72 / sash3+solid'
  }),
  '-343,-417': house('#eceae7', '#ece9e2', 5, 'kiosk dome', {
    0: ': w w / pair3 / pair3 / pair3 / pair3',
    1: ': w w / pair2 / pair2 / pair2 / pair2!',
    3: ': n a / pair2^ / pair2 / pair2 / pair2^'
  }),
  '-368,-387': house('#eceae6', '#e0ddd4', 4, 'tanks shed plants rail', {
    6: ': w s- s- a / sash3+solid / triple4 / sash4',
    7: ': w w w w w / triple8 / triple8 / triple8'
  }),
  '-343,-413': house('#ecc87d', '#ecd9aa', 4, 'tank', {
    3: ': a / arcade1+jali / triple2 / triple2'
  }),
  '-331,-416': house('#ecd297', '#ecdfbf', 4, 'shed plants rail tanks', {
    0: ': n a n n a n / triple9 / triple9 / triple9',
    1: ': w w w w / triple6 / triple6 / triple6',
    2: ': w w w w w / pair9^ / pair9 / pair9^',
    3: ': w w w w / triple6 / triple6 / triple6'
  }),
  '-343,-408': house('#ecebe9', '#e9ebec', 2, 'shed plants rail', {
    1: ': n^c d^c / arcade2+jali#f4f1ea',
    3: ': w w w w w w / arcade10+jali'
  }),
  '-353,-369': house('#eceae5', '#ece9e2', 4, 'shed plants rail kiosk', {
    1: ': w w w / slide5 / arcade5+jali / triple5',
    2: ': w w / slide2 / arcade2+jali / pair2'
  }),
  '-342,-359': house('#ece8df', '#e2dac7', 4, 'tanks', {
    3: ': d*0.6 w w / jali2 / sash3+solid / sash3+solid'
  }),
  '-333,-373': house('#9a725a', '#5a3a37', 2, '', {
    0: '0.62: a w / arcade2; 0.38 #ece9e0: a / slide1',
    2: ': w w / arcade3'
  }),
  '-340,-349': house('#ecc871', '#ecdeb9', 5, 'shed plants rail kiosk', {
    3: ': o^t s a / arcade4+jali#faf4e6 / triple4 / triple4 / triple4'
  }),
  '-330,-360': house('#eccd83', '#ece4cc', 4, 'shed plants rail tank', {
    0: ': d n o a o.food / blank4^ / pair4 / pair4',
    2: ': w w w / pair5 / pair5 / pair5'
  }),
  '-346,-337': house('#ece3d4', '#dcd1be', 3, 'tank', {
    2: ': o.cloth s- d*0.6 o.art / sash3 / sash3'
  }),
  '-329,-353': house('#ecc670', '#ecdeb9', 3, 'kiosk', {
    0: ': o.food o.food / triple3 / triple3',
    2: ': w w / triple3+jali / triple3'
  }),
  '-345,-328': house('#ece1cf', '#e2d5bd', 3, '', {
    2: ': a*1.2 o.cloth o.bags*1.2 g.jewel o.cloth*0.7 / sash4+jali#f2ebdc / sash4'
  }),
  '-327,-340': house('#e9decc', '#d8cbb3', 3, '', { 0: ': w w w w / jali4 / jali4' }),
  '-356,-306': house('#e4dccb', '#c8beaa', 3, 'stair tank', {
    4: ': o.kirana*1.4 g s- o.cloth*1.2 / blank / sash4',
    5: ': o.cloth*1.3 o.art o.cloth*1.3 o.art / blank / sash6'
  }),
  // Lal Ghat
  '-65,-404': house('#e0e6e3', '#93a9a5', 2, 'shed plants rail', {
    1: ': d*0.8 g.food*1.3 s- / triple3',
    2: ': w d*0.6 w d*0.6 w d*0.6 / grille6'
  }),
  '-40,-410': house('#e8ceac', '#ece2cd', 3, 'shed plants rail', {
    4: ': g.food*1.4 o.art^t / triple3 / triple3+jali',
    6: ': o^t- o^t- / pair2 / pair2'
  }),
  '-60,-382': house('#eceae6', '#b9b6b0', 2, 'rail', {
    3: ': g.jewel d*0.6 g.jewel d*0.6 / pair4'
  }),
  '-87,-352': house('#ecebe5', '#7496a8', 3, 'shed plants rail', {
    3: ': g.food d*0.6 g.food d*0.6 / pair4+rail#2f5a7a / pair4'
  }),
  '-57,-376': house('#d2e1e4', '#eaecea', 3, 'shed plants rail', {
    5: ': o.art^t o.bags^t- o.art^t o.bags^t- / triple4+jali / triple4'
  }),
  '-77,-342': house('#ead7ac', '#ece4cc', 4, 'shed plants rail kiosk', {
    1: '#ece4d0: n / arcade1+jali / triple1 / triple1',
    3: '0.71: g.food a / pair2+jali / arcade2+jali / pair2; 0.29 #ece4d0: a / arcade1+jali / pair1 / pair1'
  }),
  '-65,-335': house('#e4e2dc', '#8a7d63', 2, 'shed', { 3: ': g.cloth o.cloth^t- / grille2^' }),
  '-78,-323': house('#e9dcc0', '#8a6242', 3, 'tank', {
    2: '#e7ecdf: g d*0.6 / grille1+rail#3f6a4a / grille1',
    5: ': w n w n / grille4 / grille4'
  }),
  '-45,-333': house('#e2d3b1', '#ece2c8', 2, 'shed plants rail', {
    0: '#e9d6af: g.food d*0.6 / pair2 / pair2',
    2: ': o.kirana^t- w o.kirana^t- w / triple6',
    3: '0.24 #ece9e1: o^t d*0.6 / arcade1+jali / grille2; 0.4 #ece9e0: a w*0.8 / arcade2+jali / pair2 / pair2; 0.24: g.food s- / triple2; 0.12 #e9d6af: n / grille1 / grille1'
  }),
  '-68,-320': house('#e9dcc0', '#8a6242', 3, '', { 2: ': o.art^t d*0.6 / grille2 / triple2' }),
  '-60,-313': house('#ece1c7', '#b98d50', 4, 'shed plants rail kiosk', {
    0: ': o.art^t a*1.2 g.food o.cloth^c- / arcade4+jali / triple5+jali / triple5',
    2: ': n s- n / pair3 / pair3 / pair3'
  }),
  '-68,-292': house('#ece9e1', '#c9b688', 4, 'shed plants rail kiosk tanks', {
    2: ': o.cloth^c o.jewel a*1.2 n g.food s- o.bags^t- a / arcade6+jali / triple8+jali / triple8'
  }),
  '-52,-312': house('#e7e9e5', '#93a9a5', 4, 'shed plants rail stair', {
    1: ': g.food*1.3 d*0.7 o.cloth^t s- / grille4+rail#2f4f5a / pair4 / pair4'
  }),
  '-78,-277': house('#ece6d5', '#b5915d', 3, 'kiosk shed plants rail', {
    2: '0.47: a n / arcade2+jali / pair2; 0.53 #ecdbb5: o.art^t a / triple2+jali / arcade2+jali / triple2',
    3: ': n w n w / pair5 / pair5'
  }),
  '-59,-301': house('#c1d7de', '#e9ecea', 4, 'shed plants rail', {
    3: ': a g.food*1.2 o.cloth^c- n / triple4+jali / triple4 / triple4'
  }),
  '-38,-308': house('#ece6d8', '#c4aa75', 4, 'shed plants rail tank', {
    1: ': o.art^t a g.cloth- s- n / arcade4+jali / pair5+jali / pair5'
  }),
  '-3,-310': house('#e9dec7', '#c2ad7d', 2, 'shed', {
    0: ': w w w w / grille6',
    1: ': o.cloth^c g / grille2+rail#4a4a4e'
  }),
  '-54,-242': house('#ecdebd', '#b98d50', 4, 'shed plants rail tanks', {
    0: ': g.food*1.3 a*1.2 o.art^t n d*0.7 s- / pair6+jali / arcade5+jali / pair6'
  }),
  '20,-317': house('#e9cc8d', '#ece0bb', 3, 'tank', {
    1: ': o- w o- w / triple4 / triple4',
    2: ': o.bags^t- o.cloth^t- s / pair3 / arcade2+jali'
  }),
  // Lanes
  '-431,-1125': house('#e6d3c9', '#8a4742', 1, '', { 1: ': a n a w*0.4' }),
  '-418,-1125': house('#eceae6', '#e0ddd6', 2, '', { 0: ': a n n / sash3+solid' }),
  '-437,-1102': house('#ece9e4', '#9f8eb8', 2, 'kiosk dome', { 2: ': n a n / arcade3+jali' }),
  '-385,-1134': house('#e4e1d7', '#8a6f63', 2, '', { 1: ': d*0.7 s- s / sash3' }),
  '-376,-1134': house('#ececea', '#d5d6d8', 2, '', { 1: ': g- d s- / slide2+solid' }),
  '-395,-1114': house('#eceae7', '#b84e4e', 2, 'shed', { 1: ': w d / sash2^' }),
  '-361,-1139': house('#ece9e2', '#b08168', 3, 'shed', {
    1: ': o.art d*0.6 s- / arcade3+solid / sash3'
  }),
  '-339,-1151': house('#ececea', '#499a7d', 3, 'shed', {
    1: ': a o.kirana- / arcade2+rail / arcade2'
  }),
  '-283,-1179': house('#ececea', '#d0cdc6', 4, '', { 3: ': s s / sash2^ / sash2 / sash2^' }),
  '-254,-1205': house('#eceae9', '#e0ddd6', 2, '', { 3: ': d*0.6 s- / triple2^' }),
  '-249,-1206': house('#eceae4', '#e8c856', 3, '', { 5: ': o.kirana s- d*0.6 / sash3 / sash3' }),
  '-293,-1153': house('#ececea', '#c8c5be', 2, '', { 1: ': s- d*0.6 / sash2' }),
  '-215,-1224': house('#ecebe9', '#d8d8d5', 3, '', {
    2: ': n n / triple3 / triple3',
    3: ': s- n d / pair3+solid / pair3'
  }),
  '-245,-1191': house('#eceaea', '#6a4240', 2, 'shed', {
    0: ': n w / grille2',
    1: ': s- d / arcade2+rail'
  }),
  '-277,-1159': house('#b0aba4', '#8a857e', 3, '', { 1: ': o^t- w a / grille3 / grille3' }),
  '-214,-1204': house('#a2ccc9', '#8496b8', 1, 'shed', { 1: ': s s-' }),
  '-145,-1218': house('#ecebe8', '#d8d6d1', 2, 'shed plants rail', {
    0: ': s s s g / arcade4+jali'
  }),
  '-271,-1073': house('#eceae9', '#d8a498', 2, '', {
    2: ': w n w / sash4^',
    3: ': n s- a / arcade3+jali#f8f6f2'
  }),
  '-271,-1055': house('#eceae6', '#ece9e2', 2, 'shed plants rail', { 1: ': a w a / triple4' }),
  '-257,-1047': house('#b8b3ab', '#98938c', 3, '', {
    0: ': w d*0.6 w n / grille4 / grille4',
    1: ': w s- w / grille3+solid / grille3'
  }),
  '-205,-1081': house('#ece4c4', '#ece9e2', 3, 'kiosk', {
    0: ': a a a a / arcade4+jali / arcade4+jali',
    1: ': w n w n w n / pair9 / pair9'
  }),
  '-243,-1053': house('#eceae6', '#ece9e2', 3, 'shed plants rail tank', {
    0: ': w d*0.6 w n w d*0.6 w n w d*0.6 w n / triple16 / triple16',
    2: ': n w a w n n w a w n / triple16 / arcade12+jali'
  }),
  '-194,-1074': house('#c4bfb7', '#e0ddd6', 4, 'kiosk shed plants rail', {
    10: '#ecebe8: a n a n / arcade4+jali / arcade4 / arcade4+jali / arcade4',
    13: ': w a w / slide3 / slide3 / slide3'
  }),
  '-215,-1057': house('#e8e6e1', '#b8b5ac', 1, 'shed plants rail', { 1: ': a' }),
  '-322,-682': house('#eadec0', '#d0c19f', 3, 'tank', { 3: ': s- / sash1 / sash1' }),
  '-337,-664': house('#e6dac3', '#c8bb9e', 1, '', { 1: ': h s- s*1.3 a', 2: ': w a' }),
  '-317,-681': house('#e4c9b5', '#b8a089', 1, '', { 3: ': d w*1.4 d' }),
  '-291,-694': house('#eae2cd', '#d0c4a9', 3, 'tank shed', {
    0: ': w d*0.6 / triple2 / triple2',
    3: ': o.kirana- s*1.2 s*1.2 o.bags*1.4 o.art- / slide4 / blank5'
  }),
  '-294,-678': house('#e8dbb7', '#b88469', 3, '', { 1: ': d o.kirana*1.8 / blank3 / blank3' }),
  '-301,-668': house('#e6e3da', '#c8c1b4', 3, '', { 1: ': o.bags o.bags / slide2 / slide2' }),
  '-303,-560': house('#ececea', '#ece9e2', 6, 'kiosk tanks', {
    0: ': w w w w w w w w w w w / pair18 / pair18 / pair18 / pair18 / pair18',
    3: ': w w w w w w w / triple12 / triple12 / triple12 / triple12 / triple12',
    4: ': w w w w w w w w w w w / pair19 / pair19 / pair19 / pair19 / pair19'
  }),
  '-310,-528': house('#eceae6', '#ece9e2', 5, 'dome shed plants rail', {
    2: ': w w w w / pair7 / grille7 / arcade7! / arcade7'
  }),
  '-413,-337': house('#eceae5', '#ece9e2', 6, 'kiosk dome shed plants rail', {
    5: ': n a*1.6 n n / arcade6+jali / triple8 / arcade6+jali / triple8 / arcade8',
    10: ': a a a a a a / arcade6+jali / pair9 / pair9 / pair9 / pair9',
    11: ': n n n n n n n n n n n / triple20 / triple20 / triple20 / triple20 / triple20'
  }),
  '-383,-317': house('#e6e0d4', '#c8c1b4', 3, 'rail tank', {
    3: ': o.food*1.2 g*1.3 s- / blank3+rail#f0f0ee / arcade3+rail#f0f0ee'
  }),
  '-378,-307': house('#ece6db', '#d8cebb', 3, 'shed plants rail', {
    3: ': o.art s- o.shoes*1.3 s- d*0.6 w*1.4 o.cloth / arcade7+solid#e6de3a! / jali6'
  }),
  '-391,-283': house('#ece9e1', '#dcd5c8', 1, '', {
    1: ': o.art d g.food / triple3+solid / triple3',
    2: '0.66 #b8ab96: w w; 0.34: d / sash1 / sash1'
  }),
  '-366,-286': house('#b8a086', '#8a7860', 1, '', {
    0: ': w w w w / plain',
    1: ': w w / plain',
    5: '#b8b1a4: w n'
  }),
  '-391,-254': house('#eceae7', '#a8a8a8', 2, 'kiosk', {
    2: ': n n a*1.4 n d n / triple9+jali#a8aaac',
    3: ': d n n / pair4'
  }),
  '-367,-242': house('#e6decd', '#b8b1a7', 2, 'kiosk', { 3: ': n d*0.6 / pair3' }),
  '345,-925': house('#e2dacc', '#b99282', 4, 'tank', {
    1: ': s s s s / slide3+rail#3a3a3c / slide^ / slide^'
  }),
  '345,-916': house('#e0d4c3', '#b99282', 4, 'tank', {
    1: ': o.cloth s o.cloth^c s / grille3+rail#3a3a3c / sash / sash'
  }),
  '325,-898': house('#d9cfba', '#6a4f47', 3, '', {
    4: ': s*1.4 a*0.7 s*1.4 a*0.7 / sash4 / grille^'
  }),
  '-319,-255': house('#eceae4', '#ece9e2', 3, 'kiosk', {
    1: ': w w w w w / triple8 / triple8',
    2: ': n a n n a n n a n / pair17 / pair17',
    4: ': w w w w w w w w w w w / triple19 / triple19',
    7: ': a / pair2 / pair2'
  }),
  '332,-909': house('#e3e0da', '#c9c3b9', 4, 'tanks', {
    0: '0.57 #e6e3de: s- / blue1+jali / sash / sash; 0.43 #b9b19f: s / blank / grille^ / grille^',
    5: ': s s- w a w s / grille5 / grille5 / grille5'
  }),
  '326,-885': house('#e3e3e4', '#b97c69', 4, 'tank', {
    2: ': d*0.7 s*1.3 d*0.7 s*1.3 / sash4 / grille^ / grille^'
  }),
  '326,-869': house('#d9dadc', '#b9babc', 3, '', {
    9: '0.5: s*1.4 / blue1 / grille^ / grille^; 0.5 #c9c5bc: a / blank+solid#b9b3a6 / grille^'
  }),
  '342,-878': house('#e3d5c9', '#e3d5c9', 4, 'tank', {
    0: '0.23 #e6d3c6: s / sash1 / grille+rail#4c4a48 / grille+rail#4c4a48; 0.26 #e6d3c6: s / sash1 / sash / sash; 0.23 #d9c7a4: s^t / arcade1 / sash / sash; 0.28 #e0ae96: s s / sash2! / sash2 / sash2'
  }),
  '343,-870': house('#cdc1ac', '#b0a48e', 4, 'tank', {
    0: ': s o.cloth^t s / sash3 / grille^ / grille^'
  }),
  '335,-851': house('#d3d2cd', '#b9b6ae', 3, 'shed', {
    2: ': s*1.4 w*0.4 s*1.4 w*0.4 s*1.4 w*0.4 / jali4+rail#4a4a4c / blank'
  }),
  '328,-845': house('#d9d5cb', '#b9b3a7', 4, '', {
    2: ': s s- / slide2 / grille^ / grille^',
    3: ': s w / grille2 / grille2 / grille2'
  }),
  '345,-857': house('#d9d5cc', '#d9d5cc', 4, 'tank', {
    0: '0.37 #e9d68c: d*0.5 h / arcade2+jali#f0e2b0 / sash / sash; 0.31 #d3d1cd: s / arcade1+jali / grille^ / grille^; 0.31 #dedcd9: s / shut1+rail#c9c9cc / slide^ / slide^'
  }),
  '330,-837': house('#e6e3dc', '#d2cdc3', 3, 'tank', { 2: ': s*1.2 w*0.8 / blank / sash' }),
  '348,-851': house('#e0dfdb', '#ecebe9', 3, 'kiosk', {
    0: ': w a*1.2 / arcade2+jali / arcade2+jali',
    3: ': w w / grille^ / grille^'
  }),
  '351,-831': house('#e6d9b7', '#b97c69', 4, 'tank', {
    0: '0.24 #c9b7aa: s / grille1 / grille1 / grille1; 0.47 #e9ddbc: s s*1.2 / sash2+jali#e6d0a4 / sash / sash; 0.29 #d9d6d1: o^t s- / grille^ / grille+rail#4c4a48 / grille+rail#4c4a48'
  }),
  '354,-822': house('#d3c29e', '#bfac85', 4, '', {
    0: ': w w*0.6 w w*0.6 / blank / grille^ / grille^',
    3: ': s^c s- / grille^ / grille / grille^'
  }),
  '342,-805': house('#e9dcd6', '#cdbbb3', 3, 'tank', {
    2: '0.35: s s / sash2 / sash2; 0.65: s s- / sash4 / jali3',
    5: ': w s / sash / sash'
  }),
  '358,-816': house('#e9cec7', '#d9b7ac', 4, 'tank', { 2: ': s^c / sash1 / jali1 / jali1' }),
  '364,-806': house('#e6e3e1', '#c9bcb4', 3, 'tank', {
    0: ': s s / arcade2+jali / grille^',
    1: ': s- s w / arcade2+jali / grille^'
  }),
  '378,-775': house('#dbd6cd', '#dbd6cd', 4, 'tanks', {
    1: '0.38 #e3e0d8: g.cloth g.cloth- / slide / slide^ / slide^; 0.31 #d9c6a1: o.cloth o.cloth / grille+rail#4c4a48 / grille^ / grille^; 0.31 #ced2d0: o.shoes o.shoes- / shut / grille^ / grille^'
  }),
  '363,-718': house('#d8d3c9', '#d8d3c9', 4, 'tanks stair', {
    0: '0.25 #d6c7a5: o.cloth^t / grille+rail#4c4a48 / grille^ / grille^; 0.3 #e4e2df: g.cloth / slide / slide^ / slide^; 0.25 #cbbeaa: o / pair1 / grille^ / grille^; 0.2 #dcdad5: o.shoes / shut / slide^ / slide^'
  }),
  '366,-694': house('#d9cfbc', '#d9cfbc', 4, 'tank', {
    0: ': o.sweets^t o.sweets^t o.sweets^t / grille^ / grille / grille^',
    3: ': s- o.cloth s / grille^ / grille+rail#4c4a48 / grille+rail#4c4a48'
  }),
  '-47,-228': house('#ece8df', '#819ca8', 4, 'shed plants rail', {
    1: ': n s- n / grille3 / grille3 / grille3',
    6: '0.12: a / pair1+rail#4a6a7a / grille1 / pair1; 0.88: w w w w / grille7 / grille7 / grille7'
  }),
  // Mochiwada
  '407,-606': house('#d3c8b6', '#d3c8b6', 2, 'tank', {
    3: ': w*0.7 o.cloth^c s / slide3+solid#d9ccb6'
  }),
  '415,-607': house('#e9e5e0', '#e9e5e0', 2, '', { 3: ': g.cloth / slide1' }),
  '419,-607': house('#dcb599', '#e9cdb7', 3, 'tank', {
    5: ': o.cloth^c*1.2 / sash1^ / blank+solid'
  }),
  '430,-602': house('#e4e2dd', '#eceae5', 2, '', { 3: ': g.jewel*1.4 a*0.8 / grille2' }),
  '473,-618': house('#d9cdbd', '#ece5da', 3, 'tank', { 3: ': s g^c / pair2! / slide2' }),
  '457,-590': house('#d6d3ce', '#e6e3de', 2, '', {
    1: '0.64: s^t- d*0.8 s^t- d*0.8 / arcade4+solid#d9d4cc; 0.36 #d9d4cc: o.cloth o.cloth / arcade2+solid#d9d4cc'
  }),
  '470,-594': house('#d6d3ce', '#e6e3de', 2, 'tank', {
    1: ': o.cloth o.jewel s^t- / arcade3+solid#d9d4cc'
  }),
  '482,-595': house('#cfccc7', '#e0ddd8', 3, 'tank', { 2: ': o.cloth^t o.jewel / sash3! / sash3' }),
  '482,-603': house('#cfccc7', '#e0ddd8', 3, '', {
    1: ': o.cloth^t g.jewel o.cloth^t g.jewel / sash7 / sash7'
  }),
  '509,-625': house('#b9b3a9', '#a6a097', 3, 'shed', {
    3: ': o.shoes^t s*0.7- / blank+rail#5a4a42! / grille2'
  }),
  '496,-612': house('#d6d4d1', '#e6e4e1', 3, 'tank', {
    3: ': o.cloth^c o.cloth^c o.cloth^t*1.3 / shut3+rail#4a4644 / slide3+rail#5a5654'
  }),
  '493,-604': house('#d3d1d0', '#e3e1df', 3, 'stair', {
    1: ': d*0.6 s- o.cloth*1.2 / sash3 / grille2'
  }),
  '506,-611': house('#e2ddbf', '#b9b592', 4, 'tank', {
    1: ': o.shoes o.cloth o.cloth*1.2 / arcade2+solid#e2dcb8 / sash2+rail#7a7a74 / sash2+rail#7a7a74'
  }),
  '508,-593': house('#89bfa3', '#649a81', 3, 'tank', {
    3: ': o.shoes^c s o.shoes^c s / blank+solid#8ac9a8 / grille4'
  }),
  '518,-609': house('#9a726b', '#b59188', 3, 'tank', {
    1: ': o.shoes^t o.shoes / sash2+solid#9a6a62 / grille^'
  }),
  '524,-611': house('#d9ad66', '#9c5745', 3, 'tank', {
    1: ': o.shoes^t o.shoes / sash2+rail#3f7a4a / sash2',
    2: ': w w / blank / blank'
  }),
  '536,-628': house('#d2c8c0', '#9c7257', 3, 'tank', {
    3: '0.57: w*0.5 a*1.2 w*0.5 / blank! / jali2; 0.43 #e6c470: o.shoes o.shoes / sash2+rail#6a3a2a / grille2^'
  }),
  '546,-631': house('#e3ded2', '#d2ccbc', 4, 'tank stair', {
    3: ': o.shoes^t o.shoes^t o.shoes*1.3 / sash4^ / sash4^ / sash4^'
  }),
  '540,-617': house('#e6debe', '#ece5ce', 3, '', { 1: ': s- / arcade1+jali / arcade1+jali' }),
  '554,-633': house('#b9b1a7', '#9a9289', 3, '', { 3: ': s s / sash2 / arcade2+jali' }),
  '543,-619': house('#e3dbbf', '#d59a96', 3, '', { 1: ': d d d / arcade2+jali#d9a898 / jali2' }),
  '545,-610': house('#aaa59e', '#aaa59e', 3, 'shed', { 2: ': s^t- / grille1 / blank' }),
  '544,-612': house('#9c9a95', '#9c9a95', 4, '', { 1: ': s w s w / blank / blank / blank' }),
  '557,-618': house('#d3cbc0', '#bcb4a6', 4, 'tank', {
    3: ': s s*0.8 s*0.8- s / shut2+rail#3a3a3c / slide2! / slide2'
  }),
  '569,-621': house('#e3dac9', '#d2c8b5', 3, 'tank', {
    1: ': s*1.3 / sash1 / sash',
    2: ': w d w / grille3 / grille3'
  }),
  '579,-635': house('#e0dfdd', '#c98c79', 4, 'tank', {
    3: ': s^c s^c s^c / sash3+rail#b06a5a / pair3^ / jali3'
  }),
  '609,-652': house('#d9be97', '#c2a076', 3, 'tank', { 3: ': s s*1.3 / sash2 / sash2' }),
  '601,-626': house('#e3d08b', '#c98787', 4, 'tank', {
    1: ': s s / sash2 / grille2+solid#c97a7a / grille^'
  }),
  '619,-637': house('#b9b1ab', '#a0988f', 4, '', {
    1: ': s^t- s s^t- s / maroon4+rail#c9ccd0! / blank / grille^'
  }),
  '627,-643': house('#dcdad7', '#eceae6', 2, '', { 1: ': s*1.4 d*0.6 s / sash3' }),
  '642,-611': house('#cfc7b7', '#94b09e', 3, 'shed', {
    3: '0.57: s^t- d / sash2+solid#9ab89a / blank; 0.43 #d9a492: s^c*0.7 a*1.4 / triple2 / grille2+solid#d99a84 / grille2+solid#d99a84'
  }),
  // Mothi Chowta
  '367,-1105': house('#dadbde', '#c23a44', 5, '', {
    0: ': o.kirana s w w / blank / blank / blank / blank',
    2: ': w w s- / slide^ / slide / slide / slide^',
    3: ': o.kirana^c o.kirana^c / slide2! / slide2 / slide2 / slide2'
  }),
  '276,-1002': house('#e0cd98', '#ece0bb', 2, 'shed', { 0: ': s^t- w s^t- w / grille^' }),
  '357,-1079': house('#e0dfdd', '#8a474f', 2, 'tank', {
    1: '0.12 #e9d8a7: d / blank; 0.88: w w w w / blank / blank',
    2: '0.45: o.cloth o.cloth- o.cloth o.cloth- / shut3 / shut3; 0.26 #d9c78e: d d s^t- / jali2+solid#cdb872; 0.29 #e9d8a7: o.cloth s / triple3'
  }),
  '283,-1009': house('#d9d9da', '#c23a44', 3, '', {
    3: ': g.cloth*1.4 g.cloth*0.8- g.cloth*1.4 g.cloth*0.8- / slide3! / slide^'
  }),
  '280,-1008': house('#d6cebd', '#a8a08d', 3, 'shed tank', {
    2: '0.27 #d9d1c1: o.cloth / slide1 / strip1+solid / strip1+solid / strip1; 0.73: s^t s^t / arcade3 / blank',
    3: '#d9d1c1: s- o.cloth^t d / strip2+solid#4a4a4a / slide3 / slide3 / slide3'
  }),
  '385,-1102': house('#e9dcb7', '#a3584b', 3, 'shed', {
    0: '0.3 #9a9892: o.kirana^c / blank! / blank+solid#b0aea6; 0.3 #e9e3d1: s / sash1! / jali1; 0.39: s / sash1^ / blank+solid#e2cfa2',
    1: ': o.sweets o.kirana / slide2 / blank'
  }),
  '271,-981': house('#e9e5d9', '#eceae2', 4, 'tank', {
    2: ': w / grille^ / grille / grille^',
    3: ': s^t s s^t / slide3+solid#efece2 / pair3^ / pair3^'
  }),
  '384,-1087': house('#e7e8ea', '#cacdd0', 4, 'rail shed', {
    1: '0.48: s / shut1 / sash1+rail#8a8a90 / sash1+solid#e0e2e4; 0.52: o / shut1 / sash / sash',
    3: ': w w / blank / grille^ / grille^'
  }),
  '367,-1066': house('#e0ddd2', '#b9b3a6', 2, 'shed', {
    3: ': d*0.6 o.kirana^c o.kirana^c s o.kirana^c / sash3+solid#d9d4c6'
  }),
  '292,-999': house('#e4decc', '#ece7d8', 3, 'tank', {
    3: ': g.art*0.6 o.art*1.4- g.art*0.6 o.art*1.4- / sash5 / sash'
  }),
  '300,-1002': house('#e6e4de', '#eceae5', 2, 'shed', { 3: ': s^t- o^t s^t- o^t / sash5' }),
  '364,-1057': house('#d0c9ba', '#a9a191', 3, 'shed tank', {
    3: '0.3 #d9d1c1: o.cloth^t / jali1 / blank; 0.48 #b9b3a7: s^t s^t- / blank! / pair1; 0.21 #c9c1ad: o.kirana^t / blank / blank'
  }),
  '320,-1010': house('#e4dcc6', '#ece5d2', 3, 'tank', { 5: ': w w s- / grille^ / grille^' }),
  '384,-1071': house('#e9e1b7', '#ece7d0', 1, '', {
    1: '#d9cdae: d d*0.7 o.kirana^t',
    3: ': o.cloth^t o.cloth^t o^t / slide2!',
    6: ': w w / blank'
  }),
  '322,-1009': house('#e6d9ab', '#ece2c4', 2, 'shed', {
    3: '0.48: d*0.5 / sash1+jali; 0.52 #e3d5ab: o.cloth / arcade1+rail#5a3a2a'
  }),
  '330,-1015': house('#e6dfcd', '#ece7da', 3, 'tank', {
    0: '0.29 #e4dbc6: s / sash1 / sash; 0.29 #e9e3d4: o.kirana^t / shut1 / blank+solid; 0.43 #e9e3d2: s^t*1.4 / sash1 / jali1'
  }),
  '274,-960': house('#e6e4df', '#eceae6', 3, 'tank rail', {
    6: '#dcdcd9: o / slide1! / slide^',
    13: ': w w w w / grille^ / grille / grille^',
    14: '0.38 #e4e3e1: s s / slide2! / slide^ / blank; 0.62 #e9e6dc: d*0.5 s d*0.5 s / triple4+solid#efece2^ / triple4^ / triple4^'
  }),
  '356,-1040': house('#e4d7ae', '#ece2c4', 3, 'shed tank', {
    3: '0.68: d s n*0.7 / grille2 / jali2; 0.32 #dcd1b5: o^c o.art^c / sash2 / grille^ / grille^',
    5: '#e3d8b8: o^t d / sash2 / grille^ / grille^'
  }),
  '354,-1044': house('#e2dbc9', '#ece6d7', 4, 'tank', {
    3: ': s*1.4 d*0.7 / sash2 / sash2+solid / sash2+solid'
  }),
  '378,-1065': house('#e0ddd4', '#c9c5b9', 3, 'shed', {
    0: ': a w / blank / blank',
    1: '0.48 #e2e0e4: o.cloth / arcade1! / blank+solid; 0.52 #d9d6ce: d^c / triple1 / blank'
  }),
  '283,-973': house('#e9dcb6', '#ece2c6', 3, 'tank', {
    0: '0.46: o.sweets^t o^t / sash2 / blank; 0.1: o^t / sash1 / blank; 0.45 #e6e1d4: o.sweets*1.4 s*0.7 / sash2 / sash',
    1: ': o.sweets^c o.food^c- / sash3 / blank',
    4: '0.45 #e3dac6: s / sash1! / jali1; 0.55 #e9e3cf: o.kirana o*0.4 / sash2 / jali2'
  }),
  '351,-1032': house('#e9e5de', '#eceae6', 3, 'tank', { 3: ': w*0.4 g.sweets^c / slide1 / sash' }),
  '337,-1029': house('#e4dab7', '#ece5ca', 2, 'tank kiosk', {
    4: '0.51: d^c*0.5 s^c*1.4- w*0.4 / sash2! / grille2 / grille2; 0.49 #e3d2a6: o^c a / jali2'
  }),
  '340,-1017': house('#e9e1c7', '#ece5d2', 4, 'shed', {
    0: ': o.kirana^c w w / grille^ / grille / grille^',
    3: ': o.food^t o.sweets^t d*0.5 / jali3 / sash3+solid / sash3+solid'
  }),
  '309,-989': house('#e9e1cc', '#ece7d9', 3, 'tank', {
    1: ': d s^t o.cloth^c / triple3 / triple3',
    2: ': w d / sash3 / sash3'
  }),
  '310,-982': house('#e6d5a6', '#5a3a30', 3, 'shed', {
    4: '0.62: s o.cloth^t / arcade2+jali#5a3428! / arcade2+jali#5a3428; 0.38 #e6dab9: s / sash1 / grille^'
  }),
  '269,-948': house('#e0d8c2', '#c9bea2', 2, 'shed', {
    4: '0.48 #e3d2a6: s a / jali2; 0.52 #dcd4c1: g o- / shut2+rail#b9b0a0'
  }),
  '293,-965': house('#e0ce9b', '#ece0be', 2, 'rail', { 1: ': o.cloth a*0.8 s / jali3' }),
  '375,-1046': house('#d9d3c4', '#b9b09c', 3, 'shed', {
    1: '0.35 #dcd7c8: s / sash1! / blank+solid; 0.29 #c9c1ac: s / arcade1 / blank; 0.35 #e0d8c0: o^t / sash1 / blank'
  }),
  '263,-938': house('#e9e1cf', '#ece5d7', 3, 'tank', {
    2: '0.5: s / sash1+solid / sash1; 0.5 #e6decb: s / arcade1! / sash'
  }),
  '373,-1040': house('#e2ded0', '#ece9df', 3, 'stair', { 1: ': s d o.kirana / pair3 / arcade3' }),
  '350,-1014': house('#e4dbbf', '#ece5cf', 2, 'shed', {
    1: ': o.food / strip1!',
    5: ': s / sash1'
  }),
  '369,-1023': house('#e9e6de', '#909eb0', 4, '', {
    1: ': a e / triple2 / grille^ / grille^',
    2: ': w w w w / grille^ / grille / grille^'
  }),
  '372,-1028': house('#e0d8c2', '#e0d8c2', 4, '', { 1: ': s w*0.4 / grille^ / grille / grille^' }),
  '360,-1017': house('#e6d9af', '#ece2c4', 3, '', { 1: ': o.food^c o.food^c / jali3 / sash' }),
  '367,-1019': house('#e0d4b1', '#ece3c8', 3, 'rail tank', {
    1: '0.33 #d6c9a2: s^t / sash1+rail#6a4030 / jali1; 0.67 #e4dbbf: o.bags^t / sash1! / jali1'
  }),
  '340,-1009': house('#e3cb9d', '#ecdcbb', 3, '', {
    1: '0.65 #e2dbc9: s / pair1 / sash1; 0.35 #e4ddcb: w / sash1 / sash1 / sash1',
    2: '0.76: s^t s^t s^t / triple3 / grille^; 0.24 #e2dbc9: s / sash / sash'
  }),
  '278,-922': house('#e9e3d4', '#ece7dc', 3, 'tank', {
    3: ': d*0.5 o.art*1.3 d*0.5 o.art*1.3 / sash5 / blank'
  }),
  '354,-1012': house('#e2dfd8', '#eceae4', 4, 'tank', {
    2: ': s / grille^ / grille / grille^',
    5: ': s o s- / slide3 / grille^ / grille^'
  }),
  '276,-912': house('#d9dadc', '#e9eaec', 3, 'tank shed', {
    3: '#e0d2ac: d / grille1 / blank',
    7: ': s*1.5 s*0.8- / slide3 / slide3'
  }),
  '263,-892': house('#e6d9b0', '#ece2c8', 3, 'tank shed', {
    2: '0.55: o.art^t s / sash2 / sash; 0.45 #e3d298: s a / blank / grille2',
    3: ': w w / sash2 / sash2'
  }),
  '318,-941': house('#e6e6e8', '#9a4944', 2, '', { 2: ': a w a w / grille4+rail#5a5a5c' }),
  '260,-885': house('#e6e5e1', '#ecebe7', 3, 'stair', {
    2: ': a*1.4 w*0.6 d w*0.6 / sash2 / arcade4+jali'
  }),
  '305,-927': house('#e6e6e8', '#9a4944', 3, 'tank', {
    8: ': o.cloth o.cloth^t a n*1.4 / grille4 / grille4'
  }),
  '262,-870': house('#e3dbcb', '#ece5d7', 3, 'tank', {
    2: ': w w / blank / blank',
    3: ': g s / sash2 / grille^'
  }),
  '265,-868': house('#e4e3df', '#ecebe7', 3, 'stair', { 3: ': d s^t*1.8- / sash3 / arcade3+jali' }),
  '282,-891': house('#e3d7b1', '#ece3c5', 2, 'tank stair shed', {
    0: '#b9b3a7: a*1.4 w*0.8 / arcade2+solid#a9a296',
    4: '0.06 #e6dec8: d / sash1 / sash; 0.07 #e4dcc2: s^t- / shut1+rail / blank; 0.07 #e9e3d2: s / sash1 / jali1+rail; 0.09 #eae5d8: s / sash1 / blank; 0.22 #e6d392: d*0.7 / triple1+rail#5a3a2a / blank; 0.09 #e9e3d4: d*0.5 / sash / sash; 0.41: w / grille^ / grille^',
    5: ': w w w w w w w w / slide8 / slide8'
  }),
  '314,-920': house('#b9aea6', '#8a817b', 3, 'shed', { 2: ': s s / sash3 / blank' }),
  '253,-854': house('#d9d1bc', '#e9e3d1', 3, 'tank', {
    3: '0.24 #e6dec1: s / blank+solid / sash; 0.32 #c9c3b6: s^t / sash1 / jali1; 0.44 #d9cfb7: o.cloth^t o.cloth^t- / sash2! / sash'
  }),
  '263,-863': house('#dcd4c1', '#dcd4c1', 3, '', { 5: ': s s / sash2! / sash' }),
  '259,-849': house('#e9debe', '#ece4cd', 3, '', {
    0: ': w n / grille^ / grille^',
    3: ': d d d d / arcade3+jali / blank'
  }),
  '296,-887': house('#e9e6de', '#eceae6', 3, 'rail shed tank', {
    2: '0.32: o s / sash2 / sash2; 0.2 #e0d8c5: o.cloth^c / sash1+solid / blank; 0.15 #e3dbc7: o.art / sash1! / jali1; 0.14 #e6dec9: d / sash1 / sash; 0.2 #d9d1bd: o.bags^c / shut1 / sash1+solid#c9c0b0'
  }),
  '243,-824': house('#e3c577', '#ecdbaa', 3, 'stair', {
    3: ': s d / arcade3+solid#efd48a / sash2'
  }),
  '252,-829': house('#c9c5bc', '#b9b5ac', 4, '', {
    3: '0.45 #e2e2e0: s / shut1 / grille1 / grille1; 0.55 #b4b0a8: d / strip1 / blank / blank'
  }),
  '245,-812': house('#e6debe', '#ece5ce', 3, 'tank', {
    3: '0.5 #e3ddc6: s^t d*0.6 / sash2 / sash2; 0.5 #e9e0bb: d*0.6 s- / sash2 / jali1'
  }),
  '294,-838': house('#e9e8e3', '#eceae6', 3, '', {
    3: '0.52: s^t- / arcade1+jali / arcade1; 0.48 #e6dec1: s / slide1 / slide1'
  }),
  '238,-802': house('#3b3e42', '#8c9094', 4, '', { 3: ': g*1.3 w*1.2 / blank! / strip2 / glass' }),
  '244,-809': house('#d9d3c4', '#d9d3c4', 3, '', { 3: ': s / blank / blank' }),
  '273,-824': house('#e9e1ca', '#ece7d7', 4, 'tanks', {
    1: ': o s^t s^t- s^t s / slide4 / slide4 / slide4'
  }),
  '237,-791': house('#e6dec1', '#ece5d2', 4, 'tank', {
    3: ': s- s^t / sash2+solid#efe6ca / jali2 / jali2'
  }),
  '270,-818': house('#e3e4e6', '#ececea', 4, 'tank', {
    1: ': g*1.4 s s- / shut2+solid#e9eaec / slide3+solid#e9eaec / slide3+solid#e9eaec'
  }),
  '233,-779': house('#e6dec6', '#ece5d3', 3, 'shed tank', {
    3: '0.29: d*0.6 s / sash1 / grille1; 0.35 #6c7178: o.art o- / slide1 / blank!; 0.35 #e4dbbd: s- d / sash2 / sash2'
  }),
  '265,-804': house('#b9a892', '#9a4944', 4, 'tank', {
    1: '0.67 #a9a7a5: s s- s- / strip2 / slide3 / slide3; 0.33 #e3ddcb: o^c / blank+rail / sash1 / blank'
  }),
  '263,-796': house('#e6debf', '#ece5ce', 3, 'tank', {
    1: '0.63: s / pair1+solid#efe6c8! / pair1+solid#efe6c8; 0.37 #7f579a: s^c / slide1 / blank!'
  }),
  '229,-766': house('#e3c9cc', '#ece4d8', 2, '', { 0: ': a w / grille^', 3: ': e h / sash2' }),
  '260,-796': house('#ece5cc', '#ece9dc', 4, 'kiosk mast', {
    2: ': a*1.2 a*1.2 / arcade2+jali / arcade3+jali / arcade3'
  }),
  '223,-746': house('#e6d8a6', '#ece4c6', 3, 'shed tank', {
    3: '0.24 #e0d4ae: s d*0.5 / arcade2 / grille2; 0.26: g.jewel / arcade2+solid#efe0b0 / sash2; 0.26: s / arcade2+solid#efe0b0 / sash2; 0.24 #e3e4e6: s / slide1 / blank!'
  }),
  '252,-773': house('#e3dbc9', '#ece5d5', 4, '', {
    1: ': s s- / sash2 / jali2 / jali2',
    2: ': s w s / grille^ / grille / grille^'
  }),
  '258,-776': house('#dadcde', '#a8454c', 4, 'shed', { 1: ': s s / slide2 / blank! / slide2' }),
  '220,-740': house('#dfe1e2', '#c5c9cc', 3, 'tank', {
    3: ': s*1.5 g.jewel*0.6- s*0.8 / strip2 / slide^'
  }),
  '218,-736': house('#e6dec6', '#c9a794', 4, 'tank', {
    0: ': s- w / grille^ / grille / grille^',
    3: ': o.sweets^c o.sweets^c / triple2^ / triple2!^ / triple2^'
  }),
  '212,-721': house('#e9e5d9', '#d9c7a4', 4, 'tank tanks', {
    4: ': w w / blank / grille^ / grille^',
    7: '0.31 #e2d5b8: g.jewel / shut1 / blank! / slide2; 0.33 #d9cb7c: s / slide2 / slide2+solid#d9c86a / slide2+solid#d9c86a; 0.36 #e6e3da: s*1.3 d*0.5 / blank! / slide2 / slide2'
  }),
  '256,-757': house('#5e6670', '#8d939a', 4, 'tank', {
    3: '0.36: s s- / shut1 / blank! / strip2; 0.3 #e2dac5: s d*0.6 / arcade1 / sash / sash; 0.33 #e4d8b7: s / sash1+solid / jali1 / jali1'
  }),
  '214,-713': house('#e0d8c3', '#e0d8c3', 3, '', { 7: ': s s s / sash3^ / sash' }),
  '229,-733': house('#e4ddcb', '#e4ddcb', 4, 'tank', {
    0: ': s- / grille^ / grille / grille^',
    3: ': w d w / sash2 / sash2 / sash2'
  }),
  '214,-708': house('#dfd7c5', '#8a5445', 3, '', { 3: ': o.cloth g.cloth- / strip2 / sash2' }),
  '204,-704': house('#e7e8ea', '#d3d7da', 3, 'tank', { 2: ': s s*0.5- / slide2 / slide^' }),
  '187,-690': house('#e9e1cc', '#ece7d7', 2, 'tank shed', {
    6: '0.09 #d6cebd: s / slide1; 0.09 #e6e4de: g.jewel^t / jali1; 0.82: s*1.4 s- / pair2^ / sash3 / sash3'
  }),
  '238,-717': house('#505e70', '#e7e8ea', 4, 'tank', {
    1: '0.43 #dcd7ca: s / shut1! / blank+rail#e6e8ea / blank; 0.57 #455366: g.jewel d*0.5 / slide1 / blank! / slide1',
    2: ': w w w w / blank / grille^ / grille^'
  }),
  '212,-677': house('#e6dec9', '#ece6d7', 3, 'tank', {
    3: '0.3 #e6dbc1: o / sash2 / jali2; 0.3 #ece9e0: s / triple2 / jali2; 0.39 #ddd4c1: g.jewel g.jewel- / arcade2+jali! / grille2'
  }),
  '232,-690': house('#e6dec6', '#ece5d3', 4, 'tank shed', {
    1: '0.2 #e9e8e3: s s- / jali2 / jali2 / blank; 0.16 #e3dac2: s / shut1+rail! / sash1+solid / sash1+solid; 0.17 #e6d3a3: g.jewel*1.2 s*0.5 / sash2 / sash2+solid#e6cf96 / sash2+solid#e6cf96; 0.14 #e6d5a6: g.jewel / sash1+rail / sash1^ / sash1^; 0.14 #e6d9b0: d / arcade1+solid#efe2ba / sash1 / sash1; 0.17 #e4decc: s / sash1^ / sash1^ / sash1^'
  }),
  '212,-666': house('#d9dcdc', '#ececea', 3, 'tank', {
    3: ': g.jewel g.jewel g.jewel / slide3! / slide^'
  }),
  '221,-681': house('#dcd4be', '#8a6247', 4, 'tank', {
    0: ': o^c o.art^c s / blank! / sash4+solid / sash4'
  }),
  '183,-633': house('#e3c584', '#ecdcb6', 2, 'shed stair', {
    10: ': d o.jewel*0.8 d o.jewel d d*0.7 / arcade7!'
  }),
  '223,-672': house('#e6d3a3', '#ece1c1', 3, 'dome mast', {
    0: ': s n*0.7 a*1.2 s / arcade4! / jali4'
  }),
  '231,-658': house('#e8daaf', '#ece4ca', 4, 'tank shed', {
    1: ': s g.jewel g.jewel / arcade3! / sash3+rail / sash'
  }),
  '229,-657': house('#e6d9b5', '#e6d9b5', 4, 'tank', {
    2: ': g.jewel d*0.6 / arcade2+rail / sash / sash'
  }),
  '202,-623': house('#e0d9cc', '#eceae5', 3, 'tank', { 3: ': s- s / shut2 / blank+solid#b9b4a6' }),
  '168,-594': house('#e2ded5', '#cfcabf', 2, 'tank', { 3: ': s*0.7 s*1.5 s s*0.8 / sash4' }),
  '202,-619': house('#cfcbc2', '#cfcbc2', 3, '', { 3: ': s / grille^ / blank+rail' }),
  '185,-596': house('#e8e6e1', '#ecebe9', 3, 'tank', { 5: ': s*2 s*0.5- s*0.8 / slide3 / slide3' }),
  '228,-639': house('#cacdd0', '#acb1b6', 4, 'tank', {
    1: '0.52 #dadcde: s s / slide2 / slide2 / slide2; 0.48 #abb1b6: s g.jewel / blank! / slide2 / strip2'
  }),
  '200,-613': house('#e3cd9a', '#ecdfbb', 3, 'tank', { 3: ': s*1.4 s / grille2+solid / sash' }),
  '197,-607': house('#e4e4e2', '#ecebe9', 4, 'tank', {
    0: '0.45 #e9e9e6: s / plain / plain! / plain; 0.55 #ece6da: s / sash2 / pair2 / blank+jali',
    3: ': s- / sash / sash / sash'
  }),
  '199,-610': house('#d9d3c7', '#d9d3c7', 3, '', { 3: ': s / shut1+rail#6a4a34 / blank' }),
  '220,-630': house('#e2ddcf', '#e2ddcf', 5, 'tank', {
    0: ': s a s- / slide^ / slide3+solid / slide3+solid / slide3'
  }),
  '227,-619': house('#e3e4e4', '#d3d4d6', 4, 'tank rail', { 1: ': s / blank! / slide1 / slide1' }),
  '182,-581': house('#e6d093', '#ece0ba', 2, 'stair', {
    0: ': s^t s^t*0.8 d*0.9 o.jewel*0.6 / arcade3+rail#a3262a!',
    3: ': s s / jali2!'
  }),
  '220,-615': house('#dfe0de', '#dfe0de', 4, 'tank', {
    0: ': s- s / slide2^ / slide2 / slide2^',
    3: ': w w / slide3 / slide3 / slide3'
  }),
  // New Ashwini Marg
  '554,-1106': house('#b9b4ab', '#8f8b82', 4, 'tank', {
    1: ': s- w w / blank / blank / blank',
    2: '0.26 #9a8d7d: o.art o.art / sash2+jali#b3aa9a / sash2+jali#b3aa9a / sash2; 0.26 #9a8d7d: o.sweets o.sweets / sash2+jali#b3aa9a / sash2+jali#b3aa9a / sash2; 0.49 #5980a8: o o / blue2 / slide2! / slide2'
  }),
  '561,-1104': house('#bfc0be', '#dad9d5', 4, 'rail', { 2: ': s o / grille2 / grille2 / grille2' }),
  '569,-1103': house('#e3e5e8', '#e0c76f', 4, 'tank', {
    2: ': o o.cloth / slide2^ / slide2+solid#e2e4e8 / slide2+solid#e2e4e8'
  }),
  '576,-1101': house('#bdb5aa', '#a79f94', 4, 'tank', {
    1: ': w w w w / blank / blank / blank',
    2: ': o g.art / jali3 / jali3 / jali3',
    3: ': w w w w / blank / grille^ / grille^'
  }),
  '583,-1102': house('#d9dbdc', '#d9dbdc', 2, 'shed tank', { 2: ': s s o.cloth s / shut4!' }),
  '594,-1099': house('#e2dac5', '#ece6d6', 4, 'rail tank', {
    1: ': w w w / blank / slide3 / slide3',
    2: '0.48: s s / slide3! / slide2^ / slide2^; 0.52 #dedbd4: s s / blank / slide^ / blank'
  }),
  // Rao ji ka haata
  '229,-566': house('#e3d1a7', '#eae1c8', 2, 'tank', {
    4: ': o.jewel o.jewel^c s- / arcade4',
    5: ': g.jewel g.jewel o.jewel g.jewel / jali4'
  }),
  // Shai wali ki gali
  '33,-206': house('#cdbfa9', '#b7a892', 3, 'tank', {
    0: ': o.jewel^c o.food^t o^t- / grille3+rail#3f3a36 / grille3^'
  }),
  // Silavat Vari Road
  '-167,-701': house('#ece8df', '#e4dccb', 4, 'kiosk shed plants rail tanks', {
    4: ': w w w w w w w w w w w w w w w w / pair27 / arcade27+jali / pair27',
    7: ': w a*1.4 w g- w a*1.4 w g- w a*1.4 w g- / slide20^ / slide20 / slide20^'
  })
}
