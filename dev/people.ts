/**
 * Test gallery for src/people. Query parameters:
 * view=gallery|close|walk|act|strip|dolls|seats|arms|portrait|falls, look=id,id, action=name, upper=1, speed=1.4, stairs=1, variant=2, gear=safa;shades, from=degrees, face=1, dist=metres.
 *
 * view=portrait frames faces like the game's dialogue shots, with its sky and colour grade. Rows are looks and columns are
 * angles: angles=0,40,90, hours=13,17.6,21, dist=1.7, fov=34, w and h for the cell size, mood=happy, talk=1, y=height of the shot.
 */
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { Combat } from '../src/game/combat'
import type { WeaponId } from '../src/game/store'
import { ACTIONS, type Action, People, type Person } from '../src/people'
import type { Seat } from '../src/people/seats'
import { LAYER } from '../src/render/shadows'
import { falls } from './people.falls'
import { portraits } from './people.portrait'

const q = new URLSearchParams(location.search)
if (q.get('view') === 'portrait') await portraits(q)
if (q.get('view') === 'falls') await falls(q)
const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const renderer = new THREE.WebGLRenderer({ antialias: true, reversedDepthBuffer: true })
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.95
document.body.prepend(renderer.domElement)

const scene = new THREE.Scene()
scene.background = new THREE.Color(0xa9bccb)
scene.add(new THREE.HemisphereLight(0xcfe2ff, 0xa08a6c, 1.7))
const sun = new THREE.DirectionalLight(0xffe9cc, 3.6)
sun.position.set(6, 11, 9)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.02
sun.shadow.bias = -0.0004
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 0.5, far: 50 })
// People cast their shadows from stand-ins on their own layer.
sun.shadow.camera.layers.set(LAYER.shade)
scene.add(sun, sun.target)
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: 0xa79a86, roughness: 1 })
)
floor.receiveShadow = true
scene.add(floor, new THREE.GridHelper(40, 40, 0x8a7e6c, 0x988c7a))
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 500)

const people = await People.load()
scene.add(people.group)
const all = people.all
const view = q.get('view') ?? 'gallery'
const ids = q.get('look')?.split(',') ?? all
const tick: ((dt: number) => void)[] = []
const cast: Person[] = []
let frozen = false

function orbit(target: THREE.Vector3, distance: number, spin = false) {
  let a = THREE.MathUtils.degToRad(Number(q.get('from') ?? 20))
  let h = Number(q.get('high') ?? 0.12)
  let d = Number(q.get('dist') ?? distance)
  addEventListener('pointermove', e => {
    if (!e.buttons) return
    a -= e.movementX * 0.008
    h = Math.max(-0.4, Math.min(1.4, h + e.movementY * 0.006))
  })
  addEventListener('wheel', e => {
    d *= e.deltaY > 0 ? 1.1 : 0.9
  })
  // Lets a filming script move the camera: a point to look at, then the distance.
  Object.assign(window, {
    look(x: number, y: number, z: number, far = d) {
      target.set(x, y, z)
      d = far
    }
  })
  tick.push(dt => {
    if (spin) a += dt * 0.4
    camera.position.set(
      target.x + Math.sin(a) * Math.cos(h) * d,
      target.y + Math.sin(h) * d,
      target.z + Math.cos(a) * Math.cos(h) * d
    )
    camera.lookAt(target)
  })
}

const add = (id: string, x: number, z: number, seed?: number) => {
  const p = people.create(id, seed)
  p.root.position.set(x, 0, z)
  cast.push(p)
  return p
}

if (view === 'gallery') {
  const cols = Number(q.get('cols') ?? Math.min(ids.length, 10))
  ids.forEach((id, i) => {
    add(
      id,
      ((i % cols) - (cols - 1) / 2) * 0.95,
      -Math.floor(i / cols) * 1.7,
      Number(q.get('seed') ?? 0.13 + i * 0.37)
    )
  })
  orbit(
    new THREE.Vector3(0, 0.95, -((Math.ceil(ids.length / cols) - 1) * 1.7) / 2),
    3 + cols * 0.95
  )
} else if (view === 'close') {
  const face = q.has('face')
  ids.forEach((id, i) => {
    const p = add(
      id,
      (i - (ids.length - 1) / 2) * (face ? 0.42 : 0.9),
      0,
      Number(q.get('seed') ?? 0.4)
    )
    if (q.has('action')) p.play(q.get('action') as Action, { upper: q.has('upper') })
    // variant=2 picks a colour choice. gear=safa,shades;murki puts one set on each look.
    if (q.has('variant')) p.dress(id, Number(q.get('variant')))
    // cut=side,rajput,henna;back,beard picks a haircut, a beard, and a dye. mehndi=3 draws henna.
    const cut = q.get('cut')?.split(';')[i]?.split(',')
    if (cut) p.trim('veer_cuts', cut[0], cut[1], cut[2])
    if (q.has('mehndi')) p.mehndi = Number(q.get('mehndi'))
    const pieces = q.get('gear')?.split(';')[i]?.split(',')
    if (pieces)
      p.accessorise(`${id.split('_')[0]}_gear`, {
        pieces,
        cloth: q.get('cloth') ?? undefined,
        covered: /mewari|leheriya|safa|amarshahi|gwala/.test(pieces.join())
      })
  })
  orbit(new THREE.Vector3(0, face ? Number(q.get('y') ?? 1.62) : 0.9, 0), face ? 1.1 : 4.2)
} else if (view === 'act') {
  const names = (q.get('action')?.split(',') ?? Object.keys(ACTIONS)) as Action[]
  const cols = Number(q.get('cols') ?? 8)
  names.forEach((a, i) => {
    const p = add(
      ids[i % ids.length],
      ((i % cols) - (cols - 1) / 2) * 1.5,
      -Math.floor(i / cols) * 2.6,
      0.3
    )
    p.locomote(Number(q.get('speed') ?? 0))
    const go = () => p.play(a, { upper: q.has('upper'), onDone: () => setTimeout(go, 500) })
    go()
  })
  orbit(new THREE.Vector3(0, 0.9, (-Math.floor((names.length - 1) / cols) * 2.6) / 2), 13)
} else if (view === 'strip') {
  // One row per action, with later moments to the right.
  const names = (q.get('action') ?? 'walk').split(',')
  const cols = Number(q.get('cols') ?? 9)
  const span = Number(q.get('span') ?? 1.2)
  await people.preload(ids)
  frozen = true
  names.forEach((a, row) => {
    for (let i = 0; i < cols; i++) {
      const p = add(
        ids[row % ids.length],
        (i - (cols - 1) / 2) * Number(q.get('gap') ?? 1.1),
        -row * Number(q.get('rows') ?? 2.2),
        0.3
      )
      p.root.rotation.y = THREE.MathUtils.degToRad(Number(q.get('turn') ?? 60))
      p.root.updateMatrixWorld()
      if (a in ACTIONS) p.play(a as Action, { upper: q.has('upper') })
      if (q.has('target'))
        p.lookAt(
          new THREE.Vector3(...(q.get('target') ?? '').split(',').map(Number)).add(p.root.position)
        )
      // A clip name shows that clip alone at its own pace, one cycle across the row.
      const clip = people.clips.list[a]
      const own = clip?.stride ? (clip.stride * clip.fps) / (clip.n - 1) : 0
      if (own) p.gait = { walk: a, pace: own, run: a }
      const v = Number(
        q.get('speed') ??
          (a in ACTIONS ? 0 : own || { walk: 1.4, run: 3.1, sprint: 5.8, slow: 0.8 }[a])
      )
      p.locomote(own ? v * 0.999 : v)
      p.detail(3)
      const start = a in ACTIONS ? 0.02 : 1.5
      const length = own && !q.has('span') ? (clip.n - 1) / clip.fps : span
      for (let t = 0; t <= start + (i / cols) * length; t += 1 / 60) p.animate(1 / 60)
    }
  })
  orbit(new THREE.Vector3(0, 0.9, -(names.length - 1) * 1.1), cols * 1.15 + 2)
} else if (view === 'walk') {
  const n = Number(q.get('n') ?? 40)
  await people.preload(ids)
  if (q.has('stairs')) {
    // Ghat steps along the way, with a ramp back down.
    const height = (z: number) => {
      const t = (((z + 8) % 14) + 14) % 14
      return t < 4 ? Math.floor(t / 0.4) * 0.16 : t < 9 ? 1.6 : Math.max(0, 1.6 - (t - 9) * 0.32)
    }
    people.ground = (_, z) => height(z)
    const mat = new THREE.MeshStandardMaterial({ color: 0xb9aa92, roughness: 1 })
    for (let z = -22; z < 8; z += 0.1) {
      const h = height(z + 0.05)
      const slab = new THREE.Mesh(new THREE.BoxGeometry(14, h + 0.02, 0.1), mat)
      slab.position.set(0, h / 2 - 0.01, z + 0.05)
      slab.receiveShadow = true
      scene.add(slab)
    }
    tick.push(() => {
      for (const p of cast)
        p.root.position.y += (height(p.root.position.z) - p.root.position.y) * 0.25
    })
  }
  for (let i = 0; i < n; i++) {
    const p = add(ids[i % ids.length], (i % 8) * 1.4 - 5, -Math.floor(i / 8) * 2.4, i * 0.37)
    const v = Number(q.get('speed') ?? 0.7 + ((i * 0.37) % 1) * 1.1)
    p.root.rotation.y = q.has('side') ? Math.PI / 2 : 0
    p.locomote(v)
    tick.push(dt => {
      p.root.translateZ(v * dt)
      if (p.root.position.z > 6) p.root.position.z -= 14
      if (p.root.position.x > 7) p.root.position.x -= 14
    })
  }
  orbit(new THREE.Vector3(0, 0.8, -2), 13)
} else if (view === 'seats') {
  const seats: Seat[] = ['car', 'passenger', 'auto', 'bike', 'pillion', 'boat']
  seats.forEach((s, i) => {
    const p = add(ids[i % ids.length], (i - 2.5) * 1.3, 0, 0.3)
    p.root.position.y = 0.55
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.1, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x334455 })
    )
    box.position.set((i - 2.5) * 1.3, 0.5, 0)
    scene.add(box)
    p.pose(
      s,
      s === 'passenger' || s === 'pillion'
        ? undefined
        : { l: new THREE.Vector3(0.2, 0.33, 0.5), r: new THREE.Vector3(-0.2, 0.33, 0.5) }
    )
  })
  orbit(new THREE.Vector3(0, 0.9, 0), 8)
} else if (view === 'arms') {
  // One row per weapon. The first half of a row carries it, and the rest aim at target=x,y,z.
  const guns = (q.get('gun') ?? 'pistol,smg,shotgun,lathi').split(',') as WeaponId[]
  const armoury = { models: new Map() } as unknown as Combat
  const cols = Number(q.get('cols') ?? 4)
  const at = (q.get('target') ?? '0,1.5,20').split(',').map(Number)
  guns.forEach((gun, row) => {
    for (let i = 0; i < cols; i++) {
      const p = add(ids[(row * cols + i) % ids.length], (i - (cols - 1) / 2) * 1.3, -row * 1.9, 0.3)
      p.root.rotation.y = THREE.MathUtils.degToRad(Number(q.get('turn') ?? 0))
      Combat.prototype.arm.call(armoury, p, `${row}-${i}`, gun)
      p.locomote(i % 2 ? Number(q.get('speed') ?? 1.4) : 0)
      if (i >= cols / 2) {
        const aim = new THREE.Vector3(at[0], at[1], at[2]).applyAxisAngle(
          new THREE.Vector3(0, 1, 0),
          p.root.rotation.y
        )
        p.lookAt(aim.add(p.root.position))
        if (gun !== 'lathi') p.play('aim', { upper: true })
        else p.play('swing')
        if (q.has('fire')) setInterval(() => p.play('shoot', { upper: true }), 400)
      }
    }
  })
  orbit(new THREE.Vector3(0, 1.1, (-(guns.length - 1) * 1.9) / 2), 7)
} else if (view === 'dolls') {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = 1 / 60
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(50, 1, 50).setTranslation(0, -1, 0).setCollisionGroups(0xffff_ffff)
  )
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(1, 0.25, 1)
      .setTranslation(2, 0.25, 0)
      .setCollisionGroups(0xffff_ffff)
  )
  const step = new THREE.Mesh(
    new THREE.BoxGeometry(2, 0.5, 2),
    new THREE.MeshStandardMaterial({ color: 0x887766 })
  )
  step.position.set(2, 0.25, 0)
  scene.add(step)
  ids.slice(0, 6).forEach((id, i) => {
    const p = add(id, (i - 2.5) * 1.1, i === 4 ? 1.5 : 0, 0.3)
    if (i === 3) p.root.position.y = 1.5
    p.locomote(i)
    setTimeout(
      () =>
        p.ragdoll(world, new THREE.Vector3(0, i === 5 ? 4 : 0, i), {
          bone: i % 2 ? 'spine' : 'head',
          force: new THREE.Vector3(i * 8 - 20, 10, -30)
        }),
      600
    )
    setTimeout(() => p.recover(), Number(q.get('up') ?? 4000))
  })
  let left = 0
  tick.push(dt => {
    left = Math.min(left + dt, 0.1)
    while (left >= 1 / 60) {
      world.step()
      left -= 1 / 60
    }
  })
  orbit(new THREE.Vector3(0, 0.7, 0), 9)
}

const fill = (id: string, list: string[], value: string | null, key: string) => {
  const s = el<HTMLSelectElement>(id)
  s.append(...list.map(v => new Option(v, v, false, v === value)))
  s.onchange = () => {
    q.set(key, s.value)
    location.search = q.toString()
  }
}
fill(
  'view',
  ['gallery', 'close', 'portrait', 'falls', 'act', 'strip', 'walk', 'arms', 'seats', 'dolls'],
  view,
  'view'
)
fill('look', all, q.get('look'), 'look')
const pick = el<HTMLSelectElement>('action')
pick.append(new Option('No action', ''), ...Object.keys(ACTIONS).map(a => new Option(a, a)))
pick.onchange = () => {
  for (const p of cast) {
    p.stop()
    if (pick.value) p.play(pick.value as Action, { upper: el<HTMLInputElement>('upper').checked })
  }
}
el<HTMLInputElement>('speed').oninput = e => {
  for (const p of cast) p.locomote(Number((e.target as HTMLInputElement).value))
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
})

let last = performance.now()
let cost = 0
renderer.setAnimationLoop(() => {
  const now = performance.now()
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  for (const f of tick) f(dt)
  camera.updateMatrixWorld()
  scene.updateMatrixWorld()
  if (!frozen) people.update(dt, camera)
  renderer.render(scene, camera)
  cost += (people.cost - cost) * 0.03
  el('info').textContent =
    `${cast.length} people, ${cost.toFixed(2)} ms animation, ${renderer.info.render.calls} draw calls, ${(renderer.info.render.triangles / 1000).toFixed(0)}k triangles`
})
Object.assign(window, {
  people,
  cast,
  camera,
  scene,
  renderer,
  THREE,
  stats: () => ({ cost, ...renderer.info.render })
})
