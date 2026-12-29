import * as THREE from 'three'
import { toGeometry } from '../../render/materials'
import { patch } from '../../render/shared'
import { L } from '../../world/layers'
import { MeshBuilder } from '../../world/mesh'
import { at, type Spot } from '../../world/props'
import { Solid } from '../../world/tile'
import type { Game } from '../game'
import type { Npc } from '../npc'
import { fields, num } from '../save'
import { store } from '../store'
import { isGun } from '../weapons/data'
import { bribePrice, tillCash, walletCash } from './bills'
import type { Desk } from './counter'
import type { Economy } from './index'
import { ATMS, type Shop } from './places'
import { hangSign } from './stall'

const MOST = 24
const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)
const S = new THREE.Vector3()
const P = new THREE.Vector3()
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0)

interface Drop {
  x: number
  y: number
  z: number
  cash: number
  until: number
}

interface Atm {
  id: string
  group: THREE.Group
  y: number
  broken: boolean
  dispose: () => void
}

interface Heist {
  shop: Shop
  keeper: Npc
  /** 0 to 1 as the bag fills. */
  bag: number
  /** Seconds since you last pointed at them. */
  slack: number
  /** Seconds until they reach the bell. */
  alarm: number
  rang: boolean
}

/** Cash on the street: dropped wallets, cash machines, robbed tills, people held up, and bribes. */
export class Street {
  private readonly drops: Drop[] = []
  private readonly wallets: THREE.InstancedMesh
  private readonly atms = new Map<string, Atm>()
  private atAtm = 0
  private heist: Heist | null = null
  /** Someone with their hands up, and how long you have looked away. */
  private held: { n: Npc; slack: number } | null = null
  /** Day on which each robbed shop has cash again. */
  private readonly empty = new Map<string, number>()
  /** People you already robbed. Their pockets stay empty. */
  private readonly broke = new WeakSet<Npc>()
  private bellAt = 0
  private bellUntil = 0
  private readonly bell = new THREE.Vector3()

  constructor(
    private readonly g: Game,
    private readonly e: Economy
  ) {
    const m = new THREE.MeshStandardMaterial({ color: '#7fae62', roughness: 0.7 })
    patch(m, 'cash', {
      emissive: 'totalEmissiveRadiance += vec3(0.14, 0.3, 0.08) * (0.55 + 0.45 * sin(uTime * 5.0));'
    })
    this.wallets = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.05, 0.12), m, MOST)
    this.wallets.frustumCulled = false
    this.wallets.castShadow = true
    this.wallets.visible = false
    for (let i = 0; i < MOST; i++) this.wallets.setMatrixAt(i, HIDE)
    g.view.scene.add(this.wallets)
  }

  /** Leaves cash on the ground. The oldest goes when there is too much. */
  drop(x: number, z: number, cash: number, y = this.g.surface(x, z)) {
    if (cash <= 0) return
    if (this.drops.length >= MOST) this.drops.shift()
    this.drops.push({ x, y, z, cash, until: this.g.time + 90 })
    this.lay()
  }

  private lay() {
    this.wallets.visible = this.drops.length > 0
    for (let i = 0; i < MOST; i++) {
      const d = this.drops[i]
      this.wallets.setMatrixAt(
        i,
        d
          ? M.compose(P.set(d.x, d.y + 0.05, d.z), Q.setFromAxisAngle(UP, i * 1.7), S.set(1, 1, 1))
          : HIDE
      )
    }
    this.wallets.instanceMatrix.needsUpdate = true
  }

  /** Someone was hurt. Those who fall may lose their wallet. */
  hurt(n: Npc, dead: boolean) {
    if (n.team === 'police' || n.team === 'friend' || n.person.isChild) return
    const r = (n.person.seed * 13.7) % 1
    if (dead ? r > 0.2 : r > 0.82)
      this.drop(n.pos.x + 0.4, n.pos.z + 0.2, walletCash(n.look.startsWith('tourist'), r))
  }

  /** A blast close to a cash machine tears it open. */
  blast(at: THREE.Vector3, radius: number) {
    for (const a of this.atms.values()) {
      const s = ATMS.find(q => q.id === a.id)
      if (!s || a.broken || Math.hypot(s.x - at.x, s.z - at.z) > radius * 0.6 + 1) continue
      a.broken = true
      this.empty.set(a.id, this.e.day + 2)
      for (let i = 0; i < 7; i++)
        this.drop(
          s.x + s.dz * (1 + Math.random() * 2) + (Math.random() - 0.5) * 3,
          s.z - s.dx * (1 + Math.random() * 2) + (Math.random() - 0.5) * 3,
          60 + Math.floor(Math.random() * 12) * 10
        )
      this.ring(s.x, s.z, 25)
      this.g.police.crime('gunfire', at)
    }
  }

  private ring(x: number, z: number, seconds: number) {
    this.bell.set(x, this.g.surface(x, z) + 2.5, z)
    this.bellUntil = this.g.time + seconds
  }

  private get gun() {
    const { player, combat } = this.g
    return player.aiming && isGun(combat.current)
  }

  /** Whether your sights are on someone. */
  private aimed(n: Npc, range: number) {
    const { player, camera } = this.g
    const dx = n.pos.x - player.pos.x
    const dz = n.pos.z - player.pos.z
    const d = Math.hypot(dx, dz)
    return d < range && (dx * Math.sin(camera.yaw) + dz * Math.cos(camera.yaw)) / (d || 1) > 0.93
  }

  /** Points a gun at a shopkeeper. The till empties into a bag while you keep it up. Returns true during a robbery. */
  threaten(shop: Shop, keeper: Npc) {
    if (this.heist?.keeper === keeper) return true
    if (this.heist || !this.gun || !this.aimed(keeper, 6) || this.g.missions.active) return false
    const { person } = keeper
    person.stop()
    if ((person.seed * 7.7) % 1 > 0.86) {
      // Some of them have had enough of this.
      keeper.keep = false
      keeper.setMood('hunt')
      this.g.notify(shop.keeperName, 'Forty years I built this shop! Come here!', 'bad')
      this.g.police.crime('assault', keeper.pos)
      return true
    }
    if ((this.empty.get(shop.id) ?? -1) > this.e.day) {
      person.play('handsUp', { loop: true })
      this.g.notify(shop.keeperName, 'The till is empty! Somebody already robbed me!', 'info')
    } else {
      person.play('handsUp', { loop: true, upper: true })
      this.g.notify(shop.keeperName, 'Take it, take it! Do not shoot!', 'info')
    }
    person.feel('worried')
    this.g.talk.cry(keeper, 'gasp')
    this.heist = {
      shop,
      keeper,
      bag: 0,
      slack: 0,
      alarm: 6 + ((person.seed * 3.1) % 1) * 7,
      rang: false
    }
    return true
  }

  /** Rings the bell under the counter and brings the police. It rings once for each robbery. */
  private alarm(h: Heist) {
    if (h.rang) return
    h.rang = true
    const { g } = this
    this.ring(h.shop.x, h.shop.z, 40)
    g.police.crime('theft', h.keeper.pos)
    if (g.police.stars < 2) g.police.set(2)
    g.notify(
      'Alarm',
      `${h.shop.keeperName} pressed the bell under the counter. The police are coming.`,
      'bad'
    )
  }

  private rob(dt: number) {
    const h = this.heist
    if (!h) return
    const { g } = this
    const { keeper: k, shop } = h
    const end = (closed: boolean) => {
      this.heist = null
      store.set({ counter: null })
      if (!k.gone && k.alive) {
        k.person.stop('handsUp')
        if (closed) {
          k.person.play('cower', { loop: true })
          k.mood = 'cower'
        }
      }
    }
    if (k.gone || !k.alive || g.player.state === 'dead') return end(false)
    h.slack = this.gun && this.aimed(k, 8) ? 0 : h.slack + dt
    h.alarm -= dt
    if (h.alarm < 0) this.alarm(h)
    if (h.slack > 4) {
      // Look away for too long and he ducks behind the counter.
      this.alarm(h)
      return end(true)
    }
    if ((this.empty.get(shop.id) ?? -1) > this.e.day) {
      if (h.slack > 1) end(true)
      return
    }
    if (h.slack < 0.5) h.bag += dt / 7
    store.set({
      counter: { label: 'Till', value: Math.min(100, Math.round(h.bag * 100)), of: 100 }
    })
    if (h.bag < 1) return
    const cash = tillCash(shop.kind, Math.random())
    this.empty.set(shop.id, this.e.day + 1)
    // He throws the bag past you, so you have to turn away to get it.
    this.drop(shop.x + shop.dz * 2.6 + shop.dx * 1.6, shop.z - shop.dx * 2.6 + shop.dz * 1.6, cash)
    this.e.feed.post('robbery', shop.name)
    g.notify('Till Emptied', 'The bag is on the ground. Pick it up and run.', 'good')
    this.alarm(h)
    end(true)
  }

  /** People on the street put their hands up when you point a gun at them from close by. */
  private holdUp(dt: number) {
    const { g } = this
    const { held } = this
    if (held) {
      const { n } = held
      if (n.gone || !n.alive || n.downFor > 0 || n.mood !== 'scripted') {
        this.held = null
        return
      }
      n.halt(dt)
      n.face(g.player.pos.x, g.player.pos.z, dt)
      held.slack = this.gun && this.aimed(n, 9) ? 0 : held.slack + dt
      if (held.slack > 2.2) this.release(n)
      return
    }
    if (!this.gun || g.missions.active || this.heist) return
    const n = g.crowd.nearest(
      g.player.pos,
      6,
      q =>
        q.mood === 'calm' &&
        !q.keep &&
        q.team === 'civilian' &&
        !q.person.isChild &&
        !this.broke.has(q) &&
        this.aimed(q, 6)
    )
    if (!n) return
    const r = (n.person.seed * 5.3) % 1
    if (r > 0.82) {
      n.setMood('hunt')
      g.talk.react(n, 'weapon', { loud: 1.4 }) || g.talk.cry(n, 'gasp')
    } else if (r > 0.6) g.crowd.scare(n.pos, 6)
    else {
      n.person.stop()
      n.person.play('handsUp', { loop: true })
      n.person.feel('worried')
      n.setMood('scripted')
      this.held = { n, slack: 0 }
    }
    g.police.crime('assault', n.pos)
  }

  private release(n: Npc) {
    this.held = null
    n.mood = 'calm'
    n.person.stop('handsUp')
    this.g.crowd.scare(n.pos, 7)
  }

  private here() {
    const p = this.g.player
    if (p.inVehicle || p.state !== 'foot') return null
    for (const a of ATMS) {
      const s = this.atms.get(a.id)
      if (
        s &&
        Math.hypot(a.x + a.dz * 0.7 - p.pos.x, a.z - a.dx * 0.7 - p.pos.z) < 1.4 &&
        Math.abs(p.pos.y - s.y) < 2
      )
        return s
    }
    return null
  }

  /** The officer about to arrest you, when a little money could change their mind. */
  private officer() {
    const { police, player } = this.g
    if (!police.stars || police.stars > 2 || player.inVehicle || !police.arresting) return null
    return this.g.crowd.nearest(player.pos, 5, n => n.team === 'police' && n.alive)
  }

  /** What it costs to walk free, while an officer waits for you to give up. */
  offer() {
    const { police, money } = this.g
    const n = this.officer() ? bribePrice(police.stars, money) : 0
    return n && n <= money + this.e.bank ? `Press {E} to offer the officer ₹${n}, or run` : ''
  }

  prompt() {
    if (this.heist) return 'Keep your weapon on the shopkeeper'
    if (this.held) return 'Press {E} to take their wallet'
    const a = this.here()
    if (!a) return ''
    return a.broken ? 'This machine is out of order' : 'Press {E} to use the cash machine'
  }

  use() {
    const { g, e } = this
    const cop = this.officer()
    if (cop) {
      const n = bribePrice(g.police.stars, g.money)
      if (!e.charge(n, 'The officer')) return true
      if (Math.random() < 0.22) {
        g.police.set(g.police.stars + 1)
        g.notify(
          'Bribing an Officer',
          'You found the honest one. He kept the money as evidence.',
          'bad'
        )
      } else {
        // The officers walk off instead of vanishing, and your hands come down. It is no escape to boast of.
        g.police.set(0)
        g.police.escaped = false
        g.notify('Matter Settled', 'He counts it twice and forgets your face.', 'good')
      }
      return true
    }
    const { held } = this
    if (held) {
      const { n } = held
      const cash = walletCash(n.look.startsWith('tourist'), (n.person.seed * 9.1) % 1)
      this.broke.add(n)
      n.person.play('take', { upper: true })
      g.pay(cash)
      g.sound.play('pickup')
      g.police.crime('theft', n.pos)
      e.feed.post('wallet')
      this.release(n)
      return true
    }
    const a = this.here()
    if (!a) return false
    if (!a.broken) e.counter.open(this.machine(a))
    return true
  }

  private machine(a: Atm): Desk {
    const { g, e } = this
    const s = ATMS.find(q => q.id === a.id) ?? ATMS[0]
    const steps = [500, 2000, 10000]
    return {
      title: 'Mewar Sahakari Bank',
      hindi: 'मेवाड़ सहकारी बैंक',
      greeting: `Balance ₹${e.bank.toLocaleString('en-IN')}. Nobody can take this from you.`,
      verb: 'Go',
      shelves: () => [
        {
          name: 'Deposit',
          rows: [
            ...steps.map(n => ({
              id: `in-${n}`,
              name: `Deposit ₹${n.toLocaleString('en-IN')}`,
              note: 'Money in the bank is safe from hospitals, bail, and thieves.',
              price: null,
              state: g.money < n ? ('locked' as const) : undefined
            })),
            {
              id: 'in-all',
              name: 'Deposit Everything',
              note: `You carry ₹${g.money.toLocaleString('en-IN')}.`,
              price: null,
              state: g.money ? undefined : ('locked' as const)
            }
          ]
        },
        {
          name: 'Withdraw',
          rows: [
            ...steps.map(n => ({
              id: `out-${n}`,
              name: `Withdraw ₹${n.toLocaleString('en-IN')}`,
              note: 'Shops take your card too, so you seldom need cash.',
              price: null,
              state: e.bank < n ? ('locked' as const) : undefined
            })),
            {
              id: 'out-all',
              name: 'Withdraw Everything',
              note: `The account holds ₹${e.bank.toLocaleString('en-IN')}.`,
              price: null,
              state: e.bank ? undefined : ('locked' as const)
            }
          ]
        }
      ],
      pick: id => {
        const [way, n] = id.split('-')
        e.transfer(
          way === 'in' ? (n === 'all' ? g.money : Number(n)) : -(n === 'all' ? e.bank : Number(n))
        )
        return `Balance ₹${e.bank.toLocaleString('en-IN')}. Please do not forget your card.`
      },
      frame: shot => {
        shot.fov = 44
        shot.eye.set(s.x + s.dz * 3.4 + s.dx * 0.9, a.y + 1.9, s.z - s.dx * 3.4 + s.dz * 0.9)
        shot.look.set(s.x - s.dz * 0.4 - s.dx * 0.9, a.y + 1.35, s.z + s.dx * 0.4 - s.dz * 0.9)
      }
    }
  }

  /** Days on which robbed tills fill again. */
  write() {
    return Object.fromEntries([...this.empty].filter(([, day]) => day > this.e.day))
  }

  read(data: unknown) {
    this.empty.clear()
    for (const [id, day] of Object.entries(fields(data))) this.empty.set(id, num(day, 0))
  }

  /** Whether a shop stays shut because it was robbed today. */
  robbed(id: string) {
    return (this.empty.get(id) ?? -1) > this.e.day
  }

  update(dt: number) {
    const { g } = this
    this.rob(dt)
    this.holdUp(dt)
    if (g.time < this.bellUntil && g.time > this.bellAt) {
      this.bellAt = g.time + 0.33
      g.sound.play('bell', { at: this.bell, rate: 1.5 })
    }
    const p = g.player
    if (this.drops.length) {
      let changed = false
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const d = this.drops[i]
        const near =
          !p.inVehicle &&
          p.state === 'foot' &&
          Math.hypot(d.x - p.pos.x, d.z - p.pos.z) < 1.1 &&
          Math.abs(d.y - p.pos.y) < 1.6
        if (near) {
          g.pay(d.cash)
          g.sound.play('pickup')
        }
        if (near || g.time > d.until) {
          this.drops.splice(i, 1)
          changed = true
        }
      }
      if (changed) this.lay()
    }
    if (g.time < this.atAtm) return
    this.atAtm = g.time + 0.6
    for (const s of ATMS) {
      const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z)
      const a = this.atms.get(s.id)
      if (a && d > 150) this.take(a)
      else if (!a && d < 110) this.stand(s)
      else if (a) a.broken = this.robbed(s.id)
    }
  }

  private take(a: Atm) {
    this.g.view.scene.remove(a.group)
    this.g.physics.removeStatic(a.id)
    a.dispose()
    this.atms.delete(a.id)
  }

  clear() {
    for (const a of [...this.atms.values()]) this.take(a)
    this.drops.length = 0
    this.lay()
    this.heist = null
    this.held = null
  }

  /** A booth with a glowing screen. */
  private stand(a: (typeof ATMS)[number]) {
    const { g } = this
    const y = Math.max(g.ground.at(a.x, a.z), g.ground.at(a.x - a.dz * 1.4, a.z + a.dx * 1.4))
    const m = new MeshBuilder(a.x, a.z)
    const solid = new Solid()
    const s: Spot = { ...a, y }
    const box = (
      u: number,
      v: number,
      up: number,
      size: readonly [number, number, number],
      c: readonly [number, number, number],
      hard = true
    ) => {
      const p = at(s, u, v)
      m.box(p[0], y + up, p[1], size[0], size[1], size[2], a.dx, a.dz, L.PAINT, c, 1)
      if (hard) solid.box(p[0], y + up, p[1], size[0], size[1], size[2], a.dx, a.dz)
    }
    box(0, -0.75, -0.7, [0.85, 0.76, 0.75], [170, 168, 160])
    box(0, -1.42, 0, [0.85, 2.4, 0.06], [28, 74, 110])
    for (const k of [-1, 1]) box(k * 0.82, -0.8, 0, [0.04, 2.4, 0.66], [34, 86, 126])
    box(0, -0.75, 2.4, [0.95, 0.1, 0.85], [230, 170, 40])
    box(0, -1.05, 0.06, [0.42, 1.5, 0.3], [206, 208, 204])
    box(0, -0.74, 0.9, [0.3, 0.05, 0.06], [60, 62, 66], false)
    const body = new THREE.Mesh(toGeometry(m.build()), g.view.cityMaterial)
    body.position.set(a.x, 0, a.z)
    body.castShadow = body.receiveShadow = true
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.34),
      new THREE.MeshBasicMaterial({ color: '#4fb8e8' })
    )
    const [gx, gz] = at(s, 0, -0.74)
    glow.position.set(gx, y + 1.3, gz)
    const turn = Math.atan2(a.dz, -a.dx)
    glow.rotation.y = turn
    const sign = hangSign('Mewar Sahakari ATM', 'मेवाड़ सहकारी एटीएम', '#1c4a6e', 1.9)
    const [bx, bz] = at(s, 0, 0.12)
    sign.mesh.position.set(bx, y + 2.68, bz)
    sign.mesh.rotation.y = turn
    const group = new THREE.Group()
    group.add(body, glow, sign.mesh)
    g.view.scene.add(group)
    g.physics.addStatic(a.id, {
      pos: new Float32Array(solid.pos),
      index: new Uint32Array(solid.index)
    })
    this.atms.set(a.id, {
      id: a.id,
      group,
      y,
      broken: this.robbed(a.id),
      dispose: () => {
        body.geometry.dispose()
        glow.geometry.dispose()
        ;(glow.material as THREE.Material).dispose()
        sign.dispose()
      }
    })
  }

  *blips() {
    for (const a of ATMS)
      yield { id: a.id, x: a.x, z: a.z, kind: 'cash' as const, label: 'Cash Machine' }
  }
}
