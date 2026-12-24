import { BUILDING, type Building } from './data'
import { at3, type BuildContext, type Front, on, overhang, type Shape } from './front'
import { L } from './layers'
import { hex, type MeshBuilder, type Rgb, shade, WHITE } from './mesh'
import { CLOTH, planter, sheet, type Uv } from './props'
import { hash, pick } from './rand'

/** How the upper floors of an old house meet the street. */
export const OLD_STYLE = { windows: 0, gallery: 1, jharokha: 2, jetty: 3, arcade: 4 } as const

/** Picks one style a house, so its street sides match and neighbours differ. */
export function oldStyle(b: Building): number {
  if (b.look?.style) return OLD_STYLE[b.look.style]
  const r = hash(b.seed, 61)
  if (b.type === BUILDING.haveli) return r < 0.6 ? OLD_STYLE.jharokha : OLD_STYLE.arcade
  if (b.floors < 2) return OLD_STYLE.windows
  return r < 0.36
    ? OLD_STYLE.gallery
    : r < 0.56
      ? OLD_STYLE.jharokha
      : r < 0.7
        ? OLD_STYLE.jetty
        : r < 0.78
          ? OLD_STYLE.arcade
          : OLD_STYLE.windows
}

/** Railings and shutters: sea green, sky blue, black iron, white, and rust. */
const IRON = ['#2f7f78', '#4b8fb4', '#2c2e30', '#d9dcd8', '#7a4a34', '#3f7a52'].map(hex)

/** Texture corners for pieces too small to show a pattern. */
const SCRAP = [
  [0, 0],
  [0.1, 0],
  [0.1, 0.1],
  [0, 0.1]
] as const

/** A carved stone bracket: a curved underside that carries a ledge out from the wall. */
export function corbel(
  m: MeshBuilder,
  f: Front,
  t: number,
  y: number,
  out: number,
  h: number,
  w: number,
  c: Rgb
) {
  // Two faces underneath and one on each side; the ledge hides the rest.
  const line: [number, number][] = [
    [0, -h],
    [out * 0.5, -h * 0.42],
    [out * 0.92, 0]
  ]
  const p = (i: number, e: number) => at3(on(f, t + e * w, line[i][0]), y + line[i][1])
  const dark = shade(c, 0.86)
  for (let i = 0; i < 2; i++)
    m.quad([p(i, 1), p(i, -1), p(i + 1, -1), p(i + 1, 1)], SCRAP, L.WHITE, dark)
  for (const e of [1, -1]) {
    const q = [at3(on(f, t + e * w, 0), y), p(0, e), p(1, e), p(2, e)]
    m.quad(e > 0 ? q : [q[0], q[3], q[2], q[1]], SCRAP, L.WHITE, c)
  }
}

/** A sloping stone eave, thin at the lip. y is its height at the wall. */
export function chhajja(
  m: MeshBuilder,
  f: Front,
  t: number,
  half: number,
  y: number,
  out: number,
  c: Rgb,
  from = 0,
  layer: number = L.WHITE
) {
  const drop = (out - from) * 0.38
  const [l, r] = [t + half, t - half]
  const u = half / 1.5
  const up = [
    at3(on(f, l, out), y - drop),
    at3(on(f, r, out), y - drop),
    at3(on(f, r, from), y),
    at3(on(f, l, from), y)
  ]
  const uv = [
    [0, 0],
    [u, 0],
    [u, 0.3],
    [0, 0.3]
  ] as const
  m.quad(up, uv, layer, c)
  const low = up.map(([a, b, d]) => [a, b - 0.06, d] as [number, number, number])
  m.quad([low[1], low[0], low[3], low[2]], uv, layer, shade(c, 0.72))
  m.quad([low[0], low[1], up[1], up[0]], uv, L.WHITE, shade(c, 0.94))
}

/** A railing along the lip of a balcony and back to the wall. kind: 0 iron bars, 1 pierced stone, 2 plastered panel. */
export function railing(
  m: MeshBuilder,
  f: Front,
  t: number,
  half: number,
  y: number,
  out: number,
  kind: number,
  c: Rgb
) {
  const h = 0.9
  if (kind) {
    const [x, z] = on(f, t, out - 0.05)
    const layer = kind === 1 ? L.LATTICE : L.PLASTER
    m.box(x, y, z, half, h - 0.08, 0.05, f.dx, f.dz, layer, c, 1 / 1.6, false)
    m.box(x, y + h - 0.08, z, half + 0.03, 0.08, 0.09, f.dx, f.dz, L.WHITE, c, 1 / 3, true, true)
    for (const e of [-1, 1]) {
      const [u, v] = on(f, t + e * (half - 0.05), out / 2)
      m.box(u, y, v, 0.05, h, out / 2 - 0.05, f.dx, f.dz, layer, c, 1 / 1.6)
    }
    return
  }
  // Flat strips that face the street. Nobody stands behind them.
  const strip = (u0: number, v0: number, u1: number, v1: number, y0: number, y1: number) => {
    const [a, b] = [on(f, u0, v0), on(f, u1, v1)]
    m.quad([at3(b, y0), at3(a, y0), at3(a, y1), at3(b, y1)], SCRAP, L.PAINT, c)
  }
  const [l, r] = [t - half, t + half]
  for (const k of [0.1, h - 0.045]) {
    strip(l, out, r, out, y + k, y + k + 0.045)
    strip(l, 0, l, out, y + k, y + k + 0.045)
    strip(r, out, r, 0, y + k, y + k + 0.045)
  }
  const n = Math.max(2, Math.round((half * 2) / 0.21))
  for (let i = 0; i <= n; i++) {
    const u = l + ((r - l) * i) / n
    strip(u - 0.014, out, u + 0.014, out, y, y + h)
  }
}

/** Long balconies on stone brackets, one a floor, with a railing and a sloping eave or tin sheet above. */
export function galleries(c: BuildContext, s: Shape, f: Front, room: number) {
  const { m } = c
  const h = (k: number) => hash(s.b.seed, k)
  const out = Math.min(0.95, Math.max(0.5, room + 0.45))
  const kind = h(62) < 0.62 ? 0 : h(62) < 0.84 ? 1 : 2
  const iron = s.b.look?.iron ?? pick(IRON, h(63))
  const stone = shade(s.wall, 0.97)
  const posts = h(64) < 0.45
  const every = h(65) < 0.7
  for (let k = 1; k < s.floors; k++) {
    if (k > 1 && !every) break
    const y = s.y + k * s.fh + 0.02
    const half = f.len / 2 - 0.06
    const mid = f.len / 2
    const [x, z] = on(f, mid, out / 2)
    m.box(x, y - 0.12, z, half, 0.12, out / 2, f.dx, f.dz, L.WHITE, stone, 1 / 3, true, true)
    const n = Math.max(2, Math.round(f.len / 1.8))
    for (let i = 0; i < n; i++)
      corbel(m, f, 0.25 + ((f.len - 0.5) * i) / (n - 1), y - 0.12, out, 0.5, 0.07, stone)
    railing(m, f, mid, half - 0.03, y, out - 0.03, kind, kind ? s.wall : iron)
    if (k < 3) overhang(c.solid, f, mid, half, y - 0.12, 1.05, out)
    const top = y + s.fh - 0.35
    if (posts) {
      const q = Math.max(1, Math.round(f.len / 2.6))
      for (let i = 0; i <= q; i++) {
        const [u, v] = on(f, 0.12 + ((f.len - 0.24) * i) / q, out - 0.06)
        m.box(u, y, v, 0.05, top - y, 0.05, f.dx, f.dz, L.WHITE, kind ? s.wall : iron, 1, false)
      }
    }
    if (posts || s.r() < 0.6)
      chhajja(
        m,
        f,
        mid,
        half + 0.1,
        top + 0.3,
        out + 0.18,
        k % 2 && !posts ? [168, 176, 178] : stone,
        0,
        k % 2 && !posts ? L.TIN : L.WHITE
      )
    dressRail(m, s, f, y, out)
  }
}

/** What people leave on a balcony: pots, washing, and a quilt over the rail. */
function dressRail(m: MeshBuilder, s: Shape, f: Front, y: number, out: number) {
  for (let t = 0.7; t < f.len - 0.7; t += 1.3) {
    const roll = s.r()
    if (roll < 0.14) {
      const [x, z] = on(f, t, out - 0.24)
      planter(m, x, y, z, s.r)
    } else if (roll < 0.34) {
      const w = 0.5 + s.r() * 0.5
      const g = out + 0.02
      const uv: Uv = [0, 0, 0.5, 0.45]
      sheet(
        m,
        [
          at3(on(f, t + w, g), y + 0.92 - 0.55 - s.r() * 0.3),
          at3(on(f, t, g), y + 0.4),
          at3(on(f, t, g), y + 0.93),
          at3(on(f, t + w, g), y + 0.93)
        ],
        uv,
        s.r() < 0.5 ? L.BANDHANI : L.STRIPE,
        pick(CLOTH, s.r())
      )
    }
  }
}

/** Upper floors pushed out over the lane on a row of brackets. Returns the wall line they stand on. */
export function jetty(c: BuildContext, s: Shape, f: Front, layer: number, room: number): Front {
  const { m } = c
  const out = Math.min(0.7, Math.max(0.35, room + 0.3))
  const y = s.y + s.fh
  const stone = shade(s.wall, 0.95)
  overhang(c.solid, f, f.len / 2, f.len / 2, y, s.top - y, out)
  const [x, z] = on(f, f.len / 2, out / 2)
  m.box(
    x,
    y,
    z,
    f.len / 2 - 0.02,
    s.top - y,
    out / 2,
    f.dx,
    f.dz,
    L.PLASTER,
    s.wall,
    1 / 3,
    true,
    true
  )
  const g: Front = { ...f, a: on(f, 0, out + 0.01), d: on(f, f.len, out + 0.01) }
  m.wall(...g.a, ...g.d, y, s.top, 0, f.bays, 0, s.floors - 1, layer, s.wall)
  const n = Math.max(2, Math.round(f.len / 1.5))
  for (let i = 0; i < n; i++)
    corbel(m, f, 0.2 + ((f.len - 0.4) * i) / (n - 1), y, out, 0.55, 0.08, stone)
  return g
}

/** A small stone hood over every upper window. */
export function hoods(c: BuildContext, s: Shape, f: Front) {
  const w = f.len / f.bays
  const col = hash(s.b.seed, 66) < 0.4 ? shade(s.wall, 0.9) : WHITE
  for (let k = 1; k < s.floors; k++)
    for (let i = 0; i < f.bays; i++)
      chhajja(c.m, f, (i + 0.5) * w, w * 0.38, s.y + (k + 0.86) * s.fh, 0.42, col)
}

/** Cells of the CLOTHS layer with the size of each cloth in metres. */
const HANGING: readonly [Uv, number, number][] = [
  [[0.004, 0.504, 0.329, 0.996], 1.35, 2],
  [[0.337, 0.504, 0.663, 0.996], 1.35, 2],
  [[0.67, 0.504, 0.996, 0.996], 1.35, 2],
  [[0.004, 0.004, 0.496, 0.496], 1.9, 1.9],
  [[0.504, 0.004, 0.996, 0.496], 2, 1.6]
]
const DYE = ['#ffffff', '#f4b4a4', '#a9c4ea', '#f6d58a', '#b8e0c0', '#ffffff'].map(hex)

/** Patchworks and printed bedspreads that cloth sellers hang across the floor above their shop. */
export function tapestries(
  m: MeshBuilder,
  f: Front,
  from: number,
  to: number,
  y: number,
  out: number,
  r: () => number
) {
  m.bar(at3(on(f, from, out), y), at3(on(f, to, out), y), 0.018, [120, 122, 124])
  for (let t = from + 0.1; ; ) {
    const [uv, w, h] = pick(HANGING, r())
    if (t + w > to) return
    const k = 0.8 + r() * 0.2
    sheet(
      m,
      [
        at3(on(f, t + w * k, out + 0.05), y - h * k),
        at3(on(f, t, out + 0.05), y - h * k + (r() - 0.5) * 0.1),
        at3(on(f, t, out), y),
        at3(on(f, t + w * k, out), y)
      ],
      uv,
      L.CLOTHS,
      uv[1] < 0.5 && uv[0] < 0.5 ? pick(DYE, r()) : WHITE
    )
    t += w * k + 0.08 + r() * 0.5
  }
}

/** A sheet of corrugated tin propped over a shopfront. */
export function tinShade(
  m: MeshBuilder,
  f: Front,
  mid: number,
  half: number,
  y: number,
  out: number,
  r: () => number
) {
  // Two in five have rusted through, and a few were painted once.
  const rusty = r() < 0.42
  const c = rusty
    ? pick(['#e6e0da', '#c9bfb4', '#b7c6c8'].map(hex), r())
    : pick(['#b9c0c2', '#7fa6b8', '#8f979a'].map(hex), r())
  chhajja(m, f, mid, half, y, out, c, 0, rusty ? L.TIN_RUST : L.TIN)
  for (const e of [-1, 1]) {
    const t = mid + e * (half - 0.08)
    m.bar(at3(on(f, t, 0), y - 0.75), at3(on(f, t, out * 0.9), y - out * 0.36), 0.018, [92, 94, 96])
  }
}
