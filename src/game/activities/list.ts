import { GAME_LIST } from './games.data'
import { JOB_LIST } from './jobs.data'
import { RACE_LIST } from './races.data'
import { RIDE_LIST } from './rides.data'
import { DROP_LIST, TRIAL_LIST } from './trials.data'
import type { Activity } from './types'
import { WAVE_LIST } from './waves.data'
import { ZONE_LIST } from './zones.data'

/** Every activity with a marker in the world. The code behind each one loads when you start it. */
export const LIST: Activity[] = [
  ...RACE_LIST,
  ...TRIAL_LIST,
  ...DROP_LIST,
  ...JOB_LIST,
  ...GAME_LIST,
  ...WAVE_LIST,
  ...RIDE_LIST,
  ...ZONE_LIST
]
