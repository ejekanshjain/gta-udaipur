import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { Vehicle } from '../../vehicles'
import type { Script } from '../missions/script'

const LONG = 3.6
const A = new THREE.Vector3()
const B = new THREE.Vector3()

/** Sends you to a broken vehicle, ties it on with E, and waits until both reach a place. */
export async function tow(
  m: Script,
  v: Vehicle,
  car: Vehicle,
  to: { x: number; z: number },
  onHook: () => void
) {
  const { g } = m
  const back = { x: 0, y: 0.55, z: -v.spec.size.z / 2 - 0.05 }
  const front = { x: 0, y: 0.45, z: car.spec.size.z / 2 + 0.05 }
  const line = new THREE.BufferGeometry()
  const pts = new Float32Array(3 * 9)
  line.setAttribute('position', new THREE.BufferAttribute(pts, 3))
  const rope = new THREE.Line(line, new THREE.LineBasicMaterial({ color: '#d9b36a' }))
  rope.frustumCulled = false
  let joint: RAPIER.ImpulseJoint | null = null
  let strain = 0
  /** The rope is as long as the gap you tied it over. */
  let long = LONG
  /** Where the vehicle stood when you tied it on. */
  const tied = new THREE.Vector3()
  const world = g.physics.world
  const ends = () => {
    A.set(back.x, back.y, back.z).applyQuaternion(v.quaternion).add(v.position)
    B.set(front.x, front.y, front.z).applyQuaternion(car.quaternion).add(car.position)
    return A.distanceTo(B)
  }
  const free = () => {
    if (joint) world.removeImpulseJoint(joint, true)
    joint = null
    g.view.scene.remove(rope)
    if ('free' in car.sim) car.sim.free = false
    car.input.steer = 0
    car.input.handbrake = true
  }
  m.always(() => {
    if (!joint) return
    const gap = ends()
    // Steer the wheels of the towed vehicle after the rope.
    const h = Math.atan2(A.x - B.x, A.z - B.z) - car.heading
    const a = Math.atan2(Math.sin(h), Math.cos(h))
    car.input.steer = THREE.MathUtils.clamp(-a * 1.8, -1, 1)
    car.input.throttle = 0
    car.input.handbrake = false
    // A slack rope hangs, and a tight one runs straight.
    const slack = Math.max(0, long - gap) * 0.3
    for (let i = 0; i < 9; i++) {
      const t = i / 8
      pts[i * 3] = A.x + (B.x - A.x) * t
      pts[i * 3 + 1] = A.y + (B.y - A.y) * t - Math.sin(t * Math.PI) * slack
      pts[i * 3 + 2] = A.z + (B.z - A.z) * t
    }
    line.attributes.position.needsUpdate = true
    // Yanking it at speed or dragging it sideways past a corner snaps it.
    strain = gap > long + 1.4 ? strain + 1 / 60 : 0
    if (strain > 0.7 || gap > long + 4) {
      free()
      // One that is wedged goes back on the road, or it would snap the next rope too.
      const r = g.world.nearestRoad(
        car.position.x,
        car.position.z,
        30,
        e => g.world.edgeClass[e] <= 5
      )
      if (r && car.position.distanceTo(tied) < 8) {
        const way = r.dx * Math.sin(car.heading) + r.dz * Math.cos(car.heading) < 0 ? -1 : 1
        const h = Math.atan2(r.dx * way, r.dz * way)
        car.place(r.x, g.surface(r.x, r.z, car.position.y) + 0.3, r.z, h)
      }
      g.sound.play('whoosh')
      g.activities.banner('Snap!', 'Hook it up again, and pull gently.', 'bad')
    }
  })
  m.failIf(() => car.wrecked, 'The customer wanted it back in one piece.')
  try {
    for (;;) {
      m.objective(`Back up to the ${car.spec.name}`)
      const stop = m.track(car, 'objective', car.spec.name)
      await m.until(() => {
        const near = ends() < LONG + 2.8 && Math.abs(v.speed) < 3 && g.player.vehicle === v
        if (near !== g.activities.hook) g.activities.hook = near
        return near && g.input.hit('use')
      })
      g.activities.hook = false
      stop()
      car.mode = 'driven'
      car.engineOn = false
      if ('free' in car.sim) car.sim.free = true
      long = Math.max(LONG, ends())
      joint = world.createImpulseJoint(
        RAPIER.JointData.rope(long, back, front),
        v.body,
        car.body,
        true
      )
      strain = 0
      tied.copy(car.position)
      g.view.scene.add(rope)
      g.sound.play('doorClose', { at: car.position })
      onHook()
      const beacon = g.markers.beacon(to.x, to.z, 9)
      g.setGoal({ x: to.x, z: to.z, label: 'Garage', kind: 'garage' })
      m.objective('Tow it to Pappu’s garage')
      await m.until(
        () =>
          !joint ||
          (Math.hypot(car.position.x - to.x, car.position.z - to.z) < 22 && Math.abs(v.speed) < 3)
      )
      beacon()
      g.setGoal(null)
      if (joint) break
    }
  } finally {
    g.activities.hook = false
    free()
    line.dispose()
  }
  m.objective('')
  m.halt(car)
}
