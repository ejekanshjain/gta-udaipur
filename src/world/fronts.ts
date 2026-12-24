import { L } from './layers'
import { hex, type Rgb } from './mesh'

/** What a street photo shows of one mapped house. Unset fields keep the generated look. */
export interface Look {
  wall?: Rgb
  /** Paint of the ground floor, when it differs from the wall. */
  base?: Rgb
  floors?: number
  /** A key of OLD_STYLE: how the upper floors meet the street. */
  style?: 'windows' | 'gallery' | 'jharokha' | 'jetty' | 'arcade'
  /** Texture layer of the upper floors. */
  windows?: number
  /** Colour of balcony rails. */
  iron?: Rgb
}

/**
 * Houses copied from street photos, keyed by the first corner of the mapped outline, rounded to a metre.
 * Sources are listed per place in assets-src/PLACES.md.
 */
export const LOOKS: Record<string, Look> = {
  // Jagdish Chowk, clockwise from the temple steps.
  // The long cream house north of the steps, with arches along its upper floor.
  '46,-377': {
    wall: hex('#e6d9bd'),
    base: hex('#d9ccb0'),
    floors: 2,
    style: 'arcade',
    windows: L.HV_ARCADE
  },
  // The white houses up Jagdish Temple Road.
  '59,-391': { wall: hex('#efece2'), floors: 3, style: 'gallery', iron: hex('#d9dcd8') },
  '70,-386': { wall: hex('#f0ede4'), floors: 3, style: 'windows', windows: L.HV_WIN },
  // The tall ochre hotel with teal arched windows.
  '74,-364': { wall: hex('#c9954a'), floors: 5, style: 'windows', windows: L.HV_SHUT_TEAL },
  // The pale blue haveli beside it, and the ochre house behind.
  '87,-361': { wall: hex('#8fa8c4'), floors: 3, style: 'jharokha' },
  '92,-360': { wall: hex('#c79d55'), floors: 3, style: 'windows', windows: L.HV_WIN_SHUT },
  // Ochre houses with green shutters on the east side, one with a roof arcade.
  '78,-353': { wall: hex('#c4974f'), floors: 2, style: 'windows', windows: L.HV_WIN_SHUT },
  '84,-344': { wall: hex('#c4974f'), floors: 3, style: 'windows', windows: L.HV_WIN_SHUT },
  '85,-347': { wall: hex('#c79d55'), floors: 3, style: 'arcade', windows: L.HV_ARCADE },
  // Low shops under tin shades, then the pale green house with a black iron balcony.
  '70,-343': { wall: hex('#cdc4ae'), floors: 1, style: 'windows' },
  '69,-341': { wall: hex('#b9d1b0'), floors: 3, style: 'gallery', iron: hex('#2c2e30') }
}
