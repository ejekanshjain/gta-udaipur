/**
 * Test page for src/animals. Query parameters:
 * scene=line|street|walk|flock|slope, kind=cow, mode=still, seed=1, from=degrees, high=radians, dist=metres, at=x,y,z,
 * hour=16.5, speed=1 (time scale), n=count, heading=degrees. Drag to orbit and scroll to zoom.
 */
import * as THREE from 'three'
import { type Animal, type AnimalKind, Animals } from '../src/animals'
import { Output } from '../src/render/output'
import { patch } from '../src/render/shared'
import { Sky } from '../src/render/sky'

const q = new URLSearchParams(location.search)
const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const num = (k: string, d: number) => Number(q.get(k) ?? d)
const canvas = el<HTMLCanvasElement>('view')
const renderer = new THREE.WebGLRenderer({
  canvas,
  reversedDepthBuffer: true,
  powerPreference: 'high-performance'
})
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.info.autoReset = false
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(num('fov', 30), 1, 0.12, 40000)
const output = new Output(renderer, 0)
const sky = await Sky.load(scene, renderer)
sky.hour = num('hour', 15.8)
sky.setShadow(2048, 26)

const slope = q.get('scene') === 'slope' ? 0.22 : 0
/** The test ground sits at the height and distance of a real street, so precision problems show up. */
const base = new THREE.Vector3(q.has('far') ? 21000 : 0, 598, q.has('far') ? 8000 : 0)
const ground = (x: number, z: number) =>
  base.y + (x - base.x) * slope + (slope ? Math.sin((z - base.z) * 0.9) * 0.12 : 0)
const lake = q.get('kind') === 'duck' && !q.has('dry')

const paint = document.createElement('canvas')
paint.width = paint.height = 512
const g = paint.getContext('2d') as CanvasRenderingContext2D
const px = g.createImageData(512, 512)
for (let i = 0; i < px.data.length; i += 4) {
  const v = 128 + (Math.random() - 0.5) * 30
  px.data.set([v * 1.02, v * 0.99, v * 0.94, 255], i)
}
g.putImageData(px, 0, 0)
const road = new THREE.CanvasTexture(paint)
road.colorSpace = THREE.SRGBColorSpace
road.wrapS = road.wrapT = THREE.RepeatWrapping
road.repeat.set(37, 37)
road.anisotropy = 8
const flat = new THREE.PlaneGeometry(120, 120, 120, 120).rotateX(-Math.PI / 2)
const p = flat.attributes.position
for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i) + base.x, p.getZ(i) + base.z) - base.y)
flat.computeVertexNormals()
const mat = new THREE.MeshStandardMaterial(
  lake ? { color: 0x24403c, roughness: 0.12 } : { map: road, roughness: 0.95 }
)
patch(mat, 'animals-floor')
const floor = new THREE.Mesh(flat, mat)
floor.position.copy(base)
floor.receiveShadow = true
scene.add(floor)

const animals = await Animals.load()
animals.setWorld({
  ground: (x, z) => ground(x, z) - (lake ? 2 : 0),
  water: () => (lake ? base.y : Number.NEGATIVE_INFINITY),
  blocked: (x, z) => Math.hypot(x - base.x, z - base.z) > 55,
  parked: () => false
})
scene.add(animals.group)

const KINDS: AnimalKind[] = [
  'cow',
  'buffalo',
  'horse',
  'donkey',
  'pig',
  'cat',
  'camel',
  'elephant',
  'goat',
  'dog',
  'langur',
  'peacock',
  'duck'
]
const view = q.get('scene') ?? 'line'
const kind = (q.get('kind') ?? 'cow') as AnimalKind
const mode = (q.get('mode') ?? 'still') as Parameters<Animal['behave']>[0]
const seed = num('seed', 1)
const facing = THREE.MathUtils.degToRad(num('heading', 0))
const cast: Animal[] = []
const threats = new Float32Array(32 * 3)
let threatCount = 0
const add = (k: AnimalKind, x: number, z: number, h: number, s: number, m = mode) => {
  const a = animals.create(k, base.x + x, base.z + z, h, s)
  a.behave(m)
  cast.push(a)
  return a
}
const goals: THREE.Vector3[] = []
const flocks = [] as ReturnType<Animals['flock']>[]
if (view === 'line' || view === 'slope') {
  const n = num('n', 1)
  for (let i = 0; i < n; i++) add(kind, (i - (n - 1) / 2) * num('gap', 2), 0, facing, seed + i)
} else if (view === 'all') {
  let x = -11
  for (const k of KINDS) {
    const w = { elephant: 4, camel: 3, horse: 2.4, cow: 2.2, buffalo: 2.4 }[k as string] ?? 1.3
    add(k, x + w / 2, 0, facing, seed)
    x += w
  }
} else if (view === 'walk') {
  // Walks around a large circle, so the steps show turns as well.
  const goal = new THREE.Vector3()
  goals.push(goal)
  const a = add(kind, 0, 0, facing, seed)
  a.behave('follow', goal)
  const lead = num('lead', 2.2)
  Object.assign(window, { walker: a })
  setInterval(() => {}, 1e6)
  onTick(() => {
    const h = facing + (q.has('circle') ? performance.now() / 6000 : 0)
    goal.set(
      a.position.x + Math.sin(h) * (a.radius + 0.9 + lead),
      a.position.y,
      a.position.z + Math.cos(h) * (a.radius + 0.9 + lead)
    )
  })
} else if (view === 'street') {
  const list: [AnimalKind, number][] = [
    ['cow', 9],
    ['dog', 6],
    ['goat', 5],
    ['buffalo', 2],
    ['camel', 1],
    ['horse', 1],
    ['elephant', 1]
  ]
  let i = 0
  for (const [k, n] of list)
    for (let j = 0; j < n; j++) {
      const a = i * 2.4
      const r = 3 + Math.sqrt(i) * 3.2
      add(k, Math.sin(a) * r, Math.cos(a) * r, a * 1.7, seed + i * 3, 'wander')
      i++
    }
  flocks.push(animals.flock(base.x + 4, base.z + 6, 60), animals.flock(base.x - 9, base.z + 2, 60))
} else if (view === 'flock') flocks.push(animals.flock(base.x, base.z, num('n', 60)))

const ticks: (() => void)[] = []
function onTick(f: () => void) {
  setTimeout(() => ticks.push(f))
}

let from = THREE.MathUtils.degToRad(num('from', 55))
let high = num('high', 0.14)
let dist = num('dist', 7)
const look = new THREE.Vector3(
  ...((q.get('at') ?? '0,0.8,0').split(',').map(Number) as [number, number, number])
)
canvas.addEventListener('pointermove', e => {
  if (!e.buttons) return
  from -= e.movementX * 0.008
  high = Math.max(-0.05, Math.min(1.5, high + e.movementY * 0.006))
})
canvas.addEventListener('wheel', e => {
  dist *= e.deltaY > 0 ? 1.1 : 0.9
})
const resize = () => {
  const dpr = Math.min(devicePixelRatio, 1.5)
  renderer.setPixelRatio(dpr)
  renderer.setSize(innerWidth, innerHeight, false)
  output.resize(innerWidth * dpr, innerHeight * dpr, num('samples', 4))
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()

const fill = (id: string, list: string[], value: string) => {
  const s = el<HTMLSelectElement>(id)
  s.append(...list.map(v => new Option(v, v, false, v === value)))
  s.onchange = () => {
    q.set(id, s.value)
    location.search = q.toString()
  }
}
fill('scene', ['line', 'all', 'walk', 'slope', 'street', 'flock'], view)
fill('kind', KINDS, kind)
fill('mode', ['still', 'idle', 'wander', 'lie', 'flee'], mode)

/** A pretend car that crosses the scene. */
let car = -1
el('scare').onclick = () => {
  car = 0
}

const spot = new THREE.Vector3()
let last = performance.now()
let cost = 0
const pace = num('speed', 1)
/** Advances the scene by dt seconds and draws it. Tests call this directly for repeatable frames. */
function frame(dt: number, draw = true) {
  for (const f of ticks) f()
  threatCount = 0
  if (car >= 0) {
    car += dt
    threats.set([base.x - 25 + car * 12, base.z + 1.5, 12], 0)
    threatCount = 1
    if (car > 5) car = -1
  }
  const lead = view === 'walk' ? cast[0].position : base
  spot.copy(look).add(lead)
  camera.position.set(
    spot.x + Math.sin(from) * Math.cos(high) * dist,
    spot.y + Math.sin(high) * dist,
    spot.z + Math.cos(from) * Math.cos(high) * dist
  )
  camera.lookAt(spot)
  camera.updateMatrixWorld()
  if (view === 'walk')
    floor.position.set(Math.round(lead.x / 20) * 20, floor.position.y, Math.round(lead.z / 20) * 20)
  animals.update(dt, camera, threats, threatCount)
  cost += (animals.cost - cost) * 0.05
  if (!draw) return
  sky.update(spot)
  sky.mesh.position.copy(camera.position)
  sky.refreshReflections()
  renderer.info.reset()
  output.render(scene, camera, sky.exposure)
}
/** Holds the page still so a test can step it. */
let held = q.has('hold')
renderer.setAnimationLoop(() => {
  const now = performance.now()
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  if (held) return
  frame(dt * pace)
  el('info').textContent =
    `${animals.all.size} animals, ${cost.toFixed(2)} ms, ${renderer.info.render.calls} draw calls, ${(renderer.info.render.triangles / 1000).toFixed(0)}k triangles`
})
Object.assign(window, {
  animals,
  cast,
  camera,
  THREE,
  frame,
  flocks,
  run(seconds: number, rate = 60) {
    held = true
    for (let i = 0; i < seconds * rate; i++) frame(1 / rate, false)
    frame(1 / rate)
  },
  aim(a: number, h: number, d: number, x = look.x, y = look.y, z = look.z) {
    from = THREE.MathUtils.degToRad(a)
    high = h
    dist = d
    look.set(x, y, z)
  },
  setCar(on: boolean) {
    car = on ? 0 : -1
  },
  stats: () => ({ cost, last: animals.cost, ...renderer.info.render }),
  ready: true
})
