import * as THREE from 'three'
import { patch } from '../render/shared'
import type { Library } from './models'

/** Texels per vehicle in the state texture: 14 of general state, then 3 for each moving part. */
export const HEAD = 14
export const MAX_PARTS = 12
export const WIDTH = HEAD + MAX_PARTS * 3
export const MAX_DENTS = 6

/**
 * Reads one vehicle's row of state. Rows hold:
 * 0 paint rgb and dirt, 1 head, brake, left, and right lamps, 2 siren, scorch, reverse lamps, and dent count,
 * 3 packed plate letters, 4 first wheel part, the only part to draw or 0 for all, unused, and dash light, 5 smashed lamps, 6 to 11 dents (place, depth),
 * 12 smashed windows as bits, where front side windows end, and the lowest window edge,
 * 13 paint finish, artwork, artwork colour as one number, and headlamp colour.
 */
const STATE = /* glsl */ `
attribute vec4 tint;
attribute vec4 surf;
uniform highp sampler2D uState;
int vehicleRow;
vec4 state(int x) { return texelFetch(uState, ivec2(x, vehicleRow), 0); }
vec3 partMove(vec3 p, int part) {
  vec4 h = vec4(p, 1.0);
  int o = ${HEAD} + part * 3;
  return vec3(dot(state(o), h), dot(state(o + 1), h), dot(state(o + 2), h));
}
vec3 partTurn(vec3 n, int part) {
  int o = ${HEAD} + part * 3;
  return vec3(dot(state(o).xyz, n), dot(state(o + 1).xyz, n), dot(state(o + 2).xyz, n));
}
float dent(inout vec3 p, int part) {
  vec4 s = state(2);
  int n = int(s.w);
  if (n == 0 || float(part) >= state(4).x) return 0.0;
  float sum = 0.0;
  for (int i = 0; i < n; i++) {
    vec4 d = state(6 + i);
    float r = 0.42 + d.w * 1.7;
    float k = 1.0 - smoothstep(0.0, r, distance(p, d.xyz));
    if (k <= 0.0) continue;
    vec3 q = p * 9.0;
    float crumple = 0.62 + 0.38 * sin(q.x + 1.7 * sin(q.z)) * sin(q.y * 1.3 + q.z);
    vec3 inward = normalize(vec3(0.0, 0.62, d.z * 0.55) - d.xyz);
    p += inward * d.w * k * crumple;
    sum += k * min(1.0, d.w * 6.0);
  }
  return sum;
}`

const ROW = 'vehicleRow = int(getIndirectIndex(gl_DrawID)); int part = int(surf.w + 0.5);'

const VERTEX_HEAD = /* glsl */ `${STATE}
varying vec4 vTint; varying vec4 vSurf; varying vec2 vUv2; varying vec4 vLocal;
flat varying vec4 vPaint; flat varying vec4 vLamps; flat varying vec4 vMood; flat varying vec4 vPlate; flat varying vec4 vWear; flat varying vec4 vBroken; flat varying float vGone; flat varying vec4 vStyle;`

const FRAGMENT_HEAD = /* glsl */ `
varying vec4 vTint; varying vec4 vSurf; varying vec2 vUv2; varying vec4 vLocal;
flat varying vec4 vPaint; flat varying vec4 vLamps; flat varying vec4 vMood; flat varying vec4 vPlate; flat varying vec4 vWear; flat varying vec4 vBroken; flat varying float vGone; flat varying vec4 vStyle;
uniform sampler2D uColor; uniform sampler2D uSurface; uniform vec4 uGlyphs;
float n31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(n31(i), n31(i + vec3(1, 0, 0)), f.x), mix(n31(i + vec3(0, 1, 0)), n31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(n31(i + vec3(0, 0, 1)), n31(i + vec3(1, 0, 1)), f.x), mix(n31(i + vec3(0, 1, 1)), n31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float glyphAt(int slot) {
  float v = slot < 3 ? vPlate.x : slot < 6 ? vPlate.y : slot < 9 ? vPlate.z : vPlate.w;
  int k = slot % 3;
  int n = int(v + 0.5);
  return float(k == 0 ? n / 1369 : k == 1 ? (n / 37) % 37 : n % 37);
}
float ink(float code, vec2 cell) {
  if (code > 35.5 || cell.x < 0.0 || cell.x > 1.0 || cell.y < 0.0 || cell.y > 1.0) return 0.0;
  vec2 uv = uGlyphs.xy + vec2((code + cell.x) / 36.0, cell.y) * uGlyphs.zw;
  return 1.0 - textureLod(uColor, uv, 0.0).r;
}
vec3 rgbOf(float n) {
  int c = int(n + 0.5);
  vec3 s = vec3(float(c / 65536), float((c / 256) % 256), float(c % 256)) / 255.0;
  return s * s;
}
/** Signboard artwork over the paint: how much of the second colour, a third one, and a dark outline shows. p is across, up, and along. */
vec3 artwork(int kind, vec3 p) {
  float along = p.z, up = p.y, across = abs(p.x);
  if (kind == 1) return vec3(step(abs(across - 0.17), 0.09), 0.0, 0.0);
  if (kind == 2) {
    float w = fract(up * 5.0 + abs(fract(along * 2.2) - 0.5) * 1.5);
    return vec3(step(w, 0.3), step(0.45, w) * step(w, 0.6), 0.0);
  }
  if (kind == 3) {
    // A lorry border: a garland of flowers between two ruled lines, with diamonds below.
    float y = fract(up * 1.9) / 1.9, line = step(abs(y - 0.05), 0.008) + step(abs(y - 0.29), 0.008);
    vec2 c = vec2(fract(along * 4.0) - 0.5, (y - 0.17) * 4.0);
    float a = atan(c.y, c.x), r = length(c), petal = 0.27 + 0.1 * abs(cos(a * 3.0));
    vec2 d = vec2(abs(fract(along * 8.0) - 0.5), abs(y - 0.4) * 8.0);
    return vec3(max(line, max(step(r, petal) * step(0.11, r), step(d.x + d.y, 0.34))), step(r, 0.11), step(petal, r) * step(r, petal + 0.045));
  }
  if (kind == 4) {
    // Eyes of a peacock feather in staggered rows.
    float row = floor(up * 3.4);
    vec2 c = vec2(fract(along * 2.6 + 0.5 * mod(row, 2.0)) - 0.5, fract(up * 3.4) - 0.52);
    float r = length(c * vec2(1.25 + c.y * 0.9, 1.0));
    return vec3(step(r, 0.36) * step(0.2, r), step(r, 0.12), step(0.12, r) * step(r, 0.2));
  }
  if (kind == 5) return vec3(step(0.5, fract(floor(along * 6.0) * 0.5 + floor(up * 6.0) * 0.5)) * step(abs(up - 0.62), 0.166), 0.0, 0.0);
  return vec3(0.0);
}
/** Draws RJ 27 AB 1234 in one or two rows. */
vec3 plateColor(vec2 uv, bool two, bool yellow) {
  vec3 back = yellow ? vec3(0.86, 0.5, 0.02) : vec3(0.78, 0.78, 0.76);
  vec2 e = min(uv, 1.0 - uv);
  float edge = min(e.x * (two ? 1.6 : 4.4), e.y);
  float dark = smoothstep(0.03, 0.045, edge) - smoothstep(0.06, 0.075, edge);
  float n;
  if (two) {
    float row = floor(uv.y * 2.0);
    float len = row < 0.5 ? 4.0 : 6.0;
    float at = (uv.x - 0.08) / 0.84 * len;
    int slot = int(floor(at)) + (row < 0.5 ? 0 : 4);
    n = at < 0.0 || at >= len ? 0.0 : ink(glyphAt(slot), vec2(fract(at), (fract(uv.y * 2.0) - 0.14) / 0.72));
  } else {
    float at = (uv.x - 0.05) / 0.9 * 11.5;
    // Small gaps fall after the state, the district, and the series.
    float shift = at < 2.0 ? 0.0 : at < 4.5 ? 0.5 : at < 7.0 ? 1.0 : 1.5;
    float k = at - shift;
    bool gap = (at >= 2.0 && at < 2.5) || (at >= 4.5 && at < 5.0) || (at >= 7.0 && at < 7.5);
    n = gap || k < 0.0 || k >= 10.0 ? 0.0 : ink(glyphAt(int(floor(k))), vec2(fract(k), (uv.y - 0.15) / 0.7));
  }
  return mix(back, vec3(0.012), max(n, dark * 0.8));
}`

const MAP = /* glsl */ `
int code = int(vSurf.z + 0.5);
vec4 tex = texture2D(uColor, vUv2);
vec4 sur = texture2D(uSurface, vUv2);
vec3 base = tex.rgb * pow(vTint.rgb, vec3(2.2));
float paint = code == 1 ? 1.0 : tex.a;
// Even white car paint reflects only about three quarters of the light.
int finish = int(vStyle.x + 0.5);
vec3 coat = vPaint.rgb;
if (finish == 2) {
  // Pearl turns towards its neighbouring colour where the panel curves away.
  float away = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.4);
  coat = mix(coat, coat.brg * 0.6 + coat * 0.25 + 0.12, away * 0.8);
}
if (vStyle.y > 0.5 && paint > 0.5) {
  // Turn the drawing to face each panel, so bonnets, roofs, and bumpers get it unstretched.
  vec3 spot = vLocal.xyz, side = normalize(cross(dFdx(spot), dFdy(spot)));
  if (vStyle.y > 1.5) {
    if (abs(side.y) > 0.62) spot.y = abs(spot.x) + 0.3;
    else if (abs(side.z) > 0.7) spot.z = spot.x;
  }
  vec3 art = artwork(int(vStyle.y + 0.5), spot);
  coat = mix(coat, rgbOf(vStyle.z), art.x);
  coat = mix(coat, vec3(0.78, 0.45, 0.03), art.y);
  coat = mix(coat, vec3(0.02, 0.015, 0.04), art.z);
}
base *= mix(vec3(1.0), coat * 0.76, paint);
float lampGone = 0.0;
if (code >= 9 && code <= 12) {
  base = plateColor(vUv2, code == 10 || code == 12, code >= 11);
  paint = 0.0;
}
// Road dust climbs from the sills and settles on flat tops.
float grime = vnoise(vLocal.xyz * 1.7) * 0.6 + (vViewPosition.z < 22.0 ? vnoise(vLocal.xyz * vec3(9.0, 5.0, 9.0)) * 0.4 : 0.2);
float low = 1.0 - smoothstep(0.12, 0.78, vLocal.y);
float dust = vPaint.a * clamp(low * low * 1.5 + 0.1 + (grime - 0.5) * (0.25 + low * 0.7), 0.0, 1.0);
dust *= (code >= 2 && code <= 8 ? 0.4 : 1.0) * (vSurf.w > 0.5 ? 0.42 : 1.0);
base = mix(base, vec3(0.30, 0.215, 0.135) * (0.75 + 0.5 * grime), dust * 0.62);
// Crashes scrape paint to metal, and fire blackens everything.
float scrape = vLocal.w < 0.01 ? 0.0 : clamp(smoothstep(0.22, 0.8, vLocal.w) * 1.2 * smoothstep(0.35, 0.75, vnoise(vLocal.xyz * vec3(7.0, 26.0, 7.0)) + vLocal.w * 0.25), 0.0, 1.0) * paint;
base = mix(base, vec3(0.32, 0.31, 0.3), scrape * 0.8);
float soot = clamp(vMood.y * (0.55 + grime * 0.8), 0.0, 1.0);
base = mix(base, vec3(0.012, 0.011, 0.01), soot);
diffuseColor.rgb = base;`

const ROUGH = /* glsl */ `
float roughnessFactor = clamp(vSurf.x * sur.b + dust * 0.45 + scrape * 0.2 + soot * 0.5, 0.045, 1.0);
if (finish == 3) roughnessFactor = mix(roughnessFactor, 0.78, paint);
else if (finish == 4) roughnessFactor = mix(roughnessFactor, 0.16, paint);
else if (finish > 0) roughnessFactor = mix(roughnessFactor, 0.34 + dust * 0.3, paint);`
const METAL = /* glsl */ `
float metalnessFactor = clamp(vSurf.y * sur.a * (1.0 - dust * 0.7) + scrape * 0.7, 0.0, 1.0) * (1.0 - soot);
if (finish == 1 || finish == 2) {
  // Flakes only show up close, where they are wider than a pixel.
  float flake = vViewPosition.z < 9.0 ? step(0.86, n31(floor(vLocal.xyz * 420.0))) : 0.14;
  metalnessFactor = mix(metalnessFactor, (0.42 + flake * 0.5) * (1.0 - soot), paint * (1.0 - dust));
} else if (finish == 4) metalnessFactor = mix(metalnessFactor, 0.95 * (1.0 - soot), paint * (1.0 - dust));`

const NORMAL = /* glsl */ `
vec2 bumpXY = (sur.rg * 2.0 - 1.0);
if (code < 9 && dot(bumpXY, bumpXY) > 0.0009 && -vViewPosition.z > -30.0) {
  vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition);
  vec2 d1 = dFdx(vUv2), d2 = dFdy(vUv2);
  vec3 q2 = cross(dp2, normal), q1 = cross(normal, dp1);
  vec3 t = q2 * d1.x + q1 * d2.x, b = q2 * d1.y + q1 * d2.y;
  float k = max(dot(t, t), dot(b, b));
  if (k > 1e-20) normal = normalize(normal + (t * bumpXY.x - b * bumpXY.y) * inversesqrt(k) * 0.9);
}
if (vLocal.w > 0.02) {
  // Buckled panels catch the light at odd angles.
  vec3 w = vLocal.xyz * 13.0;
  vec3 r = vec3(vnoise(w), vnoise(w + 17.0), vnoise(w + 41.0)) - 0.5;
  normal = normalize(normal + r * min(vLocal.w, 1.0) * 0.9);
}`

const EMISSIVE = /* glsl */ `
vec3 eye = normalize(cameraPosition - vWorld);
vec3 nw = inverseTransformDirection(normal, viewMatrix);
if ((paint > 0.4 || code == 14) && vViewPosition.z < 90.0) {
  // A clear coat mirrors the sky crisply over the softer paint below.
  vec3 r = reflect(-eye, nw);
  float f = (0.04 + 0.96 * pow(1.0 - clamp(dot(nw, eye), 0.0, 1.0), 5.0)) * (1.0 - dust * 0.8) * (1.0 - scrape) * (1.0 - soot) * (0.35 + 0.65 * vTint.a) * (finish == 3 ? 0.12 : 1.0);
  vec3 sky = r.y > 0.0 ? skyPhoto(normalize(r + vec3(0.0, 0.03, 0.0))) : uHaze * 0.35;
  sky = mix(uHaze * 0.35, sky, smoothstep(-0.05, 0.12, r.y));
  totalEmissiveRadiance += sky * f * 0.9;
}
float white = max(tex.r, max(tex.g, tex.b));
if (code == 2) totalEmissiveRadiance += (vStyle.w > 0.5 ? rgbOf(vStyle.w) : vec3(1.0, 0.9, 0.72)) * vLamps.x * (0.25 + 0.75 * white) * mix(3.0, 7.0, uNight) * (vLocal.x > 0.0 ? 1.0 - vBroken.x : 1.0 - vBroken.y);
else if (code == 3) {
  float red = smoothstep(0.03, 0.2, diffuseColor.r - max(diffuseColor.g, diffuseColor.b));
  totalEmissiveRadiance += vec3(1.0, 0.03, 0.01) * red * max(vLamps.y * 3.2, vLamps.x * 0.55) * (vLocal.x > 0.0 ? 1.0 - vBroken.z : 1.0 - vBroken.w);
} else if (code == 4) totalEmissiveRadiance += vec3(1.0, 0.34, 0.02) * vLamps.z * 3.4;
else if (code == 5) totalEmissiveRadiance += vec3(1.0, 0.34, 0.02) * vLamps.w * 3.4;
else if (code == 6) totalEmissiveRadiance += vec3(1.0, 0.95, 0.85) * vMood.z * 2.2;
else if (code == 7) totalEmissiveRadiance += vec3(1.0, 0.03, 0.01) * vMood.x * step(0.5, fract(uTime * 2.6)) * 9.0;
else if (code == 8) totalEmissiveRadiance += vec3(0.02, 0.12, 1.0) * vMood.x * step(0.5, fract(uTime * 2.6 + 0.5)) * 11.0;
else if (code == 13) totalEmissiveRadiance += vec3(0.9, 0.12, 0.03) * vWear.w * 0.8;`

const AO = /* glsl */ `
float bakedAo = vTint.a;
reflectedLight.indirectDiffuse *= bakedAo;
reflectedLight.indirectSpecular *= clamp(bakedAo * 1.35 - 0.1, 0.05, 1.0);
reflectedLight.directSpecular *= smoothstep(0.05, 0.4, bakedAo);`

type Shader = THREE.WebGLProgramParametersWithUniforms

/** Solid, glass, and shadow materials shared by the whole fleet. */
export function fleetMaterials(lib: Library, state: THREE.DataTexture) {
  const uniforms = {
    uColor: { value: lib.color },
    uSurface: { value: lib.surface },
    uGlyphs: { value: lib.glyphs },
    uState: { value: state }
  }
  const make = (glass: boolean) => {
    const m = new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      transparent: glass,
      depthWrite: !glass,
      roughness: 1,
      metalness: 1
    })
    patch(m, glass ? 'fleet-glass' : 'fleet-solid', {
      open: 'vehicle',
      uniforms,
      vertexHead: VERTEX_HEAD,
      fragmentHead: FRAGMENT_HEAD,
      // Wipers and rain keep glass cleaner than the body around it.
      map: glass
        ? `if (vGone > 0.5) discard;\n${MAP.replace('float dust = vPaint.a', 'float dust = 0.3 * vPaint.a')}`
        : MAP,
      normal: NORMAL,
      emissive: EMISSIVE
    })
    const inner = m.onBeforeCompile
    m.onBeforeCompile = (s: Shader, r) => {
      inner.call(m, s, r)
      s.vertexShader = s.vertexShader
        .replace(
          '#include <batching_vertex>',
          `#include <batching_vertex>
          ${ROW}
          vGone = 0.0;
          if (part == 0 || float(part) < state(4).x) {
            // Windows by side: 1 front, 2 rear, 4 and 8 front left and right, 16 and 32 rear left and right.
            vec4 w = state(12);
            int mask = int(w.x + 0.5);
            if (mask > 0 && position.y > w.z) {
              vec3 n = normal;
              int pane = abs(n.x) > abs(n.z) * 1.3 && abs(n.x) > n.y * 0.7 ? (position.x > 0.0 ? 4 : 8) * (position.z > w.y ? 1 : 4) : position.z > w.y ? 1 : 2;
              vGone = (mask & pane) != 0 ? 1.0 : 0.0;
            }
          }
          vPaint = state(0); vLamps = state(1); vMood = state(2); vPlate = state(3); vWear = state(4); vBroken = state(5); vStyle = state(13);`
        )
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\nif (part > 0) objectNormal = partTurn(objectNormal, part);'
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          if (part > 0) transformed = partMove(transformed, part);
          if (vWear.y > 0.5 && part != int(vWear.y + 0.5)) transformed = vec3(0.0);
          vLocal.w = dent(transformed, part);
          vLocal.xyz = transformed; vTint = tint; vSurf = vec4(surf.xy / 255.0, surf.z, float(part) >= vWear.x ? 1.0 : 0.0); vUv2 = uv;`
        )
        .replace(
          '#include <project_vertex>',
          'vWorld = (modelMatrix * batchingMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>'
        )
      s.fragmentShader = s.fragmentShader
        .replace('#include <roughnessmap_fragment>', ROUGH)
        .replace('#include <metalnessmap_fragment>', METAL)
        .replace('#include <aomap_fragment>', AO)
      if (glass)
        s.fragmentShader = s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `float glare = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
          diffuseColor.a = clamp(mix(0.34, 0.95, pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0)) + dust * 0.4 + glare * 0.12 + soot, 0.0, 1.0);
          #include <opaque_fragment>`
        )
    }
    return m
  }
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  depth.onBeforeCompile = (s: Shader) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${STATE}`)
      .replace('#include <batching_vertex>', `#include <batching_vertex>\n${ROW}`)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nif (part > 0) transformed = partMove(transformed, part);\nfloat only = state(4).y; if (only > 0.5 && part != int(only + 0.5)) transformed = vec3(0.0);'
      )
  }
  depth.customProgramCacheKey = () => 'fleet-depth'
  return { solid: make(false), glass: make(true), depth }
}
