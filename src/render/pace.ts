import type * as THREE from 'three'

/** Refresh rates that screens ship with. A measured rate within 3 percent of one snaps to it. */
const RATES = [50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 240]
/** Share of the time between two pictures that the game may use on the graphics card. The browser needs the rest. */
const SHARE = 0.78
/** Gaps between refreshes kept to measure the screen. */
const GAPS = 48
const PIXEL = new Uint8Array(4)

/** Picks the refresh rate behind a typical gap between two refreshes, in ms. */
export function rateOf(gap: number) {
  const hz = 1000 / gap
  for (const r of RATES) if (Math.abs(hz - r) < r * 0.03) return r
  return Math.min(240, Math.max(24, hz))
}

/**
 * Holds an even frame rate. It measures the screen's refresh rate and the graphics card's time for a frame. When the
 * card runs long it draws a little smaller, and larger again when it has room. A screen too fast for the card gets a
 * picture on every second or third refresh, so the rhythm stays even.
 *
 * Call beat() on every refresh, then begin(), split(), and end() around a drawn frame. steer() holds the rules.
 */
export class Pace {
  /** Refresh rate of the screen in Hz. */
  hertz = 60
  /** A picture is drawn on every nth refresh. */
  every = 1
  /** Share of the full drawing size to use, from least to 1. */
  fraction = 1
  /** Smallest share allowed. Below it the picture turns visibly soft. */
  least = 0.62
  /** Smoothed graphics card time per frame in ms at full clock speed, or 0 when the browser can't measure it. */
  gpuMs = 0
  /** Set to keep the size and the rhythm fixed, for benchmarks and photographs. */
  fixed = false
  private readonly gl: WebGL2RenderingContext
  private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  /** Timers still running, two a frame: everything before the last pass, then the last pass. */
  private readonly waiting: WebGLQuery[] = []
  private readonly spare: WebGLQuery[] = []
  /** Timers of the calibration draws. */
  private readonly trials: WebGLQuery[] = []
  private open = false
  private halves = 0
  private readonly gaps = new Float32Array(GAPS)
  private readonly sorted = new Float32Array(GAPS)
  private gapCount = 0
  private lastBeat = 0
  private lastDrawn = 0
  private beats = 0
  private slower = 0
  /** Smoothed time of the last pass, and the shortest it has been. Their ratio is the card's clock speed. */
  private tail = 0
  private tailBest = 0
  /** Share of recent frames that came late. */
  late = 0
  private wait = 0
  private over = 0
  private under = 0
  /** Frames before a faster rhythm may be tried again, and the seconds that wait grows to after each failure. */
  private hold = 0
  private patience = 4
  private calm = 0

  constructor(renderer: THREE.WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2')
  }

  /** Milliseconds between two refreshes of the screen. */
  get refresh() {
    return 1000 / this.hertz
  }

  /** Milliseconds of graphics card time a frame may take. */
  get budget() {
    return this.refresh * this.every * SHARE
  }

  /**
   * Call on every refresh with the browser's frame time in ms. Returns true when this refresh gets no new picture.
   */
  beat(now: number) {
    const gap = now - this.lastBeat
    this.lastBeat = now
    if (gap > 0 && gap < 250) {
      this.gaps[this.gapCount++ % GAPS] = gap
      if (this.gapCount % GAPS === 0) this.measure()
    }
    if (this.fixed || this.every === 1) this.beats = 0
    else if (++this.beats % this.every !== 0) return true
    const drawn = now - this.lastDrawn
    this.lastDrawn = now
    if (drawn < 250) {
      const due = this.refresh * this.every
      this.late += ((drawn > due * 1.4 ? 1 : 0) - this.late) * 0.06
    }
    return false
  }

  /**
   * Reads the screen's rate from the last gaps. Busy frames take two or three refreshes, so the shortest gaps count.
   * A slower reading must repeat before it is believed, because a card that never keeps up looks like a slow screen.
   */
  private measure() {
    this.sorted.set(this.gaps)
    this.sorted.sort()
    const hz = rateOf(this.sorted[GAPS >> 3])
    // No screen is this slow. Such a reading means that every frame ran long, as on a loading screen. Believing it
    // would allow frames so heavy that the screen's true rate never shows again.
    if (hz < 48) return
    if (hz >= this.hertz * 0.97) {
      this.slower = 0
      if (hz > this.hertz * 1.03) this.retime(hz)
    } else if (++this.slower >= 8) this.retime(hz)
  }

  private retime(hz: number) {
    this.hertz = hz
    this.slower = 0
    this.over = this.under = 0
  }

  /** Call before the first draw of a frame. */
  begin() {
    if (!this.ext || this.fixed || this.waiting.length > 12) return
    this.start()
    this.halves = 1
  }

  /** Call before the last pass, which costs the same every frame and so tells how fast the card's clock runs. */
  split() {
    const { gl, ext } = this
    if (!this.open || !ext || this.halves !== 1) return
    gl.endQuery(ext.TIME_ELAPSED_EXT)
    this.start()
    this.halves = 2
  }

  private start() {
    const { gl, ext } = this
    const q = this.spare.pop() ?? gl.createQuery()
    if (!q || !ext) return
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
    this.waiting.push(q)
    this.open = true
  }

  /**
   * Times the last pass at the card's full clock speed, with draw to run that pass. Waiting for the card makes it run
   * flat out for a moment. Call after end(), once the size of the window is settled. It holds the picture for about 20 ms.
   */
  calibrate(draw: () => void) {
    const { gl, ext } = this
    if (!ext || this.fixed) return
    for (let i = 0; i < 6; i++) {
      const q = gl.createQuery()
      if (!q) return
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
      draw()
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, PIXEL)
      this.trials.push(q)
    }
  }

  /** Call after the last draw. Returns true when the size changed. */
  end() {
    const { gl, ext } = this
    while (
      ext &&
      this.trials.length &&
      gl.getQueryParameter(this.trials[0], gl.QUERY_RESULT_AVAILABLE)
    ) {
      const q = this.trials.shift() as WebGLQuery
      const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6
      gl.deleteQuery(q)
      // The first trials still run at the slow clock, so the shortest one counts.
      if (ms > 0 && (!this.tailBest || ms < this.tailBest)) this.tailBest = ms
    }
    if (this.open && ext) {
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      this.open = false
      // A frame without its last pass can't be timed in two parts, so its single timer is thrown away below.
      if (this.halves === 1) this.waiting.push(this.waiting[this.waiting.length - 1])
    }
    if (this.fixed) return false
    let fresh = false
    // Results arrive a frame or two late, in pairs.
    while (ext && this.waiting.length >= 2) {
      const a = this.waiting[0]
      const b = this.waiting[1]
      if (!gl.getQueryParameter(b, gl.QUERY_RESULT_AVAILABLE)) break
      this.waiting.splice(0, 2)
      this.spare.push(a)
      if (a === b) continue
      this.spare.push(b)
      // Timing is void when the card was interrupted, for example by another window.
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) continue
      const head = gl.getQueryParameter(a, gl.QUERY_RESULT) / 1e6
      const tail = gl.getQueryParameter(b, gl.QUERY_RESULT) / 1e6
      if (tail <= 0) continue
      this.clock(Math.min(head, 60), Math.min(tail, 20))
      fresh = true
    }
    return this.steer(fresh)
  }

  /**
   * Takes the card's time for the frame before its last pass, and for the last pass. An idle card slows its clock
   * until the work fills most of a frame, so raw times say little. The last pass is the yardstick that undoes this.
   */
  clock(head: number, tail: number) {
    this.tail = this.tail ? this.tail + (tail - this.tail) * 0.2 : tail
    if (!this.tailBest || this.tail < this.tailBest) this.tailBest = this.tail
    const ms = ((head + tail) * this.tailBest) / this.tail
    // Rise fast and fall slowly, so a heavy street is answered within a few frames.
    this.gpuMs = this.gpuMs ? this.gpuMs + (ms - this.gpuMs) * (ms > this.gpuMs ? 0.3 : 0.1) : ms
  }

  /** Adjusts the size and the rhythm after a drawn frame. fresh says a new card time arrived. Returns true when the size changed. */
  steer(fresh: boolean) {
    if (this.fixed) return false
    const second = this.hertz / this.every
    if (this.hold > 0) this.hold--
    // A rhythm that has held for a while earns back a quick return to the faster one.
    if (++this.calm > second * 60) this.patience = 4
    if (this.wait-- > 0 || (this.gpuMs && !fresh)) return false
    const was = this.fraction
    const late = this.late > 0.3
    let step = 0
    if (this.gpuMs) {
      const d = this.gpuMs - this.budget
      if (d > 3) step = -0.07
      else if (d > 1.2) step = -0.04
      else if (d > 0.3) step = -0.02
      else if (d < -1.2 && this.late < 0.12) step = 0.015
      // Drawing costs follow the pixel count only in part.
      const atLeast = this.gpuMs * (this.least / this.fraction) ** 1.3
      const faster = this.refresh * (this.every - 1) * SHARE
      // A little optimism here costs a second of uneven frames at worst, and the wait before the next try doubles.
      this.under = this.every > 1 && atLeast < faster * 1.15 - 0.5 ? this.under + 1 : 0
      if (this.under > second * 3 && this.hold <= 0) {
        this.fraction = this.least
        this.pace(this.every - 1)
        return true
      }
    } else if (this.late < 0.02) {
      // Without a timer a held rate looks the same at any load, so creep up slowly.
      if (++this.under > second * 8) {
        this.under = 0
        if (this.fraction < 1) step = 0.03
        else if (this.every > 1 && this.hold <= 0) this.pace(this.every - 1)
      }
    } else this.under = 0
    // Frames that keep coming late count whatever the timer says: the processor or another program may be the cause.
    if (late) step = Math.min(step, -0.05)
    // Only frames that really come late slow the rhythm: many of them, or some while the timer also reads too long.
    // The timer alone may misjudge a card it has not seen at full speed.
    const heavy = this.gpuMs > this.budget + 0.5 && this.late > 0.06
    this.over = this.fraction <= this.least + 1e-3 && (late || heavy) ? this.over + 1 : 0
    if (this.over > second && this.every < 4) {
      // The smallest size is still too slow, so each picture stays up for one more refresh.
      this.hold = second * this.patience
      this.patience = Math.min(32, this.patience * 2)
      this.calm = 0
      this.late = 0
      this.pace(this.every + 1)
      return false
    }
    this.fraction = Math.min(1, Math.max(this.least, this.fraction + step))
    if (this.fraction === was) return false
    this.wait = this.fraction < was ? 4 : 10
    return true
  }

  /** Changes how many refreshes one picture stays up. */
  private pace(every: number) {
    this.every = Math.min(4, Math.max(1, every))
    this.over = this.under = 0
    this.wait = 20
  }

  /**
   * Starts over at the smallest size, after the quality setting or the window changes. Small frames show the screen's
   * true rate at once. A frame too heavy for it takes two refreshes every time, and would pass for a slower screen.
   */
  reset() {
    if (this.fixed) return
    this.fraction = this.least
    this.every = 1
    this.gpuMs = this.tail = this.tailBest = 0
    this.over = this.under = this.late = this.hold = 0
    this.patience = 4
    this.wait = 30
  }
}
