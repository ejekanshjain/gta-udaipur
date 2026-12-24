import type clips from './clips.json'

/** Names of every clip in effects.ogg, guns.ogg, and cues.ogg, including a few that only the ambience uses. */
export type Clip =
  keyof typeof clips.shots | keyof typeof clips.guns.shots | keyof typeof clips.cues

interface Mix {
  gain: number
  /** Metres at which the sound starts to fall away, and beyond which it is not played. */
  near: number
  far: number
  /** Largest random change of pitch either way, as a fraction. */
  vary: number
  /** Share sent to the reverb. */
  wet: number
  /** Higher values keep their voice when the voice limit is reached. */
  rank: number
}
const mix = (gain: number, near: number, far: number, o: Partial<Mix> = {}): Mix => ({
  gain,
  near,
  far,
  vary: 0.04,
  wet: 0.25,
  rank: 1,
  ...o
})
const ui = (gain: number): Mix => mix(gain, 1, 1, { vary: 0, wet: 0, rank: 9 })

export const MIX: Record<Clip, Mix> = {
  pistol: mix(0.85, 9, 420, { wet: 0.5, rank: 4 }),
  smg: mix(0.7, 8, 420, { wet: 0.4, rank: 4, vary: 0.06 }),
  shotgun: mix(0.95, 10, 460, { wet: 0.5, rank: 4 }),
  revolver: mix(0.9, 10, 440, { wet: 0.5, rank: 4 }),
  katta: mix(0.9, 9, 380, { wet: 0.4, rank: 4, vary: 0.08 }),
  rifle: mix(0.8, 11, 520, { wet: 0.45, rank: 4, vary: 0.05 }),
  boltRifle: mix(0.95, 13, 600, { wet: 0.55, rank: 4 }),
  sniper: mix(1.05, 15, 700, { wet: 0.6, rank: 5 }),
  rocketAway: mix(0.9, 10, 420, { wet: 0.45, rank: 4 }),
  minigunStart: mix(0.55, 4, 80, { wet: 0.3, rank: 4 }),
  minigunEnd: mix(0.8, 13, 600, { wet: 0.6, rank: 5 }),
  overheat: mix(0.6, 3, 45, { wet: 0.2, rank: 3 }),
  dryFire: mix(0.4, 2, 25),
  reload: mix(0.45, 2, 30),
  ricochet: mix(0.4, 4, 90, { vary: 0.14, wet: 0.4 }),
  punch: mix(0.65, 3, 45, { vary: 0.09, rank: 3 }),
  whoosh: mix(0.3, 2, 25, { vary: 0.12 }),
  lathi: mix(0.6, 3, 60, { rank: 3, vary: 0.07 }),
  bodyFall: mix(0.55, 3, 45, { rank: 2, vary: 0.08 }),
  crash: mix(0.95, 9, 260, { rank: 5, vary: 0.08, wet: 0.35 }),
  crashSmall: mix(0.6, 5, 120, { rank: 3, vary: 0.13 }),
  scrape: mix(0.4, 4, 80, { vary: 0.12 }),
  glass: mix(0.6, 5, 110, { rank: 2, vary: 0.08 }),
  explosion: mix(1.25, 20, 900, { rank: 8, wet: 0.6, vary: 0.08 }),
  splash: mix(0.6, 5, 110, { rank: 2, vary: 0.1 }),
  doorOpen: mix(0.4, 2.5, 35),
  doorClose: mix(0.5, 3, 45),
  starter: mix(0.45, 3, 50, { rank: 2 }),
  horn: mix(0.6, 7, 220, { rank: 2, vary: 0.07, wet: 0.35 }),
  hornBike: mix(0.45, 6, 180, { rank: 2, vary: 0.09, wet: 0.35 }),
  hornAuto: mix(0.45, 6, 180, { rank: 2, wet: 0.35 }),
  hornLong: mix(0.6, 7, 220, { rank: 2, wet: 0.35 }),
  hornBikeLong: mix(0.45, 6, 180, { rank: 2, wet: 0.35 }),
  hornAutoLong: mix(0.45, 6, 180, { rank: 2, wet: 0.35 }),
  hornTruckLong: mix(0.8, 10, 320, { rank: 3, wet: 0.4 }),
  hornBusLong: mix(0.75, 9, 300, { rank: 3, wet: 0.4 }),
  hornTruckTune: mix(0.8, 10, 320, { rank: 3, wet: 0.4 }),
  hornTruck: mix(0.8, 10, 320, { rank: 3, vary: 0.06, wet: 0.4 }),
  hornBus: mix(0.75, 9, 300, { rank: 3, vary: 0.05, wet: 0.4 }),
  bell: mix(0.35, 3, 70, { vary: 0.06 }),
  templeBell: mix(0.55, 9, 260, { wet: 0.5, vary: 0.03 }),
  conch: mix(0.5, 9, 300, { wet: 0.5, vary: 0.02 }),
  trainHorn: mix(0.8, 14, 500, { rank: 3, wet: 0.5, vary: 0.02 }),
  moo: mix(0.5, 5, 120, { vary: 0.1 }),
  bark: mix(0.55, 5, 160, { vary: 0.12, wet: 0.35 }),
  pigeons: mix(0.4, 4, 70, { vary: 0.07 }),
  peacock: mix(0.6, 9, 320, { vary: 0.05, wet: 0.45 }),
  gasp: mix(0.4, 3, 40, { vary: 0.1 }),
  shout: mix(0.6, 4, 90, { vary: 0.11, rank: 2 }),
  cheer: mix(0.6, 9, 160, { rank: 2 }),
  step: mix(0.2, 1.6, 22, { vary: 0.1, rank: 0.5, wet: 0.35 }),
  stepWater: mix(0.35, 2, 30, { vary: 0.1, rank: 0.6 }),
  jump: mix(0.22, 1.6, 20, { vary: 0.08 }),
  land: mix(0.45, 2, 30, { vary: 0.07 }),
  pickup: ui(0.45),
  cash: ui(0.5),
  uiMove: ui(0.35),
  uiSelect: ui(0.4),
  uiBack: ui(0.4),
  phoneRing: mix(0.45, 2, 20, { vary: 0, rank: 6, wet: 0.1 }),
  cameraClick: ui(0.6),
  koel: mix(0.4, 8, 200, { vary: 0.03, wet: 0.4 }),
  tuning: ui(0.35),
  missionStart: ui(0.75),
  missionPass: ui(0.85),
  missionFail: ui(0.8),
  wasted: ui(0.9),
  busted: ui(0.85),
  wantedUp: ui(0.6)
}
