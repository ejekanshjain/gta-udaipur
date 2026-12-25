import './index.css'
import { createRoot } from 'react-dom/client'
import { loadFailed, store } from './game/store'
import { App } from './ui/App'
import { setWorld } from './ui/worldMap'

createRoot(document.getElementById('root') as HTMLElement).render(<App />)

// The game loads after the first paint, so the loading screen shows at once.
try {
  const { Game } = await import('./game/game')
  const canvas = document.getElementById('view') as HTMLCanvasElement
  const game = await Game.create(canvas)
  setWorld(game.world)
  // The browser can take the graphics card away, after sleep or a driver crash. The city does not come back by itself.
  canvas.addEventListener('webglcontextlost', () => {
    if (!['loading', 'title'].includes(store.state.screen)) game.save()
    game.sound.hush(true)
    loadFailed(new Error('The browser lost the graphics card.'))
  })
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
