import * as THREE from 'three'
import { toGeometry } from '../../render/materials'
import { patch } from '../../render/shared'
import { L } from '../../world/layers'
import { hex, MeshBuilder, type Rgb, shade, WHITE } from '../../world/mesh'
import { at, awningCloth, hangings, panel, type Spot, wares } from '../../world/props'
import { hash, random } from '../../world/rand'
import { Solid } from '../../world/tile'
import { DRIVE_IN, type Shop, type ShopKind } from './places'

/** Half the length along the street, how far it reaches back, and where the keeper stands: along, then out from the front edge. */
const SIZE = {
  stall: { half: 1.75, depth: 2.5, keeper: [0, -1.35] },
  shed: { half: 4.3, depth: 7, keeper: [3.1, -3.4] }
} as const
export const sizeOf = (kind: ShopKind) => (DRIVE_IN.has(kind) ? SIZE.shed : SIZE.stall)
const { half: HALF, depth: DEPTH } = SIZE.stall

const STYLE: Record<
  ShopKind,
  { back: number; paint: string; cloth: string; goods: number; hang: number }
> = {
  clothes: { back: L.SH_CLOTH, paint: '#b7472f', cloth: '#c23b6b', goods: 2, hang: 0 },
  barber: { back: L.SH_GLASS, paint: '#2f6f8a', cloth: '#2f7fb0', goods: 4, hang: 0 },
  jeweller: { back: L.SH_BANGLES, paint: '#7a2f5a', cloth: '#7c4aa0', goods: 3, hang: 1 },
  food: { back: L.SH_KIRANA, paint: '#3f7a4f', cloth: '#e8a02c', goods: 1, hang: 1 },
  garage: { back: L.TIN, paint: '#2f5f9a', cloth: '#e8a02c', goods: 4, hang: 1 },
  tow: { back: L.TIN, paint: '#7a6a4a', cloth: '#e8a02c', goods: 4, hang: 1 },
  scrap: { back: L.TIN, paint: '#8a4a2f', cloth: '#e8a02c', goods: 4, hang: 1 }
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

/** A painted board that glows a little at night. */
export function hangSign(name: string, hindi: string, paint: string, wide: number) {
  const map = board(name, hindi, paint)
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.6 })
  patch(material, 'shop-board', {
    open: 'thing',
    emissive: 'totalEmissiveRadiance += diffuseColor.rgb * uNight * 0.5;'
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide * 0.175), material)
  return {
    mesh,
    dispose() {
      mesh.geometry.dispose()
      material.dispose()
      map.dispose()
    }
  }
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

  // Posts and roofs open up in front of the lens, as they do along the street.
  solid.soften(m, () => y)
  return finish(shop, m, solid, city, y + 2.96, HALF * 2 + 0.1)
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

/** A workshop you drive into: a concrete floor with a ramp, tin walls, a bench, and old tyres. */
export function buildShed(
  shop: Shop,
  y: number,
  ground: (x: number, z: number) => number,
  city: THREE.Material
) {
  const { half, depth } = SIZE.shed
  const m = new MeshBuilder(shop.x, shop.z)
  const solid = new Solid()
  const r = random(hash(shop.x, shop.z) * 1e9)
  const s: Spot = { x: shop.x, y, z: shop.z, dx: shop.dx, dz: shop.dz }
  const paint = hex(STYLE[shop.kind].paint)
  type Size = readonly [hx: number, tall: number, hz: number]
  const box = (
    u: number,
    v: number,
    h: number,
    [hx, tall, hz]: Size,
    layer: number,
    c: Rgb,
    uv = 1,
    hard = true
  ) => {
    const p = at(s, u, v)
    m.box(p[0], y + h, p[1], hx, tall, hz, s.dx, s.dz, layer, c, uv)
    if (hard) solid.box(p[0], y + h, p[1], hx, tall, hz, s.dx, s.dz)
  }
  box(0, -depth / 2, -1.2, [half, 1.2, depth / 2], L.CONCRETE, [150, 146, 140], 1 / 3)
  // The ramp ends on the real street, whatever its slope.
  const corner = (u: number, v: number): [number, number, number] => {
    const [x, z] = at(s, u, v)
    return [x, v ? ground(x, z) - 0.04 : y, z]
  }
  const ramp = [corner(-half, 2), corner(half, 2), corner(half, 0), corner(-half, 0)] as const
  const flat: [number, number][] = [
    [0, 0],
    [3, 0],
    [3, 0.7],
    [0, 0.7]
  ]
  const up = [ramp[1], ramp[0], ramp[3], ramp[2]] as const
  m.quad(ramp, flat, L.CONCRETE, [142, 138, 132])
  m.quad(up, flat, L.CONCRETE, [142, 138, 132])
  solid.quad(ramp[0], ramp[1], ramp[2], ramp[3])
  solid.quad(up[0], up[1], up[2], up[3])
  for (const k of [-1, 1]) {
    // The walls step up towards the back, where the roof is higher.
    for (let i = 0; i < 4; i++)
      box(
        k * (half - 0.08),
        (-depth * (i + 0.5)) / 4,
        0,
        [0.08, 4.2 + i * 0.14, depth / 8],
        L.TIN,
        [176, 172, 164],
        1 / 2
      )
    // A painted band runs round the inside at knee height.
    box(k * (half - 0.19), -depth / 2, 0, [0.03, 1.1, depth / 2 - 0.2], L.PAINT, paint, 1, false)
    box(k * (half - 0.1), -0.1, 0, [0.12, 4.2, 0.12], L.PAINT, shade(paint, 0.7))
    box(k * 1.8, -depth / 2, 4.05, [0.05, 0.06, 1.4], L.PAINT, WHITE, 1, false)
  }
  box(0, -depth + 0.08, 0, [half, 4.74, 0.08], L.TIN, [166, 162, 154], 1 / 2)
  box(0, -depth + 0.19, 0, [half - 0.16, 1.1, 0.03], L.PAINT, paint, 1, false)
  const eave = (u: number, v: number, h: number) => {
    const p = at(s, u, v)
    return [p[0], y + h, p[1]] as const
  }
  const roof = [
    eave(-half - 0.3, 0.7, 4.15),
    eave(half + 0.3, 0.7, 4.15),
    eave(half + 0.3, -depth - 0.2, 4.75),
    eave(-half - 0.3, -depth - 0.2, 4.75)
  ] as const
  const uv: [number, number][] = [
    [0, 0],
    [3, 0],
    [3, 2.5],
    [0, 2.5]
  ]
  m.quad(roof, uv, L.TIN, [168, 164, 156])
  m.quad([roof[1], roof[0], roof[3], roof[2]], [uv[1], uv[0], uv[3], uv[2]], L.TIN, [150, 146, 138])
  // The bench along the back, its tool board, and stacks of old tyres.
  box(-0.6, -depth + 0.62, 0, [2.6, 0.86, 0.38], L.WOOD, TIMBER, 1 / 2)
  const [cx, cz] = at(s, -0.6, -depth + 0.24)
  wares(m, { ...s, y: y + 0.87, x: cx, z: cz }, 2.4, 0.6, 4, () => r() * 0.35)
  box(-0.6, -depth + 0.2, 1.5, [2.4, 1, 0.03], L.WOOD, [120, 88, 60], 1 / 2, false)
  for (let i = 0; i < 11; i++) {
    const tall = 0.34 + (i % 4) * 0.08
    const c: Rgb = i % 3 ? STEEL : [150, 40, 34]
    box(
      -2.7 + i * 0.42,
      -depth + 0.25,
      1.68 + (i % 3) * 0.12,
      [0.025, tall, 0.02],
      L.PAINT,
      c,
      1,
      false
    )
  }
  const tyre: [number, number][] = [
    [0.17, 0],
    [0.33, 0.01],
    [0.36, 0.1],
    [0.33, 0.19],
    [0.17, 0.2]
  ]
  for (const [u, v, n] of [
    [-3.6, -5.9, 4],
    [-3.55, -5.05, 3],
    [3.55, -6.1, 5]
  ]) {
    const [x, z] = at(s, u, v)
    for (let k = 0; k < n; k++) m.lathe(x, y + k * 0.2, z, tyre, 14, L.PAINT, [34, 34, 36])
    solid.box(x, y, z, 0.33, n * 0.2, 0.33, s.dx, s.dz)
  }
  // Posts and roofs open up in front of the lens, as they do along the street.
  solid.soften(m, () => y)
  return finish(shop, m, solid, city, y + 4.55, half * 1.7)
}

/** Turns the shapes into one mesh, hangs the painted board over the front, and hands back what physics needs. */
function finish(
  shop: Shop,
  m: MeshBuilder,
  solid: Solid,
  city: THREE.Material,
  high: number,
  wide: number
) {
  const group = new THREE.Group()
  const body = new THREE.Mesh(toGeometry(m.build()), city)
  body.position.set(shop.x, 0, shop.z)
  body.castShadow = body.receiveShadow = true
  const sign = hangSign(shop.name, shop.hindi, STYLE[shop.kind].paint, wide)
  const [bx, bz] = at({ ...shop, y: 0 }, 0, DRIVE_IN.has(shop.kind) ? 0.75 : 0.12)
  sign.mesh.position.set(bx, high, bz)
  sign.mesh.rotation.y = Math.atan2(shop.dz, -shop.dx)
  group.add(body, sign.mesh)
  return {
    group,
    solid: solid.build(),
    dispose() {
      body.geometry.dispose()
      sign.dispose()
    }
  }
}
