/** The whole interface. It sits over the game canvas and picks a screen from the store. */
import { useGame } from '../game/store'
import { ActivityCards, Banner, PlayOverlay } from './Activity'
import { Cards, MissionTitle } from './Cards'
import { Counter } from './Counter'
import { Hud } from './Hud'
import { Loading } from './Loading'
import { Pause } from './Pause'
import { Phone } from './Phone'
import { PlanBoard } from './PlanBoard'
import { Shop } from './Shop'
import { SwitchView } from './SwitchView'
import { Title } from './Title'

export function App() {
  const screen = useGame(s => s.screen)
  // Clicks reach the game canvas in play and stop at the interface everywhere else.
  return (
    <div className={`ui ${screen === 'play' ? 'pointer-events-none' : ''}`}>
      {screen === 'loading' && <Loading />}
      {screen === 'title' && <Title />}
      {(screen === 'play' || screen === 'phone') && <Hud />}
      <Letterbox />
      {screen === 'play' && <PlayOverlay />}
      {screen === 'play' && <Banner />}
      <MissionTitle />
      {screen === 'phone' && <Phone />}
      {screen === 'desk' && <Counter />}
      {(screen === 'pause' || screen === 'map') && <Pause />}
      {screen === 'shop' && <Shop />}
      {screen === 'plan' && <PlanBoard />}
      <SwitchView />
      <Fade />
      <Cards />
      <ActivityCards />
    </div>
  )
}

/** Black that covers the picture while you walk through a door or sleep. */
function Fade() {
  const on = useGame(s => s.dark)
  return (
    <div
      className={`pointer-events-none fixed inset-0 bg-black transition-opacity duration-300 ${on ? '' : 'opacity-0'}`}
    />
  )
}

/** Black bars that close in during conversations. */
function Letterbox() {
  const on = useGame(s => s.cinema)
  return (
    <>
      <div
        className={`fixed inset-x-0 top-0 h-[11vh] bg-black transition-transform duration-300 ${on ? '' : '-translate-y-full'}`}
      />
      <div
        className={`fixed inset-x-0 bottom-0 h-[11vh] bg-black transition-transform duration-300 ${on ? '' : 'translate-y-full'}`}
      />
    </>
  )
}
