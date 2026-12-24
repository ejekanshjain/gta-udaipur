import * as THREE from 'three'
import { store } from '../../store'
import { isGun } from '../../weapons/data'
import type { Activity } from '../types'
import { fence, solid } from './stage'

const TIME = 90
const V = new THREE.Vector3()
const D = new THREE.Vector3()

interface Mark {
  o: THREE.Object3D
  kind: 'pot' | 'gold' | 'goat'
  radius: number
  points: number
  /** Where it hangs, how far it swings, and its phase. */
  home: THREE.Vector3
  swing: number
  phase: number
  /** Clock at which it comes back, or 0 while it stands. */
  back: number
}

/** A clay water pot. */
function pot(color: string) {
  const shape = [
    [0.01, 0],
    [0.12, 0.01],
    [0.2, 0.09],
    [0.22, 0.18],
    [0.17, 0.28],
    [0.09, 0.33],
    [0.1, 0.38],
    [0.14, 0.4]
  ].map(([r, y]) => new THREE.Vector2(r, y - 0.2))
  const m = new THREE.Mesh(new THREE.LatheGeometry(shape, 18), solid(color))
  m.castShadow = true
  return m
}

/** Pots on planks up a hillside, with your own aim and your own guns. */
export const play: Activity['run'] = async (m, a) => {
  const { g } = m
  const p = g.player
  const h = 0.4
  const [sx, sz] = [Math.sin(h), Math.cos(h)]
  const at = (d: number, side: number, up: number) => {
    const x = a.x + sx * d - sz * side
    const z = a.z + sz * d + sx * side
    return new THREE.Vector3(x, g.ground.at(x, z) + up, z)
  }
  fence(m, at(15, 0, 0).x, at(15, 0, 0).z, 26)
  p.place(a.x, a.z, h)
  g.camera.snap({ ...p.focus, heading: h })
  const wood = solid('#8a6238')
  const paint = ['#c9693a', '#b4532f', '#d07f46']
  const marks: Mark[] = []
  const add = (kind: Mark['kind'], d: number, side: number, up: number, swing = 0) => {
    const o: THREE.Object3D =
      kind === 'goat'
        ? new THREE.Group()
        : pot(kind === 'gold' ? '#ffc52e' : paint[marks.length % 3])
    if (kind === 'goat') {
      const c = document.createElement('canvas')
      c.width = c.height = 128
      const q = c.getContext('2d') as CanvasRenderingContext2D
      q.fillStyle = '#fff3dc'
      q.fillRect(0, 0, 128, 128)
      q.strokeStyle = '#d3261a'
      q.lineWidth = 8
      q.strokeRect(6, 6, 116, 116)
      q.fillStyle = '#5b3a22'
      q.fill(
        new Path2D(
          'M36 100V72Q34 56 50 54H78L88 36L82 24L92 32L98 24L98 34L112 46L104 54L98 52Q100 70 92 76V100H84V80H48V100Z'
        )
      )
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      o.add(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.62, 0.04),
          new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })
        )
      )
    }
    const home = at(d, side, up)
    o.position.copy(home)
    o.rotation.y = h + Math.PI
    o.scale.setScalar(kind === 'gold' ? 0.8 : 1.15)
    m.prop(o)
    marks.push({
      o,
      kind,
      radius: kind === 'gold' ? 0.24 : 0.32,
      points: kind === 'gold' ? 30 : kind === 'goat' ? -30 : d > 20 ? 15 : 10,
      home,
      swing,
      phase: marks.length,
      back: 0
    })
  }
  // Three shelves, one row that swings on a rope, and a few far away.
  for (const [d, up, n] of [
    [8, 1.05, 5],
    [13, 1.5, 6],
    [19, 2.1, 6]
  ]) {
    const long = n * 1.5
    const c = at(d, 0, up - 0.27)
    const shelf = m.prop(new THREE.Mesh(new THREE.BoxGeometry(long, 0.07, 0.36), wood))
    shelf.position.copy(c)
    shelf.rotation.y = h
    shelf.castShadow = true
    for (const s of [-1, 1]) {
      const q = at(d, (s * long) / 2.3, 0)
      const leg = m.prop(new THREE.Mesh(new THREE.BoxGeometry(0.1, c.y - q.y + 0.6, 0.1), wood))
      leg.position.set(q.x, (c.y + q.y - 0.6) / 2, q.z)
    }
    for (let i = 0; i < n; i++) {
      const side = (i - (n - 1) / 2) * 1.5
      add(i === 2 && d > 12 ? 'goat' : 'pot', d, side, 0)
      const k = marks[marks.length - 1]
      k.home.y = c.y + (k.kind === 'goat' ? 0.35 : 0.27)
      k.o.position.y = k.home.y
    }
  }
  for (let i = 0; i < 4; i++) add(i % 2 ? 'gold' : 'pot', 16, (i - 1.5) * 2.6, 3.4, 1.5)
  add('gold', 27, -4, 1.4, 0.4)
  add('gold', 29, 5, 1.6, 0.4)

  // Lend a pistol and plenty of rounds, then set the count back afterwards.
  const { ammo } = g.combat
  const lent = !ammo.pistol.owned
  if (lent || !isGun(g.combat.current)) {
    if (lent) g.combat.give('pistol', 200)
    g.combat.select('pistol')
  }
  const before = new Map(
    (Object.keys(ammo) as (keyof typeof ammo)[]).map(k => [
      k,
      { clip: ammo[k].clip, spare: ammo[k].spare }
    ])
  )
  for (const k of before.keys()) if (ammo[k].owned) ammo[k].spare = Math.max(ammo[k].spare, 300)
  const wanted = g.police.enabled
  g.police.enabled = false

  let score = 0
  let chain = 0
  let chainAt = -9
  let shots = 0
  let hits = 0
  let gun = g.combat.current
  let clip = ammo[gun].clip
  const hud = () =>
    store.set({
      play: {
        big: { value: `${score}`, small: 'Points' },
        rows: [
          ['Chain', chain > 1 ? `x${Math.min(4, chain)}` : 'None'],
          ['Hit rate', shots ? `${Math.round((hits / shots) * 100)}%` : 'No shots']
        ]
      }
    })
  hud()
  const shoot = () => {
    shots++
    const cam = g.view.camera
    cam.getWorldDirection(D)
    // The nearest thing on the line of fire takes the hit.
    let best: Mark | null = null
    let near = 1e9
    for (const k of marks) {
      if (k.back) continue
      V.copy(k.o.position).sub(cam.position)
      const along = V.dot(D)
      if (along < 1 || along > near) continue
      if (V.addScaledVector(D, -along).length() > k.radius + along * 0.004) continue
      best = k
      near = along
    }
    if (!best) {
      chain = 0
      return
    }
    hits++
    best.back = m.clock + (best.kind === 'goat' ? 4 : 5 + Math.random() * 5)
    best.o.visible = false
    const q = best.o.position
    for (let i = 0; i < 9; i++)
      g.fleet.effects.puff(
        'dust',
        q.x + (Math.random() - 0.5) * 0.3,
        q.y,
        q.z + (Math.random() - 0.5) * 0.3,
        0.3,
        (Math.random() - 0.5) * 2.4,
        1 + Math.random(),
        (Math.random() - 0.5) * 2.4,
        0.8
      )
    if (best.kind === 'goat') g.sound.animals.play('bleat', q, 1.3)
    else g.sound.play('glass', { at: q, rate: 0.8, gain: 0.9 })
    if (best.kind === 'goat') {
      chain = 0
      score = Math.max(0, score + best.points)
      g.activities.banner('', 'Not the goat! −30', 'bad')
      return
    }
    chain = m.clock - chainAt < 1.6 ? chain + 1 : 1
    chainAt = m.clock
    const gain = best.points * Math.min(4, chain)
    score += gain
    g.activities.banner('', chain > 1 ? `+${gain}  x${Math.min(4, chain)}` : `+${gain}`)
  }
  let away = 0
  m.always(dt => {
    for (const k of marks) {
      if (k.back && m.clock > k.back) {
        k.back = 0
        k.o.visible = true
      }
      if (!k.swing) continue
      const t = Math.sin(m.clock * 1.5 + k.phase) * k.swing
      k.o.position.set(k.home.x - sz * t, k.home.y - Math.abs(t) * 0.12, k.home.z + sx * t)
      k.o.rotation.z = t * 0.16
    }
    if (g.combat.current !== gun) {
      gun = g.combat.current
      clip = ammo[gun].clip
    }
    if (ammo[gun].clip < clip) {
      shoot()
      hud()
    }
    clip = ammo[gun].clip
    const far = Math.hypot(p.pos.x - a.x, p.pos.z - a.z)
    away = far > 5 ? away + dt : 0
    if (away > 0.1 && away - dt <= 0.1)
      g.notify('Stay at the Line', 'Shoot from where you started.')
    if (away > 7) m.lose('You left the line.')
  })
  m.objective('Break the pots, and chain them for more')
  try {
    let late = false
    m.timer(TIME, () => {
      late = true
    })
    await m.until(() => late)
  } finally {
    m.timer(null)
    m.objective('')
    g.police.enabled = wanted
    for (const [k, v] of before) Object.assign(ammo[k], v)
    if (lent) ammo.pistol.owned = false
    if (lent) g.combat.select('fists')
    g.combat.publish()
  }
  await m.wait(0.8)
  return {
    score,
    lines: [['Hit rate', shots ? `${Math.round((hits / shots) * 100)}%` : '0%']]
  }
}
