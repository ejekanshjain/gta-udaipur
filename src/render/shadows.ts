import * as THREE from 'three'
import { shared } from './shared'

/** Layers that sort meshes into shadow maps. Static meshes sit on SOLID, which every camera sees, instead of layer 0. */
export const LAYER = {
  /** Everything that never moves: city, land, landmarks, trees. */
  solid: 5,
  /** Casts into the sharp cached map around the player. */
  nearShadow: 2,
  /** Casts into the coarse cached map that covers the district. */
  farShadow: 3,
  /** Stand-ins that only cast into the per-frame map, so shadows can use simpler shapes than the picture. */
  shade: 6
}

/** Puts a mesh that never moves into the cached shadow maps and out of the per-frame one. */
export function solid(o: THREE.Object3D, near: boolean, far: boolean) {
  o.layers.set(LAYER.solid)
  if (near) o.layers.enable(LAYER.nearShadow)
  if (far) o.layers.enable(LAYER.farShadow)
  o.castShadow = near || far
}

/** One sun shadow map of things that never move. It redraws only when the player or the sun has moved enough to show. */
class Cascade {
  /** Never added to the scene. three.js only needs it to own the map and its camera. */
  readonly light = new THREE.DirectionalLight()
  private readonly at = new THREE.Vector3(1e9, 0, 0)
  private readonly dir = new THREE.Vector3()
  private reach = 1
  private drawnAt = -1e9
  private seen = -1

  constructor(
    layer: number,
    private readonly map: { value: THREE.Texture | null },
    private readonly matrix: { value: THREE.Matrix4 },
    /** How far up-light casters are kept, and how deep the map reaches past the player. */
    private readonly back: number,
    private readonly depth: number,
    /** Seconds between redraws when only the streets around have changed. */
    private readonly rest: number
  ) {
    this.light.castShadow = true
    this.light.shadow.camera.layers.set(layer)
  }

  /** Metres one texel covers. */
  get texel() {
    return (this.reach * 2) / this.light.shadow.mapSize.x
  }

  resize(size: number, reach: number) {
    const s = this.light.shadow
    if (s.mapSize.x !== size) {
      s.mapSize.set(size, size)
      s.map?.depthTexture?.dispose()
      s.map?.dispose()
      s.map = null
      this.map.value = null
    }
    this.reach = reach
    const c = s.camera
    c.left = c.bottom = -reach
    c.right = c.top = reach
    c.near = 1
    c.far = this.back + this.depth
    c.updateProjectionMatrix()
    this.at.x = 1e9
  }

  /**
   * True when the map no longer fits: the player left its middle, the sun moved a third of a texel, or streets changed.
   * lead is where the player will be in about a second, so the map is centred ahead of a fast car.
   */
  stale(lead: THREE.Vector3, dir: THREE.Vector3, stamp: number, time: number) {
    if (this.at.distanceTo(lead) > this.reach * 0.45) return true
    // A shadow moves by the caster's height times the change in angle. Tall casters are about 25 m.
    if (this.dir.distanceTo(dir) * 25 > this.texel * 0.34) return true
    return stamp !== this.seen && time - this.drawnAt > this.rest
  }

  /** Aims the map. The returned light then goes through one three.js shadow pass, and done() keeps the result. */
  aim(lead: THREE.Vector3, dir: THREE.Vector3, stamp: number, time: number) {
    this.at.copy(lead)
    this.dir.copy(dir)
    this.seen = stamp
    this.drawnAt = time
    const { light } = this
    // Whole texel steps stop edges from crawling when the map moves.
    ORIGIN.lookAt(dir, ZERO, UP)
    INV.copy(ORIGIN).invert()
    V.copy(lead).applyMatrix4(INV)
    V.x = Math.round(V.x / this.texel) * this.texel
    V.y = Math.round(V.y / this.texel) * this.texel
    V.applyMatrix4(ORIGIN)
    light.target.position.copy(V)
    light.position.copy(V).addScaledVector(dir, this.back)
    light.updateMatrixWorld()
    light.target.updateMatrixWorld()
    return light
  }

  done() {
    this.map.value = this.light.shadow.map?.depthTexture ?? null
    this.matrix.value.copy(this.light.shadow.matrix)
  }
}

/**
 * Sun shadows of the city, drawn once and kept.
 * A sharp map covers the streets around the player and a coarse one covers the district. The sun's own
 * three.js shadow map then only holds people, vehicles, and animals, so it is small and cheap every frame.
 */
export class Shadows {
  private readonly near = new Cascade(
    LAYER.nearShadow,
    shared.uShadowNear,
    shared.uShadowNearMat,
    500,
    400,
    0.7
  )
  private readonly far = new Cascade(
    LAYER.farShadow,
    shared.uShadowFar,
    shared.uShadowFarMat,
    1800,
    1600,
    2
  )
  private readonly last = new THREE.Vector3()
  private readonly speed = new THREE.Vector3()
  private readonly list: THREE.Light[] = []
  private time = 0
  /** The map waiting for the next shadow pass. */
  private due: Cascade | null = null
  /** Raise it when static meshes appear or go, so the maps redraw. */
  stamp = 0

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    // three.js can only draw shadow maps inside its own render call, so the due map joins the sun's pass there.
    const maps = renderer.shadowMap
    const pass = maps.render.bind(maps)
    maps.render = (lights, s, camera) => {
      const c = this.due
      if (!c || s !== scene || !(maps.autoUpdate || maps.needsUpdate))
        return pass(lights, s, camera)
      this.list.length = 0
      this.list.push(...lights, c.light)
      pass(this.list, s, camera)
      c.done()
      this.due = null
    }
  }

  resize(nearSize: number, nearReach: number, farSize: number, farReach: number) {
    this.near.resize(nearSize, nearReach)
    this.far.resize(farSize, farReach)
    shared.uShadowBias.value.set(
      1 / nearSize,
      this.near.texel * 1.6,
      1 / farSize,
      this.far.texel * 1.3
    )
  }

  /** Picks at most one map to redraw with the next frame. Call once a frame, before the scene is drawn. */
  update(focus: THREE.Vector3, dir: THREE.Vector3, dt: number) {
    this.time += dt
    if (dt > 0) {
      V2.subVectors(focus, this.last).divideScalar(dt)
      // A jump is travel, not speed.
      if (V2.length() > 90) V2.set(0, 0, 0)
      this.speed.lerp(V2, Math.min(1, dt * 3))
    }
    this.last.copy(focus)
    if (this.due) return
    for (let i = 0; i < 2 && !this.due; i++) {
      const c = i ? this.far : this.near
      LEAD.copy(focus).addScaledVector(this.speed, i ? 5 : 1.3)
      if (!c.stale(LEAD, dir, this.stamp, this.time)) continue
      c.aim(LEAD, dir, this.stamp, this.time)
      this.due = c
    }
  }
}

const ORIGIN = new THREE.Matrix4()
const INV = new THREE.Matrix4()
const V = new THREE.Vector3()
const V2 = new THREE.Vector3()
const LEAD = new THREE.Vector3()
const ZERO = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
