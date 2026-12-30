import './index.css'
import { createRoot } from 'react-dom/client'
import { file } from './file'
import { loadSave, loadSettings, storeSettings } from './game/save'
import { loadFailed, store } from './game/store'
import { checkOffline } from './offline'
import { App } from './ui/App'
import { setWorld } from './ui/worldMap'

/** The title song, before the game brings its own sound. Nothing is fetched until you press something. */
const theme = document.createElement('audio')
theme.preload = 'none'
theme.loop = true
theme.src = file('audio/title.ogg')
const level = () => {
  const { master, music } = store.state.settings
  theme.volume = master * music * 0.9
}

/** Fetches the city and builds the game. It takes over the menu's commands. */
async function load() {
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
}

// The menu needs nothing but its own page. About 60 MB of city wait until you choose to play.
store.set({ settings: loadSettings(), hasSave: !!loadSave(), screen: 'title' })
level()
void checkOffline()
store.send = c => {
  if (c.do === 'settings') {
    store.set({ settings: c.settings })
    storeSettings(c.settings)
    level()
  }
  if (c.do !== 'start') return
  store.set({ screen: 'loading', loading: { label: 'Opening the city gates', done: 0 } })
  load().then(
    () => store.send(c),
    // A file that did not arrive, or a browser without WebGL 2.
    loadFailed
  )
}
const hum = () => void theme.play().catch(() => {})
for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, hum, { once: true })
const hush = store.subscribe(() => {
  if (store.state.screen !== 'play') return
  hush()
  theme.pause()
})

createRoot(document.getElementById('root') as HTMLElement).render(<App />)

// Test scripts drive the game without the menu.
if (import.meta.env.DEV && navigator.webdriver)
  load().then(() => store.set({ screen: 'title' }), loadFailed)
