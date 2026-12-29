import * as THREE from 'three'
import { file } from '../file'
import { random } from '../world/rand'
import { TREE, TREE_STRIDE } from '../world/tile'
import { solid } from './shadows'
import { patch } from './shared'

const KINDS = Object.keys(TREE).length
/** Leaf cells per side of the texture sheet. */
const GRID = 4

interface Model {
  height: number
  half: number
  at: [number, number]
  mid: [number, number, number]
  card: number
  cards: [number, number, number][]
  wood: { bough: boolean; pos: number[]; nrm: number[]; uv: number[]; index: number[] }[]
}

interface TreeFile {
  cells: Record<string, number>
  models: Record<string, Model>
}

/** Collects leaf cards and wood for one species. */
class TreeShape {
  private readonly pos: number[] = []
  private readonly nrm: number[] = []
  private readonly uv: number[] = []
  /** Tint in rgb, and 1 for leaves or 0 for wood in w. */
  private readonly col: number[] = []
  private readonly index: number[] = []

  /** Adds a square leaf card facing n, lit as part of the whole crown through the soft normal. */
  card(
    c: THREE.Vector3,
    n: THREE.Vector3,
    up: THREE.Vector3,
    w: number,
    h: number,
    cell: number,
    tint: THREE.Color,
    soft: THREE.Vector3,
    bright: number
  ) {
    const s = new THREE.Vector3().crossVectors(up, n).normalize()
    const u = new THREE.Vector3().crossVectors(n, s).normalize()
    const i = this.pos.length / 3
    const e = 0.004
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ]) {
      this.pos.push(
        c.x + s.x * a * w + u.x * b * h,
        c.y + s.y * a * w + u.y * b * h,
        c.z + s.z * a * w + u.z * b * h
      )
      this.nrm.push(soft.x, soft.y, soft.z)
      this.uv.push(
        ((cell % GRID) + THREE.MathUtils.clamp(a * 0.5 + 0.5, e, 1 - e)) / GRID,
        1 - (Math.floor(cell / GRID) + THREE.MathUtils.clamp(0.5 - b * 0.5, e, 1 - e)) / GRID
      )
      this.col.push(tint.r * bright, tint.g * bright, tint.b * bright, 1)
    }
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  /** Adds scanned wood. corner is the bark tile's position in the sheet, 0 to 3. */
  wood(m: Model, scale: number, cell: number, corner: number, boughs: boolean) {
    for (const p of m.wood) {
      if (p.bough && !boughs) continue
      const i0 = this.pos.length / 3
      for (let i = 0; i < p.pos.length; i += 3) {
        this.pos.push(
          (p.pos[i] - m.at[0]) * scale,
          p.pos[i + 1] * scale,
          (p.pos[i + 2] - m.at[1]) * scale
        )
        this.nrm.push(p.nrm[i], p.nrm[i + 1], p.nrm[i + 2])
        const j = (i / 3) * 2
        this.uv.push(
          ((cell % GRID) + ((corner % 2) + 0.02 + p.uv[j] * 0.96) / 2) / GRID,
          1 -
            (Math.floor(cell / GRID) + (Math.floor(corner / 2) + 0.02 + p.uv[j + 1] * 0.96) / 2) /
              GRID
        )
        // The last number marks leaves with 1. Boughs get a little, so that they fade near the camera too.
        const k = p.bough ? 0.8 : 1
        this.col.push(k, k, k, p.bough ? 0.25 : 0)
      }
      for (const v of p.index) this.index.push(i0 + v)
    }
  }

  tube(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, cell: number, seg = 8) {
    const i0 = this.pos.length / 3
    for (const [p, r, v] of [
      [a, r0, 0.02],
      [b, r1, 0.98]
    ] as const)
      for (let i = 0; i <= seg; i++) {
        const q = (i / seg) * Math.PI * 2
        this.pos.push(p.x + Math.cos(q) * r, p.y, p.z + Math.sin(q) * r)
        this.nrm.push(Math.cos(q), 0, Math.sin(q))
        this.uv.push(
          ((cell % GRID) + 0.02 + (i / seg) * 0.96) / GRID,
          1 - (Math.floor(cell / GRID) + v) / GRID
        )
        this.col.push(1, 1, 1, 0)
      }
    for (let i = 0; i < seg; i++)
      this.index.push(
        i0 + i,
        i0 + i + seg + 1,
        i0 + i + 1,
        i0 + i + 1,
        i0 + i + seg + 1,
        i0 + i + seg + 2
      )
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('leaf', new THREE.Float32BufferAttribute(this.col, 4))
    g.setIndex(this.index)
    return g
  }
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Hangs leaf cards at the cluster centres found in the scan. */
function crown(
  t: TreeShape,
  m: Model,
  scale: number,
  cells: number[],
  tint: string,
  r: () => number,
  size = 1.12
) {
  const c = new THREE.Color(tint)
  const mid = v3((m.mid[0] - m.at[0]) * scale, m.mid[1] * scale, (m.mid[2] - m.at[1]) * scale)
  let reach = 0
  for (const k of m.cards)
    reach = Math.max(reach, Math.hypot(k[0] - m.mid[0], k[1] - m.mid[1], k[2] - m.mid[2]) * scale)
  m.cards.forEach((k, i) => {
    const p = v3((k[0] - m.at[0]) * scale, k[1] * scale, (k[2] - m.at[1]) * scale)
    const d = p.clone().sub(mid)
    const depth = Math.min(1, d.length() / reach)
    d.normalize()
    const soft = v3(d.x, d.y * 0.65 + 0.5, d.z).normalize()
    // Each cluster is two cards at an angle, so the crown keeps volume from every side.
    for (let q = 0; q < 2; q++) {
      const a = r() * Math.PI + q * 1.5
      const n = v3(Math.cos(a), (r() - 0.3) * 0.9, Math.sin(a)).normalize()
      const s = m.card * scale * size * (0.85 + r() * 0.3)
      const bright =
        (0.3 + 0.7 * depth * depth) * (0.82 + 0.26 * Math.max(0, d.y)) * (0.92 + r() * 0.16)
      t.card(p, n, v3(0, 1, 0), s, s, cells[(i + q) % cells.length], c, soft, bright)
    }
  })
}

/** Thin stems from the foot of a bush into its leaves. The scanned ones are flat scraps that read as brown shards. */
function stems(t: TreeShape, m: Model, scale: number, cell: number) {
  for (let i = 0; i < m.cards.length; i += 3) {
    const [x, y, z] = m.cards[i]
    const a = i * 2.4
    t.tube(
      v3(Math.cos(a) * 0.06 * scale, -0.15, Math.sin(a) * 0.06 * scale),
      v3((x - m.at[0]) * scale, y * scale, (z - m.at[1]) * scale),
      0.028 * scale,
      0.01 * scale,
      cell,
      5
    )
  }
}

function buildTree(kind: number, f: TreeFile) {
  const t = new TreeShape()
  const r = random(kind * 97 + 11)
  const { cells, models: m } = f
  const bark = cells.bark
  const up = v3(0, 1, 0)
  switch (kind) {
    case TREE.neem:
      t.wood(m.tree_small_02, 2.0, bark, 0, true)
      crown(t, m.tree_small_02, 2.0, [cells.tree_small_020, cells.tree_small_021], '#ffffff', r)
      break
    case TREE.acacia:
      t.wood(m.island_tree_02, 1.55, bark, 3, true)
      crown(t, m.island_tree_02, 1.55, [cells.island_tree_020], '#f2f0d8', r)
      break
    case TREE.fig:
      t.wood(m.island_tree_01, 1.75, bark, 2, true)
      crown(t, m.island_tree_01, 1.75, [cells.island_tree_010, cells.island_tree_011], '#ffffff', r)
      break
    case TREE.banyan:
      t.wood(m.jacaranda_tree, 0.72, bark, 1, true)
      crown(
        t,
        m.jacaranda_tree,
        0.72,
        [cells.jacaranda_tree0, cells.jacaranda_tree1],
        '#ffffff',
        r,
        1.2
      )
      break
    case TREE.palm: {
      // Royal palms, the signature of Fateh Sagar and Jag Mandir.
      const top = v3(0.25, 9.6, 0.1)
      t.tube(v3(0, -0.2, 0), v3(0.1, 4.2, 0.02), 0.24, 0.28, cells.palm)
      t.tube(v3(0.1, 4.2, 0.02), top, 0.28, 0.15, cells.palm)
      for (let i = 0; i < 24; i++) {
        const a = i * 2.39996
        const lift = 0.95 - (i / 24) * 1.5
        const d = v3(Math.cos(a), lift, Math.sin(a)).normalize()
        const n = v3(-d.x * d.y, 1 - d.y * d.y, -d.z * d.y).normalize()
        const c = top.clone().addScaledVector(d, 1.75)
        const side = new THREE.Vector3().crossVectors(d, n).negate()
        t.card(
          c,
          n,
          side,
          1.8,
          0.95,
          cells.frond,
          new THREE.Color('#ffffff'),
          v3(d.x * 0.45, 0.85, d.z * 0.45).normalize(),
          0.8 + r() * 0.3
        )
      }
      break
    }
    case TREE.ashoka: {
      // False ashoka: a narrow spindle of hanging leaves from knee height up to a pointed tip.
      const h = 10.4
      const tint = new THREE.Color('#ffffff')
      t.tube(v3(0, -0.2, 0), v3(0, h - 0.8, 0), 0.13, 0.03, cells.palm, 6)
      const rows = 13
      for (let i = 0; i < rows * 4; i++) {
        const row = Math.floor(i / 4)
        const k = row / (rows - 1)
        const a = ((i % 4) / 4) * Math.PI * 2 + row * 0.83 + r() * 0.4
        // Nearly straight for two thirds of its height, then a long taper, with whorls that stand out unevenly.
        const w =
          (k < 0.12 ? 0.62 + k * 2 : 0.86 * (1 - ((k - 0.12) / 0.88) ** 2.2) + 0.13) *
          (0.9 + r() * 0.2)
        const d = v3(Math.cos(a), 0, Math.sin(a))
        // Each card hangs on the outside of the column and leans out at its foot, over the row below.
        t.card(
          v3(d.x * w * 0.5, 1.15 + k * (h - 1.75), d.z * w * 0.5),
          v3(d.x, 0.2, d.z).normalize(),
          up,
          w * 0.98,
          0.82 - k * 0.12,
          cells.ashoka,
          tint,
          v3(d.x, 0.35, d.z).normalize(),
          0.8 + k * 0.25 + r() * 0.14
        )
      }
      break
    }
    case TREE.bush:
      stems(t, m.searsia_lucida, 0.85, bark)
      crown(
        t,
        m.searsia_lucida,
        0.85,
        [cells.searsia_lucida0, cells.searsia_lucida1],
        '#eef2d8',
        r,
        1.0
      )
      break
    case TREE.flower:
      stems(t, m.searsia_lucida, 1.25, bark)
      crown(
        t,
        m.searsia_lucida,
        1.25,
        [cells.searsia_lucida0, cells.blossom, cells.blossom],
        '#ffffff',
        r,
        1.0
      )
      break
    default:
      stems(t, m.searsia_lucida, 0.6, bark)
      crown(t, m.searsia_lucida, 0.6, [cells.searsia_lucida1], '#f0d8a0', r, 0.9)
  }
  return t.geometry()
}

/** Smaller copies of a cut-out lose their thin parts, which makes far leaves sparkle. This wins the coverage back. */
const cover = (uv: string, w: number, h: number) => /* glsl */ `
// Reads a sharper copy than the distance asks for. A soft one closes the gaps between leaves, and crowns turn into blobs.
#define SHARP 1.4
vec2 texels = vec2(${w}.0, ${h}.0) * max(fwidth(${uv}), vec2(1e-6));
float keep = 1.0 + 0.12 * max(0.0, log2(max(texels.x, texels.y)) - SHARP);`

const LEAF_MAP = /* glsl */ `
${cover('vUvLeaf', 2048, 2048)}
vec4 leaf = texture2D(uLeaf, vUvLeaf, -SHARP);
leaf.a *= keep;
if (vLeaf.w > 0.5 && leaf.a < 0.38) discard;
// Dust and dry air leave Udaipur's leaves a dark green that leans blue, not lime.
diffuseColor.rgb = mix(vec3(dot(leaf.rgb, vec3(0.3, 0.59, 0.11))), leaf.rgb, 0.8) * vLeaf.rgb * mix(vec3(1.0), vec3(0.6, 0.68, 0.72), vLeaf.w);`

/**
 * Leaves right in front of the camera thin out, so a branch never blocks the view. They are gone over most of that
 * distance and speckled only in the last quarter, or half-open leaves lie like noise over the houses behind them.
 * Behind a lorry the camera stands far back, so leaves between it and the lorry open up as well. A trunk or branch
 * between the lens and the hero opens the same way, so no bark fills the picture.
 */
const NEAR_FADE = /* glsl */ `
vec3 toLeaf = vWorld - cameraPosition;
float close = length(toLeaf);
float ahead = dot(toLeaf, vec3(-viewMatrix[0][2], -viewMatrix[1][2], -viewMatrix[2][2]));
float open = mix(5.0, max(5.0, uSubject), smoothstep(0.82, 0.92, ahead / close));
// Wood opens as the things of the street do: right at the lens, and on the line to whoever the camera follows.
if (vLeaf.w <= 0.2 ? opened(lensGap(vWorld, 0.8, uOpen.w, uOpenEnd.x)) : close < open && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(open * 0.72, open, close)) discard;`

/** Pixels of one species in the sheet of distant trees. */
const CARD = { w: 512, h: 640 }

/** Instanced trees: scanned leaf clusters close by, and lit billboards further out. */
export class Vegetation {
  readonly group = new THREE.Group()
  private readonly near: THREE.InstancedMesh[] = []
  private readonly far: THREE.InstancedMesh
  private readonly farKind: THREE.InstancedBufferAttribute
  private readonly nearCap = 420
  private readonly size: [number, number][]
  private readonly last = new THREE.Vector3(1e9, 0, 0)
  nearRange = 105
  farRange = 1500
  dirty = true
  /** The leaf texture sheet and where each plant sits in it, shared with the ground clutter. */
  readonly sheet: THREE.Texture
  readonly cells: Record<string, number>

  static async load(renderer: THREE.WebGLRenderer) {
    const [trees, leaf] = await Promise.all([
      fetch(file('trees/trees.json')).then(r => r.json() as Promise<TreeFile>),
      new THREE.TextureLoader().loadAsync(file('trees/leaves.webp'))
    ])
    leaf.colorSpace = THREE.SRGBColorSpace
    leaf.anisotropy = 4
    return new Vegetation(renderer, trees, leaf)
  }

  private constructor(
    renderer: THREE.WebGLRenderer,
    trees: TreeFile,
    leaf: THREE.Texture,
    private readonly farCap = 26000
  ) {
    this.sheet = leaf
    this.cells = trees.cells
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
    patch(mat, 'leaf', {
      uniforms: { uLeaf: { value: leaf } },
      vertexHead: 'attribute vec4 leaf; varying vec2 vUvLeaf; varying vec4 vLeaf;',
      vertex: /* glsl */ `
        vUvLeaf = uv; vLeaf = leaf;
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z;
          float sw = max(position.y - 1.5, 0.0) * 0.011;
          transformed.x += sin(uTime * 1.3 + ph + position.y * 0.4) * sw + leaf.w * sin(uTime * 3.7 + position.x * 3.0 + ph) * 0.02;
          transformed.z += cos(uTime * 1.1 + ph + position.x * 0.5) * sw;
        #endif`,
      fragmentHead:
        'uniform sampler2D uLeaf; uniform float uSubject; varying vec2 vUvLeaf; varying vec4 vLeaf;',
      rough: true,
      map: LEAF_MAP + NEAR_FADE,
      // Light passes through leaves, so both sides shade from the crown's outward normal.
      normal: 'if (vLeaf.w > 0.5) normal = normalize(vNormal);',
      emissive: /* glsl */ `
        float through = pow(max(dot(normalize(vWorld - cameraPosition), uSunDir), 0.0), 3.0);
        totalEmissiveRadiance += vLeaf.w * diffuseColor.rgb * uSunColor * vec3(0.95, 1.0, 0.4) * through * 0.1 * sunShade;`
    })
    // Shadow passes overwrite a depth material's map, so the leaf cut-out uses its own uniform.
    const depth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      side: THREE.DoubleSide
    })
    depth.onBeforeCompile = s => {
      s.uniforms.uLeaf = { value: leaf }
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec4 leaf; varying vec2 vUvLeaf; varying float vCut;'
        )
        .replace(
          '#include <project_vertex>',
          'vUvLeaf = uv; vCut = leaf.w;\n#include <project_vertex>'
        )
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform sampler2D uLeaf; varying vec2 vUvLeaf; varying float vCut;'
        )
        .replace(
          '#include <map_fragment>',
          'if (vCut > 0.5 && texture2D(uLeaf, vUvLeaf).a < 0.38) discard;'
        )
    }
    const shapes = Array.from({ length: KINDS }, (_, k) => buildTree(k, trees))
    this.size = shapes.map(g => {
      g.computeBoundingBox()
      const b = g.boundingBox as THREE.Box3
      return [Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z) * 1.02, b.max.y * 1.01]
    })
    for (const g of shapes) {
      const m = new THREE.InstancedMesh(g, mat, this.nearCap)
      m.count = 0
      m.frustumCulled = false
      solid(m, true, false)
      // Leaves overlap many times over, so they draw after the walls that hide most of them.
      m.renderOrder = 1
      m.customDepthMaterial = depth
      this.near.push(m)
      this.group.add(m)
    }
    const sheet = this.bake(renderer, shapes, leaf)
    const quad = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0)
    this.farKind = new THREE.InstancedBufferAttribute(new Float32Array(farCap), 1)
    this.farKind.setUsage(THREE.DynamicDrawUsage)
    quad.setAttribute('kind', this.farKind)
    const board = new THREE.MeshLambertMaterial()
    patch(board, 'board', {
      rough: true,
      uniforms: { uSheet: { value: sheet } },
      vertexHead:
        'attribute float kind; varying vec2 vSheet; varying float vRnd; varying float vAcross;',
      vertex: /* glsl */ `
        vec3 at = instanceMatrix[3].xyz;
        vRnd = fract(at.x * 0.37 + at.z * 0.73);
        // Half of the trees show a mirrored view, which hides repetition.
        float flip = step(0.5, fract(vRnd * 7.0));
        vSheet = vec2((kind + mix(uv.x, 1.0 - uv.x, flip)) / ${KINDS}.0, uv.y);
        vAcross = position.x;
        // Turn the card to face the camera about its trunk.
        vec2 to = normalize(cameraPosition.xz - (modelMatrix * vec4(at, 1.0)).xz);
        transformed = vec3(position.x * to.y, position.y, -position.x * to.x);`,
      fragmentHead:
        'uniform sampler2D uSheet; varying vec2 vSheet; varying float vRnd; varying float vAcross;',
      map: /* glsl */ `
        ${cover('vSheet', CARD.w * KINDS, CARD.h)}
        vec4 s = texture2D(uSheet, vSheet, -SHARP);
        if (s.a * keep < 0.38) discard;
        diffuseColor.rgb = s.rgb / max(s.a, 0.6) * (0.86 + vRnd * 0.28);`,
      // Bend the flat card's normal into a rounded crown, so sun and shade sides differ.
      normal:
        'normal = normalize(vec3(vAcross * 0.75, 0.0, 0.62) + mat3(viewMatrix) * vec3(0.0, 0.42 + vSheet.y * 0.35, 0.0));'
    })
    this.far = new THREE.InstancedMesh(quad, board, farCap)
    this.far.count = 0
    this.far.frustumCulled = false
    solid(this.far, false, false)
    this.far.renderOrder = 1
    this.far.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.group.add(this.far)
  }

  /** Draws each species once into a sheet, so distant copies match the near models. */
  private bake(renderer: THREE.WebGLRenderer, shapes: THREE.BufferGeometry[], leaf: THREE.Texture) {
    const { w: W, h: H } = CARD
    // Drawn larger than it shows, because its smaller copies keep the gaps between leaves that make an edge ragged.
    const rt = new THREE.WebGLRenderTarget(W * KINDS, H, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter
    })
    const mat = new THREE.ShaderMaterial({
      uniforms: { uLeaf: { value: leaf } },
      vertexShader:
        'attribute vec4 leaf; varying vec2 vUvLeaf; varying vec4 vLeaf; varying vec3 vN; void main() { vUvLeaf = uv; vLeaf = leaf; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uLeaf; varying vec2 vUvLeaf; varying vec4 vLeaf; varying vec3 vN; void main() { vec4 diffuseColor = vec4(1.0); ${LEAF_MAP} // Leaves shade each other, so the crown darkens towards its underside and its middle.
        float open = clamp(0.35 + 0.75 * vN.y, 0.0, 1.0) * smoothstep(0.2, 1.0, vLeaf.g);
        gl_FragColor = vec4(diffuseColor.rgb * mix(1.0, 0.45 + 0.75 * open, vLeaf.w), 1.0); }`,
      side: THREE.DoubleSide
    })
    const scene = new THREE.Scene()
    const cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 80)
    const mesh = new THREE.Mesh(shapes[0], mat)
    mesh.frustumCulled = false
    scene.add(mesh)
    const old = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    const auto = renderer.autoClear
    renderer.autoClear = false
    rt.scissorTest = true
    shapes.forEach((g, k) => {
      const [w, h] = this.size[k]
      cam.left = -w
      cam.right = w
      cam.top = h
      cam.bottom = 0
      cam.position.set(0, 0, 40)
      cam.updateProjectionMatrix()
      mesh.geometry = g
      rt.viewport.set(k * W, 0, W, H)
      rt.scissor.set(k * W, 0, W, H)
      renderer.setRenderTarget(rt)
      renderer.clear()
      renderer.render(scene, cam)
    })
    renderer.setRenderTarget(null)
    renderer.autoClear = auto
    renderer.setClearAlpha(old)
    return rt.texture
  }

  /** Sorts trees into near and far sets when you have moved or new tiles have arrived. */
  update(eye: THREE.Vector3, tiles: Iterable<Float32Array>) {
    if (!this.dirty && this.last.distanceToSquared(eye) < 100) return
    this.dirty = false
    this.last.copy(eye)
    const n = COUNT.fill(0)
    let f = 0
    const near2 = this.nearRange ** 2
    const far2 = this.farRange ** 2
    const fm = this.far.instanceMatrix.array as Float32Array
    const fk = this.farKind.array as Float32Array
    for (const t of tiles)
      for (let i = 0; i < t.length; i += TREE_STRIDE) {
        const k = t[i]
        const x = t[i + 1]
        const z = t[i + 3]
        const d = (x - eye.x) ** 2 + (z - eye.z) ** 2
        const s = t[i + 4]
        const small = k === TREE.bush || k === TREE.dry || k === TREE.flower
        if (d < (small ? near2 * 0.4 : near2) && n[k] < this.nearCap) {
          const a = t[i + 5]
          const c = Math.cos(a) * s
          const q = Math.sin(a) * s
          const m = this.near[k].instanceMatrix.array as Float32Array
          const o = n[k]++ * 16
          m.fill(0, o, o + 16)
          m[o] = c
          m[o + 2] = -q
          m[o + 5] = s
          m[o + 8] = q
          m[o + 10] = c
          m[o + 12] = x
          m[o + 13] = t[i + 2]
          m[o + 14] = z
          m[o + 15] = 1
        } else if (d < (small ? far2 * 0.05 : far2) && f < this.farCap) {
          const o = f * 16
          const [w, h] = this.size[k]
          fm.fill(0, o, o + 16)
          fm[o] = w * s
          fm[o + 5] = h * s
          fm[o + 10] = w * s
          fm[o + 12] = x
          fm[o + 13] = t[i + 2]
          fm[o + 14] = z
          fm[o + 15] = 1
          fk[f++] = k
        }
      }
    for (let k = 0; k < KINDS; k++) {
      const m = this.near[k]
      m.count = n[k]
      m.visible = n[k] > 0
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, n[k] * 16)
      m.instanceMatrix.needsUpdate = true
    }
    this.far.count = f
    this.far.instanceMatrix.clearUpdateRanges()
    this.far.instanceMatrix.addUpdateRange(0, f * 16)
    this.far.instanceMatrix.needsUpdate = true
    this.farKind.clearUpdateRanges()
    this.farKind.addUpdateRange(0, f)
    this.farKind.needsUpdate = true
  }
}

const COUNT = new Int32Array(KINDS)
