import type * as THREE from 'three'

export type VehicleKind =
  | 'bullet'
  | 'commuter'
  | 'scooter'
  | 'escooter'
  | 'oldScooter'
  | 'auto'
  | 'erickshaw'
  | 'old800'
  | 'alto'
  | 'nano'
  | 'hatch'
  | 'wagon'
  | 'omni'
  | 'venue'
  | 'sedan'
  | 'taxi'
  | 'ambassador'
  | 'bolero'
  | 'police'
  | 'thar'
  | 'jeep'
  | 'scorpio'
  | 'fortuner'
  | 'sports'
  | 'muscle'
  | 'tuner'
  | 'bus'
  | 'minibus'
  | 'truck'
  | 'tanker'
  | 'digger'
  | 'tractor'
  | 'tempo'
  | 'ambulance'
  | 'tourBoat'
  | 'speedBoat'
  | 'policeBoat'
  | 'plane'
  | 'heli'
  | 'airliner'

export type SeatPose = 'car' | 'bike' | 'auto' | 'passenger' | 'pillion' | 'boat'

export interface VehicleSpec {
  kind: VehicleKind
  name: string
  class: 'bike' | 'car' | 'heavy' | 'boat' | 'air'
  /** Seat 0 is the driver. pos is the cushion, and door is where people stand to get in. Both are in body space. */
  seats: { pos: THREE.Vector3; pose: SeatPose; door: THREE.Vector3 }[]
  /** Where the driver's hands go. */
  hands: { l: THREE.Vector3; r: THREE.Vector3 }
  size: THREE.Vector3
  mass: number
  /** Metres a second. */
  topSpeed: number
  camera: { distance: number; height: number }
}

export type Mode = 'rest' | 'rail' | 'driven'

export interface Input {
  /** -1 to 1. Negative brakes, then reverses. */
  throttle: number
  /** -1 is left, 1 is right. */
  steer: number
  handbrake: boolean
  /** Aircraft climb. */
  up: number
  pitch: number
  roll: number
  yaw: number
  boost: boolean
}
