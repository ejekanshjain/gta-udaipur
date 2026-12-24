import * as THREE from 'three'
import { fetchWorld, World } from '../world/data'
import { Ground } from '../world/ground'
import { Occupancy } from '../world/occupancy'
import { Streamer } from '../world/streamer'
import { type Atlas, loadAtlas } from './atlas'
import { Clutter } from './clutter'
import { cityMaterial, terrainMaterial } from './materials'
import { Output } from './output'
import { Pace } from './pace'
import { Rain } from './rain'
import { LAYER, Shadows } from './shadows'
import { shared } from './shared'
import { Sky } from './sky'
import { Vegetation } from './vegetation'
import { Water } from './water'

export type Quality = 'low' | 'medium' | 'high'

interface Preset {
  scale: number
  /** Size and reach in metres of the shadow map for people and vehicles, drawn every frame. */
  shadow: number
  reach: number
  /** Size and reach of the cached city shadows: sharp around you, then coarse for the district. */
  shadowNear: [number, number]
  shadowFar: [number, number]
  mirror: boolean
  bloom: boolean
  detail: boolean
  near: number
  mid: number
  far: number
  horizon: number
  trees: number
  samples: number
}

export const PRESETS: Record<Quality, Preset> = {
  low: {
    scale: 0.62,
    shadow: 512,
    reach: 16,
    shadowNear: [1024, 60],
    shadowFar: [512, 420],
    mirror: false,
    bloom: false,
    detail: false,
    near: 70,
    mid: 620,
    far: 7000,
    horizon: 1800,
    trees: 700,
    samples: 0
  },
  medium: {
    scale: 0.8,
    shadow: 1024,
    reach: 32,
    shadowNear: [2048, 100],
    shadowFar: [1024, 640],
    mirror: true,
    bloom: true,
    detail: true,
    near: 110,
    mid: 850,
    far: 11000,
    horizon: 2600,
    trees: 1000,
    samples: 0
  },
  high: {
    scale: 1,
    shadow: 2048,
    reach: 40,
    shadowNear: [4096, 140],
    shadowFar: [2048, 900],
    mirror: true,
    bloom: true,
    detail: true,
    near: 200,
    mid: 1300,
    far: 16000,
    horizon: 4200,
    trees: 1700,
    samples: 0
  }
}

/** Most pixels the city is drawn at before it is scaled up, so big monitors stay smooth. */
const PIXELS: Record<Quality, number> = { low: 6e5, medium: 1.05e6, high: 1.9e6 }

/** The rendered world: renderer, city, sky, water, and trees. Game code moves the camera and adds actors. */
export class View {
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.12, 40000)
  readonly output: Output
  /** Objects to leave out of lake reflections. */
  readonly noMirror: THREE.Object3D[] = []
  readonly focus = new THREE.Vector3()
  readonly clutter: Clutter
  readonly rain = new Rain()
  readonly shadows: Shadows
  /** Trims the drawing size when frames run long. */
  readonly pace: Pace
  private quality: Quality = 'medium'
  /** Lightning brightness, 0 to 1. */
  flash = 0
  private readonly lampCanvas = document.createElement('canvas')
  private readonly lampTexture: THREE.CanvasTexture
  private readonly lampAt = new THREE.Vector2(1e9, 0)
  lampsDirty = true
  private frame = 0
  preset: Preset

  private constructor(
    readonly renderer: THREE.WebGLRenderer,
    readonly world: World,
    readonly ground: Ground,
    readonly streamer: Streamer,
    readonly water: Water,
    readonly trees: Vegetation,
    readonly scene: THREE.Scene,
    readonly sky: Sky,
    /** The shared material behind every static building. */
    readonly cityMaterial: THREE.Material,
    /** The texture arrays behind the city and the ground. */
    readonly atlas: Atlas,
    quality: Quality
  ) {
    this.preset = PRESETS[quality]
    this.output = new Output(renderer, this.preset.samples)
    this.shadows = new Shadows(renderer, scene)
    this.pace = new Pace(renderer)
    this.clutter = new Clutter(world, ground, new Occupancy(world), trees.sheet, trees.cells)
    this.noMirror.push(this.clutter.group)
    this.scene.add(this.rain.mesh, this.clutter.group, streamer.group, water.group, trees.group)
    this.noMirror.push(...trees.group.children.slice(0, -1))
    this.lampCanvas.width = this.lampCanvas.height = 512
    this.lampTexture = new THREE.CanvasTexture(this.lampCanvas)
    this.lampTexture.flipY = false
    this.lampTexture.generateMipmaps = false
    this.lampTexture.minFilter = THREE.LinearFilter
    shared.uLamps.value = this.lampTexture
    streamer.onTrees = () => {
      trees.dirty = true
      this.lampsDirty = true
    }
    this.camera.layers.enable(1)
    this.camera.layers.enable(LAYER.solid)
    this.setQuality(quality)
  }

  static async load(
    canvas: HTMLCanvasElement,
    quality: Quality,
    step: (label: string, done: number) => void
  ) {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      reversedDepthBuffer: true,
      stencil: false
    })
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.info.autoReset = true
    const preset = PRESETS[quality]
    step('Unrolling the map of Mewar', 0.05)
    const [buf, atlas] = await Promise.all([
      fetchWorld('/world/udaipur.bin'),
      loadAtlas(quality === 'low' ? 2 : 8)
    ])
    step('Laying 30,798 streets', 0.35)
    const world = new World(buf)
    const water = new Water(world.h.lakes)
    const city = cityMaterial(atlas, preset.detail)
    const streamer = new Streamer(
      world,
      buf,
      city,
      terrainMaterial(atlas, preset.detail),
      water.material
    )
    step('Raising palaces', 0.5)
    await streamer.loadLandmarks()
    step('Planting neem and palms', 0.6)
    const trees = await Vegetation.load(renderer)
    const scene = new THREE.Scene()
    return new View(
      renderer,
      world,
      new Ground(world),
      streamer,
      water,
      trees,
      scene,
      await Sky.load(scene, renderer),
      city,
      atlas,
      quality
    )
  }
  setQuality(q: Quality) {
    this.quality = q
    const p = PRESETS[q]
    this.preset = p
    this.output.bloom = p.bloom
    this.output.occlusion = q !== 'low'
    this.water.mirror = p.mirror
    this.streamer.options = { near: p.near, mid: p.mid, far: p.far, horizon: p.horizon }
    this.trees.farRange = p.trees
    this.trees.nearRange = q === 'low' ? 60 : 105
    this.trees.dirty = true
    this.clutter.enabled = q !== 'low'
    this.pace.reset()
    this.sky.setShadow(p.shadow, p.reach)
    this.shadows.resize(...p.shadowNear, ...p.shadowFar)
    this.resize()
  }

  resize() {
    const w = window.innerWidth
    const h = window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    const most = Math.sqrt(PIXELS[this.quality] / (w * h * dpr * dpr))
    this.output.scale = Math.min(this.preset.scale, most)
    this.output.resize(w * dpr, h * dpr, this.preset.samples)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  /** Repaints the street-light map around the player. */
  private paintLamps() {
    const size = 420
    const c = this.lampCanvas.getContext('2d')
    if (!c) return
    const x0 = this.focus.x - size / 2
    const z0 = this.focus.z - size / 2
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = '#000'
    c.fillRect(0, 0, 512, 512)
    c.globalCompositeOperation = 'lighter'
    const k = 512 / size
    const sets = [...this.streamer.nearTiles()].map(t => t.lamps)
    for (const l of this.streamer.landmarks)
      if (l.lamps?.length && Math.hypot(l.x - this.focus.x, l.z - this.focus.z) < 700)
        sets.push(l.lamps)
    for (const lamps of sets)
      for (let i = 0; i < lamps.length; i += 3) {
        const x = (lamps[i] - x0) * k
        const y = (lamps[i + 2] - z0) * k
        const r = 15 * k
        if (x < -r || y < -r || x > 512 + r || y > 512 + r) continue
        const g = c.createRadialGradient(x, y, 0, x, y, r)
        const cool = (Math.floor(lamps[i]) & 3) === 0
        g.addColorStop(0, cool ? 'rgba(205,215,235,1)' : 'rgba(255,196,120,1)')
        g.addColorStop(0.35, cool ? 'rgba(130,140,160,.75)' : 'rgba(190,130,70,.75)')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        c.fillStyle = g
        c.fillRect(x - r, y - r, r * 2, r * 2)
      }
    this.lampTexture.needsUpdate = true
    shared.uLampRect.value.set(x0, z0, 1 / size)
  }

  /** Streams tiles and draws one frame. focus must already be set to the player's position. */
  render(dt: number) {
    const cam = this.camera
    shared.uTime.value += dt
    this.streamer.update(
      cam.position.x,
      cam.position.z,
      cam.position.y - this.ground.at(cam.position.x, cam.position.z),
      cam.position.y
    )
    this.streamer.cullLandmarks(cam.position.x, cam.position.z)
    this.trees.update(cam.position, this.streamer.trees())
    this.clutter.update(cam.position.x, cam.position.z, cam.position.y)
    this.sky.update(this.focus)
    if (
      shared.uNight.value > 0.01 &&
      (this.lampsDirty || this.lampAt.distanceTo(V2.set(this.focus.x, this.focus.z)) > 60) &&
      this.frame % 15 === 0
    ) {
      this.lampsDirty = false
      this.lampAt.set(this.focus.x, this.focus.z)
      this.paintLamps()
    }
    cam.updateMatrixWorld()
    this.pace.begin()
    // The lake mirror and the cached shadows take turns, so no frame pays for both.
    if (this.frame++ % 2 === 0)
      this.water.reflect(this.renderer, this.scene, cam, this.noMirror, this.streamer)
    else {
      this.shadows.stamp = this.streamer.stamp
      this.shadows.update(this.focus, shared.uSunDir.value, dt * 2)
    }
    this.output.exposure = this.sky.exposure * (1 + this.flash * 1.6)
    this.sky.refreshReflections()
    this.output.fraction = this.pace.fraction
    this.output.render(this.scene, cam)
    this.pace.end(dt)
  }
}

const V2 = new THREE.Vector2()
