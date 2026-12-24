import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { HOOKS } from '../src/game/physics'
import { ACTIONS, type Action, People, type Person } from '../src/people'
import { LAYER } from '../src/render/shadows'

/** One thing that can happen to a person. Forces match what the game sends. */
interface Scene {
  /** The attacker's move, and what it does when it meets the target. */
  move?: Action
  /** Direction the blow travels and its strength. The target faces +z. */
  force?: [x: number, y: number, z: number, strength: number]
  velocity?: [number, number, number]
  bone?: string
  dead?: boolean
  /** Staggers instead of falling, with a power from 0 to 1. */
  stagger?: number
  zone?: 'head' | 'chest' | 'gut'
  /** Vehicle speed in km/h. */
  car?: number
  roof?: number
  /** Thrown by a bike or an animal, with the velocity as the throw. */
  spill?: boolean
  slope?: number
  wall?: number
  /** Gets up again after this many seconds. */
  up?: number
  /** Walks the target sideways, forward, or back on guard. */
  guard?: [x: number, z: number]
  /** Jumps while moving at this speed, from a ledge this high. */
  jump?: [speed: number, ledge: number]
  /** Throws left, right, and a kick at the game's pace, sliding forward to reach a target that reels away. */
  combo?: boolean
  /** Climbs a wall this high. */
  climb?: number
}

const SCENES: Record<string, Scene> = {
  punch: { move: 'punchR', force: [0, 0, -1, 95], stagger: 0.35, zone: 'head' },
  punchHeavy: { move: 'punchR', force: [0, 0, -1, 95], stagger: 1, zone: 'head' },
  gut: { move: 'punchL', force: [0, 0, -1, 95], stagger: 0.7, zone: 'gut' },
  fromBack: { move: 'punchR', force: [0, 0, 1, 95], stagger: 0.8, zone: 'chest' },
  fromLeft: { move: 'punchR', force: [-1, 0, 0, 95], stagger: 0.8, zone: 'head' },
  fromRight: { move: 'punchR', force: [1, 0, 0, 95], stagger: 0.8, zone: 'chest' },
  knockout: { move: 'punchR', force: [0, 0.35, -1, 95] },
  kick: { move: 'kick', force: [0, 0.35, -1, 180] },
  lathi: { move: 'swing', force: [-1, 0.35, -0.3, 180] },
  behind: { move: 'punchR', force: [0, 0.35, 1, 95] },
  chest: { force: [0, 0, -1, 130], dead: true },
  head: { force: [0, 0, -1, 130], dead: true, bone: 'head' },
  backshot: { force: [0.2, 0, 1, 130], dead: true },
  wounded: { force: [0, 0, -1, 130] },
  car30: { force: [0, 0.32, 1, 540], car: 30 },
  car60: { force: [1, 0.32, 0, 945], car: 60 },
  car60front: { force: [0, 0.32, -1, 945], car: 60 },
  car25: { force: [1, 0.32, 0, 430], car: 25 },
  car45: { force: [1, 0.32, 0, 775], car: 45 },
  car70: { force: [1, 0.32, 0, 900], car: 70 },
  bike30: { force: [0, 0.55, 1, 380], velocity: [0, 0, 8], spill: true, up: 1.4 },
  bike60: { force: [0, 0.55, 1, 500], velocity: [0, 0, 14], spill: true },
  camel: { force: [1, 0.78, 0, 145], velocity: [2.6, 3.2, 1.5], roof: 1.6, spill: true },
  blast: { force: [1, 1, 0.2, 420] },
  roof: { force: [0, 0.35, 1, 180], roof: 6 },
  drop: { force: [0, -1, 0, 60], velocity: [0, -10, 2], roof: 0.3 },
  slope: { force: [0, 0.35, -1, 180], slope: 0.25 },
  wall: { force: [0, 0.35, -1, 180], wall: 0.75 },
  upBack: { force: [0, 0.35, -1, 120], up: 2.2 },
  upFront: { force: [0, 0.35, 1, 120], up: 2.2 },
  guard: { guard: [0, 0] },
  strafe: { guard: [1, 0] },
  retreat: { guard: [0, -1] },
  combo: { combo: true },
  hop: { jump: [0, 0] },
  runJump: { jump: [5, 0] },
  jogJump: { jump: [3, 0] },
  leapDown: { jump: [3.5, 3] },
  climbLow: { climb: 1.1 },
  climbHigh: { climb: 2.1 }
}

const SOLID = (0x0001 << 16) | 0xffff
const VEHICLE = (0x0002 << 16) | 0xffff
const STEP = 1 / 60

/**
 * Draws one row of frames per scene, as a film strip. Query parameters: scenes=punch,kick, cam=side|game, gap=milliseconds,
 * cols, w, h, start and seconds to skip, look, seed. Physics runs in fixed steps, so a strip never depends on frame rate.
 */
export async function falls(q: URLSearchParams) {
  const num = (k: string, d: number) => Number(q.get(k) ?? d)
  const w = num('w', 260)
  const h = num('h', 230)
  const cols = num('cols', 14)
  const gap = num('gap', 60) / 1000
  for (const id of ['panel', 'info']) document.getElementById(id)?.remove()
  document.body.style.cssText = 'overflow:auto;margin:0;background:#111'
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    reversedDepthBuffer: true,
    preserveDrawingBuffer: true
  })
  renderer.setSize(w, h)
  renderer.shadowMap.enabled = true
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  await RAPIER.init()
  const people = await People.load()
  const target = q.get('look') ?? 'shirt_2'
  await people.preload([target, 'veer'])
  const names =
    q.get('scenes') === 'all' || !q.has('scenes')
      ? Object.keys(SCENES)
      : (q.get('scenes') ?? '').split(',')
  const page = document.createElement('canvas')
  page.width = w * cols
  page.height = h * names.length
  document.body.append(page)
  const g = page.getContext('2d') as CanvasRenderingContext2D
  const report: Record<string, string> = {}

  for (const [row, name] of names.entries()) {
    const s = SCENES[name]
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0xa9bccb)
    scene.add(new THREE.HemisphereLight(0xcfe2ff, 0xa08a6c, 2))
    const sun = new THREE.DirectionalLight(0xffe9cc, 3.4)
    sun.position.set(5, 9, 6)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.normalBias = 0.02
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 })
    sun.shadow.camera.layers.enable(LAYER.shade)
    scene.add(sun, sun.target, people.group)
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    world.timestep = STEP
    const mat = new THREE.MeshStandardMaterial({ color: 0xa79a86, roughness: 1 })
    const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, tilt = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat)
      m.position.set(x, y, z)
      m.rotation.x = tilt
      m.receiveShadow = m.castShadow = true
      scene.add(m)
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(sx / 2, sy / 2, sz / 2)
          .setTranslation(x, y, z)
          .setRotation(m.quaternion)
          .setFriction(0.9)
          .setCollisionGroups(SOLID)
      )
    }
    const tilt = Math.atan(s.slope ?? 0)
    box(0, -Math.cos(tilt) * 0.5, -Math.sin(tilt) * 0.5, 80, 1, 80, -tilt)
    const grid = new THREE.GridHelper(40, 40, 0x7e7362, 0x8a7e6c)
    grid.rotation.x = -tilt
    grid.position.y = 0.004
    scene.add(grid)
    const roof = s.roof ?? 0
    if (roof > 1) box(0, roof / 2, -4.6, 6, roof, 9.4)
    if (s.wall) box(0, 1.5, -s.wall - 0.2, 6, 3, 0.4)
    const ground = (_: number, z: number) => (roof > 1 && z < 0.1 ? roof : 0) + z * Math.tan(tilt)
    people.ground = ground
    const ledge = s.jump?.[1] ?? 0
    if (ledge) box(0, ledge / 2, -3, 4, ledge, 8)
    if (s.climb) box(0, s.climb / 2, 2.5, 4, s.climb, 4)
    if (ledge) people.ground = (_, z) => (z < 1 ? ledge : 0)
    if (s.climb) people.ground = (_, z) => (z > 0.5 ? (s.climb ?? 0) : 0)
    let vy = 0
    let air = false

    const p = people.create(target, num('seed', 0.3))
    p.root.position.y = roof > 1 ? roof : roof
    p.locomote(s.jump?.[0] ?? 0)
    const dir = new THREE.Vector3(
      ...((s.force?.slice(0, 3) ?? [0, 0, -1]) as [number, number, number])
    ).normalize()
    const flat = dir.clone().setY(0)
    if (flat.lengthSq() < 1e-4) flat.set(0, 0, 1)
    flat.normalize()
    let attacker: Person | null = null
    if (s.move) {
      attacker = people.create('veer', 0.4)
      attacker.root.position.copy(flat).multiplyScalar(s.move === 'swing' ? -1.35 : -1.05)
      attacker.root.position.y = ground(0, attacker.root.position.z)
      attacker.root.rotation.y = Math.atan2(flat.x, flat.z)
      attacker.guard = true
      if (s.move === 'swing') {
        const stick = new THREE.Mesh(
          new THREE.CylinderGeometry(0.016, 0.016, 1.15, 8)
            .rotateX(Math.PI / 2)
            .translate(0, 0.01, 0.38),
          new THREE.MeshStandardMaterial({ color: 0xb98d52 })
        )
        attacker.hold(stick)
      }
    }
    let car: { body: RAPIER.RigidBody; mesh: THREE.Object3D; speed: number } | null = null
    if (s.car) {
      const mesh = new THREE.Group()
      const paint = new THREE.MeshStandardMaterial({ color: 0x8a2f35, roughness: 0.5 })
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 3.7), paint)
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.55, 1.8).translate(0, 0.57, -0.4),
        paint
      )
      mesh.add(hull, cabin)
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased()
          .setTranslation(-flat.x * 4, 0.55, -flat.z * 4)
          .setRotation(
            new THREE.Quaternion().setFromAxisAngle(
              new THREE.Vector3(0, 1, 0),
              Math.atan2(flat.x, flat.z)
            )
          )
      )
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.8, 0.3, 1.85).setCollisionGroups(VEHICLE),
        body
      )
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.7, 0.28, 0.9)
          .setTranslation(0, 0.57, -0.4)
          .setCollisionGroups(VEHICLE),
        body
      )
      scene.add(mesh)
      car = { body, mesh, speed: s.car / 3.6 }
    }
    if (s.guard) p.guard = true
    let foe: Person | null = null
    const combo: [Action, number][] = [
      ['punchL', 0.1],
      ['punchR', 0.52],
      ['kick', 0.94]
    ]
    let swung = 0
    let landed = 0
    if (s.combo) {
      foe = people.create('kurta_1', 0.4)
      foe.root.position.z = 1.9
      foe.root.rotation.y = Math.PI
      p.guard = true
    }

    const camera = new THREE.PerspectiveCamera(q.get('cam') === 'game' ? 62 : 34, w / h, 0.05, 200)
    const hips = new THREE.Vector3()
    const focus = new THREE.Vector3(0, roof > 1 ? roof * 0.55 : s.jump ? 1.1 : 0.75, 0)
    const from = attacker?.root.position.clone() ?? flat.clone().multiplyScalar(-3)
    const place = () => {
      hips.copy(p.position)
      if (q.get('cam') === 'game') {
        // Over the attacker's shoulder, as the player sees it.
        camera.position.set(
          from.x - flat.x * 3.3 - flat.z * 0.45,
          (roof > 1 ? roof : 0) + 2.05,
          from.z - flat.z * 3.3 + flat.x * 0.45
        )
        camera.lookAt(from.x + flat.x * 6, camera.position.y - 1.5, from.z + flat.z * 6)
      } else {
        const side = new THREE.Vector3(flat.z, 0, -flat.x)
        const far = s.climb ? 7.5 : s.jump?.[1] ? 10 : roof > 1 ? 13 : s.car ? 8.5 : num('far', 5.2)
        const chase = s.jump || foe ? 0.3 : s.car || roof > 1 ? 0.12 : 0.03
        focus.x += (hips.x - focus.x) * chase
        focus.z += (hips.z - focus.z) * chase
        if (s.jump?.[1]) focus.y = 2.4
        if (s.climb) focus.y = s.climb * 0.5 + 0.9
        camera.position.copy(focus).addScaledVector(side, far)
        camera.position.y += 0.55
        camera.lookAt(focus.x, focus.y, focus.z)
      }
      camera.updateMatrixWorld()
    }

    const lead = s.move ? (ACTIONS[s.move].contact ?? 0.18) + 0.06 : 0.06
    const wait = s.car ? (4 - 1.95) / (s.car / 3.6) : lead
    let clock = 0
    let frame = 0
    let moved = false
    let hit = false
    let slide = 0
    let length = 0
    let shift = 0
    const spent = { up: false, still: 0 }
    const run = () => {
      if (attacker && !moved && clock >= wait - (ACTIONS[s.move as Action].contact ?? 0.18)) {
        moved = true
        attacker.play(s.move as Action)
      }
      if (!hit && s.force && clock >= wait) {
        hit = true
        const v = new THREE.Vector3(...(s.velocity ?? [0, 0, 0]))
        if (s.stagger) {
          length = p.stagger(dir.clone(), s.stagger, s.zone)
          shift = 0.25 + 0.55 * s.stagger
        } else
          p.ragdoll(
            world,
            v,
            {
              bone: s.bone ?? 'spine',
              force: dir.clone().multiplyScalar(s.force[3]),
              ...(car && { car: { speed: car.speed, out: 1, by: car.body.handle } }),
              ...(s.spill && { spill: -1 })
            },
            s.dead
          )
      }
      if (length && slide < 1 && !foe) {
        // The game moves the root back while the person staggers.
        const next = Math.min(1, slide + STEP / length)
        const ease = (t: number) => 1 - (1 - t) ** 2
        p.root.position.addScaledVector(flat, shift * (ease(next) - ease(slide)))
        slide = next
      }
      if (s.guard) {
        p.root.position.x += s.guard[0] * STEP
        p.root.position.z += s.guard[1] * STEP
        p.locomote(Math.hypot(...s.guard) * Math.sign(s.guard[1] || 1))
      }
      if (foe) {
        const next = combo[swung]
        if (next && clock >= next[1]) {
          p.play(next[0])
          swung++
        }
        const last = combo[swung - 1]
        const contact = last ? last[1] + (ACTIONS[last[0]].contact ?? 0.18) : 0
        if (last && clock < contact + 0.12) {
          const reach = last[0] === 'kick' ? 1.1 : 0.82
          const gap = foe.root.position.z - p.root.position.z - reach
          p.root.position.z += Math.max(-1.5 * STEP, Math.min(7 * STEP, gap))
        }
        if (last && landed < swung && clock >= contact) {
          landed = swung
          if (last[0] === 'kick')
            foe.ragdoll(world, new THREE.Vector3(), {
              bone: 'spine',
              force: new THREE.Vector3(0, 34, 138)
            })
          else {
            length = foe.stagger(new THREE.Vector3(0, 0, 1), 0.4)
            slide = 0
          }
        }
        if (length && slide < 1 && !foe.ragdolling) {
          const step = Math.min(1, slide + STEP / length)
          foe.root.position.z += 0.52 * (1 - (1 - step) ** 2 - (1 - (1 - slide) ** 2))
          slide = step
        }
      }
      if (s.jump) {
        // The same take-off speed and gravity as the hero.
        const [speed] = s.jump
        const at = p.root.position
        const floor = people.ground?.(0, at.z) ?? 0
        if (clock > 0.1 && !hit) {
          hit = air = true
          vy = 4.9
          p.play('jump')
        }
        p.locomote(speed)
        at.z += speed * STEP
        if (air || at.y > floor + 0.05) {
          vy -= 13.5 * STEP
          at.y += vy * STEP
          if (vy < -6 && !p.playing('fall')) p.play('fall', { loop: true })
          if (at.y <= floor) {
            at.y = floor
            air = false
            p.play('land')
          }
        } else at.y = floor
      }
      if (s.climb && clock > 0.1) {
        const time = 0.3 + s.climb * 0.26
        if (!hit) {
          hit = true
          p.play('climb', { rate: 1 / time })
        }
        const k = Math.min(1, (clock - 0.1) / time)
        const over = Math.max(0, (k - 0.45) / 0.55)
        p.root.position.y = s.climb * (1 - (1 - Math.min(1, k / 0.72)) ** 2)
        p.root.position.z = 0.84 * over * over
        if (k >= 1 && !spent.up) {
          spent.up = true
          p.stop('climb')
        }
      }
      if (s.up && hit && !spent.up && clock > wait + s.up) {
        spent.up = true
        p.recover()
      }
      if (car) {
        if (clock > wait) car.speed = Math.max(0, car.speed - 7 * STEP)
        const t = car.body.translation()
        car.body.setNextKinematicTranslation({
          x: t.x + flat.x * car.speed * STEP,
          y: t.y,
          z: t.z + flat.z * car.speed * STEP
        })
        world.step(undefined, HOOKS)
        car.mesh.position.copy(car.body.translation() as THREE.Vector3)
        car.mesh.quaternion.copy(car.body.rotation() as THREE.Quaternion)
      } else world.step(undefined, HOOKS)
      scene.updateMatrixWorld()
      place()
      people.update(STEP, camera)
      clock += STEP
      frame++
    }
    await new Promise(done => setTimeout(done))
    // Let idle poses settle before the clock starts.
    if (ledge) p.root.position.set(0, ledge, -2.2)
    for (let i = 0; i < 30; i++) {
      scene.updateMatrixWorld()
      place()
      people.update(STEP, camera)
    }
    for (let c = 0; c < cols; c++) {
      const until = num('start', 0) + c * gap
      while (clock < until - 1e-4) run()
      scene.updateMatrixWorld()
      place()
      renderer.render(scene, camera)
      g.drawImage(renderer.domElement, c * w, row * h, w, h)
      if (c === 0) {
        g.fillStyle = '#fff'
        g.font = '14px system-ui'
        g.fillText(name, 6, row * h + 16)
      }
    }
    const at = p.position
    report[name] =
      `${Math.hypot(at.x, at.z).toFixed(2)} m away after ${clock.toFixed(1)}s, ${frame} steps`
    p.dispose()
    attacker?.dispose()
    foe?.dispose()
    world.free()
  }
  renderer.dispose()
  Object.assign(window, { sheetReady: true, report })
  await new Promise(() => {})
}
