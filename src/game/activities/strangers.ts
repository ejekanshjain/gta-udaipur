import type { Game } from '../game'
import { MissionEnd, Script } from '../missions/script'
import type { Npc } from '../npc'
import { type Blip, store } from '../store'
import type { Activities, Feature } from './index'
import { EVENTS, STRANGERS, type Tale } from './tales'

/** People with a story who wait for you, and small troubles that find you on the street. */
export class Strangers implements Feature {
  /** Who stands where, by the place in STRANGERS. */
  private readonly here = new Map<number, Npc>()
  private running: { m: Script; who: Npc } | null = null
  private lookAt = 0
  /** Quiet time before the next street event, in seconds of play. */
  private eventAt = 100
  private last = -1

  constructor(
    private readonly g: Game,
    private readonly all: Activities
  ) {}

  get busy() {
    return !!this.running
  }

  private open(n: number) {
    const s = STRANGERS[n]
    if (this.all.progress.found.has(s.id)) return false
    const h = this.g.view.sky.hour
    return !s.hours || (h >= s.hours[0] && h < s.hours[1])
  }

  tally() {
    const done = STRANGERS.filter(s => this.all.progress.found.has(s.id)).length
    return { name: 'Strangers', done, of: STRANGERS.length }
  }

  *blips(): Iterable<Blip> {
    if (this.running) return
    for (let i = 0; i < STRANGERS.length; i++) {
      const s = STRANGERS[i]
      if (this.open(i)) yield { id: s.id, x: s.x, z: s.z, kind: 'event', label: s.name }
    }
  }

  private near() {
    const { player } = this.g
    if (this.running || player.state !== 'foot' || player.frozen) return -1
    for (const [i, n] of this.here)
      if (n.alive && !n.downFor && n.pos.distanceTo(player.pos) < 2.6) return i
    return -1
  }

  prompt() {
    const i = this.near()
    return i < 0 ? '' : this.g.police.stars ? '' : `Press {E} to talk to the ${STRANGERS[i].name}`
  }

  use() {
    const i = this.near()
    const who = this.here.get(i)
    if (i < 0 || !who || this.g.police.stars) return
    const s = STRANGERS[i]
    this.here.delete(i)
    who.person.stop()
    void this.run(who, s.tale, s.pays, () => {
      this.all.progress.found.add(s.id)
      const { done, of } = this.tally()
      this.all.banner('A Friend Made', `${s.name}. ${done} of ${of}  +₹${s.pays}`, 'good')
    })
  }

  update(dt: number) {
    const { g } = this
    if (this.running) {
      this.running.m.update(dt)
      return
    }
    if (g.time < this.lookAt) return
    this.lookAt = g.time + 0.8
    this.stand()
    if (g.time > this.eventAt) this.event()
  }

  /** Brings waiting people in as you come near, and lets them go when you leave. */
  private stand() {
    const { g } = this
    const p = g.player.pos
    for (let i = 0; i < STRANGERS.length; i++) {
      const s = STRANGERS[i]
      const d = Math.hypot(s.x - p.x, s.z - p.z)
      const n = this.here.get(i)
      if (n && (d > 130 || n.gone || !n.alive || !this.open(i))) {
        n.keep = false
        if (!n.gone && n.alive) n.mood = 'calm'
        this.here.delete(i)
      } else if (!n && d < 95 && this.open(i) && !g.solidAt(s.x, s.z, g.surface(s.x, s.z))) {
        const r = g.world.nearestRoad(s.x, s.z, 40, () => true)
        const w = g.crowd.spawnNpc(s.look, s.x, s.z, r ? Math.atan2(r.x - s.x, r.z - s.z) : 0)
        w.keep = true
        w.mood = 'scripted'
        w.team = 'friend'
        w.person.play(s.waits, { loop: true })
        this.here.set(i, w)
      }
    }
  }

  /** Starts something on the street close by, when the moment is right. */
  private event() {
    const { g } = this
    const p = g.player
    this.eventAt = g.time + 14
    const calm =
      p.state === 'foot' &&
      !p.frozen &&
      !g.police.stars &&
      p.speed < 7 &&
      g.sound &&
      this.near() < 0
    if (!calm || p.health < 40 || g.activities.prompt() || g.missions.prompt()) return
    const w = g.world
    // Somewhere you can see, on a street with houses.
    const kind = g.crowd.areaKind(p.pos.x, p.pos.z)
    if (kind === 'village') return
    for (let i = 0; i < 8; i++) {
      const a = g.camera.yaw + (Math.random() - 0.5) * 1.2
      const far = 15 + Math.random() * 12
      const r = w.nearestRoad(
        p.pos.x + Math.sin(a) * far,
        p.pos.z + Math.cos(a) * far,
        12,
        e => w.edgeClass[e] <= 6
      )
      if (!r) continue
      const side = w.edgeWidth[r.edge] / 2 + 0.4
      const [x, z] = [r.x + r.dz * side, r.z - r.dx * side]
      const y = g.surface(x, z)
      if (g.solidAt(x, z, y) || w.shoreAt(x, z) < 2 || Math.abs(y - p.pos.y) > 3) continue
      let n = Math.floor(Math.random() * EVENTS.length)
      if (n === this.last) n = (n + 1) % EVENTS.length
      this.last = n
      const e = EVENTS[n]
      const who = g.crowd.spawnNpc(e.look, x, z, Math.atan2(p.pos.x - x, p.pos.z - z))
      who.keep = true
      who.mood = 'scripted'
      g.notify('On the Street', `${e.title} Help, or walk on.`)
      void this.run(
        who,
        e.tale,
        150,
        () => {
          const total = this.all.progress.add('helped')
          this.all.banner('Good Deed', `${total} so far  +₹150`, 'good')
        },
        e.reach
      )
      return
    }
  }

  private async run(who: Npc, tale: Tale, pays: number, won: () => void, reach = 420) {
    const { g } = this
    const m = new Script(g)
    const me = { m, who }
    this.running = me
    // Walking off is an answer too.
    let away = 0
    m.always(dt => {
      const far = who.pos.distanceTo(g.player.pos)
      away = far > reach ? away + dt : 0
      if (away > 3) m.lose('')
      if (g.player.state === 'dead') m.lose('')
      if (!who.alive) m.lose('That was not the help they wanted.')
    })
    try {
      await tale(m, who)
      if (this.running === me) {
        g.pay(pays)
        won()
        g.save()
      }
    } catch (e) {
      if (!(e instanceof MissionEnd))
        console.error('A street event stopped because of an error.', e)
      else if (e.text) g.notify('Never Mind', e.text, 'bad')
    } finally {
      this.close(me)
    }
  }

  private close(me: NonNullable<Strangers['running']>) {
    if (this.running !== me) return
    this.running = null
    const { g } = this
    this.all.act = ''
    me.m.end(new MissionEnd(''))
    me.m.dispose()
    if (!me.who.gone) {
      g.unseat(me.who)
      me.who.keep = false
      me.who.team = 'civilian'
      if (me.who.alive) {
        me.who.person.stop()
        me.who.mood = 'calm'
      }
    }
    g.player.frozen = false
    // The script puts out every light, so the markers here need lighting again.
    this.all.dark()
    this.eventAt = g.time + 170 + Math.random() * 150
    store.set({ objective: '' })
  }

  /** Drops whatever is going on, because a mission or an activity begins. */
  halt() {
    if (this.running) this.close(this.running)
  }
}
