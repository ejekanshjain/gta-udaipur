import * as THREE from 'three'
import { idleWork, type Work } from '../../people/arms'
import { type Attachment, type Paint, spec, type WeaponId } from './data'
import { type WeaponModel, weaponModel } from './models'

/** A weapon in someone's hands, with the state its hands and moving parts follow. */
export interface Held {
  id: Exclude<WeaponId, 'fists'>
  model: WeaponModel
  work: Work
}

export function makeHeld(
  id: Exclude<WeaponId, 'fists'>,
  fitted: readonly Attachment[] = [],
  paint: Paint = 'plain',
  whole = false
): Held {
  const model = weaponModel(id, fitted, paint, whole)
  const work = idleWork()
  Object.assign(model.userData, { work })
  return { id, model, work }
}

const ease = (k: number) => k * k * (3 - 2 * k)
const ramp = (t: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))))
/** Rises from a to b, holds, and falls from c to d. */
const hump = (t: number, a: number, b: number, c: number, d: number) =>
  Math.min(ramp(t, a, b), 1 - ramp(t, c, d))

const BELT = [0.13, -0.27, 0.07]

/** Sends a hand point along a path of [time, point] stops. */
function path(out: number[], t: number, stops: [number, ArrayLike<number>][]) {
  let i = 0
  while (i < stops.length - 2 && t > stops[i + 1][0]) i++
  const [a, p] = stops[i]
  const [b, q] = stops[i + 1]
  const k = ramp(t, a, b)
  for (let n = 0; n < 3; n++) out[n] = p[n] + (q[n] - p[n]) * k
}

/** Moves a part away from where it sits. */
function shift(m: WeaponModel, name: string, x: number, y: number, z: number, shown = true) {
  const p = m.userData.parts[name]
  if (!p) return
  const o = m.userData.pivots[name]
  p.position.set(o[0] + x, o[1] + y, o[2] + z)
  p.visible = shown
}

function turn(m: WeaponModel, name: string, x: number, z = 0) {
  m.userData.parts[name]?.rotation.set(x, 0, z)
}

/** Puts the hands and every part back. */
export function rest(h: Held) {
  const { work, model } = h
  work.l = work.r = work.pitch = work.roll = work.near = work.toss = 0
  for (const k of Object.keys(model.userData.parts)) {
    if (k.startsWith('round')) continue
    shift(model, k, 0, 0, 0)
    turn(model, k, 0)
  }
}

/** Shows as many rockets as are loaded. */
export function showRounds(h: Held, clip: number) {
  for (let i = 0; i < 6; i++) {
    const p = h.model.userData.parts[`round${i}`]
    if (p) p.visible = i < clip
  }
}

/** Draws a reload at time t, from 0 to 1. The left hand really takes the magazine, shell, or rocket. */
export function reloading(h: Held, t: number) {
  const { model: m, work: w, id } = h
  const { action } = spec(id)
  const { well, bolt } = m.userData.points
  if (action === 'slide' || action === 'magazine') {
    const side = id === 'smg'
    w.near = hump(t, 0, 0.13, 0.9, 1)
    w.roll = w.near * (side ? -0.25 : action === 'slide' ? -0.5 : -0.32)
    w.pitch = w.near * 0.12
    w.l = hump(t, 0.02, 0.13, 0.9, 1)
    const out = side ? [0.24, 0.03, 0.12] : [well[0], well[1] - 0.16, well[2] - 0.05]
    path(w.left, t, [
      [0.13, well],
      [0.3, out],
      [0.42, BELT],
      [0.5, BELT],
      [0.62, out],
      [0.7, well],
      [0.76, well],
      [0.82, bolt],
      [0.9, bolt]
    ])
    // The magazine travels in the hand, and swaps for a fresh one at the belt.
    const [x, y, z] = w.left
    if (t > 0.15 && t < 0.7)
      shift(m, 'mag', x - well[0], y - well[1], z - well[2], t < 0.4 || t > 0.5)
    else shift(m, 'mag', 0, 0, 0)
    // Racking: back slowly, forward with a snap.
    const back = ramp(t, 0.8, 0.86) * (1 - ramp(t, 0.875, 0.89))
    shift(
      m,
      action === 'slide' ? 'slide' : 'bolt',
      0,
      0,
      -back * (action === 'slide' ? 0.032 : 0.055)
    )
    if (t > 0.76 && t < 0.92) w.left[2] -= back * 0.05
    if (side && t > 0.74) {
      // The carbine cocks on the right.
      w.r = hump(t, 0.75, 0.81, 0.89, 0.97)
      for (let k = 0; k < 3; k++) w.right[k] = bolt[k] - (k === 2 ? back * 0.055 : 0)
      path(w.left, t, [
        [0.74, well],
        [0.84, m.userData.points.fore]
      ])
    }
  } else if (action === 'cylinder') {
    w.near = hump(t, 0, 0.1, 0.92, 1)
    const open = hump(t, 0.1, 0.2, 0.8, 0.86)
    turn(m, 'cylinder', 0, -open * 1.35)
    // Muzzle up to drop the cases, then down to load.
    w.pitch = hump(t, 0.16, 0.25, 0.32, 0.42) * 0.95 - hump(t, 0.4, 0.5, 0.76, 0.84) * 0.6
    w.roll = -hump(t, 0.05, 0.16, 0.8, 0.9) * 0.35
    w.l = hump(t, 0.04, 0.12, 0.88, 0.97)
    path(w.left, t, [
      [0.1, well],
      [0.3, well],
      [0.42, BELT],
      [0.5, BELT],
      [0.62, [well[0] + 0.01, well[1], well[2] - 0.05]],
      [0.7, well],
      [0.9, well]
    ])
  } else if (action === 'break') {
    w.near = hump(t, 0, 0.12, 0.9, 1)
    const long = id === 'dunali'
    const open = ramp(t, 0.12, 0.24) * (1 - ramp(t, 0.8, 0.86))
    turn(m, 'barrels', open * 0.62)
    w.pitch = open * (long ? 0.3 : 0.45)
    w.l = hump(t, 0.05, 0.14, 0.9, 1)
    const { fore } = m.userData.points
    path(w.left, t, [
      [0.1, long ? fore : well],
      [0.26, long ? [fore[0], fore[1] - 0.12, fore[2]] : well],
      [0.4, BELT],
      [0.48, BELT],
      [0.62, [well[0], well[1] + 0.03, well[2] - 0.04]],
      [0.72, well],
      [0.86, long ? fore : well]
    ])
  } else if (action === 'bolt') {
    w.near = hump(t, 0, 0.1, 0.92, 1)
    w.roll = w.near * -0.12
    const lift = hump(t, 0.12, 0.17, 0.84, 0.88)
    const back = hump(t, 0.17, 0.24, 0.76, 0.83)
    turn(m, 'bolt', 0, -lift * 1.1)
    shift(m, 'bolt', 0, 0, -back * 0.085)
    w.r = hump(t, 0.05, 0.12, 0.9, 0.98)
    const drawn = [bolt[0] + 0.012 * lift, bolt[1] + 0.045 * lift, bolt[2] - 0.085 * back]
    // The right hand presses rounds down into the breech twice, with a trip to the belt between.
    path(w.right, t, [
      [0.24, drawn],
      [0.36, [-0.16, -0.24, 0.06]],
      [0.46, well],
      [0.5, [well[0], well[1] - 0.025, well[2]]],
      [0.58, [-0.16, -0.24, 0.06]],
      [0.66, well],
      [0.7, [well[0], well[1] - 0.025, well[2]]],
      [0.76, drawn]
    ])
    if (t < 0.24 || t > 0.76) for (let k = 0; k < 3; k++) w.right[k] = drawn[k]
  } else if (action === 'tube') {
    const { fore } = m.userData.points
    if (id === 'shotgun') {
      w.near = 1
      w.roll = 0.3
      w.l = 1
      path(w.left, t, [
        [0, well],
        [0.4, BELT],
        [0.5, BELT],
        [0.82, [well[0], well[1] - 0.02, well[2] - 0.06]],
        [1, well]
      ])
    } else {
      // Rockets slide in from the front.
      w.near = 1
      w.pitch = -0.1
      w.l = hump(t, 0, 0.12, 0.86, 1)
      const front = [well[0], well[1], well[2] + 0.2]
      path(w.left, t, [
        [0, fore],
        [0.32, BELT],
        [0.45, BELT],
        [0.68, front],
        [0.84, well],
        [1, fore]
      ])
      if (id === 'launcher') shift(m, 'round0', 0, 0, 0.2 * (1 - ramp(t, 0.68, 0.84)), t > 0.5)
    }
  }
}

/** Draws the action working after a shot. t is seconds since it. */
export function cycling(h: Held, t: number) {
  const { model: m, work: w, id } = h
  const { action } = spec(id)
  const snap = Math.max(0, 1 - Math.abs(t - 0.03) / 0.03)
  if (action === 'slide') {
    shift(m, 'slide', 0, 0, -0.034 * snap)
    turn(m, 'hammer', -0.7 * snap)
  } else if (action === 'magazine') shift(m, 'bolt', 0, 0, -0.05 * snap)
  else if (action === 'cylinder' || id === 'katta')
    turn(m, 'hammer', -0.7 * hump(t, 0.12, 0.26, 9, 10))
  else if (id === 'shotgun') {
    const back = hump(t, 0.3, 0.45, 0.5, 0.66)
    shift(m, 'pump', 0, 0, -0.1 * back)
    const { fore } = m.userData.points
    w.l = back > 0 ? 1 : 0
    w.left[0] = fore[0]
    w.left[1] = fore[1]
    w.left[2] = fore[2] - 0.1 * back
    w.pitch = 0.09 * back
  } else if (action === 'bolt') {
    const { bolt } = m.userData.points
    const lift = hump(t, 0.38, 0.48, 0.82, 0.9)
    const back = hump(t, 0.46, 0.6, 0.66, 0.82)
    turn(m, 'bolt', 0, -lift * 1.1)
    shift(m, 'bolt', 0, 0, -back * 0.085)
    w.r = hump(t, 0.22, 0.38, 0.9, 1.06)
    w.right[0] = bolt[0] + 0.012 * lift
    w.right[1] = bolt[1] + 0.045 * lift
    w.right[2] = bolt[2] - 0.085 * back
    w.roll = -0.1 * lift
  }
}

/** Seconds after a shot when the empty case leaves, or null when it stays in until the reload. */
export function ejectsAfter(id: WeaponId) {
  const { action } = spec(id)
  if (action === 'slide' || action === 'magazine') return 0.02
  if (id === 'shotgun') return 0.42
  return action === 'bolt' ? 0.58 : null
}

const A = new THREE.Vector3()
/** World position of a point on a held weapon. */
export const pointOn = (h: Held, p: ArrayLike<number>, out = A) =>
  h.model.localToWorld(out.set(p[0], p[1], p[2]))
