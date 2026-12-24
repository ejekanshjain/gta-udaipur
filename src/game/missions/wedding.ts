import { Route, spot } from '../driver'
import { prop } from '../life/props'
import type { Script } from './script'

const A = spot()

/** The course through a list of places, by road. */
export function course(m: Script, stops: readonly (readonly [number, number])[]) {
  const r = new Route()
  r.course(m.g.world, m.g.nav, stops)
  return r
}

const BAND = [
  ['student_m', 0, -0.8, null],
  ['saree_1', 0.5, 0.8, null],
  ['ghagra_1', 1.8, -0.9, null],
  ['bandsman', 3.2, -0.7, 'dhol'],
  ['bandsman', 3.2, 0.7, 'dhol'],
  ['bandsman', 4.6, -0.8, 'trumpet'],
  ['bandsman', 4.6, 0.8, 'trumpet'],
  ['tshirt', 2.4, -2.1, 'lights'],
  ['tshirt', 2.4, 2.1, 'lights'],
  ['saree_2', 6.4, -0.8, null],
  ['nehru', 6.6, 0.8, null]
] as const

/** The wedding party. While on is true it walks along the route in front of the groom and dances. s is its place. */
export function procession(m: Script, route: Route, s: number) {
  const { g } = m
  const people = BAND.map(([look, back, side, what]) => {
    route.at(s - back, A)
    const n = m.actor(look, A.x + A.dz * side, A.z - A.dx * side, Math.atan2(A.dx, A.dz))
    if (what) n.person.bone(what === 'dhol' ? 'spine' : 'head').add(prop(what))
    n.person.play(what === 'dhol' || what === 'trumpet' ? 'clap' : 'dance', {
      loop: true,
      upper: true
    })
    return n
  })
  const band = g.sound.band('baraat')
  m.after(() => band?.stop())
  const p = { on: false, s, people }
  m.always(dt => {
    if (p.on) p.s += 1.05 * dt
    people.forEach((n, i) => {
      if (!n.alive || n.downFor > 0) return
      const [, back, side] = BAND[i]
      route.at(Math.max(0, p.s - back), A)
      const [x, z] = [A.x + A.dz * side, A.z - A.dx * side]
      const d = Math.hypot(x - n.pos.x, z - n.pos.z)
      if (d > 0.3) n.moveTo(x, z, d > 3 ? 3 : 1.25, dt)
      else n.halt(dt)
    })
    route.at(Math.max(0, p.s - 4), A)
    band?.update({ x: A.x, y: g.surface(A.x, A.z) + 1.5, z: A.z })
  })
  return p
}
