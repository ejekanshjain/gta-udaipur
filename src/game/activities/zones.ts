import * as THREE from 'three'
import { toGeometry } from '../../render/materials'
import { L } from '../../world/layers'
import { hex, MeshBuilder } from '../../world/mesh'
import { Route, spot } from '../driver'
import type { Game } from '../game'
import { store } from '../store'
import type { Activities, Feature } from './index'
import { LIST } from './list'
import { medalFor, show } from './progress'
import { live } from './types'
import { SLIDES, TRAPS } from './zones.data'

const A = spot()
const TONES = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' }

/** A steel post with a yellow box on top: the camera everyone brakes for. */
function buildPost() {
  const m = new MeshBuilder(0, 0)
  m.box(0, -1, 0, 0.07, 4.6, 0.07, 1, 0, L.TIN, hex('#8f959c'))
  m.box(0, 3.4, 0, 0.3, 0.62, 0.24, 1, 0, L.PAINT, hex('#f2b21c'))
  m.box(0, 3.55, 0.25, 0.13, 0.3, 0.02, 1, 0, L.PAINT, hex('#141821'))
  m.box(0, 3.55, -0.25, 0.13, 0.3, 0.02, 1, 0, L.PAINT, hex('#141821'))
  m.box(0, 4.05, 0, 0.36, 0.06, 0.3, 1, 0, L.TIN, hex('#5c6470'))
  return toGeometry(m.build())
}

/** Speed cameras and slide zones. Both start by themselves as you drive through. */
export class Zones implements Feature {
  private readonly traps: {
    n: number
    x: number
    z: number
    dx: number
    dz: number
    half: number
    mesh: THREE.Mesh | null
    side: number
  }[] = []
  private readonly slides: { n: number; course: Route }[] = []
  /** Both ends of every slide zone. */
  private readonly ends: {
    n: number
    s: number
    way: number
    x: number
    z: number
    half: number
  }[] = []
  private readonly flags = new Map<number, () => void>()
  private lookAt = 0
  /** The slide zone you are in, and what you have scored. */
  private slide: { n: number; s: number; score: number; way: number; out: number } | null = null
  /** The marker you crossed last. It rests until you are 40 m away. */
  private done: Zones['ends'][number] | null = null
  private post: THREE.BufferGeometry | null = null
  private ready = false

  constructor(
    private readonly g: Game,
    private readonly all: Activities
  ) {}

  /** Finds the exact place on the road for each zone. Runs once, on the first drive. */
  private lay() {
    this.ready = true
    const { world: w, nav } = this.g
    TRAPS.forEach((t, n) => {
      const r = w.nearestRoad(t.x, t.z, 80, e => w.edgeClass[e] <= 3)
      if (r)
        this.traps.push({
          n,
          x: r.x,
          z: r.z,
          dx: r.dx,
          dz: r.dz,
          half: w.edgeWidth[r.edge] / 2,
          mesh: null,
          side: 0
        })
    })
    SLIDES.forEach((t, n) => {
      const course = new Route()
      course.course(w, nav, t.stops)
      this.slides.push({ n, course })
      t.range.forEach((s, k) => {
        course.at(s, A)
        this.ends.push({ n, s, way: k ? -1 : 1, x: A.x, z: A.z, half: A.half })
      })
    })
  }

  update(dt: number) {
    const { g } = this
    const p = g.player
    if (!p.inVehicle) {
      if (this.slide) this.endSlide(false)
      return
    }
    if (!this.ready) this.lay()
    const v = p.vehicle
    if (!v || v.spec.class === 'air' || v.spec.class === 'boat') return
    if (g.time > this.lookAt) {
      this.lookAt = g.time + 0.6
      this.dress()
    }
    for (const t of this.traps) {
      if (!t.mesh) continue
      const dx = p.pos.x - t.x
      const dz = p.pos.z - t.z
      const along = dx * t.dx + dz * t.dz
      const side = Math.sign(along)
      if (
        Math.abs(along) < 30 &&
        t.side &&
        side !== t.side &&
        Math.abs(dx * t.dz - dz * t.dx) < t.half + 4
      )
        this.flash(t.n, Math.abs(v.speed) * 3.6)
      t.side = Math.abs(along) < 30 ? side : 0
    }
    this.sliding(dt, v.drift > 0.15 ? v.slip : 0, Math.abs(v.speed))
  }

  /** Stands posts and flags up near you. */
  private dress() {
    const { g } = this
    const p = g.player.pos
    for (const t of this.traps) {
      const near = Math.hypot(t.x - p.x, t.z - p.z) < 300
      if (near && !t.mesh) {
        this.post ??= buildPost()
        const off = t.half + 1.3
        const m = new THREE.Mesh(this.post, g.view.cityMaterial)
        m.position.set(
          t.x + t.dz * off,
          g.surface(t.x + t.dz * off, t.z - t.dx * off),
          t.z - t.dx * off
        )
        m.rotation.y = Math.atan2(t.dx, t.dz)
        m.castShadow = true
        g.view.scene.add(m)
        t.mesh = m
      } else if (!near && t.mesh) {
        g.view.scene.remove(t.mesh)
        t.mesh = null
      }
    }
    for (const { n, course } of this.slides) {
      course.at(SLIDES[n].range[0], A)
      const [ax, az] = [A.x, A.z]
      course.at(SLIDES[n].range[1], A)
      const near = Math.min(Math.hypot(ax - p.x, az - p.z), Math.hypot(A.x - p.x, A.z - p.z)) < 260
      const lit = this.flags.get(n)
      if (near && !lit) {
        const a = g.markers.beacon(ax, az, 4.5, '#ff8a4c')
        const b = g.markers.beacon(A.x, A.z, 4.5, '#ff8a4c')
        this.flags.set(n, () => {
          a()
          b()
        })
      } else if (!near && lit && this.slide?.n !== n) {
        lit()
        this.flags.delete(n)
      }
    }
  }

  private flash(n: number, kmh: number) {
    const a = LIST.find(q => q.id === TRAPS[n].id)
    if (!a || kmh < 40) return
    const { all, g } = this
    const old = all.progress.best.get(a.id)
    const medal = medalFor(a, kmh)
    // Slow passes are ordinary traffic, not an attempt.
    if (!medal && old) return
    const { record, pay } = all.progress.finish(a, kmh)
    if (record && pay) g.pay(pay)
    g.sound.play('cameraClick', { gain: 1.4 })
    all.banner(
      show('speed', kmh),
      medal
        ? `${a.title}. ${TONES[medal]}${record ? ', new best' : ''}`
        : `${a.title}. Bronze needs ${show('speed', a.medals[2])}`,
      medal ? 'good' : 'info'
    )
    if (record) g.save()
  }

  private sliding(dt: number, slip: number, speed: number) {
    const p = this.g.player.pos
    const s = this.slide
    if (!s) {
      if (speed < 5) return
      for (const e of this.ends) {
        const d = Math.hypot(p.x - e.x, p.z - e.z)
        // The marker you finish on must not start the way back at once, or its message covers your medal.
        if (e === this.done && d > 40) this.done = null
        if (d > e.half + 3 || e === this.done) continue
        this.slide = { n: e.n, s: e.s, score: 0, way: e.way, out: 0 }
        live.meter = 0
        this.all.banner(
          SLIDES[e.n].title,
          `Slide to the far marker. Bronze needs ${SLIDES[e.n].medals[2]} points`
        )
        this.hud()
        return
      }
      return
    }
    const { course } = this.slides[s.n]
    const f = course.find(p.x, p.z, s.s - 25, s.s + 25)
    s.s = f.s
    const [from, to] = SLIDES[s.n].range
    if (slip > 0.25 && speed > 6) {
      const add = slip * speed * dt * 9
      const was = Math.floor(s.score / 50)
      s.score += add
      if (Math.floor(s.score / 50) !== was) this.hud()
    }
    live.meter = s.score / SLIDES[s.n].medals[0]
    course.at(s.s, A)
    s.out = Math.hypot(p.x - A.x, p.z - A.z) > 22 || speed < 1.5 ? s.out + dt : 0
    const done = s.way > 0 ? s.s >= to - 2 : s.s <= from + 2
    if (done) {
      this.done = this.ends.find(e => e.n === s.n && e.way !== s.way) ?? null
      this.endSlide(true)
    } else if (s.out > 3) this.endSlide(false)
  }

  private hud() {
    const s = this.slide
    if (!s) return
    const [g, b, c] = SLIDES[s.n].medals
    store.set({
      play: {
        big: { value: `${Math.round(s.score / 10) * 10}`, small: 'Points' },
        meter: {
          label: s.score < c ? `Bronze at ${c}` : s.score < b ? `Silver at ${b}` : `Gold at ${g}`
        }
      }
    })
  }

  private endSlide(full: boolean) {
    const s = this.slide
    this.slide = null
    store.set({ play: null })
    if (!s) return
    if (!full) {
      // Say why no medal came. Someone who only drove across the marker did not try.
      if (s.score >= 40 && this.g.player.health > 0)
        this.all.banner(
          `${Math.round(s.score)} Points`,
          'No medal. You left the road or stopped before the far marker'
        )
      return
    }
    const a = LIST.find(q => q.id === SLIDES[s.n].id)
    if (!a || s.score < 40) return
    const { all, g } = this
    const { medal, record, pay } = all.progress.finish(a, s.score)
    if (pay) g.pay(pay)
    all.banner(
      `${Math.round(s.score)} Points`,
      medal ? `${TONES[medal]}${record ? ', new best' : ''}` : `Bronze needs ${a.medals[2]}`,
      medal ? 'good' : 'info'
    )
    if (record) g.save()
  }
}
