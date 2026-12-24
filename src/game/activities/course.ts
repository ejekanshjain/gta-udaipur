import * as THREE from 'three'
import { type Route, spot } from '../driver'
import type { Game } from '../game'
import type { Blip } from '../store'
import { live } from './types'

const A = spot()
const V = new THREE.Vector3()

/** One thing to pass: a place on the course and how close counts. */
export interface Gate {
  /** Metres from the start, laps included. */
  s: number
  x: number
  y: number
  z: number
  radius: number
}

/** Splits a course into gates about every `step` metres, ending on the finish line. */
export function gatesOf(course: Route, from: number, to: number, step: number) {
  const n = Math.max(1, Math.round((to - from) / step))
  return Array.from({ length: n }, (_, i) => {
    const s = from + ((i + 1) * (to - from)) / n
    course.at(s, A)
    return { s, x: A.x, y: 0, z: A.z, radius: Math.max(9, A.half + 6) }
  })
}

/** Works out how far along a course something is, held between the last gate it passed and the next. */
export function progressAt(
  course: Route,
  gates: readonly Gate[],
  next: number,
  x: number,
  z: number
) {
  if (next >= gates.length) return gates[gates.length - 1].s
  const from = next ? gates[next - 1].s : 0
  return Math.max(from, Math.min(gates[next].s, course.find(x, z, from - 10, gates[next].s).s))
}

/** Lights the next gate and an arrow that points on to the one after it. */
export class Gates {
  private off: (() => void) | null = null
  private after: (() => void) | null = null
  private readonly arrow: THREE.Mesh
  private readonly blip: Blip = {
    id: 'gate',
    x: 0,
    z: 0,
    kind: 'objective',
    label: 'Next Gate',
    pinned: true
  }
  next = 0

  constructor(
    private readonly g: Game,
    readonly list: readonly Gate[]
  ) {
    const shape = new THREE.Shape()
    shape.moveTo(0, 1).lineTo(0.9, -0.1).lineTo(0.9, -0.75).lineTo(0, 0.3).lineTo(-0.9, -0.75)
    shape.lineTo(-0.9, -0.1).closePath()
    this.arrow = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffc23c').multiplyScalar(1.7),
        fog: false,
        side: THREE.DoubleSide
      })
    )
    this.arrow.layers.set(1)
    g.view.scene.add(this.arrow)
    g.activities.marks.push(this.blip)
    this.light()
  }

  private light() {
    this.off?.()
    this.after?.()
    this.off = this.after = null
    const { list, next, g } = this
    const n = list[next]
    this.arrow.visible = !!n
    if (!n) return
    const last = next === list.length - 1
    this.off = g.markers.beacon(n.x, n.z, Math.min(6, n.radius * 0.6), last ? '#ff3f7f' : '#ffb02e')
    const m = list[next + 1]
    if (m) this.after = g.markers.beacon(m.x, m.z, 2.4, '#4fc3f7')
    this.blip.x = n.x
    this.blip.z = n.z
    this.blip.label = last ? 'Finish' : 'Next Gate'
    const wet = g.world.shoreAt(n.x, n.z) < 0
    this.arrow.position.set(
      n.x,
      (wet ? g.world.waterLevel(n.x, n.z) : g.surface(n.x, n.z, n.y || undefined)) + 4.2,
      n.z
    )
    // Turn it like a road sign: it stands up and faces you, and the tip points the way ahead.
    if (m) this.arrow.userData.way = Math.atan2(m.x - n.x, m.z - n.z)
    else this.arrow.userData.way = null
  }

  /** Checks the next gate. Returns true on the frame you pass it. */
  pass(at: THREE.Vector3) {
    const n = this.list[this.next]
    const cam = this.g.view.camera.position
    const a = this.arrow
    if (a.visible) {
      const look = Math.atan2(cam.x - a.position.x, cam.z - a.position.z)
      const way = a.userData.way as number | null
      // Seen from the camera, straight on points up and a turn leans it to that side.
      const lean = way === null ? Math.PI : way - look - Math.PI
      a.rotation.set(0, look, 0)
      a.rotateZ(lean)
      const far = V.copy(cam).sub(a.position).length()
      a.scale.setScalar(1.1 + Math.min(1.6, far * 0.012))
    }
    if (!n || Math.hypot(at.x - n.x, at.z - n.z) > n.radius) return false
    if (n.y && Math.abs(at.y - n.y) > 3.5) return false
    this.next++
    this.light()
    return true
  }

  get finished() {
    return this.next >= this.list.length
  }

  dispose() {
    this.off?.()
    this.after?.()
    this.g.view.scene.remove(this.arrow)
    this.arrow.geometry.dispose()
    ;(this.arrow.material as THREE.Material).dispose()
  }
}

/** Counts three, two, one, and starts the clock. */
export async function countdown(g: Game, wait: (s: number) => Promise<void>) {
  live.clock = 0
  for (const n of ['3', '2', '1']) {
    g.activities.banner(n)
    g.sound.play('uiMove', { gain: 1.4, rate: 0.8 })
    await wait(0.85)
  }
  g.activities.banner('Chalo!', '', 'good')
  g.sound.play('uiSelect', { gain: 1.6, rate: 1.4 })
}
