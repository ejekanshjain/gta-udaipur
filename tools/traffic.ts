/**
 * Runs the real traffic on the real map with stand-in vehicles, a hundred times faster than play, and counts how many
 * drive into each other.
 *
 * Usage: bun tools/traffic.ts [seconds]
 * It prints overlapping pairs at a time, how many touched, how many ran into a cow, the share that moves, and the longest wait for each place.
 * JAM=1 parks a car across the road there.
 */
import * as THREE from 'three'
import type { Game } from '../src/game/game'
import { Traffic } from '../src/game/traffic'
import type { Vehicle, VehicleKind } from '../src/vehicles'
import { SPECS } from '../src/vehicles/specs'
import { World } from '../src/world/data'
import { Ground } from '../src/world/ground'
import { Occupancy } from '../src/world/occupancy'

const seconds = Number(process.argv[2] ?? 100)
const jam = process.env.JAM === '1'
const H = 1 / 30
const PLACES: [string, number, number][] = [
  ['Fateh Sagar', -560, -2385],
  ['Jagdish Chowk', 60, -350],
  ['Hathipol', 430, -1100],
  ['Bada Bazaar', 300, -760],
  ['Delhi Gate', 1170, -1000]
]
const SEEDS = [7, 21, 99]

// The same dice for every run, so two versions of the code can be compared.
let dice = 0
Math.random = () => {
  dice = (Math.imul(dice, 1664525) + 1013904223) >>> 0
  return dice / 4294967296
}

const raw = Bun.gunzipSync(new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer()))
const world = new World(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
)
const ground = new Ground(world)
const occupancy = new Occupancy(world)

const stub = (kind: VehicleKind, seed: number, x: number, z: number, heading: number) => ({
  kind,
  seed,
  heading,
  spec: SPECS[kind],
  position: new THREE.Vector3(x, ground.at(x, z), z),
  quaternion: new THREE.Quaternion(),
  mode: 'rail',
  input: {},
  speed: 0,
  health: 1,
  dead: false,
  indicator: 0,
  moveTo(x: number, y: number, z: number, heading: number, speed: number) {
    this.position.set(x, y, z)
    Object.assign(this, { heading, speed })
  }
})
type Stub = ReturnType<typeof stub>

/** Whether two bodies share ground. Paint and mirrors may touch. */
function overlap(a: Stub, b: Stub) {
  const [dx, dz] = [b.position.x - a.position.x, b.position.z - a.position.z]
  if (dx * dx + dz * dz > 160) return false
  const box = (v: Stub) => [
    Math.sin(v.heading),
    Math.cos(v.heading),
    v.spec.size.x / 2 - (v.spec.class === 'bike' ? 0.22 : 0.12),
    v.spec.size.z / 2 - 0.12
  ]
  const [as, ac, aw, al] = box(a)
  const [bs, bc, bw, bl] = box(b)
  const same = Math.abs(as * bs + ac * bc)
  const over = Math.abs(as * bc - ac * bs)
  return (
    Math.abs(dx * as + dz * ac) < al + bl * same + bw * over &&
    Math.abs(dx * ac - dz * as) < aw + bl * over + bw * same &&
    Math.abs(dx * bs + dz * bc) < bl + al * same + aw * over &&
    Math.abs(dx * bc - dz * bs) < bw + al * over + aw * same
  )
}

for (const [name, x, z] of PLACES) {
  let [looks, pairs, touched, moving, worst, hits] = [0, 0, 0, 0, 0, 0]
  for (dice of SEEDS) {
    const road = world.nearestRoad(x, z, 200, e => world.edgeClass[e] <= 5)
    if (!road) throw new Error(`No road near ${name}.`)
    const y = ground.at(road.x, road.z)
    const camera = new THREE.PerspectiveCamera(62, 2, 0.1, 2000)
    camera.position.set(road.x, y + 4, road.z)
    camera.lookAt(road.x + road.dx * 10, y + 3, road.z + road.dz * 10)
    const all = new Set<Stub>()
    let count = 0
    const player = {
      // On a roof, where no driver minds.
      pos: new THREE.Vector3(road.x, y + (jam ? 0 : 40), road.z),
      speed: 0,
      heading: 0,
      inVehicle: jam,
      vehicle: null as Stub | null
    }
    const g = {
      world,
      ground,
      occupancy,
      time: 0,
      night: 0,
      player,
      fleet: {
        all,
        spawn(kind: VehicleKind, x: number, _y: number, z: number, heading: number) {
          const v = stub(kind, ++count, x, z, heading)
          all.add(v)
          return v
        },
        remove: (v: Stub) => all.delete(v)
      },
      view: { camera, sky: { hour: 18 } },
      crowd: { all: [], areaKind: () => 'old' },
      animals: {
        all: [] as { position: THREE.Vector3; radius: number; heading: number; speed: number }[]
      },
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
      missions: { active: true, needs: () => false },
      later() {}
    }
    if (jam) {
      player.vehicle = g.fleet.spawn('hatch', road.x, y, road.z, Math.atan2(road.dx, road.dz) + 1.3)
      player.vehicle.mode = 'driven'
    }
    // Cows stand in the lanes here, as they do in play.
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4
      const hit = world.nearestRoad(
        road.x + Math.sin(a) * 9 * i,
        road.z + Math.cos(a) * 9 * i,
        30,
        e => world.edgeClass[e] <= 5
      )
      if (!hit) continue
      const off = world.edgeWidth[hit.edge] / 2 - 0.9
      const at = new THREE.Vector3(hit.x - hit.dz * off, 0, hit.z + hit.dx * off)
      at.y = ground.at(at.x, at.z)
      g.animals.all.push({ position: at, radius: 0.8, heading: i, speed: 0 })
    }
    const traffic = new Traffic(g as unknown as Game)
    traffic.target = 42
    traffic.populate()
    const still = new Map<Vehicle, number>()
    let on = new Set<string>()
    let gored = new Set<string>()
    for (let n = 0; n < seconds / H; n++) {
      g.time += H
      traffic.step(H / 2)
      traffic.step(H / 2)
      traffic.update(H)
      for (const c of traffic.cars) {
        if (!Number.isFinite(c.x + c.z + c.speed)) throw new Error(`A ${c.v.kind} left the map.`)
        const t = c.speed < 0.3 ? (still.get(c.v) ?? 0) + H : 0
        still.set(c.v, t)
        worst = Math.max(worst, t)
      }
      // The first ten seconds sort out where everybody was put.
      if (n * H < 10 || n % 6) continue
      looks++
      moving += traffic.cars.filter(c => c.speed > 1).length / Math.max(1, traffic.cars.length)
      const now = new Set<string>()
      const near = [...all].filter(v => v.position.distanceTo(player.pos) < 90)
      near.forEach((a, i) => {
        for (const b of near.slice(i + 1)) if (overlap(a, b)) now.add(`${a.seed}:${b.seed}`)
      })
      const cows = new Set<string>()
      g.animals.all.forEach((a, i) => {
        for (const b of near)
          for (const k of [-0.7, 0, 0.7]) {
            const x = a.position.x + Math.sin(a.heading) * k - b.position.x
            const z = a.position.z + Math.cos(a.heading) * k - b.position.z
            const [bs, bc] = [Math.sin(b.heading), Math.cos(b.heading)]
            if (
              Math.abs(x * bs + z * bc) < b.spec.size.z / 2 + 0.1 &&
              Math.abs(x * bc - z * bs) < b.spec.size.x / 2 + 0.1
            )
              cows.add(`${i}:${b.seed}`)
          }
      })
      for (const k of cows) if (!gored.has(k)) hits++
      gored = cows
      pairs += now.size
      for (const k of now) if (!on.has(k)) touched++
      on = now
    }
  }
  console.log(
    `${name.padEnd(14)} ${(pairs / looks).toFixed(2)} pairs at a time, ${(touched / SEEDS.length).toFixed(0)} touched, ${(hits / SEEDS.length).toFixed(0)} ran into a cow, ` +
      `${((moving / looks) * 100).toFixed(0)}% moving, longest wait ${worst.toFixed(0)} s`
  )
}
