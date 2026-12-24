/** Every weapon side by side. Query: ids=a,b, view=left|right|three, paint=, fitted=a,b, cols=. */
import * as THREE from 'three'
import type { Attachment, Paint, WeaponId } from '../src/game/weapons/data'
import { IDS } from '../src/game/weapons/data'
import { weaponModel } from '../src/game/weapons/models'
import { shared } from '../src/render/shared'

const q = new URLSearchParams(location.search)
const ids = (q.get('ids')?.split(',') ?? IDS.filter(i => i !== 'fists')) as WeaponId[]
const cols = Number(q.get('cols') ?? 5)
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight)
renderer.toneMapping = THREE.ACESFilmicToneMapping
document.body.append(renderer.domElement)
const scene = new THREE.Scene()
scene.background = new THREE.Color('#9aa0a8')
scene.add(new THREE.HemisphereLight('#dfe8ff', '#6b5a48', 1.6))
const sun = new THREE.DirectionalLight('#fff0d8', 3)
sun.position.set(-2, 3, 1.5)
scene.add(sun)
const flat = new THREE.DataTexture(new Uint8Array([120, 135, 160, 255]), 1, 1)
flat.needsUpdate = true
shared.uSkyA.value = shared.uSkyB.value = shared.uSkyC.value = flat
shared.uHaze.value.set('#8a8f96')
const rows = Math.ceil(ids.length / cols)
const [w, h] = [innerWidth / cols, innerHeight / rows]
const box = new THREE.Box3()
const size = new THREE.Vector3()
const mid = new THREE.Vector3()
const cam = new THREE.PerspectiveCamera(20, w / h, 0.01, 50)
renderer.setScissorTest(true)
ids.forEach((id, i) => {
  if (id === 'fists') return
  const m = weaponModel(
    id,
    (q.get('fitted')?.split(',') ?? []) as Attachment[],
    (q.get('paint') ?? 'plain') as Paint
  )
  scene.add(m)
  box.setFromObject(m)
  box.getSize(size)
  box.getCenter(mid)
  const v = q.get('view') ?? 'left'
  const d = Math.max(size.z / (w / h), size.y) * 3.1 + 0.05
  const dir = v === 'left' ? [1, 0.12, 0] : v === 'right' ? [-1, 0.12, 0] : [-0.8, 0.45, 0.62]
  cam.position.copy(mid).add(new THREE.Vector3(...dir).normalize().multiplyScalar(d))
  cam.lookAt(mid)
  const x = (i % cols) * w
  const y = innerHeight - (Math.floor(i / cols) + 1) * h
  renderer.setViewport(x, y, w, h)
  renderer.setScissor(x, y, w, h)
  renderer.render(scene, cam)
  scene.remove(m)
})
console.log('triangles', renderer.info.render.triangles)
Object.assign(window, { ready: true })
