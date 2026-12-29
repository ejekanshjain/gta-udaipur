import { beforeAll, describe, expect, test } from 'bun:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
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

/** The real wheels and size of every model, read from the file the game loads. */
const packed = await Bun.file('public/vehicles/fleet.bin').bytes()
const file = new Uint8Array(Bun.gunzipSync(packed)).buffer
const kinds: Record<string, Pick<Model, 'box' | 'parts'>> = JSON.parse(
  new TextDecoder().decode(new Uint8Array(file, 4, new DataView(file).getUint32(0, true)))
).kinds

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
    // Held any longer, the key drives it backwards.
    run(1.7, { throttle: -1 })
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

  test('a small car pulls away up the steepest street in the city', () => {
    const { frame, run } = rig('alto', 0.4)
    run(0.5)
    run(3, { throttle: 1 })
    expect(frame.speed * 3.6).toBeGreaterThan(25)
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
function whole(
  kind: VehicleKind,
  y: number,
  o: { water?: number; solid?: boolean; firm?: number } = {}
) {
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
      firm: () => o.firm ?? 1,
      water: () => o.water ?? Number.NEGATIVE_INFINITY,
      solid: () => o.solid !== false
    },
    kind,
    {
      box: [-x / 2, 0, -z / 2, x / 2, h, z / 2],
      parts: kinds[kind].parts,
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
  return { v, run, world }
}

/** Keys pressed the way a person drives, on the flat rig, with the throttle holding a set speed. */
function keys(kind: VehicleKind, kmh: number, firm = 1) {
  const { v, run, world } = whole(kind, 0.03, { firm })
  run(0.6)
  v.body.setLinvel({ x: 0, y: 0, z: kmh / 3.6 }, true)
  v.put(0, v.position.y, 0, 0, kmh / 3.6)
  const press = (seconds: number, steer: number, each?: (turn: number) => void) => {
    for (let i = 0; i < Math.round(seconds / H); i++) {
      v.input.steer = steer
      v.input.throttle = Math.max(-1, Math.min(1, (kmh / 3.6 - v.speed) * 1.2))
      v.step(H)
      world.step()
      v.smooth(1)
      // Turning right is positive here.
      each?.(-v.body.angvel().y)
    }
  }
  press(0.6, 0)
  return { v, press, world }
}

describe('steering with keys', () => {
  /** Widest bend in metres at 20, 40, 60, and 100 km/h with the key held. 0 skips a speed the vehicle can't reach. */
  const BENDS: [VehicleKind, number, number, number, number][] = [
    ['auto', 3.5, 11, 0, 0],
    ['erickshaw', 3.7, 0, 0, 0],
    ['escooter', 3, 10, 21, 0],
    ['old800', 5, 11, 24, 74],
    ['alto', 5, 10, 22, 70],
    ['wagon', 5, 10, 22, 70],
    ['omni', 5, 11, 26, 80],
    ['venue', 5, 10, 21, 66],
    ['bolero', 5, 10, 22, 70],
    ['jeep', 5, 11, 26, 80],
    ['scorpio', 5, 10, 22, 70],
    ['scooter', 3, 10, 21, 0],
    ['bullet', 3, 10, 21, 58],
    ['hatch', 5, 9, 18, 62],
    ['taxi', 5, 10, 22, 68],
    ['thar', 5, 10, 22, 72],
    ['fortuner', 5, 9, 21, 65],
    ['sports', 5, 7, 14, 42],
    ['muscle', 5, 10, 21, 66],
    ['tuner', 5, 8, 16, 48],
    ['bus', 6.5, 14, 30, 0],
    ['truck', 6.5, 13, 27, 0],
    ['minibus', 6, 13, 28, 0],
    ['tanker', 7, 14, 30, 0],
    ['digger', 6, 0, 0, 0],
    ['tractor', 5, 0, 0, 0]
  ]
  for (const [kind, ...wide] of BENDS)
    test(`${kind}: a hold builds to a steady bend and a release straightens at once`, () => {
      const slow = SPECS[kind].class === 'heavy'
      for (const [i, kmh] of [20, 40, 60, 100].entries()) {
        if (!wide[i]) continue
        const { v, press } = keys(kind, kmh)
        const turns: number[] = []
        press(1.7, 1, y => turns.push(y))
        const steady = turns.slice(-20).reduce((a, b) => a + b) / 20
        // The first response comes within two frames, and 63% of the full turn within 0.3 s.
        expect(turns[1]).toBeGreaterThan(0.003)
        expect(turns.findIndex(y => y > steady * 0.63) * H).toBeLessThan(slow ? 0.4 : 0.3)
        // It never turns in harder than it can hold, which would feel like a twitch followed by ploughing wide.
        expect(Math.max(...turns) / steady).toBeLessThan(1.2)
        expect(v.speed / steady).toBeLessThan(wide[i])
        const after: number[] = []
        press(1, 0, y => after.push(y))
        expect(Math.min(...after)).toBeGreaterThan(-0.06)
        expect(after[Math.round((slow ? 0.45 : 0.3) / H)]).toBeLessThan(steady * 0.12)
      }
    })

  test('every pedal answers at once', () => {
    // Seconds to 5 km/h, from rest to rolling back, and until the handbrake throws the tail out at 50 km/h.
    const most: [VehicleKind, number, number, number][] = [
      ['alto', 0.2, 0.2, 0.4],
      ['sports', 0.12, 0.15, 0.5],
      ['auto', 0.2, 0.2, 0.4],
      ['bullet', 0.2, 0.2, 0.35],
      ['bus', 0.28, 0.2, 0.8]
    ]
    for (const [kind, go, back, tail] of most) {
      const after = (kmh: number, input: Partial<Input>, done: (v: Vehicle) => boolean) => {
        const { v, world } = keys(kind, kmh)
        Object.assign(v.input, { throttle: 0, steer: 0 }, input)
        for (let i = 1; i < 120; i++) {
          v.step(H)
          world.step()
          v.smooth(1)
          if (done(v)) return i * H
        }
        return 99
      }
      expect(after(0, { throttle: 1 }, v => v.speed > 5 / 3.6)).toBeLessThan(go)
      expect(after(0, { throttle: -1 }, v => v.speed < -0.4)).toBeLessThan(back)
      const slides = (v: Vehicle) => {
        const { x, z } = v.body.linvel()
        return Math.abs(Math.atan2(x, z) - v.heading) > 0.14
      }
      expect(after(50, { steer: 1, handbrake: true }, slides)).toBeLessThan(tail)
    }
  })

  test('a hold of 0.9 s turns you in town, on asphalt and on dirt', () => {
    // Degrees turned with the throttle down, from 30 and from 45 km/h.
    const least: [VehicleKind, number, number][] = [
      ['auto', 52, 40],
      ['scooter', 50, 38],
      ['bullet', 50, 38],
      ['hatch', 52, 36],
      ['erickshaw', 50, 0],
      ['old800', 44, 30],
      ['alto', 46, 32],
      ['wagon', 46, 32],
      ['omni', 42, 28],
      ['scorpio', 44, 30],
      ['minibus', 34, 26],
      ['tanker', 32, 24],
      ['digger', 34, 0],
      ['taxi', 48, 32],
      ['fortuner', 48, 32],
      ['tempo', 45, 30],
      ['bus', 32, 23],
      ['truck', 34, 27],
      ['tractor', 45, 0]
    ]
    for (const [kind, slow, fast] of least)
      for (const firm of [1, 0])
        for (const [kmh, want] of [
          [30, slow],
          [45, fast]
        ]) {
          if (!want) continue
          const { v, press } = keys(kind, kmh, firm)
          press(0.9, 1)
          expect(Math.abs(v.heading) * 57.3).toBeGreaterThan(want)
        }
  })

  test('the auto lifts its inner wheel in a hard turn and always sets it down again', () => {
    const { v, press } = keys('auto', 40)
    let lifted = false
    press(5, 1, () => {
      lifted ||= (v.sim as Wheels).wheels.some(w => !w.touching)
      expect(v.frame.u.y).toBeGreaterThan(0.95)
    })
    expect(lifted).toBe(true)
    press(1, 0)
    expect((v.sim as Wheels).grounded).toBe(3)
  })

  test('a tap of a tenth of a second nudges less the faster you go', () => {
    for (const [kind] of BENDS) {
      let last = 10
      for (const kmh of [20, 40, 60, 80]) {
        if (kmh / 3.6 > SPECS[kind].topSpeed * 0.95) continue
        const { v, press } = keys(kind, kmh)
        press(0.1, 1)
        press(1, 0)
        const nudge = Math.abs(v.heading) * 57.3
        expect(nudge).toBeGreaterThan(0.3)
        expect(nudge).toBeLessThan(last + 0.4)
        last = nudge
      }
    }
  })

  test('full lock at full throttle never spins or tips anything', () => {
    for (const [kind] of BENDS)
      for (const kmh of [30, 60]) {
        const { v, press } = keys(kind, Math.min(kmh, SPECS[kind].topSpeed * 3.4))
        for (const way of [1, -1, 1, -1]) press(0.7, way)
        press(1, 0)
        expect(v.frame.u.y).toBeGreaterThan(0.9)
        const { x, z } = v.body.linvel()
        const along = (x * Math.sin(v.heading) + z * Math.cos(v.heading)) / Math.hypot(x, z)
        expect(along).toBeGreaterThan(0.98)
      }
  })
})

describe('walls and poles from a standstill', () => {
  /** Holds the throttle against a box and returns the seconds until the vehicle has moved 4 m. */
  const push = (kind: VehicleKind, turn: number, x: number, z: number, hx: number, hz: number) => {
    const { v, run, world } = whole(kind, 0.03)
    run(0.6)
    v.put(0, v.position.y, 0, -turn, 0)
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, 4, hz)
        .setTranslation(x, 2, z)
        .setFriction(0.9)
        .setCollisionGroups(GROUP.world)
    )
    for (let t = 0; t < 6; t += H) {
      run(H, 1)
      if (Math.hypot(v.position.x, v.position.z) > 4) return t
    }
    return 99
  }
  for (const kind of [
    'auto',
    'scooter',
    'bullet',
    'hatch',
    'thar',
    'sports',
    'bus',
    'truck'
  ] as const) {
    const { x, z } = SPECS[kind].size
    test(`${kind}: slides along a wall at 50 degrees and past a pole and a corner`, () => {
      const reach = (Math.sin(0.87) * z + Math.cos(0.87) * x) / 2
      expect(push(kind, 0.87, -(reach + 0.55), 0, 0.5, 60)).toBeLessThan(2.8)
      expect(push(kind, 0, x * 0.18, z / 2 + 0.3, 0.12, 0.12)).toBeLessThan(3.4)
      expect(push(kind, 0, x * 0.25 + 3, z / 2 + 3.2, 3, 3)).toBeLessThan(3)
    })
  }
})

describe('mishaps', () => {
  test('brushing a wall at 30 degrees costs little speed and throws nobody', () => {
    for (const kind of ['hatch', 'auto', 'bullet', 'bus'] as const) {
      const { v, press, world } = keys(kind, 40)
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.5, 4, 300)
          .setTranslation(v.position.x - 8, 2, v.position.z)
          .setFriction(0.9)
          .setCollisionGroups(GROUP.world)
      )
      v.put(v.position.x, v.position.y, v.position.z, -0.52, 11.1)
      let least = 99
      const speed = () => {
        const { x, z } = v.body.linvel()
        least = Math.min(least, Math.hypot(x, z))
      }
      press(1.4, 0, speed)
      press(1.2, -1, speed)
      expect(least * 3.6).toBeGreaterThan(24)
      expect(v.fallen).toBe(false)
    }
  })

  test('a house corner that catches the end of the bumper turns the vehicle aside', () => {
    for (const kind of ['hatch', 'tempo', 'bus', 'auto'] as const) {
      const { v, press, world } = keys(kind, 35)
      const side = v.position.x - SPECS[kind].size.x / 2
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(2, 2, 20)
          .setTranslation(side - 2 + 0.12, 2, v.position.z + 28)
          .setCollisionGroups(GROUP.world)
      )
      let least = 99
      press(3, 0, () => {
        least = Math.min(least, v.speed)
      })
      expect(least * 3.6).toBeGreaterThan(20)
    }
  })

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

test('a plane with the key held leans into a tight turn, keeps its height, and never rolls over', () => {
  const { v, world } = whole('plane', 300, { solid: false })
  v.put(0, 300, 0, 0, 66)
  for (let i = 0; i < 8 / H; i++) {
    v.input.throttle = 0.5
    v.input.roll = 1
    v.step(H)
    world.step()
    v.smooth(1)
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(v.quaternion).y).toBeGreaterThan(0.45)
  }
  expect(Math.abs(v.heading)).toBeGreaterThan(1.2)
  expect(Math.abs(v.position.y - 300)).toBeLessThan(15)
})

test('a plane with the power closed and the brake held slows enough to land', () => {
  const { v, world } = whole('plane', 300, { solid: false })
  v.put(0, 300, 0, 0, 66)
  for (let i = 0; i < 20 / H; i++) {
    v.input.throttle = -1
    v.step(H)
    world.step()
    v.smooth(1)
  }
  // It sinks, but it never falls out of the sky.
  expect(v.speed).toBeLessThan(42)
  expect(v.speed).toBeGreaterThan(22)
  expect(v.position.y).toBeGreaterThan(180)
})
