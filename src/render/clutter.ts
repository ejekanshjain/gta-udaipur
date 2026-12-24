import * as THREE from 'three'
import { COVER, type World } from '../world/data'
import type { Ground } from '../world/ground'
import { onLandmark } from '../world/landmarks/clear'
import type { Occupancy } from '../world/occupancy'
import { hash, noise } from '../world/rand'
import { patch } from './shared'

const STEP = 1.15
const REACH = 26
const CAP = 1500

/** Chance of grass, share of it that is green, and chance of a stone, per land cover. */
const MIX: Record<number, [number, number, number]> = {
  [COVER.earth]: [0.42, 0.15, 0.12],
  [COVER.farm]: [0.6, 0.55, 0.03],
  [COVER.forest]: [0.6, 0.45, 0.14],
  [COVER.scrub]: [0.6, 0.18, 0.16],
  [COVER.rock]: [0.45, 0.15, 0.32],
  [COVER.park]: [0.75, 0.95, 0.01],
  [COVER.suburb]: [0.2, 0.35, 0.09],
  [COVER.airfield]: [0.8, 0.35, 0.02],
  [COVER.river]: [0.4, 0.6, 0.4]
}

/** Grass tufts and stones close to the player, laid out the same way on every visit. */
export class Clutter {
  readonly group = new THREE.Group()
  private readonly grass: THREE.InstancedMesh
  private readonly kind: THREE.InstancedBufferAttribute
  private readonly stones: THREE.InstancedMesh
  private readonly last = new THREE.Vector2(1e9, 0)
  /** Finished cells: position, scale, and type, or null when the cell is bare. */
  private readonly cells = new Map<number, Float32Array | null>()
  enabled = true

  constructor(
    private readonly w: World,
    private readonly ground: Ground,
    private readonly built: Occupancy,
    sheet: THREE.Texture,
    cells: Record<string, number>
  ) {
    const card = new THREE.PlaneGeometry(1, 0.62).translate(0, 0.29, 0)
    const quads = [0, 1.05, 2.1].map(a => card.clone().rotateY(a))
    const pos: number[] = []
    const uv: number[] = []
    const index: number[] = []
    quads.forEach((q, k) => {
      pos.push(...q.attributes.position.array)
      uv.push(...q.attributes.uv.array)
      for (const i of q.index?.array ?? []) index.push(i + k * 4)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3
      )
    )
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(CAP), 1)
    g.setAttribute('kind', this.kind)
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
    const [dry, green] = [cells.grassDry, cells.grassGreen]
    patch(m, 'grass', {
      rough: true,
      uniforms: { uLeaf: { value: sheet } },
      vertexHead: 'attribute float kind; varying vec2 vG; varying float vH;',
      vertex: /* glsl */ `
        float cell = kind > 0.5 ? ${green}.0 : ${dry}.0;
        vG = vec2((mod(cell, 4.0) + 0.01 + uv.x * 0.98) / 4.0, 1.0 - (floor(cell / 4.0) + 0.99 - uv.y * 0.98) / 4.0);
        vH = uv.y;
        float ph = instanceMatrix[3].x + instanceMatrix[3].z;
        transformed.x += sin(uTime * 2.1 + ph) * 0.05 * uv.y * uv.y;`,
      fragmentHead: 'uniform sampler2D uLeaf; varying vec2 vG; varying float vH;',
      map: /* glsl */ `
        vec4 t = texture2D(uLeaf, vG);
        if (t.a < 0.4) discard;
        diffuseColor.rgb = t.rgb * (0.6 + 0.5 * vH);`,
      normal: 'normal = normalize(vNormal);'
    })
    this.grass = new THREE.InstancedMesh(g, m, CAP)
    const rock = new THREE.IcosahedronGeometry(0.5, 1)
    const p = rock.attributes.position
    for (let i = 0; i < p.count; i++) {
      const k =
        0.72 +
        hash(Math.round(p.getX(i) * 50), Math.round(p.getY(i) * 50), Math.round(p.getZ(i) * 50)) *
          0.5
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.62, p.getZ(i) * k)
    }
    rock.computeVertexNormals()
    const s = new THREE.MeshLambertMaterial({ color: '#8d8172' })
    patch(s, 'stone')
    this.stones = new THREE.InstancedMesh(rock, s, 300)
    for (const q of [this.grass, this.stones]) {
      q.count = 0
      q.frustumCulled = false
      q.renderOrder = 1
      this.group.add(q)
    }
    this.stones.castShadow = true
  }

  /** Decides once what a cell holds. */
  private cell(i: number, j: number) {
    const key = (i + 65536) * 131072 + j + 65536
    const old = this.cells.get(key)
    if (old !== undefined) return old
    const x = (i + 0.15 + hash(i, j, 1) * 0.7) * STEP
    const z = (j + 0.15 + hash(i, j, 2) * 0.7) * STEP
    const mix = MIX[this.w.coverAt(x + (hash(i, j, 8) - 0.5) * 9, z + (hash(i, j, 9) - 0.5) * 9)]
    let out: Float32Array | null = null
    if (mix && this.w.shoreAt(x, z) > 0.5) {
      const r = hash(i, j, 3)
      const patchy = noise(x / 5, z / 5, 21)
      const grass = r < mix[0] * (0.25 + patchy * 1.3)
      const stone = !grass && r > 1 - mix[2]
      if ((grass || stone) && this.free(x, z)) {
        const y = this.ground.at(x, z)
        out = new Float32Array([
          x,
          y,
          z,
          grass ? 0.45 + hash(i, j, 4) * 0.75 : 0.1 + hash(i, j, 4) ** 3 * 0.65,
          hash(i, j, 5) * 6.28,
          grass ? (hash(i, j, 6) < mix[1] ? 1 : 0) : 2
        ])
      }
    }
    if (this.cells.size > 14000) this.cells.clear()
    this.cells.set(key, out)
    return out
  }

  private free(x: number, z: number) {
    const s = this.w.segmentsNear(x, z)
    for (let i = 0; i < s.length; i += 2) {
      const p = s[i + 1] * 2
      const ax = this.w.pts[p]
      const az = this.w.pts[p + 1]
      const dx = this.w.pts[p + 2] - ax
      const dz = this.w.pts[p + 3] - az
      const t = Math.max(
        0,
        Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))
      )
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < this.w.edgeWidth[s[i]] / 2 + 0.35)
        return false
    }
    return !onLandmark(x, z) && !this.built.blocked(x, z)
  }

  update(x: number, z: number, y: number) {
    this.group.visible = this.enabled && y - this.ground.at(x, z) < 45
    if (!this.group.visible || Math.hypot(this.last.x - x, this.last.y - z) < 2.5) return
    this.last.set(x, z)
    let n = 0
    let k = 0
    const gm = this.grass.instanceMatrix.array as Float32Array
    const sm = this.stones.instanceMatrix.array as Float32Array
    const i0 = Math.floor((x - REACH) / STEP)
    const i1 = Math.floor((x + REACH) / STEP)
    const j0 = Math.floor((z - REACH) / STEP)
    const j1 = Math.floor((z + REACH) / STEP)
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const c = this.cell(i, j)
        if (!c) continue
        const d = Math.hypot(c[0] - x, c[2] - z)
        if (d > REACH) continue
        // Tufts shrink towards the edge of the circle, so they grow in instead of popping.
        const s = c[3] * Math.min(1, (REACH - d) / 6)
        const grass = c[5] < 2
        if (grass ? n >= CAP : k >= 300) continue
        const m = grass ? gm : sm
        const o = (grass ? n : k) * 16
        const cs = Math.cos(c[4]) * s
        const sn = Math.sin(c[4]) * s
        m.fill(0, o, o + 16)
        m[o] = cs
        m[o + 2] = -sn
        m[o + 5] = s
        m[o + 8] = sn
        m[o + 10] = cs
        m[o + 12] = c[0]
        m[o + 13] = c[1] - (grass ? 0.02 : s * 0.12)
        m[o + 14] = c[2]
        m[o + 15] = 1
        if (grass) (this.kind.array as Float32Array)[n++] = c[5]
        else k++
      }
    this.grass.count = n
    this.stones.count = k
    this.grass.instanceMatrix.needsUpdate = true
    this.stones.instanceMatrix.needsUpdate = true
    this.kind.needsUpdate = true
  }
}
