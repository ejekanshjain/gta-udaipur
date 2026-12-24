import * as THREE from 'three'
import { patch } from '../../render/shared'
import type { Game } from '../game'
import type { Dish } from './catalog'

const LATHE: Record<Dish['served'], { profile: [number, number][]; color: string }> = {
  cup: {
    profile: [
      [0, 0],
      [0.024, 0],
      [0.036, 0.07],
      [0.031, 0.07],
      [0.02, 0.012]
    ],
    color: '#b0603a'
  },
  glass: {
    profile: [
      [0, 0],
      [0.03, 0],
      [0.04, 0.12],
      [0.036, 0.12],
      [0.033, 0.095],
      [0, 0.095]
    ],
    color: '#e9e2d0'
  },
  plate: {
    profile: [
      [0, 0],
      [0.05, 0],
      [0.085, 0.016],
      [0.08, 0.018],
      [0.045, 0.02],
      [0, 0.034]
    ],
    color: '#c08a3c'
  },
  bite: {
    profile: [
      [0, 0],
      [0.028, 0.004],
      [0.036, 0.018],
      [0.026, 0.034],
      [0, 0.038]
    ],
    color: '#b8702a'
  }
}

/** Eating and drinking: the food in your hand, the healing, and the energy that lasts a few minutes. */
export class Meals {
  /** Game time until which you tire half as fast. */
  freshUntil = 0
  private heal = 0
  private until = 0
  private prop: THREE.Mesh | null = null

  constructor(private readonly g: Game) {}

  eat(d: Dish) {
    const { g } = this
    this.stop()
    const { profile, color } = LATHE[d.served]
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
    patch(m, 'meal')
    this.prop = new THREE.Mesh(
      new THREE.LatheGeometry(
        profile.map(([x, y]) => new THREE.Vector2(x, y)),
        18
      ),
      m
    )
    this.prop.position.set(0, -0.02, 0.045)
    g.player.person.bone('handR').add(this.prop)
    g.player.person.play('eat', { loop: true, upper: true })
    this.heal = d.heal
    this.until = g.time + 4
    if (d.energy) this.freshUntil = Math.max(this.freshUntil, g.time) + d.energy * 60
    g.player.stamina = 1
  }

  update(dt: number) {
    if (!this.prop) return
    // Health comes back bite by bite.
    const step = Math.min(this.heal, dt * 28)
    this.heal -= step
    const { player } = this.g
    if (player.state !== 'dead') player.health = Math.min(100, player.health + step)
    if (this.g.time > this.until) this.stop()
  }

  /** Puts the food down. What is left of it still counts. */
  stop() {
    if (!this.prop) return
    const { player } = this.g
    if (player.state !== 'dead') player.health = Math.min(100, player.health + this.heal)
    this.heal = 0
    player.person.stop('eat')
    this.prop.removeFromParent()
    this.prop.geometry.dispose()
    ;(this.prop.material as THREE.Material).dispose()
    this.prop = null
  }
}
