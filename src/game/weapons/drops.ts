import * as THREE from 'three'
import type { Game } from '../game'
import { isMelee, isThrown, spec, type WeaponId } from './data'

const P = new THREE.Vector3()
const Q = new THREE.Quaternion()
const S = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

interface Drop {
  id: WeaponId
  o: THREE.Object3D
  rounds: number
  vy: number
  floor: number
  life: number
  turn: number
}

const MOST = 14

/** Weapons lying on the ground. Walk over one to take it. */
export class Drops {
  readonly group = new THREE.Group()
  private readonly all: Drop[] = []

  constructor(private readonly g: Game) {}

  /** Lets a model fall from wherever it is now, such as a hand. */
  add(id: WeaponId, o: THREE.Object3D, rounds: number) {
    o.updateWorldMatrix(true, false)
    o.matrixWorld.decompose(P, Q, S)
    if (this.all.length >= MOST) this.remove(0)
    this.group.add(o)
    o.matrixAutoUpdate = true
    o.position.copy(P)
    o.visible = true
    const floor = this.g.surface(P.x, P.z, P.y) + 0.025
    this.all.push({ id, o, rounds, vy: 1.2, floor, life: 90, turn: Math.random() * 6 })
    this.g.sound.play('dryFire', { at: P, gain: 0.4, rate: 0.6 })
  }

  update(dt: number) {
    const { player, time, combat, sound } = this.g
    for (let i = this.all.length - 1; i >= 0; i--) {
      const d = this.all[i]
      d.life -= dt
      if (d.life <= 0) {
        this.remove(i)
        continue
      }
      const { o } = d
      if (o.position.y > d.floor) {
        d.vy -= 9.81 * dt
        o.position.y = Math.max(d.floor, o.position.y + d.vy * dt)
        const k = Math.min(1, dt * 14)
        // It lands flat on its side.
        o.quaternion.slerp(Q.setFromAxisAngle(UP, d.turn).multiply(SIDE), k)
      }
      if (d.life < 87 || time < 0) o.scale.setScalar(1 + Math.max(0, Math.sin(time * 5)) * 0.06)
      if (
        player.state !== 'foot' ||
        d.life > 89.4 ||
        Math.hypot(o.position.x - player.pos.x, o.position.z - player.pos.z) > 0.95 ||
        Math.abs(o.position.y - player.pos.y) > 1.2
      )
        continue
      const w = spec(d.id)
      const had = combat.ammo[d.id]
      if (had.owned && (isMelee(d.id) || had.spare >= w.most)) continue
      const rounds = isMelee(d.id)
        ? 0
        : isThrown(d.id)
          ? 1
          : Math.max(d.rounds, Math.ceil(w.clip / 2))
      const fresh = !had.owned
      combat.give(d.id, rounds)
      sound.play('pickup', { at: player.pos })
      this.g.notify(
        fresh ? w.name : `${w.name} Ammo`,
        fresh ? 'Added to your weapons.' : `+${rounds}`
      )
      this.remove(i)
    }
  }

  private remove(i: number) {
    this.all[i].o.removeFromParent()
    this.all.splice(i, 1)
  }

  clear() {
    while (this.all.length) this.remove(0)
  }
}

const SIDE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2)
