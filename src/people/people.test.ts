import { expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import RAPIER from '@dimforge/rapier3d-compat'
import { BoxGeometry, Matrix3, Matrix4, Mesh, Vector3 } from 'three'
import { ACTIONS, clipFor } from './actions'
import { gripOf } from './arms'
import { Clips, type Sex, unpack } from './clips'
import { DRUNK, gaitOf, HERO, HURT_MAN, HURT_WOMAN, WET, WITH_CHILD } from './gaits'
import { type LookInfo, recolour } from './look'
import { type Host, Person } from './person'
import { Ragdoll } from './ragdoll'
import { Rest, Rig } from './rig'
import { type Seat, seatPose } from './seats'
import { BONE, NB, SLOTS } from './skeleton'

const dir = path.resolve(import.meta.dirname, '../../public/people')
const read = (f: string) => new Uint8Array(Bun.gunzipSync(readFileSync(path.join(dir, f)))).buffer
const clips = Clips.parse(read('clips.bin'))
const index: Record<string, LookInfo> = JSON.parse(
  readFileSync(path.join(dir, 'index.json'), 'utf8')
)
const at = (r: Rig, n: string) => [...r.pos.slice(BONE[n] * 3, BONE[n] * 3 + 3)]

test('every way of walking has its clips, and each person keeps theirs', () => {
  const infos = [{ sex: 'm' }, { sex: 'f' }, { sex: 'm', elder: true }, { sex: 'f', elder: true }]
  const seen = new Set<string>()
  for (const info of infos as LookInfo[])
    for (let seed = 0; seed < 1; seed += 0.01) {
      const g = gaitOf(info, seed)
      expect(gaitOf(info, seed)).toEqual(g)
      seen.add(g.walk)
      for (const c of [g.walk, g.run, g.sprint])
        if (c) expect(clips.list[c]?.stride, c).toBeGreaterThan(0)
    }
  expect(seen.size).toBeGreaterThan(15)
  for (const g of [DRUNK, WET, WITH_CHILD, HURT_MAN, HURT_WOMAN, HERO.m, HERO.f])
    for (const c of [g.walk, g.run]) if (c) expect(clips.list[c]?.stride, c).toBeGreaterThan(0)
})

test('every action has a clip for every body', () => {
  for (const [name, info] of Object.entries(ACTIONS))
    for (const c of info.clips)
      for (const sex of ['m', 'f', 'b', 'g'] as Sex[])
        expect(clips.list[clipFor(c, sex)], `${name} for ${sex}`).toBeDefined()
})

test('every look has its files, its idle, and a painted colour behind each variant', () => {
  for (const [id, info] of Object.entries(index)) {
    for (const f of ['.bin', '.webp', '.mask.webp', ...(info.normal ? ['.normal.webp'] : [])])
      expect(existsSync(path.join(dir, id + f)), id + f).toBe(true)
    for (const c of [info.gait, info.idle]) if (c) expect(clips.list[c], `${id} ${c}`).toBeDefined()
    for (const v of info.variants ?? [])
      for (const s of Object.keys(v)) expect(info.base, `${id} slot ${s}`).toHaveProperty(s)
  }
})

test('walk cycles start with the left foot ahead, so walks and runs blend in step', () => {
  for (const s of ['m', 'f'] as const)
    for (const n of ['slow', 'walk', 'run', 'sprint']) {
      const r = new Rig(new Rest(clips.binds[s]))
      clips.sample(clips.list[`${s}_${n}`], 0, r.local, r.hips, 1, false, 1)
      r.fk()
      expect(at(r, 'L_Foot')[2], `${s} ${n}`).toBeGreaterThan(at(r, 'R_Foot')[2] + 0.2)
    }
})

test('a hand reaches its target and the bones keep their lengths', () => {
  const r = new Rig(new Rest(clips.binds.m))
  r.fk()
  const [before] = [new Vector3(...at(r, 'R_Forearm')).distanceTo(new Vector3(...at(r, 'R_Hand')))]
  r.reach(BONE.R_UpperArm, -0.15, 1.25, 0.4, -1, -1, 0)
  expect(new Vector3(...at(r, 'R_Hand')).distanceTo(new Vector3(-0.15, 1.25, 0.4))).toBeLessThan(
    0.002
  )
  expect(
    new Vector3(...at(r, 'R_Forearm')).distanceTo(new Vector3(...at(r, 'R_Hand')))
  ).toBeCloseTo(before, 4)
})

test('seated poses keep the hips on the cushion and the feet below it', () => {
  for (const kind of ['car', 'bike', 'auto', 'passenger', 'pillion', 'boat', 'side'] as (
    | Seat
    | 'side'
  )[])
    for (const s of ['m', 'f'] as const) {
      const r = new Rig(new Rest(clips.binds[s]))
      const p = seatPose(clips, r.rest, s, kind)
      r.local.set(p.local)
      r.hips.set(p.hips)
      r.fk()
      expect(at(r, 'Pelvis')[1]).toBeCloseTo(0.1, 3)
      expect(Math.max(at(r, 'L_Foot')[1], at(r, 'R_Foot')[1])).toBeLessThan(-0.15)
      expect(r.local.length).toBe(NB * 4)
    }
})

test('recolouring turns the painted colour into the wanted one and keeps white threads white', () => {
  const m = recolour(new Matrix3(), '#b3202f', '#1f6f7d')
  const white = new Vector3(1, 1, 1).applyMatrix3(m)
  expect(white.distanceTo(new Vector3(1, 1, 1))).toBeLessThan(1e-4)
})

test('every skin weight adds up to 255, or points would drift towards the feet', () => {
  for (const id of Object.keys(index)) {
    const { array } = unpack(read(`${id}.bin`))
    const [si, sw] = [array('si'), array('sw')]
    let off = 0
    for (let v = 0; v < sw.length; v += 4)
      if (sw[v] + sw[v + 1] + sw[v + 2] + sw[v + 3] !== 255) off++
    expect(off, id).toBe(0)
    expect(Math.max(...si), id).toBeLessThan(SLOTS)
  }
})

test('planted feet stay put while the body walks and runs over them', () => {
  const rests = new Map<Sex, Rest>()
  const host = {
    clips,
    ragdolls: [],
    ground: () => 0,
    remove: () => {},
    rest: (s: Sex) => rests.get(s) ?? rests.set(s, new Rest(clips.binds[s])).get(s),
    look: (id: string) => ({ info: index[id], eyes: [], load: () => new Promise(() => {}) })
  } as unknown as Host
  for (const speed of [1.4, 3.1, 5.8]) {
    const p = new Person(host, 'veer', 0.3)
    p.distance = 3
    p.locomote(speed)
    // The rig is private, because only tests look at single joints.
    const inside = p as unknown as { rig: Rig; steps: { down: boolean }[] }
    let slip = 0
    let frames = 0
    let last: number | null = null
    for (let i = 0; i < 400; i++) {
      p.root.position.z += speed / 60
      p.root.updateMatrixWorld(true)
      p.animate(1 / 60)
      const z = inside.steps[0].down
        ? p.root.position.z + inside.rig.pos[BONE.L_Toe0 * 3 + 2] * p.scale
        : null
      if (i > 120 && z !== null && last !== null) {
        slip += Math.abs(z - last) * 60
        frames++
      }
      last = z
    }
    expect(frames, `${speed} m/s`).toBeGreaterThan(20)
    expect(slip / frames, `${speed} m/s`).toBeLessThan(0.1)
  }
})

test('guns and sticks are told apart by shape', () => {
  const box = (h: number, l: number, z: number) =>
    new Mesh(new BoxGeometry(0.03, h, l).translate(0, 0, z))
  expect(gripOf(box(0.1, 0.2, 0.1)).kind).toBe('pistol')
  expect(gripOf(box(0.12, 1, 0.2)).kind).toBe('long')
  expect(gripOf(box(0.032, 1.15, 0.38)).kind).toBe('stick')
})

test('a knocked down body stays near, bends the right way, and comes to rest', async () => {
  await RAPIER.init()
  const cases: [name: string, force: Vector3, dead: boolean][] = [
    ['punch', new Vector3(0, 33, -90), false],
    ['kick from behind', new Vector3(0, 60, 170), false],
    ['fatal shot', new Vector3(0, 0, -130), true]
  ]
  for (const [name, force, dead] of cases) {
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    world.timestep = 1 / 60
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(20, 1, 20)
        .setTranslation(0, -1, 0)
        .setCollisionGroups((1 << 16) | 0xffff)
    )
    const rig = new Rig(new Rest(clips.binds.m))
    clips.sample(clips.list.m_idle, 0, rig.local, rig.hips, 1, false, 1)
    rig.fk()
    const doll = new Ragdoll(
      world,
      rig,
      new Matrix4(),
      1,
      new Vector3(),
      { bone: 'spine', force },
      dead
    )
    const hips = new Vector3()
    const before = new Vector3()
    for (let i = 0; i < 240; i++) {
      world.step()
      doll.update(1 / 60)
      doll.write(rig, new Matrix4(), 1)
      if (i === 200) before.copy(doll.hips(hips))
      for (const side of ['L', 'R']) {
        const [hip, knee, ankle] = ['Thigh', 'Calf', 'Foot'].map(
          n => new Vector3(...at(rig, `${side}_${n}`))
        )
        const bend = knee.clone().sub(hip).angleTo(ankle.clone().sub(knee))
        expect(bend, `${name} knee`).toBeLessThan(2.9)
      }
      expect(Math.min(at(rig, 'Head')[1], at(rig, 'L_Foot')[1]), name).toBeGreaterThan(-0.05)
    }
    expect(Math.hypot(hips.x, hips.z), name).toBeLessThan(1.6)
    expect(doll.hips(hips).distanceTo(before), name).toBeLessThan(0.02)
    expect(hips.y, name).toBeLessThan(0.35)
    world.free()
  }
})
