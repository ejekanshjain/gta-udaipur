import { beforeAll, expect, mock, test } from 'bun:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { Animal } from '../animals'
import type { Game } from './game'
import { MOUNTS, RIDABLE, type Ridable } from './mounts'
import { GROUP } from './physics'

// The controller code listens to the browser window, which tests don't have.
mock.module('./gamepad', () => ({ rumble: () => {}, padInUse: () => false }))
const { Riding } = await import('./riding')
const H = 1 / 60

beforeAll(() => RAPIER.init())

/** The real riding code on flat, open ground, with every other part of the game silent. */
function saddle(kind: Ridable) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = H
  const block = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
    const shape = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z)
    world.createCollider(shape.setCollisionGroups(GROUP.world), body)
    world.step()
  }
  block(0, -1, 0, 4000, 1, 4000)
  const none = () => {}
  const down = new Set<string>()
  const input = { moveX: 0, moveY: 0, held: (b: string) => down.has(b), hit: () => false }
  const person = {
    ride: none,
    lookAt: none,
    stop: none,
    play: none,
    root: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  }
  const g = {
    saves: { add: none },
    physics: { world },
    ray: new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }),
    stats: { [`bond_${kind}`]: 1 },
    animals: { all: [] },
    crowd: { all: [] },
    fleet: { all: [] },
    fauna: { keep: none, owner: () => null, keepers: { taken: none } },
    time: 0,
    later: none,
    missions: { active: null },
    police: { stars: 0 },
    economy: { seat: 1 },
    notify: none,
    input,
    sound: { play: none, animals: { play: none } },
    camera: { jolt: none },
    world: { shoreAt: () => 999, waterLevel: () => -1e9, nearestRoad: () => null },
    ground: { at: () => 0 },
    surface: () => 0,
    solidAt: () => false,
    combat: { arm: none, current: 'fists', oneHanded: false },
    player: {
      pos: new THREE.Vector3(),
      person,
      frozen: false,
      aiming: false,
      state: 'riding',
      hurtAt: -99,
      knock: none,
      hurt: none
    }
  }
  const beast = {
    kind,
    size: 1,
    position: new THREE.Vector3(),
    heading: 0,
    kneeling: 0,
    dead: false,
    steerBy: none,
    cry: none,
    behave: none,
    anchor: (_: number, at: readonly number[], p: THREE.Vector3) => p.set(0, at[1], 0)
  }
  const ride = new Riding(g as unknown as Game)
  ride.board(beast as unknown as Animal)
  // Straight into the saddle, past the climb.
  const inner = ride as unknown as {
    climb: () => void
    place: () => void
    phase: string
    pose: null
    heading: number
    speed: number
    pos: THREE.Vector3
  }
  inner.climb()
  inner.phase = 'ride'
  inner.pose = null
  const press = (seconds: number, x: number, y: number, ...buttons: string[]) => {
    input.moveX = x
    input.moveY = y
    down.clear()
    for (const b of buttons) down.add(b)
    for (let i = 0; i < Math.round(seconds / H); i++) {
      g.time += H
      ride.control(H)
      ride.step(H)
      world.step()
      ride.update(H, 1)
      if (!ride.beast) return
      beast.position.copy(inner.pos)
      beast.heading = inner.heading
      inner.place()
    }
  }
  return { ride, inner, press, block }
}

for (const kind of RIDABLE) {
  test(`${kind}: answers the keys at once and straightens when you let go`, () => {
    const { inner, press } = saddle(kind)
    press(2, 0, 1)
    expect(inner.speed).toBeGreaterThan(MOUNTS[kind].trot * 0.95)
    press(0.9, 1, 1)
    // Right is a smaller heading.
    expect(-inner.heading * 57.3).toBeGreaterThan(35)
    press(0.3, 0, 1)
    const after = inner.heading
    press(1, 0, 1)
    expect(Math.abs(inner.heading - after) * 57.3).toBeLessThan(1)
  })

  test(`${kind}: S stops it and then steps it straight back`, () => {
    const { inner, press } = saddle(kind)
    press(2, 0, 1, 'sprint')
    press(1.5, 0, -1)
    const from = inner.pos.z
    const heading = inner.heading
    press(1.5, 0, -1)
    expect(inner.pos.z).toBeLessThan(from - 0.6)
    expect(inner.heading).toBeCloseTo(heading, 3)
  })

  test(`${kind}: turns along a wall instead of stopping at it`, () => {
    const { ride, inner, press, block } = saddle(kind)
    inner.heading = -0.8
    block(-5, 2, 0, 0.5, 4, 200)
    press(6, 0, 1)
    expect(ride.beast).not.toBeNull()
    expect(inner.pos.z).toBeGreaterThan(9)
  })
}
