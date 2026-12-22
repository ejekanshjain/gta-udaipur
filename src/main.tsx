import './index.css'
import { View } from './render/view'

const v = await View.load(document.getElementById('view') as HTMLCanvasElement, 'high', (l, d) =>
  console.log(l, d)
)
Object.assign(window, { v })
v.camera.position.set(-250, 620, -300)
let last = performance.now()
const loop = () => {
  const n = performance.now()
  v.focus.copy(v.camera.position)
  v.render(Math.min(0.1, (n - last) / 1000))
  last = n
  requestAnimationFrame(loop)
}
loop()
window.addEventListener('resize', () => v.resize())
