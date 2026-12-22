const side = (s: 'L' | 'R'): [string, string][] => [
  [`${s}_Clavicle`, 'Spine2'],
  [`${s}_UpperArm`, `${s}_Clavicle`],
  [`${s}_Forearm`, `${s}_UpperArm`],
  [`${s}_Hand`, `${s}_Forearm`],
  ...[0, 1, 2, 3, 4].flatMap((f): [string, string][] => [
    [`${s}_Finger${f}`, `${s}_Hand`],
    [`${s}_Finger${f}1`, `${s}_Finger${f}`]
  ]),
  [`${s}_Thigh`, 'Pelvis'],
  [`${s}_Calf`, `${s}_Thigh`],
  [`${s}_Foot`, `${s}_Calf`],
  [`${s}_Toe0`, `${s}_Foot`]
]

/** Bone name and parent name. Parents come first, and each limb is one contiguous run. */
export const BONES: [string, string | null][] = [
  ['Pelvis', null],
  ['Spine', 'Pelvis'],
  ['Spine1', 'Spine'],
  ['Spine2', 'Spine1'],
  ['Neck', 'Spine2'],
  ['Head', 'Neck'],
  ['LEye', 'Head'],
  ['REye', 'Head'],
  ['MJaw', 'Head'],
  ['LEyeBlinkTop', 'Head'],
  ['REyeBlinkTop', 'Head'],
  ...side('L'),
  ...side('R')
]
export const NB = BONES.length
export const BONE: Record<string, number> = Object.fromEntries(BONES.map(([n], i) => [n, i]))
export const PARENT = Int8Array.from(BONES, ([, p]) => (p === null ? -1 : BONE[p]))

/** Bones that hang skirts, robes, and dhotis. Six panels around the hips, each with a knee joint. */
export const PANELS = 6
/** Extra bones that shape the face. They ride on the head or jaw, and clips never move them. */
export const FACE = [
  'UpperLip',
  'LowerLip',
  'L_Corner',
  'R_Corner',
  'L_BrowIn',
  'R_BrowIn',
  'L_BrowOut',
  'R_BrowOut',
  'L_LidLow',
  'R_LidLow',
  'L_Cheek',
  'R_Cheek'
]
/** Matrix slot of the first face bone. */
export const FACE_AT = NB + PANELS * 2
/** Matrices per character: the skeleton, upper and lower panel bones, then the face. */
export const SLOTS = FACE_AT + FACE.length
/** Heading of a panel around the hips. Panel 0 faces forward, then they run towards the left hand (+x). */
export const panelAngle = (i: number) => (i / PANELS) * Math.PI * 2

/** Which bones the upper body owns. Hips and legs keep the walk while the rest plays an action. */
export const UPPER = Uint8Array.from(BONES, ([n]) => (/Thigh|Calf|Foot|Toe|Pelvis/.test(n) ? 0 : 1))
