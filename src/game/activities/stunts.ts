import * as THREE from 'three'
import { toGeometry } from '../../render/materials'
import type { Vehicle } from '../../vehicles'
import { L } from '../../world/layers'
import { hex, MeshBuilder } from '../../world/mesh'
import type { Game } from '../game'
import type { Blip } from '../store'
import type { Activities, Feature } from './index'
import { BRIDGES, JUMPS } from './stunts.data'

/** Ramp size in metres. The run-up is along +z and the lip is at z = LONG. */
const LONG = 11
const HIGH = 1.95
const HALF = 2.3
const STEPS = 6
/** Metres from the lip that make a jump count. */
const NEED = 24
const PRIZE = 300

const V = new THREE.Vector3()
const Q = new THREE.Quaternion()
const lift = (t: number) => HIGH * t ** 1.3

/** Planks on a timber frame with cloth down the sides, built once and shared by every ramp. */
function buildRamp() {
  const m = new MeshBuilder(0, 0)
  const planks = hex('#c99a63')
  const cloth = hex('#ffffff')
  const solid: number[] = []
  const index: number[] = []
  for (let i = 0; i < STEPS; i++) {
    const [a, b] = [i / STEPS, (i + 1) / STEPS]
    const [za, zb, ya, yb] = [a * LONG, b * LONG, lift(a), lift(b)]
    m.quad(
      [
        [HALF, yb, zb],
        [HALF, ya, za],
        [-HALF, ya, za],
        [-HALF, yb, zb]
      ].reverse() as [number, number, number][],
      [
        [0, b * 3],
        [0, a * 3],
        [1.6, a * 3],
        [1.6, b * 3]
      ],
      L.WOOD,
      planks
    )
    for (const s of [1, -1]) {
      const p: [number, number, number][] = [
        [HALF * s, -2.5, s > 0 ? zb : za],
        [HALF * s, -2.5, s > 0 ? za : zb],
        [HALF * s, s > 0 ? ya : yb, s > 0 ? za : zb],
        [HALF * s, s > 0 ? yb : ya, s > 0 ? zb : za]
      ]
      m.quad(
        p,
        p.map(q => [q[2] * 0.5, q[1] * 0.5] as const),
        L.BANDHANI,
        cloth
      )
    }
  }
  // The back, seen by whoever lands and looks round.
  m.quad(
    [
      [-HALF, -2.5, LONG],
      [HALF, -2.5, LONG],
      [HALF, HIGH, LONG],
      [-HALF, HIGH, LONG]
    ],
    [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2]
    ],
    L.WOOD,
    hex('#8a6238')
  )
  // Poles with pennants mark the lip from far away.
  for (const s of [1, -1]) {
    m.box(HALF * s + 0.15 * s, -1, LONG - 0.2, 0.06, 6.2, 0.06, 1, 0, L.WOOD, hex('#d8402c'))
    m.quad(
      [
        [HALF * s + 0.2 * s, 4.2, LONG - 0.2],
        [HALF * s + 1.5 * s, 4.6, LONG - 0.2],
        [HALF * s + 1.5 * s, 4.75, LONG - 0.2],
        [HALF * s + 0.2 * s, 5.1, LONG - 0.2]
      ],
      [
        [0, 0],
        [1, 0.4],
        [1, 0.6],
        [0, 1]
      ],
      L.PAINT,
      hex(s > 0 ? '#ffb91f' : '#ff2f7d')
    )
  }
  for (let i = 0; i <= STEPS; i++) {
    const [z, y] = [(i / STEPS) * LONG, lift(i / STEPS)]
    solid.push(-HALF, y, z, HALF, y, z, -HALF, -2.5, z, HALF, -2.5, z)
    if (!i) continue
    const [a, b] = [(i - 1) * 4, i * 4]
    index.push(a, b, a + 1, a + 1, b, b + 1)
    index.push(a, a + 2, b, b, a + 2, b + 2, a + 1, b + 1, a + 3, b + 1, b + 3, a + 3)
  }
  const e = STEPS * 4
  index.push(e, e + 2, e + 1, e + 1, e + 2, e + 3)
  return { geometry: toGeometry(m.build()), solid, index }
}

/** Sixteen ramps out in the hills, and the bridges you can fly under. Both run in the open city, with no start card. */
export class Stunts implements Feature {
  private model: ReturnType<typeof buildRamp> | null = null
  private readonly shown = new Map<number, THREE.Mesh>()
  private lookAt = 0
  private flight: {
    n: number
    v: Vehicle
    from: THREE.Vector3
    time: number
    /** Seconds since the wheels came down. */
    down: number
    metres: number
    shot: { eye: THREE.Vector3; look: THREE.Vector3; fov: number }
  } | null = null
  private under = -1

  constructor(
    private readonly g: Game,
    private readonly all: Activities
  ) {}

  tally() {
    const { found } = this.all.progress
    const ids = [...JUMPS.map(j => j[0]), ...BRIDGES.map(b => b[0])]
    return { name: 'Jumps and Bridges', done: ids.filter(i => found.has(i)).length, of: ids.length }
  }

  *blips(): Iterable<Blip> {
    const { found } = this.all.progress
    const p = this.g.player.pos
    // Finished jumps stay on the map only while you are near.
    for (const [id, name, x, z] of JUMPS)
      if (!found.has(id) || Math.abs(x - p.x) + Math.abs(z - p.z) < 500)
        yield { id, x, z, kind: 'stunt', label: name }
    if (this.g.player.vehicle?.spec.class === 'air')
      for (const [id, name, x, z] of BRIDGES)
        if (!found.has(id)) yield { id, x, z, kind: 'stunt', label: `Fly under: ${name}` }
  }

  update(dt: number) {
    const { g } = this
    if (g.time > this.lookAt) {
      this.lookAt = g.time + 0.5
      this.place()
    }
    if (this.flight) this.fly(dt)
    else this.watch()
    this.bridges()
  }

  /** Raises ramps close by and takes distant ones down. */
  private place() {
    const { g } = this
    const p = g.player.pos
    JUMPS.forEach(([id, , x, z, h], n) => {
      const d = Math.hypot(x - p.x, z - p.z)
      const mesh = this.shown.get(n)
      if (mesh && d > 420) {
        g.view.scene.remove(mesh)
        g.physics.removeStatic(id)
        this.shown.delete(n)
      } else if (!mesh && d < 380) {
        this.model ??= buildRamp()
        const m = new THREE.Mesh(this.model.geometry, g.view.cityMaterial)
        m.position.set(x, g.ground.at(x, z) - 0.05, z)
        m.rotation.y = h
        m.castShadow = m.receiveShadow = true
        m.updateMatrixWorld()
        g.view.scene.add(m)
        const pos = new Float32Array(this.model.solid)
        for (let i = 0; i < pos.length; i += 3) {
          V.fromArray(pos, i).applyMatrix4(m.matrixWorld).toArray(pos, i)
        }
        g.physics.addStatic(id, { pos, index: new Uint32Array(this.model.index) })
        this.shown.set(n, m)
      }
    })
  }

  /** Waits for a fast vehicle to leave a lip in the right direction. */
  private watch() {
    const { player } = this.g
    const v = player.inVehicle ? player.vehicle : null
    if (!v || !this.shown.size || v.speed < 10 || !('grounded' in v.sim) || v.sim.grounded) return
    for (const [n, m] of this.shown) {
      const h = JUMPS[n][4]
      const [sx, sz] = [Math.sin(h), Math.cos(h)]
      const lx = m.position.x + sx * LONG
      const lz = m.position.z + sz * LONG
      const ahead = (v.position.x - lx) * sx + (v.position.z - lz) * sz
      const side = Math.abs((v.position.x - lx) * sz - (v.position.z - lz) * sx)
      if (ahead < -2 || ahead > 7 || side > HALF + 0.8 || Math.cos(v.heading - h) < 0.8) continue
      const eye = new THREE.Vector3(lx + sx * 27 + sz * 15, 0, lz + sz * 27 - sx * 15)
      eye.y = Math.max(this.g.ground.at(eye.x, eye.z) + 2, m.position.y - 6)
      this.flight = {
        n,
        v,
        from: v.position.clone(),
        time: 0,
        down: 0,
        metres: 0,
        shot: { eye, look: v.position.clone(), fov: 50 }
      }
      this.g.camera.shot = this.flight.shot
      this.g.tempo = 0.38
      this.g.sound.play('whoosh', { gain: 1.2, rate: 0.6 })
      return
    }
  }

  private fly(dt: number) {
    const { g } = this
    const f = this.flight
    if (!f) return
    const { v } = f
    f.time += dt
    f.shot.look.copy(v.position)
    if (g.player.vehicle !== v && !f.down) {
      f.down = 1e-6
      g.tempo = 1
    }
    // On its roof or its side it never touches a wheel down, so watch its height as well.
    const low = v.position.y - g.surface(v.position.x, v.position.z) < 1.1
    const air = 'grounded' in v.sim && v.sim.grounded === 0 && !(low && f.time > 0.7)
    if (air) {
      // A steady hand on the nose, so a good run-up lands on its wheels.
      const w = v.body.angvel()
      const k = Math.exp(-dt * 5)
      v.body.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true)
    }
    if (!f.down) {
      f.metres = Math.hypot(v.position.x - f.from.x, v.position.z - f.from.z)
      // Touching down ends the slow motion, and the next second shows whether you keep it upright.
      if ((air || f.time < 0.4) && f.time < 8) return
      f.down = 1e-6
      g.tempo = 1
      return
    }
    f.down += dt
    if (f.down > 0.5 && g.camera.shot === f.shot) {
      g.camera.shot = null
      g.camera.snap(g.player.focus)
    }
    if (f.down < 1.1) return
    this.flight = null
    V.set(0, 1, 0).applyQuaternion(Q.copy(v.quaternion))
    const kept = g.player.vehicle === v && !v.wrecked && V.y > 0.6
    const [id, name] = JUMPS[f.n]
    const text = `${f.metres.toFixed(1)} m`
    if (!kept) this.all.banner('Crash Landing', text, 'bad')
    else if (f.metres < NEED) this.all.banner('Too Short', `${text}. You need ${NEED} m.`, 'bad')
    else {
      const { found } = this.all.progress
      const fresh = !found.has(id)
      found.add(id)
      const old = this.all.progress.totals[id] ?? 0
      this.all.progress.totals[id] = Math.max(old, f.metres)
      const pay = fresh ? PRIZE : f.metres > old ? 40 : 0
      if (pay) g.pay(pay)
      const { done, of } = this.tally()
      this.all.banner(
        fresh ? 'Stunt Jump!' : f.metres > old ? 'New Best!' : 'Stunt Jump',
        fresh ? `${name}, ${text}. ${done} of ${of}` : text,
        'good'
      )
      g.sound.play('cheer', { gain: 0.8 })
      if (fresh) g.save()
    }
  }

  /** Calls off a jump in progress. */
  halt() {
    if (!this.flight) return
    if (this.g.camera.shot === this.flight.shot) this.g.camera.shot = null
    this.flight = null
    this.g.tempo = 1
  }

  /** Notices an aircraft that passes under a bridge deck. */
  private bridges() {
    const { g, all } = this
    const v = g.player.inVehicle ? g.player.vehicle : null
    if (v?.spec.class !== 'air') return
    const { x, y, z } = v.position
    for (let i = 0; i < BRIDGES.length; i++) {
      const [id, name, bx, bz, reach] = BRIDGES[i]
      if (Math.hypot(x - bx, z - bz) > reach || all.progress.found.has(id)) continue
      const deck = g.deckY(x, z)
      const below = deck !== null && y < deck - 1.2
      if (below) this.under = i
      else if (this.under === i) {
        this.under = -1
        if (v.wrecked) return
        all.progress.found.add(id)
        g.pay(PRIZE)
        const { done, of } = this.tally()
        all.banner('Under the Bridge!', `${name}. ${done} of ${of}`, 'good')
        g.save()
      }
      return
    }
  }
}
