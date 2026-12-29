import * as THREE from 'three'
import { bytes, file } from '../file'
import { patch } from '../render/shared'
import { loadTexture } from '../render/textures'
import { unpack } from './clips'
import { recolour, ribbons } from './look'
import { growStrands, type StrandData } from './strands'

/** What someone wears over their clothes. */
export interface GearSet {
  /** Piece names from the gear looks in tools/bake_people_looks.mjs, such as "safa" or "shades". */
  pieces: string[]
  /** Turban colour. Leave it out for the colours the cloth was painted in. */
  cloth?: string
  /** True when a turban covers the hair. */
  covered?: boolean
}

/** The strip at the top of the sheet that holds metal, beads, and glass. The rest is cloth. */
const STRIP = 0.036
/** Painted colour of each turban cloth, which recolouring starts from. */
const CLOTH: Record<string, string> = {
  mewari: '#c2202c',
  leheriya: '#d3392b',
  gwala: '#d3392b',
  safa: '#d8641a',
  amarshahi: '#a3151c'
}

/** Turbans, glasses, and jewellery that fit one hero. They share the bones of whoever wears them. */
export class Gear {
  private static readonly loaded = new Map<string, Promise<Gear>>()

  static load(id: string) {
    let g = Gear.loaded.get(id)
    if (!g) {
      g = Gear.fetch(id)
      // A failed download may work the next time someone gets dressed.
      g.catch(() => Gear.loaded.delete(id))
      Gear.loaded.set(id, g)
    }
    return g
  }

  private constructor(
    private readonly shape: THREE.BufferGeometry,
    private readonly index: Uint16Array,
    private readonly pieces: Record<string, [start: number, count: number]>,
    /** Hair above this plane hides under a turban. */
    readonly lid: THREE.Vector4,
    readonly material: THREE.MeshStandardMaterial,
    private readonly tint: { value: THREE.Matrix3 }
  ) {}

  private static async fetch(id: string) {
    const [res, map, mask] = await Promise.all([
      fetch(file(`people/${id}.bin`)),
      loadTexture(file(`people/${id}.webp`), t => {
        t.colorSpace = THREE.SRGBColorSpace
        t.anisotropy = 4
      }),
      loadTexture(file(`people/${id}.mask.webp`))
    ])
    if (!res.ok)
      throw new Error(`Loading ${id} failed with status ${res.status}, so turbans stay hidden.`)
    const { meta, array } = unpack<{
      pieces: Record<string, [number, number]>
      lid: [number, number, number, number]
    }>(await bytes(res))
    const g = new THREE.BufferGeometry()
    const surface = new THREE.InterleavedBuffer(array('nrm') as Int8Array, 4)
    g.setAttribute('position', new THREE.BufferAttribute(array('pos'), 4))
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(surface, 3, 0, true))
    g.setAttribute('ao', new THREE.InterleavedBufferAttribute(surface, 1, 3, true))
    g.setAttribute('uv', new THREE.BufferAttribute(array('uv'), 2, true))
    g.setAttribute('skinIndex', new THREE.BufferAttribute(array('si'), 4))
    g.setAttribute('skinWeight', new THREE.BufferAttribute(array('sw'), 4, true))
    const tint = { value: new THREE.Matrix3() }
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide })
    patch(m, 'gear', {
      open: 'body',
      fill: true,
      uniforms: { tMask: { value: mask }, uCloth: tint },
      vertexHead: 'attribute float ao; varying float vAo;',
      vertex: 'vAo = ao;',
      fragmentHead: 'varying float vAo; uniform sampler2D tMask; uniform mat3 uCloth;',
      map: `
        vec4 texel = texture2D(map, vMapUv);
        texel.rgb = max(vec3(0.0), mix(texel.rgb, uCloth * texel.rgb, texture2D(tMask, vMapUv).b));
        texel.rgb *= mix(0.42, 1.0, smoothstep(0.1, 0.95, vAo));
        diffuseColor *= texel;`,
      normal: `#include <normal_fragment_maps>
        if (vMapUv.y < ${STRIP}) {
          bool gold = texel.r > texel.b * 2.4;
          roughnessFactor = gold ? 0.28 : 0.12;
          metalnessFactor = gold ? 0.75 : 0.0;
        } else {
          // Cloth: prints and folds stand out a little, and loose fibres catch the light at the edges, as on the wearer.
          float relief = dot(texel.rgb, vec3(0.3, 0.59, 0.11));
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1) * faceDirection;
          vec2 dh = vec2(dFdx(relief), dFdy(relief)) * 0.0022;
          normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
          float fuzz = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          diffuseColor.rgb *= 1.0 + 0.55 * fuzz * fuzz * fuzz;
          roughnessFactor = 0.94;
        }`
    })
    return new Gear(
      g,
      array('index') as Uint16Array,
      meta.pieces,
      new THREE.Vector4(...meta.lid),
      m,
      tint
    )
  }

  /** One geometry with the chosen pieces, so a full set costs a single draw call. */
  assemble(set: GearSet) {
    const list = set.pieces.flatMap(p => (this.pieces[p] ? [p] : []))
    const index = new Uint16Array(list.reduce((n, p) => n + this.pieces[p][1], 0))
    let to = 0
    for (const p of list) {
      const [at, count] = this.pieces[p]
      index.set(this.index.subarray(at, at + count), to)
      to += count
    }
    const cloth = list.find(p => CLOTH[p])
    recolour(this.tint.value, cloth && CLOTH[cloth], set.cloth)
    const g = new THREE.BufferGeometry()
    for (const [k, v] of Object.entries(this.shape.attributes)) g.setAttribute(k, v)
    g.setIndex(new THREE.BufferAttribute(index, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3)
    return g
  }
}

const BARE = {
  index: new Uint16Array(0),
  pos: new Int16Array(0),
  nrm: new Int8Array(0),
  uv: new Uint16Array(0),
  si: new Uint8Array(0),
  sw: new Uint8Array(0)
}
/** Dark and pale hair of each dye. Black keeps the painted colours. */
const DYE: Record<string, [string, string]> = {
  henna: ['#4a1a08', '#8a3a14'],
  grey: ['#6a6763', '#cfcac2']
}

/** Haircuts and beards from the barber, grown on one hero's head. */
export class Cuts {
  private static readonly loaded = new Map<string, Promise<Cuts>>()
  private readonly grown = new Map<string, THREE.BufferGeometry>()

  static load(id: string) {
    let c = Cuts.loaded.get(id)
    if (!c) {
      c = fetch(file(`people/${id}.bin`)).then(async r => {
        if (!r.ok)
          throw new Error(
            `Loading ${id} failed with status ${r.status}, so the hair stays as it was.`
          )
        const { meta, array } = unpack<{ tones: [string, string][] }>(await bytes(r))
        return new Cuts(meta.tones, array)
      })
      c.catch(() => Cuts.loaded.delete(id))
      Cuts.loaded.set(id, c)
    }
    return c
  }

  private constructor(
    private readonly tones: [string, string][],
    private readonly array: (name: string) => ArrayLike<number>
  ) {}

  /** The strands of one haircut and one beard as a single shape. */
  style(scalp: string, face: string, dye: string) {
    const key = `${scalp}|${face}|${dye}`
    let g = this.grown.get(key)
    if (g) return g
    const join = <T extends Uint8Array | Int16Array | Int8Array>(
      make: new (n: number) => T,
      name: string
    ) => {
      const parts = [scalp, face].map(s => this.array(`${s}_hair_${name}`))
      const out = new make(parts[0].length + parts[1].length)
      out.set(parts[0])
      out.set(parts[1], parts[0].length)
      return out
    }
    const strands: StrandData = {
      card: join(Uint8Array, 'card'),
      at: join(Int16Array, 'at'),
      dir: join(Int8Array, 'dir'),
      bone: join(Uint8Array, 'bone'),
      tones: this.tones.map((t, i) => (i !== 2 && DYE[dye]) || t)
    }
    g = ribbons(growStrands(strands, BARE))
    this.grown.set(key, g)
    return g
  }
}
