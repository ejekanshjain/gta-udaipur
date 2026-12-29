/**
 * The hero's own moves, cut from the Quaternius animation libraries and CMU motion capture and timed for the game.
 * tools/bake_people_clips.mjs calls hero() last, so a name here replaces a clip keyed by hand there.
 * Keep `contact` in src/people/actions.ts equal to the time a blow lands here.
 */
import { qmul } from '../../src/people/rig.ts'
import { BONE, BONES } from '../bake_people_lib.mjs'

/** The bone on the other side of the body, or the bone itself on the middle line. */
const PAIR = BONES.map(([n], i) => BONE[n.replace(/^[LR]/, s => (s === 'L' ? 'R' : 'L'))] ?? i)

/**
 * Adds the hero's clips. The bake passes its helpers: put, u (reads a Quaternius clip), read (reads any source clip),
 * at (samples a clip at a frame), make (poses to a clip), rig (poses a skeleton), nlerp, NB, and clips (everything baked so far).
 * CMU clips are named c_* and come from tools/clips/mocap.mjs. The capture, file, and seconds are noted at each use.
 */
export function hero({ put, u, read, at, make, rig, nlerp, NB, clips }) {
  const once = { loop: false }

  /**
   * Retimes a clip. Each pair is [source seconds, clip seconds], and the source plays evenly between two pairs.
   * Two pairs with the same clip time skip the source between them, which cuts a held pose short.
   */
  const warp = (c, pairs, fps = 30) => {
    const n = Math.round(pairs.at(-1)[1] * fps)
    const poses = []
    for (let i = 0; i <= n; i++) {
      const t = i / fps
      let k = 0
      while (k < pairs.length - 2 && t > pairs[k + 1][1]) k++
      const [s0, t0] = pairs[k]
      const [s1, t1] = pairs[k + 1]
      const s = s0 + (s1 - s0) * Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))
      poses.push(at(c, Math.min(c.frames - 1, s * c.fps)))
    }
    return make(poses, fps)
  }

  /** Plays b after a. b starts on the pose that a ends on. */
  const join = (a, b) => {
    const poses = []
    for (let f = 0; f < a.frames; f++) poses.push(at(a, f))
    for (let f = 1; f < b.frames; f++) poses.push(at(b, f))
    return make(poses, a.fps)
  }

  /** Eases the first lead seconds out of a pose and the last tail seconds back into it, so a move starts and ends in the stance. */
  const settle = (c, pose, lead, tail) => {
    const poses = []
    const last = (c.frames - 1) / c.fps
    for (let f = 0; f < c.frames; f++) {
      const p = at(c, f)
      const t = f / c.fps
      const w = Math.max(lead ? 1 - t / lead : 0, tail ? 1 - (last - t) / tail : 0)
      if (w > 0) {
        const s = w * w * (3 - 2 * w)
        for (let b = 0; b < NB; b++) nlerp(p.local, b * 4, p.local, b * 4, pose.local, b * 4, s)
        p.hips = p.hips.map((v, k) => v * (1 - s) + pose.hips[k] * s)
      }
      poses.push(p)
    }
    return make(poses, c.fps)
  }

  /** Keeps a clip over the spot where it starts. */
  const rooted = c => {
    const hips = c.hips.slice()
    for (let f = 0; f < c.frames; f++) {
      hips[f * 3] -= c.hips[0]
      hips[f * 3 + 2] -= c.hips[2]
    }
    return { ...c, hips }
  }

  /** Swaps left and right. Each bone takes the mirrored turn of its partner away from the bind pose. */
  const mirror = c => {
    const poses = []
    const d = [0, 0, 0, 1]
    for (let f = 0; f < c.frames; f++) {
      const p = at(c, f)
      const r = rig('m', p)
      const w = r.rest.rot
      const out = new Float32Array(NB * 4)
      for (let i = 0; i < NB; i++) {
        qmul(d, 0, r.rot, i * 4, [-w[i * 4], -w[i * 4 + 1], -w[i * 4 + 2], w[i * 4 + 3]], 0)
        d[1] = -d[1]
        d[2] = -d[2]
        qmul(out, PAIR[i] * 4, d, 0, w, PAIR[i] * 4)
      }
      r.rot.set(out)
      for (let b = 0; b < NB; b++) r.relocal(b)
      poses.push({ local: r.local.slice(), hips: [-p.hips[0], p.hips[1], p.hips[2]] })
    }
    return make(poses, c.fps)
  }

  /** Moves a clip so that it ends over the root, for moves that end standing where the game puts the person. */
  const stood = c => {
    const hips = c.hips.slice()
    const last = (c.frames - 1) * 3
    for (let f = 0; f < c.frames; f++) {
      hips[f * 3] -= c.hips[last]
      hips[f * 3 + 2] -= c.hips[last + 2]
    }
    return { ...c, hips }
  }

  const stance = at(clips.guard, 0)

  // The left hand leaves the guard in the first frame and lands after 0.12 seconds.
  put(
    'punchL',
    settle(
      warp(u('Punch_Jab'), [
        [0.085, 0],
        [0.2, 0.12],
        [0.3, 0.2],
        [0.43, 0.2],
        [0.8, 0.5]
      ]),
      stance,
      0.05,
      0.14
    ),
    once
  )
  // The right hand crosses with the hips behind it and lands after 0.15 seconds.
  put(
    'punchR',
    settle(
      warp(u('Punch_Cross'), [
        [0.115, 0],
        [0.267, 0.15],
        [0.4, 0.25],
        [0.57, 0.25],
        [1, 0.58]
      ]),
      stance,
      0.05,
      0.14
    ),
    once
  )
  // A lunging hook that answers a blocked blow. It lands after 0.24 seconds.
  put(
    'counter',
    settle(
      warp(join(u('Melee_Hook'), u('Melee_Hook_Rec')), [
        [0.03, 0],
        [0.267, 0.24],
        [0.47, 0.4],
        [1.07, 0.82]
      ]),
      stance,
      0.07,
      0.16
    ),
    once
  )
  // Across from the right with a step into it. It lands after 0.21 seconds.
  put(
    'swing',
    settle(
      warp(join(u('Sword_Regular_A'), u('Sword_Regular_A_Rec')), [
        [0.023, 0],
        [0.233, 0.21],
        [0.43, 0.38],
        [1.2, 0.84]
      ]),
      stance,
      0.07,
      0.16
    ),
    once
  )
  // Back across from the left, low. It lands after 0.21 seconds.
  put(
    'swingBack',
    settle(
      warp(join(u('Sword_Regular_B'), u('Sword_Regular_B_Rec')), [
        [0.05, 0],
        [0.233, 0.21],
        [0.53, 0.42],
        [1.4, 0.86]
      ]),
      stance,
      0.1,
      0.16
    ),
    once
  )
  // Up over the head and down. It lands after 0.26 seconds.
  put(
    'swingDown',
    settle(
      warp(u('Sword_Attack'), [
        [0.07, 0],
        [0.33, 0.17],
        [0.43, 0.26],
        [0.7, 0.44],
        [1.25, 0.86]
      ]),
      stance,
      0.07,
      0.16
    ),
    once
  )

  // CMU 135_04, 2.6 to 3.5 seconds: a front kick. The right knee comes up and the foot snaps out at belly height after 0.2 seconds.
  put(
    'kick',
    settle(
      rooted(
        warp(read('c_frontkick'), [
          [0.25, 0],
          [0.38, 0.1],
          [0.515, 0.2],
          [0.56, 0.27],
          [0.67, 0.42],
          [0.85, 0.66]
        ])
      ),
      stance,
      0.07,
      0.2
    ),
    once
  )

  // CMU 74_03, 1.1 to 2.7 seconds: the right leg swings back, then through at shin height, at someone on the ground.
  // It lands after 0.27 seconds, like the stomp it alternates with.
  put(
    'kickLow',
    settle(
      rooted(
        warp(read('c_kick'), [
          [0.45, 0],
          [0.73, 0.17],
          [0.87, 0.27],
          [1, 0.4],
          [1.27, 0.72]
        ])
      ),
      stance,
      0.07,
      0.2
    ),
    once
  )
  // Down on someone who lies there: the overhead blow ends at knee height. It lands after 0.25 seconds.
  put(
    'beatDown',
    settle(
      warp(u('Sword_Attack'), [
        [0.07, 0],
        [0.33, 0.16],
        [0.44, 0.25],
        [0.75, 0.46],
        [1.25, 0.8]
      ]),
      stance,
      0.07,
      0.16
    ),
    once
  )

  /** Stands a clip on its lower toe in every frame, for a flight that the game carries along its own arc. */
  const onToes = c => {
    const hips = c.hips.slice()
    const toe = rig('m', at(c, 0)).rest.pos
    for (let f = 0; f < c.frames; f++) {
      const p = rig('m', at(c, f)).pos
      const low = Math.min(p[BONE.L_Toe0 * 3 + 1], p[BONE.R_Toe0 * 3 + 1])
      hips.set([0, c.hips[f * 3 + 1] - low + toe[BONE.L_Toe0 * 3 + 1], 0], f * 3)
    }
    return { ...c, hips }
  }

  // CMU 16_03, 1.3 to 2.8 seconds: a jump straight up. The toes leave the ground after 0.22 seconds and touch it again
  // after 0.8. src/people/person.ts picks the frame of `jump` by how far the flight has come, never by time: the knees
  // and ankles push off over the first tenth, the legs hang and tuck a little at the top, and then reach down.
  // `touch` is the landing, played by time: the knees give 18 cm over 0.13 seconds and the body rises again.
  const hop = read('c_jump')
  put(
    'jump',
    onToes(
      warp(hop, [
        [0.15, 0],
        [0.8, 0.65]
      ])
    ),
    once
  )
  put(
    'touch',
    rooted(
      warp(hop, [
        [0.8, 0],
        [1.32, 0.52]
      ])
    ),
    once
  )
  // In the air: arms out for balance, legs loose.
  put(
    'fall',
    warp(
      u('Jump_Loop'),
      [
        [0, 0],
        [2.5, 2.5]
      ],
      15
    )
  )

  // Overhand: the arm draws back past the ear and comes over. The hand is farthest forward after 0.37 seconds,
  // when the game lets go.
  put(
    'throw',
    warp(u('OverhandThrow'), [
      [0, 0],
      [0.55, 0.55],
      [1.33, 1]
    ]),
    once
  )

  // Getting up for everyone, read by src/people/rise.ts. Both start lying and end standing over the root, facing +z.
  // From the back: sit up, tuck the feet, and stand.
  put(
    'riseBack',
    stood(
      warp(u('LayToIdle'), [
        [0, 0],
        [1.53, 1.53]
      ])
    ),
    once
  )
  // CMU 140_01, from 0.2 seconds: face down, push up to all fours, bring the feet under, and stand. Played 1.7 times as fast.
  put(
    'riseFront',
    stood(
      warp(read('c_front'), [
        [1.5, 0],
        [4.6, 1.85]
      ])
    ),
    once
  )

  // CMU 16_57, 0.3 to 2.24 seconds: a jogger pulls up in two braking steps and stands. The clip stays over the root.
  // src/people/person.ts picks the frame of the first HALT_BRAKE frames by the distance left to the stop, so they
  // cover HALT_REACH metres evenly and a braking foot holds the ground. The rest plays by time.
  {
    const HALT_REACH = 0.75
    const HALT_BRAKE = 24
    const c = read('c_stop')
    const last = c.frames - 1
    // Where a steadily slowing root would be under the hips.
    const path = []
    for (let f = 0; f <= last; f++) {
      let z = 0
      let n = 0
      for (let k = Math.max(0, f - 4); k <= Math.min(last, f + 4); k++, n++) z += c.hips[k * 3 + 2]
      path.push(Math.max(z / n, path.at(-1) ?? -1e9))
    }
    const still = f => {
      const p = at(c, f)
      const i = Math.min(Math.floor(f), last - 1)
      p.hips[0] -= c.hips[last * 3]
      p.hips[2] -= path[i] + (path[i + 1] - path[i]) * (f - i)
      return p
    }
    // The last 3 cm of travel hold half a second of settling, so the frames from here on play by time.
    let end = last
    while (path[last] - path[end - 1] < 0.03) end--
    const poses = []
    for (let g = 0; g <= HALT_BRAKE; g++) {
      const want = path[end] - HALT_REACH * (1 - g / HALT_BRAKE)
      let f = 0
      while (f < end - 1 && path[f + 1] < want) f++
      const span = path[f + 1] - path[f]
      poses.push(still(f + (span > 1e-6 ? Math.min(1, Math.max(0, (want - path[f]) / span)) : 0)))
    }
    for (let f = end + 1; f <= last; f++) poses.push(still(f))
    const halt = make(poses, c.fps)
    const feet = rig('m', poses[0]).pos
    const left = feet[BONE.L_Foot * 3 + 2] > feet[BONE.R_Foot * 3 + 2]
    console.log(
      'halt',
      poses.length,
      'frames, travel',
      (path[end] - path[0]).toFixed(2),
      'end',
      end,
      left ? 'left' : 'right',
      'foot leads'
    )
    // haltL brakes on the left foot first.
    put(left ? 'haltL' : 'haltR', halt, once)
    put(left ? 'haltR' : 'haltL', mirror(halt), once)
  }
}
