import * as THREE from 'three'
import { L } from '../world/layers'
import { type MeshData, SOFT } from '../world/mesh'
import type { Atlas } from './atlas'
import { patch, shared } from './shared'

const VERT_HEAD = /* glsl */ `
// The depth-first pass and the picture must put every corner in the same place, to the last bit.
invariant gl_Position;
attribute vec4 tint;
attribute vec4 meta;
varying vec4 vTint;
varying vec2 vTile;
varying vec4 vMeta;
uniform float uPixel;
`

const PERTURB = /* glsl */ `
vec3 bump(vec3 n, vec2 uv, vec2 xy) {
  vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition);
  vec2 d1 = dFdx(uv), d2 = dFdy(uv);
  vec3 p2 = cross(dp2, n), p1 = cross(n, dp1);
  vec3 t = p2 * d1.x + p1 * d2.x, b = p2 * d1.y + p1 * d2.y;
  float k = max(dot(t, t), dot(b, b));
  if (k < 1e-12) return n;
  float inv = inversesqrt(k);
  return normalize(n + (t * xy.x + b * xy.y) * inv);
}
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
`

/** Widens wires, waves flags, and hands the tint and layer on. */
const CITY_VERTEX = /* glsl */ `
      vTint = tint; vTile = uv; vMeta = meta;
      // The last value holds the thickness of a wire, and ${SOFT} more for what may open up in front of the lens.
      vMeta.w = step(${SOFT}.0 - 0.5, meta.w);
      float wire = meta.w - vMeta.w * ${SOFT}.0;
      if (wire > 0.5) {
        // A wire thinner than a pixel breaks into dots that crawl. Keep it a pixel wide, and paler for being thinner.
        float r = wire / 1000.0;
        vec3 eye = cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz;
        float least = 0.55 * uPixel * length(eye);
        float wide = max(least, r);
        // A wire is a flat ribbon, marked by its v, with its slope in u. It turns about its length to face you.
        if (uv.y > 0.5) {
          vec3 along = vec3(-normal.z, 0.0, normal.x) * sign(normal.y) + vec3(0.0, 0.7 * uv.x, 0.0);
          vec3 across = cross(along, eye) + vec3(0.0, 1e-4, 0.0);
          // Behind a tall lorry the view rises among the cables. One that comes close thins away instead of crossing it.
          wide *= smoothstep(0.7, 2.6, length(across) / length(along));
          transformed += normalize(across) * sign(normal.y) * wide - normal * r * 1.4;
        } else transformed += normal * (wide - r);
        if (least > r) {
          vTint.rgb = mix(vTint.rgb, vec3(0.72), 0.5 * (1.0 - r / least));
        }
      }
      if (meta.z > 0.5) {
        float w = meta.z / 255.0;
        transformed.y += sin(uTime * 5.0 + position.x * 2.0) * 0.12 * w;
        transformed.z += sin(uTime * 6.3 + position.x) * 0.2 * w;
      }`

/** Rain darkens flat ground, fills its dips with water, drops rings into the puddles, and mirrors street lamps. */
const WET = /* glsl */ `
      // In a street the lowest part of a reflection shows dark house fronts, not sky.
      float open = 1.0;
      vec3 ripple = vec3(0.0);
      if (uWet > 0.01) {
        float flatness = smoothstep(0.75, 0.97, inverseTransformDirection(normalize(vNormal), viewMatrix).y);
        // Blurred copies of two ground textures give soft puddle shapes over about a fifth of the ground.
        float dip = texture(uAlbedo, vec3(vWorld.xz / 13.0, ${L.GRASS}.0), 3.0).g * 0.6 + texture(uAlbedo, vec3(vWorld.xz / 3.7, ${L.DIRT}.0), 3.0).g * 0.4;
        float pool = smoothstep(0.24, 0.212, dip) * uWet;
        diffuseColor.rgb *= mix(1.0, mix(0.66 - 0.2 * uNight, 0.4 - 0.14 * uNight, pool), uWet * max(flatness, 0.3));
        gloss = max(gloss, flatness * uWet * (0.22 + 0.7 * pool));
        if (pool > 0.05 && flatness > 0.5) {
          vec2 cell = floor(vWorld.xz * 3.0), f = fract(vWorld.xz * 3.0) - 0.5;
          float h = hash21(cell), age = fract(uTime * 1.3 + h * 7.0);
          float ring = sin((length(f) - age * 0.5) * 42.0) * smoothstep(0.09, 0.0, abs(length(f) - age * 0.5)) * (1.0 - age);
          ripple = vec3(f.x, 0.0, f.y) * ring * 0.5 * pool;
        }
        if (uNight > 0.01 && flatness > 0.5) {
          // Street lamps hang about 5.5 m up, so follow the mirrored view ray to that height and read the lamp map there.
          // A wet road is rough, so each lamp smears into a streak towards you.
          vec3 look = normalize(vWorld - cameraPosition);
          vec2 slope = look.xz / max(-look.y, 0.07) + ripple.xz * 1.1;
          vec2 at = (vWorld.xz + slope * 5.5 - uLampRect.xy) * uLampRect.z;
          if (all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)))) {
            vec2 side = normalize(vec2(-look.z, look.x)) * 3.0 * uLampRect.z;
            vec3 lamp = texture2D(uLamps, at).rgb;
            // Shops light the whole street, so only what stands out from the light on both sides is a bulb.
            float bulb = smoothstep(0.0, 0.24, lamp.r - 0.5 * (texture2D(uLamps, at + side).r + texture2D(uLamps, at - side).r));
            // Grit breaks the streak up, so it is never a clean band.
            float grit = smoothstep(0.1, 0.45, texture(uAlbedo, vec3(vWorld.xz / 1.9, ${L.DIRT}.0), 1.0).g);
            totalEmissiveRadiance += lamp / max(max(lamp.r, lamp.g), 0.05) * bulb * (0.34 * grit + 0.55 * pool) * flatness * uWet * pow(1.0 + look.y, 2.0) * uNight;
          }
        }
      }`

/** Marches the view ray into the wall, so arches, shutters, and shops have real depth up close. */
const RELIEF = /* glsl */ `
vec2 relief(vec2 uv, vec2 gx, vec2 gy, float layer) {
  bool front = (layer > ${L.HV_WIN}.0 - 0.5 && layer < ${L.SIGN_0}.0 - 0.5);
  vec3 eye = cameraPosition - vWorld;
  float dist = length(eye);
  if (!front || dist > 24.0) return uv;
  vec3 px = dFdx(vWorld), py = dFdy(vWorld);
  float det = gx.x * gy.y - gx.y * gy.x;
  if (abs(det) < 1e-12) return uv;
  vec3 T = (px * gy.y - py * gx.y) / det, B = (py * gx.x - px * gy.x) / det;
  vec3 n = normalize(cross(T, B));
  vec3 v = eye / dist;
  float vn = abs(dot(v, n));
  // Offset in tiles for each metre of depth.
  // Seen at a slant the steps would smear sideways, so the depth flattens out as the view grazes the wall.
  vec2 slide = vec2(dot(v, T) / dot(T, T), dot(v, B) / dot(B, B)) / max(vn, 0.6) * smoothstep(24.0, 14.0, dist) * smoothstep(0.18, 0.7, vn);
  // A blurred depth turns every hard drop into a short ramp. A ray can then never jump over an edge and fray it.
  float lod = max(2.0, 1.0 + log2(256.0 * max(length(gx), length(gy))));
  const float TOP = 0.12, SPAN = 0.8;
  // Depth shrinks with distance, so fewer steps find it.
  float STEPS = dist > 11.0 ? 6.0 : 10.0;
  float ray = TOP, prevRay = TOP;
  float h = 0.0;
  for (float i = 1.0; i <= STEPS; i++) {
    ray = TOP - 0.52 * i / STEPS;
    h = (textureLod(uSurface, vec3(uv + slide * ray, layer), lod).a * SPAN - 0.6) * 0.65;
    if (h >= ray) break;
    prevRay = ray;
  }
  // Close in on the surface between the last two samples.
  for (int k = 0; k < 4; k++) {
    float mid = (prevRay + ray) * 0.5;
    if ((textureLod(uSurface, vec3(uv + slide * mid, layer), lod).a * SPAN - 0.6) * 0.65 >= mid) ray = mid;
    else prevRay = mid;
  }
  return uv + slide * (prevRay + ray) * 0.5;
}`

/**
 * The one material behind every building, road, prop, and landmark. Layers come from the texture arrays.
 * detail adds depth to walls and bumps to surfaces. Pass the material again to change it.
 */
export function cityMaterial(
  atlas: Atlas,
  detail: boolean,
  m: THREE.Material = new THREE.MeshLambertMaterial()
) {
  m.needsUpdate = true
  patch(m, `city-${detail}`, {
    uniforms: { uAlbedo: { value: atlas.color }, uSurface: { value: atlas.surface } },
    vertexHead: VERT_HEAD,
    vertex: CITY_VERTEX,
    fragmentHead: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uAlbedo; uniform sampler2DArray uSurface;
      varying vec4 vTint; varying vec2 vTile; varying vec4 vMeta;
      ${PERTURB}
      ${detail ? RELIEF : ''}`,
    map: /* glsl */ `
      // A pole, an awning, or a pile of goods never blocks the view. A triangle that starts on a wall stays whole near it.
      if (vMeta.w > 0.3 && opened(lensGap(vWorld, 0.8, uOpen.w, uOpenEnd.x))) discard;
      float layer = floor(vMeta.x + 0.5);
      vec2 tile = vTile;
      vec2 gx = dFdx(vTile), gy = dFdy(vTile);
      ${detail ? 'tile = relief(vTile, gx, gy, layer);' : ''}
      vec4 tex = textureGrad(uAlbedo, vec3(tile, layer), gx, gy);
      diffuseColor.rgb = tex.rgb * pow(vTint.rgb, vec3(2.2)) * vTint.a;
      if (layer > ${L.PLASTER}.0 - 0.5 && layer < ${L.SIGN_0}.0 - 0.5 && !(layer > ${L.SH_SPICE}.0 - 0.5 && layer < ${L.SH_PUPPETS}.0 + 0.5)) {
        // Slow stains that follow the wall instead of the tile, so no two bays look alike.
        vec2 wp = vec2(vWorld.x + vWorld.z * 0.71, vWorld.y * 0.8 + vWorld.z * 0.05);
        // They are soft, so a blurred copy picked by distance will do. It costs far less than a sharp, slanted read.
        float away = length(vViewPosition);
        float m1 = textureLod(uAlbedo, vec3(wp / 23.0, ${L.GRASS}.0), log2(away * 0.045 + 1.0)).g, m2 = textureLod(uAlbedo, vec3(wp / 7.3 + 0.31, ${L.DIRT}.0), log2(away * 0.14 + 1.0)).g;
        diffuseColor.rgb *= mix(vec3(0.87, 0.85, 0.81), vec3(1.09), smoothstep(0.18, 0.42, m1 * 0.6 + m2 * 0.4));
      }
      vec4 surf = textureGrad(uSurface, vec3(tile, layer), gx, gy);
      // Sky light does not reach into a recess or under an eave, so both read as dark from across the lake.
      diffuseColor.rgb *= (1.0 - 0.5 * smoothstep(0.72, 0.3, surf.a)) * mix(0.55, 1.0, smoothstep(-0.9, -0.2, inverseTransformDirection(normalize(vNormal), viewMatrix).y));`,
    normal: detail
      ? /* glsl */ `if (-vViewPosition.z > -90.0) normal = bump(normal, vTile, (surf.rg * 2.0 - 1.0) * 0.9);`
      : '',
    emissive: /* glsl */ `
      float gloss = clamp(1.0 - surf.b * 1.6, 0.0, 1.0);
      ${WET}
      if (gloss > 0.01) {
        vec3 toEye = normalize(cameraPosition - vWorld);
        vec3 nw = inverseTransformDirection(normalize(vNormal), viewMatrix);
        nw = normalize(nw + ripple);
        vec3 r = reflect(-toEye, nw);
        open = mix(1.0, mix(0.5, 1.0, smoothstep(0.05, 0.5, r.y)), uWet);
        // A damp street hardly shines, and standing water mirrors the sky.
        float f = mix(0.12, 0.05 + 0.13 * gloss * gloss, uWet) + 0.88 * pow(1.0 - clamp(dot(nw, toEye), 0.0, 1.0), mix(4.0, 6.0, uWet));
        // After dark the sky holds no detail worth the texture reads, and neither does a reflection too faint to see.
        vec3 sky = uNight > 0.9 || f * gloss < 0.012 ? uHaze : skyPhoto(vec3(r.x, abs(r.y) * 0.9 + 0.05, r.z));
        totalEmissiveRadiance += sky * f * open * gloss * mix(0.75, 0.85, uWet) + uSunColor * pow(max(dot(r, uSunDir), 0.0), 220.0) * gloss * 0.6 * sunShade;
      }
      if (uNight > 0.01 && tex.a > 0.04) {
        bool sign = layer >= ${L.SIGN_0}.0 - 0.5;
        float id = hash21(floor(vTile) + vMeta.y * 7.13);
        float lit = sign ? 1.0 : step(id, 0.46);
        vec3 lamp = sign ? tex.rgb * 0.7 : mix(vec3(1.0, 0.62, 0.28), vec3(0.85, 0.92, 1.0), step(0.86, fract(id * 17.0))) * (0.2 + tex.rgb * 0.9);
        if (layer > ${L.SH_SPICE}.0 - 0.5 && layer < ${L.SH_PUPPETS}.0 + 0.5) { lamp = tex.rgb * vec3(1.05, 0.9, 0.7); lit = step(id, 0.8); }
        totalEmissiveRadiance += lamp * tex.a * lit * uNight * 0.55;
      }`
  })
  return m
}

/**
 * Writes the depth of city meshes and no colour, with the same vertex motion as cityMaterial. Drawn first for the
 * houses around you, it spares the shading of everything they hide.
 */
export function cityDepthMaterial() {
  const m = new THREE.MeshBasicMaterial({ colorWrite: false })
  m.onBeforeCompile = s => {
    s.uniforms.uTime = shared.uTime
    s.uniforms.uPixel = shared.uPixel
    s.uniforms.uOpen = shared.uOpen
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uTime;\nuniform vec4 uOpen;\n${VERT_HEAD}`
      )
      .replace(
        '#include <project_vertex>',
        `${CITY_VERTEX}
        #include <project_vertex>
        // What may open up in front of the lens must hide nothing here, or the picture keeps holes where it has opened.
        // So it goes to the far end of the depth range, anywhere near the line from the lens to the hero.
        if (vMeta.w > 0.5 && length(mvPosition.xyz) < distance(uOpen.xyz, cameraPosition) + 6.0) {
          #ifdef USE_REVERSED_DEPTH_BUFFER
            gl_Position.z = 0.0;
          #else
            gl_Position.z = gl_Position.w;
          #endif
        }`
      )
  }
  m.customProgramCacheKey = () => 'city-depth'
  return m
}

/** Ground with four blended materials, driven by per-vertex weights. */
export function terrainMaterial(
  atlas: Atlas,
  detail: boolean,
  m: THREE.Material = new THREE.MeshLambertMaterial()
) {
  m.needsUpdate = true
  patch(m, `terrain-${detail}`, {
    uniforms: { uAlbedo: { value: atlas.color }, uSurface: { value: atlas.surface } },
    vertexHead: VERT_HEAD,
    vertex: 'vTint = tint; vMeta = meta / 255.0;',
    fragmentHead: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uAlbedo; uniform sampler2DArray uSurface;
      varying vec4 vTint; varying vec4 vMeta;
      ${PERTURB}
      vec3 mat(vec2 p, float layer) { return texture(uAlbedo, vec3(p, layer)).rgb; }
      float dot2(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float blobs(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(dot2(i), dot2(i + vec2(1, 0)), f.x), mix(dot2(i + vec2(0, 1)), dot2(i + 1.0), f.x), f.y);
      }`,
    map: /* glsl */ `
      vec2 gp = vWorld.xz;
      vec4 w = vMeta / max(0.001, dot(vMeta, vec4(1.0)));
      float far = clamp(length(vViewPosition) / 260.0, 0.0, 1.0);
      vec3 dirt = mat(gp / 3.1, ${L.DIRT}.0);
      vec3 c = dirt * w.x;
      if (w.y > 0.02) c += mix(mat(gp / 2.6, ${L.GRASS}.0), mat(gp / 2.3, ${L.LUSH}.0) * vec3(1.0, 0.86, 0.9), smoothstep(0.35, 0.9, w.y)) * w.y;
      if (w.z > 0.02) c += mat(gp / 6.5, ${L.ROCK}.0) * w.z;
      if (w.w > 0.05) {
        vec3 slab = mat(gp / 2.6, ${L.PAVER}.0);
        // The mesher tints the old city's open ground dark. There, worn tarmac and grit have buried most of the old slabs.
        float old = smoothstep(0.7, 0.64, vTint.r);
        if (old > 0.0) {
          float lost = smoothstep(0.34, 0.46, blobs(gp / 6.3) * 0.65 + blobs(gp / 1.7) * 0.35);
          slab = mix(slab, mix(mat(gp / 9.0, ${L.SQUARE}.0), dirt * 1.1, smoothstep(0.62, 0.8, blobs(gp.yx / 4.1 + 9.0)) * 0.55) * 1.15, lost * old);
        }
        c += slab * w.w;
      }
      // A second, larger sample breaks up visible tiling.
      float macro = dot(mat(gp.yx / 61.0 + 0.37, ${L.GRASS}.0), vec3(0.333));
      c *= mix(1.0, 0.55 + macro * 1.4, 0.6);
      // Open land is never one colour: dry straw and greener hollows lie in patches from a few metres to a field wide.
      // Blurred copies of two ground textures give the patches, as they give the puddles.
      float patchy = smoothstep(0.19, 0.27, textureLod(uAlbedo, vec3(gp / 233.0, ${L.GRASS}.0), 6.0).g * 0.6 + textureLod(uAlbedo, vec3(gp.yx / 517.0 + 0.31, ${L.DIRT}.0), 5.0).g * 0.4);
      vec3 straw = mix(c, dot(c, vec3(0.3, 0.59, 0.11)) * vec3(1.25, 1.08, 0.78), 0.65);
      c = mix(c, mix(c * vec3(0.6, 0.72, 0.62), straw, patchy), w.x + w.y);
      diffuseColor.rgb = c * pow(vTint.rgb, vec3(2.2)) * 1.2;
      // Past the reach of the drawn trees, hillsides keep their thorn scrub as dark clumps, thicker in the gullies.
      float away = length(vViewPosition);
      if (away > 160.0 && w.w < 0.3) {
        float tilt = smoothstep(0.998, 0.95, inverseTransformDirection(normalize(vNormal), viewMatrix).y);
        float clump = blobs(gp / 9.0) * 0.5 + blobs(gp / 23.0) * 0.32 + blobs(gp / 140.0) * 0.3;
        float cover = smoothstep(0.62 - tilt * 0.12 - w.y * 0.1, 0.78 - tilt * 0.12, clump) * (0.25 + tilt * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - tilt * 0.22), vec3(0.034, 0.042, 0.018), cover * smoothstep(160.0, 420.0, away));
      }`,
    emissive: /* glsl */ `
      float gloss = 0.0;
      ${WET}
      if (gloss > 0.01) {
        vec3 toEye = normalize(cameraPosition - vWorld);
        vec3 nw = normalize(inverseTransformDirection(normalize(vNormal), viewMatrix) + ripple);
        vec3 r = reflect(-toEye, nw);
        open = mix(1.0, mix(0.5, 1.0, smoothstep(0.05, 0.5, r.y)), uWet);
        float f = 0.03 + 0.13 * gloss * gloss * uWet + 0.55 * pow(1.0 - clamp(dot(nw, toEye), 0.0, 1.0), 6.0);
        totalEmissiveRadiance += (uNight > 0.9 ? uHaze : skyPhoto(vec3(r.x, abs(r.y) + 0.03, r.z))) * f * open * gloss * 0.8;
      }`,
    normal: detail
      ? /* glsl */ `if (far < 0.35) {
          float lay = w.y > 0.5 ? ${L.GRASS}.0 : w.w > 0.5 ? ${L.CONCRETE}.0 : w.z > 0.45 ? ${L.ROCK}.0 : ${L.DIRT}.0;
          vec2 q = gp / (w.z > 0.45 ? 6.5 : 3.1);
          normal = bump(normal, vec2(q.x, -q.y), (texture(uSurface, vec3(q, lay)).rg * 2.0 - 1.0) * (1.0 - far * 2.8));
        }`
      : ''
  })
  return m
}

/** Wraps worker buffers in a geometry. */
export function toGeometry(d: MeshData) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(d.nrm, 4, true))
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2))
  g.setAttribute('tint', new THREE.BufferAttribute(d.tint, 4, true))
  g.setAttribute('meta', new THREE.BufferAttribute(d.meta, 4, false))
  if (d.sphere) {
    const [x, y, z, r] = d.sphere
    g.setIndex(new THREE.BufferAttribute(d.short ?? d.index, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r)
    return g
  }
  const n = d.pos.length / 3
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(d.index) : d.index, 1))
  g.computeBoundingSphere()
  return g
}
