/** Flat physics and rules of a carrom board. Lengths are in board widths from the middle, so an edge is at 0.5. */
export interface Disc {
  x: number
  z: number
  vx: number
  vz: number
  r: number
  mass: number
  /** 0 is the striker, 1 white, 2 black, and 3 the queen. */
  side: 0 | 1 | 2 | 3
  /** Set once it drops into a pocket. */
  sunk: boolean
}

export const COIN = 0.0216
export const STRIKER = 0.0282
export const POCKET = 0.032
/** Middle of each pocket from the centre of the board. */
export const CORNER = 0.47
/** How far the striker's line is from the centre, and its reach to each side. */
export const BASE = 0.345
export const REACH = 0.27
const FRICTION = 0.62
const WALL = 0.72

export const disc = (x: number, z: number, side: Disc['side']): Disc => ({
  x,
  z,
  vx: 0,
  vz: 0,
  r: side ? COIN : STRIKER,
  mass: side ? 1 : 2.6,
  side,
  sunk: false
})

/** The opening flower: the queen in the middle, six round her, and twelve round those. */
export function opening() {
  const out = [disc(0, 0, 3)]
  const d = COIN * 2.02
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.26
    out.push(disc(Math.cos(a) * d, Math.sin(a) * d, i % 2 ? 2 : 1))
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26
    const r = i % 2 ? d * 1.74 : d * 2
    out.push(disc(Math.cos(a) * r, Math.sin(a) * r, i % 2 ? 2 : 1))
  }
  return out
}

/** Moves everything by h seconds. Returns the hardest knock, for the sound. */
export function step(list: readonly Disc[], h: number) {
  let knock = 0
  const steps = Math.ceil(h / 0.002)
  const t = h / steps
  for (let k = 0; k < steps; k++) {
    for (const a of list) {
      if (a.sunk) continue
      const v = Math.hypot(a.vx, a.vz)
      if (!v) continue
      const left = Math.max(0, v - FRICTION * t) / v
      a.vx *= left
      a.vz *= left
      a.x += a.vx * t
      a.z += a.vz * t
      if (Math.hypot(Math.abs(a.x) - CORNER, Math.abs(a.z) - CORNER) < POCKET) {
        a.sunk = true
        a.vx = a.vz = 0
        continue
      }
      const edge = 0.5 - a.r
      if (Math.abs(a.x) > edge) {
        knock = Math.max(knock, Math.abs(a.vx) * 0.6)
        a.x = Math.sign(a.x) * edge
        a.vx *= -WALL
      }
      if (Math.abs(a.z) > edge) {
        knock = Math.max(knock, Math.abs(a.vz) * 0.6)
        a.z = Math.sign(a.z) * edge
        a.vz *= -WALL
      }
    }
    for (let i = 0; i < list.length; i++) {
      const a = list[i]
      if (a.sunk) continue
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]
        if (b.sunk) continue
        const dx = b.x - a.x
        const dz = b.z - a.z
        const min = a.r + b.r
        const d2 = dx * dx + dz * dz
        if (d2 >= min * min || d2 === 0) continue
        const d = Math.sqrt(d2)
        const [nx, nz] = [dx / d, dz / d]
        const total = a.mass + b.mass
        const push = min - d
        a.x -= (nx * push * b.mass) / total
        a.z -= (nz * push * b.mass) / total
        b.x += (nx * push * a.mass) / total
        b.z += (nz * push * a.mass) / total
        const close = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz
        if (close <= 0) continue
        const j2 = (1.92 * close) / total
        a.vx -= nx * j2 * b.mass
        a.vz -= nz * j2 * b.mass
        b.vx += nx * j2 * a.mass
        b.vz += nz * j2 * a.mass
        knock = Math.max(knock, close)
      }
    }
  }
  return knock
}

export const still = (list: readonly Disc[]) =>
  list.every(d => d.sunk || Math.abs(d.vx) + Math.abs(d.vz) < 0.002)

/** How far the striker travels from a point before it touches a coin or an edge. */
export function reachOf(list: readonly Disc[], x: number, z: number, angle: number) {
  const [dx, dz] = [Math.sin(angle), Math.cos(angle)]
  const edge = 0.5 - STRIKER
  let far = Math.min(
    dx ? (Math.sign(dx) * edge - x) / dx : 9,
    dz ? (Math.sign(dz) * edge - z) / dz : 9
  )
  for (const c of list) {
    if (c.sunk) continue
    const along = (c.x - x) * dx + (c.z - z) * dz
    const aside = Math.abs((c.x - x) * dz - (c.z - z) * dx)
    const r = c.r + STRIKER
    if (along > 0 && aside < r) far = Math.min(far, along - Math.sqrt(r * r - aside * aside))
  }
  return Math.max(0, far)
}

/** Whether nothing stands within r of the straight way between two points. */
function clear(
  list: readonly Disc[],
  skip: Disc,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  r: number
) {
  const l = Math.hypot(x1 - x0, z1 - z0) || 1
  const [dx, dz] = [(x1 - x0) / l, (z1 - z0) / l]
  return list.every(o => {
    if (o.sunk || o === skip || !o.side) return true
    const t = (o.x - x0) * dx + (o.z - z0) * dz
    if (t < 0 || t > l) return true
    return Math.hypot(o.x - x0 - dx * t, o.z - z0 - dz * t) > r + o.r
  })
}

/** The best shot for a side from its own line. from is where the striker stands. Without a clean pocket it breaks the crowd. */
export function plan(list: readonly Disc[], side: 1 | 2, line: number, random: () => number) {
  let best = { score: -1, x: 0, angle: 0, power: 1.6 }
  for (const c of list) {
    if (c.sunk || !c.side || (c.side !== side && c.side !== 3)) continue
    for (const [px, pz] of [
      [CORNER, CORNER],
      [-CORNER, CORNER],
      [CORNER, -CORNER],
      [-CORNER, -CORNER]
    ]) {
      const l = Math.hypot(px - c.x, pz - c.z)
      const [dx, dz] = [(px - c.x) / l, (pz - c.z) / l]
      // Where the striker has to be when it touches the coin.
      const gx = c.x - dx * (COIN + STRIKER)
      const gz = c.z - dz * (COIN + STRIKER)
      if (!clear(list, c, c.x, c.z, px, pz, COIN)) continue
      for (let x = -REACH; x <= REACH; x += 0.045) {
        const way = Math.hypot(gx - x, gz - line)
        const cut = ((gx - x) * dx + (gz - line) * dz) / way
        if (cut < 0.35 || !clear(list, c, x, line, gx, gz, STRIKER)) continue
        const score = cut * 1.4 - l * 0.5 - way * 0.3 + (c.side === 3 ? 0.1 : 0)
        if (score > best.score)
          best = {
            score,
            x,
            angle: Math.atan2(gx - x, gz - line),
            power: Math.min(2.4, Math.sqrt(2 * FRICTION * (way + l / cut ** 2)) * 1.35 + 0.25)
          }
      }
    }
  }
  if (best.score < 0) {
    const mine = list.filter(c => !c.sunk && c.side === side)
    const c = mine[Math.floor(random() * mine.length)] ?? { x: 0, z: 0 }
    const x = (random() - 0.5) * REACH * 2
    best = { score: 0, x, angle: Math.atan2(c.x - x, c.z - line), power: 1.7 }
  }
  return best
}
