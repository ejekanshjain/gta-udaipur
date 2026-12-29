import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { LAYER } from '../render/shadows'
import { ACTIONS, type Action, type Anchor, clipFor, type Held } from './actions'
import { carry, type Gait, grasp, gripOf, type Hold, PALM_AT } from './arms'
import type { Clip, Clips } from './clips'
import { Footwork } from './footwork'
import type { Manner } from './gaits'
import { Cuts, Gear, type GearSet } from './gear'
import type { Look, LookId } from './look'
import type { Mounted } from './mounted'
import { makeProp, type Prop } from './props'
import { type Blow, Ragdoll } from './ragdoll'
import { qaxis, qbetween, qmul, qrot, type Rest, Rig } from './rig'
import { mix, Rise } from './rise'
import { type Seat, SIDE_SADDLE, seatPose } from './seats'
import { BONE, FACE, FACE_AT, NB, PANELS, panelAngle, SLOTS } from './skeleton'
import { Stagger, type Zone } from './stagger'
import { STEPS } from './strands'

/** What a person needs from the crowd that owns them. */
export interface Host {
  clips: Clips
  look(id: LookId): Look
  rest(sex: Look['info']['sex']): Rest
  ground?: (x: number, z: number) => number
  remove(p: Person): void
  ragdolls: Ragdoll[]
  /** Head size for everyone. 1 is normal. */
  headSize: number
}

/** Actions that keep the hips low. */
const LOW = new Set<Action>(['sit', 'squat', 'sitKnees', 'sitGround', 'lounge', 'hammer', 'fix'])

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

type BoneName = Anchor
/** Props hide beyond this many metres. */
const PROP_FAR = 70
const ANCHORS: Record<BoneName, number> = {
  head: BONE.Head,
  handR: BONE.R_Hand,
  handL: BONE.L_Hand,
  spine: BONE.Spine2,
  hips: BONE.Pelvis
}

export type Mood = 'neutral' | 'happy' | 'angry' | 'worried'

/** Ways the face can move. The jaw is in radians, lids are shares of a full blink, and the rest are millimetres. */
const FACES = [
  'jaw',
  'wide',
  'smile',
  'upper',
  'lower',
  'browIn',
  'browOut',
  'pinch',
  'cheek',
  'lid',
  'squint'
] as const
type Mien = Record<(typeof FACES)[number], number>
const mien = (m: Partial<Mien> = {}) => Float32Array.from(FACES, k => m[k] ?? 0)
const [JAW, WIDE, SMILE, UPPER_LIP, LOWER_LIP, BROW_IN, BROW_OUT, PINCH, CHEEK, LID, SQUINT] =
  FACES.keys()

/** How far each mood bends the chest and the neck forward, in radians. */
const BEARING: Record<Mood, [chest: number, neck: number]> = {
  neutral: [0, 0],
  happy: [-0.05, 0.02],
  angry: [0.09, -0.1],
  worried: [0.12, 0.1]
}
const MOODS: Record<Mood, Float32Array> = {
  neutral: mien({ lid: 0.08 }),
  happy: mien({
    wide: 3.8,
    smile: 4.4,
    upper: 0.7,
    cheek: 3.2,
    browOut: 1.3,
    browIn: 0.7,
    lid: 0.16,
    squint: 0.55
  }),
  angry: mien({
    wide: -0.6,
    smile: -2.2,
    upper: 0.8,
    browIn: -4.6,
    browOut: 1,
    pinch: 2.2,
    lid: 0.26,
    squint: 0.5,
    cheek: 0.8
  }),
  worried: mien({
    wide: -0.8,
    smile: -2,
    lower: 0.5,
    browIn: 3.4,
    browOut: -1.4,
    pinch: 1.5,
    lid: 0.04,
    squint: 0.12
  })
}

/** A face in pain, and the slack one of someone who died. */
const HURT = mien({
  jaw: 0.07,
  wide: 1.4,
  upper: 1.2,
  lower: 0.8,
  browIn: -2.4,
  browOut: -0.6,
  pinch: 1.6,
  cheek: 1.6,
  lid: 0.42,
  squint: 0.6
})
const LIFELESS = mien({ jaw: 0.06, lid: 0.72 })

/**
 * Mouth shapes of speech: open, spread, rounded, closed, and teeth on the lip. They are sized for a calm voice, which
 * barely parts the teeth. A shout scales them up.
 */
const VISEMES = [
  mien({ jaw: 0.082, wide: 0.3, upper: 0.7, lower: 0.85 }),
  mien({ jaw: 0.048, wide: 1.7, upper: 0.7, lower: 0.7 }),
  mien({ jaw: 0.064, wide: -2.1, upper: 0.3, lower: 0.6 }),
  mien({ jaw: 0.034, wide: -2.7, upper: 0.65, lower: 0.3 }),
  mien({ jaw: -0.01, wide: -0.2, upper: -0.7, lower: -0.7 }),
  mien({ jaw: 0.016, wide: 0.45, upper: 0.5, lower: -0.8 })
]
/** The closed mouth between phrases. */
const SHUT = 4
const face = (n: string) => FACE_AT + FACE.indexOf(n)
const LIPS = { up: face('UpperLip'), low: face('LowerLip') }
/** Paired face slots, left first. */
const PAIRS = [
  [face('L_Corner'), face('R_Corner')],
  [face('L_BrowIn'), face('R_BrowIn')],
  [face('L_BrowOut'), face('R_BrowOut')],
  [face('L_Cheek'), face('R_Cheek')]
]

/** Closer than this, heads get rounder and hair gets soft edges. */
export const LOD_CLOSE = 5.5
/** Moves in the air, in water, or on a wall, where the feet do not look for the ground. */
const AIRBORNE = new Set<Action>(
  'fall climb vault ladder swim tread dive dodge roll'.split(' ') as Action[]
)
/** How far a planted foot may stay behind or ahead of its clip, in metres. */
const REACH = 0.16
/** A stop clip covers HALT_REACH metres evenly over its first HALT_BRAKE frames. Keep both equal to tools/clips/hero.mjs. */
const HALT_REACH = 0.75
const HALT_BRAKE = 24
/** How fast a jump leaves the ground, in m/s. Keep it equal to LEAP in src/game/leap.ts. */
const LEAP = 4.9
/** Where in the step cycle a runner's foot leaves the ground, and the share of the cycle from there until the next foot bears weight. */
const TOE_OFF = 0.33
const STRIDE_OUT = 0.26
/** How long the push into a first step lasts, in seconds. */
const SET_OFF = 0.3
/** How hard the hero brakes from a run, in m/s2. Keep it equal to PULL_UP in src/game/player.ts. */
const PULL_UP = 18
/** Metres two steps cover in a crouch, and how much wider than in the clip the legs swing. */
const CREEP = 1.2
const SWING = 1.1
const LOD_NEAR = 9
const LOD_FAR = 24
/** Closer than this, a shadow uses the middle detail level. Its map is too coarse to show more. */
const SHADE_NEAR = 9

const Q = [0, 0, 0, 1]
const Q2 = [0, 0, 0, 1]
const V = [0, 0, 0]
const P = new THREE.Vector3()
const TQ = new THREE.Quaternion()
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const ease = (t: number) => t * t * (3 - 2 * t)
/** Rises from 0 at a to 1 at b and falls back to 0 at c. */
const bump = (x: number, a: number, b: number, c: number) =>
  x < b ? ease(clamp((x - a) / (b - a), 0, 1)) : 1 - ease(clamp((x - b) / (c - b), 0, 1))

/** A skeleton whose matrices are written directly instead of being read from Object3D bones. */
class DirectSkeleton extends THREE.Skeleton {
  constructor() {
    super([], [])
    const rows = Math.ceil(SLOTS / 4)
    this.boneMatrices = new Float32Array(rows * 64)
    this.boneTexture = new THREE.DataTexture(
      this.boneMatrices,
      16,
      rows,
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
  /** Casts the shadow with a simpler shape. No camera draws it. */
  private readonly shade: THREE.SkinnedMesh
  /** Soft-edged hair, drawn only up close. */
  private readonly hair: THREE.SkinnedMesh
  /** Turban, glasses, and jewellery in one mesh, or null for people who wear none. */
  private extras: THREE.SkinnedMesh | null = null
  private extrasFor = 0
  /** A haircut that replaces the one the look came with. */
  private cut: THREE.BufferGeometry | null = null
  private cutFor = ''
  readonly seed: number
  /** Body scale. Heights vary by about 4 percent. */
  scale: number
  private lookId: LookId
  private asset!: Look
  private rig!: Rig
  private hipScale = 1
  private readonly bones = new DirectSkeleton()
  private readonly tracks: Track[] = []
  private readonly anchors = new Map<BoneName, THREE.Object3D>()

  private speed = 0
  private wanted = 0
  /** Angle between where the body faces and where it travels, for side steps while aiming. */
  private side = 0
  private sidling = 0
  /** Place, velocity, and acceleration of the root over the ground, then its heading, turn rate, and whether they are known. */
  private readonly motion = [0, 0, 0, 0, 0, 0, 0, 0, 0]
  /** How far the body leans to the left and forward, in radians. */
  private readonly tilt = [0, 0]
  /** Shortness of breath after a run, from 0 to 1. */
  private exert = 0
  private crouching = 0
  private limping = 0
  /** A second idle that fades in now and then: its clip, weight, and the time of the next change. */
  private fidget: Clip | null = null
  private fidgeting = 0
  private fidgetAt = 0
  private phase = Math.random()
  private idleTime: number
  private life: number
  private blinkAt: number

  private mood: Mood = 'neutral'
  /** How the face is held now, and the mouth shape that speech asks for. */
  private readonly mien = mien()
  private viseme = VISEMES[SHUT]
  private syllable = 0
  private phrase = 0
  /** Head nod on stressed words, as an angle and its speed. */
  private readonly nod = [0, 0]
  private readonly bearing = [0, 0]
  private stress = 0
  /** Where the eyes look from the head: yaw, pitch, then the next glance and its time. */
  private readonly eyes = [0, 0, 0, 0, 0]

  private target: THREE.Vector3 | null = null
  private readonly targetAt = new THREE.Vector3()
  private gaze = 0
  private readonly gazeDir = [0, 0, 1]
  /** From the right shoulder to the target, in root space. */
  private readonly aimLine = [0, 0, 1]
  /** From the eyes to the target, in root space. */
  private readonly eyeline = [0, 0, 1]
  private aiming = 0

  private seat: Seat | null = null
  private seatMix = 0
  /** Seconds it takes to sit down or stand up. */
  seatTime = 0.22
  private seatFrom: Seat | null = null
  private hands: { l: THREE.Vector3; r: THREE.Vector3 } | null = null
  private held: [THREE.Object3D | null, THREE.Object3D | null] = [null, null]
  private grips: (Hold | null)[] = [null, null]
  /** Recoil in metres and its speed. */
  private readonly kick = [0, 0]
  /** How far the knees give after a small landing, in metres, and its speed. */
  private readonly dip = [0, 0]
  /** Whether the body is off the ground, since when, and whether a jump began it. */
  private aloft = false
  private airTime = 0
  private leapt = false
  /** How fast it rises in m/s, and the seconds until the feet touch again. */
  private lift = 0
  private left = 0
  /** How far the flight has come, from 0 at the push off to 1 at the touch, and the weight of the pose in the air. */
  private arc = 0
  private flying = 0
  /** How much of a running leap the flight is, from 0 for a jump from standing, and the step phase of the leading leg. */
  private bound = 0
  private lead = 0
  /** Seconds since a jump from standing touched down, or -1, and the weight of its landing. */
  private touching = -1
  private touch = 0
  private touchMix = 0
  /** The pose before a jump, which fades out over the first tenth of a second. */
  private readonly before = { local: new Float32Array(NB * 4), hips: [0, 0, 0], mix: 0 }
  /** Flinch angles forward and sideways, then their speeds. */
  private readonly flinch = [0, 0, 0, 0]

  /** Set while on an animal's back. It poses the whole body. */
  private mount: Mounted | null = null
  private doll: Ragdoll | null = null
  private readonly rise = new Rise()
  private readonly reeling = new Stagger()
  /** The pose when the last blow landed, so a second blow does not snap the body upright first. */
  private readonly struck = { local: new Float32Array(NB * 4), hips: [0, 0, 0] }
  private readonly footwork = new Footwork()
  /** How far the body has settled into its fighting stance. */
  private guarding = 0
  /** Heading when the last blow landed. The body turns from it slowly, even if the game turns the root at once. */
  private struckYaw = 0
  /** Pain in the face, from 0 to 1. */
  private pain = 0

  /** Skirt panel angles, speeds, and knee angles. */
  private readonly sway = new Float32Array(PANELS * 4)
  private readonly lastAt = new THREE.Vector3()
  private readonly drift = [0, 0]
  /** Speed of the root over the ground and where it was, for footwork. */
  private readonly pacing = [0, 0, 0, 0]
  private readonly plant = [0, 0, 0]
  /** For each foot: whether it bears weight, where it landed, its offset from the clip, and its tilt on a slope. */
  private readonly steps = [
    { down: false, x: 0, z: 0, dx: 0, dz: 0, tilt: 0 },
    { down: false, x: 0, z: 0, dx: 0, dz: 0, tilt: 0 }
  ]

  /** Time waiting to be animated, and the frame slot for far people. */
  owed = 0
  /** The camera stands inside this person, so they are not drawn. */
  inLens = false
  distance = 0
  /** Whether the finest model shows. */
  close = false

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
    this.hair = new THREE.SkinnedMesh(EMPTY, HIDDEN)
    this.hair.bindMode = THREE.DetachedBindMode
    this.hair.bind(this.bones, new THREE.Matrix4())
    this.hair.visible = false
    this.hair.receiveShadow = true
    this.hair.boundingSphere = this.mesh.boundingSphere
    this.shade = new THREE.SkinnedMesh(EMPTY, HIDDEN)
    this.shade.bindMode = THREE.DetachedBindMode
    this.shade.bind(this.bones, new THREE.Matrix4())
    this.shade.boundingSphere = this.mesh.boundingSphere
    this.shade.layers.set(LAYER.shade)
    this.shade.castShadow = true
    this.shade.visible = false
    this.root.add(this.mesh, this.hair, this.shade)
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

  /** Changes into a look in one of its colour choices. */
  dress(id: LookId, variant = 0) {
    this.lookId = id
    const n = this.host.look(id).variants
    this.wear(id, (Math.min(variant, n - 1) + 0.5) / n, 0.5, 0.5)
  }

  /** Puts on turbans, glasses, and jewellery from one hero's collection. Null takes everything off. */
  accessorise(from: LookId, set: GearSet | null) {
    const turn = ++this.extrasFor
    const { lid } = this.asset
    if (!set?.pieces.length) {
      if (this.extras) this.extras.visible = false
      lid.value.set(0, 0, 0, 0)
      return
    }
    Gear.load(from)
      .then(gear => {
        // They may have changed again while the pieces loaded.
        if (turn !== this.extrasFor) return
        if (!this.extras) {
          this.extras = new THREE.SkinnedMesh(EMPTY, gear.material)
          this.extras.bindMode = THREE.DetachedBindMode
          this.extras.bind(this.bones, new THREE.Matrix4())
          this.extras.boundingSphere = this.mesh.boundingSphere
          this.extras.receiveShadow = true
          this.root.add(this.extras)
        } else if (this.extras.geometry !== EMPTY) this.extras.geometry.dispose()
        this.extras.geometry = gear.assemble(set)
        this.extras.material = gear.material
        this.extras.visible = true
        if (set.covered) lid.value.copy(gear.lid)
        else lid.value.set(0, 0, 0, 0)
      })
      .catch(e => console.error(e))
  }

  /** Changes the haircut, beard, and hair colour. from names the file of cuts, or null goes back to the look's own hair. */
  trim(from: string | null, scalp = '', face = '', dye = '') {
    const key = `${from}|${scalp}|${face}|${dye}`
    if (key === this.cutFor) return
    this.cutFor = key
    const put = (g: THREE.BufferGeometry | null) => {
      this.cut = g
      if (this.asset.hair) this.hair.geometry = g ?? this.asset.hair
    }
    if (!from) put(null)
    else
      Cuts.load(from)
        .then(c => {
          if (this.cutFor === key) put(c.style(scalp, face, dye))
        })
        .catch(e => console.error(e))
  }

  /** How rich the henna on the hands is, from 0 for none to 3 for a bride. */
  set mehndi(level: number) {
    this.asset.mehndi.value = level
  }

  /** Total height in metres, headwear included. */
  get height() {
    return this.asset.height * this.scale
  }

  /** Height of the eyes above the feet, for cameras and for looking at someone. Hats and turbans do not count. */
  get eyeHeight() {
    return (this.asset.eyes[0]?.[1] ?? 1.65) * this.scale
  }

  /** What the clothes say about them: sex, age, and whether they are a child. */
  get info() {
    return this.asset.info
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
    this.mesh.visible = this.hair.visible = this.shade.visible = false
    look
      .load()
      .then(() => {
        if (this.asset !== look) return
        this.mesh.geometry = look.lods[0]
        this.mesh.material = look.material(Math.floor(variant * look.variants), tone)
        this.mesh.visible = true
        if (look.hair && look.hairMaterial) {
          this.hair.geometry = this.cut ?? look.hair
          this.hair.material = look.hairMaterial
        }
        this.owed = Math.max(this.owed, 1e-3)
      })
      .catch(e => console.error(e))
    // The short among the old are the most bent.
    this.aged = look.info.elder ? 0.12 + (1 - tall) * 0.16 : 0
    return (look.info.size ?? 1) * (look.info.variants ? 0.95 + tall * 0.1 : 1)
  }

  /** Set while the person means to stand still, so a recorded stop plays over the slowing legs. */
  pullUp = false
  /** The recorded stop that plays now, its frame, and its weight. */
  private halt: Clip | null = null
  private haltAt = 0
  private haltMix = 0
  private haltIn = 12
  /** Seconds since the first step from standing. */
  private setOff = 1

  /**
   * Sets the speed over the ground in m/s. Negative walks backwards. side is the angle from the way the body faces to
   * the way it travels, so the legs can step sideways while the chest keeps its aim.
   */
  locomote(speed: number, side = 0) {
    this.wanted = speed
    this.side = side
  }

  /**
   * Tells the body that it is off the ground: how fast it rises in m/s, and the seconds until the feet touch again.
   * leapt says that a jump began it, so the legs push off first. Call it every frame in the air, then land().
   * The pose follows the flight, so a long or a short one looks right, up a slope or down.
   */
  fly(rise: number, left: number, leapt = false) {
    if (!this.aloft) {
      this.aloft = true
      this.airTime = 0
      this.leapt = leapt
      this.arc = leapt ? 0 : 0.5
      this.flying = leapt ? 1 : 0
      this.bound = ease(clamp((Math.abs(this.speed) - 1.4) / 1.8, 0, 1))
      // The leg that swings forward now leads through the air and lands first.
      this.lead = (this.phase - TOE_OFF + 1.25) % 1 < 0.5 ? 0 : 0.5
      this.touching = -1
      this.before.local.set(this.rig.local)
      for (let k = 0; k < 3; k++) this.before.hips[k] = this.rig.hips[k]
      this.before.mix = leapt ? 1 : 0
    }
    this.lift = rise
    this.left = left
  }

  /** Puts the feet back on the ground. The knees give by how fast the body came down. */
  land() {
    if (!this.aloft) return
    this.aloft = false
    const hard = clamp(-this.lift / LEAP, 0, 1.5)
    // From standing the recorded landing plays. A runner runs on, and only the knees give.
    this.touch = this.flying * (1 - this.bound) * Math.min(1, hard)
    this.touching = this.touch > 0.05 ? 0 : -1
    this.dip[1] += hard * this.flying * (2 + 1.2 * (1 - this.bound)) * (1 - this.touch)
  }

  /**
   * Pulls a hand or a foot to a point in the world, on top of whatever else plays. Feet take the point under the sole.
   * Pass null to let go. The pull eases in and out, and grip closes the fingers from 0 to 1.
   */
  reachFor(limb: Limb, at: THREE.Vector3 | null, grip = 0) {
    const g = this.goals[LIMBS.indexOf(limb)]
    g.want = at ? 1 : 0
    if (!at) return
    g.at.copy(at)
    g.grip = grip
  }
  private readonly goals = LIMBS.map(() => ({ at: new THREE.Vector3(), w: 0, want: 0, grip: 0 }))
  private reaching = false

  /** The walk of someone in the crowd. Without one, the clothes decide. */
  gait: Manner | null = null
  /** Stands in the second of two ways, so neighbours do not share a pose. */
  easy = false

  /** Bends the trunk forward, in radians, to duck under a roof or into a car. */
  stoop = 0
  /** The stoop of age, which stays. */
  private aged = 0

  /**
   * Tells a driver or rider what the vehicle does: how far the wheel or handlebar is turned, in radians, and the speed
   * in m/s, negative in reverse. The hands turn with the wheel, a hand changes gear, the head looks back in reverse,
   * and a rider puts a foot down at a stop.
   */
  steering(turn: number, speed: number) {
    const gear = GEARS.findIndex(g => Math.abs(speed) < g)
    if (gear !== this.gear && this.gear >= 0 && this.seat === 'car') this.gearing = 0.6
    this.gear = gear
    this.wheel = turn
    this.pace = speed
  }
  private wheel = 0
  private pace = 0
  private gear = -1
  /** Seconds left of a gear change, the turn of the trunk in reverse, and how far a rider's foot is down. */
  private gearing = 0
  private backing = 0
  private footDown = 0

  /** Seconds of speech left for the mouth, or null to let the action decide. 0 keeps a listener's mouth shut. */
  speech: number | null = null
  /** Props on the body. Those with an action leave when it ends. */
  private readonly shown: { action: Action | null; on: Anchor; mesh: THREE.Mesh }[] = []
  /**
   * Loudness of a recorded voice from 0 to 1. Set it every frame while the line plays and the lips follow it. Null
   * leaves the mouth to actions that speak.
   */
  voice: number | null = null
  /** How bright the voice sounds, from 0 for a dark vowel to 1 for a hiss. */
  tone = 0
  private heard = 0

  /** Keeps low, with bent knees. */
  crouch = false
  /** How badly a leg hurts, from 0 to 1. The walk favours it. */
  limp = 0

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
    if (a === 'shoot') this.kick[1] += 1.1 * this.recoils
    if (a === 'hit') {
      // The blow whips the head and chest first, then the clip takes over.
      this.flinch[2] -= 5 + Math.random() * 2
      this.flinch[3] += (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 3)
      this.blinkAt = 0
    }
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
    this.shed(a)
    for (const h of info.props ?? []) this.show(a, h)
  }

  /** Hangs a prop on a bone until carry(null) takes it off again. Actions bring their own props. */
  carry(prop: Prop | null, on: Anchor = 'handL') {
    for (let i = this.shown.length - 1; i >= 0; i--) {
      const s = this.shown[i]
      if (s.action || s.on !== on) continue
      s.mesh.removeFromParent()
      this.shown.splice(i, 1)
    }
    if (prop) this.show(null, [prop, on])
  }

  private show(action: Action | null, [prop, on, at, turn]: Held) {
    const mesh = makeProp(prop)
    if (at) mesh.position.set(...at)
    if (turn) mesh.rotation.set(...turn)
    // Props are modelled for a right hand.
    if (on === 'handL') mesh.scale.x = -1
    mesh.visible = this.distance < PROP_FAR
    this.bone(on).add(mesh)
    this.shown.push({ action, on, mesh })
  }

  /** Drops the props of actions that ended, or of one action that starts again. */
  private shed(again?: Action) {
    for (let i = this.shown.length - 1; i >= 0; i--) {
      const s = this.shown[i]
      if (!s.action) continue
      if (s.action !== again && this.tracks.some(t => t.action === s.action)) continue
      s.mesh.removeFromParent()
      this.shown.splice(i, 1)
    }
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

  /** The looping action that goes on now, so that it can be taken up again after an interruption. */
  get habit() {
    return this.tracks.find(t => t.loop && !t.leaving) ?? null
  }

  /** Whether they sit, squat, or lounge, so a gesture moves only the arms and the head. */
  get down() {
    return this.tracks.some(t => !t.leaving && !t.upper && LOW.has(t.action))
  }

  /** Sets the expression. It eases in, and speech plays on top of it. */
  feel(mood: Mood) {
    this.mood = mood
  }

  /** How hard the held gun kicks. 1 is a pistol. */
  recoils = 1
  /** Makes the whole person bigger or smaller. 1 is their own size. */
  grow(k: number) {
    this.scale = (this.scale / this.grown) * k
    this.grown = k
  }
  private grown = 1

  /** Reaches for two world points with both hands, as when holding someone by the collar. Null lets go. */
  grasp(l: THREE.Vector3 | null, r: THREE.Vector3 | null) {
    this.grasping = !!l && !!r
    if (l) this.graspAt[0].copy(l)
    if (r) this.graspAt[1].copy(r)
  }
  private grasping = false
  private clutch = 0
  private readonly graspAt = [new THREE.Vector3(), new THREE.Vector3()] as const

  private sunk = 0

  /** Fists up and knees bent, ready to fight. Works while standing and at walking speed in any direction. */
  guard = false

  /**
   * Reels from a blow that travels along dir in the world, without falling. power is 0 to 1. Move the root back by about
   * 0.25 to 0.8 m meanwhile, and the feet step along. Returns its length in seconds.
   */
  stagger(
    dir: THREE.Vector3,
    power: number,
    zone: Zone = power > 0.85 || Math.random() < 0.3 ? 'gut' : 'head'
  ) {
    if (this.doll || this.isChild || this.seat) return 0
    this.stop(undefined, 0.09)
    this.struck.local.set(this.rig.local)
    for (let k = 0; k < 3; k++) this.struck.hips[k] = this.rig.hips[k]
    this.flinch.fill(0)
    this.blinkAt = 0
    this.pain = 0.5 + 0.5 * power
    const l = Math.hypot(dir.x, dir.z) || 1
    this.root.updateWorldMatrix(true, false)
    const e = this.root.matrixWorld.elements
    this.struckYaw = Math.atan2(e[8], e[10])
    const [x, z] = [dir.x / l, dir.z / l]
    // The foot on the far side catches a push from the side. From the front or back, the near foot crosses behind.
    const [a, b] = this.footwork.feet
    const ahead = (a.x - b.x) * x + (a.z - b.z) * z
    const across = Math.abs(x * e[0] + z * e[2])
    this.footwork.start((across > 0.6 ? ahead > 0 : ahead < 0) ? 0 : 1)
    return this.reeling.start(x, z, power, zone)
  }

  lookAt(p: THREE.Vector3 | null) {
    if (p) this.target = this.targetAt.copy(p)
    else this.target = null
  }

  /** Something worth a look in passing. The head turns to it only while lookAt() has no target. */
  glance(p: THREE.Vector3 | null) {
    if (p) this.interest = this.interestAt.copy(p)
    else this.interest = null
  }
  private interest: THREE.Vector3 | null = null
  private readonly interestAt = new THREE.Vector3()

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

  /** Hands the body to a rider's pose, or takes it back with null. Call it before the root moves to or from the seat. */
  ride(m: Mounted | null) {
    const now = m ?? this.mount
    if (!now) return
    now.hold(this.rig, this.root, this.scale)
    if (!m) now.leave()
    this.mount = now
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
    const old = this.held[i]
    if (i === 0 && old !== o && !this.seat && this.distance < 25) {
      // The arms travel from where they were instead of jumping to the new weapon.
      this.swap = 1
      this.swapFrom.set(this.rig.local)
    }
    if (old) old.visible = true
    // The same model may already hang elsewhere, such as in a holster.
    if (old && old !== o && old.parent === this.anchors.get(hand === 'r' ? 'handR' : 'handL'))
      old.removeFromParent()
    this.held[i] = o
    if (o) {
      o.matrixAutoUpdate = true
      o.position.set(0, 0, 0)
      o.quaternion.identity()
    }
    this.grips[i] = o && gripOf(o)
    if (o) this.bone(hand === 'r' ? 'handR' : 'handL').add(o)
  }

  /**
   * Goes limp under physics. velocity is how the person moves now, and impulse is a blow in newton seconds. Above 240 it
   * counts as a vehicle or a blast and throws them. dead drops them at once instead of letting them fight the fall.
   */
  ragdoll(world: RAPIER.World, velocity: THREE.Vector3, impulse?: Blow, dead = false) {
    if (this.doll || this.isChild) return
    this.root.updateWorldMatrix(true, false)
    this.doll = new Ragdoll(
      world,
      this.rig,
      this.root.matrixWorld,
      this.scale,
      velocity,
      impulse,
      dead
    )
    this.host.ragdolls.push(this.doll)
    if (this.host.ragdolls.length > 6) this.host.ragdolls.shift()?.freeze()
    this.tracks.length = 0
    this.shed()
    this.mount = null
    this.rise.length = this.reeling.length = 0
    this.guarding = 0
    this.pain = 1
  }

  /**
   * Gets up from where the body lies. The root moves to where the person will stand, so read its position and heading
   * afterwards. rate speeds it up. Returns the seconds until they are on their feet.
   */
  recover(rate = 1) {
    const d = this.doll
    if (!d) return 0
    this.syncDoll(d)
    const at = d.hips(P)
    const y = d.floor() ?? at.y - 0.12
    const yaw = d.heading()
    const { clips } = this.host
    const clip = clips.list[d.faceUp ? 'riseBack' : 'riseFront']
    // The person stands where the recorded move ends: ahead of hips that lie face up, behind hips that lie face down.
    clips.sample(clip, 0, this.rig.local, this.rig.hips, 1, false, this.hipScale)
    const ahead = -this.rig.hips[2] * this.scale
    at.x += Math.sin(yaw) * ahead
    at.z += Math.cos(yaw) * ahead
    const floor = this.host.ground?.(at.x, at.z) ?? y
    const parent = this.root.parent
    this.root.position.set(at.x, Math.abs(floor - y) < 0.4 ? floor : y, at.z)
    this.root.rotation.set(0, yaw, 0)
    const world = P.copy(this.root.position)
    if (parent) {
      parent.updateWorldMatrix(true, false)
      parent.worldToLocal(this.root.position)
    }
    this.root.updateWorldMatrix(true, false)
    // The lying pose, seen from the new root.
    d.write(this.rig, this.root.matrixWorld, this.scale)
    const time = this.rise.start(this.rig, d.faceUp, world.x, world.y, world.z, yaw, rate, clip)
    d.remove()
    const i = this.host.ragdolls.indexOf(d)
    if (i >= 0) this.host.ragdolls.splice(i, 1)
    this.doll = null
    this.speed = this.wanted = 0
    return time
  }

  /** Seconds left until someone who is getting up stands. */
  get getUpTime() {
    return this.rise.left
  }

  /** Whether a fall is over and the body lies almost still. */
  get resting() {
    return this.doll?.resting ?? true
  }

  get ragdolling() {
    return !!this.doll
  }

  /** True while a seat or a saddle holds this person off the ground. */
  get carried() {
    return this.seat !== null || this.mount !== null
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
    if (this.extras && this.extras.geometry !== EMPTY) this.extras.geometry.dispose()
    this.root.removeFromParent()
    this.bones.dispose()
    this.host.remove(this)
  }

  /** Picks the detail level for a camera distance in metres. The finest one shows closer than round. */
  detail(distance: number, shadow = distance < 20, round = LOD_CLOSE) {
    this.distance = distance
    if (!this.asset.ready) return
    const k = distance < LOD_NEAR ? 0 : distance < LOD_FAR ? 1 : 2
    const close = distance < round
    this.close = close
    const g = close ? this.asset.close : this.asset.lods[k]
    // A barber's cut shows from farther off, because the distant models still have their old hair.
    this.mesh.visible = !this.inLens
    this.hair.visible =
      !this.inLens && (close || (!!this.cut && distance < 16)) && !!this.asset.hair
    // Weapons, bags, and tools go with the body, or a rifle hangs in the air.
    for (const a of this.anchors.values()) a.visible = !this.inLens
    if (this.extras) this.extras.layers.mask = this.inLens ? 0 : 1
    if (this.mesh.geometry !== g) this.mesh.geometry = g
    this.shade.visible = shadow
    if (shadow) {
      this.shade.geometry = this.asset.lods[distance < SHADE_NEAR ? 1 : 2]
      this.shade.material = this.mesh.material
    }
    for (const s of this.shown) s.mesh.visible = distance < PROP_FAR
    if (this.extras) this.extras.castShadow = shadow
  }

  /** Advances the animation and writes the bone matrices. */
  animate(dt: number) {
    const { rig } = this
    this.life += dt
    if (this.doll) {
      this.syncDoll(this.doll)
      this.slacken(dt)
      if (this.distance < 25) this.ache(dt)
      this.write()
      return
    }
    const e = this.root.matrixWorld.elements
    this.measure(dt, e)
    // Sharp speed changes ease in over a few steps.
    const gap = this.wanted - this.speed
    // The first step from standing starts as a foot leaves the ground.
    if (this.speed === 0 && gap > 0.2) {
      this.phase =
        (this.gait && (this.seed * 57) % 1 > 0.5 ? 0.54 : 0.04) +
        (this.gait?.beat ? ((this.seed * 113) % 1) * 0.12 : 0)
      this.setOff = 0
    }
    this.speed += clamp(gap, -dt * 14, dt * 9)
    if (Math.abs(this.speed) < 0.02 && this.wanted === 0) this.speed = 0
    this.locomotion(dt, e)
    this.soar(dt)
    this.square(dt)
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
        if (this.shown.length) this.shed()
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
    if (this.speech !== null) {
      speaks = this.speech > 0 ? 1 : 0
      this.speech = Math.max(0, this.speech - dt)
    }
    this.seatMix = clamp(this.seatMix + (dt / this.seatTime) * (this.seat ? 1 : -1), 0, 1)
    if (this.seatMix > 0 && this.seatFrom) this.sitDown(ease(this.seatMix))
    const up = this.rise.active
    if (up)
      this.rise.apply(rig, dt, e, this.scale, this.host.ground, this.host.clips, this.hipScale)
    const reeling = !up && this.reeling.active && this.reeling.tick(dt)
    if (reeling) this.reel(e)
    if (this.before.mix > 0) {
      mix(rig, this.before.local, this.before.hips, ease(this.before.mix))
      this.before.mix = Math.max(0, this.before.mix - dt * 10)
    }
    rig.fk()
    if (this.flying > 0) this.tuck()
    if (this.seatMix > 0 && this.hands) this.steer(ease(this.seatMix))
    if (this.seatMix > 0) this.drive(dt, ease(this.seatMix), e)
    const bent = this.gait?.bent ? Math.min(1, Math.abs(this.speed) * 3) : 0
    const bend = this.stoop + this.aged * (1 - this.seatMix) * (1 - bent)
    if (bend) this.bow(bend)
    const riding = this.mount?.apply(rig, dt, this.root, this.scale)
    if (riding) for (const s of SIDES) this.curl(s, 0.95)
    else if (this.mount?.gone) this.mount = null
    const near = this.distance < 25
    if (near && !this.seat && !up && !riding) this.carriage(dt)
    this.recoil(dt)
    this.lookTowards(dt)
    if (near) {
      this.handle(dt)
      this.clutch = clamp(this.clutch + (this.grasping ? dt : -dt) * 7, 0, 1)
      if (this.clutch > 0) {
        AX.copy(this.graspAt[0]).applyMatrix4(HAND.copy(this.root.matrixWorld).invert())
        AY.copy(this.graspAt[1]).applyMatrix4(HAND)
        const k = 1 / this.scale
        grasp(
          rig,
          [AX.x * k, AX.y * k, AX.z * k],
          [AY.x * k, AY.y * k, AY.z * k],
          ease(this.clutch)
        )
      }
      if (this.distance < 14) this.face(dt, speaks)
      if (reeling || ((this.guarding > 0.3 || (this.standing && !riding)) && this.onFeet))
        this.step(dt, e)
      else if (!riding) {
        if (this.footwork.active) this.release(e)
        if (this.host.ground && this.distance < 14 && !up && this.afoot) this.stand(dt)
        this.footwork.follow(rig, e, this.scale)
      }
    }
    if (!near && this.swap > 0) {
      this.swap = 0
      if (this.held[0]) this.held[0].visible = true
    }
    this.pull(dt)
    this.write(dt)
  }

  /** Moves hands and feet to the points given to reachFor(). */
  private pull(dt: number) {
    const { rig, scale, goals } = this
    this.reaching = false
    for (let i = 0; i < 4; i++) {
      const g = goals[i]
      if (g.w === 0 && g.want === 0) continue
      g.w = clamp(g.w + (g.want ? dt : -dt) * 7, 0, 1)
      if (g.w === 0) continue
      if (!this.reaching) {
        // The game may have moved the root since the last draw.
        this.root.updateWorldMatrix(true, false)
        this.reaching = true
      }
      const e = this.root.matrixWorld.elements
      const x = g.at.x - e[12]
      const y = g.at.y - e[13]
      const z = g.at.z - e[14]
      const lx = (x * e[0] + y * e[1] + z * e[2]) / scale
      let ly = (x * e[4] + y * e[5] + z * e[6]) / scale
      const lz = (x * e[8] + y * e[9] + z * e[10]) / scale
      const w = ease(g.w)
      const left = i % 2 === 0
      if (i < 2) {
        const top = left ? BONE.L_UpperArm : BONE.R_UpperArm
        rig.reach(top, lx, ly, lz, left ? 0.7 : -0.7, -0.8, -0.4, w)
        if (g.grip > 0) this.curl(left ? 'L' : 'R', g.grip * 1.15 * w)
      } else {
        const top = left ? BONE.L_Thigh : BONE.R_Thigh
        const o = (top + 2) * 4
        for (let k = 0; k < 4; k++) FOOT[k] = rig.rot[o + k]
        ly += rig.rest.pos[(top + 2) * 3 + 1]
        rig.reach(top, lx, ly, lz, left ? 0.14 : -0.14, 0.2, 1, w)
        // The sole stays as flat as the pose had it.
        for (let k = 0; k < 4; k++) rig.rot[o + k] = FOOT[k]
        rig.relocal(top + 2)
        rig.fk(top + 2, top + 4)
      }
    }
  }

  /** Bends the trunk forward and keeps the eyes up. */
  private bow(a: number) {
    const { rig } = this
    qaxis(Q2, 1, 0, 0, a * 0.55)
    rig.turn(BONE.Spine, Q2, 1, NB)
    qaxis(Q2, 1, 0, 0, a * 0.45)
    rig.turn(BONE.Spine1, Q2, 1, NB)
    qaxis(Q2, 1, 0, 0, -a * 0.35)
    rig.turn(BONE.Neck, Q2, 1, BONE.REyeBlinkTop + 1)
  }

  /** What a seated body does with the vehicle: looks back in reverse, and puts a foot down on a stopped bike. */
  private drive(dt: number, w: number, e: ArrayLike<number>) {
    const { rig, scale } = this
    this.gearing = Math.max(0, this.gearing - dt)
    const back = this.hands && this.seat === 'car' && this.pace < -0.6 ? 1 : 0
    this.backing += clamp(back - this.backing, -dt * 3, dt * 2.4)
    if (this.backing > 0.01) {
      // Over the shoulder on the side of the empty seat.
      const a = ease(this.backing) * w
      qaxis(Q2, 0, 1, 0, 0.5 * a)
      rig.turn(BONE.Spine1, Q2, 1, NB)
      qaxis(Q2, 0, 1, 0, 0.55 * a)
      rig.turn(BONE.Neck, Q2, 1, BONE.REyeBlinkTop + 1)
      qaxis(Q2, 0, 1, 0, 0.6 * a)
      rig.turn(BONE.Head, Q2, 1, BONE.REyeBlinkTop + 1)
      // The right hand holds the top of the wheel, which the trunk has just turned away.
      if (this.hands) this.steer(w)
    }
    const stopped = this.seat === 'bike' && this.hands && Math.abs(this.pace) < 0.9 ? 1 : 0
    this.footDown += clamp(stopped - this.footDown, -dt * 3.2, dt * 4)
    if (this.footDown > 0.01 && this.distance < 30) {
      const top = BONE.L_Thigh
      // Out past the footboard and ahead of the hip, so the leg braces at a slant instead of standing.
      const x = 0.33
      const z = 0.2
      const wx = e[12] + (x * e[0] + z * e[8]) * scale
      const wz = e[14] + (x * e[2] + z * e[10]) * scale
      const floor = this.host.ground ? this.host.ground(wx, wz) : e[13] - 0.75
      // The seat tilts with the bike, so the height comes from the world.
      const y =
        clamp((floor - e[13]) / (e[5] || 1) / scale, -1.1, -0.3) + rig.rest.pos[(top + 2) * 3 + 1]
      rig.reach(top, x, y, z, 0.5, 0.1, 1, ease(this.footDown) * w)
    }
  }

  /** Blends idle, walk, run, and sprint with one shared step phase. */
  private locomotion(dt: number, e: ArrayLike<number>) {
    const { clips } = this.host
    const { rig } = this
    const { info } = this.asset
    const s = info.sex === 'f' || info.sex === 'g' ? 'f' : 'm'
    const list = clips.list
    // Children and short people take shorter steps.
    const legs = this.hipScale * this.scale
    const v = Math.abs(this.speed) / legs
    const { gait } = this
    const walk = list[gait?.walk ?? info.gait ?? `${s}_walk`]
    const slow = gait ? walk : list[`${s}_slow`]
    const run = list[gait?.run ?? `${s}_run`]
    const sprint = list[gait?.sprint ?? `${s}_sprint`]
    const pace = (c: Clip) => ((c.stride ?? 1) * c.fps) / (c.n - 1)
    const idle = list[info.idle ?? (this.easy ? `${s}_idle2` : `${s}_idle`)]
    this.idleTime += dt
    let a: Clip = idle
    let b: Clip = slow
    let t = 0
    const walkPace = pace(walk)
    const slowPace = Math.min(pace(slow), walkPace * 0.72)
    if (v < slowPace) t = v / slowPace
    else if (v < walkPace) {
      a = slow
      b = walk
      t = (v - slowPace) / (walkPace - slowPace)
    } else if (v < pace(run)) {
      a = walk
      b = run
      // People break into a run at about 2 m/s instead of half walking.
      const jog = pace(run) * 0.86
      const from = gait ? Math.min(Math.max(walkPace * 1.5, 2.1), jog * 0.85) : walkPace * 1.25
      t = ease(clamp((v - from) / (jog - from), 0, 1))
    } else {
      a = run
      b = sprint
      t = clamp((v - pace(run)) / (pace(sprint) - pace(run)), 0, 1)
    }
    const stride =
      a === idle
        ? (slow.stride ?? 1) * Math.max(t, 0.12)
        : (a.stride ?? 1) * (1 - t) + (b.stride ?? 1) * t
    this.crouching += clamp((this.crouch ? 1 : 0) - this.crouching, -dt * 4, dt * 4)
    const low = ease(this.crouching)
    const sneak = list.sneak
    const rate = (v * (gait?.beat ?? 1)) / (stride * (1 - low) + CREEP * low)
    // Side steps turn the legs towards the way of travel. Past a right angle they walk backwards instead.
    let side = Math.atan2(Math.sin(this.side), Math.cos(this.side))
    let back = this.speed < 0
    if (Math.abs(side) > 1.75) {
      side -= Math.sign(side) * Math.PI
      back = !back
    }
    this.sidling += (side * clamp(v * 3, 0, 1) - this.sidling) * Math.min(1, dt * 10)
    // In the air the legs stride out from the push off to the next footfall, so a runner lands in step.
    if (this.aloft && this.leapt) this.phase = (this.lead + TOE_OFF + STRIDE_OUT * this.arc) % 1
    else this.phase = (this.phase + dt * rate * (back ? -1 : 1) + 1) % 1
    if (a === idle) {
      const time = (this.idleTime * idle.fps) % (idle.n - 1)
      clips.sample(idle, time, rig.local, rig.hips, 1, false, this.hipScale)
      this.fidgets(dt, s, v)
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
    if (low > 0.001) {
      clips.sample(
        list.crouch,
        (this.idleTime * list.crouch.fps) % (list.crouch.n - 1),
        rig.local,
        rig.hips,
        low,
        false,
        this.hipScale
      )
      // Beyond 1 the legs swing wider than in the clip, to keep up with a quick creep.
      const go = clamp(v / 0.5, 0, SWING) * low
      if (go > 0.001)
        clips.sample(
          sneak,
          this.phase * (sneak.n - 1),
          rig.local,
          rig.hips,
          go,
          false,
          this.hipScale
        )
    }
    this.limping += (this.limp - this.limping) * Math.min(1, dt * 3)
    if (this.limping > 0.02 && v > 0.1) {
      // The sore right leg takes a short, quick step, and the body drops onto the good one.
      const w = this.limping * clamp(v * 2, 0, 1) * (1 - clamp((v - 2.6) / 2, 0, 0.6))
      const on = Math.max(0, Math.sin((this.phase - 0.5) * Math.PI * 2))
      rig.hips[1] -= on * 0.045 * w
      rig.hips[0] += on * 0.035 * w
      qaxis(Q, 0, 0, 1, -on * 0.11 * w)
      qmul(rig.local, 0, Q, 0, rig.local, 0)
    }
    if (this.halt || (this.pullUp && this.speed > 1.4 && low < 0.05 && this.afoot && this.onFeet))
      this.brake(dt)
    this.balance(dt, e, v)
    if (Math.abs(this.sidling) > 0.01) {
      qaxis(Q, 0, 1, 0, this.sidling)
      qmul(rig.local, 0, Q, 0, rig.local, 0)
      const [x, z] = [rig.hips[0], rig.hips[2]]
      const [sn, cs] = [Math.sin(this.sidling), Math.cos(this.sidling)]
      rig.hips[0] = x * cs + z * sn
      rig.hips[2] = z * cs - x * sn
    }
  }

  /**
   * Poses a body in the air by how far its flight has come, and plays the landing of a jump from standing. The flight
   * is measured against the time left until the feet touch, so the legs reach the ground as it arrives, on any slope.
   */
  private soar(dt: number) {
    if (!this.aloft && this.flying === 0 && this.touching < 0) return
    const { rig } = this
    const { clips } = this.host
    const { jump, touch } = clips.list
    if (this.aloft) {
      this.airTime += dt
      // The share of the whole flight that lies behind. A step off an edge starts at the top of its arc.
      const done = this.airTime / Math.max(0.05, this.airTime + this.left)
      const to = this.leapt ? done : 0.5 + 0.5 * done
      this.arc += (to - this.arc) * Math.min(1, dt * 20)
      // Stepping off a kerb is no flight. The pose comes in as the fall gathers speed.
      const want = this.leapt ? 1 : clamp((-this.lift - 0.8) / 2.2, 0, 1)
      this.flying += clamp(want - this.flying, -dt * 8, dt * 8)
    } else this.flying = Math.max(0, this.flying - dt * 8)
    const w = ease(this.flying) * (1 - this.bound)
    if (w > 0.001)
      clips.sample(jump, this.arc * (jump.n - 1), rig.local, rig.hips, w, false, this.hipScale)
    if (this.touching < 0) return
    this.touching += dt
    const end = (touch.n - 1) / touch.fps
    // A step breaks the landing off at once.
    const out = Math.abs(this.wanted) > 0.5 || this.touching > end - 0.15
    this.touchMix = clamp(this.touchMix + dt * (out ? -7 : 14), 0, 1)
    if (out && this.touchMix === 0) {
      this.touching = -1
      return
    }
    clips.sample(
      touch,
      Math.min(this.touching, end) * touch.fps,
      rig.local,
      rig.hips,
      ease(this.touchMix) * this.touch,
      false,
      this.hipScale
    )
  }

  /**
   * Shapes the flight over its clips. Each part peaks at its own moment, so the body never holds one pose in the air.
   * From standing the arms swing up with the push and both knees fold at the top. In a running leap the knee in front
   * drives up, the heel behind comes up after it, and the arms lift for balance. All of it lets go on the way down.
   */
  private tuck() {
    const { rig, arc } = this
    const w = ease(this.flying)
    const run = w * this.bound
    const hop = w - run
    if (hop > 0.01) {
      const fold = hop * bump(arc, 0.1, 0.5, 0.92)
      const swing = hop * bump(arc, -0.25, 0.3, 0.95)
      for (const s of SIDES) {
        const leg = BONE[`${s}_Thigh`]
        // The right knee comes a little higher, as nobody jumps evenly.
        const k = s === 'R' ? fold : fold * 0.85
        qaxis(Q2, 1, 0, 0, -0.6 * k)
        rig.turn(leg, Q2, 1, leg + 4)
        qaxis(Q2, 1, 0, 0, 1.2 * k)
        rig.turn(leg + 1, Q2, 1, leg + 4)
        const arm = BONE[`${s}_UpperArm`]
        qaxis(Q2, 1, 0, 0, -0.95 * swing)
        rig.turn(arm, Q2, 1, arm + 13)
        qaxis(Q2, 1, 0, 0, -0.55 * swing)
        rig.turn(arm + 1, Q2, 1, arm + 13)
      }
    }
    if (run < 0.01) return
    const knee = run * bump(arc, 0, 0.35, 1.1)
    // The leg that pushed off stretches out behind first, then folds and swings through all the way down, so it is
    // ready for the next step as the other foot lands.
    const kick = run * bump(arc, -0.1, 0.14, 0.5)
    const heel = run * bump(arc, 0.2, 0.6, 1.5)
    const through = run * clamp((arc - 0.2) / 0.8, 0, 1)
    const float = run * bump(arc, 0, 0.45, 1)
    const reach = run * bump(arc, 0.5, 1, 1.6)
    const front = this.lead ? BONE.L_Thigh : BONE.R_Thigh
    const back = this.lead ? BONE.R_Thigh : BONE.L_Thigh
    qaxis(Q2, 1, 0, 0, -0.4 * knee)
    rig.turn(front, Q2, 1, front + 4)
    qaxis(Q2, 1, 0, 0, 0.7 * knee)
    rig.turn(front + 1, Q2, 1, front + 4)
    qaxis(Q2, 1, 0, 0, 0.45 * kick - 0.15 * heel - 1.05 * through)
    rig.turn(back, Q2, 1, back + 4)
    qaxis(Q2, 1, 0, 0, heel - 0.35 * kick)
    rig.turn(back + 1, Q2, 1, back + 4)
    // The trunk straightens out of its lean while it floats, and leans into the landing.
    qaxis(Q2, 1, 0, 0, -0.14 * float + 0.1 * reach)
    rig.turn(BONE.Spine1, Q2, 1, NB)
    // The arms lift forward and out for balance, and sweep down behind the body as the feet reach for the ground.
    for (const s of SIDES) {
      const arm = BONE[`${s}_UpperArm`]
      qaxis(Q2, 0, 0, 1, (s === 'L' ? 0.4 : -0.4) * float)
      rig.turn(arm, Q2, 1, arm + 13)
      qaxis(Q2, 1, 0, 0, -0.65 * float + 0.4 * reach)
      rig.turn(arm, Q2, 1, arm + 13)
      qaxis(Q2, 1, 0, 0, 0.3 * float + 0.25 * reach)
      rig.turn(arm + 1, Q2, 1, arm + 13)
    }
  }

  /**
   * Plays a recorded stop over the legs while the body pulls up. The frame follows the distance left to the stop,
   * so a braking foot holds the ground. It fades at once when the person moves on.
   */
  private brake(dt: number) {
    const { rig } = this
    const { clips } = this.host
    if (!this.halt) {
      // The take that brakes on the foot in front.
      const left = rig.pos[BONE.L_Foot * 3 + 2] > rig.pos[BONE.R_Foot * 3 + 2]
      this.halt = left ? clips.list.haltL : clips.list.haltR
      this.haltAt = this.haltMix = 0
      // From a sprint the stop comes in over a braking step, so the lean never snaps upright.
      this.haltIn = 12 - 7.5 * clamp((Math.abs(this.wanted) - 3.4) / 2.6, 0, 1)
    }
    const c = this.halt
    const v = Math.min(Math.abs(this.wanted), 6.4)
    // Metres still to cover: the game brakes a runner by PULL_UP down to 2 m/s, then eases the rest by 11 a second.
    const left = Math.min(v, 2) / 11 + (v > 2 ? (v * v - 4) / (2 * PULL_UP) : 0)
    if (left > 0.015 && this.haltAt < HALT_BRAKE)
      this.haltAt = Math.max(this.haltAt, HALT_BRAKE * (1 - left / HALT_REACH))
    else this.haltAt += dt * c.fps
    // The last pose holds while the stop fades into standing.
    const out = !this.pullUp || this.haltAt >= c.n - 1
    this.haltMix = clamp(this.haltMix + dt * (out ? (this.pullUp ? -3.3 : -10) : this.haltIn), 0, 1)
    if (out && this.haltMix === 0) {
      this.halt = null
      return
    }
    clips.sample(
      c,
      Math.min(this.haltAt, c.n - 1),
      rig.local,
      rig.hips,
      ease(this.haltMix),
      false,
      this.hipScale
    )
  }

  /** Reads how the game moves the root: velocity, acceleration, and turn rate over the ground. */
  private measure(dt: number, e: ArrayLike<number>) {
    const m = this.motion
    const yaw = Math.atan2(e[8], e[10])
    const dx = e[12] - m[0]
    const dz = e[14] - m[1]
    if (!m[8] || dt <= 0 || dx * dx + dz * dz > 6 || this.seat) m[2] = m[3] = m[4] = m[5] = m[7] = 0
    else {
      const k = 1 - Math.exp(-dt * 16)
      const vx = m[2] + (dx / dt - m[2]) * k
      const vz = m[3] + (dz / dt - m[3]) * k
      const a = 1 - Math.exp(-dt * 9)
      m[4] += ((vx - m[2]) / dt - m[4]) * a
      m[5] += ((vz - m[3]) / dt - m[5]) * a
      m[2] = vx
      m[3] = vz
      m[7] += (Math.atan2(Math.sin(yaw - m[6]), Math.cos(yaw - m[6])) / dt - m[7]) * k
    }
    m[0] = e[12]
    m[1] = e[14]
    m[6] = yaw
    m[8] = 1
  }

  /**
   * Leans the whole body about the feet: forward into a start or a sprint, back into a stop, into a turn, and into a hill.
   * The knees give when it brakes.
   */
  private balance(dt: number, e: ArrayLike<number>, v: number) {
    const { rig, tilt, motion: m } = this
    // Acceleration and velocity in the body's own frame: left and forward.
    let ax = (m[4] * e[0] + m[5] * e[2]) * 0.02
    let az = (m[4] * e[8] + m[5] * e[10]) * 0.02
    const push = Math.hypot(ax, az)
    if (push > 0.12) {
      ax *= 0.12 / push
      az *= 0.12 / push
    }
    const vx = m[2] * e[0] + m[3] * e[2]
    const vz = m[2] * e[8] + m[3] * e[10]
    const speed = Math.hypot(vx, vz)
    if (speed > 0.3) {
      // Runners lean into their run, and everyone leans into a hill. The run clips bring 5 to 8 degrees themselves.
      let lean = 0.011 * speed
      const { ground } = this.host
      if (ground && this.distance < 14) {
        const [nx, nz] = [m[2] / speed, m[3] / speed]
        const rise =
          ground(m[0] + nx * 0.5, m[1] + nz * 0.5) - ground(m[0] - nx * 0.5, m[1] - nz * 0.5)
        if (Math.abs(rise) < 0.7) lean += clamp(rise * 0.22, -0.07, 0.13)
      }
      ax += (vx / speed) * lean
      az += (vz / speed) * lean
    }
    const k = 1 - Math.exp(-dt * 8)
    tilt[0] += (ax - tilt[0]) * k
    tilt[1] += (az - tilt[1]) * k
    // Braking sinks into the knees.
    const brake = speed > 0.4 ? clamp(-(m[4] * m[2] + m[5] * m[3]) / speed / 60, 0, 1) : 0
    rig.hips[1] -= brake * 0.05 + this.exert * 0.012 * (1 - clamp(v / 2, 0, 1))
    // The first step tips the body into its way and sinks onto the leg that pushes off. It peaks after 150 ms.
    let tz = tilt[1]
    if (this.setOff < SET_OFF) {
      this.setOff += dt
      const w = Math.sin(Math.PI * Math.min(1, this.setOff / SET_OFF))
      tz += w * 0.07 * Math.sign(this.wanted)
      rig.hips[1] -= w * 0.018
    }
    const a = Math.hypot(tilt[0], tz)
    if (a < 0.004) return
    qaxis(Q, tz / a, 0, -tilt[0] / a, a)
    qmul(rig.local, 0, Q, 0, rig.local, 0)
    const reach = Math.sin(a) * rig.hips[1]
    rig.hips[0] += (tilt[0] / a) * reach
    rig.hips[2] += (tz / a) * reach
    rig.hips[1] -= (1 - Math.cos(a)) * rig.hips[1]
  }

  /** Mixes a second idle in now and then: a look around, a shift of weight, a deep breath. */
  private fidgets(dt: number, s: string, v: number) {
    const { list } = this.host.clips
    if (this.idleTime > this.fidgetAt) {
      const r = (Math.sin(this.idleTime * 12.9898 + this.seed * 78.233) * 43758.5453) % 1
      const pick = Math.abs(r)
      this.fidget = this.fidget
        ? null
        : pick < 0.4
          ? list.m_look
          : pick < 0.75
            ? list[`${s}_wait`]
            : list[`${s}_breathe`]
      this.fidgetAt = this.idleTime + (this.fidget ? 3.5 + pick * 4 : 5 + pick * 9)
    }
    const want = this.fidget && v < 0.05 && !this.tracks.length && this.guarding <= 0 ? 1 : 0
    this.fidgeting += clamp(want - this.fidgeting, -dt * 1.6, dt * 0.9)
    const c = this.fidget ?? this.lastFidget
    if (this.fidget) this.lastFidget = this.fidget
    if (!c || this.fidgeting <= 0.001) return
    this.host.clips.sample(
      c,
      (this.idleTime * c.fps) % (c.n - 1),
      this.rig.local,
      this.rig.hips,
      ease(this.fidgeting),
      false,
      this.hipScale
    )
  }
  private lastFidget: Clip | null = null

  /** Whether the person stands still on their own feet, so the feet stay put and step only when they must. */
  private get standing() {
    return this.speed === 0 && this.crouching < 0.05 && this.afoot && !this.aloft
  }

  /** Whether the feet belong to the ground: not seated, not getting in or out, and not pulled somewhere. */
  private get afoot() {
    return !this.seat && this.seatMix === 0 && this.goals[2].w === 0 && this.goals[3].w === 0
  }

  /**
   * Finishes the posture once the joints are known: the head stays level over a leaning body, the chest keeps facing
   * the front over side-stepping legs, and the ribs heave after a hard run.
   */
  private carriage(dt: number) {
    const { rig, tilt } = this
    const v = Math.abs(this.speed)
    this.exert = clamp(this.exert + (v > 4.6 ? dt / 7 : v > 3 ? -dt / 40 : -dt / 14), 0, 1)
    const a = Math.hypot(tilt[0], tilt[1])
    if (a > 0.02) {
      qaxis(Q2, tilt[1] / a, 0, -tilt[0] / a, -a * 0.55)
      rig.turn(BONE.Neck, Q2, 1, BONE.REyeBlinkTop + 1)
    }
    if (Math.abs(this.sidling) > 0.01) {
      // The chest unwinds what the hips turned.
      qaxis(Q2, 0, 1, 0, -this.sidling * 0.5)
      rig.turn(BONE.Spine, Q2, 1, NB)
      rig.turn(BONE.Spine1, Q2, 1, NB)
    }
    if (this.crouching > 0.01) {
      // The source crouch hangs its head. Someone who sneaks keeps a flat back and looks where they go.
      const low = ease(this.crouching)
      qaxis(Q2, 1, 0, 0, -0.3 * low)
      rig.turn(BONE.Spine1, Q2, 1, NB)
      qaxis(Q2, 1, 0, 0, -0.42 * low)
      rig.turn(BONE.Neck, Q2, 1, BONE.REyeBlinkTop + 1)
    }
    // A mood shows from behind too: anger leans in, worry sinks, and good cheer lifts the chest.
    const bearing = BEARING[this.mood]
    for (let k = 0; k < 2; k++)
      this.bearing[k] += (bearing[k] - this.bearing[k]) * Math.min(1, dt * 2.5)
    if (Math.abs(this.bearing[0]) + Math.abs(this.bearing[1]) > 0.004) {
      qaxis(Q2, 1, 0, 0, this.bearing[0])
      rig.turn(BONE.Spine1, Q2, 1, NB)
      qaxis(Q2, 1, 0, 0, this.bearing[1])
      rig.turn(BONE.Neck, Q2, 1, BONE.REyeBlinkTop + 1)
    }
    if (this.exert > 0.03) {
      const x = this.exert
      const breath = Math.sin(this.life * (5.2 + x * 4.5))
      qaxis(Q2, 1, 0, 0, (0.045 + 0.03 * breath) * x * (1 - clamp(v / 5, 0, 0.7)))
      rig.turn(BONE.Spine1, Q2, 1, NB)
      qaxis(Q2, 1, 0, 0, -0.03 * breath * x)
      rig.turn(BONE.Spine2, Q2, 1, NB)
      qaxis(Q2, 1, 0, 0, -(0.04 + 0.02 * breath) * x)
      rig.turn(BONE.Neck, Q2, 1, BONE.REyeBlinkTop + 1)
    }
  }

  private sitDown(w: number) {
    if (!this.seatFrom) return
    const { skirt, sex } = this.asset.info
    // Men in dhotis sit astride. Only women's skirts ride side-saddle.
    const kind =
      this.seatFrom === 'pillion' && skirt && (sex === 'f' || sex === 'g')
        ? SIDE_SADDLE
        : this.seatFrom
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
    const { rig, scale, hands } = this
    // The hands go round with the wheel, or swing with the handlebar about its stem.
    const car = this.seat === 'car'
    const a = car ? clamp(this.wheel * 3.4, -1.45, 1.45) : clamp(this.wheel, -0.7, 0.7)
    const [ay, az] = car ? [0.39, 0.92] : [0.93, -0.37]
    const cx = (hands.l.x + hands.r.x) / 2
    const cy = (hands.l.y + hands.r.y) / 2
    const cz = (hands.l.z + hands.r.z) / 2 - (car ? 0 : 0.12)
    qaxis(Q2, 0, ay, az, a)
    const lever = car
      ? ease(clamp(Math.min(this.gearing / 0.15, (0.6 - this.gearing) / 0.15), 0, 1))
      : 0
    for (const s of SIDES) {
      const p = s === 'L' ? hands.l : hands.r
      const x = s === 'L' ? 1 : -1
      const top = BONE[`${s}_UpperArm`]
      V[0] = p.x - cx
      V[1] = p.y - cy
      V[2] = p.z - cz
      qrot(V, 0, Q2, 0, V, 0)
      if (s === 'L' && lever > 0) {
        // The left hand drops to the gear lever between the seats.
        V[0] += (0.33 - cx - V[0]) * lever
        V[1] += (0.14 - cy - V[1]) * lever
        V[2] += (0.3 - cz - V[2]) * lever
      }
      // The wrist stops short of the target, so the palm covers it.
      const dx = (V[0] + cx) / scale - rig.pos[top * 3]
      const dy = (V[1] + cy) / scale - rig.pos[top * 3 + 1]
      const dz = (V[2] + cz) / scale - rig.pos[top * 3 + 2]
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

  /** Runs the springs behind recoil and flinches, and bends the spine by the flinch. */
  private recoil(dt: number) {
    const { kick, dip, flinch, rig } = this
    const h = Math.min(dt, 0.033)
    // The knees give for about 130 ms and take 300 ms more to come back up.
    dip[1] += (-dip[0] * 80 - dip[1] * 13) * h
    dip[0] = Math.max(0, dip[0] + dip[1] * h)
    kick[1] += (-kick[0] * 420 - kick[1] * 30) * h
    kick[0] += kick[1] * h
    if (
      Math.abs(flinch[0]) + Math.abs(flinch[1]) + Math.abs(flinch[2]) + Math.abs(flinch[3]) <
      0.01
    )
      return
    for (let k = 0; k < 2; k++) {
      flinch[k + 2] += (-flinch[k] * 130 - flinch[k + 2] * 13) * h
      flinch[k] += flinch[k + 2] * h
    }
    qaxis(Q2, 1, 0, 0, flinch[0] * 0.5)
    rig.turn(BONE.Spine1, Q2, 1, NB)
    qaxis(Q2, 0, 1, 0, flinch[1] * 0.7)
    rig.turn(BONE.Spine2, Q2, 1, NB)
    qaxis(Q2, 1, 0, 0, flinch[0] * 0.9)
    rig.turn(BONE.Neck, Q2, 1, BONE.REyeBlinkTop + 1)
  }

  /** Brings the hands to whatever is held and closes the fingers around it. */
  private handle(dt: number) {
    const [right, left] = this.grips
    // The game counts a throw up from 0. The body starts its throw with it.
    const toss = right?.work?.toss ?? 0
    if (toss > 0 && toss < 0.6 && !this.playing('throw')) this.play('throw', { upper: true })
    if (right && !this.seat) {
      let busy = 0
      for (const t of this.tracks) if (!ARMED.has(t.action)) busy = Math.max(busy, ease(t.weight))
      const { rig } = this
      const v = Math.abs(this.speed)
      this.heft += (rig.hips[1] - this.heft) * Math.min(1, dt * 7)
      GAIT.pace = clamp(v / 3.2, 0, 1) + clamp((v - 4.3) / 1.7, 0, 1)
      GAIT.bob = clamp(rig.hips[1] - this.heft, -0.05, 0.05) * 0.5
      GAIT.low = ease(this.crouching)
      if ((right.kind === 'long' || right.kind === 'shoulder') && this.aiming > 0.02) {
        // Stand side on, with the left shoulder towards the target.
        qaxis(Q2, 0, 1, 0, -0.42 * this.aiming)
        rig.turn(BONE.Spine1, Q2, 1, NB)
        this.faceTarget(this.aiming)
      } else if (right.kind === 'hip' && this.aiming > 0.02) {
        // Square to the target, leaning back a little against the weight.
        qaxis(Q2, 1, 0, 0, -0.1 * this.aiming)
        rig.turn(BONE.Spine1, Q2, 1, NB)
        this.faceTarget(this.aiming)
      }
      carry(rig, right, this.aimLine, this.aiming * (1 - busy), this.kick[0], 1 - busy, GAIT)
      if (right.kind === 'long' && this.aiming > 0.02) {
        // The cheek comes down onto the stock: the neck cranes forward and the head tips towards the gun.
        const w = this.aiming * (1 - busy)
        qaxis(Q2, 1, 0, 0, 0.2 * w)
        rig.turn(BONE.Neck, Q2, 1, BONE.REyeBlinkTop + 1)
        qaxis(Q2, 0, 0, 1, 0.2 * w)
        rig.turn(BONE.Head, Q2, 1, BONE.REyeBlinkTop + 1)
      }
    }
    const fist = right?.kind === 'stick' || right?.kind === 'blade'
    if (right) this.curl('R', fist ? 1.3 : right.kind === 'throw' ? 0.75 : 1.15, !fist)
    if (left) this.curl('L', 1.2)
    else if (right?.kind === 'hip') this.curl('L', 1.25)
    else if (right?.kind === 'long' || right?.kind === 'shoulder') this.curl('L', 0.85)
    else if (right?.kind === 'pistol' && this.aiming > 0.5) this.curl('L', 1.1)
    if (this.swap > 0) this.swapArms(dt)
  }

  /** Share of a weapon swap that is left, and the pose it began in. */
  private swap = 0
  private readonly swapFrom = new Float32Array(NB * 4)

  /** Carries both arms over to the new weapon, which shows once the hand is there. */
  private swapArms(dt: number) {
    this.swap = Math.max(0, this.swap - dt * 8)
    const { rig, swapFrom: from } = this
    const w = ease(this.swap)
    for (const top of [BONE.L_Clavicle, BONE.R_Clavicle]) {
      for (let o = top * 4; o < (top + 4) * 4; o += 4) {
        let d = 0
        for (let k = 0; k < 4; k++) d += rig.local[o + k] * from[o + k]
        const g = d < 0 ? -w : w
        let n = 0
        for (let k = 0; k < 4; k++) {
          rig.local[o + k] = rig.local[o + k] * (1 - w) + from[o + k] * g
          n += rig.local[o + k] ** 2
        }
        n = 1 / Math.sqrt(n)
        for (let k = 0; k < 4; k++) rig.local[o + k] *= n
      }
      // Up to the end of the fingers.
      rig.fk(top, top + 14)
    }
    const [gun] = this.held
    if (gun) gun.visible = this.swap < 0.35
  }

  /** Height of the hips, smoothed, so a carried gun lags behind each bounce of a run. */
  private heft = 0.9

  /** Bends the fingers of a hand. trigger keeps the first finger almost straight along the guard. */
  private curl(s: 'L' | 'R', amount: number, trigger = false) {
    const { local, rest } = this.rig
    const h = BONE[`${s}_Hand`]
    for (let f = 0; f < 5; f++)
      for (let j = 0; j < 2; j++) {
        const b = h + 1 + f * 2 + j
        // Little fingers close further than the first, as in a real fist.
        const a =
          f === 0
            ? amount * 0.35
            : f === 1 && trigger
              ? amount * (j ? 0.55 : 0.4)
              : amount * (j ? 1.15 : 0.82 + f * 0.05)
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
    const target = this.target ?? this.interest
    const on = this.target ? 1 : this.interest ? 0.7 : 0
    this.gaze += (on - this.gaze) * Math.min(1, dt * (this.target ? 5 : 2.5))
    if (this.gaze < 0.01) return
    if (target) {
      // World target to root space. The root carries no scale.
      const e = this.root.matrixWorld.elements
      const x = target.x - e[12]
      const y = target.y - e[13]
      const z = target.z - e[14]
      V[0] = (x * e[0] + y * e[1] + z * e[2]) / scale
      V[1] = (x * e[4] + y * e[5] + z * e[6]) / scale
      V[2] = (x * e[8] + y * e[9] + z * e[10]) / scale
      const r = BONE.R_UpperArm * 3
      for (let k = 0; k < 3; k++) this.aimLine[k] = V[k] - rig.pos[r + k]
      const far = Math.hypot(this.aimLine[0], this.aimLine[1], this.aimLine[2]) || 1
      for (let k = 0; k < 3; k++) this.aimLine[k] /= far
      if (this.aiming > 0.02) this.aimAt(V[0], V[1], V[2], this.aiming)
      const h = BONE.Head * 3
      let dx = V[0] - rig.pos[h]
      let dy = V[1] - rig.pos[h + 1] - 0.08
      let dz = V[2] - rig.pos[h + 2]
      for (let k = 0; k < 3; k++) this.eyeline[k] = k === 0 ? dx : k === 1 ? dy : dz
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
    this.faceTarget(this.gaze)
  }

  /** Turns the neck and head towards the smoothed gaze. */
  private faceTarget(w: number) {
    const { rig } = this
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

  /** Moves the mouth, brows, and eyes: speech, mood, blinks, and glances. */
  private face(dt: number, speaks: number) {
    const { rig, mien, nod, eyes } = this
    if (this.voice !== null) speaks = this.lipsync(dt, this.voice)
    else if (speaks > 0.1) {
      this.speak(dt)
      speaks *= 0.85
    } else {
      this.viseme = VISEMES[SHUT]
      this.stress *= Math.exp(-dt * 6)
    }
    const mood = MOODS[this.mood]
    this.pain = Math.max(0, this.pain - dt * 0.9)
    const slow = 1 - Math.exp(-dt * 6)
    const quick = 1 - Math.exp(-dt * 16)
    for (let k = 0; k < mien.length; k++) {
      let want = mood[k]
      want += HURT[k] * this.pain
      if (k <= LOWER_LIP && k !== SMILE) want += this.viseme[k] * speaks
      if (k === BROW_IN || k === BROW_OUT) want += this.stress * 1.9
      mien[k] += (want - mien[k]) * (k <= LOWER_LIP ? quick : slow)
    }
    // Nods and small tilts ride on the head that already faces its target.
    nod[1] += (-nod[0] * 90 - nod[1] * 13) * dt
    nod[0] += nod[1] * dt
    const t = this.life
    headAxis(rig, 1, 0, 0)
    qaxis(Q2, V[0], V[1], V[2], nod[0] + speaks * 0.018 * Math.sin(t * 2.3 + this.seed))
    rig.turn(BONE.Head, Q2, 1, BONE.REyeBlinkTop + 1)
    headAxis(rig, 0, 0, 1)
    qaxis(Q2, V[0], V[1], V[2], speaks * 0.03 * Math.sin(t * 1.1 + this.seed * 9))
    rig.turn(BONE.Head, Q2, 1, BONE.REyeBlinkTop + 1)
    headAxis(rig, 1, 0, 0)
    qaxis(Q2, V[0], V[1], V[2], mien[JAW])
    rig.turn(BONE.MJaw, Q2, 1, BONE.MJaw + 1)

    this.blinkAt -= dt
    if (this.blinkAt < -0.17) this.blinkAt = 1.4 + Math.random() * (speaks > 0.1 ? 2.6 : 4.2)
    // Eyes hold the target and only flick around it. With nothing to watch they wander.
    eyes[4] -= dt
    const held = this.target || this.interest ? this.gaze : 0
    if (eyes[4] < 0) {
      eyes[4] = 0.5 + Math.random() * 2.2
      eyes[2] = (Math.random() - 0.5) * (held > 0.5 ? 0.05 : 0.5)
      eyes[3] = (Math.random() - 0.5) * (held > 0.5 ? 0.03 : 0.16)
    }
    let yaw = eyes[2]
    let pitch = eyes[3]
    if (held > 0.01) {
      // The part of the gaze that the neck left over, in the head's own frame.
      headTurn(rig)
      Q[0] = -Q[0]
      Q[1] = -Q[1]
      Q[2] = -Q[2]
      qrot(V, 0, Q, 0, this.eyeline, 0)
      yaw += clamp(Math.atan2(V[0], V[2]), -0.6, 0.6) * held
      pitch += clamp(Math.atan2(V[1], Math.hypot(V[0], V[2])), -0.4, 0.35) * held
    }
    const k = 1 - Math.exp(-dt * 30)
    eyes[0] += (yaw - eyes[0]) * k
    eyes[1] += (pitch - eyes[1]) * k
  }

  /** Shapes the mouth to a voice. Loudness opens it, each new syllable changes the shape, and a loud start nods the head. */
  private lipsync(dt: number, loud: number) {
    const rise = loud - this.heard
    this.heard = loud
    this.syllable -= dt
    this.stress *= Math.exp(-dt * 3.5)
    if (loud < 0.06) this.viseme = VISEMES[SHUT]
    else if (this.syllable <= 0 || rise > 0.2) {
      // Dark sounds round the lips, bright ones spread them, and a hiss brings the teeth together.
      const t = this.tone
      this.viseme =
        VISEMES[t < 0.13 ? (Math.random() < 0.5 ? 2 : 3) : t < 0.3 ? 0 : t < 0.6 ? 1 : 5]
      this.syllable = 0.07
      if (rise > 0.3) {
        this.nod[1] += 0.5 + loud * 0.5
        this.stress = 0.4 + loud * 0.5
      }
    }
    // A calm line stays small. Only a raised voice opens the mouth wide.
    return clamp(loud * 1.7, 0, 1) * (0.75 + 0.9 * THREE.MathUtils.smoothstep(loud, 0.55, 0.9))
  }

  /** A small nod, as listeners give at the end of a phrase. */
  agree(k = 1) {
    this.nod[1] += 0.5 * k
  }

  /** Picks the next mouth shape. Syllables come in phrases, with pauses, nods, and raised brows on stressed words. */
  private speak(dt: number) {
    this.syllable -= dt
    this.stress *= Math.exp(-dt * 3.5)
    if (this.syllable > 0) return
    if (this.phrase <= 0) {
      this.phrase = 6 + Math.floor(Math.random() * 16)
      this.viseme = VISEMES[SHUT]
      this.syllable = 0.22 + Math.random() * 0.38
      return
    }
    this.phrase--
    // Vowels and consonants alternate, about nine shapes a second.
    this.viseme =
      this.phrase % 2
        ? VISEMES[Math.floor(Math.random() * 4)]
        : VISEMES[Math.random() < 0.45 ? 4 : 5]
    this.syllable = this.phrase % 2 ? 0.1 + Math.random() * 0.09 : 0.06 + Math.random() * 0.03
    if (this.phrase % 2 && Math.random() < 0.24) {
      this.nod[1] += 0.55 + Math.random() * 0.5
      this.stress = 0.5 + Math.random() * 0.5
    }
  }

  /** Writes the matrices of the face bones, eyelids, and eyes from the posed head. */
  private features() {
    const m = this.bones.boneMatrices as Float32Array
    const head = BONE.Head * 16
    const near = this.distance < 14
    for (let i = 0; i < FACE.length; i++) m.copyWithin((FACE_AT + i) * 16, head, head + 16)
    if (!near) return
    const { rig, mien, eyes } = this
    const jaw = BONE.MJaw * 16
    m.copyWithin(LIPS.low * 16, jaw, jaw + 16)
    for (const c of PAIRS[0])
      for (let k = 0; k < 16; k++) m[c * 16 + k] = m[head + k] * 0.55 + m[jaw + k] * 0.45
    const smile = Math.max(0, mien[SMILE])
    this.shift(LIPS.up, 0, mien[UPPER_LIP] + smile * 0.15, -smile * 0.25)
    this.shift(LIPS.low, 0, -mien[LOWER_LIP], -smile * 0.2)
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1
      this.shift(
        PAIRS[0][i],
        s * mien[WIDE],
        mien[SMILE],
        -Math.abs(mien[WIDE]) * 0.45 - smile * 0.35
      )
      this.shift(PAIRS[1][i], -s * mien[PINCH], mien[BROW_IN], mien[PINCH] * 0.3)
      this.shift(PAIRS[2][i], 0, mien[BROW_OUT], 0)
      this.shift(PAIRS[3][i], s * mien[CHEEK] * 0.25, mien[CHEEK], mien[CHEEK] * 0.5)
      const e = this.asset.eyes[i]
      if (!e) continue
      headTurn(rig)
      const h = BONE.Head * 3
      for (let k = 0; k < 3; k++) V[k] = e[k] - rig.rest.pos[h + k]
      qrot(V, 0, Q, 0, V, 0)
      for (let k = 0; k < 3; k++) V[k] += rig.pos[h + k]
      const blink = clamp(1 - Math.abs(this.blinkAt + 0.08) / 0.085, 0, 1)
      const shut = clamp(mien[LID] + blink - eyes[1] * 0.7, -0.15, 1)
      this.roll(i ? BONE.REye : BONE.LEye, e, -eyes[1], eyes[0])
      this.roll(i ? BONE.REyeBlinkTop : BONE.LEyeBlinkTop, e, shut * 0.62, eyes[0] * 0.06)
      this.roll(LIDS[i], e, -(mien[SQUINT] * 0.16 + blink * 0.1) - eyes[1] * 0.25, 0)
    }
  }

  /** Turns an eye or a lid about the middle of the eyeball. Q holds the head's turn and V the eyeball's place. */
  private roll(slot: number, e: number[], pitch: number, yaw: number) {
    const { scale } = this
    qaxis(Q2, 0, 1, 0, yaw)
    qaxis(TILT, 1, 0, 0, pitch)
    qmul(Q2, 0, Q2, 0, TILT, 0)
    qmul(Q2, 0, Q, 0, Q2, 0)
    const m = this.bones.boneMatrices as Float32Array
    put(
      m,
      slot,
      Q2[0],
      Q2[1],
      Q2[2],
      Q2[3],
      e[0],
      e[1],
      e[2],
      V[0],
      V[1],
      V[2],
      scale,
      scale / STEPS
    )
  }

  /** Moves one face slot by millimetres in the head's own frame. */
  private shift(slot: number, x: number, y: number, z: number) {
    const m = this.bones.boneMatrices as Float32Array
    const h = BONE.Head * 16
    const o = slot * 16
    const k = STEPS / 1000
    for (let i = 0; i < 3; i++)
      m[o + 12 + i] += (m[h + i] * x + m[h + 4 + i] * y + m[h + 8 + i] * z) * k
  }

  /**
   * Plants the feet. A foot that touches the ground stays where it landed until it lifts, so steps do not slide.
   * Both feet follow the ground under them, and the hips drop to reach the lower one.
   */
  private stand(dt: number) {
    const { ground } = this.host
    if (!ground) return
    let air = this.aloft
    for (const t of this.tracks) if (!t.upper && AIRBORNE.has(t.action) && !t.leaving) air = true
    if (air) {
      this.steps[0].down = this.steps[1].down = false
      return
    }
    const { rig, plant, scale, steps } = this
    const { pos, rest } = rig
    const e = this.root.matrixWorld.elements
    // Kicks and lunges move their own feet.
    let own = 0
    for (const t of this.tracks)
      if (!t.upper && ACTIONS[t.action].contact) own = Math.max(own, t.weight)
    let low = 0
    for (let i = 0; i < 2; i++) {
      const s = steps[i]
      const toe = (i ? BONE.R_Toe0 : BONE.L_Toe0) * 3
      const foot = (i ? BONE.R_Foot : BONE.L_Foot) * 3
      const x = pos[toe] * scale
      const z = pos[toe + 2] * scale
      const wx = e[12] + x * e[0] + z * e[8]
      const wz = e[14] + x * e[2] + z * e[10]
      const rise = pos[toe + 1] - rest.pos[toe + 1]
      const touch = rise < (s.down ? 0.045 : 0.022) && own < 0.3
      if (touch && !s.down) {
        s.x = wx - s.dx
        s.z = wz - s.dz
      }
      s.down = touch
      if (touch) {
        s.dx = s.x - wx
        s.dz = s.z - wz
        // A foot that falls too far behind has to let go, as when the body turns on the spot.
        const d = Math.hypot(s.dx, s.dz)
        if (d > REACH) {
          s.x -= s.dx * (1 - REACH / d)
          s.z -= s.dz * (1 - REACH / d)
          s.dx *= REACH / d
          s.dz *= REACH / d
        }
      } else {
        const k = Math.exp(-dt * 16)
        s.dx *= k
        s.dz *= k
      }
      const tx = wx + s.dx
      const tz = wz + s.dz
      const front = ground(tx, tz)
      const hx = e[12] + pos[foot] * scale * e[0] + pos[foot + 2] * scale * e[8] + s.dx
      const hz = e[14] + pos[foot] * scale * e[2] + pos[foot + 2] * scale * e[10] + s.dz
      const heel = ground(hx, hz)
      // Over a step the sole rests on the higher edge. On a slope it tilts to match.
      const tilt = Math.abs(front - heel) < 0.09 ? clamp((front - heel) / 0.15, -0.45, 0.45) : 0
      let level = Math.abs(tilt) > 0.02 ? heel : Math.max(front, heel - 0.1)
      // A swinging foot rises early enough to clear the edge of the next step.
      if (!touch && this.speed > 0.3)
        level = Math.max(level, ground(tx + e[8] * 0.16, tz + e[10] * 0.16) - 0.02)
      const want = clamp(level - e[13], -0.4, 0.4) / scale
      plant[i] += (want - plant[i]) * Math.min(1, dt * (touch ? 22 : 13))
      s.tilt += (tilt * clamp(1 - rise * 9, 0, 1) - s.tilt) * Math.min(1, dt * 14)
      // The hips come down only as far as this leg needs to reach its foot. On a hill the leg behind stretches and
      // the one in front bends, so a step up the street is no lunge.
      const hip = (i ? BONE.R_Thigh : BONE.L_Thigh) * 3
      const long = (span(pos, hip, hip + 3) + span(pos, hip + 3, hip + 6)) * 0.99
      const flat = Math.hypot(pos[hip] - pos[foot], pos[hip + 2] - pos[foot + 2])
      const reach = Math.sqrt(Math.max(0.01, long * long - flat * flat))
      low = Math.min(low, pos[foot + 1] + plant[i] + reach - pos[hip + 1])
    }
    plant[2] += (low - plant[2]) * Math.min(1, dt * 12)
    if (own > 0.9) return
    rig.hips[1] += plant[2]
    // The hips drop alone when the knees give.
    const bend = this.dip[0]
    const sink = plant[2] - bend
    rig.hips[1] -= bend
    this.sunk = sink
    for (let b = 0; b < NB; b++) pos[b * 3 + 1] += sink
    for (let i = 0; i < 2; i++) {
      const s = steps[i]
      const top = i ? BONE.R_Thigh : BONE.L_Thigh
      const f = (top + 2) * 3
      const o = (top + 2) * 4
      // World offset back into root space.
      const dx = (s.dx * e[0] + s.dz * e[2]) / scale
      const dz = (s.dx * e[8] + s.dz * e[10]) / scale
      const dy = plant[i] - sink
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) + Math.abs(s.tilt) < 0.004) continue
      const q = FOOT
      for (let k = 0; k < 4; k++) q[k] = rig.rot[o + k]
      const w = 1 - own
      // The knee keeps the way it bends, which is sideways in a side step. A straight leg bends towards the travel.
      const a = this.sidling + (i ? -0.12 : 0.12)
      const [hip, knee] = [top * 3, (top + 1) * 3]
      rig.reach(
        top,
        pos[f] + dx * w,
        pos[f + 1] + dy * w,
        pos[f + 2] + dz * w,
        pos[knee] - (pos[hip] + pos[f]) / 2 + Math.sin(a) * 0.04,
        pos[knee + 1] - (pos[hip + 1] + pos[f + 1]) / 2,
        pos[knee + 2] - (pos[hip + 2] + pos[f + 2]) / 2 + Math.cos(a) * 0.04
      )
      qaxis(Q2, 1, 0, 0, -s.tilt * w)
      qmul(rig.rot, o, Q2, 0, q, 0)
      rig.relocal(top + 2)
      rig.fk(top + 2, top + 4)
    }
  }

  /** Settles into the fighting stance, or out of it. A run drops the fists. */
  private square(dt: number) {
    const want =
      this.guard && !this.seat ? 1 - ease(clamp((Math.abs(this.speed) - 2.2) / 1.2, 0, 1)) : 0
    this.guarding += clamp(want - this.guarding, -dt * 4.5, dt * 5.5)
    if (this.guarding <= 0) return
    const { rig, life } = this
    const w = ease(this.guarding)
    this.host.clips.sample(
      this.host.clips.list.guard,
      0,
      rig.local,
      rig.hips,
      w,
      false,
      this.hipScale
    )
    // Light on the feet: a small bounce, and shoulders that never hold still.
    const beat = life * 7.4 + this.seed * 9
    rig.hips[1] += Math.sin(beat) * 0.009 * w
    rig.hips[0] += Math.sin(beat * 0.5) * 0.012 * w
    qaxis(Q, 0, 0, 1, Math.sin(beat * 0.5 + 0.6) * 0.03 * w)
    qmul(rig.local, BONE.Spine1 * 4, rig.local, BONE.Spine1 * 4, Q, 0)
    qaxis(Q, 0, 0, 1, Math.sin(beat + 1) * 0.045 * w)
    for (const b of [BONE.L_Forearm, BONE.R_Forearm]) qmul(rig.local, b * 4, rig.local, b * 4, Q, 0)
  }

  /** Whether nothing else moves the legs, such as a jump or a swim. */
  private get onFeet() {
    for (const t of this.tracks)
      if (!t.upper && t.weight > 0.3 && !ACTIONS[t.action].contact && t.action !== 'hit')
        return false
    return true
  }

  /** Bends the body to a blow that it stays up from. */
  private reel(e: ArrayLike<number>) {
    const { rig, reeling, host } = this
    const { list } = host.clips
    // The recorded flinch for where the blow landed plays under the lean.
    const hit = reeling.zone === 'head' ? list.hit2 : list.hit
    const flinch = reeling.flinch(hit.n / hit.fps)
    if (flinch > 0)
      host.clips.sample(hit, reeling.time * hit.fps, rig.local, rig.hips, flinch, true, 1)
    // Only someone who fights brings the fists back up. Anyone else comes back to how they stood.
    host.clips.sample(
      list.guard,
      0,
      rig.local,
      rig.hips,
      reeling.arms * (this.guard ? 1 : 0.25),
      true,
      1
    )
    reeling.apply(rig, reeling.x * e[0] + reeling.z * e[2], reeling.x * e[8] + reeling.z * e[10])
    const old = 1 - ease(clamp(reeling.time / 0.11, 0, 1))
    if (old > 0) mix(rig, this.struck.local, this.struck.hips, old)
    // Turn from the old heading over the first moments.
    const d = this.struckYaw - Math.atan2(e[8], e[10])
    const yaw =
      Math.atan2(Math.sin(d), Math.cos(d)) * (1 - ease(reeling.time / (reeling.length * 0.75)))
    if (Math.abs(yaw) < 0.01) return
    const [x, z] = [rig.hips[0], rig.hips[2]]
    rig.hips[0] = x * Math.cos(yaw) + z * Math.sin(yaw)
    rig.hips[2] = z * Math.cos(yaw) - x * Math.sin(yaw)
    qaxis(Q, 0, 1, 0, yaw)
    qmul(rig.local, 0, Q, 0, rig.local, 0)
  }

  /** Steps the feet after the body in a fight. */
  private step(dt: number, e: ArrayLike<number>) {
    const { footwork: f, reeling: r, pacing: drift } = this
    if (dt > 0) {
      const k = Math.min(1, dt * 20)
      drift[0] += ((e[12] - drift[2]) / dt - drift[0]) * k
      drift[1] += ((e[14] - drift[3]) / dt - drift[1]) * k
    }
    drift[2] = e[12]
    drift[3] = e[14]
    const speed = Math.hypot(drift[0], drift[1])
    // A step never aims further than a stride ahead, even in a lunge.
    const lead = Math.min(1, 1.5 / Math.max(0.1, speed))
    if (r.active) {
      f.pace = 0.24 - 0.05 * r.power
      f.lift = 0.05 + 0.05 * r.power
      f.slack = 0.09
      f.trail = 0.42
      f.sink = 0.2
      // Stumbling steps reach past the body to catch it.
      const reach = 0.13 * r.power * (1 - r.time / r.length)
      const t = f.pace * 0.55
      f.apply(
        this.rig,
        e,
        this.scale,
        dt,
        drift[0] * t * lead + r.x * reach,
        drift[1] * t * lead + r.z * reach,
        this.host.ground
      )
      return
    }
    if (this.guarding <= 0.3) {
      // Standing about: the feet stay where they are and take one unhurried step when the body turns or drifts.
      f.pace = 0.3
      f.trail = 0.34
      f.sink = 0.06
      f.lift = 0.045
      f.slack = 0.13
      f.apply(this.rig, e, this.scale, dt, 0, 0, this.host.ground)
      return
    }
    f.pace = clamp(0.24 - speed * 0.05, 0.12, 0.24)
    f.trail = 0.3
    f.sink = 0.12
    f.lift = 0.05
    f.slack = clamp(0.07 + speed * 0.05, 0.07, 0.2)
    const t = f.pace * 0.7 * lead
    f.apply(this.rig, e, this.scale, dt, drift[0] * t, drift[1] * t, this.host.ground)
  }

  /** Hands the feet back to the walk without a jump. */
  private release(e: ArrayLike<number>) {
    const { rig, scale, steps } = this
    for (let i = 0; i < 2; i++) {
      const a = (i ? BONE.R_Foot : BONE.L_Foot) * 3
      const f = this.footwork.feet[i]
      const x = rig.pos[a] * scale
      const z = rig.pos[a + 2] * scale
      steps[i].dx = f.x - (e[12] + x * e[0] + z * e[8])
      steps[i].dz = f.z - (e[14] + x * e[2] + z * e[10])
      steps[i].down = false
    }
  }

  /** Someone hurt who lies on the ground rocks, holds their belly, and drags a knee up. Physics lies still under it. */
  private ache(dt: number) {
    const { rig, doll } = this
    const live = doll && !doll.dead
    this.aching = clamp(this.aching + (live && doll.resting ? dt * 1.4 : -dt * 4), 0, 1)
    if (!live || this.aching <= 0) return
    const w = ease(this.aching)
    const { pos } = rig
    const [hip, neck] = [BONE.Pelvis * 3, BONE.Neck * 3]
    const n = Math.hypot(
      pos[neck] - pos[hip],
      pos[neck + 1] - pos[hip + 1],
      pos[neck + 2] - pos[hip + 2]
    )
    const [x, y, z] = [0, 1, 2].map(k => (pos[neck + k] - pos[hip + k]) / (n || 1))
    const t = this.life + this.seed * 20
    qaxis(Q2, x, y, z, w * (0.13 * Math.sin(t * 1.9) + 0.05 * Math.sin(t * 4.3)))
    rig.turn(BONE.Spine1, Q2, 1, NB)
    const left = this.seed % 1 > 0.5
    const leg = left ? BONE.L_Thigh : BONE.R_Thigh
    const foot = (leg + 2) * 3
    // The heel slides towards the hip along the ground, and the knee goes up or out to the side.
    const pull = w * (0.3 + 0.12 * Math.sin(t * 1.3))
    rig.reach(
      leg,
      pos[foot] + (pos[hip] - pos[foot]) * pull,
      pos[foot + 1],
      pos[foot + 2] + (pos[hip + 2] - pos[foot + 2]) * pull,
      (left ? 1 : -1) * z,
      doll.faceUp ? 1 : 0.2,
      (left ? -1 : 1) * x
    )
    if (!doll.faceUp) return
    const belly = BONE.Spine1 * 3
    const arm = left ? BONE.R_UpperArm : BONE.L_UpperArm
    rig.reach(
      arm,
      pos[belly],
      pos[belly + 1] + 0.17,
      pos[belly + 2],
      z * (left ? -1 : 1),
      0.3,
      x * (left ? 1 : -1),
      w * 0.9
    )
  }
  private aching = 0

  /** Opens fists, loosens the neck and wrists, and shows pain or death in the face of a falling body. */
  private slacken(dt: number) {
    const { rig, mien } = this
    const k = Math.min(1, dt * 7)
    for (let b = 0; b < NB; b++) {
      if (!LOOSE[b]) continue
      const o = b * 4
      let d = 0
      for (let i = 0; i < 4; i++) d += rig.local[o + i] * rig.rest.local[o + i]
      const g = d < 0 ? -k : k
      let n = 0
      for (let i = 0; i < 4; i++) {
        rig.local[o + i] = rig.local[o + i] * (1 - k) + rig.rest.local[o + i] * g
        n += rig.local[o + i] ** 2
      }
      n = 1 / Math.sqrt(n || 1)
      for (let i = 0; i < 4; i++) rig.local[o + i] *= n
    }
    rig.fk()
    const dead = this.doll?.dead
    for (let i = 0; i < mien.length; i++)
      mien[i] += ((dead ? LIFELESS[i] : HURT[i]) - mien[i]) * Math.min(1, dt * (dead ? 4 : 14))
    this.blinkAt = 1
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
    const head = this.host.headSize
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
    if (head !== 1) this.swell(head)
    this.features()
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

  /** Blows the head up around the neck, for the big heads cheat. */
  private swell(k: number) {
    const m = this.bones.boneMatrices as Float32Array
    const h = BONE.Head * 3
    const { pos } = this.rig

    for (let b = BONE.Head; b <= BONE.REyeBlinkTop; b++) {
      const o = b * 16
      for (let c = 0; c < 4; c++)
        for (let r = 0; r < 3; r++) {
          const at = c === 3 ? pos[h + r] * this.scale : 0
          m[o + c * 4 + r] = (m[o + c * 4 + r] - at) * k + at
        }
    }
  }

  /**
   * Hangs skirts and robes. Each of the six panels opens far enough to clear both legs, trails behind movement,
   * and swings back on a spring. A second joint lets it fall from the knee. On a seat the cloth wraps the thighs
   * and bends once at the knees, so it neither drops through the cushion nor trails on the road.
   */
  private hang(dt: number, k: number) {
    const { rig, scale, sway } = this
    const { pos, rot, rest } = rig
    const m = this.bones.boneMatrices as Float32Array
    // Hips turn relative to their rest pose.
    qmul(Q, 0, rot, 0, NEG(rest.rot, 0), 0)
    // A body lying down has no use for gravity, so its panels follow the legs in the hips' own frame.
    const lying = 1 - 2 * (Q[0] * Q[0] + Q[2] * Q[2]) < 0.6
    const seated = lying ? 0 : ease(this.seatMix)
    const local = lying || seated > 0
    const yaw = local ? 0 : 2 * Math.atan2(Q[1], Q[3])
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
    }
    if (lying) for (let o = 0; o < 12; o += 3) qrot(LEGS, o, NEG(Q, 0), 0, LEGS, o)
    if (seated) {
      RAW.set(LEGS)
      for (let c = 0; c < 4; c++) HIP[c] = Q[c]
      DOWN[0] = DOWN[2] = 0
      DOWN[1] = -1
      qrot(DOWN, 0, Q, 0, DOWN, 0)
    }
    const left = rest.pos[BONE.L_Calf * 3] > rx ? 0.75 : -0.75
    for (let i = 0; i < PANELS; i++) {
      if (seated) {
        // Each panel works in a frame that points down the thigh on its side, and bends at the knee as that calf does.
        const wl = clamp(0.5 + Math.sin(panelAngle(i)) * left, 0, 1)
        const wr = 1 - wl
        const tx = RAW[0] * wl + RAW[3] * wr
        const ty = RAW[1] * wl + RAW[4] * wr
        const tz = RAW[2] * wl + RAW[5] * wr
        const n = seated / (Math.hypot(tx, ty, tz) || 1)
        const u = 1 - seated
        qbetween(
          Q2,
          DOWN[0],
          DOWN[1],
          DOWN[2],
          DOWN[0] * u + tx * n,
          DOWN[1] * u + ty * n,
          DOWN[2] * u + tz * n
        )
        qmul(Q, 0, Q2, 0, HIP, 0)
        for (let o = 0; o < 12; o += 3) qrot(LEGS, o, NEG(Q, 0), 0, RAW, o)
        qbetween(
          BEND,
          0,
          -1,
          0,
          (LEGS[6] - LEGS[0]) * wl + (LEGS[9] - LEGS[3]) * wr,
          (LEGS[7] - LEGS[1]) * wl + (LEGS[10] - LEGS[4]) * wr,
          (LEGS[8] - LEGS[2]) * wl + (LEGS[11] - LEGS[5]) * wr
        )
      }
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
      const trail = local ? 0 : -(this.drift[0] * dx + this.drift[1] * dz) * 0.045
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
      if (local) qmul(Q2, 0, Q, 0, Q2, 0)
      else qmul(Q2, 0, Q2, 0, Q, 0)
      put(m, NB + i, Q2[0], Q2[1], Q2[2], Q2[3], rx, ry, rz, hx, hy, hz, scale, k)
      // Knee joint of the panel.
      V[0] = Math.sin(a - yaw) * 0.14
      V[1] = kneeY - ry
      V[2] = Math.cos(a - yaw) * 0.14
      const off = 1 - seated
      const jx = rx + V[0] * off
      const jy = ry + V[1]
      const jz = rz + V[2] * off
      qrot(V, 0, Q2, 0, V, 0)
      let kx = hx + V[0] * off
      let ky = hy + V[1] * off
      let kz = hz + V[2] * off
      qaxis(Q2, -dz, 0, dx, Math.max(-0.1, sway[s + 2]))
      if (seated) {
        V[0] = V[2] = 0
        V[1] = (kneeY - ry) * seated
        qrot(V, 0, Q, 0, V, 0)
        kx += V[0]
        ky += V[1]
        kz += V[2]
        const g =
          Q2[0] * BEND[0] + Q2[1] * BEND[1] + Q2[2] * BEND[2] + Q2[3] * BEND[3] < 0 ? -off : off
        let n = 0
        for (let c = 0; c < 4; c++) {
          Q2[c] = Q2[c] * g + BEND[c] * seated
          n += Q2[c] * Q2[c]
        }
        n = 1 / Math.sqrt(n)
        for (let c = 0; c < 4; c++) Q2[c] *= n
      }
      if (local) qmul(Q2, 0, Q, 0, Q2, 0)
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
      x += AX.x * PALM_AT
      y += AX.y * PALM_AT
      z += AX.z * PALM_AT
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
    if (name !== 'handR' || !this.held[0]) return
    // While the right hand works the bolt, the gun stays where the left hand and shoulder keep it.
    const g = this.grips[0]
    const [gun] = this.held
    const off = !!g?.frame && !!g.work && g.work.r > 0.001 && !this.seat && this.distance < 25
    if (off) {
      const f = g.frame as number[]
      AX.set(f[0], f[1], f[2])
      AY.set(f[3], f[4], f[5])
      AZ.set(f[6], f[7], f[8])
      gun.matrix.makeBasis(AX, AY, AZ)
      // The body may have sunk since the hands were placed, so follow the shoulder.
      gun.matrix.setPosition(f[9] * scale, (f[10] + this.sunk) * scale, f[11] * scale)
      gun.matrix.premultiply(HAND.copy(o.matrix).invert())
      gun.matrixAutoUpdate = false
      gun.matrixWorldNeedsUpdate = true
    } else if (!gun.matrixAutoUpdate) {
      gun.matrixAutoUpdate = true
      gun.position.set(0, 0, 0)
      gun.quaternion.identity()
    }
  }
}

const SIDES = ['L', 'R'] as const
/** Actions that leave a weapon in both hands. */
const ARMED = new Set<Action>(['aim', 'shoot', 'talk', 'land', 'fall', 'hit', 'roll'])
const GAIT: Gait = { pace: 0, bob: 0, low: 0 }
const LIMBS = ['handL', 'handR', 'footL', 'footR'] as const
export type Limb = (typeof LIMBS)[number]
/** Speeds in m/s where a driver changes gear. */
const GEARS = [0.5, 4.5, 9, 14, 20, 1e9]
/** Bones that a fall leaves limp: hands, fingers, neck, and collarbones. */
const LOOSE = new Uint8Array(NB)
for (const [n, b] of Object.entries(BONE)) if (/Hand|Finger|Neck|Clavicle|Toe/.test(n)) LOOSE[b] = 1
const LIDS = [face('L_LidLow'), face('R_LidLow')]
const TILT = [0, 0, 0, 1]
const PALM = [0, -1, 0]
const FOOT = [0, 0, 0, 1]
/** Both knees, then both ankles, relative to the hips. */
const LEGS = new Float32Array(12)
const BEND = [0, 0, 0, 1]
const HIP = [0, 0, 0, 1]
const DOWN = [0, -1, 0]
const RAW = new Float32Array(12)
const AX = new THREE.Vector3()
const HAND = new THREE.Matrix4()
const AY = new THREE.Vector3()
const AZ = new THREE.Vector3()
const EMPTY = new THREE.BufferGeometry()
const HIDDEN = new THREE.MeshBasicMaterial()
const N = [0, 0, 0, 1]
/** Distance between two joints, given where they start in the array. */
const span = (p: ArrayLike<number>, a: number, b: number) =>
  Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2])
/** Conjugate of a stored quaternion, in a shared scratch array. */
function NEG(a: Float32Array | number[], i: number) {
  N[0] = -a[i]
  N[1] = -a[i + 1]
  N[2] = -a[i + 2]
  N[3] = a[i + 3]
  return N
}

/** Puts the head's turn away from its rest pose into Q. */
function headTurn(rig: Rig) {
  qmul(Q, 0, rig.rot, BONE.Head * 4, NEG(rig.rest.rot, BONE.Head * 4), 0)
}

/** Puts one of the head's own axes into V, in root space. */
function headAxis(rig: Rig, x: number, y: number, z: number) {
  headTurn(rig)
  V[0] = x
  V[1] = y
  V[2] = z
  qrot(V, 0, Q, 0, V, 0)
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
