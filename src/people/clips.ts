import { bytes } from '../file'
import { NB, UPPER } from './skeleton'

export interface Clip {
  /** First frame in the shared buffers. */
  at: number
  /** Frame count. Looping clips repeat their first frame at the end. */
  n: number
  fps: number
  loop: boolean
  /** Ground covered by one cycle, for walks and runs. */
  stride?: number
}

interface Packed {
  arrays: Record<string, [type: string, at: number, length: number]>
}

const VIEWS = {
  f32: Float32Array,
  i16: Int16Array,
  u16: Uint16Array,
  u8: Uint8Array,
  i8: Int8Array
}
type View = Float32Array | Int16Array | Uint16Array | Uint8Array | Int8Array

/** Reads the container written by tools/bake_people_lib.mjs. */
export function unpack<T>(buf: ArrayBuffer): { meta: T; array: (name: string) => View } {
  const n = new Uint32Array(buf, 0, 1)[0]
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as T & Packed
  return {
    meta,
    array: name => {
      const [type, at, length] = meta.arrays[name]
      return new VIEWS[type as keyof typeof VIEWS](buf, 4 + n + at, length)
    }
  }
}

/** All animation clips, stored as 16-bit parent-relative rotations and hip positions. */
export class Clips {
  private constructor(
    readonly list: Record<string, Clip>,
    private readonly rot: Int16Array,
    private readonly hips: Int16Array,
    /** Bind poses: m and f for adults, b and g for children. */
    readonly binds: Record<Sex, Float32Array>
  ) {}

  static async load(url: string) {
    const r = await fetch(url)
    if (!r.ok)
      throw new Error(`Loading ${url} failed with status ${r.status}, so people cannot appear.`)
    return Clips.parse(await bytes(r))
  }

  static parse(buf: ArrayBuffer) {
    const { meta, array } = unpack<{ clips: Record<string, Clip> }>(buf)
    const bind = (k: string) => array(`bind_${k}`) as Float32Array
    return new Clips(meta.clips, array('rot') as Int16Array, array('hips') as Int16Array, {
      m: bind('m'),
      f: bind('f'),
      b: bind('b'),
      g: bind('g')
    })
  }

  /**
   * Blends a clip at a time in frames into a pose. weight 1 replaces the pose.
   * upper limits it to the upper body. hipScale fits the hip height to other leg lengths.
   */
  sample(
    c: Clip,
    frame: number,
    local: Float32Array,
    hips: Float32Array,
    weight: number,
    upper: boolean,
    hipScale: number
  ) {
    const i = Math.min(Math.floor(frame), c.n - 1)
    const j = i + 1 < c.n ? i + 1 : i
    const t = frame - i
    const { rot } = this
    const a = (c.at + i) * NB * 4
    const b = (c.at + j) * NB * 4
    const u = ((1 - t) * weight) / 32767
    const v = (t * weight) / 32767
    const keep = 1 - weight
    for (let k = 0; k < NB; k++) {
      if (upper && !UPPER[k]) continue
      const o = k * 4
      let x = rot[a + o] * u + rot[b + o] * v
      let y = rot[a + o + 1] * u + rot[b + o + 1] * v
      let z = rot[a + o + 2] * u + rot[b + o + 2] * v
      let w = rot[a + o + 3] * u + rot[b + o + 3] * v
      // Below 0 the pose is pushed past the clip, for wider steps.
      if (keep !== 0) {
        const s =
          x * local[o] + y * local[o + 1] + z * local[o + 2] + w * local[o + 3] < 0 ? -keep : keep
        x += local[o] * s
        y += local[o + 1] * s
        z += local[o + 2] * s
        w += local[o + 3] * s
      }
      const n = 1 / Math.sqrt(x * x + y * y + z * z + w * w)
      local[o] = x * n
      local[o + 1] = y * n
      local[o + 2] = z * n
      local[o + 3] = w * n
    }
    if (upper) return
    const h = this.hips
    const p = (c.at + i) * 3
    const q = (c.at + j) * 3
    for (let k = 0; k < 3; k++)
      hips[k] = hips[k] * keep + (((h[p + k] * (1 - t) + h[q + k] * t) * weight) / 10000) * hipScale
  }
}

export type Sex = 'm' | 'f' | 'b' | 'g'
