/**
 * Runs the real crowd, street scenes, and traffic on the real map with stand-in bodies, faster than play, and counts
 * what a person would find silly: bodies inside bodies, people who march on the spot, turn in circles, or face a wall.
 *
 * Usage: bun tools/crowd.ts [seconds]
 * SEED=number throws other dice. OUT=file saves the counts as JSON, so that places can run side by side.
 * It prints how many times each fault began for every place, calm and after shots. PLACE=name runs one place, and
 * WHERE=1 lists examples.
 */
import * as THREE from 'three'
import { Contacts } from '../src/game/contact'
import { Crowd } from '../src/game/crowd'
import type { Game } from '../src/game/game'
import { Life } from '../src/game/life'
import type { Npc } from '../src/game/npc'
import { GROUP, Physics } from '../src/game/physics'
import { Traffic } from '../src/game/traffic'
import type { LookId } from '../src/people'
import type { LookInfo } from '../src/people/look'
import type { VehicleKind } from '../src/vehicles'
import { SPECS } from '../src/vehicles/specs'
import { World } from '../src/world/data'
import { Occupancy } from '../src/world/occupancy'
import { type TileData, Tiler } from '../src/world/tile'

const seconds = Number(process.argv[2] ?? 40)
const H = 1 / 30
const NEAR = 40
const PLACES: [string, number, number][] = [
  ['Jagdish', 62, -350],
  ['Bada', 230, -570],
  ['Hathipol', 330, -1080],
  ['Ghat', -122, -416],
  ['Bapu', 900, -330],
  ['Hiran', 3000, 2600]
]

const CATALOG: Record<LookId, LookInfo> = await Bun.file('public/people/index.json').json()
// Scenes paint small textures that nobody sees here.
const blank: unknown = new Proxy(() => blank, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : blank)
})
Object.assign(globalThis, { document: { createElement: () => blank } })

let dice = Number(process.env.SEED ?? 7)
Math.random = () => {
  dice = (Math.imul(dice, 1664525) + 1013904223) >>> 0
  let t = dice
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const raw = Bun.gunzipSync(new Uint8Array(await Bun.file('public/world/udaipur.bin').arrayBuffer()))
const world = new World(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer
)
const tiler = new Tiler(world)
const { ground } = tiler
const occupancy = new Occupancy(world)

/** A body that remembers what it plays, and draws nothing. */
function body(look: LookId, seed = Math.random()) {
  const playing = new Set<string>()
  const root = new THREE.Object3D()
  const info = CATALOG[look]
  const own: Record<string, unknown> = {
    look,
    seed,
    root,
    info,
    playing: (a: string) => playing.has(a),
    play: (a: string, o?: { loop?: boolean }) => void (o?.loop && playing.add(a)),
    habit: null,
    down: false,
    stop: (a?: string) => void (a ? playing.delete(a) : playing.clear()),
    recover: () => 1.5,
    stagger: () => 0.7,
    bone: () => root,
    speech: null,
    resting: true,
    height: info.child ? 1.2 : 1.7,
    eyeHeight: 1.6,
    isChild: !!info.child,
    get position() {
      return root.position
    }
  }
  return new Proxy(own, { get: (o, k) => (k in o ? o[k as string] : () => {}) })
}

const vehicle = (kind: VehicleKind, seed: number, x: number, z: number, heading: number) => ({
  kind,
  seed,
  heading,
  spec: SPECS[kind],
  position: new THREE.Vector3(x, ground.at(x, z), z),
  quaternion: new THREE.Quaternion(),
  body: { handle: 0, linvel: () => ({ x: 0, y: 0, z: 0 }), setLinvel() {} },
  mode: 'rail',
  input: {},
  speed: 0,
  health: 1,
  dead: false,
  indicator: 0,
  damage() {},
  seatMatrix() {},
  moveTo(x: number, y: number, z: number, heading: number, speed: number) {
    this.position.set(x, y, z)
    Object.assign(this, { heading, speed })
  }
})
type Stub = ReturnType<typeof vehicle>

const within = (v: Stub, x: number, z: number, room: number) => {
  const [s, c] = [Math.sin(v.heading), Math.cos(v.heading)]
  const [dx, dz] = [x - v.position.x, z - v.position.z]
  return (
    Math.abs(dx * s + dz * c) < v.spec.size.z / 2 + room &&
    Math.abs(dx * c - dz * s) < v.spec.size.x / 2 + room
  )
}

const physics = await Physics.create()
const tiles = new Map<string, TileData>()
const total: Record<string, number> = {}
const where: Record<string, string[]> = {}
let samples = 0
let spent = 0

for (const [name, x, z] of PLACES) {
  if (process.env.PLACE && process.env.PLACE !== name) continue
  const road = world.nearestRoad(x, z, 300, e => world.edgeClass[e] <= 5)
  if (!road) throw new Error(`No road near ${name}.`)
  const half = world.edgeWidth[road.edge] / 2 - 0.5
  const pos = new THREE.Vector3(road.x - road.dz * half, 0, road.z + road.dx * half)
  pos.y = ground.at(pos.x, pos.z)
  const [tx, tz] = world.tileOf(pos.x, pos.z)
  const near: TileData[] = []
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const key = `${tx + i}:${tz + j}`
      const t = tiles.get(key) ?? tiler.near(tx + i, tz + j)
      tiles.set(key, t)
      if (t.solid) physics.addStatic(key, t.solid)
      near.push(t)
    }
  physics.refresh()
  const camera = new THREE.PerspectiveCamera(62, 2, 0.1, 2000)
  camera.position.set(pos.x - road.dx * 4, pos.y + 2.5, pos.z - road.dz * 4)
  camera.lookAt(pos.x, pos.y + 1.6, pos.z)
  camera.updateMatrixWorld()
  const all = new Set<Stub>()
  const beasts = new Set(
    Array.from({ length: 7 }, (_, i) => {
      const r = world.nearestRoad(
        pos.x + Math.sin(i * 2) * 25,
        pos.z + Math.cos(i * 2) * 25,
        40,
        e => world.edgeClass[e] <= 5
      )
      const o = r ? world.edgeWidth[r.edge] / 2 - 0.5 : 0
      const at = new THREE.Vector3(r ? r.x - r.dz * o : 0, 0, r ? r.z + r.dx * o : 0)
      at.y = ground.at(at.x, at.z)
      return {
        kind: i % 2 ? 'dog' : 'cow',
        radius: i % 2 ? 0.35 : 0.8,
        position: at,
        heading: i,
        speed: 0,
        dead: false,
        height: 1
      }
    })
  )
  const timers: { at: number; run: () => void }[] = []
  const chats: { group: Npc[]; x: number; z: number }[] = []
  let count = 0
  const ball = new (await import('@dimforge/rapier3d-compat')).default.Ball(0.22)
  const ray = new (await import('@dimforge/rapier3d-compat')).default.Ray(
    { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 }
  )
  const player = {
    pos,
    vel: new THREE.Vector3(),
    speed: 0,
    heading: Math.atan2(road.dx, road.dz),
    state: 'foot',
    inVehicle: false,
    vehicle: null,
    health: 100,
    person: body('shirt_1'),
    push() {},
    knock() {},
    hurt() {
      total['hero run over'] = (total['hero run over'] ?? 0) + 1
      where['hero run over'] ??= []
      where['hero run over'].push(name)
    }
  }
  const quiet = new Proxy({}, { get: () => () => undefined })
  const g = {
    world,
    ground,
    occupancy,
    physics,
    time: 0,
    night: 0,
    player,
    ball,
    seats: new Map(),
    settle() {},
    pose: null,
    surface: (x: number, z: number) => ground.at(x, z),
    solidAt: (x: number, z: number, y: number) =>
      !!physics.world.intersectionWithShape(
        { x, y: y + 1.05, z },
        { x: 0, y: 0, z: 0, w: 1 },
        ball,
        undefined,
        GROUP.rayWorld
      ),
    parkedAt(x: number, z: number, room: number) {
      for (const v of all) if (Math.abs(v.speed) <= 0.5 && within(v, x, z, room)) return true
      return false
    },
    clearView(a: THREE.Vector3, b: THREE.Vector3) {
      const d = new THREE.Vector3().subVectors(b, a)
      const l = d.length() || 1
      Object.assign(ray.origin, { x: a.x, y: a.y + 1.5, z: a.z })
      Object.assign(ray.dir, { x: d.x / l, y: d.y / l, z: d.z / l })
      return !physics.world.castRay(ray, l - 0.3, true, undefined, GROUP.rayWorld)
    },
    later: (s: number, run: () => void) => void timers.push({ at: g.time + s, run }),
    fleet: {
      all,
      group: new THREE.Group(),
      effects: quiet,
      spawn(
        kind: VehicleKind,
        x: number,
        _y: number,
        z: number,
        heading: number,
        o?: { mode: string }
      ) {
        const v = vehicle(kind, ++count, x, z, heading)
        v.mode = o?.mode ?? 'rest'
        all.add(v)
        return v
      },
      remove: (v: Stub) => all.delete(v)
    },
    view: { camera, sky: { hour: 11 }, scene: new THREE.Scene() },
    animals: { all: beasts },
    people: {
      group: { children: [] },
      create: body,
      info: (l: LookId) => CATALOG[l],
      crowdFor: (area: string) =>
        (Object.keys(CATALOG) as LookId[]).filter(l =>
          (CATALOG[l].areas as string[]).includes(area)
        )
    },
    streamer: { nearTiles: () => near },
    police: { stars: 0, phoning: () => false, crime() {} },
    sound: Object.assign(Object.create(quiet), {
      play() {},
      loop() {},
      band: () => null,
      animals: { play() {} }
    }),
    talk: {
      holds: () => false,
      react: () => false,
      cry() {},
      cast() {},
      tell() {},
      chatting: (n: Npc) => chats.some(c => c.group.includes(n)),
      commentary: { say() {} },
      casting: () => ({
        looks: ['shirt_1', 'kurta_1', 'saree_1'].slice(0, 2 + (Math.random() < 0.4 ? 1 : 0))
      }),
      chat: (group: Npc[]) => void chats.push({ group, x: 0, z: 0 })
    },
    riding: { mood: { hears() {} }, watched: () => false, beast: null },
    street: { carts: [], spats: [] },
    missions: { active: false, needs: () => false },
    weather: { rain: 0, day: 3, shelter: 0 },
    settings: { quality: 'medium' },
    economy: { street: { hurt() {} } },
    combat: { current: 'fists', melee: {} },
    camera: { jolt() {} },
    saves: { add() {} },
    foes: { hit() {} },
    fauna: { adopt: () => null, release() {} },
    crowd: null as unknown as Crowd,
    traffic: null as unknown as Traffic,
    life: null as unknown as Life
  }
  // Whatever else the systems ask for does nothing.
  const game = new Proxy(g, {
    get: (o, k) => (k in o ? o[k as keyof typeof o] : blank)
  }) as unknown as Game
  g.crowd = new Crowd(game)
  g.traffic = new Traffic(game)
  g.life = new Life(game)
  const contacts = new Contacts(game)
  const witness = g.crowd.witness.bind(g.crowd)
  g.crowd.witness = (n, by, dead) => {
    hit('knocked down by traffic', ids.get(n) ?? 0, n)
    witness(n, by, dead)
  }
  g.traffic.populate()
  g.crowd.populate()

  const track = new Map<Npc, number[][]>()
  const turned = new Map<Npc, { way: number; at: number[] }>()
  const said = new Map<string, number>()
  let phase = 'calm'
  const hit = (kind: string, id: number, n: Npc, note = '') => {
    const k = `${phase} ${kind}`
    const key = `${k} ${id}`
    const last = said.get(key) ?? -99
    said.set(key, g.time)
    if (g.time - last < 4) return
    total[k] = (total[k] ?? 0) + 1
    where[k] ??= []
    where[k].push(
      `${name} ${n.pos.x.toFixed(1)},${n.pos.z.toFixed(1)} ${n.look} ${n.mood} ${n.speed.toFixed(1)} ${note}`
    )
  }
  const ids = new WeakMap<Npc, number>()
  let made = 0
  const look = () => {
    const list = g.crowd.all.filter(
      n => n.alive && !n.gone && !n.downFor && n.pos.distanceTo(player.pos) < NEAR
    )
    samples += list.length
    list.forEach((n, i) => {
      if (!ids.has(n)) ids.set(n, ++made)
      const id = ids.get(n) ?? 0
      const { x, z, y } = n.pos
      for (let j = 0; j < i; j++) {
        const o = list[j]
        const d = Math.hypot(o.pos.x - x, o.pos.z - z)
        const child = n.person.isChild || o.person.isChild
        if (d < (child ? 0.2 : 0.38))
          hit('person in person', id, n, `${d.toFixed(2)} ${o.look} ${o.speed.toFixed(1)}`)
      }
      if (Math.hypot(player.pos.x - x, player.pos.z - z) < 0.38) hit('person in hero', id, n)
      for (const v of all)
        if (within(v, x, z, 0.02))
          hit(Math.abs(v.speed) > 0.5 ? 'in moving vehicle' : 'in still vehicle', id, n, v.kind)
      for (const a of beasts)
        if (Math.hypot(a.position.x - x, a.position.z - z) < a.radius * 0.6)
          hit('person in animal', id, n, a.kind)
      for (const s of g.life.scenes)
        for (const o of s.things)
          if (
            n.speed > 0.3 &&
            o.parent === g.life.group &&
            Math.hypot(o.position.x - x, o.position.z - z) < 0.3
          )
            hit('person in prop', id, n, s.kind)
      if (occupancy.blocked(x, z)) hit('person in house', id, n)
      else if (g.solidAt(x, z, y)) hit('person in solid', id, n)
      const h = track.get(n) ?? []
      track.set(n, h)
      h.push([g.time, x, z, n.heading, (n as unknown as { stride?: number }).stride ?? n.speed])
      while (h[0][0] < g.time - 3) h.shift()
      if (g.time - h[0][0] < 2.7) return
      const gone = Math.hypot(x - h[0][1], z - h[0][2])
      let [way, flips, last, pace] = [0, 0, 0, 0]
      for (let k = 1; k < h.length; k++) {
        const d = Math.atan2(Math.sin(h[k][3] - h[k - 1][3]), Math.cos(h[k][3] - h[k - 1][3]))
        way += d
        pace += h[k][4] / h.length
        if (Math.abs(d) < 0.1) continue
        if (last && Math.sign(d) !== last) flips++
        last = Math.sign(d)
      }
      const plays = g.life.owns(n)
      // Three turns right round within ten seconds is pacing. One is only a change of mind.
      const t = turned.get(n) ?? { way: n.heading, at: [] }
      turned.set(n, t)
      if (Math.cos(n.heading - t.way) < -0.6 && pace > 0.3) {
        t.way = n.heading
        t.at = [...t.at.filter(a => g.time - a < 10), g.time]
        if (t.at.length > 2 && !plays) hit('paces to and fro', id, n)
      }
      if (pace > 0.45 && gone < 0.45 && !plays) hit('marches on the spot', id, n)
      if (Math.abs(way) > 5.5 && gone < 2.5 && !plays) hit('turns in circles', id, n)
      if (flips > 4 && !plays) hit('shakes', id, n, `${flips}`)
      if (pace > 0.12 || n.mood !== 'calm') return
      if (g.crowd.walking(n)) hit('walker stands still', id, n)
      const [fx, fz] = [Math.sin(n.heading), Math.cos(n.heading)]
      const alone = !list.some(
        o => o !== n && Math.hypot(o.pos.x - x - fx * 0.8, o.pos.z - z - fz * 0.8) < 0.8
      )
      if (
        alone &&
        !g.life.owns(n) &&
        (occupancy.blocked(x + fx * 0.7, z + fz * 0.7) || g.solidAt(x + fx * 0.7, z + fz * 0.7, y))
      )
        hit('faces a wall', id, n)
      const r = world.nearestRoad(x, z, 8, e => world.edgeClass[e] <= 5 && world.edgeWidth[e] > 5)
      if (r && !g.life.owns(n) && Math.hypot(r.x - x, r.z - z) < world.edgeWidth[r.edge] / 2 - 1.2)
        hit('stands in the road', id, n)
    })
  }
  const still = new Map<Stub, number>()
  let [rolls, wheels] = [0, 0]
  const watch = () => {
    for (const c of g.traffic.cars) {
      const v = c.v as unknown as Stub
      if (v.position.distanceTo(player.pos) > NEAR * 1.5) continue
      wheels++
      if (Math.abs(c.speed) > 0.6) rolls++
      if (Math.abs(c.speed) > 0.25 || g.time < c.halt) still.delete(v)
      else if (!still.has(v)) still.set(v, g.time)
      const since = still.get(v)
      if (since === undefined || g.time - since < 12) continue
      still.set(v, 1e9)
      const k = `${phase} vehicle stands 12 s`
      total[k] = (total[k] ?? 0) + 1
      where[k] ??= []
      where[k].push(
        `${name} ${v.position.x.toFixed(1)},${v.position.z.toFixed(1)} ${v.kind} blocked ${c.blocked.toFixed(0)} barred ${c.barred}`
      )
    }
  }
  const run = (time: number) => {
    for (let i = 0; i < time / H; i++) {
      g.time += H
      for (let k = timers.length - 1; k >= 0; k--)
        if (timers[k].at <= g.time) timers.splice(k, 1)[0].run()
      g.traffic.step(H / 2)
      g.traffic.step(H / 2)
      for (const n of g.crowd.all) if (n.downFor > 0) n.person.position.copy(n.pos)
      const t = performance.now()
      g.life.update(H)
      g.crowd.update(H)
      contacts.update()
      spent += performance.now() - t
      g.traffic.update(H)
      if (i % 3 === 0) look()
      if (i % 6 === 0) watch()
    }
  }
  run(4)
  const people = g.crowd.all.length
  run(seconds)
  phase = 'fear'
  g.crowd.scare(new THREE.Vector3(pos.x + road.dx * 3, pos.y, pos.z + road.dz * 3), 45)
  run(seconds / 3)
  const steps = (4 + seconds + seconds / 3) / H
  console.log(
    `${name.padEnd(9)} ${people} people, ${g.traffic.cars.length} vehicles, ${(spent / steps).toFixed(2)} ms a frame, ${((rolls / wheels) * 100).toFixed(0)}% of vehicles roll`
  )
  spent = 0
}
console.log(`\n${samples} looks`)
if (process.env.OUT) await Bun.write(process.env.OUT, JSON.stringify({ samples, total, where }))
for (const [k, n] of Object.entries(total).sort((a, b) => b[1] - a[1])) {
  console.log(`${String(n).padStart(5)} ${k}`)
  if (process.env.WHERE)
    for (const e of where[k].filter((_, i, l) => i % Math.ceil(l.length / 5) === 0))
      console.log(`      ${e}`)
}
process.exit(0)
