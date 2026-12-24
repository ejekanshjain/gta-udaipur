import * as THREE from 'three'
import type { Game } from '../game'
import type { Blip } from '../store'
import type { Activities, Feature } from './index'
import { PAINTINGS } from './paintings.data'

const EACH = 150
const HALF_WAY = 2500
const ALL = 10000
const NEAR = 90

/** Paints one small scene: sky, water, a palace or gate, and figures, in the flat colours of Mewar. */
function paint(n: number) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 340
  const x = c.getContext('2d') as CanvasRenderingContext2D
  const r = (i: number) => {
    const v = Math.sin(n * 91.7 + i * 47.3) * 43758.5
    return v - Math.floor(v)
  }
  const skies = [
    ['#f6c453', '#e8743b'],
    ['#26388c', '#101a4e'],
    ['#9fd3c7', '#f3e3b3'],
    ['#e9b7a2', '#c94f5d']
  ]
  const [a, b] = skies[n % 4]
  // The hashiya: a red margin, a gold line, and flowers.
  x.fillStyle = '#b3261e'
  x.fillRect(0, 0, 256, 340)
  x.strokeStyle = '#ffcf4a'
  x.lineWidth = 5
  x.strokeRect(20, 20, 216, 300)
  for (let i = 0; i < 44; i++) {
    const t = i / 44
    const p = t * 1024
    const [px, py] =
      p < 236
        ? [10 + p, 10]
        : p < 556
          ? [246, 10 + p - 236]
          : p < 792
            ? [246 - (p - 556), 330]
            : [10, 330 - (p - 792)]
    x.fillStyle = i % 2 ? '#ffcf4a' : '#fff3dc'
    x.beginPath()
    x.arc(px, py, 3.4, 0, 7)
    x.fill()
  }
  x.save()
  x.beginPath()
  x.rect(24, 24, 208, 292)
  x.clip()
  const g = x.createLinearGradient(0, 24, 0, 220)
  g.addColorStop(0, b)
  g.addColorStop(1, a)
  x.fillStyle = g
  x.fillRect(24, 24, 208, 292)
  // Curling clouds, as the old painters drew monsoon.
  x.strokeStyle = '#fff3dc'
  x.lineWidth = 3
  for (let i = 0; i < 5; i++) {
    const [cx, cy] = [40 + r(i) * 180, 40 + r(i + 9) * 46]
    for (let k = 0; k < 3; k++) {
      x.beginPath()
      x.arc(cx + k * 11, cy, 8, Math.PI, Math.PI * 2.3)
      x.stroke()
    }
  }
  x.fillStyle = n % 3 ? '#2f7f5b' : '#c98b3f'
  x.beginPath()
  x.moveTo(24, 190)
  for (let i = 0; i <= 8; i++) x.lineTo(24 + i * 26, 170 + Math.sin(i * 1.3 + n) * 14)
  x.lineTo(232, 316)
  x.lineTo(24, 316)
  x.fill()
  // A palace with domes and dark windows.
  const w = 96 + r(3) * 60
  const x0 = 128 - w / 2 + (r(4) - 0.5) * 30
  x.fillStyle = '#fff3dc'
  x.fillRect(x0, 130, w, 88)
  const domes = 2 + Math.floor(r(5) * 3)
  for (let i = 0; i < domes; i++) {
    const dx = x0 + ((i + 0.5) * w) / domes
    x.fillStyle = i % 2 ? '#fff3dc' : '#ffcf4a'
    x.beginPath()
    x.moveTo(dx - 13, 131)
    x.quadraticCurveTo(dx - 17, 108, dx, 96)
    x.quadraticCurveTo(dx + 17, 108, dx + 13, 131)
    x.fill()
  }
  x.fillStyle = '#5b1f52'
  for (let i = 0; i < 5; i++)
    for (let k = 0; k < 2; k++) {
      const [ax, ay] = [x0 + 9 + (i * (w - 18)) / 4.6, 148 + k * 34]
      x.beginPath()
      x.moveTo(ax, ay + 20)
      x.lineTo(ax, ay + 7)
      x.quadraticCurveTo(ax + 6, ay - 4, ax + 12, ay + 7)
      x.lineTo(ax + 12, ay + 20)
      x.fill()
    }
  // Water with rows of small waves.
  x.fillStyle = '#1f6f9c'
  x.fillRect(24, 262, 208, 54)
  x.strokeStyle = '#cfeaf2'
  x.lineWidth = 1.6
  for (let k = 0; k < 4; k++)
    for (let i = 0; i < 12; i++) {
      x.beginPath()
      x.arc(32 + i * 18 + (k % 2) * 9, 276 + k * 11, 5, Math.PI * 1.1, Math.PI * 1.9)
      x.stroke()
    }
  // Two people in profile on the bank.
  const cloth = ['#ff2f7d', '#ffb91f', '#e8452c', '#14b8aa']
  for (let i = 0; i < 2; i++) {
    const px = 76 + i * 74 + r(i + 20) * 24
    x.fillStyle = cloth[(n + i) % 4]
    x.beginPath()
    x.moveTo(px - 5, 220)
    x.lineTo(px + 5, 220)
    x.lineTo(px + 14, 262)
    x.lineTo(px - 14, 262)
    x.fill()
    x.fillStyle = '#a8643a'
    x.beginPath()
    x.arc(px, 212, 7, 0, 7)
    x.fill()
    x.fillStyle = cloth[(n + i + 2) % 4]
    x.beginPath()
    x.arc(px, 208, 8, Math.PI, 0)
    x.fill()
  }
  x.restore()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** Twenty small paintings that stand at real places. Finding them all pays for a very good dinner. */
export class Paintings implements Feature {
  private readonly shown = new Map<number, THREE.Group>()
  private lookAt = 0
  private frame: THREE.BufferGeometry | null = null
  private wood: THREE.Material | null = null

  constructor(
    private readonly g: Game,
    private readonly all: Activities
  ) {}

  tally() {
    const { found } = this.all.progress
    return {
      name: 'Paintings',
      done: PAINTINGS.filter(p => found.has(p[0])).length,
      of: PAINTINGS.length
    }
  }

  *blips(): Iterable<Blip> {
    // The old painter teaches you what to look for.
    if (!this.all.progress.found.has('clues')) return
    const p = this.g.player.pos
    for (const [id, title, x, z] of PAINTINGS)
      if (!this.all.progress.found.has(id) && Math.hypot(x - p.x, z - p.z) < 150)
        yield { id, x, z, kind: 'secret', label: title }
  }

  private put(n: number) {
    const { g } = this
    const [, , x, z] = PAINTINGS[n]
    this.frame ??= new THREE.BoxGeometry(0.5, 0.65, 0.05)
    this.wood ??= new THREE.MeshStandardMaterial({ color: '#7a1c16', roughness: 0.5 })
    const group = new THREE.Group()
    const back = new THREE.Mesh(this.frame, this.wood)
    back.castShadow = true
    const art = paint(n)
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.45, 0.6),
      new THREE.MeshStandardMaterial({
        map: art,
        roughness: 0.6,
        emissive: '#ffffff',
        emissiveMap: art,
        emissiveIntensity: 0.28
      })
    )
    face.position.z = 0.027
    const other = face.clone()
    other.rotation.y = Math.PI
    other.position.z = -0.027
    group.add(back, face, other)
    group.position.set(x, g.surface(x, z) + 0.95, z)
    g.view.scene.add(group)
    this.shown.set(n, group)
  }

  private drop(n: number) {
    const o = this.shown.get(n)
    if (!o) return
    this.g.view.scene.remove(o)
    const face = o.children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
    face.material.map?.dispose()
    face.material.dispose()
    face.geometry.dispose()
    this.shown.delete(n)
  }

  update(dt: number) {
    const { g } = this
    const p = g.player.pos
    if (g.time > this.lookAt) {
      this.lookAt = g.time + 0.6
      for (let n = 0; n < PAINTINGS.length; n++) {
        const [id, , x, z] = PAINTINGS[n]
        const d = Math.hypot(x - p.x, z - p.z)
        if (this.shown.has(n)) {
          if (d > NEAR + 15) this.drop(n)
        } else if (d < NEAR && !this.all.progress.found.has(id)) this.put(n)
      }
    }
    for (const [n, o] of this.shown) {
      o.rotation.y += dt * 0.9
      if (
        Math.hypot(o.position.x - p.x, o.position.z - p.z) < 1.3 &&
        Math.abs(o.position.y - 0.95 - p.y) < 2
      ) {
        this.take(n)
        return
      }
    }
  }

  private take(n: number) {
    const { g, all } = this
    const [id, title] = PAINTINGS[n]
    this.drop(n)
    all.progress.found.add(id)
    const { done, of } = this.tally()
    const extra = done === of ? ALL : done === of / 2 ? HALF_WAY : 0
    g.pay(EACH + extra)
    g.sound.play('pickup')
    g.sound.play('templeBell', { gain: 0.35 })
    all.banner(title, `Painting ${done} of ${of}  +₹${EACH + extra}`, 'good')
    // The clue on the back leads to the nearest one still hidden.
    let next: (typeof PAINTINGS)[number] | null = null
    let near = 1e9
    for (const q of PAINTINGS) {
      const d = Math.hypot(q[2] - PAINTINGS[n][2], q[3] - PAINTINGS[n][3])
      if (all.progress.found.has(q[0]) || d > near) continue
      near = d
      next = q
    }
    g.notify(
      next ? 'On the Back' : 'The Collection Is Whole',
      next ? next[4] : 'The old painter weeps, and pays you.',
      'good'
    )
    g.save()
  }
}
