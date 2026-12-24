import type { Game } from '../game'
import { type Blip, store } from '../store'
import { Chute } from './chute'
import { LIST } from './list'
import { Paintings } from './paintings'
import { better, MEDALS, Progress, show } from './progress'
import { Strangers } from './strangers'
import { Stunts } from './stunts'
import { Tricks } from './tricks'
import { type Activity, type Kind, live, type Outcome, type Tally } from './types'
import { Zones } from './zones'

const COLORS: Record<Kind, string> = {
  race: '#7ef0c8',
  stunt: '#ff8a4c',
  job: '#ffe14d',
  game: '#c79bff',
  ride: '#9fdcff',
  fight: '#ff5a4a'
}
/** Side jobs you can start from the driver's seat, by vehicle. */
const DUTY: Record<string, string> = { police: 'job-police', ambulance: 'job-ambulance' }
const BETS = [100, 500, 2000]
/** Beacons light up within this many metres. */
const NEAR = 110

/** A part of the free city that runs by itself, such as stunt jumps or street events. */
export interface Feature {
  update(dt: number): void
  blips?(): Iterable<Blip>
  /** What E does here, or an empty string. */
  prompt?(): string
  /** Drops whatever is under way, because a mission or an activity begins. */
  halt?(): void
  /** Runs when you press E while the prompt shows. */
  use?(): void
  tally?(): Tally
}

/** Everything to do outside the story: where it starts, what is running, and what you have won. */
export class Activities {
  readonly progress = new Progress()
  readonly features: Feature[]
  readonly chute: Chute
  private readonly strangers: Strangers
  /** What E does for the story under way, such as "grab the goat". */
  act = ''
  /** Blips of the running activity. */
  readonly marks: Blip[] = []
  private readonly lights = new Map<Activity, () => void>()
  /** True while the tow rope can be tied on, for the prompt. */
  hook = false
  private near: Activity | null = null
  private lookAt = 0
  private card: Activity | null = null
  private bet = 0
  private bannerId = 0

  constructor(private readonly g: Game) {
    this.chute = new Chute(g)
    this.strangers = new Strangers(g, this)
    this.features = [
      this.strangers,
      new Paintings(g, this),
      new Stunts(g, this),
      new Tricks(g, this),
      new Zones(g, this)
    ]
    g.saves.add('activities', {
      write: () => this.progress.write(),
      read: d => this.progress.read(d)
    })
  }

  /** Flashes large words in the middle of the picture, such as a countdown or a trick. */
  banner(text: string, small = '', tone: 'info' | 'good' | 'bad' = 'info') {
    store.set({ banner: { id: ++this.bannerId, text, small, tone } })
  }

  /** True while a street story holds you. */
  get busy() {
    return this.strangers.busy
  }

  update(dt: number) {
    const { g } = this
    this.chute.update(dt)
    if (g.missions.active) {
      if (this.lights.size) this.dark()
      this.near = null
      return
    }
    for (const f of this.features) f.update(dt)
    if (g.time > this.lookAt) this.look()
    if (g.input.hit('use') && !g.player.frozen && !this.act) {
      if (this.near) this.open(this.near)
      else if (!this.strangers.busy) this.features.find(q => q.prompt?.())?.use?.()
    }
  }

  /** Lights the markers close by and finds the one you stand on. */
  private look() {
    const { g } = this
    this.lookAt = g.time + 0.25
    const p = g.player
    this.near = null
    for (const a of LIST) {
      if (a.auto) continue
      const d = Math.hypot(a.x - p.pos.x, a.z - p.pos.z)
      const lit = this.lights.get(a)
      if (d < NEAR && !lit) {
        this.lights.set(a, g.markers.beacon(a.x, a.z, 1.7, COLORS[a.kind], a.y))
      } else if (d > NEAR + 20 && lit) {
        lit()
        this.lights.delete(a)
      }
      const high = Math.abs(p.pos.y - (a.y ?? g.ground.at(a.x, a.z))) < 3.5
      if (d < (p.inVehicle ? 5 : 2.4) && high && p.speed < 6) this.near = a
    }
    // Work that belongs to a vehicle starts wherever you sit in one.
    const job = p.inVehicle && p.speed < 3 ? DUTY[p.vehicle?.kind ?? ''] : undefined
    if (!this.near && job) this.near = LIST.find(a => a.id === job) ?? null
  }

  /** Ends whatever street story is under way, because something bigger begins. */
  halt() {
    for (const f of this.features) f.halt?.()
  }

  /** Puts out every marker. Those close by light up again within a moment. */
  dark() {
    for (const off of this.lights.values()) off()
    this.lights.clear()
  }

  prompt() {
    const c = this.chute.prompt()
    if (c) return c
    if (this.act) return `Press {E} to ${this.act}`
    if (this.hook) return 'Press {E} to tie the rope'
    if (this.g.missions.active) return ''
    const a = this.near
    if (a) return this.g.police.stars ? 'Lose the police first' : `Press {E} for ${a.title}`
    if (this.strangers.busy) return ''
    for (const f of this.features) {
      const t = f.prompt?.()
      if (t) return t
    }
    return ''
  }

  *blips(): Iterable<Blip> {
    yield* this.marks
    if (this.g.missions.active) return
    for (const a of LIST) yield { id: a.id, x: a.x, z: a.z, kind: a.kind, label: a.title }
    for (const f of this.features) if (f.blips) yield* f.blips()
  }

  /** Shows the start card. */
  private open(a: Activity) {
    const { g } = this
    if (g.police.stars || (g.player.state !== 'foot' && g.player.state !== 'driving')) return false
    this.card = a
    const best = this.progress.best.get(a.id)
    g.input.release()
    g.input.clear()
    g.input.active = false
    g.sound.play('uiSelect')
    store.set({
      screen: 'activity',
      activity: {
        id: a.id,
        kind: a.kind,
        title: a.title,
        hindi: a.hindi,
        brief: a.brief,
        medals: a.plain ? [] : MEDALS.map((m, i) => [m, show(a.unit, a.medals[i])]),
        best: best ? show(a.unit, best.score) : '',
        medal: best?.medal ?? null,
        bets: a.bets ? [0, ...BETS.filter(b => b <= g.money)] : [],
        wins: a.bets?.[1] ?? '',
        times: a.bets?.[2] ?? 0,
        keys: a.keys
      }
    })
    return true
  }

  /** Handles the buttons on both cards and in the pause menu. */
  command(c: { act: 'start'; bet: number } | { act: 'close' | 'again' | 'leave' }) {
    const { g } = this
    const a = this.card
    if (c.act === 'start') {
      g.resume()
      if (!a) return
      this.bet = Math.min(c.bet, g.money)
      void this.begin(a)
    } else if (c.act === 'again') void this.again()
    else if (c.act === 'leave') {
      g.resume()
      g.missions.quit()
    } else g.resume()
  }

  private async again() {
    const { g } = this
    const a = this.card
    if (!a) return g.resume()
    const p = g.player
    const heading = a.heading ?? p.heading
    if (Math.hypot(p.pos.x - a.x, p.pos.z - a.z) > 160) await g.travel(a.x, a.z, heading)
    p.place(a.x, a.z, heading, a.y)
    p.health = Math.max(p.health, 70)
    g.resume()
    this.bet = Math.min(this.bet, g.money)
    await this.begin(a)
  }

  private async begin(a: Activity) {
    const { g } = this
    if (this.bet) g.pay(-this.bet)
    store.send({ do: 'clearWaypoint' })
    this.dark()
    live.clock = live.meter = live.mark = 0
    let out: Outcome | null = null
    await g.missions.start({
      id: a.id,
      // The start card named it already.
      title: '',
      giver: '',
      brief: '',
      hero: g.player.hero,
      reward: 0,
      x: a.x,
      z: a.z,
      after: [],
      run: async m => {
        out = await a.run(m, a, o => {
          out = o
        })
      },
      onEnd: failed => this.finish(a, out, failed)
    })
  }

  private finish(a: Activity, out: Outcome | null, failed: string | null) {
    const { g } = this
    this.marks.length = 0
    // Games clear the grass from their ground.
    g.view.clutter.enabled = g.settings.quality !== 'low'
    store.set({ play: null, mission: null, route: null })
    // Death, arrest, and leaving have their own cards or none.
    if (store.state.screen !== 'play' || failed === '') {
      if (out && !a.plain && !g.cheats.tainted) this.bank(a, out)
      return
    }
    if (a.plain && out) return
    const cheated = g.cheats.tainted
    const won = out && !cheated ? this.progress.finish(a, out.score) : null
    let pay = won?.pay ?? 0
    const lines = [...(out?.lines ?? [])]
    if (out && cheated) lines.push(['Cheats used', 'No medal'])
    if (this.bet) {
      const [goal, , times] = a.bets ?? [0, '', 0]
      const held = won && out && (out.score === goal || better(a.unit, out.score, goal))
      const win = held ? this.bet * times : 0
      lines.push(['Bet', win ? `Won ₹${win - this.bet}` : `Lost ₹${this.bet}`])
      pay += win
    }
    if (pay) g.pay(pay)
    g.sound.play(won?.medal ? 'missionPass' : 'missionFail')
    g.input.release()
    g.input.clear()
    g.input.active = false
    const best = this.progress.best.get(a.id)
    store.set({
      screen: 'result',
      result: {
        title: a.title,
        medal: won?.medal ?? null,
        failed: failed ?? '',
        score: out ? show(a.unit, out.score) : '',
        record: !!won?.record && (best?.plays ?? 0) > 1,
        best: best ? show(a.unit, best.score) : '',
        pay: pay + (out?.earned ?? 0),
        lines
      }
    })
    if (won) g.save()
  }

  /** Keeps what you reached before you died, got arrested, or left, such as the waves you beat. */
  private bank(a: Activity, out: Outcome) {
    const { g } = this
    const { medal, pay } = this.progress.finish(a, out.score)
    if (pay) g.pay(pay)
    const score = show(a.unit, out.score)
    g.notify(a.title, medal ? `${score}. That is ${medal}, for ₹${pay}.` : `You reached ${score}.`)
  }

  /** Every group of things to do and how far you are through it. */
  tallies(): Tally[] {
    const group = (name: string, list: Activity[]) => ({
      name,
      done: list.filter(a => this.progress.best.get(a.id)?.medal).length,
      of: list.length
    })
    const kinds: [string, Kind[]][] = [
      ['Races', ['race']],
      ['Stunts and Flying', ['stunt']],
      ['Side Jobs', ['job']],
      ['Games', ['game']],
      ['Survival', ['fight']]
    ]
    const { missions: m } = this.g
    return [
      { name: 'Story', done: m.done.size, of: store.state.missions.length },
      ...kinds.map(([n, k]) =>
        group(
          n,
          LIST.filter(a => k.includes(a.kind) && !a.plain)
        )
      ),
      ...this.features.flatMap(f => (f.tally ? [f.tally()] : [])),
      { name: 'Photo Spots', done: m.photos.size, of: m.spots }
    ].filter(t => t.of > 0)
  }

  /** Sends progress to the pause menu. */
  publish() {
    store.set({
      tallies: this.tallies(),
      activities: LIST.map(a => {
        const b = this.progress.best.get(a.id)
        return {
          id: a.id,
          kind: a.kind,
          title: a.title,
          brief: a.brief,
          medal: b?.medal ?? null,
          best: b ? show(a.unit, b.score) : '',
          done: !!b?.medal,
          x: a.x,
          z: a.z
        }
      }),
      playing:
        !!this.g.missions.active && !!this.card && this.g.missions.active.def.id === this.card.id
    })
  }
}
