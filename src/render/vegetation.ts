import * as THREE from 'three'
import { random } from '../world/rand'
import { TREE, TREE_STRIDE } from '../world/tile'
import { patch } from './shared'

const KINDS = Object.keys(TREE).length

/** Paints a sprig of leaves with a transparent background. */
function leafTexture() {
  const S = 512
  const c = new OffscreenCanvas(S, S)
  const g = c.getContext('2d')
  if (!g) throw new Error('The browser refused a 2D canvas. Trees can’t be drawn.')
  const half = S / 2
  const r = random(5)
  const sprig = (
    cx: number,
    cy: number,
    n: number,
    len: number,
    wid: number,
    tone: () => string
  ) => {
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2
      const d = Math.sqrt(r()) * half * 0.8
      g.save()
      g.translate(cx + Math.cos(a) * d, cy + Math.sin(a) * d)
      g.rotate(a + (r() - 0.5) * 2)
      g.fillStyle = tone()
      g.beginPath()
      g.ellipse(0, 0, len * (0.7 + r() * 0.6), wid * (0.7 + r() * 0.6), 0, 0, Math.PI * 2)
      g.fill()
      g.restore()
    }
  }
  const mono = (lo: number, hi: number) => () => {
    const v = lo + r() * (hi - lo)
    return `rgb(${v},${v},${v})`
  }
  // Four cells: broad leaves, fine leaves, palm frond, blossom.
  sprig(half / 2, half / 2, 230, 11, 5.5, mono(90, 235))
  sprig(half * 1.5, half / 2, 420, 8, 2.4, mono(100, 235))
  g.save()
  g.beginPath()
  g.rect(0, half, half, half)
  g.clip()
  g.strokeStyle = 'rgb(190,180,150)'
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(4, half * 1.5)
  g.lineTo(half - 4, half * 1.5)
  g.stroke()
  for (let i = 0; i < 64; i++) {
    const x = 8 + (i / 64) * (half - 20)
    const l = 105 * Math.sin(((i + 6) / 72) * Math.PI) ** 0.6
    for (const s of [-1, 1]) {
      const v = 110 + r() * 110
      g.strokeStyle = `rgb(${v},${v},${v})`
      g.lineWidth = 4.2
      g.beginPath()
      g.moveTo(x, half * 1.5)
      g.quadraticCurveTo(x + 16, half * 1.5 + s * l * 0.6, x + 30, half * 1.5 + s * l)
      g.stroke()
    }
  }
  g.restore()
  sprig(half * 1.5, half * 1.5, 260, 9, 6, mono(150, 255))
  // Bleed colour into clear pixels so mipmaps don't darken leaf edges.
  const d = g.getImageData(0, 0, S, S)
  for (let i = 0; i < d.data.length; i += 4)
    if (d.data[i + 3] < 8) d.data[i] = d.data[i + 1] = d.data[i + 2] = 150
  const t = new THREE.DataTexture(new Uint8Array(d.data.buffer), S, S)
  t.colorSpace = THREE.SRGBColorSpace
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

/** Collects leaf cards and bark tubes for one species. */
class TreeShape {
  pos: number[] = []
  nrm: number[] = []
  uv: number[] = []
  col: number[] = []
  index: number[] = []

  /** cell picks a quarter of the leaf texture, or -1 for bark. */
  card(
    c: THREE.Vector3,
    n: THREE.Vector3,
    up: THREE.Vector3,
    w: number,
    h: number,
    cell: number,
    color: THREE.Color,
    shadeN: THREE.Vector3,
    bright: number
  ) {
    const s = new THREE.Vector3().crossVectors(up, n).normalize()
    const u = new THREE.Vector3().crossVectors(n, s).normalize()
    const i = this.pos.length / 3
    const ox = (cell % 2) * 0.5
    const oy = Math.floor(cell / 2) * 0.5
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
      this.nrm.push(shadeN.x, shadeN.y, shadeN.z)
      this.uv.push(ox + (a * 0.5 + 0.5) * 0.496 + 0.002, oy + (b * 0.5 + 0.5) * 0.496 + 0.002)
      this.col.push(color.r * bright, color.g * bright, color.b * bright)
    }
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  trunk(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, color: THREE.Color, seg = 6) {
    const d = new THREE.Vector3().subVectors(b, a).normalize()
    const s = new THREE.Vector3(1, 0, 0).cross(d)
    if (s.lengthSq() < 0.01) s.set(0, 0, 1)
    s.normalize()
    const t = new THREE.Vector3().crossVectors(d, s)
    const i0 = this.pos.length / 3
    for (const [p, r, k] of [
      [a, r0, 0.62],
      [b, r1, 0.9]
    ] as const)
      for (let i = 0; i <= seg; i++) {
        const q = (i / seg) * Math.PI * 2
        const n = new THREE.Vector3()
          .addScaledVector(s, Math.cos(q))
          .addScaledVector(t, Math.sin(q))
        this.pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r)
        this.nrm.push(n.x, n.y, n.z)
        this.uv.push(-1, 0)
        this.col.push(color.r * k, color.g * k, color.b * k)
      }
    for (let i = 0; i < seg; i++)
      this.index.push(
        i0 + i,
        i0 + i + 1,
        i0 + i + seg + 1,
        i0 + i + 1,
        i0 + i + seg + 2,
        i0 + i + seg + 1
      )
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.index)
    return g
  }
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Leaf clusters spread through an ellipsoid. */
function crown(
  t: TreeShape,
  r: () => number,
  c: THREE.Vector3,
  rx: number,
  ry: number,
  n: number,
  size: number,
  cell: number,
  color: string,
  flat = 0
) {
  const base = new THREE.Color(color)
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 1.75
    const q = Math.sqrt(Math.max(0, 1 - y * y))
    const a = i * 2.39996 + r() * 0.5
    const k = 0.55 + r() * 0.42
    const d = v3(Math.cos(a) * q, y, Math.sin(a) * q)
    const p = v3(c.x + d.x * rx * k, c.y + d.y * ry * k, c.z + d.z * rx * k)
    const n0 = v3(
      d.x + (r() - 0.5) * 0.9,
      d.y * 0.6 + flat + (r() - 0.5) * 0.7,
      d.z + (r() - 0.5) * 0.9
    ).normalize()
    const s = size * (0.75 + r() * 0.5)
    // Lower and inner leaves sit in the crown's own shade.
    const bright =
      (0.5 + 0.5 * Math.max(0, d.y * 0.6 + 0.45)) * (0.7 + 0.3 * k) * (0.85 + r() * 0.3)
    t.card(
      p,
      n0,
      Math.abs(n0.y) > 0.9 ? v3(1, 0, 0) : v3(0, 1, 0),
      s,
      s,
      cell,
      base,
      v3(d.x, Math.abs(d.y) * 0.7 + 0.45, d.z).normalize(),
      bright
    )
  }
}

function buildTree(kind: number) {
  const t = new TreeShape()
  const r = random(kind * 97 + 11)
  const bark = new THREE.Color('#8a7358').convertSRGBToLinear()
  const o = v3(0, 0, 0)
  const boughs = (h: number, spread: number, n: number, r0: number) => {
    t.trunk(o, v3(0.15, h, 0.1), r0, r0 * 0.62, bark, 7)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r()
      t.trunk(
        v3(0.1, h * 0.92, 0.06),
        v3(Math.cos(a) * spread, h + spread * 0.8 + r(), Math.sin(a) * spread),
        r0 * 0.5,
        r0 * 0.16,
        bark,
        5
      )
    }
  }
  switch (kind) {
    case TREE.neem:
      boughs(2.6, 2, 5, 0.26)
      crown(t, r, v3(0, 6, 0), 3.6, 2.9, 58, 1.35, 1, '#6f9440')
      break
    case TREE.acacia:
      boughs(1.9, 1.7, 5, 0.17)
      crown(t, r, v3(0, 4.2, 0), 3.0, 1.35, 34, 1.15, 1, '#8c9450', 0.5)
      break
    case TREE.palm: {
      // Royal palms, the signature of Fateh Sagar and Jag Mandir.
      const top = v3(0.3, 9.4, 0.1)
      t.trunk(o, v3(0.12, 4.6, 0), 0.24, 0.27, new THREE.Color('#a39a88').convertSRGBToLinear(), 7)
      t.trunk(
        v3(0.12, 4.6, 0),
        top,
        0.27,
        0.16,
        new THREE.Color('#a39a88').convertSRGBToLinear(),
        7
      )
      for (let i = 0; i < 15; i++) {
        const a = i * 2.39996
        const lift = 0.75 - (i / 15) * 1.25
        const d = v3(Math.cos(a), lift, Math.sin(a)).normalize()
        const n = v3(-d.x * d.y, 1 - d.y * d.y, -d.z * d.y).normalize()
        const c = top.clone().addScaledVector(d, 1.55)
        c.y -= 0.25
        // Fronds run along the card's side axis.
        const up = new THREE.Vector3().crossVectors(n, d)
        t.card(
          c,
          n,
          up,
          1.65,
          0.85,
          2,
          new THREE.Color('#77964a'),
          v3(d.x * 0.4, 0.9, d.z * 0.4).normalize(),
          0.8 + r() * 0.3
        )
      }
      break
    }
    case TREE.ashoka:
      t.trunk(o, v3(0, 7, 0), 0.16, 0.05, bark, 5)
      for (let i = 0; i < 5; i++)
        crown(t, r, v3(0, 2.2 + i * 1.7, 0), 1.25 - i * 0.17, 1.5, 11, 0.95, 0, '#4f7a35', -0.25)
      break
    case TREE.banyan:
      boughs(2.4, 3.4, 7, 0.55)
      for (let i = 0; i < 6; i++) {
        const a = i * 1.1
        t.trunk(
          v3(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6),
          v3(Math.cos(a) * 2.9, 4.6, Math.sin(a) * 2.9),
          0.1,
          0.05,
          bark,
          4
        )
      }
      crown(t, r, v3(0, 6.6, 0), 6.2, 3.6, 92, 1.75, 0, '#54783a')
      break
    case TREE.bush:
      crown(t, r, v3(0, 0.75, 0), 1.15, 0.85, 14, 0.75, 1, '#7d8c48', 0.2)
      break
    case TREE.flower:
      t.trunk(o, v3(0, 1.4, 0), 0.08, 0.05, bark, 4)
      crown(t, r, v3(0, 1.7, 0), 1.35, 1.15, 16, 0.75, 0, '#5d8040', 0.2)
      crown(t, r, v3(0, 1.9, 0), 1.45, 1.15, 12, 0.6, 3, '#d8337f', 0.2)
      break
    default:
      crown(t, r, v3(0, 0.45, 0), 0.9, 0.55, 9, 0.6, 1, '#b3a265', 0.2)
  }
  return t.geometry()
}

/** Half width and height of each species, used for distant billboards. */
const SIZE = [
  [4.9, 9.9],
  [4.1, 6.4],
  [3.4, 11.8],
  [2.1, 11.6],
  [7.9, 11.4],
  [1.8, 2.2],
  [2.1, 3.6],
  [1.4, 1.5]
]

const LEAF_MAP = /* glsl */ `
vec4 leaf = vLeaf.x < 0.0 ? vec4(1.0) : texture2D(uLeaf, vLeaf);
if (leaf.a < 0.42) discard;
diffuseColor.rgb = leaf.rgb * vCol;`

/** Instanced trees: leafy models close by and lit billboards further out. */
export class Vegetation {
  readonly group = new THREE.Group()
  private readonly near: THREE.InstancedMesh[] = []
  private readonly far: THREE.InstancedMesh
  private readonly farKind: THREE.InstancedBufferAttribute
  private readonly nearCap = 520
  private readonly farCap: number
  private readonly last = new THREE.Vector3(1e9, 0, 0)
  nearRange = 105
  farRange = 1500
  dirty = true

  constructor(renderer: THREE.WebGLRenderer, farCap = 26000) {
    this.farCap = farCap
    const leaf = leafTexture()
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
    patch(mat, 'leaf', {
      uniforms: { uLeaf: { value: leaf } },
      vertexHead: 'attribute vec3 color; varying vec2 vLeaf; varying vec3 vCol;',
      vertex: /* glsl */ `
        vLeaf = uv; vCol = color;
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z;
          float sw = max(position.y - 1.5, 0.0) * 0.012;
          transformed.x += sin(uTime * 1.3 + ph + position.y * 0.4) * sw;
          transformed.z += cos(uTime * 1.1 + ph + position.x * 0.5) * sw;
        #endif`,
      fragmentHead: 'uniform sampler2D uLeaf; varying vec2 vLeaf; varying vec3 vCol;',
      map: LEAF_MAP,
      // Light passes through leaves, so both sides shade from the crown's outward normal.
      normal: 'normal = normalize(vNormal);'
    })
    // Shadow passes overwrite a depth material's map, so the leaf cut-out uses its own uniform.
    const depth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      side: THREE.DoubleSide
    })
    depth.onBeforeCompile = s => {
      s.uniforms.uLeaf = { value: leaf }
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vLeaf;')
        .replace('#include <project_vertex>', 'vLeaf = uv;\n#include <project_vertex>')
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform sampler2D uLeaf; varying vec2 vLeaf;'
        )
        .replace(
          '#include <map_fragment>',
          'if (vLeaf.x >= 0.0 && texture2D(uLeaf, vLeaf).a < 0.42) discard;'
        )
    }
    const shapes = Array.from({ length: KINDS }, (_, k) => buildTree(k))
    for (const g of shapes) {
      const m = new THREE.InstancedMesh(g, mat, this.nearCap)
      m.count = 0
      m.frustumCulled = false
      m.castShadow = true
      m.receiveShadow = true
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
      uniforms: { uSheet: { value: sheet } },
      vertexHead: 'attribute float kind; varying vec2 vSheet; varying float vRnd;',
      vertex: /* glsl */ `
        vSheet = vec2((kind + uv.x) / ${KINDS}.0, uv.y);
        vec3 at = instanceMatrix[3].xyz;
        vRnd = fract(at.x * 0.37 + at.z * 0.73);
        // Turn the card to face the camera about its trunk.
        vec2 to = normalize(cameraPosition.xz - (modelMatrix * vec4(at, 1.0)).xz);
        transformed = vec3(position.x * to.y, position.y, -position.x * to.x);
      `,
      fragmentHead: 'uniform sampler2D uSheet; varying vec2 vSheet; varying float vRnd;',
      map: /* glsl */ `
        vec4 s = texture2D(uSheet, vSheet);
        if (s.a < 0.4) discard;
        diffuseColor.rgb = s.rgb / max(s.a, 0.5) * (0.82 + vRnd * 0.36);`,
      normal:
        'normal = normalize(mat3(viewMatrix) * normalize(uSunDir * 0.55 + vec3(0.0, 0.75, 0.0)));'
    })
    this.far = new THREE.InstancedMesh(quad, board, farCap)
    this.far.count = 0
    this.far.frustumCulled = false
    this.far.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.group.add(this.far)
  }

  /** Draws each species once into a sheet, so distant copies match the near models. */
  private bake(renderer: THREE.WebGLRenderer, shapes: THREE.BufferGeometry[], leaf: THREE.Texture) {
    const W = 192
    const H = 256
    const rt = new THREE.WebGLRenderTarget(W * KINDS, H, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter
    })
    const mat = new THREE.ShaderMaterial({
      uniforms: { uLeaf: { value: leaf } },
      vertexShader:
        'attribute vec3 color; varying vec2 vLeaf; varying vec3 vCol; varying vec3 vN; void main() { vLeaf = uv; vCol = color; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uLeaf; varying vec2 vLeaf; varying vec3 vCol; varying vec3 vN; void main() { vec4 diffuseColor = vec4(1.0); ${LEAF_MAP} gl_FragColor = vec4(diffuseColor.rgb * (0.72 + 0.4 * vN.y), 1.0); }`,
      side: THREE.DoubleSide
    })
    const scene = new THREE.Scene()
    const cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 60)
    const mesh = new THREE.Mesh(shapes[0], mat)
    scene.add(mesh)
    const old = renderer.getClearAlpha()
    renderer.setClearAlpha(0)
    renderer.setRenderTarget(rt)
    renderer.clear()
    const auto = renderer.autoClear
    renderer.autoClear = false
    rt.scissorTest = true
    shapes.forEach((g, k) => {
      const [w, h] = SIZE[k]
      cam.left = -w
      cam.right = w
      cam.top = h
      cam.bottom = 0
      cam.position.set(0, 0, 30)
      cam.updateProjectionMatrix()
      mesh.geometry = g
      rt.viewport.set(k * W, 0, W, H)
      rt.scissor.set(k * W, 0, W, H)
      renderer.setRenderTarget(rt)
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
    const n = new Array(KINDS).fill(0)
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
        const small = k >= TREE.bush
        if (d < near2 && n[k] < this.nearCap) {
          const a = t[i + 5]
          const c = Math.cos(a) * s
          const q = Math.sin(a) * s
          const m = this.near[k].instanceMatrix.array as Float32Array
          const o = n[k]++ * 16
          m[o] = c
          m[o + 1] = 0
          m[o + 2] = -q
          m[o + 3] = 0
          m[o + 4] = 0
          m[o + 5] = s
          m[o + 6] = 0
          m[o + 7] = 0
          m[o + 8] = q
          m[o + 9] = 0
          m[o + 10] = c
          m[o + 11] = 0
          m[o + 12] = x
          m[o + 13] = t[i + 2]
          m[o + 14] = z
          m[o + 15] = 1
        } else if (d < (small ? far2 * 0.06 : far2) && f < this.farCap) {
          const o = f * 16
          fm.fill(0, o, o + 16)
          fm[o] = SIZE[k][0] * s
          fm[o + 5] = SIZE[k][1] * s
          fm[o + 10] = SIZE[k][0] * s
          fm[o + 12] = x
          fm[o + 13] = t[i + 2]
          fm[o + 14] = z
          fm[o + 15] = 1
          fk[f++] = k
        }
      }
    this.near.forEach((m, k) => {
      m.count = n[k]
      m.visible = n[k] > 0
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, n[k] * 16)
      m.instanceMatrix.needsUpdate = true
    })
    this.far.count = f
    this.far.instanceMatrix.clearUpdateRanges()
    this.far.instanceMatrix.addUpdateRange(0, f * 16)
    this.far.instanceMatrix.needsUpdate = true
    this.farKind.clearUpdateRanges()
    this.farKind.addUpdateRange(0, f)
    this.farKind.needsUpdate = true
  }
}
