import * as THREE from 'three'
import { LAYER } from './shadows'

/** Closer things are always drawn. Little hides them, and their test box would fill the screen. */
const CLOSE = 60
/** Tiles take turns to be tested, once in this many frames on foot, and more often in a fast vehicle. */
const TURNS = 4
const FAST_TURNS = 2
const TEST = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
const CUBE = new THREE.BoxGeometry()

/** Something that never moves, with the box around it that stands in for it in the test. */
interface Thing {
  meshes: THREE.Object3D[]
  x: number
  y: number
  z: number
  /** Half sizes. */
  hx: number
  hy: number
  hz: number
  /** Tested every frame instead of in turns. */
  always: boolean
  /** Whether anything of it would be drawn at all. */
  shown: () => boolean
  box: THREE.Mesh
  query: WebGLQuery | null
  asking: boolean
  /** The camera jumped since the question was asked, so its answer means nothing. */
  stale: boolean
  drawn: boolean
  hidden: boolean
}

/**
 * Leaves out landmarks and distant tiles that houses cover completely.
 * After the solid things are drawn, the graphics card is asked whether any pixel of a slightly larger box around each
 * one would show. The answer arrives a frame or two later. Anything that enters the view is drawn until proven hidden.
 */
export class Occlusion {
  readonly group = new THREE.Group()
  enabled = true
  private readonly things: Thing[] = []
  private readonly eye = new THREE.Vector3(1e9, 0, 0)
  private frame = 0

  /** low and high are the corners of the box in world space. Returns a function that stops watching. */
  watch(
    meshes: THREE.Object3D[],
    low: THREE.Vector3Like,
    high: THREE.Vector3Like,
    always: boolean,
    shown: () => boolean
  ) {
    const box = new THREE.Mesh(CUBE, TEST)
    // Only the player's camera sees layer 1, so mirrors and shadow maps never ask.
    box.layers.set(1)
    // After every solid thing, and before the sky.
    box.renderOrder = 1.4
    box.matrixAutoUpdate = box.matrixWorldAutoUpdate = false
    box.visible = false
    const t: Thing = {
      meshes: meshes.filter(m => m.layers.isEnabled(LAYER.solid)),
      x: (low.x + high.x) / 2,
      y: (low.y + high.y) / 2,
      z: (low.z + high.z) / 2,
      hx: (high.x - low.x) / 2,
      hy: (high.y - low.y) / 2,
      hz: (high.z - low.z) / 2,
      always,
      shown,
      box,
      query: null,
      asking: false,
      stale: false,
      drawn: false,
      hidden: false
    }
    let gl: WebGL2RenderingContext | null = null
    box.onBeforeRender = r => {
      gl = r.getContext() as WebGL2RenderingContext
      t.query ??= gl.createQuery()
      gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, t.query as WebGLQuery)
    }
    box.onAfterRender = () => {
      gl?.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE)
      t.asking = t.drawn = true
    }
    this.things.push(t)
    this.group.add(box)
    return () => {
      this.things.splice(this.things.indexOf(t), 1)
      this.group.remove(box)
      if (t.query) gl?.deleteQuery(t.query)
    }
  }

  /** Reads the answers that arrived and chooses what to ask in this frame. */
  update(r: THREE.WebGLRenderer, camera: THREE.Vector3) {
    const gl = r.getContext() as WebGL2RenderingContext
    const moved = this.eye.distanceTo(camera)
    this.eye.copy(camera)
    this.frame++
    // A box grows with its distance and your speed, so a thing is back before it comes out from behind a corner.
    const grow = 0.02 + Math.min(0.25, moved * 0.35)
    const turns = moved > 0.15 ? FAST_TURNS : TURNS
    for (let i = 0; i < this.things.length; i++) {
      const t = this.things[i]
      const { box } = t
      box.visible = false
      if (moved > 20) {
        t.hidden = false
        t.stale = t.asking
      }
      if (t.asking && gl.getQueryParameter(t.query as WebGLQuery, gl.QUERY_RESULT_AVAILABLE)) {
        t.asking = false
        if (!t.stale) t.hidden = !gl.getQueryParameter(t.query as WebGLQuery, gl.QUERY_RESULT)
        t.stale = false
      }
      if (t.asking || (!t.always && (this.frame + i) % turns)) continue
      // A box outside the view was never drawn, so nothing is known about it.
      if (!t.drawn) t.hidden = false
      t.drawn = false
      if (!this.enabled || !t.shown()) {
        t.hidden = false
        continue
      }
      const d = Math.hypot(
        Math.max(0, Math.abs(camera.x - t.x) - t.hx),
        Math.max(0, Math.abs(camera.y - t.y) - t.hy),
        Math.max(0, Math.abs(camera.z - t.z) - t.hz)
      )
      const more = 1.5 + d * grow
      if (d - more < CLOSE) {
        t.hidden = false
        continue
      }
      box.visible = true
      box.matrixWorld.makeScale((t.hx + more) * 2, (t.hy + more) * 2, (t.hz + more) * 2)
      box.matrixWorld.setPosition(t.x, t.y, t.z)
    }
  }

  /** Hides what is covered from the player's camera and the lake mirror, or shows it again. Shadow maps still draw it. */
  cover(on: boolean) {
    for (const t of this.things) {
      if (!t.hidden) continue
      for (const m of t.meshes)
        if (on) m.layers.disable(LAYER.solid)
        else m.layers.enable(LAYER.solid)
    }
  }
}
