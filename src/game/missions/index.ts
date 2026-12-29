import * as THREE from 'three'
import { shared } from '../../render/shared'
import type { Vehicle, VehicleKind } from '../../vehicles'
import { clearSky } from '../clock'
import type { Game, Goal } from '../game'
import type { Npc } from '../npc'
import { fields } from '../save'
import { type Blip, type Message, store } from '../store'
import { Contacts } from './contacts'
import { fares } from './fares'
import { NOTES } from './messages'
import { DEFAULT_PLAN, type Plan, safePlan } from './plan'
import { type Checkpoint, type MissionDef, MissionEnd, Script } from './script'
import { Site } from './site'
import { Speech } from './speech'
import { STORY } from './story'

/** Vehicles that take passengers for money. */
const HIRES = new Set<VehicleKind>(['auto', 'erickshaw', 'taxi'])

/** Viewpoints that pay out when you photograph them. */
const SPOTS: [id: string, name: string, x: number, z: number][] = [
  ['gangaur', 'Gangaur Ghat', -150, -400],
  ['ambrai', 'Ambrai Ghat', -385, -165],
  ['palace', 'Manek Chowk, City Palace', 20, -60],
  ['jagmandir', 'Jag Mandir Landing', -455, 930],
  ['monsoon', 'Sajjangarh Monsoon Palace', -4440, -1830],
  ['dudhtalai', 'Dudh Talai', 112, 893],
  ['karni', 'Karni Mata Hilltop', 575, 1125],
  ['fateh', 'Fateh Sagar Pal', -545, -2360],
  ['saheli', 'Saheliyon Ki Bari', 200, -2930],
  ['clock', 'Ghanta Ghar', 220, -590],
  ['sukhadia', 'Sukhadia Circle', 808, -2690],
  ['station', 'Udaipur City Station', 1590, 985]
]

const SHOPS: { id: string; name: string; kind: Blip['kind']; x: number; z: number }[] = [
  { id: 'arms', name: 'Bheru Hardware', kind: 'shop', x: 455, z: -1040 },
  { id: 'clinic', name: 'City Clinic', kind: 'hospital', x: 900.6, z: -1293.9 }
]

/** Share of the reward that a replay pays. */
const REPLAY = 0.2
/** What a new player reads before the first mission. */
const FIRST = `Meet ${STORY[0].giver} at the yellow marker`

const reach = (a: THREE.Vector3, x: number, z: number) => Math.hypot(a.x - x, a.z - z)

/** The story, side work, shops, and photo spots: what is open, what is running, and what is done. */
export class Missions {
  readonly done = new Set<string>()
  readonly photos = new Set<string>()
  readonly contacts: Contacts
  active: { def: MissionDef; script: Script } | null = null
  private last: MissionDef | null = null
  /** Where the last failed attempt had got to. */
  private mark: Checkpoint | null = null
  /** Story decisions, by key: 0 for the first answer and 1 for the second. */
  readonly choices = new Map<string, number>()
  /** The robbery plan. */
  plan: Plan = DEFAULT_PLAN
  /** True once you locked it in on the board. */
  planned = false
  readonly site: Site
  /** The answer to the story question on screen. */
  answer: 0 | 1 | null = null
  /** Goals met so far, by mission. */
  private readonly best = new Map<string, boolean[]>()
  private readonly lights = new Map<string, () => void>()
  private messageId = 0
  /** Counts the games started or loaded, so a new game gets no messages meant for the last one. */
  private game = 0
  /** True while a mission is setting itself up. */
  busy = false
  private nearAt = 0
  /** Whoever stands by the marker of an open mission, and that mission. */
  private waiter: { id: string; n: Npc } | null = null

  /** The recorded words of the story, once they are loaded. */
  speech: Speech | null = null

  constructor(private readonly g: Game) {
    void Speech.load().then(s => {
      this.speech = s
    })
    this.contacts = new Contacts(g)
    this.site = new Site(g)
    g.saves.add('missions', {
      write: () => ({
        best: Object.fromEntries(this.best),
        choices: Object.fromEntries(this.choices),
        friends: this.contacts.write(),
        plan: this.plan
      }),
      read: data => {
        this.best.clear()
        this.choices.clear()
        this.contacts.read(fields(fields(data).friends))
        for (const [k, v] of Object.entries(fields(fields(data).choices)))
          if (v === 0 || v === 1) this.choices.set(k, v)
        // Whether Munna can be hired depends on what you did with him.
        this.plan = safePlan(fields(data).plan, this.choices.get('munna') === 0)
        const best = fields(fields(data).best)
        for (const m of STORY) {
          const b = best[m.id]
          if (Array.isArray(b)) this.best.set(m.id, m.goals?.map((_, i) => b[i] === true) ?? [])
        }
      }
    })
  }

  /** Whether the running mission still needs a vehicle. */
  needs(v: Vehicle) {
    return !!this.active?.script.owns(v)
  }

  /** Where a save made during a story mission brings you back. */
  get anchor() {
    const d = this.active?.def
    return d && STORY.includes(d) ? d : null
  }

  get total() {
    return STORY.length
  }

  /** True when a retry can start further on than the beginning. */
  get midway() {
    // After a death the script still winds down, so ask it first.
    return this.active ? this.active.script.mark.parts > 0 : !!this.mark
  }

  get spots() {
    return SPOTS.length
  }

  restore(done: string[], photos: string[]) {
    // Messages still on their way belong to the game that was open before.
    this.game++
    this.done.clear()
    this.photos.clear()
    for (const d of done) if (STORY.some(m => m.id === d)) this.done.add(d)
    for (const p of photos) if (SPOTS.some(s => s[0] === p)) this.photos.add(p)
    this.publish()
  }

  /** Takes the plan from the board and goes back to the game. */
  setPlan(p: Plan) {
    if (store.state.screen !== 'plan') return
    this.plan = safePlan(p, this.choices.get('munna') === 0)
    this.planned = true
    this.g.resume()
    store.set({ plan: null })
  }

  open(m: MissionDef) {
    return !this.done.has(m.id) && m.after.every(a => this.done.has(a))
  }

  /** Sends the mission list to the menus. */
  publish() {
    store.set({
      contacts: this.contacts.list(),
      missions: STORY.map(m => ({
        id: m.id,
        title: m.title,
        giver: m.giver,
        brief: m.brief,
        hero: m.hero,
        reward: Math.round(m.reward * (this.done.has(m.id) ? REPLAY : 1)),
        x: m.x,
        z: m.z,
        goals: (m.goals ?? []).map((q, i) => ({
          text: q.text,
          met: !!this.best.get(m.id)?.[i]
        })),
        status:
          this.active?.def === m
            ? ('active' as const)
            : this.done.has(m.id)
              ? ('done' as const)
              : this.open(m)
                ? ('open' as const)
                : ('locked' as const)
      }))
    })
  }

  /** Between missions, free roam says where the story goes on: the first open mission in story order. */
  nudge() {
    const free = !this.active && !this.busy && !this.g.activities.busy && !store.state.waypoint
    const m = free ? (STORY.find(q => this.open(q)) ?? null) : null
    const text = !m ? '' : m === STORY[0] ? FIRST : `Next: ${m.title}`
    const now = store.state.objective
    if (text && !now) store.set({ objective: text })
    else if (now === this.said && now !== text) store.set({ objective: text })
    this.said = text
    // The ring hides behind carts and trees, so an arrow hangs over it. Next to it, the ring speaks for itself.
    const p = this.g.player.pos
    const show = m && Math.hypot(p.x - m.x, p.z - m.z) > 7 ? m : null
    if (show !== this.arrowed) {
      this.arrow?.()
      this.arrow = show
        ? this.g.markers.follow(
            new THREE.Vector3(show.x, this.g.surface(show.x, show.z) + 0.4, show.z),
            'mission',
            '',
            true
          )
        : null
      this.arrowed = show
    }
    // The mark on the top edge and the line on the map lead there too.
    if (m === this.led) return
    if (this.lead) this.g.dropGoal(this.lead)
    this.led = m
    this.lead = m ? { x: m.x, z: m.z, label: m.giver, kind: 'mission' } : null
    if (this.lead) this.g.setGoal(this.lead)
  }

  private arrow: (() => void) | null = null
  private arrowed: MissionDef | null = null
  private led: MissionDef | null = null
  private lead: Goal | null = null
  private said = ''

  /** Lights the start markers of open missions. */
  refresh(): Promise<unknown> {
    this.publish()
    // Whoever opens a mission must stand there in its first shot.
    const ready = this.g.people.preload(['retainer', 'meera', 'veer'])
    for (const m of STORY) {
      const on = this.open(m) && !this.active
      const off = this.lights.get(m.id)
      if (on && !off)
        this.lights.set(
          m.id,
          this.g.markers.beacon(m.x, m.z, 2.2, m.hero === 'meera' ? '#ff5fa2' : '#ffb02e')
        )
      else if (!on && off) {
        off()
        this.lights.delete(m.id)
      }
    }
    return ready
  }

  /** Sends away whoever waits by a marker. The mission brings its own cast. */
  private dismiss() {
    if (this.waiter && !this.waiter.n.gone) this.g.crowd.drop(this.waiter.n)
    this.waiter = null
  }

  private here() {
    const p = this.g.player
    if (p.inVehicle || this.active) return null
    return STORY.find(m => this.open(m) && reach(p.pos, m.x, m.z) < 2.6) ?? null
  }

  private shop() {
    const p = this.g.player
    return SHOPS.find(s => reach(p.pos, s.x, s.z) < (s.kind === 'garage' ? 9 : 4)) ?? null
  }

  prompt() {
    const m = this.here()
    if (m) return `Press {E} to start ${m.title}`
    const near = this.active ? '' : this.g.economy.prompt()
    if (near) return near
    const p = this.g.player
    const s = this.active ? null : this.shop()
    if (s?.id === 'garage' && p.inVehicle && p.vehicle && p.vehicle.health < 0.98)
      return 'Press {E} to repair your vehicle for ₹120'
    if (s && !p.inVehicle)
      return s.id === 'arms'
        ? 'Press {E} to see what Bheru has behind the counter'
        : s.id === 'clinic' && p.health < 99
          ? 'Press {E} to get treated for ₹100'
          : ''
    if (
      !this.active &&
      p.inVehicle &&
      p.vehicle &&
      HIRES.has(p.vehicle.kind) &&
      !this.g.police.stars
    )
      return 'Press {E} to look for passengers'
    return ''
  }

  private buy() {
    const { g } = this
    const s = this.shop()
    if (!s) return false
    const p = g.player
    const charge = (n: number) => {
      if (g.money < n) {
        g.notify('Not Enough Money', `You need ₹${n}.`, 'bad')
        return false
      }
      g.pay(-n)
      g.sound.play('cash')
      return true
    }
    if (s.id === 'garage' && p.vehicle && charge(120)) {
      g.repair(p.vehicle)
      g.notify('Good as New', 'Pappu beat out every dent.', 'good')
      return true
    }
    if (s.id === 'arms' && !p.inVehicle) {
      g.openShop()
      return true
    }
    if (s.id === 'clinic' && !p.inVehicle && p.health < 99 && charge(100)) {
      p.health = 100
      g.notify('Treated', 'You are back to full health.', 'good')
      return true
    }
    return false
  }

  /** Loads the words of a mission well before anyone says them. */
  private listen(m: MissionDef) {
    if (this.heard.has(m.id)) return
    this.heard.add(m.id)
    void this.g.sound.speech.warm([`story-${m.id}`])
  }
  private readonly heard = new Set<string>()

  /** Puts whoever waits by the nearest marker in their place. The game calls it once before the picture opens. */
  attend() {
    const { g } = this
    this.nearAt = g.time + 0.5
    const { x, z } = g.player.pos
    for (const m of STORY)
      if (this.lights.has(m.id) && Math.hypot(m.x - x, m.z - z) < 90) this.listen(m)
    const m = STORY.find(m => m.waits && this.lights.has(m.id) && Math.hypot(m.x - x, m.z - z) < 70)
    if (this.waiter?.id !== m?.id) this.dismiss()
    if (m?.waits && !this.waiter) {
      let [look, wx, wz] = m.waits
      // With the camera on their side of the marker, their back would fill the picture. They take the far side.
      const eye = g.view.camera.position
      if (Math.hypot(eye.x - wx, eye.z - wz) < Math.hypot(eye.x - m.x, eye.z - m.z))
        [wx, wz] = [2 * m.x - wx, 2 * m.z - wz]
      // They look to the marker, where you will come to stand.
      const n = g.crowd.spawnNpc(look, wx, wz, Math.atan2(m.x - wx, m.z - wz))
      n.keep = true
      n.mood = 'scripted'
      n.team = 'friend'
      this.waiter = { id: m.id, n }
    }
  }

  update(dt: number) {
    const { g } = this
    this.active?.script.update(dt)
    if (g.time > this.nearAt) this.attend()
    this.site.update(dt)
    this.light(dt)
    if (this.busy) return
    if (g.input.hit('use') && !g.player.frozen) {
      const m = this.here()
      if (m) void this.start(m)
      else if (!this.active && !g.activities.prompt()) {
        if (g.economy.use() || this.buy()) return
        const v = g.player.vehicle
        if (g.player.inVehicle && v && HIRES.has(v.kind) && !g.police.stars)
          void this.start(fares(g, v))
      }
    }
  }

  /** Lifts faces out of the dark while people talk at night. */
  private light(dt: number) {
    const f = shared.uFilm.value
    const want = store.state.cinema ? this.g.night * 0.7 : 0
    f.w += (want - f.w) * Math.min(1, dt * 5)
    const { position } = this.g.view.camera
    f.x = position.x
    f.y = position.y + 0.7
    f.z = position.z
  }

  /** Whether a story talk is under way, which nothing may interrupt. */
  get speaking() {
    return !!this.active?.script.speaking || (this.busy && !this.active)
  }

  *blips(): Iterable<Blip> {
    if (this.active) return
    for (const m of STORY)
      if (this.open(m))
        yield { id: m.id, x: m.x, z: m.z, kind: 'mission', label: m.title, pinned: true }
    for (const s of SHOPS) yield { id: s.id, x: s.x, z: s.z, kind: s.kind, label: s.name }
    for (const [id, name, x, z] of SPOTS)
      if (!this.photos.has(id)) yield { id: `photo-${id}`, x, z, kind: 'photo', label: name }
  }

  /** Runs one mission from its title to its card. */
  async start(def: MissionDef, from?: Checkpoint) {
    const { g } = this
    if (this.busy || this.active) return
    g.activities.halt()
    this.busy = true
    this.listen(def)
    if (STORY.includes(def)) this.last = def
    if (def.hero !== g.player.hero) {
      g.player.switchTo(def.hero)
      store.set({ hero: def.hero })
    }
    if (g.police.stars) g.police.reset()
    // A checkpoint keeps the light it had. The sky moves on while you play.
    if (def.hour !== undefined && !from) {
      await clearSky(g, def.hour)
      // The time-lapse may pass a misty dawn, and the weather holds still during a mission.
      g.weather.set('clear', 600, true)
    }
    if (!this.busy) return
    // Going back to a checkpoint keeps what you did before it.
    if (!from) g.cheats.begin()
    const script = new Script(g, from)
    if (STORY.includes(def)) g.traffic.share = 0.5
    this.mark = null
    this.active = { def, script }
    this.busy = false
    this.refresh()
    this.dismiss()
    store.set({ mission: { title: def.title } })
    g.sound.play('missionStart')
    g.later(4.5, () => {
      if (store.state.screen === 'play') store.set({ mission: null })
    })
    const before = { ...g.stats }
    try {
      await def.run(script)
      this.finish(def, script, before)
    } catch (e) {
      const text = e instanceof MissionEnd ? e.text : 'Something went wrong with this mission.'
      if (!(e instanceof MissionEnd))
        console.error(`Mission ${def.id} stopped because of an error.`, e)
      this.close(script)
      this.mark = script.mark.parts ? script.mark : null
      if (def.onEnd) def.onEnd(text)
      else if (text && !STORY.includes(def)) g.notify(def.title, text, 'bad')
      else if (text && store.state.screen === 'play') {
        g.sound.play('missionFail')
        g.input.release()
        g.input.active = false
        store.set({
          screen: 'failed',
          mission: { title: def.title, result: text, checkpoint: this.midway }
        })
      }
    }
  }

  private close(script: Script) {
    script.end(new MissionEnd(''))
    script.dispose()
    this.active = null
    this.g.player.frozen = false
    this.g.police.floor = 0
    this.g.police.enabled = true
    this.g.traffic.enabled = true
    this.g.player.spared = false
    this.g.traffic.share = 1
    this.g.sound.tension(0)
    this.refresh()
  }

  private finish(def: MissionDef, script: Script, before: Record<string, number>) {
    const { g } = this
    const clock = script.clock
    this.close(script)
    const side = !STORY.includes(def)
    const cheated = g.cheats.tainted
    const goals = (def.goals ?? []).map(q => ({ text: q.text, met: !cheated && q.met(script) }))
    const best = this.best.get(def.id)
    this.best.set(
      def.id,
      goals.map((q, i) => q.met || !!best?.[i])
    )
    const again = this.done.has(def.id)
    if (!side) this.done.add(def.id)
    this.refresh()
    if (def.onEnd) def.onEnd(null)
    if (side) return
    const reward = Math.round((def.reward + script.bonus) * (again ? REPLAY : 1))
    g.pay(reward)
    g.sound.play('missionPass')
    g.input.release()
    g.input.active = false
    const m = Math.floor(clock / 60)
    store.set({
      screen: 'passed',
      mission: {
        title: def.title,
        reward,
        stats: [
          ['Time', `${m}:${String(Math.floor(clock % 60)).padStart(2, '0')}`],
          ['Driven', `${(((g.stats.drove ?? 0) - (before.drove ?? 0)) / 1000).toFixed(1)} km`],
          ['Health left', `${Math.round(g.player.health)}%`],
          ...(cheated ? [['Cheats used', 'No medal'] as [string, string]] : [])
        ],
        goals
      }
    })
    g.save()
    const { game } = this
    if (!again)
      for (const n of NOTES[def.id] ?? [])
        if (n.munna === undefined || n.munna === this.choices.get('munna'))
          g.later(n.after, () => {
            // Nobody writes to themselves.
            if (n.from !== g.player.hero && game === this.game) this.text(n.from, n.text)
          })
    for (const next of STORY)
      if (next.after.includes(def.id) && this.open(next))
        this.text(next.giver === 'Meera' ? 'meera' : 'kaka', `${next.title}: ${next.brief}`)
  }

  /** Delivers a phone message. */
  text(from: string, text: string) {
    const m: Message = {
      id: ++this.messageId,
      from,
      text,
      at: Math.floor(this.g.view.sky.hour * 60),
      read: false
    }
    store.set({ messages: [...store.state.messages.slice(-24), m] })
    this.g.later(3, () => {
      this.g.sound.play('phoneRing', { gain: 0.5 })
      this.g.notify(store.state.contacts.find(c => c.id === from)?.name ?? 'Message', text, 'info')
    })
  }

  /** Ends the running mission without a card of its own, as after a death or an arrest. */
  quit() {
    // Leaving during the time-lapse before a mission calls it off.
    this.busy = false
    this.active?.script.end(new MissionEnd(''))
  }

  /** Tries the last mission again, from its last checkpoint unless fresh is set. */
  async retry(fresh?: boolean) {
    const { g, last: m } = this
    if (!m) return
    // Restarting from the pause menu always starts over.
    const from = fresh || this.active ? undefined : (this.mark ?? undefined)
    this.quit()
    g.calm()
    store.set({ screen: 'play', mission: null })
    if (from) {
      const { pos, heading } = g.player
      g.player.revive(pos.x, pos.z, heading)
      // The old attempt has to unwind first.
      await new Promise(r => setTimeout(r))
      g.resume()
      // The mission itself travels to the checkpoint.
      store.set({ screen: 'loading', loading: { label: 'Back to the checkpoint', done: 0 } })
    } else {
      g.player.revive(m.x, m.z, g.player.heading)
      await g.travel(m.x, m.z, g.player.heading)
      g.resume()
    }
    await this.start(m, from)
  }

  /** Starts a replay, or sends you to an open mission, from the pause menu. */
  async startFromMenu(id: string) {
    const m = STORY.find(q => q.id === id)
    if (!m || this.active || !(this.done.has(id) || this.open(m))) return
    this.last = m
    await this.retry(true)
  }

  /** Checks whether a picture was taken at a photo spot. */
  photo() {
    const { g } = this
    for (const [id, name, x, z] of SPOTS)
      if (!this.photos.has(id) && reach(g.player.pos, x, z) < 32) {
        this.photos.add(id)
        g.pay(150)
        g.notify(
          'Photo Spot Found',
          `${name}. ${this.photos.size} of ${SPOTS.length}. You earned ₹150.`,
          'good'
        )
        g.save()
        return
      }
  }
}
