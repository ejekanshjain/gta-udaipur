/**
 * Clips of street life made from recordings: walks with character, fear and pain, work, and rest. The people bake calls
 * this with its own tools. street_mocap.mjs and takes.mjs say where the s_ and w_ recordings come from.
 */
import { qmul } from '../../src/people/rig.ts'
import { BONE, NB } from '../bake_people_lib.mjs'

export function street({
  clips,
  put,
  read,
  make,
  at,
  loop,
  thin,
  gait,
  cut,
  author,
  pitch,
  carried
}) {
  const once = { loop: false }

  /** Spreads the gap between the end and the start of a cycle over all its frames, so it repeats without a jump. */
  const close = c => {
    const n = c.frames - 1
    const poses = []
    const first = at(c, 0)
    const last = at(c, n)
    for (let f = 0; f <= n; f++) {
      const p = at(c, f)
      const t = f / n
      for (let b = 0; b < NB; b++) {
        const o = b * 4
        // The turn from the last pose to the first, taken in part.
        const e = last.local.subarray(o, o + 4)
        const d = [0, 0, 0, 1]
        qmul(d, 0, [-e[0], -e[1], -e[2], e[3]], 0, first.local, o)
        const s = d[3] < 0 ? -1 : 1
        const q = [d[0] * s * t, d[1] * s * t, d[2] * s * t, 1 - t + d[3] * s * t]
        const l = Math.hypot(...q)
        qmul(
          p.local,
          o,
          p.local,
          o,
          q.map(v => v / l),
          0
        )
      }
      p.hips[1] += (first.hips[1] - last.hips[1]) * t
      p.hips[0] += (first.hips[0] - last.hips[0]) * t
      poses.push(p)
    }
    return make(poses, c.fps)
  }
  /** Plays a short stretch there and back, for someone who holds still and trembles. */
  const sway = c => {
    const poses = []
    for (let f = 0; f < c.frames; f++) poses.push(at(c, f))
    for (let f = c.frames - 2; f >= 0; f--) poses.push(at(c, f))
    return make(poses, c.fps)
  }
  /** Takes the legs and hips of a standing person, for recordings whose legs are of no use. */
  const above = c =>
    author(c, 'm', g => {
      const still = at(clips.m_breathe, 0)
      for (let b = 0; b < NB; b++)
        if (b === 0 || /Thigh|Calf|Foot|Toe/.test(NAMES[b]))
          g.local.set(still.local.subarray(b * 4, b * 4 + 4), b * 4)
      g.hips.set(still.hips)
      g.fk()
    })
  /** Moves a wrist by a few centimetres in every frame. */
  const shift = (g, s, x, y, z) => {
    const h = BONE[`${s}_Hand`] * 3
    const [a, b, c] = g.pos.subarray(h, h + 3)
    g.reach(BONE[`${s}_UpperArm`], a + x, b + y, c + z, s === 'L' ? 0.7 : -0.7, -0.8, -0.4)
  }

  /** Closes the right hand on a tool and points its far end along axis, as src/people/props.ts holds it. */
  const tool = (g, axis, up) => {
    const unit = v => v.map(c => c / Math.hypot(...v))
    const a = unit(axis)
    const d = a.reduce((s, v, i) => s + v * up[i], 0)
    const u = unit(up.map((v, i) => v - a[i] * d))
    const y = unit(a.map((v, i) => v + u[i]))
    const z = unit(a.map((v, i) => v - u[i]))
    g.aimHand('R', z, [
      y[1] * z[2] - y[2] * z[1],
      y[2] * z[0] - y[0] * z[2],
      y[0] * z[1] - y[1] * z[0]
    ])
    const h = BONE.R_Hand
    for (let f = 0; f < 5; f++)
      for (let j = 0; j < 2; j++) {
        const b = (h + 1 + f * 2 + j) * 4
        const c = f ? 0.6 : 0.2
        qmul(g.local, b, g.rest.local, b, [0, 0, Math.sin(c), Math.cos(c)], 0)
      }
    g.fk(h + 1, h + 11)
  }
  const wrist = g => g.pos.subarray(BONE.R_Hand * 3, BONE.R_Hand * 3 + 3)

  // Walks with character. Person.gait picks one, and STYLES in src/people/gaits.ts lists their pace.
  for (const n of [
    'old',
    'elder',
    'stout',
    'hurry',
    'drunk',
    'behind',
    'folded',
    'pockets',
    'proud',
    'low',
    'plain',
    'child',
    'leg'
  ])
    put(`w_${n}`, gait(close(read(`w_${n}`)), 'm'))
  for (const [name, file] of [
    ['w_brisk', 'm_walk_fast_02'],
    ['w_easy', 'm_walk_neutral_02'],
    ['wf_brisk', 'f_walk_fast_02'],
    ['wf_easy', 'f_walk_stroll_01'],
    ['wf_calm', 'f_walk_stroll_02'],
    ['wf_proud', 'f_walk_self-assured'],
    ['wf_plain', 'f_walk_neutral_03'],
    ['wf_hurt', 'f_walk_injured'],
    // Fear and pain on the run.
    ['r_wild', 'm_run_funny_02'],
    ['r_hurt', 'm_run_injured'],
    ['rf_fast', 'f_run_fast_01'],
    ['rf_hurt', 'f_run_injured']
  ])
    put(name, gait(read(file), name.includes('f_') ? 'f' : 'm'))
  // Everyone jogs as CMU subject 35 does, with the arms close to the body. The library run holds its elbows out.
  // The recording leans 11 degrees, which is a lot for a jog. 5 leaves room for the lean that speed adds in the game.
  for (const s of ['m', 'f']) put(`${s}_run`, carried(gait(close(read('s_jog')), s), s, 0.09, 0.24))
  // Running bent low with the arms over the head, as people do under fire: at a jog, and flat out.
  for (const [name, from] of [
    ['r_duck', clips.m_run],
    ['r_duck2', clips.m_sprint]
  ])
    put(name, {
      ...author(from, 'm', g => {
        pitch(g, BONE.Spine, 0.28)
        pitch(g, BONE.Spine2, 0.2)
        const e = BONE.Head * 3
        const [x, y, z] = g.pos.subarray(e, e + 3)
        for (const [s, k] of [
          ['L', 1],
          ['R', -1]
        ]) {
          g.reach(BONE[`${s}_UpperArm`], x + k * 0.08, y + 0.13, z - 0.02, k, 0.1, 0.8)
          g.aimHand(s, [-k * 0.7, 0.2, -0.7], [0, -1, 0])
        }
      }),
      stride: from.stride
    })

  // Fear: a drop into a crouch with the arms over the head, two ways to stay there, and a tremble on the feet.
  const [d, e, f] = ['s_duck', 's_duck2', 's_fright'].map(read)
  put('duck', cut(d, 0.05, 1.05), once)
  put('cower2', sway(thin(cut(d, 0.9, 1.75), 2)))
  put('cower3', sway(thin(cut(e, 0.2, 1.25), 2)))
  put('unduck', cut(d, 1.75, 3), once)
  put('fright', thin(sway(cut(f, 2.6, 5)), 2))
  for (const s of ['m', 'f'])
    put(`${s}_dust`, thin(cut(read(`${s}_idle_dust_01`), 1, 4.6), 2), once)

  // Work.
  put(
    'sweep',
    thin(
      author(loop(cut(read('s_sweep'), 0, 5.2), 3.2), 'm', g => {
        g.hips[0] = 0
        g.hips[2] = 0
        g.fk()
        // The recorded broom is long. A short one of grass brings the back and the hand further down.
        pitch(g, BONE.Spine, 0.3)
        shift(g, 'R', 0, -0.12, 0.08)
        const [x, y] = wrist(g)
        tool(g, [(x + 0.1) * 1.3, -Math.min(0.72, y * 1.05), 0.72], [0, 0.72, 0.7])
      }),
      2
    )
  )
  put(
    'fry',
    thin(
      author(above(loop(read('s_stir'), 4)), 'm', g => {
        pitch(g, BONE.Spine, 0.14)
        shift(g, 'R', -0.16, -0.2, 0.05)
        shift(g, 'L', 0.06, -0.24, -0.12)
        tool(g, [0.04, -0.62, 0.78], [0, 0.78, 0.62])
      }),
      2
    )
  )
  put('sew', thin(above(loop(read('s_sew'), 4)), 2))
  const nail = loop(read('s_nail'), 2.2)
  const tops = Array.from({ length: nail.frames }, (_, f) => {
    let y = 0
    author({ ...make([at(nail, f)], 30) }, 'm', g => {
      y = wrist(g)[1]
    })
    return y
  })
  const [bottom, top] = [Math.min(...tops), Math.max(...tops)]
  put(
    'nail',
    author(nail, 'm', g => {
      // The head of the hammer comes up with the hand and lands level.
      const up = ((wrist(g)[1] - bottom) / (top - bottom)) * 1.1 - 0.1
      tool(g, [0.2, Math.sin(up), Math.cos(up)], [0, Math.cos(up), -Math.sin(up)])
    })
  )
  // Trade and quarrels.
  put('buy', thin(above(read('s_buy')), 2), once)
  put('pay', thin(above(read('s_pay')), 2), once)
  put('row', thin(loop(read('s_row'), 5.6), 2))
  put('munch', thin(above(loop(read('s_eat'), 3.6)), 2))
  // Rest: knees up on the ground, with the root on the surface they sit on.
  put('sitKnees', thin(loop(read('s_knees'), 12), 3))
  put('m_talk3', thin(loop(read('m_gestic_talk_relaxed_02'), 10), 2))
  put('f_talk3', thin(loop(read('f_gestic_talk_relaxed_01'), 10), 2))
  put('talkShy', thin(loop(read('m_gestic_talk_nervous_01'), 9), 2))
  put('ponder', thin(loop(read('m_gestic_thoughtful_01'), 9), 2))
  put('chuckle', thin(loop(read('m_gestic_laugh_low'), 6), 2))
  for (const s of ['m', 'f']) put(`${s}_nod`, thin(read(`${s}_gestic_listen_accept_02`), 2), once)
  put('deny', thin(read('m_gestic_listen_deny_03'), 2), once)
  put('sip', thin(loop(read('m_drink_drinking'), 11), 2))
  put('m_sit2', thin(loop(read('m_sit_chair_gestic_thoughtful'), 9), 3))
  put('f_sit2', thin(loop(read('f_sit_chair_idle_neutral_02'), 9), 3))
  for (const s of ['m', 'f']) put(`${s}_idle2`, thin(loop(read(`${s}_idle_neutral_05`), 10), 2))
}
const NAMES = Object.fromEntries(Object.entries(BONE).map(([n, i]) => [i, n]))
