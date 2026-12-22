import * as THREE from 'three'
import { L } from '../world/layers'
import type { MeshData } from '../world/mesh'
import type { Atlas } from './atlas'
import { patch } from './shared'

const VERT_HEAD = /* glsl */ `
attribute vec4 tint;
attribute vec4 meta;
varying vec4 vTint;
varying vec2 vTile;
varying vec4 vMeta;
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

/** The one material behind every building, road, prop, and landmark. Layers come from the texture arrays. */
export function cityMaterial(atlas: Atlas, detail: boolean) {
  const m = new THREE.MeshLambertMaterial()
  patch(m, `city-${detail}`, {
    uniforms: { uAlbedo: { value: atlas.color }, uSurface: { value: atlas.surface } },
    vertexHead: VERT_HEAD,
    vertex: /* glsl */ `
      vTint = tint; vTile = uv; vMeta = meta;
      if (meta.z > 0.5) {
        float w = meta.z / 255.0;
        transformed.y += sin(uTime * 5.0 + position.x * 2.0) * 0.12 * w;
        transformed.z += sin(uTime * 6.3 + position.x) * 0.2 * w;
      }`,
    fragmentHead: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uAlbedo; uniform sampler2DArray uSurface;
      varying vec4 vTint; varying vec2 vTile; varying vec4 vMeta;
      ${PERTURB}`,
    map: /* glsl */ `
      float layer = floor(vMeta.x + 0.5);
      vec4 tex = texture(uAlbedo, vec3(vTile, layer));
      diffuseColor.rgb = tex.rgb * pow(vTint.rgb, vec3(2.2)) * vTint.a;
      vec4 surf = texture(uSurface, vec3(vTile, layer));`,
    normal: detail
      ? /* glsl */ `if (-vViewPosition.z > -90.0) normal = bump(normal, vTile, (surf.rg * 2.0 - 1.0) * 0.9);`
      : '',
    emissive: /* glsl */ `
      float gloss = clamp(1.0 - surf.b * 1.6, 0.0, 1.0);
      if (gloss > 0.01) {
        vec3 toEye = normalize(cameraPosition - vWorld);
        vec3 nw = inverseTransformDirection(normalize(vNormal), viewMatrix);
        vec3 r = reflect(-toEye, nw);
        float f = 0.12 + 0.88 * pow(1.0 - clamp(dot(nw, toEye), 0.0, 1.0), 4.0);
        vec3 sky = mix(uSkyLow, uSkyTop, clamp(r.y * 1.6, 0.0, 1.0));
        totalEmissiveRadiance += sky * f * gloss * 0.8 + uSunColor * pow(max(dot(r, uSunDir), 0.0), 180.0) * gloss * 3.0;
      }
      if (uNight > 0.01 && tex.a > 0.04) {
        bool sign = layer >= ${L.SIGN_0}.0 - 0.5;
        float id = hash21(floor(vTile) + vMeta.y * 7.13);
        float lit = sign ? 1.0 : step(id, 0.46);
        vec3 lamp = sign ? tex.rgb * 1.5 : mix(vec3(1.0, 0.62, 0.28), vec3(0.85, 0.92, 1.0), step(0.86, fract(id * 17.0))) * (0.35 + tex.rgb * 1.4);
        totalEmissiveRadiance += lamp * tex.a * lit * uNight * 0.95;
      }`
  })
  return m
}

/** Ground with four blended materials, driven by per-vertex weights. */
export function terrainMaterial(atlas: Atlas, detail: boolean) {
  const m = new THREE.MeshLambertMaterial()
  patch(m, `terrain-${detail}`, {
    uniforms: { uAlbedo: { value: atlas.color }, uSurface: { value: atlas.surface } },
    vertexHead: VERT_HEAD,
    vertex: 'vTint = tint; vMeta = meta / 255.0;',
    fragmentHead: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uAlbedo; uniform sampler2DArray uSurface;
      varying vec4 vTint; varying vec4 vMeta;
      ${PERTURB}
      vec3 mat(vec2 p, float layer) { return texture(uAlbedo, vec3(p, layer)).rgb; }`,
    map: /* glsl */ `
      vec2 gp = vWorld.xz;
      vec4 w = vMeta / max(0.001, dot(vMeta, vec4(1.0)));
      float far = clamp(length(vViewPosition) / 260.0, 0.0, 1.0);
      vec3 dirt = mat(gp / 3.1, ${L.DIRT}.0);
      vec3 c = dirt * w.x;
      if (w.y > 0.02) c += mix(mat(gp / 2.6, ${L.GRASS}.0), mat(gp / 2.3, ${L.LUSH}.0), smoothstep(0.35, 0.9, w.y)) * w.y;
      if (w.z > 0.02) c += mat(gp / 6.5, ${L.ROCK}.0) * w.z;
      if (w.w > 0.02) c += mat(gp / 2.4, ${L.CONCRETE}.0) * w.w;
      // A second, larger sample breaks up visible tiling.
      float macro = dot(mat(gp.yx / 61.0 + 0.37, ${L.GRASS}.0), vec3(0.333));
      c *= mix(1.0, 0.55 + macro * 1.4, 0.6);
      diffuseColor.rgb = c * pow(vTint.rgb, vec3(2.2)) * 1.35;`,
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
  const n = d.pos.length / 3
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(d.index) : d.index, 1))
  g.computeBoundingSphere()
  return g
}
