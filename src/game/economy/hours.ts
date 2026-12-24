/**
 * Hours that went by between two readings of the clock.
 * Missions may turn the clock back a little to get the right light, and that is not a new day.
 */
export const elapsed = (from: number, to: number) => {
  const d = (to - from + 24) % 24
  return d > 20 ? 0 : d
}
/** Whether midnight passed between two readings. */
export const midnight = (from: number, to: number) => to < from && elapsed(from, to) > 0
