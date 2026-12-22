import * as THREE from 'three'
import { People, type Person } from '../src/people'
import { Output } from '../src/render/output'
import { patch, shared } from '../src/render/shared'
import { Sky } from '../src/render/sky'

/** Height of the old city, where depth precision matters. */
const BASE = 598

/**
 * Draws a sheet of faces with the game's renderer, one cell per look, hour, and angle.
 * It never returns, so the plain gallery stays unloaded. window.sheet redraws it with other options.
 */
export async function portraits(q: URLSearchParams) {
  const num = (k: string, d: number) => Number(q.get(k) ?? d)
  const list = (k: string, d: string) => (q.get(k) ?? d).split(',')
  const w = num('w', 420)
  const h = num('h', 520)
  for (const id of ['panel', 'info']) document.getElementById(id)?.remove()
  document.body.style.cssText = 'overflow:auto;margin:0;background:#111'
  const renderer = new THREE.WebGLRenderer({
    reversedDepthBuffer: true,
    preserveDrawingBuffer: true
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.setSize(w, h)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(num('fov', 34), w / h, 0.12, 40000)
  const output = new Output(renderer, 0)
  output.scale = num('scale', 1)
  output.resize(w, h)
  const sky = await Sky.load(scene, renderer)
  sky.setShadow(1536, num('reach', 75))
  const mat = new THREE.MeshStandardMaterial({ color: 0x9a8b76, roughness: 0.95 })
  patch(mat, 'portrait-floor')
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), mat)
  floor.position.y = BASE
  floor.receiveShadow = true
  const wall = new THREE.Mesh(new THREE.BoxGeometry(60, 9, 1), mat)
  wall.position.set(0, BASE + 4.5, -9)
  scene.add(floor, wall)
  // A lamp overhead, as in the lit streets of the old city.
  const lamp = new Uint8Array(4).fill(150)
  lamp[2] = 90
  shared.uLamps.value = new THREE.DataTexture(lamp, 1, 1)
  shared.uLamps.value.needsUpdate = true
  shared.uLampRect.value.set(-500, -500, 1 / 1000)

  const people = await People.load()
  scene.add(people.group)
  const ids = q.get('look') === 'all' ? people.all : list('look', 'veer,meera,retainer')
  await people.preload(ids)
  const page = document.createElement('canvas')
  document.body.append(page)
  const g = page.getContext('2d') as CanvasRenderingContext2D
  const eye = new THREE.Vector3()

  const draw = async (o: Record<string, string> = {}) => {
    for (const [k, v] of Object.entries(o)) q.set(k, v)
    const angles = list('angles', '0,40,90').map(Number)
    const hours = list('hours', '13').map(Number)
    page.width = w * angles.length * hours.length
    page.height = h * ids.length
    camera.fov = num('fov', 34)
    camera.updateProjectionMatrix()
    for (const [row, id] of ids.entries()) {
      const p: Person = people.create(id, num('seed', 0.4))
      await new Promise(done => setTimeout(done))
      p.root.position.y = BASE
      // Faces turn towards the sun, which stands in the south.
      p.root.rotation.y = THREE.MathUtils.degToRad(num('turn', 20))
      p.root.updateMatrixWorld(true)
      if (q.has('mood')) p.feel(q.get('mood') as 'happy')
      if (q.has('talk')) p.play('talk', { upper: true })
      const top = p.height * num('y', 0.915)
      hours.forEach((hour, a) => {
        sky.hour = hour
        angles.forEach((angle, b) => {
          const yaw = p.root.rotation.y + THREE.MathUtils.degToRad(angle)
          const d = num('dist', 1.7)
          eye.set(Math.sin(yaw) * d, BASE + top + num('rise', 0.02), Math.cos(yaw) * d)
          camera.position.copy(eye)
          camera.lookAt(0, BASE + top, 0)
          camera.updateMatrixWorld()
          p.lookAt(
            q.has('gaze')
              ? eye
              : eye.set(
                  Math.sin(p.root.rotation.y) * 4,
                  BASE + top,
                  Math.cos(p.root.rotation.y) * 4
                )
          )
          const time = num('time', 0.6)
          for (let t = 0; t < time; t += 1 / 60) people.update(1 / 60, camera)
          scene.updateMatrixWorld()
          sky.update(p.root.position)
          sky.mesh.position.copy(camera.position)
          sky.refreshReflections()
          output.exposure = sky.exposure
          output.render(scene, camera)
          g.drawImage(renderer.domElement, (a * angles.length + b) * w, row * h, w, h)
        })
      })
      g.fillStyle = '#fff'
      g.font = '15px system-ui'
      g.fillText(id, 8, row * h + 20)
      p.dispose()
    }
    return page.toDataURL('image/jpeg', 0.93)
  }
  await draw()
  Object.assign(window, { people, THREE, sheet: draw, sheetReady: true })
  await new Promise(() => {})
}
