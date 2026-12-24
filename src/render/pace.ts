import type * as THREE from 'three'

/**
 * Holds the frame rate by drawing a little smaller when the graphics card runs long, and larger again when it has room.
 * It times the card directly where the browser allows, and falls back to the gap between frames.
 */
export class Pace {
  /** Milliseconds of graphics card time a frame may take. A 60 fps frame is 16.7 ms, and the rest is room for hiccups. */
  budget = 13.2
  /** Share of the full drawing size to use, from least to 1. */
  fraction = 1
  /** Smallest share allowed. Below it the picture turns visibly soft. */
  least = 0.62
  /** Smoothed graphics card time per frame in ms, or 0 when the browser can't measure it. */
  gpuMs = 0
  /** Set to keep the size fixed, for benchmarks and photographs. */
  fixed = false
  private readonly gl: WebGL2RenderingContext
  private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  private readonly waiting: WebGLQuery[] = []
  private readonly spare: WebGLQuery[] = []
  private open = false
  private wait = 0
  private slow = 0
  private smooth = 0
  private frameMs = 16.7

  constructor(renderer: THREE.WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2')
  }

  /** Call before the first draw of a frame. */
  begin() {
    const { gl, ext } = this
    if (!ext || this.fixed || this.waiting.length > 6) return
    const q = this.spare.pop() ?? gl.createQuery()
    if (!q) return
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
    this.waiting.push(q)
    this.open = true
  }

  /** Call after the last draw. dt is the time since the previous frame in seconds. Returns true when the size changed. */
  end(dt: number) {
    const { gl, ext } = this
    if (this.open && ext) {
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      this.open = false
    }
    if (this.fixed) return false
    let fresh = false
    // Results arrive a frame or two late. The newest one is the last in the queue, which is still running.
    while (ext && this.waiting.length > 1) {
      const q = this.waiting[0]
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break
      this.waiting.shift()
      this.spare.push(q)
      // Timing is void when the card was interrupted, for example by another window.
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) continue
      const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6
      this.gpuMs = this.gpuMs ? this.gpuMs + (Math.min(ms, 40) - this.gpuMs) * 0.12 : ms
      fresh = true
    }
    if (dt > 0) this.frameMs += (Math.min(dt * 1000, 50) - this.frameMs) * 0.08
    if (this.wait-- > 0) return false
    const was = this.fraction
    if (this.gpuMs) {
      if (!fresh) return false
      // The cost follows the pixel count only in part, so small steps settle without hunting.
      if (this.gpuMs > this.budget + 3) this.fraction -= 0.06
      else if (this.gpuMs > this.budget + 0.5) this.fraction -= 0.025
      else if (this.gpuMs < this.budget - 1.8) this.fraction += 0.015
    } else {
      // Without a timer, a held 60 looks the same at any load, so creep up slowly and back off when frames stretch.
      this.slow = this.frameMs > 18.4 ? this.slow + 1 : 0
      this.smooth = this.frameMs < 17.2 ? this.smooth + 1 : 0
      if (this.slow > 20) this.fraction -= 0.07
      else if (this.smooth > 480) this.fraction += 0.03
      else return false
      this.slow = this.smooth = 0
    }
    this.fraction = Math.min(1, Math.max(this.least, this.fraction))
    if (this.fraction === was) return false
    this.wait = 8
    return true
  }

  /** Back to full size, after the quality setting or the window changes. */
  reset() {
    this.fraction = 1
    this.gpuMs = 0
    this.wait = 30
  }
}
