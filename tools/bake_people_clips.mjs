/**
 * Stage 2 of the people bake. Turns assets-src/people/clips into public/people/clips.bin.
 * Rotations become parent-relative, walk cycles start on the left heel strike, and long gestures are cut to one loop.
 *
 * Usage: bun tools/bake_people_clips.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { qbetween, qlocal, qmul, Rest, Rig } from '../src/people/rig.ts'
import { BONE, load, NB, OUT, PARENT, pack, SRC } from './bake_people_lib.mjs'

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
  put(`${s}_run`, gait(r('run_neutral'), s))
  put(`${s}_talk`, thin(loop(r('gestic_talk_neutral_01'), 11), 2))
  put(`${s}_talk2`, thin(loop(r('gestic_talk_excited_01'), 10), 2))
  put(`${s}_listen`, thin(loop(r('gestic_listen_neutral_01'), 8), 2))
  put(`${s}_phone`, thin(loop(r('cell_phone_talk_01'), 8), 2))
  put(`${s}_text`, thin(loop(r('cell_phone_textmessage'), 7), 2))
  put(`${s}_clap`, loop(r('claphands_01'), 3))
  put(`${s}_dance`, thin(loop(r('dancing_neutral'), 10), 2))
  put(`${s}_sit`, thin(loop(r('sit_chair_idle_neutral_01'), 8), 3))
  put(`${s}_sprint`, gait(read('m_run_fast_01'), s))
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
put('fix', thin(u('Fixing_Kneeling'), 2))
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
// One knee drives up, the other leg trails, and the arms keep running.
const LEAP = [
  [0, 0, 0.12, 0.1, -0.3, -0.5, -0.1, 0.2, -0.34, 0.28, -0.11, 0.26, 0.02, 0.11, 0.12, -0.34],
  [0.13, 0, 0.14, 0.3, -0.33, -0.46, -0.24, 0.14, -0.18, 0.4, -0.1, 0.55, 0.26, 0.11, 0.24, -0.52],
  [0.34, 0, 0.12, 0.26, -0.34, -0.47, -0.2, 0.17, -0.22, 0.38, -0.1, 0.5, 0.36, 0.11, 0.36, -0.5],
  [0.6, 0, 0.1, 0, -0.31, -0.46, 0.02, 0.27, -0.42, 0.18, -0.1, 0.16, 0.3, 0.11, 0.34, -0.3]
]
put('leapR', act(0.62, LEAP), once)
put('leapL', act(0.62, LEAP, -1), once)
// Straight up from standing: the arms swing up with the body and the knees follow.
put(
  'jump',
  act(0.62, [
    [0, 0.05, 0.1, 0, -0.27, -0.62, 0.02, 0.27, -0.62, 0.02, -0.12, 0.13, -0.05, 0.12, 0.13, -0.05],
    [0.13, 0, 0, 0, -0.25, -0.2, 0.36, 0.25, -0.2, 0.36, -0.12, 0.17, -0.1, 0.12, 0.2, -0.12],
    [0.34, 0, 0.16, 0, -0.28, -0.26, 0.36, 0.28, -0.26, 0.36, -0.13, 0.38, 0.02, 0.13, 0.32, -0.04],
    [0.6, 0, 0.12, 0, -0.33, -0.44, 0.24, 0.33, -0.44, 0.24, -0.14, 0.15, 0.08, 0.14, 0.17, 0.02]
  ]),
  once
)
// A long drop: legs search for the ground and the hands stay ready.
put(
  'fall',
  act(0.9, [
    [0, 0, 0.12, 0.08, -0.42, -0.14, 0.24, 0.44, -0.04, 0.2, -0.15, 0.26, 0.2, 0.14, 0.34, -0.16],
    [
      0.45, 0, 0.18, -0.08, -0.44, -0.04, 0.2, 0.42, -0.14, 0.24, -0.15, 0.34, -0.14, 0.14, 0.26,
      0.18
    ],
    [0.9, 0, 0.12, 0.08, -0.42, -0.14, 0.24, 0.44, -0.04, 0.2, -0.15, 0.26, 0.2, 0.14, 0.34, -0.16]
  ])
)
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
writeFileSync(path.join(OUT, 'clips.bin'), bin)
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
