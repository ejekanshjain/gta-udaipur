import { L } from './layers'
import { hex, type Rgb } from './mesh'

/** What a street photo shows of one mapped house. Unset fields keep the generated look. */
export interface Look {
  wall?: Rgb
  /** Paint of the ground floor, when it differs from the wall. */
  base?: Rgb
  /** Paint of ledges and balcony slabs. */
  trim?: Rgb
  floors?: number
  /** A key of OLD_STYLE: how the upper floors of the uncopied walls meet the street. */
  style?: 'windows' | 'gallery' | 'jharokha' | 'jetty' | 'arcade'
  /** Texture layer of the upper floors, also used from far away. */
  windows?: number
  /** Colour of balcony rails. */
  iron?: Rgb
  /** What stands on the roof, as words of ROOF separated by spaces. */
  roof?: string
  /** Street fronts in the notation of parseSide, keyed by the outline corner where the wall starts. */
  sides?: Record<number, string>
}

/** One opening of a ground floor. */
export interface Bay {
  /** s shutter, o open shop, g glass showroom, d old door, m plain door, a arcade, w blank wall, n window, e painted elephant, h painted horse. */
  kind: string
  /** A key of GOODS: what an open shop sells. */
  goods: string
  /** t tin sheet, c cloth awning, p tarpaulin, or empty. */
  shade: string
  /** Width relative to the other bays. */
  w: number
  c?: Rgb
  board: boolean
}

/** One upper floor of a part. */
export interface Row {
  /** Texture layer of its windows. */
  layer: number
  /** Windows across the part, or 0 for one to every 2.9 m. */
  n: number
  /** rail, jali, solid, or empty. */
  balcony: string
  /** Colour of the balcony rail. */
  bc?: Rgb
  /** Paint of this floor, when it differs from the house. */
  c?: Rgb
  board: boolean
  eave: boolean
}

/** One house front, or one of several narrow houses that share a mapped outline. */
export interface Part {
  w: number
  paint?: Rgb
  bays: Bay[]
  rows: Row[]
}

/** Window names of the notation, and the texture layer each one draws. */
export const WINDOWS: Record<string, number> = {
  sash: L.HV_WIN,
  shut: L.HV_WIN_SHUT,
  teal: L.HV_SHUT_TEAL,
  blue: L.HV_SHUT_BLUE,
  brown: L.HV_SHUT_BROWN,
  maroon: L.HV_SHUT_MAROON,
  pair: L.HV_PAIR,
  triple: L.HV_TRIPLE,
  arches: L.HV_ARCH3,
  jali: L.HV_JALI,
  arcade: L.HV_ARCADE,
  veranda: L.LK_ARCADE,
  bay: L.LK_BAY,
  white: L.LK_BAY_B,
  lake: L.LK_WIN,
  timber: L.HV_TIMBER,
  doors: L.HV_DOORS,
  blank: L.HV_BLANK,
  worn: L.OLD_SIDE,
  grille: L.MD_WIN,
  green: L.MD_WIN_B,
  slide: L.MD_SLIDE,
  balc: L.MD_BALC,
  plain: L.MD_BLANK,
  glass: L.OF_GLASS,
  strip: L.OF_STRIP
}

const BAY = /^([a-z])(?:\.([a-z]+))?(?:\^([a-z]))?(?:\*([\d.]+))?(#[0-9a-f]{6})?(-?)$/
const ROW = /^([a-z]+)(\d*)(?:\+([a-z]+)(#[0-9a-f]{6})?)?(?:~(#[0-9a-f]{6}))?(!?)(\^?)$/
const parsed = new Map<string, Part[]>()

/**
 * Reads one street front as you see it from the street, left to right. Parts are separated by `;`.
 * A part is `width #paint: bays / floor / floor`, where the width and paint are optional.
 * A bay is a kind letter with optional `.goods`, `^shade`, `*width`, `#colour`, and `-` for no board.
 * A floor is a window name with optional count, `+balcony#colour`, `~#paint`, `!` for a board, and `^` for an eave.
 * Example: `2 #e9e0c0: s o.cloth^c d / shut2+rail#2c2e30 / arcade2; 1: g.jewel / sash1`.
 */
export function parseSide(text: string): Part[] {
  const known = parsed.get(text)
  if (known) return known
  // The street reads left to right, and a wall runs right to left from its first corner.
  const parts = text.split(';').map(src => {
    const cut = src.indexOf(':')
    const head = src.slice(0, cut).trim().split(/\s+/)
    const [ground, ...floors] = src.slice(cut + 1).split('/')
    const paint = head.find(h => h.startsWith('#'))
    const bays = ground
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .reverse()
      .map((t): Bay => {
        const m = BAY.exec(t)
        if (!m) throw new Error(`The house front "${text}" has an unreadable bay "${t}".`)
        return {
          kind: m[1],
          goods: m[2] ?? '',
          shade: m[3] ?? '',
          w: Number(m[4] ?? 1),
          c: m[5] ? hex(m[5]) : undefined,
          board: !m[6]
        }
      })
    const rows = floors.map((t): Row => {
      const m = ROW.exec(t.trim())
      const layer = m ? WINDOWS[m[1]] : undefined
      if (!m || layer === undefined)
        throw new Error(`The house front "${text}" has an unreadable floor "${t.trim()}".`)
      return {
        layer,
        n: Number(m[2] || 0),
        balcony: m[3] ?? '',
        bc: m[4] ? hex(m[4]) : undefined,
        c: m[5] ? hex(m[5]) : undefined,
        board: !!m[6],
        eave: !!m[7]
      }
    })
    return {
      w: Number(head.find(h => !h.startsWith('#') && h) ?? 1),
      paint: paint ? hex(paint) : undefined,
      bays,
      rows
    }
  })
  parts.reverse()
  parsed.set(text, parts)
  return parts
}

/**
 * A house in one line: wall and trim paint, floors, roof things, and its street fronts by corner.
 * An empty roof keeps the generated one.
 */
export const house = (
  wall: string,
  trim: string,
  floors: number,
  roof: string,
  sides: Record<number, string>
): Look => ({
  wall: hex(wall),
  trim: hex(trim),
  floors,
  roof: roof || undefined,
  sides,
  windows: Object.values(sides).flatMap(s => parseSide(s)[0].rows)[0]?.layer
})
