/**
 * Stage 1 of the people bake. Reads downloaded Rocketbox FBX files and writes compact copies to assets-src/people.
 * Run it only to change the set of avatars or clips, because the outputs are tracked in Git.
 *
 * Usage: bun tools/bake_people_extract.mjs body|clip path/to/a.fbx ...
 *        bun tools/bake_people_extract.mjs library path/to/AnimationLibrary_Godot_Standard.glb [clip names]
 *        The second Quaternius library names its bones as Unreal does. Pass clip names to keep only those.
 */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { BONE, BONES, FACE, FACE_AT, load, SRC, save } from './bake_people_lib.mjs'

// FBXLoader asks for image elements. Nothing here needs the pixels.
globalThis.document = {
  createElementNS: () => ({ addEventListener() {}, removeEventListener() {} })
}
const [kind, ...files] = process.argv.slice(2)
const FPS = 30
const MAX_SECONDS = 16
const short = n => n.replace(/^Bip0\d_/, '')

/** Source bones behind each face bone. The middle of the brow moves with both sides. */
const FACIAL = {
  MUpperLip: ['UpperLip'],
  LUpperlip: ['UpperLip'],
  RUpperlip: ['UpperLip'],
  MBottomLip: ['LowerLip'],
  LMouthBottom: ['LowerLip'],
  RMouthBottom: ['LowerLip'],
  LMouthCorner: ['L_Corner'],
  RMouthCorner: ['R_Corner'],
  LInnerEyebrow: ['L_BrowIn'],
  RInnerEyebrow: ['R_BrowIn'],
  MMiddleEyebrow: ['L_BrowIn', 'R_BrowIn'],
  LOuterEyebrow: ['L_BrowOut'],
  ROuterEyebrow: ['R_BrowOut'],
  LEyeBlinkBottom: ['L_LidLow'],
  REyeBlinkBottom: ['R_LidLow'],
  LCheek: ['L_Cheek'],
  RCheek: ['R_Cheek'],
  LCaninus: ['L_Cheek'],
  RCaninus: ['R_Cheek']
}

/** Slots that take over a source bone. Fingertips and minor facial bones fold into the nearest kept bone. */
function canon(bone) {
  for (let b = bone; b; b = b.parent) {
    const n = short(b.name)
    if (n in FACIAL) return FACIAL[n].map(f => FACE_AT + FACE.indexOf(f))
    if (n in BONE) return [BONE[n]]
    if (/^Bip0\d$/.test(n)) return [0]
  }
  return [0]
}

function body(name, g) {
  let mesh
  g.traverse(o => {
    if (o.isSkinnedMesh) mesh = o
  })
  const { position, normal, uv, skinIndex, skinWeight } = mesh.geometry.attributes
  const groups = mesh.geometry.groups.length
    ? mesh.geometry.groups
    : [{ start: 0, count: position.count, materialIndex: 0 }]
  const mats = [mesh.material].flat().map(m => m.name)
  const map = mesh.skeleton.bones.map(canon)
  const seen = new Map()
  const out = { pos: [], nrm: [], uv: [], si: [], sw: [], tri: [], mat: [] }
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)
  for (const gr of groups)
    for (let i = gr.start; i < gr.start + gr.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).multiplyScalar(0.01)
      n.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize()
      const key = [
        ...p.toArray().map(v => v.toFixed(5)),
        ...n.toArray().map(v => v.toFixed(2)),
        uv.getX(i).toFixed(5),
        uv.getY(i).toFixed(5),
        gr.materialIndex
      ].join()
      let v = seen.get(key)
      if (v === undefined) {
        v = seen.size
        seen.set(key, v)
        out.pos.push(p.x, p.y, p.z)
        out.nrm.push(n.x, n.y, n.z)
        out.uv.push(uv.getX(i), 1 - uv.getY(i))
        const w = new Map()
        for (let k = 0; k < 4; k++) {
          const s = skinWeight.getComponent(i, k)
          const to = map[skinIndex.getComponent(i, k)]
          if (s > 0) for (const b of to) w.set(b, (w.get(b) ?? 0) + s / to.length)
        }
        const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4)
        const sum = top.reduce((a, b) => a + b[1], 0) || 1
        const share = [0, 1, 2, 3].map(k => Math.round(((top[k]?.[1] ?? 0) / sum) * 255))
        // Weights that fall short of 255 would pull the point towards the origin.
        share[0] += 255 - share.reduce((a, b) => a + b, 0)
        out.si.push(...[0, 1, 2, 3].map(k => top[k]?.[0] ?? 0))
        out.sw.push(...share)
      }
      out.tri.push(v)
      if (out.tri.length % 3 === 1) out.mat.push(gr.materialIndex)
    }
  const bind = new Float32Array(BONES.length * 7)
  const q = new THREE.Quaternion()
  g.traverse(o => {
    const b = BONE[short(o.name)]
    if (b === undefined) return
    o.matrixWorld.decompose(p, q, n)
    bind.set([p.x / 100, p.y / 100, p.z / 100, q.x, q.y, q.z, q.w], b * 7)
  })
  for (let b = 0; b < BONES.length; b++)
    if (!bind[b * 7 + 6] && !bind[b * 7 + 3]) {
      const up = BONE[BONES[b][1]]
      bind.copyWithin(b * 7, up * 7, up * 7 + 7)
    }
  save(
    path.join(SRC, 'bodies', `${name}.bin.gz`),
    { name, mats },
    {
      bind,
      pos: new Float32Array(out.pos),
      nrm: new Int8Array(out.nrm.map(v => Math.round(v * 127))),
      uv: new Float32Array(out.uv),
      si: new Uint8Array(out.si),
      sw: new Uint8Array(out.sw),
      mat: new Uint8Array(out.mat),
      tri: new Uint16Array(out.tri)
    }
  )
  console.log(name, 'verts', seen.size, 'tris', out.mat.length, mats.join())
}

/** World-space rotations of every canonical bone plus the hips position, at 30 frames a second. */
function clip(name, g) {
  const c = g.animations[0]
  const mixer = new THREE.AnimationMixer(g)
  mixer.clipAction(c).play()
  const bones = BONES.map(([n]) => g.getObjectByName(`Bip01_${n}`))
  const frames = Math.round(Math.min(c.duration, MAX_SECONDS) * FPS) + 1
  const rot = new Int16Array(frames * BONES.length * 4)
  const hips = new Float32Array(frames * 3)
  const q = new THREE.Quaternion()
  const p = new THREE.Vector3()
  const s = new THREE.Vector3()
  for (let f = 0; f < frames; f++) {
    mixer.setTime(Math.min(f / FPS, c.duration - 1e-4))
    g.updateMatrixWorld(true)
    bones.forEach((b, i) => {
      b.matrixWorld.decompose(p, q, s)
      if (i === 0) hips.set([p.x / 100, p.y / 100, p.z / 100], f * 3)
      rot.set(
        [q.x, q.y, q.z, q.w].map(v => Math.round(v * 32767)),
        (f * BONES.length + i) * 4
      )
    })
  }
  save(
    path.join(SRC, 'clips', `${name}.bin.gz`),
    { name, frames, fps: FPS, full: c.duration },
    { rot, hips }
  )
  console.log(
    name,
    frames,
    'travel',
    hips
      .slice(-3)
      .map((v, i) => +(v - hips[i]).toFixed(2))
      .join()
  )
}

const LIBRARY = {
  Pelvis: 'hips',
  Spine: 'spine001',
  Spine1: 'spine002',
  Spine2: 'spine003',
  Neck: 'neck',
  Head: 'head'
}
for (const s of ['L', 'R']) {
  const limbs = {
    Clavicle: 'shoulder',
    UpperArm: 'upper_arm',
    Forearm: 'forearm',
    Hand: 'hand',
    Thigh: 'thigh',
    Calf: 'shin',
    Foot: 'foot',
    Toe0: 'toe'
  }
  for (const [a, b] of Object.entries(limbs)) LIBRARY[`${s}_${a}`] = b + s
  ;['thumb', 'f_index', 'f_middle', 'f_ring', 'f_pinky'].forEach((f, i) => {
    LIBRARY[`${s}_Finger${i}`] = `${f}01${s}`
    LIBRARY[`${s}_Finger${i}1`] = `${f}02${s}`
  })
}

/** The same bones under the Unreal names of the second Quaternius library. */
const UNREAL = {
  Pelvis: 'pelvis',
  Spine: 'spine_01',
  Spine1: 'spine_02',
  Spine2: 'spine_03',
  Neck: 'neck_01',
  Head: 'Head'
}
for (const s of ['L', 'R']) {
  const e = s.toLowerCase()
  const limbs = {
    Clavicle: 'clavicle',
    UpperArm: 'upperarm',
    Forearm: 'lowerarm',
    Hand: 'hand',
    Thigh: 'thigh',
    Calf: 'calf',
    Foot: 'foot',
    Toe0: 'ball'
  }
  for (const [a, b] of Object.entries(limbs)) UNREAL[`${s}_${a}`] = `${b}_${e}`
  ;['thumb', 'index', 'middle', 'ring', 'pinky'].forEach((f, i) => {
    UNREAL[`${s}_Finger${i}`] = `${f}_01_${e}`
    UNREAL[`${s}_Finger${i}1`] = `${f}_02_${e}`
  })
}

/**
 * Retargets the Quaternius library. Each source rotation is applied as a world-space change from the rest pose,
 * after the Rocketbox bind pose is turned into the same T-pose as the source.
 */
async function library(file, only) {
  globalThis.self = globalThis
  const g = await new GLTFLoader().parseAsync(await Bun.file(file).arrayBuffer(), '')
  g.scene.updateMatrixWorld(true)
  const unreal = !g.scene.getObjectByName('DEF-hips')
  const src = BONES.map(([n]) =>
    g.scene.getObjectByName(unreal ? (UNREAL[n] ?? '') : `DEF-${LIBRARY[n]}`)
  )
  const bind = load(path.join(SRC, 'bodies/Male_Adult_15.bin.gz')).bind
  const at = i => new THREE.Vector3().fromArray(bind, i * 7)
  const from = i => new THREE.Vector3().setFromMatrixPosition(src[i].matrixWorld)
  const rest = src.map(b => b?.getWorldQuaternion(new THREE.Quaternion()))
  const S = new THREE.Vector3()
  const basis = (x, y) => {
    const a = x.clone().normalize()
    const c = a.clone().cross(y).normalize()
    return new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(a, c.clone().cross(a), c)
    )
  }
  const pose = BONES.map(([n], i) => {
    const q = new THREE.Quaternion().fromArray(bind, i * 7 + 3)
    const [, s, part] = n.match(/^([LR])_(.+)$/) ?? []
    const next = {
      UpperArm: 'Forearm',
      Forearm: 'Hand',
      Thigh: 'Calf',
      Calf: 'Foot',
      Foot: 'Toe0'
    }[part]
    let turn
    if (next) {
      const j = BONE[`${s}_${next}`]
      const a = at(j).sub(at(i))
      const b = from(j).sub(from(i))
      if (part === 'Foot') a.y = b.y = 0
      turn = new THREE.Quaternion().setFromUnitVectors(a.normalize(), b.normalize())
    } else if (part === 'Hand' || /^Finger[1-4]/.test(part ?? '')) {
      const [h, m, a, b] = ['Hand', 'Finger2', 'Finger1', 'Finger4'].map(k => BONE[`${s}_${k}`])
      const t = basis(at(m).sub(at(h)), at(a).sub(at(b)))
      turn = basis(from(m).sub(from(h)), from(a).sub(from(b))).multiply(t.invert())
    } else if (/^Finger0/.test(part ?? '')) {
      const [a, b] = [BONE[`${s}_Finger0`], BONE[`${s}_Finger01`]]
      const hand = BONE[`${s}_Hand`]
      turn = basis(from(b).sub(from(a)), from(hand).sub(from(a))).multiply(
        basis(at(b).sub(at(a)), at(hand).sub(at(a))).invert()
      )
    }
    return turn ? turn.multiply(q) : q
  })
  const legs = at(0).y / from(0).y
  const mixer = new THREE.AnimationMixer(g.scene)
  const home = from(0)
  for (const c of g.animations) {
    if (only.length && !only.includes(c.name)) continue
    mixer.stopAllAction()
    mixer.clipAction(c).play()
    const frames = Math.round(c.duration * FPS) + 1
    const rot = new Int16Array(frames * BONES.length * 4)
    const hips = new Float32Array(frames * 3)
    const q = new THREE.Quaternion()
    for (let f = 0; f < frames; f++) {
      mixer.setTime(Math.min(f / FPS, c.duration - 1e-4))
      g.scene.updateMatrixWorld(true)
      S.copy(from(0)).sub(home).multiplyScalar(legs)
      hips.set([S.x, S.y + at(0).y, S.z], f * 3)
      BONES.forEach((_, i) => {
        if (src[i])
          q.copy(src[i].getWorldQuaternion(new THREE.Quaternion()))
            .multiply(rest[i].clone().invert())
            .multiply(pose[i])
        else {
          // Eyes, jaw, and eyelids ride on the head.
          const h = BONE.Head
          q.fromArray(rot, (f * BONES.length + h) * 4).normalize()
          q.multiply(new THREE.Quaternion().fromArray(bind, h * 7 + 3).invert()).multiply(
            new THREE.Quaternion().fromArray(bind, i * 7 + 3)
          )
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
    save(
      path.join(SRC, 'clips', `u_${c.name}.bin.gz`),
      { name: `u_${c.name}`, frames, fps: FPS, full: c.duration },
      { rot, hips }
    )
    console.log(
      c.name,
      frames,
      'travel',
      hips
        .slice(-3)
        .map((v, i) => +(v - hips[i]).toFixed(2))
        .join()
    )
  }
}

mkdirSync(path.join(SRC, 'bodies'), { recursive: true })
mkdirSync(path.join(SRC, 'clips'), { recursive: true })
if (kind === 'library') await library(files[0], files.slice(1))
else
  for (const f of files) {
    const g = new FBXLoader().parse(await Bun.file(f).arrayBuffer(), '')
    g.updateMatrixWorld(true)
    ;(kind === 'body' ? body : clip)(path.basename(f, '.fbx'), g)
  }
