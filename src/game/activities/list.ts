import { RACE_LIST } from './races.data'
import type { Activity } from './types'

/** Every activity with a marker in the world. The code behind each one loads when you start it. */
export const LIST: Activity[] = [...RACE_LIST]
