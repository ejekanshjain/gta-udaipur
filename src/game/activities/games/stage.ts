import * as THREE from 'three'
import type { Game } from '../../game'
import type { Script } from '../../missions/script'

/** Clears passers-by off a playing area and keeps them out until the game ends. */
export function fence(m: Script, x: number, z: number, radius: number) {
  const { g } = m
  let look = 0
  m.always(() => {
    if (m.clock < look) return
    look = m.clock + 0.7
    for (const n of g.crowd.all) {
      if (n.keep || n.mood === 'scripted') continue
      if (Math.hypot(n.pos.x - x, n.pos.z - z) < radius) g.crowd.drop(n)
    }
  })
}

/** A fixed camera for a game. Change eye and look to move it. */
export function film(g: Game, fov: number) {
  const shot = { eye: new THREE.Vector3(), look: new THREE.Vector3(), fov }
  g.camera.shot = shot
  return shot
}

/** Lets you walk away from a game at any time. */
export function canLeave(m: Script) {
  m.always(() => {
    if (m.g.input.hit('enter')) m.lose('You walked away.')
  })
}

/** A plain coloured mesh that takes light and haze like the rest of the street. */
export const solid = (color: string, roughness = 0.8) =>
  new THREE.MeshStandardMaterial({ color, roughness })
