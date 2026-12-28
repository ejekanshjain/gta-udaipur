import * as THREE from 'three'
import type { Limb, Person } from '../people'
import { RICKSHAWS, SCOOTERS, type Vehicle } from '../vehicles'
import type { Game } from './game'
import { doorSound, startSound } from './noises'
import { Npc } from './npc'
import type { Player } from './player'

const WALK = 3.1
/** Pace up the steps of a bus. */
const BRISK = 1.9
const M = new THREE.Matrix4()
const ONE = new THREE.Vector3()
const V = new THREE.Vector3()
const A = new THREE.Vector3()
const B = new THREE.Vector3()
const C = new THREE.Vector3()
const Q = new THREE.Quaternion()
const TURN = new THREE.Quaternion()
const RAIL = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
const clamp = THREE.MathUtils.clamp
const ease = (t: number) => {
  const k = clamp(t, 0, 1)
  return k * k * (3 - 2 * k)
}
/** Progress from 0 to 1 between two times. */
const span = (t: number, from: number, to: number) => ease((t - from) / (to - from))

/**
 * How a vehicle is entered: through a car door, up into a high cab, up the steps of a bus, over a saddle, or by
 * stepping into an open cab or boat.
 */
type Way = 'door' | 'cab' | 'steps' | 'saddle' | 'open'

/**
 * Gets the hero into and out of vehicles. They walk to the nearest door, open it by the handle, step in, sit, and pull
 * it shut. They swing a leg over a saddle and kick an old engine over. Everything happens in the vehicle's own space,
 * so it also works on a car that rolls.
 */
export class Boarding {
  vehicle: Vehicle
  private phase: 'walk' | 'in' | 'across' | 'out'
  private t = 0
  private age = 0
  private via = 0
  private kind: Way = 'open'
  /** Which side of the vehicle the door is on: 1 is its left. */
  private side = 1
  /** Corners to walk round and the place to stand, in the vehicle's own space. */
  private readonly way: [x: number, z: number][] = []
  /** Where the hero stands outside, in the vehicle's own space, and how they stood when the move began. */
  private readonly stand = new THREE.Vector3()
  private readonly fromAt = new THREE.Vector3()
  private readonly fromTurn = new THREE.Quaternion()
  /** Where each foot was on the ground when it left it. */
  private readonly feet = [new THREE.Vector3(), new THREE.Vector3()]
  private seated = false
  /** Seconds into dragging the driver out. */
  private haul = 0
  /** The walk up the steps of a bus, in its own space: the first step, the aisle, and the place beside the seat. */
  private readonly path = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  /** Where the hero is on that walk, which corner comes next, and which way they face. */
  private readonly at = new THREE.Vector3()
  private leg = 0
  private yaw = 0
  /** Whether the hero comes to a boat out of the water. */
  private wet = false
  /** When the hero began to sit down or finished standing up on a bus. */
  private mark = 0

  constructor(
    private readonly g: Game,
    private readonly p: Player,
    v: Vehicle,
    /** Where to stand after getting out. Leave it out to get in. */
    out?: { at: THREE.Vector3; seat: number },
    /** The driver who is still at the wheel. The hero drags them out first. */
    private victim: Person | null = null
  ) {
    this.vehicle = v
    if (out) {
      this.phase = 'out'
      this.via = out.seat
      this.kind = this.wayOf(out.seat)
      this.local(out.at, this.stand)
      this.side = Math.sign(this.stand.x - v.spec.seats[out.seat].pos.x) || 1
      // Clear of the door, so it can swing shut.
      if (this.hinged) {
        const back = this.place(out.seat, this.side)
        this.world(this.stand.x, 0, back[1], V)
        if (!g.solidAt(V.x, V.z, v.position.y)) this.stand.z = back[1]
      } else if (this.kind === 'steps') {
        // Straight out of the door.
        const [x, z] = this.place(out.seat, this.side)
        this.stand.set(x, this.localGround(x, z), z)
      }
      const r = p.person.root
      this.fromAt.copy(r.position)
      this.fromTurn.copy(r.quaternion)
      // The hero stays seated until the move lifts them out.
      this.sit(0.3)
      if (this.hinged || this.kind === 'steps') {
        v.openDoor(this.via, true)
        g.sound.expect(startSound(v), doorSound(v, false) ?? 'doorClose')
        g.sound.play(doorSound(v, true) ?? 'doorOpen', { at: v.position })
      }
      return
    }
    this.phase = 'walk'
    this.plan()
    this.yaw = this.kind === 'steps' ? -this.side * (Math.PI / 2) : 0
  }

  /** The hand goes out to the handle or the grips during the last step. */
  private greet() {
    const { p, vehicle: v } = this
    if (this.hinged) {
      if (v.handle(this.via, V)) p.person.reachFor(this.near[0], this.world(V.x, V.y, V.z, V), 0.7)
    } else if (this.kind === 'saddle') this.grips(0.7)
  }

  /** Both hands on the handlebar. */
  private grips(grip: number) {
    const { hands } = this.vehicle.spec
    const { person } = this.p
    person.reachFor('handL', this.world(hands.l.x, hands.l.y, hands.l.z, V), grip)
    person.reachFor('handR', this.world(hands.r.x, hands.r.y, hands.r.z, V), grip)
  }

  private wayOf(seat: number): Way {
    const v = this.vehicle
    if (v.spec.class === 'bike') return 'saddle'
    const d = v.doors.get(seat)
    if (!d) return 'open'
    return d.twin >= 0 ? 'steps' : v.spec.seats[seat].pos.y > 1 ? 'cab' : 'door'
  }

  /** A door on a hinge with a handle: a car's or a cab's. */
  private get hinged() {
    return this.kind === 'door' || this.kind === 'cab'
  }

  /** Where to stand to use a seat's door from one side, in the vehicle's own space. */
  private place(seat: number, side: number): [number, number] {
    const v = this.vehicle
    const s = v.spec.seats[seat]
    const d = v.doors.get(seat)
    if (v.spec.class === 'bike') return [side * 0.5, s.pos.z]
    const edge = d ? Math.max(Math.abs(d.box[0]), Math.abs(d.box[3])) : 0
    // In front of a door that folds inwards.
    if (d && d.twin >= 0) return [side * (edge + 0.6), (d.box[2] + d.box[5]) / 2]
    // Behind the edge of a hinged door, so it can swing past.
    if (d) return [side * (edge + 0.42), d.box[2] - 0.08]
    return [side * Math.abs(s.door.x), s.door.z]
  }

  /** Picks the closer front door, and the way round the bodywork to reach it. */
  private plan() {
    const { vehicle: v, p } = this
    const { seats, size } = v.spec
    const at = this.local(p.pos, V)
    const [x, z] = [at.x, at.z]
    let best = 1e9
    const w = size.x / 2 + 0.42
    const l = size.z / 2 + 0.45
    seats.forEach((s, i) => {
      const twin =
        i > 0 && Math.abs(s.pos.z - seats[0].pos.z) < 0.35 && s.pos.x * seats[0].pos.x < 0
      // A driver comes out of their own door.
      if (i > 0 && (!twin || this.victim)) return
      // Two-wheelers, autos, and tractors are open on both sides.
      const open = v.spec.class === 'bike' || RICKSHAWS.has(v.kind) || v.kind === 'tractor'
      const sides = open ? [s.door.x, -s.door.x] : [s.door.x]
      for (const dx of sides) {
        const door = this.place(i, Math.sign(dx))
        const across = Math.sign(x) !== Math.sign(dx) && Math.abs(z) < l
        const ends: [number, number][][] = across
          ? [1, -1].map(e => [[Math.sign(x || 1) * w, e * l], [Math.sign(dx) * w, e * l], door])
          : [[door]]
        for (const path of ends) {
          let far = i ? 0.8 : 0
          let [ax, az] = [x, z]
          for (const [bx, bz] of path) {
            far += Math.hypot(bx - ax, bz - az)
            ax = bx
            az = bz
          }
          this.world(door[0], 0, door[1], ONE)
          if (this.g.solidAt(ONE.x, ONE.z, v.position.y)) far += 40
          if (far < best) {
            best = far
            this.via = i
            this.side = Math.sign(dx)
            this.way.splice(0, this.way.length, ...path)
          }
        }
      }
    })
    this.kind = this.wayOf(this.via)
  }

  /** A point in the vehicle's own space, in the world. */
  private world(x: number, y: number, z: number, out: THREE.Vector3) {
    return out.set(x, y, z).applyQuaternion(this.vehicle.quaternion).add(this.vehicle.position)
  }

  private local(at: THREE.Vector3, out: THREE.Vector3) {
    return out
      .copy(at)
      .sub(this.vehicle.position)
      .applyQuaternion(Q.copy(this.vehicle.quaternion).invert())
  }

  /** The hand and foot on the vehicle's side while the hero stands beside it and faces forward. */
  private get near(): [Limb, Limb] {
    return this.side < 0 ? ['handL', 'footL'] : ['handR', 'footR']
  }

  private get far(): [Limb, Limb] {
    return this.side < 0 ? ['handR', 'footR'] : ['handL', 'footL']
  }

  /** Runs once a frame. Returns 'in' or 'out' when finished, or 'lost' when the vehicle got away. */
  update(dt: number): 'in' | 'out' | 'lost' | null {
    const { g, p, vehicle: v } = this
    this.t += dt
    this.age += dt
    const { root } = p.person
    if (this.victim) {
      // The driver stays at the wheel and watches the hero come.
      v.seatMatrix(0, M)
      M.decompose(this.victim.root.position, this.victim.root.quaternion, ONE)
      this.victim.glance(p.pos)
    }
    if (this.phase === 'walk') {
      // A driver needs a moment to stop.
      if ((Math.abs(v.speed) > 3 && this.age > 1.6) || this.age > 7 || v.wrecked) {
        this.eject(0)
        return 'lost'
      }
      const next = this.way[0]
      this.world(next[0], 0, next[1], V)
      const dx = V.x - p.pos.x
      const dz = V.z - p.pos.z
      const d = Math.hypot(dx, dz)
      const last = this.way.length === 1
      // The last steps slow down and turn to face along the vehicle.
      const lake =
        g.world.shoreAt(p.pos.x, p.pos.z) < 0 ? g.world.waterLevel(p.pos.x, p.pos.z) : -1e9
      const ground = g.surface(p.pos.x, p.pos.z, p.pos.y)
      this.wet = ground < lake - 1.15
      const run = this.wet ? 2 : this.victim ? 4.6 : WALK
      const pace = last ? Math.min(run, 1.5 + d * 3.8) : run
      const step = Math.min(d, pace * dt)
      if (d > 0.02) {
        p.pos.x += (dx / d) * step
        p.pos.z += (dz / d) * step
        this.turn(last && d < 0.5 ? this.facing : Math.atan2(dx, dz), dt, 12)
      }
      const floor = this.wet ? lake - (d > 0.5 ? 0.95 : 1.2) : ground
      p.pos.y += (floor - p.pos.y) * Math.min(1, dt * (this.wet ? 4 : 14))
      if (this.wet) p.person.play(d > 0.5 ? 'swim' : 'tread', { loop: true })
      root.position.copy(p.pos)
      root.rotation.set(0, p.heading, 0)
      p.person.locomote(d > 0.12 && !this.wet ? pace : 0)
      if (last && d < 0.75) this.greet()
      if (d < (last ? 0.06 : 0.2)) {
        this.way.shift()
        if (!this.way.length) this.begin()
      }
      return null
    }
    if (this.phase === 'in') {
      // The view is behind the vehicle by the time you can ride off.
      g.camera.turnTo(v.heading, dt)
      if (this.victim) {
        if (this.hinged) {
          if (this.t > 0.2) {
            // The move waits with the door open until the seat is free.
            this.t -= dt
            this.drag(dt)
            return null
          }
        } else if (this.kind !== 'steps' && this.t > (this.drags ? 0.1 : 0)) {
          this.t -= dt
          if (this.drags) {
            this.drag(dt)
            return null
          }
          this.shove(dt)
        }
      }
      if (this.kind === 'door') return this.doorIn()
      if (this.kind === 'cab') return this.cabIn()
      if (this.kind === 'steps') return this.stepsIn(dt)
      if (this.kind === 'saddle') return this.saddleIn()
      return this.stepIn()
    }
    if (this.phase === 'across') {
      const k = span(this.t, 0, 0.36)
      v.seatMatrix(this.via, M)
      M.decompose(A, Q, ONE)
      v.seatMatrix(0, M)
      M.decompose(V, Q, ONE)
      root.position.lerpVectors(A, V, k)
      root.quaternion.copy(Q)
      p.person.stoop = 0.35 * Math.sin(k * Math.PI)
      return k < 1 ? null : 'in'
    }
    if (this.leaving) g.camera.turnTo(v.heading - this.side * 0.7, dt)
    const done =
      this.kind === 'door'
        ? this.doorOut()
        : this.kind === 'cab'
          ? this.cabOut()
          : this.kind === 'steps'
            ? this.stepsOut(dt)
            : this.kind === 'saddle'
              ? this.saddleOut()
              : this.stepOut()
    p.pos.copy(root.position)
    p.heading = this.facing
    return done
  }

  /**
   * Drags the driver out: the hero takes shoulder and arm with both hands and heaves. The driver clings to the wheel,
   * is pulled back in once, loses the grip at the second heave, and comes out bent double to be thrown down.
   */
  private drag(dt: number) {
    const { p, vehicle: v, victim } = this
    if (!victim) return
    const [near, far] = [this.near[0], this.far[0]]
    if (!this.haul) {
      victim.feel('worried')
      const { look, seed } = victim
      this.g.talk.cry({ key: victim, look, seed, at: v.position }, 'scream')
    }
    this.haul += dt
    const t = this.haul
    const s = v.spec.seats[0].pos
    // The first heave gains a hand's breadth and loses it again.
    const tug = 0.16 * Math.sin(span(t, 0.12, 0.44) * Math.PI)
    const out = tug + (1 - tug) * span(t, 0.4, 0.84)
    // Out through the door, then past the hero's outer side. On a bus, along the aisle and down the steps.
    A.set(s.x, s.y, s.z)
    if (this.kind === 'steps') {
      B.set(this.path[1].x + this.side * 0.2, this.path[1].y, this.path[1].z - 0.55)
      C.set(this.stand.x + this.side * 0.75, this.stand.y, this.stand.z - 0.45)
    } else {
      B.set(this.stand.x - this.side * 0.12, this.stand.y + 0.25, s.z + 0.12)
      C.set(this.stand.x + this.side * 0.78, this.stand.y, this.stand.z - 0.35)
    }
    A.lerp(B, out)
    B.lerp(C, out)
    A.lerp(B, out)
    this.world(A.x, A.y, A.z, victim.root.position)
    // Fighting it: the body twists away from the pull and shakes.
    const fight = Math.sin(t * 31) * 0.09 * (1 - out)
    TURN.setFromAxisAngle(UP, this.side * (0.5 + 1.6 * out) * span(t, 0.05, 0.3) + fight)
    victim.root.quaternion.copy(TURN.premultiply(v.quaternion))
    victim.root.rotateZ(-this.side * (0.3 * Math.sin(span(t, 0.1, 0.8) * Math.PI) + fight))
    if (t > 0.46 && victim.seatTime !== 0.3) {
      victim.seatTime = 0.3
      victim.pose(null)
      v.jolt(this.side * 0.3, 0.05)
    }
    victim.stoop = 0.85 * Math.sin(span(t, 0.2, 0.95) * Math.PI)
    // One hand stays on the wheel until the second heave, and the other pushes at the hero's chest.
    const [inner, outer] =
      this.side < 0 ? (['handL', 'handR'] as const) : (['handR', 'handL'] as const)
    if (t < 0.52) {
      const w = v.spec.hands[inner === 'handL' ? 'l' : 'r']
      victim.reachFor(inner, this.world(w.x, w.y, w.z, V), 1)
    } else victim.reachFor(inner, null)
    if (t < 0.8) {
      V.setFromMatrixPosition(p.person.bone('spine').matrixWorld)
      V.y += 0.02 + fight
      victim.reachFor(outer, V, 0.4)
    } else victim.reachFor(outer, null)
    victim.glance(p.pos)
    // Both hands of the hero on them, and the hero's whole weight going back with each heave.
    const heave =
      Math.sin(span(t, 0.1, 0.42) * Math.PI) + span(t, 0.42, 0.66) * (1 - span(t, 0.8, 1))
    p.person.stoop = 0.34 - 0.5 * heave
    if (this.kind !== 'steps')
      this.pose(-0.16 * heave, 0, 0, this.side * -0.9 * span(t, 0, 0.16), 1)
    for (const [l, x, y] of [
      [near, 0.17, 0.12],
      [far, 0.2, -0.16]
    ] as const) {
      if (t > 0.86) {
        p.person.reachFor(l, null)
        continue
      }
      V.setFromMatrixPosition(victim.bone('spine').matrixWorld)
      B.set(this.side * x, y, 0.04).applyQuaternion(victim.root.quaternion)
      p.person.reachFor(l, V.add(B), 1)
    }
    p.person.glance(V)
    if (t > 0.9) {
      p.person.stoop = 0
      this.fromTurn.copy(p.person.root.quaternion)
      this.eject(150)
    }
  }

  /** Whether the driver comes out on the hero's side. Riders and boatmen are pushed off the far side. */
  private get drags() {
    return (
      this.hinged ||
      this.kind === 'steps' ||
      (this.kind === 'open' && this.vehicle.spec.class !== 'boat')
    )
  }

  /** Pushes a rider off the far side: a hand on the shoulder, a step into it, and over they go. */
  private shove(dt: number) {
    const { p, victim } = this
    if (!victim) return
    if (!this.haul) {
      victim.feel('worried')
      this.g.sound.play('shout', { at: this.vehicle.position })
    }
    this.haul += dt
    const t = this.haul
    const lean = span(t, 0.16, 0.34)
    victim.root.rotateZ(-this.side * 0.5 * lean)
    V.setFromMatrixPosition(victim.bone('spine').matrixWorld)
    V.y += 0.12
    for (const l of ['handL', 'handR'] as const) p.person.reachFor(l, V, 1)
    p.person.stoop = 0.35 * lean
    p.person.glance(V)
    if (t < 0.34) return
    for (const l of ['handL', 'handR'] as const) p.person.reachFor(l, null)
    p.person.stoop = 0
    this.eject(150)
  }

  /** True while the hero still walks to the door. The camera must not look through the vehicle yet. */
  get walking() {
    return this.phase === 'walk'
  }

  /** The tall vehicle the hero climbs out of, or null. */
  get leaving() {
    return this.phase === 'out' && this.vehicle.spec.size.y > 2.1 ? this.vehicle : null
  }

  /** Ends a move that was cut short: the limbs let go, and a driver who was not pulled out yet gets out alone. */
  drop() {
    this.eject(0)
    this.release()
  }

  /** Puts the driver on the street as one of the crowd. force throws them down, away from the vehicle. */
  private eject(force: number) {
    const { g, vehicle: v, victim } = this
    if (!victim) return
    this.victim = null
    victim.pose(null)
    victim.stoop = 0
    victim.reachFor('handL', null)
    victim.reachFor('handR', null)
    victim.glance(null)
    const at = victim.root.position
    // Someone who was not dragged yet gets out at their door.
    if (!this.haul) {
      const d = v.spec.seats[0].door
      this.world(d.x, 0, d.z, at)
    }
    const [place, turn] = [at.clone(), victim.root.quaternion.clone()]
    const n = g.crowd.add(new Npc(g, victim.look, at.x, at.z, v.heading, victim.seed, victim))
    n.heading = Math.atan2(at.x - v.position.x, at.z - v.position.z)
    if (force) {
      n.health -= 4
      this.world(this.drags ? this.side : -this.side, 0.1, -0.5, V).sub(v.position)
      // From the saddle or the last step of the pull, with the body where it is.
      victim.root.position.copy(place)
      victim.root.quaternion.copy(turn)
      n.fall(V.normalize().multiplyScalar(force))
    }
    g.crowd.scare(v.position, 9)
    g.owners.robbed(n, v)
  }

  /** The way the hero faces beside the vehicle: along it, or at the door of a bus. */
  private get facing() {
    return this.vehicle.heading + this.yaw
  }

  private turn(want: number, dt: number, rate: number) {
    const d = want - this.p.heading
    this.p.heading += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * rate)
  }

  /** At the door: remembers how the hero stands and starts the move. */
  private begin() {
    const { p } = this
    this.phase = 'in'
    this.t = 0
    this.local(p.pos, this.stand)
    this.fromTurn.copy(p.person.root.quaternion)
    p.person.locomote(0)
    this.plant()
    this.at.copy(this.stand)
    this.leg = 0
    if (this.kind === 'steps') this.route()
    if (this.wet) this.g.sound.play('splash', { at: p.pos, gain: 0.4 })
    else if (!this.hinged && this.kind !== 'steps') this.g.sound.play('stepTin', { at: p.pos })
  }

  /** Notes where both feet stand, in the vehicle's own space. */
  private plant() {
    const [x, z] = [this.stand.x, this.stand.z]
    this.feet[0].set(x + 0.1, this.stand.y, z)
    this.feet[1].set(x - 0.1, this.stand.y, z)
  }

  /** Places the root between the standing place and the seat. yaw turns it from facing forward. */
  private pose(across: number, along: number, down: number, yaw: number, blend: number) {
    const { vehicle: v, p } = this
    const s = v.spec.seats[this.via].pos
    const { stand } = this
    this.world(
      stand.x + (s.x - stand.x) * across,
      stand.y + (s.y - stand.y) * down,
      stand.z + (s.z - stand.z) * along,
      p.person.root.position
    )
    TURN.setFromAxisAngle(UP, yaw).premultiply(v.quaternion)
    p.person.root.quaternion.slerpQuaternions(this.fromTurn, TURN, blend)
  }

  /** Sends a foot along an arc between two points of the vehicle's own space. Feet count 0 for left and 1 for right. */
  private swing(
    limb: Limb,
    from: THREE.Vector3,
    to: THREE.Vector3,
    k: number,
    lift: number,
    via?: THREE.Vector3
  ) {
    if (via) {
      // Through a point on the way, such as the top of a saddle.
      A.lerpVectors(from, via, k)
      B.lerpVectors(via, to, k)
      A.lerp(B, k)
    } else A.lerpVectors(from, to, k)
    A.y += Math.sin(k * Math.PI) * lift
    this.p.person.reachFor(limb, this.world(A.x, A.y, A.z, A))
  }

  private foot(limb: Limb) {
    return this.feet[limb === 'footL' ? 0 : 1]
  }

  /** Where a seated foot rests, in the vehicle's own space. */
  private rest(limb: Limb, out: THREE.Vector3) {
    const s = this.vehicle.spec.seats[this.via].pos
    const x = limb === 'footL' ? 1 : -1
    return this.kind === 'saddle'
      ? out.set(s.x + x * 0.2, s.y - 0.5, s.z + 0.13)
      : out.set(s.x + x * 0.13, s.y - 0.25, s.z + 0.62)
  }

  /** Seats the body. It keeps blending while the root arrives. */
  private sit(time: number) {
    if (this.seated) return
    this.seated = true
    this.p.person.seatTime = time
    this.g.settle(this.p.person, this.vehicle, this.via ? this.via : 0)
  }

  private rise(time: number) {
    if (!this.seated) return
    this.seated = false
    this.p.person.seatTime = time
    this.p.person.pose(null)
  }

  private release() {
    const { person } = this.p
    for (const l of ['handL', 'handR', 'footL', 'footR'] as const) person.reachFor(l, null)
    person.stoop = 0
  }

  /**
   * Hand to the handle, door open, head and near foot in, then the hips drop onto the cushion and the car dips. The
   * wheel is the hero's after 0.78s. The far leg and the door follow in finish().
   */
  private doorIn() {
    const { g, p, vehicle: v, t } = this
    const { person } = p
    const [hand, first] = this.near
    const [pull, second] = this.far
    const d = v.doors.get(this.via)
    const s = v.spec.seats[this.via].pos
    if (t < 0.24 && v.handle(this.via, V)) person.reachFor(hand, this.world(V.x, V.y, V.z, V), 0.8)
    else if (t > 0.32 && !this.via) {
      // From the handle to the steering wheel, which takes the weight on the way down.
      const w = v.spec.hands[hand === 'handL' ? 'l' : 'r']
      person.reachFor(hand, this.world(w.x, w.y, w.z, V), 0.9)
    } else person.reachFor(hand, null)
    // The other hand steadies the body on the top of the open door.
    if (t > 0.2 && t < 0.62 && v.handle(this.via, V, true))
      person.reachFor(pull, this.world(V.x, V.y + 0.34, V.z, V), 0.6)
    else person.reachFor(pull, null)
    if (t >= 0.04 && d && d.want === 0 && t < 0.4) {
      v.openDoor(this.via, true)
      g.sound.play('doorOpen', { at: p.pos })
    }
    const k = span(t, 0.22, 0.66)
    // Falling, not lowered: slow at first and fast onto the seat.
    const fall = clamp((t - 0.34) / 0.32, 0, 1) ** 1.9
    this.pose(k, span(t, 0.16, 0.54), fall, -this.side * 0.5 * (1 - k), span(t, 0, 0.18))
    person.stoop = 0.72 * Math.sin(span(t, 0.2, 0.84) * Math.PI)
    if (t > 0.34) this.sit(0.36)
    if (t > 0.66) this.thud(0.34)
    if (t > 0.14 && t < 0.62)
      this.swing(first, this.foot(first), this.rest(first, C), span(t, 0.14, 0.42), 0.2)
    else person.reachFor(first, null)
    if (t > 0.14)
      this.swing(second, this.foot(second), this.rest(second, C), span(t, 0.54, 0.84), 0.18)
    if (t < (this.via ? 0.84 : 0.78)) return null
    if (!this.via) return 'in'
    person.reachFor(second, null)
    this.phase = 'across'
    this.t = 0
    this.via = 0
    this.seated = false
    this.sit(0.26)
    v.openDoor(1, false)
    g.sound.play(doorSound(v, false) ?? 'doorClose', { at: v.position })
    this.world(s.x, s.y, s.z, V)
    return null
  }

  /** The body arrives on the cushion once: the vehicle rocks towards the door and its nose dips. */
  private thud(force: number) {
    if (this.landed) return
    this.landed = true
    const { spec } = this.vehicle
    const soft = clamp(1100 / (spec.mass || 1100), 0.15, 1.6)
    this.vehicle.jolt(this.side * force * soft, force * soft * 0.25)
  }
  private landed = false

  /** Door open, far foot out, hips out under the roof, then a step back and a push to shut it. */
  private doorOut() {
    const { g, p, vehicle: v } = this
    const t = this.t * 1.3
    // The springs come up as the weight leaves.
    if (t > 0.3) this.thud(-0.26)
    const { person } = p
    const [hand, last] = this.near
    const [pull, first] = this.far
    const d = v.doors.get(this.via)
    if (t < 0.3 && d && d.now < 0.6 && v.handle(this.via, V, true))
      person.reachFor(pull, this.world(V.x, V.y, V.z, V), 0.6)
    else person.reachFor(pull, null)
    if (this.t === this.age) {
      // Where the feet will stand: first beside the seat, then at the place clear of the door.
      this.stand.y = this.localGround(this.stand.x, this.stand.z)
      const s = v.spec.seats[this.via].pos
      this.feet[0].set(this.stand.x + 0.1, this.stand.y, s.z + 0.2)
      this.feet[1].set(this.stand.x - 0.1, this.stand.y, this.stand.z)
    }
    const k = 1 - span(t, 0.2, 0.8)
    this.pose(k, 1 - span(t, 0.55, 1), 1 - span(t, 0.22, 0.7), 0, 1)
    person.stoop = 0.55 * Math.sin(span(t, 0.1, 0.75) * Math.PI)
    if (t > 0.28) this.rise(0.36)
    if (t < 0.62) this.swing(first, this.rest(first, C), this.feet[0], span(t, 0.1, 0.42), 0.16)
    else person.reachFor(first, null)
    if (t > 0.3 && t < 0.98)
      this.swing(last, this.rest(last, C), this.feet[1], span(t, 0.62, 0.94), 0.18)
    else person.reachFor(last, null)
    if (t > 0.78 && d && d.want === 1) {
      v.openDoor(this.via, false)
      g.sound.play(doorSound(v, false) ?? 'doorClose', { at: v.position })
    }
    if (t > 0.74 && d && d.now > 0.25 && v.handle(this.via, V))
      person.reachFor(hand, this.world(V.x, V.y, V.z, V))
    else person.reachFor(hand, null)
    if (t < (p.eager ? 0.84 : 1.02)) return null
    this.release()
    return 'out'
  }

  /** Where a foot finds the step below a high cab, in the vehicle's own space. */
  private rung(out: THREE.Vector3) {
    const v = this.vehicle
    const d = v.doors.get(this.via)
    const s = v.spec.seats[this.via].pos
    const edge = d ? Math.max(Math.abs(d.box[0]), Math.abs(d.box[3])) : Math.abs(s.x) + 0.5
    return out.set(
      this.side * (edge + 0.07),
      this.stand.y + (s.y - 0.25 - this.stand.y) * 0.5,
      this.stand.z + 0.3
    )
  }

  /** Up into a high cab: hand to the handle, a foot on the step, a pull on the open door, then in and down. */
  private cabIn() {
    const { g, p, vehicle: v } = this
    const t = this.t * 1.35
    if (t > 1.5) this.thud(0.3)
    const { person } = p
    const [hand, first] = this.near
    const [grab, second] = this.far
    const d = v.doors.get(this.via)
    if (t < 0.55 && (!d || d.now < 0.55) && v.handle(this.via, V))
      person.reachFor(hand, this.world(V.x, V.y, V.z, V), 0.8)
    else person.reachFor(hand, null)
    if (t >= 0.14 && d && d.want === 0 && t < 0.6) {
      v.openDoor(this.via, true)
      g.sound.play('doorOpen', { at: p.pos })
    }
    // The other hand holds the open door while the body comes up.
    if (t > 0.6 && t < 1.4 && v.handle(this.via, V, true))
      person.reachFor(grab, this.world(V.x, V.y + 0.2, V.z, V), 0.75)
    else person.reachFor(grab, null)
    const k = span(t, 0.9, 1.6)
    this.pose(k, span(t, 0.7, 1.3), span(t, 0.78, 1.5), -this.side * 0.3 * (1 - k), span(t, 0, 0.2))
    person.stoop = 0.5 * Math.sin(span(t, 0.85, 1.75) * Math.PI)
    if (t > 1.05) this.sit(0.42)
    const step = this.rung(B)
    if (t > 0.45 && t < 1.25) this.swing(first, this.foot(first), step, span(t, 0.45, 0.78), 0.18)
    else if (t >= 1.25 && t < 1.62)
      this.swing(first, step, this.rest(first, C), span(t, 1.25, 1.58), 0.12)
    else person.reachFor(first, null)
    if (t > 0.45 && t < 1.4)
      this.swing(second, this.foot(second), this.rest(second, C), span(t, 0.95, 1.36), 0.2)
    else person.reachFor(second, null)
    if (t < 1.7) return null
    if (!this.via) return 'in'
    this.phase = 'across'
    this.t = 0
    this.via = 0
    this.seated = false
    this.sit(0.3)
    v.openDoor(1, false)
    g.sound.play(doorSound(v, false) ?? 'doorClose', { at: v.position })
    return null
  }

  /** Down from a high cab: the outer foot finds the step, the body comes down, and a push shuts the door. */
  private cabOut() {
    const { g, p, vehicle: v } = this
    const t = this.t * 1.3
    if (t > 0.4) this.thud(-0.24)
    const { person } = p
    const [hand, last] = this.near
    const [pull, first] = this.far
    const d = v.doors.get(this.via)
    if (t < 0.9 && v.handle(this.via, V, true))
      person.reachFor(pull, this.world(V.x, V.y + 0.2, V.z, V), 0.7)
    else person.reachFor(pull, null)
    if (this.t === this.age) {
      this.stand.y = this.localGround(this.stand.x, this.stand.z)
      const s = v.spec.seats[this.via].pos
      this.feet[0].set(this.stand.x + 0.1, this.stand.y, s.z + 0.2)
      this.feet[1].set(this.stand.x - 0.1, this.stand.y, this.stand.z)
    }
    const k = 1 - span(t, 0.3, 1.0)
    this.pose(k, 1 - span(t, 0.8, 1.35), 1 - span(t, 0.35, 1.05), 0, 1)
    person.stoop = 0.5 * Math.sin(span(t, 0.1, 1.0) * Math.PI)
    if (t > 0.4) this.rise(0.4)
    const step = this.rung(B)
    if (t < 1.0) this.swing(first, this.rest(first, C), step, span(t, 0.12, 0.48), 0.1)
    else if (t < 1.34) this.swing(first, step, this.feet[0], span(t, 1.0, 1.3), 0.1)
    else person.reachFor(first, null)
    if (t > 0.4 && t < 1.04)
      this.swing(last, this.rest(last, C), this.feet[1], span(t, 0.6, 1.0), 0.14)
    else person.reachFor(last, null)
    if (t > 1.12 && d && d.want === 1) {
      v.openDoor(this.via, false)
      g.sound.play(doorSound(v, false) ?? 'doorClose', { at: v.position })
    }
    if (t > 1.08 && d && d.now > 0.25 && v.handle(this.via, V))
      person.reachFor(hand, this.world(V.x, V.y, V.z, V))
    else person.reachFor(hand, null)
    if (t < (p.eager ? 1.36 : 1.42)) return null
    this.release()
    return 'out'
  }

  /** Lays out the walk from the door of a bus to the seat. */
  private route() {
    const v = this.vehicle
    const d = v.doors.get(this.via)
    if (!d) return
    const s = v.spec.seats[this.via].pos
    const edge = this.side * Math.max(Math.abs(d.box[0]), Math.abs(d.box[3]))
    // With a driver to throw out, the hero keeps to the front half of the steps.
    const mid = (d.box[2] + d.box[5]) / 2 + (this.victim ? 0.25 : 0)
    const floor = s.y - 0.55
    this.path[0].set(edge - this.side * 0.3, d.box[1] + 0.03, mid)
    this.path[1].set(edge - this.side * 0.78, floor, mid)
    this.path[2].set(s.x + this.side * 0.42, floor, s.z - 0.06)
  }

  /** Walks towards a point of the vehicle's own space. Returns true on arrival. */
  private stride(to: THREE.Vector3, dt: number) {
    const { p, vehicle: v, at } = this
    const [dx, dz] = [to.x - at.x, to.z - at.z]
    const far = Math.hypot(dx, dz)
    const step = Math.min(far, BRISK * dt)
    if (far > 1e-3) {
      at.x += (dx / far) * step
      at.z += (dz / far) * step
      at.y += (to.y - at.y) * (step / far)
      const d = Math.atan2(dx, dz) - this.yaw
      this.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 10)
    }
    this.world(at.x, at.y, at.z, p.person.root.position)
    p.person.root.quaternion.setFromAxisAngle(UP, this.yaw).premultiply(v.quaternion)
    p.person.locomote(far > 0.05 ? BRISK : 0)
    return far < 0.04
  }

  /** Onto a bus: a push on the door, up the steps, across to the seat, and down. */
  private stepsIn(dt: number) {
    const { g, p, vehicle: v, t } = this
    const { person } = p
    const hand = this.near[0]
    const d = v.doors.get(this.via)
    if (!d) return 'lost' as const
    if (t < 0.3) {
      if (t > 0.06 && d.want === 0) {
        v.openDoor(this.via, true)
        g.sound.play('doorOpen', { at: p.pos })
      }
      const edge = this.side * Math.max(Math.abs(d.box[0]), Math.abs(d.box[3]))
      person.reachFor(hand, this.world(edge, 1.2, this.stand.z, V), 0.8)
      return null
    }
    person.reachFor(hand, null)
    if (this.leg < 3) {
      if (this.victim && this.leg === 2) {
        person.locomote(0)
        this.drag(dt)
        return null
      }
      if (!this.stride(this.path[this.leg], dt)) return null
      this.leg++
      if (this.leg === 2) g.sound.play('stepTin', { at: p.pos })
      if (this.leg === 3) {
        this.mark = t
        v.openDoor(this.via, false)
        g.sound.play(doorSound(v, false) ?? 'doorClose', { at: v.position })
      }
      return null
    }
    // Turns to face forward and sits.
    const k = span(t - this.mark, 0, 0.42)
    this.sit(0.36)
    const s = v.spec.seats[this.via].pos
    A.lerpVectors(this.path[2], s, k)
    this.world(A.x, A.y, A.z, person.root.position)
    TURN.setFromAxisAngle(UP, this.yaw).premultiply(v.quaternion)
    person.root.quaternion.copy(TURN).slerp(v.quaternion, k)
    person.stoop = 0.4 * Math.sin(k * Math.PI)
    if (k < 1) return null
    this.release()
    this.yaw = 0
    return 'in'
  }

  /** Off a bus: up from the seat, across to the door, and down the steps. */
  private stepsOut(dt: number) {
    const { g, p, vehicle: v, t } = this
    const { person } = p
    if (!this.mark) {
      this.mark = 1
      this.route()
      this.at.copy(this.path[2])
      this.leg = 2
      this.yaw = Math.atan2(this.path[1].x - this.path[2].x, this.path[1].z - this.path[2].z)
    }
    if (t < 0.5) {
      const k = span(t, 0, 0.5)
      this.rise(0.4)
      A.lerpVectors(v.spec.seats[this.via].pos, this.path[2], k)
      this.world(A.x, A.y, A.z, person.root.position)
      TURN.setFromAxisAngle(UP, this.yaw).premultiply(v.quaternion)
      person.root.quaternion.copy(v.quaternion).slerp(TURN, k)
      person.stoop = 0.4 * Math.sin(k * Math.PI)
      return null
    }
    person.stoop = 0
    if (!this.stride(this.leg ? this.path[this.leg - 1] : this.stand, dt)) return null
    if (this.leg-- > 0) return null
    v.openDoor(this.via, false)
    g.sound.play(doorSound(v, false) ?? 'doorClose', { at: v.position })
    this.release()
    return 'out'
  }

  /** Height of the ground under a point of the vehicle's own space, in that space. */
  private localGround(x: number, z: number) {
    this.world(x, 0, z, V)
    return this.g.surface(V.x, V.z, this.vehicle.position.y + 0.5) - this.vehicle.position.y
  }

  /**
   * Hands on the grips, the near leg over the saddle or through the step, and down onto the seat in 0.58s. The bike
   * leans towards the rider, comes up off its stand as the leg goes over, and sinks as they sit.
   */
  private saddleIn() {
    const { p, vehicle: v, t } = this
    const { person } = p
    const over = this.near[1]
    const prop = this.far[1]
    const s = v.spec.seats[this.via].pos
    this.grips(0.9)
    const k = span(t, 0.1, 0.48)
    v.lug(this.side * 0.1 * Math.sin(span(t, 0, 0.34) * Math.PI) - 0.1 * span(t, 0.26, 0.5))
    // Up over the seat first, then down onto it.
    const up = 0.07 * Math.sin(span(t, 0.08, 0.5) * Math.PI)
    const fall = clamp((t - 0.24) / 0.28, 0, 1) ** 1.7
    this.pose(k, k, fall, this.side * 0.22 * Math.sin(span(t, 0, 0.5) * Math.PI), span(t, 0, 0.14))
    person.root.position.y += up
    person.stoop = 0.4 * Math.sin(span(t, 0, 0.56) * Math.PI)
    if (t > 0.16) this.sit(0.34)
    if (t > 0.5 && !this.landed) {
      this.landed = true
      v.jolt(-this.side * 0.35, 0.5)
    }
    // Scooters have a step to walk through. Motorcycles need the leg over the back.
    const scooter = SCOOTERS.has(v.kind)
    B.set(0, scooter ? s.y - 0.3 : s.y + 0.34, scooter ? s.z + 0.42 : s.z - 0.52)
    this.swing(over, this.foot(over), this.rest(over, C), span(t, 0.02, 0.5), 0, B)
    person.reachFor(prop, this.world(this.foot(prop).x, this.foot(prop).y, this.foot(prop).z, V))
    if (t < 0.58) return null
    v.lug(0)
    this.release()
    return 'in'
  }

  private saddleOut() {
    const { p, vehicle: v } = this
    const t = this.t * 1.3
    v.lug(this.side * 0.09 * Math.sin(span(t, 0.05, 0.75) * Math.PI))
    const { person } = p
    const over = this.near[1]
    const prop = this.far[1]
    const { hands, seats } = v.spec
    const s = seats[this.via].pos
    if (this.t === this.age) {
      this.stand.set(this.side * 0.5, this.localGround(this.side * 0.5, s.z), s.z)
      this.plant()
    }
    if (t < 0.55) {
      person.reachFor('handL', this.world(hands.l.x, hands.l.y, hands.l.z, V), 0.9)
      person.reachFor('handR', this.world(hands.r.x, hands.r.y, hands.r.z, V), 0.9)
    } else {
      person.reachFor('handL', null)
      person.reachFor('handR', null)
    }
    const k = 1 - span(t, 0.12, 0.62)
    this.pose(k, k, 1 - span(t, 0.08, 0.5), 0, 1)
    person.stoop = 0.3 * Math.sin(span(t, 0, 0.7) * Math.PI)
    if (t > 0.16) this.rise(0.32)
    const scooter = SCOOTERS.has(v.kind)
    B.set(0, scooter ? s.y - 0.34 : s.y + 0.24, scooter ? s.z + 0.42 : s.z - 0.46)
    // The far foot finds the ground first, and the body stands on it while the other leg comes over.
    this.swing(prop, this.rest(prop, C), this.foot(prop), span(t, 0, 0.2), 0.05)
    this.swing(over, this.rest(over, C), this.foot(over), span(t, 0.14, 0.7), 0, B)
    if (t < (p.eager ? 0.68 : 0.76)) return null
    v.lug(0)
    v.jolt(this.side * 0.3)
    this.release()
    return 'out'
  }

  /** Out of the water into a boat: hands on the side, a heave until the hips are over it, then the legs swing in. */
  private heaveIn() {
    const { p, t, vehicle: v } = this
    const { person } = p
    const edge = this.side * (v.spec.size.x / 2 - 0.08)
    const top = v.spec.seats[this.via].pos.y - 0.12
    this.pose(
      span(t, 0.55, 1.25),
      span(t, 0.6, 1.25),
      0.72 * span(t, 0.2, 0.75) + 0.28 * span(t, 0.75, 1.25),
      -this.side * 1.45 * (1 - span(t, 0.7, 1.2)),
      span(t, 0, 0.25)
    )
    person.stoop = 0.9 * Math.sin(span(t, 0.35, 1.3) * Math.PI)
    if (t < 0.95) {
      for (const [l, z] of [
        ['handL', 0.24 * this.side],
        ['handR', -0.24 * this.side]
      ] as const)
        person.reachFor(l, this.world(edge, top, this.stand.z + z, V), 0.7)
    } else {
      person.reachFor('handL', null)
      person.reachFor('handR', null)
    }
    if (t > 0.5) person.stop('tread', 0.3)
    if (t > 0.9) this.sit(0.45)
    if (t < 1.4) return null
    this.release()
    return 'in'
  }

  /** A point well above the side of a boat, for legs that swing over it. Null for anything on wheels. */
  private rail() {
    const { spec } = this.vehicle
    if (spec.class !== 'boat') return undefined
    const y = spec.seats[this.via].pos.y
    return RAIL.set(this.side * (spec.size.x / 2), y + 0.6, this.stand.z)
  }

  /** Into an open cab or a boat: one foot up, then the rest. */
  private stepIn() {
    if (this.wet) return this.heaveIn()
    const { p } = this
    const t = this.t * 1.3
    if (t > 0.74) this.thud(0.4)
    const { person } = p
    const [, first] = this.near
    const second = this.far[1]
    const k = span(t, 0.12, 0.72)
    const over = this.rail()
    // Up first and then across, where there is a side to clear.
    this.pose(k, k, over ? span(t, 0.04, 0.5) : span(t, 0.3, 0.8), 0, span(t, 0, 0.2))
    person.stoop = 0.45 * Math.sin(span(t, 0.1, 0.8) * Math.PI)
    if (t > 0.3) this.sit(0.36)
    if (t < 0.66)
      this.swing(first, this.foot(first), this.rest(first, C), span(t, 0.04, 0.4), 0.22, over)
    else person.reachFor(first, null)
    this.swing(second, this.foot(second), this.rest(second, C), span(t, 0.5, 0.8), 0.18, over)
    if (t < 0.84) return null
    this.release()
    if (!this.via) return 'in'
    this.phase = 'across'
    this.t = 0
    this.via = 0
    this.seated = false
    this.sit(0.3)
    return null
  }

  private stepOut() {
    const { p } = this
    const t = this.t * 1.25
    if (t > 0.2) this.thud(-0.3)
    const { person } = p
    const [, last] = this.near
    const first = this.far[1]
    if (this.t === this.age) {
      this.stand.y = this.localGround(this.stand.x, this.stand.z)
      this.plant()
    }
    const k = 1 - span(t, 0.1, 0.62)
    const over = this.rail()
    this.pose(k, k, 1 - (over ? span(t, 0.36, 0.72) : span(t, 0.1, 0.55)), 0, 1)
    person.stoop = 0.4 * Math.sin(span(t, 0, 0.6) * Math.PI)
    if (t > 0.16) this.rise(0.4)
    if (t < 0.5)
      this.swing(first, this.rest(first, C), this.foot(first), span(t, 0.02, 0.36), 0.16, over)
    else person.reachFor(first, null)
    this.swing(last, this.rest(last, C), this.foot(last), span(t, 0.36, 0.68), 0.18, over)
    if (t < 0.72) return null
    this.release()
    return 'out'
  }

  /**
   * What the body still does once the hero has control: the door-side hand pulls the door shut, and old engines get a
   * kick. Returns true when it is over.
   */
  finish(dt: number) {
    const { p, vehicle: v } = this
    const { person } = p
    this.t += dt
    if (p.vehicle !== v) {
      this.release()
      return true
    }
    if (this.phase !== 'in') {
      this.phase = 'in'
      this.t = 0
    }
    const t = this.t
    if (this.hinged) {
      const d = v.doors.get(0)
      const outer = v.spec.seats[0].pos.x < 0
      const pull = outer ? 'handR' : 'handL'
      // The far leg comes in ahead of the door.
      if (t > 0.1) person.reachFor(outer ? 'footR' : 'footL', null)
      person.stoop = 0.3 * (1 - span(t, 0, 0.2))
      if (d && d.now > 0.04 && t < 0.6 && v.handle(0, V, true)) {
        person.reachFor(outer ? 'handL' : 'handR', null)
        person.reachFor(pull, this.world(V.x, V.y, V.z, V), 0.7)
        return false
      }
      if (t < 0.2) return false
      if (d && t < 5) v.jolt(outer ? 0.12 : -0.12)
    } else if (v.kind === 'bullet' || v.kind === 'oldScooter') {
      // One kick: the right knee comes up and the foot drives the lever down.
      if (t < 0.5) {
        const s = v.spec.seats[0].pos
        const up = Math.sin(span(t, 0, 0.22) * Math.PI * 0.5) * (1 - span(t, 0.24, 0.36))
        person.reachFor(
          'footR',
          this.world(s.x - 0.24, s.y - 0.52 + up * 0.26, s.z + 0.12 - up * 0.05, V)
        )
        person.stoop = 0.12 * span(t, 0.22, 0.36) * (1 - span(t, 0.36, 0.5))
        return false
      }
    }
    this.release()
    return true
  }
}
