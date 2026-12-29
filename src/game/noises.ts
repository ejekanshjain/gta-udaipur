import type { SoundId } from '../audio'
import type { Vehicle, VehicleKind } from '../vehicles'
import { COVER, ROAD } from '../world/data'
import type { Game } from './game'

const JEEPS: VehicleKind[] = [
  'bolero',
  'police',
  'thar',
  'jeep',
  'scorpio',
  'tempo',
  'ambulance',
  'omni'
]
const RICH: VehicleKind[] = ['fortuner', 'sports', 'muscle', 'tuner', 'sedan']
const DIESELS: VehicleKind[] = [
  ...['bolero', 'police', 'thar', 'jeep', 'scorpio', 'fortuner', 'tempo', 'ambulance'],
  ...['ambassador', 'bus', 'minibus', 'truck', 'tanker', 'digger', 'tractor']
] as VehicleKind[]

/** The sound of this vehicle's door, or null when it has none. */
export function doorSound(v: Vehicle, open: boolean): SoundId | null {
  if (!v.doors.size) return null
  const end = open ? 'Open' : 'Close'
  if (v.kind === 'bus' || v.kind === 'minibus') return `doorBus${end}`
  if (v.spec.class === 'heavy') return `doorTruck${end}`
  if (JEEPS.includes(v.kind)) return `doorJeep${end}`
  return RICH.includes(v.kind) ? `doorLuxury${end}` : `door${end}`
}

/** The sound of this vehicle's engine coming to life. */
export const startSound = (v: Vehicle): SoundId =>
  v.kind === 'auto'
    ? 'startAuto'
    : v.spec.class === 'bike' && v.kind !== 'escooter'
      ? 'kickStart'
      : DIESELS.includes(v.kind)
        ? 'startDiesel'
        : 'starter'

/** What feet sound like on the ground at a place: old paving, asphalt, grass, or dust. up is the height above it. */
export function stepSound(g: Game, x: number, z: number, up: number, fast: boolean): SoundId {
  const { world: w } = g
  if (w.shoreAt(x, z) < 1) return 'stepWater'
  const old = g.crowd.areaKind(x, z) === 'old'
  if (up > 1 || old) return fast ? 'stepRun' : 'step'
  const road = w.nearestRoad(x, z, 10, () => true)
  if (road && road.d < w.edgeWidth[road.edge] / 2 + 1.5)
    return w.edgeClass[road.edge] <= ROAD.service ? 'stepRoad' : fast ? 'stepRun' : 'step'
  const cover = w.coverAt(x, z)
  if (cover === COVER.park || cover === COVER.farm) return 'stepGrass'
  return cover === COVER.paved || cover === COVER.airfield ? 'stepRoad' : 'stepEarth'
}

/** The thud of a body on the ground at a place. */
export function fallSound(g: Game, x: number, z: number): SoundId {
  const on = stepSound(g, x, z, 0, false)
  return on === 'stepEarth' || on === 'stepGrass' ? 'bodyEarth' : 'bodyFall'
}
