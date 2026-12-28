import type { Game } from './game'

/** Moves the clock to an hour behind a short time-lapse, so missions start in the right light. */
export function clearSky(g: Game, hour: number) {
  const from = g.view.sky.hour
  let gap = (hour - from + 24) % 24
  if (gap < 0.25 || gap > 23.75) return Promise.resolve()
  if (gap > 22) gap -= 24
  // An hour and a half changes the light too little to watch. The scene that follows hides the step.
  if (Math.abs(gap) < 1.5) {
    g.view.sky.hour = hour
    return Promise.resolve()
  }
  const t0 = performance.now()
  g.player.frozen = true
  return new Promise<void>(done => {
    const run = () => {
      const t = Math.min(1, (performance.now() - t0) / 2200)
      const k = t * t * (3 - 2 * t)
      g.view.sky.hour = (from + gap * k + 24) % 24
      if (t < 1) requestAnimationFrame(run)
      else {
        g.player.frozen = false
        done()
      }
    }
    run()
  })
}
