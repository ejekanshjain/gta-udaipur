import * as THREE from 'three'
import { cartMaterial, cartShape } from '../animals/cart'
import { makeProp } from '../people'
import { patch } from '../render/shared'
import { hangSign } from './economy/stall'
import type { Game } from './game'
import { prop } from './life/props'
import { FLAME, HEAT } from './weapons/minigun'
import { weaponModel } from './weapons/models'
import { drawThumbs } from './weapons/thumbs'

/** Kept for good, because a shader goes away with the last material that uses it. */
const kept: THREE.Object3D[] = []

/** One mesh for each kind of material that shops, missions, and side activities make when they need it. */
function spares() {
  const box = new THREE.BoxGeometry()
  const map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  map.needsUpdate = true
  const meal = new THREE.MeshStandardMaterial()
  patch(meal, 'meal')
  return [
    ...[
      cartMaterial(),
      meal,
      new THREE.MeshStandardMaterial(),
      new THREE.MeshStandardMaterial({ map }),
      new THREE.MeshStandardMaterial({ map, emissiveMap: map }),
      new THREE.MeshBasicMaterial(),
      new THREE.MeshBasicMaterial({ fog: false }),
      new THREE.MeshBasicMaterial({ transparent: true, fog: false }),
      new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ transparent: true }),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }),
      new THREE.MeshBasicMaterial({ map, toneMapped: false }),
      new THREE.ShaderMaterial({ ...HEAT, transparent: true }),
      new THREE.ShaderMaterial({ ...FLAME, transparent: true, side: THREE.DoubleSide })
    ].map(m => new THREE.Mesh(box, m)),
    new THREE.Line(box, new THREE.LineBasicMaterial()),
    new THREE.Line(box, new THREE.LineBasicMaterial({ transparent: true })),
    new THREE.Line(box, new THREE.LineBasicMaterial({ transparent: true, fog: false })),
    makeProp('phone'),
    weaponModel('pistol', [], 'plain'),
    prop('lamp'),
    hangSign('Udaipur', 'उदयपुर', '#7a1c16', 1).mesh
  ]
}

/** Prepares everything that would otherwise freeze the picture when it first appears. Runs once, behind the loading screen. */
export async function warmUp(g: Game) {
  const { people, view } = g
  // One look for each kind of person shader: plain, with a normal map, and with henna.
  const looks = ['shirt_1', 'veer', 'meera']
  await people.preload(looks)
  const cast = looks.map(id => people.create(id, 0.5))
  // Their pictures arrive in promises that settle after this one.
  await new Promise(r => setTimeout(r))
  drawThumbs(view.renderer)
  cartShape('camel')
  cartShape('bullock')
  kept.push(...spares())
  const { x, z } = view.focus
  const unlight = g.markers.beacon(x, z, 1)
  await view.warm(kept)
  unlight()
  // three.js throws a shader away with the last material that uses it. One more user each keeps them all.
  for (const p of view.renderer.info.programs ?? []) p.usedTimes++
  for (const p of cast) p.dispose()
}
