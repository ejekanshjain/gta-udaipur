import { beforeAll, describe, expect, test } from 'bun:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { GROUP } from '../game/physics'
import type { Copter } from './air'
import { Frame } from './body'
import type { Model, Part } from './models'
import { SPECS, TUNING } from './specs'
import type { Input, VehicleKind } from './types'
import { Vehicle } from './vehicle'
import { Bike, Wheels } from './wheels'

const H = 1 / 60
const idle: Input = {
  throttle: 0,
  steer: 0,
  handbrake: false,
  up: 0,
  pitch: 0,
  roll: 0,
  yaw: 0,
  boost: false
}
const wheel = (name: string, x: number, z: number, r: number): Part => ({
  name,
  pivot: [x, r, z],
  box: [x - 0.1, 0, z - r, x + 0.1, r * 2, z + r]
})
const CAR = [
  wheel('wheelFL', 0.7, 1.3, 0.3),
  wheel('wheelFR', -0.7, 1.3, 0.3),
  wheel('wheelRL', 0.7, -1.3, 0.3),
  wheel('wheelRR', -0.7, -1.3, 0.3)
]
const BIKE = [wheel('wheelF', 0, 0.7, 0.32), wheel('wheelR', 0, -0.7, 0.32)]

/** A bare vehicle on an endless plane, tilted when slope is above 0. */
function rig(kind: VehicleKind, slope = 0) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = H
  const q = { x: Math.sin(-slope / 2), y: 0, z: 0, w: Math.cos(slope / 2) }
  const floor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setRotation(q))
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(4000, 1, 4000)
      .setTranslation(0, -1, 0)
      .setCollisionGroups(GROUP.world),
    floor
  )
  const spec = SPECS[kind]
  const t = TUNING[kind]
  const { x, y, z } = spec.size
  const inertia = {
    x: (spec.mass * (y * y + z * z)) / 12,
    y: (spec.mass * (x * x + z * z)) / 12,
    z: (spec.mass * (x * x + y * y)) / 12
  }
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setRotation(q)
      .setAdditionalMassProperties(spec.mass, { x: 0, y: t.mass, z: 0 }, inertia, {
        x: 0,
        y: 0,
        z: 0,
        w: 1
      })
  )
  const frame = new Frame(body, spec.mass, inertia)
  const Kind = spec.class === 'bike' ? Bike : Wheels
  const sim = new Kind(
    world,
    { ground: () => 0, water: () => Number.NEGATIVE_INFINITY },
    frame,
    t,
    spec.topSpeed,
    spec.class === 'bike' ? BIKE : CAR,
    t.mass
  )
  const run = (seconds: number, input: Partial<Input> = {}) => {
    for (let i = 0; i < seconds / H; i++) {
      frame.read()
      if (!body.isSleeping() || input.throttle) sim.step(H, { ...idle, ...input }, false, 0)
      world.step()
    }
    frame.read()
  }
  return { sim, frame, body, run }
}

beforeAll(() => RAPIER.init())

describe('driving', () => {
  test('a car reaches its top speed and no more', () => {
    const { frame, run } = rig('sedan')
    run(40, { throttle: 1 })
    expect(frame.speed).toBeGreaterThan(SPECS.sedan.topSpeed * 0.93)
    expect(frame.speed).toBeLessThan(SPECS.sedan.topSpeed * 1.04)
  })

  test('braking from 60 km/h stops a car in a believable distance', () => {
    const { frame, body, run } = rig('hatch')
    run(0.5)
    body.setLinvel({ x: 0, y: 0, z: 60 / 3.6 }, true)
    const from = body.translation().z
    run(3, { throttle: -1 })
    const long = body.translation().z - from
    expect(long).toBeGreaterThan(10)
    expect(long).toBeLessThan(24)
    expect(Math.abs(frame.speed)).toBeLessThan(9)
  })

  test('an idle bus stays put on a steep hill and goes to sleep', () => {
    const { body, run } = rig('bus', 0.24)
    run(1)
    const from = body.translation()
    run(5)
    const to = body.translation()
    expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeLessThan(0.05)
    expect(body.isSleeping()).toBe(true)
  })

  test('steering right turns towards -x', () => {
    for (const kind of ['sedan', 'bullet', 'auto'] as const) {
      const { body, run } = rig(kind)
      run(3, { throttle: 0.6 })
      run(1.2, { throttle: 0.2, steer: 1 })
      expect(body.translation().x).toBeLessThan(-0.5)
    }
  })

  test('a bike leans into a turn and stands back up', () => {
    const { sim, run } = rig('bullet')
    run(4, { throttle: 0.7 })
    run(1, { throttle: 0.3, steer: -0.8 })
    expect((sim as Bike).lean).toBeGreaterThan(0.3)
    run(1.5, { throttle: 0.3 })
    expect(Math.abs((sim as Bike).lean)).toBeLessThan(0.05)
  })
})

/** A whole vehicle over an endless plane, with an optional lake on top. */
function whole(kind: VehicleKind, y: number, o: { water?: number; solid?: boolean } = {}) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = H
  if (o.solid !== false)
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(4000, 1, 4000)
        .setTranslation(0, -1, 0)
        .setCollisionGroups(GROUP.world)
    )
  const { x, y: h, z } = SPECS[kind].size
  const v = new Vehicle(
    world,
    {
      ground: () => 0,
      water: () => o.water ?? Number.NEGATIVE_INFINITY,
      solid: () => o.solid !== false
    },
    kind,
    {
      box: [-x / 2, 0, -z / 2, x / 2, h, z / 2],
      parts: SPECS[kind].class === 'bike' ? BIKE : CAR,
      lods: [],
      lamps: []
    },
    0,
    1,
    0,
    0,
    y,
    0,
    0,
    'rest'
  )
  v.mode = 'driven'
  const run = (seconds: number, throttle = 0) => {
    for (let i = 0; i < seconds / H; i++) {
      v.input.throttle = throttle
      v.step(H)
      world.step()
      v.smooth(1)
    }
  }
  return { v, run }
}

describe('mishaps', () => {
  test('a car floats for a moment, then drowns and sinks', () => {
    const { v, run } = whole('hatch', 5.5, { water: 6 })
    run(3, 1)
    expect(v.drowned).toBe(true)
    expect(v.engineOn).toBe(false)
    expect(v.position.y).toBeGreaterThan(3.5)
    run(9, 1)
    expect(v.position.y).toBeLessThan(0.6)
  })

  test('a vehicle never falls through a street that has no collision yet', () => {
    const { v, run } = whole('sedan', 0.2, { solid: false })
    run(5, 1)
    expect(v.position.y).toBeGreaterThan(-0.1)
  })

  test('a jump landing on two wheels keeps the rider on', () => {
    const { v, run } = whole('scooter', 2)
    run(2)
    expect(v.fallen).toBe(false)
    expect(v.health).toBeGreaterThan(0.9)
  })
})

test('every vehicle seats a driver whose hands reach the controls', () => {
  for (const spec of Object.values(SPECS)) {
    const seat = spec.seats[0].pos
    for (const hand of [spec.hands.l, spec.hands.r]) {
      expect(hand.distanceTo(seat)).toBeGreaterThan(0.25)
      expect(hand.distanceTo(seat)).toBeLessThan(0.85)
    }
  }
})

test('a rotor winds down after the pilot leaves, even once the helicopter sleeps', () => {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = H
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(400, 1, 400).setTranslation(0, -1, 0).setCollisionGroups(GROUP.world)
  )
  const env = { ground: () => 0, water: () => Number.NEGATIVE_INFINITY }
  const model = { box: [-1, 0, -5, 1, 3, 5], parts: [], lods: [], lamps: [] } as unknown as Model
  const v = new Vehicle(world, env, 'heli', model, 0, 1, 0, 0, 0.1, 0, 0, 'rest')
  const run = (seconds: number) => {
    for (let i = 0; i < seconds / H; i++) {
      v.step(H)
      world.step()
      v.smooth(1)
    }
  }
  v.mode = 'driven'
  run(4)
  expect((v.sim as Copter).spool).toBeGreaterThan(0.8)
  v.mode = 'rest'
  run(9)
  expect((v.sim as Copter).spool).toBe(0)
})
