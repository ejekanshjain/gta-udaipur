import { baseHeight, buildingHeight } from './buildings'
import {
  BUILDING,
  type Building,
  COVER,
  inCountry,
  inOldCity,
  type Point,
  ROAD,
  type World
} from './data'
import type { Ground } from './ground'
import { atDoor, onLandmark, onYard } from './landmarks/clear'
import { L } from './layers'
import { type MeshBuilder, type Rgb, shade, WHITE } from './mesh'
import type { Occupancy } from './occupancy'
import {
  at,
  awningCloth,
  BAND,
  bandV,
  banner,
  bills,
  boat,
  boulder,
  cart,
  cellUv,
  charpai,
  diya,
  glow,
  haystack,
  hoarding,
  lights,
  lotus,
  mast,
  panel,
  parasol,
  pennants,
  pumps,
  type Spot,
  seats,
  shelter,
  shrine,
  teaStall,
  toran,
  transformer,
  wallLamp,
  wares,
  well,
  wire
} from './props'
import { hash, noise, pick, random } from './rand'
import { gate, gateway, nursery, railing, shopRow, tapri, yard } from './roadside'
import type { Solid } from './tile'

/** Places that direction boards point to, in the order of the BOARD sheet. The last three lie beyond the map. */
const TOWNS: readonly Point[] = [
  [0, -40],
  [-560, -2500],
  [1620, 948],
  [1756, 57],
  [811, -2738],
  [21000, -4700],
  [-4453, -1862],
  [3400, 1500],
  [9000, 60000],
  [60000, -26000],
  [9000, -45000],
  [760, -1560]
]
const ARROWS: readonly [number, number, number, number][] = [0, 1, 2].map(i => [
  (i * 0.5) / 4 + 0.004,
  1 / 8 + 0.006,
  ((i + 1) * 0.5) / 4 - 0.004,
  2 / 8 - 0.006
])
/** Ghat stone from under the water to the dry top: green slime, moss, stained, and pale. */
const WET_STONE: readonly Rgb[] = [
  [84, 92, 62],
  [122, 122, 92],
  [176, 168, 148],
  [222, 212, 192]
]
const STEEL: Rgb = [128, 132, 136]
const CABLE: Rgb = [30, 30, 32]

interface Wall {
  b: Building
  /** Metres from the middle of the road. */
  d: number
  top: number
}

/** High-voltage pylons with their wires, and concrete water tanks on legs. detail 0 is for the middle distance. */
export function utilities(
  w: World,
  m: MeshBuilder,
  ground: (x: number, z: number) => number,
  within: (x: number, z: number) => boolean,
  detail: number
) {
  for (const line of w.h.lines)
    for (let i = 0; i < line.length; i++) {
      const [x, z] = line[i]
      if (!within(x, z)) continue
      const y = ground(x, z)
      const h = 26
      mast(m, x, y - 0.5, z, h, detail, true)
      const next = line[i + 1]
      if (!next) continue
      const [u, v] = next
      const l = Math.hypot(u - x, v - z) || 1
      const [sx, sz] = [-(v - z) / l, (u - x) / l]
      const y1 = ground(u, v)
      for (const [o, k] of [
        [-4, 0.72],
        [4, 0.72],
        [-3.2, 0.86],
        [3.2, 0.86]
      ])
        wire(
          m,
          [x + sx * o, y + h * k - 1, z + sz * o],
          [u + sx * o, y1 + h * k - 1, v + sz * o],
          Math.min(9, l * 0.03),
          undefined,
          0.03,
          detail ? 8 : 4
        )
      for (const [o, k] of [
        [4, 0.72],
        [3.2, 0.86]
      ])
        m.bar([x - sx * o, y + h * k, z - sz * o], [x + sx * o, y + h * k, z + sz * o], 0.09, STEEL)
    }
  for (const [x, z] of w.h.tanks) {
    if (!within(x, z)) continue
    const y = ground(x, z)
    const c: Rgb = [222, 218, 206]
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      m.box(
        x + Math.cos(a) * 3.2,
        y - 1,
        z + Math.sin(a) * 3.2,
        0.28,
        16,
        0.28,
        1,
        0,
        L.CONCRETE,
        c,
        1 / 3,
        false
      )
    }
    for (const h of [5, 10])
      m.lathe(
        x,
        y + h,
        z,
        [
          [3.4, 0],
          [3.4, 0.35],
          [3, 0.35]
        ],
        8,
        L.CONCRETE,
        c
      )
    m.lathe(
      x,
      y + 14.5,
      z,
      [
        [2.6, 0],
        [4.6, 1.6],
        [4.6, 5.4],
        [3.4, 6.6],
        [0.001, 7]
      ],
      12,
      L.PLASTER_WORN,
      [240, 236, 226]
    )
  }
}

/** What a tile collects while its streets are dressed. */
export interface Dressing {
  m: MeshBuilder
  solid: Solid
  lamps: number[]
  /** True for points this tile owns, so nothing is built twice. */
  within: (x: number, z: number) => boolean
}

/** The built-up city, where parks and campuses are fenced off from the road. */
const inCity = (x: number, z: number) => x > -700 && x < 5200 && z > -4000 && z < 2400

const cell = (x: number, z: number) => Math.round(z) * 65536 + Math.round(x)

/** Everything people put up between the buildings: bunting, cables, kerbs, road signs, ghats, boats, and field walls. */
export class Street {
  /** Filling stations, moved off the road to the nearest clear plot. */
  private stations: Spot[] | null = null
  /** Cells of 1 m that roadside plots have filled so far. */
  private readonly filled = new Set<number>()

  constructor(
    private readonly w: World,
    private readonly ground: Ground,
    private readonly built: Occupancy,
    private readonly gap: (x: number, z: number) => number
  ) {}

  /** Dresses one tile whose corner is (ox, oz). */
  dress(t: Dressing, ox: number, oz: number) {
    const { w } = this
    const o = { x: 0, z: 0, dx: 0, dz: 0 }
    for (const e of w.edgesIn(ox, oz, ox + 255, oz + 255)) {
      const cls = w.edgeClass[e]
      if (cls > ROAD.foot || w.deck[e] || w.edgeLen[e] < 12) continue
      w.along(e, w.edgeLen[e] / 2, o)
      const old = inOldCity(o.x, o.z)
      if (w.edgeWidth[e] < (old ? 14 : 11) && (old || cls >= ROAD.tertiary)) this.lane(t, e, o)
      if (old) {
        this.poles(t, e, o)
        this.cables(t, e, o)
      } else if (cls <= ROAD.tertiary) this.avenue(t, e, o)
      else if (cls === ROAD.street) {
        this.bumps(t, e, o)
        if (this.busy(e)) this.plots(t, e, o)
      }
    }
    for (const s of this.fuel()) if (t.within(s.x, s.z)) pumps(t.m, s, t.lamps, t.solid)
    this.shore(t, ox, oz)
    this.country(t, ox, oz)
    utilities(w, t.m, (x, z) => this.ground.at(x, z), t.within, 1)
    for (const [x, z] of w.h.tanks)
      if (t.within(x, z)) t.solid.box(x, this.ground.at(x, z), z, 3, 14, 3, 1, 0)
  }

  /** True for a street with a name of its own, where shops open on empty plots as they do on the main roads. */
  private busy(e: number) {
    return this.w.edgeClass[e] === ROAD.street && !!this.w.h.names[this.w.edgeName[e]]
  }

  /** The shapes on roadside plots that you can make out from a few hundred metres. */
  plotsFrom(m: MeshBuilder, ox: number, oz: number) {
    const o = { x: 0, z: 0, dx: 0, dz: 0 }
    const within = (x: number, z: number) => x >= ox && x < ox + 256 && z >= oz && z < oz + 256
    const { w } = this
    for (const e of w.edgesIn(ox, oz, ox + 255, oz + 255)) {
      if ((w.edgeClass[e] > ROAD.tertiary && !this.busy(e)) || w.deck[e] || w.edgeLen[e] < 12)
        continue
      w.along(e, w.edgeLen[e] / 2, o)
      if (!inOldCity(o.x, o.z)) this.plots({ m, within }, e, o)
    }
  }

  /** True where a filling station or a roadside plot stands, so trees and stalls keep off. */
  taken(x: number, z: number) {
    if (this.filled.has(cell(x, z))) return true
    for (const s of this.fuel()) if ((s.x - x) ** 2 + (s.z - z) ** 2 < 170) return true
    return false
  }

  private fuel() {
    if (this.stations) return this.stations
    this.stations = []
    for (const p of this.w.places) {
      if (p.kind !== 'amenity=fuel') continue
      const s = this.plot(p.x, p.z)
      if (s) this.stations.push(s)
    }
    return this.stations
  }

  /** The clear spot nearest to a mapped filling station that fits its canopy, facing the road. */
  private plot(px: number, pz: number): Spot | null {
    const { w } = this
    const [tx, tz] = w.tileOf(px, pz)
    this.built.warm(tx, tz)
    for (let ring = 0; ring < 9; ring++)
      for (let i = 0; i < (ring ? 12 : 1); i++) {
        const a = (i / 12) * Math.PI * 2
        const x = px + Math.cos(a) * ring * 5
        const z = pz + Math.sin(a) * ring * 5
        const road = w.nearestRoad(x, z, 60, e => w.edgeClass[e] <= ROAD.street)
        if (!road || road.d < 1) continue
        // The outward normal (dz, -dx) must point at the road.
        const nx = (road.x - x) / road.d
        const nz = (road.z - z) / road.d
        const s: Spot = { x, y: 0, z, dx: -nz, dz: nx }
        let free = true
        for (let u = -10; u <= 10 && free; u += 2.5)
          for (let v = -7.5; v <= 6; v += 2.25) {
            const [qx, qz] = at(s, u, v)
            if (this.gap(qx, qz) < 0.6 || this.built.at(qx, qz) || onLandmark(qx, qz)) {
              free = false
              break
            }
          }
        if (!free) continue
        s.y = Math.max(...[-7, 0, 7].flatMap(u => [-4, 4].map(v => this.ground.at(...at(s, u, v)))))
        return s
      }
    return null
  }

  /** The first building met when walking away from the middle of a road. side is 1 for the right of travel. */
  private wall(
    o: { x: number; z: number; dx: number; dz: number },
    side: number,
    from: number
  ): Wall | null {
    for (let d = from; d < from + 7.5; d += 0.5) {
      const b = this.built.at(o.x - o.dz * d * side, o.z + o.dx * d * side)
      if (b)
        return {
          b,
          d: d - 0.3,
          top: baseHeight(b, (x, z) => this.ground.at(x, z)) + buildingHeight(b)
        }
    }
    return null
  }

  /** Hangs cables, bunting, bulbs, garlands, and shade cloth between the houses of a lane, and dresses its open corners. */
  private lane(t: Dressing, e: number, o: { x: number; z: number; dx: number; dz: number }) {
    const { w, ground } = this
    const { m } = t
    const r = random(e * 53 + 11)
    const hw = w.edgeWidth[e] / 2
    const len = w.edgeLen[e]
    const mood = hash(e, 71)
    const last: (readonly [number, number, number] | null)[] = [null, null]
    for (let s = 4 + r() * 4; s < len - 3; s += 6.5 + r() * 3) {
      const roll = r()
      const spin = r()
      w.along(e, s, o)
      if (!t.within(o.x, o.z) || onLandmark(o.x, o.z)) {
        last.fill(null)
        continue
      }
      const y = ground.at(o.x, o.z)
      const sides = [this.wall(o, -1, hw), this.wall(o, 1, hw)] as const
      const point = (k: 0 | 1, h: number, shift = 0): readonly [number, number, number] => {
        const d = (sides[k]?.d ?? hw + 1.1) * (k ? 1 : -1)
        return [o.x - o.dz * d + o.dx * shift, y + h, o.z + o.dx * d + o.dz * shift]
      }
      for (const k of [0, 1] as const) {
        const q = sides[k]
        if (!q || q.top - y < 4.8) {
          last[k] = null
          continue
        }
        // Service cables sag from house to house, bunched and never quite parallel.
        const h = Math.min(q.top - y - 0.4, 4.6 + hash(e, k) * 1.4)
        const a = point(k, h)
        const p = last[k]
        if (p && Math.hypot(p[0] - a[0], p[2] - a[2]) < 14)
          for (let c = 0; c < 2; c++)
            wire(
              m,
              [p[0], p[1] + c * 0.09, p[2]],
              [a[0], a[1] + c * 0.09, a[2]],
              0.25 + r() * 0.55,
              undefined,
              0.012,
              3
            )
        last[k] = a
      }
      const [a, b] = sides
      const k = a && (!b || spin < 0.5) ? 0 : 1
      const lit = sides[k]
      if (lit && lit.top - y > 4.6 && r() < (inCountry(o.x, o.z) ? 0.14 : 0.75)) {
        const side = k ? 1 : -1
        const [x, , z] = point(k, 0)
        wallLamp(m, { x, y: y + 3.7, z, dx: -o.dx * side, dz: -o.dz * side }, t.lamps)
      }
      if (!a !== !b && r() < 0.42) this.corner(t, o, a ? 1 : -1, hw, r)
      if (!a && !b) continue
      const tops = [a, b].flatMap(q => (q ? [q.top - y - 0.3] : []))
      const high = Math.min(...tops)
      if (high < 4.8) continue
      const old = [a, b].some(q => q && q.b.type <= BUILDING.haveli)
      const trade = [a, b].some(q => q?.b.type === BUILDING.oldShop)
      const h = Math.min(high, 5 + spin * 2.6)
      const span = (a?.d ?? hw + 0.5) + (b?.d ?? hw + 0.5)
      if (a && b && roll < 0.5) {
        // A tangle that crosses the lane.
        for (let c = 0; c < 2 + spin * 3; c++)
          wire(
            m,
            point(0, h - r() * 0.6, (r() - 0.5) * 1.5),
            point(1, h - r() * 0.8, (r() - 0.5) * 5),
            0.15 + r() * 0.5,
            undefined,
            0.012,
            3
          )
      }
      if (!old || span > 17) continue
      const festive = mood < 0.72 || mood > 0.86
      if (!a || !b) {
        // Where a side is open, a bamboo pole stands in for the wall.
        if (!festive || roll < 0.45) continue
        const p = point(a ? 1 : 0, 0)
        // The pole keeps a car door's width off every road.
        if (this.built.at(p[0], p[2]) || this.gap(p[0], p[2]) < 1 || onLandmark(p[0], p[2]))
          continue
        const g = ground.at(p[0], p[2])
        m.bar([p[0], g - 0.3, p[2]], [p[0], y + h + 0.25, p[2]], 0.045, [196, 166, 112], L.WOOD)
        t.solid.box(p[0], g, p[2], 0.08, 3, 0.08, 1, 0)
      }
      if (mood < 0.4 && roll > 0.2) pennants(m, point(0, h), point(1, h + (spin - 0.5) * 0.5), r)
      else if (mood < 0.72 && roll > 0.25) {
        lights(m, point(0, h), point(1, h), span * 0.05, spin < 0.4)
        if (a && b && spin < 0.5)
          lights(m, point(0, h, 3), point(1, h - 0.3, 0.6), span * 0.06, spin < 0.2)
      } else if (mood > 0.86 && roll > 0.5)
        toran(m, point(0, 4.9), point(1, 4.9), Math.round(span / 1.3), 0.13)
      else if (a && b && trade && span < 9.5 && roll > 0.55) {
        const c = Math.min(high, 4.9 + spin)
        awningCloth(
          m,
          point(0, c, -1.7),
          point(0, c, 1.7),
          point(1, c + 0.3, 1.7),
          point(1, c + 0.3, -1.7),
          r
        )
      }
      if (trade && roll > 0.7) glow(t.lamps, ...point(spin < 0.5 ? 0 : 1, 3))
    }
  }

  /** Transformers on twin steel poles, and printed cloth banners strung from side to side. */
  private poles(t: Dressing, e: number, o: { x: number; z: number; dx: number; dz: number }) {
    const { w, ground } = this
    if (w.edgeClass[e] > ROAD.street) return
    const hw = w.edgeWidth[e] / 2
    const r = random(e * 41 + 3)
    for (let s = 9 + r() * 14; s < w.edgeLen[e] - 5; s += 24 + r() * 22) {
      const roll = r()
      const side = r() < 0.5 ? -1 : 1
      w.along(e, s, o)
      if (!t.within(o.x, o.z) || onLandmark(o.x, o.z)) continue
      if (roll < 0.34) {
        // A transformer needs open ground a full step clear of every road, so tight lanes go without.
        const d = hw + 1.3
        const x = o.x - o.dz * d * side
        const z = o.z + o.dx * d * side
        // Shops and homes keep their yards clear.
        if (onLandmark(x, z)) continue
        const p: Spot = { x, y: ground.at(x, z), z, dx: -o.dx * side, dz: -o.dz * side }
        if ([-1, 0, 1].some(u => this.built.at(...at(p, u, 0)) || this.gap(...at(p, u, 0)) < 1.1))
          continue
        transformer(t.m, p, t.solid)
      } else if (roll < 0.7) {
        const [a, b] = [this.wall(o, -1, hw), this.wall(o, 1, hw)]
        const y = ground.at(o.x, o.z)
        if (!a || !b || a.d + b.d > 19 || Math.min(a.top, b.top) - y < 6) continue
        const p = (d: number): Point => [o.x - o.dz * d, o.z + o.dx * d]
        banner(t.m, p(b.d), p(-a.d), y + 5.3 + r() * 0.7, Math.floor(r() * 24) + 48)
      }
    }
  }

  /** Steel poles along the streets of the old city, with the black tangle of power, phone, and cable lines they carry. */
  private cables(t: Dressing, e: number, o: { x: number; z: number; dx: number; dz: number }) {
    const { w, ground } = this
    if (w.edgeClass[e] > ROAD.service) return
    const { m } = t
    const hw = w.edgeWidth[e] / 2
    const r = random(e * 67 + 5)
    const side = r() < 0.5 ? -1 : 1
    let last: [number, number, number] | null = null
    for (let s = 3 + r() * 8; s < w.edgeLen[e] - 2; s += 19 + r() * 9) {
      w.along(e, s, o)
      const near = this.wall(o, side, hw)
      // A pole stands against the wall, or at the edge of the tarmac where the side is open.
      const d = (near ? Math.max(hw + 0.1, near.d - 0.05) : hw + 0.5) * side
      const x = o.x - o.dz * d
      const z = o.z + o.dx * d
      if (!t.within(o.x, o.z) || onLandmark(x, z) || this.built.at(x, z)) {
        last = null
        continue
      }
      const y = ground.at(x, z)
      // Where the wall stands on the tarmac's edge, the lines hang from a bracket on the wall instead of a pole.
      const clear = this.gap(x, z) > 0.2
      if (!clear && (!near || near.top - y < 5)) {
        last = null
        continue
      }
      const h = clear ? 7.2 + r() * 1.2 : Math.min(near ? near.top - y - 0.2 : 7, 6.8)
      const steel: Rgb = r() < 0.5 ? [52, 52, 54] : [88, 84, 78]
      if (clear) {
        m.bar([x, y - 0.3, z], [x, y + h, z], 0.075, steel)
        m.box(
          x - o.dz * side * 0.14,
          y + 2.7,
          z + o.dx * side * 0.14,
          0.17,
          0.44,
          0.09,
          o.dx,
          o.dz,
          L.PAINT,
          [126, 130, 132],
          1
        )
        t.solid.box(x, y, z, 0.09, 3, 0.09, 1, 0)
      }
      for (const k of [0.25, 0.9])
        m.bar(
          [x + o.dz * 0.7, y + h - k, z - o.dx * 0.7],
          [x - o.dz * 0.7, y + h - k, z + o.dx * 0.7],
          0.035,
          steel
        )
      const hang = (): [number, number, number] => {
        const across = (r() - 0.5) * 1.3
        return [x - o.dz * across, y + h - 0.2 - r() * 1.7, z + o.dx * across]
      }
      if (last && Math.hypot(last[0] - x, last[2] - z) < 40)
        for (let i = 5 + Math.floor(r() * 4); i >= 0; i--) {
          const from = hang()
          wire(
            m,
            [last[0] + (from[0] - x), last[1] - (y + h - from[1]) * r(), last[2] + (from[2] - z)],
            from,
            0.2 + r() * r() * 1.5,
            CABLE,
            i ? 0.012 : 0.022,
            3
          )
        }
      // Lines drop from the pole to the houses on both sides.
      for (const k of [-1, 1] as const) {
        const q = this.wall(o, k, hw)
        if (!q || q.top - y < 4) continue
        for (let i = 0; i < 2; i++) {
          const shift = (r() - 0.5) * 8
          const reach = q.d * k
          wire(
            m,
            hang(),
            [
              o.x - o.dz * reach + o.dx * shift,
              y + Math.min(q.top - y - 0.3, 3.6 + r() * 3),
              o.z + o.dx * reach + o.dz * shift
            ],
            0.15 + r() * 0.5,
            CABLE,
            0.012,
            3
          )
        }
      }
      last = [x, y + h, z]
    }
  }

  /** Fills a gap between houses with a tea stall, a shrine, or a potted corner. */
  private corner(
    t: Dressing,
    o: { x: number; z: number; dx: number; dz: number },
    side: number,
    hw: number,
    r: () => number
  ) {
    const d = hw + 1.75
    const x = o.x - o.dz * d * side
    const z = o.z + o.dx * d * side
    // Props face the road: their outward normal points back at it.
    const s: Spot = { x, y: this.ground.at(x, z), z, dx: -o.dx * side, dz: -o.dz * side }
    if (!t.within(x, z) || this.taken(x, z)) return
    for (const [u, v] of [
      [-1.5, 0],
      [1.5, 0],
      [0, -1.2],
      [0, 1.3]
    ]) {
      const [qx, qz] = at(s, u, v)
      if (this.built.at(qx, qz) || this.gap(qx, qz) < 0.2 || onLandmark(qx, qz)) return
    }
    const cover = this.w.coverAt(x, z)
    if (cover !== COVER.urban && cover !== COVER.suburb && cover !== COVER.paved) return
    const roll = r()
    if (roll < 0.26) {
      teaStall(t.m, s, r, t.solid)
      glow(t.lamps, x, s.y + 2.1, z)
    } else if (roll < 0.36) shrine(t.m, s, t.solid)
    else if (roll < 0.62) {
      cart(t.m, s, r)
      t.solid.box(x, s.y, z, 0.98, 1, 0.55, s.dx, s.dz)
    } else if (roll < 0.74) charpai(t.m, s, r, t.solid)
    else {
      // Stock unloaded for a shop near by.
      wares(t.m, s, 1.1, 0.9, Math.floor(r() * 5), r)
      const [qx, qz] = at(s, 0, 0.32)
      t.solid.box(qx, s.y, qz, 1.1, 0.6, 0.32, s.dx, s.dz)
      if (r() < 0.5) seats(t.m, { ...s, x: s.x + s.dx * 2.2, z: s.z + s.dz * 2.2 }, 0.8, r, t.solid)
    }
  }

  /** Speed breakers near the ends of side streets, high enough to feel at any speed. */
  private bumps(t: Dressing, e: number, o: { x: number; z: number; dx: number; dz: number }) {
    const { w, ground } = this
    if (w.edgeLen[e] < 60 || hash(e, 81) > 0.35) return
    w.along(e, 14, o)
    if (!t.within(o.x, o.z)) return
    const hw = w.edgeWidth[e] / 2 - 0.15
    const [v0, v1] = bandV(BAND.zebra)
    const p = (u: number, v: number, h: number): [number, number, number] => {
      const x = o.x - o.dz * u + o.dx * v
      const z = o.z + o.dx * u + o.dz * v
      return [x, ground.at(x, z) + h, z]
    }
    for (let k = -1; k < 1; k++) {
      const [a, b] = k < 0 ? [0.015, 0.12] : [0.12, 0.015]
      const slab = [
        p(-hw, k * 0.42, a),
        p(hw, k * 0.42, a),
        p(hw, (k + 1) * 0.42, b),
        p(-hw, (k + 1) * 0.42, b)
      ] as const
      t.solid.quad(...slab)
      t.m.quad(
        slab,
        [
          [0, v0],
          [hw * 1.2, v0],
          [hw * 1.2, v1],
          [0, v1]
        ],
        L.BANDS,
        [250, 236, 200]
      )
    }
  }

  /** Kerbs, medians, bus stops, direction boards, milestones, and hoardings along the wider roads. */
  private avenue(t: Dressing, e: number, o: { x: number; z: number; dx: number; dz: number }) {
    const { w, ground } = this
    const { m, solid } = t
    const cls = w.edgeClass[e]
    const hw = w.edgeWidth[e] / 2
    const len = w.edgeLen[e]
    const one = !!(w.edgeFlags[e] & 1)
    const r = random(e * 97 + 5)
    const step = 4
    const q = { x: 0, z: 0, dx: 0, dz: 0 }
    const paint = bandV(hash(e >> 3, 83) < 0.75 ? BAND.kerb : BAND.zebra)
    for (let s = 0; s + step <= len; s += step) {
      w.along(e, s, o)
      if (!t.within(o.x, o.z)) continue
      w.along(e, s + step, q)
      const cover = w.coverAt(o.x, o.z)
      const town = cover === COVER.urban || cover === COVER.suburb || cover === COVER.paved
      for (const side of [-1, 1]) {
        const median = one && side > 0
        if (!town && !median) continue
        const d = hw + (median ? 0.25 : 0.12)
        const a: Point = [o.x - o.dz * d * side, o.z + o.dx * d * side]
        const b: Point = [q.x - q.dz * d * side, q.z + q.dx * d * side]
        // Kerbs open where another road joins.
        if (this.gap(a[0], a[1]) < d - hw - 0.08 || this.gap(b[0], b[1]) < d - hw - 0.08) continue
        if (onLandmark(a[0], a[1]) || this.taken(a[0], a[1])) continue
        const h = median ? 0.24 : 0.13
        const ya = ground.at(...a)
        const yb = ground.at(...b)
        const wide = median ? 0.22 : 0.16
        const out = (p: Point, f: typeof o): Point => [
          p[0] - f.dz * wide * side,
          p[1] + f.dx * wide * side
        ]
        const c = out(a, o)
        const g = out(b, q)
        const face: [number, number, number][] = [
          [a[0], ya - 0.1, a[1]],
          [b[0], yb - 0.1, b[1]],
          [b[0], yb + h, b[1]],
          [a[0], ya + h, a[1]]
        ]
        const top: [number, number, number][] = [
          face[3],
          face[2],
          [g[0], yb + h, g[1]],
          [c[0], ya + h, c[1]]
        ]
        const uv: [number, number][] = [
          [0, paint[0]],
          [2, paint[0]],
          [2, paint[1]],
          [0, paint[1]]
        ]
        // Faces turn towards the road on either side.
        const turn = <T>(p: T[]) => (side < 0 ? p : [p[1], p[0], p[3], p[2]])
        m.quad(turn(face), turn(uv), L.BANDS, WHITE)
        m.quad(turn(top), turn(uv), L.BANDS, WHITE)
        if (median) this.median(t, a, b, o, side, s, len, h, ya, yb)
      }
    }
    this.plots(t, e, o)
    this.mains(t, e, o)
    if (cls === ROAD.tertiary) this.bumps(t, e, o)
    // Things that stand beside the road, spaced far apart.
    for (let s = 24 + r() * 30; s < len - 14; s += 46 + r() * 40) {
      const roll = r()
      const side = one ? -1 : r() < 0.5 ? -1 : 1
      w.along(e, s, o)
      if (!t.within(o.x, o.z) || onLandmark(o.x, o.z)) continue
      const cover = w.coverAt(o.x, o.z)
      const town = cover === COVER.urban || cover === COVER.suburb || cover === COVER.paved
      const spot = (d: number): Spot => {
        const x = o.x - o.dz * d * side
        const z = o.z + o.dx * d * side
        return { x, y: ground.at(x, z), z, dx: -o.dx * side, dz: -o.dz * side }
      }
      const free = (p: Spot, half: number, deep: number) => {
        for (const u of [-half, 0, half])
          for (const v of [-deep, deep]) {
            const [x, z] = at(p, u, v)
            if (this.built.at(x, z) || this.gap(x, z) < 0.3 || onLandmark(x, z) || this.taken(x, z))
              return false
          }
        return true
      }
      if (cls <= ROAD.secondary && roll < 0.26) this.board(t, o, side, hw)
      else if (!town && cls <= ROAD.secondary && roll < 0.62)
        this.milestone(m, spot(hw + 1.5), solid, r)
      else if (town && roll < 0.55) {
        const p = spot(hw + 2.6)
        if (free(p, 2.3, 0.9)) {
          shelter(m, p, r, solid)
          glow(t.lamps, p.x, p.y + 2.4, p.z)
        }
      } else if (roll < 0.86) {
        const p = spot(hw + 4.2)
        if (free(p, 2.8, 0.9)) {
          // Turned a little towards oncoming traffic.
          const a = at(p, -2.6, -0.5)
          const b = at(p, 2.6, 0.5)
          hoarding(m, a, b, p.y - 0.2, 3.1, 3.7, Math.floor(r() * 4))
          for (const c of [a, b]) solid.box(c[0], p.y, c[1], 0.15, 3, 0.15, 1, 0)
        }
      }
    }
  }

  /**
   * The power line of a newer road: concrete poles between the footpath and the shops, three bare lines on top,
   * a sagging bundle of phone and cable lines below, drops to the buildings, and a transformer on every fifth pole.
   */
  private mains(t: Dressing, e: number, o: { x: number; z: number; dx: number; dz: number }) {
    const { w, ground } = this
    const { m, solid } = t
    // Lamp posts stand on the other side where the road has two.
    const side = w.edgeFlags[e] & 1 || hash(e, 1) >= 0.5 ? -1 : 1
    const d = w.edgeWidth[e] / 2 + 2.75
    const gap = 31
    const count = Math.floor((w.edgeLen[e] - 8) / gap)
    const wide = 0.85
    let last: Point | null = null
    let rise = 0
    for (let k = 0; k <= count; k++) {
      w.along(e, 7 + k * gap, o)
      const cover = w.coverAt(o.x, o.z)
      const [nx, nz] = [-o.dz * side, o.dx * side]
      const [x, z] = [o.x + nx * d, o.z + nz * d]
      const p: Spot = { x, y: ground.at(x, z), z, dx: -o.dx * side, dz: -o.dz * side }
      const big = hash(e, k, 19) < 0.2
      const free = (big ? [-1.2, 0, 1.2] : [0]).every(u => {
        const [a, b] = at(p, u, 0)
        return (
          !this.built.at(a, b) && this.gap(a, b) > 1.2 && !onLandmark(a, b) && !this.taken(a, b)
        )
      })
      if (!free || cover === COVER.forest || cover === COVER.park || w.shoreAt(x, z) < 30) {
        last = null
        continue
      }
      const top = p.y + 7.6
      if (t.within(x, z)) {
        if (big) transformer(m, p, solid)
        else {
          m.box(x, p.y - 0.4, z, 0.13, 8.1, 0.1, o.dx, o.dz, L.CONCRETE, [186, 180, 168], 1 / 3)
          m.bar(
            [x - nx * wide, top - 0.2, z - nz * wide],
            [x + nx * wide, top - 0.2, z + nz * wide],
            0.045,
            STEEL
          )
          solid.box(x, p.y, z, 0.15, 5, 0.12, o.dx, o.dz)
        }
        const near = this.wall(o, side, d + 0.4)
        if (near && near.top - p.y > 3.4)
          for (let i = 0; i < 2; i++) {
            const shift = (hash(e, k, 23 + i) - 0.5) * 9
            wire(
              m,
              [x, p.y + 5.9, z],
              [
                o.x + nx * near.d + o.dx * shift,
                p.y + Math.min(near.top - p.y - 0.2, 4.6 + i),
                o.z + nz * near.d + o.dz * shift
              ],
              0.3 + i * 0.25,
              CABLE,
              0.012,
              3
            )
          }
        if (last) {
          for (const u of [-wide, 0, wide])
            wire(
              m,
              [last[0] + nx * u, rise, last[1] + nz * u],
              [x + nx * u, top, z + nz * u],
              0.55,
              CABLE,
              0.014,
              4
            )
          for (let i = 0; i < 3; i++)
            wire(
              m,
              [last[0], rise - 1.7 - i * 0.12, last[1]],
              [x, top - 1.7 - i * 0.12, z],
              0.5 + hash(e, k, 27 + i) * 1.1,
              CABLE,
              i ? 0.014 : 0.026,
              4
            )
        }
      }
      last = [x, z]
      rise = top
    }
  }

  /** Boundary walls around the empty plots beside a road, painted with adverts and pasted with bills. */
  private plots(
    t: Pick<Dressing, 'm' | 'within'> & { solid?: Solid; lamps?: number[] },
    e: number,
    o: { x: number; z: number; dx: number; dz: number }
  ) {
    const { w, ground } = this
    const { m, solid } = t
    const hw = w.edgeWidth[e] / 2
    const step = 6.5
    const q = { x: 0, z: 0, dx: 0, dz: 0 }
    for (const side of w.edgeFlags[e] & 1 ? [-1] : [-1, 1])
      for (let s = 6; s + step < w.edgeLen[e] - 4; s += step) {
        // Runs of about 40 m share an owner, a colour, and a gap or a wall.
        const run = hash(e, Math.floor(s / 39), side + 7)
        const use = hash(e, Math.floor(s / 39), side + 29)
        if (run > 0.96) continue
        w.along(e, s, o)
        if (!t.within(o.x, o.z)) continue
        const cover = w.coverAt(o.x, o.z)
        const park = cover === COVER.park && inCity(o.x, o.z) && w.shoreAt(o.x, o.z) > 45
        if (cover !== COVER.urban && cover !== COVER.suburb && cover !== COVER.paved && !park)
          continue
        w.along(e, s + step, q)
        const d = hw + 3.4
        const p = (f: typeof o, k: number): Point => [f.x - f.dz * k * side, f.z + f.dx * k * side]
        const a = p(o, d)
        const b = p(q, d)
        const half: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        let clear = ![a, half, b].some(
          ([x, z]) => onLandmark(x, z) || onYard(x, z) || atDoor(x, z) || this.taken(x, z)
        )
        for (const k of [d - 0.4, d + 2.5, d + 6]) {
          const u = p(o, k)
          const v = p(q, k)
          if (
            this.built.at(u[0], u[1]) ||
            this.built.at(v[0], v[1]) ||
            this.gap(u[0], u[1]) < 1.2 ||
            this.gap(v[0], v[1]) < 1.2
          )
            clear = false
        }
        if (!clear) continue
        const y = Math.min(ground.at(...a), ground.at(...b))
        const h = 1.7 + run
        const l = Math.hypot(b[0] - a[0], b[1] - a[1])
        const dx = (b[0] - a[0]) / l
        const dz = (b[1] - a[1]) / l
        // A tea stall takes every third stretch of its run. Walls close the rest.
        const nth = Math.round((s - 6) / step) % 6
        if (park) {
          railing(t, { x: a[0], y, z: a[1], dx, dz }, l, nth === 3)
          continue
        }
        const stall = use >= 0.64 && use < 0.76
        const party = use >= 0.94
        if (use >= 0.5 && (!(stall || party) || nth % 3 === 1)) {
          // Shops, a tea stall, saplings, or a builders' yard fill the plot instead of a wall.
          const place: Spot = {
            x: (a[0] + b[0]) / 2,
            y: Math.max(ground.at(...a), ground.at(...b)),
            z: (a[1] + b[1]) / 2,
            dx: dx * side,
            dz: dz * side
          }
          const r = random(e * 401 + Math.round(s) * 7 + side)
          if (use < 0.64) shopRow(t, place, l / 2, r, run)
          else if (stall) tapri(t, place, l / 2, r)
          else if (party) gateway(t, place, l / 2, r)
          else if (use < 0.85) nursery(t, place, l / 2, r)
          else yard(t, place, l / 2, r)
          for (let u = -4; u <= 4; u += 1)
            for (let v = -6; v <= 2; v += 1) this.filled.add(cell(...at(place, u, v)))
          continue
        }
        const brick = run < 0.14
        const c = brick ? ([225, 205, 190] as const) : pick(FENCE, (run * 13) % 1)
        const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        if (nth === 3) {
          gate(t, { x: mx, y, z: mz, dx: dx * side, dz: dz * side }, l / 2, h, c, run)
          continue
        }
        m.box(
          mx,
          y - 0.6,
          mz,
          l / 2,
          h + 0.6,
          0.11,
          dx,
          dz,
          brick ? L.BRICK : L.PLASTER_WORN,
          c,
          1 / 3
        )
        m.box(a[0], y - 0.6, a[1], 0.17, h + 0.75, 0.17, dx, dz, L.CONCRETE, [206, 200, 190], 1 / 3)
        if (!solid) continue
        solid.box(mx, y - 0.6, mz, l / 2, h + 0.6, 0.14, dx, dz)
        // The road side of the wall runs from b to a on the left of travel, and from a to b on the right.
        const face = (u: number): Point => [
          a[0] + dx * u + dz * 0.13 * side,
          a[1] + dz * u - dx * 0.13 * side
        ]
        const [u0, u1] = side > 0 ? [0.35, l - 0.35] : [l - 0.35, 0.35]
        const kind = hash(e, Math.floor(s), side + 11)
        if (kind < 0.42 && !brick)
          panel(
            m,
            face(u0),
            face(u1),
            y + 0.35,
            y + h - 0.12,
            cellUv(Math.floor(kind * 19) % 4, 2, 2),
            kind < 0.2 ? L.AD_A : L.AD_B
          )
        else if (kind > 0.8) bills(m, face(u0), face(u1), y + 0.6, random(e + s), 7)
      }
  }

  /** Railings, planters, and hedges between two carriageways. */
  private median(
    t: Dressing,
    a: Point,
    b: Point,
    o: { x: number; z: number; dx: number; dz: number },
    side: number,
    s: number,
    len: number,
    h: number,
    ya: number,
    yb: number
  ) {
    // The gap must hold a second carriageway on its far side, or this is only a one-way road.
    let wide = 0
    for (let d = 1; d < 9; d += 0.8)
      if (this.gap(a[0] - o.dz * d * side, a[1] + o.dx * d * side) < 0.1) {
        wide = d
        break
      }
    if (!wide || s < 6 || s > len - 10) return
    const { m, solid } = t
    const off = Math.min(0.5, wide / 2)
    const p: Point = [a[0] - o.dz * off * side, a[1] + o.dx * off * side]
    const q: Point = [b[0] - o.dz * off * side, b[1] + o.dx * off * side]
    const k = Math.round(s / 4)
    if (k % 2 === 0) {
      m.box(
        (p[0] + q[0]) / 2,
        (ya + yb) / 2 - 0.1,
        (p[1] + q[1]) / 2,
        1.2,
        0.95,
        Math.min(0.32, off),
        o.dx,
        o.dz,
        L.LUSH,
        pick(HEDGE, hash(k, 5)),
        1 / 2
      )
      solid.box((p[0] + q[0]) / 2, (ya + yb) / 2, (p[1] + q[1]) / 2, 1.2, 0.8, 0.25, o.dx, o.dz)
    }
    for (const y of [0.35, 0.75])
      wire(m, [p[0], ya + h + y, p[1]], [q[0], yb + h + y, q[1]], 0, [232, 180, 40], 0.028, 1)
    m.box(p[0], ya, p[1], 0.035, h + 0.85, 0.035, o.dx, o.dz, L.PAINT, [40, 42, 44], 1, false)
  }

  /** A green board on a cantilever post, with arrows worked out from where it stands. */
  private board(
    t: Dressing,
    o: { x: number; z: number; dx: number; dz: number },
    side: number,
    hw: number
  ) {
    const { m, solid } = t
    // Traffic keeps left, so drivers with the board on their left travel along the road when side is -1.
    const fx = -side * o.dx
    const fz = -side * o.dz
    const pick3: { cell: number; arrow: number; near: number }[] = []
    TOWNS.forEach(([x, z], cell) => {
      const dx = x - o.x
      const dz = z - o.z
      const d = Math.hypot(dx, dz)
      if (d < 350) return
      const ahead = (dx * fx + dz * fz) / d
      const right = (-dx * fz + dz * fx) / d
      if (ahead < -0.35) return
      const arrow = ahead > 0.72 ? 1 : right > 0 ? 2 : 0
      if (pick3.some(q => q.arrow === arrow)) {
        // Keep the nearer of two places that lie the same way.
        const i = pick3.findIndex(q => q.arrow === arrow)
        if (pick3[i].near < d) return
        pick3.splice(i, 1)
      }
      pick3.push({ cell, arrow, near: d })
    })
    if (!pick3.length) return
    pick3.sort((a, b) => ((a.arrow + 2) % 3) - ((b.arrow + 2) % 3))
    const d = hw + 1.7
    const x = o.x - o.dz * d * side
    const z = o.z + o.dx * d * side
    if (this.built.at(x, z) || this.gap(x, z) < 1.2) return
    const y = this.ground.at(x, z)
    m.tube(x, y - 0.3, z, 0.13, 0.1, 7.2, 7, L.PAINT, STEEL)
    solid.box(x, y, z, 0.16, 5, 0.16, 1, 0)
    // The face looks back at the driver: its outward normal is -f, so its a to b direction is (-fz, fx) turned.
    const s: Spot = { x: x - fx * 0.14, y, z: z - fz * 0.14, dx: fz, dz: -fx }
    const reach = Math.min(3.9, hw + 1)
    // From the driver's seat the road is on the right, which is the -u end of the board.
    const u0 = -0.3
    const h = 0.72
    const lo = 6.75 - pick3.length * h
    m.bar([x, y + 6.8, z], [...inward(s, -reach, y + 6.8)], 0.06, STEEL)
    m.bar([x, y + lo + 0.1, z], [...inward(s, -reach, y + lo + 0.1)], 0.045, STEEL)
    pick3.forEach((q, i) => {
      const y1 = y + 6.75 - i * h
      const a = at(s, -reach, 0.02)
      const b = at(s, u0 - 0.72, 0.02)
      const c = at(s, u0, 0.02)
      const left = q.arrow === 0
      // Left arrows sit at the driver's left, which is the +u end. Others sit at the right.
      if (left) {
        panel(m, a, b, y1 - h, y1, cellUv(q.cell, 2, 8), L.BOARD)
        panel(m, b, c, y1 - h, y1, ARROWS[q.arrow], L.BOARD)
      } else {
        const e = at(s, -reach + 0.72, 0.02)
        panel(m, a, e, y1 - h, y1, ARROWS[q.arrow], L.BOARD)
        panel(m, e, c, y1 - h, y1, cellUv(q.cell, 2, 8), L.BOARD)
      }
    })
    panel(m, at(s, u0, 0), at(s, -reach, 0), y + lo, y + 6.75, [0, 0, 1, 1], L.TIN, [150, 152, 150])
  }

  private milestone(m: MeshBuilder, s: Spot, solid: Solid, r: () => number) {
    if (this.built.at(s.x, s.z) || this.gap(s.x, s.z) < 0.4) return
    m.box(s.x, s.y - 0.2, s.z, 0.26, 0.95, 0.12, s.dx, s.dz, L.WHITE, [236, 232, 220], 1)
    m.box(s.x, s.y + 0.75, s.z, 0.2, 0.12, 0.12, s.dx, s.dz, L.WHITE, [232, 178, 36], 1)
    const u = 0.5 + Math.floor(r() * 4) / 8
    const uv = [u + 0.004, 0.004, u + 0.121, 0.121] as const
    for (const k of [-1, 1])
      panel(
        m,
        at(s, -0.25 * k, 0.125 * k),
        at(s, 0.25 * k, 0.125 * k),
        s.y + 0.1,
        s.y + 0.74,
        uv,
        L.BOARD
      )
    solid.box(s.x, s.y, s.z, 0.26, 0.8, 0.14, s.dx, s.dz)
  }

  /** Stepped ghats and river walls where the town meets a lake. Tiles with collision also get boats, washing, and lotus beds. */
  shore(t: Pick<Dressing, 'm' | 'within'> & { solid?: Solid }, ox: number, oz: number) {
    const { w, ground } = this
    const { solid } = t
    let wet = false
    for (let i = 0; i <= 8 && !wet; i++)
      for (let j = 0; j <= 8; j++) if (w.shoreAt(ox + i * 32, oz + j * 32) < 6) wet = true
    if (!wet) return
    const step = 8
    const e = 4
    const slope = (x: number, z: number): Point => {
      const gx = w.shoreAt(x + e, z) - w.shoreAt(x - e, z)
      const gz = w.shoreAt(x, z + e) - w.shoreAt(x, z - e)
      const l = Math.hypot(gx, gz) || 1
      return [gx / l, gz / l]
    }
    for (let i = 0; i < 32; i++)
      for (let j = 0; j < 32; j++) {
        const x = ox + i * step
        const z = oz + j * step
        const a = w.shoreAt(x, z)
        const b = w.shoreAt(x + step, z)
        const c = w.shoreAt(x + step, z + step)
        const d = w.shoreAt(x, z + step)
        if (Math.min(a, b, c, d) > 0 || Math.max(a, b, c, d) <= 0) continue
        const cut: Point[] = []
        const edge = (p: number, q: number, x0: number, z0: number, x1: number, z1: number) => {
          if (p > 0 !== q > 0)
            cut.push([x0 + ((x1 - x0) * p) / (p - q), z0 + ((z1 - z0) * p) / (p - q)])
        }
        edge(a, b, x, z, x + step, z)
        edge(b, c, x + step, z, x + step, z + step)
        edge(c, d, x + step, z + step, x, z + step)
        edge(d, a, x, z + step, x, z)
        if (cut.length !== 2) continue
        const mx = (cut[0][0] + cut[1][0]) / 2
        const mz = (cut[0][1] + cut[1][1]) / 2
        const level = w.waterLevel(mx, mz)
        if (level < -1e6 || onLandmark(mx, mz)) continue
        const n = slope(mx, mz)
        const r = random(i * 7919 + j * 104729 + Math.round(ox) * 31 + Math.round(oz))
        const far = w.nearestRoad(mx, mz, 14, q => w.edgeClass[q] <= ROAD.street)
        const cover = w.coverAt(mx + n[0] * 14, mz + n[1] * 14)
        const town =
          cover === COVER.urban ||
          cover === COVER.paved ||
          [8, 14, 20].some(k => this.built.at(mx + n[0] * k, mz + n[1] * k))
        const out = (p: Point, d2: number): Point => {
          const g = slope(p[0], p[1])
          return [p[0] + g[0] * d2, p[1] + g[1] * d2]
        }
        if (town && !far) {
          // Order the cut so that the outward side of a to b faces the lake.
          let [p, q] = cut
          if ((q[1] - p[1]) * n[0] - (q[0] - p[0]) * n[1] > 0) [p, q] = [q, p]
          // Runs of steps take turns with sheer stone walls, about 30 m each.
          // A house at the water stands on a sheer wall. Steps would run into its foot.
          const quay = [1.5, 3, 4.5].some(k => this.built.at(mx + n[0] * k, mz + n[1] * k))
          const wall = quay || hash(Math.round(mx / 30), Math.round(mz / 30), 5) < 0.38
          if (wall) {
            const [p0, q0, p1, q1] = [out(p, -0.6), out(q, -0.6), out(p, 4.6), out(q, 4.6)]
            const y = level + 1.2
            const u = step / 3
            t.m.wall(...p0, ...q0, level + 0.35, y, 0, u, 0, 0.3, L.STAINED, WET_STONE[2])
            t.m.wall(...p0, ...q0, level - 1.2, level + 0.35, 0, u, 0, 0.5, L.RUBBLE, WET_STONE[0])
            t.m.quad(
              [
                [q0[0], y, q0[1]],
                [p0[0], y, p0[1]],
                [p1[0], y, p1[1]],
                [q1[0], y, q1[1]]
              ],
              [
                [0, 0],
                [u, 0],
                [u, 1.7],
                [0, 1.7]
              ],
              L.PAVER,
              WET_STONE[3]
            )
            const l = Math.hypot(q0[0] - p0[0], q0[1] - p0[1]) || 1
            const [dx, dz] = [(q0[0] - p0[0]) / l, (q0[1] - p0[1]) / l]
            t.m.box(p0[0], level - 1, p0[1], 0.3, 2.5, 0.42, dx, dz, L.ASHLAR, WET_STONE[2])
            const [cx, cz] = [(p0[0] + q0[0]) / 2, (p0[1] + q0[1]) / 2]
            t.m.box(cx, y - 0.02, cz, l / 2, 0.16, 0.2, dx, dz, L.WHITE, WET_STONE[3], 1)
          }
          // From far away a flight is one slope.
          const flights = wall ? 0 : solid ? 6 : 1
          for (let k = 0; k < flights; k++) {
            const deep = solid ? 1.05 : 6.3
            const lo = -2 + k * deep
            const y = level - 0.55 + k * 0.33
            const rise = solid ? 0 : 1.65
            const [p0, q0, p1, q1] = [out(p, lo), out(q, lo), out(p, lo + deep), out(q, lo + deep)]
            // Moss darkens the steps that the lake covers for part of the year.
            const c = solid ? WET_STONE[Math.min(3, Math.floor(k / 1.4))] : WET_STONE[2]
            if (solid)
              t.m.wall(...p0, ...q0, y - 0.6, y, 0, step / 3, 0, 0.2, L.ASHLAR, shade(c, 0.86), 190)
            t.m.quad(
              [
                [q0[0], y, q0[1]],
                [p0[0], y, p0[1]],
                [p1[0], y + rise, p1[1]],
                [q1[0], y + rise, q1[1]]
              ],
              [
                [0, 0],
                [step / 3, 0],
                [step / 3, 0.35],
                [0, 0.35]
              ],
              L.PAVER,
              c
            )
          }
          const top = level + 1.12
          const [p0, q0, p1, q1] = [out(p, -2.2), out(q, -2.2), out(p, 4.3), out(q, 4.3)]
          solid?.quad(
            [q0[0], level - 0.6, q0[1]],
            [p0[0], level - 0.6, p0[1]],
            [p1[0], top, p1[1]],
            [q1[0], top, q1[1]]
          )
          if (!solid) continue
          const life = random(Math.round(mx) * 211 + Math.round(mz))
          const [ux, uz] = out([mx, mz], 3.4)
          if (life() < 0.2) {
            const c = pick(
              [
                [224, 120, 40],
                [208, 64, 50],
                [240, 226, 196]
              ] as Rgb[],
              life()
            )
            parasol(t.m, ux, level + 1.12, uz, 1.25, c)
            t.m.box(ux, level + 0.9, uz, 0.9, 0.42, 0.6, -n[1], n[0], L.WOOD, [172, 132, 92], 1)
            solid.box(ux, level + 0.9, uz, 0.9, 0.42, 0.6, -n[1], n[0])
          } else if (life() < 0.1)
            shrine(t.m, { x: ux, y: level + 1.15, z: uz, dx: n[1], dz: -n[0] }, solid)
          if (!wall && life() < 0.5)
            for (let i = 0; i < 7; i++) {
              const f = 0.08 + i * 0.13
              const at0: Point = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]
              const [x0, z0] = out(at0, 1.5 + life() * 0.2)
              diya(t.m, x0, level + 0.44, z0)
            }
          if (!wall && r() < 0.3) {
            // Washing spread on the warm stone to dry.
            for (let k = 0; k < 4; k++) {
              const f = 0.12 + k * 0.22
              const b0: Point = [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]
              const b1: Point = [
                p[0] + (q[0] - p[0]) * (f + 0.15),
                p[1] + (q[1] - p[1]) * (f + 0.15)
              ]
              const row = 3 + (k % 2)
              const y = level - 0.55 + row * 0.33 + 0.015
              const [c0, c1, c2, c3] = [
                out(b0, -1.95 + row * 1.05),
                out(b1, -1.95 + row * 1.05),
                out(b1, -1.05 + row * 1.05),
                out(b0, -1.05 + row * 1.05)
              ]
              t.m.quad(
                [
                  [c1[0], y, c1[1]],
                  [c0[0], y, c0[1]],
                  [c3[0], y, c3[1]],
                  [c2[0], y, c2[1]]
                ],
                [
                  [0, 0.26],
                  [0.24, 0.26],
                  [0.24, 0.49],
                  [0, 0.49]
                ],
                L.GOODS,
                pick([WHITE, [255, 210, 140], [180, 170, 255], [160, 230, 200]] as Rgb[], r())
              )
            }
          }
          if (r() < 0.4) {
            // Boats lie along the bank, tied to a painted post.
            const long = r() < 0.3
            const [bx, bz] = out([mx, mz], long ? -5.2 : -3.9)
            if (w.shoreAt(bx, bz) < -2.4 && !onLandmark(bx, bz)) {
              const turn = (r() - 0.5) * 0.5
              const dx = -n[1] * Math.cos(turn) - n[0] * Math.sin(turn)
              const dz = n[0] * Math.cos(turn) - n[1] * Math.sin(turn)
              boat(t.m, { x: bx, y: level, z: bz, dx, dz }, long, r, solid)
              const post = out([mx, mz], -2.3)
              t.m.tube(post[0], level - 2, post[1], 0.07, 0.07, 2.9, 6, L.PAINT, [214, 92, 48])
              wire(
                t.m,
                [post[0], level + 0.75, post[1]],
                [bx + dx * 1.6, level + 0.35, bz + dz * 1.6],
                0.2,
                [190, 176, 140],
                0.014,
                3
              )
            }
          }
        } else if (solid && r() < 0.16) {
          const [lx, lz] = out([mx, mz], -4.5)
          if (w.shoreAt(lx, lz) < -2) lotus(t.m, lx, level + 0.03, lz, 3.4, 26, r)
        } else if (solid && r() < 0.35) {
          const [bx, bz] = out([mx, mz], r() * 3 - 1)
          boulder(t.m, bx, ground.at(bx, bz), bz, 0.4 + r() * 0.7, r)
        }
      }
  }

  /** Dry-stone field walls, haystacks, wells, field shrines, and rock outcrops. */
  private country(t: Dressing, ox: number, oz: number) {
    const { w, ground } = this
    const { m, solid } = t
    const r = random(Math.round(ox) * 13 + Math.round(oz) * 7 + 3)
    // Boulders gather on the slopes and in noisy clusters.
    for (let i = 0; i < 150; i++) {
      const x = ox + r() * 256
      const z = oz + r() * 256
      const cover = w.coverAt(x, z)
      const wild = cover === COVER.rock || cover === COVER.scrub || cover === COVER.forest
      const lump = noise(x / 34, z / 34, 77)
      const size = 0.35 + r() ** 3 * 2.4
      if (!wild || lump < 0.52 || onLandmark(x, z)) continue
      const steep =
        Math.abs(ground.at(x + 3, z) - ground.at(x - 3, z)) +
        Math.abs(ground.at(x, z + 3) - ground.at(x, z - 3))
      if (steep < 0.5 && r() < 0.6) continue
      if (this.gap(x, z) < size + 1 || this.built.at(x, z)) continue
      const y = ground.at(x, z)
      boulder(m, x, y, z, size, r)
      if (size > 0.8) solid.box(x, y - 0.3, z, size * 0.6, size, size * 0.6, 1, 0)
    }
    // Field edges follow the same slanted grid as the crop colours in the ground.
    const det = 1.09
    const world = (u: number, v: number): Point => [(u - 0.3 * v) / det, (v + 0.3 * u) / det]
    const u0 = Math.floor((ox + oz * 0.3) / 58) - 1
    const v0 = Math.floor((oz - (ox + 256) * 0.3) / 44) - 1
    for (let i = u0; i < u0 + 8; i++)
      for (let j = v0; j < v0 + 10; j++) {
        const [cx, cz] = world((i + 0.5) * 58, (j + 0.5) * 44)
        const k = hash(i, j, 61)
        for (const across of [false, true]) {
          if (hash(i, j, across ? 62 : 63) > 0.62) continue
          const a = world(i * 58, j * 44)
          const b = across ? world((i + 1) * 58, j * 44) : world(i * 58, (j + 1) * 44)
          this.fieldWall(t, a, b, hash(i, j, 64))
        }
        if (
          !t.within(cx, cz) ||
          w.coverAt(cx, cz) !== COVER.farm ||
          this.gap(cx, cz) < 5 ||
          this.built.at(cx, cz) ||
          [-14, 0, 14].some(d => onLandmark(cx + d, cz))
        )
          continue
        const y = ground.at(cx, cz)
        if (k < 0.12) well(m, cx, y, cz, solid)
        else if (k < 0.22)
          for (let q = 0; q < 3; q++)
            haystack(
              m,
              cx + q * 3.4,
              ground.at(cx + q * 3.4, cz + (q % 2) * 2),
              cz + (q % 2) * 2,
              1.4 + hash(i, q) * 0.7,
              solid
            )
        else if (k < 0.27) shrine(m, { x: cx, y, z: cz, dx: 0.8, dz: 0.6 }, solid)
      }
  }

  /** One side of a field: rough stones, broken by gaps and roads. */
  private fieldWall(t: Dressing, a: Point, b: Point, seed: number) {
    const { w, ground } = this
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.round(len / 6)
    const dx = (b[0] - a[0]) / len
    const dz = (b[1] - a[1]) / len
    for (let i = 0; i < n; i++) {
      const p = (k: number): Point => [
        a[0] + ((b[0] - a[0]) * k) / n,
        a[1] + ((b[1] - a[1]) * k) / n
      ]
      const [mx, mz] = p(i + 0.5)
      if (!t.within(mx, mz) || w.coverAt(mx, mz) !== COVER.farm) continue
      if (
        hash(i, Math.floor(seed * 9999)) < 0.12 ||
        this.gap(mx, mz) < 3.4 ||
        this.built.at(mx, mz) ||
        onLandmark(mx, mz)
      )
        continue
      const p0 = p(i)
      const p1 = p(i + 1)
      const h = 0.72 + hash(i, 7) * 0.2
      const y0 = ground.at(...p0)
      const y1 = ground.at(...p1)
      const o = 0.24
      const side = (s: number, y: number, q: Point): [number, number, number] => [
        q[0] + dz * o * s,
        y,
        q[1] - dx * o * s
      ]
      const uv: [number, number][] = [
        [0, 0],
        [len / n / 2, 0],
        [len / n / 2, 0.4],
        [0, 0.4]
      ]
      const c: Rgb = [206, 194, 170]
      t.m.quad(
        [
          side(1, y0 - 0.3, p0),
          side(1, y1 - 0.3, p1),
          side(0.6, y1 + h, p1),
          side(0.6, y0 + h, p0)
        ].reverse(),
        uv,
        L.RUBBLE,
        c
      )
      t.m.quad(
        [
          side(-1, y0 - 0.3, p0),
          side(-1, y1 - 0.3, p1),
          side(-0.6, y1 + h, p1),
          side(-0.6, y0 + h, p0)
        ],
        uv,
        L.RUBBLE,
        c
      )
      t.m.quad(
        [
          side(0.6, y0 + h, p0),
          side(0.6, y1 + h, p1),
          side(-0.6, y1 + h, p1),
          side(-0.6, y0 + h, p0)
        ].reverse(),
        uv,
        L.RUBBLE,
        c
      )
      t.solid.box(
        mx,
        Math.min(y0, y1) - 0.2,
        mz,
        len / n / 2,
        h + Math.abs(y1 - y0) + 0.2,
        0.22,
        dx,
        dz
      )
    }
  }
}

const FENCE: Rgb[] = [
  [250, 244, 230],
  [236, 206, 160],
  [206, 220, 226],
  [240, 226, 190],
  [226, 176, 150],
  [214, 226, 200]
]
const HEDGE: Rgb[] = [
  [190, 215, 140],
  [170, 200, 130],
  [215, 205, 140]
]
const inward = (s: Spot, u: number, y: number): [number, number, number] => {
  const [x, z] = at(s, u, 0)
  return [x, y, z]
}
