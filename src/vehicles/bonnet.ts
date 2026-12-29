import * as THREE from 'three'
import type { Lod, Model } from './models'

/** Where the bonnet lies on models that have it welded to the body: rear edge, front edge, and half width. */
const LIDS: Record<string, [from: number, to: number, half: number]> = {
  nano: [0.72, 1.3, 0.5],
  alto: [0.86, 1.5, 0.52],
  old800: [0.8, 1.5, 0.55],
  sedan: [0.96, 1.7, 0.6],
  taxi: [0.96, 1.7, 0.6],
  ambassador: [0.74, 1.86, 0.45],
  bolero: [0.92, 1.82, 0.55],
  police: [0.92, 1.82, 0.55],
  hatch: [0.9, 1.62, 0.6],
  wagon: [0.86, 1.5, 0.52],
  venue: [0.95, 1.72, 0.6],
  jeep: [0.82, 1.72, 0.46],
  thar: [0.75, 1.66, 0.55],
  scorpio: [1.1, 1.98, 0.6],
  fortuner: [0.98, 2.05, 0.65],
  sports: [0.98, 1.88, 0.5],
  muscle: [0.98, 1.98, 0.66],
  tuner: [1.08, 1.84, 0.6]
}
const FLOATS = ['position', 'uv', 'tint', 'normal'] as const

/** One corner while a triangle is cut: position, uv, tint, and normal in a row, then the surface bytes. */
interface Corner {
  v: number[]
  surf: number[]
}

const mix = (a: Corner, b: Corner, t: number): Corner => ({
  v: a.v.map((q, i) => q + (b.v[i] - q) * t),
  surf: a.surf
})

/** Splits a polygon at a plane across x or z. Returns what lies above and below it. */
function split(p: Corner[], axis: 0 | 2, at: number) {
  const over: Corner[] = []
  const under: Corner[] = []
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]
    const [da, db] = [a.v[axis] - at, b.v[axis] - at]
    if (da >= 0) over.push(a)
    if (da <= 0) under.push(a)
    if (da * db < 0) {
      const c = mix(a, b, da / (da - db))
      over.push(c)
      under.push(c)
    }
  })
  return [over, under] as const
}

/** Cuts the bonnet out of the closest detail level and puts a dark engine bay under it. */
function carve(lod: Lod, part: number, [from, to, half]: [number, number, number]) {
  const g = lod.geometry
  const index = (g.index as THREE.BufferAttribute).array as Uint32Array
  const old = FLOATS.map(n => g.attributes[n] as THREE.BufferAttribute)
  const sizes = old.map(a => a.itemSize)
  const surf = g.attributes.surf.array as Uint8Array
  const count = old[0].count
  const read = (i: number): Corner => ({
    v: old.flatMap(a => [...a.array.slice(i * a.itemSize, (i + 1) * a.itemSize)]),
    surf: [...surf.slice(i * 4, i * 4 + 4)]
  })
  const pos = old[0].array
  // The height of the top skin along the car, so hinges and engine parts below it stay with the body.
  const top = new Float32Array(16).fill(-1)
  const row = (z: number) => Math.max(0, Math.min(15, Math.floor(((z - from) / (to - from)) * 16)))
  const inside = (t: number) => {
    let [x, z] = [0, 0]
    for (let k = 0; k < 3; k++) {
      x += pos[index[t + k] * 3] / 3
      z += pos[index[t + k] * 3 + 2] / 3
    }
    return z > from - 0.4 && z < to + 0.4 && Math.abs(x) < half + 0.4
  }
  const normal = old[3].array
  const lies = (t: number) =>
    surf[index[t] * 4 + 3] === 0 && normal[index[t] * 4 + 1] > 45 && inside(t)
  for (let t = 0; t < lod.solid; t += 3)
    if (lies(t))
      for (let k = 0; k < 3; k++) {
        const i = index[t + k] * 3
        if (Math.abs(pos[i]) < half && pos[i + 2] > from && pos[i + 2] < to) {
          const r = row(pos[i + 2])
          top[r] = Math.max(top[r], pos[i + 1])
        }
      }
  const extra: Corner[] = []
  const solid: number[] = []
  const put = (p: Corner[], lid: boolean) => {
    const first = count + extra.length
    for (const c of p)
      extra.push(lid ? { v: c.v, surf: [c.surf[0], c.surf[1], c.surf[2], part] } : c)
    for (let i = 2; i < p.length; i++) solid.push(first, first + i - 1, first + i)
  }
  let low = 9
  let high = -9
  for (let t = 0; t < lod.solid; t += 3) {
    const flat = lies(t)
    let near = flat
    if (flat)
      for (let k = 0; k < 3; k++) {
        const i = index[t + k] * 3
        if (pos[i + 1] < top[row(pos[i + 2])] - 0.13) near = false
      }
    if (!near) {
      solid.push(index[t], index[t + 1], index[t + 2])
      continue
    }
    let rest = [read(index[t]), read(index[t + 1]), read(index[t + 2])]
    for (const [axis, at, keep] of [
      [0, -half, 0],
      [0, half, 1],
      [2, from, 0],
      [2, to, 1]
    ] as const) {
      const cut = split(rest, axis, at)
      if (cut[1 - keep].length > 2) put(cut[1 - keep], false)
      rest = cut[keep]
      if (rest.length < 3) break
    }
    if (rest.length < 3) continue
    put(rest, true)
    for (const c of rest) {
      low = Math.min(low, c.v[1])
      high = Math.max(high, c.v[1])
    }
  }
  if (high < 0) return null
  // The engine bay: a dark floor a hand below the lid.
  const some = read(index[0])
  const bay = (x: number, z: number, y: number): Corner => ({
    v: [x, y, z, some.v[3], some.v[4], 34, 34, 36, 90, 0, 127, 0, 0],
    surf: [200, 40, 0, 0]
  })
  const w = half * 0.97
  put(
    [
      bay(-w, from, low - 0.16),
      bay(-w, to, low - 0.16),
      bay(w, to, low - 0.16),
      bay(w, from, low - 0.16)
    ],
    false
  )
  const block = low - 0.07
  const [z0, z1] = [from + 0.15, to - 0.25]
  put(
    [
      bay(-w * 0.55, z0, block),
      bay(-w * 0.55, z1, block),
      bay(w * 0.55, z1, block),
      bay(w * 0.55, z0, block)
    ],
    false
  )

  const next = new THREE.BufferGeometry()
  const total = count + extra.length
  let at = 0
  old.forEach((a, n) => {
    const Kind = a.array.constructor as new (n: number) => Float32Array
    const out = new Kind(total * sizes[n])
    out.set(a.array as Float32Array)
    extra.forEach((c, i) => {
      for (let k = 0; k < sizes[n]; k++) out[(count + i) * sizes[n] + k] = c.v[at + k]
    })
    at += sizes[n]
    next.setAttribute(FLOATS[n], new THREE.BufferAttribute(out, sizes[n], a.normalized))
  })
  const bytes = new Uint8Array(total * 4)
  bytes.set(surf)
  extra.forEach((c, i) => {
    bytes.set(c.surf, (count + i) * 4)
  })
  next.setAttribute('surf', new THREE.BufferAttribute(bytes, 4, false))
  const all = new Uint32Array(solid.length + index.length - lod.solid)
  all.set(solid)
  all.set(index.subarray(lod.solid), solid.length)
  next.setIndex(new THREE.BufferAttribute(all, 1))
  g.dispose()
  lod.geometry = next
  lod.solid = solid.length
  return { low, high }
}

/** Gives a model whose bonnet is welded shut one that opens. It becomes the last part before the wheels. */
export function openBonnet(name: string, m: Pick<Model, 'parts' | 'lods'>) {
  const lid = LIDS[name]
  if (!lid) return
  const at = Math.max(
    1,
    m.parts.findIndex(p => p.name.startsWith('wheel'))
  )
  // Make room for the new part number.
  for (const l of m.lods) {
    const s = l.geometry.attributes.surf.array as Uint8Array
    for (let i = 3; i < s.length; i += 4) if (s[i] >= at) s[i]++
  }
  const y = carve(m.lods[0], at, lid)
  const [from, to, half] = lid
  const [low, high] = y ? [y.low, y.high] : [0, 0]
  m.parts.splice(at, 0, {
    name: 'bonnet',
    pivot: [0, (low + high) / 2, (from + to) / 2],
    box: [-half, low, from, half, high, to]
  })
}
