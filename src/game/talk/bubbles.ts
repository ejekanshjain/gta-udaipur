/** Words over someone's head. The interface reads these every frame, so they never move in memory. */
export interface Bubble {
  /** Changes with every new line. 0 means nobody uses this bubble. */
  id: number
  who: string
  text: string
  /** English meaning, or empty when the line is English already. */
  en: string
  /** Screen position from 0 to 1. */
  x: number
  y: number
  /** 0 hides the bubble. */
  alpha: number
}

/** Two at most, so overheard talk never covers the street. It lives apart from the game code, like the health bars. */
export const BUBBLES: Bubble[] = Array.from({ length: 2 }, () => ({
  id: 0,
  who: '',
  text: '',
  en: '',
  x: 0,
  y: 0,
  alpha: 0
}))
