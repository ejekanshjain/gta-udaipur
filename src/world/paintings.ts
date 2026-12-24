import { BUILDING, type Building, type World } from './data'
import { L } from './layers'
import { hash } from './rand'

/** The pictures that old houses paint beside their doors: an elephant, a horse and rider, and three court scenes. */
const MOTIFS = [L.HV_ELEPHANT, L.HV_HORSE, L.HV_MURAL, L.HV_MURAL_B, L.HV_MURAL_C]

/** Metres within which no two houses show the same picture. */
const APART = 60

/** Per world and tile: x, z, motif, and rank of every house that wants a picture. */
const wishes = new WeakMap<World, Map<number, number[]>>()

/** The picture a house would paint if it stood alone, as an index of MOTIFS, or -1 for a bare wall. */
function wish(b: Building) {
  if (b.type !== BUILDING.oldHouse && b.type !== BUILDING.haveli) return -1
  if (hash(b.seed, 67) >= (b.type === BUILDING.haveli || b.use ? 0.7 : 0.3)) return -1
  return Math.floor(hash(b.seed, 68) * MOTIFS.length)
}

/** Houses with a wish in one tile, as x, z, motif, rank. */
function listed(w: World, tx: number, tz: number) {
  let tiles = wishes.get(w)
  if (!tiles) {
    tiles = new Map()
    wishes.set(w, tiles)
  }
  const key = tz * 4096 + tx
  let list = tiles.get(key)
  if (!list) {
    list = []
    for (const b of w.buildings(tx, tz)) {
      const motif = wish(b)
      if (motif >= 0) list.push(b.pts[0][0], b.pts[0][1], motif, hash(b.seed, 69))
    }
    tiles.set(key, list)
  }
  return list
}

/**
 * The texture layer a house paints on both sides of its door, or 0 for none.
 * Of all houses within 60 m that want the same picture, only the one with the highest rank paints it,
 * so a street never shows one motif twice in a row.
 */
export function doorPicture(w: World, b: Building) {
  const motif = wish(b)
  if (motif < 0) return 0
  const [x, z] = b.pts[0]
  const rank = hash(b.seed, 69)
  const [tx0, tz0] = w.tileOf(x - APART, z - APART)
  const [tx1, tz1] = w.tileOf(x + APART, z + APART)
  for (let tz = tz0; tz <= tz1; tz++)
    for (let tx = tx0; tx <= tx1; tx++) {
      const l = listed(w, tx, tz)
      for (let i = 0; i < l.length; i += 4) {
        if (l[i + 2] !== motif || (l[i] === x && l[i + 1] === z)) continue
        if ((l[i] - x) ** 2 + (l[i + 1] - z) ** 2 > APART * APART) continue
        // Equal ranks fall back on position, so exactly one of the two paints.
        if (l[i + 3] > rank || (l[i + 3] === rank && l[i] > x)) return 0
      }
    }
  return MOTIFS[motif]
}
