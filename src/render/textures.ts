import * as THREE from 'three'

/** Pictures waiting for their trip to the graphics card. */
const waiting: { t: THREE.Texture; done: () => void }[] = []
/** True once someone calls sendTextures every frame. Test pages never do, so their pictures load on first use. */
let live = false

/**
 * Loads a picture without holding up a frame. The browser decodes it on another thread, and it goes to the graphics
 * card in a frame of its own. The first row of the picture is the first row of the texture, as with flipY off.
 */
export async function loadTexture(url: string, set?: (t: THREE.Texture) => void) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`Loading the picture ${url} failed with status ${r.status}.`)
  const image = await createImageBitmap(await r.blob(), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none'
  })
  const t = new THREE.Texture(image)
  t.flipY = false
  set?.(t)
  t.needsUpdate = true
  if (live) await new Promise<void>(done => waiting.push({ t, done }))
  return t
}

/** Sends waiting pictures to the graphics card. Call once a frame, and with all set behind loading screens. */
export function sendTextures(renderer: THREE.WebGLRenderer, all: boolean) {
  live = true
  do {
    const next = waiting.shift()
    if (!next) return
    renderer.initTexture(next.t)
    next.done()
  } while (all)
}
