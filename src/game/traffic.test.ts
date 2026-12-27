import { afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { Vehicle, VehicleKind } from '../vehicles'
import { SPECS } from '../vehicles/specs'
import { World } from '../world/data'
import { Ground } from '../world/ground'
import { Occupancy } from '../world/occupancy'
import type { Game } from './game'
import type { Fright } from './reckless'
import { type Car, meets, rush, Traffic } from './traffic'

const H = 1 / 30
let w: World

beforeAll(async () => {
  await RAPIER.init()
  const raw = Bun.gunzipSync(
    new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer())
  )
  w = new World(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
})

// Traffic rolls dice for everything, so a fixed seed keeps each run the same.
let dice: ReturnType<typeof spyOn<Math, 'random'>>
beforeEach(() => {
  let a = 27
  dice = spyOn(Math, 'random').mockImplementation(() => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  })
})
afterEach(() => dice.mockRestore())

/** A vehicle that goes exactly where its driver says. */
function stub(kind: VehicleKind, seed: number) {
  return {
    kind,
    seed,
    spec: SPECS[kind],
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    mode: 'rail',
    heading: 0,
    speed: 0,
    health: 1,
    dead: false,
    indicator: 0,
    moveTo(x: number, y: number, z: number, heading: number, speed: number) {
      this.position.set(x, y, z)
      Object.assign(this, { heading, speed })
    }
  }
}

/** Streets around a point with traffic and nothing else. */
function city(x: number, z: number, hour: number) {
  const ground = new Ground(w)
  const all = new Set<ReturnType<typeof stub>>()
  const road = w.nearestRoad(x, z, 250, e => w.edgeClass[e] <= 4)
  if (!road) throw new Error('The test needs a road here.')
  const camera = new THREE.PerspectiveCamera(60, 1.7, 0.1, 4000)
  camera.position.set(road.x, ground.at(road.x, road.z) + 2, road.z)
  let seed = 0
  const player = {
    pos: camera.position.clone().setY(camera.position.y + 40),
    speed: 0,
    inVehicle: false,
    vehicle: null as unknown
  }
  const g = {
    world: w,
    ground,
    occupancy: new Occupancy(w),
    time: 0,
    night: 0,
    player,
    fleet: {
      all,
      spawn(kind: VehicleKind) {
        const v = stub(kind, ++seed)
        all.add(v)
        return v
      },
      remove: (v: ReturnType<typeof stub>) => all.delete(v)
    },
    view: { camera, sky: { hour } },
    crowd: { all: [], areaKind: () => 'old' },
    animals: { all: [] },
    people: {
      group: { children: { length: 999 } },
      crowdFor: () => ['a'],
      info: () => ({ child: false, sex: 'm' })
    },
    streamer: { nearTiles: () => [] },
    police: { stars: 0 },
    sound: { play() {} },
    seats: new Map(),
    riding: { mood: { hears() {} } },
    street: { carts: [] },
    missions: { active: true },
    later() {}
  }
  const traffic = new Traffic(g as unknown as Game)
  traffic.populate()
  const run = (seconds: number, each?: (c: Car) => void) => {
    for (let t = 0; t < seconds; t += H) {
      g.time += H
      traffic.step(H)
      traffic.update(H)
      if (each) for (const c of traffic.cars) each(c)
    }
  }
  return { traffic, run, g, player, road }
}

test('streets are quiet at night and fullest in the two rushes', () => {
  expect(rush(3)).toBeLessThan(0.2)
  expect(rush(9)).toBeGreaterThan(rush(14))
  expect(rush(19)).toBeGreaterThan(rush(14))
  expect(rush(0)).toBeCloseTo(rush(24))
})

describe('traffic', () => {
  test('a rush-hour jam at Delhi Gate always clears', () => {
    const { traffic, run } = city(1170, -1000, 9)
    expect(traffic.cars.length).toBeGreaterThan(35)
    const still = new Map<Car, number>()
    let worst = 0
    run(90, c => {
      const t = c.speed < 0.3 ? (still.get(c) ?? 0) + H : 0
      still.set(c, t)
      worst = Math.max(worst, t)
    })
    expect(worst).toBeLessThan(40)
    const mean = traffic.cars.reduce((sum, c) => sum + c.speed, 0) / traffic.cars.length
    expect(mean).toBeGreaterThan(3)
  })

  test('a fast pass frightens a driver once, and a slow one nobody', () => {
    const { traffic, run, g, player } = city(3300, 1900, 12)
    const heard: Fright['kind'][] = []
    traffic.reckless.listeners.add(f => heard.push(f.kind))
    run(1)
    const c = traffic.cars[0]
    const me = stub('sedan', 9999)
    Object.assign(player, { inVehicle: true, vehicle: me as unknown as Vehicle })
    const beside = (speed: number) => {
      const off = (c.v.spec.size.x + me.spec.size.x) / 2 + 0.4
      me.position.set(c.x + Math.cos(c.heading) * off, c.y, c.z - Math.sin(c.heading) * off)
      Object.assign(me, { heading: c.heading, speed })
      g.time += 0.2
      traffic.reckless.update([c])
    }
    beside(c.speed + 1)
    expect(heard).toEqual([])
    beside(c.speed + 14)
    beside(c.speed + 14)
    expect(heard.filter(k => k === 'pass')).toHaveLength(1)
  })
})

test('a car knows which bodies it would touch further on', () => {
  const { size } = SPECS.hatch
  const at = (x: number, z: number, heading = 0, speed = 0) =>
    ({ spec: SPECS.hatch, position: new THREE.Vector3(x, 0, z), heading, speed }) as Vehicle
  const c = { v: at(0, 0), x: 0, z: 0, heading: 0, turn: 0 } as Car
  const ahead = at(0, size.z + 2)
  expect(meets(c, ahead, 1.5)).toBe(false)
  expect(meets(c, ahead, 2.5)).toBe(true)
  // One that drives on at the same pace leaves room, and one beside the car never counts.
  expect(meets(c, at(0, size.z + 2, 0, 5), 2.5, 0.5)).toBe(false)
  expect(meets(c, at(size.x + 0.2, 0), 3)).toBe(false)
  // A car parked across the road reaches further into the lane than its width.
  expect(meets(c, at(size.x + 0.2, size.z, Math.PI / 2), 2)).toBe(true)
})
