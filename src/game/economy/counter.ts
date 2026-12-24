import * as THREE from 'three'
import type { Game } from '../game'
import { type Command, type CounterRow, type CounterView, store } from '../store'

/** One tab of a counter. */
export interface Shelf {
  name: string
  rows: CounterRow[]
}

/** What stands behind a counter. Shops, garages, wardrobes, and front doors each bring their own. */
export interface Desk {
  title: string
  hindi: string
  keeper?: string
  face?: number
  greeting: string
  verb: string
  turns?: boolean
  /** The shelves as they are now. Built again after every purchase. */
  shelves(): Shelf[]
  /** You look at a thing, in one of its colours. */
  see?(id: string, swatch: number, tab: number): void
  /** You buy or use a thing. Return what the keeper says. */
  pick(id: string, swatch: number, tab: number): string | undefined
  /** Points the camera. Runs every frame, so it must not allocate. turn is how far you spun the view. */
  frame(
    shot: { eye: THREE.Vector3; look: THREE.Vector3; fov: number },
    turn: number,
    tab: number
  ): void
  close?(): void
}

type Act = Extract<Command, { do: 'counter' }>

/** Runs the one counter you stand at: its tabs, prices, camera, and what the interface shows. */
export class Counter {
  desk: Desk | null = null
  private shelves: Shelf[] = []
  private tab = 0
  private line = ''
  private turn = 0
  private turnTo = 0
  private seen = ''
  /** The colour you last looked at for each thing. */
  private readonly swatches = new Map<string, number>()
  private readonly shot = { eye: new THREE.Vector3(), look: new THREE.Vector3(), fov: 38 }

  constructor(private readonly g: Game) {}

  open(desk: Desk) {
    const { g } = this
    this.desk = desk
    this.tab = 0
    this.turn = this.turnTo = 0
    this.line = desk.greeting
    this.swatches.clear()
    this.shelves = desk.shelves()
    this.seen = ''
    g.input.release()
    g.input.clear()
    g.input.active = false
    g.player.frozen = true
    desk.frame(this.shot, 0, 0)
    g.camera.shot = this.shot
    this.clear(true)
    this.publish('desk')
  }

  close(resume = true) {
    const { desk, g } = this
    if (!desk) return
    this.desk = null
    desk.close?.()
    g.camera.shot = null
    this.clear(false)
    g.player.frozen = false
    store.set({ desk: null })
    if (resume) store.send({ do: 'resume' })
  }

  /** Hides passers-by who would block the view, and brings them back. */
  private clear(on: boolean) {
    const { eye, look } = this.shot
    const dx = look.x - eye.x
    const dz = look.z - eye.z
    const l = Math.hypot(dx, dz) || 1
    for (const n of this.g.crowd.all) {
      const x = n.pos.x - eye.x
      const z = n.pos.z - eye.z
      const along = (x * dx + z * dz) / l
      const aside = Math.abs(x * dz - z * dx) / l
      n.person.root.visible = !(on && !n.keep && along > -1 && along < l + 0.5 && aside < 1.4)
    }
  }

  /** Something changed behind the counter, so its rows are read again. */
  refresh(line?: string) {
    if (!this.desk) return
    if (line) this.line = line
    this.shelves = this.desk.shelves()
    this.publish()
  }

  private swatchOf(r: CounterRow) {
    return this.swatches.get(r.id) ?? r.swatch ?? 0
  }

  private publish(screen = store.state.screen) {
    const d = this.desk
    if (!d) return
    const view: CounterView = {
      title: d.title,
      hindi: d.hindi,
      keeper: d.keeper,
      face: d.face,
      line: this.line,
      tabs: this.shelves.map(s => s.name),
      tab: this.tab,
      rows: this.shelves[this.tab]?.rows ?? [],
      verb: d.verb,
      turns: d.turns
    }
    store.set({ screen, desk: view })
  }

  command(c: Act) {
    const d = this.desk
    if (!d) return
    if (c.act === 'close') return this.close()
    if (c.act === 'turn') {
      this.turnTo += c.n
      return
    }
    if (c.act === 'tab') {
      const n = this.shelves.length
      this.tab = (((this.tab + c.n) % n) + n) % n
      this.seen = ''
      this.shelves = d.shelves()
      this.publish()
      return
    }
    if (!('id' in c)) return
    const row = this.shelves[this.tab]?.rows.find(r => r.id === c.id)
    if (!row) return
    if (c.act === 'swatch') {
      this.swatches.set(row.id, c.n)
      this.shelves = d.shelves()
    }
    const color = this.swatchOf(row)
    if (c.act === 'pick') {
      if (row.state !== 'locked') this.line = d.pick(row.id, color, this.tab) ?? this.line
      if (this.desk === d) this.refresh()
      return
    }
    const key = `${row.id}:${color}`
    if (key !== this.seen) {
      this.seen = key
      d.see?.(row.id, color, this.tab)
    }
    if (c.act === 'swatch') this.publish()
  }

  /** The colour chosen for a row, so a desk can price it. */
  chosen(id: string) {
    return this.swatches.get(id)
  }

  update(dt: number) {
    if (!this.desk) return
    this.turn += (this.turnTo - this.turn) * Math.min(1, dt * 7)
    this.desk.frame(this.shot, this.turn, this.tab)
    this.clear(true)
  }
}
