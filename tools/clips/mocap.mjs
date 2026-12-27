/**
 * Retargets a stretch of a CMU motion capture file (BVH) to the people skeleton and writes it to assets-src/people/clips
 * as c_name.bin.gz. The clip starts at the origin, faces +z, and stands on the ground.
 *
 * Usage: bun tools/clips/mocap.mjs path/to/file.bvh name [from seconds] [to seconds]
 */
import path from 'node:path'
import * as THREE from 'three'
import { BONE, BONES, load, PARENT, SRC, save } from '../bake_people_lib.mjs'

const FPS = 30
const [file, name, from = '0', to = '1e9'] = process.argv.slice(2)

const NAMES = {
  Pelvis: 'Hips',
  Spine: 'LowerBack',
  Spine1: 'Spine',
  Spine2: 'Spine1',
  Neck: 'Neck1',
  Head: 'Head'
}
for (const [s, side] of [
  ['L', 'Left'],
  ['R', 'Right']
]) {
  const limbs = {
    Clavicle: 'Shoulder',
    UpperArm: 'Arm',
    Forearm: 'ForeArm',
    Hand: 'Hand',
    Thigh: 'UpLeg',
    Calf: 'Leg',
    Foot: 'Foot',
    Toe0: 'ToeBase'
  }
  for (const [a, b] of Object.entries(limbs)) NAMES[`${s}_${a}`] = side + b
}

/** Reads the joints and frames of a BVH file. Each joint keeps its channel names and where they start in a frame. */
function parse(text) {
  const [head, motion] = text.split('MOTION')
  const joints = {}
  const stack = []
  let last = null
  let channels = 0
  for (const line of head.split('\n')) {
    const w = line.trim().split(/\s+/)
    if (w[0] === 'ROOT' || w[0] === 'JOINT') {
      last = new THREE.Bone()
      last.name = w[1]
      joints[w[1]] = last
      stack.at(-1)?.add(last)
    } else if (w[0] === 'End') last = new THREE.Bone()
    else if (w[0] === '{') stack.push(last)
    else if (w[0] === '}') stack.pop()
    else if (w[0] === 'OFFSET') stack.at(-1).position.set(+w[1], +w[2], +w[3])
    else if (w[0] === 'CHANNELS') {
      stack.at(-1).userData = { at: channels, channels: w.slice(2) }
      channels += +w[1]
    }
  }
  const rows = motion.trim().split('\n')
  const step = +rows[1].split(':')[1]
  const frames = rows.slice(2).map(r => Float32Array.from(r.trim().split(/\s+/), Number))
  return { joints, step, frames }
}

const { joints, step, frames } = parse(await Bun.file(file).text())
const scene = new THREE.Group()
scene.add(joints.Hips)
scene.updateMatrixWorld(true)
const E = new THREE.Euler()
const D = Math.PI / 180

/** Poses the source skeleton at a time in seconds. */
function pose(t) {
  const row = frames[Math.min(frames.length - 1, Math.round(t / step))]
  for (const j of Object.values(joints)) {
    const { at, channels } = j.userData
    const v = {}
    channels.forEach((c, i) => {
      v[c] = row[at + i]
    })
    if ('Xposition' in v) j.position.set(v.Xposition, v.Yposition, v.Zposition)
    // BVH turns in the order its channels are listed, which is Euler order ZYX for this data.
    const order = channels
      .filter(c => c.endsWith('rotation'))
      .map(c => c[0])
      .join('')
    j.quaternion.setFromEuler(E.set(v.Xrotation * D, v.Yrotation * D, v.Zrotation * D, order))
  }
  scene.updateMatrixWorld(true)
}

const src = BONES.map(([n]) => joints[NAMES[n]])
const bind = load(path.join(SRC, 'bodies/Male_Adult_15.bin.gz')).bind
const at = i => new THREE.Vector3().fromArray(bind, i * 7)
const where = i => new THREE.Vector3().setFromMatrixPosition(src[i].matrixWorld)
const rest = src.map(b => b?.getWorldQuaternion(new THREE.Quaternion()))

// Turns each limb of our bind pose onto the direction of the same limb in the source's rest pose.
const fit = BONES.map(([n], i) => {
  const q = new THREE.Quaternion().fromArray(bind, i * 7 + 3)
  const [, s, part] = n.match(/^([LR])_(.+)$/) ?? []
  const next = { UpperArm: 'Forearm', Forearm: 'Hand', Thigh: 'Calf', Calf: 'Foot', Foot: 'Toe0' }[
    part
  ]
  if (!next) return q
  const j = BONE[`${s}_${next}`]
  const a = at(j).sub(at(i))
  const b = where(j).sub(where(i))
  if (part === 'Foot') a.y = b.y = 0
  return new THREE.Quaternion().setFromUnitVectors(a.normalize(), b.normalize()).multiply(q)
})
// The hand keeps the line of the forearm, because the capture has no finger joints to read its roll from.
for (const s of ['L', 'R']) {
  const [h, f] = [BONE[`${s}_Hand`], BONE[`${s}_Forearm`]]
  fit[h] = fit[f]
    .clone()
    .multiply(new THREE.Quaternion().fromArray(bind, f * 7 + 3).invert())
    .multiply(new THREE.Quaternion().fromArray(bind, h * 7 + 3))
}

const leg = (p, s) =>
  p(BONE[`${s}_Calf`]).distanceTo(p(BONE[`${s}_Thigh`])) +
  p(BONE[`${s}_Foot`]).distanceTo(p(BONE[`${s}_Calf`]))
const scale = leg(at, 'L') / leg(where, 'L')

// The capture's hip joints sit lower under its root than ours do, so the pelvis goes where it puts our hip joints on theirs.
const middle = p => p(BONE.L_Thigh).add(p(BONE.R_Thigh)).multiplyScalar(0.5)
const drop = middle(at)
  .sub(at(0))
  .applyQuaternion(new THREE.Quaternion().fromArray(bind, 3).invert())
const start = +from
const end = Math.min(+to, (frames.length - 1) * step)
const n = Math.round((end - start) * FPS) + 1
// Face +z on the first frame: the left hip lies towards +x.
pose(start)
const across = where(BONE.L_Thigh).sub(where(BONE.R_Thigh))
scene.rotation.y = Math.atan2(across.z, across.x)
pose(start)
const home = middle(where)

const rot = new Int16Array(n * BONES.length * 4)
const hips = new Float32Array(n * 3)
const q = new THREE.Quaternion()
let low = 1e9
for (let f = 0; f < n; f++) {
  pose(start + f / FPS)
  const p = middle(where).sub(home).multiplyScalar(scale)
  p.y += home.y * scale
  // Our pelvis turns as theirs does, away from the rest pose.
  q.copy(src[0].getWorldQuaternion(new THREE.Quaternion()))
    .multiply(rest[0].clone().invert())
    .multiply(fit[0])
  p.sub(drop.clone().applyQuaternion(q))
  hips.set([p.x, p.y, p.z], f * 3)
  for (const s of ['L', 'R']) low = Math.min(low, where(BONE[`${s}_Foot`]).y * scale)
  BONES.forEach((_, i) => {
    if (src[i])
      q.copy(src[i].getWorldQuaternion(new THREE.Quaternion()))
        .multiply(rest[i].clone().invert())
        .multiply(fit[i])
    else {
      // Fingers, eyes, and the jaw ride on the nearest bone that the capture has.
      let h = PARENT[i]
      while (!src[h]) h = PARENT[h]
      q.fromArray(rot, (f * BONES.length + h) * 4)
        .normalize()
        .multiply(new THREE.Quaternion().fromArray(bind, h * 7 + 3).invert())
        .multiply(new THREE.Quaternion().fromArray(bind, i * 7 + 3))
    }
    rot.set(
      q
        .normalize()
        .toArray()
        .map(v => Math.round(v * 32767)),
      (f * BONES.length + i) * 4
    )
  })
}
// The lowest ankle of the stretch stands at the height of our own ankle.
const lift = at(BONE.L_Foot).y - low
for (let f = 0; f < n; f++) hips[f * 3 + 1] += lift
save(
  path.join(SRC, 'clips', `c_${name}.bin.gz`),
  { name: `c_${name}`, frames: n, fps: FPS, full: end - start },
  { rot, hips }
)
console.log(`c_${name}`, n, 'frames', 'scale', scale.toFixed(4), 'lift', lift.toFixed(3))
