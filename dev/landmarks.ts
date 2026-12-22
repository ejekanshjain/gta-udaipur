import * as THREE from 'three'
import { toGeometry } from '../src/render/materials'
import { View } from '../src/render/view'
import { onLandmark } from '../src/world/landmarks/clear'

/**
 * Flies around the landmarks. Drag to look, WASD to move, Q and E for height, Shift for speed, C for collision shapes, L for coarse meshes.
 * window.look places the camera for screenshots, and window.drop casts a ray down through every landmark collider.
 */
const canvas = document.getElementById('view') as HTMLCanvasElement
const status = document.getElementById('status') as HTMLParagraphElement
const v = await View.load(canvas, 'high', label => {
  status.textContent = label
})
// Landmark trees join the tile trees here, and tile trees that stand on a landmark are left out.
const tileTrees = v.streamer.trees.bind(v.streamer)
const kept = new WeakMap<Float32Array, Float32Array>()
const thin = (t: Float32Array) => {
  let k = kept.get(t)
  if (!k) {
    const out: number[] = []
    for (let i = 0; i < t.length; i += 6)
      if (!onLandmark(t[i + 1], t[i + 3])) out.push(...t.subarray(i, i + 6))
    k = new Float32Array(out)
    kept.set(t, k)
  }
  return k
}
v.streamer.trees = function* () {
  for (const t of tileTrees()) yield thin(t)
  for (const d of v.streamer.landmarks) if (d.trees?.length) yield d.trees
}
const cam = v.camera
let yaw = 0
let pitch = 0
const aim = () => cam.rotation.set(pitch, yaw, 0, 'YXZ')

/** Puts the camera at x, z and height y (above ground or water when up is true), facing tx, ty, tz. */
function look(
  x: number,
  y: number,
  z: number,
  tx: number,
  ty: number,
  tz: number,
  up = false,
  fov = 60
) {
  const ground = Math.max(
    v.ground.at(x, z),
    v.world.shoreAt(x, z) < 0 ? v.world.waterLevel(x, z) : -1e9
  )
  cam.position.set(x, up ? ground + y : y, z)
  cam.fov = fov
  cam.updateProjectionMatrix()
  yaw = Math.atan2(x - tx, z - tz)
  pitch = Math.atan2(ty - cam.position.y, Math.hypot(tx - x, tz - z))
  aim()
}

const solids = v.streamer.landmarks.map(d => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(d.solid.pos, 3))
  g.setIndex(new THREE.BufferAttribute(d.solid.index, 1))
  g.computeBoundingSphere()
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
})
const wires = solids.map(s => {
  const w = new THREE.LineSegments(
    new THREE.WireframeGeometry(s.geometry),
    new THREE.LineBasicMaterial({ color: 0xff2266 })
  )
  w.visible = false
  v.scene.add(w)
  return w
})
const ray = new THREE.Raycaster()
const down = new THREE.Vector3(0, -1, 0)
/** Heights of every collision surface under a point, highest first, ending with the ground. */
function drop(x: number, z: number) {
  ray.set(new THREE.Vector3(x, 2000, z), down)
  return [
    ...ray.intersectObjects(solids).map(h => +h.point.y.toFixed(2)),
    +v.ground.at(x, z).toFixed(2)
  ]
}

const nav = document.getElementById('places') as HTMLElement
for (const d of v.streamer.landmarks) {
  const b = document.createElement('button')
  b.textContent = d.name
  b.onclick = () => {
    const g = v.ground.at(d.x, d.z)
    look(d.x - 70, g + 45, d.z - 70, d.x, g + 10, d.z)
  }
  nav.append(b)
}

// L swaps every landmark to its coarse mesh, to judge how it looks from far away.
const swaps = v.streamer.landmarks.flatMap(d => {
  const mesh = v.streamer.group.children.find(
    (c): c is THREE.Mesh => c instanceof THREE.Mesh && c.position.x === d.x && c.position.z === d.z
  )
  return mesh && d.lod ? [{ mesh, full: mesh.geometry, coarse: toGeometry(d.lod) }] : []
})
function coarse(on: boolean) {
  for (const s of swaps) s.mesh.geometry = on ? s.coarse : s.full
}
let far = false

const keys = new Set<string>()
window.addEventListener('keydown', e => {
  keys.add(e.code)
  if (e.code === 'KeyL') {
    far = !far
    coarse(far)
  }
  if (e.code === 'KeyC') for (const w of wires) w.visible = !w.visible
})
window.addEventListener('keyup', e => keys.delete(e.code))
canvas.addEventListener('pointermove', e => {
  if (!e.buttons) return
  yaw -= e.movementX * 0.004
  pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.004))
  aim()
})
window.addEventListener('resize', () => v.resize())

const first = v.streamer.landmarks[0]
if (first) look(-190, 25, 40, first.x, 615, first.z, true)
Object.assign(window, { v, look, drop, wires, coarse })

const move = new THREE.Vector3()
let last = performance.now()
function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  const k = (keys.has('ShiftLeft') ? 160 : 30) * dt
  move.set(
    Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
    0,
    Number(keys.has('KeyS')) - Number(keys.has('KeyW'))
  )
  move.applyQuaternion(cam.quaternion)
  move.y += Number(keys.has('KeyE')) - Number(keys.has('KeyQ'))
  cam.position.addScaledVector(move, k)
  v.focus.copy(cam.position)
  v.render(dt)
  status.textContent = `${cam.position.x.toFixed(0)}, ${cam.position.y.toFixed(1)}, ${cam.position.z.toFixed(0)}`
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
