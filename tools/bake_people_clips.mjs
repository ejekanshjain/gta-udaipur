/**
 * Stage 2 of the people bake. Turns assets-src/people/clips into public/people/clips.bin.
 * Rotations become parent-relative, walk cycles start on the left heel strike, and long gestures are cut to one loop.
 *
 * Usage: bun tools/bake_people_clips.mjs
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { qbetween, qlocal, qmul, Rest, Rig } from '../src/people/rig.ts'
import { BONE, load, NB, OUT, PARENT, pack, SRC } from './bake_people_lib.mjs'
import { hero } from './clips/hero.mjs'
import { street } from './clips/street.mjs'

const rest = {
  m: new Rest(load(path.join(SRC, 'bodies/Male_Adult_15.bin.gz')).bind),
  f: new Rest(load(path.join(SRC, 'bodies/Female_Adult_06.bin.gz')).bind)
}

/** Reads a source clip into frames of parent-relative rotations. */
function read(name) {
  const c = load(path.join(SRC, 'clips', `${name}.bin.gz`))
  const rot = Float32Array.from(c.rot, v => v / 32767)
  const local = new Float32Array(rot.length)
  for (let f = 0; f < c.frames; f++)
    for (let b = 0; b < NB; b++) {
      const at = (f * NB + b) * 4
      if (PARENT[b] < 0) local.set(rot.subarray(at, at + 4), at)
      else qlocal(local, at, rot, (f * NB + PARENT[b]) * 4, rot, at)
    }
  return { local, hips: new Float32Array(c.hips), frames: c.frames, fps: c.fps }
}

const nlerp = (out, o, a, i, b, j, t, n = 4) => {
  const d =
    a[i] * b[j] + a[i + 1] * b[j + 1] + a[i + 2] * b[j + 2] + a[i + 3] * b[j + 3] < 0 ? -1 : 1
  let l = 0
  for (let k = 0; k < n; k++) {
    out[o + k] = a[i + k] * (1 - t) + b[j + k] * d * t
    l += out[o + k] ** 2
  }
  l = 1 / Math.sqrt(l)
  for (let k = 0; k < n; k++) out[o + k] *= l
}

/**
 * The action library twists whole forearms, but these meshes only have an elbow hinge there.
 * Moves most of that twist to the hand so sleeves do not wring at the elbow.
 */
function untwist(c) {
  for (let f = 0; f < c.frames; f++)
    for (const s of ['L', 'R']) {
      const e = (f * NB + BONE[`${s}_Forearm`]) * 4
      const h = (f * NB + BONE[`${s}_Hand`]) * 4
      const q = c.local
      let a = 2 * Math.atan2(q[e], q[e + 3])
      if (a > Math.PI) a -= Math.PI * 2
      if (a < -Math.PI) a += Math.PI * 2
      const t = a * 0.6
      const turn = [Math.sin(t / 2), 0, 0, Math.cos(t / 2)]
      qmul(q, e, q, e, [-turn[0], 0, 0, turn[3]], 0)
      qmul(q, h, turn, 0, q, h)
    }
  return c
}

/** Samples a clip at any time in frames. */
function at(c, f) {
  const i = Math.min(Math.floor(f), c.frames - 1)
  const j = Math.min(i + 1, c.frames - 1)
  const local = new Float32Array(NB * 4)
  for (let b = 0; b < NB; b++)
    nlerp(local, b * 4, c.local, (i * NB + b) * 4, c.local, (j * NB + b) * 4, f - i)
  const hips = [0, 1, 2].map(k => c.hips[i * 3 + k] * (1 - f + i) + c.hips[j * 3 + k] * (f - i))
  return { local, hips }
}

const make = (poses, fps) => ({
  local: Float32Array.from(poses.flatMap(p => [...p.local])),
  hips: Float32Array.from(poses.flatMap(p => [...p.hips])),
  frames: poses.length,
  fps
})

function rig(sex, pose) {
  const r = new Rig(rest[sex])
  r.local.set(pose.local)
  r.hips.set(pose.hips)
  r.fk()
  return r
}

/** Total angle between two poses, for finding loop points. */
function gap(c, i, j) {
  let s = 0
  for (let b = 0; b < NB; b++) {
    const a = (i * NB + b) * 4
    const d = (j * NB + b) * 4
    let q = 0
    for (let k = 0; k < 4; k++) q += c.local[a + k] * c.local[d + k]
    s += Math.acos(Math.min(1, Math.abs(q))) * (b < 25 ? 1 : 1.5)
  }
  return s
}

/** Cuts the best loop of about the wanted length and cross-fades its last half second into its start. */
function loop(c, seconds) {
  const want = Math.min(Math.round(seconds * c.fps), c.frames - 20)
  let best = [1e9, 0, c.frames - 1]
  for (let i = 0; i < c.frames - want; i += 3)
    for (let j = i + Math.round(want * 0.75); j < Math.min(c.frames, i + want * 1.2); j += 3) {
      const g = gap(c, i, j)
      if (g < best[0]) best = [g, i, j]
    }
  const [, i, j] = best
  const mix = Math.min(15, i)
  const poses = []
  for (let f = i; f < j; f++) {
    const p = at(c, f)
    const t = (f - (j - mix)) / mix
    if (mix && t > 0) {
      const q = at(c, f - j + i)
      const s = t * t * (3 - 2 * t)
      for (let b = 0; b < NB; b++) nlerp(p.local, b * 4, p.local, b * 4, q.local, b * 4, s)
      p.hips = p.hips.map((v, k) => v * (1 - s) + q.hips[k] * s)
    }
    poses.push(p)
  }
  poses.push(at(c, i))
  return make(poses, c.fps)
}

/** Removes travel, starts on the left heel strike, and records the ground covered by one cycle. */
function gait(c, sex) {
  const n = c.frames - 1
  const stride = c.hips[n * 3 + 2] - c.hips[2]
  let best = [-1e9, 0]
  for (let f = 0; f < n; f++) {
    const p = at(c, f)
    const r = rig(sex, p)
    const ahead = r.pos[BONE.L_Foot * 3 + 2] - r.pos[2]
    if (ahead > best[0]) best = [ahead, f]
  }
  const poses = []
  for (let f = 0; f <= n; f++) {
    const p = at(c, (f + best[1]) % n)
    p.hips[2] -= c.hips[2] + (stride * ((f + best[1]) % n)) / n
    p.hips[0] -= c.hips[0]
    poses.push(p)
  }
  poses[n] = poses[0]
  return { ...make(poses, c.fps), stride }
}

const cut = (c, a, b) => {
  const poses = []
  for (let f = Math.round(a * c.fps); f <= Math.min(Math.round(b * c.fps), c.frames - 1); f++)
    poses.push(at(c, f))
  return make(poses, c.fps)
}

/** Keeps every nth frame. */
const thin = (c, n) => {
  const poses = []
  const m = Math.max(1, Math.round((c.frames - 1) / n))
  for (let i = 0; i <= m; i++) poses.push(at(c, (i * (c.frames - 1)) / m))
  return { ...c, ...make(poses, (c.fps * m * 1) / (c.frames - 1)) }
}

/** Runs edit on the rig of every frame, with t from 0 to 1. */
const author = (c, sex, edit) => {
  const poses = []
  for (let f = 0; f < c.frames; f++) {
    const r = rig(sex, at(c, f))
    edit(r, f / (c.frames - 1 || 1))
    poses.push({ local: r.local.slice(), hips: [...r.hips] })
  }
  return { ...c, ...make(poses, c.fps) }
}

const lerp = (a, b, t) => a + (b - a) * t
const ease = t => t * t * (3 - 2 * t)
/** Reads keyed values: [[time, ...values], ...]. */
const keys = (k, t) => {
  let i = 0
  while (i < k.length - 2 && t > k[i + 1][0]) i++
  const s = ease(Math.min(1, Math.max(0, (t - k[i][0]) / (k[i + 1][0] - k[i][0]))))
  return k[i].slice(1).map((v, j) => v * (1 - s) + k[i + 1][j + 1] * s)
}
/** Leans a bone about the x axis. Positive leans forward. */
const pitch = (r, b, a) => {
  const q = [0, 0, 0, 1]
  qbetween(q, 0, 1, 0, 0, Math.cos(a), Math.sin(a))
  r.turn(b, q, 1, NB)
}
/** Turns a bone about the upright axis. Positive turns to the wearer's left. */
const twist = (r, b, a) => r.turn(b, [0, Math.sin(a / 2), 0, Math.cos(a / 2)], 1, NB)
const hold = (c, frame, frames, fps = 10) =>
  make(
    Array.from({ length: frames }, () => at(c, frame)),
    fps
  )

/**
 * Carries a runner upright: turns the back until the trunk leans by `lean` radians on average and the head sits `head`
 * radians ahead of the neck, and lifts the hips by `rise` metres over feet that stay where they were.
 */
function carried(c, sex, lean, head, rise = 0) {
  const mean = (c, angle) => {
    let sum = 0
    for (let f = 0; f < c.frames; f++) sum += angle(rig(sex, at(c, f)).pos)
    return sum / c.frames
  }
  const slant = (a, b) => p => Math.atan2(p[b * 3 + 2] - p[a * 3 + 2], p[b * 3 + 1] - p[a * 3 + 1])
  let out = c
  if (rise)
    out = author(out, sex, g => {
      const legs = ['L', 'R'].map(s => {
        const top = BONE[`${s}_Thigh`]
        const [hip, knee, foot] = [0, 1, 2].map(i => [
          ...g.pos.subarray((top + i) * 3, (top + i) * 3 + 3)
        ])
        const bend = knee.map((v, k) => v - (hip[k] + foot[k]) / 2)
        return { top, bend, foot, turn: [...g.rot.subarray((top + 2) * 4, (top + 2) * 4 + 4)] }
      })
      g.hips[1] += rise
      g.fk()
      for (const { top, bend, foot, turn } of legs) {
        g.reach(top, ...foot, ...bend)
        g.rot.set(turn, (top + 2) * 4)
        g.relocal(top + 2)
        g.fk(top + 2, top + 4)
      }
    })
  // Turning the back moves the neck less than the same turn at the hips would, so it takes a few passes.
  for (let i = 0; i < 3; i++) {
    const by = lean - mean(out, slant(BONE.Pelvis, BONE.Neck))
    out = author(out, sex, g => {
      pitch(g, BONE.Spine, by * 0.5)
      pitch(g, BONE.Spine1, by * 0.5)
    })
  }
  const up = head - mean(out, slant(BONE.Neck, BONE.Head))
  return author(out, sex, g => pitch(g, BONE.Neck, up))
}

const clips = {}
const put = (name, c, o = {}) => {
  clips[name] = { loop: true, ...c, ...o }
}

for (const s of ['m', 'f']) {
  const r = n => read(`${s}_${n}`)
  put(`${s}_idle`, thin(loop(r('idle_neutral_01'), 9), 2))
  put(`${s}_breathe`, thin(loop(r('idle_breathe_01'), 2.7), 2))
  put(`${s}_wait`, thin(loop(r('idle_waiting_01'), 12), 2))
  put(`${s}_slow`, gait(r('walk_slow_01'), s))
  put(`${s}_walk`, gait(r('walk_neutral'), s))
  put(`${s}_talk`, thin(loop(r('gestic_talk_neutral_01'), 11), 2))
  put(`${s}_talk2`, thin(loop(r('gestic_talk_excited_01'), 10), 2))
  put(`${s}_listen`, thin(loop(r('gestic_listen_neutral_01'), 8), 2))
  put(`${s}_phone`, thin(loop(r('cell_phone_talk_01'), 8), 2))
  put(`${s}_text`, thin(loop(r('cell_phone_textmessage'), 7), 2))
  put(`${s}_clap`, loop(r('claphands_01'), 3))
  put(`${s}_dance`, thin(loop(r('dancing_neutral'), 10), 2))
  put(`${s}_sit`, thin(loop(r('sit_chair_idle_neutral_01'), 8), 3))
  // The library sprint runs with low hips and a hanging head.
  put(`${s}_sprint`, carried(gait(read('m_run_fast_01'), s), s, 0.14, 0.26, 0.04))
}
const m = n => read(`m_${n}`)
const u = n => untwist(read(`u_${n}`))
put('m_look', thin(loop(m('idle_look_around_01'), 4.6), 2))
put('m_stroll', gait(m('walk_stroll_01'), 'm'))
put('m_cool', gait(m('walk_cool_01'), 'm'))
put('m_drunk', gait(m('walk_drunk'), 'm'))
put('argue', thin(loop(m('gestic_talk_angry_01'), 10), 2))
put('laugh', thin(loop(m('gestic_laugh_loud'), 6), 2))
put('cheer', thin(loop(m('cheer_01'), 5), 2))
put('dance2', thin(loop(m('dancing_cool'), 10), 2))
put('work', thin(loop(m('work_table'), 8), 2))
put('chai', thin(loop(m('drink_idle'), 12), 3))
put('paper', thin(loop(m('newspaper_hand_idle'), 8), 3))
put('wave', m('wave_01'), { loop: false })
put('shrug', m('gestic_shrug_01'), { loop: false })
put('photo', thin(m('take_picture'), 2), { loop: false })
put('knock', thin(m('knock_door'), 2), { loop: false })

const once = { loop: false }
put('aim', hold(u('Pistol_Aim_Neutral'), 0, 2))
put('shoot', u('Pistol_Shoot'), once)
put('reload', u('Pistol_Reload'), once)
put('hit', u('Hit_Chest'), once)
put('hit2', u('Hit_Head'), once)
put('roll', u('Roll'), once)
put('die', u('Death01'), once)
put('swim', thin(u('Swim_Fwd_Loop'), 2))
put('tread', thin(u('Swim_Idle_Loop'), 2))
put('drive', thin(u('Driving_Loop'), 2))
put('enter', u('Sitting_Enter'), once)
put('interact', thin(u('Interact'), 2), once)
put('pickup', u('PickUp_Table'), once)
// Only the kneeling part: the recording also goes down and gets up again.
put('fix', thin(loop(cut(u('Fixing_Kneeling'), 0.85, 4.25), 2.6), 2))
put('push', thin(u('Push_Loop'), 2))
put('crouch', thin(u('Crouch_Idle_Loop'), 3))
put('sneak', { ...thin(u('Crouch_Fwd_Loop'), 1), stride: 1.3 })

// A deep landing for real drops. Small hops only dip the knees, which the game does by itself.
const low = c => ({
  ...c,
  hips: c.hips.map((v, i) => (i % 3 === 1 ? Math.min(v, rest.m.hipHeight) : v))
})
put('land', low(cut(u('Jump_Land'), 0, 0.9)), once)

/**
 * Builds a move from keyed poses over a standing body. Each key holds the time in seconds, then hips down, lean, chest turn,
 * right hand x y z, left hand x y z, right ankle x y z, and left ankle x y z. Hands are relative to the neck and ankles to
 * the ground under the body. side -1 swaps left and right.
 */
function act(seconds, rows, side = 1) {
  const still = hold(clips.m_breathe, 0, Math.round(seconds * 30) + 1, 30)
  const neck = rest.m.pos.slice(BONE.Neck * 3, BONE.Neck * 3 + 3)
  return author(still, 'm', (g, t) => {
    const [down, lean, turn, ...p] = keys(rows, t * seconds)
    g.hips[0] = 0
    g.hips[1] = rest.m.hipHeight - down
    g.hips[2] = 0
    g.fk()
    pitch(g, BONE.Pelvis, lean * 0.4)
    pitch(g, BONE.Spine1, lean * 0.6)
    twist(g, BONE.Spine1, turn * side)
    pitch(g, BONE.Neck, -lean * 0.7)
    twist(g, BONE.Neck, -turn * side * 0.8)
    ;['R', 'L'].forEach((s, i) => {
      const at = (side > 0 ? i : 1 - i) * 3
      const [x, y, z] = [p[at] * side, p[at + 1], p[at + 2]]
      g.reach(BONE[`${s}_UpperArm`], x, neck[1] + y, neck[2] + z, i ? 0.7 : -0.7, -0.6, -0.7)
      const f = p.slice(at + 6, at + 9)
      g.reach(BONE[`${s}_Thigh`], f[0] * side, f[1], f[2], i ? 0.12 : -0.12, 0.15, 1)
    })
  })
}
// Over a wall in one second at rate 1: reach, pull up with the feet on the wall, push down, and bring a knee over.
put(
  'climb',
  act(1, [
    [0, 0.08, 0.05, 0, -0.24, 0.1, 0.36, 0.24, 0.1, 0.36, -0.12, 0.1, -0.02, 0.12, 0.1, -0.02],
    [0.12, 0, -0.06, 0, -0.22, 0.3, 0.34, 0.22, 0.3, 0.34, -0.12, 0.14, -0.08, 0.12, 0.2, 0.06],
    [0.3, 0, 0.1, 0.1, -0.24, -0.22, 0.38, 0.24, -0.22, 0.38, -0.13, 0.42, 0.24, 0.12, 0.2, 0.1],
    [0.5, 0, 0.5, 0.1, -0.26, -0.68, 0.34, 0.26, -0.68, 0.34, -0.17, 0.62, 0.22, 0.12, 0.16, -0.12],
    [
      0.7, 0.16, 0.75, 0, -0.28, -0.86, 0.42, 0.24, -0.88, 0.42, -0.15, 0.16, 0.26, 0.12, 0.2, -0.38
    ],
    [0.86, 0.1, 0.4, 0, -0.28, -0.7, 0.24, 0.26, -0.72, 0.2, -0.13, 0.1, 0.1, 0.12, 0.24, -0.16],
    [1, 0, 0.05, 0, -0.26, -0.68, 0.06, 0.26, -0.68, 0.06, -0.12, 0.1, 0, 0.12, 0.1, 0]
  ]),
  once
)

/** The boxing stance that every blow starts from and returns to. */
const guard = seconds => hold(u('Punch_Jab'), 0, Math.round(seconds * 30) + 1, 30)

/**
 * Builds a blow from keyed poses. Each key holds the time in seconds, then hips forward, hips down, hip turn, chest turn,
 * lean, right hand x y z, left hand x y z, and the right foot x y z. Hands are relative to the neck of the stance and feet to the ground.
 * The big hip and shoulder turns make a blow readable from behind.
 */
function blow(seconds, rows, { stick = null, foot = false } = {}) {
  return author(guard(seconds), 'm', (g, t) => {
    const neck = g.pos.slice(BONE.Neck * 3, BONE.Neck * 3 + 3)
    const [fwd, down, hips, chest, lean, rx, ry, rz, lx, ly, lz, fx, fy, fz] = keys(
      rows,
      t * seconds
    )
    const feet = ['L', 'R'].map(s => [
      ...g.pos.slice(BONE[`${s}_Foot`] * 3, BONE[`${s}_Foot`] * 3 + 3)
    ])
    const turn = ['L', 'R'].map(s => [
      ...g.rot.slice(BONE[`${s}_Foot`] * 4, BONE[`${s}_Foot`] * 4 + 4)
    ])
    g.hips[2] += fwd
    g.hips[1] -= down
    g.fk()
    twist(g, BONE.Pelvis, hips)
    pitch(g, BONE.Spine, lean * 0.6)
    twist(g, BONE.Spine1, chest * 0.5)
    twist(g, BONE.Spine2, chest * 0.5)
    pitch(g, BONE.Spine1, lean * 0.4)
    // The eyes stay on the target.
    pitch(g, BONE.Neck, -lean * 0.75)
    twist(g, BONE.Neck, -(hips + chest) * 0.5)
    twist(g, BONE.Head, -(hips + chest) * 0.4)
    ;['L', 'R'].forEach((s, i) => {
      // The kicking foot leaves the stance and comes back to it.
      const w = ease(Math.min(1, (t * seconds) / 0.1, ((1 - t) * seconds) / 0.26))
      const at = foot && s === 'R' ? [fx, fy, fz].map((v, k) => lerp(feet[1][k], v, w)) : feet[i]
      g.reach(BONE[`${s}_Thigh`], ...at, i ? -0.15 : 0.15, 0.1, 1)
      if (foot && s === 'R') return
      const f = BONE[`${s}_Foot`]
      for (let k = 0; k < 4; k++) g.rot[f * 4 + k] = turn[i][k]
      g.relocal(f)
      g.fk(f, f + 2)
    })
    g.reach(BONE.R_UpperArm, rx, neck[1] + ry, neck[2] + rz, -0.4, -1, -0.15)
    g.reach(BONE.L_UpperArm, lx, neck[1] + ly, neck[2] + lz, 0.4, -1, -0.15)
    if (stick) {
      const [dx, dy, dz] = keys(stick, t * seconds)
      g.aimHand('R', [dx, dy, dz], [1, 0.1, 0.1])
    } else {
      // Fists stay in line with the forearm and turn over as they land.
      for (const [s, x] of [
        ['R', 1],
        ['L', -1]
      ]) {
        const [e, h] = [BONE[`${s}_Forearm`] * 3, BONE[`${s}_Hand`] * 3]
        const d = [0, 1, 2].map(k => (g.pos[h + k] - g.pos[e + k]) * 4)
        const out = Math.min(1, Math.max(0, d[2]))
        g.aimHand(s, [d[0], d[1], d[2] + 0.3], [x * (1.1 - out), -out, 0])
      }
    }
    for (const s of ['L', 'R']) fist(g, s)
  })
}

/** Closes a hand into a fist. */
function fist(g, s) {
  const h = BONE[`${s}_Hand`]
  for (let f = 0; f < 5; f++)
    for (let j = 0; j < 2; j++) {
      const b = h + 1 + f * 2 + j
      const a = f ? 1.25 : 0.45
      qmul(g.local, b * 4, rest.m.local, b * 4, [0, 0, Math.sin(a / 2), Math.cos(a / 2)], 0)
    }
  g.fk(h + 1, h + 11)
}

const R0 = [-0.12, -0.12, 0.3]
const L0 = [0.12, -0.08, 0.36]
const F0 = [0, 0, 0]
const STANCE = [0, 0.02, 0, 0, 0.05, ...R0, ...L0, ...F0]
put(
  'guard',
  blow(0.1, [
    [0, ...STANCE],
    [0.1, ...STANCE]
  ])
)
put(
  'punchL',
  blow(0.52, [
    [0, 0, 0.02, 0, 0, 0.05, ...R0, ...L0, ...F0],
    [0.07, -0.05, 0.05, 0.25, 0.45, 0.02, ...R0, 0.24, -0.12, 0.08, ...F0],
    [0.17, 0.14, 0.06, -0.35, -0.75, 0.2, -0.14, -0.1, 0.24, 0.02, -0.04, 0.98, ...F0],
    [0.25, 0.14, 0.06, -0.35, -0.75, 0.2, -0.14, -0.1, 0.24, 0, -0.05, 0.96, ...F0],
    [0.52, 0, 0.02, 0, 0, 0.05, ...R0, ...L0, ...F0]
  ]),
  once
)
put(
  'punchR',
  blow(0.6, [
    [0, 0, 0.02, 0, 0, 0.05, ...R0, ...L0, ...F0],
    [0.08, -0.07, 0.06, -0.35, -0.7, 0, -0.34, -0.16, -0.02, ...L0, ...F0],
    [0.18, 0.2, 0.09, 0.5, 0.95, 0.28, 0.02, -0.06, 1.04, 0.2, -0.2, 0.16, ...F0],
    [0.27, 0.2, 0.09, 0.55, 1, 0.3, 0.07, -0.09, 1.02, 0.22, -0.22, 0.14, ...F0],
    [0.6, 0, 0.02, 0, 0, 0.05, ...R0, ...L0, ...F0]
  ]),
  once
)
put(
  'kick',
  blow(
    0.78,
    [
      [0, 0, 0.02, 0, 0, 0.05, ...R0, ...L0, -0.12, 0.1, -0.14],
      [0.1, -0.02, 0.05, -0.15, -0.2, -0.05, -0.2, -0.2, 0.24, 0.22, -0.1, 0.3, -0.1, 0.62, 0.2],
      [0.22, 0.16, 0, 0.2, 0.25, -0.5, -0.42, -0.3, 0.02, 0.4, -0.12, 0.2, -0.06, 1.02, 0.92],
      [0.32, 0.16, 0, 0.2, 0.25, -0.48, -0.44, -0.32, 0, 0.4, -0.14, 0.2, -0.06, 0.98, 0.9],
      [0.5, 0.05, 0.05, 0, 0, -0.1, -0.24, -0.2, 0.2, 0.24, -0.12, 0.28, -0.1, 0.5, 0.18],
      [0.78, 0, 0.02, 0, 0, 0.05, ...R0, ...L0, -0.12, 0.1, -0.14]
    ],
    { foot: true }
  ),
  once
)
// Overhead and across with a stick: up behind the head, down on the shoulder, through to the left hip.
put(
  'swing',
  blow(
    0.8,
    [
      [0, 0, 0.02, 0, 0, 0.05, -0.26, -0.3, 0.26, ...L0, ...F0],
      [0.11, -0.08, 0, -0.35, -0.6, -0.2, -0.3, 0.24, -0.08, 0.26, 0.02, 0.4, ...F0],
      [0.21, 0.16, 0.08, 0.3, 0.55, 0.3, -0.06, -0.02, 0.86, 0.32, -0.3, 0.1, ...F0],
      [0.31, 0.2, 0.14, 0.55, 0.95, 0.45, 0.24, -0.42, 0.42, 0.36, -0.36, -0.04, ...F0],
      [0.46, 0.17, 0.12, 0.5, 0.9, 0.38, 0.26, -0.44, 0.34, 0.34, -0.34, 0, ...F0],
      [0.8, 0, 0.02, 0, 0, 0.05, -0.26, -0.3, 0.26, ...L0, ...F0]
    ],
    {
      stick: [
        [0, 0.1, 0.5, 0.85],
        [0.11, 0.1, 0.5, -0.85],
        [0.16, 0, 0.98, 0.2],
        [0.21, 0.05, 0.16, 1],
        [0.31, 0.62, -0.62, 0.5],
        [0.46, 0.66, -0.6, 0.45],
        [0.8, 0.1, 0.5, 0.85]
      ]
    }
  ),
  once
)
for (const s of ['m', 'f']) {
  const idle = thin(clips[`${s}_breathe`], 1)
  const top = rest[s].pos[BONE.Neck * 3 + 1]
  const mix = t => ease(Math.min(1, t * 6, (1 - t) * 6))
  put(
    `${s}_namaste`,
    author(
      make(
        Array.from({ length: 34 }, (_, i) => at(idle, i % idle.frames)),
        15
      ),
      s,
      (g, t) => {
        const w = mix(t)
        pitch(g, BONE.Spine1, 0.12 * w)
        pitch(g, BONE.Neck, 0.28 * w)
        for (const [h, x] of [
          ['L', 1],
          ['R', -1]
        ]) {
          g.reach(BONE[`${h}_UpperArm`], x * 0.034, top - 0.25, 0.23, x, -0.55, -0.1, w)
          // Straight fingers, so the two hands meet flat.
          const b = BONE[`${h}_Hand`]
          for (let k = (b + 1) * 4; k < (b + 11) * 4; k++)
            g.local[k] = lerp(g.local[k], rest[s].local[k], w)
          g.fk(b, b + 11)
          g.aimHand(h, [-x * 0.05, 1, 0.22], [-x, 0, 0], w)
        }
      }
    ),
    once
  )
  put(
    `${s}_handsUp`,
    author(idle, s, g => {
      for (const [h, x] of [
        ['L', 1],
        ['R', -1]
      ]) {
        g.reach(BONE[`${h}_UpperArm`], x * 0.33, top + 0.22, 0.12, x, -0.4, -0.15)
        g.aimHand(h, [x * 0.12, 1, 0], [0, 0, 1])
      }
    })
  )
  put(
    `${s}_cower`,
    author(clips.crouch, s, g => {
      pitch(g, BONE.Spine1, 0.35)
      pitch(g, BONE.Neck, 0.35)
      const e = BONE.Head * 3
      const [hx, hy, hz] = g.pos.slice(e, e + 3)
      for (const [h, x] of [
        ['L', 1],
        ['R', -1]
      ]) {
        g.reach(BONE[`${h}_UpperArm`], hx + x * 0.09, hy + 0.17, hz + 0.02, x, -0.2, 0.7)
        g.aimHand(h, [-x * 0.8, 0.3, -0.5], [0, -1, 0])
      }
    })
  )
}

/**
 * Builds a move over a standing body, one frame at a time. edit gets t from 0 to 1 and these tools: body() sets the
 * hips and the lean, arm() and leg() place a wrist or an ankle in the person's own space with the ground at y 0, and
 * grip() closes a hand. A loop must end as it starts.
 */
function scene(seconds, edit, fps = 20) {
  const still = hold(clips.m_breathe, 0, Math.round(seconds * fps) + 1, fps)
  return author(still, 'm', (g, t) => {
    edit(
      {
        body(down = 0, lean = 0, turn = 0, x = 0, z = 0, roll = 0) {
          g.hips[0] = x
          g.hips[1] = rest.m.hipHeight - down
          g.hips[2] = z
          g.fk()
          if (roll) g.turn(BONE.Pelvis, [0, 0, Math.sin(roll / 2), Math.cos(roll / 2)], 1, NB)
          pitch(g, BONE.Pelvis, lean * 0.4)
          pitch(g, BONE.Spine1, lean * 0.6)
          twist(g, BONE.Spine1, turn)
          pitch(g, BONE.Neck, -lean * 0.6)
          twist(g, BONE.Neck, -turn * 0.7)
        },
        // Tips the whole body forward about the hips, straight from head to heel at tip 1.57.
        lay(down, tip, z = 0, roll = 0) {
          g.hips[0] = 0
          g.hips[1] = rest.m.hipHeight - down
          g.hips[2] = z
          g.fk()
          pitch(g, BONE.Pelvis, tip)
          if (roll) twist(g, BONE.Spine1, roll)
        },
        head(down = 0, turn = 0) {
          pitch(g, BONE.Neck, down)
          twist(g, BONE.Head, turn)
        },
        arm(s, x, y, z, px = s === 'L' ? 0.7 : -0.7, py = -0.6, pz = -0.7) {
          g.reach(BONE[`${s}_UpperArm`], x, y, z, px, py, pz)
        },
        leg(s, x, y, z, px = s === 'L' ? 0.12 : -0.12, py = 0.15, pz = 1) {
          g.reach(BONE[`${s}_Thigh`], x, y, z, px, py, pz)
        },
        palm(s, fingers, face) {
          g.aimHand(s, fingers, face)
        },
        // Turns a closed hand: thumb is where its thumb side points, and towards is roughly where the knuckles go.
        fist(s, thumb, towards) {
          const y = unit(thumb)
          const d = towards[0] * y[0] + towards[1] * y[1] + towards[2] * y[2]
          const z = unit(towards.map((v, i) => v - y[i] * d))
          g.aimHand(s, z, s === 'R' ? cross(y, z) : cross(z, y))
        },
        // Points a tool that lies across the palm, as in src/people/props.ts: axis is its far end, and up is its top.
        tool(s, axis, up) {
          const a = unit(axis)
          const d = up[0] * a[0] + up[1] * a[1] + up[2] * a[2]
          const u = unit(up.map((v, i) => v - a[i] * d))
          this.fist(
            s,
            a.map((v, i) => v + u[i]),
            a.map((v, i) => v - u[i])
          )
        },
        grip(s, amount = 1) {
          const h = BONE[`${s}_Hand`]
          for (let f = 0; f < 5; f++)
            for (let j = 0; j < 2; j++) {
              const b = h + 1 + f * 2 + j
              const a = (f ? 1.2 : 0.4) * amount
              qmul(g.local, b * 4, rest.m.local, b * 4, [0, 0, Math.sin(a / 2), Math.cos(a / 2)], 0)
            }
          g.fk(h + 1, h + 11)
        }
      },
      t
    )
  })
}
const unit = v => {
  const l = Math.hypot(...v)
  return v.map(c => c / l)
}
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]
const wave = (t, n = 1, at = 0) => Math.sin((t * n + at) * Math.PI * 2)
/** Feet where a standing person keeps them. */
const feet = (p, wide = 0.11) => {
  p.leg('L', wide, 0.1, 0)
  p.leg('R', -wide, 0.1, 0)
}

// Street work. Each of these has a prop that Person.play() puts in the hand: see ACTIONS.
// A short grass broom swept low across the ground, bent at the waist.
put(
  'sweep',
  scene(1.5, (p, t) => {
    const s = wave(t)
    p.body(0.16, 0.85, s * 0.28, 0, 0.02)
    feet(p, 0.15)
    p.arm('R', -0.12 + s * 0.3, 0.42, 0.5 + wave(t, 1, 0.25) * 0.06)
    p.tool('R', [s * 0.4, -0.62, 0.78], [0, 0.78, 0.62])
    p.arm('L', 0.14, 0.72, -0.14, 0.6, -0.2, -1)
    p.grip('R')
    p.head(-0.25)
  })
)
// Chai pulled from a raised pan into a glass held low.
put(
  'pour',
  scene(3.2, (p, t) => {
    const up = ease(Math.min(1, t * 3, (1 - t) * 3))
    p.body(0, 0.1, 0.06)
    feet(p)
    const tip = 0.15 + up * 0.8
    p.arm('R', -0.2, 1.12 + up * 0.42, 0.3)
    p.tool('R', [0.5, -Math.sin(tip), 0.87 * Math.cos(tip)], [0, Math.cos(tip), Math.sin(tip)])
    p.arm('L', 0.0, 1.0 - up * 0.06, 0.47)
    p.fist('L', [0, 1, 0], [-0.4, 0, 1])
    p.grip('R')
    p.grip('L', 0.8)
    p.head(0.12)
  })
)
// A long ladle stirred round a wide pan of hot oil.
put(
  'fry',
  scene(2, (p, t) => {
    p.body(0.02, 0.24, wave(t) * 0.05)
    feet(p, 0.13)
    p.arm('R', -0.16 + wave(t) * 0.11, 1.02, 0.46 + wave(t, 1, 0.25) * 0.09)
    p.tool('R', [0.1 - wave(t) * 0.1, -0.55, 0.83], [0, 0.83, 0.55])
    p.arm('L', 0.2, 0.98, 0.14)
    p.grip('R')
    p.head(0.1)
  })
)
// A hand balance held up while the other hand adds to its pan.
put(
  'weigh',
  scene(4, (p, t) => {
    const add = Math.max(0, wave(t, 2))
    p.body(0, 0.08, 0.05)
    feet(p)
    p.arm('R', -0.17, 1.5 + wave(t) * 0.015, 0.36)
    p.fist('R', [0, 1, 0], [0.2, 0, 1])
    p.arm('L', 0.26 - add * 0.2, 0.96 + add * 0.1, 0.3 + add * 0.1)
    p.grip('R')
    p.head(0.02, -0.12)
  })
)
// Hammering at something low: three quick blows and a breath.
put(
  'hammer',
  scene(1.6, (p, t) => {
    const blow = t < 0.75 ? Math.abs(wave(t, 2)) ** 0.6 : 0.35
    p.body(0.58, 0.5, 0)
    p.leg('L', 0.17, 0.1, 0.08, 0.4, 0.3, 1)
    p.leg('R', -0.17, 0.1, 0.08, -0.4, 0.3, 1)
    const swing = -0.5 + blow * 1.4
    p.arm('R', -0.14, 0.42 + blow * 0.34, 0.44 - blow * 0.1)
    p.tool('R', [0.25, Math.sin(swing), Math.cos(swing)], [0, Math.cos(swing), -Math.sin(swing)])
    p.arm('L', 0.1, 0.32, 0.6)
    p.grip('R')
    p.head(-0.05)
  })
)
// Needlework in the lap. Play it on the upper body of someone who sits.
put(
  'sew',
  scene(2.4, (p, t) => {
    const pull = ease(Math.max(0, wave(t)))
    p.body(0, 0.2, 0)
    feet(p)
    p.arm('R', -0.08 - pull * 0.2, 1.02 + pull * 0.16, 0.3 - pull * 0.05)
    p.arm('L', 0.07, 1.0, 0.3)
    p.fist('L', [0.2, 1, 0], [-0.5, 0, 0.8])
    p.grip('R', 0.7)
    p.grip('L', 0.6)
    p.head(0.3)
  })
)
// A phone held out at arm's length with the head leaning in.
put(
  'selfie',
  scene(5, (p, t) => {
    const s = wave(t) * 0.02
    p.body(0, -0.04, 0.12, 0, 0, -0.05)
    feet(p)
    p.arm('R', -0.16 + s, 1.66 + s, 0.56)
    p.palm('R', [0.1, 1, -0.1], [0.2, 0, -1])
    p.arm('L', 0.2, 0.94, 0.14)
    p.grip('R', 0.6)
    p.head(-0.06, 0.1)
  })
)
// Resting on the haunches with flat feet and the arms on the knees, as people wait and work at ground level.
put(
  'squat',
  scene(4, (p, t) => {
    p.body(0.66 + wave(t) * 0.006, 0.52, 0, 0, -0.04)
    p.leg('L', 0.17, 0.1, 0.1, 0.45, 0.3, 1)
    p.leg('R', -0.17, 0.1, 0.1, -0.45, 0.3, 1)
    p.arm('L', 0.25, 0.5, 0.42, 0.8, -0.2, -0.3)
    p.arm('R', -0.25, 0.5, 0.42, -0.8, -0.2, -0.3)
  })
)
// Cross-legged on the ground or on a charpai. The root is the surface they sit on.
put(
  'sitGround',
  scene(4, (p, t) => {
    p.body(rest.m.hipHeight - 0.11, 0.1 + wave(t) * 0.008, 0)
    p.leg('L', -0.1, 0.07, 0.34, 1, 0.2, 0.35)
    p.leg('R', 0.12, 0.11, 0.28, -1, 0.2, 0.35)
    p.arm('L', 0.26, 0.3, 0.26, 0.8, -0.3, -0.4)
    p.arm('R', -0.26, 0.3, 0.26, -0.8, -0.3, -0.4)
  })
)
// Legs out, leaning back on one hand: an afternoon on a charpai or on the ghat steps.
put(
  'lounge',
  scene(4, (p, t) => {
    p.body(rest.m.hipHeight - 0.11, -0.5 + wave(t) * 0.01, 0.08)
    p.leg('L', 0.12, 0.09, 0.84, 0.1, 1, 0.2)
    p.leg('R', -0.13, 0.11, 0.6, -0.2, 1, 0.2)
    p.arm('L', 0.3, 0.05, -0.34, 0.6, 0.2, -1)
    p.palm('L', [0.6, 0, -0.8], [0, -1, 0])
    p.arm('R', -0.17, 0.26, 0.3, -0.8, -0.2, -0.4)
  })
)
// Joined hands and a bowed head, held.
put(
  'pray',
  scene(4, (p, t) => {
    const top = rest.m.pos[BONE.Neck * 3 + 1]
    p.body(0, 0.16 + wave(t) * 0.02, 0)
    feet(p, 0.09)
    for (const [h, x] of [
      ['L', 1],
      ['R', -1]
    ]) {
      p.arm(h, x * 0.034, top - 0.2, 0.24, x, -0.55, -0.1)
      p.palm(h, [-x * 0.05, 1, 0.22], [-x, 0, 0])
    }
    p.head(0.22)
  })
)
// A pot steadied on the head with one raised hand. Play it on the upper body of someone who walks.
put(
  'carryHead',
  scene(2, (p, t) => {
    p.body(0, -0.02, 0)
    feet(p)
    p.arm('R', -0.17, 1.86, 0.03, -1, -0.2, 0.2)
    p.palm('R', [0.3, 1, 0], [1, 0, 0])
    p.arm('L', 0.24, 0.86, 0.02 + wave(t) * 0.05)
  })
)
// A tray or a basket held in both hands at the waist.
put(
  'carryTray',
  scene(2, (p, t) => {
    p.body(0, -0.03, 0)
    feet(p)
    for (const [h, x] of [
      ['L', 1],
      ['R', -1]
    ]) {
      p.arm(h, x * 0.2, 1.08 + wave(t) * 0.006, 0.3, x * 0.8, -0.6, -0.3)
      p.palm(h, [-x * 0.25, 0, 1], [0, 1, 0])
      p.grip(h, 0.5)
    }
  })
)
// Leaning on a walking stick. Play it on the upper body, and set Person.stoop for the bent back.
put(
  'cane',
  scene(2, (p, t) => {
    p.body(0, 0, 0)
    feet(p)
    p.arm('R', -0.26, 0.9, 0.2 + wave(t) * 0.05)
    p.fist('R', [0, 1, 0.12], [0, 0, 1])
    p.grip('R')
    p.arm('L', 0.2, 0.88, -0.06, 0.6, -0.2, -1)
  })
)
// Wrists crossed behind the back with the head down.
put(
  'cuffed',
  scene(3, (p, t) => {
    p.body(0, 0.1 + wave(t) * 0.01, 0)
    feet(p)
    p.arm('L', 0.05, 0.98, -0.2, 0.9, 0.1, -0.6)
    p.arm('R', -0.05, 1.0, -0.2, -0.9, 0.1, -0.6)
    p.grip('L', 0.7)
    p.grip('R', 0.7)
    p.head(0.2)
  })
)
// An officer brings a prisoner's wrists together and snaps the cuffs on.
put(
  'cuff',
  scene(1.6, (p, t) => {
    const work = ease(Math.min(1, t * 5, (1 - t) * 5))
    const snap = Math.max(0, wave(t, 3)) * 0.03
    p.body(0.03 * work, 0.18 * work, 0)
    feet(p, 0.14)
    p.arm('L', lerp(0.22, 0.07, work), lerp(0.88, 1.02, work) - snap, lerp(0.05, 0.42, work))
    p.arm('R', lerp(-0.22, -0.07, work), lerp(0.88, 1.04, work) + snap, lerp(0.05, 0.42, work))
    p.grip('L', work)
    p.grip('R', work)
    p.head(0.12 * work)
  }),
  once
)
// A dog has the right lower leg: the body hops on the other foot and pulls away.
put(
  'bitten',
  scene(0.8, (p, t) => {
    const s = wave(t)
    p.body(0.07 + Math.abs(s) * 0.03, 0.22, -0.2, 0.05, 0.03, 0.08)
    p.leg('L', 0.12, 0.1 + Math.max(0, wave(t, 2)) * 0.03, 0.05)
    p.leg('R', -0.24 + s * 0.05, 0.17 + Math.abs(s) * 0.04, -0.3 + s * 0.09)
    p.arm('L', 0.5, 1.2 + s * 0.12, 0.12, 0.3, -1, -0.3)
    p.arm('R', -0.46, 1.08 - s * 0.14, 0.02, -0.3, -1, -0.3)
    p.head(0.2, -0.5)
  })
)
// The bitten leg kicks free and comes back under the body.
put(
  'shakeOff',
  scene(0.75, (p, t) => {
    const k = keys(
      [
        [0, -0.24, 0.17, -0.3, 0.2],
        [0.3, -0.2, 0.3, -0.42, 0.25],
        [0.52, -0.14, 0.42, 0.52, -0.2],
        [0.75, -0.12, 0.1, 0, 0]
      ],
      t * 0.75
    )
    p.body(0.05, k[3], -0.15 * (1 - t), 0.04 * (1 - t), 0)
    p.leg('L', 0.12, 0.1, 0.03)
    p.leg('R', k[0], k[1], k[2])
    p.arm('L', 0.42, 1.12, 0.1, 0.3, -1, -0.3)
    p.arm('R', -0.4, 1.1, -0.06, -0.3, -1, -0.3)
  }),
  once
)

// Moves of the hero.
// One hand on a low wall and both legs over it to the side.
put(
  'vault',
  scene(0.7, (p, t) => {
    const up = Math.sin(Math.min(1, t * 1.15) * Math.PI)
    p.body(0.06 - up * 0.02, 0.2 + up * 0.25, up * 0.5, 0, 0, -up * 0.4)
    p.leg('L', 0.12 - up * 0.42, 0.1 + up * 0.62, 0.05 + up * 0.2, 0.3, 0.6, 1)
    p.leg('R', -0.12 - up * 0.42, 0.1 + up * 0.5, -0.1 + up * 0.36, -0.1, 0.6, 1)
    p.arm('L', 0.26, lerp(0.9, 0.62, up), lerp(0.1, 0.34, up), 0.8, -0.2, -0.6)
    p.palm('L', [0.2, 0, 1], [0, -1, 0])
    p.arm('R', -0.34, 1.0 + up * 0.3, 0.1 + up * 0.1)
  }),
  once
)
// Climbing rungs: opposite hand and foot move together.
put(
  'ladder',
  scene(1, (p, t) => {
    const s = wave(t)
    p.body(0.05, 0.12, s * 0.06, 0, -0.06)
    p.leg('L', 0.13, 0.3 + s * 0.15, 0.2, 0.25, 0.3, 1)
    p.leg('R', -0.13, 0.3 - s * 0.15, 0.2, -0.25, 0.3, 1)
    p.arm('L', 0.17, 1.56 - s * 0.15, 0.36)
    p.arm('R', -0.17, 1.56 + s * 0.15, 0.36)
    p.grip('L')
    p.grip('R')
    p.head(-0.25)
  })
)
// A header into water: arms out ahead and the body straight behind them.
put(
  'dive',
  scene(0.8, (p, t) => {
    const k = ease(Math.min(1, t * 2.2))
    p.body(0.1 * (1 - k), 0.3 + k * 1.1, 0)
    p.leg('L', 0.08, 0.1 + k * 0.05, -k * 0.12, 0.1, 0.1, 1)
    p.leg('R', -0.08, 0.1 + k * 0.05, -k * 0.1, -0.1, 0.1, 1)
    p.arm('L', 0.07, lerp(0.9, 1.5, k), lerp(0.1, 0.85, k))
    p.arm('R', -0.07, lerp(0.9, 1.5, k), lerp(0.1, 0.85, k))
    p.head(-0.5 * k)
  }),
  once
)

// A long drop: the arms circle wide for balance and the legs pedal for the ground.
put(
  'fall',
  scene(0.8, (p, t) => {
    const s = wave(t)
    const c = wave(t, 1, 0.25)
    p.body(0.12, 0.22 + c * 0.05, s * 0.12, 0, 0, s * 0.05)
    p.leg('L', 0.16, 0.2 + s * 0.12, 0.12 + c * 0.2, 0.2, 0.2, 1)
    p.leg('R', -0.16, 0.2 - s * 0.12, 0.12 - c * 0.2, -0.2, 0.2, 1)
    p.arm('L', 0.62 + c * 0.06, 1.42 + s * 0.16, 0.12 + c * 0.24, 0.6, -0.8, -0.3)
    p.arm('R', -0.62 + c * 0.06, 1.42 - s * 0.16, 0.12 - c * 0.24, -0.6, -0.8, -0.3)
    p.head(0.25)
  })
)

// Moves of people in the road.
// A fright: the knees give, the weight goes back, and the hands come half up against what is coming.
put(
  'startle',
  scene(0.5, (p, t) => {
    const k = ease(Math.min(1, t * 2.8))
    const dip = Math.sin(Math.min(1, t * 1.5) * Math.PI) * 0.05
    p.body(0.1 * k + dip, -0.14 * k, 0.1 * k, 0, -0.08 * k)
    p.leg('L', 0.15, 0.1, 0.06)
    p.leg('R', -0.16, 0.1, -0.2 * k, -0.3, 0.15, 1)
    p.arm('L', 0.3, lerp(0.9, 1.2, k), lerp(0.1, 0.36, k), 0.8, -0.6, -0.3)
    p.arm('R', -0.3, lerp(0.9, 1.3, k), lerp(0.1, 0.32, k), -0.8, -0.6, -0.3)
    p.palm('L', [0.1, lerp(-1, 1, k), 0.3], [k - 1, -0.3 * k, k])
    p.palm('R', [-0.1, lerp(-1, 1, k), 0.3], [1 - k, -0.3 * k, k])
  }),
  once
)
// A headlong dive out of the way: a crouch, a drive off one leg, then the whole body flat in the air behind the hands.
put(
  'dodge',
  scene(
    0.46,
    (p, t) => {
      const s = t * 0.46
      const [down, tip, z, hy, hz, fy, fz, spread, neck] = keys(
        [
          [0, 0, 0, 0, 0.95, 0.15, 0.1, 0, 0, 0],
          [0.1, 0.24, 0.75, 0.04, 0.75, 0.55, 0.12, -0.12, 0.05, -0.2],
          [0.2, 0.12, 1.25, 0.12, 1.0, 1.0, 0.5, -0.7, 0.1, -0.6],
          [0.32, 0.26, 1.5, 0.12, 0.72, 1.12, 0.78, -0.76, 0.06, -0.7],
          [0.46, 0.55, 1.62, 0.12, 0.28, 1.08, 0.52, -0.76, 0.06, -0.8]
        ],
        s
      )
      p.lay(down, tip, z, 0.12 * Math.min(1, t * 2))
      p.leg('L', 0.1 + spread, fy + spread * 0.6, fz, 0.1, -1, 0.1)
      p.leg('R', -0.1, fy - spread, fz + spread * 0.8, -0.1, -1, 0.1)
      p.arm('L', 0.2, hy, hz, 0.9, -0.2, -0.3)
      p.arm('R', -0.18, hy + 0.05, hz + 0.05, -0.9, -0.2, -0.3)
      p.palm('L', [0.1, 0.1, 1], [0, -1, 0])
      p.palm('R', [-0.1, 0.1, 1], [0, -1, 0])
      p.head(neck)
    },
    30
  ),
  once
)

// For someone who lies on the ground.
const LOW = [0.05, ...R0, ...L0]
// A stamp: the knee comes right up and the heel drives down.
put(
  'stomp',
  blow(
    0.72,
    [
      [0, 0, 0.02, 0, 0, ...LOW, -0.12, 0.1, -0.14],
      [0.14, 0.02, 0, 0, 0.1, -0.1, -0.36, -0.1, 0.16, 0.38, -0.06, 0.18, -0.12, 0.66, 0.34],
      [0.2, 0.03, 0, 0, 0.1, -0.06, -0.4, -0.02, 0.1, 0.42, 0, 0.12, -0.12, 0.7, 0.42],
      [0.28, 0.16, 0.1, 0.1, -0.1, 0.32, -0.34, -0.34, -0.04, 0.36, -0.3, 0, -0.1, 0.24, 0.52],
      [0.38, 0.16, 0.1, 0.1, -0.1, 0.32, -0.34, -0.34, -0.04, 0.36, -0.3, 0, -0.1, 0.22, 0.52],
      [0.54, 0.06, 0.04, 0, 0, 0.12, -0.24, -0.22, 0.16, 0.24, -0.18, 0.2, -0.12, 0.34, 0.2],
      [0.72, 0, 0.02, 0, 0, ...LOW, -0.12, 0.1, -0.14]
    ],
    { foot: true }
  ),
  once
)
// A low kick into the ribs, swung from the hip with the back straight.
put(
  'kickLow',
  blow(
    0.72,
    [
      [0, 0, 0.02, 0, 0, ...LOW, -0.12, 0.1, -0.14],
      [0.14, -0.02, 0.04, -0.3, 0.3, 0.12, -0.2, -0.2, 0.3, 0.36, -0.2, 0.1, -0.16, 0.36, -0.5],
      [0.28, 0.12, 0.06, 0.35, -0.35, -0.14, -0.4, -0.3, -0.12, 0.3, -0.16, 0.3, -0.06, 0.2, 0.82],
      [0.38, 0.13, 0.05, 0.4, -0.4, -0.18, -0.42, -0.3, -0.14, 0.3, -0.16, 0.3, -0.02, 0.34, 0.9],
      [0.54, 0.05, 0.04, 0.1, -0.1, 0, -0.26, -0.2, 0.14, 0.24, -0.12, 0.26, -0.12, 0.26, 0.2],
      [0.72, 0, 0.02, 0, 0, ...LOW, -0.12, 0.1, -0.14]
    ],
    { foot: true }
  ),
  once
)
// A stick brought straight down on someone who lies there, with the knees bent into it.
put(
  'beatDown',
  blow(
    0.8,
    [
      [0, 0, 0.02, 0, 0, 0.05, -0.26, -0.3, 0.26, ...L0, ...F0],
      [0.13, -0.04, 0, -0.2, -0.35, -0.15, -0.24, 0.3, 0, 0.28, -0.05, 0.36, ...F0],
      [0.27, 0.14, 0.26, 0.2, 0.3, 0.75, -0.1, -0.5, 0.5, 0.34, -0.3, 0.1, ...F0],
      [0.4, 0.14, 0.28, 0.2, 0.3, 0.78, -0.08, -0.54, 0.46, 0.34, -0.3, 0.1, ...F0],
      [0.8, 0, 0.02, 0, 0, 0.05, -0.26, -0.3, 0.26, ...L0, ...F0]
    ],
    {
      stick: [
        [0, 0.1, 0.9, 0.35],
        [0.13, 0.1, 0.6, -0.8],
        [0.27, 0.05, -0.45, 0.9],
        [0.4, 0.05, -0.55, 0.84],
        [0.8, 0.1, 0.9, 0.35]
      ]
    }
  ),
  once
)

// The hero's moves live in their own file and replace clips of the same name above.
hero({ put, u, read, at, make, rig, nlerp, NB, clips })
street({ clips, put, read, make, at, loop, thin, gait, cut, author, pitch, carried })

const meta = {}
const rot = []
const hips = []
let frame = 0
for (const [n, c] of Object.entries(clips)) {
  meta[n] = {
    at: frame,
    n: c.frames,
    fps: +c.fps.toFixed(3),
    loop: c.loop,
    ...(c.stride ? { stride: +c.stride.toFixed(4) } : {})
  }
  // Keep neighbouring frames in the same hemisphere so the game can blend without a sign test.
  for (let f = 1; f < c.frames; f++)
    for (let b = 0; b < NB; b++) {
      const i = (f * NB + b) * 4
      let d = 0
      for (let k = 0; k < 4; k++) d += c.local[i + k] * c.local[i + k - NB * 4]
      if (d < 0) for (let k = 0; k < 4; k++) c.local[i + k] *= -1
    }
  for (const v of c.local) rot.push(Math.round(v * 32767))
  for (const v of c.hips) hips.push(Math.round(v * 10000))
  frame += c.frames
}
mkdirSync(OUT, { recursive: true })
const binds = {}
for (const [k, n] of [
  ['m', 'Male_Adult_15'],
  ['f', 'Female_Adult_06'],
  ['b', 'Male_Child_01'],
  ['g', 'Female_Child_01']
])
  binds[`bind_${k}`] = new Float32Array(load(path.join(SRC, `bodies/${n}.bin.gz`)).bind)
const bin = pack(
  { clips: meta },
  { rot: Int16Array.from(rot), hips: Int16Array.from(hips), ...binds }
)
writeFileSync(path.join(OUT, 'clips.bin'), gzipSync(bin, { level: 9 }))
console.log(
  Object.keys(clips).length,
  'clips',
  frame,
  'frames',
  (bin.length / 1e6).toFixed(2),
  'MB'
)
for (const [n, c] of Object.entries(meta))
  if (c.stride)
    console.log(n, 'stride', c.stride, 'speed', ((c.stride * c.fps) / (c.n - 1)).toFixed(2))
