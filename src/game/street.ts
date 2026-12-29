import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patch } from '../render/shared'
import { ROAD } from '../world/data'
import { box, crate, paint } from './debris'
import type { Game } from './game'
import type { Npc } from './npc'
import type { Car } from './traffic'

const CARTS = 4
const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const E = new THREE.Euler()
const P = new THREE.Vector3()
const ONE = new THREE.Vector3(1, 1, 1)
const AT = { x: 0, z: 0, dx: 0, dz: 1 }

/** A vendor who pushes a fruit cart along the left edge of a street. */
export interface Cart {
  n: Npc
  edge: number
  s: number
  /** 1 from the first node to the second, or -1 back. */
  dir: 1 | -1
  at: THREE.Vector3
  heading: number
  /** Women sell vegetables, and men cry out what they have. */
  voice: 'vegetableSeller' | 'hawker'
  /** Metres it swings out into the road to get past a parked vehicle, and when to look again. */
  out: number
  outTo: number
  lookAt: number
  /** How far the cart has toppled in radians, or null while it stands. */
  tip: number | null
}

/** Two drivers who stopped to shout at each other. */
interface Spat {
  cars: [Car, Car]
  people: [Npc, Npc]
  until: number
  back: boolean
}

function cartShape() {
  const wood: [number, number, number] = [126, 84, 50]
  const parts = [
    box(0.95, 0.06, 1.6, 0, 0.82, 0, wood),
    box(0.04, 0.14, 1.6, 0.47, 0.9, 0, [70, 120, 96]),
    box(0.04, 0.14, 1.6, -0.47, 0.9, 0, [70, 120, 96]),
    box(0.95, 0.14, 0.04, 0, 0.9, 0.8, [70, 120, 96]),
    box(0.05, 0.05, 0.6, 0.34, 0.86, -1, wood),
    box(0.05, 0.05, 0.6, -0.34, 0.86, -1, wood),
    box(0.7, 0.04, 0.04, 0, 0.86, -1.28, wood)
  ]
  for (const x of [-0.5, 0.5])
    for (const z of [-0.5, 0.5]) {
      parts.push(
        paint(
          new THREE.TorusGeometry(0.29, 0.03, 6, 18).rotateY(Math.PI / 2).translate(x, 0.32, z),
          [44, 42, 42]
        ),
        box(0.02, 0.54, 0.03, x, 0.32, z, [150, 152, 156]),
        box(0.02, 0.03, 0.54, x, 0.32, z, [150, 152, 156])
      )
    }
  for (const z of [-0.5, 0.5]) parts.push(box(1, 0.05, 0.05, 0, 0.32, z, [60, 60, 62]))
  for (const x of [-0.42, 0.42])
    for (const z of [-0.5, 0.5]) parts.push(box(0.05, 0.5, 0.05, x, 0.57, z, wood))
  const fruits: [number, number, number][] = [
    [232, 122, 26],
    [188, 40, 34],
    [214, 186, 52]
  ]
  fruits.forEach((c, i) => {
    for (const g of crate(c)) parts.push(g.translate(i === 1 ? 0.2 : -0.12, 1, -0.45 + i * 0.45))
  })
  return mergeGeometries(parts)
}

/** Marigold strings and a rosette for the bonnet and roof of a wedding car. Sized for the Rajdhani Mark 4. */
function garlandShape() {
  const parts: THREE.BufferGeometry[] = []
  const flower = (x: number, y: number, z: number, i: number, r = 0.045) =>
    parts.push(
      paint(
        new THREE.IcosahedronGeometry(r, 0).translate(x, y, z),
        i % 5 === 0 ? [240, 236, 226] : i % 2 ? [240, 140, 20] : [246, 186, 32]
      )
    )
  const string = (a: number[], b: number[], n: number) => {
    for (let i = 0; i <= n; i++) {
      const t = i / n
      flower(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, i)
    }
  }
  for (const s of [-1, 1]) {
    string([0.62 * s, 1.13, 0.86], [0, 0.98, 1.98], 15)
    string([0.3 * s, 1.17, 0.88], [0, 0.98, 1.98], 13)
    string([0.56 * s, 1.63, 0.2], [0.56 * s, 1.63, -0.85], 11)
  }
  string([-0.56, 1.63, 0.2], [0.56, 1.63, 0.2], 11)
  for (let i = 0; i < 12; i++)
    flower(Math.cos(i * 0.52) * 0.13, 1 + Math.sin(i * 0.52) * 0.13, 2.04, i, 0.06)
  flower(0, 1, 2.08, 1, 0.09)
  return mergeGeometries(parts)
}

/** Handcarts, quarrels between drivers, and wedding cars. Adds the friction of a real bazaar to the traffic. */
export class Street {
  readonly carts: Cart[] = []
  private readonly spats: Spat[] = []
  private readonly mesh: THREE.InstancedMesh
  private readonly garland: THREE.InstancedMesh
  private cartAt = 0
  private spatAt = 30

  constructor(private readonly g: Game) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })
    patch(m, 'street', { open: 'thing' })
    this.mesh = new THREE.InstancedMesh(cartShape(), m, CARTS)
    this.garland = new THREE.InstancedMesh(garlandShape(), m, 4)
    for (const i of [this.mesh, this.garland]) {
      i.geometry.computeVertexNormals()
      i.count = 0
      i.frustumCulled = false
      i.castShadow = i.receiveShadow = true
      g.fleet.group.add(i)
    }
  }

  update(dt: number) {
    const { time, traffic } = this.g
    const { cars } = traffic
    const seen = (p: THREE.Vector3) => traffic.inView(p)
    // A mission that empties the road sends the vendors home as well.
    if (!traffic.enabled) {
      if (this.carts.length) this.clear()
      this.cartAt = time + 3
    }
    if (time > this.cartAt) {
      this.cartAt = time + 3
      this.bring(seen)
    }
    if (time > this.spatAt) {
      this.spatAt = time + 5
      if (this.quarrel(cars, seen)) this.spatAt = time + 45 + Math.random() * 60
    }
    for (let i = this.carts.length - 1; i >= 0; i--)
      if (!this.push(this.carts[i], dt, seen)) this.carts.splice(i, 1)
    for (let i = this.spats.length - 1; i >= 0; i--)
      if (!this.argue(this.spats[i], dt)) this.spats.splice(i, 1)
    this.draw(cars)
  }

  /** Starts a vendor on a town street out of sight. */
  private bring(seen: (p: THREE.Vector3) => boolean) {
    const { world: w, player, crowd, people, view } = this.g
    const { hour } = view.sky
    if (this.carts.length >= CARTS || hour < 7 || hour > 21.5) return
    const a = Math.random() * 6.28
    const r = 35 + Math.random() * 60
    const hit = w.nearestRoad(
      player.pos.x + Math.sin(a) * r,
      player.pos.z + Math.cos(a) * r,
      25,
      e =>
        w.edgeClass[e] >= ROAD.secondary &&
        w.edgeClass[e] <= ROAD.street &&
        w.edgeWidth[e] > 4.5 &&
        w.edgeLen[e] > 40 &&
        !w.deck[e]
    )
    if (!hit) return
    const area = crowd.areaKind(hit.x, hit.z)
    P.set(hit.x, player.pos.y + 1, hit.z)
    if (area === 'village' || P.distanceTo(player.pos) < 30 || seen(P)) return
    const sex = Math.random() < 0.5 ? 'f' : 'm'
    const looks = people.crowdFor(area).filter(l => {
      const i = people.info(l)
      return !i.child && i.sex === sex
    })
    if (!looks.length) return
    const dir = Math.random() < 0.5 ? 1 : -1
    const n = crowd.spawnNpc(
      looks[Math.floor(Math.random() * looks.length)],
      hit.x,
      hit.z,
      Math.atan2(hit.dx * dir, hit.dz * dir)
    )
    n.mood = 'scripted'
    n.keep = true
    const c: Cart = {
      n,
      edge: hit.edge,
      s: hit.s,
      dir,
      at: new THREE.Vector3(),
      heading: n.heading,
      voice: sex === 'f' ? 'vegetableSeller' : 'hawker',
      out: 0,
      outTo: 0,
      lookAt: 0,
      tip: null
    }
    this.g.talk.cast(n, c.voice)
    this.lane(c, 0)
    n.pos.set(P.x, this.g.surface(P.x, P.z), P.z)
    c.at.copy(n.pos)
    this.carts.push(c)
  }

  /** Puts P on the vendor's line, some metres ahead of where they are. */
  private lane(c: Cart, ahead: number) {
    const { world: w } = this.g
    w.along(c.edge, THREE.MathUtils.clamp(c.s + ahead * c.dir, 0, w.edgeLen[c.edge]), AT)
    const off = (w.edgeWidth[c.edge] / 2 - 0.75 - c.out) * c.dir
    P.set(AT.x + AT.dz * off, 0, AT.z - AT.dx * off)
  }

  /** Walks one cart along. Returns false once it is gone. */
  private push(c: Cart, dt: number, seen: (p: THREE.Vector3) => boolean) {
    const { world: w, crowd, player, fleet, sound, debris, traffic } = this.g
    const { n } = c
    const far = c.at.distanceTo(player.pos)
    if (far > 130 || (far > 80 && !seen(c.at))) {
      if (!n.gone) crowd.drop(n)
      return false
    }
    if (c.tip !== null) {
      c.tip = Math.min(1.45, c.tip + dt * 4)
      return true
    }
    if (!n.alive || n.gone || n.downFor > 0 || n.mood !== 'scripted') {
      // Left standing where the vendor dropped it.
      n.keep = false
      return true
    }
    c.s += c.dir * 0.85 * dt
    if (c.s < 6 || c.s > w.edgeLen[c.edge] - 6) c.dir = c.dir === 1 ? -1 : 1
    if (this.g.time > c.lookAt) {
      c.lookAt = this.g.time + 0.4
      const { out } = c
      c.out = 0
      const shut = [1, 2.6, 4.2].some(ahead => {
        this.lane(c, ahead)
        return this.g.parkedAt(P.x, P.z, 0.55)
      })
      c.out = out
      c.outTo = shut ? Math.min(2, w.edgeWidth[c.edge] / 2) : 0
    }
    c.out += (c.outTo - c.out) * Math.min(1, dt * 0.9)
    this.lane(c, 1.6)
    n.moveTo(P.x, P.z, 0.95, dt)
    const turn = n.heading - c.heading
    c.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 3)
    c.at.set(n.pos.x + Math.sin(c.heading) * 1.55, n.pos.y, n.pos.z + Math.cos(c.heading) * 1.55)
    for (const v of fleet.all) {
      if (v.mode === 'rail' || Math.abs(v.speed) < 2.5) continue
      if (Math.abs(v.position.x - c.at.x) > 7 || Math.abs(v.position.z - c.at.z) > 7) continue
      if (v.gap(c.at) > 0.5) continue
      c.tip = 0
      sound.play('crashCart', { at: c.at })
      debris.spill(c.at)
      if (c.voice === 'vegetableSeller')
        this.g.talk.tell(c.voice, 'bumped', c.at, v === player.vehicle, 1.4)
      n.mood = 'calm'
      n.keep = false
      if (v === player.vehicle) {
        traffic.reckless.tell('bump', 0.8, n)
        n.setMood('hunt')
      } else n.setMood('flee')
      break
    }
    return true
  }

  /** Finds two vehicles close behind each other, out of sight, and has the drivers get out. */
  private quarrel(cars: readonly Car[], seen: (p: THREE.Vector3) => boolean) {
    const { player, time, crowd, police } = this.g
    if (this.spats.length || police.stars) return false
    const fit = (c: Car) =>
      c.v.mode === 'rail' && c.v.spec.class !== 'heavy' && time > c.halt && c.speed > 0.5
    for (const a of cars) {
      const d = a.v.position.distanceTo(player.pos)
      if (!fit(a) || d < 35 || d > 100 || seen(a.v.position)) continue
      const b = cars.find(
        o =>
          o !== a &&
          fit(o) &&
          !seen(o.v.position) &&
          Math.cos(o.heading - a.heading) > 0.9 &&
          o.v.position.distanceTo(a.v.position) < 9
      )
      if (!b) continue
      const until = time + 24 + Math.random() * 14
      const people = [a, b].map(c => {
        c.halt = until + 8
        c.hollow = true
        for (const p of c.riders) p.dispose()
        c.riders.length = 0
        const door = this.door(c)
        const n = crowd.spawnNpc(c.crew[0], door.x, door.z, c.heading)
        n.mood = 'scripted'
        n.person.play('argue', { loop: true, upper: true })
        return n
      }) as [Npc, Npc]
      this.spats.push({ cars: [a, b], people, until, back: false })
      return true
    }
    return false
  }

  private door(c: Car) {
    return P.copy(c.v.spec.seats[0].door).applyQuaternion(c.v.quaternion).add(c.v.position)
  }

  /** Runs one quarrel. Returns false once both drivers are back at the wheel. */
  private argue(s: Spat, dt: number) {
    const { time, crowd } = this.g
    const [a, b] = s.people
    const broken = s.people.some(
      n => !(s.back && n.gone) && (!n.alive || n.gone || n.mood !== 'scripted' || n.downFor > 0)
    )
    const lost = s.cars.some(c => c.v.mode !== 'rail' || !this.g.fleet.all.has(c.v))
    if (broken || lost) {
      for (const n of s.people) {
        n.person.stop('argue')
        if (n.mood === 'scripted') n.mood = 'calm'
      }
      for (const c of s.cars) {
        c.hollow = false
        c.halt = 0
      }
      return false
    }
    if (time < s.until) {
      // They meet beside the vehicles, on the drivers' side, not halfway through a bonnet.
      const [c] = s.cars
      const out = Math.sign(c.v.spec.seats[0].door.x) * 0.7
      const [mx, mz] = [out * Math.cos(c.v.heading), -out * Math.sin(c.v.heading)]
      const [da, db] = s.cars.map(o => this.door(o).clone())
      const [x, z] = [(da.x + db.x) / 2 + mx, (da.z + db.z) / 2 + mz]
      const gap = a.pos.distanceTo(b.pos)
      s.people.forEach((n, i) => {
        const o = s.people[1 - i]
        if (gap > 1.15) n.moveTo(x, z, 1.5, dt)
        else {
          n.halt(dt)
          n.face(o.pos.x, o.pos.z, dt)
        }
      })
      if (Math.random() < dt * 0.35)
        this.g.talk.react(Math.random() < 0.5 ? a : b, 'insult', { loud: 1.2 })
      return true
    }
    let left = 0
    s.people.forEach((n, i) => {
      if (n.gone) return
      if (!s.back) n.person.stop('argue')
      const c = s.cars[i]
      const door = this.door(c)
      if (n.moveTo(door.x, door.z, 1.9, dt) > 0.7 && time < s.until + 8) {
        left++
        return
      }
      crowd.drop(n)
      c.hollow = false
      c.halt = time + 0.8
    })
    s.back = true
    return left > 0
  }

  private draw(cars: readonly Car[]) {
    this.carts.forEach((c, i) => {
      Q.setFromEuler(E.set(0, c.heading, c.tip ?? 0, 'YXZ'))
      P.copy(c.at)
      if (c.tip) P.y += Math.sin(c.tip) * 0.5
      this.mesh.setMatrixAt(i, M.compose(P, Q, ONE))
    })
    this.mesh.count = this.carts.length
    this.mesh.instanceMatrix.needsUpdate = true
    let k = 0
    for (const c of cars)
      if (c.wedding && k < 4 && c.v.level >= 0)
        this.garland.setMatrixAt(k++, M.compose(c.v.position, c.v.quaternion, ONE))
    this.garland.count = k
    this.garland.instanceMatrix.needsUpdate = true
  }

  clear() {
    for (const c of this.carts) if (!c.n.gone) this.g.crowd.drop(c.n)
    this.carts.length = 0
    for (const s of this.spats) for (const n of s.people) if (!n.gone) this.g.crowd.drop(n)
    this.spats.length = 0
  }
}
