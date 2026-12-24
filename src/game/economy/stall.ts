import * as THREE from 'three'
import { toGeometry } from '../../render/materials'
import { patch } from '../../render/shared'
import { L } from '../../world/layers'
import { hex, MeshBuilder, type Rgb, shade, WHITE } from '../../world/mesh'
import { at, awningCloth, hangings, panel, type Spot, wares } from '../../world/props'
import { hash, random } from '../../world/rand'
import { Solid } from '../../world/tile'
import type { Shop, ShopKind } from './places'

/** Half the length of a stall along the street, and how far it reaches back. */
export const HALF = 1.75
export const DEPTH = 2.5
/** How far behind the front edge the keeper stands. */
export const KEEPER_AT = -1.35

const STYLE: Record<
  ShopKind,
  { back: number; paint: string; cloth: string; goods: number; hang: number }
> = {
  clothes: { back: L.SH_CLOTH, paint: '#b7472f', cloth: '#c23b6b', goods: 2, hang: 0 },
  barber: { back: L.SH_GLASS, paint: '#2f6f8a', cloth: '#2f7fb0', goods: 4, hang: 0 },
  jeweller: { back: L.SH_BANGLES, paint: '#7a2f5a', cloth: '#7c4aa0', goods: 3, hang: 1 },
  food: { back: L.SH_KIRANA, paint: '#3f7a4f', cloth: '#e8a02c', goods: 1, hang: 1 }
}
const TIMBER: Rgb = [150, 108, 72]
const STEEL: Rgb = [178, 182, 186]

/** Paints a shop board by hand: a border, the Hindi name, and the English name below. */
function board(name: string, hindi: string, paint: string) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 192
  const x = c.getContext('2d') as CanvasRenderingContext2D
  x.fillStyle = paint
  x.fillRect(0, 0, 1024, 192)
  x.strokeStyle = '#ffcf5a'
  x.lineWidth = 7
  x.strokeRect(12, 12, 1000, 168)
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  const write = (t: string, font: string, y: number, size: number, color: string) => {
    x.font = `${size}px ${font}`
    x.strokeStyle = 'rgba(20, 10, 20, 0.75)'
    x.lineWidth = 9
    x.lineJoin = 'round'
    x.strokeText(t, 512, y, 940)
    x.fillStyle = color
    x.fillText(t, 512, y, 940)
  }
  write(hindi, '"Rozha One", serif', 76, 84, '#fff3dc')
  write(name, '"Anek Latin", sans-serif', 146, 44, '#ffcf5a')
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** A shop you can walk up to: a counter open to the street, a stocked back wall, an awning, and a painted board. */
export function buildStall(shop: Shop, y: number, city: THREE.Material) {
  const style = STYLE[shop.kind]
  const m = new MeshBuilder(shop.x, shop.z)
  const solid = new Solid()
  const r = random(hash(shop.x, shop.z) * 1e9)
  const s: Spot = { x: shop.x, y, z: shop.z, dx: shop.dx, dz: shop.dz }
  const paint = hex(style.paint)
  const pt = (u: number, v: number, h: number) => {
    const p = at(s, u, v)
    return [p[0], y + h, p[1]] as const
  }
  const box = (
    u: number,
    v: number,
    h: number,
    hx: number,
    tall: number,
    hz: number,
    layer: number,
    c: Rgb,
    uv = 1
  ) => {
    const p = at(s, u, v)
    m.box(p[0], y + h, p[1], hx, tall, hz, s.dx, s.dz, layer, c, uv)
  }
  // A plinth that reaches into sloping ground, side walls, and the back wall with its stock.
  box(0, -DEPTH / 2, -0.6, HALF, 0.68, DEPTH / 2, L.CONCRETE, [196, 188, 176], 1 / 2)
  for (const u of [-HALF + 0.05, HALF - 0.05])
    box(u, -DEPTH / 2 - 0.25, 0.08, 0.05, 2.5, DEPTH / 2 - 0.3, L.PLASTER, shade(paint, 1.1), 1 / 2)
  box(0, -DEPTH + 0.06, 0.08, HALF, 2.5, 0.06, L.PLASTER, shade(paint, 0.9), 1 / 2)
  panel(
    m,
    at(s, -HALF + 0.1, -DEPTH + 0.14),
    at(s, HALF - 0.1, -DEPTH + 0.14),
    y + 0.08,
    y + 2.5,
    [0, 0, 1, 1],
    style.back
  )
  // The counter: a painted front, a wooden top, and goods beside the space where you pay.
  box(0, -0.62, 0.08, HALF - 0.1, 0.82, 0.3, L.PAINT, paint, 1)
  box(0, -0.6, 0.9, HALF - 0.04, 0.05, 0.36, L.WOOD, TIMBER, 1 / 2)
  const top: Spot = { ...s, y: y + 0.95 }
  const [cx, cz] = at(s, -1.2, -0.9)
  if (shop.kind === 'food') cook(m, s, y + 0.95)
  // Low piles at one end, so you see who serves you.
  else wares(m, { ...top, x: cx, z: cz }, 0.42, 0.46, style.goods, () => r() * 0.2)
  if (shop.kind === 'barber') chair(m, s, y)
  hangings(m, { ...s, y }, HALF - 0.15, y + 2.36, style.hang ? -0.2 : -DEPTH + 0.45, style.hang, r)
  // Tin over the shop, cloth over the customer.
  for (const u of [-HALF + 0.06, HALF - 0.06])
    m.bar(pt(u, -0.08, 0), pt(u, -0.08, 2.62), 0.035, TIMBER, L.WOOD)
  const tin = [
    pt(HALF + 0.12, 0.05, 2.66),
    pt(-HALF - 0.12, 0.05, 2.66),
    pt(-HALF - 0.12, -DEPTH - 0.1, 2.86),
    pt(HALF + 0.12, -DEPTH - 0.1, 2.86)
  ] as const
  const uv: [number, number][] = [
    [0, 0],
    [1.2, 0],
    [1.2, 1],
    [0, 1]
  ]
  m.quad(tin, uv, L.TIN, [186, 180, 170])
  m.quad([tin[1], tin[0], tin[3], tin[2]], [uv[1], uv[0], uv[3], uv[2]], L.TIN, [120, 116, 110])
  awningCloth(
    m,
    pt(HALF + 0.1, 0.85, 2.18),
    pt(-HALF - 0.1, 0.85, 2.18),
    pt(-HALF - 0.1, 0.06, 2.6),
    pt(HALF + 0.1, 0.06, 2.6),
    r
  )
  const [mx, mz] = at(s, 0, -DEPTH + 0.06)
  solid.box(mx, y - 0.4, mz, HALF, 3, 0.08, s.dx, s.dz)
  const [fx, fz] = at(s, 0, -0.62)
  solid.box(fx, y - 0.4, fz, HALF, 1.35, 0.36, s.dx, s.dz)
  for (const u of [-HALF + 0.05, HALF - 0.05]) {
    const [ux, uz] = at(s, u, -DEPTH / 2)
    solid.box(ux, y - 0.4, uz, 0.06, 3, DEPTH / 2, s.dx, s.dz)
  }

  const group = new THREE.Group()
  const body = new THREE.Mesh(toGeometry(m.build()), city)
  body.position.set(shop.x, 0, shop.z)
  body.castShadow = body.receiveShadow = true
  const map = board(shop.name, shop.hindi, style.paint)
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.6 })
  patch(material, 'shop-board', {
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * uNight * 0.5;'
  })
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 0.1, 0.62), material)
  const [bx, bz] = at(s, 0, 0.1)
  sign.position.set(bx, y + 2.96, bz)
  sign.rotation.y = Math.atan2(s.dz, -s.dx)
  group.add(body, sign)
  return {
    group,
    solid: { pos: new Float32Array(solid.pos), index: new Uint32Array(solid.index) },
    dispose() {
      body.geometry.dispose()
      sign.geometry.dispose()
      material.dispose()
      map.dispose()
    }
  }
}

/** A stove with a wide pan, a kettle, and a row of clay cups. */
function cook(m: MeshBuilder, s: Spot, y: number) {
  const put = (u: number, v: number) => at(s, u, v)
  const [a, b] = put(-1.05, -0.62)
  m.box(a, y, b, 0.3, 0.2, 0.26, s.dx, s.dz, L.PAINT, [62, 60, 58], 1)
  m.lathe(
    a,
    y + 0.2,
    b,
    [
      [0.1, 0],
      [0.25, 0.05],
      [0.29, 0.12],
      [0.26, 0.11],
      [0.02, 0.1]
    ],
    14,
    L.PAINT,
    [70, 66, 62]
  )
  const [c, d] = put(-0.48, -0.66)
  m.lathe(
    c,
    y,
    d,
    [
      [0.13, 0],
      [0.14, 0.12],
      [0.06, 0.22],
      [0.02, 0.27]
    ],
    10,
    L.PAINT,
    STEEL
  )
  for (let i = 0; i < 8; i++) {
    const [e, f] = put(0.55 + (i % 4) * 0.12, -0.72 + Math.floor(i / 4) * 0.14)
    m.lathe(
      e,
      y,
      f,
      [
        [0.026, 0],
        [0.04, 0.075],
        [0.034, 0.075],
        [0.02, 0.02]
      ],
      8,
      L.PAINT,
      [176, 96, 58]
    )
  }
}

/** The customer's chair in front of a barber's counter. */
function chair(m: MeshBuilder, s: Spot, y: number) {
  const [a, b] = at(s, 1.05, 0.45)
  const red: Rgb = [140, 40, 44]
  m.box(a, y, b, 0.05, 0.45, 0.05, s.dx, s.dz, L.PAINT, STEEL, 1)
  m.box(a, y + 0.42, b, 0.25, 0.09, 0.25, s.dx, s.dz, L.PAINT, red, 1)
  const [c, d] = at(s, 1.05, 0.2)
  m.box(c, y + 0.5, d, 0.25, 0.55, 0.05, s.dx, s.dz, L.PAINT, red, 1)
  m.box(c, y + 1.08, d, 0.13, 0.14, 0.04, s.dx, s.dz, L.PAINT, shade(WHITE, 0.2), 1)
}
