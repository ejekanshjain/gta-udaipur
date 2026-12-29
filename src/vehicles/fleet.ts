import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { GROUP } from '../game/physics'
import { shared } from '../render/shared'
import { hash } from '../world/rand'
import { Copter, Plane } from './air'
import type { Env } from './body'
import { JOINTS } from './digger'
import { Effects } from './effects'
import { Lamps } from './lamps'
import { type Library, loadLibrary, type Part } from './models'
import { CAPACITY, Renderer } from './render'
import type { Tuning } from './specs'
import { pickColor, RICKSHAWS, SPECS } from './specs'
import type { Mode, VehicleKind } from './types'
import { Vehicle } from './vehicle'
import { Wakes } from './wakes'
import { Hull, swell } from './water'
import { Bike, SHRED, type Wheel, Wheels } from './wheels'

const V = new THREE.Vector3()
const W = new THREE.Vector3()
const F = new THREE.Vector3()
const U = new THREE.Vector3()
const L = new THREE.Vector3()
const EYE = new THREE.Vector3()
const TINT = new THREE.Color()
const TURN = new THREE.Quaternion()
/** Torn-off panels bounce off the street and each other, but never stop a vehicle or trip a person. */
const LITTER = (0x0010 << 16) | 0x0011

/** Parts that only some vehicles wear, and the share that does. Drivers who live off their vehicle are twice as careful. */
const WORN: Record<string, number> = { charm: 0.32, rack: 0.24 }
const DIESEL = new Set<VehicleKind>(['auto', 'bolero', 'tempo', 'jeep', 'scorpio', 'ambassador'])
const ELECTRIC = new Set<VehicleKind>(['escooter', 'erickshaw'])
const HIRED = new Set<VehicleKind>([
  'taxi',
  'auto',
  'erickshaw',
  'tempo',
  'truck',
  'tanker',
  'bus',
  'minibus'
])

/** What the drawing code needs to know about a model's moving parts. */
interface Rig {
  parts: { index: number; name: string; pivot: Part['pivot']; box: Part['box']; r: number }[]
  firstWheel: number
  /** Point and tilt of the steering axis on bikes and the rickshaw. */
  head: [number, number, number]
  rake: number
}

const LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const SERIES = 'ABCDEFGHJKLMNPRSTUVWXYZ'

/** RJ 27 plates packed three letters to a number, the way material.ts reads them. */
/** Packs up to ten letters and digits for the shader that draws number plates. */
function packPlate(text: string): [number, number, number, number] {
  const at = (i: number) => (i < text.length ? LETTERS.indexOf(text[i]) : 36)
  const pack = (i: number) => at(i) * 1369 + at(i + 1) * 37 + at(i + 2)
  return [pack(0), pack(3), pack(6), pack(9)]
}

/** The registration every vehicle has until someone buys a better one. */
export function plateOf(seed: number) {
  const r = (n: number) => hash(seed, n, 77)
  const series = SERIES[Math.floor(r(1) * SERIES.length)] + SERIES[Math.floor(r(2) * SERIES.length)]
  return `RJ27${series}${String(Math.floor(r(3) * 9000) + 1000)}`
}

/** Every vehicle in the world: spawning, physics, drawing, damage, and effects. */
export class Fleet {
  readonly group = new THREE.Group()
  readonly effects = new Effects()
  private readonly wakes = new Wakes()
  /** Called when a burning vehicle blows up. The fleet has already hurt nearby vehicles. */
  onExplode: ((v: Vehicle, at: THREE.Vector3) => void) | null = null
  private readonly draw: Renderer
  private readonly lamps = new Lamps()
  private readonly list = new Set<Vehicle>()
  private readonly byCollider = new Map<number, Vehicle>()
  private readonly rigs = new Map<string, Rig>()
  private count = 0
  private time = 0

  static library: Promise<Library> | null = null

  /** Downloads the models once. Call it before creating a fleet. */
  static async load() {
    Fleet.library ??= loadLibrary()
    ready = await Fleet.library
  }

  constructor(
    private readonly world: RAPIER.World,
    private readonly env: Env
  ) {
    if (!ready) throw new Error('Fleet.load() must finish before the fleet is created.')
    this.draw = new Renderer(ready)
    this.group.add(this.draw.group, this.effects.group, this.lamps.group, this.wakes.mesh)
    for (const [name, m] of ready.models) {
      const bikeFront = m.parts.find(p => p.name === 'wheelF')
      const rake = RICKSHAWS.has(name as VehicleKind) ? 0.28 : 0.46
      const r = bikeFront ? (bikeFront.box[4] - bikeFront.box[1]) / 2 : 0
      const z = bikeFront ? bikeFront.pivot[2] - Math.tan(rake) * (0.95 - r) - 0.04 : 0
      this.rigs.set(name, {
        parts: m.parts
          .map((p, index) => ({
            index,
            name: p.name,
            pivot: p.pivot,
            box: p.box,
            r: (p.box[4] - p.box[1]) / 2
          }))
          .slice(1),
        firstWheel: Math.max(
          1,
          m.parts.findIndex(p => p.name.startsWith('wheel'))
        ),
        head: [0, 0.95, z],
        rake
      })
    }
  }

  get all(): ReadonlySet<Vehicle> {
    return this.list
  }

  spawn(
    kind: VehicleKind,
    x: number,
    y: number,
    z: number,
    heading: number,
    o: { color?: number; mode?: Mode; tuning?: Tuning; top?: number } = {}
  ) {
    const seed = ++this.count
    let slot = this.draw.take(kind)
    if (slot < 0) {
      // The oldest parked vehicle out of view makes room.
      for (const v of this.list)
        if (v.mode === 'rest' && v.level < 0) {
          this.remove(v)
          break
        }
      slot = this.draw.take(kind)
      if (slot < 0)
        throw new Error(
          `The fleet already holds ${CAPACITY} vehicles, so a ${kind} can't be added.`
        )
    }
    const model = ready?.models.get(kind)
    if (!model) throw new Error(`No vehicle model is called ${kind}.`)
    const color = o.color ?? pickColor(kind, hash(seed, 3, 11))
    // Parked vehicles sleep from the start, so they must begin with their wheels on the ground.
    if ((o.mode ?? 'rest') === 'rest' && SPECS[kind].class !== 'boat') {
      const ground = this.env.ground(x, z)
      if (Math.abs(ground - y) < 1) y = ground
    }
    const v = new Vehicle(
      this.world,
      this.env,
      kind,
      model,
      slot,
      seed,
      color,
      x,
      y,
      z,
      heading,
      o.mode ?? 'rest',
      o.tuning,
      o.top
    )
    model.parts.forEach((p, i) => {
      const share = WORN[p.name]
      if (share && hash(seed, 41, i) > share * (HIRED.has(kind) ? 2 : 1)) v.bare |= 1 << i
    })
    this.list.add(v)
    for (const h of v.handles) this.byCollider.set(h, v)
    TINT.setHex(color)
    const age = hash(seed, 5, 23)
    const clean =
      kind === 'sports' ||
      kind === 'muscle' ||
      kind === 'tuner' ||
      kind === 'fortuner' ||
      kind === 'airliner' ||
      kind === 'plane' ||
      kind === 'heli'
        ? 0.12
        : v.spec.class === 'boat'
          ? 0
          : 0.42
    this.draw.set(slot, 0, TINT.r, TINT.g, TINT.b, clean + age * age * clean * 1.4)
    this.draw.set(slot, 3, ...packPlate(plateOf(seed * 7919)))
    this.draw.set(slot, 4, this.rig(v).firstWheel, 0, 0, 0)
    v.onDent = (n, at, depth) => this.draw.setDent(slot, n, at.x, at.y, at.z, depth)
    return v
  }

  /** Repaints a vehicle and changes its finish, artwork, plate, lamps, and how clean it is. Colours are 0xrrggbb. */
  restyle(
    v: Vehicle,
    s: {
      color: number
      finish: number
      art: number
      artColor: number
      plate: string
      /** Headlamp colour, or 0 for the usual warm white. */
      lamps: number
      dirt: number
    }
  ) {
    TINT.setHex(s.color)
    this.draw.set(v.slot, 0, TINT.r, TINT.g, TINT.b, s.dirt)
    this.draw.set(v.slot, 3, ...packPlate(s.plate))
    this.draw.set(v.slot, 13, s.finish, s.art, s.artColor, s.lamps)
  }

  /** The plate a vehicle came with. */
  plateOf(v: Vehicle) {
    return plateOf(v.seed * 7919)
  }

  remove(v: Vehicle) {
    if (!this.list.delete(v)) return
    for (const h of v.handles) this.byCollider.delete(h)
    this.world.removeRigidBody(v.body)
    this.draw.give(v.slot)
  }

  fromCollider(handle: number) {
    return this.byCollider.get(handle) ?? null
  }

  /** Parks a diesel locomotive and coaches in a straight line. (x, y, z) is the front of the locomotive at rail height. */
  addTrain(x: number, y: number, z: number, heading: number, coaches: number) {
    const turn = new THREE.Quaternion().setFromAxisAngle(V.set(0, 1, 0), heading)
    let back = 0
    for (let i = 0; i <= coaches; i++) {
      const name = i ? 'coach' : 'loco'
      const box = ready?.models.get(name)?.box
      const slot = this.draw.take(name)
      if (!box || slot < 0)
        throw new Error(`The fleet has no room or model for a ${name}, so the train is incomplete.`)
      const long = box[5] - box[2]
      back += long / 2 + (i ? 0.1 : 0)
      const at = new THREE.Vector3(x - Math.sin(heading) * back, y, z - Math.cos(heading) * back)
      back += long / 2
      TINT.setHex(i ? 0xffffff : 0x9c2f22)
      this.draw.set(slot, 0, TINT.r, TINT.g, TINT.b, 0.5)
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(at.x, at.y, at.z).setRotation(turn)
      )
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(1.55, 1.7, long / 2 - 0.3)
          .setTranslation(0, 2.2, 0)
          .setCollisionGroups(GROUP.world),
        body
      )
      this.train.push({ slot, at, turn: turn.clone(), radius: long / 2 })
    }
  }
  /** The parked train, engine first. A ride may move it, and must put it back. */
  readonly train: {
    slot: number
    at: THREE.Vector3
    turn: THREE.Quaternion
    radius: number
  }[] = []

  private rig(v: Vehicle) {
    return this.rigs.get(v.kind) as Rig
  }

  /** Call before each fixed physics step. */
  step(h: number) {
    this.time += h
    for (const v of this.list) if (v.mode !== 'rail') this.brush(v, h)
    for (const v of this.list) v.step(h)
  }

  /** Frees rail traffic that a fast vehicle is about to hit. */
  private brush(a: Vehicle, h: number) {
    if (a.body.isSleeping()) return
    const { v } = a.frame
    if (v.x * v.x + v.z * v.z < 6) return
    const [ax, az] = [a.position.x, a.position.z]
    for (const b of this.list) {
      if (b.mode !== 'rail') continue
      const [dx, dz] = [b.now.x - ax, b.now.z - az]
      const reach = (a.spec.size.z + b.spec.size.z) * 0.62 + 1.5
      if (dx * dx + dz * dz > reach * reach || Math.abs(b.now.y - a.position.y) > 4) continue
      const s = b.speed
      const bh = b.heading
      const [rx, rz] = [v.x - Math.sin(bh) * s, v.z - Math.cos(bh) * s]
      const closing = (rx * dx + rz * dz) / Math.max(0.1, Math.hypot(dx, dz))
      if (closing < 2.4) continue
      if (overlap(a, b, rx * h * 2.5, rz * h * 2.5)) b.knock()
    }
  }

  /** Call once per frame, after physics. alpha is how far the frame sits between two steps. */
  update(dt: number, alpha: number, camera: THREE.Camera, night: number) {
    const { draw, lamps, effects } = this
    draw.begin(camera)
    EYE.setFromMatrixPosition(camera.matrixWorld)
    lamps.begin(draw.group.position)
    let mine: Vehicle | null = null
    let near = 900
    for (const v of this.list) {
      v.spring(dt)
      v.smooth(alpha)
      const far = v.position.distanceToSquared(EYE)
      if (v.mode === 'driven' && !v.dazed && far < near) {
        near = far
        mine = v
      }
      this.wear(v, dt, far)
      const radius = Math.max(v.spec.size.x, v.spec.size.z) * 0.5
      this.shiver(v)
      const level = draw.show(
        v.slot,
        v.position,
        v.quaternion,
        radius,
        far < 60 && v.mode === 'driven'
      )
      v.level = level
      if (level < 0 && far > 900) continue
      if (v.panels.size) v.flap(dt)
      this.pose(v, dt)
      if (v.torn) {
        this.shed(v, v.torn)
        this.onShed?.(v)
      }
      this.shine(v, night, far)
      if (v.spec.class === 'boat' && far < 250000) this.trail(v)
      if (far < 8100) this.emit(v, dt, far)
    }
    for (const t of this.train) draw.show(t.slot, t.at, t.turn, t.radius, false)
    this.litter()
    this.spotlight(mine, night)
    lamps.end()
    draw.end()
    effects.update(dt, EYE)
    this.wakes.update(dt)
  }

  /** Engines shake the body at idle, most of all in a rickshaw. */
  private shiver(v: Vehicle) {
    if (!v.engineOn || v.level !== 0 || v.spec.class === 'air' || v.spec.class === 'boat') return
    const size =
      v.kind === 'auto' || v.kind === 'tractor'
        ? 0.0035
        : v.kind === 'escooter' || v.kind === 'erickshaw'
          ? 0
          : v.kind === 'truck' || v.kind === 'tanker' || v.kind === 'digger' || v.kind === 'bullet'
            ? 0.002
            : 0.0006
    const a = size * (1.2 - v.rpm * 0.7)
    v.position.y += Math.sin(this.time * 88 + v.seed) * a
    v.position.x += Math.sin(this.time * 71 + v.seed * 2) * a * 0.6
  }

  /** Fire, smoke, and the final bang. */
  private wear(v: Vehicle, dt: number, far: number) {
    if (v.burning && !v.wrecked) {
      v.health = Math.max(0, v.health - dt * 0.032)
      if (v.health <= 0) this.explode(v)
    }
    if (v.health > 0.55 && !v.wrecked) return
    if (far > 40000) return
    v.smoke += dt * (v.burning ? 26 : v.wrecked ? 5 : 9 * (1 - v.health))
    while (v.smoke > 1) {
      v.smoke -= 1
      const front =
        v.spec.class === 'bike' ? 0 : v.kind === 'plane' || v.spec.class === 'car' ? 0.36 : 0.3
      V.set(
        (Math.random() - 0.5) * v.spec.size.x * 0.5,
        v.spec.size.y * 0.62,
        v.spec.size.z * front
      )
        .applyQuaternion(v.quaternion)
        .add(v.position)
      if (v.burning && !v.wrecked && Math.random() < 0.72)
        this.effects.puff('fire', V.x, V.y, V.z, 0.75, 0, 0.6, 0, 0.35)
      else
        this.effects.puff(
          v.burning || v.wrecked ? 'soot' : 'smoke',
          V.x,
          V.y,
          V.z,
          v.wrecked ? 0.7 : 0.55,
          0,
          0.8,
          0,
          0.3
        )
    }
  }

  /** Called when a vehicle falls into water, with its speed. */
  onSplash: ((v: Vehicle, speed: number) => void) | null = null
  /** Runs when a panel comes off. */
  onShed: ((v: Vehicle) => void) | null = null

  /** Blows a vehicle up, throws it, and hurts what stands close. */
  explode(v: Vehicle) {
    if (v.wrecked) return
    v.health = 0
    v.wrecked = true
    v.burning = true
    v.engineOn = v.lights = v.siren = false
    v.broken.fill(1)
    if (v.mode === 'rail') v.knock()
    const at = new THREE.Vector3().copy(v.position)
    at.y += v.spec.size.y * 0.4
    const size = THREE.MathUtils.clamp(v.spec.size.z / 4.2, 0.6, 2)
    this.effects.explode(at.x, at.y, at.z, size)
    for (let i = 0; i < 5; i++)
      v.dent(
        W.set(
          (Math.random() - 0.5) * v.spec.size.x,
          v.spec.size.y * (0.4 + Math.random() * 0.4),
          (Math.random() - 0.5) * v.spec.size.z
        ),
        0.22
      )
    v.body.wakeUp()
    v.body.applyImpulse({ x: 0, y: v.spec.mass * 4.6, z: 0 }, true)
    v.body.applyTorqueImpulse(
      {
        x: (Math.random() - 0.5) * v.frame.inertia.x * 2,
        y: 0,
        z: (Math.random() - 0.5) * v.frame.inertia.z * 3
      },
      true
    )
    for (const o of this.list) {
      if (o === v || o.kind === 'airliner') continue
      const d = o.position.distanceTo(at)
      const reach = 7 * size
      if (d > reach) continue
      const k = 1 - d / reach
      o.knock()
      o.body.wakeUp()
      V.copy(o.position)
        .sub(at)
        .setY(0.7)
        .normalize()
        .multiplyScalar(o.spec.mass * 6 * k)
      o.body.applyImpulse(V, true)
      o.damage(0.75 * k, at)
    }
    const lid = v.model.parts.findIndex(p => p.name === 'bonnet')
    if (lid > 0 && !v.panels.get(lid)?.gone) this.shed(v, lid)
    this.onExplode?.(v, at)
    this.draw.set(v.slot, 2, 0, 1, 0, Math.min(6, v.dents))
  }

  /** Writes wheel, door, steering, and rotor positions. */
  private pose(v: Vehicle, dt: number) {
    const { draw } = this
    const rig = this.rig(v)
    const { sim, slot } = v
    const rail = v.mode === 'rail'
    const steer = rail ? v.railSteer : sim.steer
    if (rail && sim instanceof Copter) sim.rotor += dt * 34
    const wheels = sim instanceof Wheels ? sim.wheels : null
    const { head, rake } = rig
    const [ay, az] = [Math.cos(rake), -Math.sin(rake)]
    for (const p of rig.parts) {
      const n = p.name
      const loose = v.panels.get(p.index)
      if (loose?.gone || (v.bare >> p.index) & 1) {
        draw.hide(slot, p.index)
        continue
      }
      if (n.startsWith('wheel')) {
        let spin = 0
        let lift = 0
        let front = p.pivot[2] > 0
        if (n.startsWith('wheelT')) {
          draw.carried(slot, p.index, p.pivot, v.hitchSpin, HITCH, 0, 1, 0, v.hitch)
          continue
        }
        if (rail) {
          spin = v.railSpin / p.r
          if (v.spec.class !== 'bike') lift = p.pivot[0] * v.roll - p.pivot[2] * v.nod
        }
        if (!rail && wheels) {
          const w = wheels.find((q: Wheel) => q.part === p.index)
          if (w) {
            spin = w.spin
            // The drawn body leans further than the real one, so take that out again.
            lift = THREE.MathUtils.clamp(w.squash, -0.12, 0.13) + w.x * v.roll - w.z * v.nod
            front = w.front
          }
        }
        if (n === 'wheelF' && v.kind !== 'plane')
          draw.carried(slot, p.index, p.pivot, spin, head, 0, ay, az, steer, lift)
        else draw.wheel(slot, p.index, p.pivot, spin, front ? steer : 0, lift)
      } else if (n === 'fork') draw.turn(slot, p.index, head, 0, ay, az, steer)
      else if (n === 'steer') {
        const tilt = Math.atan2(p.box[5] - p.box[2], p.box[4] - p.box[1])
        draw.turn(slot, p.index, p.pivot, 0, Math.sin(tilt), Math.cos(tilt), steer * 3.4)
      } else if (n.startsWith('door')) this.door(v, p, dt)
      else if (n === 'bonnet' || n === 'boot') {
        if (!loose) draw.still(slot, p.index)
        else {
          const front = n === 'bonnet'
          HINGE[0] = 0
          HINGE[1] = p.box[4]
          HINGE[2] = front ? p.box[2] : p.box[5]
          draw.turn(slot, p.index, HINGE, 1, 0, 0, (front ? -1 : 1) * loose.open * 1.05)
        }
      } else if (n === 'loader') draw.turn(slot, p.index, p.pivot, 1, 0, 0, -v.arms.front * 1.05)
      else if (n === 'boom') draw.turn(slot, p.index, p.pivot, 1, 0, 0, -v.arms.back * 0.75)
      else if (n === 'scoop')
        // The bucket tips back a little, so it keeps its load on the way up.
        this.onArm(slot, p, JOINTS.loader, -v.arms.front * 1.05, -Math.min(0.4, v.arms.front * 2))
      else if (n === 'dipper')
        this.onArm(slot, p, JOINTS.boom, -v.arms.back * 0.75, v.arms.back * 0.95)
      else if (n === 'trolley') draw.turn(slot, p.index, HITCH, 0, 1, 0, v.hitch)
      else if (n === 'motor') draw.turn(slot, p.index, MOTOR, 0, 1, 0, -steer * 0.9)
      else if (n === 'prop' && sim instanceof Plane)
        draw.turn(slot, p.index, p.pivot, 0, 0, 1, sim.propeller)
      else if (n === 'rotor' && sim instanceof Copter)
        draw.turn(slot, p.index, p.pivot, 0, 1, 0, sim.rotor)
      else if (n === 'tail' && sim instanceof Copter)
        draw.turn(slot, p.index, p.pivot, 1, 0, 0, sim.rotor * 4.6)
    }
  }

  /** Turns a part by angle while the arm that holds it swings about its own joint. */
  private onArm(
    slot: number,
    p: { index: number; pivot: readonly number[] },
    joint: readonly number[],
    swing: number,
    angle: number
  ) {
    const [y, z] = [p.pivot[1] - joint[1], p.pivot[2] - joint[2]]
    const [c, s] = [Math.cos(swing), Math.sin(swing)]
    this.draw.turn(slot, p.index, p.pivot, 1, 0, 0, angle, 0, y * c - z * s - y, y * s + z * c - z)
  }

  /** Doors and lids lying on the road, oldest first. */
  private readonly scraps: {
    slot: number
    body: RAPIER.RigidBody
    middle: THREE.Vector3
    born: number
  }[] = []

  /** Tears a panel off and lets it tumble down the road. */
  private shed(v: Vehicle, part: number) {
    v.torn = 0
    const p = v.panels.get(part)
    if (p) p.gone = true
    else v.panels.set(part, { open: 0, speed: 0, gone: true })
    if (this.scraps.length > 9) this.sweep(0)
    const slot = this.draw.take(v.kind)
    if (slot < 0) return
    this.draw.lone(v.slot, slot, part)
    const b = v.model.parts[part].box
    const middle = new THREE.Vector3((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2)
    const lid = !v.model.parts[part].name.startsWith('door')
    V.copy(middle)
    V.y += lid ? 0.35 : 0.1
    V.x += lid ? 0 : Math.sign(middle.x) * 0.35
    V.applyQuaternion(v.quaternion).add(v.position)
    const { v: s } = v.frame
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(V.x, V.y, V.z)
        .setRotation(v.quaternion)
        .setLinvel(s.x * 0.75, s.y + (lid ? 4 : 1.6), s.z * 0.75)
        .setAngvel({ x: Math.random() * 6 - 3, y: Math.random() * 6 - 3, z: Math.random() * 6 - 3 })
        .setAngularDamping(0.5)
    )
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(
        Math.max(0.03, (b[3] - b[0]) / 2),
        Math.max(0.03, (b[4] - b[1]) / 2),
        Math.max(0.03, (b[5] - b[2]) / 2)
      )
        .setMass(14)
        .setFriction(0.55)
        .setRestitution(0.2)
        .setCollisionGroups(LITTER),
      body
    )
    this.scraps.push({ slot, body, middle, born: this.time })
  }

  private sweep(i: number) {
    const s = this.scraps[i]
    this.world.removeRigidBody(s.body)
    this.draw.give(s.slot)
    this.scraps.splice(i, 1)
  }

  /** Draws torn-off panels and clears them once they are old or far away. */
  private litter() {
    for (let i = this.scraps.length - 1; i >= 0; i--) {
      const s = this.scraps[i]
      s.body.translation(W)
      s.body.rotation(TURN)
      const far = EYE.distanceToSquared(W)
      if (far > 14400 || (this.time - s.born > 60 && far > 900) || W.y < EYE.y - 80) {
        this.sweep(i)
        continue
      }
      V.copy(s.middle).applyQuaternion(TURN)
      this.draw.show(s.slot, W.sub(V), TURN, 2.4, true)
    }
  }

  private door(v: Vehicle, p: Rig['parts'][number], dt: number) {
    let open = 0
    // 1 for a leaf that folds inwards about its front edge, -1 for one that folds about its rear edge.
    let fold = 0
    for (const d of v.doors.values())
      if (d.part === p.index) {
        // Hinged doors swing open in 0.3s and shut in 0.25s. Folding ones are slower.
        const rate = dt * (d.twin >= 0 ? 2.6 : d.want ? 3.4 : 4)
        d.now += THREE.MathUtils.clamp(d.want - d.now, -rate, rate)
        open = d.now
        if (d.twin >= 0) fold = 1
      } else if (d.twin === p.index) {
        open = d.now
        fold = -1
      }
    open = Math.max(open, v.panels.get(p.index)?.open ?? 0)
    if (!open) {
      this.draw.still(v.slot, p.index)
      return
    }
    const side = Math.sign(p.pivot[0])
    HINGE[0] = side > 0 ? p.box[3] - 0.06 : p.box[0] + 0.06
    HINGE[1] = p.pivot[1]
    HINGE[2] = fold < 0 ? p.box[2] + 0.02 : p.box[5] - (fold ? 0.02 : 0.04)
    const ease = open * open * (3 - 2 * open)
    this.draw.turn(
      v.slot,
      p.index,
      HINGE,
      0,
      1,
      0,
      fold ? fold * side * ease * 1.5 : -side * ease * 1.12
    )
  }

  /** Lamps, brake lights, indicators, beacons, and their glow at night. */
  private shine(v: Vehicle, night: number, far: number) {
    const { draw, lamps, time } = this
    const on = v.lights && !v.wrecked ? 1 : 0
    const brake = v.braking && !v.wrecked ? 1 : 0
    const beat = time % 0.78 < 0.4 && !v.wrecked ? 1 : 0
    const left = v.hazard || v.indicator === -1 ? beat : 0
    const right = v.hazard || v.indicator === 1 ? beat : 0
    const back = !v.wrecked && v.mode !== 'rail' && v.sim.reversing ? 1 : 0
    draw.set(v.slot, 1, on * (v.high ? 1.8 : 1), brake, left, right)
    draw.set(
      v.slot,
      2,
      v.siren ? 1 : 0,
      v.wrecked ? 1 : v.burning ? 0.25 : 0,
      back,
      Math.min(6, v.dents)
    )
    draw.set(v.slot, 4, this.rig(v).firstWheel, 0, 0, v.engineOn ? 1 : 0)
    draw.set(v.slot, 5, v.broken[0], v.broken[1], v.broken[2], v.broken[3])
    draw.set(v.slot, 12, v.wrecked ? 63 : v.panes, v.paneSplit, v.spec.size.y * 0.5, 0)
    const dark = Math.max(night, 0.12)
    if (!(on || brake || v.siren || left || right) || far > 90000) return
    F.set(0, 0, 1).applyQuaternion(v.quaternion)
    U.set(0, 1, 0).applyQuaternion(v.quaternion)
    V.copy(EYE).sub(v.position).normalize()
    const facing = V.dot(F)
    const model = v.model
    const size = v.spec.class === 'bike' ? 0.26 : 0.32
    for (let i = 0; i < 4; i++) {
      const at = model.lamps[i]
      if (!at || v.broken[i]) continue
      // One lamp in the middle is listed for both sides, so draw it once.
      if (i % 2 && model.lamps[i - 1]?.equals(at)) continue
      const look = i < 2 ? facing : -facing
      if (look < 0.02) continue
      W.copy(at).applyQuaternion(v.quaternion).add(v.position)
      if (i % 2 ? right : left) {
        // The amber lamp sits beside the main one.
        const out = i < 2 ? 0.26 : 0.14
        L.set(i % 2 ? -out : out, 0, 0).applyQuaternion(v.quaternion)
        lamps.flare(
          L.add(W),
          i < 2 ? 0.55 : 0.34,
          1,
          0.36,
          0.02,
          Math.min(1, look * (0.5 + dark * 0.8))
        )
      }
      if (i < 2)
        lamps.flare(
          W,
          size * (v.high ? 2.3 : 1.6),
          1,
          v.high ? 0.93 : 0.86,
          v.high ? 0.82 : 0.62,
          on * look ** 1.5 * dark * (v.high ? 0.85 : 0.62)
        )
      else lamps.flare(W, size, 1, 0.05, 0.02, look * dark * (brake * 0.5 + on * 0.13))
    }
    if (on && night > 0.05 && far > 1 && far < 25600) {
      const front = (model.lamps[0] ?? model.lamps[1])?.z ?? v.spec.size.z / 2
      W.copy(v.position).addScaledVector(F, front + 0.2)
      lamps.pool(
        W,
        F,
        U,
        (v.spec.class === 'bike' ? 8 : 12) * (v.high ? 1.5 : 1),
        night * 0.1 * (v.broken[0] && v.broken[1] ? 0 : 1)
      )
    }
    if (v.siren && !v.wrecked) {
      // The same clock and halves as the lamps in material.ts.
      const phase = (shared.uTime.value * 2.6) % 1 >= 0.5
      const [x, y, z] =
        v.kind === 'ambulance'
          ? [0.3, 2, 0.75]
          : v.kind === 'policeBoat'
            ? [0.32, 2.7, 0.55]
            : [0.34, 1.94, 0.35]
      W.set(phase ? x : -x, y, z)
        .applyQuaternion(v.quaternion)
        .add(v.position)
      phase
        ? lamps.flare(W, 1.1, 1, 0.06, 0.03, 0.16 + night * 0.3)
        : lamps.flare(W, 1.1, 0.06, 0.16, 1, 0.16 + night * 0.36)
    }
  }

  private spotlight(v: Vehicle | null, night: number) {
    const { spot } = this.lamps
    const lit = v?.lights && !v.wrecked && !(v.broken[0] && v.broken[1]) && night > 0.03
    spot.intensity = lit ? (v?.high ? 420 : 150) * night : 0
    if (!v || !lit) return
    F.set(0, 0, 1).applyQuaternion(v.quaternion)
    const at = v.model.lamps[0] ?? v.model.lamps[1]
    V.set(0, at?.y ?? 0.8, at?.z ?? v.spec.size.z / 2)
      .applyQuaternion(v.quaternion)
      .add(v.position)
    spot.position.copy(V).addScaledVector(F, 0.15)
    spot.target.position.copy(V).addScaledVector(F, 12)
    spot.target.position.y -= v.high ? 0.35 : 1.1
  }

  /** Dust, tyre smoke, exhaust, spray, sparks, and skid marks. */
  private emit(v: Vehicle, dt: number, far: number) {
    const { effects } = this
    if (v.crashed) {
      const at = v.crashAt
      if (v.crashed > 3)
        effects.sparks(
          at.x,
          at.y,
          at.z,
          Math.min(26, Math.round(v.crashed * 2)),
          Math.min(9, v.crashed)
        )
      v.crashed = 0
    }
    if (v.wrecked) return
    const speed = v.speed
    if (v.wet > 0.12) this.churn(v, dt)
    else v.splashed = false
    const close = far < 2500
    if (
      v.engineOn &&
      close &&
      v.spec.class !== 'boat' &&
      v.spec.class !== 'air' &&
      !ELECTRIC.has(v.kind)
    ) {
      const diesel = v.spec.class === 'heavy' || DIESEL.has(v.kind)
      const push = v.mode === 'rail' ? Math.max(0, v.dip * 20) : Math.max(0, v.input.throttle)
      if (Math.random() < dt * (diesel ? 7 + push * 26 : 4 + push * 6)) {
        const box = v.model.box
        const stack = v.kind === 'tractor'
        V.set(
          stack ? 0.02 : box[0] * 0.55,
          stack ? 1.56 : 0.28,
          stack ? 1.46 : v.spec.class === 'bike' ? box[2] + 0.15 : box[2] - 0.02
        )
          .applyQuaternion(v.quaternion)
          .add(v.position)
        F.set(0, 0, 1)
          .applyQuaternion(v.quaternion)
          // Smoke that kept more of the speed would overtake a rider who brakes.
          .multiplyScalar(speed * 0.25 - 0.9)
        effects.puff(
          diesel && push > 0.4 ? 'diesel' : 'exhaust',
          V.x,
          V.y,
          V.z,
          diesel ? 0.24 : 0.14,
          F.x,
          F.y + (stack ? 1.6 : 0.1),
          F.z,
          0.2
        )
      }
    }
    if (v.mode === 'rail') return
    const { sim } = v
    if (sim instanceof Hull) {
      this.wake(v, sim, dt)
      return
    }
    if (sim instanceof Copter) {
      if (sim.spool > 0.8) {
        const low = v.position.y - this.env.ground(v.position.x, v.position.z)
        if (low < 9 && Math.random() < dt * 60 * (1 - low / 9)) {
          const a = Math.random() * 6.28
          effects.puff(
            'dust',
            v.position.x + Math.cos(a) * 3.5,
            v.position.y - low + 0.3,
            v.position.z + Math.sin(a) * 3.5,
            1.4,
            Math.cos(a) * 8,
            0.6,
            Math.sin(a) * 8,
            0.8
          )
        }
      }
      return
    }
    if (sim instanceof Bike && sim.fallen) {
      if (Math.abs(speed) > 2 && Math.random() < dt * 40)
        effects.sparks(v.position.x, v.position.y + 0.1, v.position.z, 2, 3)
      return
    }
    L.set(1, 0, 0).applyQuaternion(v.quaternion)
    sim.wheels.forEach((w, i) => {
      v.trail[i] ??= { x: 0, y: 0, z: 0, dark: 0 }
      const t = v.trail[i]
      if (!w.touching) {
        t.dark = 0
        return
      }
      if (w.flat && Math.abs(speed) > 2.5) {
        // Strips of rubber fly off at first. After that the bare rim grinds sparks out of the road.
        if (w.rolled < SHRED) {
          if (Math.random() < dt * 14)
            effects.puff('soot', w.at.x, w.at.y + 0.15, w.at.z, 0.22, 0, 0.5, 0, 0.3)
        } else if (w.loose < 0.5 && Math.random() < dt * Math.min(50, Math.abs(speed) * 5))
          effects.sparks(w.at.x, w.at.y + 0.04, w.at.z, 2, Math.min(5, 1.5 + Math.abs(speed) * 0.2))
      }
      const loose = w.loose > 0.5
      const slip = w.slip
      // The first slip smokes within a frame or two, however small it is. A long slide smokes by how hard it slips.
      if (slip > 0.25 && Math.random() < dt * (t.dark ? 34 * slip : 34))
        effects.puff(
          loose ? 'dust' : 'tyre',
          w.at.x,
          w.at.y + 0.12,
          w.at.z,
          0.45,
          v.frame.v.x * 0.25,
          0.4,
          v.frame.v.z * 0.25,
          0.5
        )
      else if (
        loose &&
        Math.abs(speed) > 4 &&
        Math.random() < dt * Math.min(26, Math.abs(speed) * 1.5)
      )
        effects.puff(
          'dust',
          w.at.x,
          w.at.y + 0.1,
          w.at.z,
          0.4,
          v.frame.v.x * 0.2,
          0.3,
          v.frame.v.z * 0.2,
          0.4
        )
      const dark = slip > 0.3 ? Math.min(0.62, slip * 0.75) * (loose ? 0.35 : 1) : 0
      const [dx, dy, dz] = [w.at.x - t.x, w.at.y - t.y, w.at.z - t.z]
      const way = dx * dx + dy * dy + dz * dz
      if (way > 9) {
        t.dark = 0
      } else if (way < 0.09) return
      else if (dark || t.dark)
        effects.skid(
          V.set(t.x, t.y, t.z),
          W.set(w.at.x, w.at.y, w.at.z),
          L.x,
          L.z,
          v.spec.class === 'bike' ? 0.05 : 0.09,
          dark,
          t.dark
        )
      t.x = w.at.x
      t.y = w.at.y
      t.z = w.at.z
      t.dark = way > 9 ? 0 : dark
    })
  }

  /** Spray from a vehicle that drives or falls into water, and bubbles where it sinks. */
  private churn(v: Vehicle, dt: number) {
    const { x: sx, y: sy, z: sz } = v.frame.v
    const fast = Math.hypot(sx, sy, sz)
    const { size } = v.spec
    const top = v.position.y + v.wet * size.y
    let n = Math.floor(dt * (v.wet < 1 ? fast * 9 : 5) + Math.random())
    if (!v.splashed) {
      v.splashed = true
      if (fast > 2) {
        n += Math.min(40, Math.round(fast * 4))
        this.onSplash?.(v, fast)
      }
    }
    for (; n > 0; n--) {
      const a = Math.random() * 6.28
      const r = (0.3 + Math.random() * 0.3) * Math.min(size.z, 4)
      this.effects.puff(
        'spray',
        v.position.x + Math.cos(a) * r * 0.6,
        top,
        v.position.z + Math.sin(a) * r,
        0.2 + fast * 0.02,
        Math.cos(a) * (0.5 + fast * 0.2) + sx * 0.3,
        0.6 + fast * 0.22,
        Math.sin(a) * (0.5 + fast * 0.2) + sz * 0.3,
        0.7
      )
    }
  }

  /** Leaves a wake on the lake behind a moving boat. */
  private trail(v: Vehicle) {
    const speed = Math.abs(v.speed)
    if (speed < 1.5) return
    const { x, z } = v.position
    const level = this.env.water(x, z)
    if (level > -1e6) this.wakes.leave(v, x, level, z, v.heading, speed, v.spec.size.x)
  }

  /** Bow spray and churned water behind a boat. */
  private wake(v: Vehicle, sim: Hull, dt: number) {
    const s = Math.abs(sim.frame.speed)
    if (!sim.afloat || s < 1.5) return
    const { size } = v.spec
    const line =
      v.position.y + (v.kind === 'tourBoat' ? 0.02 : v.kind === 'speedBoat' ? 0.42 : 0.62)
    F.set(0, 0, 1).applyQuaternion(v.quaternion)
    L.set(1, 0, 0).applyQuaternion(v.quaternion)
    const rate = dt * Math.min(110, s * 11)
    for (let i = Math.floor(rate + Math.random()); i > 0; i--) {
      const side = Math.random() < 0.5 ? 1 : -1
      const stern = Math.random() < 0.5
      const z = stern ? -size.z * 0.5 : size.z * (0.05 + Math.random() * 0.22)
      const x = stern ? (Math.random() - 0.5) * size.x * 0.6 : side * size.x * 0.4
      V.copy(v.position).addScaledVector(F, z).addScaledVector(L, x)
      const y = line + swell(V.x, V.z, sim.time)
      const out = stern ? 0.4 : 0.22 * s
      this.effects.puff(
        'spray',
        V.x,
        y,
        V.z,
        0.14 + s * 0.013,
        L.x * side * out - F.x * (stern ? 1 : 0) + v.frame.v.x * 0.3,
        0.5 + s * 0.13,
        L.z * side * out - F.z * (stern ? 1 : 0) + v.frame.v.z * 0.3,
        0.6
      )
    }
  }
}

let ready: Library | null = null
const HITCH = [0, 0.55, -1.78]
const MOTOR = [0, 0.6, -4.45]
const HINGE = [0, 0, 0]

/** Checks whether two vehicles, seen from above, will overlap once a has moved by (mx, mz). */
function overlap(a: Vehicle, b: Vehicle, mx: number, mz: number) {
  const [ha, hb] = [a.heading, b.heading]
  const [dx, dz] = [b.now.x - a.position.x - mx, b.now.z - a.position.z - mz]
  const pad = 0.12
  for (const [h] of [[ha], [hb]])
    for (const turn of [0, Math.PI / 2]) {
      const [x, z] = [Math.sin(h + turn), Math.cos(h + turn)]
      const gap = Math.abs(dx * x + dz * z)
      let r = pad
      for (const [v, k] of [
        [a, ha],
        [b, hb]
      ] as const)
        r +=
          Math.abs(Math.sin(k) * x + Math.cos(k) * z) * v.spec.size.z * 0.5 +
          Math.abs(Math.cos(k) * x - Math.sin(k) * z) * v.spec.size.x * 0.47
      if (gap > r) return false
    }
  return true
}
