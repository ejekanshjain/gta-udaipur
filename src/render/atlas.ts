import * as THREE from 'three'
import { file } from '../file'
import { ATLAS } from '../world/layers'

async function bitmap(url: string) {
  const r = await fetch(url)
  if (!r.ok)
    throw new Error(`Texture ${url} failed to load: ${r.status}. Buildings can't be drawn.`)
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' })
}

/** Copies one square cell of a texture sheet, flipped so v runs upwards. */
function cell(c: OffscreenCanvasRenderingContext2D, img: ImageBitmap, i: number, size: number) {
  c.setTransform(1, 0, 0, -1, 0, size)
  c.drawImage(
    img,
    (i % ATLAS.cols) * size,
    Math.floor(i / ATLAS.cols) * size,
    size,
    size,
    0,
    0,
    size,
    size
  )
  return c.getImageData(0, 0, size, size).data
}

function context(size: number) {
  const c = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true })
  if (!c) throw new Error('The browser refused a 2D canvas. Textures can’t be unpacked.')
  return c
}

function array(data: Uint8Array<ArrayBuffer>, size: number, srgb: boolean, aniso: number) {
  const t = new THREE.DataArrayTexture(data, size, size, ATLAS.count)
  t.format = THREE.RGBAFormat
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = aniso
  t.needsUpdate = true
  // The pixels live on the graphics card after upload, so free the 60 MB copy.
  t.onUpdate = () => {
    t.image.data = new Uint8Array(0)
    t.onUpdate = null
  }
  return t
}

/** Loads the shared texture arrays: colour plus night glow, and surface normal, roughness, and depth. */
export async function loadAtlas(aniso: number) {
  const [a, s, g, d] = await Promise.all(
    ['albedo', 'surface', 'glow', 'height'].map(n => bitmap(file(`textures/${n}.webp`)))
  )
  const { count, albedo: AL, surface: NL } = ATLAS
  const color = new Uint8Array(AL * AL * 4 * count)
  const surface = new Uint8Array(NL * NL * 4 * count)
  const big = context(AL)
  const small = context(NL)
  const k = AL / NL
  for (let i = 0; i < count; i++) {
    const c = cell(big, a, i, AL)
    const glow = cell(small, g, i, NL)
    color.set(c, i * AL * AL * 4)
    for (let y = 0, o = i * AL * AL * 4 + 3; y < AL; y++) {
      const row = Math.floor(y / k) * NL
      for (let x = 0; x < AL; x++, o += 4) color[o] = glow[(row + Math.floor(x / k)) * 4]
    }
    surface.set(cell(small, s, i, NL), i * NL * NL * 4)
    const deep = cell(small, d, i, NL)
    for (let q = 0, o = i * NL * NL * 4 + 3; q < deep.length; q += 4) surface[o + q] = deep[q]
  }
  for (const b of [a, s, g, d]) b.close()
  return {
    color: array(color, AL, true, aniso),
    surface: array(surface, NL, false, Math.min(4, aniso))
  }
}

export type Atlas = Awaited<ReturnType<typeof loadAtlas>>
