import * as THREE from 'three'
import type { Animal } from '../animals'
import type { Vehicle } from '../vehicles'
import type { Game } from './game'
import type { Npc } from './npc'

/** What a dog runs after. */
type Prey = { at: 'player' } | { at: 'person'; n: Npc } | { at: 'vehicle'; v: Vehicle }

interface Dog {
  a: Animal
  /** The middle of its patch. */
  home: THREE.Vector3
  /** From 0 for a coward to 1 for a menace. */
  nerve: number
  /** Meals you have given it. */
  fond: number
  /** You hurt it or its friends until this time. */
  grudge: number
  state: 'rest' | 'chase' | 'bite' | 'back' | 'pet'
  prey: Prey | null
  until: number
  lookAt: number
  /** Presses you still need to shake it off. */
  hold: number
  goal: THREE.Vector3
}

const BISCUITS = 5
const V = new THREE.Vector3()
const W = new THREE.Vector3()
const NAMES = ['Sheru', 'Moti', 'Kalu', 'Tiger', 'Laddu', 'Bhura']

/** Street dogs: packs with a patch of street, who chase, bite, take fright, and make friends. */
export class Dogs {
  private readonly dogs = new Map<Animal, Dog>()
  private at = 0
  /** The dog that follows you. */
  pet: Animal | null = null
  private hasPet = false
  private name = NAMES[0]
  private petAt = 0
  /** What the use key does right now. */
  private offer: { do: 'feed' | 'stone'; dog: Dog } | null = null
  private readonly stones: { mesh: THREE.Mesh; v: THREE.Vector3; life: number }[] = []

  constructor(private readonly g: Game) {
    const rock = new THREE.IcosahedronGeometry(0.045, 0)
    const grey = new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 1 })
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(rock, grey)
      mesh.visible = false
      g.view.scene.add(mesh)
      this.stones.push({ mesh, v: new THREE.Vector3(), life: 0 })
    }
    g.saves.add('pet', {
      write: () => (this.hasPet ? this.name : null),
      read: d => {
        this.hasPet = typeof d === 'string' && NAMES.includes(d)
        if (this.hasPet) this.name = d as string
        this.pet = null
      }
    })
  }

  private meet(a: Animal) {
    const d: Dog = {
      a,
      home: a.position.clone(),
      nerve: Math.random(),
      fond: 0,
      grudge: -1,
      state: 'rest',
      prey: null,
      until: 0,
      lookAt: 0,
      hold: 0,
      goal: a.position.clone()
    }
    this.dogs.set(a, d)
    return d
  }

  private where(p: Prey) {
    return p.at === 'player' ? this.g.player.pos : p.at === 'person' ? p.n.pos : p.v.position
  }

  /** Someone or something running past that a dog can't resist, with how tempting it is. */
  private tempt(d: Dog): Prey | null {
    const { player, fleet, crowd, time, missions } = this.g
    const { position: p } = d.a
    const near = (q: THREE.Vector3, r: number) =>
      Math.abs(q.x - p.x) < r && Math.abs(q.z - p.z) < r && Math.abs(q.y - p.y) < 3
    const bold = 0.12 + d.nerve * 0.6
    if (near(player.pos, 13) && player.state !== 'dead' && !this.g.safe) {
      const v = player.vehicle
      const angry = time < d.grudge
      if (v) {
        const s = Math.abs(v.speed)
        if (s > 3 && s < 14 && v.spec.class !== 'air' && v.spec.class !== 'boat')
          if (Math.random() < bold * (v.spec.class === 'bike' ? 0.9 : 0.4)) return { at: 'player' }
        // A newcomer still learns to walk. Nobody bites them before the first mission, unless they start it.
      } else if (
        angry ||
        ((missions.done.size > 0 || time > 600) &&
          player.speed > 3 &&
          d.fond < 1 &&
          Math.random() < bold * 0.55)
      )
        return { at: 'player' }
    }
    for (const v of fleet.all) {
      const s = Math.abs(v.speed)
      if (s < 3 || s > 12 || v === player.vehicle || !near(v.position, 11)) continue
      if (v.spec.class === 'bike' ? Math.random() < bold * 0.3 : Math.random() < bold * 0.05)
        return { at: 'vehicle', v }
    }
    for (const n of crowd.all)
      if (n.alive && n.speed > 3 && !n.downFor && near(n.pos, 11) && Math.random() < bold * 0.5)
        return { at: 'person', n }
    return null
  }

  private chase(d: Dog, prey: Prey, pack = true) {
    d.state = 'chase'
    if (prey.at === 'player') this.g.talk.commentary.say('dog')
    d.prey = prey
    d.until = this.g.time + 5 + d.nerve * 7
    d.goal.copy(this.where(prey))
    d.a.behave('chase', d.goal)
    if (!pack) return
    for (const o of this.dogs.values())
      if (
        o !== d &&
        (o.state === 'rest' || (o.state === 'pet' && prey.at !== 'player')) &&
        !o.a.dead &&
        o.nerve > 0.25 &&
        o.a.position.distanceTo(d.a.position) < 16 &&
        Math.random() < 0.65
      )
        this.g.later(0.2 + Math.random() * 0.8, () => {
          if (o.state === 'rest' && !o.a.dead) this.chase(o, prey, false)
        })
  }

  /** Slinks off, then goes home. */
  private quit(d: Dog, fear = 0) {
    d.a.bite = 0
    d.prey = null
    if (d.a === this.pet) {
      d.state = 'pet'
      d.a.behave('follow', this.g.player.pos)
      return
    }
    d.state = 'back'
    d.until = this.g.time + 5 + fear + Math.random() * 6
    if (fear) d.a.alarm(this.g.player.pos.x, this.g.player.pos.z, fear)
    else d.a.behave('follow', d.goal.copy(d.home))
  }

  /** Runs once a frame, before the animals move. */
  update(dt: number) {
    const { g } = this
    if (g.time > this.at) {
      this.at = g.time + 0.4
      for (const a of g.animals.all) if (a.kind === 'dog' && !this.dogs.has(a)) this.meet(a)
      for (const [a, d] of this.dogs) {
        if (!g.animals.all.has(a) || a.dead) {
          if (a === this.pet) this.mourn(a.dead)
          this.dogs.delete(a)
          continue
        }
        if (d.state !== 'rest' && d.state !== 'pet') continue
        if (d.state === 'pet') {
          this.guard(d)
          continue
        }
        const prey = this.tempt(d)
        if (prey && g.time > d.lookAt) {
          d.lookAt = g.time + 14 + Math.random() * 20
          this.chase(d, prey)
        }
      }
      this.keepPet()
    }
    for (const d of this.dogs.values()) this.run(d, dt)
    this.fly(dt)
  }

  /** Whether a dog is after you. */
  get hunt() {
    for (const d of this.dogs.values())
      if (d.state === 'chase' && d.prey?.at === 'player') return true
    return false
  }

  private run(d: Dog, dt: number) {
    const { g } = this
    const { a } = d
    if (d.state === 'back' && g.time > d.until) {
      d.state = 'rest'
      a.behave(Math.random() < 0.4 ? 'idle' : 'wander')
      a.settleAt(d.home)
    }
    if ((d.state !== 'chase' && d.state !== 'bite') || !d.prey) return
    const at = this.where(d.prey)
    const gone =
      (d.prey.at === 'person' && (d.prey.n.gone || !d.prey.n.alive)) ||
      (d.prey.at === 'vehicle' && !g.fleet.all.has(d.prey.v))
    const far = a.position.distanceTo(at)
    if (gone || (d.state === 'chase' && (g.time > d.until || far > 26))) {
      this.quit(d)
      return
    }
    if (d.state === 'bite') {
      this.tug(d, at, dt)
      return
    }
    // It runs behind the leg of a rider and at the heels of anyone on foot.
    const v = d.prey.at === 'vehicle' ? d.prey.v : d.prey.at === 'player' ? g.player.vehicle : null
    d.goal.copy(at)
    if (v) {
      d.goal.x -= Math.sin(v.heading) * (v.spec.size.z / 2 + 0.5) - Math.cos(v.heading) * 0.8
      d.goal.z -= Math.cos(v.heading) * (v.spec.size.z / 2 + 0.5) + Math.sin(v.heading) * 0.8
      // A vehicle that stops takes the fun out of it.
      if (Math.abs(v.speed) < 1.2 && far < 4) d.until -= dt * 3
      return
    }
    if (d.prey.at === 'player' && g.player.state !== 'foot') return
    if (far > 1.25 || a.speed < 0.5) return
    const { nerve } = d
    if (nerve < 0.35 && g.time > d.grudge) {
      // All bark.
      if (Math.random() < dt) this.quit(d)
      return
    }
    this.bite(d)
  }

  /** Lunges and takes hold of a leg. */
  private bite(d: Dog) {
    const { g } = this
    const at = this.where(d.prey as Prey)
    d.state = 'bite'
    if (d.prey?.at === 'player') g.talk.commentary.say('bitten')
    d.hold = 4
    d.until = g.time + 1 + d.nerve * 0.8
    d.a.bite = 0.05
    g.sound.animals.play('growl', d.a.position)
    if (d.prey?.at === 'player') {
      g.player.strike(5 + d.nerve * 4, V.copy(d.a.position), 'dog')
      g.camera.jolt(0.25)
    } else if (d.prey?.at === 'person') {
      const { n } = d.prey
      V.copy(n.pos).sub(d.a.position).setY(0).normalize()
      n.stunned = n.person.stagger(V, 0.45) + 0.6
      n.health -= 4
      if (n.mood === 'calm') g.crowd.scare(at, 2.5)
      g.talk.cry(n, 'hit')
    }
  }

  private tug(d: Dog, at: THREE.Vector3, dt: number) {
    const { g } = this
    const { a } = d
    a.bite = Math.min(1, a.bite + dt * 6)
    // The teeth stay on the leg while the body pulls away from it.
    V.copy(a.position).sub(at).setY(0)
    if (V.lengthSq() < 0.01) V.set(0, 0, 1)
    V.normalize()
    const pull = 0.62 + Math.sin(g.time * 9) * 0.04
    a.lead(at.x + V.x * pull, at.z + V.z * pull, Math.atan2(-V.x, -V.z), dt)
    const { player, input } = g
    if (d.prey?.at === 'player') {
      if (player.state !== 'foot') {
        this.quit(d)
        return
      }
      player.stunned = Math.max(player.stunned, 0.12)
      player.push(V.x * dt * 0.35, V.z * dt * 0.35)
      for (const k of ['fire', 'jump', 'sprint'] as const) if (input.hit(k)) d.hold--
      if (d.hold <= 0) {
        // Kicked off.
        player.person.play('kick')
        g.later(0.16, () => {
          a.hurt(3, a.position.x - player.pos.x, a.position.z - player.pos.z)
        })
        d.a.bite = 0
        d.state = 'back'
        d.prey = null
        d.until = g.time + 7
        return
      }
    }
    if (g.time < d.until) return
    a.bite = 0
    if (Math.random() < d.nerve * 0.55) {
      // One bite was not enough.
      d.state = 'chase'
      d.until = g.time + 4
      a.behave('chase', d.goal)
      a.alarm(at.x, at.z, 0.7)
    } else this.quit(d)
  }

  /** Whether a dog has hold of the hero. */
  get biting() {
    for (const d of this.dogs.values())
      if (d.state === 'bite' && d.prey?.at === 'player') return true
    return false
  }

  /** Someone hurt this dog. Brave friends attack and the rest run. */
  provoked(a: Animal, by: 'player' | 'other') {
    const { g } = this
    for (const d of this.dogs.values()) {
      if (d.a === this.pet || d.a.dead) continue
      const far = d.a.position.distanceTo(a.position)
      if (far > 18) continue
      if (by === 'player') {
        d.grudge = g.time + 60
        d.fond = Math.min(0, d.fond - 1)
      }
      if (d.a === a) {
        d.state = 'back'
        d.prey = null
        d.until = g.time + 9
        // A brave one comes back for more.
        if (by === 'player' && d.nerve > 0.75 && !a.dead)
          g.later(3, () => {
            if (!d.a.dead && d.state === 'back') this.chase(d, { at: 'player' }, false)
          })
      } else if (by === 'player' && d.nerve > 0.5) this.chase(d, { at: 'player' }, false)
      else this.quit(d, 5)
    }
  }

  /** A horn, a blast, or a swung stick sends dogs running. */
  frighten(at: THREE.Vector3, range: number, sure = 0.7) {
    for (const d of this.dogs.values()) {
      if (d.a === this.pet || d.a.dead || d.a.position.distanceTo(at) > range) continue
      if (Math.random() > sure + (1 - d.nerve) * 0.4) continue
      d.a.cry('scared')
      this.quit(d, 4 + Math.random() * 3)
    }
  }

  // The pet

  private guard(d: Dog) {
    const { g } = this
    const foe = g.crowd.nearest(
      g.player.pos,
      9,
      n => n.alive && n.mood === 'hunt' && n.team !== 'police' && !n.downFor
    )
    if (foe && g.time > d.lookAt) {
      d.lookAt = g.time + 4
      d.nerve = 1
      this.chase(d, { at: 'person', n: foe }, false)
      return
    }
    d.a.glad = d.a.speed < 0.3 && g.player.speed < 0.3 && d.a.position.distanceTo(g.player.pos) < 3
  }

  /** Brings your dog back to you once you stop somewhere on foot. */
  private keepPet() {
    const { g } = this
    if (!this.hasPet || g.time < this.petAt) return
    const { player } = g
    const lost = !this.pet || this.pet.position.distanceTo(player.pos) > 70
    if (!lost || player.state !== 'foot' || player.speed > 2) return
    this.petAt = g.time + 3
    const back = g.camera.yaw + Math.PI + (Math.random() - 0.5)
    const x = player.pos.x + Math.sin(back) * 14
    const z = player.pos.z + Math.cos(back) * 14
    const y = g.surface(x, z)
    if (g.solidAt(x, z, y) || Math.abs(y - player.pos.y) > 3) return
    if (this.pet) {
      this.dogs.delete(this.pet)
      g.fauna.drop(this.pet)
    }
    this.adopt(g.fauna.adopt('dog', x, z, back + Math.PI))
  }

  private adopt(a: Animal) {
    this.pet = a
    this.hasPet = true
    const d = this.dogs.get(a) ?? this.meet(a)
    d.state = 'pet'
    d.prey = null
    d.fond = 3
    this.g.fauna.keep(a)
    a.behave('follow', this.g.player.pos)
  }

  private mourn(dead: boolean) {
    this.pet = null
    if (!dead) return
    this.hasPet = false
    this.g.notify(`${this.name} Is Gone`, 'Your dog died.', 'bad')
  }

  /** The hint for the use key. A dog on your heels matters more than the other hint, and a calm one less. */
  prompt(other: string) {
    const { g } = this
    this.offer = null
    if (this.biting) return 'Tap {Space} to shake the dog off'
    let feed: Dog | null = null
    let throwAt: Dog | null = null
    for (const d of this.dogs.values()) {
      const far = d.a.position.distanceTo(g.player.pos)
      if (d.state === 'chase' && d.prey?.at === 'player' && far < 15) throwAt = d
      else if (far < 2.3 && d.a !== this.pet && d.state !== 'chase' && g.player.speed < 1) feed = d
    }
    if (throwAt) {
      this.offer = { do: 'stone', dog: throwAt }
      return 'Press {E} to throw a stone'
    }
    if (!other && feed && g.money >= BISCUITS) {
      this.offer = { do: 'feed', dog: feed }
      return `Press {E} to feed the dog biscuits for ₹${BISCUITS}`
    }
    return other
  }

  /** The use key. */
  use() {
    const { g } = this
    const { offer } = this
    if (!offer || offer.dog.a.dead) return
    this.offer = null
    const d = offer.dog
    const { player } = g
    player.turnTo(d.a.position.x, d.a.position.z)
    if (offer.do === 'stone') {
      this.throwAt(d.a.position)
      return
    }
    g.pay(-BISCUITS)
    d.fond++
    d.grudge = -1
    d.state = 'rest'
    player.person.play('work', { upper: true })
    g.later(1, () => player.person.stop('work'))
    d.a.behave('still')
    d.a.glad = true
    d.a.eat(3)
    g.sound.animals.play('whine', d.a.position, 0.6, 1.2)
    g.later(4, () => {
      d.a.glad = false
      if (d.a.dead) return
      if (d.fond >= 2 && !this.pet) {
        this.name = NAMES[Math.floor(Math.random() * NAMES.length)]
        this.adopt(d.a)
        g.notify(
          `${this.name} Follows You Now`,
          'Your dog guards you and waits when you drive off.',
          'good'
        )
      } else if (d.state === 'rest') d.a.behave('idle')
    })
  }

  // Stones

  private throwAt(to: THREE.Vector3) {
    const { g } = this
    const s = this.stones.find(q => q.life <= 0)
    if (!s) return
    const { player } = g
    player.person.play('swing', { upper: true })
    g.sound.play('whoosh', { at: player.pos })
    g.later(0.2, () => {
      player.person.bone('handR').getWorldPosition(s.mesh.position)
      s.v.copy(to).sub(s.mesh.position)
      s.v.y += 0.25
      const time = Math.max(0.12, s.v.length() / 17)
      s.v.divideScalar(time)
      s.v.y += 4.9 * time
      s.life = 1.6
      s.mesh.visible = true
    })
  }

  private fly(dt: number) {
    const { g } = this
    for (const s of this.stones) {
      if (s.life <= 0) continue
      s.life -= dt
      s.v.y -= 9.8 * dt
      s.mesh.position.addScaledVector(s.v, dt)
      s.mesh.rotation.x += dt * 14
      for (const a of g.animals.all) {
        if (a.dead) continue
        W.copy(a.position)
        W.y += a.height * 0.5
        if (W.distanceTo(s.mesh.position) > Math.max(0.42, a.radius * 0.8)) continue
        g.fauna.hurt(a, 4, V.copy(s.v).normalize(), 'body', 'player', true)
        s.life = 0
        break
      }
      const floor = g.ground.at(s.mesh.position.x, s.mesh.position.z)
      if (s.mesh.position.y < floor + 0.03) {
        if (s.life > 0.3) g.sound.play('step', { at: s.mesh.position, gain: 1, rate: 1.7 })
        this.frighten(s.mesh.position, 4, 0.5)
        s.life = 0
      }
      if (s.life <= 0) s.mesh.visible = false
    }
  }

  clear() {
    this.dogs.clear()
    this.pet = null
    this.offer = null
  }
}
