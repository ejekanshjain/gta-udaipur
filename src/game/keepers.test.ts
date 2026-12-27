import { beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { Animal, type AnimalKind, type Env } from '../animals'
import { cartShape } from '../animals/cart'
import { Rig } from '../animals/pose'
import type { Baked } from '../animals/rig'
import { World } from '../world/data'
import { Ground } from '../world/ground'
import type { Game } from './game'
import { Keepers } from './keepers'

const H = 1 / 30
const NONE = new Float32Array(3)
let w: World
let ground: Ground
const rigs = new Map<string, Rig>()

beforeAll(async () => {
  await RAPIER.init()
  const open = (file: string) => Bun.gunzipSync(new Uint8Array(readFileSync(file)))
  const raw = open('public/world/udaipur.bin')
  w = new World(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)
  ground = new Ground(w)
  const pack = Buffer.from(open('public/animals/animals.bin'))
  const list = JSON.parse(pack.subarray(4, 4 + pack.readUInt32LE(0)).toString()) as Baked[]
  for (const b of list) rigs.set(b.kind, new Rig(b))
})

/** The real map and real animals, with people and everything drawn left out. */
function town() {
  const env: Env = {
    ground: (x, z) => ground.at(x, z),
    water: () => -1e9,
    blocked: () => false,
    parked: () => false
  }
  const all = new Set<Animal>()
  const person = () => ({
    root: new THREE.Object3D(),
    look: 'kurta_1',
    pose() {},
    ride() {},
    locomote() {},
    dispose() {}
  })
  const stock = (k: AnimalKind, x: number, z: number, heading: number) => {
    const a = new Animal(k, rigs.get(k) as Rig, env, x, z, heading, 0.3)
    a.row = all.size
    all.add(a)
    return a
  }
  const g = {
    world: w,
    ground,
    time: 0,
    surface: (x: number, z: number) => ground.at(x, z),
    solidAt: () => false,
    view: {
      scene: new THREE.Scene(),
      noMirror: [],
      sky: { hour: 2 },
      camera: new THREE.PerspectiveCamera()
    },
    physics: { world: new RAPIER.World({ x: 0, y: -9.81, z: 0 }) },
    player: { pos: new THREE.Vector3(), state: 'foot' },
    fleet: { all: new Set() },
    animals: { all, group: new THREE.Group() },
    people: { create: person, group: { children: [] } },
    traffic: { blockers: [] },
    riding: { beast: null, friend: null, reins() {} },
    fauna: { stock, mind() {}, keep() {}, drop: (a: Animal) => all.delete(a) },
    crowd: {
      spawnNpc: (_l: string, x: number, z: number) => ({
        pos: new THREE.Vector3(x, 0, z),
        mood: 'scripted',
        alive: true,
        person: person(),
        setMood() {},
        moveTo: () => 1,
        halt() {}
      }),
      drop() {}
    }
  }
  const keepers = new Keepers(g as unknown as Game)
  const run = (seconds: number, each: () => void) => {
    for (let t = 0; t < seconds; t += H) {
      g.time += H
      keepers.drive(H)
      for (const a of all) a.move(H, NONE, 0)
      each()
    }
  }
  return { g, keepers, run, all }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const PLACES = [
  [1050, -1150],
  [330, -470],
  [5200, -650]
]

describe('carts and herds', () => {
  for (const what of ['bullockCart', 'camelCart', 'buffaloes', 'groom', 'donkeys'] as const)
    test(`${what} keeps to its road and never folds up`, () => {
      for (const [x, z] of PLACES) {
        const { g, keepers, run } = town()
        const road = w.nearestRoad(
          x,
          z,
          600,
          e => w.edgeClass[e] <= 5 && w.edgeWidth[e] >= 6 && w.edgeLen[e] > 40 && !w.deck[e]
        )
        if (!road) throw new Error('The test needs a wide road here.')
        g.player.pos.set(road.x, 600, road.z + 40)
        const t = keepers.form(what, road.edge, w.edgeLen[road.edge] / 2)
        const start = t.lead.position.clone()
        let astray = 0
        let bent = 0
        run(70, () => {
          const on = w.nearestRoad(t.x, t.z, 30, () => true)
          astray = Math.max(astray, on ? on.d - w.edgeWidth[on.edge] / 2 : 30)
          if (!t.cart) return
          const [ahead] = cartShape(t.cart.kind).hitch
          bent = Math.max(bent, Math.abs(wrap(t.cart.heading - t.heading)))
          const d = Math.hypot(t.cart.x - t.x, t.cart.z - t.z)
          expect(Math.abs(d - ahead)).toBeLessThan(0.8)
        })
        expect(start.distanceTo(t.lead.position)).toBeGreaterThan(15)
        expect(astray).toBeLessThan(1.5)
        expect(bent).toBeLessThan(1.2)
        for (const f of t.followers) expect(f.position.distanceTo(t.lead.position)).toBeLessThan(16)
      }
    })
})
