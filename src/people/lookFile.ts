import { unpack } from './clips'
import { type Arrays, growStrands, type Ribbons, refine } from './strands'

/** Everything one look needs to become meshes, ready to send between threads. */
export interface LookData {
  height: number
  /** Middle and radius of the left and right eyeball in the bind pose. */
  eyes: number[][]
  body: Arrays
  /** Indices of each detail level, closest first. */
  lods: Uint16Array[]
  /** The closest level with rounded heads and hands. */
  smooth: Arrays & { index: Uint16Array }
  hair: Ribbons | null
}

/** Unpacks one model file, rounds its close-up version, and grows its hair. It takes tens of ms, so workers run it. */
export function readLook(file: ArrayBuffer): LookData {
  const { meta, array } = unpack<{
    lods: number[]
    /** Index counts of loose hair cards and of the solid shapes that stand in for soft hair from afar. */
    soft: number
    core: number
    height: number
    eyes: number[][]
    tones?: [string, string][]
  }>(file)
  // Copies own their memory, so they can move to the main thread.
  const body: Arrays = {
    pos: (array('pos') as Int16Array).slice(),
    nrm: (array('nrm') as Int8Array).slice(),
    uv: (array('uv') as Uint16Array).slice(),
    si: (array('si') as Uint8Array).slice(),
    sw: (array('sw') as Uint8Array).slice()
  }
  const index = array('index') as Uint16Array
  const lods: Uint16Array[] = []
  let at = 0
  meta.lods.forEach((n, i) => {
    // The nearest level also draws the loose hair cards that follow it.
    lods.unshift(index.slice(at, at + n + (i === 2 ? meta.soft + meta.core : 0)))
    at += n
  })
  const hair =
    meta.tones || meta.soft
      ? growStrands(
          meta.tones
            ? {
                card: array('hair_card') as Uint8Array,
                at: array('hair_at') as Int16Array,
                dir: array('hair_dir') as Int8Array,
                bone: array('hair_bone') as Uint8Array,
                tones: meta.tones
              }
            : null,
          { ...body, index: index.subarray(at, at + meta.soft) }
        )
      : null
  return {
    height: meta.height,
    eyes: meta.eyes,
    body,
    lods,
    smooth: refine(body, index.subarray(at - meta.lods[2], at), meta.eyes[0][1] - 0.36),
    hair
  }
}
