import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { shared } from '../../render/shared'
import type { Game } from '../game'
import type { Npc } from '../npc'
import { GROUP } from '../physics'
import type { WeaponId } from './data'
import type { ShotFx } from './fx'
import { weaponModel } from './models'

const V = new THREE.Vector3()
const W = new THREE.Vector3()
const F = new THREE.Vector3()
const N = new THREE.Vector3()
const Q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)
const C = new THREE.Color()

interface Fire {
  x: number
  y: number
  z: number
  size: number
  /** Seconds of burning left, and when it may next catch something beside it. */
  life: number
  spreadAt: number
  seed: number
}

const MOST_FIRES = 34

/** Fires on the ground. They spread over fuel, burn people and vehicles, and die in rain. */
export class Fires {
  private readonly all: Fire[] = []
  /** People alight, and until when. */
  private readonly torches = new Map<Npc, number>()
  private heroUntil = 0
  private hurtAt = 0
  private seenAt = 0

  constructor(
    private readonly g: Game,
    private readonly fx: ShotFx
  ) {}

  get count() {
    return this.all.length
  }

  /** Starts a fire, or feeds one that is already there. */
  light(x: number, y: number, z: number, size: number, life: number) {
    const { g } = this
    if (g.world.shoreAt(x, z) < 0 && y < g.world.waterLevel(x, z) + 0.2) return
    for (const f of this.all)
      if (Math.hypot(f.x - x, f.z - z) < 0.45 && Math.abs(f.y - y) < 1) {
        f.life = Math.max(f.life, life)
        f.size = Math.max(f.size, size)
        return
      }
    if (this.all.length >= MOST_FIRES) this.all.shift()
    this.all.push({
      x,
      y,
      z,
      size,
      life,
      spreadAt: g.time + 1 + Math.random(),
      seed: Math.random()
    })
  }

  /** Sets someone alight. */
  ignite(n: Npc) {
    if (!n.alive || n.person.isChild || this.torches.has(n)) return
    this.torches.set(n, this.g.time + 4.5 + Math.random() * 2)
    if (n.team === 'civilian') n.setMood('flee')
    n.speed = 0
  }

  igniteHero() {
    this.heroUntil = this.g.time + 3.2
  }

  get heroAlight() {
    return this.g.time < this.heroUntil
  }

  /** The brightest fire near the camera, for the one light we can afford. */
  update(dt: number, light: (x: number, y: number, z: number, strength: number) => void) {
    const { g, fx } = this
    const { player, time } = g
    const wet = Math.max(shared.uWet.value, 0)
    const burn = time > this.hurtAt
    if (burn) this.hurtAt = time + 0.25
    let near = 0
    let best = 0
    let bx = 0
    let by = 0
    let bz = 0
    for (let i = this.all.length - 1; i >= 0; i--) {
      const f = this.all[i]
      f.life -= dt * (1 + wet * 1.8)
      if (f.life <= 0) {
        this.all.splice(i, 1)
        continue
      }
      const k = Math.min(1, f.life / 1.6)
      const s = f.size * (0.5 + 0.5 * k)
      fx.flame(f.x, f.y, f.z, s * 1.25)
      fx.flame(f.x + (f.seed - 0.5) * 0.5, f.y, f.z + (((f.seed * 7) % 1) - 0.5) * 0.5, s * 0.85)
      if (Math.random() < dt * 1.6)
        g.fleet.effects.puff('soot', f.x, f.y + s, f.z, 0.35 * s, 0.2, 1.4, 0, 0.3)
      if (Math.random() < dt * 0.8) g.fleet.effects.sparks(f.x, f.y + 0.4, f.z, 1, 1.6)
      const d = Math.hypot(f.x - player.pos.x, f.z - player.pos.z)
      const shine = (s * k) / (4 + d)
      near += shine
      if (shine > best) {
        best = shine
        bx = f.x
        by = f.y
        bz = f.z
      }
      if (time > f.spreadAt) {
        f.spreadAt = time + 1.1 + Math.random() * 1.4
        this.spread(f, wet)
      }
      if (burn) this.scorch(f, s)
    }
    // One crackle for all of them, from the brightest, louder the more there are.
    g.sound.loop('fire', 'street', Math.min(1, near * 3.2), V.set(bx, by, bz))
    if (best) light(bx, by + 0.7, bz, 26 * Math.min(1, best * 5) * (0.8 + Math.random() * 0.35))
    this.people(dt, burn)
  }

  /** Dry grass and rubbish catch. Bare stone does not feed a fire for long. */
  private spread(f: Fire, wet: number) {
    if (f.size < 0.45 || this.all.length > MOST_FIRES - 6 || Math.random() < wet) return
    const a = Math.random() * 6.28
    const r = 0.7 + Math.random() * 0.5
    const [x, z] = [f.x + Math.sin(a) * r, f.z + Math.cos(a) * r]
    const y = this.g.surface(x, z, f.y)
    if (Math.abs(y - f.y) > 0.8 || this.g.solidAt(x, z, y)) return
    const soil = this.g.combat.surfaceAt(x, y, z) === 'earth'
    if (Math.random() > (soil ? 0.75 : 0.28)) return
    this.light(x, y, z, f.size * (soil ? 0.92 : 0.7), f.life * (soil ? 0.85 : 0.5))
  }

  private scorch(f: Fire, s: number) {
    const { g } = this
    const { player } = g
    const reach = 0.5 + s * 0.55
    for (const n of g.crowd.all) {
      if (n.gone || !n.alive || Math.abs(n.pos.y - f.y) > 1.4) continue
      const d = Math.hypot(n.pos.x - f.x, n.pos.z - f.z)
      if (d < reach) this.ignite(n)
      else if (d < reach + 1.5 && n.team === 'civilian' && n.mood === 'calm') n.setMood('flee')
    }
    if (
      player.state === 'foot' &&
      Math.hypot(player.pos.x - f.x, player.pos.z - f.z) < reach &&
      Math.abs(player.pos.y - f.y) < 1.2
    )
      this.igniteHero()
    for (const v of g.fleet.all) {
      if (v.wrecked || v.burning || v.position.distanceToSquared(V.set(f.x, f.y, f.z)) > 16)
        continue
      W.copy(V).sub(v.position).applyQuaternion(Q.copy(v.quaternion).invert())
      if (Math.abs(W.x) < v.spec.size.x / 2 + 0.4 && Math.abs(W.z) < v.spec.size.z / 2 + 0.4)
        v.damage(0.02)
    }
  }

  private people(dt: number, burn: boolean) {
    const { g, fx } = this
    const { player, time } = g
    for (const [n, until] of this.torches) {
      const water = g.world.shoreAt(n.pos.x, n.pos.z) < -0.5
      if (n.gone || time > until || water) {
        this.torches.delete(n)
        continue
      }
      const at = n.downFor > 0 ? n.person.position : n.pos
      const tall = n.downFor > 0 ? 0.1 : 0.55
      fx.flame(at.x, at.y + tall, at.z, 0.75)
      fx.flame(at.x + Math.sin(time * 9) * 0.12, at.y + tall * 1.7, at.z, 0.5)
      if (burn && n.alive) n.hurt(6, 'other')
      if (n.alive && n.downFor === 0 && Math.random() < dt * 0.35) n.fall(F.set(0, 10, 0))
    }
    if (time >= this.heroUntil || player.state === 'dead') return
    if (player.state === 'swim' || player.person.playing('roll') || player.inVehicle) {
      // Water and rolling put you out.
      this.heroUntil = 0
      return
    }
    const p = player.person.root.position
    fx.flame(p.x, p.y + 0.5, p.z, 0.7)
    fx.flame(p.x + Math.sin(time * 8) * 0.12, p.y + 0.95, p.z, 0.45)
    if (burn) player.hurt(2.6, null, 'fire')
    if (time > this.seenAt) {
      this.seenAt = time + 12
      g.notify('You Are on Fire', 'Roll with {Space} while aiming, or jump in the lake.', 'bad')
    }
  }

  clear() {
    this.all.length = 0
    this.g.sound.loop('fire', 'street', 0, V)
    this.torches.clear()
    this.heroUntil = 0
  }
}

interface Flying {
  id: Exclude<WeaponId, 'fists'>
  mesh: THREE.Object3D
  pos: THREE.Vector3
  vel: THREE.Vector3
  spin: THREE.Vector3
  /** Seconds until it goes off by itself. */
  fuse: number
  age: number
  by: 'player' | Npc
  resting: boolean
  live: boolean
  hue: number
}
interface Smoke {
  at: THREE.Vector3
  life: number
  hue: number
  owed: number
}

const HUES: [number, number, number][] = [
  [1, 0.12, 0.4],
  [1, 0.6, 0.08],
  [0.15, 0.9, 0.45],
  [0.25, 0.45, 1],
  [1, 0.3, 0.1]
]
const SMOKES = ['pink', 'saffron', 'green'] as const

/** Explosions, thrown things, rockets, and smoke screens. */
export class Blasts {
  readonly group = new THREE.Group()
  readonly fires: Fires
  private readonly flying: Flying[] = []
  private readonly spare = new Map<string, THREE.Object3D[]>()
  private readonly smokes: Smoke[] = []
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })
  private readonly arc: THREE.InstancedMesh

  constructor(
    private readonly g: Game,
    private readonly fx: ShotFx,
    private readonly light: (
      x: number,
      y: number,
      z: number,
      strength: number,
      seconds: number
    ) => void
  ) {
    this.fires = new Fires(g, fx)
    this.arc = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.045, 6, 5),
      new THREE.MeshBasicMaterial({
        color: '#fff3dc',
        transparent: true,
        opacity: 0.85,
        fog: false
      }),
      30
    )
    this.arc.frustumCulled = false
    this.arc.visible = false
    this.group.add(this.arc)
  }

  /** Blows something up: light, fire, rubble, push, and harm that fades with distance and stops at walls. */
  explode(at: THREE.Vector3, radius: number, power: number, by: 'player' | 'other', own = false) {
    const { g, fx } = this
    const e = g.fleet.effects
    const ground = g.surface(at.x, at.z, at.y)
    const low = at.y - ground < 2.2
    if (!own) e.explode(at.x, at.y - 0.4, at.z, Math.min(1.7, radius / 6))
    const big = own || radius > 6
    const heard = g.player.pos.distanceTo(at)
    g.sound.play(heard > 140 ? 'explosionFar' : big ? 'explosion' : 'explosionSmall', {
      at,
      gain: Math.min(1, 0.5 + power * 0.5),
      rate: 1.25 - power * 0.25
    })
    const d = g.player.pos.distanceTo(at)
    g.camera.jolt(Math.max(0, 1.6 * Math.min(1.1, radius / 7) - d / 45))
    this.light(at.x, at.y + 1.4, at.z, 75 * radius * Math.min(1, power), 0.3)
    if (low) {
      fx.mark('scorch', V.set(at.x, ground + 0.02, at.z), UP, radius * 0.85, null, 90)
      const soil = g.combat.surfaceAt(at.x, ground, at.z) === 'earth'
      C.set(soil ? '#6b4a2e' : '#8b8175')
      const chips = Math.round(5 + radius * 1.6)
      for (let i = 0; i < chips; i++) {
        const a = Math.random() * 6.28
        const s = 2 + Math.random() * radius * 1.1
        fx.chip(
          at,
          Math.sin(a) * s,
          3 + Math.random() * radius,
          Math.cos(a) * s,
          ground,
          0.03 + Math.random() * 0.09,
          C
        )
      }
      // A skirt of dust runs out along the ground.
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 6.28
        const s = radius * 1.3
        e.puff(
          'dust',
          at.x,
          ground + 0.2,
          at.z,
          radius * 0.16,
          Math.sin(a) * s,
          0.5,
          Math.cos(a) * s,
          0.5
        )
      }
    }
    for (const n of g.crowd.all) {
      const q = n.pos.distanceTo(at)
      if (q > radius || n.gone) continue
      const shelter = q > 1.5 && !g.clearView(at, n.pos) ? 0.25 : 1
      const k = (1 - q / radius) * shelter
      if (n.alive && n.team === 'friend') continue
      n.hurt(
        190 * k * power,
        by,
        F.copy(n.pos)
          .sub(at)
          .setY(1.5)
          .normalize()
          .multiplyScalar(140 + 330 * k)
      )
      if (by === 'player')
        g.police.crime(n.team === 'police' ? 'hitCop' : n.alive ? 'assault' : 'murder', n.pos)
    }
    if (d < radius && !g.combat.immuneToBlasts) {
      const k = (1 - d / radius) * (d > 1.5 && !g.clearView(at, g.player.pos) ? 0.25 : 1)
      F.copy(g.player.pos)
        .sub(at)
        .setY(2)
        .normalize()
        .multiplyScalar(120 + 200 * k)
      g.player.hurt(130 * k * power, at, 'blast')
      if (g.player.health > 0 && k > 0.2 && !g.player.inVehicle) g.player.knock(F)
    }
    for (const v of g.fleet.all) {
      if (v.kind === 'airliner' || v.wrecked) continue
      const q = v.position.distanceTo(at) - v.spec.size.x * 0.5
      if (q > radius) continue
      const k = 1 - Math.max(0, q) / radius
      if (!own) {
        v.knock()
        v.body.wakeUp()
        V.copy(v.position)
          .sub(at)
          .setY(1)
          .normalize()
          .multiplyScalar(v.spec.mass * 5.5 * k * power)
        v.body.applyImpulse(V, true)
        v.damage(1.15 * k * power, at)
      }
      if (k > 0.2 && v.spec.class !== 'bike' && v.panes !== 63) {
        v.panes = 63
        fx.wipe(v)
        g.sound.play('glass', { at: v.position })
      }
    }
    g.debris.blast(at, radius)
    g.fauna.blast(at, radius)
    g.crowd.scare(at, 40 + radius * 6)
    if (by === 'player') g.police.crime('gunfire', at)
  }

  /** Throws a stone, bomb, or bottle, or fires a rocket. */
  launch(
    id: Exclude<WeaponId, 'fists'>,
    from: THREE.Vector3,
    vel: THREE.Vector3,
    by: 'player' | Npc,
    fuse = id === 'sutli' ? 2.1 : id === 'smoke' ? 1.3 : 9
  ) {
    const pool = this.spare.get(id) ?? []
    this.spare.set(id, pool)
    const mesh = pool.pop() ?? this.shell(id)
    mesh.visible = true
    this.group.add(mesh)
    mesh.position.copy(from)
    this.flying.push({
      id,
      mesh,
      pos: from.clone(),
      vel: vel.clone(),
      spin: new THREE.Vector3(Math.random() * 9 - 4, Math.random() * 6, 10 + Math.random() * 6),
      fuse,
      age: 0,
      by,
      resting: false,
      live: true,
      hue: Math.floor(Math.random() * HUES.length)
    })
  }

  private shell(id: Exclude<WeaponId, 'fists'>) {
    const m = weaponModel(id, [], 'plain')
    if (id !== 'rockets' && id !== 'launcher') return m
    // Only the rocket itself flies, turned so its tail is at the origin.
    const g = new THREE.Group()
    const r = m.userData.parts.round0
    r.removeFromParent()
    r.position.set(
      id === 'rockets' ? 0.047 : 0,
      id === 'rockets' ? -0.104 : -0.075,
      id === 'rockets' ? 0 : -0.35
    )
    g.add(r)
    return g
  }

  /** Shows where a throw will land as a dotted curve. */
  preview(from: THREE.Vector3 | null, vel?: THREE.Vector3) {
    this.arc.visible = !!from
    if (!from || !vel) return
    V.copy(from)
    W.copy(vel)
    const h = 0.055
    let n = 0
    for (let i = 0; i < 30; i++) {
      const l = W.length() * h
      const hit = this.cast(V, F.copy(W).normalize(), l)
      V.addScaledVector(W, h)
      W.y -= 9.81 * h
      if (i > 1) {
        M.makeScale(1, 1, 1).setPosition(V)
        this.arc.setMatrixAt(n++, M)
      }
      if (hit) break
    }
    this.arc.count = n
    this.arc.instanceMatrix.needsUpdate = true
  }

  private cast(from: THREE.Vector3, dir: THREE.Vector3, reach: number) {
    const { ray } = this
    ray.origin.x = from.x
    ray.origin.y = from.y
    ray.origin.z = from.z
    ray.dir.x = dir.x
    ray.dir.y = dir.y
    ray.dir.z = dir.z
    return this.g.physics.world.castRayAndGetNormal(
      ray,
      reach,
      true,
      undefined,
      GROUP.rayShot,
      undefined,
      this.g.player.vehicle?.body ?? undefined
    )
  }

  update(dt: number) {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]
      f.age += dt
      f.fuse -= dt
      if (f.live) this.fly(f, dt)
      if (f.fuse <= 0 && f.live) this.burst(f)
      if (!f.live && f.fuse <= 0) {
        f.mesh.removeFromParent()
        this.spare.get(f.id)?.push(f.mesh)
        this.flying.splice(i, 1)
      }
    }
    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const s = this.smokes[i]
      s.life -= dt
      s.owed += dt * (s.life > 2 ? 13 : 0)
      while (s.owed > 1) {
        s.owed -= 1
        this.g.fleet.effects.puff(
          SMOKES[s.hue],
          s.at.x + (Math.random() - 0.5) * 2.4,
          s.at.y + 0.2 + Math.random() * 0.7,
          s.at.z + (Math.random() - 0.5) * 2.4,
          1.5,
          0,
          0.35,
          0,
          0.7
        )
      }
      if (s.life <= 0) this.smokes.splice(i, 1)
    }
    this.fires.update(dt, (x, y, z, s) => this.light(x, y, z, s, 0))
  }

  private fly(f: Flying, dt: number) {
    const { g } = this
    const rocket = f.id === 'rockets' || f.id === 'launcher'
    if (rocket) {
      // Festival rockets wander. The real one flies straight.
      const k = f.id === 'rockets' ? 5 * Math.min(1, f.age * 2) : 0.2
      f.vel.x += Math.sin(f.age * 11 + f.hue) * k * dt * 6
      f.vel.y += (Math.cos(f.age * 13 + f.hue * 2) * k * 6 - 1.2) * dt
      f.mesh.quaternion.setFromUnitVectors(Z, F.copy(f.vel).normalize())
      const e = g.fleet.effects
      const [x, y, z] = [f.pos.x, f.pos.y, f.pos.z]
      e.puff(f.id === 'launcher' ? 'smoke' : 'tyre', x, y, z, 0.28, 0, 0, 0, 0.25)
      e.puff('fire', x, y, z, 0.2, 0, 0, 0, 0.15)
      if (f.id === 'rockets') e.sparks(x, y, z, 1, 1.4)
      if (f.age > 1.6 && f.id === 'rockets') f.fuse = 0
    } else if (!f.resting) {
      f.vel.y -= 9.81 * dt
      f.mesh.rotation.x += f.spin.x * dt
      f.mesh.rotation.z += f.spin.z * dt
    }
    if (f.id === 'sutli' || f.id === 'molotov') {
      // The fuse spits and the rag burns.
      F.set(0, 0.07, 0.02).applyQuaternion(f.mesh.quaternion).add(f.pos)
      if (f.id === 'molotov') this.fx.flame(F.x, F.y, F.z, 0.17)
      else if (Math.random() < dt * 40) g.fleet.effects.sparks(F.x, F.y, F.z, 1, 1.2)
    }
    if (f.resting) return
    const l = f.vel.length() * dt
    F.copy(f.vel).normalize()
    let hit: { t: number; n: THREE.Vector3; person: Npc | null } | null = null
    const c = this.cast(f.pos, F, l + 0.05)
    if (c) hit = { t: c.timeOfImpact, n: N.set(c.normal.x, c.normal.y, c.normal.z), person: null }
    if (f.age > 0.06)
      for (const n of g.crowd.all) {
        if (n === f.by || !n.alive || n.downFor > 0 || n.person.isChild) continue
        V.copy(f.pos).addScaledVector(F, l * 0.5)
        const y = V.y - n.pos.y
        if (y < 0 || y > n.person.height || Math.hypot(V.x - n.pos.x, V.z - n.pos.z) > 0.34 + l / 2)
          continue
        hit = { t: 0, n: N.copy(F).negate(), person: n }
        break
      }
    const { player } = g
    if (!hit && f.by !== 'player' && !player.inVehicle) {
      const y = f.pos.y - player.pos.y
      if (
        y > 0 &&
        y < 1.8 &&
        Math.hypot(f.pos.x - player.pos.x, f.pos.z - player.pos.z) < 0.4 + l / 2
      )
        hit = { t: 0, n: N.copy(F).negate(), person: null }
    }
    if (g.world.shoreAt(f.pos.x, f.pos.z) < 0 && f.pos.y < g.world.waterLevel(f.pos.x, f.pos.z)) {
      this.fx.impact('water', f.pos, UP, 2)
      g.sound.play('splash', { at: f.pos, gain: 0.5 })
      f.live = false
      f.fuse = 0
      return
    }
    if (!hit) {
      f.pos.addScaledVector(f.vel, dt)
      f.mesh.position.copy(f.pos)
      return
    }
    f.pos.addScaledVector(F, Math.max(0, hit.t - 0.04))
    f.mesh.position.copy(f.pos)
    if (f.id === 'molotov' || rocket) {
      f.fuse = 0
      return
    }
    if (hit.person && f.id === 'stone') {
      const head = f.pos.y - hit.person.pos.y > hit.person.person.height * 0.82
      F.setY(0).normalize()
      if (f.by === 'player') {
        hit.person.strike(head ? 40 : 20, F, 0.6, head, head ? 'head' : 'chest')
        g.combat.marked(hit.person)
        g.police.crime(hit.person.team === 'police' ? 'hitCop' : 'assault', hit.person.pos)
      }
      g.sound.play('punch', { at: f.pos })
    } else if (!hit.person && f.vel.length() > 3) {
      const v = c && g.fleet.fromCollider(c.collider.handle)
      if (v && f.id === 'stone') {
        W.copy(f.pos).sub(v.position).applyQuaternion(Q.copy(v.quaternion).invert())
        const pane = v.paneAt(W)
        if (pane) g.combat.smash(v, pane)
        else v.damage(0.012, f.pos)
      }
      g.sound.play(v ? 'crashSmall' : 'dryFire', { at: f.pos, gain: 0.35 })
    }
    // Bounce, and settle once it is slow.
    const into = f.vel.dot(hit.n)
    f.vel.addScaledVector(hit.n, -1.35 * into).multiplyScalar(0.62)
    f.spin.multiplyScalar(0.6)
    if (hit.n.y > 0.6 && f.vel.length() < 0.9) {
      f.resting = true
      if (f.id === 'stone') f.fuse = 12
    }
  }

  /** What each thing does at the end of its fuse. */
  private burst(f: Flying) {
    const { g, fx } = this
    const by = f.by === 'player' ? 'player' : 'other'
    f.live = false
    if (f.id === 'stone') return
    f.mesh.visible = false
    const at = f.pos
    if (f.id === 'sutli') this.explode(V2.copy(at).setY(at.y + 0.3), 6.2, 0.95, by)
    else if (f.id === 'launcher') this.explode(V2.copy(at), 8.5, 1.35, by)
    else if (f.id === 'rockets') {
      this.explode(V2.copy(at), 3.8, 0.5, by)
      // A shower of coloured stars.
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * 6.28
        const u = Math.random() * 2 - 1
        const s = 6 + Math.random() * 5
        const r = Math.sqrt(1 - u * u) * s
        g.fleet.effects.puff(
          'star',
          at.x,
          at.y,
          at.z,
          0.22,
          Math.sin(a) * r,
          u * s + 2,
          Math.cos(a) * r,
          0.4,
          HUES[f.hue]
        )
      }
    } else if (f.id === 'smoke') {
      g.sound.play('whoosh', { at, rate: 0.5 })
      this.smokes.push({ at: at.clone(), life: 15, hue: f.hue % SMOKES.length, owed: 14 })
      g.crowd.scare(at, 9)
    } else if (f.id === 'molotov') {
      g.sound.play('bottle', { at })
      g.sound.play('petrolCatches', { at })
      this.light(at.x, at.y + 1, at.z, 90, 0.18)
      fx.mark('scorch', V.set(at.x, g.surface(at.x, at.z, at.y) + 0.02, at.z), UP, 3.4, null, 70)
      for (let i = 0; i < 11; i++) {
        const a = Math.random() * 6.28
        const r = i ? 0.4 + Math.random() * 1.7 : 0
        const [x, z] = [at.x + Math.sin(a) * r, at.z + Math.cos(a) * r]
        const y = g.surface(x, z, at.y + 0.4)
        if (y > at.y + 1.4) continue
        this.fires.light(x, y, z, 0.75 + Math.random() * 0.5, 6 + Math.random() * 5)
      }
      for (let i = 0; i < 10; i++)
        g.fleet.effects.puff('blast', at.x, at.y + 0.3, at.z, 0.6, 0, 1.6, 0, 2.4)
      if (by === 'player') g.police.crime('gunfire', at)
      g.crowd.scare(at, 30)
    }
  }

  /** Whether smoke hides one point from another. */
  hides(a: THREE.Vector3, b: THREE.Vector3) {
    for (const s of this.smokes) {
      if (s.life > 13.6 || s.life < 1) continue
      const dx = b.x - a.x
      const dz = b.z - a.z
      const l = dx * dx + dz * dz || 1
      const t = Math.min(1, Math.max(0, ((s.at.x - a.x) * dx + (s.at.z - a.z) * dz) / l))
      if (Math.hypot(a.x + dx * t - s.at.x, a.z + dz * t - s.at.z) < 2.8) return true
    }
    return false
  }

  clear() {
    for (const f of this.flying) f.mesh.removeFromParent()
    this.flying.length = this.smokes.length = 0
    this.fires.clear()
    this.arc.visible = false
  }
}

const M = new THREE.Matrix4()
const V2 = new THREE.Vector3()
