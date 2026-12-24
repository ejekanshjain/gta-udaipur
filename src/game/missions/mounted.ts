import * as THREE from 'three'
import type { Animal, Rein } from '../../animals'
import type { LookId } from '../../people'
import { type Route, spot } from '../driver'
import { MOUNTS, type Ridable } from '../mounts'
import type { Script } from './script'

const A = spot()
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = THREE.MathUtils.clamp

/** Someone on an animal who rides along a route, round vehicles that stand in the way. */
export class Mounted {
  readonly a: Animal
  /** Metres along the route. */
  s: number
  /** Speed they aim for, in m/s. */
  want = 0
  private speed = 0
  private side: number
  private lookAt = 0
  private readonly rein: Rein

  constructor(
    private readonly m: Script,
    kind: Ridable,
    look: LookId,
    private route: Route,
    from: number,
    /** Metres left of the middle of the road where they like to ride. */
    private readonly lane = 0
  ) {
    const { g } = m
    this.s = from
    this.side = lane
    route.at(from, A)
    const [x, z] = [A.x + A.dz * lane, A.z - A.dx * lane]
    this.a = g.fauna.adopt(kind, x, z, Math.atan2(A.dx, A.dz))
    this.rein = {
      x,
      z,
      heading: this.a.heading,
      speed: 0,
      turning: 0,
      front: g.surface(x, z),
      rear: g.surface(x, z),
      air: null,
      swim: false,
      kneel: false,
      buck: 0,
      floor: (x, z) => g.surface(x, z)
    }
    this.a.steerBy(this.rein)
    g.fauna.keepers.rider(this.a, [look])
    m.always(dt => this.update(dt))
    m.after(() => this.leave())
  }

  get position() {
    return this.a.position
  }

  /** How hard the animal throws itself about, from 0 to 1. */
  set wild(v: number) {
    this.rein.buck = v
  }

  /** Carries on along another route from wherever they are. */
  take(route: Route) {
    this.route = route
    this.s = route.find(this.rein.x, this.rein.z, 0, route.length).s
  }

  /** Moves them to a place on the route at once. */
  jump(s: number) {
    this.s = s
    this.speed = 0
    this.route.at(s, A)
    this.rein.x = A.x + A.dz * this.side
    this.rein.z = A.z - A.dx * this.side
    this.rein.heading = Math.atan2(A.dx, A.dz)
    // Animals far away stand still until you come near, so this one has to be put there.
    this.a.position.set(this.rein.x, this.m.g.surface(this.rein.x, this.rein.z), this.rein.z)
    this.a.heading = this.rein.heading
  }

  /** The animal throws its rider and runs on alone. */
  lose() {
    const n = this.m.g.fauna.keepers.unseat(this.a, true)
    if (n) this.m.adopt(n).setMood('flee')
  }

  /** Back to the city: the rider gets off, and the animal wanders away. */
  private leave() {
    const { g } = this.m
    g.fauna.keepers.unseat(this.a)
    if (g.riding.beast === this.a) return
    this.a.steerBy(null)
    g.fauna.release(this.a)
  }

  /** Whether the road is clear of vehicles beside a point ahead. */
  private open(side: number) {
    const { g } = this.m
    for (const v of g.fleet.all) {
      const [dx, dz] = [v.position.x - this.rein.x, v.position.z - this.rein.z]
      const ahead = dx * A.dx + dz * A.dz
      if (ahead < -2 || ahead > 5 + this.speed * 1.6) continue
      const off = dx * A.dz - dz * A.dx + this.side
      const wide =
        v.spec.size.x / 2 + Math.abs(Math.sin(v.heading) * A.dz - Math.cos(v.heading) * A.dx) * 1.2
      if (Math.abs(off - side) < wide + 0.75) return false
    }
    return true
  }

  private update(dt: number) {
    const { rein: r, route } = this
    if (this.a.dead) return
    const { g } = this.m
    this.speed += clamp(this.want - this.speed, -5 * dt, 3.5 * dt)
    this.s = Math.min(route.length, this.s + this.speed * dt)
    route.at(this.s + 1.5 + this.speed * 0.5, A)
    if (g.time > this.lookAt) {
      this.lookAt = g.time + 0.25
      const free = Math.max(0, A.half - 0.9)
      const best = [this.lane, 0, free, -free, free * 0.5, free * -0.5]
        .map(k => clamp(k, -free, free))
        .sort((a, b) => Math.abs(a - this.side) - Math.abs(b - this.side))
      this.goal = best.find(k => this.open(k)) ?? this.goal
    }
    this.side += clamp(this.goal - this.side, -2.4 * dt, 2.4 * dt)
    const [tx, tz] = [A.x + A.dz * this.side, A.z - A.dx * this.side]
    const turn = wrap(Math.atan2(tx - r.x, tz - r.z) - r.heading)
    r.turning = this.speed > 0.2 ? clamp(turn * 3, -2.4, 2.4) : 0
    r.heading += r.turning * dt
    const [sin, cos] = [Math.sin(r.heading), Math.cos(r.heading)]
    r.x += sin * this.speed * dt
    r.z += cos * this.speed * dt
    r.speed = this.speed
    r.front = g.surface(r.x + sin * 0.6, r.z + cos * 0.6, this.a.position.y + 0.6)
    r.rear = g.surface(r.x - sin * 0.6, r.z - cos * 0.6, this.a.position.y + 0.6)
  }
  private goal = 0
}

/** Brings the hero an animal that lets them ride, and waits until they are up. */
export async function saddle(m: Script, kind: Ridable, text: string) {
  const { g } = m
  const a = g.riding.beast?.kind === kind ? g.riding.beast : g.riding.spawn(kind)
  if (!a) return m.fail(`The ${kind} ran away.`)
  m.objective(text)
  const stop = m.track(a, 'objective', MOUNTS[kind].name)
  await m.until(() => {
    if (a.dead) m.lose(`The ${kind} was hurt.`)
    if (a.position.distanceTo(g.player.pos) > 120) m.lose(`You left the ${kind} behind.`)
    return g.riding.riding && g.riding.beast === a
  })
  stop()
  m.objective('')
  return a
}

/** Back to a checkpoint, already in the saddle. */
export async function remount(m: Script, kind: Ridable, x: number, z: number, heading: number) {
  const { g } = m
  await m.resume(x, z, undefined, heading)
  const a = g.riding.spawn(kind)
  if (!a) return m.fail(`The ${kind} ran away.`)
  // It stands beside you, but you want to see where you were going.
  a.heading = heading
  g.player.mount(a)
  await m.until(() => g.riding.riding)
  return a
}
