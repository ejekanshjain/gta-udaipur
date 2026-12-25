import './index.css'
import { createRoot } from 'react-dom/client'
import { loadFailed, store } from './game/store'
import { App } from './ui/App'
import { setWorld } from './ui/worldMap'

createRoot(document.getElementById('root') as HTMLElement).render(<App />)

// The game loads after the first paint, so the loading screen shows at once.
try {
  const { Game } = await import('./game/game')
  const game = await Game.create(document.getElementById('view') as HTMLCanvasElement)
  setWorld(game.world)
  window.addEventListener('resize', () => {
    game.view.resized = true
  })
  // Closing the tab keeps your money, hero, and position.
  window.addEventListener('pagehide', () => {
    if (!['loading', 'title'].includes(store.state.screen)) game.save()
  })
  if (import.meta.env.DEV) Object.assign(window, { game })
} catch (e) {
  // A file that did not arrive, or a browser without WebGL 2.
  loadFailed(e)
}
