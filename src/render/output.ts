import * as THREE from 'three'

const TRI = new THREE.BufferGeometry()
TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
const VERT =
  'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }'

const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  })

/** Draws the scene at a chosen resolution, then applies bloom, tone mapping, colour grade, and edge smoothing. */
export class Output {
  private target: THREE.WebGLRenderTarget
  private readonly half: THREE.WebGLRenderTarget[] = []
  private readonly quad = new THREE.Mesh(TRI)
  private readonly scene = new THREE.Scene()
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly down: THREE.ShaderMaterial
  private readonly blur: THREE.ShaderMaterial
  private readonly final: THREE.ShaderMaterial
  bloom = true
  scale = 1
  private w = 1
  private h = 1

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private samples: number
  ) {
    this.target = this.make(1, 1)
    for (let i = 0; i < 3; i++)
      this.half.push(
        new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }),
        new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
      )
    this.down = pass(
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float cut;
      void main() {
        vec3 c = texture2D(t, vUv + px * vec2(-1.0, -1.0)).rgb + texture2D(t, vUv + px * vec2(1.0, -1.0)).rgb + texture2D(t, vUv + px * vec2(-1.0, 1.0)).rgb + texture2D(t, vUv + px).rgb;
        c = clamp(c * 0.25, vec3(0.0), vec3(12.0));
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * (cut > 0.0 ? smoothstep(cut, cut * 2.4, l) : 1.0), 1.0);
      }`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } }
    )
    this.blur = pass(
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      void main() {
        vec3 c = texture2D(t, vUv).rgb * 0.227;
        c += (texture2D(t, vUv + px * 1.385).rgb + texture2D(t, vUv - px * 1.385).rgb) * 0.316;
        c += (texture2D(t, vUv + px * 3.231).rgb + texture2D(t, vUv - px * 3.231).rgb) * 0.0703;
        gl_FragColor = vec4(c, 1.0);
      }`,
      { t: { value: null }, px: { value: new THREE.Vector2() } }
    )
    this.final = pass(
      `varying vec2 vUv;
      uniform sampler2D t, b0, b1, b2; uniform vec2 px; uniform float uBloom, uSmooth, uGrey, uRed, uExposure, uSeed;
      vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      vec3 tone(vec3 c) {
        c = aces(c * uExposure);
        return pow(c, vec3(1.0 / 2.2));
      }
      vec3 at(vec2 p) { vec3 c = texture2D(t, p).rgb; return (c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0) ? c : vec3(0.0); }
      float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
      void main() {
        vec3 c = tone(at(vUv));
        if (uSmooth > 0.5) {
          vec3 nw = tone(texture2D(t, vUv + vec2(-0.5, 0.5) * px).rgb), ne = tone(texture2D(t, vUv + vec2(0.5, 0.5) * px).rgb);
          vec3 sw = tone(texture2D(t, vUv + vec2(-0.5, -0.5) * px).rgb), se = tone(texture2D(t, vUv + vec2(0.5, -0.5) * px).rgb);
          float a = lum(nw), b = lum(ne), d = lum(sw), e = lum(se), m = lum(c);
          float lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
          if (hi - lo > max(0.04, hi * 0.12)) {
            vec2 dir = vec2(-((a + b) - (d + e)), (a + d) - (b + e));
            float k = 1.0 / (min(abs(dir.x), abs(dir.y)) + max((a + b + d + e) * 0.03, 0.008));
            dir = clamp(dir * k, -6.0, 6.0) * px;
            vec3 A = 0.5 * (tone(texture2D(t, vUv + dir * -0.1667).rgb) + tone(texture2D(t, vUv + dir * 0.1667).rgb));
            vec3 B = A * 0.5 + 0.25 * (tone(texture2D(t, vUv - dir * 0.5).rgb) + tone(texture2D(t, vUv + dir * 0.5).rgb));
            float q = lum(B);
            c = (q < lo || q > hi) ? A : B;
          }
        }
        if (uBloom > 0.5) {
          vec3 g = texture2D(b0, vUv).rgb * 0.45 + texture2D(b1, vUv).rgb * 0.35 + texture2D(b2, vUv).rgb * 0.3;
          c = 1.0 - (1.0 - c) * (1.0 - clamp(aces(g * 0.55), 0.0, 1.0));
        }
        // A warm lift in the highlights and a faint teal in the shadows.
        float l = lum(c);
        c = mix(vec3(l), c, 1.12);
        c += mix(vec3(-0.012, 0.004, 0.014), vec3(0.022, 0.008, -0.02), smoothstep(0.1, 0.8, l));
        c = (c - 0.5) * 1.05 + 0.5;
        vec2 q = vUv - 0.5;
        c *= 1.0 - dot(q, q) * 0.38;
        c = mix(c, vec3(lum(c)) * vec3(1.0, 0.94, 0.88), uGrey);
        c = mix(c, vec3(0.45, 0.0, 0.0), uRed * smoothstep(0.12, 0.5, dot(q, q) * 1.6));
        float n = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(c + (n - 0.5) / 160.0, 1.0);
      }`,
      {
        t: { value: null },
        b0: { value: this.half[0].texture },
        b1: { value: this.half[2].texture },
        b2: { value: this.half[4].texture },
        px: { value: new THREE.Vector2() },
        uBloom: { value: 1 },
        uSmooth: { value: 1 },
        uGrey: { value: 0 },
        uRed: { value: 0 },
        uExposure: { value: 0.82 },
        uSeed: { value: 0 }
      }
    )
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  private make(w: number, h: number) {
    const depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType)
    return new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: this.samples,
      depthTexture
    })
  }

  /** Fades the picture to grey, for the Wasted and Busted screens. */
  set grey(v: number) {
    this.final.uniforms.uGrey.value = v
  }

  /** Red edge glow when you're hurt. */
  set hurt(v: number) {
    this.final.uniforms.uRed.value = v
  }

  set exposure(v: number) {
    this.final.uniforms.uExposure.value = v
  }

  resize(width: number, height: number, samples = this.samples) {
    const w = Math.max(2, Math.round(width * this.scale))
    const h = Math.max(2, Math.round(height * this.scale))
    if (w === this.w && h === this.h && samples === this.samples) return
    this.w = w
    this.h = h
    this.samples = samples
    this.target.dispose()
    this.target.depthTexture?.dispose()
    this.target = this.make(w, h)
    for (let i = 0; i < 6; i++) {
      const d = 4 << (i >> 1)
      this.half[i].setSize(Math.max(2, w / d), Math.max(2, h / d))
    }
  }

  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.scene, this.cam)
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    const r = this.renderer
    r.setRenderTarget(this.target)
    r.clear()
    r.render(scene, camera)
    // render.info resets per call, so keep the scene's own figures.
    this.calls = r.info.render.calls
    this.triangles = r.info.render.triangles
    if (this.bloom) {
      let src: THREE.WebGLRenderTarget = this.target
      for (let i = 0; i < 3; i++) {
        const [a, b] = [this.half[i * 2], this.half[i * 2 + 1]]
        this.down.uniforms.t.value = src.texture
        this.down.uniforms.px.value.set(1 / src.width, 1 / src.height)
        this.down.uniforms.cut.value = i ? 0 : 1.15
        this.draw(this.down, a)
        for (const [from, to, x, y] of [
          [a, b, 1, 0],
          [b, a, 0, 1]
        ] as const) {
          this.blur.uniforms.t.value = from.texture
          this.blur.uniforms.px.value.set(x / a.width, y / a.height)
          this.draw(this.blur, to)
        }
        src = a
      }
    }
    const u = this.final.uniforms
    u.t.value = this.target.texture
    u.px.value.set(1 / this.w, 1 / this.h)
    u.uBloom.value = this.bloom ? 1 : 0
    u.uSeed.value = (u.uSeed.value + 1.7) % 100
    this.draw(this.final, null)
  }

  calls = 0
  triangles = 0
}
