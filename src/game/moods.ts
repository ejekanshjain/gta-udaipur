import * as THREE from 'three'
import type { Game } from './game'
import type { Ridable } from './mounts'
import type { Riding } from './riding'

/** Seconds between two moods, at least and at most. */
const REST: [number, number] = [55, 100]

/** What each animal has to say for itself, as short notes at the edge of the screen. */
const WORDS: Record<Ridable, [title: string, texts: string[]]> = {
  cow: [
    'Gauri Stops to Think',
    [
      'She has remembered some grass from Tuesday.',
      'She chews. You wait. This is how it works here.',
      'Everyone goes round her. She has noticed.'
    ]
  ],
  buffalo: [
    'Kajri Smells Water',
    [
      'She has never been this quick for anyone.',
      'A bath is close, and she knows the way.',
      'You are now a passenger.'
    ]
  ],
  horse: [
    'Badal Has an Audience',
    [
      'He lifts his knees for the crowd.',
      'His ears meet at the tips. He wants you to mention it.',
      'He was in four weddings this month.'
    ]
  ],
  camel: [
    'Raju Is Offended',
    [
      'He would like whoever did that to apologise.',
      'He makes a note of the number plate.',
      'Nobody asks a camel before they make noise.'
    ]
  ],
  elephant: [
    'Moti Has Seen Worse',
    [
      'The hoot behind you gets no answer.',
      'She was here before the traffic.',
      'She flaps an ear. The matter is closed.'
    ]
  ]
}

/** The small habits of the animal you ride. They never come up in a chase, a mission, or a fight. */
export class Mood {
  /** Seconds left of standing about, of trotting faster, and until the next habit may show. */
  private idle = 0
  private hurry = 0
  private rest = 40
  private lookAt = 0
  private readonly said = new Map<Ridable, number>()

  constructor(
    private readonly g: Game,
    private readonly ride: Riding
  ) {}

  /** Called when the hero climbs on. */
  settle() {
    this.idle = this.hurry = 0
    this.rest = Math.max(this.rest, 25)
  }

  /** True while it would rather not move. */
  get holds() {
    return this.idle > 0
  }

  get grazes() {
    return this.idle > 0 && this.ride.beast?.kind === 'cow'
  }

  /** How much faster than usual it goes. */
  get pace() {
    return this.hurry > 0 ? 1.3 : 1
  }

  private get free() {
    const { police, missions, time, player } = this.g
    return !police.stars && !missions.active && time - player.hurtAt > 20
  }

  private tell() {
    const kind = this.ride.beast?.kind as Ridable
    const [title, texts] = WORDS[kind]
    const n = this.said.get(kind) ?? Math.floor(Math.random() * texts.length)
    this.said.set(kind, n + 1)
    this.g.notify(title, texts[n % texts.length], 'info')
    this.rest = THREE.MathUtils.lerp(REST[0], REST[1], Math.random())
  }

  /** Whether at least four people stand close enough to admire it. */
  private watched(at: THREE.Vector3) {
    let n = 0
    for (const p of this.g.crowd.all)
      if (p.alive && p.pos.distanceToSquared(at) < 144 && ++n > 3) return true
    return false
  }

  /** The rider clicked their tongue. */
  coaxed() {
    if (this.idle > 0) this.idle = Math.min(this.idle, 0.35)
  }

  /** Someone hoots or barks. A camel jumps aside, and an elephant could not care less. */
  hears(at: THREE.Vector3, near = 13) {
    const { ride } = this
    const a = ride.beast
    if (!a || !ride.riding || this.rest > 0 || !this.free) return
    if (a.position.distanceToSquared(at) > near * near) return
    if (a.kind === 'camel') {
      this.hurry = 2.4
      ride.shy(at)
      a.cry('angry')
      this.tell()
    } else if (a.kind === 'elephant' && Math.random() < 0.4) this.tell()
  }

  /** Runs once a frame while the hero rides. go is true while they press forward. */
  update(dt: number, go: boolean) {
    const { g, ride } = this
    const a = ride.beast
    if (!a) return
    this.hurry -= dt
    // Two seconds of urging have the same effect as a click of the tongue.
    if (this.idle > 0) this.idle -= dt * (go ? 2 : 1)
    this.rest -= dt
    if (this.rest > 0 || g.time < this.lookAt || ride.swimming || !this.free) return
    this.lookAt = g.time + 1
    const { x, z } = a.position
    if (a.kind === 'cow' && go) {
      this.idle = 4.5
      this.tell()
    } else if (a.kind === 'buffalo' && go) {
      const shore = g.world.shoreAt(x, z)
      if (shore < 4 || shore > 45) return
      this.hurry = 9
      a.cry('call')
      this.tell()
    } else if (a.kind === 'horse' && this.watched(a.position)) {
      a.cry('call')
      ride.show()
      this.tell()
    } else if (a.kind === 'camel')
      for (const d of g.animals.all)
        if (d.kind === 'dog' && !d.dead && d.position.distanceToSquared(a.position) < 60) {
          this.hears(d.position)
          return
        }
  }
}
