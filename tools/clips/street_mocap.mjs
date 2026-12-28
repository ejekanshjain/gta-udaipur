/**
 * Stage 1 for recorded street motion. Fits BVH recordings to the game's skeleton and writes the parts listed in TAKES to
 * assets-src/people/clips. Run it only to change that list, because the outputs are tracked in Git.
 *
 * Usage: bun tools/clips/street_mocap.mjs folder_with_bvh_files [clip names]
 * CMU files are named 13_23.bvh and 100STYLE files Old_FW.bvh. assets-src/README.md says where they come from.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { qlocal, qmul, Rest, Rig } from '../../src/people/rig.ts'
import { BONE, BONES, load, NB, PARENT, SRC, save } from '../bake_people_lib.mjs'
import { TAKES } from './takes.mjs'

const FPS = 30
const REST = new Rest(load(path.join(SRC, 'bodies/Male_Adult_15.bin.gz')).bind)
const CMU = {
  Pelvis: 'Hips',
  Spine: 'LowerBack',
  Spine1: 'Spine',
  Spine2: 'Spine1',
  Neck: 'Neck1',
  Head: 'Head'
}
const STYLE = {
  Pelvis: 'Hips',
  Spine: 'Chest',
  Spine1: 'Chest2',
  Spine2: 'Chest4',
  Neck: 'Neck',
  Head: 'Head'
}
for (const [s, n] of [
  ['L', 'Left'],
  ['R', 'Right']
]) {
  const limbs = [
    ['Clavicle', 'Shoulder', 'Collar'],
    ['UpperArm', 'Arm', 'Shoulder'],
    ['Forearm', 'ForeArm', 'Elbow'],
    ['Hand', 'Hand', 'Wrist'],
    ['Thigh', 'UpLeg', 'Hip'],
    ['Calf', 'Leg', 'Knee'],
    ['Foot', 'Foot', 'Ankle'],
    ['Toe0', 'ToeBase', 'Toe']
  ]
  for (const [bone, cmu, style] of limbs) {
    CMU[`${s}_${bone}`] = n + cmu
    STYLE[`${s}_${bone}`] = n + style
  }
}

/** Reads a BVH file into joints with parents, offsets, and channels, plus the numbers of every frame. */
function parse(text) {
  const joints = []
  const stack = []
  const [head, tail] = text.split('MOTION')
  let width = 0
  let end = false
  for (const line of head.split('\n')) {
    const w = line.trim().split(/\s+/)
    if (w[0] === 'ROOT' || w[0] === 'JOINT')
      joints.push({ name: w[1], up: stack.at(-1) ?? -1, offset: null, channels: [], at: 0 })
    else if (w[0] === 'End') end = true
    else if (w[0] === '{') stack.push(end ? -2 : joints.length - 1)
    else if (w[0] === '}') {
      stack.pop()
      end = false
    } else if (w[0] === 'OFFSET' && !end) joints.at(-1).offset = w.slice(1, 4).map(Number)
    else if (w[0] === 'CHANNELS') {
      const j = joints.at(-1)
      j.channels = w.slice(2)
      j.at = width
      width += j.channels.length
    }
  }
  const lines = tail.trim().split('\n')
  return { joints, step: Number(lines[1].split(':')[1]), rows: lines.slice(2) }
}

const AXIS = {
  X: new THREE.Vector3(1, 0, 0),
  Y: new THREE.Vector3(0, 1, 0),
  Z: new THREE.Vector3(0, 0, 1)
}

/** World rotations and positions of every joint in one row of numbers. Without a row, the pose of the bare skeleton. */
function solve(joints, row) {
  const rot = []
  const pos = []
  for (const j of joints) {
    const q = new THREE.Quaternion()
    const p = new THREE.Vector3(...j.offset)
    if (row)
      j.channels.forEach((c, i) => {
        const v = row[j.at + i]
        if (c.endsWith('position'))
          p['XYZ'.indexOf(c[0]) === 0 ? 'x' : c[0] === 'Y' ? 'y' : 'z'] = v
        else q.multiply(new THREE.Quaternion().setFromAxisAngle(AXIS[c[0]], (v * Math.PI) / 180))
      })
    if (j.up >= 0) {
      p.applyQuaternion(rot[j.up]).add(pos[j.up])
      q.premultiply(rot[j.up])
    }
    rot.push(q)
    pos.push(p)
  }
  return { rot, pos }
}

const basis = (x, y) => {
  const a = x.clone().normalize()
  const c = a.clone().cross(y).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(a, c.clone().cross(a), c)
  )
}
/** Fingers as a standing person holds them, because the recordings have none. */
const LOOSE = (() => {
  const c = load(path.join(SRC, 'clips/m_idle_breathe_01.bin.gz'))
  const rot = Float32Array.from(c.rot.subarray(0, NB * 4), v => v / 32767)
  const local = new Float32Array(NB * 4)
  for (let b = 1; b < NB; b++) qlocal(local, b * 4, rot, PARENT[b] * 4, rot, b * 4)
  return local
})()

/** Fits seconds from to until of a recording to the game's skeleton, as world rotations and hip positions. */
function fit(file, from, until) {
  const { joints, step, rows } = parse(readFileSync(file, 'utf8'))
  const style = joints.some(j => j.name === 'Chest4')
  const map = style ? STYLE : CMU
  const src = BONES.map(([n]) => joints.findIndex(j => j.name === map[n]))
  // Both sets stand in a T with the palms down: CMU in its first row, 100STYLE in the bare skeleton.
  const tee = solve(joints, style ? null : rows[0].trim().split(/\s+/).map(Number))
  const at = i => new THREE.Vector3().fromArray(REST.pos, i * 3)
  const has = i => tee.pos[src[i]]
  const pose = BONES.map(([n], i) => {
    const q = new THREE.Quaternion().fromArray(REST.rot, i * 4)
    const [, s, part] = n.match(/^([LR])_(.+)$/) ?? []
    const next = {
      UpperArm: 'Forearm',
      Forearm: 'Hand',
      Thigh: 'Calf',
      Calf: 'Foot',
      Foot: 'Toe0'
    }[part]
    if (next) {
      const j = BONE[`${s}_${next}`]
      const a = at(j).sub(at(i))
      const b = has(j).clone().sub(has(i))
      if (part === 'Foot') a.y = b.y = 0
      return new THREE.Quaternion().setFromUnitVectors(a.normalize(), b.normalize()).multiply(q)
    }
    if (part === 'Hand') {
      const [m, a, b] = ['Finger2', 'Finger1', 'Finger4'].map(k => at(BONE[`${s}_${k}`]))
      return basis(new THREE.Vector3(s === 'L' ? 1 : -1, 0, 0), AXIS.Z)
        .multiply(basis(m.sub(at(i)), a.sub(b)).invert())
        .multiply(q)
    }
    return q
  })
  const leg = (of, k) =>
    of(BONE.L_Thigh).distanceTo(of(BONE.L_Calf)) + of(BONE.L_Calf).distanceTo(of(BONE.L_Foot)) * k
  const scale = leg(at, 1) / leg(has, 1)
  const first = style ? 0 : 1
  const last = Math.min(rows.length - 1, Math.round(until / step) + first)
  const frames = Math.floor((Math.min(until, (last - first) * step) - from) * FPS) + 1
  const rot = new Float32Array(frames * NB * 4)
  const hips = new Float32Array(frames * 3)
  const q = new THREE.Quaternion()
  for (let f = 0; f < frames; f++) {
    const row = rows[Math.min(last, Math.round((from + f / FPS) / step) + first)]
    const now = solve(joints, row.trim().split(/\s+/).map(Number))
    now.pos[0].multiplyScalar(scale).toArray(hips, f * 3)
    for (let b = 0; b < NB; b++) {
      const o = (f * NB + b) * 4
      if (src[b] >= 0) {
        q.copy(now.rot[src[b]]).multiply(tee.rot[src[b]].clone().invert()).multiply(pose[b])
        q.normalize().toArray(rot, o)
      } else {
        qmul(
          rot,
          o,
          rot,
          (f * NB + PARENT[b]) * 4,
          /Finger/.test(BONES[b][0]) ? LOOSE : REST.local,
          b * 4
        )
      }
    }
  }
  return { rot, hips, frames }
}

/** Turns a take about the upright axis and moves it over the origin. */
function face(c, yaw) {
  const t = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
  for (let i = 0; i < c.rot.length; i += 4) qmul(c.rot, i, t, 0, c.rot, i)
  const [x, z] = [c.hips[0], c.hips[2]]
  for (let f = 0; f < c.frames; f++) {
    const [a, b] = [c.hips[f * 3] - x, c.hips[f * 3 + 2] - z]
    c.hips[f * 3] = a * Math.cos(yaw) + b * Math.sin(yaw)
    c.hips[f * 3 + 2] = b * Math.cos(yaw) - a * Math.sin(yaw)
  }
}

/** The way the hips face in one frame. */
const heading = (c, f) => {
  const [l, r] = ['L', 'R'].map(s => joint(c, f, BONE[`${s}_Thigh`]))
  return Math.atan2(r[2] - l[2], l[0] - r[0])
}
const RIG = new Rig(REST)
/** Poses the shared rig from one frame. */
function stand(c, f) {
  const o = f * NB * 4
  for (let b = 0; b < NB; b++) {
    if (PARENT[b] < 0) for (let k = 0; k < 4; k++) RIG.local[k] = c.rot[o + k]
    else qlocal(RIG.local, b * 4, c.rot, o + PARENT[b] * 4, c.rot, o + b * 4)
  }
  RIG.hips.set(c.hips.subarray(f * 3, f * 3 + 3))
  RIG.fk()
}
function joint(c, f, b) {
  stand(c, f)
  return [...RIG.pos.subarray(b * 3, b * 3 + 3)]
}

/** Puts the soles on the ground: the lowest foot of most frames stands where the bind pose has it. */
function settle(c) {
  const low = []
  for (let f = 0; f < c.frames; f++) {
    stand(c, f)
    const gap = ['L_Foot', 'R_Foot', 'L_Toe0', 'R_Toe0'].map(
      n => RIG.pos[BONE[n] * 3 + 1] - REST.pos[BONE[n] * 3 + 1]
    )
    low.push(Math.min(...gap))
  }
  low.sort((a, b) => a - b)
  const y = low[Math.floor(low.length * 0.3)]
  for (let f = 0; f < c.frames; f++) c.hips[f * 3 + 1] -= y
}

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
/**
 * Finds the steadiest single stride in a long walk: from one heel strike to the next of the same foot, straight ahead.
 * Short takes may hold two strikes of the right foot only.
 */
function stride(c, foot = BONE.L_Foot) {
  const ahead = []
  const way = []
  const L = []
  for (let f = 0; f < c.frames; f++) {
    way.push(heading(c, f))
    const l = [...RIG.pos.subarray(foot * 3, foot * 3 + 3)]
    L.push(l)
    ahead.push((l[0] - RIG.pos[0]) * Math.sin(way[f]) + (l[2] - RIG.pos[2]) * Math.cos(way[f]))
  }
  const hits = []
  for (let f = 4; f < c.frames - 4; f++) {
    let top = ahead[f] > 0.08
    for (let k = -4; k <= 4; k++) if (ahead[f + k] > ahead[f]) top = false
    if (top && f - (hits.at(-1) ?? -9) > 8) hits.push(f)
  }
  let best = [1e9, 0, 1]
  const lens = hits
    .slice(1)
    .map((h, i) => h - hits[i])
    .sort((a, b) => a - b)
  const usual = lens[Math.floor(lens.length / 2)]
  for (let i = 0; i + 1 < hits.length; i++) {
    const [a, b] = [hits[i], hits[i + 1]]
    if (Math.abs(b - a - usual) > 2) continue
    const go = (k, j) =>
      Math.atan2(c.hips[j * 3] - c.hips[k * 3], c.hips[j * 3 + 2] - c.hips[k * 3 + 2])
    let bad = Math.abs(wrap(way[b] - way[a])) * 6 + Math.abs(wrap(go(a, b) - way[a])) * 2
    for (let n = 0; n < NB; n++) {
      let d = 0
      for (let k = 0; k < 4; k++) d += c.rot[(a * NB + n) * 4 + k] * c.rot[(b * NB + n) * 4 + k]
      bad += Math.acos(Math.min(1, Math.abs(d)))
    }
    if (bad < best[0]) best = [bad, a, b]
  }
  console.log('   strides', hits.length, 'usual', usual, 'gap', best[0].toFixed(2))
  if (hits.length < 2 && foot === BONE.L_Foot) return stride(c, BONE.R_Foot)
  return best
}

const part = (c, a, b) => ({
  rot: c.rot.slice(a * NB * 4, (b + 1) * NB * 4),
  hips: c.hips.slice(a * 3, (b + 1) * 3),
  frames: b - a + 1
})

const [folder, ...only] = process.argv.slice(2)
for (const [name, [file, from, until, how = {}]] of Object.entries(TAKES)) {
  if (only.length && !only.includes(name)) continue
  const at = [folder, `${folder}/cmu`, `${folder}/s100`]
    .map(d => path.join(d, `${file}.bvh`))
    .find(existsSync)
  if (!at) {
    console.log(name, 'has no recording', file)
    continue
  }
  let c = fit(at, from, until)
  if (how.walk) {
    const [, a, b] = stride(c)
    c = part(c, a, b)
    face(
      c,
      -Math.atan2(
        c.hips[(c.frames - 1) * 3] - c.hips[0],
        c.hips[(c.frames - 1) * 3 + 2] - c.hips[2]
      )
    )
  } else face(c, -heading(c, how.face ? Math.round(how.face * FPS) : 0) + (how.turn ?? 0))
  settle(c)
  save(
    path.join(SRC, 'clips', `${name}.bin.gz`),
    { name, frames: c.frames, fps: FPS, full: (c.frames - 1) / FPS },
    { rot: Int16Array.from(c.rot, v => Math.round(v * 32767)), hips: c.hips }
  )
  const end = [0, 1, 2].map(k => +(c.hips[(c.frames - 1) * 3 + k] - c.hips[k]).toFixed(2))
  console.log(name, c.frames, 'frames, travel', end.join(), 'hips', c.hips[1].toFixed(2))
}
