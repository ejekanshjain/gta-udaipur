/** How fast a jump leaves the ground, in m/s. Keep it equal to LEAP in src/people/person.ts. */
export const LEAP = 4.9
/** Gravity on the hero, in m/s2. */
export const GRAVITY = 13.5
/** A jump key pressed this long before the feet touch down still jumps. */
const EARLY = 0.15
/** A jump key pressed this long after the feet walked off a ledge still jumps. */
const LATE = 0.12

/**
 * Whether a jump starts now. pressedAt is when the key went down, and stoodAt when the feet last stood on the ground.
 * leapt says that a jump took them off it, so there is no second jump in the air.
 */
export function canJump(now: number, pressedAt: number, stoodAt: number, leapt: boolean) {
  return now - pressedAt < EARLY && (now === stoodAt || (!leapt && now - stoodAt < LATE))
}

/** Seconds until a body that rises at `rise` m/s has come down through `gap` metres of air. */
export function airTime(rise: number, gap: number, gravity = GRAVITY) {
  return (rise + Math.sqrt(rise * rise + 2 * gravity * Math.max(0, gap))) / gravity
}
