import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { file } from '../file'
import { openBonnet } from './bonnet'
import { freeArms } from './digger'

/** One moving piece, such as a wheel or door. Part 0 is always the body. */
export interface Part {
  name: string
  pivot: [number, number, number]
  /** Smallest corner, then largest corner. */
  box: [number, number, number, number, number, number]
}

export interface Lod {
  geometry: THREE.BufferGeometry
  /** Indices of solid surfaces. Glass follows them. */
  solid: number
}

export interface Model {
  box: [number, number, number, number, number, number]
  parts: Part[]
  lods: Lod[]
  /** Middle of each lamp cluster: head left and right, then tail left and right. */
  lamps: (THREE.Vector3 | null)[]
}

interface Header {
  kinds: Record<
    string,
    {
      box: Model['box']
      parts: Part[]
      lods: {
        vertices: number
        indices: number
        solid: number
        v: [number, number]
        i: [number, number]
      }[]
    }
  >
  glyphs: [number, number, number, number]
}

export interface Library {
  models: Map<string, Model>
  color: THREE.Texture
  surface: THREE.Texture
  /** Where the number-plate letters sit in the colour atlas. */
  glyphs: THREE.Vector4
}

async function atlas(url: string, srgb: boolean) {
  const image = await new THREE.ImageBitmapLoader()
    .setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    .loadAsync(url)
  const t = new THREE.Texture(image)
  t.flipY = false
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = 4
  // Pictures are padded by 8 pixels, so smaller mip levels would mix neighbours.
  t.mipmaps = []
  t.needsUpdate = true
  return t
}

function findLamps(g: THREE.BufferGeometry) {
  const pos = g.attributes.position.array
  const surf = g.attributes.surf.array
  return [2, 3].flatMap(code =>
    [1, -1].map(side => {
      const sum = new THREE.Vector3()
      let n = 0
      for (let i = 0; i < surf.length / 4; i++) {
        if (surf[i * 4 + 2] !== code) continue
        const x = pos[i * 3]
        // A single lamp in the middle counts for both sides.
        if (x * side < -0.12) continue
        sum.x += x
        sum.y += pos[i * 3 + 1]
        sum.z += pos[i * 3 + 2]
        n++
      }
      return n ? sum.divideScalar(n) : null
    })
  )
}

/** Loads every model and both texture atlases. */
export async function loadLibrary(): Promise<Library> {
  const [bin, color, surface] = await Promise.all([
    fetch(file('vehicles/fleet.bin')).then(r => {
      if (!r.ok)
        throw new Error(
          `Loading vehicles failed with status ${r.status}, so no vehicle can appear.`
        )
      return r.arrayBuffer()
    }),
    atlas(file('vehicles/color.webp'), true),
    atlas(file('vehicles/surface.webp'), false),
    MeshoptDecoder.ready
  ])
  const size = new DataView(bin).getUint32(0, true)
  const head: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, size)))
  const base = 4 + size
  const models = new Map<string, Model>()
  for (const [name, k] of Object.entries(head.kinds)) {
    const [x, y, z] = k.box
    const span = [k.box[3] - x, k.box[4] - y, k.box[5] - z].map(v => Math.max(v, 1e-3) / 65535)
    const lods = k.lods.map(l => {
      const n = l.vertices
      const raw = new Uint8Array(n * 24)
      MeshoptDecoder.decodeVertexBuffer(raw, n, 24, new Uint8Array(bin, base + l.v[0], l.v[1]))
      const index = new Uint8Array(l.indices * 4)
      MeshoptDecoder.decodeIndexBuffer(
        index,
        l.indices,
        4,
        new Uint8Array(bin, base + l.i[0], l.i[1])
      )
      const view = new DataView(raw.buffer)
      const pos = new Float32Array(n * 3)
      const nrm = new Int8Array(n * 4)
      const uv = new Uint16Array(n * 2)
      const tint = new Uint8Array(n * 4)
      const surf = new Uint8Array(n * 4)
      for (let i = 0; i < n; i++) {
        const o = i * 24
        pos[i * 3] = x + view.getUint16(o, true) * span[0]
        pos[i * 3 + 1] = y + view.getUint16(o + 2, true) * span[1]
        pos[i * 3 + 2] = z + view.getUint16(o + 4, true) * span[2]
        for (let a = 0; a < 3; a++) nrm[i * 4 + a] = view.getInt8(o + 8 + a)
        uv[i * 2] = view.getUint16(o + 12, true)
        uv[i * 2 + 1] = view.getUint16(o + 14, true)
        for (let a = 0; a < 4; a++) {
          tint[i * 4 + a] = raw[o + 16 + a]
          surf[i * 4 + a] = raw[o + 20 + a]
        }
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true))
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true))
      g.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true))
      g.setAttribute('surf', new THREE.BufferAttribute(surf, 4, false))
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(index.buffer), 1))
      return { geometry: g, solid: l.solid }
    })
    openBonnet(name, { parts: k.parts, lods })
    if (name === 'digger') freeArms({ parts: k.parts, lods })
    models.set(name, { box: k.box, parts: k.parts, lods, lamps: findLamps(lods[0].geometry) })
  }
  return { models, color, surface, glyphs: new THREE.Vector4(...head.glyphs) }
}
