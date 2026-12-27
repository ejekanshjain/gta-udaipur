import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { MOUNTS, RIDABLE } from '../game/mounts'
import { Animal, type Env, type Rein } from './animal'
import { type AnimalKind, KINDS } from './kinds'
import { Rig } from './pose'
import { type Baked, LEG } from './rig'

const raw = gunzipSync(readFileSync('public/animals/animals.bin'))
const size = raw.readUInt32LE(0)
const list = JSON.parse(raw.subarray(4, 4 + size).toString()) as Baked[]
const rigs = new Map(list.map(b => [b.kind, new Rig(b)]))
const env: Env = { ground: () => 600, water: () => -1e9, blocked: () => false, parked: () => false }
const NONE = new Float32Array(3)

const make = (kind: AnimalKind, row = 0) => {
  const a = new Animal(kind, rigs.get(kind) as Rig, env, 0, 0, 0, 0.4)
  a.row = row
  a.behave('still')
  return a
}
const reins = (): Rein => ({
  x: 0,
  z: 0,
  heading: 0,
  speed: 0,
  turning: 0,
  front: 600,
  rear: 600,
  air: null,
  swim: false,
  kneel: false,
  buck: 0,
  floor: () => 600
})
const H = 1 / 60
const P = new THREE.Vector3()
const Q = new THREE.Quaternion()

describe('ridden animals', () => {
  for (const kind of RIDABLE)
    test(`a ${kind} never slides a hoof that bears weight`, () => {
      const a = make(kind)
      const r = reins()
      a.steerBy(r)
      const m = MOUNTS[kind]
      const toe = rigs.get(kind)?.legs.map(l => l.e) ?? []
      let worst = 0
      for (const speed of [m.walk, m.trot, m.gallop]) {
        const last = toe.map(() => ({ x: 0, z: 0, low: false }))
        for (let t = 0; t < 4; t += H) {
          r.speed += (speed - r.speed) * 0.05
          r.z += r.speed * H
          a.move(H, NONE, 0)
          a.animate(H, 0, 600, 0)
          for (let i = 0; i < 4; i++) {
            const e = toe[i]
            a.anchor(LEG[i] + 3, [e.x, e.y, e.z], P)
            // biome-ignore lint/complexity/useLiteralKeys: brackets reach the private step state.
            const low = a['feet'][i].t >= 1
            const was = last[i]
            if (low && was.low && t > 2) worst = Math.max(worst, Math.abs(P.z - was.z))
            last[i] = { x: P.x, z: P.z, low }
          }
        }
      }
      expect(worst).toBeLessThan(0.05)
    })

  test('the seat stays level enough to sit on through every gait, leap, and buck', () => {
    for (const kind of RIDABLE) {
      const a = make(kind)
      const r = reins()
      a.steerBy(r)
      const { seat, gallop } = MOUNTS[kind]
      const up = new THREE.Vector3()
      for (let t = 0; t < 8; t += H) {
        r.speed = t < 4 ? gallop : 1
        r.z += r.speed * H
        r.air = t > 2 && t < 2.8 ? (t - 2) / 0.8 : null
        r.front = r.rear = 600 + (r.air === null ? 0 : Math.sin(r.air * Math.PI))
        r.buck = t > 5 ? 1 : 0
        a.move(H, NONE, 0)
        a.animate(H, 0, 600, 0)
        a.anchor(seat.bone, seat.at, P, Q)
        expect(Number.isFinite(P.y + Q.w)).toBe(true)
        expect(P.y - 600).toBeGreaterThan(seat.at[1] * 0.72)
        expect(up.set(0, 1, 0).applyQuaternion(Q).y).toBeGreaterThan(0.6)
      }
    }
  })

  test('animals that kneel for a rider bring the seat within reach and stand up again', () => {
    for (const kind of RIDABLE.filter(k => MOUNTS[k].kneels)) {
      const a = make(kind)
      const r = reins()
      a.steerBy(r)
      const { seat } = MOUNTS[kind]
      const run = (kneel: boolean) => {
        r.kneel = kneel
        for (let t = 0; t < 5; t += H) {
          a.move(H, NONE, 0)
          a.animate(H, 0, 600, 0)
        }
        a.anchor(seat.bone, seat.at, P)
        return P.y - 600
      }
      expect(run(true)).toBeLessThan(kind === 'elephant' ? 2.1 : 1.45)
      expect(run(false)).toBeGreaterThan(seat.at[1] * 0.93)
    }
  })
})

describe('hurt animals', () => {
  test('every kind falls onto its side and rests on the ground', () => {
    for (const kind of Object.keys(KINDS) as AnimalKind[]) {
      const a = make(kind)
      a.move(H, NONE, 0)
      a.animate(H, 0, 600, 0)
      expect(a.hurt(1e4, 1, 0)).toBe(true)
      for (let t = 0; t < 5; t += H) {
        a.move(H, NONE, 0)
        a.animate(H, 0, 600, 0)
      }
      const rig = rigs.get(kind) as Rig
      const hip = rig.at[0]
      a.anchor(0, [hip.x, hip.y, hip.z], P, Q)
      // Its left side points at the sky or the ground.
      expect([kind, Math.abs(P.set(1, 0, 0).applyQuaternion(Q).y) > 0.9]).toEqual([kind, true])
      a.anchor(0, [hip.x, hip.y, hip.z], P)
      expect(P.y - 600).toBeGreaterThan(0)
      expect(P.y - 600).toBeLessThan(hip.y * 0.75)
    }
  })

  test('a shot finds the head, the body, and the legs of a cow, and misses beside it', () => {
    const a = make('cow')
    a.move(H, NONE, 0)
    a.animate(H, 0, 600, 0)
    const aim = (x: number, y: number, z: number) =>
      a.hitBy(P.set(x + 10, 600 + y, z), new THREE.Vector3(-1, 0, 0), 50)?.zone ?? null
    expect(aim(0, 1.25, 0.95)).toBe('head')
    expect(aim(0, 1, -0.4)).toBe('body')
    expect(aim(0, 0.42, 0.14)).toBe('leg')
    expect(aim(0, 1, 3)).toBeNull()
    expect(aim(0, 2.6, 0)).toBeNull()
  })

  test('a hurt cow limps slower than a sound one, and a dead one never moves again', () => {
    const go = (harm: number) => {
      const a = make('cow')
      a.behave('follow', new THREE.Vector3(0, 600, 400))
      if (harm) {
        a.hurt(harm, 0, 1, 'leg')
        a.behave('follow', new THREE.Vector3(0, 600, 400))
      }
      for (let t = 0; t < 6; t += H) a.move(H, NONE, 0)
      return a.speed
    }
    expect(go(60)).toBeLessThan(go(0) * 0.9)
    expect(go(9999)).toBe(0)
  })
})
