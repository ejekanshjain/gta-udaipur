/** The whole interface. It sits over the game canvas and picks a screen from the store. */
import { useGame } from '../game/store'
import { Cards, MissionTitle } from './Cards'
import { Hud } from './Hud'
import { Loading } from './Loading'
import { Pause } from './Pause'
import { Phone } from './Phone'
import { Title } from './Title'

export function App() {
  const screen = useGame(s => s.screen)
  // Clicks reach the game canvas in play and stop at the interface everywhere else.
  return (
    <div className={`ui ${screen === 'play' ? 'pointer-events-none' : ''}`}>
      {screen === 'loading' && <Loading />}
      {screen === 'title' && <Title />}
      {(screen === 'play' || screen === 'phone') && <Hud />}
      <MissionTitle />
      {screen === 'phone' && <Phone />}
      {(screen === 'pause' || screen === 'map') && <Pause />}
      <Cards />
    </div>
  )
}
