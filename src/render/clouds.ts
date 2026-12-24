import * as THREE from 'three'

/** Metres of sky that one copy of the cloud map covers, and the height of the cloud deck above the ground. */
const TILE = 2600
const DECK = 900

/**
 * GLSL for the drifting cloud deck. The sky draws it and the ground reads its shadow from the same map,
 * so a shadow on the street belongs to a cloud you can see. Needs uSunDir.
 */
export const CLOUD_GLSL = /* glsl */ `
uniform sampler2D uCloudMap;
/** x and z drift in map units, then how much of the sky is covered. */
uniform vec3 uCloud;
float cloudBody(vec2 xz) {
  vec2 p = xz / ${TILE}.0 + uCloud.xy;
  float n = texture2D(uCloudMap, p).r;
  float edge = mix(0.86, 0.3, uCloud.z);
  return smoothstep(edge - 0.1, edge + 0.14, n);
}
/** Cloud thickness seen along a direction from the camera, with wisps at the edges. */
float cloudSeen(vec3 from, vec3 d) {
  vec2 xz = from.xz + d.xz / max(d.y, 0.04) * ${DECK}.0;
  vec2 p = xz / ${TILE}.0 + uCloud.xy;
  float n = texture2D(uCloudMap, p).r + (texture2D(uCloudMap, p * 3.7 + uCloud.yx).g - 0.5) * 0.22;
  float edge = mix(0.86, 0.3, uCloud.z);
  return smoothstep(edge - 0.1, edge + 0.14, n);
}
/** Share of sunlight that passes the clouds above a point on the ground. */
float cloudLight(vec3 p) {
  return 1.0 - 0.8 * cloudBody(p.xz + uSunDir.xz / max(uSunDir.y, 0.25) * ${DECK}.0);
}`

/** Tileable noise: red holds broad cloud shapes, and green holds fine wisps. */
export function cloudMap() {
  const n = 256
  const d = new Uint8Array(n * n * 4)
  let seed = 7
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const layer = (cells: number, octaves: number) => {
    const out = new Float32Array(n * n)
    let gain = 1
    let total = 0
    for (let o = 0; o < octaves; o++, cells *= 2, gain *= 0.5) {
      const lattice = new Float32Array(cells * cells)
      for (let i = 0; i < lattice.length; i++) lattice[i] = random()
      const at = (x: number, y: number) => lattice[(y % cells) * cells + (x % cells)]
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const fx = (x / n) * cells
          const fy = (y / n) * cells
          const ix = Math.floor(fx)
          const iy = Math.floor(fy)
          const tx = fx - ix
          const ty = fy - iy
          const sx = tx * tx * (3 - 2 * tx)
          const sy = ty * ty * (3 - 2 * ty)
          const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx
          const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx
          out[y * n + x] += (a + (b - a) * sy) * gain
        }
      total += gain
    }
    // Stretch the middle of the range, so a cover of one half hides half the sky.
    for (let i = 0; i < out.length; i++)
      out[i] = Math.min(1, Math.max(0, (out[i] / total - 0.5) * 2.1 + 0.5))
    return out
  }
  const broad = layer(4, 5)
  const fine = layer(16, 3)
  for (let i = 0; i < n * n; i++) {
    d[i * 4] = broad[i] * 255
    d[i * 4 + 1] = fine[i] * 255
    d[i * 4 + 3] = 255
  }
  const t = new THREE.DataTexture(d, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
