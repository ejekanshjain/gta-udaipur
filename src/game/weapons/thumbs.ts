import * as THREE from 'three'
import { type Attachment, IDS, type Paint, type WeaponId } from './data'
import { weaponModel } from './models'

const W = 320
const H = 160
const COLS = 5
const urls = new Map<string, string>()
let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene | null = null

const keyOf = (id: WeaponId, fitted: readonly Attachment[], paint: Paint) =>
  `${id}|${[...fitted].sort()}|${paint}`

type Wanted = { id: WeaponId; fitted: readonly Attachment[]; paint: Paint }

/** Draws weapons side on into one texture, then cuts it into pictures for the interface. */
function draw(list: Wanted[]) {
  if (!renderer) return
  if (!scene) {
    scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight('#fff6e8', '#8a7f9c', 3.4))
    const key = new THREE.DirectionalLight('#fff2dc', 4.5)
    key.position.set(1.4, 2.2, 0.6)
    scene.add(key)
  }
  const rows = Math.ceil(list.length / COLS)
  const cols = Math.min(COLS, list.length)
  const target = new THREE.WebGLRenderTarget(W * cols, H * rows, { samples: 4 })
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10)
  const old = {
    target: renderer.getRenderTarget(),
    color: renderer.getClearColor(new THREE.Color()),
    alpha: renderer.getClearAlpha(),
    clear: renderer.autoClear
  }
  renderer.setRenderTarget(target)
  renderer.setClearColor('#000000', 0)
  renderer.clear()
  renderer.autoClear = false
  const box = new THREE.Box3()
  const size = new THREE.Vector3()
  const mid = new THREE.Vector3()
  list.forEach(({ id, fitted, paint }, i) => {
    if (id === 'fists' || !renderer || !scene) return
    const m = weaponModel(id, fitted, paint, true)
    scene.add(m)
    box.setFromObject(m)
    box.getSize(size)
    box.getCenter(mid)
    // Small things fill less of the frame, so a pistol looks smaller than a rifle.
    const half = Math.max(size.z / 2, size.y, 0.14 + size.z * 0.14) * 1.08
    camera.left = -half
    camera.right = half
    camera.top = half * (H / W)
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    // From the right side, muzzle to the right.
    camera.position.set(mid.x - 3, mid.y + 0.35, mid.z)
    camera.lookAt(mid)
    target.viewport.set((i % COLS) * W, Math.floor(i / COLS) * H, W, H)
    target.scissor.copy(target.viewport)
    target.scissorTest = true
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    m.removeFromParent()
  })
  const data = new Uint8Array(target.width * target.height * 4)
  renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, data)
  renderer.setRenderTarget(old.target)
  renderer.setClearColor(old.color, old.alpha)
  renderer.autoClear = old.clear
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const x = canvas.getContext('2d') as CanvasRenderingContext2D
  const cell = x.createImageData(W, H)
  list.forEach((w, i) => {
    const [cx, cy] = [(i % COLS) * W, Math.floor(i / COLS) * H]
    for (let y = 0; y < H; y++)
      for (let q = 0; q < W; q++) {
        const from = ((cy + H - 1 - y) * target.width + cx + q) * 4
        const to = (y * W + q) * 4
        for (let k = 0; k < 3; k++) cell.data[to + k] = 255 * (data[from + k] / 255) ** (1 / 2.2)
        cell.data[to + 3] = data[from + 3]
      }
    x.putImageData(cell, 0, 0)
    urls.set(keyOf(w.id, w.fitted, w.paint), canvas.toDataURL())
  })
  target.dispose()
}

/** Draws every plain weapon once, behind the loading screen. */
export function drawThumbs(r: THREE.WebGLRenderer) {
  renderer = r
  draw(IDS.filter(id => id !== 'fists').map(id => ({ id, fitted: [], paint: 'plain' as const })))
}

/** A picture of a weapon as it looks with these parts and paint. Empty until the game has loaded. */
export function thumb(id: WeaponId, fitted: readonly Attachment[] = [], paint: Paint = 'plain') {
  const k = keyOf(id, fitted, paint)
  if (!urls.has(k)) draw([{ id, fitted, paint }])
  return urls.get(k) ?? ''
}
