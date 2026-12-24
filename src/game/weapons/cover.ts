import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import type { Game } from '../game'
import { GROUP } from '../physics'

const V = new THREE.Vector3()

/** Taking cover: the hero backs onto a wall or vehicle, slides along it, and leans out to shoot. */
export class Cover {
  active = false
  /** Points away from the wall. */
  private nx = 0
  private nz = 0
  /** The wall ends below the shoulders, so you crouch and shoot over it. */
  low = false
  /** 1 leans out to the left along the wall, -1 to the right, 0 is behind it. */
  lean = 0
  private side = 1
  private edgeL = false
  private edgeR = false
  private leaveFor = 0
  private readonly from = new THREE.Vector3()
  private stepping = false
  private readonly ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })

  constructor(private readonly g: Game) {}

  private cast(x: number, y: number, z: number, dx: number, dz: number, reach: number) {
    const { ray } = this
    ray.origin.x = x
    ray.origin.y = y
    ray.origin.z = z
    ray.dir.x = dx
    ray.dir.y = 0
    ray.dir.z = dz
    return this.g.physics.world.castRayAndGetNormal(ray, reach, true, undefined, GROUP.rayCover)
  }

  /** Looks for something to hide behind: the way you push, then the way you face, then all around. */
  enter() {
    const { player, camera, input } = this.g
    const { x, y, z } = player.pos
    const push = Math.hypot(input.moveX, input.moveY) > 0.3
    const first = push ? camera.yaw - Math.atan2(input.moveX, input.moveY) : player.heading
    let best: { d: number; nx: number; nz: number } | null = null
    for (const a of [0, 0.5, -0.5, 1, -1, 1.7, -1.7, 2.4, -2.4, 3.14]) {
      const h = first + a
      const hit = this.cast(x, y + 0.55, z, Math.sin(h), Math.cos(h), a === 0 ? 2.6 : 1.7)
      if (!hit || Math.abs(hit.normal.y) > 0.45) continue
      const d = hit.timeOfImpact + Math.abs(a) * 0.7
      if (!best || d < best.d) best = { d, nx: hit.normal.x, nz: hit.normal.z }
    }
    if (!best) return false
    const l = Math.hypot(best.nx, best.nz) || 1
    this.nx = best.nx / l
    this.nz = best.nz / l
    this.active = true
    this.span = 3
    this.lean = 0
    this.leaveFor = 0
    this.stepping = false
    this.probe()
    return true
  }

  leave() {
    if (!this.active) return
    this.active = false
    this.lean = 0
    this.stepping = false
    this.g.player.face = null
  }

  /** Reads the wall behind the hero: how high it is and where it ends. Returns false when it is gone. */
  private probe() {
    const { x, y, z } = this.stepping ? this.from : this.g.player.pos
    const { nx, nz } = this
    const back = this.cast(x, y + 0.55, z, -nx, -nz, this.span)
    if (!back) return false
    // Once you reach the wall, losing touch with it ends the cover.
    if (back.timeOfImpact < 0.7) this.span = 1.1
    if (Math.abs(back.normal.y) < 0.45) {
      // Follow gentle bends in the wall.
      const l = Math.hypot(back.normal.x, back.normal.z) || 1
      const dot = (back.normal.x * nx + back.normal.z * nz) / l
      if (dot > 0.6) {
        this.nx += (back.normal.x / l - nx) * 0.3
        this.nz += (back.normal.z / l - nz) * 0.3
        const k = Math.hypot(this.nx, this.nz)
        this.nx /= k
        this.nz /= k
      }
    }
    this.low = !this.cast(x, y + 1.42, z, -nx, -nz, 1.3)
    // Left along the wall, as the hero sees it with their back to it.
    const [tx, tz] = [nz, -nx]
    // An end counts only when there is room to step out of it. An inside corner has none.
    const open = (s: number) =>
      !this.cast(x, y + 0.7, z, tx * s, tz * s, 1.05) &&
      !this.cast(x + tx * 0.5 * s, y + 0.55, z + tz * 0.5 * s, -nx, -nz, 1.2)
    this.edgeL = open(1)
    this.edgeR = open(-1)
    this.gap = back.timeOfImpact
    return true
  }
  private gap = 0
  /** How far behind you the wall may be. It starts long, while you run up to it. */
  private span = 3

  /** Turns the stick into sliding along the wall, or into a step out to shoot. */
  steer(want: { x: number; z: number; speed: number }, dt: number, aiming: boolean) {
    const { player, input, camera } = this.g
    if (player.state !== 'foot' || player.frozen) {
      this.leave()
      return
    }
    if (!this.probe()) {
      this.leave()
      return
    }
    const { nx, nz } = this
    const [tx, tz] = [nz, -nx]
    const along = (want.x * tx + want.z * tz) * (want.speed > 0 ? 1 : 0)
    const out = (want.x * nx + want.z * nz) * (want.speed > 0 ? 1 : 0)
    // Pushing away from the wall or running lets go.
    this.leaveFor = out > 0.75 && !aiming ? this.leaveFor + dt : 0
    if (this.leaveFor > 0.22 || input.hit('jump') || (input.held('sprint') && out > 0.2)) {
      this.leave()
      return
    }
    if (Math.abs(along) > 0.2) this.side = Math.sign(along)
    if (aiming && !this.stepping) {
      this.stepping = true
      this.from.copy(player.pos)
      // Lean round the nearer end, on the side you look past. A low wall needs no step.
      const f = camera.forward
      const look = Math.sign(f.x * tx + f.z * tz) || this.side
      this.lean =
        this.low && !this.edgeL && !this.edgeR
          ? 0
          : this.edgeL && this.edgeR
            ? look
            : this.edgeL
              ? 1
              : this.edgeR
                ? -1
                : 0
    }
    if (this.stepping) {
      const to = V.copy(this.from)
      if (aiming) {
        to.x += tx * this.lean * 0.72 + (this.low ? nx * 0.08 : 0)
        to.z += tz * this.lean * 0.72 + (this.low ? nz * 0.08 : 0)
      }
      const dx = to.x - player.pos.x
      const dz = to.z - player.pos.z
      const d = Math.hypot(dx, dz)
      if (!aiming && d < 0.12) {
        this.stepping = false
        this.lean = 0
      }
      want.x = d > 0.03 ? dx / d : 0
      want.z = d > 0.03 ? dz / d : 0
      want.speed = Math.min(3.2, d * 9)
      player.face = null
      if (!aiming) player.face = this.heading
      return
    }
    // Stop at an open end instead of walking out of it.
    const blocked = (along > 0 && this.edgeL) || (along < 0 && this.edgeR)
    const hug = (this.gap - 0.42) * 6
    const slide = blocked || Math.abs(along) < 0.2 ? 0 : Math.sign(along) * 1.5
    want.x = tx * slide - nx * hug
    want.z = tz * slide - nz * hug
    want.speed = Math.hypot(want.x, want.z)
    if (want.speed > 0.001) {
      want.x /= want.speed
      want.z /= want.speed
    }
    if (want.speed < 0.12) want.speed = 0
    want.speed = Math.min(want.speed, this.gap > 0.8 ? 4.6 : 2.2)
    player.face = this.heading
  }

  /** Back to the wall, turned a little the way you slide. */
  private get heading() {
    return Math.atan2(this.nx, this.nz) + (this.low ? 0 : this.side * 0.35)
  }

  /** Metres to the right that the camera should stand, so it looks past the end you lean out of. */
  shoulder(yaw: number, normal: number) {
    if (!this.active || !this.lean) return normal
    // The camera's right is (-cos yaw, sin yaw), and left along the wall is (nz, -nx).
    const right = (-Math.cos(yaw) * this.nz - Math.sin(yaw) * this.nx) * this.lean
    return right < -0.2 ? -normal : normal
  }

  get crouched() {
    return this.active && this.low && !this.stepping
  }

  /** Firing without aiming keeps the body behind the wall. */
  get blind() {
    return this.active && !this.stepping
  }

  /** Where a blind shot leaves from: over the top of a low wall, or round the nearer end. */
  blindFrom(out: THREE.Vector3) {
    const p = this.g.player.pos
    const [tx, tz] = [this.nz, -this.nx]
    const s = this.edgeL ? 1 : this.edgeR ? -1 : 0
    out.set(p.x, p.y + (this.low ? 1.5 : 1.35), p.z)
    if (!this.low) {
      out.x += tx * s * 0.75
      out.z += tz * s * 0.75
    }
    return this.low || s !== 0
  }
}
