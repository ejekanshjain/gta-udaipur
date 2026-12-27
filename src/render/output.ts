import * as THREE from 'three'

const TRI = new THREE.BufferGeometry()
TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
/** Every pass reads the part of its source that this frame drew, which is uUse of the whole texture. */
const VERT =
  'varying vec2 vUv; uniform vec2 uUse; void main() { vUv = (position.xy * 0.5 + 0.5) * uUse; gl_Position = vec4(position.xy, 0.0, 1.0); }'

/** Steps of the drawn size, in pixels. Every smaller copy of the picture then lands on whole pixels. */
const GRID = 16

/** Draws the scene at a chosen resolution, then applies contact shadows, bloom, tone mapping, edge smoothing, and the colour grade. */
export class Output {
  private target: THREE.WebGLRenderTarget
  /** The tone-mapped picture at drawing size, with brightness in alpha for edge smoothing. */
  private readonly flat = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  /** The same picture with its edges smoothed, ready to stretch to the window. */
  private readonly soft = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  private readonly half: THREE.WebGLRenderTarget[] = []
  private readonly quad = new THREE.Mesh(TRI)
  private readonly scene = new THREE.Scene()
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly down: THREE.ShaderMaterial
  private readonly blur: THREE.ShaderMaterial
  private readonly resolve: THREE.ShaderMaterial
  private readonly smooth: THREE.ShaderMaterial
  private readonly final: THREE.ShaderMaterial
  private readonly ao: THREE.ShaderMaterial
  private readonly aoBlur: THREE.ShaderMaterial
  private readonly aoA = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  private readonly aoB = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  /** Shared by every pass: the share of each texture in use, and the last texel centre inside it. */
  private readonly use = { value: new THREE.Vector2(1, 1) }
  private readonly edge = { value: new THREE.Vector2(1, 1) }
  occlusion = true
  bloom = true
  /** Runs before the last pass, which costs the same every frame. The pacer times it apart from the rest. */
  onLast: (() => void) | null = null
  /** Largest drawing size as a share of the window. */
  scale = 1
  /** Share of that size drawn this frame, 0.5 to 1. Changing it costs nothing. */
  fraction = 1
  /** Size of the textures. */
  private w = GRID
  private h = GRID
  /** Size drawn this frame. */
  private dw = GRID
  private dh = GRID
  calls = 0
  triangles = 0

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private samples: number
  ) {
    this.target = this.make(GRID, GRID)
    for (let i = 0; i < 6; i++)
      this.half.push(
        new THREE.WebGLRenderTarget(1, 1, {
          type: THREE.UnsignedInt101111Type,
          format: THREE.RGBFormat,
          depthBuffer: false
        })
      )
    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader,
        uniforms: { ...uniforms, uUse: this.use, uEdge: this.edge },
        depthTest: false,
        depthWrite: false,
        toneMapped: false
      })
    this.down = pass(
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 px, uEdge; uniform float cut, gain;
      void main() {
        vec3 c = texture2D(t, min(vUv + px * vec2(-1.0, -1.0), uEdge)).rgb + texture2D(t, min(vUv + px * vec2(1.0, -1.0), uEdge)).rgb + texture2D(t, min(vUv + px * vec2(-1.0, 1.0), uEdge)).rgb + texture2D(t, min(vUv + px, uEdge)).rgb;
        c = clamp(c * 0.25 * gain, vec3(0.0), vec3(12.0));
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * (cut > 0.0 ? smoothstep(cut, cut * 2.4, l) : 1.0), 1.0);
      }`,
      {
        t: { value: null },
        px: { value: new THREE.Vector2() },
        cut: { value: 0 },
        gain: { value: 1 }
      }
    )
    this.blur = pass(
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 px, uEdge;
      void main() {
        vec3 c = texture2D(t, vUv).rgb * 0.227;
        c += (texture2D(t, min(vUv + px * 1.385, uEdge)).rgb + texture2D(t, vUv - px * 1.385).rgb) * 0.316;
        c += (texture2D(t, min(vUv + px * 3.231, uEdge)).rgb + texture2D(t, vUv - px * 3.231).rgb) * 0.0703;
        gl_FragColor = vec4(c, 1.0);
      }`,
      { t: { value: null }, px: { value: new THREE.Vector2() } }
    )
    // Contact shadow: how much of the space above each point is blocked by nearby surfaces. Green keeps the depth for the blur.
    this.ao = pass(
      `varying vec2 vUv; uniform vec2 px, full, uUse, uEdge; uniform sampler2D d; uniform vec4 proj; uniform vec2 nf;
      float dist(vec2 uv) { float z = texture2D(d, min(uv, uEdge)).r; return nf.x * nf.y / (nf.x + z * (nf.y - nf.x)); }
      // Half-size pixels sit on the corner of four depth pixels. The nudge always picks the same one, which avoids bands.
      vec3 at(vec2 uv) { uv = (floor(uv * full + 0.25) + 0.5) / full; float z = dist(uv); return vec3((uv / uUse * 2.0 - 1.0) * proj.xy * z, z); }
      void main() {
        vec3 p = at(vUv);
        if (p.z > 150.0) { gl_FragColor = vec4(1.0); return; }
        vec3 l = at(vUv - vec2(px.x, 0.0)), r = at(vUv + vec2(px.x, 0.0)), b = at(vUv - vec2(0.0, px.y)), t = at(vUv + vec2(0.0, px.y));
        vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l;
        vec3 dy = abs(t.z - p.z) < abs(p.z - b.z) ? t - p : p - b;
        vec3 n = normalize(cross(dy, dx));
        if (n.z > 0.0) n = -n;
        float n0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float reach = clamp(1.5 / p.z / proj.y, px.y * 5.0, 0.22);
        float sum = 0.0;
        for (int i = 0; i < 8; i++) {
          float k = (float(i) + n0) / 8.0;
          float a = (float(i) * 2.399963) + n0 * 6.2831853;
          vec2 o = vec2(cos(a) * proj.y / proj.x, sin(a)) * reach * (0.06 + k * k * 0.94);
          vec3 v = at(vUv + o * uUse) - p;
          float len = length(v);
          sum += max(dot(v, n) / (len + 0.02) - 0.12, 0.0) / (1.0 + len * len * 0.55);
        }
        float ao = clamp(1.0 - sum * 0.24, 0.0, 1.0);
        gl_FragColor = vec4(mix(ao, 1.0, smoothstep(75.0, 150.0, p.z)), sqrt(p.z / 150.0), 0.0, 1.0);
      }`,
      {
        d: { value: null },
        px: { value: new THREE.Vector2() },
        proj: { value: new THREE.Vector4() },
        nf: { value: new THREE.Vector2() },
        full: { value: new THREE.Vector2() }
      }
    )
    this.aoBlur = pass(
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 px, uEdge;
      void main() {
        vec2 mid = texture2D(t, vUv).rg;
        float s = mid.r, w = 1.0;
        for (int i = 1; i <= 3; i++) {
          float fall = exp(-float(i * i) * 0.14);
          vec2 a = texture2D(t, min(vUv + px * float(i), uEdge)).rg, b = texture2D(t, vUv - px * float(i)).rg;
          // Depth is stored as a square root, so the same step in it is a wider gap far away.
          float ka = fall * exp(-abs(a.g - mid.g) * 90.0), kb = fall * exp(-abs(b.g - mid.g) * 90.0);
          s += a.r * ka + b.r * kb; w += ka + kb;
        }
        gl_FragColor = vec4(s / w, mid.g, 0.0, 1.0);
      }`,
      { t: { value: null }, px: { value: new THREE.Vector2() } }
    )
    // Tone maps once per drawn pixel. The later passes then work on an 8-bit picture.
    this.resolve = pass(
      `varying vec2 vUv;
      uniform sampler2D t, b0, b1, b2, ao; uniform float uAo, uBloom, uExposure, uWarm;
      vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      void main() {
        vec3 c = texture2D(t, vUv).rgb;
        // A broken pixel must not spread through the bloom.
        if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec3(0.0);
        // High sun looks white, not yellow. A low sun pulls the whole picture warm, as film balanced for noon does.
        vec3 balance = mix(vec3(1.0, 1.0, 1.02), vec3(1.05, 1.0, 0.92), uWarm);
        c = pow(aces(c * uExposure * balance), vec3(1.0 / 2.2));
        // Film loses colour before it loses detail, so sunlit white and cream stay apart instead of both turning yellow.
        float top = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(c, vec3(top), 0.5 * smoothstep(0.5, 1.0, top));
        // Shaded creases also pick up a little warmth from the surfaces around them.
        if (uAo > 0.5) c *= pow(vec3(mix(1.0, texture2D(ao, vUv).r, 0.95)), vec3(0.62, 0.7, 0.76));
        if (uBloom > 0.5) {
          vec3 g = texture2D(b0, vUv).rgb * 0.45 + texture2D(b1, vUv).rgb * 0.35 + texture2D(b2, vUv).rgb * 0.3;
          c = 1.0 - (1.0 - c) * (1.0 - clamp(aces(g * balance * 0.5), 0.0, 1.0));
        }
        gl_FragColor = vec4(c, dot(c, vec3(0.299, 0.587, 0.114)));
      }`,
      {
        t: { value: null },
        ao: { value: this.aoA.texture },
        uAo: { value: 1 },
        b0: { value: this.half[0].texture },
        b1: { value: this.half[2].texture },
        b2: { value: this.half[4].texture },
        uBloom: { value: 1 },
        uExposure: { value: 0.82 },
        uWarm: { value: 0 }
      }
    )
    // Edge smoothing and the colour grade at drawing size, so stair steps are gone before the picture is stretched, and
    // the grade is worked out for the pixels drawn instead of for every pixel of the window.
    this.smooth = pass(
      `varying vec2 vUv;
      uniform sampler2D t; uniform vec2 px, uEdge, uUse; uniform float uGrey, uRed;
      float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
      vec4 at(vec2 p) { return texture2D(t, min(p, uEdge)); }
      void main() {
        vec4 mid = at(vUv);
        vec3 c = mid.rgb;
        float a = at(vUv + vec2(-0.5, 0.5) * px).a, b = at(vUv + vec2(0.5, 0.5) * px).a;
        float d = at(vUv + vec2(-0.5, -0.5) * px).a, e = at(vUv + vec2(0.5, -0.5) * px).a, m = mid.a;
        float lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
        if (hi - lo > max(0.04, hi * 0.12)) {
          vec2 dir = vec2(-((a + b) - (d + e)), (a + d) - (b + e));
          float k = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((a + b + d + e) * 0.03, 0.008));
          dir = clamp(dir * k, -6.0, 6.0) * px;
          vec4 A = 0.5 * (at(vUv + dir * -0.1667) + at(vUv + dir * 0.1667));
          vec4 B = A * 0.5 + 0.25 * (at(vUv - dir * 0.5) + at(vUv + dir * 0.5));
          c = (B.a < lo || B.a > hi) ? A.rgb : B.rgb;
        }
        // A warm lift in the highlights and a faint teal in the shadows.
        float l = lum(c);
        c = mix(vec3(l), c, 1.06);
        c += mix(vec3(-0.006, 0.002, 0.01), vec3(0.012, 0.005, -0.01), smoothstep(0.1, 0.8, l));
        // Neem and banyan crowns are a dark, dusty green, never lime.
        float leaf = max(c.g - max(c.r, c.b), 0.0);
        c += vec3(-0.02, -0.26, 0.04) * leaf;
        c = (c - 0.5) * 1.05 + 0.5;
        vec2 q = vUv / uUse - 0.5;
        c *= 1.0 - dot(q, q) * 0.24;
        c = mix(c, vec3(lum(c)) * vec3(1.0, 0.94, 0.88), uGrey);
        c = mix(c, vec3(0.45, 0.0, 0.0), uRed * smoothstep(0.12, 0.5, dot(q, q) * 1.6));
        gl_FragColor = vec4(c, 1.0);
      }`,
      {
        t: { value: this.flat.texture },
        px: { value: new THREE.Vector2() },
        uGrey: { value: 0 },
        uRed: { value: 0 }
      }
    )
    // Stretches the picture to the window along smooth curves, and sharpens within the local range.
    this.final = pass(
      `varying vec2 vUv;
      uniform sampler2D t; uniform vec2 size, uEdge; uniform float uSharp, uSeed;
      vec3 at(vec2 p) { return texture2D(t, min(p / size, uEdge)).rgb; }
      void main() {
        // Catmull-Rom weights. The two middle taps of each axis merge into one filtered read.
        vec2 sp = vUv * size, p1 = floor(sp - 0.5) + 0.5, f = sp - p1;
        vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
        vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
        vec2 w12 = w1 + w2, p0 = p1 - 1.0, p3 = p1 + 2.0, p12 = p1 + w2 / w12;
        vec3 m = at(p12), n = at(vec2(p12.x, p0.y)), s = at(vec2(p12.x, p3.y)), w = at(vec2(p0.x, p12.y)), e = at(vec2(p3.x, p12.y));
        float km = w12.x * w12.y, kn = w12.x * w0.y, ks = w12.x * w3.y, kw = w0.x * w12.y, ke = w3.x * w12.y;
        vec3 c = (m * km + n * kn + s * ks + w * kw + e * ke) / (km + kn + ks + kw + ke);
        c += (c - 0.25 * (n + s + w + e)) * uSharp;
        // Staying inside what the neighbours hold keeps small lights from growing halos and sparkles.
        c = clamp(c, min(m, min(min(n, s), min(w, e))), max(m, max(max(n, s), max(w, e))));
        float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed, vec2(0.06711056, 0.00583715))));
        gl_FragColor = vec4(c + (g - 0.5) / 160.0, 1.0);
      }`,
      {
        t: { value: this.soft.texture },
        size: { value: new THREE.Vector2() },
        uSharp: { value: 0.2 },
        uSeed: { value: 0 }
      }
    )
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  private make(w: number, h: number) {
    const depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType)
    const t = new THREE.WebGLRenderTarget(w, h, {
      // Half the bytes of a 16-bit float target, which matters most on integrated graphics.
      type: THREE.UnsignedInt101111Type,
      format: THREE.RGBFormat,
      samples: this.samples,
      depthTexture
    })
    t.scissorTest = true
    return t
  }

  /** Fades the picture to grey, for the Wasted and Busted screens. */
  set grey(v: number) {
    this.smooth.uniforms.uGrey.value = v
  }

  /** Red edge glow when you're hurt. */
  set hurt(v: number) {
    this.smooth.uniforms.uRed.value = v
  }

  set exposure(v: number) {
    this.resolve.uniforms.uExposure.value = v
  }

  /** Leans the picture warm, 0 to 1, for the hours when the sun is low. */
  set warmth(v: number) {
    this.resolve.uniforms.uWarm.value = v
  }

  /** Sizes the textures for a window of width by height device pixels. */
  resize(width: number, height: number, samples = this.samples) {
    const w = GRID * Math.max(1, Math.round((width * this.scale) / GRID))
    const h = GRID * Math.max(1, Math.round((height * this.scale) / GRID))
    if (w === this.w && h === this.h && samples === this.samples) return
    this.w = w
    this.h = h
    this.samples = samples
    this.target.dispose()
    this.target.depthTexture?.dispose()
    this.target = this.make(w, h)
    this.flat.setSize(w, h)
    this.soft.setSize(w, h)
    this.aoA.setSize(w >> 1, h >> 1)
    this.aoB.setSize(w >> 1, h >> 1)
    for (let i = 0; i < 6; i++) {
      const d = 4 << (i >> 1)
      this.half[i].setSize(w / d, h / d)
    }
  }

  /** Draws one pass into the used corner of a texture, or over the whole window. */
  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, shrink = 1) {
    this.quad.material = m
    if (to) {
      to.viewport.set(0, 0, this.dw / shrink, this.dh / shrink)
      to.scissor.copy(to.viewport)
      to.scissorTest = true
    }
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.scene, this.cam)
  }

  /** Points a pass at a source that is shrink times smaller than the scene, so taps stop half a texel inside the used part. */
  private from(m: THREE.ShaderMaterial, t: THREE.Texture, shrink: number) {
    m.uniforms.t.value = t
    this.edge.value.set(
      (this.dw / shrink - 0.5) / (this.w / shrink),
      (this.dh / shrink - 0.5) / (this.h / shrink)
    )
  }

  /**
   * Builds the shaders of everything in the scene on the browser's own threads, for the target the scene is drawn to.
   * three.js makes another shader for each kind of target, so compiling for the window would build the wrong ones.
   */
  async compile(scene: THREE.Object3D, camera: THREE.Camera) {
    this.renderer.setRenderTarget(this.target)
    const ready = this.renderer.compileAsync(scene, camera)
    this.renderer.setRenderTarget(null)
    await ready
  }

  /** Draws the last pass again from the picture of the last frame, for the pacer to time. */
  last() {
    this.edge.value.set((this.dw - 0.5) / this.w, (this.dh - 0.5) / this.h)
    this.draw(this.final, null)
  }

  /** first holds what to draw as depth alone before the picture, or nothing. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, first: THREE.Scene | null = null) {
    const r = this.renderer
    const { w, h } = this
    const dw = GRID * Math.max(1, Math.round((w * this.fraction) / GRID))
    const dh = GRID * Math.max(1, Math.round((h * this.fraction) / GRID))
    this.dw = dw
    this.dh = dh
    this.use.value.set(dw / w, dh / h)
    this.target.viewport.set(0, 0, dw, dh)
    this.target.scissor.set(0, 0, dw, dh)
    r.setRenderTarget(this.target)
    r.clear()
    if (first) r.render(first, camera)
    r.autoClear = false
    r.render(scene, camera)
    r.autoClear = true
    // render.info resets per call, so keep the scene's own figures.
    this.calls = r.info.render.calls
    this.triangles = r.info.render.triangles
    if (this.occlusion) {
      const tan = Math.tan((camera.getEffectiveFOV() * Math.PI) / 360)
      const u = this.ao.uniforms
      u.d.value = this.target.depthTexture
      u.proj.value.set(tan * camera.aspect, tan, 0, 0)
      u.nf.value.set(camera.near, camera.far)
      u.px.value.set(1 / w, 1 / h)
      u.full.value.set(w, h)
      this.edge.value.set((dw - 0.5) / w, (dh - 0.5) / h)
      this.draw(this.ao, this.aoA, 2)
      this.from(this.aoBlur, this.aoA.texture, 2)
      this.aoBlur.uniforms.px.value.set(2 / w, 0)
      this.draw(this.aoBlur, this.aoB, 2)
      this.from(this.aoBlur, this.aoB.texture, 2)
      this.aoBlur.uniforms.px.value.set(0, 2 / h)
      this.draw(this.aoBlur, this.aoA, 2)
    }
    const v = this.resolve.uniforms
    if (this.bloom) {
      let src: THREE.Texture = this.target.texture
      let size = 1
      for (let i = 0; i < 3; i++) {
        const a = this.half[i * 2]
        const b = this.half[i * 2 + 1]
        const d = 4 << i
        this.from(this.down, src, size)
        this.down.uniforms.px.value.set(size / w, size / h)
        // Only what stays bright after exposure glows, by day and by night alike.
        this.down.uniforms.cut.value = i ? 0 : 0.85
        this.down.uniforms.gain.value = i ? 1 : v.uExposure.value
        this.draw(this.down, a, d)
        this.from(this.blur, a.texture, d)
        this.blur.uniforms.px.value.set(d / w, 0)
        this.draw(this.blur, b, d)
        this.from(this.blur, b.texture, d)
        this.blur.uniforms.px.value.set(0, d / h)
        this.draw(this.blur, a, d)
        src = a.texture
        size = d
      }
    }
    this.from(this.resolve, this.target.texture, 1)
    v.uAo.value = this.occlusion ? 1 : 0
    v.uBloom.value = this.bloom ? 1 : 0
    this.draw(this.resolve, this.flat)
    this.from(this.smooth, this.flat.texture, 1)
    this.smooth.uniforms.px.value.set(1 / w, 1 / h)
    this.draw(this.smooth, this.soft)
    const u = this.final.uniforms
    u.size.value.set(w, h)
    // A stretched picture takes a little more sharpening, but never enough to ring.
    u.uSharp.value = 0.1 + 0.3 * Math.max(0, 1 - this.scale * this.fraction)
    u.uSeed.value = (u.uSeed.value + 1.7) % 100
    this.onLast?.()
    this.draw(this.final, null)
  }
}
