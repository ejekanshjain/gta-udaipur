import * as THREE from 'three'
import type { Attachment, Paint, WeaponId } from './data'
import { type FinishId, Kit, weaponMaterial } from './kit'

type P2 = [number, number]
type P3 = [number, number, number]

/** Where hands, flash, and brass go on a weapon, in its own space: z to the muzzle, y up, -x to the right. */
export interface Points {
  grip: 'pistol' | 'long' | 'stick' | 'blade' | 'shoulder' | 'throw' | 'hip'
  /** The left hand under a long gun. */
  fore: P3
  muzzle: P3
  /** Where empty cases leave. */
  port: P3
  /** Where the left hand meets the magazine, loading gate, or cylinder. */
  well: P3
  /** The bolt handle or slide, for the right hand. */
  bolt: P3
  /** Where an ammunition belt goes in. */
  feed?: P3
  /** Eye line over the sights. */
  sight: number
}

const NONE: Points = {
  grip: 'pistol',
  fore: [0, 0.02, 0.2],
  muzzle: [0, 0.05, 0.2],
  port: [-0.015, 0.06, 0.04],
  well: [0, -0.07, -0.02],
  bolt: [0, 0.06, -0.03],
  sight: 0.075
}

interface Options {
  fitted: readonly Attachment[]
  paint: Paint
}

/** Ridges across a slide or cap. */
function ridges(k: Kit, id: FinishId, from: number, to: number, y: number, h: number, w: number) {
  for (let z = from; z < to; z += 0.0045) k.block(id, [0, y, z], [w, h, 0.0022])
}

/** A trigger and the guard around it. */
function trigger(k: Kit, z: number, y: number, id: FinishId = 'blued', long = 0.045) {
  k.wire(
    id,
    0.0024,
    [
      [0, y, z - 0.004],
      [0, y - 0.022, z + 0.003],
      [0, y - 0.027, z + long * 0.5],
      [0, y - 0.02, z + long * 0.94],
      [0, y, z + long]
    ],
    18,
    6
  )
  k.wire(
    'steel',
    0.0022,
    [
      [0, y, z + long * 0.42],
      [0, y - 0.01, z + long * 0.4],
      [0, y - 0.019, z + long * 0.52]
    ],
    8,
    6
  )
}

/** A wooden shoulder stock from the wrist back, in side view. */
function stock(k: Kit, id: FinishId, back: number, drop: number, grip = 0) {
  const t = back - 0.07
  k.curve(
    id,
    0.038,
    [
      [0.075, 0.046],
      [0.02, 0.043],
      [-0.03, 0.032 - drop * 0.12],
      [-0.09, 0.03 - drop * 0.35],
      [-t, 0.04 - drop * 0.7],
      [-back, 0.038 - drop * 0.75],
      [-back - 0.002, -0.02 - drop],
      [-back + 0.004, -0.085 - drop],
      [-back + 0.05, -0.078 - drop],
      [-0.12, -0.028 - drop * 0.4 - grip * 0.2],
      [-0.055, -0.018 - grip * 0.8],
      [-0.025, -0.012 - grip],
      [0.01, 0.002],
      [0.075, 0.014]
    ],
    0.015,
    0,
    64
  )
  k.side('leather', 0.036, [
    [-back - 0.012, 0.034 - drop * 0.75],
    [-back, 0.036 - drop * 0.75],
    [-back + 0.003, -0.084 - drop],
    [-back - 0.009, -0.082 - drop]
  ])
}

const BUILD: Record<Exclude<WeaponId, 'fists'>, (k: Kit, o: Options) => Partial<Points>> = {
  lathi(k) {
    const pts: P2[] = [[-0.2, 0]]
    for (let i = 0; i <= 60; i++) {
      const t = i / 60
      const z = -0.2 + t * 1.3
      const node = Math.abs(((t * 7.3 + 0.2) % 1) - 0.5)
      pts.push([z, 0.0165 - t * 0.0035 + (node < 0.035 ? 0.0022 : 0)])
    }
    pts.push([1.1, 0])
    k.turn('bamboo', 0, pts)
    k.rod('worn', 0, 1.06, 1.106, 0.0152).rod('worn', 0, -0.206, -0.17, 0.0182)
    for (let i = 0; i < 5; i++) k.rod('leather', 0, -0.06 + i * 0.026, -0.036 + i * 0.026, 0.0182)
    return { grip: 'stick' }
  },
  bat(k) {
    for (let i = 0; i < 16; i++)
      k.rod('rubber', 0, -0.13 + i * 0.0165, -0.114 + i * 0.0165, 0.0158 + (i % 2) * 0.0009)
    k.turn('tape', 0, [
      [0.13, 0.016],
      [0.15, 0.016],
      [0.19, 0.02]
    ])
    // The blade: flat face on one side, a raised spine on the other.
    const s = new THREE.Shape()
    s.moveTo(-0.054, -0.006)
    s.quadraticCurveTo(0, -0.012, 0.054, -0.006)
    s.lineTo(0.055, 0.007)
    s.quadraticCurveTo(0.024, 0.014, 0, 0.034)
    s.quadraticCurveTo(-0.024, 0.014, -0.055, 0.007)
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.5,
      steps: 14,
      bevelEnabled: true,
      bevelSize: 0.004,
      bevelThickness: 0.01,
      bevelOffset: -0.004,
      bevelSegments: 3
    })
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i)
      const near = Math.min(1, Math.max(0, (z + 0.01) / 0.09))
      const toe = Math.min(1, Math.max(0, (0.51 - z) / 0.05))
      p.setX(i, p.getX(i) * (0.32 + 0.68 * Math.sqrt(near)) * (0.8 + 0.2 * Math.sqrt(toe)))
    }
    g.computeVertexNormals()
    g.translate(0, 0, 0.17)
    k.shape('willow', g)
    k.block('pink', [0, -0.0098, 0.34], [0.07, 0.0012, 0.05])
    k.block('yellow', [0, -0.0098, 0.385], [0.07, 0.0012, 0.018])
    k.block('blue', [0, -0.0098, 0.302], [0.07, 0.0012, 0.018])
    k.tilt(0.35)
    return { grip: 'blade' }
  },
  hockey(k) {
    for (let i = 0; i < 17; i++)
      k.rod(i % 2 ? 'white' : 'blue', 0, -0.14 + i * 0.017, -0.1235 + i * 0.017, 0.0165)
    k.wire(
      'teak',
      0.0142,
      [
        [0, 0, 0.14],
        [0, 0, 0.4],
        [0, 0, 0.66],
        [0, 0.012, 0.74],
        [0, 0.055, 0.772],
        [0, 0.1, 0.748]
      ],
      44,
      9
    )
    k.shape('teak', new THREE.SphereGeometry(0.0142, 10, 8).translate(0, 0.1, 0.748))
    k.rod('red', 0, 0.36, 0.44, 0.0147).rod('yellow', 0, 0.445, 0.46, 0.0147)
    k.tilt(0.35)
    return { grip: 'blade' }
  },
  talwar(k) {
    k.curve(
      'bright',
      0.0058,
      [
        [0.055, -0.017],
        [0.055, 0.015],
        [0.25, 0.022],
        [0.45, 0.044],
        [0.62, 0.082],
        [0.78, 0.142],
        [0.8, 0.146],
        [0.72, 0.093],
        [0.6, 0.044],
        [0.45, 0.008],
        [0.25, -0.012]
      ],
      0.0026,
      0,
      90
    )
    k.curve('worn', 0.0064, [
      [0.07, 0.011],
      [0.25, 0.017],
      [0.44, 0.037],
      [0.6, 0.071],
      [0.6, 0.067],
      [0.44, 0.031],
      [0.25, 0.011],
      [0.07, 0.006]
    ])
    // The Mewari hilt: a waisted grip, cross guard, knuckle bow, and disc pommel.
    k.turn('gold', 0, [
      [-0.062, 0.011],
      [-0.045, 0.012],
      [-0.012, 0.0185],
      [0.02, 0.013],
      [0.045, 0.012],
      [0.06, 0.016],
      [0.064, 0]
    ])
    k.shape(
      'gold',
      new THREE.CylinderGeometry(0.031, 0.036, 0.006, 26)
        .rotateX(Math.PI / 2 - 0.2)
        .translate(0, 0, -0.066)
    )
    k.turn('gold', 0, [
      [-0.088, 0],
      [-0.084, 0.006],
      [-0.076, 0.004],
      [-0.066, 0.012]
    ])
    k.wire('gold', 0.0052, [
      [0, 0.052, 0.05],
      [0, 0.02, 0.05],
      [0, -0.02, 0.05],
      [0, -0.052, 0.046],
      [0, -0.058, 0.01],
      [0, -0.05, -0.04],
      [0, -0.022, -0.064]
    ])
    k.shape('gold', new THREE.SphereGeometry(0.009, 10, 8).translate(0, 0.054, 0.05))
    k.tilt(0.45)
    return { grip: 'blade' }
  },
  khukri(k) {
    k.curve(
      'bright',
      0.0072,
      [
        [0.06, -0.014],
        [0.06, 0.012],
        [0.13, 0.013],
        [0.19, 0.002],
        [0.27, -0.028],
        [0.335, -0.066],
        [0.29, -0.078],
        [0.23, -0.07],
        [0.17, -0.038],
        [0.11, -0.016]
      ],
      0.0032,
      0,
      70
    )
    k.turn('walnut', 0, [
      [-0.06, 0],
      [-0.06, 0.017],
      [-0.03, 0.0145],
      [0.005, 0.0165],
      [0.045, 0.013],
      [0.052, 0]
    ])
    k.rod('brass', 0, 0.044, 0.062, 0.0168).rod('brass', 0, -0.068, -0.056, 0.0195)
    k.rod('brass', 0, -0.008, -0.002, 0.0172)
    k.tilt(0.45)
    return { grip: 'blade' }
  },

  pistol(k, o) {
    const e = o.fitted.includes('extended') ? 0.034 : 0
    k.side('blued', 0.0245, [
      [-0.05, 0.036],
      [-0.034, 0.0365],
      [0.12, 0.0365],
      [0.122, 0.024],
      [0.066, 0.02],
      [0.024, 0.019],
      [0.02, 0.012],
      [-0.012, -0.066],
      [-0.052, -0.068],
      [-0.052, -0.05],
      [-0.028, 0.012],
      [-0.052, 0.026]
    ])
    // Checkered wood panels on both sides of the grip.
    for (const x of [-1, 1])
      k.curve(
        'walnut',
        0.0062,
        [
          [0.012, 0.014],
          [-0.016, -0.06],
          [-0.046, -0.06],
          [-0.022, 0.014]
        ],
        0.0026,
        x * 0.0136,
        30
      )
    trigger(k, 0.021, 0.02)
    k.part('slide')
    k.side('steel', 0.0262, [
      [-0.052, 0.0375],
      [-0.05, 0.062],
      [-0.044, 0.066],
      [0.15, 0.066],
      [0.156, 0.058],
      [0.156, 0.0375]
    ])
    ridges(k, 'blued', -0.044, -0.014, 0.051, 0.02, 0.0272)
    k.block('hole', [-0.0095, 0.0605, 0.033], [0.01, 0.0118, 0.04])
    k.block('blued', [0, 0.069, 0.146], [0.003, 0.0062, 0.009])
    k.block('blued', [-0.006, 0.069, -0.04], [0.006, 0.0062, 0.007])
    k.block('blued', [0.006, 0.069, -0.04], [0.006, 0.0062, 0.007])
    k.part('body')
    k.barrel('bright', 0.052, 0.02, 0.1585, 0.0072, 0.0046)
    k.part('hammer', [0, 0.042, -0.05])
    k.wire('steel', 0.0032, [
      [0, 0.042, -0.05],
      [0, 0.054, -0.056],
      [0, 0.062, -0.064]
    ])
    k.part('mag', [0, 0, 0])
    k.side('steel', 0.019, [
      [0.008, 0.01],
      [-0.016 - e * 0.36, -0.07 - e],
      [-0.049 - e * 0.36, -0.07 - e],
      [-0.024, 0.01]
    ])
    k.side('blued', 0.0225, [
      [-0.012 - e * 0.36, -0.068 - e],
      [-0.0125 - e * 0.36, -0.075 - e],
      [-0.053 - e * 0.36, -0.076 - e],
      [-0.0525 - e * 0.36, -0.069 - e]
    ])
    return {
      muzzle: [0, 0.052, 0.16],
      port: [-0.014, 0.064, 0.033],
      well: [0, -0.075, -0.035],
      bolt: [0, 0.055, -0.035]
    }
  },
  revolver(k) {
    k.side(
      'blued',
      0.02,
      [
        [-0.034, 0.03],
        [-0.03, 0.062],
        [-0.004, 0.0715],
        [0.06, 0.0715],
        [0.062, 0.022],
        [0.02, 0.015],
        [-0.02, 0.012]
      ],
      0.003,
      0,
      [
        [
          [0.006, 0.026],
          [0.006, 0.0645],
          [0.047, 0.0645],
          [0.047, 0.026]
        ]
      ]
    )
    k.barrel('blued', 0.056, 0.05, 0.168, 0.0086, 0.0054)
    k.side('blued', 0.0075, [
      [0.055, 0.06],
      [0.055, 0.0715],
      [0.158, 0.0705],
      [0.166, 0.062]
    ])
    k.side('blued', 0.0035, [
      [0.143, 0.07],
      [0.16, 0.079],
      [0.164, 0.069]
    ])
    k.rod('blued', 0.034, 0.058, 0.118, 0.0052)
    trigger(k, 0.004, 0.02, 'blued', 0.046)
    k.curve(
      'walnut',
      0.031,
      [
        [-0.034, 0.042],
        [-0.02, 0.024],
        [-0.004, 0.012],
        [-0.006, -0.02],
        [-0.022, -0.062],
        [-0.036, -0.078],
        [-0.062, -0.07],
        [-0.062, -0.05],
        [-0.046, -0.01],
        [-0.046, 0.022]
      ],
      0.012,
      0,
      56
    )
    k.shape(
      'brass',
      new THREE.CylinderGeometry(0.005, 0.005, 0.0335, 12)
        .rotateZ(1.5708)
        .translate(0, -0.01, -0.028)
    )
    k.wire('worn', 0.0028, [
      [-0.006, -0.072, -0.052],
      [-0.008, -0.088, -0.05],
      [0.008, -0.088, -0.05],
      [0.006, -0.072, -0.052]
    ])
    k.part('cylinder', [0.018, 0.034, 0.027])
    k.turn(
      'steel',
      0.0455,
      [
        [0.0085, 0],
        [0.0085, 0.0185],
        [0.012, 0.0198],
        [0.041, 0.0198],
        [0.0445, 0.018],
        [0.0445, 0]
      ],
      0,
      24
    )
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      const [x, y] = [Math.sin(a), Math.cos(a)]
      k.rod('hole', 0.0455 + y * 0.0125, 0.0443, 0.0449, 0.0052, x * 0.0125, 10)
      k.rod('brass', 0.0455 + y * 0.0125, 0.0078, 0.0086, 0.0058, x * 0.0125, 10)
      const b = a + Math.PI / 6
      k.rod('hole', 0.0455 + Math.cos(b) * 0.0208, 0.018, 0.0446, 0.0035, Math.sin(b) * 0.0208, 8)
    }
    k.part('hammer', [0, 0.04, -0.03])
    k.wire('steel', 0.0034, [
      [0, 0.04, -0.028],
      [0, 0.06, -0.034],
      [0, 0.071, -0.05]
    ])
    return {
      muzzle: [0, 0.056, 0.17],
      port: [0.03, 0.04, 0.02],
      well: [0.04, 0.03, 0.02],
      bolt: [0, 0.06, -0.04],
      sight: 0.08
    }
  },
  katta(k) {
    k.side('rust', 0.0235, [
      [-0.03, 0.03],
      [-0.026, 0.062],
      [0.03, 0.06],
      [0.05, 0.036],
      [0.05, 0.02],
      [0.0, 0.012],
      [-0.034, 0.012]
    ])
    for (const [z, y] of [
      [-0.015, 0.05],
      [0.016, 0.03],
      [0.04, 0.03]
    ])
      k.shape(
        'worn',
        new THREE.CylinderGeometry(0.0042, 0.0042, 0.028, 6).rotateZ(1.5708).translate(0, y, z)
      )
    trigger(k, 0.0, 0.016, 'worn', 0.04)
    k.curve(
      'teak',
      0.031,
      [
        [-0.03, 0.036],
        [0.002, 0.016],
        [-0.006, -0.03],
        [-0.022, -0.076],
        [-0.056, -0.072],
        [-0.042, -0.02]
      ],
      0.01,
      0,
      40
    )
    for (let i = 0; i < 6; i++) {
      const y = -0.012 - i * 0.0085
      k.block('tape', [0, y, -0.023 - i * 0.0031], [0.0345, 0.008, 0.043 - i * 0.0012], 0.32)
    }
    k.part('barrels', [0, 0.028, 0.045])
    k.barrel('rust', 0.05, 0.012, 0.176, 0.0132, 0.0098)
    k.side('rust', 0.015, [
      [0.02, 0.042],
      [0.02, 0.024],
      [0.052, 0.02],
      [0.115, 0.034],
      [0.116, 0.042]
    ])
    for (const z of [0.07, 0.074, 0.078, 0.15, 0.154]) k.rod('worn', 0.05, z, z + 0.0032, 0.0146)
    k.block('worn', [0, 0.066, 0.17], [0.004, 0.006, 0.006])
    k.part('hammer', [0, 0.05, -0.028])
    k.wire('worn', 0.0045, [
      [0, 0.046, -0.026],
      [0, 0.066, -0.036],
      [0, 0.076, -0.052]
    ])
    return {
      muzzle: [0, 0.05, 0.178],
      port: [0, 0.055, 0.01],
      well: [0, 0.05, 0.02],
      bolt: [0, 0.06, -0.04],
      sight: 0.078
    }
  },

  smg(k, o) {
    const e = o.fitted.includes('extended') ? 0.07 : 0
    k.turn('black', 0.055, [
      [-0.1, 0],
      [-0.1, 0.017],
      [-0.096, 0.0195],
      [0.318, 0.0195],
      [0.324, 0.016],
      [0.324, 0.0085],
      [0.3, 0.0085],
      [0.3, 0]
    ])
    // Cooling holes round the shroud.
    for (let r = 0; r < 6; r++)
      for (let i = 0; i < 8; i++) {
        const a = ((i + (r % 2) * 0.5) / 8) * Math.PI * 2
        const g = new THREE.CylinderGeometry(0.0046, 0.0046, 0.0012, 9)
        g.rotateZ(-a)
        g.translate(Math.sin(a) * 0.0194, 0.055 + Math.cos(a) * 0.0194, 0.172 + r * 0.0212)
        k.shape('hole', g)
      }
    k.side('black', 0.026, [
      [-0.055, 0.04],
      [0.075, 0.04],
      [0.07, 0.02],
      [0.02, 0.016],
      [-0.05, 0.022]
    ])
    k.curve(
      'polymer',
      0.028,
      [
        [-0.024, 0.024],
        [0.018, 0.022],
        [0.012, -0.022],
        [-0.004, -0.074],
        [-0.04, -0.072],
        [-0.032, -0.02]
      ],
      0.01,
      0,
      40
    )
    trigger(k, 0.02, 0.018, 'black')
    k.side('black', 0.0035, [
      [0.292, 0.072],
      [0.298, 0.094],
      [0.31, 0.094],
      [0.314, 0.072]
    ])
    k.side('black', 0.02, [
      [-0.07, 0.07],
      [-0.066, 0.088],
      [-0.054, 0.088],
      [-0.05, 0.07]
    ])
    k.block('hole', [-0.0135, 0.0655, 0.11], [0.014, 0.012, 0.05])
    // Skeleton stock, folded out.
    k.wire(
      'black',
      0.006,
      [
        [0, 0.05, -0.095],
        [0, 0.046, -0.18],
        [0, 0.04, -0.31]
      ],
      14
    )
    k.wire(
      'black',
      0.005,
      [
        [0, 0.026, -0.05],
        [0, -0.004, -0.17],
        [0, -0.04, -0.306]
      ],
      14
    )
    k.side('black', 0.03, [
      [-0.316, 0.05],
      [-0.306, 0.05],
      [-0.302, -0.055],
      [-0.312, -0.058]
    ])
    k.block('black', [0.026, 0.055, 0.11], [0.024, 0.03, 0.046])
    k.part('bolt')
    k.rod('steel', 0.062, 0.118, 0.13, 0.005, -0.024)
    k.block('steel', [-0.017, 0.066, 0.124], [0.02, 0.006, 0.008])
    k.part('mag')
    // The magazine sticks out to the left and curves forward.
    for (let i = 0; i < 9; i++) {
      const t = i / 9
      k.block(
        'blued',
        [0.044 + t * (0.15 + e) + 0.0085, 0.055, 0.11 + t * t * 0.028],
        [(0.15 + e) / 9 + 0.0012, 0.0235, 0.035]
      )
    }
    k.block('steel', [0.2 + e, 0.055, 0.138], [0.005, 0.027, 0.039])
    return {
      grip: 'long',
      fore: [0, 0.03, 0.22],
      muzzle: [0, 0.055, 0.326],
      port: [-0.022, 0.066, 0.11],
      well: [0.13, 0.045, 0.12],
      bolt: [-0.03, 0.064, 0.12],
      sight: 0.096
    }
  },

  dunali(k) {
    stock(k, 'walnut', 0.3, 0.028)
    k.side('bright', 0.043, [
      [0.03, 0.05],
      [0.036, 0.062],
      [0.1, 0.064],
      [0.104, 0.024],
      [0.07, 0.012],
      [0.02, 0.012]
    ])
    k.curve('worn', 0.0438, [
      [0.045, 0.05],
      [0.085, 0.052],
      [0.088, 0.03],
      [0.06, 0.02],
      [0.04, 0.026]
    ])
    trigger(k, 0.004, 0.016, 'worn', 0.062)
    k.wire('steel', 0.002, [
      [0, 0.014, 0.018],
      [0, 0.004, 0.016],
      [0, -0.004, 0.022]
    ])
    for (const x of [-0.013, 0.013])
      k.wire('steel', 0.0035, [
        [x, 0.052, 0.04],
        [x, 0.074, 0.03],
        [x * 1.15, 0.08, 0.018]
      ])
    k.part('barrels', [0, 0.03, 0.1])
    for (const x of [-0.0125, 0.0125]) k.barrel('blued', 0.052, 0.1, 0.77, 0.0122, 0.0092, x)
    k.side('blued', 0.009, [
      [0.1, 0.06],
      [0.1, 0.066],
      [0.76, 0.0655],
      [0.76, 0.06]
    ])
    k.shape('brass', new THREE.SphereGeometry(0.0032, 8, 6).translate(0, 0.068, 0.755))
    k.curve(
      'walnut',
      0.044,
      [
        [0.112, 0.048],
        [0.112, 0.022],
        [0.2, 0.014],
        [0.32, 0.02],
        [0.372, 0.036],
        [0.374, 0.046]
      ],
      0.014,
      0,
      44
    )
    return {
      grip: 'long',
      fore: [0, 0.018, 0.25],
      muzzle: [0, 0.052, 0.775],
      port: [0, 0.06, 0.09],
      well: [0, 0.055, 0.1],
      bolt: [0, 0.07, 0.02]
    }
  },
  shotgun(k, o) {
    stock(k, 'teak', 0.3, 0.03, 0.03)
    k.side('blued', 0.034, [
      [-0.02, 0.046],
      [-0.008, 0.074],
      [0.176, 0.074],
      [0.178, 0.018],
      [0.02, 0.012]
    ])
    k.block('hole', [-0.0125, 0.06, 0.1], [0.0125, 0.017, 0.062])
    k.block('hole', [0, 0.0145, 0.12], [0.02, 0.006, 0.075])
    trigger(k, 0.012, 0.014)
    k.barrel('blued', 0.06, 0.17, 0.66, 0.0118, 0.0092)
    const e = o.fitted.includes('extended') ? 0.12 : 0
    k.rod('blued', 0.034, 0.17, 0.51 + e, 0.0112)
    k.side('steel', 0.024, [
      [0.49 + e, 0.022],
      [0.49 + e, 0.07],
      [0.503 + e, 0.07],
      [0.503 + e, 0.022]
    ])
    k.shape('brass', new THREE.SphereGeometry(0.0034, 8, 6).translate(0, 0.0745, 0.648))
    k.part('pump')
    k.turn('teak', 0.034, [
      [0.262, 0.012],
      [0.262, 0.0185],
      [0.27, 0.0215],
      [0.405, 0.0215],
      [0.415, 0.018],
      [0.415, 0.012]
    ])
    for (let z = 0.28; z < 0.4; z += 0.012) k.rod('hole', 0.034, z, z + 0.003, 0.0219)
    k.wire('steel', 0.0024, [
      [-0.012, 0.034, 0.17],
      [-0.012, 0.034, 0.27]
    ])
    return {
      grip: 'long',
      fore: [0, 0.012, 0.335],
      muzzle: [0, 0.06, 0.665],
      port: [-0.02, 0.062, 0.1],
      well: [0, 0.006, 0.12],
      bolt: [0, 0.03, 0.33],
      sight: 0.08
    }
  },

  rifle(k, o) {
    const e = o.fitted.includes('extended') ? 0.05 : 0
    k.side('black', 0.034, [
      [-0.075, 0.03],
      [-0.07, 0.074],
      [-0.055, 0.082],
      [0.16, 0.082],
      [0.17, 0.07],
      [0.17, 0.022],
      [-0.02, 0.016]
    ])
    // Ribbed top cover and carrying handle.
    for (let z = -0.05; z < 0.14; z += 0.018)
      k.block('black', [0, 0.0835, z], [0.022, 0.004, 0.008])
    k.wire(
      'black',
      0.0058,
      [
        [0.016, 0.07, 0.165],
        [0.012, 0.112, 0.15],
        [0, 0.12, 0.11],
        [0, 0.12, 0.06]
      ],
      20
    )
    k.block('hole', [-0.0135, 0.062, 0.07], [0.0095, 0.018, 0.068])
    k.curve(
      'polymer',
      0.029,
      [
        [-0.03, 0.024],
        [0.014, 0.02],
        [0.008, -0.02],
        [-0.008, -0.078],
        [-0.046, -0.074],
        [-0.034, -0.02]
      ],
      0.01,
      0,
      40
    )
    trigger(k, 0.016, 0.018, 'black')
    // Fixed stock.
    k.curve(
      'teak',
      0.036,
      [
        [-0.07, 0.07],
        [-0.2, 0.062],
        [-0.29, 0.06],
        [-0.296, 0.01],
        [-0.29, -0.064],
        [-0.262, -0.062],
        [-0.17, 0.0],
        [-0.075, 0.024]
      ],
      0.013,
      0,
      52
    )
    k.side('polymer', 0.034, [
      [-0.306, 0.056],
      [-0.294, 0.058],
      [-0.29, -0.062],
      [-0.302, -0.06]
    ])
    // Slotted hand guard, gas tube, barrel, sights, and flash hider.
    k.curve(
      'teak',
      0.044,
      [
        [0.17, 0.076],
        [0.19, 0.082],
        [0.36, 0.08],
        [0.38, 0.07],
        [0.38, 0.04],
        [0.36, 0.028],
        [0.19, 0.02],
        [0.17, 0.028]
      ],
      0.014,
      0,
      48
    )
    for (let z = 0.2; z < 0.36; z += 0.026)
      for (const x of [-0.0215, 0.0215]) k.block('hole', [x, 0.064, z], [0.0022, 0.008, 0.015])
    k.rod('black', 0.076, 0.37, 0.485, 0.0072)
    k.barrel('black', 0.054, 0.37, 0.6, 0.0084, 0.0045)
    k.turn('black', 0.054, [
      [0.585, 0.0084],
      [0.59, 0.0115],
      [0.63, 0.0115],
      [0.636, 0.009],
      [0.636, 0.0052],
      [0.62, 0.0052]
    ])
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.78
      k.block(
        'hole',
        [Math.sin(a) * 0.011, 0.054 + Math.cos(a) * 0.011, 0.61],
        [0.0035, 0.0035, 0.026]
      )
    }
    k.side('black', 0.014, [
      [0.475, 0.048],
      [0.478, 0.086],
      [0.484, 0.106],
      [0.496, 0.106],
      [0.502, 0.048]
    ])
    k.side('black', 0.014, [
      [-0.058, 0.08],
      [-0.054, 0.104],
      [-0.044, 0.104],
      [-0.038, 0.08]
    ])
    k.part('bolt')
    k.rod('steel', 0.066, 0.092, 0.102, 0.0048, 0.026)
    k.block('steel', [0.017, 0.066, 0.097], [0.018, 0.006, 0.009])
    k.part('mag', [0, 0.02, 0.1])
    const m: P2[] = []
    const n: P2[] = []
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      const y = 0.03 - t * (0.15 + e)
      const f = t * t * 0.036
      m.push([0.133 + f, y + t * 0.012])
      n.unshift([0.078 + f, y])
    }
    k.side('amber', 0.024, [...m, ...n])
    k.side('black', 0.0275, [
      [0.168, -0.106 - e],
      [0.169, -0.115 - e],
      [0.112, -0.127 - e],
      [0.112, -0.118 - e]
    ])
    return {
      grip: 'long',
      fore: [0, 0.024, 0.27],
      muzzle: [0, 0.054, 0.64],
      port: [-0.02, 0.064, 0.07],
      well: [0, -0.07, 0.115],
      bolt: [0.034, 0.066, 0.097],
      sight: 0.107
    }
  },
  threenot(k) {
    stock(k, 'walnut', 0.31, 0.03, 0.02)
    k.block('brass', [0, -0.045, -0.324], [0.036, 0.11, 0.005], 0.05)
    k.side('steel', 0.034, [
      [-0.012, 0.042],
      [-0.008, 0.068],
      [0.03, 0.072],
      [0.16, 0.072],
      [0.165, 0.03],
      [0.02, 0.016]
    ])
    trigger(k, 0.012, 0.016, 'steel')
    // Furniture to the muzzle, with bands and the snub nose cap.
    k.curve(
      'walnut',
      0.04,
      [
        [0.06, 0.034],
        [0.17, 0.076],
        [0.5, 0.074],
        [0.74, 0.07],
        [0.752, 0.05],
        [0.75, 0.032],
        [0.45, 0.022],
        [0.2, 0.012],
        [0.06, 0.008]
      ],
      0.013,
      0,
      64
    )
    k.side('steel', 0.0425, [
      [0.44, 0.02],
      [0.44, 0.077],
      [0.456, 0.077],
      [0.456, 0.021]
    ])
    k.side('steel', 0.043, [
      [0.735, 0.026],
      [0.735, 0.078],
      [0.765, 0.078],
      [0.777, 0.066],
      [0.777, 0.03]
    ])
    k.barrel('steel', 0.055, 0.7, 0.792, 0.0082, 0.0042)
    for (const x of [-0.014, 0.014]) k.block('steel', [x, 0.084, 0.755], [0.004, 0.018, 0.016])
    k.block('steel', [0, 0.082, 0.755], [0.002, 0.014, 0.005])
    k.side('steel', 0.022, [
      [0.2, 0.076],
      [0.21, 0.09],
      [0.285, 0.082],
      [0.29, 0.074]
    ])
    k.wire('worn', 0.0022, [
      [-0.01, 0.018, 0.45],
      [-0.012, 0.0, 0.455],
      [0.012, 0.0, 0.455],
      [0.01, 0.018, 0.45]
    ])
    k.part('mag')
    k.side('steel', 0.03, [
      [0.066, 0.02],
      [0.16, 0.02],
      [0.156, -0.034],
      [0.084, -0.022]
    ])
    k.part('bolt', [0, 0.064, 0])
    k.rod('bright', 0.064, -0.03, 0.12, 0.0092)
    k.rod('worn', 0.064, -0.05, -0.028, 0.0076)
    k.wire('bright', 0.0042, [
      [-0.006, 0.064, 0.012],
      [-0.024, 0.056, 0.008],
      [-0.033, 0.036, 0.0]
    ])
    k.shape('bright', new THREE.SphereGeometry(0.0088, 14, 10).translate(-0.035, 0.032, -0.002))
    return {
      grip: 'long',
      fore: [0, 0.018, 0.33],
      muzzle: [0, 0.055, 0.795],
      port: [-0.02, 0.074, 0.08],
      well: [0, 0.085, 0.09],
      bolt: [-0.035, 0.032, -0.002],
      sight: 0.092
    }
  },
  hunter(k, o) {
    stock(k, 'walnut', 0.31, 0.02, 0.03)
    k.curve(
      'walnut',
      0.04,
      [
        [0.05, 0.036],
        [0.16, 0.05],
        [0.36, 0.05],
        [0.47, 0.044],
        [0.482, 0.036],
        [0.46, 0.026],
        [0.2, 0.012],
        [0.05, 0.008]
      ],
      0.014,
      0,
      56
    )
    k.side('bright', 0.033, [
      [-0.012, 0.04],
      [-0.006, 0.07],
      [0.16, 0.07],
      [0.165, 0.032],
      [0.02, 0.018]
    ])
    trigger(k, 0.012, 0.016, 'brass')
    k.turn('blued', 0.056, [
      [0.16, 0],
      [0.16, 0.0135],
      [0.24, 0.0105],
      [0.74, 0.0075],
      [0.742, 0.0045],
      [0.73, 0.0045]
    ])
    k.rod('hole', 0.056, 0.728, 0.73, 0.0045)
    // The scope: eyepiece, tube, turrets, bell, and rings.
    k.turn(
      'blued',
      0.108,
      [
        [-0.075, 0.012],
        [-0.075, 0.019],
        [-0.03, 0.0188],
        [-0.018, 0.0128],
        [0.17, 0.0128],
        [0.2, 0.0205],
        [0.262, 0.0215],
        [0.262, 0.017]
      ],
      0,
      22
    )
    k.rod('lens', 0.108, 0.25, 0.254, 0.0175, 0, 20).rod(
      'lens',
      0.108,
      -0.07,
      -0.066,
      0.0125,
      0,
      20
    )
    k.shape(
      'blued',
      new THREE.CylinderGeometry(0.0085, 0.0085, 0.036, 14).translate(0, 0.126, 0.075)
    )
    k.shape(
      'blued',
      new THREE.CylinderGeometry(0.0085, 0.0085, 0.036, 14)
        .rotateZ(1.5708)
        .translate(-0.018, 0.108, 0.075)
    )
    for (const z of [0.018, 0.128])
      k.side('steel', 0.016, [
        [z, 0.066],
        [z - 0.002, 0.118],
        [z + 0.004, 0.1225],
        [z + 0.016, 0.1225],
        [z + 0.02, 0.118],
        [z + 0.018, 0.066]
      ])
    if (o.fitted.includes('extended'))
      k.side('blued', 0.026, [
        [0.07, 0.014],
        [0.145, 0.014],
        [0.142, -0.045],
        [0.08, -0.04]
      ])
    k.part('bolt', [0, 0.062, 0])
    k.rod('bright', 0.062, -0.04, 0.12, 0.0088)
    k.wire('bright', 0.004, [
      [-0.006, 0.062, 0.014],
      [-0.026, 0.05, 0.006],
      [-0.036, 0.03, -0.006]
    ])
    k.shape('blued', new THREE.SphereGeometry(0.0088, 14, 10).translate(-0.038, 0.026, -0.008))
    return {
      grip: 'long',
      fore: [0, 0.016, 0.3],
      muzzle: [0, 0.056, 0.745],
      port: [-0.02, 0.07, 0.08],
      well: [-0.01, 0.075, 0.09],
      bolt: [-0.038, 0.026, -0.008],
      sight: 0.108
    }
  },

  stone(k) {
    const g = new THREE.IcosahedronGeometry(0.036, 3)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
      const s = 1 + 0.14 * Math.sin(x * 90 + 1) * Math.cos(y * 70) + 0.08 * Math.sin(z * 150)
      p.setXYZ(i, x * s * 1.15, y * s * 0.82, z * s)
    }
    g.computeVertexNormals()
    k.shape('stone', g.translate(0, 0.004, 0.02))
    return { grip: 'throw' }
  },
  sutli(k) {
    k.shape('twine', new THREE.SphereGeometry(0.031, 18, 14).translate(0, 0.008, 0.02))
    // Twine wound in three directions.
    for (let a = 0; a < 3; a++)
      for (let i = -3; i <= 3; i++) {
        const off = i * 0.0082
        const r = Math.sqrt(0.0322 ** 2 - off ** 2)
        const g = new THREE.TorusGeometry(r, 0.0022, 5, 26).translate(0, 0, off)
        g.rotateY(a * 1.05 + 0.2).rotateX(a * 0.9)
        k.shape('twine', g.translate(0, 0.008, 0.02))
      }
    k.wire('rag', 0.0018, [
      [0, 0.036, 0.022],
      [0.003, 0.055, 0.025],
      [-0.002, 0.07, 0.034]
    ])
    return { grip: 'throw', muzzle: [-0.002, 0.07, 0.034] }
  },
  molotov(k) {
    // The bottle stands along the thumb.
    const g = new THREE.LatheGeometry(
      [
        [0.001, -0.1],
        [0.032, -0.1],
        [0.034, -0.094],
        [0.034, 0.02],
        [0.03, 0.036],
        [0.013, 0.062],
        [0.0125, 0.1],
        [0.0145, 0.102],
        [0.0145, 0.11],
        [0.001, 0.11]
      ].map(p => new THREE.Vector2(p[0], p[1])),
      22
    )
    k.shape('amber', g.translate(0, 0, 0.012))
    k.shape(
      'white',
      new THREE.CylinderGeometry(0.0345, 0.0345, 0.055, 22, 1, true).translate(0, -0.035, 0.012)
    )
    k.shape(
      'red',
      new THREE.CylinderGeometry(0.0347, 0.0347, 0.012, 22, 1, true).translate(0, -0.035, 0.012)
    )
    k.wire(
      'rag',
      0.0085,
      [
        [0, 0.1, 0.012],
        [0.004, 0.125, 0.014],
        [0.016, 0.142, 0.022],
        [0.024, 0.13, 0.034]
      ],
      16,
      8
    )
    return { grip: 'throw', muzzle: [0.02, 0.145, 0.026] }
  },
  smoke(k) {
    k.shape('pink', new THREE.CylinderGeometry(0.024, 0.024, 0.12, 20).translate(0, -0.005, 0.012))
    k.shape(
      'yellow',
      new THREE.CylinderGeometry(0.0246, 0.0246, 0.016, 20).translate(0, 0.03, 0.012)
    )
    k.shape(
      'blue',
      new THREE.CylinderGeometry(0.0246, 0.0246, 0.016, 20).translate(0, -0.04, 0.012)
    )
    k.wire('rag', 0.0018, [
      [0, 0.055, 0.012],
      [0.003, 0.07, 0.014],
      [-0.003, 0.085, 0.022]
    ])
    return { grip: 'throw', muzzle: [0, 0.07, 0.014] }
  },

  rockets(k) {
    // A milk crate with a handle and six launch tubes.
    const [y, x0] = [0.13, 0.075]
    for (const x of [-x0, x0])
      for (const h of [0.075, 0.13, 0.185]) k.block('crate', [x, h, 0.07], [0.012, 0.03, 0.44])
    for (const z of [-0.14, 0.07, 0.28])
      for (const h of [0.062, 0.2]) k.block('crate', [0, h, z], [0.162, 0.012, 0.045])
    k.curve(
      'teak',
      0.028,
      [
        [-0.02, 0.058],
        [0.02, 0.058],
        [0.01, -0.05],
        [-0.03, -0.05]
      ],
      0.009
    )
    k.curve(
      'teak',
      0.028,
      [
        [0.2, 0.058],
        [0.236, 0.058],
        [0.23, -0.04],
        [0.196, -0.04]
      ],
      0.009
    )
    trigger(k, 0.016, 0.056, 'worn', 0.04)
    const ink: FinishId[] = ['red', 'yellow', 'blue', 'pink', 'white', 'red']
    for (let i = 0; i < 6; i++) {
      const x = ((i % 3) - 1) * 0.047
      const h = i < 3 ? 0.104 : 0.158
      k.part('body').turn(
        'tape',
        h,
        [
          [-0.12, 0.0205],
          [0.27, 0.0205],
          [0.27, 0.0185],
          [-0.12, 0.0185]
        ],
        x
      )
      k.part(`round${i}`)
      k.rod(ink[i], h, 0.1, 0.27, 0.016, x)
      k.turn(
        'yellow',
        h,
        [
          [0.27, 0.021],
          [0.325, 0]
        ],
        x
      )
      for (const z of [0.13, 0.2]) k.rod('white', h, z, z + 0.012, 0.0164, x)
      k.rod('bamboo', h - 0.014, -0.24, 0.24, 0.0024, x, 6)
    }
    return {
      grip: 'shoulder',
      fore: [0, 0.0, 0.215],
      muzzle: [0, y, 0.33],
      port: [0, y, -0.2],
      well: [0, y, 0.3],
      sight: 0.215
    }
  },
  launcher(k) {
    const y = 0.075
    k.turn('olive', y, [
      [-0.62, 0.036],
      [-0.6, 0.042],
      [-0.52, 0.026],
      [-0.44, 0.0225],
      [0.3, 0.0225],
      [0.305, 0.026],
      [0.33, 0.026],
      [0.33, 0.019],
      [-0.58, 0.019]
    ])
    k.turn('teak', y, [
      [-0.3, 0.0225],
      [-0.29, 0.031],
      [-0.08, 0.031],
      [-0.07, 0.0225]
    ])
    k.turn('teak', y, [
      [0.12, 0.0225],
      [0.13, 0.029],
      [0.24, 0.029],
      [0.25, 0.0225]
    ])
    for (const z of [-0.29, -0.09, 0.13, 0.23]) k.rod('steel', y, z, z + 0.008, 0.032)
    k.curve(
      'teak',
      0.03,
      [
        [-0.018, 0.05],
        [0.024, 0.05],
        [0.012, -0.04],
        [-0.03, -0.044]
      ],
      0.01
    )
    trigger(k, 0.02, 0.05, 'steel', 0.044)
    k.curve(
      'teak',
      0.028,
      [
        [-0.12, 0.05],
        [-0.085, 0.05],
        [-0.095, -0.03],
        [-0.13, -0.03]
      ],
      0.009
    )
    k.side('steel', 0.004, [
      [0.07, 0.095],
      [0.074, 0.15],
      [0.084, 0.15],
      [0.088, 0.095]
    ])
    k.side('steel', 0.02, [
      [-0.055, 0.095],
      [-0.05, 0.14],
      [-0.04, 0.14],
      [-0.034, 0.095]
    ])
    k.part('round0')
    k.turn('olive', y, [
      [0.33, 0.017],
      [0.37, 0.017],
      [0.42, 0.041],
      [0.47, 0.042],
      [0.585, 0.012],
      [0.6, 0.006],
      [0.6, 0]
    ])
    k.rod('yellow', y, 0.44, 0.452, 0.0428)
    return {
      grip: 'shoulder',
      fore: [0, 0.045, 0.185],
      muzzle: [0, y, 0.34],
      port: [0, y, -0.62],
      well: [0, y - 0.02, 0.42],
      sight: 0.15
    }
  },
  minigun(k) {
    const y = 0.05
    // The spade grip behind the motor, with a thumb guard.
    k.curve(
      'black',
      0.034,
      [
        [-0.014, 0.062],
        [0.02, 0.062],
        [0.016, 0.01],
        [0.012, -0.05],
        [-0.022, -0.054],
        [-0.02, 0]
      ],
      0.011
    )
    k.wire('worn', 0.0065, [
      [0, 0.062, 0.002],
      [0, 0.088, 0.02],
      [0, 0.092, 0.062],
      [0, 0.09, 0.09]
    ])
    k.wire('worn', 0.0065, [
      [0, -0.05, -0.004],
      [0, -0.068, 0.02],
      [0, -0.05, 0.06],
      [0, -0.005, 0.09]
    ])
    trigger(k, 0.018, 0.03, 'worn', 0.03)
    // Motor, gearbox, and the drum that takes the rounds.
    k.turn(
      'olive',
      y,
      [
        [0.066, 0],
        [0.066, 0.044],
        [0.074, 0.052],
        [0.15, 0.052],
        [0.156, 0.064],
        [0.172, 0.064],
        [0.178, 0.057],
        [0.285, 0.057],
        [0.291, 0.066],
        [0.312, 0.066],
        [0.322, 0.054],
        [0.352, 0.047],
        [0.352, 0]
      ],
      0,
      28
    )
    for (let i = 0; i < 9; i++)
      k.rod('black', y, 0.082 + i * 0.007, 0.0855 + i * 0.007, 0.0545, 0, 28)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      k.rod('bright', y + Math.sin(a) * 0.058, 0.151, 0.157, 0.0042, Math.cos(a) * 0.058, 6)
      k.rod('bright', y + Math.sin(a) * 0.058, 0.31, 0.317, 0.0042, Math.cos(a) * 0.058, 6)
    }
    // The drive motor rides low on the left, wired to the back plate.
    k.turn(
      'steel',
      y - 0.052,
      [
        [0.09, 0],
        [0.09, 0.024],
        [0.097, 0.03],
        [0.215, 0.03],
        [0.222, 0.022],
        [0.25, 0.018],
        [0.25, 0]
      ],
      0.056,
      18
    )
    k.wire('red', 0.0035, [
      [0.05, 0.02, 0.092],
      [0.052, 0.055, 0.068],
      [0.02, 0.075, 0.062]
    ])
    k.wire('black', 0.0035, [
      [0.06, 0.02, 0.092],
      [0.062, 0.062, 0.062],
      [0.026, 0.084, 0.062]
    ])
    // The feeder on the right swallows the belt, and cases drop out below it.
    k.block('worn', [-0.066, y - 0.012, 0.232], [0.05, 0.07, 0.082])
    k.block('steel', [-0.094, y - 0.03, 0.232], [0.022, 0.044, 0.066], 0)
    k.block('hole', [-0.1055, y - 0.03, 0.232], [0.002, 0.03, 0.054])
    k.block('steel', [-0.02, -0.014, 0.232], [0.04, 0.03, 0.05])
    // The carrying handle reaches over to the left hand.
    k.wire(
      'worn',
      0.0085,
      [
        [0.012, y + 0.05, 0.2],
        [0.014, y + 0.1, 0.206],
        [0.034, y + 0.132, 0.212],
        [0.075, y + 0.136, 0.212],
        [0.17, y + 0.136, 0.212]
      ],
      30,
      9
    )
    k.wire('worn', 0.0085, [
      [0.012, y + 0.05, 0.3],
      [0.013, y + 0.09, 0.262],
      [0.02, y + 0.122, 0.218]
    ])
    k.shape(
      'tape',
      new THREE.CylinderGeometry(0.0155, 0.0155, 0.1, 14)
        .rotateZ(Math.PI / 2)
        .translate(0.115, y + 0.136, 0.212)
    )
    k.part('barrels', [0, y, 0])
    k.rod('blued', y, 0.34, 0.83, 0.013)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      const [x, h] = [Math.cos(a) * 0.036, y + Math.sin(a) * 0.036]
      k.barrel('blued', h, 0.34, 0.9, 0.0118, 0.0062, x)
      k.rod('steel', h, 0.872, 0.892, 0.0142, x)
    }
    for (const [from, to, r] of [
      [0.352, 0.372, 0.054],
      [0.5, 0.516, 0.052],
      [0.68, 0.696, 0.052],
      [0.826, 0.846, 0.055]
    ])
      k.rod('steel', y, from, to, r, 0, 24)
    // One notch, so you can see the clamps turn.
    for (const z of [0.508, 0.688, 0.836]) k.block('bright', [0.05, y, z], [0.012, 0.012, 0.018])
    return {
      grip: 'hip',
      fore: [0.115, y + 0.136, 0.212],
      muzzle: [0, y, 0.91],
      port: [-0.02, -0.035, 0.232],
      well: [-0.1, y - 0.03, 0.232],
      feed: [-0.106, y - 0.03, 0.232],
      sight: 0.2
    }
  }
}

/** Fits a suppressor and a red-dot sight where a weapon takes them. */
function fit(k: Kit, id: WeaponId, p: Points, o: Options) {
  if (o.fitted.includes('suppressor')) {
    const [x, y, z] = p.muzzle
    const l = id === 'pistol' ? 0.13 : 0.19
    const r = id === 'shotgun' ? 0.021 : 0.0165
    k.part('body')
    k.turn(
      'black',
      y,
      [
        [z - 0.012, 0],
        [z - 0.012, r * 0.8],
        [z - 0.006, r],
        [z + l - 0.004, r],
        [z + l, r * 0.85],
        [z + l, 0.006],
        [z + l - 0.01, 0.006],
        [z + l - 0.01, 0]
      ],
      x,
      20
    )
    for (let i = 1; i < 5; i++)
      k.rod('hole', y, z + (l * i) / 5, z + (l * i) / 5 + 0.0016, r + 0.0002, x)
    p.muzzle = [x, y, z + l]
  }
  if (o.fitted.includes('sight')) {
    const y = { pistol: 0.066, smg: 0.0745, shotgun: 0.074, rifle: 0.085 }[id as 'pistol'] ?? 0.07
    const z = { pistol: -0.015, smg: 0.02, shotgun: 0.05, rifle: 0.02 }[id as 'pistol'] ?? 0
    // On a pistol the sight rides on the slide.
    k.part(id === 'pistol' ? 'slide' : 'body')
    k.block('polymer', [0, y + 0.004, z], [0.022, 0.009, 0.046])
    k.side('polymer', 0.027, [
      [z + 0.006, y + 0.006],
      [z + 0.008, y + 0.036],
      [z + 0.013, y + 0.036],
      [z + 0.018, y + 0.006]
    ])
    k.block('lens', [0, y + 0.0205, z + 0.0095], [0.021, 0.022, 0.012])
    p.sight = y + 0.022
  }
}

let material: THREE.Material | null = null
const built = new Map<string, { parts: ReturnType<Kit['build']>; points: Points }>()

/** A weapon's mesh with its moving parts by name, and the points that hands and effects use. */
export interface WeaponModel extends THREE.Group {
  userData: { points: Points; parts: Record<string, THREE.Mesh>; pivots: Record<string, P3> }
}

/** Makes a weapon. whole merges it into one mesh for people other than the hero. Shapes are shared between copies. */
export function weaponModel(
  id: Exclude<WeaponId, 'fists'>,
  fitted: readonly Attachment[] = [],
  paint: Paint = 'plain',
  whole = false
) {
  const key = `${id}|${[...fitted].sort()}|${paint}|${whole}`
  let b = built.get(key)
  if (!b) {
    const k = new Kit(paint)
    const o = { fitted, paint }
    const points: Points = { ...NONE, ...BUILD[id](k, o) }
    fit(k, id, points, o)
    b = { parts: k.build(whole), points }
    built.set(key, b)
  }
  material ??= weaponMaterial()
  const g = new THREE.Group() as WeaponModel
  g.userData = { points: b.points, parts: {}, pivots: {} }
  for (const [name, p] of b.parts) {
    const m = new THREE.Mesh(p.geometry, material)
    m.position.set(...p.pivot)
    m.castShadow = true
    m.receiveShadow = true
    g.add(m)
    g.userData.parts[name] = m
    g.userData.pivots[name] = p.pivot
  }
  return g
}
