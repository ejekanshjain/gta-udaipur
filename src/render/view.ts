import * as THREE from 'three'
import { COVER, World } from '../world/data'
import { Ground } from '../world/ground'
import { Occupancy } from '../world/occupancy'
import { Streamer } from '../world/streamer'
import { type Atlas, loadAtlas } from './atlas'
import { Blobs } from './blobs'
import { Clutter } from './clutter'
import { Lamps } from './lamps'
import { cityDepthMaterial, cityMaterial, terrainMaterial } from './materials'
import { Output } from './output'
import { Pace } from './pace'
import { prelink } from './prelink'
import { Rain } from './rain'
import { LAYER, Shadows } from './shadows'
import { shared } from './shared'
import { Sky } from './sky'
import { sendTextures } from './textures'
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
    scale: 0.76,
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

/** Smallest drawing size as a share of the window. The pacer never goes below it. */
const LEAST: Record<Quality, number> = { low: 0.5, medium: 0.6, high: 0.8 }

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
  /** Contact shadows under people, animals, and vehicles. The game fills them each frame. */
  readonly blobs = new Blobs()
  readonly shadows: Shadows
  /** Trims the drawing size when frames run long. */
  readonly pace: Pace
  private quality: Quality = 'medium'
  /** Lightning brightness, 0 to 1. */
  flash = 0
  private readonly lamps = new Lamps()
  private readonly depth = cityDepthMaterial()
  private readonly lampAt = new THREE.Vector2(1e9, 0)
  lampsDirty = true
  /** Lamps of the room you are in, as x, y, z of each. They replace the street lamps. */
  indoors: Float32Array | null = null
  /** Streets load around this place instead of the camera, while the camera hangs far above. */
  loadAt: { x: number; z: number } | null = null
  /** Set when the window changes size. The next frame then resizes and draws in one go, so a drag never flashes. */
  resized = false
  private frame = 0
  /** Set when the window or the quality changed, so the pacer times the card afresh after the next frame. */
  private tune = true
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
    private readonly landMaterial: THREE.Material,
    /** The texture arrays behind the city and the ground. */
    readonly atlas: Atlas,
    quality: Quality
  ) {
    this.preset = PRESETS[quality]
    this.output = new Output(renderer, this.preset.samples)
    this.shadows = new Shadows(renderer, scene)
    this.pace = new Pace(renderer)
    this.output.onLast = () => this.pace.split()
    this.clutter = new Clutter(world, ground, new Occupancy(world), trees.sheet, trees.cells)
    this.noMirror.push(this.clutter.group, sky.mesh)
    this.scene.add(
      this.rain.mesh,
      this.blobs.mesh,
      this.clutter.group,
      streamer.group,
      water.group,
      trees.group
    )
    this.noMirror.push(...trees.group.children.slice(0, -1))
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
    map: Promise<ArrayBuffer>,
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
    const halt = prelink(renderer.getContext() as WebGL2RenderingContext, quality)
    const scene = new THREE.Scene()
    step('Unrolling the map of Mewar', 0.05)
    // Trees and skies need no map, so they load beside it.
    const green = Promise.all([Vegetation.load(renderer), Sky.load(scene, renderer)])
    // A failure shows where the result is awaited, and the browser must not report it twice.
    green.catch(() => {})
    const [buf, atlas] = await Promise.all([map, loadAtlas(quality === 'low' ? 2 : 8)])
    step('Laying 30,816 streets', 0.35)
    const world = new World(buf)
    const water = new Water(world)
    const city = cityMaterial(atlas, preset.detail)
    const land = terrainMaterial(atlas, preset.detail)
    const streamer = new Streamer(world, buf, city, land, water.material)
    step('Raising palaces', 0.5)
    await streamer.loadLandmarks()
    step('Planting neem and palms', 0.6)
    const [trees, sky] = await green
    const view = new View(
      renderer,
      world,
      new Ground(world),
      streamer,
      water,
      trees,
      scene,
      sky,
      city,
      land,
      atlas,
      quality
    )
    view.halt = halt
    return view
  }

  /** Ends the building of shaders ahead of time. */
  private halt = () => {}

  setQuality(q: Quality) {
    this.quality = q
    const p = PRESETS[q]
    if (p.detail !== this.preset.detail) {
      cityMaterial(this.atlas, p.detail, this.cityMaterial)
      terrainMaterial(this.atlas, p.detail, this.landMaterial)
    }
    this.preset = p
    this.output.bloom = p.bloom
    this.output.occlusion = q !== 'low'
    this.water.mirror = p.mirror
    this.streamer.options = { near: p.near, mid: p.mid, far: p.far, horizon: p.horizon }
    this.trees.farRange = p.trees
    this.trees.nearRange = q === 'low' ? 60 : 105
    this.trees.dirty = true
    this.clutter.enabled = q !== 'low'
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
    this.pace.least = Math.min(0.85, Math.max(0.62, LEAST[this.quality] / this.output.scale))
    this.pace.reset()
    this.tune = true
    this.output.resize(w * dpr, h * dpr, this.preset.samples)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  /** Every list of lamps close enough to light the streets around the player. */
  private *lampSets() {
    if (this.indoors) {
      yield this.indoors
      return
    }
    for (const t of this.streamer.nearTiles()) yield t.lamps
    for (const l of this.streamer.landmarks)
      if (l.lamps?.length && Math.hypot(l.x - this.focus.x, l.z - this.focus.z) < 700) yield l.lamps
  }

  /**
   * Gets every shader, texture, and buffer ready behind the loading screen, because building one mid-game freezes the
   * picture. extra holds one of each thing that only appears later.
   */
  async warm(extra: THREE.Object3D[]) {
    this.halt()
    const { scene, camera } = this
    const group = new THREE.Group()
    group.add(...extra)
    scene.add(group)
    this.sky.warm(this.renderer)
    this.sky.update(this.focus)
    this.sky.refreshReflections()
    await this.output.compile(scene, camera)
    // No house may stand close yet, and the depth shader needs a mesh to be built for.
    const stand = new THREE.Mesh(new THREE.BoxGeometry(), this.depth)
    stand.frustumCulled = false
    this.streamer.first.add(stand)
    await this.output.compile(this.streamer.first, camera)
    // Shadow shaders are only built by drawing, and a mesh counts as drawn even with no instances to show.
    const old: [THREE.Object3D, boolean, boolean][] = []
    const show = (o: THREE.Object3D) => {
      if (o === this.streamer.group || o === this.trees.group) return
      old.push([o, o.visible, o.frustumCulled])
      o.visible = true
      o.frustumCulled = false
      for (const c of o.children) show(c)
    }
    show(scene)
    sendTextures(this.renderer, true)
    this.lamps.paint(this.renderer, this.focus, [])
    this.output.render(scene, camera, this.streamer.first)
    for (const [o, visible, culled] of old) {
      o.visible = visible
      o.frustumCulled = culled
    }
    scene.remove(group)
    this.streamer.first.remove(stand)
    stand.geometry.dispose()
  }

  /** Streams tiles and draws one frame. focus must already be set to the player's position. */
  render(dt: number) {
    const cam = this.camera
    if (this.resized) {
      this.resized = false
      this.resize()
    }
    shared.uTime.value += dt
    const { x, y, z } = cam.position
    const at = this.loadAt
    if (at) this.streamer.update(at.x, at.z, 2, this.ground.at(at.x, at.z) + 2)
    else this.streamer.update(x, z, y - this.ground.at(x, z), y)
    const pixel = (2 * Math.tan((cam.fov * Math.PI) / 360)) / this.renderer.domElement.height
    this.streamer.cullLandmarks(cam.position.x, cam.position.z, pixel)
    this.trees.update(cam.position, this.streamer.trees())
    this.clutter.update(cam.position.x, cam.position.z, cam.position.y)
    this.sky.flash = this.flash
    this.sky.mistLevel = this.water.level
    const built = TOWN[this.world.coverAt(this.focus.x, this.focus.z)] ?? 0
    this.sky.town += (built - this.sky.town) * Math.min(1, dt * 0.4)
    this.sky.update(this.focus)
    // The breeze drops once the sun sets, so the evening lake mirrors more of the sky and the lamps.
    this.water.air.set(this.sky.wind, this.rain.amount)
    const low = 1 - THREE.MathUtils.smoothstep(shared.uSunDir.value.y, 0.2, 0.55)
    this.water.calm = (1 - this.rain.amount) * Math.max(shared.uNight.value * 0.6, low * 0.3)
    if (
      shared.uNight.value > 0.01 &&
      (this.lampsDirty || this.lampAt.distanceTo(V2.set(this.focus.x, this.focus.z)) > 60) &&
      this.frame % 15 === 0
    ) {
      this.lampsDirty = false
      this.lampAt.set(this.focus.x, this.focus.z)
      this.lamps.paint(this.renderer, this.focus, this.lampSets())
    }
    cam.updateMatrixWorld()
    sendTextures(this.renderer, this.streamer.rush)
    this.pace.begin()
    // New sky reflections, the lake mirror, and the cached shadows take turns, so no frame pays for two of them.
    if (this.sky.refreshReflections()) this.frame++
    else if (this.frame++ % 2 === 0) {
      // The mirror looks from below the water, so houses hide at least as much from it.
      this.streamer.occlusion.cover(true)
      this.water.reflect(this.renderer, this.scene, cam, this.noMirror, this.streamer)
      this.streamer.occlusion.cover(false)
    } else {
      this.shadows.stamp = this.streamer.stamp
      this.shadows.update(this.focus, shared.uSunDir.value, dt * 2)
    }
    this.output.exposure = this.sky.exposure
    this.output.warmth = this.sky.warmth
    this.output.fraction = this.pace.fraction
    const tall = this.renderer.domElement.height * this.output.scale * this.pace.fraction
    shared.uPixel.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / tall
    const { occlusion } = this.streamer
    occlusion.update(this.renderer, cam.position)
    occlusion.cover(true)
    this.streamer.occluders(cam.position, this.depth)
    this.output.render(this.scene, cam, this.streamer.first)
    occlusion.cover(false)
    this.pace.end()
    if (this.tune) {
      this.tune = false
      this.pace.calibrate(() => this.output.last())
    }
  }
}

const V2 = new THREE.Vector2()
/** How much lamp light the land around you throws into the night sky, by its cover. */
const TOWN: Record<number, number> = {
  [COVER.urban]: 1,
  [COVER.paved]: 1,
  [COVER.suburb]: 0.7,
  [COVER.airfield]: 0.5
}
