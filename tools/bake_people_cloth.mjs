/** Cloth simulation and cloth-shaped geometry for the people bake. All positions are metres, y up, +z forward. */

/** Closest-surface lookup around a set of triangles, used for cloth collision and baked occlusion. */
export class Field {
  constructor(pos, tris, { cell = 0.012, reach = 0.036, box }) {
    this.cell = cell
    const lo = box?.[0] ?? [-0.75, -0.05, -0.55]
    const hi = box?.[1] ?? [0.75, 2.05, 0.55]
    this.lo = lo
    this.n = lo.map((v, k) => Math.ceil((hi[k] - v) / cell))
    const size = this.n[0] * this.n[1] * this.n[2]
    this.best = new Float32Array(size).fill(1e9)
    this.id = new Int32Array(size).fill(-1)
    this.s = []
    for (let t = 0; t < tris.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map(k => [0, 1, 2].map(j => pos[tris[t + k] * 3 + j]))
      const u = b.map((v, k) => v - a[k])
      const v = c.map((w, k) => w - a[k])
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const l = Math.hypot(...n)
      if (l < 1e-10) continue
      const m = Math.max(1, Math.ceil(Math.max(Math.hypot(...u), Math.hypot(...v)) / 0.011))
      for (let i = 0; i <= m; i++)
        for (let j = 0; j <= m - i; j++)
          this.splat(
            a.map((w, k) => w + (u[k] * i + v[k] * j) / m),
            n.map(w => w / l),
            reach
          )
    }
  }

  splat(p, n, reach) {
    const { cell, lo, n: dim, best, id, s } = this
    const at = s.length
    s.push(p[0], p[1], p[2], n[0], n[1], n[2])
    const a = p.map((v, k) => Math.max(0, Math.floor((v - reach - lo[k]) / cell)))
    const b = p.map((v, k) => Math.min(dim[k] - 1, Math.floor((v + reach - lo[k]) / cell)))
    for (let z = a[2]; z <= b[2]; z++)
      for (let y = a[1]; y <= b[1]; y++)
        for (let x = a[0]; x <= b[0]; x++) {
          const i = x + dim[0] * (y + dim[1] * z)
          const d =
            (lo[0] + (x + 0.5) * cell - p[0]) ** 2 +
            (lo[1] + (y + 0.5) * cell - p[1]) ** 2 +
            (lo[2] + (z + 0.5) * cell - p[2]) ** 2
          if (d < best[i]) {
            best[i] = d
            id[i] = at
          }
        }
  }

  /** Index of the closest surface sample, or -1 when nothing is near. */
  near(x, y, z) {
    const { cell, lo, n } = this
    const i = Math.floor((x - lo[0]) / cell)
    const j = Math.floor((y - lo[1]) / cell)
    const k = Math.floor((z - lo[2]) / cell)
    if (!(i >= 0 && j >= 0 && k >= 0 && i < n[0] && j < n[1] && k < n[2])) return -1
    return this.id[i + n[0] * (j + n[1] * k)]
  }

  /** Signed distance to the surface. Positive is outside. */
  dist(x, y, z) {
    const i = this.near(x, y, z)
    if (i < 0) return 1
    const s = this.s
    return (x - s[i]) * s[i + 3] + (y - s[i + 1]) * s[i + 4] + (z - s[i + 2]) * s[i + 5]
  }

  /** Distance to the closest surface sample, negative inside. Unlike dist it stays true far from the surface. */
  range(x, y, z) {
    const i = this.near(x, y, z)
    if (i < 0) return 1
    const s = this.s
    const d = Math.hypot(x - s[i], y - s[i + 1], z - s[i + 2])
    return (x - s[i]) * s[i + 3] + (y - s[i + 1]) * s[i + 4] + (z - s[i + 2]) * s[i + 5] < 0
      ? -d
      : d
  }
}

/** Moves free points by their last step plus gravity. */
function fall(x, last, fixed, damp, g) {
  for (let v = 0; v < fixed.length; v++) {
    if (fixed[v]) continue
    const o = v * 3
    const a = x[o]
    const b = x[o + 1]
    const c = x[o + 2]
    x[o] = a + (a - last[o]) * damp
    x[o + 1] = b + (b - last[o + 1]) * damp + g
    x[o + 2] = c + (c - last[o + 2]) * damp
    last[o] = a
    last[o + 1] = b
    last[o + 2] = c
  }
}

/** Pulls linked points back to their rest distance. */
function solve(x, fixed, ends, length, stiff) {
  for (let l = 0; l < length.length; l++) {
    const va = ends[l * 2]
    const vb = ends[l * 2 + 1]
    const wa = 1 - fixed[va]
    const wb = 1 - fixed[vb]
    if (wa + wb === 0) continue
    const a = va * 3
    const b = vb * 3
    const dx = x[b] - x[a]
    const dy = x[b + 1] - x[a + 1]
    const dz = x[b + 2] - x[a + 2]
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9
    // A negative stiffness marks a thread that only pulls, so gathered cloth is free to bunch. Above 2 it only pushes.
    if (stiff[l] < 0 ? d < length[l] : stiff[l] > 2 && d > length[l]) continue
    const k = ((d - length[l]) / d / (wa + wb)) * Math.min(1, Math.abs(stiff[l]))
    x[a] += dx * k * wa
    x[a + 1] += dy * k * wa
    x[a + 2] += dz * k * wa
    x[b] -= dx * k * wb
    x[b + 1] -= dy * k * wb
    x[b + 2] -= dz * k * wb
  }
}

/** Pushes points out of the body and slows them along its surface. stick holds cloth still where it presses on a slope, as dry cloth does on a shoulder. */
function collide(x, last, fixed, field, q, gap, friction, stick) {
  for (let v = 0; v < fixed.length; v++) {
    if (fixed[v]) continue
    const o = v * 3
    const i = field.near(x[o], x[o + 1], x[o + 2])
    if (i < 0) continue
    const d =
      (x[o] - q[i]) * q[i + 3] + (x[o + 1] - q[i + 1]) * q[i + 4] + (x[o + 2] - q[i + 2]) * q[i + 5]
    const g = gap[v] ?? gap
    if (d >= g) continue
    if (stick) {
      const m = [0, 1, 2].map(k => x[o + k] - last[o + k])
      const along = m[0] * q[i + 3] + m[1] * q[i + 4] + m[2] * q[i + 5]
      const slide = m.map((v, k) => v - along * q[i + 3 + k])
      if (Math.hypot(...slide) < (g - d) * stick) for (let k = 0; k < 3; k++) x[o + k] -= slide[k]
    }
    for (let k = 0; k < 3; k++) {
      x[o + k] += (g - d) * q[i + 3 + k]
      last[o + k] += (x[o + k] - last[o + k]) * friction
    }
  }
}

/**
 * Simulates a cloth grid until it settles.
 * at(i, j) gives start positions, rest(i, j, di, dj) the rest length of a grid edge, and pin(i, j) marks fixed points.
 * release frees the pins after that share of the frames, once friction can hold the cloth.
 * limp(i, j) lets the cloth bunch across its width, as in a folded gamcha or a gathered shawl: threads along i only pull,
 * and push back only when neighbours come closer than the distance it returns.
 * gapAt(i, j) lifts single points further off the body, for a layer that lies over another.
 */
export function drape({
  nu,
  nv,
  closed = false,
  at,
  rest,
  pin,
  field,
  gap = 0.006,
  frames = 140,
  friction = 0.6,
  bend = 0.25,
  pull,
  release = 1,
  limp,
  gapAt,
  stick = 0
}) {
  const n = nu * nv
  const x = new Float32Array(n * 3)
  const fixed = new Uint8Array(n)
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      x.set(at(i, j), (j * nu + i) * 3)
      fixed[j * nu + i] = pin?.(i, j) ? 1 : 0
    }
  const last = x.slice()
  const pairs = []
  const lengths = []
  const stiffness = []
  const add = (i, j, di, dj, k) => {
    let a = i + di
    const b = j + dj
    if (b < 0 || b >= nv) return
    if (closed) a = (a + nu) % nu
    else if (a < 0 || a >= nu) return
    pairs.push(j * nu + i, b * nu + a)
    lengths.push(rest(i, j, di, dj))
    stiffness.push(k)
  }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      add(i, j, 1, 0, limp ? -1 : 1)
      // Two push-only threads keep a bunched strip from closing like a fan.
      for (const d of limp ? [1, 2] : [])
        if (i + d < nu) {
          pairs.push(j * nu + i, j * nu + i + d)
          lengths.push(limp(i, j) * d * (d === 1 ? 1 : 0.85))
          stiffness.push(3)
        }
      add(i, j, 0, 1, 1)
      add(i, j, 1, 1, limp ? -0.35 : 0.35)
      add(i, j, -1, 1, limp ? -0.35 : 0.35)
      if (!limp) add(i, j, 2, 0, bend)
      add(i, j, 0, 2, bend)
    }
  const ends = Int32Array.from(pairs)
  const length = Float32Array.from(lengths)
  const stiff = Float32Array.from(stiffness)
  const surface = Float32Array.from(field.s)
  const gaps =
    gapAt && Float32Array.from({ length: n }, (_, v) => gap + gapAt(v % nu, Math.floor(v / nu)))
  const SUB = 8
  const g = -9.8 / (60 * SUB) ** 2
  for (let f = 0; f < frames; f++) {
    if (release < 1 && f === Math.floor(frames * release)) fixed.fill(0)
    const damp = f < frames * 0.7 ? 0.995 : 0.97
    for (let s = 0; s < SUB; s++) {
      fall(x, last, fixed, damp, g)
      if (pull) for (let v = 0; v < n; v++) if (!fixed[v]) pull(x, v * 3)
      solve(x, fixed, ends, length, stiff)
      collide(x, last, fixed, field, surface, gaps ?? gap, friction, stick)
    }
  }
  // One light smoothing pass takes the noise out of the folds.
  const out = x.slice()
  for (let j = 1; j < nv - 1; j++)
    for (let i = closed ? 0 : 1; i < (closed ? nu : nu - 1); i++)
      for (let k = 0; k < 3; k++) {
        const v = (a, b) => x[(b * nu + ((a + nu) % nu)) * 3 + k]
        out[(j * nu + i) * 3 + k] =
          v(i, j) * 0.5 + (v(i - 1, j) + v(i + 1, j) + v(i, j - 1) + v(i, j + 1)) * 0.125
      }
  return out
}

/** Triangles of a grid laid out as rows of nu points. */
export function gridTris(nu, nv, closed) {
  const t = []
  for (let j = 0; j < nv - 1; j++)
    for (let i = 0; i < (closed ? nu : nu - 1); i++) {
      const a = j * nu + i
      const b = j * nu + ((i + 1) % nu)
      t.push(a, b, a + nu, b, b + nu, a + nu)
    }
  return t
}
