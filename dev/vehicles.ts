/**
 * Showroom and test ground for src/vehicles. Query parameters:
 * view=drive|show|yard, kind=sedan, hour=16.5, from=degrees, high=radians, dist=metres, look=height, x=21000 for the far edge of the map,
 * inside=1 for the driver's view, doors=1, crew=1 to seat people, colour=hex, lights=1.
 * Drive with WASD and Space, Shift to boost, R and F to climb, and the arrow keys to pitch and roll. window.api is for scripts.
 */
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { GROUP, Physics } from '../src/game/physics'
import { Output } from '../src/render/output'
import { patch, shared } from '../src/render/shared'
import { Sky } from '../src/render/sky'
import { Fleet, SPECS, type Vehicle, type VehicleKind } from '../src/vehicles'

const q = new URLSearchParams(location.search)
const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const num = (k: string, d: number) => Number(q.get(k) ?? d)
const view = q.get('view') ?? 'drive'
const OX = num('x', 0)
const OY = 600
const renderer = new THREE.WebGLRenderer({
  antialias: false,
  reversedDepthBuffer: true,
  powerPreference: 'high-performance'
})
renderer.setPixelRatio(1)
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
document.body.prepend(renderer.domElement)
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(
  num('fov', view === 'drive' ? 60 : 32),
  innerWidth / innerHeight,
  0.1,
  5000
)
camera.layers.enable(1)
const output = new Output(renderer, 4)
output.scale = num('scale', 1)
output.occlusion = q.has('ao')
output.resize(innerWidth, innerHeight)
const [sky, physics] = await Promise.all([
  Sky.load(scene, renderer),
  Physics.create(),
  Fleet.load()
])
sky.hour = num('hour', 16.5)
sky.setShadow(2048, view === 'drive' ? 45 : 14)
sky.sun.shadow.bias = -0.00004
shared.uLamps.value = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
shared.uLamps.value.needsUpdate = true

/** Test ground: flat tarmac, a hill, loose gravel, kerbs, a jump, and a lake. */
const lake = (x: number) => x > 130
const height = (x: number, z: number) => {
  let h = 0
  if (x > 40 && x < 90)
    h +=
      26 *
      THREE.MathUtils.smoothstep(z, 20, 170) *
      THREE.MathUtils.smoothstep(x, 40, 46) *
      (1 - THREE.MathUtils.smoothstep(x, 84, 90))
  if (x > 120) h -= 6 * THREE.MathUtils.smoothstep(x, 120, 142)
  if (x > -8 && x < -2 && z > 60 && z < 72) h += (z - 60) * 0.16
  return h
}
const ground = (x: number, z: number) => OY + height(x - OX, z)
const water = (x: number, z: number) => (lake(x - OX) && Math.abs(z) < 480 ? OY - 1 : -Infinity)
const gravel = (x: number) => x - OX < -40
{
  const [nx, nz] = [220, 320]
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3)
  const col = new Float32Array(pos.length)
  const index = new Uint32Array(nx * nz * 6)
  const c = new THREE.Color()
  let k = 0
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const x = -260 + (i / nx) * 640
      const z = -480 + (j / nz) * 960
      const o = (i * (nz + 1) + j) * 3
      pos.set([x, height(x, z), z], o)
      c.set(x < -40 ? '#a98f68' : x > 118 ? '#8b7a58' : '#6d6964').multiplyScalar(
        0.92 + 0.08 * Math.sin(i * 12.9 + j * 4.1)
      )
      col.set([c.r, c.g, c.b], o)
      if (i < nx && j < nz) {
        const a = i * (nz + 1) + j
        index.set([a, a + 1, a + nz + 1, a + 1, a + nz + 2, a + nz + 1], k)
        k += 6
      }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  g.computeVertexNormals()
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 })
  patch(m, 'dev-ground', {
    fragmentHead:
      'float dn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1,311.7)), dot(i+vec2(1,0), vec2(127.1,311.7)), dot(i+vec2(0,1), vec2(127.1,311.7)), dot(i+1.0, vec2(127.1,311.7)))) * 43758.5); return mix(mix(h.x,h.y,f.x), mix(h.z,h.w,f.x), f.y); }',
    map: 'vec2 gp = mod(vWorld.xz, 512.0); diffuseColor.rgb *= 0.72 + 0.3 * dn(gp * 34.0) + 0.16 * dn(gp * 2.1); vec2 gl = abs(fract(gp / vec2(10.0)) - 0.5); if (max(gl.x, gl.y) > 0.494) diffuseColor.rgb *= 1.35;'
  })
  const mesh = new THREE.Mesh(g, m)
  mesh.position.set(OX, OY, 0)
  mesh.receiveShadow = true
  scene.add(mesh)
  const world = new Float32Array(pos.length)
  for (let i = 0; i < pos.length; i += 3) world.set([pos[i] + OX, pos[i + 1] + OY, pos[i + 2]], i)
  physics.addStatic('ground', { pos: world, index } as Parameters<typeof physics.addStatic>[1])
  const lakeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 960).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: '#2c4a4f',
      roughness: 0.08,
      transparent: true,
      opacity: 0.88
    })
  )
  lakeMesh.position.set(OX + 260, OY - 1, 0)
  scene.add(lakeMesh)
  const kerb = new THREE.MeshStandardMaterial({ color: '#c9c4b8', roughness: 0.9 })
  for (const [x, z, w, d, h] of [
    [14, 40, 6, 0.4, 0.15],
    [14, 46, 6, 4, 0.18],
    [24, 40, 0.5, 60, 0.9]
  ]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h * 2, d), kerb)
    b.position.set(OX + x, OY, z)
    b.castShadow = b.receiveShadow = true
    scene.add(b)
    const body = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(OX + x, OY, z)
    )
    physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(w / 2, h, d / 2).setCollisionGroups(GROUP.world),
      body
    )
  }
}

const fleet = new Fleet(physics.world, { ground, water, firm: x => (gravel(x) ? 0 : 1) })
scene.add(fleet.group)
const kinds = Object.keys(SPECS) as VehicleKind[]
const pickKind = (q.get('kind') ?? 'sedan') as VehicleKind
for (const k of kinds)
  el<HTMLSelectElement>('kind').add(new Option(SPECS[k].name, k, false, k === pickKind))
const go = (k: string, v: string) => {
  q.set(k, v)
  location.search = q.toString()
}
el('kind').onchange = e => go('kind', (e.target as HTMLSelectElement).value)
el<HTMLSelectElement>('hour').value = q.get('hour') ?? '16.5'
el('hour').onchange = e => go('hour', (e.target as HTMLSelectElement).value)

const color = q.has('colour') ? Number.parseInt(q.get('colour') as string, 16) : undefined
const cars: Vehicle[] = []
const boat = (k: VehicleKind) => SPECS[k].class === 'boat'
let me: Vehicle
if (view === 'yard') {
  let x = 0
  let row = 0
  for (const k of kinds) {
    const w = SPECS[k].size.x + 0.9
    if (x + w > 21) {
      x = 0
      row++
    }
    cars.push(fleet.spawn(k, OX - 10 + x + w / 2, OY, -row * 11.5, 0))
    x += w
  }
  me = cars[0]
} else {
  const x = OX + (boat(pickKind) && view === 'drive' ? 200 : 0)
  me = fleet.spawn(pickKind, x, OY, view === 'show' ? 0 : -40, 0, {
    mode: view === 'show' ? 'rest' : 'driven',
    color
  })
}
if (q.has('train')) fleet.addTrain(OX + 8, OY, 20, 0, 3)
if (q.has('lights'))
  for (const v of fleet.all) Object.assign(v, { lights: true, engineOn: true, siren: true })
if (q.has('doors')) for (let i = 0; i < me.spec.seats.length; i++) me.openDoor(i, true)
const crew: { p: import('../src/people').Person; seat: number }[] = []
let people: import('../src/people').People | null = null
if (q.has('crew')) {
  people = await (await import('../src/people')).People.load()
  scene.add(people.group)
  me.spec.seats.slice(0, num('crew', 9)).forEach((s, seat) => {
    const p = (people as import('../src/people').People).create(
      (people as import('../src/people').People).all[seat % 6],
      seat
    )
    // People measure hands from the cushion, and specs give them in body space.
    const { l, r } = me.spec.hands
    p.pose(s.pose, seat ? undefined : { l: l.clone().sub(s.pos), r: r.clone().sub(s.pos) })
    crew.push({ p, seat })
  })
}

const keys = new Set<string>()
addEventListener('keydown', e => keys.add(e.code))
addEventListener('keyup', e => keys.delete(e.code))
let angle = THREE.MathUtils.degToRad(num('from', 35))
let high = num('high', 0.2)
let dist = num('dist', 0)
addEventListener('pointermove', e => {
  if (!e.buttons) return
  angle -= e.movementX * 0.008
  high = THREE.MathUtils.clamp(high + e.movementY * 0.006, -0.2, 1.5)
})
addEventListener('wheel', e => {
  dist *= e.deltaY > 0 ? 1.1 : 0.9
})
const read = () => {
  const on = (a: string, b: string) => (keys.has(a) ? 1 : 0) - (keys.has(b) ? 1 : 0)
  Object.assign(me.input, {
    throttle: on('KeyW', 'KeyS'),
    steer: on('KeyD', 'KeyA'),
    handbrake: keys.has('Space'),
    boost: keys.has('ShiftLeft'),
    up: on('KeyR', 'KeyF'),
    pitch: on('ArrowDown', 'ArrowUp'),
    roll: on('ArrowRight', 'ArrowLeft')
  })
}
const chase = new THREE.Vector3()
const T = new THREE.Vector3()
const E = new THREE.Vector3()
const S = new THREE.Matrix4()
let manual = false
let physicsMs = 0
let drawMs = 0
let fps = 60

function look(dt: number) {
  if (q.has('inside')) {
    const s = me.spec.seats[num('inside', 0)] ?? me.spec.seats[0]
    E.copy(s.pos)
      .add(T.set(0, 0.72, 0.02))
      .applyQuaternion(me.quaternion)
      .add(me.position)
    camera.position.copy(E)
    camera.quaternion
      .copy(me.quaternion)
      .multiply(
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(-0.12 - high * 0.0, Math.PI + angle * 0, 0)
        )
      )
    return
  }
  if (view === 'drive') {
    const { distance, height: up } = me.spec.camera
    const h = me.heading
    T.set(
      me.position.x - Math.sin(h) * distance,
      me.position.y + up,
      me.position.z - Math.cos(h) * distance
    )
    chase.lengthSq() ? chase.lerp(T, 1 - Math.exp(-dt * 6)) : chase.copy(T)
    camera.position.copy(chase)
    camera.lookAt(me.position.x, me.position.y + up * 0.55, me.position.z)
    return
  }
  const size = me.spec.size
  const d = dist || (view === 'yard' ? 34 : Math.max(size.z, size.x * 0.8, size.y * 1.6) * 1.9)
  T.set(
    view === 'yard' ? OX : me.position.x,
    OY +
      num('look', view === 'yard' ? 0.5 : size.y * 0.46) +
      (boat(pickKind) ? me.position.y - OY : 0),
    view === 'yard' ? num('z', -26) : me.position.z + num('at', 0)
  )
  camera.position.set(
    T.x + Math.sin(angle) * Math.cos(high) * d,
    T.y + Math.sin(high) * d,
    T.z + Math.cos(angle) * Math.cos(high) * d
  )
  camera.lookAt(T)
}

function frame(dt: number) {
  const a = performance.now()
  const alpha = manual ? 1 : physics.step(dt, h => fleet.step(h))
  const b = performance.now()
  shared.uTime.value += dt
  look(dt)
  camera.updateMatrixWorld()
  sky.update(T.copy(me.position))
  if (view === 'yard') sky.update(T.set(OX, OY, num('z', -26)))
  const c = performance.now()
  fleet.update(dt, alpha, camera, shared.uNight.value)
  drawMs += (performance.now() - c - drawMs) * 0.05
  physicsMs += (b - a - physicsMs) * 0.05
  for (const { p, seat } of crew) {
    me.seatMatrix(seat, S).decompose(p.root.position, p.root.quaternion, E)
    p.animate(dt)
  }
  output.exposure = sky.exposure
  sky.refreshReflections()
  output.render(scene, camera)
}

let last = performance.now()
function tick(now: number) {
  requestAnimationFrame(tick)
  if (manual) return
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
  last = now
  fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05
  if (view === 'drive') read()
  frame(dt)
  el('info').textContent =
    `${me.spec.name}   ${(me.speed * 3.6).toFixed(0)} km/h   gear ${me.gear}   rpm ${(me.rpm * 100).toFixed(0)}%   slip ${me.slip.toFixed(2)}   health ${(me.health * 100).toFixed(0)}%\n` +
    `${fps.toFixed(0)} fps   physics ${physicsMs.toFixed(2)} ms   update ${drawMs.toFixed(2)} ms   ${output.calls} calls   ${(output.triangles / 1000).toFixed(0)}k triangles`
}
Object.assign(window, {
  api: {
    fleet,
    people,
    physics,
    THREE,
    SPECS,
    OX,
    OY,
    camera,
    output,
    get me() {
      return me
    },
    use(v: Vehicle) {
      me = v
      chase.set(0, 0, 0)
    },
    /** Stops the clock so scripts can step by hand. */
    hold(on: boolean) {
      manual = on
      last = performance.now()
    },
    run(steps: number, each?: (i: number) => void) {
      for (let i = 0; i < steps; i++) {
        each?.(i)
        fleet.step(1 / 60)
        physics.world.step(physics.events)
      }
    },
    draw(dt = 1 / 60) {
      frame(dt)
    }
  }
})
requestAnimationFrame(tick)
