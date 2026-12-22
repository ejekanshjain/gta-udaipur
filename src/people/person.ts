import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { ACTIONS, type Action, clipFor } from './actions'
import type { Clip, Clips } from './clips'
import type { Look, LookId } from './look'
import { Ragdoll } from './ragdoll'
import { qaxis, qbetween, qmul, qrot, type Rest, Rig } from './rig'
import { type Seat, SIDE_SADDLE, seatPose } from './seats'
import { BONE, NB, PANELS, panelAngle } from './skeleton'

/** What a person needs from the crowd that owns them. */
export interface Host {
  clips: Clips
  look(id: LookId): Look
  rest(sex: Look['info']['sex']): Rest
  ground?: (x: number, z: number) => number
  remove(p: Person): void
  ragdolls: Ragdoll[]
}

interface Track {
  action: Action
  clip: Clip
  time: number
  weight: number
  /** Weight change per second. */
  fade: number
  leaving: boolean
  loop: boolean
  upper: boolean
  rate: number
  holds: boolean
  speaks: boolean
  onDone?: () => void
}

type BoneName = 'head' | 'handR' | 'handL' | 'spine' | 'hips'
const ANCHORS: Record<BoneName, number> = {
  head: BONE.Head,
  handR: BONE.R_Hand,
  handL: BONE.L_Hand,
  spine: BONE.Spine2,
  hips: BONE.Pelvis
}

/** Vertex positions are 16-bit integers with this many steps per metre. */
const STEPS = 14000
const LOD_NEAR = 11
const LOD_FAR = 34
const SHADOW = 22

const Q = [0, 0, 0, 1]
const Q2 = [0, 0, 0, 1]
const V = [0, 0, 0]
const P = new THREE.Vector3()
const M = new THREE.Matrix4()
const TQ = new THREE.Quaternion()
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const ease = (t: number) => t * t * (3 - 2 * t)

/** A skeleton whose matrices are written directly instead of being read from Object3D bones. */
class DirectSkeleton extends THREE.Skeleton {
  constructor() {
    super([], [])
    this.boneMatrices = new Float32Array(64 * 16)
    this.boneTexture = new THREE.DataTexture(
      this.boneMatrices,
      16,
      16,
      THREE.RGBAFormat,
      THREE.FloatType
    )
    this.boneTexture.needsUpdate = true
  }
  override update() {}
}

/** One character. Create them with People.create(). */
export class Person {
  readonly root = new THREE.Object3D()
  readonly mesh: THREE.SkinnedMesh
  readonly seed: number
  /** Body scale. Heights vary by about 4 percent. */
  readonly scale: number
  private lookId: LookId
  private asset!: Look
  private rig!: Rig
  private hipScale = 1
  private readonly bones = new DirectSkeleton()
  private readonly tracks: Track[] = []
  private readonly anchors = new Map<BoneName, THREE.Object3D>()

  private speed = 0
  private wanted = 0
  private turn = 0
  private lean = 0
  private phase = Math.random()
  private idleTime: number
  private life: number
  private blinkAt: number

  private target: THREE.Vector3 | null = null
  private readonly targetAt = new THREE.Vector3()
  private gaze = 0
  private readonly gazeDir = [0, 0, 1]
  private aiming = 0

  private seat: Seat | null = null
  private seatMix = 0
  private seatFrom: Seat | null = null
  private hands: { l: THREE.Vector3; r: THREE.Vector3 } | null = null
  private held: [THREE.Object3D | null, THREE.Object3D | null] = [null, null]

  private doll: Ragdoll | null = null
  private rising = 0
  private fallen: Float32Array | null = null
  private readonly fallenHips = new Float32Array(3)

  /** Skirt panel angles, speeds, and knee angles. */
  private readonly sway = new Float32Array(PANELS * 4)
  private readonly lastAt = new THREE.Vector3()
  private readonly drift = [0, 0]
  private readonly plant = [0, 0, 0]

  /** Time waiting to be animated, and the frame slot for far people. */
  owed = 0
  visible = true
  distance = 0

  constructor(
    private readonly host: Host,
    look: LookId,
    seed: number
  ) {
    this.seed = seed
    const r = (n: number) => {
      const v = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453
      return v - Math.floor(v)
    }
    this.scale = 1
    this.idleTime = r(1) * 40
    this.life = r(2) * 100
    this.blinkAt = r(3) * 4
    this.phase = r(4)
    this.mesh = new THREE.SkinnedMesh(EMPTY, HIDDEN)
    this.mesh.bindMode = THREE.DetachedBindMode
    this.mesh.bind(this.bones, new THREE.Matrix4())
    this.mesh.visible = false
    this.mesh.receiveShadow = true
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3)
    this.root.add(this.mesh)
    this.lookId = look
    this.scale = this.wear(look, r(5), r(6), r(7))
  }

  get look() {
    return this.lookId
  }

  set look(id: LookId) {
    if (id === this.lookId) return
    this.lookId = id
    this.wear(id, 0, 0.5, 0.5)
  }

  /** Total height in metres, headwear included. */
  get height() {
    return this.asset.height * this.scale
  }

  get isChild() {
    return !!this.asset.info.child
  }

  private wear(id: LookId, variant: number, tone: number, tall: number) {
    const look = this.host.look(id)
    this.asset = look
    const rest = this.host.rest(look.info.sex)
    this.rig = new Rig(rest)
    this.hipScale =
      rest.hipHeight /
      this.host.rest(look.info.sex === 'f' || look.info.sex === 'g' ? 'f' : 'm').hipHeight
    this.mesh.visible = false
    look
      .load()
      .then(() => {
        if (this.asset !== look) return
        this.mesh.geometry = look.lods[0]
        this.mesh.material = look.material(Math.floor(variant * look.variants), tone)
        this.mesh.visible = true
        this.owed = Math.max(this.owed, 1e-3)
      })
      .catch(e => console.error(e))
    return (look.info.size ?? 1) * (look.info.variants ? 0.965 + tall * 0.07 : 1)
  }

  locomote(speed: number, turn = 0) {
    this.wanted = speed
    this.turn = turn
  }

  play(
    a: Action,
    o: { loop?: boolean; upper?: boolean; rate?: number; fade?: number; onDone?: () => void } = {}
  ) {
    const info = ACTIONS[a]
    if (this.doll || (info.violent && this.isChild)) return
    const pick = clipFor(
      info.clips[Math.floor(this.seed * 7 + this.life) % info.clips.length],
      this.asset.info.sex
    )
    const upper = o.upper ?? false
    const fade = 1 / Math.max(0.01, o.fade ?? info.fade ?? 0.2)
    // The same looping action again only changes its rate.
    const same = this.tracks.find(t => t.action === a && !t.leaving && t.loop && t.upper === upper)
    if (same && (o.loop ?? info.loop)) {
      same.rate = o.rate ?? info.rate ?? 1
      return
    }
    // A shot plays on top of the aim, so the aim stays underneath.
    for (const t of this.tracks)
      if (
        (t.upper === upper || !upper) &&
        !(t.action === 'aim' && (a === 'shoot' || a === 'reload'))
      ) {
        t.leaving = true
        t.fade = Math.min(t.fade, fade)
      }
    if (this.tracks.length > 5) this.tracks.shift()
    this.tracks.push({
      action: a,
      clip: this.host.clips.list[pick],
      time: 0,
      weight: 0,
      fade,
      leaving: false,
      loop: o.loop ?? info.loop ?? false,
      upper,
      rate: o.rate ?? info.rate ?? 1,
      holds: info.holds ?? false,
      speaks: info.speaks ?? false,
      onDone: o.onDone
    })
  }

  stop(a?: Action, fade = 0.2) {
    for (const t of this.tracks)
      if (!a || t.action === a) {
        t.leaving = true
        t.fade = 1 / Math.max(0.01, fade)
      }
  }

  playing(a: Action) {
    return this.tracks.some(t => t.action === a && !t.leaving)
  }

  lookAt(p: THREE.Vector3 | null) {
    if (p) this.target = this.targetAt.copy(p)
    else this.target = null
  }

  /**
   * Seated poses. The root becomes the seat: its origin is the top of the cushion under the hips.
   * Feet hang below it, and hands reach the given root-space points.
   */
  pose(kind: Seat | null, hands?: { l: THREE.Vector3; r: THREE.Vector3 }) {
    this.hands = hands ?? null
    if (kind === this.seat) return
    this.seatFrom = this.seat ?? this.seatFrom
    this.seat = kind
    if (kind) this.seatFrom = kind
  }

  /**
   * An object that follows a bone. Head, spine, and hips keep the person's axes.
   * Hands sit in the palm with +z along the fingers and +y towards the thumb.
   */
  bone(name: BoneName) {
    let o = this.anchors.get(name)
    if (!o) {
      o = new THREE.Object3D()
      o.matrixAutoUpdate = false
      this.root.add(o)
      this.anchors.set(name, o)
      this.placeAnchor(name, o)
    }
    return o
  }

  hold(o: THREE.Object3D | null, hand: 'r' | 'l' = 'r') {
    const i = hand === 'r' ? 0 : 1
    this.held[i]?.removeFromParent()
    this.held[i] = o
    if (o) this.bone(hand === 'r' ? 'handR' : 'handL').add(o)
  }

  ragdoll(
    world: RAPIER.World,
    velocity: THREE.Vector3,
    impulse?: { bone: string; force: THREE.Vector3 }
  ) {
    if (this.doll || this.isChild) return
    this.root.updateWorldMatrix(true, false)
    this.doll = new Ragdoll(world, this.rig, this.root.matrixWorld, this.scale, velocity, impulse)
    this.host.ragdolls.push(this.doll)
    if (this.host.ragdolls.length > 6) this.host.ragdolls.shift()?.freeze()
    this.tracks.length = 0
    this.rising = 0
  }

  recover() {
    const d = this.doll
    if (!d) return
    this.syncDoll(d)
    // Stand the root where the hips lie, facing the way the head points if face down, or away if face up.
    const at = d.hips(P)
    const y = d.floor() ?? at.y - 0.12
    const yaw = d.heading()
    M.copy(this.root.matrixWorld).invert()
    const parent = this.root.parent
    this.root.position.set(at.x, y, at.z)
    this.root.rotation.set(0, yaw, 0)
    if (parent) {
      parent.updateWorldMatrix(true, false)
      parent.worldToLocal(this.root.position)
    }
    this.root.updateWorldMatrix(true, false)
    // The lying pose, expressed from the new root.
    d.write(this.rig, this.root.matrixWorld, this.scale)
    this.fallen = this.rig.local.slice()
    this.fallenHips.set(this.rig.hips)
    this.rising = 1
    d.remove()
    const i = this.host.ragdolls.indexOf(d)
    if (i >= 0) this.host.ragdolls.splice(i, 1)
    this.doll = null
    this.speed = this.wanted = 0
  }

  get ragdolling() {
    return !!this.doll
  }

  private readonly at = new THREE.Vector3()
  /** Hips while ragdolling, else the root, in world space. */
  get position() {
    return this.doll ? this.doll.hips(this.at) : this.root.getWorldPosition(this.at)
  }

  dispose() {
    if (this.doll) {
      this.doll.remove()
      const i = this.host.ragdolls.indexOf(this.doll)
      if (i >= 0) this.host.ragdolls.splice(i, 1)
      this.doll = null
    }
    this.root.removeFromParent()
    this.bones.dispose()
    this.host.remove(this)
  }

  /** Picks the detail level for a camera distance in metres. */
  detail(distance: number) {
    this.distance = distance
    if (!this.asset.ready) return
    const k = distance < LOD_NEAR ? 0 : distance < LOD_FAR ? 1 : 2
    const g = this.asset.lods[k]
    if (this.mesh.geometry !== g) this.mesh.geometry = g
    this.mesh.castShadow = distance < SHADOW
  }

  /** Advances the animation and writes the bone matrices. */
  animate(dt: number) {
    const { rig } = this
    if (this.doll) {
      this.syncDoll(this.doll)
      this.write()
      return
    }
    this.life += dt
    // Sharp speed changes ease in over a few steps.
    const gap = this.wanted - this.speed
    this.speed += clamp(gap, -dt * 14, dt * 9)
    this.locomotion(dt)
    let speaks = 0
    for (let i = 0; i < this.tracks.length; i++) {
      const t = this.tracks[i]
      const end = t.clip.n - 1
      t.time += dt * t.rate * t.clip.fps
      if (t.loop) t.time %= end
      else if (!t.leaving && !t.holds && t.time >= end - (t.rate * t.clip.fps) / t.fade) {
        t.leaving = true
        t.onDone?.()
        t.onDone = undefined
      } else if (t.holds && t.onDone && t.time >= end) {
        t.onDone()
        t.onDone = undefined
      }
      t.time = Math.min(t.time, end)
      t.weight = clamp(t.weight + dt * (t.leaving ? -t.fade : t.fade), 0, 1)
      if (t.leaving && t.weight === 0) {
        this.tracks.splice(i--, 1)
        continue
      }
      this.host.clips.sample(
        t.clip,
        t.time,
        rig.local,
        rig.hips,
        ease(t.weight),
        t.upper,
        this.hipScale
      )
      if (t.speaks) speaks = Math.max(speaks, t.weight)
    }
    this.seatMix = clamp(this.seatMix + dt * (this.seat ? 5 : -4), 0, 1)
    if (this.seatMix > 0 && this.seatFrom) this.sitDown(ease(this.seatMix))
    if (this.rising > 0) this.rise(dt)
    rig.fk()
    if (this.seatMix > 0 && this.hands) this.steer(ease(this.seatMix))
    const near = this.distance < 25
    this.lookTowards(dt)
    if (near) {
      this.face(speaks)
      this.grip()
      if (this.host.ground && this.distance < 14 && !this.seat && !this.rising) this.stand(dt)
    }
    this.write(dt)
  }

  /** Blends idle, walk, run, and sprint with one shared step phase. */
  private locomotion(dt: number) {
    const { clips } = this.host
    const { rig } = this
    const { info } = this.asset
    const s = info.sex === 'f' || info.sex === 'g' ? 'f' : 'm'
    const list = clips.list
    // Children and short people take shorter steps.
    const legs = this.hipScale * this.scale
    const v = Math.abs(this.speed) / legs
    const turning = v < 0.3 ? clamp(Math.abs(this.turn) * 0.35, 0, 0.55) : 0
    const slow = list[`${s}_slow`]
    const walk = list[info.gait ?? `${s}_walk`]
    const run = list[`${s}_run`]
    const sprint = list[`${s}_sprint`]
    const pace = (c: Clip) => ((c.stride ?? 1) * c.fps) / (c.n - 1)
    const idle = list[info.idle ?? `${s}_idle`]
    this.idleTime += dt
    let a: Clip = idle
    let b: Clip = slow
    let t = 0
    const walkPace = pace(walk)
    const slowPace = Math.min(pace(slow), walkPace * 0.72)
    if (v < slowPace) t = Math.max(v / slowPace, turning)
    else if (v < walkPace) {
      a = slow
      b = walk
      t = (v - slowPace) / (walkPace - slowPace)
    } else if (v < pace(run)) {
      a = walk
      b = run
      // People break into a run at about 2 m/s instead of half walking.
      t = ease(clamp((v - walkPace * 1.25) / (pace(run) * 0.86 - walkPace * 1.25), 0, 1))
    } else {
      a = run
      b = sprint
      t = clamp((v - pace(run)) / (pace(sprint) - pace(run)), 0, 1)
    }
    const stride =
      a === idle
        ? (slow.stride ?? 1) * Math.max(t, 0.12)
        : (a.stride ?? 1) * (1 - t) + (b.stride ?? 1) * t
    const rate = turning > v / slowPace ? 0.75 : v / stride
    this.phase = (this.phase + dt * rate * (this.speed < 0 ? -1 : 1) + 1) % 1
    if (a === idle) {
      const time = (this.idleTime * idle.fps) % (idle.n - 1)
      clips.sample(idle, time, rig.local, rig.hips, 1, false, this.hipScale)
      if (t > 0.001)
        clips.sample(
          b,
          this.phase * (b.n - 1),
          rig.local,
          rig.hips,
          ease(Math.min(1, t * 1.15)),
          false,
          this.hipScale
        )
    } else {
      clips.sample(a, this.phase * (a.n - 1), rig.local, rig.hips, 1, false, this.hipScale)
      if (t > 0.001)
        clips.sample(b, this.phase * (b.n - 1), rig.local, rig.hips, t, false, this.hipScale)
    }
    // Lean into turns and accelerations.
    const lean = clamp(-this.turn * this.speed * 0.035, -0.22, 0.22)
    this.lean += (lean - this.lean) * Math.min(1, dt * 7)
    if (Math.abs(this.lean) > 0.004) {
      qaxis(Q, 0, 0, 1, this.lean)
      qmul(rig.local, 0, Q, 0, rig.local, 0)
    }
  }

  private sitDown(w: number) {
    if (!this.seatFrom) return
    const kind = this.seatFrom === 'pillion' && this.asset.info.skirt ? SIDE_SADDLE : this.seatFrom
    const s = seatPose(this.host.clips, this.rig.rest, this.asset.info.sex, kind)
    const { local, hips } = this.rig
    const breath = Math.sin(this.life * 1.6) * 0.012
    for (let b = 0; b < NB; b++) {
      const o = b * 4
      let d = 0
      for (let k = 0; k < 4; k++) d += local[o + k] * s.local[o + k]
      const g = d < 0 ? w - 1 : 1 - w
      let n = 0
      for (let k = 0; k < 4; k++) {
        local[o + k] = local[o + k] * g + s.local[o + k] * w
        n += local[o + k] ** 2
      }
      n = 1 / Math.sqrt(n)
      for (let k = 0; k < 4; k++) local[o + k] *= n
    }
    qaxis(Q, 0, 0, 1, breath)
    qmul(local, BONE.Spine1 * 4, local, BONE.Spine1 * 4, Q, 0)
    for (let k = 0; k < 3; k++) hips[k] += (s.hips[k] / this.scale - hips[k]) * w
  }

  /** Puts both hands on a wheel, handlebar, or oar. */
  private steer(w: number) {
    if (!this.hands) return
    const { rig, scale } = this
    for (const s of SIDES) {
      const p = s === 'L' ? this.hands.l : this.hands.r
      const x = s === 'L' ? 1 : -1
      const top = BONE[`${s}_UpperArm`]
      // The wrist stops short of the target, so the palm covers it.
      const dx = p.x / scale - rig.pos[top * 3]
      const dy = p.y / scale - rig.pos[top * 3 + 1]
      const dz = p.z / scale - rig.pos[top * 3 + 2]
      const k = 1 - 0.075 / (Math.hypot(dx, dy, dz) || 1)
      rig.reach(
        top,
        rig.pos[top * 3] + dx * k,
        rig.pos[top * 3 + 1] + dy * k + 0.02,
        rig.pos[top * 3 + 2] + dz * k,
        x * 0.75,
        -1,
        -0.15,
        w
      )
      V[0] = -x * 0.25 + dx * 0.4
      V[1] = dy * 0.4 - 0.1
      V[2] = 1
      PALM[0] = 0
      PALM[1] = -1
      PALM[2] = -0.1
      rig.aimHand(s, V, PALM, w)
      this.curl(s, 1.05)
    }
  }

  /** Closes a fist around a held object. */
  private grip() {
    if (this.held[0]) this.curl('R', 1.15)
    if (this.held[1]) this.curl('L', 1.15)
  }

  private curl(s: 'L' | 'R', amount: number) {
    const { local, rest } = this.rig
    const h = BONE[`${s}_Hand`]
    for (let f = 0; f < 5; f++)
      for (let j = 0; j < 2; j++) {
        const b = h + 1 + f * 2 + j
        const a = f === 0 ? amount * 0.35 : amount * (j ? 1.15 : 0.9)
        qaxis(Q, 0, 0, 1, a)
        qmul(local, b * 4, rest.local, b * 4, Q, 0)
      }
    this.rig.fk(h + 1, h + 11)
  }

  /** Turns the eyes and head to the target. While aiming, the spine and arms follow too. */
  private lookTowards(dt: number) {
    const { rig, scale } = this
    let aim = 0
    for (const t of this.tracks)
      if (t.action === 'aim' || t.action === 'shoot') aim = Math.max(aim, t.leaving ? 0 : t.weight)
    this.aiming += (aim - this.aiming) * Math.min(1, dt * 14)
    const on = this.target ? 1 : 0
    this.gaze += (on - this.gaze) * Math.min(1, dt * 5)
    if (this.gaze < 0.01) return
    if (this.target) {
      // World target to root space. The root carries no scale.
      const e = this.root.matrixWorld.elements
      const x = this.target.x - e[12]
      const y = this.target.y - e[13]
      const z = this.target.z - e[14]
      V[0] = (x * e[0] + y * e[1] + z * e[2]) / scale
      V[1] = (x * e[4] + y * e[5] + z * e[6]) / scale
      V[2] = (x * e[8] + y * e[9] + z * e[10]) / scale
      if (this.aiming > 0.02) this.aimAt(V[0], V[1], V[2], this.aiming)
      const h = BONE.Head * 3
      let dx = V[0] - rig.pos[h]
      let dy = V[1] - rig.pos[h + 1] - 0.08
      let dz = V[2] - rig.pos[h + 2]
      const flat = Math.hypot(dx, dz) || 1
      // Heads turn about 70 degrees to each side, then the eyes give up.
      const yaw = clamp(Math.atan2(dx, dz), -1.2, 1.2)
      const pitch = clamp(Math.atan2(dy, flat), -0.6, 0.5)
      dx = Math.sin(yaw) * Math.cos(pitch)
      dy = Math.sin(pitch)
      dz = Math.cos(yaw) * Math.cos(pitch)
      const k = Math.min(1, dt * 7)
      this.gazeDir[0] += (dx - this.gazeDir[0]) * k
      this.gazeDir[1] += (dy - this.gazeDir[1]) * k
      this.gazeDir[2] += (dz - this.gazeDir[2]) * k
    }
    const g = this.gazeDir
    // Where the head points now, from its rest pose.
    const rot = rig.rest.rot
    const h = BONE.Head * 4
    Q[0] = -rot[h]
    Q[1] = -rot[h + 1]
    Q[2] = -rot[h + 2]
    Q[3] = rot[h + 3]
    qmul(Q, 0, rig.rot, h, Q, 0)
    V[0] = 0
    V[1] = 0
    V[2] = 1
    qrot(V, 0, Q, 0, V, 0)
    qbetween(Q2, V[0], V[1], V[2], g[0], g[1], g[2])
    const w = this.gaze
    rig.turn(BONE.Neck, Q2, 0.4 * w, BONE.REyeBlinkTop + 1)
    qmul(Q, 0, rig.rot, h, NEG(rot, h), 0)
    V[0] = 0
    V[1] = 0
    V[2] = 1
    qrot(V, 0, Q, 0, V, 0)
    qbetween(Q2, V[0], V[1], V[2], g[0], g[1], g[2])
    rig.turn(BONE.Head, Q2, 0.85 * w, BONE.REyeBlinkTop + 1)
  }

  /** Bends the spine until the line from the right shoulder to the right hand meets the target. */
  private aimAt(x: number, y: number, z: number, w: number) {
    const { rig } = this
    const s = BONE.R_UpperArm * 3
    const h = BONE.R_Hand * 3
    for (let i = 0; i < 2; i++) {
      const { pos } = rig
      const yaw = clamp(Math.atan2(x - pos[s], z - pos[s + 2]), -1.35, 1.35)
      const pitch = clamp(
        Math.atan2(y - pos[s + 1] - 0.06, Math.hypot(x - pos[s], z - pos[s + 2])),
        -0.9,
        0.95
      )
      const c = Math.cos(pitch)
      qbetween(
        Q,
        pos[h] - pos[s],
        pos[h + 1] - pos[s + 1],
        pos[h + 2] - pos[s + 2],
        Math.sin(yaw) * c,
        Math.sin(pitch),
        Math.cos(yaw) * c
      )
      rig.turn(i ? BONE.Spine2 : BONE.Spine1, Q, i ? w : 0.55 * w, NB)
    }
  }

  /** Blinks, glances, and moves the jaw while speaking. */
  private face(speaks: number) {
    const { rig } = this
    this.blinkAt -= 1 / 60
    const t = this.life % 1000
    const blink = Math.max(0, 1 - Math.abs(((t * 0.31 + this.seed) % 1) - 0.5) * 26)
    const eyesX = Math.sin(t * 0.7 + this.seed) * Math.sin(t * 0.43) * 0.12
    const h = BONE.Head
    // The head's own left-right axis in root space.
    qmul(Q, 0, rig.rot, h * 4, NEG(rig.rest.rot, h * 4), 0)
    V[0] = 1
    V[1] = 0
    V[2] = 0
    qrot(V, 0, Q, 0, V, 0)
    if (blink > 0.01) {
      qaxis(Q2, V[0], V[1], V[2], blink * 0.42)
      rig.turn(BONE.LEyeBlinkTop, Q2, 1, BONE.LEyeBlinkTop + 1)
      rig.turn(BONE.REyeBlinkTop, Q2, 1, BONE.REyeBlinkTop + 1)
    }
    if (speaks > 0.05) {
      const open =
        Math.max(0, Math.sin(t * 17) * 0.5 + Math.sin(t * 11.3) * 0.4 + 0.15) *
        Math.max(0, Math.sin(t * 1.3 + this.seed) + 0.45)
      qaxis(Q2, V[0], V[1], V[2], open * 0.13 * speaks)
      rig.turn(BONE.MJaw, Q2, 1, BONE.MJaw + 1)
    }
    V[0] = 0
    V[1] = 1
    qrot(V, 0, Q, 0, V, 0)
    qaxis(Q2, V[0], V[1], V[2], eyesX)
    rig.turn(BONE.LEye, Q2, 1, BONE.LEye + 1)
    rig.turn(BONE.REye, Q2, 1, BONE.REye + 1)
  }

  /** Plants the feet on slopes and steps. */
  private stand(dt: number) {
    const { ground } = this.host
    if (!ground) return
    for (const t of this.tracks)
      if (
        !t.upper &&
        (t.action === 'jump' || t.action === 'fall' || t.action === 'swim' || t.action === 'roll')
      )
        return
    const { rig, plant, scale } = this
    const e = this.root.matrixWorld.elements
    let low = 0
    for (let i = 0; i < 2; i++) {
      const f = (i ? BONE.R_Foot : BONE.L_Foot) * 3
      const x = rig.pos[f] * scale
      const z = (rig.pos[f + 2] + 0.05) * scale
      const d =
        clamp(
          ground(e[12] + x * e[0] + z * e[8], e[14] + x * e[2] + z * e[10]) - e[13],
          -0.35,
          0.35
        ) / scale
      plant[i] += (d - plant[i]) * Math.min(1, dt * 14)
      low = Math.min(low, plant[i])
    }
    plant[2] += (low - plant[2]) * Math.min(1, dt * 12)
    if (Math.abs(plant[0]) + Math.abs(plant[1]) < 0.006) return
    rig.hips[1] += plant[2]
    const { pos } = rig
    for (let b = 0; b < NB; b++) pos[b * 3 + 1] += plant[2]
    for (let i = 0; i < 2; i++) {
      const top = i ? BONE.R_Thigh : BONE.L_Thigh
      const f = (top + 2) * 3
      const o = (top + 2) * 4
      const q = FOOT
      for (let k = 0; k < 4; k++) q[k] = rig.rot[o + k]
      rig.reach(top, pos[f], pos[f + 1] + plant[i] - plant[2], pos[f + 2], i ? -0.12 : 0.12, 0, 1)
      for (let k = 0; k < 4; k++) rig.rot[o + k] = q[k]
      rig.relocal(top + 2)
      rig.fk(top + 2, top + 4)
    }
  }

  /** Gets up: from the lying pose to a crouch, then to standing. */
  private rise(dt: number) {
    if (!this.fallen) return
    this.rising = Math.max(0, this.rising - dt / 1.5)
    const { rig } = this
    const t = 1 - this.rising
    const crouch = this.host.clips.list.crouch
    const up = ease(clamp((t - 0.5) / 0.5, 0, 1))
    if (up < 1) this.host.clips.sample(crouch, 0, rig.local, rig.hips, 1 - up, false, this.hipScale)
    const lie = 1 - ease(clamp(t / 0.55, 0, 1))
    if (lie > 0) {
      for (let b = 0; b < NB; b++) {
        const o = b * 4
        let d = 0
        for (let k = 0; k < 4; k++) d += rig.local[o + k] * this.fallen[o + k]
        const g = d < 0 ? -lie : lie
        let n = 0
        for (let k = 0; k < 4; k++) {
          rig.local[o + k] = rig.local[o + k] * (1 - lie) + this.fallen[o + k] * g
          n += rig.local[o + k] ** 2
        }
        n = 1 / Math.sqrt(n)
        for (let k = 0; k < 4; k++) rig.local[o + k] *= n
      }
      for (let k = 0; k < 3; k++) rig.hips[k] += (this.fallenHips[k] - rig.hips[k]) * lie
    }
    if (this.rising === 0) this.fallen = null
  }

  private syncDoll(d: Ragdoll) {
    this.root.updateWorldMatrix(true, false)
    d.write(this.rig, this.root.matrixWorld, this.scale)
  }

  /** Turns the posed skeleton into the matrices the shader reads. */
  private write(dt = 0) {
    const { rig, scale } = this
    const { pos, rot, rest } = rig
    const m = this.bones.boneMatrices as Float32Array
    const k = scale / STEPS
    for (let b = 0; b < NB; b++) {
      const o = b * 4
      const r = rest.rot
      const ax = rot[o]
      const ay = rot[o + 1]
      const az = rot[o + 2]
      const aw = rot[o + 3]
      const bx = -r[o]
      const by = -r[o + 1]
      const bz = -r[o + 2]
      const bw = r[o + 3]
      const x = aw * bx + ax * bw + ay * bz - az * by
      const y = aw * by - ax * bz + ay * bw + az * bx
      const z = aw * bz + ax * by - ay * bx + az * bw
      const w = aw * bw - ax * bx - ay * by - az * bz
      const p = b * 3
      put(
        m,
        b,
        x,
        y,
        z,
        w,
        rest.pos[p],
        rest.pos[p + 1],
        rest.pos[p + 2],
        pos[p],
        pos[p + 1],
        pos[p + 2],
        scale,
        k
      )
    }
    if (this.asset.info.skirt) this.hang(dt, k)
    if (this.bones.boneTexture) this.bones.boneTexture.needsUpdate = true
    for (const [n, o] of this.anchors) this.placeAnchor(n, o)
    // Lying bodies leave the default bounds.
    const s = this.mesh.boundingSphere
    if (s) {
      s.center.set(pos[0] * scale, pos[1] * scale, pos[2] * scale)
      s.radius = 1.3
    }
  }

  /**
   * Hangs skirts and robes. Each of the six panels opens far enough to clear both legs, trails behind movement,
   * and swings back on a spring. A second joint lets it fall from the knee.
   */
  private hang(dt: number, k: number) {
    const { rig, scale, sway } = this
    const { pos, rot, rest } = rig
    const m = this.bones.boneMatrices as Float32Array
    // Hips turn relative to their rest pose.
    qmul(Q, 0, rot, 0, NEG(rest.rot, 0), 0)
    // A body lying down has no use for gravity, so its panels follow the legs in the hips' own frame.
    const lying = 1 - 2 * (Q[0] * Q[0] + Q[2] * Q[2]) < 0.6
    const yaw = lying ? 0 : 2 * Math.atan2(Q[1], Q[3])
    const e = this.root.matrixWorld.elements
    if (dt > 0) {
      const vx = clamp((e[12] - this.lastAt.x) / dt, -7, 7)
      const vz = clamp((e[14] - this.lastAt.z) / dt, -7, 7)
      this.lastAt.set(e[12], 0, e[14])
      const f = Math.min(1, dt * 6)
      this.drift[0] += (vx * e[0] + vz * e[2] - this.drift[0]) * f
      this.drift[1] += (vx * e[8] + vz * e[10] - this.drift[1]) * f
    }
    const hx = pos[0]
    const hy = pos[1] + 0.03
    const hz = pos[2]
    const rx = rest.pos[0]
    const ry = rest.pos[1] + 0.03
    const rz = rest.pos[2]
    const kneeY = rest.pos[BONE.L_Calf * 3 + 1]
    const h = Math.min(dt, 0.05)
    for (let l = 0; l < 4; l++) {
      const b = (l & 1 ? BONE.R_Calf : BONE.L_Calf) + (l >> 1)
      const o = l * 3
      LEGS[o] = pos[b * 3] - hx
      LEGS[o + 1] = pos[b * 3 + 1] - hy
      LEGS[o + 2] = pos[b * 3 + 2] - hz
      if (lying) qrot(LEGS, o, NEG(Q, 0), 0, LEGS, o)
    }
    for (let i = 0; i < PANELS; i++) {
      const a = panelAngle(i) + yaw
      const dx = Math.sin(a)
      const dz = Math.cos(a)
      let upper = 0
      let lower = 0
      for (let l = 0; l < 2; l++) {
        const kn = l * 3
        const an = l * 3 + 6
        const rk = (l ? BONE.R_Calf : BONE.L_Calf) * 3
        const out = LEGS[kn] * dx + LEGS[kn + 2] * dz
        const down = Math.max(0.02, -LEGS[kn + 1])
        const r =
          (rest.pos[rk] - rx) * Math.sin(a - yaw) + (rest.pos[rk + 2] - rz) * Math.cos(a - yaw)
        upper = Math.max(
          upper,
          Math.atan2(out + 0.035, down) - Math.atan2(Math.max(0, r) + 0.035, ry - kneeY)
        )
        const swing = Math.atan2(
          (LEGS[an] - LEGS[kn]) * dx + (LEGS[an + 2] - LEGS[kn + 2]) * dz,
          Math.max(0.05, LEGS[kn + 1] - LEGS[an + 1])
        )
        // A calf only pushes cloth that its knee already touches.
        lower = Math.max(lower, swing * clamp(out / 0.12 + 0.6, 0, 1))
      }
      const trail = lying ? 0 : -(this.drift[0] * dx + this.drift[1] * dz) * 0.045
      upper = clamp(upper, 0, 1.75) + Math.max(0, trail) * 0.6
      lower = clamp(lower + trail, 0, 1.3)
      const s = i * 4
      if (h > 0) {
        // Cloth is pushed at once but falls back slowly.
        sway[s + 1] +=
          ((upper - sway[s]) * (upper > sway[s] ? 420 : 110) -
            sway[s + 1] * (upper > sway[s] ? 34 : 13)) *
          h
        sway[s] += sway[s + 1] * h
        sway[s + 3] +=
          ((lower - sway[s + 2]) * (lower > sway[s + 2] ? 380 : 90) -
            sway[s + 3] * (lower > sway[s + 2] ? 32 : 11)) *
          h
        sway[s + 2] += sway[s + 3] * h
        if (!(Math.abs(sway[s]) < 3 && Math.abs(sway[s + 2]) < 3)) sway.fill(0)
      }
      const open = Math.max(sway[s], upper * 0.8)
      // Rotation about the horizontal axis square to the panel. Positive swings it outwards.
      qaxis(Q2, -dz, 0, dx, open)
      if (lying) qmul(Q2, 0, Q, 0, Q2, 0)
      else qmul(Q2, 0, Q2, 0, Q, 0)
      put(m, NB + i, Q2[0], Q2[1], Q2[2], Q2[3], rx, ry, rz, hx, hy, hz, scale, k)
      // Knee joint of the panel.
      V[0] = Math.sin(a - yaw) * 0.14
      V[1] = kneeY - ry
      V[2] = Math.cos(a - yaw) * 0.14
      const jx = rx + V[0]
      const jy = ry + V[1]
      const jz = rz + V[2]
      qrot(V, 0, Q2, 0, V, 0)
      const kx = hx + V[0]
      const ky = hy + V[1]
      const kz = hz + V[2]
      qaxis(Q2, -dz, 0, dx, Math.max(-0.1, sway[s + 2]))
      if (lying) qmul(Q2, 0, Q, 0, Q2, 0)
      else qmul(Q2, 0, Q2, 0, Q, 0)
      put(m, NB + PANELS + i, Q2[0], Q2[1], Q2[2], Q2[3], jx, jy, jz, kx, ky, kz, scale, k)
    }
  }

  private placeAnchor(name: BoneName, o: THREE.Object3D) {
    const b = ANCHORS[name]
    const { rig, scale } = this
    const { pos, rot, rest } = rig
    let x = pos[b * 3]
    let y = pos[b * 3 + 1]
    let z = pos[b * 3 + 2]
    if (name === 'handR' || name === 'handL') {
      const s = name === 'handR' ? 'R' : 'L'
      const m = BONE[`${s}_Finger2`] * 3
      const i = BONE[`${s}_Finger1`] * 3
      const l = BONE[`${s}_Finger4`] * 3
      AX.set(pos[m] - x, pos[m + 1] - y, pos[m + 2] - z)
      x += AX.x * 0.82
      y += AX.y * 0.82
      z += AX.z * 0.82
      AX.normalize()
      AY.set(pos[i] - pos[l], pos[i + 1] - pos[l + 1], pos[i + 2] - pos[l + 2])
      AZ.crossVectors(AY, AX).normalize()
      AY.crossVectors(AX, AZ)
      // The palm faces the wearer's middle, so move the grip off the back of the hand.
      const g = s === 'R' ? 0.03 : -0.03
      x += AZ.x * g
      y += AZ.y * g
      z += AZ.z * g
      o.matrix.makeBasis(AZ, AY, AX)
    } else {
      qmul(Q, 0, rot, b * 4, NEG(rest.rot, b * 4), 0)
      o.matrix.makeRotationFromQuaternion(TQ.set(Q[0], Q[1], Q[2], Q[3]))
    }
    o.matrix.setPosition(x * scale, y * scale, z * scale)
    o.matrixWorldNeedsUpdate = true
  }
}

const SIDES = ['L', 'R'] as const
const PALM = [0, -1, 0]
const FOOT = [0, 0, 0, 1]
/** Both knees, then both ankles, relative to the hips. */
const LEGS = new Float32Array(12)
const AX = new THREE.Vector3()
const AY = new THREE.Vector3()
const AZ = new THREE.Vector3()
const EMPTY = new THREE.BufferGeometry()
const HIDDEN = new THREE.MeshBasicMaterial()
const N = [0, 0, 0, 1]
/** Conjugate of a stored quaternion, in a shared scratch array. */
function NEG(a: Float32Array | number[], i: number) {
  N[0] = -a[i]
  N[1] = -a[i + 1]
  N[2] = -a[i + 2]
  N[3] = a[i + 3]
  return N
}

/** Writes a column-major matrix that turns about a rest point and moves it to a posed point. */
function put(
  m: Float32Array,
  slot: number,
  x: number,
  y: number,
  z: number,
  w: number,
  rx: number,
  ry: number,
  rz: number,
  px: number,
  py: number,
  pz: number,
  s: number,
  k: number
) {
  const a = 1 - 2 * (y * y + z * z)
  const b = 2 * (x * y - w * z)
  const c = 2 * (x * z + w * y)
  const d = 2 * (x * y + w * z)
  const e = 1 - 2 * (x * x + z * z)
  const f = 2 * (y * z - w * x)
  const g = 2 * (x * z - w * y)
  const h = 2 * (y * z + w * x)
  const i = 1 - 2 * (x * x + y * y)
  const o = slot * 16
  m[o] = a * k
  m[o + 1] = d * k
  m[o + 2] = g * k
  m[o + 4] = b * k
  m[o + 5] = e * k
  m[o + 6] = h * k
  m[o + 8] = c * k
  m[o + 9] = f * k
  m[o + 10] = i * k
  m[o + 12] = (px - a * rx - b * ry - c * rz) * s
  m[o + 13] = (py - d * rx - e * ry - f * rz) * s
  m[o + 14] = (pz - g * rx - h * ry - i * rz) * s
  m[o + 15] = 1
}
