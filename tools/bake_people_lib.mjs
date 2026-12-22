/** Helpers shared by the people bake scripts: the canonical skeleton and a small binary container. */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

export const ROOT = path.resolve(import.meta.dirname, '..')
export const SRC = path.join(ROOT, 'assets-src/people')
export const OUT = path.join(ROOT, 'public/people')

export { BONE, BONES, FACE, FACE_AT, NB, PANELS, PARENT, SLOTS } from '../src/people/skeleton.ts'

const TYPES = {
  f32: Float32Array,
  i16: Int16Array,
  u16: Uint16Array,
  u32: Uint32Array,
  u8: Uint8Array,
  i8: Int8Array
}

/** Packs { meta, arrays } as a JSON header followed by 4-byte aligned arrays. */
export function pack(meta, arrays) {
  const parts = []
  let at = 0
  const dir = {}
  for (const [k, a] of Object.entries(arrays)) {
    const type = Object.keys(TYPES).find(t => a instanceof TYPES[t])
    dir[k] = [type, at, a.length]
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength)
    const pad = (4 - (b.length % 4)) % 4
    parts.push(b, Buffer.alloc(pad))
    at += b.length + pad
  }
  let head = JSON.stringify({ ...meta, arrays: dir })
  head += ' '.repeat((4 - (Buffer.byteLength(head) % 4)) % 4)
  const n = Buffer.alloc(4)
  n.writeUInt32LE(Buffer.byteLength(head))
  return Buffer.concat([n, Buffer.from(head), ...parts])
}

export function unpack(buf) {
  const b = new Uint8Array(buf).buffer
  const n = new Uint32Array(b, 0, 1)[0]
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)))
  for (const [k, [t, at, len]] of Object.entries(meta.arrays))
    meta[k] = new TYPES[t](b, 4 + n + at, len)
  return meta
}

export const save = (file, meta, arrays) =>
  writeFileSync(file, gzipSync(pack(meta, arrays), { level: 9 }))
export const load = file => unpack(gunzipSync(readFileSync(file)))
