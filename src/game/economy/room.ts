import * as THREE from 'three'
import { toGeometry } from '../../render/materials'
import { patch } from '../../render/shared'
import { L } from '../../world/layers'
import { hex, MeshBuilder, type Rgb, shade, WHITE } from '../../world/mesh'
import { at, cellUv, charpai, GOODS, panel, type Spot, sheet } from '../../world/props'
import { hash, random } from '../../world/rand'
import { Solid } from '../../world/tile'
import type { Economy } from './index'
import type { Home } from './places'

/** Half sizes of a room and its height. */
export const ROOM = { wide: 3.9, deep: 3.2, tall: 3.05 }
/** Where you stand to use things: along the room, then towards the street. */
export const SPOTS = {
  door: [0, 2.7],
  bed: [-1.5, -1.5],
  wardrobe: [2.5, -1.9],
  tv: [-2.3, 1.2]
} as const

const LOOK: Record<
  Home['style'],
  { wall: string; trim: string; floor: number; tint: Rgb; art: number }
> = {
  haveli: {
    wall: '#e9d3a8',
    trim: '#9a3b2c',
    floor: L.MARBLE,
    tint: [236, 226, 208],
    art: L.HV_MURAL
  },
  flat: { wall: '#cfe0dc', trim: '#3f6f7a', floor: L.MARBLE, tint: [214, 210, 204], art: L.POSTER },
  villa: {
    wall: '#f2ece0',
    trim: '#2f5f6a',
    floor: L.MARBLE,
    tint: [250, 246, 240],
    art: L.HV_MURAL_B
  },
  farm: {
    wall: '#d8a878',
    trim: '#7a4a2a',
    floor: L.PAVER,
    tint: [206, 176, 146],
    art: L.HV_MURAL_C
  }
}
const CHANNELS = 4

/** The one room of a home, furnished to its style. It floats above the street while you are inside. */
export function buildRoom(home: Home, y: number, city: THREE.Material) {
  const { wide, deep, tall } = ROOM
  const k = LOOK[home.style]
  const m = new MeshBuilder(home.x, home.z)
  const solid = new Solid()
  const r = random(hash(home.x, home.z) * 1e9)
  const s: Spot = { x: home.x, y, z: home.z, dx: home.dx, dz: home.dz }
  const wall = hex(k.wall)
  const trim = hex(k.trim)
  type Size = readonly [number, number, number]
  const box = (
    u: number,
    v: number,
    up: number,
    [hx, h, hz]: Size,
    layer: number,
    c: Rgb,
    uv = 1,
    hard = true
  ) => {
    const p = at(s, u, v)
    m.box(p[0], y + up, p[1], hx, h, hz, s.dx, s.dz, layer, c, uv)
    if (hard) solid.box(p[0], y + up, p[1], hx, h, hz, s.dx, s.dz)
  }
  // Floor, ceiling, and four walls with a painted dado.
  box(0, 0, -0.3, [wide + 0.3, 0.3, deep + 0.3], k.floor, k.tint, 1 / 2)
  box(0, 0, tall, [wide + 0.3, 0.25, deep + 0.3], L.PLASTER, shade(wall, 1.05), 1 / 2)
  // Boxes have no underside, so the ceiling you see is a sheet of its own.
  const over = (
    [
      [-1, 1],
      [1, 1],
      [1, -1],
      [-1, -1]
    ] as const
  ).map(([u, v]) => {
    const p = at(s, u * (wide + 0.2), v * (deep + 0.2))
    return [p[0], y + tall, p[1]] as const
  })
  sheet(
    m,
    [over[0], over[1], over[2], over[3]],
    [0, 0, 3, 3],
    L.PLASTER,
    shade(wall, 1.05),
    shade(wall, 1.05)
  )
  for (const q of [-1, 1]) {
    box(q * (wide + 0.1), 0, 0, [0.1, tall, deep + 0.2], L.PLASTER, wall, 1 / 2)
    box(0, q * (deep + 0.1), 0, [wide + 0.2, tall, 0.1], L.PLASTER, wall, 1 / 2)
    box(q * (wide - 0.01), 0, 0, [0.02, 0.9, deep], L.PAINT, trim, 1, false)
    box(0, q * (deep - 0.01), 0, [wide, 0.9, 0.02], L.PAINT, trim, 1, false)
    box(q * (wide - 0.02), 0, 0.9, [0.03, 0.05, deep], L.WOOD, [140, 96, 60], 1, false)
  }
  // The door you came through, a window with daylight, and a wall painting.
  const door = home.style === 'haveli' ? L.HV_DOOR : L.MD_DOOR
  panel(
    m,
    at(s, 0.75, deep - 0.05),
    at(s, -0.75, deep - 0.05),
    y,
    y + 2.5,
    [0.18, 0, 0.82, 0.86],
    door
  )
  panel(m, at(s, -1, -deep + 0.05), at(s, 1, -deep + 0.05), y + 1.2, y + 2.7, [0, 0, 1, 1], k.art)
  panel(
    m,
    at(s, 3.5, deep - 0.05),
    at(s, 1.5, deep - 0.05),
    y + 0.7,
    y + 2.6,
    [0, 0, 1, 1],
    home.style === 'haveli' ? L.HV_JALI : L.MD_WIN
  )
  // A cot in the old house and the farm. A proper bed elsewhere.
  const [bx, bz] = at(s, -2.8, -2)
  if (home.style === 'haveli' || home.style === 'farm')
    charpai(m, { ...s, x: bx, z: bz }, () => 0.3, solid)
  else {
    box(-2.75, -2.05, 0, [1.05, 0.34, 0.85], L.WOOD, [120, 78, 48])
    box(-2.75, -2.05, 0.34, [1.02, 0.2, 0.82], L.PLASTER, [240, 236, 228])
    const q = [at(s, -3.2, -1.2), at(s, -1.7, -1.2), at(s, -1.7, -2.9), at(s, -3.2, -2.9)]
    const h = y + 0.56
    sheet(
      m,
      [
        [q[0][0], h, q[0][1]],
        [q[1][0], h, q[1][1]],
        [q[2][0], h, q[2][1]],
        [q[3][0], h, q[3][1]]
      ],
      cellUv(GOODS.quilt, 4, 4),
      L.GOODS,
      WHITE
    )
    for (const v of [-2.45, -1.65])
      box(-3.5, v, 0.54, [0.22, 0.13, 0.32], L.PLASTER, [250, 246, 238], 1, false)
  }
  // A steel almirah with a mirror, a trunk, and clothes on hooks.
  box(
    3.35,
    -1.9,
    0,
    [0.42, 2.05, 0.72],
    L.PAINT,
    home.style === 'villa' ? [120, 86, 58] : [96, 116, 126]
  )
  for (const v of [-1.52, -2.28])
    box(
      2.92,
      v,
      0.12,
      [0.012, 1.8, 0.34],
      L.PAINT,
      v > -2 ? [206, 214, 218] : [110, 130, 140],
      1,
      false
    )
  box(3.3, -0.55, 0, [0.4, 0.45, 0.5], L.PAINT, [150, 52, 44])
  // The television on its stand, a sofa, and a rug between them.
  box(-3.45, 1.2, 0, [0.35, 0.55, 0.75], L.WOOD, [132, 88, 56])
  box(-3.42, 1.2, 0.57, [0.05, 0.68, 0.56], L.PAINT, [24, 24, 28], 1, false)
  const cloth = hex(['#9a3b4c', '#3f6f7a', '#b0803a'][Math.floor(r() * 3)])
  box(0.1, 1.15, 0, [0.42, 0.42, 0.95], L.BANDHANI, cloth)
  box(0.42, 1.15, 0.4, [0.12, 0.42, 0.95], L.BANDHANI, shade(cloth, 0.85))
  const rug = [at(s, -2.7, 2.1), at(s, -0.5, 2.1), at(s, -0.5, 0.2), at(s, -2.7, 0.2)]
  sheet(
    m,
    [
      [rug[0][0], y + 0.015, rug[0][1]],
      [rug[1][0], y + 0.015, rug[1][1]],
      [rug[2][0], y + 0.015, rug[2][1]],
      [rug[3][0], y + 0.015, rug[3][1]]
    ],
    cellUv(GOODS.lahariya, 4, 4),
    L.GOODS,
    WHITE
  )
  // A fan that never quite stops wobbling hangs from the ceiling.
  const [fx, fz] = at(s, 0, 0)
  m.bar([fx, y + tall, fz], [fx, y + tall - 0.35, fz], 0.02, [230, 228, 220])

  const group = new THREE.Group()
  const body = new THREE.Mesh(toGeometry(m.build()), city)
  body.position.set(home.x, 0, home.z)
  body.castShadow = body.receiveShadow = true
  const blade = new THREE.BoxGeometry(1.3, 0.015, 0.13)
  const white = new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.6 })
  patch(white, 'room-fan')
  const fan = new THREE.Group()
  for (const a of [0, 1, 2]) {
    const b = new THREE.Mesh(blade, white)
    b.position.set(
      Math.cos((a * Math.PI * 2) / 3) * 0.65,
      0,
      -Math.sin((a * Math.PI * 2) / 3) * 0.65
    )
    b.rotation.y = (a * Math.PI * 2) / 3
    fan.add(b)
  }
  fan.position.set(fx, y + tall - 0.36, fz)
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 144
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 0.58),
    new THREE.MeshBasicMaterial({ map, toneMapped: false })
  )
  const [tx, tz] = at(s, -3.36, 1.2)
  screen.position.set(tx, y + 0.92, tz)
  screen.rotation.y = Math.atan2(home.dx, home.dz)
  group.add(body, fan, screen)
  let channel = 1
  let clock = 0
  let next = 0
  return {
    y,
    group,
    solid: { pos: new Float32Array(solid.pos), index: new Uint32Array(solid.index) },
    channel: () => {
      channel = (channel + 1) % (CHANNELS + 1)
      next = 0
    },
    update(dt: number, e: Economy) {
      fan.rotation.y += dt * 7
      clock += dt
      if (clock < next) return
      // Cheap sets flicker at a few pictures a second, and so does this one.
      next = clock + 0.12
      broadcast(canvas, channel, clock, e)
      map.needsUpdate = true
    },
    dispose() {
      body.geometry.dispose()
      blade.dispose()
      white.dispose()
      screen.geometry.dispose()
      ;(screen.material as THREE.Material).dispose()
      map.dispose()
    }
  }
}

/** Paints one picture of a channel: news, cricket, a film song, or the evening aarti. */
function broadcast(c: HTMLCanvasElement, channel: number, t: number, e: Economy) {
  const x = c.getContext('2d') as CanvasRenderingContext2D
  const fill = (color: string, a: number, b: number, w: number, h: number) => {
    x.fillStyle = color
    x.fillRect(a, b, w, h)
  }
  const text = (
    s: string,
    a: number,
    b: number,
    size: number,
    color: string,
    align: CanvasTextAlign = 'left'
  ) => {
    x.font = `700 ${size}px "Anek Latin", sans-serif`
    x.textAlign = align
    x.fillStyle = color
    x.fillText(s, a, b)
  }
  fill('#050608', 0, 0, 256, 144)
  if (!channel) return
  if (channel === 1) {
    fill('#1a3f8a', 0, 0, 256, 144)
    for (let i = 0; i < 6; i++)
      fill(i % 2 ? '#24529f' : '#1f4a94', i * 46 - ((t * 9) % 46), 0, 46, 100)
    x.fillStyle = '#c98a5a'
    x.beginPath()
    x.arc(188, 48 + Math.sin(t * 5) * 0.8, 17, 0, 7)
    x.fill()
    fill('#7a1f2c', 158, 66, 60, 40)
    fill('#c8201c', 0, 100, 256, 18)
    text('UDAIPUR TONIGHT', 8, 114, 14, '#fff')
    fill('#ffcf3a', 0, 118, 256, 26)
    const line = e.feed.headline
    const wide = 256 + line.length * 9
    text(line, 256 - ((t * 46) % wide), 137, 16, '#1a1020')
  } else if (channel === 2) {
    fill('#3f8f3c', 0, 0, 256, 144)
    fill('#c9a86a', 108, 20, 40, 104)
    const ball = (t * 0.7) % 1
    fill('#fff', 116, 104, 24, 4)
    fill('#f4f4ff', 122, 96 - Math.abs(Math.sin(t * 2)) * 3, 10, 20)
    x.fillStyle = '#c01818'
    x.beginPath()
    x.arc(128 + Math.sin(Math.floor(t * 0.7) * 9) * ball * 60, 26 + ball * 78, 3, 0, 7)
    x.fill()
    fill('#0b1034', 0, 0, 256, 20)
    const runs = 118 + Math.floor(t * 0.7) * 2
    text(`MEWAR ${runs}/3   MARWAR 204`, 6, 15, 14, '#ffcf3a')
  } else if (channel === 3) {
    fill(`hsl(${(t * 40) % 360} 60% 32%)`, 0, 0, 256, 144)
    for (let i = 0; i < 5; i++) {
      const a = 30 + i * 49
      const hop = Math.abs(Math.sin(t * 6 + i * 0.4)) * 10
      fill('#140a20', a - 5, 74 - hop, 10, 36)
      fill('#140a20', a - 16 * Math.sin(t * 6), 66 - hop, 32 * Math.sin(t * 6), 5)
      x.beginPath()
      x.arc(a, 64 - hop, 8, 0, 7)
      x.fill()
    }
    text('DIL PICHOLA PICHOLA', 128, 136, 15, '#ffe9a8', 'center')
  } else {
    fill('#3a0f0a', 0, 0, 256, 144)
    for (let i = 0; i < 7; i++) {
      const a = Math.sin(t * 1.6) * 44 + 128 + (i - 3) * 13
      x.fillStyle = i % 2 ? '#ffb02e' : '#ffe08a'
      x.beginPath()
      x.arc(a, 84 + Math.cos(t * 1.6) * 16 - Math.random() * 6, 6, 0, 7)
      x.fill()
    }
    text('SANDHYA AARTI, LIVE', 128, 24, 14, '#ffcf8a', 'center')
  }
}
