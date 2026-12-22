import type { MeshData } from '../mesh'
import type { Collision, Tiler } from '../tile'
import { Kit } from './kit'
import { arsiVilas, jagMandir, lakePalace, mohanMandir } from './lake'
import { cityPalace, palaceHotels } from './palace'
import { cityGates, clockTower, gangaur, ghats, jagdish } from './town'

export interface LandmarkData {
  name: string
  x: number
  z: number
  /** Distance in metres at which the model disappears. */
  range: number
  mesh: MeshData
  solid: Collision
  /** Cheaper mesh with the same origin. Show it instead of mesh beyond near metres. */
  lod?: MeshData
  near?: number
  /** Trees that belong to the site: kind, x, y, z, scale, turn, as in TileData.trees. */
  trees?: Float32Array
}

interface Site {
  name: string
  x: number
  z: number
  range: number
  /** Distance at which the coarse mesh takes over. */
  near: number
  build: (k: Kit, t: Tiler) => void
}

const GATES: [string, number, number][] = [
  ['Hathi Pol', 415, -1144],
  ['Delhi Gate', 1168, -995],
  ['Suraj Pol', 1273, -341],
  ['Udaipol', 1600, 33],
  ['Kishan Pol', 829.5, 1002],
  ['Chand Pol', -166, -681],
  ['Daiji Bridge Pol', -187, -532]
]

const SITES: Site[] = [
  {
    name: 'City Palace',
    x: 0,
    z: -40,
    range: 9000,
    near: 420,
    build: (k, t) => cityPalace(k, t.w)
  },
  {
    name: 'Fateh Prakash and Shiv Niwas',
    x: 10,
    z: 200,
    range: 9000,
    near: 320,
    build: (k, t) => palaceHotels(k, t.w)
  },
  {
    name: 'Lake Palace',
    x: -357,
    z: 125,
    range: 6000,
    near: 320,
    build: (k, t) => lakePalace(k, t.w)
  },
  {
    name: 'Jag Mandir',
    x: -540,
    z: 976,
    range: 6000,
    near: 320,
    build: (k, t) => jagMandir(k, t.w)
  },
  {
    name: 'Mohan Mandir',
    x: -225,
    z: -300,
    range: 2500,
    near: 200,
    build: (k, t) => mohanMandir(k, t.w)
  },
  {
    name: 'Arsi Vilas',
    x: -837,
    z: 192,
    range: 2500,
    near: 200,
    build: (k, t) => arsiVilas(k, t.w)
  },
  { name: 'Gangaur Ghat', x: -140, z: -380, range: 3000, near: 220, build: gangaur },
  { name: 'Lake Ghats', x: -270, z: -320, range: 3000, near: 330, build: ghats },
  { name: 'Jagdish Temple', x: 20, z: -357, range: 4000, near: 200, build: jagdish },
  ...GATES.map(
    ([name, x, z]): Site => ({
      name,
      x,
      z,
      range: 1800,
      near: 160,
      build: (k, t) => cityGates(k, t, name)
    })
  ),
  {
    name: 'Clock Tower',
    x: 205,
    z: -599,
    range: 1800,
    near: 150,
    build: k => clockTower(k, 205, -599, 0.6)
  }
]

/** Builds every hand-shaped landmark once, at startup. */
export function buildLandmarks(t: Tiler): LandmarkData[] {
  const g = (x: number, z: number) => t.ground.at(x, z)
  return SITES.map(({ name, x, z, range, near, build }) => {
    const coarse = new Kit(x, z, g, 1)
    build(coarse, t)
    const full = new Kit(x, z, g, 0, coarse.blocks)
    build(full, t)
    return {
      name,
      x,
      z,
      range,
      near,
      mesh: full.m.build(),
      solid: full.s.build(),
      lod: coarse.m.build(),
      trees: new Float32Array(full.trees)
    }
  })
}
