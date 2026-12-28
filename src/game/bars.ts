/** One bar over a target. The interface reads these every frame, so they never move in memory. */
export interface FoeBar {
  on: object | null
  /** Screen position from 0 to 1. */
  x: number
  y: number
  /** Health left from 0 to 1. */
  value: number
  /** Metres from the camera. */
  far: number
  /** 0 hides the bar. */
  alpha: number
  until: number
  /** Whether nothing stands between you and them. */
  open: boolean
  /** Metres from their feet to the bar. It sinks when they go down. */
  up: number
}

/** A fixed pool. It lives apart from the game code, so the interface loads without the 3D engine. */
export const BARS: FoeBar[] = Array.from({ length: 6 }, () => ({
  on: null,
  x: 0,
  y: 0,
  value: 1,
  far: 0,
  alpha: 0,
  until: 0,
  open: true,
  up: 0
}))
