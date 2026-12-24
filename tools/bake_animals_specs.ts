/** How each source model becomes a game animal. Lengths are metres in the turned source model, before the final scale. */
import * as THREE from 'three'
import { EAR, HEAD, JAW, LEG, NECK, NECK2, TAIL, TRUNK } from '../src/animals/rig'
import type { Extra, Skinned } from './bake_animals'
import { type Bvh, empty, keep, readGlb, type Soup, transform } from './bake_animals_lib'

type P = [number, number, number]

export interface Paint {
  /** Multiplies the texture. */
  rgb: P
  /** Wet or polished parts such as eyes, noses, and hooves. */
  gloss?: number
  /** 1 takes the coat colours of each animal, 0 keeps the texture colour. */
  coat?: number
}

export interface Context {
  body: Skinned
  joints: Record<string, THREE.Vector3>
  /** Carries a point on the head of the source model to the baked pose. */
  onHead(p: P): THREE.Vector3
  size: number
  solid: Bvh
  sources: (string | null)[]
  scratch: string
}

export interface Spec {
  kind: string
  file: string
  forward: P
  up: P
  pitch?: number
  /** Height of the turned model, including anything keep() removes later. */
  height: number
  shift?: P
  keep?(x: number, y: number, z: number, material: number): boolean
  /** Bends the turned model before anything else, such as levelling raised wings. */
  shape?(p: THREE.Vector3): void
  /** Splits and rounds a coarse model. */
  round?: boolean
  /** Rounds of smoothing for noisy scans. */
  blur?: number
  triangles: number
  split?: { test(material: number): boolean; triangles: number }
  lods?: number[]
  /** Joints in the pose of the source model. */
  joints: Record<string, P>
  /** Joints in the pose to bake. Missing ones follow their parent. */
  stand: Record<string, P>
  scale: number
  /** Thickness of the flesh around a bone. */
  radius(bone: number): number
  soft?: number
  /** Thickens or thins the flesh around a bone. */
  fat?(bone: number): number
  /** Which way the animal's left points at a bone, for models that turn their head. */
  left?: Record<number, P>
  /** Pins vertices to one bone, such as horns to the head. */
  own?(x: number, y: number, z: number, material: number): number | undefined
  /** Paint from the source position and the baked position. */
  paint(from: number[], to: number[], material: number): Paint
  extras?(c: Context): Extra[]
  atlas?: number
  /** Width and height in pixels kept free in the lower right of the atlas. */
  reserve?: [number, number]
  sizes?: number[][]
  joinUv?: number
}

type Leg = [P, P, P, P, P]
/** Names the five joints of each leg. A single front or hind leg is mirrored to the other side. */
function legs(fl: Leg, hl: Leg, fr?: Leg, hr?: Leg) {
  const flip = (l: Leg) => l.map(([x, y, z]) => [-x, y, z] as P) as Leg
  const o: Record<string, P> = {}
  const all = { fl, fr: fr ?? flip(fl), hl, hr: hr ?? flip(hl) }
  for (const [k, l] of Object.entries(all))
    l.forEach((p, i) => {
      o[k + 'abcde'[i]] = p
    })
  return o
}

/** Radii for a four-legged animal from the half-thickness of its body. */
const flesh =
  (
    body: number,
    neck: number,
    head: number,
    upper: number,
    lower: number,
    tail = 0.05,
    ear = 0.06
  ) =>
  (k: number) => {
    if (k < 3) return body
    if (k < HEAD) return neck
    if (k === HEAD) return head
    if (k === JAW) return head * 0.55
    if (k < TAIL) return ear
    if (k < LEG[0]) return tail
    if (k >= TRUNK) return neck * 0.6
    const j = (k - LEG[0]) % 4
    return j === 0 ? upper : j === 1 ? (upper + lower) / 2 : lower
  }

const near = (p: number[], c: number[], r: number) =>
  THREE.MathUtils.smoothstep(r - Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), 0, r * 0.6)

const mix = (a: P, b: P, t: number): P => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t
]

type Shape = {
  at: THREE.Vector3[]
  radius: (t: number, a: number) => number
  sides: number
  color: (t: number) => P
  gloss?: number
  bones?: (t: number) => [number, number][]
  accessory?: number
  coat?: number
  closed?: boolean
  /** Rings along the path. Defaults to one for each point. */
  steps?: number
  swatch: number
}

/** Sweeps a round section along a path. */
function tube(o: Shape): Extra {
  const e: Extra = {
    ...empty(),
    color: [],
    bones: o.bones ? [] : undefined,
    accessory: o.accessory,
    coat: o.coat
  }
  const curve = new THREE.CatmullRomCurve3(o.at, o.closed)
  const rings = o.steps ?? (o.closed ? o.at.length : o.at.length - 1)
  const side = new THREE.Vector3()
  const d = new THREE.Vector3()
  const up = new THREE.Vector3()
  const q = new THREE.Vector3()
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    const on = o.closed ? t % 1 : t
    curve.getTangent(on, d)
    // Carry the last ring's direction along the path, so the skin never twists.
    if (!i) side.set(Math.abs(d.x) > 0.8 ? 0 : 1, 0, Math.abs(d.x) > 0.8 ? 1 : 0)
    up.crossVectors(d, side).normalize()
    side.crossVectors(up, d).normalize()
    const c = curve.getPoint(on)
    for (let k = 0; k <= o.sides; k++) {
      const a = (k / o.sides) * Math.PI * 2
      q.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
      e.nor.push(q.x, q.y, q.z)
      q.multiplyScalar(o.radius(t, a)).add(c)
      e.pos.push(q.x, q.y, q.z)
      e.uv.push(o.swatch, o.swatch)
      e.mat.push(-1)
      e.color.push(...o.color(t), o.gloss ?? 0)
      e.bones?.push(o.bones?.(t) ?? [])
      if (i < rings && k < o.sides) {
        const p = i * (o.sides + 1) + k
        const n = p + o.sides + 1
        e.index.push(p, p + 1, n, p + 1, n + 1, n)
      }
    }
  }
  return e
}

/** A ring of points on the skin where a plane cuts the body, seen from a centre. */
function hoop(
  solid: Bvh,
  centre: THREE.Vector3,
  normal: THREE.Vector3,
  count: number,
  gap: number,
  max: number
) {
  const n = normal.clone().normalize()
  const x = new THREE.Vector3(1, 0, 0).addScaledVector(n, -n.x).normalize()
  const y = new THREE.Vector3().crossVectors(n, x)
  const out: THREE.Vector3[] = []
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2
    const d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a))
    // Small hoops grip the outermost skin. Large ones take the first, which skips a loose mane.
    const t = solid.cast(centre, d, max, max < 0.2)
    out.push(centre.clone().addScaledVector(d, (t < 0 ? max * 0.5 : t) + gap))
  }
  return out
}

/** A flat strap around the body. */
function strap(o: {
  solid: Bvh
  centre: THREE.Vector3
  normal: THREE.Vector3
  width: number
  gap: number
  max: number
  color: (t: number) => P
  gloss?: number
  swatch: number
  accessory?: number
  count?: number
}): Extra {
  const e: Extra = { ...empty(), color: [], accessory: o.accessory, coat: 0 }
  const n = o.normal.clone().normalize()
  const count = o.count ?? 28
  const rows = [-0.5, -0.25, 0.25, 0.5].map(w =>
    hoop(
      o.solid,
      o.centre.clone().addScaledVector(n, w * o.width),
      n,
      count,
      o.gap * (Math.abs(w) === 0.5 ? 0.2 : 1),
      o.max
    )
  )
  rows.forEach((r, j) => {
    for (let i = 0; i <= count; i++) {
      const p = r[i % count]
      const c = p
        .clone()
        .sub(o.centre)
        .addScaledVector(n, -p.clone().sub(o.centre).dot(n))
        .normalize()
        .addScaledVector(n, [-0.7, -0.1, 0.1, 0.7][j])
        .normalize()
      e.pos.push(p.x, p.y, p.z)
      e.nor.push(c.x, c.y, c.z)
      e.uv.push(o.swatch, o.swatch)
      e.mat.push(-1)
      e.color.push(...o.color(i / count), o.gloss ?? 0.2)
      if (j < 3 && i < count) {
        const a = j * (count + 1) + i
        e.index.push(a, a + 1, a + count + 1, a + 1, a + count + 2, a + count + 1)
      }
    }
  })
  return e
}

/** A cloth laid over the back that hangs straight down from the widest part of the body. */
function drape(o: {
  solid: Bvh
  /** Cloth ends along the body. */
  z: [number, number]
  /** Height of the lower hem at each end and the middle. */
  hem: (t: number) => number
  gap: number
  top: number
  half: number
  columns: number
  /** Atlas rectangle: left, top, right, bottom in 0 to 1. */
  uv: [number, number, number, number]
  gloss?: number
  /** Shows only on animals that wear tack. */
  accessory?: number
  /** Multiplies the texture. */
  tint?: P
  /** Hips, middle, and shoulders. The cloth follows the back and never the legs. */
  spine: [number, number, number]
}): Extra {
  const e: Extra = { ...empty(), color: [], coat: 0, bones: [], accessory: o.accessory }
  const over = 9
  const down = 7
  const rows = over + down
  const ray = new THREE.Vector3(0, -1, 0)
  const height = (x: number, z: number) => {
    // A ray can slip through a seam between triangles, so take the best of three.
    let y = -1
    for (const d of [-0.004, 0, 0.004]) {
      const t = o.solid.cast(new THREE.Vector3(x + d, o.top, z + d * 0.7), ray, 9)
      if (t >= 0) y = Math.max(y, o.top - t)
    }
    return y
  }
  const across = o.columns + 1
  const grid: THREE.Vector3[][] = []
  for (const side of [1, -1]) {
    const wide: number[] = []
    for (let c = 0; c < across; c++) {
      const z = o.z[0] + ((o.z[1] - o.z[0]) * c) / o.columns
      let w = 0
      const ridge = Math.max(height(0.001, z), height(0.02, z), height(-0.02, z))
      while (w < o.half && height((w + 0.01) * side, z) > ridge * 0.6) w += 0.01
      wide.push(w)
    }
    for (let k = 0; k < 3; k++)
      for (let c = 1; c < across - 1; c++)
        wide[c] = Math.max(wide[c], (wide[c - 1] + wide[c + 1]) / 2)
    for (let k = 0; k < 2; k++)
      for (let c = 1; c < across - 1; c++) wide[c] = (wide[c - 1] + wide[c] * 2 + wide[c + 1]) / 4
    const sheet: THREE.Vector3[] = []
    for (let r = 0; r <= rows; r++)
      for (let c = 0; c < across; c++) {
        const t = c / o.columns
        const z = o.z[0] + (o.z[1] - o.z[0]) * t
        const w = wide[c]
        if (r <= over) {
          let x = w * Math.sin(((r / over) * Math.PI) / 2)
          // Widening can carry an edge past the ribs, so step back until there is a back to lie on.
          while (x > 0.02 && height(x * side * 0.985, z) < o.hem(t) + 0.05) x -= 0.01
          sheet.push(
            new THREE.Vector3(
              (x + (r === over ? o.gap : (o.gap * r) / over)) * side,
              Math.max(height(x * side * 0.985, z), 0) + o.gap,
              z
            )
          )
        } else {
          if (r === over + 1 && !c)
            // Pull the shoulder line of the cloth tight, over any dip in the ribs.
            for (let k = 1; k < across - 1; k++) {
              const [a, b, n] = [k - 1, k, k + 1].map(i => sheet[over * across + i])
              b.y = Math.max(b.y, (a.y + n.y) / 2)
            }
          const y0 = sheet[over * across + c].y
          const f = (r - over) / down
          // Folds grow towards the hem.
          const fold = Math.sin(t * Math.PI * 9 + side) * 0.012 * f * (o.half / 0.5)
          sheet.push(
            new THREE.Vector3(
              (w + o.gap * 1.2 + fold + f * 0.015) * side,
              y0 + (o.hem(t) - y0) * f,
              z
            )
          )
        }
      }
    grid.push(sheet)
  }
  grid.forEach((sheet, s) => {
    const base = e.mat.length
    // Length down the cloth sets the texture, so patterns do not stretch.
    const run = new Float64Array(sheet.length)
    for (let r = 1; r <= rows; r++)
      for (let c = 0; c < across; c++)
        run[r * across + c] =
          run[(r - 1) * across + c] + sheet[r * across + c].distanceTo(sheet[(r - 1) * across + c])
    const g = new THREE.BufferGeometry()
    const index: number[] = []
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < o.columns; c++) {
        const a = r * across + c
        if (s) index.push(a, a + across, a + 1, a + 1, a + across, a + across + 1)
        else index.push(a, a + 1, a + across, a + 1, a + across + 1, a + across)
      }
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        sheet.flatMap(p => p.toArray()),
        3
      )
    )
    g.setIndex(index)
    g.computeVertexNormals()
    const nor = g.attributes.normal
    sheet.forEach((p, i) => {
      const c = i % across
      const r = Math.floor(i / across)
      e.pos.push(p.x, p.y, p.z)
      const flip = nor.getX(i) * (s ? -1 : 1) < -0.3 ? -1 : 1
      if (r === 0) e.nor.push(0, 1, 0)
      else e.nor.push(nor.getX(i) * flip, nor.getY(i) * flip, nor.getZ(i) * flip)
      const w = run[i] / run[rows * across + c]
      e.uv.push(o.uv[0] + ((o.uv[2] - o.uv[0]) * c) / o.columns, o.uv[1] + (o.uv[3] - o.uv[1]) * w)
      e.mat.push(-1)
      e.color.push(...(o.tint ?? [1, 1, 1]), o.gloss ?? 0.1)
      const k = THREE.MathUtils.clamp(
        p.z < o.spine[1]
          ? (p.z - o.spine[0]) / (o.spine[1] - o.spine[0])
          : 1 + (p.z - o.spine[1]) / (o.spine[2] - o.spine[1]),
        0,
        2
      )
      const f = Math.min(1, Math.floor(k))
      e.bones?.push([
        [f, 1 - (k - f)],
        [f + 1, k - f]
      ])
    })
    for (const i of index) e.index.push(i + base)
  })
  return e
}

/** A small polished ball, used for eyes and bells. */
function ball(
  at: THREE.Vector3,
  r: number,
  color: P,
  gloss: number,
  swatch: number,
  bones?: [number, number][],
  accessory = 0
): Extra {
  const g = new THREE.SphereGeometry(r, 10, 7)
  const e: Extra = { ...empty(), color: [], bones: bones ? [] : undefined, coat: 0, accessory }
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    e.pos.push(p.getX(i) + at.x, p.getY(i) + at.y, p.getZ(i) + at.z)
    e.nor.push(p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r)
    e.uv.push(swatch, swatch)
    e.mat.push(-1)
    e.color.push(...color, gloss)
    if (bones) e.bones?.push(bones)
  }
  e.index.push(...Array.from(g.index?.array ?? []))
  return e
}

/** Wet eyeballs set where a line from inside the skull leaves it. The line points out to the left. */
const eyes = (
  solid: Bvh,
  from: P,
  out: P,
  r: number,
  w: number,
  color: P = [0.2, 0.11, 0.06],
  sink = 0.55
) =>
  [1, -1].map(s => {
    const d = V(out[0] * s, out[1], out[2]).normalize()
    const o = V(from[0] * s, from[1], from[2])
    const t = solid.cast(o, d, 1)
    return ball(o.addScaledVector(d, t - r * sink), r, color, 1, w, ON_HEAD)
  })

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const swatch = (size: number) => 1 - 10 / size
const ON_HEAD: [number, number][] = [[HEAD, 1]]

/** Marigolds strung close together: orange and yellow by turns. */
const marigold = (t: number): P =>
  Math.floor(t * 36) % 6 < 3 ? [0.96, 0.42, 0.03] : [0.97, 0.7, 0.07]

export const SPECS: Spec[] = [
  {
    kind: 'cow',
    file: 'zebu',
    forward: [-0.738, 0.439, 0.513],
    up: [0.489, -0.176, 0.854],
    pitch: -25.5,
    height: 1.6,
    shift: [0, -0.092, 0],
    // The figurine stands on a grass slab.
    keep: (x, y, z) =>
      y > 0.045 ||
      (y > 0.012 &&
        (Math.hypot(Math.abs(x) - 0.12, z - 0.13) < 0.075 ||
          Math.hypot(Math.abs(x) - 0.12, z + 0.8) < 0.09)),
    blur: 3,
    triangles: 9000,
    joints: {
      pelvis: [0, 0.92, -0.72],
      spine: [0, 0.94, -0.35],
      chest: [0, 0.9, 0.08],
      neck: [0, 0.97, 0.38],
      neck2: [0, 1.09, 0.55],
      head: [-0.01, 1.2, 0.69],
      nose: [-0.13, 1.03, 0.98],
      jaw: [-0.03, 1.08, 0.72],
      chin: [-0.12, 0.97, 0.92],
      earL0: [0.1, 1.17, 0.68],
      earL1: [0.18, 0.93, 0.76],
      earR0: [-0.16, 1.19, 0.6],
      earR1: [-0.27, 0.96, 0.62],
      ...legs(
        [
          [0.14, 0.78, 0.24],
          [0.13, 0.55, 0.07],
          [0.12, 0.29, 0.1],
          [0.12, 0.09, 0.115],
          [0.12, 0.0, 0.15]
        ],
        [
          [0.13, 0.86, -0.72],
          [0.15, 0.58, -0.62],
          [0.13, 0.41, -0.92],
          [0.13, 0.09, -0.86],
          [0.13, 0.0, -0.81]
        ],
        [
          [-0.14, 0.78, 0.24],
          [-0.13, 0.55, 0.07],
          [-0.12, 0.29, 0.12],
          [-0.12, 0.09, 0.15],
          [-0.12, 0.0, 0.19]
        ],
        [
          [-0.13, 0.86, -0.7],
          [-0.15, 0.58, -0.6],
          [-0.12, 0.42, -0.89],
          [-0.12, 0.09, -0.83],
          [-0.12, 0.0, -0.77]
        ]
      )
    },
    stand: {
      pelvis: [0, 0.95, -0.72],
      spine: [0, 0.97, -0.35],
      chest: [0, 0.93, 0.08],
      neck: [0, 0.99, 0.38],
      neck2: [0, 1.07, 0.57],
      head: [0, 1.12, 0.74],
      nose: [0, 0.87, 1.0],
      ...legs(
        [
          [0.15, 0.81, 0.22],
          [0.145, 0.58, 0.09],
          [0.13, 0.32, 0.12],
          [0.125, 0.1, 0.125],
          [0.125, 0, 0.17]
        ],
        [
          [0.14, 0.89, -0.72],
          [0.16, 0.62, -0.6],
          [0.14, 0.43, -0.86],
          [0.135, 0.1, -0.83],
          [0.135, 0, -0.77]
        ]
      )
    },
    left: { [HEAD]: [0.95, -0.05, 0.3] },
    scale: 1.16,
    radius: flesh(0.32, 0.22, 0.13, 0.14, 0.05),
    own: (_x, y, z) => (y > 1.3 && z > 0.45 ? HEAD : undefined),
    paint: (a, b) => {
      if (a[1] > 1.318 && a[2] > 0.45)
        return {
          rgb: mix(
            [0.62, 0.55, 0.47],
            [0.3, 0.27, 0.25],
            THREE.MathUtils.smoothstep(a[1], 1.38, 1.5)
          ),
          gloss: 0.35,
          coat: 0.0
        }
      const hoof = 1 - THREE.MathUtils.smoothstep(b[1], 0.035, 0.055)
      const nose = near(b, [0, 0.88, 1.02], 0.09)
      return {
        rgb: mix(
          [1, 1, 1],
          [0.42, 0.36, 0.34],
          Math.max(
            hoof,
            nose,
            near([Math.abs(b[0]), b[1], b[2]], [0.105, 1.045, 0.82], 0.055) * 0.8
          )
        ),
        gloss: Math.max(hoof * 0.25, nose * 0.65),
        coat: 1 - Math.max(hoof, nose)
      }
    },
    extras: ({ joints: j, solid, size }) => {
      const w = swatch(size)
      const root = V(0, 1.03, -0.965)
      j.t0 = root
      j.t1 = V(0, 0.84, -1.03)
      j.t2 = V(0, 0.64, -1.045)
      j.t3 = V(0, 0.45, -1.045)
      j.t4 = V(0, 0.24, -1.04)
      const line = [
        V(0, 1.06, -0.9),
        root,
        V(0, 0.94, -1.01),
        j.t1,
        V(0, 0.74, -1.04),
        j.t2,
        V(0, 0.54, -1.047),
        j.t3,
        V(0, 0.38, -1.05),
        V(0, 0.31, -1.045),
        j.t4
      ]
      const at = (t: number): [number, number][] => {
        const y = line[Math.round(t * (line.length - 1))].y
        const k = y > 0.98 ? 0 : y > 0.79 ? 0.5 : y > 0.6 ? 1.3 : y > 0.42 ? 2.2 : 3
        const f = Math.floor(k)
        if (y > 1.0) return [[0, 1]]
        return f >= 3
          ? [[TAIL + 3, 1]]
          : [
              [TAIL + f, 1 - (k - f)],
              [TAIL + f + 1, k - f]
            ]
      }
      const head = j.head.clone().lerp(j.nose, 0.62)
      const down = j.nose.clone().sub(j.head).normalize()
      return [
        tube({
          at: line,
          radius: (t, a) =>
            t < 0.72
              ? 0.034 - t * 0.026
              : (0.018 + 0.03 * Math.sin(((t - 0.72) / 0.28) * 2.7)) * (1 + 0.25 * Math.sin(a * 3)),
          sides: 8,
          color: t => (t < 0.7 ? [1, 1, 1] : [0.16, 0.13, 0.12]),
          coat: 1,
          bones: at,
          swatch: w
        }),
        ...eyes(solid, [0, 1.045, 0.8], [1, 0.05, 0.25], 0.021, w, [0.13, 0.08, 0.05], 0.5),
        // A rope halter, worn by some cows.
        tube({
          at: hoop(solid, head, down, 16, 0.006, 0.3),
          radius: () => 0.009,
          sides: 5,
          color: t => (Math.floor(t * 48) % 2 ? [0.62, 0.55, 0.45] : [0.4, 0.36, 0.34]),
          closed: true,
          accessory: 1,
          coat: 0,
          swatch: w
        }),
        tube({
          at: hoop(
            solid,
            j.head
              .clone()
              .lerp(j.nose, 0.1)
              .add(V(0, -0.02, 0)),
            V(0, 0.35, 1),
            20,
            0.007,
            0.4
          ),
          radius: () => 0.009,
          sides: 5,
          color: t => (Math.floor(t * 60) % 2 ? [0.62, 0.55, 0.45] : [0.4, 0.36, 0.34]),
          closed: true,
          accessory: 1,
          coat: 0,
          swatch: w
        })
      ]
    }
  },
  {
    kind: 'buffalo',
    file: 'cow',
    forward: [0, 0, 1],
    up: [0, 1, 0],
    height: 1.4,
    triangles: 6200,
    joints: {
      pelvis: [0, 1.05, -0.6],
      spine: [0, 1.02, -0.15],
      chest: [0, 0.98, 0.3],
      neck: [0, 1.08, 0.7],
      neck2: [0, 1.12, 0.92],
      head: [0, 1.2, 1.1],
      nose: [0, 0.98, 1.42],
      jaw: [0, 1.0, 1.12],
      chin: [0, 0.87, 1.36],
      earL0: [0.18, 1.26, 1.08],
      earL1: [0.48, 1.26, 1.05],
      earR0: [-0.18, 1.26, 1.08],
      earR1: [-0.48, 1.26, 1.05],
      t0: [0, 1.22, -0.72],
      t1: [0, 1.12, -0.88],
      t2: [0, 0.95, -1.06],
      t3: [0, 0.79, -1.25],
      t4: [0, 0.65, -1.45],
      ...legs(
        [
          [0.2, 0.88, 0.5],
          [0.22, 0.62, 0.4],
          [0.2, 0.34, 0.45],
          [0.2, 0.12, 0.46],
          [0.2, 0, 0.54]
        ],
        [
          [0.2, 1.0, -0.6],
          [0.25, 0.72, -0.45],
          [0.29, 0.47, -0.7],
          [0.33, 0.13, -0.67],
          [0.34, 0, -0.56]
        ]
      )
    },
    stand: {
      pelvis: [0, 0.96, -0.6],
      spine: [0, 0.93, -0.15],
      chest: [0, 0.89, 0.3],
      neck: [0, 0.98, 0.68],
      neck2: [0, 1.0, 0.9],
      head: [0, 1.06, 1.09],
      nose: [0, 0.81, 1.39],
      chin: [0, 0.778, 1.335],
      t0: [0, 1.13, -0.74],
      t1: [0, 0.98, -0.82],
      t2: [0, 0.74, -0.86],
      t3: [0, 0.5, -0.87],
      t4: [0, 0.27, -0.86],
      ...legs(
        [
          [0.21, 0.79, 0.5],
          [0.22, 0.55, 0.4],
          [0.21, 0.3, 0.44],
          [0.205, 0.1, 0.45],
          [0.205, 0, 0.53]
        ],
        [
          [0.2, 0.91, -0.6],
          [0.24, 0.63, -0.47],
          [0.24, 0.42, -0.72],
          [0.24, 0.11, -0.69],
          [0.24, 0, -0.59]
        ]
      )
    },
    scale: 1.1,
    radius: flesh(0.4, 0.27, 0.17, 0.17, 0.065, 0.05, 0.07),
    fat: k =>
      k < 3 ? 1.12 : k >= LEG[0] && k < TRUNK ? 1.18 : k === TAIL || k === TAIL + 1 ? 1.1 : 1,
    paint: (a, b) => {
      const hoof = 1 - THREE.MathUtils.smoothstep(b[1], 0.05, 0.075)
      const nose = near(b, [0, 0.83, 1.42], 0.13)
      const switchTip = a[2] < -1.28 ? 1 : 0
      return {
        rgb: mix([1, 1, 1], [0.2, 0.18, 0.18], Math.max(hoof, nose, switchTip * 0.8)),
        gloss: Math.max(hoof * 0.25, nose * 0.6),
        coat: nose > 0.5 ? 0.6 : 1
      }
    },
    extras: ({ body, joints: j, size, solid, onHead }) => {
      // Flatten the cow's own horns and grow swept-back ones in their place.
      for (let i = 0; i < body.mat.length; i++) {
        const [x, y, z] = body.pos.slice(i * 3, i * 3 + 3)
        if (Math.abs(x) > 0.15 && y > j.earL0.y + 0.035 && z > 0.98) {
          body.pos[i * 3] = Math.sign(x) * 0.15
          body.pos[i * 3 + 1] = j.earL0.y + 0.02
        }
      }
      const lid = onHead([0, 1.118, 1.245])
      const horns = [1, -1].map(s => {
        const o = V(s * 0.1, j.head.y + 0.1, j.head.z + 0.03)
        const p = [
          [0, 0, 0],
          [0.08, 0.0, -0.03],
          [0.16, -0.025, -0.1],
          [0.22, -0.035, -0.2],
          [0.245, -0.01, -0.31],
          [0.225, 0.05, -0.4],
          [0.175, 0.115, -0.44],
          [0.12, 0.16, -0.43]
        ]
        return tube({
          at: p.map(([x, y, z]) => V(o.x + s * x, o.y + y, o.z + z)),
          steps: 34,
          radius: (t, a) =>
            (0.048 * (1 - t) ** 0.7 + 0.004) *
            (1 + 0.3 * Math.cos(a) ** 2) *
            (1 + 0.05 * Math.sin(t * 110) * (1 - t)),
          sides: 10,
          color: t => mix([0.27, 0.255, 0.245], [0.17, 0.16, 0.16], t),
          gloss: 0.25,
          coat: 0,
          bones: () => ON_HEAD,
          swatch: swatch(size)
        })
      })
      return [
        ...horns,
        ...eyes(
          solid,
          [0, lid.y, lid.z],
          [1, 0.05, 0.3],
          0.021,
          swatch(size),
          [0.1, 0.07, 0.05],
          0.5
        )
      ]
    }
  },
  {
    kind: 'dog',
    file: 'dog',
    forward: [0, 0, -1],
    up: [0, 1, 0],
    height: 0.6,
    triangles: 5000,
    joints: {
      pelvis: [0, 0.38, -0.1],
      spine: [0, 0.375, 0.03],
      chest: [0, 0.36, 0.2],
      neck: [0, 0.4, 0.28],
      neck2: [0, 0.45, 0.32],
      head: [0, 0.51, 0.36],
      nose: [0, 0.485, 0.475],
      jaw: [0, 0.475, 0.37],
      chin: [0, 0.46, 0.45],
      earL0: [0.04, 0.54, 0.35],
      earL1: [0.063, 0.6, 0.35],
      earR0: [-0.04, 0.54, 0.35],
      earR1: [-0.063, 0.6, 0.35],
      t0: [0, 0.41, -0.145],
      t1: [0, 0.433, -0.226],
      t2: [0, 0.456, -0.307],
      t3: [0, 0.479, -0.388],
      t4: [0, 0.502, -0.475],
      ...legs(
        [
          [0.055, 0.36, 0.26],
          [0.06, 0.26, 0.235],
          [0.06, 0.14, 0.255],
          [0.062, 0.05, 0.262],
          [0.066, 0, 0.295]
        ],
        [
          [0.045, 0.36, -0.11],
          [0.055, 0.26, -0.08],
          [0.06, 0.155, -0.19],
          [0.062, 0.045, -0.195],
          [0.066, 0, -0.175]
        ]
      )
    },
    stand: {
      earL1: [0.068, 0.597, 0.352],
      earR1: [-0.068, 0.597, 0.352],
      t1: [0, 0.47, -0.198],
      t2: [0, 0.545, -0.212],
      t3: [0, 0.6, -0.16],
      t4: [0, 0.592, -0.08],
      ...legs(
        [
          [0.052, 0.36, 0.26],
          [0.055, 0.26, 0.225],
          [0.055, 0.14, 0.25],
          [0.056, 0.05, 0.257],
          [0.058, 0, 0.29]
        ],
        [
          [0.045, 0.36, -0.11],
          [0.053, 0.25, -0.07],
          [0.055, 0.15, -0.175],
          [0.056, 0.045, -0.175],
          [0.058, 0, -0.155]
        ]
      )
    },
    scale: 1.17,
    radius: flesh(0.085, 0.06, 0.055, 0.045, 0.02, 0.012, 0.03),
    fat: k =>
      k === EAR || k === EAR + 1
        ? 1.9
        : k === TAIL + 3
          ? 1.7
          : k >= TAIL && k < LEG[0]
            ? 2.4
            : k >= LEG[0] && (k - LEG[0]) % 4 > 1
              ? 1.2
              : 1.03,
    round: true,
    paint: (_a, b) => {
      const nose = near(b, [0, 0.494, 0.476], 0.022)
      // Dark lips, a smoky muzzle, and a dark rim around each eye.
      const lip = b[2] > 0.41 ? Math.max(0, 1 - Math.abs(b[1] - 0.472) / 0.007) : 0
      const muzzle = THREE.MathUtils.smoothstep(b[2], 0.42, 0.475) * 0.4
      const rim = near([Math.abs(b[0]), b[1], b[2]], [0.026, 0.519, 0.407], 0.021)
      const inner = Math.abs(b[0]) > 0.036 && b[1] > 0.54 && b[2] > 0.352 ? 0.35 : 0
      return {
        rgb: mix(
          [1, 1, 1],
          [0.1, 0.085, 0.08],
          Math.max(nose, lip * 0.75, muzzle, rim * 0.85, inner)
        ),
        gloss: nose * 0.7,
        coat: 1 - nose
      }
    },
    extras: ({ solid, size }) =>
      eyes(
        solid,
        [0.004, 0.517, 0.39],
        [0.8, 0.1, 0.62],
        0.0088,
        swatch(size),
        [0.17, 0.095, 0.05],
        0.72
      )
  },
  {
    kind: 'goat',
    file: 'goat',
    forward: [0, 0, 1],
    up: [0, 1, 0],
    height: 0.8,
    triangles: 5300,
    joints: {
      pelvis: [0, 0.47, -0.27],
      spine: [0, 0.46, -0.08],
      chest: [0, 0.45, 0.12],
      neck: [0, 0.5, 0.26],
      neck2: [0, 0.57, 0.34],
      head: [0, 0.66, 0.43],
      nose: [0, 0.565, 0.575],
      jaw: [0, 0.585, 0.45],
      chin: [0, 0.53, 0.55],
      earL0: [0.05, 0.695, 0.45],
      earL1: [0.128, 0.69, 0.47],
      earR0: [-0.05, 0.695, 0.45],
      earR1: [-0.128, 0.69, 0.47],
      t0: [0, 0.53, -0.42],
      t1: [0, 0.5, -0.46],
      t2: [0, 0.475, -0.5],
      t3: [0, 0.458, -0.54],
      t4: [0, 0.45, -0.58],
      ...legs(
        [
          [0.075, 0.4, 0.19],
          [0.08, 0.29, 0.11],
          [0.07, 0.17, 0.14],
          [0.065, 0.06, 0.15],
          [0.065, 0, 0.2]
        ],
        [
          [0.065, 0.45, -0.3],
          [0.08, 0.32, -0.24],
          [0.07, 0.205, -0.385],
          [0.065, 0.06, -0.37],
          [0.065, 0, -0.33]
        ]
      )
    },
    stand: {
      // Sirohi goats have long hanging ears and long legs.
      ...Object.fromEntries(
        Object.entries({
          pelvis: [0, 0.47, -0.27],
          spine: [0, 0.46, -0.08],
          chest: [0, 0.45, 0.12],
          neck: [0, 0.5, 0.26],
          neck2: [0, 0.58, 0.33],
          head: [0, 0.68, 0.41],
          nose: [0, 0.575, 0.545],
          chin: [0, 0.548, 0.526],
          earL0: [0.05, 0.712, 0.425],
          earL1: [0.095, 0.585, 0.455],
          earR0: [-0.05, 0.712, 0.425],
          earR1: [-0.095, 0.585, 0.455],
          t0: [0, 0.535, -0.415],
          t1: [0, 0.57, -0.445],
          t2: [0, 0.6, -0.46],
          t3: [0, 0.62, -0.455],
          t4: [0, 0.632, -0.44]
        } as Record<string, P>).map(([k, [x, y, z]]) => [k, [x, y + 0.04, z] as P])
      ),
      ...legs(
        [
          [0.075, 0.44, 0.19],
          [0.08, 0.325, 0.12],
          [0.068, 0.19, 0.145],
          [0.062, 0.065, 0.15],
          [0.062, 0, 0.2]
        ],
        [
          [0.065, 0.49, -0.3],
          [0.08, 0.35, -0.23],
          [0.068, 0.225, -0.37],
          [0.062, 0.065, -0.35],
          [0.062, 0, -0.31]
        ]
      )
    },
    scale: 1.12,
    radius: flesh(0.14, 0.085, 0.06, 0.06, 0.022, 0.03, 0.03),
    fat: k => (k >= LEG[0] && (k - LEG[0]) % 4 > 0 ? 0.85 : k === EAR || k === EAR + 1 ? 1.15 : 1),
    own: (_x, y, z) => (y > 0.725 && z > 0.3 ? HEAD : undefined),
    paint: (a, b) => {
      if (a[1] > 0.728 && a[2] > 0.3) return { rgb: [0.62, 0.55, 0.47], gloss: 0.3, coat: 0 }
      const hoof = 1 - THREE.MathUtils.smoothstep(b[1], 0.035, 0.055)
      const nose = near(b, [0, 0.615, 0.553], 0.025)
      return {
        rgb: mix([1, 1, 1], [0.4, 0.33, 0.32], Math.max(nose, hoof)),
        gloss: Math.max(nose * 0.6, hoof * 0.25),
        coat: 1 - Math.max(hoof, nose)
      }
    },
    extras: ({ solid, size, onHead }) => {
      const e = onHead([0, 0.653, 0.482])
      return eyes(
        solid,
        [0, e.y, e.z],
        [1, 0.05, 0.3],
        0.0098,
        swatch(size),
        [0.34, 0.22, 0.09],
        0.62
      )
    }
  },
  {
    kind: 'langur',
    file: 'lemur',
    forward: [-0.617, 0, 0.787],
    up: [0, 1, 0],
    height: 1,
    shift: [0.03, 0, 0],
    keep: (_x, y, z) => !(z > 0.225 && y > 0.262),
    triangles: 5200,
    joints: {
      pelvis: [0, 0.24, -0.12],
      spine: [0, 0.235, 0],
      chest: [0, 0.21, 0.13],
      neck: [0, 0.235, 0.2],
      neck2: [0.01, 0.275, 0.235],
      head: [0.015, 0.31, 0.26],
      nose: [0.08, 0.32, 0.3],
      t0: [0, 0.31, -0.19],
      t1: [0.02, 0.48, -0.22],
      t2: [0.05, 0.65, -0.245],
      t3: [0.08, 0.83, -0.27],
      t4: [0.11, 1, -0.3],
      ...legs(
        [
          [0.07, 0.2, 0.15],
          [0.08, 0.125, 0.145],
          [0.085, 0.032, 0.235],
          [0.088, 0.018, 0.265],
          [0.09, 0.008, 0.31]
        ],
        [
          [0.06, 0.24, -0.12],
          [0.11, 0.155, -0.045],
          [0.135, 0.09, -0.175],
          [0.135, 0.035, -0.128],
          [0.14, 0.015, -0.09]
        ],
        [
          [-0.07, 0.2, 0.16],
          [-0.065, 0.125, 0.17],
          [-0.035, 0.032, 0.245],
          [-0.03, 0.018, 0.275],
          [-0.03, 0.008, 0.31]
        ],
        [
          [-0.06, 0.24, -0.1],
          [-0.1, 0.135, 0],
          [-0.07, 0.03, -0.045],
          [-0.065, 0.014, 0.02],
          [-0.07, 0.004, 0.065]
        ]
      )
    },
    stand: {
      pelvis: [0, 0.37, -0.13],
      spine: [0, 0.375, -0.005],
      chest: [0, 0.35, 0.13],
      neck: [0, 0.385, 0.2],
      neck2: [0, 0.42, 0.225],
      head: [0, 0.455, 0.245],
      nose: [0, 0.445, 0.32],
      t0: [0, 0.435, -0.2],
      t1: [0, 0.565, -0.31],
      t2: [0, 0.735, -0.35],
      t3: [0, 0.895, -0.295],
      t4: [0, 0.985, -0.165],
      ...legs(
        [
          [0.055, 0.335, 0.145],
          [0.065, 0.195, 0.115],
          [0.062, 0.03, 0.14],
          [0.062, 0.014, 0.18],
          [0.062, 0, 0.225]
        ],
        [
          [0.05, 0.355, -0.13],
          [0.07, 0.195, -0.055],
          [0.065, 0.035, -0.15],
          [0.065, 0.014, -0.075],
          [0.065, 0, -0.025]
        ]
      )
    },
    scale: 1.42,
    radius: flesh(0.075, 0.055, 0.05, 0.045, 0.02, 0.03),
    fat: k =>
      k >= TAIL && k < LEG[0]
        ? 0.5
        : k < 3
          ? 0.86
          : k < HEAD
            ? 0.9
            : (k - LEG[0]) % 4 === 0
              ? 0.9
              : 0.72,
    soft: 14,
    // Fingers belong to the nearest hand, however close another limb is.
    own: (x, y, z) =>
      y < 0.05
        ? LEG[z > 0.1 ? (x > 0.03 ? 0 : 1) : x > 0 ? 2 : 3] +
          (z > 0.29 || (z < 0.1 && y < 0.02 && z > 0.03) ? 3 : 2)
        : undefined,
    paint: (_a, b) => {
      const dark = Math.max(
        1 - THREE.MathUtils.smoothstep(b[1], 0.03, 0.07),
        b[1] < 0.2 ? 0.25 * (1 - THREE.MathUtils.smoothstep(b[1], 0.05, 0.18)) : 0
      )
      return { rgb: mix([1, 1, 1], [0.13, 0.12, 0.13], dark), coat: 1 }
    },
    extras: ({ body, joints: j, sources, scratch }) => {
      const m = sources.length
      const { soup, textures } = readGlb(`${import.meta.dir}/../assets-src/animals/macaque.glb`)
      if (textures[0])
        require('node:fs').writeFileSync(`${scratch}/baked/macaque_0.img`, textures[0])
      sources.push('macaque_0.img')
      const turned = turn(soup)
      const s = keep(turned, (a, b, c) =>
        [a, b, c].every(i => {
          const [y, z] = [turned.pos[i * 3 + 1], turned.pos[i * 3 + 2]]
          return y > 0.452 + (0.27 - z) * 0.62
        })
      )
      const q = 0.62
      const yaw = 0.27
      transform(
        s,
        new THREE.Matrix4()
          .makeTranslation(j.head.x, j.head.y + 0.012, j.head.z - 0.005)
          .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.06, yaw, 0, 'YXZ')))
          .multiply(new THREE.Matrix4().makeScale(q, q, q))
          .multiply(new THREE.Matrix4().makeTranslation(0.005, -0.59, -0.17))
      )
      const light = thinHead(s)
      // Fur on the body borrows a clean patch of the monkey's painted fur.
      for (let i = 0; i < body.mat.length; i++) {
        const [x, y, z] = body.pos.slice(i * 3, i * 3 + 3)
        body.mat[i] = m
        body.uv[i * 2] = 0.61 + 0.2 * tri((y + Math.abs(x) * 0.6) * 1.6)
        body.uv[i * 2 + 1] = 0.02 + 0.12 * tri(z * 1.6)
      }
      const e: Extra = { ...light, color: [], bones: [], coat: 1 }
      e.mat = e.mat.map(() => m)
      for (let i = 0; i < e.mat.length; i++) {
        const p = V(e.pos[i * 3], e.pos[i * 3 + 1], e.pos[i * 3 + 2])
        const d = p.clone().sub(j.head)
        const face =
          THREE.MathUtils.smoothstep(d.z, 0.045, 0.075) *
          (1 - THREE.MathUtils.smoothstep(Math.abs(d.x), 0.036, 0.05)) *
          (1 - THREE.MathUtils.smoothstep(d.y, 0.022, 0.034))
        const ear = Math.abs(d.x) > 0.049 && d.y > 0.026 && d.z < 0.03 ? 1 : 0
        // The cut edge of the borrowed head tucks into the neck, so the ruff lies over the shoulders.
        const rim = 1 - THREE.MathUtils.smoothstep(d.y + d.z * 0.62 + 0.066, 0, 0.055)
        if (rim > 0) {
          const mid = j.neck2.clone().lerp(j.neck, 0.35)
          p.lerp(mid, rim * 0.6).toArray(e.pos, i * 3)
        }
        const c = mix([1.0, 1.0, 1.0], [0.17, 0.16, 0.17], Math.max(face, ear))
        e.color.push(...c, face * 0.25)
        const low = THREE.MathUtils.smoothstep(-d.y - d.z * 0.5, 0.0, 0.07)
        e.bones?.push([
          [HEAD, 1 - low * 0.7],
          [NECK + 1, low * 0.7]
        ])
      }
      return [e]
    }
  },
  {
    kind: 'camel',
    file: 'camel',
    forward: [1, 0, 0],
    up: [0, 1, 0],
    height: 2.3,
    // Drop the long lead rope.
    keep: (_x, y, z) => !(z > 1.1 && z < 1.32 && y < 1.93),
    triangles: 10500,
    joints: {
      pelvis: [0, 1.62, -1.0],
      spine: [0, 1.7, -0.5],
      chest: [0, 1.6, 0.05],
      neck: [0, 1.48, 0.48],
      neck2: [0, 1.7, 0.86],
      head: [0, 2.13, 1.0],
      nose: [0, 2.1, 1.38],
      jaw: [0, 2.05, 1.0],
      chin: [0, 2.0, 1.33],
      earL0: [0.08, 2.2, 0.93],
      earL1: [0.1, 2.29, 0.88],
      earR0: [-0.08, 2.2, 0.93],
      earR1: [-0.1, 2.29, 0.88],
      t0: [0, 1.6, -1.33],
      t1: [0, 1.45, -1.36],
      t2: [0, 1.3, -1.39],
      t3: [0, 1.17, -1.4],
      t4: [0, 1.05, -1.4],
      ...legs(
        [
          [0.24, 1.5, 0.2],
          [0.26, 1.12, 0.05],
          [0.24, 0.66, -0.09],
          [0.24, 0.1, 0.05],
          [0.24, 0, 0.17]
        ],
        [
          [0.2, 1.5, -1.05],
          [0.25, 1.12, -1.05],
          [0.25, 0.66, -1.35],
          [0.24, 0.1, -1.22],
          [0.24, 0, -1.1]
        ]
      )
    },
    stand: {
      neck2: [0, 1.68, 0.9],
      head: [0, 2.13, 1.05],
      nose: [0, 2.06, 1.43],
      chin: [0, 1.985, 1.375],
      ...legs(
        [
          [0.24, 1.5, 0.2],
          [0.24, 1.12, 0.08],
          [0.22, 0.62, 0.13],
          [0.21, 0.1, 0.13],
          [0.21, 0, 0.26]
        ],
        [
          [0.2, 1.5, -1.05],
          [0.23, 1.12, -0.98],
          [0.22, 0.68, -1.22],
          [0.21, 0.1, -1.14],
          [0.21, 0, -1.01]
        ]
      )
    },
    scale: 1.0,
    radius: flesh(0.42, 0.17, 0.13, 0.17, 0.06, 0.04),
    soft: 8,
    own: (_x, y, z, _m) => (y > 2.13 && z < 0.4 ? 1 : undefined),
    paint: (_a, b) => {
      const nose = near(b, [0, 2.06, 1.44], 0.05)
      return { rgb: [1, 1, 1], gloss: nose * 0.35, coat: 0 }
    },
    sizes: [[1024, 1024]]
  },
  {
    kind: 'elephant',
    file: 'elephant',
    forward: [-1, 0, 0],
    up: [0, 1, 0],
    height: 2.8,
    triangles: 9500,
    joints: {
      pelvis: [0, 1.9, -1.6],
      spine: [0, 1.95, -0.9],
      chest: [0, 1.9, -0.2],
      neck: [0, 2.1, 0.1],
      neck2: [0, 2.15, 0.25],
      head: [0, 2.2, 0.4],
      nose: [0, 1.9, 1.0],
      jaw: [0, 1.88, 0.5],
      chin: [0, 1.74, 0.85],
      earL0: [0.5, 2.35, 0.22],
      earL1: [0.72, 2.0, -0.1],
      earR0: [-0.5, 2.35, 0.22],
      earR1: [-0.72, 2.0, -0.1],
      t0: [0, 1.75, -2.2],
      t1: [0, 1.5, -2.27],
      t2: [0, 1.25, -2.29],
      t3: [0, 1.0, -2.3],
      t4: [0, 0.78, -2.3],
      k0: [0, 1.88, 1.05],
      k1: [0, 1.84, 1.42],
      k2: [0, 1.9, 1.76],
      k3: [0, 2.1, 2.0],
      k4: [0, 2.34, 2.14],
      k5: [0, 2.62, 2.28],
      ...legs(
        [
          [0.38, 1.7, -0.02],
          [0.4, 1.1, -0.18],
          [0.38, 0.55, -0.2],
          [0.38, 0.15, -0.2],
          [0.38, 0, -0.04]
        ],
        [
          [0.33, 1.6, -1.6],
          [0.37, 1.05, -1.75],
          [0.35, 0.5, -1.98],
          [0.34, 0.15, -2.0],
          [0.34, 0, -1.84]
        ],
        [
          [-0.38, 1.7, -0.02],
          [-0.37, 1.1, -0.08],
          [-0.33, 0.52, 0.12],
          [-0.28, 0.3, 0.09],
          [-0.26, 0.1, 0.2]
        ],
        [
          [-0.33, 1.6, -1.6],
          [-0.37, 1.05, -1.6],
          [-0.35, 0.5, -1.76],
          [-0.34, 0.15, -1.76],
          [-0.34, 0, -1.6]
        ]
      )
    },
    stand: {
      nose: [0, 1.87, 0.98],
      k0: [0, 1.85, 1.02],
      k1: [0, 1.52, 1.2],
      k2: [0, 1.17, 1.26],
      k3: [0, 0.85, 1.25],
      k4: [0, 0.57, 1.27],
      k5: [0, 0.33, 1.42],
      ...legs(
        [
          [0.38, 1.7, -0.02],
          [0.39, 1.1, -0.17],
          [0.37, 0.55, -0.17],
          [0.37, 0.15, -0.17],
          [0.37, 0, -0.01]
        ],
        [
          [0.33, 1.6, -1.6],
          [0.36, 1.05, -1.62],
          [0.35, 0.5, -1.8],
          [0.34, 0.15, -1.8],
          [0.34, 0, -1.64]
        ]
      )
    },
    scale: 1.0,
    radius: flesh(0.75, 0.5, 0.42, 0.33, 0.17, 0.06, 0.16),
    // Asian elephants have smaller ears.
    fat: k => (k === EAR || k === EAR + 1 ? 0.8 : k >= TRUNK ? 0.93 : 1),
    soft: 10,
    own: (x, y, z, _m) => (Math.abs(x) > 0.17 && z > 0.95 && y < 1.82 ? HEAD : undefined),
    paint: (a, b) => {
      const tusk = Math.abs(a[0]) > 0.17 && a[2] > 0.92 && a[1] < 1.82 ? 1 : 0
      const nail = b[1] < 0.02 ? 0.2 : 0
      return {
        rgb: tusk ? [1.0, 0.95, 0.84] : [1, 1, 1],
        gloss: Math.max(tusk * 0.45, nail),
        coat: tusk ? 0 : 1
      }
    },
    atlas: 1024,
    reserve: [548, 340],
    extras: ({ joints: j, solid, size }) => {
      const w = swatch(size)
      const r: [number, number, number, number] = [
        (size - 544) / size,
        (size - 336) / size,
        (size - 32) / size,
        (size - 4) / size
      ]
      const gold: P = [0.92, 0.66, 0.2]
      // A rope of brass bells hangs across the chest from the front corners of the cloth.
      const rope = Array.from({ length: 13 }, (_, i) => {
        const a = (i - 6) / 6
        const [x, y] = [a * 0.56, 1.62 - 0.36 * (1 - a * a)]
        const t = solid.cast(V(x, y, -0.4), V(0, 0, 1), 2)
        return V(x, y, -0.4 + Math.max(t, 0.2) + 0.03)
      })
      const parts = [
        drape({
          solid,
          z: [-1.75, 0.02],
          hem: t => 0.98 + 0.12 * Math.abs(t - 0.5),
          gap: 0.03,
          top: 3.3,
          half: 0.95,
          columns: 22,
          uv: r,
          gloss: 0.12,
          spine: [j.pelvis.z, j.spine.z, j.chest.z]
        }),
        tube({
          at: rope,
          steps: 60,
          radius: (t, a) => 0.032 * (1 + 0.12 * Math.sin(a * 2 + t * 160)),
          sides: 7,
          color: t => (Math.floor(t * 30) % 2 ? gold : [0.72, 0.07, 0.1]),
          gloss: 0.3,
          coat: 0,
          swatch: w
        }),
        ...[1, 3, 5, 7, 9, 11].map(i =>
          ball(rope[i].clone().add(V(0, -0.075, 0.02)), 0.05, gold, 0.75, w)
        )
      ]
      for (const k of ['fl', 'fr', 'hl', 'hr'])
        parts.push(
          strap({
            solid,
            centre: j[`${k}d`].clone().add(V(0, 0.12, 0)),
            normal: V(0, 1, 0),
            width: 0.08,
            gap: 0.02,
            max: 0.32,
            color: () => gold,
            gloss: 0.75,
            swatch: w,
            count: 20
          })
        )
      return [...parts, ...howdah(w)]
    }
  },
  {
    kind: 'horse',
    file: 'horse',
    forward: [-0.885, 0, 0.46],
    up: [0, 1, 0],
    height: 1.8,
    shift: [0.16, 0, 0],
    // The ears of a Marwari horse curl in until their tips almost touch.
    shape: p => {
      if (p.y < 1.7 || p.x < 0.2 || p.x > 0.5 || p.z < 0.72 || p.z > 1.12) return
      const k = (p.y - 1.7) / 0.09
      p.y = 1.7 + (p.y - 1.7) * 1.35
      p.x += (0.36 - p.x) * 0.55 * k * k
      p.z += (0.915 - p.z) * 0.62 * k * k
    },
    split: { test: m => m === 1, triangles: 3600 },
    triangles: 8500,
    joints: {
      pelvis: [0, 1.1, -0.5],
      spine: [0, 1.08, -0.1],
      chest: [0, 1.05, 0.35],
      neck: [0.02, 1.2, 0.6],
      neck2: [0.12, 1.42, 0.8],
      head: [0.3, 1.62, 0.92],
      nose: [0.57, 1.33, 1.01],
      jaw: [0.32, 1.47, 0.92],
      chin: [0.52, 1.27, 0.99],
      earL0: [0.4, 1.7, 0.83],
      earL1: [0.42, 1.79, 0.83],
      earR0: [0.3, 1.7, 1.0],
      earR1: [0.3, 1.79, 1.01],
      t0: [0, 1.24, -0.76],
      t1: [0, 1.05, -0.84],
      t2: [0, 0.75, -0.9],
      t3: [0, 0.45, -0.93],
      t4: [0, 0.1, -0.95],
      ...legs(
        [
          [0.14, 1.0, 0.5],
          [0.14, 0.72, 0.42],
          [0.13, 0.42, 0.42],
          [0.13, 0.12, 0.41],
          [0.13, 0, 0.46]
        ],
        [
          [0.14, 1.05, -0.5],
          [0.15, 0.8, -0.4],
          [0.13, 0.48, -0.66],
          [0.13, 0.12, -0.6],
          [0.13, 0, -0.5]
        ],
        [
          [-0.14, 1.0, 0.5],
          [-0.13, 0.72, 0.48],
          [-0.09, 0.42, 0.56],
          [-0.09, 0.12, 0.55],
          [-0.09, 0, 0.65]
        ],
        [
          [-0.14, 1.05, -0.5],
          [-0.15, 0.8, -0.4],
          [-0.15, 0.48, -0.66],
          [-0.15, 0.12, -0.6],
          [-0.15, 0, -0.5]
        ]
      )
    },
    stand: {
      neck: [0, 1.2, 0.58],
      neck2: [0, 1.44, 0.76],
      head: [0, 1.67, 0.9],
      nose: [0, 1.31, 1.09],
      ...legs(
        [
          [0.14, 1.0, 0.5],
          [0.14, 0.72, 0.43],
          [0.13, 0.42, 0.46],
          [0.13, 0.12, 0.455],
          [0.13, 0, 0.53]
        ],
        [
          [0.14, 1.05, -0.5],
          [0.15, 0.8, -0.4],
          [0.14, 0.48, -0.64],
          [0.135, 0.12, -0.6],
          [0.135, 0, -0.51]
        ]
      )
    },
    left: { [NECK]: [0.97, 0, -0.25], [NECK2]: [0.8, 0, -0.6], [HEAD]: [0.5, 0, -0.86] },
    scale: 1.0,
    radius: flesh(0.29, 0.16, 0.12, 0.14, 0.05, 0.09, 0.035),
    own: (x, y, z, m) => (m === 0 && y > 1.69 ? (x > 0.35 || z < 0.9 ? EAR : EAR + 1) : undefined),
    soft: 8,
    paint: (_a, b, m) => {
      if (m === 1) return { rgb: [0.9, 0.9, 0.9], coat: 1 }
      const hoof = 1 - THREE.MathUtils.smoothstep(b[1], 0.05, 0.08)
      const nose = near(b, [0, 1.31, 1.12], 0.12)
      return {
        rgb: mix([1, 1, 1], [0.45, 0.4, 0.4], Math.max(hoof, nose * 0.75)),
        gloss: Math.max(hoof * 0.3, nose * 0.25),
        coat: 1 - Math.max(hoof, nose * 0.8)
      }
    },
    reserve: [420, 260],
    extras: ({ joints: j, solid, size }) => {
      const w = swatch(size)
      const gold: P = [0.95, 0.7, 0.22]
      const red: P = [0.72, 0.05, 0.09]
      const band = (t: number): P => (Math.floor(t * 40) % 4 === 0 ? gold : red)
      const face = j.nose.clone().sub(j.head)
      const at = (t: number, dz = 0) =>
        j.head
          .clone()
          .addScaledVector(face, t)
          .add(V(0, dz, 0))
      const r: [number, number, number, number] = [
        (size - 416) / size,
        (size - 256) / size,
        (size - 32) / size,
        (size - 4) / size
      ]
      return [
        drape({
          solid,
          z: [-0.42, 0.34],
          hem: t => 0.66 + 0.1 * Math.abs(t - 0.5),
          gap: 0.014,
          top: 2,
          half: 0.36,
          columns: 14,
          uv: r,
          spine: [j.pelvis.z, j.spine.z, j.chest.z]
        }),
        strap({
          solid,
          centre: at(0.68),
          normal: face,
          width: 0.035,
          gap: 0.008,
          max: 0.15,
          color: band,
          gloss: 0.4,
          swatch: w,
          accessory: 1
        }),
        strap({
          solid,
          centre: at(0.14),
          normal: face.clone().add(V(0, 0.12, 0.2)),
          width: 0.035,
          gap: 0.008,
          max: 0.185,
          color: band,
          gloss: 0.4,
          swatch: w,
          accessory: 1
        }),
        strap({
          solid,
          centre: V(0, 1.12, 0.52),
          normal: V(0, 0.75, 1),
          width: 0.07,
          gap: 0.012,
          max: 0.5,
          color: band,
          gloss: 0.4,
          swatch: w,
          count: 40,
          accessory: 1
        }),
        // Marigold garlands.
        tube({
          at: hoop(solid, j.neck.clone().lerp(j.neck2, 0.25), V(0, 1.1, 1), 30, 0.03, 0.5),
          steps: 144,
          radius: (t, a) =>
            0.026 *
            (1 + 0.42 * Math.abs(Math.sin(t * 36 * Math.PI)) + 0.12 * Math.sin(a * 5 + t * 90)),
          sides: 8,
          color: marigold,
          closed: true,
          coat: 0,
          accessory: 1,
          swatch: w
        }),
        // A spray of red and gold plumes between the ears.
        ...[-0.55, -0.28, 0, 0.28, 0.55].map((a, i) =>
          tube({
            at: [0, 0.06, 0.13, 0.2, 0.25, 0.27].map((h, k) =>
              V(
                Math.sin(a) * h * 0.7,
                1.72 + Math.cos(a) * h * (1 - k * 0.012),
                0.935 - h * h * (1.5 + (i % 2) * 0.5)
              )
            ),
            steps: 14,
            radius: (t, b) =>
              (0.006 + 0.021 * Math.sin(Math.min(1, t * 1.02) * 3) ** 1.3) *
              (0.55 + 0.45 * Math.abs(Math.cos(b))) *
              (1 + 0.18 * Math.sin(t * 90)),
            sides: 6,
            color: t => (t > 0.8 ? gold : i % 2 ? [0.95, 0.78, 0.5] : [0.8, 0.05, 0.1]),
            coat: 0,
            accessory: 1,
            bones: () => ON_HEAD,
            swatch: w
          })
        ),
        ball(at(0.12).add(V(0, 0.02, 0.1)), 0.022, gold, 0.8, w, ON_HEAD, 1)
      ]
    }
  },
  {
    kind: 'peacock',
    file: 'peacock',
    forward: [0, 0, -1],
    up: [0, 1, 0],
    height: 0.9,
    shift: [-0.02, -0.235, -0.55],
    split: { test: m => m === 1, triangles: 3400 },
    triangles: 5200,
    joints: {
      pelvis: [0, 0.3, -0.1],
      spine: [0, 0.31, 0.05],
      chest: [0, 0.32, 0.2],
      neck: [0, 0.37, 0.33],
      neck2: [0, 0.48, 0.39],
      head: [0, 0.555, 0.41],
      nose: [0, 0.545, 0.51],
      t0: [0, 0.33, -0.15],
      t1: [0, 0.24, -0.5],
      t2: [0, 0.15, -0.85],
      t3: [0, 0.09, -1.15],
      t4: [0, 0.03, -1.55],
      ...legs(
        [
          [0.05, 0.24, 0.05],
          [0.05, 0.19, 0.06],
          [0.05, 0.12, 0.055],
          [0.05, 0.015, 0.05],
          [0.05, 0, 0.11]
        ],
        [
          [0.05, 0.24, 0.05],
          [0.05, 0.19, 0.06],
          [0.05, 0.12, 0.055],
          [0.05, 0.015, 0.05],
          [0.05, 0, 0.11]
        ],
        [
          [-0.06, 0.24, -0.06],
          [-0.06, 0.19, -0.06],
          [-0.06, 0.12, -0.07],
          [-0.06, 0.015, -0.08],
          [-0.06, 0, -0.02]
        ],
        [
          [-0.06, 0.24, -0.06],
          [-0.06, 0.19, -0.06],
          [-0.06, 0.12, -0.07],
          [-0.06, 0.015, -0.08],
          [-0.06, 0, -0.02]
        ]
      )
    },
    stand: {},
    scale: 1.35,
    radius: k =>
      k < 3
        ? 0.13
        : k < HEAD
          ? 0.045
          : k === HEAD
            ? 0.03
            : k >= TAIL && k < LEG[0]
              ? 0.16
              : k >= LEG[2]
                ? 0.02
                : 0.0001,
    paint: (_a, b) => ({ rgb: [1, 1, 1], gloss: near(b, [0, 0.55, 0.5], 0.03) * 0.3, coat: 0 }),
    sizes: [
      [1024, 512],
      [1024, 1024]
    ]
  },
  {
    kind: 'duck',
    file: 'duck',
    forward: [1, 0, 0],
    up: [0, 1, 0],
    height: 0.35,
    triangles: 3400,
    joints: {
      pelvis: [0, 0.11, -0.06],
      spine: [0, 0.13, 0],
      chest: [0, 0.16, 0.06],
      neck: [0, 0.215, 0.078],
      neck2: [0, 0.25, 0.075],
      head: [0, 0.3, 0.08],
      nose: [0, 0.3, 0.18],
      t0: [0, 0.1, -0.1],
      t1: [0, 0.09, -0.12],
      t2: [0, 0.08, -0.14],
      t3: [0, 0.07, -0.16],
      t4: [0, 0.06, -0.18],
      ...legs(
        [
          [0.04, 0.09, -0.01],
          [0.04, 0.075, -0.008],
          [0.04, 0.05, 0],
          [0.04, 0.026, 0.008],
          [0.04, 0, 0.06]
        ],
        [
          [0.04, 0.09, -0.01],
          [0.04, 0.075, -0.008],
          [0.04, 0.05, 0],
          [0.04, 0.026, 0.008],
          [0.04, 0, 0.06]
        ]
      )
    },
    stand: {
      ...legs(
        [
          [0.04, 0.09, -0.01],
          [0.04, 0.075, -0.004],
          [0.04, 0.045, -0.006],
          [0.04, 0.012, -0.004],
          [0.04, 0, 0.055]
        ],
        [
          [0.04, 0.09, -0.01],
          [0.04, 0.075, -0.004],
          [0.04, 0.045, -0.006],
          [0.04, 0.012, -0.004],
          [0.04, 0, 0.055]
        ]
      )
    },
    scale: 1.3,
    radius: k =>
      k < 3
        ? 0.06
        : k < HEAD
          ? 0.022
          : k === HEAD
            ? 0.035
            : k >= TAIL && k < LEG[0]
              ? 0.03
              : k >= LEG[2]
                ? 0.008
                : 0.0001,
    paint: (_a, b) => ({ rgb: [1, 1, 1], gloss: near(b, [0, 0.3, 0.17], 0.05) * 0.4, coat: 0 }),
    joinUv: 0.002
  },
  {
    kind: 'pigeon',
    file: 'pigeon',
    forward: [0, 0, 1],
    up: [0, 1, 0],
    height: 0.2,
    shift: [0, -0.0265, 0],
    triangles: 1300,
    lods: [0.34],
    joints: {
      pelvis: [0, 0.07, -0.04],
      spine: [0, 0.08, 0],
      chest: [0, 0.09, 0.04],
      neck: [0, 0.12, 0.07]
    },
    stand: {},
    scale: 1.4,
    radius: () => 0.05,
    paint: (_a, b, m) => ({
      rgb: m === 0 ? [0.9, 0.55, 0.3] : [1, 1, 1],
      gloss: m === 0 ? 0.8 : b[2] > 0.1 ? 0.3 : 0,
      coat: 0
    }),
    atlas: 512,
    sizes: [
      [256, 256],
      [1024, 1024]
    ]
  },
  {
    kind: 'pigeon_wings',
    file: 'pigeon_wings',
    forward: [0, 0, 1],
    up: [0, 1, 0],
    pitch: 24,
    height: 0.25,
    shift: [0, -0.115, 0],
    // Tuck the legs away and spread the raised wings flat.
    keep: (x, y, z) => !(y < -0.075 && Math.abs(x) < 0.05 && z > -0.075),
    shape: p => {
      const side = Math.sign(p.x)
      const t = THREE.MathUtils.smoothstep(Math.abs(p.x), 0.022, 0.05)
      const a = -0.6 * t
      const [x, y] = [Math.abs(p.x) - 0.026, p.y]
      if (x > 0) {
        p.x = side * (0.026 + x * Math.cos(a) - y * Math.sin(a) * t)
        p.y = x * Math.sin(a) + y * Math.cos(a)
      }
    },
    triangles: 1500,
    lods: [0.4],
    joints: { pelvis: [0, 0, -0.04], spine: [0, 0, 0], chest: [0, 0, 0.04], neck: [0, 0, 0.07] },
    stand: {},
    scale: 1.55,
    radius: () => 0.05,
    paint: () => ({ rgb: [1, 1, 1], coat: 0 }),
    atlas: 512
  }
]

const tri = (x: number) => Math.abs((((x % 2) + 2) % 2) - 1)

/** Turns the macaque the way the baker measured it. */
function turn(s: Soup) {
  const u = V(0, 1, 0)
  const x = u
    .clone()
    .cross(V(-0.2, 0, 0.98))
    .normalize()
  transform(s, new THREE.Matrix4().makeBasis(x, u, x.clone().cross(u)).transpose())
  transform(
    s,
    new THREE.Matrix4()
      .makeScale(1.3671873649, 1.3671873649, 1.3671873649)
      .multiply(new THREE.Matrix4().makeTranslation(-0.0517, 0.181, -0.2412))
  )
  return s
}

/** Placeholder until the baker hands over its simplifier. */
let thinner: (s: Soup, triangles: number) => Soup = s => s
export const setThinner = (f: typeof thinner) => {
  thinner = f
}
const thinHead = (s: Soup) => thinner(s, 2600)

/** A low padded seat with brass rails, strapped over the cloth. */
function howdah(w: number): Extra[] {
  const gold: P = [0.93, 0.68, 0.22]
  const red: P = [0.62, 0.04, 0.08]
  const bone: [number, number][] = [[1, 1]]
  const [y, z] = [2.7, -0.72]
  const pad = new THREE.BoxGeometry(0.92, 0.16, 1.05, 4, 2, 5)
  const p = pad.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [a, b] = [p.getX(i) / 0.46, p.getZ(i) / 0.525]
    p.setY(i, p.getY(i) * (1.15 - 0.45 * Math.max(a * a, b * b)) - 0.1 * a * a)
  }
  pad.computeVertexNormals()
  const solid = (g: THREE.BufferGeometry, color: P, gloss: number, at: THREE.Vector3): Extra => {
    const e: Extra = { ...empty(), color: [], bones: [], coat: 0 }
    const q = g.attributes.position
    const n = g.attributes.normal
    for (let i = 0; i < q.count; i++) {
      e.pos.push(q.getX(i) + at.x, q.getY(i) + at.y, q.getZ(i) + at.z)
      e.nor.push(n.getX(i), n.getY(i), n.getZ(i))
      e.uv.push(w, w)
      e.mat.push(-1)
      e.color.push(...color, gloss)
      e.bones?.push(bone)
    }
    e.index.push(...Array.from(g.index?.array ?? []))
    return e
  }
  const parts = [solid(pad, red, 0.05, V(0, y, z))]
  const rail = (a: THREE.Vector3, b: THREE.Vector3, r: number) =>
    parts.push(
      tube({
        at: [a, a.clone().lerp(b, 0.5), b],
        radius: () => r,
        sides: 6,
        color: () => gold,
        gloss: 0.75,
        coat: 0,
        bones: () => bone,
        swatch: w
      })
    )
  for (const s of [1, -1]) {
    for (const dz of [-0.48, 0, 0.48])
      rail(V(s * 0.42, y, z + dz), V(s * 0.44, y + 0.32, z + dz), 0.02)
    for (const h of [0.2, 0.32])
      rail(V(s * 0.44, y + h, z - 0.48), V(s * 0.44, y + h, z + 0.48), 0.017)
    for (const dz of [-0.48, 0.48])
      parts.push(ball(V(s * 0.44, y + 0.35, z + dz), 0.035, gold, 0.8, w, bone))
  }
  for (const h of [0.2, 0.32, 0.44])
    rail(V(-0.44, y + Math.min(h, 0.32), z - 0.48), V(0.44, y + Math.min(h, 0.32), z - 0.48), 0.017)
  return parts
}

/** A donkey is the horse with long ears, no mane, a tufted tail, and a load of bricks. */
const horse = SPECS.find(s => s.kind === 'horse') as Spec
const EARS = 1.69
SPECS.push({
  ...horse,
  kind: 'donkey',
  split: undefined,
  reserve: undefined,
  triangles: 6000,
  scale: 0.72,
  keep: (_x, _y, _z, m) => m !== 1,
  shape: p => {
    if (p.y > EARS) p.y = EARS + (p.y - EARS) * 2.4
    // A deeper belly and a stockier neck than a horse.
    if (Math.abs(p.z) < 0.5 && p.y > 0.7 && p.y < 1.1) p.y -= 0.05 * Math.cos((p.z / 0.5) * 1.57)
  },
  joints: {
    ...horse.joints,
    earL1: [0.42, 1.92, 0.83],
    earR1: [0.3, 1.92, 1.01]
  },
  paint: (_a, b) => {
    const hoof = 1 - THREE.MathUtils.smoothstep(b[1], 0.05, 0.08)
    const nose = near(b, [0, 1.31, 1.12], 0.15)
    const belly = THREE.MathUtils.smoothstep(0.86 - b[1], 0, 0.12) * (Math.abs(b[0]) < 0.2 ? 1 : 0)
    // The dark cross over the shoulders and along the back.
    const back = THREE.MathUtils.smoothstep(b[1], 1.22, 1.32) * (Math.abs(b[0]) < 0.035 ? 1 : 0)
    const cross = Math.abs(b[2] - 0.32) < 0.03 && b[1] > 0.95 && b[1] < 1.6 ? 1 : 0
    const pale = Math.max(nose, belly * 0.7)
    return {
      rgb: mix(
        mix([1, 1, 1], [1.7, 1.6, 1.5], pale),
        [0.32, 0.28, 0.26],
        Math.max(hoof, back, cross)
      ),
      gloss: hoof * 0.3,
      coat: 1
    }
  },
  extras: ({ joints: j, solid, size }) => {
    const w = swatch(size)
    const lid = j.head.clone().lerp(j.nose, 0.22)
    const brick = (x: number, y: number, z: number, i: number) => {
      const k = 0.82 + ((i * 37) % 10) * 0.035
      return block(V(x, y, z), [0.052, 0.036, 0.11], [0.62 * k, 0.36 * k, 0.27 * k], w)
    }
    const bricks: Extra[] = []
    for (const s of [1, -1])
      for (let i = 0; i < 12; i++)
        bricks.push(
          brick(
            s * (0.35 + (i % 2) * 0.11),
            0.86 + Math.floor(i / 4) * 0.078,
            -0.16 + Math.floor((i % 4) / 2) * 0.24,
            i + (s > 0 ? 0 : 5)
          )
        )
    return [
      tube({
        at: [0, 0.2, 0.4, 0.6, 0.72, 0.82, 0.9].map((h, i) =>
          V(0, j.t0.y - 0.02 - h, j.t0.z - 0.03 - Math.min(0.1, i * 0.03))
        ),
        steps: 24,
        radius: t => (t < 0.62 ? 0.022 - t * 0.012 : 0.014 + 0.032 * Math.sin((t - 0.62) * 8.2)),
        sides: 7,
        color: t => (t > 0.6 ? [0.12, 0.1, 0.09] : [0.4, 0.36, 0.33]),
        coat: 0,
        swatch: w
      }),
      drape({
        solid,
        z: [-0.32, 0.26],
        hem: () => 0.92,
        gap: 0.02,
        top: 2,
        half: 0.4,
        columns: 10,
        accessory: 1,
        tint: [0.62, 0.5, 0.34],
        uv: [w, w, w + 0.001, w + 0.001],
        spine: [j.pelvis.z, j.spine.z, j.chest.z]
      }),
      ...bricks,
      ...eyes(solid, [0, lid.y, lid.z], [1, 0.1, 0.25], 0.019, w, [0.1, 0.07, 0.05], 0.5)
    ]
  }
})

SPECS.push(
  {
    kind: 'pig',
    file: 'pig',
    forward: [0, 0, 1],
    up: [0, 1, 0],
    height: 0.72,
    triangles: 6000,
    joints: {
      pelvis: [0, 0.5, -0.36],
      spine: [0, 0.5, -0.08],
      chest: [0, 0.47, 0.18],
      neck: [0, 0.46, 0.34],
      neck2: [0, 0.45, 0.44],
      head: [0, 0.45, 0.52],
      nose: [0, 0.3, 0.7],
      jaw: [0, 0.28, 0.54],
      chin: [0, 0.19, 0.64],
      earL0: [0.09, 0.47, 0.53],
      earL1: [0.22, 0.53, 0.56],
      earR0: [-0.09, 0.47, 0.53],
      earR1: [-0.22, 0.53, 0.56],
      t0: [0, 0.625, -0.5],
      t1: [0, 0.62, -0.55],
      t2: [0, 0.62, -0.6],
      t3: [0, 0.615, -0.65],
      t4: [0, 0.612, -0.71],
      ...legs(
        [
          [0.1, 0.38, 0.14],
          [0.105, 0.27, 0.11],
          [0.11, 0.17, 0.125],
          [0.11, 0.06, 0.12],
          [0.11, 0, 0.17]
        ],
        [
          [0.11, 0.42, -0.38],
          [0.12, 0.28, -0.33],
          [0.11, 0.2, -0.46],
          [0.11, 0.06, -0.45],
          [0.11, 0, -0.4]
        ]
      )
    },
    stand: {
      chin: [0, 0.245, 0.655],
      t1: [0, 0.59, -0.535],
      t2: [0, 0.54, -0.55],
      t3: [0, 0.49, -0.55],
      t4: [0, 0.43, -0.54]
    },
    scale: 0.88,
    radius: flesh(0.2, 0.17, 0.13, 0.1, 0.045, 0.02, 0.04),
    // Street pigs are leaner than farm pigs.
    fat: k => (k < 3 ? 0.9 : 1),
    round: true,
    paint: (_a, b) => {
      const hoof = 1 - THREE.MathUtils.smoothstep(b[1], 0.03, 0.05)
      const snout = near(b, [0, 0.29, 0.71], 0.06)
      return {
        rgb: mix([1, 1, 1], [0.3, 0.24, 0.23], Math.max(hoof, snout * 0.6)),
        gloss: snout * 0.45,
        coat: 1 - snout * 0.5
      }
    },
    extras: ({ solid, size }) =>
      eyes(solid, [0, 0.39, 0.57], [0.85, 0.1, 0.3], 0.012, swatch(size), [0.08, 0.05, 0.04], 0.6)
  },
  {
    kind: 'cat',
    file: 'cat',
    forward: [0, -1, 0],
    up: [0, 0, 1],
    height: 0.44,
    // The artist parked the eyes, whiskers, and claws around the body.
    keep: (_x, y, z) => y < 0.37 && !(y > 0.3 && z > 0) && !(y > 0.1 && y < 0.13 && z > 0.16),
    triangles: 4000,
    joints: {
      pelvis: [0, 0.19, -0.1],
      spine: [0, 0.185, -0.02],
      chest: [0, 0.18, 0.09],
      neck: [0, 0.195, 0.14],
      neck2: [0, 0.205, 0.165],
      head: [0, 0.215, 0.195],
      nose: [0, 0.2, 0.255],
      jaw: [0, 0.195, 0.205],
      chin: [0, 0.185, 0.243],
      earL0: [0.028, 0.243, 0.205],
      earL1: [0.034, 0.273, 0.226],
      earR0: [-0.028, 0.243, 0.205],
      earR1: [-0.034, 0.273, 0.226],
      t0: [0, 0.215, -0.125],
      t1: [0, 0.245, -0.16],
      t2: [0, 0.28, -0.197],
      t3: [0, 0.318, -0.227],
      t4: [0, 0.36, -0.255],
      ...legs(
        [
          [0.035, 0.16, 0.11],
          [0.04, 0.11, 0.1],
          [0.043, 0.06, 0.115],
          [0.044, 0.022, 0.118],
          [0.044, 0, 0.15]
        ],
        [
          [0.035, 0.17, -0.09],
          [0.042, 0.115, -0.06],
          [0.043, 0.06, -0.13],
          [0.044, 0.02, -0.1],
          [0.044, 0, -0.06]
        ]
      )
    },
    stand: {},
    scale: 1.12,
    radius: flesh(0.055, 0.045, 0.04, 0.03, 0.015, 0.01, 0.018),
    round: true,
    paint: (_a, b) => {
      const nose = near(b, [0, 0.206, 0.257], 0.009)
      return { rgb: mix([1, 1, 1], [0.75, 0.45, 0.42], nose), gloss: nose * 0.5, coat: 1 - nose }
    },
    // The sockets are open, so the eyes are set by hand.
    extras: ({ size }) =>
      [1, -1].flatMap(x => [
        ball(V(x * 0.0205, 0.2215, 0.2355), 0.0092, [0.62, 0.5, 0.1], 0.9, swatch(size), ON_HEAD),
        ball(V(x * 0.0235, 0.222, 0.2425), 0.0042, [0.02, 0.02, 0.02], 0.9, swatch(size), ON_HEAD)
      ])
  }
)

/** A small box tied to the back, such as a brick. */
function block(at: THREE.Vector3, half: P, color: P, uv: number): Extra {
  const e: Extra = { ...empty(), color: [], coat: 0, accessory: 1 }
  const g = new THREE.BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2).toNonIndexed()
  const { position: p, normal: n } = g.attributes
  for (let i = 0; i < p.count; i++) {
    e.pos.push(p.getX(i) + at.x, p.getY(i) + at.y, p.getZ(i) + at.z)
    e.nor.push(n.getX(i), n.getY(i), n.getZ(i))
    e.uv.push(uv, uv)
    e.color.push(...color, 0)
    e.mat.push(-1)
    e.index.push(i)
  }
  return e
}
