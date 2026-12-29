import { ROAD, type World } from '../world/data'

/** Driving speed per road class in m/s, for routes and traffic. */
export const PACE = [19, 14, 12, 10, 7, 5, 1.4, 5, 1]

const ONE_WAY = 1
const STEPS = 4

/** True when a car may drive an edge. */
export const drivable = (w: World, e: number) =>
  w.edgeClass[e] <= ROAD.service && !(w.edgeFlags[e] & STEPS)

/** The node at the far end of an edge. */
export const other = (w: World, e: number, n: number) =>
  w.edgeA[e] === n ? w.edgeB[e] : w.edgeA[e]

/** Whether traffic may leave node n along edge e. */
export const canEnter = (w: World, e: number, n: number) =>
  drivable(w, e) && (!(w.edgeFlags[e] & ONE_WAY) || w.edgeA[e] === n)

/** Finds driving routes over the road graph with A*. */
export class Navigator {
  private readonly cost: Float32Array
  private readonly from: Int32Array
  private readonly seen: Uint32Array
  private readonly heap: number[] = []
  private readonly rank: Float32Array
  private run = 0

  constructor(private readonly w: World) {
    this.cost = new Float32Array(w.nodeCount)
    this.rank = new Float32Array(w.nodeCount)
    this.from = new Int32Array(w.nodeCount)
    this.seen = new Uint32Array(w.nodeCount)
  }

  private push(n: number) {
    const { heap: h, rank: r } = this
    let i = h.length
    h.push(n)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (r[h[p]] <= r[n]) break
      h[i] = h[p]
      i = p
    }
    h[i] = n
  }

  private pop() {
    const { heap: h, rank: r } = this
    const top = h[0]
    const last = h.pop() as number
    if (h.length) {
      let i = 0
      for (;;) {
        let c = i * 2 + 1
        if (c >= h.length) break
        if (c + 1 < h.length && r[h[c + 1]] < r[h[c]]) c++
        if (r[h[c]] >= r[last]) break
        h[i] = h[c]
        i = c
      }
      h[i] = last
    }
    return top
  }

  /** The drivable node nearest a point, reached through its nearest road. */
  nodeNear(x: number, z: number, range = 400) {
    const { w } = this
    const hit = w.nearestRoad(x, z, range, e => drivable(w, e))
    if (!hit) return -1
    const a = w.edgeA[hit.edge]
    const b = w.edgeB[hit.edge]
    const d = (n: number) => (w.nodes[n * 2] - x) ** 2 + (w.nodes[n * 2 + 1] - z) ** 2
    return d(a) < d(b) ? a : b
  }

  /** Edges from one node to another, or null when they are not connected. strict obeys one-way streets. */
  path(start: number, goal: number, strict = true) {
    const { w } = this
    if (start < 0 || goal < 0) return null
    if (start === goal) return []
    const run = ++this.run
    const gx = w.nodes[goal * 2]
    const gz = w.nodes[goal * 2 + 1]
    const h = (n: number) => Math.hypot(w.nodes[n * 2] - gx, w.nodes[n * 2 + 1] - gz) / PACE[0]
    this.heap.length = 0
    this.cost[start] = 0
    this.rank[start] = h(start)
    this.from[start] = -1
    this.seen[start] = run
    this.push(start)
    while (this.heap.length) {
      const n = this.pop()
      if (n === goal) {
        const out: number[] = []
        for (let q = goal; this.from[q] >= 0; ) {
          const e = this.from[q]
          out.push(e)
          q = other(w, e, q)
        }
        return out.reverse()
      }
      for (const e of w.edgesAt(n)) {
        if (strict ? !canEnter(w, e, n) : !drivable(w, e)) continue
        const m = other(w, e, n)
        const c = this.cost[n] + w.edgeLen[e] / PACE[w.edgeClass[e]] + 1.2
        if (this.seen[m] === run && this.cost[m] <= c) continue
        this.seen[m] = run
        this.cost[m] = c
        this.from[m] = e
        this.rank[m] = c + h(m)
        this.push(m)
      }
    }
    return null
  }

  /** A flat x, z polyline from one place to another, for the map's route line. */
  line(x0: number, z0: number, x1: number, z1: number) {
    const { w } = this
    const s = this.nodeNear(x0, z0)
    const g = this.nodeNear(x1, z1, 1200)
    const p = this.path(s, g) ?? this.path(s, g, false)
    if (!p) return null
    const out: number[] = []
    let n = s
    for (const e of p) {
      const a = w.edgeStart[e]
      const b = w.edgeStart[e + 1]
      if (w.edgeA[e] === n) for (let i = a; i < b; i++) out.push(w.pts[i * 2], w.pts[i * 2 + 1])
      else for (let i = b - 1; i >= a; i--) out.push(w.pts[i * 2], w.pts[i * 2 + 1])
      n = other(w, e, n)
    }
    // The nearest node may lie behind you on the route's first road. The line starts beside you instead of doubling back.
    const first = p.length ? w.edgeStart[p[0] + 1] - w.edgeStart[p[0]] : 0
    let best = 15 * 15
    let cut = -1
    let px = 0
    let pz = 0
    for (let i = 0; i < first - 1; i++) {
      const ax = out[i * 2]
      const az = out[i * 2 + 1]
      const dx = out[i * 2 + 2] - ax
      const dz = out[i * 2 + 3] - az
      const t = Math.max(
        0,
        Math.min(1, ((x0 - ax) * dx + (z0 - az) * dz) / (dx * dx + dz * dz || 1e-9))
      )
      const d = (ax + dx * t - x0) ** 2 + (az + dz * t - z0) ** 2
      if (d >= best) continue
      best = d
      cut = i
      px = ax + dx * t
      pz = az + dz * t
    }
    if (cut >= 0) out.splice(0, (cut + 1) * 2, px, pz)
    out.unshift(x0, z0)
    out.push(x1, z1)
    return new Float32Array(out)
  }
}

/** Names for map areas, nearest first. Hand-picked, because the open map has few neighbourhood names. */
const AREAS: [string, number, number, number][] = [
  ['City Palace', -10, 40, 230],
  ['Lake Palace', -347, 116, 120],
  ['Jag Mandir', -551, 965, 190],
  ['Jagdish Chowk', 40, -350, 130],
  ['Gangaur Ghat', -140, -400, 90],
  ['Lal Ghat', -110, -270, 110],
  ['Hanuman Ghat', -330, -470, 260],
  ['Ambrai Ghat', -360, -150, 170],
  ['Chandpol', -190, -690, 200],
  ['Ghanta Ghar', 210, -600, 190],
  ['Hathipol', 400, -1130, 260],
  ['Bada Bazaar', 330, -400, 260],
  ['Delhi Gate', 1170, -1000, 260],
  ['Surajpole', 1280, -340, 300],
  ['Udaipole', 1600, 60, 300],
  ['Gulab Bagh', 800, 430, 430],
  ['Dudh Talai', 130, 880, 260],
  ['Karni Mata', 560, 1110, 330],
  ['Kishanpole', 840, 1000, 330],
  ['Udaipur City Station', 1640, 980, 330],
  ['Chetak Circle', 660, -1540, 380],
  ['Bapu Bazaar', 1020, -640, 260],
  ['Swaroop Sagar', -190, -1080, 500],
  ['Fateh Sagar', -1100, -2440, 1150],
  ['Moti Magri', -300, -2630, 330],
  ['Saheliyon Ki Bari', 220, -2960, 280],
  ['Sukhadia Circle', 808, -2737, 380],
  ['Fatehpura', 480, -3700, 600],
  ['Panchwati', 670, -2300, 380],
  ['Ashok Nagar', 1400, -1700, 600],
  ['Mallatalai', -1500, -950, 700],
  ['Sajjangarh', -4400, -1850, 1100],
  ['Badi Lake', -6300, -4700, 1500],
  ['Hiran Magri', 3300, 1900, 1400],
  ['Savina', 2300, 2300, 900],
  ['Goverdhan Sagar', 100, 3600, 900],
  ['Pratap Nagar', 5200, -1000, 1400],
  ['Madri Industrial Area', 6600, 300, 1300],
  ['Bhuwana', 1900, -5200, 1300],
  ['Celebration Mall', 1910, -4017, 350],
  ['Sukher', 1700, -7300, 1700],
  ['Shobhagpura', 1900, -3600, 900],
  ['University Road', 4500, -2000, 900],
  ['Udai Sagar', 11600, 1700, 2100],
  ['Debari', 11300, -2500, 1500],
  ['Dabok', 18500, -5200, 1800],
  ['Maharana Pratap Airport', 21400, -4700, 1500]
]

/** The best-fitting area name at a point. */
export function areaAt(x: number, z: number) {
  let best = 1
  let name = 'Udaipur'
  for (const [n, ax, az, r] of AREAS) {
    const d = Math.hypot(x - ax, z - az) / r
    if (d < best) {
      best = d
      name = n
    }
  }
  return name
}

/** The named street nearest a point, or an empty string. */
export function streetAt(w: World, x: number, z: number) {
  const hit = w.nearestRoad(x, z, 25, e => w.edgeName[e] > 0)
  return hit ? w.h.names[w.edgeName[hit.edge]] : ''
}
